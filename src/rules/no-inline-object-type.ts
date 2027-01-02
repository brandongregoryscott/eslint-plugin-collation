import type { TSESTree } from "@typescript-eslint/utils";
import type { RuleFixer, Scope } from "@typescript-eslint/utils/ts-eslint";
import first from "lodash/first";
import isString from "lodash/isString";
import upperFirst from "lodash/upperFirst";
import type { FunctionNode } from "../utils/ast";
import { RuleName } from "../enums/rule-name";
import {
    declarationNames,
    descendants,
    freshName,
    functionName,
    statementContainer,
} from "../utils/ast";
import {
    isAssignmentPattern,
    isCallExpression,
    isIdentifier,
    isLiteral,
    isPrivateIdentifier,
    isProperty,
    isThisExpression,
    isTSInterfaceBody,
    isTSThisType,
    isTSTypeLiteral,
} from "../utils/node-utils";
import { createRule } from "../utils/rule-utils";

type Options = {
    declarationTypeNamePattern?: string;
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

        function extract(
            annotation: TSESTree.TSTypeAnnotation | undefined,
            target: TSESTree.Node,
            pattern: string,
            values: Record<string, string>,
            fixable: boolean
        ) {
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

            const base = pattern.replace(
                /{{(\w+)}}/g,
                (match, key: string) => values[key] ?? match
            );

            const typeName = freshName(
                base,
                fixable ? usedNames : new Set(usedNames)
            );
            // Indentation is left to the formatter; the inserted type and
            // the target statement may land at column 0 until then.

            const fix = (fixer: RuleFixer) => [
                fixer.insertTextBefore(
                    target,
                    `type ${typeName} = ${source.getText(type)};\n\n`
                ),
                fixer.replaceText(type, typeName),
            ];

            context.report({
                fix: fixable ? fix : undefined,
                messageId: "noInlineObjectType",
                node: type,
                suggest: fixable
                    ? undefined
                    : [
                          {
                              data: { typeName },
                              fix,
                              messageId: "extractNamedType",
                          },
                      ],
            });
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

            const functionValues = {
                functionName: stableName ?? "callback",
                upperFirstFunctionName: upperFirst(stableName ?? "callback"),
            };

            for (const param of node.params) {
                const left = isAssignmentPattern(param) ? param.left : param;

                const paramName = isIdentifier(left)
                    ? left.name
                    : freshName("params", parameterNames);

                extract(
                    "typeAnnotation" in left ? left.typeAnnotation : undefined,
                    target,
                    options.parameterTypeNamePattern ??
                        "{{upperFirstFunctionName}}{{upperFirstParamName}}",
                    {
                        ...functionValues,
                        paramName,
                        upperFirstParamName: upperFirst(paramName),
                    },
                    stableName != null
                );
            }

            extract(
                node.returnType,
                target,
                options.returnTypeNamePattern ??
                    "{{upperFirstFunctionName}}Result",
                { ...functionValues, paramName: "", upperFirstParamName: "" },
                stableName != null
            );
        }

        // Declarations are always fixable when canExtract passes: the
        // insertion point is the enclosing statement, so the extracted type
        // stays in scope for the declaration.
        function checkDeclaration(
            annotation: TSESTree.TSTypeAnnotation | undefined,
            target: TSESTree.Node,
            name: string
        ) {
            extract(
                annotation,
                target,
                options.declarationTypeNamePattern ??
                    "{{upperFirstDeclarationName}}",
                {
                    declarationName: name,
                    upperFirstDeclarationName: upperFirst(name),
                },
                true
            );
        }

        function checkVariableDeclarator(node: TSESTree.VariableDeclarator) {
            if (!("typeAnnotation" in node.id)) {
                return;
            }

            checkDeclaration(
                node.id.typeAnnotation,
                statementContainer(node),
                first(declarationNames(node.id)) ?? "variable"
            );
        }

        function memberName(
            key:
                | TSESTree.PropertyDefinition["key"]
                | TSESTree.TSPropertySignature["key"]
        ): string | undefined {
            if (isIdentifier(key) || isPrivateIdentifier(key)) {
                return key.name;
            }

            // Only identifier-shaped keys can name a type; numeric, hyphenated,
            // and other non-identifier keys are skipped rather than reported.
            if (
                isLiteral(key) &&
                isString(key.value) &&
                /^[A-Za-z_$][\w$]*$/u.test(key.value)
            ) {
                return key.value;
            }

            return undefined;
        }

        function checkPropertyDefinition(
            node:
                | TSESTree.PropertyDefinition
                | TSESTree.TSAbstractPropertyDefinition
        ) {
            if (node.computed) {
                return;
            }

            const name = memberName(node.key);

            if (name == null) {
                return;
            }

            checkDeclaration(
                node.typeAnnotation,
                statementContainer(node),
                name
            );
        }

        function checkPropertySignature(node: TSESTree.TSPropertySignature) {
            if (node.computed || !isTSInterfaceBody(node.parent)) {
                return;
            }

            const name = memberName(node.key);

            if (name == null) {
                return;
            }

            checkDeclaration(
                node.typeAnnotation,
                statementContainer(node),
                name
            );
        }

        return {
            ArrowFunctionExpression: check,
            FunctionDeclaration: check,
            FunctionExpression: check,
            Program: collectBindings,
            PropertyDefinition: checkPropertyDefinition,
            TSAbstractPropertyDefinition: checkPropertyDefinition,
            TSDeclareFunction: check,
            TSEmptyBodyFunctionExpression: check,
            TSMethodSignature: check,
            TSPropertySignature: checkPropertySignature,
            VariableDeclarator: checkVariableDeclarator,
        };
    },
    defaultOptions: [{}],
    meta: {
        docs: {
            description:
                "Name inline object types used in function signatures, variable declarations, class fields, and interface properties.",
        },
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
                    declarationTypeNamePattern: {
                        description:
                            "Pattern for the generated type name for inline object types on variable declarations, class fields, and interface properties. Supports {{declarationName}} and {{upperFirstDeclarationName}} placeholders.",
                        type: "string",
                    },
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
