# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Continue a multi-turn edit by passing `data[0].encrypted_edit_state` from `v1.images.edits` or `v1.images.generations` back to `v1.images.edits` with the matching image first. The multipart field accepts up to 33,555,456 characters. Request one PNG, JPEG or WebP per turn without streaming, partial images, masks or markup. Follow-up edits use additional input tokens (ac-p2vf6u).

- GPT-Live-1.2 on `post.v1.live.sessions` and `ws.v1.live.sessions`: `OpenAiLiveModelSchema` lists `gpt-live-1.2` (live camera input from an H.264 video section in the WebRTC offer), the Live session config adds `speech_eagerness` (exports `OpenAiLiveSpeechEagernessSchema` and `OpenAiLiveSpeechEagerness`), and `OpenAiLiveResponsesDelegationConfigSchema` adds `include_input_audio` (ac-wwutzx).

- Export `OpenAiResponseReasoningEffortSchema` / `OpenAiResponseReasoningEffort` and widen `OpenAiResponseReasoningSchema.effort` (used by `v1.responses`, `v1.responses.inputTokens`, and `OpenAiResponseResponseReasoning`) from `"low" | "medium" | "high"` to OpenAI's documented Responses API enum `"none" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max"` (read 2026-12-13; `gpt-6.3-astra` supports `low`, `medium`, `high`, `xhigh`, and `max`) (ac-r1mtqc).

- Add `ws.v1.live.sessions` (`WS wss://api.openai.com/v1/live/sessions`, GPT-Live primary WebSocket) with `.schema` `OpenAiLiveSessionStartEventSchema`, and `connectOpenAiLive` / `openAiLiveSessionsURL` on `@apicity/openai/realtime`. Exports `OpenAiLiveAudioFormatSchema`, `OpenAiLiveWebSocketSessionConfigSchema` (no `wake_policy` or `idle_timeout_s`; adds `audio.format`), the client event types (`OpenAiLiveClientEvent` and its members), `OpenAiLiveServerEvent`, `OpenAiLiveSessionUsage`, `OpenAiLiveConnection`, `OpenAiLiveSessionOptions`, `OpenAiLiveConnectOptions`, and the `OpenAiWsNamespace` tree on `OpenAiProvider.ws`. `onClose` receives the close code and reason.

- Add `post.v1.live.sessions` (`POST /v1/live/sessions`, GPT-Live): create a WebRTC session from an SDP offer (`transport: { type: "webrtc", sdp }`) or place an outbound SIP call (`transport: { type: "sip", destination, trunk }`) for `gpt-live-1` or `gpt-live-1.1`, resolving to `OpenAiLiveSessionCreateResponse` (`session.id`, and the SDP answer for WebRTC). Exports `OpenAiLiveSessionCreateRequestSchema`, `OpenAiLiveSessionConfigSchema`, `OpenAiLiveModelSchema` (listed ids plus a versioned GPT-Live alias), the delegation, tool, initial-item, trigger and transport schemas, their types, and `OpenAiPostV1LiveNamespace`. A WebRTC create bills 15 seconds of voice at initialization (ac-e8i0a0).

- Accept `OpenAiResponseReasoningItem` (`type: "reasoning"`, carrying `encrypted_content`) in `v1.responses`, `v1.responses.compact`, and `v1.responses.inputTokens` `input` arrays, and export `OpenAiResponseReasoningItemSchema`, `OpenAiResponseReasoningSummaryTextSchema`, and `OpenAiResponseReasoningTextSchema` from `@apicity/openai/zod`, widening `OpenAiResponseInputItemSchema` while keeping a single unified `type: "reasoning"` shape on `OpenAiResponseInputItemsResponse.data` and `OpenAiResponseCompactResponse.output`. Includes a recorded stateless (`store: false`) two-turn `gpt-5.6-luna` round trip sending Turn 1's reasoning item back with `encrypted_content` (ac-05m30h).
- Type the `v1.responses` response fields that gpt-5.6-sol and gpt-6-astra return and the closed `OpenAiResponseResponse` hid: `access_programs` (`OpenAiResponseAccessPrograms`), `image` (`OpenAiResponseImageOptions`), `input_transformations` (`OpenAiResponseInputTransformation[]`), `moderation` (`OpenAiResponseModeration`), `tool_usage` (`OpenAiResponseToolUsage`), `prompt_cache_retention`, the echoed `reasoning.context` and `reasoning.mode` (`OpenAiResponseResponseReasoning`), and the message `phase`; `OpenAiTranscribeResponse` gains `languages` (`OpenAiTranscriptionLanguage[]`). Shapes follow the API reference (read 2026-11-25); every key appeared on the 210 `v1.responses` calls (204 gpt-5.6-sol, 6 gpt-6-astra) or the 12 gpt-transcribe calls of the videobook capture corpus (HAR learning pass 2). All are optional and additive (ac-14k4jm).
- Type the transcription `usage` (`v1.audio.transcriptions`): `OpenAiTranscribeResponse.usage` is `OpenAiTranscriptionUsage`, either `OpenAiTranscriptionTokenUsage` (`type: "tokens"`, as the committed `gpt-4o-mini-transcribe` recordings return) or `OpenAiTranscriptionDurationUsage` (`type: "duration"`, `seconds`), which all 12 `gpt-transcribe` calls in the videobook capture corpus returned (capture `2026-10-29T16-18-19.604Z-86300472-7129-4adf-ba7e-c30f74e3a26c`, HAR learning pass 2, ac-11lqw3).
- `v1.images.generations` and `v1.images.edits` support GPT Image 2.6 (`gpt-image-2.6-sunburst` and `gpt-image-2.6-flare`): exported `OpenAiImageComplexitySchema` / `OpenAiImageComplexity` (`"low" | "medium" | "high"`, default `"high"` upstream), optional `frame_count`, `frame_duration_ms`, `safety_identifier`, `"gif"` output format (`"svg"` on `generations` too), and `markup` / `moderation` forwarding on `v1.images.edits`, plus extended image usage/response metadata fields and a recorded `gpt-image-2.6-flare` generation (824 output tokens, ~$0.0248 USD) alongside a free unknown-model 404 read (ac-xbnboo).

### Changed

- **Breaking:** `OpenAiResponseCompactResponse.output` can contain an `OpenAiResponseCompactionItem`. Callers that exhaustively handle compact output must add a `"compaction"` case. Narrow on `item.type` to read its opaque `encrypted_content` (ac-3o32zx).
- **Breaking:** `OpenAiResponseOutputItem` gains `OpenAiResponseReasoningItem` (`type: "reasoning"`: `id`, `summary`, and optional `content`, `encrypted_content` and `status`), so `v1.responses` output, the input-items list `data` and the compact `output` type the reasoning items the API already returns. There is no runtime change. The committed o4-mini recording holds one, and 205 of the 210 `v1.responses` calls in the videobook capture corpus held 230 (204 of 204 on gpt-5.6-sol), each with `encrypted_content` and none with `status`. Code that treated the union as four kinds stops compiling: a `switch (item.type)` that ends in a `never` check, a final `else` that assumes `file_search_call`, a table keyed by `OpenAiResponseOutputItem["type"]`, an assignment to your own union of the four item types, and `item.status` read before narrowing (now possibly `undefined`). Each of those already mishandled a reasoning item at runtime. Migration: add a `"reasoning"` case or a `default` branch, and narrow on `item.type` before reading `status`. The API documents more item kinds than apicity models, so keep the `default` branch (ac-puf914).

### Fixed

- Declare `ws` `^8.23.4` (was `^8.23.2`). 8.23.4 is the first release that fixes two high advisories: GHSA-8862-65x6-997w (decompression goes on after the payload limit is exceeded) and GHSA-25qv-j4h4-x525 (many tiny buffered chunks block the event loop). If your lockfile holds an older `ws` 8.x, update it to 8.23.4 or later. Exports and types are unchanged. The `ws` client is also stricter while it connects: it now fails on a 1xx answer other than 101 and on an invalid `permessage-deflate` answer (ac-nzpsod).

- Declare `ws` `^8.23.2` (was `^8.23.0`). 8.23.2 is the first release that fixes GHSA-rx28-c24h-x234 (high), a memory exhaustion through fragmented messages. If your lockfile holds an older `ws` 8.x, update it to 8.23.2 or later. Exports, types and behaviour are unchanged (ac-lqj7lj).

- `v1.images.edits` sends arrays as ordered `image[]` multipart fields, fixing the HTTP 400 `duplicate_parameter` error for multiple inputs. A single file still uses `image` (ac-p2vf6u).

- Finished and failed requests now remove their abort listener from the caller's `AbortSignal` in `finally`. Before, `attachAbortHandler` registered an anonymous listener that was never detached, so reusing one long-lived `AbortSignal` accumulated one listener and `AbortController` closure per call (ac-nr4d2c).

- Requests whose raw address path contains a `.` or `..` segment (including percent-encoded `%2e` / `%2E` forms) are now refused before `fetch` resolves them, so an id of `.` or `..` cannot move a call onto another resource (ac-pa5rn5).

- An error no longer quotes a credential that has a line break or NUL character inside, such as an API key read from a file with two lines. Node's `fetch` quotes such a header value, and this package copied its text. The request is now refused before `fetch` sees it, with an error that names the header only (ac-xe33p6).

- Declare `ws` `^8.23.0` (was `^8.21.0`). 8.23.0 is the first release that
  fixes GHSA-37g9-w4hg-h9qr (CVE-2026-140009, high), a memory exhaustion
  through unbounded automatic pong responses. A consumer whose lockfile
  already held an older `ws` 8.x now has to move to 8.23.0 or later.
  Exports, types and behaviour are unchanged (ac-liij0a).

- `v1.images.edits` accepts `quality` `xhigh` and `max`, which
  gpt-image-2.5-sunburst and gpt-image-2.5-flare add, and any `WIDTHxHEIGHT`
  size, which gpt-image-2 and the 2.5 models take (for example `2048x2048`,
  `2048x1152` or `3840x2160`). `OpenAiImageEditRequestSchema` closed both
  fields, so `apicity describe` and `.schema.safeParse` refused documented
  edit requests. The known sizes stay listed beside the `WIDTHxHEIGHT`
  grammar; OpenAI applies the per-model size rules (ac-r8riqc).

## [0.1.0] - 2026-05-16

### Added

- Initial release.
