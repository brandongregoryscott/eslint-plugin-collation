import type { TSESTree } from "@typescript-eslint/utils";
import type { SourceCode } from "@typescript-eslint/utils/ts-eslint";
import type { ModuleStatement } from "../utils/module-order-fixer";
import { RuleName } from "../enums/rule-name";
import {
    reorderStatements,
    unwrapExpression,
} from "../utils/module-order-fixer";
import { ReactComponentDetector } from "../utils/react-component-detector";
import { createRule } from "../utils/rule-utils";

type Callable =
    | TSESTree.ArrowFunctionExpression
    | TSESTree.FunctionDeclaration
    | TSESTree.FunctionExpression
    | TSESTree.TSDeclareFunction;

type Signature = Pick<Callable, "params">;

type Class = TSESTree.ClassDeclaration | TSESTree.ClassExpression;

type CallableContract = {
    component: boolean;
    contract: TSESTree.Identifier[];
};

type PrimaryCandidate = {
    contract: TSESTree.Identifier[];
    name: string | undefined;
    node: ModuleStatement;
    strong: boolean;
};

enum Section {
    Imports,
    PrimaryTypes,
    Types,
    Constants,
    Primary,
    Utilities,
    Exports,
}

const SECTION_NAMES = [
    "imports",
    "primary types",
    "types and interfaces",
    "module-level constants and variables",
    "primary declarations",
    "utilities",
    "exports",
];

function localDeclaration(node: ModuleStatement): TSESTree.Node {
    if (
        (node.type === "ExportNamedDeclaration" ||
            node.type === "ExportDefaultDeclaration") &&
        node.declaration != null
    ) {
        return node.declaration;
    }

    return node;
}

function typeName(type: null | TSESTree.Node | undefined) {
    return type?.type === "TSTypeReference" &&
        type.typeName.type === "Identifier"
        ? [type.typeName]
        : [];
}

function callableContract(node: Signature, component: boolean) {
    const parameters = component ? node.params.slice(0, 1) : node.params;

    return parameters.flatMap((param) => {
        const parameter =
            param.type === "TSParameterProperty" ? param.parameter : param;
        const binding =
            parameter.type === "AssignmentPattern" ? parameter.left : parameter;

        return typeName(
            "typeAnnotation" in binding
                ? binding.typeAnnotation?.typeAnnotation
                : undefined
        );
    });
}

function classContract(node: Class, detector: ReactComponentDetector) {
    const interfaces = (node.implements ?? []).flatMap(({ expression }) =>
        expression.type === "Identifier" ? [expression] : []
    );

    if (
        node.superClass != null &&
        detector.isComponentSuperclass(node.superClass)
    ) {
        interfaces.push(...typeName(node.superTypeArguments?.params[0]));
    }

    const constructor = node.body.body.find(
        (member): member is TSESTree.MethodDefinition =>
            member.type === "MethodDefinition" && member.kind === "constructor"
    );

    return [
        ...interfaces,
        ...(constructor == null
            ? []
            : callableContract(constructor.value, false)),
    ];
}

function callableExpression(
    expression: TSESTree.Node,
    detector: ReactComponentDetector
): CallableContract | undefined {
    const node = unwrapExpression(expression);

    if (
        node.type === "ArrowFunctionExpression" ||
        node.type === "FunctionExpression"
    ) {
        const component = detector.isComponent(node);
        const assertedType =
            "typeAnnotation" in expression
                ? expression.typeAnnotation
                : undefined;
        const contract = callableContract(node, component);

        if (detector.isComponentType(assertedType)) {
            contract.push(...typeName(assertedType.typeArguments?.params[0]));
        } else {
            contract.push(...typeName(assertedType));
        }

        return { component, contract };
    }

    if (node.type === "CallExpression" && detector.isComponentWrapper(node)) {
        const [argument] = node.arguments;
        const inner =
            argument == null || argument.type === "SpreadElement"
                ? undefined
                : callableExpression(argument, detector);
        const generics = node.typeArguments?.params ?? [];
        const props = typeName(generics[generics.length - 1]);

        return {
            component: true,
            contract: [...props, ...(inner?.contract ?? [])],
        };
    }

    return undefined;
}

function candidates(
    node: ModuleStatement,
    detector: ReactComponentDetector
): PrimaryCandidate[] {
    const declaration = localDeclaration(node);

    if (declaration.type === "ClassDeclaration") {
        return [
            {
                contract: classContract(declaration, detector),
                name: declaration.id?.name,
                node,
                strong: true,
            },
        ];
    }

    if (
        declaration.type === "FunctionDeclaration" ||
        declaration.type === "TSDeclareFunction"
    ) {
        const component = detector.isComponent(declaration);

        return [
            {
                contract: callableContract(declaration, component),
                name: declaration.id?.name,
                node,
                strong: component,
            },
        ];
    }

    if (declaration.type === "VariableDeclaration") {
        if (
            declaration.kind === "using" ||
            declaration.kind === "await using"
        ) {
            return [];
        }

        const declarators: TSESTree.VariableDeclarator[] =
            declaration.declarations;

        return declarators.flatMap<PrimaryCandidate>(({ id, init }) => {
            if (id.type !== "Identifier" || init == null) {
                return [];
            }

            const initializer = unwrapExpression(init);

            if (initializer.type === "ClassExpression") {
                return [
                    {
                        contract: classContract(initializer, detector),
                        name: id.name,
                        node,
                        strong: true,
                    },
                ];
            }

            const callable = callableExpression(init, detector);
            const annotation = id.typeAnnotation?.typeAnnotation;

            if (callable == null) {
                return [];
            }

            if (detector.isComponentType(annotation)) {
                callable.component = true;
                callable.contract.push(
                    ...typeName(annotation.typeArguments?.params[0])
                );
            } else {
                callable.contract.push(...typeName(annotation));
            }

            return [
                {
                    ...callable,
                    name: id.name,
                    node,
                    strong: callable.component,
                },
            ];
        });
    }

    if (node.type === "ExportDefaultDeclaration") {
        const callable = callableExpression(node.declaration, detector);

        if (callable != null) {
            return [{ ...callable, name: undefined, node, strong: true }];
        }
    }

    return [];
}

function exportedFunctions(body: ModuleStatement[]) {
    const defaults = new Set<string>();
    const named = new Set<string>();

    for (const node of body) {
        if (
            node.type === "ExportDefaultDeclaration" &&
            node.declaration.type === "Identifier"
        ) {
            defaults.add(node.declaration.name);
        }

        if (
            node.type === "TSExportAssignment" &&
            node.expression.type === "Identifier"
        ) {
            defaults.add(node.expression.name);
        }

        if (
            node.type !== "ExportNamedDeclaration" ||
            node.exportKind === "type" ||
            node.source != null
        ) {
            continue;
        }

        for (const specifier of node.specifiers) {
            if (specifier.exportKind === "type") {
                continue;
            }

            const { exported, local } = specifier;
            const name =
                exported.type === "Identifier" ? exported.name : exported.value;

            (name === "default" ? defaults : named).add(local.name);
        }
    }

    return { defaults, named };
}

function choosePrimary(
    body: ModuleStatement[],
    filename: string,
    detector: ReactComponentDetector
) {
    const { defaults, named } = exportedFunctions(body);
    const all = body.flatMap((node) => candidates(node, detector));
    const defaultEntries = all.filter(
        ({ name, node }) =>
            node.type === "ExportDefaultDeclaration" ||
            (name != null && defaults.has(name))
    );

    if (defaultEntries.length > 0) {
        return defaultEntries;
    }

    const exported = all.filter(
        ({ name, node }) =>
            node.type === "ExportNamedDeclaration" ||
            (name != null && named.has(name))
    );
    const eligible = exported.length > 0 ? exported : all;
    const structural = eligible.filter(({ strong }) => strong);

    const stem = filename
        .split(/[/\\]/)
        .pop()
        ?.replace(/(?:\.d)?\.[^.]+$/, "");

    const normalize = (name: string) =>
        name.replace(/[^a-z\d]/gi, "").toLowerCase();

    const matching = eligible.filter(
        ({ name }) =>
            name != null && stem != null && normalize(name) === normalize(stem)
    );

    if (matching.length > 0) {
        return matching;
    }

    return structural.length > 0 ? structural : exported;
}

function isUtilityVariable(node: TSESTree.VariableDeclaration) {
    return node.declarations.every(({ init }) => {
        if (init == null) {
            return false;
        }

        const expression = unwrapExpression(init);

        return (
            expression.type === "ArrowFunctionExpression" ||
            expression.type === "FunctionExpression" ||
            expression.type === "ClassExpression"
        );
    });
}

function sectionOf(
    node: ModuleStatement,
    primary: ReturnType<typeof primaryNodes>
): Section | undefined {
    const declaration = localDeclaration(node);

    if (primary.declarations.has(node)) {
        return Section.Primary;
    }

    switch (declaration.type) {
        case "ClassDeclaration":
        case "FunctionDeclaration":
        case "TSDeclareFunction":
            return Section.Utilities;
        case "ImportDeclaration":
        case "TSImportEqualsDeclaration":
            return Section.Imports;
        case "TSEnumDeclaration":
            return Section.Constants;
        case "TSInterfaceDeclaration":
        case "TSTypeAliasDeclaration":
            return primary.types.has(declaration)
                ? Section.PrimaryTypes
                : Section.Types;
        case "VariableDeclaration":
            if (
                declaration.kind === "using" ||
                declaration.kind === "await using"
            ) {
                return undefined;
            }

            return isUtilityVariable(declaration)
                ? Section.Utilities
                : Section.Constants;
        default:
            return node.type === "ExportAllDeclaration" ||
                node.type === "ExportDefaultDeclaration" ||
                node.type === "TSExportAssignment" ||
                node.type === "TSNamespaceExportDeclaration" ||
                (node.type === "ExportNamedDeclaration" &&
                    node.declaration == null)
                ? Section.Exports
                : undefined;
    }
}

function primaryNodes(
    body: ModuleStatement[],
    filename: string,
    source: SourceCode
) {
    const detector = new ReactComponentDetector(source);
    const declarations = new Set<ModuleStatement>();
    const types = new Set<TSESTree.Node>();
    const functionNames = new Set<string>();
    const references = new Set<TSESTree.Identifier>();

    for (const { contract, name, node } of choosePrimary(
        body,
        filename,
        detector
    )) {
        declarations.add(node);

        contract.forEach((reference) => references.add(reference));

        if (
            name != null &&
            localDeclaration(node).type === "FunctionDeclaration"
        ) {
            functionNames.add(name);
        }
    }

    for (const node of body) {
        const declaration = localDeclaration(node);

        if (
            declaration.type === "TSDeclareFunction" &&
            declaration.id != null &&
            functionNames.has(declaration.id.name)
        ) {
            declarations.add(node);

            callableContract(declaration, false).forEach((reference) =>
                references.add(reference)
            );
        }
    }

    if (references.size > 0) {
        for (const scope of source.scopeManager?.scopes ?? []) {
            for (const { identifier, resolved } of scope.references) {
                if (
                    identifier.type !== "Identifier" ||
                    !references.has(identifier)
                ) {
                    continue;
                }

                for (const { node } of resolved?.defs ?? []) {
                    if (
                        node.type === "TSInterfaceDeclaration" ||
                        node.type === "TSTypeAliasDeclaration"
                    ) {
                        types.add(node);
                    }
                }
            }
        }
    }

    return { declarations, types };
}

const sortModule = createRule({
    create(context) {
        const source = context.sourceCode;

        return {
            Program(program) {
                if (program.sourceType !== "module") {
                    return;
                }

                const body = program.body.filter(
                    (node) =>
                        !(
                            node.type === "ExpressionStatement" &&
                            "directive" in node &&
                            node.directive != null
                        )
                );
                const primary = primaryNodes(
                    body,
                    context.filename ?? context.getFilename(),
                    source
                );
                const entries = body.map((node, index) => ({
                    index,
                    node,
                    section: sectionOf(node, primary),
                }));
                const sorted = entries
                    .filter(({ section }) => section != null)
                    .sort(
                        (left, right) =>
                            (left.section ?? 0) - (right.section ?? 0)
                    );
                let cursor = 0;
                const desired = entries.map((entry) =>
                    entry.section == null ? entry : sorted[cursor++]
                );

                // Each permutation range can be fixed independently. An
                // unsafe move elsewhere in the file need not suppress it.
                for (let start = 0; start < entries.length; start++) {
                    if (desired[start] === entries[start]) {
                        continue;
                    }

                    let end = desired[start].index;

                    for (let index = start + 1; index <= end; index++) {
                        end = Math.max(end, desired[index].index);
                    }

                    const replacement = reorderStatements(
                        entries.slice(start, end + 1).map(({ node }) => node),
                        desired.slice(start, end + 1).map(({ node }) => node),
                        source
                    );

                    context.report({
                        data: {
                            actual: SECTION_NAMES[entries[start].section ?? 0],
                            expected:
                                SECTION_NAMES[desired[start].section ?? 0],
                        },
                        fix:
                            replacement == null
                                ? undefined
                                : (fixer) =>
                                      fixer.replaceTextRange(
                                          replacement.range,
                                          replacement.text
                                      ),
                        messageId: "moduleOrder",
                        node: entries[start].node,
                    });

                    start = end;
                }
            },
        };
    },
    defaultOptions: [],
    meta: {
        docs: {
            description: "Enforce a consistent order for module declarations.",
        },
        fixable: "code",
        messages: {
            moduleOrder: "Expected {{expected}} before {{actual}}.",
        },
        schema: [],
        type: "suggestion",
    },
    name: RuleName.SortModule,
});

export { sortModule };
