import type { TSESTree } from "@typescript-eslint/utils";
import type { RuleFixer, Scope } from "@typescript-eslint/utils/ts-eslint";
import upperFirst from "lodash/upperFirst";
import type { FunctionNode } from "../utils/ast";
import { RuleName } from "../enums/rule-name";
import {
    descendants,
    freshName,
    functionName,
    statementContainer,
} from "../utils/ast";
import {
    isAssignmentPattern,
    isCallExpression,
    isIdentifier,
    isProperty,
    isThisExpression,
    isTSThisType,
    isTSTypeLiteral,
} from "../utils/node-utils";
import { createRule } from "../utils/rule-utils";

type Options = {
    parameterTypeNamePattern?: string;
    returnTypeNamePattern?: string;
};

const noInlineObjectType = createRule<
    [Options],
    "extractNamedType" | "noInlineObjectType"
>({
    create(context, ruleOptions) {
        const [options] = ruleOptions;
        const source = context.sourceCode;
        const usedNames = new Set<string>();
        const bindingScopes = new Map<TSESTree.Node, Scope.Scope>();

        function collectBindings() {
            for (const child of descendants(source.ast, source)) {
                if (isIdentifier(child)) {
                    usedNames.add(child.name);
                }
            }

            for (const scope of source.scopeManager?.scopes ?? []) {
                for (const reference of scope.references) {
                    if (reference.resolved != null) {
                        bindingScopes.set(
                            reference.identifier,
                            reference.resolved.scope
                        );
                    }
                }
            }
        }

        function canExtract(
            type: TSESTree.TSTypeLiteral,
            target: TSESTree.Node
        ) {
            if (target.parent == null || source.scopeManager == null) {
                return false;
            }

            const visibleScopes = new Set<Scope.Scope>();
            const insertionScope =
                source.scopeManager.acquire(target.parent, true) ??
                source.getScope(target.parent);

            for (
                let scope: null | Scope.Scope = insertionScope;
                scope != null;
                scope = scope.upper
            ) {
                visibleScopes.add(scope);
            }

            for (const child of descendants(type, source)) {
                if (isThisExpression(child) || isTSThisType(child)) {
                    return false;
                }

                const scope = bindingScopes.get(child);

                if (scope == null || visibleScopes.has(scope)) {
                    continue;
                }

                // Bindings declared inside the object type move with it.
                const [start, end] = scope.block.range;

                const [typeStart, typeEnd] = type.range;

                if (start < typeStart || end > typeEnd) {
                    return false;
                }
            }

            return true;
        }

        function check(node: FunctionNode) {
            const stableName = signatureName(node);
            const target = statementContainer(node);

            const parameterNames = new Set(
                node.params.flatMap((param) => {
                    const left = isAssignmentPattern(param)
                        ? param.left
                        : param;

                    return isIdentifier(left) ? [left.name] : [];
                })
            );

            const extract = (
                annotation: TSESTree.TSTypeAnnotation | undefined,
                paramName?: string
            ) => {
                if (!isTSTypeLiteral(annotation?.typeAnnotation)) {
                    return;
                }

                const type = annotation.typeAnnotation;

                if (!canExtract(type, target)) {
                    context.report({
                        messageId: "noInlineObjectType",
                        node: type,
                    });

                    return;
                }

                const name = stableName ?? "callback";
                const pattern =
                    paramName == null
                        ? options.returnTypeNamePattern ??
                          "{{upperFirstFunctionName}}Result"
                        : options.parameterTypeNamePattern ??
                          "{{upperFirstFunctionName}}{{upperFirstParamName}}";

                const values: Record<string, string> = {
                    functionName: name,
                    paramName: paramName ?? "",
                    upperFirstFunctionName: upperFirst(name),
                    upperFirstParamName:
                        paramName == null ? "" : upperFirst(paramName),
                };

                const base = pattern.replace(
                    /{{(\w+)}}/g,
                    (match, key: string) => values[key] ?? match
                );

                const typeName = freshName(
                    base,
                    stableName == null ? new Set(usedNames) : usedNames
                );
                const indent =
                    source.lines[target.loc.start.line - 1]?.match(
                        /^\s*/
                    )?.[0] ?? "";

                const fix = (fixer: RuleFixer) => [
                    fixer.insertTextBefore(
                        target,
                        `type ${typeName} = ${source.getText(
                            type
                        )};\n\n${indent}`
                    ),
                    fixer.replaceText(type, typeName),
                ];

                context.report({
                    fix: stableName == null ? undefined : fix,
                    messageId: "noInlineObjectType",
                    node: type,
                    suggest:
                        stableName == null
                            ? [
                                  {
                                      data: { typeName },
                                      fix,
                                      messageId: "extractNamedType",
                                  },
                              ]
                            : undefined,
                });
            };

            for (const param of node.params) {
                const left = isAssignmentPattern(param) ? param.left : param;

                const paramName = isIdentifier(left)
                    ? left.name
                    : freshName("params", parameterNames);

                extract(
                    "typeAnnotation" in left ? left.typeAnnotation : undefined,
                    paramName
                );
            }

            extract(node.returnType);
        }

        return {
            ArrowFunctionExpression: check,
            FunctionDeclaration: check,
            FunctionExpression: check,
            Program: collectBindings,
            TSDeclareFunction: check,
            TSEmptyBodyFunctionExpression: check,
            TSMethodSignature: check,
        };
    },
    defaultOptions: [{}],
    meta: {
        docs: { description: "Name object types used in function signatures." },
        fixable: "code",
        hasSuggestions: true,
        messages: {
            extractNamedType: "Extract to type '{{typeName}}'.",
            noInlineObjectType: "Extract this object type to a named type.",
        },
        schema: [
            {
                additionalProperties: false,
                properties: {
                    parameterTypeNamePattern: {
                        description:
                            "Pattern for the generated type name for inline parameter types. Supports {{functionName}}, {{upperFirstFunctionName}}, {{paramName}}, and {{upperFirstParamName}} placeholders.",
                        type: "string",
                    },
                    returnTypeNamePattern: {
                        description:
                            "Pattern for the generated type name for inline return types. Supports {{functionName}} and {{upperFirstFunctionName}} placeholders.",
                        type: "string",
                    },
                },
                type: "object",
            },
        ],
        type: "suggestion",
    },
    name: RuleName.NoInlineObjectType,
});

function signatureName(node: FunctionNode): string | undefined {
    const name = functionName(node);
    const call = node.parent;

    if (name != null || !isCallExpression(call)) {
        return name;
    }

    const property = call.parent;
    const [argument] = call.arguments;

    if (
        call.arguments.length === 1 &&
        argument === node &&
        isProperty(property) &&
        property.value === call &&
        !property.computed &&
        isIdentifier(property.key)
    ) {
        return property.key.name;
    }

    return undefined;
}

export { noInlineObjectType };
