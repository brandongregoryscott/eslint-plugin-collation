# Export Matches Filename

## Name

`export-matches-filename` [(Source)](https://github.com/brandongregoryscott/eslint-plugin-collation/blob/main/src/rules/export-matches-filename.ts)

## Description

Require the default export to match the filename. For modules with named exports only, at least one public export name must match. TypeScript type exports count as named exports, and `export =` is checked like a default export.

In files with exports, the filename stem must use the configured casing. The rule removes the extension before checking, including compound TypeScript declaration extensions such as `.d.ts`. Export names can use a different casing or word separator as long as they have the same words in the same order as the stem.

Use the [consistent-filename-casing rule](./consistent-filename-casing.md) to check filename casing regardless of exports.

## Examples

In `noop.ts`, ESLint can fix the following default export.

```ts
export default function foo() {}
```

```ts
export default function noop() {}
```

With `casing` set to `kebab-case`, the named export `UserService` matches in `user-service.ts`. The same code in `userService.ts` triggers a filename error.

```ts
type User = {};

class UserService {}

export type { User };
export { UserService };
```

Autofix applies to unreferenced inline default functions and classes when the new name is safe to introduce. It uses `camelCase` for functions and `PascalCase` for classes. Filename casing violations, anonymous defaults, and mismatched named exports require manual correction.

The rule checks names visible in the current file. Wildcard re-exports without an alias and forwarded defaults whose original name is unavailable, such as `export { default } from "./module"`, are checked only for filename casing.

## Options

Enable the rule with `"collation/export-matches-filename": "error"` to require `camelCase` filenames. The `casing` option also accepts `kebab-case`, `PascalCase`, `snake_case`, and `UPPER_CASE`. The `ignore` option accepts filename patterns matched with `minimatch`; patterns match the complete filename, including its extension.

```js
{
    rules: {
        "collation/export-matches-filename": [
            "error",
            {
                casing: "kebab-case",
                ignore: ["index.ts", "vitest.config.ts"],
            },
        ],
    },
}
```
