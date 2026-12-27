import type { TSESLint, TSESTree } from "@typescript-eslint/utils";
import { ASTUtils } from "@typescript-eslint/utils";
import { RuleName } from "../enums/rule-name";
import {
    isArrayExpression,
    isCallExpression,
    isIdentifier,
    isMemberExpression,
    isTSExpressionWrapper,
    isVariableDeclarator,
} from "../utils/node-utils";
import { createRule } from "../utils/rule-utils";

const TABLE_METHODS = new Set(["each", "for"]);

const TEST_FUNCTIONS = new Set(["describe", "it", "suite", "test"]);

const noArrayTestCases = createRule({
    create(context) {
        const source = context.sourceCode;

        return {
            CallExpression(node) {
                const [table] = node.arguments;

                if (table === undefined || !isTableMethod(node.callee)) {
                    return;
                }

                const cases = resolveTable(table, source);

                if (
                    isArrayExpression(cases) &&
                    cases.elements.some((element) =>
                        isArrayExpression(unwrap(element))
                    )
                ) {
                    context.report({
                        messageId: "noArrayTestCases",
                        node: table,
                    });
                }
            },
        };
    },
    defaultOptions: [],
    meta: {
        docs: {
            description:
                "Require parameterized test cases to be objects with named properties.",
        },
        messages: {
            noArrayTestCases:
                "Use objects with named properties for test cases, instead of arrays.",
        },
        schema: [],
        type: "suggestion",
    },
    name: RuleName.NoArrayTestCases,
});

/** Matches `it.each` and modified forms, such as `it.only.each` and `it.skipIf(condition).each`. */
function isTableMethod(callee: TSESTree.Node): boolean {
    if (
        !isMemberExpression(callee) ||
        callee.computed ||
        !isIdentifier(callee.property) ||
        !TABLE_METHODS.has(callee.property.name)
    ) {
        return false;
    }

    let current: TSESTree.Node = callee.object;

    while (isMemberExpression(current) || isCallExpression(current)) {
        current = isMemberExpression(current) ? current.object : current.callee;
    }

    return isIdentifier(current) && TEST_FUNCTIONS.has(current.name);
}

/** Follows a table declared as a constant in the same file. */
function resolveTable(
    table: TSESTree.Node,
    source: Readonly<TSESLint.SourceCode>
): null | TSESTree.Node {
    const node = unwrap(table);

    if (!isIdentifier(node)) {
        return node;
    }

    const variable = ASTUtils.findVariable(source.getScope(node), node);
    const definition = variable?.defs[0]?.node;

    return isVariableDeclarator(definition) &&
        isIdentifier(definition.id) &&
        definition.parent.kind === "const"
        ? unwrap(definition.init)
        : null;
}

/** Removes TypeScript wrappers, such as `as const` and `satisfies`. */
function unwrap(node: null | TSESTree.Node): null | TSESTree.Node {
    let current = node;

    while (isTSExpressionWrapper(current)) {
        current = current.expression;
    }

    return current;
}

export { noArrayTestCases };
