import { Linter } from "@typescript-eslint/utils/ts-eslint";
import difference from "lodash/difference";
import tsEslint from "typescript-eslint";
import { describe, expect, it } from "vitest";
import { configs, rules } from "./index";

/** Rules that need options or type information, or that another rule covers. */
const OPT_IN_RULES = [
    "collation/no-destructured-props-parameter",
    "collation/prefer-import",
    "collation/prefer-lodash",
];

const ALL_RULES = Object.keys(rules).map((name) => `collation/${name}`);

describe("configs", () => {
    it.each([
        { config: configs.recommended, name: "recommended", severity: 1 },
        { config: configs.strict, name: "strict", severity: 2 },
    ])("enables every rule in $name, except the opt-in ones", (testCase) => {
        const { config, severity } = testCase;

        expect(difference(ALL_RULES, Object.keys(config.rules))).toEqual(
            OPT_IN_RULES
        );

        const messages = lint(config, "src/userService.ts");

        expect(messages.map((message) => message.severity)).toEqual([
            severity,
            severity,
        ]);
    });

    it.each([
        { filename: "src/user-service.ts" },
        { filename: "src/index.ts" },
        { filename: "src/user-service.test.tsx" },
        { filename: "src/user-service.spec.ts" },
        { filename: "src/user-service.test-utils.ts" },
        { filename: "vitest.config.ts" },
    ])("allows the filename $filename", (testCase) => {
        expect(lint(configs.recommended, testCase.filename)).toEqual([]);
    });
});

function lint(
    config: typeof configs.recommended,
    filename: string
): Linter.LintMessage[] {
    return new Linter({ configType: "flat" }).verify(
        "class UserService {}\n\nexport { UserService };\n",
        {
            files: ["**/*.{ts,tsx}"],
            languageOptions: { parser: tsEslint.parser },
            plugins: { collation: { rules } },
            rules: config.rules,
        },
        { filename }
    );
}
