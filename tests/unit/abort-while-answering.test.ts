import { getEventListeners } from "node:events";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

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
import { createPolymarket } from "../../packages/provider/polymarket/src/index";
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

// Local HTTP server that flushes headers and initial body bytes immediately,
// then drips remaining chunks slowly. Tracks whether the client hung up before
// the response finished. Every request goes through real Node fetch over TCP
// so these tests prove aborting mid-body stops reading at once, surfaces the
// exact error as on main, hangs up the server connection, and leaves no
// listener on the caller's AbortSignal.

interface RequestOutcome {
  firstChunkSent: Promise<void>;
  secondChunkSent: Promise<void>;
  closed: Promise<{ hung: boolean; chunksSent: number }>;
}

let server: http.Server;
let baseUrl: string;
const pendingOutcomes: Array<(outcome: RequestOutcome) => void> = [];

function nextRequestOutcome(): Promise<RequestOutcome> {
  return new Promise((resolve) => {
    pendingOutcomes.push(resolve);
  });
}

// Rewrites only the URL origin to the local test server, preserving real Node
// fetch and its AbortSignal / TCP socket cancellation behavior.
function redirectToLocal(pathPrefix = ""): typeof fetch {
  return (input, init) => {
    const raw = input instanceof URL ? input.toString() : String(input);
    const parsed = new URL(raw);
    const target = `${baseUrl}${pathPrefix}${parsed.pathname}${parsed.search}`;
    return globalThis.fetch(target, init);
  };
}

const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let resolveFirstChunk!: () => void;
    const firstChunkSent = new Promise<void>((r) => {
      resolveFirstChunk = r;
    });
    let resolveSecondChunk!: () => void;
    const secondChunkSent = new Promise<void>((r) => {
      resolveSecondChunk = r;
    });
    let resolveClosed!: (v: { hung: boolean; chunksSent: number }) => void;
    const closed = new Promise<{ hung: boolean; chunksSent: number }>((r) => {
      resolveClosed = r;
    });

    const deliver = pendingOutcomes.shift();
    deliver?.({ firstChunkSent, secondChunkSent, closed });

    const startResponse = () => {
      const url = req.url ?? "/";
      const isShortSseNoDone = url.includes("/sse-short-nodone");
      const isShortSse = isShortSseNoDone || url.includes("/sse-short");
      const isSse = !isShortSse && url.includes("/sse");
      const isAnthropicSse = url.includes("/sse-anthropic");
      const isBinary = url.includes("/binary");
      const isXml = url.includes("/xml");
      const isText = url.includes("/text");
      const isDropboxDownload = url.includes("/dropbox-dl");
      const isRealtimeCall = url.includes("/realtime/calls");
      const isYoutubeWatch = url.includes("/yt-watch");

      const headers: Record<string, string> = {
        "content-type":
          isSse || isShortSse || isAnthropicSse
            ? "text/event-stream"
            : isXml
              ? "application/xml"
              : isBinary || isDropboxDownload
                ? "application/octet-stream"
                : isText || isRealtimeCall || isYoutubeWatch
                  ? "text/plain"
                  : "application/json",
      };
      if (isDropboxDownload) {
        headers["Dropbox-API-Result"] = JSON.stringify({
          name: "a.bin",
          id: "id:1",
          size: 100,
        });
      }
      if (isRealtimeCall) {
        headers.location = "/v1/realtime/calls/rtc_12345";
      }

      res.writeHead(200, headers);

      if (isShortSse) {
        res.write('data: {"n":1,"message":"m1","level":"info"}\n\n');
        res.write('data: {"n":2,"message":"m2","level":"info"}\n\n');
        if (isShortSseNoDone) {
          res.end();
        } else {
          res.end("data: [DONE]\n\n");
        }
        resolveFirstChunk();
        resolveSecondChunk();
        res.on("close", () => resolveClosed({ hung: false, chunksSent: 2 }));
        return;
      }

      const totalChunks = 25;
      let sent = 0;
      let finished = false;

      const writeChunk = (n: number) => {
        if (isAnthropicSse) {
          res.write(
            `event: content_block_delta\ndata: {"type":"content_block_delta","index":${n}}\n\n`
          );
        } else if (isSse) {
          res.write(`data: {"n":${n},"message":"m${n}","level":"info"}\n\n`);
        } else if (isBinary || isDropboxDownload) {
          res.write(Buffer.alloc(16, n));
        } else if (isXml) {
          res.write(
            n === 1
              ? '<?xml version="1.0" encoding="UTF-8"?><ListAllMyBucketsResult><Owner><ID>1</ID></Owner><Buckets>'
              : `<Bucket><Name>b${n}</Name></Bucket>`
          );
        } else if (isText || isRealtimeCall) {
          res.write(`line-${n}\n`);
        } else if (isYoutubeWatch) {
          res.write(n === 1 ? "<html><body>" : "x".repeat(32));
        } else {
          res.write(
            n === 1 ? '{"ok":true,"BaseResp":{"StatusCode":0},"pad":"' : "aaaa"
          );
        }
      };

      const writeEnd = () => {
        if (isAnthropicSse) {
          res.end('event: message_stop\ndata: {"type":"message_stop"}\n\n');
        } else if (isSse) {
          res.end("data: [DONE]\n\n");
        } else if (isXml) {
          res.end("</Buckets></ListAllMyBucketsResult>");
        } else if (isBinary || isDropboxDownload || isText || isRealtimeCall) {
          res.end();
        } else if (isYoutubeWatch) {
          res.end("</body></html>");
        } else {
          res.end('"}');
        }
      };

      // Flush the first chunk immediately so fetch() resolves headers right away.
      sent = 1;
      writeChunk(sent);
      resolveFirstChunk();

      const interval = setInterval(() => {
        if (res.destroyed || res.writableEnded) {
          clearInterval(interval);
          return;
        }
        sent++;
        writeChunk(sent);
        if (sent === 2) resolveSecondChunk();
        if (sent >= totalChunks) {
          clearInterval(interval);
          finished = true;
          writeEnd();
        }
      }, 40);

      res.on("close", () => {
        clearInterval(interval);
        resolveFirstChunk();
        resolveSecondChunk();
        resolveClosed({ hung: !finished, chunksSent: sent });
      });
    };

    req.on("end", startResponse);
    req.resume();
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

afterEach(() => {
  pendingOutcomes.length = 0;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

interface SlowBodyCase {
  call: (signal: AbortSignal) => Promise<unknown>;
  errorName: string;
  errorMessage: RegExp;
}

const SLOW_BODY_PROVIDERS: Record<string, SlowBodyCase> = {
  agnes: {
    call: (signal) =>
      createAgnes({ apiKey: "test", baseURL: baseUrl }).agnesapi(
        { video_id: "vid_1", model_name: "agnes-video-3.0-preview" },
        signal
      ),
    errorName: "AgnesError",
    errorMessage: /Agnes request aborted by caller/,
  },
  alibaba: {
    call: (signal) =>
      createAlibaba({
        apiKey: "test",
        baseURL: baseUrl,
      }).get.compatibleMode.v1.models(signal),
    errorName: "AlibabaError",
    errorMessage: /Alibaba request failed: AbortError/,
  },
  anthropic: {
    call: (signal) =>
      createAnthropic({
        apiKey: "test",
        baseURL: baseUrl,
      }).get.v1.messages.batches.list(undefined, signal),
    errorName: "AnthropicError",
    errorMessage: /Anthropic request failed: AbortError/,
  },
  b2: {
    call: (signal) =>
      createB2({
        accessKeyId: "test",
        secretAccessKey: "test",
        region: "us-west-004",
        endpoint: `${baseUrl}/xml`,
        forcePathStyle: true,
      }).buckets.list(undefined, signal),
    errorName: "AbortError",
    errorMessage: /abort/i,
  },
  bach: {
    call: (signal) =>
      createBach({
        apiKey: "test",
        baseURL: baseUrl,
      }).api.vdr.video.v2.retrieve("task_1", signal),
    errorName: "BachError",
    errorMessage: /Bach request aborted by caller/,
  },
  binance: {
    call: (signal) => createBinance({ baseURL: baseUrl }).api.v3.ping(signal),
    errorName: "BinanceError",
    errorMessage: /Binance request failed: AbortError/,
  },
  dolthub: {
    call: (signal) =>
      createDoltHub({ apiToken: "test", baseURL: baseUrl }).v1alpha1.user.get(
        signal
      ),
    errorName: "DoltHubError",
    errorMessage: /DoltHub request failed: AbortError/,
  },
  dropbox: {
    call: (signal) =>
      createDropbox({ oauthToken: "test", apiBaseURL: baseUrl }).check.user(
        { query: "hi" },
        signal
      ),
    errorName: "DropboxError",
    errorMessage: /Dropbox request failed: AbortError/,
  },
  elevenlabs: {
    call: (signal) =>
      createElevenLabs({
        apiKey: "test",
        baseURL: baseUrl,
      }).get.v1.voices.list({}, signal),
    errorName: "ElevenLabsError",
    errorMessage: /ElevenLabs request failed: AbortError/,
  },
  endless: {
    call: (signal) =>
      createEndless({ baseURL: baseUrl }).social.tiktokTrends.public(
        { region: "thailand" },
        signal
      ),
    errorName: "EndlessError",
    errorMessage: /Endless request aborted by caller/,
  },
  fal: {
    call: (signal) =>
      createFal({ apiKey: "test", baseURL: baseUrl }).v1.models(
        undefined,
        signal
      ),
    errorName: "FalError",
    errorMessage: /Fal request failed: AbortError/,
  },
  firecrawl: {
    call: (signal) =>
      createFirecrawl({
        apiKey: "test",
        baseURL: baseUrl,
      }).v2.team.creditUsage(signal),
    errorName: "FirecrawlError",
    errorMessage: /Firecrawl request aborted by caller/,
  },
  fireworks: {
    call: (signal) =>
      createFireworks({
        apiKey: "test",
        baseURL: baseUrl,
      }).inference.v1.chat.completions(
        {
          model: "accounts/fireworks/models/test",
          messages: [{ role: "user", content: "hi" }],
        },
        signal
      ),
    errorName: "FireworksError",
    errorMessage: /Fireworks request failed: AbortError/,
  },
  flow2api: {
    call: (signal) =>
      createFlow2Api({ apiKey: "test", baseURL: baseUrl }).v1beta.models(
        signal
      ),
    errorName: "Flow2ApiError",
    errorMessage: /Flow2API request aborted by caller/,
  },
  "free-media-upload": {
    call: (signal) =>
      createFreeMediaUpload({
        fetch: redirectToLocal(),
      }).tmpfiles.api.v1.upload(
        { file: new Blob(["hi"]), filename: "hi.txt" },
        signal
      ),
    errorName: "FreeMediaUploadError",
    errorMessage: /Free request failed: AbortError/,
  },
  google: {
    call: (signal) =>
      createGoogle({
        apiKey: "test",
        baseURL: baseUrl,
      }).v1.publishers.google.models.countTokens(
        "gemini-2.5-flash",
        { contents: [{ role: "user", parts: [{ text: "hi" }] }] },
        signal
      ),
    errorName: "GoogleError",
    errorMessage: /Google request failed: AbortError/,
  },
  googleflow: {
    call: (signal) =>
      createGoogleFlow({ apiKey: "test", baseURL: baseUrl }).get.v1.jobs(
        {},
        signal
      ),
    errorName: "GoogleFlowError",
    errorMessage: /Google Flow request failed: AbortError/,
  },
  kie: {
    call: (signal) =>
      createKie({
        apiKey: "test",
        baseURL: baseUrl,
      }).post.anthropic.v1.messages(
        {
          model: "claude-sonnet-4-6",
          max_tokens: 16,
          messages: [{ role: "user", content: "hi" }],
        },
        signal
      ),
    errorName: "KieError",
    errorMessage: /Kie Anthropic request failed: AbortError/,
  },
  kimicoding: {
    call: (signal) =>
      createKimiCoding({
        apiKey: "test",
        baseURL: `${baseUrl}/`,
      }).get.coding.v1.models(signal),
    errorName: "KimiCodingError",
    errorMessage: /KimiCoding request failed: AbortError/,
  },
  machgen: {
    call: (signal) =>
      createMachGen({ apiKey: "test", baseURL: baseUrl }).api.v0.tasks(
        "task_1",
        signal
      ),
    errorName: "MachGenError",
    errorMessage: /MachGen request aborted by caller/,
  },
  meta: {
    call: (signal) =>
      createMeta({
        accessToken: "test",
        baseURL: baseUrl,
      }).get.v25.container("123", undefined, signal),
    errorName: "MetaError",
    errorMessage: /IG request failed: AbortError/,
  },
  nunchux: {
    call: (signal) =>
      createNunchux({ apiKey: "test", baseURL: baseUrl }).v1.credits(signal),
    errorName: "NunchuxError",
    errorMessage: /Nunchux request aborted by caller/,
  },
  omkar: {
    call: (signal) =>
      createOmkar({
        apiKey: "test",
        baseURL: baseUrl,
      }).feed.explore.categories(signal),
    errorName: "OmkarError",
    errorMessage: /Omkar request aborted by caller/,
  },
  openai: {
    call: (signal) =>
      createOpenAi({
        apiKey: "test",
        baseURL: baseUrl,
      }).post.v1.chat.completions(
        { model: "gpt-5", messages: [{ role: "user", content: "hi" }] },
        signal
      ),
    errorName: "OpenAiError",
    errorMessage: /OpenAI request failed: AbortError/,
  },
  openf1: {
    call: (signal) => createOpenF1({ baseURL: baseUrl }).v1.carData({}, signal),
    errorName: "OpenF1Error",
    errorMessage: /OpenF1 request failed: AbortError/,
  },
  openligadb: {
    call: (signal) =>
      createOpenLigaDB({ baseURL: baseUrl }).getavailablesports(signal),
    errorName: "OpenLigaDBError",
    errorMessage: /OpenLigaDB request failed: AbortError/,
  },
  polymarket: {
    call: (signal) =>
      createPolymarket({ clobBaseURL: `${baseUrl}/text` }).get.clob.time(
        signal
      ),
    errorName: "PolymarketError",
    errorMessage: /Polymarket request failed: AbortError/,
  },
  quo: {
    call: (signal) =>
      createQuo({ apiKey: "test", baseURL: baseUrl }).v1.messages(
        { content: "hi", from: "+15550001111", to: ["+15550002222"] },
        signal
      ),
    errorName: "QuoError",
    errorMessage: /Quo request aborted by caller/,
  },
  s3: {
    call: (signal) =>
      createS3({
        accessKeyId: "test",
        secretAccessKey: "test",
        region: "us-east-1",
        endpoint: `${baseUrl}/xml`,
        forcePathStyle: true,
      }).buckets.list(undefined, signal),
    errorName: "AbortError",
    errorMessage: /abort/i,
  },
  simplefunctions: {
    call: (signal) =>
      createSimpleFunctions({
        apiKey: "test",
        baseURL: baseUrl,
      }).api.agent.feed({ topic: "news" }, signal),
    errorName: "SimpleFunctionsError",
    errorMessage: /SimpleFunctions request failed: AbortError/,
  },
  telegram: {
    call: (signal) =>
      createTelegram({
        botToken: "1:test",
        baseURL: `${baseUrl}/bot{token}`,
        timeout: 10000,
      }).getMe({}, signal),
    errorName: "TelegramError",
    errorMessage: /Telegram request failed: AbortError/,
  },
  thesportsdb: {
    call: (signal) =>
      createTheSportsDB({ baseURL: baseUrl }).v1.allCountries(signal),
    errorName: "TheSportsDBError",
    errorMessage: /TheSportsDB request failed: AbortError/,
  },
  "tiktok-creative-center": {
    call: (signal) =>
      createTiktokCreativeCenter({
        baseURL: baseUrl,
      }).ads.creativeOne.report.getTopContentsOverview(signal),
    errorName: "TiktokCreativeCenterError",
    errorMessage: /TikTok Creative Center request aborted by caller/,
  },
  wavespeed: {
    call: (signal) =>
      createWaveSpeed({
        apiKey: "test",
        baseURL: baseUrl,
      }).api.v3.predictions.result("pred_1", signal),
    errorName: "WaveSpeedError",
    errorMessage: /WaveSpeed request aborted by caller/,
  },
  x: {
    call: (signal) =>
      createX({
        accessToken: "test",
        baseURL: baseUrl,
      }).post.v2.media.upload.finalize("123", signal),
    errorName: "XError",
    errorMessage: /X request failed: AbortError/,
  },
  xai: {
    call: (signal) =>
      createXai({
        apiKey: "test",
        baseURL: baseUrl,
      }).post.v1.chat.completions(
        { model: "grok-3", messages: [{ role: "user", content: "hi" }] },
        signal
      ),
    errorName: "XaiError",
    errorMessage: /XAI request failed: AbortError/,
  },
  youtube: {
    call: (signal) =>
      createYouTube({
        accessToken: "test",
        baseURL: baseUrl,
      }).channels.list({ part: "snippet" }, signal),
    errorName: "YouTubeError",
    errorMessage: /YouTube request failed: AbortError/,
  },
  zaicoding: {
    call: (signal) =>
      createZaiCoding({
        apiKey: "test",
        baseUrl,
        timeout: 10000,
      }).get.api.monitor.usage.quota.limit({ signal }),
    errorName: "AbortError",
    errorMessage: /abort/i,
  },
};

async function assertAbortsMidBody(
  call: (signal: AbortSignal) => Promise<unknown>,
  expected: { errorName: string; errorMessage: RegExp; checkEmpty?: boolean }
) {
  const outcomePromise = nextRequestOutcome();
  const controller = new AbortController();
  const pending = call(controller.signal);

  // If the call rejects before reaching the server, fail immediately instead
  // of hanging on outcomePromise.
  const outcome = await Promise.race([
    outcomePromise,
    pending.then(
      (value) => {
        throw new Error(
          `Call resolved before server saw request: ${JSON.stringify(value)}`
        );
      },
      (err) => {
        throw new Error(`Call rejected before reaching server: ${err}`);
      }
    ),
  ]);
  await outcome.secondChunkSent;
  // Let headers + initial body chunks arrive on the client so fetch() has
  // resolved and the provider is actively reading the response body.
  await wait(20);
  controller.abort();

  let caught: unknown;
  try {
    await pending;
  } catch (err) {
    caught = err;
  }

  expect(caught).toBeInstanceOf(Error);
  expect((caught as Error).name).toBe(expected.errorName);
  expect((caught as Error).message).toMatch(expected.errorMessage);

  const { hung, chunksSent } = await outcome.closed;
  expect(hung).toBe(true);
  expect(chunksSent).toBeLessThan(25);

  if (expected.checkEmpty !== false) {
    expect(getEventListeners(controller.signal, "abort")).toEqual([]);
  }
}

describe("aborting while the answer body arrives ends the request and hangs up", () => {
  it("covers every registered HTTP provider", () => {
    expect(Object.keys(SLOW_BODY_PROVIDERS).sort()).toEqual(
      Object.keys(PROVIDERS).sort()
    );
  });

  it.each(Object.entries(SLOW_BODY_PROVIDERS))(
    "%s aborts mid-body with main's error, hangs up server, and detaches listener",
    async (_name, { call, errorName, errorMessage }) => {
      await assertAbortsMidBody(call, { errorName, errorMessage });
    }
  );
});

describe("additional raw(), signed, and local body-reading paths abort mid-body", () => {
  const extraCases: Array<[string, SlowBodyCase]> = [
    [
      "openai binary (audio.speech via transport.raw)",
      {
        call: (signal) =>
          createOpenAi({
            apiKey: "test",
            baseURL: `${baseUrl}/binary`,
          }).post.v1.audio.speech(
            { model: "gpt-4o-mini-tts", voice: "alloy", input: "hi" },
            signal
          ),
        errorName: "OpenAiError",
        errorMessage: /OpenAI request failed: AbortError/,
      },
    ],
    [
      "openai realtime.calls (transport.raw + response.text)",
      {
        call: (signal) =>
          createOpenAi({
            apiKey: "test",
            baseURL: baseUrl,
          }).post.v1.realtime.calls({ sdp: "v=0\r\n" }, signal),
        errorName: "AbortError",
        errorMessage: /abort/i,
      },
    ],
    [
      "xai deferredCompletion (transport.raw)",
      {
        call: (signal) =>
          createXai({
            apiKey: "test",
            baseURL: baseUrl,
          }).get.v1.chat.deferredCompletion("req_1", signal),
        errorName: "XaiError",
        errorMessage: /XAI request failed: AbortError/,
      },
    ],
    [
      "fireworks management list (jsonRequest via transport.raw)",
      {
        call: (signal) =>
          createFireworks({
            apiKey: "test",
            fetch: redirectToLocal(),
          }).get.inference.v1.accounts.list(undefined, signal),
        errorName: "FireworksError",
        errorMessage: /Fireworks request failed: AbortError/,
      },
    ],
    [
      "anthropic batches.cancel (makeEmptyPostRequest via transport.raw)",
      {
        call: (signal) =>
          createAnthropic({
            apiKey: "test",
            baseURL: baseUrl,
          }).post.v1.messages.batches.cancel("batch_1", signal),
        errorName: "AnthropicError",
        errorMessage: /Anthropic request failed: AbortError/,
      },
    ],
    [
      "kie gemini-3-pro non-stream JSON (transport.open)",
      {
        call: (signal) =>
          createKie({
            apiKey: "test",
            baseURL: baseUrl,
          }).gemini3Pro.post.v1.chat.completions(
            {
              messages: [
                { role: "user", content: [{ type: "text", text: "hi" }] },
              ],
              stream: false,
            },
            signal
          ),
        errorName: "KieError",
        errorMessage: /Gemini 3 Pro chat request failed: AbortError/,
      },
    ],
    [
      "kie codex responses non-stream JSON (transport.open)",
      {
        call: (signal) =>
          createKie({
            apiKey: "test",
            baseURL: baseUrl,
          }).post.codex.v1.responses(
            { model: "gpt-5.3-codex", input: "hi", stream: false },
            signal
          ),
        errorName: "KieError",
        errorMessage: /Responses request failed: AbortError/,
      },
    ],
    [
      "s3 objects.get binary (makeSignedRequest)",
      {
        call: (signal) =>
          createS3({
            accessKeyId: "test",
            secretAccessKey: "test",
            region: "us-east-1",
            endpoint: `${baseUrl}/binary`,
            forcePathStyle: true,
          }).objects.get({ bucket: "b", key: "k" }, signal),
        errorName: "AbortError",
        errorMessage: /abort/i,
      },
    ],
    [
      "b2 objects.get binary (makeSignedRequest)",
      {
        call: (signal) =>
          createB2({
            accessKeyId: "test",
            secretAccessKey: "test",
            region: "us-west-004",
            endpoint: `${baseUrl}/binary`,
            forcePathStyle: true,
          }).objects.get({ bucket: "b", key: "k" }, signal),
        errorName: "AbortError",
        errorMessage: /abort/i,
      },
    ],
    [
      "fal uploadLocal (makeRawRequest)",
      {
        call: (signal) =>
          createFal({
            apiKey: "test",
            baseURL: baseUrl,
          }).v1.serverless.files.uploadLocal(
            { target_path: "a.txt", file: new Blob(["hi"]) },
            signal
          ),
        errorName: "AbortError",
        errorMessage: /abort/i,
      },
    ],
    [
      "fal serverless.metrics",
      {
        call: (signal) =>
          createFal({
            apiKey: "test",
            baseURL: `${baseUrl}/text`,
          }).v1.serverless.metrics(signal),
        errorName: "FalError",
        errorMessage: /Fal request failed: AbortError/,
      },
    ],
    [
      "dropbox files.download binary",
      {
        call: (signal) =>
          createDropbox({
            oauthToken: "test",
            contentBaseURL: `${baseUrl}/dropbox-dl`,
          }).files.download({ path: "/a.bin" }, signal),
        errorName: "DropboxError",
        errorMessage: /Dropbox request failed: AbortError/,
      },
    ],
    [
      "youtube transcripts.get watch page",
      {
        call: (signal) =>
          createYouTube({
            fetch: redirectToLocal("/yt-watch"),
          }).transcripts.get({ videoId: "dQw4w9WgXcQ" }, signal),
        errorName: "YouTubeError",
        errorMessage: /YouTube watch page request failed: AbortError/,
      },
    ],
    [
      "polymarket post.clob.books JSON",
      {
        call: (signal) =>
          createPolymarket({ clobBaseURL: baseUrl }).post.clob.books(
            [{ token_id: "123" }],
            signal
          ),
        errorName: "PolymarketError",
        errorMessage: /Polymarket request failed: AbortError/,
      },
    ],
  ];

  it.each(extraCases)("%s", async (_label, spec) => {
    await assertAbortsMidBody(spec.call, spec);
  });

  it("simplefunctions proxy.tts / proxy.stt unread Response still aborts mid-body and hangs up server", async () => {
    const sf = createSimpleFunctions({ apiKey: "test", baseURL: baseUrl });
    for (const call of [
      (signal: AbortSignal) =>
        sf.api.proxy.tts({ body: { text: "hi" } }, signal),
      (signal: AbortSignal) =>
        sf.api.proxy.stt({ body: { audio: "hi" } }, signal),
    ]) {
      const outcomePromise = nextRequestOutcome();
      const controller = new AbortController();
      const res = await call(controller.signal);
      const outcome = await outcomePromise;
      await outcome.firstChunkSent;
      const reading = res.text();
      await wait(30);
      controller.abort();

      await expect(reading).rejects.toMatchObject({ name: "AbortError" });
      const { hung, chunksSent } = await outcome.closed;
      expect(hung).toBe(true);
      expect(chunksSent).toBeLessThan(25);
    }
  });

  it.each([
    [
      "s3",
      (signal: AbortSignal) =>
        createS3({
          accessKeyId: "test",
          secretAccessKey: "test",
          region: "us-east-1",
          endpoint: `${baseUrl}/binary`,
          forcePathStyle: true,
        }).objects.getStream({ bucket: "b", key: "k" }, signal),
    ],
    [
      "b2",
      (signal: AbortSignal) =>
        createB2({
          accessKeyId: "test",
          secretAccessKey: "test",
          region: "us-west-004",
          endpoint: `${baseUrl}/binary`,
          forcePathStyle: true,
        }).objects.getStream({ bucket: "b", key: "k" }, signal),
    ],
  ])(
    "%s objects.getStream aborts mid-stream, detaches on cancel, and hangs up server",
    async (_name, call) => {
      // Mid-stream abort
      {
        const outcomePromise = nextRequestOutcome();
        const controller = new AbortController();
        const res = await call(controller.signal);
        const outcome = await outcomePromise;
        const reader = res.body!.getReader();
        const first = await reader.read();
        expect(first.done).toBe(false);

        const nextRead = reader.read();
        controller.abort();
        await expect(nextRead).rejects.toMatchObject({ name: "AbortError" });
        const { hung, chunksSent } = await outcome.closed;
        expect(hung).toBe(true);
        expect(chunksSent).toBeLessThan(25);
        expect(getEventListeners(controller.signal, "abort")).toEqual([]);
      }

      // Leaving stream via cancel() without aborting signal
      {
        const outcomePromise = nextRequestOutcome();
        const controller = new AbortController();
        const res = await call(controller.signal);
        const outcome = await outcomePromise;
        const reader = res.body!.getReader();
        const first = await reader.read();
        expect(first.done).toBe(false);

        await reader.cancel();
        const { hung, chunksSent } = await outcome.closed;
        expect(hung).toBe(true);
        expect(chunksSent).toBeLessThan(25);
        expect(getEventListeners(controller.signal, "abort")).toEqual([]);
      }
    }
  );
});

interface StreamCase {
  start: (
    mode: "sse" | "sse-short" | "sse-short-nodone" | "sse-anthropic",
    signal: AbortSignal
  ) => AsyncIterable<unknown> | Promise<AsyncIterable<unknown>>;
  mode: "sse" | "sse-anthropic";
  shortMode?: "sse-short" | "sse-short-nodone";
  abortErrorName: string;
}

const STREAM_CASES: Array<[string, StreamCase]> = [
  [
    "alibaba chat.completions stream",
    {
      mode: "sse",
      abortErrorName: "AbortError",
      start: (mode, signal) =>
        createAlibaba({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).post.stream.compatibleMode.v1.chat.completions(
          { model: "qwen-plus", messages: [{ role: "user", content: "hi" }] },
          signal
        ),
    },
  ],
  [
    "anthropic messages stream",
    {
      mode: "sse-anthropic",
      abortErrorName: "AbortError",
      start: (mode, signal) =>
        createAnthropic({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).post.stream.v1.messages(
          {
            model: "claude-sonnet-4-6",
            max_tokens: 16,
            messages: [{ role: "user", content: "hi" }],
          },
          signal
        ),
    },
  ],
  [
    "fal v1.serverless.logs.stream",
    {
      mode: "sse",
      shortMode: "sse-short-nodone",
      abortErrorName: "AbortError",
      start: (mode, signal) =>
        createFal({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).v1.serverless.logs.stream(undefined, undefined, signal),
    },
  ],
  [
    "fal post.stream.v1.serverless.logs.stream",
    {
      mode: "sse",
      shortMode: "sse-short-nodone",
      abortErrorName: "AbortError",
      start: (mode, signal) =>
        createFal({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).post.stream.v1.serverless.logs.stream(undefined, undefined, signal),
    },
  ],
  [
    "fireworks chat.completions stream",
    {
      mode: "sse",
      abortErrorName: "AbortError",
      start: (mode, signal) =>
        createFireworks({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).post.stream.inference.v1.chat.completions(
          {
            model: "accounts/fireworks/models/test",
            messages: [{ role: "user", content: "hi" }],
          },
          signal
        ),
    },
  ],
  [
    "fireworks completions stream",
    {
      mode: "sse",
      abortErrorName: "AbortError",
      start: (mode, signal) =>
        createFireworks({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).post.stream.inference.v1.completions(
          {
            model: "accounts/fireworks/models/test",
            prompt: "hi",
          },
          signal
        ),
    },
  ],
  [
    "fireworks messages stream",
    {
      mode: "sse-anthropic",
      abortErrorName: "AbortError",
      start: (mode, signal) =>
        createFireworks({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).post.stream.inference.v1.messages(
          {
            model: "accounts/fireworks/models/test",
            max_tokens: 16,
            messages: [{ role: "user", content: "hi" }],
          },
          signal
        ),
    },
  ],
  [
    "flow2api v1.chat.completions stream",
    {
      mode: "sse",
      abortErrorName: "Flow2ApiError",
      start: async (mode, signal) =>
        (await createFlow2Api({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).v1.chat.completions(
          {
            model: "gemini-2.5-flash",
            messages: [{ role: "user", content: "hi" }],
            stream: true,
          },
          signal
        )) as AsyncIterable<unknown>,
    },
  ],
  [
    "flow2api streamGenerateContent",
    {
      mode: "sse",
      abortErrorName: "Flow2ApiError",
      start: (mode, signal) =>
        createFlow2Api({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).v1beta.models.streamGenerateContent(
          "gemini-2.5-flash",
          { contents: [{ role: "user", parts: [{ text: "hi" }] }] },
          signal
        ),
    },
  ],
  [
    "kimicoding messages stream",
    {
      mode: "sse-anthropic",
      abortErrorName: "AbortError",
      start: (mode, signal) =>
        createKimiCoding({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).post.stream.coding.v1.messages(
          {
            model: "kimi-for-coding",
            max_tokens: 16,
            messages: [{ role: "user", content: "hi" }],
          },
          signal
        ),
    },
  ],
  [
    "kimicoding chat.completions stream",
    {
      mode: "sse",
      abortErrorName: "AbortError",
      start: (mode, signal) =>
        createKimiCoding({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).post.stream.coding.v1.chat.completions(
          {
            model: "kimi-for-coding",
            messages: [{ role: "user", content: "hi" }],
          },
          signal
        ),
    },
  ],
  [
    "kie gemini3Pro chat.completions stream",
    {
      mode: "sse",
      abortErrorName: "AbortError",
      start: async (mode, signal) =>
        (await createKie({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).gemini3Pro.post.v1.chat.completions(
          {
            messages: [
              { role: "user", content: [{ type: "text", text: "hi" }] },
            ],
            stream: true,
          },
          signal
        )) as AsyncIterable<unknown>,
    },
  ],
  [
    "kie gemini31Pro chat.completions stream",
    {
      mode: "sse",
      abortErrorName: "AbortError",
      start: async (mode, signal) =>
        (await createKie({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).gemini31Pro.post.v1.chat.completions(
          {
            messages: [
              { role: "user", content: [{ type: "text", text: "hi" }] },
            ],
            stream: true,
          },
          signal
        )) as AsyncIterable<unknown>,
    },
  ],
  [
    "kie gemini36FlashOpenai chat.completions stream",
    {
      mode: "sse",
      abortErrorName: "AbortError",
      start: async (mode, signal) =>
        (await createKie({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).gemini36FlashOpenai.post.v1.chat.completions(
          {
            messages: [
              { role: "user", content: [{ type: "text", text: "hi" }] },
            ],
            stream: true,
          },
          signal
        )) as AsyncIterable<unknown>,
    },
  ],
  [
    "kie gemini37FlashOpenai chat.completions stream",
    {
      mode: "sse",
      abortErrorName: "AbortError",
      start: async (mode, signal) =>
        (await createKie({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).gemini37FlashOpenai.post.v1.chat.completions(
          {
            messages: [
              { role: "user", content: [{ type: "text", text: "hi" }] },
            ],
            stream: true,
          },
          signal
        )) as AsyncIterable<unknown>,
    },
  ],
  [
    "kie gemini38FlashOpenai chat.completions stream",
    {
      mode: "sse",
      abortErrorName: "AbortError",
      start: async (mode, signal) =>
        (await createKie({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).gemini38FlashOpenai.post.v1.chat.completions(
          {
            messages: [
              { role: "user", content: [{ type: "text", text: "hi" }] },
            ],
            stream: true,
          },
          signal
        )) as AsyncIterable<unknown>,
    },
  ],
  [
    "kie gemini4ArgonOpenai chat.completions stream",
    {
      mode: "sse",
      abortErrorName: "AbortError",
      start: async (mode, signal) =>
        (await createKie({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).gemini4ArgonOpenai.post.v1.chat.completions(
          {
            messages: [
              { role: "user", content: [{ type: "text", text: "hi" }] },
            ],
            stream: true,
          },
          signal
        )) as AsyncIterable<unknown>,
    },
  ],
  [
    "kie gemini4NeonOpenai chat.completions stream",
    {
      mode: "sse",
      abortErrorName: "AbortError",
      start: async (mode, signal) =>
        (await createKie({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).gemini4NeonOpenai.post.v1.chat.completions(
          {
            messages: [
              { role: "user", content: [{ type: "text", text: "hi" }] },
            ],
            stream: true,
          },
          signal
        )) as AsyncIterable<unknown>,
    },
  ],
  [
    "kie gpt52 chat.completions stream",
    {
      mode: "sse",
      abortErrorName: "AbortError",
      start: async (mode, signal) =>
        (await createKie({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).gpt52.post.v1.chat.completions(
          {
            messages: [
              { role: "user", content: [{ type: "text", text: "hi" }] },
            ],
            stream: true,
          },
          signal
        )) as AsyncIterable<unknown>,
    },
  ],
  [
    "kie gemini 3-6-flash streamGenerateContent",
    {
      mode: "sse",
      abortErrorName: "AbortError",
      start: async (mode, signal) =>
        (await createKie({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).gemini.post.v1.models.gemini36Flash.streamGenerateContent(
          { contents: [{ role: "user", parts: [{ text: "hi" }] }] },
          signal
        )) as AsyncIterable<unknown>,
    },
  ],
  [
    "kie gemini 3-7-flash streamGenerateContent",
    {
      mode: "sse",
      abortErrorName: "AbortError",
      start: async (mode, signal) =>
        (await createKie({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).gemini.post.v1.models.gemini37Flash.streamGenerateContent(
          { contents: [{ role: "user", parts: [{ text: "hi" }] }] },
          signal
        )) as AsyncIterable<unknown>,
    },
  ],
  [
    "kie gemini 3-8-flash streamGenerateContent",
    {
      mode: "sse",
      abortErrorName: "AbortError",
      start: async (mode, signal) =>
        (await createKie({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).gemini.post.v1.models.gemini38Flash.streamGenerateContent(
          { contents: [{ role: "user", parts: [{ text: "hi" }] }] },
          signal
        )) as AsyncIterable<unknown>,
    },
  ],
  [
    "kie gemini 4-neon streamGenerateContent",
    {
      mode: "sse",
      abortErrorName: "AbortError",
      start: async (mode, signal) =>
        (await createKie({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).gemini.post.v1.models.gemini4Neon.streamGenerateContent(
          { contents: [{ role: "user", parts: [{ text: "hi" }] }] },
          signal
        )) as AsyncIterable<unknown>,
    },
  ],
  [
    "kie codex responses stream",
    {
      mode: "sse",
      abortErrorName: "AbortError",
      start: async (mode, signal) =>
        (await createKie({
          apiKey: "test",
          baseURL: `${baseUrl}/${mode}`,
        }).post.codex.v1.responses(
          { model: "gpt-5.3-codex", input: "hi", stream: true },
          signal
        )) as AsyncIterable<unknown>,
    },
  ],
];

describe("streaming calls abort mid-stream, hang up server, and detach on break/end", () => {
  it.each(STREAM_CASES)(
    "%s: aborts at chunk 2, detaches on break, and detaches on normal end",
    async (
      _label,
      { start, mode, shortMode = "sse-short", abortErrorName }
    ) => {
      // 1. Mid-stream abort at chunk 2
      {
        const outcomePromise = nextRequestOutcome();
        const controller = new AbortController();
        const stream = await start(mode, controller.signal);
        let chunks = 0;
        let caught: unknown;
        try {
          for await (const chunk of stream) {
            expect(chunk).toBeDefined();
            chunks++;
            if (chunks === 2) controller.abort();
          }
        } catch (err) {
          caught = err;
        }
        expect(chunks).toBe(2);
        expect(caught).toBeInstanceOf(Error);
        expect((caught as Error).name).toBe(abortErrorName);

        const outcome = await outcomePromise;
        const { hung, chunksSent } = await outcome.closed;
        expect(hung).toBe(true);
        expect(chunksSent).toBeLessThan(25);
        expect(getEventListeners(controller.signal, "abort")).toEqual([]);
      }

      // 2. Leaving the loop with `break` (without aborting the caller's signal)
      {
        const outcomePromise = nextRequestOutcome();
        const controller = new AbortController();
        const stream = await start(mode, controller.signal);
        let chunks = 0;
        for await (const chunk of stream) {
          expect(chunk).toBeDefined();
          chunks++;
          if (chunks === 2) break;
        }
        expect(chunks).toBe(2);
        expect(getEventListeners(controller.signal, "abort")).toEqual([]);

        const outcome = await outcomePromise;
        const { hung, chunksSent } = await outcome.closed;
        expect(hung).toBe(true);
        expect(chunksSent).toBeLessThan(25);
      }

      // 3. Normal stream end
      {
        const outcomePromise = nextRequestOutcome();
        const controller = new AbortController();
        const stream = await start(shortMode, controller.signal);
        let chunks = 0;
        for await (const chunk of stream) {
          expect(chunk).toBeDefined();
          chunks++;
        }
        expect(chunks).toBeGreaterThanOrEqual(2);
        await (
          await outcomePromise
        ).closed;
        expect(getEventListeners(controller.signal, "abort")).toEqual([]);
      }
    }
  );
});
