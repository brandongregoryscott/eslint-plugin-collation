import type { FlatConfig } from "@typescript-eslint/utils/ts-eslint";
import { Linter } from "@typescript-eslint/utils/ts-eslint";
import { codeBlock } from "common-tags";
import tsEslint from "typescript-eslint";
import { describe, expect, it } from "vitest";
import { rules } from "../index";
import { RuleTester } from "../test/test-utils";
import { sortModule } from "./sort-module";

const ruleTester = new RuleTester({
    languageOptions: {
        parser: tsEslint.parser,
        parserOptions: { ecmaFeatures: { jsx: true } },
    },
});

ruleTester.run("sort-module", sortModule, {
    invalid: [
        {
            code: codeBlock`
                export { UserService };
                function normalize(options: NormalizeOptions) {
                    return options.name.trim();
                }
                type NormalizeOptions = { name: string };
                class UserService implements Service {
                    getName() { return normalize({ name: DEFAULT_NAME }); }
                }
                const DEFAULT_NAME = "Guest";
                import "./bootstrap";
                interface Service { getName(): string }
            `,
            errors: [
                {
                    data: { actual: "exports", expected: "imports" },
                    line: 1,
                    messageId: "moduleOrder",
                },
            ],
            name: "reorders a service from imports through exports",
            output: codeBlock`
                import "./bootstrap";
                interface Service { getName(): string }
                type NormalizeOptions = { name: string };
                const DEFAULT_NAME = "Guest";
                class UserService implements Service {
                    getName() { return normalize({ name: DEFAULT_NAME }); }
                }
                function normalize(options: NormalizeOptions) {
                    return options.name.trim();
                }
                export { UserService };
            `,
        },
        {
            code: codeBlock`
                type FormatOptions = { uppercase: boolean };
                function format(options: FormatOptions) {
                    return options.uppercase ? "OK" : "ok";
                }
                export async function getUser(request: UserRequest) {
                    return { id: request.id, status: format({ uppercase: false }) };
                }
                type UserRequest = { id: string };
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "prioritizes an inline exported async controller and its request type",
            output: codeBlock`
                type UserRequest = { id: string };
                type FormatOptions = { uppercase: boolean };
                export async function getUser(request: UserRequest) {
                    return { id: request.id, status: format({ uppercase: false }) };
                }
                function format(options: FormatOptions) {
                    return options.uppercase ? "OK" : "ok";
                }
            `,
        },
        {
            code: codeBlock`
                type UtilityOptions = { fallback: string };
                const fallback = ({ fallback }: UtilityOptions) => fallback;
                const handle = (request: Request) => request.id || fallback({ fallback: "guest" });
                interface Request { id: string }
                export { handle as GET };
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "recognizes an aliased public arrow function as the controller",
            output: codeBlock`
                interface Request { id: string }
                type UtilityOptions = { fallback: string };
                const handle = (request: Request) => request.id || fallback({ fallback: "guest" });
                const fallback = ({ fallback }: UtilityOptions) => fallback;
                export { handle as GET };
            `,
        },
        {
            code: codeBlock`
                type LoggingOptions = { prefix: string };
                type ServiceOptions = { region: string };
                function log(options: LoggingOptions) { return options.prefix; }
                export class Service {
                    constructor(private readonly options: ServiceOptions) {}
                    info(options: LoggingOptions) { return this.options.region + log(options); }
                }
            `,
            errors: [
                { messageId: "moduleOrder" },
                { messageId: "moduleOrder" },
            ],
            name: "prioritizes constructor options and leaves method options among utility types",
            output: codeBlock`
                type ServiceOptions = { region: string };
                type LoggingOptions = { prefix: string };
                export class Service {
                    constructor(private readonly options: ServiceOptions) {}
                    info(options: LoggingOptions) { return this.options.region + log(options); }
                }
                function log(options: LoggingOptions) { return options.prefix; }
            `,
        },
        {
            code: codeBlock`
                type Label = string;
                type Handler = (input: string) => string;
                const normalize = (label: Label) => label.trim();
                const post: Handler = (body) => normalize(body);
                export { post as POST };
            `,
            errors: [
                { messageId: "moduleOrder" },
                { messageId: "moduleOrder" },
            ],
            name: "prioritizes an exported arrow function's callable type annotation",
            output: codeBlock`
                type Handler = (input: string) => string;
                type Label = string;
                const post: Handler = (body) => normalize(body);
                const normalize = (label: Label) => label.trim();
                export { post as POST };
            `,
        },
        {
            code: codeBlock`
                interface UtilityContract {}
                class Decoder implements UtilityContract {}
                export function createService(input: ServiceOptions) {
                    return { name: input.name, decoder: new Decoder() };
                }
                type ServiceOptions = { name: string };
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "chooses the exported service function ahead of an internal class",
            output: codeBlock`
                type ServiceOptions = { name: string };
                interface UtilityContract {}
                export function createService(input: ServiceOptions) {
                    return { name: input.name, decoder: new Decoder() };
                }
                class Decoder implements UtilityContract {}
            `,
        },
        {
            code: codeBlock`
                function helper() { return 200; }
                function handler() { return helper(); }
                export = handler;
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "recognizes the entry point of a TypeScript export assignment",
            output: codeBlock`
                function handler() { return helper(); }
                function helper() { return 200; }
                export = handler;
            `,
        },
        {
            code: codeBlock`
                function fallback() { return 404; }
                function handle() { return fallback(); }
                export default handle;
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "recognizes a function referenced by a default export",
            output: codeBlock`
                function handle() { return fallback(); }
                function fallback() { return 404; }
                export default handle;
            `,
        },
        {
            code: codeBlock`
                function helper() { return 3; }
                function handle() { return helper(); }
                export { handle as default, helper };
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "prioritizes the default entry point in an export list",
            output: codeBlock`
                function handle() { return helper(); }
                function helper() { return 3; }
                export { handle as default, helper };
            `,
        },
        {
            code: codeBlock`
                function normalize() { return "ok"; }
                function healthCheck() { return normalize(); }
                export { healthCheck, normalize };
            `,
            errors: [{ messageId: "moduleOrder" }],
            filename: "src/controllers/health-check.ts",
            name: "uses a filename match to distinguish a public entry point from public helpers",
            output: codeBlock`
                function healthCheck() { return normalize(); }
                function normalize() { return "ok"; }
                export { healthCheck, normalize };
            `,
        },
        {
            code: codeBlock`
                function log() {}
                function startWorker() { log(); }
            `,
            errors: [{ messageId: "moduleOrder" }],
            filename: "src/start-worker.ts",
            name: "recognizes a filename-matching function in a module without exports",
            output: codeBlock`
                function startWorker() { log(); }
                function log() {}
            `,
        },
        {
            code: codeBlock`
                function format(value: string) { return value.trim(); }
                function post(body: string) { return format(body); }
                async function get() { return format("data"); }
                export { get, post };
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "keeps peer API handlers in source order even when their export list differs",
            output: codeBlock`
                function post(body: string) { return format(body); }
                async function get() { return format("data"); }
                function format(value: string) { return value.trim(); }
                export { get, post };
            `,
        },
        {
            code: codeBlock`
                function normalize(x: string) { return x.trim(); }
                export function handle(input: Request): string;
                export function handle(input: Request) { return normalize(input.id); }
                interface Request { id: string }
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "keeps a primary function overload with its implementation",
            output: codeBlock`
                interface Request { id: string }
                export function handle(input: Request): string;
                export function handle(input: Request) { return normalize(input.id); }
                function normalize(x: string) { return x.trim(); }
            `,
        },
        {
            code: codeBlock`
                type Metadata = string;
                export declare function handle(input: Request): Metadata;
                interface Request { id: string }
            `,
            errors: [{ messageId: "moduleOrder" }],
            filename: "handler.d.ts",
            name: "recognizes the request type in an ambient API declaration",
            output: codeBlock`
                interface Request { id: string }
                type Metadata = string;
                export declare function handle(input: Request): Metadata;
            `,
        },
        {
            code: codeBlock`
                type FormatOptions = { uppercase: boolean };
                const format = function(value: string, options: FormatOptions) {
                    return options.uppercase ? value.toUpperCase() : value;
                };
                const Badge = ({ label }: BadgeProps) => <span>{format(label, OPTIONS)}</span>;
                const OPTIONS = { uppercase: true } as const;
                interface BadgeProps { label: string }
                export { Badge };
            `,
            errors: [{ messageId: "moduleOrder" }],
            filename: "Badge.tsx",
            name: "orders a JSX component, its props, constants, and a function-expression helper",
            output: codeBlock`
                interface BadgeProps { label: string }
                type FormatOptions = { uppercase: boolean };
                const OPTIONS = { uppercase: true } as const;
                const Badge = ({ label }: BadgeProps) => <span>{format(label, OPTIONS)}</span>;
                const format = function(value: string, options: FormatOptions) {
                    return options.uppercase ? value.toUpperCase() : value;
                };
                export { Badge };
            `,
        },
        {
            code: codeBlock`
                import type { FC as Component } from "react";
                type Metadata = { title: string };
                const Panel: Component<PanelProps> = () => null;
                type PanelProps = { visible: boolean };
                export { Panel };
            `,
            errors: [{ messageId: "moduleOrder" }],
            filename: "Panel.tsx",
            name: "promotes props from an aliased React.FC annotation",
            output: codeBlock`
                import type { FC as Component } from "react";
                type PanelProps = { visible: boolean };
                type Metadata = { title: string };
                const Panel: Component<PanelProps> = () => null;
                export { Panel };
            `,
        },
        {
            code: codeBlock`
                import type { FC } from "react";
                type Metadata = string;
                const Panel = (() => null) satisfies FC<PanelProps>;
                type PanelProps = { visible: boolean };
            `,
            errors: [{ messageId: "moduleOrder" }],
            filename: "Panel.tsx",
            name: "promotes props from a React component satisfies annotation",
            output: codeBlock`
                import type { FC } from "react";
                type PanelProps = { visible: boolean };
                type Metadata = string;
                const Panel = (() => null) satisfies FC<PanelProps>;
            `,
        },
        {
            code: codeBlock`
                import { forwardRef as forward, memo } from "react";
                type LabelOptions = string;
                function format(label: LabelOptions) { return label.trim(); }
                const Label = memo(forward<HTMLSpanElement, Props>((props, ref) => (
                    <span ref={ref}>{format(props.label)}</span>
                )));
                interface Props { label: string }
                export { Label };
            `,
            errors: [{ messageId: "moduleOrder" }],
            filename: "Label.tsx",
            name: "finds props in nested React wrappers with aliased forwardRef",
            output: codeBlock`
                import { forwardRef as forward, memo } from "react";
                interface Props { label: string }
                type LabelOptions = string;
                const Label = memo(forward<HTMLSpanElement, Props>((props, ref) => (
                    <span ref={ref}>{format(props.label)}</span>
                )));
                function format(label: LabelOptions) { return label.trim(); }
                export { Label };
            `,
        },
        {
            code: codeBlock`
                import { memo } from "react";
                const View = memo<Props>(render);
                type Props = { label: string };
                function render(props: Props) { return <span>{props.label}</span>; }
                export { View };
            `,
            errors: [{ messageId: "moduleOrder" }],
            filename: "View.tsx",
            name: "recognizes a React wrapper around an existing function",
            output: codeBlock`
                import { memo } from "react";
                type Props = { label: string };
                const View = memo<Props>(render);
                function render(props: Props) { return <span>{props.label}</span>; }
                export { View };
            `,
        },
        {
            code: codeBlock`
                import { PureComponent as Base } from "react";
                type Utility = string;
                class Widget extends Base<Props> {
                    render() { return <div>{this.props.text}</div>; }
                }
                interface Props { text: string }
                export { Widget };
            `,
            errors: [{ messageId: "moduleOrder" }],
            filename: "Widget.tsx",
            name: "promotes props for a React class with an aliased superclass",
            output: codeBlock`
                import { PureComponent as Base } from "react";
                interface Props { text: string }
                type Utility = string;
                class Widget extends Base<Props> {
                    render() { return <div>{this.props.text}</div>; }
                }
                export { Widget };
            `,
        },
        {
            code: codeBlock`
                type Unrelated = string;
                const Service = class implements Contract {};
                const META = ["service", { version: 1 }];
                interface Contract {}
                export { Service };
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "orders a class expression and a passive nested constant",
            output: codeBlock`
                interface Contract {}
                type Unrelated = string;
                const META = ["service", { version: 1 }];
                const Service = class implements Contract {};
                export { Service };
            `,
        },
        {
            code: codeBlock`
                type FormatOptions = string;
                function format(text: FormatOptions) { return text.trim(); }
                export default function (request: Request) { return format(request.id); }
                type Request = { id: string };
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "keeps an anonymous inline default function in the primary section",
            output: codeBlock`
                type Request = { id: string };
                type FormatOptions = string;
                export default function (request: Request) { return format(request.id); }
                function format(text: FormatOptions) { return text.trim(); }
            `,
        },
        {
            code: codeBlock`
                function format(text: string) { return text.trim(); }
                export default (request: Request) => format(request.id);
                type Request = { id: string };
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "recognizes an anonymous default arrow controller",
            output: codeBlock`
                type Request = { id: string };
                export default (request: Request) => format(request.id);
                function format(text: string) { return text.trim(); }
            `,
        },
        {
            code: codeBlock`
                function helper() {}
                export default class implements Service {}
                interface Service {}
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "keeps an anonymous default class with its primary interface",
            output: codeBlock`
                interface Service {}
                export default class implements Service {}
                function helper() {}
            `,
        },
        {
            code: codeBlock`
                export { VALUE };
                import "second";
                import "first";
                const VALUE = 1;
                export { type Other } from "./types";
                export * as api from "./api";
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "puts imports and declarations before local exports while preserving request order",
            output: codeBlock`
                import "second";
                import "first";
                const VALUE = 1;
                export { VALUE };
                export { type Other } from "./types";
                export * as api from "./api";
            `,
        },
        {
            code: codeBlock`
                export type { Contract } from "./types";
                import "./setup";
                type Local = string;
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "moves an erased type re-export past a runtime import",
            output: codeBlock`
                import "./setup";
                type Local = string;
                export type { Contract } from "./types";
            `,
        },
        {
            code: codeBlock`
                function helper() {}
                import dependency = require("dependency");
                enum Status { Ready }
                export { dependency, Status };
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "orders TypeScript import-equals and enums without exchanging eager statements",
            output: codeBlock`
                import dependency = require("dependency");
                enum Status { Ready }
                function helper() {}
                export { dependency, Status };
            `,
        },
        {
            code: codeBlock`
                /*! Copyright Acme */
                "use client";

                /** Internal renderer. */
                function helper() {} // preserve trailing comment

                // Module dependency.
                import "./setup";
                // Public service.
                class Service {
                    /* keep method comment */
                    render() { helper(); }
                }

                // End of generated content.
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "preserves directives and file comments and moves declaration comments with their owners",
            output: codeBlock`
                /*! Copyright Acme */
                "use client";

                // Module dependency.
                import "./setup";

                // Public service.
                class Service {
                    /* keep method comment */
                    render() { helper(); }
                }
                /** Internal renderer. */
                function helper() {} // preserve trailing comment

                // End of generated content.
            `,
        },
        {
            code: '/// <reference types="node" />\r\nfunction helper() {}\r\n\r\n// A value\r\nconst VALUE = 1\r\n',
            errors: [{ messageId: "moduleOrder" }],
            name: "preserves CRLF, a triple-slash reference, and semicolon-free declarations",
            output: '/// <reference types="node" />\r\n// A value\r\nconst VALUE = 1\r\n\r\nfunction helper() {}\r\n',
        },
        {
            code: "function helper() {} /* attached */ const VALUE = 1;",
            errors: [{ messageId: "moduleOrder" }],
            name: "keeps a same-line trailing block comment with its original statement",
            output: "const VALUE = 1;\nfunction helper() {} /* attached */",
        },
        {
            code: codeBlock`
                function helper() {} /* implementation
                note */ /* @license Keep this notice */ const VALUE = 1;
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "keeps a detached comment after a multiline trailing block",
            output: codeBlock`
                const VALUE = 1;
                /* @license Keep this notice */
                function helper() {} /* implementation
                note */
            `,
        },
        {
            code: codeBlock`
                type Person = { id: string };
                type Options = { debug: boolean };
                function getPerson<Person>(options: Person) { return options; }
                export { getPerson };
                const VALUE = true;
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "does not promote a module alias shadowed by the primary function's generic",
            output: codeBlock`
                type Person = { id: string };
                type Options = { debug: boolean };
                const VALUE = true;
                function getPerson<Person>(options: Person) { return options; }
                export { getPerson };
            `,
        },
        {
            code: codeBlock`
                function helper() {}
                const COUNT = 1;
                class Service {
                    static value = read();
                }
                const OTHER = getOther();
                export { Service };
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "reports a permutation that would exchange eager initializer order",
            output: null,
        },
        {
            code: codeBlock`
                class Service extends getBase() {}
                const config = loadConfig();
                export { Service };
                function helper() {}
            `,
            errors: [
                { line: 1, messageId: "moduleOrder" },
                { line: 3, messageId: "moduleOrder" },
            ],
            name: "fixes an independent export inversion while reporting an unsafe initializer inversion",
            output: codeBlock`
                class Service extends getBase() {}
                const config = loadConfig();
                function helper() {}
                export { Service };
            `,
        },
        {
            code: codeBlock`
                export * from "./first";
                import "./second";
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "does not reorder runtime module requests",
            output: null,
        },
        {
            code: codeBlock`
                export {} from "./first";
                import "./second";
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "preserves evaluation order even for empty re-exports",
            output: null,
        },
        {
            code: codeBlock`
                const helper = () => 42;
                const CACHED = helper();
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "preserves lexical initialization before an eager call",
            output: null,
        },
        {
            code: codeBlock`
                class Service extends getBase() {}
                const config = loadConfig();
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "preserves superclass evaluation order",
            output: null,
        },
        {
            code: codeBlock`
                @decorate()
                class Service {}
                const config = loadConfig();
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "preserves class decorator evaluation order",
            output: null,
        },
        {
            code: codeBlock`
                class Service {
                    method(@decorate() value: string) {}
                }
                const config = loadConfig();
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "preserves parameter decorator evaluation order",
            output: null,
        },
        {
            code: codeBlock`
                class Service {
                    [getKey()]() {}
                }
                const config = loadConfig();
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "preserves computed class member evaluation order",
            output: null,
        },
        {
            code: codeBlock`
                class Service { static { initialize(); } }
                const config = loadConfig();
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "preserves static block evaluation order",
            output: null,
        },
        {
            code: codeBlock`
                class Service { static { initialize(); } }
                const config = 1;
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "keeps even a passive declaration from crossing an eager class",
            output: null,
        },
        {
            code: codeBlock`
                const handler = () => 1;
                export default handler;
                const data = run();
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "preserves default export expression evaluation",
            output: null,
        },
        {
            code: codeBlock`
                import { router } from "./router";
                export { getUser as GET };
                router.get("/users", getUser);
                async function getUser() { return "user"; }
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "moves a hoisted API handler and export list around a route registration",
            output: codeBlock`
                import { router } from "./router";
                async function getUser() { return "user"; }
                router.get("/users", getUser);
                export { getUser as GET };
            `,
        },
        {
            code: codeBlock`
                function helper() {}
                register(helper);
                const VALUE = 1;
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "keeps arbitrary top-level initialization in place",
            output: null,
        },
        {
            code: codeBlock`
                function helper() {}
                using resource = acquire();
                const VALUE = 1;
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "keeps explicit resource management declarations in place",
            output: null,
        },
        {
            code: codeBlock`
                class Service {}
                namespace Service { export const version = 1; }
                const VERSION = 1;
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "preserves namespace merging with a class",
            output: null,
        },
        {
            code: codeBlock`
                export { VALUE };
                class Service {}
                const VALUE = 1
                function helper() {}
                (function configure() {})()
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "retains an adjacent top-level expression after a semicolon",
            output: codeBlock`
                const VALUE = 1
                class Service {}
                function helper() {}
                export { VALUE };
                (function configure() {})()
            `,
        },
        {
            code: codeBlock`
                const helper = () => 0
                const VALUE = 1
                class Service {}
                [42].forEach(console.log)
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "avoids a potentially ambiguous automatic semicolon insertion boundary",
            output: null,
        },
        {
            code: codeBlock`
                /* eslint no-console: "error" */
                /* eslint-disable no-console */
                function helper() { console.log("helper"); }
                /* eslint-enable no-console */
                const VALUE = 1;
            `,
            errors: [{ messageId: "moduleOrder" }],
            name: "preserves the scope of ESLint disable ranges",
            output: null,
        },
    ],
    valid: [
        {
            code: codeBlock`
                "use server";
                import "./bootstrap";
                import type { Store } from "./store";

                interface Service { find(): string }
                type Options = { id: string };

                const DEFAULT_ID = "guest";
                let sequence = 0;

                class UserService implements Service {
                    find() { return format({ id: DEFAULT_ID }); }
                }

                function format(options: Options) { return options.id; }

                export { UserService };
                export type { Store };
            `,
            name: "accepts a complete ordered service with a directive and exports",
        },
        {
            code: codeBlock`
                type Request = { body: string };
                const STATUS = 201;
                const post = (request: Request) => ({ status: STATUS, body: cleanup(request.body) });
                function cleanup(body: string) { return body.trim(); }
                export { post as POST };
            `,
            name: "accepts an ordered API function and a private helper",
        },
        {
            code: codeBlock`
                import "zeta";
                import "alpha";
                type Zebra = string;
                type Alpha = number;
                const ZEBRA = 1;
                const ALPHA = 2;
                function z() {}
                function a() {}
                export { z };
                export { a };
            `,
            name: "leaves source order intact within every section",
        },
        {
            code: codeBlock`
                type Metadata = string;
                type Props = { title: string };
                const result = memo(() => "value");
                function memo(fn: () => string) { return fn; }
                function helper() {}
            `,
            name: "does not confuse a local memo helper with React",
        },
        {
            code: codeBlock`
                type Unrelated = string;
                type Props = {};
                class Service<Props> implements Props {}
                export { Service };
            `,
            name: "does not promote a type shadowed inside a class",
        },
        {
            code: codeBlock`
                function format() {
                    function inner() {}
                    const VALUE = 1;
                    return VALUE;
                }
                export { format };
            `,
            name: "ignores declaration order inside functions",
        },
        {
            code: codeBlock`
                function helper() {}
                const VALUE = 1;
            `,
            languageOptions: { parserOptions: { sourceType: "script" } },
            name: "ignores scripts",
        },
        {
            code: codeBlock`
                const asText = () => "value", VALUE = 1;
                class Service {}
                export { Service };
            `,
            name: "keeps mixed variable declarations together",
        },
        {
            code: codeBlock`
                type Options = string;
                const helper = (options: Options) => options;
                export type { helper };
            `,
            name: "accepts type-only references to a function",
        },
        { code: "", name: "accepts an empty module" },
        { code: "export {};", name: "accepts a module marker on its own" },
    ],
});

const javascriptRuleTester = new RuleTester();

javascriptRuleTester.run("sort-module (JavaScript)", sortModule, {
    invalid: [
        {
            code: "#!/usr/bin/env node\nfunction helper() {}\nconst VALUE = 1;\n",
            errors: [{ messageId: "moduleOrder" }],
            name: "preserves a JavaScript hashbang using the default ESLint parser",
            output: "#!/usr/bin/env node\nconst VALUE = 1;\nfunction helper() {}\n",
        },
    ],
    valid: [],
});

describe("sort-module integration", () => {
    it("converges with the existing export rules using the registered plugin", () => {
        const linter = new Linter();
        const config: FlatConfig.Config[] = [
            {
                languageOptions: { parser: tsEslint.parser },
                plugins: { collation: { rules } },
                rules: {
                    "collation/group-exports": "error",
                    "collation/no-inline-export": "error",
                    "collation/sort-exports": "error",
                    "collation/sort-module": "error",
                },
            },
        ];
        const code = codeBlock`
        function format(text: Text) { return text.trim(); }
        export function post(request: Request) { return format(request.label); }
        export { STATUS };
        type Text = string;
        const STATUS = 201;
        interface Request { label: string }
    `;
        const expected = codeBlock`
        interface Request { label: string }
        type Text = string;
        const STATUS = 201;
        function post(request: Request) { return format(request.label); }
        function format(text: Text) { return text.trim(); }
        export { post, STATUS };
    `;

        const first = linter.verifyAndFix(code, config, {});
        const second = linter.verifyAndFix(first.output, config, {});

        expect(first.messages).toEqual([]);
        expect(first.output).toBe(expected);
        expect(second).toMatchObject({
            fixed: false,
            messages: [],
            output: expected,
        });
    });
});
