import { codeBlock } from "common-tags";
import path from "node:path";
import { createTsxRuleTester } from "../test/test-utils";
import { preferConditionalRender } from "./prefer-conditional-render";

const ruleTester = createTsxRuleTester();

const typed = {
    filename: "file.tsx",
    languageOptions: {
        parserOptions: {
            projectService: { allowDefaultProject: ["file.tsx"] },
            tsconfigRootDir: path.resolve(__dirname, "../.."),
        },
    },
};

ruleTester.run("prefer-conditional-render", preferConditionalRender, {
    invalid: [
        ...[
            {
                input: codeBlock`
                    <nav>
                        {links.length > 0 ? <Link /> : null}
                    </nav>
                `,
                output: codeBlock`
                    <nav>
                        {links.length > 0 && <Link />}
                    </nav>
                `,
            },
            {
                input: codeBlock`
                    <>
                        {!hidden ? <><Link /></> : (null)}
                    </>
                `,
                output: codeBlock`
                    <>
                        {!hidden && <><Link /></>}
                    </>
                `,
            },
            {
                input: codeBlock`
                    <main>
                        {enabled ? (!!ready || count > 0 ? <Link /> : null) : <Fallback />}
                    </main>
                `,
                name: "groups a logical OR condition in a nested ternary",
                output: codeBlock`
                    <main>
                        {enabled ? ((!!ready || count > 0) && <Link />) : <Fallback />}
                    </main>
                `,
            },
            {
                input: codeBlock`
                    <main>
                        {(enabled ?? (!!ready ? (<Link />) : null))}
                    </main>
                `,
                name: "fixes a ternary on the right of nullish coalescing",
                output: codeBlock`
                    <main>
                        {(enabled ?? (!!ready && <Link />))}
                    </main>
                `,
            },
            {
                input: codeBlock`
                    <main>
                        {(count || !!ready) ? <Link /> : null}
                    </main>
                `,
                name: "fixes a logical OR whose fallback is boolean",
                output: codeBlock`
                    <main>
                        {(count || !!ready) && <Link />}
                    </main>
                `,
            },
            {
                ...typed,
                input: codeBlock`
                    declare const ready: boolean | undefined;

                    <div>
                        {ready ? <Link /> : null}
                    </div>;
                `,
                name: "fixes an optional boolean condition with type information",
                output: codeBlock`
                    declare const ready: boolean | undefined;

                    <div>
                        {ready && <Link />}
                    </div>;
                `,
            },
            {
                ...typed,
                input: codeBlock`
                    type Item = { id: string };
                    declare const item: Item | null | undefined;

                    <div>{item ? <Link /> : null}</div>;
                `,
                name: "fixes a nullable object condition with type information",
                output: codeBlock`
                    type Item = { id: string };
                    declare const item: Item | null | undefined;

                    <div>{item && <Link />}</div>;
                `,
            },
            {
                input: codeBlock`
                    <div>
                        {!!ready ? <Link /> : /* otherwise */ null}
                    </div>
                `,
                name: "reports without autofixing when the rewrite would drop a comment",
                output: null,
            },
            {
                input: codeBlock`
                    <div>
                        {count /* threshold */ > 0 ? <span>{/* keep */}</span> : null}
                    </div>
                `,
                name: "autofixes when comments stay inside the operands",
                output: codeBlock`
                    <div>
                        {count /* threshold */ > 0 && <span>{/* keep */}</span>}
                    </div>
                `,
            },
        ].map(({ input, ...options }) => ({
            ...options,
            code: input,
            errors: [
                {
                    messageId: "preferConditionalRender" as const,
                    suggestions: null,
                },
            ],
        })),
        ...[
            "Panel",
            "UI.Panel",
            "textarea",
            "title",
            "input",
            "div dangerouslySetInnerHTML={html}",
            "div {...props}",
        ].map((tag) => {
            const [name] = tag.split(" ");

            return {
                code: `<${tag}>{!!ready ? <Link /> : null}</${name}>`,
                errors: [
                    {
                        messageId: "preferConditionalRender" as const,
                        suggestions: [
                            {
                                messageId: "useLogicalAnd" as const,
                                output: `<${tag}>{!!ready && <Link />}</${name}>`,
                            },
                        ],
                    },
                ],
                name: `suggests logical AND for a child of <${tag}>`,
                output: null,
            };
        }),
        ...[
            {
                input: codeBlock`
                    const View = () => (!!ready ? <Link /> : null);
                `,
                name: "suggests a rewrite for a function component return",
                output: codeBlock`
                    const View = () => {
                        if (!ready) {
                            return null;
                        }

                        return <Link />;
                    };
                `,
            },
            {
                input: codeBlock`
                    import { Component } from "react";

                    class View extends Component {
                        render() {
                            return count > 0 ? <Link /> : null;
                        }
                    }
                `,
                name: "suggests a rewrite for a class component render result",
                output: codeBlock`
                    import { Component } from "react";

                    class View extends Component {
                        render() {
                            if (!(count > 0)) {
                                return null;
                            }

                            return <Link />;
                        }
                    }
                `,
            },
            {
                input: codeBlock`
                    function View() {
                        if (enabled) return !hidden ? <Link /> : null;
                        else return <Fallback />;
                    }
                `,
                name: "keeps both statements inside an unbraced return branch",
                output: codeBlock`
                    function View() {
                        if (enabled) {
                            if (hidden) {
                                return null;
                            }

                            return <Link />;
                        }
                        else return <Fallback />;
                    }
                `,
            },
            {
                input: codeBlock`
                    const View = () => (
                        /* show ready content */ !!ready ? <Link /> : null
                    );
                `,
                name: "reports a component return without dropping comments around the ternary",
                output: null,
            },
            {
                input: codeBlock`
                    const View = () => show ? (!!ready ? <Link /> : null) : <Fallback />;
                `,
                name: "reports a nested component return without moving its condition",
                output: null,
            },
        ].map(({ input, name, output }) => ({
            code: input,
            errors: [
                {
                    messageId: "preferGuardClause" as const,
                    suggestions:
                        output == null
                            ? null
                            : [
                                  {
                                      messageId: "useGuardClause" as const,
                                      output,
                                  },
                              ],
                },
            ],
            name,
            output: null,
        })),
    ],
    valid: [
        {
            input: codeBlock`
                const value = count > 0 ? count : null;
            `,
        },
        {
            input: codeBlock`
                const value = !!ready ? <Link /> : null;
            `,
        },
        {
            input: codeBlock`
                function makeValue() {
                    return !!ready ? <Link /> : null;
                }
            `,
        },
        {
            input: codeBlock`
                function View(): JSX.Element | null {
                    return !!ready ? <Link /> : null;
                }
            `,
        },
        {
            input: codeBlock`
                const View: () => JSX.Element | null = () => !!ready ? <Link /> : null;
            `,
        },
        {
            input: codeBlock`
                const View = () =>
                    (!!ready ? <Link /> : null) satisfies JSX.Element | null;
            `,
            name: "keeps a component return checked by satisfies",
        },
        {
            input: codeBlock`
                const View = () => {
                    const callback = () => !!ready ? <Link /> : null;

                    return <div>{callback()}</div>;
                };
            `,
            name: "keeps a return in a nested non-component callback",
        },
        {
            input: codeBlock`
                <div>
                    {!!ready ? value : null}
                </div>
            `,
        },
        {
            input: codeBlock`
                <div>
                    {!!ready ? <Link /> : undefined}
                </div>
            `,
        },
        {
            input: codeBlock`
                <div>
                    {!!ready ? <Link /> : <Fallback />}
                </div>
            `,
        },
        {
            input: codeBlock`
                <Panel content={!!ready ? <Link /> : null} />
            `,
        },
        {
            input: codeBlock`
                <div>
                    {String(!!ready ? <Link /> : null)}
                </div>
            `,
        },
        {
            input: codeBlock`
                <div>
                    {(!!ready ? <Link /> : null) ?? <Fallback />}
                </div>
            `,
            name: "keeps a ternary whose null result selects a fallback",
        },
        {
            input: codeBlock`
                <div>
                    {count ? <Link /> : null}
                </div>
            `,
        },
        {
            input: codeBlock`
                <div>
                    {0 ? <Link /> : null}
                </div>
            `,
        },
        {
            input: codeBlock`
                <div>
                    {NaN ? <Link /> : null}
                </div>
            `,
        },
        {
            input: codeBlock`
                <div>
                    {count && !!ready ? <Link /> : null}
                </div>
            `,
        },
        {
            input: codeBlock`
                <div>
                    {!!ready || count ? <Link /> : null}
                </div>
            `,
        },
        {
            input: codeBlock`
                <div>
                    {count ?? false ? <Link /> : null}
                </div>
            `,
        },
        {
            input: codeBlock`
                <div>
                    {(count as unknown as boolean) ? <Link /> : null}
                </div>
            `,
            name: "keeps a numeric condition cast to boolean",
        },
        {
            ...typed,
            input: codeBlock`
                declare const ready: boolean | number;

                <div>
                    {ready ? <Link /> : null}
                </div>;
            `,
            name: "keeps a condition that could be boolean or numeric",
        },
        {
            ...typed,
            input: codeBlock`
                declare const item: { id: string } | 0 | null;

                <div>{item ? <Link /> : null}</div>;
            `,
            name: "keeps an object condition that could render zero",
        },
        {
            ...typed,
            input: codeBlock`
                type Count = number & { readonly brand: unique symbol };
                declare const count: Count;
                declare const value: {};

                <div>
                    {count ? <Link /> : null}
                    {value ? <Link /> : null}
                </div>;
            `,
            name: "keeps structurally object-like conditions that could render zero",
        },
        {
            ...typed,
            input: codeBlock`
                declare const ready: any;

                <div>
                    {ready ? <Link /> : null}
                </div>;
            `,
            name: "keeps an any-typed condition",
        },
    ].map(({ input, ...options }) => ({ ...options, code: input })),
});
