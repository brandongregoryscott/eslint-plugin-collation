---
sidebar_position: 1
slug: /
title: "Intro"
---

# What is collation, and why use it?

> Collation is the assembly of written information into a standard order.

In the first chapter of [Uncle Bob](http://cleancoder.com/)'s _Clean Code_, he describes a major motivation behind writing clean code is to make it easier to read and update later:

> Indeed, the ratio of time spent reading vs. writing is well over 10:1. We are _constantly_ reading old code as part of the effort to write new code.

> Because the ratio is so high, we want the reading of code to be easy, even if it makes the writing harder. Of course there's no way to write code without reading it, so _making it easy to read actually makes it easier to write._

While there are many factors that play into the health of a codebase, many engineers will agree that consistency of how the code is written and organized is important. The less time you need to _mentally parse_ what a component or function is doing, the quicker you can move on to making the necessary changes in confidence.

That being said, no one enjoys the effort that consistency requires - whether that's formatting the code to 80 lines, using tabs vs. spaces, trailing semicolons, etc. The overhead that this requires to keep up manually isn't worth the effort, which is why tools like [`ESLint`](https://eslint.org/) and [`Prettier`](https://prettier.io/) exist.

This ESLint plugin contains rules that fit my personal organization preferences and either don't exist or aren't fixable by default - maybe you'll find it useful too!

# Installation

```sh
npm install eslint eslint-plugin-collation typescript-eslint --save-dev
```

## Usage

Add the plugin and its recommended rules to your `eslint.config.mjs` file:

```js
import collation from "eslint-plugin-collation";
import tsEslint from "typescript-eslint";

export default [
    {
        files: ["**/*.{js,jsx,ts,tsx}"],
        languageOptions: { parser: tsEslint.parser },
        plugins: { collation },
        rules: collation.configs.recommended.rules,
    },
];
```

`recommended` reports warnings, and `strict` reports the same rules as errors. To pick your own rules, copy this list instead:

```js
const FILENAME_EXCEPTIONS = ["*.{config,spec,test,test-utils}.*"];

const rules = {
    "collation/consistent-filename-casing": [
        "warn",
        { casing: "kebab-case", ignore: FILENAME_EXCEPTIONS },
    ],
    "collation/exhaustive-index": "warn",
    "collation/export-matches-filename": [
        "warn",
        { casing: "kebab-case", ignore: ["index.*", ...FILENAME_EXCEPTIONS] },
    ],
    "collation/group-exports": "warn",
    "collation/no-array-test-cases": "warn",
    "collation/no-default-export": "warn",
    "collation/no-dependency-reexports": "warn",
    "collation/no-destructured-parameter": "warn",
    "collation/no-inline-export": "warn",
    "collation/no-inline-object-type": "warn",
    "collation/no-jsx-returning-helpers": "warn",
    "collation/prefer-conditional-render": "warn",
    "collation/prefer-native-private-syntax": "warn",
    "collation/single-component-per-module": "warn",
    "collation/sort-dependency-list": "warn",
    "collation/sort-exports": "warn",
    "collation/sort-module": "warn",
};
```

These rules are not in either config:

-   `collation/prefer-lodash` needs type information. Set `parserOptions.projectService`, then add `"collation/prefer-lodash": "warn"`.
-   `collation/prefer-import` does nothing without options.
-   `collation/no-destructured-props-parameter` is already covered by `collation/no-destructured-parameter`.
