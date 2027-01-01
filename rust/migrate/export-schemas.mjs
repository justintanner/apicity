// Export the request schemas of every provider package to rust/spec/schemas,
// for the Rust crate apicity-check to judge requests with.
//
//   node rust/migrate/export-schemas.mjs [provider…]
//
// A schema here is the live zod object of the built package, so the export
// holds what zod would do and not what its JSON Schema says. One file per
// provider:
//
//   endpoints   "METHOD dotPath" -> the node of its request schema
//   carried     "METHOD dotPath" -> the name of every other schema that the
//               function carries, such as the one of its answer -> node
//   named       the name the package exports a schema by -> its node
//   maps        the name it exports a map of schemas by -> key -> node
//   guards      KIE only: model id -> the node createTask checks it with
//   parameters  "METHOD dotPath" -> parameter -> the node of its schema, for
//               a path parameter the package holds against one
//   checks      the package's own functions that look a request over before
//               it is sent: name -> {call: function, throws: bool}; one that
//               does not throw gives back a list of issues
//   nodes       the schemas, each once; a node names others by their place
//   code        the hand-written checks, as lib/library.mjs writes them:
//               `functions`, and the `values` several of them share; a
//               function that asks a schema names its node, as in `$12`
//
// A node:
//
//   kind      what the value must be, by one of
//               "string" "number" "boolean" "null" "undefined" "unknown"
//               "never" "function" "custom"
//               {one_of: [value…]}
//               {object: {shape: [[key, node]…], rest?: node}}
//               {array: node}
//               {tuple: {items: [node…], rest?: node}}
//               {record: {key: node, value: node, keys?: [value…]}}
//               {union: [node…]}
//               {tagged_union: {options: [node…], tag, values}}, `values`
//                 being [value | {}, option | null]…, {} for no value and
//                 null for one that several options claim
//               {optional: node} {nullable: node} {lazy: node}
//               {default: [node, tree]} {prefault: [node, tree]}
//               {pipe: [node, node]}
//   checks    what runs after the kind fits, in order: {rule, error, abort}
//   error     the message that replaces the usual one
//   absent    how a missing value is taken: "allowed" or "replaced"
//   optional  true when the result may be missing
//   literal   true for a `one_of` that is a literal and no enum, which only
//             their JSON Schemas tell apart
//   about     the description the package gives it
//
// The rules of a check:
//
//   {min_length: n} {max_length: n} {length_equals: n}
//   {greater_than: [n, inclusive]} {less_than: [n, inclusive]}
//   {multiple_of: n} "integer"
//   {regex: pattern} {date: pattern} {starts_with: text} "base64"
//   {url: {protocol?: pattern, hostname?: pattern}}
//   {refine: {call, path?: [key…], params?: tree}}
//   {instance_of: class} {super_refine: function} {overwrite: function}
//
// where a pattern is [source, flags].
//
// Everything not listed fails the export: a kind of schema, a field of its
// definition or a check this file does not know would otherwise be lost.
import {
  functionOf,
  loadCatalog,
  loadFactory,
  loadModule,
  nodeAt,
  probeOptions,
  PROVIDERS,
} from "./lib/providers.mjs";

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

import { variablesOf } from "./lib/closures.mjs";
import { fail, Library, patternOf, rowsOf } from "./lib/library.mjs";
import { writeUnicodeProperties } from "./lib/tree.mjs";
import { unlistedOf } from "./unlisted.mjs";

const REPO = path.resolve(import.meta.dirname, "../..");
const SPEC = process.env.APICITY_SPEC_OUT ?? path.join(REPO, "rust/spec");
const OUT = path.join(SPEC, "schemas");

/** The zod the provider packages themselves load: its ES modules, whose
 * functions read differently from those `require` would find. */
const zodEntry = createRequire(
  path.join(REPO, "packages/provider/openai/package.json")
).resolve("zod");
const { z } = await import(
  pathToFileURL(path.join(path.dirname(zodEntry), "index.js")).href
);

// ---------------------------------------------------------------------------
// Zod's own checks, told apart from hand-written ones by their source
// ---------------------------------------------------------------------------

function firstCheck(schema) {
  return schema._zod.def.checks[0];
}

const sourceOf = (check) => String(check._zod.check);

const ZOD_CHECKS = new Map(
  Object.entries({
    min_length: firstCheck(z.string().min(1)),
    max_length: firstCheck(z.string().max(1)),
    length_equals: firstCheck(z.string().length(1)),
    greater_than: firstCheck(z.number().gt(1)),
    less_than: firstCheck(z.number().lt(1)),
    multiple_of: firstCheck(z.number().multipleOf(1)),
    number_format: z.int(),
    overwrite: firstCheck(z.string().trim()),
    "string_format:regex": firstCheck(z.string().regex(/a/)),
    "string_format:starts_with": firstCheck(z.string().startsWith("a")),
    "string_format:url": z.url(),
    "string_format:date": z.iso.date(),
    "string_format:base64": z.base64(),
    custom: firstCheck(z.string().refine(() => true)),
  }).map(([name, check]) => [name, sourceOf(check)])
);

const INSTANCE_CHECK = sourceOf(z.instanceof(Blob));
const SUPER_REFINE = sourceOf(firstCheck(z.string().superRefine(() => {})));

// ---------------------------------------------------------------------------
// One provider's tables
// ---------------------------------------------------------------------------

/** Refuse a definition that says something this file does not read. */
function assertFields(object, known, where) {
  for (const [key, value] of Object.entries(object)) {
    if (known.includes(key) || value === undefined) continue;
    fail(where, `unknown field ${key}`);
  }
}

/** The object without the fields that say nothing. */
function plain(object) {
  return Object.fromEntries(
    Object.entries(object).filter(
      ([, value]) => value !== undefined && value !== false
    )
  );
}

/** A message given with a schema or a check. Zod keeps it in a function. */
function messageOf(def, where) {
  if (def.error === undefined) return undefined;
  if (!/^\(\) => params(\.error)?$/.test(String(def.error))) {
    fail(where, `an error function: ${def.error}`);
  }
  const text = def.error();
  if (typeof text !== "string") fail(where, `an error that is no text`);
  return text;
}

function assertScalar(value, where) {
  const type = typeof value;
  if (value === null || type === "string" || type === "boolean") return value;
  if (type === "number" && Number.isFinite(value) && !Object.is(value, -0)) {
    return value;
  }
  return fail(where, `${String(value)} is no plain value`);
}

/** All that a check uses of zod itself. */
const ZOD_IN_CHECKS = {
  ZodIssueCode: { custom: z.ZodIssueCode.custom },
};

class Tables extends Library {
  constructor(provider) {
    super();
    this.provider = provider;
    this.nodes = [];
  }

  /** Of zod a check sees only what it uses. */
  standIn(value) {
    return value === z ? ZOD_IN_CHECKS : value;
  }

  /** A schema that a function asks goes by its place among the nodes. */
  value(given, where) {
    if (given?._zod === undefined) return super.value(given, where);
    return ["i", "$" + this.schema(given, where)];
  }

  /** One of a package's own checks. */
  check(fn, where) {
    const call = this.function(fn, where);
    return { call, throws: this.throws(call) };
  }

  // --- checks --------------------------------------------------------------

  /** One check. An aborting one leaves the later checks out. */
  checkOf(check, where) {
    const { def } = check._zod;
    const common = plain({
      error: messageOf(def, where),
      abort: def.abort,
    });
    const source = sourceOf(check);
    if (source === SUPER_REFINE) {
      assertFields(def, ["check"], where);
      const written = variablesOf(check._zod.check).get("fn")();
      return { rule: { super_refine: this.function(written, where) } };
    }
    if (source === INSTANCE_CHECK) {
      assertFields(def, ["type", "check", "fn", "abort", "error"], where);
      const { name } = check._zod.bag.Class;
      return { rule: { instance_of: name }, ...common };
    }
    const kind =
      def.check === "string_format" ? `${def.check}:${def.format}` : def.check;
    if (ZOD_CHECKS.get(kind) !== source) {
      fail(where, `a check of its own (${kind}): ${source}`);
    }
    return { rule: this.rule(kind, def, where), ...common };
  }

  rule(kind, def, where) {
    const own = ["type", "check", "checks", "error", "abort"];
    const known = (...names) => assertFields(def, [...own, ...names], where);
    switch (kind) {
      case "min_length":
        known("minimum", "when");
        return { min_length: def.minimum };
      case "max_length":
        known("maximum", "when");
        return { max_length: def.maximum };
      case "length_equals":
        known("length", "when");
        return { length_equals: def.length };
      case "greater_than":
      case "less_than":
        known("value", "inclusive");
        return { [kind]: [def.value, def.inclusive] };
      case "multiple_of":
        known("value");
        return { multiple_of: def.value };
      case "number_format":
        known("format");
        if (def.format !== "safeint") fail(where, `the format ${def.format}`);
        return "integer";
      case "overwrite":
        known("tx");
        return { overwrite: this.function(def.tx, where) };
      case "string_format:regex":
        known("format", "pattern");
        return { regex: patternOf(def.pattern) };
      case "string_format:date":
        known("format", "pattern");
        return { date: patternOf(def.pattern) };
      case "string_format:starts_with":
        known("format", "pattern", "prefix");
        return { starts_with: def.prefix };
      case "string_format:base64":
        known("format", "pattern");
        return "base64";
      case "string_format:url":
        known("format", "protocol", "hostname");
        return {
          url: plain({
            protocol: def.protocol && patternOf(def.protocol),
            hostname: def.hostname && patternOf(def.hostname),
          }),
        };
      case "custom":
        known("fn", "path", "params");
        return {
          refine: plain({
            call: this.function(def.fn, where),
            path: def.path?.length ? def.path : undefined,
            params: def.params && this.value(def.params, `${where} params`),
          }),
        };
      default:
        return fail(where, `unknown check ${kind}`);
    }
  }

  // --- schemas -------------------------------------------------------------

  schema(schema, where) {
    if (!schema?._zod?.traits?.has("$ZodType")) fail(where, "no schema");
    return this.place(this.nodes, schema, () => this.node(schema, where));
  }

  node(schema, where) {
    const { def, traits, optin, optout } = schema._zod;
    // A format such as `z.url()` is a schema and its own first check.
    const checks = [
      ...(traits.has("$ZodCheck") ? [schema] : []),
      ...(def.checks ?? []),
    ];
    return {
      kind: this.kind(schema, def, where),
      ...plain({
        checks: checks.length
          ? checks.map((check) => this.checkOf(check, where))
          : undefined,
        error: messageOf(def, where),
        absent: { optional: "allowed", defaulted: "replaced" }[optin],
        optional: optout === "optional",
        literal: def.type === "literal",
        about: schema.description,
      }),
    };
  }

  kind(schema, def, where) {
    const known = (...names) => {
      const isCheck = schema._zod.traits.has("$ZodCheck");
      if (isCheck) return; // `rule` reads the rest of the definition.
      assertFields(def, ["type", "checks", "error", ...names], where);
    };
    const inner = (part, name) => this.schema(part, `${where}${name}`);
    const scalars = (values) => values.map((item) => assertScalar(item, where));
    switch (def.type) {
      case "string":
      case "number":
      case "boolean":
      case "null":
      case "undefined":
      case "unknown":
      case "never":
      case "custom":
        known();
        return def.type;
      case "any":
        known();
        return "unknown";
      case "function":
        known("input", "output");
        return "function";
      case "enum":
        known("entries");
        return { one_of: scalars([...schema._zod.values]) };
      case "literal":
        known("values");
        return { one_of: scalars(def.values) };
      case "array":
        known("element");
        return { array: inner(def.element, "[]") };
      case "tuple":
        known("items", "rest");
        return {
          tuple: plain({
            items: def.items.map((item, index) => inner(item, `[${index}]`)),
            rest: def.rest ? inner(def.rest, "[]") : undefined,
          }),
        };
      case "object":
        known("shape", "catchall");
        return {
          object: plain({
            shape: Object.entries(def.shape).map(([key, part]) => [
              key,
              inner(part, `.${key}`),
            ]),
            rest: def.catchall ? inner(def.catchall, ".*") : undefined,
          }),
        };
      case "record": {
        known("keyType", "valueType");
        const keys = def.keyType._zod.values;
        return {
          record: plain({
            key: inner(def.keyType, "{key}"),
            value: inner(def.valueType, "{}"),
            keys: keys && scalars([...keys]),
          }),
        };
      }
      case "union":
        known("options", "discriminator", "inclusive");
        return this.union(def, inner);
      case "optional":
      case "nullable":
        known("innerType");
        return { [def.type]: inner(def.innerType, "") };
      case "default":
      case "prefault":
        known("innerType", "defaultValue");
        return {
          [def.type]: [
            inner(def.innerType, ""),
            this.fresh(def.defaultValue, `${where} default`),
          ],
        };
      case "pipe":
        known("in", "out");
        return { pipe: [inner(def.in, ""), inner(def.out, "")] };
      case "lazy":
        known("getter", "_cachedInner");
        return { lazy: inner(schema._zod.innerType, "") };
      default:
        return fail(where, `unknown schema type ${def.type}`);
    }
  }

  /** A default value: written out, since every parse gets a copy. */
  fresh(value, where) {
    if (value === null || typeof value !== "object") {
      return this.value(value, where);
    }
    return this.contents(value, where);
  }

  union(def, inner) {
    const options = def.options.map((option, at) => inner(option, `|${at}`));
    if (def.discriminator === undefined) return { union: options };
    return {
      tagged_union: {
        options,
        tag: def.discriminator,
        values: this.tagged(def),
      },
    };
  }

  /** Which option each value of the telling field stands for, in order. */
  tagged(def) {
    const found = new Map();
    def.options.forEach((option, at) => {
      for (const value of option._zod.propValues[def.discriminator]) {
        found.set(value, found.has(value) ? null : at);
      }
    });
    return [...found].map(([value, at]) => [value ?? {}, at]);
  }
}

// ---------------------------------------------------------------------------
// Which schemas belong to which endpoint
// ---------------------------------------------------------------------------

const isSchema = (value) => value?._zod?.traits?.has("$ZodType") === true;

/**
 * The functions the catalog has no row for: those of `unlisted.mjs`, and the
 * streaming ones `infer.mjs` lists.
 */
function functionsBeside(provider) {
  const file = path.join(REPO, `rust/spec/providers/${provider}.json`);
  const { functions = [] } = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, "utf8"))
    : {};
  const unlisted = unlistedOf(provider);
  const own = new Set(unlisted.map((row) => row.dotPath));
  return [...functions.filter((row) => !own.has(row.dotPath)), ...unlisted];
}

/** Every function of the client, by its key `"METHOD dotPath"`. */
function* functionsOf(provider, instance, catalog) {
  const keyOf = ({ method, dotPath }) => `${method} ${dotPath}`;
  for (const entry of catalog.filter((row) => row.provider === provider)) {
    yield [keyOf(entry), functionOf(instance, entry, catalog).fn];
  }
  for (const entry of functionsBeside(provider)) {
    yield [keyOf(entry), nodeAt(instance, entry.accessPath ?? entry.dotPath)];
  }
}

/** The nodes of the schemas that functions have for their requests. */
function requestSchemas(functions, tables) {
  const nodes = {};
  for (const [key, fn] of functions) {
    if (!isSchema(fn?.schema)) continue;
    nodes[key] = tables.schema(fn.schema, `${tables.provider} ${key}`);
  }
  return nodes;
}

/** The nodes of the other schemas that functions carry, by their names. */
function carriedSchemas(functions, tables) {
  const nodes = {};
  for (const [key, fn] of functions) {
    const others = Object.entries(fn ?? {}).filter(
      ([name, value]) => name !== "schema" && isSchema(value)
    );
    if (others.length === 0) continue;
    const where = `${tables.provider} ${key}`;
    nodes[key] = mapped(Object.fromEntries(others), where, tables);
  }
  return nodes;
}

/** Whether the value is an object with nothing but schemas in it. */
function isMap(value) {
  if (value === null || typeof value !== "object" || isSchema(value)) {
    return false;
  }
  const held = Object.values(value);
  return held.length > 0 && held.every(isSchema);
}

/** The nodes of the schemas in a map. */
function mapped(map, where, tables) {
  const nodes = {};
  for (const [key, schema] of Object.entries(map)) {
    nodes[key] = tables.schema(schema, `${where} ${key}`);
  }
  return nodes;
}

/**
 * The schemas the package exports, whichever of its modules does. KIE keeps
 * its map of guards beside the client.
 */
async function exportedSchemas(provider, spec, tables) {
  const found = { named: {}, maps: {} };
  const modules =
    provider === "kie" ? ["zod", "index", "kie"] : ["zod", "index"];
  for (const module of modules) {
    const exported = Object.entries(await loadModule(spec, module));
    for (const [name, value] of exported) {
      const where = `${provider} ${name}`;
      if (isSchema(value)) found.named[name] = tables.schema(value, where);
      if (isMap(value)) found.maps[name] = mapped(value, where, tables);
    }
  }
  return found;
}

/** KIE's createTask picks its schema by model id. */
async function guardSchemas(provider, spec) {
  if (provider !== "kie") return [];
  const { CREATE_TASK_GUARDS } = await loadModule(spec, "kie");
  return Object.entries(CREATE_TASK_GUARDS);
}

/**
 * What a package looks over besides the request schema of an endpoint, by a
 * function of the endpoint's that knows it: checks of the package's own, and
 * the schemas of path parameters.
 */
const LOOKED_OVER = {
  google: {
    "POST v1.projects.locations.publishers.google.models.generateContent": {
      checks: ["assertValidGenerateContentModelRequest"],
    },
  },
  simplefunctions: {
    "GET api.agent.world.path": { checks: ["encodePath"] },
    "GET data.v1.candles": {
      parameters: { ticker: "SimpleFunctionsTickerSchema" },
    },
    "GET data.v1.markets.retrieve": {
      parameters: { ticker: "SimpleFunctionsTickerSchema" },
    },
    "GET data.v1.orderbook": {
      parameters: { ticker: "SimpleFunctionsTickerSchema" },
    },
    "GET data.v1.trades": {
      parameters: { ticker: "SimpleFunctionsTickerSchema" },
    },
  },
  xai: {
    "POST v1.videos.generations": {
      checks: ["collectXaiVideoReferenceIssues"],
    },
  },
};

/** The checks and parameter schemas `LOOKED_OVER` names. */
async function lookedOver(provider, spec, instance, catalog, tables) {
  const known = Object.entries(LOOKED_OVER[provider] ?? {});
  // A paid endpoint's function is wrapped and knows nothing of the package.
  const exported = known.length > 0 ? await loadModule(spec, "zod") : {};
  const checks = {};
  const parameters = {};
  for (const [key, wanted] of known) {
    const entry = catalog.find(
      (row) =>
        row.provider === provider && `${row.method} ${row.dotPath}` === key
    );
    if (entry === undefined) fail(provider, `no endpoint ${key}`);
    const variables = variablesOf(functionOf(instance, entry, catalog).fn);
    const found = (name) => {
      const value = variables.get(name)?.() ?? exported[name];
      return value ?? fail(`${provider} ${key}`, `no ${name}`);
    };
    for (const name of wanted.checks ?? []) {
      checks[name] = tables.check(found(name), `${provider} ${name}`);
    }
    for (const [name, schema] of Object.entries(wanted.parameters ?? {})) {
      parameters[key] ??= {};
      parameters[key][name] = tables.schema(found(schema), `${key} ${name}`);
    }
  }
  return { checks, parameters };
}

async function exportProvider(provider, spec, catalog) {
  const factory = await loadFactory(spec);
  const noFetch = () => fail(provider, "a request while exporting");
  const instance = factory({ ...probeOptions(provider, spec), fetch: noFetch });
  const tables = new Tables(provider);
  const functions = [...functionsOf(provider, instance, catalog)];
  const endpoints = requestSchemas(functions, tables);
  const guards = {};
  for (const [model, schema] of await guardSchemas(provider, spec)) {
    guards[model] = tables.schema(schema, `${provider} guard ${model}`);
  }
  const others = await lookedOver(provider, spec, instance, catalog, tables);
  const carried = carriedSchemas(functions, tables);
  const exported = await exportedSchemas(provider, spec, tables);
  return { endpoints, guards, ...others, carried, ...exported, tables };
}

/** One row a line, so a changed schema is a small diff. */
function layout(exported) {
  const { endpoints, guards, parameters, checks } = exported;
  const { carried, named, maps, tables } = exported;
  const map = (entries) => JSON.stringify(entries, null, 0);
  return (
    `{"endpoints":${map(endpoints)},\n"guards":${map(guards)},\n` +
    `"parameters":${map(parameters)},\n"checks":${map(checks)},\n` +
    `"carried":${map(carried)},\n"named":${map(named)},\n` +
    `"maps":${map(maps)},\n` +
    `"nodes":${rowsOf(tables.nodes)},\n` +
    `"code":{"functions":${rowsOf(tables.functions)},\n` +
    `"values":${rowsOf(tables.values)}}}\n`
  );
}

/** The sources of the regular expressions the checks themselves hold. */
function checkPatterns(tables) {
  const rules = tables.nodes
    .flatMap((node) => node.checks ?? [])
    .map(({ rule }) => rule);
  return rules
    .flatMap(({ regex, date, url }) => [
      regex,
      date,
      url?.protocol,
      url?.hostname,
    ])
    .filter(Boolean)
    .map(([source]) => source);
}

async function main() {
  const wanted = process.argv.slice(2);
  const catalog = await loadCatalog();
  fs.mkdirSync(OUT, { recursive: true });
  const trees = [];
  const patterns = [];
  let total = 0;
  for (const [provider, spec] of Object.entries(PROVIDERS)) {
    if (wanted.length > 0 && !wanted.includes(provider)) continue;
    const exported = await exportProvider(provider, spec, catalog);
    const { tables, endpoints } = exported;
    const file = path.join(OUT, `${provider}.json`);
    if (tables.nodes.length === 0) {
      fs.rmSync(file, { force: true });
      continue;
    }
    const text = layout(exported);
    fs.writeFileSync(file, text);
    trees.push(tables.functions.map(({ code }) => code));
    patterns.push(...checkPatterns(tables));
    total += text.length;
    console.error(
      `${provider}: ${Object.keys(endpoints).length} schemas, ` +
        `${tables.nodes.length} nodes, ${tables.functions.length} functions, ` +
        `${tables.values.length} values, ${text.length} bytes`
    );
  }
  writeUnicodeProperties(trees, patterns);
  console.error(`${total} bytes under ${path.relative(REPO, OUT)}`);
  process.exit(0);
}

await main();
