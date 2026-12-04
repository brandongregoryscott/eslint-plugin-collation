import type { FlatConfig } from "@typescript-eslint/utils/ts-eslint";
import { Linter } from "@typescript-eslint/utils/ts-eslint";
import { codeBlock } from "common-tags";
import chunk from "lodash/chunk";
import groupBy from "lodash/groupBy";
import sum from "lodash/sum";
import sumBy from "lodash/sumBy";
import path from "node:path";
import tsEslint from "typescript-eslint";
import { describe, expect, it } from "vitest";
import { RuleTester, runAutofixTwice } from "../test/test-utils";
import { preferLodash } from "./prefer-lodash";

const ruleTester = new RuleTester({
    languageOptions: {
        parser: tsEslint.parser,
        parserOptions: {
            ecmaVersion: 2023,
            projectService: { allowDefaultProject: ["file.ts"] },
            tsconfigRootDir: path.resolve(__dirname, "../.."),
        },
    },
});

ruleTester.run("preferLodash", preferLodash, {
    invalid: [
        ...[
            "[...Array(4).keys()]",
            "Array.from(new Array(4).keys())",
            "new Array(4).fill(0).map((_, index) => index)",
            "Array(4).fill().map((_, index) => index)",
            "[...Array(4)].map((_, index) => index)",
            "Array.from(Array(4), (_, index) => index)",
            "Array['from']({ length: 4 }, (_, index) => index)",
            "Array(4).fill(-1).map((_, index) => index)",
        ].map((expression) => ({
            code: `const result = ${expression};`,
            errors: [{ messageId: "preferLodash" as const }],
            output: codeBlock`
                import { range } from "lodash";
                const result = range(4);
            `,
        })),
        ...[
            {
                expression:
                    "Array.from({ length: 4 }, (_, index) => index + 1)",
                replacement: "range(1, 5)",
            },
            {
                expression:
                    "Array.from({ length: 4 }, (_, index) => 5 - index)",
                replacement: "range(5, 1, -1)",
            },
            {
                expression: "Array(4).fill(0).map((_, index) => index * 2)",
                replacement: "range(0, 8, 2)",
            },
            {
                expression:
                    "Array.from({ length: 4 }, (_, index) => index * -2)",
                replacement: "range(-0, -8, -2)",
            },
        ].map(({ expression, replacement }) => ({
            code: `const result = ${expression};`,
            errors: [{ messageId: "preferLodash" as const }],
            output: codeBlock`
                import { range } from "lodash";
                const result = ${replacement};
            `,
        })),
        {
            code: codeBlock`
                function indices(length: number) {
                    return Array.from({ length }, (_, index) => 1 + index);
                }
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            messageId: "reviewReplacement",
                            output: codeBlock`
                        import { range } from "lodash";
                        function indices(length: number) {
                            return range(1, 1 + length);
                        }
                    `,
                        },
                    ],
                },
            ],
            output: null,
        },
        ...[
            'index.toString().padStart(15, "0")',
            "index + 0.5",
            "9007199254740991 * index",
            "{ return compute(index); }",
        ].map((body) => ({
            code: `const result = Array.from({ length: 4 }, (_unused, index) => ${body});`,
            errors: [
                {
                    messageId: "preferLodash" as const,
                    suggestions: [
                        {
                            messageId: "reviewReplacement" as const,
                            output: codeBlock`
                        import { range } from "lodash";
                        const result = range(4).map((index) => ${body});
                    `,
                        },
                    ],
                },
            ],
            output: null,
        })),
        ...[
            {
                expression: "items.at(0)",
                method: "first",
                replacement: "first(items)",
            },
            {
                expression: "items['at'](-1)",
                method: "last",
                replacement: "last(items)",
            },
            {
                expression: "items[0] ?? 'none'",
                method: "first",
                replacement: "first(items) ?? 'none'",
            },
            {
                expression: "items.slice(-1)[0] ?? 'none'",
                method: "last",
                replacement: "last(items) ?? 'none'",
            },
            {
                expression: "items.slice(0, 1)[0] ?? 'none'",
                method: "first",
                replacement: "first(items) ?? 'none'",
            },
        ].map(({ expression, method, replacement }) => ({
            code: codeBlock`
                declare const items: readonly string[];
                const result = ${expression};
            `,
            errors: [{ messageId: "preferLodash" as const }],
            output: codeBlock`
                import { ${method} } from "lodash";
                declare const items: readonly string[];
                const result = ${replacement};
            `,
        })),
        {
            code: codeBlock`
                declare const items: readonly string[] | undefined;
                const start = items?.[0];
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { first } from "lodash";
                declare const items: readonly string[] | undefined;
                const start = first(items);
            `,
        },
        {
            code: codeBlock`
                declare const items: readonly string[] | undefined;
                const end = items?.at(-1);
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { last } from "lodash";
                declare const items: readonly string[] | undefined;
                const end = last(items);
            `,
        },
        {
            code: codeBlock`
                declare const items: (string | undefined)[];
                const result: string | undefined = items[0];
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { first } from "lodash";
                declare const items: (string | undefined)[];
                const result: string | undefined = first(items);
            `,
        },
        {
            code: codeBlock`
                declare const items: string[];
                const result: string | undefined = items[0];
                result.trim();
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            messageId: "reviewReplacement",
                            output: codeBlock`
                        import { first } from "lodash";
                        declare const items: string[];
                        const result: string | undefined = first(items);
                        result.trim();
                    `,
                        },
                    ],
                },
            ],
            name: "keeps an indexed initializer as a suggestion when its result can narrow",
            output: null,
        },
        {
            code: codeBlock`
                declare const items: string[];
                const result = items[items.length - 1];
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            messageId: "reviewReplacement",
                            output: codeBlock`
                        import { last } from "lodash";
                        declare const items: string[];
                        const result = last(items);
                    `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                function indices(length: number) {
                    return [...Array(length).keys()];
                }
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "range" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { range } from "lodash";
                            function indices(length: number) {
                                return range(length);
                            }
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: "const result = [].at(-1);",
            errors: [
                {
                    data: { method: "last", review: "" },
                    messageId: "preferLodash",
                },
            ],
            options: [{ methods: ["last"] }],
            output: codeBlock`
                import { last } from "lodash";
                const result = last([]);
            `,
        },
        {
            code: codeBlock`
                import { last as tailElement } from "lodash-es";
                declare const items: readonly string[];
                const result = items.at(-1);
            `,
            errors: [{ messageId: "preferLodash" }],
            options: [{ module: "lodash-es" }],
            output: codeBlock`
                import { last as tailElement } from "lodash-es";
                declare const items: readonly string[];
                const result = tailElement(items);
            `,
        },
        {
            code: "const result = [undefined, 1][0];",
            errors: [
                {
                    data: { method: "first", review: "" },
                    messageId: "preferLodash",
                },
            ],
            options: [{ methods: ["first"] }],
            output: codeBlock`
                import { first } from "lodash";
                const result = first([undefined, 1]);
            `,
        },
        {
            code: codeBlock`
                declare const items: readonly string[];
                const result = items[0];
            `,
            errors: [
                {
                    data: {
                        method: "first",
                        review: " Review TypeScript's element type and narrowing before replacing this index.",
                    },
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "first" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                        import { first } from "lodash";
                        declare const items: readonly string[];
                        const result = first(items);
                    `,
                        },
                    ],
                },
            ],
            name: "suggests first when its return type includes undefined",
            output: null,
        },
        {
            code: codeBlock`
                declare const items: ({ value: number } | undefined)[];
                if (items[0]) console.log(items[0].value);
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { first } from "lodash";
                            declare const items: ({ value: number } | undefined)[];
                            if (first(items)) console.log(items[0].value);
                        `,
                        },
                    ],
                },
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { first } from "lodash";
                            declare const items: ({ value: number } | undefined)[];
                            if (items[0]) console.log(first(items).value);
                        `,
                        },
                    ],
                },
            ],
            name: "does not autofix indexed reads used for control-flow narrowing",
            output: null,
        },
        {
            code: "const result = Array.from({ length: 4 }, (_, index) => index);",
            errors: [
                {
                    data: { method: "range", review: "" },
                    messageId: "preferLodash",
                },
            ],
            name: "autofixes an inline Array.from index mapper",
            output: codeBlock`
                import { range } from "lodash";
                const result = range(4);
            `,
        },
        {
            code: codeBlock`
                import { range as indices } from "lodash-es";
                const length = 4;
                const result = Array.from({ length }).map(function (_, index) {
                    return index;
                });
            `,
            errors: [
                {
                    data: { method: "range", review: "" },
                    messageId: "preferLodash",
                },
            ],
            name: "autofixes a chained index mapper using an existing alias",
            options: [{ methods: ["range"], module: "lodash-es" }],
            output: codeBlock`
                import { range as indices } from "lodash-es";
                const length = 4;
                const result = indices(length);
            `,
        },
        {
            code: codeBlock`
                declare const items: readonly string[];
                const result = Array.from({ length: items.length }, (_, index) => index);
            `,
            errors: [
                {
                    data: { method: "range", review: "" },
                    messageId: "preferLodash",
                },
            ],
            name: "autofixes an array length",
            output: codeBlock`
                import { range } from "lodash";
                declare const items: readonly string[];
                const result = range(items.length);
            `,
        },
        {
            code: codeBlock`
                function indices(length: number) {
                    return Array.from({ length }, (_, index) => index);
                }
            `,
            errors: [
                {
                    data: {
                        method: "range",
                        review: " Verify the length is a nonnegative integer within the array length limit.",
                    },
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "range" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                                import { range } from "lodash";
                                function indices(length: number) {
                                    return range(length);
                                }
                            `,
                        },
                    ],
                },
            ],
            name: "suggests range for a dynamic number",
            output: null,
        },
        {
            code: "Array.from({ length: 4 }, (_, index) => /* keep */ index);",
            errors: [{ messageId: "preferLodash", suggestions: [] }],
            name: "withholds the range fix when it would discard a comment",
            output: null,
        },
        {
            code: codeBlock`
                declare const layers: { events: { time: number }[] }[];
                const result = layers.flatMap(layer => layer.events.map(event => ({
                    time: event.time,
                }))).sort((left, right) => left.time - right.time);
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "sortBy" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                        import { sortBy } from "lodash";
                        declare const layers: { events: { time: number }[] }[];
                        const result = sortBy(layers.flatMap(layer => layer.events.map(event => ({
                            time: event.time,
                        }))), (left) => left.time);
                    `,
                        },
                    ],
                },
            ],
            name: "suggests a property iteratee for sorting mapped events",
            output: null,
        },
        {
            code: codeBlock`
                import { sortBy as sorted } from "lodash-es";
                declare const events: { position: { time: number } }[];
                events.sort(function (left, right) {
                    return left.position.time - right.position.time;
                });
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "sortBy" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                        import { sortBy as sorted } from "lodash-es";
                        declare const events: { position: { time: number } }[];
                        sorted(events, (left) => left.position.time);
                    `,
                        },
                    ],
                },
            ],
            name: "suggests nested projections using the configured import alias",
            options: [{ module: "lodash-es" }],
            output: null,
        },
        {
            code: codeBlock`
                declare const events: { time: number, duration: number }[];
                events.sort((left, right) => left.time - right.duration);
            `,
            errors: [{ messageId: "preferLodash", suggestions: [] }],
            name: "withholds sort suggestions for mismatched projections",
            output: null,
        },
        {
            code: codeBlock`
                declare const events: { time: number }[];
                events.sort((left, right) => /* keep */ left.time - right.time);
            `,
            errors: [{ messageId: "preferLodash", suggestions: [] }],
            name: "withholds sort suggestions that would discard comparator comments",
            output: null,
        },
        {
            code: codeBlock`
                declare const value: number | string;
                const result = typeof value === "number";
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { isNumber } from "lodash";
                declare const value: number | string;
                const result = isNumber(value);
            `,
        },
        {
            code: codeBlock`
                import { isString as checkString } from "lodash-es";
                declare const value: string | boolean;
                const result = "string" != typeof value;
            `,
            errors: [{ messageId: "preferLodash" }],
            options: [{ methods: ["isString"], module: "lodash-es" }],
            output: codeBlock`
                import { isString as checkString } from "lodash-es";
                declare const value: string | boolean;
                const result = !checkString(value);
            `,
        },
        {
            code: codeBlock`
                declare function read(): boolean | undefined;
                const result = "boolean" == typeof read();
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { isBoolean } from "lodash";
                declare function read(): boolean | undefined;
                const result = isBoolean(read());
            `,
        },
        {
            code: 'const result = typeof (async () => {}) !== "function";',
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { isFunction } from "lodash";
                const result = !isFunction(async () => {});
            `,
        },
        {
            code: codeBlock`
                declare const value: unknown;
                typeof value === "number";
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "isNumber" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                        import { isNumber } from "lodash";
                        declare const value: unknown;
                        isNumber(value);
                    `,
                        },
                    ],
                },
            ],
            name: "suggests isNumber for unknown values without autofixing",
            output: null,
        },
        {
            code: codeBlock`
                function text(value: unknown): value is string {
                    return typeof value === "string" && value.startsWith("a");
                }
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "isString" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                        import { isString } from "lodash";
                        function text(value: unknown): value is string {
                            return isString(value) && value.startsWith("a");
                        }
                    `,
                        },
                    ],
                },
            ],
            name: "suggests isString inside compound type predicates",
            output: null,
        },
        {
            code: codeBlock`
                import { isBoolean as checkBoolean } from "lodash-es";
                declare const value: unknown;
                "boolean" !== typeof value;
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "isBoolean" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                        import { isBoolean as checkBoolean } from "lodash-es";
                        declare const value: unknown;
                        !checkBoolean(value);
                    `,
                        },
                    ],
                },
            ],
            name: "suggests negated checks using existing aliases and the configured module",
            options: [{ module: "lodash-es" }],
            output: null,
        },
        {
            code: codeBlock`
                declare const value: unknown;
                typeof value === "function";
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "isFunction" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                        import { isFunction } from "lodash";
                        declare const value: unknown;
                        isFunction(value);
                    `,
                        },
                    ],
                },
            ],
            name: "suggests isFunction for unknown values",
            output: null,
        },
        {
            code: 'typeof new String("value") === "string";',
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "isString" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                        import { isString } from "lodash";
                        isString(new String("value"));
                    `,
                        },
                    ],
                },
            ],
            name: "offers boxed-value replacements only as suggestions",
            output: null,
        },
        {
            code: 'typeof /* preserve this comment */ true === "boolean";',
            errors: [{ messageId: "preferLodash", suggestions: [] }],
            name: "withholds fixes that would remove comments",
            output: null,
        },
        {
            code: codeBlock`
                const result = [1, 2, 3].reduce((total, value) => total + value, 0);
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { sum } from "lodash";
                const result = sum([1, 2, 3]);
            `,
        },
        {
            code: codeBlock`
                const result = [1, 2, 3].reduce((total, value) => value + total, 0);
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { sum } from "lodash";
                const result = sum([1, 2, 3]);
            `,
        },
        {
            code: codeBlock`
                const result = [-0, 1].reduce((total, value) => {
                    return total + value;
                }, 0);
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { sum } from "lodash";
                const result = sum([-0, 1]);
            `,
        },
        {
            code: codeBlock`
                declare const values: readonly (1 | 2)[];
                const result = values.reduce((total, value) => total + value, 0);
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { sum } from "lodash";
                declare const values: readonly (1 | 2)[];
                const result = sum(values);
            `,
        },
        {
            code: codeBlock`
                const values = [1, 2];
                const result = values.reduce((total, value) => total + value, 0);
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { sum } from "lodash";
                const values = [1, 2];
                const result = sum(values);
            `,
        },
        {
            code: codeBlock`
                const result = [{ amount: 2 }, { amount: 3 }].reduce(
                    (total, item) => total + item.amount,
                    0
                );
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { sumBy } from "lodash";
                const result = sumBy([{ amount: 2 }, { amount: 3 }], (item) => item.amount);
            `,
        },
        {
            code: codeBlock`
                const result = [1, 2].reduce((total, value) => total + value * value, 0);
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { sumBy } from "lodash";
                const result = sumBy([1, 2], (value) => value * value);
            `,
        },
        {
            code: codeBlock`
                const result = [1, 2].reduce((total, value) => total + 2, 0);
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { sumBy } from "lodash";
                const result = sumBy([1, 2], (value) => 2);
            `,
        },
        {
            code: codeBlock`
                const result = [{ amount: 2 }].reduce(
                    (total, item: { amount: number }) => total + item.amount,
                    0
                );
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { sumBy } from "lodash";
                const result = sumBy([{ amount: 2 }], (item: { amount: number }) => item.amount);
            `,
        },
        {
            code: codeBlock`
                declare const values: number[];
                const result = values.reduce((total, value) => total + value, 0);
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "sum" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { sum } from "lodash";
                            declare const values: number[];
                            const result = sum(values);
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                const result = [-0].reduce((total, value) => total + value, 0);
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "sum" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { sum } from "lodash";
                            const result = sum([-0]);
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                const result = [1, 2].reduce((total, value) => total + /* keep */ value, 0);
            `,
            errors: [{ messageId: "preferLodash", suggestions: [] }],
            output: null,
        },
        {
            code: codeBlock`
                declare const values: { amount: number }[];
                const result = values.reduce((total, item) => total + item.amount, 0);
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "sumBy" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { sumBy } from "lodash";
                            declare const values: { amount: number }[];
                            const result = sumBy(values, (item) => item.amount);
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                declare const values: { amount: 1 }[];
                const result = values.reduce((total, item) => total + item.amount, 0);
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "sumBy" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { sumBy } from "lodash";
                            declare const values: { amount: 1 }[];
                            const result = sumBy(values, (item) => item.amount);
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                declare function effect(value: number): number;
                const result = [1, 2].reduce((total, value) => total + effect(value), 0);
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "sumBy" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { sumBy } from "lodash";
                            declare function effect(value: number): number;
                            const result = sumBy([1, 2], (value) => effect(value));
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                const result = [{ amount: -0 }].reduce((total, item) => total + item.amount, 0);
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "sumBy" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { sumBy } from "lodash";
                            const result = sumBy([{ amount: -0 }], (item) => item.amount);
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                const result = [1, , 2].reduce<number>((total, value) => total + 2, 0);
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "sumBy" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { sumBy } from "lodash";
                            const result = sumBy([1, , 2], (value) => 2);
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                const items = [1, 2, 3];
                for (let offset = 0; offset < items.length; offset += 2) {
                    const batch = items.slice(offset, offset + 2);
                    consume(batch);
                }
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { chunk } from "lodash";
                const items = [1, 2, 3];
                for (const batch of chunk(items, 2)) {
                    consume(batch);
                }
            `,
        },
        {
            code: codeBlock`
                const SIZE = 2;
                const items = [1, 2, 3];
                for (let offset = 0; offset < items.length; offset += SIZE) {
                    const batch = items.slice(offset, offset + SIZE);
                    if (batch[0]) continue;
                    consume(batch);
                }
            `,
            errors: [{ messageId: "preferLodash" }],
            options: [{ methods: ["chunk"] }],
            output: codeBlock`
                import { chunk } from "lodash";
                const SIZE = 2;
                const items = [1, 2, 3];
                for (const batch of chunk(items, SIZE)) {
                    if (batch[0]) continue;
                    consume(batch);
                }
            `,
        },
        {
            code: codeBlock`
                const items = [1, 2];
                for (let offset = 0; offset < items.length; offset += 1) {
                    const chunk = items.slice(offset, offset + 1);
                    consume(chunk);
                }
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { chunk as chunk2 } from "lodash";
                const items = [1, 2];
                for (const chunk of chunk2(items, 1)) {
                    consume(chunk);
                }
            `,
        },
        {
            code: codeBlock`
                const items = [1, 2];
                for (let offset = 0; offset < items.length; offset += 1) {
                    const batch = items.slice(offset, offset + 1);
                    /* keep */ consume(batch);
                }
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { chunk } from "lodash";
                const items = [1, 2];
                for (const batch of chunk(items, 1)) {
                    /* keep */ consume(batch);
                }
            `,
        },
        {
            code: codeBlock`
                const items = [1, 2];
                for (let offset = 0; offset < items.length; offset += 1) {
                    const batch: number[] = items.slice(offset, offset + 1);
                    consume(batch);
                }
            `,
            errors: [{ messageId: "preferLodash", suggestions: [] }],
            output: null,
        },
        {
            code: codeBlock`
                declare const items: readonly number[];
                for (let offset = 0; offset < items.length; offset += 2) {
                    const batch = items.slice(offset, offset + 2);
                    consume(batch);
                }
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "chunk" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { chunk } from "lodash";
                            declare const items: readonly number[];
                            for (const batch of chunk(items, 2)) {
                                consume(batch);
                            }
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                const items = [1, 2];
                for (let offset = 0; offset < items.length; offset += 1) {
                    const batch = items.slice(offset, offset + 1);
                    items.push(3);
                }
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "chunk" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { chunk } from "lodash";
                            const items = [1, 2];
                            for (const batch of chunk(items, 1)) {
                                items.push(3);
                            }
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                const items = [1, 2];
                for (let offset = 0; offset < items.length; offset += 1) {
                    const batch = items.slice(offset, offset + 1);
                    consume(offset, batch);
                }
            `,
            errors: [{ messageId: "preferLodash", suggestions: [] }],
            output: null,
        },
        {
            code: codeBlock`
                const items = [1, 2];
                const alias = items;
                for (let offset = 0; offset < items.length; offset += 1) {
                    const batch = items.slice(offset, offset + 1);
                    alias.push(3);
                }
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "chunk" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { chunk } from "lodash";
                            const items = [1, 2];
                            const alias = items;
                            for (const batch of chunk(items, 1)) {
                                alias.push(3);
                            }
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                const items = [1, , 3];
                for (let offset = 0; offset < items.length; offset += 2) {
                    const batch = items.slice(offset, offset + 2);
                    consume(batch);
                }
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "chunk" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { chunk } from "lodash";
                            const items = [1, , 3];
                            for (const batch of chunk(items, 2)) {
                                consume(batch);
                            }
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                declare const SIZE: number;
                const items = [1, 2];
                for (let offset = 0; offset < items.length; offset += SIZE) {
                    const batch = items.slice(offset, offset + SIZE);
                    consume(batch);
                }
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "chunk" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { chunk } from "lodash";
                            declare const SIZE: number;
                            const items = [1, 2];
                            for (const batch of chunk(items, SIZE)) {
                                consume(batch);
                            }
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                let SIZE = 1;
                const items = [1, 2];
                for (let offset = 0; offset < items.length; offset += SIZE) {
                    const batch = items.slice(offset, offset + SIZE);
                    SIZE++;
                }
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "chunk" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { chunk } from "lodash";
                            let SIZE = 1;
                            const items = [1, 2];
                            for (const batch of chunk(items, SIZE)) {
                                SIZE++;
                            }
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                const items = [1, 2];
                for (let offset = 0; offset < items.length; offset += 1) {
                    const batch = items.slice(offset, offset + 1);
                    eval("items.push(3)");
                }
            `,
            errors: [{ messageId: "preferLodash", suggestions: [] }],
            output: null,
        },
        {
            code: codeBlock`
                const items = [1, 2];
                for (let offset = 0; offset < items.length; offset += 1) {
                    /* keep */ const batch = items.slice(offset, offset + 1);
                    consume(batch);
                }
            `,
            errors: [{ messageId: "preferLodash", suggestions: [] }],
            output: null,
        },
        {
            code: codeBlock`
                const result = [{ kind: "kick" }, { kind: "snare" }].reduce((groups, item) => {
                    (groups[item.kind] ??= []).push(item);
                    return groups;
                }, {} as Record<string, { kind: string }[]>);
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { groupBy } from "lodash";
                const result = groupBy([{ kind: "kick" }, { kind: "snare" }], (item) => item.kind);
            `,
        },
        {
            code: codeBlock`
                const result = [{ kind: "kick" }].reduce((groups, item) => {
                    (groups[item.kind] ||= []).push(item);
                    return groups;
                }, {} as Record<string, { kind: string }[]>);
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { groupBy } from "lodash";
                const result = groupBy([{ kind: "kick" }], (item) => item.kind);
            `,
        },
        {
            code: codeBlock`
                declare const items: { kind: string }[];
                const result = items.reduce((groups, item) => {
                    (groups[item.kind] ??= []).push(item);
                    return groups;
                }, {} as Record<string, { kind: string }[]>);
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "groupBy" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { groupBy } from "lodash";
                            declare const items: { kind: string }[];
                            const result = groupBy(items, (item) => item.kind);
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                const result = [{ kind: "__proto__" }].reduce((groups, item) => {
                    (groups[item.kind] ??= []).push(item);
                    return groups;
                }, {} as Record<string, { kind: string }[]>);
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "groupBy" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { groupBy } from "lodash";
                            const result = groupBy([{ kind: "__proto__" }], (item) => item.kind);
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                const result = [{ kind: "constructor" }].reduce((groups, item) => {
                    (groups[item.kind] ??= []).push(item);
                    return groups;
                }, {} as Record<string, { kind: string }[]>);
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "groupBy" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { groupBy } from "lodash";
                            const result = groupBy([{ kind: "constructor" }], (item) => item.kind);
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                const result = [{ kind: "kick" }].reduce((groups, item) => {
                    /* keep */ (groups[item.kind] ??= []).push(item);
                    return groups;
                }, {} as Record<string, { kind: string }[]>);
            `,
            errors: [{ messageId: "preferLodash", suggestions: [] }],
            output: null,
        },
        {
            code: codeBlock`
                declare const items: { kind: string }[];
                const result = Object.groupBy(items, (item) => item.kind);
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "groupBy" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { groupBy as groupBy2 } from "lodash";
                            declare const items: { kind: string }[];
                            const result = groupBy2(items, (item) => item.kind);
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                declare const items: { kind: string }[];
                const result = Map.groupBy(items, (item) => item.kind);
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "groupBy" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { groupBy as groupBy2 } from "lodash";
                            declare const items: { kind: string }[];
                            const result = groupBy2(items, (item) => item.kind);
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                declare const items: { kind: string }[];
                const groups = new Map<string, { kind: string }[]>();
                items.forEach((item) => {
                    groups.set(item.kind, [...(groups.get(item.kind) ?? []), item]);
                });
            `,
            errors: [{ messageId: "preferLodash", suggestions: [] }],
            output: null,
        },

        ...[
            [
                codeBlock`
                    declare const items: string[];
                    const result = [...new Set(items)];
                `,
                codeBlock`
                    import { uniq } from "lodash";
                    declare const items: string[];
                    const result = uniq(items);
                `,
            ],
            [
                codeBlock`
                    declare const items: readonly [1, 2, 1];
                    const result = [...new Set(items)];
                `,
                codeBlock`
                    import { uniq } from "lodash";
                    declare const items: readonly [1, 2, 1];
                    const result = uniq(items);
                `,
            ],
            [
                codeBlock`
                    declare const items: object[];
                    const result = Array.from(new Set(items));
                `,
                codeBlock`
                    import { uniq } from "lodash";
                    declare const items: object[];
                    const result = uniq(items);
                `,
            ],
            [
                codeBlock`
                    import { uniq as unique } from "lodash";
                    declare const items: string[];
                    const result = [...new Set(items)];
                `,
                codeBlock`
                    import { uniq as unique } from "lodash";
                    declare const items: string[];
                    const result = unique(items);
                `,
            ],
            [
                codeBlock`
                    declare function items(): number[];
                    const result = [...new Set(items())];
                `,
                codeBlock`
                    import { uniq } from "lodash";
                    declare function items(): number[];
                    const result = uniq(items());
                `,
            ],
            [
                codeBlock`
                    declare const items: (string | null | 0)[];
                    const result = items.filter(Boolean);
                `,
                codeBlock`
                    import { compact } from "lodash";
                    declare const items: (string | null | 0)[];
                    const result = compact(items);
                `,
            ],
            [
                codeBlock`
                    const result = [0, 1, false, "", null, undefined, NaN].filter(Boolean);
                `,
                codeBlock`
                    import { compact } from "lodash";
                    const result = compact([0, 1, false, "", null, undefined, NaN]);
                `,
            ],
            [
                codeBlock`
                    declare const items: readonly string[];
                    const result = items.filter(Boolean);
                `,
                codeBlock`
                    import { compact } from "lodash";
                    declare const items: readonly string[];
                    const result = compact(items);
                `,
            ],
            [
                codeBlock`
                    import * as lodash from "lodash";
                    declare const items: string[];
                    const result = items.filter(Boolean);
                `,
                codeBlock`
                    import * as lodash from "lodash";
                    declare const items: string[];
                    const result = lodash.compact(items);
                `,
            ],
        ].map(([code, output]) => ({
            code,
            errors: [{ messageId: "preferLodash" as const }],
            output,
        })),
        {
            code: codeBlock`
                declare const items: string[];
                const result = [...new Set(items)];
            `,
            errors: [{ messageId: "preferLodash" }],
            options: [{ methods: ["uniq"], module: "lodash-es" }],
            output: codeBlock`
                import { uniq } from "lodash-es";
                declare const items: string[];
                const result = uniq(items);
            `,
        },
        {
            code: codeBlock`
                const compact = 3;
                declare const items: string[];
                const result = items.filter(Boolean);
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { compact as compact2 } from "lodash";
                const compact = 3;
                declare const items: string[];
                const result = compact2(items);
            `,
        },
        ...[
            codeBlock`
                Math.max(-10, Math.min(10, value))
            `,
            codeBlock`
                Math.max(Math.min(value, 10), -10)
            `,
            codeBlock`
                Math.min(10, Math.max(-10, value))
            `,
            codeBlock`
                Math.min(Math.max(value, -10), 10)
            `,
        ].map((expression) => ({
            code: codeBlock`
                declare const value: number;
                const result = ${expression};
            `,
            errors: [{ messageId: "preferLodash" as const }],
            output: codeBlock`
                import { clamp } from "lodash";
                declare const value: number;
                const result = clamp(value, -10, 10);
            `,
        })),
        {
            code: codeBlock`
                declare const value: number;
                const result = Math.max(1, Math.min(10, value));
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { clamp } from "lodash";
                declare const value: number;
                const result = clamp(value, 1, 10);
            `,
        },
        {
            code: codeBlock`
                declare const value: number;
                const result = Math.min(0, Math.max(-10, value));
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { clamp } from "lodash";
                declare const value: number;
                const result = clamp(value, -10, 0);
            `,
        },
        {
            code: codeBlock`
                declare const value: number;
                const result = Math.max(-0, Math.min(10, value));
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { clamp } from "lodash";
                declare const value: number;
                const result = clamp(value, -0, 10);
            `,
        },
        {
            code: codeBlock`
                const result = Math.max(0, Math.min(10, 5));
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { clamp } from "lodash";
                const result = clamp(5, 0, 10);
            `,
        },
        {
            code: codeBlock`
                declare let value: number;
                const result = Math.max(-10, Math.min(10, value++));
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { clamp } from "lodash";
                declare let value: number;
                const result = clamp(value++, -10, 10);
            `,
        },
        {
            code: codeBlock`
                declare const value: number;
                const result = Math.max(0, Math.min(100, value));
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "clamp" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { clamp } from "lodash";
                            declare const value: number;
                            const result = clamp(value, 0, 100);
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                declare const value: number;
                const result = Math.min(100, Math.max(0, value));
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "clamp" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { clamp } from "lodash";
                            declare const value: number;
                            const result = clamp(value, 0, 100);
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                declare const value: number;
                const result = Math.min(-0, Math.max(-10, value));
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "clamp" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { clamp } from "lodash";
                            declare const value: number;
                            const result = clamp(value, -10, -0);
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                const result = Math.max(0, Math.min(10, -0));
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "clamp" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { clamp } from "lodash";
                            const result = clamp(-0, 0, 10);
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                declare const items: string[];
                const result = [...new Set(/* keep */ items)];
            `,
            errors: [{ messageId: "preferLodash", suggestions: [] }],
            output: null,
        },
        {
            code: codeBlock`
                declare const items: string[];
                const result = items.filter(/* keep */ Boolean);
            `,
            errors: [{ messageId: "preferLodash", suggestions: [] }],
            output: null,
        },
        {
            code: codeBlock`
                declare const value: number;
                const result = Math.max(/* keep */ -10, Math.min(10, value));
            `,
            errors: [{ messageId: "preferLodash", suggestions: [] }],
            output: null,
        },
        ...[
            codeBlock`
                items.length === 0
            `,
            codeBlock`
                items.length == 0
            `,
            codeBlock`
                items.length < 1
            `,
            codeBlock`
                items.length <= 0
            `,
            codeBlock`
                0 === items.length
            `,
            codeBlock`
                1 > items.length
            `,
            codeBlock`
                0 >= items.length
            `,
        ].map((expression) => ({
            code: codeBlock`
                const items: string[] = [];
                const result = ${expression};
            `,
            errors: [{ messageId: "preferLodash" as const }],
            output: codeBlock`
                import { isEmpty } from "lodash";
                const items: string[] = [];
                const result = isEmpty(items);
            `,
        })),
        ...[
            codeBlock`
                items.length !== 0
            `,
            codeBlock`
                items.length != 0
            `,
            codeBlock`
                items.length > 0
            `,
            codeBlock`
                items.length >= 1
            `,
            codeBlock`
                0 !== items.length
            `,
            codeBlock`
                0 < items.length
            `,
            codeBlock`
                1 <= items.length
            `,
        ].map((expression) => ({
            code: codeBlock`
                const items: string[] = [];
                const result = ${expression};
            `,
            errors: [{ messageId: "preferLodash" as const }],
            output: codeBlock`
                import { isEmpty } from "lodash";
                const items: string[] = [];
                const result = !isEmpty(items);
            `,
        })),
        {
            code: codeBlock`
                declare const items: readonly string[];
                const result = items["length"] === 0;
            `,
            errors: [{ messageId: "preferLodash" }],
            options: [{ module: "lodash-es" }],
            output: codeBlock`
                import { isEmpty } from "lodash-es";
                declare const items: readonly string[];
                const result = isEmpty(items);
            `,
        },
        {
            code: codeBlock`
                declare const text: string;
                const result = text.length === 0;
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { isEmpty } from "lodash";
                declare const text: string;
                const result = isEmpty(text);
            `,
        },
        ...[
            ['text === ""', "isEmpty(text)"],
            ["'' == text", "isEmpty(text)"],
            ['"" !== text', "!isEmpty(text)"],
            ["text != ''", "!isEmpty(text)"],
        ].map(([comparison, replacement]) => ({
            code: codeBlock`
                declare const text: string;
                const result = ${comparison};
            `,
            errors: [{ messageId: "preferLodash" as const }],
            output: codeBlock`
                import { isEmpty } from "lodash";
                declare const text: string;
                const result = ${replacement};
            `,
        })),
        {
            code: codeBlock`
                declare const values: string[] | string;
                const result = values.length === 0;
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { isEmpty } from "lodash";
                declare const values: string[] | string;
                const result = isEmpty(values);
            `,
        },
        {
            code: codeBlock`
                function check<T extends readonly string[]>(items: T) {
                    return items.length === 0;
                }
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { isEmpty } from "lodash";
                function check<T extends readonly string[]>(items: T) {
                    return isEmpty(items);
                }
            `,
        },
        {
            code: codeBlock`
                import { isEmpty as empty } from "lodash";
                const items: string[] = [];
                const result = items.length === 0;
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { isEmpty as empty } from "lodash";
                const items: string[] = [];
                const result = empty(items);
            `,
        },
        {
            code: codeBlock`
                import * as utils from "lodash-es";
                const items: string[] = [];
                const result = items.length === 0;
            `,
            errors: [{ messageId: "preferLodash" }],
            options: [{ module: "lodash-es" }],
            output: codeBlock`
                import * as utils from "lodash-es";
                const items: string[] = [];
                const result = utils.isEmpty(items);
            `,
        },
        {
            code: codeBlock`
                import empty from "lodash/isEmpty";
                const items: string[] = [];
                const result = items.length === 0;
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import empty from "lodash/isEmpty";
                const items: string[] = [];
                const result = empty(items);
            `,
        },
        {
            code: codeBlock`
                import { map } from "lodash";
                const items: string[] = [];
                const result = items.length === 0;
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { map, isEmpty } from "lodash";
                const items: string[] = [];
                const result = isEmpty(items);
            `,
        },
        {
            code: codeBlock`
                const isEmpty = 3;
                const items: string[] = [];
                const result = items.length === 0;
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { isEmpty as isEmpty2 } from "lodash";
                const isEmpty = 3;
                const items: string[] = [];
                const result = isEmpty2(items);
            `,
        },
        {
            code: codeBlock`
                import { isEmpty } from "lodash";
                function check(isEmpty: boolean, items: string[]) {
                    return items.length === 0;
                }
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { isEmpty, isEmpty as isEmpty2 } from "lodash";
                function check(isEmpty: boolean, items: string[]) {
                    return isEmpty2(items);
                }
            `,
        },
        {
            code: codeBlock`
                "use client";
                const items: string[] = [];
                const result = items.length === 0;
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                "use client";
                import { isEmpty } from "lodash";
                const items: string[] = [];
                const result = isEmpty(items);
            `,
        },
        {
            code: codeBlock`
                const items: string[] = [];
                const result = items.length /* keep */ === 0;
            `,
            errors: [{ messageId: "preferLodash" }],
            output: null,
        },
        {
            code: codeBlock`
                const result = ["z", "a"].sort();
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { sortBy } from "lodash";
                const result = sortBy(["z", "a"]);
            `,
        },
        {
            code: codeBlock`
                declare const items: string[];
                const result = [...items].sort();
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { sortBy } from "lodash";
                declare const items: string[];
                const result = sortBy([...items]);
            `,
        },
        {
            code: codeBlock`
                const result = [3, -1, 2].sort((left, right) => left - right);
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { sortBy } from "lodash";
                const result = sortBy([3, -1, 2]);
            `,
        },
        {
            code: codeBlock`
                const result = [3, 2].sort((left, right) => {
                    return left - right;
                });
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { sortBy } from "lodash";
                const result = sortBy([3, 2]);
            `,
        },
        {
            code: codeBlock`
                declare const items: string[];
                const result = items.toSorted();
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { sortBy } from "lodash";
                declare const items: string[];
                const result = sortBy(items);
            `,
        },
        {
            code: codeBlock`
                declare const items: string[];
                const result = (console.log("read"), items).length === 0;
            `,
            errors: [{ messageId: "preferLodash" }],
            output: codeBlock`
                import { isEmpty } from "lodash";
                declare const items: string[];
                const result = isEmpty((console.log("read"), items));
            `,
        },
        {
            code: codeBlock`
                const result = [3, 2].sort(async (left, right) => left - right);
            `,
            errors: [{ messageId: "preferLodash", suggestions: [] }],
            output: null,
        },
        {
            code: codeBlock`
                const result = [3, 2].sort(function* (left, right) {
                    return left - right;
                });
            `,
            errors: [{ messageId: "preferLodash", suggestions: [] }],
            output: null,
        },
        {
            code: codeBlock`
                declare const items: number[];
                items.sort((left, right) => left - right);
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "sortBy" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { sortBy } from "lodash";
                            declare const items: number[];
                            sortBy(items);
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                declare const items: string[];
                items.sort();
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "sortBy" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { sortBy } from "lodash";
                            declare const items: string[];
                            sortBy(items);
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                const result = [2, 10].sort();
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "sortBy" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { sortBy } from "lodash";
                            const result = sortBy([2, 10]);
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                const result = [NaN, 3, 2].sort((left, right) => left - right);
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "sortBy" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { sortBy } from "lodash";
                            const result = sortBy([NaN, 3, 2]);
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                const result = [3, 2].sort((left, right) => right - left);
            `,
            errors: [{ messageId: "preferLodash", suggestions: [] }],
            output: null,
        },
        {
            code: codeBlock`
                const result = [3, 2].sort((left, right) => {
                    console.log(left);
                    return left - right;
                });
            `,
            errors: [{ messageId: "preferLodash", suggestions: [] }],
            output: null,
        },
        {
            code: codeBlock`
                const result = ["z", "a"].sort((left, right) => left.localeCompare(right));
            `,
            errors: [{ messageId: "preferLodash", suggestions: [] }],
            output: null,
        },
        {
            code: codeBlock`
                const result = [1, 2].sort((left, right) => /* keep */ left - right);
            `,
            errors: [{ messageId: "preferLodash", suggestions: [] }],
            output: null,
        },
        {
            code: codeBlock`
                const result = [1, , 2].sort((left, right) => left - right);
            `,
            errors: [
                {
                    messageId: "preferLodash",
                    suggestions: [
                        {
                            data: { method: "sortBy" },
                            messageId: "reviewReplacement",
                            output: codeBlock`
                            import { sortBy } from "lodash";
                            const result = sortBy([1, , 2]);
                        `,
                        },
                    ],
                },
            ],
            output: null,
        },
    ],
    valid: [
        {
            code: "const result = [1][0] ?? [2].at(-1);",
            options: [{ methods: ["range"] }],
        },
        "[...Array('4').keys()];",
        "[...Array(4.5).keys()];",
        "[...Array(4).keys(), 4];",
        "[...Array(4).keys(sideEffect())];",
        "Array.from(Array(4).keys(), (index) => index + 1);",
        "Array(4).fill(sideEffect()).map((_, index) => index);",
        "Array(4).fill(0, 1).map((_, index) => index);",
        "Array(4).map((_, index) => index);",
        "function indices(Array: ArrayConstructor) { return [...Array(4).keys()]; }",
        "'letters'.at(-1);",
        "new Uint8Array(2).at(-1);",
        "[1, 2].at(-2);",
        "[1, 2].at(-1, sideEffect());",
        "[1, 2].at?.(-1);",
        codeBlock`
            declare const obj: { items: string[] } | undefined;
            obj?.items.at(-1);
            obj?.items[0];
        `,
        codeBlock`
            declare const items: number[];
            items[0] = 1;
            items[0]++;
            delete items[0];
            [items[0]] = [2];
            ({ value: items[0] = 0 } = { value: 2 });
            for (items[0] of [1, 2]) {}
        `,
        codeBlock`
            declare const items: (() => void)[];
            items[0]();
            items[0]?.();
            items[0]\`template\`;
            new (items[0])();
        `,
        "({ 0: true })[0];",
        {
            code: "Array.from({ length: 4 }, (_, index) => index);",
            options: [{ methods: ["uniq"] }],
        },
        "Array.from({ length: 4 });",
        "Array.from({ length: 4 }, (value, index) => use(value, index));",
        "Array.from({ length: 4 }, (_, index) => eval('_') + index);",
        "Array.from({ length: 4 }, (_, /* keep */ index) => index + offset);",
        "Array.from({ length: 4 }, () => random());",
        "Array.from(Array('4'), (_, index) => index);",
        codeBlock`
            declare const items: { name: string }[] | undefined;
            items?.[0].name;
            items?.at(-1).name;
        `,
        "Array.from({ length: 4 }, async (value, index) => use(value, index));",
        "Array.from({ length: 4 }, (_, index = 0) => index);",
        "Array.from({ length: 4 }, function (this: unknown, index) { return index; });",
        "Array.from({ length: -4 }, (_, index) => index);",
        "Array.from({ length: 2.5 }, (_, index) => index);",
        "Array.from({ length: 4, 0: getValue() }, (_, index) => index);",
        "Array.from({ get length() { return 4; } }, (_, index) => index);",
        "Array.from?.({ length: 4 }, (_, index) => index);",
        "Array.from({ length: 4 }).map?.((_, index) => index);",
        codeBlock`
            function indices(Array: ArrayConstructor) {
                return Array.from({ length: 4 }, (_, index) => index);
            }
        `,
        {
            code: codeBlock`
                declare const value: unknown;
                typeof value === "number";
                typeof value === "function";
                typeof value === "boolean";
            `,
            options: [{ methods: ["isString"] }],
        },
        codeBlock`
            declare const value: unknown;
            typeof value === "object";
            typeof value === "undefined";
            typeof value === "constructor";
            typeof value < "string";
            typeof optionalGlobal === "function";
        `,
        codeBlock`
            const result = [1, 2].reduce((total, value) => total + value, 10);
        `,
        codeBlock`
            const result = [1, 2].reduce((total, value) => total + value);
        `,
        codeBlock`
            const result = [1, 2].reduce((total, value) => total + value, -0);
        `,
        codeBlock`
            const result = ["a", "b"].reduce((total, value) => total + value, "");
        `,
        codeBlock`
            const result = [1n, 2n].reduce((total, value) => total + value, 0n);
        `,
        codeBlock`
            const result = [1, 2].reduce((total, value, index) => total + value + index, 0);
        `,
        codeBlock`
            const result = [1, 2].reduce(async (total, value) => total + value, 0);
        `,
        codeBlock`
            const result = [1, 2].reduce((total, value) => {
                consume(value);
                return total + value;
            }, 0);
        `,
        codeBlock`
            const result = [1, 2].reduce((total, value) => total + total, 0);
        `,
        codeBlock`
            const result = [1, 2].reduce((total, value) => total + (value + total), 0);
        `,
        codeBlock`
            declare const values: number[] | undefined;
            const result = values?.reduce((total, value) => total + value, 0);
        `,
        codeBlock`
            declare const values: { reduce: (callback: unknown, seed: number) => unknown };
            const result = values.reduce((total, value) => total + value, 0);
        `,
        codeBlock`
            declare const items: string[];
            for (let offset = 0; offset < items.length; offset++) {
                consume(items[offset]);
            }
        `,
        codeBlock`
            const SIZE = 1;
            const items = [1, 2];
            for (let offset = 0; offset < items.length; offset += SIZE) {
                const batch = items.slice(offset, offset + SIZE);
                const SIZE = 2;
                consume(batch);
            }
        `,
        codeBlock`
            const items = [1, 2];
            for (var offset = 0; offset < items.length; offset += 1) {
                const batch = items.slice(offset, offset + 1);
                consume(batch);
            }
        `,
        codeBlock`
            const items = [1, 2];
            for (let offset = 1; offset < items.length; offset += 1) {
                const batch = items.slice(offset, offset + 1);
                consume(batch);
            }
        `,
        codeBlock`
            const items = [1, 2];
            for (let offset = 0; offset < items.length; offset += 0) {
                const batch = items.slice(offset, offset + 0);
                consume(batch);
            }
        `,
        codeBlock`
            const items = [1, 2];
            for (let offset = 0; offset < items.length; offset += 0.5) {
                const batch = items.slice(offset, offset + 0.5);
                consume(batch);
            }
        `,
        codeBlock`
            const result = [{ kind: "kick" }].reduce((groups, item, index) => {
                (groups[item.kind] ??= []).push(item);
                return groups;
            }, {} as Record<string, { kind: string }[]>);
        `,
        codeBlock`
            const result = [{ kind: "kick" }].reduce(
                (groups, item) => {
                    (groups[item.kind] ??= []).push(item);
                    return groups;
                },
                { existing: [] }
            );
        `,
        codeBlock`
            function check(
                Object: { groupBy: (items: number[], callback: unknown) => unknown },
                items: number[]
            ) {
                return Object.groupBy(items, (item) => item);
            }
        `,
        codeBlock`
            class Cache {
                set(key: string, values: unknown[]) {}
                get(key: string) {
                    return [];
                }
            }
            const groups = new Cache();
            const items = [{ kind: "kick" }];
            items.forEach((item) =>
                groups.set(item.kind, [...(groups.get(item.kind) ?? []), item])
            );
        `,
        {
            code: codeBlock`
                const result = [1, 2].reduce((total, value) => total + value, 0);
            `,
            options: [{ methods: ["sumBy"] }],
        },
        {
            code: codeBlock`
                const result = [{ amount: 1 }].reduce((total, item) => total + item.amount, 0);
            `,
            options: [{ methods: ["sum"] }],
        },
        {
            code: codeBlock`
                const result = [1, 2].reduce((total, value) => total + value, 0);
                const groups = Object.groupBy([1], (value) => value);
            `,
            options: [{ methods: [] }],
        },

        codeBlock`
            declare const items: string[];
            const result = new Set(items);
        `,
        codeBlock`
            const result = [...new Set("hello")];
        `,
        codeBlock`
            declare const items: Set<string>;
            const result = [...new Set(items)];
        `,
        codeBlock`
            declare const items: Iterable<string>;
            const result = [...new Set(items)];
        `,
        codeBlock`
            declare const items: any;
            const result = [...new Set(items)];
        `,
        codeBlock`
            declare const items: string[];
            const result = [...new Set(items), "extra"];
        `,
        codeBlock`
            declare const items: string[];
            const result = Array.from(new Set(items), (value) => value);
        `,
        codeBlock`
            function check(
                Set: new (items: string[]) => Iterable<string>,
                items: string[]
            ) {
                return [...new Set(items)];
            }
        `,
        codeBlock`
            function check(
                Array: { from: (items: Set<string>) => unknown },
                items: string[]
            ) {
                return Array.from(new Set(items));
            }
        `,
        codeBlock`
            declare const items: Uint8Array;
            const result = items.filter(Boolean);
        `,
        codeBlock`
            declare const items: string[] | undefined;
            const result = items?.filter(Boolean);
        `,
        codeBlock`
            declare const items: { filter: (predicate: unknown) => unknown };
            const result = items.filter(Boolean);
        `,
        codeBlock`
            declare const items: string[];
            const result = items.filter(Boolean, console.log("keep"));
        `,
        codeBlock`
            function check(Boolean: (value: unknown) => boolean, items: string[]) {
                return items.filter(Boolean);
            }
        `,
        codeBlock`
            declare const value: string;
            const result = Math.max(-10, Math.min(10, value));
        `,
        codeBlock`
            declare const value: any;
            const result = Math.max(-10, Math.min(10, value));
        `,
        codeBlock`
            declare const value: number;
            const result = Math.max(10, Math.min(-10, value));
        `,
        codeBlock`
            declare const value: number;
            declare const low: number;
            const result = Math.max(low, Math.min(10, value));
        `,
        codeBlock`
            declare const value: number;
            const result = Math.max(-10, Math.max(10, value));
        `,
        codeBlock`
            declare const value: number;
            const result = Math.max(-10, Math.min(10, value), console.log("keep"));
        `,
        codeBlock`
            function check(
                Math: {
                    max: (...values: number[]) => number;
                    min: (...values: number[]) => number;
                },
                value: number
            ) {
                return Math.max(-10, Math.min(10, value));
            }
        `,
        {
            code: codeBlock`
                declare const items: number[];
                declare const value: number;
                const a = [...new Set(items)];
                const b = items.filter(Boolean);
                const c = Math.max(-10, Math.min(10, value));
            `,
            options: [{ methods: ["isEmpty", "sortBy"] }],
        },
        {
            code: codeBlock`
                declare const items: number[];
                declare const value: number;
                const a = [...new Set(items)];
                const b = items.filter(Boolean);
                const c = Math.max(-10, Math.min(10, value));
            `,
            options: [{ methods: [] }],
        },
        codeBlock`
            const items: string[] = [];
            const size = items.length;
        `,
        codeBlock`
            const items: string[] = [];
            const result = items.length === 1;
        `,
        codeBlock`
            const items: string[] = [];
            const result = items.length < 0;
        `,
        codeBlock`
            const items: string[] = [];
            const result = items.length <= 1;
        `,
        codeBlock`
            const items: string[] = [];
            const result = items.length > 1;
        `,
        codeBlock`
            const items: string[] | undefined = undefined;
            const result = items?.length === 0;
        `,
        codeBlock`
            declare const items: any;
            const result = items.length === 0;
        `,
        codeBlock`
            declare const items: { length: number };
            const result = items.length === 0;
        `,
        codeBlock`
            declare const text: string;
            declare const nullableText: string | null;
            declare const optionalText: { text: string } | undefined;
            declare const unknownText: unknown;
            declare const anyText: any;
            declare const boxedText: String;
            text === "value";
            text > "";
            nullableText === "";
            optionalText?.text === "";
            unknownText === "";
            anyText === "";
            boxedText === "";
        `,
        {
            code: codeBlock`
                declare const text: string;
                text === "";
            `,
            options: [{ methods: ["sortBy"] }],
        },
        codeBlock`
            declare const items: { sort: () => unknown };
            items.sort();
        `,
        codeBlock`
            const items = [1, 2];
            items.sort.call(items);
        `,
        {
            code: codeBlock`
                const items: string[] = [];
                const result = items.length === 0;
                items.sort();
            `,
            options: [{ methods: [] }],
        },
        {
            code: codeBlock`
                const items: string[] = [];
                items.sort();
            `,
            options: [{ methods: ["isEmpty"] }],
        },
    ],
});

describe("collection rewrite integration", () => {
    it.each([
        codeBlock`
            const result = [1, -1, 0].reduce((total, value) => total + value, 0);
        `,
        codeBlock`
            const result = [1, 2, 3].reduce((total, item) => total + item * item, 0);
        `,
        codeBlock`
            const result = [{ amount: 2 }, { amount: 3 }].reduce(
                (total, item) => total + item.amount,
                0
            );
        `,
        codeBlock`
            const items = [1, 2, 3, 4, 5];
            const result = [];
            for (let offset = 0; offset < items.length; offset += 2) {
                const batch = items.slice(offset, offset + 2);
                if (batch[0] === 3) continue;
                result.push(batch);
            }
        `,
        codeBlock`
            const result = [{ kind: "kick" }, { kind: "snare" }, { kind: "kick" }].reduce(
                (groups, item) => {
                    (groups[item.kind] ??= []).push(item);
                    return groups;
                },
                {}
            );
        `,
    ])("preserves runtime results and reaches a fix point: %s", (code) => {
        const linter = new Linter();
        const config: FlatConfig.Config[] = [
            {
                files: ["**/*.ts"],
                languageOptions: {
                    parser: tsEslint.parser,
                    parserOptions: {
                        projectService: { allowDefaultProject: ["file.ts"] },
                        tsconfigRootDir: path.resolve(__dirname, "../.."),
                    },
                },
                plugins: {
                    collation: { rules: { "prefer-lodash": preferLodash } },
                },
                rules: {
                    "collation/prefer-lodash": [
                        "error",
                        { methods: ["sum", "sumBy", "chunk", "groupBy"] },
                    ],
                },
            },
        ];
        const options = { filename: path.resolve(__dirname, "../../file.ts") };
        const { first: fixed, second: repeated } = runAutofixTwice(
            linter,
            code,
            config,
            options
        );

        const evaluate = (input: string): unknown => {
            const withoutImports = input.replace(/^import[^;]+;\n/gmu, "");
            const run = new Function(
                "sum",
                "sumBy",
                "chunk",
                "groupBy",
                `${withoutImports}\nreturn result;`
            );

            return run(sum, sumBy, chunk, groupBy);
        };

        expect(fixed.fixed).toBe(true);
        expect(fixed.messages).toEqual([]);
        expect(repeated.fixed).toBe(false);
        expect(repeated.messages).toEqual([]);
        expect(evaluate(fixed.output)).toStrictEqual(evaluate(code));
    });
});
