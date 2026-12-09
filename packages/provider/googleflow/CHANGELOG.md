# @apicity/google

## [Unreleased]

### Fixed

- `v1.videos.upscale` (`GoogleFlowVideosUpscaleRequestSchema`) now accepts `resolution: "720p"` alongside `"1080p"` and `"4K"`, and `v1.videos` (`GoogleFlowVideosRequestSchema`) now declares `returnSilentVideos` on all seven model branches (re-read 2026-12-09) (ac-igkhq3).

- `v1.videos.extend` (`GoogleFlowVideosExtendRequestSchema`) now accepts `omni-flash-1.2` (and versioned `omni-flash-*` aliases), the only model that extends since Google removed Veo video extension on 2026-11-18, and refuses `veo-3.1-fast`, `veo-3.1-quality`, `veo-3.1-lite`, `veo-3.1-lite-low-priority`, and versioned `veo-*` aliases (`omni-flash` stays refused) — every one of which useapi.net already refused with HTTP 400 at zero cost (re-verified live 2026-12-08), so this is a non-breaking fix. It declares `duration` (3 to 10 s), `resolution` (`360p` or `720p`), `referenceImage_1..3`, `character_1..3`, `referenceAudio_1..3`, and `returnSilentVideos`, and no longer declares `seed` (still passes through) (ac-fvgduo).

### Changed

- `GoogleFlowVideosRequestSchema` routes a request with no `model` to the `veo-3.1-lite` branch, the model upstream runs by default since Google retired Veo 3.1 Fast in Flow on 2026-12-05 (useapi.net, re-read 2026-12-09); the `veo-3.1-fast` branch, which took the omitted model before, now requires it. The parsed body still carries no `model`, and both branches accept the same fields. The `veo-3.1-fast`, `veo-3.1-quality` and `omni-flash` branches stay, because upstream still takes the ids: it runs `veo-3.1-fast` as Veo 3.1 Lite (10 credits, was 20), `veo-3.1-quality` as an 8 s Omni 1.2 Flash generation (24 credits, was 100) and `omni-flash` as Omni 1.2 Flash (24 credits for the 8 s 720p default, was 12). The `omni-flash` `resolution` description says 360p costs a third of the 720p credits (was about half) (ac-w03y60).

### Added

- Support `omni-flash-1.2` (Gemini Omni 1.2 Flash) on `POST v1.videos` (`GoogleFlowVideosRequestSchema`): 3–15 s integer durations (3–10 s in start+end frame `I2V-FL` mode, default 8 s), closed `landscape`/`portrait` aspect ratio, `360p`/`720p` resolution (default `720p`), up to 10 `referenceImage_*` / `character_*` slots, `referenceAudio_1..5`, V2V edit via `referenceVideo_1` with `startFrameIndex_1` (`0–359`) and `endFrameIndex_1` (`1–360`) on a 24 fps timeline, and `returnSilentVideos` (ac-5kldja).

## 0.2.5

- Initial Google Gemini express-mode provider with generateContent support.
