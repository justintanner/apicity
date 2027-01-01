# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Add `run.alibaba.qwenImage3p5.textToImage` (`POST https://fal.run/alibaba/qwen-image-3.5/text-to-image`) for Alibaba Qwen Image 3.5 text-to-image, a leaf under the existing `run.alibaba.qwenImage3p5` namespace (`FalAlibabaQwenImage3p5TextToImageRequestSchema`, `FalAlibabaQwenImage3p5TextToImageParams`, `FalAlibabaQwenImage3p5TextToImageRequest`, `FalAlibabaQwenImage3p5TextToImageRequestInput`, `FalAlibabaQwenImage3p5TextToImageParsedRequest`, and `FalAlibabaQwenImage3p5TextToImageResponse`, reusing `FalAlibabaQwenImage3p5ImageSizeSchema`). Accepts `prompt` (1–5,000 characters), optional `image_size` (6 presets or `{ width, height }` in 512x512–2048x2048, aspect ratio 1:8–8:1, default `square_hd`, or `null` for automatic sizing), `enable_prompt_expansion`, `prompt_expansion_mode` (`agent` | `direct`), `enable_thinking`, `background` (`auto` | `transparent`, requiring `png` or `webp`), `seed` (0–2147483647), `enable_safety_checker`, `sync_mode`, `num_images` (1–6), and `output_format` (`png` | `jpeg` | `webp`). Fields match the live queue OpenAPI read 2026-12-31 with zero schema drift, recorded with free 404 queue-status and 422 `output_format` fixtures plus a vertical `portrait_16_9` Apicity sales creative (ac-hcqqdz).

- Add `run.alibaba.qwenImage3p5.edit` (`POST https://fal.run/alibaba/qwen-image-3.5/edit`) for Alibaba Qwen Image 3.5 image editing, declaring the shared `run.alibaba.qwenImage3p5` namespace beside `qwenImage3` (`FalRunAlibabaQwenImage3p5Namespace`, `FalAlibabaQwenImage3p5ImageSizeSchema`, `FalAlibabaQwenImage3p5EditRequestSchema`, `FalAlibabaQwenImage3p5EditParams`, `FalAlibabaQwenImage3p5EditRequest`, `FalAlibabaQwenImage3p5EditRequestInput`, `FalAlibabaQwenImage3p5EditParsedRequest`, and `FalAlibabaQwenImage3p5EditResponse`). Accepts `prompt` (1–5,000 characters), 1–10 `image_urls`, optional `image_size` (6 presets or `{ width, height }` in 512x512–2048x2048, aspect ratio 1:8–8:1), `enable_prompt_expansion`, `prompt_expansion_mode` (`agent` | `direct`), `enable_thinking`, `background` (`auto` | `transparent`, requiring `png` or `webp`), `seed` (0–2147483647), `enable_safety_checker`, `sync_mode`, `num_images` (1–6), `output_format` (`png` | `jpeg` | `webp`), and `consistent_edit` (cannot be combined with `transparent`). Fields match the live queue OpenAPI read 2026-12-31 with zero schema drift, recorded with free 404 queue-status and 422 `output_format` fixtures plus a 2-image `portrait_4_3` street-scene edit (ac-rz6fea).

- Add `run.google.lyria4` (`POST https://fal.run/google/lyria-4`) for Google Lyria 4 music, a leaf beside `lyria3p5` (`FalGoogleLyria4RequestSchema`, `FalGoogleLyria4Request`, `FalGoogleLyria4RequestInput`, `FalGoogleLyria4ParsedRequest` and `FalGoogleLyria4Response`). It takes `prompt` (1–5,000 characters), `output_format` (`mp3` | `wav`, default `mp3`) and `enable_safety_checker` (default `true`), and returns `audio` with optional `lyrics`. Unlike `lyria3p5` it has no `negative_prompt` or `image_url`. Fields follow the live queue OpenAPI read 2026-12-30, and free 422 probes confirmed the bounds and the enum (ac-0esd9g).

- Add multi-turn edits to `run.openai.gptImage2p6.flare.edit` and `run.openai.gptImage2p6.sunburst.edit`. Set `return_edit_state: true` for one PNG, JPEG or WebP output without a mask or markup. To continue, send the latest `encrypted_edit_state` unchanged, with its image first in `image_urls` and at most one more reference image. A `null` state means the image is valid but the edit cannot continue. Continued edits use more input tokens (ac-6jq02e).

- Add `run.mureka.v9p6.generate.instrumental` (`POST https://fal.run/mureka/v9.6/generate/instrumental`) for Mureka V9.6 instrumentals, a leaf beside `song` (`FalMurekaV9p6GenerateInstrumentalRequestSchema`, `FalMurekaV9p6GenerateInstrumentalRequest`, `FalMurekaV9p6GenerateInstrumentalRequestInput`, `FalMurekaV9p6GenerateInstrumentalParsedRequest` and `FalMurekaV9p6GenerateInstrumentalResponse`). The route has no `model` field; the rest follows `run.mureka.api.generate.instrumental`: exactly one of `prompt` (up to 1,024 characters) or `instrumental_id`, `num_outputs` (1–3), `output_format` (`mp3` | `wav` | `flac`), `enable_safety_checker` and `duration` (120–300 s, not with `instrumental_id`). Fields follow the live queue OpenAPI read 2026-12-28, and free 422 probes confirmed the bounds and enums (ac-5cvfuf).

- Add `run.mureka.v9p6.generate.song` (`POST https://fal.run/mureka/v9.6/generate/song`) for Mureka V9.6 songs, in a new `run.mureka.v9p6` namespace (`FalMurekaV9p6GenerateSongRequestSchema`, `FalMurekaV9p6GenerateSongRequest`, `FalMurekaV9p6GenerateSongRequestInput`, `FalMurekaV9p6GenerateSongParsedRequest`, `FalMurekaV9p6GenerateSongResponse`, `FalRunMurekaV9p6Namespace` and `FalRunMurekaV9p6GenerateNamespace`). The route has no `model` field; the rest follows `run.mureka.api.generate.song`, except that an empty `styles` list is accepted and `prompt` is limited to 1,024 characters when `lyrics` is present (2,000 without). Fields follow the live queue OpenAPI read 2026-12-28, and free 422 probes confirmed the bounds and enums (ac-x1571b).

- Add `run.kling.v4p5Preview.imageToVideo` (`POST https://fal.run/kling/v4.5-preview/image-to-video`) for Kling 4.5 Preview image-to-video, a leaf beside `referenceToVideo` and `textToVideo` (`FalKlingV4p5PreviewImageToVideoRequestSchema`, `FalKlingV4p5PreviewImageToVideoRequest`, `FalKlingV4p5PreviewImageToVideoRequestInput`, `FalKlingV4p5PreviewImageToVideoParsedRequest` and `FalKlingV4p5PreviewImageToVideoResponse`). From the live queue OpenAPI read 2026-12-25: optional `prompt` (up to 52,000 characters, required with `end_image_url`), `start_image_url` and `end_image_url` (HTTP(S) URLs or data URIs), `duration` (integer 3–45 or `null`, default `10`), `resolution` (`480p` Draft Mode | `1080p`, default `1080p`) and `enable_safety_checker` (default `true`). There is no `aspect_ratio`. Free 422 probes confirmed the bounds, the URL rule and the enum. The recorded 3 s `480p` call returned an MP4 with `draft_id` and `draft_expires_at` (ac-9i8n1y).

- Add `run.kling.v4p5Preview.textToVideo` (`POST https://fal.run/kling/v4.5-preview/text-to-video`) for Kling 4.5 Preview text-to-video, a leaf beside `referenceToVideo` (`FalKlingV4p5PreviewTextToVideoRequestSchema`, `FalKlingV4p5PreviewTextToVideoRequest`, `FalKlingV4p5PreviewTextToVideoRequestInput`, `FalKlingV4p5PreviewTextToVideoParsedRequest` and `FalKlingV4p5PreviewTextToVideoResponse`). From the live queue OpenAPI read 2026-12-25: required `prompt` (up to 52,000 characters), optional `duration` (integer 3–45 or `null`, default `10`), `resolution` (`480p` Draft Mode | `1080p`, default `1080p`), `aspect_ratio` (`auto` | `16:9` | `9:16` | `1:1` | `4:3` | `3:4` | `21:9`, default `16:9`) and `enable_safety_checker` (default `true`). Free 422 probes confirmed the bounds and enums. The recorded 3 s `480p` call returned an MP4 with `draft_id` and `draft_expires_at` (ac-p31ire).

- Add the first WebSocket endpoint on `@apicity/fal`: `ws.microsoft.maiTranscribe2Streaming.realtime` (`WS wss://fal.run/microsoft/mai-transcribe-2-streaming/realtime`) for Microsoft MAI-Transcribe-2-Streaming live speech-to-text, together with the `@apicity/fal/realtime` subpath (`connectFalMaiTranscribe2StreamingRealtime`, `falMaiTranscribe2StreamingRealtimeURL`, `ws` dependency at `^8.23.0` lazy-loaded from the main entry, zero-dependency MessagePack framing in `src/msgpack.ts`), `FalMicrosoftMaiTranscribe2StreamingRealtimeEventSchema`, and all `FalMaiTranscribe2StreamingRealtime*` / `FalWs*Namespace` types. Authenticates server-side with `Authorization: Key <apiKey>`, encodes outgoing client events (`session.update`, `input_audio_buffer.append` via `sendAudio()`, `input_audio_buffer.commit` via `commit()`) as binary MessagePack frames, decodes binary MessagePack and JSON text server events for `onEvent`, skips `x-fal-message` runner metadata, and reports gateway `status: "error"` + close `1008` and `x-fal-error` frames via `onError` as `FalError`. Offline replay transcripts from a real 5.95 s `dialog-16k-mono.wav` capture and a free bad-auth probe run against a local `WebSocketServer` (ac-ywetz2).

- Add `run.kling.v4p5Preview.referenceToVideo` (`POST https://fal.run/kling/v4.5-preview/reference-to-video`) for Kling 4.5 Preview reference-to-video, adding `v4p5Preview` under `kling` (`FalRunKlingV4p5PreviewNamespace`, `FalKlingV4p5PreviewReferenceToVideoRequestSchema`, `FalKlingV4p5PreviewReferenceToVideoRequest`, `FalKlingV4p5PreviewReferenceToVideoRequestInput`, `FalKlingV4p5PreviewReferenceToVideoParsedRequest`, and `FalKlingV4p5PreviewReferenceToVideoResponse`). From the live queue OpenAPI read 2026-12-23: required `prompt` (1–52,000 characters referencing `@Image1`..`@Image9`) and `image_urls` (1–9 valid HTTPS URLs or Data URIs), optional `duration` (integer 3–45 or `null`, default `10`), `resolution` (`480p` Draft Mode | `1080p`, default `1080p`), `aspect_ratio` (`auto` | `16:9` | `9:16` | `1:1` | `4:3` | `3:4` | `21:9`, default `auto`), and `enable_safety_checker` (default `true`). Free 422 probes confirmed required fields, bounds, enums, URL validation, and nullable `duration`. The recorded 3 s `480p` Draft Mode call from `cat1.jpg` returned an MP4 with `draft_id` and `draft_expires_at` alongside a free 404 queue-status fixture for a bogus request id (ac-t11wnc).

- Add `run.microsoft.maiTranscribe2.speechToText` (`POST https://fal.run/microsoft/mai-transcribe-2/speech-to-text`) for Microsoft MAI-Transcribe-2 speech-to-text, adding `maiTranscribe2` under `microsoft` (`FalRunMicrosoftMaiTranscribe2Namespace`, `FalMicrosoftMaiTranscribe2SpeechToTextRequestSchema`, `FalMicrosoftMaiTranscribe2SpeechToTextRequest`, `FalMicrosoftMaiTranscribe2SpeechToTextRequestInput`, `FalMicrosoftMaiTranscribe2SpeechToTextParsedRequest`, `FalMicrosoftMaiTranscribe2SpeechToTextResponse`, `FalMicrosoftMaiTranscribe2Segment`, and `FalMicrosoftMaiTranscribe2Word`). From the live OpenAPI read 2026-12-23: required `audio_url`, optional nullable `language` (60 ISO 639 codes), `diarize` (default `false`), `timestamps` (`none` | `segment` | `word`, default `segment`), `transcription_style` (`verbatim` | `clean`, default `verbatim`), and `keyterms` (up to 200 strings, default `[]`). Free 422 probes confirmed every enum, required field, nullability, and the 200-item `keyterms` cap. The recorded 5.95 s `dialog.mp3` call returned the full transcript and segment timings alongside a free 404 queue-status fixture for a bogus request id (ac-uoee72).

- Add `run.bytedance.seedance2p6.flash.textToVideo` (`POST https://fal.run/bytedance/seedance-2.6/flash/text-to-video`) for ByteDance Seedance 2.6 Flash text-to-video (`FalBytedanceSeedance2p6FlashTextToVideoRequestSchema`, `FalBytedanceSeedance2p6FlashTextToVideoRequest`, `FalBytedanceSeedance2p6FlashTextToVideoRequestInput`, `FalBytedanceSeedance2p6FlashTextToVideoParsedRequest` and `FalBytedanceSeedance2p6FlashTextToVideoResponse`). From the live OpenAPI read 2026-12-23, it takes the fields of 2.6 text-to-video with `resolution` `720p` (default) or `1080p`; there is no `4k` and no `seed`. The recorded 4 s 720p 16:9 call returned an MP4 after 87 s (ac-fzfdnj).

- Add `run.bytedance.seedance2p6.flash.referenceToVideo` (`POST https://fal.run/bytedance/seedance-2.6/flash/reference-to-video`) for ByteDance Seedance 2.6 Flash reference-to-video (`FalBytedanceSeedance2p6FlashReferenceToVideoRequestSchema`, `FalBytedanceSeedance2p6FlashReferenceToVideoRequest`, `FalBytedanceSeedance2p6FlashReferenceToVideoRequestInput`, `FalBytedanceSeedance2p6FlashReferenceToVideoParsedRequest` and `FalBytedanceSeedance2p6FlashReferenceToVideoResponse`). From the live OpenAPI read 2026-12-23, it takes the fields of 2.6 reference-to-video with up to 10 `image_urls`, 5 `video_urls` and 5 `audio_urls`, and `resolution` `720p` (default) or `1080p`. `task` `"editing"` modifies a clip in `video_urls` and `"extension"` continues one. The recorded 4 s 720p 16:9 call on one image returned an MP4 after 415 s (ac-e9079l).

- Add `run.bytedance.seedance2p6.flash.imageToVideo` (`POST https://fal.run/bytedance/seedance-2.6/flash/image-to-video`) for ByteDance Seedance 2.6 Flash image-to-video (`FalBytedanceSeedance2p6FlashImageToVideoRequestSchema`, `FalBytedanceSeedance2p6FlashImageToVideoRequest`, `FalBytedanceSeedance2p6FlashImageToVideoRequestInput`, `FalBytedanceSeedance2p6FlashImageToVideoParsedRequest`, `FalBytedanceSeedance2p6FlashImageToVideoResponse` and `FalRunBytedanceSeedance2p6FlashNamespace`). From the live OpenAPI read 2026-12-23, it takes the fields of 2.6 image-to-video with `resolution` `720p` (default) or `1080p`; there is no `4k`. The recorded 4 s 720p call returned an MP4 after 78 s (ac-duwzh8).

- Add `run.bytedance.seedance2p6.textToVideo` (`POST https://fal.run/bytedance/seedance-2.6/text-to-video`) for ByteDance Seedance 2.6 text-to-video (`FalBytedanceSeedance2p6TextToVideoRequestSchema`, `FalBytedanceSeedance2p6TextToVideoRequest`, `FalBytedanceSeedance2p6TextToVideoRequestInput`, `FalBytedanceSeedance2p6TextToVideoParsedRequest` and `FalBytedanceSeedance2p6TextToVideoResponse`). From the live OpenAPI read 2026-12-23: required `prompt`; `resolution` `720p` (default), `1080p` or `4k`; `duration` `"4"` to `"30"` or `"auto"` (default); `aspect_ratio` and the output options of 2.6 reference-to-video. fal takes no `seed` here, though the response returns one. The recorded 4 s 720p 16:9 call returned an MP4 after 314 s (ac-7a7ec3).

- Add `run.bytedance.seedance2p6.referenceToVideo` (`POST https://fal.run/bytedance/seedance-2.6/reference-to-video`) for ByteDance Seedance 2.6 reference-to-video, video editing and video extension (`FalBytedanceSeedance2p6ReferenceToVideoRequestSchema`, `FalBytedanceSeedance2p6ReferenceToVideoRequest`, `FalBytedanceSeedance2p6ReferenceToVideoRequestInput`, `FalBytedanceSeedance2p6ReferenceToVideoParsedRequest` and `FalBytedanceSeedance2p6ReferenceToVideoResponse`). From the live OpenAPI read 2026-12-23: `task` `reference` (default), `editing` (fal sets aspect ratio and duration to auto), `extension` (fal sets aspect ratio to auto) or `auto`; `image_urls` (up to 30), `video_urls` (up to 10, 30.2 s together) and `audio_urls` (up to 10); `resolution` `720p` (default), `1080p` or `4k`; `duration` `"4"` to `"30"` or `"auto"` (default); `aspect_ratio`, `seed` and the output options of 2.6 image-to-video. The recorded 4 s 720p 16:9 call with `cat1.jpg` returned an MP4 after 220 s (ac-p9n619).

- Add `run.bytedance.seedance2p6.imageToVideo` (`POST https://fal.run/bytedance/seedance-2.6/image-to-video`) for ByteDance Seedance 2.6 image-to-video, adding `seedance2p6` under `bytedance` (`FalRunBytedanceSeedance2p6Namespace`, `FalBytedanceSeedance2p6ImageToVideoRequestSchema`, `FalBytedanceSeedance2p6ImageToVideoRequest`, `FalBytedanceSeedance2p6ImageToVideoRequestInput`, `FalBytedanceSeedance2p6ImageToVideoParsedRequest` and `FalBytedanceSeedance2p6ImageToVideoResponse`). From the live OpenAPI read 2026-12-23: a required `image_url`, optional nullable `prompt` and `end_image_url`, `resolution` `720p` (default), `1080p` or `4k` (no `480p`), `duration` `"4"` to `"30"` or `"auto"` (default), `aspect_ratio` `"auto"` only, `generate_audio` (default true), `bitrate_mode`, `codec` (`auto`, `H264`, `H265`), `output_format` (`mp4`, `mov`), `return_last_frame` and `end_user_id`. The recorded 4 s 720p call from `cat1.jpg` (768x1024) returned an 834x1112 MP4 after 177 s (ac-xppumg).

- Add `run.meta.museVideo2.referenceToVideo` (`POST https://fal.run/meta/muse-video-2/reference-to-video`) for Meta Muse Video 2 reference-to-video on the existing `run.meta.museVideo2` namespace (`FalMetaMuseVideo2ReferenceToVideoRequestSchema`, `FalMetaMuseVideo2ReferenceToVideoRequest`, `FalMetaMuseVideo2ReferenceToVideoRequestInput`, `FalMetaMuseVideo2ReferenceToVideoParsedRequest`, and `FalMetaMuseVideo2ReferenceToVideoResponse`). From the live OpenAPI read 2026-12-17: a required `prompt` (1–10,000 characters), optional integer `duration` 4–30 s (default 5), `resolution` `720p` (default `720p`), `reference_image_urls` (up to 20 images), `reference_audio_urls` (up to 5 voice or music clips), and `aspect_ratio` `16:9`|`9:16`|`1:1`|`4:3`|`3:4`|`21:9` (default `16:9`, non-nullable). Four free 422 probes confirmed every limit, enum, required field and non-nullability. The recorded 4 s 720p call guided by `cat1.jpg` returned an 18.69 MB MP4 after a 26.1 s synchronous render, alongside a free 404 queue-status fixture for a bogus request id (ac-fajsaw).

- Add `run.meta.museVideo2.imageToVideo` (`POST https://fal.run/meta/muse-video-2/image-to-video`) for Meta Muse Video 2 image-to-video on the existing `run.meta.museVideo2` namespace (`FalMetaMuseVideo2ImageToVideoRequestSchema`, `FalMetaMuseVideo2ImageToVideoRequest`, `FalMetaMuseVideo2ImageToVideoRequestInput`, `FalMetaMuseVideo2ImageToVideoParsedRequest`, and `FalMetaMuseVideo2ImageToVideoResponse`). From the live OpenAPI read 2026-12-17: a required `prompt` (1–9,964 characters), a required `image_url` first frame, integer `duration` 4–30 s (default 5), `resolution` `720p` (default `720p`), and optional nullable `aspect_ratio` `16:9`|`9:16`|`1:1`|`4:3`|`3:4`|`21:9` (omitted to use the supported ratio closest to the input image). Four free 422 probes confirmed every limit, enum, required field and nullable `aspect_ratio`. The recorded 4 s 720p call from `cat1.jpg` returned a 10.37 MB MP4 after a 26.8 s synchronous render, alongside a free 404 queue-status fixture for a bogus request id (ac-4ehwmj).

- Add `run.meta.museVideo2.textToVideo` (`POST https://fal.run/meta/muse-video-2/text-to-video`) for Meta Muse Video 2 text-to-video on the existing `run.meta.museVideo2` namespace (`FalMetaMuseVideo2TextToVideoRequestSchema`, `FalMetaMuseVideo2TextToVideoRequest`, `FalMetaMuseVideo2TextToVideoRequestInput`, `FalMetaMuseVideo2TextToVideoParsedRequest`, `FalMetaMuseVideo2TextToVideoResponse`, and shared `FalMetaMuseVideo2VideoResponse`). From the live OpenAPI read 2026-12-17: a required `prompt` (1–10,000 characters), integer `duration` 4–30 s (default 5), `resolution` `720p` (default `720p`), and `aspect_ratio` `16:9`|`9:16`|`1:1`|`4:3`|`3:4`|`21:9` (default `16:9`). Five free 422 probes confirmed every limit and enum. The recorded 4 s 720p call returned a 3.71 MB MP4 after a 19.4 s synchronous render, alongside a free 404 queue-status fixture for a bogus request id (ac-0j4nqc).

- Add `run.meta.museVideo2.continueVideo` (`POST https://fal.run/meta/muse-video-2/continue-video`) for Muse Video 2 continue-video, a leaf on the existing `museVideo2` namespace (`FalMetaMuseVideo2ContinueVideoRequestSchema`, `FalMetaMuseVideo2ContinueVideoRequest`, `FalMetaMuseVideo2ContinueVideoRequestInput`, `FalMetaMuseVideo2ContinueVideoParsedRequest`, `FalMetaMuseVideo2ContinueVideoResponse`). It takes a required `prompt` (1–10,000 characters) and `video_url` (the clip to continue, at least 4 s; only its last 30 s are sent), plus optional `duration` (4–30, default 5), `resolution` (`720p`, the default and only value), `reference_image_urls` (up to 20), `reference_audio_urls` (up to 5) and `aspect_ratio` (`16:9`|`9:16`|`1:1`|`4:3`|`3:4`|`21:9`, or null for the ratio closest to the input). Free 422 probes confirmed each limit and that `video_url` is required. It returns only the new clip: the recorded continuation of a 5 s clip returned a 4.00 s 1280x720 24 fps video with AAC audio in 59 s (ac-rtog65).

- Add `run.meta.museVideo2.videoToVideo` (`POST https://fal.run/meta/muse-video-2/video-to-video`) for Muse Video 2 video-to-video, adding `museVideo2` under `meta` (`FalRunMetaMuseVideo2Namespace`, `FalMetaMuseVideo2VideoToVideoRequestSchema`, `FalMetaMuseVideo2VideoToVideoRequest`, `FalMetaMuseVideo2VideoToVideoResponse`). It takes a required `prompt` (1–10,000 characters) and `video_urls` (1–5; each at least 4 s, at most 30 s together), plus optional `duration` (4–30, default 5), `resolution` (`720p`, the default and only value), `reference_image_urls` (up to 20), `reference_audio_urls` (up to 5) and `aspect_ratio` (`16:9`|`9:16`|`1:1`|`4:3`|`3:4`|`21:9`, or null for the ratio closest to the first video). Free 422 probes confirmed each limit. It returns the generated video file. The recorded edit of a 5 s clip returned a 4 s 1280x720 video in 52 s (ac-in06a2).

- Add `run.blackforestlabs.flux3p1.fast.referenceToVideo` (`POST https://fal.run/blackforestlabs/flux-3.1/fast/reference-to-video`) for FLUX 3.1 Video Fast reference-to-video (`FalFlux3p1FastReferenceToVideoRequestSchema`, `FalFlux3p1FastReferenceToVideoRequest`, `FalFlux3p1FastReferenceToVideoRequestInput`, `FalFlux3p1FastReferenceToVideoParsedRequest` and `FalFlux3p1FastReferenceToVideoResponse`). Its live OpenAPI input has the same fields, defaults, field order and enums as the Quality reference-to-video input, so the schema is that schema, the blank-prompt rule included; free 422 probes on 2026-12-16 gave the same answers on both and confirmed fal enforces each reference list's 8-item cap and string items while leaving the card's 1-to-8 cross-list total prose. The response is the shared `FalFlux3p1VideoResponse`. The recorded 720p, 5 s call from one cat reference image returned a 5.04 s 800x1088 video with AAC audio after a 15 s synchronous render (ac-vz67gp).

- Add `run.blackforestlabs.flux3p1.fast.imageToVideo` (`POST https://fal.run/blackforestlabs/flux-3.1/fast/image-to-video`) for FLUX 3.1 Video Fast image-to-video (`FalFlux3p1FastImageToVideoRequestSchema`, `FalFlux3p1FastImageToVideoRequest`, `FalFlux3p1FastImageToVideoRequestInput`, `FalFlux3p1FastImageToVideoParsedRequest` and `FalFlux3p1FastImageToVideoResponse`). Its live OpenAPI input has the same fields, defaults and enums as the Quality image-to-video input, so the schema is that schema, the blank-prompt rule included; free 422 probes on 2026-12-16 gave the same answers on both and confirmed fal checks only that `image_url` is a string. The response is the shared `FalFlux3p1VideoResponse`. The recorded 720p, 5 s call from the cat fixture returned a 5.04 s 800x1088 video with AAC audio after a 9 s synchronous render (ac-f9euv6).

- Add `run.blackforestlabs.flux3p1.fast.textToVideo` (`POST https://fal.run/blackforestlabs/flux-3.1/fast/text-to-video`) for FLUX 3.1 Video Fast text-to-video (`FalFlux3p1FastTextToVideoRequestSchema`, `FalFlux3p1FastTextToVideoRequest`, `FalFlux3p1FastTextToVideoRequestInput`, `FalFlux3p1FastTextToVideoParsedRequest` and `FalFlux3p1FastTextToVideoResponse`). Its live OpenAPI input has the same fields, defaults and enums as the Quality text-to-video input, so the schema is that schema, the blank-prompt rule included; free 422 probes on 2026-12-16 gave the same answers on both. The response is the shared `FalFlux3p1VideoResponse`. The recorded 720p, 5 s call returned a 5.04 s 1280x704 video with AAC audio after a 15 s synchronous render (ac-0buxc7).

- Add `run.blackforestlabs.flux3p1.referenceToVideo` (`POST https://fal.run/blackforestlabs/flux-3.1/reference-to-video`) for FLUX 3.1 Video (Quality) reference-to-video (`FalFlux3p1ReferenceToVideoRequestSchema`, `FalFlux3p1ReferenceToVideoRequest`, `FalFlux3p1ReferenceToVideoResponse`). Its live OpenAPI input is the text-to-video input plus three optional lists of up to 8 URLs each, `image_urls`, `video_urls` and `audio_urls`, so the schema reuses the text-to-video fields, the blank-prompt rule included. Free 422 probes confirmed the per-list cap and showed that fal's validator does not count references across the lists, so the card's 1-to-8 total stays prose. The response is the shared `FalFlux3p1VideoResponse`. The recorded 720p, 5 s call from one cat reference image returned a 5.04 s 800x1088 video with AAC audio after a 34 s synchronous render (ac-um9d4b).

- Add `run.pixverse.v7.referenceToVideo` (`POST https://fal.run/pixverse/v7/reference-to-video`) for PixVerse V7 generation from named references (`FalPixverseV7ReferenceToVideoRequestSchema`, `FalPixverseV7ReferenceToVideoRequest`, `FalPixverseV7ReferenceToVideoRequestInput` and `FalPixverseV7ReferenceToVideoParsedRequest`; it returns `FalPixverseV7TextToVideoResponse`). From the live OpenAPI: a required `prompt` that calls each reference by `@ref_name`; up to 30 `image_references` (`image_url`), 5 `video_references` (`video_url`, 3-30 s each, 30 s combined) and 5 `audio_references` (`audio_url`), each with an optional, nullable `ref_name`; `aspect_ratio` adds `auto` (the default) to the text-to-video ratios; and text-to-video's `resolution` (default `720p`), integer `duration` 3-60 (default 5), `seed`, `generate_audio_switch` and `enable_safety_checker`. The card asks for at least one image or video reference, which stays prose: free 422 probes on 2026-12-16 raised no validation error for a request without references, nor for an empty or 20,001-character prompt, and confirmed the list limits, the required URLs and the `aspect_ratio` values. Recorded: a 3 s 480p request from one reference image ($0.10656) (ac-vo7r3s).

- Add `run.blackforestlabs.flux3p1.imageToVideo` (`POST https://fal.run/blackforestlabs/flux-3.1/image-to-video`) for FLUX 3.1 Video (Quality) image-to-video (`FalFlux3p1ImageToVideoRequestSchema`, `FalFlux3p1ImageToVideoRequest`, `FalFlux3p1ImageToVideoResponse`). Its live OpenAPI input is the text-to-video input plus a required `image_url`, the opening frame (URL or data URI; PNG, JPEG or WebP up to 20 MB), so the schema reuses the text-to-video fields, the blank-prompt rule included. Free 422 probes confirmed the same enums and showed that fal checks only that `image_url` is a string. The response is the shared `FalFlux3p1VideoResponse`. The recorded 720p, 5 s call from the cat fixture returned a 5.04 s 800x1088 video with AAC audio after a 24 s synchronous render (ac-xeor82).

- Add `run.blackforestlabs.flux3p1.textToVideo` (`POST https://fal.run/blackforestlabs/flux-3.1/text-to-video`) for FLUX 3.1 Video (Quality) text-to-video (`FalFlux3p1TextToVideoRequestSchema`, `FalFlux3p1TextToVideoRequest`, `FalFlux3p1TextToVideoResponse` and the shared `FalFlux3p1VideoResponse`). From the live OpenAPI: a required `prompt`, `aspect_ratio` `auto` (default) or one of eight ratios including `9:21`, `resolution` `720p`|`1080p`|`1440p`|`2160p` (default `720p`), `duration` `auto` (default) or 5–20 whole seconds, and `safety_tolerance` 0–4 (default 2). Free 422 probes confirmed fal enforces those and showed one rule the OpenAPI omits, now restated in the schema: an empty or whitespace-only prompt is refused. The response is the MP4 with audio and the seed. The recorded 720p, 5 s call returned a 5.04 s 1280x704 video with AAC audio after a 24 s synchronous render (ac-u4wqo2).

- Add `run.alibaba.happyWan.us.prime.extendVideo` (`POST https://fal.run/alibaba/happy-wan/us/prime/extend-video`) for HappyWan Prime video extension with inference in the US region. Its live OpenAPI input and output match HappyWan Prime extend-video, so it reuses `FalAlibabaHappyWanExtendVideoRequestSchema`, the extend-video request types and `FalAlibabaHappyWanImageToVideoResponse`. A free 422 probe confirmed the blank-prompt check, the required `video_url` and the resolution enum. The recorded 480p, 2 s extension of a 3.000 s clip returned a 2.04 s 560x752 segment after a 52 s synchronous render (ac-xaesqa).

- Add `run.alibaba.happyWan.prime.extendVideo` (`POST https://fal.run/alibaba/happy-wan/prime/extend-video`) for HappyWan Prime video extension. Its live OpenAPI input and output match HappyWan extend-video, so it reuses `FalAlibabaHappyWanExtendVideoRequestSchema`, the extend-video request types and `FalAlibabaHappyWanImageToVideoResponse`. A free 422 probe confirmed the blank-prompt check, the required `video_url` and the resolution enum. The recorded 480p, 2 s extension of a 3.000 s clip returned a 2.04 s 560x752 segment after a 114 s synchronous render (ac-117jea).

- Add `run.alibaba.happyWan.extendVideo` (`POST https://fal.run/alibaba/happy-wan/extend-video`) for HappyWan video extension (`FalAlibabaHappyWanExtendVideoRequestSchema`, `FalAlibabaHappyWanExtendVideoRequest`, `FalAlibabaHappyWanExtendVideoRequestInput` and `FalAlibabaHappyWanExtendVideoParsedRequest`). From the live OpenAPI, which accepts video media only: a required `prompt` (1–25,000 characters, not blank) and `video_url`, plus optional `reference_video_urls` (up to 9; all clips together at most 45 s), `resolution` (`480p`|`720p`|`1080p`, default `1080p`), `duration` (integer 2–45 or `null` for the model's choice, default 5), `audio` (default `true`) and `enable_safety_checker` (default `true`). It returns only the new segment, in the same video file and duration shape as image-to-video (`FalAlibabaHappyWanImageToVideoResponse`). A free 422 probe confirmed the blank-prompt check, the required `video_url` and the resolution enum. The recorded 480p, 2 s extension of a 3.000 s clip returned a 2.04 s 560x752 segment after a 622 s synchronous render (ac-w407au).

- Add `run.alibaba.happyWan.us.prime.referenceToVideo` (`POST https://fal.run/alibaba/happy-wan/us/prime/reference-to-video`) for HappyWan Prime generation from reference images, videos and audio, with inference in the US region. Its live OpenAPI input and output match HappyWan Prime reference-to-video, so it reuses `FalAlibabaHappyWanReferenceToVideoRequestSchema`, the reference-to-video request types and `FalAlibabaHappyWanImageToVideoResponse`. A free 422 probe confirmed the blank-prompt check and the resolution enum. The recorded 480p, 2 s call with one reference image returned a 2.04 s 560x752 video after a 52 s synchronous render (ac-qffitk).

- Add `run.pixverse.v7.imageToVideo` (`POST https://fal.run/pixverse/v7/image-to-video`) for PixVerse V7 image-to-video (`FalPixverseV7ImageToVideoRequestSchema`, `FalPixverseV7ImageToVideoRequest`, `FalPixverseV7ImageToVideoRequestInput` and `FalPixverseV7ImageToVideoParsedRequest`; it returns `FalPixverseV7TextToVideoResponse`). From the live OpenAPI: a required `image_url` that sets the aspect ratio, so there is no `aspect_ratio`; an optional, nullable `prompt`; and text-to-video's `resolution` (default `720p`), integer `duration` 3–60 (default 5), `seed`, `generate_audio_switch` and `enable_safety_checker`. Free 422 probes confirmed fal requires `image_url`, enforces the enums, the duration range and integer seeds, ignores an `aspect_ratio`, and accepted a 20,001-character prompt, so the card's 20,000-character limit stays prose. The recorded 480p, 3 s call from `cat1.jpg` returned a 3.04 s 540x720 video after a 61 s synchronous render (ac-2265pk).

- Add `run.alibaba.happyWan.prime.referenceToVideo` (`POST https://fal.run/alibaba/happy-wan/prime/reference-to-video`) for HappyWan Prime generation from reference images, videos and audio. Its live OpenAPI input and output match HappyWan reference-to-video, so it reuses `FalAlibabaHappyWanReferenceToVideoRequestSchema`, the reference-to-video request types and `FalAlibabaHappyWanImageToVideoResponse`. A free 422 probe confirmed the blank-prompt check and the resolution enum. The recorded 480p, 2 s call with one reference image returned a 2.04 s 560x752 video after a 98 s synchronous render (ac-nx3yia).

- Add `run.alibaba.happyWan.referenceToVideo` (`POST https://fal.run/alibaba/happy-wan/reference-to-video`) for HappyWan generation from reference images, videos and audio (`FalAlibabaHappyWanReferenceToVideoRequestSchema` and its request types). The prompt addresses the references in list order. The result is the same video file and output duration as the other HappyWan endpoints. Pass a duration of 2–45 seconds or `null` to let HappyWan choose; an omitted duration defaults to five seconds (ac-b917jn).

- Add `run.pixverse.v7.textToVideo` (`POST https://fal.run/pixverse/v7/text-to-video`) for PixVerse V7 text-to-video (`FalPixverseV7TextToVideoRequestSchema`, `FalPixverseV7TextToVideoRequest`, `FalPixverseV7TextToVideoResponse`, and the new `FalRunPixverseV7Namespace` under `run.pixverse.v7`). From the live OpenAPI: a required `prompt`, `resolution` `480p`|`720p`|`1080p`|`2k` (default `720p`), eight `aspect_ratio` values (default `16:9`), integer `duration` 3–60 (default 5), an optional integer `seed`, `generate_audio_switch` (default `false`) and `enable_safety_checker` (default `true`). The card's 20,000-character prompt limit stays prose: free 422 probes showed fal's validator enforces the enums, the duration range and integer seeds, but accepted a 20,001-character prompt. The recorded 480p, 3 s call returned a 3.04 s 854x480 video after a 36 s synchronous render (ac-gcqwnz).

- Add `run.alibaba.happyWan.us.prime.textToVideo` (`POST https://fal.run/alibaba/happy-wan/us/prime/text-to-video`) for HappyWan Prime US text-to-video. Its live OpenAPI input and output match HappyWan Prime text-to-video, so it reuses `FalAlibabaHappyWanTextToVideoRequestSchema`, the text-to-video request types and `FalAlibabaHappyWanImageToVideoResponse`. A free 422 probe confirmed the blank-prompt pattern and the resolution enum. The recorded 480p, 2 s call returned a 2.04 s 854x480 video after a 49 s synchronous render (ac-zzvle4).

- Add `run.alibaba.happyWan.prime.textToVideo` (`POST https://fal.run/alibaba/happy-wan/prime/text-to-video`) for HappyWan Prime text-to-video. Its live OpenAPI input and output match HappyWan text-to-video, so it reuses `FalAlibabaHappyWanTextToVideoRequestSchema`, the text-to-video request types and `FalAlibabaHappyWanImageToVideoResponse`. A free 422 probe confirmed the blank-prompt pattern and the resolution enum. The recorded 480p, 2 s call returned a 2.04 s 854x480 video after a 52 s synchronous render (ac-sztdpr).

- Add `run.alibaba.happyWan.textToVideo` (`POST https://fal.run/alibaba/happy-wan/text-to-video`) for HappyWan text-to-video (`FalAlibabaHappyWanTextToVideoRequestSchema`, `FalAlibabaHappyWanTextToVideoRequest`). Its live OpenAPI input is the image-to-video input without `start_image_url` and `end_image_url`: a required `prompt` (1–25,000 characters, not blank), `resolution` `480p`|`720p`|`1080p` (default `1080p`), `aspect_ratio` (default `adaptive`), `duration` 2–45 or `null` (default 5), `audio` (default `true`) and `enable_safety_checker`. The output matches, so it returns `FalAlibabaHappyWanImageToVideoResponse`. A free 422 probe confirmed the blank-prompt pattern and the resolution enum. The recorded 480p, 2 s call returned a 2.04 s 854x480 video after a 100 s synchronous render (ac-5q1xpl).

- Add `run.alibaba.happyWan.us.prime.editVideo` (`POST https://fal.run/alibaba/happy-wan/us/prime/edit-video`) for HappyWan Prime US video edit. Its live OpenAPI input and output match HappyWan Prime edit-video, so it reuses `FalAlibabaHappyWanEditVideoRequestSchema`, the edit request types and `FalAlibabaHappyWanImageToVideoResponse`. A free 422 probe confirmed the blank-prompt pattern and the resolution enum. The recorded 480p edit of a 3.000 s clip returned 2.875 s after a 52 s synchronous render (ac-8tr5u2).

- Add `run.alibaba.happyWan.prime.editVideo` (`POST https://fal.run/alibaba/happy-wan/prime/edit-video`) for HappyWan Prime video edit. Its live OpenAPI input and output match HappyWan edit-video, so it reuses `FalAlibabaHappyWanEditVideoRequestSchema`, the edit request types and `FalAlibabaHappyWanImageToVideoResponse`. The recorded 480p edit of a 3.000 s clip returned 2.875 s after a 189 s synchronous render (ac-qptuts).

- Add `run.alibaba.happyWan.editVideo` (`POST https://fal.run/alibaba/happy-wan/edit-video`) for HappyWan video edit (`FalAlibabaHappyWanEditVideoRequestSchema`, `FalAlibabaHappyWanEditVideoRequest`). It takes a required `prompt` (1–25,000 characters, not blank) and `video_url`, plus optional `reference_image_urls` (up to 50), `reference_video_urls` (up to 9; all clips together at most 45 s), `reference_audio_urls` (up to 10), `resolution` (`480p`|`720p`|`1080p`, default `1080p`), `audio` (default `true`) and `enable_safety_checker` (default `true`). It returns the same video file and output duration as image-to-video (`FalAlibabaHappyWanImageToVideoResponse`). A free 422 probe confirmed the blank-prompt pattern and the resolution enum. The recorded 480p edit of a 3.000 s clip returned 2.875 s after a 935 s synchronous render (ac-llg5xp).

- Add `run.alibaba.happyWan.us.prime.imageToVideo` (`POST https://fal.run/alibaba/happy-wan/us/prime/image-to-video`) for HappyWan Prime US, adding `us.prime` under `alibaba.happyWan` (`FalRunAlibabaHappyWanUsNamespace`, `FalRunAlibabaHappyWanUsPrimeNamespace`). Its live OpenAPI input and output match HappyWan Prime image-to-video, so it reuses `FalAlibabaHappyWanImageToVideoRequestSchema` and the HappyWan request and response types (ac-w9mld6).

- Add `run.alibaba.happyWan.prime.imageToVideo` (`POST https://fal.run/alibaba/happy-wan/prime/image-to-video`) for HappyWan Prime, adding `prime` under `alibaba.happyWan` (`FalRunAlibabaHappyWanPrimeNamespace`). Its live OpenAPI input and output match HappyWan image-to-video, so it reuses `FalAlibabaHappyWanImageToVideoRequestSchema` and the HappyWan request and response types (ac-yfzftb).

- Add `run.alibaba.happyWan.imageToVideo` for HappyWan generation from a first frame, a last frame, or both. The result includes the video file and output duration. Pass a duration of 2–45 seconds or `null` to let HappyWan choose. Omitted duration defaults to five seconds (ac-3uylju).

- Add `run.falAi.minimaxMusic.v2p5` (`POST https://fal.run/fal-ai/minimax-music/v2.5`) for MiniMax Music 2.5+ full-length music generation, adding `minimaxMusic` under the existing `falAi` namespace (`FalMinimaxMusicV2p5RequestSchema`, `FalMinimaxMusicV2p5AudioSettingSchema`, `FalMinimaxMusicV2p5Response`, `FalRunFalAiMinimaxMusicNamespace`). It takes a required `prompt` (1–2,000 characters), optional `lyrics` (up to 3,500 characters, default `""`), `is_instrumental` (default `false`), `lyrics_optimizer` (default `false`), optional `audio_setting` (`sample_rate` `16000`|`24000`|`32000`|`44100` default `44100`, `bitrate` `32000`|`64000`|`128000`|`256000` default `256000`, `format` `mp3`|`wav`|`pcm` default `mp3`), and `enable_safety_checker` (default `true`), and returns `audio` (MP3/WAV/PCM file). 59 free 422 pairing probes confirmed every field bound and enum plus queue status 404 on `fal-ai/minimax-music`; the recorded call (`{ prompt: "Calm solo piano instrumental", is_instrumental: true }`) returned a 152.35 s vocal-free solo piano MP3 (4,876,215 B, 44.1 kHz stereo 256 kb/s) and billed `x-fal-billable-units` `1` ($0.15) (ac-44so0c).

- Add `run.elevenlabs.music.v2` (`POST https://fal.run/elevenlabs/music/v2`) for ElevenLabs Music v2 (`music_v2`) text-to-music, a leaf of the existing `elevenlabs.music` namespace beside `v2p5` (`FalElevenlabsMusicV2RequestSchema`, `FalElevenlabsMusicV2Response`). It takes a nullable `prompt` (up to 4,100 characters) or a chunk-based `composition_plan` (1–30 `chunks` totalling 3,000–600,000 ms, each with `text` of at most 30 lines and 200 characters per line, 3,000–120,000 ms `duration_ms`, `positive_styles`, optional `negative_styles`, `context_adherence`, and `audio_reference` with validated `end_ms > start_ms` and <= 30,000 ms window plus `strength`), plus `music_length_ms` (3,000–600,000, nullable), `force_instrumental` (default `false`), `seed` (nullable integer), `enable_safety_checker` (default `true`), and `output_format` (25 codecs, default `mp3_48000_192`), and returns `audio` (MP3 file). 63 free 422 pairing probes confirmed every field and Pydantic validator bound plus queue status 404 on `elevenlabs/music`; the recorded call (`{ prompt: "Calm solo piano instrumental", music_length_ms: 3000, force_instrumental: true }`) returned a 6.02 s MP3 (144,620 B, 48 kHz 192 kb/s) and billed `x-fal-billable-units` `1` ($0.60) (ac-odmw9q).

- Add `run.falAi.elevenlabs.music` (`POST https://fal.run/fal-ai/elevenlabs/music`) for ElevenLabs Music v1 (`music_v1`) text-to-music, a leaf of the existing `falAi.elevenlabs` namespace (`FalElevenlabsMusicRequestSchema`, `FalElevenlabsMusicResponse`). It takes a nullable `prompt` (up to 4,100 characters) or a section-based `composition_plan` (`positive_global_styles`, `negative_global_styles` and `sections`, each with a 1–100-character `section_name`, local styles, a 3,000–120,000 ms `duration_ms` and lyric `lines` of at most 200 characters), plus `music_length_ms` (3,000–600,000, nullable), `force_instrumental` (default `false`), `respect_sections_durations` (default `true`), `enable_safety_checker` (default `true`) and `output_format` (19 codecs, default `mp3_44100_128`; v2.5's 48 kHz MP3s are refused), and returns `audio` (MP3 file). Free 422 pairing probes confirmed every field bound and queue status 404 on `fal-ai/elevenlabs`; the recorded call (`{ prompt: "Calm solo piano instrumental", music_length_ms: 3000, force_instrumental: true }`) returned a 3.06 s MP3 (48,945 B) and billed `x-fal-billable-units` `1` ($0.60) (ac-prgywe).

- Add `run.falAi.lyria3.pro` (`POST https://fal.run/fal-ai/lyria3/pro`) for Google Lyria 3 Pro full-length music generation, adding `lyria3` under the existing `falAi` namespace (`FalLyria3ProRequestSchema`, `FalLyria3ProResponse`, `FalRunFalAiLyria3Namespace`). It takes a required `prompt` (1 to 5,000 characters), deprecated `negative_prompt` (default `""`; non-empty values are rejected with `"Negative prompting is not supported by Lyria 3."`), optional nullable `image_url`, and `enable_safety_checker` (default `true`), and returns `audio` (MP3 file) and optional `lyrics`. Free 422 pairing probes confirmed every field bound and queue status 404 on `fal-ai/lyria3`; the recorded call (`{ prompt: "Calm solo piano instrumental" }`) returned a 180 s MP3 (4,262,802 B) with caption/lyrics metadata and billed `x-fal-billable-units` `1` ($0.08) (ac-h1qzwa).

- Add `run.alibaba.qwenAudio3p1Tts.plus` (`POST https://fal.run/alibaba/qwen-audio-3.1-tts/plus`) for Alibaba Qwen-Audio-3.1-TTS Plus preset-voice speech synthesis, adding `qwenAudio3p1Tts` under the existing `alibaba` namespace. It takes a required `text` (1 to 20,000 characters) and returns `audio` (`AudioFile`), with optional `voice` (`longanhuan_v3.1` default, `longanlingxin_v3.1`, `longanfengyue_v3.1`, `xunanchuan_v3.1`), `language` (`Auto` default across 39 languages and Chinese dialects), `instruction` (up to 1,000 characters, nullable), and `enable_safety_checker` (default `true`). Free 422 probes confirmed every field bound; the recorded 6-character call (`"Hello."`) returned a 0.8 s 24 kHz mono WAV and billed `x-fal-billable-units` `0.006` ($0.00018) (ac-mohdr2).

- Add `run.sandAi.magi2.textToVideo` (`POST https://fal.run/sand-ai/magi-2/text-to-video`) for Sand.ai MAGI-2, a leaf of the `sandAi.magi2` namespace. It takes a required `prompt` (1 to 15000 characters) and returns `video` and `seed`. It also takes `duration` (4 to 30 seconds, default 5), `aspect_ratio` (`21:9`, `16:9`, `4:3`, `1:1`, `3:4` or `9:16`, default `16:9`), `generate_audio` (default `true`), `enable_prompt_expansion`, `seed` and `enable_safety_checker`. Free 422 probes confirmed every field bound. The recorded 4 s call with a short prompt returned a 1920×1080 clip with audio and billed `x-fal-billable-units` 4 ($0.40). (ac-8cgusg)

- Add `run.sandAi.magi2.referenceToVideo` (`POST https://fal.run/sand-ai/magi-2/reference-to-video`) for Sand.ai MAGI-2, a leaf of the `sandAi.magi2` namespace. It takes `reference_image_urls` (up to 10), `reference_video_urls` (up to 5) and `reference_audio_urls` (up to 5), and returns `video` and `seed`. It also takes `prompt` (at most 15000 characters, optional when at least one reference is given, a rule the schema restates as a refinement), `duration` (4 to 30 seconds, default 5), `aspect_ratio` (`21:9`, `16:9`, `4:3`, `1:1`, `3:4` or `9:16`, default `16:9`), `generate_audio` (default `true`), `enable_prompt_expansion`, `seed` and `enable_safety_checker`. Free 422 probes confirmed every field bound. The recorded 4 s call from one reference image (`cat1.jpg`) with a short prompt returned a 1920×1080 clip with audio and billed `x-fal-billable-units` 4 ($0.40). (ac-lc0yi2)

- Add `run.sandAi.magi2.imageToVideo` (`POST https://fal.run/sand-ai/magi-2/image-to-video`), creating the `sandAi.magi2` namespace for Sand.ai MAGI-2. It takes a required `image_url` (the first frame) and returns `video` and `seed`. It also takes `end_image_url`, `prompt` (at most 15000 characters), `duration` (4 to 30 seconds, default 5), `aspect_ratio` (`21:9`, `16:9`, `4:3`, `1:1`, `3:4` or `9:16`, default `16:9`), `generate_audio` (default `true`), `enable_prompt_expansion`, `seed` and `enable_safety_checker`. Free 422 probes confirmed every field bound. The OpenAPI marks `prompt` optional, but two prompt-less calls failed with a free 500 `downstream_service_error`. The recorded 4 s call with a short prompt returned a 1920×1080 clip with audio and billed `x-fal-billable-units` 4 ($0.40). (ac-oedyv3)

- Add `run.nanoBanana3.upsample` (`POST https://fal.run/google/nano-banana-3/upsample`) for Google Gemini Nano Banana 3 direct upsampling of 1–14 `image_urls` (one output per input, in order) to the `2K` (default), `4K` or `8K` tier (`8K` needs at least a 2K-tier input), with `output_format`, `sync_mode` and `safety_tolerance`; it takes no prompt or thinking level and returns `images` only. A recorded 2K upsample of `cat1.jpg` (768×1024) returned a 1536×2048 PNG and billed `x-fal-billable-units` `0.059293920` ($0.0593): exactly 1680 output image tokens at $35.294/1M, with no input image charge. (ac-eti3pz)

- Add `run.nanoBanana3.segment` (`POST https://fal.run/google/nano-banana-3/segment`) for Google Gemini Nano Banana 3 object segmentation. It takes a required `image_url` and selects subjects with up to 10 `objects` descriptions, a `marked_image_url` or a `prompt`, which is required when neither of the others is given. It also takes `placement` (`original` or `centered`), `aspect_ratio`, `resolution` (`1K` to `8K`, default `2K`), `thinking_level`, `seed`, `sync_mode` and `safety_tolerance`, and returns `images` (transparent RGBA PNG cutouts) and `description`. Free 422 probes confirmed every field bound. The recorded 1K minimal-thinking cutout of the cat in `cat1.jpg` returned one 864×1152 PNG and billed `x-fal-billable-units` `0.044190656` ($0.0442). (ac-267nma)

- Add `run.nanoBanana3.layerDecomposition` (`POST https://fal.run/google/nano-banana-3/layer-decomposition`) for Google Gemini Nano Banana 3 layer decomposition. It takes a required `image_url` and returns `layers`: 3 to 6 full-canvas registered PNG layers in z-order (index 0 is the inpainted background, the rest are transparent RGBA foreground layers) plus an optional `description`. The layer count comes from `num_layers` (integer 3 to 6, default 4) or from 3 to 6 ordered `layers` descriptions, which override it. It also takes `prompt` (at most 50000 characters), `aspect_ratio`, `resolution` (`1K` to `8K`, default `2K`), `thinking_level` (default `high`), `seed`, `sync_mode` and `safety_tolerance`. Free 422 probes confirmed every field bound. The recorded 1K minimal-thinking split of `cat1.jpg` into three layers returned three 864×1152 PNGs and billed `x-fal-billable-units` `0.127531866` ($0.1275). (ac-aytsqb)

- Add `run.nanoBanana3.svgLayering` (`POST https://fal.run/google/nano-banana-3/svg-layering`) for Google Gemini Nano Banana 3 layered SVG generation. It takes a required `prompt` (3 to 50000 characters) and returns `svg`, a self-contained, editable layered SVG (`image/svg+xml`), plus an optional flattened PNG `preview_image` and an optional `description`. It also takes `system_prompt` (at most 50000 characters), up to 14 reference `image_urls`, `aspect_ratio`, `resolution` (`1K` to `8K`, default `1K`), `thinking_level` (default `medium`), `seed`, `sync_mode` and `safety_tolerance`. Free 422 probes confirmed every field bound. The recorded 1K minimal-thinking call returned a 1231-byte SVG and an 800×800 PNG preview and billed `x-fal-billable-units` `0.015609645` ($0.0156). (ac-i5gke2)

- Add `run.nanoBanana3.densePerception` (`POST https://fal.run/google/nano-banana-3/dense-perception`) for Google Gemini Nano Banana 3 dense perception. It takes a required `image_url` and a required `task` (`instance_segmentation`, `metric_depth` or `surface_normals`) and returns `image`, a lossless PNG perception map aligned 1:1 with the input, the `task` that produced it and an optional `description`. It also takes `target` (an object category for `instance_segmentation`, at most 5000 characters), `prompt` (at most 50000 characters), `aspect_ratio`, `resolution` (`1K` to `8K`, default `2K`), `thinking_level` (default `high`), `seed`, `sync_mode` and `safety_tolerance`. Free 422 probes confirmed every field bound. The recorded 1K minimal-thinking metric depth map of `cat1.jpg` returned an 864×1152 PNG and billed `x-fal-billable-units` `0.049230278` ($0.0492). (ac-8opbso)

- Add `run.nanoBanana3.videoToImage` (`POST https://fal.run/google/nano-banana-3/video-to-image`) for Google Gemini Nano Banana 3 video to image. It takes a required `prompt` (3 to 50000 characters) and a required `video_url` (an http(s) or data URL to a video of at most 15 MB, or a YouTube URL) and returns `images` and a `description`. It also takes `num_images` (1 to 4), up to 14 reference `image_urls`, `system_prompt` (at most 50000 characters), `aspect_ratio`, `output_format`, `resolution` (`1K` to `8K`, default `1K`), `thinking_level` (default `medium`), `seed`, `sync_mode`, `safety_tolerance`, `limit_generations` and `enable_web_search`. Free 422 probes confirmed every field bound. The recorded 1K minimal-thinking call on the 3 s `cat1` clip returned an 832×1248 PNG and billed `x-fal-billable-units` `0.048937988` ($0.0489). (ac-lgxr5a)

- Add `run.nanoBanana3.edit` (`POST https://fal.run/google/nano-banana-3/edit`) for Google Gemini Nano Banana 3 image editing with 1K–8K resolution, `image_urls` (optional when `video_url` or `pdf_url` is given), hard mask editing (`mask_url` needs `image_urls`, whose first entry is the base image), native transparent PNG background mode (`background: "transparent"` requires `output_format: "png"`), Google Image Search grounding, and minimal/medium/high thinking levels. A recorded 1K minimal-thinking edit of `cat1.jpg` returned an 864×1152 PNG and billed `x-fal-billable-units` `0.044024801` ($0.0440). (ac-wbbmnr)

- Add `run.nanoBanana3.textToImage` (`POST https://fal.run/google/nano-banana-3`), creating the `nanoBanana3` namespace for Google Gemini Nano Banana 3 text-to-image generation with 1K–8K resolution, native transparent PNG background mode (`background: "transparent"` requires `output_format: "png"`), Google Image Search grounding, and minimal/medium/high thinking levels. A recorded 1K minimal-thinking call returned a 1344×756 PNG and billed `x-fal-billable-units` `0.041770316` ($0.0418). (ac-j18pj4)

- Add `run.bytedance.seedream.v5p5.layerize` (`POST https://fal.run/bytedance/seedream/v5.5/layerize`) for Seedream 5.5 layer decomposition under `bytedance.seedream.v5p5`, supporting `image_size` (`auto`, `auto_1K`, `auto_1.5K`, `auto_2K`), `max_images` (2–100, default 30), optional `prompt`, `output_format` (`png`/`jpeg`), `enable_text_recognition`, `watermark`, `sync_mode`, and `enable_safety_checker`. A recorded `auto_1K` call with `max_images: 2` on `cat1.jpg` returned 2 PNGs (base + 1 layer) and billed `x-fal-billable-units` 2.4 ($0.072). (ac-gj15ft)

- Add `run.bytedance.seedream.v5p5.textToImage` for one to six images from a prompt, with custom dimensions up to 8,294,400 pixels and optional transparent PNG output. (ac-b8cj9h)

- Add `run.microsoft.maiImage2p7.flash.textToImage` for prompt-based generation at 1K or 2K. The default is a 1K square PNG. (ac-5uiy0s)

- Add `run.kling.v4.longImage` to generate one long webpage design from a prompt and optional style or subject images, or an ecommerce page from one to three product images. (ac-nxwdrk)

- Add `run.blackforestlabs.flux3p1.fast.editImage` (`POST https://fal.run/blackforestlabs/flux-3.1/fast/edit-image`) for FLUX 3.1 Image (Fast) image editing as a leaf on `blackforestlabs.flux3p1.fast`. Accepts `prompt`, 1–10 `image_urls`, optional edit `bounding_boxes` (up to 32 boxes with optional `box`, `source_image_index`, `source_box`, and `target_box`), 15 aspect ratios (`auto` default), `resolution` (`1k`/`2k`/`4k`, default `1k`), `enable_prompt_expansion`, `safety_tolerance` (`0`–`4`, default `2`), `output_format` (`jpeg`/`png`), `sync_mode`, and `version: "latest"`. A recorded default 1K edit of `cat1.jpg` returned one 880x1184 JPEG and billed `x-fal-billable-units` 1 ($0.015) (ac-h71lyh).

- Add `run.blackforestlabs.flux3p1.fast.textToImage` for FLUX 3.1 Image (Fast). A prompt generates one 1K JPEG by default. Options include 2K and 4K output, aspect ratio, PNG format, and up to 32 layout boxes. (ac-j3l5hv).

- Add `run.blackforestlabs.flux3p1.editImage` (`POST https://fal.run/blackforestlabs/flux-3.1/edit-image`) for FLUX 3.1 Image (Quality) image editing as a leaf on `blackforestlabs.flux3p1`. Accepts `prompt`, 1–10 `image_urls`, optional edit `bounding_boxes` (up to 32 boxes with optional `box`, `source_image_index`, `source_box`, and `target_box`), 15 aspect ratios (`auto` default), `resolution` (`1k`/`2k`/`4k`, default `1k`), `enable_prompt_expansion`, `safety_tolerance` (`0`–`4`, default `2`), `output_format` (`jpeg`/`png`), `sync_mode`, and `version: "latest"`. A recorded default 1K edit of `cat1.jpg` returned one 880x1184 JPEG and billed `x-fal-billable-units` 1 ($0.03) (ac-7a6bf6).
- Add `run.blackforestlabs.flux3p1.textToImage` (`POST https://fal.run/blackforestlabs/flux-3.1/text-to-image`) for FLUX 3.1 Image (Quality) text-to-image, creating the `blackforestlabs.flux3p1` namespace. Accepts `prompt`, optional `bounding_boxes` (up to 32 labeled boxes), 15 aspect ratios (`auto` default), `resolution` (`1k`/`2k`/`4k`, default `1k`), `enable_prompt_expansion`, `safety_tolerance` (`0`–`4`, default `2`), `output_format` (`jpeg`/`png`), `sync_mode`, and `version: "latest"`. A recorded default 1K prompt-only call returned one 1024x1024 JPEG and billed `x-fal-billable-units` 1 ($0.03) (ac-44apn1).
- Add `run.kling.v4.flash.videoToVideo` for editing a 3–20 second source video at 720p. The output defaults to the source length and supports additional reference media and optional source audio. (ac-qbknw2)
- Add `run.kling.v4.flash.referenceToVideo` with image and video references, character elements and optional source audio. Output is 720p for 3–20 seconds. (ac-7vffam)
- Add `run.kling.v4.flash.textToVideo` for prompt-based 720p video. It accepts six aspect ratios and 3–20 seconds, with a five-second 16:9 default. (ac-vgbwfr)
- Add `run.kling.v4.flash.imageToVideo` for a single start image and an optional prompt. It generates 3–20 seconds at 720p and defaults to 5 seconds. (ac-zn0lpe)
- Add Seedance 2.5 Flash text-to-video at `run.bytedance.seedance2p5.flash.textToVideo`, a leaf on the existing `flash` object. It takes a required prompt, 480p or 720p, 4-30 s or `auto`, the standard aspect ratios, and the shared encode fields. There is no draft request field. A recorded 4 s 480p prompt-only clip billed `x-fal-billable-units` 38.83 ($0.54362 at $0.014 per 1,000 tokens). The wallet moved from $9.14 to $8.60 (ac-ajxoja).
- Add `run.bytedance.seedance2p5.flash.referenceToVideo` with up to 10 images, 5 videos and 5 audio references for 480p or 720p generation, editing and extension (ac-d76dip).
- Add Seedance 2.5 Flash image-to-video at `run.bytedance.seedance2p5.flash.imageToVideo`, with `480p`/`720p`, 4-30 s or `auto`, `output_format` and `return_last_frame` (ac-706s29).
- FLUX 3 Max (`run.blackforestlabs.flux3Max.textToVideo`, `.imageToVideo`, `.keyframesToVideo`) accepts `resolution: "2K"` and `"4K"` from the live OpenAPI (re-read 2026-11-25); `FalFlux3MaxResolution` widens to `"720p" | "1080p" | "2K" | "4K"` (ac-eeqbqb).
- `run.bytedance.seedream.v5p5.edit`
  (`POST https://fal.run/bytedance/seedream/v5.5/edit`) adds Seedream 5.5
  edit, #8 on the 2026-11-19 image-editing board, as a `v5p5` object under
  the existing `bytedance.seedream` namespace. The schema follows fal's queue
  OpenAPI (read 2026-11-20, unchanged since the survey): `prompt` (required),
  `image_urls` (required; the last 10 are used), `image_size` presets
  including `auto_1K`, `auto_1.5K` and `auto_2K` or custom width and height
  (default `auto_2K`), `num_images` 1-6, `output_format` jpeg or png,
  `watermark`, `sync_mode`, `enable_safety_checker`, and `background` `auto`,
  `opaque` or `transparent`. A recorded `auto_1K` edit of the owned cat photo
  returned one 864x1152 PNG and billed 1.4 units (0.042 USD) (ac-dghypo).

- `run.kling.v4.textToImage`
  (`POST https://fal.run/kling/v4/text-to-image`) adds Kling Image 4.0
  text-to-image, #7 on the 2026-11-19 text-to-image board, as a leaf on the
  existing `kling.v4` object. The schema follows fal's queue OpenAPI (read
  2026-11-20, unchanged since the survey): `prompt` (required, 1-50000
  characters), `result_type` `single` or `series`, `num_images` 1-9,
  `series_amount` 2-10 or `auto`, `resolution` 2K, 4K or 8K, nine aspect
  ratios, and `sync_mode`. A recorded prompt with no optional input returned
  one 2048x2048 PNG and billed 1 unit (0.063 USD) (ac-5xayh8).

- `run.kling.v4.imageToImage`
  (`POST https://fal.run/kling/v4/image-to-image`) adds Kling Image 4.0
  image-to-image, #6 on the 2026-11-19 image-editing board, as a leaf on the
  existing `kling.v4` object. The schema follows fal's queue OpenAPI (read
  2026-11-20, unchanged since the survey): `prompt` (required, 1-50000
  characters), `image_urls` (1-10), up to 7 image `elements`, `result_type`
  `single` or `series`, `num_images` 1-9, `series_amount` 2-10 or `auto`,
  `resolution` 2K, 4K or 8K, nine aspect ratios, and `sync_mode`. A recorded
  edit of the owned cat photo with no optional input returned one 1760x2336
  PNG and billed `x-fal-billable-units` 1.0476 (ac-xjxelx).

- `run.microsoft.maiImage2p7.flash.edit`
  (`POST https://fal.run/microsoft/mai-image-2.7/flash/edit`) adds
  MAI-Image-2.7 Flash editing, #7 on the 2026-11-19 image-editing board, as a
  `flash` object under `microsoft.maiImage2p7` (fal serves no bare `flash`
  route). fal's queue OpenAPI (read 2026-11-20) publishes the same Input as the
  2.7 edit, field for field, so the schema reuses that shape as its own
  object. A recorded edit of the owned cat photo with no optional input
  returned one 880x1184 PNG and billed `x-fal-billable-units` 0.0122
  (ac-c3yi63).

- `run.microsoft.maiImage2p7.textToImage`
  (`POST https://fal.run/microsoft/mai-image-2.7/text-to-image`) adds
  MAI-Image-2.7 text-to-image, #4 on the 2026-11-19 text-to-image board, as a
  leaf on the `microsoft.maiImage2p7` object. The schema follows fal's queue
  OpenAPI (read 2026-11-20): `prompt` (required), `image_size` (a preset or a
  custom width and height, default `square_hd`), `resolution` 1K or 2K,
  `background` opaque or transparent, and `output_format` png, jpeg or webp.
  Both 2.7 leaves now share one custom ImageSize schema. As on the edit leaf,
  the size limits and the transparent background's format rule stay in the
  descriptions. A recorded prompt-only call returned one 1024x1024 PNG and
  billed `x-fal-billable-units` 0.035 (ac-lcuwhi).

- `run.microsoft.maiImage2p7.edit`
  (`POST https://fal.run/microsoft/mai-image-2.7/edit`) adds MAI-Image-2.7
  editing, #1 on the 2026-11-19 image-editing board. It declares the
  `microsoft.maiImage2p7` object (fal serves no bare `mai-image-2.7` route).
  The schema follows fal's queue OpenAPI (read 2026-11-20): `prompt` and one to
  five `image_urls` (required), `image_size` (a preset, a custom width and
  height, or null to follow the input), `resolution` 1K or 2K, `background`
  opaque or transparent, and `output_format` png, jpeg or webp. The 768-pixel
  side minimum, the 2048x2048 pixel cap and the transparent background's
  png/webp rule stay in the descriptions: free 422 probes showed fal does not
  check them at field level. A recorded edit of the owned cat photo with no
  optional input returned one 880x1184 PNG and billed `x-fal-billable-units`
  0.0409 (ac-uco3qf).

- `run.geminiOmniFlash.v1p2.upscale`
  (`POST https://fal.run/google/gemini-omni-flash/v1.2/upscale`) adds Gemini
  Omni Flash 1.2 upscale, the last leaf on the `geminiOmniFlash.v1p2` object.
  The schema follows fal's queue OpenAPI (read 2026-11-11): `video_url`
  (required, at most 15 seconds) and a target `resolution` of 720p, 1080p
  (default) or 4k, which must exceed the source's. A recorded upscale of an
  owned 3 s, 360p clip to 720p billed `x-fal-billable-units` 4.543215
  (ac-rmm7j3).

- `run.geminiOmniFlash.v1p2.extend`
  (`POST https://fal.run/google/gemini-omni-flash/v1.2/extend`) adds Gemini
  Omni Flash 1.2 extend, a leaf on the `geminiOmniFlash.v1p2` object. The
  schema follows fal's queue OpenAPI (read 2026-11-11): `prompt` and
  `video_url` (required), 360p to 4k, and a continuation of 3 to 10 seconds
  (default 8). The response carries the whole extended video. A recorded
  3 s, 360p extension of fal's 5 s example clip billed
  `x-fal-billable-units` 4.956952 seconds (ac-bxz9xk).

- `run.geminiOmniFlash.v1p2.imageToVideo`
  (`POST https://fal.run/google/gemini-omni-flash/v1.2/image-to-video`) adds
  Gemini Omni Flash 1.2 image-to-video, a leaf on the `geminiOmniFlash.v1p2`
  object. The schema follows fal's queue OpenAPI (read 2026-11-11): `prompt`
  and `image_url` (required), an optional `end_image_url`, 3 to 15 seconds
  (default 8), 360p to 4k, 16:9 or 9:16. The descriptions cap an end-frame
  interpolation at 10 seconds; unbilled 422 probes found no field-level check
  of that cap, so the schema leaves it to upstream. A recorded 3 s, 360p call
  billed `x-fal-billable-units` 3.277456 seconds (ac-4xoxb6).

- `run.bytedance.seedance2p0.mini.textToVideo`
  (`POST https://fal.run/bytedance/seedance-2.0/mini/text-to-video`) adds
  Seedance 2.0 Mini text-to-video, the last leaf on the
  `bytedance.seedance2p0.mini` object. The schema follows fal's queue OpenAPI
  (read 2026-11-11): 2.0 Fast text-to-video's request without `bitrate_mode`,
  at 480p or 720p (default 720p) and 4 to 15 seconds or `auto`. A recorded
  4 s, 480p, square call billed `x-fal-billable-units` 38.8 (ac-e1ujc0).

- `run.bytedance.seedance2p0.mini.referenceToVideo`
  (`POST https://fal.run/bytedance/seedance-2.0/mini/reference-to-video`)
  adds Seedance 2.0 Mini reference-to-video, a leaf on the
  `bytedance.seedance2p0.mini` object. The schema follows fal's queue OpenAPI
  (read 2026-11-11): 2.0 Fast reference-to-video's request without
  `bitrate_mode`, with up to 9 images, 3 videos and 3 audio files (12 files at
  most, and audio only beside an image or video). A recorded 4 s, 480p,
  square call with the owned cat photo as its reference billed
  `x-fal-billable-units` 38.8 (ac-5qsajb).

- `run.geminiOmniFlash.v1p2.textToVideo`
  (`POST https://fal.run/google/gemini-omni-flash/v1.2/text-to-video`) adds
  Gemini Omni Flash 1.2 text-to-video, #6 on the 2026-11-11 text-to-video
  board, as a leaf on the `geminiOmniFlash.v1p2` object. The schema follows
  fal's queue OpenAPI (read 2026-11-11): `prompt` (required), 3 to 15 seconds
  (default 8), 360p to 4k, 16:9 or 9:16. A recorded 3 s, 360p call billed
  `x-fal-billable-units` 3.252469 seconds (ac-c9b83v).

- `run.geminiOmniFlash.v1p2.referenceToVideo`
  (`POST https://fal.run/google/gemini-omni-flash/v1.2/reference-to-video`)
  adds Gemini Omni Flash 1.2 reference-to-video, a leaf on the
  `geminiOmniFlash.v1p2` object. The schema follows fal's queue OpenAPI (read
  2026-11-11): `prompt` (required), up to ten `image_urls` and three
  `reference_video_urls` (each up to 15 s), and 3 to 15 seconds of output
  (default 8) at 360p, 720p, 1080p or 4k in 16:9 or 9:16. A recorded 3 s,
  360p call with the owned cat photo as its reference billed
  `x-fal-billable-units` 3.401161 seconds (ac-7tfowj).

- `run.bytedance.seedance2p0.mini.imageToVideo`
  (`POST https://fal.run/bytedance/seedance-2.0/mini/image-to-video`) adds
  Seedance 2.0 Mini image-to-video. It declares the
  `bytedance.seedance2p0.mini` object beside `fast` and `us`; the Mini
  reference-to-video and text-to-video leaves join it. The schema follows
  fal's queue OpenAPI (read 2026-11-11): 2.0 Fast image-to-video's request
  without `bitrate_mode`, at 480p or 720p (default 720p) and 4 to 15 seconds
  or `auto`. A recorded 4 s, 480p, square call from the owned cat photo
  billed `x-fal-billable-units` 38.8 (ac-1b5mco).

- `run.geminiOmniFlash.v1p2.edit`
  (`POST https://fal.run/google/gemini-omni-flash/v1.2/edit`) adds Gemini Omni
  Flash 1.2 video editing, #2 on the 2026-11-11 video-editing board. It
  declares the `geminiOmniFlash.v1p2` object on the existing `geminiOmniFlash`
  callable, as `v1p1` sits; the other 1.2 leaves join it. The schema follows
  fal's queue OpenAPI (read 2026-11-11): `prompt` (up to 20,000 characters)
  and `video_url` (a source of at most 15 s) are required, and `resolution` is
  360p, 720p, 1080p or 4k (default 720p). A recorded 360p edit of fal's 5 s
  example clip billed `x-fal-billable-units` 7.137917 seconds (ac-0k5eqv).

- `run.openai.gptImage2p6.flare.textToImage`
  (`POST https://fal.run/openai/gpt-image-2.6/flare/text-to-image`) adds GPT
  Image 2.6 Flare, #3 on the 2026-11-11 text-to-image board, as a leaf on the
  `openai.gptImage2p6.flare` object. The request matches Sunburst
  text-to-image's (fal's queue OpenAPI, read 2026-11-11): `reasoning_effort`,
  `gif` and `svg` output, `frame_count` and `frame_duration_ms` for GIFs, and
  `svg_model` for SVGs, open to `gpt-<version>[-<name>]` ids. A recorded call
  at quality low, reasoning_effort low, one square JPEG billed
  `x-fal-billable-units` 0.0217 (ac-na2744).

- `run.openai.gptImage2p6.flare.edit`
  (`POST https://fal.run/openai/gpt-image-2.6/flare/edit`) adds GPT Image 2.6
  Flare editing, #2 on the 2026-11-11 image-editing board. It declares the
  `openai.gptImage2p6.flare` object, which the Flare text-to-image leaf joins
  next. The request matches Sunburst edit's (fal's queue OpenAPI, read
  2026-11-11): up to 16 `image_urls`, `mask_url`, `markup_image_url`,
  `reasoning_effort`, and `gif` output with `frame_count` and
  `frame_duration_ms` (no `svg` here). A recorded edit of the owned cat photo at
  quality low, reasoning_effort low, one image billed `x-fal-billable-units`
  0.0232 (ac-0fkzgx).

- `run.openai.gptImage2p6.sunburst.edit`
  (`POST https://fal.run/openai/gpt-image-2.6/sunburst/edit`) adds GPT Image 2.6
  Sunburst editing, #1 on the 2026-11-11 image-editing board, as a leaf on the
  `openai.gptImage2p6.sunburst` object. The schema follows fal's queue OpenAPI
  (read 2026-11-11): up to 16 `image_urls`, `mask_url`, `markup_image_url`,
  `reasoning_effort`, and `gif` output with `frame_count` and
  `frame_duration_ms` (no `svg` here). A recorded edit of the owned cat photo at
  quality low, reasoning_effort low, one image billed `x-fal-billable-units`
  0.0232 (ac-qd2l6z).

- `run.openai.gptImage2p6.sunburst.textToImage`
  (`POST https://fal.run/openai/gpt-image-2.6/sunburst/text-to-image`) adds GPT
  Image 2.6 Sunburst, #1 on the 2026-11-11 text-to-image board. The schema
  follows fal's queue OpenAPI (read 2026-11-11). Against 2.5 it adds
  `reasoning_effort` (low, medium or high; default high), `gif` and `svg`
  output, `frame_count` and `frame_duration_ms` for GIFs, and `svg_model` for
  SVGs; `svg_model` stays open to `gpt-<version>[-<name>]` ids. This child
  declares the new `openai.gptImage2p6` namespace with its `sunburst` object. A
  recorded call at quality low, reasoning_effort low, one square JPEG billed
  `x-fal-billable-units` 0.0217 (ac-pns6xz).

- `run.bytedance.seedance2p5.us.textToVideo`, `.imageToVideo` and
  `.referenceToVideo` take `draft` (boolean, default `false`), as fal's queue
  OpenAPI documents for all three (read 2026-10-31): it renders a 480p preview
  whatever `resolution` says and returns the `draft_id` that
  `run.bytedance.seedance2p5.us.draft.complete` finishes at 1080p within 14
  days. Free 422 probes confirmed fal's validator takes a boolean `draft` on
  each and refuses a string (ac-8wmej3).

- Added Happy Horse 1.0 reference-to-video (`alibaba/happy-horse/reference-to-video`) as `run.alibaba.happyHorse.referenceToVideo`: a prompt and 1 to 9 reference `image_urls` (each an http(s) URL or a data URI, as fal's validator requires, at most 10 MB), five aspect ratios, 720p or 1080p (the default), and 3 to 15 s (ac-qy2sr1).

- Added Happy Horse 1.0 image-to-video (`alibaba/happy-horse/image-to-video`) as `run.alibaba.happyHorse.imageToVideo`: a first-frame `image_url` (an http(s) URL or a data URI, as fal's validator requires, at most 10 MB), an optional prompt, 720p or 1080p (the default), and 3 to 15 s (ac-leydts).

- Added Happy Horse 1.0 text-to-video (`alibaba/happy-horse/text-to-video`) as `run.alibaba.happyHorse.textToVideo`: v1.1's text-to-video fields with five aspect ratios (16:9, 9:16, 1:1, 4:3, 3:4), 720p or 1080p (the default), and 3 to 15 s (ac-4eryzy).

- Added Happy Horse video edit (`alibaba/happy-horse/video-edit`) as `run.alibaba.happyHorse.videoEdit`: a 3-60 s source video and an edit prompt, up to 5 reference images, 720p or 1080p (the default), and `audio_setting` `auto` or `origin`. The output keeps the source's length, capped at 15 s. Media URLs must be http(s) URLs or data URIs, as fal's validator requires (ac-5zdfnw).

- Added MiniMax H3 Max Turbo reference-to-video (`minimax/h3-max-turbo/reference-to-video`) as `run.minimax.h3MaxTurbo.referenceToVideo`: up to 9 image, 3 video and 3 audio references (12 in all) or an ordered `reference_conditions` list, 480P to 1080P, 0.92 to 15 s, without H3 Max's frame fields. The response reports `reference_tokens` (ac-88n2cz).

- Added Seedance 2.5 US draft completion (`bytedance/seedance-2.5/us/draft/complete`) as `run.bytedance.seedance2p5.us.draft.complete`, the US twin of the 2.5 completion: a `draft_id`, 1080p only, and three codecs. It is recorded on fal's free validator 422 only (ac-jjngde).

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

- Added MiniMax H3 image-to-video LoRA at `run.minimax.h3.imageToVideo.lora` (`POST https://fal.run/minimax/h3/image-to-video/lora`). Promotes the existing `imageToVideo` callable and adds `.lora`. Price is $0.0625 per second at 480P ($0.075 at 768P, $0.1625 at 2K, $0.20 at 4K). The recording uses `tests/fixtures/cat1.jpg`, duration 5, and resolution 480P. fal billed 5 seconds ($0.3125) (ac-jhn0kn).

- Added MiniMax H3 text-to-video LoRA at `run.minimax.h3.textToVideo.lora` (`POST https://fal.run/minimax/h3/text-to-video/lora`). Promotes the existing `textToVideo` callable and adds `.lora`. Price is $0.0625 per second at 480P ($0.075 at 768P, $0.1625 at 2K, $0.20 at 4K). The recording uses duration 5 and resolution 480P. fal billed 5 seconds ($0.3125) (ac-wulsa2).

- Added MiniMax H3 reference-to-video-audio LoRA trainer at `run.minimax.h3.ref2va.trainer` (`POST https://fal.run/minimax/h3/ref2va/trainer`). New `ref2va` key on the existing `minimax.h3` object. Price is $0.015 per training step (default 2000), with a 100-step floor. The recording uses `number_of_steps` 1 and fal billed 100 steps ($1.50) (ac-tarrln).

- Added MiniMax H3 first-last-frame LoRA trainer at `run.minimax.h3.flf2v.trainer` (`POST https://fal.run/minimax/h3/flf2v/trainer`). New `flf2v` key on the existing `minimax.h3` object. Price is $0.01 per training step (default 2000), with a 100-step floor. The recording uses `number_of_steps` 1 and fal billed 100 steps ($1.00) (ac-npoa6h).

- Added MiniMax H3 image-to-video LoRA trainer at `run.minimax.h3.i2v.trainer` (`POST https://fal.run/minimax/h3/i2v/trainer`). New `i2v` key on the existing `minimax.h3` object. Price is $0.01 per training step (default 2000), with a 100-step floor. The recording uses `number_of_steps` 1 and fal billed 100 steps ($1.00) (ac-emdulx).

- Added MiniMax H3 text-to-video LoRA trainer at `run.minimax.h3.t2v.trainer` (`POST https://fal.run/minimax/h3/t2v/trainer`). New `t2v` key on the existing `minimax.h3` object. Price is $0.005 per training step (default 2000). The recording uses `number_of_steps` 1 and fal billed 100 steps ($0.50) (ac-h8q5j7).

- Added Krea 3 text-to-image at `run.krea.v3.textToImage` (`POST https://fal.run/krea/v3/text-to-image`), a leaf under the `krea.v3` scaffold owned by the edit endpoint. low and medium both bill $0.025 per output megapixel. The recording uses reasoning_level low and a 1024x1024 output, with no reference images, and billed 1.0 megapixels ($0.025) (ac-uy20rg).

- Added Krea 3 edit at `run.krea.v3.edit` (`POST https://fal.run/krea/v3/edit`). This bead owns the new `krea.v3` scaffold. low and medium bill $0.025 per megapixel of the output plus each reference, counted at the output size when the reference pixels are not in the payload; high adds $0.125; ultra is a flat price by reference count. The recording uses reasoning_level low, a 1024x1024 output, and one `cat1.jpg` reference, and billed 1.75 megapixels ($0.04375) because the reference is smaller than the output (ac-t85sor).

- Added FLUX 3 Klein edit-image at `run.blackforestlabs.flux3.klein.editImage`, now callable with its LoRA variant still at `.lora`; its input is the LoRA endpoint's without `loras`. Pricing is dynamic: an edit of our cat photo at 256x256 billed 0.8889 megapixels at $0.009 while the card prices images per resolution tier (ac-eahf2q).

- Added FLUX 3 Klein text-to-image at `run.blackforestlabs.flux3.klein.textToImage`, now callable with its LoRA variant still at `.lora`; its input is the LoRA endpoint's without `loras`. Pricing is dynamic: a 256x256 image billed 0.8889 megapixels at $0.009 while the card prices images per resolution tier (ac-eahf2q).

- Added FLUX 3 Klein edit-image LoRA at `run.blackforestlabs.flux3.klein.editImage.lora`, reusing the shared edit schema and recording our trained edit LoRA with the owned cat photo (ac-6dfs70).

- Added FLUX 3 Klein base edit-image LoRA at `run.blackforestlabs.flux3.klein.base.editImage.lora`, with the shared edit schema and a recording using our trained edit LoRA and owned cat photo (ac-1rn8vm).

- Added FLUX 3 Klein text-to-image LoRA at `run.blackforestlabs.flux3.klein.textToImage.lora`, reusing the shared LoRA schema and our trained cat LoRA (ac-1a7zs9).

- Added FLUX 3 Klein base text-to-image LoRA at `run.blackforestlabs.flux3.klein.base.textToImage.lora`, with shared LoRA schemas and a recorded image using our trained cat LoRA (ac-uhklr9).

- Added FLUX 3 Klein base edit trainer at `run.blackforestlabs.flux3.klein.base.trainer.edit`, preserving the callable base trainer. Pricing is dynamic because the reference-image multiplier depends on the dataset ZIP contents (ac-9uj0pi).

- Added FLUX 3 Klein base trainer at `run.blackforestlabs.flux3.klein.base.trainer`, with its shared trainer schema and a recorded 100-step training run on the owned cat photo (ac-tra7ie).

- Added shared FLUX 3 Klein trainer and LoRA request schemas, response types and callable types (ac-v8q1o7). The six endpoints follow separately in ac-tra7ie, ac-9uj0pi, ac-uhklr9, ac-1a7zs9, ac-1rn8vm and ac-6dfs70.

- Added HeyGen Video Agent 3, dynamically priced (ac-egreqg).

- Added HeyGen Video Agent 2, dynamically priced (ac-8eqafo).

- Added Kling 4 video edit, dynamically priced (ac-j3wid6).

- Added Kling 4 reference-to-video, statically priced per requested second by resolution; video references warn (ac-jn033c).

- Added Kling 4 image-to-video, statically priced per requested second by resolution (ac-7e9ecr).

- Added Kling 4 text-to-video under a new `run.kling` namespace, statically priced per requested second by resolution (ac-dhxn43).

- Added HeyGen Filler Word Removal, dynamically priced (ac-zx7lj9).

- Added HeyGen Translate Precision, dynamically priced (ac-2dfgvj).

- Added HeyGen Translate Speed, dynamically priced (ac-hzil38).

- Added HeyGen Lipsync Precision, dynamically priced (ac-k8hxp1).

- Added HeyGen Lipsync Speed, dynamically priced (ac-cjtbhw).

- Added HeyGen Avatar 5 digital twin, dynamically priced (ac-tsxf3o).

- Added HeyGen Avatar 4 image-to-video, dynamically priced (ac-fh66p2).

- Added HeyGen Avatar 4 digital twin, dynamically priced (ac-0y2ni6).

- Added HeyGen Avatar 3 digital twin, dynamically priced (ac-5jmpds).

- Added HeyGen Video reference-to-video, statically priced per requested second by resolution (ac-habde4).

- Added HeyGen Video image-to-video, statically priced per requested second by resolution (ac-3bshuk).

- Added HeyGen Video text-to-video, statically priced per requested second by resolution (ac-djhegp).

- Added Ideogram Vector text-to-vector, statically priced per SVG by quality (ac-h61hu4).

- Added Ideogram Vector image-to-vector, statically priced per SVG (ac-hsbaox).

- Added HeyGen Voice Turbo text-to-speech, statically priced per input character (ac-52hhep).

- Added HeyGen Voice text-to-speech, statically priced per input character (ac-7wb7u7).

- Added FLUX 3 Max text-to-video (ac-h9hyir).
- Added FLUX 3 Max image-to-video (ac-h9hyir).
- Added FLUX 3 Max keyframes-to-video (ac-h9hyir).

- Added Bria Fibo 2 edit with up to four reference images and structured VGL.

- Added Bria Fibo 2 generate with structured VGL prompts and image pricing.

- Added Meshy 6 Lite retexture (ac-ikf3fv).

- Added Seedance 2.5 draft completion, dynamically priced (ac-z0ypw0).

- Added Seedance 2.5 US reference-to-video, dynamically priced (ac-w1gw28).

- Added Seedance 2.5 US image-to-video, dynamically priced (ac-xlcv74).

- Added Seedance 2.5 US text-to-video, dynamically priced (ac-x3uiho).

- Added Seedance 2.0 US reference-to-video, dynamically priced (ac-1c62os).

- Added Seedance 2.0 US image-to-video, dynamically priced (ac-1ld8kd).

- Added Seedance 2.0 US text-to-video, dynamically priced (ac-likism).

- Added MiniMax H3 Max 16-bit Pixel styled text-to-video (ac-pw3eda).

- Added MiniMax H3 Max Hand Drawn styled text-to-video (ac-11zsm1).

- Added MiniMax H3 Max Low Poly styled text-to-video (ac-56zvuw).

- Added MiniMax H3 Max Retro Toon 70s styled text-to-video (ac-tq3j9l).

- Added MiniMax H3 Max VHS styled text-to-video (ac-nt16hd).

- Added PixVerse VibeMV music video (ac-bk3129).

- Added Pixelcut Looping Video image-to-video (ac-wmv97x).

- Added Grok Voice voice reply, dynamically priced (ac-zput7x).

- Added FLUX 3 Action SO-101 robot action, dynamically priced (ac-l079w5).
- Added OpenRouter Router decisions, dynamically priced (ac-gohbne).
- Added Creatify Boreal text-to-video (ac-7dbhic).
- Added VEED Clean Audio audio clean-up (ac-asjuop).
- Added Kling O3 Standard image-to-video (ac-7emr38).

- Added FLUX.2 Flex text-to-image, dynamically priced (ac-ip1jtk).

- Added Kandinsky 6.0 Pro image-to-video, dynamically priced (ac-ty4ptz).

- Added Kandinsky 6.0 Pro text-to-video, dynamically priced (ac-1d4azs).

- Added Kandinsky 6.0 Lite image-to-video, dynamically priced (ac-joik9a).

- Added Kandinsky 6.0 Lite text-to-video, dynamically priced (ac-hz8o8g).

- Added Kandinsky 6.0 VSR Lite video upscaling, dynamically priced (ac-bx8k98).

- Added Kandinsky 6.0 VSR video upscaling, dynamically priced (ac-tajy82).

- Added MiniMax H3 Max relight (ac-chupol).

- Added Vidu Q4 reference-to-video (ac-qpennr).

- Added Vidu Q4 image-to-video (ac-wz3s2z).

- Added Nano Banana 2.1 edit, dynamically priced (ac-tw5y06).

- Added Nano Banana 2.1 text-to-image, dynamically priced (ac-ntkbit).

- Added Mureka podcast generation, dynamically priced (ac-0v1x2x).

- Added Mureka song generation (ac-6pa6if).

- Added Mureka instrumental generation, dynamically priced (ac-4xhisw).

- Added Mureka lyrics generation (ac-e9on10).

- Added Mirelo SFX 2.0 video-to-video, dynamically priced (ac-ltve83).

- Added Mirelo SFX 2.0 video-to-audio, dynamically priced (ac-qwv5yi).

- Added Mirelo SFX 2.0 text-to-audio, dynamically priced (ac-ity0w3).

- Added Marigold V2 depth (ac-7r67ib).

- Added Bria Guided Remove Background background removal (ac-qhznxn).

- Added Bria Fibo Edit 1.5 expand (ac-p98k0z).

- Added Ray 3.2 text-to-video, dynamically priced (ac-mkruvv).

- Added Ray 3.2 image-to-video (ac-fst1vy).

- Added Ray 3.2 video-to-video (ac-um1cp6).

- Added Ray 3.2 reframe, dynamically priced (ac-yvzwpr).

- Added Cosmos 3 Super text-to-image (ac-gih33k).

- Added Cosmos 3 Super image-to-video (ac-1eow45).

- Added MAI Image 2.5 Pro edit, dynamically priced (ac-97k3vy).

- Added MAI Image 2.5 Pro, dynamically priced (ac-51rxwv).

- Added GPT Image 2.5 Flare text-to-image, dynamically priced (ac-8g3qfn).

- Added GPT Image 2.5 Flare edit, dynamically priced (ac-rnheo2).

- Added GPT Image 2.5 Sunburst text-to-image, dynamically priced (ac-1ylhf6).

- Added GPT Image 2.5 Sunburst edit, dynamically priced (ac-pgig3k).

- Added Muse Image edit (ac-nk9nff).

- Added Muse Image text-to-image (ac-4h1r8i).

- Added ElevenLabs Music v2.5 (ac-rrv8xf).

- Added Bria Fibo Gen 1.5 text-to-image (ac-0i2xq1).

- Added Bria Fibo Edit 1.5 edit (ac-we6juy).

- Added FLUX 3 edit-video (ac-6r7fak).

- Added Happy Horse 1.1 text-to-video (ac-crtskn).

- Added Happy Horse 1.1 image-to-video (ac-wadecc).

- Added Happy Horse 1.1 reference-to-video (ac-rh4pwl).

- Added Qwen Audio 3 text-to-speech (ac-n2pi30).

- Added Kling v3 Turbo Pro image-to-video (ac-o17c19).

- Added Kling v3 Turbo Pro text-to-video (ac-i5inny).

- Added Kling v3 Turbo Standard image-to-video (ac-bo14y6).

- Added Kling v3 Turbo Standard text-to-video (ac-rjmitu).

- Added Lightricks LTX-2.5 Fast audio-to-video (ac-oudg7o).

- Added Lightricks LTX-2.5 Pro audio-to-video (ac-l1lqa4).

- Added Lightricks LTX-2.5 Pro text-to-video (ac-ep4zx8).

- Added Lightricks LTX-2.5 Fast text-to-video (ac-jhmwuh).

- Added Gemini Omni Flash 1.1 text-to-video, dynamically priced (ac-o4pjug).

- Added Gemini Omni Flash 1.1 image-to-video, dynamically priced (ac-qkzpsi).

- Added Gemini Omni Flash 1.1 reference-to-video, dynamically priced (ac-vvcfyg).

- Added Gemini Omni Flash 1.1 edit, dynamically priced (ac-5lwz1w).

- Added Grok Imagine Video 1.5 image-to-video (ac-x3few1).

- Added Grok Imagine Video 1.5 text-to-video (ac-ym2457).

- Added MiniMax H3 Max Turbo text-to-video (ac-5rjh2s).

- Added MiniMax H3 Max Turbo image-to-video (ac-hsfjn8).

- Added MiniMax H3 Max lip-sync image-to-video, dynamically priced (ac-sgp4mn).

- Added MiniMax H3 Max 3D-to-video, dynamically priced (ac-vwqc0l).

- Added MiniMax H3 Max reference-to-video, dynamically priced (ac-ibp1q7).

- Added MiniMax H3 Max camera controls (ac-7xfptq).

- Added MiniMax H3 Max text-to-video (ac-jg4hws).

- Added MiniMax H3 Max image-to-video (ac-k83o5s).

- Added MiniMax H3 Max video extension, dynamically priced (ac-b5tt8y).

- Added Bria Fibo Edit 1.5 Product Holding (ac-6d3gzy).

- Added Bria Fibo Edit 1.5 Virtual Try On (ac-lkly44).

- Added Google Lyria 3.5 (ac-1kvnsa).

- Added Meshy 7.1 Multi Image To 3d (ac-aeqvyg).

- Added Meshy 7.1 Image To 3d (ac-gnq3x2).

- Added Meshy 7.1 Text To 3d (ac-jtpt24).

- Added Recraft 4.1 Flash Text To Image (ac-eq9oma).

- Added Tripo3d P2 Image To 3d (ac-4wypts).

- Added Tripo3d P2 Text To 3d (ac-p2s677).

- Added Bytedance Seedream V5 Flash Text To Image (ac-iodwot).

- Added Bytedance Seedream V5 Flash Edit (ac-a25hdg).

- Added Bytedance Seedream V5 Flash Layerize (ac-ent0d5).

- Added Google Gemini 3.8 Flash Lite TTS (ac-grh4og).

- Added Google Gemini 3.8 Flash TTS (ac-zoogdb).

- Added Elevenlabs TTS Eleven V4 (ac-5zfk2j).

- Added Elevenlabs TTS Eleven V4 Turbo (ac-y9s1h4).

- Added Minimax H3 Max Insert Video (ac-od99em).

- Added Ideogram 4.5 (ac-c93rsx).

- Added Ideogram 4.5 editing with masks, reference images, precision and size
  constraints, queue schema metadata, and quality-based per-image pricing.

- Added Grok Imagine Video 1.5 Lite image-to-video with typed schema metadata,
  queue registry support, and pricing including the input-image charge.

- Added FLUX 3 text-to-image with the documented output controls, typed
  response, queue registration, and dynamic pricing discovery.

- Added FLUX 3 image editing with 1–10 references, complete output controls,
  typed schema/response, queue registration, and dynamic pricing discovery.

- Added MiniMax H3 Max Recast with strict request metadata, typed response,
  queue registry support, and output-duration pricing using cost hints.

- Added Grok Imagine Video 1.5 Lite text-to-video with typed schema metadata,
  queue registry support, and pricing for all three resolutions.

- Added MiniMax H3 Max Turbo video extension with typed request/response,
  queue schema registration, and continuation-duration pricing by resolution.

- Separate `z.input` and `z.output` request aliases for every model schema.
- A typed endpoint-to-input map for generic queue submissions.

### Changed

- Widen `FalMurekaApiGenerateInstrumentalRequestSchema` (`run.mureka.api.generate.instrumental`, `mureka/api/generate/instrumental`) with optional nullable `duration` (integer 120–300 seconds; upstream documents it for models 9.5 and 9.6, kept in the description) and refine to reject combining `duration` with `instrumental_id`, matching fal's live queue OpenAPI re-read 2026-12-26 (`pnpm run check:fal-schema-drift` clears the `MISSING duration` line). Not breaking: `duration` is optional (ac-u3tokt).

- Widen `FalNanoBanana3EditRequestSchema` (`run.nanoBanana3.edit`, `google/nano-banana-3/edit`) with optional nullable `image_size` — accepting `"square_hd"`, `"square"`, `"portrait_4_3"`, `"portrait_16_9"`, `"landscape_4_3"`, `"landscape_16_9"`, or `{ width, height }` integers (`1..14142`, default `512`, total area `262,144..4,194,304` pixels and aspect ratio `1:8..8:1`) — and refine to reject combining `image_size` with `mask_url`, matching fal's live queue OpenAPI re-read 2026-12-23 (`pnpm run check:fal-schema-drift` reports zero drift). Not breaking: `image_size` is optional (ac-c5rrkw).

- Widen `FalMurekaApiGenerateSongRequestSchema` (`run.mureka.api.generate.song`) and `FalMurekaApiGenerateInstrumentalRequestSchema` (`run.mureka.api.generate.instrumental`) with optional `num_outputs` (integer 1–3, default 1; each output billed separately), and add `FalMurekaGeneratedSong` plus optional `songs?: FalMurekaGeneratedSong[]`, `wav_audio`, and `flac_audio` to `FalMurekaApiGenerateSongResponse` and `FalMurekaApiGenerateInstrumentalResponse`, matching fal's live queue OpenAPI re-read 2026-12-23 (`pnpm run check:fal-schema-drift` clears both MISSING lines). Not breaking: every new request and response field is optional (ac-gs5mft).

- Widen `prompt` maxLength on all five Meta Muse Video 2 request schemas to match fal's live queue OpenAPI (re-read 2026-12-19): `FalMetaMuseVideo2TextToVideoRequestSchema`, `FalMetaMuseVideo2ReferenceToVideoRequestSchema`, `FalMetaMuseVideo2VideoToVideoRequestSchema`, and `FalMetaMuseVideo2ContinueVideoRequestSchema` accept up to 32,000 characters (was 10,000), and `FalMetaMuseVideo2ImageToVideoRequestSchema` accepts up to 31,964 characters (was 9,964). `pnpm run check:fal-schema-drift` reports zero drift on all five routes (ac-ud5wz9).

- Widen `FalKreaV3TextToImageRequestSchema` (`run.krea.v3.textToImage`) `reasoning_level` to `["low", "medium", "high"]` (retaining `"low"` and `model` for backwards compatibility; free 422 probes on 2026-12-18 confirmed the live runtime still accepts `"low"` on both `krea/v3/text-to-image` and `krea/v3/edit`) and update the `reasoning_level` field descriptions on both `krea/v3/text-to-image` and `krea/v3/edit` to the per-image card rates ($0.03 at 1K / $0.06 above 1K, high +$0.02; edit references +$0.02 at 1K / +$0.07 above 1K; ultra +$0.20, $0.06 output, $0.07 for the first four references and $0.02 past four at any size). Recorded a minimal 1024×1024 `high`-reasoning text-to-image fixture (`fal/krea-v3-text-to-image-high`), which billed `x-fal-billable-units: 2.0` ($0.05, confirmed by wallet delta $0.050000000) (ac-2xmsh9).

- Widen the five HappyWan Prime routes (`run.alibaba.happyWan.prime.{imageToVideo,editVideo,textToVideo,referenceToVideo,extendVideo}`) with dedicated `FalAlibabaHappyWanPrime*RequestSchema` schemas and request types adding `resolution: "4k"` (`480p`|`720p`|`1080p`|`4k`, default `1080p`) and optional `hdr` (boolean, default `false`), with a refine rejecting `hdr: true` unless `resolution` is `"4k"`. Plain HappyWan and HappyWan Prime US remain on the existing 480p–1080p schemas. `pnpm run check:fal-schema-drift` reports zero drift on all five Prime routes. The recorded 2 s 4K text-to-video call (`hdr` omitted) returned a 2.04 s 3840x2160 MP4 in 99 s and billed `x-fal-billable-units` `20.4` ($0.51 at the 50% offer, $1.02 list) (ac-1zr3gb).

- Widen eight audio and music request schemas to the optional inputs fal's live queue OpenAPI lists, re-read on 2026-12-11 (ac-38j59r). `run.mureka.api.generate.song` takes `output_format` (`mp3`, the default, `wav` or `flac`), `duration` (whole seconds from 120 to 300; upstream documents it for `mureka-9.5` only, which the schema leaves to its description) and `enable_safety_checker`. `run.mureka.api.generate.instrumental` takes `output_format` and `enable_safety_checker`. `run.google.gemini3p8FlashTts`, `run.google.gemini3p8FlashLiteTts`, `run.elevenlabs.tts.elevenV4Turbo`, `run.elevenlabs.tts.elevenV4`, `run.google.lyria3p5` and `run.elevenlabs.music.v2p5` take `enable_safety_checker` (default `true`). Both Gemini TTS schemas are strict, so their `.schema` rejected the field before. `pnpm run check:fal-schema-drift` reports no MISSING field on any of the eight. Not breaking: every new field is optional.

- **Breaking:** `bria/guided-remove-background` requires `image_url`
  (ac-j3d6ki.1). fal's live queue OpenAPI Input defaults it to Bria's own
  sample photo, and the schema mirrored that default, so a request without a
  source image passed validation and fal processed and billed the sample.
  `.schema.parse()` now rejects a payload without `image_url`, and typed
  payloads that omit it no longer compile. Migration: pass the source image
  as `image_url`.
- **Breaking:** the nine non-US Seedance 2.0, 2.0 Fast and 2.5 request
  schemas follow fal's live queue OpenAPI Inputs (read 2026-10-17, ac-f6nytq).
  `seed` is no longer declared on
  `bytedance/seedance-2.0/{text,image,reference}-to-video`,
  `bytedance/seedance-2.0/fast/{text,image,reference}-to-video` and
  `bytedance/seedance-2.5/{text,image}-to-video`, whose live Inputs dropped
  it, so `.schema.parse()` strips it there.
  `bytedance/seedance-2.5/reference-to-video` keeps `seed` as an integer or
  `null`. `bytedance/seedance-2.5/image-to-video` narrows `aspect_ratio` to
  the live const `"auto"`, since the output follows the input image. Typed
  payloads that set either field no longer compile. In the parsed types,
  `end_user_id` and `end_image_url` may now be `null`, and so may the 2.5
  image- and reference-to-video `prompt`, which may also be `undefined`.
  Migration: drop `seed` from those eight payloads, and omit `aspect_ratio`
  or pass `"auto"` on 2.5 image-to-video.
- The same nine schemas gain the rest of the live Inputs:
  - All nine take `bitrate_mode` (`standard` or `high`) and `codec` (`auto`,
    `H264` or `H265`).
  - 2.0 `resolution` adds `1080p` and `4k`.
  - The three 2.5 schemas take `draft`, and their response types gain
    `draft_id`. 2.5 reference-to-video also takes `task` (`reference`,
    `editing` or `extension`).
  - `end_user_id` and `end_image_url` accept `null`.
  - 2.5 image-to-video requires only `image_url`, and 2.5 reference-to-video
    requires nothing.
  - 2.0 and 2.0 Fast reference-to-video now enforce two rules documented in
    their field descriptions: at most 12 files across all modalities, and
    audio references only beside an image or video. `.schema.parse()`
    rejects payloads that break them.
  - 2.5 reference-to-video drops its audio rule, which its live Input does
    not document.

### Removed

- **Breaking:** 15 endpoints that fal has withdrawn, each with its `post.run`
  twin, its `FAL_ENDPOINT_REQUEST_SCHEMAS` entry, and its request schema and
  types. A call could only fail: on 2026-12-24 `fal.run/<id>` and
  `queue.fal.run/<id>` answered 404 `Application "..." not found` to a request
  with no key, as a made-up app does, where a live app answers 401. Their model
  pages and queue OpenAPI answer 404 too, and fal's model catalog (1,500 ids)
  neither lists them nor names a replacement. Also gone: the
  `FalRunKandinsky6LiteNamespace`, `FalRunKandinsky6VsrNamespace`,
  `FalRunMicrosoftMaiImage2p5ProNamespace`, `FalRunMinimaxH3MaxStylesNamespace`
  and `FalRunFlux3ActionNamespace` types (ac-5z9sau). To migrate:
  - `run.gptImage1p5` (`fal-ai/gpt-image-1.5`): use
    `run.openai.gptImage2p6.sunburst.textToImage` or `.flare.textToImage`.
    OpenAI shut the model down on 2026-12-01 and lists GPT Image 2.6 as its
    replacement.
  - `run.gptImage1p5.edit` (`fal-ai/gpt-image-1.5/edit`): use
    `run.openai.gptImage2p6.sunburst.edit` or `.flare.edit`.
  - `run.kandinsky6Lite.textToVideo` (`fal-ai/kandinsky6-lite/text-to-video`):
    use `run.kandinsky6Pro.textToVideo`, the larger model.
  - `run.kandinsky6Lite.imageToVideo` (`fal-ai/kandinsky6-lite/image-to-video`):
    use `run.kandinsky6Pro.imageToVideo`.
  - `run.kandinsky6Vsr` (`fal-ai/kandinsky6-vsr`) and `run.kandinsky6Vsr.lite`
    (`fal-ai/kandinsky6-vsr/lite`): fal now serves `kandinsky/video-sr/v2`,
    which apicity does not wrap yet.
  - `run.microsoft.maiImage2p5Pro` (`microsoft/mai-image-2.5-pro`): use
    `run.microsoft.maiImage2p7.textToImage`.
  - `run.microsoft.maiImage2p5Pro.edit` (`microsoft/mai-image-2.5-pro/edit`):
    use `run.microsoft.maiImage2p7.edit`.
  - `run.minimax.h3Max.styles.sixteenBitPixel`, `.handDrawn`, `.lowPoly`,
    `.retroToon70s` and `.vhs` (`minimax/h3-max/styles/*`): no replacement. Ask
    for the look in the prompt of `run.minimax.h3Max.textToVideo`.
  - `run.nvidia.cosmos3Super.textToImage` (`nvidia/cosmos-3-super/text-to-image`):
    no replacement. `run.nvidia.cosmos3Super.imageToVideo` stays.
  - `run.flux3Action.so101` (`fal-ai/flux-3-action/so101`): no replacement.

- **Breaking:** `run.creatify.boreal`, with its `post.run` twin, its
  `FAL_ENDPOINT_REQUEST_SCHEMAS` entry, `FalCreatifyBorealRequestSchema`, the
  `FalCreatifyBoreal*` types and `FalRunCreatifyNamespace`. fal has withdrawn
  Creatify Boreal, so a call could only fail. On 2026-12-20
  `fal.run/creatify/boreal` and `queue.fal.run/creatify/boreal` answered 404
  `Application "boreal" not found` to a request with no key, as a made-up app
  does, where a live app answers 401. Its model page and queue OpenAPI answer 404
  too, and fal's model catalog (1,478 ids) neither lists it nor names a
  replacement. Creatify still sells Boreal on its own API
  (`api.creatify.ai/api/boreal/`), which apicity does not wrap (ac-alzmn9).

- **Breaking:** `run.sora2.textToVideo` and `run.sora2.imageToVideo`, with their
  `post.run` twins, `FAL_ENDPOINT_REQUEST_SCHEMAS` entries, the `FalSora2*`
  schemas and types, and `FalRunSora2Namespace`. Sora 2 is retired, so a call
  could only fail. OpenAI removed it from its API on 2026-09-24 and names no
  replacement. On 2026-11-04 `fal.run/fal-ai/sora-2/*` answered 404 `Application
"sora-2" not found` to a request with no key, as a made-up app does, where a
  live app answers 401. fal's model pages, queue OpenAPI and price list answer
  404 too (ac-jgqanj).

### Fixed

- Declare `ws` `^8.23.4` (was `^8.23.2`). 8.23.4 is the first release that fixes two high advisories: GHSA-8862-65x6-997w (decompression goes on after the payload limit is exceeded) and GHSA-25qv-j4h4-x525 (many tiny buffered chunks block the event loop). If your lockfile holds an older `ws` 8.x, update it to 8.23.4 or later. Exports and types are unchanged. The `ws` client is also stricter while it connects: it now fails on a 1xx answer other than 101 and on an invalid `permessage-deflate` answer (ac-nzpsod).

- Declare `ws` `^8.23.2` (was `^8.23.0`). 8.23.2 is the first release that fixes GHSA-rx28-c24h-x234 (high), a memory exhaustion through fragmented messages. If your lockfile holds an older `ws` 8.x, update it to 8.23.2 or later. Exports, types and behaviour are unchanged (ac-lqj7lj).

- Finished and failed requests now remove their abort listener from the caller's `AbortSignal` in `finally`, and leaving a stream early now closes the connection so the provider stops sending. Before, `attachAbortHandler` registered an anonymous listener that was never detached, so reusing one long-lived `AbortSignal` accumulated one listener and `AbortController` closure per call (ac-nr4d2c).

- Requests whose raw address path contains a `.` or `..` segment (including percent-encoded `%2e` / `%2E` forms) are now refused before `fetch` resolves them, so an id of `.` or `..` cannot move a call onto another resource (ac-pa5rn5).

- Ids in an address are escaped. One with a slash, a question mark or a number sign in it made the call reach another address. If you escaped one yourself, pass it as it is now. This covers queue requests and stored payloads. In a queue `endpoint_id` and in the paths of serverless files each part is escaped and the slashes stay, so a file name may hold a `?` or a `#` (ac-hs6fqf).

- An error no longer quotes a credential that has a line break or NUL character inside, such as an API key read from a file with two lines. Node's `fetch` quotes such a header value, and this package copied its text. The request is now refused before `fetch` sees it, with an error that names the header only (ac-xe33p6).

- `get.v1.models.requests.payloads` no longer sends DELETE, which erases the stored input and output of a request for good. fal has no GET there, so the call sends nothing and rejects with a `FalError` (status 405), and it is marked `@deprecated`. To erase them, call `v1.models.requests.payloads`, which sends DELETE as before (ac-1fu8xu).

- `xai.grokImagineImage` and `qwenImage` name the URLs they post to. Their
  URL comments and `scripts/endpoint-docs.tsv` rows said
  `POST https://api.fal.ai/v1/xai/grok-imagine-image` and
  `POST https://api.fal.ai/v1/fal-ai/qwen-image`, but the leaves post to
  `https://fal.run/xai/grok-imagine-image` and
  `https://fal.run/fal-ai/qwen-image`, so the README and the CLI catalog
  named the wrong URLs. Their docs links now point at each model's API page
  on fal.ai instead of the generic https://docs.fal.ai. No fal leaf comment
  names api.fal.ai/v1 for a model endpoint any more (ac-nacco3).

- `gptImage1p5` names the URL it posts to. Its URL comment and its
  `scripts/endpoint-docs.tsv` row said
  `POST https://api.fal.ai/v1/fal-ai/gpt-image-1.5`, but the leaf posts to
  `https://fal.run/fal-ai/gpt-image-1.5`, so the README and the CLI catalog
  named the wrong URL. The docs link of `gptImage1p5` and
  `gptImage1p5.edit` now points at the model's API page on fal.ai instead
  of the generic https://docs.fal.ai (ac-annrf9).

## [0.1.0] - 2026-05-16

### Added

- Initial release.
