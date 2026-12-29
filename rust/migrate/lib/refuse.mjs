// Learn what a package does when something a call needs is missing or wrong:
// the client's credential or another option of it, the request itself, or
// what the request's schema asks for. It refuses without sending anything,
// or sends what it has.
//
// `apicity-core`'s `refusal.rs` and `request.rs` read the rules.
import { errorFields, sameJson } from "./answers.mjs";

/** The path of an endpoint's URL, its parameters still in braces. */
function pathTemplate(endpoint) {
  return endpoint.fullUrl
    .replace("{query}", "")
    .replace(/^[a-z]+:\/\/[^/]+/, "");
}

/** `value` with every text in it changed by `change`. */
function withTexts(value, change) {
  return withValues(value, (item) =>
    typeof item === "string" ? change(item) : undefined
  );
}

/** `value` with each value in it that `change` has something for replaced. */
function withValues(value, change) {
  const changed = change(value);
  if (changed !== undefined) return changed;
  const next = (item) => withValues(item, change);
  if (Array.isArray(value)) return value.map(next);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, next(item)])
  );
}

/**
 * A raised error as the spec keeps it, the endpoint's path in it as `{path}`
 * so that endpoints share one.
 */
function refusalOf(error, endpoint) {
  const path = pathTemplate(endpoint);
  const templated = (text) =>
    path.length > 1 ? text.replaceAll(path, "{path}") : text;
  const extra = Object.fromEntries(
    errorFields(error).map((name) => [name, error[name]])
  );
  return withTexts(
    {
      name: error.name,
      message: error.message,
      ...(error.status === undefined ? {} : { status: error.status }),
      ...(error.body === undefined ? {} : { body: error.body }),
      ...(Object.keys(extra).length > 0 ? { extra } : {}),
    },
    templated
  );
}

/** The rule of a function that raises one error, whatever it is given. */
export function ruleForAll(endpoint) {
  const { dotPath, probes } = endpoint;
  const [first, ...others] = probes.map(({ outcome }) => outcome?.error);
  const isSame = (error) => sameJson(error, first);
  const sends = probes.some(({ requests = [] }) => requests.length > 0);
  if (sends || first === undefined || !others.every(isSame)) {
    throw new Error(`${dotPath} does more than refuse`);
  }
  return { cause: "always", error: refusalOf(first, endpoint) };
}

function probeAt(endpoint, name) {
  return (endpoint.probes ?? []).find((probe) => probe.name === name);
}

function isRefused(probe) {
  if (probe === undefined || probe.bindError) return false;
  return probe.requests?.length === 0 && probe.outcome?.ok === false;
}

/** The error of the probe called `name`, when it sent nothing. */
function refusalAt(endpoint, name) {
  const probe = probeAt(endpoint, name);
  return isRefused(probe)
    ? refusalOf(probe.outcome.error, endpoint)
    : undefined;
}

// ---------------------------------------------------------------------------
// Requests held against a schema
// ---------------------------------------------------------------------------

/** What the package's schema says about a request as the function got it. */
function verdictAt(endpoint, body) {
  const key = JSON.stringify(body === undefined ? { $undefined: true } : body);
  return endpoint.verdicts?.[key];
}

const isAbsent = (body) => body === undefined || body === null;

/** The schema's verdict on a probe's request, as `rule` has it judged. */
function judged(endpoint, probe, { absentIsEmpty = false }) {
  const { body } = probe.called;
  return verdictAt(endpoint, absentIsEmpty && isAbsent(body) ? {} : body);
}

function issueLine({ path, message }) {
  return path.length > 0 ? `${path.join(".")}: ${message}` : message;
}

/** How an error may quote what a schema finds wrong. */
const QUOTED = {
  "{json}": (issues) => JSON.stringify(issues, null, 2),
  "{issues}": (issues) => issues.map(issueLine).join("; "),
  "{issue}": (issues) => issues[0].message,
};

/** `refusal` with `place` where it quotes `issues`. */
function quoting(refusal, issues, place) {
  const text = QUOTED[place](issues);
  return withValues(refusal, (value) => {
    if (sameJson(value, issues)) return "{list}";
    if (typeof value === "string") return value.replaceAll(text, place);
    return undefined;
  });
}

/**
 * The rule that explains why the endpoint refuses each request its schema
 * rejects, if one does. The places are tried in the order of `places`.
 */
function schemaRule(endpoint, places) {
  if (endpoint.checked === undefined) return undefined;
  const byModel = endpoint.checked === "byModel" ? { byModel: true } : {};
  const { positional } = probeAt(endpoint, "invalid@0").input;
  // Those of the usual client with the usual path, one answer each.
  const probes = endpoint.probes.filter(
    (probe) =>
      probe.response === "json" &&
      !probe.without &&
      !probe.options &&
      sameJson(probe.input?.positional, positional)
  );
  const explains = (error, rule, place) =>
    probes.every((probe) => {
      const issues = judged(endpoint, probe, rule)?.issues;
      if (issues === undefined) return true;
      if (!isRefused(probe)) return false;
      const refusal = refusalOf(probe.outcome.error, endpoint);
      return sameJson(quoting(refusal, issues, place), error);
    });
  for (const empty of [{}, { absentIsEmpty: true }]) {
    for (const place of places) {
      const { issues } = judged(endpoint, probeAt(endpoint, "invalid@0"), {});
      const refusal = refusalAt(endpoint, "invalid@0");
      const error = quoting(refusal, issues, place);
      const rule = { cause: "invalid", ...byModel, ...empty, error };
      if (explains(error, rule, place)) return rule;
    }
  }
  return undefined;
}

/**
 * The ways to quote an issue, the one that explains most of the endpoints
 * first: one issue without a path reads the same in several.
 */
export function usualPlaces(endpoints) {
  const explained = (place) =>
    endpoints.filter((endpoint) => schemaRule(endpoint, [place])).length;
  const counts = Object.keys(QUOTED).map((place) => [place, explained(place)]);
  return counts.sort((a, b) => b[1] - a[1]).map(([place]) => place);
}

/**
 * The endpoint as its package goes on when it builds the request from what
 * the schema gives back.
 */
export function withParsedRequests(endpoint, rule) {
  const probes = (endpoint.probes ?? []).map((probe) => {
    const data = probe.called && judged(endpoint, probe, rule)?.data;
    if (data === undefined) return probe;
    return { ...probe, called: { ...probe.called, body: data } };
  });
  return { ...endpoint, probes };
}

// ---------------------------------------------------------------------------
// Things that are missing
// ---------------------------------------------------------------------------

/** Whether the function does with `null` what it does without a request. */
export function takesNullForNone(endpoint) {
  const asNull = probeAt(endpoint, "null");
  const none =
    probeAt(endpoint, "none") ??
    (endpoint.probes ?? []).find(
      (probe) =>
        probe.response === "json" &&
        probe.called?.body === undefined &&
        sameJson(probe.input?.positional, asNull?.input?.positional)
    );
  if (asNull === undefined || none === undefined) return false;
  return sameJson(
    [none.requests, none.outcome],
    [asNull.requests, asNull.outcome]
  );
}

/** The rules for a missing request, those `schema` explains left out. */
function absentRules(endpoint, schema) {
  const refusals = ["none", "null"].map((name) => {
    const probe = probeAt(endpoint, name);
    const isExplained = schema && judged(endpoint, probe ?? {}, schema);
    return isExplained?.issues ? undefined : refusalAt(endpoint, name);
  });
  const [none, asNull] = refusals;
  return [
    ...(none === undefined ? [] : [{ cause: "noRequest", error: none }]),
    ...(asNull === undefined || sameJson(none, asNull)
      ? []
      : [{ cause: "nullRequest", error: asNull }]),
  ];
}

/** What a function says that finds a request where it expects a signal. */
const NOT_A_SIGNAL = "signal.addEventListener is not a function";

/**
 * The rule for a function that takes no request, or none beside an optional
 * path parameter: it takes the one it is given for its abort signal.
 */
function strayRequestRules(endpoint) {
  const probes = endpoint.probes ?? [];
  const refused = probes.find(
    (probe) => probe.outcome?.error?.message === NOT_A_SIGNAL
  );
  if (refused === undefined) return [];
  const error = refusalOf(refused.outcome.error, endpoint);
  const takesOne = probes.some(
    (probe) => probe.requests?.length > 0 && !isAbsent(probe.input?.body)
  );
  if (!takesOne) return [{ cause: "strayRequest", error }];
  const { param } = endpoint.callShape.positional.find(
    (entry) => entry.optional
  );
  return [{ cause: "strayRequest", name: param, error }];
}

/** Whether a falsy value got through where `field` was one of `kinds`. */
function takesFalsy(endpoint, field, kinds) {
  const isTaken = (name) =>
    (endpoint.probes ?? []).some(
      (probe) => probe.name === `${name}@${field}` && probe.outcome?.ok
    );
  return (
    (kinds.includes("scalar") && isTaken("zero")) ||
    (kinds.includes("string") && isTaken("emptyText"))
  );
}

/** The rules, all those of one field together: it is read once. */
function byField(rules) {
  if (rules.some(({ fields }) => fields === undefined)) return rules;
  const nameOf = ({ fields }) => fields[0][0];
  const names = [...new Set(rules.map(nameOf))];
  return names.flatMap((name) => rules.filter((rule) => nameOf(rule) === name));
}

/** A probe that leaves one field out, or gives it one odd value. */
const ODD_FIELD =
  /^(?:drop|nulls|holes|objects|lists|unlisted|listAsText|listAsNumber|listAsObject)@(.+)$/;

/** What JavaScript finds in a field. */
function kindOf(value) {
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  if (Array.isArray(value)) return value.includes(null) ? "holed" : "list";
  const kind = typeof value;
  return kind === "number" || kind === "boolean" ? "scalar" : kind;
}

/** How V8 names a value for which the code has no name. */
function calledValue(value) {
  const kind = typeof value;
  if (kind === "string") return `string "${value}"`;
  return kind === "object" && value !== null ? kind : `${kind} ${value}`;
}

/** `error` with `{value}` where it names the value itself. */
function namingValue(error, value) {
  const called = `${calledValue(value)} is not iterable`;
  const message = error.message.replace(called, "{value} is not iterable");
  return { ...error, message };
}

/**
 * The rules for fields a function reads without looking what is in them:
 * `for (const file of req.files)` trips over a missing field, a `null` and an
 * object. Each probe gave one field one odd value.
 */
function oddFieldRules(endpoint) {
  const rules = [];
  for (const { name, called } of endpoint.probes ?? []) {
    const [, field] = ODD_FIELD.exec(name) ?? [];
    const raised = field && refusalAt(endpoint, name);
    if (raised?.name !== "TypeError") continue;
    const value = called.body?.[field];
    const error = namingValue(raised, value);
    const known = rules.find(
      (rule) => rule.fields[0][0] === field && sameJson(rule.error, error)
    );
    const { kinds } = known ?? { kinds: [] };
    if (!kinds.includes(kindOf(value))) kinds.push(kindOf(value));
    if (known) continue;
    rules.push({ cause: "oddField", fields: [[field]], kinds, error });
  }
  for (const rule of rules) {
    // `if (values)`, before the code that trips over them.
    const [path] = rule.fields;
    if (takesFalsy(endpoint, path[0], rule.kinds)) rule.when = { path };
  }
  return firstFirst(rules, refusalAt(endpoint, "nulls"));
}

/** The rules, that of the field the function reads first before the others. */
function firstFirst(rules, error) {
  const isFirst = (rule) =>
    error !== undefined &&
    rule.kinds.includes("null") &&
    sameJson(rule.error, error);
  return [...rules.filter(isFirst), ...rules.filter((rule) => !isFirst(rule))];
}

/** The client options some probe went without. */
function lackedOptions(endpoint) {
  return (endpoint.probes ?? []).flatMap((probe) => {
    const [, option] = /^without@(\w+)$/.exec(probe.name) ?? [];
    return option === undefined ? [] : [option];
  });
}

/**
 * Which is noticed first: that the request is missing, or what is wrong with
 * the client of `probe`, which says `error`?
 */
function isAfterRequest(endpoint, probe, error) {
  return ["none", "null"].some((name) => {
    const request = refusalAt(endpoint, name);
    const both = refusalAt(endpoint, `${probe}:${name}`);
    return request && sameJson(both, request) && !sameJson(both, error);
  });
}

/**
 * The rules of a package that parses its base URL, for one that is no URL:
 * most let `fetch` find out. `{value}` is that URL. One that also looks for a
 * step in its path by itself says so without its usual words for a request
 * that failed.
 */
function baseRules(endpoint) {
  const probe = endpoint.probes?.find(({ name }) => /^lost@\w+$/.test(name));
  const error = probe && refusalAt(endpoint, probe.name);
  if (error?.extra?.code !== "ERR_INVALID_URL") return [[], []];
  const [given] = Object.values(probe.options);
  const extra = Object.fromEntries(
    Object.entries(error.extra).map(([key, value]) => [
      key,
      value === given ? "{value}" : value,
    ])
  );
  const stepped = refusalAt(endpoint, "base@up");
  const rules = [
    ...(stepped?.name === "TypeError"
      ? [{ cause: "steppedBase", error: stepped }]
      : []),
    { cause: "badBase", error: { ...error, extra } },
  ];
  return isAfterRequest(endpoint, probe.name, error)
    ? [[], rules]
    : [rules, []];
}

/** The rules for missing options: `[before, after]` those for the request. */
function optionRules(endpoint, optionKey) {
  const before = [];
  const after = [];
  for (const option of lackedOptions(endpoint)) {
    const error = refusalAt(endpoint, `without@${option}`);
    if (error === undefined) continue;
    const blank = refusalAt(endpoint, `blank@${option}`);
    const rule = {
      ...(option === optionKey
        ? { cause: "noCredential" }
        : { cause: "noOption", name: option }),
      error,
      ...(blank === undefined || sameJson(blank, error) ? {} : { blank }),
    };
    const isAfter = isAfterRequest(endpoint, `without@${option}`, error);
    (isAfter ? after : before).push(rule);
  }
  return [before, after];
}

/**
 * The rule of a package that holds the options of its client against their
 * schema, a missing key included.
 */
function clientRules(endpoint, factoryName) {
  const probe = endpoint.probes?.find(({ name }) => /^timeout@/.test(name));
  if (probe === undefined) return [];
  const { name, message } = probe.outcome.error;
  if (name !== "ZodError") throw new Error(`${endpoint.dotPath}: ${message}`);
  const check = `${factoryName.replace("create", "")}OptionsSchema`;
  return [{ cause: "badOptions", check, error: { name, message: "{json}" } }];
}

/**
 * What the endpoint refuses before it sends anything, first check first.
 * `client` says how its client is made. `own` holds the package's own
 * checks: those it makes before it holds the request against its schema, and
 * those after. `places` is what `usualPlaces` says of the provider.
 */
export function inferRefusals(endpoint, client, own, places) {
  const schema = schemaRule(endpoint, places);
  const [before, after] = optionRules(endpoint, client.optionKey);
  const [first, last] = baseRules(endpoint);
  return [
    ...clientRules(endpoint, client.factoryName),
    ...before,
    ...first,
    ...own.first,
    ...absentRules(endpoint, schema),
    ...(schema === undefined ? [] : [schema]),
    ...after,
    ...strayRequestRules(endpoint),
    ...byField([...oddFieldRules(endpoint), ...own.then]),
    ...last,
  ];
}

/** Every text that may stand in for a credential: none, or a part of a URL. */
function standIns(probe) {
  const { pathname } = new URL(probe.requests[0].url);
  return ["", ...pathname.split("/").filter((piece) => piece !== "")];
}

/**
 * What `binding` sends for a client without a credential, where that is not
 * the text `undefined`: headers left out, or another text in its place.
 * `isRight` tells whether a binding explains some probes.
 */
export function inferKeyless(binding, endpoint, optionKey, isRight) {
  const probes = (endpoint.probes ?? []).filter(
    (probe) =>
      [`without@${optionKey}`, `blank@${optionKey}`].includes(probe.name) &&
      probe.requests?.length === 1
  );
  if (probes.length === 0 || isRight(binding, probes)) return undefined;
  const sent = new Set(probes[0].requests[0].headers.map(([name]) => name));
  const drops = (binding.headers ?? [])
    .filter((slot) => slot.value?.includes("{credential}"))
    .map((slot) => slot.name)
    .filter((name) => !sent.has(name));
  const candidates = [
    { drops },
    ...standIns(probes[0]).map((text) => ({ text })),
  ];
  const keyless = candidates.find((rule) =>
    isRight({ ...binding, keyless: rule }, probes)
  );
  return keyless ?? null;
}
