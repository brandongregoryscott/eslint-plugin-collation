# Exhaustive Index

Requires TypeScript barrels such as `index.ts` to have a wildcard re-export for each sibling source file. Test files and declaration files are skipped.

The fix for a sibling named `button.tsx` adds a wildcard export.

```ts
export * from "./button";
```

Use the `except` option to skip exact filenames, including their extensions.

```json
{
    "collation/exhaustive-index": ["error", { "except": ["internal.ts"] }]
}
```

Both `export *` and `export type *` count. Run ESLint without `--cache` after adding or renaming siblings so it rechecks the barrel.
