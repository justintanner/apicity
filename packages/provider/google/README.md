# @apicity/google

[![npm](https://img.shields.io/npm/v/@apicity/google?color=cb0000)](https://www.npmjs.com/package/@apicity/google)
[![dependencies](https://img.shields.io/badge/dependencies-1-blue)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue?logo=typescript&logoColor=white)](tsconfig.json)
[![docs](https://img.shields.io/badge/docs-docs.cloud.google.com-blue)](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/reference/express-mode/rest/v1/publishers.models/generateContent)

Google Gemini provider for express-mode generateContent.

Runtime dependencies:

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

## API Reference

9 endpoints across 3 groups. Each method mirrors an upstream URL path.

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

Project-scoped global Vertex AI Interactions API route (requires OAuth2 Bearer auth via `oauthToken`, not `x-goog-api-key`). Serves global-only video models `gemini-omni-1.2-flash` (3-15 s, $12/1M video-out tokens) and `gemini-omni-1.1-flash-preview` (3-10 s, $17.50/1M video-out tokens) at `360p`, `720p`, `1080p`, or `4k` across `16:9`/`9:16` with inline or GCS URI delivery, alongside $1.50/1M input and $9.00/1M text/reasoning output tokens.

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
<summary><code>POST</code> <b><code>google.v1.projects.locations.publishers.google.models.predictLongRunning</code></b></summary>

<code>POST https://{region}-aiplatform.googleapis.com/v1/projects/{project}/locations/{location}/publishers/google/models/{model}:predictLongRunning</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/video/generate-videos-from-text)

Starts an asynchronous Vertex AI Veo video generation job (returns an operation `name` to poll with `fetchPredictOperation`). Routes regional locations (such as `us-central1`) to `{location}-aiplatform.googleapis.com` and `global` to `aiplatform.googleapis.com` unless `baseURL` is overridden. Accepts `x-goog-api-key` on regional hosts or OAuth2 Bearer auth via `oauthToken` on regional and global hosts. Omit `parameters.storageUri` to return inline `bytesBase64Encoded` MP4 bytes, or pass `gs://...` to write to Cloud Storage.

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
