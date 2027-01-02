import type { TSESTree } from "@typescript-eslint/utils";
import { ASTUtils } from "@typescript-eslint/utils";
import isEmpty from "lodash/isEmpty";
import upperFirst from "lodash/upperFirst";
import { RuleName } from "../enums/rule-name";
import {
    isArrowFunctionExpression,
    isFunctionExpression,
    isIdentifier,
    isJSXAttribute,
    isJSXExpressionContainer,
    isJSXIdentifier,
    isMemberExpression,
    isObjectPattern,
    isProperty,
    isThisExpression,
    isTSExpressionWrapper,
} from "../utils/node-utils";
import { createRule } from "../utils/rule-utils";

const EVENT_ATTRIBUTE_PATTERN = /^on[A-Z]/u;

const NAMED_HANDLER_PATTERN = /^handle[A-Z]/u;

const preferNamedHandler = createRule({
    create(context) {
        const { sourceCode } = context;

        function unwrap(node: TSESTree.Node): TSESTree.Node {
            let current = node;

            while (isTSExpressionWrapper(current)) {
                current = current.expression;
            }

            return current;
        }

        function isDestructuredProp(identifier: TSESTree.Identifier): boolean {
            const variable = ASTUtils.findVariable(
                sourceCode.getScope(identifier),
                identifier
            );

            if (variable == null) {
                return false;
            }

            return variable.defs.some(
                (def) =>
                    def.type === "Parameter" &&
                    variable.identifiers.some(
                        (declared) =>
                            isProperty(declared.parent) &&
                            isObjectPattern(declared.parent.parent) &&
                            declared.parent.value === declared
                    )
            );
        }

        function isPropsAccess(node: TSESTree.Node): boolean {
            if (!isMemberExpression(node) || node.computed) {
                return false;
            }

            const { object, property } = node;

            if (
                !isIdentifier(property) ||
                !EVENT_ATTRIBUTE_PATTERN.test(property.name)
            ) {
                return false;
            }

            if (isIdentifier(object) && object.name === "props") {
                return true;
            }

            return (
                isMemberExpression(object) &&
                !object.computed &&
                isThisExpression(object.object) &&
                isIdentifier(object.property) &&
                object.property.name === "props"
            );
        }

        function check(node: TSESTree.JSXAttribute) {
            if (
                !isJSXIdentifier(node.name) ||
                !EVENT_ATTRIBUTE_PATTERN.test(node.name.name) ||
                !isJSXExpressionContainer(node.value)
            ) {
                return;
            }

            const expression = unwrap(node.value.expression);
            const handlerName = `handle${upperFirst(node.name.name.slice(2))}`;

            if (
                isArrowFunctionExpression(expression) ||
                isFunctionExpression(expression)
            ) {
                context.report({
                    messageId: "useNamedHandler",
                    node: expression,
                });

                return;
            }

            if (isPropsAccess(expression)) {
                context.report({
                    messageId: "destructurePropHandler",
                    node: expression,
                });

                return;
            }

            if (!isIdentifier(expression)) {
                return;
            }

            if (NAMED_HANDLER_PATTERN.test(expression.name)) {
                return;
            }

            if (
                EVENT_ATTRIBUTE_PATTERN.test(expression.name) &&
                isDestructuredProp(expression)
            ) {
                return;
            }

            const variable = ASTUtils.findVariable(
                sourceCode.getScope(expression),
                expression
            );

            if (variable == null || isEmpty(variable.defs)) {
                context.report({
                    messageId: "useNamedHandler",
                    node: expression,
                });

                return;
            }

            // Rename only local bindings; imports/globals are reported without a fix.
            if (variable.defs.some((def) => def.type === "ImportBinding")) {
                context.report({
                    messageId: "useNamedHandler",
                    node: expression,
                });

                return;
            }

            const targets = new Set<TSESTree.Identifier>(
                [
                    ...variable.identifiers,
                    ...variable.references.map(
                        (reference) => reference.identifier
                    ),
                ].filter(isIdentifier)
            );

            context.report({
                fix: (fixer) =>
                    [...targets].map((target) =>
                        fixer.replaceText(target, handlerName)
                    ),
                messageId: "useNamedHandler",
                node: expression,
            });
        }

        return { JSXAttribute: check };
    },
    defaultOptions: [],
    meta: {
        docs: {
            description:
                "Require named handleX handlers for JSX event attributes, allowing destructured onX prop pass-throughs.",
        },
        fixable: "code",
        messages: {
            destructurePropHandler:
                "Destructure this handler from props instead of accessing it through props.",
            useNamedHandler:
                "Use a named handleX handler for this JSX event attribute.",
        },
        schema: [],
        type: "suggestion",
    },
    name: RuleName.PreferNamedHandler,
});

export { preferNamedHandler };
