import type { TSESLint, TSESTree } from "@typescript-eslint/utils";
import { ASTUtils } from "@typescript-eslint/utils";
import isEmpty from "lodash/isEmpty";
import { RuleName } from "../enums/rule-name";
import {
    isArrayExpression,
    isCallExpression,
    isIdentifier,
    isMemberExpression,
    isVariableDeclarator,
    unwrapExpression,
} from "../utils/node-utils";
import { createRule } from "../utils/rule-utils";
import { createObjectTestCasesFix } from "../utils/test-case-fixer";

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

                if (!isArrayExpression(cases)) {
                    return;
                }

                const rows = getArrayRows(cases);

                if (isEmpty(rows)) {
                    return;
                }

                const fix = createObjectTestCasesFix(node, rows, source);

                context.report({
                    messageId: "noArrayTestCases",
                    node: table,
                    suggest:
                        fix !== null
                            ? [{ fix, messageId: "useObjectTestCases" }]
                            : [],
                });
            },
        };
    },
    defaultOptions: [],
    meta: {
        docs: {
            description:
                "Require parameterized test cases to be objects with named properties.",
        },
        hasSuggestions: true,
        messages: {
            noArrayTestCases:
                "Use objects with named properties for test cases, instead of arrays.",
            useObjectTestCases:
                "Convert to objects named after the callback parameters.",
        },
        schema: [],
        type: "suggestion",
    },
    name: RuleName.NoArrayTestCases,
});

function getArrayRows(
    table: TSESTree.ArrayExpression
): TSESTree.ArrayExpression[] {
    const elements = table.elements.filter((element) => element !== null);
    const rows = elements
        .map((element) => unwrapExpression(element))
        .filter(isArrayExpression);

    return rows.length === elements.length ? rows : [];
}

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
    const node = unwrapExpression(table);

    if (!isIdentifier(node)) {
        return node;
    }

    const variable = ASTUtils.findVariable(source.getScope(node), node);
    const definition = variable?.defs[0]?.node;

    return isVariableDeclarator(definition) &&
        isIdentifier(definition.id) &&
        definition.parent.kind === "const"
        ? unwrapExpression(definition.init)
        : null;
}

export { noArrayTestCases };
