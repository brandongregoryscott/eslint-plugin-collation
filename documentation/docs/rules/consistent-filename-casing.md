# Consistent Filename Casing

## Name

`consistent-filename-casing` [(Source)](https://github.com/brandongregoryscott/eslint-plugin-collation/blob/main/src/rules/consistent-filename-casing.ts)

## Description

Require filenames to use a consistent casing regardless of what files export. The rule checks the filename stem and removes extensions such as `.ts` and `.d.ts` before comparing.

## Options

The `casing` option defaults to `camelCase`. It also accepts `kebab-case`, `PascalCase`, `snake_case`, and `UPPER_CASE`.

```js
{
    rules: {
        "collation/consistent-filename-casing": [
            "error",
            { casing: "kebab-case" },
        ],
    },
}
```

With this configuration, `src/user-service.ts` passes and `src/userService.ts` reports a filename error.
