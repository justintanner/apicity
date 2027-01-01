// The request fields an endpoint function declares in the package's types.
//
// A function that copies its request (`const { id, ...rest } = req`) hides
// which fields it reads from the copy, and a GET endpoint often has no zod
// schema. The published declarations name them all. They also say what the
// small functions beside the client take and give.
import ts from "typescript";

const COMPILER_OPTIONS = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  strict: true,
  skipLibCheck: true,
  noEmit: true,
  types: [],
};

/** Objects a parameter may be that are not a request. */
const NOT_REQUESTS = new Set([
  "AbortSignal",
  "Array",
  "ArrayBuffer",
  "Blob",
  "Date",
  "File",
  "FormData",
  "Uint8Array",
  "URLSearchParams",
]);

function constituents(type) {
  return type.isUnion() ? type.types : [type];
}

function isNothing(type) {
  const nothing =
    ts.TypeFlags.Undefined | ts.TypeFlags.Null | ts.TypeFlags.Void;
  return (type.flags & nothing) !== 0;
}

/** A value of the type for field `key`, or `undefined` when any will do. */
function sampleOf(checker, type, key) {
  const [first] = constituents(type).filter((part) => !isNothing(part));
  if (first === undefined) return undefined;
  if (first.isStringLiteral() || first.isNumberLiteral()) return first.value;
  if (first.flags & ts.TypeFlags.StringLike) return `zz_${key}`;
  if (first.flags & ts.TypeFlags.NumberLike) return 3;
  if (first.flags & ts.TypeFlags.BooleanLike) return true;
  if (!checker.isArrayType(first)) return undefined;
  const [element] = checker.getTypeArguments(first);
  const item = sampleOf(checker, element, `${key}_0`);
  if (item === undefined) return undefined;
  return typeof item === "string" && item.startsWith("zz_")
    ? [item, `zz_${key}_1`]
    : [item];
}

function isRequest(checker, type) {
  if ((type.flags & (ts.TypeFlags.Object | ts.TypeFlags.Intersection)) === 0) {
    return false;
  }
  const name = type.getSymbol()?.getName() ?? "";
  return (
    !NOT_REQUESTS.has(name) &&
    !checker.isArrayType(type) &&
    type.getCallSignatures().length === 0
  );
}

/** Each field of the request objects a call signature takes, with a sample. */
function fieldsOf(checker, signature, source) {
  const fields = {};
  for (const parameter of signature.getParameters()) {
    const declared = checker.getTypeOfSymbolAtLocation(parameter, source);
    for (const type of constituents(declared)) {
      if (!isRequest(checker, type)) continue;
      for (const property of checker.getPropertiesOfType(type)) {
        const key = property.getName();
        const held = checker.getTypeOfSymbolAtLocation(property, source);
        fields[key] ??= sampleOf(checker, held, key);
      }
    }
  }
  return fields;
}

function exportedType(checker, source, name) {
  const module = checker.getSymbolAtLocation(source);
  const symbol = checker
    .getExportsOfModule(module)
    .find((candidate) => candidate.getName() === name);
  const isAlias = (symbol.flags & ts.SymbolFlags.Alias) !== 0;
  const target = isAlias ? checker.getAliasedSymbol(symbol) : symbol;
  return checker.getTypeOfSymbolAtLocation(target, source);
}

const PLAIN =
  ts.TypeFlags.StringLike |
  ts.TypeFlags.NumberLike |
  ts.TypeFlags.BooleanLike |
  ts.TypeFlags.Undefined |
  ts.TypeFlags.Null;
/** How deep an object is written out. */
const DEEPEST = 3;

/** The parts of a union, with `boolean` for its two halves. */
function joined(parts) {
  const own = new Set(parts);
  const isBoolean = own.has("true") && own.has("false");
  const others = [...own].filter((part) => !/^(true|false)$/.test(part));
  return [...(isBoolean ? others : own), ...(isBoolean ? ["boolean"] : [])];
}

/** A type without the names the package gives its types. */
function writtenOut(checker, type, source, depth = 0) {
  const inner = (part) => writtenOut(checker, part, source, depth);
  if ((type.flags & PLAIN) !== 0) return checker.typeToString(type);
  if (type.isUnion()) return joined(type.types.map(inner)).join(" | ");
  if (checker.isArrayType(type)) {
    const item = inner(checker.getTypeArguments(type)[0]);
    return item.includes(" | ") ? `(${item})[]` : `${item}[]`;
  }
  if (!isRequest(checker, type) || depth === DEEPEST) return "Json";
  const fields = checker.getPropertiesOfType(type).map((property) => {
    const isOptional = (property.flags & ts.SymbolFlags.Optional) !== 0;
    const held = checker.getTypeOfSymbolAtLocation(property, source);
    const shown = isOptional ? checker.getNonNullableType(held) : held;
    const text = writtenOut(checker, shown, source, depth + 1);
    return `${property.getName()}${isOptional ? "?" : ""}: ${text}`;
  });
  return fields.length === 0 ? "Json" : `{ ${fields.join("; ")} }`;
}

/** What a parameter is called, and the type of what it takes. */
function parameterOf(checker, symbol, source) {
  const declared = symbol.valueDeclaration;
  const type = checker.getTypeOfSymbolAtLocation(symbol, source);
  const isOptional = declared.questionToken !== undefined;
  const isRest = declared.dotDotDotToken !== undefined;
  const held = isOptional ? checker.getNonNullableType(type) : type;
  const parts = constituents(held);
  const isPlain = parts.every((part) => (part.flags & PLAIN) !== 0);
  return {
    name: symbol.getName(),
    type: isPlain ? writtenOut(checker, held, source) : "unknown",
    ...(isOptional && { optional: true }),
    ...(isRest && { rest: true }),
  };
}

/**
 * What the functions `names` of the declaration file `entry` take and give:
 * `{ name: { parameters: [{ name, type, optional?, rest? }], returns } }`.
 */
export function declaredFunctions(entry, names) {
  const program = ts.createProgram([entry], COMPILER_OPTIONS);
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(entry);
  const described = names.map((name) => {
    const type = exportedType(checker, source, name);
    const [signature] = type.getCallSignatures();
    const parameters = signature
      .getParameters()
      .map((symbol) => parameterOf(checker, symbol, source));
    const returns = writtenOut(checker, signature.getReturnType(), source);
    return [name, { parameters, returns }];
  });
  return Object.fromEntries(described);
}

function optionType(checker, type) {
  if (type.flags & ts.TypeFlags.StringLike) return "string";
  if (type.flags & ts.TypeFlags.BooleanLike) return "boolean";
  if (!checker.isArrayType(type)) return undefined;
  const [element] = checker.getTypeArguments(type);
  return element.flags & ts.TypeFlags.StringLike ? "string[]" : undefined;
}

/** The factory's options that hold text, a list of it or a flag, by type. */
function optionsOf(checker, signature, source) {
  const options = {};
  for (const parameter of signature.getParameters()) {
    const declared = checker.getTypeOfSymbolAtLocation(parameter, source);
    for (const property of checker.getPropertiesOfType(
      checker.getNonNullableType(declared)
    )) {
      const held = checker.getTypeOfSymbolAtLocation(property, source);
      const [first] = constituents(held).filter((part) => !isNothing(part));
      if (first === undefined) continue;
      const type = optionType(checker, first);
      if (type !== undefined) options[property.getName()] = type;
    }
  }
  return options;
}

/**
 * What the declaration file `entry` says of the provider `factoryName`
 * makes: its `options`, and `fieldsAt(accessPath)`, the request fields of
 * one function as `{ field: sample }`.
 */
export function declaredTypes(entry, factoryName) {
  const program = ts.createProgram([entry], COMPILER_OPTIONS);
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(entry);
  const factory = exportedType(checker, source, factoryName);
  const [make] = factory.getCallSignatures();
  const provider = make.getReturnType();
  const fieldsAt = (accessPath) => {
    let type = provider;
    for (const segment of accessPath.split(".")) {
      const property = checker.getPropertyOfType(type, segment);
      if (property === undefined) return {};
      type = checker.getTypeOfSymbolAtLocation(property, source);
    }
    return Object.assign(
      {},
      ...type
        .getCallSignatures()
        .map((signature) => fieldsOf(checker, signature, source))
    );
  };
  return { fieldsAt, options: optionsOf(checker, make, source) };
}
