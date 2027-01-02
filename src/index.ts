import type { FlatConfig } from "@typescript-eslint/utils/ts-eslint";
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
import { preferNamedHandler } from "./rules/prefer-named-handler";
import { preferNativePrivateSyntax } from "./rules/prefer-native-private-syntax";
import { singleComponentPerModule } from "./rules/single-component-per-module";
import { sortDependencyList } from "./rules/sort-dependency-list";
import { sortExports } from "./rules/sort-exports";
import { sortModule } from "./rules/sort-module";

// Tests, test utilities and tool configs are named after what they cover or configure.
const FILENAME_EXCEPTIONS = ["*.{config,spec,test,test-utils}.*"];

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
    rules: recommendedRules("warn"),
};

const strict = {
    plugins: ["collation"],
    rules: recommendedRules("error"),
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
    [RuleName.PreferNamedHandler]: preferNamedHandler,
    [RuleName.PreferNativePrivateSyntax]: preferNativePrivateSyntax,
    [RuleName.SingleComponentPerModule]: singleComponentPerModule,
    [RuleName.SortDependencyList]: sortDependencyList,
    [RuleName.SortExports]: sortExports,
    [RuleName.SortModule]: sortModule,
};

/**
 * Leaves out `prefer-import`, which needs its own options, `prefer-lodash`, which needs type
 * information, and `no-destructured-props-parameter`, which `no-destructured-parameter` covers.
 */
function recommendedRules(severity: "error" | "warn"): FlatConfig.Rules {
    return {
        "collation/consistent-filename-casing": [
            severity,
            { casing: "kebab-case", ignore: FILENAME_EXCEPTIONS },
        ],
        "collation/exhaustive-index": severity,
        "collation/export-matches-filename": [
            severity,
            {
                casing: "kebab-case",
                ignore: ["index.*", ...FILENAME_EXCEPTIONS],
            },
        ],
        "collation/group-exports": severity,
        "collation/no-array-test-cases": severity,
        "collation/no-default-export": severity,
        "collation/no-dependency-reexports": severity,
        "collation/no-destructured-parameter": severity,
        "collation/no-inline-export": severity,
        "collation/no-inline-object-type": severity,
        "collation/no-jsx-returning-helpers": severity,
        "collation/prefer-conditional-render": severity,
        "collation/prefer-named-handler": severity,
        "collation/prefer-native-private-syntax": severity,
        "collation/single-component-per-module": severity,
        "collation/sort-dependency-list": severity,
        "collation/sort-exports": severity,
        "collation/sort-module": severity,
    };
}

export { configs, rules };
