import { codeBlock } from "common-tags";
import tsEslint from "typescript-eslint";
import { RuleTester } from "../test/test-utils";
import { noInlineObjectType } from "./no-inline-object-type";

const ruleTester = new RuleTester({
    languageOptions: {
        parser: tsEslint.parser,
    },
});

ruleTester.run("noInlineObjectType", noInlineObjectType, {
    invalid: [
        {
            code: codeBlock`
                export type Output = string;
                const foo = async (options: { output: Output }) => {};
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "extracts a named async arrow parameter using a module-scope type",
            output: codeBlock`
                export type Output = string;
                type FooOptions = { output: Output };

                const foo = async (options: FooOptions) => {};
            `,
        },
        {
            code: codeBlock`
                const mocks = vi.hoisted(() => ({
                    render: vi.fn(async ({ output }: { output: string }) => {
                        await writeFile(output, "content");
                    }),
                }));
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "uses the property name for a nested destructured callback",
            output: codeBlock`
                type RenderParams = { output: string };

                const mocks = vi.hoisted(() => ({
                    render: vi.fn(async ({ output }: RenderParams) => {
                        await writeFile(output, "content");
                    }),
                }));
            `,
        },
        {
            code: codeBlock`
                items.map((item): { id: string } => ({ id: item.id }));
            `,
            errors: [
                {
                    messageId: "noInlineObjectType",
                    suggestions: [
                        {
                            data: { typeName: "CallbackResult" },
                            messageId: "extractNamedType",
                            output: codeBlock`
                                type CallbackResult = { id: string };

                                items.map((item): CallbackResult => ({ id: item.id }));
                            `,
                        },
                    ],
                },
            ],
            name: "suggests extracting the return type of an anonymous callback",
            output: null,
        },
        {
            code: codeBlock`
                type Output = string;
                const mocks = vi.hoisted(<Output,>() => ({
                    render: vi.fn(({ output }: { output: Output }) => output),
                }));
            `,
            errors: [{ messageId: "noInlineObjectType", suggestions: [] }],
            name: "reports a callback that captures a shadowing type parameter",
            output: null,
        },
        {
            code: codeBlock`
                run(function render(value: string): { output: typeof value } {
                    return { output: value };
                });
            `,
            errors: [{ messageId: "noInlineObjectType", suggestions: [] }],
            name: "reports a named callback return type that queries a parameter",
            output: null,
        },
        {
            code: codeBlock`
                function createMocks<Output>() {
                    return {
                        render: vi.fn(({ output }: { output: Output }) => output),
                    };
                }
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "extracts within the block that can see the outer type parameter",
            output: codeBlock`
                function createMocks<Output>() {
                    type RenderParams = { output: Output };

                    return {
                        render: vi.fn(({ output }: RenderParams) => output),
                    };
                }
            `,
        },
        {
            code: codeBlock`
                class Builder {
                    build(): { builder: this } {
                        return { builder: this };
                    }

                    copy(): { builder: typeof this } {
                        return { builder: this };
                    }
                }
            `,
            errors: [
                { messageId: "noInlineObjectType", suggestions: [] },
                { messageId: "noInlineObjectType", suggestions: [] },
            ],
            name: "reports contextual this types without moving them out of the class",
            output: null,
        },
        {
            code: codeBlock`
                run(<Output,>(options: { output: Output }) => options.output);
            `,
            errors: [{ messageId: "noInlineObjectType", suggestions: [] }],
            name: "reports an anonymous callback that captures its own type parameter",
            output: null,
        },
        {
            code: codeBlock`
                type CallbackParams = { old: string };
                items.map(({ id }: { id: string }) => id);
            `,
            errors: [
                {
                    messageId: "noInlineObjectType",
                    suggestions: [
                        {
                            data: { typeName: "CallbackParams2" },
                            messageId: "extractNamedType",
                            output: codeBlock`
                                type CallbackParams = { old: string };
                                type CallbackParams2 = { id: string };

                                items.map(({ id }: CallbackParams2) => id);
                            `,
                        },
                    ],
                },
            ],
            name: "suggests a collision-free name for an anonymous destructured callback",
            output: null,
        },
        {
            code: codeBlock`
                const arr = [1, 2, 3].map(function(x: { value: number }) { return x.value; });
            `,
            errors: [
                {
                    messageId: "noInlineObjectType",
                    suggestions: [
                        {
                            data: { typeName: "callbackXInput" },
                            messageId: "extractNamedType",
                            output: codeBlock`
                                type callbackXInput = { value: number };

                                const arr = [1, 2, 3].map(function(x: callbackXInput) { return x.value; });
                            `,
                        },
                    ],
                },
            ],
            name: "uses the configured naming pattern in an anonymous callback suggestion",
            options: [
                {
                    parameterTypeNamePattern:
                        "{{functionName}}{{upperFirstParamName}}Input",
                },
            ],
            output: null,
        },
        {
            code: codeBlock`
                const arr = [1, 2, 3].map((x: { value: number }) => { return x.value; });
            `,
            errors: [
                {
                    messageId: "noInlineObjectType",
                    suggestions: [
                        {
                            data: { typeName: "CallbackX" },
                            messageId: "extractNamedType",
                            output: codeBlock`
                                type CallbackX = { value: number };

                                const arr = [1, 2, 3].map((x: CallbackX) => { return x.value; });
                            `,
                        },
                    ],
                },
            ],
            name: "suggests extracting a parameter type for an anonymous arrow callback",
            output: null,
        },
        {
            code: codeBlock`
                function foo(options: { /* keep */ id: string }) {}
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "copies comments inside an extracted type",
            output: codeBlock`
                type FooOptions = { /* keep */ id: string };

                function foo(options: FooOptions) {}
            `,
        },

        {
            code: codeBlock`
                function foo({ id }: { id: string } = { id: "" }) {}
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should handle defaulted destructured parameter",
            output: codeBlock`
                type FooParams = { id: string };

                function foo({ id }: FooParams = { id: "" }) {}
            `,
        },
        {
            code: codeBlock`
                function foo({ user: { id: userId = "" }, ...rest }: { user: { id?: string }; active: boolean }) {}
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should handle nested destructuring, aliases, property defaults, and rest",
            output: codeBlock`
                type FooParams = { user: { id?: string }; active: boolean };

                function foo({ user: { id: userId = "" }, ...rest }: FooParams) {}
            `,
        },
        {
            code: codeBlock`
                function foo({}: {}) {}
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should handle empty destructured parameter",
            output: codeBlock`
                type FooParams = {};

                function foo({}: FooParams) {}
            `,
        },
        {
            code: codeBlock`
                const foo = ({ id }: { id: string }) => id;
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should handle arrow function destructured parameter",
            output: codeBlock`
                type FooParams = { id: string };

                const foo = ({ id }: FooParams) => id;
            `,
        },
        {
            code: codeBlock`
                const foo = function({ id }: { id: string }) {};
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should handle function expression destructured parameter",
            output: codeBlock`
                type FooParams = { id: string };

                const foo = function({ id }: FooParams) {};
            `,
        },
        {
            code: codeBlock`
                class MyClass {
                    foo({ id }: { id: string }) {}
                }
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should handle class method destructured parameter",
            output: codeBlock`
                type FooParams = { id: string };

                class MyClass {
                    foo({ id }: FooParams) {}
                }
            `,
        },
        {
            code: codeBlock`
                interface MyInterface {
                    foo({ id }: { id: string }): void;
                }
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should handle interface method destructured parameter",
            output: codeBlock`
                type FooParams = { id: string };

                interface MyInterface {
                    foo({ id }: FooParams): void;
                }
            `,
        },
        {
            code: codeBlock`
                declare function foo({ id }: { id: string }): void;
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should handle declared function destructured parameter",
            output: codeBlock`
                type FooParams = { id: string };

                declare function foo({ id }: FooParams): void;
            `,
        },
        {
            code: codeBlock`
                function foo(params: string, params2: string, { id }: { id: string }) {}
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should handle fallback name collision with named parameters",
            output: codeBlock`
                type FooParams3 = { id: string };

                function foo(params: string, params2: string, { id }: FooParams3) {}
            `,
        },
        {
            code: codeBlock`
                function foo({ id }: { id: string }, { enabled }: { enabled: boolean }) {}
            `,
            errors: [
                { messageId: "noInlineObjectType" },
                { messageId: "noInlineObjectType" },
            ],
            name: "should keep fallback names stable across multiple autofix passes",
            output: [
                codeBlock`
                    type FooParams = { id: string };

                    function foo({ id }: FooParams, { enabled }: { enabled: boolean }) {}
                `,
                codeBlock`
                    type FooParams = { id: string };

                    type FooParams2 = { enabled: boolean };

                    function foo({ id }: FooParams, { enabled }: FooParams2) {}
                `,
            ],
        },
        {
            code: codeBlock`
                const foo = ({ id }: { id: string } = { id: "" }): { id: string } => ({ id });
            `,
            errors: [
                { messageId: "noInlineObjectType" },
                { messageId: "noInlineObjectType" },
            ],
            name: "should use the parameter pattern for destructuring independently of return types",
            options: [
                {
                    parameterTypeNamePattern:
                        "{{upperFirstFunctionName}}{{upperFirstParamName}}Type",
                    returnTypeNamePattern: "{{upperFirstFunctionName}}Output",
                },
            ],
            output: [
                codeBlock`
                    type FooParamsType = { id: string };

                    const foo = ({ id }: FooParamsType = { id: "" }): { id: string } => ({ id });
                `,
                codeBlock`
                    type FooParamsType = { id: string };

                    type FooOutput = { id: string };

                    const foo = ({ id }: FooParamsType = { id: "" }): FooOutput => ({ id });
                `,
            ],
        },
        {
            code: codeBlock`
                function Panel({ onClose, signal, title }: { onClose: () => void; signal?: AbortSignal; title: string }) {
                    return <div>{title}</div>;
                }
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            filename: "panel.tsx",
            name: "should extract inline props from a destructured TSX component parameter",
            output: codeBlock`
                type PanelParams = { onClose: () => void; signal?: AbortSignal; title: string };

                function Panel({ onClose, signal, title }: PanelParams) {
                    return <div>{title}</div>;
                }
            `,
        },
        {
            code: codeBlock`
                function foo(options: { id: string; otherId?: string }) {}
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should extract inline object type from function parameter",
            output: codeBlock`
                type FooOptions = { id: string; otherId?: string };

                function foo(options: FooOptions) {}
            `,
        },
        {
            code: codeBlock`
                function foo(input: string): { id: string; otherId?: string } {
                    return { id: input };
                }
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should extract inline object type from function return type",
            output: codeBlock`
                type FooResult = { id: string; otherId?: string };

                function foo(input: string): FooResult {
                    return { id: input };
                }
            `,
        },
        {
            code: codeBlock`
                function foo(options: { id: string }): { result: boolean } {
                    return { result: true };
                }
            `,
            errors: [
                { messageId: "noInlineObjectType" },
                { messageId: "noInlineObjectType" },
            ],
            name: "should report errors for both parameter and return type inline objects",
            // Multiple autofix passes are needed due to overlapping fix ranges
            output: [
                codeBlock`
                    type FooOptions = { id: string };

                    function foo(options: FooOptions): { result: boolean } {
                        return { result: true };
                    }
                `,
                codeBlock`
                    type FooOptions = { id: string };

                    type FooResult = { result: boolean };

                    function foo(options: FooOptions): FooResult {
                        return { result: true };
                    }
                `,
            ],
        },
        {
            code: codeBlock`
                const foo = (options: { id: string }) => {};
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should extract inline object type from arrow function parameter",
            output: codeBlock`
                type FooOptions = { id: string };

                const foo = (options: FooOptions) => {};
            `,
        },
        {
            code: codeBlock`
                const foo = (): { id: string } => ({ id: "" });
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should extract inline object type from arrow function return type",
            output: codeBlock`
                type FooResult = { id: string };

                const foo = (): FooResult => ({ id: "" });
            `,
        },
        {
            code: codeBlock`
                const foo = function(options: { id: string }) {};
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should extract inline object type from function expression parameter",
            output: codeBlock`
                type FooOptions = { id: string };

                const foo = function(options: FooOptions) {};
            `,
        },
        {
            code: codeBlock`
                const bar = function foo(options: { id: string }) {};
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should extract inline object type from named function expression",
            output: codeBlock`
                type FooOptions = { id: string };

                const bar = function foo(options: FooOptions) {};
            `,
        },
        {
            code: codeBlock`
                class MyClass {
                    doSomething(options: { id: string }) {}
                }
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should extract inline object type from class method parameter",
            output: codeBlock`
                type DoSomethingOptions = { id: string };

                class MyClass {
                    doSomething(options: DoSomethingOptions) {}
                }
            `,
        },
        {
            code: codeBlock`
                class MyClass {
                    doSomething(): { id: string } {
                        return { id: "" };
                    }
                }
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should extract inline object type from class method return type",
            output: codeBlock`
                type DoSomethingResult = { id: string };

                class MyClass {
                    doSomething(): DoSomethingResult {
                        return { id: "" };
                    }
                }
            `,
        },
        {
            code: codeBlock`
                interface MyInterface {
                    doSomething(options: { id: string }): void;
                }
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should extract inline object type from interface method signature",
            output: codeBlock`
                type DoSomethingOptions = { id: string };

                interface MyInterface {
                    doSomething(options: DoSomethingOptions): void;
                }
            `,
        },
        {
            code: codeBlock`
                interface MyInterface {
                    doSomething(): { id: string };
                }
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should extract inline object type from interface method return type",
            output: codeBlock`
                type DoSomethingResult = { id: string };

                interface MyInterface {
                    doSomething(): DoSomethingResult;
                }
            `,
        },
        {
            code: codeBlock`
                function foo(options: { id: string }) {}
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should use custom parameter type name pattern",
            options: [{ parameterTypeNamePattern: "{{functionName}}Params" }],
            output: codeBlock`
                type fooParams = { id: string };

                function foo(options: fooParams) {}
            `,
        },
        {
            code: codeBlock`
                function foo(): { id: string } { return { id: "" }; }
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should use custom return type name pattern",
            options: [{ returnTypeNamePattern: "{{functionName}}Output" }],
            output: codeBlock`
                type fooOutput = { id: string };

                function foo(): fooOutput { return { id: "" }; }
            `,
        },
        {
            code: codeBlock`
                function foo(options: {
                    id: string;
                    name: string;
                    age: number;
                }) {}
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should handle multiline object types",
            output: codeBlock`
                type FooOptions = {
                    id: string;
                    name: string;
                    age: number;
                };

                function foo(options: FooOptions) {}
            `,
        },
        {
            code: codeBlock`
                function foo(options: { id: string } = { id: "" }) {}
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should extract inline object type from parameter with default value",
            output: codeBlock`
                type FooOptions = { id: string };

                function foo(options: FooOptions = { id: "" }) {}
            `,
        },
        {
            code: codeBlock`
                export function foo(options: { id: string }) {}
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should extract inline object type from exported function",
            output: codeBlock`
                type FooOptions = { id: string };

                export function foo(options: FooOptions) {}
            `,
        },
        {
            code: codeBlock`
                declare function foo(options: { id: string }): void;
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should extract inline object type from declare function",
            output: codeBlock`
                type FooOptions = { id: string };

                declare function foo(options: FooOptions): void;
            `,
        },
        {
            code: codeBlock`
                function foo(options: { id: string }, config: { enabled: boolean }) {}
            `,
            errors: [
                { messageId: "noInlineObjectType" },
                { messageId: "noInlineObjectType" },
            ],
            name: "should generate unique type names for multiple inline object type parameters",
            output: [
                codeBlock`
                    type FooOptions = { id: string };

                    function foo(options: FooOptions, config: { enabled: boolean }) {}
                `,
                codeBlock`
                    type FooOptions = { id: string };

                    type FooConfig = { enabled: boolean };

                    function foo(options: FooOptions, config: FooConfig) {}
                `,
            ],
        },
        {
            code: codeBlock`
                function createUser(userData: { name: string }, settings: { notify: boolean }) {}
            `,
            errors: [
                { messageId: "noInlineObjectType" },
                { messageId: "noInlineObjectType" },
            ],
            name: "should use paramName placeholder in custom pattern",
            options: [
                {
                    parameterTypeNamePattern:
                        "{{upperFirstFunctionName}}{{upperFirstParamName}}Type",
                },
            ],
            output: [
                codeBlock`
                    type CreateUserUserDataType = { name: string };

                    function createUser(userData: CreateUserUserDataType, settings: { notify: boolean }) {}
                `,
                codeBlock`
                    type CreateUserUserDataType = { name: string };

                    type CreateUserSettingsType = { notify: boolean };

                    function createUser(userData: CreateUserUserDataType, settings: CreateUserSettingsType) {}
                `,
            ],
        },
        {
            code: codeBlock`
                const config: { enabled: boolean } = { enabled: true };
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should extract inline object type from a variable declaration",
            output: codeBlock`
                type Config = { enabled: boolean };

                const config: Config = { enabled: true };
            `,
        },
        {
            code: codeBlock`
                const { id }: { id: string } = { id: "" };
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should extract inline object type from a destructured variable declaration",
            output: codeBlock`
                type Id = { id: string };

                const { id }: Id = { id: "" };
            `,
        },
        {
            code: codeBlock`
                function create<Output>() {
                    const result: { output: Output } = { output: null as Output };
                    return result;
                }
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should extract a variable type that uses the enclosing type parameter",
            output: codeBlock`
                function create<Output>() {
                    type Result = { output: Output };

                    const result: Result = { output: null as Output };
                    return result;
                }
            `,
        },
        {
            code: codeBlock`
                const config: { enabled: boolean } = { enabled: true };
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should use custom declaration type name pattern",
            options: [
                { declarationTypeNamePattern: "{{declarationName}}Type" },
            ],
            output: codeBlock`
                type configType = { enabled: boolean };

                const config: configType = { enabled: true };
            `,
        },
        {
            code: codeBlock`
                class MyClass {
                    options: { id: string } = { id: "" };
                }
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should extract inline object type from a class field",
            output: codeBlock`
                type Options = { id: string };

                class MyClass {
                    options: Options = { id: "" };
                }
            `,
        },
        {
            code: codeBlock`
                abstract class MyClass {
                    abstract options: { id: string };
                }
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should extract inline object type from an abstract class field",
            output: codeBlock`
                type Options = { id: string };

                abstract class MyClass {
                    abstract options: Options;
                }
            `,
        },
        {
            code: codeBlock`
                class MyClass {
                    options: { builder: this } = { builder: this };
                }
            `,
            errors: [{ messageId: "noInlineObjectType", suggestions: [] }],
            name: "should report a class field with a contextual this type without moving it out of the class",
            output: null,
        },
        {
            code: codeBlock`
                interface MyInterface {
                    options: { id: string };
                }
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should extract inline object type from an interface property",
            output: codeBlock`
                type Options = { id: string };

                interface MyInterface {
                    options: Options;
                }
            `,
        },
        {
            code: codeBlock`
                class C<T> {
                    value: { item: T } = { item: null as T };
                }
            `,
            errors: [{ messageId: "noInlineObjectType", suggestions: [] }],
            name: "should report a generic class field without moving its type parameter out of the class",
            output: null,
        },
        {
            code: codeBlock`
                interface I<T> {
                    value: { item: T };
                }
            `,
            errors: [{ messageId: "noInlineObjectType", suggestions: [] }],
            name: "should report a generic interface property without moving its type parameter out of the interface",
            output: null,
        },
        {
            code: codeBlock`
                const a: { id: string } = { id: "" }, b: { enabled: boolean } = { enabled: true };
            `,
            errors: [
                { messageId: "noInlineObjectType" },
                { messageId: "noInlineObjectType" },
            ],
            name: "should extract inline object types from multiple declarators in one statement",
            output: [
                codeBlock`
                    type A = { id: string };

                    const a: A = { id: "" }, b: { enabled: boolean } = { enabled: true };
                `,
                codeBlock`
                    type A = { id: string };

                    type B = { enabled: boolean };

                    const a: A = { id: "" }, b: B = { enabled: true };
                `,
            ],
        },
        {
            code: codeBlock`
                class MyClass {
                    static options: { id: string } = { id: "" };
                    declare config: { enabled: boolean };
                }
            `,
            errors: [
                { messageId: "noInlineObjectType" },
                { messageId: "noInlineObjectType" },
            ],
            name: "should extract inline object types from static and declare class fields",
            output: [
                codeBlock`
                    type Options = { id: string };

                    class MyClass {
                        static options: Options = { id: "" };
                        declare config: { enabled: boolean };
                    }
                `,
                codeBlock`
                    type Options = { id: string };

                    type Config = { enabled: boolean };

                    class MyClass {
                        static options: Options = { id: "" };
                        declare config: Config;
                    }
                `,
            ],
        },
        {
            code: codeBlock`
                class MyClass {
                    #options: { id: string } = { id: "" };
                }
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should extract inline object type from a private class field",
            output: codeBlock`
                type Options = { id: string };

                class MyClass {
                    #options: Options = { id: "" };
                }
            `,
        },
        {
            code: codeBlock`
                interface MyInterface {
                    "options": { id: string };
                }
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should extract inline object type from an identifier-shaped string-literal interface property",
            output: codeBlock`
                type Options = { id: string };

                interface MyInterface {
                    "options": Options;
                }
            `,
        },
        {
            code: codeBlock`
                function foo() {
                    const result: { output: typeof later } = { output: later };
                    const later = "";
                    return result;
                }
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should extract a variable type that references a later binding via typeof",
            output: codeBlock`
                function foo() {
                    type Result = { output: typeof later };

                    const result: Result = { output: later };
                    const later = "";
                    return result;
                }
            `,
        },
        {
            code: codeBlock`
                class MyClass {
                    options: { id: string } = { id: "" };
                }
            `,
            errors: [{ messageId: "noInlineObjectType" }],
            name: "should use custom declaration type name pattern for a class field",
            options: [
                { declarationTypeNamePattern: "{{declarationName}}Type" },
            ],
            output: codeBlock`
                type optionsType = { id: string };

                class MyClass {
                    options: optionsType = { id: "" };
                }
            `,
        },
    ],
    valid: [
        {
            code: codeBlock`
                type Options = { id: string };
                function foo({ id }: Options = { id: "" }) {}
            `,
            name: "should preserve destructured parameters using named types",
        },
        {
            code: codeBlock`
                function foo(id: string) {}
            `,
            name: "should not report errors for function with primitive parameter",
        },
        {
            code: codeBlock`
                type FooOptions = { id: string };
                function foo(options: FooOptions) {}
            `,
            name: "should not report errors for function using named type alias",
        },
        {
            code: codeBlock`
                interface FooOptions { id: string }
                function foo(options: FooOptions) {}
            `,
            name: "should not report errors for function using named interface",
        },
        {
            code: codeBlock`
                type FooOptions = { id: string };
                const foo = (options: FooOptions) => {};
            `,
            name: "should not report errors for arrow function using named type alias",
        },
        {
            code: codeBlock`
                type FooOptions = { id: string };
                class Bar {
                    static foo(options: FooOptions) {}
                }
            `,
            name: "should not report errors for class methods using named type alias",
        },
        {
            code: codeBlock`
                function foo(): string { return ""; }
            `,
            name: "should not report errors for function with primitive return type",
        },
        {
            code: codeBlock`
                type FooResult = { id: string };
                function foo(): FooResult { return { id: "" }; }
            `,
            name: "should not report errors for function using named type alias return type",
        },
        {
            code: codeBlock`
                type FooResult = { id: string };
                const foo = (): FooResult => ({ id: "" });
            `,
            name: "should not report errors for arrow function using named type alias return type",
        },
        {
            code: codeBlock`
                type FooResult = { id: string };
                class Bar {
                    static foo(): FooResult { return { id: "" }; }
                }
            `,
            name: "should not report errors for class methods using type references as return type",
        },
        {
            code: codeBlock`
                type Config = { enabled: boolean };
                const config: Config = { enabled: true };
            `,
            name: "should not report errors for a variable using a named type alias",
        },
        {
            code: codeBlock`
                type Config = { nested: { id: string } };
            `,
            name: "should not report errors for nested object types inside a named type alias",
        },
        {
            code: codeBlock`
                class MyClass {
                    [key]: { id: string };
                }
            `,
            name: "should not report errors for a computed class field key",
        },
        {
            code: codeBlock`
                const count: number = 1;
            `,
            name: "should not report errors for a variable with a primitive type",
        },
        {
            code: codeBlock`
                interface MyInterface {
                    [key]: { id: string };
                }
            `,
            name: "should not report errors for a computed interface property",
        },
        {
            code: codeBlock`
                interface MyInterface {
                    "my-key": { id: string };
                    "123abc": { id: string };
                    0: { id: string };
                }
            `,
            name: "should not report errors for non-identifier interface property keys",
        },
    ],
});
