import type { TSESTree } from "@typescript-eslint/utils";
import upperFirst from "lodash/upperFirst";
import type { FunctionNode } from "../utils/ast";
import { RuleName } from "../enums/rule-name";
import { JsxUtils } from "../utils/jsx-utils";
import {
    isIdentifier,
    isLiteral,
    isMethodDefinition,
    isPrivateIdentifier,
    isProperty,
    isPropertyDefinition,
    isTSExpressionWrapper,
    isVariableDeclarator,
} from "../utils/node-utils";
import { ReactComponentDetector } from "../utils/react-component-detector";
import { createRule } from "../utils/rule-utils";

/**
 * Matches helper names eligible for a suggested component rename. The name
 * starts with a lowercase ASCII letter and continues with letters or digits.
 *
 * @example
 * SUGGESTIBLE_HELPER_NAME_PATTERN.test("renderBadge2"); // true
 * SUGGESTIBLE_HELPER_NAME_PATTERN.test("render_badge"); // false
 */
const SUGGESTIBLE_HELPER_NAME_PATTERN = /^[a-z][A-Za-z0-9]*$/u;

const noJsxReturningHelpers = createRule({
    create(context) {
        const { sourceCode } = context;
        const react = new ReactComponentDetector(sourceCode);

        function check(node: FunctionNode): void {
            let current: TSESTree.Node = node;

            while (isTSExpressionWrapper(current.parent)) {
                current = current.parent;
            }

            const { parent } = current;

            if (react.isComponentRenderMember(parent)) {
                return;
            }

            let name: TSESTree.Node | undefined;

            if (isVariableDeclarator(parent) && isIdentifier(parent.id)) {
                name = parent.id;
            }

            if (
                isMethodDefinition(parent) ||
                isPropertyDefinition(parent) ||
                isProperty(parent)
            ) {
                const { key } = parent;

                if (
                    isLiteral(key) ||
                    (!parent.computed &&
                        (isIdentifier(key) || isPrivateIdentifier(key)))
                ) {
                    name = key;
                }
            }

            if (name == null && "id" in node && isIdentifier(node.id)) {
                name = node.id;
            }

            if (
                name == null ||
                react.isComponent(node) ||
                !react.returnsJSX(node)
            ) {
                return;
            }

            const componentName =
                isIdentifier(name) &&
                SUGGESTIBLE_HELPER_NAME_PATTERN.test(name.name)
                    ? upperFirst(name.name.replace(/^render(?=[A-Z])/u, ""))
                    : undefined;
            const edits =
                componentName == null
                    ? undefined
                    : JsxUtils.planFunctionComponentConversion({
                          componentName,
                          node,
                          source: sourceCode,
                      });

            context.report({
                data: { name: sourceCode.getText(name) },
                messageId: "jsxReturningHelper",
                node: name,
                suggest:
                    edits == null
                        ? []
                        : [
                              {
                                  data: { componentName },
                                  fix: (fixer) =>
                                      edits.map(({ node: target, text }) =>
                                          fixer.replaceText(target, text)
                                      ),
                                  messageId: "convertToComponent",
                              },
                          ],
            });
        }

        return {
            ArrowFunctionExpression: check,
            FunctionDeclaration: check,
            FunctionExpression: check,
        };
    },
    defaultOptions: [],
    meta: {
        docs: {
            description:
                "Require named helpers that return JSX to be React components.",
        },
        hasSuggestions: true,
        messages: {
            convertToComponent:
                "Convert this helper to <{{componentName}} /> and update its JSX call sites.",
            jsxReturningHelper:
                "{{name}} returns JSX. Convert it to a React component and update its call sites to render it with JSX.",
        },
        schema: [],
        type: "suggestion",
    },
    name: RuleName.NoJsxReturningHelpers,
});

export { noJsxReturningHelpers };
