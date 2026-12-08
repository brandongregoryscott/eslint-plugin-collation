# Prefer Conditional Render

## Name

`prefer-conditional-render`

## Description

Prefers `condition && <Element />` over `condition ? <Element /> : null` when the condition's falsy values render nothing. The rule checks elements and fragments rendered as children of a DOM element or fragment, as well as return values of recognized React components with inferred return types.

Comparisons and negations work with syntax alone. When TypeScript type information is available, the rule can also recognize conditions such as boolean props and optional booleans. It keeps the ternary when a condition may be numeric, since `0 && <Element />` renders `0`.

JSX props and direct children of custom components keep their original values because a component can distinguish `false` from `null`. The rule also skips DOM elements with special child handling, such as `<textarea>`, and elements whose attributes set or could supply `dangerouslySetInnerHTML`.

Enable the rule with `"collation/prefer-conditional-render": "warn"`. ESLint editors can offer the rewrite as a suggestion. A component's inferred return type can change when the rewrite replaces a `null` result with `false`.

## Example

```tsx
<nav>{links.length > 0 ? <LinkList links={links} /> : null}</nav>
```

Use logical AND to render the list.

```tsx
<nav>{links.length > 0 && <LinkList links={links} />}</nav>
```
