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
            [
                "<nav>{links.length > 0 ? <Link /> : null}</nav>",
                "<nav>{links.length > 0 && <Link />}</nav>",
            ],
            [
                "<>{!hidden ? <><Link /></> : (null)}</>",
                "<>{!hidden && <><Link /></>}</>",
            ],
            [
                "const View = () => !!ready ? <Link /> : null;",
                "const View = () => !!ready && <Link />;",
            ],
            [
                "import { Component } from 'react'; class View extends Component { render() { return !!ready ? <Link /> : null; } }",
                "import { Component } from 'react'; class View extends Component { render() { return !!ready && <Link />; } }",
            ],
            [
                "<main>{enabled ? (!!ready || count > 0 ? <Link /> : null) : <Fallback />}</main>",
                "<main>{enabled ? ((!!ready || count > 0) && <Link />) : <Fallback />}</main>",
            ],
            [
                "<main>{(enabled ?? (!!ready ? (<Link />) : null))}</main>",
                "<main>{(enabled ?? (!!ready && <Link />))}</main>",
            ],
            [
                "<main>{(count || !!ready) ? <Link /> : null}</main>",
                "<main>{(count || !!ready) && <Link />}</main>",
            ],
        ].map(([code, output]) => ({
            code,
            errors: [
                {
                    messageId: "preferConditionalRender" as const,
                    suggestions: [
                        { messageId: "useLogicalAnd" as const, output },
                    ],
                },
            ],
            output: null,
        })),
        {
            ...typed,
            code: "declare const ready: boolean | undefined; <div>{ready ? <Link /> : null}</div>;",
            errors: [
                {
                    messageId: "preferConditionalRender",
                    suggestions: [
                        {
                            messageId: "useLogicalAnd",
                            output: "declare const ready: boolean | undefined; <div>{ready && <Link />}</div>;",
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: "<div>{!!ready ? <Link /> : /* otherwise */ null}</div>",
            errors: [
                {
                    messageId: "preferConditionalRender",
                    suggestions: null,
                },
            ],
            output: null,
        },
    ],
    valid: [
        "const value = count > 0 ? count : null;",
        "const value = !!ready ? <Link /> : null;",
        "function makeValue() { return !!ready ? <Link /> : null; }",
        "function View(): JSX.Element | null { return !!ready ? <Link /> : null; }",
        "const View: () => JSX.Element | null = () => !!ready ? <Link /> : null;",
        "const View = () => (!!ready ? <Link /> : null) satisfies JSX.Element | null;",
        "const View = () => { const callback = () => !!ready ? <Link /> : null; return <div>{callback()}</div>; };",
        "<div>{!!ready ? value : null}</div>",
        "<div>{!!ready ? <Link /> : undefined}</div>",
        "<div>{!!ready ? <Link /> : <Fallback />}</div>",
        "<Panel content={!!ready ? <Link /> : null} />",
        "<Panel>{!!ready ? <Link /> : null}</Panel>",
        "<UI.Panel>{!!ready ? <Link /> : null}</UI.Panel>",
        "<textarea>{!!ready ? <Link /> : null}</textarea>",
        "<title>{!!ready ? <Link /> : null}</title>",
        "<input>{!!ready ? <Link /> : null}</input>",
        "<div dangerouslySetInnerHTML={html}>{!!ready ? <Link /> : null}</div>",
        "<div {...props}>{!!ready ? <Link /> : null}</div>",
        "<div>{String(!!ready ? <Link /> : null)}</div>",
        "<div>{(!!ready ? <Link /> : null) ?? <Fallback />}</div>",
        "<div>{count ? <Link /> : null}</div>",
        "<div>{0 ? <Link /> : null}</div>",
        "<div>{NaN ? <Link /> : null}</div>",
        "<div>{count && !!ready ? <Link /> : null}</div>",
        "<div>{!!ready || count ? <Link /> : null}</div>",
        "<div>{count ?? false ? <Link /> : null}</div>",
        "<div>{(count as unknown as boolean) ? <Link /> : null}</div>",
        {
            ...typed,
            code: "declare const ready: boolean | number; <div>{ready ? <Link /> : null}</div>;",
        },
        {
            ...typed,
            code: "declare const ready: any; <div>{ready ? <Link /> : null}</div>;",
        },
    ],
});
