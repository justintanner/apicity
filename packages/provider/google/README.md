# @apicity/google

[![npm](https://img.shields.io/npm/v/@apicity/google?color=cb0000)](https://www.npmjs.com/package/@apicity/google)
[![dependencies](https://img.shields.io/badge/dependencies-2-blue)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue?logo=typescript&logoColor=white)](tsconfig.json)
[![docs](https://img.shields.io/badge/docs-docs.cloud.google.com-blue)](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/reference/express-mode/rest/v1/publishers.models/generateContent)

Google Gemini provider for express-mode generateContent.

Runtime dependencies:

- `ws@^8.23.0` — authenticated server WebSocket transport for the Live API exported from `@apicity/google/realtime`
- `zod@^4.6.6` — request schemas attached to every POST endpoint as `.schema`

## Installation

```bash
npm install @apicity/google
# or
pnpm add @apicity/google
```

## Quick Start

```typescript
import { createGoogle } from "@apicity/google";

const google = createGoogle({ apiKey: process.env.GOOGLE_API_KEY! });
```

## Live API WebSocket transport

`@apicity/google/realtime` exports `connectGoogleBidiGenerateContent` and
`googleBidiGenerateContentURL`, a WebSocket transport for the Vertex AI
Live API (`BidiGenerateContent`: `gemini-transcribe-live-1` and
`gemini-3.5-transcribe-live` transcribe, `gemini-3.8-live` answers out
loud) built on `ws`. It sends
`Authorization: Bearer <oauthToken>` when the client has an
`oauthToken`, otherwise `x-goog-api-key`, so run it on the server. You can
also open a session through the factory leaf
`google.ws.google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent(location, options)`,
which lazy-loads `./realtime` so the main `@apicity/google` entry point
never imports `ws`.

```typescript
import { createGoogle, googleLiveModelName } from "@apicity/google";

const location = "us";
const google = createGoogle({
  apiKey: "",
  oauthToken: process.env.GOOGLE_OAUTH_TOKEN!,
});
const connection =
  await google.ws.google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent(
    location,
    {
      onEvent: (message) => {
        const final = message.serverContent?.inputTranscription;
        if (final?.text) console.log(final.languageCode, final.text);
        if (message.usageMetadata) console.log(message.usageMetadata);
      },
      onError: (error) => console.error(error.message),
    }
  );

connection.send({
  setup: {
    model: googleLiveModelName("gemini-transcribe-live-1", {
      project: "my-project",
      location,
    }),
    generationConfig: { responseModalities: ["TEXT"] },
    inputAudioTranscription: {},
  },
});

// Wait for a `setupComplete` message, then stream 16 kHz mono 16-bit PCM:
const pcmChunk = new Uint8Array(3200); // 100 ms of audio
connection.send({
  realtimeInput: {
    audio: {
      mimeType: "audio/pcm;rate=16000",
      data: Buffer.from(pcmChunk).toString("base64"),
    },
  },
});
connection.send({ realtimeInput: { audioStreamEnd: true } });

connection.close();
await connection.closed;
```

- The location picks the host: `us` and `eu` dial
  `aiplatform.{location}.rep.googleapis.com`, `global` dials
  `aiplatform.googleapis.com`, and a region dials
  `{location}-aiplatform.googleapis.com`. `gemini-transcribe-live-1` is
  served on `us` and `eu`; `gemini-3.5-transcribe-live` (and
  `gemini-3.5-transcribe-live-preview`) on `global`, `us`, and `eu`;
  `gemini-3.8-live` on `us`, `eu`, `us-central1` and `asia-south1`. A
  location outside `[a-z0-9-]` is refused with `GoogleError` 400 before
  any socket opens.
- For a spoken conversation, name `gemini-3.8-live` and send
  `generationConfig: { responseModalities: ["AUDIO"] }` (plus
  `outputAudioTranscription: {}` for a text transcript). The reply streams
  as `serverContent.modelTurn.parts[].inlineData` holding base64
  `audio/pcm;rate=24000`, then `generationComplete` and `turnComplete`.
- `setup.model` is a resource name: build it with `googleLiveModelName`,
  passing the same location the session dials. With only an express-mode
  API key on `global`, `gemini-transcribe-live-1` and
  `gemini-3.5-transcribe-live` close the session with code 1007 (probed
  2026-12-12 and 2026-12-18); use an OAuth token.
- The server answers the upgrade before it checks the credential or the
  model, so the leaf's promise resolves first and a refusal arrives
  afterwards: a close other than 1000 that you did not request reaches
  `onError` as a `GoogleError` (status 502) whose `body` holds
  `{ closeCode, reason }` (1008 for a missing credential or an unknown
  model), then `onClose` runs.
- `baseURL` accepts an `http(s)://` origin and maps it to
  `ws(s)://<host>/ws/google.cloud.aiplatform.v1.LlmBidiService/BidiGenerateContent`;
  a `ws(s)://` URL with an explicit path is used as given.
- `timeout` bounds the handshake (default 15 s) and `signal` aborts it or
  an open connection. An HTTP answer to the upgrade rejects with
  `GoogleError` carrying its status. Server messages arrive as JSON in
  text or binary frames; a frame that is not a JSON object closes the
  connection and reports `Invalid Live API message` through `onError`.
- Usage arrives in `usageMetadata` (token counts by modality, plus
  `thoughtsTokenCount` from `gemini-3.8-live`, which bills as text
  output); price a session with `@apicity/cost` by passing those counts
  as `costHints`.

See the Vertex AI
[Live API session guide](https://docs.cloud.google.com/gemini/platform/models/live-api/start-manage-session)
for the message reference and session limits.

## API Reference

11 endpoints across 4 groups. Each method mirrors an upstream URL path.

### google

<details>
<summary><code>WS</code> <b><code>google.google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent</code></b></summary>

<code>WS wss://{location}-aiplatform.googleapis.com/ws/google.cloud.aiplatform.v1.LlmBidiService/BidiGenerateContent</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.cloud.google.com/gemini/platform/models/live-api/start-manage-session)

```typescript
const res = await google.ws.google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent({ /* ... */ });
```

Source: [`packages/provider/google/src/google.ts`](src/google.ts)

</details>

### projects

<details>
<summary><code>GET</code> <b><code>google.v1.projects.locations.global.interactions</code></b></summary>

<code>GET https://aiplatform.googleapis.com/v1/projects/{project}/locations/global/interactions/{id}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.cloud.google.com/gemini-enterprise-agent-platform/reference/models/interactions-api)

```typescript
const res = await google.get.v1.projects.locations.global.interactions("your-project-id", "interaction-id");
```

Source: [`packages/provider/google/src/google.ts`](src/google.ts)

</details>

<details>
<summary><code>POST</code> <b><code>google.v1.projects.locations.global.interactions</code></b></summary>

<code>POST https://aiplatform.googleapis.com/v1/projects/{project}/locations/global/interactions</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.cloud.google.com/gemini-enterprise-agent-platform/reference/models/interactions-api)

Project-scoped global Vertex AI Interactions API route (requires OAuth2 Bearer auth via `oauthToken`, not `x-goog-api-key`). Serves global-only video models `gemini-omni-1.2-flash` (3-15 s, $12/1M video-out tokens) and `gemini-omni-1.1-flash-preview` (3-10 s, $17.50/1M video-out tokens) at `360p`, `720p`, `1080p`, or `4k` across `16:9`/`9:16` with inline or GCS URI delivery, alongside $1.50/1M input and $9.00/1M text/reasoning output tokens. Also serves `lyria-3-pro-preview` (full songs up to 184 s, $0.08 each) and `lyria-3-clip-preview` (30 s clips) with `store: false`: the MP3 is the base64 `data` of the `audio` part in `steps[].content[]`, after text parts with the lyrics or structure and a caption. Lyria requests carry `Api-Revision: 2026-05-20`; calls without it came back `completed` with no `steps`.

```typescript
const res = await google.post.v1.projects.locations.global.interactions("your-project-id", {
  model: "gemini-omni-1.2-flash",
  store: false,
  input: [
    {
      type: "user_input",
      content: [{ type: "text", text: "A red paper boat drifts across a pond." }],
    },
  ],
  response_format: [
    {
      type: "video",
      delivery: "inline",
      aspect_ratio: "16:9",
      resolution: "360p",
      duration: "3s",
    },
  ],
});
```

Source: [`packages/provider/google/src/google.ts`](src/google.ts)

</details>

<details>
<summary><code>POST</code> <b><code>google.v1.projects.locations.publishers.google.models.fetchPredictOperation</code></b></summary>

<code>POST https://{region}-aiplatform.googleapis.com/v1/projects/{project}/locations/{location}/publishers/google/models/{model}:fetchPredictOperation</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/video/generate-videos-from-text)

Polls a Vertex AI Veo long-running operation returned by `predictLongRunning` until `done: true`, yielding `response.videos[]` with `bytesBase64Encoded` or `gcsUri` plus `mimeType`. When called through `apicity`, inline `bytesBase64Encoded` and `gcsUri` MP4 outputs are saved automatically to the output directory.

```typescript
const status = await google.post.v1.projects.locations.publishers.google.models.fetchPredictOperation(
  "your-project-id",
  "us-central1",
  "veo-3.1-lite-generate-001",
  {
    operationName: "projects/your-project-id/locations/us-central1/publishers/google/models/veo-3.1-lite-generate-001/operations/op-id",
  }
);
```

Source: [`packages/provider/google/src/google.ts`](src/google.ts)

</details>

<details>
<summary><code>POST</code> <b><code>google.v1.projects.locations.publishers.google.models.generateContent</code></b></summary>

<code>POST https://{region}-aiplatform.googleapis.com/v1/projects/{project}/locations/{location}/publishers/google/models/{model}:generateContent</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/reference/rest/v1/projects.locations.publishers.models/generateContent)

Project-scoped regional and multi-region Vertex AI `generateContent` route, required by multi-region-only models such as `gemini-transcribe-1` (which returns 404 on `locations/global` and single regions). Routes `us` and `eu` to `aiplatform.{location}.rep.googleapis.com`, single regions (such as `us-central1`) to `{location}-aiplatform.googleapis.com`, and `global` to `aiplatform.googleapis.com` unless `baseURL` is overridden. Accepts `x-goog-api-key` or OAuth2 Bearer auth via `oauthToken`. For `gemini-transcribe-1`, pass inline or GCS audio parts and optional `generationConfig.audioTranscriptionConfig` (`mode` `VERBATIM` or `SMART`, `wordTimestamp`, `diarization`, `languageCodes`, `customVocabulary`, `sourceText`; `wordTimestamp` and `diarization` are refused with `SMART`); lists at $1.25/1M audio input tokens (~25 tok/s) and $7.50/1M text output tokens (`usageMetadata`).

```typescript
const res = await google.post.v1.projects.locations.publishers.google.models.generateContent(
  "your-project-id",
  "us",
  "gemini-transcribe-1",
  {
    contents: [
      {
        role: "user",
        parts: [
          {
            inlineData: {
              mimeType: "audio/wav",
              data: "<base64-encoded-wav>",
            },
          },
        ],
      },
    ],
    generationConfig: {
      audioTranscriptionConfig: {
        mode: "VERBATIM",
        wordTimestamp: true,
      },
    },
  }
);
```

Source: [`packages/provider/google/src/google.ts`](src/google.ts)

</details>

<details>
<summary><code>POST</code> <b><code>google.v1.projects.locations.publishers.google.models.predictLongRunning</code></b></summary>

<code>POST https://{region}-aiplatform.googleapis.com/v1/projects/{project}/locations/{location}/publishers/google/models/{model}:predictLongRunning</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/video/generate-videos-from-text)

Starts an asynchronous Vertex AI Veo video generation job (returns an operation `name` to poll with `fetchPredictOperation`). Routes multi-regions `us` and `eu` to `aiplatform.{location}.rep.googleapis.com`, single-region locations (such as `us-central1`) to `{location}-aiplatform.googleapis.com`, and `global` to `aiplatform.googleapis.com` unless `baseURL` is overridden. Accepts `x-goog-api-key` on regional and multi-region hosts or OAuth2 Bearer auth via `oauthToken` on regional, multi-region, and global hosts. Omit `parameters.storageUri` to return inline `bytesBase64Encoded` MP4 bytes, or pass `gs://...` to write to Cloud Storage.

```typescript
const op = await google.post.v1.projects.locations.publishers.google.models.predictLongRunning(
  "your-project-id",
  "us-central1",
  "veo-3.1-lite-generate-001",
  {
    instances: [{ prompt: "A red paper boat drifting across a still pond." }],
    parameters: {
      aspectRatio: "16:9",
      durationSeconds: 4,
      resolution: "720p",
      generateAudio: false,
      sampleCount: 1,
    },
  }
);
```

Source: [`packages/provider/google/src/google.ts`](src/google.ts)

</details>

<details>
<summary><code>POST</code> <b><code>google.v1.projects.locations.global.publishers.google.models.generateContent</code></b></summary>

<code>POST https://aiplatform.googleapis.com/v1/projects/{project}/locations/global/publishers/google/models/{model}:generateContent</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/reference/rest/v1/projects.locations.publishers.models/generateContent)

Project-scoped global Vertex AI route, required by global-only models such as `gemini-nano-banana-2.1` and `gemini-nano-banana-3` (express mode routes to `europe-west1` and returns 404). Nano Banana 2.1 supports 1K/2K/4K image outputs and Nano Banana 3 adds 8K, across 14 aspect ratios and up to 14 input images. Both bill $1.50/1M input tokens ($0.15 cached), $7.50/1M text/reasoning output tokens, and $30/1M image output tokens (`usageMetadata`). Nano Banana 3 alone also takes `imageConfig.background` (`AUTO`, `TRANSPARENT`, `OPAQUE`), `imageConfig.task` (`UPSCALE`, `SVG_LAYERING`) and binary-mask editing via `parts[].imageMetadata.referenceType` (`BASE_IMAGE`, `MASK`); the route refuses those fields for other models and refuses the combinations Google documents as HTTP 400 before fetch. `SVG_LAYERING` returns an `image/svg+xml` part and then a PNG preview; each layer or upscaled image bills as a separate image.

```typescript
const res = await google.v1.projects.locations.global.publishers.google.models.generateContent(
  "your-project-id",
  "gemini-nano-banana-2.1",
  {
    contents: [{ role: "user", parts: [{ text: "A red origami crane" }] }],
    generationConfig: {
      responseModalities: ["IMAGE"],
      imageConfig: { aspectRatio: "1:1", imageSize: "1K" },
    },
  }
);
```

Source: [`packages/provider/google/src/google.ts`](src/google.ts)

</details>

### publishers

<details>
<summary><code>POST</code> <b><code>google.v1.publishers.google.models.countTokens</code></b></summary>

<code>POST https://aiplatform.googleapis.com/v1/publishers/google/models/{model}:countTokens</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.cloud.google.com/gemini-enterprise-agent-platform/reference/express-mode/rest/v1/publishers.models/countTokens)

```typescript
const res = await google.v1.publishers.google.models.countTokens(
  "gemini-2.5-flash",
  {
    contents: [{ role: "user", parts: [{ text: "How does AI work?" }] }],
  }
);
```

Source: [`packages/provider/google/src/google.ts`](src/google.ts)

</details>

<details>
<summary><code>POST</code> <b><code>google.v1.publishers.google.models.generateContent</code></b></summary>

<code>POST https://aiplatform.googleapis.com/v1/publishers/google/models/{model}:generateContent</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/reference/express-mode/rest/v1/publishers.models/generateContent)

```typescript
const res = await google.v1.publishers.google.models.generateContent(
  "gemini-2.5-flash",
  {
    contents: [{ role: "user", parts: [{ text: "How does AI work?" }] }],
  }
);
```

Source: [`packages/provider/google/src/google.ts`](src/google.ts)

</details>

### v1internal

<details>
<summary><code>POST</code> <b><code>google.v1internal.retrieveUserQuota</code></b></summary>

<code>POST https://cloudcode-pa.googleapis.com/v1internal:retrieveUserQuota</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://cloud.google.com/gemini/docs/quotas)

```typescript
const res = await google.v1internal.retrieveUserQuota({ /* ... */ });
```

Source: [`packages/provider/google/src/google.ts`](src/google.ts)

</details>

<details>
<summary><code>POST</code> <b><code>google.v1internal.retrieveUserQuotaSummary</code></b></summary>

<code>POST https://cloudcode-pa.googleapis.com/v1internal:retrieveUserQuotaSummary</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://cloud.google.com/gemini/docs/quotas)

```typescript
const res = await google.v1internal.retrieveUserQuotaSummary({ /* ... */ });
```

Source: [`packages/provider/google/src/google.ts`](src/google.ts)

</details>

Part of the [apicity](https://github.com/justintanner/apicity) monorepo.

## License

MIT — see [LICENSE](LICENSE).
