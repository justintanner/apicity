// What the bindings need to look like the provider packages, beyond the calls
// themselves. Writes rust/spec/surface/<provider>.json:
//
//   headers     how the package spells the headers it hands to `fetch`, by
//               their lowercase names; those it writes in lowercase are left
//               out
//   carrier     what it hands them over in: "object" or "Headers"
//   bare        what `init.headers` is without any: "none" or "empty"
//   errors      its error classes: the constructor's parameters after the
//               message, each {name, field, fallback?}, where `field` is a
//               path into the parameter for one that holds several
//   constants   the plain values it exports, by name
//   lazy        the functions that give a stream at once, and send nothing
//               until somebody reads it: ["METHOD dotPath"…]
//   callbacks   the options that are functions the package calls
//   members     the plain values its client carries, by dot path, but for
//               the examples, which the endpoints have
//   exports     which of its modules exports which constants and schemas:
//               {index: [name…], zod: [name…]}
//   forms       the functions that hand `fetch` a form as `URLSearchParams`:
//               ["METHOD dotPath"…]
//   signals     the functions that take their caller's signal inside an
//               object behind the request, `inOptions`, and those that end
//               with the reason their caller gives, `withReason`:
//               {inOptions: ["METHOD dotPath"…], withReason: […]}
//   beside      the functions it exports that the runtime of the bindings
//               has, each with its own name in the package
//   others      what makes a client of its own, and the options it needs
//               (lib/providers.mjs)
//   parts       what makes a part of the client: for each factory the place
//               of that part, or a place for each of its members
//
//   node rust/migrate/surface.mjs [provider…]
//
// It needs what `extract.mjs` and `silence.mjs` wrote.
import { callerOf, forEachProvider, readJson } from "./lib/again.mjs";
import { makeResponse } from "./lib/capture.mjs";
import { IN_THE_RUNTIME } from "./lib/helpers.mjs";
import { REASON } from "./lib/silence.mjs";
import {
  loadModule,
  nodeAt,
  OTHER_FACTORIES,
  PROVIDERS,
} from "./lib/providers.mjs";

import fs from "node:fs";
import path from "node:path";

const REPO = path.resolve(import.meta.dirname, "../..");
const RAW = path.join(REPO, "rust/spec/raw");
const SPEC = process.env.APICITY_SPEC_OUT ?? path.join(REPO, "rust/spec");
const OUT = path.join(SPEC, "surface");
/** How long a call may take that waits before its next request. */
const PATIENCE_MS = 20;
/** The most requests one call may make. */
const MOST_REQUESTS = 3;

// ---------------------------------------------------------------------------
// Headers
// ---------------------------------------------------------------------------

/** Notes how one provider's requests carry their headers. */
class Headings {
  constructor(provider) {
    this.provider = provider;
    this.names = new Map();
    this.carriers = new Set();
    this.bare = new Set();
  }

  note(headers) {
    if (headers === undefined) {
      this.bare.add("none");
      return;
    }
    const isHeaders = headers instanceof Headers;
    const names = isHeaders ? [...headers.keys()] : Object.keys(headers);
    if (names.length === 0) this.bare.add("empty");
    else this.carriers.add(isHeaders ? "Headers" : "object");
    for (const name of names) this.spell(name);
  }

  spell(name) {
    const lower = name.toLowerCase();
    const known = this.names.get(lower);
    if (known !== undefined && known !== name) {
      throw new Error(`${this.provider}: ${known} and ${name}`);
    }
    this.names.set(lower, name);
  }

  /** The one kind that was seen, or `usual` when none was. */
  only(kinds, usual) {
    if (kinds.size > 1) {
      throw new Error(`${this.provider}: ${[...kinds].join(" and ")}`);
    }
    return [...kinds][0] ?? usual;
  }

  toJSON() {
    const odd = [...this.names].filter(([lower, name]) => lower !== name);
    return {
      headers: Object.fromEntries(odd.sort(([a], [b]) => (a < b ? -1 : 1))),
      carrier: this.only(this.carriers, "object"),
      bare: this.only(this.bare, "empty"),
    };
  }
}

const ANSWERS = [
  {
    status: 200,
    headers: { "content-type": "application/json" },
    text: "{}",
  },
  {
    status: 400,
    headers: { "content-type": "application/json" },
    text: "{}",
  },
];

/** Make one call, and let `note` see what every request it sends has. */
async function watch(call, note) {
  let count = 0;
  const fetch = async (_url, init = {}) => {
    count += 1;
    if (count > MOST_REQUESTS) throw new Error("enough");
    note(init);
    return makeResponse(ANSWERS[Math.min(count, ANSWERS.length) - 1]);
  };
  const done = async () => {
    const result = await call(fetch);
    await result?.[Symbol.asyncIterator]?.().next();
  };
  const patience = new Promise((resolve) => setTimeout(resolve, PATIENCE_MS));
  // What the call ends with is of no interest here.
  await Promise.race([done().catch(() => {}), patience]);
}

/** One probe of a call for each set of headers its requests carried. */
function* tellingProbes(endpoint) {
  const seen = new Set();
  for (const probe of endpoint.probes) {
    const requests = probe.requests ?? [];
    const names = requests.map(({ headers }) => headers.map(([name]) => name));
    const key = JSON.stringify(names);
    if (requests.length === 0 || seen.has(key)) continue;
    seen.add(key);
    yield probe;
  }
}

async function requestFactsOf(provider) {
  const headings = new Headings(provider.name);
  const forms = new Set();
  for (const endpoint of provider.endpoints) {
    const note = ({ headers, body }) => {
      headings.note(headers);
      if (!(body instanceof URLSearchParams)) return;
      forms.add(`${endpoint.method} ${endpoint.dotPath}`);
    };
    for (const probe of tellingProbes(endpoint)) {
      await watch(callerOf(provider, endpoint, probe)(), note);
    }
  }
  return { ...headings.toJSON(), forms: [...forms] };
}

// ---------------------------------------------------------------------------
// Signals
// ---------------------------------------------------------------------------

/** Whether each request that is ended for a reason ends the call with it. */
function passesReason({ dotPath, steps, stream }) {
  const seen = [...steps, stream].filter((one) => one?.told !== undefined);
  const passes = seen.map(({ told }) => JSON.stringify(told).includes(REASON));
  if (new Set(passes).size > 1) {
    throw new Error(`${dotPath}: what becomes of its caller's reason?`);
  }
  return passes[0] === true;
}

function signalsOf(name) {
  const said = readJson(path.join(RAW, "silence", `${name}.json`));
  const keysOf = (endpoints) =>
    endpoints.map(({ method, dotPath }) => `${method} ${dotPath}`);
  return {
    inOptions: keysOf(said.filter(({ signal }) => signal === "option")),
    withReason: keysOf(said.filter(passesReason)),
  };
}

// ---------------------------------------------------------------------------
// Error classes
// ---------------------------------------------------------------------------

const isErrorClass = (value) =>
  typeof value === "function" && value.prototype instanceof Error;

const CONSTRUCTOR = /constructor\(([^)]*)\) \{([\s\S]*?)\n\s*\}\n/;
const FIELD = /this\.(\w+) = (\w+)(?:\?\.(\w+))?( \?\? null)?;/g;

/** The constructor's parameters after the message, and what each becomes. */
function parametersOf(Class, where) {
  const source = String(Class).replace(/\/\*\*[\s\S]*?\*\//g, "");
  const [, declared, body] = CONSTRUCTOR.exec(source) ?? [];
  if (declared === undefined) throw new Error(`${where}: no constructor`);
  const names = declared.split(",").map((name) => name.trim());
  const fields = [...body.matchAll(FIELD)].map(
    ([, name, parameter, field, fallback]) => ({
      name,
      at: names.indexOf(parameter) - 1,
      ...(field === undefined ? {} : { field }),
      ...(fallback === undefined ? {} : { fallback: null }),
    })
  );
  const lost = names
    .slice(1)
    .filter((_, at) => !fields.some((field) => field.at === at));
  if (names[0] !== "message" || lost.length > 0) {
    throw new Error(`${where}: what becomes of ${lost.join(", ") || names[0]}`);
  }
  return fields;
}

// ---------------------------------------------------------------------------
// Functions
// ---------------------------------------------------------------------------

/**
 * The options that are functions: `key` gives the key of a call, as the
 * option beside it would, and `signer` a request's headers.
 */
const CALLBACKS = {
  openf1: { key: ["tokenProvider", "accessToken"] },
  polymarket: { signer: "clobL2HeaderSigner" },
};

/** Whether the function gives a stream before anything is asked. */
function isLazy(fn) {
  try {
    const value = fn();
    value?.catch?.(() => {});
    return typeof value?.[Symbol.asyncIterator] === "function";
  } catch {
    return false;
  }
}

function lazyOf(client, endpoints) {
  return endpoints
    .filter(({ method }) => method !== "WS")
    .filter(({ accessPath }) => isLazy(nodeAt(client, accessPath)))
    .map(({ method, dotPath }) => `${method} ${dotPath}`);
}

// ---------------------------------------------------------------------------
// Plain values
// ---------------------------------------------------------------------------

const isSchema = (value) => value?._zod?.traits?.has("$ZodType") === true;

function isPlain(value) {
  if (value === null || typeof value !== "object") {
    return ["string", "number", "boolean"].includes(typeof value);
  }
  const base = Object.getPrototypeOf(value);
  const isData = Array.isArray(value) || base === Object.prototype;
  return isData && Object.values(value).every(isPlain);
}

const isEmpty = (value) =>
  typeof value === "object" && Object.keys(value).length === 0;

/** The plain values among the members of the client. */
function plainMembers(client) {
  const found = {};
  const seen = new Set();
  const walk = (node, at) => {
    if (seen.has(node)) return;
    seen.add(node);
    for (const [key, value] of Object.entries(node)) {
      if (key === "example") continue;
      const where = [...at, key];
      if (isPlain(value) && !isEmpty(value)) found[where.join(".")] = value;
      else if (value !== null && !isSchema(value) && isTree(value)) {
        walk(value, where);
      }
    }
  };
  walk(client, []);
  return found;
}

const isTree = (value) => ["object", "function"].includes(typeof value);

async function exportsOf(spec) {
  const said = { errors: {}, constants: {}, exports: {} };
  for (const module of ["index", "zod"]) {
    const names = [];
    for (const [name, value] of Object.entries(
      await loadModule(spec, module)
    )) {
      if (isErrorClass(value) && name !== "PayGateError") {
        said.errors[name] = parametersOf(value, `${spec.factoryName} ${name}`);
      }
      if (isPlain(value)) said.constants[name] = value;
      if (isPlain(value) || isSchema(value)) names.push(name);
    }
    said.exports[module] = names.sort();
  }
  return said;
}

// ---------------------------------------------------------------------------
// Beside the client
// ---------------------------------------------------------------------------

/** The functions below a node, by path. */
function functionsBelow(node, at = [], found = new Map()) {
  for (const [key, value] of Object.entries(node)) {
    if (value === null || !isTree(value) || isSchema(value)) continue;
    const where = [...at, key];
    if (typeof value === "function") found.set(where.join("."), value);
    if (key !== "example") functionsBelow(value, where, found);
  }
  return found;
}

/** What tells one function from another: its schema and where it sends. */
async function printOf(fn, seen) {
  const urls = [];
  for (const given of [{}, "zz"]) {
    seen.length = 0;
    await Promise.resolve(fn(given)).catch(() => {});
    urls.push(...seen);
  }
  return { schema: fn.schema, urls: JSON.stringify(urls) };
}

/** Whether two nodes have the same functions in the same places. */
async function isSame(one, other, seen) {
  const [mine, theirs] = [functionsBelow(one), functionsBelow(other)];
  if (mine.size === 0 || mine.size !== theirs.size) return false;
  for (const [at, fn] of mine) {
    if (!theirs.has(at)) return false;
    const [a, b] = [
      await printOf(fn, seen),
      await printOf(theirs.get(at), seen),
    ];
    if (a.schema !== b.schema || a.urls !== b.urls) return false;
  }
  return true;
}

/** Every node of a client that is no function, by path. */
function* namespacesOf(node, at = []) {
  if (at.length > 0) yield [at.join("."), node];
  for (const [key, value] of Object.entries(node)) {
    if (value === null || !isTree(value) || isSchema(value)) continue;
    if (key !== "example") yield* namespacesOf(value, [...at, key]);
  }
}

/** Where the client has a function like `fn`. */
async function placeOfFunction(fn, whole, seen) {
  const { schema, urls } = await printOf(fn, seen);
  for (const [at, other] of functionsBelow(whole)) {
    const print = await printOf(other, seen);
    if (print.schema === schema && print.urls === urls) return at;
  }
  throw new Error(`the client has nothing like ${urls}`);
}

/** Where `part` hangs on the client, or where each of its members does. */
async function placeOf(part, whole, seen) {
  if (typeof part === "function") return placeOfFunction(part, whole, seen);
  for (const [at, node] of namespacesOf(whole)) {
    if (typeof node === typeof part && (await isSame(part, node, seen))) {
      return at;
    }
  }
  const members = {};
  for (const [key, value] of Object.entries(part)) {
    members[key] = await placeOf(value, whole, seen);
  }
  return members;
}

/** The parts of KIE's client that its package makes by themselves. */
async function partsOf(spec, exported) {
  const names = Object.keys(exported).filter((name) =>
    /^create\w+Provider$/.test(name)
  );
  if (names.length === 0) return {};
  const seen = [];
  const fetch = async (url, { method = "GET" } = {}) => {
    seen.push(`${method} ${url}`);
    return makeResponse(ANSWERS[0]);
  };
  const baseURL = "https://zz.example";
  const whole = exported[spec.factoryName]({ apiKey: "zz", baseURL, fetch });
  const places = {};
  for (const name of names) {
    const part = exported[name](baseURL, "zz", fetch, 1000);
    places[name] = await placeOf(part, whole, seen);
  }
  return places;
}

/** What a package exports that is neither its client nor a pure helper. */
async function besideOf(provider, spec) {
  const exported = await loadModule(spec, "index");
  const beside = Object.entries(exported)
    .filter(([name]) => IN_THE_RUNTIME.has(name))
    .map(([name, fn]) => [name, fn.name]);
  return {
    beside: Object.fromEntries(beside),
    others: OTHER_FACTORIES[provider] ?? {},
    parts: await partsOf(spec, exported),
  };
}

// ---------------------------------------------------------------------------

/** One field a line, so that a change is a small diff. */
function layout(said) {
  const fields = Object.entries(said).map(
    ([key, value]) => `${JSON.stringify(key)}:${JSON.stringify(value)}`
  );
  return `{${fields.join(",\n")}}\n`;
}

async function surfaceOf(provider) {
  const { name, factory, options, endpoints } = provider;
  const spec = PROVIDERS[name];
  const client = factory({ ...options, fetch: async () => makeResponse({}) });
  const { errors, constants, exports } = await exportsOf(spec);
  const said = {
    ...(await requestFactsOf(provider)),
    errors,
    constants,
    lazy: lazyOf(client, endpoints),
    signals: signalsOf(name),
    callbacks: CALLBACKS[name] ?? {},
    members: plainMembers(client),
    exports,
    ...(await besideOf(name, spec)),
  };
  fs.writeFileSync(path.join(OUT, `${name}.json`), layout(said));
  return { endpoints };
}

fs.mkdirSync(OUT, { recursive: true });
// Calls that were left waiting may still fail; nobody asks them any more.
process.on("unhandledRejection", () => {});
await forEachProvider("surface", process.argv.slice(2), surfaceOf);
process.exit(0);
