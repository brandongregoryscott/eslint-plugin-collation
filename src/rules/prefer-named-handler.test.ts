import { codeBlock } from "common-tags";
import { createTsxRuleTester } from "../test/test-utils";
import { preferNamedHandler } from "./prefer-named-handler";

const ruleTester = createTsxRuleTester();

ruleTester.run("prefer-named-handler", preferNamedHandler, {
    invalid: [
        {
            code: codeBlock`
                const View = () => <button onClick={() => {}} />;
            `,
            errors: [{ messageId: "useNamedHandler" }],
            output: null,
        },
        {
            code: codeBlock`
                const View = () => <button onClick={() => props.onClick()} />;
            `,
            errors: [{ messageId: "useNamedHandler" }],
            output: null,
        },
        {
            code: codeBlock`
                const View = (props) => <button onClick={props.onClick} />;
            `,
            errors: [{ messageId: "destructurePropHandler" }],
            output: null,
        },
        {
            code: codeBlock`
                const View = (props) => <button onClick={this.props.onClick} />;
            `,
            errors: [{ messageId: "destructurePropHandler" }],
            output: null,
        },
        {
            code: codeBlock`
                const View = () => {
                    const submit = () => {};
                    return <button onClick={submit} />;
                };
            `,
            errors: [{ messageId: "useNamedHandler" }],
            output: codeBlock`
                const View = () => {
                    const handleClick = () => {};
                    return <button onClick={handleClick} />;
                };
            `,
        },
        {
            code: codeBlock`
                function View() {
                    function submit() {}
                    return <button onClick={submit} />;
                }
            `,
            errors: [{ messageId: "useNamedHandler" }],
            output: codeBlock`
                function View() {
                    function handleClick() {}
                    return <button onClick={handleClick} />;
                }
            `,
        },
        {
            code: codeBlock`
                const View = () => <button onClick={onClick} />;
            `,
            errors: [{ messageId: "useNamedHandler" }],
            output: null,
        },
    ],
    valid: [
        codeBlock`
            const View = () => {
                const handleClick = () => {};
                return <button onClick={handleClick} />;
            };
        `,
        codeBlock`
            const View = ({ onClick }) => <button onClick={onClick} />;
        `,
        codeBlock`
            const View = ({ onClick: handleClick }) => <button onClick={handleClick} />;
        `,
        codeBlock`
            const View = ({ onClick }) => <button onClick={onClick as () => void} />;
        `,
        codeBlock`
            const View = () => <div title="hi" />;
        `,
        codeBlock`
            const View = () => <button onClick={handlers.onClick} />;
        `,
    ],
});
