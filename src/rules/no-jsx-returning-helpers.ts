import type { TSESTree } from "@typescript-eslint/utils";
import upperFirst from "lodash/upperFirst";
import type { FunctionNode } from "../utils/ast";
import { RuleName } from "../enums/rule-name";
import {
    isIdentifier,
    isLiteral,
    isMethodDefinition,
    isPrivateIdentifier,
    isProperty,
    isPropertyDefinition,
    isTSAsExpression,
    isTSNonNullExpression,
    isTSSatisfiesExpression,
    isVariableDeclarator,
} from "../utils/node-utils";
import { planFunctionComponentConversion } from "../utils/react-component-conversion";
import { ReactComponentDetector } from "../utils/react-component-detector";
import { createRule } from "../utils/rule-utils";

const noJsxReturningHelpers = createRule({
    create(context) {
        const { sourceCode } = context;
        const react = new ReactComponentDetector(sourceCode);

        function check(node: FunctionNode): void {
            let current: TSESTree.Node = node;

            while (
                isTSAsExpression(current.parent) ||
                isTSNonNullExpression(current.parent) ||
                isTSSatisfiesExpression(current.parent)
            ) {
                current = current.parent;
            }

            const { parent } = current;
            let name: TSESTree.Node | undefined;

            if (isVariableDeclarator(parent) && isIdentifier(parent.id)) {
                name = parent.id;
            } else if (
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

                if (
                    !isProperty(parent) &&
                    !parent.static &&
                    (isPropertyDefinition(parent) ||
                        parent.kind === "method") &&
                    ((isIdentifier(key) &&
                        !parent.computed &&
                        key.name === "render") ||
                        (isLiteral(key) && key.value === "render"))
                ) {
                    const { superClass } = parent.parent.parent;

                    if (
                        superClass != null &&
                        react.isComponentSuperclass(superClass)
                    ) {
                        return;
                    }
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
                isIdentifier(name) && /^[a-z][A-Za-z0-9]*$/u.test(name.name)
                    ? upperFirst(name.name.replace(/^render(?=[A-Z])/u, ""))
                    : undefined;
            const edits =
                componentName == null
                    ? undefined
                    : planFunctionComponentConversion(
                          node,
                          componentName,
                          sourceCode
                      );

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
