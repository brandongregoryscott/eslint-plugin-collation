# No Destructured Parameter

## Name

`no-destructured-parameter`

## Description

Require named parameters in every function and method signature. Move object and array destructuring into the function body so signatures expose the inputs without embedding their implementation details.

```ts
// Incorrect
function findAll({ page, sort }: FindAllOptions) {
    return store.findAll(page, sort);
}

// Correct
function findAll(options: FindAllOptions) {
    const { page, sort } = options;
    return store.findAll(page, sort);
}
```

The rule checks every parameter in function expressions and declarations, assigned arrow functions, class and object methods, setters, and constructors. Arrow functions passed directly as call arguments are allowed by default, except recognized React components such as `memo` and `forwardRef` callbacks. It reports object and array patterns, including patterns inside defaulted or rest parameters.

TypeScript declarations, overloads, function and constructor types, interface methods, and call/construct signatures are also checked. Signatures without a body must use named parameters; destructuring belongs in the implementation.

```ts
// Incorrect
const find = ({ id }: Options) => id;
type Find = ({ id }: Options) => string;

// Correct
const find = (options: Options) => {
    const { id } = options;
    return id;
};
type Find = (options: Options) => string;
```

The rule allows ordinary property access and local destructuring. It does not require destructuring when the implementation does not need it.

## Automatic fixes

`--fix` moves patterns into the beginning of ordinary synchronous function bodies. Expression-bodied arrows become blocks returning the original expression. Existing type annotations, aliases, nested patterns, comments, rest parameters, and directive prologues are preserved. Generated names (`parameter`, `parameter2`, etc.) avoid existing identifiers, including references in nested functions. Bindings written to later use `let` instead of `const`.

Multiple destructured parameters are rewritten together, with declarations kept in parameter order. Fix output may need formatting.

For recognized React components, the first parameter uses `props` (`props2`, etc. when needed to avoid collisions). Other parameters still use `parameter`. Component detection is shared with [no-destructured-props-parameter](./no-destructured-props-parameter.md), including JSX-returning components, React `FC`/`FunctionComponent` annotations, and React `memo`/`forwardRef` wrappers. Existing named parameters are left unchanged.

Literal defaults, such as `count = 16`, `hidden = false`, or `label = "Default"`, also allow automatic fixes when the other safety checks pass. This applies to object properties, array elements, and other parameters. Empty object (`{}`) and array (`[]`) defaults also allow automatic fixes. Nonempty objects and arrays, identifier references (including `undefined`), and other default expressions still require manual editing.

```ts
// Automatically fixed
const combine = ({ first }: Options, [second]: string[]) => first + second;

// Result (after formatting)
const combine = (parameter: Options, parameter2: string[]) => {
    const { first } = parameter;
    const [second] = parameter2;
    return first + second;
};
```

Some cases receive diagnostics without an automatic fix:

-   Default expressions other than literals and empty objects or arrays, or computed parameter keys, can change evaluation order and scope when moved into the body. This includes a later parameter initializer that refers to an earlier destructured binding.
-   Async functions and generators can change when a destructuring error is thrown.
-   Constructors can change the ordering of destructuring relative to instance field initialization.
-   `arguments`, `eval`, or redeclared parameter bindings require a manual rewrite to preserve scope and argument behavior.
-   Optional patterns, constructor parameter properties, and signatures without bodies require manual editing.

These cases remain prohibited by the rule; the absence of a fix does not exempt them.

## Configuration

```json
{
    "collation/no-destructured-parameter": "error"
}
```

The rule is opt-in. It is not added to the recommended or strict presets.

`allowArrowFunctionCallbacks` defaults to `true`, allowing destructuring in arrow functions passed directly as call arguments, except recognized React components. Set it to `false` to require named parameters in these callbacks too.

```json
{
    "collation/no-destructured-parameter": [
        "error",
        { "allowArrowFunctionCallbacks": false }
    ]
}
```

```ts
// Allowed by default; reported with allowArrowFunctionCallbacks: false
Object.values(items).map(({ foo, bar }) => foo + bar);
Object.entries(items).map(([key, value]) => value);

// Still reported
const find = ({ foo, bar }: Options) => foo + bar;
items.map(function ({ foo }) {
    return foo;
});
```

The exception applies to call arguments only. Assigned arrows, object properties, class fields, returned arrows, and immediately invoked arrows remain checked, as do ordinary function callbacks.

This rule covers React components as well as other functions. Use it instead of [no-destructured-props-parameter](./no-destructured-props-parameter.md) when the convention should apply everywhere; enabling both can produce duplicate diagnostics. The React-specific rule keeps its existing behavior for projects that only want the component convention.
