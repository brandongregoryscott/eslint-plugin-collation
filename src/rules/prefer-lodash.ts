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
    isReturnStatement,
    isSequenceExpression,
    isSpreadElement,
    isUnaryExpression,
} from "../utils/node-utils";
import { createRule } from "../utils/rule-utils";

const PREFER_LODASH_METHODS = [
    "isEmpty",
    "sortBy",
    "uniq",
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

        const boxedPrimitiveReview =
            " Review boxed values before replacing this typeof check.";
        const reviews: Partial<Record<Method, string>> = {
            clamp: " Review signed-zero behavior before replacing this clamp.",
            isBoolean: boxedPrimitiveReview,
            isFunction:
                " Review function classification and TypeScript narrowing before replacing this typeof check.",
            isNumber: boxedPrimitiveReview,
            isString: boxedPrimitiveReview,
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

            const length = expression.computed
                ? isLiteral(expression.property) &&
                  expression.property.value === "length"
                : isIdentifier(expression.property) &&
                  expression.property.name === "length";

            if (
                !length ||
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

        function checkUniqueArray(node: TSESTree.ArrayExpression) {
            if (
                !methods.has("uniq") ||
                node.elements.length !== 1 ||
                !isSpreadElement(node.elements[0])
            ) {
                return;
            }

            const input = setInput(node.elements[0].argument);

            if (input != null) {
                report(node, "uniq", input, true);
            }
        }

        function checkUniqueFrom(node: TSESTree.CallExpression) {
            const { callee } = node;

            if (
                !methods.has("uniq") ||
                node.optional ||
                node.arguments.length !== 1 ||
                !isMemberExpression(callee) ||
                callee.optional ||
                callee.computed ||
                !isIdentifier(callee.object) ||
                callee.object.name !== "Array" ||
                !global(callee.object) ||
                !isIdentifier(callee.property) ||
                callee.property.name !== "from"
            ) {
                return;
            }

            const input = setInput(node.arguments[0]);

            if (input != null) {
                report(node, "uniq", input, true);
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
            checkCompact(node);
            checkClamp(node);
        }

        return {
            ArrayExpression: checkUniqueArray,
            BinaryExpression(node) {
                checkEmpty(node);
                checkTypeGuard(node);
            },
            CallExpression: checkCall,
            ForStatement: collections.checkChunk,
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
