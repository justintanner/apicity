// The rules for requests that get no answer, learned from what each call
// ended with when `silence.mjs` left one of its requests unanswered.
import { sameJson } from "./answers.mjs";
import { BROKEN, FAILED, LOST } from "./silence.mjs";

const ABORTED = "This operation was aborted";
const REASONS = [LOST, BROKEN, ABORTED];

/** The error a call ended with, its stream's error when it gave a stream. */
function errorOf(outcome) {
  if (outcome?.ok) return outcome.value?.$error;
  return outcome?.error;
}

/** What a description of an error has that is no part of its wording. */
const MARKS = ["noRetry", "bodyIsError"];

function unmarked(error) {
  const others = Object.entries(error).filter(
    ([name]) => !MARKS.includes(name)
  );
  return Object.fromEntries(others);
}

function isRaw({ name, message }) {
  return REASONS.includes(message) && /^(Type|Abort)Error$/.test(name);
}

/**
 * The error as a rule: `{error}` stands for what `fetch` raised, `{reason}`
 * for its message, `{url}` for the request's URL. `undefined` for the error
 * of `fetch` itself, which the package lets through.
 */
function wordingOf(outcome, url) {
  const error = errorOf(outcome);
  if (error === undefined || isRaw(error)) return undefined;
  const { name, message, status, body, ...extra } = unmarked(error);
  const text = REASONS.reduce(
    (said, reason) =>
      said
        .replace(`TypeError: ${reason}`, "{error}")
        .replace(`AbortError: ${reason}`, "{error}")
        .replace(reason, "{reason}"),
    message.replace(url, "{url}")
  );
  return {
    name,
    message: text,
    status,
    body,
    extra: Object.keys(extra).length > 0 ? extra : undefined,
  };
}

function isKnown(outcome) {
  return outcome !== undefined && outcome.stuck === undefined;
}

/** Whether nothing came of it: the package made up for it. */
function isMadeGood(outcome) {
  return outcome?.ok === true && errorOf(outcome) === undefined;
}

/**
 * What the package makes of an error of its own class: nothing when it lets
 * it through, else another message for it, or the error for a lost connection.
 */
function ownRule({ own, raised }) {
  const { message, ...rest } = unmarked(errorOf(own));
  const { message: said, ...others } = raised;
  if (!sameJson(rest, others)) return { wrapsOwn: true };
  if (message === said) return {};
  return { ownMessage: message.replace(String(raised.status), "{status}") };
}

/**
 * The wording for an error answer that breaks off, when it is not the one for
 * a good answer. Its status is the answer's own unless the rule names one.
 */
function failedWording({ cut, lost, failedCut, url }) {
  const failed = wordingOf(failedCut, url);
  // What a stream says when it breaks off is another matter.
  const usual = wordingOf(cut.ok ? lost : cut, url);
  if (failed === undefined || sameJson(failed, usual)) return undefined;
  const { status, message, ...rest } = failed;
  return {
    ...rest,
    message: message
      .replace(String(FAILED.status), "{status}")
      .replace(FAILED.statusText, "{statusText}"),
    status: status === FAILED.status ? undefined : status,
  };
}

/**
 * The rule for one request of a call, as far as the call shows it: how it is
 * worded does not show when the package sends another one in its place.
 */
function ruleOf(said) {
  const { beside, timed } = said;
  const zero = timed.find(({ options }) => options.timeout === 0);
  const rule = {
    timeoutMs: said.timers[0]?.delay,
    timesBody: said.timesBody || undefined,
    zeroIsNone: zero.timers[0]?.delay > 0 || undefined,
  };
  const { lost, late, failedCut } = said;
  if (!isMadeGood(lost)) rule.lost = wordingOf(lost, said.url);
  if (!isMadeGood(late)) rule.late = wordingOf(late, said.url);
  if (!isMadeGood(failedCut)) rule.failed = failedWording(said);
  if (errorOf(lost)?.bodyIsError) rule.raisedIsBody = true;
  if (!isMadeGood(said.own)) Object.assign(rule, ownRule(said));
  if (beside !== undefined) rule.yields = !isKnown(beside) || undefined;
  if (isKnown(said.stopped)) rule.stopped = wordingOf(said.stopped, said.url);
  // An answer nobody reads, or that is read later, says nothing here.
  if (said.cut.ok !== true) rule.cut = wordingOf(said.cut, said.url);
  return rule;
}

/** Whether a header that is not there is noticed before the broken body. */
function isJudgedByItsHead({ cut, bareCut }) {
  const [usual, bare] = [errorOf(cut), errorOf(bareCut)];
  return usual !== undefined && bare !== undefined && !sameJson(usual, bare);
}

/** What does not fit the rules at all. */
function oddities(said) {
  const { timers, timed, late, withheld, failedCut } = said;
  const [set] = timed;
  const found = [];
  const failed = errorOf(failedCut);
  if (failed?.status === undefined && failed && !isRaw(failed)) {
    found.push("an error answer that breaks off has no status");
  }
  if (failed && isRaw(failed) && wordingOf(said.cut, said.url)) {
    found.push("only an error answer that breaks off is raised as it came");
  }
  if (timers.length > 1) found.push(`${timers.length} timers at once`);
  if (timers.length > 0 && set.timers[0]?.delay !== set.options.timeout) {
    found.push("its timer does not follow the option");
  }
  if (timed.some(({ beside }) => beside?.stuck)) {
    found.push("a timer that is asked for gives way to a signal");
  }
  if (withheld && !sameJson(errorOf(withheld), errorOf(late))) {
    found.push("a late body is worded unlike a late answer");
  }
  return found;
}

/** What a call need not show of its rule. */
const HIDDEN = [
  "lost",
  "late",
  "raisedIsBody",
  "failed",
  "ownMessage",
  "wrapsOwn",
  "stopped",
  "cut",
  "yields",
];

/** Whether two rules agree wherever both say something. */
function agrees(one, other) {
  const names = new Set([...Object.keys(one), ...Object.keys(other)]);
  return [...names].every(
    (name) =>
      sameJson(one[name], other[name]) ||
      (HIDDEN.includes(name) && !(name in one && name in other))
  );
}

/** `rule` in the list, joined with one that says the same as far as known. */
function placed(rules, rule) {
  const at = rules.findIndex((known) => agrees(known, rule));
  if (at < 0) return rules.push(rule) - 1;
  Object.assign(rules[at], rule);
  return at;
}

/** The list without what repeats its last entry. */
function shortened(places) {
  const out = [...places];
  while (out.length > 1 && out.at(-1) === out.at(-2)) out.pop();
  return out;
}

/**
 * The field of the request that says for how many seconds the server may hold
 * it, and what else makes the package wait longer or shorter.
 */
function heldBy({ held, steps }) {
  const isSeconds = ({ value, timers }) =>
    timers[0]?.delay === steps[0].timers[0]?.delay + value * 1000;
  const [first, ...others] = held.filter(isSeconds);
  const strange = [...held.filter((one) => !isSeconds(one)), ...others];
  const odd = strange.map(({ field }) => `its timer depends on ${field}`);
  return { field: first?.field, odd };
}

/**
 * Learn one endpoint's rules: adds them to `rules`, and returns the fields
 * of its record and what did not fit.
 */
export function learnSilence(rules, said) {
  const steps = said.steps.length > 0 ? said.steps : [said.stream];
  const places = shortened(steps.map((step) => placed(rules, ruleOf(step))));
  const odd = steps.flatMap(oddities);
  const ids = said.steps.map(({ timers }) => timers[0]?.id);
  const isShared = ids.length > 1 && ids.every((id) => id === ids[0]);
  if (said.stream && !agrees(ruleOf(said.stream), ruleOf(steps[0]))) {
    odd.push("its stream has rules of its own");
  }
  const isHeadFirst = steps.some(isJudgedByItsHead);
  const { cut, url } = said.stream ?? {};
  const waits = heldBy(said);
  odd.push(...waits.odd);
  // A body that is handed on breaks off in the hands of the caller.
  const isUnread = steps.every(
    (step) => step.cut.ok && !JSON.stringify(step.cut).includes(BROKEN)
  );
  return {
    fields: {
      silence: sameJson(places, [0]) ? undefined : places,
      oneTimer: isShared || undefined,
      heldBy: waits.field,
      unread: isUnread || undefined,
      headFirst: isHeadFirst || undefined,
      wrapsCut: said.stream && wordingOf(cut, url) ? true : undefined,
    },
    odd,
  };
}

const KINDS = [
  "lost",
  "own",
  "late",
  "beside",
  "told",
  "withheld",
  "stopped",
  "quit",
  "cut",
  "failedCut",
  "failedLate",
  "failedQuit",
  "bareCut",
];

/** What one call says of a silence: its timer, and how it ended each time. */
function silenceOf(said, step) {
  const { timers, timesBody, raised } = said;
  const outcomes = KINDS.filter((kind) => said[kind] !== undefined);
  const isTold = (kind) => kind === "beside" || isKnown(said[kind]);
  return {
    step,
    timers,
    timesBody,
    raised,
    ...Object.fromEntries(
      outcomes.filter(isTold).map((kind) => [kind, said[kind]])
    ),
  };
}

/** Golden vectors: one for each request of a call left without an answer. */
export function silenceVectors(endpoint, said) {
  const { provider, method, dotPath } = endpoint;
  const { signal, held, stream } = said;
  const vector = (name, probe, input, silence) => ({
    provider,
    method,
    dotPath,
    name: `silent@${name}`,
    input,
    options: probe.options,
    without: probe.without,
    responder: probe.response === "inline" ? probe.responder : probe.response,
    silence: { signal, ...silence },
  });
  /** That of one request, and those of clients with a timeout of their own. */
  const vectorsAt = (place, called, seen, step) => {
    const probe = endpoint.probes.find(({ name }) => name === called);
    const { input } = probe;
    const timed = seen.timed.filter(({ timers }) => timers.length > 0);
    return [
      vector(place, probe, input, silenceOf(seen, step)),
      ...timed.map(({ options, ...one }) => {
        const asked = { ...probe, options: { ...probe.options, ...options } };
        const name = `${place}:timeout=${options.timeout}`;
        const silence = { ...one, timesBody: seen.timesBody };
        return vector(name, asked, input, silenceOf(silence, step));
      }),
    ];
  };
  const probe = endpoint.probes.find(({ name }) => name === said.probe);
  return [
    ...said.steps.flatMap((seen, step) =>
      vectorsAt(step, said.probe, seen, step)
    ),
    ...(stream ? vectorsAt("0:stream", stream.probe, stream, 0) : []),
    ...held.map(({ field, input, ...one }) => {
      const silence = { ...one, timesBody: said.steps[0].timesBody };
      return vector(`0:${field}`, probe, input, silenceOf(silence, 0));
    }),
  ];
}
