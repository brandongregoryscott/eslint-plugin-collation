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
                export type { Item as Renamed } from "@example/library";
            `,
            codeBlock`
                export { type Item } from "@example/library";
            `,
            codeBlock`
                export * as Library from "@example/library";
            `,
            codeBlock`
                import type { Item as Renamed } from "@example/library";

                export type { Renamed as Item };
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
                export type Item = import("@example/library").Item;
            `,
            codeBlock`
                import type * as Library from "@example/library";

                type Renamed = Library.Item;

                export type { Renamed as Item };
            `,
            codeBlock`
                type Item = import("@example/library").Item;
                type Renamed = Item;

                export type { Renamed };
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
                export type * from "./helpers/index.js";
            `,
            codeBlock`
                export * as Helpers from "../helpers.js";
            `,
            codeBlock`
                export { Button } from "@/components";
            `,
            codeBlock`
                import type { Item } from "./item.js";

                export type { Item };
            `,
            codeBlock`
                import { Button } from "@/components";

                export default Button;
            `,
            codeBlock`
                export type Item = import("./item.js").Item;
            `,
            codeBlock`
                import type { Item } from "@example/library";

                export type ItemName = Pick<Item, "name">;
            `,
            codeBlock`
                import type { Item } from "@example/library";

                export type Items = { values: Item[] };
            `,
            codeBlock`
                import type { Item } from "@example/library";

                export type Identity<Item> = Item;
            `,
            codeBlock`
                import type { Item } from "@example/library";

                export type Items = import("@example/library").Item[];
            `,
            codeBlock`
                type First = Second;
                type Second = First;

                export type { First };
            `,
        ],
    }
);
