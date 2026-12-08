# No Destructured Parameter

[View rule source](https://github.com/brandongregoryscott/eslint-plugin-collation/blob/main/src/rules/no-destructured-parameter.ts)

## Name

`no-destructured-parameter`

## Description

Requires named parameters in functions and methods. Destructure objects and arrays inside the function body.

Use [no-destructured-props-parameter](./no-destructured-props-parameter.md) to apply this convention only to React props.

## Example

```ts
function findAll({ page, sort }: FindAllOptions) {
    return store.findAll(page, sort);
}
```

The fix moves the destructuring into the function body.

```ts
function findAll(parameter: FindAllOptions) {
    const { page, sort } = parameter;
    return store.findAll(page, sort);
}
```

## Options

`allowArrowFunctionCallbacks` defaults to `true`, allowing destructuring in arrow functions passed directly as call arguments, such as `items.map(({ id }) => id)`. React component callbacks such as those passed to `memo` and `forwardRef` are still checked.

```json
{
    "collation/no-destructured-parameter": [
        "error",
        { "allowArrowFunctionCallbacks": false }
    ]
}
```
