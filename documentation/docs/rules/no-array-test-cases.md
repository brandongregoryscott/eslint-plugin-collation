# No Array Test Cases

## Name

`no-array-test-cases` [(Source)](https://github.com/brandongregoryscott/eslint-plugin-collation/blob/main/src/rules/no-array-test-cases.ts)

## Description

Requires the cases passed to `each` and `for` to be objects, so every value has a name. It checks `describe`, `it`, `suite` and `test` in Vitest and Jest, including modified forms such as `it.only.each`.

Single values such as `it.each(["a", "b"])`, template tables, and tables that mix arrays with other values are allowed. Tables declared as a `const` in the same file are checked too. Tables that are imported or built at run time, such as with `map`, are not. Cases spread into a table, such as `...BASE_CASES`, are ignored, but the other rows are still checked.

The rule offers an editor suggestion that names each value after the matching callback parameter and updates `%s`-style placeholders in the title. Review the change before applying it because `$name` prints strings in quotes and TypeScript can infer different types for the rows. Applying ESLint's `--fix` leaves the table as written. Some tables are reported without a suggestion, such as those shared between tests, with type arguments or with spread cases.

## Example

The rule reports this table.

```ts
it.each([
    ["Hello World", "hello-world"],
    ["Foo Bar", "foo-bar"],
])("turns %s into %s", (input, expected) => {
    const result = createSlug(input);

    expect(result).toBe(expected);
});
```

Name each value instead. Test titles can use the names too.

```ts
it.each([
    { input: "Hello World", expected: "hello-world" },
    { input: "Foo Bar", expected: "foo-bar" },
])("turns $input into $expected", ({ input, expected }) => {
    const result = createSlug(input);

    expect(result).toBe(expected);
});
```
