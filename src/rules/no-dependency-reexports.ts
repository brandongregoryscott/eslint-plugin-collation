import type { TSESTree } from "@typescript-eslint/utils";
import type { Scope } from "@typescript-eslint/utils/ts-eslint";
import { ASTUtils, AST_NODE_TYPES } from "@typescript-eslint/utils";
import isString from "lodash/isString";
import { RuleName } from "../enums/rule-name";
import { createRule } from "../utils/rule-utils";

// Matches ".", "..", and paths like "./card", "../types", and "@/components".
const LOCAL_MODULE_SPECIFIER_PATTERN = /^(?:\.{1,2}(?:\/|$)|@\/)/u;

const noDependencyReexports = createRule({
    create(context) {
        const { sourceCode } = context;

        function forwardsDependency(
            node: TSESTree.Node,
            seen = new Set<Scope.Variable>()
        ): boolean {
            switch (node.type) {
                case AST_NODE_TYPES.Identifier: {
                    const binding = ASTUtils.findVariable(
                        sourceCode.getScope(node),
                        node.name
                    );

                    if (binding == null || seen.has(binding)) {
                        return false;
                    }

                    seen.add(binding);

                    return binding.defs.some(({ node: definition }) =>
                        forwardsDependency(definition, seen)
                    );
                }

                case AST_NODE_TYPES.ImportDefaultSpecifier:
                case AST_NODE_TYPES.ImportNamespaceSpecifier:
                case AST_NODE_TYPES.ImportSpecifier:
                    return isDependency(node.parent.source?.value);
                case AST_NODE_TYPES.MemberExpression:
                    return forwardsDependency(node.object, seen);
                case AST_NODE_TYPES.TSExternalModuleReference:
                    return isDependency(node.expression.value);
                case AST_NODE_TYPES.TSImportEqualsDeclaration:
                    return forwardsDependency(node.moduleReference, seen);

                case AST_NODE_TYPES.TSImportType: {
                    // Older TypeScript parsers wrap the source in a literal type.
                    const importType: Partial<TSESTree.TSImportType> = node;
                    const source =
                        importType.source ??
                        (importType.argument?.type ===
                        AST_NODE_TYPES.TSLiteralType
                            ? importType.argument.literal
                            : undefined);

                    return (
                        source?.type === AST_NODE_TYPES.Literal &&
                        isDependency(source.value)
                    );
                }

                case AST_NODE_TYPES.TSQualifiedName:
                    return forwardsDependency(node.left, seen);
                case AST_NODE_TYPES.TSTypeAliasDeclaration:
                    return forwardsDependency(node.typeAnnotation, seen);
                case AST_NODE_TYPES.TSTypeReference:
                    return forwardsDependency(node.typeName, seen);
                default:
                    return false;
            }
        }

        function checkBinding(node: null | TSESTree.Node): void {
            if (node != null && forwardsDependency(node)) {
                context.report({ messageId: "dependency", node });
            }
        }

        function checkSource(node: TSESTree.StringLiteral): void {
            if (isDependency(node.value)) {
                context.report({ messageId: "dependency", node });
            }
        }

        return {
            ExportAllDeclaration(node) {
                checkSource(node.source);
            },
            ExportDefaultDeclaration(node) {
                checkBinding(node.declaration);
            },
            ExportNamedDeclaration(node) {
                if (node.source != null) {
                    checkSource(node.source);

                    return;
                }

                checkBinding(node.declaration);

                for (const { local } of node.specifiers) {
                    checkBinding(local);
                }
            },
            TSExportAssignment(node) {
                checkBinding(node.expression);
            },
        };
    },
    defaultOptions: [],
    meta: {
        docs: { description: "Disallow re-exports from dependencies." },
        messages: {
            dependency:
                "Import from the dependency directly instead of re-exporting it.",
        },
        schema: [],
        type: "problem",
    },
    name: RuleName.NoDependencyReexports,
});

function isDependency(value: unknown): boolean {
    return isString(value) && !LOCAL_MODULE_SPECIFIER_PATTERN.test(value);
}

export { noDependencyReexports };
