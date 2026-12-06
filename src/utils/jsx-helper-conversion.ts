import type { TSESTree } from "@typescript-eslint/utils";
import type { SourceCode } from "@typescript-eslint/utils/ts-eslint";
import { AST_NODE_TYPES } from "@typescript-eslint/utils";
import isEmpty from "lodash/isEmpty";
import sortBy from "lodash/sortBy";
import upperFirst from "lodash/upperFirst";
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
    isJSXFragment,
    isProgram,
    isSequenceExpression,
    isSpreadElement,
    isThisExpression,
    isVariableDeclaration,
    isVariableDeclarator,
} from "./node-utils";

type Edit = { node: TSESTree.Node; text: string };

function planJsxHelperConversion(
    node: FunctionNode,
    name: TSESTree.Node,
    source: SourceCode
): { componentName: string; edits: Edit[] } | undefined {
    if (
        source.ast.sourceType !== "module" ||
        !isIdentifier(name) ||
        !/^[a-z][A-Za-z0-9]*$/u.test(name.name) ||
        !("body" in node) ||
        node.body == null ||
        !("async" in node) ||
        node.async ||
        node.generator ||
        node.typeParameters != null ||
        node.returnType?.typeAnnotation.type === AST_NODE_TYPES.TSTypePredicate
    ) {
        return undefined;
    }

    const { parent } = node;
    let declaration: TSESTree.Node;

    if (isFunctionDeclaration(node) && isProgram(parent)) {
        declaration = node;
    } else if (
        isVariableDeclarator(parent) &&
        parent.id === name &&
        name.typeAnnotation == null &&
        isVariableDeclaration(parent.parent) &&
        parent.parent.kind === "const" &&
        isProgram(parent.parent.parent) &&
        (!isFunctionExpression(node) || node.id == null)
    ) {
        declaration = parent;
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

    const componentName = upperFirst(
        name.name.replace(/^render(?=[A-Z])/u, "")
    );

    if (componentName === "React") {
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
            call.parent.type !== AST_NODE_TYPES.JSXExpressionContainer ||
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
        const [helperStart, helperEnd] = node.range;

        if (
            isSpreadElement(argument) ||
            isSequenceExpression(argument) ||
            source
                .getCommentsInside(container)
                .some(
                    ({ range: [start, end] }) =>
                        start < argumentStart || end > argumentEnd
                ) ||
            (helperStart <= callStart && callEnd <= helperEnd)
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
            ((isIdentifier(child) ||
                child.type === AST_NODE_TYPES.JSXIdentifier) &&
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

    return { componentName, edits };
}

export { planJsxHelperConversion };
