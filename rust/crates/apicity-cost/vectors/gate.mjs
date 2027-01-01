// Vectors for the pay gate's tokens: one-time passwords and provider grants,
// made and checked by the TypeScript package at a fixed time with fixed
// random bytes.
//
// `in` is what the WebAssembly module takes, `args` what the JavaScript
// function takes. They differ where the host does a part itself: it writes
// the canonical text of a request, and brings the clock and random bytes. A
// vector whose `in` is null has nothing for the module to do.
import crypto from "node:crypto";
import { syncBuiltinESMExports } from "node:module";
import { encode, load, writeVectors } from "./lib.mjs";

const NOW_MS = 1767225600123;
const NOW = Math.floor(NOW_MS / 1000);
const ENTROPY = "000102030405060708090a0b0c0d0eff";
const MINTED = { entropy: ENTROPY, nowMs: NOW_MS };
const SECRET = "a shared secret";

/** The package, with a clock and random bytes that never change. */
async function packageAt() {
  crypto.randomBytes = () => Buffer.from(ENTROPY, "hex");
  syncBuiltinESMExports();
  Date.now = () => NOW_MS;
  return load("index");
}

function outcome(run) {
  try {
    const value = run();
    return value === undefined ? {} : { out: encode(value) };
  } catch (error) {
    return { throws: error.message };
  }
}

/** An argument with every `undefined` in it written down. */
function argument(value) {
  if (value === undefined) return { $undefined: true };
  if (value === null || typeof value !== "object") return encode(value);
  if (Array.isArray(value)) return value.map(argument);
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, argument(item)])
  );
}

/** One vector: the function, its arguments, and what the module is told. */
function vectorOf(cost, id, fn, args, input) {
  const line = { id, fn, args: args.map(argument), in: input };
  return JSON.stringify({ ...line, ...outcome(() => cost[fn](...args)) });
}

const REQUESTS = [
  {},
  { model: "gpt-image-2", prompt: "x", n: 1 },
  { b: 1, a: { d: [1, 2, { z: null, y: false }], c: "é\u2028😀" } },
  { size: 1e21, small: 1e-7, half: 0.5, whole: 5.0, negative: -3 },
  { 10: "ten", 9: "nine", A: 1, a: 2, ｚ: 3, "😀": 4 },
];

/** Values only some of which JSON has a form for. */
const CANONICAL = [
  ...REQUESTS,
  null,
  true,
  "text",
  7,
  -0,
  NaN,
  Infinity,
  [],
  [[], {}],
  undefined,
  { a: undefined },
  [1, undefined],
];

function canonicalVectors(cost) {
  return CANONICAL.flatMap((value, index) => {
    const text = outcome(() => cost.canonicalizeJson(value));
    const input = text.out === undefined ? null : { canonical: text.out };
    return [
      vectorOf(cost, `text|${index}`, "canonicalizeJson", [value], null),
      vectorOf(cost, `hash|${index}`, "canonicalHash", [value], input),
    ];
  });
}

const TTLS = ["10m", "1H", "30s", "2d", "0s", "", "m", "10", "1.5h", "10 m"];

const HASH = `sha256:${"Ab".repeat(32)}`;
const PAID = {
  provider: "kie",
  method: "POST",
  dotPath: "api.v1.jobs.createTask",
};
const FREE = { provider: "openai", method: "GET", dotPath: "v1.models" };

/** The calls a password is asked for. */
const CALLS = [
  ...REQUESTS.map((request) => ({ ...PAID, request })),
  ...TTLS.map((ttl) => ({ ...PAID, request: {}, ttl })),
  ...[1, 0, -5, 1.5, 1e9].map((ttl) => ({ ...PAID, request: {}, ttl })),
  { ...PAID, requestHash: HASH },
  { ...PAID, requestHash: "sha256:12" },
  { ...PAID, requestHash: "md5:" + "ab".repeat(32) },
  { ...PAID, requestHash: HASH, request: {} },
  PAID,
  { ...FREE, request: {} },
  { dotPath: PAID.dotPath, request: {} },
  { dotPath: PAID.dotPath, method: "POST", request: {} },
  { dotPath: PAID.dotPath, method: "GET", request: {} },
  { dotPath: PAID.dotPath, provider: "xai", request: {} },
  { dotPath: "v1.images.generations", request: {} },
  { dotPath: "nowhere", request: {} },
  { dotPath: "nowhere", requestHash: "bad", ttl: "bad" },
  { provider: "", method: "", dotPath: PAID.dotPath, request: {} },
];

/** What the host tells the module of a call: the request as its text. */
function mintInput(cost, secret, { request, ...call }) {
  const canonical =
    request === undefined ? {} : { canonical: cost.canonicalizeJson(request) };
  return { secret, call, ...canonical, ...MINTED };
}

function otpVectors(cost) {
  const minted = CALLS.map((call, index) => {
    const input = mintInput(cost, SECRET, call);
    return vectorOf(cost, `otp|${index}`, "mintOtp", [SECRET, call], input);
  });
  const call = { ...PAID, request: {} };
  const input = mintInput(cost, "", call);
  return [
    ...minted,
    vectorOf(cost, "otp|no secret", "mintOtp", ["", call], input),
  ];
}

const base64url = (value) =>
  Buffer.from(
    typeof value === "string" ? value : JSON.stringify(value)
  ).toString("base64url");

/** A password with any payload, signed as the package signs. */
function signed(payload, secret = SECRET) {
  const segment = base64url(payload);
  const hmac = crypto.createHmac("sha256", secret).update(segment, "utf8");
  return `${segment}.${hmac.digest("base64url")}`;
}

function otpPayload(cost) {
  return cost.parseOtp(cost.mintOtp(SECRET, { ...PAID, request: {} })).payload;
}

/** Good and bad passwords. */
function passwords(cost) {
  const payload = otpPayload(cost);
  const without = (key) => {
    const others = Object.entries(payload).filter(([name]) => name !== key);
    return signed(Object.fromEntries(others));
  };
  const good = signed(payload);
  const [segment, signature] = good.split(".");
  return [
    good,
    signed(payload, "another secret"),
    signed({ ...payload, extra: [1] }),
    signed({ ...payload, v: 2 }),
    signed({ ...payload, exp: "soon" }),
    signed({ ...payload, exp: NOW }),
    signed({ ...payload, exp: NOW - 1 }),
    signed({ ...payload, exp: NOW - 0.5 }),
    signed({ ...payload, provider: "xai" }),
    signed({ ...payload, dotPath: "elsewhere" }),
    ...Object.keys(payload).map(without),
    signed("not json"),
    signed("null"),
    signed("[]"),
    "",
    ".",
    "one",
    "a.b.c",
    `${segment}.`,
    `.${signature}`,
    `${segment}.${signature}=`,
    `${segment}.${signature.slice(1)}`,
    `${segment.replace(/^./, "Z")}.${signature}`,
  ];
}

function checkedOtps(cost) {
  const payloadHash = cost.canonicalHash({});
  const expected = PAID;
  const check = (id, input) => vectorOf(cost, id, "verifyOtp", [input], input);
  const known = { secret: SECRET, expected, payloadHash, nowSeconds: NOW };
  return passwords(cost).flatMap((otp, index) => [
    vectorOf(cost, `parse|${index}`, "parseOtp", [otp], { otp }),
    check(`verify|${index}`, { ...known, otp }),
    check(`verify|${index}|other hash`, { ...known, otp, payloadHash: HASH }),
    check(`verify|${index}|later`, { ...known, otp, nowSeconds: NOW + 1000.5 }),
  ]);
}

const GRANTS = [
  { provider: "openai" },
  { provider: "openai", ttl: 60 },
  { provider: "openai", ttl: 86400 },
  { provider: "openai", ttl: 86401 },
  ...[0, -1, 1.5, NaN, Infinity].map((ttl) => ({ provider: "xai", ttl })),
  ...[...TTLS, "24h", "25h", "1D"].map((ttl) => ({ provider: "fal", ttl })),
  { provider: "no-such-provider" },
  { provider: "../etc" },
  { provider: "" },
  { provider: "UPPER" },
];

function grantVectors(cost) {
  const mint = (secret, options, id) =>
    vectorOf(cost, id, "mintGrant", [secret, options], {
      secret,
      ...encode(options),
      ...MINTED,
    });
  return [
    ...GRANTS.map((options, index) => mint(SECRET, options, `grant|${index}`)),
    mint("", { provider: "openai" }, "grant|no secret"),
  ];
}

/** A grant with any payload, signed as the package signs. */
function signedGrant(payload, secret = SECRET) {
  const prefix = "apicity-grant-v1.";
  const segment = base64url(payload);
  const hmac = crypto.createHmac("sha256", secret).update(prefix + segment);
  return `${prefix}${segment}.${hmac.digest("base64url")}`;
}

function grantTokens() {
  const payload = {
    v: 1,
    jti: "0a",
    provider: "openai",
    iat: NOW,
    exp: NOW + 60,
  };
  const change = (fields) => signedGrant({ ...payload, ...fields });
  const good = change({});
  return [
    good,
    signedGrant(payload, "another secret"),
    change({ v: 2 }),
    change({ v: "1" }),
    change({ jti: "" }),
    change({ jti: 1 }),
    change({ provider: "UPPER" }),
    change({ provider: "xai" }),
    change({ iat: NOW + 0.5 }),
    change({ exp: NOW }),
    change({ exp: NOW + 86401 }),
    change({ exp: "x" }),
    change({ iat: NOW + 300, exp: NOW + 400 }),
    change({ iat: NOW + 301, exp: NOW + 400 }),
    change({ iat: NOW - 100, exp: NOW - 1 }),
    change({ iat: NOW - 100, exp: NOW }),
    change({ extra: 1 }),
    signedGrant({ v: 1 }),
    signedGrant([payload]),
    signedGrant("null"),
    signedGrant("not json"),
    good.slice(1),
    `${good}.x`,
    good.replace(/\.[^.]*$/, "."),
    `${good}=`,
    "apicity-grant-v1.",
    "",
  ];
}

function checkedGrants(cost) {
  const check = (id, input) =>
    vectorOf(cost, id, "verifyGrant", [input], input);
  const known = { secret: SECRET, provider: "openai", nowSeconds: NOW };
  return grantTokens().flatMap((token, index) => [
    check(`checked grant|${index}`, { ...known, token }),
    check(`checked grant|${index}|no secret`, { ...known, token, secret: "" }),
    check(`checked grant|${index}|later`, {
      ...known,
      token,
      nowSeconds: NOW + 61.5,
    }),
  ]);
}

const NAMES = [
  "openai",
  "kie",
  "free-media-upload",
  "cost",
  "no-such-provider",
  "../etc",
  "a/b",
  "",
  "-x",
  "UPPER",
  "openai\n",
];

function nameVectors(cost) {
  return NAMES.flatMap((provider, index) =>
    ["grantFileName", "isGrantProviderName"].map((fn) =>
      vectorOf(cost, `${fn}|${index}`, fn, [provider], { provider })
    )
  );
}

const ENVIRONMENTS = [
  { HOME: "/home/x" },
  { HOME: "/home/x/" },
  { HOME: "", USERPROFILE: "/users/y" },
  { APICITY_PAYGATE_GRANT_DIR: "/grants/../here", HOME: "/home/x" },
  { APICITY_PAYGATE_GRANT_DIR: "", HOME: "relative" },
];

const directoryVectors = (cost) =>
  ENVIRONMENTS.map((env, index) =>
    vectorOf(cost, `directory|${index}`, "grantDirectory", [env], null)
  );

const ttlVectors = (cost) =>
  TTLS.map((ttl, index) =>
    vectorOf(cost, `ttl|${index}`, "parseTtl", [ttl], { ttl })
  );

export async function generate() {
  const cost = await packageAt();
  // `verifyOtp` asks its caller whether a password was spent; none was.
  const { verifyOtp } = cost;
  const unspent = {
    ...cost,
    verifyOtp: (input) => verifyOtp({ ...input, isJtiConsumed: () => false }),
    parseOtp: (otp) => {
      const { payload, signature } = cost.parseOtp(otp);
      return { payload, signature: signature.toString("base64") };
    },
  };
  writeVectors("gate", [
    ...canonicalVectors(unspent),
    ...ttlVectors(unspent),
    ...otpVectors(unspent),
    ...checkedOtps(unspent),
    ...grantVectors(unspent),
    ...checkedGrants(unspent),
    ...nameVectors(unspent),
    ...directoryVectors(unspent),
  ]);
}
