import type { TSESTree } from "@typescript-eslint/utils";
import type { SourceCode } from "@typescript-eslint/utils/ts-eslint";
import { AST_TOKEN_TYPES } from "@typescript-eslint/utils";
import isEmpty from "lodash/isEmpty";

type CommentedNode = {
    leading: TSESTree.Comment[];
    text: string;
    trailing: TSESTree.Comment[];
};

class Comments {
    // Keep ownership separate from formatting so sorting and splitting use the same rules.
    static groupNodesWithComments(
        source: SourceCode,
        nodes: TSESTree.Node[],
        range: TSESTree.Range
    ): CommentedNode[] {
        const items = nodes.map(
            (node): CommentedNode => ({
                leading: [],
                text: source.getText(node),
                trailing: [],
            })
        );

        const comments = source
            .getAllComments()
            .filter((comment) => Comments.#isInRange(comment.range, range));

        for (const comment of comments) {
            if (
                nodes.some((node) =>
                    Comments.#isInRange(comment.range, node.range)
                )
            ) {
                continue;
            }

            const [commentStart, commentEnd] = comment.range;
            const next = nodes.findIndex(
                ({ range: [start] }) => start >= commentEnd
            );

            const previous = next === -1 ? nodes.length - 1 : next - 1;

            // A block comment after a comma introduces the next item. A line comment
            // on the previous item's line belongs to that item, even after its comma.
            const afterPrevious =
                previous >= 0 &&
                nodes[previous].loc.end.line === comment.loc.start.line;

            const commaBefore =
                previous >= 0 &&
                source.text
                    .slice(nodes[previous].range[1], commentStart)
                    .includes(",");

            if (
                afterPrevious &&
                (comment.type === AST_TOKEN_TYPES.Line || !commaBefore)
            ) {
                items[previous].trailing.push(comment);
            } else if (next !== -1) {
                items[next].leading.push(comment);
            } else if (previous >= 0) {
                items[previous].trailing.push(comment);
            }
        }

        return items;
    }

    static preservesComments(
        source: SourceCode,
        node: TSESTree.Node,
        keptRanges: readonly TSESTree.Range[]
    ): boolean {
        return source
            .getCommentsInside(node)
            .every(({ range }) =>
                keptRanges.some((keptRange) =>
                    Comments.#isInRange(range, keptRange)
                )
            );
    }

    static stringifyCommentedNodes(
        source: SourceCode,
        items: CommentedNode[],
        brackets = "{}",
        multiline = false
    ): string {
        const newline = source.text.includes("\r\n") ? "\r\n" : "\n";

        const commentText = (comment: TSESTree.Comment) =>
            source.getText(comment);

        multiline ||= items.some((item) =>
            [...item.leading, ...item.trailing].some(
                (comment) => comment.type === AST_TOKEN_TYPES.Line
            )
        );

        if (!multiline) {
            const rendered = items.map((item) => {
                const parts = [
                    ...item.leading.map(commentText),
                    item.text,
                    ...item.trailing.map(commentText),
                ];

                return parts.filter((part) => !isEmpty(part)).join(" ");
            });

            const contents = rendered.join(", ");

            return brackets === "[]" ? `[${contents}]` : `{ ${contents} }`;
        }

        const lines: string[] = [];

        for (const item of items) {
            for (const comment of item.leading) {
                lines.push(`    ${commentText(comment)}`);
            }

            const blocks = item.trailing
                .filter((comment) => comment.type !== AST_TOKEN_TYPES.Line)
                .map(commentText);

            const tails = item.trailing
                .filter((comment) => comment.type === AST_TOKEN_TYPES.Line)
                .map(commentText);

            lines.push(
                `    ${[item.text, ...blocks].join(" ")},${
                    !isEmpty(tails) ? ` ${tails.join(" ")}` : ""
                }`
            );
        }

        return `${brackets[0]}${newline}${lines.join(newline)}${newline}${
            brackets[1]
        }`;
    }

    static stringifyComments(
        comments: TSESTree.Comment[],
        source: SourceCode
    ): string {
        const newline = source.text.includes("\r\n") ? "\r\n" : "\n";

        return comments
            .map(
                (comment) =>
                    source.getText(comment) +
                    (comment.type === AST_TOKEN_TYPES.Line ? newline : " ")
            )
            .join("");
    }

    static #isInRange(inner: TSESTree.Range, outer: TSESTree.Range): boolean {
        const [innerStart, innerEnd] = inner;
        const [outerStart, outerEnd] = outer;

        return innerStart >= outerStart && innerEnd <= outerEnd;
    }
}

export type { CommentedNode };
export { Comments };
