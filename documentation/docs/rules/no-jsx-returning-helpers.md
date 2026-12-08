# No JSX-Returning Helpers

[View rule source](https://github.com/brandongregoryscott/eslint-plugin-collation/blob/main/src/rules/no-jsx-returning-helpers.ts)

## Name

`no-jsx-returning-helpers`

## Description

Requires named helpers that directly return JSX to become React components. The rule checks JSX elements and fragments in expression bodies and return statements, including conditional and logical expressions and TypeScript wrappers.

Recognized React function components, React class instance `render` methods and fields, and inline anonymous callbacks such as `items.map(item => <Item key={item.id} />)` are allowed. Enable the rule by adding `"collation/no-jsx-returning-helpers": "warn"` to your ESLint rules.

The rule offers an editor suggestion for eligible module-level helpers with one parameter when every use is a direct call in a JSX child. The suggestion renames the helper and passes the original argument as a single prop. Review the change before applying it because React controls when the converted component renders. Applying ESLint's `--fix` leaves the helper as written.

## Example

The rule reports `renderBadge` in this example.

```tsx
function renderBadge(props: BadgeProps) {
    return <span>{props.label}</span>;
}

const View = () => <div>{renderBadge(props)}</div>;
```

Define a component and render it with JSX.

```tsx
function Badge({ props }: { props: BadgeProps }) {
    return <span>{props.label}</span>;
}

const View = () => (
    <div>
        <Badge props={props} />
    </div>
);
```
