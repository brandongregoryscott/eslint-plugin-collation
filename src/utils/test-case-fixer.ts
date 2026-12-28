import type { TSESLint, TSESTree } from "@typescript-eslint/utils";
import { ASTUtils } from "@typescript-eslint/utils";
import isEmpty from "lodash/isEmpty";
import isString from "lodash/isString";
import last from "lodash/last";
import {
    isArrayExpression,
    isArrayPattern,
    isArrowFunctionExpression,
    isCallExpression,
    isExportNamedDeclaration,
    isFunctionExpression,
    isIdentifier,
    isLiteral,
    isMemberExpression,
    isSpreadElement,
    isTemplateLiteral,
    isTSAsExpression,
    isTSTypeAssertion,
    isTSTypeReference,
    isVariableDeclarator,
    unwrapExpression,
} from "./node-utils";

type Callback = TSESTree.ArrowFunctionExpression | TSESTree.FunctionExpression;

type CallbackParameters = {
    names: string[];
    range: TSESTree.Range;
    text: string;
};

const TITLE_NAME_PATTERN = /^[A-Za-z_]\w*$/u;

const TITLE_PLACEHOLDER_PATTERN = /%[dfijoOps](?![$\w.])/gu;

function createObjectTestCasesFix(
    call: TSESTree.CallExpression,
    rows: TSESTree.ArrayExpression[],
    source: Readonly<TSESLint.SourceCode>
): null | TSESLint.ReportFixFunction {
    const { parent: test } = call;
    const [table] = call.arguments;

    if (
        !isCallExpression(test) ||
        test.callee !== call ||
        call.typeArguments !== undefined ||
        !canEditTable(table, rows, source)
    ) {
        return null;
    }

    const [title] = test.arguments;
    const [callback, ...otherCallbacks] = test.arguments.filter(isCallback);

    if (
        callback === undefined ||
        !isEmpty(otherCallbacks) ||
        usesArguments(callback, source)
    ) {
        return null;
    }

    const parameters = isMethodNamed(call.callee, "for")
        ? getPatternParameters(callback, source)
        : getSpreadParameters(callback, source);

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

    const titleText = renameTitlePlaceholders(title, parameters.names, source);

    if (titleText === null) {
        return null;
    }

    return (fixer) => [
        ...rows.flatMap((row) =>
            convertRow(row, parameters.names, source, fixer)
        ),
        fixer.replaceText(title, titleText),
        fixer.replaceTextRange(parameters.range, parameters.text),
    ];
}

function canEditTable(
    table: TSESTree.Node,
    rows: TSESTree.ArrayExpression[],
    source: Readonly<TSESLint.SourceCode>
): boolean {
    if (!rows.every(hasOnlyConstAssertions)) {
        return false;
    }

    const node = unwrapExpression(table);

    if (!isIdentifier(node)) {
        return true;
    }

    const variable = ASTUtils.findVariable(source.getScope(node), node);
    const definition = variable?.defs[0]?.node;

    return (
        table === node &&
        isVariableDeclarator(definition) &&
        definition.id.typeAnnotation === undefined &&
        !isExportNamedDeclaration(definition.parent.parent) &&
        variable?.references.length === 2
    );
}

function hasOnlyConstAssertions(row: TSESTree.ArrayExpression): boolean {
    let current: TSESTree.Node = row.parent;

    while (!isCallExpression(current) && !isVariableDeclarator(current)) {
        if (!isArrayExpression(current) && !isConstAssertion(current)) {
            return false;
        }

        current = current.parent as TSESTree.Node;
    }

    return true;
}

function isConstAssertion(node: TSESTree.Node): boolean {
    return (
        (isTSAsExpression(node) || isTSTypeAssertion(node)) &&
        isTSTypeReference(node.typeAnnotation) &&
        isIdentifier(node.typeAnnotation.typeName) &&
        node.typeAnnotation.typeName.name === "const"
    );
}

function isCallback(node: TSESTree.Node): node is Callback {
    return isArrowFunctionExpression(node) || isFunctionExpression(node);
}

function usesArguments(
    callback: Callback,
    source: Readonly<TSESLint.SourceCode>
): boolean {
    return (
        isFunctionExpression(callback) &&
        !isEmpty(source.getScope(callback).set.get("arguments")?.references)
    );
}

function getSpreadParameters(
    callback: Callback,
    source: Readonly<TSESLint.SourceCode>
): CallbackParameters | null {
    const parameters = callback.params.filter(isIdentifier);

    if (
        isEmpty(parameters) ||
        parameters.length !== callback.params.length ||
        source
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
              }: ${source.getText(parameter.typeAnnotation.typeAnnotation)}`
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

    const previous = source.getTokenBefore(firstParameter);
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

function getPatternParameters(
    callback: Callback,
    source: Readonly<TSESLint.SourceCode>
): CallbackParameters | null {
    const [pattern] = callback.params;

    if (
        !isArrayPattern(pattern) ||
        pattern.typeAnnotation !== undefined ||
        !isEmpty(source.getCommentsInside(pattern))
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

function renameTitlePlaceholders(
    title: TSESTree.Node,
    names: string[],
    source: Readonly<TSESLint.SourceCode>
): null | string {
    const isStaticTitle =
        (isLiteral(title) && isString(title.value)) ||
        (isTemplateLiteral(title) && isEmpty(title.expressions));

    if (!isStaticTitle) {
        return null;
    }

    const text = source.getText(title);
    const withoutIndexes = text.replace(/%[#$]/gu, "");
    const placeholders = withoutIndexes.match(TITLE_PLACEHOLDER_PATTERN) ?? [];

    if (
        withoutIndexes.includes("$") ||
        withoutIndexes.replace(TITLE_PLACEHOLDER_PATTERN, "").includes("%") ||
        placeholders.length > names.length
    ) {
        return null;
    }

    let index = 0;

    return text.replace(TITLE_PLACEHOLDER_PATTERN, () => `$${names[index++]}`);
}

function convertRow(
    row: TSESTree.ArrayExpression,
    names: string[],
    source: Readonly<TSESLint.SourceCode>,
    fixer: TSESLint.RuleFixer
): TSESLint.RuleFix[] {
    const [start, end] = row.range;
    const startsWithSpace = /\s/u.test(source.text[start + 1]);
    const endsWithSpace = /\s/u.test(source.text[end - 2]);
    const elements = row.elements.filter((element) => element !== null);

    const properties = elements.flatMap((element, index) => {
        const name = names[index];
        const value = getFirstToken(row, element, index, source);
        const isShorthand =
            isIdentifier(element) &&
            element.name === name &&
            !isBefore(value, element);

        return isShorthand ? [] : fixer.insertTextBefore(value, `${name}: `);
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

function getFirstToken(
    row: TSESTree.ArrayExpression,
    element: TSESTree.Node,
    index: number,
    source: Readonly<TSESLint.SourceCode>
): TSESTree.Node | TSESTree.Token {
    const separator =
        index === 0
            ? source.getFirstToken(row)
            : source.getTokenBefore(element, {
                  filter: ASTUtils.isCommaToken,
              });

    return separator !== null
        ? source.getTokenAfter(separator) ?? element
        : element;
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

export { createObjectTestCasesFix };
