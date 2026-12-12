import { minimatch } from "minimatch";
import type { FilenameCasingOptions } from "../utils/filename";
import { RuleName } from "../enums/rule-name";
import { Filename } from "../utils/filename";
import { createRule } from "../utils/rule-utils";

const consistentFilenameCasing = createRule<
    [FilenameCasingOptions],
    "filenameMismatch"
>({
    create(context, options) {
        const [{ casing = "camelCase", ignore = [] }] = options;
        const file = Filename.parts(context);

        if (
            file == null ||
            ignore.some((pattern) => minimatch(file.name, pattern)) ||
            file.stem === Filename.CASINGS[casing](file.stem)
        ) {
            return {};
        }

        return {
            Program(node) {
                context.report({
                    data: { casing, filename: file.name },
                    messageId: "filenameMismatch",
                    node,
                });
            },
        };
    },
    defaultOptions: [{}],
    meta: {
        docs: { description: "Require consistent filename casing." },
        messages: {
            filenameMismatch:
                'The filename "{{filename}}" must use {{casing}}.',
        },
        schema: [Filename.CASING_SCHEMA],
        type: "suggestion",
    },
    name: RuleName.ConsistentFilenameCasing,
});

export { consistentFilenameCasing };
