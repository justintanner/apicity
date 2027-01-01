# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- Declare `ws` `^8.23.4` (was `^8.23.2`). 8.23.4 is the first release that fixes two high advisories: GHSA-8862-65x6-997w (decompression goes on after the payload limit is exceeded) and GHSA-25qv-j4h4-x525 (many tiny buffered chunks block the event loop). If your lockfile holds an older `ws` 8.x, update it to 8.23.4 or later. Exports and types are unchanged. The `ws` client is also stricter while it connects: it now fails on a 1xx answer other than 101 and on an invalid `permessage-deflate` answer (ac-nzpsod).

- Declare `ws` `^8.23.2` (was `^8.23.0`). 8.23.2 is the first release that fixes GHSA-rx28-c24h-x234 (high), a memory exhaustion through fragmented messages. If your lockfile holds an older `ws` 8.x, update it to 8.23.2 or later. Exports, types and behaviour are unchanged (ac-lqj7lj).

- Finished and failed requests now remove their abort listener from the caller's `AbortSignal` in `finally`, and leaving a stream early now closes the connection so the provider stops sending. Before, `attachAbortHandler` registered an anonymous listener that was never detached, so reusing one long-lived `AbortSignal` accumulated one listener and `AbortController` closure per call (ac-nr4d2c).

- Requests whose raw address path contains a `.` or `..` segment (including percent-encoded `%2e` / `%2E` forms) are now refused before `fetch` resolves them, so an id of `.` or `..` cannot move a call onto another resource (ac-pa5rn5).

- The multimodal generation schema reports an empty `messages` list as an error. It threw a `TypeError` instead (ac-07y8pf).

- An error no longer quotes a credential that has a line break or NUL character inside, such as an API key read from a file with two lines. Node's `fetch` quotes such a header value, and this package copied its text. The request is now refused before `fetch` sees it, with an error that names the header only (ac-xe33p6).

### Added

- Add Qwen-Audio-Live voice chat: factory leaf `ws.apiWs.v1.live` (`.schema` `AlibabaLiveParamsSchema`: the socket's `model` query) and `connectAlibabaLive` / `alibabaLiveURL` on `@apicity/alibaba/realtime`, for `qwen-audio-4-live`. `baseURL` must name a Model Studio workspace host (`https://{WorkspaceId}.cn-beijing.maas.aliyuncs.com` or `ap-southeast-1`); a missing one or a shared `dashscope` host throws an `AlibabaError` (400) before connecting. `AlibabaLiveSessionUpdateEventSchema` covers the session configuration (`session.model` `beta` or `alpha`, `delegation`, history, standby, tools), client events are typed, and `AlibabaLiveServerEvent` is one open shape keyed by `type`. `sendAudio(chunk)` sends 16 kHz mono PCM as `session.input_audio.append`. The final `usage.active_seconds` and `usage.paused_seconds` arrive in `session.closed` (ac-3idkli).

- Transcribe audio files with `qwen-audio-4-asr` on `api.v1.services.aigc.multimodalGeneration.generation`. The method has a separate signature for the speech request, `AlibabaQwenAudioAsrRequest`, which returns `AlibabaQwenAudioAsrResponse` with `text`, `sentence`, `sentences` and `usage.duration` at the top level. Image calls keep their request type, their response type and `AlibabaMultimodalGenerationRequestSchema`. The method's `.schema` now accepts both families and is still typed as the image request; parse a speech request with `AlibabaQwenAudioAsrRequestSchema`. Streaming output (`X-DashScope-SSE`) is not supported (ac-0wv0ph).

- `AlibabaSpeechSynthesizerInputSchema` adds the optional boolean `enable_llm_tn` (defaults upstream to `true`, using an LLM to read numbers and units in context at higher first-chunk latency; `false` disables LLM-based text normalization). The schema applies no model check or client-side default (ac-pd9nza).

- Stream speech to `qwen-audio-4-asr-streaming` on `ws.apiWs.v1.inference` at the source sample rate. Update context with `continue-task`, request live previews, and read the detected language on final sentences. The server reports cumulative audio seconds in `payload.usage.duration` (ac-lfvdv6).

- `api.v1.services.audio.tts.speechSynthesizer` lists `qwen-audio-4-tts`. Pass a system voice such as `longanhuan_v4`, or a voice cloned with `api.v1.services.audio.tts.customization` and `target_model: "qwen-audio-4-tts"`. `AlibabaSpeechSynthesizerInputSchema` gains four optional fields that apply to this model only: `speaker_timbre` and `speaker_prosody` (cloned voice ids), `speech_mode` (`prosody` or `similarity`, exported as `AlibabaSpeechSynthesizerSpeechMode`) and `duration` (0 to 60 s). The schema does not check them against `model` (ac-m1utoz).

- Support `happywan-prime-us`, the US (Virginia) deployment of `happywan-prime`, on `api.v1.services.aigc.videoGeneration.videoSynthesis` with every `happywan-prime` rule. It needs a `baseURL` of `https://{WorkspaceId}.us-east-1.maas.aliyuncs.com` and a key from that US workspace. Added from Alibaba's published documentation, with no recorded call (ac-0wp8pf).

- `ws.apiWs.v1.inference` accepts Qwen-Audio-ASR-Message (`qwen-audio-3.1-asr-flash-message`) on the existing inference WebSocket. The run-task `payload` is a union of the unchanged Fun-ASR-Realtime shape and `AlibabaQwenAsrMessageRunTaskPayloadSchema` (family-open model id, its documented `parameters` with `sample_rate` 16000 only, and a role-paired `input.context`); `AlibabaInferenceContinueTaskRequest` joins the client events, and server `usage` types `input_tokens`, `output_tokens` and `total_tokens` (ac-k316u1).

### Changed

- `happywan-prime` 4K output on `api.v1.services.aigc.videoGeneration.videoSynthesis` accepts `output_format` `mov`, and image-to-video accepts `ratio` `UHD` and `DCI` at 4K, as Alibaba's API reference documents since its December 2026 update (ac-0wp8pf).

- `api.v1.services.aigc.videoGeneration.videoSynthesis` accepts `wan2.7-i2v` `parameters.duration` from 2 to 15 s, as the image-to-video API reference documents (was 2 to 10). The dated snapshot `wan2.7-i2v-2026-04-25` is listed and takes every `wan2.7-i2v` rule. `wan2.7-videoedit` keeps its 10 s ceiling (ac-nkx61t).

- The `videoSynthesis` example now carries the prohibitive cost tier. The provider guide describes how to select the Token Plan origin and find the job’s credit usage (ac-vk8hof).

### Added

- Support `happywan-prime` 4K output on `api.v1.services.aigc.videoGeneration.videoSynthesis`: `parameters.resolution` `4K` (`happywan-prime` only; `output_format` `mp4` only), `parameters.dynamic_range` (`sdr`|`hdr`, HappyWan only; `hdr` needs 4K), and `parameters.ratio` `UHD` and `DCI` (4K only; not with `first_frame` or `last_frame`). `happywan` extend requires ratio `adaptive`. Alias ids stay open (ac-uqjtb0).
- Support `happywan-prime`, the fast version of `happywan`, on `api.v1.services.aigc.videoGeneration.videoSynthesis` with every `happywan` rule (ac-42ukt9).
- Support `happywan` on `api.v1.services.aigc.videoGeneration.videoSynthesis`: prompt or media, media types `first_frame`, `last_frame`, `reference_image`, `reference_video`, and `reference_audio` (up to 50/10/10), frames exclusive with reference media, duration `-1` or 2–45 s, and `reference_task_type` (`auto`|`reference`|`edit`|`extend`), `return_last_frame`, and `output_format`. Rejects `negative_prompt`, `prompt_extend`, `seed`, and `audio_setting`. Listed Wan 3.0 models keep a 20,000-character prompt and a 2–30 s duration (ac-3yqz8a).
- Add DashScope realtime voice chat: lazy-loaded factory leaf `ws.apiWs.v1.realtime` (`WS wss://dashscope.aliyuncs.com/api-ws/v1/realtime`, `.schema` `AlibabaRealtimeParamsSchema`: the socket's `model` query) and `connectAlibabaRealtime` / `alibabaRealtimeURL` on `@apicity/alibaba/realtime`, with `AlibabaQwenAudioRealtimeModelSchema` (`qwen-audio-3.0-realtime-plus`, `-flash` and the 3.1 pair, open to the family grammar), `AlibabaRealtimeSessionUpdateEventSchema`, typed client events and an open `AlibabaRealtimeServerEvent` keyed by `type`. `sendAudio(chunk)` base64-encodes 16 kHz mono PCM into `input_audio_buffer.append`; a refused key rejects the handshake (HTTP 401 `InvalidApiKey`) and an unknown model's `{ code, message }` frame reaches `onError` as an `AlibabaError` (`InvalidParameter`, 400) before the server drops the socket (ac-4jyrtz).
- Add `qwen-audio-3.1-tts-flash` to `AlibabaQwenAudioTtsModelSchema` on `post.api.v1.services.audio.tts.speechSynthesizer` (reusing the existing `services.audio.tts` synthesis and `voice-enrollment` customization endpoints; token-billed on `usage.input_tokens` and `usage.output_tokens`) (ac-fmreif).
- Add DashScope voice enrollment `post.api.v1.services.audio.tts.customization` (`POST https://dashscope.aliyuncs.com/api/v1/services/audio/tts/customization`) with `AlibabaVoiceEnrollmentRequestSchema` and `AlibabaVoiceEnrollmentInputSchema`: a discriminated union on `input.action` for `create_voice` (target model, letters-and-digits `prefix` up to 10 characters, `audio` URL or Base64 data URI or legacy `url`, `language_hints`, `max_prompt_audio_length`, `enable_preprocess`, `enable_volume_normalization`), `list_voice`, `query_voice`, `update_voice` and `delete_voice`, with a typed `AlibabaVoiceEnrollmentResponse` (ac-j2dtm1).
- Add DashScope non-real-time speech synthesis `post.api.v1.services.audio.tts.speechSynthesizer` (`POST https://dashscope.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer`) with `AlibabaSpeechSynthesizerRequestSchema`, `AlibabaSpeechSynthesizerInputSchema` and `AlibabaQwenAudioTtsModelSchema` for `qwen-audio-3.1-tts-plus` (open to the Qwen-Audio-TTS id grammar), typed `AlibabaSpeechSynthesizerResponse` (audio URL, `usage.characters`) and the `AlibabaPostApiV1AudioNamespace` / `AlibabaPostApiV1AudioTtsNamespace` scaffold (ac-jfcchc).
- Add DashScope WebSocket inference transport (`@apicity/alibaba/realtime`: `connectAlibabaInference`, `alibabaInferenceURL`) and lazy-loaded factory leaf `ws.apiWs.v1.inference` (`WS wss://dashscope.aliyuncs.com/api-ws/v1/inference`) with `AlibabaInferenceRunTaskRequestSchema`, `AlibabaFunAsrRealtimeModelSchema`, and `AlibabaFunAsrRealtimeParametersSchema` for `fun-asr-realtime` real-time speech recognition (ac-z6wrqi).
- Support `happyhorse-1.0-video-edit` on `api.v1.services.aigc.videoGeneration.videoSynthesis`, requiring a non-empty `prompt` (`<=5000` chars), 1 `video` and 0–5 `reference_image` media entries, `720P`/`1080P` resolution, `audio_setting`, `watermark`, and non-negative `seed` (rejecting unsupported `480P`, `ratio`, `duration`, `audio`, `prompt_extend`, and `negative_prompt`).
- Support `wan3.0-video` and `wan3.0-video-prime` on `api.v1.services.aigc.videoGeneration.videoSynthesis`, including optional `media` for text-to-video, `480P` resolution, `adaptive` and `21:9` aspect ratios, `-1` and `2`–`30` s durations, `audio` flag, `seed: -1`, `20000`-character prompts, and `reference_video`, `reference_audio`, `file`, and `link` media types.

## [0.1.0] - 2026-05-16

### Added

- Initial release.
