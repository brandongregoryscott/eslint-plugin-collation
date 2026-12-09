# Exhaustive Index

## Name

`exhaustive-index` [(Source)](https://github.com/brandongregoryscott/eslint-plugin-collation/blob/main/src/rules/exhaustive-index.ts)

Requires wildcard re-exports for sibling source files and indexes in immediate subdirectories of a TypeScript barrel. Test files and declaration files are skipped.

For `button.tsx` and `types/index.ts`, the fix adds wildcard exports.

```ts
export * from "./button";
export * from "./types";
```

In Node ESM projects that use emitted extensions, the child export uses `"./types/index.js"`.

Use the `except` option to skip exact paths relative to the barrel, including their extensions.

```json
{
    "collation/exhaustive-index": [
        "error",
        { "except": ["internal.ts", "private/index.ts"] }
    ]
}
```

Both `export *` and `export type *` count. Run ESLint without `--cache` after adding or renaming files so it rechecks the barrel.
