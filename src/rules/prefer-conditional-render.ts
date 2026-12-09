import type { TSESTree } from "@typescript-eslint/utils";
import type { RuleFixer } from "@typescript-eslint/utils/ts-eslint";
import type { Type } from "typescript";
import { AST_NODE_TYPES, ASTUtils } from "@typescript-eslint/utils";
import { RuleName } from "../enums/rule-name";
import { Comments } from "../utils/comments";
import {
    isArrowFunctionExpression,
    isBinaryExpression,
    isBlockStatement,
    isCallExpression,
    isChainExpression,
    isConditionalExpression,
    isIdentifier,
    isJSXElement,
    isJSXExpressionContainer,
    isJSXFragment,
    isJSXIdentifier,
    isJSXSpreadAttribute,
    isLiteral,
    isLogicalExpression,
    isMemberExpression,
    isReturnStatement,
    isTSExpressionWrapper,
    isUnaryExpression,
    isVariableDeclarator,
} from "../utils/node-utils";
import { ReactComponentDetector } from "../utils/react-component-detector";
import { createRule } from "../utils/rule-utils";

type RenderContext = "componentReturn" | "domChild" | "jsxChild";

const BOOLEAN_OPERATORS = new Set([
    "!=",
    "!==",
    "<",
    "<=",
    "==",
    "===",
    ">",
    ">=",
    "in",
    "instanceof",
]);

// React DOM rejects children on void tags and handles the children of
// text-only tags outside normal React child reconciliation.
const SPECIAL_CHILD_TAGS =
    /^(?:area|base|br|col|embed|hr|img|input|keygen|link|menuitem|meta|param|script|source|style|textarea|title|track|wbr)$/u;

const preferConditionalRender = createRule({
    create(context) {
        const { sourceCode } = context;
        const services = sourceCode.parserServices;
        const checker = services?.program?.getTypeChecker();
        const react = new ReactComponentDetector(sourceCode);

        function isSafeType(type: Type): boolean {
            if (checker == null) {
                return false;
            }

            const constraint = checker.getBaseConstraintOfType(type);

            if (constraint != null && constraint !== type) {
                return isSafeType(constraint);
            }

            if (type.isUnion()) {
                return type.types.every(isSafeType);
            }

            if (
                checker.getBaseTypeOfLiteralType(type) ===
                    checker.getBooleanType() ||
                type === checker.getNullType() ||
                type === checker.getUndefinedType() ||
                type === checker.getNeverType()
            ) {
                return true;
            }

            if (
                (type.flags & checker.getAnyType().flags) !== 0 ||
                !checker.isTypeAssignableTo(type, checker.getNonPrimitiveType())
            ) {
                return false;
            }

            // Structural types such as {} can accept primitives, and branded
            // primitives can themselves be assignable to object.
            const primitiveTypes = [
                checker.getBigIntType(),
                checker.getNumberType(),
                checker.getStringType(),
            ];

            return !primitiveTypes.some(
                (primitive) =>
                    checker.isTypeAssignableTo(primitive, type) ||
                    checker.isTypeAssignableTo(type, primitive)
            );
        }

        function isSafeCondition(node: TSESTree.Expression): boolean {
            switch (node.type) {
                case AST_NODE_TYPES.BinaryExpression:
                    return BOOLEAN_OPERATORS.has(node.operator);
                case AST_NODE_TYPES.ConditionalExpression:
                    return (
                        isSafeCondition(node.consequent) &&
                        isSafeCondition(node.alternate)
                    );
                case AST_NODE_TYPES.Literal:
                    return (
                        node.value === true ||
                        node.value === false ||
                        node.value === null
                    );
                case AST_NODE_TYPES.LogicalExpression:
                    return (
                        (node.operator === "||" ||
                            isSafeCondition(node.left)) &&
                        isSafeCondition(node.right)
                    );
                case AST_NODE_TYPES.TSAsExpression:
                case AST_NODE_TYPES.TSNonNullExpression:
                case AST_NODE_TYPES.TSSatisfiesExpression:
                case AST_NODE_TYPES.TSTypeAssertion:
                    return isSafeCondition(node.expression);
                case AST_NODE_TYPES.UnaryExpression:
                    return ["!", "delete", "void"].includes(node.operator);

                default: {
                    const tsNode = services?.esTreeNodeToTSNodeMap?.get(node);

                    return (
                        checker != null &&
                        tsNode != null &&
                        isSafeType(checker.getTypeAtLocation(tsNode))
                    );
                }
            }
        }

        function getRenderContext(
            node: TSESTree.Node
        ): RenderContext | undefined {
            const { parent } = node;

            if (
                (isConditionalExpression(parent) && parent.test !== node) ||
                (isLogicalExpression(parent) && parent.right === node)
            ) {
                return getRenderContext(parent);
            }

            if (isJSXExpressionContainer(parent)) {
                const container = parent.parent;

                if (isJSXFragment(container)) {
                    return "domChild";
                }

                if (isJSXElement(container)) {
                    const { attributes, name } = container.openingElement;

                    if (
                        isJSXIdentifier(name) &&
                        name.name !== "this" &&
                        /^[a-z]/u.test(name.name) &&
                        !SPECIAL_CHILD_TAGS.test(name.name) &&
                        !attributes.some(
                            (attribute) =>
                                isJSXSpreadAttribute(attribute) ||
                                (isJSXIdentifier(attribute.name) &&
                                    attribute.name.name ===
                                        "dangerouslySetInnerHTML")
                        )
                    ) {
                        return "domChild";
                    }

                    return "jsxChild";
                }

                return undefined;
            }

            let fn = parent;

            if (isReturnStatement(parent)) {
                fn = sourceCode
                    .getAncestors(parent)
                    .reverse()
                    .find(ASTUtils.isFunction);
            }

            if (!ASTUtils.isFunction(fn)) {
                return undefined;
            }

            const declaration = fn.parent;

            if (
                fn.returnType == null &&
                !isTSExpressionWrapper(declaration) &&
                !(
                    isVariableDeclarator(declaration) &&
                    isIdentifier(declaration.id) &&
                    declaration.id.typeAnnotation != null
                ) &&
                (fn.body === node || isReturnStatement(parent)) &&
                (react.isComponent(fn) ||
                    react.isComponentRenderMember(fn.parent))
            ) {
                return "componentReturn";
            }

            return undefined;
        }

        function getGuardClauseFix(node: TSESTree.ConditionalExpression) {
            const { consequent, parent, test } = node;
            const keptRanges = [test.range, consequent.range];
            const newline = sourceCode.text.includes("\r\n") ? "\r\n" : "\n";
            const testText = sourceCode.getText(test);
            let condition = `!(${testText})`;

            if (isUnaryExpression(test) && test.operator === "!") {
                condition = testText.slice(1).trimStart();
            } else if (
                isCallExpression(test) ||
                isChainExpression(test) ||
                isIdentifier(test) ||
                isLiteral(test) ||
                isMemberExpression(test) ||
                isUnaryExpression(test)
            ) {
                condition = `!${testText}`;
            }

            function guard(indent: string): string {
                return [
                    `if (${condition}) {`,
                    `${indent}    return null;`,
                    `${indent}}`,
                    "",
                    `${indent}return ${sourceCode.getText(consequent)};`,
                ].join(newline);
            }

            function block(indent: string): string {
                const innerIndent = `${indent}    `;

                return `{${newline}${innerIndent}${guard(
                    innerIndent
                )}${newline}${indent}}`;
            }

            const indent =
                /^\s*/u.exec(
                    sourceCode.lines[parent.loc.start.line - 1]
                )?.[0] ?? "";

            if (isReturnStatement(parent) && parent.argument === node) {
                if (!Comments.areWithinRanges(sourceCode, parent, keptRanges)) {
                    return undefined;
                }

                const replacement =
                    isBlockStatement(parent.parent) ||
                    parent.parent.type === AST_NODE_TYPES.SwitchCase
                        ? guard(indent)
                        : block(indent);

                return (fixer: RuleFixer) =>
                    fixer.replaceText(parent, replacement);
            }

            if (isArrowFunctionExpression(parent) && parent.body === node) {
                const arrow = sourceCode.getTokenBefore(
                    node,
                    ASTUtils.isArrowToken
                );
                const start =
                    arrow == null ? undefined : sourceCode.getTokenAfter(arrow);

                if (start == null) {
                    return undefined;
                }

                const [bodyStart] = start.range;
                const [arrowStart, arrowEnd] = parent.range;

                if (
                    !Comments.areWithinRanges(sourceCode, parent, [
                        [arrowStart, bodyStart],
                        ...keptRanges,
                    ])
                ) {
                    return undefined;
                }

                return (fixer: RuleFixer) =>
                    fixer.replaceTextRange(
                        [bodyStart, arrowEnd],
                        block(indent)
                    );
            }

            return undefined;
        }

        return {
            ConditionalExpression(node) {
                const { alternate, consequent, test } = node;

                if (
                    !isLiteral(alternate) ||
                    alternate.value !== null ||
                    (!isJSXElement(consequent) && !isJSXFragment(consequent)) ||
                    !isSafeCondition(test)
                ) {
                    return;
                }

                const renderContext = getRenderContext(node);

                if (renderContext == null) {
                    return;
                }

                if (renderContext === "componentReturn") {
                    const fix = getGuardClauseFix(node);

                    context.report({
                        messageId: "preferGuardClause",
                        node,
                        suggest:
                            fix == null
                                ? undefined
                                : [{ fix, messageId: "useGuardClause" }],
                    });

                    return;
                }

                const report = {
                    messageId: "preferConditionalRender" as const,
                    node,
                };

                if (
                    !Comments.areWithinRanges(sourceCode, node, [
                        test.range,
                        consequent.range,
                    ])
                ) {
                    context.report(report);

                    return;
                }

                const testText = sourceCode.getText(test);
                const simpleTest =
                    isBinaryExpression(test) ||
                    isCallExpression(test) ||
                    isChainExpression(test) ||
                    isIdentifier(test) ||
                    isLiteral(test) ||
                    isMemberExpression(test) ||
                    isUnaryExpression(test);
                const left =
                    simpleTest && !ASTUtils.isParenthesized(test, sourceCode)
                        ? testText
                        : `(${testText})`;

                const fix = (fixer: RuleFixer) =>
                    fixer.replaceText(
                        node,
                        `${left} && ${sourceCode.getText(consequent)}`
                    );

                if (renderContext === "domChild") {
                    context.report({ ...report, fix });

                    return;
                }

                context.report({
                    ...report,
                    suggest: [{ fix, messageId: "useLogicalAnd" }],
                });
            },
        };
    },
    defaultOptions: [],
    meta: {
        docs: {
            description:
                "Prefer logical AND for conditional JSX children and guard clauses for component returns.",
        },
        fixable: "code",
        hasSuggestions: true,
        messages: {
            preferConditionalRender:
                "Use logical AND to conditionally render this JSX.",
            preferGuardClause:
                "Use a guard clause to conditionally return this JSX.",
            useGuardClause: "Return null early with a guard clause.",
            useLogicalAnd: "Replace the ternary with a logical AND expression.",
        },
        schema: [],
        type: "suggestion",
    },
    name: RuleName.PreferConditionalRender,
});

export { preferConditionalRender };
