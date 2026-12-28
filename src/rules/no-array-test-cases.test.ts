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

const suggest = (output: string) => [
    {
        messageId: "noArrayTestCases" as const,
        suggestions: [{ messageId: "useObjectTestCases" as const, output }],
    },
];

ruleTester.run("noArrayTestCases", noArrayTestCases, {
    invalid: [
        {
            code: codeBlock`
                it.each([
                    ["Hello World", "hello-world"],
                    ["Foo Bar", "foo-bar"],
                ])("turns %j into %j", (name, slug) => {});
            `,
            errors: suggest(codeBlock`
                it.each([
                    { name: "Hello World", slug: "hello-world" },
                    { name: "Foo Bar", slug: "foo-bar" },
                ])("turns $name into $slug", ({ name, slug }) => {});
            `),
            name: "reports a table of arrays once",
        },
        {
            code: 'it.each([["a"], ["b"]])("accepts %s", (value) => {});',
            errors: suggest(
                'it.each([{ value: "a" }, { value: "b" }])("accepts $value", ({ value }) => {});'
            ),
            name: "reports arrays with one value",
        },
        {
            code: 'it.each([["a", 1]] as const)("accepts %s", (name, count) => {});',
            errors: suggest(
                'it.each([{ name: "a", count: 1 }] as const)("accepts $name", ({ name, count }) => {});'
            ),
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
            errors: [
                {
                    line: 3,
                    messageId: "noArrayTestCases",
                    suggestions: [
                        {
                            messageId: "useObjectTestCases",
                            output: codeBlock`
                                const CASES = [{ name: "a", count: 1 }] as const;

                                it.each(CASES)("accepts $name", ({ name, count }) => {});
                            `,
                        },
                    ],
                },
            ],
            name: "reports tables declared as constants",
        },
        {
            code: codeBlock`
                it.each([
                    // The usual slug.
                    [
                        "Hello World",
                        "hello-world", // Lowercase
                    ],
                    ["", /* Nothing to convert */ (null)],
                ])("%j", (name, slug) => {});
            `,
            errors: suggest(codeBlock`
                it.each([
                    // The usual slug.
                    {
                        name: "Hello World",
                        slug: "hello-world", // Lowercase
                    },
                    { name: "", /* Nothing to convert */ slug: (null) },
                ])("$name", ({ name, slug }) => {});
            `),
            name: "keeps comments, line breaks and parentheses in the suggestion",
        },
        {
            code: 'it.each([["a"]])("works %#", (value) => {});',
            errors: suggest(
                'it.each([{ value: "a" }])("works %#", ({ value }) => {});'
            ),
            name: "keeps an index placeholder on its own in the suggestion",
        },
        {
            code: codeBlock`
                import { it } from "vitest";

                it.each([["a"]])("%# %$: %s", (value) => {});
            `,
            errors: suggest(codeBlock`
                import { it } from "vitest";

                it.each([{ value: "a" }])("%# %$: $value", ({ value }) => {});
            `),
            name: "keeps index and test number placeholders in the suggestion for Vitest",
        },
        {
            code: codeBlock`
                it.each([[name, ["a"]]])("accepts %s", (name, values) => {});
            `,
            errors: suggest(codeBlock`
                it.each([{ name, values: ["a"] }])("accepts $name", ({ name, values }) => {});
            `),
            name: "suggests shorthand properties and leaves nested arrays",
        },
        {
            code: codeBlock`
                it.each([["a", 1], ["b"], []])("accepts %s", (name: string, count?: number) => {});
            `,
            errors: suggest(codeBlock`
                it.each([{ name: "a", count: 1 }, { name: "b" }, {}])("accepts $name", ({ name, count }: { name: string; count?: number }) => {});
            `),
            name: "suggests types for annotated parameters and leaves out missing values",
        },
        {
            code: codeBlock`
                it.each([["a"]])("works", { timeout: 10 }, async value => {});
            `,
            errors: suggest(codeBlock`
                it.each([{ value: "a" }])("works", { timeout: 10 }, async ({ value }) => {});
            `),
            name: "adds parentheses around a bare parameter in the suggestion",
        },
        {
            code: codeBlock`
                it.for([["a", 1]])("accepts %s", ([name, count], { expect }) => {});
            `,
            errors: suggest(codeBlock`
                it.for([{ name: "a", count: 1 }])("accepts $name", ({ name, count }, { expect }) => {});
            `),
            name: "suggests objects for the array pattern of a for callback",
        },
        ...[
            {
                code: 'it.each<[string, number]>([["a", 1]])("accepts %s", (name, count) => {});',
                reason: "a type argument describes the rows",
            },
            {
                code: 'it.each([["a", 1]] satisfies Case[])("accepts %s", (name, count) => {});',
                reason: "a type describes the table",
            },
            {
                code: 'it.each([["a", 1] as Case])("accepts %s", (name, count) => {});',
                reason: "a type describes a row",
            },
            {
                code: 'it.each([["a", 1]])("accepts %s", handleCase);',
                reason: "the callback is declared elsewhere",
            },
            {
                code: 'it.each([["a", 1]])("accepts %s", (name) => {});',
                reason: "a value has no parameter",
            },
            {
                code: 'it.each([["a"]])("accepts %s", (name, done) => {});',
                reason: "a parameter has no value",
            },
            {
                code: 'it.each([["a", { count: 1 }]])("accepts %s", (name, { count }) => {});',
                reason: "a parameter is destructured",
            },
            {
                code: 'it.each([["a", 1]])("accepts %s", (name, ...rest) => {});',
                reason: "a parameter takes the rest",
            },
            {
                code: 'it.each([["a", 1]])("accepts %s", (name: string, count) => {});',
                reason: "only some parameters are typed",
            },
            {
                code: 'it.each([["a", 1]])("accepts %s", (name, /* Total */ count) => {});',
                reason: "the parameters have comments",
            },
            {
                code: 'it.each([["a", 1]])("accepts %s", function (name, count) { check(arguments); });',
                reason: "the callback uses arguments",
            },
            {
                code: 'it.each([["a", ...rest]])("accepts %s", (name, count) => {});',
                reason: "a row spreads another array",
            },
            {
                code: 'it.each([...BASE_CASES, ["a", 1]])("accepts %s", (name, count) => {});',
                reason: "the table spreads other cases",
            },
            {
                code: 'it.each([["a", , 1]])("accepts %s", (name, empty, count) => {});',
                reason: "a row has a hole",
            },
            {
                code: 'it.each([["a", 1]])(TITLE, (name, count) => {});',
                reason: "the title is declared elsewhere",
            },
            {
                code: 'it.each([["a", 1]])("ends with %s.", (name, count) => {});',
                reason: "the title would read a dot as part of the name",
            },
            {
                code: 'it.each([["a", 1]])("accepts %s at 100%%", (name, count) => {});',
                reason: "the title has an escaped percent sign",
            },
            {
                code: 'it.each([["a", 1]])("accepts %s for $5", (name, count) => {});',
                reason: "the title has a dollar sign",
            },
            {
                code: 'it.each([["a", 1]])("%#: %s", (name, count) => {});',
                reason: "the title mixes an index with other placeholders, which Jest doesn't fill in",
            },
            {
                code: 'it.each([["a", 1]])("%$: works", (name, count) => {});',
                reason: "the title has a test number, which Jest only fills in for arrays",
            },
            {
                code: 'it.each([["a"]])("turns %s into %s", (name) => {});',
                reason: "the title has more placeholders than names",
            },
            {
                code: 'it.for([["a", 1]])("accepts %s", (testCase) => {});',
                reason: "a for callback takes the whole row",
            },
            {
                code: codeBlock`
                export const CASES = [["a", 1]];

                it.each(CASES)("accepts %s", (name, count) => {});
            `,
                reason: "the table is exported",
            },
            {
                code: codeBlock`
                const CASES = [["a", 1]];

                it.each(CASES)("accepts %s", (name, count) => {});
                check(CASES);
            `,
                reason: "the table is used elsewhere",
            },
            {
                code: codeBlock`
                const CASES: Case[] = [["a", 1]];

                it.each(CASES)("accepts %s", (name, count) => {});
            `,
                reason: "the table has a declared type",
            },
        ].map((testCase) => ({
            code: testCase.code,
            errors: [
                { messageId: "noArrayTestCases" as const, suggestions: [] },
            ],
            name: `reports without a suggestion when ${testCase.reason}`,
        })),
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
            code: 'it.each([{ name: "Hello World", slug: "hello-world" }])("turns $name into $slug", (testCase) => {});',
            name: "allows objects",
        },
        {
            code: 'it.each(["a", 1, null])("accepts %s", (value) => {});',
            name: "allows single values",
        },
        {
            code: 'it.each([undefined, [], ["a"]])("accepts %j", (values) => {});',
            name: "allows arrays mixed with other values, which are passed as they are",
        },
        {
            code: 'it.each([...BASE_CASES, "a"])("accepts %s", (value) => {});',
            name: "allows single values next to spread cases",
        },
        {
            code: 'it.each([...BASE_CASES])("accepts %s", (value) => {});',
            name: "ignores tables with only spread cases",
        },
        {
            code: 'it.each([])("accepts %s", (value) => {});',
            name: "allows empty tables",
        },
        {
            code: 'it.each([{ values: ["a", "b"] }])("accepts $values", (testCase) => {});',
            name: "allows arrays inside objects",
        },
        {
            code: codeBlock`
                it.each\`
                    name             | slug
                    \${"Hello World"} | \${"hello-world"}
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
            errors: suggest(
                'it.each(<const>[{ name: "a", count: 1 }])("accepts $name", ({ name, count }) => {});'
            ),
            name: "reports tables with angle-bracket assertions",
        },
        {
            code: 'it.each([, <const>["a", 1]])("accepts %s", (name, count) => {});',
            errors: suggest(
                'it.each([, <const>{ name: "a", count: 1 }])("accepts $name", ({ name, count }) => {});'
            ),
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
