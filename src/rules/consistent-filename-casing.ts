import type { FilenameCasingOptions } from "../utils/filename";
import { RuleName } from "../enums/rule-name";
import {
    FILENAME_CASING_SCHEMA,
    FILENAME_CASINGS,
    filenameParts,
} from "../utils/filename";
import { createRule } from "../utils/rule-utils";

const consistentFilenameCasing = createRule<
    [FilenameCasingOptions],
    "filenameMismatch"
>({
    create(context, options) {
        const [{ casing = "camelCase" }] = options;
        const file = filenameParts(context);

        if (file == null || file.stem === FILENAME_CASINGS[casing](file.stem)) {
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
        schema: [FILENAME_CASING_SCHEMA],
        type: "suggestion",
    },
    name: RuleName.ConsistentFilenameCasing,
});

export { consistentFilenameCasing };
