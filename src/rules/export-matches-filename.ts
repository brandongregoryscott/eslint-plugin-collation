import type { TSESTree } from "@typescript-eslint/utils";
import type { SourceCode } from "@typescript-eslint/utils/ts-eslint";
import { first, isEmpty } from "lodash";
import camelCase from "lodash/camelCase";
import upperFirst from "lodash/upperFirst";
import { minimatch } from "minimatch";
import type { FilenameCasingOptions } from "../utils/filename";
import { RuleName } from "../enums/rule-name";
import { declarationNames } from "../utils/ast";
import { Filename } from "../utils/filename";
import {
    isClassDeclaration,
    isExportAllDeclaration,
    isExportDefaultDeclaration,
    isExportNamedDeclaration,
    isFunctionDeclaration,
    isIdentifier,
    isJSXIdentifierToken,
    isTSExportAssignment,
    isTSExpressionWrapper,
    isTSInstantiationExpression,
    isTSNamespaceExportDeclaration,
    isTSTypeAssertion,
} from "../utils/node-utils";
import { createRule } from "../utils/rule-utils";

const BINDING_NAME = /^[$_\p{ID_Start}][$\p{ID_Continue}\u200c\u200d]*$/u;

const RESERVED_BINDING_NAMES =
    /^(?:any|arguments|await|bigint|boolean|break|case|catch|class|const|continue|debugger|default|delete|do|else|enum|eval|export|extends|false|finally|for|function|if|implements|import|in|instanceof|interface|let|never|new|null|number|object|package|private|protected|public|return|static|string|super|switch|symbol|this|throw|true|try|type|typeof|undefined|unknown|var|void|while|with|yield)$/u;

const exportMatchesFilename = createRule<
    [FilenameCasingOptions],
    "defaultMismatch" | "filenameMismatch" | "namedMismatch"
>({
    create(context, parameter) {
        const [{ casing = "camelCase", ignore = [] }] = parameter;

        const file = Filename.parts(context);

        if (
            file == null ||
            ignore.some((pattern) => minimatch(file.name, pattern))
        ) {
            return {};
        }

        const { name: fileBasename, stem } = file;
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

                    const replacement = isClassDeclaration(declaration)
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
                if (
                    stem !== Filename.CASINGS[casing](stem) &&
                    program.body.some(hasExports)
                ) {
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
                    if (isExportDefaultDeclaration(node)) {
                        checkDefault(
                            node,
                            defaultName(node.declaration),
                            node.declaration
                        );

                        return;
                    }

                    if (isTSExportAssignment(node)) {
                        checkDefault(node, defaultName(node.expression));

                        return;
                    }

                    if (isExportAllDeclaration(node)) {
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

                    if (!isExportNamedDeclaration(node)) {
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
        schema: [Filename.CASING_SCHEMA],
        type: "suggestion",
    },
    name: RuleName.ExportMatchesFilename,
});

function hasExports(node: TSESTree.Statement): boolean {
    return (
        isExportAllDeclaration(node) ||
        isExportDefaultDeclaration(node) ||
        isTSExportAssignment(node) ||
        isTSNamespaceExportDeclaration(node) ||
        (isExportNamedDeclaration(node) &&
            (node.declaration != null || !isEmpty(node.specifiers)))
    );
}

function exportName(node: TSESTree.Identifier | TSESTree.StringLiteral) {
    return isIdentifier(node) ? node.name : node.value;
}

function defaultName(node: TSESTree.Node): string | undefined {
    if (
        isTSExpressionWrapper(node) ||
        isTSInstantiationExpression(node) ||
        isTSTypeAssertion(node)
    ) {
        return defaultName(node.expression);
    }

    return first(declarationNames(node));
}

function unreferencedDefaultIdentifier(
    source: SourceCode,
    declaration: TSESTree.ExportDefaultDeclaration["declaration"],
    expected: string
): TSESTree.Identifier | undefined {
    if (
        !isFunctionDeclaration(declaration) &&
        !isClassDeclaration(declaration)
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
                isJSXIdentifierToken(token) &&
                (token.value === id.name || token.value === expected)
        )
    ) {
        return undefined;
    }

    return id;
}

export { exportMatchesFilename };
