# Primary Export Matches Filename

## Name

`primary-export-matches-filename` [(Source)](https://github.com/brandongregoryscott/eslint-plugin-collation/blob/main/src/rules/primary-export-matches-filename.ts)

## Description

Require the default export to match the filename. For modules with named exports only, at least one public export name must match. TypeScript type exports count as named exports, and `export =` is checked like a default export.

The rule converts the basename to the configured casing after removing its extension, including compound TypeScript declaration extensions such as `.d.ts`.

## Examples

In `noop.ts`, ESLint can fix the following default export.

```ts
export default function foo() {}
```

```ts
export default function noop() {}
```

In `user-service.ts`, the named export `UserService` matches when using `PascalCase`.

```ts
type User = {};

class UserService {}

export type { User };
export { UserService };
```

Autofix applies to unreferenced inline default functions and classes when the new name is safe to introduce. Anonymous defaults and mismatched named exports are reported for manual correction.

The rule checks names visible in the current file. It skips wildcard re-exports without an alias and forwarded defaults whose original name is unavailable, such as `export { default } from "./module"`.

## Options

Enable the rule with `"collation/primary-export-matches-filename": "error"` to use the default `camelCase` convention. The `casing` option also accepts `PascalCase`, `snake_case`, and `UPPER_CASE`.

```js
{
    rules: {
        "collation/primary-export-matches-filename": [
            "error",
            { casing: "PascalCase" },
        ],
    },
}
```
