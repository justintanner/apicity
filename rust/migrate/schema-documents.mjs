// Write the JSON Schema document the TypeScript CLI makes of every schema in
// rust/spec/schemas, for the Rust crate apicity-check to be compared with.
//
//   node rust/migrate/schema-documents.mjs
//
// rust/spec/schema-documents.jsonl.gz, one line a schema:
//
//   {provider, endpoint | carried | named, as, document}
//
// where `endpoint` and `carried` hold "METHOD dotPath", `as` the name that
// function carries the schema by, and `named` the name the package exports
// the schema by.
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
import { gzipSync } from "node:zlib";

const REPO = path.resolve(import.meta.dirname, "../..");
const SPEC = process.env.APICITY_SPEC_OUT ?? path.join(REPO, "rust/spec");
const { zodToJsonSchema } = await import(
  path.join(REPO, "packages/cli/dist/src/schema.js")
);

function read(provider, folder) {
  const file = path.join(SPEC, folder, `${provider}.json`);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
}

/** Every function of the client by its key, those beside the catalog too. */
function functionsOf(provider, instance, catalog) {
  const { functions = [] } = read(provider, "providers");
  const listed = catalog
    .filter((entry) => entry.provider === provider)
    .map((entry) => [entry, functionOf(instance, entry, catalog).fn]);
  const beside = functions.map((entry) => [
    entry,
    nodeAt(instance, entry.accessPath),
  ]);
  return new Map(
    [...listed, ...beside].map(([{ method, dotPath }, fn]) => [
      `${method} ${dotPath}`,
      fn,
    ])
  );
}

async function documentsOf(provider, spec, catalog) {
  const tables = read(provider, "schemas");
  if (tables.nodes === undefined) return [];
  const factory = await loadFactory(spec);
  const instance = factory(probeOptions(provider, spec));
  const functions = functionsOf(provider, instance, catalog);
  const exported = {
    ...(await loadModule(spec, "index")),
    ...(await loadModule(spec, "zod")),
  };
  const line = (kind, name, schema, as) => ({
    provider,
    [kind]: name,
    as,
    document: zodToJsonSchema(schema),
  });
  return [
    ...Object.keys(tables.endpoints).map((key) =>
      line("endpoint", key, functions.get(key).schema)
    ),
    ...Object.entries(tables.carried).flatMap(([key, schemas]) =>
      Object.keys(schemas).map((as) =>
        line("carried", key, functions.get(key)[as], as)
      )
    ),
    ...Object.keys(tables.named).map((name) =>
      line("named", name, exported[name])
    ),
  ];
}

const catalog = await loadCatalog();
const lines = [];
for (const [provider, spec] of Object.entries(PROVIDERS)) {
  lines.push(...(await documentsOf(provider, spec, catalog)));
}
const text = `${lines.map((line) => JSON.stringify(line)).join("\n")}\n`;
const file = path.join(SPEC, "schema-documents.jsonl.gz");
fs.writeFileSync(file, gzipSync(text, { level: 9 }));
console.error(
  `${lines.length} documents, ${text.length} bytes, ` +
    `${fs.statSync(file).size} packed`
);
process.exit(0);
