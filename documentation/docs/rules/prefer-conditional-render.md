# Prefer Conditional Render

## Name

`prefer-conditional-render`

## Description

Prefers `condition && <Element />` over `condition ? <Element /> : null` when the condition's falsy values render nothing. The rule checks elements and fragments rendered as children of a DOM element or fragment, as well as return values of recognized React components with inferred return types.

Comparisons and negations work with syntax alone. When TypeScript type information is available, the rule can also recognize conditions such as boolean props and optional booleans. It keeps the ternary when a condition may be numeric, since `0 && <Element />` renders `0`.

JSX props and direct children of custom components keep their original values because a component can distinguish `false` from `null`. The rule also skips DOM elements with special child handling, such as `<textarea>`, and elements whose attributes set or could supply `dangerouslySetInnerHTML`.

Enable the rule with `"collation/prefer-conditional-render": "warn"`. ESLint's `--fix` rewrites eligible JSX children. Component returns get an editor suggestion because the rewrite can change the inferred return type by replacing a `null` result with `false`. The rule reports without a fix when rewriting would remove a comment.

## Example

```tsx
<nav>{links.length > 0 ? <LinkList links={links} /> : null}</nav>
```

Use logical AND to render the list.

```tsx
<nav>{links.length > 0 && <LinkList links={links} />}</nav>
```
