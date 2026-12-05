import type { TSESTree } from "@typescript-eslint/utils";
import type { RuleFixer } from "@typescript-eslint/utils/ts-eslint";
import type ts from "typescript";
import { AST_NODE_TYPES, ESLintUtils } from "@typescript-eslint/utils";
import first from "lodash/first";
import isEmpty from "lodash/isEmpty";
import isNumber from "lodash/isNumber";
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
    isChainExpression,
    isExpressionStatement,
    isFunctionExpression,
    isIdentifier,
    isLiteral,
    isLogicalExpression,
    isMemberExpression,
    isNewExpression,
    isObjectExpression,
    isProperty,
    isReturnStatement,
    isSequenceExpression,
    isSpreadElement,
    isTSNonNullExpression,
    isUnaryExpression,
    isVariableDeclarator,
} from "../utils/node-utils";
import { createRule } from "../utils/rule-utils";

type Method = typeof PREFER_LODASH_METHODS[number];

type PreservedText = { node: TSESTree.Node; text: string };

type LodashArgument = PreservedText | string | TSESTree.Node;

type IndexSequence = {
    callback?: TSESTree.CallExpressionArgument;
    start: number;
    step: number;
};

type RangeMapping = { mapper: PreservedText } | IndexSequence;

type PreferLodashOptions = {
    methods?: Method[];
    module?: "lodash-es" | "lodash";
};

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

const MAX_ARRAY_LENGTH = 0xffffffff;

const ZERO_BASED_RANGE: IndexSequence = { start: 0, step: 1 };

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
    create(context, ruleOptions) {
        const [options] = ruleOptions;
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

        function propertyName(
            key: TSESTree.Node,
            computed: boolean,
            name: string
        ): boolean {
            return (
                (!computed && isIdentifier(key) && key.name === name) ||
                (isLiteral(key) && key.value === name)
            );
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
            last: " Review empty arrays, receiver evaluation and TypeScript's element type before replacing this index.",
            range: " Verify the length is a nonnegative integer within the array length limit.",
            sortBy: " Preserve comparator ordering and mutation when replacing this sort.",
        };

        function reviewFor(method: Method, mapper?: PreservedText): string {
            return mapper == null
                ? reviews[method] ?? ""
                : " Review the length and the extra array allocated before mapping.";
        }

        function report(
            node: TSESTree.Node,
            method: Method,
            collection: LodashArgument,
            canFix: boolean,
            negate = false,
            extraArguments: LodashArgument[] = [],
            canSuggest = true,
            mapper?: PreservedText
        ) {
            const args = [collection, ...extraArguments];

            const fix = (fixer: RuleFixer) => {
                const imported = reference(method, node);
                const argument = args
                    .map((argument) => {
                        if (isString(argument)) {
                            return argument;
                        }

                        if ("text" in argument) {
                            return argument.text;
                        }

                        const text = source.getText(argument);

                        return isSequenceExpression(argument)
                            ? `(${text})`
                            : text;
                    })
                    .join(", ");
                const call = `${negate ? "!" : ""}${
                    imported.expression
                }(${argument})`;
                const expression =
                    mapper == null ? call : `${call}.map(${mapper.text})`;
                const fixes = [fixer.replaceText(node, expression)];

                if (imported.fix != null) {
                    fixes.push(imported.fix(fixer));
                }

                return fixes;
            };

            const kept = args.flatMap((argument) =>
                isString(argument)
                    ? []
                    : ["node" in argument ? argument.node : argument]
            );

            if (mapper != null) {
                kept.push(mapper.node);
            }

            const preservesComments = source
                .getCommentsInside(node)
                .every(({ range: [commentStart, commentEnd] }) =>
                    kept.some(
                        ({ range: [argumentStart, argumentEnd] }) =>
                            commentStart >= argumentStart &&
                            commentEnd <= argumentEnd
                    )
                );

            context.report({
                data: {
                    method,
                    review: canFix ? "" : reviewFor(method, mapper),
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
                !propertyName(
                    expression.property,
                    expression.computed,
                    "length"
                ) ||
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

            if (isBlockStatement(body) && body.body.length === 1) {
                const statement = first(body.body);

                if (
                    isReturnStatement(statement) &&
                    statement.argument != null
                ) {
                    body = statement.argument;
                }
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

            return collection.elements.every(
                (element) => element != null && literalNumber(element) != null
            );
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
            const safeDefault = isEmpty(node.arguments) && strings;
            const [comparator] = node.arguments;
            const iteratee =
                node.arguments.length === 1
                    ? sortIteratee(comparator)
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
                iteratee != null && !isEmpty(iteratee) ? [iteratee] : [],
                isEmpty(node.arguments) || iteratee != null
            );
        }

        function global(identifier: TSESTree.Identifier): boolean {
            let scope: null | ReturnType<typeof source.getScope> =
                source.getScope(identifier);

            while (scope != null) {
                const variable = scope.set.get(identifier.name);

                if (variable != null) {
                    return isEmpty(variable.defs);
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
            name: string,
            optionalReceiver = false
        ): TSESTree.MemberExpression | undefined {
            if (!isCallExpression(node) || node.optional) {
                return undefined;
            }

            const { callee } = node;

            return isMemberExpression(callee) &&
                (!callee.optional || optionalReceiver) &&
                propertyName(callee.property, callee.computed, name)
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

            const [argument] = node.arguments;
            const input = setInput(argument);

            if (input != null) {
                report(node, "uniq", input, true);
            }
        }

        function indexSequence(
            callback: TSESTree.CallExpressionArgument
        ): IndexSequence | undefined {
            if (
                (!isArrowFunctionExpression(callback) &&
                    !isFunctionExpression(callback)) ||
                callback.async ||
                callback.generator ||
                callback.returnType != null
            ) {
                return undefined;
            }

            const [value, index] = callback.params;
            let { body } = callback;

            if (isBlockStatement(body)) {
                const [statement] = body.body;

                if (body.body.length !== 1 || !isReturnStatement(statement)) {
                    return undefined;
                }

                body = statement.argument ?? body;
            }

            if (
                callback.params.length !== 2 ||
                !isIdentifier(value) ||
                value.name === "this" ||
                !isIdentifier(index) ||
                index.typeAnnotation != null
            ) {
                return undefined;
            }

            const isIndex = (node: TSESTree.Node) =>
                isIdentifier(node) && node.name === index.name;

            if (isIndex(body)) {
                return ZERO_BASED_RANGE;
            }

            if (!isBinaryExpression(body)) {
                return undefined;
            }

            const indexOnLeft = isIndex(body.left);
            const indexOnRight = isIndex(body.right);

            if (indexOnLeft === indexOnRight) {
                return undefined;
            }

            const valueOfOperand = literalNumber(
                indexOnLeft ? body.right : body.left
            );

            if (
                valueOfOperand == null ||
                !Number.isSafeInteger(valueOfOperand)
            ) {
                return undefined;
            }

            switch (body.operator) {
                case "-":
                    return indexOnLeft
                        ? { start: 0 - valueOfOperand, step: 1 }
                        : { start: valueOfOperand, step: -1 };
                case "*":
                    return valueOfOperand === 0
                        ? undefined
                        : { start: 0 * valueOfOperand, step: valueOfOperand };
                case "+":
                    return { start: 0 + valueOfOperand, step: 1 };
                default:
                    return undefined;
            }
        }

        function rangeMapping(
            callback: TSESTree.CallExpressionArgument
        ): RangeMapping | undefined {
            const sequence = indexSequence(callback);

            if (sequence != null) {
                return { ...sequence, callback };
            }

            return mappedIndex(callback);
        }

        function mappedIndex(
            callback: TSESTree.CallExpressionArgument
        ): { mapper: PreservedText } | undefined {
            if (
                !isArrowFunctionExpression(callback) ||
                callback.params.length !== 2
            ) {
                return undefined;
            }

            const [value, index] = callback.params;

            if (
                !isIdentifier(value) ||
                !isIdentifier(index) ||
                index.typeAnnotation != null
            ) {
                return undefined;
            }

            const variables = source.getDeclaredVariables(callback);
            const unused = variables.find((variable) =>
                variable.identifiers.includes(value)
            );
            const usedIndex = variables.find((variable) =>
                variable.identifiers.includes(index)
            );
            const readsEval = source
                .getScope(callback)
                .through.some(({ identifier }) => identifier.name === "eval");
            const [valueStart] = value.range;
            const [indexStart] = index.range;
            const [callbackStart, callbackEnd] = callback.range;
            const removesComment = source
                .getCommentsInside(callback)
                .some(
                    ({ range: [start, end] }) =>
                        start >= valueStart && end <= indexStart
                );

            if (
                unused == null ||
                !isEmpty(unused.references) ||
                usedIndex == null ||
                isEmpty(usedIndex.references) ||
                readsEval ||
                removesComment
            ) {
                return undefined;
            }

            const prefix = source.text.slice(callbackStart, valueStart);
            const suffix = source.text.slice(indexStart, callbackEnd);

            return { mapper: { node: callback, text: prefix + suffix } };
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

                if (node.arguments.length === 2) {
                    const sequence = rangeMapping(second);

                    if (sequence != null) {
                        checkRangeFrom(node, first, sequence);
                    }
                }

                return;
            }

            const collection = memberCall(node, "map")?.object;

            if (collection == null || node.arguments.length !== 1) {
                return;
            }

            const sequence = rangeMapping(first);

            if (sequence == null) {
                return;
            }

            if (isArrayExpression(collection)) {
                const [element] = collection.elements;
                const length =
                    collection.elements.length === 1 && isSpreadElement(element)
                        ? arrayConstructorLength(element.argument)
                        : undefined;

                if (length != null) {
                    reportRange(node, length, sequence);
                }

                return;
            }

            if (
                !isCallExpression(collection) ||
                collection.typeArguments != null
            ) {
                return;
            }

            const [argument] = collection.arguments;

            if (collection.arguments.length === 1 && arrayFrom(collection)) {
                checkRangeFrom(node, argument, sequence);

                return;
            }

            const fill = memberCall(collection, "fill");

            if (
                fill != null &&
                (isEmpty(collection.arguments) ||
                    (collection.arguments.length === 1 &&
                        (isLiteral(argument) ||
                            literalNumber(argument) != null)))
            ) {
                const length = arrayConstructorLength(fill.object);

                if (length != null) {
                    reportRange(node, length, sequence);
                }
            }
        }

        function checkRangeFrom(
            node: TSESTree.CallExpression,
            input: TSESTree.CallExpressionArgument,
            sequence: RangeMapping
        ) {
            const length = arrayConstructorLength(input);

            if (length != null) {
                reportRange(node, length, sequence);

                return;
            }

            if (!isObjectExpression(input) || input.properties.length !== 1) {
                return;
            }

            const [property] = input.properties;

            if (
                !isProperty(property) ||
                property.kind !== "init" ||
                property.method ||
                !propertyName(property.key, property.computed, "length")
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
                sequence,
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
                !isEmpty(iterator.arguments) ||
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
            sequence: RangeMapping = ZERO_BASED_RANGE,
            type = typeOf(length)
        ) {
            const literal = literalNumber(length);

            const validLength = (value: number) =>
                Number.isInteger(value) &&
                value >= 0 &&
                value <= MAX_ARRAY_LENGTH;

            if (literal != null) {
                if (validLength(literal)) {
                    reportSequence(node, length, sequence, literal, true);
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
                propertyName(length.property, length.computed, "length") &&
                everyType(
                    typeOf(length.object),
                    (part) => array(part) || string(part)
                );

            reportSequence(
                node,
                length,
                sequence,
                undefined,
                knownLength || arrayOrStringLength
            );
        }

        function reportSequence(
            node: TSESTree.Node,
            length: TSESTree.Node,
            mapping: RangeMapping,
            literal: number | undefined,
            canFix: boolean
        ) {
            if ("mapper" in mapping) {
                report(
                    node,
                    "range",
                    length,
                    false,
                    false,
                    [],
                    true,
                    mapping.mapper
                );

                return;
            }

            const { start, step } = mapping;

            if (Object.is(start, 0) && step === 1) {
                report(node, "range", length, canFix);

                return;
            }

            // Range adds the step repeatedly. Bound the product and the end
            // so both the mapper and range use exact integer arithmetic.
            if (
                Math.abs(start) +
                    (literal ?? MAX_ARRAY_LENGTH) * Math.abs(step) >
                Number.MAX_SAFE_INTEGER
            ) {
                const fallback =
                    mapping.callback == null
                        ? undefined
                        : mappedIndex(mapping.callback);

                if (fallback != null) {
                    report(
                        node,
                        "range",
                        length,
                        false,
                        false,
                        [],
                        true,
                        fallback.mapper
                    );
                }

                return;
            }

            const startText = Object.is(start, -0) ? "-0" : String(start);
            const lengthText = source.getText(length);
            const count =
                isIdentifier(length) || isMemberExpression(length)
                    ? lengthText
                    : `(${lengthText})`;
            const magnitude =
                Math.abs(step) === 1 ? count : `${count} * ${Math.abs(step)}`;
            const computedEnd =
                start === 0 && step > 0
                    ? magnitude
                    : `${startText} ${step < 0 ? "-" : "+"} ${magnitude}`;
            const endText =
                literal != null && isEmpty(source.getCommentsInside(length))
                    ? String(start + literal * step)
                    : computedEnd;

            report(node, "range", startText, canFix, false, [
                { node: length, text: endText },
                ...(step === 1 ? [] : [String(step)]),
            ]);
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
                node.type === AST_NODE_TYPES.TSInstantiationExpression
            ) {
                return hasOptionalReceiver(node.expression);
            }

            return isChainExpression(node);
        }

        function indexRead(node: TSESTree.Node): boolean {
            const { parent } = node;

            switch (parent?.type) {
                case AST_NODE_TYPES.ArrayPattern:
                case AST_NODE_TYPES.ChainExpression:
                case AST_NODE_TYPES.ObjectPattern:
                case AST_NODE_TYPES.RestElement:
                case AST_NODE_TYPES.TSAsExpression:
                case AST_NODE_TYPES.TSInstantiationExpression:
                case AST_NODE_TYPES.TSNonNullExpression:
                case AST_NODE_TYPES.TSSatisfiesExpression:
                case AST_NODE_TYPES.TSTypeAssertion:
                    return indexRead(parent);
                case AST_NODE_TYPES.AssignmentExpression:
                case AST_NODE_TYPES.ForInStatement:
                case AST_NODE_TYPES.ForOfStatement:
                    return parent.left !== node;
                case AST_NODE_TYPES.AssignmentPattern:
                    return parent.left !== node || indexRead(parent);
                case AST_NODE_TYPES.CallExpression:
                case AST_NODE_TYPES.NewExpression:
                    return parent.callee !== node;
                case AST_NODE_TYPES.Property:
                    return (
                        parent.value !== node ||
                        parent.parent?.type !== AST_NODE_TYPES.ObjectPattern ||
                        indexRead(parent)
                    );
                case AST_NODE_TYPES.TaggedTemplateExpression:
                    return parent.tag !== node;
                case AST_NODE_TYPES.UnaryExpression:
                    return parent.operator !== "delete";
                case AST_NODE_TYPES.UpdateExpression:
                    return false;
                default:
                    return true;
            }
        }

        function checkIndexedElement(node: TSESTree.MemberExpression) {
            if (
                !node.computed ||
                (!methods.has("first") && !methods.has("last")) ||
                node.object.type === AST_NODE_TYPES.Super ||
                !supportedReceiver(node, node.object, node.optional) ||
                !indexRead(node)
            ) {
                return;
            }

            const { object, property } = node;
            const zero =
                literalNumber(property) === 0 ||
                (isLiteral(property) && property.value === "0");

            if (zero) {
                const slice = memberCall(object, "slice");

                if (
                    slice != null &&
                    slice.object.type !== AST_NODE_TYPES.Super &&
                    isCallExpression(object)
                ) {
                    const [start, end] = object.arguments;
                    const sliceFirst =
                        object.arguments.length === 2 &&
                        literalNumber(start) === 0 &&
                        literalNumber(end) === 1;
                    const sliceLast =
                        object.arguments.length === 1 &&
                        literalNumber(start) === -1;
                    const method = sliceLast ? "last" : "first";

                    if (
                        (sliceFirst || sliceLast) &&
                        methods.has(method) &&
                        everyType(typeOf(slice.object), array)
                    ) {
                        reportIndexed(node, method, slice.object, true);

                        return;
                    }
                }

                if (methods.has("first")) {
                    reportIndexed(node, "first", object, true);
                }

                return;
            }

            if (
                !methods.has("last") ||
                !isBinaryExpression(property) ||
                property.operator !== "-" ||
                literalNumber(property.right) !== 1 ||
                !isMemberExpression(property.left) ||
                property.left.optional ||
                !propertyName(
                    property.left.property,
                    property.left.computed,
                    "length"
                )
            ) {
                return;
            }

            const lengthReceiver = property.left.object;
            const sameBinding =
                isIdentifier(object) &&
                isIdentifier(lengthReceiver) &&
                object.name === lengthReceiver.name;

            if (
                sameBinding ||
                (isMemberExpression(object) &&
                    isMemberExpression(lengthReceiver) &&
                    source.getText(object) === source.getText(lengthReceiver))
            ) {
                const nonempty =
                    sameBinding &&
                    everyType(
                        typeOf(object),
                        (part) =>
                            (node.optional && isNullish(part)) ||
                            (checker.isTupleType(part) &&
                                (part as ts.TupleTypeReference).target
                                    .minLength > 0)
                    );

                reportIndexed(node, "last", object, nonempty);
            }
        }

        function reportIndexed(
            node: TSESTree.MemberExpression,
            method: "first" | "last",
            receiver: TSESTree.Expression,
            safeRead: boolean
        ) {
            const type = typeOf(receiver);

            const optionalNull = (part: ts.Type) =>
                node.optional && isNullish(part);

            if (!everyType(type, (part) => array(part) || optionalNull(part))) {
                return;
            }

            const expression = isChainExpression(node.parent)
                ? node.parent
                : node;
            const { parent } = expression;
            const discarded =
                isExpressionStatement(parent) ||
                (isUnaryExpression(parent) && parent.operator === "void");
            const initializer =
                isVariableDeclarator(parent) && isIdentifier(parent.id);
            const indexed = typeOf(expression);

            const accepts = (type: ts.Type) =>
                checker.isTypeAssignableTo(type, indexed);

            // A repeated property read can participate in control-flow narrowing.
            const isolated =
                initializer ||
                isReturnStatement(parent) ||
                (isArrowFunctionExpression(parent) &&
                    parent.body === expression) ||
                isArrayExpression(node.object) ||
                isCallExpression(node.object) ||
                isNewExpression(node.object);
            const fallback =
                isLogicalExpression(parent) &&
                parent.operator === "??" &&
                parent.left === expression &&
                isLiteral(parent.right) &&
                accepts(typeOf(parent.right));
            const typeCompatible = everyType(type, (part) => {
                if (optionalNull(part)) {
                    return true;
                }

                const element = part.getNumberIndexType();

                return element != null && accepts(element);
            });
            const canFix =
                safeRead &&
                (discarded ||
                    (typeCompatible &&
                        (fallback ||
                            (isolated &&
                                accepts(checker.getUndefinedType())))));

            report(node, method, receiver, canFix);
        }

        function isNullish(type: ts.Type): boolean {
            return (
                type === checker.getNullType() ||
                type === checker.getUndefinedType()
            );
        }

        function supportedReceiver(
            node: TSESTree.Node,
            object: TSESTree.Node,
            optional: boolean
        ): boolean {
            return (
                (!optional || isChainExpression(node.parent)) &&
                !hasOptionalReceiver(object)
            );
        }

        function checkAt(node: TSESTree.CallExpression) {
            if (
                (!methods.has("first") && !methods.has("last")) ||
                node.arguments.length !== 1 ||
                node.typeArguments != null
            ) {
                return;
            }

            const at = memberCall(node, "at", true);
            const [index] = node.arguments;
            const position = literalNumber(index);

            if (
                at != null &&
                at.object.type !== AST_NODE_TYPES.Super &&
                (position === 0 || position === -1) &&
                supportedReceiver(node, at.object, at.optional) &&
                everyType(
                    typeOf(at.object),
                    (part) => array(part) || (at.optional && isNullish(part))
                )
            ) {
                const method = position === 0 ? "first" : "last";

                if (methods.has(method)) {
                    report(node, method, at.object, true);
                }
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
            checkAt(node);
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
            MemberExpression: checkIndexedElement,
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
