import tsEslint from "typescript-eslint";
import { RuleTester } from "../test/test-utils";
import { primaryExportMatchesFilename } from "./primary-export-matches-filename";

const ruleTester = new RuleTester({
    languageOptions: { parser: tsEslint.parser },
});

ruleTester.run(
    "primary-export-matches-filename",
    primaryExportMatchesFilename,
    {
        invalid: [
            {
                code: "export default function foo() {};",
                errors: [
                    {
                        data: { expected: "noop" },
                        messageId: "defaultMismatch",
                    },
                ],
                filename: "noop.ts",
                output: "export default function noop() {};",
            },
            {
                code: "export default class OldName {}",
                errors: [
                    {
                        data: { expected: "UserService" },
                        messageId: "defaultMismatch",
                    },
                ],
                filename: "user-service.ts",
                options: [{ casing: "PascalCase" }],
                output: "export default class UserService {}",
            },
            {
                code: "export const noop = 1; export default () => {};",
                errors: [{ messageId: "defaultMismatch" }],
                filename: "noop.ts",
                name: "the default takes precedence over matching named exports",
                output: null,
            },
            {
                code: "const wrong = 1; export { wrong as default };",
                errors: [{ messageId: "defaultMismatch" }],
                filename: "noop.ts",
                output: null,
            },
            {
                code: "export const UserService = 1; export type User = {};",
                errors: [
                    {
                        data: { expected: "userService" },
                        messageId: "namedMismatch",
                    },
                ],
                filename: "UserService.ts",
                name: "camelCase is the default even for PascalCase filenames",
                output: null,
            },
            {
                code: "const noop = 1; export { noop as wrong };",
                errors: [{ messageId: "namedMismatch" }],
                filename: "noop.ts",
                name: "compares the public name of a named export",
                output: null,
            },
            {
                code: "const noop = 1; export default function wrong() {}",
                errors: [{ messageId: "defaultMismatch" }],
                filename: "noop.ts",
                name: "leaves an existing binding intact",
                output: null,
            },
            {
                code: "export default function wrong() { return noop; }",
                errors: [{ messageId: "defaultMismatch" }],
                filename: "noop.ts",
                name: "does not capture a free reference",
                output: null,
            },
            {
                code: "export default function wrong() { return wrong(); }",
                errors: [{ messageId: "defaultMismatch" }],
                filename: "noop.ts",
                name: "preserves a recursive reference",
                output: null,
            },
            {
                code: "export default class Wrong { self = Wrong; }",
                errors: [{ messageId: "defaultMismatch" }],
                filename: "noop.ts",
                name: "preserves references to a class's inner name",
                output: null,
            },
            {
                code: "export default function wrong() {}",
                errors: [{ messageId: "defaultMismatch" }],
                filename: "class.ts",
                name: "does not introduce a reserved name",
                output: null,
            },
        ],
        valid: [
            {
                code: "const readFile = () => {}; export default readFile as () => void;",
                filename: "src/helpers/read-file.ts",
            },
            {
                code: "function readFile() {} export { readFile as default };",
                filename: "read-file.ts",
            },
            {
                code: "function readFile() {} export = readFile;",
                filename: "read-file.ts",
            },
            {
                code: "type User = {}; class UserService {} export type { User }; export { UserService };",
                filename: "src/user-service.ts",
                options: [{ casing: "PascalCase" }],
            },
            {
                code: "export interface UserService {}",
                filename: "user-service.d.ts",
                options: [{ casing: "PascalCase" }],
            },
            {
                code: "export const { reader: read_file } = helpers;",
                filename: "read-file.ts",
                options: [{ casing: "snake_case" }],
            },
            {
                code: 'export { local as "READ_FILE" } from "./io";',
                filename: "read-file.ts",
                options: [{ casing: "UPPER_CASE" }],
            },
            {
                code: 'export * as helpers from "./io";',
                filename: "helpers.ts",
            },
            {
                code: 'export { default } from "./read-file"; export const other = 1;',
                filename: "index.ts",
            },
            {
                code: 'export * from "./read-file";',
                filename: "index.ts",
            },
            {
                code: "const local = 1; export {};",
                filename: "noop.ts",
            },
            {
                code: "export default function local() {}",
                filename: "<text>",
            },
        ],
    }
);

const jsxRuleTester = new RuleTester({
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
});

jsxRuleTester.run(
    "primary-export-matches-filename with Espree",
    primaryExportMatchesFilename,
    {
        invalid: [
            {
                code: "export default function Old() {} const view = <Old />;",
                errors: [{ messageId: "defaultMismatch" }],
                filename: "Component.js",
                options: [{ casing: "PascalCase" }],
                output: null,
            },
        ],
        valid: [],
    }
);
