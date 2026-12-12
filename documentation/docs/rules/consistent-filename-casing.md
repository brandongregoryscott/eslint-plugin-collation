# Consistent Filename Casing

## Name

`consistent-filename-casing` [(Source)](https://github.com/brandongregoryscott/eslint-plugin-collation/blob/main/src/rules/consistent-filename-casing.ts)

## Description

Require filename stems to use the configured casing. The rule strips extensions such as `.ts` and `.d.ts` before checking the stem.

## Options

The `casing` option defaults to `camelCase`. It also accepts `kebab-case`, `PascalCase`, `snake_case`, and `UPPER_CASE`. The `ignore` option accepts filename patterns matched with `minimatch`; patterns match the complete filename, including its extension.

```js
{
    rules: {
        "collation/consistent-filename-casing": [
            "error",
            {
                casing: "kebab-case",
                ignore: ["*.test.ts", "vitest.config.ts"],
            },
        ],
    },
}
```

With this configuration, `src/user-service.ts` passes and `src/userService.ts` reports a filename error.
