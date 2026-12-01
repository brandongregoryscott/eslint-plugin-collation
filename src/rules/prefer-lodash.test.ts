import path from "node:path";
import tsEslint from "typescript-eslint";
import { RuleTester } from "../test/test-utils";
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
            [
                "declare const items: string[]; const result = [...new Set(items)];",
                'import { uniq } from "lodash";\ndeclare const items: string[]; const result = uniq(items);',
            ],
            [
                "declare const items: readonly [1, 2, 1]; const result = [...new Set(items)];",
                'import { uniq } from "lodash";\ndeclare const items: readonly [1, 2, 1]; const result = uniq(items);',
            ],
            [
                "declare const items: object[]; const result = Array.from(new Set(items));",
                'import { uniq } from "lodash";\ndeclare const items: object[]; const result = uniq(items);',
            ],
            [
                'import { uniq as unique } from "lodash"; declare const items: string[]; const result = [...new Set(items)];',
                'import { uniq as unique } from "lodash"; declare const items: string[]; const result = unique(items);',
            ],
            [
                "declare function items(): number[]; const result = [...new Set(items())];",
                'import { uniq } from "lodash";\ndeclare function items(): number[]; const result = uniq(items());',
            ],
            [
                "declare const items: (string | null | 0)[]; const result = items.filter(Boolean);",
                'import { compact } from "lodash";\ndeclare const items: (string | null | 0)[]; const result = compact(items);',
            ],
            [
                'const result = [0, 1, false, "", null, undefined, NaN].filter(Boolean);',
                'import { compact } from "lodash";\nconst result = compact([0, 1, false, "", null, undefined, NaN]);',
            ],
            [
                "declare const items: readonly string[]; const result = items.filter(Boolean);",
                'import { compact } from "lodash";\ndeclare const items: readonly string[]; const result = compact(items);',
            ],
            [
                'import * as lodash from "lodash"; declare const items: string[]; const result = items.filter(Boolean);',
                'import * as lodash from "lodash"; declare const items: string[]; const result = lodash.compact(items);',
            ],
        ].map(([code, output]) => ({
            code,
            errors: [{ messageId: "preferLodash" as const }],
            output,
        })),
        {
            code: "declare const items: string[]; const result = [...new Set(items)];",
            errors: [{ messageId: "preferLodash" }],
            options: [{ methods: ["uniq"], module: "lodash-es" }],
            output: 'import { uniq } from "lodash-es";\ndeclare const items: string[]; const result = uniq(items);',
        },
        {
            code: "const compact = 3; declare const items: string[]; const result = items.filter(Boolean);",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { compact as compact2 } from "lodash";\nconst compact = 3; declare const items: string[]; const result = compact2(items);',
        },
        ...[
            "Math.max(-10, Math.min(10, value))",
            "Math.max(Math.min(value, 10), -10)",
            "Math.min(10, Math.max(-10, value))",
            "Math.min(Math.max(value, -10), 10)",
        ].map((expression) => ({
            code: `declare const value: number; const result = ${expression};`,
            errors: [{ messageId: "preferLodash" as const }],
            output: 'import { clamp } from "lodash";\ndeclare const value: number; const result = clamp(value, -10, 10);',
        })),
        {
            code: "declare const value: number; const result = Math.max(1, Math.min(10, value));",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { clamp } from "lodash";\ndeclare const value: number; const result = clamp(value, 1, 10);',
        },
        {
            code: "declare const value: number; const result = Math.min(0, Math.max(-10, value));",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { clamp } from "lodash";\ndeclare const value: number; const result = clamp(value, -10, 0);',
        },
        {
            code: "declare const value: number; const result = Math.max(-0, Math.min(10, value));",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { clamp } from "lodash";\ndeclare const value: number; const result = clamp(value, -0, 10);',
        },
        {
            code: "const result = Math.max(0, Math.min(10, 5));",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { clamp } from "lodash";\nconst result = clamp(5, 0, 10);',
        },
        {
            code: "declare let value: number; const result = Math.max(-10, Math.min(10, value++));",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { clamp } from "lodash";\ndeclare let value: number; const result = clamp(value++, -10, 10);',
        },
        ...[
            "declare const value: number; const result = Math.max(0, Math.min(100, value));",
            "declare const value: number; const result = Math.min(100, Math.max(0, value));",
            "declare const value: number; const result = Math.min(-0, Math.max(-10, value));",
            "const result = Math.max(0, Math.min(10, -0));",
            "declare const items: string[]; const result = [...new Set(/* keep */ items)];",
            "declare const items: string[]; const result = items.filter(/* keep */ Boolean);",
            "declare const value: number; const result = Math.max(/* keep */ -10, Math.min(10, value));",
        ].map((code) => ({
            code,
            errors: [{ messageId: "preferLodash" as const }],
            output: null,
        })),
        ...[
            "items.length === 0",
            "items.length == 0",
            "items.length < 1",
            "items.length <= 0",
            "0 === items.length",
            "1 > items.length",
            "0 >= items.length",
        ].map((expression) => ({
            code: `const items: string[] = []; const result = ${expression};`,
            errors: [{ messageId: "preferLodash" as const }],
            output: 'import { isEmpty } from "lodash";\nconst items: string[] = []; const result = isEmpty(items);',
        })),
        ...[
            "items.length !== 0",
            "items.length != 0",
            "items.length > 0",
            "items.length >= 1",
            "0 !== items.length",
            "0 < items.length",
            "1 <= items.length",
        ].map((expression) => ({
            code: `const items: string[] = []; const result = ${expression};`,
            errors: [{ messageId: "preferLodash" as const }],
            output: 'import { isEmpty } from "lodash";\nconst items: string[] = []; const result = !isEmpty(items);',
        })),
        {
            code: 'declare const items: readonly string[]; const result = items["length"] === 0;',
            errors: [{ messageId: "preferLodash" }],
            options: [{ module: "lodash-es" }],
            output: 'import { isEmpty } from "lodash-es";\ndeclare const items: readonly string[]; const result = isEmpty(items);',
        },
        {
            code: "declare const text: string; const result = text.length === 0;",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { isEmpty } from "lodash";\ndeclare const text: string; const result = isEmpty(text);',
        },
        {
            code: "declare const values: string[] | string; const result = values.length === 0;",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { isEmpty } from "lodash";\ndeclare const values: string[] | string; const result = isEmpty(values);',
        },
        {
            code: "function check<T extends readonly string[]>(items: T) { return items.length === 0; }",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { isEmpty } from "lodash";\nfunction check<T extends readonly string[]>(items: T) { return isEmpty(items); }',
        },
        {
            code: 'import { isEmpty as empty } from "lodash"; const items: string[] = []; const result = items.length === 0;',
            errors: [{ messageId: "preferLodash" }],
            output: 'import { isEmpty as empty } from "lodash"; const items: string[] = []; const result = empty(items);',
        },
        {
            code: 'import * as utils from "lodash-es"; const items: string[] = []; const result = items.length === 0;',
            errors: [{ messageId: "preferLodash" }],
            options: [{ module: "lodash-es" }],
            output: 'import * as utils from "lodash-es"; const items: string[] = []; const result = utils.isEmpty(items);',
        },
        {
            code: 'import empty from "lodash/isEmpty"; const items: string[] = []; const result = items.length === 0;',
            errors: [{ messageId: "preferLodash" }],
            output: 'import empty from "lodash/isEmpty"; const items: string[] = []; const result = empty(items);',
        },
        {
            code: 'import { map } from "lodash"; const items: string[] = []; const result = items.length === 0;',
            errors: [{ messageId: "preferLodash" }],
            output: 'import { map, isEmpty } from "lodash"; const items: string[] = []; const result = isEmpty(items);',
        },
        {
            code: "const isEmpty = 3; const items: string[] = []; const result = items.length === 0;",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { isEmpty as isEmpty2 } from "lodash";\nconst isEmpty = 3; const items: string[] = []; const result = isEmpty2(items);',
        },
        {
            code: 'import { isEmpty } from "lodash"; function check(isEmpty: boolean, items: string[]) { return items.length === 0; }',
            errors: [{ messageId: "preferLodash" }],
            output: 'import { isEmpty, isEmpty as isEmpty2 } from "lodash"; function check(isEmpty: boolean, items: string[]) { return isEmpty2(items); }',
        },
        {
            code: '"use client"; const items: string[] = []; const result = items.length === 0;',
            errors: [{ messageId: "preferLodash" }],
            output: '"use client";\nimport { isEmpty } from "lodash"; const items: string[] = []; const result = isEmpty(items);',
        },
        {
            code: "const items: string[] = []; const result = items.length /* keep */ === 0;",
            errors: [{ messageId: "preferLodash" }],
            output: null,
        },
        {
            code: 'const result = ["z", "a"].sort();',
            errors: [{ messageId: "preferLodash" }],
            output: 'import { sortBy } from "lodash";\nconst result = sortBy(["z", "a"]);',
        },
        {
            code: "declare const items: string[]; const result = [...items].sort();",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { sortBy } from "lodash";\ndeclare const items: string[]; const result = sortBy([...items]);',
        },
        {
            code: "const result = [3, -1, 2].sort((left, right) => left - right);",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { sortBy } from "lodash";\nconst result = sortBy([3, -1, 2]);',
        },
        {
            code: "const result = [3, 2].sort((left, right) => { return left - right; });",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { sortBy } from "lodash";\nconst result = sortBy([3, 2]);',
        },
        {
            code: "declare const items: string[]; const result = items.toSorted();",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { sortBy } from "lodash";\ndeclare const items: string[]; const result = sortBy(items);',
        },
        {
            code: 'declare const items: string[]; const result = (console.log("read"), items).length === 0;',
            errors: [{ messageId: "preferLodash" }],
            output: 'import { isEmpty } from "lodash";\ndeclare const items: string[]; const result = isEmpty((console.log("read"), items));',
        },
        ...[
            "const result = [3, 2].sort(async (left, right) => left - right);",
            "const result = [3, 2].sort(function* (left, right) { return left - right; });",
            "declare const items: number[]; items.sort((left, right) => left - right);",
            "declare const items: string[]; items.sort();",
            "const result = [2, 10].sort();",
            "const result = [NaN, 3, 2].sort((left, right) => left - right);",
            "const result = [3, 2].sort((left, right) => right - left);",
            "const result = [3, 2].sort((left, right) => { console.log(left); return left - right; });",
            'const result = ["z", "a"].sort((left, right) => left.localeCompare(right));',
            "const result = [1, 2].sort((left, right) => /* keep */ left - right);",
            "const result = [1, , 2].sort((left, right) => left - right);",
        ].map((code) => ({
            code,
            errors: [{ messageId: "preferLodash" as const }],
            output: null,
        })),
    ],
    valid: [
        "declare const items: string[]; const result = new Set(items);",
        'const result = [...new Set("hello")];',
        "declare const items: Set<string>; const result = [...new Set(items)];",
        "declare const items: Iterable<string>; const result = [...new Set(items)];",
        "declare const items: any; const result = [...new Set(items)];",
        'declare const items: string[]; const result = [...new Set(items), "extra"];',
        "declare const items: string[]; const result = Array.from(new Set(items), value => value);",
        "function check(Set: new (items: string[]) => Iterable<string>, items: string[]) { return [...new Set(items)]; }",
        "function check(Array: { from: (items: Set<string>) => unknown }, items: string[]) { return Array.from(new Set(items)); }",
        "declare const items: Uint8Array; const result = items.filter(Boolean);",
        "declare const items: string[] | undefined; const result = items?.filter(Boolean);",
        "declare const items: { filter: (predicate: unknown) => unknown }; const result = items.filter(Boolean);",
        'declare const items: string[]; const result = items.filter(Boolean, console.log("keep"));',
        "function check(Boolean: (value: unknown) => boolean, items: string[]) { return items.filter(Boolean); }",
        "declare const value: string; const result = Math.max(-10, Math.min(10, value));",
        "declare const value: any; const result = Math.max(-10, Math.min(10, value));",
        "declare const value: number; const result = Math.max(10, Math.min(-10, value));",
        "declare const value: number; declare const low: number; const result = Math.max(low, Math.min(10, value));",
        "declare const value: number; const result = Math.max(-10, Math.max(10, value));",
        'declare const value: number; const result = Math.max(-10, Math.min(10, value), console.log("keep"));',
        "function check(Math: { max: (...values: number[]) => number; min: (...values: number[]) => number }, value: number) { return Math.max(-10, Math.min(10, value)); }",
        {
            code: "declare const items: number[]; declare const value: number; const a = [...new Set(items)]; const b = items.filter(Boolean); const c = Math.max(-10, Math.min(10, value));",
            options: [{ methods: ["isEmpty", "sortBy"] }],
        },
        {
            code: "declare const items: number[]; declare const value: number; const a = [...new Set(items)]; const b = items.filter(Boolean); const c = Math.max(-10, Math.min(10, value));",
            options: [{ methods: [] }],
        },
        "const items: string[] = []; const size = items.length;",
        "const items: string[] = []; const result = items.length === 1;",
        "const items: string[] = []; const result = items.length < 0;",
        "const items: string[] = []; const result = items.length <= 1;",
        "const items: string[] = []; const result = items.length > 1;",
        "const items: string[] | undefined = undefined; const result = items?.length === 0;",
        "declare const items: any; const result = items.length === 0;",
        "declare const items: { length: number }; const result = items.length === 0;",
        "declare const items: { sort: () => unknown }; items.sort();",
        "const items = [1, 2]; items.sort.call(items);",
        {
            code: "const items: string[] = []; const result = items.length === 0; items.sort();",
            options: [{ methods: [] }],
        },
        {
            code: "const items: string[] = []; items.sort();",
            options: [{ methods: ["isEmpty"] }],
        },
    ],
});
