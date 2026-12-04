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
import { basename, dirname, extname, resolve } from "node:path";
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
        const indexExtension = extname(indexName);

        if (
            !JAVASCRIPT_EXTENSIONS.has(indexExtension) ||
            basename(indexName, indexExtension) !== "index"
        ) {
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

                let entries;

                try {
                    entries = readdirSync(directory, {
                        withFileTypes: true,
                    });
                } catch (error) {
                    if (
                        isError(error) &&
                        "code" in error &&
                        (error.code === "ENOENT" || error.code === "ENOTDIR")
                    ) {
                        return;
                    }

                    throw error;
                }

                const source = context.sourceCode ?? context.getSourceCode();
                const pathStyle = getReExportPathStyle(
                    source.parserServices?.program,
                    filename
                );
                const missingPaths = new Set<string>();

                for (const entry of sortBy(entries, "name")) {
                    const { name } = entry;
                    const extension = extname(name);
                    const stem = basename(name, extension);
                    const outputExtension =
                        JAVASCRIPT_EXTENSIONS.get(extension);

                    if (
                        !entry.isFile() ||
                        outputExtension == null ||
                        /\.(?:d|spec|test)$/.test(stem) ||
                        excludedNames.has(name)
                    ) {
                        continue;
                    }

                    const extensionlessPath = `./${stem}`;
                    const sourcePath = `./${name}`;
                    const outputPath = extensionlessPath + outputExtension;
                    const jsxPath =
                        extension === ".tsx"
                            ? `${extensionlessPath}.jsx`
                            : undefined;

                    if (
                        sources.has(extensionlessPath) ||
                        sources.has(sourcePath) ||
                        sources.has(outputPath) ||
                        (jsxPath != null && sources.has(jsxPath))
                    ) {
                        continue;
                    }

                    const paths = {
                        extensionless: extensionlessPath,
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
                "Require wildcard re-exports for sibling source files in a TypeScript index",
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
