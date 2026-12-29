# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- `ai-music-api/speech` (Suno Speech) on createTask, from `https://docs.kie.ai/suno-api/generate-speech.md` and live `GET /api/v1/models/ai-music-api/speech/schema` read on 2026-12-28. Required camelCase `customMode` switches between two disjoint shapes: Simple (`false`) requires `prompt` (1–3,000 trimmed characters) and forbids Advanced fields; Advanced (`true`) requires `script` (1–5,000 trimmed characters), forbids `prompt`, and permits optional `tone` (0–1,000 trimmed characters), integer `variety` (`0`–`4`), case-insensitive `vocalGender` (`"f"`/`"m"`/`"F"`/`"M"`), and `backgroundMusic` (boolean). Both modes accept optional `input.model` (`V6_MINI` default, `V6`, `V6_WILD`, `V6_1`, `V6_1_WILD`, plus the open `SunoMusicModelAliasSchema` hatch). Strict input validation rejects mode mixing and snake_case music fields (`custom_mode`, `max_mode`) before transport. Stays enum-only (no `ai-music-api/*` alias hatch). Exports `SunoSpeechModelSchema`, `SunoSpeechVocalGenderSchema`, `SunoSpeechInputSchema`, `SunoSpeechRequestSchema`, `SunoSpeechTrackSchema`, `SunoSpeechTaskResultJsonSchema` and `SunoSpeech{Model,VocalGender,Input,ParsedInput,Request,RequestInput,ParsedRequest,Track,TaskResultJson}`. The recorded minimal call (`customMode: true`, `script: "Hello."`, default `V6_MINI`, no optional inputs) succeeded in 20 s with two MP3 tracks (14.4 s and 19.16 s) in both `resultJson.data[]` and `data.response.data[]` and billed 12 credits ($0.06); `ai-music-api/speech-bogus` answers with a free 422 (ac-3dxy1s).

- `bytedance/seed-audio-1-5-text-to-audio` (Seed Audio 1.5 Text to Audio, ByteDance) on createTask, from `https://docs.kie.ai/market/bytedance/seed-audio-1-5-text-to-audio.md` and live `GET /api/v1/models/bytedance/seed-audio-1-5-text-to-audio/schema` read on 2026-12-28. Required `prompt` (1–10,000 characters) must include the exact words to be spoken in quotes; optional `reference_audio_urls` (1–6 public http(s) MP3/WAV voice URLs) and `reference_image_url` (one public http(s) scene image URL) are mutually exclusive; optional `output_format` is `"mp3"` (default) or `"wav"`. Strict input validation refuses sibling-only fields (`video_url`, `audio_url`, `target_language`, even empty strings) and unquoted prompts before transport. Stays enum-only under `bytedance/` so the product-anchored `bytedance/seedance-*` alias remains narrow. Exports `BytedanceSeedAudio15OutputFormatSchema`, `BytedanceSeedAudio15MediaUrlSchema`, `BytedanceSeedAudio15TextToAudioInputSchema`, `BytedanceSeedAudio15TextToAudioRequestSchema`, `BytedanceSeedAudio15TextToAudioTaskResultJsonSchema` and `BytedanceSeedAudio15{OutputFormat,TextToAudioInput,TextToAudioParsedInput,TextToAudioRequest,TextToAudioRequestInput,TextToAudioParsedRequest,TextToAudioTaskResultJson}`. The recorded minimal call (`A narrator says: "Hello."`, no optional inputs) succeeded in 11 s with one MP3 in `resultUrls` (~0.49 s audio) and billed 0.22 credits ($0.0011); `bytedance/seed-audio-1-5-text-to-audio-bogus` answers with a free 422 (ac-9npd7z).

- Choose Suno v6.1-wild with `input.model: "V6_1_WILD"` on `ai-music-api/generate`. It accepts a MIDI reference in simple mode and supports a target duration and Max Mode in custom mode. The recorded 10 s request returned two tracks of 9.92 s and 9.6 s for 12 credits total (ac-kda36g).

- `SunoMusicModelSchema` and the model catalog now list `V6_1` for `ai-music-api/generate`. Suno v6.1 accepts one MIDI reference in simple mode. The recorded 10-second custom-mode instrumental request returned two tracks for 12 credits ($0.06) (ac-d1ymn4).

- `nvidia/nemotron-3-5-transcribe` (Nemotron 3.5 Transcribe, NVIDIA) on createTask, from `https://docs.kie.ai/market/nvidia/nemotron-3-5-transcribe.md` and live `GET /api/v1/models/nvidia/nemotron-3-5-transcribe/schema` read on 2026-12-28. Required public http(s) `audio_url` (MP3, WAV, M4A/AAC, FLAC, OGG/Opus, WEBM, MP4 or MOV; up to 60 min and 200 MB), plus optional `timestamps` (boolean, default `false`) and `target_language` (32 translation codes to/from English); the createTask guard refuses `timestamps: true` combined with `target_language` before the request is sent. Stays enum-only (single-sample vendor; no `nvidia/` alias hatch). Exports `NvidiaNemotron35TranscribeTargetLanguageSchema`, `NvidiaNemotron35TranscribeAudioUrlSchema`, `NvidiaNemotron35TranscribeInputSchema`, `NvidiaNemotron35TranscribeRequestSchema`, `NvidiaNemotron35TranscribeResultObjectSchema`, `NvidiaNemotron35TranscribeTaskResultJsonSchema` and `NvidiaNemotron35Transcribe{TargetLanguage,Input,ParsedInput,Request,RequestInput,ParsedRequest,ResultObject,TaskResultJson}`. The recorded minimal call (`dialog.mp3`, 5.95 s decoded, no optional inputs) succeeded in 1 s with `resultObject` (no `resultUrls`) and billed 0.03 credits ($0.00015) on completion; `nvidia/nemotron-3-5-transcribe-bogus` answers with a free 422 (ac-af0cra).

- `magi-2/reference-to-video` (MAGI-2, Sand.ai) on createTask, from the docs read on 2026-12-28, which the free `GET /api/v1/models/{model}/schema` matches. `prompt` (1–15,000 characters) is required, with at least one entry in `reference_image_urls` (up to 10), `reference_video_urls` (up to 5) or `reference_audio_urls` (up to 5): the createTask guard refuses a request with none before it is sent. `aspect_ratio` (`21:9`, `16:9`, `4:3`, `1:1`, `3:4`, `9:16`; default `16:9`), `duration`, `resolution`, `generate_audio` and `seed` are optional. Clip lengths (2–30 s each, 30 s in all per kind) are documented and not checked. `Magi2AspectRatioSchema`, `Magi2ReferenceToVideoInputSchema`, `Magi2ReferenceToVideoRequestSchema`, `Magi2AspectRatio` and `Magi2ReferenceToVideo{Input,ParsedInput,Request,RequestInput,ParsedRequest}` are exported. The recorded 4 s `9:16` clip from two images rendered in 148 s as 1080x1920 H.264 with stereo sound and billed 70.4 credits; an unknown id (`magi-2/reference-to-video-bogus`) gets a free 422 (ac-7jzhjm).

- Generate one image, edit an image or combine up to ten references with `muse/image-2-0` on `api.v1.jobs.createTask`. The exported `MuseImage20RequestSchema` and types cover prompts, case-sensitive `@ImageN` references, aspect ratios, 1K and 2K presets, exact pixel dimensions and WebP, PNG or JPEG output (ac-fmwtnw).

- `magi-2/image-to-video` (MAGI-2, Sand.ai) on createTask, from the docs read on 2026-12-27, which the free `GET /api/v1/models/{model}/schema` matches. `first_frame_url` and `prompt` (1–15,000 characters) are required; `last_frame_url`, `duration` (integer 4–30, default 5), `resolution` (`1080p` only), `generate_audio` (default `true`) and `seed` (0–2147483647) are optional. The id is listed on its own: no alias admits other MAGI ids. `Magi2ResolutionSchema`, `Magi2DurationSchema`, `Magi2ImageToVideoInputSchema`, `Magi2ImageToVideoRequestSchema`, `Magi2Resolution` and `Magi2ImageToVideo{Input,ParsedInput,Request,RequestInput,ParsedRequest}` are exported. The recorded 4 s clip from an 895x1120 first frame rendered in 146 s as 1248x1664 H.264 with stereo sound and billed 70.4 credits; an unknown id (`magi-2/image-to-video-bogus`) gets a free 422 (ac-q90ngj).

- Generate 3–45 s videos with sound using `kling-4.5-preview/text-to-video` on `api.v1.jobs.createTask`. The new `Kling45PreviewTextToVideoRequestSchema` and exported types cover the required prompt, six fixed aspect ratios plus `auto`, 480p and 1080p output, and 480p drafts. The guard checks mixed-language prompt limits and rejects 1080p drafts, media inputs and audio switches. The recorded 3 s vertical clip at 480p rendered in 139 s and billed 35.4 credits. (ac-lfrhsj).

- `kling-4.5-preview/reference-to-video` (Kling 4.5 Preview, KlingAI) on createTask, from the docs read on 2026-12-27, which the free `GET /api/v1/models/{model}/schema` matches. `prompt` (1–20,000 characters) and `image_urls` (1–9 public PNG/JPEG URLs, named `@image_1`…`@image_9` in array order; underscore required) are required; `aspect_ratio` (`16:9` default, `9:16`, `1:1`, `21:9`, `4:3`, `3:4`; no `auto`), `resolution` (`480p` or `1080p`), `duration` (integer 3–45) and `draft` (default `false`) are optional. KIE's own defaults are 1080p (480p for a draft) and, with no `duration`, the length the prompt states or 10 s (always 10 s when `draft` is `true`); the schema documents both and fills in neither. The guard refuses `draft: true` with `1080p`, `@image_N` tags past `image_urls`, missing `@image_1`…`@image_N` tags when `draft` is `true` (even for a single image) and undocumented fields before an OTP is spent. `Kling45PreviewAspectRatioSchema`, `Kling45PreviewReferenceToVideoInputSchema`, `Kling45PreviewReferenceToVideoRequestSchema`, `Kling45PreviewAspectRatio` and `Kling45PreviewReferenceToVideo{Input,ParsedInput,Request,RequestInput,ParsedRequest}` are exported. The recorded 3 s `480p` `9:16` clip from `soiPuddle` still + `danang` face rendered in 150 s as 480x848 H.264 with stereo sound and billed 35.4 credits; an unknown id (`kling-4.5-preview/reference-to-video-bogus`) gets a free 422 (ac-fl3ig6).

- `kling-4.5-preview/image-to-video` (Kling 4.5 Preview, KlingAI) on createTask, from the docs read on 2026-12-27, which the free `GET /api/v1/models/{model}/schema` matches. `first_frame_url` is the only required field; `last_frame_url`, `prompt` (up to 52,000 characters of English or 20,000 with none, a mixed prompt in proportion), `resolution` (`480p` or `1080p`), `duration` (integer 3-45) and `draft` (default `false`) are optional. KIE's own defaults are 1080p (480p for a draft) and, with no `duration`, the length the prompt states or 30 s; the schema documents both and fills in neither. The guard refuses `draft: true` with `1080p` and any undocumented field, `aspect_ratio` included, before an OTP is spent. A draft becomes a 1080p video through KIE's `kling-4.5-preview/draft-to-video`, which has no schema or price here yet. The Kling model alias now reads a `-preview` version (`kling-5.0-preview/...`) and no other suffix. `Kling45PreviewImageToVideoRequestSchema`, `Kling45PreviewImageToVideoInputSchema`, `Kling45PreviewResolutionSchema`, `Kling45PreviewDurationSchema`, `Kling45PreviewResolution` and `Kling45PreviewImageToVideo{Input,ParsedInput,Request,RequestInput,ParsedRequest}` are exported. The recorded 3 s `480p` clip from an 895x1120 first frame rendered in 122 s as 560x704 H.264 with stereo sound and billed 35.4 credits; an unknown id (`kling-4.5-preview/image-to-video-bogus`) gets a free 422 (ac-a6gs26).

- `bytedance/seedance-2-6-flash` (Seedance 2.6 Flash) on createTask, from the docs read on 2026-12-23. It takes the Seedance 2.6 fields, defaults and guard rules with up to 10 reference images, 5 videos and 5 audio clips, and `resolution` `720p` (default) or `1080p`. `Seedance26FlashInputSchema`, `Seedance26FlashRequestSchema` and `Seedance26Flash{Input,Request,RequestInput,ParsedRequest}` are exported. The recorded image-to-video call (`cat1.jpg` as `first_frame_url`, 4 s, 720p) rendered a 4.04 s 834x1112 clip in 663 s and billed 110 credits ($0.55). No call with a reference video, and none at 1080p, is recorded (ac-jeqzyh).

- `bytedance/seedance-2-6` (Seedance 2.6) on createTask, from the docs and the free `GET /api/v1/models/{model}/schema` read on 2026-12-23. It takes the Seedance 2.5 fields with a 20480-character prompt, `resolution` `720p` (default), `1080p` or `4k`, and no draft mode; `duration` is 4-30 (default 5) or -1. The guard refuses, before an OTP is spent: `last_frame_url` without `first_frame_url`; a frame together with any `reference_*_urls`; `omni_reference_task_type` without references; `edit` or `extend` without `reference_video_urls` or with a fixed `aspect_ratio`; `edit` with a `duration` other than -1; and a request with no prompt and no media. Unlike Seedance 2.5, a frame request may name an `aspect_ratio`. As on 2.5, the schema defaults `generate_audio` to `false`, but createTask sends the request as written, so an omitted field gets KIE's `true`. `Seedance26InputSchema`, `Seedance26RequestSchema` and `Seedance26{Input,Request,RequestInput,ParsedRequest}` are exported. The recorded image-to-video call (`cat1.jpg` as `first_frame_url`, 4 s, 720p) rendered a 4.04 s 834x1112 clip in 235 s and billed 266 credits ($1.33). No call with a reference video, and none at 1080p or 4k, is recorded (ac-pilgjw).

- `longcat/avatar-1-6` (LongCat Avatar 1.6, Meituan) on createTask, from `https://docs.kie.ai/market/longcat/avatar-1-6.md` and live `GET /api/v1/models/longcat/avatar-1-6/schema` read on 2026-12-20. Required `image_url` (one speaking subject, JPG/PNG/WEBP, up to 20 MB, >= 256 px per side) and `audio_url` (1-180 s, up to 50 MB; sets output length and soundtrack), plus optional `prompt` (up to 2,000 characters), `resolution` (`480p` or `720p`, default `720p`), `seed` (integer 0-2147483647) and `nsfw_checker` (boolean; KIE reviews every prompt and image regardless). Stays enum-only (single-sample vendor). Exports `LongcatAvatar16ResolutionSchema`, `LongcatAvatar16InputSchema`, `LongcatAvatar16RequestSchema`, `LongcatAvatar16TaskResultJsonSchema` and `LongcatAvatar16{Resolution,Input,ParsedInput,Request,RequestInput,ParsedRequest,TaskResultJson}`. The recorded minimal 480p task (`man.jpg` + 1.00 s speech slice of `dialog-16k-mono.wav`, no optional inputs) rendered a 1.00 s 608x640 25 fps MP4 in 43 s and billed 6 credits ($0.03) on completion; `longcat/avatar-1-6-bogus` answers with a free 422 (ac-3cztvh).

- `muse/video-2-0` (Muse Video 2.0, Meta) on createTask, from the docs read on 2026-12-18 and 2026-12-19, which the free `GET /api/v1/models/{model}/schema` matches. One model id covers four usages, chosen by the inputs: text to video (`prompt` only), image to video (`reference_images` plus a prompt that names `@Image1`, e.g. "use @Image1 as the first frame"), multimodal reference (up to 20 `reference_images`, 5 `reference_videos` and 5 `reference_audios`, named `@ImageN` / `@VideoN` / `@AudioN` from 1) and continuing a shot (`previous_video`). Each media item is a public http(s) URL or an object holding it (`image_url`, `video_url`, `audio_url`). `prompt` is required (1-32,000 characters, not blank); `ratio` defaults to `16:9` (also `9:16`, `1:1`, `4:3`, `3:4`, `21:9`, `auto`), `resolution` is `720p` only, `duration` is an integer from 4 to 30 or -1 (the model decides; default 10) and `nsfw_checker` is optional. The guard refuses `images`, `aspect_ratio` and `watermark`, which KIE answers with 422, and a prompt tag past the end of its list (for example `@Image2` with one image, or `@Video1` with only `previous_video`). `MuseVideo20RequestSchema`, `MuseVideo20InputSchema`, `MuseVideo20RatioSchema` and `MuseVideo20{Ratio,Input,ParsedInput,Request,RequestInput,ParsedRequest}` are exported. The recorded image-to-video task (`cat1.jpg` as `@Image1`, `duration: 4`, `ratio` omitted) rendered in 61 s and billed 24 credits for a 4.00 s 720x960 clip with sound: with `ratio` omitted it followed the image's 3:4, not the documented 16:9 (ac-zhzaxp).

- `pixverse-v7/reference-to-video` (PixVerse V7 "Video Fusion") on createTask, from the docs read on 2026-12-16, which the free `GET /api/v1/models/{model}/schema` matches. `prompt` (1-20,000 characters) is required and calls references by `@` plus their optional `ref_name`. `image_references` (up to 30 `{ image_url, ref_name }`), `video_references` (up to 5 `{ video_url, ref_name }`, 30 s in total) and `audio_references` (up to 5 `{ audio_url, ref_name }`, 30 s in total) are each optional, but the schema refuses a request with no image or video reference, and a `ref_name` used twice anywhere across the three lists, before an OTP is spent. `aspect_ratio` takes `auto` plus the eight text-to-video ratios (default `16:9`); `duration` (integer 3-60, default 10, not counting reference videos), `quality` (`480p`, `720p`, `1080p` default, `2k`) and `generate_audio_switch` (default `true`) match text-to-video. A recorded 3 s 480p request from `cat1.jpg` as one reference image, with nothing else optional, returned one 3 s 854x480 clip with audio in 38 s. An unknown id (`pixverse-v7/reference-to-video-bogus`) passes the PixVerse alias grammar unguarded and KIE answers it with a free 422. `PixverseV7ReferenceToVideoRequestSchema` and `PixverseV7ReferenceToVideo{Input,ParsedInput,Request,RequestInput,ParsedRequest}` are exported (ac-q4ait4).

- `pixverse-v7/image-to-video` (PixVerse V7) on createTask, from the docs read on 2026-12-16, which the free `GET /api/v1/models/{model}/schema` matches. `image_urls` (exactly one HTTP or HTTPS image) is the only required field; the output follows its aspect ratio, so the schema refuses `aspect_ratio` before an OTP is spent. `prompt` (up to 20,000 characters) is optional, and `duration` (integer 3-60, default 10), `quality` (`480p`, `720p`, `1080p` default, `2k`) and `generate_audio_switch` (default `true`) take the same values and defaults as text-to-video, which now shares those three field schemas. A recorded 3 s 480p request from `cat1.jpg` (768x1024) with no prompt returned one 3 s 540x720 clip with audio in 46 s. An unknown id (`pixverse-v7/image-to-video-bogus`) passes the PixVerse alias grammar unguarded and KIE answers it with a free 422. `PixverseV7ImageToVideoRequestSchema` and `PixverseV7ImageToVideo{Input,ParsedInput,Request,RequestInput,ParsedRequest}` are exported (ac-5hi8r0).

- `pixverse-v7/text-to-video` (PixVerse V7) on createTask, from the docs read on 2026-12-15, which the free `GET /api/v1/models/{model}/schema` matches. Only `prompt` (1-20,000 characters) is required. KIE documents a default for every other field: `aspect_ratio` `16:9` (also `4:3`, `3:2`, `21:9`, `1:1`, `9:16`, `3:4`, `2:3`), integer `duration` 10 (3 to 60 seconds), `quality` `1080p` (also `480p`, `720p` and `2k`, lowercase) and `generate_audio_switch` `true`; there is no `seed`. A recorded 3 s 480p request with nothing optional returned one 3 s 854x480 clip with audio in 37 s, so KIE applies the 16:9 and audio defaults itself. An unknown id (`pixverse-v7/text-to-video-bogus`) passes the PixVerse alias grammar unguarded and KIE answers it with a free 422. `PixverseV7TextToVideoRequestSchema`, `PixverseV7QualitySchema` and `PixverseV7TextToVideo{Input,ParsedInput,Request,RequestInput,ParsedRequest}` are exported (ac-qxzbd7).

- `gemini.post.v1.models.gemini4Neon.streamGenerateContent` (`POST https://api.kie.ai/gemini/v1/models/gemini-4-neon:streamGenerateContent`, `https://docs.kie.ai/market/gemini/gemini-4-neon`, read 2026-12-13). It is the native Gemini request shape of the 3.x Flash routes, with `thinkingConfig.thinkingLevel` widened to `low`, `medium`, `high` (the default) and `xhigh`; `minimal` is rejected. It returns parsed chunks for `text/event-stream` and the JSON body for `stream: false`. The new exports are `KieGemini4NeonStreamGenerateContentRequestSchema`, `KieGemini4Neon{ThinkingLevel,ThinkingConfig,GenerationConfig}Schema`, the matching types, `KieGemini4NeonStreamGenerateContent{Request,ParsedRequest,Chunk,Result}` and `KieGemini4NeonGenerateContentResponse`. The recorded `kie/gemini-4-neon-xhigh` call returned a thought-summary part (`thought: true`) before the answer without `includeThoughts`, reported thinking as `thoughtsTokenCount` (not `thinkingTokenCount`), and billed `credits_consumed: 0.03` for 32 input and 19 output tokens (ac-hdwswi).

- `post.anthropic.v1.messages` accepts `output_config`: `effort` (`KieAnthropicEffortSchema`: `low`, `medium`, `high`, `xhigh`, `max`; closed, nullable) and `format` (`KieAnthropicJsonOutputFormatSchema`: `{ type: "json_schema", schema }`, nullable), with the types `KieAnthropicOutputConfig`, `KieAnthropicEffort` and `KieAnthropicJsonOutputFormat`. It mirrors `@apicity/anthropic` `v1.messages`. The recording `kie/anthropic-messages-effort` (`claude-opus-5-5`, `thinking: { type: "adaptive" }`, `output_config: { effort: "low" }`) answered HTTP 200 `end_turn` for 0.02 credits (ac-y6evl8).

- `gemini4NeonOpenai.post.v1.chat.completions` (`POST https://api.kie.ai/gemini-4-neon-openai/v1/chat/completions`, `https://docs.kie.ai/market/gemini/gemini-4-neon-openai`, read 2026-12-13), sibling to `gemini4ArgonOpenai`. Exports `createGemini4NeonOpenaiProvider`, `KieGemini4NeonOpenaiChatCompletionsRequestSchema`, `KieGemini4NeonOpenaiReasoningEffortSchema` (`low` | `medium` | `high` | `xhigh`; rejects `"minimal"`), and all `KieGemini4NeonOpenai*` schemas and types. Backed by two recorded fixtures: the free invalid-key 401 fixture (`kie/gemini-4-neon-openai-chat-auth-error`) and one minimal paid turn (`kie/gemini-4-neon-openai-chat`, `stream: false`, `include_thoughts: false`, `reasoning_effort: "low"`), which returned `"pong"` with 41 prompt tokens, 33 completion tokens (31 reasoning), and `credits_consumed: 0.05` (ac-p4z5uy).

- `KIE_RESPONSES_MODELS` adds `gpt-6-3-astra` on `POST /codex/v1/responses` (`https://docs.kie.ai/market/chat/gpt-6-3-astra`, read 2026-12-13; requests send `gpt-6-3-astra` and responses report `gpt-6.3-astra`), and `KieResponsesReasoningEffortSchema` / `KieResponsesReasoningEffort` adds `"max"` (matching the docs and `GET /codex/v1/models` `supported_reasoning_levels`). Backed by the recorded `kie/gpt-6-3-astra-responses` fixture (`input: "ping"`, `effort: "low"`), which completed with `"pong"`, 3,482 input and 5 output tokens, and `credits_consumed: 1.68` (ac-3dl51i).

- `nano-banana-3-segment` (Nano Banana 3 Segment) on createTask, from the docs read on 2026-12-11 and re-read on 2026-12-12. It takes `image_url` (required: one public http(s) PNG or JPEG URL, up to 50 MB) and at least one of `objects` (1–6 non-blank descriptions of 1–200 characters) or `marked_image_url` (a same-size copy of `image_url` with a red box or circle marking the target; PNG or JPEG, up to 50 MB); when both are set, `objects` describes the marked objects. `placement` is `original` (default: source aspect ratio, object in place, transparent surroundings) or `centered` (centered, tightly cropped, redrawn cleanly), `resolution` is `1K` (default), `2K`, `4K` or `8K`, and `prompt` takes up to 500 characters of extra cutout instructions. `resultJson.resultUrls` holds one transparent PNG per item in `objects`, in the same order. A recorded 1K cutout of `cat1.jpg` (`objects: ["the cat"]`) returned one transparent PNG in 15 s and billed 4 credits at success. `NanoBanana3SegmentRequestSchema`, `NanoBanana3SegmentPlacementSchema`, `NanoBanana3SegmentPlacement` and `NanoBanana3Segment{Request,RequestInput,ParsedRequest}` are exported (ac-bgp4a9).

- `nano-banana-3-upscale` (Nano Banana 3 Upscale) on createTask, from the docs read on 2026-12-11. It takes `image_url` (required: exactly one public PNG or JPEG URL, up to 50 MB, each side 16 to 16,384 px, at most 8192x8192 pixels in total, aspect ratio between 1:8 and 8:1), `resolution` (`2K` by default, `4K` or `8K`; there is no `1K`) and `output_format` (`auto` by default, which returns a JPEG, `jpeg`, `png` or `webp`); there is no prompt. `resultJson.resultUrls` holds one upscaled image with the input's composition and aspect ratio; a recorded 2K upscale of a 768x1024 JPEG returned one 1536x2048 JPEG in 20 s. `NanoBanana3UpscaleRequestSchema`, `NanoBanana3UpscaleResolutionSchema` and `NanoBanana3UpscaleOutputFormatSchema` are exported (ac-b0zm89).

- `elevenlabs/text-to-speech-v4` (ElevenLabs Eleven v4) on createTask, from the docs read on 2026-12-11 and re-read on 2026-12-12, which the free `GET /api/v1/models/{model}/schema` matches. Reuses the shared `ElevenLabsTextToSpeechV4InputSchema` (`text` up to 10,000 characters and preset `voice` ID or name for one speaker, or `dialogue` segments across 10,000 characters where KIE ignores `text`, plus `stability`, `similarity_boost`, `language_code` across 94 codes, and optional `audio_effects`). Recorded requests returned one MP3 each, billed at submission: 100 characters cost exactly 1.12 credits (11.2 per 1,000), and 6 characters cost 0.11, the same ~10-character short-text floor seen on Eleven v4 Turbo. An unknown id (`elevenlabs/text-to-speech-v4-bogus`) passes the ElevenLabs alias grammar unguarded and KIE answers it with a free 422. `ElevenLabsTextToSpeechV4RequestSchema` and `ElevenLabsTextToSpeechV4{Request,RequestInput,ParsedRequest}` are exported (ac-fjh508).

- `elevenlabs/text-to-speech-v4-turbo` (ElevenLabs Eleven v4 Turbo) on createTask, from the docs read on 2026-12-11 and re-read on 2026-12-12, which the free `GET /api/v1/models/{model}/schema` matches. One speaker sends `text` (1-10,000 characters; inline audio tags such as `[laughs]` count) and `voice` (a preset voice ID such as `TX3LPaxmHKxFdv7VOQHJ`, or its name such as `Liam`); several speakers send `dialogue`, at least one `{ text, voice }` segment with 10,000 characters across all of them, and KIE then ignores `text`. The schema requires `text` and `voice` when there is no `dialogue`. `stability` and `similarity_boost` take 0-1 (defaults 0.5 and 0.75 on direct parsing), `language_code` one of 94 codes (omit it for automatic detection), and `audio_effects` the optional `filter_preset_id`, `background_noise_id`, `environment_id`, `distance` (0-1), `send_level` (0-1) and `pan` (-1 to 1). The input schema is shared with `elevenlabs/text-to-speech-v4`, whose docs are identical. Recorded requests returned one MP3 each in 6 s, billed at submission: 100 characters cost exactly 0.56 credits (5.6 per 1,000), and 6 characters cost 0.06, a floor on very short text. An unknown id such as `elevenlabs/text-to-speech-v4-turbo-bogus` passes the ElevenLabs alias grammar unguarded and KIE answers it with a free 422. `ElevenLabsTextToSpeechV4TurboRequestSchema`, `ElevenLabsTextToSpeechV4InputSchema`, `ElevenLabsTextToSpeechV4DialogueSegmentSchema`, `ElevenLabsTextToSpeechV4AudioEffectsSchema`, `ElevenLabsTextToSpeechV4LanguageCodeSchema`, `ElevenLabsTextToSpeechV4FilterPresetSchema`, `ElevenLabsTextToSpeechV4BackgroundNoiseSchema` and `ElevenLabsTextToSpeechV4EnvironmentSchema` are exported (ac-0mfy9j).

- `ai-music-api/generate` (Suno music generation) on createTask, from the docs read on 2026-12-11, where KIE moved Suno generation and listed the legacy `POST /api/v1/generate` versions V4 to V5_5 as discontinued (that call and `SunoGenerateRequestSchema` are unchanged). `input.model` takes `V6`, `V6_MINI` or `V6_WILD`, or a later Suno version id. `custom_mode`, `instrumental` and `input.model` are required, and the input is snake_case: `prompt`, `lyrics`, `style`, `title`, `negative_tags`, `vocal_gender`, `style_weight`, `weirdness_constraint`, `audio_weight`, `variety`, `persona_id`, `persona_model`, `duration` (10-360 s) and the `image_urls`, `video_urls`, `audio_urls` and `midi_urls` references. The schema refuses what the docs reject: custom mode without a `title`, or without any of `style`, `lyrics` or `negative_tags`; references in custom mode; `audio_weight` with `instrumental`; the custom-only fields, or a `prompt` over 3,000 characters, in simple mode; a simple-mode request with no prompt, style, lyrics or reference; and more than 10 style, lyrics and reference attachments together. A recorded 10-second V6 instrumental request returned two tracks (11.36 s and 13.2 s) and billed 12 credits at submission. `SunoMusicGenerateRequestSchema`, `SunoMusicGenerateInputSchema`, `SunoMusicModelSchema`, `SunoMusicModelAliasSchema` and `SunoMusicPersonaModelSchema` are exported (ac-y7xyvb).

- `nano-banana-3` (`NanoBanana3RequestSchema`) adds optional `video_url` (http(s) public YouTube link or MP4/MOV/WebM up to 100 MB and 10 minutes), optional `mask_url` (http(s) PNG up to 50 MB matching the first `image_input` image; refined to require 1–13 `image_input` images, `aspect_ratio: "auto"`, `background: "auto"`, and no `video_url`), and `output_format` (`auto` default, `png`, `jpeg`, `jpg`, `webp`, exported as `NanoBanana3OutputFormatSchema` / `NanoBanana3OutputFormat`). `nano-banana-3-layer-decomposition` (`NanoBanana3LayerDecompositionRequestSchema`) adds `aspect_ratio` (14 ratios or `auto` default), `num_layers` (integer 3–6 or `"auto"` default, exported as `NanoBanana3LayerDecompositionNumLayersSchema` / `NanoBanana3LayerDecompositionNumLayers`), and `layer_prompts` (3–6 non-blank strings of 1–500 characters; first for background, rest for element layers; refined so integer `num_layers` equals `layer_prompts.length`), matching KIE's docs re-read 2026-12-11 where all layers are PNG (`modelInputSchemas` and README updated) (ac-eakfa0).

- `nano-banana-3-layer-decomposition` (Nano Banana 3 Layer Decomposition) on createTask, from the docs read on 2026-12-09. It takes `image_url` (required: exactly one public PNG or JPEG URL, up to 50 MB), `prompt` (optional, up to 2,000 characters, names the elements to put on separate layers; without it every visual element gets its own layer) and `resolution` (`1K` by default, `2K`, `4K` or `8K`, per output layer). `resultJson.resultUrls` holds a background with the elements removed (usually a JPEG) and one transparent PNG per element; the model decides how many. A recorded 1K split of `cat1.jpg` returned five 864x1152 images and billed 20 credits at success. `NanoBanana3LayerDecompositionRequestSchema` is exported (ac-7cjr7s).

- `nano-banana-3` (Nano Banana 3) on createTask, from the docs read on 2026-12-09. One id covers text-to-image (`prompt` only, up to 20,000 characters) and image-to-image (`image_input`, up to 14 URLs: up to 10 object and 4 character images). It takes `aspect_ratio` (`1:1`, `2:3`, `3:2`, `1:4`, `4:1`, `3:4`, `4:3`, `4:5`, `5:4`, `1:8`, `8:1`, `9:16`, `16:9`, `21:9`, or `auto` by default), `resolution` (`1K` by default, `2K`, `4K` or `8K`) and `background` (`auto` by default, `transparent` for a PNG with an alpha channel, or `opaque`). There is no `output_format`: a non-transparent result is usually a JPEG. Each task returns one image. `NanoBanana3RequestSchema`, `NanoBanana3AspectRatioSchema`, `NanoBanana3ResolutionSchema` and `NanoBanana3BackgroundSchema` are exported (ac-xxcb9k).

- `happywan/video` (HappyWan Video) and `happywan/video-prime` (HappyWan Video Prime) on createTask, from the docs read on 2026-12-08. Both take the same input: `prompt` (up to 20,000 characters), `first_frame_url` / `last_frame_url`, `reference_image_urls` (up to 50), `reference_video_urls` and `reference_audio_urls` (up to 10 each), `reference_task_type` (`auto` by default, `reference`, `edit` or `extend`), `resolution` (`480P`, `720P` or `1080P` by default), `aspect_ratio` (`adaptive` by default), `duration` (-1 by default, or 2-45), `audio`, `output_format` (`mp4` or `mov`), `return_last_frame` and `nsfw_checker`. The schemas refuse the frame inputs combined with a reference list, `edit` or `extend` without `reference_video_urls` or with an aspect ratio other than `adaptive`, `edit` with a duration other than -1, and a request with neither a prompt nor any media. `HappyWanVideoInputSchema`, `HappyWanVideoRequestSchema`, `HappyWanVideoPrimeRequestSchema` and the `HappyWan*` enum schemas are exported (ac-6l0ej0).

- `kling-4.0/reference-to-video` and `kling-4.0/keyframe-to-video` accept `resolution: "4k"`, `dynamic_range` (`"sdr"` by default, or `"hdr"`, exported as `Kling40DynamicRangeSchema` and `Kling40DynamicRange`; `"hdr"` requires `resolution` `"1080p"` or `"4k"` and is refused at `"720p"`), and aspect ratios `"4:3"` and `"3:4"`. `kling-4.0/flash-reference-to-video` and `kling-4.0/flash-keyframe-to-video` also accept `"4:3"` and `"3:4"`, matching the KIE docs read 2026-11-21 (ac-91jg63).

- `ltx/2-5-pro-image-to-video` (LTX 2.5 Pro image-to-video) on createTask, from the docs as re-read on 2026-11-20: a required `image_url` (the first frame; no `aspect_ratio` field), a required `prompt` (1-5000 characters), and `resolution`, `fps`, `duration` and `seed` as on `ltx/2-5-pro-text-to-video`. `Ltx25ProImageToVideoInputSchema` and `Ltx25ProImageToVideoRequestSchema` are exported (ac-kevvtj).

- `ltx/2-5-pro-text-to-video` (LTX 2.5 Pro text-to-video) on createTask, from the docs as re-read on 2026-11-20: `prompt`, `fps`, `aspect_ratio` and `seed` as on `ltx/2-5-fast-text-to-video`, with `resolution` `720p` or `1080p` (default) and `duration` 6, 8 or 10 (default 10) at any frame rate. The Pro tier schemas `Ltx25ProResolutionSchema` and `Ltx25ProDurationSchema` are exported, with `Ltx25ProTextToVideoInputSchema` and `Ltx25ProTextToVideoRequestSchema` (ac-dwmekr).

- `ltx/2-5-fast-audio-to-video` (LTX 2.5 Fast audio-to-video) on createTask, from the docs as re-read on 2026-11-20: a required `audio_url` (kept as the soundtrack), an optional first-frame `image_url`, a required `prompt` (1-5000 characters), `resolution` and `fps` as on the other Fast models, an optional `seed`, and an optional `duration`: a number from 2 to 20, cut from the start of the audio, with at most 10 at 1440p or at 48 or 50 fps (refused otherwise). `Ltx25FastAudioToVideoInputSchema` and `Ltx25FastAudioToVideoRequestSchema` are exported (ac-ium3f4).

- `ltx/2-5-fast-image-to-video` (LTX 2.5 Fast image-to-video) on createTask, from the docs as re-read on 2026-11-20: a required `image_url` (the first frame; it sets the aspect ratio, so there is no `aspect_ratio` field), a required `prompt` (1-5000 characters), and `resolution`, `fps`, `duration` and `seed` as on `ltx/2-5-fast-text-to-video`, including the 6, 8 or 10 second limit at 1440p or at 48 or 50 fps. `Ltx25FastImageToVideoInputSchema` and `Ltx25FastImageToVideoRequestSchema` are exported (ac-ey3b9p).

- `ltx/2-5-fast-text-to-video` (LTX 2.5 Fast text-to-video) on createTask, from the docs as re-read on 2026-11-20: `prompt` (1-5000 characters, required), `resolution` (`720p`, `1080p` by default, `1440p`), `fps` (24 by default, 25, 48, 50), `duration` (6-20 seconds in steps of 2, 10 by default), `aspect_ratio` (`16:9` by default, `9:16`, `1:1`, `3:2`, `2:3`) and an optional `seed` (0-2147483647). A `duration` past 10 seconds at 1440p or at 48 or 50 fps is refused, as the docs allow only 6, 8 or 10 there. The LTX 2.5 family schemas `Ltx25FpsSchema`, `Ltx25AspectRatioSchema` and `Ltx25SeedSchema` are exported, with `Ltx25FastResolutionSchema`, `Ltx25FastDurationSchema`, `Ltx25FastTextToVideoInputSchema` and `Ltx25FastTextToVideoRequestSchema` (ac-ujmlmh).

- `grok-imagine/upscale` takes `resolution`, the upscale target: `720p` (default) or `1080p`, as the docs list it on 2026-11-19. The source is the resolution of the referenced `grok-imagine/text-to-video` or `image-to-video` task, which the request does not carry. `GrokVideoUpscaleResolutionSchema` is exported, and the descriptor lists the field (ac-xnzcl4).

- Added `gpt-image-2-6/economy-image-to-image` (GPT Image 2.6 image-to-image through KIE's economy channel, 1K only) with typed inputs: a 1-20000 character `prompt`, up to 16 optional `input_urls`, eight `aspect_ratio` values, `background`, and `output_format` `png` only. `aspect_ratio` is required, as on economy text-to-image, because KIE fails a task sent without it with a refunded failCode 500. A recorded edit of the cat fixture is included. `GptImage26EconomyImageToImageOutputFormatSchema` and `GptImage26EconomyImageToImageRequestSchema` are exported (ac-cqko9r).

- Added `gpt-image-2-6/economy-text-to-image` (GPT Image 2.6 through KIE's economy channel, 1K only) with typed inputs: a 1-20000 character `prompt`, eight `aspect_ratio` values, `background`, `output_format` `png` or `gif`, and the GIF-only `frame_count` and `frame_duration_ms` (`auto`, or an explicit value with gif). `aspect_ratio` is required, although KIE documents an `auto` default: a prompt-only task fails upstream with failCode 500 and a refund (three tasks on 2026-11-12 and one on 2026-11-19), while `prompt` plus `aspect_ratio` alone succeeded. The other fields keep their documented defaults. Two recordings are included, one with `aspect_ratio` alone and one with every default set. `GptImage26EconomyAspectRatioSchema`, `GptImage26EconomyOutputFormatSchema`, `GptImage26EconomyFrameCountSchema`, `GptImage26EconomyFrameDurationSchema` and `GptImage26EconomyTextToImageRequestSchema` are exported (ac-cqko9r).

- `seedream/5-lite-text-to-image` and `seedream/5-lite-image-to-image` take `quality` `ultra` (4K) and an optional `output_format` (`png`, `jpeg`), as the docs list them on 2026-11-19; `quality` stays required. The descriptors' `high` now reads 3K and their aspect-ratio default 16:9, matching the docs and the schemas (ac-bxpbil).

- `seedream/5-pro-text-to-image` and `seedream/5-pro-image-to-image` accept the aspect ratio `21:9`, as both docs pages list it on 2026-11-19; the default stays `1:1` (ac-51w0vl).

- Added `kling-4-0/long-image` (Kling 4.0 Long Image) with typed inputs: a required `prompt` and `skill`. `ecommerce` takes 1-3 required `image_urls` and a `length` (`short`, `medium`, `long`). `webpage` takes an optional `style_image` and `subject_image`. A field of the other skill is refused, as KIE answers it with 422. `resolution` is `1k` or `2k`. The input is strict, a recorded page is included, and the id is enum-only. `Kling40LongImageSkillSchema`, `Kling40LongImageLengthSchema`, `Kling40LongImageResolutionSchema`, `Kling40LongImageInputSchema` and `Kling40LongImageRequestSchema` are exported (ac-zakqnf).

- Added `google/gemini-omni-flash-1-2-extend` (Gemini Omni Flash 1.2 Extend) with typed inputs: a required `task_id` (a completed 1.2 or extend task, 360p or 720p, at most 15 s), a 1-20000 character `prompt`, a required integer `duration` of 3-10 added seconds, and up to 3 `image_urls`, plus a recorded extend. The id is enum-only like the other Omni ids. `GoogleGeminiOmniFlash12ExtendRequestSchema` is exported (ac-20k2yx).

- Added `kling-4-0/image` (Kling 4.0 Image, text-to-image and image-to-image) with typed inputs: a 1-20000 character `prompt`, up to 10 `image_urls` and `elements` together (each element with 2-4 `image_urls`, an optional `tag` and `description`, and a name that is not `image_N` or `object_N`), `resolution` `2k`/`4k`/`8k` (default `2k`), `aspect_ratio` (default `auto`), and `mode`: `default` takes `count` 1-9, while `series` requires `count` 2-10. The input is strict, and a recorded image is included. The id's dashed version keeps it enum-only, outside the Kling alias. `Kling40ImageModeSchema`, `Kling40ImageResolutionSchema`, `Kling40ImageAspectRatioSchema`, `Kling40ImageElementSchema`, `Kling40ImageInputSchema` and `Kling40ImageRequestSchema` are exported (ac-i4vebc).

- `bytedance/seedance-2-mini` takes `first_frame_url` and `last_frame_url` (an image URL or `asset://{assetId}`), per KIE's docs of 2026-11-19. A frame cannot be combined with a non-empty `reference_image_urls`, `reference_video_urls` or `reference_audio_urls` (ac-7cp4o7).

- `gpt-image-2-text-to-image` and `gpt-image-2-image-to-image` take an optional `background` (`transparent`, `opaque`, `auto`), which the docs of 2026-11-19 support at 1K only; a 2K or 4K request with `background` is refused. `gpt-image-2-image-to-image` gains the aspect ratios `2:1`, `1:2`, `3:1`, `1:3` and `9:21`, the sixteen text-to-image has. `GptImage2BackgroundSchema` and the `GptImage2Background` type are exported (ac-ftdouc).

- `grok-imagine-image-2-0/segment-map` takes a direct http(s) `image_url` in place of `task_id`, per KIE's docs of 2026-11-19 (`input` is oneOf the two): exactly one of them is required, and a recorded run on an uploaded photo billed 0 credits. `GrokImagineImage2SegmentMapInputSchema` is exported (ac-mtdgxe).

- `bytedance/seedance-2-5` accepts `resolution: "4k"` (3840x2160 at 16:9, H.265 (HEVC) 10-bit, per KIE's docs of 2026-11-19) and `omni_reference_task_type` (`auto`, `reference`, `edit`, `extend`) with the rules Seedance 2.5 Flash has: reference materials only, `edit` and `extend` need `reference_video_urls` and the `adaptive` aspect ratio, and `edit` needs `duration: -1`. Both models share the exported `Seedance25OmniReferenceTaskTypeSchema` (ac-vggwxn).

- Added `bytedance/seedance-2-5-flash` (Seedance 2.5 Flash) with typed inputs: the Seedance 2.5 fields at the Flash limits (a 20480-character prompt, 10 reference images, 5 videos, 5 audio clips, 480p or 720p, no draft, no `duration` default), `omni_reference_task_type` with its edit and extend rules, a prompt required for text-to-video, and a recorded clip. `Seedance25FlashInputSchema` and `Seedance25FlashRequestSchema` are exported.

- Added `video/upscale` (KIE Video Upscale, KIE's own video upscaler) with typed inputs: one required http(s) `video_url` and a `resolution` output box (`"1080P"`, `"2K"`, `"4K"`, uppercase, default `"2K"`), and a recorded upscale. `KieVideoUpscaleResolutionSchema` and `KieVideoUpscaleRequestSchema` are exported.

- Added `kie/image-upscale` (KIE Image Upscale, KIE's own upscaler) with typed inputs: one required http(s) `image_url` and an `upscale_factor` string enum (`"1"`, `"2"`, `"4"`, `"8"`, default `"2"`), and a recorded upscale. `KieImageUpscaleFactorSchema` and `KieImageUpscaleRequestSchema` are exported.

- Added `kling-4.0/flash-reference-to-video` (Kling 4.0 Flash reference-to-video) with typed inputs: Kling 4.0 reference materials under the Flash limits, an element `type` that must match its media, no standalone voices (strict input), and a recorded clip. `Kling40FlashElementSchema` and `Kling40FlashReferenceToVideoRequestSchema` are exported.

- Added `kling-4.0/flash-keyframe-to-video` (Kling 4.0 Flash keyframe-to-video) with typed inputs: a 1-8,000 character prompt, `duration` 3-20 (default 5), `resolution` 720p only, an optional `first_frame_url`, and `aspect_ratio` without auto; a strict input that rejects middle and last frames, and a recorded clip. `Kling40FlashDurationSchema`, `Kling40FlashResolutionSchema` and `Kling40FlashKeyframeToVideoRequestSchema` are exported.

- Added `minimax-h3/image-edit` (MiniMax H3 Image edit) with typed inputs: 1-16 required `image_urls` beside text-to-image's prompt, sizing, `seed`, `expand_prompt` and `output_format` fields and rules, and a recorded edit. It reuses the shared MiniMax H3 Image schemas, and `MiniMaxH3ImageEditRequestSchema` is exported.

- Added `minimax-h3/text-to-image` (MiniMax H3 Image text-to-image) with typed inputs: a 1-5,000 character prompt, the documented `resolution` tier and `aspect_ratio` or a custom `width` and `height` (never both, with the documented pixel and ratio bounds), `seed`, `expand_prompt` and `output_format`, and a recorded generation. The shared `MiniMaxH3ImagePromptSchema`, `MiniMaxH3ImageAspectRatioSchema`, `MiniMaxH3ImageResolutionSchema`, `MiniMaxH3ImageOutputFormatSchema`, `MiniMaxH3ImageSeedSchema`, `MiniMaxH3ImageDimensionSchema`, `MiniMaxH3TextToImageRequestSchema` and `MiniMaxH3ImageTaskResultJsonSchema` are exported.

- Added `seedream/5-5-layer-decomposition` (Seedream 5.5 layer decomposition) with typed inputs: one `image_url`, an optional `prompt` of up to 2,000 characters, the documented `size` (auto by default), `output_format`, `max_images` (2-100, default 30), `text_recognition` and `nsfw_checker` defaults, and a recorded decomposition. `Seedream55LayerDecompositionRequestSchema` is exported.

- Added `seedream/5-5-text-to-image` (Seedream 5.5 text-to-image) with typed inputs: a required `aspect_ratio` (eight ratios, no auto), the documented `size`, `output_format`, `background` and `nsfw_checker` defaults, a transparent background only with png, and a recorded generation. It reuses the shared Seedream 5.5 schemas, and `Seedream55TextToImageRequestSchema` is exported.

- Added `seedream/5-5-image-to-image` (Seedream 5.5 image-to-image) with typed inputs: 1-10 `image_urls`, the documented `aspect_ratio`, `size`, `output_format`, `background` and `nsfw_checker` defaults, a transparent background only with png, and a recorded edit. The shared `Seedream55SizeSchema`, `Seedream55OutputFormatSchema` and `Seedream55BackgroundSchema` are exported, and the Seedream model alias accepts kie's dashed minor version (`seedream/5-5-*`).

- Added `google/gemini-omni-flash-1-2` (Gemini Omni Flash 1.2) with typed inputs for its four modes: text with up to 6 reference images and 2 characters, first frame, first and last frame, and a video edit; an integer `duration` required except in a video edit, the documented `aspect_ratio` and `resolution` defaults, `seeds`, the frame exclusions and the 7-slot quota; and a recorded text-to-video. `GoogleGeminiOmniFlash12AspectRatioSchema` is exported for its `aspect_ratio` values.

- Added `gpt-image-2-6/flare-text-to-image` (GPT Image 2.6 Flare) with the Sunburst text-to-image model's typed inputs, defaults and format rules, since KIE documents the two identically, with a recorded generation.

- Added `gpt-image-2-6/flare-image-to-image` (GPT Image 2.6 Flare image-to-image) with the Sunburst image-to-image model's typed inputs, defaults and rules, since KIE documents the two identically, with a recorded edit.

- Added `gpt-image-2-6/sunburst-image-to-image` (GPT Image 2.6 Sunburst image-to-image) with typed inputs: 1-16 `input_urls`, an inpaint `mask_url` or a `markup` overlay (exclusive; no mask with gif or svg output), and the text-to-image model's enums, defaults and format rules, with a recorded edit.

- Added `gpt-image-2-6/sunburst-text-to-image` (GPT Image 2.6 Sunburst) with typed inputs: the documented enums and defaults for aspect ratio, resolution, quality, background, output format, planning complexity and moderation; the format rules for `output_compression` (jpeg, webp), the GIF fields `size`, `frame_count` and `frame_duration_ms`, and the `svg` object; an open `svg.model` author id; and a recorded generation. The GPT Image model alias accepts the 2.6 spelling (`gpt-image-2-6/<tier>-<task>`).

- `grok-imagine-video-1-5-preview` accepts `resolution: "1080p"` with exactly one `image_urls` entry, as KIE's docs now list it, with a recorded 1 s 1080p generation (8 credits). 480p and 720p still accept more than one image.

- `grok-imagine-video-1-5-preview` accepts `first_frame_url`, `last_frame_url`, `loop_url`, up to four `keyframes` (`url` plus `timestamp_s`, checked against `duration` and at least 1/3 s apart) and `enable_audio` (default `true`), with recorded generations for the frames and the loop. The keyframe and input shapes are exported as `GrokVideo15Keyframe` and `GrokVideo15PreviewInput`.

- Added `omnihuman-2-0` (OmniHuman 2.0) with typed inputs: one image in `image_urls`, `audio_url`, an optional `prompt` of up to 300 characters, and `enable_watermark`, which defaults to `true`. It also comes with `Omnihuman20TaskResultJsonSchema`, per-second pricing in whole output seconds, and a recorded generation.

- Added `pixverse-v6-max/text-to-video` and `pixverse-v6-max/image-to-video` (PixVerse V6 Max) with typed inputs, the documented enums and bounds, a one-image first frame for image-to-video that rejects `aspect_ratio`, `PixverseV6MaxTaskResultJsonSchema`, per-second pricing, and a recorded 1 s generation each. The PixVerse model alias accepts a tier after the version, such as `pixverse-v6-max/...`.

- Added `kling-4.0/reference-to-video` and `kling-4.0/keyframe-to-video` (Kling 4.0) with typed inputs, the documented material and frame limits, `Kling40TaskResultJsonSchema`, per-second pricing, and a recorded 3 s generation each.

- `codex.v1.responses` now enumerates `gpt-6-1-sol`. The id already validated
  through the versioned GPT alias. Responses report the model as
  `gpt-6.1-sol`. A recorded low-effort completion covers the id.
- `claude.v1.messages` now enumerates `claude-haiku-5-5`. The id already
  validated through the versioned Claude alias. A recorded short completion
  covers the id.

- Added `flux-3/klein-text-to-image` with typed inputs, resolution pricing, and a recorded image generation test.
- Added `flux-3/klein-edit-image` with reference images, resolution pricing, and a recorded cat fixture edit test.

- Added `MiniMaxH3ReferenceClipDurationMs`, the `minimax-h3/reference-to-video`
  reference media duration windows in milliseconds, exported from
  `@apicity/kie` and `@apicity/kie/zod` (ac-j3d6ki.2). Videos and audio each
  allow 2000-15000 ms per file and 15000 ms combined. Kie rejects a reference
  video outside the per-file window at submission, and a URL cannot be checked
  locally, so compare local media durations against it before submitting. The
  `reference_video_urls` and `reference_audio_urls` schema descriptions and
  `modelInputSchemas` metadata now state both windows; the audio window and
  the combined caps are documented upstream but not yet observed at runtime.

- Added `vidu-q4/reference-to-video` with image/audio references, aspect-ratio
  controls, per-second pricing, and an owned-assets recording.

- Added `vidu-q4/image-to-video` with duration, resolution and audio controls,
  per-second pricing, and an owned-image recording.

- Added `nano-banana-2-1` for text and reference image generation, with up
  to ten reference images, 1K/2K/4K pricing, and a recorded successful task.

- Added `google/gemini-3-8-flash-lite-tts` with the shared 3.8 voice and
  per-turn style inputs, local validation, and dedicated token pricing.

- Added `google/gemini-3-8-flash-tts` with 70 voices, per-turn style,
  typed validation, CLI metadata, and input/audio-output token pricing.

- Added `seedream/5-flash-layer-decomposition` with typed request metadata,
  local validation, and pricing for the three published output sizes.

- Added `seedream/5-flash-image-to-image` for editing with up to ten reference
  images, typed request metadata, local validation, and 1K/1.5K/2K pricing.

- Added `seedream/5-flash-text-to-image` with typed request metadata, local
  validation, and size-based pricing for 1K, 1.5K, and 2K images.

- `codex.v1.responses` now enumerates `gpt-6-astra`, `gpt-6-luna` and
  `gpt-6-sol` in its `model` enum, so `apicity describe` and the
  `KieResponsesModel` type autocomplete them. All three already validated
  through the versioned GPT alias, so no request that parsed before is
  rejected now. The endpoint's `apicity describe` output also carries a
  recorded `gpt-6-astra` example. Nothing needs migrating.

### Changed

- Update the README pricing note for `bytedance/seedance-2-6-flash` to reflect KIE's 20% off limited-time promotion (until 2027-01-31 24:00 UTC+8 / `2027-01-31T16:00:00Z`: 22 / 45.2 credits/s without video input and 13.2 / 27.2 credits/s with video input at 720p / 1080p, regular rates 27.5 / 56.5 and 16.5 / 34 afterwards); `@apicity/cost` follows all 14 updated ByteDance Seedance cells (`bytedance/v1-pro-*`, `bytedance/v1-pro-fast-image-to-video`, `bytedance/seedance-2-6-flash`). Request and response shapes are unchanged (ac-qkpmgo).

- Widen `happywan/video-prime` (`HappyWanVideoPrimeRequestSchema` and `modelInputSchemas["happywan/video-prime"]`) with the 4K tier documented on `https://docs.kie.ai/market/happywan/video-prime.md` (published 2026-12-17, re-read 2026-12-18): `resolution` adds `"4K"` (`480P`/`720P`/`1080P`/`4K`, default stays `"1080P"`), new `dynamic_range` (`"sdr"` default or `"hdr"`), and `aspect_ratio` adds `"UHD"` (16:9, 3840x2160) and `"DCI"` (17:9, 4096x2160). Refuses invalid combinations before a request leaves: `dynamic_range: "hdr"` below `4K`, `aspect_ratio: "UHD"` or `"DCI"` below `4K` or with `first_frame_url`/`last_frame_url`, and `output_format: "mov"` at `4K`. `happywan/video` (`HappyWanVideoRequestSchema`) is unchanged at `480P`/`720P`/`1080P` with no `dynamic_range` or `UHD`/`DCI`. Exports `HappyWanVideoPrimeResolutionSchema`, `HappyWanVideoPrimeDynamicRangeSchema`, `HappyWanVideoPrimeAspectRatioSchema`, `HappyWanVideoPrimeInputSchema`, and matching TypeScript types. Published 4K rates (priced in `@apicity/cost`): output 102 credits ($0.51)/s at 4K and 118 credits ($0.59)/s at 4K HDR; input reference video 62 credits ($0.31)/s at 4K and 4K HDR. Recorded one 2 s 4K SDR `mp4` task (`430511ff3de39bbe7eabf9cdd22ef21e`), which succeeded in 63 s and billed `creditsConsumed: 204` ($1.02) (ac-09hrg1).

- The chat model `gpt-5-6-luna` is billed by KIE at 20 / 120 / 2 / 25 credits per million input, output, cached-input and cache-write tokens since 2026-12-08, up from 11.2 / 67.2 / 1.12 / 14 (KIE's discount fell from 72% to 50%); `@apicity/cost` follows. The request and response shapes are unchanged (ac-6l0ej0).

- Widened input limits to the docs as re-read on 2026-11-19: `google/nano-banana` and `google/nano-banana-edit` `prompt` up to 20000 characters (was 5000); `kling-2.6/text-to-video` and `kling-2.6/image-to-video` `prompt` up to 2500 (was 1000); `kling/v2-5-turbo-image-to-video-pro` `negative_prompt` up to 2496 (was 500); `qwen2/text-to-image` `prompt` up to 5000 (was 800); `seedream/5-pro-text-to-image` and `seedream/5-pro-image-to-image` `prompt` up to 5000 (was 3000; minimum stays 3); `grok-imagine/image-to-image` `image_urls` takes 1-5 URLs (was exactly 1), so `GrokImageToImageRequestSchema`'s `image_urls` is now a `string[]` rather than a one-element tuple. The descriptors follow (ac-r04q6v).

- `bytedance/seedance-2-mini` `duration` takes -1 (automatic length; KIE bills the generated length) next to 4-15, as the docs define it on 2026-11-20. The default stays 5, and the descriptor lists `-1, 4-15` as its enum (ac-6n1pli).

- **Breaking:** `GrokImagineImage2ImageEditRequestSchema` (`grok-imagine-image-2-0/image-edit`) takes the contract KIE documents since 2026-11-19: a `prompt` (1-8,000 characters), a required `aspect_ratio` (`1:1`, `2:3`, `3:2`, `16:9`, `9:16`, `auto`) and 1-5 required `image_urls`. It no longer takes `task_id` or `mask_indexs`. KIE moved that form to `grok-imagine-image-2-0/segment-edit` and now answers it with 422 "image_urls is required". Migration: send the old body with `model: "grok-imagine-image-2-0/segment-edit"` (`mask_indexs` unchanged: the segment-map indexes, counted from 0), or pass image URLs to image-edit. `GrokImagineImage2ImageEditAspectRatioSchema` is exported (ac-sb6m5h).

- **Breaking:** `Seedance25RequestSchema` and `Seedance25InputSchema` now
  default `input.generate_audio` to `false`, not `true`, and the
  `modelInputSchemas["bytedance/seedance-2-5"]` descriptor says so. KIE's
  documented default is still `true`; every recorded seedance-2-5 run sent
  `false`, so the schema now follows them. Parsing now adds
  `generate_audio: false`, and `apicity describe` shows the new default.
  createTask still sends the request as written, so an omitted field still
  gets KIE's `true`: send `generate_audio: false` for a silent clip.
- **Breaking:** `GrokVideo15PreviewRequestSchema` and
  `GrokVideo15PreviewInputSchema` now default `input.nsfw_checker` to
  `false`, not `true`, and the
  `modelInputSchemas["grok-imagine-video-1-5-preview"]` description says so.
  KIE's docs and live model schema now say "Defaults to false" (read
  2026-10-25). Parsing now adds `nsfw_checker: false`, and `apicity describe`
  shows the new default. createTask still sends the request as written, so
  an omitted field gets KIE's own default. Pass `nsfw_checker: true` to keep
  KIE's content filter on.
- **Breaking:** `QwenTextToImageRequestSchema` and
  `modelInputSchemas["qwen/text-to-image"]` no longer default
  `input.image_size` to `square_hd`. KIE's docs and live model schema dropped
  that default ("Set this field explicitly", read 2026-10-16). The field stays
  optional with the same six presets, so parsing no longer adds it; set it
  explicitly.
- **Breaking:** The `gemini31Pro`, `gemini3Pro`, `gemini36FlashOpenai`,
  `gemini37FlashOpenai`, and `gemini38FlashOpenai` chat request schemas now
  follow KIE's current docs: `stream` defaults to `false`, and the
  undocumented `model` field is no longer declared. For `gemini31Pro` and
  `gemini3Pro`, `include_thoughts` defaults to `false` and `reasoning_effort`
  still defaults to `"high"`. For `gemini36FlashOpenai`,
  `gemini37FlashOpenai`, and `gemini38FlashOpenai`, `include_thoughts` and
  `reasoning_effort` have no default and are optional in the
  `...ChatCompletionsParsedRequest` types; treat them as possibly `undefined`.
  The provider still sends your payload unchanged. This changes
  `.schema.parse()` output, parsed types, and `apicity describe`. Migration:
  pass `stream: true` explicitly if you send parsed output and want
  server-sent events. Parsed types no longer type `model`.

- **Breaking:** paid endpoints (`post.api.v1.jobs.createTask`, the direct VEO
  and Suno rows, and the other `PAID_ENDPOINTS` rows) now dispatch when
  `createKie` is built without `paygate`. `paygate: { secret }` arms the OTP
  gate, whose behavior is unchanged. An OTP passed to a provider built without
  `paygate` throws `PayGateError` `paygate-not-configured`, and
  `paygate: { secret: "" }` still fails closed. Migration: if you relied on
  paid calls failing closed by default, pass `paygate: { secret }`.

### Removed

- **Breaking:** `VeoModel` now names only `veo3_lite`. `VeoGenerateRequestSchema` rejects `veo3` and `veo3_fast`, and `VeoExtendRequest` and its schema drop `fast` and `quality`. KIE retired these tiers on 2026-12-09. Use `veo3_lite` for generation and `lite` for extension. (ac-tyv0bv)

- **Breaking:** `post.api.v1.mj.generate` and `get.api.v1.mj.recordInfo`,
  because KIE withdrew Midjourney. On 2026-11-12 both docs pages
  (`mj-api/generate-mj-image` and `mj-api/get-mj-task-details`) and their
  `/old-model/` copies served the same soft 404 as a made-up page, Midjourney
  was absent from the 251 models of `GET /api/v1/models`, and the public price
  feed had no Midjourney row (none since at least 2026-09-11). KIE offers no
  replacement. Every `Mj*` schema and type goes with them:
  `MjGenerateRequestSchema`, `MjTaskTypeSchema`, `MjSpeedSchema`,
  `MjVersionSchema`, `MjAspectRatioSchema`, `MjMotionSchema`,
  `MjRecordInfoRequestSchema`, `MjRecordInfoResponseSchema`,
  `MjRecordInfoDataSchema`, `MjRecordInfoResultInfoSchema`,
  `MjRecordInfoSuccessFlagSchema`, and the `MjGenerateRequest`,
  `MjGenerateRequestInput`, `MjGenerateParsedRequest`, `MjTaskType`,
  `MjSpeed`, `MjVersion`, `MjAspectRatio` and `MjMotion` types. No call was
  billed to confirm it. This removal ships in 0.28.0 (ac-3b4swu).

- **Breaking:** `gemini25Pro.post.v1.chat.completions`,
  `gemini35FlashOpenai.post.v1.chat.completions`, and
  `gemini.post.v1.models.gemini35Flash.streamGenerateContent`, because KIE
  retired Gemini 2.5 Pro and Gemini 3.5 Flash. On 2026-11-05 a valid-key
  request with an empty `messages` or `contents` array answered HTTP 410
  "no longer available on Kie.ai" on all three. Each docs page says
  `deprecated: true`, the models are gone from the catalog and the pricing
  feed, and the product pages redirect. Nothing was billed. The
  `createGemini25ProProvider` and `createGemini35FlashOpenaiProvider`
  factories and every `KieGemini25Pro*` and `KieGemini35Flash*` schema and
  type go with them. Migration: use `gemini3Pro.post.v1.chat.completions`
  or `gemini38FlashOpenai.post.v1.chat.completions` for chat, and
  `gemini.post.v1.models.gemini36Flash.streamGenerateContent` (or 3.7 / 3.8)
  for the native stream. This removal ships in 0.27.0 (ac-62hbwl).

- **Breaking:** the `bytedance/seedance-1.5-pro` `createTask` model, because KIE
  retired Seedance 1.5 Pro. On 2026-11-05 a valid-key `createTask` with an empty
  prompt answered `code: 410` "has been retired upstream and is no longer
  available on Kie.ai", where live `bytedance/seedance-2` answered 422 for the
  missing prompt and a made-up model 422 "not supported". Nothing was billed. The
  feed rows and docs page are gone, and the product page redirects to Seedance
  2.5. ByteDance deprecated the model on 2026-09-15 and shuts it down on
  2026-11-11. Its `CREATE_TASK_GUARDS` and `modelInputSchemas` entries and every
  `Seedance15Pro*` schema and type go with it. The id still parses through the
  open Seedance alias, as any future Seedance id would, so a call reaches KIE and
  gets that 410. Migration: KIE suggests `bytedance/seedance-2-5`, and ByteDance
  names Seedance 2.0 Mini (`bytedance/seedance-2-mini`). Neither takes
  `input_urls`: 2.5 takes first and last frames or references, and Mini takes
  references. This removal ships in 0.27.0 (ac-x0qlnu).

- **Breaking:** `gemini25Flash.post.v1.chat.completions`,
  `gemini3Flash.post.v1.chat.completions` and
  `gemini.post.v1.models.gemini3FlashV1betamodels.streamGenerateContent`,
  because KIE retired Gemini 2.5 Flash and Gemini 3 Flash. On 2026-10-15 KIE
  answered a valid-key call to each with HTTP 200 and
  `{"code":422,"msg":"The channel is not supported","data":null}`, which the
  methods threw as `KieError` with status 422, and KIE no longer documents or
  prices the models. The `createGemini25FlashProvider` and
  `createGemini3FlashProvider` factories and every `KieGemini25Flash*` and
  `KieGemini3Flash*` schema and type, the `KieGemini3FlashV1betamodels*` ones
  included, go with them. Migration: move to a documented Gemini Flash
  endpoint, such as `gemini38FlashOpenai.post.v1.chat.completions` or
  `gemini.post.v1.models.gemini38Flash.streamGenerateContent`.

### Fixed

- Finished and failed requests now remove their abort listener from the caller's `AbortSignal` in `finally`, and leaving a stream early now closes the connection so the provider stops sending. Before, `attachAbortHandler` registered an anonymous listener that was never detached, so reusing one long-lived `AbortSignal` accumulated one listener and `AbortController` closure per call (ac-nr4d2c).

- Requests whose raw address path contains a `.` or `..` segment (including percent-encoded `%2e` / `%2E` forms) are now refused before `fetch` resolves them, so an id of `.` or `..` cannot move a call onto another resource (ac-pa5rn5).

- Pay gate: an OTP now covers everything the approved request sends. The request hash left out a member named `__proto__` and the value of a `Date` or a `URL` object, so two requests that differed only there shared one approval. A request that uses the same object twice is no longer refused as circular. The hash of plain JSON is unchanged (ac-clozuw).

- An error no longer quotes a credential that has a line break or NUL character inside, such as an API key read from a file with two lines. Node's `fetch` quotes such a header value, and this package copied its text. The request is now refused before `fetch` sees it, with an error that names the header only (ac-xe33p6).

- `SunoMusicGenerateInputSchema` (`ai-music-api/generate`) accepts optional `max_mode`. KIE documents it as custom-mode only, so simple mode refuses it, and bills it at double the 12-credit base (24 credits, $0.12) as of 2026-12-14. A request that omits it still validates and still estimates at 12 credits. (ac-3ks7cb)

- `post.api.v1.veo.extend` accepts `model: "lite"` (`VeoExtendRequestSchema`, `VeoExtendRequest`), the only extension tier KIE still serves. KIE retired `fast` and `quality` on 2026-12-09 and answers them with code 505 "fast and quality are no longer available. Please use lite."; on generate it retired `veo3` and `veo3_fast` the same day and serves only `veo3_lite`. The `model` descriptions on both schemas, the `VeoModel` and `VeoExtendRequest` JSDoc and the README notes on both endpoints record the retirement. The retired values stay accepted so existing callers keep validating. (ac-50eo2h)

- `GrokImagineImage2SegmentEditRequestSchema` (`grok-imagine-image-2-0/segment-edit`) accepts mask index 0: `mask_indexs` items take a minimum of 0, as the docs read on 2026-11-19 say ("0-based"), so the segment-map `index` values pass unchanged. A recorded edit sent `[0]` (the "white cat") and KIE applied it. The descriptor and README now count the indexes from 0 (ac-4asuok).

- Published `.d.ts` files give every relative import an explicit `.js`
  extension, including the 36 inline `import("./x")` types, so a
  `moduleResolution: node16` or `nodenext` consumer with `skipLibCheck: false`
  no longer gets TS2835 from them (ac-0su9ax).

- Qwen2 image-edit seed validation and discovery metadata now follow KIE's
  published integer contract. This narrows caller-visible validation: replace
  fractional seed values with an integer or omit `seed` before upgrading.
- Seedance 2 Mini reference media and Qwen2 image-edit media fields accept
  pre-upload asset identifiers as plain strings.
- Generated documentation clarifies that pre-upload identifiers must be
  replaced with publicly reachable URLs before creating a KIE task.

## [0.1.0] - 2026-05-16

### Added

- Initial release.
