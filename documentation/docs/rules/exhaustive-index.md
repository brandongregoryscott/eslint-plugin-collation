# Exhaustive Index

Enable `collation/exhaustive-index` for TypeScript barrels that should re-export
every sibling source module. Enable it directly in your ESLint configuration.

```js
import collation from "eslint-plugin-collation";

export default [
    {
        files: ["src/components/index.ts"],
        plugins: { collation },
        rules: {
            "collation/exhaustive-index": [
                "error",
                { except: ["internal.ts", "lazy-panel.tsx"] },
            ],
        },
    },
];
```

The rule checks `index.ts`, `index.tsx`, and `index.mts` files. It scans
regular files in the same directory with a `.ts`, `.tsx`, or `.mts` extension
and skips the barrel itself, declaration files, and files with a `.test` or
`.spec` suffix before their extension. It skips subdirectories, including their
own index files. The optional `except` array takes exact sibling filenames with
extensions and can keep private or lazy-loaded modules out of the barrel.

Given `index.ts` and `button.tsx` in the same directory, add this line to the
barrel.

```ts
export * from "./button";
```

Each sibling needs a plain `export * from "./name"` with its extension omitted.
Named re-exports, namespace re-exports, `export type *`, and paths with
extensions leave that requirement in place.

The rule checks filenames and barrel syntax. A file containing only named
type exports still needs a plain wildcard, which forwards those types.
A wildcard forwards named exports only. Add an explicit alias to expose a
default export. Use `except` when the alias alone is the intended public API
for that file.

Run ESLint without `--cache` after adding or renaming siblings so ESLint
rechecks the barrel.
