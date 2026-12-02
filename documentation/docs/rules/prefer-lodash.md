# Prefer Lodash

## Name

`prefer-lodash`

## Description

Prefer selected Lodash helpers over equivalent native patterns. This rule requires
TypeScript type information (`parserOptions.project` or `projectService`) so an
unrelated object with a `length` or `sort` member is not mistaken for an array.
It is opt-in and is not part of the recommended or strict configurations.

## Options

```json
{
    "collation/prefer-lodash": [
        "error",
        {
            "methods": [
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
                "isBoolean"
            ],
            "module": "lodash-es"
        }
    ]
}
```

-   `methods`: the preferences to enforce. Defaults to all methods shown above.
    An empty list disables all preferences.
-   `module`: `"lodash"` (default) or `"lodash-es"`. The project must install the
    selected package and its types. The rule does not change dependencies.

The `prefer-lodash` preset enables all preferences at warning severity with the
default module, following the plugin's existing legacy preset format. Flat config
users can register the plugin and enable the rule directly:

```js
import collation from "eslint-plugin-collation";
import tseslint from "typescript-eslint";

export default [
    {
        files: ["**/*.ts", "**/*.tsx"],
        languageOptions: {
            parser: tseslint.parser,
            parserOptions: { projectService: true },
        },
        plugins: { collation },
        rules: {
            "collation/prefer-lodash": [
                "error",
                {
                    methods: [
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
                    ],
                    module: "lodash-es",
                },
            ],
        },
    },
];
```

## Type guards

The rule recognizes equality and inequality comparisons of a `typeof` expression
with `"number"`, `"string"`, `"function"`, or `"boolean"`, in either operand order.
Inequality comparisons use a negated Lodash call.

```ts
declare const value: number | string | boolean;
typeof value === "number"; // isNumber(value)
"string" !== typeof value; // !isString(value)
typeof value === "boolean"; // isBoolean(value)
typeof (() => {}) === "function"; // isFunction(() => {})
```

Autofixes apply when TypeScript establishes that the operand is primitive, or for
`isFunction` when the operand is an inline function or arrow expression. Other
comparisons offer a suggestion fix for manual review, including the required import.
Suggestions are withheld when the replacement would remove comments. Lodash accepts boxed numbers, strings,
and booleans, and its function classification and TypeScript narrowing can
differ from `typeof`. Checks on undeclared identifiers are skipped because
`typeof` can read them safely.

## Empty collections

For known arrays, readonly arrays, tuples and strings, the rule autofixes emptiness
checks and their nonempty equivalents, including reversed comparisons:

```ts
items.length === 0; // isEmpty(items)
items.length < 1; // isEmpty(items)
items.length <= 0; // isEmpty(items)
0 === items.length; // isEmpty(items)
items.length !== 0; // !isEmpty(items)
items.length > 0; // !isEmpty(items)
items.length >= 1; // !isEmpty(items)
```

Checks with other bounds (`length === 1`, `length < 0`, `length > 1`) retain their
original meaning and are not reported. Optional chaining, `any`, unknown and custom
length-bearing objects are not rewritten. For example, `items?.length === 0` is
false when `items` is undefined, whereas `isEmpty(items)` would be true.

For primitive strings, the rule also autofixes equality and inequality comparisons
with an empty string literal. The replacement returns a boolean and can remove
TypeScript's literal narrowing from the original comparison.

```ts
text === ""; // isEmpty(text)
"" !== text; // !isEmpty(text)
```

## Sorting

Array `.sort()` and `.toSorted()` calls are reported. Autofixes are deliberately
limited to equivalent cases that do not remove a mutation, change ordering, drop
comments or discard comparator side effects:

```ts
[...names].sort(); // sortBy([...names]), when names are strings
names.toSorted(); // sortBy(names), when names are strings
[3, -1, 2].sort((a, b) => a - b); // sortBy([3, -1, 2])
```

The following require manual review and are reported without an autofix:

```ts
names.sort(); // mutates names
[2, 10].sort(); // native default sorts lexicographically
values.sort((a, b) => a - b); // mutation; numbers may also contain NaN
[...names].sort((a, b) => a.localeCompare(b)); // locale ordering
[3, 2].sort((a, b) => b - a); // descending ordering
```

Do not pass a sort comparator to `sortBy`: its second argument is an iteratee,
not a comparator. A property comparison such as `a.time - b.time` usually becomes
`sortBy(values, value => value.time)` after reviewing mutation and value semantics.
Use an appropriate descending sort (such as `orderBy`) when needed.

Suggestion fixes are available for default sorts and ascending subtraction
comparators, including matching property paths such as `a.position.time - b.position.time`. Property comparisons become iteratees, so `events.sort((a, b) => a.time - b.time)` offers `sortBy(events, (a) => a.time)`. Descending, locale,
async, and arbitrary comparators still require a manual rewrite.

## Unique arrays

Known arrays, readonly arrays and tuples can be deduplicated with `uniq`:

```ts
[...new Set(items)]; // uniq(items)
Array.from(new Set(items)); // uniq(items)
```

The rule does not replace a retained `Set`, arbitrary iterables, strings, custom
`Set`/`Array` bindings, or `Array.from(new Set(...))` calls with a mapping function. These have
different result or iteration semantics.

## Numeric ranges

The rule prefers `range` when an `Array.from` or `.map()` call generates numbers
from the index of an array of a given length. Mappers can return the index
directly, add or subtract an integer literal, or multiply by a nonzero integer
literal. The replacement must keep all arithmetic within the safe integer range.

```ts
Array.from({ length: 4 }, (_, index) => index); // range(4)
Array.from({ length: 4 }).map((_, index) => index); // range(4)
Array.from({ length: 4 }, (_, index) => index + 1); // range(1, 5)
Array.from({ length: 4 }, (_, index) => 5 - index); // range(5, 1, -1)
Array.from(Array(4), (_, index) => index); // range(4)
[...Array(4).keys()]; // range(4)
Array.from(new Array(4).keys()); // range(4)
Array(4)
    .fill(0)
    .map((_, index) => index); // range(4)
[...Array(4)].map((_, index) => index * 2); // range(0, 8, 2)
```

Autofixes apply to known nonnegative integer lengths within JavaScript's array
length limit, including array and string lengths. For a general `number`, the
rule offers a suggestion for manual review. Negative lengths produce an empty
array with `Array.from` and a descending sequence with `range`. Fractional
lengths round down with `Array.from` and up with `range` for positive values.
The `Array` constructor throws for negative or fractional numeric lengths.

Other arrow mappers that use only the index offer a `range(length).map(...)`
suggestion. The suggestion keeps the mapper body, including its index
arithmetic, and calls out the additional array allocation.

## First and last elements

For known arrays, readonly arrays and tuples, the rule prefers `first` for reads
at index zero and `last` for reads at the final index.

```ts
items[0]; // first(items)
items.at(0); // first(items)
items.at(-1); // last(items)
items[items.length - 1]; // last(items)
items.slice(-1)[0]; // last(items)
```

`.at(0)` and `.at(-1)` support autofixes, including terminal optional reads such
as `items?.at(-1)`. Indexed reads support autofixes when the result is discarded
or the replacement preserves the surrounding type and narrowing, for example
`items[0] ?? ""` for a string array. Other indexed reads offer a suggestion
for manual review. This includes
`items[items.length - 1]` when the array might be empty, since the original
expression can read a custom `"-1"` property. Indexed writes, deletes, and calls
such as `items[0]()` keep their native behavior.

## Truthy filtering

For known arrays, `.filter(Boolean)` becomes `compact(items)`. This removes every
falsy value, including `0`, `false`, empty strings, `null`, `undefined`, and `NaN`.
It does not mean “remove nullish values only.” Typed arrays, optional calls,
shadowed `Boolean` bindings and extra filter arguments are left unchanged.

```ts
items.filter(Boolean); // compact(items)
```

## Numeric bounds

Nested `Math.max`/`Math.min` expressions with ordered finite numeric literal bounds
and a known numeric value are recognized in either argument order:

```ts
Math.max(-10, Math.min(10, value)); // clamp(value, -10, 10)
Math.min(10, Math.max(-10, value)); // clamp(value, -10, 10)
```

Fixes preserve a single evaluation of the value. Dynamic or reversed bounds,
non-numeric values, shadowed `Math`, and calls with extra arguments are not
rewritten. The rule also checks signed zero: a positive-zero lower bound or a
negative-zero upper bound can normalize the value's zero sign in native Math,
whereas Lodash preserves an in-range zero's sign. Those cases are reported without
an autofix unless a literal value establishes that the result is identical.

```ts
Math.max(0, Math.min(100, value)); // reported; review signed-zero semantics
Math.max(0, Math.min(100, 50)); // clamp(50, 0, 100)
```

## Numeric totals

`sum` recognizes two-parameter addition reducers with a positive-zero seed.
`sumBy` recognizes numeric projections such as `total + item.amount` and
`total + value * value`. Other seeds, omitted seeds, string concatenation,
BigInt, callbacks with index parameters, and reducers with extra statements are
left unchanged.

```ts
[1, 2, 3].reduce((total, value) => total + value, 0); // sum([1, 2, 3])
[{ amount: 2 }].reduce((total, item) => total + item.amount, 0);
// sumBy([{ amount: 2 }], (item) => item.amount)
```

Autofixes require evidence that removing the initial `0 + firstValue` does not
change signed zero: known numeric literals are compared directly, and nonzero
numeric literal types are also supported. General numeric arrays are reported
for review because `sum([-0])` is `-0`, while the zero-seeded native reducer returns
`+0`.

`sumBy` additionally requires a supported pure projection and a dense collection,
such as a direct array literal or a private, unmodified constant array. Native
reduce skips array holes; Lodash iterates them, so a property projection could
otherwise run against an undefined value. Side-effecting projections are reported
without an autofix.

## Batches

The rule recognizes this canonical batch loop:

```ts
const items = [1, 2, 3];
for (let offset = 0; offset < items.length; offset += 2) {
    const batch = items.slice(offset, offset + 2);
    consume(batch);
}
```

It can become:

```ts
const items = [1, 2, 3];
for (const batch of chunk(items, 2)) {
    consume(batch);
}
```

An autofix requires a positive integer literal step (or a constant initialized to
one), a private dense array literal that is referenced only by this loop's length
and slice operations, no further use of the offset, and no direct eval. The body,
including await, break, continue and comments after the batch declaration, is
preserved. An explicitly annotated batch binding is left for manual review.

Loops over caller-owned arrays, mutable/unknown step sizes, aliases, array mutation,
sparse arrays or an offset used by the body are reported without autofixes. This
matters because `chunk` takes a snapshot and allocates all batches before the body
runs, whereas the indexed loop slices each batch as it reaches it.

## Grouped collections

The rule recognizes reducers that initialize an empty object, append the current
item with `(groups[item.key] ??= []).push(item)` (or `||=`), and return the same
accumulator:

```ts
[{ kind: "kick" }].reduce((groups, item) => {
    (groups[item.kind] ??= []).push(item);
    return groups;
}, {} as Record<string, { kind: string }[]>);
// groupBy([{ kind: "kick" }], (item) => item.kind)
```

Autofixes require a dense collection, a supported pure key projection, and keys
known not to collide with Object.prototype properties. General string keys,
`__proto__`, `constructor`, sparse/unknown arrays and comments that would be lost
are reported for review.

Native `Object.groupBy` and `Map.groupBy` calls and the common Map/forEach pattern
`groups.set(key, [...(groups.get(key) ?? []), item])` are also reported, but never
silently converted: native Object grouping uses a null prototype, and Map grouping
returns a Map rather than Lodash's plain object. Iteration and key semantics need
manual review.

## Imports and fix safety

When a complete replacement is available but behavioral equivalence cannot be
proven, the rule offers an IDE suggestion instead of an automatic fix. This
includes type guards, supported sorts, signed-zero-sensitive clamps and sums,
grouping reducers, native grouping calls, and supported batch loops. Suggestions
include the required Lodash import and require manual review of the diagnostic's
behavior warning.

Suggestions are withheld when a rewrite would discard comments, leave references
to removed bindings, or require a larger rewrite that the rule cannot construct.
For example, Map/forEach grouping patterns and batch loops that still use the
offset remain diagnostic-only.

Fixes reuse visible named aliases, namespace/default imports and method subpath
imports. Otherwise they add a named import from the configured module, avoiding
local-name collisions and shadowed bindings. Existing import specifiers and module
directives (such as `"use client"`) are preserved. Multiple fixes converge through
ESLint's normal fix passes; import ordering can be handled by the project's usual
sorting rules.

A fix is withheld when it would remove a comment outside the preserved collection
expression. The rule does not equate arbitrary length-bearing objects or nullable
values with Lodash's broader emptiness semantics.
