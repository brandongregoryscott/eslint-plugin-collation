import type { TSESTree } from "@typescript-eslint/utils";
import type { RuleContext } from "@typescript-eslint/utils/ts-eslint";
import type ts from "typescript";
import { ESLintUtils } from "@typescript-eslint/utils";
import { descendants } from "./ast";
import { lodashImports } from "./lodash-import";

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
    context: RuleContext<"preferLodash", readonly unknown[]>,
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
            left.type === "Identifier" &&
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
            node.type === "TSAsExpression" ||
            node.type === "TSTypeAssertion" ||
            node.type === "TSNonNullExpression" ||
            node.type === "TSSatisfiesExpression"
        ) {
            return unwrap(node.expression);
        }

        return node;
    }

    function literalNumber(node: TSESTree.Node): number | undefined {
        if (
            node.type === "Literal" &&
            typeof node.value === "number" &&
            Number.isFinite(node.value)
        ) {
            return node.value;
        }

        if (
            node.type === "UnaryExpression" &&
            ["-", "+"].includes(node.operator) &&
            node.argument.type === "Literal" &&
            typeof node.argument.value === "number" &&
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

        return node.type === "SequenceExpression" ? `(${value})` : value;
    }

    function within(node: TSESTree.Node, range: TSESTree.Range): boolean {
        return node.range[0] >= range[0] && node.range[1] <= range[1];
    }

    function report(
        node: TSESTree.Node,
        method: CollectionMethod,
        canFix: boolean,
        kept: TSESTree.Range[],
        replacement: (name: string) => string
    ) {
        const commentsSafe = source
            .getCommentsInside(node)
            .every((comment) =>
                kept.some(
                    (range) =>
                        comment.range[0] >= range[0] &&
                        comment.range[1] <= range[1]
                )
            );

        context.report({
            data: { method, review: canFix ? "" : reviews[method] },
            fix:
                canFix && commentsSafe
                    ? (fixer) => {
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
                      }
                    : undefined,
            messageId: "preferLodash",
            node,
        });
    }

    function member(
        node: TSESTree.Node,
        name: string
    ): node is TSESTree.MemberExpression {
        return (
            node.type === "MemberExpression" &&
            !node.optional &&
            !node.computed &&
            node.property.type === "Identifier" &&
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

        if (input.type === "ArrayExpression") {
            return input;
        }

        if (input.type !== "Identifier" || !onlyReferences(input, allowed)) {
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
            definition.parent.parent.type === "ExportNamedDeclaration"
        ) {
            return undefined;
        }

        const initial = unwrap(definition.node.init);

        return initial.type === "ArrayExpression" ? initial : undefined;
    }

    function dense(node: TSESTree.Expression, use: TSESTree.Node): boolean {
        const literal = constantArray(node, [use]);

        if (literal != null) {
            return literal.elements.every((element) => element != null);
        }

        const input = unwrap(node);

        return (
            input.type === "CallExpression" &&
            !input.optional &&
            member(input.callee, "values") &&
            input.callee.object.type === "Identifier" &&
            input.callee.object.name === "Object" &&
            global(input.callee.object)
        );
    }

    function expressionBody(
        callback: TSESTree.ArrowFunctionExpression
    ): TSESTree.Expression | undefined {
        if (callback.body.type !== "BlockStatement") {
            return callback.body;
        }

        const [statement] = callback.body.body;

        return callback.body.body.length === 1 &&
            statement?.type === "ReturnStatement" &&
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
            callback.type !== "ArrowFunctionExpression" ||
            callback.async ||
            callback.params.length !== 2 ||
            callback.params[0].type !== "Identifier" ||
            callback.params[1].type !== "Identifier" ||
            initial.type === "SpreadElement"
        ) {
            return undefined;
        }

        return {
            accumulator: callback.params[0],
            callback,
            collection: node.callee.object,
            initial,
            item: callback.params[1],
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
        if (node.type === "Identifier") {
            return node.name;
        }

        return node.type === "Literal" &&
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

        if (node.type !== "MemberExpression" || node.optional) {
            return undefined;
        }

        const key =
            !node.computed || node.property.type === "Literal"
                ? propertyName(node.property)
                : undefined;
        const object = project(node.object, item, parameter);

        if (
            key == null ||
            object?.type !== "ObjectExpression" ||
            object.properties.some(
                (entry) =>
                    entry.type !== "Property" ||
                    entry.computed ||
                    entry.kind !== "init" ||
                    entry.method
            )
        ) {
            return undefined;
        }

        const properties = object.properties.filter(
            (entry): entry is TSESTree.Property =>
                entry.type === "Property" && propertyName(entry.key) === key
        );
        const property = properties[properties.length - 1];

        return property?.value.type !== "AssignmentPattern"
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

        if (node.type !== "BinaryExpression") {
            return undefined;
        }

        const left =
            node.left.type === "PrivateIdentifier"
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
            node.type === "MemberExpression" &&
            !node.optional &&
            (!node.computed || node.property.type === "Literal")
        ) {
            return pureProjection(node.object, parameter);
        }

        return (
            node.type === "BinaryExpression" &&
            ["+", "-", "*", "/", "%", "**"].includes(node.operator) &&
            node.left.type !== "PrivateIdentifier" &&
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
                (element) => element == null || element.type === "SpreadElement"
            )
        ) {
            return false;
        }

        const values = literal.elements.map((item) =>
            item == null || item.type === "SpreadElement"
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
            body?.type !== "BinaryExpression" ||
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
                if (item == null || item.type === "SpreadElement") {
                    return false;
                }

                const projected = project(key, item, model.item);

                return (
                    projected?.type === "Literal" &&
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
            initial.type !== "ObjectExpression" ||
            initial.properties.length !== 0 ||
            body.type !== "BlockStatement" ||
            body.body.length !== 2
        ) {
            return;
        }

        const [statement, returned] = body.body;

        if (
            statement.type !== "ExpressionStatement" ||
            statement.expression.type !== "CallExpression" ||
            statement.expression.optional ||
            !member(statement.expression.callee, "push") ||
            statement.expression.arguments.length !== 1 ||
            !same(statement.expression.arguments[0], model.item) ||
            returned.type !== "ReturnStatement" ||
            returned.argument == null ||
            !same(returned.argument, model.accumulator)
        ) {
            return;
        }

        const assignment = statement.expression.callee.object;

        if (
            assignment.type !== "AssignmentExpression" ||
            !["??=", "||="].includes(assignment.operator) ||
            assignment.left.type !== "MemberExpression" ||
            !assignment.left.computed ||
            assignment.left.optional ||
            !same(assignment.left.object, model.accumulator) ||
            assignment.right.type !== "ArrayExpression" ||
            assignment.right.elements.length !== 0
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
            (name) =>
                `${name}(${text(model.collection)}, (${source.getText(
                    model.item
                )}) => ${text(key)})`
        );
    }

    function checkNativeGroup(node: TSESTree.CallExpression) {
        if (
            !methods.has("groupBy") ||
            node.optional ||
            node.arguments.length !== 2 ||
            !member(node.callee, "groupBy") ||
            node.callee.object.type !== "Identifier" ||
            !["Object", "Map"].includes(node.callee.object.name) ||
            !global(node.callee.object) ||
            node.arguments[0].type === "SpreadElement" ||
            !array(node.arguments[0])
        ) {
            return;
        }

        report(node, "groupBy", false, [], () => "");
    }

    function checkMapGroup(node: TSESTree.CallExpression) {
        if (
            !methods.has("groupBy") ||
            node.optional ||
            node.arguments.length !== 2 ||
            !member(node.callee, "set") ||
            node.callee.object.type !== "Identifier"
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
            key.type === "SpreadElement" ||
            value.type !== "ArrayExpression" ||
            value.elements.length !== 2 ||
            value.elements[0]?.type !== "SpreadElement" ||
            value.elements[1]?.type !== "Identifier"
        ) {
            return;
        }

        const previous = value.elements[0].argument;

        if (
            previous.type !== "LogicalExpression" ||
            !["??", "||"].includes(previous.operator) ||
            previous.right.type !== "ArrayExpression" ||
            previous.right.elements.length !== 0 ||
            previous.left.type !== "CallExpression" ||
            previous.left.optional ||
            !member(previous.left.callee, "get") ||
            !same(previous.left.callee.object, map) ||
            previous.left.arguments.length !== 1 ||
            source.getText(previous.left.arguments[0]) !== source.getText(key)
        ) {
            return;
        }

        for (
            let ancestor: TSESTree.Node | undefined = node.parent;
            ancestor != null;
            ancestor = ancestor.parent
        ) {
            if (
                ancestor.type !== "ArrowFunctionExpression" &&
                ancestor.type !== "FunctionExpression"
            ) {
                continue;
            }

            const { parent } = ancestor;

            if (
                parent.type === "CallExpression" &&
                member(parent.callee, "forEach") &&
                array(parent.callee.object) &&
                ancestor.params[0]?.type === "Identifier" &&
                same(value.elements[1], ancestor.params[0])
            ) {
                report(node, "groupBy", false, [], () => "");
            }

            break;
        }
    }

    function constantStep(node: TSESTree.Expression): number | undefined {
        const literal = literalNumber(node);

        if (literal != null) {
            return literal;
        }

        if (node.type !== "Identifier") {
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
            node.init?.type !== "VariableDeclaration" ||
            node.init.kind !== "let" ||
            node.init.declarations.length !== 1 ||
            node.test?.type !== "BinaryExpression" ||
            node.test.operator !== "<" ||
            node.update?.type !== "AssignmentExpression" ||
            node.update.operator !== "+=" ||
            node.body.type !== "BlockStatement"
        ) {
            return;
        }

        const [index] = node.init.declarations;

        if (
            index.id.type !== "Identifier" ||
            index.init == null ||
            literalNumber(index.init) !== 0 ||
            !same(node.test.left, index.id) ||
            !same(node.update.left, index.id) ||
            !member(node.test.right, "length") ||
            node.test.right.object.type !== "Identifier" ||
            !array(node.test.right.object)
        ) {
            return;
        }

        const collection = node.test.right.object;
        const step = node.update.right;
        const [batch] = node.body.body;

        if (
            !numeric(typeOf(step)) ||
            batch?.type !== "VariableDeclaration" ||
            batch.kind !== "const" ||
            batch.declarations.length !== 1 ||
            batch.declarations[0].id.type !== "Identifier"
        ) {
            return;
        }

        const [declaration] = batch.declarations;
        const slice = declaration.init;

        if (
            slice?.type !== "CallExpression" ||
            slice.optional ||
            !member(slice.callee, "slice") ||
            !same(slice.callee.object, collection) ||
            slice.arguments.length !== 2 ||
            !same(slice.arguments[0], index.id) ||
            slice.arguments[1].type !== "BinaryExpression" ||
            slice.arguments[1].operator !== "+" ||
            !same(slice.arguments[1].left, index.id)
        ) {
            return;
        }

        const endStep = slice.arguments[1].right;

        if (
            step.type === "Identifier"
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
            variable(index.id)?.references.some(
                (ref) =>
                    ref.identifier.range[0] >= batch.range[1] &&
                    within(ref.identifier, node.body.range)
            ) ?? true;
        const dynamic = [...descendants(node.body, source)].some(
            (entry) =>
                entry.type === "CallExpression" &&
                entry.callee.type === "Identifier" &&
                entry.callee.name === "eval" &&
                global(entry.callee)
        );
        const safe =
            size != null &&
            owned != null &&
            owned.elements.every((entry) => entry != null) &&
            declaration.id.type === "Identifier" &&
            declaration.id.typeAnnotation == null &&
            !offsetUsed &&
            !dynamic;
        const rest: TSESTree.Range = [batch.range[1], node.body.range[1] - 1];

        report(
            node,
            "chunk",
            safe,
            [collection.range, step.range, rest],
            (name) =>
                `for (const ${source.getText(declaration.id)} of ${name}(${text(
                    collection
                )}, ${text(step)})) {${source.text.slice(...rest)}}`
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
