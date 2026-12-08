# No Dependency Re-exports

[View rule source](https://github.com/brandongregoryscott/eslint-plugin-collation/blob/main/src/rules/no-dependency-reexports.ts)

## Name

`no-dependency-reexports`

## Description

Disallows re-exporting dependency APIs, including through imported bindings or TypeScript aliases. Consumers should import from the dependency directly. Relative paths and `@/` paths are treated as local.

## Example

The rule reports these dependency re-exports.

```ts
export { Button } from "ui-library";
export type Color = import("ui-library").Color;
```

Local exports and types like these are allowed.

```ts
import type { Theme } from "ui-library";

export type Palette = Pick<Theme, "colors">;
export { Card } from "./card";
```
