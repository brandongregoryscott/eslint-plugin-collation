# No Inline Object Type

## Name

`no-inline-object-type` [(Source)](https://github.com/brandongregoryscott/eslint-plugin-collation/blob/main/src/rules/no-inline-object-type.ts)

## Description

Enforces extracting inline object types from function parameters and return types, variable declarations, class fields, and interface properties into named type aliases.

## Options

### `parameterTypeNamePattern`

Pattern for the generated type name for inline parameter types. Supports the following placeholders:

-   `{{functionName}}` - The function name as-is
-   `{{upperFirstFunctionName}}` - The function name with the first letter capitalized
-   `{{paramName}}` - The parameter name as-is
-   `{{upperFirstParamName}}` - The parameter name with the first letter capitalized

**Default:** `"{{upperFirstFunctionName}}{{upperFirstParamName}}"`

### `declarationTypeNamePattern`

Pattern for the generated type name for inline object types on variable declarations, class fields, and interface properties. Supports `{{declarationName}}` and `{{upperFirstDeclarationName}}` placeholders.

**Default:** `"{{upperFirstDeclarationName}}"`

### `returnTypeNamePattern`

Pattern for the generated type name for inline return types. Supports `{{functionName}}` and `{{upperFirstFunctionName}}` placeholders.

**Default:** `"{{upperFirstFunctionName}}Result"`

### Example with custom patterns

```json
{
    "collation/no-inline-object-type": [
        "warn",
        {
            "parameterTypeNamePattern": "{{upperFirstFunctionName}}{{upperFirstParamName}}Type",
            "returnTypeNamePattern": "{{functionName}}Output"
        }
    ]
}
```

With this configuration:

```ts
function myFunction(userData: { id: string }): { result: boolean } {
    return { result: true };
}
```

will be transformed to:

```ts
type MyFunctionUserDataType = { id: string };
type myFunctionOutput = { result: boolean };

function myFunction(userData: MyFunctionUserDataType): myFunctionOutput {
    return { result: true };
}
```

## Examples

### Function parameter

```ts
function foo(options: { id: string; otherId?: string }) {}
```

will be transformed to:

```ts
type FooOptions = {
    id: string;
    otherId?: string;
};

function foo(options: FooOptions) {}
```

### Destructured parameters

```tsx
function Panel({ title }: { title: string }) {
    return <div>{title}</div>;
}
```

will be transformed to:

```tsx
type PanelParams = { title: string };

function Panel({ title }: PanelParams) {
    return <div>{title}</div>;
}
```

For destructured parameters, the naming pattern uses `params` in place of a parameter name.

### Function return type

```ts
function foo(input: string): { id: string; otherId?: string } {
    return { id: input };
}
```

will be transformed to:

```ts
type FooResult = {
    id: string;
    otherId?: string;
};

function foo(input: string): FooResult {
    return { id: input };
}
```

### Arrow functions

```ts
const foo = (options: { id: string }) => {};
```

will be transformed to:

```ts
type FooOptions = { id: string };

const foo = (options: FooOptions) => {};
```

### Class methods

```ts
class MyClass {
    doSomething(options: { id: string }) {}
}
```

will be transformed to:

```ts
type DoSomethingOptions = { id: string };

class MyClass {
    doSomething(options: DoSomethingOptions) {}
}
```

### Variable declarations, class fields, and interface properties

```ts
const config: { enabled: boolean } = { enabled: true };

class MyClass {
    options: { id: string } = { id: "" };
}

interface MyInterface {
    options: { id: string };
}
```

will be transformed to:

```ts
type Config = { enabled: boolean };

const config: Config = { enabled: true };

type Options = { id: string };

class MyClass {
    options: Options = { id: "" };
}

type Options2 = { id: string };

interface MyInterface {
    options: Options2;
}
```

### Multiple parameters

When a function has multiple parameters with inline object types, each gets a unique type name based on the parameter name:

```ts
function foo(options: { id: string }, config: { enabled: boolean }) {}
```

will be transformed to:

```ts
type FooOptions = { id: string };
type FooConfig = { enabled: boolean };

function foo(options: FooOptions, config: FooConfig) {}
```

## Notes

-   Anonymous callbacks may get an editor suggestion that uses `callback` in the naming pattern.
-   When a function has multiple inline object types (e.g., multiple parameters or both parameter and return type), each will be extracted separately. Running `eslint --fix` multiple times may be needed to fix all issues.
-   The generated type is inserted directly above the containing statement, class, or interface declaration.
-   Inline object types that capture a class or interface type parameter, or a contextual `this`, are reported but not auto-fixed, since extracting them would move them out of scope.
-   Using the parameter name in the type pattern (via `{{paramName}}` or `{{upperFirstParamName}}`) ensures unique type names when multiple parameters have inline object types.
