import type { FlatConfig } from "@typescript-eslint/utils/ts-eslint";
import { Linter } from "@typescript-eslint/utils/ts-eslint";
import chunk from "lodash/chunk";
import groupBy from "lodash/groupBy";
import sum from "lodash/sum";
import sumBy from "lodash/sumBy";
import path from "node:path";
import tsEslint from "typescript-eslint";
import { describe, expect, it } from "vitest";
import { preferLodash } from "../rules/prefer-lodash";
import { RuleTester } from "../test/test-utils";

const ruleTester = new RuleTester({
    languageOptions: {
        parser: tsEslint.parser,
        parserOptions: {
            projectService: { allowDefaultProject: ["file.ts"] },
            tsconfigRootDir: path.resolve(__dirname, "../.."),
        },
    },
});

ruleTester.run("preferLodash collections", preferLodash, {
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
    ],
});

describe("collection rewrite behavior", () => {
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
