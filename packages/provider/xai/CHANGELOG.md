# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- `ws.v1.stt` (`WS wss://api.x.ai/v1/stt`, `.schema`
  `XaiSttStreamingParamsSchema`), plus `connectXaiStt` and `xaiSttURL` on
  `@apicity/xai/realtime`, add server-side streaming speech-to-text for
  `grok-voice-transcribe-2.0` (`ws`-backed `Authorization: Bearer` transport;
  the main entry lazy-loads `./realtime` so it never imports `ws`). Exports
  `XaiSttModelSchema`, `XaiSttStreamingEncodingSchema`,
  `XaiSttStreamingParamsSchema`, `XaiSttStreamingClientEvent`,
  `XaiSttStreamingServerEvent`, `XaiSttStreamingSessionOptions`,
  `XaiSttStreamingConnectOptions`, `XaiSttStreamingConnection`, and
  `XaiSttStreamingMethod`. Covers all 16 documented query parameters and
  refines live-verified constraints (`opus` mono-only, `multichannel`
  requiring `channels >= 2`, `format: true` requiring non-empty `language`).
  Both a live `dialog-16k-mono.wav` streaming session (`transcript.created` →
  `transcript.partial` → `transcript.done`, 5.952 s) and a 404 unknown-model
  handshake are committed as local `WebSocketServer` replay transcripts
  (ac-qfpb1w).

- `post.v1.stt` (`XaiSttRequestSchema`, `XaiSttResponse`, `XaiSttWord`, and new
  `XaiSttChannel`) now supports xAI's documented `grok-voice-transcribe-2.0`
  REST speech-to-text fields (re-verified 2026-12-11 against
  https://docs.x.ai/developers/model-capabilities/audio/speech-to-text.md and
  https://docs.x.ai/developers/rest-api-reference/inference/voice.md): optional
  server-side `url` (either `file` or `url` is required), `model` (default
  `"grok-voice-transcribe-2.0"`, exported as `XAI_GROK_VOICE_TRANSCRIBE_2_0`),
  `audio_format`, `sample_rate`, `format`, `multichannel`, `channels`,
  `diarize`, repeated `keyterm` (up to 100 terms of up to 50 chars),
  `filler_words`, `vad_threshold`, repeated `redact` (string or string array),
  and `show_redacted_text`. Multipart serialization appends option fields
  before `file` as required by xAI. Response types add optional `speaker` and
  `redacted_text` on `XaiSttWord` and `channels` on `XaiSttResponse`
  (ac-f0ks3u).

- `v1.videos.generations` takes the `21:9` and `5:2` aspect ratios (so does
  the `imageToVideo` leaf) and the optional `generate_audio` (boolean),
  `output: { upload_url }` and `user` fields. The REST reference and the
  video overview list the nine ratios for all three video models, and a free
  422 probe on 2026-11-01 had xAI's request parser list the same nine.
  `generate_audio: false` requests a silent clip, per the video generation
  guide's Audio section; the REST reference lists `output` and `user`. The
  three fields are docs-only (no probe), and `@apicity/cost` rates are
  unchanged (ac-zjpet9).

- `v1.videos.generations` takes grok-imagine-video-1.5's pinned frames:
  `last_frame` (a URL, data URI or `{ file_id }`), its
  `last_frame_file_id` alias (sent as `last_frame: { file_id }`), and up to
  4 `keyframes` of `{ image, timestamp_s }` (type `XaiVideoKeyframe`). Each
  `timestamp_s` must be greater than 0 and less than `duration` (8 when
  omitted), and two keyframes in the same 1/3-second slot are refused.
  Reference images go up to 14 per request on the 1.5 family. xAI's
  reference-to-video doc (read 2026-11-01) documents all of it. The schema
  and the pre-fetch guard check every rule through the same helper
  (ac-dlb6li).

- `v1.videos.generations` (and the 1.5 `imageToVideo` leaf) take
  `resolution: "1080p"`. xAI documents it for grok-imagine-video-1.5 text
  and image to video and for 1.5-lite, and a free 422 probe on 2026-10-31
  had the request parser list exactly `480p`, `720p` and `1080p`. The
  server applies the per-model limits: grok-imagine-video and
  reference-to-video go up to 720p (ac-nw0cw3).

- `v1.images.generations` and `v1.images.edits` take
  grok-imagine-image-2.0's request fields:
  - `quality` (`low`, `medium` or `auto`, 2.0 only);
  - `resolution: "1.5k"`;
  - the `21:9` and `5:2` aspect ratios;
  - up to five edit sources in `images` or `image_file_ids` (was three).

  Free 422 probes on 2026-10-31 listed each value from xAI's request
  parser. The parser also takes `quality: "high"`, which the docs do not
  list, so the schema leaves it out (ac-k9mqsp).

- Added `get.v1.images(requestId)`, `GET https://api.x.ai/v1/images/{request_id}`,
  which polls a deferred image generation: HTTP 202 while pending, 200 with
  `data` when done or with an `error` body when it failed
  (`XaiImageDeferredResult`). `post.v1.images.generations` takes the matching
  `deferred` flag, and `XaiImageResponse` carries the `request_id` a deferred
  request returns. An unknown id is an `XaiError` 404 (ac-y399sf).

- Added the `@apicity/xai/realtime` subpath export with `connectXaiRealtime`,
  an authenticated server-side Realtime WebSocket transport built on `ws`, now
  a runtime dependency (ac-j3d6ki.11). It sends the API key as an
  `Authorization: Bearer` header, connects by `model` or SIP `callId`, bounds
  the handshake with `timeout`, aborts on `signal`, and closes on malformed
  server events. A rejected handshake rejects with `XaiError` carrying the
  HTTP status and parsed body.

- Typed the `force_message` conversation item as
  `XaiRealtimeForceMessageItem` (an assistant line synthesized via TTS without
  a `response.create` round trip, with optional `interruptible`). It joins the
  new `XaiRealtimeConversationItem` union, which both the main entry's
  `XaiRealtimeConversationItemCreate` and the transport's
  `conversation.item.create` event use. `XaiRealtimeSession` now types
  `audio.output.speed` (0.7-1.5, default 1.0) and `reasoning.effort`.

### Changed

- **Breaking:** `XaiResponseOutputItem` gains `XaiResponseReasoningItem` (`type: "reasoning"`: `id`, `summary` (`XaiResponseReasoningSummaryText[]`), `status`, and optional `encrypted_content`, which xAI returns when `include` lists `"reasoning.encrypted_content"` and on every grok-4.7 response), so `v1.responses` output types the reasoning items the API already returns. There is no runtime change. The committed grok-4.6 recording leads with one. Code that treated the union as four kinds stops compiling: a `switch (item.type)` that ends in a `never` check, a final `else` that assumes `file_search_call`, a table keyed by `XaiResponseOutputItem["type"]`, and an assignment to your own union of the four item types. Reading `item.status` before narrowing still compiles, because every member has a `status`. Each of those patterns already mishandled a reasoning item at runtime. Migration: add a `"reasoning"` case or a `default` branch. The API documents more item kinds than apicity models, so keep the `default` branch (ac-50xnm8).
- `v1.videos.generations` follows xAI's current reference-to-video rules.
  On the grok-imagine-video-1.5 family and with no model, `image` or
  `image_file_id` beside references, voices, `last_frame` or `keyframes` is
  the pinned first frame, where it used to be refused as a second mode.
  grok-imagine-video and other named models outside the 1.5 family still
  refuse an image beside references, and refuse `last_frame`,
  `last_frame_file_id` and `keyframes` with "<field> requires the
  grok-imagine-video-1.5 model family". `video` or `video_file_id` still
  excludes every other mode on every model (ac-dlb6li).
- `prompt` is optional on `v1.videos.generations` whenever a frame is
  pinned (`image`, `image_file_id`, `last_frame`, `last_frame_file_id` or
  `keyframes`), and always on the `imageToVideo` leaf, which then sends no
  `prompt` key. The request types widen to `prompt?: string`; the schema
  and the pre-fetch guard still require a prompt for text-to-video and
  reference-only requests (ac-dlb6li).
- The 7-reference-image cap and the 10-second reference duration cap now
  apply to the grok-imagine-video family, the bare id and its dated
  snapshots (`isXaiGrokImagineVideoLegacyModel`), instead of the bare id
  only. A model-less request with references, `last_frame` or `keyframes`
  defaults to grok-imagine-video-1.5; other model-less requests keep the
  -preview default (ac-dlb6li).
- **Breaking:** the six paid image and video rows (`v1.images.generations`,
  `v1.images.edits`, `v1.videos.generations`,
  `v1.videos.generations.imageToVideo`, `v1.videos.edits` and
  `v1.videos.extensions`) now dispatch when `createXai` is built without
  `paygate`. `paygate: { secret }` arms the OTP gate, whose behavior is
  unchanged. An OTP passed to a provider built without `paygate` throws
  `PayGateError` `paygate-not-configured`, and an empty secret still fails
  closed. Migration: if you relied on paid calls failing closed by default,
  pass `paygate: { secret }`.

### Deprecated

- `XAI_GROK_IMAGINE_IMAGE_QUALITY` (from `@apicity/xai/zod`). xAI retired
  the `grok-imagine-image-quality` slug on 2026-11-02. The slug still
  resolves: `grok-imagine-image-2.0` serves it with `quality: "low"` and
  bills it at the 2.0 low rate, so the constant stays exported. Name
  `grok-imagine-image-2.0` and pass `quality` instead. The README's Imagine
  Files example now does that (ac-3h5kfe).

### Fixed

- Declare `ws` `^8.23.4` (was `^8.23.2`). 8.23.4 is the first release that fixes two high advisories: GHSA-8862-65x6-997w (decompression goes on after the payload limit is exceeded) and GHSA-25qv-j4h4-x525 (many tiny buffered chunks block the event loop). If your lockfile holds an older `ws` 8.x, update it to 8.23.4 or later. Exports and types are unchanged. The `ws` client is also stricter while it connects: it now fails on a 1xx answer other than 101 and on an invalid `permessage-deflate` answer (ac-nzpsod).

- Declare `ws` `^8.23.2` (was `^8.23.0`). 8.23.2 is the first release that fixes GHSA-rx28-c24h-x234 (high), a memory exhaustion through fragmented messages. If your lockfile holds an older `ws` 8.x, update it to 8.23.2 or later. Exports, types and behaviour are unchanged (ac-lqj7lj).

- Finished and failed requests now remove their abort listener from the caller's `AbortSignal` in `finally`, and leaving a stream early now closes the connection so the provider stops sending. Before, `attachAbortHandler` registered an anonymous listener that was never detached, so reusing one long-lived `AbortSignal` accumulated one listener and `AbortController` closure per call (ac-nr4d2c).

- Requests whose raw address path contains a `.` or `..` segment (including percent-encoded `%2e` / `%2E` forms) are now refused before `fetch` resolves them, so an id of `.` or `..` cannot move a call onto another resource (ac-pa5rn5).

- Once xAI returns a `request_id`, `withRetry` no longer starts a second paid video if `v1.videos.generations.imageToVideo` fails while polling. The helper retries transient reads on the same job within `maxPolls` and throws the last error after three consecutive failures or a failed final read (ac-mpd10l).

- Ids in an address are escaped. One with a slash, a question mark or a number sign in it made the call reach another address. If you escaped one yourself, pass it as it is now. This covers batches, collections, documents, models, videos and files. `v1.videos.generations.imageToVideo` also reports a start answer that has no `request_id` at once, with the status of that answer, so `withRetry` does not pay for another video. It polled `/videos/undefined` until it timed out (ac-hs6fqf).

- Pay gate: an OTP now covers everything the approved request sends. The request hash left out a member named `__proto__` and the value of a `Date` or a `URL` object, so two requests that differed only there shared one approval. A request that uses the same object twice is no longer refused as circular. The hash of plain JSON is unchanged (ac-clozuw).

- `ws.v1.realtime({ model })` now signs in on the `WebSocket` built into Node and Bun. They read headers from the second argument and the call gave them as a third one, so the connection went out without an `Authorization` header. Where a socket cannot carry a header, in browsers and Workers, the token now goes in the `xai-client-secret.<token>` subprotocol that xAI documents: pass an ephemeral `token` there. The `ws` package and React Native work as before (ac-i3xeu9).

- An error no longer quotes a credential that has a line break or NUL character inside, such as an API key read from a file with two lines. Node's `fetch` quotes such a header value, and this package copied its text. The request is now refused before `fetch` sees it, with an error that names the header only (ac-xe33p6).

- Declare `ws` `^8.23.0` (was `^8.21.0`). 8.23.0 is the first release that
  fixes GHSA-37g9-w4hg-h9qr (CVE-2026-140009, high), a memory exhaustion
  through unbounded automatic pong responses. A consumer whose lockfile
  already held an older `ws` 8.x now has to move to 8.23.0 or later.
  Exports, types and behaviour are unchanged (ac-liij0a).

- `v1.videos.generations` refuses `reference_images` and
  `reference_image_file_ids` on `grok-imagine-video-1.5-lite` and its
  snapshots. `collectXaiVideoReferenceIssues` reports an `"image-model"`
  issue on path `["model"]`, so both the schema and the pre-fetch guard
  fail the request before any billing. The lite model page lists text and
  image to video only. `isXaiGrokImagineVideo15LiteModel` names the lite
  family, so a future docs change is a one-line reversal. No probe was sent
  (ac-p5g552).

- `reference_audios` on `v1.videos.generations` refuses
  `grok-imagine-video-1.5-lite`. `isXaiGrokImagineVideo15Model` matched it
  by its `grok-imagine-video-1.5-` prefix, so the schema guard and the
  pre-fetch check let a lite request carry voices. xAI documents
  `reference_audios` on grok-imagine-video-1.5 only, and the lite model
  page lists text and image to video. The predicate now leaves lite and its
  snapshots out of the 1.5 family; 1.5, its `-preview` alias and its dated
  snapshots still pass. No probe was sent: a lite request that parses can
  generate and bill (ac-kfekq8).

- Published `.d.ts` files give every relative import an explicit `.js`
  extension, including the 2 inline `import("./x")` types, so a
  `moduleResolution: node16` or `nodenext` consumer with `skipLibCheck: false`
  no longer gets TS2835 from them (ac-0su9ax).

## [0.1.0] - 2026-05-16

### Added

- Initial release.
