import type { TSESLint, TSESTree } from "@typescript-eslint/utils";
import { ASTUtils } from "@typescript-eslint/utils";
import isEmpty from "lodash/isEmpty";
import isString from "lodash/isString";
import last from "lodash/last";
import { findDeclaration } from "./ast";
import {
    isArrayExpression,
    isArrayPattern,
    isArrowFunctionExpression,
    isCallExpression,
    isConstAssertion,
    isExportNamedDeclaration,
    isFunctionExpression,
    isIdentifier,
    isImportDeclaration,
    isLiteral,
    isMemberExpression,
    isSpreadElement,
    isTemplateLiteral,
    isVariableDeclarator,
    unwrapExpression,
} from "./node-utils";

type Callback = TSESTree.ArrowFunctionExpression | TSESTree.FunctionExpression;

type CallbackParameters = {
    names: string[];
    range: TSESTree.Range;
    text: string;
};

type ConvertRowOptions = {
    fixer: TSESLint.RuleFixer;
    names: string[];
    row: TSESTree.ArrayExpression;
};

type ElementStartOptions = {
    element: TSESTree.Node;
    index: number;
    row: TSESTree.ArrayExpression;
};

const TITLE_NAME_PATTERN = /^[A-Za-z_]\w*$/u;

const TITLE_PLACEHOLDER_PATTERN = /%[dfijoOps](?![$\w.])/gu;

class TestCaseFixer {
    readonly #source: Readonly<TSESLint.SourceCode>;

    constructor(source: Readonly<TSESLint.SourceCode>) {
        this.#source = source;
    }

    createFix(
        call: TSESTree.CallExpression,
        rows: TSESTree.ArrayExpression[]
    ): null | TSESLint.ReportFixFunction {
        const { parent: testCall } = call;
        const [table] = call.arguments;

        if (
            !isCallExpression(testCall) ||
            testCall.callee !== call ||
            call.typeArguments !== undefined ||
            !this.#canEditTable(table, rows)
        ) {
            return null;
        }

        const [title] = testCall.arguments;
        const [callback, ...otherCallbacks] =
            testCall.arguments.filter(isCallback);

        if (
            callback === undefined ||
            !isEmpty(otherCallbacks) ||
            this.#usesArguments(callback)
        ) {
            return null;
        }

        const parameters = isMethodNamed(call.callee, "for")
            ? this.#getPatternParameters(callback)
            : this.#getSpreadParameters(callback);

        if (
            parameters === null ||
            !parameters.names.every((name) => TITLE_NAME_PATTERN.test(name)) ||
            Math.max(...rows.map((row) => row.elements.length)) !==
                parameters.names.length ||
            rows.some((row) =>
                row.elements.some(
                    (element) => element === null || isSpreadElement(element)
                )
            )
        ) {
            return null;
        }

        const titleText = this.#renameTitlePlaceholders(
            title,
            parameters.names
        );

        if (titleText === null) {
            return null;
        }

        return (fixer) => [
            ...rows.flatMap((row) =>
                this.#convertRow({ fixer, names: parameters.names, row })
            ),
            fixer.replaceText(title, titleText),
            fixer.replaceTextRange(parameters.range, parameters.text),
        ];
    }

    #canEditTable(
        table: TSESTree.Node,
        rows: TSESTree.ArrayExpression[]
    ): boolean {
        if (!rows.every(isWrappedOnlyInConstAssertions)) {
            return false;
        }

        const node = unwrapExpression(table);

        if (!isIdentifier(node)) {
            return true;
        }

        const declaration = findDeclaration(node, this.#source);

        if (declaration === undefined) {
            return false;
        }

        const { declarator, variable } = declaration;

        return (
            table === node &&
            declarator.id.typeAnnotation === undefined &&
            !isExportNamedDeclaration(declarator.parent.parent) &&
            variable.references.length === 2
        );
    }

    #convertRow(options: ConvertRowOptions): TSESLint.RuleFix[] {
        const { fixer, names, row } = options;
        const [start, end] = row.range;
        const startsWithSpace = /\s/u.test(this.#source.text[start + 1]);
        const endsWithSpace = /\s/u.test(this.#source.text[end - 2]);
        const elements = row.elements.filter((element) => element !== null);

        const properties = elements.flatMap((element, index) => {
            const name = names[index];
            const value = this.#getElementStart({ element, index, row });
            const isShorthand =
                isIdentifier(element) &&
                element.name === name &&
                !isBefore(value, element);

            return isShorthand
                ? []
                : fixer.insertTextBefore(value, `${name}: `);
        });

        return [
            fixer.replaceTextRange(
                [start, start + 1],
                isEmpty(elements) || startsWithSpace ? "{" : "{ "
            ),
            ...properties,
            fixer.replaceTextRange(
                [end - 1, end],
                isEmpty(elements) || endsWithSpace ? "}" : " }"
            ),
        ];
    }

    #getElementStart(
        options: ElementStartOptions
    ): TSESTree.Node | TSESTree.Token {
        const { element, index, row } = options;

        const separator =
            index === 0
                ? this.#source.getFirstToken(row)
                : this.#source.getTokenBefore(element, {
                      filter: ASTUtils.isCommaToken,
                  });

        return separator !== null
            ? this.#source.getTokenAfter(separator) ?? element
            : element;
    }

    #getPatternParameters(callback: Callback): CallbackParameters | null {
        const [pattern] = callback.params;

        if (
            !isArrayPattern(pattern) ||
            pattern.typeAnnotation !== undefined ||
            !isEmpty(this.#source.getCommentsInside(pattern))
        ) {
            return null;
        }

        const names = pattern.elements
            .filter(isIdentifier)
            .map((element) => element.name);

        return !isEmpty(names) && names.length === pattern.elements.length
            ? { names, range: pattern.range, text: `{ ${names.join(", ")} }` }
            : null;
    }

    #getSpreadParameters(callback: Callback): CallbackParameters | null {
        const parameters = callback.params.filter(isIdentifier);

        if (
            isEmpty(parameters) ||
            parameters.length !== callback.params.length ||
            this.#source
                .getCommentsInside(callback)
                .some((comment) => isBefore(comment, callback.body))
        ) {
            return null;
        }

        const names = parameters.map((parameter) => parameter.name);
        const types = parameters.flatMap((parameter) =>
            parameter.typeAnnotation !== undefined
                ? `${parameter.name}${
                      parameter.optional ? "?" : ""
                  }: ${this.#source.getText(
                      parameter.typeAnnotation.typeAnnotation
                  )}`
                : []
        );

        if (!isEmpty(types) && types.length !== names.length) {
            return null;
        }

        const [firstParameter] = parameters;
        const [start] = firstParameter.range;
        const [, end] = (last(parameters) ?? firstParameter).range;

        const pattern = `{ ${names.join(", ")} }`;
        const text = isEmpty(types)
            ? pattern
            : `${pattern}: { ${types.join("; ")} }`;

        const previous = this.#source.getTokenBefore(firstParameter);
        const hasParentheses =
            previous !== null &&
            !isBefore(previous, callback) &&
            ASTUtils.isOpeningParenToken(previous);

        return {
            names,
            range: [start, end],
            text: hasParentheses ? text : `(${text})`,
        };
    }

    #importsVitest(): boolean {
        return this.#source.ast.body.some(
            (statement) =>
                isImportDeclaration(statement) &&
                statement.source.value === "vitest"
        );
    }

    #renameTitlePlaceholders(
        title: TSESTree.Node,
        names: string[]
    ): null | string {
        const isStaticTitle =
            (isLiteral(title) && isString(title.value)) ||
            (isTemplateLiteral(title) && isEmpty(title.expressions));

        if (!isStaticTitle) {
            return null;
        }

        const text = this.#source.getText(title);
        const withoutIndexes = text.replace(/%[#$]/gu, "");
        const placeholders =
            withoutIndexes.match(TITLE_PLACEHOLDER_PATTERN) ?? [];
        const breaksInJest =
            text.includes("%$") ||
            (text.includes("%#") && !isEmpty(placeholders));

        if (
            (!this.#importsVitest() && breaksInJest) ||
            withoutIndexes.includes("$") ||
            withoutIndexes
                .replace(TITLE_PLACEHOLDER_PATTERN, "")
                .includes("%") ||
            placeholders.length > names.length
        ) {
            return null;
        }

        let index = 0;

        return text.replace(
            TITLE_PLACEHOLDER_PATTERN,
            () => `$${names[index++]}`
        );
    }

    #usesArguments(callback: Callback): boolean {
        return (
            isFunctionExpression(callback) &&
            !isEmpty(
                this.#source.getScope(callback).set.get("arguments")?.references
            )
        );
    }
}

function isCallback(node: TSESTree.Node): node is Callback {
    return isArrowFunctionExpression(node) || isFunctionExpression(node);
}

function isWrappedOnlyInConstAssertions(
    row: TSESTree.ArrayExpression
): boolean {
    let current: TSESTree.Node = row.parent;

    while (!isCallExpression(current) && !isVariableDeclarator(current)) {
        if (!isArrayExpression(current) && !isConstAssertion(current)) {
            return false;
        }

        current = current.parent as TSESTree.Node;
    }

    return true;
}

function isBefore(
    left: TSESTree.Node | TSESTree.Token,
    right: TSESTree.Node
): boolean {
    const [leftStart] = left.range;
    const [rightStart] = right.range;

    return leftStart < rightStart;
}

function isMethodNamed(callee: TSESTree.Node, name: string): boolean {
    return (
        isMemberExpression(callee) &&
        isIdentifier(callee.property) &&
        callee.property.name === name
    );
}

export { TestCaseFixer };
