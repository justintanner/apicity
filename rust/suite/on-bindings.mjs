/**
 * A Vite plugin that gives the TypeScript test suite the generated JavaScript
 * bindings where it asks for a package: `@apicity/<name>`, or the source file
 * of a provider's client, its sessions, its schemas or its errors, or of a
 * module of `@apicity/cost` or `@apicity/har`.
 *
 * What the bindings do not export still comes from the package, so that a
 * test which needs it for something else can run. `APICITY_SUITE_STRICT=1`
 * leaves it out. The schemas of the bindings are no zod objects, which the
 * TypeScript CLI cannot read: its converter lets them write themselves.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const REPO = path.resolve(import.meta.dirname, "../..");
const BINDINGS = path.join(REPO, "rust/bindings/js");
const PACKAGES = path.join(REPO, "packages/provider");
const IS_STRICT = process.env.APICITY_SUITE_STRICT === "1";
const VIRTUAL = "\0apicity-bindings:";
const CONVERTER = path.join(REPO, "packages/cli/src/schema.ts");
const OUR_CONVERTER = `${VIRTUAL}converter`;

/** The modules of a package, and the one of the bindings that stands in. */
const MODULES = {
  "anthropic-stream": "index",
  index: "index",
  middleware: "index",
  oauth: "index",
  realtime: "realtime",
  sse: "index",
  types: "index",
  uploadToAnyHost: "index",
  webhook: "index",
  zod: "zod",
};

/** Those of `@apicity/cost`, whose index stands in for all of them. */
const COST_MODULES = [
  "actual",
  "compare",
  "compute",
  "cost",
  "cost-tier",
  "endpoint-billing",
  "endpoint-cost-policy",
  "endpoint-pricing-keys",
  "estimate-endpoint",
  "fal-dynamic",
  "frontier/index",
  "frontier/price",
  "frontier/score",
  "index",
  "machgen-quote",
  "paid-endpoints",
  "paygate",
  "paygate-grant",
  "pricing/index",
  "slugs",
  "with-paid-gate",
];
/** Those of `@apicity/har`, likewise. */
const HAR_MODULES = [
  "capture",
  "exchange",
  "exchange-succeeded",
  "har-scrub",
  "har-secrets",
  "index",
  "match-har-to-endpoint",
  "persist",
  "polly",
  "provider-exchange",
  "scrub",
  "types",
];
/** The module with the rate table of one provider. */
const RATES = /^pricing\/(?!index$|types$|helpers$)([a-z0-9]+)$/;

/** That module; the one of the client is called after the provider. */
function standIn({ provider, module }) {
  if (provider === "cost") {
    const isOne = COST_MODULES.includes(module) || RATES.test(module);
    return isOne ? "index" : undefined;
  }
  if (provider === "har") {
    return HAR_MODULES.includes(module) ? "index" : undefined;
  }
  return module === provider ? "index" : MODULES[module];
}

function bindingDir(provider, packed) {
  if (!packed) return path.join(BINDINGS, provider);
  return path.dirname(packed.get("@apicity/" + provider));
}

function bindingsOf(wanted, packed) {
  return path.join(
    bindingDir(wanted.provider, packed),
    `${standIn(wanted)}.js`
  );
}

/** Where else the bindings have what a module of a package exports. */
function besides({ provider }, packed) {
  const file = provider === "har" ? "input.js" : "zod.js";
  return path.join(bindingDir(provider, packed), file);
}

/** The file of a module, which is written in one of two languages. */
function moduleFile(directory, module, extension) {
  const file = path.join(directory, `${module}.${extension}`);
  return fs.existsSync(file) ? file : path.join(directory, `${module}.mjs`);
}

/** `{provider, module}` of the package module an import names, if any. */
function fromPackageName(source) {
  const match = /^@apicity\/([a-z0-9-]+)(?:\/(\w+))?$/.exec(source);
  if (match === null) return undefined;
  const [, provider, module = "index"] = match;
  return { provider, module };
}

/** The same for a relative import of a package's source. */
function fromSourcePath(source, importer) {
  if (!source.startsWith(".") || importer === undefined) return undefined;
  const target = path.resolve(path.dirname(importer), source);
  const [provider, src, ...rest] = path.relative(PACKAGES, target).split("/");
  if (src !== "src") return undefined;
  const module = (rest.join("/") || "index").replace(/\.(js|mjs|ts)$/, "");
  return { provider, module };
}

/** What a module exports, if there is one. */
async function namesOf(file) {
  if (!fs.existsSync(file)) return [];
  return Object.keys(await import(pathToFileURL(file).href));
}

function reexport(names, file) {
  if (names.length === 0) return "";
  return `export { ${names.join(", ")} } from ${JSON.stringify(file)};\n`;
}

/** The rate table a module exports: the bindings have all of them in one. */
function ratesText(name, packed) {
  const index = JSON.stringify(
    path.join(bindingDir("cost", packed), "index.js")
  );
  return `import { PRICING } from ${index};\nexport const { ${name} } = PRICING;\n`;
}

/**
 * The package's module, with every export the bindings have from them: from
 * the module that stands in for it, or from one beside it.
 */
async function moduleText(wanted, packed, observe) {
  const { provider, module } = wanted;
  const directory = path.join(PACKAGES, provider);
  const built = moduleFile(path.join(directory, "dist/src"), module, "js");
  const source = moduleFile(path.join(directory, "src"), module, "ts");
  const [, table] = (provider === "cost" && RATES.exec(module)) || [];
  let lacking = (await namesOf(built)).filter((name) => name !== table);
  const lines = table === undefined ? [] : [ratesText(table, packed)];
  for (const file of new Set([
    bindingsOf(wanted, packed),
    besides(wanted, packed),
  ])) {
    const own = await namesOf(file);
    const shared = lacking.filter((name) => own.includes(name));
    lines.push(reexport(shared, file));
    lacking = lacking.filter((name) => !own.includes(name));
  }
  if (!IS_STRICT) lines.push(reexport(lacking, source));
  if (observe) lines.push(observe(`${provider}/${module}`, lacking));
  return lines.join("");
}

/**
 * The TypeScript CLI's converter from zod to JSON Schema, for schemas that
 * are no zod objects: those of the bindings write themselves.
 */
const CONVERTER_TEXT = `
  import * as cli from ${JSON.stringify(CONVERTER)};
  export * from ${JSON.stringify(CONVERTER)};
  const isOurs = (schema) => schema?.constructor?.name === "Schema";
  export const zodToJsonSchema = (schema) =>
    isOurs(schema) ? schema.toJSONSchema() : cli.zodToJsonSchema(schema);
`;

/** Whether an import names the converter. */
function isConverter(source, importer) {
  if (!source.startsWith(".") || importer === OUR_CONVERTER) return false;
  const target = path.resolve(path.dirname(importer ?? ""), source);
  return target.replace(/\.(js|ts)$/, "") === CONVERTER.slice(0, -3);
}

/** Whether the importer is a package itself, or its stand-in. */
function isPackage(importer) {
  const file = importer?.split("?")[0] ?? "";
  return [PACKAGES, BINDINGS, VIRTUAL].some((start) => file.startsWith(start));
}

/** Whether the bindings stand in for a module that is asked for. */
function isOurs(wanted, importer, packed) {
  if (wanted === undefined || standIn(wanted) === undefined) return false;
  return !isPackage(importer) && fs.existsSync(bindingsOf(wanted, packed));
}

export function onBindings(packed, observe) {
  return {
    name: "apicity-on-bindings",
    enforce: "pre",
    resolveId(source, importer) {
      // Public imports see exactly what Node resolved in the scratch
      // consumer. Only relative imports of internals need the adapters.
      if (packed && source.startsWith("@apicity/")) {
        if (!packed.has(source)) throw new Error("No packed entry " + source);
        return packed.get(source);
      }
      if (isConverter(source, importer)) return OUR_CONVERTER;
      const named = fromPackageName(source);
      const wanted = named ?? fromSourcePath(source, importer);
      if (isOurs(wanted, importer, packed)) {
        return `${VIRTUAL}${wanted.provider}/${wanted.module}`;
      }
      if (named === undefined) return undefined;
      return path.join(PACKAGES, named.provider, "src", `${named.module}.ts`);
    },
    load(id) {
      if (id === OUR_CONVERTER) return CONVERTER_TEXT;
      if (!id.startsWith(VIRTUAL)) return undefined;
      const [provider, ...module] = id.slice(VIRTUAL.length).split("/");
      return moduleText(
        { provider, module: module.join("/") },
        packed,
        observe
      );
    },
  };
}
