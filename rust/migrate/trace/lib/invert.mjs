// Recovers the input of a recorded call: the `{ positional, body }` the CLI
// would hand `bindArguments` to get the arguments the test passed.
//
// `bindArguments` (packages/cli/src/invoke.ts) lays arguments out in one of
// three ways, and each is inverted here:
//
//   - declared arguments: every URL positional at its index, then each
//     declared argument at its own index, read from the body by name;
//   - an SDK-gated row: the positionals, the body (`{}` when absent), then
//     the approval argument `{ otp }`;
//   - every other row: the positionals that were given, then the body.
//
// An optional positional can be left out, so one argument list may have more
// than one reading. Each reading is checked by calling the real
// `bindArguments` on it and comparing what it builds with what was recorded;
// the first that reproduces the call wins. A reading with more positionals
// is tried first, as the CLI would bind a string to an open positional.
import {
  createDecoder,
  firstUnbuildable,
  isUndefinedNode,
  sameValue,
  tagOf,
} from "./decode.mjs";

/** The list without the `undefined`s at its end. */
function withoutTrailing(list, isUndefined) {
  let end = list.length;
  while (end > 0 && isUndefined(list[end - 1])) end--;
  return list.slice(0, end);
}

/** Every way to keep or drop the optional positionals, longest first. */
function positionalChoices(positional) {
  let choices = [[]];
  for (const entry of positional) {
    const kept = choices.map((choice) => [...choice, entry]);
    choices = entry.optional ? [...kept, ...choices] : kept;
  }
  return choices.sort((a, b) => b.length - a.length);
}

/** The first `count` descriptions as strings, or undefined if one is not. */
function leadingStrings(nodes, count) {
  const lead = nodes.slice(0, count);
  return lead.every((node) => typeof node === "string") ? lead : undefined;
}

function named(chosen, values) {
  const out = {};
  chosen.forEach((entry, index) => {
    out[entry.param] = values[index];
  });
  return out;
}

/** The `otp` of an approval argument: `{ otp: "…" }` and nothing else. */
function otpOf(node) {
  if (node === undefined) return { otp: undefined };
  if (node === null || typeof node !== "object" || Array.isArray(node)) {
    return undefined;
  }
  const keys = Object.keys(node);
  if (keys.length !== 1 || typeof node.otp !== "string") return undefined;
  return { otp: node.otp };
}

/** Readings of an SDK-gated call: `[...positionals, body, approval]`. */
function sdkReadings(positional, rest) {
  if (rest.length > 2) return [];
  const approval = otpOf(rest[1]);
  if (!approval) return [];
  return [{ positional, bodyNode: rest[0], otp: approval.otp }];
}

/** Readings of an ordinary call: `[...positionals, body]`. */
function plainReadings(positional, rest) {
  if (rest.length > 1) return [];
  return [{ positional, bodyNode: rest[0] }];
}

function undeclaredReadings(entry, shape, nodes) {
  const readings = [];
  for (const chosen of positionalChoices(shape?.positional ?? [])) {
    if (chosen.length > nodes.length) continue;
    const lead = leadingStrings(nodes, chosen.length);
    if (!lead) continue;
    const positional = named(chosen, lead);
    const rest = nodes.slice(chosen.length);
    readings.push(
      ...(entry.gate === "sdk"
        ? sdkReadings(positional, rest)
        : plainReadings(positional, rest))
    );
  }
  return readings;
}

function isAbsent(node) {
  return node === undefined || isUndefinedNode(node);
}

/** The one reading of a call to an endpoint that declares its arguments. */
function declaredReadings(shape, nodes) {
  const slots = Math.max(
    shape.positional.length,
    ...shape.arguments.map((argument) => argument.index + 1)
  );
  if (nodes.length > slots) return [];
  const positional = {};
  for (const [index, entry] of shape.positional.entries()) {
    if (isAbsent(nodes[index])) continue;
    if (typeof nodes[index] !== "string") return [];
    positional[entry.param] = nodes[index];
  }
  const body = {};
  for (const argument of shape.arguments) {
    if (isAbsent(nodes[argument.index])) continue;
    body[argument.param] = nodes[argument.index];
  }
  const bodyNode = Object.keys(body).length > 0 ? body : undefined;
  return [{ positional, bodyNode }];
}

function readings(entry, shape, nodes) {
  if (shape?.arguments && shape.arguments.length > 0) {
    return declaredReadings(shape, nodes);
  }
  return undeclaredReadings(entry, shape, nodes);
}

/**
 * Why a reading does not reproduce the call, or undefined when the real
 * `bindArguments` builds exactly the recorded arguments from it.
 */
function mismatch(context, reading, nodes) {
  const { entry, bindArguments, decode } = context;
  let bound;
  try {
    bound = bindArguments({
      entry,
      positional: reading.positional,
      body: decode(reading.bodyNode),
      otp: reading.otp,
    });
  } catch (error) {
    return `bindArguments refuses it: ${String(error?.message ?? error)}`;
  }
  const built = withoutTrailing(bound, (value) => value === undefined);
  if (sameValue(built, nodes.map(decode))) return undefined;
  if (isEmptyObject(reading.bodyNode)) {
    return "bindArguments does not pass an empty object on as the body";
  }
  return "bindArguments builds other arguments from it";
}

function isEmptyObject(node) {
  if (node === null || typeof node !== "object" || Array.isArray(node)) {
    return false;
  }
  return Object.keys(node).length === 0;
}

function toInput(reading) {
  const input = { positional: reading.positional };
  if (reading.bodyNode !== undefined) input.body = reading.bodyNode;
  if (reading.otp !== undefined) input.otp = reading.otp;
  return input;
}

/** How many arguments the endpoint's layout has room for. */
function capacity(entry, shape) {
  if (shape?.arguments && shape.arguments.length > 0) {
    return Math.max(
      shape.positional.length,
      ...shape.arguments.map((argument) => argument.index + 1)
    );
  }
  const positionals = shape?.positional.length ?? 0;
  return positionals + (entry.gate === "sdk" ? 2 : 1);
}

/** Why no reading exists at all. */
function noReading(entry, shape, nodes) {
  const room = capacity(entry, shape);
  if (nodes.length > room) {
    return `the call has ${nodes.length} arguments and the endpoint's call shape takes ${room}`;
  }
  return "the arguments do not fit the endpoint's call shape";
}

/** The first reading that reproduces `nodes`, or the reason there is none. */
function recover(context, nodes) {
  const unbuildable = firstUnbuildable(nodes, "args");
  if (unbuildable) {
    return {
      reason: `an argument holds a value an input cannot carry (${unbuildable.tag} at ${unbuildable.path})`,
    };
  }
  const candidates = readings(context.entry, context.shape, nodes);
  let reason;
  for (const reading of candidates) {
    const failure = mismatch(context, reading, nodes);
    if (failure === undefined) return { input: toInput(reading) };
    reason ??= failure;
  }
  return { reason: reason ?? noReading(context.entry, context.shape, nodes) };
}

/**
 * Recover the input of one call. `argNodes` is the recorded argument list.
 * Returns `{ input, note }`: `input` is null when nothing reproduces the
 * call, and `note` then says why. A trailing AbortSignal is not part of an
 * input: it is left out, and `note` says so.
 */
export function recoverInput(endpoint, argNodes) {
  const context = { ...endpoint, decode: createDecoder() };
  const nodes = withoutTrailing(argNodes, isUndefinedNode);
  const last = nodes[nodes.length - 1];
  if (tagOf(last) !== "$signal") {
    const { input, reason } = recover(context, nodes);
    return { input: input ?? null, note: reason ?? null };
  }
  const rest = withoutTrailing(nodes.slice(0, -1), isUndefinedNode);
  const { input, reason } = recover(context, rest);
  if (!input) return { input: null, note: reason };
  return { input, note: "the trailing AbortSignal is not part of the input" };
}
