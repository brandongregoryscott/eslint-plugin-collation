import type { TSESTree } from "@typescript-eslint/utils";
import type { SourceCode } from "@typescript-eslint/utils/ts-eslint";
import { AST_NODE_TYPES, AST_TOKEN_TYPES } from "@typescript-eslint/utils";
import isEmpty from "lodash/isEmpty";
import { descendants } from "./ast";
import {
    isClassDeclaration,
    isDecorator,
    isExportAllDeclaration,
    isExportDefaultDeclaration,
    isExportNamedDeclaration,
    isFunctionDeclaration,
    isIdentifier,
    isImportDeclaration,
    isMethodDefinition,
    isProperty,
    isSpreadElement,
    isStaticBlock,
    isTSAsExpression,
    isTSDeclareFunction,
    isTSInterfaceDeclaration,
    isTSNonNullExpression,
    isTSSatisfiesExpression,
    isTSTypeAssertion,
} from "./node-utils";

type ModuleStatement = TSESTree.Program["body"][number];

type Evaluation = "barrier" | "eager" | "hoisted" | "passive";

function unwrapExpression(node: TSESTree.Node): TSESTree.Node {
    if (
        isTSAsExpression(node) ||
        isTSNonNullExpression(node) ||
        isTSSatisfiesExpression(node) ||
        isTSTypeAssertion(node)
    ) {
        return unwrapExpression(node.expression);
    }

    return node;
}

function reorderStatements(
    original: ModuleStatement[],
    sorted: ModuleStatement[],
    source: SourceCode
): { range: TSESTree.Range; text: string } | undefined {
    if (!movesSafely(original, sorted, source)) {
        return undefined;
    }

    if (
        sorted.some((node, index) => {
            if (sorted[index] === original[index]) {
                return false;
            }

            const following = original[index + 1];

            if (following == null) {
                return canContinueStatement(
                    node,
                    source.getTokenAfter(original[index]),
                    source
                );
            }

            return (
                following === sorted[index + 1] &&
                canContinueStatement(
                    node,
                    source.getFirstToken(following),
                    source
                )
            );
        })
    ) {
        return undefined;
    }

    const ranges = original.map((node) => statementRange(node, source));
    const [[start]] = ranges;
    // eslint-disable-next-line collation/prefer-lodash -- This reorder has at least two statements, so the final range exists.
    const [, end] = ranges[ranges.length - 1];

    if (
        source
            .getAllComments()
            .some(
                ({ range: [commentStart, commentEnd], value }) =>
                    commentStart < end &&
                    commentEnd > start &&
                    /\beslint-(?:disable|enable)\b/.test(value)
            )
    ) {
        return undefined;
    }

    const newline = source.text.includes("\r\n") ? "\r\n" : "\n";
    const chunks = new Map(
        original.map((entry, index) => [
            entry,
            source.text.slice(...ranges[index]),
        ])
    );

    const text = sorted.map((entry, index) => {
        const chunk = chunks.get(entry);
        const after = ranges[index + 1];

        if (after == null) {
            const [, chunkEnd] = statementRange(entry, source);
            const trailing = source
                .getCommentsAfter(entry)
                .find((comment) => comment.range[1] === chunkEnd);
            const suffix = source.text.slice(end);

            return trailing?.type === AST_TOKEN_TYPES.Line &&
                !isEmpty(suffix) &&
                !/^[^\S\r\n\u2028\u2029]*[\r\n\u2028\u2029]/.test(suffix)
                ? chunk + newline
                : chunk;
        }

        const [nextStart] = after;
        const gap = source.text.slice(ranges[index][1], nextStart);

        if (/^[^\S\r\n\u2028\u2029]*[\r\n\u2028\u2029]/.test(gap)) {
            return chunk + gap;
        }

        const detached = gap.trim();

        return (
            chunk + (isEmpty(detached) ? newline : newline + detached + newline)
        );
    });

    return { range: [start, end], text: text.join("") };
}

function isPassiveClass(
    node: TSESTree.ClassDeclaration | TSESTree.ClassExpression,
    source: SourceCode
): boolean {
    return (
        node.superClass == null &&
        !node.body.body.some(
            (member) =>
                isStaticBlock(member) ||
                ("computed" in member && member.computed) ||
                ("static" in member &&
                    member.static &&
                    "value" in member &&
                    member.value != null &&
                    !isMethodDefinition(member))
        ) &&
        !Array.from(descendants(node, source)).some(isDecorator)
    );
}

function isPassiveExpression(
    expression: TSESTree.Node,
    source: SourceCode
): boolean {
    const node = unwrapExpression(expression);

    switch (node.type) {
        case AST_NODE_TYPES.ArrayExpression:
            return node.elements.every(
                (element) =>
                    element == null ||
                    (!isSpreadElement(element) &&
                        isPassiveExpression(element, source))
            );
        case AST_NODE_TYPES.ArrowFunctionExpression:
        case AST_NODE_TYPES.FunctionExpression:
        case AST_NODE_TYPES.Literal:
            return true;
        case AST_NODE_TYPES.ClassExpression:
            return isPassiveClass(node, source);
        case AST_NODE_TYPES.ObjectExpression:
            return node.properties.every(
                (property) =>
                    isProperty(property) &&
                    !property.computed &&
                    isPassiveExpression(property.value, source)
            );
        case AST_NODE_TYPES.TemplateLiteral:
            return isEmpty(node.expressions);
        default:
            return false;
    }
}

function evaluationOf(node: TSESTree.Node, source: SourceCode): Evaluation {
    switch (node.type) {
        case AST_NODE_TYPES.ClassDeclaration:
            if (node.declare) {
                return "hoisted";
            }

            return isPassiveClass(node, source) ? "passive" : "eager";

        case AST_NODE_TYPES.ExportAllDeclaration:

        case AST_NODE_TYPES.FunctionDeclaration:
        case AST_NODE_TYPES.ImportDeclaration:
        case AST_NODE_TYPES.TSDeclareFunction:
        case AST_NODE_TYPES.TSInterfaceDeclaration:
        case AST_NODE_TYPES.TSNamespaceExportDeclaration:
        case AST_NODE_TYPES.TSTypeAliasDeclaration:
            return "hoisted";

        case AST_NODE_TYPES.ExportDefaultDeclaration: {
            const { declaration } = node;

            if (
                isClassDeclaration(declaration) ||
                isFunctionDeclaration(declaration) ||
                isTSDeclareFunction(declaration) ||
                isTSInterfaceDeclaration(declaration)
            ) {
                return evaluationOf(declaration, source);
            }

            return isPassiveExpression(declaration, source)
                ? "passive"
                : "eager";
        }

        case AST_NODE_TYPES.ExportNamedDeclaration:
            return node.declaration == null
                ? "hoisted"
                : evaluationOf(node.declaration, source);
        case AST_NODE_TYPES.ExpressionStatement:
        case AST_NODE_TYPES.TSExportAssignment:
            return "eager";
        case AST_NODE_TYPES.TSEnumDeclaration:
            return node.declare ? "hoisted" : "eager";
        case AST_NODE_TYPES.TSImportEqualsDeclaration:
            return node.importKind === "type" ? "hoisted" : "eager";
        case AST_NODE_TYPES.VariableDeclaration:
            if (node.declare) {
                return "hoisted";
            }

            if (node.kind === "using" || node.kind === "await using") {
                return "barrier";
            }

            return (node.kind === "const" || node.kind === "let") &&
                node.declarations.every(
                    ({ id, init }) =>
                        isIdentifier(id) &&
                        (init == null || isPassiveExpression(init, source))
                )
                ? "passive"
                : "eager";
        default:
            return "barrier";
    }
}

function requestsModule(node: ModuleStatement) {
    return isImportDeclaration(node)
        ? node.importKind !== "type"
        : (isExportAllDeclaration(node) ||
              (isExportNamedDeclaration(node) && node.source != null)) &&
              node.exportKind !== "type";
}

function movesSafely(
    original: ModuleStatement[],
    sorted: ModuleStatement[],
    source: SourceCode
): boolean {
    const evaluations = new Map(
        original.map((node) => [node, evaluationOf(node, source)])
    );
    const moduleRequests = original.filter(requestsModule);
    const eager = original.filter((node) => evaluations.get(node) === "eager");
    const eagerBefore = new Map<ModuleStatement, number>();
    let eagerCount = 0;

    for (const node of original) {
        if (evaluations.get(node) === "passive") {
            eagerBefore.set(node, eagerCount);
        }

        if (evaluations.get(node) === "eager") {
            eagerCount++;
        }
    }

    let requestIndex = 0;

    eagerCount = 0;

    // Keep dependency evaluation order and every eager statement's position
    // relative to other runtime declarations, including lexical initialization.
    for (const node of sorted) {
        const evaluation = evaluations.get(node);

        if (
            evaluation === "barrier" ||
            (requestsModule(node) && node !== moduleRequests[requestIndex++]) ||
            (evaluation === "eager" && node !== eager[eagerCount++]) ||
            (evaluation === "passive" && eagerBefore.get(node) !== eagerCount)
        ) {
            return false;
        }
    }

    return true;
}

function statementRange(
    node: ModuleStatement,
    source: SourceCode
): TSESTree.Range {
    let [start, end] = node.range;
    let startLine = node.loc.start.line;
    const previousToken = source.getTokenBefore(node);

    for (const comment of source.getCommentsBefore(node).reverse()) {
        const [commentStart] = comment.range;

        if (
            source.text.startsWith("#!", commentStart) ||
            /^\s*(?:\/\s*<|!|@(?:file|flow|jsx\w*|license|preserve|ts-(?:check|nocheck))\b|copyright\b)/i.test(
                comment.value
            ) ||
            startLine > comment.loc.end.line + 1 ||
            comment.loc.start.line === previousToken?.loc.end.line
        ) {
            break;
        }

        start = commentStart;
        startLine = comment.loc.start.line;
    }

    for (const comment of source.getCommentsAfter(node)) {
        if (comment.loc.start.line !== node.loc.end.line) {
            break;
        }

        [, end] = comment.range;
    }

    return [start, end];
}

// An unchanged statement may have parsed separately only because its
// original predecessor could not absorb the leading token through ASI.
function canContinueStatement(
    node: ModuleStatement,
    next: null | TSESTree.Token,
    source: SourceCode
): boolean {
    if (
        next == null ||
        (!/^[([+`/.-]/.test(next.value) &&
            next.type !== AST_TOKEN_TYPES.Template &&
            !["as", "satisfies"].includes(next.value))
    ) {
        return false;
    }

    const declaration =
        isExportNamedDeclaration(node) || isExportDefaultDeclaration(node)
            ? node.declaration
            : node;

    return (
        source.getLastToken(node)?.value !== ";" &&
        !isClassDeclaration(declaration) &&
        !isFunctionDeclaration(declaration)
    );
}

export type { ModuleStatement };
export { reorderStatements, unwrapExpression };
