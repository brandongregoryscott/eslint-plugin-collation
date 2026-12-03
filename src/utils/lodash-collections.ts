import type { TSESTree } from "@typescript-eslint/utils";
import type {
    RuleContext,
    RuleFixer,
} from "@typescript-eslint/utils/ts-eslint";
import type ts from "typescript";
import { ESLintUtils } from "@typescript-eslint/utils";
import first from "lodash/first";
import isEmpty from "lodash/isEmpty";
import isNumber from "lodash/isNumber";
import last from "lodash/last";
import { descendants } from "./ast";
import { lodashImports } from "./lodash-import";
import {
    isArrayExpression,
    isArrowFunctionExpression,
    isAssignmentExpression,
    isAssignmentPattern,
    isBinaryExpression,
    isBlockStatement,
    isCallExpression,
    isExportNamedDeclaration,
    isExpressionStatement,
    isFunctionExpression,
    isIdentifier,
    isLiteral,
    isLogicalExpression,
    isMemberExpression,
    isObjectExpression,
    isPrivateIdentifier,
    isProperty,
    isReturnStatement,
    isSequenceExpression,
    isSpreadElement,
    isTSAsExpression,
    isTSNonNullExpression,
    isTSSatisfiesExpression,
    isTSTypeAssertion,
    isUnaryExpression,
    isVariableDeclaration,
} from "./node-utils";

type CollectionMethod = "chunk" | "groupBy" | "sum" | "sumBy";

type Reducer = {
    accumulator: TSESTree.Identifier;
    callback: TSESTree.ArrowFunctionExpression;
    collection: TSESTree.Expression;
    initial: TSESTree.Expression;
    item: TSESTree.Identifier;
};

const INHERITED_KEYS = new Set(Object.getOwnPropertyNames(Object.prototype));

/** Collection rewrites require proofs about seeds, density, keys and ownership. */
function collectionChecks(
    context: RuleContext<
        "preferLodash" | "reviewReplacement",
        readonly unknown[]
    >,
    methods: ReadonlySet<string>,
    module: string
) {
    const source = context.sourceCode;
    const services = ESLintUtils.getParserServices(context);
    const checker = services.program.getTypeChecker();
    const reference = lodashImports(source, module);
    const reviews: Record<CollectionMethod, string> = {
        chunk: " Review the step size, index use and collection mutation before replacing this loop.",
        groupBy:
            " Review grouping keys, sparse arrays and Map/object result semantics.",
        sum: " Review numeric values, the initial accumulator and signed-zero behavior.",
        sumBy: " Review sparse arrays, the iteratee and signed-zero behavior.",
    };

    function variable(identifier: TSESTree.Identifier) {
        let scope: null | ReturnType<typeof source.getScope> =
            source.getScope(identifier);

        while (scope != null) {
            const found = scope.set.get(identifier.name);

            if (found != null) {
                return found;
            }

            scope = scope.upper;
        }

        return undefined;
    }

    function same(left: TSESTree.Node, right: TSESTree.Identifier): boolean {
        return (
            isIdentifier(left) &&
            left.name === right.name &&
            variable(left) != null &&
            variable(left) === variable(right)
        );
    }

    function global(identifier: TSESTree.Identifier): boolean {
        return (variable(identifier)?.defs.length ?? 0) === 0;
    }

    function typeOf(node: TSESTree.Node): ts.Type {
        const type = checker.getTypeAtLocation(
            services.esTreeNodeToTSNodeMap.get(node)
        );

        return checker.getBaseConstraintOfType(type) ?? type;
    }

    function everyType(
        type: ts.Type,
        test: (part: ts.Type) => boolean
    ): boolean {
        return type.isUnion()
            ? type.types.every((part) => everyType(part, test))
            : test(type);
    }

    function numeric(type: ts.Type): boolean {
        return everyType(
            type,
            (part) =>
                part.isNumberLiteral() ||
                checker.typeToString(part) === "number"
        );
    }

    function array(node: TSESTree.Node): boolean {
        return everyType(
            typeOf(node),
            (part) => checker.isArrayType(part) || checker.isTupleType(part)
        );
    }

    function unwrap(node: TSESTree.Expression): TSESTree.Expression {
        if (
            isTSAsExpression(node) ||
            isTSTypeAssertion(node) ||
            isTSNonNullExpression(node) ||
            isTSSatisfiesExpression(node)
        ) {
            return unwrap(node.expression);
        }

        return node;
    }

    function literalNumber(node: TSESTree.Node): number | undefined {
        if (
            isLiteral(node) &&
            isNumber(node.value) &&
            Number.isFinite(node.value)
        ) {
            return node.value;
        }

        if (
            isUnaryExpression(node) &&
            ["-", "+"].includes(node.operator) &&
            isLiteral(node.argument) &&
            isNumber(node.argument.value) &&
            Number.isFinite(node.argument.value)
        ) {
            return node.operator === "-"
                ? -node.argument.value
                : node.argument.value;
        }

        return undefined;
    }

    function text(node: TSESTree.Node): string {
        const value = source.getText(node);

        return isSequenceExpression(node) ? `(${value})` : value;
    }

    function within(node: TSESTree.Node, range: TSESTree.Range): boolean {
        const [nodeStart, nodeEnd] = node.range;
        const [start, end] = range;

        return nodeStart >= start && nodeEnd <= end;
    }

    function report(
        node: TSESTree.Node,
        method: CollectionMethod,
        canFix: boolean,
        kept: TSESTree.Range[],
        replacement?: (name: string) => string
    ) {
        const commentsSafe = source
            .getCommentsInside(node)
            .every(({ range: [commentStart, commentEnd] }) =>
                kept.some(
                    ([start, end]) => commentStart >= start && commentEnd <= end
                )
            );

        const fix =
            replacement == null
                ? undefined
                : (fixer: RuleFixer) => {
                      const imported = reference(method, node);
                      const fixes = [
                          fixer.replaceText(
                              node,
                              replacement(imported.expression)
                          ),
                      ];

                      if (imported.fix != null) {
                          fixes.push(imported.fix(fixer));
                      }

                      return fixes;
                  };

        context.report({
            data: { method, review: canFix ? "" : reviews[method] },
            fix: canFix && commentsSafe ? fix : undefined,
            messageId: "preferLodash",
            node,
            suggest:
                !canFix && commentsSafe && fix != null
                    ? [
                          {
                              data: { method },
                              fix,
                              messageId: "reviewReplacement",
                          },
                      ]
                    : [],
        });
    }

    function member(
        node: TSESTree.Node,
        name: string
    ): node is TSESTree.MemberExpression {
        return (
            isMemberExpression(node) &&
            !node.optional &&
            !node.computed &&
            isIdentifier(node.property) &&
            node.property.name === name
        );
    }

    function onlyReferences(
        identifier: TSESTree.Identifier,
        allowed: TSESTree.Node[]
    ): boolean {
        const binding = variable(identifier);

        return (
            binding != null &&
            binding.references.every(
                (ref) =>
                    binding.identifiers.some(
                        (identifier) => identifier === ref.identifier
                    ) ||
                    allowed.some((node) => within(ref.identifier, node.range))
            )
        );
    }

    function constantArray(
        node: TSESTree.Expression,
        allowed: TSESTree.Node[]
    ): TSESTree.ArrayExpression | undefined {
        const input = unwrap(node);

        if (isArrayExpression(input)) {
            return input;
        }

        if (!isIdentifier(input) || !onlyReferences(input, allowed)) {
            return undefined;
        }

        const binding = variable(input);
        const [definition] = binding?.defs ?? [];

        if (
            binding?.scope.type === "global" ||
            binding?.defs.length !== 1 ||
            definition?.type !== "Variable" ||
            definition.parent.kind !== "const" ||
            definition.node.init == null ||
            isExportNamedDeclaration(definition.parent.parent)
        ) {
            return undefined;
        }

        const initial = unwrap(definition.node.init);

        return isArrayExpression(initial) ? initial : undefined;
    }

    function dense(node: TSESTree.Expression, use: TSESTree.Node): boolean {
        const literal = constantArray(node, [use]);

        if (literal != null) {
            return literal.elements.every((element) => element != null);
        }

        const input = unwrap(node);

        return (
            isCallExpression(input) &&
            !input.optional &&
            member(input.callee, "values") &&
            isIdentifier(input.callee.object) &&
            input.callee.object.name === "Object" &&
            global(input.callee.object)
        );
    }

    function expressionBody(
        callback: TSESTree.ArrowFunctionExpression
    ): TSESTree.Expression | undefined {
        if (!isBlockStatement(callback.body)) {
            return callback.body;
        }

        const [statement] = callback.body.body;

        return callback.body.body.length === 1 &&
            isReturnStatement(statement) &&
            statement.argument != null
            ? statement.argument
            : undefined;
    }

    function reducer(node: TSESTree.CallExpression): Reducer | undefined {
        if (
            node.optional ||
            !member(node.callee, "reduce") ||
            node.arguments.length !== 2 ||
            !array(node.callee.object)
        ) {
            return undefined;
        }

        const [callback, initial] = node.arguments;

        if (
            !isArrowFunctionExpression(callback) ||
            callback.async ||
            callback.params.length !== 2 ||
            isSpreadElement(initial)
        ) {
            return undefined;
        }

        const [accumulator, item] = callback.params;

        if (!isIdentifier(accumulator) || !isIdentifier(item)) {
            return undefined;
        }

        return {
            accumulator,
            callback,
            collection: node.callee.object,
            initial,
            item,
        };
    }

    function mentions(
        node: TSESTree.Node,
        identifier: TSESTree.Identifier
    ): boolean {
        return (
            variable(identifier)?.references.some((ref) =>
                within(ref.identifier, node.range)
            ) ?? false
        );
    }

    function propertyName(node: TSESTree.Node): string | undefined {
        if (isIdentifier(node)) {
            return node.name;
        }

        return isLiteral(node) &&
            // eslint-disable-next-line collation/prefer-lodash -- Only primitive string and number literals qualify as static keys.
            (typeof node.value === "string" || typeof node.value === "number")
            ? String(node.value)
            : undefined;
    }

    function project(
        node: TSESTree.Expression,
        item: TSESTree.Expression,
        parameter: TSESTree.Identifier
    ): TSESTree.Expression | undefined {
        if (same(node, parameter)) {
            return unwrap(item);
        }

        if (!isMemberExpression(node) || node.optional) {
            return undefined;
        }

        const key =
            !node.computed || isLiteral(node.property)
                ? propertyName(node.property)
                : undefined;
        const object = project(node.object, item, parameter);

        if (
            key == null ||
            !isObjectExpression(object) ||
            object.properties.some(
                (entry) =>
                    !isProperty(entry) ||
                    entry.computed ||
                    entry.kind !== "init" ||
                    entry.method
            )
        ) {
            return undefined;
        }

        const properties = object.properties.filter(
            (entry): entry is TSESTree.Property =>
                isProperty(entry) && propertyName(entry.key) === key
        );
        const property = last(properties);

        return !isAssignmentPattern(property?.value)
            ? (property?.value as TSESTree.Expression | undefined)
            : undefined;
    }

    function numericValue(
        node: TSESTree.Expression,
        item: TSESTree.Expression,
        parameter: TSESTree.Identifier
    ): number | undefined {
        const literal = literalNumber(node);

        if (literal != null) {
            return literal;
        }

        const projected = project(node, item, parameter);

        if (projected != null) {
            return literalNumber(projected);
        }

        if (!isBinaryExpression(node)) {
            return undefined;
        }

        const left = isPrivateIdentifier(node.left)
            ? undefined
            : numericValue(node.left, item, parameter);
        const right = numericValue(node.right, item, parameter);

        if (left == null || right == null) {
            return undefined;
        }

        switch (node.operator) {
            case "-":
                return left - right;
            case "*":
                return left * right;
            case "**":
                return left ** right;
            case "/":
                return left / right;
            case "%":
                return left % right;
            case "+":
                return left + right;
            default:
                return undefined;
        }
    }

    function pureProjection(
        node: TSESTree.Expression,
        parameter: TSESTree.Identifier
    ): boolean {
        if (same(node, parameter) || literalNumber(node) != null) {
            return true;
        }

        if (
            isMemberExpression(node) &&
            !node.optional &&
            (!node.computed || isLiteral(node.property))
        ) {
            return pureProjection(node.object, parameter);
        }

        return (
            isBinaryExpression(node) &&
            ["+", "-", "*", "/", "%", "**"].includes(node.operator) &&
            !isPrivateIdentifier(node.left) &&
            pureProjection(node.left, parameter) &&
            pureProjection(node.right, parameter)
        );
    }

    function sumZeroSafe(
        term: TSESTree.Expression,
        model: Reducer,
        node: TSESTree.CallExpression
    ): boolean {
        if (
            everyType(
                typeOf(term),
                (part) => part.isNumberLiteral() && part.value !== 0
            )
        ) {
            return true;
        }

        const literal = constantArray(model.collection, [node]);

        if (
            literal == null ||
            literal.elements.some(
                (element) => element == null || isSpreadElement(element)
            )
        ) {
            return false;
        }

        const values = literal.elements.map((item) =>
            item == null || isSpreadElement(item)
                ? undefined
                : numericValue(term, item, model.item)
        );

        if (values.some((value) => value == null)) {
            return false;
        }

        let native = 0;
        let lodash: number | undefined;

        for (const value of values) {
            if (value == null) {
                return false;
            }

            native += value;
            lodash = lodash == null ? value : lodash + value;
        }

        return Object.is(native, lodash ?? 0);
    }

    function checkSum(node: TSESTree.CallExpression, model: Reducer) {
        if (!methods.has("sum") && !methods.has("sumBy")) {
            return;
        }

        const initial = unwrap(model.initial);
        const body = expressionBody(model.callback);

        if (
            !Object.is(literalNumber(initial), 0) ||
            !isBinaryExpression(body) ||
            body.operator !== "+" ||
            !numeric(typeOf(model.accumulator))
        ) {
            return;
        }

        let term: TSESTree.Expression | undefined;

        if (same(body.left, model.accumulator)) {
            term = body.right;
        } else if (same(body.right, model.accumulator)) {
            term = body.left;
        }

        if (
            term == null ||
            mentions(term, model.accumulator) ||
            !numeric(typeOf(term))
        ) {
            return;
        }

        const method = same(term, model.item) ? "sum" : "sumBy";

        if (!methods.has(method)) {
            return;
        }

        const safe =
            sumZeroSafe(term, model, node) &&
            (method === "sum" ||
                (dense(model.collection, node) &&
                    pureProjection(term, model.item)));

        report(
            node,
            method,
            safe,
            [model.collection.range, model.item.range, term.range],
            (name) =>
                method === "sum"
                    ? `${name}(${text(model.collection)})`
                    : `${name}(${text(model.collection)}, (${source.getText(
                          model.item
                      )}) => ${text(term)})`
        );
    }

    function safeGroupKeys(
        key: TSESTree.Expression,
        model: Reducer,
        node: TSESTree.CallExpression
    ): boolean {
        if (
            everyType(
                typeOf(key),
                (part) =>
                    part.isStringLiteral() && !INHERITED_KEYS.has(part.value)
            )
        ) {
            return true;
        }

        const literal = constantArray(model.collection, [node]);

        return (
            literal != null &&
            literal.elements.every((item) => {
                if (item == null || isSpreadElement(item)) {
                    return false;
                }

                const projected = project(key, item, model.item);

                return (
                    isLiteral(projected) &&
                    // eslint-disable-next-line collation/prefer-lodash -- The projected literal must be a primitive string key.
                    typeof projected.value === "string" &&
                    !INHERITED_KEYS.has(projected.value)
                );
            })
        );
    }

    function checkGroupReducer(node: TSESTree.CallExpression, model: Reducer) {
        if (!methods.has("groupBy")) {
            return;
        }

        const initial = unwrap(model.initial);
        const { body } = model.callback;

        if (
            !isObjectExpression(initial) ||
            !isEmpty(initial.properties) ||
            !isBlockStatement(body) ||
            body.body.length !== 2
        ) {
            return;
        }

        const [statement, returned] = body.body;

        if (
            !isExpressionStatement(statement) ||
            !isCallExpression(statement.expression) ||
            statement.expression.optional ||
            !member(statement.expression.callee, "push") ||
            statement.expression.arguments.length !== 1 ||
            !isReturnStatement(returned) ||
            returned.argument == null ||
            !same(returned.argument, model.accumulator)
        ) {
            return;
        }

        const [item] = statement.expression.arguments;

        if (!same(item, model.item)) {
            return;
        }

        const assignment = statement.expression.callee.object;

        if (
            !isAssignmentExpression(assignment) ||
            !["??=", "||="].includes(assignment.operator) ||
            !isMemberExpression(assignment.left) ||
            !assignment.left.computed ||
            assignment.left.optional ||
            !same(assignment.left.object, model.accumulator) ||
            !isArrayExpression(assignment.right) ||
            !isEmpty(assignment.right.elements)
        ) {
            return;
        }

        const key = assignment.left.property;
        const safe =
            !mentions(key, model.accumulator) &&
            pureProjection(key, model.item) &&
            dense(model.collection, node) &&
            safeGroupKeys(key, model, node);

        report(
            node,
            "groupBy",
            safe,
            [model.collection.range, model.item.range, key.range],
            mentions(key, model.accumulator)
                ? undefined
                : (name) =>
                      `${name}(${text(model.collection)}, (${source.getText(
                          model.item
                      )}) => ${text(key)})`
        );
    }

    function checkNativeGroup(node: TSESTree.CallExpression) {
        const [collection, iteratee] = node.arguments;

        if (
            !methods.has("groupBy") ||
            node.optional ||
            node.arguments.length !== 2 ||
            !member(node.callee, "groupBy") ||
            !isIdentifier(node.callee.object) ||
            !["Object", "Map"].includes(node.callee.object.name) ||
            !global(node.callee.object) ||
            isSpreadElement(collection) ||
            !array(collection)
        ) {
            return;
        }

        if (isSpreadElement(iteratee)) {
            report(node, "groupBy", false, []);

            return;
        }

        report(
            node,
            "groupBy",
            false,
            [collection.range, iteratee.range],
            (name) => `${name}(${text(collection)}, ${text(iteratee)})`
        );
    }

    function checkMapGroup(node: TSESTree.CallExpression) {
        if (
            !methods.has("groupBy") ||
            node.optional ||
            node.arguments.length !== 2 ||
            !member(node.callee, "set") ||
            !isIdentifier(node.callee.object)
        ) {
            return;
        }

        const map = node.callee.object;
        const symbol = typeOf(map).getSymbol();

        if (
            symbol?.name !== "Map" ||
            symbol.declarations?.some((entry) =>
                entry
                    .getSourceFile()
                    .fileName.endsWith("/lib.es2015.collection.d.ts")
            ) !== true
        ) {
            return;
        }

        const [key, value] = node.arguments;

        if (
            isSpreadElement(key) ||
            !isArrayExpression(value) ||
            value.elements.length !== 2
        ) {
            return;
        }

        const [spread, item] = value.elements;

        if (!isSpreadElement(spread) || !isIdentifier(item)) {
            return;
        }

        const previous = spread.argument;

        if (
            !isLogicalExpression(previous) ||
            !["??", "||"].includes(previous.operator) ||
            !isArrayExpression(previous.right) ||
            !isEmpty(previous.right.elements) ||
            !isCallExpression(previous.left) ||
            previous.left.optional ||
            !member(previous.left.callee, "get") ||
            !same(previous.left.callee.object, map) ||
            previous.left.arguments.length !== 1
        ) {
            return;
        }

        const [previousKey] = previous.left.arguments;

        if (source.getText(previousKey) !== source.getText(key)) {
            return;
        }

        for (
            let ancestor: TSESTree.Node | undefined = node.parent;
            ancestor != null;
            ancestor = ancestor.parent
        ) {
            if (
                !isArrowFunctionExpression(ancestor) &&
                !isFunctionExpression(ancestor)
            ) {
                continue;
            }

            const { parent } = ancestor;
            const parameter = first(ancestor.params);

            if (
                isCallExpression(parent) &&
                member(parent.callee, "forEach") &&
                array(parent.callee.object) &&
                isIdentifier(parameter) &&
                same(item, parameter)
            ) {
                report(node, "groupBy", false, []);
            }

            break;
        }
    }

    function constantStep(node: TSESTree.Expression): number | undefined {
        const literal = literalNumber(node);

        if (literal != null) {
            return literal;
        }

        if (!isIdentifier(node)) {
            return undefined;
        }

        const [definition] = variable(node)?.defs ?? [];

        return definition?.type === "Variable" &&
            definition.parent.kind === "const" &&
            definition.node.init != null
            ? literalNumber(unwrap(definition.node.init))
            : undefined;
    }

    function checkChunk(node: TSESTree.ForStatement) {
        if (
            !methods.has("chunk") ||
            !isVariableDeclaration(node.init) ||
            node.init.kind !== "let" ||
            node.init.declarations.length !== 1 ||
            !isBinaryExpression(node.test) ||
            node.test.operator !== "<" ||
            !isAssignmentExpression(node.update) ||
            node.update.operator !== "+=" ||
            !isBlockStatement(node.body)
        ) {
            return;
        }

        const [index] = node.init.declarations;

        if (
            !isIdentifier(index.id) ||
            index.init == null ||
            literalNumber(index.init) !== 0 ||
            !same(node.test.left, index.id) ||
            !same(node.update.left, index.id) ||
            !member(node.test.right, "length") ||
            !isIdentifier(node.test.right.object) ||
            !array(node.test.right.object)
        ) {
            return;
        }

        const collection = node.test.right.object;
        const step = node.update.right;
        const [batch] = node.body.body;

        if (
            !numeric(typeOf(step)) ||
            !isVariableDeclaration(batch) ||
            batch.kind !== "const" ||
            batch.declarations.length !== 1
        ) {
            return;
        }

        const [declaration] = batch.declarations;
        const slice = declaration.init;

        if (
            !isIdentifier(declaration.id) ||
            !isCallExpression(slice) ||
            slice.optional ||
            !member(slice.callee, "slice") ||
            !same(slice.callee.object, collection) ||
            slice.arguments.length !== 2
        ) {
            return;
        }

        const [start, finish] = slice.arguments;

        if (
            !same(start, index.id) ||
            !isBinaryExpression(finish) ||
            finish.operator !== "+" ||
            !same(finish.left, index.id)
        ) {
            return;
        }

        const endStep = finish.right;

        if (
            isIdentifier(step)
                ? !same(endStep, step)
                : source.getText(step) !== source.getText(endStep)
        ) {
            return;
        }

        const size = constantStep(step);

        if (size != null && (!Number.isInteger(size) || size <= 0)) {
            return;
        }

        const owned = constantArray(collection, [
            node.test.right,
            slice.callee.object,
        ]);
        const offsetUsed =
            variable(index.id)?.references.some(({ identifier }) => {
                const [start] = identifier.range;

                return (
                    start >= batch.range[1] &&
                    within(identifier, node.body.range)
                );
            }) ?? true;
        const dynamic = [...descendants(node.body, source)].some(
            (entry) =>
                isCallExpression(entry) &&
                isIdentifier(entry.callee) &&
                entry.callee.name === "eval" &&
                global(entry.callee)
        );
        const safe =
            size != null &&
            owned != null &&
            owned.elements.every((entry) => entry != null) &&
            isIdentifier(declaration.id) &&
            declaration.id.typeAnnotation == null &&
            !offsetUsed &&
            !dynamic;
        const rest: TSESTree.Range = [batch.range[1], node.body.range[1] - 1];

        report(
            node,
            "chunk",
            safe,
            [collection.range, step.range, rest],
            offsetUsed ||
                dynamic ||
                !isIdentifier(declaration.id) ||
                declaration.id.typeAnnotation != null
                ? undefined
                : (name) =>
                      `for (const ${source.getText(
                          declaration.id
                      )} of ${name}(${text(collection)}, ${text(
                          step
                      )})) {${source.text.slice(...rest)}}`
        );
    }

    function checkCall(node: TSESTree.CallExpression) {
        const model = reducer(node);

        if (model != null) {
            checkSum(node, model);
            checkGroupReducer(node, model);
        }

        checkNativeGroup(node);
        checkMapGroup(node);
    }

    return { checkCall, checkChunk };
}

export { collectionChecks };
