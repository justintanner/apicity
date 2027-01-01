# @apicity/xai

[![npm](https://img.shields.io/npm/v/@apicity/xai?color=cb0000)](https://www.npmjs.com/package/@apicity/xai)
[![dependencies](https://img.shields.io/badge/dependencies-2-blue)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue?logo=typescript&logoColor=white)](tsconfig.json)

X.AI / Grok provider for chat and search.

Runtime dependencies:

- `ws@^8.23.4` — authenticated server WebSocket transport exported from `@apicity/xai/realtime`
- `zod@^4.6.6` — request schemas attached to every POST endpoint as `.schema`

## Installation

```bash
npm install @apicity/xai
# or
pnpm add @apicity/xai
```

## Quick Start

```typescript
import { createXai } from "@apicity/xai";

const xai = createXai({ apiKey: process.env.XAI_API_KEY! });
```

## Real-world example: structured vision analysis with Grok-4

Hand Grok-4 a portrait, a system prompt that nails down the output schema,
and `text.format.type: "json_object"` — get back a reproduction-ready
JSON description with deterministic shot/pose vocabulary. The flow below
is taken verbatim from
[`tests/integration/xai-vision-json.test.ts`](../../../tests/integration/xai-vision-json.test.ts)
and replays against
[`tests/recordings/xai_3613880225/vision-analysis-json_243984103/recording.har`](../../../tests/recordings/xai_3613880225/vision-analysis-json_243984103/recording.har),
so the response shapes match what xAI actually returns.

```typescript
import { readFile } from "node:fs/promises";
import { createXai } from "@apicity/xai";

const xai = createXai({ apiKey: process.env.XAI_API_KEY! });

// 1. Load the image and inline it as a data URL. xAI also accepts
//    https:// URLs, but inlining keeps the call self-contained and
//    works against private hosts.
const image = await readFile("./portrait.jpg");
const base64 = image.toString("base64");

// 2. The system prompt enumerates the legal vocabulary for `shot` and
//    constrains `pose` to body geometry only. Combined with
//    `text.format.type: "json_object"` this gives Grok no room to drift
//    off-schema — temperature 0 keeps the result reproducible.
const SYSTEM_PROMPT = [
  "You are an expert image-to-prompt analyst.",
  "Return only a JSON object with keys prompt, shot, and pose.",
  "prompt: a single-paragraph reproduction-ready image prompt, 1900 characters or fewer, with no line breaks.",
  'shot: exactly "<size>, <angle>" where size is one of extreme close-up, close-up, medium close-up, medium shot, medium long shot, long shot, or extreme long shot, and angle is one of eye-level, low-angle, high-angle, overhead, or dutch.',
  "pose: only body geometry for human figures, with no clothing, hair, background, or lighting details.",
].join(" ");

// 3. Multimodal Responses request: system turn + a user turn whose
//    content is an array of `input_image` + `input_text` parts.
const result = await xai.post.v1.responses({
  model: "grok-4",
  input: [
    { role: "system", content: SYSTEM_PROMPT },
    {
      role: "user",
      content: [
        {
          type: "input_image",
          image_url: `data:image/jpeg;base64,${base64}`,
          detail: "high",
        },
        {
          type: "input_text",
          text: 'Analyze this image and produce a reproduction-ready JSON description with keys "prompt", "shot", and "pose".',
        },
      ],
    },
  ],
  text: { format: { type: "json_object" } },
  store: false,
  temperature: 0,
  max_output_tokens: 300,
});

// 4. The Responses API wraps output in a typed item array. Find the
//    assistant message, then the first `output_text` part inside it.
//    Discriminated unions narrow `item.type === "message"` so
//    `item.content` is statically typed.
const message = result.output.find((item) => item.type === "message");
const outputText =
  message?.type === "message"
    ? message.content.find((part) => part.type === "output_text")?.text
    : undefined;

if (!outputText) throw new Error("Grok did not return output_text");

const analysis = JSON.parse(outputText) as {
  prompt: string;
  shot: string;
  pose: string;
};

console.log(analysis.shot);
// → "medium close-up, eye-level"

console.log(analysis.pose);
// → "upright torso facing forward, head straight and centered, shoulders squared, arms relaxed downward (implied)"

// 5. Reasoning-token accounting. Grok-4 spent 623 of its 728 output
//    tokens reasoning before emitting the 105-token JSON answer —
//    surfaced in `usage.output_tokens_details.reasoning_tokens`.
console.log(result.usage);
// → {
//     input_tokens: 2684,
//     input_tokens_details: { cached_tokens: 679 },
//     output_tokens: 728,
//     output_tokens_details: { reasoning_tokens: 623 },
//     total_tokens: 3412,
//   }
```

**Notes**

- `store: false` keeps the response off xAI's history surface. Flip to
  `true` to chain follow-ups via `previous_response_id` — useful for
  multi-turn refinement ("now describe the wardrobe") without re-uploading
  the image each time.
- The Responses output array also carries reasoning items and tool calls
  when present. Always discriminate on `item.type` before reading content;
  TypeScript's narrowing keeps you honest.
- For raw chat-style usage without the Responses wrapping, use
  `xai.post.v1.chat.completions` instead — same auth, same model catalog,
  just OpenAI-compatible request/response shapes.
- Errors surface as `XaiError` with `status` and the parsed body attached,
  so `try { ... } catch (e) { if (e instanceof XaiError) ... }` gives you
  the upstream error directly.

## Imagine Files API integration

xAI Imagine image and video endpoints can reference private Files API
assets directly and can persist generated assets back to Files storage.

- Inputs: anywhere Imagine accepts a public URL or base64 image/video,
  pass a stored `file_id` instead. Apicity accepts the raw REST shape
  (`image: { file_id }`, `images: [{ file_id }]`,
  `last_frame: { file_id }`, `video: { file_id }`,
  `reference_images: [{ file_id }]`) plus convenience aliases
  (`image_file_id`, `image_file_ids`, `last_frame_file_id`,
  `video_file_id`, and `reference_image_file_ids`) that are normalized
  before the HTTP request.
- Outputs: pass `storage_options` with a required `filename` to persist
  the generated image or video. Omit `public_url` or set it to `false`
  for a private file; set `public_url: true` or
  `public_url: { expires_after: 86400 }` to create a shareable URL.
- Responses still include the default ephemeral `imgen.x.ai` or
  `vidgen.x.ai` generation URL. When storage is requested, the
  persistent Files metadata is returned as `file_output` on the
  generated image or completed video.

### Reference-to-video, pinned frames and preset voices

`xai.post.v1.videos.generations` supports reference-to-video requests with
up to 14 reference images on the `grok-imagine-video-1.5` family (7 on
`grok-imagine-video`), one to three preset voices, or both. Image
references may use public HTTPS URLs, data URIs, or Files API IDs in any
mixture. Preset voices use open, case-insensitive xAI voice identifiers;
Apicity preserves each `voice_id` exactly and leaves voice recognition to
xAI. Preset voices and pinned frames require the `grok-imagine-video-1.5`
family, including its `-preview` and dated aliases. Model-less requests
with references, a last frame or keyframes default to the canonical
`grok-imagine-video-1.5` model.

```typescript
const video = await xai.post.v1.videos.generations({
  prompt: "The person from <IMAGE_0> speaks the line with the voice from <AUDIO_0>",
  model: "grok-imagine-video-1.5",
  reference_images: [{ url: "https://example.com/character.png" }],
  reference_audios: [{ voice_id: "eve" }],
  duration: 15,
});
```

On the 1.5 family a request can also pin frames. `image` (or
`image_file_id`) is the first frame, alone or beside references;
`last_frame` (or `last_frame_file_id`) is the last frame; and `keyframes`
pins up to four images inside the clip. Each keyframe's `timestamp_s` must
be greater than 0 and less than `duration` (8 seconds when omitted). xAI
snaps keyframes to a 1/3-second grid, so two keyframes that round to the
same slot are rejected. `prompt` is optional whenever a frame is pinned;
text-to-video and reference-only requests still need one. A pinned first
frame takes `<IMAGE_0>`, and the reference images then start at
`<IMAGE_1>`.

```typescript
const timeLapse = await xai.post.v1.videos.generations({
  model: "grok-imagine-video-1.5",
  image: { url: "https://example.com/dawn.png" },
  keyframes: [
    { image: { url: "https://example.com/noon.png" }, timestamp_s: 3.5 },
    { image: { url: "https://example.com/dusk.png" }, timestamp_s: 6.5 },
  ],
  last_frame: { url: "https://example.com/night.png" },
  duration: 10,
  resolution: "720p",
});
```

The same callable accepts image-only and audio-only reference requests.
Empty reference and keyframe arrays are inactive. A source video (`video`
or `video_file_id`) excludes references and pinned frames on every model,
and `grok-imagine-video` also refuses an `image` beside references. Prompt
markers such as `<IMAGE_0>` and `<AUDIO_0>` are passed through unchanged.

### Stored input field map

Use these fields when an image or video already lives in xAI Files
storage. Apicity normalizes the convenience aliases into the REST
`file_id` object shape before sending the request.

| Apicity call | Stored input field | Sent to xAI |
| --- | --- | --- |
| `xai.post.v1.images.edits` | `image_file_id` | `image: { file_id }` |
| `xai.post.v1.images.edits` | `image_file_ids` | `images: [{ file_id }]` |
| `xai.post.v1.videos.generations` | `image_file_id` | `image: { file_id }` |
| `xai.post.v1.videos.generations` | `last_frame_file_id` | `last_frame: { file_id }` |
| `xai.post.v1.videos.generations` | `reference_image_file_ids` | `reference_images: [{ file_id }]` |
| `xai.post.v1.videos.generations.imageToVideo` | `image_file_id` | `image: { file_id }` |
| `xai.post.v1.videos.edits` | `video_file_id` | `video: { file_id }` |
| `xai.post.v1.videos.extensions` | `video_file_id` | `video: { file_id }` |

You can also pass the raw REST fields directly. `images` and
`reference_images` entries can mix `{ file_id }` and `{ url }`
items in the same request, which is useful when only some references
are already private Files assets. Stored images must be PNG, JPEG,
or WebP; stored videos must be MP4; and the file upload must be
complete before it is referenced by an Imagine endpoint.

```typescript
const gen = await xai.post.v1.images.generations({
  prompt: "A futuristic city skyline at night",
  model: "grok-imagine-image-2.0",
  quality: "low",
  storage_options: { filename: "city.jpg" },
});
const city = gen.data[0].file_output!.file_id!;

const edit = await xai.post.v1.images.edits({
  prompt: "Add neon signs to the buildings",
  model: "grok-imagine-image-2.0",
  quality: "low",
  image_file_id: city,
  storage_options: { filename: "city-neon.jpg" },
});
const neonCity = edit.data[0].file_output!.file_id!;

const video = await xai.post.v1.videos.generations({
  prompt: "A camera pulls back through the city",
  model: "grok-imagine-video",
  duration: 5,
  image_file_id: neonCity,
  storage_options: {
    filename: "city-loop.mp4",
    public_url: true,
  },
});

const done = await xai.get.v1.videos(video.request_id);
console.log(done.video?.url);
console.log(done.video?.file_output?.public_url);
```

See xAI's
[Imagine Files API integration](https://docs.x.ai/developers/model-capabilities/imagine/files),
[Referencing Files as Input](https://docs.x.ai/developers/model-capabilities/imagine/files/inputs),
[Persisting Generated Output](https://docs.x.ai/developers/model-capabilities/imagine/files/outputs),
[Managing Files](https://docs.x.ai/developers/files/managing-files),
and [Files Public URLs](https://docs.x.ai/developers/files/public-urls)
docs for uploads, expiration, and public URL lifecycle details.

## Files Public URLs

Files uploaded to xAI storage are private by default. Use
`xai.post.v1.files.publicUrl(fileId)` to create a shareable
xAI CDN URL for an existing file, then revoke that URL independently
with `xai.post.v1.files.publicUrl.revoke(fileId)` when sharing
should stop. Revoking the public URL leaves the private file intact.

```typescript
const file = await xai.post.v1.files(
  new Blob(["diagram"], { type: "image/png" }),
  "diagram.png",
  "assistants"
);

const created = await xai.post.v1.files.publicUrl(file.id, {
  expires_after: 86400,
});
console.log(created.public_url);
console.log(created.expires_at);

const withPublicUrls = await xai.get.v1.files({
  filter: "public_url != null",
});
console.log(withPublicUrls.data[0]?.public_url);

await xai.post.v1.files.publicUrl.revoke(file.id);
```

**Public URL lifecycle**

- Empty create bodies use xAI defaults. Pass `expires_after` in seconds
  to auto-revoke the URL after 1 hour to 30 days.
- A public URL cannot outlive its file. If the file has its own
  `expires_at`, an omitted public URL expiry inherits the file expiry;
  an explicit `expires_after` must fit inside the file's remaining
  lifetime.
- Create is idempotent while a file already has an active public URL:
  repeated calls return the same URL token and can update its expiry.
- `get.v1.files(fileId)` and `get.v1.files({ filter })` preserve
  `public_url` and `public_url_expires_at` metadata so callers can
  audit which files are currently public.

See xAI's
[Files Public URLs](https://docs.x.ai/developers/files/public-urls),
[Managing Files](https://docs.x.ai/developers/files/managing-files),
and [Imagine Files API integration](https://docs.x.ai/developers/model-capabilities/imagine/files)
docs for supported content types, size limits, and the
`storage_options.public_url` generation path.

## Realtime server transport

`@apicity/xai/realtime` exports `connectXaiRealtime`, a WebSocket
transport for server-side voice sessions built on `ws`. It sends your
API key as an `Authorization: Bearer` header, so keep it on the server;
browsers should connect with an ephemeral secret from
`xai.post.v1.realtime.clientSecrets` instead.

```typescript
import { connectXaiRealtime } from "@apicity/xai/realtime";

const connection = await connectXaiRealtime({
  apiKey: process.env.XAI_API_KEY!,
  model: "grok-voice-latest",
  onEvent: (event) => console.log(event.type),
});

connection.send({
  type: "session.update",
  session: { voice: "eve", audio: { output: { speed: 1.1 } } },
});

// Speak a scripted line without model inference. The force_message
// item is the whole turn, so do not follow it with response.create.
connection.send({
  type: "conversation.item.create",
  item: {
    type: "force_message",
    role: "assistant",
    interruptible: false,
    content: [{ type: "output_text", text: "This call is being recorded." }],
  },
});

connection.close();
await connection.closed;
```

- Pass `callId` instead of `model` to attach to an inbound SIP call.
- `audio.output.speed` is a playback multiplier from 0.7 to 1.5
  (default 1.0).
- `interruptible: false` drops caller audio until the force message
  finishes playing (default `true`).
- `timeout` bounds the handshake (default 15 s) and `signal` aborts it
  or an open connection. A rejected handshake rejects with `XaiError`
  carrying the HTTP status and parsed body.
- A server event that is not a JSON text frame with a `type` closes the
  connection and reports `Invalid Realtime event` through `onError`.

See xAI's
[Speech to Speech](https://docs.x.ai/developers/model-capabilities/audio/speech-to-speech)
docs for session parameters and events.

## Streaming speech-to-text WebSocket transport

`@apicity/xai/realtime` also exports `connectXaiStt` and `xaiSttURL`,
a `ws`-backed WebSocket transport for `wss://api.x.ai/v1/stt`
(`grok-voice-transcribe-2.0`). It sends your API key in an
`Authorization: Bearer` header, so run it on the server. You can also
open a session through the factory leaf `xai.ws.v1.stt(options)`, which
lazy-loads `./realtime` so the main `@apicity/xai` entry point never
imports `ws`.

```typescript
import { connectXaiStt } from "@apicity/xai/realtime";

const connection = await connectXaiStt({
  apiKey: process.env.XAI_API_KEY!,
  params: {
    model: "grok-voice-transcribe-2.0",
    encoding: "pcm",
    sample_rate: 16000,
    interim_results: true,
    endpointing: 500,
  },
  onEvent: (event) => {
    if (event.type === "transcript.partial" && event.is_final) {
      console.log(event.text);
    }
    if (event.type === "transcript.done") {
      console.log("Duration (s):", event.duration);
    }
  },
  onError: (error) => console.error(error.message),
});

// Wait for `transcript.created`, stream binary PCM frames, then flush:
connection.sendAudio(new Uint8Array(3200)); // 100 ms of 16 kHz mono PCM16
connection.send({ type: "audio.done" });

connection.close();
await connection.closed;
```

- Session configuration (`model`, `encoding`, `sample_rate`,
  `interim_results`, `endpointing`, `language`, `format`, `multichannel`,
  `channels`, `diarize`, `keyterm`, `filler_words`, `smart_turn`,
  `smart_turn_timeout`, `vad_threshold`, `redact`) travels on the
  WebSocket query string and is validated by
  `xai.ws.v1.stt.schema` (`XaiSttStreamingParamsSchema`).
- `encoding: "opus"` supports mono only (`channels: 1`,
  `multichannel: false`); `multichannel: true` requires `channels >= 2`;
  `format: true` requires a non-empty `language`.
- `baseURL` accepts an `http(s)://` API origin and maps it to
  `ws(s)://<host>/v1/stt`; a `ws(s)://` URL with an explicit path is
  used as given.
- `timeout` bounds the handshake (default 15 s) and `signal` aborts it
  or an open connection. A rejected handshake (for example HTTP 404 on
  an unknown model or HTTP 400 on invalid query params) rejects with
  `XaiError` carrying the HTTP status and parsed body.
- A server frame that is not a JSON text event with a string `type`
  closes the connection and reports `Invalid STT event` through
  `onError`.

See xAI's
[Speech to Text](https://docs.x.ai/developers/model-capabilities/audio/speech-to-text)
docs for query parameters, audio encodings, and event payloads.

## API Reference

56 endpoints across 18 groups. Each method mirrors an upstream URL path.

### apiKey

<details>
<summary><code>GET</code> <b><code>xai.v1.apiKey</code></b></summary>

<code>GET https://api.x.ai/v1/api-key</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/developers/rest-api-reference/inference/other)

```typescript
const res = await xai.get.v1.apiKey();
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

### batches

<details>
<summary><code>GET</code> <b><code>xai.v1.batches</code></b></summary>

<code>GET https://api.x.ai/v1/batches{query}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.get.v1.batches({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>xai.v1.batches.requests</code></b></summary>

<code>GET https://api.x.ai/v1/batches/{batchId}/requests{query}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.get.v1.batches.requests({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>xai.v1.batches.results</code></b></summary>

<code>GET https://api.x.ai/v1/batches/{batchId}/results{query}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.get.v1.batches.results({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>xai.v1.batches</code></b></summary>

<code>POST https://api.x.ai/v1/batches</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.post.v1.batches({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>xai.v1.batches.cancel</code></b></summary>

<code>POST https://api.x.ai/v1/batches/{batchId}:cancel</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.post.v1.batches.cancel("batch_id");
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>xai.v1.batches.requests</code></b></summary>

<code>POST https://api.x.ai/v1/batches/{batchId}/requests</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.post.v1.batches.requests({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

### chat

<details>
<summary><code>GET</code> <b><code>xai.v1.chat.deferredCompletion</code></b></summary>

<code>GET https://api.x.ai/v1/chat/deferred-completion/{requestId}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.get.v1.chat.deferredCompletion("request_id");
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>xai.v1.chat.completions</code></b></summary>

<code>POST https://api.x.ai/v1/chat/completions</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.post.v1.chat.completions({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

### customVoices

<details>
<summary><code>DELETE</code> <b><code>xai.v1.customVoices</code></b></summary>

<code>DELETE https://api.x.ai/v1/custom-voices/{voiceId}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/developers/model-capabilities/audio/custom-voices)

```typescript
const res = await xai.delete.v1.customVoices("voice_id");
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>xai.v1.customVoices</code></b></summary>

<code>GET https://api.x.ai/v1/custom-voices{query}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/developers/model-capabilities/audio/custom-voices)

```typescript
const res = await xai.get.v1.customVoices({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>xai.v1.customVoices.audio</code></b></summary>

<code>GET https://api.x.ai/v1/custom-voices/{voiceId}/audio</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/developers/model-capabilities/audio/custom-voices)

```typescript
const res = await xai.get.v1.customVoices.audio("voice_id");
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>PATCH</code> <b><code>xai.v1.customVoices</code></b></summary>

<code>PATCH https://api.x.ai/v1/custom-voices/{voiceId}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/developers/model-capabilities/audio/custom-voices)

```typescript
const res = await xai.patch.v1.customVoices({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>xai.v1.customVoices</code></b></summary>

<code>POST https://api.x.ai/v1/custom-voices</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/developers/model-capabilities/audio/custom-voices)

```typescript
const res = await xai.post.v1.customVoices({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

### documents

<details>
<summary><code>POST</code> <b><code>xai.v1.documents.search</code></b></summary>

<code>POST https://api.x.ai/v1/documents/search</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.post.v1.documents.search({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

### files

<details>
<summary><code>DELETE</code> <b><code>xai.v1.files</code></b></summary>

<code>DELETE https://api.x.ai/v1/files/{fileId}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.delete.v1.files("file_id");
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>xai.v1.files</code></b></summary>

<code>GET https://api.x.ai/v1/files{query}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.get.v1.files({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>xai.v1.files.content</code></b></summary>

<code>GET https://api.x.ai/v1/files/{fileId}/content</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.get.v1.files.content("file_id");
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>xai.v1.files</code></b></summary>

<code>POST https://api.x.ai/v1/files</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.post.v1.files({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>xai.v1.files.publicUrl</code></b></summary>

<code>POST https://api.x.ai/v1/files/{fileId}/public-url</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/developers/files/public-urls)

```typescript
const res = await xai.post.v1.files.publicUrl({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>xai.v1.files.publicUrl.revoke</code></b></summary>

<code>POST https://api.x.ai/v1/files/{fileId}/public-url/revoke</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/developers/files/public-urls)

```typescript
const res = await xai.post.v1.files.publicUrl.revoke("file_id");
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

### imageGenerationModels

<details>
<summary><code>GET</code> <b><code>xai.v1.imageGenerationModels</code></b></summary>

<code>GET https://api.x.ai/v1/image-generation-models</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.get.v1.imageGenerationModels({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

### images

<details>
<summary><code>GET</code> <b><code>xai.v1.images</code></b></summary>

<code>GET https://api.x.ai/v1/images/{requestId}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/developers/rest-api-reference/inference/images)

```typescript
const res = await xai.get.v1.images("request_id");
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>xai.v1.images.edits</code></b></summary>

<code>POST https://api.x.ai/v1/images/edits</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.x.ai/developers/rest-api-reference/inference/images)

```typescript
const res = await xai.post.v1.images.edits({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>xai.v1.images.generations</code></b></summary>

<code>POST https://api.x.ai/v1/images/generations</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.x.ai/developers/rest-api-reference/inference/images)

```typescript
const res = await xai.post.v1.images.generations({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

### languageModels

<details>
<summary><code>GET</code> <b><code>xai.v1.languageModels</code></b></summary>

<code>GET https://api.x.ai/v1/language-models</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.get.v1.languageModels({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

### managementApi

<details>
<summary><code>DELETE</code> <b><code>xai.managementApi.v1.collections</code></b></summary>

<code>DELETE https://management-api.x.ai/v1/collections/{collectionId}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.delete.managementApi.v1.collections("collection_id");
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>DELETE</code> <b><code>xai.managementApi.v1.collections.documents</code></b></summary>

<code>DELETE https://management-api.x.ai/v1/collections/{collectionId}/documents/{fileId}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.delete.managementApi.v1.collections.documents("collection_id", "file_id");
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>xai.managementApi.auth.teams.apiKeys</code></b></summary>

<code>GET https://management-api.x.ai/auth/teams/{teamId}/api-keys{query}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/developers/rest-api-reference/management/auth)

```typescript
const res = await xai.get.managementApi.auth.teams.apiKeys({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>xai.managementApi.v1.billing.teams.postpaid.invoice.preview</code></b></summary>

<code>GET https://management-api.x.ai/v1/billing/teams/{teamId}/postpaid/invoice/preview</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/developers/rest-api-reference/management/billing)

```typescript
const res = await xai.get.managementApi.v1.billing.teams.postpaid.invoice.preview("team_id");
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>xai.managementApi.v1.billing.teams.postpaid.spendingLimits</code></b></summary>

<code>GET https://management-api.x.ai/v1/billing/teams/{teamId}/postpaid/spending-limits</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/developers/rest-api-reference/management/billing)

```typescript
const res = await xai.get.managementApi.v1.billing.teams.postpaid.spendingLimits("team_id");
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>xai.managementApi.v1.billing.teams.prepaid.balance</code></b></summary>

<code>GET https://management-api.x.ai/v1/billing/teams/{teamId}/prepaid/balance</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/developers/rest-api-reference/management/billing)

```typescript
const res = await xai.get.managementApi.v1.billing.teams.prepaid.balance("team_id");
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>xai.managementApi.v1.collections</code></b></summary>

<code>GET https://management-api.x.ai/v1/collections{query}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.get.managementApi.v1.collections({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>xai.managementApi.v1.collections.documents</code></b></summary>

<code>GET https://management-api.x.ai/v1/collections/{collectionId}/documents{query}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.get.managementApi.v1.collections.documents({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>xai.managementApi.v1.collections.documents.batchGet</code></b></summary>

<code>GET https://management-api.x.ai/v1/collections/{collectionId}/documents:batchGet{query}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.get.managementApi.v1.collections.documents.batchGet({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>PATCH</code> <b><code>xai.managementApi.v1.collections.documents</code></b></summary>

<code>PATCH https://management-api.x.ai/v1/collections/{collectionId}/documents/{fileId}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.patch.managementApi.v1.collections.documents("collection_id", "file_id");
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>xai.managementApi.v1.billing.teams.usage</code></b></summary>

<code>POST https://management-api.x.ai/v1/billing/teams/{teamId}/usage</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/developers/rest-api-reference/management/billing)

```typescript
const res = await xai.post.managementApi.v1.billing.teams.usage({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>xai.managementApi.v1.collections</code></b></summary>

<code>POST https://management-api.x.ai/v1/collections</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.post.managementApi.v1.collections({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>xai.managementApi.v1.collections.documents</code></b></summary>

<code>POST https://management-api.x.ai/v1/collections/{collectionId}/documents/{fileId}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.post.managementApi.v1.collections.documents({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>PUT</code> <b><code>xai.managementApi.v1.collections</code></b></summary>

<code>PUT https://management-api.x.ai/v1/collections/{collectionId}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.put.managementApi.v1.collections({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

### models

<details>
<summary><code>GET</code> <b><code>xai.v1.models</code></b></summary>

<code>GET https://api.x.ai/v1/models</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.get.v1.models({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

### realtime

<details>
<summary><code>POST</code> <b><code>xai.v1.realtime.clientSecrets</code></b></summary>

<code>POST https://api.x.ai/v1/realtime/client_secrets</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.post.v1.realtime.clientSecrets({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

### responses

<details>
<summary><code>DELETE</code> <b><code>xai.v1.responses</code></b></summary>

<code>DELETE https://api.x.ai/v1/responses/{id}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.delete.v1.responses("id");
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>GET</code> <b><code>xai.v1.responses</code></b></summary>

<code>GET https://api.x.ai/v1/responses/{id}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.get.v1.responses("id");
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>xai.v1.responses</code></b></summary>

<code>POST https://api.x.ai/v1/responses</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.post.v1.responses({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>xai.v1.responses.compact</code></b></summary>

<code>POST https://api.x.ai/v1/responses/compact</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.post.v1.responses.compact({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

### stt

<details>
<summary><code>POST</code> <b><code>xai.v1.stt</code></b></summary>

<code>POST https://api.x.ai/v1/stt</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/developers/model-capabilities/audio/speech-to-text)

```typescript
const res = await xai.post.v1.stt({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>WS</code> <b><code>xai.v1.stt</code></b></summary>

<code>WS wss://api.x.ai/v1/stt</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/developers/model-capabilities/audio/speech-to-text)

```typescript
const res = await xai.ws.v1.stt({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

### tokenizeText

<details>
<summary><code>POST</code> <b><code>xai.v1.tokenizeText</code></b></summary>

<code>POST https://api.x.ai/v1/tokenize-text</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.post.v1.tokenizeText({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

### tts

<details>
<summary><code>POST</code> <b><code>xai.v1.tts</code></b></summary>

<code>POST https://api.x.ai/v1/tts</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.post.v1.tts({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

### videoGenerationModels

<details>
<summary><code>GET</code> <b><code>xai.v1.videoGenerationModels</code></b></summary>

<code>GET https://api.x.ai/v1/video-generation-models</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.get.v1.videoGenerationModels({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

### videos

<details>
<summary><code>GET</code> <b><code>xai.v1.videos</code></b></summary>

<code>GET https://api.x.ai/v1/videos/{requestId}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.get.v1.videos("request_id");
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>xai.v1.videos.edits</code></b></summary>

<code>POST https://api.x.ai/v1/videos/edits</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.post.v1.videos.edits({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>xai.v1.videos.extensions</code></b></summary>

<code>POST https://api.x.ai/v1/videos/extensions</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.post.v1.videos.extensions({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>xai.v1.videos.generations</code></b></summary>

<code>POST https://api.x.ai/v1/videos/generations</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.x.ai/docs/api-reference)

```typescript
const res = await xai.post.v1.videos.generations({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

<details>
<summary><code>POST</code> <b><code>xai.v1.videos.generations.imageToVideo</code></b></summary>

<code>POST https://api.x.ai/v1/videos/generations</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.x.ai/developers/model-capabilities/video/image-to-video)

Once xAI returns a `request_id`, `withRetry` will never start another video for this call. The helper retries transient status reads after `pollIntervalMs`. Each read counts toward `maxPolls`. The helper throws the last error after three consecutive failures or a failed final read.

```typescript
const res = await xai.post.v1.videos.generations.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/xai/src/xai.ts`](src/xai.ts)

</details>

## Middleware

```typescript
import { createXai, withRetry } from "@apicity/xai";

const xai = createXai({ apiKey: process.env.XAI_API_KEY! });
const models = withRetry(xai.get.v1.models, { retries: 3 });
```

## Rate Limiting

Client-side rate limiting that queues requests to stay within xAI API limits.

```typescript
import {
  createXai,
  withRateLimit,
  withRetry,
  createRateLimiter,
  XAI_RATE_LIMITS,
} from "@apicity/xai";

const xai = createXai({ apiKey: process.env.XAI_API_KEY! });
```

### Using xAI tier presets

```typescript
// Use built-in tier presets (free, tier1, tier2, tier3, tier4)
const limiter = createRateLimiter(XAI_RATE_LIMITS.tier1);
// => { rpm: 60, concurrent: 10 }

const chat = withRateLimit(xai.post.v1.chat.completions, limiter);
```

### Custom limits

```typescript
const limiter = createRateLimiter({ rpm: 30, concurrent: 5 });
const chat = withRateLimit(xai.post.v1.chat.completions, limiter);
```

### Shared limiter across endpoints

RPM limits apply globally, so share a single limiter across all endpoints:

```typescript
const limiter = createRateLimiter(XAI_RATE_LIMITS.tier2);

const chat = withRateLimit(xai.post.v1.chat.completions, limiter);
const responses = withRateLimit(xai.post.v1.responses, limiter);
```

### Composing with retry

Place `withRateLimit` innermost so retries count against the limit:

```typescript
const limiter = createRateLimiter(XAI_RATE_LIMITS.tier1);

const chat = withRetry(
  withRateLimit(xai.post.v1.chat.completions, limiter),
  { retries: 2 }
);
```

### Batch processing

Fire requests in parallel — the limiter handles pacing automatically:

```typescript
const limiter = createRateLimiter(XAI_RATE_LIMITS.tier1);
const chat = withRateLimit(xai.post.v1.chat.completions, limiter);
const prompts = ["Name a prime number.", "Name a noble gas."];

const results = await Promise.all(
  prompts.map((p) =>
    chat({
      model: "grok-3",
      messages: [{ role: "user", content: p }],
    })
  )
);
```

### xAI rate limit tiers

| Preset | RPM | Concurrent | Spend threshold |
|--------|-----|------------|-----------------|
| `free` | 5 | 2 | $0 |
| `tier1` | 60 | 10 | $0+ |
| `tier2` | 200 | 25 | $100+ |
| `tier3` | 500 | 50 | $500+ |
| `tier4` | 1000 | 100 | $1,000+ |

Part of the [apicity](https://github.com/justintanner/apicity) monorepo.

## License

MIT — see [LICENSE](LICENSE).
