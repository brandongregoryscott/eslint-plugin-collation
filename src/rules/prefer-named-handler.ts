import type { TSESTree } from "@typescript-eslint/utils";
import type { Scope } from "@typescript-eslint/utils/ts-eslint";
import { ASTUtils } from "@typescript-eslint/utils";
import isEmpty from "lodash/isEmpty";
import isString from "lodash/isString";
import upperFirst from "lodash/upperFirst";
import { RuleName } from "../enums/rule-name";
import {
    isArrowFunctionExpression,
    isAssignmentPattern,
    isChainExpression,
    isFunctionExpression,
    isIdentifier,
    isJSXAttribute,
    isJSXExpressionContainer,
    isJSXIdentifier,
    isLiteral,
    isMemberExpression,
    isObjectPattern,
    isProperty,
    isThisExpression,
    isVariableDeclarator,
    unwrapExpression,
} from "../utils/node-utils";
import { createRule } from "../utils/rule-utils";

const EVENT_ATTRIBUTE_PATTERN = /^on[A-Z]/u;

const NAMED_HANDLER_PATTERN = /^handle[A-Z]/u;

const preferNamedHandler = createRule({
    create(context) {
        const { sourceCode } = context;

        function propertyName(
            node: TSESTree.MemberExpression
        ): string | undefined {
            if (!node.computed && isIdentifier(node.property)) {
                return node.property.name;
            }

            if (
                node.computed &&
                isLiteral(node.property) &&
                isString(node.property.value)
            ) {
                return node.property.value;
            }

            return undefined;
        }

        function isPropsParameter(identifier: TSESTree.Identifier): boolean {
            const variable = ASTUtils.findVariable(
                sourceCode.getScope(identifier),
                identifier
            );

            return (
                variable?.defs.some((def) => def.type === "Parameter") ?? false
            );
        }

        function isPropsAccess(node: TSESTree.Node): boolean {
            const member = isChainExpression(node) ? node.expression : node;

            if (!isMemberExpression(member)) {
                return false;
            }

            const name = propertyName(member);

            if (name == null || !EVENT_ATTRIBUTE_PATTERN.test(name)) {
                return false;
            }

            const { object } = member;

            if (isIdentifier(object) && object.name === "props") {
                return isPropsParameter(object);
            }

            return (
                isMemberExpression(object) &&
                isThisExpression(object.object) &&
                propertyName(object) === "props"
            );
        }

        function isDestructuredProp(identifier: TSESTree.Identifier): boolean {
            const variable = ASTUtils.findVariable(
                sourceCode.getScope(identifier),
                identifier
            );

            if (variable == null) {
                return false;
            }

            return variable.identifiers.some((declared) => {
                let current: TSESTree.Node = declared;

                // Walk through `onClick = () => {}` defaults to the Property.
                while (isAssignmentPattern(current.parent)) {
                    current = current.parent;
                }

                if (
                    !isProperty(current.parent) ||
                    !isObjectPattern(current.parent.parent)
                ) {
                    return false;
                }

                const def = variable.defs.find(
                    (item) => item.type === "Parameter"
                );

                if (def != null) {
                    return true;
                }

                // Body-level `const { onClick } = props` / `= this.props`.
                const declarator = current.parent.parent.parent;

                if (!isVariableDeclarator(declarator)) {
                    return false;
                }

                const { init } = declarator;

                return (
                    (isIdentifier(init) &&
                        init.name === "props" &&
                        isPropsParameter(init)) ||
                    (isMemberExpression(init) &&
                        isThisExpression(init.object) &&
                        propertyName(init) === "props")
                );
            });
        }

        function isThisHandler(node: TSESTree.Node): boolean {
            const member = isChainExpression(node) ? node.expression : node;

            if (
                !isMemberExpression(member) ||
                !isThisExpression(member.object)
            ) {
                return false;
            }

            const name = propertyName(member);

            return name != null && !NAMED_HANDLER_PATTERN.test(name);
        }

        function nameIsTaken(
            scope: ReturnType<typeof sourceCode.getScope>,
            name: string,
            except: Scope.Variable
        ): boolean {
            let current: null | typeof scope = scope;

            while (current != null) {
                if (
                    current.variables.some(
                        (variable) =>
                            variable.name === name && variable !== except
                    )
                ) {
                    return true;
                }

                current = current.upper;
            }

            return false;
        }

        function isSameEventReference(
            reference: Scope.Reference,
            attributeName: string
        ): boolean {
            const { identifier } = reference;

            if (!isJSXExpressionContainer(identifier.parent)) {
                return false;
            }

            const attribute = identifier.parent.parent;

            return (
                isJSXAttribute(attribute) &&
                isJSXIdentifier(attribute.name) &&
                attribute.name.name === attributeName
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

            const attributeName = node.name.name;
            const expression = unwrapExpression(node.value.expression);
            const handlerName = `handle${upperFirst(attributeName.slice(2))}`;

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

            if (isThisHandler(expression)) {
                context.report({
                    messageId: "useNamedHandler",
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

            if (
                variable == null ||
                isEmpty(variable.defs) ||
                variable.defs.some((def) => def.type === "ImportBinding") ||
                nameIsTaken(
                    sourceCode.getScope(expression),
                    handlerName,
                    variable
                ) ||
                !variable.references
                    .filter((reference) => !reference.isWrite())
                    .every((reference) =>
                        isSameEventReference(reference, attributeName)
                    )
            ) {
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
