import type { TSESTree } from "@typescript-eslint/utils";
import type { Scope } from "@typescript-eslint/utils/ts-eslint";
import { AST_NODE_TYPES, AST_TOKEN_TYPES } from "@typescript-eslint/utils";

function isArrayExpression(
    node: null | TSESTree.Node | undefined
): node is TSESTree.ArrayExpression {
    return node?.type === AST_NODE_TYPES.ArrayExpression;
}

function isArrayPattern(
    node: null | TSESTree.Node | undefined
): node is TSESTree.ArrayPattern {
    return node?.type === AST_NODE_TYPES.ArrayPattern;
}

function isArrowFunctionExpression(
    node: null | TSESTree.Node | undefined
): node is TSESTree.ArrowFunctionExpression {
    return node?.type === AST_NODE_TYPES.ArrowFunctionExpression;
}

function isAssignmentExpression(
    node: null | TSESTree.Node | undefined
): node is TSESTree.AssignmentExpression {
    return node?.type === AST_NODE_TYPES.AssignmentExpression;
}

function isAssignmentPattern(
    node: null | TSESTree.Node | undefined
): node is TSESTree.AssignmentPattern {
    return node?.type === AST_NODE_TYPES.AssignmentPattern;
}

function isBinaryExpression(
    node: null | TSESTree.Node | undefined
): node is TSESTree.BinaryExpression {
    return node?.type === AST_NODE_TYPES.BinaryExpression;
}

function isBlockStatement(
    node: null | TSESTree.Node | undefined
): node is TSESTree.BlockStatement {
    return node?.type === AST_NODE_TYPES.BlockStatement;
}

function isCallExpression(
    node: null | TSESTree.Node | undefined
): node is TSESTree.CallExpression {
    return node?.type === AST_NODE_TYPES.CallExpression;
}

function isChainExpression(
    node: null | TSESTree.Node | undefined
): node is TSESTree.ChainExpression {
    return node?.type === AST_NODE_TYPES.ChainExpression;
}

function isClassDeclaration(
    node: null | TSESTree.Node | undefined
): node is TSESTree.ClassDeclaration {
    return node?.type === AST_NODE_TYPES.ClassDeclaration;
}

function isClassExpression(
    node: null | TSESTree.Node | undefined
): node is TSESTree.ClassExpression {
    return node?.type === AST_NODE_TYPES.ClassExpression;
}

function isConditionalExpression(
    node: null | TSESTree.Node | undefined
): node is TSESTree.ConditionalExpression {
    return node?.type === AST_NODE_TYPES.ConditionalExpression;
}

function isConstAssertion(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TSAsExpression | TSESTree.TSTypeAssertion {
    return (
        (isTSAsExpression(node) || isTSTypeAssertion(node)) &&
        isTSTypeReference(node.typeAnnotation) &&
        isIdentifier(node.typeAnnotation.typeName) &&
        node.typeAnnotation.typeName.name === "const"
    );
}

function isDecorator(
    node: null | TSESTree.Node | undefined
): node is TSESTree.Decorator {
    return node?.type === AST_NODE_TYPES.Decorator;
}

function isEmptyStatement(
    node: null | TSESTree.Node | undefined
): node is TSESTree.EmptyStatement {
    return node?.type === AST_NODE_TYPES.EmptyStatement;
}

function isExportAllDeclaration(
    node: null | TSESTree.Node | undefined
): node is TSESTree.ExportAllDeclaration {
    return node?.type === AST_NODE_TYPES.ExportAllDeclaration;
}

function isExportDefaultDeclaration(
    node: null | TSESTree.Node | undefined
): node is TSESTree.ExportDefaultDeclaration {
    return node?.type === AST_NODE_TYPES.ExportDefaultDeclaration;
}

function isExportNamedDeclaration(
    node: null | TSESTree.Node | undefined
): node is TSESTree.ExportNamedDeclaration {
    return node?.type === AST_NODE_TYPES.ExportNamedDeclaration;
}

function isExpressionStatement(
    node: null | TSESTree.Node | undefined
): node is TSESTree.ExpressionStatement {
    return node?.type === AST_NODE_TYPES.ExpressionStatement;
}

function isFunctionDeclaration(
    node: null | TSESTree.Node | undefined
): node is TSESTree.FunctionDeclaration {
    return node?.type === AST_NODE_TYPES.FunctionDeclaration;
}

function isFunctionExpression(
    node: null | TSESTree.Node | undefined
): node is TSESTree.FunctionExpression {
    return node?.type === AST_NODE_TYPES.FunctionExpression;
}

function isIdentifier(
    node: null | TSESTree.Node | undefined
): node is TSESTree.Identifier {
    return node?.type === AST_NODE_TYPES.Identifier;
}

function isImportDeclaration(
    node: null | TSESTree.Node | undefined
): node is TSESTree.ImportDeclaration {
    return node?.type === AST_NODE_TYPES.ImportDeclaration;
}

function isImportDefaultSpecifier(
    node: null | TSESTree.Node | undefined
): node is TSESTree.ImportDefaultSpecifier {
    return node?.type === AST_NODE_TYPES.ImportDefaultSpecifier;
}

function isImportNamespaceSpecifier(
    node: null | TSESTree.Node | undefined
): node is TSESTree.ImportNamespaceSpecifier {
    return node?.type === AST_NODE_TYPES.ImportNamespaceSpecifier;
}

function isImportSpecifier(
    node: null | TSESTree.Node | undefined
): node is TSESTree.ImportSpecifier {
    return node?.type === AST_NODE_TYPES.ImportSpecifier;
}

function isImportBindingDefinition(
    definition: null | Scope.Definition | undefined
): definition is Scope.Definitions.ImportBindingDefinition {
    return definition?.type === "ImportBinding";
}

function isParameterDefinition(
    definition: null | Scope.Definition | undefined
): definition is Scope.Definitions.ParameterDefinition {
    return definition?.type === "Parameter";
}

function isJSXClosingElement(
    node: null | TSESTree.Node | undefined
): node is TSESTree.JSXClosingElement {
    return node?.type === AST_NODE_TYPES.JSXClosingElement;
}

function isJSXAttribute(
    node: null | TSESTree.Node | undefined
): node is TSESTree.JSXAttribute {
    return node?.type === AST_NODE_TYPES.JSXAttribute;
}

function isJSXElement(
    node: null | TSESTree.Node | undefined
): node is TSESTree.JSXElement {
    return node?.type === AST_NODE_TYPES.JSXElement;
}

function isJSXExpressionContainer(
    node: null | TSESTree.Node | undefined
): node is TSESTree.JSXExpressionContainer {
    return node?.type === AST_NODE_TYPES.JSXExpressionContainer;
}

function isJSXFragment(
    node: null | TSESTree.Node | undefined
): node is TSESTree.JSXFragment {
    return node?.type === AST_NODE_TYPES.JSXFragment;
}

function isJSXIdentifier(
    node: null | TSESTree.Node | undefined
): node is TSESTree.JSXIdentifier {
    return node?.type === AST_NODE_TYPES.JSXIdentifier;
}

function isJSXIdentifierToken(
    token: null | TSESTree.Token | undefined
): token is TSESTree.JSXIdentifierToken {
    return token?.type === AST_TOKEN_TYPES.JSXIdentifier;
}

function isJSXSpreadAttribute(
    node: null | TSESTree.Node | undefined
): node is TSESTree.JSXSpreadAttribute {
    return node?.type === AST_NODE_TYPES.JSXSpreadAttribute;
}

function isLiteral(
    node: null | TSESTree.Node | undefined
): node is TSESTree.Literal {
    return node?.type === AST_NODE_TYPES.Literal;
}

function isLogicalExpression(
    node: null | TSESTree.Node | undefined
): node is TSESTree.LogicalExpression {
    return node?.type === AST_NODE_TYPES.LogicalExpression;
}

function isMemberExpression(
    node: null | TSESTree.Node | undefined
): node is TSESTree.MemberExpression {
    return node?.type === AST_NODE_TYPES.MemberExpression;
}

function isMethodDefinition(
    node: null | TSESTree.Node | undefined
): node is TSESTree.MethodDefinition {
    return node?.type === AST_NODE_TYPES.MethodDefinition;
}

function isNewExpression(
    node: null | TSESTree.Node | undefined
): node is TSESTree.NewExpression {
    return node?.type === AST_NODE_TYPES.NewExpression;
}

function isObjectExpression(
    node: null | TSESTree.Node | undefined
): node is TSESTree.ObjectExpression {
    return node?.type === AST_NODE_TYPES.ObjectExpression;
}

function isObjectPattern(
    node: null | TSESTree.Node | undefined
): node is TSESTree.ObjectPattern {
    return node?.type === AST_NODE_TYPES.ObjectPattern;
}

function isPrivateIdentifier(
    node: null | TSESTree.Node | undefined
): node is TSESTree.PrivateIdentifier {
    return node?.type === AST_NODE_TYPES.PrivateIdentifier;
}

function isProgram(
    node: null | TSESTree.Node | undefined
): node is TSESTree.Program {
    return node?.type === AST_NODE_TYPES.Program;
}

function isProperty(
    node: null | TSESTree.Node | undefined
): node is TSESTree.Property {
    return node?.type === AST_NODE_TYPES.Property;
}

function isPropertyDefinition(
    node: null | TSESTree.Node | undefined
): node is TSESTree.PropertyDefinition {
    return node?.type === AST_NODE_TYPES.PropertyDefinition;
}

function isRestElement(
    node: null | TSESTree.Node | undefined
): node is TSESTree.RestElement {
    return node?.type === AST_NODE_TYPES.RestElement;
}

function isReturnStatement(
    node: null | TSESTree.Node | undefined
): node is TSESTree.ReturnStatement {
    return node?.type === AST_NODE_TYPES.ReturnStatement;
}

function isSequenceExpression(
    node: null | TSESTree.Node | undefined
): node is TSESTree.SequenceExpression {
    return node?.type === AST_NODE_TYPES.SequenceExpression;
}

function isSpreadElement(
    node: null | TSESTree.Node | undefined
): node is TSESTree.SpreadElement {
    return node?.type === AST_NODE_TYPES.SpreadElement;
}

function isStaticBlock(
    node: null | TSESTree.Node | undefined
): node is TSESTree.StaticBlock {
    return node?.type === AST_NODE_TYPES.StaticBlock;
}

function isSuper(
    node: null | TSESTree.Node | undefined
): node is TSESTree.Super {
    return node?.type === AST_NODE_TYPES.Super;
}

function isTemplateLiteral(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TemplateLiteral {
    return node?.type === AST_NODE_TYPES.TemplateLiteral;
}

function isThisExpression(
    node: null | TSESTree.Node | undefined
): node is TSESTree.ThisExpression {
    return node?.type === AST_NODE_TYPES.ThisExpression;
}

function isTSAbstractMethodDefinition(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TSAbstractMethodDefinition {
    return node?.type === AST_NODE_TYPES.TSAbstractMethodDefinition;
}

function isTSAsExpression(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TSAsExpression {
    return node?.type === AST_NODE_TYPES.TSAsExpression;
}

function isTSExpressionWrapper(
    node: null | TSESTree.Node | undefined
): node is
    | TSESTree.TSAsExpression
    | TSESTree.TSNonNullExpression
    | TSESTree.TSSatisfiesExpression {
    return (
        isTSAsExpression(node) ||
        isTSNonNullExpression(node) ||
        isTSSatisfiesExpression(node)
    );
}

function isTSDeclareFunction(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TSDeclareFunction {
    return node?.type === AST_NODE_TYPES.TSDeclareFunction;
}

function isTSEnumDeclaration(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TSEnumDeclaration {
    return node?.type === AST_NODE_TYPES.TSEnumDeclaration;
}

function isTSExportAssignment(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TSExportAssignment {
    return node?.type === AST_NODE_TYPES.TSExportAssignment;
}

function isTSImportEqualsDeclaration(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TSImportEqualsDeclaration {
    return node?.type === AST_NODE_TYPES.TSImportEqualsDeclaration;
}

function isTSInstantiationExpression(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TSInstantiationExpression {
    return node?.type === AST_NODE_TYPES.TSInstantiationExpression;
}

function isTSInterfaceDeclaration(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TSInterfaceDeclaration {
    return node?.type === AST_NODE_TYPES.TSInterfaceDeclaration;
}

function isTSInterfaceBody(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TSInterfaceBody {
    return node?.type === AST_NODE_TYPES.TSInterfaceBody;
}

function isTSMethodSignature(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TSMethodSignature {
    return node?.type === AST_NODE_TYPES.TSMethodSignature;
}

function isTSModuleBlock(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TSModuleBlock {
    return node?.type === AST_NODE_TYPES.TSModuleBlock;
}

function isTSNamespaceExportDeclaration(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TSNamespaceExportDeclaration {
    return node?.type === AST_NODE_TYPES.TSNamespaceExportDeclaration;
}

function isTSNonNullExpression(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TSNonNullExpression {
    return node?.type === AST_NODE_TYPES.TSNonNullExpression;
}

function isTSParameterProperty(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TSParameterProperty {
    return node?.type === AST_NODE_TYPES.TSParameterProperty;
}

function isTSPropertySignature(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TSPropertySignature {
    return node?.type === AST_NODE_TYPES.TSPropertySignature;
}

function isTSQualifiedName(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TSQualifiedName {
    return node?.type === AST_NODE_TYPES.TSQualifiedName;
}

function isTSSatisfiesExpression(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TSSatisfiesExpression {
    return node?.type === AST_NODE_TYPES.TSSatisfiesExpression;
}

function isTSThisType(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TSThisType {
    return node?.type === AST_NODE_TYPES.TSThisType;
}

function isTSTypeAliasDeclaration(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TSTypeAliasDeclaration {
    return node?.type === AST_NODE_TYPES.TSTypeAliasDeclaration;
}

function isTSTypeAssertion(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TSTypeAssertion {
    return node?.type === AST_NODE_TYPES.TSTypeAssertion;
}

function isTSTypeLiteral(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TSTypeLiteral {
    return node?.type === AST_NODE_TYPES.TSTypeLiteral;
}

function isTSTypeReference(
    node: null | TSESTree.Node | undefined
): node is TSESTree.TSTypeReference {
    return node?.type === AST_NODE_TYPES.TSTypeReference;
}

function isUnaryExpression(
    node: null | TSESTree.Node | undefined
): node is TSESTree.UnaryExpression {
    return node?.type === AST_NODE_TYPES.UnaryExpression;
}

function isVariableDeclaration(
    node: null | TSESTree.Node | undefined
): node is TSESTree.VariableDeclaration {
    return node?.type === AST_NODE_TYPES.VariableDeclaration;
}

function isVariableDeclarator(
    node: null | TSESTree.Node | undefined
): node is TSESTree.VariableDeclarator {
    return node?.type === AST_NODE_TYPES.VariableDeclarator;
}

/** Removes TypeScript wrappers, such as `as const`, `satisfies` and `<const>`. */
function unwrapExpression(node: TSESTree.Node): TSESTree.Node;
function unwrapExpression(node: null | TSESTree.Node): null | TSESTree.Node;
function unwrapExpression(node: null | TSESTree.Node): null | TSESTree.Node {
    if (isTSExpressionWrapper(node) || isTSTypeAssertion(node)) {
        return unwrapExpression(node.expression);
    }

    return node;
}

export {
    isArrayExpression,
    isArrayPattern,
    isArrowFunctionExpression,
    isAssignmentExpression,
    isAssignmentPattern,
    isBinaryExpression,
    isBlockStatement,
    isCallExpression,
    isChainExpression,
    isClassDeclaration,
    isClassExpression,
    isConditionalExpression,
    isConstAssertion,
    isDecorator,
    isEmptyStatement,
    isExportAllDeclaration,
    isExportDefaultDeclaration,
    isExportNamedDeclaration,
    isExpressionStatement,
    isFunctionDeclaration,
    isFunctionExpression,
    isIdentifier,
    isImportBindingDefinition,
    isImportDeclaration,
    isImportDefaultSpecifier,
    isImportNamespaceSpecifier,
    isImportSpecifier,
    isJSXAttribute,
    isJSXClosingElement,
    isJSXElement,
    isJSXExpressionContainer,
    isJSXFragment,
    isJSXIdentifier,
    isJSXIdentifierToken,
    isJSXSpreadAttribute,
    isLiteral,
    isLogicalExpression,
    isMemberExpression,
    isMethodDefinition,
    isNewExpression,
    isObjectExpression,
    isObjectPattern,
    isParameterDefinition,
    isPrivateIdentifier,
    isProgram,
    isProperty,
    isPropertyDefinition,
    isRestElement,
    isReturnStatement,
    isSequenceExpression,
    isSpreadElement,
    isStaticBlock,
    isSuper,
    isTemplateLiteral,
    isThisExpression,
    isTSAbstractMethodDefinition,
    isTSAsExpression,
    isTSDeclareFunction,
    isTSEnumDeclaration,
    isTSExportAssignment,
    isTSExpressionWrapper,
    isTSImportEqualsDeclaration,
    isTSInstantiationExpression,
    isTSInterfaceBody,
    isTSInterfaceDeclaration,
    isTSMethodSignature,
    isTSModuleBlock,
    isTSNamespaceExportDeclaration,
    isTSNonNullExpression,
    isTSParameterProperty,
    isTSPropertySignature,
    isTSQualifiedName,
    isTSSatisfiesExpression,
    isTSThisType,
    isTSTypeAliasDeclaration,
    isTSTypeAssertion,
    isTSTypeLiteral,
    isTSTypeReference,
    isUnaryExpression,
    isVariableDeclaration,
    isVariableDeclarator,
    unwrapExpression,
};
