import { codeBlock } from "common-tags";
import { createTsxRuleTester, RuleTester } from "../test/test-utils";
import { exportMatchesFilename } from "./export-matches-filename";

const ruleTester = createTsxRuleTester();

ruleTester.run("export-matches-filename", exportMatchesFilename, {
    invalid: [
        {
            code: codeBlock`
                export default function foo() {};
            `,
            errors: [
                {
                    data: { filename: "noop.ts" },
                    messageId: "defaultMismatch",
                },
            ],
            filename: "noop.ts",
            output: codeBlock`
                export default function noop() {};
            `,
        },
        {
            code: codeBlock`
                export default class OldName {}
            `,
            errors: [
                {
                    data: { filename: "user-service.ts" },
                    messageId: "defaultMismatch",
                },
            ],
            filename: "user-service.ts",
            options: [{ casing: "kebab-case" }],
            output: codeBlock`
                export default class UserService {}
            `,
        },
        {
            code: codeBlock`
                export const noop = 1;

                export default () => {};
            `,
            errors: [{ messageId: "defaultMismatch" }],
            filename: "noop.ts",
            name: "the default takes precedence over matching named exports",
            output: null,
        },
        {
            code: codeBlock`
                const wrong = 1;

                export { wrong as default };
            `,
            errors: [{ messageId: "defaultMismatch" }],
            filename: "noop.ts",
            output: null,
        },
        {
            code: codeBlock`
                export class UserService {}
            `,
            errors: [
                {
                    data: {
                        casing: "camelCase",
                        filename: "UserService.ts",
                    },
                    messageId: "filenameMismatch",
                },
            ],
            filename: "UserService.ts",
            name: "camelCase is the default even for PascalCase filenames",
            output: null,
        },
        {
            code: codeBlock`
                export default function userService() {}
            `,
            errors: [
                {
                    data: {
                        casing: "kebab-case",
                        filename: "userService.ts",
                    },
                    messageId: "filenameMismatch",
                },
            ],
            filename: "src/userService.ts",
            options: [{ casing: "kebab-case" }],
            output: null,
        },
        {
            code: codeBlock`
                export * from "./service";
            `,
            errors: [{ messageId: "filenameMismatch" }],
            filename: "user_service.ts",
            options: [{ casing: "kebab-case" }],
            output: null,
        },
        {
            code: codeBlock`
                export default function oldName() {}
            `,
            errors: [{ messageId: "defaultMismatch" }],
            filename: "user-service.ts",
            options: [{ casing: "kebab-case" }],
            output: codeBlock`
                export default function userService() {}
            `,
        },
        {
            code: codeBlock`
                const noop = 1;

                export { noop as wrong };
            `,
            errors: [{ messageId: "namedMismatch" }],
            filename: "noop.ts",
            name: "compares the public name of a named export",
            output: null,
        },
        {
            code: codeBlock`
                const noop = 1;

                export default function wrong() {}
            `,
            errors: [{ messageId: "defaultMismatch" }],
            filename: "noop.ts",
            name: "leaves an existing binding intact",
            output: null,
        },
        {
            code: codeBlock`
                export default function wrong() {
                    return noop;
                }
            `,
            errors: [{ messageId: "defaultMismatch" }],
            filename: "noop.ts",
            name: "does not capture a free reference",
            output: null,
        },
        {
            code: codeBlock`
                export default function wrong() {
                    return wrong();
                }
            `,
            errors: [{ messageId: "defaultMismatch" }],
            filename: "noop.ts",
            name: "preserves a recursive reference",
            output: null,
        },
        {
            code: codeBlock`
                export default class Wrong {
                    self = Wrong;
                }
            `,
            errors: [{ messageId: "defaultMismatch" }],
            filename: "noop.ts",
            name: "preserves references to a class's inner name",
            output: null,
        },
        {
            code: codeBlock`
                export default function wrong() {}
            `,
            errors: [{ messageId: "defaultMismatch" }],
            filename: "class.ts",
            name: "does not introduce a reserved name",
            output: null,
        },
    ],
    valid: [
        {
            code: codeBlock`
                const userService = {};
            `,
            filename: "user_service.ts",
            options: [{ casing: "kebab-case" }],
        },
        {
            code: codeBlock`
                const readFile = () => {};

                export default readFile as () => void;
            `,
            filename: "src/helpers/readFile.ts",
        },
        {
            code: codeBlock`
                function readFile() {}

                export { readFile as default };
            `,
            filename: "readFile.ts",
        },
        {
            code: codeBlock`
                function readFile() {}

                export = readFile;
            `,
            filename: "readFile.ts",
        },
        {
            code: codeBlock`
                type User = {};

                class UserService {}

                export type { User };
                export { UserService };
            `,
            filename: "src/user-service.ts",
            options: [{ casing: "kebab-case" }],
        },
        {
            code: codeBlock`
                export declare function userService(): void;
            `,
            filename: "UserService.d.ts",
            options: [{ casing: "PascalCase" }],
        },
        {
            code: codeBlock`
                export const { reader: readFile } = helpers;
            `,
            filename: "read_file.ts",
            options: [{ casing: "snake_case" }],
        },
        {
            code: codeBlock`
                export { local as "readFile" } from "./io";
            `,
            filename: "READ_FILE.ts",
            options: [{ casing: "UPPER_CASE" }],
        },
        {
            code: codeBlock`
                export default class UserService {}
            `,
            filename: "userService.ts",
        },
        {
            code: codeBlock`
                export * as helpers from "./io";
            `,
            filename: "helpers.ts",
        },
        {
            code: codeBlock`
                export { default } from "./read-file";

                export const other = 1;
            `,
            filename: "index.ts",
        },
        {
            code: codeBlock`
                export * from "./read-file";
            `,
            filename: "index.ts",
        },
        {
            code: codeBlock`
                const local = 1;

                export {};
            `,
            filename: "user_service.ts",
            options: [{ casing: "kebab-case" }],
        },
        {
            code: codeBlock`
                export default function local() {}
            `,
            filename: "<text>",
        },
        {
            code: codeBlock`
                export default function wrong() {}
            `,
            filename: "index.ts",
            options: [{ ignore: ["index.ts"] }],
        },
        {
            code: codeBlock`
                export const wrong = 1;
            `,
            filename: "user-service.test.ts",
            options: [{ casing: "kebab-case", ignore: ["*.test.ts"] }],
        },
    ],
});

// Use Espree to cover JSX tag references missing from its scope analysis.
const espreeRuleTester = new RuleTester({
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
});

espreeRuleTester.run(
    "export-matches-filename with Espree",
    exportMatchesFilename,
    {
        invalid: [
            {
                code: codeBlock`
                    export default function Old() {}

                    const view = <Old />;
                `,
                errors: [{ messageId: "defaultMismatch" }],
                filename: "Component.js",
                options: [{ casing: "PascalCase" }],
                output: null,
            },
        ],
        valid: [],
    }
);
