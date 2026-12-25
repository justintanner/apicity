# @apicity/flow2api

[![npm](https://img.shields.io/npm/v/@apicity/flow2api?color=cb0000)](https://www.npmjs.com/package/@apicity/flow2api)
[![dependencies](https://img.shields.io/badge/dependencies-1-blue)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue?logo=typescript&logoColor=white)](tsconfig.json)
[![docs](https://img.shields.io/badge/docs-github.com-blue)](https://github.com/justintanner/flow2api/blob/main/README.md)

Flow2API provider: Gemini-style image and video generation and the model catalog of a self-hosted Flow2API server, which serves Google Flow models.

Flow2API is a self-hosted FastAPI server that pools Google Flow accounts and serves Flow image and video models through Gemini- and OpenAI-style routes. It has no shared host: `baseURL` names your server (default `http://localhost:8000`, upstream's default), and the apicity CLI reads it from `FLOW2API_BASE_URL`. `v1.models()` reads the server's model catalog for free, `v1.models.aliases()` the base model names the resolver accepts with `generationConfig` (each with what it takes: aspect ratios, sizes, durations), and `v1beta.models()` the catalog in Gemini shape (`models/<id>` names); `v1beta.models.retrieve(model)` reads one entry by bare id, and an unknown id rejects with a 404 (`Model not found: <id>`). `v1beta.models.generateContent(model, req)` generates an image (`nano-banana-3`: inline base64 in `candidates[0].content.parts`) or a video (`omni-1.2-flash`, `generationConfig.videoConfig.durationSeconds` 3 to 15, default 8: a `fileData.fileUri` link); one inline `video/*` part on an Omni model makes it a video edit that keeps the clip's length. `v1beta.models.streamGenerateContent(model, req)` takes the same request and resolves to an async iterable of Gemini-shaped chunks: progress text parts first (in Chinese whatever `Accept-Language` says), then the media part with `finishReason`; a generation error arrives as one event and rejects the iteration with `Flow2ApiError`. `v1.chat.completions(req)` is the OpenAI-compatible face of the same generation: `messages` (the last one carries the prompt and any `image_url` parts) or Gemini `contents`, plus `generationConfig`; it resolves to one `chat.completion` whose `choices[0].message.content` is the media as markdown (`![Generated Image](<url>)`, or an html `<video>` block), or with `stream: true` to an async iterable of chunks (progress as `reasoning_content`, then the media as `content`); its errors are FastAPI's `{ detail }` or `{ error: { message, status_code } }`. Video draws Google Flow credits from the server's account (Omni Flash 1.2: 3 a second at 720p) and every generation a captcha solve, so never resubmit one automatically. Every call sends the server's API key as `Authorization: Bearer`, and `Accept-Language: en` so error text comes back in English. Errors reject with `Flow2ApiError`, which keeps the HTTP status and the body: FastAPI's `{ detail }` (a string, or a 422 list of issues) or the Gemini-style `{ error: { code, message, status } }`. When Google Flow answers `UNKNOWN_MODEL_KEY`, which does not say what it refused, the error also has a `hint` naming the model, `thinkingLevel` and `imageSize` of the request; the CLI prints it. On 2026-12-25 Flow refused `nano-banana-3` with `thinkingLevel` `HIGH` at `4K` and `16:9` that way (tried once), though the same request without `thinkingConfig` rendered. `generateContent` answers only when the generation is done, so the default timeout, which also bounds a whole stream, is 25 minutes. Node's built-in `fetch` stops waiting for response headers after 300 s whatever the timeout, so a call that may run longer (an Omni edit has taken 312 s) belongs on `streamGenerateContent`, whose headers arrive at once.

Runtime dependencies:

- `zod@^4.6.6` — reserved for request schemas; the model catalog read takes no parameters

## Installation

```bash
npm install @apicity/flow2api
# or
pnpm add @apicity/flow2api
```

## Quick Start

```typescript
import { createFlow2Api } from "@apicity/flow2api";

const flow2api = createFlow2Api({
  apiKey: process.env.FLOW2API_API_KEY!,
  baseURL: process.env.FLOW2API_BASE_URL ?? "http://localhost:8000",
});
```

## API Reference

7 endpoints across 3 groups. Each method mirrors an upstream URL path.

### chat

<details>
<summary><code>POST</code> <b><code>flow2api.v1.chat.completions</code></b></summary>

<code>POST http://localhost:8000/v1/chat/completions</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://github.com/justintanner/flow2api/blob/main/README.md)

```typescript
const res = await flow2api.v1.chat.completions({
  model: "nano-banana-3",
  messages: [{ role: "user", content: "A paper lantern over a lake at dusk" }],
  generationConfig: { imageConfig: { aspectRatio: "16:9" } },
});
console.log(res.choices[0].message.content);
```

Source: [`packages/provider/flow2api/src/flow2api.ts`](src/flow2api.ts)

</details>

### models

<details>
<summary><code>GET</code> <b><code>flow2api.v1.models</code></b></summary>

<code>GET http://localhost:8000/v1/models</code>

Cost tier: <code>cheap</code>

[Upstream docs ↗](https://github.com/justintanner/flow2api/blob/main/src/api/routes.py)

```typescript
const res = await flow2api.v1.models();
```

Source: [`packages/provider/flow2api/src/flow2api.ts`](src/flow2api.ts)

</details>

<details>
<summary><code>GET</code> <b><code>flow2api.v1.models.aliases</code></b></summary>

<code>GET http://localhost:8000/v1/models/aliases</code>

Cost tier: <code>cheap</code>

[Upstream docs ↗](https://github.com/justintanner/flow2api/blob/main/src/api/routes.py)

```typescript
const res = await flow2api.v1.models.aliases();
```

Source: [`packages/provider/flow2api/src/flow2api.ts`](src/flow2api.ts)

</details>

### v1beta

<details>
<summary><code>GET</code> <b><code>flow2api.v1beta.models</code></b></summary>

<code>GET http://localhost:8000/v1beta/models</code>

Cost tier: <code>cheap</code>

[Upstream docs ↗](https://github.com/justintanner/flow2api/blob/main/src/api/routes.py)

```typescript
const res = await flow2api.v1beta.models();
```

Source: [`packages/provider/flow2api/src/flow2api.ts`](src/flow2api.ts)

</details>

<details>
<summary><code>POST</code> <b><code>flow2api.v1beta.models.generateContent</code></b></summary>

<code>POST http://localhost:8000/v1beta/models/{model}:generateContent</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://github.com/justintanner/flow2api/blob/main/README.md)

```typescript
const res = await flow2api.v1beta.models.generateContent("nano-banana-3", {
  contents: [
    { role: "user", parts: [{ text: "A paper lantern over a lake at dusk" }] },
  ],
  generationConfig: { imageConfig: { aspectRatio: "16:9" } },
});
```

Source: [`packages/provider/flow2api/src/flow2api.ts`](src/flow2api.ts)

</details>

<details>
<summary><code>GET</code> <b><code>flow2api.v1beta.models.retrieve</code></b></summary>

<code>GET http://localhost:8000/v1beta/models/{model}</code>

Cost tier: <code>cheap</code>

[Upstream docs ↗](https://github.com/justintanner/flow2api/blob/main/src/api/routes.py)

```typescript
const res = await flow2api.v1beta.models.retrieve("model");
```

Source: [`packages/provider/flow2api/src/flow2api.ts`](src/flow2api.ts)

</details>

<details>
<summary><code>POST</code> <b><code>flow2api.v1beta.models.streamGenerateContent</code></b></summary>

<code>POST http://localhost:8000/v1beta/models/{model}:streamGenerateContent</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://github.com/justintanner/flow2api/blob/main/README.md)

```typescript
const stream = await flow2api.v1beta.models.streamGenerateContent("nano-banana-3", {
  contents: [
    { role: "user", parts: [{ text: "A paper lantern over a lake at dusk" }] },
  ],
});
for await (const chunk of stream) {
  console.log(chunk.candidates[0].content?.parts);
}
```

Source: [`packages/provider/flow2api/src/flow2api.ts`](src/flow2api.ts)

</details>

Part of the [apicity](https://github.com/justintanner/apicity) monorepo.

## License

MIT — see [LICENSE](LICENSE).
