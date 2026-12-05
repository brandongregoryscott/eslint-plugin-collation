import type {
    JsxEmit,
    ModuleKind,
    ModuleResolutionKind,
    Program,
} from "typescript";
import isEmpty from "lodash/isEmpty";
import isError from "lodash/isError";
import sortBy from "lodash/sortBy";
import { readdirSync } from "node:fs";
import { basename, dirname, extname, join, posix, resolve } from "node:path";
import { RuleName } from "../enums/rule-name";
import {
    isEmptyStatement,
    isExportAllDeclaration,
    isExportNamedDeclaration,
    isExpressionStatement,
    isImportDeclaration,
} from "../utils/node-utils";
import { createRule } from "../utils/rule-utils";

type ExhaustiveIndexOptions = {
    except?: string[];
};

type ReExportPathStyle = "extensionless" | "javascript" | "jsx" | "source";

const JAVASCRIPT_EXTENSIONS: ReadonlyMap<string, string> = new Map([
    [".mts", ".mjs"],
    [".ts", ".js"],
    [".tsx", ".js"],
]);

const DIRECTORY_SHADOWING_EXTENSIONS = [
    ".ts",
    ".tsx",
    ".d.ts",
    ".js",
    ".jsx",
    ".json",
    ".node",
];

// TypeScript enum values, checked against its types to avoid a runtime import.
const ES_MODULE: ModuleKind.ESNext = 99;

const PRESERVE_JSX: JsxEmit.Preserve = 1;

const NODE16_RESOLUTION: ModuleResolutionKind.Node16 = 3;

const NODE_NEXT_RESOLUTION: ModuleResolutionKind.NodeNext = 99;

const NODE16_MODULE: ModuleKind.Node16 = 100;

const NODE18_MODULE: ModuleKind.Node18 = 101;

const NODE20_MODULE: ModuleKind.Node20 = 102;

const NODE_NEXT_MODULE: ModuleKind.NodeNext = 199;

const NODE_RESOLUTIONS: ReadonlySet<ModuleResolutionKind> = new Set([
    NODE16_RESOLUTION,
    NODE_NEXT_RESOLUTION,
]);

const NODE_MODULES: ReadonlySet<ModuleKind> = new Set([
    NODE16_MODULE,
    NODE18_MODULE,
    NODE20_MODULE,
    NODE_NEXT_MODULE,
]);

const exhaustiveIndex = createRule<[ExhaustiveIndexOptions], "missing">({
    create(context, options) {
        const [{ except = [] }] = options;

        const filename =
            context.physicalFilename ??
            context.getPhysicalFilename?.() ??
            context.getFilename();
        const indexName = basename(filename);

        if (!isIndexName(indexName)) {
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
                        isImportDeclaration(statement) ||
                        isExportAllDeclaration(statement) ||
                        (isExportNamedDeclaration(statement) &&
                            statement.declaration == null) ||
                        isEmptyStatement(statement) ||
                        (isExpressionStatement(statement) &&
                            statement.directive != null)
                );

                if (!isBarrel) {
                    return;
                }

                const sources = new Set<string>();

                for (const statement of node.body) {
                    if (
                        isExportAllDeclaration(statement) &&
                        statement.exported == null
                    ) {
                        sources.add(statement.source.value);
                    }
                }

                const entries = readDirectory(directory);
                const source = context.sourceCode ?? context.getSourceCode();
                const pathStyle = getReExportPathStyle(
                    source.parserServices?.program,
                    filename
                );
                const missingPaths = new Set<string>();
                const fileNames = new Set(
                    entries
                        .filter((entry) => !entry.isDirectory())
                        .map(({ name }) => name)
                );
                const sourceNames = sortBy(entries, "name").flatMap((entry) => {
                    if (entry.isFile()) {
                        return [entry.name];
                    }

                    if (!entry.isDirectory()) {
                        return [];
                    }

                    const childIndexes = readDirectory(
                        join(directory, entry.name)
                    ).filter(
                        (child) => child.isFile() && isIndexName(child.name)
                    );

                    return sortBy(childIndexes, "name").map(
                        (child) => `${entry.name}/${child.name}`
                    );
                });

                for (const name of sourceNames) {
                    const extension = extname(name);
                    const outputExtension =
                        JAVASCRIPT_EXTENSIONS.get(extension);

                    if (outputExtension == null || excludedNames.has(name)) {
                        continue;
                    }

                    const stem = name.slice(0, -extension.length);

                    if (/\.(?:d|spec|test)$/.test(stem)) {
                        continue;
                    }

                    const isNested = name.includes("/");
                    const stemPath = `./${stem}`;
                    const extensionlessPath =
                        isNested && extension === ".mts" ? undefined : stemPath;
                    const sourcePath = `./${name}`;
                    const outputPath = stemPath + outputExtension;
                    const jsxPath =
                        extension === ".tsx" ? `${stemPath}.jsx` : undefined;
                    const folder = posix.dirname(name);
                    const directoryPath =
                        isNested &&
                        extensionlessPath != null &&
                        pathStyle === "extensionless" &&
                        !DIRECTORY_SHADOWING_EXTENSIONS.some((suffix) =>
                            fileNames.has(folder + suffix)
                        )
                            ? `./${folder}`
                            : undefined;

                    if (
                        (extensionlessPath != null &&
                            sources.has(extensionlessPath)) ||
                        sources.has(sourcePath) ||
                        sources.has(outputPath) ||
                        (jsxPath != null && sources.has(jsxPath)) ||
                        (directoryPath != null && sources.has(directoryPath))
                    ) {
                        continue;
                    }

                    const paths = {
                        extensionless:
                            directoryPath ?? extensionlessPath ?? outputPath,
                        javascript: outputPath,
                        jsx: jsxPath ?? outputPath,
                        source: sourcePath,
                    };

                    missingPaths.add(paths[pathStyle]);
                }

                const [firstPath] = missingPaths;

                if (firstPath == null) {
                    return;
                }

                const { text } = source;
                const newline = /\r\n|[\r\n]/.exec(text)?.[0] ?? "\n";
                const prefix =
                    !isEmpty(text) && !/[\r\n]$/.test(text) ? newline : "";
                const reExports = Array.from(
                    missingPaths,
                    (path) => `export * from ${JSON.stringify(path)};`
                ).join(newline);

                for (const path of missingPaths) {
                    context.report({
                        data: { path },
                        // Insert all missing exports in one edit at the end of the file.
                        fix:
                            path === firstPath
                                ? (fixer) =>
                                      fixer.insertTextAfterRange(
                                          [text.length, text.length],
                                          `${prefix}${reExports}${newline}`
                                      )
                                : undefined,
                        messageId: "missing",
                        node,
                    });
                }
            },
        };
    },
    defaultOptions: [{}],
    meta: {
        docs: {
            description:
                "Require wildcard re-exports for sibling source files and child indexes in a TypeScript index",
        },
        fixable: "code",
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

function isIndexName(name: string): boolean {
    const extension = extname(name);

    return (
        JAVASCRIPT_EXTENSIONS.has(extension) &&
        basename(name, extension) === "index"
    );
}

function readDirectory(directory: string) {
    try {
        return readdirSync(directory, { withFileTypes: true });
    } catch (error) {
        if (
            isError(error) &&
            "code" in error &&
            (error.code === "ENOENT" || error.code === "ENOTDIR")
        ) {
            return [];
        }

        throw error;
    }
}

function getReExportPathStyle(
    program: null | Program | undefined,
    filename: string
): ReExportPathStyle {
    if (program?.getSourceFile(filename)?.impliedNodeFormat !== ES_MODULE) {
        return "extensionless";
    }

    const {
        allowImportingTsExtensions,
        emitDeclarationOnly,
        jsx,
        module,
        moduleResolution,
        noEmit,
        rewriteRelativeImportExtensions,
    } = program.getCompilerOptions();
    const usesNodeResolution =
        moduleResolution == null
            ? module != null && NODE_MODULES.has(module)
            : NODE_RESOLUTIONS.has(moduleResolution);

    if (!usesNodeResolution) {
        return "extensionless";
    }

    if (
        rewriteRelativeImportExtensions === true ||
        (allowImportingTsExtensions === true &&
            (noEmit === true || emitDeclarationOnly === true))
    ) {
        return "source";
    }

    return jsx === PRESERVE_JSX ? "jsx" : "javascript";
}

export { exhaustiveIndex };
