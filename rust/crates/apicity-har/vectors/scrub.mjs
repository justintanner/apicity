// Recordings with credentials in every place the package looks for them.
import { chooser, collection } from "./lib.mjs";
import { textMaker, URLS } from "./texts.mjs";

const REQUEST_HEADERS = [
  "Authorization",
  "authorization",
  "X-Api-Key",
  "xi-api-key",
  "x-goog-api-key",
  "x-amz-security-token",
  "api-key",
  "POLY_API_KEY",
  "POLY-SIGNATURE",
  "poly_builder_signature",
  "X-Relayer-Token",
  "relay-id",
  "Cookie",
  "cookie",
  "Content-Type",
  "accept",
  "referer",
  "constructor",
];
const RESPONSE_HEADERS = [
  "content-type",
  "Set-Cookie",
  "CF-Ray",
  "origin-cf-ray",
  "x-request-id",
  "Request-Id",
  "openai-organization",
  "x-project-name",
  "X-RateLimit-Remaining",
  "ratelimit-reset",
  "x-rate-limit-limit",
  "x-amzn-RequestId",
  "traceparent",
  "date",
  "Location",
  "x-dashscope-apikeyid",
  "X-DashScope-Uid",
  "x-dashscope-bwid",
  "x-dashscope-workspace",
  "x-dashscope-inner-flow-control-meta",
  "x-dashscope-inner-user-meta",
  "x-mbx-uuid",
  "x-kept",
];
const HOSTS = [
  "https://clob.polymarket.com/order",
  "https://clob.polymarket.com/auth/api-key?x=1",
  "https://CLOB.polymarket.com/data",
  "https://api.telegram.org/bot123:token/sendInvoice",
  "https://api.telegram.org/bot123:token/getFile?file_id=9",
  "https://queue.fal.run/fal-ai/flux/dev",
  "https://api.fireworks.ai/v1/accounts/a/apiKeys",
  "https://api.openai.com/v1/responses?stream=true&a=%20b",
  "https://dashscope.aliyuncs.com/api/v1/uploads",
];
const MIMES = [
  "application/json",
  "application/json; charset=utf-8",
  "application/x-www-form-urlencoded",
  "text/event-stream",
  "text/plain",
  undefined,
];
const FLOW_CONTROL = [
  '{"user_id":"u1","user_spec":{"qps":1},"kept":2}',
  '{"user_id":7}',
  '{"user_id":"u1","user_spec":{"qps":1},',
  "[1]",
  "",
  '"user_spec": 12, "user_id" : "x"',
];

const optional = (choose, share, make) => (choose.chance(share) ? make() : {});

function recordings(choose) {
  const texts = textMaker(choose);
  const { chance, many, pick } = choose;

  const value = (name) => {
    if (/authorization/i.test(name)) {
      return pick(["Bearer t1", "Key k1", "key k2", "KEY", "***", ""]);
    }
    if (/flow-control/.test(name)) return pick(FLOW_CONTROL);
    return texts.word();
  };
  const header = (names) => {
    const name = pick(names);
    return { name, ...optional(choose, 0.95, () => ({ value: value(name) })) };
  };
  const url = () => (chance(0.8) ? pick(HOSTS) : pick(URLS));
  const cookie = () => ({ name: "session", value: texts.word() });

  /** The query list a recording keeps beside its URL. */
  function queryOf(address) {
    try {
      const pairs = [...new URL(address).searchParams];
      return pairs.map(([name, text]) => ({ name, value: text }));
    } catch {
      return [{ name: "Signature", value: "s" }];
    }
  }

  function postData() {
    return {
      mimeType: pick(MIMES),
      ...optional(choose, 0.9, () => ({ text: texts.body() })),
      ...optional(choose, 0.2, () => ({
        params: many(3, () => ({ name: texts.name(), value: texts.word() })),
      })),
    };
  }

  function request() {
    const address = url();
    return {
      method: pick(["GET", "POST"]),
      url: address,
      headers: many(6, () => header(REQUEST_HEADERS)),
      cookies: many(2, cookie),
      ...optional(choose, 0.8, () => ({ queryString: queryOf(address) })),
      ...optional(choose, 0.8, () => ({ postData: postData() })),
      bodySize: 5,
    };
  }

  function content() {
    const text = texts.body();
    return {
      mimeType: pick(MIMES) ?? "",
      size: text.length,
      ...optional(choose, 0.95, () => ({ text })),
    };
  }

  const response = () => ({
    status: 200,
    headers: many(6, () => header(RESPONSE_HEADERS)),
    cookies: many(2, cookie),
    content: content(),
    redirectURL: chance(0.8) ? "" : pick(URLS),
    bodySize: 5,
  });

  const entry = () => ({
    _id: "id",
    ...optional(choose, 0.97, () => ({ request: request() })),
    ...optional(choose, 0.97, () => ({ response: response() })),
    ...optional(choose, 0.2, () => ({
      _apicity: { kind: "http", error: { message: texts.word() } },
    })),
  });

  function meta() {
    return {
      provider: pick(["telegram", "polymarket", "fal", "openai"]),
      input: JSON.parse(texts.document()),
      ...optional(choose, 0.3, () => ({
        estimate: { usd: 1, a: texts.word() },
      })),
      ...optional(choose, 0.3, () => ({
        context: JSON.parse(texts.document()),
      })),
      ...optional(choose, 0.3, () => ({ error: { message: texts.word() } })),
    };
  }

  const har = () => ({
    log: {
      version: "1.2",
      entries: many(3, () => ({ request: request(), ...entry() })),
      ...optional(choose, 0.9, () => ({ _apicity: meta() })),
    },
  });

  return { entry, har, header };
}

const COUNTS = {
  redactPersistedHarSecrets: 2400,
  scrubEntry: 1000,
  scrubPolymarketAuthArtifacts: 500,
  scrubSensitiveRecording: 700,
  scrubSensitiveResponse: 100,
};

export async function generate() {
  const choose = chooser(20261229);
  const { entry, har, header } = recordings(choose);
  const recorded = collection("scrub-entries");
  for (const [fn, count] of Object.entries(COUNTS)) {
    const key = fn === "scrubEntry" ? "entry" : "recording";
    for (let at = 0; at < count; at += 1) {
      await recorded.add(fn, { [key]: entry() });
    }
  }
  recorded.write();

  const whole = collection("scrub-hars");
  for (let at = 0; at < 900; at += 1) {
    await whole.add("scrubHar", { har: har() });
  }
  whole.write();

  const lists = collection("scrub-headers");
  for (let at = 0; at < 250; at += 1) {
    await lists.add("scrubSensitiveRequestHeaders", {
      headers: choose.many(8, () => header(REQUEST_HEADERS)),
    });
    await lists.add("scrubSensitiveResponseHeaders", {
      headers: choose.many(8, () => header(RESPONSE_HEADERS)),
    });
  }
  lists.write();
}
