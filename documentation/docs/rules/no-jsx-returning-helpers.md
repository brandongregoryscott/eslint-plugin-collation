# No JSX-Returning Helpers

## Name

`no-jsx-returning-helpers`

## Description

Requires named helpers that directly return JSX to become React components. The rule checks JSX elements and fragments in expression bodies and return statements, including conditional and logical expressions and TypeScript wrappers.

Recognized React function components, React class instance `render` methods and fields, and inline anonymous callbacks such as `items.map(item => <Item key={item.id} />)` are allowed. Enable the rule by adding `"collation/no-jsx-returning-helpers": "warn"` to your ESLint rules.

The rule emits diagnostics only. Changing a helper call to JSX can change behavior, so review the call sites when converting the helper.

## Example

The rule reports `renderBadge` in this example.

```tsx
function renderBadge(props: BadgeProps) {
    return <span>{props.label}</span>;
}

const badge = renderBadge(props);
```

Define a component and render it with JSX.

```tsx
function Badge(props: BadgeProps) {
    return <span>{props.label}</span>;
}

const badge = <Badge {...props} />;
```
