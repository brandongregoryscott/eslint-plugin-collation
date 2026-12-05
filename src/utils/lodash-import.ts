import type { TSESTree } from "@typescript-eslint/utils";
import type {
    RuleFix,
    RuleFixer,
    SourceCode,
} from "@typescript-eslint/utils/ts-eslint";
import { AST_TOKEN_TYPES } from "@typescript-eslint/utils";
import isString from "lodash/isString";
import last from "lodash/last";
import { freshName } from "./ast";
import {
    isExpressionStatement,
    isIdentifier,
    isImportDeclaration,
    isImportDefaultSpecifier,
    isImportNamespaceSpecifier,
    isImportSpecifier,
} from "./node-utils";

type LodashReference = {
    expression: string;
    fix?: (fixer: RuleFixer) => RuleFix;
};

/** Resolve imports at the use site, including aliases and shadowed bindings. */
function lodashImports(source: SourceCode, module: string) {
    const imports = source.ast.body.filter(
        (node): node is TSESTree.ImportDeclaration => isImportDeclaration(node)
    );
    const names = new Set(
        source
            .getTokens(source.ast)
            .filter((token) => token.type === AST_TOKEN_TYPES.Identifier)
            .map((token) => token.value)
    );
    const generated = new Map<string, LodashReference>();

    function visible(local: TSESTree.Identifier, node: TSESTree.Node): boolean {
        let scope: null | ReturnType<SourceCode["getScope"]> =
            source.getScope(node);

        while (scope != null) {
            const variable = scope.set.get(local.name);

            if (variable != null) {
                return variable.identifiers.includes(local);
            }

            scope = scope.upper;
        }

        return false;
    }

    function reference(method: string, node: TSESTree.Node): LodashReference {
        for (const declaration of imports) {
            if (declaration.importKind === "type") {
                continue;
            }

            const path = declaration.source.value;

            for (const specifier of declaration.specifiers) {
                if (!visible(specifier.local, node)) {
                    continue;
                }

                if (path === module) {
                    if (!isImportSpecifier(specifier)) {
                        return {
                            expression: `${specifier.local.name}.${method}`,
                        };
                    }

                    const name = isIdentifier(specifier.imported)
                        ? specifier.imported.name
                        : specifier.imported.value;

                    if (specifier.importKind !== "type" && name === method) {
                        return { expression: specifier.local.name };
                    }
                }

                if (
                    (path === `${module}/${method}` ||
                        path === `${module}/${method}.js`) &&
                    isImportDefaultSpecifier(specifier)
                ) {
                    return { expression: specifier.local.name };
                }
            }
        }

        const existing = generated.get(method);

        if (existing != null) {
            return existing;
        }

        const local = freshName(method, names);
        const specifier = local === method ? method : `${method} as ${local}`;
        const result: LodashReference = {
            expression: local,
            fix(fixer) {
                const declaration = imports.find(
                    (entry) =>
                        entry.source.value === module &&
                        entry.importKind !== "type" &&
                        entry.specifiers.some((item) =>
                            isImportSpecifier(item)
                        ) &&
                        !entry.specifiers.some((item) =>
                            isImportNamespaceSpecifier(item)
                        )
                );

                if (declaration != null) {
                    const { specifiers } = declaration;
                    // eslint-disable-next-line collation/prefer-lodash -- The matched declaration has a named specifier, so the last specifier exists.
                    const lastSpecifier = specifiers[specifiers.length - 1];

                    return fixer.insertTextAfter(
                        lastSpecifier,
                        `, ${specifier}`
                    );
                }

                const statement = `import { ${specifier} } from ${JSON.stringify(
                    module
                )};`;
                const lastImport = last(imports);

                if (lastImport != null) {
                    return fixer.insertTextAfter(lastImport, `\n${statement}`);
                }

                const directives = source.ast.body.filter(
                    (entry) =>
                        isExpressionStatement(entry) &&
                        isString(entry.directive)
                );
                const directive = last(directives);

                if (directive != null) {
                    return fixer.insertTextAfter(directive, `\n${statement}`);
                }

                const start = source.text.startsWith("#!")
                    ? source.text.indexOf("\n") + 1
                    : 0;

                return fixer.insertTextBeforeRange(
                    [start, start],
                    `${statement}\n`
                );
            },
        };

        generated.set(method, result);

        return result;
    }

    return reference;
}

export { lodashImports };
