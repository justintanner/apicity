// Export every table @apicity/cost bundles to rust/spec/cost, for the Rust
// crate apicity-cost to embed.
//
//   node rust/migrate/export-cost.mjs
//
// It reads the built package (packages/provider/cost/dist) and writes:
//
//   pricing/<provider>.json          the rate table of one provider, as data
//   constants/<module>.json          the other constants the estimator reads
//   script/<module>.json             the pricing modules as expression trees
//   slugs.json, display.json         model slugs and display names
//   endpoint-billing/<provider>.json billing records, grouped by provider
//   endpoint-cost-policy.json        cost tier policies
//   endpoint-pricing-keys.json       endpoint to pricing key bindings
//   paid-endpoints.json              the endpoints a provider package gates
//   frontier/types.json, frontier/<type>.json   the frontier registry
//   manifest.json                    what was written, with counts
//
// A per-unit pricing row is not only data: its `units`, `select[].pick`,
// `warn` and `extra` are functions of the request. Those cannot be evaluated
// ahead of time, so each pricing module is also written as a tree of the
// JavaScript it is made of (script/), which the Rust crate evaluates. The tree
// covers the syntax these modules use and nothing else: a construct this file
// does not know fails the export, with the file and line, instead of being
// written wrong.
//
// The output is deterministic: keys keep the order the package gives them,
// every file ends in a newline, and a file this run did not write is removed.
// Running it twice on unchanged sources changes nothing.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import {
  declarations,
  functionNode,
  objectProperty,
  optional,
  statement,
  ts,
  unsupported,
  writeUnicodeProperties,
} from "./lib/tree.mjs";

const REPO = path.resolve(import.meta.dirname, "../..");
const DIST = path.join(REPO, "packages/provider/cost/dist/src");
const OUT = path.join(REPO, "rust/spec/cost");

const K = ts.SyntaxKind;

// The modules whose functions the estimator calls at request time.
const SCRIPT_MODULES = [
  "seedance",
  "pricing/helpers",
  "pricing/agnes",
  "pricing/alibaba-chat",
  "pricing/alibaba",
  "pricing/anthropic",
  "pricing/bach",
  "pricing/elevenlabs",
  "pricing/fal",
  "pricing/fireworks",
  "pricing/google",
  "pricing/googleflow",
  "pricing/kie",
  "pricing/kimicoding",
  "pricing/machgen-images",
  "pricing/machgen",
  "pricing/nunchux",
  "pricing/openai",
  "pricing/quo",
  "pricing/s3",
  "pricing/wavespeed",
  "pricing/x",
  "pricing/xai",
  "pricing/zaicoding",
];

// Exported constants the Rust logic reads as data. Every other exported
// value of a pricing module must be a function, the provider's own table, or
// named in IGNORED_EXPORTS, so a new export forces a decision here.
const CONSTANTS = {
  "pricing/alibaba": [
    "ALIBABA_SCOPED_MEDIA_RATES",
    "ALIBABA_SCOPED_TOKEN_RATES",
  ],
  "pricing/alibaba-chat": ["ALIBABA_CHAT"],
  "pricing/bach": ["BACH_MODEL_BY_LOWER"],
  "pricing/elevenlabs": ["ELEVENLABS_LIST_NOTE"],
  "pricing/fal": ["FAL_DYNAMIC_PRICING_ENDPOINTS", "FAL_DYNAMIC_BILLED_UNITS"],
  "pricing/fireworks": [
    "FIREWORKS_MODEL_SIZES",
    "FIREWORKS_EMBEDDING_RATES",
    "FIREWORKS_PRIORITY_RATES",
  ],
  "pricing/google": ["GOOGLE_MULTI_REGION_MODELS"],
  "pricing/s3": ["S3_EXCLUSIONS"],
};

// Exported constants whose values are nested per-unit pricing rows
// (`Record<model, Partial<Record<scope, PerUnitPricing>>>`). Their data is
// exported through `pricingRowData` beside `CONSTANTS`, while their functions
// stay in `script/`.
const SCOPED_PER_UNIT_CONSTANTS = {
  "pricing/alibaba": ["ALIBABA_SCOPED_MEDIA_ROWS"],
};

// Exports only script code reads; the script tree already carries them.
const IGNORED_EXPORTS = {
  seedance: ["SEEDANCE_2P0_SIZES", "SEEDANCE_2P5_SIZES", "SEEDANCE_2P6_SIZES"],
  "pricing/machgen-images": ["machgenImages"],
};

// An object literal with at least this many properties is written as a
// table, so the Rust side can evaluate one property without the others.
const TABLE_MIN_PROPERTIES = 8;

const written = new Map();

async function load(module) {
  return import(pathToFileURL(path.join(DIST, `${module}.js`)).href);
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

/** Refuse a value JSON cannot carry exactly, naming where it is. */
function assertData(value, where) {
  if (value === null) return;
  const type = typeof value;
  if (type === "string" || type === "boolean") return;
  if (type === "number") {
    if (!Number.isFinite(value) || Object.is(value, -0)) {
      throw new Error(`${where}: ${value} has no JSON form`);
    }
    return;
  }
  if (type !== "object") throw new Error(`${where}: ${type} is not data`);
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertData(item, `${where}[${index}]`));
    return;
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    throw new Error(`${where}: ${value.constructor?.name} is not data`);
  }
  for (const [key, item] of Object.entries(value)) {
    if (item === undefined) throw new Error(`${where}.${key}: undefined`);
    assertData(item, `${where}.${key}`);
  }
}

/**
 * One top-level entry per line, so a changed row is a one-line diff and the
 * file is still compact enough to embed.
 */
function layout(value) {
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]\n";
    return `[\n${value.map((item) => JSON.stringify(item)).join(",\n")}\n]\n`;
  }
  const lines = Object.entries(value).map(
    ([key, item]) => `${JSON.stringify(key)}:${JSON.stringify(item)}`
  );
  if (lines.length === 0) return "{}\n";
  return `{\n${lines.join(",\n")}\n}\n`;
}

function writeText(relative, text) {
  const file = path.join(OUT, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const previous = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  if (previous !== text) fs.writeFileSync(file, text);
  written.set(relative, Buffer.byteLength(text));
}

function writeJson(relative, value) {
  assertData(value, relative);
  writeText(relative, layout(value));
}

/** Delete the files of an earlier run that this run did not write. */
function removeStale(directory = "") {
  const absolute = path.join(OUT, directory);
  for (const entry of fs.readdirSync(absolute, { withFileTypes: true })) {
    const relative = path.join(directory, entry.name);
    if (relative === "vectors") continue;
    if (entry.isDirectory()) {
      removeStale(relative);
      if (fs.readdirSync(path.join(OUT, relative)).length === 0) {
        fs.rmdirSync(path.join(OUT, relative));
      }
    } else if (!written.has(relative)) {
      fs.unlinkSync(path.join(OUT, relative));
    }
  }
}

// ---------------------------------------------------------------------------
// Pricing tables as data
// ---------------------------------------------------------------------------

const TOKEN_FIELDS = new Set([
  "kind",
  "rate",
  "longContext",
  "modalityRates",
  "source",
]);
const PER_UNIT_FIELDS = new Set([
  "kind",
  "unit",
  "units",
  "select",
  "rates",
  "warn",
  "extra",
  "source",
]);
const SELECTOR_FIELDS = new Set(["name", "pick", "required"]);

function assertFields(object, allowed, where) {
  for (const key of Object.keys(object)) {
    if (!allowed.has(key)) throw new Error(`${where}: unknown field ${key}`);
  }
}

function selectorData(selector, where) {
  assertFields(selector, SELECTOR_FIELDS, where);
  if (typeof selector.pick !== "function") {
    throw new Error(`${where}: pick is not a function`);
  }
  return {
    name: selector.name,
    ...(selector.required !== undefined ? { required: selector.required } : {}),
  };
}

/**
 * The part of a pricing row that is data. A per-unit row's functions are
 * left to script/, and `warn` and `extra` are recorded as present so a
 * reader knows without evaluating anything.
 */
function pricingRowData(row, where) {
  if (row.kind === "tokens") {
    assertFields(row, TOKEN_FIELDS, where);
    return row;
  }
  if (row.kind !== "perUnit") throw new Error(`${where}: kind ${row.kind}`);
  assertFields(row, PER_UNIT_FIELDS, where);
  if (typeof row.units !== "function") {
    throw new Error(`${where}: units is not a function`);
  }
  return {
    kind: row.kind,
    unit: row.unit,
    select: row.select.map((selector, index) =>
      selectorData(selector, `${where}.select[${index}]`)
    ),
    rates: row.rates,
    ...(row.warn !== undefined ? { warn: true } : {}),
    ...(row.extra !== undefined ? { extra: true } : {}),
    source: row.source,
  };
}

function exportPricing(cost) {
  const counts = {};
  for (const [provider, table] of Object.entries(cost.PRICING)) {
    const rows = {};
    for (const [key, row] of Object.entries(table)) {
      rows[key] = pricingRowData(row, `PRICING.${provider}[${key}]`);
    }
    writeJson(`pricing/${provider}.json`, rows);
    counts[provider] = Object.keys(rows).length;
  }
  return counts;
}

async function exportConstants() {
  for (const module of SCRIPT_MODULES) {
    const exports = await load(module);
    const wanted = CONSTANTS[module] ?? [];
    const scopedRows = SCOPED_PER_UNIT_CONSTANTS[module] ?? [];
    const ignored = IGNORED_EXPORTS[module] ?? [];
    const provider = path.basename(module);
    for (const [name, value] of Object.entries(exports)) {
      const known =
        typeof value === "function" ||
        name === provider ||
        wanted.includes(name) ||
        scopedRows.includes(name) ||
        ignored.includes(name);
      if (!known) {
        throw new Error(
          `${module}: export ${name} is not listed in CONSTANTS or ` +
            "IGNORED_EXPORTS"
        );
      }
    }
    if (wanted.length === 0 && scopedRows.length === 0) continue;
    const constants = {};
    for (const name of wanted) {
      if (!(name in exports)) throw new Error(`${module}: no export ${name}`);
      constants[name] = exports[name];
    }
    for (const name of scopedRows) {
      if (!(name in exports)) throw new Error(`${module}: no export ${name}`);
      const models = {};
      for (const [model, scopes] of Object.entries(exports[name])) {
        const entries = {};
        for (const [scope, row] of Object.entries(scopes)) {
          entries[scope] = pricingRowData(row, `${name}[${model}][${scope}]`);
        }
        models[model] = entries;
      }
      constants[name] = models;
    }
    writeJson(`constants/${module.replace("pricing/", "")}.json`, constants);
  }
}

// ---------------------------------------------------------------------------
// Other tables
// ---------------------------------------------------------------------------

/**
 * Billing records by provider. Rows that share one billing object in the
 * source (the `rows()` helper) stay one group here; `at` is the index of the
 * group's first row in ENDPOINT_BILLING, which restores the whole order.
 */
function exportEndpointBilling(cost) {
  const byProvider = new Map();
  let group;
  cost.ENDPOINT_BILLING.forEach((policy, index) => {
    const { provider, method, dotPath } = policy.match;
    const extra = Object.keys(policy.match).filter(
      (key) => !["provider", "method", "dotPath"].includes(key)
    );
    if (extra.length > 0) {
      throw new Error(`ENDPOINT_BILLING[${index}]: match has ${extra}`);
    }
    if (
      !group ||
      group.provider !== provider ||
      group.source !== policy.billing
    ) {
      group = { provider, source: policy.billing, at: index, rows: [] };
      const groups = byProvider.get(provider) ?? [];
      groups.push(group);
      byProvider.set(provider, groups);
    }
    group.rows.push([method ?? null, dotPath ?? null]);
  });
  for (const [provider, groups] of byProvider) {
    writeJson(
      `endpoint-billing/${provider}.json`,
      groups.map(({ at, source, rows }) => ({ at, billing: source, rows }))
    );
  }
  return cost.ENDPOINT_BILLING.length;
}

function exportFrontier(cost) {
  writeJson("frontier/types.json", {
    codes: cost.FRONTIER_TYPE_CODES,
    types: cost.FRONTIER_TYPES,
  });
  for (const [type, snapshot] of Object.entries(cost.FRONTIER)) {
    writeJson(`frontier/${type}.json`, snapshot);
  }
  return Object.keys(cost.FRONTIER).length;
}

// ---------------------------------------------------------------------------
// Pricing modules as expression trees (lib/tree.mjs)
// ---------------------------------------------------------------------------

function isExported(node) {
  return (ts.getModifiers(node) ?? []).some(
    (modifier) => modifier.kind === K.ExportKeyword
  );
}

function importedNames(node, module) {
  const clause = node.importClause;
  const named = clause?.namedBindings;
  if (!clause || clause.name || !named || !ts.isNamedImports(named)) {
    throw unsupported(node, "only named imports are exported");
  }
  const from = path.posix.join(
    path.posix.dirname(module),
    node.moduleSpecifier.text.replace(/\.js$/, "")
  );
  if (!SCRIPT_MODULES.includes(from)) {
    throw unsupported(node, `import from a module outside the export: ${from}`);
  }
  return named.elements.map((element) => [
    element.name.text,
    [from, (element.propertyName ?? element.name).text],
  ]);
}

function isTable(initializer) {
  return (
    initializer !== undefined &&
    ts.isObjectLiteralExpression(initializer) &&
    initializer.properties.length >= TABLE_MIN_PROPERTIES &&
    initializer.properties.every(
      (property) =>
        ts.isSpreadAssignment(property) ||
        ts.isShorthandPropertyAssignment(property) ||
        (ts.isPropertyAssignment(property) &&
          !ts.isComputedPropertyName(property.name))
    )
  );
}

function tableProperty(property) {
  const node = objectProperty(property);
  return node[0] === "s" ? ["s", "", node[1]] : node;
}

/**
 * One top-level statement as an item the Rust side runs in order:
 *   ["fn", name, F]         a function declaration
 *   ["const", name, E]      a declaration with a plain name
 *   ["table", name, [["p", key, E] | ["s", "", E]]]   a large object literal
 *   ["do", "", S]           anything else, run for its effect
 */
function moduleItems(node) {
  if (ts.isFunctionDeclaration(node)) {
    return [["fn", node.name.text, functionNode(node)]];
  }
  if (!ts.isVariableStatement(node)) return [["do", "", statement(node)]];
  return node.declarationList.declarations.map((declaration) => {
    if (!ts.isIdentifier(declaration.name)) {
      return ["do", "", declarations({ declarations: [declaration] })];
    }
    const name = declaration.name.text;
    if (isTable(declaration.initializer)) {
      const properties = declaration.initializer.properties;
      return ["table", name, properties.map(tableProperty)];
    }
    return ["const", name, optional(declaration.initializer)];
  });
}

function exportedNames(node) {
  if (ts.isFunctionDeclaration(node)) return [node.name.text];
  return node.declarationList.declarations.map((declaration) => {
    if (!ts.isIdentifier(declaration.name)) {
      throw unsupported(declaration, "an export must have a plain name");
    }
    return declaration.name.text;
  });
}

function scriptModule(module) {
  const file = path.join(DIST, `${module}.js`);
  const source = ts.createSourceFile(
    `${module}.js`,
    fs.readFileSync(file, "utf8"),
    ts.ScriptTarget.ES2022,
    true,
    ts.ScriptKind.JS
  );
  const imports = {};
  const exports = [];
  const items = [];
  for (const node of source.statements) {
    if (ts.isImportDeclaration(node)) {
      Object.assign(imports, Object.fromEntries(importedNames(node, module)));
    } else if (ts.isExportDeclaration(node)) {
      const names = node.exportClause?.elements ?? [];
      if (node.moduleSpecifier || names.length > 0) throw unsupported(node);
    } else {
      if (isExported(node)) exports.push(...exportedNames(node));
      items.push(...moduleItems(node));
    }
  }
  return { imports, exports, items };
}

/** One item per line; see `layout`. */
function scriptText({ imports, exports, items }) {
  const lines = items.map((item) => JSON.stringify(item)).join(",\n");
  return (
    `{"imports":${JSON.stringify(imports)},\n` +
    `"exports":${JSON.stringify(exports)},\n` +
    `"items":[\n${lines}\n]}\n`
  );
}

function exportScripts() {
  const trees = [];
  for (const module of SCRIPT_MODULES) {
    const script = scriptModule(module);
    trees.push(script.items);
    writeText(
      `script/${module.replace("pricing/", "")}.json`,
      scriptText(script)
    );
  }
  return writeUnicodeProperties(trees);
}

// ---------------------------------------------------------------------------

async function main() {
  const cost = await load("index");
  const pricing = exportPricing(cost);
  await exportConstants();
  const unicodeProperties = exportScripts();
  writeJson("slugs.json", cost.MODEL_SLUGS);
  writeJson("display.json", cost.MODEL_DISPLAY);
  const billingRows = exportEndpointBilling(cost);
  writeJson("endpoint-cost-policy.json", cost.ENDPOINT_COST_POLICIES);
  writeJson("endpoint-pricing-keys.json", cost.ENDPOINT_PRICING_KEYS);
  writeJson("paid-endpoints.json", cost.PAID_ENDPOINTS);
  const frontierTypes = exportFrontier(cost);
  const count = (table) =>
    Object.values(table).reduce((n, rows) => n + Object.keys(rows).length, 0);
  writeJson("manifest.json", {
    pricingAsOf: cost.PRICING_AS_OF,
    providers: Object.keys(cost.PRICING),
    pricingKeys: pricing,
    slugs: count(cost.MODEL_SLUGS),
    displayNames: count(cost.MODEL_DISPLAY),
    endpointBillingRows: billingRows,
    endpointCostPolicies: cost.ENDPOINT_COST_POLICIES.length,
    endpointPricingKeys: Object.keys(cost.ENDPOINT_PRICING_KEYS).length,
    paidEndpoints: cost.PAID_ENDPOINTS.length,
    frontierTypes,
    scriptModules: SCRIPT_MODULES,
    unicodeProperties,
    files: Object.fromEntries(
      [...written].sort(([a], [b]) => (a < b ? -1 : 1))
    ),
  });
  removeStale();
  const bytes = [...written.values()].reduce((sum, size) => sum + size, 0);
  console.error(`${written.size} files, ${bytes} bytes under rust/spec/cost`);
}

await main();
