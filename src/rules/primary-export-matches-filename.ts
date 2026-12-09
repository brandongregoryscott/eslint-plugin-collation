import type { TSESTree } from "@typescript-eslint/utils";
import type { SourceCode } from "@typescript-eslint/utils/ts-eslint";
import { AST_NODE_TYPES, AST_TOKEN_TYPES } from "@typescript-eslint/utils";
import { first, isEmpty } from "lodash";
import camelCase from "lodash/camelCase";
import kebabCase from "lodash/kebabCase";
import snakeCase from "lodash/snakeCase";
import upperFirst from "lodash/upperFirst";
import { basename, extname } from "node:path";
import { RuleName } from "../enums/rule-name";
import { declarationNames } from "../utils/ast";
import { isIdentifier } from "../utils/node-utils";
import { createRule } from "../utils/rule-utils";

type Options = { casing?: keyof typeof CASINGS };

const CASINGS = {
    camelCase,
    "kebab-case": kebabCase,
    PascalCase: (name: string) => upperFirst(camelCase(name)),
    snake_case: snakeCase,
    UPPER_CASE: (name: string) => snakeCase(name).toUpperCase(),
};

const BINDING_NAME = /^[$_\p{ID_Start}][$\p{ID_Continue}\u200c\u200d]*$/u;

const RESERVED_BINDING_NAMES =
    /^(?:any|arguments|await|bigint|boolean|break|case|catch|class|const|continue|debugger|default|delete|do|else|enum|eval|export|extends|false|finally|for|function|if|implements|import|in|instanceof|interface|let|never|new|null|number|object|package|private|protected|public|return|static|string|super|switch|symbol|this|throw|true|try|type|typeof|undefined|unknown|var|void|while|with|yield)$/u;

const primaryExportMatchesFilename = createRule<
    [Options],
    "defaultMismatch" | "filenameMismatch" | "namedMismatch"
>({
    create(context, parameter) {
        const [{ casing = "camelCase" }] = parameter;

        const filename =
            context.physicalFilename ??
            context.getPhysicalFilename?.() ??
            context.getFilename();

        if (filename === "<input>" || filename === "<text>") {
            return {};
        }

        const [declarationExtension] = /\.d\.[cm]?ts$/u.exec(filename) ?? [];
        const extension = declarationExtension ?? extname(filename);
        const fileBasename = basename(filename);
        const stem = basename(fileBasename, extension);
        const normalizedStem = camelCase(stem);
        const source = context.sourceCode;

        function matchesFilename(exportedName: string) {
            return camelCase(exportedName) === normalizedStem;
        }

        function checkDefault(
            node: TSESTree.Node,
            exportedName: string | undefined,
            declaration?: TSESTree.ExportDefaultDeclaration["declaration"]
        ) {
            if (exportedName != null && matchesFilename(exportedName)) {
                return;
            }

            context.report({
                data: { filename: fileBasename },
                fix(fixer) {
                    if (declaration == null) {
                        return null;
                    }

                    const replacement =
                        declaration.type === AST_NODE_TYPES.ClassDeclaration
                            ? upperFirst(normalizedStem)
                            : normalizedStem;
                    const identifier = unreferencedDefaultIdentifier(
                        source,
                        declaration,
                        replacement
                    );

                    return identifier == null
                        ? null
                        : fixer.replaceText(identifier, replacement);
                },
                messageId: "defaultMismatch",
                node,
            });
        }

        return {
            Program(program) {
                if (stem !== CASINGS[casing](stem)) {
                    context.report({
                        data: { casing, filename: fileBasename },
                        messageId: "filenameMismatch",
                        node: program,
                    });
                }

                if (isEmpty(normalizedStem)) {
                    return;
                }

                let firstNamedExport: TSESTree.Statement | undefined;
                let hasMatchingNamedExport = false;

                for (const node of program.body) {
                    if (node.type === AST_NODE_TYPES.ExportDefaultDeclaration) {
                        checkDefault(
                            node,
                            defaultName(node.declaration),
                            node.declaration
                        );

                        return;
                    }

                    if (node.type === AST_NODE_TYPES.TSExportAssignment) {
                        checkDefault(node, defaultName(node.expression));

                        return;
                    }

                    if (node.type === AST_NODE_TYPES.ExportAllDeclaration) {
                        if (node.exported == null) {
                            continue;
                        }

                        const name = exportName(node.exported);

                        if (name === "default") {
                            return;
                        }

                        firstNamedExport ??= node;
                        hasMatchingNamedExport ||= matchesFilename(name);
                    }

                    if (node.type !== AST_NODE_TYPES.ExportNamedDeclaration) {
                        continue;
                    }

                    const names =
                        node.declaration == null
                            ? []
                            : declarationNames(node.declaration);

                    for (const specifier of node.specifiers) {
                        const name = exportName(specifier.exported);

                        if (name === "default") {
                            const originalName = exportName(specifier.local);

                            if (
                                node.source == null ||
                                originalName !== "default"
                            ) {
                                checkDefault(specifier, originalName);
                            }

                            return;
                        }

                        names.push(name);
                    }

                    if (!isEmpty(names)) {
                        firstNamedExport ??= node;
                        hasMatchingNamedExport ||= names.some(matchesFilename);
                    }
                }

                if (firstNamedExport != null && !hasMatchingNamedExport) {
                    context.report({
                        data: { filename: fileBasename },
                        messageId: "namedMismatch",
                        node: firstNamedExport,
                    });
                }
            },
        };
    },
    defaultOptions: [{}],
    meta: {
        docs: {
            description: "Require the primary export to match the filename.",
        },
        fixable: "code",
        messages: {
            defaultMismatch:
                'The default export must match the filename "{{filename}}".',
            filenameMismatch:
                'The filename "{{filename}}" must use {{casing}}.',
            namedMismatch:
                'At least one named export must match the filename "{{filename}}".',
        },
        schema: [
            {
                additionalProperties: false,
                properties: {
                    casing: { enum: Object.keys(CASINGS), type: "string" },
                },
                type: "object",
            },
        ],
        type: "suggestion",
    },
    name: RuleName.PrimaryExportMatchesFilename,
});

function exportName(node: TSESTree.Identifier | TSESTree.StringLiteral) {
    return isIdentifier(node) ? node.name : node.value;
}

function defaultName(node: TSESTree.Node): string | undefined {
    switch (node.type) {
        case AST_NODE_TYPES.TSAsExpression:
        case AST_NODE_TYPES.TSInstantiationExpression:
        case AST_NODE_TYPES.TSNonNullExpression:
        case AST_NODE_TYPES.TSSatisfiesExpression:
        case AST_NODE_TYPES.TSTypeAssertion:
            return defaultName(node.expression);
        default:
            return first(declarationNames(node));
    }
}

function unreferencedDefaultIdentifier(
    source: SourceCode,
    declaration: TSESTree.ExportDefaultDeclaration["declaration"],
    expected: string
): TSESTree.Identifier | undefined {
    if (
        declaration.type !== AST_NODE_TYPES.FunctionDeclaration &&
        declaration.type !== AST_NODE_TYPES.ClassDeclaration
    ) {
        return undefined;
    }

    const { id } = declaration;

    if (
        id == null ||
        !BINDING_NAME.test(expected) ||
        RESERVED_BINDING_NAMES.test(expected)
    ) {
        return undefined;
    }

    const scopes = source.scopeManager?.scopes;

    if (scopes == null) {
        return undefined;
    }

    // Classes can bind the same identifier in the module and in the class body.
    const bindings = source.getDeclaredVariables(declaration);

    if (
        isEmpty(bindings) ||
        bindings.some(
            (binding) =>
                binding.identifiers.length !== 1 || !isEmpty(binding.references)
        ) ||
        scopes.some(
            (scope) =>
                scope.set.has(expected) ||
                scope.references.some(
                    ({ identifier }) =>
                        identifier.name === expected ||
                        identifier.name === "eval"
                )
        ) ||
        // Espree's scope analysis can omit JSX tag references.
        source.ast.tokens.some(
            (token) =>
                token.type === AST_TOKEN_TYPES.JSXIdentifier &&
                (token.value === id.name || token.value === expected)
        )
    ) {
        return undefined;
    }

    return id;
}

export { primaryExportMatchesFilename };
