import { codeBlock } from "common-tags";
import tsEslint from "typescript-eslint";
import { createTsxRuleTester, RuleTester } from "../test/test-utils";
import { noArrayTestCases } from "./no-array-test-cases";

const ruleTester = createTsxRuleTester();

// Angle-bracket assertions don't parse in TSX.
const tsRuleTester = new RuleTester({
    languageOptions: { parser: tsEslint.parser },
});

const ERRORS = [{ messageId: "noArrayTestCases" as const }];

ruleTester.run("noArrayTestCases", noArrayTestCases, {
    invalid: [
        {
            code: codeBlock`
                it.each([
                    ["KATSEYE", "katseye"],
                    ["Beyoncé", "beyonce"],
                ])("turns %j into %j", (name, slug) => {});
            `,
            errors: ERRORS,
            name: "reports a table of arrays once",
        },
        {
            code: 'it.each([["a"], ["b"]])("accepts %s", (value) => {});',
            errors: ERRORS,
            name: "reports arrays with one value",
        },
        {
            code: 'it.each([{ name: "a" }, ["b"]])("accepts %s", (value) => {});',
            errors: ERRORS,
            name: "reports arrays mixed with objects",
        },
        {
            code: 'it.each([["a", 1]] as const)("accepts %s", (name, count) => {});',
            errors: ERRORS,
            name: "reports tables marked as const",
        },
        {
            code: 'it.each([["a", 1] as const] satisfies Case[])("accepts %s", (name) => {});',
            errors: ERRORS,
            name: "reports rows and tables with TypeScript wrappers",
        },
        {
            code: codeBlock`
                const CASES = [["a", 1]] as const;

                it.each(CASES)("accepts %s", (name, count) => {});
            `,
            errors: [{ line: 3, messageId: "noArrayTestCases" }],
            name: "reports tables declared as constants",
        },
        ...[
            "describe.each",
            "it.for",
            "it.only.each",
            "it.skipIf(isWindows).each",
            "suite.each",
            "test.concurrent.for",
            "test.each",
        ].map((method) => ({
            code: `${method}([["a", 1]])("accepts %s", () => {});`,
            errors: ERRORS,
            name: `reports ${method}`,
        })),
    ],
    valid: [
        {
            code: 'it.each([{ name: "KATSEYE", slug: "katseye" }])("turns $name into $slug", (testCase) => {});',
            name: "allows objects",
        },
        {
            code: 'it.each(["a", 1, null])("accepts %s", (value) => {});',
            name: "allows single values",
        },
        {
            code: 'it.each([{ values: ["a", "b"] }])("accepts $values", (testCase) => {});',
            name: "allows arrays inside objects",
        },
        {
            code: codeBlock`
                it.each\`
                    name         | slug
                    \${"KATSEYE"} | \${"katseye"}
                \`("turns $name into $slug", (testCase) => {});
            `,
            name: "allows template tables, which name their columns",
        },
        {
            code: codeBlock`
                import { CASES } from "./cases";

                it.each(CASES)("accepts %s", (value) => {});
            `,
            name: "ignores tables from other files",
        },
        {
            code: codeBlock`
                let cases = [["a", 1]];

                cases = [];
                it.each(cases)("accepts %s", (value) => {});
            `,
            name: "ignores tables that can be reassigned",
        },
        {
            code: "lodash.each([[1, 2]], (pair) => {});",
            name: "ignores each on other objects",
        },
        {
            code: "it.each()('accepts', () => {});",
            name: "ignores calls without a table",
        },
    ],
});

tsRuleTester.run("noArrayTestCases in TypeScript files", noArrayTestCases, {
    invalid: [
        {
            code: 'it.each(<const>[["a", 1]])("accepts %s", (name, count) => {});',
            errors: ERRORS,
            name: "reports tables with angle-bracket assertions",
        },
        {
            code: 'it.each([, <const>["a", 1]])("accepts %s", (name, count) => {});',
            errors: ERRORS,
            name: "reports rows with angle-bracket assertions, next to array holes",
        },
    ],
    valid: [
        {
            code: 'it.each(<const>[{ name: "a" }])("accepts $name", (testCase) => {});',
            name: "allows objects in tables with angle-bracket assertions",
        },
    ],
});
