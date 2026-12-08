import type { TSESTree } from "@typescript-eslint/utils";
import type { RuleFixer } from "@typescript-eslint/utils/ts-eslint";
import type { Type } from "typescript";
import { AST_NODE_TYPES, ASTUtils } from "@typescript-eslint/utils";
import { RuleName } from "../enums/rule-name";
import {
    isArrowFunctionExpression,
    isConditionalExpression,
    isFunctionDeclaration,
    isFunctionExpression,
    isIdentifier,
    isJSXElement,
    isJSXExpressionContainer,
    isJSXFragment,
    isJSXIdentifier,
    isLiteral,
    isLogicalExpression,
    isReturnStatement,
    isTSExpressionWrapper,
    isVariableDeclarator,
} from "../utils/node-utils";
import { ReactComponentDetector } from "../utils/react-component-detector";
import { createRule } from "../utils/rule-utils";

type RenderContext = "componentReturn" | "jsxChild";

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

            if (type.isUnion()) {
                return type.types.every(isSafeType);
            }

            return (
                checker.getBaseTypeOfLiteralType(type) ===
                    checker.getBooleanType() ||
                type === checker.getNullType() ||
                type === checker.getUndefinedType() ||
                type === checker.getNeverType()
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
                    return "jsxChild";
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
                                attribute.type ===
                                    AST_NODE_TYPES.JSXSpreadAttribute ||
                                (isJSXIdentifier(attribute.name) &&
                                    attribute.name.name ===
                                        "dangerouslySetInnerHTML")
                        )
                    ) {
                        return "jsxChild";
                    }
                }

                return undefined;
            }

            let fn = parent;

            if (isReturnStatement(parent)) {
                fn = sourceCode
                    .getAncestors(parent)
                    .reverse()
                    .find(
                        (ancestor) =>
                            isArrowFunctionExpression(ancestor) ||
                            isFunctionDeclaration(ancestor) ||
                            isFunctionExpression(ancestor)
                    );
            }

            if (
                !isArrowFunctionExpression(fn) &&
                !isFunctionDeclaration(fn) &&
                !isFunctionExpression(fn)
            ) {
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

                const report = {
                    messageId: "preferConditionalRender" as const,
                    node,
                };
                const [testStart, testEnd] = test.range;
                const [consequentStart, consequentEnd] = consequent.range;
                const hasCommentsToPreserve = sourceCode
                    .getCommentsInside(node)
                    .some(
                        ({ range: [start, end] }) =>
                            (start < testStart || end > testEnd) &&
                            (start < consequentStart || end > consequentEnd)
                    );

                if (hasCommentsToPreserve) {
                    context.report(report);

                    return;
                }

                const testText = sourceCode.getText(test);
                const simpleTest =
                    test.type === AST_NODE_TYPES.BinaryExpression ||
                    test.type === AST_NODE_TYPES.CallExpression ||
                    test.type === AST_NODE_TYPES.ChainExpression ||
                    test.type === AST_NODE_TYPES.Identifier ||
                    test.type === AST_NODE_TYPES.Literal ||
                    test.type === AST_NODE_TYPES.MemberExpression ||
                    test.type === AST_NODE_TYPES.UnaryExpression;
                const left =
                    simpleTest && !ASTUtils.isParenthesized(test, sourceCode)
                        ? testText
                        : `(${testText})`;

                const fix = (fixer: RuleFixer) =>
                    fixer.replaceText(
                        node,
                        `${left} && ${sourceCode.getText(consequent)}`
                    );

                if (renderContext === "jsxChild") {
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
                "Prefer logical AND for JSX conditional rendering when falsy values render nothing.",
        },
        fixable: "code",
        hasSuggestions: true,
        messages: {
            preferConditionalRender:
                "Use logical AND to conditionally render this JSX.",
            useLogicalAnd: "Replace the ternary with a logical AND expression.",
        },
        schema: [],
        type: "suggestion",
    },
    name: RuleName.PreferConditionalRender,
});

export { preferConditionalRender };
