import { codeBlock } from "common-tags";
import tsEslint from "typescript-eslint";
import { RuleName } from "../enums/rule-name";
import { rules } from "../index";
import { RuleTester } from "../test/test-utils";

const ruleTester = new RuleTester({
    languageOptions: {
        parser: tsEslint.parser,
    },
});

ruleTester.run(
    RuleName.NoDependencyReexports,
    rules[RuleName.NoDependencyReexports],
    {
        invalid: [
            codeBlock`
                export { Button } from "ui-library";
            `,
            codeBlock`
                export * from "ui-library";
            `,
            codeBlock`
                export type * from "@example/library/types";
            `,
            codeBlock`
                export type { Sample as Stored } from "@example/library";
            `,
            codeBlock`
                export { type Sample } from "@example/library";
            `,
            codeBlock`
                export * as Library from "@example/library";
            `,
            codeBlock`
                import type { Sample as Stored } from "@example/library";

                export type { Stored as Sample };
            `,
            codeBlock`
                import { Button } from "ui-library";

                export { Button };
            `,
            codeBlock`
                import Button from "ui-library";

                export { Button as Control };
            `,
            codeBlock`
                import { Button } from "ui-library";

                export default Button;
            `,
            codeBlock`
                import * as UI from "ui-library";

                export default UI.Button;
            `,
            codeBlock`
                export type Sample = import("@example/library").Sample;
            `,
            codeBlock`
                import type * as Library from "@example/library";

                type Stored = Library.Sample;

                export type { Stored as Sample };
            `,
            codeBlock`
                type Sample = import("@example/library").Sample;
                type Stored = Sample;

                export type { Stored };
            `,
            codeBlock`
                export import Library = require("@example/library");
            `,
            codeBlock`
                import Library = require("@example/library");

                export = Library;
            `,
            codeBlock`
                import * as UI from "ui-library";

                export import Button = UI.Button;
            `,
        ].map((code) => ({
            code,
            errors: [{ messageId: "dependency" as const }],
            output: null,
        })),
        valid: [
            codeBlock`
                import { Button } from "ui-library";

                Button();
            `,
            codeBlock`
                export type * from "./playback/index.js";
            `,
            codeBlock`
                export * as Helpers from "../helpers.js";
            `,
            codeBlock`
                export { Button } from "@/components";
            `,
            codeBlock`
                import type { Sample } from "./sample.js";

                export type { Sample };
            `,
            codeBlock`
                import { Button } from "@/components";

                export default Button;
            `,
            codeBlock`
                export type Sample = import("./sample.js").Sample;
            `,
            codeBlock`
                import type { Sample } from "@example/library";

                export type SampleName = Pick<Sample, "name">;
            `,
            codeBlock`
                import type { Sample } from "@example/library";

                export type Samples = { values: Sample[] };
            `,
            codeBlock`
                import type { Sample } from "@example/library";

                export type Identity<Sample> = Sample;
            `,
            codeBlock`
                import type { Sample } from "@example/library";

                export type Samples = import("@example/library").Sample[];
            `,
            codeBlock`
                type First = Second;
                type Second = First;

                export type { First };
            `,
        ],
    }
);
