# @apicity/openai

[![npm](https://img.shields.io/npm/v/@apicity/openai?color=cb0000)](https://www.npmjs.com/package/@apicity/openai)
[![dependencies](https://img.shields.io/badge/dependencies-2-blue)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue?logo=typescript&logoColor=white)](tsconfig.json)

OpenAI / GPT provider for chat completions.

Realtime voice over WebRTC: `openai.post.v1.realtime.calls({ sdp, session })` sends the browser's SDP offer and resolves to the SDP answer plus the `callId` (from the `Location` header). The `@apicity/openai/realtime` subpath exports `connectOpenAiRealtime`, which opens a server-side WebSocket to that call (`callId`) or to a new session (`model`): `send()` client events such as `session.update`, and receive server events through `onEvent`. `openai.post.v1.realtime.calls.hangup(callId)` ends the call. GPT-Live (`gpt-live-1.2`, `gpt-live-1.1`, and `gpt-live-1` until 2027-06-01): `openai.post.v1.live.sessions({ session, transport })` creates a Live session from a WebRTC SDP offer, or places an outbound SIP call, and resolves to `session.id` plus the SDP answer. A WebRTC create bills 15 seconds of voice at initialization, credited once the session runs. `gpt-live-1.2` also takes the caller's camera: add an H.264 video section to the offer (0.02 USD per minute of video on top of the 0.05 USD active rate). `session.speech_eagerness` (`low`, `medium`, `high`) sets how readily it replies in a pause, and `delegation.responses.include_input_audio` sends the caller's last turn as audio to the Responses backend. Over the primary WebSocket, `openai.ws.v1.live.sessions({ onEvent })` (or `connectOpenAiLive` from `@apicity/openai/realtime`) opens `wss://api.openai.com/v1/live/sessions`: `send()` `session.start` (model, `audio.format`, voice, delegation), wait for `session.started`, stream base64 audio with `session.input_audio.append`, and end with `session.close`, whose `session.closed` event carries `usage.seconds`.

Runtime dependencies:

- `ws@^8.23.0` — WebSocket client for the Realtime server control channel in `@apicity/openai/realtime`
- `zod@^4.6.6` — request schemas attached to every POST endpoint as `.schema`

## Installation

```bash
npm install @apicity/openai
# or
pnpm add @apicity/openai
```

## Quick Start

```typescript
import { createOpenAi } from "@apicity/openai";

const openai = createOpenAi({ apiKey: process.env.OPENAI_API_KEY! });
```

## API Reference

66 endpoints across 20 groups. Each method mirrors an upstream URL path.

### audio

<details>
<summary><code>POST</code> <b><code>openai.v1.audio.speech</code></b></summary>

<code>POST https://api.openai.com/v1/audio/speech</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.post.v1.audio.speech({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>openai.v1.audio.transcriptions</code></b></summary>

<code>POST https://api.openai.com/v1/audio/transcriptions</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.post.v1.audio.transcriptions({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>openai.v1.audio.translations</code></b></summary>

<code>POST https://api.openai.com/v1/audio/translations</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.post.v1.audio.translations({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

### batches

<details>
<summary><code>GET</code> <b><code>openai.v1.batches</code></b></summary>

<code>GET https://api.openai.com/v1/batches/{idOrOpts}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.get.v1.batches({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>openai.v1.batches</code></b></summary>

<code>POST https://api.openai.com/v1/batches</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.post.v1.batches({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>openai.v1.batches.cancel</code></b></summary>

<code>POST https://api.openai.com/v1/batches/{id}/cancel</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.post.v1.batches.cancel("id");
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

### chat

<details>
<summary><code>DELETE</code> <b><code>openai.v1.chat.completions</code></b></summary>

<code>DELETE https://api.openai.com/v1/chat/completions/{id}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.delete.v1.chat.completions("id");
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>openai.v1.chat.completions</code></b></summary>

<code>GET https://api.openai.com/v1/chat/completions/{idOrOpts}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.get.v1.chat.completions({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>openai.v1.chat.completions.messages</code></b></summary>

<code>GET https://api.openai.com/v1/chat/completions/{id}/messages</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.get.v1.chat.completions.messages({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>openai.v1.chat.completions</code></b></summary>

<code>POST https://api.openai.com/v1/chat/completions/{id}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.post.v1.chat.completions({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

### codex

<details>
<summary><code>GET</code> <b><code>openai.codex.usage</code></b></summary>

<code>GET https://chatgpt.com/backend-api/wham/usage</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://developers.openai.com/codex/pricing)

```typescript
const res = await openai.get.codex.usage();
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

### completions

<details>
<summary><code>POST</code> <b><code>openai.v1.completions</code></b></summary>

<code>POST https://api.openai.com/v1/completions</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference/completions/create)

```typescript
const res = await openai.post.v1.completions({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

### containers

<details>
<summary><code>POST</code> <b><code>openai.v1.containers</code></b></summary>

<code>POST https://api.openai.com/v1/containers</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference/containers/createContainers)

```typescript
const res = await openai.post.v1.containers({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

### conversations

<details>
<summary><code>GET</code> <b><code>openai.v1.conversations.retrieve</code></b></summary>

<code>GET https://api.openai.com/v1/conversations/{conversationId}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference/conversations/retrieve)

```typescript
const res = await openai.get.v1.conversations.retrieve("conversation_id");
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>openai.v1.conversations</code></b></summary>

<code>POST https://api.openai.com/v1/conversations</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.post.v1.conversations({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

### embeddings

<details>
<summary><code>POST</code> <b><code>openai.v1.embeddings</code></b></summary>

<code>POST https://api.openai.com/v1/embeddings</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.post.v1.embeddings({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

### evals

<details>
<summary><code>POST</code> <b><code>openai.v1.evals</code></b></summary>

<code>POST https://api.openai.com/v1/evals</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference/evals/create)

```typescript
const res = await openai.post.v1.evals({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

### files

<details>
<summary><code>DELETE</code> <b><code>openai.v1.files</code></b></summary>

<code>DELETE https://api.openai.com/v1/files/{id}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.delete.v1.files("id");
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>openai.v1.files</code></b></summary>

<code>GET https://api.openai.com/v1/files/{idOrOpts}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.get.v1.files({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>openai.v1.files.content</code></b></summary>

<code>GET https://api.openai.com/v1/files/{id}/content</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.get.v1.files.content("id");
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>openai.v1.files</code></b></summary>

<code>POST https://api.openai.com/v1/files</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.post.v1.files({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

### fineTuning

<details>
<summary><code>DELETE</code> <b><code>openai.v1.fineTuning.checkpoints.permissions</code></b></summary>

<code>DELETE https://api.openai.com/v1/fine_tuning/checkpoints/{checkpoint}/permissions/{permissionId}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.delete.v1.fineTuning.checkpoints.permissions("checkpoint", "permission_id");
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>openai.v1.fineTuning.checkpoints.permissions</code></b></summary>

<code>GET https://api.openai.com/v1/fine_tuning/checkpoints/{checkpoint}/permissions</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.get.v1.fineTuning.checkpoints.permissions({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>openai.v1.fineTuning.jobs</code></b></summary>

<code>GET https://api.openai.com/v1/fine_tuning/jobs/{idOrOpts}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.get.v1.fineTuning.jobs({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>openai.v1.fineTuning.jobs.checkpoints</code></b></summary>

<code>GET https://api.openai.com/v1/fine_tuning/jobs/{id}/checkpoints</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.get.v1.fineTuning.jobs.checkpoints({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>openai.v1.fineTuning.jobs.events</code></b></summary>

<code>GET https://api.openai.com/v1/fine_tuning/jobs/{id}/events</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.get.v1.fineTuning.jobs.events({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>openai.v1.fineTuning.checkpoints.permissions</code></b></summary>

<code>POST https://api.openai.com/v1/fine_tuning/checkpoints/{checkpoint}/permissions</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.post.v1.fineTuning.checkpoints.permissions({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>openai.v1.fineTuning.jobs</code></b></summary>

<code>POST https://api.openai.com/v1/fine_tuning/jobs</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.post.v1.fineTuning.jobs({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>openai.v1.fineTuning.jobs.cancel</code></b></summary>

<code>POST https://api.openai.com/v1/fine_tuning/jobs/{id}/cancel</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.post.v1.fineTuning.jobs.cancel("id");
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>openai.v1.fineTuning.jobs.pause</code></b></summary>

<code>POST https://api.openai.com/v1/fine_tuning/jobs/{id}/pause</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.post.v1.fineTuning.jobs.pause("id");
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>openai.v1.fineTuning.jobs.resume</code></b></summary>

<code>POST https://api.openai.com/v1/fine_tuning/jobs/{id}/resume</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.post.v1.fineTuning.jobs.resume("id");
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

### images

<details>
<summary><code>POST</code> <b><code>openai.v1.images.edits</code></b></summary>

<code>POST https://api.openai.com/v1/images/edits</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

Serves `gpt-image-2.6-sunburst`, `gpt-image-2.6-flare`, `gpt-image-2.5-sunburst`, `gpt-image-2.5-flare` and `gpt-image-2`. Accepts `complexity` (`low`, `medium` or `high`), a visual `markup` overlay alongside `image`, `WIDTHxHEIGHT` custom sizes and `"gif"` output (edits do not support `svg`). `@apicity/cost` prices 2.6 raster outputs at $30/1M image output tokens as a floor.

```typescript
const res = await openai.post.v1.images.edits({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>openai.v1.images.generations</code></b></summary>

<code>POST https://api.openai.com/v1/images/generations</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

Serves `gpt-image-2.6-sunburst`, `gpt-image-2.6-flare`, `gpt-image-2.5-sunburst`, `gpt-image-2.5-flare`, `gpt-image-2` and `gpt-image-1.5`. The 2.6 models accept `complexity` (`low`, `medium` or `high`, default `high`, no extra fee) and `output_format` `gif` or `svg` (`svg` requires `n: 1`). `@apicity/cost` prices 2.6 raster images from the guide's calculator at $30/1M image output tokens (applying the `4.2` low and `3.3` medium multipliers) with a floor warning for unbilled input tokens; `auto`, `gif` and `svg` fail closed.

```typescript
const res = await openai.post.v1.images.generations({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>openai.v1.images.variations</code></b></summary>

<code>POST https://api.openai.com/v1/images/variations</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.post.v1.images.variations({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

### live

<details>
<summary><code>POST</code> <b><code>openai.v1.live.sessions</code></b></summary>

<code>POST https://api.openai.com/v1/live/sessions</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://developers.openai.com/api/reference/resources/live/methods/create)

```typescript
const res = await openai.post.v1.live.sessions({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>WS</code> <b><code>openai.v1.live.sessions</code></b></summary>

<code>WS wss://api.openai.com/v1/live/sessions</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://developers.openai.com/api/reference/resources/live)

```typescript
const res = await openai.ws.v1.live.sessions({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

### models

<details>
<summary><code>DELETE</code> <b><code>openai.v1.models</code></b></summary>

<code>DELETE https://api.openai.com/v1/models/{id}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.delete.v1.models("id");
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>openai.v1.models</code></b></summary>

<code>GET https://api.openai.com/v1/models/{id}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.get.v1.models({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

### moderations

<details>
<summary><code>POST</code> <b><code>openai.v1.moderations</code></b></summary>

<code>POST https://api.openai.com/v1/moderations</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.post.v1.moderations({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

### organization

<details>
<summary><code>GET</code> <b><code>openai.v1.organization.costs</code></b></summary>

<code>GET https://api.openai.com/v1/organization/costs</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference/usage)

```typescript
const res = await openai.get.v1.organization.costs({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>openai.v1.organization.projects</code></b></summary>

<code>GET https://api.openai.com/v1/organization/projects/{idOrOpts}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference/projects)

```typescript
const res = await openai.get.v1.organization.projects({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>openai.v1.organization.projects.rateLimits</code></b></summary>

<code>GET https://api.openai.com/v1/organization/projects/{projectId}/rate_limits</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference/project-rate-limits)

```typescript
const res = await openai.get.v1.organization.projects.rateLimits({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>openai.v1.organization.usage.audioSpeeches</code></b></summary>

<code>GET https://api.openai.com/v1/organization/usage/audio_speeches</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference/usage)

```typescript
const res = await openai.get.v1.organization.usage.audioSpeeches({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>openai.v1.organization.usage.audioTranscriptions</code></b></summary>

<code>GET https://api.openai.com/v1/organization/usage/audio_transcriptions</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference/usage)

```typescript
const res = await openai.get.v1.organization.usage.audioTranscriptions({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>openai.v1.organization.usage.codeInterpreterSessions</code></b></summary>

<code>GET https://api.openai.com/v1/organization/usage/code_interpreter_sessions</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference/usage)

```typescript
const res = await openai.get.v1.organization.usage.codeInterpreterSessions({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>openai.v1.organization.usage.completions</code></b></summary>

<code>GET https://api.openai.com/v1/organization/usage/completions</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference/usage)

```typescript
const res = await openai.get.v1.organization.usage.completions({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>openai.v1.organization.usage.embeddings</code></b></summary>

<code>GET https://api.openai.com/v1/organization/usage/embeddings</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference/usage)

```typescript
const res = await openai.get.v1.organization.usage.embeddings({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>openai.v1.organization.usage.images</code></b></summary>

<code>GET https://api.openai.com/v1/organization/usage/images</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference/usage)

```typescript
const res = await openai.get.v1.organization.usage.images({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>openai.v1.organization.usage.moderations</code></b></summary>

<code>GET https://api.openai.com/v1/organization/usage/moderations</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference/usage)

```typescript
const res = await openai.get.v1.organization.usage.moderations({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>openai.v1.organization.usage.vectorStores</code></b></summary>

<code>GET https://api.openai.com/v1/organization/usage/vector_stores</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference/usage)

```typescript
const res = await openai.get.v1.organization.usage.vectorStores({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

### realtime

<details>
<summary><code>POST</code> <b><code>openai.v1.realtime.calls</code></b></summary>

<code>POST https://api.openai.com/v1/realtime/calls</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://developers.openai.com/api/docs/guides/voice-webrtc)

```typescript
const res = await openai.post.v1.realtime.calls({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>openai.v1.realtime.calls.hangup</code></b></summary>

<code>POST https://api.openai.com/v1/realtime/calls/{call_id}/hangup</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://developers.openai.com/api/reference/resources/realtime/subresources/calls/methods/hangup)

```typescript
const res = await openai.post.v1.realtime.calls.hangup("call_id");
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>openai.v1.realtime.clientSecrets</code></b></summary>

<code>POST https://api.openai.com/v1/realtime/client_secrets</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference/realtime-sessions/create-client-secret)

```typescript
const res = await openai.post.v1.realtime.clientSecrets({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

### responses

<details>
<summary><code>DELETE</code> <b><code>openai.v1.responses</code></b></summary>

<code>DELETE https://api.openai.com/v1/responses/{id}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.delete.v1.responses("id");
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>openai.v1.responses</code></b></summary>

<code>GET https://api.openai.com/v1/responses/{id}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.get.v1.responses({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>openai.v1.responses.inputItems</code></b></summary>

<code>GET https://api.openai.com/v1/responses/{id}/input_items</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.get.v1.responses.inputItems({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>openai.v1.responses</code></b></summary>

<code>POST https://api.openai.com/v1/responses</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.post.v1.responses({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>openai.v1.responses.cancel</code></b></summary>

<code>POST https://api.openai.com/v1/responses/{id}/cancel</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.post.v1.responses.cancel("id");
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>openai.v1.responses.compact</code></b></summary>

<code>POST https://api.openai.com/v1/responses/compact</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.post.v1.responses.compact({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>openai.v1.responses.inputTokens</code></b></summary>

<code>POST https://api.openai.com/v1/responses/input_tokens</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference)

```typescript
const res = await openai.post.v1.responses.inputTokens({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

### uploads

<details>
<summary><code>POST</code> <b><code>openai.v1.uploads</code></b></summary>

<code>POST https://api.openai.com/v1/uploads</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference/uploads/create)

```typescript
const res = await openai.post.v1.uploads({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

### vectorStores

<details>
<summary><code>GET</code> <b><code>openai.v1.vectorStores</code></b></summary>

<code>GET https://api.openai.com/v1/vector_stores/{idOrOpts}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference/vector-stores/list)

```typescript
const res = await openai.get.v1.vectorStores({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>openai.v1.vectorStores.files</code></b></summary>

<code>GET https://api.openai.com/v1/vector_stores/{vectorStoreId}/files</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference/vector-stores-files/listFiles)

```typescript
const res = await openai.get.v1.vectorStores.files({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>openai.v1.vectorStores</code></b></summary>

<code>POST https://api.openai.com/v1/vector_stores</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference/vector-stores/create)

```typescript
const res = await openai.post.v1.vectorStores({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>openai.v1.vectorStores.files</code></b></summary>

<code>POST https://api.openai.com/v1/vector_stores/{vectorStoreId}/files</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference/vector-stores-files/createFile)

```typescript
const res = await openai.post.v1.vectorStores.files({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>openai.v1.vectorStores.search</code></b></summary>

<code>POST https://api.openai.com/v1/vector_stores/{vectorStoreId}/search</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://platform.openai.com/docs/api-reference/vector-stores/search)

```typescript
const res = await openai.post.v1.vectorStores.search({ /* ... */ });
```

Source: [`packages/provider/openai/src/openai.ts`](src/openai.ts)

</details>

## Middleware

```typescript
import { createOpenAi, withRetry } from "@apicity/openai";

const openai = createOpenAi({ apiKey: process.env.OPENAI_API_KEY! });
const models = withRetry(openai.get.v1.models, { retries: 3 });
```

Part of the [apicity](https://github.com/justintanner/apicity) monorepo.

## License

MIT — see [LICENSE](LICENSE).
