/**
 * The calls `check:runtimes` makes on every runtime, against its loopback
 * server. The script copies this file beside the packed packages, so the
 * `@apicity/*` imports resolve to those. It runs on Node 18, Bun, Deno and
 * Workers: no Node built-ins, and nothing newer than Node 18.
 */
const TIMEOUT_MS = 10_000;

function withTimeout(promise) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`no answer in ${TIMEOUT_MS} ms`)),
      TIMEOUT_MS
    );
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

const CHECKS = {
  // These must work synchronously before any promise-returning client call.
  "schema judgment": async () => {
    const { BinanceAvgPriceRequestSchema: schema } =
      await import("@apicity/binance/zod");
    if (
      schema.parse({ symbol: "ETH" }).symbol !== "ETH" ||
      schema.safeParse({ symbol: "" }).success !== false
    ) {
      throw new Error("unexpected schema verdict");
    }
  },
  "cost calculation": async () => {
    const { parseTtl } = await import("@apicity/cost");
    if (parseTtl("2m") !== 120) throw new Error("unexpected TTL");
  },
  "HAR response": async () => {
    const { responseObject } = await import("@apicity/har");
    const entry = {
      response: { status: 200, content: { text: '{"ok":true}' } },
    };
    if (responseObject(entry)?.ok !== true) throw new Error("unexpected body");
  },
  // `fetch` and JSON; the endpoint needs no credential.
  "keyless call": async (base) => {
    const { createBinance } = await import("@apicity/binance");
    const { serverTime } = await createBinance({
      baseURL: base,
    }).api.v3.time();
    if (serverTime !== 1) throw new Error(`serverTime was ${serverTime}`);
  },
  // `node:crypto`.
  "s3 signed call": async (base) => {
    const { createS3 } = await import("@apicity/s3");
    await createS3({
      accessKeyId: "id",
      secretAccessKey: "secret",
      region: "us-east-1",
      endpoint: base,
    }).buckets.list();
  },
  // The global `File`.
  "kie file upload": async (base) => {
    const { createKie } = await import("@apicity/kie");
    await createKie({
      apiKey: "key",
      uploadBaseURL: base,
    }).post.api.fileStreamUpload({
      file: new Blob(["x"]),
      filename: "a.png",
      uploadPath: "images",
    });
  },
  // The global `crypto`.
  "polymarket signed call": async (base) => {
    const { createPolymarket } = await import("@apicity/polymarket");
    await createPolymarket({
      clobBaseURL: base,
      clobAddress: "0x0000000000000000000000000000000000000001",
      clobApiKey: "key",
      clobApiSecret: "c2VjcmV0",
      clobApiPassphrase: "passphrase",
    }).get.clob.auth.banStatus.closedOnly();
  },
  // The global `WebSocket`.
  "xai ws.v1.realtime": async (base) => {
    const { createXai } = await import("@apicity/xai");
    const connection = createXai({
      apiKey: "key",
      baseURL: base,
    }).ws.v1.realtime();
    const events = connection[Symbol.asyncIterator]();
    const { value } = await withTimeout(events.next());
    connection.close();
    if (value?.type !== "session.created") {
      throw new Error(`first event was ${JSON.stringify(value)}`);
    }
  },
  // The key on that socket: a header or, in Workers, a subprotocol.
  "xai ws.v1.realtime sign-in": async (base) => {
    const { createXai } = await import("@apicity/xai");
    const connection = createXai({
      apiKey: "key",
      baseURL: base,
    }).ws.v1.realtime({ model: "model" });
    const events = connection[Symbol.asyncIterator]();
    const { value } = await withTimeout(events.next());
    connection.close();
    if (!value?.signed_in) {
      throw new Error(`the server got no key: ${JSON.stringify(value)}`);
    }
  },
  // The `ws` package, which every `/realtime` subpath uses.
  "realtime subpath": async (base) => {
    const { connectOpenAiRealtime } = await import("@apicity/openai/realtime");
    let receive;
    const event = new Promise((resolve) => (receive = resolve));
    const connection = await connectOpenAiRealtime({
      apiKey: "key",
      model: "model",
      baseURL: base.replace(/^http/, "ws"),
      onEvent: receive,
    });
    const { type } = await withTimeout(event);
    connection.close();
    if (type !== "session.created") throw new Error(`first event was ${type}`);
  },
};

/** Runs every check and returns `{ [name]: null | "error message" }`. */
export async function runChecks(base) {
  const results = {};
  for (const [name, check] of Object.entries(CHECKS)) {
    try {
      await check(base);
      results[name] = null;
    } catch (error) {
      results[name] = String(error);
    }
  }
  return results;
}
