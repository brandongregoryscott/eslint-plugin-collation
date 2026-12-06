import type { FlatConfig, Linter } from "@typescript-eslint/utils/ts-eslint";
import { RuleTester } from "@typescript-eslint/rule-tester";
import tsEslint from "typescript-eslint";
import { afterAll, describe, it } from "vitest";

RuleTester.it = it;
RuleTester.describe = describe;
RuleTester.afterAll = afterAll;

function createTsxRuleTester(): RuleTester {
    return new RuleTester({
        languageOptions: {
            parser: tsEslint.parser,
            parserOptions: { ecmaFeatures: { jsx: true } },
        },
    });
}

function runAutofixTwice(
    linter: Linter,
    code: string,
    config: FlatConfig.Config[],
    options: Linter.FixOptions = {}
) {
    const first = linter.verifyAndFix(code, config, options);
    const second = linter.verifyAndFix(first.output, config, options);

    return { first, second };
}

export { createTsxRuleTester, RuleTester, runAutofixTwice };
