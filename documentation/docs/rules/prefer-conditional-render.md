# Prefer Conditional Render

[View rule source](https://github.com/brandongregoryscott/eslint-plugin-collation/blob/main/src/rules/prefer-conditional-render.ts)

## Name

`prefer-conditional-render`

## Description

Prefers `condition && <Element />` over `condition ? <Element /> : null` when falsy values render nothing. For example, it keeps the ternary when the condition could render `0`.

Enable with `"collation/prefer-conditional-render": "warn"`. Use `--fix` for eligible DOM and fragment children. Component returns get editor suggestions because the rewrite can change the inferred return type.

## Example

```tsx
<nav>{links.length > 0 ? <LinkList links={links} /> : null}</nav>
```

Use logical AND to render the list.

```tsx
<nav>{links.length > 0 && <LinkList links={links} />}</nav>
```
