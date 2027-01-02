// Adapted from the retirement plan's surface_diff.mjs. Compare each
// exported type and also each call on a client separately: a difference
// in .schema on a callable must not hide the rest of that namespace.
import ts from "typescript";

const printer = ts.createPrinter({ removeComments: true });
const isAny = (type) => Boolean(type.flags & ts.TypeFlags.Any);
const fits = (checker, from, to) =>
  isAny(from) || isAny(to)
    ? isAny(from) === isAny(to)
    : checker.isTypeAssignableTo(from, to);

function definition(symbol, checker, type) {
  // Rendering just typeToString on a named interface gives its own name.
  // Keep the actual declaration, including overloads, fields and generics.
  const text = symbol.declarations
    ?.filter((d) => !ts.isSourceFile(d))
    .map((d) =>
      printer.printNode(ts.EmitHint.Unspecified, d, d.getSourceFile())
    )
    .join(" ");
  return (
    text ||
    checker
      .typeToString(type, undefined, ts.TypeFormatFlags.NoTruncation)
      .replace(/"[^"]*\/node_modules\//g, '"')
  );
}

const callableMembers = new Set([
  "length",
  "name",
  "call",
  "apply",
  "bind",
  "caller",
  "arguments",
  "toString",
]);

// Guard against cycles on this path only. A shared type can occur at many
// paths. Recurse even when this node itself is a function.
function client(checker, type, at, seen, out) {
  if (seen.has(type)) return;
  seen.add(type);
  const calls = type.getCallSignatures();
  if (calls.length) {
    const text = calls
      .map((signature) =>
        checker.signatureToString(
          signature,
          signature.declaration,
          ts.TypeFormatFlags.NoTruncation
        )
      )
      .join(" | ");
    out.set(at, { kind: "call", calls, text });
  }
  for (const member of type.getProperties()) {
    const name = member.getName();
    if (
      ["schema", "example", "prototype"].includes(name) ||
      /Schema$/.test(name)
    )
      continue;
    if (calls.length && callableMembers.has(name)) continue;
    const declaration = member.valueDeclaration ?? member.declarations?.[0];
    if (!declaration) continue;
    const child = checker.getTypeOfSymbolAtLocation(member, declaration);
    if (
      child.flags &
      (ts.TypeFlags.StringLike |
        ts.TypeFlags.NumberLike |
        ts.TypeFlags.BooleanLike)
    )
      continue;
    client(checker, child, at ? at + "." + name : name, seen, out);
  }
  seen.delete(type);
}

export function surface(program, file, module, generics = new Map()) {
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(file);
  const symbol = checker.getSymbolAtLocation(source);
  if (!symbol) throw new Error("Missing module " + file);
  const rows = new Map();
  for (const exported of checker.getExportsOfModule(symbol)) {
    const name = exported.getName();
    const target =
      exported.flags & ts.SymbolFlags.Alias
        ? checker.getAliasedSymbol(exported)
        : exported;
    const value = Boolean(target.flags & ts.SymbolFlags.Value);
    const type = value
      ? checker.getTypeOfSymbolAtLocation(target, source)
      : (generics.get(target) ?? checker.getDeclaredTypeOfSymbol(target));
    const kind = !value
      ? "type"
      : target.flags & ts.SymbolFlags.Class
        ? "class"
        : target.flags & ts.SymbolFlags.Function
          ? "function"
          : /Schema$/.test(name)
            ? "schema"
            : "value";
    rows.set(name, { kind, type, text: definition(target, checker, type) });
    if (/^create[A-Z]/.test(name)) {
      for (const signature of type.getCallSignatures()) {
        client(
          checker,
          signature.getReturnType(),
          name + "()",
          new Set(),
          rows
        );
      }
    }
  }
  for (const [name, value] of Object.entries(module)) {
    if (!rows.has(name)) rows.set(name, { kind: "undeclared", text: "-" });
    rows.get(name).runtime = typeof value;
  }
  return rows;
}

function optional(parameter) {
  const node = parameter.valueDeclaration;
  return Boolean(
    parameter.flags & ts.SymbolFlags.Optional ||
    node?.questionToken ||
    node?.initializer ||
    node?.dotDotDotToken
  );
}

// Can callers of expected give every argument to actual, and use the
// result? Run this in both directions. Keep all reasons per callable.
function incompatible(checker, expected, actual) {
  if (expected.length !== actual.length) return "overloads";
  const reasons = new Set();
  expected.forEach((signature, index) => {
    const other = actual[index];
    const params = signature.getParameters();
    const theirs = other.getParameters();
    params.forEach((param, i) => {
      const arg = theirs[i];
      if (!arg) {
        reasons.add("missing parameter " + (i + 1));
        return;
      }
      const a = checker.getTypeOfSymbol(param);
      const b = checker.getTypeOfSymbol(arg);
      if (!isAny(b) && !fits(checker, a, b))
        reasons.add("narrower parameter " + (i + 1));
      if (optional(param) && !optional(arg))
        reasons.add("required parameter " + (i + 1));
    });
    if (theirs.slice(params.length).some((p) => !optional(p)))
      reasons.add("new required parameter");
    const result = signature.getReturnType();
    if (!isAny(result) && !fits(checker, other.getReturnType(), result))
      reasons.add("result");
  });
  return [...reasons].join(", ") || "ok";
}

export function compare(checker, expected, actual) {
  if (!expected) return "extra";
  if (!actual) return "missing";
  if (expected.calls)
    return incompatible(checker, expected.calls, actual.calls);
  if (expected.kind !== actual.kind) return "kind";
  if (!expected.type) return "ok";
  if (isAny(expected.type) !== isAny(actual.type)) return "one any";
  return fits(checker, actual.type, expected.type) ? "ok" : "incompatible";
}

// Zod itself and RequestSchema intentionally differ. Compare the data on
// either side of the check independently from the schema object's methods.
// Go by the type, not a suffix (e.g. ElevenLabsPhoneNumberProvider).
export function schemaComparison(checker, expected, actual) {
  const original = expected?.type;
  if (!original?.getProperty("_zod") || !original.getProperty("parse")) return;
  const member = (type, key) => {
    const prop = type?.getProperty(key);
    if (prop) return checker.getTypeOfSymbol(prop);
  };
  const input = member(original, "_input");
  const output = member(original, "_output");
  const generated = actual?.type;
  const types = member(member(generated, "~standard"), "types");
  const data = types && checker.getNonNullableType(types);
  const accepted = member(data, "input");
  const result = member(data, "output");
  const methods = ["parse", "safeParse", "parseAsync", "safeParseAsync"];
  const results = methods.map((key) => {
    const signature = member(generated, key)?.getCallSignatures()[0];
    if (!signature) return;
    const parameter = signature.getParameters()[0];
    if (
      !parameter ||
      !(checker.getTypeOfSymbol(parameter).flags & ts.TypeFlags.Unknown)
    )
      return;
    const value = signature.getReturnType();
    const async = key.endsWith("Async");
    if (async && !value.getProperty("then")) return;
    const type = async ? checker.getAwaitedType(value) : value;
    if (!key.startsWith("safe")) return type;
    const success =
      type?.isUnion() &&
      type.types.find(
        (part) => member(part, "success") === checker.getTrueType()
      );
    return success ? member(success, "data") : undefined;
  });
  const outputs = [result, ...results];
  const match = (a, b) => Boolean(a && b && fits(checker, a, b));
  return [
    match(accepted, input),
    match(input, accepted),
    outputs.every((value) => match(value, output)),
    outputs.every((value) => match(output, value)),
  ];
}
