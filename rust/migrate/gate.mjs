// What the pay gate of a TypeScript package does with every paid endpoint:
// the one-time passwords it takes, and what it says of the others.
//
// The passwords are made by the package that a person would make them with
// (`mintOtp` of `@apicity/cost`), so the Rust gate is held to passwords it
// did not make itself. Writes `rust/spec/raw/gate/<provider>.json` for
// `infer.mjs`.
//
// Run after `extract.mjs`:  node rust/migrate/gate.mjs
import { loadFactory, nodeAt, PROVIDERS } from "./lib/providers.mjs";

import fs from "node:fs";
import path from "node:path";

import {
  createCapture,
  describeError,
  FIXED_NOW_MS,
  installDeterminism,
  makeResponse,
  resetDeterminism,
} from "./lib/capture.mjs";
import { valueFrom } from "./lib/requests.mjs";

const REPO = path.resolve(import.meta.dirname, "../..");
const RAW = path.join(REPO, "rust/spec/raw");
const OUT = path.join(RAW, "gate");
const SECRET = "zz secret";
const UNDEFINED = { $undefined: true };

const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

const base64 = (value) =>
  Buffer.from(typeof value === "string" ? value : JSON.stringify(value))
    .toString("base64")
    .replace(/=+$/, "");

/** The request with its keys the other way round. */
function reversed(body) {
  return Object.fromEntries(Object.entries(body).reverse());
}

/** Requests whose canonical text is not simply how they are written. */
function oddRequests(body) {
  return {
    "deep keys": { ...body, zz: { b: [{ d: 1, c: 2 }], a: null } },
    "numbers as keys": { ...body, zz: { 10: "x", 9: "y", "01": "z", a: "w" } },
    "letters beyond ASCII": { ...body, zz: { é: "ü", "😀": "𝒳", ﬁ: "\u2028" } },
    "odd numbers": {
      ...body,
      zz: [1e21, 1e-7, -0, 0.1, 5, 2 ** 53, 123456789],
    },
    "an escape": { ...body, zz: '"\\\n\u0001\u007f/' },
    "an empty request": {},
  };
}

/** The calls of one armed client, in order: `[name, call]`. */
function armedCalls(mintOtp, key, body) {
  const mint = (request, own = {}) => {
    const { secret = SECRET, ttl, ...other } = own;
    return mintOtp(secret, { ...key, request, ttl, ...other });
  };
  const good = mint(body);
  const [payload, signature] = good.split(".");
  const signed = (text) => `${base64(text)}.${signature}`;
  const { v, jti, ...claims } = JSON.parse(Buffer.from(payload, "base64"));
  return Object.entries({
    missing: { body },
    empty: { body, otp: "" },
    "no separator": { body, otp: "nodot" },
    "two separators": { body, otp: `${good}.x` },
    "no JSON": { body, otp: signed("no json") },
    "not an object": { body, otp: signed("null") },
    "no fields": { body, otp: signed({}) },
    "no id": { body, otp: signed({ v, ...claims }) },
    "another version": { body, otp: signed({ v: 2, jti, ...claims }) },
    "a longer life": { body, otp: signed({ v, jti, ...claims, exp: 9e9 }) },
    "a cut signature": { body, otp: good.slice(0, -4) },
    forged: { body, otp: mint(body, { secret: "zz other" }) },
    "another endpoint": { body, otp: mint(body, { dotPath: "v1.zz.other" }) },
    "another method": { body, otp: mint(body, { method: "DELETE" }) },
    "another provider": { body, otp: mint(body, { provider: "openai" }) },
    "another request": { body: { ...body, zz: 1 }, otp: good },
    "a stale one": { body, otp: mint(body, { ttl: 1 }), afterMs: 2000 },
    "its last second": { body, otp: mint(body, { ttl: "2s" }), afterMs: 2321 },
    good: { body, otp: good },
    "the same again": { body, otp: good },
    "keys in another order": { body: reversed(body), otp: mint(body) },
    "no request": { body: UNDEFINED, otp: mint({}) },
    ...Object.fromEntries(
      Object.entries(oddRequests(body)).map(([name, request]) => [
        name,
        { body: request, otp: mint(request) },
      ])
    ),
  });
}

/** Each kind of gate and the calls to try on a client that has it. */
function plansFor(mintOtp, key, body) {
  const otp = mintOtp(SECRET, { ...key, request: body });
  const lone = (calls) => Object.entries(calls);
  return [
    { name: "armed", secret: SECRET, calls: armedCalls(mintOtp, key, body) },
    { name: "blank", secret: "", calls: lone({ good: { body, otp } }) },
    {
      name: "unarmed",
      calls: lone({
        good: { body, otp },
        "any text": { body, otp: "zz" },
        empty: { body, otp: "" },
        missing: { body },
      }),
    },
  ];
}

/** One call: how many requests left, and the gate's error if it raised one. */
async function tried(context, fn, { body, otp }) {
  const { capture, responder } = context;
  capture.begin((_, index) => makeResponse(responder, index));
  const approval = otp === undefined ? [] : [{ otp }];
  let error;
  try {
    await fn(valueFrom(body), ...approval);
  } catch (raised) {
    error = describeError(raised);
  }
  const sent = capture.requests().length;
  return sent > 0 ? { sent } : { sent, error };
}

/** One client's calls, in order. */
async function runPlan(context, endpoint, { name, secret, calls }) {
  const { factory, options, capture } = context;
  let nowMs = FIXED_NOW_MS;
  const paygate = secret === undefined ? {} : { secret, now: () => nowMs };
  const client = factory({
    ...options,
    fetch: capture.fetch,
    ...(secret === undefined ? {} : { paygate }),
  });
  const fn = nodeAt(client, endpoint.accessPath);
  const said = [];
  for (const [label, call] of calls) {
    nowMs = FIXED_NOW_MS + (call.afterMs ?? 0);
    const { body, otp } = call;
    said.push({
      name: label,
      body,
      otp,
      nowMs,
      ...(await tried(context, fn, call)),
    });
  }
  return { name, secret, calls: said };
}

/** The shortest input whose request left and was answered. */
function usualInput(endpoint) {
  const usual = endpoint.probes.filter(
    ({ requests, outcome, options }) =>
      requests?.length > 0 && outcome?.ok && options === undefined
  );
  const size = ({ input }) => JSON.stringify(input.body ?? null).length;
  const isPlain = ({ input: { body } }) =>
    body !== null &&
    typeof body === "object" &&
    !JSON.stringify(body).includes('"$');
  const asked = usual.filter(isPlain);
  return asked.sort((a, b) => size(a) - size(b))[0]?.input;
}

async function gateProvider(name, mintOtp, responders) {
  const raw = readJson(path.join(RAW, `${name}.json`));
  const factory = await loadFactory(PROVIDERS[name]);
  const capture = createCapture();
  const options = raw.probeOptions;
  const context = { factory, options, capture, responder: responders.json };
  const out = [];
  for (const endpoint of raw.endpoints) {
    if (endpoint.gate !== "sdk") continue;
    const { method, dotPath } = endpoint;
    const input = usualInput(endpoint);
    if (!input) throw new Error(`${name} ${dotPath}: no usual request`);
    resetDeterminism();
    const plans = plansFor(
      mintOtp,
      { provider: name, method, dotPath },
      input.body
    );
    const gates = [];
    for (const plan of plans)
      gates.push(await runPlan(context, endpoint, plan));
    out.push({ method, dotPath, gates });
  }
  return out;
}

async function main() {
  installDeterminism();
  fs.mkdirSync(OUT, { recursive: true });
  const { mintOtp } = await import(
    path.join(REPO, "packages/provider/cost/dist/src/index.js")
  );
  const responders = readJson(path.join(RAW, "_responders.json"));
  for (const name of Object.keys(PROVIDERS)) {
    const said = await gateProvider(name, mintOtp, responders);
    const file = path.join(OUT, `${name}.json`);
    if (said.length === 0) fs.rmSync(file, { force: true });
    else fs.writeFileSync(file, JSON.stringify(said));
    if (said.length > 0) console.log(`${name}: ${said.length} gates`);
  }
}

await main();
