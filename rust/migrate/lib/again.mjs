// Make the calls of `raw/<provider>.json` again, with another `fetch`.
import { loadCatalog, loadFactory, nodeAt, PROVIDERS } from "./providers.mjs";

import fs from "node:fs";
import path from "node:path";

import { sameJson } from "./answers.mjs";
import { resetDeterminism } from "./capture.mjs";
import { valueFrom } from "./requests.mjs";

const REPO = path.resolve(import.meta.dirname, "../../..");
const RAW = path.join(REPO, "rust/spec/raw");
const { bindArguments } = await import(
  path.join(REPO, "packages/cli/dist/src/invoke.js")
);

export const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

/** The canned answers the probes name. */
export const loadResponders = () =>
  readJson(path.join(RAW, "_responders.json"));

const keyOf = ({ method, dotPath }) => `${method} ${dotPath}`;

/**
 * Whether the call asks for one thing: with one request, or with the same
 * one again, sent to another path, when nothing came of the first. Then what
 * it ends with is about the last answer alone.
 */
export function asksOnce({ requests = [] }) {
  const [first, ...others] = requests;
  const isSame = ({ method, body }) =>
    method === "POST" && sameJson(body, first.body);
  return first !== undefined && others.every(isSame);
}

/** Whether `count` requests of the endpoint ask for one thing. */
function countsAsOne({ probes }, count) {
  const same = probes.filter(({ requests }) => requests?.length === count);
  return count === 1 || (same.length > 0 && same.every(asksOnce));
}

/**
 * What `fields.mjs` recorded of a provider: a function that gives an
 * endpoint's answers, each with what the call ended with and which `way` of
 * asking it is of. `isLike` marks those of a function that reads as another.
 */
export function loadReadings(name) {
  const file = path.join(RAW, "fields", `${name}.json`);
  const said = fs.existsSync(file) ? readJson(file) : [];
  const readings = new Map(said.map((one) => [keyOf(one), one.ways]));
  return (endpoint) =>
    Object.entries(readings.get(keyOf(endpoint)) ?? {}).flatMap(
      ([way, { probe: name, like, ends }]) => {
        const probe = endpoint.probes.find((one) => one.name === name);
        const told = like === undefined ? ends : readings.get(like)[way].ends;
        const isLike = like !== undefined;
        return told
          .filter(({ requests }) => countsAsOne(endpoint, requests))
          .map((end) => ({ ...end, input: probe.input, way, isLike }));
      }
    );
}

/** The catalog row of an endpoint; a function without one borrows its own. */
function entryOf(entries, endpoint, provider) {
  const row = entries.get(`${endpoint.method} ${endpoint.dotPath}`);
  return row ?? { ...endpoint, provider };
}

/** A provider's factory, and its endpoints that were probed. */
export async function loadProbed(name, catalog) {
  const raw = readJson(path.join(RAW, `${name}.json`));
  const entries = new Map(
    catalog
      .filter((entry) => entry.provider === name)
      .map((entry) => [`${entry.method} ${entry.dotPath}`, entry])
  );
  const endpoints = [...raw.endpoints, ...(raw.functions ?? [])]
    .filter((endpoint) => endpoint.probes && endpoint.accessPath)
    .map((endpoint) => ({
      ...endpoint,
      entry: entryOf(entries, endpoint, name),
    }));
  const factory = await loadFactory(PROVIDERS[name]);
  return { name, factory, options: raw.probeOptions, endpoints };
}

/** `args` with the caller's signal where the function takes it. */
function withSignal(args, shape, signal, isPadded) {
  if (signal === undefined) return args;
  const declared = (shape?.arguments ?? []).map(({ index }) => index);
  const usual =
    (shape?.positional ?? []).length + (shape?.body === "none" ? 0 : 1);
  const at = declared.length > 0 ? 1 + Math.max(...declared) : usual;
  const out = [...args];
  while (isPadded && out.length < at) out.push(undefined);
  return [...out, signal];
}

/**
 * The call of one probe, ready to be made with a given `fetch`, and options
 * of the client in place of its `own`. With a `signal` of the caller's:
 * `isPadded` puts it where the function declares it, however few arguments
 * come before it.
 */
export function callerOf(provider, endpoint, probe, own) {
  const { factory, options } = provider;
  return function callWith(isPadded) {
    return (fetch, signal) => {
      resetDeterminism();
      const client = factory({ ...options, ...probe.options, ...own, fetch });
      const args = bindArguments({
        entry: endpoint.entry,
        shape: endpoint.callShape,
        positional: probe.input.positional,
        body: valueFrom(probe.input.body),
      });
      const fn = nodeAt(client, endpoint.accessPath);
      return fn(...withSignal(args, endpoint.callShape, signal, isPadded));
    };
  };
}

/**
 * Do `work(probed)` for each provider in `wanted`, or for all of them, and
 * write what it says to `raw/<folder>/<provider>.json`.
 */
export async function forEachProvider(folder, wanted, work) {
  const out = path.join(RAW, folder);
  fs.mkdirSync(out, { recursive: true });
  const catalog = await loadCatalog();
  for (const name of Object.keys(PROVIDERS)) {
    if (wanted.length > 0 && !wanted.includes(name)) continue;
    const start = performance.now();
    const said = await work(await loadProbed(name, catalog));
    fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify(said));
    const ms = Math.round(performance.now() - start);
    console.log(
      `${name}: ${(said.endpoints ?? said).length} endpoints, ${ms} ms`
    );
  }
}
