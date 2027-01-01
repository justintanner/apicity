// What the endpoints answer with, as the provider packages declare it. Writes
// rust/spec/answers/<provider>.json:
//
//   answers     what each function gives, by "METHOD dotPath": one entry, or
//               several where the package tells its calls apart. `id` marks
//               the call that starts with the id of one thing, `when` the
//               one whose request has this value in this field; the one
//               without a mark is every other call. `generic` has the type
//               parameters a caller chooses the answer with.
//   types       the types those name, and those they name in turn, as they
//               are declared
//   inner       the names among them that the package does not export
//
//   node rust/migrate/answers.mjs [provider…]
//
// It needs what `infer.mjs` wrote.
import { Declarations, openDeclarations } from "./lib/declarations.mjs";
import {
  declarationsOf,
  OTHER_FACTORIES,
  PROVIDERS,
} from "./lib/providers.mjs";

import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const REPO = path.resolve(import.meta.dirname, "../..");
const SPEC = process.env.APICITY_SPEC_OUT ?? path.join(REPO, "rust/spec");
const OUT = path.join(SPEC, "answers");

const partsOf = (type) => (type.isUnion() ? type.types : [type]);

/** The first parameter of a signature: its type, `undefined` left out. */
function firstType(declared, signature) {
  const [first] = signature.getParameters();
  if (first === undefined) return undefined;
  const { checker, source } = declared;
  const type = checker.getTypeOfSymbolAtLocation(first, source);
  return checker.getNonNullableType(type);
}

const isText = (type) =>
  type !== undefined &&
  partsOf(type).every((part) => (part.flags & ts.TypeFlags.StringLike) !== 0);

/** The field a request must have `true` or `false` in, by its type. */
function flagIn(declared, type) {
  if (type === undefined || isText(type)) return undefined;
  const { checker, source } = declared;
  for (const property of checker.getPropertiesOfType(type)) {
    const held = checker.getTypeOfSymbolAtLocation(property, source);
    const parts = partsOf(checker.getNonNullableType(held));
    const [text, ...others] = parts.map((part) => checker.typeToString(part));
    if (others.length > 0 || !/^(true|false)$/.test(text)) continue;
    return { [property.getName()]: text === "true" };
  }
  return undefined;
}

/** `Promise<A>` and `Promise<B>` as `Promise<A | B>`. */
function either(texts) {
  const held = texts.map((text) => /^Promise<([\s\S]*)>$/.exec(text)?.[1]);
  if (held.includes(undefined)) return texts.join(" | ");
  return `Promise<${held.join(" | ")}>`;
}

/** What the calls of one function give, told apart as far as they differ. */
function waysOf(declared, signatures) {
  const ways = signatures.map((signature) => ({
    signature,
    first: firstType(declared, signature),
    generic: declared.parametersOf(signature),
    gives: declared.returned(signature),
  }));
  const kinds = new Set(ways.map(({ gives }) => gives));
  if (kinds.size === 1) {
    const generic = ways.flatMap((one) => one.generic);
    if (generic.length > 0 && signatures.length > 1) {
      throw new Error(`several signatures, and ${generic.join(", ")}`);
    }
    return [{ ...(generic.length > 0 && { generic }), gives: ways[0].gives }];
  }
  const hasGeneric = ways.some(({ generic }) => generic.length > 0);
  if (!hasGeneric) {
    const isById = ways.some(({ first }) => isText(first));
    const marked = new Map();
    let distinct = true;
    for (const { first, gives } of ways) {
      const mark = isById
        ? isText(first) && { id: true }
        : { when: flagIn(declared, first) };
      const way = { ...mark, gives };
      const key = JSON.stringify({ ...way, gives: undefined });
      if ((marked.get(key)?.gives ?? gives) !== gives) {
        distinct = false;
        break;
      }
      marked.set(key, way);
    }
    if (distinct) {
      if (!marked.has("{}")) marked.set("{}", { gives: either([...kinds]) });
      return [...marked.values()];
    }
  }
  // Overloads told apart by the request's type rather than a boolean flag or id.
  return ways.map(({ signature, generic, gives }) => {
    const takes = declared.parameterType(signature, 0);
    if (takes === undefined) {
      throw new Error(`several signatures without a request type: ${gives}`);
    }
    return {
      ...(generic.length > 0 && { generic }),
      takes,
      gives,
    };
  });
}

/** The functions of the provider that send a request, or sign one. */
function functionsOf(name) {
  const file = path.join(SPEC, "providers", `${name}.json`);
  const spec = JSON.parse(fs.readFileSync(file, "utf8"));
  return [...spec.endpoints, ...(spec.functions ?? [])].filter(
    ({ method, accessPath }) => method !== "WS" && accessPath
  );
}

function answersOf(name, declared) {
  const client = declared.madeBy(PROVIDERS[name].factoryName);
  const answers = {};
  for (const { method, dotPath, accessPath } of functionsOf(name)) {
    const at = accessPath.split(".");
    const isOther = Object.hasOwn(OTHER_FACTORIES[name] ?? {}, at[0]);
    const root = isOther ? declared.madeBy(at.shift()) : client;
    const key = `${method} ${dotPath}`;
    try {
      const signatures = declared.memberOf(root, at).getCallSignatures();
      answers[key] = waysOf(declared, signatures);
    } catch (error) {
      throw new Error(`${name} ${key}: ${error.message}`, { cause: error });
    }
  }
  return answers;
}

/** An object with one member a line, so that a change is a small diff. */
function layout(entries) {
  const lines = entries.map(
    ([key, value]) => `${JSON.stringify(key)}:${JSON.stringify(value)}`
  );
  return `{\n${lines.join(",\n")}\n}`;
}

const wanted = process.argv.slice(2);
const names = Object.keys(PROVIDERS).filter(
  (name) => wanted.length === 0 || wanted.includes(name)
);
fs.mkdirSync(OUT, { recursive: true });
const entries = names.map((name) => declarationsOf(PROVIDERS[name]));
const opened = openDeclarations(entries);
names.forEach((name, at) => {
  const folder = path.dirname(entries[at]);
  const declared = new Declarations(opened, entries[at], folder);
  const answers = answersOf(name, declared);
  const types = [...declared.copied].sort(([a], [b]) => (a < b ? -1 : 1));
  const inner = types
    .filter(([type, { symbol }]) => declared.exported.get(type) !== symbol)
    .map(([type]) => type);
  const said = [
    `"answers":${layout(Object.entries(answers))}`,
    `"types":${layout(types.map(([type, { text }]) => [type, text]))}`,
    `"inner":${JSON.stringify(inner)}`,
  ];
  fs.writeFileSync(path.join(OUT, `${name}.json`), `{${said.join(",\n")}}\n`);
  console.log(
    `${name}: ${Object.keys(answers).length} answers, ${types.length} types`
  );
});
process.exit(0);
