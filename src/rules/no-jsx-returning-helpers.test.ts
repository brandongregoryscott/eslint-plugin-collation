import { codeBlock } from "common-tags";
import { createTsxRuleTester } from "../test/test-utils";
import { noJsxReturningHelpers } from "./no-jsx-returning-helpers";

const ruleTester = createTsxRuleTester();

ruleTester.run("no-jsx-returning-helpers", noJsxReturningHelpers, {
    invalid: [
        {
            code: codeBlock`
                function renderBadge(props: BadgeProps) {
                    return <span>{props.label}</span>;
                }

                const View = () => (
                    <div>
                        {renderBadge(props)}
                        {renderBadge({ label: 'new' })}
                    </div>
                );
            `,
            errors: [
                {
                    messageId: "jsxReturningHelper",
                    suggestions: [
                        {
                            data: { componentName: "Badge" },
                            messageId: "convertToComponent",
                            output: codeBlock`
                                function Badge({ props }: { props: BadgeProps }) {
                                    return <span>{props.label}</span>;
                                }

                                const View = () => (
                                    <div>
                                        <Badge props={props} />
                                        <Badge props={{ label: 'new' }} />
                                    </div>
                                );
                            `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                const makeBadge = props => <span />;

                const View = () => (
                    <>{makeBadge(getProps())}</>
                );
            `,
            errors: [
                {
                    messageId: "jsxReturningHelper",
                    suggestions: [
                        {
                            messageId: "convertToComponent",
                            output: codeBlock`
                                const MakeBadge = ({ props }) => <span />;

                                const View = () => (
                                    <><MakeBadge props={getProps()} /></>
                                );
                            `,
                        },
                    ],
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                const renderBadge = function (key) {
                    return <span>{key}</span>;
                };

                const View = () => (
                    <>{renderBadge('a')}</>
                );
            `,
            errors: [
                {
                    messageId: "jsxReturningHelper",
                    suggestions: [
                        {
                            messageId: "convertToComponent",
                            output: codeBlock`
                                const Badge = function ({ value: key }) {
                                    return <span>{key}</span>;
                                };

                                const View = () => (
                                    <><Badge value={'a'} /></>
                                );
                            `,
                        },
                    ],
                },
            ],
            output: null,
        },
        ...[
            {
                code: codeBlock`
                    function renderBadge(props) {
                        return <span {...props} />;
                    }
                `,
                helperName: "renderBadge",
            },
            {
                code: codeBlock`
                    const renderBadge = () => (
                        <>
                            <Badge />
                        </>
                    );
                `,
                helperName: "renderBadge",
            },
            {
                code: codeBlock`
                    const renderBadge = function () {
                        return <Badge />;
                    };
                `,
                helperName: "renderBadge",
            },
            {
                code: codeBlock`
                    const renderBadge = (visible) =>
                        visible ? (<Badge /> as ReactNode) : null;
                `,
                helperName: "renderBadge",
            },
            {
                code: codeBlock`
                    const renderBadge = (() =>
                        visible && (<Badge /> satisfies ReactNode)) as Renderer;
                `,
                helperName: "renderBadge",
            },
            {
                code: codeBlock`
                    function renderBadge() {
                        if (visible) {
                            return (<Badge />)!;
                        }

                        return null;
                    }
                `,
                helperName: "renderBadge",
            },
            {
                code: codeBlock`
                    const helpers = {
                        Badge() {
                            return <span />;
                        },
                    };
                `,
                helperName: "Badge",
            },
            {
                code: codeBlock`
                    const helpers = {
                        "render-badge": () => <Badge />,
                    };
                `,
                helperName: '"render-badge"',
            },
            {
                code: codeBlock`
                    class Widgets {
                        render() {
                            return <Badge />;
                        }
                    }
                `,
                helperName: "render",
            },
            {
                code: codeBlock`
                    class Panel extends React.Component {
                        static render() {
                            return <Badge />;
                        }
                    }
                `,
                helperName: "render",
            },
            {
                code: codeBlock`
                    class Panel extends React.Component {
                        #renderBadge() {
                            return <Badge />;
                        }
                    }
                `,
                helperName: "#renderBadge",
            },
            {
                code: codeBlock`
                    class Panel extends React.Component {
                        renderBadge = () => <Badge />;
                    }
                `,
                helperName: "renderBadge",
            },
            {
                code: codeBlock`
                    items.map(function renderItem(item) {
                        return <Item key={item.id} />;
                    });
                `,
                helperName: "renderItem",
            },
            {
                code: codeBlock`
                    export function renderBadge(props) {
                        return <span />;
                    }

                    const View = () => <>{renderBadge(props)}</>;
                `,
                helperName: "renderBadge",
            },
            {
                code: codeBlock`
                    function renderBadge(props) {
                        return <span />;
                    }

                    export { renderBadge };

                    const View = () => <>{renderBadge(props)}</>;
                `,
                helperName: "renderBadge",
            },
            {
                code: codeBlock`
                    function renderBadge(props) {
                        return <span />;
                    }

                    const badge = renderBadge(props);
                    const View = () => <>{renderBadge(props)}</>;
                `,
                helperName: "renderBadge",
            },
            {
                code: codeBlock`
                    function renderBadge(props) {
                        return <span />;
                    }

                    const View = ({ Badge }) => <>{renderBadge(props)}</>;
                `,
                helperName: "renderBadge",
            },
            {
                code: codeBlock`
                    function renderBadge(props) {
                        return <span />;
                    }

                    const View = () => (
                        <>
                            <Badge />
                            {renderBadge(props)}
                        </>
                    );
                `,
                helperName: "renderBadge",
            },
            {
                code: codeBlock`
                    function renderBadge(props) {
                        return <span />;
                    }

                    const View = () => <>{renderBadge(/* keep */ props)}</>;
                `,
                helperName: "renderBadge",
            },
            {
                code: codeBlock`
                    function renderBadge(props) {
                        return <span />;
                    }

                    const View = () => <>{renderBadge(<>{renderBadge(props)}</>)}</>;
                `,
                helperName: "renderBadge",
            },
            {
                code: codeBlock`
                    function renderBadge(props) {
                        return <span />;
                    }

                    const View = () => <div child={renderBadge(props)} />;
                `,
                helperName: "renderBadge",
            },
            {
                code: codeBlock`
                    function renderBadge(props) {
                        return <span>{arguments.length}</span>;
                    }

                    const View = () => <>{renderBadge(props)}</>;
                `,
                helperName: "renderBadge",
            },
        ].map(({ code, helperName }) => ({
            code,
            errors: [
                {
                    data: { name: helperName },
                    messageId: "jsxReturningHelper" as const,
                    suggestions: null,
                },
            ],
            output: null,
        })),
        {
            code: codeBlock`
                function makeRenderer() {
                    function renderBadge() {
                        return <Badge />;
                    }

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
        codeBlock`
            function Badge() {
                return <span />;
            }
        `,
        codeBlock`
            const Badge = () => <span />;
        `,
        codeBlock`
            export default function badge() {
                return <span />;
            }
        `,
        codeBlock`
            import type { FC as Component } from 'react';

            const badge: Component = () => <span />;
        `,
        codeBlock`
            import { forwardRef as wrap } from 'react';

            const Badge = wrap(function badge() {
                return <span />;
            });
        `,
        codeBlock`
            import { PureComponent as Base } from 'react';

            class Badge extends Base {
                render() {
                    return <span />;
                }
            }
        `,
        codeBlock`
            class Badge extends React.Component {
                render = () => <span />;
            }
        `,
        codeBlock`
            items.map(item => <Item key={item.id} />);
        `,
        codeBlock`
            items.map(function (item) {
                return <Item key={item.id} />;
            });
        `,
        codeBlock`
            function toLabel(item) {
                return item.label;
            }
        `,
        codeBlock`
            function logBadge() {
                log(<Badge />);
            }
        `,
        codeBlock`
            function renderItems(items) {
                return items.map(item => <Item key={item.id} />);
            }
        `,
        codeBlock`
            function makeRenderer() {
                return () => <Badge />;
            }
        `,
    ],
});
