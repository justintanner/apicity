// Judge generated requests with the packages' own schemas and write down what
// zod said, for the Rust validator to be held against.
//
//   node rust/migrate/schema-vectors.mjs [--each n] [--seed n] [--out dir]
//                                        [provider…]
//
// `lib/requests.mjs` makes the requests. The same arguments give the same
// files.
//
// One line per request: [schema, input, verdict], the schema being an
// endpoint ("POST v1.x") or a KIE guard ("guard <model>"), `input` left out as
// {"$undefined": true} when there is none, and the verdict {data} | {issues} |
// {thrown}.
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
import zlib from "node:zlib";

import {
  Dice,
  inputsFor,
  judge,
  Maker,
  Reach,
  realBodies,
  seedOf,
  textsOf,
} from "./lib/requests.mjs";

const REPO = path.resolve(import.meta.dirname, "../..");
const SPEC = path.join(REPO, "rust/spec");

async function schemasOf(provider, spec, catalog, tables) {
  const instance = (await loadFactory(spec))(probeOptions(provider, spec));
  const file = path.join(SPEC, `providers/${provider}.json`);
  const { functions = [] } = JSON.parse(fs.readFileSync(file, "utf8"));
  const guards =
    provider === "kie"
      ? (await loadModule(spec, "kie")).CREATE_TASK_GUARDS
      : {};
  const rows = new Map(
    catalog
      .filter((row) => row.provider === provider)
      .map((row) => [`${row.method} ${row.dotPath}`, row])
  );
  const listed = new Map(
    functions.map((row) => [`${row.method} ${row.dotPath}`, row])
  );
  const schemaOf = (key) =>
    rows.has(key)
      ? functionOf(instance, rows.get(key), catalog).fn.schema
      : nodeAt(instance, listed.get(key).accessPath).schema;
  return [
    ...Object.entries(tables.endpoints).map(([key, root]) => [
      key,
      root,
      schemaOf(key),
    ]),
    ...Object.entries(tables.guards).map(([model, root]) => [
      `guard ${model}`,
      root,
      guards[model],
    ]),
  ];
}

function argumentsOf(argv) {
  const options = { each: 12, seed: 1, out: path.join(SPEC, "schema-vectors") };
  const providers = [];
  for (let at = 0; at < argv.length; at += 1) {
    if (!argv[at].startsWith("--")) {
      providers.push(argv[at]);
      continue;
    }
    const name = argv[at].slice(2);
    at += 1;
    options[name] = name === "out" ? argv[at] : Number(argv[at]);
  }
  return { ...options, providers };
}

async function main() {
  const { each, seed, out, providers } = argumentsOf(process.argv.slice(2));
  const catalog = await loadCatalog();
  fs.mkdirSync(out, { recursive: true });
  const totals = { data: 0, issues: 0, thrown: 0 };
  for (const [provider, spec] of Object.entries(PROVIDERS)) {
    if (providers.length > 0 && !providers.includes(provider)) continue;
    const file = path.join(SPEC, `schemas/${provider}.json`);
    if (!fs.existsSync(file)) continue;
    const tables = JSON.parse(fs.readFileSync(file, "utf8"));
    const real = realBodies(provider);
    const texts = textsOf(real);
    const lines = [];
    const all = await schemasOf(provider, spec, catalog, tables);
    for (const [key, root, schema] of all) {
      const dice = new Dice(seedOf(`${seed} ${provider} ${key}`));
      const maker = new Maker(tables, new Reach(tables, root), texts, dice);
      const guarded = [
        ...(real.get("POST api.v1.jobs.createTask") ?? []),
      ].filter((text) => `guard ${JSON.parse(text)?.model}` === key);
      const bodies = real.get(key) ?? guarded;
      for (const input of inputsFor(bodies, maker, root, each)) {
        const verdict = judge(schema, input);
        // When a file was made: a file taken for an object tells that.
        if (JSON.stringify(verdict).includes('"lastModified"')) continue;
        totals[Object.keys(verdict)[0] ?? "data"] += 1;
        lines.push(JSON.stringify([key, input, verdict]));
      }
    }
    fs.writeFileSync(
      path.join(out, `${provider}.jsonl.gz`),
      zlib.gzipSync(`${lines.join("\n")}\n`, { level: 9 })
    );
  }
  console.error(JSON.stringify(totals));
  process.exit(0);
}

await main();
