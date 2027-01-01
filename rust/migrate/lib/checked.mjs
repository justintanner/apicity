// What a package holds a request against before it sends anything: the
// endpoint's own schema, and for KIE's `createTask` the one of the request's
// model. The tables of `export-schemas.mjs` say how to make requests for it.
import fs from "node:fs";
import path from "node:path";

import { describeValue } from "./capture.mjs";
import { loadModule } from "./providers.mjs";
import {
  Dice,
  inputsFor,
  judge,
  Maker,
  Reach,
  realBodies,
  revive,
  seedOf,
  textsOf,
} from "./requests.mjs";

const SCHEMAS = path.resolve(import.meta.dirname, "../../spec/schemas");

const BY_MODEL = "kie POST api.v1.jobs.createTask";

/** How many requests a schema is given at most. */
const TRIES = 60;
/** How many of each kind, accepted and rejected, are kept. */
const KEPT = 8;
const KEPT_BY_MODEL = 2;

const isEmptyObject = (value) =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.keys(value).length === 0;

/**
 * Whether a request says anything: a missing one and an empty one have
 * probes of their own, and the CLI takes a file for an empty one.
 */
const hasFields = (input) => !isEmptyObject(input) && !input.$blob;

/** The first requests that pass their schema, and the first that do not. */
function sortedRequests(schemaFor, inputs, kept) {
  const sorted = { accepted: [], rejected: [] };
  for (const made of inputs) {
    const input = defined(made) ?? null;
    if (input === null || !hasFields(input)) continue;
    const schema = schemaFor(input);
    const verdict = schema ? judge(schema, input) : { thrown: "no schema" };
    if (verdict.thrown !== undefined) continue;
    const kind = verdict.issues ? sorted.rejected : sorted.accepted;
    if (kind.length < kept) kind.push(input);
  }
  return sorted;
}

async function readTables(name, spec) {
  const file = path.join(SCHEMAS, `${name}.json`);
  if (!fs.existsSync(file)) return undefined;
  const guards =
    name === "kie" ? (await loadModule(spec, "kie")).CREATE_TASK_GUARDS : {};
  const real = realBodies(name);
  return {
    tables: JSON.parse(fs.readFileSync(file, "utf8")),
    guards,
    real,
    texts: textsOf(real),
  };
}

/**
 * For the endpoints of a provider, by `METHOD dotPath` and function:
 * `{byModel, schemaFor(body), requests}`, or `undefined` for one without a
 * schema.
 */
export async function schemaChecks(name, spec) {
  const known = await readTables(name, spec);
  if (known === undefined) return () => undefined;
  const { tables, guards, real, texts } = known;
  const requestsFor = (key, root, schemaFor, bodies, kept) => {
    const dice = new Dice(seedOf(`${name} ${key}`));
    const maker = new Maker(tables, new Reach(tables, root), texts, dice);
    const inputs = inputsFor(bodies, maker, root, TRIES);
    return sortedRequests(schemaFor, inputs, kept);
  };
  const guardOf = (body) =>
    Object.hasOwn(guards, String(body?.model)) ? guards[body.model] : undefined;
  const byModel = (bodies) => ({
    byModel: true,
    schemaFor: guardOf,
    requests: Object.keys(guards).map((model) =>
      requestsFor(
        `guard ${model}`,
        tables.guards[model],
        guardOf,
        [...bodies].filter((text) => JSON.parse(text)?.model === model),
        KEPT_BY_MODEL
      )
    ),
  });
  return (key, fn) => {
    const bodies = real.get(key) ?? [];
    if (`${name} ${key}` === BY_MODEL) return byModel(bodies);
    const root = tables.endpoints[key];
    if (root === undefined || fn?.schema === undefined) return undefined;
    const schemaFor = () => fn.schema;
    return {
      byModel: false,
      schemaFor,
      requests: [requestsFor(key, root, schemaFor, bodies, KEPT)],
    };
  };
}

/** A described value without what was `undefined`, which JSON cannot say. */
function defined(value) {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(defined);
  if (value.$undefined === true) return undefined;
  const fields = Object.entries(value).map(([key, item]) => [
    key,
    defined(item),
  ]);
  return Object.fromEntries(fields.filter(([, item]) => item !== undefined));
}

/** A described request as the function was given it. */
function asCalled(described, isGated) {
  const body = revive(defined(described));
  const isMissing = body === undefined || isEmptyObject(body);
  return isMissing ? (isGated ? {} : undefined) : body;
}

async function verdictOf(schema, body) {
  const result = schema.safeParse(body);
  if (!result.success) return { issues: result.error.issues };
  return { data: await describeValue(result.data) };
}

/**
 * What the schema says about every request the probes were made with, by the
 * JSON text of the request as the function got it. `{}` is always there: some
 * packages take it for a missing request.
 */
export async function verdictsOf(check, probes, isGated) {
  const verdicts = {};
  const bodies = probes
    .filter((probe) => probe.input !== undefined)
    .map((probe) => asCalled(probe.input.body, isGated));
  for (const body of [{}, ...bodies]) {
    const key = JSON.stringify(await describeValue(body));
    const schema = check.schemaFor(body);
    if (verdicts[key] !== undefined || schema === undefined) continue;
    verdicts[key] = await verdictOf(schema, body);
  }
  return verdicts;
}
