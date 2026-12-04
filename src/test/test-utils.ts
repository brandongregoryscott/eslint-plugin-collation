import type { FlatConfig, Linter } from "@typescript-eslint/utils/ts-eslint";
import { RuleTester } from "@typescript-eslint/rule-tester";
import { afterAll, describe, it } from "vitest";

RuleTester.it = it;
RuleTester.describe = describe;
RuleTester.afterAll = afterAll;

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

export { RuleTester, runAutofixTwice };
