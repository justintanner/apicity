# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Price Alibaba `qwen-audio-4-live` (`WS apiWs.v1.live`, slug `qwenaudio4live`, display `Qwen Audio 4 Live`, tier `expensive`) per session second at an active and a standby rate: $0.000650 and $0.000325 in International (Singapore), $0.000424 and $0.000212 in China (Beijing) (source `https://www.alibabacloud.com/help/en/model-studio/model-pricing`, read 2027-01-01). Pass `usage.seconds` of `session.closed` as `costHints.durationSeconds` and `usage.paused_seconds` as the new optional `costHints.standbySeconds`; a standby length above the session's fails closed (ac-3idkli).

- Price fal `alibaba/qwen-image-3.5/text-to-image` (`POST alibaba.qwenImage3p5.textToImage`, slug `qwenimg3p5`, display `"Qwen Image 3.5"`, tier `expensive`) from the model card and pricing API ($0.004/unit) read 2026-12-31: $0.012 per output image up to 2,250,000 pixels (1K, including omitted `image_size` defaulting to `square_hd`) or $0.024 above that (2K) across 1–6 outputs ($0.012–$0.144); passing `image_size: null` fails closed because the model selects output dimensions automatically. The `t2i` frontier now lists fal beside WaveSpeed for `Qwen-Image-3.5` at rank 8, and the recorded `portrait_16_9` call billed `x-fal-billable-units: 3`, $0.012 (ac-hcqqdz).

- Price WaveSpeed `alibaba/qwen-audio-4/tts` at $0.035 per 1,000 billable characters of `text`. Each Han character counts twice and every other Unicode code point counts once, up to 20,000 billable characters ($0.70). The text-to-speech frontier lists WaveSpeed alongside Alibaba for `Qwen-Audio-4-TTS` (ac-q0pylt).

- Price fal `alibaba/qwen-image-3.5/edit` (`POST alibaba.qwenImage3p5.edit`, slug `qwenimg3p5`, display `"Qwen Image 3.5 Edit"`, tier `expensive`) from the model card and pricing API ($0.004/unit) read 2026-12-31: $0.008 per input image (1–10) plus $0.012 per output image up to 2,250,000 pixels (1K) or $0.024 above that (2K) across 1–6 outputs ($0.020–$0.224); omitting `image_size` or passing `null` fails closed because the model selects output dimensions automatically. The `i2i` frontier now lists fal beside WaveSpeed for `Qwen-Image-3.5` at rank 5, and the recorded 2-image `portrait_4_3` call billed `x-fal-billable-units: 7`, $0.028 (ac-rz6fea).

- Price Alibaba `qwen-audio-4-asr` (`POST api.v1.services.aigc.multimodalGeneration.generation`, slug `qwenaudio4asr`, display `Qwen Audio 4 ASR`) per second of input audio: $0.00003 in International (Singapore) and EU (Frankfurt), and $0.000028 in China (Beijing), the provider's default host (`asOf: "2026-12-31"`). Pass the length as `costHints.durationSeconds`; the response states the billed seconds in `usage.duration`, which `extractActual` reads. Context, hot words and output are free. The billing record of this endpoint now names both units, `images or seconds`. The `stt` frontier (4/10) now lists Alibaba for Qwen-Audio-4-ASR at rank 1 (ac-0wv0ph).

- Bundle the China (Beijing) list rate for Alibaba `qwen-audio-3.1-tts-plus` in `ALIBABA_SCOPED_MEDIA_RATES` at $0.2 per 10,000 input characters (0.00002 USD/character, read 2026-12-31) beside `qwen-audio-4-tts`, so default-host Beijing estimates and `extractActual` derive the charge instead of failing closed; the International (Singapore) $0.3 row is unchanged (ac-pd9nza).

- Price WaveSpeed `alibaba/qwen-image-3.5/text-to-image` (`POST api.v3.alibaba.qwenImage3p5.textToImage`, slug `qwenimg3p5`, display `Qwen Image 3.5`, tier `expensive`) at $0.012 (`1k`, default) or $0.024 (`2k`) per image (`asOf: "2026-12-31"`); `aspect_ratio`, `background`, `enable_prompt_expansion` and `seed` add nothing. The `t2i` frontier now lists WaveSpeed for `Qwen-Image-3.5` at rank 8, and the recorded 1:1 1K call billed $0.012 (ac-czpzcj).

- Price WaveSpeed `alibaba/qwen-image-3.5/edit` (`POST api.v3.alibaba.qwenImage3p5.edit`, slug `qwenimg3p5`, display `Qwen Image 3.5 Edit`, tier `expensive`) at $0.008 per input image plus $0.012 (`1k`, default) or $0.024 (`2k`) (`asOf: "2026-12-30"`), across 1–10 input images ($0.020–$0.104); `aspect_ratio`, `background`, `consistent_edit`, `enable_prompt_expansion` and `seed` add nothing. The `i2i` frontier now lists WaveSpeed for `Qwen-Image-3.5` at rank 5, and the recorded 2-image 1K call billed $0.028 (ac-c9w9qd).

- Price fal `google/lyria-4` (`POST google.lyria4`, slug `lyria4`, display `"Lyria 4"`) from the model card and pricing API read 2026-12-30: a flat $0.10 per track, whatever its length or output format. The frontier registry lists it beside WaveSpeed on the `music-instrumental` #10 row. The recorded call billed `x-fal-billable-units: 1`, $0.10, the same as the estimate (ac-0esd9g).

- Price Alibaba `qwen-audio-4-asr-streaming` at $0.000035 per second in Beijing or $0.00005 in Singapore. Pass the final `usage.duration` as `costHints.durationSeconds`. Context and output tokens are free. The `stt-streaming` frontier now maps Qwen-Audio-4-ASR-Streaming-Preview to this model (ac-lfvdv6).

- Price Alibaba `qwen-audio-4-tts` (`POST api.v1.services.audio.tts.speechSynthesizer`, slug `qwenaudio4tts`, display `Qwen-Audio-4-TTS`) per input character: $0.2 per 10,000 in International (Singapore) and $0.197866 in China (Beijing), the provider's default host (`asOf: "2026-12-30"`). A Chinese character counts as 2, and output audio is not billed. Other deployment scopes quote no price. `extractActual` now reads `usage.characters` from Alibaba speech responses, so it derives the charge for this model. The `tts` and `tts-clone` frontiers now list Alibaba for Qwen-Audio-4-TTS at rank 1 (ac-m1utoz).

- Price WaveSpeed `mureka-ai/mureka-v9.6/generate-bgm` (`POST api.v3.murekaAi.murekaV9p6.generateBgm`, slug `mureka`, display `Mureka V9.6 BGM`, tier `expensive`) at a flat $0.225 per track (`asOf: "2026-12-29"`), whatever the prompt, duration or output format. The `music-instrumental` frontier now lists WaveSpeed after fal for Mureka V9.6 at rank 3 (ac-xvnwqs).

- Price WaveSpeed `mureka-ai/mureka-v9.6/generate-song` (`POST api.v3.murekaAi.murekaV9p6.generateSong`, slug `mureka`, display `Mureka V9.6 Song`, tier `expensive`) at a flat $0.225 per song (`asOf: "2026-12-29"`), whatever the lyrics, prompt, duration, gender, output format or file IDs. The `music-vocal` frontier now lists WaveSpeed after fal for Mureka V9.6 at rank 1 (ac-rv7rrt).

- Classify Bach `GET api.vdr.batchUpload.status` as a free upload status query ($0, tier `expensive`, below the prohibitive video create) (ac-ocr53o).

- Classify Bach `POST api.vdr.batchUpload.commit` as a free upload of reference media ($0, tier `expensive`, below the prohibitive video create) (ac-k6phks).

- Price KIE `ai-music-api/speech` (Suno Speech) at a flat 12 credits ($0.06) per request across both modes (Simple and Advanced) and all five versions (`V6_MINI` default, `V6`, `V6_WILD`, `V6_1`, `V6_1_WILD`), with no Max Mode multiplier and no top-up bonus assumed — matching the public feed row (`Suno, Generate Speech`), `GET /api/v1/models` `pricingDesc`, `GET /api/v1/models/ai-music-api/speech/price` and `https://kie.ai/suno-api?model=ai-music-api%2Fspeech` (301-redirects to `https://kie.ai/music-api?model=ai-music-api%2Fspeech`; `asOf: "2026-12-28"`, slug `suno`, display `Suno Speech`). Adds an exact reconciliation mapping so `"Suno, Generate Speech"` compares strictly against `ai-music-api/speech` (separately from `suno/generate` and `ai-music-api/generate`) even when the query anchor is absent. The recorded minimal call (`customMode: true`, `script: "Hello."`) returned two MP3 tracks (14.4 s and 19.16 s) and billed 12 credits ($0.06; wallet 6546.93 → 6534.93) (ac-3dxy1s).

- Price KIE `bytedance/seed-audio-1-5-text-to-audio` (Seed Audio 1.5 Text to Audio, ByteDance) at 0.45 credits ($0.00225) per actual output audio second ($0.135/min, billed to 0.01 credits; failed tasks are not charged) — matching the public feed row (`Seed Audio 1.5, text to audio, output audio`), `GET /api/v1/models` `pricingDesc`, `GET /api/v1/models/bytedance/seed-audio-1-5-text-to-audio/price` and `https://kie.ai/seed-audio-1-5?model=bytedance%2Fseed-audio-1-5-text-to-audio` (`asOf: "2026-12-28"`, slug `seedaudio1p5tta`, display `Seed Audio 1.5 Text to Audio`). Optional `reference_audio_urls`, `reference_image_url` and `output_format` do not change the rate; callers declare expected output length in `costHints.durationSeconds` (omission fails closed, without inventing a fixed duration or inferring one from prompt characters). `check:kie-feed-drift` compares the row against `bytedance/seed-audio-1-5-text-to-audio`. The recorded minimal spoken line (`A narrator says: "Hello."`, ~0.49 s MP3 output) billed 0.22 credits ($0.0011; wallet 6571.15 → 6570.93) (ac-9npd7z).

- Both music frontiers now list KIE for Suno v6.1-wild at rank 5 for instrumentals and rank 6 for vocals. The existing `ai-music-api/generate` rate applies to `V6_1_WILD` at $0.06 per request or $0.12 with Max Mode (ac-kda36g).

- Price fal `mureka/v9.6/generate/instrumental` (`POST mureka.v9p6.generate.instrumental`, slug `mureka`, display `"Mureka V9.6 Instrumental"`) from the model card and pricing API read 2026-12-28: a flat $0.15 per track, times `num_outputs` (1–3). The frontier registry maps the `music-instrumental` #3 row to it. The recorded call billed `x-fal-billable-units: 30` at $0.005, $0.15, the same as the estimate (ac-5cvfuf).

- Map Suno v6.1 to KIE `ai-music-api/generate` on the `music-instrumental` and `music-vocal` frontiers. The existing per-request prices apply to `V6_1` at $0.06 by default and $0.12 with Max Mode (ac-d1ymn4).

- Price fal `mureka/v9.6/generate/song` (`POST mureka.v9p6.generate.song`, slug `mureka`, display `"Mureka V9.6"`) from the model card and pricing API read 2026-12-28: $0.15 per song with `lyrics` and $0.50 from a `prompt` alone, times `num_outputs` (1–3). The frontier registry maps the `music-vocal` #1 row to it. The recorded lyrics-mode call billed `x-fal-billable-units: 30` at $0.005, $0.15, the same as the estimate (ac-x1571b).

- Price KIE `nvidia/nemotron-3-5-transcribe` (Nemotron 3.5 Transcribe, NVIDIA) at 0.005 credits ($0.000025) per decoded input second — matching the public feed row's 0.3 credits ($0.0015) per minute, `GET /api/v1/models` `pricingDesc`, `GET /api/v1/models/nvidia/nemotron-3-5-transcribe/price` and `https://kie.ai/nemotron-3-5-transcribe` (`asOf: "2026-12-28"`, slug `nemotron3p5transcribe`, display `Nemotron 3.5 Transcribe`). Word timestamps, speaker labels and translation are included at no extra cost; callers declare audio length in `costHints.durationSeconds` (omission fails closed). `extractActual` reads `resultObject.duration` from KIE `recordInfo` responses alongside `creditsConsumed`, and `check:kie-feed-drift` converts `"per minute"` rows to per-second rates and compares the row against `nvidia/nemotron-3-5-transcribe`. The recorded 5.95 s `dialog.mp3` call billed 0.03 credits ($0.00015; wallet 7180.18 → 7180.15) (ac-af0cra).

- Price KIE `magi-2/reference-to-video` at 17.6 credits ($0.088) per second of 1080p output video, with or without sound, from the feed, the models API, the price endpoint and the product page (`asOf: "2026-12-27"`, slug `magi2`, display `MAGI-2`). Reference images, videos and audio add nothing, and an omitted `duration` prices at KIE's 5 s default. `check:kie-feed-drift` compares the row, and the `r2v` frontier maps `kie` under MAGI-2 (#10). The recorded 4 s clip billed 70.4 credits ($0.352), as estimated (ac-7jzhjm).
- Price WaveSpeed `ace-music/ace-music-v1` at $0.15 per song across all durations and formats. The `music-vocal` frontier now lists WaveSpeed for ACE Music v1 at rank 2 (ac-3btkh2).

- Price KIE `muse/image-2-0` at one credit ($0.005) per output at both 1K and 2K. Muse Image 2 shares the `musei2` slug with MachGen and WaveSpeed and now lists KIE on the text-to-image frontier (ac-fmwtnw).

- Price KIE `magi-2/image-to-video` at 17.6 credits ($0.088) per second of 1080p output video, with or without sound, from the feed, the models API, the price endpoint and the product page (`asOf: "2026-12-27"`, slug `magi2`, display `MAGI-2`, shared with fal and WaveSpeed). An omitted `duration` prices at KIE's 5 s default. `check:kie-feed-drift` compares the row, and the `i2v` frontier maps `kie` under MAGI-2 (#7). The recorded 4 s clip billed 70.4 credits ($0.352), as estimated (ac-q90ngj).

- Price KIE `kling-4.5-preview/text-to-video` at $0.059/s for 480p drafts and regular 480p videos, or $0.221/s for 1080p. The `t2v` frontier lists both rates for Kling 4.5 Preview. Without `input.duration`, the estimate uses `costHints.durationSeconds` for a length specified in the prompt or assumes 30 s with a warning. The recorded 3 s 480p clip cost $0.177 as estimated. (ac-lfrhsj).

- Price KIE `kling-4.5-preview/reference-to-video` per second of output video, sound and reference images included: 11.8 credits ($0.059) at `480p` and 44.2 credits ($0.221) at `1080p`, from the feed, the models API, the price endpoint and the product page (`asOf: "2026-12-27"`, slug `kling4p5`, display `Kling 4.5 Preview`, shared with fal). An omitted `resolution` prices at `1080p`, or `480p` for a draft. With `duration` omitted, `draft: true` always prices at 10 s regardless of prompt text; otherwise a request with a prompt needs `costHints.durationSeconds` and fails closed with a warning, and one without prices at KIE's 10 s. `check:kie-feed-drift` compares both rows, and the `r2v` frontier maps `kie` under Kling 4.5 Preview (#1). The recorded 3 s `480p` clip billed 35.4 credits ($0.177), as estimated (ac-fl3ig6).

- Price KIE `kling-4.5-preview/image-to-video` per second of output video, sound included: 11.8 credits ($0.059) at `480p` and 44.2 credits ($0.221) at `1080p`, from the feed, the models API, the price endpoint and the product page (`asOf: "2026-12-27"`, slug `kling4p5`, display `Kling 4.5 Preview`, shared with fal and MachGen). An omitted `resolution` prices at `1080p`, or `480p` for a draft. With `duration` omitted, a request with no prompt prices at KIE's 30 s; one with a prompt, which may state its own length, needs `costHints.durationSeconds` and otherwise fails closed with a warning. `check:kie-feed-drift` compares both rows, and the `i2v` frontier maps `kie` under Kling 4.5 Preview (#1). The recorded 3 s `480p` clip billed 35.4 credits ($0.177), as estimated (ac-a6gs26).

- Map KIE `muse/video-2-0` (`POST api.v1.jobs.createTask`, 6 credits = $0.03/s at 720p, sound and reference images included; schema and pricing shipped with PR 1154) under `Muse Video 2 (720p)` on the `t2v` (#2, Elo 1262) and derived `r2v` (#2, Elo 1262) frontier boards alongside fal and WaveSpeed (ac-ymujcn).

- Price Bach (`Bach-1.0-Pro`, `Bach-1.0-Pro-Ads`, `Bach-1.0-Pro-Film`) on `POST api.vdr.video.v2` from https://www.bach.art/api/docs/pricing (`asOf: "2026-12-27"`): output seconds rounded up times $0.03/s (`480p`), $0.12/s (`1080p`, default), or $0.24/s (`4k`) for `t2v`, `i2v`, and `r2v` without a reference video; requests with a reference video or `task_mode: "edit"`, or an unpriced resolution, fail closed. Record metered per-second billing for `POST api.vdr.video.v2`, move the free `GET api.vdr.video.v2.retrieve` query to tier `expensive` now that `bach` is priced, register slugs (`bach1p0pro`, `bach1p0proads`, `bach1p0profilm`) and display names, and map `Bach 1.0 Pro` (`i2v` #8) in the frontier `i2v` registry. Recorded 5 s `480p` `i2v` task `516fa27ebb7743579db716ddfd1b8329` billed `usage.video_output: 5` = $0.15 USD (ac-1mcwan).

- Classify Bach `GET api.vdr.video.v2.retrieve` as a free video task query ($0, tier `cheap`). The rest of the new `bach` provider defaults to `prohibitive` and unpriced until its video create is priced (ac-2ag26y).

- Price Alibaba `happywan-prime-us` at US (Virginia) rates: output $0.068/$0.14/$0.28/$0.51 per second for 480P/720P/1080P/4K and $0.59 for 4K HDR, reference-video input $0.0408/$0.084/$0.168/$0.31 (`asOf: "2026-12-26"`, slug `hwp`, display `HappyWan Prime US`). The rates apply in the `US` scope only: a `{WorkspaceId}.us-east-1.maas.aliyuncs.com` `baseURL` selects it for this model, as does `costHints.alibabaDeploymentScope: "US"`. Other models on that host still need the hint. Maps `alibaba` `happywan-prime-us` under HappyWan on `t2v`, `i2v`, `v2v` and `r2v` (ac-0wp8pf).

- Price WaveSpeed `meta/muse-image-2/text-to-image` at $0.01 per image for both resolutions and all three output formats. The text-to-image frontier registry now lists WaveSpeed alongside MachGen for Muse Image 2, using the same `musei2` slug (ac-jfgcno).

- Price WaveSpeed `elevenlabs/scribe-v3` (`POST api.v3.elevenlabs.scribeV3`, slug `scribe3`, display `Scribe v3`, tier `expensive`) from the model page and free `POST /api/v3/model/price` quotes read 2026-12-25: $0.010/min base ($0.012/min with 1+ `keyterms`, 1.2x), 10 s minimum ($0.001667 / $0.002) and 60 min cap ($0.600 / $0.720), using `costHints.durationSeconds` (omission fails closed). Record metered per-second billing and map `wavespeed` beside `elevenlabs` under `Scribe v3` (`stt` #3) in the frontier `stt` registry. The recorded 5.95 s `dialog.mp3` call debited $0.001667 (wallet `2.873207` → `2.871540` USD) (ac-5fydrs).

- Price fal `kling/v4.5-preview/image-to-video` (`POST kling.v4p5Preview.imageToVideo`, slug `kling4p5`, display `"Kling 4.5 Preview"`) from the model card and pricing API read 2026-12-25: $0.066/s at `480p` (Draft Mode) and $0.246/s at `1080p` (default), with `duration` as on the other Kling 4.5 Preview routes. The frontier registry maps the `i2v` #1 row to it beside MachGen. The recorded 3 s `480p` call billed `x-fal-billable-units: 0.8049`, $0.1980054, against an estimate of $0.198 (ac-9i8n1y).

- Price fal `kling/v4.5-preview/text-to-video` (`POST kling.v4p5Preview.textToVideo`, slug `kling4p5`, display `"Kling 4.5 Preview"`) from the model card and pricing API read 2026-12-25: $0.066/s at `480p` (Draft Mode) and $0.246/s at `1080p` (default), with `duration` as on reference-to-video. The frontier registry maps the `t2v` #1 row to it beside MachGen. The recorded 3 s `480p` call billed `x-fal-billable-units: 0.8049`, $0.1980054, against an estimate of $0.198 (ac-p31ire).

- Price WaveSpeed `google/lyria-4/music` (`POST api.v3.google.lyria4.music`, slug `lyria4`, display `Lyria 4`, tier `expensive`) at a flat $0.125 per song (`asOf: "2026-12-25"`), whatever its length, reference clip or output format. Record metered per-generation billing and map it to `Lyria 4` (#7) in the frontier `music-instrumental` registry. (ac-24vz3b)

- ElevenLabs `scribe_v2`, `scribe_v2_medical` and `scribe_v3` on `POST v1.speechToText` now price keyterm prompting ($0.050 per audio hour) and transcript editing ($0.066 per audio hour, at least 10 s) on top of the $0.20 base, from the price page read 2026-12-24. More than 100 keyterms bill at least 20 s. Estimates for requests with `keyterms` rise from $0.20 to $0.25 per hour; they left the add-on out before. A recorded 5.95 s call with an edit metered 15.95 s, the clip plus the 10 s minimum (ac-cah6jl).

- Price Google `lyria-3-pro-preview` (Vertex Interactions, `POST v1.projects.locations.global.interactions`) at a flat $0.08 per song (`asOf: "2026-12-24"`, slug `lyria3pro`, display `Lyria 3 Pro`), and map `google` under `Lyria 3 Pro` on `music-instrumental` (#6) and `music-vocal` (#9). The `ENDPOINT_BILLING` row for that call now says that Lyria 3 bills per song, not per token; its Omni token rates were read again on 2026-12-24 and are unchanged (ac-2hzgx7).

- Price fal `microsoft/mai-transcribe-2-streaming/realtime` (`WS microsoft.maiTranscribe2Streaming.realtime`, slug `maitranscribe2rt`, display `"MAI-Transcribe-2-Streaming"`, tier `expensive`) from the model card and `GET /v1/models/pricing` read 2026-12-24 at `$0.00015` per second of session time (`costHints.durationSeconds`; omitting the hint fails closed). Record exact metered per-second billing (`WS microsoft.maiTranscribe2Streaming.realtime`), auto-bind `fal WS` routes on `fal.run` in `gen:endpoint-pricing-keys`, and map `MAI-Transcribe-2-Streaming` (`stt-streaming` #3) as `transport: "websocket"` in the frontier `stt-streaming` registry. The live 5.95 s `dialog-16k-mono.wav` capture ran 6.68 s active and billed `quantity: 7` seconds = `$0.00105` USD (wallet `1.429168209` → `1.428118209` USD) (ac-ywetz2).

- Price MachGen `Muse-Image-2.0` text-to-image and image-to-image from the public pricebook read 2026-12-23: a flat 0.005 USD per image with no Generation Credit. MachGen's docs say the rate covers 1K and 2K and includes the source images. A request with automatic sizing or `n` above 1, which MachGen refuses, gets no estimate. Slug `musei2`, display "Muse Image 2". The frontier registry maps the `t2i` #9 row to it. A recorded 1024x1024 text-to-image billed 0.005 USD, the estimate (ac-2u3qvl).

- Price fal `kling/v4.5-preview/reference-to-video` (`POST kling.v4p5Preview.referenceToVideo`, slug `kling4p5`, display `"Kling 4.5 Preview"`) from the model card and pricing API read 2026-12-23: $0.066/s at `480p` (Draft Mode) and $0.246/s at `1080p` (default), with default `duration` 10 s (integer 3–45, or `null` requiring `costHints.durationSeconds`). Record metered per-second billing and map `Kling 4.5 Preview` at `r2v` #1 (Elo 1269, restoring 10 rows) in the derived frontier `r2v` registry. The recorded 3 s `480p` Draft Mode call billed `x-fal-billable-units: 0.8049`, $0.1980054 (`0.8049 * $0.246`, matching `3 * $0.066 = $0.198`; wallet 1.627173609 → 1.429168209 USD) (ac-t11wnc).

- Price MachGen `Kling-v4.5-preview` image-to-video from the same public pricebook rows as text-to-video, which have no task-type axis: 0.049 / 0.197 USD per second at 480p / 1080p, whichever frames the request sends, with no Generation Credit. The frontier registry maps the `i2v` #1 row to it. A recorded 3 s 480p clip billed 0.147 USD, the estimate (ac-roognj).

- Price MachGen `Kling-v4.5-preview` text-to-video from the public pricebook read 2026-12-23: 0.049 / 0.197 USD per second at 480p / 1080p, with no Generation Credit. Seconds are whole: a Smart length passed in `costHints.durationSeconds` rounds up, as MachGen bills it. A `draft_source_task_id` final prices at 1080p. Slug `kling4p5`, display "Kling 4.5 Preview". The frontier registry maps the `t2v` #1 row to it. A recorded 3 s 480p clip billed 0.147 USD, the estimate (ac-gdfuct).

- Price fal `microsoft/mai-transcribe-2/speech-to-text` (`POST microsoft.maiTranscribe2.speechToText`, slug `maitranscribe2`, display `"MAI-Transcribe-2"`, tier `expensive`) from the model card read 2026-12-23 at $0.10 per hour of input audio (`0.1 / 3600` USD/s), billed per second via `costHints.durationSeconds` (omitting the hint fails closed). Record metered per-second billing and map `MAI-Transcribe-2` (`stt` #6) in the frontier `stt` registry. The recorded 5.95 s `dialog.mp3` call billed `x-fal-billable-units: 0.0002`, $0.0002 (matching `5.95 * 0.10 / 3600 = $0.0001653` rounded to fal's $0.0001 unit; wallet 1.627373609 → 1.627173609 USD) (ac-uoee72).

- Price KIE `bytedance/seedance-2-6-flash` from the price feed and `GET /api/v1/models`, read 2026-12-23: 27.5 / 56.5 credits per second at 720p / 1080p ($0.1375 / $0.2825), or 16.5 / 34 ($0.0825 / $0.17) on input plus output seconds with a reference video. An omitted `duration` is priced at 5 s; -1 needs `costHints.durationSeconds`, and a reference video needs `costHints.inputDurationSeconds`. The recorded 4 s 720p call billed 110 credits, $0.55, exactly the estimate. Slug `sd2p6flash`, display name "Seedance 2.6 Flash" (ac-jeqzyh).

- Price KIE `bytedance/seedance-2-6` from the price feed and `GET /api/v1/models`, read 2026-12-23: 66.5 / 167.5 / 267 credits per second at 720p / 1080p / 4k ($0.3325 / $0.8375 / $1.335), or 40.5 / 100.5 / 165.5 ($0.2025 / $0.5025 / $0.8275) on input plus output seconds with a reference video. An omitted `duration` is priced at 5 s; -1 needs `costHints.durationSeconds`, and a reference video needs `costHints.inputDurationSeconds`. The recorded 4 s 720p call billed 266 credits, $1.33, exactly the estimate. Slug `sd2p6`, display name "Seedance 2.6" (ac-pilgjw).

- Price WaveSpeed `bytedance/seedance-2.6-flash/text-to-video` at list $0.16 / $0.32 per second at 720p / 1080p; with reference videos, the billed input and the output seconds cost $0.095 / $0.19 each (slug `sd2p6flash`, display "Seedance 2.6 Flash"). The page record, llms.txt and 29 free quotes read 2026-12-23 agree. Pass the clips' combined length in `costHints.inputDurationSeconds` when there are reference videos; without it the estimate fails closed (ac-0ooo7m).

- Price fal `bytedance/seedance-2.6/flash/text-to-video` from the model card read 2026-12-23: $0.0094 (`720p`) and $0.0084 (`1080p`) per 1,000 tokens, with ByteDance's 2.6 sizes. Audio does not change the price. The recorded 4 s 720p 16:9 call billed 87.3 units, $0.82062, exactly the estimate. Slug `sd2p6flash`, display name "Seedance 2.6 Flash" (ac-fzfdnj).

- Price WaveSpeed `bytedance/seedance-2.6/text-to-video` at list $0.38 / $0.95 / $1.52 per second at 720p / 1080p / 4k; with reference videos, the billed input and the output seconds cost $0.23 / $0.575 / $0.92 each (slug `sd2p6`, display "Seedance 2.6"). The page record, llms.txt and 34 free quotes read 2026-12-23 agree. Pass the clips' combined length in `costHints.inputDurationSeconds` when there are reference videos; without it the estimate fails closed (ac-jzm60t).

- Price Nunchux `dreamina-seedance-2-6-flash-261215` from its price feed read 2026-12-23: $4.70 (`720p`) and $4.20 (`1080p`) per million video tokens, or $2.80 and $2.50 on input plus output tokens with a reference video. An image-to-video estimate needs `costHints.aspectRatio`. The recorded 4 s, 720p call billed 87,850 tokens, $0.412895, exactly the estimate. Slug `sd2p6flash`, display name "Seedance 2.6 Flash" (ac-l0b3cp).

- Price WaveSpeed `bytedance/seedance-2.6-flash/video-extend` at list $0.095 / $0.19 at 720p / 1080p for each billed source second and each new second; the source counts rounded up, at least two thirds of the new footage and at most 30 s (slug `sd2p6flash`, display "Seedance 2.6 Flash Extend"). The page record, llms.txt and 15 free quotes read 2026-12-23 agree. Pass the clip length in `costHints.inputDurationSeconds`; without it the estimate fails closed (ac-f5hp82).

- Price fal `bytedance/seedance-2.6/flash/reference-to-video` from the model card read 2026-12-23: $0.0094 (`720p`) and $0.0084 (`1080p`) per 1,000 tokens, or $0.0056 and $0.0050 on input plus output tokens with video input. The card labels both pairs "without video input"; the second matches ByteDance's video-input rates. An edit, an extension or `task` `"auto"` with video needs declared token counts. The recorded 4 s 720p 16:9 call on one image billed 87.3 units, $0.82062, exactly the estimate; no call with video input is recorded. Slug `sd2p6flash`, display name "Seedance 2.6 Flash" (ac-e9079l).

- Price WaveSpeed `bytedance/seedance-2.6/video-extend` at list $0.23 / $0.575 / $0.92 at 720p / 1080p / 4k for each billed source second and each new second; the source counts rounded up, at least two thirds of the new footage and at most 30 s (slug `sd2p6`, display "Seedance 2.6 Extend"). The page record, llms.txt and 18 free quotes read 2026-12-23 agree. Pass the clip length in `costHints.inputDurationSeconds`; without it the estimate fails closed (ac-m56j2a).

- Price fal `bytedance/seedance-2.6/flash/image-to-video` from the model card read 2026-12-23: $0.0094 (`720p`) and $0.0084 (`1080p`) per 1,000 tokens. Audio does not change the price. The output follows the input image, so an estimate needs `costHints.videoOutputTokens`. The recorded 4 s 720p call billed 87.85 units, $0.82579. Slug `sd2p6flash`, display name "Seedance 2.6 Flash" (ac-duwzh8).

- Price WaveSpeed `bytedance/seedance-2.6-flash/video-edit` at list $0.19 / $0.38 per second of the source clip at 720p / 1080p, its length rounded up and held to 4-30 s (slug `sd2p6flash`, display "Seedance 2.6 Flash Edit"). The page record, llms.txt and 12 free quotes read 2026-12-23 agree. Pass the clip length in `costHints.inputDurationSeconds`; without it the estimate fails closed (ac-ivhr38).

- Price fal `bytedance/seedance-2.6/text-to-video` from the model card read 2026-12-23: $0.0234 (`720p`), $0.0256 (`1080p`) and $0.0104 (`4k`) per 1,000 tokens, with ByteDance's 2.6 sizes. Audio does not change the price. The recorded 4 s 720p 16:9 call billed 87.3 units, $2.04282, exactly the estimate. Slug `sd2p6`, display name "Seedance 2.6" (ac-7a7ec3).

- Price WaveSpeed `bytedance/seedance-2.6-flash/reference-to-video` at list $0.16 / $0.32 per second at 720p / 1080p; with reference videos, the billed input and the output seconds cost $0.095 / $0.19 each (slug `sd2p6flash`, display "Seedance 2.6 Flash"). The page record, llms.txt and 29 free quotes read 2026-12-23 agree. Pass the clips' combined length in `costHints.inputDurationSeconds` when there are reference videos; without it the estimate fails closed (ac-df81sq).

- Price Nunchux Seedance 2.6 (`dreamina-seedance-2-6-261215`) from the price feed read 2026-12-23: $11.70, $12.80 and $5.20 per million video tokens at `720p`, `1080p` and `4k`, and $7.00, $7.70 and $3.20 with a reference video, on input plus output tokens (pass `costHints.inputDurationSeconds`). Image-to-video follows the first frame, so pass its shape as `costHints.aspectRatio`. The recorded 4 s, 720p call billed 87,850 tokens, $1.027845, the estimate. Slug `sd2p6`, display "Seedance 2.6" (ac-bxhiin).

- Price WaveSpeed `bytedance/seedance-2.6-flash/image-to-video` at list $0.16 / $0.32 per second at 720p / 1080p (slug `sd2p6flash`, display "Seedance 2.6 Flash"). The page record, llms.txt and 14 free quotes read 2026-12-23 agree. WaveSpeed was charging 90% of list that day, with no published end date (ac-hw5ywf).

- Price MachGen `Seedance-2.6` text-to-video, image-to-video and reference-to-video from the public pricebook read 2026-12-23: 0.25272 / 0.62208 / 1.01088 USD per second at 720p / 1080p / 2160p, and 0.1512 / 0.37422 / 0.62208 with a reference video, billed on input plus output seconds (pass `costHints.inputDurationSeconds`). Rates are gross, before the rows' 15% Generation Credit. Slug `sd2p6`, display "Seedance 2.6". A recorded 4 s 720p image-to-video billed 1.01088 USD gross, the estimate (ac-ph7zcr).

- Price WaveSpeed `bytedance/seedance-2.6/video-edit` at list $0.46 / $1.15 / $1.84 per second of the source clip at 720p / 1080p / 4k, its length rounded up and held to 4-30 s (slug `sd2p6`, display "Seedance 2.6 Edit"). The page record, llms.txt and 14 free quotes read 2026-12-23 agree. Pass the clip length in `costHints.inputDurationSeconds`; without it the estimate fails closed (ac-8dy1ga).

- Price fal `bytedance/seedance-2.6/reference-to-video` from the model card read 2026-12-23: $0.0234 (`720p`), $0.0256 (`1080p`) and $0.0104 (`4k`) per 1,000 output tokens, and with video input $0.0140, $0.0154 and $0.0064 on input plus output tokens. Sizes come from ByteDance's table, which now lists 2.6 and its `4k` row. Reference clips need `costHints.inputDurationSeconds` (at least 4 s). An edit or extension follows its source clip, so it needs `costHints.videoInputTokens` and `costHints.videoOutputTokens`; Seedance 2.5 `4k` edits and extensions on fal now accept the same declared counts. The recorded 4 s 720p 16:9 call billed 87.3 units, $2.04282, exactly the estimate. Slug `sd2p6`, display name "Seedance 2.6" (ac-p9n619).

- Price WaveSpeed `bytedance/seedance-2.6/reference-to-video` at list $0.38 / $0.95 / $1.52 per output second at `720p` / `1080p` / `4k` (slug `sd2p6`, display "Seedance 2.6"). With reference videos the billed input and the output seconds cost $0.23 / $0.575 / $0.92 each; the input counts at least 2 s per clip and two thirds of the output, and at most 30 s. The llms.txt table and 34 free quotes read 2026-12-23 agree. Pass the clips' combined length in `costHints.inputDurationSeconds`; without it the estimate fails closed (ac-yw51n7).

- Price fal `bytedance/seedance-2.6/image-to-video` at the model card's $0.0234 (`720p`), $0.0256 (`1080p`) and $0.0104 (`4k`) per 1,000 output tokens, read 2026-12-23. `aspect_ratio` is always `"auto"` and the output follows the input image, so, as for Seedance 2.5 image-to-video, the token count goes in `costHints.videoOutputTokens` (width x height x frames / 1024) and a missing count fails closed with a warning. The recorded 4 s 720p call returned 834x1112 at 97 frames and billed 87.85 units, $2.05569, which that formula reproduces. Slug `sd2p6`, display name "Seedance 2.6" (ac-xppumg).

- Price WaveSpeed `bytedance/seedance-2.6/image-to-video` at list $0.38 / $0.95 / $1.52 per output second at `720p` / `1080p` / `4k` (slug `sd2p6`, display "Seedance 2.6"). The page record, llms.txt and 18 free quotes read 2026-12-23 agree; the last frame, audio and `output_format` add nothing. WaveSpeed was charging 90% of list that day, with no published end date, so the table keeps the list rates. An unpriced resolution such as `480p` fails closed (ac-s77f8c).

- Flow2API `POST v1.chat.completions` is billed like `generateContent`: `metered` in `credits` (tier `prohibitive`) with no USD estimate (ac-348t3v).

- Flow2API `GET v1.models.aliases` is billed `free` (tier `cheap`), like the catalog reads (ac-05y8im).

- Flow2API `GET v1beta.models.retrieve` is billed `free` (tier `cheap`), like the two catalog reads (ac-gc2e8l).

- Flow2API `GET v1beta.models` is billed `free` (tier `cheap`), like `GET v1.models`: a static catalog built from the server's code, with no Flow account, captcha solve or credits (ac-gtqxfa).

- Flow2API `POST v1beta.models.streamGenerateContent` is billed like `generateContent`: `metered` in `credits` (tier `prohibitive`) with no USD estimate (ac-0t40bu).

- Flow2API `POST v1beta.models.generateContent` is billed `metered` in `credits` (tier `prohibitive`) with no USD estimate: Flow2API charges nothing itself, video draws Google Flow credits from the server's account (Omni Flash 1.2: 3 a second at 720p, per Google's Flow credits page read 2026-12-21), images draw none, a credit's USD value depends on the account's Google AI plan, and the server's captcha solver bills its own solves (ac-kb7eqd).

- Flow2API `GET v1.models` is classified as a free model catalog read (billing `free`, tier `cheap`); every other Flow2API endpoint defaults to `prohibitive`, since a generation draws Google Flow credits and a captcha solve from the server's own account (ac-y2sfep).

- Price KIE LongCat Avatar 1.6 (`kie` `longcat/avatar-1-6`, Meituan) per output second by `input.resolution`: 6 credits ($0.03) at `480p` and 12 credits ($0.06) at `720p` (default), from the 2026-12-20 feed rows `"LongCat Avatar 1.6, avatar video, 480p"` and `"720p"`, `GET /api/v1/models` `pricingDesc` and `GET /api/v1/models/longcat/avatar-1-6/price`. The schema carries no duration field, so estimates read `costHints.durationSeconds` (failing closed into `prohibitive` when absent); `seed` and `nsfw_checker` do not change the rate. Slug `longcatav1p6` and display `LongCat Avatar 1.6`; `check:kie-feed-drift` compares both rows. The recorded 1.00 s 480p task billed `creditsConsumed` 6 ($0.03, wallet `2407.73 -> 2401.73`), matching the estimate (ac-3cztvh).

- Price OpenAI `gpt-live-1.2` at $0.05 per active minute plus $0.02 per minute of shared video ($0.07 together), per second: `costHints.durationSeconds` is the billed session and `costHints.inputDurationSeconds` the part with video; absent or 0 prices audio only, and video longer than the session fails closed (`asOf: "2026-12-19"`, slug `gptlive1p2`, display `GPT-live 1.2`). The `POST v1.live.sessions` billing record names the video surcharge (`asOf: "2026-12-19"`). The recorded create closed with `usage.seconds` 15 ($0.0125) (ac-wwutzx).

- Price KIE Muse Video 2.0 (`kie` `muse/video-2-0`) per second of generated video at 6 credits ($0.03), its only resolution being 720p, from the 2026-12-19 feed row "Muse Video 2.0, video generation, 720p", the models API pricingDesc and the price endpoint. Sound and reference images are included, and ratio, reference media and `previous_video` do not change the estimate. An omitted duration prices the documented 10 s (or a positive `costHints.durationSeconds`), and `duration: -1` needs `costHints.durationSeconds`. Slug `musev2` and display "Muse Video 2", shared with fal and WaveSpeed. `check:kie-feed-drift` now compares the row, and the I2V frontier maps `kie` `muse/video-2-0` under Muse Video 2 (720p) (#3) beside fal. The recorded 4 s image-to-video task billed `creditsConsumed` 24 ($0.12) for a 4.00 s clip, as estimated (ac-zhzaxp).

- Price Google `gemini-3.5-transcribe-live` (Vertex Live API WebSocket, `global`, `us`, and `eu`) at list $3.50/1M audio input tokens (25 audio tokens/s) and $21.00/1M text output tokens (effective blended $0.008925/audio-minute; `asOf: "2026-12-18"`, slug `gemini3p5transcribelive`, display `Gemini 3.5 Transcribe Live`), add it to `GOOGLE_MULTI_REGION_MODELS` (`us`, `eu`; `global` already priced via `aiplatform.googleapis.com`), re-point `gemini-transcribe-live-1` (unchanged $2.50/$15.00 rates) and the `WS google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent` `ENDPOINT_BILLING` row to the Vertex pricing page (`asOf: "2026-12-18"`), and map `google` under `Gemini 3.5 Transcribe Live` (`stt-streaming` #7, 2.68% WER, `transport: "websocket"`, lifting coverage to 5/10). The captured 5.95 s global session reported 149 AUDIO prompt and 18 TEXT candidate tokens ($0.0008995) (ac-gp7eel).

- Price Alibaba `qwen-audio-3.1-asr-flash-message` (Qwen-Audio-ASR-Message on the inference WebSocket) per input and output token by deployment scope: China (Beijing) $0.848 / $0.636 per 1M, International and Japan $0.93 / $0.70, read 2026-12-18; slug `qwenaudio3p1asrflashmessage`, display `Qwen Audio 3.1 ASR Flash Message`. The `WS apiWs.v1.inference` billing record widens to seconds or tokens. The stt-streaming frontier maps Qwen Audio 3.1 ASR Flash Message (#1, WER 1.87%) to `apiWs.v1.inference` as a websocket row (coverage 4/10). The captured session's 75 input and 18 output tokens price at 0.000075 USD on the default host (ac-k316u1).

- Scale MachGen GPT Image 2.x (`GPT-Image-2`, `GPT-Image-2.5-Sunburst`, `GPT-Image-2.5-Flare`, `GPT-Image-2.6-Sunburst`, `GPT-Image-2.6-Flare`) estimates by top-level `n` (1–10 independent tasks, multiplying both output units and GPT Image 2.6 I2I reference-image charges), fail closed on invalid `n`, `n > 1` with SVG/`layers`/`max_images`, or `n > 1` on `max_image_outputs === 1` models (`Nano-Banana-2`, `Nano-Banana-2.1`, `Seedream-5.5`, `MAI-Image-2.7`, `MAI-Image-2.7-Flash`), and aggregate multi-task MachGen `task_ids` billing receipts in `extractActual`/`mergeActuals` (summing one receipt per child task and staying unsettled or fail-closed until every child task settles with its receipt). Recorded `GPT-Image-2` T2I `n: 2` 1280×544 EXPRESS (`machgen/gpt-image-2-t2i-n2`) billed 2 × 1,385 = 2,770 micros gross, matching the estimate (ac-e07n61).

- Price MachGen `Fish-Drama-3` (Fish Audio Drama 3) speech per UTF-8 byte at the public pricebook row read 2026-12-18: `PER_UTF8_BYTE` 50 micros (0.00005 USD), `task_type` null, no discount (the 10-micro promotion ended 2026-12-15) and `generation_credit_percent` 0, counted as for `Fish-S3-Pro` (the `T2S` `prompt`, or the `T2D` `<|speaker:N|>text` lines joined by `\n`). Slug `fishd3`, display `Fish Audio Drama 3`; the tts frontier row for Fish Audio Drama 3 prices at `0.00005 USD/byte`. The recorded six-byte `T2S` billed 300 micros, the estimate (ac-lumeif).

- Add `"bytes"` to `CostUnit` (`formatFrontierPrice` formats as `USD/byte`) and price MachGen `Fish-S3-Pro` (Fish Audio S3 Pro) speech per UTF-8 byte at the public pricebook row read 2026-12-18: `PER_UTF8_BYTE` 15 micros (0.000015 USD), `task_type` null, no discount and `generation_credit_percent` 0. Bytes are the UTF-8 byte length of the `T2S` `prompt`, or for `T2D` each `audio_config.turns` entry prefixed with `<|speaker:N|>` (`N` assigned per distinct `voice_id` in first-seen order) and joined by `\n`; other task types and empty text fail closed with a warning. Slug `fishs3p` and display `Fish Audio S3 Pro`; the tts frontier maps MachGen `Fish-S3-Pro` under Fish Audio S3 Pro (#4). The MachGen `api.v0.generate` billing record now names per-UTF-8-byte `Fish-S3-Pro` speech (as of 2026-12-18). The recorded six-byte T2S billed 90 micros, the estimate (ac-vwrql5).

- Price MachGen `Eleven-v4` (ElevenLabs v4) speech per character at the public pricebook row read 2026-12-18: `PER_CHARACTER` 80 micros (0.00008 USD), `task_type` null, no discount and `generation_credit_percent` 0. Characters are the code points of the `T2S` `prompt`, or of the text of every `audio_config.turns` entry for `T2D` (whose prompt is unused); other task types and empty text fail closed with a warning. Slug `elv4` and display `Eleven v4`, shared with ElevenLabs, kie and WaveSpeed; the tts frontier lists MachGen `Eleven-v4` under Eleven v4. The MachGen `api.v0.generate` billing record now names per-character speech (as of 2026-12-18). The recorded six-character T2S billed 480 micros, the estimate (ac-8kckcj).

- Price WaveSpeed `meta/muse-video-2/video-edit` at list $0.09 per second for the source and again for the edit, on the source's length (`costHints.inputDurationSeconds`; the estimate fails closed without it) held to 4–30 s, ignoring a fraction of up to 0.1 s past a whole second and rounding a larger one up, from the model's llms.txt and 24 free quotes read 2026-12-17 (discount_rate 100): 3.00 and 4.00 s clips $0.72, 5.06 s $0.90, 5.76 s $1.08, 8.04 s $1.44, 10.00 s $1.80 and 30.44 s $5.40; reference images (up to 20) and audio clips (up to 5) do not change the price. Slug `musev2` and display `Muse Video 2 Edit`, shared with fal's video-to-video; the 3 s recording billed $0.72 (ac-waq7t4).

- Price WaveSpeed `meta/muse-video-2/reference-to-video` at list $0.09 per requested second (default 5 s), from the model's llms.txt table and 20 free quotes read 2026-12-17 (discount_rate 100) covering 4 to 30 s, all six aspect ratios, 1, 2 and 20 reference images and 1 and 5 audio clips; references and the aspect ratio do not change the price, and an empty body quotes $0.45. Slug `musev2` and display `Muse Video 2`, shared with fal; the 4 s recording billed $0.36 (ac-rbu5q1).

- Price WaveSpeed `bytedance/seedance-2.5-flash/motion-control` at list $0.15/$0.30/$0.75 per billed second at `480p`/`720p`/`1080p` (default `720p`; 1080p is generated at 720p and upscaled). Per the model's llms.txt, page record (`base_price: 300000`, `min_price: 150000`, `discount_rate: 90`, `formula_shape: 71161fc871ed10ad`, `price_inputs: ["resolution", "video"]`) and twenty-eight free probes/quotes read 2026-12-17, billed seconds equal the reference video's duration rounded up to whole seconds and held to 4–30 s (the 3 s cat clip hits the 4 s minimum at $0.60/$1.20/$3.00 list; 4 s bars quotes $0.60/$1.20/$3.00; 5.06 s quotes $0.90/$1.80 for 6 s; 8.04 s quotes $1.35/$2.70/$6.75 for 9 s); `reference_images`, `prompt` and `generate_audio` add no charge, off-enum resolutions (`4k`, `720P`, `360p`) are refused, and payable is 90% of list with no published end date so the table keeps list rates. Without `costHints.inputDurationSeconds` or on an unsupported resolution the estimate fails closed. Slug `sd2p5flash` and display `Seedance 2.5 Flash Motion Control`; no frontier row. The minimal 480p recording from `cat1-kling-o3-3s.mp4` with `generate_audio: false` billed $0.54 ($0.60 list at `discount_rate: 90`) (ac-gqqqra).

- Price WaveSpeed `meta/muse-video-2/text-to-video` at list $0.09 per requested second (default 5 s), from the model's llms.txt table and 23 free quotes read 2026-12-17 (discount_rate 100) covering 4 to 30 s and all six aspect ratios; the aspect ratio does not change the price, and an empty body quotes $0.45. Slug `musev2` and display `Muse Video 2`, shared with fal; the 4 s recording billed $0.36 (ac-2mnmrv).

- Price MachGen `Kling-v4` (Kling 4.0) reference-to-video (`R2V`) across all 6 public pricebook rows read 2026-12-17: 0.157 / 0.235 / 0.549 USD/s at 720p / 1080p / 2160p without input video (`has_input_video: null`), and 0.094 / 0.141 / 0.329 USD/s with reference video (`has_input_video: true`, 94000 / 141000 / 329000 micros `PER_SECOND`, no promotion), gross before the rows' 15% Generation Credit. With `src_video_urls`, billed seconds follow MachGen's `inputVideoMinBilledOutputMultiple: 2` floor: `max(ceil(input) + output, 2 * output)` using `costHints.inputDurationSeconds` (missing input length fails closed); `reference_video_operation: "edit"` bills the requested `duration_secs` (or `costHints.durationSeconds` for `-1` Smart) rather than source length; non-empty `video_config.element_ids` fails closed because video characters change the rate and billed seconds; `T2V` stays fail-closed. The R2V frontier board now lists MachGen `Kling-v4` under Kling 4.0. A recorded 720p 3 s SDR one-image R2V billed 0.471 USD gross, the estimate (ac-8m1qsq).

- Price WaveSpeed `bytedance/seedance-2.5-flash/image-to-video-turbo` at list $0.14 per second at `720p` and $0.16 per second at `1080p` (default 720p 5 s = $0.70; 720p 4 s = $0.56; 1080p 30 s = $4.80), on the requested duration (4–30 s). Per the model's llms.txt, page record (`base_price: 140000`, `min_price: 140000`, `discount_rate: 90`, `formula_shape: 5c63a729a79a6cbc`, `price_inputs: ["duration", "resolution"]`) and thirty-one free quotes read 2026-12-17 across 720p/1080p, 4–30 s, omitted defaults, `last_image` and `generate_audio`, those optional inputs add no separate charge, while off-enum resolutions (`480p`, `4k`, `720P`) and durations (3, 31, 4.5, `"4"`) are refused; payable is 90% of list with no published end date, so the table keeps the list. Unpublished resolutions and non-numeric durations fail closed. Slug `sd2p5flasht` and display `Seedance 2.5 Flash Turbo`. Dreamina Seedance 2.5 Flash (720p) is off the current I2V top-10 board, so no frontier row. The minimal 4 s 720p recording from `cat1.jpg` with `generate_audio: false` billed $$0.504 ($0.56 list at `discount_rate: 90`) (ac-m2xc34).

- Price fal `meta/muse-video-2/reference-to-video` at the model card's list rate of $0.08 per generated second at `720p` (default 5 s = $0.40, 4 s = $0.32, 10 s = $0.80, 30 s = $2.40), read 2026-12-17; audio is included, `aspect_ratio`, `reference_image_urls` and `reference_audio_urls` do not change the price, and an unknown resolution fails closed. The model page offers 50% off until 2027-01-01 and `GET /v1/models/pricing` reported the discounted $0.04 per second on 2026-12-17; the recorded 4 s 720p call guided by `cat1.jpg` billed 4 units (`x-fal-billable-units: 4`) at $0.04/s for $0.16 in `v1/models/usage`, half of list under the offer. Slug `musev2`, display `Muse Video 2`. Re-derives the R2V frontier snapshot for 2026-12-17 and maps fal under `Muse Video 2 (720p)` (#1, Elo 1260, 10/10 R2V rows) (ac-fajsaw).

- Price fal `meta/muse-video-2/image-to-video` at the model card's list rate of $0.08 per generated second at `720p` (default 5 s = $0.40, 4 s = $0.32, 10 s = $0.80, 30 s = $2.40), read 2026-12-17; audio is included, `aspect_ratio` does not change the price, and an unknown resolution fails closed. The model page offers 50% off until 2027-01-01 and `GET /v1/models/pricing` reported the discounted $0.04 per second on 2026-12-17; the recorded 4 s 720p call from `cat1.jpg` billed 4 units (`x-fal-billable-units: 4`) at $0.04/s for $0.16 in `v1/models/usage`, half of list under the offer. Slug `musev2`, display `Muse Video 2`. Refreshes the I2V frontier snapshot to 2026-12-17 (`MiniMax H3 (768p)` left the top 10, re-deriving R2V) and maps fal under `Muse Video 2 (720p)` (#3, Elo 1185) (ac-4ehwmj).

- Price fal `meta/muse-video-2/text-to-video` at the model card's list rate of $0.08 per generated second at `720p` (default 5 s = $0.40, 4 s = $0.32, 10 s = $0.80, 30 s = $2.40), read 2026-12-17; audio is included, `aspect_ratio` does not change the price, and an unknown resolution fails closed. The model page offers 50% off until 2027-01-01 and `GET /v1/models/pricing` reported the discounted $0.04 per second on 2026-12-17; the recorded 4 s 720p call billed 4 units (`x-fal-billable-units: 4`) at $0.04/s for $0.16 in `v1/models/usage`, half of list under the offer. Slug `musev2`, display `Muse Video 2`. Refreshes the T2V frontier snapshot to 2026-12-17 (re-deriving R2V) and maps fal under `Muse Video 2 (720p)` (#1, Elo 1260) (ac-0j4nqc).

- Price fal `meta/muse-video-2/continue-video` at the card's list $0.08 per second of input video processed plus $0.08 per second of new video (720p only), read 2026-12-17; the card's example, a 5 s input continued by 5 s, is $0.80. The new clip is `duration` (4–30 s, default 5); the input length, which the request does not carry, goes in `costHints.inputDurationSeconds`, and a missing length fails closed with a warning. Only the input's last 30 s are sent, so a longer input is estimated at 30 input seconds, with a warning. The card offers 50% off until Jan 1 (2027-01-01) and `GET /v1/models/pricing` reported $0.04 per second; the recorded 5 s input continued by 4 s billed 9 units, $0.36 at that offer ($0.72 at list). Slug `musev2`, display `Muse Video 2 Extend`. The V2V frontier's Muse Video 2 (720p) row (#1, captured 2026-12-17) adds the fal continue-video endpoint (ac-rtog65).

- Price fal `meta/muse-video-2/video-to-video` at the card's list $0.08 per second of input video processed plus $0.08 per second generated (720p only), read 2026-12-17. The output is `duration` (4–30 s, default 5); the input total, which the request does not carry, goes in `costHints.inputDurationSeconds`, and a missing input length or one above the published 30 s fails closed with a warning. The card offers 50% off until Jan 1 (2027-01-01) and `GET /v1/models/pricing` reported $0.04 per second; the recorded 5 s to 4 s edit billed 9 units, $0.36 at that offer ($0.72 at list). Slug `musev2`, display `Muse Video 2 Edit`. Refreshes the V2V frontier to 2026-12-17, where Muse Video 2 (720p) enters at #1 mapped to fal and HappyHorse-1.0 leaves (ac-in06a2).

- Price WaveSpeed `bytedance/seedance-2.5-flash/image-to-video-spicy` at list $0.12 per second at `480p` and $0.24 per second at `720p` (default 720p 5 s = $1.20; 480p 4 s = $0.48; 720p 30 s = $7.20), on the requested duration (4–30 s). Per the model's llms.txt, page record (`base_price: 240000`, `min_price: 120000`, `discount_rate: 90`, `formula_shape: a91750340917d168`, `price_inputs: ["duration", "resolution"]`) and nineteen free quotes read 2026-12-17 across 480p/720p, 4–30 s, omitted defaults, `prompt`, `last_image`, `generate_audio` and `seed`, those optional inputs add no separate charge, while off-enum resolutions (`1080p`, `4k`, `480P`) and durations (3, 31, 4.5, `"4"`) are refused; payable is 90% of list with no published end date, so the table keeps the list. Unpublished resolutions and non-numeric durations fail closed. Slug `sd2p5flashs` and display `Seedance 2.5 Flash Spicy`. Dreamina Seedance 2.5 Flash (720p) is off the current I2V top-10 board, so no frontier row. The minimal 4 s 480p recording from `cat1.jpg` with `generate_audio: false` and no prompt billed $0.432 ($0.48 list at `discount_rate: 90`) (ac-5awlrh).

- Price MachGen `Kling-v4` (Kling 4.0) image-to-video from the public pricebook read 2026-12-17: 0.157 / 0.235 / 0.549 USD per output second at 720p / 1080p / 2160p (157000 / 235000 / 549000 micros `PER_SECOND`, no promotion), gross before the rows' 15% Generation Credit. The rows have no audio, task-type or dynamic-range axis, so an end frame, HDR or a watermark bills the same; Smart duration (-1) needs `costHints.durationSeconds`. T2V and R2V fail closed until they are wired. Slug `kling4`, display "Kling 4.0". The MachGen entry now appears on the image-to-video frontier board's Kling 4.0 row. A recorded 720p 3 s image-to-video billed 0.471 USD gross, the estimate (ac-9vv7sa).

- Price WaveSpeed `wavespeed-ai/minimax-h3/reference-to-video` at list $0.05/$0.075/$0.10/$0.20 per second across `480p`/`540p`/`768p`/`1080p` (default `768p`) on the requested duration (3–15 s, default 5) plus the reference videos' combined footage (no minimum, 15 s maximum, rounded up; pass `costHints.inputDurationSeconds`), plus $0.02 for each reference image and each reference audio clip (480p 3 s with one image = $0.17; default 768p 5 s with one image = $0.52; 480p 10 s with two images and 5 s of reference video = $0.79). Per the model's llms.txt, page record (`base_price: 300000`, `min_price: 50000`, `discount_rate: 50`, `price_inputs: ["duration", "reference_audios", "reference_images", "reference_videos", "resolution"]`) and one hundred twelve free quotes read 2026-12-17 across `480p`/`540p`/`768p`/`1080p`, 3–15 s, 1–9 images, 1–3 audio clips, 3.0–24.12 s of reference video, all seven aspect ratios, `enable_prompt_expansion` and `seed`, those optional inputs add no separate charge, while off-enum resolutions (`2k`, `720p`, `480P`), durations (2, 16, 3.5, "5") and a tenth image, fourth video or fourth audio clip are refused; payable is 50% of list with no published end date, so the table keeps the list. Both open-weights MiniMax H3 reference-to-video rows now share the per-image/audio extra helper (no price change on Singularity). Unpublished resolutions, non-numeric durations, non-list references and reference videos without their length fail closed. Slug `mmh3` and display `MiniMax H3 Open Weights` (shared with the `wavespeed-ai/minimax-h3/image-to-video` and `text-to-video` siblings). The minimal 3 s 480p recording from `cat1.jpg` billed $0.085 ($0.17 list at `discount_rate: 50`). The R2V frontier maps WaveSpeed's open-weights route under MiniMax H3 (768p) (ac-8ejph1).

- Price MachGen MiniMax-H3 `RECAST` at $0.15 per output second at 768p, its only height, from the public pricebook row read 2026-12-17 (150,000 micros `PER_SECOND`, no duration band, no promotion, 0% Generation Credit). The billed seconds are `video_config.duration_secs`, the source's length rounded up (1–30); the source is not billed again, as the web app's price estimator shows and the 1 s recording's receipt confirmed (150,000 micros). `src_task_ids` does not hide the billed seconds for RECAST, and a request without `duration_secs` fails closed with a warning. The re-read also repeats every 2026-12-10 MiniMax-H3 row, so the H3 rates now cite 2026-12-17 (ac-kaw689).

- Price WaveSpeed `wavespeed-ai/minimax-h3-singularity/reference-to-video` at list $0.05/$0.075/$0.10/$0.20 per second across `480p`/`540p`/`768p`/`1080p` (default `768p`) on the requested duration (3–15 s, default 5) plus the reference videos' combined footage (no minimum, 15 s maximum, rounded up; pass `costHints.inputDurationSeconds`), plus $0.02 for each reference image and each reference audio clip (480p 3 s with one image = $0.17; default 768p 5 s with one image = $0.52; 768p 10 s with two images and 5 s of reference video = $1.54). Per the model's llms.txt, page record (`base_price: 300000`, `min_price: 50000`, `discount_rate: 50`, `price_inputs: ["duration", "reference_audios", "reference_images", "reference_videos", "resolution"]`) and one hundred twelve free quotes read 2026-12-17 across `480p`/`540p`/`768p`/`1080p`, 3–15 s, 1–9 images, 1–3 audio clips, 3.0–24.12 s of reference video, all seven aspect ratios, `enable_prompt_expansion` and `seed`, those optional inputs add no separate charge, while off-enum resolutions (`2k`, `720p`, `480P`), durations (2, 16, 3.5, "5") and a tenth image, fourth video or fourth audio clip are refused; payable is 50% of list with no published end date, so the table keeps the list. The shared MiniMax H3 reference-seconds helper now takes the per-route minimum (2 s for the MiniMax-hosted routes, no price change). Unpublished resolutions, non-numeric durations, non-list references and reference videos without their length fail closed. Slug `mmh3singularity` and display `MiniMax H3 Singularity` (shared with the Singularity image-to-video sibling). The minimal 3 s 480p recording from `cat1.jpg` billed $0.085 ($0.17 list at `discount_rate: 50`). The R2V frontier maps WaveSpeed's open-weights Singularity route under MiniMax H3 (768p) (ac-ong009).

- Price WaveSpeed `minimax/h3-lite/reference-to-video` at list $0.025 per second at `480p` and $0.04 per second at `768p` (default `768p`) on the requested duration (4–15 s, default 5) plus the reference videos' combined footage (2 s minimum, 15 s maximum, rounded up; pass `costHints.inputDurationSeconds`), plus $0.02 for each reference image after the fifth (default 768p 5 s with up to five images = $0.20; 480p 4 s = $0.10; 768p 15 s = $0.60; 768p 10 s with six images and 10 s of reference video = $0.82). Per the model's llms.txt, page record (`base_price: 40000`, `min_price: 25000`, `discount_rate: 100`, `price_inputs: ["duration", "reference_images", "reference_videos", "resolution"]`) and sixty-seven free quotes read 2026-12-17 across 480p/768p, 4–15 s, 1–9 images, 3.0–24.12 s of reference video, reference audio and all six aspect ratios, reference audio and `aspect_ratio` add no separate charge, while off-enum resolutions (`1080p`, `720p`, `480P`), durations (3, 16, 4.5, "5"), a tenth image and a fourth video are refused. Unpublished resolutions, non-numeric durations and reference videos without their length fail closed. Slug `mmh3lite` and display `MiniMax H3 Lite` (shared with the Lite text-to-video and image-to-video siblings). The minimal 4 s 480p recording from `cat1.jpg` billed $0.10 (`discount_rate: 100`). The R2V frontier maps WaveSpeed's Lite route under MiniMax H3 (768p) (ac-py72l5).

- Price WaveSpeed `minimax/h3-highspeed/reference-to-video` at list $0.06 per second at `768p` on the requested duration (4–15 s, default 5) plus the reference videos' combined footage (2 s minimum, 15 s maximum, rounded up; pass `costHints.inputDurationSeconds`), plus $0.03 for each reference image after the fifth (default 5 s with up to five images = $0.30; 4 s = $0.24; 10 s with six images and 10 s of reference video = $1.23). Per the model's llms.txt, page record (`base_price: 60000`, `min_price: 60000`, `discount_rate: 100`, `price_inputs: ["duration", "reference_images", "reference_videos"]`) and forty free quotes read 2026-12-17 across 4–15 s, 1–9 images, 3.0–24.12 s of reference video, reference audio and all six aspect ratios, reference audio and `aspect_ratio` add no separate charge, while off-enum durations (3, 16, 4.5, "5"), a tenth image and a fourth video are refused. Unpublished resolutions, non-numeric durations and reference videos without their length fail closed. The `minimax/h3/reference-to-video` row now shares the reference-seconds and extra-image helpers (no price change). Slug `mmh3hs` and display `MiniMax H3 Highspeed` (shared with the Highspeed text-to-video and image-to-video siblings). The minimal 4 s 768p recording from `cat1.jpg` billed $0.24 (`discount_rate: 100`). The R2V frontier maps WaveSpeed's Highspeed route under MiniMax H3 (768p) (ac-nmm7da).

- Price WaveSpeed `wavespeed-ai/minimax-h3/text-to-video` at list $0.04/$0.06/$0.08/$0.16 per second across `480p`/`540p`/`768p`/`1080p` (default 768p 5 s = $0.40; 480p 3 s = $0.12; 1080p 15 s = $2.40), on the requested duration (3–15 s). Per the model's llms.txt, page record (`base_price: 80000`, `min_price: 40000`, `discount_rate: 50`, `price_inputs: ["duration", "resolution"]`) and fifty-two free quotes read 2026-12-17 across `480p`/`540p`/`768p`/`1080p`, 3–15 s, omitted defaults, all seven aspect ratios (`16:9`/`9:16`/`1:1`/`4:3`/`3:4`/`21:9`/`9:21`), `enable_prompt_expansion` and `seed`, those optional inputs add no separate charge, while off-enum resolutions (`2k`, `720p`, `480P`) and durations (2, 16, 3.5, "5") are refused; payable is 50% of list with no published end date, so the table keeps the list. Unpublished resolutions and non-numeric durations fail closed. Slug `mmh3` and display `MiniMax H3 Open Weights` (shared with the `wavespeed-ai/minimax-h3/image-to-video` sibling). The minimal 3 s 480p recording billed $0.06 ($0.12 list at `discount_rate: 50`). The T2V frontier maps WaveSpeed's open-weights route under MiniMax H3 (768p) (#6) (ac-xcmhqy).

- Price WaveSpeed `minimax/h3-lite/text-to-video` at list $0.025 per second at `480p` and $0.04 per second at `768p` (default 768p 5 s = $0.20; 480p 4 s = $0.10; 768p 15 s = $0.60), on the requested duration (4–15 s). Per the model's llms.txt, page record (`base_price: 40000`, `min_price: 25000`, `discount_rate: 100`, `price_inputs: ["duration", "resolution"]`) and thirty-four free quotes read 2026-12-17 across 480p/768p, 4–15 s, omitted defaults and all six aspect ratios (`21:9`/`16:9`/`4:3`/`1:1`/`3:4`/`9:16`), `aspect_ratio` adds no separate charge, while off-enum resolutions (720p, 1080p) and durations (3, 16, 4.5, "5") are refused. Unpublished resolutions and non-numeric durations fail closed. Slug `mmh3lite` and display `MiniMax H3 Lite` (shared with the `minimax/h3-lite/image-to-video` sibling). The minimal 4 s 480p recording billed $0.10 (`discount_rate: 100`). The T2V frontier maps WaveSpeed's Lite route under MiniMax H3 (768p) (#6) (ac-a4g7bb).

- Price WaveSpeed `minimax/h3-highspeed/text-to-video` at list $0.06 per second at `768p` (default 5 s = $0.30; 4 s = $0.24; 15 s = $0.90), on the requested duration (4–15 s). Per the model's llms.txt, page record (`base_price: 60000`, `min_price: 60000`, `discount_rate: 100`, `price_inputs: ["duration"]`) and twenty-one free quotes read 2026-12-17 across 4–15 s, omitted defaults and all six aspect ratios (`21:9`/`16:9`/`4:3`/`1:1`/`3:4`/`9:16`), `aspect_ratio` adds no separate charge, while off-enum durations (3, 16, 4.5, "5") are refused. Unpublished resolutions and non-numeric durations fail closed. Slug `mmh3hs` and display `MiniMax H3 Highspeed` (shared with the `minimax/h3-highspeed/image-to-video` sibling). The minimal 4 s 768p recording billed $0.24 (`discount_rate: 100`). The T2V frontier maps WaveSpeed's Highspeed route under MiniMax H3 (768p) (#6) (ac-oimpj4).

- Price WaveSpeed `wavespeed-ai/minimax-h3/image-to-video` at list $0.04/$0.06/$0.08/$0.16 per second across `480p`/`540p`/`768p`/`1080p` (default 768p 5 s = $0.40; 480p 3 s = $0.12; 1080p 15 s = $2.40), on the requested duration (3–15 s). Per the model's llms.txt, page record (`base_price: 80000`, `min_price: 40000`, `discount_rate: 50`, `price_inputs: ["duration", "resolution"]`) and forty-six free quotes read 2026-12-17 across `480p`/`540p`/`768p`/`1080p`, 3–15 s, omitted defaults, `last_image`, `enable_prompt_expansion` and `seed`, those optional inputs add no separate charge, while off-enum resolutions (`2k`, `720p`, `480P`) and durations (2, 16, 3.5, "5") are refused; payable is 50% of list with no published end date, so the table keeps the list. Unpublished resolutions and non-numeric durations fail closed. Slug `mmh3` (shared with the `wavespeed-ai/minimax-h3/video-edit` sibling) and display `MiniMax H3 Open Weights`. The minimal 3 s 480p recording from `cat1.jpg` billed $0.06 ($0.12 list at `discount_rate: 50`). The I2V frontier maps WaveSpeed's open-weights route under MiniMax H3 (768p) (#10) (ac-0bl8jo).

- Price WaveSpeed `wavespeed-ai/minimax-h3-singularity/image-to-video` at list $0.05/$0.075/$0.10/$0.20 per second across `480p`/`540p`/`768p`/`1080p` (default 768p 5 s = $0.50; 480p 3 s = $0.15; 1080p 15 s = $3.00), on the requested duration (3–15 s). Per the model's llms.txt, page record (`base_price: 100000`, `min_price: 50000`, `discount_rate: 50`, `price_inputs: ["duration", "resolution"]`) and forty-six free quotes read 2026-12-17 across `480p`/`540p`/`768p`/`1080p`, 3–15 s, omitted defaults, `last_image`, `enable_prompt_expansion` and `seed`, those optional inputs add no separate charge, while off-enum resolutions (`2k`, `720p`, `480P`) and durations (2, 16, 3.5, "5") are refused; payable is 50% of list with no published end date, so the table keeps the list. Unpublished resolutions and non-numeric durations fail closed. Slug `mmh3singularity` and display `MiniMax H3 Singularity`. The minimal 3 s 480p recording from `cat1.jpg` billed $0.075 ($0.15 list at `discount_rate: 50`). The I2V frontier maps WaveSpeed's open-weights Singularity route under MiniMax H3 (768p) (#10) (ac-krge16).

- Price WaveSpeed `minimax/h3-lite/image-to-video` at list $0.025 per second at `480p` and $0.04 per second at `768p` (default 768p 5 s = $0.20; 480p 4 s = $0.10; 768p 15 s = $0.60), on the requested duration (4–15 s). Per the model's llms.txt, page record (`base_price: 40000`, `min_price: 25000`, `discount_rate: 100`, `price_inputs: ["duration", "resolution"]`) and thirty-one free quotes read 2026-12-17 across 480p/768p, 4–15 s, omitted defaults and `last_image`, first-frame and optional last-frame images add no separate charge, while off-enum resolutions (2k, 1080p, 720p, 480P) and durations (3, 16, 4.5, "5") are refused. Unpublished resolutions and non-numeric durations fail closed. Slug `mmh3lite` and display `MiniMax H3 Lite`. The minimal 4 s 480p recording from `cat1.jpg` billed $0.10 (`discount_rate: 100`). The I2V frontier maps WaveSpeed's Lite route under MiniMax H3 (768p) (#10) (ac-tjzyws).

- Price WaveSpeed `minimax/h3-highspeed/image-to-video` at list $0.06 per second at `768p` (default 5 s = $0.30; 4 s = $0.24; 15 s = $0.90), on the requested duration (4–15 s). Per the model's llms.txt, page record (`base_price: 60000`, `min_price: 60000`, `discount_rate: 100`, `price_inputs: ["duration"]`) and fifteen free quotes read 2026-12-17 across 4–15 s, omitted defaults and `last_image`, first-frame and optional last-frame images add no separate charge, while off-enum durations (3, 16, 4.5) are refused. Unpublished resolutions and non-numeric durations fail closed. Slug `mmh3hs` and display `MiniMax H3 Highspeed`. The minimal 4 s 768p recording from `cat1.jpg` billed $0.24 (`discount_rate: 100`). The I2V frontier maps WaveSpeed's Highspeed route under MiniMax H3 (768p) (#10) (ac-szst43).

- Price WaveSpeed `alibaba/wan-3.0/video-extend` at list $0.05/$0.10/$0.20 per second for 480p/720p/1080p (default 720p, 5 s = $0.50), reusing `wan3p0VideoPricing`. Per the model's llms.txt, billing is based only on the newly generated extension duration (rounded up to whole seconds and limited to 2–30 s); the source video duration is not billed. Eighteen free quotes read 2026-12-17 (`discount_rate: 90`, no published end date) agree across 480p/720p/1080p, 2/5/10/30 s, `last_image`, `enable_prompt_expansion`, `generate_audio`, `seed`, and 3/4/5.06/8.04 s source clips; six more priced requests the schema refuses or strips (missing video or prompt, an empty body at the 720p 5 s defaults, an unknown field, out-of-range seeds) and four off-range or off-enum ones were refused. Slug `wan3p0` and display `Wan 3.0 Extend`. The minimal 2 s 480p recording billed $0.09 ($0.10 list at `discount_rate: 90`). The V2V frontier maps WaveSpeed's standard video extend under Wan 3.0 (#2) (ac-xk86fu).

- Price WaveSpeed `alibaba/wan-3.0-prime/video-extend` at list $0.07/$0.14/$0.28 per second for 480p/720p/1080p (default 720p, 5 s = $0.70), reusing `wan3p0PrimeVideoPricing`. Per the model's llms.txt, billing is based only on the newly generated extension duration (rounded up to whole seconds and clamped to 2–30 s); retained source video duration is not billed. Eighteen free quotes read 2026-12-17 (`discount_rate: 90`, no published end date) agree across 480p/720p/1080p, 2/5/10/30 s, `last_image`, `enable_prompt_expansion`, `generate_audio`, `seed`, and 3/4/5.06/8.04 s source clips. Slug `wan3p0p` and display `Wan 3.0 Prime Extend`. The minimal 2 s 480p recording billed $0.126 ($0.14 list at `discount_rate: 90`). The V2V frontier maps WaveSpeed's Prime video extend under Wan 3.0 (#2) (ac-ct2kp3).

- Price WaveSpeed `black-forest-labs/flux-3.1-video/reference-to-video` at list $0.13/$0.23/$0.30/$0.44 per output second in `quality` mode and $0.11/$0.21/$0.28/$0.42 in `fast` mode across `720p`/`1080p`/`2k`/`4k` (defaults: `quality`, `720p`, 5 s = $0.65), on the requested duration (5–20 s). The model's llms.txt and twenty-one free quotes read 2026-12-17 (discount_rate 100) agree, including 7 s, 13 s and 20 s; reference images, videos and audio do not change the price (llms.txt: "references add no separate charge"). Invalid `mode`, `resolution` or a non-numeric `duration` fails closed. Slug `flux3p1v` and display `FLUX 3.1 Video` (shared with fal `blackforestlabs/flux-3.1/reference-to-video`). The 5 s 720p `fast` recording with one reference image billed $0.55 (ac-ob56ry).

- Price WaveSpeed `black-forest-labs/flux-3.1-video/image-to-video` at list $0.12/$0.22/$0.28/$0.41 per output second in `quality` mode and $0.10/$0.20/$0.26/$0.39 in `fast` mode across `720p`/`1080p`/`2k`/`4k` (defaults: `quality`, `720p`, 5 s = $0.60), on the requested duration (5–20 s). The model's llms.txt and sixteen free quotes read 2026-12-17 (discount_rate 100) agree, including 7 s, 13 s and 20 s; input image dimensions do not change the price. Invalid `mode`, `resolution` or a non-numeric `duration` fails closed. Slug `flux3p1v` and display `FLUX 3.1 Video` (shared with fal `blackforestlabs/flux-3.1/image-to-video`). The 5 s 720p `fast` recording from `cat1.jpg` billed $0.50 (ac-kmh2mi).

- Price WaveSpeed `black-forest-labs/flux-3.1-video/text-to-video` at list $0.12/$0.22/$0.28/$0.41 per output second in `quality` mode and $0.10/$0.20/$0.26/$0.39 in `fast` mode across `720p`/`1080p`/`2k`/`4k` (defaults: `quality`, `720p`, 5 s = $0.60), on the requested duration (5–20 s). The model's llms.txt and seventeen free quotes read 2026-12-16 (discount_rate 100) agree, including 7 s, 13 s and 20 s; aspect ratio does not change the price. Invalid `mode`, `resolution` or a non-numeric `duration` fails closed. Slug `flux3p1v` and display `FLUX 3.1 Video` (shared with fal `blackforestlabs/flux-3.1/text-to-video`). The 5 s 720p `fast` recording billed $0.50 (ac-m02cjr).

- Price WaveSpeed `alibaba/happywan-prime/image-to-video-spicy` at list $0.07/$0.14/$0.28 per output second for 480p/720p/1080p (default 720p, 5 s = $0.70), verified by llms.txt and eighteen free quotes read 2026-12-16 with `discount_rate: 100` (no promotion, unlike the plain route's 5% off). Prompt, last frame, aspect ratio and audio do not change the price; invalid duration or resolution fails closed. Slug `hwps` and display `HappyWan Prime Spicy`. The minimal 2 s 480p recording from `cat1.jpg` with no prompt billed $0.14. The I2V frontier maps WaveSpeed's Prime Spicy route under HappyWan (#1) (ac-doc4d4).

- Price WaveSpeed `alibaba/happywan/image-to-video-spicy` at list $0.05/$0.10/$0.20 per output second for 480p/720p/1080p (default 720p, 5 s = $0.50), verified by llms.txt and eighteen free quotes read 2026-12-16 with `discount_rate: 100` (no promotion, unlike the plain route's 5% off). Prompt, last frame, aspect ratio and audio do not change the price; invalid duration or resolution fails closed. Slug `hws` and display `HappyWan Spicy`. The minimal 2 s 480p recording from `cat1.jpg` with no prompt billed $0.10. The I2V frontier maps WaveSpeed's Spicy route under HappyWan (#1) (ac-kcju57).

- Price Alibaba `happywan-prime` 4K at International (Singapore) rates: output $0.51 per second (SDR) and $0.59 (`dynamic_range: "hdr"`), reference-video input $0.31 for both (`asOf: "2026-12-16"`). HappyWan pricing gains an optional `dynamic_range` selector: `sdr` keeps the resolution key, `hdr` adds `|hdr`, so HDR below 4K and 4K on `happywan` fail closed. China (Beijing) and Global list $0.466398/$0.537065 output and $0.279839 input and are not bundled. The HappyWan frontier rows now show `happywan-prime` at 0.068-0.59 USD/s (ac-uqjtb0).

- Price WaveSpeed `black-forest-labs/flux-3.1-video/video-edit` at list $0.13/$0.23/$0.30/$0.44 per billed second in `quality` mode and $0.11/$0.21/$0.28/$0.42 in `fast` mode across `720p`/`1080p`/`2k`/`4k` (defaults: `quality`, `720p`). Per the model's llms.txt, billed seconds equal the input video duration rounded up to whole seconds and clamped to 5–20 s. Twenty free quotes read 2026-12-16 (discount_rate 100) agree across 3 s and 4 s clips (billed at the 5 s minimum, explaining the change from the 2026-12-10 3 s quote of $0.33 to $0.55), 5.06 s (6 s) and 8.04 s (9 s), and confirm that up to 7 reference images add no surcharge. Without `costHints.inputDurationSeconds` or on invalid `mode`/`resolution` the estimate fails closed. Slug `flux3p1v` (shared with fal `blackforestlabs/flux-3.1/*`) and display `FLUX 3.1 Video Edit`. The 720p `fast` recording of the 3 s cat clip billed $0.55. The V2V frontier maps WaveSpeed under FLUX 3.1 (Quality) (#5), beside fal (ac-5nfmu3).

- Price WaveSpeed `pixverse/pixverse-v7/reference-to-video` at list $0.04/$0.08/$0.16/$0.30 per billed second for 480p/720p/1080p/2k (default 720p, 5 s). Per the model's llms.txt, billed seconds are the output duration plus the reference videos' combined length, rounded up once and capped at 30 s. Twenty-eight free quotes read 2026-12-16 (discount_rate 100) agree: 8.04 s + 5.06 s of reference video bill 14 s (not 9 s + 6 s), and 32.16 s or 40.2 s bill the 30 s cap. Reference images, reference audio, aspect ratio, seed and generated audio do not change the price, and an empty body quotes $0.40. The request carries reference videos only as URLs, so callers pass their combined length as `costHints.inputDurationSeconds`; without it a request with `videos` fails closed. The shared `referenceVideosWarn` helper now takes the request key that lists the reference videos. Slug `pixv7` and display `PixVerse V7`, shared with kie and fal; the 3 s 480p recording from one reference image billed $0.12 (ac-vq9e3p).

- Price WaveSpeed `pixverse/pixverse-v7/image-to-video` at list $0.04/$0.08/$0.16/$0.30 per output second for 480p/720p/1080p/2k (default 720p, 5 s), from the model's llms.txt tables and twenty free quotes read 2026-12-16 (discount_rate 100) covering every resolution from 3 to 60 s; `image`, `generate_audio_switch` and `seed` do not change the price, and an empty body quotes $0.40. Slug `pixv7` and display `PixVerse V7`, shared with kie and fal; the 3 s 480p recording billed $0.12 (ac-hm52pa).

- Price WaveSpeed `pixverse/pixverse-v7/text-to-video` at list $0.04/$0.08/$0.16/$0.30 per output second for 480p/720p/1080p/2k (default 720p, 5 s), from the model's llms.txt tables and twenty free quotes read 2026-12-16 (discount_rate 100) covering every resolution from 3 to 60 s; `generate_audio_switch`, `aspect_ratio` and `seed` do not change the price, and an empty body quotes $0.40. Slug `pixv7` and display `PixVerse V7`, shared with kie and fal; the 3 s 480p recording billed $0.12 (ac-p3reaj).

- Price WaveSpeed `alibaba/happywan-prime/talking-avatar` at list $0.07/$0.14/$0.28 per billed second for 480p/720p/1080p (default 720p). Per the model's llms.txt, billed seconds equal the processed audio's duration, rounded up to whole seconds and held to 2–45 s. Twenty-seven free quotes read 2026-12-16 (discount_rate 95, no published end date) agree across a 0.5 s tone (the 2 s minimum), a 2.07 s clip (3 s), the 5.95 s dialogue (6 s), 12 s of music and a 372.72 s song (the 45 s cap). `image` and `prompt` do not change the price. The request carries the audio only as a URL, so callers pass its length as `costHints.durationSeconds`; without it the estimate fails closed. Slug `hwp` and display `HappyWan Prime Talking Avatar`; the 6 s 480p recording billed $0.399 ($0.42 list at WaveSpeed's 5% promotion) (ac-pck2mz).

- Price WaveSpeed `alibaba/happywan/talking-avatar` at list $0.05/$0.10/$0.20 per billed second for 480p/720p/1080p (default 720p). Per the model's llms.txt, billed seconds equal the processed audio's duration, rounded up to whole seconds and held to 2–45 s. Twenty-seven free quotes read 2026-12-16 (discount_rate 95, no published end date) agree across a 0.5 s tone (the 2 s minimum), a 2.07 s clip (3 s), the 5.95 s dialogue (6 s), 12 s of music and a 372.72 s song (the 45 s cap). `image` and `prompt` do not change the price. The request carries the audio only as a URL, so callers pass its length as `costHints.durationSeconds`; without it the estimate fails closed. Slug `hw` and display `HappyWan Talking Avatar`; the 6 s 480p recording billed $0.285 ($0.30 list at WaveSpeed's 5% promotion) (ac-mf3s11).

- Price WaveSpeed `alibaba/happywan-prime/motion-control` at list $0.112/$0.224/$0.448 per billed second for 480p/720p/1080p (default 720p), 1.6 times the Prime image-to-video rates. Per the model's llms.txt, billed seconds equal the reference video's duration, rounded up to whole seconds and held to 2–45 s. Twenty-four free quotes read 2026-12-16 (discount_rate 95, no published end date) agree across 3 s, 4 s, 5.06 s (6 s) and 8.04 s (9 s) clips, the last quoting $1.007999 for $1.008. `reference_images`, `prompt` and `generate_audio` do not change the price. Without `costHints.inputDurationSeconds` the estimate fails closed. Slug `hwp` and display `HappyWan Prime Motion Control`; the 3 s 480p recording billed $0.3192 ($0.336 list at WaveSpeed's 5% promotion) (ac-bbz9pt).

- Price WaveSpeed `alibaba/happywan/motion-control` at list $0.10/$0.20/$0.40 per billed second for 480p/720p/1080p (default 720p). Per the model's llms.txt, billed seconds equal the reference video's duration, rounded up to whole seconds and held to 2–45 s. Fourteen free quotes read 2026-12-16 (discount_rate 95, no published end date) agree across 3 s, 4 s, 5.06 s (6 s) and 8.04 s (9 s) clips. `reference_images`, `prompt` and `generate_audio` do not change the price. Without `costHints.inputDurationSeconds` the estimate fails closed. Slug `hw` and display `HappyWan Motion Control`; the 3 s 480p recording billed $0.285 ($0.30 list at WaveSpeed's 5% promotion) (ac-4ovk91).

- Price WaveSpeed `alibaba/happywan-prime/video-extend` at list $0.07/$0.14/$0.28 per billed second for 480p/720p/1080p (default 720p, 5 new seconds), the Prime image-to-video rates. Per the model's llms.txt, the billed seconds are the requested new seconds plus 60% of the source's length, rounded up and held to 2–45 s, for forward or backward, or 1.6 times the source's length (input at 60% plus the whole extended video as output) with `direction: "both"`. Twenty-one free quotes read 2026-12-16 (discount_rate 95, no published end date) agree, including 5.06 s + 5 s billing 8.6 s (14.6 s with both), 8.04 s + 2 s quoting $0.517999 for $0.518, and 3 s + 45 s quoting 46.8 s although the field docs cap the total at 45 s. `generate_audio` does not change the price. Without `costHints.inputDurationSeconds` the estimate fails closed. Slug `hwp` and display `HappyWan Prime Extend`, shared with fal `alibaba/happy-wan/prime/extend-video`; the 480p recording adding 2 s to the 3 s cat clip billed $0.2527 ($0.266 list at WaveSpeed's 5% promotion) (ac-rufw6v).

- Price WaveSpeed `alibaba/happywan/video-extend` at list $0.05/$0.10/$0.20 per billed second for 480p/720p/1080p (default 720p, 5 new seconds). Per the model's llms.txt, the billed seconds are the source's length, rounded up and held to 2–45 s, plus the requested new seconds; with `direction: "both"` the source counts twice. Twenty-one free quotes read 2026-12-16 (discount_rate 95, no published end date) agree, including 5.06 s + 5 s billing 11 s (17 s with both) and 3 s + 45 s quoting 48 s although the field docs cap the total at 45 s. `generate_audio` does not change the price. Without `costHints.inputDurationSeconds` the estimate fails closed. Slug `hw` and display `HappyWan Extend`, shared with fal `alibaba/happy-wan/extend-video` (ac-vcpm9o).

- Price WaveSpeed `alibaba/happywan-prime/reference-to-video` at list $0.07/$0.14/$0.28 per billed second for 480p/720p/1080p, defaulting to 720p and 5 s ($0.70). Per the model's llms.txt, the billed seconds are the output plus 60% of the reference videos' combined length, rounded up after summing and capped at 45 s; 24 free quotes read 2026-12-16 (discount_rate 95, no published end date) agree, including 8.04 s + 5.06 s of reference video billing 14 s at 0.6x ($0.728 with 2 s output at 480p) and 48.24 s billing the 45 s cap ($2.03 with 2 s output at 480p). Reference images, reference audio, aspect ratio and `generate_audio` do not change the price. A request with reference videos and no `costHints.inputDurationSeconds` fails closed. Slug `hwp` and display `HappyWan Prime`, shared with fal `alibaba/happy-wan/prime/reference-to-video`; the 2 s 480p recording billed $0.133 ($0.14 list at WaveSpeed's 5% promotion) (ac-qr6ndb).

- Price WaveSpeed `alibaba/happywan/reference-to-video` at list $0.05/$0.10/$0.20 per billed second for 480p/720p/1080p, defaulting to 720p and 5 s ($0.50). Per the model's llms.txt, the billed seconds are the output plus the reference videos' combined length, rounded up after summing and capped at 45 s; 24 free quotes read 2026-12-16 (discount_rate 95, no published end date) agree, including 8.04 s + 5.06 s of reference video billing 14 s and 48.24 s billing 45 s. Reference images, reference audio, aspect ratio and `generate_audio` do not change the price. A request with reference videos and no `costHints.inputDurationSeconds` fails closed. Slug `hw` and display `HappyWan`, shared with fal `alibaba/happy-wan/reference-to-video`; the 2 s 480p recording billed $0.095 ($0.10 list at WaveSpeed's 5% promotion) (ac-i4950c).

- Price fal `blackforestlabs/flux-3.1/fast/reference-to-video` at the model card's list rates, read 2026-12-16: $0.11/$0.21/$0.28/$0.42 per second at 720p/1080p/1440p/2160p (default 720p), above Fast text-to-video and image-to-video and below Quality reference-to-video. The card bills only the resolution and the output length: reference images, videos and audio are not billed. A numeric duration prices as given; the `auto` default needs `costHints.durationSeconds`, and an unknown resolution fails closed. The card offers 50% off until 2026-12-23 at 08:00 UTC, then 25% off until 2027-01-06 at 08:00 UTC, and the pricing API reported the discounted $0.055 per second; the recorded 720p, 5 s call from one reference image billed 5 units at that rate, $0.275, and the wallet dropped by exactly that. Slug `flux3p1vf`, display `FLUX 3.1 Video (Fast)` (ac-vz67gp).

- Price WaveSpeed `alibaba/happywan-prime/text-to-video` at list $0.07/$0.14/$0.28 per output second for 480p/720p/1080p, defaulting to 720p and 5 s ($0.70), the HappyWan Prime image-to-video rates (same page record shape). The model's llms.txt table and 15 free quotes read 2026-12-16 (discount_rate 95, no published end date) agree. Aspect ratio and audio do not change the price. Slug `hwp` and display `HappyWan Prime`, shared with KIE `happywan/video-prime`; the 2 s 480p recording billed $0.133 ($0.14 list at WaveSpeed's 5% promotion) (ac-kj7b1k).

- Price fal `blackforestlabs/flux-3.1/fast/image-to-video` at the model card's list rates, read 2026-12-16, which match FLUX 3.1 Video Fast text-to-video: $0.10/$0.20/$0.26/$0.39 per second at 720p/1080p/1440p/2160p (default 720p), below the Quality image-to-video rates; the opening image and the aspect ratio do not change the price. A numeric duration prices as given; the `auto` default needs `costHints.durationSeconds`, and an unknown resolution fails closed. The card offers 50% off until 2026-12-23 at 08:00 UTC, then 25% off until 2027-01-06 at 08:00 UTC, and the pricing API reported the discounted $0.05 per second; the recorded 720p, 5 s call from one image billed 5 units at that rate, $0.25, and the wallet dropped by exactly that. Slug `flux3p1vf`, display `FLUX 3.1 Video (Fast)` (ac-f9euv6).

- Price WaveSpeed `alibaba/happywan/text-to-video` at list $0.05/$0.10/$0.20 per output second for 480p/720p/1080p, defaulting to 720p and 5 s ($0.50), the HappyWan image-to-video rates (same page record). The model's llms.txt table and 15 free quotes read 2026-12-16 (discount_rate 95, no published end date) agree. Aspect ratio and audio do not change the price. Slug `hw` and display `HappyWan`, shared with KIE `happywan/video`; the 2 s 480p recording billed $0.095 ($0.10 list at WaveSpeed's 5% promotion) (ac-sxumgo).

- Price fal `blackforestlabs/flux-3.1/fast/text-to-video` at the model card's list rates, read 2026-12-16: $0.10/$0.20/$0.26/$0.39 per second at 720p/1080p/1440p/2160p (default 720p), below the Quality text-to-video rates. The card bills only the resolution and the output length; aspect ratio does not change the price. A numeric duration prices as given; the `auto` default needs `costHints.durationSeconds`, and an unknown resolution fails closed. The card offers 50% off until 2026-12-23 at 08:00 UTC, then 25% off until 2027-01-06 at 08:00 UTC, and the pricing API reported the discounted $0.05 per second; the recorded 720p, 5 s call billed 5 units at that rate, $0.25, and the wallet dropped by exactly that. Slug `flux3p1vf`, display `FLUX 3.1 Video (Fast)` (ac-0buxc7).

- Price WaveSpeed `alibaba/happywan-prime/video-edit` at list $0.07/$0.14/$0.28 per billed second for 480p/720p/1080p (default 720p), the Prime image-to-video rates. Per the model's llms.txt, the input clip's length, rounded up and held to 2–45 s, bills 1.6 times, once at 60% of the rate as input and once as output, so a 3 s clip costs $0.336/$0.672/$1.344. Eleven free quotes read 2026-12-16 (discount_rate 95, no published end date) agree. Reference images, reference audio and `generate_audio` do not change the price. Without `costHints.inputDurationSeconds` the estimate fails closed. Slug `hwp` and display `HappyWan Prime Edit`, shared with fal `alibaba/happy-wan/prime/edit-video`; the 3 s 480p recording billed $0.3192 ($0.336 list at WaveSpeed's 5% promotion) (ac-yxpg7r).

- Price fal `blackforestlabs/flux-3.1/reference-to-video` at the model card's list rates, read 2026-12-16: $0.13/$0.23/$0.30/$0.44 per second at 720p/1080p/1440p/2160p (default 720p), above the text-to-video and image-to-video rates. The card bills only the resolution and the output length: reference images, videos and audio are not billed. A numeric duration prices as given; the `auto` default needs `costHints.durationSeconds`, and an unknown resolution fails closed. The card offers 50% off until 2026-12-23 at 08:00 UTC, then 25% off until 2027-01-06 at 08:00 UTC, and the pricing API reported the discounted $0.065 per second; the recorded 720p, 5 s call from one reference image billed 5 units at that rate, $0.325, and the wallet dropped by exactly that. Slug `flux3p1v`, display `FLUX 3.1 Video`. The frontier video-to-video board maps FLUX 3.1 (Quality), #5 (1169 Elo), to this endpoint, since its `video_urls` take a clip to edit; the derived reference-to-video board does not list the model, which is on neither the text-to-video nor the image-to-video top 10 (ac-um9d4b).

- Price fal `pixverse/v7/reference-to-video` at the model card's rates, read 2026-12-16: $0.03552/$0.07104/$0.14208/$0.2664 per billed second at 480p/720p/1080p/2k (default 720p), the text-to-video rates. Billed seconds are the output duration (default 5, integers 3-60) plus the reference videos' combined length, rounded up to the next whole second, so the card's example of 5 s out with 5 s of reference video at 720p prices at $0.7104. The request carries no clip lengths, so a non-empty `video_references` takes its total from `costHints.inputDurationSeconds`; without it, above the published 30 s combined, or when `video_references` is not an array, the estimate fails closed with a warning. Image references, audio references and generated audio add no charge. Slug `pixv7` and display `PixVerse V7`, shared with the other PixVerse V7 entries. Maps fal under PixVerse V7 (#1) on the derived R2V frontier. A recorded 3 s 480p request from one reference image billed 24 fal units at $0.00444 ($0.10656), which the estimate matches (ac-vo7r3s).

- Price fal `blackforestlabs/flux-3.1/image-to-video` at the model card's list rates, read 2026-12-16, which match FLUX 3.1 Video text-to-video: $0.12/$0.22/$0.28/$0.41 per second at 720p/1080p/1440p/2160p (default 720p); the opening image and the aspect ratio do not change the price. A numeric duration prices as given; the `auto` default needs `costHints.durationSeconds`, and an unknown resolution fails closed. The card offers 50% off until 2026-12-23 at 08:00 UTC, then 25% off until 2027-01-06 at 08:00 UTC, and the pricing API reported the discounted $0.06 per second; the recorded 720p, 5 s call from one image billed 5 units at that rate, $0.30, and the wallet dropped by exactly that. Slug `flux3p1v`, display `FLUX 3.1 Video` (ac-xeor82).

- Firecrawl `POST v2.scrape` is metered in Firecrawl credits (tier `expensive`), with Hirebase's per-capability credit table from its Alexandria OpenAPI, read 2026-12-16, in the billing reason: `jobs/search` 2 per job returned, at most `limit`, up to `insights/salary-benchmark` at 168. A credit has no single USD value (a free-plan credit costs nothing), so no USD estimate is quoted. `extractActual` reads a Firecrawl answer's `data.creditsCost` as `usage.credits`, with a warning instead of a stated USD charge; the recorded `jobs/search` call reads 2 credits (ac-4yfjp2).

- Firecrawl `GET v2.team.creditUsage` is classified as a free team credit balance read (billing `free`, tier `cheap`) (ac-4yfjp2).

- Price fal `blackforestlabs/flux-3.1/text-to-video` at the model card's list rates of $0.12/$0.22/$0.28/$0.41 per second at 720p/1080p/1440p/2160p (default 720p), read 2026-12-16; audio is included and aspect ratio does not change the price. A numeric duration prices as given; the `auto` default needs `costHints.durationSeconds`, and an unknown resolution fails closed. The card offers 50% off until 2026-12-23 at 08:00 UTC, then 25% off until 2027-01-06 at 08:00 UTC, and the pricing API reported the discounted $0.06 per second; the recorded 720p, 5 s call billed 5 units at that rate, $0.30, and the wallet dropped by exactly that. Slug `flux3p1v`, display `FLUX 3.1 Video` (ac-u4wqo2).

- Price fal `alibaba/happy-wan/us/prime/extend-video` at the model card's list rates, read 2026-12-16, which match Prime extend-video: the new segment at $0.068/$0.14/$0.28 per second at 480p/720p/1080p (default 1080p), and the source video plus any extra reference video at the input rates of $0.0408/$0.084/$0.168 for the output resolution. It reuses the Prime extend-video helpers, so the card's example, a 10 s source extended by 5 s at 1080p for $3.08, prices exactly, `duration: null` needs `costHints.durationSeconds`, and the source plus any `reference_video_urls` must be declared together in `costHints.inputDurationSeconds` (fails closed without it or above 45 s). The recorded 480p, 2 s extension of a 3.000 s clip billed 5.168 units at $0.025 (2 s out at 1.36 units a second, 3 s in at 0.816), $0.1292, half of list under the card's 50% offer ending 2027-01-14 at 00:00 UTC; the wallet dropped by exactly that. Slug `hwp`, display `HappyWan Prime US Extend`. Maps fal under HappyWan on the V2V frontier (ac-xaesqa).

- Price fal `alibaba/happy-wan/prime/extend-video` at the model card's list rates, read 2026-12-16: the new segment at $0.068/$0.14/$0.28 per second at 480p/720p/1080p (default 1080p), and the source video plus any extra reference video at the input rates of $0.0408/$0.084/$0.168 for the output resolution, as for Prime edit-video. The card's example, a 10 s source extended by 5 s at 1080p for $3.08, prices exactly. The new segment's length is the request's `duration` (default 5; `null` needs `costHints.durationSeconds`). The source plus any `reference_video_urls` must be declared together in `costHints.inputDurationSeconds`; without it, or above the published 45 s total, the estimate fails closed with a warning that names the input rate. The recorded 480p, 2 s extension of a 3.000 s clip billed 5.168 units at $0.025 (2 s out at 1.36 units a second, 3 s in at 0.816), $0.1292, half of list under the card's 50% offer ending 2027-01-14 at 00:00 UTC; the wallet dropped by exactly that. Slug `hwp`, display `HappyWan Prime Extend`. Maps fal under HappyWan on the V2V frontier (ac-117jea).

- Price KIE PixVerse V7 reference-to-video (`kie` `pixverse-v7/reference-to-video`) per billed second by `input.quality` at the text-to-video rates: 7.2 credits ($0.036) at 480p, 14.2 ($0.071) at 720p, 28.4 ($0.142) at 1080p and 53.4 ($0.267) at 2k, from the 2026-12-16 feed, models API pricingDesc, price endpoint and docs. The billed seconds are the output duration plus the total length of the `video_references` clips, added together and rounded up once, up to 90 seconds. The request carries no clip lengths, so a request with reference videos takes their total from `costHints.inputDurationSeconds` and fails closed with a warning without it, or when `video_references` is not an array. Reference images, reference audio and generated audio add no charge, and an omitted quality or duration prices the documented 1080p and 10 s defaults. A recorded 3 s 480p clip from one reference image billed 21.6 credits ($0.108) at success. Slug `pixv7`, display "PixVerse V7". `check:kie-feed-drift` compares its four feed rows with their own cells through the existing `pixverse-v7-quality` selector rule. The derived R2V frontier, re-derived on 2026-12-16, ranks PixVerse V7 #1 (Elo 1209, its T2V score) and maps it to `kie` `pixverse-v7/reference-to-video` (R2V now 9/9) (ac-q4ait4).

- Price fal `alibaba/happy-wan/extend-video` at the model card's list rates, read 2026-12-16: $0.05/$0.10/$0.20 per second at 480p/720p/1080p (default 1080p) for the new segment, the source video and any extra reference video. The new segment's length is the request's `duration` (default 5; `null` needs `costHints.durationSeconds`). The output leaves the source out, so the source plus any `reference_video_urls` must be declared together in `costHints.inputDurationSeconds`; without it, or above the published 45 s total, the estimate fails closed with a warning. The recorded 480p, 2 s extension of a 3.000 s clip billed 5 units at $0.025 (2 s out, 3 s in), $0.125, half of list under the card's 50% offer ending 2027-01-14 at 00:00 UTC; the wallet dropped by exactly that. Slug `hw`, display `HappyWan Extend`. Maps fal under HappyWan on the V2V frontier (ac-w407au).

- Price fal `alibaba/happy-wan/us/prime/reference-to-video` at the model card's list rates, read 2026-12-16, which match Prime reference-to-video: the output at $0.068/$0.14/$0.28 per second at 480p/720p/1080p (default 1080p), and every reference video second at the input rates of $0.0408/$0.084/$0.168 for the output resolution. Reference images and audio are free. Reference video seconds come from `costHints.inputDurationSeconds`; without it, or above the published 45 s total, the estimate fails closed with a warning that names the input rate. The recorded 480p, 2 s call with one reference image billed 2.72 units at $0.025, $0.068, half of list under the card's 50% offer ending 2027-01-14 at 00:00 UTC. Slug `hwp`, display `HappyWan Prime US`. Maps fal under HappyWan on the R2V frontier (ac-qffitk).

- Price fal `pixverse/v7/image-to-video` at the model card's rates, read 2026-12-16: $0.03552/$0.07104/$0.14208/$0.2664 per second at 480p/720p/1080p/2k (default 720p), the text-to-video rates. Duration defaults to 5 s and takes integers 3–60; anything else fails closed. The input image and generated audio add no charge. The pricing API lists $0.00444 per unit, and the recorded 480p, 3 s call billed 24 units, $0.10656, the card's price; the wallet dropped by exactly that. Slug `pixv7` and display `PixVerse V7`, shared with kie and fal text-to-video. Maps fal under PixVerse V7 on the I2V frontier (ac-2265pk).

- Price fal `alibaba/happy-wan/prime/reference-to-video` at the model card's list rates, read 2026-12-16: the output at $0.068/$0.14/$0.28 per second at 480p/720p/1080p (default 1080p), and every reference video second at the lower input rates of $0.0408/$0.084/$0.168 for the output resolution, the Prime edit's input rates. Reference images and audio are free. The duration rules and the reference video rules match HappyWan reference-to-video: reference video seconds come from `costHints.inputDurationSeconds`, and without it, or above the published 45 s total, the estimate fails closed with a warning that names the input rate. The recorded 480p, 2 s call with one reference image billed 2.72 units at $0.025, $0.068, half of list under the card's 50% offer ending 2027-01-14 at 00:00 UTC. Slug `hwp`, display `HappyWan Prime`. Maps fal under HappyWan on the R2V frontier (ac-nx3yia).

- Price KIE PixVerse V7 image-to-video (`kie` `pixverse-v7/image-to-video`) per second of output by `input.quality` at the text-to-video rates: 7.2 credits ($0.036) at 480p, 14.2 ($0.071) at 720p, 28.4 ($0.142) at 1080p and 53.4 ($0.267) at 2k, from the 2026-12-16 feed, models API pricingDesc, price endpoint and docs. The input image and generated audio add no charge, and an omitted quality or duration prices the documented 1080p and 10 s defaults. A recorded 3 s 480p clip billed 21.6 credits ($0.108) at success. Slug `pixv7`, display "PixVerse V7". `check:kie-feed-drift` compares its four feed rows with their own cells through the existing `pixverse-v7-quality` selector rule, and the I2V frontier maps PixVerse V7 (#2, Elo 1186) to `kie` `pixverse-v7/image-to-video` (I2V now 7/10) (ac-5hi8r0).

- Price fal `alibaba/happy-wan/reference-to-video` at the model card's list rates of $0.05/$0.10/$0.20 per second at 480p/720p/1080p (default 1080p), read 2026-12-16, for the output and for every reference video second. Reference images and audio are free. Reference video seconds come from `costHints.inputDurationSeconds`; without it, or above the published 45 s total, the estimate fails closed with a warning. A `null` duration uses `costHints.durationSeconds`. The HappyWan R2V frontier entry notes the 50% offer ending 2027-01-14 at 00:00 UTC (ac-b917jn).

- Price fal `pixverse/v7/text-to-video` at the model card's rates of $0.03552/$0.07104/$0.14208/$0.2664 per second at 480p/720p/1080p/2k (default 720p), read 2026-12-15. Duration defaults to 5 s and takes integers 3–60; anything else fails closed. Generated audio (`generate_audio_switch`) adds no charge. The pricing API lists $0.00444 per unit, 8 units per 480p second, and the recorded 480p, 3 s call billed 24 units, $0.10656, the card's price; the wallet dropped by exactly that. Slug `pixv7` and display `PixVerse V7`, shared with kie `pixverse-v7/text-to-video`. Maps fal under PixVerse V7 on the T2V frontier (ac-gcqwnz).

- Price fal `alibaba/happy-wan/us/prime/text-to-video` at the model card's list rates of $0.068/$0.14/$0.28 per second at 480p/720p/1080p (default 1080p), the Prime text-to-video rates, with the same duration rules: omitted is 5 s, integers 2–45, and `null` needs `costHints.durationSeconds`. Audio is included. The recorded 480p, 2 s call billed 2.72 units at $0.025, $0.068, half of list under the card's 50% offer ending 2027-01-14 at 00:00 UTC. Slug `hwp`, display `HappyWan Prime US`. Maps fal under HappyWan on the T2V frontier (ac-zzvle4).

- Price KIE PixVerse V7 text-to-video (`kie` `pixverse-v7/text-to-video`) per second of output by `input.quality`: 7.2 credits ($0.036) at 480p, 14.2 ($0.071) at 720p, 28.4 ($0.142) at 1080p and 53.4 ($0.267) at 2k, from the 2026-12-15 feed, models API pricingDesc and docs. Generated audio adds no charge, and an omitted quality or duration prices the documented 1080p and 10 s defaults. A recorded 3 s 480p clip billed 21.6 credits ($0.108) at success. Slug `pixv7`, display "PixVerse V7". `check:kie-feed-drift` compares its four feed rows with their own cells (a new `pixverse-v7-quality` selector rule reads `2K` as `2k`), and the T2V frontier maps PixVerse V7 (#1, Elo 1209) to `kie` `pixverse-v7/text-to-video` (T2V now 9/10) (ac-qxzbd7).

- Price fal `alibaba/happy-wan/prime/text-to-video` at the model card's list rates of $0.068/$0.14/$0.28 per second at 480p/720p/1080p (default 1080p), the Prime image-to-video rates, with the same duration rules: omitted is 5 s, integers 2–45, and `null` needs `costHints.durationSeconds`. Audio is included. The recorded 480p, 2 s call billed 2.72 units at $0.025, $0.068, half of list under the card's 50% offer ending 2027-01-14 at 00:00 UTC. Slug `hwp`, display `HappyWan Prime`. Maps fal under HappyWan on the T2V frontier (ac-sztdpr).

- Price fal `alibaba/happy-wan/text-to-video` at the model card's list rates of $0.05/$0.10/$0.20 per second at 480p/720p/1080p (default 1080p), the image-to-video rates, with the same duration rules: omitted is 5 s, integers 2–45, and `null` needs `costHints.durationSeconds`. Audio is included. The recorded 480p, 2 s call billed 2 units at $0.025, $0.05, half of list under the card's 50% offer ending 2027-01-14 at 00:00 UTC. Slug `hw`, display `HappyWan`. Maps fal under HappyWan on the T2V frontier (ac-5q1xpl).

- Price WaveSpeed `alibaba/happywan/video-edit` at list $0.05/$0.10/$0.20 per billed second for 480p/720p/1080p (default 720p). Per the model's llms.txt, the input clip's length, rounded up and held to 2–45 s, bills twice, once as input and once as output, so a 3 s clip costs $0.30/$0.60/$1.20. Fourteen free quotes read 2026-12-15 (discount_rate 95, no published end date) agree. Reference images, reference audio and `generate_audio` do not change the price. Without `costHints.inputDurationSeconds` the estimate fails closed. Slug `hw` and display `HappyWan Edit`, shared with fal `alibaba/happy-wan/edit-video` (ac-u7gtdw).

- Price fal `alibaba/happy-wan/us/prime/edit-video` at the model card's list rates, the same as Prime edit-video: $0.068/$0.14/$0.28 per output second at 480p/720p/1080p (default 1080p), plus $0.0408/$0.084/$0.168 per second of the source and any extra reference video at the output resolution, with the same `costHints` and 45 s fail-closed rules. The recorded 480p edit of a 3.000 s clip billed 6.358 units (2.875 s out, 3 s in) at $0.025, $0.15895, half of list, although the card dates its 50% offer's end to 2026-12-14 at 00:00 UTC. Slug `hwp`, display `HappyWan Prime US Edit`. Maps fal under HappyWan on the V2V frontier (ac-8tr5u2).

- Price fal `alibaba/happy-wan/prime/edit-video` at the model card's list rates: $0.068/$0.14/$0.28 per output second at 480p/720p/1080p (default 1080p), plus $0.0408/$0.084/$0.168 per second of the source and any extra reference video at the output resolution. The output follows the source, so the source length in `costHints.durationSeconds` bills at both rates. `reference_video_urls` need their total in `costHints.inputDurationSeconds`. A missing length, or a total above the published 45 s, fails closed with a warning. The recorded 480p edit of a 3.000 s clip billed 6.358 units (2.875 s out, 3 s in) at the card's 50% offer, $0.15895. Slug `hwp`, display `HappyWan Prime Edit`. Maps fal under HappyWan on the V2V frontier (ac-qptuts).

- Price fal `alibaba/happy-wan/edit-video` at the model card's list rates of $0.05/$0.10/$0.20 per second at 480p/720p/1080p (default 1080p). The rate applies to the output, the source video and any extra reference video. The output follows the source, so the source length in `costHints.durationSeconds` bills twice. `reference_video_urls` need their total in `costHints.inputDurationSeconds`. A missing length, or a total above the published 45 s, fails closed with a warning. The recorded 480p edit of a 3.000 s clip billed 5.875 units (3 s in, 2.875 s out) at the card's 50% offer, $0.146875. Slug `hw`, display `HappyWan Edit`. Maps fal under HappyWan on the V2V frontier (ac-llg5xp).

- Price WaveSpeed `alibaba/happywan-prime/image-to-video` at list $0.07/$0.14/$0.28 per output second for 480p/720p/1080p, defaulting to 720p and 5 s ($0.70), from free quotes read 2026-12-15 (discount_rate 95, no published end date). Frames, aspect ratio and audio do not change the price. Slug `hwp` and display `HappyWan Prime`, shared with KIE `happywan/video-prime` (ac-grobk8).

- Price WaveSpeed `alibaba/happywan/image-to-video` at list $0.05/$0.10/$0.20 per output second for 480p/720p/1080p, defaulting to 720p and 5 s ($0.50), from free quotes read 2026-12-15 (discount_rate 95, no published end date). Frames, aspect ratio and audio do not change the price. Slug `hw` and display `HappyWan`, shared with KIE `happywan/video` (ac-xtphhl).

- Price `alibaba/happy-wan/us/prime/image-to-video` on fal at the model card’s list rates of $0.068/$0.14/$0.28 per second at 480p/720p/1080p, the same as Prime (slug `hwp`, display `HappyWan Prime US`). Duration rules match HappyWan: omitted is 5 s, integers 2–45, and `null` uses `costHints.durationSeconds`. The HappyWan I2V frontier entry notes the 50% offer ending 2027-01-14 at 00:00 UTC. fal’s pricing API reports $0.025 per unit, and the recorded 480p, 2 s call billed 2.72 units, so the offer charged $0.068 against the $0.136 list (ac-w9mld6).

- Price `alibaba/happy-wan/prime/image-to-video` on fal at the model card’s list rates of $0.068/$0.14/$0.28 per second at 480p/720p/1080p (slug `hwp`, display `HappyWan Prime`). Duration rules match HappyWan: omitted is 5 s, integers 2–45, and `null` uses `costHints.durationSeconds`. The HappyWan I2V frontier entry notes the 50% offer ending 2027-01-14 at 00:00 UTC. fal’s pricing API reports $0.025 per unit, and the recorded 480p, 2 s call billed 2.72 units, so the offer charged $0.068 against the $0.136 list (ac-yfzftb).

- Price `alibaba/happy-wan/image-to-video` on fal at the model card’s list rates of $0.05/$0.10/$0.20 per second at 480p/720p/1080p. Audio and input frames are included. A `null` duration uses `costHints.durationSeconds`. The HappyWan I2V frontier entry notes the 50% offer ending 2027-01-14 at 00:00 UTC (ac-3uylju).

- Price Alibaba `happywan-prime` at International (Singapore) rates: output $0.068/$0.14/$0.28 per second and reference-video input $0.0408/$0.084/$0.168 per second for 480P/720P/1080P (`asOf: "2026-12-14"`, slug `hwp`, display `HappyWan Prime`, shared with KIE `happywan/video-prime`). Output seconds are the units and reference-video seconds are the exact extra charge; omitted duration and `-1` need `costHints.durationSeconds` (2–45), and a reference video needs `costHints.inputDurationSeconds` (fails closed above 45 s). `happywan` keeps its single-rate billing. China (Beijing) and Global list $0.0636/$0.127199/$0.254399 output and $0.03816/$0.076319/$0.152639 input and are not bundled. Maps `alibaba` `happywan-prime` under HappyWan on `t2v`, `i2v`, `v2v`, and `r2v` (ac-42ukt9).

- Price Alibaba `happywan` at International (Singapore) $0.05/$0.10/$0.20 per second for 480P/720P/1080P (`asOf: "2026-12-14"`, slug `hw`, display `HappyWan`, shared with KIE `happywan/video`). Output seconds plus reference-video seconds; omitted duration and `-1` need `costHints.durationSeconds` (2–45), and a reference video needs `costHints.inputDurationSeconds` (fails closed above 45 s). China (Beijing) and Global list $0.041256/$0.082513/$0.165025 and are not bundled. Maps `alibaba` under HappyWan on `t2v`, `i2v`, `v2v`, and `r2v` (ac-3yqz8a).

- Price fal `fal-ai/minimax-music/v2.5` (MiniMax Music 2.5+) at a flat $0.15 per generated audio (from the fal card and pricing API read on 2026-12-11 and 2026-12-13, unit `audios`; `asOf: "2026-12-11"`, slug `mmmusic25`, display `MiniMax Music 2.5+`), record metered `audios` billing for `POST falAi.minimaxMusic.v2p5`, and map `fal` under `MiniMax Music 2.5+` in the frontier `music-instrumental` registry (#10, 1003 Elo; `music-instrumental` now 9/10). The recorded call (`{ prompt: "Calm solo piano instrumental", is_instrumental: true }`) returned a 152.35 s vocal-free solo piano MP3 and billed `x-fal-billable-units` `1`, moving the fal wallet from 6.344876937 to 6.194876937 USD (-$0.15) (ac-44so0c).

- Price Alibaba `qwen-audio-3.0-realtime-plus` on the realtime WebSocket (`WS apiWs.v1.realtime`, slug `qwenaudio3p0realtimeplus`, display `Qwen Audio 3.0 Realtime Plus`, tier `expensive`) per text and audio token from declared `response.done` usage (`costHints.inputTokens`/`outputTokens` with `audioInputTokens`/`audioOutputTokens`): China (Beijing) text $0.688/$5.501 and audio $5.501/$20.628 per 1M in/out, International text $0.80/$6.40 and audio $6.40/$24.00; no EU row. The Alibaba token path now allows the non-text modalities a scoped row prices (`alibabaAllowedModalities`); every other Alibaba token row stays text-only. Maps `Qwen Audio 3.0 Realtime Plus` (s2s #10) in the frontier `s2s` registry (`transport: "websocket"`). The live turn billed 47 text + 75 audio input and 10 text + 36 audio output tokens, 0.00124 USD at the Beijing rates (ac-4jyrtz).

- Price Google `gemini-3.8-live` on the Live API WebSocket (`WS google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent`, slug `gemini3p8live`, display `Gemini 3.8 Live`) at the Vertex Non-global rates: `rate` $0.75/1M text input and $4.50/1M text output (response and reasoning, so `usageMetadata.thoughtsTokenCount` belongs in `outputTokens`), `modalityRates.audio` $3.00 in / $12.00 out, `modalityRates.image` $1.00 in and `modalityRates.video` $1.00 in / $1.00 out (source `https://cloud.google.com/model-garden/pricing`, `asOf: "2026-12-11"`, read again 2026-12-13). `GOOGLE_MULTI_REGION_MODELS` lists it on `us` and `eu`, its estimates carry the note `Google Live API Non-global text/audio/image/video rates`, the Live API billing record names audio output and reasoning, and the frontier `s2s` registry maps `google` under `Gemini 3.8 Live` (#9). The recorded turn's usage prices at $0.0019815 (ac-o1bz38).

- Price Google `gemini-transcribe-1` (`POST v1.projects.locations.publishers.google.models.generateContent`, slug `geminitranscribe1`, display `Gemini Transcribe 1`, tier `expensive`) at $1.25/1M audio input and $7.50/1M text output tokens (`modalityRates.audio`, source `https://aistudio.google.com/docs/pricing`, `asOf: "2026-12-13"`). Add `GOOGLE_MULTI_REGION_MODELS` (`gemini-transcribe-1`, `gemini-transcribe-live-1`: `["us", "eu"]`) so `computeEstimate` and `extractActual` permit `aiplatform.{us,eu}.rep.googleapis.com` (with matching or absent path location) for listed multi-region models while keeping single-region hosts, global-only models on rep hosts, and host/location mismatches fail-closed. Record metered token billing for `POST v1.projects.locations.publishers.google.models.generateContent` and map `google` under `Gemini Transcribe 1` (`stt` #9, 2.18% WER) in the frontier `stt` registry. The recorded `us` call (149 audio input + 18 text output tokens) derives $0.00032125 via `extractActual(entryToProviderExchange(entry))` (ac-tmldgw).

- Price WaveSpeed `elevenlabs/music-v2` (`POST api.v3.elevenlabs.musicV2`, slug `elmusic2` and display `Eleven Music v2` shared with fal `elevenlabs/music/v2`, tier `prohibitive`) at $0.75 per started minute of `music_length_ms`, rounded up with a one-minute minimum (`asOf: "2026-12-11"`, 3,000–600,000 ms: `$0.75` for 3–60 s and the 30 s catalog default, `$1.50` for 61–120 s, up to `$7.50` for 600 s), record metered per-minute billing, and add `wavespeed` beside ElevenLabs and fal under `Eleven Music v2` in the frontier `music-instrumental` (#8) and `music-vocal` (#10) registries. The page record sets `base_price: 750000`, `min_price: 750000`, `variable_price: true`, `price_unit: "run"`, and `price_inputs: ["music_length_ms"]`; 31 free quotes read 2026-12-13 confirmed the started-minute steps with no surcharges for `force_instrumental`, `output_format`, or prompt length and HTTP 400 refusals for out-of-range, non-integer, string, or null `music_length_ms`, and the recorded 3,000 ms call moved the WaveSpeed wallet from 1.810107 to 1.060107 USD (-$0.75). (ac-ock69y)

- Price fal `elevenlabs/music/v2` (ElevenLabs Music v2) at $0.60 per output minute, rounded up (from the fal card and pricing API read on 2026-12-11 and 2026-12-13, unit `minutes`; `asOf: "2026-12-11"`, slug `elmusic2`, display `Eleven Music v2`). The length comes from `music_length_ms`, or else the sum of the `composition_plan` chunks' `duration_ms`; with neither the model picks it and the estimate warns. Record metered `minutes` billing for `POST elevenlabs.music.v2` and map `fal` under `Eleven Music v2` in both the frontier `music-instrumental` (#8) and `music-vocal` (#10) registries. The recorded 3000 ms call returned a 6.02 s MP3 and billed `x-fal-billable-units` `1`, moving the fal wallet from 6.944876937 to 6.344876937 USD (-$0.60) (ac-odmw9q).

- Price WaveSpeed `google/gemini-3.8-flash/text-to-speech` (`POST api.v3.google.gemini3p8Flash.textToSpeech`, slug `gem38ft` and display `Gemini 3.8 Flash TTS` shared with Google `gemini-3.8-flash-tts` and KIE `google/gemini-3-8-flash-tts`, tier `prohibitive`) at $0.05 per 1,000 billable Unicode code points with a 1,000-character ($0.05) minimum and exact prorating above it (`asOf: "2026-12-11"`). Billable characters are `text`, `style_instructions` and every dialogue turn's `text` and `style_instructions`; voices and speaker IDs add nothing. The estimate fails closed on values over the published limits, malformed turns, and a request with nothing to speak. Record metered per-character billing and add `wavespeed` beside fal, KIE and Google under `Gemini 3.8 Flash TTS` (`tts` #8) in the frontier `tts` registry. 41 free quotes read 2026-12-13 matched the formula (1 to 1,000 characters $0.05, 1,001 $0.05005, 5,000 $0.25, 100 turns of 8,000 $40.00; emoji, CJK and combining marks count per code point), and the recorded `{ text: "Hello." }` call moved the WaveSpeed wallet from 1.860107 to 1.810107 USD (-$0.05). (ac-d3lfkx)

- Price KIE `gemini-4-neon` (`POST /gemini/v1/models/gemini-4-neon:streamGenerateContent`, slug `gem4neon`, display `Gemini 4 Neon`) from declared token counts at $1.20/1M input (240 credits) and $6.00/1M output (1,200 credits) (`asOf: "2026-12-13"`, `https://kie.ai/gemini-4-neon`, 60% below Vertex). Thinking tokens bill as output. The feed's Cached Input row (12 credits, $0.06/1M) is deliberately unapplied, and `check:kie-feed-drift` reports it as `gemini-4-neon-cached-input`. A paired cold+warm probe on 2026-12-13 (a ~6,948-token static prefix, 3 s apart) reported no cached-token count and billed both calls 1.67 credits, the full uncached rate. The probe is archived in `tests/fixtures/kie-pricing-evidence/gemini-4-neon-cache-probe-2026-12-13.json` (ac-hdwswi).

- Price Google `gemini-3.8-flash-tts` (slug `gem38ft`, shared with KIE's `google/gemini-3-8-flash-tts`; display `Gemini 3.8 Flash TTS`) at Vertex's promotional rates: $0.50/1M text input and $9.00/1M audio output tokens (`modalityRates.audio`, `asOf: "2026-12-11"`). The promotion ends 2026-12-31; from 2027-01-01 the page lists $1.00 / $18.00, and this dated snapshot does not switch on its own. An estimate needs `costHints.audioOutputTokens` (from `usageMetadata.candidatesTokensDetails`, modality `AUDIO`) and says it uses TTS rates. The project-scoped generateContent billing row now names Gemini TTS audio output (`asOf` 2026-12-11), and `google` is mapped under Gemini 3.8 Flash TTS (#8) in the frontier `tts` registry. The recorded call (2 text + 21 audio tokens) prices at $0.00019 (ac-xlh5x3).

- Price KIE `gemini-4-neon-openai` (`POST gemini4NeonOpenai.v1.chat.completions`, slug `gem4neon`, display `Gemini 4 Neon`) from declared token counts at $1.20/1M input (240 credits) and $6.00/1M output (1,200 credits; `asOf: "2026-12-13"`, `https://kie.ai/gemini-4-neon`, 60% below Google Vertex list, archived in `tests/fixtures/kie-pricing-evidence/gemini-4-neon-2026-12-13.json`) and record metered token billing. Like `gemini-4-argon-openai`, KIE's feed publishes a Cached Input row (12 credits / $0.06 per 1M) but the OpenAI-compat response reports no cached-token count in `usage`, so `cacheRead` is omitted (quoting declared input at $1.20/1M and failing closed on declared `cacheReadInputTokens`) until paired cache-hit billing is verified. The recorded `kie/gemini-4-neon-openai-chat` call (41 prompt, 33 completion tokens) billed `credits_consumed: 0.05` ($0.00025), matching `41 × 240 + 33 × 1,200 = 0.04944` credits rounded to 0.01 (ac-p4z5uy).

- Price WaveSpeed `elevenlabs/scribe-v2` (`POST api.v3.elevenlabs.scribeV2`, slug `scribe2` and display `Scribe v2` shared with ElevenLabs `scribe_v2` and fal `fal-ai/elevenlabs/speech-to-text/scribe-v2`, tier `expensive`) at $0.01/min base ($0.012/min with 1+ keyterms, 1.2x) billed proportionally via `costHints.durationSeconds` with no 10 s minimum and a 60 min cap ($0.60/$0.72, `asOf: "2026-12-11"`), record metered per-second billing, and add `wavespeed` beside ElevenLabs and fal under `Scribe v2` (`stt` #8) in the frontier `stt` registry. 24 free quotes/probes read 2026-12-13 confirmed proportional scaling with no 10 s floor (`tone.mp3` 0.5 s `$0.000084`/`$0.0001`, `dialog.mp3` 5.952 s `$0.000993`/`$0.001191`, `music-sample.wav` 12.0 s `$0.002`/`$0.0024`), and the recorded `dialog.mp3` call moved the WaveSpeed wallet from 1.8611 to 1.860107 USD (-$0.000993). (ac-he1l6a)

- Price KIE `gpt-6-3-astra` (`POST /codex/v1/responses`, slug `gpt6p3astra`, display `GPT-6.3 Astra`) from declared token counts at $2.40/1M input (480 credits), $12.00/1M output (2,400 credits), $0.12/1M cache read (24 credits), and $3.00/1M cache write (600 credits; `asOf: "2026-12-13"`, `https://kie.ai/gpt-6-3-astra`, 70% below OpenAI list, archived in `tests/fixtures/kie-pricing-evidence/chat-models-2026-12-13.json`). The recorded `kie/gpt-6-3-astra-responses` call (3,482 input, 0 cached, 5 output tokens) billed `credits_consumed: 1.68` ($0.0084), matching `3482 × 480 + 5 × 2400 = 1.68336` credits rounded to 0.01 (ac-3dl51i).

- Price OpenAI `gpt-6.3-astra` (Standard tier, read 2026-12-13 from `https://developers.openai.com/api/docs/pricing` and `https://developers.openai.com/api/docs/models/gpt-6.3-astra`; slug `gpt6p3astra`, display `GPT-6.3 Astra`): $8.00 input, $40.00 output, $0.40 cached input, and $10.00 30-minute cache write per 1M tokens up to 272,000 input tokens, and $16.00 / $60.00 / $0.80 / $20.00 for the whole request above 272,000 input tokens (12h cache writes, Batch, Fast, and regional processing fail closed). Price Anthropic `claude-fable-5-2` (Standard/global routing, read 2026-12-13 from `https://platform.claude.com/docs/en/about-claude/pricing`; slug `fable5p2`, display `Claude Fable 5.2`): $8.00 input, $40.00 output, $0.20 cache read (0.025x), $10.00 5m cache write (1.25x), and $16.00 1h cache write (2x) per 1M tokens flat across the 1M context window (ac-r1mtqc).

- Price Google `gemini-4-neon` (slug `gemini4neon`, display `Gemini 4 Neon`) at Vertex's standard PayGo global rates: $3.00/1M input, $0.15/1M cache read and $15.00/1M output, thinking tokens included at every thinking level (`asOf: "2026-12-13"`). The $3.75/1M cache-write rate that takes effect on 2027-01-12 is not bundled. The recorded XHIGH call (50 input tokens, 4 candidate + 150 thought tokens) prices at $0.00246 (ac-e9n98q).

- Price WaveSpeed `elevenlabs/music` (`POST api.v3.elevenlabs.music`, slug `elmusic` and display `Eleven Music` shared with ElevenLabs `music` and fal `fal-ai/elevenlabs/music`, tier `prohibitive`) at $0.01/s prorated to the exact requested millisecond via `music_length_ms` (`asOf: "2026-12-11"`, 5,000–300,000 ms, default 10,000 ms: `$0.05` at 5 s, `$0.10` default, up to `$3.00` at 300 s), record metered per-second billing, and add `wavespeed` beside ElevenLabs and fal under `Eleven Music` (`music-instrumental` #7) in the frontier `music-instrumental` registry. The page record sets `base_price: 100000`, `min_price: 50000`, `variable_price: true`, and `price_inputs: ["music_length_ms"]`; 36 free quotes read 2026-12-13 confirmed exact millisecond proration with no surcharges for `force_instrumental`, `output_format`, or prompt length and HTTP 400 refusals for out-of-range, non-integer, string, or null `music_length_ms`, and the recorded 5,000 ms call moved the WaveSpeed wallet from 1.9111 to 1.8611 USD (-$0.05). (ac-luonwi)

- Price fal `fal-ai/elevenlabs/music` (ElevenLabs Music v1) at $0.60 per output minute, rounded up (from the fal card and pricing API read on 2026-12-11 and 2026-12-13, unit `minutes`; `asOf: "2026-12-11"`, slug `elmusic` shared with ElevenLabs `music`, display `Eleven Music`). The length comes from `music_length_ms`, or else the sum of the `composition_plan` sections' `duration_ms`; with neither the model picks it and the estimate warns. Record metered `minutes` billing for `POST falAi.elevenlabs.music` and map `fal` under `Eleven Music` in the frontier `music-instrumental` registry (#7). The recorded 3000 ms call billed `x-fal-billable-units` `1`, moving the fal wallet from 7.544876937 to 6.944876937 USD (-$0.60) (ac-prgywe).

- Classify `WS v1.live.sessions` (openai, GPT-Live primary WebSocket) as per-second accrual at the active rate, with `session.closed` `usage.seconds` as the receipt (tier `expensive`), and point the frontier s2s rows GPT-Live-1 (Astra, medium) and GPT-Live-1 (Sol, low) at it: their notes now describe the WebSocket session, and they resolve to the WS row of `v1.live.sessions`.

- Price ElevenLabs `eleven_realtime_v1_max` (slug `elrt1max`, display `Eleven Realtime v1 Max`) and `eleven_realtime_v1_mini` (slug `elrt1mini`, display `Eleven Realtime v1 Mini`) at $0.08/min connected audio (`0.08 / 60` USD/s on `costHints.durationSeconds`, `asOf: "2026-12-11"`, `https://elevenlabs.io/pricing/api`) plus optional LLM token costs when both `costHints.inputTokens` and `costHints.outputTokens` are provided ($1.80/$9.00 per 1M tokens on Max; $0.20/$6.00 on Mini; omitting tokens returns the connected-audio floor with a warning, and passing only one token count fails closed). Resolve `payload.session.model` on ElevenLabs requests, classify `POST v1.convai.realtime.clientSecrets` as `free` (tier `expensive` for the realtime session it unlocks), and map `Eleven Realtime v1 Max` (`s2s` #7, Index 80.1, `transport: "websocket"`) in the frontier registry. The live `eleven_realtime_v1_max` session (`0.3499924` min audio + 719 input + 181 output tokens) billed `cost_fiat` $0.030922592955874406 (140 credits), matching `computeEstimate` to 12 decimal places (ac-g1k43r).

- Price WaveSpeed `google/lyria-3.5/music` (`POST api.v3.google.lyria3p5.music`, slug `googlelyria3`, display `Google Lyria 3.5`, both shared with fal's `google/lyria-3.5`, tier `expensive`) at a flat $0.10 per run (`asOf: "2026-12-11"`), record metered per-generation billing, and add `wavespeed` beside fal under `Lyria 3.5` in the frontier `music-instrumental` (#6) and `music-vocal` (#7) registries. The page record is fixed-price (`variable_price` false, `price_unit` `run`, no price inputs) and llms.txt bills $0.10 per generated song; 13 free quotes read 2026-12-12 returned $0.10 for every tested body, including eight the schema refuses or does not list (a 5,001-character prompt among them), and the recorded call (`{ prompt: "Calm piano" }`) moved the WaveSpeed wallet by exactly $0.10. (ac-wnckwa)

- Price WaveSpeed `mureka-ai/mureka-v9/generate-song` (`POST api.v3.murekaAi.murekaV9.generateSong`, slug `mureka`, display `Mureka V9 Song`, tier `expensive`) at $0.07 per generated song (`asOf: "2026-12-11"`, billed by `number_of_songs` 1–3, default 1: `$0.07` / `$0.14` / `$0.21`), record metered per-generation billing, and add `wavespeed` beside fal under `Mureka V9` (`music-vocal` #6) in the frontier `music-vocal` registry. The page record sets `variable_price: true` with `price_inputs: ["number_of_songs"]` and llms.txt adds no surcharges for `prompt`, `output_format`, `reference_id`, `vocal_id`, or `melody_id`; 27 free quotes read 2026-12-12 matched `$0.07`/`$0.14`/`$0.21` for 1/2/3 songs and refused out-of-range or non-integer `number_of_songs` with HTTP 400, and the recorded call (`{ lyrics: "La la la" }`) moved the WaveSpeed wallet by exactly $0.07. (ac-toig08)

- Price WaveSpeed `google/lyria-3-pro/music` (`POST api.v3.google.lyria3Pro.music`, slug `lyria3pro`, display `Lyria 3 Pro`, tier `expensive`) at a flat $0.08 per run (`asOf: "2026-12-11"`), record metered per-generation billing, and add `wavespeed` beside fal under `Lyria 3 Pro` in the frontier `music-instrumental` (#5) and `music-vocal` (#8) registries. The page record is fixed-price (`variable_price` false, `price_unit` `run`, no price inputs) and llms.txt says the optional reference image does not change the price; 12 free quotes read 2026-12-12 returned $0.08 for every tested body, including seven the schema refuses or does not list, and the recorded call (`{ prompt: "Calm piano" }`) moved the WaveSpeed wallet by exactly $0.08. (ac-ytbjhn)

- Price fal `fal-ai/lyria3/pro` at a flat $0.08 per generated audio (from the fal card and pricing API read on 2026-12-11 and 2026-12-12, unit `audios`; `asOf: "2026-12-11"`, slug `lyria3pro`, display `Lyria 3 Pro`), record metered `audios` billing for `POST falAi.lyria3.pro`, and map `fal` under `Lyria 3 Pro` in both the frontier `music-instrumental` (#5) and `music-vocal` (#8) registries (`music-instrumental` and `music-vocal` now 8/10). The recorded call (`{ prompt: "Calm solo piano instrumental" }`) billed `x-fal-billable-units` `1`, moving the fal wallet from 7.624876937 to 7.544876937 USD (-$0.08) (ac-h1qzwa).

- Price KIE Nano Banana 3 Segment (`kie` `nano-banana-3-segment`, slug `nb3`, display `Nano Banana 3 Segment`) per returned image (one per object) by `input.resolution`: 4 credits ($0.02) at 1K (the default), 6 ($0.03) at 2K, 9 ($0.045) at 4K and 18 ($0.09) at 8K, from the 2026-12-11 feed and models API. Uses `objects.length` when `objects` is sent; with `marked_image_url` alone it assumes 1 image and warns (pass `costHints.outputImages` to override). A recorded 1K single-object cutout returned one PNG and billed 4 credits ($0.02). `check:kie-feed-drift` compares all four `nano-banana-3-segment` rows against `PRICING.kie["nano-banana-3-segment"]` (ac-bgp4a9).

- Price KIE Nano Banana 3 Upscale (`kie` `nano-banana-3-upscale`) per upscaled image by the target `input.resolution`: 6 credits ($0.03) at 2K (the default), 9 ($0.045) at 4K and 18 ($0.09) at 8K, from the 2026-12-11 feed, models API pricingDesc and product page; there is no 1K rate. A recorded 2K upscale billed 6 credits, charged at submission. Slug `nb3`, display "Nano Banana 3 Upscale". `check:kie-feed-drift` now compares its three feed rows with their own cells; before, they matched `nano-banana-3` and agreed only because both models charge the same per tier (ac-b0zm89).

- Price OpenAI `gpt-live-1.1` (slug `gptlive1p1`, display `GPT-live 1.1`) at $0.05 per active minute, per second on `costHints.durationSeconds` (`asOf: "2026-12-11"`; standby $0.02/min is not modelled), classify `POST v1.live.sessions` as `accrual` (`seconds`: a WebRTC create bills 15 s at initialization, credited once the session runs, and `session.closed` states `usage.seconds`), and map `GPT-Live-1 (Astra, medium)` and `GPT-Live-1 (Sol, low)` (`s2s` #5 and #6) to `openai` `gpt-live-1` on `v1.live.sessions` (`transport: "websocket"`, notes naming the `gpt-6.2-astra`/medium and `gpt-6.2-sol`/low Responses backends). The recorded create closed with `usage.seconds` 15 ($0.0125) (ac-e8i0a0).

- Price Alibaba `qwen-audio-3.1-tts-flash` (`POST api.v1.services.audio.tts.speechSynthesizer`, slug `qwenaudio3p1ttsflash`, display `Qwen-Audio-3.1-TTS-Flash`) per input and output token (`asOf: "2026-12-11"`) via scoped token rates: China (Beijing) $0.212 / $1.696 per 1M tokens, International (Singapore) and EU (Frankfurt) $0.23 / $1.87 per 1M tokens (failing closed on unbundled scopes or omitted `costHints.inputTokens`/`outputTokens`, and deriving actuals directly from `usage.input_tokens` and `usage.output_tokens`). Update `POST api.v1.services.audio.tts.speechSynthesizer` billing metadata for mixed character/token models, and map `Qwen-Audio-3.1-TTS-Flash` (`tts-clone` #5) in the frontier `tts-clone` registry with a two-step `voice-enrollment` note (`price: null` under the token rule). The recorded cloned-voice `"Hello."` call on Beijing reported 2 input and 10 output tokens ($0.000017384) (ac-fmreif).

- Price ElevenLabs `scribe_v3_live` (`WS v1.speechToText.realtime`, slug `scribe3live`, display `Scribe v3 Live`, tier `expensive`) at $0.22/hr (`0.22 / 3600` USD/s, `asOf: "2026-12-11"`, `https://elevenlabs.io/pricing/api`) by `payload.model_id` and `costHints.durationSeconds` (omitting the duration fails closed). Record metered per-second billing for `WS v1.speechToText.realtime`, and map `ElevenLabs Scribe v3 Live` (`stt-streaming` #5) in the frontier registry with `transport: "websocket"`. The live session billed the 2.0 s of audio it sent, not the 7 s it was open: the usage API stated `minutes_used` 0.0333 and 1 plan credit, which is $0.000122 at list rate (ac-miw1y4).

- Price WaveSpeed `mureka-ai/mureka-v9/generate-bgm` (`POST api.v3.murekaAi.murekaV9.generateBgm`, slug `mureka`, display `Mureka V9 BGM`, tier `expensive`) at $0.07 per generated track (`asOf: "2026-12-11"`, billed by `number_of_songs` 1–3, default 1: `$0.07` / `$0.14` / `$0.21`), record metered per-generation billing, and add `wavespeed` beside fal under `Mureka V9` (`music-instrumental` #4) in the frontier `music-instrumental` registry. The page record sets `variable_price: true` with `price_inputs: ["number_of_songs"]` and llms.txt adds no surcharges for `output_format` or `instrumental_id`; 22 free quotes read 2026-12-12 matched `$0.07`/`$0.14`/`$0.21` for 1/2/3 tracks and refused out-of-range or non-integer `number_of_songs` with HTTP 400, and the recorded call (`{ prompt: "Calm piano" }`) moved the WaveSpeed wallet by exactly $0.07. (ac-woueou)

- Price WaveSpeed `mureka-ai/mureka-v9.5/prompt-to-song` (`POST api.v3.murekaAi.murekaV9p5.promptToSong`, slug `mureka`, display `Mureka V9.5 Prompt-to-Song`, tier `expensive`) at a flat $0.75 per generated song (`asOf: "2026-12-11"`), record metered per-generation billing, and add a second `wavespeed` row under `Mureka V9.5` (`music-vocal` #4) in the frontier `music-vocal` registry. The page record is fixed-price (`variable_price` false, no price inputs) and llms.txt adds no surcharges for `output_format`, `styles`, `reference_id`, or `vocal_id`; 18 free quotes read 2026-12-12 returned $0.75 for every tested input, including six the schema refuses, and the recorded call (`{ prompt: "Calm pop song" }`) moved the WaveSpeed wallet by exactly $0.75. (ac-w65qqm)

- Price WaveSpeed `mureka-ai/mureka-v9.5/generate-song` (`POST api.v3.murekaAi.murekaV9p5.generateSong`, slug `mureka`, display `Mureka V9.5 Song`, tier `expensive`) at a flat $0.225 per generated song (`asOf: "2026-12-11"`), record metered per-generation billing, and add `wavespeed` beside fal under `Mureka V9.5` (`music-vocal` #4) in the frontier `music-vocal` registry. The page record is fixed-price (`variable_price` false, no price inputs) and llms.txt adds no surcharges for `gender`, `output_format`, `reference_id`, `vocal_id`, or `melody_id`; free quotes read 2026-12-12 returned $0.225 across all tested inputs, and the recorded call (`{ lyrics: "La la la" }`) moved the WaveSpeed wallet by exactly $0.225. (ac-5dlz55)

- Price WaveSpeed `heygen/voice/turbo` (`POST api.v3.heygen.voice.turbo`, slug `heygenvoicet`, display `HeyGen Voice Turbo`, tier `expensive`) at $0.005 per 1,000 characters ($0.000005/character by Unicode code point, `asOf: "2026-12-11"`) with a 1,000-character ($0.005) minimum per request and exact prorating above 1,000 characters (same rate with or without `reference_audio`; the row shares the `heygen/voice` character counter), record metered character billing, and add `wavespeed` beside fal under `HeyGen Voice Turbo` (`tts-clone` #4) in the frontier `tts-clone` registry. Free quotes read 2026-12-12 matched from 1 to 5,000 characters (including CJK, emoji code points, and `reference_audio`) and refused empty and >5,000-character text; the recorded 6-character call (`"Hello."`) moved the WaveSpeed wallet by exactly $0.005. (ac-l2oonf)

- Price xAI `speech-to-text-streaming` (`WS v1.stt`, `grok-voice-transcribe-2.0`, slug `speechtotextstreaming`, display `xAI speech to text streaming`, tier `expensive`) at $0.20/hr (`0.2 / 3600` USD/s, `asOf: "2026-12-11"`, `https://docs.x.ai/developers/pricing.md`) plus $0.05/hr when `redact` is set, via `costHints.durationSeconds` (omission fails closed). Split endpoint-pricing resolution for `v1.stt` into method-qualified `POST v1.stt` (`speech-to-text`, $0.10/hr) and `WS v1.stt` (`speech-to-text-streaming`, $0.20/hr), record metered per-second billing for `WS v1.stt`, and map `Grok Voice Transcribe 2.0 (Streaming)` (`stt-streaming` #4) in the frontier registry with `transport: "websocket"`. The live 5.952 s streaming session prices to $0.000331 at list rate (ac-qfpb1w).

- Price WaveSpeed `mureka-ai/mureka-v9.5/generate-bgm` (`POST api.v3.murekaAi.murekaV9p5.generateBgm`, slug `mureka`, display `Mureka V9.5 BGM`, tier `expensive`) at a flat $0.225 per generated track (`asOf: "2026-12-11"`), record metered per-generation billing, and add `wavespeed` beside fal under `Mureka V9.5` (`music-instrumental` #3) in the frontier `music-instrumental` registry. The page record is fixed-price (`variable_price` false, no price inputs) and llms.txt adds no `output_format` surcharge; free quotes read 2026-12-12 returned $0.225 for every prompt length and output format, and the recorded call (`"Calm piano"`) moved the WaveSpeed wallet by exactly $0.225. (ac-0zbazh)

- Price WaveSpeed `heygen/voice` (`POST api.v3.heygen.voice`, slug `heygenvoice`, display `HeyGen Voice`, tier `expensive`) at $0.035 per 1,000 characters ($0.000035/character by Unicode code point, `asOf: "2026-12-11"`) with a 1,000-character ($0.035) minimum per request and exact prorating above 1,000 characters (same rate with or without `reference_audio`), record metered character billing, and add `wavespeed` beside fal under `HeyGen Voice` (`tts-clone` #3) in the frontier `tts-clone` registry. Free quotes read 2026-12-12 matched from 1 to 5,000 characters (including CJK, emoji code points, and `reference_audio`) and refused empty and >5,000-character text; the recorded 6-character call (`"Hello."`) moved the WaveSpeed wallet by exactly $0.035. (ac-kbsuaf)

- Price WaveSpeed `elevenlabs/eleven-v4` (`POST api.v3.elevenlabs.elevenV4`, slug `elv4`, display `Eleven v4`, tier `expensive`) at $0.08 per 1,000 characters ($0.00008/character by Unicode code point, `asOf: "2026-12-11"`), record metered character billing, and add `wavespeed` beside fal, ElevenLabs and KIE under `Eleven v4` (`tts` #3; not `tts-clone`) in the frontier `tts` registry. Free quotes read 2026-12-12 matched from 1 to 10,000 characters (including CJK, audio tags, and emoji code points) and refused empty, missing, and >10,000-character text; the recorded 6-character call (`"Hello."`) moved the WaveSpeed wallet by exactly $0.00048. (ac-lzulgp)

- Price Google `gemini-transcribe-live-1` (Gemini Transcribe Live 1 on the Vertex Live API WebSocket) at $2.50/1M audio input and $15.00/1M text output tokens, from the Gemini API pricing page read 2026-12-12 (the Vertex pricing page lists no row for this id; slug `geminitranscribelive1`, display `Gemini Transcribe Live 1`); pass the session's `usageMetadata` counts as `costHints` (`audioInputTokens` is required). The live session's 149 audio and 18 text tokens price to $0.000643. Record metered token billing for `WS google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent`, give audio-only Google token estimates their own rate note, and map `Gemini Transcribe Live 1` (`stt-streaming` #3) in the frontier registry (`transport: "websocket"`), the first mapped `stt-streaming` row (ac-ftv8gk).

- Price KIE `elevenlabs/text-to-speech-v4` (Eleven v4 on createTask) at 11.2 credits ($0.056) per 1,000 characters, $0.000056 per character billed by actual count, from the models API pricingDesc read on 2026-12-11 and the pricing feed, `/price` and product page read on 2026-12-12 (slug `elv4`, display `Eleven v4`, matching the ElevenLabs provider's `eleven_v4`). Units are the dialogue segments' text when a dialogue is sent, else the single text. Of two recordings, 100 characters billed exactly 1.12 credits (under the standing `<= $0.01` witness rail); 6 characters billed 0.11, the same ~10-character short-text floor seen on Eleven v4 Turbo, so the table keeps the published rate and `cost-recording-accuracy` lists that call as NO-ACTION in `docs/cost-learning-pass-1.md`. The key is a pricing-only reconciliation exception backed by the dated `elevenlabs-text-to-speech-v4-2026-12-12` capture, and the manifest is re-pinned (models 194, pricing keys 259, slugs and displays 261). The frontier `tts` registry adds `kie` beside fal and ElevenLabs on `Eleven v4` (#3; not `tts-clone`) (ac-fjh508).

- Price WaveSpeed `elevenlabs/scribe-v3` (`POST api.v3.elevenlabs.scribeV3`, slug `scribe3`, display `Scribe v3`, tier `expensive`) at $0.01/min ($0.0001666667/s) without keyterms and $0.012/min ($0.0002/s, 1.2× regardless of count) with keyterms (`asOf: "2026-12-11"`), applying the 10 s minimum ($0.001667 / $0.002) and 60 min cap ($0.60 / $0.72) via `costHints.durationSeconds` (omission fails closed), record metered per-second billing, and add `wavespeed` beside ElevenLabs under `Scribe v3` (`stt` #3) in the frontier `stt` registry. Free quotes read 2026-12-12 matched `dialog.mp3` (5.95 s, 10 s minimum: $0.001667 base / $0.002 with keyterms), `tone.mp3` ($0.001667 / $0.002), and `music-sample.wav` (12.0 s proportional: $0.002 / $0.0024); the recorded `dialog.mp3` call moved the WaveSpeed wallet by exactly $0.001667. (ac-h0c4po)

- Price WaveSpeed `elevenlabs/eleven-v4-turbo` (`POST api.v3.elevenlabs.elevenV4Turbo`, slug `elv4t`, display `Eleven v4 Turbo`, tier `expensive`) at $0.04 per 1,000 characters ($0.00004/character by Unicode code point, `asOf: "2026-12-11"`), record metered character billing, and add `wavespeed` beside fal, ElevenLabs and KIE under `Eleven v4 Turbo` (`tts` #2; not `tts-clone`) in the frontier `tts` registry. Free quotes read 2026-12-12 matched from 1 to 10,000 characters (including CJK, audio tags, and emoji code points) and refused empty, missing, and >10,000-character text; the recorded 6-character call (`"Hello."`) moved the WaveSpeed wallet by exactly $0.00024. (ac-4vftw5)

- Price Agnes `agnes-video-3.0-preview` (`agnes` `POST v1.videos`, billing `metered` per second) at 0.08 USD per output second at 1080P, its only resolution, from the Agnes pricing page read on 2026-12-12; `seconds` is a whole-second string, and without it the estimate uses `costHints.durationSeconds` or fails closed. Slug `agnesvideo3p0preview`, display `Agnes Video 3.0 Preview`. The frontier `t2v` registry maps Agnes Video 3.0 Preview (#1) to `agnes` `v1.videos`, raising t2v coverage to 9/10. With Agnes priced, its free `GET agnesapi` query sits at tier `expensive`, because a priced provider is never `cheap`; its billing row stays `free`.

- Agnes `GET agnesapi` is classified as a free video task status query (billing `free`, $0); the rest of the new `agnes` provider defaults to tier `prohibitive` and unpriced.

- Price KIE `elevenlabs/text-to-speech-v4-turbo` (Eleven v4 Turbo on createTask) at 5.6 credits ($0.028) per 1,000 characters, $0.000028 per character billed by actual count, from the models API pricingDesc read on 2026-12-11 and the pricing feed, `/price` and product page read on 2026-12-12 (slug `elv4t`, display `Eleven v4 Turbo`, the same as the ElevenLabs provider's `eleven_v4_turbo`). Units are the dialogue segments' text when a dialogue is sent, else the single text. Of two recordings, 100 characters billed exactly 0.56 credits; 6 characters billed 0.06, a floor on very short text that two calls cannot pin down, so the table keeps the published rate and `cost-recording-accuracy` lists that call as NO-ACTION in `docs/cost-learning-pass-1.md`. The key is a pricing-only reconciliation exception backed by the dated `elevenlabs-text-to-speech-v4-turbo-2026-12-12` capture, and the manifest is re-pinned (models 193, pricing keys 258, slugs and displays 260). The frontier `tts` registry adds `kie` beside fal and ElevenLabs on `Eleven v4 Turbo` (#2) (ac-0mfy9j).

- Price KIE `ai-music-api/generate` (Suno V6, V6_MINI and V6_WILD on createTask) at a flat 12 credits ($0.06) per request whatever the version, mode or duration, from the models API pricingDesc read on 2026-12-11 and the pricing feed and `/price` read on 2026-12-12 (slug `suno`, display `Suno`). The feed's Generate Music row now maps to this key, and the legacy `suno/generate` key keeps the same rate under a dated evidence capture. The recorded V6 request billed 12 credits, and the wallet fell by exactly 12. `Suno v6` and `Suno v6-mini` map to KIE `api.v1.jobs.createTask` (`ai-music-api/generate`) on the frontier `music-vocal` (#2, #3; `instrumental: false`) and `music-instrumental` (#1, #2; `instrumental: true`) boards, which now map 7 of 10 models each (ac-y7xyvb).

- Price fal `alibaba/qwen-audio-3.1-tts/plus` at $0.03 per 1,000 input characters ($0.00003/char, from the fal card and pricing API read on 2026-12-11; slug `qwenaudio3p1ttsplus`, display `Qwen-Audio-3.1-TTS-Plus`), record metered billing for `POST alibaba.qwenAudio3p1Tts.plus`, and add `fal` beside `alibaba` on `Qwen-Audio-3.1-TTS-Plus` (`tts` #1) in the frontier `tts` registry (not `tts-clone`, as fal offers preset voices only). The recorded 6-character call (`"Hello."`) billed `x-fal-billable-units` `0.006`, moving the wallet by exactly $0.00018 (ac-mohdr2).

- Record Alibaba `POST api.v1.services.audio.tts.customization` (voice enrollment) as free, and map `Qwen-Audio-3.1-TTS-Plus` (tts-clone #1) in the frontier `tts-clone` registry on `api.v1.services.audio.tts.speechSynthesizer` with a two-step cloning note (create the voice, poll until `OK`, synthesize with its `voice_id`), priced at the same $0.3 per 10,000 characters International rate (ac-j2dtm1).

- Price Alibaba `qwen-audio-3.1-tts-plus` at $0.3 per 10,000 input characters (International/Singapore list rate; a Chinese character counts as 2 and SSML tags are not counted when `enable_ssml` is set; falls back to `costHints.characters` without text; fails closed outside International scope; slug `qwenaudio3p1ttsplus`, display `Qwen-Audio-3.1-TTS-Plus`), record exact billing for `POST api.v1.services.audio.tts.speechSynthesizer`, and map `Qwen-Audio-3.1-TTS-Plus` (TTS #1) in the frontier `tts` registry. China (Beijing) lists $0.2 per 10,000 characters; the live 6-character capture on Beijing billed `usage.characters` 6 (ac-jfcchc).

- Price Alibaba `fun-asr-realtime` at $0.00009/s of input audio (International/Singapore list rate, `costHints.durationSeconds`; supports both top-level `{ model }` and nested DashScope `run-task` payloads, fails closed outside International scope; slug `funasrrealtime`, display `Fun-ASR-Realtime`), record exact billing for `WS apiWs.v1.inference`, and map `Fun-Realtime-ASR-preview` (STT #1) in the frontier `stt` registry (`transport: "websocket"`). China (Beijing) lists $0.000047/s; the live 6.03 s capture on Beijing billed `usage.duration` 6 s (ac-z6wrqi).

- Populate the frontier `stt` (`AA-WER v2.2`), `stt-streaming` (`AA-WER Streaming`), and `s2s` (`AA-Speech-to-Speech Index v2`) top-10 snapshots captured 2026-12-11, completing all 13 frontier task types. `stt` maps 1 of 10 models (`Scribe v2` on ElevenLabs `v1.speechToText` with `scribe_v2` and fal `falAi.elevenlabs.speechToText.scribeV2`); `stt-streaming` maps 0 of 10 models; `s2s` maps 1 of 10 models (`Grok Voice 3.0` on xAI `v1.realtime.clientSecrets` with `grok-voice-3.0`, `transport: "websocket"`, and `@apicity/xai/realtime` `connectXaiRealtime`, plus fal `xai.grokVoice` for one-shot HTTP turns). OpenAI `GPT-Live-1` (`v1/live/sessions` only; `v1/realtime` unsupported), ElevenLabs `Scribe v3` (unlisted alias, unpriced), streaming STT models without wrapped streaming endpoints, and unwrapped providers stay unmapped (ac-261ape).

- Populate the frontier `music-vocal` (`AA-Music-Vocal v1.1`) and `music-instrumental` (`AA-Music-Instrumental v1.1`) top-10 snapshots captured 2026-12-11. `music-vocal` maps 5 of 10 models (`Mureka V9.5` and `Mureka V9` on fal's song leaf, `Lyria 3.5` and `Eleven Music v2.5` on fal, `Eleven Music v2` on ElevenLabs `v1.music`); `music-instrumental` maps 5 of 10 models (`Mureka V9.5` and `Mureka V9` on fal's instrumental leaf, `Lyria 3.5` on fal, `Eleven Music` and `Eleven Music v2` on ElevenLabs `v1.music` with `force_instrumental`). ElevenLabs `v1.music` rows price through the model-independent `music` rate. Suno v6, Lyria 3 Pro, MiniMax Music 2.5+ and unlisted ElevenLabs ids stay unmapped (ac-n9ho8g).

- Populate the frontier `tts` (`AA-Speech-Arena Provider Voice`) and `tts-clone` (`AA-Speech-Arena Controlled Voice`) top-10 snapshots captured 2026-12-11. `tts` maps 3 of 10 models (`Eleven v4 Turbo` on fal, `Eleven v4` on fal and ElevenLabs, `Gemini 3.8 Flash TTS` on fal and KIE); `tts-clone` maps 3 of 10 models (`HeyGen Voice` and `HeyGen Voice Turbo` on fal with `reference_audio_url`, `Eleven v4` on ElevenLabs via `v1.voices.add` / `v1.voices.pvc` + `v1.textToSpeech`). Older model versions and schema-rejected IDs stay unmapped (ac-qjh9ua).

- `frontier()`, `FRONTIER` and `FRONTIER_TYPES` cover 13 task types. The seven audio and music types (`stt`, `stt-streaming`, `tts`, `tts-clone`, `s2s`, `music-vocal`, `music-instrumental`) are empty until their snapshots land. New exports: `FrontierMetric`, `FrontierMetricKey`, `FrontierTransport` and `formatFrontierScore(score, metric)`. That function prints Elo whole (`1162`), WER with two decimals and `%` (`1.73%`), and the index with one decimal (`90.1`). Each type, snapshot, entry and row carries the board's `metric` and a `score`. `FrontierEndpoint` and `FrontierRow` take an optional `transport` (`"http"` or `"websocket"`). The token rule is unchanged and now documented: `frontierPrice()` returns null for any `kind: "tokens"` table, realtime speech and token-billed TTS included, and returns a min-max range for every per-unit table, the audio units included (ac-7hs25l).

- Price fal `sand-ai/magi-2/text-to-video` at $0.10 per output second at 1080p, with or without the generated audio ($0.50 for the default five seconds), from the card and the pricing API read on 2026-12-10. Slug `magi2`, display `"MAGI-2"`. The recorded 4 s call billed 4 units, and the wallet fell by exactly $0.40. The fal row joins WaveSpeed's on MAGI-2 in the text-to-video frontier registry. (ac-8cgusg)

- Price WaveSpeed Google Nano Banana 3 upscale (`google/nano-banana-3/upscale`, slug `nb3`, display `Nano Banana 3 Upscale`) per image by `resolution` at $0.06 (2K, default), $0.14 (4K) or $0.40 (8K) list; the output format adds nothing. Free quotes read 2026-12-10 matched at every resolution and output format; an unknown resolution fails closed. The recorded default call billed $0.054 ($0.06 list). (ac-7k143w)
- Price WaveSpeed Google Nano Banana 3 layer decomposition (`google/nano-banana-3/layer-decomposition`, slug `nb3`, display `Nano Banana 3 Layer Decomposition`) per requested layer at $0.05 (1K, default), $0.07 (2K), or $0.14 (4K) list, with `num_layers` 3 to 6 and a default of 4 ($0.20 at the defaults). Free quotes read 2026-12-10 matched every layer count at every resolution; an off-range or non-integer `num_layers` or an unknown resolution fails closed. The recorded default call billed $0.18 ($0.20 list). (ac-2ixqcs)

- Price WaveSpeed Google Nano Banana 3 text-to-vector (`google/nano-banana-3/text-to-vector`, slug `nb3`, display `Nano Banana 3 Text to Vector`) at a flat $0.16 list per SVG: the model page lists no price inputs (`base_price` 160000 micros, `discount_rate` 90), and free quotes read 2026-12-10 returned $0.16 with 0, 1, 2 and 14 reference images and for each of the 14 aspect ratios. The recorded prompt-only call billed $0.144 ($0.16 list). (ac-4rjc0z)

- Price fal `sand-ai/magi-2/reference-to-video` at $0.10 per output second at 1080p, with or without the generated audio and with no charge for reference images, videos or audio ($0.50 for the default five seconds), from the card and the pricing API read on 2026-12-09. Slug `magi2`, display `"MAGI-2"`. The recorded 4 s call billed 4 units, and the wallet fell by exactly $0.40. The fal row joins WaveSpeed's on MAGI-2 in the reference-to-video frontier registry. (ac-lc0yi2)

- Price Google Flow Nano Banana 3 (`googleflow` `nano-banana-3`) at 0 credits per image on every plan, at both `1k` and `2k`, from the POST /images page read on 2026-12-09 ("Both sizes cost no Google Flow credits"). Slug `nb3` and display `"Nano Banana 3"`, shared with KIE. The recorded 1k image left the account's 10050 Flow credits unchanged. The frontier T2I and I2I Nano Banana 3 rows add the Google Flow route (ac-fi1oz2).

- Price fal `sand-ai/magi-2/image-to-video` at $0.10 per output second at 1080p, with or without the generated audio ($0.50 for the default five seconds), from the card and the pricing API read on 2026-12-09. Slug `magi2`, display `"MAGI-2"`. The recorded 4 s call billed 4 units, and the wallet fell by exactly $0.40. The fal row joins WaveSpeed's on MAGI-2 in the image-to-video frontier registry. (ac-oedyv3)

- Price KIE Nano Banana 3 Layer Decomposition (`kie` `nano-banana-3-layer-decomposition`) per returned image, the background included, by `input.resolution`: 4 credits ($0.02) at 1K (the default), 6 ($0.03) at 2K, 9 ($0.045) at 4K and 18 ($0.09) at 8K, from the 2026-12-09 feed, models API and product page. The request cannot carry the layer count: pass it as `costHints.outputImages`; without it the estimate assumes 6 images, the top of the 3-6 KIE says a request usually returns, and warns that this is not an upper bound, so the default 1K request is quoted at $0.12. A recorded 1K split returned five images and billed 20 credits ($0.10). `check:kie-feed-drift` now compares the four layer-decomposition rows, which were NOT COMPARED under a false-mapping rule (ac-7cjr7s).

- Price KIE Nano Banana 3 (`kie` `nano-banana-3`) per image by `input.resolution`: 4 credits ($0.02) at 1K (the default), 6 ($0.03) at 2K, 9 ($0.045) at 4K and 18 ($0.09) at 8K, from the 2026-12-09 feed, models API and product page. A recorded 1K image billed 4 credits. `check:kie-feed-drift` now compares the four `nano-banana-3` rows, while the `nano-banana-3-layer-decomposition` rows stay uncompared until that model is wrapped. The frontier T2I (#4) and I2I (#5) Nano Banana 3 rows add the KIE route (ac-xxcb9k).

- Price Google Gemini Nano Banana 3 (`google` `gemini-nano-banana-3`) at the Vertex Standard rates, the same as Nano Banana 2.1: $1.50/1M input tokens ($0.15 cached), $7.50/1M text and thinking output, and $30/1M image output tokens (1K/2K/4K/8K = 1,120/1,680/3,780/11,340 image tokens), read 2026-12-09 (ac-lxt0db).

### Fixed

- KIE `happyhorse/video-edit` estimates now cap the output at 15 seconds and count the full input. A 60-second clip costs $10.50 at 720p or $18.00 at 1080p (ac-4gog1i).

- `apicity-paygate grant mint` leaves no draft file behind when it cannot put the grant in place. The draft held a valid grant (ac-s835sc).

- Pay gate: an OTP now covers everything the approved request sends. The request hash left out a member named `__proto__` and the value of a `Date` or a `URL` object, so two requests that differed only there shared one approval. A request that uses the same object twice is no longer refused as circular. The hash of plain JSON is unchanged (ac-clozuw).

- Drops the billing record of fal `GET v1.models.requests.payloads`, an endpoint fal does not have (ac-1fu8xu).

- Price KIE Suno Max Mode at the 2026-12-14 feed: `max_mode: true` is 24 credits ($0.12) on `ai-music-api/generate`, `suno/extend`, `suno/upload-cover`, `suno/mashup-generate`, `suno/add-vocals-generate` and `suno/add-instrumental-generate`, and 10 credits ($0.05) on `suno/replace-music-section-generate`. The base rows stay 12 credits ($0.06) and 5 credits ($0.025). Omitting the flag keeps the base rate. `source.asOf` on those entries is `2026-12-14`. (ac-3ks7cb)

- Map Google `generateContent` `usageMetadata` `AUDIO` prompt, candidate, and cache token details to `audioInputTokens`, `audioOutputTokens`, and `cacheReadAudioInputTokens` in `extractActual` alongside `IMAGE`, deriving USD for models with `modalityRates.audio` (such as Gemini TTS and Gemini Transcribe Live) while keeping models without a matching modality rate fail-closed with `uncoveredCharge` (ac-qpj9qd).

- Price Vertex `gemini-4-argon` at the standard global rate, $4 / $0.20 / $20 per 1M input / cache-read / output tokens, instead of the introductory $2 / $0.10 / $10 that ended 2026-11-30. Add `gemini-4-carbon` and `gemini-4-carbon-cyber-permissive` ($4 / $0.20 / $20) and `gemini-4-hydrogen` ($1.50 / $0.075 / $7.50), with slugs and display names. Every Gemini 4 row is `source.asOf: "2026-12-13"`. Hydrogen's cache-write rate takes effect 2027-01-12 and is not bundled (ac-5sbh2r).

- Price MachGen `MiniMax-H3` T2V, I2V and R2V without an input video at 1440p for seconds 16-30, which returned unpriced. The public pricebook read 2026-12-10 bills those seconds at the 1-15 s rate, not the roughly halved rate of 480p and 768p: 100000 micros/s for T2V and I2V (125000 with an adapter) and 120000 micros/s for R2V (150000 with an adapter). Every other `MiniMax-H3` row matched the same read, so the model's `source` is now the public pricebook with `asOf: "2026-12-10"`. `tests/fixtures/machgen-evidence/machgen-h3-pricebook-2026-12-10.json` pins the 36 rows that the estimate is checked against second by second (ac-fqy6jf).

- Count a non-empty `mask_image` as one additional input image (+$0.005 list, +$0.0045 at `discount_rate: 90`) when estimating WaveSpeed Google Nano Banana 3 edit (`google/nano-banana-3/edit`) across 1K–8K, matching live free quotes read on 2026-12-10 (`source.asOf: "2026-12-10"`). Non-string `mask_image` values fail closed. (ac-ry1nw2)

- Price KIE `veo/extend` `lite` at $0.15 per extension (30 credits; the live feed and `GET /api/v1/models/veo/extend/price`, read 2026-12-10) and price an omitted extend tier as `lite`, KIE's default since it retired Veo 3.1 Fast and Quality on 2026-12-09, instead of `fast` ($0.30). The `quality` ($1.25) and `fast` ($0.30) rates and the `veo3` / `veo3_fast` rows stay for existing callers. The feed's Extend Lite row now reconciles against `veo/extend` (`check:kie-feed-drift`: 646 cells agree), backed by `tests/fixtures/kie-pricing-evidence/veo-extend-lite-2026-12-10.json`. (ac-50eo2h)

- Estimate fal MiniMax H3 Max insert-video (`minimax/h3-max/insert-video`) at $0.08 per generated second at 768p, up from $0.06, from the card rewritten 2026-12-09. A 5-second 768p scene is a $0.40 lower bound (was $0.30). 480p stays $0.05 per second, and the estimate's `rateAsOf` is 2026-12-09 (ac-wp804n).

- Price Google Flow video upscaling (`v1.videos.upscale`) past 10 seconds from `costHints.inputDurationSeconds`: 720p and 1080p are free for a video of up to 10 s then 1 credit per second above 10, and 4K on Ultra plans is 50 credits up to 10 s then 5 credits per second above 10 (up to 15 s; above 15 s fails closed; without a valid hint quotes the 15 s upper bound and warns; re-read 2026-12-09) (ac-igkhq3).

- Price a Google Flow extension (`v1.videos.extend`) as Omni 1.2 Flash added seconds: 3 credits a second at 720p and 1 at 360p, for 3 to 10 seconds (default 8). Without `resolution`, pass the source's as `costHints.inputResolution`; with neither the estimate quotes 720p, the upper bound, and warns. `veo-3.1-fast`, `veo-3.1-quality`, `veo-3.1-lite`, `veo-3.1-lite-low-priority`, and `omni-flash` — all of which the provider already refuses with HTTP 400 at zero cost since Google removed Veo extend on 2026-11-18 — estimate as unavailable (ac-fvgduo).

- Value a Google AI Plus credit at $0.025, down from $0.04, after Google cut the plan from $7.99 to $4.99 a month for the same 200 Flow credits (re-read 2026-12-08). Veo 3.1 Fast on Plus is $0.50 (was $0.80) (ac-fvgduo).

- Estimate WaveSpeed Gemini Omni 1.1 Flash text-, image-, and reference-to-video at $0.035 per second for 360p. A three-second clip costs $0.105 (ac-ld1lbt).

- Estimate WaveSpeed Seedream 5.5 edits at `3k` using the $0.079 output rate plus $0.008 per input image (ac-b053jz).

- Estimate fal Kling Image 4.0 generation and editing at $0.063 per 2K output, $0.094 per 4K output, and $0.157 per 8K output. Edits add $0.003 per reference image or element. For an automatic series, pass the returned image count in `costHints.outputImages` (ac-4vt2lf).

- Price MachGen `Gemini-Omni-1.2-Flash` reference images at $0.001680 each and reference-video seconds at $0.008688, at every height. An edit bills the source's length at the requested height plus that video rate. An extend bills at most ten seconds of the source at that rate and the newly requested seconds at the source frame's short side snapped up to 360, 720, 1080 or 2160 (`video_config.height` is ignored; pass `costHints.inputResolution` or `costHints.inputWidth` and `costHints.inputHeight`). The 50% promotion is not installed. A recorded 720p 5 s reference-to-video with one image matches $0.349200 (ac-3vbvbv).

- Price Nunchux Wan 3.0 Prime (`wan3.0-video-prime`) at $0.068/$0.14/$0.28 per second for 480P/720P/1080P, which estimated $0 before. Both price feeds list these rates (re-read 2026-11-30). The five-second 1080P default costs $1.40. Reference video adds its length, capped at 15 seconds, at the output rate, and input plus output past 30 seconds fails closed (ac-uckbq4).

- Price Nunchux Wan 2.7 text-, image- and reference-to-video at $0.10/s for 720P and $0.15/s for 1080P. The five-second default costs $0.75. Reference video adds up to five input seconds at the output rate (ac-mhe4t0).

- Price Nunchux Seedance 2.0 Fast (`dreamina-seedance-2-0-fast-260128`, $5.60 per million completion tokens, or $3.30 with a reference video) and 2.0 Mini (`dreamina-seedance-2-0-mini-260615`, $3.50 or $2.10), which estimated $0 before. Both are priced at 480p and 720p from both price feeds (re-read 2026-11-30), with tokens from ByteDance's 2.0-series size table. Nunchux refuses 1080p for both, so a 1080p estimate fails closed (ac-x7o161).

- Price Nunchux HappyHorse generation (`happyhorse-1.1-t2v`, `-i2v`, `-r2v` at $0.07/$0.14/$0.18 per second for 480P/720P/1080P, and `happyhorse-1.0-t2v`, `-i2v`, `-r2v` at $0.14/$0.24 for 720P/1080P), which estimated $0 before. Both price feeds list these rates (re-read 2026-11-30). A request without a resolution or duration prices 1080P for 5 s. A duration outside 3 to 15 whole seconds fails closed, and so does 480P on 1.0. First frames and reference images are not billed as input (ac-kyvbsd).

- Price MachGen `Gemini-Omni-1.2-Flash` UPSCALE at its pricebook list rates: $0.034752/s at 720p and 1080p and $0.139008/s at 2160p. An upscale bills its source's seconds once, because MachGen's docs say "Standalone upscaling charges only for output". Pass the source's length as `costHints.inputDurationSeconds`. Generation keeps its list rates (re-read 2026-11-30). The 50% promotion on every Gemini Omni row ends at its `discount_ends_at`, 2026-11-30T16:00Z, so the table does not install it (ac-a8252m).

- Price Alibaba `wan2.7-i2v-2026-04-25` at the International $0.10/s (720P) and $0.15/s (1080P) list rates of `wan2.7-i2v`, which the model-pricing page lists for both ids. It was unpriced. A `wan2.7-i2v` estimate covers the 15 s ceiling, and its rate source is re-dated to 2026-11-30 (ac-nkx61t).

- Alibaba video estimates now identify the Token Plan origin and report USD pricing as unavailable. Model Studio reports the credits consumed in Usage after the task completes (ac-vk8hof).

- Guard OpenAI Responses request-level `prompt_cache_options.ttl` and per-breakpoint `prompt_cache_breakpoint.ttl` (including mixed-retention requests and `cache_write_tokens_details.ttl_12h_tokens` in `extractActual`) so 12-hour cache writes fail closed instead of pricing at the 30-minute write rate (ac-k0mwj9).

### Changed

- Price MachGen `MiniMax-H3-Turbo` at its list rate of 0.02 USD/s, up from 0.015. MachGen's 25% promotion ended on 2027-01-01T07:59Z, and the public pricebook re-read that day shows no new one. The rate covers text-, image- and reference-to-video at 480p and 768p, so a 4 s clip is now $0.08 (was $0.06). The Hyperflow H3 frontier rows show the new price (ac-2atk8i).

- Refresh the `i2i`, `stt`, `tts`, and `s2s` frontier boards for December 31, 2026; the other nine boards and all provider endpoints, schemas, and prices are unchanged. On `i2i` (10/10), GPT Image 2.5 Sunburst (max) (#3, 1207) moves ahead of GPT Image 2.6 Flare (max) (#4, 1207), MAI-Image-2.7-Flash (#8, 1181) moves ahead of Kling Image 4.0 (#9, 1180), and five rows take ±1 Elo updates (#1 MAI-Image-2.7 1219, #2 GPT Image 2.6 Sunburst (max) 1215, #5 Qwen-Image-3.5 1196, #6 GPT Image 2.5 Flare (max) 1191, #7 Nano Banana 3 1190) with no entries or exits. On `stt` (3/10, down from 4/10), Qwen-Audio-4-ASR enters at #1 (1.58% WER) unmapped, Scribe v2 leaves the top ten, and former #1–#9 shift down one rank with unchanged scores. On `tts` (5/10), Lightning V3.1 Pro (Oct 2026) enters at #10 (1300 Elo) unmapped, Simba 3.5 leaves the top ten, and three scores update (#2 Qwen-Audio-3.1-TTS-Plus 1366, #3 Mistral Voxtral 3.1 TTS 1346, #8 StepAudio 3 TTS 1309). On `s2s` (3/9, down from 4/9), Qwen Audio 4 Live (alpha) enters at #4 (88.9) unmapped, Qwen Audio 3.0 Realtime Plus leaves the board, and former #4–#8 shift down one rank with unchanged scores. All surviving endpoint mappings stay intact, and the endpoints for `Scribe v2` and `Qwen Audio 3.0 Realtime Plus` still ship (ac-f9q3mg).

- Refresh the `t2i`, `i2i`, `t2v`, and derived `r2v` frontier boards for December 30, 2026; the other nine boards and all provider endpoints and prices are unchanged. On `t2i` (9/10), Qwen-Image-3.5 enters at #8 (1190 Elo) unmapped, FLUX 3.1 Image (Quality) leaves the top ten, Muse Image 2 shifts #8 → #9 (1186), and FLUX 3.1 Image (Fast) shifts #9 → #10 (1185). On `i2i` (9/10), Qwen-Image-3.5 enters at #5 (1197 Elo) unmapped, FLUX 3.1 Image (Fast) leaves the top ten, and #5–#9 shift down one rank (#6 GPT Image 2.5 Flare (max) 1190, #7 Nano Banana 3 1189, #8 Kling Image 4.0 1181, #9 MAI-Image-2.7-Flash 1180, #10 FLUX 3.1 Image (Quality) 1167). On `t2v` (9/10), nine rows take ±1 to −2 Elo updates (#1 Kling 4.5 Preview 1270, #3 Dreamina Seedance 2.6 1236, #4 PixVerse V7 1207, #5 HappyWan 1195, #6 Agnes Video 3.0 Preview 1175, #7 Utopai X 1173, #8 Wan 3.0 1169, #9 MiniMax H3 (768p) 1161, #10 Hyperflow H3 1155) with no rank swaps. On `r2v` (10/10), MAGI-2 (1156) moves #10 → #9 ahead of Hyperflow H3 (1155, #9 → #10) with Elo updates on #1 and #3–#7 inherited from `t2v`. All surviving endpoint mappings stay intact (ac-hhl6lo).

- Refresh the `source` dates of WaveSpeed `mureka-ai/mureka-v9.5/generate-bgm`, `mureka-ai/mureka-v9.5/generate-song`, and `mureka-ai/mureka-v9.5/prompt-to-song` to `2026-12-29` after verifying against WaveSpeed's live model pages, `llms.txt`, and free `/api/v3/model/price` quotes (with no `duration`, `120`, and `300` s) that the new optional `duration` field does not change their flat $0.225 / $0.225 / $0.75 per-generation rates (replaces the 2026-12-12 evidence fixtures with 2026-12-29; zero spend) (ac-f113mg).

- Refresh the `tts` and `tts-clone` frontier boards for December 29, 2026; the other eleven boards and all prices are unchanged. On `tts` (4/10), Qwen-Audio-4-TTS enters at #1 (1370 Elo) unmapped, Lightning V3.1 Pro (Oct 2026) leaves the top ten, former #1–#8 shift down one place with minor Elo updates (#2 Qwen-Audio-3.1-TTS-Plus 1365, #3 Mistral Voxtral 3.1 TTS 1348, #4 Fish Audio S3 Pro 1345, #5 Eleven v4 Turbo 1344, #6 Eleven v4 1343, #7 Gradium TTS 1324, #8 StepAudio 3 TTS 1311, #9 MOSS-TTS-2.0-Pro-Preview 1309), and #10 Simba 3.5 holds 1302. On `tts-clone` (4/10), Qwen-Audio-4-TTS enters at #1 (1274 Elo) unmapped, replacing QwenAudio4-TTS-Preview, while #2–#10 are unchanged. All surviving endpoint mappings stay intact (ac-3xzfpb).

- Update MachGen `Kling-v4.5-preview` to the public pricebook re-read 2026-12-28 (version 2): 0.066 / 0.246 USD per second at 480p / 1080p (66000 / 246000 micros/s), gross before the rows' 15% Generation Credit, with no promotion, up from 0.049 / 0.197 with no Generation Credit. T2V and I2V share the rows. No new endpoint or recording. The 2026-12-23 recordings billed 0.147 USD for 3 s at 480p and stay listed as old captures (ac-nedcqx).

- Refresh the `i2i`, `music-vocal`, and `music-instrumental` frontier boards for December 28, 2026; the other ten boards and all prices are unchanged. On `i2i` (10/10), all ten models keep their ranks with ±1 Elo moves on #2 GPT Image 2.6 Sunburst (max) (1214), #4 GPT Image 2.5 Sunburst (max) (1206), #6 Nano Banana 3 (1189), #7 Kling Image 4.0 (1181), #9 FLUX 3.1 Image (Quality) (1167), and #10 FLUX 3.1 Image (Fast) (1163). On `music-vocal` (6/10), Suno v6.1 (#3, 1150 Elo) and Suno v6.1-wild (#6, 1102 Elo) enter unmapped, Lyria 3 Pro and Eleven Music v2.5 leave the top ten, and surviving mappings stay intact. On `music-instrumental` (7/10), Suno v6.1 (#1, 1148 Elo) and Suno v6.1-wild (#5, 1092 Elo) enter unmapped, Lyria 3.5 (#9, 1071) moves ahead of Lyria 4 (#10, 1070), Eleven Music and Eleven Music v2 leave the top ten, and surviving mappings stay intact (ac-hpel36).

- Refresh the `tts` frontier board for December 28, 2026. Gradium TTS enters at #6 (1325 Elo) with no mapped endpoint and Sonic 3.6 leaves the top ten; StepAudio 3 TTS (#7, 1311) moves ahead of MOSS-TTS-2.0-Pro-Preview (#8, 1310), Lightning V3.1 Pro (Oct 2026) (#9, 1303) and Simba 3.5 (#10, 1302) shift down one place, and all ten scores update. Endpoint coverage remains 4 of 10 models with all existing mappings unchanged (ac-vewgoe).

- Price `dynamic_range: "hdr"` at `4k` on WaveSpeed `alibaba/happywan-prime/text-to-video`, `alibaba/happywan-prime/image-to-video`, and `alibaba/happywan-prime/reference-to-video` (model catalog, pages, and free quotes read 2026-12-26) at $0.59/s list (+$0.08/s over 4K SDR $0.51/s; 2 s = $1.18, 5 s = $2.95, 10 s = $5.90, 45 s = $26.55). On `reference-to-video`, HDR raises output seconds only while reference-video input stays at $0.31/s with the 45 s cap (9 s reference clip: $3.81 SDR / $3.97 HDR for 2 s, $5.34 / $5.74 for 5 s; 5 s output + 5 s reference = $4.50). `hdr` below `4k` and unknown values fail closed. Leave the other five `happywan-prime` routes and all plain `happywan` routes unchanged, move the three `asOf` dates and billing rows to `2026-12-26`, and refresh `docs/frontier.md` (`0.07-0.59 USD/s`) and frontier notes (ac-ckdzcb).

- Refresh the `tts-clone` frontier board for December 26, 2026. Seed TTS 3.0 gains 20 Elo to reach #3 (1235) and remains unmapped. Qwen-Audio-3.1-TTS-Flash moves to #4 (1221) and keeps its Alibaba endpoint (ac-i713j2).

- Estimate WaveSpeed `elevenlabs/eleven-v4` and `elevenlabs/eleven-v4-turbo` for text up to 10,000 Unicode code points, up from 5,000. The rates stay at $0.12 and $0.06 per 1,000 characters, prorated per character. A 10,000-character `eleven-v4` call costs $1.20, above the $1.00 ceiling of the `expensive` tier, so `POST api.v3.elevenlabs.elevenV4` is now `prohibitive`; `elevenV4Turbo` reaches $0.60 and stays `expensive` (ac-n3cd5e).

- Refresh the `stt`, `tts` and `tts-clone` frontier boards for December 25, 2026. Seed ASR 2.5 enters `stt` at #1 (1.59% WER) with no mapped endpoint, and Gemini Transcribe 1 leaves the top ten. All three boards now have endpoints for 4 of 10 models. The two text-to-speech boards change only in rank and Elo (ac-0w8ng6).

- Update 14 KIE ByteDance Seedance pricing cells to match KIE's 2026-12-24/25 public price feed and `GET /api/v1/models` `pricingDesc` (`asOf: "2026-12-25"`, archived in `tests/fixtures/kie-pricing-evidence/seedance-rates-2026-12-25.json`): `bytedance/v1-pro-text-to-video` and `bytedance/v1-pro-image-to-video` rise from $0.014 / $0.03 / $0.07 to $0.0231 / $0.0513 / $0.1163 per second (4.62 / 10.26 / 23.26 credits/s) at 480p / 720p / 1080p; `bytedance/v1-pro-fast-image-to-video` rises from $0.08 / $0.18 / $0.18 / $0.36 to $0.1026 / $0.2052 / $0.23255 / $0.4651 per video (20.52 / 41.04 / 46.51 / 93.02 credits) for 5 s / 10 s at 720p / 1080p; and `bytedance/seedance-2-6-flash` drops 20% under KIE's limited-time promotion (until 2027-01-31 24:00 UTC+8 / `2027-01-31T16:00:00Z`; regular prices apply afterwards) from $0.0825 / $0.1375 / $0.17 / $0.2825 to $0.066 / $0.11 / $0.136 / $0.226 per billed second (13.2 / 22 / 27.2 / 45.2 credits/s; regular 16.5 / 27.5 / 34 / 56.5). Re-pins the KIE pricing reconciliation manifest and clears all 14 `check:kie-feed-drift` diffs (ac-qkpmgo).

- Update fal `pixelcut/looping-video` (`POST pixelcut.loopingVideo`) rates to the 2026-12-24 card and `GET /v1/models/pricing` values (`asOf: "2026-12-24"`), a 50% reduction across all three resolution tiers: `$0.04/s` at `480p` (was `$0.08`), `$0.08/s` at `768p` (was `$0.16`), and `$0.16/s` at `1080p` (default, was `$0.32`; default 5 s at 1080p is `$0.80`, 15 s max is `$2.40` so the `prohibitive` tier is unchanged). Motion style and `include_audio` do not change the price; zero spend (ac-uv8dxv).

- Refresh eight frontier boards for December 24, 2026. Dreamina Seedance 2.6 ranks #2 on `i2v` and #3 on `t2v`, `v2v` and the derived `r2v` board. It maps to fal, KIE, MachGen and WaveSpeed on all four boards and to Nunchux on all except `v2v`. Muse Image 2 rises to #8 on `t2i`. Lightning V3.1 Pro (Oct 2026) returns at #9 on `tts`, Gemini Live 1 (High) enters at #3 on `s2s` and Lyria 4 enters at #7 on `music-instrumental`. These three audio models have no mapped endpoints (ac-idojbs).

- **Breaking:** Estimates for WaveSpeed `elevenlabs/eleven-v4` and `elevenlabs/eleven-v4-turbo` return zero USD with a warning above 5,000 Unicode code points. The previous limit was 10,000. Split longer text into requests with `Array.from(text).length <= 5000` and estimate each part separately (ac-esvnmj).

- Price WaveSpeed `elevenlabs/eleven-v4` at $0.12 per 1,000 characters (up from $0.08) and `elevenlabs/eleven-v4-turbo` at $0.06 (up from $0.04), WaveSpeed's list rates since 2026-12-21. The page records, llms.txt and 26 free quotes read 2026-12-24 agree. WaveSpeed now refuses `text` over 5,000 characters, so its largest call costs $0.60 or $0.30 and both endpoints stay `expensive`; the estimator still counts up to the request schemas' 10,000 (ac-heskg3).

- Scale `PRICING.fal["mureka/api/generate/song"]` units by `num_outputs` (integer 1–3, default 1; non-integer or out-of-range values fail closed) to match fal's queue OpenAPI ("Each song is billed separately", re-read 2026-12-23). Per-song rates across models and lyrics/prompt modes are unchanged ($0.03–$0.50 per song; up to $1.50 at `mureka-9.5` prompt mode with `num_outputs: 3`, confirming the `prohibitive` cost tier and metered `units` billing record). `mureka/api/generate/instrumental` stays on `FAL_DYNAMIC_PRICING_ENDPOINTS` (metered `units`, priced after the call from `x-fal-billable-units`) because its recorded `mureka-7.6` call billed 2 units ($0.015) against the card's $0.045 (ac-gs5mft).

- Refresh the image editing (`i2i`), text-to-video (`t2v`), speech-to-text (`stt`) and streaming speech-to-text (`stt-streaming`) frontier boards to the December 23 UTC (December 24 in Bangkok) Artificial Analysis rankings, and re-derive reference-to-video (`r2v`) from the new `t2v` board. The other eight boards are not refreshed here; read again on December 23, they match the live rankings. No endpoint or price changes. On `i2i` (10/10), GPT Image 2.6 Flare (max) rises #4 to #3 and GPT Image 2.5 Sunburst (max) drops #3 to #4 (both 1207 Elo), with 1-point Elo moves on MAI-Image-2.7 (1220), GPT Image 2.6 Sunburst (max) (1213), Nano Banana 3 (1190), Kling Image 4.0 (1182) and MAI-Image-2.7-Flash (1180). On `t2v` (8/10), Kling 4.5 Preview (KlingAI, 1269) enters at #1 with no endpoint yet, the former #1 to #9 each move down one, led by Muse Video 2 (720p) at #2 (1260 to 1262), and FLUX 3 Max leaves with its `t2v` row. `r2v` (9/9) keeps its nine models and their order, with new Elos for Muse Video 2 (720p) (1262), PixVerse V7 (1208), Wan 3.0 (1168), MiniMax H3 (768p) (1162) and Hyperflow H3 (1157). On `stt` (5/10), Mistral Voxtral Small Transcribe 3.1 (1.96% WER) enters at #5 and Mistral Voxtral Mini Transcribe 3.1 (1.98%) at #8, both with no endpoint, replacing Voxtral Small Transcribe 3 and Voxtral Mini Transcribe 3. On `stt-streaming` (4/10), Artificial Analysis renamed its #1 row (1.87% WER) from Qwen Audio 3.1 ASR Flash Message to Qwen-Audio-4-ASR-Streaming-Preview. Alibaba lists no Qwen-Audio-4 speech recognition id, so the row has no endpoint and the `qwen-audio-3.1-asr-flash-message` row leaves the board. The FLUX 3 Max and `qwen-audio-3.1-asr-flash-message` endpoints and prices still ship (ac-0sidlf).

- Refresh the text-to-image (`t2i`), image-to-video (`i2v`), text-to-speech (`tts`) and voice cloning (`tts-clone`) frontier boards to the December 23 UTC (December 24 in Bangkok) Artificial Analysis rankings, and re-derive reference-to-video (`r2v`) from the new `i2v` board. The other eight boards are not refreshed here. No endpoint or price changes. On `t2i` (9/10), Muse Image 2 (Meta, 1185 Elo) enters at #9 with no endpoint yet, FLUX 3.1 Image (Quality) moves #9 to #10 (1182), and Kling Image 4.0 leaves with its `t2i` rows; it stays on `i2i`. On `i2v` (6/10), Kling 4.5 Preview (KlingAI, 1246) enters at #1 with no endpoint yet, HappyWan drops #1 to #4 (1186 to 1184), Boreal-H3 drops #8 to #10 (1138), and Kling 4.0 leaves with its `i2v` rows. Kling 4.0 was on no other source board, so it also leaves `r2v`, which now lists 9 models (9/9). On `tts` (5/10), Mistral Voxtral 3.1 TTS (Mistral, 1344) enters at #4 with no endpoint, Fish Audio S3 Pro moves #4 to #5 (1340), Gemini 3.8 Flash TTS moves #9 to #10 (1289), and Lightning V3.1 Pro (Oct 2026) leaves. On `tts-clone` (4/10), Qwen-Audio-3.1-TTS-Flash rises #7 to #3 (1188 to 1223), Mistral Voxtral 3.1 TTS (1168) enters at #10 with no endpoint, and Sonic 3.6 leaves; it stays on `tts`. The Kling Image 4.0 and Kling 4.0 endpoints still ship (ac-lfgmgr).

- Refresh the image editing (`i2i`) and text-to-speech (`tts`) frontier boards to the December 20 UTC (December 21 in Bangkok) Artificial Analysis rankings; the other eleven boards stay unchanged. No model enters or leaves either board, so no endpoint mapping changes. On `i2i` (10/10), GPT Image 2.5 Sunburst (max) rises #4 to #3 (1206 Elo) and GPT Image 2.6 Flare (max) drops #3 to #4 (1207 to 1206, tied with #3), with 1-point Elo moves on MAI-Image-2.7 (1219), GPT Image 2.6 Sunburst (max) (1212), GPT Image 2.5 Flare (max) (1190), Kling Image 4.0 (1181), MAI-Image-2.7-Flash (1181, tied with Kling Image 4.0, which keeps #7) and FLUX 3.1 Image (Fast) (1162). On `tts` (5/10), Eleven v4 rises #4 to #3 (1342 to 1341) and Fish Audio S3 Pro drops #3 to #4 (1342 to 1340), MOSS-TTS-2.0-Pro-Preview rises #6 to #5 (1309 to 1310) and StepAudio 3 TTS drops #5 to #6 (1310 to 1309), with 1-point Elo moves on Qwen-Audio-3.1-TTS-Plus (1359), Eleven v4 Turbo (1346) and Simba 3.5 (1300) (ac-eh5puz).

- Refresh the speech-to-speech (`s2s`) frontier board to the December 19 UTC (December 20 in Bangkok) Artificial Analysis ranking; the other twelve boards stay unchanged, and `s2s` stays at 9 live rows (unpadded, 4/9 mapped). `GPT-Live-1.2 (Astra, high)` (OpenAI) enters at #3 (88.3 index), mapped to the already-shipped OpenAI `v1.live.sessions` WebSocket leaf (`modelId: "gpt-live-1.2"`, `0.0008333333 USD/s`, `asOf: "2026-12-19"`, delegating to an Astra Responses backend at high effort), while `GPT-Live-1 (Astra, medium)` (#7, 83.6) leaves and drops its `s2s` registry row (its endpoint and pricing stay shipped). Muse Realtime Voice moves #3 to #4 (86.6), Gemini 4 Live (High) #4 to #5 (86.6), Grok Voice 3.0 #5 to #6 (85.5), and Realtime1-Mini #6 to #7 (84.9); Gemini Live Duplex 1 (Medium) (#1, 90.9), Phonic 1.1 (High) (#2, 90.2), Eleven Realtime v1 Max (#8, 80.2), and Qwen Audio 3.0 Realtime Plus (#9, 75.5) are unchanged (ac-8m1vhj).

- Update fal `krea/v3/text-to-image` and `krea/v3/edit` from `$0.025/MP` to the per-image card rates (`asOf: "2026-12-18"`, `unit: "images"`, 1K boundary `1024×1024 = 1,048,576` pixels): text-to-image bills `$0.03` at 1K and `$0.06` above 1K per image, with `reasoning_level: "high"` adding `$0.02` (`$0.05` at 1K, `$0.08` above 1K); edit bills `$0.03` at 1K and `$0.06` above 1K per output image plus `$0.02` at 1K and `$0.07` above 1K per reference image, `high` adds `$0.02`, and `ultra` adds `$0.20`, always bills the output at `$0.06`, and charges `$0.07` for each of the first four references and `$0.02` for each reference past four at any size (`$0.33` for 1 ref, `$0.54` for 4, `$0.56` for 5). Although `GET /v1/models/pricing` still reports `$0.025` per megapixel, the 2026-12-18 1024×1024 `high` text-to-image recording (`fal/krea-v3-text-to-image-high`) billed `x-fal-billable-units: 2.0` (`$0.05`, wallet delta `$0.050000000`). Omitted or `"auto"` `image_size` stays unpriced on non-ultra tiers. Move both `ENDPOINT_BILLING` / `scripts/endpoint-billing.tsv` rows to `unit: "images"` (`asOf: "2026-12-18"`) and update `docs/cost-learning-pass-1.md` (ac-2xmsh9).

- Update WaveSpeed `meta/muse-video-2/text-to-video`, `meta/muse-video-2/reference-to-video`, and `meta/muse-video-2/video-edit` from $0.09 to $0.08 per billed second (`asOf: "2026-12-18"`, `base_price: 80000` micros, `min_price: 80000`/`80000`/`160000`, `discount_rate: 100`, no promotion): 4 s is $0.32, default 5 s is $0.40, and 30 s is $2.40 on text-to-video and reference-to-video; video-edit keeps 2× source seconds held to 4–30 s with the 0.1 s fraction tolerance ($0.64 for 3.00/4.00 s, $0.80 for 5.06 s, $0.96 for 5.76 s, $1.28 for 8.04 s, $1.60 for 10.00 s, $4.80 for 30.44 s). Verified with zero spend against `GET /api/v3/models`, model pages, `llms.txt` pricing tables, and 76 free `/api/v3/model/price` quotes plus 8 refused duration probes (`tests/fixtures/wavespeed-evidence/meta-muse-video-2-*-2026-12-18.json`, replacing the 2026-12-17 fixtures; wallet unchanged at $0.776507). Refreshes T2V, R2V, and V2V frontier notes and `docs/frontier.md` to `0.08 USD/s`; the 2026-12-17 recordings were billed at the old $0.09/s rate ($0.36, $0.36, and $0.72) and keep replaying unchanged (ac-15u6qi).

- Refresh nine frontier boards — text-to-image (`t2i`), image editing (`i2i`), and the seven speech and music boards (`stt`, `stt-streaming`, `tts`, `tts-clone`, `s2s`, `music-vocal`, `music-instrumental`) — to the December 18 UTC (December 19 in Bangkok) Artificial Analysis rankings; the four video boards (`t2v`, `i2v`, `v2v`, and derived `r2v`, captured `2026-12-17`) stay unchanged. Eight models enter across ten rows, none with a wrapped endpoint yet (all left unmapped), and eleven rows leave. On `t2i`, GPT Image 2.5 Flare (max) rises #5 to #4 and Nano Banana 3 drops #4 to #5 (both 1213 Elo), GPT Image 2.6 Sunburst (max) ticks 1264 to 1266, and FLUX 3.1 Image (Quality) ticks 1183 to 1182 (10/10). On `i2i`, GPT Image 2.5 Flare (max) rises #6 to #5 and Nano Banana 3 drops #5 to #6 (both 1189 Elo) with 1–2 point Elo moves on MAI-Image-2.7, GPT Image 2.6 Sunburst (max), Kling Image 4.0, and both FLUX 3.1 rows (10/10). On `stt`, the same ten models hold with lower WERs across the board, led by Scribe v3 (#3 to #2, 1.87%), Voxtral Small Transcribe 3 (#7 to #5, 1.93%), and Voxtral Mini Transcribe 3 (#10 to #8, 2.00%; 4/10). On `stt-streaming`, Qwen Audio 3.1 ASR Flash Message (#1, 1.87%) and Gemini 3.5 Transcribe Live (#7, 2.68%) enter while Cartesia Ink-2 (external endpoints) and Cartesia Ink Preview (semantic endpoints) leave (3/10). On `tts`, MOSS-TTS-2.0-Pro-Preview enters at #6 (1309 Elo), Fish Audio S3 Pro rises #4 to #3 (1342), and Fish Audio Drama 3 leaves with its MachGen `api.v0.generate` row (5/10). On `tts-clone`, QwenAudio4-TTS-Preview (#1, 1263) and MOSS-TTS-2.0-Pro-Preview (#2, 1248) enter while Eleven v4 and Eleven v4 Turbo leave with their ElevenLabs `v1.textToSpeech` rows (4/10). On `s2s` (9 live rows, unpadded), Gemini Live Duplex 1 (Medium) (#1, 90.9), Muse Realtime Voice (#3, 86.6), and Realtime1-Mini (#6, 84.9) enter while Phonic 1 (High), GPT-Live-1 (Sol, low) (dropping its OpenAI `v1.live.sessions` row), Gemini 3.8 Live Extended Thinking (High), and Gemini 3.8 Live (dropping its Google `bidiGenerateContent` row) leave (4/9). On `music-vocal`, Mureka V9.6 enters at #1 (1166 Elo) and Eleven Music v2 leaves (keeping its rows on `music-instrumental`; 7/10). On `music-instrumental`, Mureka V9.6 enters at #2 (1144 Elo) and MiniMax Music 2.5+ leaves with its fal `falAi.minimaxMusic.v2p5` row (8/10) (ac-ne4uns).

- Price KIE `happywan/video-prime` 4K and 4K HDR tiers (`asOf: "2026-12-18"`, feed capture `tests/fixtures/kie-pricing-evidence/happywan-prime-4k-2026-12-17.json` re-verified live 2026-12-18): output 102 credits ($0.51)/s at `4K` and 118 credits ($0.59)/s at `4K|hdr` alongside the unchanged 13.6/28/56 credits ($0.068/$0.14/$0.28)/s tiers at `480P`/`720P`/`1080P`, and input reference video 62 credits ($0.31)/s at both `4K` and `4K|hdr` alongside the unchanged 8.16/16.8/33.6 credits ($0.0408/$0.084/$0.168)/s tiers. Adds an optional `dynamic_range` selector (`sdr` omitted/default keeps the resolution key, `hdr` appends `|hdr`, so HDR below 4K and invalid `dynamic_range` values fail closed, and the default 1080P estimate is unchanged); `happywan/video` stays on `480P`/`720P`/`1080P` and fails closed on `4K`. Removes the temporary `happywan-prime-4k` false-mapping rule so all four 4K feed rows are compared against the table, re-pins the KIE reconciliation manifest, and refreshes `docs/frontier.md` (`0.068-0.59 USD/s`). Recorded 2 s 4K SDR `mp4` clip billed 204 credits ($1.02, matching `2 x 102`) (ac-09hrg1).

- Price all eight WaveSpeed HappyWan Prime routes (`alibaba/happywan-prime/{text-to-video,image-to-video,image-to-video-spicy,reference-to-video,motion-control,talking-avatar,video-edit,video-extend}`, model catalog, pages, and free `/api/v3/model/price` quotes read 2026-12-17) at $0.51/s for `4k` output alongside the existing $0.07/$0.14/$0.28 tiers, and $0.31/s for `4k` input/reference video seconds on `video-edit`, `video-extend`, `reference-to-video`, and `motion-control` ($0.82/s combined on `video-edit` and `motion-control`, avoiding the 0.6x/1.6x shortcut that held only up to 1080p; 3 s `video-edit`/`motion-control` quotes $2.46, 3 s + 2 s `video-extend` quotes $1.95, 2 s output-only routes quote $1.02, and 6 s `talking-avatar` quotes $3.06). Plain `alibaba/happywan/*` routes remain on `480p`/`720p`/`1080p` and fail closed on `"4k"`, and Prime fails closed on `"4K"`, `"2k"`, and non-string resolutions. Move all eight `asOf` dates in `pricing/wavespeed.ts` and `endpoint-billing.ts` / `scripts/endpoint-billing.tsv` to `2026-12-17` and refresh frontier `t2v`/`i2v`/`v2v`/`r2v` notes and `docs/frontier.md` ranges (`0.07-0.51 USD/s`) (ac-jhp4r0).

- Update fal `minimax/h3-max-turbo/reference-to-video` to its 2026-12-17 card rates: $0.05/$0.08/$0.16 per requested second at 480p/768p/1080p (up from the 2026-12-11 card's $0.025/$0.04/$0.08; a 5 s 768p clip is $0.40, was $0.20), with the lower-bound warning updated to $0.02 per 1,000 reference tokens beyond the 4,096 included (was $0.024). The card names no promotion or end date, `GET /v1/models/pricing` ($0.05/s) and the committed 2026-10-31 2 s 480P recording (2 units, $0.10) now agree with the card, and `minimax/h3-max/reference-to-video` keeps its own card and `asOf` (ac-ugpjcj).

- Refresh the frontier text-to-image (`t2i`) board to the December 17 UTC (December 18 in Bangkok) Artificial Analysis ranking; image editing (`2026-12-15`), the four video boards (`2026-12-17`), and the seven audio and music boards (`2026-12-11`) stay unchanged, and no model enters or leaves so endpoint coverage stays 10/10. On text-to-image, Nano Banana 3 rises #5 to #4 and GPT Image 2.5 Flare (max) drops #4 to #5 (both tied at 1212 Elo), FLUX 3.1 Image (Fast) ticks 1186 to 1185 at #8, and the other seven rows are unchanged (ac-ovj44m).

- Price fal's five HappyWan Prime routes (`alibaba/happy-wan/prime/{image-to-video,text-to-video,edit-video,reference-to-video,extend-video}`, cards read 2026-12-16) at $0.51/s for `4k` and $0.59/s for `4k|hdr` output alongside the existing $0.068/$0.14/$0.28 tiers, and $0.31/s at both `4k` and `4k|hdr` for source and reference video seconds on `edit-video`, `reference-to-video` and `extend-video`. Requests with `hdr: true` at any non-4k resolution (including the 1080p default) or non-boolean `hdr` fail closed; plain HappyWan and HappyWan Prime US remain on 480p/720p/1080p. The recorded 2 s 4K text-to-video call billed `x-fal-billable-units` `20.4` at $0.025 = $0.51, half of the $1.02 list price under the card's 50% offer until 2027-01-14 00:00 UTC. Refresh `endpoint-billing.ts` / `scripts/endpoint-billing.tsv` dates and frontier price ranges (`0.068-0.59 USD/s`) for the five Prime routes (ac-1zr3gb).

- Refresh the frontier image and video boards to the December 15 UTC (December 16 in Bangkok) Artificial Analysis rankings; the seven audio and music boards stay unchanged on their December 11 snapshots. PixVerse V7 (PixVerse) enters text-to-video at #1 (1209 Elo) and image-to-video at #2 (1186), the Elos Kung Fu Santa Preview held before it left both boards; Bach 1.0 Pro (Video Rebirth) enters image-to-video at #5 (1151) and video editing at #3 (1210); FLUX 3.1 (Quality) (Black Forest Labs) enters video editing at #5 (1169). None of the three ships in apicity yet, so each is listed unmapped. On text-to-video, MAGI-2 returns at #10 (1149) on its WaveSpeed (`api.v3.sandAi.magi2.textToVideo`) and fal (`sandAi.magi2.textToVideo`) rows, and MiniMax H3 Max leaves with its two fal rows (`minimax.h3Max.textToVideo`, `minimax.h3MaxTurbo.textToVideo`); coverage stays 8/10. On image-to-video, HeyGen Video 1 leaves with its fal and WaveSpeed rows; coverage falls to 6/10. On video editing, Wan 2.7 leaves with its fal, KIE, Alibaba, WaveSpeed and Nunchux rows and Pika H3 Flex with its MachGen `MiniMax-H3-Turbo` adapter row; coverage falls to 8/10. Reference-to-video re-derives to 8 rows: MiniMax H3 Max and HeyGen Video 1 leave with their fal and WaveSpeed rows, and Hyperflow H3 (1156 on text-to-video) moves ahead of MAGI-2 (1156 on image-to-video) in source order. The entrants add no rows because none has a reference-to-video endpoint. Text-to-image is unchanged, and image editing keeps its models and order with 1-point Elo moves. (ac-roayzo)

- Refresh the frontier image and video boards to the December 14 UTC (December 15 in Bangkok) Artificial Analysis rankings; the seven audio and music boards stay unchanged on their December 11 snapshots. HappyWan (Alibaba) enters three boards, mapped to the two KIE ids that already ship on `api.v1.jobs.createTask` (`happywan/video` and `happywan/video-prime`, prices unchanged at $0.05–$0.20/s and $0.068–$0.28/s): text-to-video #2 (1197 Elo, prompt only), image-to-video #1 (1186, first frame) and video editing #1 (1247, `reference_task_type` `edit` or `extend`). On text-to-video, Kung Fu Santa Preview rises #4 to #1 (1170 to 1209, unmapped) and MAGI-2 leaves (was #10, 1148), dropping its WaveSpeed (`api.v3.sandAi.magi2.textToVideo`) and fal (`sandAi.magi2.textToVideo`) text-to-video rows while keeping its image-to-video and reference-to-video rows (coverage stays 8/10). On image-to-video, Kung Fu Santa Preview moves to #2 (1175 to 1186) and Dreamina Seedance 2.5 Flash (720p) leaves (was #10), dropping its KIE, fal, WaveSpeed, MachGen and Nunchux rows (coverage stays 7/10). On video editing, Dreamina Seedance 2.0 leaves (was #10), dropping its WaveSpeed (`api.v3.bytedance.seedance2p0.videoEdit`) and KIE (`bytedance/seedance-2`) video-editing rows while keeping its image-to-video rows (coverage stays 10/10); Wan 2.7 stays at #9 on its existing rows. Reference-to-video re-derives with HappyWan at #1 on its text-to-video Elo (1197, `reference_task_type` `reference`), every other model moving down one slot, and Dreamina Seedance 2.5 Flash (720p) leaving with its five fal, KIE, MachGen, WaveSpeed and Nunchux rows. Text-to-image is unchanged, and image editing keeps its models and order with 1–2 point Elo moves. (ac-ux828r)

- Price WaveSpeed Nano Banana 3 at its 2026-12-13 list rates after WaveSpeed's price cut: `google/nano-banana-3/text-to-image` and `edit` at $0.04/$0.06/$0.12/$0.35 for 1k/2k/4k/8k (down from $0.05/$0.07/$0.14/$0.40), each input image on `edit` (a non-empty `mask_image` counts as one) at +$0.002 (down from +$0.005), `text-to-vector` at $0.12 per SVG (down from $0.16), `layer-decomposition` at $0.04/$0.06/$0.12 per layer for 1k/2k/4k (down from $0.05/$0.07/$0.14), and `upscale` at $0.05/$0.12/$0.35 for 2k/4k/8k (down from $0.06/$0.14/$0.40). Each enabled web or image search on Nano Banana 3 now adds $0.015 (up from $0.014), so the shared WaveSpeed search surcharge takes a per-model rate and Nano Banana 2.1 searches stay at $0.014 (7 free control quotes). Verified against 86 free `/api/v3/model/price` quotes (`tests/fixtures/wavespeed-evidence/google-nano-banana-3-*-2026-12-13.json`, which replace the 2026-12-09 and 2026-12-10 fixtures; `discount_rate` 90 unchanged) (ac-gy7avo).

- Refresh the frontier image and video boards to the December 13 UTC (December 14 in Bangkok) Artificial Analysis rankings; the seven audio and music boards stay unchanged on their December 11 snapshots. On text-to-video, MAGI-2 returns at #10 (1148 Elo), restoring its WaveSpeed (`api.v3.sandAi.magi2.textToVideo`) and fal (`sandAi.magi2.textToVideo`) rows from `46e97417c~1`, MiniMax H3 Max moves #10 to #9 (1149), and Gemini Omni Flash 1.2 leaves text-to-video (keeping its video-editing #2 rows; text-to-video coverage stays 8/10). On image-to-video, Dreamina Seedance 2.5 rises #3 to #2 (1158) ahead of MAGI-2 at #3 (1156) with 1–3 point Elo moves across the same ten models (coverage stays 7/10). Reference-to-video re-derives with Dreamina Seedance 2.5 rising #4 to #3 (1158) ahead of MAGI-2 at #4 (1156), Gemini Omni Flash 1.2 leaving (off both text-to-video and image-to-video), MiniMax H3 Max (#6, 1149), Dreamina Seedance 2.0 (#7, 1139), Kling 4.0 (#8, 1137), and HeyGen Video 1 (#9, 1127) moving up one slot, and Dreamina Seedance 2.5 Flash (720p) returning at #10 on its image-to-video Elo (1126), restoring its five fal, KIE, MachGen, WaveSpeed, and Nunchux rows from `46e97417c~1`. Text-to-image (GPT Image 2.6 Sunburst 1264, GPT Image 2.5 Flare 1212), image editing (unchanged), and video editing (1–2 point Elo moves) keep their models and order. (ac-repkm1)

- Map `Eleven Music v2.5` to `elevenlabs` `v1.music` (`modelId: "music_v2_5"`, `pricingKey: "music"`, already priced at $0.15/min = $0.0025/s as of 2026-12-11) beside fal on frontier `music-vocal` (#9, 1023 Elo) after `@apicity/elevenlabs` widened its music request schemas to list `music_v2_5` (ac-hmeaj4).

- Refresh the frontier image and video boards to the December 12 UTC (December 13 in Bangkok) Artificial Analysis rankings; the seven audio and music boards stay unchanged on their December 11 snapshots. On text-to-video, Kung Fu Santa Preview enters at #4 (1170 Elo, unmapped; no public API) and MiniMax H3 Max returns at #10 (1148 Elo) mapped to fal (`minimax.h3Max.textToVideo` and `minimax.h3MaxTurbo.textToVideo`), while MAGI-2 and HeyGen Video 1 leave text-to-video (keeping their image-to-video and reference-to-video rows; text-to-video coverage is now 8/10). On image-to-video, Kung Fu Santa Preview enters at #1 (1172 Elo, unmapped), HiDream-O1-Video-1.1 leaves (was #10, unmapped), MAGI-2 moves to #2 (1157), and the remaining models shift down with small Elo moves (coverage stays 7/10). Reference-to-video re-derives with MiniMax H3 Max back at #7 (1148 from text-to-video) on fal (`minimax.h3Max.referenceToVideo` and `minimax.h3MaxTurbo.referenceToVideo`), Dreamina Seedance 2.5 rising #5 to #4 (1156) ahead of Hyperflow H3 at #5 (1155), HeyGen Video 1 falling #7 to #10 on its image-to-video Elo (1126), and Dreamina Seedance 2.5 Flash (720p) (1125) dropping off the derived top 10. Text-to-image, image editing, and video editing keep their order and Elo. (ac-fw6s61)

- Price ElevenLabs `scribe_v3` (`v1.speechToText`) at $0.20 per hour of audio, billed per second (https://elevenlabs.io/pricing/api, `asOf: "2026-12-11"`), with slug `scribe3` and display name `Scribe v3`, and map `Scribe v3` to `elevenlabs` `v1.speechToText` (`modelId: "scribe_v3"`) on frontier `stt` (#3; `stt` now maps 3 of 10 models) after `@apicity/elevenlabs` listed `scribe_v3` in its STT schema. The `v1.speechToText` billing record now names Scribe v2 and v3 (ac-fg1rck).

- Map `Eleven v4 Turbo` to `elevenlabs` `v1.textToSpeech` (`modelId: "eleven_v4_turbo"`, priced at $0.00004/character as of 2026-12-11) on both frontier `tts` (#2, beside fal) and `tts-clone` (#10, with the two-step `v1.voices.add` / `v1.voices.pvc` cloning note; `tts-clone` now maps 5 of 10 models) after `@apicity/elevenlabs` widened its TTS schema to list `eleven_v4_turbo` (ac-jq64um).

- Estimate KIE `nano-banana-3-layer-decomposition` using an integer `input.num_layers` (3–6) or `input.layer_prompts.length` (3–6 non-blank strings) when `costHints.outputImages` is omitted, keeping a warning that KIE bills the layers actually returned; omitted / `"auto"` requests still assume 6 layers and warn, `costHints.outputImages` still takes precedence without warning, and off-range, malformed, or conflicting `num_layers` / `layer_prompts` fail closed. Re-verified KIE `nano-banana-3` and `nano-banana-3-layer-decomposition` 1K–8K rates (4/6/9/18 credits; `asOf: "2026-12-11"`) with no surcharge for `video_url`, `mask_url`, or `output_format` (ac-eakfa0).

- Price fal `minimax/h3-max-turbo/reference-to-video` at its 2026-12-11 card rates: $0.025/$0.04/$0.08 per requested second at 480p/768p/1080p, down from $0.05/$0.08/$0.16 (the Turbo text- and image-to-video rates). The lower-bound warning now names $0.024 per 1,000 reference tokens beyond the 4,096 included (was $0.016), and the estimate's `rateAsOf` is 2026-12-11. The 5 s default at 768p is $0.20 (was $0.40). fal's pricing API still gives $0.05 per second and the card names no promotion, so the table keeps the published card. `minimax/h3-max/reference-to-video` and `3d-to-video` keep their own cards' rates (ac-vthzvr).

- Refresh the frontier image and video boards to the December 11 UTC (December 12 in Bangkok) Artificial Analysis rankings; the seven audio and music boards stay unchanged on their December 11 snapshots, and no model enters or leaves any board. On text-to-image, GPT Image 2.5 Flare (max) rises #5 to #4 (1213 Elo, was 1211) ahead of Nano Banana 3 at #5 (1212), while GPT Image 2.6 Flare (max) ticks to 1228 and Kling Image 4.0 to 1177. On image-to-video, HeyGen Video 1 rises #10 to #9 (1126, was 1125) ahead of HiDream-O1-Video-1.1 at #10 (1125, was 1129), while Elo ticks down across the top eight (MAGI-2 to 1158, Dreamina Seedance 2.5 to 1156). Reference-to-video re-derives with Hyperflow H3 rising #5 to #4 (1156 from text-to-video) ahead of Dreamina Seedance 2.5 at #5 (tied at 1156 from image-to-video; text-to-video source order breaks the tie) and MAGI-2 at #3 (1158). Image editing and text-to-video keep their order and Elo, and video editing moves by Elo only. (ac-7fi0zt)

- Price xAI `grok-voice-3.0` per connected audio second at $0.08 per minute ($4.80 per hour, stored as `0.08 / 60` USD/s), from https://docs.x.ai/developers/pricing.md on 2026-12-11, requiring `costHints.durationSeconds` and warning that $0.004 per text input bills on top (floor estimate). Add slug `grokvoice3p0` and display name `Grok Voice 3.0`, remove `pricingKey: "unpriced"` on frontier `s2s` #3 (`xai` `v1.realtime.clientSecrets` `grok-voice-3.0`), and keep `grok-voice-think-fast-2.0` deliberately unpriced. Frontier `s2s` #3 now displays `0.0013333333 USD/s`. Existing `speech-to-text` REST pricing ($0.10/hr) is unchanged (ac-f0ks3u).

- Price ElevenLabs `scribe_v2` and `scribe_v2_medical` at $0.20 per hour (was $0.22) and `scribe_v2_realtime` at $0.22 per hour (was $0.39), stored per second, from https://elevenlabs.io/pricing/api on 2026-12-11. `forced-alignment` follows the batch speech-to-text rate to $0.20 per hour. The table's `asOf` is 2026-12-11 for every ElevenLabs entry; the text-to-speech, music, sound-effects, voice-changer, voice-isolator, dubbing and dialogue rates are unchanged. Frontier `stt` #8 (Scribe v2) on `elevenlabs` `v1.speechToText` prices at 0.0000555556 USD/s (ac-m0g8bm).

- **Breaking:** `FrontierEntry.elo` and `FrontierRow.elo` are optional. They are set (equal to `score`) on Elo boards and absent on the `wer` and `index` boards. `FrontierType` gains seven codes, and `FrontierTypeInfo` and `FrontierSnapshot` gain `metric`. Read `score`, or check `elo !== undefined`, and handle the new codes (ac-7hs25l).

- Refresh the frontier boards to the December 10 UTC (December 11 in Bangkok) Artificial Analysis rankings. HeyGen Video 1 returns to text-to-video at #10 (1148 Elo) with its fal (`heygen.heygenVideo.textToVideo`) and WaveSpeed (`api.v3.heygen.video1p0.textToVideo`) routes, and MiniMax H3 Max leaves that board; its fal endpoints are unchanged. MAGI-2 rises to #7 on text-to-video (1150) and takes image-to-video #1 (1162) from Dreamina Seedance 2.5 (1160). Reference-to-video re-derives with MAGI-2 at #3, HeyGen Video 1 back at #7 with its text-to-video 1148 on its fal (`heygen.heygenVideo.referenceToVideo`) and WaveSpeed (`api.v3.heygen.video1p0.referenceToVideo`) reference routes, and MiniMax H3 Max out. Text-to-image and image editing keep their order and Elo, and video editing moves by Elo only. (ac-r564ie)

- Refresh all six frontier top-10 boards to the December 9 UTC (December 10 in Bangkok) Artificial Analysis rankings. Nano Banana 3 enters text-to-image at #4 (1212 Elo) and image editing at #5 (1189) with its fal (`nanoBanana3.textToImage`, `nanoBanana3.edit`), WaveSpeed (`api.v3.google.nanoBanana3.textToImage`, `api.v3.google.nanoBanana3.edit`), Nunchux (`v2.google.v1beta.interactions`) and Google Vertex global `generateContent` (`gemini-nano-banana-3`) routes, as Nano Banana 2.1 leaves text-to-image and Seedream 5.5 leaves image editing; their endpoints are unchanged. Agnes Video 3.0 Preview (Sapiens AI) leads text-to-video at 1178 Elo with no apicity endpoint, and HeyGen Video 1 leaves that board. Reference-to-video re-derives with Dreamina Seedance 2.5 Flash (720p) back at #10 (1130 Elo) and HeyGen Video 1 out, its best Elo now its image-to-video 1125. (ac-15luh8)

- Price KIE `gemini-omni-video` and `google/gemini-omni-flash-1-1` per second of output by resolution, as KIE has billed them since 2026-12-09 (feed, product pages and models API re-read that day): 9 / 10 / 22 credits ($0.045 / $0.05 / $0.11) per second at 720p / 1080p / 4k, and Flash 1.1 adds 360p at 4 credits ($0.02). They were priced per video from the September pull. The default request, 4 s at 720p, is $0.18 (was $0.315); 10 s at 720p is $0.45 (was $0.63); 4 s at 1080p is $0.20 (was $0.315); 4 s at 4k is $0.44 (was $0.735); 4 s at 360p on Flash 1.1 is $0.08 (was $0.315). A video edit (`video_list`) ignores `duration` upstream and bills the input video's length, so it now prices `costHints.durationSeconds` at the same rates (5 s at 720p is $0.225; it was a flat $0.84, $1.26 at 4k) and fails closed with a warning naming that hint without it (ac-8xslvw).

- Price Google Flow's three retired video ids at the credits of the models upstream runs them on since Google retired them in Flow on 2026-12-05 (useapi.net endpoint page and changelog, re-read 2026-12-09): `veo-3.1-fast` as Veo 3.1 Lite, 10 credits (5 on Ultra; was 20 and 10, so $0.20 on Pro, was $0.40); `veo-3.1-quality` as an 8 s Omni 1.2 Flash generation, 24 credits (was 100; $0.48 on Pro, was $2.00); and `omni-flash` as Omni 1.2 Flash, 12/18/24/30 credits at 720p and 4/6/8/10 at 360p for 4/6/8/10 s (was 7/10/12/15 and 4/5/6/7). An `omni-flash` edit bills its slice like `omni-flash-1.2`, 3 credits a second at 720p and 1 at 360p, twice that past 10 s (was a flat 20 and 10). Without `endFrameIndex_1`, `costHints.durationSeconds` or `costHints.inputDurationSeconds`, an edit on either id quotes the longest edit from the start frame, 15 s from frame 0 (60 credits at 720p, 20 at 360p), and warns that it is an upper bound; `omni-flash-1.2` failed closed there before. Every `omni-flash` edit keeps a quote, as it had one at the flat price: an unusable slice also quotes the upper bound, with a warning. `estimateEndpoint` prices googleflow `POST v1.videos` with no `model` as `veo-3.1-lite`, the model upstream runs by default; `computeEstimate` still needs a model or an endpoint. The three ids take the slug and display name of the model they run (`veo3p1l` / Veo 3.1 Lite, `geminiomni1p2f` / Gemini Omni 1.2 Flash), and googleflow `omni-flash` leaves the frontier video-editing Gemini Omni Flash 1.1 row (ac-w03y60).

- Price WaveSpeed Wan 3.0 Prime (`alibaba/wan-3.0-prime/text-to-video`, `image-to-video`, `image-to-video-spicy`, `reference-to-video`, and `video-edit`) at its 2026-12-09 list rates of $0.07/$0.14/$0.28 per second at 480p/720p/1080p, down from $0.075/$0.15/$0.30, verified against 61 free `/api/v3/model/price` quotes (`tests/fixtures/wavespeed-evidence/alibaba-wan-3-0-prime-2026-12-09.json`, `discount_rate` 90 unchanged). Reference-video and video-edit unit rules are unchanged (ac-hih2zr).

- Price fal HeyGen Video (`heygen/heygen-video/text-to-video`, `image-to-video`, and `reference-to-video`) at its 2026-12-09 card rates. Text- and image-to-video: $0.02/$0.035/$0.075/$0.075 per second at 480p/768p/1080p/2K, up from $0.02/$0.02/$0.06/$0.06. Reference-to-video: $0.025/$0.05/$0.08/$0.095, up from the same old rates. The 5 s default at 768p is $0.175 (was $0.10), or $0.25 for reference-to-video. fal's pricing API still gives one unit price of $0.02 per second for all three, which is not reference-to-video's $0.025 at 480p; the table keeps the published card (ac-56i8d6).

- Refresh all six frontier top-10 boards to the December 8 UTC (December 9 in Bangkok) Artificial Analysis rankings. HeyGen Video 1 returns at #10 in image-to-video with its fal (`heygen.heygenVideo.imageToVideo`) and WaveSpeed (`api.v3.heygen.video1p0.imageToVideo`) routes as SkyReels V4 leaves the board. Dreamina Seedance 2.5 leads image-to-video at 1163 Elo ahead of MAGI-2, and Utopai X leads text-to-video tied with Wan 3.0 at 1172 Elo. (ac-lhlpzt)

- KIE `gpt-5-6-luna` is priced at 0.10 / 0.60 / 0.01 / 0.125 USD per million
  input, output, cached-input and cache-write tokens (20 / 120 / 2 / 25
  credits), from the 2026-12-08 feed rows, up from 0.056 / 0.336 / 0.0056 /
  0.07. KIE kept the list price and cut its discount from 72% to 50%. Not a
  breaking change; the evidence is
  `tests/fixtures/kie-pricing-evidence/chat-models-2026-12-08.json`
  (ac-6l0ej0).

- Refresh the frontier rankings from December 4 UTC (December 5 in Bangkok). SkyReels V4 returns at #10 in image-to-video with its WaveSpeed route. Wan 3.0 leads text-to-video at 1174 Elo, one point ahead of Utopai X. HeyGen Video 1 ranks ninth in text-to-video and seventh in reference-to-video. (ac-t48dw6)

- Refresh all six frontier top-10 lists to the 2026-12-03 Artificial Analysis rankings, including video editing v1.2. The Quality and Fast variants of FLUX 3.1 Image enter both image boards, and HiDream-O1-Video-1.1 enters image-to-video. These entries have no mapped endpoints yet. Utopai X takes first in text-to-video, tied with Wan 3.0 at 1175 Elo (ac-n5naf4).

- Price OpenAI `gpt-5.6-sol` at the Standard rates OpenAI published once its promotion ended on 2026-11-30 (re-read 2026-12-02): $5.00 input, $0.50 cached input, $6.25 30-minute cache writes and $30.00 output per million tokens up to 272,000 input tokens (was $4.00 / $0.40 / $5.00 / $20.00), and $10.00 / $1.00 / $12.50 / $45.00 for the whole request above that (was $8.00 / $0.80 / $10.00 / $30.00). The row's `source.asOf` is now 2026-12-02. The declared-usage contract, the 272,000-token boundary and the fail-closed rules are unchanged (ac-bs1q3u).

- Re-read WaveSpeed Wan 3.0 on 2026-11-30. `alibaba/wan-3.0/text-to-video`, `image-to-video` and `reference-to-video` now have `discount_rate` 90 (was 95 on 2026-11-02), and `alibaba/wan-3.0/video-edit` has 90 (was 100). `base_price` and the list cells are unchanged: 40 free quotes across resolutions, durations, omitted defaults and reference or input video match the estimates. The pages publish no end date, so the rows stay on the list price rather than the 90% payable amount (ac-m7ityt).

- Re-read WaveSpeed Seedance 2.5 on 2026-11-30. List cells are unchanged, and `output_format` is not a price input. `bytedance/seedance-2.5/reference-to-video` now has `discount_rate` 90 (was 100 on 2026-11-02) with no published end date, so the row stays on the list price rather than the 90% payable amount (ac-xiypdk).

- `wavespeed-ai/minimax-h3/video-edit` is re-verified as of 2026-11-30, with rates unchanged. The model page now lists the price inputs without the formula, and `enable_prompt_expansion` is not one of them. Free quotes with it true, false and omitted all return the 0.30 USD list price this table estimates (ac-dh17go).

- Refresh the video frontier boards (`FRONTIER`, `docs/frontier.md`) to the 2026-11-30 Artificial Analysis capture (was 2026-11-25); `t2i` and `i2i` keep 2026-11-25. `i2v` adds `MAGI-2` (#1, unmapped) and `Kling 4.0` (#6) while `Hyperflow H3` and `MiniMax H3 Max` leave; `t2v` adds `MAGI-2` (#7, unmapped) while `FLUX 3` leaves; `v2v` is unchanged. `Kling 4.0` maps to fal `kling.v4.imageToVideo` and KIE `kling-4.0/keyframe-to-video` and `kling-4.0/flash-keyframe-to-video` on `i2v`, and to fal `kling.v4.referenceToVideo` and KIE `kling-4.0/reference-to-video` and `kling-4.0/flash-reference-to-video` on derived `r2v`, where it enters at #9 and `SkyReels V4` falls below the top 10 (ac-4mf4pj).
- Refresh the frontier registry (`FRONTIER`, `docs/frontier.md`) to the 2026-11-25 Artificial Analysis boards (was 2026-11-19): `i2v` adds `Boreal-H3` (#3, unmapped) and `Dreamina Seedance 2.5 Flash (720p)` (#6, mapped to KIE `bytedance/seedance-2-5-flash`) while `P-Video-2-Pro` and `Pika H3 Flex` leave; derived `r2v` grows to 8 entries with `Dreamina Seedance 2.5 Flash (720p)` (#8, KIE) and moves `MiniMax H3 (768p)` (#2) ahead of `Dreamina Seedance 2.5` (#3); `t2v` swaps `Gemini Omni Flash 1.2` (#6) ahead of `FLUX 3 Max` (#7); `t2i`, `i2i`, and `v2v` hold their top 10 with refreshed Elos (ac-9v29g5).
- KIE Gemini 4 Argon (`gemini-4-argon`, `gemini-4-argon-openai`) permanently keeps its `gemini-4-argon-cached-input` disposition without `cacheRead: 0.04` (non-breaking): 2026-11-22 paired cache-hit probes on both OpenAI-compat and native Gemini endpoints (`tests/fixtures/kie-pricing-evidence/gemini-4-argon-cache-probe-2026-11-22.json`) returned no cached token count and billed all 4 calls at the full uncached `160 credits/1M` (`$0.80/1M`) input rate with no cache discount (ac-o8ihgj / ac-pillso).

### Added

- Price Vertex AI Veo models (`veo-3.1-generate-001`, `veo-3.1-fast-generate-001`, `veo-3.1-lite-generate-001`, `veo-3.0-generate-001`, `veo-3.0-fast-generate-001`, `veo-2.0-generate-001`) per generated second by resolution and `generateAudio` flag from the Vertex AI pricing page (read 2026-12-09), and classify `predictLongRunning` (`metered`, `seconds`) and `fetchPredictOperation` (`followup`) in `ENDPOINT_BILLING` (jt-h1k8.2).

- Register fal Nano Banana 3 upsample (`google/nano-banana-3/upsample`, `POST nanoBanana3.upsample`, display `"Nano Banana 3 Upsample"`, `source.asOf: "2026-12-09"`) in `FAL_DYNAMIC_PRICING_ENDPOINTS`, `FAL_DYNAMIC_BILLED_UNITS`, `ENDPOINT_PRICING_KEYS`, `ENDPOINT_BILLING`, and `ENDPOINT_COST_POLICIES` (`prohibitive`). Token-billed at $1.764/1M input image and $35.294/1M output image tokens ($1 per billable unit); the recorded 2K upsample of one `cat1.jpg` billed `0.059293920` units ($0.0593), exactly 1680 output image tokens with no input image charge. (ac-eti3pz)

- Register fal Nano Banana 3 segment (`google/nano-banana-3/segment`, `POST nanoBanana3.segment`, display `"Nano Banana 3 Segment"`, `source.asOf: "2026-12-09"`) in `FAL_DYNAMIC_PRICING_ENDPOINTS`, `FAL_DYNAMIC_BILLED_UNITS`, `ENDPOINT_PRICING_KEYS`, `ENDPOINT_BILLING` and `ENDPOINT_COST_POLICIES` (`prohibitive`). Billing is by tokens: $1.764/1M input text+image, $8.823/1M text+thinking output and $35.294/1M output image ($1 per billable unit). The recorded 1K minimal-thinking cutout of one object from `cat1.jpg` billed `0.044190656` units. At those rates, the only whole-token split with a 1K image's 1120 output image tokens is 1162 input, 296 text+thinking and 1120 output image tokens. (ac-267nma)

- Register fal Nano Banana 3 layer decomposition (`google/nano-banana-3/layer-decomposition`, `POST nanoBanana3.layerDecomposition`, display `"Nano Banana 3 Layer Decomposition"`, `source.asOf: "2026-12-09"`) in `FAL_DYNAMIC_PRICING_ENDPOINTS`, `FAL_DYNAMIC_BILLED_UNITS`, `ENDPOINT_PRICING_KEYS`, `ENDPOINT_BILLING` and `ENDPOINT_COST_POLICIES` (`prohibitive`). Billing is by tokens, each layer counted as one output image: $1.764/1M input text+image, $8.823/1M text+thinking output and $35.294/1M output image ($1 per billable unit). The recorded 1K minimal-thinking split of `cat1.jpg` into three layers billed `0.127531866` units, and the wallet fell by exactly that many dollars. Three 1K layers are 3360 output image tokens ($0.1186); the whole-token splits of the rest are 1219 input with 770 text+thinking tokens, or 4160 input with 182. (ac-aytsqb)

- Register fal Nano Banana 3 SVG layering (`google/nano-banana-3/svg-layering`, `POST nanoBanana3.svgLayering`, display `"Nano Banana 3 SVG Layering"`, `source.asOf: "2026-12-09"`) in `FAL_DYNAMIC_PRICING_ENDPOINTS`, `FAL_DYNAMIC_BILLED_UNITS`, `ENDPOINT_PRICING_KEYS`, `ENDPOINT_BILLING` and `ENDPOINT_COST_POLICIES` (`prohibitive`). Billing is by tokens, the SVG markup at the text output rate: $1.764/1M input text+image, $8.823/1M text+thinking output and $35.294/1M output image ($1 per billable unit). The recorded 1K minimal-thinking call (a short prompt, no `image_urls`) billed `0.015609645` units, and the wallet fell by exactly that many dollars. That is less than one 1K output image (1120 tokens, $0.0395), so the 800×800 PNG preview was not billed as a 1K image; without image tokens, the whole-token splits are 11, 2952, 5893 or 8834 input with 1767, 1179, 591 or 3 text+thinking tokens. (ac-i5gke2)

- Register fal Nano Banana 3 dense perception (`google/nano-banana-3/dense-perception`, `POST nanoBanana3.densePerception`, display `"Nano Banana 3 Dense Perception"`, `source.asOf: "2026-12-09"`) in `FAL_DYNAMIC_PRICING_ENDPOINTS`, `FAL_DYNAMIC_BILLED_UNITS`, `ENDPOINT_PRICING_KEYS`, `ENDPOINT_BILLING` and `ENDPOINT_COST_POLICIES` (`prohibitive`). Billing is by tokens, the perception map counted as one output image: $1.764/1M input text+image, $8.823/1M text+thinking output and $35.294/1M output image ($1 per billable unit). The recorded 1K minimal-thinking metric depth map of `cat1.jpg` billed `0.049230278` units, and the wallet fell by exactly that many dollars. One 1K map is 1120 output image tokens ($0.0395); the whole-token splits of the rest are 1288 input with 842 text+thinking tokens, or 4229 input with 254. (ac-8opbso)

- Register fal Nano Banana 3 video to image (`google/nano-banana-3/video-to-image`, `POST nanoBanana3.videoToImage`, display `"Nano Banana 3 Video to Image"`, `source.asOf: "2026-12-09"`) in `FAL_DYNAMIC_PRICING_ENDPOINTS`, `FAL_DYNAMIC_BILLED_UNITS`, `ENDPOINT_PRICING_KEYS`, `ENDPOINT_BILLING` and `ENDPOINT_COST_POLICIES` (`prohibitive`). Billing is by tokens, the input video at the input rate: $1.764/1M input text+image+video, $8.823/1M text+thinking output and $35.294/1M output image ($1 per billable unit). The recorded 1K minimal-thinking image from the 3 s `cat1` clip billed `0.048937988` units, and the wallet fell by exactly that many dollars. One 1K image is 1120 output image tokens ($0.0395); the whole-token splits of the rest are 232 input with 1020 text+thinking tokens, or 3173 input with 432. (ac-lgxr5a)

- Register fal Nano Banana 3 edit (`google/nano-banana-3/edit`, `POST nanoBanana3.edit`, display `"Nano Banana 3 Edit"`, `source.asOf: "2026-12-09"`) in `FAL_DYNAMIC_PRICING_ENDPOINTS`, `FAL_DYNAMIC_BILLED_UNITS`, `ENDPOINT_PRICING_KEYS`, `ENDPOINT_BILLING`, and `ENDPOINT_COST_POLICIES` (`prohibitive`). Token-billed at $1.764/1M input text+image, $8.823/1M text+thinking output, and $35.294/1M image output ($1 per billable unit); the recorded 1K minimal-thinking edit of one `cat1.jpg` billed `0.044024801` units ($0.0440). (ac-wbbmnr)

- Register fal Nano Banana 3 text-to-image (`google/nano-banana-3`, `POST nanoBanana3.textToImage`, display `"Nano Banana 3"`, `source.asOf: "2026-12-09"`) in `FAL_DYNAMIC_PRICING_ENDPOINTS`, `FAL_DYNAMIC_BILLED_UNITS`, `ENDPOINT_PRICING_KEYS`, `ENDPOINT_BILLING`, and `ENDPOINT_COST_POLICIES` (`prohibitive`). Token-billed at $1.764/1M input, $8.823/1M text+thinking output, and $35.294/1M image output ($1 per billable unit); the recorded 1K minimal-thinking call billed `0.041770316` units ($0.0418). (ac-j18pj4)

- Price WaveSpeed Google Nano Banana 3 edit (`google/nano-banana-3/edit`, slug `nb3`, display `Nano Banana 3 Edit`) per image at $0.05 (1K, default), $0.07 (2K), $0.14 (4K), and $0.40 (8K) list, plus $0.005 per input image and $0.014 for each enabled web or image search (`background`, `output_format`, and `aspect_ratio` add nothing; free quotes read 2026-12-09, which replace the survey's $0.002 per input image). The recorded 1k edit of one `cat1.jpg` billed $0.0495 ($0.055 list). (ac-eumrz2)

- Price WaveSpeed Google Nano Banana 3 text-to-image (`google/nano-banana-3/text-to-image`, slug `nb3`, display `Nano Banana 3`) per image at $0.05 (1K, default), $0.07 (2K), $0.14 (4K), and $0.40 (8K) list, plus $0.014 for each enabled web or image search (`background`, `output_format`, and `aspect_ratio` add nothing; free quotes and `llms.txt` read 2026-12-09). (ac-d6qayc)

- Price fal Seedream 5.5 Layerize (`bytedance/seedream/v5.5/layerize`) at $0.012 per request for the input image plus $0.03 per returned output image (base image included) at `auto_1K`/`auto_1.5K` and $0.0405 at `auto_2K`. Under default `auto`, `costHints.inputWidth` and `costHints.inputHeight` select $0.03 up to 2,610,000 source pixels and $0.0405 above (quoting $0.0405 as an upper bound with a warning when omitted); `costHints.outputImages` supplies the returned count within `max_images` (quoting `max_images` as an upper bound with a warning when omitted). Verified against a recorded `auto_1K` call (`max_images: 2`, 2 outputs, `x-fal-billable-units` 2.4 = $0.072). (ac-gj15ft)

- Estimate Nunchux Nano Banana 3 (`gemini-nano-banana-3`, `v2.google.v1beta.interactions`) per image at $0.0336 for 1K, $0.0504 for 2K and $0.113 for 4K, Google's list rates as Nunchux's feed quotes them (read 2026-12-09). An omitted `image_size` prices at 4K; `512` and `8K` find no rate (ac-od75ts).

- KIE HappyWan Video (`happywan/video`) is priced per second by resolution at
  0.05 / 0.10 / 0.20 USD (10 / 20 / 40 credits) at 480P / 720P / 1080P, on the
  output seconds plus the `reference_video_urls` seconds at the same rate.
  HappyWan Video Prime (`happywan/video-prime`) is priced at 0.068 / 0.14 /
  0.28 USD (13.6 / 28 / 56 credits) per output second, plus 0.0408 / 0.084 /
  0.168 USD (8.16 / 16.8 / 33.6 credits) per input video second as an extra.
  Both default to 1080P. The default `duration: -1` bills the length the model
  picks, so it needs `costHints.durationSeconds`; reference clips need
  `costHints.inputDurationSeconds`. Rates from the feed rows and the models API
  pricingDesc read 2026-12-08, which agree; recorded 2 s clips at 480P billed
  20 and 27.2 credits (ac-6l0ej0).

- Pin the recorded 1024×1024 MachGen `MAI-Image-2.7-Flash` text-to-image (`POST api.v0.generate`, `task_type: "T2I"`) receipt against token-usage pricing (task `bd5b540e`, 19 text-in, 0 image-in, 1,024 image-out tokens = 10,273.25 → 10,273 micros = $0.010273). (ac-p3st0j)

- Price MachGen `MAI-Image-2.7-Flash` (`POST api.v0.generate`, slug `mai2p7f`, display `"MAI Image 2.7 Flash"`, `source.asOf: "2026-12-07"`) by declared token usage at $1.75 per 1M text input tokens, $2.50 per 1M image input tokens, and $10 per 1M image output tokens (passing `costHints.inputTokens`, `costHints.imageInputTokens`, and `costHints.imageOutputTokens`; failing closed without them), and map `machgen` beside `fal` and `wavespeed` on the frontier `i2i` #7 `MAI-Image-2.7-Flash` row. Verified against a recorded 1024×1024 edit (task `18ffda88`, 12,123 micros = $0.012123). (ac-vc0rbz)

- Map MachGen `MAI-Image-2.7` (`POST api.v0.generate`, `task_type: "T2I"`) beside `fal` and `wavespeed` on the frontier `t2i` #4 `MAI-Image-2.7` row, and pin the recorded 1024×1024 text-to-image receipt (task `426da13b`, 19 text-in, 0 image-in, 1,024 image-out tokens = 34,911 micros = $0.034911). (ac-86b7rr)

- Price MachGen `MAI-Image-2.7` (`POST api.v0.generate`, slug `mai2p7`, display `"MAI Image 2.7"`, `source.asOf: "2026-12-07"`) by declared token usage at $5 per 1M text input tokens, $8 per 1M image input tokens, and $34 per 1M image output tokens (passing `costHints.inputTokens`, `costHints.imageInputTokens`, and `costHints.imageOutputTokens`; failing closed without them), and map `machgen` beside `fal` and `wavespeed` on the frontier `i2i` #1 `MAI-Image-2.7` row. Verified against a recorded 1024×1024 edit (task `95a475f1`, 40,817 micros = $0.040817). (ac-s18uat)

- Price WaveSpeed FLUX 3.1 Image edit (`black-forest-labs/flux-3.1-image/edit`) per image at $0.030/$0.060/$0.280 in `quality` mode (default) and $0.015/$0.040/$0.110 in `fast` mode across 1K, 2K, and 4K with no per-input-image or mask surcharge, and map both ranked variants on the `i2i` frontier board. (ac-deg7pa)

- Price WaveSpeed FLUX 3.1 Image text-to-image (`black-forest-labs/flux-3.1-image/text-to-image`) per image at $0.030/$0.060/$0.280 in `quality` mode (default) and $0.015/$0.040/$0.110 in `fast` mode across 1K, 2K, and 4K, and map both ranked variants on the `t2i` frontier board. (ac-fzo3gs)

- Price WaveSpeed Seedream 5.5 layer decomposition by its requested image limit at $0.020 per image for 1K or 1.5K and $0.035 for 2K, plus $0.008 for the input photo. (ac-9al593)

- Price WaveSpeed Seedream 5.5 text-to-image at $0.020 per 1K or 1.5K image, $0.035 at 2K, and $0.079 at 3K before discounts. (ac-70sa6h)

- Estimate WaveSpeed MAI Image 2.7 Flash text-to-image at $0.025 per 1K image or $0.041 per 2K image in every aspect ratio. (ac-1cxmih)

- Price WaveSpeed Kling Image 4.0 long images by page type, width and ecommerce length, plus $0.003 per reference. A short 1K ecommerce page with one photo costs $0.238. (ac-6lry1f)

- Price WaveSpeed Kling Image 4.0 sets at $0.063 per 2K output, $0.094 per 4K output and $0.157 per 8K output. Each reference adds $0.003 once per set. (ac-d6xxed)

- Price WaveSpeed GPT Image 2 edits across all nine quality and resolution combinations. The first input is included and each additional input costs $0.012. (ac-i7g2ag)

- Price fal Seedream 5.5 text-to-image per output at $0.03 through 2,601,123 pixels, $0.0525 through 4,624,220 pixels, and $0.1185 through 8,294,400 pixels. The default 2K output costs $0.0525. (ac-b8cj9h)

- Document fal MAI-Image-2.7 Flash text-to-image pricing at $1.75 per million text input tokens and $10 per million image output tokens, rounded up to $0.0001 per request. (ac-5uiy0s)

- Price fal `kling/v4/long-image` across both resolutions, all three ecommerce lengths, and the webpage rate. Each product, style or subject reference adds $0.003. (ac-nxwdrk)

- Estimate Nunchux Seedream 5.5 by output size and input image count. One output costs $0.02 at 1K or 1.5K and $0.035 at 2K, plus $0.008 per input image. (ac-mmg6b6).

- Add Nunchux to the Kling Image 4.0 text-to-image frontier entry. The default 2K estimate matches the recorded $0.063 charge (ac-8ccu60).

- Price Nunchux Kling Image 4.0 at $0.063, $0.094 and $0.157 per 2K, 4K and 8K output, plus $0.003 per input image or element. Pass the returned count in `costHints.outputImages` for an automatic series (ac-gi8h8f).

- Price Nunchux `gpt-image-2` at $5 / $8 / $30 per 1M text-input / image-input / image-output tokens (survey price feed 2026-12-03, `credit_value_usd` 1, slug `gi2`). A recorded low 1024x1024 image (10 text tokens, 196 image-output tokens) prices at 0.005930 USD, the wallet debit. The text-to-image frontier maps this model on Nunchux and notes that quality is capped at medium, so the board's high setting cannot be reproduced (ac-t3zpd9).

- Map Nunchux `v2.openai.images.edits` to GPT Image 2.5 Flare on the image-to-image frontier. The recorded edit used 22 text-input, 768 image-input and 196 image-output tokens, matching the $0.012134 wallet debit (ac-8hbzxp).

- Price Nunchux `gpt-image-2.5-flare` at $5 per million text-input tokens, $8 per million image-input tokens and $30 per million image-output tokens. The text-to-image frontier maps this model to `v2.openai.images.generations` (ac-pofog4).

- Map Nunchux `v2.openai.images.edits` on the GPT Image 2.5 Sunburst image-to-image frontier. The recorded edit used 22 text-input, 768 image-input and 196 image-output tokens, matching a $0.012134 wallet debit (ac-h4ovh0).

- Price Nunchux `gpt-image-2.5-sunburst` at $5 / $8 / $30 per 1M text-input / image-input / image-output tokens, the same rates as GPT Image 2.6 (price feed re-read 2026-12-04, `credit_value_usd` 1, slug `gi2p5sb`). A recorded low 1024x1024 image (10 text tokens, 196 image-output tokens) prices at 0.005930 USD, the wallet debit. The text-to-image frontier maps this model on Nunchux (ac-61qwpl).

- Price fal FLUX 3.1 Image (Fast) edit-image (`blackforestlabs/flux-3.1/fast/edit-image`) per image by resolution tier: $0.015 at `1k` (default), $0.04 at `2k`, and $0.11 at `4k`, independent of aspect ratio and reference image count (card read 2026-12-04; slug `flux3p1if`, display `FLUX 3.1 Image (Fast) Edit`). Maps `FLUX 3.1 Image (Fast)` (#9) on the `i2i` frontier board (ac-h71lyh).

- Price fal FLUX 3.1 Image (Fast) text-to-image at $0.015 for 1K, $0.04 for 2K, and $0.11 for 4K per image. The text-to-image frontier now maps all ten ranked models. (ac-j3l5hv).

- Price fal FLUX 3.1 Image (Quality) edit-image (`blackforestlabs/flux-3.1/edit-image`) per image by resolution tier: $0.03 at `1k` (default), $0.06 at `2k`, and $0.28 at `4k`, independent of aspect ratio and reference image count (card read 2026-12-04; slug `flux3p1i`, display `FLUX 3.1 Image Edit`). Maps `FLUX 3.1 Image (Quality)` (#8) on the `i2i` frontier board (ac-7a6bf6).

- Price fal FLUX 3.1 Image (Quality) text-to-image (`blackforestlabs/flux-3.1/text-to-image`) per image by resolution tier: $0.03 at `1k` (default), $0.06 at `2k`, and $0.28 at `4k`, independent of aspect ratio (card read 2026-12-03; slug `flux3p1i`, display `FLUX 3.1 Image`). Maps `FLUX 3.1 Image (Quality)` (#7) on the `t2i` frontier board (ac-44apn1).

- Price Nunchux Kling 4.0 text-to-video by requested seconds at $0.157/s for 720p and $0.2355/s for 1080p. (ac-4gmvud).

- Price Nunchux Kling 4.0 Omni Video at $0.157/s or $0.2355/s for 720p or 1080p, and $0.0942/s or $0.1413/s with video input. (ac-vd8hvp).

- Price Nunchux Kling 4.0 image-to-video per requested second at $0.157 for 720p and $0.2355 for 1080p. (ac-luzz7c).

- Price Nunchux MiniMax H3 Fast reference-to-video at both short edges and performance tiers. Reference clips add their length at the output rate, and images after the fifth cost $0.009–$0.015 each. (ac-nj9ztv).

- Price Nunchux MiniMax H3 Fast frame generation by requested seconds. Radical Value costs $0.018/s at 480 pixels and $0.024/s at 768 pixels. Radical Speed costs $0.022/s and $0.030/s, respectively. (ac-6fwqso).

- Price Nunchux Seedance 2.5 Flash at $7.00 per million video tokens, or $4.30 with reference video, at both 480p and 720p. (ac-ken4jb).

- Price WaveSpeed Wan 3.0 Spicy image-to-video at $0.05, $0.10 or $0.20 per output second at 480p, 720p or 1080p, respectively. (ac-nywtjm).

- Price WaveSpeed Wan 3.0 Prime video edits at $0.075/$0.15/$0.30 per second at 480p/720p/1080p. Billing includes the source and output, each capped at 15 seconds. The route appears in the video-editing frontier. (ac-9zbji5).

- Price WaveSpeed Wan 3.0 Prime Spicy image-to-video at $0.075/$0.15/$0.30 per generated second at 480p/720p/1080p. (ac-8tkixx).

- Price WaveSpeed Wan 3.0 Prime reference-to-video at $0.075/$0.15/$0.30 per second at 480p/720p/1080p. Reference videos add up to 15 billed seconds. Pass their total length in `costHints.inputDurationSeconds`. (ac-aue6sb).

- Price WaveSpeed Wan 3.0 Prime text-to-video at $0.075/$0.15/$0.30 per generated second at 480p/720p/1080p and list the route in the text-to-video frontier. (ac-ee0yc3).

- Price WaveSpeed Wan 3.0 Prime image-to-video at $0.075/$0.15/$0.30 per output second at 480p/720p/1080p. Billed seconds are rounded up and limited to 2–30. (ac-06aw7u).

- Price WaveSpeed Kling 4.0 video extension at $0.157/$0.235/$0.549 per newly generated second at 720p/1080p/4K. The default adds five seconds at 720p. (ac-m1slfe).

- Price WaveSpeed Kling 4.0 video edits at $0.094/$0.141/$0.329 per billed second at 720p/1080p/4K. Billed seconds equal the output duration plus the longer of output and source. Supply `costHints.inputDurationSeconds` for the source length. (ac-l1byug).

- Price WaveSpeed Kling 4.0 Flash video edits using `costHints.inputDurationSeconds` at $0.126 per rounded-up input second, up to 20 seconds (ac-3jcb3k).

- Price WaveSpeed Kling 4.0 reference-to-video by resolution and the length of reference videos. HDR adds a charge per output second (ac-wlmaff).

- Price WaveSpeed Kling 4.0 Flash reference-to-video at $0.094 per output second without video references and $0.126 with video references (ac-7nze4a).

- Price WaveSpeed Kling 4.0 text-to-video at its five resolution and dynamic range list rates, from $0.157 to $0.627 per output second (ac-jv17sl).

- Price WaveSpeed Kling 4.0 Flash text-to-video at $0.094 per output second, with a five-second default (ac-71p2eg).

- Price the five WaveSpeed Kling 4.0 image-to-video resolution and dynamic range combinations at $0.157–$0.627 per output second before discounts (ac-dyt4te).

- Price WaveSpeed Kling 4.0 Flash image-to-video at $0.094 per output second, with a five-second default (ac-iv35dm).

- Price fal `kling/v4/flash/video-to-video` at $0.063 per billable second. Billable seconds equal `output + max(total input, output)`. Supply `costHints.inputDurationSeconds` for all video inputs. With companion videos and no explicit output duration, supply `costHints.durationSeconds` for the source length. (ac-qbknw2)
- Price fal `kling/v4/flash/reference-to-video` at $0.094 per output second for image references. Video references cost $0.063 per second on output plus the greater of output and total input duration. Supply the latter in `costHints.inputDurationSeconds`, including video elements. (ac-7vffam)
- Price fal `kling/v4/flash/text-to-video` at $0.094 per output second at 720p. (ac-vgbwfr)
- Price fal `kling/v4/flash/image-to-video` at $0.094 per output second at 720p ($0.47 for the default five seconds). (ac-zn0lpe)
- Price WaveSpeed MAGI-2 reference-to-video at $0.08 per output second. Reference media add no surcharge (ac-xqstzz).

- Price WaveSpeed MAGI-2 text-to-video at $0.08 per output second, including audio. The five-second default costs $0.40 (ac-xc9wz9).

- Price WaveSpeed MAGI-2 image-to-video at $0.08 per requested output second, or $0.40 for the five-second default (ac-o36su6).
- Price fal Seedance 2.5 Flash text-to-video (`bytedance/seedance-2.5/flash/text-to-video`) at $0.014 per 1,000 tokens for 480p and 720p (pricing API, 2026-11-30). A 480p 1:1 4 s clip is 38,800 tokens, $0.5432. A recorded 4 s 480p prompt-only clip (aspect left on `auto`) billed 38.83 units, $0.54362. `auto` duration and `auto` aspect ratio fail closed. No 1080p or 4k rate is published. Slug `sd2p5flash`, display "Seedance 2.5 Flash". The 2026-11-30 text-to-video board has no Flash row, so the frontier registry is unchanged (ac-ajxoja).
- Price MachGen `Seedance-2.5` at 2160p from the public pricebook, re-read 2026-11-25: 0.91368 USD per second without an input video and 0.56376 with one (913680 and 563760 micros). Both rows are gross, before their 15% Generation Credit, with no discount. The 480p, 720p and 1080p rates are unchanged. `source.asOf` for this model is `2026-11-25`. The frontier price range for MachGen `Seedance-2.5` now runs to 0.91368 USD/s (ac-z8xg5h).
- Price WaveSpeed SkyReels V4 reference-to-video by output seconds, mode, resolution, and the presence of a reference video ($0.08–$0.625/s). Add SkyReels V4 at #9 on the derived reference-to-video frontier (ac-wk1wse).
- Price MachGen `Seedance-2.5-Flash` text-to-video, image-to-video and reference-to-video from the public pricebook, read 2026-11-25: 0.067253 / 0.1512 USD per second at 480p / 720p without an input video, and 0.041312 / 0.09288 with one, where the reference video's seconds bill on top of the output (pass `costHints.inputDurationSeconds`). The rows carry no discount and a Generation Credit of 0. Slug `sd2p5flash`, display "Seedance 2.5 Flash". The MachGen entry now appears on the image-to-video and reference-to-video frontier boards. A recorded 4 s 480p image-to-video billed 0.269012 USD, the quote (ac-m9pco1).
- Price WaveSpeed Seedance 2.5 Flash reference-to-video (`bytedance/seedance-2.5-flash/reference-to-video`) at 0.12 / 0.24 / 0.60 / 1.20 USD per output second for 480p / 720p / 1080p / 4k. With reference videos, the reference seconds plus the output seconds bill at 0.075 / 0.15 / 0.375 / 0.75 USD per second; pass `costHints.inputDurationSeconds`. Slug `sd2p5flash`, display "Seedance 2.5 Flash". The WaveSpeed endpoint now appears beside fal and KIE on the reference-to-video frontier board (ac-ifaxto).
- Price WaveSpeed Seedance 2.5 Flash image-to-video (`bytedance/seedance-2.5-flash/image-to-video`) at 0.12 / 0.24 / 0.60 / 1.20 USD per second for 480p / 720p / 1080p / 4k (slug `sd2p5flash`, display "Seedance 2.5 Flash"). The WaveSpeed endpoint now appears beside KIE and fal on the image-to-video frontier board (ac-nrpv6b).
- Price fal Seedance 2.5 Flash reference-to-video at $0.014 per 1,000 tokens. Video references apply a 0.614 multiplier to input and output tokens. Add the endpoint to the reference-to-video frontier (ac-d76dip).
- Keep fal Seedance 2.5 Flash image-to-video dynamic (the output follows the input image), with the display name "Seedance 2.5 Flash" and the billed unit 1000 tokens at $0.014 in its warning. The fal endpoint now appears beside KIE on the image-to-video frontier board (ac-706s29).
- Price WaveSpeed MAI-Image-2.7-Flash edit at 0.0103 USD per output image plus 0.0026 USD per input image (1-5 inputs). The WaveSpeed endpoint now appears beside fal on the image-editing frontier board (ac-3ql6fp).
- Price WaveSpeed MAI-Image-2.7 text-to-image at $0.07 per 1k image and $0.14 per 2k image. The WaveSpeed endpoint now appears on the text-to-image frontier board (ac-8f0kj2).
- Price WaveSpeed `microsoft/mai-image-2.7/edit` (`POST api.v3.microsoft.maiImage2p7.edit`, slug `mai2p7`, display `"MAI Image 2.7 Edit"`, `source.asOf: "2026-11-25"`) from free quotes (`discount_rate: 100`): `0.035` USD base per output image plus `0.0082` USD per input image (`0.0432`–`0.076` USD for 1–5 inputs, failing closed outside 1–5 inputs), add `ENDPOINT_BILLING` metered `images` row, and map `wavespeed` beside `fal` on the frontier `i2i` #1 `MAI-Image-2.7` row. Verified against a live edit recording (prediction `c11cc97625984a4f90671ee44c0f20d5`) that billed `0.0432` USD (ac-gsctwp).
- Price `@apicity/google` `gemini-omni-1.2-flash` (`MODEL_SLUGS.google` `geminiomni1p2f`, `"Gemini Omni 1.2 Flash"`) and `gemini-omni-1.1-flash-preview` (`geminiomni1p1f`, `"Gemini Omni 1.1 Flash"`) at `$1.50/1M` input tokens (text/image/video/audio), `$9.00/1M` text/reasoning output tokens, and `$12.00/1M` (1.2) / `$17.50/1M` (1.1 preview) video output tokens (`source.asOf: "2026-11-22"`), add `video` modality token support to `TokenPricing.modalityRates` / `CostHints` / `ActualUsage` / `extractActual` (parsing Vertex Interactions API `usage` modality arrays), add `ENDPOINT_BILLING` for `POST`/`GET v1.projects.locations.global.interactions`, and map `google` on the frontier `v2v` (#2, #5), `r2v` (#4), and `t2v` (#7) Gemini Omni Flash rows (ac-phvsmq).
- Price `@apicity/googleflow` `omni-flash-1.2` (`MODEL_SLUGS.googleflow` `geminiomni1p2f`, `MODEL_DISPLAY.googleflow` `"Gemini Omni 1.2 Flash"`, `source.asOf: "2026-11-22"`) at `3` credits/s (`720p`) or `1` credit/s (`360p`) for seconds 1–10 and double past 10 s (`3–15 s`: `9..60` credits at `720p`, `3..20` credits at `360p`) across all four Google AI plan tiers, pricing V2V edits (`referenceVideo_1`) by edited slice length (`endFrameIndex_1` or `costHints.durationSeconds` / `inputDurationSeconds`, fail-closed when unknown), and map `googleflow` on the `Gemini Omni Flash 1.2` frontier `v2v` (#2), `r2v` (#4), and `t2v` (#7) rows (ac-5kldja).
- Price `@apicity/alibaba` `happyhorse-1.0-video-edit` at International rates (`$0.14`/`$0.24` per s for `720P`/`1080P`, defaulting to `1080P`) billing both source and output seconds via `costHints.inputDurationSeconds` (3–15 s; fails closed above 15 s), plus `MODEL_SLUGS.alibaba` / `MODEL_DISPLAY.alibaba` (`hh` / `"HappyHorse Edit"`), and map `alibaba` on the `HappyHorse-1.0` frontier `v2v` row (ac-s5lhzh).
- Price `@apicity/alibaba` `wan3.0-video` (`$0.05`/`$0.10`/`$0.20` per s) and `wan3.0-video-prime` (`$0.068`/`$0.14`/`$0.28` per s) across `480P`/`720P`/`1080P` with `costHints.durationSeconds` (`-1` sentinel) and `costHints.inputDurationSeconds` (`reference_video` billing), plus `MODEL_SLUGS.alibaba` / `MODEL_DISPLAY.alibaba` entries (`wan3p0`, `wan3p0p`).

### Added

- Google `gemini-nano-banana-2.1` (`MODEL_SLUGS.google` `nb21`, `MODEL_DISPLAY.google` `"Nano Banana 2.1"`) prices `$1.50/1M` input tokens (`$0.15/1M` cached input), `$7.50/1M` text/reasoning output tokens, and `$30/1M` image output tokens (`source.asOf: "2026-11-21"`), allows image inputs and `IMAGE` response modality on `gemini-nano-banana-2.1` while keeping text-only models fail-closed, extracts `promptTokensDetails`/`candidatesTokensDetails` image token counts in `extractActual` (pinning the recorded 1K generation at `0.0393615` USD), adds `ENDPOINT_BILLING` for `POST v1.projects.locations.global.publishers.google.models.generateContent`, and maps `google` on the `Nano Banana 2.1` frontier t2i and i2i rows (ac-hvvd6d).

- OpenAI `gpt-image-2.6-sunburst` and `gpt-image-2.6-flare` (slugs `gi2p6sb` and `gi2p6fl`, matching KIE/WaveSpeed/Nunchux) price `$30/1M` image output tokens via OpenAI's documented token calculator formula (the 2.5 patch grid with `4.2` `low` and `3.3` `medium` multipliers rounded to integer tokens), with input-token floor warnings; `auto`, `gif`, and `svg` fail closed (`source.asOf: "2026-11-21"`). Also maps `openai` `v1.images.generations` and `v1.images.edits` on the four `GPT Image 2.6 Sunburst/Flare (max)` frontier t2i/i2i rows (ac-xbnboo).

- KIE `kling-4.0/reference-to-video` and `kling-4.0/keyframe-to-video` price `resolution: "4k"` (99 credits = 0.495 USD/s without video input or on keyframe; 59 credits = 0.295 USD/s with video input) and the `dynamic_range: "hdr"` output-seconds add-on (+8.5 credits = +0.0425 USD/s at `1080p`, +14 credits = +0.07 USD/s at `4k`; input video duration is not charged for HDR, and `"720p"` + `"hdr"` fails closed), from the live KIE price feed, `https://kie.ai/kling-4-0`, and `GET /api/v1/models/{id}/price` read 2026-11-21 (`tests/fixtures/kie-pricing-evidence/kling-4-0-2026-11-21.json`) (ac-91jg63).

- Pay-gate provider grants (`paygate-grant.ts`, excluded from `@apicity/kie` and `@apicity/xai` copies): `mintGrant`, `verifyGrant`, `isGrantProviderName`, `grantFileName`, `grantDirectory`, `GRANT_TOKEN_PREFIX`, `GRANT_DEFAULT_TTL_SECONDS`, `GRANT_MAX_TTL_SECONDS`, `GRANT_CLOCK_SKEW_SECONDS`, plus `apicity-paygate grant mint|list|revoke` subcommands. Grants use the `apicity-grant-v1.` prefix inside the HMAC input so OTPs and grants are never interchangeable, enforce a 1h default / 24h maximum lifetime, cover `gate: "cli"` endpoints (584 rows across 17 providers), and leave the 27 `PAID_ENDPOINTS` (`kie` 21, `xai` 6) OTP-only (ac-upjl0y).

- WaveSpeed GPT Image 2.5 Flare edit (`openai/gpt-image-2.5-flare/edit`)
  bills exactly like the Sunburst edit: the GPT Image 2.5 text-to-image rate
  for the quality and resolution, plus 0.015 USD per input image, plus
  0.015 USD once when a `mask_image` is sent. Free quotes read 2026-11-20
  match the Sunburst edit at every cell (list price; discount_rate 100).
  Display "GPT Image 2.5 Flare Edit", slug `gi2p5fl` (shared with the
  text-to-image key and with KIE). A recorded low 1k edit of one input
  billed 0.025 USD, the quote. It is the WaveSpeed entry beside fal, KIE,
  MachGen and OpenAI on the GPT Image 2.5 Flare (max) image-editing
  frontier row (ac-0dfgz3).

- WaveSpeed GPT Image 2.5 Sunburst edit
  (`openai/gpt-image-2.5-sunburst/edit`) bills the GPT Image 2.5
  text-to-image rate for the quality and resolution (0.01 USD at low 1k to
  1 USD at max 4k; default medium 1k), plus 0.015 USD per input image, plus
  0.015 USD once when a `mask_image` is sent, from free quotes read
  2026-11-20 (list price; discount_rate 100). Aspect ratio and output format
  add nothing. Display "GPT Image 2.5 Sunburst Edit", slug `gi2p5sb`
  (shared with the text-to-image key and with KIE). A recorded low 1k edit
  of one input billed 0.025 USD, the quote. It is the WaveSpeed entry beside
  fal, KIE, MachGen and OpenAI on the GPT Image 2.5 Sunburst (max)
  image-editing frontier row (ac-nhmyvr).

- WaveSpeed Kling Image 4.0 text-to-image
  (`kwaivgi/kling-image-v4.0/text-to-image`) bills 0.063 / 0.094 / 0.157 USD
  per image at 2k / 4k / 8k, from the model page and free quotes read
  2026-11-20 (list price; discount_rate 100). An omitted resolution is 2k
  and an omitted `num_images` is 1. Aspect ratio and output format add
  nothing. Display "Kling Image 4.0", slug `kling4i` (shared with the edit
  key and with KIE). A recorded prompt-only 2k image billed 0.063 USD, the
  quote. It is the WaveSpeed entry beside fal and KIE on the Kling Image
  4.0 text-to-image frontier row (ac-v4amf8).

- WaveSpeed Kling Image 4.0 edit (`kwaivgi/kling-image-v4.0/edit`) bills
  0.063 / 0.094 / 0.157 USD per output image at 2k / 4k / 8k, plus 0.003 USD
  per input image, from free quotes read 2026-11-20 (list price;
  discount_rate 100). An omitted resolution is 2k and an omitted
  `num_images` is 1. Aspect ratio and output format add nothing. Display
  "Kling Image 4.0 Edit", slug `kling4i`. A recorded 2k edit of one image
  billed 0.066 USD, the quote. It is the WaveSpeed entry beside fal and KIE
  on the Kling Image 4.0 image-editing frontier row (ac-bfkzn9).

- fal Seedream 5.5 edit (`bytedance/seedream/v5.5/edit`) is priced from the
  card read 2026-11-20: $0.03 per output at 1K or 1.5K and $0.0405 at 2K,
  plus $0.012 per input image per output (at most 10 inputs). `auto_1K` and
  `auto_1.5K` are the 1K rate; `auto_2K` and an omitted size are the 2K rate.
  Custom dimensions at or under 2,610,000 pixels use the 1K rate. Named
  presets below the published minimum area of 921,600 pixels stay unpriced.
  Display "Seedream 5.5 Edit", slug `sd5p5`. A recorded `auto_1K` edit with
  one input billed 1.4 units at $0.03 (0.042 USD) and returned an 864x1152
  PNG, matching the card. It is the fal entry beside KIE, WaveSpeed, and
  MachGen on the Seedream 5.5 image-editing frontier row (ac-dghypo).

- fal Kling Image 4.0 text-to-image (`kling/v4/text-to-image`) is priced
  dynamically. The pricing API (read 2026-11-20) lists 0.063 USD per unit
  named "units" and does not define the unit. A recorded default 2K image
  billed 1 unit (0.063 USD) and came back 2048x2048; that one resolution does
  not fix a 4K or 8K rate. Display "Kling 4.0 Image". It is the fal entry
  beside KIE on the Kling Image 4.0 text-to-image frontier row (ac-5xayh8).

- fal Kling Image 4.0 image-to-image (`kling/v4/image-to-image`) is priced
  dynamically. The pricing API (read 2026-11-20) lists 0.063 USD per unit
  named "units" and does not define the unit. A recorded default 2K edit
  billed 1.0476 units (0.0659988 USD); the output size follows the input
  image, so no request field fixes the quantity. Display "Kling 4.0 Image".
  It is the fal entry beside KIE on the Kling Image 4.0 image-editing
  frontier row (ac-xjxelx).

- WaveSpeed SkyReels V4 image-to-video
  (`skywork-ai/skyreels-v4/image-to-video`) is priced per second of video by
  mode and resolution from free quotes read 2026-11-20 (list price; the page
  carries no formula): 0.11 / 0.14 / 0.35 USD/s in std mode and 0.08 / 0.11 /
  0.275 USD/s in fast mode at 480p / 720p / 1080p, the same table as the
  text-to-video twin, written out on its own source. Duration defaults to 5 s,
  resolution to 1080p and mode to std; sound, `last_image` and the middle
  `images` add nothing. Slug `skyreelsv4`, display "SkyReels V4". It is the
  WaveSpeed entry for SkyReels V4 on the image-to-video frontier board. A
  recorded 3 s, 480p, fast clip billed 0.24 USD (ac-3kldvi).

- fal MAI-Image-2.7 Flash edit (`microsoft/mai-image-2.7/flash/edit`) is
  priced dynamically from fal's Flash token card (read 2026-11-20): $1.75 per
  1M text input tokens, $2.50 per 1M image input tokens and $10 per 1M image
  output tokens, rounded up to $0.0001. It joins
  `FAL_DYNAMIC_PRICING_ENDPOINTS` and `FAL_DYNAMIC_BILLED_UNITS`, has a
  display-only `MODEL_DISPLAY` name, and is the fal entry for
  MAI-Image-2.7-Flash, which completes the image-editing frontier board
  (10/10). A recorded edit billed 0.0122 USD (ac-c3yi63).

- fal MAI-Image-2.7 text-to-image (`microsoft/mai-image-2.7/text-to-image`) is
  priced dynamically from fal's token card (read 2026-11-20): $5 per 1M text
  input tokens and $34 per 1M image output tokens, rounded up to $0.0001; a
  1024x1024 output uses 1,024 image tokens ($0.034816). It joins
  `FAL_DYNAMIC_PRICING_ENDPOINTS` and `FAL_DYNAMIC_BILLED_UNITS`, has a
  display-only `MODEL_DISPLAY` name, and is the fal entry for MAI-Image-2.7 on
  the text-to-image frontier board. A recorded default-size call billed 0.035
  USD (ac-lcuwhi).

- fal MAI-Image-2.7 edit (`microsoft/mai-image-2.7/edit`) is priced
  dynamically from fal's token card (read 2026-11-20): $5 per 1M text input
  tokens, $8 per 1M image input tokens and $34 per 1M image output tokens,
  rounded up to $0.0001. The output size can be left to the model, so the
  request does not fix the token count. It joins
  `FAL_DYNAMIC_PRICING_ENDPOINTS` and `FAL_DYNAMIC_BILLED_UNITS`, has a
  display-only `MODEL_DISPLAY` name, and is the fal entry for MAI-Image-2.7 on
  the image-editing frontier board. A recorded edit billed 0.0409 USD
  (ac-uco3qf).

- KIE LTX 2.5 Pro image-to-video (`ltx/2-5-pro-image-to-video`) is priced at
  the Pro rates per second of video: 0.072 / 0.102 USD (14.4 / 20.4 credits)
  at 720p / 1080p, from the feed rows and the models API pricingDesc read
  2026-11-20, which agree. The first-frame image adds nothing. Resolution
  defaults to 1080p and duration to 10 s. A recorded 6 s clip at 720p billed
  86.4 credits (ac-kevvtj).

- KIE LTX 2.5 Pro text-to-video (`ltx/2-5-pro-text-to-video`) is priced per
  second of video by resolution: 0.072 / 0.102 USD (14.4 / 20.4 credits) at
  720p / 1080p, from the feed rows and the models API pricingDesc read
  2026-11-20, which agree. Resolution defaults to 1080p and duration to 10 s;
  fps does not change the price. A recorded 6 s clip at 720p billed 86.4
  credits (ac-dwmekr).

- KIE LTX 2.5 Fast audio-to-video (`ltx/2-5-fast-audio-to-video`) is priced
  at the Fast rates, 0.054 / 0.078 / 0.114 USD (10.8 / 15.6 / 22.8 credits)
  per second at 720p / 1080p / 1440p, on the output length, which KIE bills
  to 0.01 s (feed rows and models API pricingDesc read 2026-11-20). The
  length is `duration` when the request sets it. Otherwise it is
  `costHints.durationSeconds`, the audio's length, cut to 20 s (10 s at 1440p
  or at 48 or 50 fps), and the estimate fails closed without it. A recorded
  2 s clip at 720p billed 21.6 credits (ac-ium3f4).

- KIE LTX 2.5 Fast image-to-video (`ltx/2-5-fast-image-to-video`) is priced
  at the Fast rates per second of video: 0.054 / 0.078 / 0.114 USD (10.8 /
  15.6 / 22.8 credits) at 720p / 1080p / 1440p, from the feed rows and the
  models API pricingDesc read 2026-11-20, which agree. The first-frame image
  adds nothing. Resolution defaults to 1080p and duration to 10 s. A recorded
  6 s clip at 720p billed 64.8 credits (ac-ey3b9p).

- KIE LTX 2.5 Fast text-to-video (`ltx/2-5-fast-text-to-video`) is priced per
  second of video by resolution: 0.054 / 0.078 / 0.114 USD (10.8 / 15.6 / 22.8
  credits) at 720p / 1080p / 1440p, from the feed rows and the models API
  pricingDesc read 2026-11-20, which agree. Resolution defaults to 1080p and
  duration to 10 s; fps does not change the price. A recorded 6 s clip at
  720p billed 64.8 credits (ac-ujmlmh).

- MachGen `Seedream-5.5` text-to-image and image-to-image are priced from the docs page, re-read 2026-11-20: 0.008 USD per input image plus 0.020 USD per output through 2,601,123 pixels, or 0.035 USD through 4,624,220. Automatic size, `src_task_ids`, and a size outside that pixel range have no upfront estimate. `image_output.layers.max_images` is the priced output count. The public pricebook the same day lists one flat 0.020 USD per image and no input surcharge. A recorded 1024 edit of one source image billed 0.028 USD (task 0d1e6d3e) (ac-3pjy9k).

- Frontier rows can name an `adapter` and a `note`. Hyperflow H3 and
  Pika H3 Flex are reached through MachGen `MiniMax-H3-Turbo`
  (`hyperflow` and `pika_h3_flex`) at 480p and 768p. The
  MiniMax-H3-Turbo promotion was re-read 2026-11-19 and is unchanged
  at 0.015 USD/s, with and without input video, through
  2027-01-01T07:59Z. A recorded 480p 1 s Hyperflow text-to-video billed
  0.015 USD (ac-deyq9x).

- KIE Grok Imagine Upscale (`grok-imagine/upscale`) is priced per upscale
  from its source-to-target pair: 0.05 USD for 480p to 720p, 0.15 USD for
  480p to 1080p and 0.10 USD for 720p to 1080p (10 / 30 / 20 credits), from
  the feed rows and the models API pricingDesc read 2026-11-19. The target is
  `input.resolution` (720p by default). The source is
  `costHints.inputResolution` (`480p` or `720p`); the estimate fails closed
  without it and on a 720p source at the 720p target, which KIE does not
  price. It used to fail closed on every request (ac-xnzcl4).

- MachGen `Gemini-Omni-1.2-Flash` text-to-video, image-to-video and
  reference-to-video are priced from the public pricebook, re-read
  2026-11-19: 0.023172 / 0.069504 / 0.104256 / 0.208512 USD per second at
  360 / 720 / 1080 / 2160. Those rows have no input-video axis and a
  Generation Credit of 0. A reference video still adds its seconds at
  that rate. Upscale has separate rows and stays unpriced. A 360p 3 s
  text-to-video quotes at 0.069516 USD. The recorded clip billed
  0.073664 USD (ac-ssmj0i).

- KIE `gpt-image-2-6/economy-image-to-image` (slug `gi2p6ec`, display "GPT Image 2.6 Economy Edit") is priced at a flat 5 credits ($0.025) per image, with no charge per input image, from the 1K feed row and the models API pricingDesc read 2026-11-19. The recorded edit billed 5 credits (ac-cqko9r).

- KIE `gpt-image-2-6/economy-text-to-image` (slug `gi2p6ec`, display "GPT Image 2.6 Economy") is priced at a flat 5 credits ($0.025) per png image, the 1K feed row and the models API pricingDesc read 2026-11-19. Two recordings each billed 5 credits. KIE publishes no gif price, so a gif request quotes nothing and warns (ac-cqko9r).

- Nunchux GPT Image 2.6 edits use the same declared-usage rates as
  generations: $5 / $8 / $30 per 1M text-input / image-input /
  image-output tokens. Input images, the mask and the markup count as
  image input. A recorded Flare edit (22 text tokens, 768 image-input
  tokens and 824 image-output tokens) prices at 0.030974 USD, the same
  debit the wallet showed (ac-die87i).

- Nunchux GPT Image 2.6 Sunburst and Flare (`gpt-image-2.6-sunburst`,
  `gpt-image-2.6-flare`, slugs `gi2p6sb` and `gi2p6fl`) are priced from
  declared usage at $5 / $8 / $30 per 1M text-input / image-input /
  image-output tokens, re-read 2026-11-19 from the pricing page and
  `GET https://api.nunchux.com/pricing` (`credit_value_usd` 1). The request
  does not carry the counts, so an estimate without
  `costHints.inputTokens`, `costHints.imageInputTokens` and
  `costHints.imageOutputTokens` fails closed. Nunchux offers no `xhigh` or
  `max` quality, so the frontier (max) rows cannot be reproduced. A
  recorded Flare image (10 text tokens and 824 image-output tokens) prices
  at 0.02477 USD, the same debit the wallet showed (ac-qggnrr).

- The frontier registry lists Google Flow Nano Banana 2.1 for text-to-image and image-to-image, and lists WaveSpeed Gemini Omni Flash 1.2 and MachGen Seedance 2.5 for video editing (ac-757evu).

- KIE Kling 4.0 Long Image (`kling-4-0/long-image`, slug `kling4li`) is priced
  per long image by skill, length and resolution, as the feed rows do (the
  docs' 'resolution only' sentence disagrees): ecommerce Short 0.2125 / 0.255,
  Medium 0.4225 / 0.495, Long 0.705 / 0.775 and webpage 0.495 / 0.5375 USD at
  1k / 2k, plus 0.0025 USD per input image. A recorded ecommerce Short 1k page
  from one image billed 43 credits (ac-zakqnf).

- KIE Gemini Omni Flash 1.2 Extend (`google/gemini-omni-flash-1-2-extend`,
  slug `geminiomni1p2fext`) is priced per added second at the source's
  resolution: 0.02 USD at 360p and 0.045 USD at 720p (4 / 9 credits). The
  request has no resolution, so the estimate reads `costHints.inputResolution`
  (`360p` or `720p`) and fails closed without it. A recorded 3 s extend of a
  360p source billed 12 credits (ac-20k2yx).

- KIE Kling 4.0 Image (`kling-4-0/image`, slug `kling4i`) is priced per
  output image: 0.0565 / 0.085 / 0.1415 USD (11.3 / 17 / 28.3 credits) at
  2k / 4k / 8k, times `count` (default 1; series mode requires it), plus
  0.0025 USD for each reference image or element. A recorded 2k image billed
  11.3 credits (ac-i4vebc).

- KIE Seedance 2.5 (`bytedance/seedance-2-5`) prices its 4K tier: 1.255 USD
  per second without video input and 0.775 USD with it (251 / 155 credits),
  on input + output seconds, from the 2026-11-19 price feed and models API.
  The entry's rates are dated 2026-11-19 (ac-vggwxn).

- KIE Seedance 2.5 Flash (`bytedance/seedance-2-5-flash`, slug `sd2p5flash`)
  is priced per second: 0.0925 / 0.205 USD at 480p / 720p without video
  input, and 0.0575 / 0.1275 USD with it, on input + output seconds (the
  input side from `costHints.inputDurationSeconds`). An omitted or -1
  `duration` needs `costHints.durationSeconds`. A recorded 4 s 480p clip
  billed 74 credits, USD 0.37 (ac-zrziuf).

- Nunchux Wan 3.0 costs $0.05, $0.10 or $0.20 per second at 480P, 720P or 1080P. Reference video seconds count toward the charge.

- Nunchux Wan 2.7 video edit (`wan2.7-videoedit`, slug `wan2p7`) costs $0.10 or $0.15 per second at 720P or 1080P, for the output seconds plus up to 10 seconds of the source clip; the output defaults to the source length. Pass the source length in `costHints.inputDurationSeconds`, or the estimate fails closed. A two-second 720P edit of a 3-second clip lists at $0.40.

- Nunchux HappyHorse 1.0 video edit (`happyhorse-1.0-video-edit`, slug `hh`) costs $0.14 or $0.24 per second at 720P or 1080P (the default), for the output seconds plus up to 15 seconds of the source clip. Pass the source length in `costHints.inputDurationSeconds`, or the estimate fails closed. A three-second 720P edit of a 3-second clip lists at $0.84.

- Nunchux Seedance 2.5 estimates use the output frame count and resolution. A million video tokens list at $10.70, or $6.40 with reference video.

- Nunchux Wan 3.0 reference-to-video prices at the same per-second rates; reference images add nothing. The recorded 480P two-second clip from one reference image costs $0.10.

- Nunchux Seedance 2.5 estimates the recorded 281:374 first-frame output at 480p when callers supply its aspect ratio. The four-second clip lists at $0.426074.

- Nunchux Seedance 2.5 reference images incur the output-token rate of $10.70 per million. Reference videos add input frames and use $6.40 per million, with their combined duration supplied in `costHints.inputDurationSeconds`.

- Nunchux Seedance 2.0 prices a million tokens at $7.00 for 480p and 720p or $7.70 for 1080p. Reference video includes input frames at $4.30 or $4.70 per million, respectively.

- Nunchux Nano Banana 2.1 list estimates are $0.0336 for 1K, $0.0504 for 2K and $0.113 for 4K. Omitting the size bills at 4K.

- Nunchux Nano Banana 2.1 edits price at the same per-image rates as generations; input images add nothing. The recorded 1K edit lists at $0.0336.

- Nunchux MiniMax H3 (`MiniMax-H3`, slug `mmh3`) costs $0.08 or $0.13 per second at 768P or 2K (list; Nunchux quotes it 10% lower). Each reference image beyond the first five adds $0.04, and reference-video seconds bill at the output rate from `costHints.inputDurationSeconds`; reference audio is free. A missing resolution or an unhinted reference video fails closed.

- Nunchux MiniMax H3 image-to-video prices at the same per-second rates; a first-frame image adds nothing. The recorded four-second 768P clip lists at $0.32.

- Nunchux MiniMax H3 reference-to-video prices at the same per-second rates; the first five reference images are included. The recorded four-second 768P clip from one reference image lists at $0.32.

- WaveSpeed Gemini Omni 1.2 Flash reference-to-video
  (`google/gemini-omni-1.2-flash/reference-to-video`) costs the text-to-video
  rates, 0.023, 0.07, 0.105 or 0.21 USD per second at 360p, 720p, 1080p or 4k,
  from free quotes (list price, read 2026-11-18); reference images and videos
  add nothing. The row's `asOf` is 2026-11-18. Slug `geminiomni1p2f`; it is
  the WaveSpeed entry for Gemini Omni Flash 1.2 on the r2v frontier (ac-p3eht2).

- MachGen GPT Image 2.6 Flare (`gi2p6fl`) costs the same as GPT Image 2.6 Sunburst: $0.000021 per output token at the current discount, plus 7,024 tokens per edit source (ac-hgm6m1).

- MachGen GPT Image 2.6 Sunburst costs $0.000021 per output token at the current discount. Each edit source adds 7,024 tokens.

- WaveSpeed HeyGen Video 1.0 image-to-video costs 0.025 USD/s at 480p, 0.045 USD/s at 768p, and 0.12 USD/s at 1080p or 2k.

- WaveSpeed Gemini Omni 1.2 Flash text-to-video costs 0.023, 0.07, 0.105 or 0.21 USD per second at 360p, 720p, 1080p or 4k respectively.

- Nunchux `GET v1.credits` is classified as a free account balance read ($0).

- KIE Video Upscale (`video/upscale`) is priced per second of input video by
  its `resolution` box: 0.0075 USD at 1080P, 0.015 at 2K (the default) and
  0.03 at 4K, on the clip length declared as `costHints.durationSeconds`. A
  recorded 3 s upscale at 1080P billed 4.5 credits, USD 0.0225 (ac-ggy4a4).

- KIE Image Upscale (`kie/image-upscale`) is priced per task by its output
  pixels, the input size times `upscale_factor` squared: 0.0075 USD up to
  4.19 MP (2K), 0.02 up to 16.78 MP (4K) and 0.06 up to 67.11 MP (8K). New
  optional cost hints `inputWidth` and `inputHeight` declare the source
  image's size; without them the estimate quotes the 8K tier as an upper
  bound and warns, and a size KIE rejects fails closed. A recorded 2x upscale
  billed 1.5 credits, USD 0.0075 (ac-s2rue4).

- KIE Kling 4.0 Flash reference-to-video (`kling-4.0/flash-reference-to-video`)
  is priced at 720p: 0.085 USD per output second without video input, and
  0.0565 USD per second on output + max(output, input) seconds with it (the
  input side from `costHints.inputDurationSeconds`). A recorded 3 s clip
  billed 51 credits, USD 0.255 (ac-xfuy6c).

- KIE Kling 4.0 Flash keyframe-to-video (`kling-4.0/flash-keyframe-to-video`)
  is priced per output second at its only resolution, 720p: 0.085 USD (17
  credits), on the wire duration (default 5 s). A recorded 3 s clip billed 51
  credits, USD 0.255 (ac-ye4q12).

- KIE MiniMax H3 Image edit (`minimax-h3/image-edit`) is priced as
  text-to-image (per output image by tier or custom size) plus 0.0025 USD
  for every reference image, the first included. A recorded 1K edit of one
  image billed 2.3 credits, USD 0.0115 (ac-urxhp1).

- KIE MiniMax H3 Image text-to-image (`minimax-h3/text-to-image`) is priced
  per output image by its total pixels: 0.009 USD up to 4.5 MP (the 1K and
  the default 2K tier) and 0.0275 USD up to 20 MP (4K). A custom `width` x
  `height` takes its tier from its pixel count (up to 1.2 MP as 1K, up to
  4.5 MP as 2K, larger as 4K), and a size KIE rejects quotes nothing. A
  recorded 1K generation billed 1.8 credits, USD 0.009 (ac-hqj1h2).

- KIE Seedream 5.5 layer decomposition (`seedream/5-5-layer-decomposition`)
  is priced per returned image by size (0.018 USD at 1K and 1.5K, 0.0315 at
  2K and at the auto default) plus 0.0072 USD for the input image. The count
  comes from `costHints.outputImages`, checked against `max_images`; without
  it the estimate quotes `max_images` as an upper bound with a warning. A
  recorded 1K job that returned two images billed 8.64 credits, USD 0.0432
  (ac-hp1ess).

- KIE Seedream 5.5 text-to-image (`seedream/5-5-text-to-image`) is priced
  per output image by size (0.018 USD at 1K and 1.5K, 0.0315 at the 2K
  default), with no input-image extra. A recorded 1K generation billed 3.6
  credits, USD 0.018 (ac-uaqxxs).

- KIE Seedream 5.5 image-to-image (`seedream/5-5-image-to-image`) is priced
  per output image by size (0.018 USD at 1K and 1.5K, 0.0315 at the 2K
  default) plus 0.0072 USD for every input image, the first included. A
  recorded 1K edit of one image billed 5.04 credits, USD 0.0252 (ac-7z7wn9).

- KIE Gemini Omni Flash 1.2 (`google/gemini-omni-flash-1-2`) is priced per
  output second by resolution from the feed: 0.02, 0.045, 0.05 and 0.11 USD at
  360p, 720p, 1080p and 4k, with 720p as the documented default. A video edit
  bills the input video's length, declared as `costHints.durationSeconds`. A
  recorded 3 s 360p text-to-video billed 12 credits, USD 0.06 (ac-mnn08e).

- KIE GPT Image 2.6 Flare (`gpt-image-2-6/flare-text-to-image`) is priced
  from Flare's own feed rows, which carry Sunburst's five token rates, from
  declared usage. A recorded 1K low-quality square jpeg billed 4.46 credits,
  USD 0.0223 (ac-o746yh).

- KIE GPT Image 2.6 Flare image-to-image
  (`gpt-image-2-6/flare-image-to-image`) is priced from Flare's own feed rows,
  which carry Sunburst's five token rates, from declared usage; the reference
  images bill as image input. A recorded 1K low-quality edit billed 5.58
  credits, USD 0.0279 (ac-k5awqh).

- KIE GPT Image 2.6 Sunburst image-to-image
  (`gpt-image-2-6/sunburst-image-to-image`) is priced at the text-to-image
  model's five token rates from declared usage; the reference images bill as
  image input (7.20 USD per 1M tokens). A recorded 1K low-quality edit
  billed 5.58 credits, USD 0.0279 (ac-fahshl).

- KIE GPT Image 2.6 Sunburst (`gpt-image-2-6/sunburst-text-to-image`) is
  priced from kie's token rates: text input 4.50, cached text input 1.125,
  image input 7.20, cached image input 1.80 and image output 27.00 USD per
  1M tokens. No request shows the generated image's tokens, so, like
  OpenAI's per-modality image rows, it is priced only from declared usage;
  a KIE token row with `modalityRates` now goes through
  `evaluateDeclaredUsage`, and SVG output warns that the author model's
  tokens bill on top. A recorded 1K low-quality jpeg billed 4.46 credits,
  USD 0.0223 (ac-ag1t5r).

- fal Gemini Omni Flash 1.2 upscale (`google/gemini-omni-flash/v1.2/upscale`)
  is priced dynamically, like fal's other video upscalers: the card bills
  each second of upscaled output at a rate set by the source and target
  resolutions, and the request carries the source only as a URL. A recorded
  360p-to-720p upscale of an owned 3 s clip billed 4.543215 units at 0.0273,
  USD 0.12403, about 1.5 units per output second. It joins
  `FAL_DYNAMIC_PRICING_ENDPOINTS` and `FAL_DYNAMIC_BILLED_UNITS` and has a
  display-only `MODEL_DISPLAY` name, "Gemini Omni 1.2 Flash Upscale"
  (ac-rmm7j3).

- fal Gemini Omni Flash 1.2 extend (`google/gemini-omni-flash/v1.2/extend`)
  is priced dynamically, like the other 1.2 endpoints: a recorded 3 s, 360p
  extension of fal's 5 s example clip billed 4.956952 seconds, USD 0.135325,
  about 3 for the new footage and the rest for input tokens, mostly the
  source video that the request carries only as a URL. It joins
  `FAL_DYNAMIC_PRICING_ENDPOINTS` and `FAL_DYNAMIC_BILLED_UNITS` and has a
  display-only `MODEL_DISPLAY` name, "Gemini Omni 1.2 Flash Extend"
  (ac-bxz9xk).

- fal Gemini Omni Flash 1.2 image-to-video
  (`google/gemini-omni-flash/v1.2/image-to-video`) is priced dynamically,
  like the other 1.2 endpoints: a recorded 3 s, 360p call from the owned cat
  photo billed 3.277456 seconds, USD 0.089475, about 3.03 for the output
  file and the rest for input tokens that no request field measures. It
  joins `FAL_DYNAMIC_PRICING_ENDPOINTS` and `FAL_DYNAMIC_BILLED_UNITS` and has
  a display-only `MODEL_DISPLAY` name (ac-4xoxb6).

- fal Seedance 2.0 Mini text-to-video
  (`bytedance/seedance-2.0/mini/text-to-video`) is priced statically by output
  tokens, like Mini image-to-video: 0.007 USD per 1000 tokens at 480p and
  720p, with the `sd2m` slug and "Seedance 2 Mini" name. A recorded 4 s,
  480p, square call billed 38.8 thousand tokens, 0.2716 USD, exactly the
  estimate (ac-e1ujc0).

- fal Seedance 2.0 Mini reference-to-video
  (`bytedance/seedance-2.0/mini/reference-to-video`) is priced statically for
  image references alone: 0.007 USD per 1000 output tokens at 480p and 720p,
  as Mini image-to-video. A recorded call with one reference image billed 38.8
  thousand tokens, 0.2716 USD, exactly the estimate. The card bills video
  references at 0.0042 per 1000 on input plus output tokens, which no call
  has recorded, so a request with video or audio references fails closed
  through a new `imageOnly` option on the Seedance helper (ac-5qsajb).

- fal Gemini Omni Flash 1.2 text-to-video
  (`google/gemini-omni-flash/v1.2/text-to-video`) is priced dynamically, like
  the other 1.2 endpoints: a recorded 3 s, 360p call billed 3.252469 seconds,
  USD 0.088792, about 3.03 for the output file and the rest for input tokens
  that far exceed the prompt's own words. It joins
  `FAL_DYNAMIC_PRICING_ENDPOINTS` and `FAL_DYNAMIC_BILLED_UNITS`, has a
  display-only `MODEL_DISPLAY` name, and is the fal entry for Gemini Omni
  Flash 1.2 on the text-to-video frontier board (ac-c9b83v).

- fal Gemini Omni Flash 1.2 reference-to-video
  (`google/gemini-omni-flash/v1.2/reference-to-video`) is priced dynamically,
  like the 1.2 edit: a recorded 3 s, 360p call billed 3.401161 seconds, USD
  0.092852, about 3.03 for the output file (its generated audio runs past
  3 s) and the rest for the input tokens of the reference image and prompt.
  It joins `FAL_DYNAMIC_PRICING_ENDPOINTS` and `FAL_DYNAMIC_BILLED_UNITS`, has
  a display-only `MODEL_DISPLAY` name, and enters the derived
  reference-to-video frontier board at #4 (ac-7tfowj).

- fal Seedance 2.0 Mini image-to-video
  (`bytedance/seedance-2.0/mini/image-to-video`) is priced statically by
  output tokens, like 2.0 Fast: 0.007 USD per 1000 tokens at 480p and 720p
  (card read 2026-11-11), with the `sd2m` slug and "Seedance 2 Mini" name that
  KIE and MachGen use for the model. A recorded 4 s, 480p, square call billed
  38.8 thousand tokens, 0.2716 USD, exactly the estimate (ac-1b5mco).

- fal Gemini Omni Flash 1.2 edit (`google/gemini-omni-flash/v1.2/edit`) is
  priced dynamically, as the v1.1 endpoints are. Its card bills output seconds
  by resolution (0.0273 to 0.2457 USD) plus input tokens at 1.50 USD per 1M,
  and the request carries neither the source's length nor its tokens: a
  recorded 360p edit of a 5 s clip billed 7.137917 seconds, USD 0.194865,
  about 5.03 for the output file and the rest for input tokens. It joins
  `FAL_DYNAMIC_PRICING_ENDPOINTS` and `FAL_DYNAMIC_BILLED_UNITS`, has a
  display-only `MODEL_DISPLAY` name, and is the fal entry for Gemini Omni
  Flash 1.2 on the video-editing frontier board (ac-0k5eqv).

- fal GPT Image 2.6 Flare text-to-image
  (`openai/gpt-image-2.6/flare/text-to-image`) is priced dynamically from fal's
  token card, like its Sunburst twin. It joins `FAL_DYNAMIC_PRICING_ENDPOINTS`
  and `FAL_DYNAMIC_BILLED_UNITS`, has a display-only `MODEL_DISPLAY` name, and
  is the fal entry for GPT Image 2.6 Flare (max) on the text-to-image frontier
  board. A recorded low-quality, low-effort square JPEG billed 0.0217 USD
  (ac-na2744).

- fal GPT Image 2.6 Flare edit (`openai/gpt-image-2.6/flare/edit`) is priced
  dynamically from fal's token card, like the Sunburst edit. It joins
  `FAL_DYNAMIC_PRICING_ENDPOINTS` and `FAL_DYNAMIC_BILLED_UNITS`, has a
  display-only `MODEL_DISPLAY` name, and is the fal entry for GPT Image 2.6
  Flare (max) on the image-editing frontier board. A recorded low-quality,
  low-effort edit billed 0.0232 USD (ac-0fkzgx).

- fal GPT Image 2.6 Sunburst edit (`openai/gpt-image-2.6/sunburst/edit`) is
  priced dynamically from fal's token card, like its text-to-image sibling. It
  joins `FAL_DYNAMIC_PRICING_ENDPOINTS` and `FAL_DYNAMIC_BILLED_UNITS`, has a
  display-only `MODEL_DISPLAY` name, and is the fal entry for GPT Image 2.6
  Sunburst (max) on the image-editing frontier board. A recorded low-quality,
  low-effort edit billed 0.0232 USD (ac-qd2l6z).

- fal GPT Image 2.6 Sunburst text-to-image
  (`openai/gpt-image-2.6/sunburst/text-to-image`) is priced dynamically, like
  2.5. The card bills tokens, with the same rates as 2.5 (read 2026-11-11), so
  the endpoint joins `FAL_DYNAMIC_PRICING_ENDPOINTS` and
  `FAL_DYNAMIC_BILLED_UNITS`. It has a display-only `MODEL_DISPLAY` name and no
  slug or `PRICING` row, and it is the fal entry for GPT Image 2.6 Sunburst
  (max) in the frontier registry. A recorded low-quality, low-effort square JPEG
  billed 0.0217 USD (ac-pns6xz).

- WaveSpeed P-Video-2-Pro image-to-video (`pruna-ai/p-video-2-pro/image-to-video`)
  bills per second by mode and resolution: 0.02 and 0.035 USD/s at 480p and
  768p in `speed` mode, 0.04 and 0.075 in `quality` mode, and 0.01 and 0.025 in
  `cost` mode, from free quotes (list price, read 2026-11-18; the model page
  publishes no formula). The last frame, prompt expansion and seed add nothing.
  Slug `pvideo2p`, display "P-Video-2-Pro"; it is the i2v frontier entry for
  P-Video-2-Pro (ac-cdx7ad).

- WaveSpeed Seedream 5.5 edit (`bytedance/seedream-v5.5/edit`) bills 0.02 USD
  at 1k and 1.5k (1k by default) or 0.035 USD at 2k, plus 0.008 USD per input
  image, from free quotes (list price, read 2026-11-16). An estimate without an
  `images` list fails closed. `MODEL_SLUGS.wavespeed` shares the family slug
  `sd5p5` (ac-5ttwpq).

- WaveSpeed Grok Imagine Image 2.0 text-to-image
  (`x-ai/grok-imagine-image-v2.0/text-to-image`) bills one image per request at
  0.04, 0.06, 0.06 and 0.08 USD for low 1k, low 2k, medium 1k and medium 2k (the
  default), from free quotes (list price, read 2026-11-16).
  `MODEL_SLUGS.wavespeed` shares xAI's slug `grokimgi2p0` (ac-tkei3h).

- WaveSpeed GPT Image 2 text-to-image (`openai/gpt-image-2/text-to-image`)
  bills one image per request by quality and resolution, from 0.01 USD (low,
  1k) to 0.72 USD (high, 4k) and 0.06 USD at the medium 1k default, from free
  quotes (list price, read 2026-11-16). `MODEL_SLUGS.wavespeed` shares the
  family slug `gi2` (ac-w6g9vb).

- WaveSpeed SkyReels V4 text-to-video (`skywork-ai/skyreels-v4/text-to-video`)
  bills per second by mode and resolution: 0.11, 0.14 and 0.35 USD/s at 480p,
  720p and 1080p in `std` mode, and 0.08, 0.11 and 0.275 USD/s in `fast` mode,
  from free quotes (list price, read 2026-11-18; the model page publishes no
  formula). Sound and aspect ratio add nothing. Slug `skyreelsv4`, display
  "SkyReels V4"; it is the t2v frontier entry for SkyReels V4 (ac-9poz7k).

- WaveSpeed GPT Image 2.5 Flare text-to-image
  (`openai/gpt-image-2.5-flare/text-to-image`) bills one image per request at
  the Sunburst rates, 0.01 USD (low, 1k) to 1 USD (max, 4k), from free quotes
  (list price, read 2026-11-16). `MODEL_SLUGS.wavespeed` shares the family slug
  `gi2p5fl` (ac-cg5q9o).
- WaveSpeed GPT Image 2.5 Sunburst text-to-image
  (`openai/gpt-image-2.5-sunburst/text-to-image`) bills one image per request by
  quality and resolution, from 0.01 USD (low, 1k) to 1 USD (max, 4k) and
  0.024 USD at the medium 1k default. The model page gives no formula, so the
  rates are free quotes (list price, read 2026-11-16). `MODEL_SLUGS.wavespeed`
  shares the family slug `gi2p5sb` (ac-3zf6m7).
- WaveSpeed Nano Banana 2.1 edit (`google/nano-banana-2.1/edit`) bills the
  text-to-image rate for the resolution and searches, plus 0.002 USD per input
  image, from free quotes (list price, read 2026-11-16). An estimate without an
  `images` list fails closed. `MODEL_SLUGS.wavespeed` shares the family slug
  `nb21` (ac-huxf0i).
- WaveSpeed Nano Banana 2.1 text-to-image
  (`google/nano-banana-2.1/text-to-image`) bills one image per request at 0.04,
  0.06 and 0.135 USD for 1k, 2k and 4k (1k by default), plus 0.014 USD for each
  enabled search, from free quotes (list price, read 2026-11-16).
  `MODEL_SLUGS.wavespeed` shares the family slug `nb21` (ac-huxf0i).
- WaveSpeed GPT Image 2.6 Flare edit (`openai/gpt-image-2.6-flare/edit`) bills
  at the Sunburst edit rates: the text-to-image rate for the quality and
  resolution, plus 0.015 USD per input image, plus 0.015 USD once for a mask or
  markup image, from free quotes (list price, read 2026-11-16).
  `MODEL_SLUGS.wavespeed` shares the family slug `gi2p6fl` (ac-y3hr3z).
- WaveSpeed GPT Image 2.6 Flare text-to-image
  (`openai/gpt-image-2.6-flare/text-to-image`) bills one image per request at
  the Sunburst rates, 0.03 USD (low, 1k) to 0.85 USD (max, 4k), svg +0.02 USD,
  from free quotes (list price, read 2026-11-16). `MODEL_SLUGS.wavespeed`
  shares the family slug `gi2p6fl` (ac-y3hr3z).
- WaveSpeed GPT Image 2.6 Sunburst edit (`openai/gpt-image-2.6-sunburst/edit`)
  bills the text-to-image rate for the quality and resolution, plus 0.015 USD
  per input image, plus 0.015 USD once for a mask or markup image, from free
  quotes (list price, read 2026-11-16). An estimate without an `images` list
  fails closed. `MODEL_SLUGS.wavespeed` shares the family slug `gi2p6sb`
  (ac-798tx1).
- WaveSpeed GPT Image 2.6 Sunburst text-to-image
  (`openai/gpt-image-2.6-sunburst/text-to-image`) bills one image per request by
  quality and resolution, from 0.03 USD (low, 1k) to 0.85 USD (max, 4k) and
  0.05 USD at the medium 1k default; svg adds 0.02 USD. The model page gives no
  formula, so the rates are free quotes (list price, read 2026-11-16).
  `MODEL_SLUGS.wavespeed` shares the family slug `gi2p6sb` (ac-2eh7af).
- WaveSpeed Happy Horse 1.1 reference-to-video
  (`alibaba/happyhorse-1.1/reference-to-video`) bills the output's seconds (5 by
  default) at 0.07, 0.14 and 0.18 USD/s for 480p, 720p and 1080p (720p by
  default), from the formula on the model page (list price, read 2026-11-02 and
  2026-11-06). Reference images add nothing. A recorded 3 s 480p render billed
  0.21 USD. `MODEL_SLUGS.wavespeed` shares the family slug `hh11` (ac-98rlld).
- WaveSpeed Kling o3 Pro video edit (`kwaivgi/kling-video-o3-pro/video-edit`)
  bills only the source clip's seconds, rounded up, at least 3 and at most 15,
  at 0.168 USD/s, from the formula on the model page (list price, read 2026-11-02
  and 2026-11-06). Sound, reference images and elements add nothing. The source's
  length comes from `costHints.inputDurationSeconds`; without it the estimate
  fails closed with a warning naming the hint. A recorded edit of a 3 s clip
  billed 0.504 USD. `MODEL_SLUGS.wavespeed` shares the family slug `klingo3`,
  display "Kling o3 Pro Edit" (ac-124he8).
- WaveSpeed Grok Imagine Video 1.5 reference-to-video
  (`x-ai/grok-imagine-video-v1.5/reference-to-video`) bills the seconds (6 by
  default, at most 15) at 0.08 and 0.14 USD/s for 480p and 720p (720p by
  default), plus 0.01 USD per reference image, at least one, from the formula on
  the model page (list price, read 2026-11-02 and 2026-11-06). A recorded 1 s
  480p render billed 0.09 USD. `MODEL_SLUGS.wavespeed` shares the family slug
  `grokimgv1p5` (ac-7885m6).
- WaveSpeed Runway Aleph 2 video edit (`runwayml/aleph-2`) bills only the source
  clip's seconds, rounded up, at least 2 and at most 30, at 0.37 USD/s, from the
  formula on the model page (list price, read 2026-11-02 and 2026-11-06).
  Keyframes add nothing. The source's length comes from
  `costHints.inputDurationSeconds`; without it the estimate fails closed with a
  warning naming the hint. A recorded edit of a 3 s clip billed 1.11 USD. Slug
  `aleph2`, display "Runway Aleph 2" (ac-jogzs9).
- WaveSpeed Gemini Omni 1.1 Flash reference-to-video
  (`google/gemini-omni-1.1-flash/reference-to-video`) bills the output's seconds
  (8 by default) at 0.03, 0.10, 0.15 and 0.30 USD/s for 360p, 720p, 1080p and 4k
  (720p by default), from the formula on the model page (list price, read
  2026-11-02 and 2026-11-06). Reference images and videos add nothing, so it
  needs no hint. A recorded 3 s 360p render billed 0.09 USD.
  `MODEL_SLUGS.wavespeed` shares the family slug `geminiomni1p1f` (ac-rt31ij).
- WaveSpeed Wan 2.7 video edit (`alibaba/wan-2.7/video-edit`) bills the output
  alone, at 0.20 and 0.30 USD/s for 720p and 1080p (720p by default), from the
  formula on the model page (list price, read 2026-11-02 and 2026-11-06). A set
  `duration` bills 2 to 10 s and needs no hint. With `duration` 0 or omitted the
  output follows the source's seconds, rounded up, 2 to 10; the source's length
  comes from `costHints.inputDurationSeconds`, and without it the estimate fails
  closed with a warning naming the hint. Reference images add nothing. A
  recorded 2 s 720p edit billed 0.40 USD. `MODEL_SLUGS.wavespeed` uses the family
  slug `wan2p7`, display "Wan 2.7 Edit" (ac-szxfdn).
- WaveSpeed Seedance 2 reference-to-video
  (`bytedance/seedance-2.0/reference-to-video`) bills exactly as its
  text-to-video sibling, from the same formula on the model page (list price,
  read 2026-11-02 and 2026-11-06): 0.12, 0.24, 0.60 and 1.20 USD/s at 480p,
  720p, 1080p and 4k, or, with reference videos, 0.075, 0.15, 0.375 and 0.75
  USD/s for the output plus their length. Reference images and audio add
  nothing. Reference videos without `costHints.inputDurationSeconds` fail closed
  with a warning naming the hint. A recorded 4 s 480p render billed 0.432 USD
  against the 0.48 list under a 90% promotion. `MODEL_SLUGS.wavespeed` shares
  the family slug `sd2` (ac-hgtlgj).
- WaveSpeed Seedance 2 video edit (`bytedance/seedance-2.0/video-edit`) bills
  the source clip's seconds (read between 2 and 15, rounded up) plus the
  output's, which follow the source (at least 4) unless `duration` is set, at
  0.075, 0.15, 0.375 and 0.75 USD/s for 480p, 720p, 1080p and 4k (720p by
  default), from the formula on the model page (list price, read 2026-11-02 and
  2026-11-06). Reference images and audio add nothing. The source's length
  comes from `costHints.inputDurationSeconds`; without it the estimate fails
  closed with a warning naming the hint. A recorded 4 s 480p edit of a 3 s clip
  billed 0.4725 USD against the 0.525 list under a 90% promotion.
  `MODEL_SLUGS.wavespeed` shares the family slug `sd2`, display
  "Seedance 2 Edit" (ac-batizj).
- WaveSpeed Happy Horse 1.0 video edit (`alibaba/happyhorse-1.0/video-edit`)
  bills only the source clip's seconds, rounded up, at least 3 and at most 60,
  at 0.28 and 0.48 USD/s for 720p and 1080p (720p by default), from the formula
  on the model page (list price, read 2026-11-02 and 2026-11-06). Reference
  images add nothing. The source's length comes from
  `costHints.inputDurationSeconds`; without it the estimate fails closed with a
  warning naming the hint. A recorded 720p edit of a 3 s clip billed 0.84 USD.
  `MODEL_SLUGS.wavespeed` uses the family slug `hh`, display
  "Happy Horse Edit" (ac-zm0fih).
- WaveSpeed Seedance 2.5 reference-to-video
  (`bytedance/seedance-2.5/reference-to-video`) bills exactly as its
  text-to-video sibling, from the same formula on the model page (list price,
  read 2026-11-02): 0.18, 0.36, 0.90 and 1.80 USD/s at 480p, 720p, 1080p and
  4k, or, with reference videos, 0.11, 0.22, 0.55 and 1.10 USD/s for the
  output plus their length. Reference images and audio add nothing. Reference
  videos without `costHints.inputDurationSeconds` fail closed with a warning
  naming the hint. A recorded 4 s 480p render billed 0.648 USD against the
  0.72 list under a 90% promotion. `MODEL_SLUGS.wavespeed` shares the family
  slug `sd2p5` (ac-ubt29p).
- WaveSpeed's open-weights MiniMax H3 video edit
  (`wavespeed-ai/minimax-h3/video-edit`) bills the source clip's seconds
  (rounded up, at most 15) plus the output's, which follow the source (at
  least 3 s) unless `duration` is set (at most 15), at 0.05, 0.075, 0.10 and
  0.20 USD/s for 480p, 540p, 768p and 1080p (768p by default), plus 0.02 USD
  per reference image or audio clip, from the formula on the model page
  (list price, read 2026-11-02). The source's length comes from
  `costHints.inputDurationSeconds`; without it the estimate fails closed with
  a warning naming the hint. A recorded 3 s 480p edit of a 3 s clip billed
  0.15 USD against the 0.30 list under a 50% promotion.
  `MODEL_SLUGS.wavespeed` shares the family slug `mmh3`, display
  "MiniMax H3 Edit" (ac-yn8cbg).
- WaveSpeed MiniMax H3 reference-to-video (`minimax/h3/reference-to-video`)
  bills the output's seconds (5 by default, at most 15) plus the reference
  videos' total length, clamped to 2-15 s and rounded up, at 0.10 and
  0.14 USD/s for 768p and 2k (768p by default), plus 0.05 USD for each
  reference image past the fifth, from the formula on the model page (list
  price, read 2026-11-02). The videos' length comes from
  `costHints.inputDurationSeconds`; without it, a request with reference
  videos fails closed with a warning naming the hint. A recorded 4 s 768p
  render with one reference image billed 0.40 USD. `MODEL_SLUGS.wavespeed`
  shares the family slug `mmh3` (ac-ifjwtg).
- WaveSpeed Gemini Omni 1.1 Flash video edit
  (`google/gemini-omni-1.1-flash/video-edit`) bills 0.02 USD/s to read the
  source, rounded up and capped at 10 s, plus the output, as long as the
  source and at least 3 s, at 0.04, 0.12, 0.18 and 0.36 USD/s for 360p, 720p,
  1080p and 4k (720p by default), from the formula on the model page (list
  price, read 2026-11-02). The source's length comes from
  `costHints.inputDurationSeconds`; without it the estimate fails closed with
  a warning naming the hint. A recorded 360p edit of a 3 s clip billed
  0.18 USD. `MODEL_SLUGS.wavespeed` shares the family slug `geminiomni1p1f`,
  display "Gemini Omni 1.1 Flash Edit" (ac-51eoy3).
- WaveSpeed HeyGen Video reference-to-video
  (`heygen/video-1.0/reference-to-video`) bills the output's seconds (5 by
  default) plus the reference videos' full length, up to 600 s in all, at
  0.085, 0.12 and 0.22 USD/s for 480p, 768p and 1080p or 2k (768p by
  default), plus 0.05 USD for each reference image past the second, from the
  formula on the model page (list price, read 2026-11-02). The videos' length
  comes from `costHints.inputDurationSeconds`; without it, a request with
  reference videos fails closed with a warning naming the hint. A recorded
  5 s 480p render with one reference image billed 0.425 USD.
  `MODEL_SLUGS.wavespeed` shares the family slug `heygenvideo` (ac-5rikyh).
- WaveSpeed Seedance 2.5 video edit (`bytedance/seedance-2.5/video-edit`) bills
  the source clip's seconds twice, for the source and an equal-length output,
  at 0.11, 0.22, 0.55 and 1.10 USD/s for 480p, 720p, 1080p and 4k (720p by
  default), from the formula on the model page (list price, read
  2026-11-02). The source's length, padded to 4 s, trimmed to 30 s and rounded
  up, comes from `costHints.inputDurationSeconds`; without it the estimate
  fails closed with a warning naming the hint. A recorded 480p edit of a 3 s
  clip billed 0.792 USD against the 0.88 list under a 90% promotion.
  `MODEL_SLUGS.wavespeed` shares the family slug `sd2p5`, display
  "Seedance 2.5 Edit" (ac-r7jkle).
- WaveSpeed Wan 3.0 reference-to-video (`alibaba/wan-3.0/reference-to-video`)
  bills the output at 0.05, 0.10 and 0.20 USD/s for 480p, 720p and 1080p
  (720p and 5 s by default, at most 30 s), plus the reference videos' total
  length, clamped to 1-15 s and rounded up, from the formula on the model page
  (list price, read 2026-11-02); reference images and audio add nothing. The
  videos' length comes from `costHints.inputDurationSeconds`; without it, a
  request with reference videos fails closed with a warning naming the hint.
  A recorded 2 s 480p render billed 0.095 USD against the 0.10 list under a
  95% promotion. `MODEL_SLUGS.wavespeed` shares the family slug `wan3p0`
  (ac-b7gw8b).
- WaveSpeed Wan 3.0 video edit (`alibaba/wan-3.0/video-edit`) bills the input
  clip's seconds plus the output's at 0.05, 0.10 and 0.20 USD/s for 480p, 720p
  and 1080p, from the formula on the model page (list price, read
  2026-11-02). The input's length, clamped to 1-15 s and rounded up, comes
  from `costHints.inputDurationSeconds`; the output defaults to that length
  (at least 2 s, at most 15). Without the hint the estimate fails closed with
  a warning naming it. A recorded 2 s 480p edit of a 3 s clip billed 0.25 USD.
  `MODEL_SLUGS.wavespeed` uses the slug `wan3p0`, display "Wan 3.0 Edit"
  (ac-qvgsyd).
- WaveSpeed HappyHorse 1.1 image-to-video (`alibaba/happyhorse-1.1/image-to-video`)
  bills 0.07, 0.14 and 0.18 USD/s at 480p, 720p and 1080p (720p and 5 s by
  default), from the formula on the model page (list price, read 2026-11-02).
  A recorded 3 s 480p render billed 0.21 USD. `MODEL_SLUGS.wavespeed` uses
  fal's family slug `hh11` (ac-h7lqna).
- WaveSpeed Grok Imagine Video 1.5 image-to-video
  (`x-ai/grok-imagine-video-v1.5/image-to-video`) bills 0.08, 0.14 and
  0.25 USD/s at 480p, 720p and 1080p (720p and 6 s by default), the duration
  capped at 15 s, plus 0.01 USD for the input image, from the formula on the
  model page (list price, read 2026-11-02). A recorded 1 s 480p render billed
  0.09 USD. `MODEL_SLUGS.wavespeed` shares the slug `grokimgv1p5` (ac-rttjg9).
- WaveSpeed FLUX 3 image-to-video (`black-forest-labs/flux-3/image-to-video`)
  bills as its text-to-video sibling: 0.17 USD/s at 720p and 0.29 USD/s at
  1080p (720p and 5 s by default), the duration rounded up and capped at
  20 s; the input image adds nothing (list price, read 2026-11-02). A recorded
  5 s 720p render billed 0.85 USD. `MODEL_SLUGS.wavespeed` shares the family
  slug `flux3` (ac-8x2ghe).
- WaveSpeed Seedance 2.0 image-to-video (`bytedance/seedance-2.0/image-to-video`)
  bills 0.12, 0.24, 0.60 and 1.20 USD/s at 480p, 720p, 1080p and 4k (720p
  and 5 s by default), from the formula on the model page (list price, read
  2026-11-02). A recorded 4 s 480p render billed 0.432 USD against the
  0.48 list under a 90% promotion. `MODEL_SLUGS.wavespeed` shares the family
  slug `sd2` (ac-7t3w7s).
- WaveSpeed Wan 3.0 image-to-video (`alibaba/wan-3.0/image-to-video`) bills as
  its text-to-video sibling: 0.05, 0.10 and 0.20 USD/s at 480p, 720p and
  1080p (720p and 5 s by default), the duration rounded up into 2-30 s; the
  input image adds nothing (list price, read 2026-11-02). A recorded 2 s 480p
  render billed 0.095 USD against the 0.10 list under a 95% promotion.
  `MODEL_SLUGS.wavespeed` shares the family slug `wan3p0` (ac-up83qi).
- WaveSpeed Gemini Omni 1.1 Flash image-to-video
  (`google/gemini-omni-1.1-flash/image-to-video`) bills as its text-to-video
  sibling: 0.03, 0.10, 0.15 and 0.30 USD/s at 360p, 720p, 1080p and 4k (720p
  and 8 s by default); the input image adds nothing (list price, read
  2026-11-02). A recorded 3 s 360p render billed 0.09 USD.
  `MODEL_SLUGS.wavespeed` shares the family slug `geminiomni1p1f` (ac-11jkwt).
- WaveSpeed Seedance 2.5 image-to-video (`bytedance/seedance-2.5/image-to-video`)
  bills 0.18, 0.36, 0.90 and 1.80 USD/s at 480p, 720p, 1080p and 4k (720p
  and 5 s by default), from the formula on the model page (list price, read
  2026-11-02). A recorded 4 s 480p render billed 0.648 USD against the
  0.72 list under a 90% promotion. `MODEL_SLUGS.wavespeed` shares the family
  slug `sd2p5` (ac-4ku5th).
- WaveSpeed MiniMax H3 image-to-video (`minimax/h3/image-to-video`) bills as
  its text-to-video sibling: 0.10 USD/s at 768p and 0.14 USD/s at 2k (768p
  and 5 s by default), the duration capped at 15 s; the input image adds
  nothing (list price, read 2026-11-02). A recorded 4 s 768p render billed
  0.40 USD. `MODEL_SLUGS.wavespeed` shares the family slug `mmh3` (ac-l31zdp).
- WaveSpeed Gemini Omni 1.1 Flash text-to-video
  (`google/gemini-omni-1.1-flash/text-to-video`) bills 0.03, 0.10, 0.15 and
  0.30 USD/s at 360p, 720p, 1080p and 4k (720p and 8 s by default), from the
  formula on the model page (list price, read 2026-11-02). A recorded 3 s
  360p render billed 0.09 USD. `MODEL_SLUGS.wavespeed` shares the family slug
  `geminiomni1p1f` (ac-hvra26).
- WaveSpeed Seedance 2.0 text-to-video (`bytedance/seedance-2.0/text-to-video`)
  bills 0.12, 0.24, 0.60 and 1.20 USD/s at 480p, 720p, 1080p and 4k (720p
  and 5 s by default), from the formula on the model page (list price, read
  2026-11-02). With `reference_videos` it bills 0.075, 0.15, 0.375 and
  0.75 USD/s over the output plus the references' length, capped at 15 s and
  read from `costHints.inputDurationSeconds`; without it the estimate fails
  closed, as Seedance 2.5's does. A recorded 4 s 480p render billed
  0.432 USD against the 0.48 list under a 90% promotion.
  `MODEL_SLUGS.wavespeed` shares the family slug `sd2` (ac-okm0to).
- WaveSpeed FLUX 3 text-to-video (`black-forest-labs/flux-3/text-to-video`)
  bills 0.17 USD/s at 720p and 0.29 USD/s at 1080p (720p and 5 s by default),
  the duration rounded up and capped at 20 s, from the formula on the model
  page (list price, read 2026-11-02). A recorded 5 s 720p render billed
  0.85 USD. `MODEL_SLUGS.wavespeed` shares the family slug `flux3`
  (ac-9wenpk).
- WaveSpeed Seedance 2.5 text-to-video (`bytedance/seedance-2.5/text-to-video`)
  bills 0.18, 0.36, 0.90 and 1.80 USD/s at 480p, 720p, 1080p and 4k (720p
  and 5 s by default), from the formula on the model page (list price, read
  2026-11-02). With `reference_videos` the rate is 0.11, 0.22, 0.55 and
  1.10 USD/s over the output seconds plus the references' length, which comes
  from `costHints.inputDurationSeconds`; without it the estimate fails closed
  with a warning. A recorded 4 s 480p render billed 0.648 USD against the
  0.72 list under a 90% promotion. `MODEL_SLUGS.wavespeed` shares the family
  slug `sd2p5` (ac-75ufw1).
- WaveSpeed MiniMax H3 text-to-video (`minimax/h3/text-to-video`) bills
  0.10 USD/s at 768p and 0.14 USD/s at 2k (768p and 5 s by default), the
  duration capped at 15 s, from the formula on the model page (list price,
  read 2026-11-02). A recorded 4 s 768p render billed 0.40 USD.
  `MODEL_SLUGS.wavespeed` shares the family slug `mmh3` (ac-afqaub).
- WaveSpeed HeyGen Video text-to-video (`heygen/video-1.0/text-to-video`) bills
  0.025 USD/s at 480p and 0.045 USD/s at 768p (768p and 5 s by default), from
  the formula on the model page (list price, read 2026-11-02). A recorded 5 s
  480p render billed 0.125 USD. `MODEL_SLUGS.wavespeed` shares the family slug
  `heygenvideo` (ac-os8g84).
- WaveSpeed pricing (`PRICING.wavespeed`): estimate with `provider: "wavespeed"`
  and the WaveSpeed model id as `endpoint`. Wan 3.0 text-to-video
  (`alibaba/wan-3.0/text-to-video`) bills 0.05, 0.10 and 0.20 USD/s at 480p,
  720p and 1080p (720p and 5 s by default), the duration rounded up into
  2-30 s, from the formula on the model page (list price, read 2026-11-02).
  A recorded 2 s 480p render billed 0.095 USD against the 0.10 list under a
  95% promotion. `MODEL_SLUGS.wavespeed` shares the family slug `wan3p0`
  (ac-adiuc8).
- MachGen pricing for MiniMax H3 Omni (`MiniMax-H3-Omni`): R2V at 768p for
  0.02 USD/s, with or without a reference video, whose seconds bill on top
  of the output. The rates come from the 2026-11-01 public pricebook, held in
  `machgen-omni-2026-11-01.json`, and two recorded receipts match them (a 1 s
  clip from an image billed 20000 micros; from a 4 s reference video,
  100000). `MODEL_SLUGS.machgen` gives it the new slug `mmh3o` (ac-1aklsl).
- xAI video estimates count every pinned frame as an input image at the model's per-input-image rate (0.01 USD on the 1.5 models): `image` or `image_file_id`, `last_frame` or `last_frame_file_id`, and each `keyframes` entry, beside the reference images already counted. Preset voices still add nothing, and a `keyframes` value that is not a list fails closed. xAI's cookbook bills corroborate it: a 10 s 720p grok-imagine-video-1.5 clip with a first frame, 2 keyframes and a last frame cost 1.44 USD (10 x 0.14 + 4 x 0.01), and reference clips with voices cost 1.42 and 0.71 (ac-dlb6li).

- Added OpenAI GPT Image rates, keyed by model. `gpt-image-2`, `gpt-image-2.5-sunburst` and `gpt-image-2.5-flare` are per-unit on image output tokens at 0.00003 USD each. The units are `n` times the tokens that the image generation guide's calculator gives for the quality and the `WIDTHxHEIGHT` size: the long edge takes 16, 48 or 96 patches (gpt-image-2 low, medium, high) or 16, 24, 48, 64 or 96 (2.5 low to max), the short edge that count scaled by the aspect ratio and rounded half to even, and the tokens are the ceiling of patches x (2e6 + W x H) / 4e6. It reproduces OpenAI's published gpt-image-2 table and the recorded calls' 1756 tokens at medium 1024x1024. `gpt-image-1.5` is per image from its model page's quality x size grid. `auto` quality or size, an unknown quality and a size outside the rules (multiples of 16, 655,360 to 8,294,400 pixels, edges at most 3840 and 3:1) fail closed with a warning that names the inputs needed. Every priced estimate warns that text and image input tokens bill on top. `computeEstimate` routes OpenAI per-unit entries to the per-unit table by model, as xai and alibaba do. The slugs reuse kie's (`gi1p5`, `gi2`, `gi2p5sb`, `gi2p5fl`), the seven t2i and i2i frontier OpenAI rows drop `"unpriced"`, and the `slugs.ts` hash in the KIE pricing manifest is re-pinned (ac-b12rs0).

- Added xAI rates for `grok-imagine-image-2.0` ($0.04 per image) and `grok-imagine-video-1.5-lite` ($0.02 per second) from docs.x.ai/developers/pricing, with the slugs `grokimgi2p0` and `grok15lt`. The $0.04 is the published low-quality rate; a request served at medium quality (`quality: "medium"`, or an edit at the default `auto`) keeps it and warns that the estimate is a floor, since xAI publishes no medium rate. All xAI Imagine rates now cite the pricing page as of 2026-10-31. The xAI row of the `t2i` Grok Imagine Image 2.0 frontier entry drops its `"unpriced"` pricingKey and prices at 0.04 USD/generation (ac-bf3zo7).

- Added `alibaba/happy-horse/reference-to-video` pricing: $0.14/s at 720p and $0.28/s at 1080p on the requested seconds. The recorded 3 s 720p call with one reference billed 3 units, $0.42 (ac-qy2sr1).

- Added `alibaba/happy-horse/image-to-video` pricing: $0.14/s at 720p and $0.28/s at 1080p on the requested seconds. The recorded 3 s 720p call billed 3 units, $0.42 (ac-leydts).

- Added `alibaba/happy-horse/text-to-video` pricing: $0.14/s at 720p and $0.28/s at 1080p on the requested seconds. The recorded 3 s 720p call billed 3 units, $0.42 (ac-4eryzy).

- Added `alibaba/happy-horse/video-edit` pricing: $0.14 per input second plus $0.14 per output second at 720p ($0.28 each at 1080p), on the source length passed as `costHints.durationSeconds`. The recorded 3 s 720p edit billed 6 units, $0.84. A source over 15 s fails closed, since fal truncates it and does not say whether the rest bills. `frontier("v2v")` lists it on HappyHorse-1.0 beside KIE's `happyhorse/video-edit` (ac-5zdfnw).

- Added `minimax/h3-max-turbo/reference-to-video` to `FAL_DYNAMIC_PRICING_ENDPOINTS` with the display name "H3 Max Turbo Reference To Video": it bills output seconds plus reference tokens beyond the 4,096 included, which no request field determines, like H3 Max reference-to-video. The recorded 2 s 480P call billed 2 units, $0.10. `frontier("r2v")` lists it on MiniMax H3 Max beside H3 Max reference-to-video (ac-88n2cz).

- Added Seedance 2.5 US draft completion pricing from the draft's `durationSeconds` and `aspectRatio` hints, at the 2.5 completion's billed $0.0234116 per 1K 1080p tokens: the US card repeats the 2.5 card, and no US completion is billed yet (ac-jjngde).

- Added MachGen SHARPEN pricing for MiniMax-H3: the pricebook's 0.015 USD/s at 480p and 0.066 USD/s at 768p on the source's seconds (`costHints.inputDurationSeconds`); MachGen's quote bills the source's height and length whatever the request says. The `video_config.sharpen` warning now names those rates, and MachGen's MiniMax-H3 frontier price range starts at 0.015 USD/s (ac-xug9gr).

- Added MachGen T2I/I2I schemas for five frontier image models and size/quality-aware public-pricebook estimates (ac-qu8m4t).

- Added Kling O3 Pro video-to-video reference with output duration/aspect controls and per-second pricing (ac-hpnzx5).

- Added Kling O3 Pro video editing with reference images/elements and duration-hinted pricing (ac-uxyuke).

- Added Kling O3 Pro reference-to-video with reference images, elements, and audio-dependent pricing (ac-r2l24g).

- Added Kling O3 Pro image-to-video with optional end frames, multi-shot prompts, and audio-dependent pricing (ac-cg2abc).

- Added Kling O3 Pro text-to-video with three-to-fifteen-second durations and audio-dependent pricing (ac-yjtof3).

- Added fal GPT Image 2 editing as a child of the existing callable, with reference images, optional mask, and dynamic token-pricing metadata (ac-613okl).

- Added fal GPT Image 2 text-to-image with image size validation and explicit dynamic token-pricing metadata (ac-5mij8c).

- Added FLUX 3 draft enhancement from a reusable cache, with $0.29/second pricing based on a duration cost hint (ac-9secmm).

- Added FLUX 3 extend-video draft with source-video input, optional draft cache, and $0.12/second pricing. Automatic duration requires a cost hint (ac-uct816).

- Added FLUX 3 keyframes-to-video draft with keyframe position validation, a five-second default, optional draft cache, and $0.06/second pricing (ac-dma2rd).

- Added FLUX 3 first/last-frame draft with required boundary images, a five-second default, optional draft cache, and $0.06/second pricing (ac-46jtsg).

- Added FLUX 3 image-to-video draft at `run.blackforestlabs.flux3.imageToVideo.draft`, with an opening-image request schema, optional draft cache, and $0.06/second pricing. Automatic duration requires a cost hint (ac-bgxlr1).

- Added FLUX 3 text-to-video draft at `run.blackforestlabs.flux3.textToVideo.draft`, with a request schema, optional draft-cache response, and $0.06/second pricing. Automatic duration requires a cost hint (ac-81wixr).

- Added MiniMax H3 reference-to-video LoRA at `run.minimax.h3.referenceToVideo.lora`, with request schema, reference limits, and per-second pricing by resolution ($0.0625/s at 480P; five seconds costs $0.3125) (ac-o2h6c6).

- MiniMax H3 image-to-video LoRA (`minimax/h3/image-to-video/lora`, slug `h3i2vl`) pricing from the 2026-10-29 llms card. Same per-second rates as the text-to-video LoRA: $0.0625 at 480P, $0.075 at 768P, $0.1625 at 2K (the default), and $0.20 at 4K. Duration defaults to 5 seconds. The recording uses duration 5 and resolution 480P. The usage API billed 5 seconds ($0.3125) (ac-jhn0kn).

- MiniMax H3 text-to-video LoRA (`minimax/h3/text-to-video/lora`, slug `h3t2vl`) pricing from the 2026-10-29 llms card. $0.0625 per second at 480P, $0.075 at 768P, $0.1625 at 2K (the default), and $0.20 at 4K. Duration defaults to 5 seconds. The recording uses duration 5 and resolution 480P. The usage API billed 5 seconds ($0.3125) (ac-wulsa2).

- MiniMax H3 reference-to-video-audio trainer (`minimax/h3/ref2va/trainer`, slug `h3ref2vt`) pricing from the 2026-10-29 pricing API. $0.015 per `number_of_steps` (range 1–15000, default 2000). The estimator floors at 100 steps. The steps=1 recording billed 100 steps ($1.50). Each billed step counts as one generation (ac-tarrln).

- MiniMax H3 first-last-frame trainer (`minimax/h3/flf2v/trainer`, slug `h3flf2vt`) pricing from the 2026-10-29 pricing API. $0.01 per `number_of_steps` (range 1–15000, default 2000). The estimator floors at 100 steps. The steps=1 recording billed 100 steps ($1.00). Each billed step counts as one generation (ac-npoa6h).

- MiniMax H3 image-to-video trainer (`minimax/h3/i2v/trainer`, slug `h3i2vt`) pricing from the 2026-10-29 pricing API. $0.01 per `number_of_steps` (range 1–15000, default 2000). The estimator floors at 100 steps. The steps=1 recording billed 100 steps ($1.00). Each billed step counts as one generation (ac-emdulx).

- MiniMax H3 text-to-video trainer (`minimax/h3/t2v/trainer`, slug `h3t2vt`) pricing from the 2026-10-29 pricing API. $0.005 per `number_of_steps` (range 1–15000, default 2000). Each requested step counts as one generation. The steps=1 recording billed 100 steps ($0.50) (ac-h8q5j7).

- Krea 3 text-to-image (`krea/v3/text-to-image`, slug `krea3`) pricing from the 2026-10-29 queue OpenAPI. low and medium are $0.025 per output megapixel. There is no reference input. The 1024x1024 recording billed 1.0 megapixels ($0.025). auto or an omitted size stays unpriced (ac-uy20rg).

- Krea 3 edit (`krea/v3/edit`, slug `krea3`) pricing from the 2026-10-29
  queue OpenAPI. low and medium are $0.025 per megapixel of the output plus
  each reference. References are counted at the output size, the card's
  maximum when their pixels are absent, and the estimate warns that a
  smaller reference bills less. high adds $0.125. ultra is flat by
  reference count ($0.27 / $0.30 / $0.32 / $0.35 for 1–4, then $0.0275
  each) and ignores `image_size`. auto or an omitted size stays unpriced
  on the non-ultra tiers (ac-t85sor).

- ElevenLabs Scribe speech-to-text pricing, verified 2026-10-29 against
  https://elevenlabs.io/pricing/api. `scribe_v2` and `scribe_v2_medical` are
  $0.22/hour and `scribe_v2_realtime` is $0.39/hour, stored per second as
  the hourly list price / 3600. The audio length is not in the request;
  pass `costHints.durationSeconds`. An omitted or non-positive hint stays
  unpriced with the missing-units warning. Keyterm prompting and transcript
  editing are separate add-ons and are not included. `scribe_v1` is not on
  this card. `MODEL_SLUGS.elevenlabs` adds `scribe2` (shared with fal's
  Scribe v2), `scribe2m` and `scribe2rt` (ac-yurrdi).

- `resolveMachGenUpscaleEstimate(payload, quote, { hints })` prices the MachGen upscales the bundled table cannot, such as the four Topaz upscalers, whose vendor credits depend on the source. It asks MachGen's free quote, passed in as `machgen.api.v0.upscale.quote`, so the package still imports no provider and does no I/O of its own, and returns the quote's `cost_micros` in USD with `rateAsOf: null`. Every other request, MiniMax-H3's upscale included, falls through to `computeEstimate` with no network call, and a failed or malformed quote degrades to the local `usd: 0` with a warning. `isMachGenQuotePriced` tells which requests ask the quote. MachGen's REST docs do not list the quote endpoint (read 2026-10-26), so MachGen may change it without notice. The recorded Topaz upscale billed exactly its quote (ac-23mccw).

- MachGen pricing for the T2V-only models Veo 3.1 (0.471 USD/s at 720p and 1080p, 0.706 at 2160p), Veo 3.1 Fast (0.118, 0.142 and 0.353) and Grok Imagine Video (0.059 at 480p, 0.083 at 720p), verified 2026-10-25 against the public pricebook. Veo 3.1's audio is always on, and each model has one rate per height. `MODEL_SLUGS.machgen` reuses `veo3p1` (fal), `veo3p1f` (googleflow) and `grokimgv` (xai). Three recorded T2V clips billed exactly their estimates, 2.415 USD gross: Veo 3.1 at 720p for 4 s (1.884), Veo 3.1 Fast at 720p for 4 s (0.472) and Grok Imagine Video at 480p for 1 s (0.059) (ac-5qfga3).

- MachGen video-to-video pricing, verified 2026-10-25 against MachGen's public pricebook (`GET https://api.machgen.ai/api/v0/billing/pricebook/public`, the exact-micros feed behind https://www.machgen.ai/pricing). R2V is priced on all 16 R2V models, 11 of them new: Vidu Q3 Turbo, Vidu Q3 Pro, MiniMax H3 Turbo, Seedance 2.0 Fast and Mini, Vidu Q4 Preview, PixVerse V6 and C1, HappyHorse 1.0, Kling 3.0 Omni (also T2V; audio on and off apart, so it needs `video_config.audio`) and Vidu Q3. A reference video's seconds now bill on top of the output on every model that takes one, not only on Seedance 2.5 and 2.0 and MiniMax H3: MachGen's docs say what remains after `reference_video_start_secs` "is what is billed", and receipts confirm it on Seedance 2.0 Fast and Mini, MiniMax H3 Turbo and Wan 3.0. Pass `costHints.inputDurationSeconds` with those seconds. Reference audio is not billed. A Seedance 2.5 edit renders, and bills, its source's length, which it takes from the same hint. UPSCALE is priced on MiniMax H3 (the source's seconds in and out at 0.05 USD/s, from `costHints.inputDurationSeconds`). The Topaz upscalers bill vendor credits that depend on the source and fail closed, as does Vidu Upscale Pro, which is on the pricebook but answered HTTP 500 to every upscale and quote on 2026-10-25. `MODEL_SLUGS.machgen` adds `klingo3` (the kie slug) and `viduq3`. 22 recorded tasks billed 4.662 USD gross, each exactly its estimate, or for the Topaz upscale exactly MachGen's quote; the Wan 3.0 one, a 4 s reference with 2 s out at 480p (294000 micros), showed that Wan's single rate bills the reference too. Three probes MachGen accepted by mistake billed another 0.60 USD (ac-ks4no2).

- MachGen pricing for every image-to-video model in MachGen's models table, verified 2026-10-25 against https://www.machgen.ai/pricing. Adds Wan 2.2 A14B, LTX 2.3 Pro, Vidu Q3 Turbo, Vidu Q3 Pro, MiniMax H3 Turbo, Seedance 2.0 Fast and Mini, Kling 3.0, Vidu Q4 Preview, Vidu Q3 Pro Fast, PixVerse V6 and C1, and HappyHorse 1.0, each priced for T2V and I2V. Vidu Q3 Turbo bills its duration bands one band at a time. Kling 3.0 and PixVerse take an audio selector and fail closed without `video_config.audio`. The new models' R2V and input-video tiers fail closed. The MachGen cost-tier policy is now `expensive`. `MODEL_SLUGS.machgen` reuses the kie slug of each model kie also sells and adds `ltx2p3p`, `viduq3t`, `viduq3p`, `mmh3t`, `viduq3pf` and `pixc1`. 22 recorded tasks billed exactly their estimate. One receipt corrects an existing rate: MiniMax H3 I2V with an end frame now prices at the Image to Video rate it billed (0.035 USD/s at 480p), not the Frame to Frame rate (0.05), which applies to R2V only. Other existing MachGen rates are unchanged; their `source.asOf` is now 2026-10-25 (ac-fs70lj).

- KIE `grok-imagine-video-1-5-preview` 1080p pricing at $0.04/s (8
  credits). The pricing feed lists only 480p and 720p for this model. The
  rate is the third tier of the https://kie.ai/grok-imagine-video-1.5
  pricingDesc, printed as a second "720p" entry, and a recorded 1 s 1080p
  generation billed 8 credits. A 1080p estimate used to return $0 with a
  warning. The entry's `source.asOf` is now 2026-10-25 (ac-0039hv).

- `frontier()` rows carry `price`: the min and max of a bundled per-unit rate (`{ unit, min, max, asOf, url }`), `{ unit: "dynamic" }` for a fal endpoint priced from billed units, or `null` when the row is unpriced or token-priced. No rate changed.

- MachGen video pricing for six frontier models, per-second gross rates, graduated H3 pricing and input-video duration hints. Rates verified 2026-10-22 against https://www.machgen.ai/pricing; shared model slugs and display names.

- KIE `gpt-6-1-sol` token pricing, verified 2026-10-22 against
  https://kie.ai/gpt-6-1-sol: $0.60 input, $0.03 cached input, $0.75 cache
  writes and $3.00 output per million tokens. Counts are declared.
  `inputTokens` is the total; the cache counts are subsets and are required.
  `MODEL_SLUGS.kie` adds `gpt6p1sol` and `MODEL_DISPLAY.kie` "GPT-6.1 Sol"
  (ac-08tkob).
- KIE `claude-haiku-5-5` token pricing, verified 2026-10-22 against
  https://kie.ai/claude-haiku-5-5: $0.06 input and $0.30 output per million
  tokens, from declared counts. The card publishes no cache rate.
  `MODEL_SLUGS.kie` adds `haiku5p5` and `MODEL_DISPLAY.kie`
  "Claude Haiku 5.5" (ac-08tkob).

- Added FLUX 3 Max text-to-video pricing (ac-h9hyir).
- Added FLUX 3 Max image-to-video pricing (ac-h9hyir).
- Added FLUX 3 Max keyframes-to-video pricing (ac-h9hyir).

- `gpt-realtime-2.1` pricing per token modality, verified 2026-10-19 against
  OpenAI's pricing page: text $4 input, $0.40 cached input and $24 output;
  audio $32, $0.40 and $64; image $5 and $0.50, input only, per million
  tokens. The model is priced only from a declared Realtime usage, never at
  one flat rate. `MODEL_SLUGS.openai` adds `gptrt2p1` and
  `MODEL_DISPLAY.openai` "GPT Realtime 2.1" (ac-ow167y).
- Declared per-modality usage: `costHints.audioInputTokens`,
  `imageInputTokens`, `cacheReadAudioInputTokens`,
  `cacheReadImageInputTokens` and `audioOutputTokens`, which are subsets of
  the declared totals, with text as the remainder. A missing modality count
  or an inconsistent partition fails closed. `TokenPricing.modalityRates`
  and the exported `ModalityRate` carry the audio and image rates, and
  `CostBreakdown.modalities` (`CostModalityBreakdown`) reports each
  modality's counts and rates (ac-ow167y).

- `gpt-5.6-sol` pricing, verified 2026-10-19 against OpenAI's pricing page:
  Standard processing at $4 input, $0.40 cached input, $5 cache writes and
  $20 output per million tokens, and $8 / $0.80 / $10 / $30 for the whole
  request above 272,000 input tokens. These are OpenAI's promotional prices,
  available at least through November 21, 2026. The model is priced only
  from declared usage. `MODEL_SLUGS.openai` adds `gpt5p6sol` and
  `MODEL_DISPLAY.openai` "GPT-5.6 Sol" (ac-0y875w).
- Declared OpenAI usage: `costHints.cacheReadInputTokens` and
  `cacheWriteInputTokens`, the cached and cache-write subsets of
  `inputTokens`; `costHints.serviceTier`, the response's `service_tier`; and
  `costHints.regionalProcessing`. Only Standard processing on global
  endpoints is priced. Any other tier, regional processing, a missing or
  non-integer count, or cache subsets larger than `inputTokens` return
  `usd: 0` with a warning and no rate. `CostBreakdown` reports the cache
  counts and rates and a `contextTier`, and `TokenPricing` gains an exported
  `TokenRate`, a retention-agnostic `rate.cacheWrite` and an optional
  `longContext` tier (ac-0y875w).

- `MODEL_DISPLAY.fal` names every dynamically priced fal endpoint, all 67 ids
  in `FAL_DYNAMIC_PRICING_ENDPOINTS`; for example `google/nano-banana-2.1` is
  "Nano Banana 2.1" and `fal-ai/kandinsky6-pro/text-to-video` is "Kandinsky 6.0
  Pro". These rows are display-only: a dynamic id still has no `MODEL_SLUGS`
  entry and no `PRICING.fal` rate. `modelDisplay` accepts them, because its
  `model` parameter is now `SlugModelId<P> | DisplayModelId<P>`, and
  `DisplayModelId` is exported; `modelSlug` still rejects them. Every
  `FAL_ENDPOINT_REQUEST_SCHEMAS` key now has a display name (ac-j3d6ki.6).
- `costHints.googleFlowPlan` accepts `"plus"` (Google AI Plus, $7.99/mo for
  200 credits, $0.04 per credit) and `"ultra-99"` (Google AI Ultra $99,
  $99.99/mo for 10,000 credits, $0.01 per credit), beside `"pro"` and
  `"ultra"` (Ultra $199), which keep their meaning. Plus pays the non-Ultra
  credit costs and Ultra $99 the halved Ultra Veo Lite and Fast costs, so
  `veo-3.1-fast` is $0.80 on Plus and $0.10 on Ultra $99. Both used to fall
  back to the Pro basis with an unknown-tier warning. An omitted plan still
  prices on Pro, which under-estimates a Plus account by half (ac-1zjd41).
- `CostHints.aspectRatio`, an optional cost-only hint carrying a fal
  Seedance 2.5 draft's fixed aspect ratio (`"21:9"`, `"16:9"`, `"4:3"`,
  `"1:1"`, `"3:4"` or `"9:16"`) for `bytedance/seedance-2.5/draft/complete`,
  whose request carries only the `draft_id`. `"auto"` or any other value
  counts as absent (ac-j3d6ki.3).
- Google Flow image pricing for the `POST /images` models `nano-banana-2-lite`,
  `nano-banana-2`, `nano-banana-pro` and the deprecated aliases `nano-banana`
  and `imagen-4`. Flow includes image generation in every plan, so each image
  is 0 credits on both the `pro` and `ultra` tiers and `computeEstimate`
  returns `usd: 0` with no warning, where it used to warn that the model was
  not in the pricing table. `count` (1-4) defaults to 4 images.
  `MODEL_SLUGS.googleflow` and `MODEL_DISPLAY.googleflow` add the five ids,
  named for the model each one runs: `nano-banana-2` and its `nano-banana`
  alias run Nano Banana 2.1 (`nb21`), and `imagen-4` runs Nano Banana 2 Lite
  (`nb2l`) (ac-j3d6ki.5).
- KIE HappyHorse 1.1 bundled per-second pricing for text-to-video,
  image-to-video, and reference-to-video modes.
- `CostHints.durationSeconds`, a pricing-only channel for media requests whose
  wire schema does not carry the output duration.
- Static Fal pricing for video plus the remaining supported edit/image
  endpoints.
- Alibaba `wan2.7-image` and KIE `nano-banana` per-image pricing.
- An offline test and a README note pin xAI `grok-voice-think-fast-2.0` as
  deliberately unpriced. xAI's primary pages list no rate for that id, and
  the voice rates they do list ($0.08 per minute plus $0.004 per text input)
  name no clock, rounding or text-input unit. A reported
  `cost_in_usd_ticks` is the actual charge and is never added to an
  estimate (ac-kvmsvg).

### Changed

- Pay gate: `dispatchGated` is extracted and exported alongside `dispatchWithPaidGate`, taking an `unknown` payload so `@apicity/cli` applies the exact same gate checks and `PayGateError` codes to every billed endpoint outside `PAID_ENDPOINTS` (584 rows on top of the 27 registry rows; 611 gated of 1,950 in total). `OtpCall.request` becomes optional next to `OtpCall.requestHash` (`sha256:<64 hex digits>`, pass one of the two, never both), and `apicity-paygate otp mint` accepts `--request-hash` alongside `--payload-file`. `PAID_ENDPOINTS`, `isPaidEndpoint`, `lookupPaidEndpoint`, `withPaidGate`, and direct SDK behavior are unchanged; `paid-endpoints.ts` header and JSDoc wording clarify that listed endpoints are enforced by the provider package (`gate: "sdk"`) while `@apicity/cli` enforces billed unlisted endpoints via `endpointBilling` (`gate: "cli"`) (ac-cbun15).

- The frontier registry (`frontier()`, `docs/frontier.md`) follows the
  Artificial Analysis boards as read on 2026-11-19 (was 2026-11-16). New rows,
  unmapped for now: MAI-Image-2.7 (t2i #4, i2i #1), Kling Image 4.0 out of
  preview (t2i #7, i2i #6), MAI-Image-2.7-Flash (i2i #7) and Hyperflow H3 (t2v
  #5). Canva Craft, MAI-Image-2.7-Preview, the Kling Image 4.0 preview, MAI-Image-2.6
  on image-to-image and SkyReels V4 on text-to-video leave. The i2v, v2v and
  derived r2v lists are unchanged (ac-tjkysm).

- KIE Gemini 4 Argon (`gemini-4-argon`, `gemini-4-argon-openai`) estimates are unchanged: KIE has published a cached-input rate of $0.04 per million tokens since 2026-11-19, but its response reports no cached-token count, so every input token is still quoted at $0.80 per million, an upper bound while cached input is discounted. A declared cached count still gets no quote (ac-b0lrbg; follow-up ac-pillso).

- fal MiniMax H3 Max text-to-video, image-to-video and camera-controls are the card's standard 0.05, 0.08 and 0.16 USD/s at 480P, 768P and 1080P, and H3 Max Turbo text-to-video and image-to-video are 0.025, 0.04 and 0.08 USD/s. The November promotion ended 2026-11-15; the cards were re-read on 2026-11-16. `fal-ai/vidu/q4` keeps list rates through its promotion ending 2026-11-30 (ac-cukhhs).

- The frontier registry (`frontier()`, `docs/frontier.md`) now follows the
  Artificial Analysis boards as read on 2026-11-11 (was 2026-10-22). Every board
  moved. New rows, unmapped for now: GPT Image 2.6 Sunburst and Flare (t2i #1/#3,
  i2i #1/#2), Seedream 5.5, MAI-Image-2.7-Preview, Gemini Omni Flash 1.2 (t2v #6,
  v2v #2), SkyReels V4, Hyperflow H3, P-Video-2-Pro, Pika H3 Flex and Utopai X on
  i2v. AA renamed HeyGen Video (ultraquality) to HeyGen Video 1 (now also on i2v,
  through fal) and FLUX 3 Max (720p) to FLUX 3 Max. Image-to-video is now
  AA-Video-I2V v2.1, and the video-editing board fills 10 rows. The derived
  reference-to-video list drops from 9 models to 6 (ac-pehukx).

- KIE repriced the whole Kling family on 2026-11-05, when a promotion ended, and
  the table now follows its credits: 60 cells across 19 keys, all up, 1.08x to
  2.02x. `kling/v2-1-standard` goes from 0.125 and 0.25 USD per video to 0.2525
  and 0.505, `kling/v2-1-pro` from 0.25 and 0.5 to 0.44 and 0.88, and
  `kling/v2-1-master-*` from 0.8 and 1.6 to 1.26 and 2.52. `kling-3.0/video` std
  goes from 0.07 to 0.0755 USD/s, and `kling-3.0-omni`, `kling-2.6`,
  `kling/v2-5-turbo`, `kling/v3-turbo` and `kling/ai-avatar` move too. Each entry's
  `asOf` is 2026-11-05. Recordings billed before that date keep their stated
  charge (ac-6jp17g).
- `RateSource.asOf` is required, so every `PRICING` row states the date its rate
  was last read, and `rateAsOf` reports that date. The last 29 undated rows, all
  KIE, carry 2026-11-05, when each agreed with the live price feed. Their
  `rateAsOf` used to read the fallback 2026-04-30 (ac-xk7p41).
- **Breaking:** Alibaba `wan2.7-videoedit` bills what its API reference and price
  page say: the source's seconds plus the output's, where the output keeps the
  source's length unless `parameters.duration` truncates it. The request carries
  no length for the source, so an estimate now needs
  `costHints.inputDurationSeconds`. Without it, an estimate is `unavailable` and
  classifies as `prohibitive`, where it used to assume 5 s and count the output
  alone. A recorded edit of a 5.02 s clip reported 10.04 billed seconds, 1.004 USD
  at the 720P rate, against the old 0.50 (ac-nr7mpd).
- Alibaba `wan2.7-i2v` and `wan2.7-videoedit` price 1080P at its own 0.15 USD/s
  beside 720P's 0.10, as the page now prints, and an omitted `resolution` selects
  1080P, the API's default. It used to price every request at 0.10 (ac-nr7mpd).
- KIE `wan/2-6-text-to-video`, `wan/2-6-image-to-video` and
  `wan/2-6-video-to-video` price 5 s and 10 s at 1080p at 0.525 and 1.05 USD
  (105 and 210 credits), as the 2026-11-04 feed and page print them. They were
  0.5225 and 1.0475 (ac-p3e0c6).
- **Breaking:** fal `xai/grok-imagine-video/extend-video` prices what its card
  bills: the new seconds at 0.05 USD/s (480p) or 0.07 USD/s (720p), plus 0.01
  USD per source second. The request carries neither the source's length nor
  its resolution, so they come from `costHints.inputDurationSeconds` and the new
  `costHints.inputResolution`. Without both, an estimate is `unavailable` and
  classifies as `prohibitive`, where it used to quote a flat 0.05 USD/s. A
  recorded 4 s extension of an 8 s 480p clip billed 0.28 USD against the old
  0.20 (ac-1m1poe).
- fal `fal-ai/gpt-image-1.5` and `fal-ai/gpt-image-1.5/edit` estimates now warn
  that they are a floor: text tokens, and an edit's input image tokens, bill on
  top of the per-image rate, and no response states them. A recorded low
  1024x1024 generation billed 0.02 USD against the 0.009 USD image rate
  (ac-1m1poe).
- **Breaking:** xAI `grok-4`, `grok-3`, `grok-4-fast` and `grok-4-1-fast` price
  as `grok-4.3` (1.25 input, 0.20 cached and 2.50 output USD per 1M), which is
  what xAI has billed them as since its 2026-05-15 retirement. The old rows read
  4-6x low on the two fast slugs and 2.4-6x high on the other two. Like
  `grok-4.3`, they now need `costHints` token counts: without them an estimate
  is `unavailable` and classifies as `prohibitive`, where it used to return a
  chars/4 figure. A recorded 2026-06-27 `grok-4-fast` call that xAI billed
  0.0026906 USD now derives exactly that, and bills from before the retirement
  keep their stated charge (ac-t1isrq).
- **Breaking:** every xAI text model now needs declared token counts: the four
  above, plus `grok-4.6`, `grok-build-0.1` and the `grok-code-fast` aliases. Pass
  `costHints.inputTokens`, `outputTokens` and `cacheReadInputTokens`. Without
  them an estimate returns `usd: 0` with a warning and classifies as
  `prohibitive`, where 0.25.0 returned a chars/4 figure (ac-rplwok).
- **Breaking:** Alibaba `qwen3.6-plus` now needs `costHints.inputTokens` to select
  its tier. Without it an estimate returns `usd: 0` with a warning and classifies
  as `prohibitive`, where 0.25.0 returned a chars/4 figure. Retired `qwen3.5-0.8b`
  returned that figure too, and now returns `usd: 0` in every scope, with or
  without counts (ac-ht1n6b).
- **Breaking:** Kimi `kimi-k2.5` and `kimi-k2` no longer return a figure, because
  neither has a current documented list price. An estimate returns `usd: 0` with
  a warning and classifies as `prohibitive`, where 0.25.0 returned a chars/4
  figure (ac-r9ivtg).
- **Breaking:** Fireworks short names are gone: `deepseek-v4-pro`, `deepseek-v3`,
  `glm-5`, `glm-5.1`, `kimi-k2.6` and `qwen3-vl-30b`. The table now keys on full
  model and router ids, such as `accounts/fireworks/models/...`. A short name
  returns `usd: 0` with a warning and classifies as `prohibitive`, where 0.25.0
  returned a chars/4 figure (ac-kxko3y).
- xAI `grok-imagine-image-quality` prices as `grok-imagine-image-2.0` at
  low quality: 0.04, 0.05 and 0.06 USD per image at 1k, 1.5k and 2k, plus
  0.01 USD per edit input image, whatever quality the request names. xAI
  retired the slug on 2026-11-02. Its migration note
  (docs.x.ai/developers/migration/imagine-image-quality-nov-2) says the slug
  keeps resolving, that `grok-imagine-image-2.0` serves it with
  `quality: "low"`, and that it bills at the 2.0 low rate. Before, it priced
  a flat 0.05 USD per image with no input charge. The entry's `source` is
  that note, dated 2026-11-02. No redirected call is recorded (ac-2ppeko).
- MachGen MiniMax H3 Turbo prices at 0.015 USD/s for T2V, I2V and R2V, at
  480p and 768p, with or without an input video. The public pricebook was
  re-read on 2026-11-01 after the 50% promotion (0.01 USD/s) ended at
  06:59Z. MachGen now takes 25% off the 0.02 USD/s list rate until
  2027-01-01T07:59Z. The model's `source` is the pricebook URL dated
  2026-11-01, and `machgen-turbo-pricebook-2026-11-01.json` holds the four
  rows. The recorded Turbo receipts stay the 2026-10-25 promotional bills,
  checked against the dated discount in each snapshot (ac-lyovv1).
- Frontier video list prices re-read 2026-10-29 from fal.ai cards and
  MachGen's public pricebook. MachGen Seedance 2.5 is now
  0.1028/0.23112/0.56862 USD/s (video input 0.061488/0.13824/0.3402) and
  Seedance 2.0 is 0.070308/0.1512/0.37422/0.7776 (video input
  0.043189/0.09288/0.22842/0.46656); their `source` is the pricebook URL
  dated 2026-10-29. fal Wan 3.0 base is 0.05/0.10/0.20 USD/s, Wan 3.0 Prime
  is 0.068/0.14/0.28, Wan 2.7 edit-video is 0.10 at 720p and 0.15 at 1080p,
  and FLUX 3 text-to-video and image-to-video add 0.32 at 1440p and 0.47 at
  2160p. HeyGen video, MiniMax H3 Max and H3 Max Turbo text-to-video and
  image-to-video use the promo rates through 2026-10-31. MiniMax H3 and
  Grok Imagine Video 1.5 reference-to-video are now static card rates.
  Recorded MachGen Seedance receipts stay the 2026-10-25 bills (ac-tk5037).
- `computeEstimate`'s openai route reads `costHints.inputTokens` and
  `outputTokens`, which it used to ignore. Declaring any token count prices
  the declared usage (`source: "declared-tokens+table"`) instead of the
  chars/4 heuristic, and a missing or invalid count now fails closed. Without
  declared counts every existing openai estimate is unchanged (ac-0y875w).
- `computeEstimate`'s warning for ten dynamically priced fal endpoints names
  the billed unit and why the request cannot fix it, instead of the generic
  "compute seconds, delivered output metadata, or tokens" list. The endpoints
  are `google/nano-banana-2.1` and its edit (token-billed units of $1),
  `fal-ai/flux-2-flex` (processed megapixels), the four
  `fal-ai/kandinsky6-{lite,pro}/{text,image}-to-video` endpoints (compute
  units), `fal-ai/kandinsky6-vsr` and its lite (output megapixel-frames) and
  `mirelo-ai/sfx2.0/video-to-video` (output seconds with an unpublished
  rounding). Their cards, OpenAPIs and pricing-API rows were re-read on
  2026-10-17 and are unchanged, and each recorded bill shows the request
  cannot fix the quantity, so all ten stay dynamic (ac-j3d6ki.4).
- The five `minimax/h3-max/styles/*` fal endpoints display their own style
  instead of the shared "H3 Max Styles": "H3 Max 16-bit Pixel", "H3 Max Hand
  Drawn", "H3 Max Low Poly", "H3 Max Retro Toon 70s" and "H3 Max VHS". They
  keep the shared slug `h3mstyle`, since all five bill $0.08 per second
  (ac-j3d6ki.6).
- An unrecognized `costHints.googleFlowPlan` prices on the Plus basis
  ($0.04 per credit, the highest of the four tiers) instead of Pro, so it
  never under-charges now that Plus is modelled; the warning reads
  `googleflow: unknown plan tier '<value>', using Plus basis`. For example,
  `veo-3.1-fast` with `googleFlowPlan: "platinum"` estimates $0.80 instead of
  $0.40. An omitted plan is unchanged (ac-1zjd41).
- fal Seedance 2.0, 2.0 Fast and 2.5 are priced locally again for requests
  that fix their output: `bytedance/seedance-2.0/{text,image}-to-video`,
  `bytedance/seedance-2.0/fast/{text,image}-to-video`,
  `bytedance/seedance-2.0/us/{text,image,reference}-to-video`,
  `bytedance/seedance-2.5/{text,reference}-to-video`,
  `bytedance/seedance-2.5/us/{text,reference}-to-video` and
  `bytedance/seedance-2.5/draft/complete`. Each bills tokens of the delivered
  video, `width x height x frames / 1024` at its card's rate per 1000
  tokens. Width and height are ByteDance's published output size for the
  resolution and aspect ratio, and frames are `24 x duration + 1`. That
  formula reproduces every recorded bill (38.8, 46.32 and, on 2.0 US
  reference-to-video, which divides by 1000, 47.43168 units). A request
  needs an explicit resolution (default `720p`), a fixed `aspect_ratio` and
  a digit duration, or `costHints.durationSeconds` for duration `"auto"`.
  Reference clips need `costHints.inputDurationSeconds` (at least 4 s), and
  a completed draft needs `durationSeconds` and `aspectRatio`. Every other
  request fails closed with a warning naming the cause. The twelve ids
  return to `PRICING.fal`, `MODEL_SLUGS.fal` (`sd2`, `sd2f`, `sd2p5`, as on
  kie) and `MODEL_DISPLAY.fal`. `isFalDynamicPricingEndpoint` is now false
  for them, so `resolveFalDynamicEstimate` prices them locally without
  calling fal. This supersedes, for these twelve, the 0.15.0 change below
  that priced the family dynamically. Four ids stay dynamic:
  `bytedance/seedance-2.0/reference-to-video` and
  `bytedance/seedance-2.0/fast/reference-to-video`, which have no recording
  (and the 2.0 US twin divides by 1000 where its card says 1024), and
  `bytedance/seedance-2.5/image-to-video` and
  `bytedance/seedance-2.5/us/image-to-video`, whose output follows the input
  image's aspect (ac-j3d6ki.3).
- **Breaking:** fal Seedance 2.0, 2.0 Fast and 2.5
  (`bytedance/seedance-2.0/{text,image,reference}-to-video`,
  `bytedance/seedance-2.0/fast/{text,image,reference}-to-video` and
  `bytedance/seedance-2.5/{text,image,reference}-to-video`) are priced
  dynamically, like their US twins. fal bills 1000-token units of the output
  file (width x height x frames / 1024 in every committed recording), whose
  dimensions no request field fixes under the default `aspect_ratio: "auto"`,
  and reference-to-video with video inputs also bills the input clips. The
  static per-second rates assumed 16:9 output and 24 frames per requested
  second: they put a recorded 38.8-unit call at 38.88 units and a 46.32-unit
  reference-to-video call at 23.328. `computeEstimate` now returns `usd: 0`
  with the warning that names `POST /v1/models/pricing/estimate`, and
  `resolveFalDynamicEstimate` asks fal for these ids. The nine ids leave
  `PRICING.fal`, `MODEL_SLUGS.fal` and `MODEL_DISPLAY.fal`, so
  `modelSlug("fal", id)` and `modelDisplay("fal", id)` no longer accept them;
  the kie ids keep the `sd2`, `sd2f` and `sd2p5` slugs. Migration: read the
  billed units from the `x-fal-billable-units` response header, and price them
  by passing them as `unitQuantity` to `resolveFalDynamicEstimate` with
  `fal.v1.models.pricing.estimate` (and `FAL_ADMIN_API_KEY`).
- KIE `qwen/text-to-image` and `qwen/image-edit` are priced per image from a
  table keyed by `input.image_size`, not per megapixel. KIE charges a fixed
  credit amount per preset at submission: text-to-image costs 1, 5, 3, 2, 3
  and 2 credits for `square`, `square_hd`, `portrait_4_3`, `portrait_16_9`,
  `landscape_4_3` and `landscape_16_9`, and image-edit costs 2, 7, 5, 4, 5 and
  4 ($0.005 per credit). Each cell comes from a billed recording. Estimates
  fall at every preset; for example, text-to-image `square_hd` drops from
  $0.04 to $0.025. A text-to-image payload without `image_size` now warns
  "missing required selector(s): image_size". Image-edit still defaults to
  `landscape_4_3` and multiplies by `num_images`.
- KIE `qwen/text-to-image` no longer prices an absent `input.image_size` as
  `square_hd` ($0.04). KIE dropped that documented default, so such a payload
  now returns $0 with a "could not derive units" warning. An explicit preset
  prices as before.
- **Breaking:** `dispatchWithPaidGate` and `withPaidGate` make the pay gate
  opt-in. With no config (a provider built without `paygate`), a paid endpoint
  now dispatches. A config with a non-empty `secret` arms the OTP gate, whose
  behavior is unchanged. An OTP presented to an unarmed gate throws
  `PayGateError` `paygate-not-configured` without dispatching, and a config
  whose `secret` is empty still fails closed with that code. `PayGateError`
  keeps its seven codes, and `PAID_ENDPOINTS` does not change. Migration: if
  you relied on paid endpoints failing closed when no config was passed, pass
  `{ secret }`.

### Removed

- **Breaking:** Removed `elevenlabs/scribe-v2` and `elevenlabs/scribe-v3` from `PRICING.wavespeed`, `MODEL_SLUGS.wavespeed` and `MODEL_DISPLAY.wavespeed`, along with the two billing records. For ElevenLabs, use `scribe_v2` or `scribe_v3`. For fal, use `fal-ai/elevenlabs/speech-to-text/scribe-v2` for v2 only (ac-esvnmj).

- **Breaking:** the `gpt-image-1.5` key of `PRICING.openai`,
  `MODEL_SLUGS.openai` (`gi1p5`) and `MODEL_DISPLAY.openai` (`GPT Image 1.5`),
  because OpenAI shut the model down on 2026-12-01. An estimate for it returns
  zero USD with a warning. `modelSlug("openai", id)` and
  `modelDisplay("openai", id)` are now type errors for this id and throw on an
  untyped one. Use `gpt-image-2.6-sunburst` or `gpt-image-2.6-flare`, the
  replacements OpenAI names. KIE still serves the model, so its
  `gpt-image/1.5-text-to-image` and `gpt-image/1.5-image-to-image` rows are
  unchanged (ac-ydhhmo).

- **Breaking:** Removed `veo3` and `veo3_fast` from `PRICING.kie`, `MODEL_SLUGS.kie` and `MODEL_DISPLAY.kie`, and removed the `fast` and `quality` rates from `veo/extend`. Estimates for retired options return zero USD with a warning. `modelSlug` and `modelDisplay` throw for the retired IDs. Use `veo3_lite` for generation and `lite` for extension. (ac-tyv0bv)

- **Breaking:** the entries of 15 endpoints that fal has withdrawn (see
  `@apicity/fal`): `fal-ai/gpt-image-1.5` and `/edit`,
  `fal-ai/kandinsky6-lite/text-to-video` and `/image-to-video`,
  `fal-ai/kandinsky6-vsr` and `/lite`, `microsoft/mai-image-2.5-pro` and
  `/edit`, `minimax/h3-max/styles/16bit-pixel`, `/hand-drawn`, `/low-poly`,
  `/retro-toon-70s` and `/vhs`, `nvidia/cosmos-3-super/text-to-image`, and
  `fal-ai/flux-3-action/so101`. The eight priced ids leave `PRICING.fal` and
  `MODEL_SLUGS.fal` (slugs `gi1p5`, `h3mstyle` and `cosmos3i`), the seven
  dynamic ones leave `FAL_DYNAMIC_PRICING_ENDPOINTS`, and four of those leave
  `FAL_DYNAMIC_BILLED_UNITS`. All 15 leave `MODEL_DISPLAY.fal` and the billing
  records. `modelSlug("fal", id)` and `modelDisplay("fal", id)` are now type
  errors for these ids and throw on an untyped one, and an estimate fails closed
  as a model not found. KIE's `gpt-image/1.5-*` rows are unchanged
  (ac-5z9sau).

- **Breaking:** the `creatify/boreal` row of `PRICING.fal`, with its
  `MODEL_SLUGS.fal` (`boreal`) and `MODEL_DISPLAY.fal` (`Creatify Boreal`) keys
  and the `POST creatify.boreal` billing record, because fal has withdrawn the
  model (see `@apicity/fal`). `modelSlug("fal", id)` and
  `modelDisplay("fal", id)` are now type errors for this id and throw on an
  untyped one, and an estimate fails closed as a model not found. It used to
  quote 0.01, 0.03 and 0.12 USD/s at 720p, 1080p and 2k (ac-alzmn9).

- **Breaking:** MachGen `MiniMax-H3-Omni` leaves `PRICING.machgen`,
  `MODEL_SLUGS.machgen` (`mmh3o`), and `MODEL_DISPLAY.machgen`
  (`MiniMax H3 Omni`). MachGen has kept it private since 2026-11-11 (absent from
  public and keyed pricebooks and `GET /api/v0/models`, HTTP 404 model page, and
  HTTP 403 `not available for your account` on `POST /api/v0/generate` as of
  2026-11-21). `modelSlug("machgen", "MiniMax-H3-Omni")` and
  `modelDisplay("machgen", "MiniMax-H3-Omni")` are type errors and throw on an
  untyped id, and `computeEstimate` fails closed where it used to quote 0.02
  USD/s at 768p R2V. `MiniMax-H3-Lite` was not added (ac-2igfqa).

- **Breaking:** the KIE `api.v1.mj.generate` entry of `PAID_ENDPOINTS`, and the
  `api.v1.mj.generate` and `api.v1.mj.recordInfo` billing rows, because KIE
  withdrew Midjourney and `@apicity/kie` no longer exposes those routes.
  `isPaidEndpoint("kie", "POST", "api.v1.mj.generate")` now returns `false`,
  `lookupPaidEndpoint` returns `undefined`, and `endpointBilling` reports both
  dot paths as unpriced with no reviewed record. `PAID_ENDPOINTS` drops from 28
  to 27 entries. There was no slug or `PRICING.kie` rate to remove
  (ac-3b4swu).

- **Breaking:** the Fireworks `inference.v1.workflows.textToImage`, `kontext` and
  `getResult` billing rows, because those routes left `@apicity/fireworks`.
  `endpointBilling` now reports them as unpriced with no reviewed record. The four
  Fireworks audio rows stay unpriced and name the withdrawal in their reason: last
  listed 2026-04-29, gone by 2026-05-06, deprecated 2026-06-10. The last card's
  figures appear there as history, never as rates (ac-8l1x3z).

- **Breaking:** the unpriced billing rows for KIE
  `gemini.v1.models.gemini35Flash.streamGenerateContent`,
  `gemini25Pro.v1.chat.completions`, and
  `gemini35FlashOpenai.v1.chat.completions`. KIE retired those routes
  (HTTP 410 on 2026-11-05), so `@apicity/kie` no longer exposes them and
  `@apicity/cost` no longer keeps a billing record. There was no slug or
  `PRICING.kie` rate to remove. An estimate for one of these dot paths fails
  closed (ac-62hbwl).

- **Breaking:** KIE `bytedance/seedance-1.5-pro` leaves `PRICING.kie`,
  `MODEL_SLUGS.kie` and `MODEL_DISPLAY.kie`, because KIE retired it (`code: 410`
  on 2026-11-05). `modelSlug` and `modelDisplay` are type errors for it and throw
  on an untyped id. An estimate fails closed where it used to quote 0.00875 to
  0.075 USD/s (ac-x0qlnu).

- **Breaking:** the `fal-ai/sora-2/text-to-video` and
  `fal-ai/sora-2/image-to-video` rows, with their `MODEL_SLUGS.fal` and
  `MODEL_DISPLAY.fal` keys, because fal has retired them (see `@apicity/fal`).
  `modelSlug("fal", id)` and `modelDisplay("fal", id)` are now type errors for
  these ids and throw on an untyped one, and an estimate fails closed as a model
  not found. It used to quote 0.10 USD/s (ac-jgqanj).

### Fixed

- KIE Seedance 2.0 Mini (`bytedance/seedance-2-mini`) prices `duration: -1`
  (automatic length, which KIE bills by the generated length) from
  `costHints.durationSeconds`, as Seedance 2.5 does, and fails closed without
  it. It read -1 as one negative second, so a 720p estimate quoted -0.041 USD
  with no warning. With reference videos, the output side comes from that
  hint and the clips' length from `costHints.inputDurationSeconds`, at the
  video-input rate. Other durations price as before (ac-6n1pli).

- WaveSpeed Gemini Omni 1.2 Flash text-to-video and video-edit report the
  date their rates were verified by free quotes, 2026-11-18, instead of the
  2026-11-02 date of the shared WaveSpeed source helper. Prices are unchanged
  (ac-x41dxy).

- fal MiniMax H3 Max extend, insert, and reference-to-video, including turbo
  reference-to-video, quote the requested seconds at the card rate when the
  payload sets `duration` and `resolution`. 3d-to-video and lip-sync quote
  `costHints.durationSeconds` (3d at least 5 seconds; lip-sync times 1.2 over
  15 seconds) once resolution is set, and stay dynamic without the hint. The
  figure is a lower bound: reference tokens past the included 4,096, a longer
  output, generated reference images, and a longer lip-sync bill are a warning,
  not part of the USD. `resolveFalDynamicEstimate` returns that floor instead
  of `callQuantity`'s historical average and does not call fal. A positive
  `unitQuantity` still calls. `unitQuantity: 0` is 0 USD with a `zeroReason`
  and no pricing-API call (ac-vo9l4a).
- `extractActual` forwards OpenAI Realtime cached modality counts.
  `ActualUsage` gains `cacheReadAudioInputTokens` and
  `cacheReadImageInputTokens`, read from `cached_tokens_details` under
  `input_token_details` or `input_tokens_details`. Singular
  `output_token_details` audio and image counts are read too. A
  `cached_tokens` total of 0 with no split is that split: both counts are 0.
  A positive cached total without the split stays unpriced, and the derived
  figure matches `computeEstimate` with the same hints (ac-iikgzi).
- WaveSpeed Seedance 2 and 2.5 text-to-video and reference-to-video estimates
  with reference videos and no `duration` now price the output at the catalog's
  default 5 s, as WaveSpeed's free quotes do. They followed the references (at
  least 4 s), the published formula's fallback, which never fires, so a 3 s
  reference read 1 s short and a 7 s reference 2 s long (ac-hgtlgj).
- The xAI video entries price every resolution and the input images from recorded 1 s bills (`tests/integration/xai-imagine-billing.test.ts`, V2 to V9, 0.762 USD):
  - `grok-imagine-video`: 0.05 and 0.07 USD/s at 480p and 720p.
  - `grok-imagine-video-1.5` and its preview id: 0.08, 0.14 and 0.25 at 480p, 720p and 1080p.
  - `grok-imagine-video-1.5-lite`: 0.02, 0.03 and 0.14.

  The `extra` hook adds each input image once per request: `image` (or `image_file_id`) and each `reference_images` entry (or `reference_image_file_ids`), at 0.002 USD on `grok-imagine-video` and 0.01 on the 1.5 models. The image charge from a 1 s clip cannot tell per request from per second; fal's cards, which matched xAI on every cell checked, bill it per image. `inputImageCharge` now takes the list field names, so image edits and videos share it. The 720p floor warning is gone. A source-video request (an edit or extension) still prices at 480p with its floor warning, and 1080p on `grok-imagine-video` fails closed (ac-9jsawg).

- xAI Grok Imagine estimates match what xAI bills, from the `usage.cost_in_usd_ticks` of nine recorded calls (0.62 USD in total) in `tests/integration/xai-imagine-billing.test.ts`, which pins each bill to its estimate. An image edit adds each input image through the `extra` hook, once per request, whatever `n`, quality, output resolution or input size: 0.002 USD on `grok-imagine-image` and 0.01 USD on `grok-imagine-image-2.0`. `image_file_id` and `image_file_ids` count as `image` and `images`. `grok-imagine-image-2.0` selects on the served quality and on the resolution (default 1k), from the `pricing` grid of `GET /v1/image-generation-models`, read 2026-10-31: low 0.04, 0.05 and 0.06 USD and medium 0.06, 0.07 and 0.08 USD at 1k, 1.5k and 2k. `auto` serves low for a generation and medium for an edit. The medium floor warning is gone, and `quality: "high"`, which has no listed price, fails closed. The video entries select on `resolution` (default 480p). The page's figure is the 480p rate, and `grok-imagine-video-1.5` (and its preview id) bills 0.14 USD/s at 720p. No 720p rate is known for `grok-imagine-video` or `grok-imagine-video-1.5-lite`, so 720p keeps the 480p rate and warns that it is a floor. A request with a source video (an edit or extension keeps the source's resolution) warns the same way, and 1080p fails closed (ac-k7qv4n).

- `frontier("t2i")` and `frontier("i2i")` list OpenAI on every GPT Image
  row: `v1.images.generations` (t2i) and `v1.images.edits` (i2i) with model
  ids `gpt-image-2.5-sunburst`, `gpt-image-2.5-flare` and `gpt-image-2`, plus
  `gpt-image-1.5` on t2i. Each model page on developers.openai.com marks
  both calls supported (read 2026-10-31). The rows are `"unpriced"`, because
  `PRICING.openai` has no image rate yet (ac-57h4kb).
- `bytedance/seedance-2.5/us/text-to-video` and
  `bytedance/seedance-2.5/us/reference-to-video` price `draft: true` at
  480p, like the non-US 2.5 leaves, instead of at the requested resolution
  (`draftFlag`). `bytedance/seedance-2.5/us/image-to-video` stays dynamic
  (ac-8wmej3).
- `frontier("t2i")` maps GPT Image 1.5 (high), rank 9, to fal
  `gptImage1p5` with pricingKey `fal-ai/gpt-image-1.5`, beside the KIE
  `gpt-image/1.5-text-to-image` id. The fal leaf's endpoint-docs row named
  `api.fal.ai/v1`, whose path did not match the pricing key; it now names
  `fal.run` (ac-annrf9).
- `frontier()` lists the endpoints shipped since the 2026-10-22 capture.
  `i2i` maps Krea 3 (Ultra) to fal `krea.v3.edit`, so 8 of its 10 models are
  mapped (was 7). GPT Image 2 (high) adds fal `openai.gptImage2` on `t2i` and
  `openai.gptImage2.edit` on `i2i`, and Kling 3.0 Omni 1080p (Pro) on `v2v`
  adds fal `klingVideo.o3.pro.videoToVideo.edit` and
  `klingVideo.o3.pro.videoToVideo.reference`. MachGen `api.v0.generate` joins
  the GPT Image 2.5 Sunburst, GPT Image 2.5 Flare, GPT Image 2 and Nano Banana
  2.1 rows of both image types and the Nano Banana 2 row of `t2i`. `t2i` also
  lists xAI `v1.images.generations` (`grok-imagine-image-2.0`) and Google
  `v1.publishers.google.models.generateContent` (`gemini-3.1-flash-image`),
  both with pricingKey `"unpriced"` until the bundled tables have a rate
  (ac-0hjfmt).
- `frontier("i2v")` names the model on the xAI Grok Imagine Video 1.5 row:
  it is the shared `v1.videos.generations` call with `modelId`
  `grok-imagine-video-1.5`, as on `r2v`, instead of the
  `v1.videos.generations.imageToVideo` leaf with no model id. A
  `provider:modelId` id is now `xai:grok-imagine-video-1.5`. xAI lists the
  leaf's `grok-imagine-video-1.5-preview` as an alias of that id, and the
  price is unchanged at 0.08 USD/s (ac-dp27py).
- KIE declared-token estimates (`google/gemini-2-5-pro-tts` and
  `google/gemini-3-1-flash-tts`) reject NaN, negative, fractional and
  non-number `costHints` token counts. An invalid count fails closed with
  `usd: 0`, no rate in the breakdown, and a warning that the field must be a
  non-negative integer. A count of `0` still prices at the published rates
  (ac-wunvff).
- Published `.d.ts` files give every relative import an explicit `.js`
  extension, including the 10 inline `import("./x")` types and the two
  `pricing/` `from "../types"` clauses, so a `moduleResolution: node16` or
  `nodenext` consumer with `skipLibCheck: false` no longer gets TS2835 from
  them (ac-0su9ax).

- fal Seedance 2.5 prices 1080p at the billed $0.0234116 per 1000 tokens
  (0.0214 x 1.094) instead of the card's rounded "roughly $0.0234", for
  `bytedance/seedance-2.5/text-to-video`,
  `bytedance/seedance-2.5/reference-to-video` and
  `bytedance/seedance-2.5/draft/complete`. The first billed 1080p call, a 1:1
  4 s draft completion, billed 214.88895 units = 196.425 formula units x
  1.094 ($4.59862353); the old rate put it at $4.596345, 0.05% low. The US
  twins keep their card rate, since no US 1080p call is recorded
  (ac-i5zo6h).
- `resolveFalDynamicEstimate` sends fal's documented estimate body, one
  quantity per endpoint, instead of the request payload. fal answered the
  payload body with HTTP 400, so the resolver had never returned a number.
  `options.unitQuantity` prices billed units (for example a finished call's
  `x-fal-billable-units`) at fal's unit price with no warning, and
  `options.callQuantity` asks for fal's historical average per call, with a
  warning that it ignores the payload. With neither, the resolver makes no
  remote call and returns the local `usd: 0` with a warning naming both
  options. The cache key is now the endpoint, the estimate type and the
  quantity, and a `keyFor` result gets the estimate type and quantity
  appended. `FalEstimator` takes fal's documented request shape, which
  `fal.v1.models.pricing.estimate` still satisfies. The `computeEstimate`
  warning for a dynamic fal id now points at `x-fal-billable-units` and
  `unitQuantity` (ac-ytg1l1).
- Google Flow `omni-flash` estimates use the credits useapi.net lists as of
  2026-10-17, about half the earlier figures. At 720p, 4 / 6 / 8 / 10 s cost
  7 / 10 / 12 / 15 credits, down from 15 / 20 / 25 / 30, and a
  video-to-video edit (`referenceVideo_1`) costs 20, down from 40. An 8 s
  request on the default `pro` tier is now $0.24 instead of $0.50. A payload
  with `resolution: "360p"` uses the 360p credits: 4 / 5 / 6 / 7, and 10 for
  an edit. 720p stays the default; any other resolution fails the estimate
  with a "no rate for variant" warning, because upstream rejects it
  (ac-yvnmf4).
- KIE `qwen/image-to-image` estimates $0.02 per call from its live per-image
  rate (4 credits) instead of returning $0 with a "could not derive units"
  warning. KIE moved the model from per-megapixel to per-image billing after
  the 2026-09-11 pricing pull, and its schema has no size field.
- Fal per-megapixel estimates count a megapixel as 1024 x 1024 = 1,048,576
  pixels, the unit fal bills, instead of 1,000,000, so a 1024x1024 image is 1
  megapixel, not 2. `fal-ai/flux/dev`, `fal-ai/flux/schnell` and
  `fal-ai/qwen-image` still round each image up to a whole megapixel.
  `fal-ai/hunyuan-image/v3/instruct/edit` and `fal-ai/qwen-image-edit` publish
  no rounding rule, so they price only sizes that are a whole number of
  megapixels and warn for any other size.
- Fal per-megapixel estimates now resolve documented endpoint defaults
  explicitly and warn when no fixed default is published.
- Kling 3.0 video estimates select the sound rate when `multi_shots: true`
  promotes an omitted `sound` field.

## [0.1.0] - 2026-05-16

### Added

- Initial release.
