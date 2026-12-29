// The small rules: names of headers, what is still live in a recording,
// checkpoints, outcomes, and what Polly calls things.
import { chooser, collection } from "./lib.mjs";
import { textMaker, URLS } from "./texts.mjs";

const HEADER_WORDS = [
  "authorization",
  "x",
  "xi",
  "api",
  "key",
  "goog",
  "amz",
  "security",
  "token",
  "poly",
  "builder",
  "relay",
  "relayer",
  "signature",
  "nonce",
  "passphrase",
  "secret",
  "address",
  "timestamp",
  "cookie",
  "set",
  "cf",
  "ray",
  "request",
  "id",
  "requestid",
  "trace",
  "ratelimit",
  "rate",
  "limit",
  "organization",
  "project",
  "openai",
  "content",
  "type",
];

function names(choose) {
  const spelled = [
    (word) => word,
    (word) => word.toUpperCase(),
    (word) => word[0].toUpperCase() + word.slice(1),
  ];
  return () => {
    const spell = choose.pick(spelled);
    const words = Array.from({ length: choose.below(4) + 1 }, () =>
      spell(choose.pick(HEADER_WORDS))
    );
    return words.join(choose.pick(["-", "-", "-", "_", ""]));
  };
}

async function headerNames(choose) {
  const vectors = collection("rules-names");
  const name = names(choose);
  const given = ["", "constructor", "K\u00c4Y", "\u0130d", undefined];
  const all = [...given, ...Array.from({ length: 700 }, name)];
  for (const one of all) {
    for (const fn of [
      "isSensitiveRequestHeaderName",
      "isSensitiveResponseHeaderName",
      "persistedRequestHeaderPlaceholder",
    ]) {
      await vectors.add(fn, { name: one });
    }
  }
  vectors.write();
}

function checkpoint(choose, texts) {
  const fields = {
    signature: () => choose.pick(["***", "s1", "", 7, null]),
    url: () => choose.pick([...URLS, "/a?b=1#c", "/a#c?b=1", 3]),
    name: texts.word,
  };
  const kept = Object.entries(fields).filter(() => choose.chance(0.8));
  return Object.fromEntries(kept.map(([name, make]) => [name, make()]));
}

/** A body with a checkpoint somewhere in it. */
function answer(choose, texts, depth = 3) {
  const { chance, many, pick } = choose;
  if (depth === 0) return texts.word();
  const deeper = () => answer(choose, texts, depth - 1);
  return pick([
    () => ({ checkpoint: checkpoint(choose, texts) }),
    () => ({ [texts.name()]: deeper(), checkpoint: deeper() }),
    () => many(3, deeper),
    () => ({ "a.b": deeper(), $x: chance(0.5) ? deeper() : null }),
    () => pick([1, true, null, "text"]),
  ])();
}

async function checkpoints(choose) {
  const texts = textMaker(choose);
  const vectors = collection("rules-checkpoints");
  for (let at = 0; at < 500; at += 1) {
    await vectors.add("redactFalCheckpoints", { value: answer(choose, texts) });
  }
  const text = () =>
    choose.pick([
      () => JSON.stringify(answer(choose, texts)),
      () => "no json",
      () => undefined,
    ])();
  const entry = () => ({ response: { content: { text: text() } } });
  for (let at = 0; at < 300; at += 1) {
    const entries = choose.many(4, entry);
    await vectors.add("findLiveFalCheckpoints", { har: { log: { entries } } });
  }
  await vectors.add("findLiveFalCheckpoints", { har: null });
  await vectors.add("findLiveFalCheckpoints", { har: { log: { entries: 1 } } });
  vectors.write();
}

async function requestSecrets(choose) {
  const vectors = collection("rules-secrets");
  const name = names(choose);
  const known = ["Authorization", "x-api-key", "XI-API-KEY", "poly-nonce"];
  const header = () => ({
    name: choose.chance(0.6) ? choose.pick(known) : name(),
    value: choose.pick(["***", "Bearer ***", "Key ***", "live", ""]),
  });
  const entry = () =>
    choose.pick([
      () => ({ request: { headers: choose.many(5, header) } }),
      () => ({ request: {} }),
      () => null,
    ])();
  for (let at = 0; at < 300; at += 1) {
    const har = { log: { entries: choose.many(4, entry) } };
    await vectors.add("findUnredactedRequestSecrets", { har });
  }
  await vectors.add("findUnredactedRequestSecrets", { har: {} });
  vectors.write();
}

const ENVELOPES = [
  '{"code":200,"data":{}}',
  '{"code":422,"msg":"no"}',
  '{"code":"422"}',
  '{"code":200.0}',
  '{"error":null}',
  '{"error":{"message":"no"}}',
  '{"error":false}',
  "[1]",
  "null",
  "{",
  "",
  '"text"',
];

async function outcomes(choose) {
  const vectors = collection("rules-outcomes");
  const content = () => {
    const text = choose.pick(ENVELOPES);
    return choose.pick([
      () => ({ text }),
      () => ({
        text: Buffer.from(text).toString("base64"),
        encoding: "base64",
      }),
      () => ({ text, encoding: "base64" }),
      () => ({}),
    ])();
  };
  const statuses = [200, 201, 299, 300, 199, 0, 404, "200", "abc", null, 200.5];
  for (let at = 0; at < 600; at += 1) {
    const entry = {
      response: { status: choose.pick(statuses), content: content() },
    };
    const provider = choose.pick(["kie", "xai", "fal", "constructor"]);
    await vectors.add("exchangeSucceeded", { provider, entry });
    await vectors.add("responseObject", { entry });
  }
  for (const entry of [{}, { response: {} }, { response: { status: 200 } }]) {
    await vectors.add("exchangeSucceeded", { provider: "kie", entry });
    await vectors.add("responseObject", { entry });
  }
  vectors.write();
}

const QUERIES = [
  "",
  "?",
  "?a=1&b=2",
  "?b=2&a=1",
  "?a=1&a=2",
  "?a[]=1&a[]=2",
  "?a[b]=1&a[c][d]=2",
  "?a[0]=x&a[2]=y",
  "?a=%20x+y&%C3%BC=%E2%82%AC",
  "?a",
  "?a=&b",
  "?q=x%26y%3Dz",
  "?a.b=1",
  "?a=1#part",
];

async function polly(choose) {
  const texts = textMaker(choose);
  const vectors = collection("rules-polly");
  const name = names(choose);
  const header = () => ({
    name: choose.chance(0.3) ? "Content-Type" : name(),
    value: texts.word(),
  });
  const options = () =>
    choose.pick([
      () => undefined,
      () => ({}),
      () => ({ headers: false }),
      () => ({ body: false }),
      () => ({ excludeHeaders: ["content-type"] }),
      () => ({ excludeHeaders: [], body: true }),
    ])();
  for (let at = 0; at < 900; at += 1) {
    const url = `https://API.host.test/v1/${choose.pick(["a", "a b", "ü"])}`;
    const text = choose.chance(0.6) ? texts.body() : undefined;
    const request = {
      method: choose.pick(["get", "POST", "Delete"]),
      url: `${url}${choose.pick(QUERIES)}`,
      headers: choose.many(5, header),
      ...(text === undefined ? {} : { postData: { text } }),
    };
    await vectors.add("pollyEntryId", {
      entry: { request },
      options: options(),
    });
  }
  await vectors.add("pollyEntryId", {
    entry: { request: { method: "GET", url: "/relative", headers: [] } },
  });
  const words = ["openai", "chat completions", "größe", "\u{1f600}", "a_b-c"];
  for (let at = 0; at < 300; at += 1) {
    const parts = Array.from({ length: choose.below(3) + 1 }, () =>
      Array.from({ length: choose.below(8) + 1 }, () =>
        choose.pick(words)
      ).join(choose.pick([" ", "-", ""]))
    );
    await vectors.add("pollyRecordingDir", { name: parts.join("/") });
  }
  await vectors.add("pollyRecordingDir", { name: "" });
  for (let at = 0; at < 300; at += 1) {
    const identifiers = {
      method: "POST",
      url: choose.pick(URLS),
      ...(choose.chance(0.5) ? { body: texts.body() } : {}),
      ...(choose.chance(0.5)
        ? { headers: { referer: choose.pick(URLS), b: texts.word() } }
        : {}),
    };
    await vectors.add("redactedRequestId", { identifiers });
  }
  await vectors.add("redactedRequestId", { identifiers: undefined });
  vectors.write();
}

export async function generate() {
  await headerNames(chooser(1));
  await checkpoints(chooser(2));
  await requestSecrets(chooser(3));
  await outcomes(chooser(4));
  await polly(chooser(5));
}
