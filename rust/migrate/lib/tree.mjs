// JavaScript as expression trees: what the Rust crate apicity-script
// evaluates.
//
// The tree covers the syntax the exported functions use and nothing else: a
// construct this file does not know fails the export, with the file and line,
// instead of being written wrong.
//
// A node is a JSON scalar or an array whose first item names it.
//
// Expressions
//   1.5  "text"  true  false       literals
//   ["null"]                       null
//   ["i", name]                    identifier
//   ["t", head, [[E, text]..]]     template literal
//   ["a", [E | ["...", E] | ["hole"]]]             array literal
//   ["o", [["p", key, E] | ["c", E, E] | ["s", E]]]  object literal:
//                                  property, computed key, spread
//   ["f", [param..], body]         function; body ["e", E] or ["blk", [S]]
//   [".", E, name]  ["?.", E, name]        member, optional member
//   ["[]", E, E]    ["?[]", E, E]          index, optional index
//   ["()", E, [arg]]  ["?()", E, [arg]]    call, optional call
//   ["paren", E]                   parentheses that end an optional chain
//   ["new", name, [arg]]
//   ["bin", op, E, E]              === !== == != < > <= >= + - * / % ** in
//                                  instanceof
//   ["&&", E, E]  ["||", E, E]  ["??", E, E]
//   ["!", E]  ["neg", E]  ["pos", E]  ["typeof", E]
//   ["?:", E, E, E]
//   ["=", op, target, E]           = += -= *= /= ??= ||= &&=
//   ["++", target, prefix, delta]
//   ["re", source, flags]
// Statements
//   ["var", [[P, E | null]..]]  ["ret", E | null]  ["if", E, S, S | null]
//   ["blk", [S]]  ["x", E]  ["forof", P, E, S]
//   ["for", S | null, E | null, E | null, S]  ["cont"]  ["brk"]
//   ["fn", name, F]  ["try", S, S]  ["throw", E]
// Patterns and parameters
//   ["i", name]
//   ["pa", [["e", P, E | null] | ["r", P] | ["h"]]]
//   ["po", [["k", key, P, E | null] | ["r", P]]]
//   param: ["e", P, E | null] | ["r", P]

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const REPO = path.resolve(import.meta.dirname, "../../..");
const UNICODE = path.join(REPO, "rust/spec/unicode.json");

export const ts = createRequire(path.join(REPO, "package.json"))("typescript");
const K = ts.SyntaxKind;

const BINARY = new Map([
  [K.EqualsEqualsEqualsToken, "==="],
  [K.ExclamationEqualsEqualsToken, "!=="],
  [K.EqualsEqualsToken, "=="],
  [K.ExclamationEqualsToken, "!="],
  [K.LessThanToken, "<"],
  [K.GreaterThanToken, ">"],
  [K.LessThanEqualsToken, "<="],
  [K.GreaterThanEqualsToken, ">="],
  [K.PlusToken, "+"],
  [K.MinusToken, "-"],
  [K.AsteriskToken, "*"],
  [K.SlashToken, "/"],
  [K.PercentToken, "%"],
  [K.AsteriskAsteriskToken, "**"],
  [K.InKeyword, "in"],
  [K.InstanceOfKeyword, "instanceof"],
]);
const LOGICAL = new Map([
  [K.AmpersandAmpersandToken, "&&"],
  [K.BarBarToken, "||"],
  [K.QuestionQuestionToken, "??"],
]);
const ASSIGNMENT = new Map([
  [K.EqualsToken, "="],
  [K.PlusEqualsToken, "+="],
  [K.MinusEqualsToken, "-="],
  [K.AsteriskEqualsToken, "*="],
  [K.SlashEqualsToken, "/="],
  [K.QuestionQuestionEqualsToken, "??="],
  [K.BarBarEqualsToken, "||="],
  [K.AmpersandAmpersandEqualsToken, "&&="],
]);
const PREFIX = new Map([
  [K.ExclamationToken, "!"],
  [K.MinusToken, "neg"],
  [K.PlusToken, "pos"],
]);

export function unsupported(node, what = "unsupported syntax") {
  const file = node.getSourceFile();
  const { line, character } = file.getLineAndCharacterOfPosition(
    node.getStart(file)
  );
  return new Error(
    `${file.fileName}:${line + 1}:${character + 1}: ${what} ` +
      `(${K[node.kind]})`
  );
}

function isChainLink(node) {
  return (
    (ts.isPropertyAccessExpression(node) ||
      ts.isElementAccessExpression(node) ||
      ts.isCallExpression(node)) &&
    (node.flags & ts.NodeFlags.OptionalChain) !== 0
  );
}

function propertyKey(name) {
  if (ts.isIdentifier(name) || ts.isStringLiteralLike(name)) return name.text;
  if (ts.isNumericLiteral(name)) return String(Number(name.text));
  throw unsupported(name, "unsupported property name");
}

function pattern(name) {
  if (ts.isIdentifier(name)) return ["i", name.text];
  if (ts.isArrayBindingPattern(name)) {
    return ["pa", name.elements.map(arrayPatternElement)];
  }
  if (ts.isObjectBindingPattern(name)) {
    return ["po", name.elements.map(objectPatternElement)];
  }
  throw unsupported(name, "unsupported binding");
}

function arrayPatternElement(element) {
  if (ts.isOmittedExpression(element)) return ["h"];
  if (element.dotDotDotToken) return ["r", pattern(element.name)];
  return ["e", pattern(element.name), optional(element.initializer)];
}

function objectPatternElement(element) {
  if (element.dotDotDotToken) return ["r", pattern(element.name)];
  const key = propertyKey(element.propertyName ?? element.name);
  return ["k", key, pattern(element.name), optional(element.initializer)];
}

export function parameter(node) {
  if (node.dotDotDotToken) return ["r", pattern(node.name)];
  return ["e", pattern(node.name), optional(node.initializer)];
}

export function optional(node) {
  return node === undefined ? null : expression(node);
}

export function functionNode(node) {
  const modifiers = ts.getModifiers(node) ?? [];
  if (
    node.asteriskToken ||
    modifiers.some((modifier) => modifier.kind === K.AsyncKeyword)
  ) {
    throw unsupported(node, "async and generator functions are not exported");
  }
  const body = ts.isBlock(node.body)
    ? ["blk", node.body.statements.map(statement)]
    : ["e", expression(node.body)];
  return ["f", node.parameters.map(parameter), body];
}

function argument(node) {
  if (ts.isSpreadElement(node)) return ["...", expression(node.expression)];
  if (ts.isOmittedExpression(node)) return ["hole"];
  return expression(node);
}

export function objectProperty(node) {
  if (ts.isSpreadAssignment(node)) return ["s", expression(node.expression)];
  if (ts.isShorthandPropertyAssignment(node)) {
    return ["p", node.name.text, ["i", node.name.text]];
  }
  if (ts.isMethodDeclaration(node)) {
    return ["p", propertyKey(node.name), functionNode(node)];
  }
  if (!ts.isPropertyAssignment(node)) throw unsupported(node);
  const value = expression(node.initializer);
  if (ts.isComputedPropertyName(node.name)) {
    return ["c", expression(node.name.expression), value];
  }
  return ["p", propertyKey(node.name), value];
}

function assignmentTarget(node) {
  const target = expression(node);
  if (!Array.isArray(target) || !["i", ".", "[]"].includes(target[0])) {
    throw unsupported(node, "unsupported assignment target");
  }
  return target;
}

function binary(node) {
  const operator = node.operatorToken.kind;
  if (BINARY.has(operator)) {
    return [
      "bin",
      BINARY.get(operator),
      expression(node.left),
      expression(node.right),
    ];
  }
  if (LOGICAL.has(operator)) {
    return [
      LOGICAL.get(operator),
      expression(node.left),
      expression(node.right),
    ];
  }
  if (ASSIGNMENT.has(operator)) {
    return [
      "=",
      ASSIGNMENT.get(operator),
      assignmentTarget(node.left),
      expression(node.right),
    ];
  }
  throw unsupported(node.operatorToken, "unsupported operator");
}

function unary(node) {
  if (
    node.operator === K.PlusPlusToken ||
    node.operator === K.MinusMinusToken
  ) {
    const delta = node.operator === K.PlusPlusToken ? 1 : -1;
    const prefix = ts.isPrefixUnaryExpression(node);
    return ["++", assignmentTarget(node.operand), prefix, delta];
  }
  if (ts.isPrefixUnaryExpression(node) && PREFIX.has(node.operator)) {
    return [PREFIX.get(node.operator), expression(node.operand)];
  }
  throw unsupported(node, "unsupported operator");
}

function template(node) {
  return [
    "t",
    node.head.text,
    node.templateSpans.map((span) => [
      expression(span.expression),
      span.literal.text,
    ]),
  ];
}

function regularExpression(node) {
  const close = node.text.lastIndexOf("/");
  return ["re", node.text.slice(1, close), node.text.slice(close + 1)];
}

function parenthesized(node) {
  const inner = expression(node.expression);
  const parent = node.parent;
  const continues =
    (ts.isPropertyAccessExpression(parent) ||
      ts.isElementAccessExpression(parent) ||
      ts.isCallExpression(parent)) &&
    parent.expression === node;
  return continues && isChainLink(node.expression) ? ["paren", inner] : inner;
}

export function expression(node) {
  switch (node.kind) {
    case K.NumericLiteral:
      return Number(node.text);
    case K.StringLiteral:
    case K.NoSubstitutionTemplateLiteral:
      return node.text;
    case K.TrueKeyword:
      return true;
    case K.FalseKeyword:
      return false;
    case K.NullKeyword:
      return ["null"];
    case K.Identifier:
      return ["i", node.text];
    case K.ParenthesizedExpression:
      return parenthesized(node);
    case K.TemplateExpression:
      return template(node);
    case K.RegularExpressionLiteral:
      return regularExpression(node);
    case K.ArrayLiteralExpression:
      return ["a", node.elements.map(argument)];
    case K.ObjectLiteralExpression:
      return ["o", node.properties.map(objectProperty)];
    case K.ArrowFunction:
    case K.FunctionExpression:
      return functionNode(node);
    case K.PropertyAccessExpression:
      return [
        node.questionDotToken ? "?." : ".",
        expression(node.expression),
        node.name.text,
      ];
    case K.ElementAccessExpression:
      return [
        node.questionDotToken ? "?[]" : "[]",
        expression(node.expression),
        expression(node.argumentExpression),
      ];
    case K.CallExpression:
      return [
        node.questionDotToken ? "?()" : "()",
        expression(node.expression),
        node.arguments.map(argument),
      ];
    case K.NewExpression:
      if (!ts.isIdentifier(node.expression)) throw unsupported(node);
      return [
        "new",
        node.expression.text,
        (node.arguments ?? []).map(argument),
      ];
    case K.BinaryExpression:
      return binary(node);
    case K.PrefixUnaryExpression:
    case K.PostfixUnaryExpression:
      return unary(node);
    case K.TypeOfExpression:
      return ["typeof", expression(node.expression)];
    case K.ConditionalExpression:
      return [
        "?:",
        expression(node.condition),
        expression(node.whenTrue),
        expression(node.whenFalse),
      ];
    default:
      throw unsupported(node);
  }
}

export function declarations(list) {
  return [
    "var",
    list.declarations.map((declaration) => [
      pattern(declaration.name),
      optional(declaration.initializer),
    ]),
  ];
}

function loopBinding(initializer) {
  if (
    !ts.isVariableDeclarationList(initializer) ||
    initializer.declarations.length !== 1
  ) {
    throw unsupported(initializer, "a loop must declare its variable");
  }
  return pattern(initializer.declarations[0].name);
}

function forInitializer(initializer) {
  if (initializer === undefined) return null;
  if (ts.isVariableDeclarationList(initializer)) {
    return declarations(initializer);
  }
  return ["x", expression(initializer)];
}

/** `try { .. } catch { .. }`: neither the error's name nor a `finally`. */
function tryStatement(node) {
  const { tryBlock, catchClause, finallyBlock } = node;
  if (!catchClause || catchClause.variableDeclaration || finallyBlock) {
    throw unsupported(node);
  }
  return ["try", statement(tryBlock), statement(catchClause.block)];
}

export function statement(node) {
  switch (node.kind) {
    case K.VariableStatement:
      return declarations(node.declarationList);
    case K.ReturnStatement:
      return ["ret", optional(node.expression)];
    case K.IfStatement:
      return [
        "if",
        expression(node.expression),
        statement(node.thenStatement),
        node.elseStatement ? statement(node.elseStatement) : null,
      ];
    case K.Block:
      return ["blk", node.statements.map(statement)];
    case K.ExpressionStatement:
      return ["x", expression(node.expression)];
    case K.ForOfStatement:
      if (node.awaitModifier) throw unsupported(node);
      return [
        "forof",
        loopBinding(node.initializer),
        expression(node.expression),
        statement(node.statement),
      ];
    case K.ForStatement:
      return [
        "for",
        forInitializer(node.initializer),
        optional(node.condition),
        optional(node.incrementor),
        statement(node.statement),
      ];
    case K.ContinueStatement:
    case K.BreakStatement:
      if (node.label) throw unsupported(node, "labels are not exported");
      return [node.kind === K.ContinueStatement ? "cont" : "brk"];
    case K.FunctionDeclaration:
      return ["fn", node.name.text, functionNode(node)];
    case K.TryStatement:
      return tryStatement(node);
    case K.ThrowStatement:
      return ["throw", expression(node.expression)];
    case K.EmptyStatement:
      return ["blk", []];
    default:
      throw unsupported(node);
  }
}

/** Add the source of every regular expression in a tree to `sources`. */
function collectRegexSources(node, sources) {
  if (!Array.isArray(node)) return;
  if (node[0] === "re" && typeof node[1] === "string") sources.push(node[1]);
  for (const child of node) collectRegexSources(child, sources);
}

/** The inclusive code point ranges a `\p{..}` class matches in this Node. */
function propertyRanges(property) {
  const matcher = new RegExp(`^\\p{${property}}$`, "u");
  const ranges = [];
  let start = -1;
  for (let point = 0; point <= 0x110000; point++) {
    const inside =
      point <= 0x10ffff &&
      !(point >= 0xd800 && point <= 0xdfff) &&
      matcher.test(String.fromCodePoint(point));
    if (inside && start < 0) start = point;
    if (!inside && start >= 0) {
      ranges.push([start, point - 1]);
      start = -1;
    }
  }
  return ranges;
}

/**
 * Make sure `spec/unicode.json` has every `\p{..}` class the trees use. The
 * file is shared, so classes it already has stay.
 */
export function writeUnicodeProperties(trees, extraSources = []) {
  const sources = [...extraSources];
  collectRegexSources(trees, sources);
  const used = sources.flatMap((source) =>
    [...source.matchAll(/\\[pP]\{([^}]+)\}/g)].map((match) => match[1])
  );
  const held = fs.existsSync(UNICODE)
    ? JSON.parse(fs.readFileSync(UNICODE, "utf8"))
    : {};
  const names = [...new Set([...Object.keys(held), ...used])].sort();
  const lines = names.map(
    (name) => `${JSON.stringify(name)}:${JSON.stringify(propertyRanges(name))}`
  );
  fs.writeFileSync(UNICODE, `{\n${lines.join(",\n")}\n}\n`);
  return [...new Set(used)].sort();
}
