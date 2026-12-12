# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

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

- `v1.speechToText` now sends the string lists `secondary_language_codes`,
  `keyterms`, and list forms of `entity_detection` and `entity_redaction` as
  one repeated multipart field per item, as ElevenLabs' own SDK does. They were
  sent as a single JSON string (`'["a","b"]'`), which upstream reads as one
  bracketed value. `additional_formats`, a list of objects, stays one JSON
  field (ac-fg1rck).

## [0.1.0] - 2026-05-16

### Added

- Initial release.
