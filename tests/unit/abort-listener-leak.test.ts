import { getEventListeners } from "node:events";
import { describe, expect, it } from "vitest";

import { PROVIDERS } from "../../packages/cli/src/providers";
import { createAgnes } from "../../packages/provider/agnes/src/index";
import { createAlibaba } from "../../packages/provider/alibaba/src/index";
import { createAnthropic } from "../../packages/provider/anthropic/src/index";
import { createB2 } from "../../packages/provider/b2/src/index";
import { createBach } from "../../packages/provider/bach/src/index";
import { createBinance } from "../../packages/provider/binance/src/index";
import { createDoltHub } from "../../packages/provider/dolthub/src/index";
import { createDropbox } from "../../packages/provider/dropbox/src/index";
import { createElevenLabs } from "../../packages/provider/elevenlabs/src/index";
import { createElevenLabsContext } from "../../packages/provider/elevenlabs/src/transport";
import { createEndless } from "../../packages/provider/endless/src/index";
import { createFal } from "../../packages/provider/fal/src/index";
import { createFirecrawl } from "../../packages/provider/firecrawl/src/index";
import { createFireworks } from "../../packages/provider/fireworks/src/index";
import { createFlow2Api } from "../../packages/provider/flow2api/src/index";
import { createFreeMediaUpload } from "../../packages/provider/free-media-upload/src/index";
import { createGoogle } from "../../packages/provider/google/src/index";
import { createGoogleFlow } from "../../packages/provider/googleflow/src/index";
import { createKie } from "../../packages/provider/kie/src/index";
import { createKimiCoding } from "../../packages/provider/kimicoding/src/index";
import { createMachGen } from "../../packages/provider/machgen/src/index";
import { createMeta } from "../../packages/provider/meta/src/index";
import { createNunchux } from "../../packages/provider/nunchux/src/index";
import { createOmkar } from "../../packages/provider/omkar/src/index";
import { createOpenAi } from "../../packages/provider/openai/src/index";
import { createOpenF1 } from "../../packages/provider/openf1/src/index";
import { createOpenLigaDB } from "../../packages/provider/openligadb/src/index";
import { createRequestHelpers } from "../../packages/provider/polymarket/src/_helpers";
import { createPolymarket } from "../../packages/provider/polymarket/src/index";
import { createClobTrader } from "../../packages/provider/polymarket/src/sign";
import { createQuo } from "../../packages/provider/quo/src/index";
import { createS3 } from "../../packages/provider/s3/src/index";
import { createSimpleFunctions } from "../../packages/provider/simplefunctions/src/index";
import { createTelegram } from "../../packages/provider/telegram/src/index";
import { createTheSportsDB } from "../../packages/provider/thesportsdb/src/index";
import { createTiktokCreativeCenter } from "../../packages/provider/tiktok-creative-center/src/index";
import { createWaveSpeed } from "../../packages/provider/wavespeed/src/index";
import { createX } from "../../packages/provider/x/src/index";
import { createXai } from "../../packages/provider/xai/src/index";
import { createYouTube } from "../../packages/provider/youtube/src/index";
import { createZaiCoding } from "../../packages/provider/zaicoding/src/index";

interface ProviderCase {
  call: (fetchImpl: typeof fetch, signal: AbortSignal) => Promise<unknown>;
  okResponse?: () => Response;
}

const jsonOk = (body: unknown = { ok: true }): Response =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });

const s3ListBucketsXml = (): Response =>
  new Response(
    `<?xml version="1.0" encoding="UTF-8"?><ListAllMyBucketsResult><Owner><ID>1</ID></Owner><Buckets/></ListAllMyBucketsResult>`,
    { status: 200, headers: { "Content-Type": "application/xml" } }
  );

const hangingFetch: typeof fetch = (_input, init) =>
  new Promise<Response>((_resolve, reject) => {
    const signal = init?.signal;
    if (!signal) {
      reject(new Error("missing signal"));
      return;
    }
    if (signal.aborted) {
      reject(new DOMException("aborted", "AbortError"));
      return;
    }
    signal.addEventListener(
      "abort",
      () => reject(new DOMException("aborted", "AbortError")),
      { once: true }
    );
  });

const PROVIDER_CASES: Record<string, ProviderCase> = {
  agnes: {
    call: (fetchImpl, signal) =>
      createAgnes({ apiKey: "test", fetch: fetchImpl }).agnesapi(
        { video_id: "vid_1", model_name: "agnes-video-3.0-preview" },
        signal
      ),
  },
  alibaba: {
    call: (fetchImpl, signal) =>
      createAlibaba({
        apiKey: "test",
        fetch: fetchImpl,
      }).get.compatibleMode.v1.models(signal),
  },
  anthropic: {
    call: (fetchImpl, signal) =>
      createAnthropic({
        apiKey: "test",
        fetch: fetchImpl,
      }).get.v1.messages.batches.list(undefined, signal),
  },
  b2: {
    call: (fetchImpl, signal) =>
      createB2({
        accessKeyId: "test",
        secretAccessKey: "test",
        region: "us-west-004",
        fetch: fetchImpl,
      }).buckets.list(undefined, signal),
    okResponse: s3ListBucketsXml,
  },
  bach: {
    call: (fetchImpl, signal) =>
      createBach({
        apiKey: "test",
        fetch: fetchImpl,
      }).api.vdr.video.v2.retrieve("task_1", signal),
  },
  binance: {
    call: (fetchImpl, signal) =>
      createBinance({ fetch: fetchImpl }).api.v3.ping(signal),
  },
  dolthub: {
    call: (fetchImpl, signal) =>
      createDoltHub({ apiToken: "test", fetch: fetchImpl }).v1alpha1.user.get(
        signal
      ),
  },
  dropbox: {
    call: (fetchImpl, signal) =>
      createDropbox({ oauthToken: "test", fetch: fetchImpl }).check.user(
        { query: "hi" },
        signal
      ),
  },
  elevenlabs: {
    call: (fetchImpl, signal) =>
      createElevenLabs({ apiKey: "test", fetch: fetchImpl }).get.v1.voices.list(
        {},
        signal
      ),
  },
  endless: {
    call: (fetchImpl, signal) =>
      createEndless({ fetch: fetchImpl }).social.tiktokTrends.public(
        { region: "thailand" },
        signal
      ),
  },
  fal: {
    call: (fetchImpl, signal) =>
      createFal({ apiKey: "test", fetch: fetchImpl }).v1.models(
        undefined,
        signal
      ),
  },
  firecrawl: {
    call: (fetchImpl, signal) =>
      createFirecrawl({
        apiKey: "test",
        fetch: fetchImpl,
      }).v2.team.creditUsage(signal),
  },
  fireworks: {
    call: (fetchImpl, signal) =>
      createFireworks({
        apiKey: "test",
        fetch: fetchImpl,
      }).inference.v1.chat.completions(
        {
          model: "accounts/fireworks/models/test",
          messages: [{ role: "user", content: "hi" }],
        },
        signal
      ),
  },
  flow2api: {
    call: (fetchImpl, signal) =>
      createFlow2Api({ apiKey: "test", fetch: fetchImpl }).v1beta.models(
        signal
      ),
  },
  "free-media-upload": {
    call: (fetchImpl, signal) =>
      createFreeMediaUpload({ fetch: fetchImpl }).tmpfiles.api.v1.upload(
        { file: new Blob(["hi"]), filename: "hi.txt" },
        signal
      ),
  },
  google: {
    call: (fetchImpl, signal) =>
      createGoogle({
        apiKey: "test",
        fetch: fetchImpl,
      }).v1.publishers.google.models.countTokens(
        "gemini-2.5-flash",
        { contents: [{ role: "user", parts: [{ text: "hi" }] }] },
        signal
      ),
  },
  googleflow: {
    call: (fetchImpl, signal) =>
      createGoogleFlow({
        apiKey: "test",
        fetch: fetchImpl,
      }).get.v1.jobs({}, signal),
  },
  kie: {
    call: (fetchImpl, signal) =>
      createKie({
        apiKey: "test",
        fetch: fetchImpl,
      }).post.anthropic.v1.messages(
        {
          model: "claude-sonnet-4-6",
          max_tokens: 16,
          messages: [{ role: "user", content: "hi" }],
        },
        signal
      ),
    okResponse: () => jsonOk({ type: "message", content: [] }),
  },
  kimicoding: {
    call: (fetchImpl, signal) =>
      createKimiCoding({
        apiKey: "test",
        fetch: fetchImpl,
      }).get.coding.v1.models(signal),
  },
  machgen: {
    call: (fetchImpl, signal) =>
      createMachGen({ apiKey: "test", fetch: fetchImpl }).api.v0.tasks(
        "task_1",
        signal
      ),
  },
  meta: {
    call: (fetchImpl, signal) =>
      createMeta({
        accessToken: "test",
        fetch: fetchImpl,
      }).get.v25.container("123", undefined, signal),
  },
  nunchux: {
    call: (fetchImpl, signal) =>
      createNunchux({ apiKey: "test", fetch: fetchImpl }).v1.credits(signal),
  },
  omkar: {
    call: (fetchImpl, signal) =>
      createOmkar({ apiKey: "test", fetch: fetchImpl }).feed.explore.categories(
        signal
      ),
  },
  openai: {
    call: (fetchImpl, signal) =>
      createOpenAi({ apiKey: "test", fetch: fetchImpl }).get.v1.models(signal),
  },
  openf1: {
    call: (fetchImpl, signal) =>
      createOpenF1({ fetch: fetchImpl }).v1.carData({}, signal),
  },
  openligadb: {
    call: (fetchImpl, signal) =>
      createOpenLigaDB({ fetch: fetchImpl }).getavailablesports(signal),
  },
  polymarket: {
    call: (fetchImpl, signal) =>
      createPolymarket({ fetch: fetchImpl }).get.clob.time(signal),
    okResponse: () => new Response("1234567890"),
  },
  quo: {
    call: (fetchImpl, signal) =>
      createQuo({ apiKey: "test", fetch: fetchImpl }).v1.messages(
        { content: "hi", from: "+15550001111", to: ["+15550002222"] },
        signal
      ),
  },
  s3: {
    call: (fetchImpl, signal) =>
      createS3({
        accessKeyId: "test",
        secretAccessKey: "test",
        region: "us-east-1",
        fetch: fetchImpl,
      }).buckets.list(undefined, signal),
    okResponse: s3ListBucketsXml,
  },
  simplefunctions: {
    call: (fetchImpl, signal) =>
      createSimpleFunctions({
        apiKey: "test",
        fetch: fetchImpl,
      }).api.agent.feed({ topic: "news" }, signal),
  },
  telegram: {
    call: (fetchImpl, signal) =>
      createTelegram({ botToken: "1:test", fetch: fetchImpl }).getMe(
        {},
        signal
      ),
    okResponse: () => jsonOk({ ok: true, result: { id: 1 } }),
  },
  thesportsdb: {
    call: (fetchImpl, signal) =>
      createTheSportsDB({ fetch: fetchImpl }).v1.allCountries(signal),
  },
  "tiktok-creative-center": {
    call: (fetchImpl, signal) =>
      createTiktokCreativeCenter({
        fetch: fetchImpl,
      }).ads.creativeOne.report.getTopContentsOverview(signal),
    okResponse: () => jsonOk({ BaseResp: { StatusCode: 0 } }),
  },
  wavespeed: {
    call: (fetchImpl, signal) =>
      createWaveSpeed({
        apiKey: "test",
        fetch: fetchImpl,
      }).api.v3.predictions.result("pred_1", signal),
  },
  x: {
    call: (fetchImpl, signal) =>
      createX({
        accessToken: "test",
        fetch: fetchImpl,
      }).get.v2.media.upload("123", signal),
  },
  xai: {
    call: (fetchImpl, signal) =>
      createXai({ apiKey: "test", fetch: fetchImpl }).get.v1.models(signal),
  },
  youtube: {
    call: (fetchImpl, signal) =>
      createYouTube({
        accessToken: "test",
        fetch: fetchImpl,
      }).channels.list({ part: "snippet" }, signal),
  },
  zaicoding: {
    call: (fetchImpl, signal) =>
      createZaiCoding({
        apiKey: "test",
        timeout: 1000,
        fetch: fetchImpl,
      }).get.api.monitor.usage.quota.limit({ signal }),
  },
};

describe("abort listeners do not accumulate on the caller's signal", () => {
  it("covers every registered HTTP provider", () => {
    expect(Object.keys(PROVIDER_CASES).sort()).toEqual(
      Object.keys(PROVIDERS).sort()
    );
  });

  it.each(Object.entries(PROVIDER_CASES))(
    "%s removes listeners after success, HTTP error, network error, and abort",
    async (_name, { call, okResponse }) => {
      const makeOk = okResponse ?? (() => jsonOk());
      const shared = new AbortController();

      let count = 0;
      const okFetch: typeof fetch = async () => {
        count++;
        return makeOk();
      };
      for (let i = 0; i < 5; i++) {
        await call(okFetch, shared.signal);
      }
      expect(count).toBe(5);
      expect(getEventListeners(shared.signal, "abort")).toEqual([]);

      let errCount = 0;
      const httpErrorFetch: typeof fetch = async () => {
        errCount++;
        return new Response(
          JSON.stringify({ error: "boom", message: "boom" }),
          {
            status: 500,
            headers: { "Content-Type": "application/json" },
          }
        );
      };
      for (let i = 0; i < 5; i++) {
        await expect(call(httpErrorFetch, shared.signal)).rejects.toThrow();
      }
      expect(errCount).toBe(5);
      expect(getEventListeners(shared.signal, "abort")).toEqual([]);

      let netCount = 0;
      const networkErrorFetch: typeof fetch = async () => {
        netCount++;
        throw new Error("socket closed");
      };
      for (let i = 0; i < 5; i++) {
        await expect(call(networkErrorFetch, shared.signal)).rejects.toThrow();
      }
      expect(netCount).toBe(5);
      expect(getEventListeners(shared.signal, "abort")).toEqual([]);

      const active = new AbortController();
      const pending = call(hangingFetch, active.signal);
      await Promise.resolve();
      active.abort();
      await expect(pending).rejects.toThrow();
      expect(getEventListeners(active.signal, "abort")).toEqual([]);

      const preAborted = AbortSignal.abort();
      await expect(call(hangingFetch, preAborted)).rejects.toThrow();
      expect(getEventListeners(preAborted, "abort")).toEqual([]);
    }
  );
});

describe("additional transport helpers clean up abort listeners", () => {
  it("fal: metrics, uploadLocal, and logs.stream leave no listeners", async () => {
    const shared = new AbortController();
    const okFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("/metrics")) return new Response("metric 1\n");
      if (url.includes("/logs/stream")) {
        return new Response('data: {"message":"hi","level":"info"}\n\n', {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        });
      }
      return jsonOk(true);
    };
    const fal = createFal({ apiKey: "test", fetch: okFetch });

    await fal.v1.serverless.metrics(shared.signal);
    await fal.get.v1.serverless.metrics(shared.signal);
    await fal.v1.serverless.files.uploadLocal(
      { target_path: "a.txt", file: new Blob(["hi"]) },
      shared.signal
    );
    const stream = await fal.v1.serverless.logs.stream(
      undefined,
      undefined,
      shared.signal
    );
    const entries = [];
    for await (const entry of stream) {
      entries.push(entry);
    }
    expect(entries).toHaveLength(1);
    expect(getEventListeners(shared.signal, "abort")).toEqual([]);
  });

  it("elevenlabs: all nine transport helpers leave no listeners", async () => {
    const shared = new AbortController();
    const ctx = createElevenLabsContext({
      apiKey: "test",
      baseURL: "https://api.elevenlabs.io",
      doFetch: async (input) => {
        const url = String(input);
        if (url.endsWith("/redirect")) {
          return new Response(null, {
            status: 302,
            headers: { location: "https://elevenlabs.io/docs" },
          });
        }
        return jsonOk({ ok: true });
      },
      timeout: 1000,
    });

    await ctx.makeBinaryRequest("/bin", { a: 1 }, undefined, shared.signal);
    await ctx.makeGetBinaryRequest("/bin", "", shared.signal);
    await ctx.makeTextRequest("GET", "/txt", shared.signal);
    await ctx.makeTextBodyRequest("POST", "/txt", { a: 1 }, shared.signal);
    await ctx.makeJsonRequest("GET", "/json", undefined, shared.signal);
    await ctx.makeJsonRequestAllowEmpty(
      "DELETE",
      "/empty",
      undefined,
      shared.signal
    );
    await ctx.makeMultipartJsonRequest(
      "/mp",
      new FormData(),
      undefined,
      shared.signal
    );
    await ctx.makeMultipartBinaryRequest(
      "/mpb",
      new FormData(),
      undefined,
      shared.signal
    );
    await ctx.makeRedirectRequest("GET", "/redirect", shared.signal);
    expect(getEventListeners(shared.signal, "abort")).toEqual([]);
  });

  it("dropbox: json, upload, download, and oauth token helpers leave no listeners", async () => {
    const shared = new AbortController();
    const dbx = createDropbox({
      oauthToken: "test",
      clientId: "cid",
      fetch: async (input) => {
        const url = String(input);
        if (url.includes("/files/download")) {
          return new Response(new Uint8Array([1, 2]), {
            status: 200,
            headers: {
              "Dropbox-API-Result": JSON.stringify({
                name: "a.txt",
                id: "id:1",
                size: 2,
              }),
            },
          });
        }
        return jsonOk({ ok: true });
      },
    });

    await dbx.check.user({ query: "hi" }, shared.signal);
    await dbx.files.upload(
      { path: "/a.txt", contents: new Uint8Array([1, 2]) },
      shared.signal
    );
    await dbx.files.download({ path: "/a.txt" }, shared.signal);
    await dbx.oauth2.token(
      { grant_type: "refresh_token", refresh_token: "rt" },
      shared.signal
    );
    expect(getEventListeners(shared.signal, "abort")).toEqual([]);
  });

  it("dolthub: v1alpha1 and v2 helpers leave no listeners", async () => {
    const shared = new AbortController();
    const dolt = createDoltHub({
      apiToken: "test",
      fetch: async () => jsonOk({ data: { id: "op_1" } }),
    });

    await dolt.v1alpha1.user.get(shared.signal);
    await dolt.api.v2.operations.get({ id: "op_1" }, shared.signal);
    expect(getEventListeners(shared.signal, "abort")).toEqual([]);
  });

  it("free-media-upload: form JSON, form text, and binary POST helpers leave no listeners", async () => {
    const shared = new AbortController();
    const fmu = createFreeMediaUpload({
      fetch: async (input) => {
        if (String(input).includes("catbox")) {
          return new Response("https://files.catbox.moe/abc.txt");
        }
        return jsonOk({ ok: true });
      },
    });

    await fmu.tmpfiles.api.v1.upload(
      { file: new Blob(["a"]), filename: "a.txt" },
      shared.signal
    );
    await fmu.catbox.upload(
      { file: new Blob(["a"]), filename: "a.txt" },
      shared.signal
    );
    await fmu.filebin.upload(
      { bin: "bin1", filename: "a.txt", file: new Blob(["a"]) },
      shared.signal
    );
    expect(getEventListeners(shared.signal, "abort")).toEqual([]);
  });

  it("openf1: GET and token helpers leave no listeners", async () => {
    const shared = new AbortController();
    const openf1 = createOpenF1({
      fetch: async () => jsonOk({ access_token: "t" }),
    });

    await openf1.v1.carData({}, shared.signal);
    await openf1.token({ username: "u", password: "p" }, shared.signal);
    expect(getEventListeners(shared.signal, "abort")).toEqual([]);
  });

  it("polymarket: all shared helpers leave no listeners", async () => {
    const shared = new AbortController();
    const helpers = createRequestHelpers(
      async () => jsonOk({ ok: true }),
      1000,
      {
        clobApiKey: "k",
        clobApiSecret: Buffer.from("secret").toString("base64"),
        clobApiPassphrase: "p",
        clobAddress: "0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A",
      }
    );

    await helpers.makeGetRequest(
      "https://clob.polymarket.com/time",
      shared.signal
    );
    await helpers.makeGetBinaryRequest(
      "https://clob.polymarket.com/b",
      shared.signal
    );
    await helpers.makeGetTextRequest(
      "https://clob.polymarket.com/t",
      shared.signal
    );
    await helpers.makeJsonRequest(
      "https://clob.polymarket.com/p",
      { a: 1 },
      shared.signal
    );
    await helpers.makeAuthenticatedRequest(
      "GET",
      "https://clob.polymarket.com/data/orders",
      undefined,
      shared.signal
    );

    const trader = createClobTrader({
      clobPrivateKey: `0x${"11".repeat(32)}`,
      clobApiKey: "k",
      fetch: async (input) => {
        const url = String(input);
        if (url.includes("/tick-size")) {
          return jsonOk({ minimum_tick_size: "0.01" });
        }
        if (url.includes("/neg-risk")) {
          return jsonOk({ neg_risk: false });
        }
        return jsonOk({ ok: true });
      },
    });
    await trader.placeOrder(
      {
        tokenID: "123",
        price: 0.5,
        size: 10,
        side: "BUY",
      },
      async () => ({ orderID: "o1" }),
      shared.signal
    );
    expect(getEventListeners(shared.signal, "abort")).toEqual([]);
  });

  it("simplefunctions: json and text helpers leave no listeners; raw error detaches and unread raw keeps signal connected", async () => {
    const shared = new AbortController();
    const sf = createSimpleFunctions({
      apiKey: "test",
      fetch: async () => jsonOk({ ok: true }),
    });

    await sf.api.agent.feed({ topic: "news" }, shared.signal);
    await sf.api.agent.feed(
      { topic: "news", format: "markdown" },
      shared.signal
    );
    expect(getEventListeners(shared.signal, "abort")).toEqual([]);

    // Failed raw request detaches the listener.
    const sfErr = createSimpleFunctions({
      apiKey: "test",
      fetch: async () => new Response("boom", { status: 500 }),
    });
    await expect(
      sfErr.api.proxy.tts({ body: { text: "hi" } }, shared.signal)
    ).rejects.toThrow();
    expect(getEventListeners(shared.signal, "abort")).toEqual([]);

    // Unread raw Response returned to the caller stays connected so abort still cancels body reads.
    const rawCaller = new AbortController();
    const sfSlow = createSimpleFunctions({
      apiKey: "test",
      fetch: async (_input, init) => {
        const body = new ReadableStream({
          start(controller) {
            init?.signal?.addEventListener("abort", () =>
              controller.error(new DOMException("aborted", "AbortError"))
            );
          },
        });
        return new Response(body, { status: 200 });
      },
    });
    const res = await sfSlow.api.proxy.tts(
      { body: { text: "hi" } },
      rawCaller.signal
    );
    const reading = res.text();
    rawCaller.abort();
    await expect(reading).rejects.toMatchObject({ name: "AbortError" });
  });

  it("youtube: json, multipart upload, transcript, and oEmbed helpers leave no listeners", async () => {
    const shared = new AbortController();
    const yt = createYouTube({
      accessToken: "test",
      fetch: async (input) => {
        const url = String(input);
        if (url.startsWith("https://www.youtube.com/watch")) {
          const player = JSON.stringify({
            captions: {
              playerCaptionsTracklistRenderer: {
                captionTracks: [
                  {
                    baseUrl:
                      "https://www.youtube.com/api/timedtext?v=dQw4w9WgXcQ",
                    languageCode: "en",
                  },
                ],
              },
            },
          });
          return new Response(`var ytInitialPlayerResponse = ${player};`);
        }
        if (url.includes("timedtext")) {
          return new Response(
            `<transcript><text start="0" dur="1">hi</text></transcript>`
          );
        }
        return jsonOk({ title: "t", items: [] });
      },
    });

    await yt.videos.list({ part: "snippet", id: "dQw4w9WgXcQ" }, shared.signal);
    await yt.videos.insert(
      { snippet: { title: "t" }, video: new Blob(["vid"]) },
      shared.signal
    );
    await yt.transcripts.get({ videoId: "dQw4w9WgXcQ" }, shared.signal);
    await yt.videoMetadata({ videoId: "dQw4w9WgXcQ" }, shared.signal);
    expect(getEventListeners(shared.signal, "abort")).toEqual([]);

    // Error exit path inside transcripts.get (missing player response)
    const ytFail = createYouTube({
      fetch: async () => new Response("<html>no player</html>"),
    });
    await expect(
      ytFail.transcripts.get({ videoId: "dQw4w9WgXcQ" }, shared.signal)
    ).rejects.toThrow();
    expect(getEventListeners(shared.signal, "abort")).toEqual([]);
  });

  it("openai and xai transport.raw paths leave no listeners after 25 calls", async () => {
    const shared = new AbortController();
    const openai = createOpenAi({
      apiKey: "test",
      fetch: async () => jsonOk({ id: "resp_1", data: [] }),
    });
    const xai = createXai({
      apiKey: "test",
      fetch: async () => jsonOk({ id: "chat_1", data: [] }),
    });

    for (let i = 0; i < 25; i++) {
      await openai.get.v1.models(shared.signal);
      await openai.post.v1.responses(
        { model: "gpt-4.1", input: "hi" },
        shared.signal
      );
      await xai.get.v1.models(shared.signal);
      await xai.post.v1.chat.completions(
        { model: "grok-3", messages: [{ role: "user", content: "hi" }] },
        shared.signal
      );
    }
    expect(getEventListeners(shared.signal, "abort")).toEqual([]);
  });
});
