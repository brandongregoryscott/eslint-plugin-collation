# No Dependency Re-exports

## Name

`collation/no-dependency-reexports`

## Description

Require consumers to import dependency APIs directly. The rule reports named, wildcard, namespace, and type-only re-exports. It also follows imported bindings and simple TypeScript aliases within the same file, including aliases to `import()` types.

Relative specifiers and specifiers beginning with `@/` are treated as local. Ordinary dependency imports and locally defined types that use dependency types as inputs are allowed.

## Examples

Reported:

```ts
export * as UI from "ui-library";
export type { Theme } from "ui-library";

import { Button } from "ui-library";
export { Button };

export type Color = import("ui-library").Color;
```

Allowed:

```ts
import type { Theme } from "ui-library";

export type Palette = Pick<Theme, "colors">;
export { Card } from "./card";
export { Button } from "@/components";
```

## Configuration

Register `eslint-plugin-collation` as `collation` and set `"collation/no-dependency-reexports": "error"` in your ESLint rules. For TypeScript files, use `@typescript-eslint/parser`. The rule has no options and runs without type information.
