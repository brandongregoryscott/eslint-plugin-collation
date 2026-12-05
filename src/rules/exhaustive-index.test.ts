import type { FlatConfig } from "@typescript-eslint/utils/ts-eslint";
import { Linter } from "@typescript-eslint/utils/ts-eslint";
import { codeBlock } from "common-tags";
import isEmpty from "lodash/isEmpty";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import tsEslint from "typescript-eslint";
import { afterAll, describe, expect, it } from "vitest";
import { RuleName } from "../enums/rule-name";
import { configs, rules } from "../index";
import { RuleTester, runAutofixTwice } from "../test/test-utils";

describe("exhaustive-index", () => {
    const directory = mkdtempSync(
        join(tmpdir(), "collation-exhaustive-index-")
    );
    const filename = join(directory, "index.ts");

    const files = {
        "button.test.tsx": "",
        "button.tsx": "export const Button = () => null;",
        "env.d.mts": "",
        "index.ts": "",
        "legacy.js": "",
        "model.mts": "export interface Model {}",
        "model.spec.mts": "",
        "screen.ts": "export default function Screen() {}",
        "types.d.ts": "",
    };

    for (const [name, content] of Object.entries(files)) {
        writeFileSync(join(directory, name), content);
    }

    mkdirSync(join(directory, "nested.ts"));
    writeFileSync(
        join(directory, "nested.ts", "value.ts"),
        "export const nested = 1;"
    );

    afterAll(() => {
        rmSync(directory, { force: true, recursive: true });
    });

    const publicExports = 'export * from "./button";\nexport * from "./model";';
    const screenExport = 'export * from "./screen";';
    const exceptScreen: [{ except: string[] }] = [{ except: ["screen.ts"] }];

    const ruleTester = new RuleTester({
        languageOptions: { parser: tsEslint.parser },
    });

    ruleTester.run(RuleName.ExhaustiveIndex, rules[RuleName.ExhaustiveIndex], {
        invalid: [
            {
                code: '"use client";\n;\n' + screenExport,
                errors: [
                    { data: { path: "./button" }, messageId: "missing" },
                    { data: { path: "./model" }, messageId: "missing" },
                ],
                filename,
                name: "adds all missing siblings after a directive and existing export",
                output: `"use client";\n;\n${screenExport}\n${publicExports}\n`,
            },
            {
                code: "",
                errors: [
                    { data: { path: "./button" }, messageId: "missing" },
                    { data: { path: "./model" }, messageId: "missing" },
                ],
                filename,
                name: "fills an empty barrel while respecting exclusions",
                options: exceptScreen,
                output: `${publicExports}\n`,
            },
            {
                code: `${publicExports.replaceAll(
                    "\n",
                    "\r\n"
                )}\r\n// End of public exports`,
                errors: [{ data: { path: "./screen" }, messageId: "missing" }],
                filename,
                name: "preserves comments and CRLF line endings",
                output: `${publicExports.replaceAll(
                    "\n",
                    "\r\n"
                )}\r\n// End of public exports\r\n${screenExport}\r\n`,
            },
            ...[
                {
                    name: "requires a wildcard alongside a named re-export",
                    statement: 'export { Button } from "./button";',
                },
                {
                    name: "requires a wildcard alongside a namespace re-export",
                    statement: 'export * as buttons from "./button";',
                },
                {
                    name: "requires a wildcard alongside a type-only named re-export",
                    statement: 'export type { Button } from "./button";',
                },
                {
                    name: "requires a wildcard when the explicit extension does not match the sibling",
                    statement: 'export * from "./button.ts";',
                },
                {
                    name: "requires a wildcard alongside a side-effect import",
                    statement: 'import "./button";',
                },
            ].map(({ name, statement }) => ({
                code: `${statement}\nexport * from "./model";`,
                errors: [
                    {
                        data: { path: "./button" },
                        messageId: "missing" as const,
                    },
                ],
                filename,
                name,
                options: exceptScreen,
                output: `${statement}\nexport * from "./model";\nexport * from "./button";\n`,
            })),
            {
                code: `${publicExports}\nexport { default as Screen } from "./screen";`,
                errors: [{ data: { path: "./screen" }, messageId: "missing" }],
                filename,
                name: "requires a wildcard even for a default-only sibling",
                output: `${publicExports}\nexport { default as Screen } from "./screen";\n${screenExport}\n`,
            },
            {
                code: publicExports,
                errors: [{ data: { path: "./screen" }, messageId: "missing" }],
                filename,
                name: "matches exclusions by exact filename including the extension",
                options: [{ except: ["screen", "./screen.ts", "*.ts"] }],
                output: `${publicExports}\n${screenExport}\n`,
            },
        ],
        valid: [
            {
                code: 'export * from "./button.tsx";\nexport type * from "./model.mts";',
                filename,
                name: "accepts wildcard paths with matching source extensions",
                options: exceptScreen,
            },
            {
                code: 'export * from "./button";\nexport type * from "./model";',
                filename,
                name: "accepts an extensionless type-only wildcard",
                options: exceptScreen,
            },
            {
                code: `${publicExports}\n${screenExport}`,
                filename,
                name: "accepts a complete index and ignores tests, declarations, other extensions and nested files",
            },
            {
                code: publicExports,
                filename,
                name: "accepts an explicitly excluded sibling",
                options: exceptScreen,
            },
            {
                code: screenExport,
                filename: join(directory, "foo.ts"),
                name: "ignores files with non-index names",
            },
            {
                code: screenExport + "\nfunction helper() {}",
                filename,
                name: "ignores an index that declares a local function",
            },
            {
                code: 'export { Button } from "./button";\nexport function App() { return <main />; }',
                filename: join(directory, "index.tsx"),
                name: "ignores an index that exports its own component",
            },
            {
                code: "export type Options = { enabled: boolean };",
                filename,
                name: "ignores an index that declares a local type",
            },
            {
                code: screenExport + "\nstartApp();",
                filename,
                name: "ignores an index that runs local code",
            },
            {
                code: "",
                filename: join(directory, "absent", "index.ts"),
                name: "ignores a virtual index with no directory to scan",
            },
        ],
    });

    const nestedDirectory = join(directory, "nested.ts", "barrels");
    const nestedFilename = join(nestedDirectory, "index.ts");

    for (const folder of ["constants", "private", "types"]) {
        mkdirSync(join(nestedDirectory, folder), { recursive: true });
        writeFileSync(join(nestedDirectory, folder, "index.ts"), "");
    }

    writeFileSync(nestedFilename, "");
    writeFileSync(join(nestedDirectory, "constants.ts"), "");
    mkdirSync(join(nestedDirectory, "schema"));
    writeFileSync(join(nestedDirectory, "schema", "index.mts"), "");
    mkdirSync(join(nestedDirectory, "utils"));
    writeFileSync(join(nestedDirectory, "utils", "helpers.ts"), "");

    ruleTester.run(
        "exhaustive-index nested barrels",
        rules[RuleName.ExhaustiveIndex],
        {
            invalid: [
                {
                    code: 'export * from "./constants";',
                    errors: [
                        {
                            data: { path: "./constants/index" },
                            messageId: "missing",
                        },
                        {
                            data: { path: "./schema/index.mjs" },
                            messageId: "missing",
                        },
                        { data: { path: "./types" }, messageId: "missing" },
                    ],
                    filename: nestedFilename,
                    name: "adds child indexes and uses an explicit index path when a sibling shadows the directory",
                    options: [{ except: ["private/index.ts"] }],
                    output:
                        codeBlock`
                            export * from "./constants";
                            export * from "./constants/index";
                            export * from "./schema/index.mjs";
                            export * from "./types";
                        ` + "\n",
                },
            ],
            valid: [
                {
                    code: 'export * from "./constants";\nexport * from "./constants/index.ts";\nexport * from "./private/index.js";\nexport * from "./schema/index.mjs";\nexport type * from "./types";',
                    filename: nestedFilename,
                    name: "accepts directory imports and explicit source or output paths for child indexes",
                },
            ],
        }
    );

    it.each([
        {
            compilerOptions: {
                allowImportingTsExtensions: true,
                module: "NodeNext",
                noEmit: true,
            },
            existingPath: "./existing.ts",
            moduleType: "module",
            name: "NodeNext ESM with source extensions",
            suffix: ".ts",
        },
        {
            compilerOptions: { module: "NodeNext" },
            existingPath: "./existing.js",
            moduleType: "module",
            name: "NodeNext ESM with output extensions",
            suffix: ".js",
        },
        {
            compilerOptions: {
                module: "NodeNext",
                rewriteRelativeImportExtensions: true,
            },
            existingPath: "./existing.ts",
            moduleType: "module",
            name: "NodeNext ESM with rewritten extensions",
            suffix: ".ts",
        },
        {
            compilerOptions: { module: "NodeNext" },
            existingPath: "./existing.mjs",
            indexFilename: "index.mts",
            moduleType: "commonjs",
            name: "NodeNext .mts barrel and siblings in a CommonJS package",
            siblingExtension: ".mts",
            suffix: ".mjs",
        },
        {
            compilerOptions: { jsx: "preserve", module: "NodeNext" },
            existingPath: "./existing.jsx",
            moduleType: "module",
            name: "NodeNext ESM with preserved JSX",
            siblingExtension: ".tsx",
            suffix: ".jsx",
        },
        {
            compilerOptions: { module: "NodeNext" },
            existingPath: "./existing",
            moduleType: "commonjs",
            name: "NodeNext CommonJS",
            suffix: "",
        },
        {
            compilerOptions: {
                module: "ESNext",
                moduleResolution: "Bundler",
            },
            existingPath: "./existing",
            moduleType: "module",
            name: "bundler resolution",
            suffix: "",
        },
    ])(
        "converges with consistent-type-exports for $name",
        ({
            compilerOptions,
            existingPath,
            indexFilename = "index.ts",
            moduleType,
            siblingExtension = ".ts",
            suffix,
        }) => {
            const typesDirectory = mkdtempSync(join(directory, "types-"));
            const index = join(typesDirectory, indexFilename);
            const nestedIndex = isEmpty(suffix)
                ? "./types"
                : `./types/index${suffix}`;
            const code = `export type * from "${existingPath}";\n`;
            const expected =
                code + `export type * from "./missing${suffix}";\n`;

            writeFileSync(
                join(typesDirectory, "package.json"),
                JSON.stringify({ type: moduleType })
            );
            writeFileSync(index, code);
            writeFileSync(
                join(typesDirectory, `existing${siblingExtension}`),
                "export interface Existing {}"
            );
            writeFileSync(
                join(typesDirectory, `missing${siblingExtension}`),
                "export interface Missing {}"
            );
            writeFileSync(
                join(typesDirectory, "tsconfig.json"),
                JSON.stringify({
                    compilerOptions: { ...compilerOptions, types: [] },
                })
            );

            const linter = new Linter({ cwd: typesDirectory });
            const config: FlatConfig.Config[] = [
                {
                    files: ["**/*.{ts,mts}"],
                    languageOptions: {
                        parser: tsEslint.parser,
                        parserOptions: {
                            project: "./tsconfig.json",
                            tsconfigRootDir: typesDirectory,
                        },
                    },
                    plugins: {
                        "@typescript-eslint": tsEslint.plugin,
                        collation: { rules },
                    },
                    rules: {
                        "@typescript-eslint/consistent-type-exports": "error",
                        "collation/exhaustive-index": "error",
                    },
                },
            ];
            const { first, second } = runAutofixTwice(linter, code, config, {
                filename: index,
            });

            expect(first).toEqual({
                fixed: true,
                messages: [],
                output: expected,
            });
            expect(second).toEqual({
                fixed: false,
                messages: [],
                output: expected,
            });

            mkdirSync(join(typesDirectory, "types"));
            writeFileSync(
                join(typesDirectory, "types", `index${siblingExtension}`),
                "export interface Nested {}"
            );

            const nested = runAutofixTwice(
                linter,
                expected,
                [
                    ...config,
                    {
                        rules: {
                            "@typescript-eslint/consistent-type-exports": "off",
                        },
                    },
                ],
                { filename: index }
            );
            const expectedNested =
                expected + `export * from "${nestedIndex}";\n`;

            expect(nested.first).toEqual({
                fixed: true,
                messages: [],
                output: expectedNested,
            });
            expect(nested.second).toEqual({
                fixed: false,
                messages: [],
                output: expectedNested,
            });
        }
    );

    it("leaves exhaustive-index opt-in", () => {
        expect(configs.recommended.rules).not.toHaveProperty([
            "collation/exhaustive-index",
        ]);
        expect(configs.strict.rules).not.toHaveProperty([
            "collation/exhaustive-index",
        ]);
    });
});
