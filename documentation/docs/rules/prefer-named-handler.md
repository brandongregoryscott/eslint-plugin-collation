# Prefer Named Handler

## Name

`prefer-named-handler` [(Source)](https://github.com/brandongregoryscott/eslint-plugin-collation/blob/main/src/rules/prefer-named-handler.ts)

## Description

Requires JSX event attributes such as `onClick` to use a named `handleX` handler. Inline functions and misnamed local handlers are reported; local handlers are auto-fixed by renaming the declaration and its references to `handleX` derived from the attribute. Destructured `onX` prop pass-throughs are allowed, but accessing a handler through `props.onX` or `this.props.onX` is reported so it can be destructured instead.

Enable with `"collation/prefer-named-handler": "warn"`.

## Example

```tsx
<button onClick={() => {}} />
```

Use a named handler instead.

```tsx
const handleClick = () => {};

<button onClick={handleClick} />;
```

Destructured prop pass-throughs are allowed.

```tsx
const View = ({ onClick }) => <button onClick={onClick} />;
```

Accessing a handler through `props.onClick` or `this.props.onClick` is reported instead, so it can be destructured. Imports and unresolved globals are reported without a fix.
