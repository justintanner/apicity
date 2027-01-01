// Small readers of canned answers, shared by the modules that learn how the
// TypeScript functions read them.
import { createHash } from "node:crypto";

/** What an error rule words apart from the properties it reads. */
const WORDED = new Set(["name", "message", "status", "body"]);

/** The other properties an outcome records of an error, by name. */
export function errorFields(...errors) {
  const names = new Set(errors.flatMap((error) => Object.keys(error)));
  return [...names].filter((name) => !WORDED.has(name));
}

export function sameJson(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * The first `count` requests of a call of the endpoint that sends as
 * `source` does.
 */
export function requestsLike({ probes }, source, count) {
  const longer = probes.find(
    ({ requests = [], input }) =>
      requests.length >= count && sameJson(input, source.input)
  );
  return (longer ?? source).requests.slice(0, count);
}

export function sha256Hex(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

export function responderBytes(responder) {
  if (responder.base64 !== undefined) {
    return Buffer.from(responder.base64, "base64");
  }
  return Buffer.from(responder.text ?? "", "utf8");
}

export function responderText(responder) {
  return responderBytes(responder).toString("utf8");
}

export function jsonOrUndefined(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** `object`, `array`, `string`, `number`, `boolean` or `null`. */
export function jsonType(value) {
  if (value === null) return "null";
  return Array.isArray(value) ? "array" : typeof value;
}

export function getKeys(root, at) {
  let current = root;
  for (const key of at) {
    if (current === null || typeof current !== "object") return undefined;
    current = current[key];
  }
  return current;
}

/** Every value inside `value`, itself included, with the path to it. */
export function nodePaths(value, trail = [], out = []) {
  out.push([trail, value]);
  if (value === null || typeof value !== "object") return out;
  for (const [key, item] of Object.entries(value)) {
    nodePaths(item, [...trail, Array.isArray(value) ? Number(key) : key], out);
  }
  return out;
}

/** Every value that is not a container, with the path to it. */
export function leafPaths(value) {
  return nodePaths(value).filter(
    ([, node]) => node === null || typeof node !== "object"
  );
}
