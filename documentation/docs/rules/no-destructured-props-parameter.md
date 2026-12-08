# No Destructured Props Parameter

[View rule source](https://github.com/brandongregoryscott/eslint-plugin-collation/blob/main/src/rules/no-destructured-props-parameter.ts)

## Name

`no-destructured-props-parameter`

## Description

Requires React components to destructure props inside the component body. The rule also checks components wrapped in `memo` or `forwardRef`.

Use [no-destructured-parameter](./no-destructured-parameter.md) to apply this convention to functions and methods throughout a project.

## Example

```tsx
const Badge = ({ children }: BadgeProps) => <span>{children}</span>;
```

The fix moves the destructuring into the component body.

```tsx
const Badge = (props: BadgeProps) => {
    const { children } = props;
    return <span>{children}</span>;
};
```

When moving the destructuring could change how a default value is evaluated, the rule may offer an editor suggestion for review.
