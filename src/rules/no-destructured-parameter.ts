import type { FunctionNode } from "../utils/ast";
import { RuleName } from "../enums/rule-name";
import { SafetyClassification } from "../enums/safety-classification";
import {
    isArrowFunctionExpression,
    isCallExpression,
} from "../utils/node-utils";
import { ParameterMover } from "../utils/parameter-mover";
import { ReactComponentDetector } from "../utils/react-component-detector";
import { createRule } from "../utils/rule-utils";

type Options = {
    allowArrowFunctionCallbacks?: boolean;
};

const noDestructuredParameter = createRule<[Options], "destructureInBody">({
    create(context, ruleOptions) {
        const [options] = ruleOptions;
        const mover = new ParameterMover(context.sourceCode);
        const react = new ReactComponentDetector(context.sourceCode);

        function check(node: FunctionNode) {
            const isComponent = react.isComponent(node);

            if (
                !isComponent &&
                options.allowArrowFunctionCallbacks === true &&
                isArrowFunctionExpression(node) &&
                isCallExpression(node.parent) &&
                node.parent.arguments.includes(node)
            ) {
                return;
            }

            const moves = mover.plan({
                baseName: (index) =>
                    isComponent && index === 0 ? "props" : "parameter",
                node,
            });
            const safe =
                mover.safety(node, moves) === SafetyClassification.Safe;

            for (const move of moves) {
                context.report({
                    fix: safe
                        ? (fixer) => mover.fix(node, moves, fixer)
                        : undefined,
                    messageId: "destructureInBody",
                    node: move.pattern,
                });
            }
        }

        return {
            ArrowFunctionExpression: check,
            FunctionDeclaration: check,
            FunctionExpression: check,
            TSCallSignatureDeclaration: check,
            TSConstructorType: check,
            TSConstructSignatureDeclaration: check,
            TSDeclareFunction: check,
            TSEmptyBodyFunctionExpression: check,
            TSFunctionType: check,
            TSMethodSignature: check,
        };
    },
    defaultOptions: [{ allowArrowFunctionCallbacks: true }],
    meta: {
        docs: { description: "Destructure parameters in the function body." },
        fixable: "code",
        messages: {
            destructureInBody:
                "Move parameter destructuring into the function body.",
        },
        schema: [
            {
                additionalProperties: false,
                properties: {
                    allowArrowFunctionCallbacks: {
                        description:
                            "Allow destructured parameters in arrow functions passed directly as call arguments.",
                        type: "boolean",
                    },
                },
                type: "object",
            },
        ],
        type: "suggestion",
    },
    name: RuleName.NoDestructuredParameter,
});

export { noDestructuredParameter };
