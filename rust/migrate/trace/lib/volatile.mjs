// Values that are different on every run, and what the trace writes in
// their place, so that two runs give the same files.
//
// Three kinds were found by comparing runs:
//
//   - a pay-gate OTP, minted by the test with a random id and the time of
//     day. The token is replaced by `{ "$otp": { … } }`, which says what a
//     reader needs to mint a token the pay gate treats the same way: the
//     claims that do not change, when it was issued, whether the client's
//     own secret signed it, and a number that is the same for the same
//     token;
//   - the random id of such a token quoted in a message ("OTP jti … has
//     already been consumed"), replaced by the text `$jti`;
//   - the time of the run written into a string, replaced by the text
//     `$now`: an ISO timestamp (a caption a test stamps with
//     `new Date().toISOString()`) or a count of seconds or milliseconds
//     since 1970 ("OTP expired at 2 (now is 1798413652)"). Only a time that
//     falls inside the lifetime of the worker that ran the test file
//     counts: a recorded answer's timestamps are older.
//
// Every replacement is listed on the line as `{ at, kind }`.
import crypto from "node:crypto";

const OTP_SHAPE = /^[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}$/;
const OTP_CLAIMS = [
  "dotPath",
  "exp",
  "iat",
  "jti",
  "method",
  "provider",
  "requestHash",
  "v",
];
const ISO_TIME =
  /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})/g;

/** Ten or thirteen digits standing alone: seconds or milliseconds. */
const EPOCH_TIME = /(?<![\d.])(?:\d{10}|\d{13})(?![\d.])/g;

/** Longer strings are media, not messages: they are not searched. */
const MAX_SEARCHED_LENGTH = 65536;

/** A timestamp without milliseconds can be this much before the window. */
const CLOCK_SLACK_MS = 1000;

/** The payload of a pay-gate OTP, or undefined when `text` is not one. */
function otpClaims(text) {
  if (text.length > 2048 || !OTP_SHAPE.test(text)) return undefined;
  let payload;
  try {
    const json = Buffer.from(text.split(".")[0], "base64url").toString("utf8");
    payload = JSON.parse(json);
  } catch {
    return undefined;
  }
  if (payload === null || typeof payload !== "object") return undefined;
  const keys = Object.keys(payload).sort();
  if (keys.length !== OTP_CLAIMS.length) return undefined;
  return keys.every((key, index) => key === OTP_CLAIMS[index])
    ? payload
    : undefined;
}

/** Whether `secret` signed the token: HMAC-SHA256 over its payload part. */
function isSignedBy(token, secret) {
  const [payload, signature] = token.split(".");
  const expected = crypto
    .createHmac("sha256", secret)
    .update(payload, "utf8")
    .digest("base64url");
  return expected === signature;
}

/** Whether a time in milliseconds falls inside the worker's lifetime. */
function inRun(time, window) {
  return time >= window.from - CLOCK_SLACK_MS && time <= window.to;
}

/** Whether the token was issued during the run, for a lifetime from then. */
function issuedDuringRun(claims, window) {
  return (
    window !== null &&
    typeof claims.iat === "number" &&
    typeof claims.exp === "number" &&
    claims.exp >= claims.iat &&
    inRun(claims.iat * 1000, window)
  );
}

/**
 * When the token was issued and when it ends. One issued during the run is
 * `{ iat: "$now", ttl }`, its lifetime in seconds; any other keeps the
 * `iat` and `exp` the test wrote, which do not change from run to run.
 */
function otpTimes(claims, window) {
  return issuedDuringRun(claims, window)
    ? { iat: "$now", ttl: claims.exp - claims.iat }
    : { iat: claims.iat, exp: claims.exp };
}

/**
 * What the trace writes in place of an OTP. `token` numbers the different
 * tokens of the test file, so a token a test passes twice has one number;
 * `signed` says whether a pay-gate secret of the client the call was made
 * on signed it. The random `jti` is left out.
 */
function otpMarker(text, claims, { tokens, secrets, window }) {
  return {
    $otp: {
      token: tokens.get(text) ?? null,
      signed: secrets.some((secret) => isSignedBy(text, secret)),
      v: claims.v,
      provider: claims.provider,
      method: claims.method,
      dotPath: claims.dotPath,
      requestHash: claims.requestHash,
      ...otpTimes(claims, window),
    },
  };
}

/** Call `visit(text, path)` for every string inside `value`. */
function eachString(value, path, visit) {
  if (typeof value === "string") {
    visit(value, path);
    return;
  }
  if (value === null || typeof value !== "object") return;
  for (const [key, item] of Object.entries(value)) {
    const here = Array.isArray(value) ? `${path}[${key}]` : `${path}.${key}`;
    eachString(item, here, visit);
  }
}

/**
 * Every OTP inside `values`, in the order met: `tokens` maps each different
 * token to its number, and `ids` holds their random ids.
 */
export function findOtps(values) {
  const tokens = new Map();
  const ids = new Set();
  eachString(values, "", (text) => {
    const claims = otpClaims(text);
    if (!claims) return;
    if (!tokens.has(text)) tokens.set(text, tokens.size);
    if (typeof claims.jti === "string") ids.add(claims.jti);
  });
  return { tokens, ids };
}

function replaceIds(text, ids) {
  let out = text;
  for (const id of ids) out = out.replaceAll(id, "$jti");
  return out;
}

/** A number of seconds (10 digits) or milliseconds (13) since 1970. */
function epochMillis(digits) {
  return digits.length === 10 ? Number(digits) * 1000 : Number(digits);
}

function replaceRunTimes(text, window) {
  if (!window) return text;
  return text
    .replace(ISO_TIME, (stamp) =>
      inRun(Date.parse(stamp), window) ? "$now" : stamp
    )
    .replace(EPOCH_TIME, (digits) =>
      inRun(epochMillis(digits), window) ? "$now" : digits
    );
}

/**
 * `normalize(value, path)` returns `value` with every run-dependent part
 * replaced, and pushes `{ at, kind }` onto `found` for each. `otps` is what
 * `findOtps` found in the test file, `secrets` are the pay-gate secrets of
 * the client the call was made on, and `window` is the `{ from, to }` the
 * file's worker lived, in milliseconds.
 */
export function createNormalizer({ otps, secrets, window, found }) {
  const otpContext = { tokens: otps.tokens, secrets, window };

  function normalizeText(text, path) {
    const claims = otpClaims(text);
    if (claims) {
      found.push({ at: path, kind: "otp" });
      return otpMarker(text, claims, otpContext);
    }
    if (text.length > MAX_SEARCHED_LENGTH) return text;
    const withoutIds = replaceIds(text, otps.ids);
    if (withoutIds !== text) found.push({ at: path, kind: "jti" });
    const withoutTimes = replaceRunTimes(withoutIds, window);
    if (withoutTimes !== withoutIds) found.push({ at: path, kind: "now" });
    return withoutTimes;
  }

  return function normalize(value, path) {
    if (typeof value === "string") return normalizeText(value, path);
    if (value === null || typeof value !== "object") return value;
    if (Array.isArray(value)) {
      return value.map((item, index) => normalize(item, `${path}[${index}]`));
    }
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      out[key] = normalize(item, `${path}.${key}`);
    }
    return out;
  };
}
