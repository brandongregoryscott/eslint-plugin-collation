# Sort Dependency List

## Name

`sort-dependency-list` [(Source)](https://github.com/brandongregoryscott/eslint-plugin-collation/blob/main/src/rules/sort-dependency-list.ts)

## Description

Sorts React dependency lists

## Example

```tsx
useEffect(() => {
    // ...business logic here
}, [setValue, handleChange, isLoading]);
```

will be transformed to:

```tsx
useEffect(() => {
    // ...business logic here
}, [handleChange, isLoading, setValue]);
```

## Notes

Dependencies that have nested property accessors (i.e. `item.name`) will be alphabetized by the first variable name.

```tsx
const value = useMemo(() => {
    // ...business logic here
}, [x, setValue, handleChange, theme.colors.primary]);
```

will be transformed to:

```tsx
const value = useMemo(() => {
    // ...business logic here
}, [handleChange, setValue, theme.colors.primary, x]);
```

Comments move with their associated dependencies when sorting, including commented out dependencies. Standalone comments belong to the following dependency; same-line trailing comments stay with the preceding dependency.
