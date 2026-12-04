# Exhaustive Index

Requires TypeScript barrels such as `index.ts` to have a wildcard re-export for each sibling source file and each `index.ts`, `index.tsx`, or `index.mts` in an immediate subdirectory. Test files and declaration files are skipped.

The fix for a sibling named `button.tsx` adds a wildcard export.

```ts
export * from "./button";
```

For `types/index.ts`, the fix uses `"./types"` in extensionless projects and `"./types/index.js"` in Node ESM projects that use emitted extensions. If a sibling file shadows the directory shortcut, the fix uses `"./types/index"` in extensionless projects. For `index.mts`, the extensionless fallback uses `"./types/index.mjs"`.

Use the `except` option to skip exact paths relative to the barrel, including their extensions.

```json
{
    "collation/exhaustive-index": [
        "error",
        { "except": ["internal.ts", "private/index.ts"] }
    ]
}
```

Both `export *` and `export type *` count. Run ESLint without `--cache` after adding or renaming sibling files or child indexes so it rechecks the barrel.
