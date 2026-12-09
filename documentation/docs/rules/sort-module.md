# Sort Module

## Name

`sort-module` [(Source)](https://github.com/brandongregoryscott/eslint-plugin-collation/blob/main/src/rules/sort-module.ts)

Sorts top-level declarations in JavaScript and TypeScript modules. This rule is experimental.

1. Static imports
2. Types and interfaces used directly by the primary declaration
3. Other types and interfaces
4. Constants, variables, and enums
5. Primary classes, React components, or API functions
6. Utility declarations
7. Standalone exports and re-exports

The primary declaration is usually a default export or a named declaration that matches the filename. Inline exports move with their declarations. Use [no-inline-export](./no-inline-export.md) to move those exports to the end of the file.

The fix can arrange `get-user.ts` like this.

```ts
import { database } from "./database";

interface UserRequest {
    id: string;
}

const NOT_FOUND = 404;

async function getUser(request: UserRequest) {
    const user = await database.find(request.id);

    return user ?? errorResponse();
}

function errorResponse() {
    return { status: NOT_FOUND, message: "User missing" };
}

export { getUser as GET };
```

Autofixes preserve import order and the order of statements that could affect module initialization.
