import { codeBlock } from "common-tags";
import { createTsxRuleTester } from "../test/test-utils";
import { consistentFilenameCasing } from "./consistent-filename-casing";

const ruleTester = createTsxRuleTester();

const SCRIPT = codeBlock`
    const userService = {};
`;

ruleTester.run("consistent-filename-casing", consistentFilenameCasing, {
    invalid: [
        {
            code: SCRIPT,
            errors: [
                {
                    data: { casing: "camelCase", filename: "user-service.ts" },
                    messageId: "filenameMismatch",
                },
            ],
            filename: "src/user-service.ts",
        },
        {
            code: SCRIPT,
            errors: [
                {
                    data: { casing: "kebab-case", filename: "userService.ts" },
                    messageId: "filenameMismatch",
                },
            ],
            filename: "src/userService.ts",
            options: [{ casing: "kebab-case" }],
        },
    ],
    valid: [
        { code: SCRIPT, filename: "src/UserComponents/userService.ts" },
        { code: SCRIPT, filename: "<input>" },
        { code: SCRIPT, filename: "<text>" },
        {
            code: SCRIPT,
            filename: "src/user-service.ts",
            options: [{ casing: "kebab-case" }],
        },
        {
            code: "declare const userService: object;",
            filename: "userService.d.mts",
        },
        {
            code: SCRIPT,
            filename: "src/foo-service.test.ts",
            options: [{ casing: "kebab-case", ignore: ["*.test.ts"] }],
        },
        {
            code: SCRIPT,
            filename: "src/vitest.config.ts",
            options: [{ casing: "kebab-case", ignore: ["vitest.config.ts"] }],
        },
    ],
});
