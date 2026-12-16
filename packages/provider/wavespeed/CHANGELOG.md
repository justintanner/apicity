# Changelog

## [Unreleased]

### Added

- Add `api.v3.blackForestLabs.flux3p1Video.videoEdit`, declaring the new `api.v3.blackForestLabs.flux3p1Video` namespace under `api.v3.blackForestLabs` (`WaveSpeedBlackForestLabsFlux3p1VideoNamespace`, `WaveSpeedBlackForestLabsFlux3p1VideoVideoEditMethod`, `WaveSpeedBlackForestLabsFlux3p1VideoVideoEditRequest`, `WaveSpeedBlackForestLabsFlux3p1VideoVideoEditRequestSchema`) for FLUX 3.1 Video edit. The request schema follows WaveSpeed's published schema: required `video` (only the first 20 s are used) and `prompt`, optional `images` (up to 7 reference image URLs), `resolution` (`720p`/`1080p`/`2k`/`4k`, default `720p`) and `mode` (`quality`/`fast`, default `quality`). There is no `duration` field (ac-5nfmu3).

- Add `api.v3.pixverse.pixverseV7.referenceToVideo` as a leaf on the existing `api.v3.pixverse.pixverseV7` namespace (`WaveSpeedPixversePixverseV7ReferenceToVideoMethod`, `WaveSpeedPixversePixverseV7ReferenceToVideoRequest`, `WaveSpeedPixversePixverseV7ReferenceToVideoRequestSchema`) for PixVerse V7 reference-to-video. The request schema follows WaveSpeed's published schema: required `prompt` (at most 20,000 characters) and optional `images` (up to 30 objects with `image`, optional `ref_name` and `type` `subject`/`background`), `videos` (up to 5 URLs), `audios` (up to 5 URLs), `aspect_ratio` (`auto` or eight ratios, default `auto`), `resolution` (`480p`/`720p`/`1080p`/`2k`, default `720p`), `duration` (3–60 s, default 5), `generate_audio_switch` (default true) and `seed` (0–2147483647). The published schema requires no reference, so none is enforced (ac-vq9e3p).

- Add `api.v3.pixverse.pixverseV7.imageToVideo` as a leaf on the existing `api.v3.pixverse.pixverseV7` namespace (`WaveSpeedPixversePixverseV7ImageToVideoMethod`, `WaveSpeedPixversePixverseV7ImageToVideoRequest`, `WaveSpeedPixversePixverseV7ImageToVideoRequestSchema`) for PixVerse V7 image-to-video. The request schema follows WaveSpeed's published schema: required `prompt` (at most 20,000 characters) and `image` (image to animate; the video keeps its aspect ratio), optional `resolution` (`480p`/`720p`/`1080p`/`2k`, default `720p`), `duration` (3–60 s, default 5), `generate_audio_switch` (default true) and `seed` (0–2147483647) (ac-hm52pa).

- Add `api.v3.pixverse.pixverseV7.textToVideo` on a new `api.v3.pixverse` namespace (`WaveSpeedPixverseNamespace`, `WaveSpeedPixversePixverseV7Namespace`, `WaveSpeedPixversePixverseV7TextToVideoMethod`, `WaveSpeedPixversePixverseV7TextToVideoRequest`, `WaveSpeedPixversePixverseV7TextToVideoRequestSchema`) for PixVerse V7 text-to-video. The request schema follows WaveSpeed's published schema: required `prompt` (at most 20,000 characters), optional `aspect_ratio` (eight ratios, default `16:9`), `resolution` (`480p`/`720p`/`1080p`/`2k`, default `720p`), `duration` (3–60 s, default 5), `generate_audio_switch` (default true) and `seed` (0–2147483647) (ac-p3reaj).

- Add `api.v3.alibaba.happywanPrime.talkingAvatar` as a leaf on the existing `api.v3.alibaba.happywanPrime` namespace (`WaveSpeedAlibabaHappywanPrimeTalkingAvatarMethod`, `WaveSpeedAlibabaHappywanPrimeTalkingAvatarRequest`, `WaveSpeedAlibabaHappywanPrimeTalkingAvatarRequestSchema`) for HappyWan Prime talking avatar. WaveSpeed publishes the same input schema as HappyWan talking avatar, so the request schema reuses its fields: required `image` (URL of the portrait to animate) and `audio` (URL of a 2–45 s speech recording; only the first 45 s of a longer one are processed), optional `prompt` (expression and movement guidance, at most 5,000 characters) and `resolution` (`480p`/`720p`/`1080p`, default `720p`). There is no duration field: the video follows the audio's length (ac-pck2mz).

- Add `api.v3.alibaba.happywan.talkingAvatar` as a leaf on the existing `api.v3.alibaba.happywan` namespace (`WaveSpeedAlibabaHappywanTalkingAvatarMethod`, `WaveSpeedAlibabaHappywanTalkingAvatarRequest`, `WaveSpeedAlibabaHappywanTalkingAvatarRequestSchema`) for HappyWan talking avatar. The request schema follows WaveSpeed's published schema: required `image` (URL of the portrait to animate) and `audio` (URL of a 2–45 s speech recording; only the first 45 s of a longer one are processed), optional `prompt` (expression and movement guidance, at most 5,000 characters) and `resolution` (`480p`/`720p`/`1080p`, default `720p`). There is no duration field: the video follows the audio's length (ac-mf3s11).

- Add `api.v3.alibaba.happywanPrime.motionControl` as a leaf on the existing `api.v3.alibaba.happywanPrime` namespace (`WaveSpeedAlibabaHappywanPrimeMotionControlMethod`, `WaveSpeedAlibabaHappywanPrimeMotionControlRequest`, `WaveSpeedAlibabaHappywanPrimeMotionControlRequestSchema`) for HappyWan Prime motion control. WaveSpeed publishes the same input schema as HappyWan motion control, so the request schema reuses its fields and its rule: required `video` (URL of a 2–45 s motion reference video; longer clips use the first 45 s), optional `reference_images` (up to 50 URLs; first image is the character), optional `prompt` (at most 5,000 characters), `resolution` (`480p`/`720p`/`1080p`, default `720p`) and `generate_audio` (default true; false keeps the reference video's audio track), with at least one reference image or a non-empty character prompt. There is no duration field: the output follows the reference video's length (ac-bbz9pt).

- Add `api.v3.alibaba.happywan.motionControl` as a leaf on the existing `api.v3.alibaba.happywan` namespace (`WaveSpeedAlibabaHappywanMotionControlMethod`, `WaveSpeedAlibabaHappywanMotionControlRequest`, `WaveSpeedAlibabaHappywanMotionControlRequestSchema`) for HappyWan motion control: required `video` (URL of a 2–45 s motion reference video; longer clips use the first 45 s), optional `reference_images` (up to 50 URLs; first image is the character), optional `prompt` (at most 5,000 characters), `resolution` (`480p`/`720p`/`1080p`, default `720p`) and `generate_audio` (default true; false keeps the reference video's audio track). The schema requires at least one reference image or a non-empty character prompt, as the field docs do. There is no duration field: the output follows the reference video's length (ac-4ovk91).

- Add `api.v3.alibaba.happywanPrime.videoExtend` as a leaf on the existing `api.v3.alibaba.happywanPrime` namespace (`WaveSpeedAlibabaHappywanPrimeVideoExtendMethod`, `WaveSpeedAlibabaHappywanPrimeVideoExtendRequest`, `WaveSpeedAlibabaHappywanPrimeVideoExtendRequestSchema`) for HappyWan Prime video extend. WaveSpeed publishes the same input schema as HappyWan video extend, so the request schema reuses its fields: required `prompt` (at most 5,000 characters) and `video` (URL of a source at least 2 s long), optional `direction` (`forward`/`backward`/`both`, default `forward`), `resolution` (`480p`/`720p`/`1080p`, default `720p`), `duration` (integer 2–45 s of new content, default 5; the source's rounded-up length plus this must not exceed 45 s) and `generate_audio` (default true) (ac-rufw6v).

- Add `api.v3.alibaba.happywan.videoExtend` as a leaf on the existing `api.v3.alibaba.happywan` namespace (`WaveSpeedAlibabaHappywanVideoExtendMethod`, `WaveSpeedAlibabaHappywanVideoExtendRequest`, `WaveSpeedAlibabaHappywanVideoExtendRequestSchema`) for HappyWan video extend: required `prompt` (at most 5,000 characters) and `video` (URL of a source at least 2 s long), optional `direction` (`forward`/`backward`/`both`, default `forward`), `resolution` (`480p`/`720p`/`1080p`, default `720p`), `duration` (integer 2–45 s of new content, default 5; the source's rounded-up length plus this must not exceed 45 s) and `generate_audio` (default true) (ac-vcpm9o).

- Add `api.v3.alibaba.happywanPrime.referenceToVideo` as a leaf on the existing `api.v3.alibaba.happywanPrime` namespace (`WaveSpeedAlibabaHappywanPrimeReferenceToVideoMethod`, `WaveSpeedAlibabaHappywanPrimeReferenceToVideoRequest`, `WaveSpeedAlibabaHappywanPrimeReferenceToVideoRequestSchema`) for HappyWan Prime reference-to-video. WaveSpeed publishes the same input schema as HappyWan reference-to-video, so the request schema reuses its fields and reference rule: required `prompt` (refer to the references as Image 1, Video 1 and Audio 1), optional `reference_images` (up to 50 URLs), `reference_videos` (up to 10 URLs, each 2–45 s and at most 45 s in all), `reference_audios` (up to 10 URLs, each 2–45 s and at most 45 s in all), `resolution` (`480p`/`720p`/`1080p`, default `720p`), `aspect_ratio` (`16:9`, `9:16`, `1:1`, `4:3`, `3:4` or `21:9`, default `16:9`), `duration` (integer 2–45 s, default 5) and `generate_audio` (default true), requiring at least one reference image, video or audio clip (ac-qr6ndb).

- Add `api.v3.alibaba.happywan.referenceToVideo` as a leaf on the existing `api.v3.alibaba.happywan` namespace (`WaveSpeedAlibabaHappywanReferenceToVideoMethod`, `WaveSpeedAlibabaHappywanReferenceToVideoRequest`, `WaveSpeedAlibabaHappywanReferenceToVideoRequestSchema`) for HappyWan reference-to-video: required `prompt` (refer to the references as Image 1, Video 1 and Audio 1), optional `reference_images` (up to 50 URLs), `reference_videos` (up to 10 URLs, each 2–45 s and at most 45 s in all), `reference_audios` (up to 10 URLs, each 2–45 s and at most 45 s in all), `resolution` (`480p`/`720p`/`1080p`, default `720p`), `aspect_ratio` (`16:9`, `9:16`, `1:1`, `4:3`, `3:4` or `21:9`, default `16:9`), `duration` (integer 2–45 s, default 5) and `generate_audio` (default true). The schema requires at least one reference image, video or audio clip, as the field docs do (ac-i4950c).

- Add `api.v3.alibaba.happywanPrime.textToVideo` as a leaf on the existing `api.v3.alibaba.happywanPrime` namespace (`WaveSpeedAlibabaHappywanPrimeTextToVideoMethod`, `WaveSpeedAlibabaHappywanPrimeTextToVideoRequest`, `WaveSpeedAlibabaHappywanPrimeTextToVideoRequestSchema`) for HappyWan Prime text-to-video. WaveSpeed publishes the same input schema as HappyWan text-to-video, so the request schema reuses its fields: required `prompt`, optional `resolution` (`480p`/`720p`/`1080p`, default `720p`), `aspect_ratio` (`16:9`, `9:16`, `1:1`, `4:3`, `3:4` or `21:9`, default `16:9`), `duration` (integer 2–45 s, default 5) and `generate_audio` (default true) (ac-kj7b1k).

- Add `api.v3.alibaba.happywan.textToVideo` as a leaf on the existing `api.v3.alibaba.happywan` namespace (`WaveSpeedAlibabaHappywanTextToVideoMethod`, `WaveSpeedAlibabaHappywanTextToVideoRequest`, `WaveSpeedAlibabaHappywanTextToVideoRequestSchema`) for HappyWan text-to-video: required `prompt`, optional `resolution` (`480p`/`720p`/`1080p`, default `720p`), `aspect_ratio` (`16:9`, `9:16`, `1:1`, `4:3`, `3:4` or `21:9`, default `16:9`), `duration` (integer 2–45 s, default 5) and `generate_audio` (default true) (ac-sxumgo).

- Add `api.v3.alibaba.happywanPrime.videoEdit` as a leaf on the existing `api.v3.alibaba.happywanPrime` namespace (`WaveSpeedAlibabaHappywanPrimeVideoEditMethod`, `WaveSpeedAlibabaHappywanPrimeVideoEditRequest`, `WaveSpeedAlibabaHappywanPrimeVideoEditRequestSchema`) for HappyWan Prime video edit. WaveSpeed publishes the same input schema as HappyWan video edit, so the request schema reuses its fields: required `prompt` (at most 5,000 characters) and `video` (URL of a 2–45 s clip; longer clips are trimmed to 45 s), optional `reference_images` (up to 50 URLs), `reference_audios` (up to 10 URLs), `resolution` (`480p`/`720p`/`1080p`, default `720p`) and `generate_audio` (default true; false keeps the input's audio track). There is no duration field: the output follows the input's length (ac-yxpg7r).

- Add `api.v3.alibaba.happywan.videoEdit` as a leaf on the existing `api.v3.alibaba.happywan` namespace (`WaveSpeedAlibabaHappywanVideoEditMethod`, `WaveSpeedAlibabaHappywanVideoEditRequest`, `WaveSpeedAlibabaHappywanVideoEditRequestSchema`) for HappyWan video edit: required `prompt` (at most 5,000 characters) and `video` (URL of a 2–45 s clip; longer clips are trimmed to 45 s), optional `reference_images` (up to 50 URLs), `reference_audios` (up to 10 URLs), `resolution` (`480p`/`720p`/`1080p`, default `720p`) and `generate_audio` (default true; false keeps the input's audio track). There is no duration field: the output follows the input's length (ac-u7gtdw).

- Add `api.v3.alibaba.happywanPrime.imageToVideo`, declaring the new `api.v3.alibaba.happywanPrime` namespace (`WaveSpeedAlibabaHappywanPrimeNamespace`, `WaveSpeedAlibabaHappywanPrimeImageToVideoMethod`, `WaveSpeedAlibabaHappywanPrimeImageToVideoRequestSchema`) for HappyWan Prime image-to-video. WaveSpeed publishes the same input schema as HappyWan, so the request schema reuses its fields and frame rule: required `prompt`, `image` and/or `last_image` (at least one), `resolution` (`480p`/`720p`/`1080p`, default `720p`), `aspect_ratio` (six ratios), `duration` (integer 2–45 s, default 5) and `generate_audio` (default true) (ac-grobk8).

- Add `api.v3.alibaba.happywan.imageToVideo`, declaring the new `api.v3.alibaba.happywan` namespace (`WaveSpeedAlibabaHappywanNamespace`, `WaveSpeedAlibabaHappywanImageToVideoMethod`, `WaveSpeedAlibabaHappywanImageToVideoRequestSchema`) for HappyWan image-to-video: required `prompt`, `image` and/or `last_image` (URL or Base64; at least one is required), `resolution` (`480p`/`720p`/`1080p`, default `720p`), `aspect_ratio` (six ratios; omitted follows the input image), `duration` (integer 2–45 s, default 5) and `generate_audio` (default true) (ac-xtphhl).

- Add `api.v3.elevenlabs.musicV2` as a leaf on the existing `api.v3.elevenlabs` namespace (`WaveSpeedElevenlabsMusicV2Method`, `WaveSpeedElevenlabsMusicV2RequestSchema`) for ElevenLabs Music v2 generation: required `prompt` (1–4,100 characters), required `music_length_ms` (integer 3,000–600,000 ms, catalog default 30,000 ms), optional `force_instrumental` (default `false`), and optional `output_format` (`mp3_22050_32`, `mp3_24000_48`, `mp3_44100_32`, `mp3_44100_64`, `mp3_44100_96`, `mp3_44100_128`, `mp3_44100_192`, `mp3_48000_128`, `mp3_48000_192`, `mp3_48000_240`, or `mp3_48000_320`, default `mp3_48000_192`). (ac-ock69y)

- Add `api.v3.google.gemini3p8Flash.textToSpeech`, declaring the new `api.v3.google.gemini3p8Flash` namespace under the existing `api.v3.google` (`WaveSpeedGoogleGemini3p8FlashTextToSpeechMethod`, `WaveSpeedGoogleGemini3p8FlashTextToSpeechRequestSchema`, `WaveSpeedGoogleGemini3p8FlashVoiceSchema`), for Gemini 3.8 Flash text-to-speech: single-speaker `text` (1–8,000 characters) with one of 30 prebuilt `voice`s (WaveSpeed default `Kore`) and optional `style_instructions` (up to 2,000 characters), or a dialogue of exactly two `speakers` (`speaker_id` + `voice`) and up to 100 `turns` (`speaker_id`, `text`, optional `style_instructions`) with `text` left out. No field is required, as in WaveSpeed's published schema. Completed predictions return the URL of one WAV in `outputs`. (ac-d3lfkx)

- Add `api.v3.elevenlabs.scribeV2` as a leaf on the existing `api.v3.elevenlabs` namespace (`WaveSpeedElevenlabsScribeV2Method`, `WaveSpeedElevenlabsScribeV2RequestSchema`) for ElevenLabs Scribe v2 speech-to-text: required public `audio` URL plus optional `language_code` (ISO-639-1/3), `diarize` (default `false`), `tag_audio_events` (default `true`), and `keyterms` (up to 100 hints, 1–49 characters and at most 5 words each). Completed predictions return a structured transcription object in `outputs` with `text`, `language_code`, `language_probability`, `audio_duration_secs`, `transcription_id`, and word-level timestamps. (ac-he1l6a)

- Add `api.v3.elevenlabs.music` as a leaf on the existing `api.v3.elevenlabs` namespace (`WaveSpeedElevenlabsMusicMethod`, `WaveSpeedElevenlabsMusicRequestSchema`) for ElevenLabs Music v1 generation: required `prompt` (up to 4,096 characters), optional `music_length_ms` (integer 5,000–300,000 ms, default 10,000 ms), optional `force_instrumental` (default `true`), and optional `output_format` (`mp3_standard`, `mp3_high_quality`, `wav_16khz`, `wav_22khz`, `wav_24khz`, or `wav_cd_quality`, default `mp3_standard`). (ac-luonwi)

- Add `api.v3.google.lyria3p5.music` for Google Lyria 3.5 music generation, declaring the `api.v3.google.lyria3p5` namespace under `api.v3.google` (`WaveSpeedGoogleLyria3p5Namespace`, `WaveSpeedGoogleLyria3p5MusicMethod`, `WaveSpeedGoogleLyria3p5MusicRequestSchema`): required `prompt` (1 to 5,000 characters) and an optional reference `image` URL. There is no lyrics field or instrumental switch: put lyrics or timestamps, or a request for instrumental music, in the prompt. One request returns one song of up to about three minutes. (ac-wnckwa)

- Add `api.v3.murekaAi.murekaV9.generateSong` as a leaf on the `api.v3.murekaAi.murekaV9` namespace (`WaveSpeedMurekaAiMurekaV9GenerateSongMethod`, `WaveSpeedMurekaAiMurekaV9GenerateSongRequestSchema`) for Mureka V9 lyrics-based song generation: required `lyrics` (up to 3,000 characters), optional `prompt` (up to 1,024 characters), optional `number_of_songs` (integer 1–3, default 1), optional `output_format` (`mp3`, `wav` or `flac`, default `mp3`), and optional Mureka uploaded file IDs (`reference_id`, `vocal_id`, `melody_id`). (ac-toig08)

- Add `api.v3.google.lyria3Pro.music` for Google Lyria 3 Pro music generation, declaring the `api.v3.google.lyria3Pro` namespace under `api.v3.google` (`WaveSpeedGoogleLyria3ProNamespace`, `WaveSpeedGoogleLyria3ProMusicMethod`, `WaveSpeedGoogleLyria3ProMusicRequestSchema`): required `prompt` and an optional reference `image` URL. There is no lyrics field or instrumental switch: describe any vocals and lyrics, or ask for no vocals, in the prompt. One request returns one track. (ac-ytbjhn)

- Add `api.v3.murekaAi.murekaV9.generateBgm` for Mureka V9 background-music generation, declaring the `api.v3.murekaAi.murekaV9` namespace under `api.v3.murekaAi` (`WaveSpeedMurekaAiMurekaV9Namespace`, `WaveSpeedMurekaAiMurekaV9GenerateBgmMethod`, `WaveSpeedMurekaAiMurekaV9GenerateBgmRequestSchema`): required `prompt` (up to 1,024 characters), optional `number_of_songs` (integer 1–3, default 1), optional `output_format` (`mp3`, `wav` or `flac`, default `mp3`), and optional Mureka uploaded `instrumental_id`. (ac-woueou)

- Add `api.v3.murekaAi.murekaV9p5.promptToSong` as a leaf on the `api.v3.murekaAi.murekaV9p5` namespace (`WaveSpeedMurekaAiMurekaV9p5PromptToSongMethod`, `WaveSpeedMurekaAiMurekaV9p5PromptToSongRequestSchema`) for Mureka V9.5 prompt-only song generation. Every field is optional: `prompt` (up to 2,000 characters), `styles` (up to 13 of the 13 listed styles), `output_format` (`mp3`, `wav` or `flac`, default `mp3`), and Mureka uploaded file IDs (`reference_id`, `vocal_id`). It takes no lyrics; use `generateSong` to supply them. One request returns one song. (ac-w65qqm)

- Add `api.v3.murekaAi.murekaV9p5.generateSong` as a leaf on the `api.v3.murekaAi.murekaV9p5` namespace (`WaveSpeedMurekaAiMurekaV9p5GenerateSongMethod`, `WaveSpeedMurekaAiMurekaV9p5GenerateSongRequestSchema`) for Mureka V9.5 lyrics-based song generation: required `lyrics` (1–5,000 characters), optional `prompt` (up to 1,024 characters), optional `gender` (`female` or `male`), optional `output_format` (`mp3`, `wav` or `flac`, default `mp3`), and optional Mureka uploaded file IDs (`reference_id`, `vocal_id`, `melody_id`). One request returns one song. (ac-5dlz55)

- Add `api.v3.heygen.voice.turbo` as a leaf on the `api.v3.heygen.voice` callable namespace (`WaveSpeedHeygenVoiceTurboMethod`, `WaveSpeedHeygenVoiceTurboRequestSchema`, the same fields as `api.v3.heygen.voice`, since WaveSpeed publishes an identical request schema) for HeyGen Voice Turbo text-to-speech and instant voice cloning: required `text` (1–5,000 characters), optional `voice` (24 public voices, default `Jonah`), optional `reference_audio` (public HTTP(S) recording of a single speaker to clone; only the first 3 minutes are used), optional `language` (39 language codes), and optional `expressiveness_boost` (0–1, default 1). (ac-l2oonf)

- Add `api.v3.murekaAi.murekaV9p5.generateBgm` for Mureka V9.5 background-music generation, declaring the `api.v3.murekaAi` and `api.v3.murekaAi.murekaV9p5` namespaces (`WaveSpeedMurekaAiNamespace`, `WaveSpeedMurekaAiMurekaV9p5Namespace`, `WaveSpeedMurekaAiMurekaV9p5GenerateBgmRequestSchema`): required `prompt` (1–1,024 characters) and optional `output_format` (`mp3`, `wav` or `flac`, default `mp3`). One request returns one track. (ac-0zbazh)

- Add `api.v3.heygen.voice` as a callable namespace under `api.v3.heygen` (`WaveSpeedHeygenVoiceNamespace`, `WaveSpeedHeygenVoiceRequestSchema`) for HeyGen Voice text-to-speech and instant voice cloning: required `text` (1–5,000 characters), optional `voice` (24 public voices, default `Jonah`), optional `reference_audio` (public HTTP(S) recording of a single speaker to clone; only the first 3 minutes are used), optional `language` (39 language codes), and optional `expressiveness_boost` (0–1, default 1). (ac-kbsuaf)

- Add `api.v3.elevenlabs.elevenV4` under `api.v3.elevenlabs` for ElevenLabs Eleven v4 text-to-speech (`WaveSpeedElevenlabsElevenV4RequestSchema`, the same fields as `elevenV4Turbo`, since WaveSpeed publishes an identical request schema): required `text` (1–10,000 characters, supporting expressive audio tags) and `voice_id` (preset voice name such as `Alicia` or ElevenLabs voice ID), plus optional `stability` (0–1, default 0.5) and `similarity` (0–1, default 0.75). (ac-lzulgp)

- Add `api.v3.elevenlabs.scribeV3` under `api.v3.elevenlabs` for ElevenLabs Scribe v3 speech-to-text: required public `audio` URL plus optional `language_code` (ISO-639-1/3), `secondary_language_codes` (up to 100), `numbers_format` (`digits` or `words`), `diarize` (default `false`), `tag_audio_events` (default `true`), and `keyterms` (up to 100 hints, 1–49 characters and at most 5 words each). Completed predictions return a structured transcription object in `outputs` with `text`, `language_code`, `language_probability`, `audio_duration_secs`, `transcription_id`, and word-level timestamps. (ac-h0c4po)

- Add `api.v3.elevenlabs.elevenV4Turbo` (creating the `api.v3.elevenlabs` namespace) for ElevenLabs Eleven v4 Turbo text-to-speech: required `text` (1–10,000 characters, supporting expressive audio tags) and `voice_id` (preset voice name such as `Alicia` or ElevenLabs voice ID), plus optional `stability` (0–1, default 0.5) and `similarity` (0–1, default 0.75). (ac-4vftw5)

- `api.v3.google.nanoBanana3.edit` (`WaveSpeedGoogleNanoBanana3EditRequestSchema`) accepts optional `mask_image` for masked editing of the first input image: the mask counts toward the 14-image limit (at most 13 entries in `images` with a mask), and `aspect_ratio` cannot be set together with `mask_image`. (ac-ry1nw2)

- Add `api.v3.google.nanoBanana3.upscale` for Google Nano Banana 3 upscale: one `image` upscaled to `2k` (default), `4k` or `8k`, returned as `png` (default, keeps transparency) or `jpeg`. (ac-7k143w)
- Add `api.v3.google.nanoBanana3.layerDecomposition` for Google Nano Banana 3 layer decomposition: one `image` split into 3 to 6 aligned layers (`num_layers`, default 4, the filled-in background included) at `1k`, `2k`, or `4k`, with an optional `prompt` to guide the split. (ac-2ixqcs)

- Add `api.v3.google.nanoBanana3.textToVector` for Google Nano Banana 3 text-to-vector: one editable layered SVG from a prompt, with up to 14 optional reference `images` and 14 aspect ratios for the canvas (default `1:1`). (ac-4rjc0z)

- Add `api.v3.google.nanoBanana3.edit` for Google Nano Banana 3 image editing of up to 14 input `images` at `1k`, `2k`, `4k`, or `8k` across 14 aspect ratios, with `auto`, `transparent`, or `opaque` backgrounds (transparent requires PNG output), PNG/JPEG output, and optional web and image search. (ac-eumrz2)

- Add `api.v3.google.nanoBanana3.textToImage` for Google Nano Banana 3 text-to-image generation at `1k`, `2k`, `4k`, or `8k` across 14 aspect ratios, with `auto`, `transparent`, or `opaque` backgrounds (transparent requires PNG output), PNG/JPEG output, and optional web and image search. (ac-d6qayc)

- Add `api.v3.blackForestLabs.flux3p1Image.edit` for FLUX 3.1 Image editing with 1–10 input images (1–9 with a mask), optional `mask_image`, up to 32 placement/reference bounding boxes, `quality` (default) and `fast` modes, 14 aspect ratios, JPEG/PNG output, and 1K, 2K, or 4K resolution. (ac-deg7pa)

- Add `api.v3.blackForestLabs.flux3p1Image.textToImage` for FLUX 3.1 Image generation with `quality` (default) and `fast` modes, 14 aspect ratios, up to 32 bounding-box layout items, JPEG/PNG output, and 1K, 2K, or 4K resolution. (ac-fzo3gs)

- Add `api.v3.bytedance.seedreamV5p5.layerDecomposition` to separate one image into a base and transparent PNG layers. The output limit ranges from 2 to 100 images and defaults to 30. (ac-9al593)

- Call `api.v3.bytedance.seedreamV5p5()` to generate an image from a prompt at 1K through 3K. Use `.edit()` for image-guided edits. (ac-70sa6h)

- Add `api.v3.microsoft.maiImage2p7Flash.textToImage` for prompt-based generation at 1K or 2K in eleven aspect ratios. (ac-1cxmih)

- Add `api.v3.kwaivgi.klingImageV4p0.longImage` for ecommerce pages from 1–3 product photos and webpage designs from a prompt with optional references. (ac-6lry1f)

- Add `api.v3.kwaivgi.klingImageV4p0.imageSet` for coordinated sets of 2–10 images at 2K, 4K or 8K, with optional reference images. (ac-d6xxed)

- Add `api.v3.openai.gptImage2.edit` for GPT Image 2 edits with 1–16 input images, three quality levels and 1K, 2K or 4K output. (ac-i7g2ag)

- Seedream 5.5 image edits accept `resolution: "3k"` (ac-b053jz).

- GPT Image 2.5 Sunburst and Flare accept `background` on text-to-image and edit requests. Choose `auto`, `transparent`, or `opaque` (the provider default). (ac-hf0zlc)

- GPT Image 2.6 Sunburst and Flare accept `background` on text-to-image and edit requests. Choose `auto`, `transparent`, or `opaque` (the provider default). (ac-dhlugi)

- Add `api.v3.alibaba.wan3p0.imageToVideoSpicy` to animate a first frame for 2–30 seconds with optional prompt, last frame and audio. (ac-nywtjm).

- Add `api.v3.alibaba.wan3p0Prime.videoEdit` for 2–15 second edits at 480p, 720p or 1080p. (ac-9zbji5).

- Add `api.v3.alibaba.wan3p0Prime.imageToVideoSpicy` with an optional prompt, 2–30 seconds of output and 480p, 720p or 1080p resolution. (ac-8tkixx).

- Add `api.v3.alibaba.wan3p0Prime.referenceToVideo` with up to ten images, five videos and five audio clips. (ac-aue6sb).

- Add `api.v3.alibaba.wan3p0Prime.textToVideo` with optional audio, prompt expansion, seed and five aspect ratios. (ac-ee0yc3).

- Add `api.v3.alibaba.wan3p0Prime.imageToVideo` with controls for last frame, aspect ratio, duration, audio, prompt expansion and seed. (ac-06aw7u).

- Add `api.v3.kwaivgi.klingV4p0.videoExtend` to append a prompted continuation with an optional target end frame. (ac-m1slfe).

- Add `api.v3.kwaivgi.klingV4p0.videoEdit` with selectable duration and resolution, up to ten image references and three audio references. (ac-l1byug).

- Add `api.v3.kwaivgi.klingV4p0Flash.videoEdit` for instruction-based editing with optional image references and source audio (ac-3jcb3k).

- Add `api.v3.kwaivgi.klingV4p0.referenceToVideo` for up to fifteen reference files across images, videos and audio (ac-wlmaff).

- Add `api.v3.kwaivgi.klingV4p0Flash.referenceToVideo` with up to ten reference images, five videos and optional original sound (ac-7nze4a).

- Add `api.v3.kwaivgi.klingV4p0.textToVideo` for 3–30 seconds of video with synchronized stereo audio (ac-jv17sl).

- Add `api.v3.kwaivgi.klingV4p0Flash.textToVideo` for 3–20 seconds of 720p video from a text prompt (ac-71p2eg).

- Add `api.v3.kwaivgi.klingV4p0.imageToVideo` for 3–30 seconds of video with up to ten frame images (ac-dyt4te).

- Add `api.v3.kwaivgi.klingV4p0Flash.imageToVideo` for 3–20 seconds of 720p video with synchronized audio (ac-iv35dm).

- Add `api.v3.sandAi.magi2.referenceToVideo` for MAGI-2. A prompt can include up to ten reference images, five videos and five audio clips (ac-xqstzz).

- Add `api.v3.sandAi.magi2.textToVideo` to generate 4–30 seconds of video from a prompt, with optional audio and six aspect ratios (ac-xc9wz9).

- Add `api.v3.sandAi.magi2.imageToVideo` for MAGI-2. Animate a starting image with a prompt, an optional final frame and optional audio (ac-o36su6).

- `api.v3.bytedance.seedance2p5.textToVideo`, `imageToVideo`, `videoEdit` and `referenceToVideo` accept `output_format` (`mp4` or `mov`, WaveSpeed default `mp4`). `mov` is a QuickTime file with 4:4:4 video (H.264 up to 1080p, HEVC 10-bit at 4k) (ac-xiypdk).
- `api.v3.wavespeedAi.minimaxH3.videoEdit` accepts `enable_prompt_expansion` (boolean, WaveSpeed default true), which WaveSpeed's catalog lists as of 2026-11-30. Set it to `false` to send the prompt exactly as written (ac-dh17go).
- Add SkyReels V4 reference-to-video at `api.v3.skyworkAi.skyreelsV4.referenceToVideo`. It accepts a prompt, up to three reference images and one reference video, and generates 3–15 seconds at 480p, 720p, or 1080p (ac-wk1wse).
- Add Seedance 2.5 Flash reference-to-video at `api.v3.bytedance.seedance2p5Flash.referenceToVideo`, a leaf on `bytedance.seedance2p5Flash`. It takes a prompt with up to 10 reference images, 5 reference videos and 5 reference audio clips, six aspect ratios, 4-30 s, 480p to 4k, optional audio, and `mp4` or `mov` output (ac-ifaxto).
- Add Seedance 2.5 Flash image-to-video at `api.v3.bytedance.seedance2p5Flash.imageToVideo`, owning `bytedance.seedance2p5Flash`. It takes a start image, an optional last frame, 4-30 s, 480p to 4k, optional audio, and `mp4` or `mov` output (ac-nrpv6b).
- Add MAI-Image-2.7-Flash edit at `api.v3.microsoft.maiImage2p7Flash.edit`. It accepts a prompt (up to 20,000 characters) and 1-5 input images (ac-3ql6fp).
- Add MAI-Image-2.7 text-to-image at `api.v3.microsoft.maiImage2p7.textToImage`. It accepts a prompt, 11 aspect ratios, and 1k or 2k resolution (ac-8f0kj2).
