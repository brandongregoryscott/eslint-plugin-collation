import type { TSESTree } from "@typescript-eslint/utils";
import type { FunctionNode } from "../utils/ast";
import { RuleName } from "../enums/rule-name";
import { ReactComponentDetector } from "../utils/react-component-detector";
import { createRule } from "../utils/rule-utils";

const singleComponentPerModule = createRule({
    create(context) {
        const detector = new ReactComponentDetector(context.sourceCode);
        let hasComponent = false;

        function checkComponent(node: TSESTree.Node) {
            if (hasComponent) {
                context.report({ messageId: "extractComponent", node });
            }

            hasComponent = true;
        }

        function checkFunction(node: FunctionNode) {
            if (detector.isComponent(node)) {
                checkComponent(node);
            }
        }

        function checkClass(
            node: TSESTree.ClassDeclaration | TSESTree.ClassExpression
        ) {
            if (
                node.superClass != null &&
                detector.isComponentSuperclass(node.superClass)
            ) {
                checkComponent(node);
            }
        }

        return {
            ArrowFunctionExpression: checkFunction,
            ClassDeclaration: checkClass,
            ClassExpression: checkClass,
            FunctionDeclaration: checkFunction,
            FunctionExpression: checkFunction,
        };
    },
    defaultOptions: [],
    meta: {
        docs: { description: "Keep one React component per module." },
        messages: {
            extractComponent:
                "Extract this React component into its own module. Keep one React component per module.",
        },
        schema: [],
        type: "suggestion",
    },
    name: RuleName.SingleComponentPerModule,
});

export { singleComponentPerModule };
