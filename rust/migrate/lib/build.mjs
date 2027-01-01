// Reference request builder for the declarative `http` binding.
//
// `infer.mjs` learns a binding per endpoint from the probes and checks it by
// rebuilding every probe request with this function. The Rust runtime
// (`apicity-core`) implements the same rules; the golden vectors written by
// `infer.mjs` hold both to the TypeScript oracle.
import { createHash } from "node:crypto";

export function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function getPath(root, path) {
  let current = root;
  for (const key of path) {
    if (current === null || typeof current !== "object") return undefined;
    current = current[key];
  }
  return current;
}

/** `encodeURIComponent` per `/`-separated segment: slashes stay. */
export function encodePathKeepingSlashes(value) {
  return String(value).split("/").map(encodeURIComponent).join("/");
}

/** `encodeURIComponent`, with `:` left as it is. */
function encodeKeepingColons(value) {
  return encodeURIComponent(String(value)).replace(/%3A/g, ":");
}

/** `encodeURIComponent`, with `:` and `@` left as they are. */
export function encodeSegment(value) {
  return encodeURIComponent(String(value))
    .replace(/%3A/g, ":")
    .replace(/%40/g, "@");
}

/**
 * A path given as a list, or as text with slashes in it: every piece
 * trimmed, the empty ones dropped, the others encoded.
 */
function encodeSegments(value) {
  const pieces = Array.isArray(value) ? value : String(value ?? "").split("/");
  return pieces
    .map((piece) => String(piece).trim())
    .filter(Boolean)
    .map(encodeURIComponent)
    .join("/");
}

export function encodePathValue(value, encode) {
  if (encode === "raw") return String(value);
  if (encode === "segments") return encodeSegments(value);
  if (encode === "path") return encodePathKeepingSlashes(value);
  if (encode === "form") return formEncode(value);
  if (encode === "segment") return encodeSegment(value);
  if (encode === "colons") return encodeKeepingColons(value);
  return encodeURIComponent(String(value));
}

/** `URLSearchParams` serialization of one key or value. */
export function formEncode(text) {
  return new URLSearchParams([["", String(text)]]).toString().slice(1);
}

export function encodeQueryPart(text, encode) {
  return encode === "component"
    ? encodeURIComponent(String(text))
    : formEncode(text);
}

export function queryScalar(value) {
  if (typeof value === "string") return value;
  if (isPlainObject(value) || Array.isArray(value)) return jsonText(value);
  return String(value);
}

/** `list.join(separator)`: nothing for a `null`. */
function joined(list, separator) {
  return list
    .map((item) => (item === null ? "" : textOf(item)))
    .join(separator);
}

/** `String(value)`, files as the objects they are. */
export function textOf(value) {
  if (Array.isArray(value)) return joined(value, ",");
  if (!isBlobDescription(value)) return String(value);
  return value.$blob.filename === undefined ? "[object Blob]" : "[object File]";
}

/** `JSON.stringify(value)`, which has nothing to say about a file. */
export function jsonText(value) {
  return JSON.stringify(value, (_, item) =>
    isBlobDescription(item) ? {} : item
  );
}

const isEmptyValue = (value) =>
  value === "" || (Array.isArray(value) && value.length === 0);

/** The pairs of a field that holds a list, in the style `array` names. */
function listPairs(name, items, array) {
  // Each item is encoded, the comma between them is not.
  if (array === "bareCsv") {
    const texts = items.filter(Boolean).map(textOf);
    return texts.length > 0 ? [[name, texts]] : [];
  }
  if (array === "csv") {
    return items.length > 0 ? [[name, items.map(textOf).join(",")]] : [];
  }
  if (array === "text") return [[name, textOf(items)]];
  if (array === "json") return [[name, jsonText(items)]];
  const key = array === "brackets" ? `${name}[]` : name;
  return items.map((item) => [key, textOf(item)]);
}

/** One field's pairs, written in the style its slot, or the rest, has. */
export function queryPairs(name, value, style) {
  if (value === undefined || value === null) {
    const isSent = style.always || (value === null && style.sendsNull);
    return isSent ? [[name, String(value)]] : [];
  }
  if (style.skipEmpty && isEmptyValue(value)) return [];
  if (Array.isArray(value)) {
    const items = style.dropsNulls
      ? value.filter((item) => item !== null)
      : value;
    return listPairs(name, items, style.array);
  }
  // `deep`: an object as one pair per key, `metadata[key]=value`.
  if (style.array === "deep" && isPlainObject(value)) {
    return Object.entries(value).map(([key, item]) => [
      `${name}[${key}]`,
      textOf(item),
    ]);
  }
  return [[name, textOf(value)]];
}

function fillTemplate(template, context) {
  return template.replaceAll("{credential}", context.credential);
}

/** The credential, or what the package writes for one it does not have. */
function credentialText(binding, { credential }) {
  return credential ?? binding.keyless?.text ?? "undefined";
}

/** A header's value as `Headers` keeps it. */
function headerValue(value) {
  return value.replace(/^[\t\n\r ]+|[\t\n\r ]+$/g, "");
}

/**
 * What an overriding base URL puts before the rest of the URL. `rule` holds
 * the binding's base fields, or an option's own; `slotText` gives the text
 * of one of the template's placeholders.
 */
function basePrefix(rule, given, slotText) {
  const name = rule.baseFills;
  const baseURL =
    name === undefined ? given : given.replace(`{${name}}`, slotText(name));
  if (rule.baseMode === "origin") return new URL(baseURL).origin;
  const trimmed = trimTrailingSlashes(baseURL);
  if (rule.baseDrops !== undefined && trimmed.endsWith(rule.baseDrops)) {
    return trimmed.slice(0, 1 - rule.baseDrops.length);
  }
  return rule.baseKeepsSlash ? baseURL : trimmed;
}

/** The option that moves the endpoint to another host, if one is given. */
function movedBy(binding, context) {
  return (binding.options ?? []).find(
    (rule) =>
      rule.base !== undefined && context.options?.[rule.name] !== undefined
  );
}

/** The headers as the client's options change them. */
function withOptionHeaders(headers, binding, context) {
  const rules = (binding.options ?? []).filter(
    (rule) => context.options?.[rule.name] !== undefined
  );
  return rules.reduce((list, rule) => {
    const set = new Map(list);
    for (const name of rule.drops ?? []) set.delete(name);
    for (const { name, value } of rule.headers ?? []) {
      const given = String(context.options[rule.name]);
      set.set(name, value.replaceAll("{option}", given));
    }
    return [...set];
  }, headers);
}

function trimTrailingSlashes(url) {
  let end = url.length;
  while (end > 0 && url.charCodeAt(end - 1) === 47) end--;
  return url.slice(0, end);
}

function isBlobDescription(value) {
  return isPlainObject(value) && isPlainObject(value.$blob);
}

/** JavaScript truthiness of a JSON value. */
function isTruthy(value) {
  return !(
    value === undefined ||
    value === null ||
    value === false ||
    value === 0 ||
    value === ""
  );
}

/** What a condition may ask of a value besides its truth. */
const PRESENCE = {
  given: (value) => value !== undefined,
  absent: (value) => value === undefined,
  filled: (value) => value?.length > 0,
};

/**
 * Whether a slot's `when` holds: the value at `path` is truthy, or, with
 * `equals`, is exactly that value, or is what `is` says; or what its `or`
 * asks does. A slot without `when` always holds.
 */
export function holds(when, body) {
  if (when === undefined) return true;
  return isMet(when, body) || (when.or !== undefined && holds(when.or, body));
}

function isMet(when, body) {
  const value = getPath(body, when.path);
  if (when.is !== undefined) return PRESENCE[when.is](value);
  if ("equals" in when) {
    return JSON.stringify(value) === JSON.stringify(when.equals);
  }
  if (when.prefix !== undefined) {
    return typeof value === "string" && value.startsWith(when.prefix);
  }
  return isTruthy(value);
}

/**
 * A list of `{field, op, value}` comparisons as query pairs: `field=value`
 * for `=`, and `field>=value` spelled as the key `field>` otherwise.
 */
function appendComparisons(pairs, filters) {
  if (!Array.isArray(filters) && typeof filters !== "string") return;
  for (const filter of filters) {
    const name =
      filter.op === "=" ? filter.field : `${filter.field}${filter.op}`;
    pairs.push([String(name), String(filter.value)]);
  }
}

/** `JSON.stringify` with every character from U+007F up as `\uXXXX`. */
function asciiJson(value) {
  return jsonText(value).replace(
    /[\u007f-\uffff]/g,
    (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`
  );
}

/** The request object at `from` without the keys in `omit`. */
function withoutKeys(body, from, omit) {
  const source = getPath(body, from ?? []);
  if (!isPlainObject(source)) return source;
  const out = {};
  for (const [key, value] of Object.entries(source)) {
    if (!(omit ?? []).includes(key)) out[key] = value;
  }
  return out;
}

/** The text a path value stands for: the host a region is served from. */
function mappedValue(slot, value) {
  if (slot.map === undefined) return value;
  const known = slot.map.values?.[value];
  return known ?? slot.map.other.replace("{value}", String(value));
}

/** One field of a form body: a constant, an option, or a request field. */
function formFieldValue(field, body, context) {
  if (field.value !== undefined) return field.value;
  if (field.option !== undefined) return context.options?.[field.option];
  return getPath(body, field.path);
}

/** A `application/x-www-form-urlencoded` body, as `URLSearchParams` writes it. */
function formBody(spec, body, context) {
  const params = new URLSearchParams();
  for (const field of spec.fields ?? []) {
    if (field.spread) {
      // `new URLSearchParams({ client_id, ...req })`
      const own = Object.entries(isPlainObject(body) ? body : {});
      for (const [name, value] of own) params.set(name, String(value));
      continue;
    }
    const value = formFieldValue(field, body, context);
    // `always` mirrors `form.set(name, req.field)`: a missing value is sent
    // as the text `undefined`.
    if (value === undefined && !field.always) continue;
    params.set(field.name, String(value));
  }
  return params.toString();
}

/**
 * A JSON body written field by field: `{ q: req.query }`, a field with
 * `fields` of its own being an object written the same way.
 */
function jsonFields(spec, body) {
  const valueOf = (field) => {
    if (field.fields !== undefined) return jsonFields(field, body);
    return field.value !== undefined ? field.value : getPath(body, field.path);
  };
  const pairs = spec.fields
    .filter((field) => holds(field.when, body))
    .map((field) => [field.name, valueOf(field)]);
  return Object.fromEntries(pairs.filter(([, value]) => value !== undefined));
}

/**
 * `value` with the keys `order` lists first and in that order, then its
 * others. `["name", order]` orders the object, or each of a list, held there.
 */
function inOrder(value, order) {
  if (order === undefined) return value;
  if (Array.isArray(value)) return value.map((item) => inOrder(item, order));
  if (!isPlainObject(value) || isBlobDescription(value)) return value;
  const out = {};
  for (const entry of order) {
    const [name, nested] = Array.isArray(entry) ? entry : [entry];
    if (name in value) out[name] = inOrder(value[name], nested);
  }
  return { ...out, ...withoutKeys(value, [], Object.keys(out)) };
}

/** Whether a value is a file, or holds one at any depth. */
function holdsFile(value) {
  if (isBlobDescription(value)) return true;
  return (
    value !== null &&
    typeof value === "object" &&
    Object.values(value).some(holdsFile)
  );
}

/** `value` with each file in it put on `parts` and named by a reference. */
function withFilesAttached(value, path, parts) {
  if (isBlobDescription(value)) {
    const name = path
      .map((step) => String(step).replace(/[^A-Za-z0-9_]+/g, "_"))
      .filter(Boolean)
      .join("_");
    parts.push({ name, file: value.$blob });
    return `attach://${name}`;
  }
  if (Array.isArray(value)) {
    return value.map((item, index) =>
      withFilesAttached(item, [...path, String(index)], parts)
    );
  }
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      withFilesAttached(item, [...path, key], parts),
    ])
  );
}

/** A request that holds a file as a form: nested files go as attachments. */
function attachmentForm(body) {
  const parts = [];
  for (const [key, value] of Object.entries(body)) {
    if (value === null) continue;
    if (isBlobDescription(value)) {
      parts.push({ name: key, file: value.$blob });
    } else if (typeof value === "object") {
      const text = JSON.stringify(withFilesAttached(value, [key], parts));
      parts.push({ name: key, value: text });
    } else {
      parts.push({ name: key, value: String(value) });
    }
  }
  return parts;
}

/** The value a renamed field is sent as: itself, or the object `key` makes. */
function renamedValue(value, { key, each }) {
  if (key === undefined) return value;
  return each ? value.map((item) => ({ [key]: item })) : { [key]: value };
}

/**
 * Fields sent under another name, unless the request already gives that one:
 * `next_cursor` as `after_cursor`, and with `key` as the object it stands
 * for, `image_file_id: "f"` as `image: {file_id: "f"}`.
 */
function applyRenames(source, renames) {
  const out = { ...source };
  for (const slot of renames ?? []) {
    delete out[slot.field];
    const value = source[slot.field];
    if (out[slot.to] !== undefined || value === undefined) continue;
    out[slot.to] = renamedValue(value, slot);
  }
  return out;
}

/** A media reference with `image_url` sent as `url`, unless it has both. */
function mediaReference(reference) {
  if (!isPlainObject(reference)) return reference;
  const { image_url: imageUrl, ...rest } = reference;
  return rest.url === undefined && imageUrl !== undefined
    ? { ...rest, url: imageUrl }
    : rest;
}

function applyReferences(source, names) {
  const out = { ...source };
  for (const name of names ?? []) {
    const value = out[name];
    // `images?.map(…)`: nothing is left of a `null`.
    if (value === null) delete out[name];
    if (value === undefined || value === null) continue;
    out[name] = Array.isArray(value)
      ? value.map(mediaReference)
      : mediaReference(value);
  }
  return out;
}

/**
 * Fields the request leaves out, each sent with the first case that holds of
 * the request as it was given.
 */
function applyDefaults(source, defaults, given) {
  const out = { ...source };
  for (const { name, value, when } of defaults ?? []) {
    if (out[name] === undefined && holds(when, given)) out[name] = value;
  }
  return out;
}

/** The input without the spaces around the texts the provider trims. */
export function trimmed({ trims = [] }, input) {
  const trim = (fields) =>
    Object.fromEntries(
      Object.entries(fields).map(([name, value]) => [
        name,
        trims.includes(name) && typeof value === "string"
          ? value.trim()
          : value,
      ])
    );
  if (trims.length === 0) return input;
  const { positional = {}, body } = input;
  return {
    positional: trim(positional),
    body: isPlainObject(body) ? trim(body) : body,
  };
}

/** The request as the provider rewrites it before it builds anything. */
function rewritten(binding, body) {
  if (!isPlainObject(body)) return body;
  const renamed = applyRenames(body, binding.rename);
  const filled = applyDefaults(renamed, binding.defaults, body);
  return inOrder(applyReferences(filled, binding.references), binding.order);
}

/** A field handed to `fetch` as the body: a file as bytes, or its text. */
function handedOver(spec, body) {
  const from = spec.from ?? [];
  const given = getPath(body, from);
  if (given === undefined || given === null) return { kind: "none" };
  return isBlobDescription(given)
    ? { kind: "bytes", from }
    : { kind: "text", text: textOf(given) };
}

/**
 * A body handed to `fetch` as it is: a string as text, a file as bytes,
 * anything else as JSON, which alone gets a JSON content type.
 */
function fetchBody(spec, body) {
  const own = getPath(body, spec.from ?? []);
  if (typeof own === "string") return { kind: "text", text: own };
  if (isBlobDescription(own)) return { kind: "bytes", from: spec.from ?? [] };
  const source =
    own === undefined && spec.orSelf
      ? withoutKeys(body, [], spec.orSelf.omit)
      : own;
  const isEmpty = isPlainObject(source) && Object.keys(source).length === 0;
  if (source === undefined || (own === undefined && isEmpty)) {
    return { kind: "none" };
  }
  return { kind: "text", text: jsonText(source), json: true };
}

/** One form part: a file as it is, anything else as text. */
function formPart(name, item, write) {
  return isBlobDescription(item)
    ? { name, file: item.$blob }
    : { name, value: write(item) };
}

/**
 * The request's own fields as form parts, in the order it gives them: every
 * field no part of the binding names, `null` left out and objects as JSON. A
 * list is one such value, or, for the fields `each` names and with
 * `everyList` for all of them, a part per item.
 */
function restParts(rest, body, isTaken) {
  const isSplit = (name, value) =>
    Array.isArray(value) &&
    (rest.everyList === true || (rest.each ?? []).includes(name));
  return Object.entries(body ?? {})
    .filter(([name]) => !isTaken(name))
    .flatMap(([name, value]) =>
      (isSplit(name, value) ? value : [value])
        .filter((item) => item !== undefined && item !== null)
        .map((item) => formPart(name, item, queryScalar))
    );
}

/** `{ request: body }`: the body under the key `wrap` names. */
function wrapped(spec, value) {
  return spec.wrap === undefined ? value : { [spec.wrap]: value };
}

/**
 * What a slot was given, or its `default` when that is missing. A `null` is
 * missing too, unless the slot sends it.
 */
function orDefault(slot, given) {
  if (slot.default === undefined) return given;
  const isMissing =
    given === undefined || (given === null && slot.sendsNull !== true);
  return isMissing ? slot.default : given;
}

/** The value a slot sends, with `map: "flag"` a boolean as `1` or `0`. */
function slotValue(slot, body) {
  const value = orDefault(slot, getPath(body, slot.path));
  if (slot.map === "flag" && typeof value === "boolean") return value ? 1 : 0;
  return value;
}

/** Path values a function makes up when the request leaves them out. */
const GENERATED = {
  // freeMediaUpload.ts: a new bin for every upload without one.
  "filebin-bin": ({ nowMs, random }) =>
    `apicity-${nowMs}-${random.toString(36).slice(2, 8)}`,
};

/** A path field, or what stands in for one the request leaves out. */
function pathFieldValue(slot, body, context) {
  const given = getPath(body, slot.path);
  if (given !== undefined && given !== null) return given;
  if (slot.generate !== undefined) return GENERATED[slot.generate](context);
  return slot.default ?? given;
}

/** The text of a form part that is no file. */
function partText(part, item) {
  if (part.jsonAlways) return JSON.stringify(item);
  const isJson = part.json || (part.jsonList && Array.isArray(item));
  return isJson ? queryScalar(item) : textOf(item);
}

/**
 * The values a part's field sends: each item of a list, or the value itself.
 * `for (const item of value)` also takes a text apart, by character.
 */
function itemsOf({ each, iterates }, value) {
  const isSplit =
    (each && Array.isArray(value)) || (iterates && typeof value === "string");
  return isSplit ? [...value] : [value];
}

/**
 * The filename a multipart file part is sent under. `item` is the entry of
 * the list the file came from.
 */
function partFilename(rule, blob, body, item) {
  if (rule === undefined) return blob.filename;
  const told = (holder, path) => {
    const named = path ? getPath(holder, path) : undefined;
    if (named === null) return rule.sendsNull ? "null" : undefined;
    return named === undefined ? undefined : textOf(named);
  };
  const named = told(body, rule.path) ?? told(item, rule.item);
  if (named !== undefined) return named;
  if (rule.keep && blob.filename !== undefined) return blob.filename;
  return rule.default ?? blob.filename;
}

/** The media type a multipart file part is sent as (see `MediaTypeRule`). */
function partType(rule, blob, body) {
  if (rule === undefined) return blob.type;
  const told = rule.path ? getPath(body, rule.path) : undefined;
  if (told !== undefined && told !== null) return textOf(told);
  if (rule.keep && blob.type) return blob.type;
  const name = rule.extensionOf ? getPath(body, rule.extensionOf) : undefined;
  const extension = String(name ?? "")
    .split(".")
    .pop()
    .toLowerCase();
  return rule.types?.[extension] ?? rule.default;
}

/** The `type` a `Blob` keeps: lower case, and none unless printable ASCII. */
function blobType(type) {
  if (type === undefined) return undefined;
  return /[^\x20-\x7e]/.test(type) ? "" : type.toLowerCase();
}

/** `new Blob([value])`: a file as it is, anything else as its text. */
function wrappedInBlob(value) {
  if (isBlobDescription(value)) return value.$blob;
  const bytes = Buffer.from(String(value), "utf8");
  return {
    size: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    base64: bytes.toString("base64"),
  };
}

/** A file part as its slot names and types it. */
function namedFile(part, blob, body, entry) {
  const filename = partFilename(part.filename, blob, body, entry);
  const type = blobType(partType(part.type, blob, body));
  return { name: part.name, file: { ...blob, filename, type } };
}

/** The body a request has: `spec`, or what it has `otherwise`. */
function bodyFor(spec, body) {
  if (spec === undefined) return { kind: "none" };
  return holds(spec.when, body) ? spec : bodyFor(spec.otherwise, body);
}

/**
 * Build the request a binding describes.
 *
 * `input` is the CLI-level call: `{ positional: {name: string}, body }`.
 * `context` carries `credential` and, when overridden, `baseURL`.
 * Returns `{ method, url, headers: [[name, value]], body }` where `body` is
 * `{kind: "none"}`, `{kind: "text", text}`, `{kind: "multipart", parts}` or
 * `{kind: "bytes", from}`.
 */
export function buildRequest(binding, called, given) {
  const input = trimmed(binding, called);
  const context = { ...given, credential: credentialText(binding, given) };
  const dropped = given.credential ? [] : (binding.keyless?.drops ?? []);
  const body = rewritten(binding, input.body);
  const consumed = new Set();

  // The template up to `base` is what a base-URL override replaces; render
  // the two halves apart so a placeholder inside the prefix goes with it.
  const render = (template) =>
    template.replace(/\{(\w+)\}/g, (whole, name) => {
      const slot = binding.path?.[name];
      if (!slot) return whole;
      let value;
      if (slot.from === "positional") value = input.positional?.[slot.name];
      else if (slot.from === "field") {
        value = pathFieldValue(slot, body, context);
        if (slot.path.length === 1) consumed.add(slot.path[0]);
      } else if (slot.from === "credential") value = context.credential;
      else value = slot.value;
      value = mappedValue(slot, value);
      // `value ? prefix + value : ""`: an optional piece of the path.
      if (slot.prefix !== undefined) {
        return isTruthy(value)
          ? slot.prefix + encodePathValue(value, slot.encode)
          : "";
      }
      return encodePathValue(value, slot.encode);
    });
  // A request that goes to another host: the first case that holds is the
  // whole URL, and no base-URL override applies to it.
  const other = (binding.urlCases ?? []).find((entry) =>
    holds(entry.when, body)
  );
  const moved = movedBy(binding, context);
  const rule = moved ?? binding;
  const baseURL = moved ? context.options[moved.name] : context.baseURL;
  let url;
  if (other !== undefined) {
    url = render(other.url);
  } else if (baseURL !== undefined && rule.base !== undefined) {
    render(binding.url.slice(0, rule.base));
    const slotText = (name) => render(`{${name}}`);
    url =
      basePrefix(rule, baseURL, slotText) +
      render(binding.url.slice(rule.base));
  } else {
    url = render(binding.url);
  }
  for (const slot of binding.append ?? []) {
    // A request field is appended when truthy, a positional when given.
    const value = slot.path
      ? getPath(body, slot.path)
      : input.positional?.[slot.name];
    if (slot.path ? !isTruthy(value) : value === undefined) continue;
    url += `/${encodePathValue(value, slot.encode)}`;
  }

  const pairs = [];
  // A list's filters are sent only `without` the id that asks for one item.
  const isGiven = (param) =>
    param !== undefined && input.positional?.[param] !== undefined;
  const restAt = binding.queryRest?.position ?? "end";
  const pushRest = () => {
    if (!binding.queryRest || isGiven(binding.queryRest.without)) return;
    // `req.query`, when it is an object, stands for the whole query.
    const { own, ownOnly } = binding.queryRest;
    const whole = own === undefined ? undefined : getPath(body, [own]);
    if (whole !== null && typeof whole === "object") {
      for (const [key, value] of Object.entries(whole)) {
        pairs.push(...queryPairs(key, value, binding.queryRest));
      }
      return;
    }
    if (ownOnly) return;
    const source = getPath(body, binding.queryRest.from);
    if (!isPlainObject(source)) return;
    for (const [key, value] of Object.entries(source)) {
      if (binding.queryRest.from.length === 0 && consumed.has(key)) continue;
      if ((binding.queryRest.skip ?? []).includes(key)) continue;
      pairs.push(...queryPairs(key, value, binding.queryRest));
      if (binding.queryRest.from.length === 0) consumed.add(key);
    }
  };
  for (const slot of binding.query ?? []) {
    if (slot.path && slot.path.length === 1) consumed.add(slot.path[0]);
  }
  if (restAt === "start") pushRest();
  for (const slot of binding.query ?? []) {
    if (isGiven(slot.without) || !holds(slot.when, body)) continue;
    if (slot.comparisons !== undefined) {
      appendComparisons(pairs, getPath(body, slot.comparisons));
      continue;
    }
    if (slot.value !== undefined) {
      pairs.push([slot.name, fillTemplate(slot.value, context)]);
      continue;
    }
    pairs.push(...queryPairs(slot.name, slotValue(slot, body), slot));
  }
  if (restAt === "end") pushRest();
  if (pairs.length > 0) {
    // A router that wants `/path/?query`: the slash only comes with a query.
    if (binding.querySlash) url += "/";
    const encode = binding.queryEncode ?? "form";
    const text = pairs
      .map(
        ([key, value]) =>
          `${encodeQueryPart(key, encode)}=${[value]
            .flat()
            .map((item) => encodeQueryPart(item, encode))
            .join(",")}`
      )
      .join("&");
    // What a path value or a base URL holds does not count.
    url += (binding.url.includes("?") ? "&" : "?") + text;
  }

  for (const slot of binding.headers ?? []) {
    if (slot.path && slot.path.length === 1) consumed.add(slot.path[0]);
  }

  const spec = bodyFor(binding.body, body);
  let outBody = { kind: "none" };
  if (spec.kind === "json" && spec.fields !== undefined) {
    outBody = { kind: "text", text: jsonText(jsonFields(spec, body)) };
  } else if (spec.files === "attach" && holdsFile(body)) {
    outBody = { kind: "multipart", parts: attachmentForm(body) };
  } else if (spec.kind === "json") {
    const own = getPath(body, spec.from ?? []);
    // `req.body`, or the other fields of a request that has none.
    const isSelf = own === undefined && spec.orSelf !== undefined;
    const source = isSelf ? withoutKeys(body, [], spec.orSelf.omit) : own;
    if (source === undefined) {
      if (spec.absent === "own") {
        const own = { ...spec.pre, ...spec.post };
        outBody = { kind: "text", text: jsonText(own) };
      }
    } else if (isPlainObject(source)) {
      const out = {};
      Object.assign(out, spec.pre ?? {});
      if (spec.pick) {
        for (const key of spec.pick) {
          if (source[key] !== undefined) out[key] = source[key];
        }
      } else {
        const omit = new Set(spec.omit ?? []);
        for (const [key, value] of Object.entries(source)) {
          if (omit.has(key)) continue;
          if (
            (spec.from ?? []).length === 0 &&
            spec.dropConsumed &&
            consumed.has(key)
          ) {
            continue;
          }
          out[key] = value;
        }
      }
      Object.assign(out, spec.post ?? {});
      const dropsEmpty = spec.empty === "none" || isSelf;
      if (dropsEmpty && Object.keys(out).length === 0) {
        outBody = { kind: "none" };
      } else {
        outBody = { kind: "text", text: jsonText(wrapped(spec, out)) };
      }
    } else {
      outBody = { kind: "text", text: jsonText(wrapped(spec, source)) };
    }
  } else if (spec.kind === "form") {
    outBody = { kind: "text", text: formBody(spec, body, context) };
  } else if (spec.kind === "const") {
    outBody = { kind: "text", text: spec.text };
  } else if (spec.kind === "text" || spec.kind === "bytes") {
    outBody = handedOver(spec, body);
  } else if (spec.kind === "fetch") {
    outBody = fetchBody(spec, body);
  } else if (spec.kind === "multipart") {
    const parts = [];
    const named = new Set((spec.parts ?? []).map((part) => part.path?.[0]));
    const isTaken = (key) =>
      named.has(key) ||
      consumed.has(key) ||
      (spec.rest?.skip ?? []).includes(key);
    const rest = spec.rest ? restParts(spec.rest, body, isTaken) : [];
    if (spec.rest?.position === "start") parts.push(...rest);
    for (const part of spec.parts ?? []) {
      if (!holds(part.when, body)) continue;
      if (part.value !== undefined) {
        parts.push({ name: part.name, value: part.value });
        continue;
      }
      const given = getPath(body, part.path);
      if (part.wraps) {
        parts.push(namedFile(part, wrappedInBlob(given), body));
        continue;
      }
      const value = orDefault(part, given);
      if (value === undefined || value === null) {
        // `form.append("file", req.file)`: a missing value as text.
        const isSent = part.always || (value === null && part.sendsNull);
        if (isSent) parts.push({ name: part.name, value: String(value) });
        continue;
      }
      if (part.join !== undefined && Array.isArray(value)) {
        parts.push({ name: part.name, value: joined(value, part.join) });
        continue;
      }
      const itemName =
        part.each && part.brackets && Array.isArray(value)
          ? `${part.name}[]`
          : part.name;
      for (const entry of itemsOf(part, value)) {
        const item = (part.item && getPath(entry, part.item)) ?? entry;
        if (isBlobDescription(item)) {
          parts.push({
            ...namedFile(part, item.$blob, body, entry),
            name: itemName,
          });
        } else {
          parts.push({ name: itemName, value: partText(part, item) });
        }
      }
    }
    if (spec.rest && spec.rest.position !== "start") parts.push(...rest);
    outBody = { kind: "multipart", parts };
  }

  const isJson =
    outBody.json === true || (spec.kind === "json" && outBody.kind === "text");
  const headers = [];
  for (const slot of binding.headers ?? []) {
    if (dropped.includes(slot.name)) continue;
    if (slot.ifBody && outBody.kind === "none") continue;
    if (slot.ifJson && !isJson) continue;
    if (!holds(slot.when, body)) continue;
    if (slot.value !== undefined) {
      headers.push([slot.name, fillTemplate(slot.value, context)]);
      continue;
    }
    if (slot.json !== undefined) {
      const value = withoutKeys(body, slot.json.from, slot.json.omit);
      const written = slot.json.escapes ? asciiJson(value) : jsonText(value);
      headers.push([slot.name, written]);
      continue;
    }
    const value = orDefault(slot, getPath(body, slot.path));
    if (value === undefined || value === null) {
      const isSent = slot.always || (value === null && slot.sendsNull);
      if (isSent) headers.push([slot.name, String(value)]);
      continue;
    }
    headers.push([
      slot.name,
      Array.isArray(value)
        ? value.map(String).join(slot.join ?? ",")
        : String(value),
    ]);
  }
  const sent = withOptionHeaders(headers, binding, context).map(
    ([name, value]) => [name, headerValue(value)]
  );
  sent.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));

  return {
    method: binding.method,
    url,
    headers: sent,
    body: outBody,
    ...(binding.redirect === undefined ? {} : { redirect: binding.redirect }),
  };
}

function sameMultipart(expected, actual) {
  if (expected.length !== actual.length) return false;
  for (let i = 0; i < expected.length; i++) {
    const a = expected[i];
    const b = actual[i];
    if (a.name !== b.name) return false;
    if (a.file || b.file) {
      if (!a.file || !b.file) return false;
      if (a.file.sha256 !== b.file.sha256) return false;
      // `FormData` calls a file without a name `blob`.
      if (a.file.filename !== (b.file.filename ?? "blob")) return false;
      if ((a.file.type || "") !== (b.file.type || "")) return false;
      continue;
    }
    if (a.value !== b.value) return false;
  }
  return true;
}

/** Why a built request differs from the recorded one, or `null`. */
export function diffRequest(expected, actual, input) {
  if (expected.method !== actual.method) {
    return `method ${actual.method} != ${expected.method}`;
  }
  if (expected.url !== actual.url) {
    return `url ${actual.url} != ${expected.url}`;
  }
  const want = JSON.stringify(expected.headers);
  const got = JSON.stringify(actual.headers);
  if (want !== got) return `headers ${got} != ${want}`;
  if (expected.redirect !== actual.redirect) {
    return `redirect ${actual.redirect} != ${expected.redirect}`;
  }
  const a = expected.body;
  const b = actual.body;
  if (a.kind === "none" || b.kind === "none") {
    return a.kind === b.kind ? null : `body ${b.kind} != ${a.kind}`;
  }
  if (a.kind === "text" || a.kind === "urlencoded") {
    if (b.kind !== "text") return `body ${b.kind} != ${a.kind}`;
    return a.text === b.text
      ? null
      : `body text ${b.text.slice(0, 200)} != ${a.text.slice(0, 200)}`;
  }
  if (a.kind === "multipart") {
    if (b.kind !== "multipart") return `body ${b.kind} != multipart`;
    return sameMultipart(a.parts, b.parts)
      ? null
      : `multipart ${JSON.stringify(b.parts).slice(0, 200)} != ${JSON.stringify(a.parts).slice(0, 200)}`;
  }
  if (a.kind === "bytes") {
    if (b.kind !== "bytes") return `body ${b.kind} != bytes`;
    const source = getPath(input.body, b.from);
    const sha = isBlobDescription(source) ? source.$blob.sha256 : undefined;
    if (sha !== undefined && sha !== a.bytes.sha256) return "bytes differ";
    const type = isBlobDescription(source) ? source.$blob.type : undefined;
    return (type || "") === (a.bytes.type || "")
      ? null
      : `bytes typed ${type} != ${a.bytes.type}`;
  }
  return `unsupported body kind ${a.kind}`;
}
