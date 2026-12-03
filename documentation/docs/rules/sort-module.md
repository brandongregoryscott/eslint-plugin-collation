# collation/sort-module

Enable this experimental rule with `"collation/sort-module": "warn"`. It sorts top-level statements in JavaScript and TypeScript modules into these sections:

1. Static imports
2. Local types and interfaces used directly by the primary declaration
3. Other types and interfaces
4. Module-level constants, variables, and enums
5. Primary classes, React components, or API functions
6. Utility declarations
7. Standalone exports and re-exports

A default-exported class or function takes priority. For named exports, the rule looks for a callable or class whose name matches the filename, then favors classes and React components, then treats the remaining public functions as peers. Without a public entry point, it looks for a filename match or recognizable classes and React components.

The rule promotes direct local type references from class `implements` clauses and constructors, React props, and primary function parameter or callable types. Statements keep their relative order within each section. Inline export modifiers move with their declarations. Enable `collation/no-inline-export` to extract them into the export section.

For example, `get-user.ts` can be fixed to:

```ts
import { database } from "./database";

interface UserRequest {
    id: string;
}

type ErrorOptions = { message: string };

const NOT_FOUND = 404;

async function getUser(request: UserRequest) {
    const user = await database.find(request.id);

    return user ?? errorResponse({ message: "User missing" });
}

function errorResponse(options: ErrorOptions) {
    return { status: NOT_FOUND, message: options.message };
}

export { getUser as GET };
```

Autofix preserves ECMAScript module request order and the order of declarations relative to potentially observable initialization. For example, if a module-level initializer calls a helper stored in a `const`, the rule reports the ordering problem and keeps the helper initialized before the call. Directive prologues stay at the top. Top-level calls stay in place relative to runtime initializers. Namespaces and resource-management declarations anchor the surrounding code. Independent safe ranges can still be fixed.
