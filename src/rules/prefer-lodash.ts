import type { TSESTree } from "@typescript-eslint/utils";
import type { RuleFixer } from "@typescript-eslint/utils/ts-eslint";
import type ts from "typescript";
import { ESLintUtils } from "@typescript-eslint/utils";
import isString from "lodash/isString";
import { RuleName } from "../enums/rule-name";
import { collectionChecks } from "../utils/lodash-collections";
import { lodashImports } from "../utils/lodash-import";
import {
    isArrowFunctionExpression,
    isFunctionExpression,
    isIdentifier,
    isLiteral,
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
    "preferLodash" | "reviewTypeGuard"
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

        function commentsRemoved(
            node: TSESTree.Node,
            kept: TSESTree.Node
        ): boolean {
            return source
                .getCommentsInside(node)
                .some(
                    (comment) =>
                        comment.range[0] < kept.range[0] ||
                        comment.range[1] > kept.range[1]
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
            extraArguments: TSESTree.Node[] = [],
            canSuggest = false
        ) {
            const fix = (fixer: RuleFixer) => {
                const imported = reference(method, node);
                const argument = [collection, ...extraArguments]
                    .map((node) => {
                        const text = source.getText(node);

                        return node.type === "SequenceExpression"
                            ? `(${text})`
                            : text;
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

            const preservesComments = !commentsRemoved(node, collection);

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
                                  messageId: "reviewTypeGuard",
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

            if (expression.type !== "MemberExpression" || expression.optional) {
                return;
            }

            const length = expression.computed
                ? expression.property.type === "Literal" &&
                  expression.property.value === "length"
                : expression.property.type === "Identifier" &&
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

        function ascending(
            comparator: TSESTree.CallExpressionArgument
        ): boolean {
            if (
                comparator.type !== "ArrowFunctionExpression" &&
                comparator.type !== "FunctionExpression"
            ) {
                return false;
            }

            if (comparator.async || comparator.generator) {
                return false;
            }

            const [left, right] = comparator.params;
            let { body } = comparator;

            if (
                body.type === "BlockStatement" &&
                body.body.length === 1 &&
                body.body[0].type === "ReturnStatement" &&
                body.body[0].argument != null
            ) {
                body = body.body[0].argument;
            }

            return (
                comparator.params.length === 2 &&
                left.type === "Identifier" &&
                right.type === "Identifier" &&
                body.type === "BinaryExpression" &&
                body.operator === "-" &&
                body.left.type === "Identifier" &&
                body.left.name === left.name &&
                body.right.type === "Identifier" &&
                body.right.name === right.name
            );
        }

        function finiteLiterals(collection: TSESTree.Expression): boolean {
            if (collection.type !== "ArrayExpression") {
                return false;
            }

            return collection.elements.every((element) => {
                if (element?.type === "Literal") {
                    return (
                        typeof element.value === "number" &&
                        Number.isFinite(element.value)
                    );
                }

                return (
                    element?.type === "UnaryExpression" &&
                    ["-", "+"].includes(element.operator) &&
                    element.argument.type === "Literal" &&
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
                callee.type !== "MemberExpression" ||
                callee.computed ||
                callee.optional ||
                callee.property.type !== "Identifier" ||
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
                collection.type === "ArrayExpression";
            const elementType = type.getNumberIndexType();
            const strings =
                elementType != null && everyType(elementType, string);
            const safeDefault = node.arguments.length === 0 && strings;
            const safeNumeric =
                node.arguments.length === 1 &&
                ascending(node.arguments[0]) &&
                finiteLiterals(collection);

            report(
                node,
                "sortBy",
                collection,
                fresh && (safeDefault || safeNumeric)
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
                node.type !== "NewExpression" ||
                node.callee.type !== "Identifier" ||
                node.callee.name !== "Set" ||
                !global(node.callee) ||
                node.arguments.length !== 1
            ) {
                return undefined;
            }

            const [input] = node.arguments;

            if (
                input.type === "SpreadElement" ||
                !everyType(typeOf(input), array)
            ) {
                return undefined;
            }

            return input;
        }

        function checkUniqueArray(node: TSESTree.ArrayExpression) {
            if (
                !methods.has("uniq") ||
                node.elements.length !== 1 ||
                node.elements[0]?.type !== "SpreadElement"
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
                callee.type !== "MemberExpression" ||
                callee.optional ||
                callee.computed ||
                callee.object.type !== "Identifier" ||
                callee.object.name !== "Array" ||
                !global(callee.object) ||
                callee.property.type !== "Identifier" ||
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
                callee.type !== "MemberExpression" ||
                callee.optional ||
                callee.computed ||
                callee.property.type !== "Identifier" ||
                callee.property.name !== "filter" ||
                predicate?.type !== "Identifier" ||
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

        function mathMethod(node: TSESTree.Node): "max" | "min" | undefined {
            if (
                node.type !== "CallExpression" ||
                node.optional ||
                node.arguments.length !== 2 ||
                node.callee.type !== "MemberExpression" ||
                node.callee.optional ||
                node.callee.computed ||
                node.callee.object.type !== "Identifier" ||
                node.callee.object.name !== "Math" ||
                !global(node.callee.object) ||
                node.callee.property.type !== "Identifier"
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
                    inner.type !== "CallExpression" ||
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
                        value.type === "SpreadElement" ||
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
            reviewTypeGuard:
                "Replace with {{method}} after reviewing behavior and TypeScript narrowing.",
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
