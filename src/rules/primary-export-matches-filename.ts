import type { TSESTree } from "@typescript-eslint/utils";
import type { SourceCode } from "@typescript-eslint/utils/ts-eslint";
import { AST_NODE_TYPES, AST_TOKEN_TYPES } from "@typescript-eslint/utils";
import { first, isEmpty } from "lodash";
import camelCase from "lodash/camelCase";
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
    PascalCase: (name: string) => upperFirst(camelCase(name)),
    snake_case: snakeCase,
    UPPER_CASE: (name: string) => snakeCase(name).toUpperCase(),
};

const BINDING_NAME = /^[$_\p{ID_Start}][$\p{ID_Continue}\u200c\u200d]*$/u;

const RESERVED_BINDING_NAMES =
    /^(?:any|arguments|await|bigint|boolean|break|case|catch|class|const|continue|debugger|default|delete|do|else|enum|eval|export|extends|false|finally|for|function|if|implements|import|in|instanceof|interface|let|never|new|null|number|object|package|private|protected|public|return|static|string|super|switch|symbol|this|throw|true|try|type|typeof|undefined|unknown|var|void|while|with|yield)$/u;

const primaryExportMatchesFilename = createRule<
    [Options],
    "defaultMismatch" | "namedMismatch"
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
        const expected = CASINGS[casing](basename(filename, extension));

        if (!BINDING_NAME.test(expected)) {
            return {};
        }

        const source = context.sourceCode;

        function checkDefault(
            node: TSESTree.Node,
            name: string | undefined,
            declaration?: TSESTree.ExportDefaultDeclaration["declaration"]
        ) {
            if (name === expected) {
                return;
            }

            context.report({
                data: { expected },
                fix(fixer) {
                    const identifier =
                        declaration == null
                            ? undefined
                            : unreferencedDefaultIdentifier(
                                  source,
                                  declaration,
                                  expected
                              );

                    return identifier == null
                        ? null
                        : fixer.replaceText(identifier, expected);
                },
                messageId: "defaultMismatch",
                node,
            });
        }

        return {
            Program(program) {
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
                        hasMatchingNamedExport ||= name === expected;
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
                        hasMatchingNamedExport ||= names.includes(expected);
                    }
                }

                if (firstNamedExport != null && !hasMatchingNamedExport) {
                    context.report({
                        data: { expected },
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
                'The default export should be named "{{expected}}" to match the filename.',
            namedMismatch:
                'At least one named export should be named "{{expected}}" to match the filename.',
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

    if (id == null || RESERVED_BINDING_NAMES.test(expected)) {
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
