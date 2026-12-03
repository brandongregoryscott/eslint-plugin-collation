import type { TSESTree } from "@typescript-eslint/utils";
import isEmpty from "lodash/isEmpty";
import last from "lodash/last";
import sortBy from "lodash/sortBy";
import type { CommentedNode } from "../utils/node-comment-utils";
import { RuleName } from "../enums/rule-name";
import { exportListRange } from "../utils/ast";
import {
    stringifyCommentedNodes,
    groupNodesWithComments,
} from "../utils/node-comment-utils";
import { isExportNamedDeclaration } from "../utils/node-utils";
import { createRule } from "../utils/rule-utils";

type ExportEdit = {
    range: TSESTree.Range;
    text: string;
};

const groupExports = createRule({
    create(context) {
        const source = context.sourceCode;

        function findGroups() {
            const groups = new Map<string, TSESTree.ExportNamedDeclaration[]>();

            for (const node of source.ast.body) {
                if (
                    !isExportNamedDeclaration(node) ||
                    node.declaration != null
                ) {
                    continue;
                }

                const key = JSON.stringify([
                    node.exportKind,
                    node.source?.value,
                    sortBy(
                        node.attributes.map((attribute) => [
                            source.getText(attribute.key),
                            attribute.value.value,
                        ]),
                        String
                    ),
                ]);

                const group = groups.get(key) ?? [];

                group.push(node);
                groups.set(key, group);
            }

            return [...groups.values()].filter((group) => group.length > 1);
        }

        function readExport(
            node: TSESTree.ExportNamedDeclaration,
            listRange: TSESTree.Range,
            retainEnvelope: boolean
        ) {
            const index = source.ast.body.indexOf(node);
            const previous = source.ast.body[index - 1];

            // The first statement's preceding comments are the file header.
            const leading =
                previous == null
                    ? []
                    : source
                          .getCommentsBefore(node)
                          .filter(
                              (comment) =>
                                  comment.loc.start.line > previous.loc.end.line
                          );

            const trailing = source
                .getCommentsAfter(node)
                .filter(
                    (comment) => comment.loc.start.line === node.loc.end.line
                );

            const items = groupNodesWithComments(
                source,
                node.specifiers,
                listRange
            );
            const inside = source.getCommentsInside(node);
            const [listStart, listEnd] = listRange;
            const [nodeStart, nodeEnd] = node.range;
            const [firstLeading] = leading;
            const beforeList = retainEnvelope
                ? []
                : inside.filter((comment) => comment.range[1] <= listStart);
            const afterList = retainEnvelope
                ? []
                : inside.filter(({ range: [start] }) => start >= listEnd);

            const range: TSESTree.Range = [
                firstLeading?.range[0] ?? nodeStart,
                last(trailing)?.range[1] ?? nodeEnd,
            ];

            if (isEmpty(items)) {
                return {
                    emptyComments: [
                        ...leading,
                        ...beforeList,
                        ...inside.filter(
                            ({ range: [start, end] }) =>
                                start >= listStart && end <= listEnd
                        ),
                        ...afterList,
                        ...trailing,
                    ],
                    items,
                    range,
                };
            }

            const [firstItem] = items;

            firstItem.leading.unshift(...leading, ...beforeList);
            // eslint-disable-next-line collation/prefer-lodash -- The guard guarantees a last item, but Lodash types it as possibly undefined.
            items[items.length - 1].trailing.push(...afterList, ...trailing);

            return { emptyComments: [], items, range };
        }

        function removalRange(parameter: TSESTree.Range): TSESTree.Range {
            let [start, end] = parameter;

            // Remove an otherwise empty line with the statement. Leave file
            // headers, footers, and statements sharing the line in place.
            const lineStart = source.text.lastIndexOf("\n", start - 1) + 1;
            const nextLine = source.text.indexOf("\n", end);

            if (
                isEmpty(source.text.slice(lineStart, start).trim()) &&
                (nextLine === -1 ||
                    isEmpty(source.text.slice(end, nextLine).trim()))
            ) {
                start = Math.max(
                    0,
                    lineStart - (source.text[lineStart - 2] === "\r" ? 2 : 1)
                );
            }

            return [start, end];
        }

        function combine(
            group: TSESTree.ExportNamedDeclaration[]
        ): ExportEdit[] {
            const [first] = group;
            const firstRange = exportListRange(first, source);

            if (firstRange == null) {
                return [];
            }

            const items: CommentedNode[] = [];
            const edits: ExportEdit[] = [];
            let pending: TSESTree.Comment[] = [];

            for (const node of group) {
                const listRange = exportListRange(node, source);

                if (listRange == null) {
                    return [];
                }

                const entry = readExport(node, listRange, node === first);

                if (isEmpty(entry.items)) {
                    pending.push(...entry.emptyComments);
                } else {
                    const [firstItem] = entry.items;

                    firstItem.leading.unshift(...pending);
                    pending = [];
                    items.push(...entry.items);
                }

                edits.push({
                    range:
                        node === first
                            ? entry.range
                            : removalRange(entry.range),
                    text: "",
                });
            }

            if (!isEmpty(pending) && !isEmpty(items)) {
                // eslint-disable-next-line collation/prefer-lodash -- Items is nonempty here, but Lodash types the last item as possibly undefined.
                items[items.length - 1].trailing.push(...pending);
            }

            let list = stringifyCommentedNodes(source, items);

            if (isEmpty(items) && !isEmpty(pending)) {
                list = `{\n${pending
                    .map((comment) => source.getText(comment))
                    .join(" ")} \n}`;
            }

            const [firstEdit] = edits;
            const [exportStart, exportEnd] = first.range;
            const [listStart, listEnd] = firstRange;

            firstEdit.text =
                source.text.slice(exportStart, listStart) +
                list +
                source.text.slice(listEnd, exportEnd);

            return edits;
        }

        return {
            "Program:exit"() {
                const groups = findGroups();
                const edits = groups.flatMap(combine);

                for (const [first] of groups) {
                    context.report({
                        fix: (fixer) =>
                            edits.map((edit) =>
                                fixer.replaceTextRange(edit.range, edit.text)
                            ),
                        messageId: "groupExports",
                        node: first,
                    });
                }
            },
        };
    },
    defaultOptions: [],
    meta: {
        docs: { description: "Group exports from the same module." },
        fixable: "code",
        messages: { groupExports: "Combine these export declarations." },
        schema: [],
        type: "suggestion",
    },
    name: RuleName.GroupExports,
});

export { groupExports };
