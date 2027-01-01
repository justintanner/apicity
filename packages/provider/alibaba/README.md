# @apicity/alibaba

[![npm](https://img.shields.io/npm/v/@apicity/alibaba?color=cb0000)](https://www.npmjs.com/package/@apicity/alibaba)
[![dependencies](https://img.shields.io/badge/dependencies-2-blue)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue?logo=typescript&logoColor=white)](tsconfig.json)

Alibaba Cloud Model Studio provider for chat completions, image generation, and streaming.

Runtime dependencies:

- `ws@^8.23.4` — authenticated server WebSocket transport exported from `@apicity/alibaba/realtime`
- `zod@^4.6.6` — request schemas attached to every POST endpoint as `.schema`

## Installation

```bash
npm install @apicity/alibaba
# or
pnpm add @apicity/alibaba
```

## Quick Start

```typescript
import { createAlibaba } from "@apicity/alibaba";

const alibaba = createAlibaba({ apiKey: process.env.ALIBABA_API_KEY! });
```

## Real-world example: Wan 2.7 image-to-video with async task polling

DashScope's `aigc/*` family is async-by-default: every video, image, and
audio generation endpoint returns immediately with a `task_id` and a
`task_status` of `PENDING`, and the actual artifact lives behind a
separate `GET /api/v1/tasks/{taskId}` you poll until it transitions to
`SUCCEEDED`. The provider hides the `X-DashScope-Async: enable` header
plumbing but keeps the two-call shape visible because it lets you
checkpoint the `task_id`, walk away, and resume later from any process.
The example below mines every `task_id`, timestamp, prompt, and resolution
from
[`tests/recordings/alibaba_1329897167/wan-i2v_2196817451/`](../../../tests/recordings/alibaba_1329897167/wan-i2v_2196817451/),
which is the HAR replayed by
[`tests/integration/alibaba-wan-i2v.test.ts`](../../../tests/integration/alibaba-wan-i2v.test.ts).

```typescript
import { readFileSync } from "node:fs";
import { createAlibaba, AlibabaError } from "@apicity/alibaba";
import type {
  AlibabaVideoSynthesisSubmitResponse,
  AlibabaTaskStatusResponse,
  AlibabaTaskStatus,
} from "@apicity/alibaba";

const alibaba = createAlibaba({
  apiKey: process.env.DASHSCOPE_API_KEY!,
  // The SUCCEEDED-path round-trip in the recording is ~47s wall-clock;
  // bump the per-request timeout above the default 30s so the submit
  // call doesn't fight a slow scheduling spike.
  timeout: 60_000,
});

// 1. Inline the source frame as a `data:` URL. DashScope also accepts
//    https:// URLs and `oss://` URIs (the latter only when the request
//    carries `X-DashScope-OssResourceResolve: enable`, which the
//    provider sets automatically on every aigc/* call). Inlining is the
//    zero-infra path — no public bucket, no presigned URL — at the cost
//    of paying the upload bytes once per submit.
const frame = readFileSync("./cat.jpg");
const dataUrl = `data:image/jpeg;base64,${frame.toString("base64")}`;

// 2. `media[].type: "first_frame"` is the I2V kick-off — Wan animates
//    forward from the still. Other media types in the same array slot
//    drive different conditioning modes: `last_frame` (animate
//    backward), `first_clip` (continue a video), `reference` (style
//    transfer). The Zod schema enforces that `first_frame` cannot
//    coexist with `first_clip` and that exactly one of each type is
//    present — invalid combinations fail at `.schema.safeParse(...)`
//    before a single byte hits the wire.
//
// 3. `prompt_extend: true` runs the prompt through DashScope's
//    server-side prompt-enhancement model first, which materially
//    improves motion fidelity on terse prompts like the one below.
//    The enhanced prompt is echoed back in the SUCCEEDED response as
//    `actual_prompt` so you can audit what actually got rendered.
//    `watermark: false` removes the corner badge — silently ignored
//    on tiers that don't permit it.
const submit: AlibabaVideoSynthesisSubmitResponse =
  await alibaba.post.api.v1.services.aigc.videoGeneration.videoSynthesis({
    model: "wan2.7-i2v",
    input: {
      prompt:
        "The odd-eyed white cat blinks slowly, whiskers twitching, " +
        "then turns its head toward the camera",
      media: [{ type: "first_frame", url: dataUrl }],
    },
    parameters: {
      resolution: "720P",
      duration: 5,
      prompt_extend: true,
      watermark: false,
    },
  });

console.log(
  `task=${submit.output.task_id} status=${submit.output.task_status}`,
);
// → "task=5a674d6b-6a42-4b07-98bb-147ba79879ea status=PENDING"

// 4. Poll until terminal. The status state machine is
//    PENDING → RUNNING → (SUCCEEDED | FAILED | CANCELED), with
//    SUSPENDED as a transient quota-bound retry state. Treat anything
//    not in TERMINAL as "keep polling." A 5–10s interval matches the
//    server-side scheduling cadence — the recorded run did 8 polls
//    over ~47s, so faster polling just burns rate-limit budget without
//    moving the task forward.
const TERMINAL: ReadonlyArray<AlibabaTaskStatus> = [
  "SUCCEEDED",
  "FAILED",
  "CANCELED",
];
let status: AlibabaTaskStatusResponse = await alibaba.get.api.v1.tasks(
  submit.output.task_id,
);
while (!TERMINAL.includes(status.output.task_status)) {
  await new Promise((r) => setTimeout(r, 5000));
  status = await alibaba.get.api.v1.tasks(submit.output.task_id);
}

// 5. The task-status response shape *grows* as the task progresses —
//    `submit_time` and `scheduled_time` appear once it leaves PENDING;
//    `end_time`, `orig_prompt`, `video_url`, and `usage` only land on
//    SUCCEEDED. `code` and `message` populate on FAILED. Always branch
//    on `task_status` before reading the success-only fields, since
//    they're typed `string | undefined`.
if (status.output.task_status !== "SUCCEEDED") {
  throw new AlibabaError(
    `i2v task ${status.output.task_id} ${status.output.task_status}: ` +
      `${status.output.code ?? "?"}: ${status.output.message ?? "?"}`,
    500,
    status.output,
    status.output.code,
  );
}

console.log(status.output.video_url);
// → "https://dashscope-a717.oss-accelerate.aliyuncs.com/.../70873660-metadata_user_a54afaea6b53dd4e.mp4?Expires=1776489167&..."

const elapsed =
  new Date(status.output.end_time!).getTime() -
  new Date(status.output.submit_time!).getTime();
console.log(
  `model=wan2.7-i2v ${status.usage!.SR}p×${status.usage!.output_video_duration}s ` +
    `elapsed=${(elapsed / 1000).toFixed(1)}s videos=${status.usage!.video_count}`,
);
// → "model=wan2.7-i2v 720p×5s elapsed=47.4s videos=1"
```

**Notes**

- The returned `video_url` is a presigned OSS URL with a short
  `Expires=` window (≈1 hour in the recording above) — download or
  re-host it immediately, don't store the URL itself. The bucket is
  hosted on `oss-accelerate.aliyuncs.com`, which fronts an Alibaba CDN
  that resolves close to the caller; no auth header is required for the
  GET.
- On pay-as-you-go, this Wan 2.7 image-to-video example bills output
  seconds on success. A failed content-safety screen (`code:
  "DataInspectionFailed"`) on the input frame returns a SUCCEEDED-shape
  HTTP 200 with `task_status: "FAILED"`, not a 4xx — this is why the
  example above always reads `task_status` rather than relying on
  exception flow for content-related rejects.
- For Token Plan, set `createAlibaba`'s `baseURL` to
  `https://token-plan.ap-southeast-1.maas.aliyuncs.com` and use your
  plan API key. Submit and poll through the same client. After completion,
  check **Usage** in Model Studio for the credits consumed. The International
  pay-as-you-go USD rates apply to a different deployment.
  [Token Plan video guide](https://www.alibabacloud.com/help/en/model-studio/token-plan-video-generation)
- The same `videoSynthesis` endpoint dispatches across the Wan 2.7,
  Wan 3.0, HappyHorse, and HappyWan families by changing `model`:
  `wan3.0-video` /
  `wan3.0-video-prime` support prompt-only text→video (drop `media`),
  first/last frames, or multi-modal references (`reference_image`,
  `reference_video`, `reference_audio`, `file`, `link`) at 480P/720P/1080P
  for 2–30 s (`-1` for smart duration); `wan2.7-i2v` and its
  `wan2.7-i2v-2026-04-25` snapshot take
  `first_frame`/`last_frame`/`first_clip` for 2–15 s; `wan2.7-videoedit`
  takes `media[].type: "video"` for up to 10 s;
  `happyhorse-1.0-video-edit` takes a required
  `prompt`, one `media[].type: "video"`, and 0–5 `reference_image`s at
  `720P`/`1080P` (`audio_setting`, `watermark`, non-negative `seed`); and
  `happywan` and its fast version `happywan-prime` take prompt-only
  text-to-video, first or last frames, or reference media
  (`reference_image`, `reference_video`, `reference_audio`) at
  480P/720P/1080P for 2–45 s (`-1` for a model-chosen length), with
  `reference_task_type`, `return_last_frame`, and `output_format`;
  `happywan-prime` and its US deployment `happywan-prime-us` add `4K`,
  where `dynamic_range: "hdr"` and the `UHD` (16:9) and `DCI` (17:9)
  ratios apply. The
  Zod schema enforces the per-model media-type combinations and parameter
  bounds.
- `happywan-prime-us` runs in US (Virginia) only. Set `createAlibaba`'s
  `baseURL` to `https://{WorkspaceId}.us-east-1.maas.aliyuncs.com`, with
  your own workspace ID, and use an API key from that US workspace: model,
  host and key must belong to the same region, and cross-region requests
  fail. Submit and poll through the same client. The model was added from
  Alibaba's published documentation, and this repository has no recorded
  call for it.
  [HappyWan API reference](https://www.alibabacloud.com/help/en/model-studio/happywan-video-generation-api-reference)
- For payloads where the input frame exceeds DashScope's 10MB
  embedded-data-URL ceiling, swap the inline `data:` URL for an
  `oss://{key}` URI obtained via `uploadFile(provider, {...})` — the
  exported helper does the `getPolicy` + multipart OSS PostObject
  dance and returns the URI ready to drop into `media[].url`. The
  `X-DashScope-OssResourceResolve` header is set automatically on
  every aigc/* call so the URI resolves server-side.
- Errors throw `AlibabaError` with `status` and the parsed `body`. The
  native aigc error shape (`{code, message, request_id}`) is surfaced
  in `error.code` — wrap with `withRetry` from `@apicity/alibaba` for
  `429` / `503`, but skip retries on `code === "DataInspectionFailed"`
  / `"InvalidParameter"` since those are deterministic rejects.

## Transcribe an audio file

`qwen-audio-4-asr` runs on `multimodalGeneration.generation`, the route the
Qwen image models use. It takes one public URL or Base64 data URI of up to
5 minutes and answers in the same call. The transcript is at the top level
of the response, not under `output`.

```typescript
import { readFileSync } from "node:fs";
import { createAlibaba } from "@apicity/alibaba";

const alibaba = createAlibaba({
  apiKey: process.env.DASHSCOPE_API_KEY!,
  timeout: 120_000,
});
const audio = readFileSync("./meeting.wav").toString("base64");

const result =
  await alibaba.post.api.v1.services.aigc.multimodalGeneration.generation({
    model: "qwen-audio-4-asr",
    input: {
      messages: [
        {
          role: "user",
          content: [
            {
              type: "input_audio",
              input_audio: { data: `data:audio/wav;base64,${audio}` },
            },
          ],
        },
      ],
    },
    parameters: { format: "wav", diarization_enabled: true },
  });

console.log(result.text);
for (const sentence of result.sentences ?? []) {
  console.log(sentence.speaker_id, sentence.text);
}
console.log(result.usage?.duration); // billed seconds
```

- `parameters.format` is required and must match the file.
- Put context turns before the audio message: `input_text` parts from the
  `user` and `text` parts from the `assistant`. Context and hot words are
  free.
- `sentences` is there only with `diarization_enabled`.
- Alibaba bills the whole audio, silence included. Pass
  `usage.duration` as `costHints.durationSeconds` to `@apicity/cost`.
- The provider returns the finished result. It does not send
  `X-DashScope-SSE`, so there is no partial output.

See Alibaba Cloud's
[Qwen-Audio-ASR HTTP API](https://www.alibabacloud.com/help/en/model-studio/qwen-audio-asr-http-api)
for every parameter and response field.

## Inference WebSocket transport

`@apicity/alibaba/realtime` exports `connectAlibabaInference` and
`alibabaInferenceURL`, a WebSocket transport for DashScope's duplex
inference socket (`/api-ws/v1/inference`) built on `ws`. It supports
Fun-ASR-Realtime, Qwen-Audio-ASR-Message and Qwen-Audio-ASR-Streaming.
It sends your API key in an `Authorization: Bearer` header, so run it on
the server. You can also open a session through the factory leaf
`alibaba.ws.apiWs.v1.inference(options)`, which lazy-loads `./realtime`
so the main `@apicity/alibaba` entry point never imports `ws`.

```typescript
import { randomUUID } from "node:crypto";
import { connectAlibabaInference } from "@apicity/alibaba/realtime";

const taskId = randomUUID().replace(/-/g, "");
const connection = await connectAlibabaInference({
  apiKey: process.env.DASHSCOPE_API_KEY!,
  onEvent: (event) => {
    if (event.header.event === "result-generated") {
      console.log(event.payload?.output?.sentence?.text);
    }
  },
});

connection.send({
  header: { action: "run-task", task_id: taskId, streaming: "duplex" },
  payload: {
    task_group: "audio",
    task: "asr",
    function: "recognition",
    model: "fun-asr-realtime",
    parameters: { format: "mp3", sample_rate: 22050 },
    input: {},
  },
});

// Wait for `task-started`, stream mono binary audio chunks with
// `connection.sendAudio(chunk)`, then close the task:
connection.send({
  header: { action: "finish-task", task_id: taskId, streaming: "duplex" },
  payload: { input: {} },
});

connection.close();
await connection.closed;
```

- `baseURL` accepts an `http(s)://` API origin (legacy or workspace host)
  and maps it to `ws(s)://<host>/api-ws/v1/inference`; a `ws(s)://` URL
  with an explicit path is used as given.
- `timeout` bounds the handshake (default 15 s) and `signal` aborts it or
  an open connection. A rejected handshake rejects with `AlibabaError`
  carrying the HTTP status and parsed body.
- A server frame that is not a JSON text event with `header.event` closes
  the connection and reports `Invalid inference event` through `onError`.
- Qwen-Audio-ASR-Message (`qwen-audio-3.1-asr-flash-message`) uses the
  same run-task / finish-task flow with its own `parameters`: 16 kHz
  audio only, `vad_model`, instant hot words in `vocabulary`, and
  `language_hints`. `input.context` pairs `user` turns (`input_text`)
  with `assistant` turns (`text`), and a `continue-task` event replaces
  that context mid-task. It bills input and output tokens, stated in
  `usage.input_tokens` / `usage.output_tokens` on the final
  `result-generated` and on `task-finished`; Fun-ASR-Realtime bills the
  audio seconds in `usage.duration`.
- For `qwen-audio-4-asr-streaming`, set `format` and the audio's actual
  `sample_rate` in Hz. You can update `input.context` with `continue-task`
  while streaming. Set `intermediate_result_enabled` for live previews.
  Save `payload.output.sentence.text` when `sentence_end` is true. Final
  sentences can include `language` and, with invitation-only speaker
  diarization, `speaker_id`. Diarization and disfluency removal cannot
  run together. With disfluency removal, choose either `smooth_level`
  or `smooth_prompt` to control how the transcript is edited.
  Wait for `task-finished` after sending `finish-task`. Pass its cumulative
  `payload.usage.duration` once as `costHints.durationSeconds`. Only audio
  through the last detected sentence is billed, rounded to the nearest
  second. Context and output tokens are free.

See Alibaba Cloud's
[Fun-ASR-Realtime WebSocket API](https://www.alibabacloud.com/help/en/model-studio/fun-asr-realtime-websocket-api),
[Qwen-Audio-ASR-Message client events](https://www.alibabacloud.com/help/en/model-studio/qwen-asr-message-client-events),
and [Qwen-Audio-ASR-Streaming WebSocket API](https://www.alibabacloud.com/help/en/model-studio/qwen-audio-asr-streaming-websocket-api)
for client/server events and audio format limits.

## Realtime WebSocket transport

`@apicity/alibaba/realtime` also exports `connectAlibabaRealtime` and
`alibabaRealtimeURL`, a WebSocket transport for DashScope's realtime voice
chat socket (`/api-ws/v1/realtime`, Qwen-Audio-Realtime) built on `ws`. The
model is the socket's `model` query parameter, passed as `params.model`.
It sends your API key in an `Authorization: Bearer` header, so run it on
the server. The factory leaf `alibaba.ws.apiWs.v1.realtime(options)`
lazy-loads `./realtime` the same way.

```typescript
import { connectAlibabaRealtime } from "@apicity/alibaba/realtime";

const connection = await connectAlibabaRealtime({
  apiKey: process.env.DASHSCOPE_API_KEY!,
  params: { model: "qwen-audio-3.0-realtime-plus" },
  onEvent: (event) => {
    if (event.type === "response.audio.delta") {
      // event.delta: base64 24 kHz 16-bit mono PCM
    }
    if (event.type === "response.done") {
      console.log(event.response?.usage);
    }
  },
});

// After session.created: configure the session (push-to-talk here).
connection.send({
  type: "session.update",
  session: { voice: "longanqian", turn_detection: null },
});

// Stream 16 kHz 16-bit mono PCM chunks with connection.sendAudio(chunk),
// then commit the turn and ask for the reply:
connection.send({ type: "input_audio_buffer.commit" });
connection.send({ type: "response.create" });

// When response.done arrives:
connection.close();
await connection.closed;
```

- `baseURL` maps an `http(s)://` API origin to
  `ws(s)://<host>/api-ws/v1/realtime?model=<id>`; a `ws(s)://` URL with an
  explicit path is used as given, with `model` set in its query.
- A refused key rejects the handshake with `AlibabaError` (HTTP 401,
  `InvalidApiKey`). An unknown model opens the socket, then the server
  sends a DashScope error frame and drops it: `onError` receives an
  `AlibabaError` with that frame's `code` (`InvalidParameter`).
- `sendAudio(chunk)` sends `input_audio_buffer.append` with the chunk in
  base64. Each completed `response.done` states the billed text and audio
  tokens in `response.usage`.

See Alibaba Cloud's
[Qwen-Audio-Realtime WebSocket access](https://www.alibabacloud.com/help/en/model-studio/audio-realtime-websocket-access)
docs for client and server events, voices and turn detection.

## Live WebSocket transport

`@apicity/alibaba/realtime` also exports `connectAlibabaLive` and
`alibabaLiveURL`, a WebSocket transport for full-duplex voice chat with
`qwen-audio-4-live` (`/api-ws/v1/live`). The model listens while it speaks
and decides when to answer, so there is no commit and no
`response.create`. The factory leaf `alibaba.ws.apiWs.v1.live(options)`
lazy-loads `./realtime` the same way.

Model Studio serves this socket on your workspace's own host only, so
`baseURL` is required and names it. The shared `dashscope` hosts, the
factory default included, fail with an `AlibabaError` (400) before any
connection. The workspace ID is in the Model Studio console.

```typescript
import { connectAlibabaLive } from "@apicity/alibaba/realtime";

const workspaceId = process.env.DASHSCOPE_WORKSPACE_ID!;
const connection = await connectAlibabaLive({
  apiKey: process.env.DASHSCOPE_API_KEY!,
  // Singapore: ap-southeast-1 in place of cn-beijing
  baseURL: `https://${workspaceId}.cn-beijing.maas.aliyuncs.com`,
  params: { model: "qwen-audio-4-live" },
  onEvent: (event) => {
    if (event.type === "session.output_audio.delta") {
      // event.delta: base64 24 kHz 16-bit mono PCM
    }
    if (event.type === "session.closed") {
      console.log(event.usage?.active_seconds);
      connection.close();
    }
  },
});

connection.send({
  type: "session.update",
  event_id: "evt_update",
  session: { model: "beta", delegation: { type: "none" } },
});

// After session.updated: stream 16 kHz 16-bit mono PCM, silence included,
// with connection.sendAudio(chunk). To end the session and its billing:
connection.send({ type: "session.close", event_id: "evt_close" });
await connection.closed;
```

- **An open session bills every second**, silence and a muted microphone
  included, at an active rate or a lower standby rate. Send
  `session.close`, read `usage.active_seconds` and `usage.paused_seconds`
  from `session.closed`, then call `close()`: the server can keep the
  socket open after it.
- `session.model` is `beta` (the default) or `alpha`. The built-in voices
  require `beta`. `delegation.type` is required: `none`, `client` or
  `responses`, which also bills the backend model's tokens.
- `input` (history), `wake_policy` and `idle_timeout_s` (standby) are
  accepted in the first `session.update` only.
- A refused key rejects the handshake with `AlibabaError` (HTTP 401,
  `InvalidApiKey`). An unknown model opens the socket, then `onError`
  receives an `AlibabaError` with the code `InvalidParameter`.

See Alibaba Cloud's
[Qwen-Audio-Live WebSocket access](https://www.alibabacloud.com/help/en/model-studio/qwen-audio-live-websocket-access)
docs for client and server events, delegation and standby.

## API Reference

12 endpoints across 5 groups. Each method mirrors an upstream URL path.

### apiWs

<details>
<summary><code>WS</code> <b><code>alibaba.apiWs.v1.inference</code></b></summary>

<code>WS wss://dashscope.aliyuncs.com/api-ws/v1/inference</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://www.alibabacloud.com/help/en/model-studio/fun-asr-realtime-websocket-api)

```typescript
const res = await alibaba.ws.apiWs.v1.inference({ /* ... */ });
```

Source: [`packages/provider/alibaba/src/alibaba.ts`](src/alibaba.ts)

</details>

<details>
<summary><code>WS</code> <b><code>alibaba.apiWs.v1.live</code></b></summary>

<code>WS wss://{WorkspaceId}.cn-beijing.maas.aliyuncs.com/api-ws/v1/live</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://www.alibabacloud.com/help/en/model-studio/qwen-audio-live-websocket-access)

```typescript
const res = await alibaba.ws.apiWs.v1.live({ /* ... */ });
```

Source: [`packages/provider/alibaba/src/alibaba.ts`](src/alibaba.ts)

</details>

<details>
<summary><code>WS</code> <b><code>alibaba.apiWs.v1.realtime</code></b></summary>

<code>WS wss://dashscope.aliyuncs.com/api-ws/v1/realtime</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://www.alibabacloud.com/help/en/model-studio/audio-realtime-websocket-access)

```typescript
const res = await alibaba.ws.apiWs.v1.realtime({ /* ... */ });
```

Source: [`packages/provider/alibaba/src/alibaba.ts`](src/alibaba.ts)

</details>

### compatibleMode

<details>
<summary><code>GET</code> <b><code>alibaba.compatibleMode.v1.models</code></b></summary>

<code>GET https://dashscope.aliyuncs.com/compatible-mode/v1/models</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://help.aliyun.com/zh/model-studio)

```typescript
const res = await alibaba.get.compatibleMode.v1.models();
```

Source: [`packages/provider/alibaba/src/alibaba.ts`](src/alibaba.ts)

</details>

<details>
<summary><code>POST</code> <b><code>alibaba.compatibleMode.v1.chat.completions</code></b></summary>

<code>POST https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://help.aliyun.com/zh/model-studio)

```typescript
const res = await alibaba.post.compatibleMode.v1.chat.completions({ /* ... */ });
```

Source: [`packages/provider/alibaba/src/alibaba.ts`](src/alibaba.ts)

</details>

### services

<details>
<summary><code>POST</code> <b><code>alibaba.api.v1.services.aigc.imageGeneration.generation</code></b></summary>

<code>POST https://dashscope.aliyuncs.com/api/v1/services/aigc/image-generation/generation</code>

Cost tier: <code>expensive</code>

```typescript
const res = await alibaba.post.api.v1.services.aigc.imageGeneration.generation({ /* ... */ });
```

Source: [`packages/provider/alibaba/src/alibaba.ts`](src/alibaba.ts)

</details>

<details>
<summary><code>POST</code> <b><code>alibaba.api.v1.services.aigc.multimodalGeneration.generation</code></b></summary>

<code>POST https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://www.alibabacloud.com/help/en/model-studio/qwen-image-edit)

```typescript
const res = await alibaba.post.api.v1.services.aigc.multimodalGeneration.generation({ /* ... */ });
```

Source: [`packages/provider/alibaba/src/alibaba.ts`](src/alibaba.ts)

</details>

<details>
<summary><code>POST</code> <b><code>alibaba.api.v1.services.aigc.videoGeneration.videoSynthesis</code></b></summary>

<code>POST https://dashscope.aliyuncs.com/api/v1/services/aigc/video-generation/video-synthesis</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://help.aliyun.com/zh/model-studio)

```typescript
const res = await alibaba.post.api.v1.services.aigc.videoGeneration.videoSynthesis({ /* ... */ });
```

Source: [`packages/provider/alibaba/src/alibaba.ts`](src/alibaba.ts)

</details>

<details>
<summary><code>POST</code> <b><code>alibaba.api.v1.services.audio.tts.customization</code></b></summary>

<code>POST https://dashscope.aliyuncs.com/api/v1/services/audio/tts/customization</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://www.alibabacloud.com/help/en/model-studio/voice-clone-design-http-api)

```typescript
const res = await alibaba.post.api.v1.services.audio.tts.customization({ /* ... */ });
```

Source: [`packages/provider/alibaba/src/alibaba.ts`](src/alibaba.ts)

</details>

<details>
<summary><code>POST</code> <b><code>alibaba.api.v1.services.audio.tts.speechSynthesizer</code></b></summary>

<code>POST https://dashscope.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://www.alibabacloud.com/help/en/model-studio/qwen-audio-tts-http-api)

```typescript
const res = await alibaba.post.api.v1.services.audio.tts.speechSynthesizer({ /* ... */ });
```

Source: [`packages/provider/alibaba/src/alibaba.ts`](src/alibaba.ts)

</details>

### tasks

<details>
<summary><code>GET</code> <b><code>alibaba.api.v1.tasks</code></b></summary>

<code>GET https://dashscope.aliyuncs.com/api/v1/tasks/{taskId}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://help.aliyun.com/zh/model-studio)

```typescript
const res = await alibaba.get.api.v1.tasks("task_id");
```

Source: [`packages/provider/alibaba/src/alibaba.ts`](src/alibaba.ts)

</details>

### uploads

<details>
<summary><code>GET</code> <b><code>alibaba.api.v1.uploads</code></b></summary>

<code>GET https://dashscope.aliyuncs.com/api/v1/uploads</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://help.aliyun.com/zh/model-studio)

```typescript
const res = await alibaba.get.api.v1.uploads({ /* ... */ });
```

Source: [`packages/provider/alibaba/src/alibaba.ts`](src/alibaba.ts)

</details>

## Middleware

```typescript
import { createAlibaba, withRetry } from "@apicity/alibaba";

const alibaba = createAlibaba({ apiKey: process.env.ALIBABA_API_KEY! });
const getTask = withRetry(alibaba.get.api.v1.tasks, { retries: 3 });
```

Part of the [apicity](https://github.com/justintanner/apicity) monorepo.

## License

MIT — see [LICENSE](LICENSE).
