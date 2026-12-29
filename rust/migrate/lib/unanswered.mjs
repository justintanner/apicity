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
  const { name, message, status, body, ...extra } = error;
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

/** The rule for one request of a call, as far as the call shows it. */
function ruleOf(said) {
  const rule = {
    timeoutMs: said.timers[0]?.delay,
    timesBody: said.timesBody || undefined,
    lost: wordingOf(said.lost, said.url),
    late: wordingOf(said.late, said.url),
    failed: failedWording(said),
  };
  // Whether a function takes no signal shows only in that nothing stops it.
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
  const { timers, oddTimers, late, withheld, failedCut } = said;
  const found = [];
  const failed = errorOf(failedCut);
  if (failed?.status === undefined && failed && !isRaw(failed)) {
    found.push("an error answer that breaks off has no status");
  }
  if (failed && isRaw(failed) && wordingOf(said.cut, said.url)) {
    found.push("only an error answer that breaks off is raised as it came");
  }
  if (timers.length > 1) found.push(`${timers.length} timers at once`);
  if (timers.length > 0 && oddTimers[0]?.delay !== 1234) {
    found.push("its timer does not follow the option");
  }
  if (withheld && !sameJson(errorOf(withheld), errorOf(late))) {
    found.push("a late body is worded unlike a late answer");
  }
  return found;
}

/** What a call need not show of its rule. */
const HIDDEN = ["stopped", "cut"];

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
  // A body that is handed on breaks off in the hands of the caller.
  const isUnread = steps.every(
    (step) => step.cut.ok && !JSON.stringify(step.cut).includes(BROKEN)
  );
  return {
    fields: {
      silence: sameJson(places, [0]) ? undefined : places,
      oneTimer: isShared || undefined,
      unread: isUnread || undefined,
      headFirst: isHeadFirst || undefined,
      wrapsCut: said.stream && wordingOf(cut, url) ? true : undefined,
    },
    odd,
  };
}

const KINDS = [
  "lost",
  "late",
  "withheld",
  "stopped",
  "quit",
  "cut",
  "failedCut",
  "failedLate",
  "failedQuit",
  "bareCut",
];

/** Golden vectors: one for each request of a call left without an answer. */
export function silenceVectors(endpoint, said) {
  const { provider, method, dotPath } = endpoint;
  const steps = said.steps.map((step, index) => [said.probe, step, index]);
  if (said.stream) steps.push([said.stream.probe, said.stream, 0, ":stream"]);
  return steps.map(([name, step, index, tail = ""]) => {
    const probe = endpoint.probes.find((one) => one.name === name);
    const outcomes = KINDS.filter((kind) => isKnown(step[kind])).map((kind) => [
      kind,
      step[kind],
    ]);
    return {
      provider,
      method,
      dotPath,
      name: `silent@${index}${tail}`,
      input: probe.input,
      options: probe.options,
      without: probe.without,
      responder: probe.response === "inline" ? probe.responder : probe.response,
      silence: {
        step: index,
        timers: step.timers,
        timesBody: step.timesBody,
        ...Object.fromEntries(outcomes),
      },
    };
  });
}
