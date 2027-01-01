#!/usr/bin/env node
// Turn the raw probes (rust/spec/raw, written by extract.mjs) into the
// declarative spec the Rust workspace is built from:
//
//   rust/spec/providers/<provider>.json   catalog + `http` binding per endpoint
//   rust/spec/vectors/<provider>.jsonl    golden request / outcome vectors
//
// A binding is proposed from the richest probe and kept only when the
// reference builder (lib/build.mjs) reproduces every probe request with it.
// What it cannot reproduce is left `http: null` and listed, so the Rust side
// knows exactly which endpoints need a hand-written driver.
import fs from "node:fs";
import path from "node:path";

import { firstPinnedFraction, LIMIT_REACHED } from "./lib/capture.mjs";
import { gzipText } from "./lib/gzip.mjs";
import {
  inferKeyless,
  inferRefusals,
  ruleForAll,
  takesNullForNone,
  usualPlaces,
  withParsedRequests,
} from "./lib/refuse.mjs";
import { requestsLike } from "./lib/answers.mjs";
import { inferResponse } from "./lib/respond.mjs";
import { learnSilence, silenceVectors } from "./lib/unanswered.mjs";
import {
  buildRequest,
  diffRequest,
  encodePathValue,
  getPath,
  isPlainObject,
  jsonText,
  textOf,
  trimmed,
} from "./lib/build.mjs";

import { hintFor } from "./hints.mjs";
import { ownChecks } from "./own-checks.mjs";
import { sessionOf } from "./sessions.mjs";

const REPO = path.resolve(import.meta.dirname, "../..");
const PACKAGES = path.join(REPO, "packages/provider");
const RAW_DIR = path.join(REPO, "rust/spec/raw");
/** Where the spec is written; elsewhere, to try a change out. */
const OUT_DIR = process.env.APICITY_SPEC_OUT ?? path.join(REPO, "rust/spec");
const SPEC_DIR = path.join(OUT_DIR, "providers");
const VECTOR_DIR = path.join(OUT_DIR, "vectors");

const CREDENTIAL = "probe-key";

/** How many of inference's attempts a hand-written hint is tried on. */
const MAX_HINTED_ATTEMPTS = 60;

/** Probes with odd values, all fields at once or one: `ODD_VALUES`. */
const ODD_PROBES = [
  "nulls",
  "holes",
  "objects",
  "lists",
  "unlisted",
  "listAsText",
  "listAsNumber",
  "listAsObject",
];

/**
 * Whether a probe shows how a request is built: not those that show how an
 * answer is read, which get another answer, those of a client that has an
 * option more or lacks one or has one that cannot be used, nor a call without
 * a request.
 */
function isRequestProbe({ name, response }) {
  const isOdd =
    /^(option|pair|without|blank|lost|broken|timeout)@/.test(name) ||
    name === "null";
  return response === "json" && !isOdd;
}

/**
 * Whether a binding is learned from the probe. A text that looks like a query
 * or a path of its own only has to agree in the end.
 */
function isTelling({ name }) {
  return !/^(enc3$|enc\d?@|key@)/.test(name);
}

/** A request from a client built with one option more than the others. */
function isOptionProbe(name) {
  return name.startsWith("option@");
}

/** Providers whose requests are signed or shaped by a hand-written driver. */
const DRIVER_PROVIDERS = { s3: "s3", b2: "s3" };

/**
 * Providers with a driver for the endpoints no clean binding describes: a
 * signed request reads the clock, so a binding learned under a pinned clock
 * would freeze the signature.
 */
const PARTIAL_DRIVERS = { polymarket: "polymarket" };
/**
 * Endpoints the driver keeps although a binding explains their requests: it
 * also raises what the TypeScript raises before it sends one.
 */
const DRIVER_ENDPOINTS = new Set([
  "polymarket GET clob.books",
  "polymarket GET clob.lastTradesPrices",
  "polymarket GET clob.midpoints",
  "polymarket GET clob.prices",
  "polymarket GET clob.pricesHistory",
  "polymarket GET gamma.search",
  "polymarket POST clob.auth.apiKey",
]);

/**
 * Calls of several requests, or of one no binding describes: each has a
 * driver of its own in `apicity-core`'s `drivers/flows`.
 */
const FLOWS = new Set([
  "fal POST storage.upload.completeMultipart",
  "kie POST chat.completions",
  "openligadb GET createOpenLigaDBRequest",
  "x POST createXOAuth.post.v2.oauth2.token",
  "xai POST v1.videos.generations.imageToVideo",
  "youtube GET transcripts",
  "youtube GET videoMetadata",
  "youtube POST videos.insert",
]);

/**
 * What the usual rules describe of a flow: of KIE's chat all, its driver only
 * knows what else to send; of X's token the answers.
 */
const DESCRIBED = {
  "kie POST chat.completions": { request: true, answer: true },
  "x POST createXOAuth.post.v2.oauth2.token": { answer: true },
};

/** Text a request holds only because the probe's clock and options put it there. */
function pinnedConstants(raw) {
  const seconds = Math.floor(raw.fixedNowMs / 1000);
  const iso = new Date(raw.fixedNowMs).toISOString();
  const out = [String(seconds), String(raw.fixedNowMs), iso.slice(0, 10)];
  const primary = raw.probeOptions?.[raw.spec.optionKey];
  for (const value of Object.values(raw.probeOptions ?? {})) {
    if (typeof value !== "string" || value.length < 8) continue;
    if (value === primary) continue;
    out.push(value);
  }
  return out;
}

function holdsPinnedConstant(binding, raw) {
  const text = JSON.stringify(binding);
  return pinnedConstants(raw).some((value) => text.includes(value));
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function splitUrl(url) {
  const at = url.indexOf("?");
  return at === -1 ? [url, ""] : [url.slice(0, at), url.slice(at + 1)];
}

/** Undo `describeValue`'s `{$undefined: true}` so inputs read as called. */
function revive(value) {
  if (Array.isArray(value)) return value.map(revive);
  if (value === null || typeof value !== "object") return value;
  if (value.$undefined === true && Object.keys(value).length === 1) {
    return undefined;
  }
  const out = {};
  for (const [key, item] of Object.entries(value)) {
    const revived = revive(item);
    if (revived !== undefined) out[key] = revived;
  }
  return out;
}

function isEmptyObject(value) {
  return isPlainObject(value) && Object.keys(value).length === 0;
}

/**
 * `normalizeRequest` for an endpoint with declared arguments: a value that
 * is not an object is the first argument, and an argument given under its
 * snake_case alias carries its name.
 */
function declaredBody(declared, body) {
  if (body === undefined) return undefined;
  const out = isPlainObject(body) ? { ...body } : { [declared[0].param]: body };
  for (const { param, alias } of declared) {
    if (alias === undefined || !Object.hasOwn(out, alias)) continue;
    out[param] = out[alias];
    delete out[alias];
  }
  return out;
}

/**
 * The body as the endpoint function receives it. `bindArguments` drops an
 * empty object, and an SDK-gated row always gets an object.
 */
export function cliBody(endpoint, body) {
  const declared = endpoint.callShape?.arguments ?? [];
  if (declared.length > 0) return declaredBody(declared, body);
  const dropped = isEmptyObject(body) ? undefined : body;
  if (endpoint.gate === "sdk") return dropped ?? {};
  return dropped;
}

function reviveProbes(endpoint) {
  for (const probe of endpoint.probes ?? []) {
    if (probe.input) {
      probe.input = {
        positional: revive(probe.input.positional) ?? {},
        body: revive(probe.input.body),
      };
      probe.called = {
        positional: probe.input.positional,
        body: cliBody(endpoint, probe.input.body),
      };
    }
  }
}

function requestProbes(endpoint) {
  return (endpoint.probes ?? []).filter(
    (probe) =>
      isRequestProbe(probe) &&
      !probe.bindError &&
      (probe.requests?.length ?? 0) === 1
  );
}

function contextFor(probe, raw) {
  const options = probe.options ?? {};
  const baseURL = options.baseURL ?? options.baseUrl;
  const { optionKey } = raw.spec;
  return {
    credential: probe.without?.includes(optionKey)
      ? undefined
      : (options[optionKey] ?? CREDENTIAL),
    options,
    ...(baseURL !== undefined ? { baseURL } : {}),
    nowMs: raw.fixedNowMs,
    random: firstPinnedFraction(),
  };
}

function templateOf(endpoint) {
  return endpoint.fullUrl.replace("{query}", "");
}

function placeholdersOf(template) {
  return [...template.matchAll(/\{(\w+)\}/g)].map((match) => match[1]);
}

function templateRegex(template) {
  let source = "^";
  let last = 0;
  const names = [];
  for (const match of template.matchAll(/\{(\w+)\}/g)) {
    source += escapeRegex(template.slice(last, match.index));
    source += "(.*?)";
    names.push(match[1]);
    last = match.index + match[0].length;
  }
  source += `${escapeRegex(template.slice(last))}$`;
  return { regex: new RegExp(source), names };
}

/** The template with a repeated `{name}` numbered: `{param}`, `{param2}`. */
function uniqueTemplate(template) {
  const seen = new Map();
  return template.replace(/\{(\w+)\}/g, (whole, name) => {
    const count = (seen.get(name) ?? 0) + 1;
    seen.set(name, count);
    return count === 1 ? whole : `{${name}${count}}`;
  });
}

/** The `occurrence`-th call-shape entry for a placeholder, else its first. */
function shapeEntry(entries, placeholder, occurrence) {
  const matching = (entries ?? []).filter(
    (entry) => entry.placeholder === placeholder
  );
  return matching[occurrence] ?? matching[0];
}

/** The value a probe's URL holds where the template has `{name}`. */
function valueInUrl(template, name, url) {
  const [templatePath, templateQuery] = splitUrl(template);
  const [urlPath, urlQuery] = splitUrl(url);
  const { regex, names } = templateRegex(templatePath);
  if (names.includes(name)) {
    const match = regex.exec(urlPath);
    return match
      ? decodeURIComponent(match[names.indexOf(name) + 1])
      : undefined;
  }
  const key = parseQuery(templateQuery).find(
    ([, value]) => value === `{${name}}`
  )?.[0];
  const pair = parseQuery(urlQuery).find(([other]) => other === key);
  return pair ? decodeForm(pair[1]) : undefined;
}

/** How a key is written into the URL, as the one with odd characters shows. */
function keyEncoding(endpoint) {
  const probe = requestProbes(endpoint).find(({ name }) => name === "key@odd");
  if (probe === undefined) return "component";
  const [key] = Object.values(probe.options);
  const [{ url }] = probe.requests;
  return ["component", "colons"].find((encode) =>
    url.includes(encodePathValue(key, encode))
  );
}

/** Where each `{placeholder}` of the URL gets its value. */
function inferPathSlots(endpoint, probes, raw) {
  const original = templateOf(endpoint);
  const template = uniqueTemplate(original);
  const shape = endpoint.callShape;
  const slots = {};
  const originals = placeholdersOf(original);
  const uniques = placeholdersOf(template);
  const seen = new Map();
  for (let index = 0; index < originals.length; index++) {
    const name = originals[index];
    const unique = uniques[index];
    const occurrence = seen.get(name) ?? 0;
    seen.set(name, occurrence + 1);
    const positional = shapeEntry(shape?.positional, name, occurrence);
    const field = shapeEntry(shape?.fields, name, occurrence);
    if (positional) {
      slots[unique] = { from: "positional", name: positional.param };
    } else if (field) {
      slots[unique] = { from: "field", path: [field.property] };
    } else {
      // Injected or derived: read the value off a probe that used the default
      // base. The credential is the one value a caller supplies.
      const sample = probes.find((probe) => probe.name !== "base");
      const value = sample
        ? valueInUrl(template, unique, sample.requests[0].url)
        : undefined;
      if (value === undefined) return null;
      slots[unique] =
        value === CREDENTIAL
          ? { from: "credential" }
          : { from: "const", value };
    }
    slots[unique].encode =
      slots[unique].from === "credential" ? keyEncoding(endpoint) : "component";
    const standIn = field
      ? pathStandIn(template, unique, field.property, probes)
      : undefined;
    // A value made from the clock is not a constant; `hints.mjs` has those.
    if (standIn !== undefined && !standIn.includes(String(raw.fixedNowMs))) {
      slots[unique].default = standIn;
    }
  }
  return slots;
}

/** The constant a path carries for a field the request leaves out. */
function pathStandIn(template, name, property, probes) {
  const values = probes
    .filter((probe) => probe.name !== "base")
    .filter((probe) => probe.called?.body?.[property] === undefined)
    .map((probe) => valueInUrl(template, name, probe.requests[0].url))
    .filter((value) => value !== undefined && value !== "undefined");
  const [first] = values;
  return values.length > 0 && values.every((value) => value === first)
    ? first
    : undefined;
}

function parseQuery(text) {
  if (text === "") return [];
  return text.split("&").map((part) => {
    const at = part.indexOf("=");
    return at === -1 ? [part, ""] : [part.slice(0, at), part.slice(at + 1)];
  });
}

function decodeForm(text) {
  return decodeURIComponent(text.replaceAll("+", " "));
}

/** Every `[path, value]` reachable in the body, shallow first. */
function bodyLeaves(body) {
  const out = [];
  if (!isPlainObject(body)) return out;
  for (const [key, value] of Object.entries(body)) out.push([[key], value]);
  for (const [key, value] of Object.entries(body)) {
    if (!isPlainObject(value) || value.$blob) continue;
    for (const [inner, innerValue] of Object.entries(value)) {
      out.push([[key, inner], innerValue]);
    }
  }
  return out;
}

/** The style whose text for a list is `value`, `raw` before decoding. */
function arrayStyle(list, value, raw) {
  if (value === JSON.stringify(list)) return "json";
  if (raw.includes(",")) return "bareCsv";
  if (value === list.map(String).join(",")) return "csv";
  return value === String(list) ? "text" : undefined;
}

/** The decoded query pairs of a probe's request. */
function sentPairs(probe) {
  const [, queryText] = splitUrl(probe.requests[0].url);
  return parseQuery(queryText).map((pair) => pair.map(decodeForm));
}

/**
 * How the fields no slot names are written, read off a request that has one
 * of every kind. Undefined when such fields do not travel.
 */
function restStyle(probes) {
  const probe = probes.find(({ name }) => name === "kinds");
  if (probe === undefined) return undefined;
  const pairs = sentPairs(probe);
  const valuesOf = (key) =>
    pairs.filter(([name]) => name === key).map(([, value]) => value);
  const isSent = (key) => valuesOf(key).length > 0;
  if (!isSent("zz_flag")) return undefined;
  const { zz_list: list } = probe.called.body;
  const isRepeated = valuesOf("zz_list").length > 1;
  const array = isSent("zz_list[]")
    ? "brackets"
    : isRepeated
      ? "repeat"
      : arrayStyle(list, valuesOf("zz_list")[0], "");
  const items = [...valuesOf("zz_list"), ...valuesOf("zz_list[]")];
  const isListOfItems = ["repeat", "brackets"].includes(array);
  return {
    array,
    ...(isSent("zz_null") ? { sendsNull: true } : {}),
    ...(isListOfItems && !items.includes("null") ? { dropsNulls: true } : {}),
    ...(isSent("zz_blank") ? {} : { skipEmpty: true }),
  };
}

/** Probes that show how values are written, not where they come from. */
const STYLE_PROBES = new Set([...ODD_PROBES, "kinds"]);

/** The fields only a probe gives (`EVERY_KIND` in extract.mjs). */
const UNKNOWN_FIELD = /^(zz_(null|flag|object|list|blank|none)|zy_unknown)\b/;

/**
 * Explain the query string of one probe as slots. Returns `null` when a pair
 * has no source the binding language can name.
 */
function inferQuery(probe, consumedByPath, templateKeys) {
  const [, queryText] = splitUrl(probe.requests[0].url);
  const rawPairs = parseQuery(queryText).filter(
    ([key]) => !templateKeys.has(decodeForm(key))
  );
  const pairs = rawPairs.map(([key, value]) => [
    decodeForm(key),
    decodeForm(value),
  ]);
  const body = probe.called?.body;
  const leaves = bodyLeaves(body);
  const slots = [];
  let rest = null;
  const used = new Set();

  for (let index = 0; index < pairs.length; index++) {
    const [key, value] = pairs[index];
    if (key === "zz_extra") {
      rest = { from: [], position: slots.length === 0 ? "start" : "end" };
      continue;
    }
    if (slots.some((slot) => slot.name === key && slot.array === "repeat")) {
      continue;
    }
    const deep = /^([^[\]]+)\[([^[\]]+)\]$/.exec(key);
    if (deep && isPlainObject(getPath(body, [deep[1]]))) {
      if (!slots.some((slot) => slot.name === deep[1])) {
        slots.push({ name: deep[1], path: [deep[1]], array: "deep" });
      }
      continue;
    }
    if (key.endsWith("[]")) {
      const base = key.slice(0, -2);
      if (
        slots.some((slot) => slot.name === base && slot.array === "brackets")
      ) {
        continue;
      }
    }
    // The same key, then anything else carrying the same value.
    const ordered = [
      ...leaves.filter(([leafPath]) => leafPath[leafPath.length - 1] === key),
      ...leaves.filter(([leafPath]) => leafPath[leafPath.length - 1] !== key),
    ];
    let found = null;
    for (const [leafPath, leaf] of ordered) {
      const id = leafPath.join(".");
      if (used.has(id) || leaf === undefined || leaf === null) continue;
      if (consumedByPath.has(id)) continue;
      if (Array.isArray(leaf)) {
        const style = arrayStyle(leaf, value, rawPairs[index][1]);
        if (style) {
          found = { name: key, path: leafPath, array: style };
          break;
        }
        if (leaf.length === 0 || textOf(leaf[0]) !== value) continue;
        if (key.endsWith("[]")) {
          const name = key.slice(0, -2);
          found = { name, path: leafPath, array: "brackets" };
          break;
        }
        const repeats = pairs.filter(([other]) => other === key).length;
        if (repeats === leaf.length) {
          found = { name: key, path: leafPath, array: "repeat" };
          break;
        }
        continue;
      }
      if (textOf(leaf) === value) {
        found = { name: key, path: leafPath };
        break;
      }
    }
    if (found) {
      used.add(found.path.join("."));
      slots.push(found);
      continue;
    }
    if (value === "undefined") {
      slots.push({ name: key, path: [key], always: true });
      continue;
    }
    slots.push({
      name: key,
      value: value.replaceAll(CREDENTIAL, "{credential}"),
    });
  }
  return { slots, rest, rawPairs };
}

/**
 * The query slots of every probe together, the richest probe's first. A list
 * endpoint sends its filters only without an id, so no one probe has all.
 */
function unionQuery(probes, first, consumedByPath, templateKeys) {
  const slots = [...first.slots];
  let rest = first.rest;
  for (const probe of probes) {
    const [kind] = probe.name.split("@");
    if (kind === "base" || STYLE_PROBES.has(kind)) continue;
    const found = inferQuery(probe, consumedByPath, templateKeys);
    rest ??= found.rest;
    for (const slot of found.slots) {
      const known = slots.findIndex((entry) => entry.name === slot.name);
      if (known === -1) slots.push(slot);
      // A value one probe can only call constant, another finds in a field.
      else if (slots[known].value !== undefined && slot.path) {
        slots[known] = slot;
      }
      // A field one probe sends as text, another as a list.
      else if (slots[known].array === undefined && slot.array !== undefined) {
        slots[known] = { ...slots[known], array: slot.array };
      }
    }
  }
  return { slots, rest };
}

/** The value a probe's URL carries for a slot, or undefined. */
function sentValue(probe, name) {
  const [, queryText] = splitUrl(probe.requests[0].url);
  const pair = parseQuery(queryText)
    .map(([key, value]) => [decodeForm(key), decodeForm(value)])
    .find(([key]) => key === name || key.startsWith(`${name}[`));
  return pair?.[1];
}

/** Falsy, and not `null`, which has a rule of its own (`sendsNull`). */
function isFalsy(value) {
  return value === false || value === 0 || value === "";
}

/** `sendsNull` for a field that some probe gave as `null` and saw go out. */
function nullRule(rows) {
  const isSent = rows.some((row) => row.given === null && row.sent === "null");
  return isSent ? { sendsNull: true } : {};
}

/**
 * A field that does not travel as itself: one constant whatever is given
 * (`unzip=true`), or a boolean as `1` and `0`.
 */
function switchedValue(seen) {
  const rows = seen.filter(
    (row) => row.given !== undefined && row.sent !== undefined
  );
  if (rows.length === 0) return undefined;
  if (rows.every((row) => textOf(row.given) === row.sent)) return undefined;
  const isBoolean = (row) => typeof row.given === "boolean";
  const asFlag = rows.every((row) =>
    isBoolean(row)
      ? row.sent === (row.given ? "1" : "0")
      : row.sent === textOf(row.given)
  );
  if (asFlag && rows.some((row) => row.given === false)) return { map: "flag" };
  const [first] = rows;
  const oneConstant =
    rows.some((row) => !Array.isArray(row.given)) &&
    rows.every((row) => row.sent === first.sent) &&
    !Array.isArray(first.given);
  return oneConstant ? { value: first.sent } : undefined;
}

/** The styles that write nothing for an empty list. */
const LEAVES_EMPTY_OUT = new Set(["repeat", "brackets", "csv", "bareCsv"]);

/** Every value a probe's URL carries for a slot. */
function sentValues(probe, { name, array }) {
  const key = array === "brackets" ? `${name}[]` : name;
  return sentPairs(probe)
    .filter(([other]) => other === key)
    .map(([, value]) => value);
}

/** How a list goes out that is given where a plain value belongs. */
function strayListStyle(slot, probes) {
  const probe = probes.find(({ name }) => name === "lists");
  const given = getPath(probe?.called?.body, slot.path);
  if (!Array.isArray(given)) return {};
  const array = "brackets";
  if (sentValues(probe, { ...slot, array }).length > 0) return { array };
  const sent = sentValues(probe, slot);
  if (sent.length !== 1) return {};
  const style = arrayStyle(given, sent[0], "");
  return style === undefined ? {} : { array: style === "csv" ? "text" : style };
}

/** What the probes with an empty list or a hole in it say of a list's slot. */
function listStyle(slot, probes) {
  if (slot.path === undefined) return {};
  if (slot.array === undefined) return strayListStyle(slot, probes);
  const rows = probes
    .map((probe) => ({
      given: getPath(probe.called?.body, slot.path),
      sent: sentValues(probe, slot),
    }))
    .filter(({ given }) => Array.isArray(given));
  if (slot.array === "csv") {
    const isText = ({ given, sent }) => sent[0] === textOf(given);
    const seen = rows.filter(({ sent }) => sent.length > 0);
    return seen.every(isText) ? { array: "text" } : {};
  }
  const holed = rows.filter(
    ({ given, sent }) => given.includes(null) && sent.length > 0
  );
  const isDropped = holed.some(({ sent }) => !sent.includes("null"));
  const isOfItems = ["repeat", "brackets"].includes(slot.array);
  return isOfItems && isDropped ? { dropsNulls: true } : {};
}

/**
 * The condition a slot is sent under, read off the probes: a constant that
 * comes with a field, a value left out when falsy, the text `undefined` for
 * a missing field, a filter that an id switches off.
 */
function conditional(slot, probes, optionalParams) {
  const path = slot.path ?? [slot.name];
  const seen = probes.map((probe) => ({
    given: getPath(probe.called?.body, path),
    sent: sentValue(probe, slot.name),
    positional: probe.called?.positional ?? {},
  }));
  const out = { ...slot, ...nullRule(seen), ...listStyle(slot, probes) };
  if (seen.some((row) => row.given === undefined && row.sent === "undefined")) {
    out.always = true;
    delete out.sendsNull;
    // `params ? buildQuery(params) : ""`: nothing without a request object.
    const silent = probes.some(
      (probe, index) =>
        probe.called?.body === undefined && seen[index].sent === undefined
    );
    if (silent) out.when = { path: [] };
    return out;
  }
  const switched = switchedValue(seen);
  if (switched !== undefined) Object.assign(out, switched, { path });
  if (switched?.value !== undefined) delete out.path;
  const isFlag = out.value !== undefined;
  const comesWithField =
    seen.some((row) => row.given !== undefined && row.sent !== undefined) &&
    seen.every((row) => row.given !== undefined || row.sent === undefined);
  const isLeftOut = (test) =>
    seen.some((row) => test(row.given) && row.sent === undefined);
  const isEmptyList = (given) => Array.isArray(given) && given.length === 0;
  if (isFlag && comesWithField) {
    out.when = { path };
  } else if (isLeftOut(isEmptyList) && !LEAVES_EMPTY_OUT.has(out.array)) {
    // `if (fields?.length)`
    out.when = { path, is: "filled" };
  } else if (!isFlag && isLeftOut(isFalsy)) {
    out.when = { path };
  }
  const switchedOffBy = optionalParams.find((param) =>
    seen.some(
      (row) =>
        row.positional[param] !== undefined &&
        row.given !== undefined &&
        !isFalsy(row.given) &&
        row.sent === undefined
    )
  );
  if (switchedOffBy !== undefined) out.without = switchedOffBy;
  return out;
}

/** The query with every slot's condition, from what the probes show. */
function conditionalQuery(query, probes, endpoint) {
  const optionalParams = (endpoint.callShape?.positional ?? [])
    .filter((entry) => entry.optional)
    .map((entry) => entry.param);
  const listed = probes.filter((probe) => probe.name !== "base");
  const slots = query.slots.map((slot) =>
    conditional(slot, listed, optionalParams)
  );
  const without = slots.find((slot) => slot.without)?.without;
  if (!query.rest) return { slots, rest: query.rest };
  const rest = { ...query.rest };
  if (without !== undefined) rest.without = without;
  if (skipsEmptyText(listed)) rest.skipEmpty = true;
  return { slots, rest };
}

/** Whether some field given as "" is left out of the query. */
function skipsEmptyText(probes) {
  return probes.some((probe) =>
    Object.entries(probe.called?.body ?? {}).some(
      ([key, value]) =>
        value === "" &&
        sentValue(probe, key) === undefined &&
        probes.some((other) => sentValue(other, key) !== undefined)
    )
  );
}

/** Header slots with the condition `if (req.x) headers[name] = …` shows. */
function conditionalHeaders(headers, probes) {
  const listed = probes.filter((probe) => probe.name !== "base");
  return headers.map((slot) => {
    if (slot.path === undefined) return slot;
    const rows = listed.map((probe) => ({
      given: getPath(probe.called?.body, slot.path),
      sent: probe.requests[0].headers.find(([name]) => name === slot.name)?.[1],
    }));
    if (rows.some((row) => isFalsy(row.given) && row.sent === undefined)) {
      return { ...slot, when: { path: slot.path } };
    }
    // What a missing field is sent as: the text `undefined`, or a constant.
    const standIn = rows.find(
      (row) => row.given === undefined && row.sent !== undefined
    )?.sent;
    if (standIn === undefined) return { ...slot, ...nullRule(rows) };
    return standIn === "undefined"
      ? { ...slot, always: true }
      : { ...slot, default: standIn, ...nullRule(rows) };
  });
}

function detectQueryEncoding(probes) {
  for (const probe of probes) {
    const [, queryText] = splitUrl(probe.requests[0].url);
    if (queryText.includes("%20")) return "component";
    if (queryText.includes("+")) return "form";
  }
  return "form";
}

/** Whether a header goes with the JSON bodies and with nothing else. */
function isJsonOnly(name, value, probes) {
  return probes.every((probe) => {
    const [request] = probe.requests;
    const sent = request.headers.find(([other]) => other === name)?.[1];
    return request.body.kind === "text" ? sent === value : sent !== value;
  });
}

function inferHeaders(probes, rich) {
  const body = rich.called?.body;
  const leaves = bodyLeaves(body);
  const slots = [];
  const bodiless = probes.filter(
    (probe) => probe.requests[0].body.kind === "none"
  );
  for (const [name, value] of rich.requests[0].headers) {
    if (value.includes(CREDENTIAL)) {
      slots.push({ name, value: value.replaceAll(CREDENTIAL, "{credential}") });
      continue;
    }
    const everywhere = probes.every((probe) =>
      probe.requests[0].headers.some(
        ([otherName, otherValue]) => otherName === name && otherValue === value
      )
    );
    if (everywhere) {
      slots.push({ name, value });
      continue;
    }
    const source = leaves.find(([, leaf]) => {
      if (leaf === undefined || leaf === null) return false;
      if (Array.isArray(leaf)) return leaf.map(String).join(",") === value;
      return !isPlainObject(leaf) && String(leaf) === value;
    });
    if (source) {
      slots.push({ name, path: source[0] });
      continue;
    }
    // A constant that only appears with a body: content-type, most often.
    const withBody = probes.filter(
      (probe) => probe.requests[0].body.kind !== "none"
    );
    const onEveryBody =
      withBody.length > 0 &&
      withBody.every((probe) =>
        probe.requests[0].headers.some(
          ([otherName, otherValue]) =>
            otherName === name && otherValue === value
        )
      );
    const neverBodiless = bodiless.every(
      (probe) => !probe.requests[0].headers.some(([other]) => other === name)
    );
    if (onEveryBody && neverBodiless) {
      slots.push({ name, value, ifBody: true });
      continue;
    }
    if (isJsonOnly(name, value, probes)) {
      slots.push({ name, value, ifJson: true });
      continue;
    }
    slots.push({ name, value });
  }
  return slots;
}

function tryParseJson(text) {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

function sameJson(a, b) {
  return jsonText(a) === jsonText(b);
}

/** Sent keys the caller did not give, split by where they sit. */
function jsonExtras(probe, from) {
  const parsed = tryParseJson(probe.requests[0].body.text ?? "");
  if (!parsed.ok || !isPlainObject(parsed.value)) return null;
  const source = getPath(probe.called?.body, from);
  const sent = parsed.value;
  const sentKeys = Object.keys(sent);
  const given = isPlainObject(source) ? source : {};
  const shared = sentKeys.filter(
    (key) => key in given && sameJson(given[key], sent[key])
  );
  const firstShared = sentKeys.findIndex((key) => shared.includes(key));
  const pre = {};
  const post = {};
  for (const key of sentKeys) {
    if (shared.includes(key)) continue;
    const index = sentKeys.indexOf(key);
    if (firstShared === -1 || index < firstShared) pre[key] = sent[key];
    else post[key] = sent[key];
  }
  const missing = Object.keys(given).filter((key) => !shared.includes(key));
  return { pre, post, shared, missing, sent };
}

function jsonBodyCandidates(rich, probes) {
  const body = rich.called?.body;
  const text = rich.requests[0].body.text;
  const parsed = tryParseJson(text);
  if (!parsed.ok) return [];
  const sent = parsed.value;
  const candidates = [];
  const jsonProbes = probes.filter(
    (probe) => probe.requests[0].body.kind === "text"
  );
  const absentProbe = probes.find((probe) => probe.called?.body === undefined);
  const absent =
    absentProbe && absentProbe.requests[0].body.kind !== "none"
      ? "own"
      : "none";

  const sources = [[[], body]];
  if (isPlainObject(body)) {
    for (const [key, value] of Object.entries(body))
      sources.push([[key], value]);
  }
  for (const [from, source] of sources) {
    if (source === undefined) continue;
    if (!isPlainObject(source) || !isPlainObject(sent)) {
      if (sameJson(source, sent)) {
        candidates.push({ kind: "json", from, absent });
        const orSelf = selfWithout(from, jsonProbes);
        if (orSelf) candidates.push({ kind: "json", from, absent, orSelf });
      }
      continue;
    }
    const rich0 = jsonExtras(rich, from);
    if (
      rich0.shared.length === 0 &&
      Object.keys(sent).length > 0 &&
      Object.keys(source).length > 0
    ) {
      continue;
    }
    // Defaults show up where a probe left the key out: union them.
    const pre = { ...rich0.pre };
    const post = { ...rich0.post };
    for (const probe of jsonProbes) {
      const extras = jsonExtras(probe, from);
      if (!extras) continue;
      for (const [key, value] of Object.entries(extras.pre)) {
        if (!(key in pre) && !(key in post)) pre[key] = value;
      }
      for (const [key, value] of Object.entries(extras.post)) {
        if (!(key in pre) && !(key in post)) post[key] = value;
      }
    }
    const base = { kind: "json", from, absent };
    const withPre = Object.keys(pre).length > 0 ? { pre } : {};
    const withPost = Object.keys(post).length > 0 ? { post } : {};
    const omit = rich0.missing.length > 0 ? { omit: rich0.missing } : {};
    const emptyNone = probes.some(
      (probe) =>
        probe.requests[0].body.kind === "none" &&
        isPlainObject(getPath(probe.called?.body, from))
    );
    const variants = [
      { ...base, ...withPre, ...withPost, ...omit },
      { ...base, ...withPre, ...withPost, pick: rich0.shared },
      { ...base, ...omit, ...withPost },
      { ...base, ...omit },
    ];
    for (const variant of variants) {
      candidates.push(variant);
      if (emptyNone) candidates.push({ ...variant, empty: "none" });
    }
  }
  const fields = fieldByField(body, sent, jsonProbes);
  if (fields) candidates.push({ kind: "json", fields });
  return candidates;
}

/**
 * What a request without its `body` field sends instead: its other fields,
 * less the ones that never travel. Undefined when no probe shows it.
 */
function selfWithout(from, jsonProbes) {
  const probe = jsonProbes.find(
    (candidate) => candidate.name === `drop@${from.join(".")}`
  );
  const sent = tryParseJson(probe?.requests[0].body.text ?? "").value;
  if (!isPlainObject(sent)) return undefined;
  const given = Object.keys(probe.called?.body ?? {});
  return { omit: given.filter((key) => !(key in sent)) };
}

/** An object literal: every field under its own name, some only if truthy. */
function fieldByField(body, sent, jsonProbes) {
  if (!isPlainObject(body) || !isPlainObject(sent)) return undefined;
  const names = Object.keys(sent);
  if (!names.every((name) => sameJson(body[name], sent[name])))
    return undefined;
  return names.map((name) => {
    const leftOut = jsonProbes.some((probe) => {
      const other = tryParseJson(probe.requests[0].body.text).value;
      return (
        isFalsy(probe.called?.body?.[name]) &&
        isPlainObject(other) &&
        !(name in other)
      );
    });
    const slot = { name, path: [name] };
    return leftOut ? { ...slot, when: { path: [name] } } : slot;
  });
}

/** The blob a probe gave for the part sourced at `leafPath`. */
function blobAt(probe, leafPath, sha256) {
  const leaf = getPath(probe.called?.body, leafPath);
  const items = Array.isArray(leaf) ? leaf : [leaf];
  return items.find(
    (item) => isPlainObject(item) && item.$blob && item.$blob.sha256 === sha256
  )?.$blob;
}

/**
 * How a file part is named when not after the blob itself: a request field
 * (`path`), then the blob's own name (`keep`) or a constant (`default`).
 */
function filenameRule(part, leafPath, rich, probes) {
  const own = blobAt(rich, leafPath, part.file.sha256);
  if (!own || own.filename === part.file.filename) return undefined;
  const named = bodyLeaves(rich.called?.body).find(
    ([, leaf]) => typeof leaf === "string" && leaf === part.file.filename
  );
  const rule = named ? { path: named[0] } : { default: part.file.filename };
  for (const probe of probes) {
    const sent = probe.requests[0].body;
    if (sent.kind !== "multipart") continue;
    if (rule.path && getPath(probe.called?.body, rule.path) !== undefined) {
      continue;
    }
    const file = sent.parts.find(
      (other) => other.name === part.name && other.file
    )?.file;
    const given = file ? blobAt(probe, leafPath, file.sha256) : undefined;
    if (!given) continue;
    if (file.filename === given.filename) rule.keep = true;
    else rule.default = file.filename;
  }
  return rule;
}

/** How a form sends a field that holds a list, in the probe that shows it. */
function listRule(part, probes) {
  for (const probe of probes) {
    const given = getPath(probe.called?.body, part.path);
    if (!Array.isArray(given) || given.length < 2) continue;
    const parts = probe.requests[0].body.parts ?? [];
    const sent = parts.filter(({ name }) => name === part.name);
    if (sent.length === given.length) return { each: true };
    const bracketed = parts.filter(({ name }) => name === `${part.name}[]`);
    if (bracketed.length === given.length) {
      return { each: true, brackets: true };
    }
    if (sent.length !== 1) continue;
    if (sent[0].value === jsonText(given)) return { jsonList: true };
    if (sent[0].value === textOf(given)) return { join: "," };
  }
  return {};
}

function multipartCandidate(rich, probes) {
  const body = rich.called?.body;
  const leaves = bodyLeaves(body);
  const parts = [];
  const seen = new Set();
  for (const part of rich.requests[0].body.parts) {
    if (seen.has(part.name)) continue;
    let source;
    if (part.file) {
      source = leaves.find(([, leaf]) => {
        if (isPlainObject(leaf) && leaf.$blob) {
          return leaf.$blob.sha256 === part.file.sha256;
        }
        return (
          Array.isArray(leaf) &&
          leaf.some(
            (item) =>
              isPlainObject(item) &&
              item.$blob &&
              item.$blob.sha256 === part.file.sha256
          )
        );
      });
    } else {
      const ordered = [
        ...leaves.filter(
          ([leafPath]) => leafPath[leafPath.length - 1] === part.name
        ),
        ...leaves.filter(
          ([leafPath]) => leafPath[leafPath.length - 1] !== part.name
        ),
      ];
      source = ordered.find(([, leaf]) => {
        if (leaf === undefined || leaf === null) return false;
        if (Array.isArray(leaf)) {
          return (
            jsonText(leaf) === part.value ||
            (leaf.length > 0 && textOf(leaf[0]) === part.value)
          );
        }
        if (isPlainObject(leaf)) return jsonText(leaf) === part.value;
        return textOf(leaf) === part.value;
      });
    }
    seen.add(part.name);
    if (!source) {
      if (part.file) return null;
      parts.push({ name: part.name, value: part.value });
      continue;
    }
    const [leafPath, leaf] = source;
    const slot = { name: part.name, path: leafPath };
    const filename = part.file
      ? filenameRule(part, leafPath, rich, probes)
      : undefined;
    if (filename) slot.filename = filename;
    if (Array.isArray(leaf)) {
      if (!part.file && jsonText(leaf) === part.value) slot.jsonList = true;
      else slot.each = true;
    } else if (isPlainObject(leaf) && !leaf.$blob) slot.json = true;
    else Object.assign(slot, listRule(slot, probes));
    parts.push(slot);
  }
  return { kind: "multipart", parts };
}

/** Whether a text given for a list is sent one character at a time. */
function iteratesText(part, forms) {
  return forms.some((probe) => {
    const given = getPath(probe.called?.body, part.path);
    const sent = probe.requests[0].body.parts.filter(
      ({ name }) => name === part.name
    );
    return typeof given === "string" && sent.length > 1;
  });
}

/**
 * Parts with what the probes show of a missing or falsy field: left out, or
 * sent as the text `undefined`.
 */
function conditionalParts(parts, probes) {
  const forms = probes.filter(
    (probe) => probe.requests[0].body.kind === "multipart"
  );
  return parts.map((given) => {
    if (given.path === undefined) return given;
    const part = iteratesText(given, forms)
      ? { ...given, iterates: true }
      : given;
    const rows = forms.map((probe) => ({
      given: getPath(probe.called?.body, part.path),
      sent: probe.requests[0].body.parts.find(
        (other) =>
          other.name === part.name ||
          (part.brackets && other.name === `${part.name}[]`)
      ),
    }));
    const always = rows.some(
      (row) => row.given === undefined && row.sent?.value === "undefined"
    );
    if (always) return { ...part, always: true };
    const texts = rows.map(({ given, sent }) => ({ given, sent: sent?.value }));
    const isJson = texts.some(
      ({ given, sent }) =>
        isPlainObject(given) && !given.$blob && sent === jsonText(given)
    );
    const named = { ...part, ...nullRule(texts) };
    if (isJson) {
      named.json = true;
      delete named.jsonList;
    }
    const leftOut = rows.some((row) => isFalsy(row.given) && !row.sent);
    return leftOut ? { ...named, when: { path: part.path } } : named;
  });
}

/** Whether even a list the function does not know becomes a part per item. */
function splitsEveryList(probes) {
  const probe = probes.find(({ name }) => name === "kinds");
  const parts = probe?.requests[0].body.parts ?? [];
  return parts.filter(({ name }) => name === "zz_list").length > 1;
}

/**
 * The other ways to say the same form: parts left out when falsy, and the
 * request's own fields looped over (`Object.entries(req)`), whole or after
 * the lists a function writes by itself.
 */
function multipartVariants(candidate, rich, probes) {
  const own = candidate.parts.filter((part) => part.path?.length === 1);
  const constants = candidate.parts.filter((part) => part.path === undefined);
  const lists = conditionalParts(own, probes).filter((part) => part.each);
  const each = lists.map((part) => part.name);
  const sent = new Set(rich.requests[0].body.parts.map((part) => part.name));
  const skip = Object.keys(rich.called?.body ?? {}).filter(
    (key) => !sent.has(key)
  );
  const rest = {
    position: "end",
    ...(each.length > 0 ? { each } : {}),
    ...(skip.length > 0 ? { skip } : {}),
  };
  const withoutEach = { ...rest };
  delete withoutEach.each;
  const variants = [
    { kind: "multipart", parts: conditionalParts(candidate.parts, probes) },
  ];
  if (splitsEveryList(probes)) {
    const every = { position: "end", everyList: true };
    variants.push({ kind: "multipart", parts: [], rest: every });
  }
  if (own.length + constants.length !== candidate.parts.length) return variants;
  variants.push(
    { kind: "multipart", parts: constants, rest },
    { kind: "multipart", parts: [...constants, ...lists], rest: withoutEach },
    {
      kind: "multipart",
      parts: [...constants, ...lists],
      rest: { ...withoutEach, position: "start" },
    }
  );
  return variants;
}

function bodyCandidates(rich, probes) {
  const sent = rich.requests[0].body;
  if (sent.kind === "none") {
    // A request that sends nothing here may still send JSON elsewhere.
    const other = probes.find(
      (probe) => probe.requests[0].body.kind === "text"
    );
    if (other) return jsonBodyCandidates(other, probes);
    return [{ kind: "none" }];
  }
  if (sent.kind === "text") {
    const json = jsonBodyCandidates(rich, probes);
    const everywhere = probes.every(
      (probe) =>
        probe.requests[0].body.kind === "text" &&
        probe.requests[0].body.text === sent.text
    );
    if (everywhere) json.push({ kind: "const", text: sent.text });
    // JSON, or a form once the request holds a file.
    const isFormElsewhere = probes.some(
      (probe) => probe.requests[0].body.kind === "multipart"
    );
    if (isFormElsewhere) {
      return json.map((candidate) => ({ ...candidate, files: "attach" }));
    }
    if (json.length > 0) return json;
    const leaves = bodyLeaves(rich.called?.body);
    const source = leaves.find(([, leaf]) => leaf === sent.text);
    if (source) return [{ kind: "text", from: source[0] }];
    if (rich.called?.body === sent.text) return [{ kind: "text", from: [] }];
    return [];
  }
  if (sent.kind === "multipart") {
    const candidate = multipartCandidate(rich, probes);
    return candidate
      ? [candidate, ...multipartVariants(candidate, rich, probes)]
      : [];
  }
  if (sent.kind === "bytes") {
    const leaves = bodyLeaves(rich.called?.body);
    const source = leaves.find(
      ([, leaf]) =>
        isPlainObject(leaf) &&
        leaf.$blob &&
        leaf.$blob.sha256 === sent.bytes.sha256
    );
    if (source) return [{ kind: "bytes", from: source[0] }];
    return [];
  }
  return [];
}

function verify(binding, probes, raw) {
  const failures = [];
  for (const probe of probes) {
    let built;
    try {
      built = buildRequest(binding, probe.called, contextFor(probe, raw));
    } catch (error) {
      failures.push(`${probe.name}: builder threw ${error.message}`);
      continue;
    }
    const diff = diffRequest(probe.requests[0], built, probe.called);
    if (diff) failures.push(`${probe.name}: ${diff}`);
  }
  return failures;
}

function richestProbe(probes) {
  const order = [
    "read",
    "full",
    "full@file",
    "example",
    "read.min",
    "min",
    "min@file",
  ];
  for (const name of order) {
    const probe = probes.find((candidate) => candidate.name === name);
    if (probe) return probe;
  }
  return probes[0];
}

function renderTemplate(template, slots, input) {
  return template.replace(/\{(\w+)\}/g, (whole, name) => {
    const slot = slots[name];
    if (!slot) return whole;
    let value;
    if (slot.from === "positional") value = input.positional?.[slot.name];
    else if (slot.from === "field") value = getPath(input.body, slot.path);
    else if (slot.from === "credential") value = CREDENTIAL;
    else value = slot.value;
    return encodePathValue(value, slot.encode);
  });
}

/**
 * How a base-URL override changes the URL: `{ base, baseMode }`, where `base`
 * is how many characters of the template the override replaces, and
 * `baseMode` is `concat` (override + rest) or `origin` (the override's origin
 * + rest, as `new URL(path, base)` resolves an absolute path).
 */
function inferBase(template, probes, slots, name = "base") {
  const probe = probes.find((candidate) => candidate.name === name);
  if (!probe) return undefined;
  const [actual] = splitUrl(probe.requests[0].url);
  const override = Object.values(probe.options).find((value) =>
    URL.canParse(value)
  );
  const origin = new URL(override).origin;
  const modes = [
    ["concat", override],
    ["origin", origin],
  ];
  // A query string in the template is not part of what an override replaces.
  const [templatePath] = splitUrl(template);
  for (const [mode, prefix] of modes) {
    if (!actual.startsWith(prefix)) continue;
    const suffix = actual.slice(prefix.length);
    for (let index = 0; index <= templatePath.length; index++) {
      // Never split a `{placeholder}` in two.
      const open = templatePath.lastIndexOf("{", index - 1);
      if (open !== -1 && templatePath.indexOf("}", open) >= index) continue;
      const rendered = renderTemplate(
        templatePath.slice(index),
        slots,
        probe.called
      );
      if (rendered === suffix) return { base: index, baseMode: mode };
    }
  }
  return undefined;
}

/** How a provider may treat the end of a base URL it is given. */
const BASE_SPELLINGS = [
  { baseKeepsSlash: true },
  { baseDrops: "/v1" },
  { baseKeepsSlash: true, baseDrops: "/v1" },
];

/** The same, where the base URL may have a place for the key as well. */
function baseSpellings({ path = {} }) {
  const keyed = Object.keys(path).filter(
    (name) => path[name].from === "credential"
  );
  const filled = keyed.flatMap((baseFills) =>
    [{}, ...BASE_SPELLINGS].map((spelling) => ({ ...spelling, baseFills }))
  );
  return [...BASE_SPELLINGS, ...filled];
}

/** `binding` with the base URL treatment that explains its last failures. */
function withBaseSpelling(binding, probes, raw, failures) {
  if (!failures.every((failure) => failure.startsWith("base@"))) return null;
  return baseSpellings(binding)
    .map((spelling) => ({ ...binding, ...spelling }))
    .find((candidate) => verify(candidate, probes, raw).length === 0);
}

/** The header changes an option makes: what it sets, and what goes away. */
function headerEffects(plain, changed, value) {
  const before = new Map(plain.headers);
  const after = new Map(changed.headers);
  const headers = [...after]
    .filter(([name, text]) => before.get(name) !== text)
    .map(([name, text]) => ({
      name,
      value: text.replaceAll(value, "{option}"),
    }));
  const drops = [...before.keys()].filter((name) => !after.has(name));
  return {
    ...(headers.length > 0 ? { headers } : {}),
    ...(drops.length > 0 ? { drops } : {}),
  };
}

/**
 * The rule for each client option that changes this endpoint's request, and
 * the names of those no rule explains.
 */
function inferOptions(binding, endpoint, raw) {
  const rules = [];
  const unexplained = [];
  const plain = requestProbes(endpoint);
  for (const probe of endpoint.probes ?? []) {
    if (!isOptionProbe(probe.name) || probe.requests?.length !== 1) continue;
    const name = probe.name.slice("option@".length);
    const { [name]: value, ...shared } = probe.options;
    const usual = plain.find(
      (candidate) =>
        sameJson(candidate.input, probe.input) &&
        sameJson(candidate.options ?? {}, shared)
    );
    const rule = {
      name,
      ...(usual
        ? headerEffects(usual.requests[0], probe.requests[0], String(value))
        : {}),
    };
    const isMoved = usual?.requests[0].url !== probe.requests[0].url;
    if (isMoved && /^https:/.test(value)) {
      const place = inferBase(
        binding.url,
        [probe],
        binding.path ?? {},
        probe.name
      );
      Object.assign(rule, place);
    }
    const candidate = { ...binding, options: [rule] };
    if (verify(candidate, [probe], raw).length === 0) rules.push(rule);
    else unexplained.push(name);
  }
  const pairs = endpoint.probes.filter(({ name }) => name.startsWith("pair@"));
  const ordered = inOrder(rules, (candidate) =>
    verify({ ...binding, options: candidate }, pairs, raw)
  );
  return {
    rules: ordered.rules,
    unexplained: [...unexplained, ...ordered.failures],
  };
}

/**
 * The rules in an order that gets every pair of options right: of two that
 * move an endpoint the first counts. One that loses to another moves behind
 * it until nothing is wrong.
 */
function inOrder(rules, failuresOf) {
  let best = { rules, failures: failuresOf(rules) };
  for (const [from, to] of swapsOf(rules.length)) {
    if (best.failures.length === 0) break;
    const swapped = [...best.rules];
    [swapped[from], swapped[to]] = [swapped[to], swapped[from]];
    const failures = failuresOf(swapped);
    if (failures.length < best.failures.length) {
      best = { rules: swapped, failures };
    }
  }
  return best;
}

/** Every two places of a list, round after round. */
function swapsOf(length) {
  const places = Array.from({ length }, (_, place) => place);
  const once = places.flatMap((from) =>
    places.slice(from + 1).map((to) => [from, to])
  );
  return places.flatMap(() => once);
}

/** The path and append slots with one choice of encodings filled in. */
function encoded(slots, append, names, choice) {
  const path = structuredClone(slots);
  const appended = structuredClone(append);
  choice.forEach((encode, index) => {
    if (index < names.length) path[names[index]].encode = encode;
    else appended[index - names.length].encode = encode;
  });
  return { path, append: appended };
}

/** The ways a list may be written where no request shows it. */
const QUERY_LISTS = ["repeat", "csv", "json", "brackets"];

/**
 * How one package writes every query and body, whatever the probes show of it.
 * simplefunctions.ts: `addQueryParam` for each pair; `queryFromRequest` or
 * `queryFromExplicitQuery` for a query, `bodyFromRequest` for a body.
 */
const HOUSE_STYLES = {
  simplefunctions: {
    style: { array: "text", sendsNull: true, skipEmpty: true },
    rests: [
      { from: [], own: "query", skip: ["body", "query"] },
      { from: [], own: "query", ownOnly: true },
    ],
    body: (omitted) => ({
      kind: "json",
      from: ["body"],
      orSelf: { omit: ["query", ...omitted] },
    }),
  },
};

/** The bodies to try: the house style's, then what the probes suggest. */
function bodiesOf(endpoint, slots, candidates) {
  const style = HOUSE_STYLES[endpoint.provider];
  const isPlain = candidates.some(({ kind }) => kind === "none");
  if (style === undefined || isPlain) return candidates;
  const inPath = Object.values(slots).flatMap((slot) =>
    slot.from === "field" ? slot.path : []
  );
  const own = [inPath, []].map(style.body);
  return [...own, ...candidates];
}

/** The queries to try, in the house style when there is one. */
function queriesOf(endpoint, options, probes) {
  const style = HOUSE_STYLES[endpoint.provider];
  const isSent = probes.some(({ requests }) => requests[0].url.includes("?"));
  if (style === undefined || !isSent) return options;
  const styled = options
    .filter(({ rest }) => !rest)
    .map(({ slots }) => ({
      slots: slots.map((slot) =>
        slot.path ? { ...slot, ...style.style } : slot
      ),
      rest: null,
    }));
  const own = style.rests.map((rest) => ({
    slots: [],
    rest: { ...rest, ...style.style },
  }));
  return [...own, ...styled, ...options];
}

/** A field sent under its own name whenever the request has it. */
function isPlainSlot(slot) {
  const plain = new Set([
    "name",
    "path",
    "array",
    "without",
    "sendsNull",
    "dropsNulls",
  ]);
  return (
    slot.path?.length === 1 &&
    slot.path[0] === slot.name &&
    Object.keys(slot).every((key) => plain.has(key))
  );
}

/** Fields some list request held and no request sent. */
function neverSent(probes, isList) {
  const sent = new Set();
  const held = new Set();
  for (const probe of probes.filter(isList)) {
    const url = new URL(probe.requests[0].url);
    for (const key of url.searchParams.keys()) sent.add(key);
    for (const key of Object.keys(probe.called?.body ?? {})) held.add(key);
  }
  return [...held].filter((key) => !sent.has(key) && !UNKNOWN_FIELD.test(key));
}

/**
 * The same query written in the request's own key order, for a function that
 * hands its request over whole: its plain slots become the rest. Slots that
 * do more than that stay, before or after.
 */
function inRequestOrder(query, probes, endpoint) {
  if (query.rest || !query.slots.some(isPlainSlot)) return [];
  const without = (endpoint.callShape?.positional ?? []).find(
    (entry) => entry.optional
  )?.param;
  const isList = (probe) =>
    without === undefined || probe.called?.positional?.[without] === undefined;
  const slots = query.slots.filter((slot) => !isPlainSlot(slot));
  const renamed = new Set(slots.map((slot) => slot.path?.[0]));
  const skip = neverSent(probes, isList).filter((key) => !renamed.has(key));
  const rest = { from: [] };
  if (without !== undefined) rest.without = without;
  if (skip.length > 0) rest.skip = skip;
  const positions = slots.length > 0 ? ["start", "end"] : ["end"];
  return positions.map((position) => ({ slots, rest: { ...rest, position } }));
}

function inferEndpoint(endpoint, raw) {
  const all = requestProbes(endpoint);
  const probes = all.filter(isTelling);
  if (probes.length === 0) return { http: null, reason: "no probe landed" };
  const rich = richestProbe(probes);
  const method = rich.requests[0].method;
  const template = uniqueTemplate(templateOf(endpoint));
  const slots = inferPathSlots(endpoint, probes, raw);
  if (slots === null) return { http: null, reason: "url does not match" };

  const named = new Set(placeholdersOf(templateOf(endpoint)));
  const append = (endpoint.callShape?.positional ?? [])
    .filter((entry) => !named.has(entry.placeholder))
    .map((entry) => ({ name: entry.param, encode: "component" }));

  const consumedByPath = new Set(
    Object.values(slots)
      .filter((slot) => slot.from === "field")
      .map((slot) => slot.path.join("."))
  );
  const templateKeys = new Set(
    parseQuery(splitUrl(template)[1]).map(([key]) => decodeForm(key))
  );
  const richQuery = inferQuery(rich, consumedByPath, templateKeys);
  const allQuery = unionQuery(probes, richQuery, consumedByPath, templateKeys);
  const queries = [
    richQuery,
    allQuery,
    conditionalQuery(allQuery, probes, endpoint),
  ];
  const ownOrder = queries.flatMap((query) =>
    inRequestOrder(query, probes, endpoint)
  );
  const headers = conditionalHeaders(inferHeaders(probes, rich), probes);
  const queryEncode = detectQueryEncoding(probes);
  const bodies = bodiesOf(endpoint, slots, bodyCandidates(rich, probes));
  if (bodies.length === 0) {
    const hinted = fromHint(endpoint, null, all, raw);
    return hinted ?? { http: null, reason: "body not explained" };
  }

  // A path field that some probe gives as a list has its pieces encoded.
  const isListed = Object.values(slots).some(
    (slot) =>
      slot.from === "field" &&
      probes.some((probe) =>
        Array.isArray(getPath(probe.called?.body, slot.path))
      )
  );
  const encodings = isListed
    ? ["segments"]
    : ["component", "path", "raw", "form", "segment"];
  const names = Object.keys(slots).filter((name) =>
    ["positional", "field"].includes(slots[name].from)
  );
  const slotCount = names.length + append.length;
  const encodingChoices =
    slotCount === 0
      ? [[]]
      : cartesian([...names, ...append.map((slot) => slot.name)], encodings);
  const seenStyle = restStyle(probes);
  const restStyles = [
    ...(seenStyle ? [seenStyle] : []),
    ...QUERY_LISTS.map((array) => ({ array })),
  ];
  const learned = queries
    .map((query) =>
      query.rest
        ? {
            ...query,
            slots: query.slots.filter((slot) => slot.value !== undefined),
          }
        : query
    )
    .concat(ownOrder)
    .flatMap(({ slots: listed, rest }) =>
      rest
        ? restStyles.map((style) => ({
            slots: listed,
            rest: { ...rest, ...style },
          }))
        : [{ slots: listed, rest: null }]
    );

  const queryOptions = queriesOf(endpoint, learned, probes);
  const shapes = keyOrders(endpoint).flatMap((order) =>
    bodies.flatMap((body) =>
      queryOptions.flatMap(({ slots: query, rest: queryRest }) =>
        encodingChoices.map((choice) => ({
          order,
          body,
          query,
          queryRest,
          ...encoded(slots, append, names, choice),
        }))
      )
    )
  );
  const attempts = [];
  for (const shape of shapes) {
    const binding = { method, url: template, queryEncode, headers, ...shape };
    Object.assign(binding, inferBase(binding.url, probes, binding.path));
    const failures = verify(binding, all, raw);
    if (failures.length === 0) {
      return { http: compact(binding), probes: all.length };
    }
    const spelled = withBaseSpelling(binding, all, raw, failures);
    if (spelled) return { http: compact(spelled), probes: all.length };
    attempts.push({ binding, failures });
  }
  attempts.sort((a, b) => a.failures.length - b.failures.length);
  const [best] = attempts;
  // A hint may complete a candidate that is not the closest one by itself.
  const hinted = attempts
    .slice(0, MAX_HINTED_ATTEMPTS)
    .map(({ binding }) => fromHint(endpoint, binding, all, raw));
  const closest = hinted
    .filter(Boolean)
    .sort((a, b) => (a.failed ?? 0) - (b.failed ?? 0));
  const done = hinted.find((result) => result?.http) ?? closest[0];
  if (done) return done;
  return {
    http: null,
    reason: "verification failed",
    failures: best.failures.slice(0, 4),
    failed: best.failures.length,
    probes: all.length,
  };
}

/** The keys of each list in turn, a new one after the key it follows. */
function mergedOrder(lists) {
  const out = [];
  for (const list of lists) {
    let at = 0;
    for (const name of list) {
      const known = out.indexOf(name);
      if (known === -1) out.splice(at, 0, name);
      at = (known === -1 ? at : known) + 1;
    }
  }
  return out;
}

/** Every object a schema may describe in one place, through its unions. */
function shapesOf(schema) {
  if (schema === undefined || schema === null) return [];
  if (schema.type === "array") return shapesOf(schema.items);
  const branches = schema.anyOf ?? schema.oneOf ?? schema.allOf;
  if (branches) return branches.flatMap(shapesOf);
  return schema.properties ? [schema.properties] : [];
}

/**
 * The key order a schema gives, `["name", order]` for a field that holds an
 * object, or a list of them, with an order of its own.
 */
function nestedOrder(schema, depth = 0) {
  const shapes = shapesOf(schema);
  const names = mergedOrder(shapes.map((shape) => Object.keys(shape)));
  if (depth > 8) return names;
  return names.map((name) => {
    const held = shapes.flatMap((shape) =>
      name in shape ? [shape[name]] : []
    );
    const order = nestedOrder({ anyOf: held }, depth + 1);
    return order.length > 1 ? [name, order] : name;
  });
}

/**
 * The orders a request's keys may be sent in: as given, then as the schema
 * lists them, which is how a request the provider parses first comes out;
 * there the objects inside it have the schema's order too.
 */
function keyOrders(endpoint) {
  const order = nestedOrder(endpoint.schema ?? {});
  if (order.length === 0) return [undefined];
  const top = order.map((entry) => (Array.isArray(entry) ? entry[0] : entry));
  return order.some(Array.isArray) ? [undefined, top, order] : [undefined, top];
}

/**
 * A hand-written binding for this endpoint, when `hints.mjs` has one and it
 * reproduces every probe. `binding` is inference's closest attempt, or `null`
 * when it had nothing; the hint may patch it or start over.
 */
function fromHint(endpoint, binding, probes, raw) {
  const hint = hintFor(endpoint);
  if (!hint?.patch) return null;
  const draft = binding ? structuredClone(binding) : null;
  if (process.env.HINT_DEBUG) {
    console.error(
      `DRAFT ${endpoint.provider} ${endpoint.method} ${endpoint.dotPath} ${JSON.stringify(draft)}`
    );
  }
  const patched = hint.patch(draft, { endpoint, probes, raw });
  if (!patched) return null;
  if (patched.base === undefined) {
    Object.assign(patched, inferBase(patched.url, probes, patched.path ?? {}));
  }
  const failures = verify(patched, probes, raw);
  const spelled =
    failures.length > 0 && withBaseSpelling(patched, probes, raw, failures);
  if (spelled) {
    return { http: compact(spelled), probes: probes.length, hint: hint.name };
  }
  if (failures.length > 0) {
    return {
      http: null,
      reason: `hint "${hint.name}" failed verification`,
      failures: failures.slice(0, 4),
      failed: failures.length,
      probes: probes.length,
    };
  }
  return { http: compact(patched), probes: probes.length, hint: hint.name };
}

function cartesian(names, options) {
  let out = [[]];
  for (let index = 0; index < names.length; index++) {
    const next = [];
    for (const partial of out) {
      for (const option of options) next.push([...partial, option]);
    }
    out = next;
    if (out.length > 81) break;
  }
  return out;
}

function compact(binding) {
  const out = { method: binding.method, url: binding.url };
  if (binding.base !== undefined) out.base = binding.base;
  if (binding.baseMode === "origin") out.baseMode = "origin";
  if (binding.baseKeepsSlash) out.baseKeepsSlash = true;
  if (binding.baseDrops !== undefined) out.baseDrops = binding.baseDrops;
  if (binding.baseFills !== undefined) out.baseFills = binding.baseFills;
  if ((binding.rename ?? []).length > 0) out.rename = binding.rename;
  if ((binding.defaults ?? []).length > 0) out.defaults = binding.defaults;
  if ((binding.references ?? []).length > 0) {
    out.references = binding.references;
  }
  if (binding.order !== undefined) out.order = binding.order;
  if ((binding.urlCases ?? []).length > 0) out.urlCases = binding.urlCases;
  if (binding.append && binding.append.length > 0) out.append = binding.append;
  if (Object.keys(binding.path ?? {}).length > 0) out.path = binding.path;
  if ((binding.query ?? []).length > 0) out.query = binding.query;
  if (binding.queryRest) out.queryRest = binding.queryRest;
  if ((binding.queryEncode ?? "form") !== "form") {
    out.queryEncode = binding.queryEncode;
  }
  if (binding.querySlash === true) out.querySlash = true;
  if ((binding.headers ?? []).length > 0) out.headers = binding.headers;
  if (binding.body && binding.body.kind !== "none") out.body = binding.body;
  if (binding.redirect !== undefined) out.redirect = binding.redirect;
  return out;
}

const CATALOG_KEYS = [
  "provider",
  "dotPath",
  "method",
  "fullUrl",
  "docsUrl",
  "pathParams",
  "requestParams",
  "dataParams",
  "paid",
  "gated",
  "gate",
  "gateReason",
  "billing",
  "unsaidDelete",
  "deprecated",
];

/**
 * Whether an earlier vector of the endpoint shows the requests of `probe`
 * already, sent for the same call. `shown` collects them.
 */
function isShownBefore(shown, { input, options, without, requests = [] }) {
  const call = JSON.stringify([input, options, without]);
  const known = shown.get(call);
  if (known === undefined) shown.set(call, requests);
  return known !== undefined && sameJson(known, requests);
}

/** One line per probe: what was asked, what was sent, what came back. */
function vectorsFor(endpoint, raw, universal) {
  const vectors = [];
  const shown = new Map();
  for (const probe of endpoint.probes ?? []) {
    if (probe.bindError || probe.isLike) continue;
    const vector = {
      provider: endpoint.provider,
      method: endpoint.method,
      dotPath: endpoint.dotPath,
      name: probe.name,
      input: probe.input,
    };
    if (probe.options) vector.options = probe.options;
    if (probe.without) vector.without = probe.without;
    vector.responder =
      probe.response === "inline" ? probe.responder : probe.response;
    const { requests = [] } = probe;
    if (isShownBefore(shown, probe)) vector.requestCount = requests.length;
    else vector.requests = requests;
    let outcome = probe.outcome;
    if (outcome?.ok && JSON.stringify(outcome.value) === universal) {
      outcome = { ok: true, value: { $responder: true } };
    }
    // A polling loop the probe itself cut short has no outcome of its own.
    const isCut = outcome?.error?.message?.includes(LIMIT_REACHED);
    vector.outcome = isCut ? undefined : outcome;
    vectors.push(vector);
  }
  return vectors;
}

/** The catalog fields of an endpoint, as the spec keeps them. */
function catalogRecord(endpoint) {
  const record = {};
  for (const key of CATALOG_KEYS) {
    if (endpoint[key] !== undefined) record[key] = endpoint[key];
  }
  record.accessPath = endpoint.accessPath ?? null;
  for (const key of ["callShape", "example"]) {
    if (endpoint[key] !== undefined) record[key] = endpoint[key];
  }
  return record;
}

function labelOf(endpoint) {
  return `${endpoint.provider} ${endpoint.method} ${endpoint.dotPath}`;
}

function boundRequest(endpoint, raw) {
  const { provider, method, dotPath } = endpoint;
  if (DRIVER_ENDPOINTS.has(`${provider} ${method} ${dotPath}`)) {
    return { http: null, reason: "its driver also checks the request" };
  }
  const inferred = inferEndpoint(endpoint, raw);
  if (!inferred.http) return inferred;
  if (holdsPinnedConstant(inferred.http, raw)) {
    return { http: null, reason: "signed or option-dependent request" };
  }
  const { rules, unexplained } = inferOptions(inferred.http, endpoint, raw);
  if (rules.length > 0) inferred.http.options = rules;
  const { optionKey } = raw.spec;
  const isRight = (binding, probes) =>
    verify(binding, probes, raw).length === 0;
  const keyless = inferKeyless(inferred.http, endpoint, optionKey, isRight);
  if (keyless === null) unexplained.push(`${optionKey} left out`);
  else if (keyless !== undefined) inferred.http.keyless = keyless;
  const asNull = endpoint.probes.find(({ name }) => name === "null");
  const isNullOdd =
    asNull?.requests?.length === 1 && !isRight(inferred.http, [asNull]);
  if (isNullOdd && !takesNullForNone(endpoint)) unexplained.push("null");
  return { ...inferred, unexplained, isNullOdd };
}

/** The texts the function sends without the spaces around them. */
function trimmedNames(endpoint) {
  return (endpoint.probes ?? []).flatMap(({ name }) => {
    const [, field] = /^pad@(.+)$/.exec(name) ?? [];
    return field === undefined ? [] : [field];
  });
}

/** Whether only headers carry `name`: `fetch` itself trims those. */
function isHeaderOnly(binding, name) {
  const isIt = ({ path }) => path?.length === 1 && path[0] === name;
  const { headers = [], query = [], path = {}, body } = binding;
  const others = [...query, ...Object.values(path), ...(body?.parts ?? [])];
  return headers.some(isIt) && !others.some(isIt);
}

/** The endpoint as if it had been called without those spaces. */
function withTrimmedRequests(endpoint, trims) {
  if (trims.length === 0) return endpoint;
  const probes = endpoint.probes.map((probe) =>
    probe.called
      ? { ...probe, called: trimmed({ trims }, probe.called) }
      : probe
  );
  return { ...endpoint, probes };
}

/**
 * The endpoint as its package sees it when it builds a request, and the
 * binding that explains it: from what the request's schema gives back, when
 * that explains every request, else from the request as it was given.
 */
function asSeen(endpoint, refuses, raw) {
  const trims = trimmedNames(endpoint);
  const bind = (seen) => {
    const bound = boundRequest(withTrimmedRequests(seen, trims), raw);
    const { http } = bound;
    const own = http ? trims.filter((name) => !isHeaderOnly(http, name)) : [];
    if (own.length > 0) http.trims = own;
    return { seen, bound };
  };
  const rule = refuses.find(
    ({ cause, name }) => cause === "invalid" && name === undefined
  );
  if (rule === undefined) return bind(endpoint);
  const parsed = bind(withParsedRequests(endpoint, rule));
  if (parsed.bound.http === null) {
    const given = bind(endpoint);
    const misses = ({ bound }) => bound.failed ?? Infinity;
    if (given.bound.http || misses(given) < misses(parsed)) return given;
  }
  rule.parses = true;
  return parsed;
}

/** A list that keeps each value once; `place` gives a value's number. */
function numbered() {
  const list = [];
  const places = new Map();
  const place = (value) => {
    const key = JSON.stringify(value);
    if (!places.has(key)) places.set(key, list.push(value) - 1);
    return places.get(key);
  };
  return { list, place };
}

/** Add the response rule and its error profile to `record`, when learned. */
function describeAnswer(record, endpoint, context) {
  const hint = hintFor(endpoint);
  const makers = context.makers.get(keyOf(endpoint)) ?? {};
  const { responders } = context;
  const read = inferResponse(endpoint, responders, makers, hint?.answer);
  if (!read.response) {
    context.unanswered.push(`${labelOf(endpoint)}: ${read.reason}`);
    return;
  }
  context.totals.answered += 1;
  record.response = read.response;
  hint?.response?.(record.response);
  // A reader written by hand words what it does not take.
  const odd = record.response.reader === undefined ? (makers.odd ?? []) : [];
  for (const name of odd) {
    context.unexplained.push(`${labelOf(endpoint)}: the error of ${name}`);
  }
  if (read.profile) {
    record.response.errors = context.errors.place(read.profile);
  }
}

/** Add the request binding to `record`, or why there is none. */
function describeRequest(record, endpoint, bound, context) {
  const { http, reason, failures, unexplained, isNullOdd } = bound;
  record.http = http;
  if (isNullOdd) record.nullIsAbsent = true;
  record.transport = http
    ? "http"
    : (PARTIAL_DRIVERS[context.raw.provider] ?? "http");
  if (http) {
    context.totals.bound += 1;
    for (const name of unexplained) {
      context.unexplained.push(`${labelOf(endpoint)}: option ${name}`);
    }
    return;
  }
  context.totals.unbound += 1;
  record.unbound = reason;
  const details = (failures ?? []).map((line) => `\n      ${line}`).join("");
  context.unbound.push(`${labelOf(endpoint)}: ${reason}${details}`);
}

/** What the endpoint refuses before it sends anything, `null` included. */
function refusalsOf(endpoint, context) {
  const own = ownChecks(endpoint);
  const { raw, places } = context;
  return inferRefusals(endpoint, raw.spec, own, places);
}

/**
 * A rule on what is in a field, for the requests that read it: a form that is
 * sent only under a condition reads its fields under that one.
 */
function whereRead(rule, { body }) {
  const isRead = ({ path }) => sameJson(path, rule.fields?.[0]);
  const isFormField = rule.cause === "oddField" && body?.parts?.some(isRead);
  if (!isFormField || body.when === undefined) return rule;
  return { when: body.when, ...rule };
}

/**
 * Add the rules to `record`, their errors filed with the provider. A driver
 * makes its own checks, but for a request that is `null`.
 */
function describeRefusals(record, refuses, endpoint, context) {
  const { place } = context.refusals;
  const itself = ["nullRequest", "always"];
  const kept = record.http
    ? refuses.map((rule) => whereRead(rule, record.http))
    : refuses.filter(({ cause }) => itself.includes(cause));
  if (kept.length > 0) {
    record.refuses = kept.map(({ error, blank, ...rule }) => ({
      ...rule,
      error: place(error),
      ...(blank === undefined ? {} : { blank: place(blank) }),
    }));
  }
  const refusesNone = refuses.some(({ cause }) => cause === "noRequest");
  if (record.http && refusesNone && takesNullForNone(endpoint)) {
    record.nullIsAbsent = true;
  }
}

/** Whether something in `value`, not `value` itself, is a marker `names` has. */
function holdsWithin(value, names) {
  if (value === null || typeof value !== "object") return false;
  return Object.values(value).some(
    (item) =>
      item !== null &&
      typeof item === "object" &&
      (names.some((name) => name in item) || holdsWithin(item, names))
  );
}

/**
 * What of the answer itself is in the result: `response` when a function of
 * several requests returns the last answer whole, `within` when the body, or
 * a stream of it, is a field of the result.
 */
function handedOver(endpoint) {
  const results = (endpoint.probes ?? [])
    .filter(({ outcome }) => outcome?.ok)
    .map(({ outcome }) => outcome.value);
  if (results.some((value) => value?.$response !== undefined)) {
    return "response";
  }
  if (results.some((value) => holdsWithin(value, ["$stream"]))) return "stream";
  const isWithin = results.some((value) => holdsWithin(value, ["$bytes"]));
  return isWithin ? "within" : undefined;
}

/** One endpoint, or one function the catalog has no row for, as spec. */
function endpointRecord(endpoint, context) {
  const record = catalogRecord(endpoint);
  if (endpoint.method === "WS") {
    context.totals.ws += 1;
    const session = sessionOf(endpoint);
    return { ...record, http: null, transport: "websocket", session };
  }
  if (endpoint.isLocal) {
    context.totals.local += 1;
    return { ...record, http: null, transport: "local" };
  }
  if (endpoint.onlyRefuses) {
    context.totals.refused += 1;
    record.http = null;
    describeRefusals(record, [ruleForAll(endpoint)], endpoint, context);
    return record;
  }
  const driver = FLOWS.has(labelOf(endpoint)) ? "flow" : context.driver;
  const refuses = refusalsOf(endpoint, context);
  record.handsOver = handedOver(endpoint);
  const isHttp = driver === "http";
  const whole = { request: isHttp, answer: isHttp };
  const does = DESCRIBED[labelOf(endpoint)] ?? whole;
  const { seen, bound } = does.request
    ? asSeen(endpoint, refuses, context.raw)
    : { seen: endpoint };
  if (does.request) describeRequest(record, seen, bound, context);
  else Object.assign(record, { http: null });
  if (!isHttp) record.transport = driver;
  describeRefusals(record, refuses, endpoint, context);
  if (does.answer) describeAnswer(record, seen, context);
  if (!does.request) context.totals.driver += 1;
  return record;
}

/**
 * Which answers the package takes its caller's key out of before it reads
 * them, as the answers show that repeat the key.
 */
function hidesKey(endpoints) {
  const isHidden = (name) =>
    endpoints.some(({ probes = [] }) => {
      const probe = probes.find((probe) => probe.name === `echo@${name}`);
      const told = JSON.stringify(probe?.outcome ?? null);
      return told.includes("[REDACTED]") && !told.includes(CREDENTIAL);
    });
  if (!isHidden("failure")) return undefined;
  return isHidden("success") ? "every" : "failures";
}

/** What a package that looks through the headers itself says of one. */
const NOT_SENT = /The (\S+) header was not sent: its value has a line break/;

/** The probes with a step in their address, which `fetch` would take. */
const STEPPED = /^(base@up|up@.+|path@.+=up)$/;

/**
 * The headers the package looks through, as it spells and orders them: all
 * its requests had, and those it names when an option has a line break in it.
 * It looks at the address too, which a package shows that has no key a header
 * could have, or that never says why a request failed. `undefined` for one
 * whose driver has these checks.
 */
function guardedHeaders(raw, endpoints, driver) {
  const probes = endpoints.flatMap((endpoint) => endpoint.probes ?? []);
  const named = probes.flatMap(({ name, outcome }) => {
    if (!name.startsWith("broken@")) return [];
    return NOT_SENT.exec(outcome.error?.message)?.[1] ?? [];
  });
  const isStopped = ({ name, requests, outcome }) =>
    STEPPED.test(name) && requests?.length === 0 && outcome?.ok === false;
  const isLooking = named.length > 0 || probes.some(isStopped);
  const file = `${raw.provider}/src/guard-headers.ts`;
  if (!isLooking || !fs.existsSync(path.join(PACKAGES, file))) {
    throw new Error(`${raw.provider}: does it look its requests over?`);
  }
  if (driver !== "http") return undefined;
  return [...new Set([...raw.headerNames, ...named])];
}

const keyOf = ({ method, dotPath }) => `${method} ${dotPath}`;

/**
 * What `fields.mjs` saw the endpoint make of answers, as probes like the
 * others. Those of a function that reads as another one does are marked:
 * they teach the same, and one set of vectors is enough.
 */
function readingProbes(endpoint, readings) {
  const { ways = {} } = readings.get(keyOf(endpoint)) ?? {};
  return Object.entries(ways).flatMap(([way, { probe, like, ends }]) => {
    const source = endpoint.probes.find(({ name }) => name === probe);
    const isLike = like !== undefined;
    const said = isLike ? readings.get(like).ways[way].ends : ends;
    return said.map(({ name, responder, outcome, requests, sent }) => ({
      ...source,
      name: `${probe}:${name}`,
      response: "inline",
      responder,
      outcome,
      requests: sent ?? requestsLike(endpoint, source, requests),
      isLike,
    }));
  });
}

/** `raw` with those probes in every endpoint. */
function withReadings(raw) {
  const said = alsoSaid("fields", raw);
  const readings = new Map(said.map((one) => [keyOf(one), one]));
  const withProbes = (endpoint) => ({
    ...endpoint,
    ...(endpoint.probes && {
      probes: [...endpoint.probes, ...readingProbes(endpoint, readings)],
    }),
  });
  return {
    ...raw,
    endpoints: raw.endpoints.map(withProbes),
    ...(raw.functions && { functions: raw.functions.map(withProbes) }),
  };
}

/** A provider's spec document and its vectors. */
function inferProvider(raw, shared) {
  const errors = numbered();
  const refusals = numbered();
  const driver = DRIVER_PROVIDERS[raw.provider] ?? "http";
  const functions = raw.functions ?? [];
  const all = [...raw.endpoints, ...functions];
  all.forEach(reviveProbes);
  const places = usualPlaces(all);
  const said = alsoSaid("failures", raw);
  const { code, helpers = [], endpoints: failures = [] } = said;
  const makers = new Map(failures.map((one) => [keyOf(one), one]));
  const own = { raw, driver, errors, refusals, places, makers };
  const context = { ...shared, ...own };
  const spec = {
    provider: raw.provider,
    package: raw.spec.importPath,
    factory: raw.spec.factoryName,
    envVar: raw.spec.envVar,
    optionKey: raw.spec.optionKey,
    extraEnvVars: raw.spec.extraEnvVars ?? [],
    settingsEnvVars: raw.spec.settingsEnvVars ?? [],
    credentialOptional: raw.spec.credentialOptional,
    driver,
    hidesKey: hidesKey(all),
    guardedHeaders: guardedHeaders(raw, all, driver),
    readsEnv: raw.readsEnv,
    tree: raw.tree,
    code: code?.functions.length > 0 ? code : undefined,
    helpers: helpers.length > 0 ? helpers : undefined,
    errorProfiles: errors.list,
    refusals: refusals.list,
    silences: [],
    endpoints: raw.endpoints.map((endpoint) =>
      endpointRecord(endpoint, context)
    ),
    functions: functions.map((endpoint) => endpointRecord(endpoint, context)),
  };
  if (functions.length === 0) delete spec.functions;
  if (refusals.list.length === 0) delete spec.refusals;
  const vectors = all.flatMap((endpoint) =>
    vectorsFor(endpoint, raw, shared.universal)
  );
  vectors.push(...describeSilence(spec, raw, shared), ...gateVectors(raw));
  refuseProbeText(spec);
  return { spec, vectors };
}

/** Texts only the probes send: a wording that has one was not understood. */
const OF_A_PROBE = /probe|zz/i;

/** Fail when a wording of the spec repeats what a probe happened to say. */
function refuseProbeText({ provider, errorProfiles, refusals, silences }) {
  const worded = [errorProfiles, refusals ?? [], silences].flat();
  const learned = worded.filter((one) => OF_A_PROBE.test(JSON.stringify(one)));
  if (learned.length > 0) {
    throw new Error(
      `${provider}: a probe's text in ${JSON.stringify(learned)}`
    );
  }
}

/** What another script wrote of the provider to `raw/<folder>`, if it did. */
function alsoSaid(folder, raw) {
  const file = path.join(RAW_DIR, folder, `${raw.provider}.json`);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
}

/** Golden vectors of the pay gate: the calls of one client, in order. */
function gateVectors(raw) {
  const { provider } = raw;
  return alsoSaid("gate", raw).flatMap(({ method, dotPath, gates }) =>
    gates.map(({ name, ...gate }) => ({
      provider,
      method,
      dotPath,
      name: `gate@${name}`,
      responder: "json",
      gate,
    }))
  );
}

/** Learn what a package makes of requests nobody answers. */
function describeSilence(spec, raw, context) {
  const said = alsoSaid("silence", raw);
  const seen = new Map(said.map((one) => [keyOf(one), one]));
  const all = [...raw.endpoints, ...(raw.functions ?? [])];
  const records = [...spec.endpoints, ...(spec.functions ?? [])];
  return records.flatMap((record, index) => {
    const one = seen.get(keyOf(record));
    if (one === undefined || (one.steps.length === 0 && !one.stream)) return [];
    const { fields, odd } = learnSilence(spec.silences, one);
    Object.assign(record, fields);
    for (const what of odd) {
      context.unexplained.push(`${labelOf(record)}: ${what}`);
    }
    return silenceVectors(all[index], one);
  });
}

function writeJson(file, value) {
  fs.writeFileSync(file, `${JSON.stringify(value, null, 1)}\n`);
}

function rawProviders(only) {
  return fs
    .readdirSync(RAW_DIR)
    .filter((file) => /^[^_].*\.json$/.test(file))
    .sort()
    .map((file) =>
      JSON.parse(fs.readFileSync(path.join(RAW_DIR, file), "utf8"))
    )
    .filter((raw) => only.length === 0 || only.includes(raw.provider));
}

function main() {
  fs.mkdirSync(SPEC_DIR, { recursive: true });
  fs.mkdirSync(VECTOR_DIR, { recursive: true });
  const only = process.argv.slice(2);
  const responders = JSON.parse(
    fs.readFileSync(path.join(RAW_DIR, "_responders.json"), "utf8")
  );
  const shared = {
    responders,
    universal: JSON.stringify(JSON.parse(responders.json.text)),
    totals: {
      endpoints: 0,
      functions: 0,
      bound: 0,
      answered: 0,
      driver: 0,
      local: 0,
      refused: 0,
      ws: 0,
      unbound: 0,
    },
    unbound: [],
    unanswered: [],
    unexplained: [],
  };
  writeJson(path.join(VECTOR_DIR, "responders.json"), responders);
  const meta = {};
  for (const raw of rawProviders(only)) {
    const { spec, vectors } = inferProvider(withReadings(raw), shared);
    shared.totals.endpoints += spec.endpoints.length;
    shared.totals.functions += spec.functions?.length ?? 0;
    meta[raw.provider] = {
      options: raw.probeOptions,
      nowMs: raw.fixedNowMs,
      baseOverride: raw.baseOverride,
    };
    writeJson(path.join(SPEC_DIR, `${raw.provider}.json`), spec);
    // Gzipped: 40 MB of vectors is under 2 MB, and nobody reads them raw.
    const lines = vectors.map((vector) => JSON.stringify(vector)).join("\n");
    fs.writeFileSync(
      path.join(VECTOR_DIR, `${raw.provider}.jsonl.gz`),
      gzipText(`${lines}\n`)
    );
  }
  if (only.length === 0) {
    writeJson(path.join(VECTOR_DIR, "meta.json"), meta);
    for (const name of ["unanswered", "unbound", "unexplained"]) {
      const lines = shared[name].join("\n");
      fs.writeFileSync(path.join(OUT_DIR, `${name}.txt`), `${lines}\n`);
    }
  }
  console.error(JSON.stringify(shared.totals));
}

main();
