import { codeBlock } from "common-tags";
import tsEslint from "typescript-eslint";
import { RuleTester } from "../test/test-utils";
import { noJsxReturningHelpers } from "./no-jsx-returning-helpers";

const ruleTester = new RuleTester({
    languageOptions: {
        parser: tsEslint.parser,
        parserOptions: { ecmaFeatures: { jsx: true } },
    },
});

ruleTester.run("no-jsx-returning-helpers", noJsxReturningHelpers, {
    invalid: [
        ...[
            [
                "function renderBadge(props) { return <span {...props} />; }",
                "renderBadge",
            ],
            ["const renderBadge = () => <><Badge /></>;", "renderBadge"],
            [
                "const renderBadge = function () { return <Badge />; };",
                "renderBadge",
            ],
            [
                "const renderBadge = (visible) => visible ? (<Badge /> as ReactNode) : null;",
                "renderBadge",
            ],
            [
                "const renderBadge = (() => visible && (<Badge /> satisfies ReactNode)) as Renderer;",
                "renderBadge",
            ],
            [
                "function renderBadge() { if (visible) { return (<Badge />)!; } return null; }",
                "renderBadge",
            ],
            ["const helpers = { Badge() { return <span />; } };", "Badge"],
            [
                'const helpers = { "render-badge": () => <Badge /> };',
                '"render-badge"',
            ],
            ["class Widgets { render() { return <Badge />; } }", "render"],
            [
                "class Panel extends React.Component { static render() { return <Badge />; } }",
                "render",
            ],
            [
                "class Panel extends React.Component { #renderBadge() { return <Badge />; } }",
                "#renderBadge",
            ],
            [
                "class Panel extends React.Component { renderBadge = () => <Badge />; }",
                "renderBadge",
            ],
            [
                "items.map(function renderItem(item) { return <Item key={item.id} />; });",
                "renderItem",
            ],
        ].map(([code, name]) => ({
            code,
            errors: [
                {
                    data: { name },
                    messageId: "jsxReturningHelper" as const,
                    suggestions: null,
                },
            ],
            output: null,
        })),
        {
            code: codeBlock`
                function makeRenderer() {
                    function renderBadge() { return <Badge />; }
                    return renderBadge;
                }
            `,
            errors: [
                {
                    column: 14,
                    data: { name: "renderBadge" },
                    line: 2,
                    messageId: "jsxReturningHelper",
                    suggestions: null,
                },
            ],
            output: null,
        },
    ],
    valid: [
        "function Badge() { return <span />; }",
        "const Badge = () => <span />;",
        "export default function badge() { return <span />; }",
        "import type { FC as Component } from 'react'; const badge: Component = () => <span />;",
        "import { forwardRef as wrap } from 'react'; const Badge = wrap(function badge() { return <span />; });",
        "import { PureComponent as Base } from 'react'; class Badge extends Base { render() { return <span />; } }",
        "class Badge extends React.Component { render = () => <span />; }",
        "items.map(item => <Item key={item.id} />);",
        "items.map(function (item) { return <Item key={item.id} />; });",
        "function toLabel(item) { return item.label; }",
        "function logBadge() { log(<Badge />); }",
        "function renderItems(items) { return items.map(item => <Item key={item.id} />); }",
        "function makeRenderer() { return () => <Badge />; }",
    ],
});
