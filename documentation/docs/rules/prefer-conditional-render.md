# Prefer Conditional Render

## Name

`prefer-conditional-render` [(Source)](https://github.com/brandongregoryscott/eslint-plugin-collation/blob/main/src/rules/prefer-conditional-render.ts)

## Description

Prefers `condition && <Element />` over `condition ? <Element /> : null` when falsy values render nothing. Boolean and nullable object conditions qualify. The rule keeps the ternary when the condition could render `0`.

Enable with `"collation/prefer-conditional-render": "warn"`. Use `--fix` for eligible DOM and fragment children. Children of components, special tags such as `<textarea>`, and elements with spread props or `dangerouslySetInnerHTML` get editor suggestions. Direct component returns get a guard-clause suggestion that preserves the `null` return value.

## Example

```tsx
<nav>{links.length > 0 ? <LinkList links={links} /> : null}</nav>
```

Use logical AND to render the list.

```tsx
<nav>{links.length > 0 && <LinkList links={links} />}</nav>
```

For a component return such as `return isOpen ? <Panel /> : null`, use a guard clause.

```tsx
if (!isOpen) {
    return null;
}

return <Panel />;
```
