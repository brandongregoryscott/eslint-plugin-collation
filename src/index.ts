import { LODASH_IMPORTS } from "./constants/lodash-imports";
import { TWILIO_PASTE_IMPORTS } from "./constants/twilio-paste-imports";
import { RuleName } from "./enums/rule-name";
import { consistentFilenameCasing } from "./rules/consistent-filename-casing";
import { exhaustiveIndex } from "./rules/exhaustive-index";
import { exportMatchesFilename } from "./rules/export-matches-filename";
import { groupExports } from "./rules/group-exports";
import { noArrayTestCases } from "./rules/no-array-test-cases";
import { noDefaultExport } from "./rules/no-default-export";
import { noDependencyReexports } from "./rules/no-dependency-reexports";
import { noDestructuredParameter } from "./rules/no-destructured-parameter";
import { noDestructuredPropsParameter } from "./rules/no-destructured-props-parameter";
import { noInlineExport } from "./rules/no-inline-export";
import { noInlineObjectType } from "./rules/no-inline-object-type";
import { noJsxReturningHelpers } from "./rules/no-jsx-returning-helpers";
import { preferConditionalRender } from "./rules/prefer-conditional-render";
import { preferImport } from "./rules/prefer-import";
import { preferLodash, PREFER_LODASH_METHODS } from "./rules/prefer-lodash";
import { preferNativePrivateSyntax } from "./rules/prefer-native-private-syntax";
import { singleComponentPerModule } from "./rules/single-component-per-module";
import { sortDependencyList } from "./rules/sort-dependency-list";
import { sortExports } from "./rules/sort-exports";
import { sortModule } from "./rules/sort-module";

const preferImportLodash = {
    plugins: ["collation"],
    rules: {
        "collation/prefer-import": ["warn", LODASH_IMPORTS],
    },
};

const preferImportTwilioPaste = {
    plugins: ["collation"],
    rules: {
        "collation/prefer-import": ["warn", TWILIO_PASTE_IMPORTS],
    },
};

const recommended = {
    plugins: ["collation"],
    rules: {
        "collation/group-exports": "warn",
        "collation/no-default-export": "warn",
        "collation/no-inline-export": "warn",
        "collation/sort-dependency-list": "warn",
        "collation/sort-exports": "warn",
    },
};

const strict = {
    plugins: ["collation"],
    rules: {
        "collation/group-exports": "error",
        "collation/no-default-export": "error",
        "collation/no-inline-export": "error",
        "collation/sort-dependency-list": "error",
        "collation/sort-exports": "error",
    },
};

const preferLodashConfig = {
    plugins: ["collation"],
    rules: {
        "collation/prefer-lodash": [
            "warn",
            {
                methods: [...PREFER_LODASH_METHODS],
            },
        ],
    },
};

const configs = {
    "prefer-import.@twilio-paste": preferImportTwilioPaste,
    "prefer-import.lodash": preferImportLodash,
    "prefer-lodash": preferLodashConfig,
    recommended,
    strict,
};

const rules = {
    [RuleName.ConsistentFilenameCasing]: consistentFilenameCasing,
    [RuleName.ExhaustiveIndex]: exhaustiveIndex,
    [RuleName.ExportMatchesFilename]: exportMatchesFilename,
    [RuleName.GroupExports]: groupExports,
    [RuleName.NoArrayTestCases]: noArrayTestCases,
    [RuleName.NoDefaultExport]: noDefaultExport,
    [RuleName.NoDependencyReexports]: noDependencyReexports,
    [RuleName.NoDestructuredParameter]: noDestructuredParameter,
    [RuleName.NoDestructuredPropsParameter]: noDestructuredPropsParameter,
    [RuleName.NoInlineExport]: noInlineExport,
    [RuleName.NoInlineObjectType]: noInlineObjectType,
    [RuleName.NoJsxReturningHelpers]: noJsxReturningHelpers,
    [RuleName.PreferConditionalRender]: preferConditionalRender,
    [RuleName.PreferImport]: preferImport,
    [RuleName.PreferLodash]: preferLodash,
    [RuleName.PreferNativePrivateSyntax]: preferNativePrivateSyntax,
    [RuleName.SingleComponentPerModule]: singleComponentPerModule,
    [RuleName.SortDependencyList]: sortDependencyList,
    [RuleName.SortExports]: sortExports,
    [RuleName.SortModule]: sortModule,
};

export { configs, rules };
