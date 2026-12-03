import type { TSESTree } from "@typescript-eslint/utils";
import type { SourceCode, RuleFixer } from "@typescript-eslint/utils/ts-eslint";
import isEmpty from "lodash/isEmpty";
import isString from "lodash/isString";
import type { FunctionNode, Pattern } from "./ast";
import { SafetyClassification } from "../enums/safety-classification";
import { declarationNames, descendants, freshName, isPattern } from "./ast";
import {
    isArrayExpression,
    isAssignmentPattern,
    isBlockStatement,
    isCallExpression,
    isExpressionStatement,
    isIdentifier,
    isLiteral,
    isMethodDefinition,
    isObjectExpression,
    isProperty,
    isRestElement,
    isTSAbstractMethodDefinition,
} from "./node-utils";

type ParameterMove = {
    declaration: string;
    pattern: Pattern;
    replacement: string;
};

type ParameterPlanOptions = {
    baseName: ((index: number) => string) | string;
    firstOnly?: boolean;
    node: FunctionNode;
};

class ParameterMover {
    readonly #source: SourceCode;

    constructor(source: SourceCode) {
        this.#source = source;
    }

    fix(node: FunctionNode, moves: ParameterMove[], fixer: RuleFixer) {
        if (!("body" in node) || node.body == null) {
            return null;
        }

        const fixes = moves.map(({ pattern, replacement }) => {
            const [start, end] = pattern.range;

            return fixer.replaceTextRange(
                [start, pattern.typeAnnotation?.range[0] ?? end],
                replacement
            );
        });

        const declarations = moves.map((move) => move.declaration).join("\n");

        if (isBlockStatement(node.body)) {
            const [start] = node.body.range;
            let position = start + 1;

            for (const statement of node.body.body) {
                if (
                    !isExpressionStatement(statement) ||
                    statement.directive == null
                ) {
                    break;
                }

                [, position] = statement.range;
            }

            fixes.push(
                fixer.insertTextAfterRange(
                    [position, position],
                    `\n${declarations}\n`
                )
            );
        } else {
            const arrow = this.#source.getTokenBefore(
                node.body,
                (token) => token.value === "=>"
            );

            if (arrow == null) {
                return null;
            }

            // Start after => to retain parentheses and comments excluded from
            // the expression node's range.
            const [, start] = arrow.range;
            const [, end] = node.range;
            const expression = this.#source.text.slice(start, end).trim();

            fixes.push(
                fixer.replaceTextRange(
                    [start, end],
                    ` {\n${declarations}\nreturn (\n${expression}\n);\n}`
                )
            );
        }

        return fixes;
    }

    plan(options: ParameterPlanOptions) {
        const { baseName, firstOnly = false, node } = options;

        const used = new Set<string>();

        for (const child of descendants(node, this.#source)) {
            if (isIdentifier(child)) {
                used.add(child.name);
            }
        }

        const moves: ParameterMove[] = [];
        const params = firstOnly ? node.params.slice(0, 1) : node.params;

        for (const [index, original] of params.entries()) {
            let param: TSESTree.Node = original;

            if (isAssignmentPattern(param)) {
                param = param.left;
            }

            if (isRestElement(param)) {
                param = param.argument;
            }

            if (!isPattern(param)) {
                continue;
            }

            const name = freshName(
                isString(baseName) ? baseName : baseName(index),
                used
            );
            const annotation = param.typeAnnotation;
            const [start, paramEnd] = param.range;
            const end = annotation?.range[0] ?? paramEnd;

            const patternText = this.#source.text.slice(start, end).trimEnd();

            // Whitespace before a type annotation is part of the moved pattern
            // when it contains a line comment.
            const text = this.#source.text.slice(start, end);
            const bindingText = text.includes("//") ? text : patternText;

            const variables = this.#source
                .getDeclaredVariables(node)
                .filter((variable) =>
                    variable.identifiers.some(
                        ({ range: [idStart, idEnd] }) =>
                            idStart >= start && idEnd <= end
                    )
                );

            const mutable = variables.some((variable) =>
                variable.references.some(
                    (reference) =>
                        reference.isWrite() && reference.init !== true
                )
            );

            moves.push({
                declaration: `${
                    mutable ? "let" : "const"
                } ${bindingText} = ${name};`,
                pattern: param,
                replacement: name,
            });
        }

        return moves;
    }

    // Some transformations need review; others cannot be offered at all. Keep
    // those decisions explicit, because they protect evaluation order and scope.
    safety(node: FunctionNode, moves: ParameterMove[]): SafetyClassification {
        if (!("body" in node) || node.body == null) {
            return SafetyClassification.Blocked;
        }

        if (
            ("async" in node && node.async) ||
            ("generator" in node && node.generator)
        ) {
            return SafetyClassification.Blocked;
        }

        if (
            (isMethodDefinition(node.parent) ||
                isTSAbstractMethodDefinition(node.parent)) &&
            node.parent.kind === "constructor"
        ) {
            return SafetyClassification.Blocked;
        }

        const [bodyStart] = node.body.range;

        const names = new Set(
            moves.flatMap((move) => declarationNames(move.pattern))
        );

        const variables = this.#source
            .getDeclaredVariables(node)
            .filter((variable) => names.has(variable.name));

        if (variables.some((variable) => variable.defs.length > 1)) {
            return SafetyClassification.Blocked;
        }

        for (const child of descendants(node.body, this.#source)) {
            if (isIdentifier(child) && child.name === "arguments") {
                return SafetyClassification.Blocked;
            }

            if (
                isCallExpression(child) &&
                isIdentifier(child.callee) &&
                child.callee.name === "eval"
            ) {
                return SafetyClassification.Blocked;
            }
        }

        // References in a later parameter initializer would lose access to the
        // binding after it moves into the body.
        if (
            variables.some((variable) =>
                variable.references.some(
                    ({
                        identifier: {
                            range: [start],
                        },
                        init,
                    }) => start < bodyStart && init !== true
                )
            )
        ) {
            return SafetyClassification.Blocked;
        }

        let review = false;

        for (const param of node.params) {
            for (const child of descendants(param, this.#source)) {
                if (
                    (isAssignmentPattern(child) &&
                        !isLiteral(child.right) &&
                        !(
                            isObjectExpression(child.right) &&
                            isEmpty(child.right.properties)
                        ) &&
                        !(
                            isArrayExpression(child.right) &&
                            isEmpty(child.right.elements)
                        )) ||
                    (isProperty(child) && child.computed)
                ) {
                    review = true;
                }
            }
        }

        return review ? SafetyClassification.Review : SafetyClassification.Safe;
    }
}

export { ParameterMover };
