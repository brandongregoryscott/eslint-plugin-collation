import sortBy from "lodash/sortBy";
import { readdirSync } from "node:fs";
import { basename, dirname, extname, resolve } from "node:path";
import { RuleName } from "../enums/rule-name";
import { createRule } from "../utils/rule-utils";

type ExhaustiveIndexOptions = {
    except?: string[];
};

const exhaustiveIndex = createRule<[ExhaustiveIndexOptions], "missing">({
    create(context, options) {
        const [{ except = [] }] = options;

        const filename =
            context.physicalFilename ??
            context.getPhysicalFilename?.() ??
            context.getFilename();
        const indexName = basename(filename);

        if (!/^index\.(?:ts|tsx|mts)$/.test(indexName)) {
            return {};
        }

        const directory = dirname(
            resolve(
                context.cwd ?? context.getCwd?.() ?? process.cwd(),
                filename
            )
        );
        const excludedNames = new Set([indexName, ...except]);

        return {
            Program(node) {
                const isBarrel = node.body.every(
                    (statement) =>
                        statement.type === "ImportDeclaration" ||
                        statement.type === "ExportAllDeclaration" ||
                        (statement.type === "ExportNamedDeclaration" &&
                            statement.declaration == null) ||
                        statement.type === "EmptyStatement" ||
                        (statement.type === "ExpressionStatement" &&
                            statement.directive != null)
                );

                if (!isBarrel) {
                    return;
                }

                const sources = new Set<string>();

                for (const statement of node.body) {
                    if (
                        statement.type === "ExportAllDeclaration" &&
                        statement.exported == null &&
                        statement.exportKind !== "type"
                    ) {
                        sources.add(statement.source.value);
                    }
                }

                let entries;

                try {
                    entries = readdirSync(directory, {
                        withFileTypes: true,
                    });
                } catch (error) {
                    const { code } = error as NodeJS.ErrnoException;

                    if (code === "ENOENT" || code === "ENOTDIR") {
                        return;
                    }

                    throw error;
                }

                for (const entry of sortBy(entries, "name")) {
                    const { name } = entry;

                    if (
                        !entry.isFile() ||
                        !/\.(?:ts|tsx|mts)$/.test(name) ||
                        /\.(?:d|spec|test)\.(?:ts|tsx|mts)$/.test(name) ||
                        excludedNames.has(name)
                    ) {
                        continue;
                    }

                    const path = `./${basename(name, extname(name))}`;

                    if (!sources.has(path)) {
                        context.report({
                            data: { path },
                            messageId: "missing",
                            node,
                        });
                    }
                }
            },
        };
    },
    defaultOptions: [{}],
    meta: {
        docs: {
            description:
                "Require wildcard re-exports for sibling source files in a TypeScript index",
        },
        messages: {
            missing: 'Re-export this module with export * from "{{path}}".',
        },
        schema: [
            {
                additionalProperties: false,
                properties: {
                    except: { items: { type: "string" }, type: "array" },
                },
                type: "object",
            },
        ],
        type: "problem",
    },
    name: RuleName.ExhaustiveIndex,
});

export { exhaustiveIndex };
