# Prefer Lodash

[View rule source](https://github.com/brandongregoryscott/eslint-plugin-collation/blob/main/src/rules/prefer-lodash.ts)

## Name

`prefer-lodash`

## Description

Prefers Lodash helpers for common operations like checking for empty collections, sorting, and grouping. The rule requires TypeScript type information through `parserOptions.project` or `parserOptions.projectService`.

## Options

`methods` selects which helpers to enforce. By default, the rule enables `isEmpty`, `sortBy`, `uniq`, `range`, `first`, `last`, `clamp`, `compact`, `sum`, `sumBy`, `chunk`, `groupBy`, `isNumber`, `isString`, `isFunction`, and `isBoolean`.

`module` sets the package used for new imports. It defaults to `"lodash"` and also accepts `"lodash-es"`.

```json
{
    "collation/prefer-lodash": [
        "error",
        { "methods": ["isEmpty", "uniq"], "module": "lodash-es" }
    ]
}
```

## Examples

```ts
items.length === 0; // isEmpty(items)
[...new Set(items)]; // uniq(items)
Array.from({ length: 4 }, (_, index) => index); // range(4)
items.filter(Boolean); // compact(items)
```

## Notes

The rule offers editor suggestions when a replacement needs review. For example, replacing an in-place array sort with `sortBy` changes whether the original array is mutated.
