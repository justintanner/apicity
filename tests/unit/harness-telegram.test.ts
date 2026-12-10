import { describe, expect, it } from "vitest";
import type { ChangedRecording, HarEntry } from "../har-data";
import {
  buildTelegramHarnessMessages,
  chunkMessage,
  collectMedia,
  formatTelegramEndpointMessageWithLivePoll,
  sendTelegramHarnessMessages,
  type EndpointDocRow,
  type TelegramHarnessMessage,
} from "../harness-telegram";

const endpointDocs: EndpointDocRow[] = [
  {
    provider: "fal",
    dotPath: "bytedance.seedSpeech.tts.v2",
    method: "POST",
    fullUrl: "https://api.fal.ai/v1/fal-ai/bytedance/seed-speech/tts/v2",
    docsUrl: "https://fal.ai/models/fal-ai/bytedance/seed-speech/tts/v2/api",
  },
  {
    provider: "binance",
    dotPath: "api.v3.exchangeInfo",
    method: "GET",
    fullUrl: "https://api.binance.com/api/v3/exchangeInfo{query}",
    docsUrl:
      "https://developers.binance.com/docs/binance-spot-api-docs/rest-api/general-endpoints#exchange-information",
  },
  {
    provider: "s3",
    dotPath: "buckets.head",
    method: "HEAD",
    fullUrl: "https://s3.us-east-1.amazonaws.com/{bucket}",
    docsUrl:
      "https://docs.aws.amazon.com/AmazonS3/latest/API/API_HeadBucket.html",
  },
  {
    provider: "s3",
    dotPath: "buckets.getCors",
    method: "GET",
    fullUrl: "https://s3.us-east-1.amazonaws.com/{bucket}?cors",
    docsUrl:
      "https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetBucketCors.html",
  },
  {
    provider: "s3",
    dotPath: "buckets.putAccelerateConfiguration",
    method: "PUT",
    fullUrl: "https://s3.us-east-1.amazonaws.com/{bucket}?accelerate",
    docsUrl:
      "https://docs.aws.amazon.com/AmazonS3/latest/API/API_PutBucketAccelerateConfiguration.html",
  },
  {
    provider: "s3",
    dotPath: "buckets.getLifecycle",
    method: "GET",
    fullUrl: "https://s3.us-east-1.amazonaws.com/{bucket}?lifecycle",
    docsUrl:
      "https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetBucketLifecycleConfiguration.html",
  },
  {
    provider: "s3",
    dotPath: "buckets.getLifecycleLegacy",
    method: "GET",
    fullUrl: "https://s3.us-east-1.amazonaws.com/{bucket}?lifecycle",
    docsUrl:
      "https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetBucketLifecycle.html",
  },
  {
    provider: "s3",
    dotPath: "buckets.getNotification",
    method: "GET",
    fullUrl: "https://s3.us-east-1.amazonaws.com/{bucket}?notification",
    docsUrl:
      "https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetBucketNotificationConfiguration.html",
  },
  {
    provider: "s3",
    dotPath: "buckets.getNotificationLegacy",
    method: "GET",
    fullUrl: "https://s3.us-east-1.amazonaws.com/{bucket}?notification",
    docsUrl:
      "https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetBucketNotification.html",
  },
  {
    provider: "s3",
    dotPath: "buckets.getMetadataTableConfiguration",
    method: "GET",
    fullUrl: "https://s3.us-east-1.amazonaws.com/{bucket}?metadataTable",
    docsUrl:
      "https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetBucketMetadataTableConfiguration.html",
  },
  {
    provider: "s3",
    dotPath: "buckets.listIntelligentTiering",
    method: "GET",
    fullUrl:
      "https://s3.us-east-1.amazonaws.com/{bucket}?intelligent-tiering{query}",
    docsUrl:
      "https://docs.aws.amazon.com/AmazonS3/latest/API/API_ListBucketIntelligentTieringConfigurations.html",
  },
  {
    provider: "s3",
    dotPath: "buckets.listMetrics",
    method: "GET",
    fullUrl: "https://s3.us-east-1.amazonaws.com/{bucket}?metrics{query}",
    docsUrl:
      "https://docs.aws.amazon.com/AmazonS3/latest/API/API_ListBucketMetricsConfigurations.html",
  },
  {
    provider: "s3",
    dotPath: "buckets.getMetrics",
    method: "GET",
    fullUrl: "https://s3.us-east-1.amazonaws.com/{bucket}?metrics{query}",
    docsUrl:
      "https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetBucketMetricsConfiguration.html",
  },
  {
    provider: "s3",
    dotPath: "buckets.listDirectory",
    method: "GET",
    fullUrl: "https://s3express-control.{param}.amazonaws.com/{query}",
    docsUrl:
      "https://docs.aws.amazon.com/AmazonS3/latest/API/API_ListDirectoryBuckets.html",
  },
  {
    provider: "s3",
    dotPath: "buckets.updateMetadataInventoryTable",
    method: "PUT",
    fullUrl:
      "https://s3.us-east-1.amazonaws.com/{bucket}?metadataInventoryTable",
    docsUrl:
      "https://docs.aws.amazon.com/AmazonS3/latest/API/API_UpdateBucketMetadataInventoryTableConfiguration.html",
  },
  {
    provider: "s3",
    dotPath: "objects.listLegacy",
    method: "GET",
    fullUrl: "https://s3.us-east-1.amazonaws.com/{bucket}{query}",
    docsUrl:
      "https://docs.aws.amazon.com/AmazonS3/latest/API/API_ListObjects.html",
  },
  {
    provider: "s3",
    dotPath: "objects.put",
    method: "PUT",
    fullUrl: "https://s3.us-east-1.amazonaws.com/{bucket}/{key}",
    docsUrl:
      "https://docs.aws.amazon.com/AmazonS3/latest/API/API_PutObject.html",
  },
  {
    provider: "s3",
    dotPath: "objects.copy",
    method: "PUT",
    fullUrl: "https://s3.us-east-1.amazonaws.com/{bucket}/{key}",
    docsUrl:
      "https://docs.aws.amazon.com/AmazonS3/latest/API/API_CopyObject.html",
  },
  {
    provider: "s3",
    dotPath: "objects.rename",
    method: "PUT",
    fullUrl:
      "https://s3express-{param}.{param}.amazonaws.com/{bucket}/{key}?renameObject",
    docsUrl:
      "https://docs.aws.amazon.com/AmazonS3/latest/API/API_RenameObject.html",
  },
  {
    provider: "s3",
    dotPath: "objects.getAttributes",
    method: "GET",
    fullUrl:
      "https://s3.us-east-1.amazonaws.com/{bucket}/{key}?attributes{query}",
    docsUrl:
      "https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetObjectAttributes.html",
  },
  {
    provider: "s3",
    dotPath: "objects.updateEncryption",
    method: "PUT",
    fullUrl:
      "https://s3.us-east-1.amazonaws.com/{bucket}/{key}?encryption{query}",
    docsUrl:
      "https://docs.aws.amazon.com/AmazonS3/latest/API/API_UpdateObjectEncryption.html",
  },
  {
    provider: "s3",
    dotPath: "objectLambda.writeGetObjectResponse",
    method: "POST",
    fullUrl:
      "https://{param}.s3-object-lambda.{param}.amazonaws.com/WriteGetObjectResponse",
    docsUrl:
      "https://docs.aws.amazon.com/AmazonS3/latest/API/API_WriteGetObjectResponse.html",
  },
  {
    provider: "b2",
    dotPath: "objects.listLegacy",
    method: "GET",
    fullUrl: "https://s3.us-west-004.backblazeb2.com/{bucket}{query}",
    docsUrl:
      "https://www.backblaze.com/docs/en/cloud-storage-call-the-s3-compatible-api",
  },
  {
    provider: "b2",
    dotPath: "objects.list",
    method: "GET",
    fullUrl:
      "https://s3.us-west-004.backblazeb2.com/{bucket}?list-type=2{query}",
    docsUrl:
      "https://www.backblaze.com/docs/en/cloud-storage-call-the-s3-compatible-api",
  },
  {
    provider: "xai",
    dotPath: "managementApi.v1.collections",
    method: "POST",
    fullUrl: "https://management-api.x.ai/v1/collections",
    docsUrl: "https://docs.x.ai/docs/api-reference",
  },
  {
    provider: "xai",
    dotPath: "v1.documents.search",
    method: "POST",
    fullUrl: "https://api.x.ai/v1/documents/search",
    docsUrl:
      "https://docs.x.ai/developers/rest-api-reference/collections/search",
  },
  {
    provider: "polymarket",
    dotPath: "clob.auth.apiKey",
    method: "POST",
    fullUrl: "https://clob.polymarket.com/auth/api-key",
    docsUrl: "https://docs.polymarket.com/api-reference/authentication",
  },
  {
    provider: "kie",
    dotPath: "api.fileStreamUpload",
    method: "POST",
    fullUrl: "https://kieai.redpandaai.co/api/file-stream-upload",
    docsUrl: "https://docs.kie.ai/file-upload-api/upload-file-stream",
  },
  {
    provider: "kie",
    dotPath: "api.v1.jobs.createTask",
    method: "POST",
    fullUrl: "https://api.kie.ai/api/v1/jobs/createTask",
    docsUrl: "https://docs.kie.ai/market/quickstart",
  },
  {
    provider: "kie",
    dotPath: "api.v1.jobs.recordInfo",
    method: "GET",
    fullUrl: "https://api.kie.ai/api/v1/jobs/recordInfo?taskId={taskId}",
    docsUrl: "https://docs.kie.ai/market/common/get-task-detail",
  },
  {
    provider: "alibaba",
    dotPath: "api.v1.services.aigc.videoGeneration.videoSynthesis",
    method: "POST",
    fullUrl:
      "https://dashscope.aliyuncs.com/api/v1/services/aigc/video-generation/video-synthesis",
    docsUrl: "https://help.aliyun.com/zh/model-studio",
  },
];

function seedSpeechRecording(): ChangedRecording {
  return {
    provider: "fal",
    recordingName: "fal/bytedance-seed-speech-tts-v2",
    changeType: "new",
    filePath:
      "tests/recordings/fal_2801268556/" +
      "bytedance-seed-speech-tts-v2_817081260/recording.har",
    entries: [
      {
        request: {
          method: "POST",
          url: "https://fal.run/fal-ai/bytedance/seed-speech/tts/v2",
          headers: [{ name: "content-type", value: "application/json" }],
          postData: {
            mimeType: "application/json",
            text: JSON.stringify({
              text: "Hello from Apicity.",
              voice: "stokie_en",
              output_format: "mp3",
            }),
          },
        },
        response: {
          status: 200,
          statusText: "OK",
          headers: [{ name: "content-type", value: "application/json" }],
          content: {
            mimeType: "application/json",
            text: JSON.stringify({
              audio: {
                url: "https://v3b.fal.media/files/b/audio.mp3",
                content_type: "audio/mpeg",
              },
            }),
          },
        },
      },
    ],
  };
}

function s3HeadBucketRecording(): ChangedRecording {
  return {
    provider: "s3",
    recordingName: "s3/bucket-read",
    changeType: "new",
    filePath:
      "tests/recordings/s3_106018211/" + "bucket-read_992866278/recording.har",
    entries: [
      {
        request: {
          method: "HEAD",
          url: "https://apicity-s3-fixtures.s3.us-east-1.amazonaws.com/",
          headers: [],
        },
        response: {
          status: 200,
          statusText: "OK",
          headers: [
            { name: "x-amz-bucket-region", value: "us-east-1" },
            { name: "x-amz-access-point-alias", value: "false" },
            { name: "x-amz-request-id", value: "redacted-noise" },
          ],
          content: {},
        },
      },
    ],
  };
}

function jsonHarEntry(
  method: string,
  url: string,
  requestBody: unknown,
  responseBody: unknown
): HarEntry {
  return {
    request: {
      method,
      url,
      headers: [{ name: "content-type", value: "application/json" }],
      postData:
        requestBody === null
          ? undefined
          : {
              mimeType: "application/json",
              text: JSON.stringify(requestBody),
            },
    },
    response: {
      status: 200,
      statusText: "OK",
      headers: [{ name: "content-type", value: "application/json" }],
      content: {
        mimeType: "application/json",
        text: JSON.stringify(responseBody),
      },
    },
  };
}

// A z.ai-style generation whose recorded polls never reach terminal success:
// the job was still running when the HAR was captured. The last poll carries an
// intermediate frame that must NOT be sent as the final media.
function kiePendingGenerationRecording(): ChangedRecording {
  const taskId = "task-pending";
  const inputUrl = "https://example.com/input.png";
  const intermediateUrl =
    "https://tempfile.aiquickdraw.com/generated/intermediate.jpg";
  const param = JSON.stringify({
    input: JSON.stringify({
      image_urls: [inputUrl],
      prompt: "Render a slow-baking poster.",
    }),
    model: "grok-imagine/image-to-image",
  });

  return {
    provider: "kie",
    recordingName: "kie/grok-imagine-pending",
    changeType: "new",
    filePath:
      "tests/recordings/kie_2079838932/" +
      "grok-imagine-pending_123/recording.har",
    entries: [
      jsonHarEntry(
        "POST",
        "https://api.kie.ai/api/v1/jobs/createTask",
        {
          model: "grok-imagine/image-to-image",
          input: {
            prompt: "Render a slow-baking poster.",
            image_urls: [inputUrl],
          },
        },
        { code: 200, msg: "success", data: { taskId, recordId: taskId } }
      ),
      jsonHarEntry(
        "GET",
        `https://api.kie.ai/api/v1/jobs/recordInfo?taskId=${taskId}`,
        null,
        {
          code: 200,
          msg: "success",
          data: { taskId, state: "waiting", param, resultJson: "" },
        }
      ),
      jsonHarEntry(
        "GET",
        `https://api.kie.ai/api/v1/jobs/recordInfo?taskId=${taskId}`,
        null,
        {
          code: 200,
          msg: "success",
          data: {
            taskId,
            state: "generating",
            param,
            // An intermediate preview frame that must be suppressed.
            resultJson: JSON.stringify({ resultUrls: [intermediateUrl] }),
          },
        }
      ),
    ],
  };
}

function mediaUrls(message: {
  media: Array<{
    source: { type: "url"; url: string } | { type: "base64"; data: string };
  }>;
}): string[] {
  return message.media.flatMap((item) =>
    item.source.type === "url" ? [item.source.url] : []
  );
}

describe("harness Telegram messages", () => {
  it("renders response headers when the endpoint has no response body", () => {
    const [message] = buildTelegramHarnessMessages(
      [s3HeadBucketRecording()],
      endpointDocs
    );

    expect(message.apicityPath).toBe("s3.buckets.head");
    expect(message.text).toContain("Response headers");
    expect(message.text).toContain("x-amz-bucket-region");
    expect(message.text).toContain("us-east-1");
    expect(message.text).not.toContain("redacted-noise");
  });

  it("redacts credential-shaped headers and drops cookies", () => {
    const recording = seedSpeechRecording();
    recording.entries[0].request.headers = [
      { name: "authorization", value: "Bearer real-key-leak" },
      { name: "x-custom-token", value: "real-token-leak" },
      { name: "cookie", value: "session=real-cookie-leak" },
      { name: "accept", value: "application/json" },
    ];
    recording.entries[0].response.headers = [
      { name: "set-cookie", value: "PHPSESSID=real-session-leak" },
      { name: "anthropic-organization-id", value: "org-real-leak" },
      { name: "openai-project", value: "proj-real-leak" },
      { name: "request-id", value: "req-real-leak" },
      { name: "x-request-id", value: "req-x-real-leak" },
      { name: "content-type", value: "application/json" },
    ];

    const [message] = buildTelegramHarnessMessages([recording], endpointDocs);
    const all = message.chunks.join("\n");

    expect(all).toContain("accept: application/json");
    expect(all).toContain("authorization: ***");
    expect(all).toContain("x-custom-token: ***");
    expect(all).not.toContain("real-key-leak");
    expect(all).not.toContain("real-token-leak");
    expect(all).not.toContain("real-cookie-leak");
    expect(all).not.toContain("real-session-leak");
    expect(all).not.toContain("org-real-leak");
    expect(all).not.toContain("proj-real-leak");
    expect(all).not.toContain("req-real-leak");
    expect(all).not.toContain("req-x-real-leak");
  });

  it("redacts Polymarket auth secrets from Telegram previews", () => {
    const recording: ChangedRecording = {
      provider: "polymarket",
      recordingName: "polymarket/clob-auth-api-key",
      changeType: "new",
      filePath:
        "tests/recordings/polymarket_3782428595/" +
        "clob-auth-api-key_123456789/recording.har",
      entries: [
        {
          request: {
            method: "POST",
            url: "https://clob.polymarket.com/auth/api-key",
            headers: [
              { name: "POLY_API_KEY", value: "poly-api-key" },
              { name: "POLY_PASSPHRASE", value: "poly-passphrase" },
              { name: "POLY_SIGNATURE", value: "poly-signature" },
              { name: "POLY_ADDRESS", value: "0xabc123" },
              { name: "POLY_TIMESTAMP", value: "1700000000" },
              { name: "POLY_NONCE", value: "7" },
              { name: "X-Relayer-API-Key", value: "relayer-key" },
              { name: "content-type", value: "application/json" },
            ],
            postData: {
              mimeType: "application/json",
              text: JSON.stringify({
                signature: "request-signature",
                builderApiKey: "builder-body-key",
              }),
            },
          },
          response: {
            status: 200,
            statusText: "OK",
            headers: [{ name: "content-type", value: "application/json" }],
            content: {
              mimeType: "application/json",
              text: JSON.stringify({
                apiKey: "created-api-key",
                secret: "created-secret",
                passphrase: "created-passphrase",
              }),
            },
          },
        },
      ],
    };

    const [message] = buildTelegramHarnessMessages([recording], endpointDocs);
    const all = message.chunks.join("\n");

    expect(message.apicityPath).toBe("polymarket.clob.auth.apiKey");
    expect(all).toContain("POLY_ADDRESS: ***");
    expect(all).toContain('"apiKey": "***"');
    expect(all).toContain('"secret": "***"');
    expect(all).toContain('"passphrase": "***"');
    for (const leaked of [
      "poly-api-key",
      "poly-passphrase",
      "poly-signature",
      "0xabc123",
      "1700000000",
      "relayer-key",
      "request-signature",
      "builder-body-key",
      "created-api-key",
      "created-secret",
      "created-passphrase",
    ]) {
      expect(all).not.toContain(leaked);
    }
  });

  it("splits oversized content into chunks under Telegram's limit", () => {
    const bigJson = JSON.stringify(
      { rows: Array.from({ length: 400 }, (_, i) => `value & <tag> ${i}`) },
      null,
      2
    );
    const chunks = chunkMessage(
      "✅ <b>fal/huge-response</b>",
      "fal/huge-response",
      [
        { title: "Request body (1 KB)", body: '{"prompt":"hi"}' },
        { title: "Response body (20 KB)", body: bigJson },
      ]
    );

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(4096);
      // Blockquotes always open and close within a single chunk.
      expect(chunk.split("<blockquote expandable>").length).toBe(
        chunk.split("</blockquote>").length
      );
      // No raw angle brackets from the body escaped content.
      expect(chunk).not.toContain("<tag>");
    }
    expect(chunks[0]).toContain("✅ <b>fal/huge-response</b>");
    expect(chunks[1]).toContain("<b>fal/huge-response</b> <i>(part 2/");
    expect(chunks.join("")).toContain("— part 1/");
  });

  it("collects base64 response bodies as inline media uploads", () => {
    const recording = seedSpeechRecording();
    recording.entries[0].response.content = {
      mimeType: "audio/mpeg",
      encoding: "base64",
      text: Buffer.from("fake-mp3-bytes").toString("base64"),
    };

    const items = collectMedia(
      recording,
      "fal.run.bytedance.seedSpeech.tts.v2"
    );

    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe("audio");
    expect(items[0].mime).toBe("audio/mpeg");
    expect(items[0].filename).toBe("bytedance-seed-speech-tts-v2-1.mp3");
    expect(items[0].source).toEqual({
      type: "base64",
      data: Buffer.from("fake-mp3-bytes").toString("base64"),
    });
    expect(items[0].caption.length).toBeLessThanOrEqual(1024);
  });
});

describe("harness Telegram live poll-and-wait", () => {
  it("does not headline an incomplete generation as complete when the live poll is unreachable", async () => {
    // The recorded taskId / signed media URLs are expired and auth is redacted,
    // so against a committed HAR the live poll can only fail — exactly the
    // ac-x8rgr scenario. The message must NOT imply the generation finished:
    // no ✅, no generated/intermediate output frame, and the status line marks
    // it incomplete. The recorded input frame may still appear as context.
    const fetchImpl = (async () => {
      throw new Error("network down");
    }) as unknown as typeof fetch;

    const message = await formatTelegramEndpointMessageWithLivePoll(
      kiePendingGenerationRecording(),
      endpointDocs,
      { fetchImpl, sleepImpl: async () => {}, maxAttempts: 2 }
    );

    // Header must reflect the generation's pending state, not the poll's
    // HTTP 200 — a ✅ here is the "preview implies completion" bug.
    expect(message.text).toContain("⏳");
    expect(message.text).not.toContain("✅");
    expect(message.text).toContain("Generation did not reach terminal success");
    // No completed-media preview: the intermediate output frame must never be
    // offered as uploadable media.
    expect(mediaUrls(message)).not.toContain(
      "https://tempfile.aiquickdraw.com/generated/intermediate.jpg"
    );
  });
});

describe("harness Telegram send retry", () => {
  // CI run 48280407684 (merge of PR 925) failed its endpoint-telegram job on
  // one connect timeout to api.telegram.org; undici surfaces that as a thrown
  // `TypeError: fetch failed` with an ETIMEDOUT cause, not as a response.
  function connectTimeout(): TypeError {
    const cause = Object.assign(new Error("connect ETIMEDOUT"), {
      code: "ETIMEDOUT",
    });
    return new TypeError("fetch failed", { cause });
  }

  function oneChunkMessage(): TelegramHarnessMessage {
    return {
      provider: "fal",
      recordingName: "send-retry",
      recordingPath: "tests/recordings/send-retry.har",
      endpoint: "POST https://fal.run/example",
      apicityPath: "fal.example",
      status: "200",
      chunks: ["<b>send-retry</b>"],
      text: "<b>send-retry</b>",
      media: [],
      parse_mode: "HTML",
    };
  }

  function transport(outcomes: Array<"throw" | number>) {
    const calls: Array<{ url: string; body: unknown }> = [];
    const sleeps: number[] = [];
    const fetchImpl = (async (url: string | URL, init?: RequestInit) => {
      calls.push({ url: String(url), body: init?.body });
      const outcome = outcomes[calls.length - 1];
      // An unplanned call answers, never throws: a throw here would feed a
      // runaway retry loop that never yields to the test timeout.
      if (outcome === undefined) {
        return new Response("unexpected extra fetch", { status: 500 });
      }
      if (outcome === "throw") throw connectTimeout();
      return new Response(JSON.stringify({ ok: outcome === 200 }), {
        status: outcome,
        headers: { "content-type": "application/json" },
      });
    }) as unknown as typeof fetch;
    const sleepImpl = async (ms: number) => {
      sleeps.push(ms);
    };
    return { calls, sleeps, fetchImpl, sleepImpl };
  }

  it("retries a send whose fetch threw once, after a short wait", async () => {
    const t = transport(["throw", 200]);

    await sendTelegramHarnessMessages(
      "bot-token",
      "chat-1",
      [oneChunkMessage()],
      { fetchImpl: t.fetchImpl, sleepImpl: t.sleepImpl }
    );

    expect(t.calls).toHaveLength(2);
    expect(t.calls[1]).toEqual(t.calls[0]);
    expect(t.calls[0].url).toBe(
      "https://api.telegram.org/botbot-token/sendMessage"
    );
    expect(JSON.parse(String(t.calls[0].body))).toEqual({
      chat_id: "chat-1",
      text: "<b>send-retry</b>",
      parse_mode: "HTML",
    });
    // The wait went through the injected clock: no real sleep in the suite.
    expect(t.sleeps).toEqual([5_000]);
  });

  it("fails the run when the one retry throws too", async () => {
    const t = transport(["throw", "throw"]);

    const sent = sendTelegramHarnessMessages(
      "bot-token",
      "chat-1",
      [oneChunkMessage()],
      { fetchImpl: t.fetchImpl, sleepImpl: t.sleepImpl }
    );

    await expect(sent).rejects.toThrow("fetch failed");
    expect(t.calls).toHaveLength(2);
    expect(t.sleeps).toEqual([5_000]);
  });

  it("does not retry a Telegram error response", async () => {
    const t = transport([400]);

    const sent = sendTelegramHarnessMessages(
      "bot-token",
      "chat-1",
      [oneChunkMessage()],
      { fetchImpl: t.fetchImpl, sleepImpl: t.sleepImpl }
    );

    await expect(sent).rejects.toThrow(
      "Telegram send failed for send-retry: 400"
    );
    expect(t.calls).toHaveLength(1);
    expect(t.sleeps).toEqual([]);
  });
});
