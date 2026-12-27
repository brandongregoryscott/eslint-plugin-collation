# No Array Test Cases

## Name

`no-array-test-cases` [(Source)](https://github.com/brandongregoryscott/eslint-plugin-collation/blob/main/src/rules/no-array-test-cases.ts)

## Description

Requires the cases passed to `each` and `for` to be objects, so every value has a name. It checks `describe`, `it`, `suite` and `test` in Vitest and Jest, including modified forms such as `it.only.each`.

Single values such as `it.each(["a", "b"])` and template tables are allowed. Tables declared as a `const` in the same file are checked too. Tables that are imported or built at run time, such as with `map`, are not.

There is no automatic fix, because the names of the properties are up to you.

## Example

The rule reports this table.

```ts
it.each([
    ["KATSEYE", "katseye"],
    ["Beyoncé", "beyonce"],
])("turns %s into %s", (name, slug) => {
    expect(createSlug(name)).toBe(slug);
});
```

Name each value instead. Test titles can use the names too.

```ts
it.each([
    { name: "KATSEYE", slug: "katseye" },
    { name: "Beyoncé", slug: "beyonce" },
])("turns $name into $slug", ({ name, slug }) => {
    expect(createSlug(name)).toBe(slug);
});
```
