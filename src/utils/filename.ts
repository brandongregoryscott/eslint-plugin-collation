import type { RuleContext } from "@typescript-eslint/utils/ts-eslint";
import camelCase from "lodash/camelCase";
import kebabCase from "lodash/kebabCase";
import snakeCase from "lodash/snakeCase";
import upperFirst from "lodash/upperFirst";
import { existsSync } from "node:fs";
import { basename, extname, join } from "node:path";

type FilenameCasingOptions = {
    casing?: keyof typeof Filename.CASINGS;
    ignore?: string[];
};

class Filename {
    static readonly CASINGS = {
        camelCase,
        "kebab-case": kebabCase,
        PascalCase: (name: string) => upperFirst(camelCase(name)),
        snake_case: snakeCase,
        UPPER_CASE: (name: string) => snakeCase(name).toUpperCase(),
    };

    static readonly CASING_SCHEMA = {
        additionalProperties: false,
        properties: {
            casing: { enum: Object.keys(Filename.CASINGS), type: "string" },
            ignore: { items: { type: "string" }, type: "array" },
        },
        type: "object",
    } as const;

    static parts(
        context: Pick<
            RuleContext<string, readonly unknown[]>,
            | "cwd"
            | "getCwd"
            | "getFilename"
            | "getPhysicalFilename"
            | "physicalFilename"
        >
    ) {
        const filename =
            context.physicalFilename ??
            context.getPhysicalFilename?.() ??
            context.getFilename();

        // ESLint uses these names for in-memory input with no filename.
        if (filename === "<input>" || filename === "<text>") {
            return undefined;
        }

        const name = basename(filename);

        // Flat-config lintText() uses a placeholder in the working directory.
        if (
            name === "__placeholder__.js" &&
            filename ===
                join(
                    context.cwd ?? context.getCwd?.() ?? process.cwd(),
                    name
                ) &&
            !existsSync(filename)
        ) {
            return undefined;
        }

        const [declarationExtension] = /\.d\.[cm]?ts$/u.exec(filename) ?? [];
        const extension = declarationExtension ?? extname(filename);

        return { name, stem: basename(name, extension) };
    }
}

export type { FilenameCasingOptions };
export { Filename };
