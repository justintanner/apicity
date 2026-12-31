# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- `v1.speechToText` (`POST https://api.elevenlabs.io/v1/speech-to-text`) accepts `transcript_edit` (up to 2,000 characters), `multichannel_output_style` (`separate` | `combined`), `use_speaker_library` and `infer_speaker_names`. `ElevenLabsTranscript` gains optional `edited_transcript` (`ElevenLabsTranscriptEditResult`: `ElevenLabsEditedTranscript` or `ElevenLabsTranscriptEditError`, by `kind`) and `speaker_names`, and `ElevenLabsTranscriptWord` gains optional `channel_index`. The schema describes which options upstream does not combine but does not check them. Recorded with one 5.95 s `scribe_v3` call that edits the transcript and infers speaker names, and a free 422 probe of `multichannel_output_style` (ac-cah6jl).

- `post.v1.convai.realtime.clientSecrets` (also on `v1.convai.realtime.clientSecrets`, `POST https://api.elevenlabs.io/v1/convai/realtime/client_secrets`, `.schema` `ElevenLabsCreateRealtimeClientSecretRequestSchema`), plus `connectElevenLabsRealtime` and `elevenLabsRealtimeURL` on `@apicity/elevenlabs/realtime`, add Eleven Realtime speech-to-speech (`eleven_realtime_v1_max`, `eleven_realtime_v1_mini`, `eleven_realtime_v1_1_mini`, plus future versioned aliases). Exports `ElevenLabsRealtimeModelSchema`, the client-secret request/response types, `ElevenLabsConvaiRealtimeNamespace`, and the OpenAI-compatible Realtime WebSocket client/server event and connection types (`ElevenLabsRealtimeConnectOptions`, `ElevenLabsRealtimeConnection`, `ElevenLabsRealtimeClientEvent`, `ElevenLabsRealtimeServerEvent`). `connectElevenLabsRealtime` sends `Authorization: Bearer <clientSecret>`, wraps PCM24k chunks as `input_audio_buffer.append` via `sendAudio`, maps close `4001` (`Authentication required`) to `ElevenLabsError` status `401`, and keeps `ws` isolated to the `./realtime` subpath. Polly fixtures cover the secret mint (redacted) and unknown-model 422; committed `WebSocketServer` transcripts replay the free `4001` auth refusal and one live `eleven_realtime_v1_max` turn (ac-g1k43r).

- `ws.v1.speechToText.realtime` (`WS
wss://api.elevenlabs.io/v1/speech-to-text/realtime`, `.schema`
  `ElevenLabsSpeechToTextRealtimeParamsSchema`), plus
  `connectElevenLabsSpeechToTextRealtime`,
  `elevenLabsSpeechToTextRealtimeURL` and
  `elevenLabsSpeechToTextRealtimeSampleRate` on the new
  `@apicity/elevenlabs/realtime` subpath, add server-side Scribe Realtime
  transcription (`scribe_v3_live`, `scribe_v2_realtime`). The transport uses
  `ws` and authenticates with the `xi-api-key` header. The package now depends
  on `ws`, and the main entry lazy-loads `./realtime`, so it never imports it.
  The provider `baseURL`, including a data-residency host, maps to that host's
  socket. Exports `ElevenLabsSpeechToTextRealtimeModelSchema`,
  `ElevenLabsSpeechToTextRealtimeAudioFormatSchema`, the params schema and
  types, the client and server message types, and
  `ElevenLabsSpeechToTextRealtimeConnection`,
  `ElevenLabsSpeechToTextRealtimeMethod` and `ElevenLabsWsNamespace`. The
  connection has `sendAudio` (base64 `input_audio_chunk` at the
  `audio_format` rate), `commit()` and `send()`. An `invalid_request`,
  `auth_error` or other error message followed by a close is reported through
  `onError` as an `ElevenLabsError` whose `code` is the message type and whose
  `body` holds the close code and reason. A live 2.0 s `scribe_v3_live`
  session and a free unknown-model probe (`invalid_request`, then close 1008)
  are committed as local `WebSocketServer` replay transcripts (ac-miw1y4).

### Changed

- `v1.music` (`ElevenLabsComposeMusicRequestSchema`) and its siblings (`.detailed`, `.stream`, `.plan`, `.videoToMusic`) explicitly list `"music_v2_5"` beside `"music_v1"` and `"music_v2"` in `model_id` (the versioned alias hatch still covers future `music_vN` ids), and `v1.music.upload` (`ElevenLabsMusicUploadRequestSchema`) accepts `"music_v2_5"` in `extract_composition_plan`, matching ElevenLabs' live Music API docs. Recorded with one minimal 3,000 ms `music_v2_5` call (`"Short gentle melody"`, 144,620 B MP3, `minutes_used: 0.05` = $0.0075 list rate, 80 Creator-plan credits) and a free 422 `music_v2_5_bogus` probe (ac-hmeaj4).

- `v1.speechToText` (`ElevenLabsSpeechToTextRequestSchema`) lists
  `"scribe_v3"` and `"scribe_v2_medical"` by name beside `"scribe_v1"` and
  `"scribe_v2"` (upstream's own 400 for an unknown id names all four as
  served; the versioned alias hatch still covers future `scribe_vN` ids), and
  accepts the documented scribe_v3 fields `secondary_language_codes`
  (`string[]`) and `numbers_format` (`"digits"` or `"words"`). Recorded with
  one 5.95 s `scribe_v3` transcription of `tests/fixtures/dialog.mp3` (3 plan
  credits, $0.00033 at the $0.20/hour list rate) and a free
  `invalid_model_id` probe (ac-fg1rck).

- The shared text-to-speech request schema (`ElevenLabsTextToSpeechRequestSchema`
  on `v1.textToSpeech`, `.stream`, `.withTimestamps`, and
  `.stream.withTimestamps`) now explicitly lists `"eleven_v4"` and
  `"eleven_v4_turbo"` in `ElevenLabsTextToSpeechModelIdSchema`, adds their
  100,000-character per-model limits to
  `ELEVENLABS_TEXT_TO_SPEECH_MODEL_TEXT_LIMITS` (matching live `GET /v1/models`),
  and raises the static ceiling on `text` to 100,000 characters. Omitted
  `model_id` stays capped at 10,000 characters (`eleven_multilingual_v2`) and
  previously listed models keep their own per-model caps (ac-jq64um).
- `@apicity/cost` now estimates `v1.speechToText` with `scribe_v2` or
  `scribe_v2_medical` at $0.20 per hour (was $0.22), realtime `scribe_v2_realtime`
  at $0.22 per hour (was $0.39), and `v1.forcedAlignment` at $0.20 per hour,
  matching https://elevenlabs.io/pricing/api on 2026-12-11. The request schemas
  are unchanged (ac-m0g8bm).
- The request schema shared by the four text-to-speech endpoints
  (`v1.textToSpeech.schema`, `.stream.schema`, `.withTimestamps.schema`, and
  `.stream.withTimestamps.schema` — `ElevenLabsTextToSpeechRequestSchema`) now
  caps `text` at 10000 characters when `model_id` is omitted, matching
  ElevenLabs' default model (`eleven_multilingual_v2`). Such requests parsed
  locally before and failed upstream; set `model_id` explicitly to use a model
  with a larger cap.
- The shared text-to-speech schema now describes that conditional limit so MCP
  tool metadata can surface it instead of presenting the static 40000-character
  ceiling without context.

### Fixed

- Declare `ws` `^8.23.4` (was `^8.23.2`). 8.23.4 is the first release that fixes two high advisories: GHSA-8862-65x6-997w (decompression goes on after the payload limit is exceeded) and GHSA-25qv-j4h4-x525 (many tiny buffered chunks block the event loop). If your lockfile holds an older `ws` 8.x, update it to 8.23.4 or later. Exports and types are unchanged. The `ws` client is also stricter while it connects: it now fails on a 1xx answer other than 101 and on an invalid `permessage-deflate` answer (ac-nzpsod).

- Declare `ws` `^8.23.2` (was `^8.23.0`). 8.23.2 is the first release that fixes GHSA-rx28-c24h-x234 (high), a memory exhaustion through fragmented messages. If your lockfile holds an older `ws` 8.x, update it to 8.23.2 or later. Exports, types and behaviour are unchanged (ac-lqj7lj).

- Finished and failed requests now remove their abort listener from the caller's `AbortSignal` in `finally`. Before, `attachAbortHandler` registered an anonymous listener that was never detached, so reusing one long-lived `AbortSignal` accumulated one listener and `AbortController` closure per call (ac-nr4d2c).

- Requests whose raw address path contains a `.` or `..` segment (including percent-encoded `%2e` / `%2E` forms) are now refused before `fetch` resolves them, so an id of `.` or `..` cannot move a call onto another resource (ac-pa5rn5).

- An error no longer quotes a credential that has a line break or NUL character inside, such as an API key read from a file with two lines. Node's `fetch` quotes such a header value, and this package copied its text. The request is now refused before `fetch` sees it, with an error that names the header only (ac-xe33p6).

- `v1.speechToText` now sends the string lists `secondary_language_codes`,
  `keyterms`, and list forms of `entity_detection` and `entity_redaction` as
  one repeated multipart field per item, as ElevenLabs' own SDK does. They were
  sent as a single JSON string (`'["a","b"]'`), which upstream reads as one
  bracketed value. `additional_formats`, a list of objects, stays one JSON
  field (ac-fg1rck).

## [0.1.0] - 2026-05-16

### Added

- Initial release.
