import type { TSESTree } from "@typescript-eslint/utils";
import type { RuleFixer } from "@typescript-eslint/utils/ts-eslint";
import type ts from "typescript";
import { ESLintUtils } from "@typescript-eslint/utils";
import isString from "lodash/isString";
import { RuleName } from "../enums/rule-name";
import { collectionChecks } from "../utils/lodash-collections";
import { lodashImports } from "../utils/lodash-import";
import {
    isArrayExpression,
    isArrowFunctionExpression,
    isBinaryExpression,
    isBlockStatement,
    isCallExpression,
    isFunctionExpression,
    isIdentifier,
    isLiteral,
    isMemberExpression,
    isNewExpression,
    isObjectExpression,
    isProperty,
    isReturnStatement,
    isSequenceExpression,
    isSpreadElement,
    isTSNonNullExpression,
    isUnaryExpression,
} from "../utils/node-utils";
import { createRule } from "../utils/rule-utils";

const PREFER_LODASH_METHODS = [
    "isEmpty",
    "sortBy",
    "uniq",
    "range",
    "first",
    "last",
    "clamp",
    "compact",
    "sum",
    "sumBy",
    "chunk",
    "groupBy",
    "isNumber",
    "isString",
    "isFunction",
    "isBoolean",
] as const;

type Method = typeof PREFER_LODASH_METHODS[number];

type PreferLodashOptions = {
    methods?: Method[];
    module?: "lodash-es" | "lodash";
};

const TYPE_GUARD_METHODS = new Map<string, Method>([
    ["boolean", "isBoolean"],
    ["function", "isFunction"],
    ["number", "isNumber"],
    ["string", "isString"],
]);

const preferLodash = createRule<
    [PreferLodashOptions],
    "preferLodash" | "reviewReplacement"
>({
    create(context, [options]) {
        const services = ESLintUtils.getParserServices(context);
        const checker = services.program.getTypeChecker();
        const source = context.sourceCode;
        const methods = new Set(options.methods ?? PREFER_LODASH_METHODS);
        const reference = lodashImports(source, options.module ?? "lodash");

        function typeOf(node: TSESTree.Node): ts.Type {
            const type = checker.getTypeAtLocation(
                services.esTreeNodeToTSNodeMap.get(node)
            );

            return checker.getBaseConstraintOfType(type) ?? type;
        }

        function everyType(
            type: ts.Type,
            predicate: (part: ts.Type) => boolean
        ): boolean {
            return type.isUnion()
                ? type.types.every((part) => everyType(part, predicate))
                : predicate(type);
        }

        function array(type: ts.Type): boolean {
            return checker.isArrayType(type) || checker.isTupleType(type);
        }

        function string(type: ts.Type): boolean {
            return (
                type.isStringLiteral() ||
                checker.typeToString(type) === "string"
            );
        }

        function lengthProperty(
            key: TSESTree.Node,
            computed: boolean
        ): boolean {
            return computed
                ? isLiteral(key) && key.value === "length"
                : (isIdentifier(key) && key.name === "length") ||
                      (isLiteral(key) && key.value === "length");
        }

        const boxedPrimitiveReview =
            " Review boxed values before replacing this typeof check.";
        const reviews: Partial<Record<Method, string>> = {
            clamp: " Review signed-zero behavior before replacing this clamp.",
            first: " Review TypeScript's element type and narrowing before replacing this index.",
            isBoolean: boxedPrimitiveReview,
            isFunction:
                " Review function classification and TypeScript narrowing before replacing this typeof check.",
            isNumber: boxedPrimitiveReview,
            isString: boxedPrimitiveReview,
            range: " Verify the length is a nonnegative integer within the array length limit.",
            sortBy: " Preserve comparator ordering and mutation when replacing this sort.",
        };

        function report(
            node: TSESTree.Node,
            method: Method,
            collection: TSESTree.Node,
            canFix: boolean,
            negate = false,
            extraArguments: (string | TSESTree.Node)[] = [],
            canSuggest = true
        ) {
            const fix = (fixer: RuleFixer) => {
                const imported = reference(method, node);
                const argument = [collection, ...extraArguments]
                    .map((node) => {
                        if (isString(node)) {
                            return node;
                        }

                        const text = source.getText(node);

                        return isSequenceExpression(node) ? `(${text})` : text;
                    })
                    .join(", ");
                const expression = `${negate ? "!" : ""}${
                    imported.expression
                }(${argument})`;
                const fixes = [fixer.replaceText(node, expression)];

                if (imported.fix != null) {
                    fixes.push(imported.fix(fixer));
                }

                return fixes;
            };

            const kept = [collection, ...extraArguments].filter(
                (argument): argument is TSESTree.Node => !isString(argument)
            );
            const preservesComments = source
                .getCommentsInside(node)
                .every((comment) =>
                    kept.some(
                        (argument) =>
                            comment.range[0] >= argument.range[0] &&
                            comment.range[1] <= argument.range[1]
                    )
                );

            context.report({
                data: {
                    method,
                    review: canFix ? "" : reviews[method] ?? "",
                },
                fix: canFix && preservesComments ? fix : undefined,
                messageId: "preferLodash",
                node,
                suggest:
                    !canFix && canSuggest && preservesComments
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

        const primitiveTypes = [
            checker.getBigIntType(),
            checker.getBooleanType(),
            checker.getESSymbolType(),
            checker.getNullType(),
            checker.getNumberType(),
            checker.getStringType(),
            checker.getUndefinedType(),
        ];

        function checkTypeGuard(node: TSESTree.BinaryExpression) {
            const { operator } = node;
            const negate = operator === "!==" || operator === "!=";

            if (!negate && operator !== "===" && operator !== "==") {
                return;
            }

            const [expression, tag] = isLiteral(node.left)
                ? [node.right, node.left]
                : [node.left, node.right];

            if (
                !isUnaryExpression(expression) ||
                expression.operator !== "typeof" ||
                !isLiteral(tag) ||
                !isString(tag.value)
            ) {
                return;
            }

            const method = TYPE_GUARD_METHODS.get(tag.value);

            if (method == null || !methods.has(method)) {
                return;
            }

            const { argument } = expression;

            // Reading an unbound identifier outside typeof would throw.
            if (
                isIdentifier(argument) &&
                checker.getSymbolAtLocation(
                    services.esTreeNodeToTSNodeMap.get(argument)
                ) == null
            ) {
                return;
            }

            const type = typeOf(argument);
            const primitive = everyType(
                type,
                (part) =>
                    part.flags !== checker.getAnyType().flags &&
                    primitiveTypes.some((primitive) =>
                        checker.isTypeAssignableTo(part, primitive)
                    )
            );
            const freshFunction =
                method === "isFunction" &&
                (isArrowFunctionExpression(argument) ||
                    isFunctionExpression(argument));

            report(
                node,
                method,
                argument,
                primitive || freshFunction,
                negate,
                [],
                true
            );
        }

        function checkEmpty(node: TSESTree.BinaryExpression) {
            if (!methods.has("isEmpty")) {
                return;
            }

            let expression = node.left;
            let literal = node.right;
            let { operator } = node;

            if (isLiteral(expression)) {
                [expression, literal] = [literal, expression];

                const reversed: Record<string, string> = {
                    "<": ">",
                    "<=": ">=",
                    ">": "<",
                    ">=": "<=",
                };

                operator = (reversed[operator] ?? operator) as typeof operator;
            }

            if (!isLiteral(literal)) {
                return;
            }

            if (literal.value === "") {
                const negate = operator === "!==" || operator === "!=";

                if (
                    (negate || operator === "===" || operator === "==") &&
                    everyType(typeOf(expression), string)
                ) {
                    report(node, "isEmpty", expression, true, negate);
                }

                return;
            }

            if (!isMemberExpression(expression) || expression.optional) {
                return;
            }

            if (
                !lengthProperty(expression.property, expression.computed) ||
                !everyType(
                    typeOf(expression.object),
                    (type) => array(type) || string(type)
                )
            ) {
                return;
            }

            const empty =
                (literal.value === 0 &&
                    ["===", "==", "<="].includes(operator)) ||
                (literal.value === 1 && operator === "<");
            const nonempty =
                (literal.value === 0 &&
                    ["!==", "!=", ">"].includes(operator)) ||
                (literal.value === 1 && operator === ">=");

            if (empty || nonempty) {
                report(node, "isEmpty", expression.object, true, nonempty);
            }
        }

        function matchingProjection(
            left: TSESTree.Node,
            right: TSESTree.Node,
            leftName: string,
            rightName: string
        ): boolean {
            if (isIdentifier(left) && isIdentifier(right)) {
                return left.name === leftName && right.name === rightName;
            }

            return (
                isMemberExpression(left) &&
                isMemberExpression(right) &&
                !left.computed &&
                !right.computed &&
                !left.optional &&
                !right.optional &&
                isIdentifier(left.property) &&
                isIdentifier(right.property) &&
                left.property.name === right.property.name &&
                matchingProjection(
                    left.object,
                    right.object,
                    leftName,
                    rightName
                )
            );
        }

        function sortIteratee(
            comparator: TSESTree.CallExpressionArgument
        ): string | undefined {
            if (
                !isArrowFunctionExpression(comparator) &&
                !isFunctionExpression(comparator)
            ) {
                return undefined;
            }

            if (comparator.async || comparator.generator) {
                return undefined;
            }

            const [left, right] = comparator.params;
            let { body } = comparator;

            if (
                isBlockStatement(body) &&
                body.body.length === 1 &&
                isReturnStatement(body.body[0]) &&
                body.body[0].argument != null
            ) {
                body = body.body[0].argument;
            }

            if (
                comparator.params.length !== 2 ||
                !isIdentifier(left) ||
                !isIdentifier(right) ||
                left.name === right.name ||
                !isBinaryExpression(body) ||
                body.operator !== "-" ||
                !matchingProjection(
                    body.left,
                    body.right,
                    left.name,
                    right.name
                )
            ) {
                return undefined;
            }

            // An empty iteratee means ascending identity sorting.
            return isIdentifier(body.left)
                ? ""
                : `(${left.name}) => ${source.getText(body.left)}`;
        }

        function finiteLiterals(collection: TSESTree.Expression): boolean {
            if (!isArrayExpression(collection)) {
                return false;
            }

            return collection.elements.every((element) => {
                if (isLiteral(element)) {
                    return (
                        typeof element.value === "number" &&
                        Number.isFinite(element.value)
                    );
                }

                return (
                    isUnaryExpression(element) &&
                    ["-", "+"].includes(element.operator) &&
                    isLiteral(element.argument) &&
                    typeof element.argument.value === "number" &&
                    Number.isFinite(element.argument.value)
                );
            });
        }

        function checkSort(node: TSESTree.CallExpression) {
            const { callee } = node;

            if (
                !methods.has("sortBy") ||
                node.optional ||
                !isMemberExpression(callee) ||
                callee.computed ||
                callee.optional ||
                !isIdentifier(callee.property) ||
                !["sort", "toSorted"].includes(callee.property.name)
            ) {
                return;
            }

            const collection = callee.object;
            const type = typeOf(collection);

            if (!everyType(type, array)) {
                return;
            }

            const fresh =
                callee.property.name === "toSorted" ||
                isArrayExpression(collection);
            const elementType = type.getNumberIndexType();
            const strings =
                elementType != null && everyType(elementType, string);
            const safeDefault = node.arguments.length === 0 && strings;
            const iteratee =
                node.arguments.length === 1
                    ? sortIteratee(node.arguments[0])
                    : undefined;
            const safeNumeric =
                node.arguments.length === 1 &&
                iteratee === "" &&
                finiteLiterals(collection);

            report(
                node,
                "sortBy",
                collection,
                fresh && (safeDefault || safeNumeric),
                false,
                iteratee != null && iteratee !== "" ? [iteratee] : [],
                node.arguments.length === 0 || iteratee != null
            );
        }

        function global(identifier: TSESTree.Identifier): boolean {
            let scope: null | ReturnType<typeof source.getScope> =
                source.getScope(identifier);

            while (scope != null) {
                const variable = scope.set.get(identifier.name);

                if (variable != null) {
                    return variable.defs.length === 0;
                }

                scope = scope.upper;
            }

            return true;
        }

        function setInput(
            node: TSESTree.Node
        ): TSESTree.Expression | undefined {
            if (
                !isNewExpression(node) ||
                !isIdentifier(node.callee) ||
                node.callee.name !== "Set" ||
                !global(node.callee) ||
                node.arguments.length !== 1
            ) {
                return undefined;
            }

            const [input] = node.arguments;

            if (isSpreadElement(input) || !everyType(typeOf(input), array)) {
                return undefined;
            }

            return input;
        }

        function checkArray(node: TSESTree.ArrayExpression) {
            const [element] = node.elements;

            if (node.elements.length !== 1 || !isSpreadElement(element)) {
                return;
            }

            const { argument } = element;

            if (methods.has("uniq")) {
                const input = setInput(argument);

                if (input != null) {
                    report(node, "uniq", input, true);
                }
            }

            if (methods.has("range")) {
                checkRangeKeys(node, argument);
            }
        }

        function memberCall(
            node: TSESTree.Node | undefined,
            name: string
        ): TSESTree.MemberExpression | undefined {
            if (!isCallExpression(node) || node.optional) {
                return undefined;
            }

            const { callee } = node;

            return isMemberExpression(callee) &&
                !callee.optional &&
                !callee.computed &&
                isIdentifier(callee.property) &&
                callee.property.name === name
                ? callee
                : undefined;
        }

        function nativeArray(node: TSESTree.Node): boolean {
            return isIdentifier(node) && node.name === "Array" && global(node);
        }

        function arrayFrom(node: TSESTree.CallExpression): boolean {
            const callee = memberCall(node, "from");

            return callee != null && nativeArray(callee.object);
        }

        function checkUniqueFrom(node: TSESTree.CallExpression) {
            if (
                !methods.has("uniq") ||
                node.arguments.length !== 1 ||
                !arrayFrom(node)
            ) {
                return;
            }

            const input = setInput(node.arguments[0]);

            if (input != null) {
                report(node, "uniq", input, true);
            }
        }

        function returnsIndex(
            callback: TSESTree.CallExpressionArgument
        ): boolean {
            if (
                (!isArrowFunctionExpression(callback) &&
                    !isFunctionExpression(callback)) ||
                callback.async ||
                callback.generator ||
                callback.returnType != null
            ) {
                return false;
            }

            const [value, index] = callback.params;
            let { body } = callback;

            if (isBlockStatement(body)) {
                const [statement] = body.body;

                if (body.body.length !== 1 || !isReturnStatement(statement)) {
                    return false;
                }

                body = statement.argument ?? body;
            }

            return (
                callback.params.length === 2 &&
                isIdentifier(value) &&
                value.name !== "this" &&
                isIdentifier(index) &&
                index.typeAnnotation == null &&
                isIdentifier(body) &&
                body.name === index.name
            );
        }

        function checkRange(node: TSESTree.CallExpression) {
            if (
                !methods.has("range") ||
                node.optional ||
                node.typeArguments != null
            ) {
                return;
            }

            const [first, second] = node.arguments;

            if (arrayFrom(node)) {
                if (node.arguments.length === 1) {
                    checkRangeKeys(node, first);
                }

                if (node.arguments.length === 2 && returnsIndex(second)) {
                    checkRangeFrom(node, first);
                }

                return;
            }

            const collection = memberCall(node, "map")?.object;

            if (
                node.arguments.length !== 1 ||
                !isCallExpression(collection) ||
                collection.typeArguments != null ||
                !returnsIndex(first)
            ) {
                return;
            }

            if (collection.arguments.length === 1 && arrayFrom(collection)) {
                checkRangeFrom(node, collection.arguments[0]);

                return;
            }

            const fill = memberCall(collection, "fill");

            if (
                fill != null &&
                (collection.arguments.length === 0 ||
                    (collection.arguments.length === 1 &&
                        isLiteral(collection.arguments[0])))
            ) {
                const length = arrayConstructorLength(fill.object);

                if (length != null) {
                    reportRange(node, length);
                }
            }
        }

        function checkRangeFrom(
            node: TSESTree.CallExpression,
            input: TSESTree.CallExpressionArgument
        ) {
            if (!isObjectExpression(input) || input.properties.length !== 1) {
                return;
            }

            const [property] = input.properties;

            if (
                !isProperty(property) ||
                property.kind !== "init" ||
                property.method ||
                !lengthProperty(property.key, property.computed)
            ) {
                return;
            }

            const tsProperty = services.esTreeNodeToTSNodeMap.get(property);
            const shorthand = property.shorthand
                ? checker.getShorthandAssignmentValueSymbol(tsProperty)
                : undefined;

            // The shorthand property can widen a literal binding to number.
            reportRange(
                node,
                property.value,
                shorthand == null
                    ? undefined
                    : checker.getTypeOfSymbolAtLocation(shorthand, tsProperty)
            );
        }

        function arrayConstructorLength(
            node: TSESTree.Node
        ): TSESTree.Expression | undefined {
            if (
                (!isCallExpression(node) && !isNewExpression(node)) ||
                (isCallExpression(node) && node.optional) ||
                node.arguments.length !== 1 ||
                !nativeArray(node.callee)
            ) {
                return undefined;
            }

            const [length] = node.arguments;

            return isSpreadElement(length) ? undefined : length;
        }

        function checkRangeKeys(
            node: TSESTree.ArrayExpression | TSESTree.CallExpression,
            iterator: TSESTree.CallExpressionArgument
        ) {
            const keys = memberCall(iterator, "keys");

            if (
                keys == null ||
                !isCallExpression(iterator) ||
                iterator.arguments.length !== 0 ||
                iterator.typeArguments != null
            ) {
                return;
            }

            const length = arrayConstructorLength(keys.object);

            if (length != null) {
                reportRange(node, length);
            }
        }

        function reportRange(
            node: TSESTree.Node,
            length: TSESTree.Node,
            type = typeOf(length)
        ) {
            const literal = literalNumber(length);

            const validLength = (value: number) =>
                Number.isInteger(value) && value >= 0 && value <= 0xffffffff;

            if (literal != null) {
                if (validLength(literal)) {
                    report(node, "range", length, true);
                }

                return;
            }

            if (
                !everyType(
                    type,
                    (part) =>
                        part === checker.getNumberType() ||
                        (part.isNumberLiteral() && validLength(part.value))
                )
            ) {
                return;
            }

            const knownLength = everyType(type, (part) =>
                part.isNumberLiteral()
            );
            const arrayOrStringLength =
                isMemberExpression(length) &&
                !length.optional &&
                lengthProperty(length.property, length.computed) &&
                everyType(
                    typeOf(length.object),
                    (part) => array(part) || string(part)
                );

            report(node, "range", length, knownLength || arrayOrStringLength);
        }

        function hasOptionalReceiver(node: TSESTree.Node): boolean {
            if (isMemberExpression(node)) {
                return node.optional || hasOptionalReceiver(node.object);
            }

            if (isCallExpression(node)) {
                return node.optional || hasOptionalReceiver(node.callee);
            }

            if (
                isTSNonNullExpression(node) ||
                node.type === "TSInstantiationExpression"
            ) {
                return hasOptionalReceiver(node.expression);
            }

            return node.type === "ChainExpression";
        }

        function indexRead(node: TSESTree.Node): boolean {
            const { parent } = node;

            switch (parent?.type) {
                case "ArrayPattern":
                case "ObjectPattern":
                case "RestElement":
                case "TSAsExpression":
                case "TSInstantiationExpression":
                case "TSNonNullExpression":
                case "TSSatisfiesExpression":
                case "TSTypeAssertion":
                    return indexRead(parent);
                case "AssignmentExpression":
                case "ForInStatement":
                case "ForOfStatement":
                    return parent.left !== node;
                case "AssignmentPattern":
                    return parent.left !== node || indexRead(parent);
                case "CallExpression":
                case "NewExpression":
                    return parent.callee !== node;
                case "Property":
                    return (
                        parent.value !== node ||
                        parent.parent?.type !== "ObjectPattern" ||
                        indexRead(parent)
                    );
                case "TaggedTemplateExpression":
                    return parent.tag !== node;
                case "UnaryExpression":
                    return parent.operator !== "delete";
                case "UpdateExpression":
                    return false;
                default:
                    return true;
            }
        }

        function checkFirst(node: TSESTree.MemberExpression) {
            if (
                !methods.has("first") ||
                !node.computed ||
                !isLiteral(node.property) ||
                (node.property.value !== 0 && node.property.value !== "0") ||
                node.object.type === "Super" ||
                hasOptionalReceiver(node) ||
                !indexRead(node)
            ) {
                return;
            }

            const type = typeOf(node.object);

            if (!everyType(type, array)) {
                return;
            }

            const indexed = typeOf(node);
            // A repeated property read can participate in control-flow narrowing.
            const fresh =
                isArrayExpression(node.object) ||
                isCallExpression(node.object) ||
                isNewExpression(node.object);
            const canFix =
                fresh &&
                checker.isTypeAssignableTo(
                    checker.getUndefinedType(),
                    indexed
                ) &&
                everyType(type, (part) => {
                    const element = part.getNumberIndexType();

                    return (
                        element != null &&
                        checker.isTypeAssignableTo(element, indexed)
                    );
                });

            report(node, "first", node.object, canFix);
        }

        function checkLast(node: TSESTree.CallExpression) {
            if (
                !methods.has("last") ||
                node.arguments.length !== 1 ||
                node.typeArguments != null
            ) {
                return;
            }

            const at = memberCall(node, "at");
            const [index] = node.arguments;

            if (
                at != null &&
                at.object.type !== "Super" &&
                !hasOptionalReceiver(at.object) &&
                literalNumber(index) === -1 &&
                everyType(typeOf(at.object), array)
            ) {
                report(node, "last", at.object, true);
            }
        }

        function checkCompact(node: TSESTree.CallExpression) {
            const { callee } = node;
            const [predicate] = node.arguments;

            if (
                !methods.has("compact") ||
                node.optional ||
                node.arguments.length !== 1 ||
                !isMemberExpression(callee) ||
                callee.optional ||
                callee.computed ||
                !isIdentifier(callee.property) ||
                callee.property.name !== "filter" ||
                !isIdentifier(predicate) ||
                predicate.name !== "Boolean" ||
                !global(predicate) ||
                !everyType(typeOf(callee.object), array)
            ) {
                return;
            }

            report(node, "compact", callee.object, true);
        }

        function literalNumber(node: TSESTree.Node): number | undefined {
            if (
                isLiteral(node) &&
                typeof node.value === "number" &&
                Number.isFinite(node.value)
            ) {
                return node.value;
            }

            if (
                isUnaryExpression(node) &&
                ["-", "+"].includes(node.operator) &&
                isLiteral(node.argument) &&
                typeof node.argument.value === "number" &&
                Number.isFinite(node.argument.value)
            ) {
                return node.operator === "-"
                    ? -node.argument.value
                    : node.argument.value;
            }

            return undefined;
        }

        function mathMethod(node: TSESTree.Node): "max" | "min" | undefined {
            if (
                !isCallExpression(node) ||
                node.optional ||
                node.arguments.length !== 2 ||
                !isMemberExpression(node.callee) ||
                node.callee.optional ||
                node.callee.computed ||
                !isIdentifier(node.callee.object) ||
                node.callee.object.name !== "Math" ||
                !global(node.callee.object) ||
                !isIdentifier(node.callee.property)
            ) {
                return undefined;
            }

            const method = node.callee.property.name;

            return method === "min" || method === "max" ? method : undefined;
        }

        function checkClamp(node: TSESTree.CallExpression) {
            if (!methods.has("clamp")) {
                return;
            }

            const outer = mathMethod(node);

            if (outer == null) {
                return;
            }

            // Literal bounds have no side effects, so reordering them around the
            // value argument is safe. Dynamic bounds need a separate analysis.
            for (const index of [0, 1]) {
                const bound = node.arguments[index];
                const inner = node.arguments[1 - index];
                const outerBound = literalNumber(bound);

                if (
                    outerBound == null ||
                    !isCallExpression(inner) ||
                    mathMethod(inner) !== (outer === "min" ? "max" : "min")
                ) {
                    continue;
                }

                for (const innerIndex of [0, 1]) {
                    const innerBoundNode = inner.arguments[innerIndex];
                    const value = inner.arguments[1 - innerIndex];
                    const innerBound = literalNumber(innerBoundNode);

                    if (
                        innerBound == null ||
                        isSpreadElement(value) ||
                        !everyType(
                            typeOf(value),
                            (type) =>
                                type.isNumberLiteral() ||
                                checker.typeToString(type) === "number"
                        )
                    ) {
                        continue;
                    }

                    const lower = outer === "max" ? outerBound : innerBound;
                    const upper = outer === "min" ? outerBound : innerBound;

                    if (lower > upper) {
                        continue;
                    }

                    // Math.max(+0, -0) and Math.min(-0, +0) normalize zero,
                    // whereas Lodash clamp preserves an in-range value's sign.
                    let zeroSafe =
                        !Object.is(lower, 0) && !Object.is(upper, -0);
                    const raw = literalNumber(value);

                    if (!zeroSafe && raw != null) {
                        let clamped = raw <= upper ? raw : upper;

                        clamped = clamped >= lower ? clamped : lower;

                        const original =
                            outer === "max"
                                ? Math.max(lower, Math.min(upper, raw))
                                : Math.min(upper, Math.max(lower, raw));

                        zeroSafe = Object.is(clamped, original);
                    }

                    report(
                        node,
                        "clamp",
                        value,
                        zeroSafe,
                        false,
                        outer === "max"
                            ? [bound, innerBoundNode]
                            : [innerBoundNode, bound]
                    );

                    return;
                }
            }
        }

        const collections = collectionChecks(
            context,
            methods,
            options.module ?? "lodash"
        );

        function checkCall(node: TSESTree.CallExpression) {
            collections.checkCall(node);
            checkSort(node);
            checkUniqueFrom(node);
            checkRange(node);
            checkLast(node);
            checkCompact(node);
            checkClamp(node);
        }

        return {
            ArrayExpression: checkArray,
            BinaryExpression(node) {
                checkEmpty(node);
                checkTypeGuard(node);
            },
            CallExpression: checkCall,
            ForStatement: collections.checkChunk,
            MemberExpression: checkFirst,
        };
    },
    defaultOptions: [
        {
            methods: [...PREFER_LODASH_METHODS],
            module: "lodash",
        },
    ],
    meta: {
        docs: {
            description:
                "Prefer configurable Lodash helpers, with type-aware, behavior-preserving fixes.",
        },
        fixable: "code",
        hasSuggestions: true,
        messages: {
            preferLodash: "Prefer {{method}} from Lodash.{{review}}",
            reviewReplacement:
                "Replace with {{method}} after reviewing behavior.",
        },
        schema: [
            {
                additionalProperties: false,
                properties: {
                    methods: {
                        items: {
                            enum: [...PREFER_LODASH_METHODS],
                            type: "string",
                        },
                        type: "array",
                        uniqueItems: true,
                    },
                    module: { enum: ["lodash", "lodash-es"], type: "string" },
                },
                type: "object",
            },
        ],
        type: "suggestion",
    },
    name: RuleName.PreferLodash,
});

export { PREFER_LODASH_METHODS, preferLodash };
