import type { TSESTree } from "@typescript-eslint/utils";
import type { SourceCode } from "@typescript-eslint/utils/ts-eslint";
import { AST_NODE_TYPES } from "@typescript-eslint/utils";
import isEmpty from "lodash/isEmpty";
import sortBy from "lodash/sortBy";
import type { FunctionNode } from "./ast";
import { descendants } from "./ast";
import {
    isBlockStatement,
    isCallExpression,
    isExpressionStatement,
    isFunctionDeclaration,
    isFunctionExpression,
    isIdentifier,
    isJSXElement,
    isJSXExpressionContainer,
    isJSXFragment,
    isJSXIdentifier,
    isProgram,
    isSequenceExpression,
    isSpreadElement,
    isThisExpression,
    isVariableDeclaration,
    isVariableDeclarator,
} from "./node-utils";

type Edit = { node: TSESTree.Node; text: string };

type FunctionComponentConversionOptions = {
    componentName: string;
    node: FunctionNode;
    source: SourceCode;
};

/**
 * Matches a simple JSX component tag that can also be used as a binding name.
 * The first character is uppercase so JSX treats the tag as a component.
 *
 * @example
 * JSX_COMPONENT_NAME_PATTERN.test("Badge_2"); // true
 * JSX_COMPONENT_NAME_PATTERN.test("Badge$Icon"); // true
 * JSX_COMPONENT_NAME_PATTERN.test("badge"); // false
 * JSX_COMPONENT_NAME_PATTERN.test("Badge.Icon"); // false
 */
const JSX_COMPONENT_NAME_PATTERN = /^[A-Z][$\w]*$/u;

class JsxUtils {
    static planFunctionComponentConversion(
        options: FunctionComponentConversionOptions
    ): Edit[] | undefined {
        const { componentName, node, source } = options;

        if (
            source.ast.sourceType !== "module" ||
            !JSX_COMPONENT_NAME_PATTERN.test(componentName) ||
            componentName === "React" ||
            !("body" in node) ||
            node.body == null ||
            !("async" in node) ||
            node.async ||
            node.generator ||
            node.typeParameters != null ||
            node.returnType?.typeAnnotation.type ===
                AST_NODE_TYPES.TSTypePredicate
        ) {
            return undefined;
        }

        const { parent } = node;
        let declaration: TSESTree.Node;
        let name: TSESTree.Identifier;

        if (
            isFunctionDeclaration(node) &&
            isIdentifier(node.id) &&
            isProgram(parent)
        ) {
            declaration = node;
            name = node.id;
        } else if (
            isVariableDeclarator(parent) &&
            isIdentifier(parent.id) &&
            parent.id.typeAnnotation == null &&
            isVariableDeclaration(parent.parent) &&
            parent.parent.kind === "const" &&
            isProgram(parent.parent.parent) &&
            (!isFunctionExpression(node) || node.id == null)
        ) {
            declaration = parent;
            name = parent.id;
        } else {
            return undefined;
        }

        const [parameter] = node.params;

        if (
            node.params.length !== 1 ||
            !isIdentifier(parameter) ||
            parameter.name === "this" ||
            parameter.optional === true ||
            !isEmpty(source.getCommentsInside(parameter)) ||
            (isBlockStatement(node.body) &&
                node.body.body.some(
                    (statement) =>
                        isExpressionStatement(statement) &&
                        statement.directive === "use strict"
                ))
        ) {
            return undefined;
        }

        const variable = source
            .getDeclaredVariables(declaration)
            .find((binding) => binding.identifiers.includes(name));

        if (variable == null || variable.defs.length !== 1) {
            return undefined;
        }

        const propName = ["__proto__", "key", "ref"].includes(parameter.name)
            ? "value"
            : parameter.name;
        const edits: Edit[] = [];

        for (const reference of variable.references) {
            const { identifier } = reference;

            if (identifier === name && reference.init === true) {
                continue;
            }

            const call = identifier.parent;

            if (
                !isCallExpression(call) ||
                call.callee !== identifier ||
                call.optional ||
                call.typeArguments != null ||
                call.arguments.length !== 1 ||
                !isJSXExpressionContainer(call.parent) ||
                !(
                    isJSXElement(call.parent.parent) ||
                    isJSXFragment(call.parent.parent)
                )
            ) {
                return undefined;
            }

            const [argument] = call.arguments;
            const container = call.parent;
            const [argumentStart, argumentEnd] = argument.range;
            const [callStart, callEnd] = call.range;
            const [functionStart, functionEnd] = node.range;

            if (
                isSpreadElement(argument) ||
                isSequenceExpression(argument) ||
                source
                    .getCommentsInside(container)
                    .some(
                        ({ range: [start, end] }) =>
                            start < argumentStart || end > argumentEnd
                    ) ||
                (functionStart <= callStart && callEnd <= functionEnd)
            ) {
                return undefined;
            }

            edits.push({
                node: container,
                text: `<${componentName} ${propName}={${source.getText(
                    argument
                )}} />`,
            });
        }

        if (isEmpty(edits)) {
            return undefined;
        }

        const ordered = sortBy(
            edits,
            ({
                node: {
                    range: [start],
                },
            }) => start
        );
        let previousEnd = 0;

        for (const {
            node: {
                range: [start, end],
            },
        } of ordered) {
            if (start < previousEnd) {
                return undefined;
            }

            previousEnd = end;
        }

        for (const child of descendants(source.ast, source)) {
            if (
                ((isIdentifier(child) || isJSXIdentifier(child)) &&
                    child.name === componentName) ||
                (isCallExpression(child) &&
                    isIdentifier(child.callee) &&
                    child.callee.name === "eval")
            ) {
                return undefined;
            }
        }

        for (const child of descendants(node.body, source)) {
            if (
                isThisExpression(child) ||
                (isIdentifier(child) && child.name === "arguments")
            ) {
                return undefined;
            }
        }

        // Pass the argument intact. Spreading it would copy the object and give
        // React special handling for any key and ref properties on it.
        const pattern =
            propName === parameter.name
                ? `{ ${parameter.name} }`
                : `{ ${propName}: ${parameter.name} }`;
        let replacement = pattern;

        if (parameter.typeAnnotation != null) {
            replacement = `${pattern}: { ${propName}${source.getText(
                parameter.typeAnnotation
            )} }`;
        } else if (source.getTokenBefore(parameter)?.value !== "(") {
            replacement = `(${pattern})`;
        }

        edits.push(
            { node: name, text: componentName },
            { node: parameter, text: replacement }
        );

        return edits;
    }
}

export { JsxUtils };
