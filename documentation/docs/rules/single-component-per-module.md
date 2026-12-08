# Single Component per Module

[View rule source](https://github.com/brandongregoryscott/eslint-plugin-collation/blob/main/src/rules/single-component-per-module.ts)

## Name

`single-component-per-module`

## Description

Keeping each React component in its own module makes it easier to find and maintain, even when a file starts with a small utility component.

The rule reports every component definition after the first in source order, including nested definitions. It recognizes JSX-returning components, components typed as React function components, React class components, and definitions wrapped in React's `memo` or `forwardRef`. Ordinary helpers can stay with the component. Wrapping or exporting an existing component by reference counts as the same definition.

Enable the rule by adding `"collation/single-component-per-module": "warn"` to your ESLint rules.

## Example

```tsx
export function Page() {
    return (
        <main>
            <Badge />
        </main>
    );
}

function Badge() {
    return <span>New</span>;
}
```

The rule reports `Badge`. Move it to its own module and import it in `Page.tsx`.

```tsx
// Badge.tsx
export function Badge() {
    return <span>New</span>;
}
```

```tsx
// Page.tsx
import { Badge } from "./Badge";

export function Page() {
    return (
        <main>
            <Badge />
        </main>
    );
}
```

This rule is diagnostic only. Extracting a component requires updating imports, exports, and any dependencies it uses.
