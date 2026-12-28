---
sidebar_position: 1
---

# Rules

:wrench: if some problems reported by the rule are automatically fixable by the `--fix` command line option

:warning: if some problems reported by the rule are manually fixable by editor suggestions

| Rule                                                                                                                                    | Description                                                                                                | Fixable            |
| --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------ |
| [collation/consistent-filename-casing](https://eslint-plugin-collation.brandonscott.me/docs/rules/consistent-filename-casing)           | Requires consistent filename casing                                                                        |                    |
| [collation/exhaustive-index](https://eslint-plugin-collation.brandonscott.me/docs/rules/exhaustive-index)                               | Requires wildcard re-exports for sibling source files in a TypeScript index                                | :wrench:           |
| [collation/export-matches-filename](https://eslint-plugin-collation.brandonscott.me/docs/rules/export-matches-filename)                 | Requires the primary export to match the filename                                                          | :wrench:           |
| [collation/group-exports](https://eslint-plugin-collation.brandonscott.me/docs/rules/group-exports)                                     | Consolidates multiple export statements                                                                    | :wrench:           |
| [collation/no-array-test-cases](https://eslint-plugin-collation.brandonscott.me/docs/rules/no-array-test-cases)                         | Requires `each` and `for` test cases to be objects with named properties instead of arrays                 | :warning:          |
| [collation/no-default-export](https://eslint-plugin-collation.brandonscott.me/docs/rules/no-default-export)                             | Enforces exports to be named                                                                               | :wrench:           |
| [collation/no-dependency-reexports](https://eslint-plugin-collation.brandonscott.me/docs/rules/no-dependency-reexports)                 | Disallows re-exports from dependencies                                                                     |                    |
| [collation/no-inline-export](https://eslint-plugin-collation.brandonscott.me/docs/rules/no-inline-export)                               | Enforces exports to appear at the end of the file                                                          | :wrench:           |
| [collation/no-inline-object-type](https://eslint-plugin-collation.brandonscott.me/docs/rules/no-inline-object-type)                     | Enforces extracting inline object types from function parameters and return types into named type aliases  | :wrench:           |
| [collation/no-jsx-returning-helpers](https://eslint-plugin-collation.brandonscott.me/docs/rules/no-jsx-returning-helpers)               | Requires named helpers that return JSX to be React components                                              | :warning:          |
| [collation/no-destructured-parameter](https://eslint-plugin-collation.brandonscott.me/docs/rules/no-destructured-parameter)             | Require function and method destructuring inside the body                                                  | :wrench:           |
| [collation/no-destructured-props-parameter](https://eslint-plugin-collation.brandonscott.me/docs/rules/no-destructured-props-parameter) | Require component props destructuring inside the function body                                             | :wrench: :warning: |
| [collation/prefer-conditional-render](https://eslint-plugin-collation.brandonscott.me/docs/rules/prefer-conditional-render)             | Prefers logical AND for JSX conditional rendering when falsy values render nothing                         | :wrench: :warning: |
| [collation/prefer-import](https://eslint-plugin-collation.brandonscott.me/docs/rules/prefer-import)                                     | Enforces imports from a preferred module, i.e. for wrapped library functionality or ESM-friendly packages. | :wrench:           |
| [collation/prefer-lodash](https://eslint-plugin-collation.brandonscott.me/docs/rules/prefer-lodash)                                     | Prefers Lodash helpers for common operations                                                               | :wrench: :warning: |
| [collation/prefer-native-private-syntax](https://eslint-plugin-collation.brandonscott.me/docs/rules/prefer-native-private-syntax)       | Prefer native #private class members over TypeScript private modifier                                      | :wrench:           |
| [collation/single-component-per-module](https://eslint-plugin-collation.brandonscott.me/docs/rules/single-component-per-module)         | Requires one React component per module                                                                    |                    |
| [collation/sort-dependency-list](https://eslint-plugin-collation.brandonscott.me/docs/rules/sort-dependency-list)                       | Sorts React dependency lists                                                                               | :wrench:           |
| [collation/sort-exports](https://eslint-plugin-collation.brandonscott.me/docs/rules/sort-exports)                                       | Sorts specifiers in an export statement                                                                    | :wrench:           |
| [collation/sort-module](https://eslint-plugin-collation.brandonscott.me/docs/rules/sort-module)                                         | Enforces a consistent order for module declarations                                                        | :wrench:           |
