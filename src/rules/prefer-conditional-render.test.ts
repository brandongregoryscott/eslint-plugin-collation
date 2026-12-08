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
                expected: "<nav>{links.length > 0 && <Link />}</nav>",
                input: "<nav>{links.length > 0 ? <Link /> : null}</nav>",
            },
            {
                expected: "<>{!hidden && <><Link /></>}</>",
                input: "<>{!hidden ? <><Link /></> : (null)}</>",
            },
            {
                expected:
                    "<main>{enabled ? ((!!ready || count > 0) && <Link />) : <Fallback />}</main>",
                input: "<main>{enabled ? (!!ready || count > 0 ? <Link /> : null) : <Fallback />}</main>",
            },
            {
                expected: "<main>{(enabled ?? (!!ready && <Link />))}</main>",
                input: "<main>{(enabled ?? (!!ready ? (<Link />) : null))}</main>",
            },
            {
                expected: "<main>{(count || !!ready) && <Link />}</main>",
                input: "<main>{(count || !!ready) ? <Link /> : null}</main>",
            },
            {
                ...typed,
                expected:
                    "declare const ready: boolean | undefined; <div>{ready && <Link />}</div>;",
                input: "declare const ready: boolean | undefined; <div>{ready ? <Link /> : null}</div>;",
            },
            {
                expected: null,
                input: "<div>{!!ready ? <Link /> : /* otherwise */ null}</div>",
            },
        ].map(({ expected, input, ...options }) => ({
            ...options,
            code: input,
            errors: [
                {
                    messageId: "preferConditionalRender" as const,
                    suggestions: null,
                },
            ],
            output: expected,
        })),
        ...[
            {
                expected: "const View = () => !!ready && <Link />;",
                input: "const View = () => !!ready ? <Link /> : null;",
            },
            {
                expected:
                    "import { Component } from 'react'; class View extends Component { render() { return !!ready && <Link />; } }",
                input: "import { Component } from 'react'; class View extends Component { render() { return !!ready ? <Link /> : null; } }",
            },
        ].map(({ expected, input }) => ({
            code: input,
            errors: [
                {
                    messageId: "preferConditionalRender" as const,
                    suggestions: [
                        {
                            messageId: "useLogicalAnd" as const,
                            output: expected,
                        },
                    ],
                },
            ],
            output: null,
        })),
    ],
    valid: [
        { input: "const value = count > 0 ? count : null;" },
        { input: "const value = !!ready ? <Link /> : null;" },
        { input: "function makeValue() { return !!ready ? <Link /> : null; }" },
        {
            input: "function View(): JSX.Element | null { return !!ready ? <Link /> : null; }",
        },
        {
            input: "const View: () => JSX.Element | null = () => !!ready ? <Link /> : null;",
        },
        {
            input: "const View = () => (!!ready ? <Link /> : null) satisfies JSX.Element | null;",
        },
        {
            input: "const View = () => { const callback = () => !!ready ? <Link /> : null; return <div>{callback()}</div>; };",
        },
        { input: "<div>{!!ready ? value : null}</div>" },
        { input: "<div>{!!ready ? <Link /> : undefined}</div>" },
        { input: "<div>{!!ready ? <Link /> : <Fallback />}</div>" },
        { input: "<Panel content={!!ready ? <Link /> : null} />" },
        { input: "<Panel>{!!ready ? <Link /> : null}</Panel>" },
        { input: "<UI.Panel>{!!ready ? <Link /> : null}</UI.Panel>" },
        { input: "<textarea>{!!ready ? <Link /> : null}</textarea>" },
        { input: "<title>{!!ready ? <Link /> : null}</title>" },
        { input: "<input>{!!ready ? <Link /> : null}</input>" },
        {
            input: "<div dangerouslySetInnerHTML={html}>{!!ready ? <Link /> : null}</div>",
        },
        { input: "<div {...props}>{!!ready ? <Link /> : null}</div>" },
        { input: "<div>{String(!!ready ? <Link /> : null)}</div>" },
        { input: "<div>{(!!ready ? <Link /> : null) ?? <Fallback />}</div>" },
        { input: "<div>{count ? <Link /> : null}</div>" },
        { input: "<div>{0 ? <Link /> : null}</div>" },
        { input: "<div>{NaN ? <Link /> : null}</div>" },
        { input: "<div>{count && !!ready ? <Link /> : null}</div>" },
        { input: "<div>{!!ready || count ? <Link /> : null}</div>" },
        { input: "<div>{count ?? false ? <Link /> : null}</div>" },
        {
            input: "<div>{(count as unknown as boolean) ? <Link /> : null}</div>",
        },
        {
            ...typed,
            input: "declare const ready: boolean | number; <div>{ready ? <Link /> : null}</div>;",
        },
        {
            ...typed,
            input: "declare const ready: any; <div>{ready ? <Link /> : null}</div>;",
        },
    ].map(({ input, ...options }) => ({ ...options, code: input })),
});
