import { codeBlock } from "common-tags";
import tsEslint from "typescript-eslint";
import { RuleTester } from "../test/test-utils";
import { oneReactComponentPerFile } from "./one-react-component-per-file";

const ruleTester = new RuleTester({
    languageOptions: {
        parser: tsEslint.parser,
        parserOptions: { ecmaFeatures: { jsx: true } },
    },
});

const EXTRA_COMPONENT = {
    messageId: "extractComponent",
    suggestions: null,
} as const;

ruleTester.run("one-react-component-per-file", oneReactComponentPerFile, {
    invalid: [
        {
            code: codeBlock`
                export function Page() { return <main />; }
                const Header = () => <header />;
                const Footer = function FooterView() { return <footer />; };
            `,
            errors: [
                { ...EXTRA_COMPONENT, line: 2 },
                { ...EXTRA_COMPONENT, line: 3 },
            ],
            name: "reports each additional function component in source order",
            output: null,
        },
        {
            code: codeBlock`
                import * as UI from "react";
                import { forwardRef as withRef } from "react";
                const Page = UI.memo(() => <main />);
                const Header = UI.memo(withRef((props, ref) => null));
            `,
            errors: [{ ...EXTRA_COMPONENT, line: 4 }],
            name: "counts a chain of React wrappers as one component",
            output: null,
        },
        {
            code: codeBlock`
                import type { FC as Component } from "react";
                const Page: Component = () => null;
                export default () => <footer />;
            `,
            errors: [{ ...EXTRA_COMPONENT, line: 3 }],
            name: "counts React-typed and anonymous default components",
            output: null,
        },
        {
            code: codeBlock`
                import React, { Component as BaseComponent } from "react";
                class Page extends BaseComponent {}
                const Header = class extends React.PureComponent {};
            `,
            errors: [{ ...EXTRA_COMPONENT, line: 3 }],
            name: "counts class declarations and class expressions",
            output: null,
        },
        {
            code: codeBlock`
                function Page() {
                    function Header() { return <header />; }
                    return <main><Header /></main>;
                }
            `,
            errors: [{ ...EXTRA_COMPONENT, line: 2 }],
            name: "counts nested component definitions",
            output: null,
        },
    ],
    valid: [
        {
            code: codeBlock`
                export const Page = () => <main />;
            `,
            name: "allows a single component",
        },
        {
            code: codeBlock`
                const renderLabel = (text) => <span>{text}</span>;
                function Normalize(text) { return text.trim(); }
                class Formatter {
                    render() { return <span />; }
                }
                const Page = () => <main>{renderLabel(Normalize(" Hello "))}</main>;
            `,
            name: "allows regular helpers and JSX render helpers",
        },
        {
            code: codeBlock`
                import { memo as otherMemo, Component } from "./other";
                import { memo } from "react";
                const value = otherMemo(() => 42);
                class Formatter extends Component {}
                function transform(memo) { return memo(() => 42); }
                function Page() { return <main />; }
                export default memo(Page, (previous, next) => previous === next);
            `,
            name: "ignores unrelated or shadowed wrappers and repeated component references",
        },
    ],
});
