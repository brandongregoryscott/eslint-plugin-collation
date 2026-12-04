# Exhaustive Index

Enable `collation/exhaustive-index` in your TypeScript ESLint configuration.
The rule finds barrels within the files ESLint already lints.

```js
import collation from "eslint-plugin-collation";
import tseslint from "typescript-eslint";

export default [
    {
        files: ["**/*.{ts,tsx,mts}"],
        languageOptions: { parser: tseslint.parser },
        plugins: { collation },
        rules: {
            "collation/exhaustive-index": "error",
        },
    },
];
```

The rule treats `index.ts`, `index.tsx`, and `index.mts` as barrels when they are
empty or contain only import and export lists, wildcard exports, directives
such as `"use client"`, or empty statements. An index with a local declaration
such as a function, component, or type is skipped, as is an index that runs
top-level code.

The rule scans regular files in the same directory with a `.ts`, `.tsx`, or
`.mts` extension and skips the barrel itself, declaration files, and files
with a `.test` or `.spec` suffix before their extension. It skips subdirectories,
including their own index files. To keep private or lazy-loaded modules out of
a barrel, use exact sibling filenames with extensions in the `except` option,
for example `["error", { except: ["internal.ts", "lazy-panel.tsx"] }]`.

Run ESLint with `--fix` to append the missing wildcard re-exports. The fix
honors `except`. For a sibling named `button.tsx`, the fix adds this line.

```ts
export * from "./button";
```

Each sibling needs a wildcard re-export. Both `export *` and `export type *`
count, with either an extensionless path such as `"./button"` or the exact
sibling filename such as `"./button.tsx"`. Paths with the corresponding
JavaScript extension, such as `"./button.js"`, also count. Named and namespace
re-exports leave that requirement in place.

When the TypeScript parser provides project information, the fixer uses explicit
extensions for barrels that TypeScript treats as Node ESM. It uses JavaScript
extensions for emitted files and TypeScript extensions when
`rewriteRelativeImportExtensions` is enabled or when
`allowImportingTsExtensions` is enabled with `noEmit` or `emitDeclarationOnly`.
Other configurations default to extensionless paths.

The rule checks filenames and barrel syntax. A wildcard forwards named exports
only. Add an explicit alias to expose a default export. Use `except` when the
alias alone is the intended public API for that file.

Run ESLint without `--cache` after adding or renaming siblings so ESLint
rechecks the barrel.
