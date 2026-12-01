import type { FlatConfig } from "@typescript-eslint/utils/ts-eslint";
import { Linter } from "@typescript-eslint/utils/ts-eslint";
import chunk from "lodash/chunk";
import groupBy from "lodash/groupBy";
import sum from "lodash/sum";
import sumBy from "lodash/sumBy";
import path from "node:path";
import tsEslint from "typescript-eslint";
import { describe, expect, it } from "vitest";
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
        {
            code: "const result = [1, 2, 3].reduce((total, value) => total + value, 0);",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { sum } from "lodash";\nconst result = sum([1, 2, 3]);',
        },
        {
            code: "const result = [1, 2, 3].reduce((total, value) => value + total, 0);",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { sum } from "lodash";\nconst result = sum([1, 2, 3]);',
        },
        {
            code: "const result = [-0, 1].reduce((total, value) => { return total + value; }, 0);",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { sum } from "lodash";\nconst result = sum([-0, 1]);',
        },
        {
            code: "declare const values: readonly (1 | 2)[]; const result = values.reduce((total, value) => total + value, 0);",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { sum } from "lodash";\ndeclare const values: readonly (1 | 2)[]; const result = sum(values);',
        },
        {
            code: "const values = [1, 2]; const result = values.reduce((total, value) => total + value, 0);",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { sum } from "lodash";\nconst values = [1, 2]; const result = sum(values);',
        },
        {
            code: "const result = [{ amount: 2 }, { amount: 3 }].reduce((total, item) => total + item.amount, 0);",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { sumBy } from "lodash";\nconst result = sumBy([{ amount: 2 }, { amount: 3 }], (item) => item.amount);',
        },
        {
            code: "const result = [1, 2].reduce((total, value) => total + value * value, 0);",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { sumBy } from "lodash";\nconst result = sumBy([1, 2], (value) => value * value);',
        },
        {
            code: "const result = [1, 2].reduce((total, value) => total + 2, 0);",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { sumBy } from "lodash";\nconst result = sumBy([1, 2], (value) => 2);',
        },
        {
            code: "const result = [{ amount: 2 }].reduce((total, item: { amount: number }) => total + item.amount, 0);",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { sumBy } from "lodash";\nconst result = sumBy([{ amount: 2 }], (item: { amount: number }) => item.amount);',
        },
        ...[
            "declare const values: number[]; const result = values.reduce((total, value) => total + value, 0);",
            "const result = [-0].reduce((total, value) => total + value, 0);",
            "const result = [1, 2].reduce((total, value) => total + /* keep */ value, 0);",
            "declare const values: { amount: number }[]; const result = values.reduce((total, item) => total + item.amount, 0);",
            "declare const values: { amount: 1 }[]; const result = values.reduce((total, item) => total + item.amount, 0);",
            "declare function effect(value: number): number; const result = [1, 2].reduce((total, value) => total + effect(value), 0);",
            "const result = [{ amount: -0 }].reduce((total, item) => total + item.amount, 0);",
            "const result = [1, , 2].reduce<number>((total, value) => total + 2, 0);",
        ].map((code) => ({
            code,
            errors: [{ messageId: "preferLodash" as const }],
            output: null,
        })),
        {
            code: "const items = [1, 2, 3]; for (let offset = 0; offset < items.length; offset += 2) { const batch = items.slice(offset, offset + 2); consume(batch); }",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { chunk } from "lodash";\nconst items = [1, 2, 3]; for (const batch of chunk(items, 2)) { consume(batch); }',
        },
        {
            code: "const SIZE = 2; const items = [1, 2, 3]; for (let offset = 0; offset < items.length; offset += SIZE) { const batch = items.slice(offset, offset + SIZE); if (batch[0]) continue; consume(batch); }",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { chunk } from "lodash";\nconst SIZE = 2; const items = [1, 2, 3]; for (const batch of chunk(items, SIZE)) { if (batch[0]) continue; consume(batch); }',
        },
        {
            code: "const items = [1, 2]; for (let offset = 0; offset < items.length; offset += 1) { const chunk = items.slice(offset, offset + 1); consume(chunk); }",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { chunk as chunk2 } from "lodash";\nconst items = [1, 2]; for (const chunk of chunk2(items, 1)) { consume(chunk); }',
        },
        {
            code: "const items = [1, 2]; for (let offset = 0; offset < items.length; offset += 1) { const batch = items.slice(offset, offset + 1); /* keep */ consume(batch); }",
            errors: [{ messageId: "preferLodash" }],
            output: 'import { chunk } from "lodash";\nconst items = [1, 2]; for (const batch of chunk(items, 1)) { /* keep */ consume(batch); }',
        },
        ...[
            "const items = [1, 2]; for (let offset = 0; offset < items.length; offset += 1) { const batch: number[] = items.slice(offset, offset + 1); consume(batch); }",
            "declare const items: readonly number[]; for (let offset = 0; offset < items.length; offset += 2) { const batch = items.slice(offset, offset + 2); consume(batch); }",
            "const items = [1, 2]; for (let offset = 0; offset < items.length; offset += 1) { const batch = items.slice(offset, offset + 1); items.push(3); }",
            "const items = [1, 2]; for (let offset = 0; offset < items.length; offset += 1) { const batch = items.slice(offset, offset + 1); consume(offset, batch); }",
            "const items = [1, 2]; const alias = items; for (let offset = 0; offset < items.length; offset += 1) { const batch = items.slice(offset, offset + 1); alias.push(3); }",
            "const items = [1, , 3]; for (let offset = 0; offset < items.length; offset += 2) { const batch = items.slice(offset, offset + 2); consume(batch); }",
            "declare const SIZE: number; const items = [1, 2]; for (let offset = 0; offset < items.length; offset += SIZE) { const batch = items.slice(offset, offset + SIZE); consume(batch); }",
            "let SIZE = 1; const items = [1, 2]; for (let offset = 0; offset < items.length; offset += SIZE) { const batch = items.slice(offset, offset + SIZE); SIZE++; }",
            'const items = [1, 2]; for (let offset = 0; offset < items.length; offset += 1) { const batch = items.slice(offset, offset + 1); eval("items.push(3)"); }',
            "const items = [1, 2]; for (let offset = 0; offset < items.length; offset += 1) { /* keep */ const batch = items.slice(offset, offset + 1); consume(batch); }",
        ].map((code) => ({
            code,
            errors: [{ messageId: "preferLodash" as const }],
            output: null,
        })),
        {
            code: 'const result = [{ kind: "kick" }, { kind: "snare" }].reduce((groups, item) => { (groups[item.kind] ??= []).push(item); return groups; }, {} as Record<string, { kind: string }[]>);',
            errors: [{ messageId: "preferLodash" }],
            output: 'import { groupBy } from "lodash";\nconst result = groupBy([{ kind: "kick" }, { kind: "snare" }], (item) => item.kind);',
        },
        {
            code: 'const result = [{ kind: "kick" }].reduce((groups, item) => { (groups[item.kind] ||= []).push(item); return groups; }, {} as Record<string, { kind: string }[]>);',
            errors: [{ messageId: "preferLodash" }],
            output: 'import { groupBy } from "lodash";\nconst result = groupBy([{ kind: "kick" }], (item) => item.kind);',
        },
        ...[
            "declare const items: { kind: string }[]; const result = items.reduce((groups, item) => { (groups[item.kind] ??= []).push(item); return groups; }, {} as Record<string, { kind: string }[]>);",
            'const result = [{ kind: "__proto__" }].reduce((groups, item) => { (groups[item.kind] ??= []).push(item); return groups; }, {} as Record<string, { kind: string }[]>);',
            'const result = [{ kind: "constructor" }].reduce((groups, item) => { (groups[item.kind] ??= []).push(item); return groups; }, {} as Record<string, { kind: string }[]>);',
            'const result = [{ kind: "kick" }].reduce((groups, item) => { /* keep */ (groups[item.kind] ??= []).push(item); return groups; }, {} as Record<string, { kind: string }[]>);',
            "declare const items: { kind: string }[]; const result = Object.groupBy(items, item => item.kind);",
            "declare const items: { kind: string }[]; const result = Map.groupBy(items, item => item.kind);",
            "declare const items: { kind: string }[]; const groups = new Map<string, { kind: string }[]>(); items.forEach(item => { groups.set(item.kind, [...(groups.get(item.kind) ?? []), item]); });",
        ].map((code) => ({
            code,
            errors: [{ messageId: "preferLodash" as const }],
            output: null,
        })),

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
        "const result = [1, 2].reduce((total, value) => total + value, 10);",
        "const result = [1, 2].reduce((total, value) => total + value);",
        "const result = [1, 2].reduce((total, value) => total + value, -0);",
        'const result = ["a", "b"].reduce((total, value) => total + value, "");',
        "const result = [1n, 2n].reduce((total, value) => total + value, 0n);",
        "const result = [1, 2].reduce((total, value, index) => total + value + index, 0);",
        "const result = [1, 2].reduce(async (total, value) => total + value, 0);",
        "const result = [1, 2].reduce((total, value) => { consume(value); return total + value; }, 0);",
        "const result = [1, 2].reduce((total, value) => total + total, 0);",
        "const result = [1, 2].reduce((total, value) => total + (value + total), 0);",
        "declare const values: number[] | undefined; const result = values?.reduce((total, value) => total + value, 0);",
        "declare const values: { reduce: (callback: unknown, seed: number) => unknown }; const result = values.reduce((total, value) => total + value, 0);",
        "declare const items: string[]; for (let offset = 0; offset < items.length; offset++) { consume(items[offset]); }",
        "const SIZE = 1; const items = [1, 2]; for (let offset = 0; offset < items.length; offset += SIZE) { const batch = items.slice(offset, offset + SIZE); const SIZE = 2; consume(batch); }",
        "const items = [1, 2]; for (var offset = 0; offset < items.length; offset += 1) { const batch = items.slice(offset, offset + 1); consume(batch); }",
        "const items = [1, 2]; for (let offset = 1; offset < items.length; offset += 1) { const batch = items.slice(offset, offset + 1); consume(batch); }",
        "const items = [1, 2]; for (let offset = 0; offset < items.length; offset += 0) { const batch = items.slice(offset, offset + 0); consume(batch); }",
        "const items = [1, 2]; for (let offset = 0; offset < items.length; offset += 0.5) { const batch = items.slice(offset, offset + 0.5); consume(batch); }",
        'const result = [{ kind: "kick" }].reduce((groups, item, index) => { (groups[item.kind] ??= []).push(item); return groups; }, {} as Record<string, { kind: string }[]>);',
        'const result = [{ kind: "kick" }].reduce((groups, item) => { (groups[item.kind] ??= []).push(item); return groups; }, { existing: [] });',
        "function check(Object: { groupBy: (items: number[], callback: unknown) => unknown }, items: number[]) { return Object.groupBy(items, item => item); }",
        'class Cache { set(key: string, values: unknown[]) {} get(key: string) { return []; } } const groups = new Cache(); const items = [{ kind: "kick" }]; items.forEach(item => groups.set(item.kind, [...(groups.get(item.kind) ?? []), item]));',
        {
            code: "const result = [1, 2].reduce((total, value) => total + value, 0);",
            options: [{ methods: ["sumBy"] }],
        },
        {
            code: "const result = [{ amount: 1 }].reduce((total, item) => total + item.amount, 0);",
            options: [{ methods: ["sum"] }],
        },
        {
            code: "const result = [1, 2].reduce((total, value) => total + value, 0); const groups = Object.groupBy([1], value => value);",
            options: [{ methods: [] }],
        },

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

describe("collection rewrite integration", () => {
    it.each([
        "const result = [1, -1, 0].reduce((total, value) => total + value, 0);",
        "const result = [1, 2, 3].reduce((total, item) => total + item * item, 0);",
        "const result = [{ amount: 2 }, { amount: 3 }].reduce((total, item) => total + item.amount, 0);",
        "const items = [1, 2, 3, 4, 5]; const result = []; for (let offset = 0; offset < items.length; offset += 2) { const batch = items.slice(offset, offset + 2); if (batch[0] === 3) continue; result.push(batch); }",
        'const result = [{ kind: "kick" }, { kind: "snare" }, { kind: "kick" }].reduce((groups, item) => { (groups[item.kind] ??= []).push(item); return groups; }, {});',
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
                rules: { "collation/prefer-lodash": "error" },
            },
        ];
        const options = { filename: path.resolve(__dirname, "../../file.ts") };
        const fixed = linter.verifyAndFix(code, config, options);
        const repeated = linter.verifyAndFix(fixed.output, config, options);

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
