// Functions of a package as data: `functions`, each an expression tree
// (tree.mjs) with the variables around it, and `values`, the objects several
// of them share. The Rust crate apicity-script runs them.
//
// In the tree of a variable `#12` names the function at place 12 and `@3`
// the value at place 3.
import { variablesOf } from "./closures.mjs";
import { expression, functionNode, parameter, ts } from "./tree.mjs";

export function fail(where, what) {
  throw new Error(`${where}: ${what}`);
}

/** A pattern as [source, flags]. */
export const patternOf = (regex) => [regex.source, regex.flags];

/** The names a piece of code uses, and those it declares itself. */
function namesIn(node, used = new Set(), declared = new Set()) {
  if (ts.isIdentifier(node)) {
    const { parent } = node;
    const isKey =
      (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
      (ts.isPropertyAssignment(parent) && parent.name === node) ||
      (ts.isBindingElement(parent) && parent.propertyName === node);
    const declares =
      (ts.isParameter(parent) ||
        ts.isVariableDeclaration(parent) ||
        ts.isBindingElement(parent) ||
        ts.isFunctionDeclaration(parent)) &&
      parent.name === node;
    const isOwnName = ts.isFunctionExpression(parent) && parent.name === node;
    if (declares) declared.add(node.text);
    else if (!isKey && !isOwnName) used.add(node.text);
  }
  ts.forEachChild(node, (child) => {
    namesIn(child, used, declared);
  });
  return { used, declared };
}

/** The built-in functions a package hands on by name. */
const BUILT_IN = new Map([
  [Number.isInteger, "Number.isInteger"],
  [Number.isSafeInteger, "Number.isSafeInteger"],
  [Number.isFinite, "Number.isFinite"],
]);

/** A function's source. A built-in one has none, so it is called by name. */
function sourceText(fn, where) {
  const text = String(fn);
  if (!text.includes("[native code]")) return text;
  if (!BUILT_IN.has(fn)) fail(where, `the built-in ${fn.name}`);
  return `(value) => ${BUILT_IN.get(fn)}(value)`;
}

/** The one expression `text` is. */
function parsed(text, where) {
  const file = ts.createSourceFile(
    where,
    `(${text})`,
    ts.ScriptTarget.ES2022,
    true,
    ts.ScriptKind.JS
  );
  return file.statements[0]?.expression?.expression;
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

const isErrorClass = (value) =>
  typeof value === "function" && value.prototype instanceof Error;

/** `new Name(..)` as a call of `Name`, for each of the names in `classes`. */
function withMakers(tree, classes) {
  if (!Array.isArray(tree)) return tree;
  if (tree[0] === "new" && classes.has(tree[1])) {
    return withMakers(["()", ["i", tree[1]], ...tree.slice(2)], classes);
  }
  return tree.map((part) => withMakers(part, classes));
}

/** What `super(message)` makes of a message: a text, whatever it is given. */
const messageText = (message) => [
  "?:",
  ["bin", "===", message, ["i", "undefined"]],
  "",
  ["t", "", [[message, ""]]],
];

/** One statement of an error's constructor, as the property it sets. */
function propertySet(node, where) {
  const { expression: set } = node;
  if (
    set &&
    ts.isCallExpression(set) &&
    set.expression.kind === ts.SyntaxKind.SuperKeyword &&
    set.arguments.length === 1
  ) {
    return ["p", "message", messageText(expression(set.arguments[0]))];
  }
  const isOwn =
    set &&
    ts.isBinaryExpression(set) &&
    set.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
    ts.isPropertyAccessExpression(set.left) &&
    set.left.expression.kind === ts.SyntaxKind.ThisKeyword;
  if (!isOwn) fail(where, `a constructor that does ${node.getText()}`);
  return ["p", set.left.name.text, expression(set.right)];
}

/** An error class as a function that gives an object with its properties. */
function errorMaker(errorClass, where) {
  const written = parsed(String(errorClass), where);
  const constructor = written.members.find(ts.isConstructorDeclaration);
  if (constructor === undefined) fail(where, "no constructor");
  const properties = constructor.body.statements.map((node) =>
    propertySet(node, where)
  );
  const parameters = constructor.parameters.map(parameter);
  return ["f", parameters, ["e", ["o", properties]]];
}

/** What a function made by `thrownBy` calls. */
const THROWING = new WeakMap();

/**
 * `fn`, which throws what it finds wrong and otherwise gives nothing, as a
 * function that gives what it would throw.
 */
export function thrownBy(fn) {
  const caught = (...args) => {
    try {
      fn(...args);
    } catch (error) {
      return error;
    }
    return undefined;
  };
  THROWING.set(caught, fn);
  return caught;
}

/** What a function made by `spokenBy` calls. */
const SPOKEN = new WeakMap();

/** `fn`, giving `{value}`, or `{error}` for what it would throw. */
export function spokenBy(fn) {
  const spoken = (...args) => {
    try {
      return { value: fn(...args) };
    } catch (error) {
      return { error };
    }
  };
  SPOKEN.set(spoken, fn);
  return spoken;
}

/** An object with the one property `name`. */
const holding = (name, given) => [
  "o",
  [["p", name, given ?? ["i", "undefined"]]],
];

/** Statements that return an object with what they return or throw. */
function givingBoth(tree) {
  if (!Array.isArray(tree)) return tree;
  if (tree[0] === "ret") return ["ret", holding("value", tree[1])];
  if (tree[0] === "throw") return ["ret", holding("error", tree[1])];
  // What a function inside this one throws or returns is not its own.
  if (tree[0] === "f") return tree;
  return tree.map(givingBoth);
}

/** The body of a function for `spokenBy`. */
function spokenBody(body, where) {
  if (body[0] === "e") return ["e", holding("value", body[1])];
  if (JSON.stringify(body).includes('["try",')) fail(where, "a try");
  return givingBoth(body);
}

/** `tree` with a `return` in the place of each `throw`. */
function returningErrors(tree, where) {
  if (!Array.isArray(tree)) return tree;
  if (tree[0] === "try") fail(where, "a try around what it throws");
  if (tree[0] === "ret" && tree[1] !== null) fail(where, "a value returned");
  if (tree[0] === "throw") return ["ret", tree[1]];
  // What a function inside this one throws or returns is not its own.
  if (tree[0] === "f") return tree;
  return tree.map((part) => returningErrors(part, where));
}

// ---------------------------------------------------------------------------
// The table
// ---------------------------------------------------------------------------

export class Library {
  constructor() {
    this.functions = [];
    this.values = [];
    this.places = new Map();
  }

  /** The place of `subject` in a table, written there the first time. */
  place(table, subject, describe) {
    const held = this.places.get(subject);
    if (held !== undefined) return held;
    const place = table.length;
    // Reserved first: a schema or a function may lead back to itself.
    table.push(null);
    this.places.set(subject, place);
    table[place] = describe();
    return place;
  }

  /** Values of other libraries that a function here may only look at. */
  standIn(value) {
    return value;
  }

  /** A value as an expression tree. */
  value(given, where) {
    const value = this.standIn(given);
    if (value === undefined) return ["i", "undefined"];
    if (value === null) return ["null"];
    if (value === Blob || value === File) return ["i", value.name];
    if (typeof value === "function") {
      return ["i", `#${this.function(value, where)}`];
    }
    if (typeof value === "number" && !Number.isFinite(value)) {
      fail(where, `the number ${value}`);
    }
    if (["string", "number", "boolean"].includes(typeof value)) return value;
    if (value instanceof RegExp) return ["re", ...patternOf(value)];
    return ["i", `@${this.shared(value, where)}`];
  }

  /** An object several functions may look at, kept once. */
  shared(value, where) {
    return this.place(this.values, value, () => this.contents(value, where));
  }

  contents(value, where) {
    const list = (items) => [
      "a",
      items.map((item, index) => this.value(item, `${where}[${index}]`)),
    ];
    if (Array.isArray(value)) return list(value);
    if (value instanceof Set) return ["new", "Set", [list([...value])]];
    if (value instanceof Map) return ["new", "Map", [list([...value])]];
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      fail(where, `a ${value.constructor?.name ?? "strange object"}`);
    }
    return [
      "o",
      Object.entries(value).map(([key, item]) => [
        "p",
        key,
        this.value(item, `${where}.${key}`),
      ]),
    ];
  }

  function(fn, where) {
    return this.place(this.functions, fn, () => this.code(fn, where));
  }

  /** Whether a function, or one it uses, throws an error of its own. */
  throws(place, seen = new Set()) {
    if (seen.has(place)) return false;
    seen.add(place);
    const text = JSON.stringify(this.functions[place]);
    if (text.includes('["throw",')) return true;
    return [...text.matchAll(/\["i","#(\d+)"\]/g)].some(([, other]) =>
      this.throws(Number(other), seen)
    );
  }

  /** What `new errorClass(..)` makes, by the class's constructor. */
  maker(errorClass, where) {
    return { names: {}, code: errorMaker(errorClass, where) };
  }

  code(fn, where) {
    if (isErrorClass(fn)) return this.maker(fn, where);
    const throwing = THROWING.get(fn);
    if (throwing !== undefined) return this.returning(throwing, where);
    const spoken = SPOKEN.get(fn);
    if (spoken !== undefined) {
      const { names, code } = this.quietly(spoken, where);
      const [kind, parameters, body] = code;
      return { names, code: [kind, parameters, spokenBody(body, where)] };
    }
    const written = parsed(sourceText(fn, where), `${where} (${fn.name})`);
    const isFunction =
      written &&
      (ts.isArrowFunction(written) || ts.isFunctionExpression(written));
    if (!isFunction) fail(where, `no plain function: ${String(fn)}`);
    const variables = variablesOf(fn);
    const { used, declared } = namesIn(written);
    const names = {};
    const errors = new Set();
    for (const name of [...used].sort()) {
      if (declared.has(name) || !variables.has(name)) continue;
      const value = variables.get(name)();
      if (isErrorClass(value)) errors.add(name);
      names[name] = this.value(value, `${where} ${name}`);
    }
    return { names, code: withMakers(functionNode(written), errors) };
  }

  /**
   * The tables with rows that read alike as one, and where a function is now.
   * A package makes some functions anew for every endpoint.
   */
  compact() {
    let { functions, values } = this;
    let placeOf = (place) => place;
    for (let size = Infinity; functions.length + values.length < size; ) {
      size = functions.length + values.length;
      const [code, held] = [merged(functions), merged(values)];
      const move = (row) => moved(row, code.places, held.places);
      [functions, values] = [code.rows.map(move), held.rows.map(move)];
      const before = placeOf;
      placeOf = (place) => code.places[before(place)];
    }
    return { functions, values, placeOf };
  }

  /** The code of a function that calls none that throws. */
  quietly(fn, where) {
    const { names, code } = this.code(fn, where);
    for (const [, place] of JSON.stringify(names).matchAll(/"#(\d+)"/g)) {
      if (this.throws(Number(place))) fail(where, "a function that throws");
    }
    return { names, code };
  }

  /** The code of a function for `thrownBy`. */
  returning(fn, where) {
    const { names, code } = this.quietly(fn, where);
    const [kind, parameters, body] = code;
    return { names, code: [kind, parameters, returningErrors(body, where)] };
  }
}

/** `rows` without those that read alike, and where each of them went. */
function merged(rows) {
  const kept = new Map();
  const places = rows.map((row) => {
    const text = JSON.stringify(row);
    if (!kept.has(text)) kept.set(text, kept.size);
    return kept.get(text);
  });
  return { rows: [...kept.keys()].map((text) => JSON.parse(text)), places };
}

/** `tree` with the places of functions and values moved. */
function moved(tree, functions, values) {
  if (!Array.isArray(tree)) {
    if (tree === null || typeof tree !== "object") return tree;
    return Object.fromEntries(
      Object.entries(tree).map(([key, item]) => [
        key,
        moved(item, functions, values),
      ])
    );
  }
  const [, table, place] = /^([#@])(\d+)$/.exec(tree[1]) ?? [];
  if (tree[0] === "i" && table !== undefined) {
    return ["i", `${table}${(table === "#" ? functions : values)[place]}`];
  }
  return tree.map((item) => moved(item, functions, values));
}

/** One row a line, so a changed function is a small diff. */
export function rowsOf(list) {
  if (list.length === 0) return "[]";
  return `[\n${list.map((row) => JSON.stringify(row)).join(",\n")}\n]`;
}
