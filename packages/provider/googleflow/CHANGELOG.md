# @apicity/google

## [Unreleased]

### Fixed

- Finished and failed requests now remove their abort listener from the caller's `AbortSignal` in `finally`. Before, `attachAbortHandler` registered an anonymous listener that was never detached, so reusing one long-lived `AbortSignal` accumulated one listener and `AbortController` closure per call (ac-nr4d2c).

- Requests whose raw address path contains a `.` or `..` segment (including percent-encoded `%2e` / `%2E` forms) are now refused before `fetch` resolves them, so an id of `.` or `..` cannot move a call onto another resource (ac-pa5rn5).

- An error no longer quotes a credential that has a line break or NUL character inside, such as an API key read from a file with two lines. Node's `fetch` quotes such a header value, and this package copied its text. The request is now refused before `fetch` sees it, with an error that names the header only (ac-xe33p6).

- `v1.videos.upscale` (`GoogleFlowVideosUpscaleRequestSchema`) now accepts `resolution: "720p"` alongside `"1080p"` and `"4K"`, and `v1.videos` (`GoogleFlowVideosRequestSchema`) now declares `returnSilentVideos` on all seven model branches (re-read 2026-12-09) (ac-igkhq3).

- `v1.videos.extend` (`GoogleFlowVideosExtendRequestSchema`) now accepts `omni-flash-1.2` (and versioned `omni-flash-*` aliases), the only model that extends since Google removed Veo video extension on 2026-11-18, and refuses `veo-3.1-fast`, `veo-3.1-quality`, `veo-3.1-lite`, `veo-3.1-lite-low-priority`, and versioned `veo-*` aliases (`omni-flash` stays refused) — every one of which useapi.net already refused with HTTP 400 at zero cost (re-verified live 2026-12-08), so this is a non-breaking fix. It declares `duration` (3 to 10 s), `resolution` (`360p` or `720p`), `referenceImage_1..3`, `character_1..3`, `referenceAudio_1..3`, and `returnSilentVideos`, and no longer declares `seed` (still passes through) (ac-fvgduo).

### Changed

- `GoogleFlowVideosRequestSchema` routes a request with no `model` to the `veo-3.1-lite` branch, the model upstream runs by default since Google retired Veo 3.1 Fast in Flow on 2026-12-05 (useapi.net, re-read 2026-12-09); the `veo-3.1-fast` branch, which took the omitted model before, now requires it. The parsed body still carries no `model`, and both branches accept the same fields. The `veo-3.1-fast`, `veo-3.1-quality` and `omni-flash` branches stay, because upstream still takes the ids: it runs `veo-3.1-fast` as Veo 3.1 Lite (10 credits, was 20), `veo-3.1-quality` as an 8 s Omni 1.2 Flash generation (24 credits, was 100) and `omni-flash` as Omni 1.2 Flash (24 credits for the 8 s 720p default, was 12). The `omni-flash` `resolution` description says 360p costs a third of the 720p credits (was about half) (ac-w03y60).

### Added

- `v1.images` (`GoogleFlowImagesRequestSchema`) accepts `aspectRatio` `8:1`, `4:1`, `21:9`, `3:2`, `5:4`, `4:5`, `2:3`, `1:4` and `1:8` (useapi.net, docs dated 2026-12-19) on `nano-banana-3` and `nano-banana-2` (and the deprecated `nano-banana` alias), and refuses them on `nano-banana-2-lite`, `nano-banana-pro`, `imagen-4` and an omitted model (the default, nano-banana-2-lite); `16:9`, `4:3`, `1:1`, `3:4` and `9:16` still work on every model (ac-cnwxht).

- Support `nano-banana-3` (Nano Banana 3, added upstream 2026-12-08) on `POST v1.images` (`GoogleFlowImagesRequestSchema`), with the fields it brings: `resolution` (`1k` default, `2k`), `thinkingLevel` (`low`, `medium` default on nano-banana-3, `high`; also nano-banana-2) and `reference_11..14`. The schema refuses `resolution` and `reference_11..14` on every other listed model and `thinkingLevel` on `nano-banana-2-lite`, `nano-banana-pro`, `imagen-4` and an omitted model (the default, nano-banana-2-lite); unlisted well-formed `nano-banana-*` aliases are left to upstream. `2k` and the non-default thinking levels need Google AI Plus or higher, which only upstream can check (ac-fi1oz2).

- Support `omni-flash-1.2` (Gemini Omni 1.2 Flash) on `POST v1.videos` (`GoogleFlowVideosRequestSchema`): 3–15 s integer durations (3–10 s in start+end frame `I2V-FL` mode, default 8 s), closed `landscape`/`portrait` aspect ratio, `360p`/`720p` resolution (default `720p`), up to 10 `referenceImage_*` / `character_*` slots, `referenceAudio_1..5`, V2V edit via `referenceVideo_1` with `startFrameIndex_1` (`0–359`) and `endFrameIndex_1` (`1–360`) on a 24 fps timeline, and `returnSilentVideos` (ac-5kldja).

## 0.2.5

- Initial Google Gemini express-mode provider with generateContent support.
