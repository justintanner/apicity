# @apicity/kie

[![npm](https://img.shields.io/npm/v/@apicity/kie?color=cb0000)](https://www.npmjs.com/package/@apicity/kie)
[![dependencies](https://img.shields.io/badge/dependencies-1-blue)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue?logo=typescript&logoColor=white)](tsconfig.json)

Kie provider for video and image generation (Kling 3.0, Grok Imagine, Omnihuman 1.5, Nano Banana Pro).

Runtime dependencies:

- `zod@^4.6.6` — request schemas attached to every POST endpoint as `.schema`

## Installation

```bash
npm install @apicity/kie
# or
pnpm add @apicity/kie
```

## Quick Start

```typescript
import { createKie } from "@apicity/kie";

const kie = createKie({ apiKey: process.env.KIE_API_KEY! });
```

Resolve `KIE_API_KEY` only in server-side code or trusted job runners.
Do not expose KIE API keys to browsers, mobile clients, public logs, or
frontend bundles.

## Media URLs

Request schemas validate the construction boundary and accept any string
in media input fields — including local slugs such as `@img-ref-1` or
`@asset/photo.png` for assets that have not been uploaded yet. kie.ai
fetches media from the public internet at task-creation time, so before
calling `createTask` you must upload local assets and substitute publicly
reachable URLs (e.g. `https://example.com/image.png`).

## Omnihuman 1.5 model slug

KIE's Omnihuman 1.5 model uses the shared
`kie.post.api.v1.jobs.createTask` endpoint. Send the
`omnihuman-1-5` model slug with a portrait image URL and a driving
audio URL; KIE returns `{ code, msg, data: { taskId } }`, and final
video results are retrieved through
`kie.get.api.v1.jobs.recordInfo(taskId)` or delivered to
`callBackUrl`.

```typescript
const task = await kie.post.api.v1.jobs.createTask({
  model: "omnihuman-1-5",
  input: {
    image_url: "https://example.com/portrait.png",
    mask_url: ["https://example.com/mask.png"],
    audio_url: "https://example.com/speech.mp3",
    prompt: "A person speaking naturally with gentle expressions.",
    output_resolution: "1080",
    pe_fast_mode: false,
    seed: -1,
  },
  callBackUrl: "https://example.com/api/callback",
});
```

`image_url` accepts JPEG, PNG, or WEBP portrait images up to 10 MB.
`mask_url` is optional and accepts at most 5 subject mask image URLs.
`audio_url` accepts MP3, WAV, AAC, OGG, or MP4 audio up to 10 MB and
less than 60 seconds. Use `output_resolution: "720"` or `"1080"`;
defaults are `"1080"` for resolution, `false` for `pe_fast_mode`, and
`-1` for a random seed.

## OmniHuman 2.0 model

KIE serves OmniHuman 2.0 through the shared
`kie.post.api.v1.jobs.createTask` endpoint as `omnihuman-2-0`. It
animates one source image with a driving audio track: `image_urls` takes
exactly one image URL and `audio_url` a WAV or MP3 of 4 to 300 seconds.
The optional `prompt` (up to 300 characters) directs the scene, motion
and camera, and `enable_watermark` defaults to `true`.

```typescript
declare const portrait: string;
declare const speech: string;

const task = await kie.post.api.v1.jobs.createTask({
  model: "omnihuman-2-0",
  input: {
    image_urls: [portrait],
    audio_url: speech,
    prompt: "A news anchor delivers the line calmly to the camera",
    enable_watermark: false,
  },
});

console.log(task.data?.taskId);
```

The output is a 720P MP4 whose length follows the audio. OmniHuman 2.0
has none of 1.5's `mask_url`, `output_resolution`, `pe_fast_mode` and
`seed`, and the 1.5 human-identification and subject-detection sub-tasks
have no 2.0 counterpart. `Omnihuman20TaskResultJsonSchema` parses the
finished task's `resultJson`.

It bills 14 credits ($0.07) per output second, in whole seconds: a
6.008 s audio clip rendered a 7 s video and billed 98 credits. The
request carries no duration, so pass the audio length as
`costHints.durationSeconds` to estimate it; the estimate rounds it up the
same way. See KIE's
[OmniHuman 2.0](https://docs.kie.ai/market/omnihuman-2-0.md) page.

## LongCat Avatar 1.6 model

KIE serves Meituan's LongCat Avatar 1.6 through the shared
`kie.post.api.v1.jobs.createTask` endpoint as `longcat/avatar-1-6`. It
animates one single-subject portrait or character image (`image_url`,
JPG/PNG/WEBP, up to 20 MB, at least 256 px on each side) with a speech or
singing audio track (`audio_url`, MP3/WAV/M4A/AAC/OGG/FLAC, 1 to 180
seconds, up to 50 MB). Optional `prompt` (up to 2,000 characters) guides
expression, gesture and camera motion; `resolution` is `"480p"` or
`"720p"` (default `"720p"`); `seed` is an integer from 0 to 2147483647;
and `nsfw_checker` is an optional boolean (KIE reviews every prompt and
image regardless of its value).

```typescript
declare const portrait: string;
declare const speech: string;

const task = await kie.post.api.v1.jobs.createTask({
  model: "longcat/avatar-1-6",
  input: {
    image_url: portrait,
    audio_url: speech,
    resolution: "480p",
  },
});

console.log(task.data?.taskId);
```

The output is a 25 fps MP4 whose length follows the input audio, keeping
the audio as its soundtrack. `LongcatAvatar16TaskResultJsonSchema` parses
the finished task's `resultJson`.

It bills 6 credits ($0.03) per output second at `480p` and 12 credits
($0.06) per output second at `720p` (to 0.01 s). The recorded 480p call
above with a 1.00 s speech clip rendered a 1.00 s 608x640 25 fps MP4 in
43 s and billed 6 credits ($0.03) on completion. The request carries no
duration field, so pass the audio length as `costHints.durationSeconds` to
estimate it. See KIE's
[LongCat Avatar 1.6](https://docs.kie.ai/market/longcat/avatar-1-6.md)
page.

## Nemotron 3.5 Transcribe model

KIE serves NVIDIA's Nemotron 3.5 Transcribe speech-to-text model through
the shared `kie.post.api.v1.jobs.createTask` endpoint as
`nvidia/nemotron-3-5-transcribe`. It takes one public http(s) `audio_url`
(MP3, WAV, M4A/AAC, FLAC, OGG/Opus, WEBM, or an MP4/MOV video with an
audio track; up to 60 minutes and 200 MB) and transcribes whole files with
automatic detection across 40 spoken languages. Optional `timestamps`
(boolean, default `false`) adds word-level timings and speaker labels to
the result file; optional `target_language` translates to or from English
across 32 target language codes (`en`, `zh`, `ja`, `ko`, `fr`, `de`, `es`,
`pt`, `it`, `ru`, `nl`, `pl`, `cs`, `sk`, `hi`, `bg`, `hr`, `da`, `et`,
`fi`, `hu`, `lv`, `lt`, `ro`, `sl`, `sv`, `th`, `uk`, `ar`, `el`, `he`,
`mt`). `timestamps: true` and `target_language` cannot be combined; the
createTask guard refuses that combination before the request is sent.

```typescript
declare const audioUrl: string;

const transcribeTask = await kie.post.api.v1.jobs.createTask({
  model: "nvidia/nemotron-3-5-transcribe",
  input: {
    audio_url: audioUrl,
  },
});

console.log(transcribeTask.data?.taskId);
```

When `kie.get.api.v1.jobs.recordInfo` reaches `state: "success"`,
`resultJson` carries `resultObject` (`text`, decoded `duration` in
seconds, temporary JSON result `url` and `expires_at`) and succeeds
without `resultUrls`. `NvidiaNemotron35TranscribeTaskResultJsonSchema`
parses that payload. Allow at least 120 s for polling (recent 7-day
latency is P50 2 s / P90 7 s).

It bills 0.005 credits ($0.000025) per decoded input second (0.3 credits,
$0.0015 per minute in the pricing feed), with word timestamps, speaker
labels and translation included at no extra cost. The request carries no
duration field, so pass the audio length as `costHints.durationSeconds` to
estimate it. The recorded 5.95 s `dialog.mp3` call finished in 1 s and
billed 0.03 credits ($0.00015). See KIE's
[Nemotron 3.5 Transcribe](https://docs.kie.ai/market/nvidia/nemotron-3-5-transcribe.md)
page.

## Seed Audio 1.5 Text to Audio model

KIE serves ByteDance's Seed Audio 1.5 Text to Audio model through the
shared `kie.post.api.v1.jobs.createTask` endpoint as
`bytedance/seed-audio-1-5-text-to-audio`. Required `prompt` (1–10,000
characters) must include the exact words to be spoken in quotes (prompts
with only music or sound effects are rejected). Optional
`reference_audio_urls` (1–6 public http(s) MP3/WAV voice URLs, 2–30 s and
up to 15 MB each, 180 s total) and `reference_image_url` (one public
http(s) JPEG/PNG/WEBP/BMP/TIFF/GIF/HEIC/HEIF scene image under 10 MB,
300–6,000 px per side, ratio 0.4–2.5) are mutually exclusive; optional
`output_format` selects `"mp3"` (default) or `"wav"`. Sibling-only fields
(`video_url`, `audio_url`, `target_language`, even empty) are refused by
the createTask guard before the request is sent.

```typescript
const seedAudioTask = await kie.post.api.v1.jobs.createTask({
  model: "bytedance/seed-audio-1-5-text-to-audio",
  input: {
    prompt: 'A narrator says: "Hello."',
  },
});

console.log(seedAudioTask.data?.taskId);
```

When `kie.get.api.v1.jobs.recordInfo` reaches `state: "success"`,
`resultJson` carries `resultUrls` with one generated audio file in the
selected format. `BytedanceSeedAudio15TextToAudioTaskResultJsonSchema`
parses that payload. Allow at least 180 s for polling (recent 7-day
latency is P50 35 s / P90 64 s).

It bills 0.45 credits ($0.00225) per actual output audio second
($0.135/min, billed to 0.01 credit; failed tasks are not charged),
regardless of `output_format` or optional references. The request carries
no duration field, so pass the expected output length as
`costHints.durationSeconds` to estimate it. The recorded minimal spoken
line (`A narrator says: "Hello."`, ~0.49 s MP3 output) finished in 11 s
and billed 0.22 credits ($0.0011). See KIE's
[Seed Audio 1.5 Text to Audio](https://docs.kie.ai/market/bytedance/seed-audio-1-5-text-to-audio.md)
page.

## Gemini Omni Character endpoint

Gemini Omni Character has its own direct endpoint:
`kie.post.api.v1.omni.character.create`. Use it to create a reusable
character reference for `gemini-omni-video`; the returned
`data.characterId` can be passed in that model's `character_ids` array.
If you already created voice traits through Gemini Omni Audio, pass those
`audio_ids` to guide the character's tone or persona.

```typescript
const character = await kie.post.api.v1.omni.character.create({
  descriptions: "A confident presenter in a blue blazer.",
  image_urls: ["https://example.com/presenter.png"],
  audio_ids: ["audio_01hx8p0demo"],
  character_name: "Presenter",
});

const video = await kie.post.api.v1.jobs.createTask({
  model: "gemini-omni-video",
  input: {
    prompt: "Presenter explains the product in a bright studio.",
    character_ids: [character.data!.characterId],
    duration: "4",
  },
});
```

The request field is `descriptions` (plural). `image_urls` is required
and accepts exactly one public reference image, up to KIE's 20 MB
upstream limit. See https://docs.kie.ai/market/gemini-omni-character
for the full upstream contract.

## Grok Imagine 1.5 model slugs

KIE's current Grok Imagine Quick Start markets Grok Imagine 1.5 through
the existing `grok-imagine/text-to-video` and
`grok-imagine/image-to-video` createTask slugs rather than a new stable
`grok-imagine-video-1-5` slug. The package keeps
`grok-imagine-video-1-5-preview` for older recordings and callers, but
new 1.5 integrations should start with the suite slugs shown at
https://kie.ai/grok-imagine.

```typescript
const textVideo = await kie.post.api.v1.jobs.createTask({
  model: "grok-imagine/text-to-video",
  input: {
    prompt: "A golden sunset over calm ocean waves",
    aspect_ratio: "16:9",
    mode: "normal",
    duration: 6,
    resolution: "480p",
    nsfw_checker: true,
  },
});

declare const referenceImageUrl: string;

const imageVideo = await kie.post.api.v1.jobs.createTask({
  model: "grok-imagine/image-to-video",
  input: {
    image_urls: [referenceImageUrl],
    prompt: "@image1 smiles and waves at the camera",
    aspect_ratio: "16:9",
    mode: "fun",
    duration: "6",
    resolution: "720p",
    nsfw_checker: true,
  },
});
```

For image-to-video, send either `image_urls` or `task_id` plus `index`
from an earlier Grok image generation. Do not send both in one request.
External `image_urls` must point to JPEG, PNG, or WEBP images; KIE's
upstream limit is 7 images and 10 MB per image. `mode: "spicy"` is
only available when sourcing the image from a previous Grok `task_id`,
not from external image URLs.
Active image-to-video prompts are capped at 4096 characters, and
both Grok video models accept `duration` as either a JSON integer or a
canonical decimal integer string from 6 through 30. Values such as `6` and
`"6"` are forwarded in the representation supplied by the caller; Apicity
does not coerce between them. Whitespace, signs, decimals, leading zeroes, and
out-of-range values remain invalid. See KIE's current
[text-to-video](https://docs.kie.ai/market/grok-imagine/text-to-video.md) and
[image-to-video](https://docs.kie.ai/market/grok-imagine/image-to-video.md)
sources and the repository's
[numeric-input compatibility audit](../../../docs/kie-numeric-input-compatibility.md)
for the evidence and field-specific decisions.

## Grok Imagine 1.5 preview frame controls

Only `grok-imagine-video-1-5-preview` takes KIE's frame controls, added
on 2026-10-22: `first_frame_url`, `last_frame_url`, `loop_url` and up
to four `keyframes`, each an image `url` pinned at `timestamp_s`
seconds. Each `timestamp_s` must be greater than 0 and less than
`duration` (default 8), and keyframes must be at least 1/3 second
apart; the createTask guard rejects a violation before the request
leaves. `loop_url` uses one image as both the first and the last frame,
so it cannot be combined with a different `first_frame_url` or
`last_frame_url`. `image_urls` stays required.

```typescript
declare const anchorImageUrl: string;
declare const studioImageUrl: string;

const framed = await kie.post.api.v1.jobs.createTask({
  model: "grok-imagine-video-1-5-preview",
  input: {
    prompt: "The camera pulls back across the control room, then returns.",
    image_urls: [anchorImageUrl],
    first_frame_url: anchorImageUrl,
    keyframes: [{ url: studioImageUrl, timestamp_s: 1.5 }],
    last_frame_url: anchorImageUrl,
    resolution: "480p",
    duration: 3,
  },
});
```

KIE's OpenAPI types `timestamp_s` as an integer, but the API accepted
and stored `1.5` in a recorded task, so Apicity accepts any number in
range. Its docs also cap `image_urls` at one image, but a two-image
request succeeded, so the schema still accepts more at 480p and 720p.
At `resolution: "1080p"` it takes exactly one image, as the docs say.
`enable_audio` defaults to `true`; `false` returned a video with no
audio track, although KIE's page says the audio cannot be turned off.
`nsfw_checker` defaults to `false`, as KIE's docs now say. Frame
controls do not change the price: 2.4 credits ($0.012) per
second at 480p, 4.5 credits ($0.0225) at 720p and 8 credits ($0.04)
at 1080p. See
https://docs.kie.ai/market/grok-imagine/1-5-preview for the upstream
contract.

## Grok Imagine Extend numeric contract

`grok-imagine/extend` requires a completed source task and preserves
both contract fields exactly as supplied. `extend_at` is a required JSON
number with minimum `0`; fractional positions are accepted, omission is
rejected, and Apicity does not inject KIE's advertised default. The
`extend_times` field is the required string enum `"6" | "10"`; JSON
numbers and malformed strings are rejected rather than coerced.

```typescript
declare const completed480pTaskId: string;

const extended = await kie.post.api.v1.jobs.createTask({
  model: "grok-imagine/extend",
  resolution: "480p", // Pricing hint for the source resolution.
  input: {
    task_id: completed480pTaskId,
    prompt: "Continue the scene with a gentle camera drift.",
    extend_at: 2.5,
    extend_times: "6",
  },
});
```

The current contract comes from the repository's bounded compatibility
matrix. See the
[numeric-input compatibility audit](../../../docs/kie-numeric-input-compatibility.md)
for the official-source conflict, historical observation, live results,
and no-coercion decision.

## ElevenLabs numeric contracts

The two KIE text-to-speech models share the same inclusive numeric contract:

| Models | Field | Minimum | Maximum | Default |
| --- | --- | ---: | ---: | ---: |
| `elevenlabs/text-to-speech-multilingual-v2`, `elevenlabs/text-to-speech-turbo-2-5` | `stability` | 0 | 1 | 0.5 |
| same | `similarity_boost` | 0 | 1 | 0.75 |
| same | `style` | 0 | 1 | 0 |
| same | `speed` | 0.7 | 1.2 | 1 |

For `elevenlabs/text-to-dialogue-v3`, `stability` accepts only the discrete
values `0`, `0.5`, and `1`, and defaults to `0.5`.

Parsing with the exported Zod request schemas materializes these defaults in
the parsed result. Calling `kie.post.api.v1.jobs.createTask` is intentionally
different: it validates the request but serializes the original caller object,
so omitted settings remain omitted on the wire. Explicit valid values are
preserved in both direct parsing and transport.

See KIE's official pages for
[dialogue v3](https://docs.kie.ai/market/elevenlabs/text-to-dialogue-v3.md),
[multilingual v2](https://docs.kie.ai/market/elevenlabs/text-to-speech-multilingual-v2.md),
and [turbo 2.5](https://docs.kie.ai/market/elevenlabs/text-to-speech-turbo-2-5.md).

## ElevenLabs Eleven v4 and Eleven v4 Turbo

`"elevenlabs/text-to-speech-v4"` (quality-first) and
`"elevenlabs/text-to-speech-v4-turbo"` (low-latency) share the same input
contract. Send either `text` (up to 10,000 characters) and `voice` for one
speaker, or `dialogue`, at least one `{ text, voice }` segment with 10,000
characters across all of them, for several; with `dialogue` the top-level
`text` is ignored. `voice` is a preset voice ID or its name (for example
`Liam`); there is no voice cloning. Inline audio tags such as `[laughs]`
count as characters. `stability` and `similarity_boost` keep the 0-1 range
and defaults above, `language_code` takes one of 94 codes (omit it for
automatic detection), and `audio_effects` adds optional `filter_preset_id`,
`background_noise_id`, `environment_id`, `distance`, `send_level` and
`pan` at no extra cost. KIE bills 11.2 credits ($0.056) per 1,000
characters for Eleven v4 and 5.6 credits ($0.028) per 1,000 characters for
Eleven v4 Turbo by actual count, with no per-request minimum.

```ts
const elevenV4Task = await kie.post.api.v1.jobs.createTask({
  model: "elevenlabs/text-to-speech-v4",
  input: {
    text: "[warmly] Welcome! [laughs] Nice to meet you.",
    voice: "TX3LPaxmHKxFdv7VOQHJ",
    audio_effects: { filter_preset_id: "phone", distance: 0.25 },
  },
});
```

`ElevenLabsTextToSpeechV4RequestSchema`,
`ElevenLabsTextToSpeechV4TurboRequestSchema`, and the shared
`ElevenLabsTextToSpeechV4InputSchema` are exported. See KIE's
[Eleven v4](https://docs.kie.ai/market/elevenlabs/text-to-speech-v4.md)
and
[Eleven v4 Turbo](https://docs.kie.ai/market/elevenlabs/text-to-speech-v4-turbo.md)
pages.

`createTask` returns `{ code, msg, data: { taskId } }`. For production
workloads, pass `callBackUrl` so KIE can notify you when the job
finishes. Without a callback, poll
`kie.get.api.v1.jobs.recordInfo(taskId)` until `state` is `success` or
`fail`; successful responses carry generated media URLs in the
`resultJson` string.

## HappyHorse 1.1 model slugs

KIE exposes Alibaba HappyHorse 1.1 through the same shared
`kie.post.api.v1.jobs.createTask` endpoint. Use the 1.1 model slugs
`happyhorse-1-1/text-to-video`, `happyhorse-1-1/image-to-video`, and
`happyhorse-1-1/reference-to-video` with the input shapes shown in
KIE's docs at https://docs.kie.ai/market/happyhorse-1-1/text-to-video,
https://docs.kie.ai/market/happyhorse-1-1/image-to-video, and
https://docs.kie.ai/market/happyhorse-1-1/reference-to-video.

```typescript
const textTask = await kie.post.api.v1.jobs.createTask({
  model: "happyhorse-1-1/text-to-video",
  input: {
    prompt: "A dog running on the earth",
    resolution: "1080p",
    aspect_ratio: "16:9",
    duration: 5,
  },
  callBackUrl: "https://example.com/api/callback",
});

const imageTask = await kie.post.api.v1.jobs.createTask({
  model: "happyhorse-1-1/image-to-video",
  input: {
    image_urls: ["https://example.com/first-frame.png"],
    prompt: "A cat running on the grass",
    resolution: "1080p",
    duration: 5,
  },
});

const referenceTask = await kie.post.api.v1.jobs.createTask({
  model: "happyhorse-1-1/reference-to-video",
  input: {
    reference_image: ["https://example.com/reference.png"],
    prompt: "A cat running on the grass",
    resolution: "1080p",
    aspect_ratio: "16:9",
    duration: 5,
  },
});

console.log(
  textTask.data?.taskId,
  imageTask.data?.taskId,
  referenceTask.data?.taskId,
);
```

For 1.1 image-to-video, `image_urls` is required and accepts exactly
one first-frame image URL. For 1.1 reference-to-video,
`reference_image` accepts 1-9 image URLs and prompts can refer to
the images by position. All three generation modes use `resolution`
(`"720p"` or `"1080p"`) and integer `duration` from 3 to 15 seconds;
text-to-video and reference-to-video also expose the wider 1.1
aspect-ratio set including `"21:9"` and `"9:21"`.

## Kling 4.0 reference and keyframe models

KIE serves Kling 4.0 through the shared `kie.post.api.v1.jobs.createTask`
endpoint as `kling-4.0/reference-to-video` and
`kling-4.0/keyframe-to-video`. Both take `prompt` (1-8000 characters), an
integer `duration` from 3 to 30 seconds (default 5), `resolution`
(`"720p"`, the default, `"1080p"` or `"4k"`), `dynamic_range`
(`"sdr"`, the default, or `"hdr"`, supported only with `"1080p"` or
`"4k"`), and an optional `aspect_ratio` (`"auto"`, `"16:9"`, `"9:16"`,
`"1:1"`, `"21:9"`, `"4:3"` or `"3:4"`).

```typescript
declare const catFront: string;
declare const catSide: string;

const referenceTask = await kie.post.api.v1.jobs.createTask({
  model: "kling-4.0/reference-to-video",
  input: {
    prompt: "@Cat walks past the doll in @image_1",
    duration: 5,
    image_urls: ["https://example.com/doll.png"],
    elements: [{ name: "Cat", image_urls: [catFront, catSide] }],
  },
});

const keyframeTask = await kie.post.api.v1.jobs.createTask({
  model: "kling-4.0/keyframe-to-video",
  input: {
    prompt:
      "The cat in @first_frame turns as in @keyframe_1, then sits in @last_frame",
    duration: 5,
    first_frame_url: catFront,
    keyframe_urls: [catSide],
    last_frame_url: catFront,
  },
});

console.log(referenceTask.data?.taskId, keyframeTask.data?.taskId);
```

Without materials, reference-to-video is plain text-to-video. Mention
reference images as `@image_1`, `@image_2`, ..., reference videos as
`@video_1`, ..., and `elements` subjects or `voices` by `name`; every
mention must match a material in the request. The request schema checks
the documented limits: 10 images, 5 videos counting video subjects, 7
elements of which at most 3 are video subjects, 3 voices and 15 materials
in all. An element takes either 2-4 `image_urls` or one `video_url`, and
names are unique (case-insensitive) and avoid reserved tags such as
`image_1` or `first_frame`. Keyframe-to-video allows `duration + 1`
frames (first + keyframes + last), at most 10.

Both models bill the output seconds (99 credits / $0.495 per second at
`4k`, or 59 credits / $0.295 with video input). Reference-to-video with
video input (`video_urls` or a video subject) bills a lower per-second
rate on output + max(output, input) seconds, so its cost estimate needs
the summed input clip length as `costHints.inputDurationSeconds`. HDR
(`dynamic_range: "hdr"`) adds 8.5 credits ($0.0425) per output second at
`1080p` and 14 credits ($0.07) per output second at `4k` (input duration
is not charged for HDR). See KIE's
[reference-to-video](https://docs.kie.ai/market/kling/v4-reference-to-video.md)
and [keyframe-to-video](https://docs.kie.ai/market/kling/v4-keyframe-to-video.md)
pages.

## Kling 4.0 Flash

Kling 4.0 Flash is a cheaper 720p-only tier, served as
`kling-4.0/flash-keyframe-to-video`. It takes `prompt` (1-8000
characters), an integer `duration` from 3 to 20 seconds (default 5),
`resolution` `"720p"` (the only value and the default) and an optional
`first_frame_url`, mentioned as `@first_frame`; without it the request is
text-to-video. Flash takes no middle frames and no last frame: the input
schema is strict, so `keyframe_urls`, `last_frame_url` and any other
undocumented field are rejected before the request is sent. Without a
first frame, `aspect_ratio` sets the shape (`"16:9"`, the default,
`"9:16"`, `"1:1"`, `"21:9"`, `"4:3"` or `"3:4"`; there is no `"auto"`);
with one, the video
follows the frame.

```typescript
declare const catFront: string;

const flashTask = await kie.post.api.v1.jobs.createTask({
  model: "kling-4.0/flash-keyframe-to-video",
  input: {
    prompt: "@first_frame The cat turns its head toward the camera.",
    duration: 3,
    first_frame_url: catFront,
  },
});

console.log(flashTask.data?.taskId);
```

It bills the output seconds at 17 credits ($0.085) per second, so a 3 s
clip costs 51 credits. The docs page's callback examples (285 credits for
10 s) are copies of the non-Flash page's, not Flash bills.

`kling-4.0/flash-reference-to-video` takes the same `prompt`, `duration`
and `resolution`, an optional `aspect_ratio` that also accepts `"auto"`,
and reference materials as Kling 4.0 reference-to-video does:
`image_urls` (up to 10), `video_urls` (up to 5, 2-20 s combined with
video elements), `keep_original_sound` and `elements` (up to 7, at most
3 video subjects; 15 materials in all). Flash has no standalone `voices`,
and each element takes a `type`: `"image"` (the default) with 2-4
`image_urls`, or `"video"` with one `video_url`.

```typescript
declare const catImage: string;

const referenceTask = await kie.post.api.v1.jobs.createTask({
  model: "kling-4.0/flash-reference-to-video",
  input: {
    prompt: "@image_1 The cat turns its head toward the camera.",
    duration: 3,
    image_urls: [catImage],
  },
});

console.log(referenceTask.data?.taskId);
```

Without video input it bills 17 credits per output second. With video
input (`video_urls` or a video element) it bills 11.3 credits ($0.0565)
per second on output + max(output, input) seconds, so pass the summed
input clip length to `@apicity/cost` as `costHints.inputDurationSeconds`.
See KIE's
[Flash keyframe-to-video](https://docs.kie.ai/market/kling/v4-flash-keyframe-to-video.md)
and [Flash reference-to-video](https://docs.kie.ai/market/kling/v4-flash-reference-to-video.md)
pages.

## Kling 4.5 Preview text-to-video

`kling-4.5-preview/text-to-video` generates a 3–45 second video with sound
from a required `prompt`. It accepts no media inputs or audio switch.
For mixed text, divide the English character count by 52,000 and the other
character count by 20,000. The sum must be at most one. The local check
counts ASCII characters as English.

```typescript
const kling45TextTask = await kie.post.api.v1.jobs.createTask({
  model: "kling-4.5-preview/text-to-video",
  input: {
    prompt:
      "On a flooded Bangkok street, a man in a green T-shirt steps aside " +
      "and bows as two water monitors swim past. Handheld phone footage, " +
      "street sounds only.",
    aspect_ratio: "9:16",
    resolution: "480p",
    duration: 3,
  },
});

console.log(kling45TextTask.data?.taskId);
```

**Set both `duration` and `resolution` to control the cost.** KIE charges
11.8 credits ($0.059) per second at 480p or 44.2 credits ($0.221) at 1080p.
The recorded 3 s clip at 480p cost 35.4 credits ($0.177). Omitting both
fields gives 1080p and the length stated in the prompt, or 30 s ($6.63)
if it gives none. Without `duration`, `@apicity/cost` estimates 30 s and
warns unless you pass the prompt's length as `costHints.durationSeconds`.

The default `aspect_ratio` of `auto` follows the prompt or uses 16:9.
You can also specify 21:9, 16:9, 4:3, 1:1, 3:4 or 9:16. For a draft, set
`draft: true` and omit `resolution` or choose `480p`. The client rejects
1080p drafts. Poll `kie.get.api.v1.jobs.recordInfo(taskId)` for the
result, allowing at least 780 seconds, or supply `callBackUrl`. See
[KIE's text-to-video guide](https://docs.kie.ai/market/kling/v4-5-preview-text-to-video).

## Kling 4.5 Preview image-to-video

`kling-4.5-preview/image-to-video` animates `first_frame_url`, the one
required field (JPG, JPEG or PNG up to 30 MB, each side at least 300 px,
aspect ratio 2:5 to 5:2), and can end on `last_frame_url`. `prompt` is
optional, up to 52,000 characters of English or 20,000 with none.
Sound is always generated, and there is no `aspect_ratio` field.

```typescript
const kling45Task = await kie.post.api.v1.jobs.createTask({
  model: "kling-4.5-preview/image-to-video",
  input: {
    prompt: "He turns, bows to the lizard, and straightens up.",
    first_frame_url: "https://example.com/first-frame.jpg",
    resolution: "480p",
    duration: 3,
  },
});

console.log(kling45Task.data?.taskId);
```

It bills each second of output at 11.8 credits ($0.059) at 480p or 44.2
credits ($0.221) at 1080p. The recorded 3 s 480p clip cost 35.4 credits
($0.177) and took 122 s to render; an 895x1120 first frame gave a 560x704
video. **Send both `resolution` and `duration`.** Without them KIE makes a
1080p video as long as the prompt states, or 30 seconds when it states
none: 1,326 credits ($6.63). With `duration` omitted, `@apicity/cost`
prices a request that has a prompt only from `costHints.durationSeconds`.

`draft: true` makes a 480p draft at the 480p price; `1080p` with it is
refused before the request is sent. KIE can turn a draft into a 1080p video
within 14 days through `kling-4.5-preview/draft-to-video`, an id apicity
has no schema or price for yet. See KIE's
[Kling 4.5 Preview Image To Video](https://docs.kie.ai/market/kling/v4-5-preview-image-to-video.md)
page.

## Kling 4.5 Preview reference-to-video

`kling-4.5-preview/reference-to-video` generates a 3-45 s video with sound
from a required `prompt` (1-20,000 characters) and 1-9 reference images in
`image_urls` (PNG or JPEG up to 30 MB, each side at least 300 px, aspect
ratio 2:5 to 5:2), named in the prompt as `@image_1` to `@image_9` in array
order (the underscore is required: `@image1` is plain text). `aspect_ratio`
takes `"16:9"` (default), `"9:16"`, `"1:1"`, `"21:9"`, `"4:3"` or `"3:4"`
(no `auto`). The opening frames of a generated clip may show the reference
images; Kling documents this behavior.

```typescript
const kling45R2vTask = await kie.post.api.v1.jobs.createTask({
  model: "kling-4.5-preview/reference-to-video",
  input: {
    prompt: "The man in @image_1 (face in @image_2) tiptoes past the lizard.",
    image_urls: [
      "https://example.com/still.jpg",
      "https://example.com/face.jpg",
    ],
    aspect_ratio: "9:16",
    resolution: "480p",
    duration: 3,
  },
});

console.log(kling45R2vTask.data?.taskId);
```

It bills each second of output at 11.8 credits ($0.059) at 480p or 44.2
credits ($0.221) at 1080p; reference images add nothing to the price.
The recorded 3 s 480p clip (`9:16`, two reference images) cost 35.4 credits
($0.177) and took 150 s to render as 480x848 H.264 with stereo sound.
**Send both `resolution` and `duration`.** Without them KIE makes a 1080p
video as long as the prompt states, or 10 seconds when it states none:
442 credits ($2.21). With `duration` omitted on a non-draft request,
`@apicity/cost` prices a prompt only from `costHints.durationSeconds`.

`draft: true` makes a 480p draft at the 480p price (`1080p` is refused),
requires every image in `image_urls` to be named as `@image_1` ... `@image_N`
in the prompt (even a single image), and always bills 10 seconds when
`duration` is omitted. Tags past the end of `image_urls` are also refused
locally. KIE can turn a draft into a 1080p video within 14 days through
`kling-4.5-preview/draft-to-video`, an id apicity has no schema or price for
yet. See KIE's
[Kling 4.5 Preview Reference To Video](https://docs.kie.ai/market/kling/v4-5-preview-reference-to-video.md)
page.

## Kling 4.0 Image

`kling-4-0/image` (note the dashed version) covers text-to-image and
image-to-image. It takes a `prompt` (1-20000 characters), optional
`image_urls` (up to 10, mentioned as `@image_1`, `@image_2`, ...) and
`elements` (subjects mentioned as `@name`, each with 2-4 `image_urls`; 10
references in all), `resolution` `"2k"` (default), `"4k"` or `"8k"`,
`aspect_ratio` (default `"auto"`), and `mode`: `"default"` takes `count`
1-9 (omitted: 1), and `"series"` makes a coherent set and requires
`count` 2-10. The input is strict, so undocumented fields are rejected.

```typescript
const klingImageTask = await kie.post.api.v1.jobs.createTask({
  model: "kling-4-0/image",
  input: {
    prompt: "A red apple on a white table, studio lighting",
    resolution: "2k",
    aspect_ratio: "1:1",
    count: 1,
  },
});

console.log(klingImageTask.data?.taskId);
```

It bills each output image: 11.3 credits ($0.0565) at 2k, 17 ($0.085) at
4k and 28.3 ($0.1415) at 8k, plus 0.5 credits ($0.0025) for each
reference image or element. A recorded 2k image billed 11.3 credits. 8k
returns JPEG and 2k and 4k usually PNG, so do not assume the file
extension.

## Kling 4.0 Long Image

`kling-4-0/long-image` renders one tall image in one of two `skill`s.
`"ecommerce"` builds a product detail page from 1-3 `image_urls`
(mentioned as `@image_1`, ...), with a `length` of `short`, `medium` (the
default) or `long`. `"webpage"` designs a web page, with an optional
`style_image` (`@style`) and `subject_image` (`@subject`). A field of the
other skill is refused before the request is sent, as KIE would answer it
with 422. `resolution` is `1k` or `2k` (default `2k`).

```typescript
declare const productImageUrl: string;

const longImageTask = await kie.post.api.v1.jobs.createTask({
  model: "kling-4-0/long-image",
  input: {
    prompt: "A short product detail page for @image_1",
    skill: "ecommerce",
    image_urls: [productImageUrl],
    length: "short",
    resolution: "1k",
  },
});

console.log(longImageTask.data?.taskId);
```

It bills per long image by skill, length and resolution: ecommerce Short
42.5 / 51, Medium 84.5 / 99 and Long 141 / 155 credits, webpage 99 / 107.5
credits at 1k / 2k, plus 0.5 credits for each input image. The docs say
only resolution sets the price, but KIE's price feed prices each skill and
length, and `@apicity/cost` follows the feed. A recorded ecommerce Short
1k page from one image billed 43 credits ($0.215).

## PixVerse V6 Max text and image models

KIE serves PixVerse V6 Max through the shared
`kie.post.api.v1.jobs.createTask` endpoint as
`pixverse-v6-max/text-to-video` and `pixverse-v6-max/image-to-video`.
Both require `prompt` (1-5000 characters), `quality` (`"360p"`,
`"540p"`, `"720p"` or `"1080p"`) and an integer `duration` from 1 to 15
seconds, and take an optional `generate_audio_switch` (default `false`)
and `seed`. Text-to-video also requires `aspect_ratio` (`"16:9"`,
`"4:3"`, `"1:1"`, `"3:4"`, `"9:16"`, `"2:3"`, `"3:2"` or `"21:9"`).

```typescript
declare const firstFrame: string;

const textTask = await kie.post.api.v1.jobs.createTask({
  model: "pixverse-v6-max/text-to-video",
  input: {
    prompt: "A paper boat drifts across a calm pond at sunrise",
    aspect_ratio: "16:9",
    quality: "720p",
    duration: 5,
    generate_audio_switch: true,
  },
});

const imageTask = await kie.post.api.v1.jobs.createTask({
  model: "pixverse-v6-max/image-to-video",
  input: {
    prompt: "The cat turns its head toward the camera",
    image_urls: [firstFrame],
    quality: "720p",
    duration: 5,
  },
});

console.log(textTask.data?.taskId, imageTask.data?.taskId);
```

Image-to-video animates exactly one first-frame image, and the output
follows its aspect ratio: the request schema rejects `aspect_ratio` there,
as KIE's docs say not to send it. KIE documents neither of V6's
`generate_multi_clip_switch` and `template_id` for V6 Max.
`PixverseV6MaxTaskResultJsonSchema` parses the finished task's
`resultJson`.

Both models bill output seconds by quality and audio, from 4.8 credits
($0.024) per second at 360p without audio to 22.4 credits ($0.112) at
1080p with audio. See KIE's
[text-to-video](https://docs.kie.ai/market/pixverse/v6-max-text-to-video.md)
and [image-to-video](https://docs.kie.ai/market/pixverse/v6-max-image-to-video.md)
pages.

## PixVerse V7 text-to-video

`pixverse-v7/text-to-video` renders a clip from a `prompt` (1-20,000
characters), the only required field. KIE documents a default for every
other field: `aspect_ratio` `"16:9"` (or `"4:3"`, `"3:2"`, `"21:9"`,
`"1:1"`, `"9:16"`, `"3:4"`, `"2:3"`), an integer `duration` of 10
seconds (3 to 60), `quality` `"1080p"` (or `"480p"`, `"720p"`, `"2k"`)
and `generate_audio_switch` `true`. Unlike V6 there is no `seed`, and
`360p` and `540p` are gone.

```typescript
const v7Task = await kie.post.api.v1.jobs.createTask({
  model: "pixverse-v7/text-to-video",
  input: {
    prompt: "A paper boat drifts across a calm pond at sunrise",
    quality: "720p",
    duration: 5,
  },
});

console.log(v7Task.data?.taskId);
```

It bills seconds of output by `quality`: 7.2 credits ($0.036) per second
at 480p, 14.2 ($0.071) at 720p, 28.4 ($0.142) at 1080p and 53.4 ($0.267)
at 2k; generated audio costs nothing extra. A recorded 3 s 480p request
with nothing optional returned a 3 s 854x480 clip with audio in 37 s and
billed 21.6 credits ($0.108) at success. `resultJson.resultUrls` holds
the clip. See KIE's
[PixVerse V7 Text-to-Video](https://docs.kie.ai/market/pixverse/v7-text-to-video.md)
page.

## PixVerse V7 image-to-video

`pixverse-v7/image-to-video` animates exactly one image in `image_urls`,
the only required field; the output follows the image's aspect ratio, so
there is no `aspect_ratio`. `prompt` (up to 20,000 characters) is
optional, and `duration`, `quality` and `generate_audio_switch` take the
same values and defaults as text-to-video: 10 seconds (3 to 60),
`"1080p"` (or `"480p"`, `"720p"`, `"2k"`) and `true`.

```typescript
const v7ImageTask = await kie.post.api.v1.jobs.createTask({
  model: "pixverse-v7/image-to-video",
  input: {
    image_urls: ["https://example.com/input-image.png"],
    prompt: "The camera slowly pushes in as the cat turns its head",
    quality: "720p",
    duration: 5,
  },
});

console.log(v7ImageTask.data?.taskId);
```

It bills like text-to-video: 7.2 credits ($0.036) per second of output
at 480p, 14.2 ($0.071) at 720p, 28.4 ($0.142) at 1080p and 53.4
($0.267) at 2k; the input image and generated audio cost nothing extra.
A recorded 3 s 480p request from a 768x1024 image, with no prompt,
returned a 3 s 540x720 clip with audio in 46 s and billed 21.6 credits
($0.108) at success. See KIE's
[PixVerse V7 Image-to-Video](https://docs.kie.ai/market/pixverse/v7-image-to-video.md)
page.

## PixVerse V7 reference-to-video

`pixverse-v7/reference-to-video` (KIE's "Video Fusion") builds a clip
from references: up to 30 `image_references` for how subjects and scenes
look, up to 5 `video_references` (30 s in total) for camera movement and
motion, and up to 5 optional `audio_references` (30 s in total) for the
rhythm. Send at least one image or video reference. Each reference is an
object with its URL and an optional `ref_name`, unique across all three
lists, which the required `prompt` (1-20,000 characters) calls as `@`
plus the name followed by a space. `aspect_ratio` adds `auto` to the
text-to-video ratios (default `16:9`), and `duration`, `quality` and
`generate_audio_switch` take the text-to-video values and defaults.

```typescript
const v7FusionTask = await kie.post.api.v1.jobs.createTask({
  model: "pixverse-v7/reference-to-video",
  input: {
    prompt: "@hero walks through the market following the camera move of @move .",
    image_references: [
      { image_url: "https://example.com/hero.png", ref_name: "hero" },
    ],
    video_references: [
      { video_url: "https://example.com/move.mp4", ref_name: "move" },
    ],
    quality: "720p",
    duration: 5,
  },
});

console.log(v7FusionTask.data?.taskId);
```

It bills per second at the text-to-video rates (7.2 credits, $0.036, at
480p; 14.2, $0.071, at 720p; 28.4, $0.142, at 1080p; 53.4, $0.267, at
2k), but the billed seconds are the output duration plus the total
length of the reference videos, added together and rounded up once, up
to 90 seconds. Reference images, reference audio and generated audio
cost nothing. The request carries no clip lengths, so `@apicity/cost`
prices a request with reference videos only when
`costHints.inputDurationSeconds` declares their total. A recorded 3 s
480p request from one reference image, with nothing else optional,
returned a 3 s 854x480 clip with audio in 38 s and billed 21.6 credits
($0.108) at success. See KIE's
[PixVerse V7 Fusion / Reference-to-Video](https://docs.kie.ai/market/pixverse/v7-reference-to-video.md)
page.

## Nano Banana 3

`nano-banana-3` covers text-to-image, image-to-image, video-referenced
generation and mask editing: send only a `prompt` (1-20,000 characters),
or add up to 14 reference image URLs in `image_input` (up to 10 object
and 4 character images; JPEG, PNG or WEBP, 50 MB each), an optional
http(s) `video_url` (public YouTube link or MP4/MOV/WebM file, up to
100 MB and 10 minutes with duration metadata; combinable with
`image_input`), or an optional http(s) PNG `mask_url` (up to 50 MB, same
dimensions as the first `image_input` image; white = editable, black =
keep; requires `image_input` with at most 13 images, `aspect_ratio`
`"auto"`, `background` `"auto"`, and no `video_url`). `aspect_ratio`
takes 14 ratios from `1:8` to `8:1` or `"auto"` (the default),
`resolution` is `"1K"` (default), `"2K"`, `"4K"` or `"8K"`, `background`
is `"auto"` (default), `"transparent"` or `"opaque"`, and `output_format`
is `"auto"` (default: usually a JPEG, or a PNG when `background` is
`"transparent"`), `"png"`, `"jpeg"`, `"jpg"` or `"webp"` (use `"png"` or
`"webp"` to keep transparency). With a transparent or opaque background
KIE accepts only PNG or JPEG references. Each task returns one image.

```typescript
const nanoBanana3Task = await kie.post.api.v1.jobs.createTask({
  model: "nano-banana-3",
  input: {
    prompt: "A red apple on a white table",
    aspect_ratio: "1:1",
    resolution: "1K",
  },
});

console.log(nanoBanana3Task.data?.taskId);
```

It bills each image by `resolution`: 4 credits ($0.02) at 1K, 6 ($0.03)
at 2K, 9 ($0.045) at 4K and 18 ($0.09) at 8K, with no published
surcharge for `video_url` or `mask_url`. A recorded 1K image billed
4 credits at submission. See KIE's
[Nano Banana 3](https://docs.kie.ai/market/google/nano-banana-3.md)
page.

## Nano Banana 3 layer decomposition

`nano-banana-3-layer-decomposition` splits one image into PNG layers: an
opaque background layer with the elements removed plus one transparent
PNG per element, each at its position in the original. `image_url` takes
exactly one public PNG or JPEG URL (up to 50 MB), the optional `prompt`
(up to 2,000 characters) names the elements to separate (without it
every visual element gets its own layer), `resolution` is `"1K"`
(default), `"2K"`, `"4K"` or `"8K"` for each layer, `aspect_ratio` is
one of 14 ratios or `"auto"` (default), `num_layers` is an integer 3-6
or `"auto"` (default: the model decides), and `layer_prompts` takes 3-6
non-blank strings (1-500 characters each; the first describes the
background layer, then each element layer; when paired with `num_layers`,
`num_layers` must be `"auto"` or equal to the item count).

```typescript
const layersTask = await kie.post.api.v1.jobs.createTask({
  model: "nano-banana-3-layer-decomposition",
  input: {
    image_url: "https://example.com/bakery-window.jpg",
    prompt: "Put the baker and the shop sign on separate layers.",
    resolution: "1K",
  },
});

console.log(layersTask.data?.taskId);
```

It bills every returned image, the background included, by
`resolution`: 4 credits ($0.02) at 1K, 6 ($0.03) at 2K, 9 ($0.045) at
4K and 18 ($0.09) at 8K. KIE says a request usually returns 3 to 6
images. Pass the returned count to `@apicity/cost` as
`costHints.outputImages`; without it an integer `num_layers` or
`layer_prompts` supplies the requested count (still warning that billing
follows the layers actually returned), and otherwise the estimate assumes
6 and warns. A recorded 1K split of a cat photo returned five images and
billed 20 credits ($0.10) at success. See KIE's
[Nano Banana 3 Layer Decomposition](https://docs.kie.ai/market/google/nano-banana-3-layer-decomposition.md)
page.

## Nano Banana 3 upscale

`nano-banana-3-upscale` upscales one image and keeps its composition and
aspect ratio; it takes no prompt. `image_url` takes exactly one public
PNG or JPEG URL (up to 50 MB, each side 16 to 16,384 px, at most
8192x8192 pixels in total, aspect ratio between 1:8 and 8:1),
`resolution` is the target tier, `"2K"` (default), `"4K"` or `"8K"`
(there is no `"1K"`), and `output_format` is `"auto"` (default, which
returns a JPEG), `"jpeg"`, `"png"` or `"webp"`. `resultJson.resultUrls`
holds one upscaled image.

```typescript
const upscaleTask = await kie.post.api.v1.jobs.createTask({
  model: "nano-banana-3-upscale",
  input: {
    image_url: "https://example.com/images/photo.jpg",
    resolution: "4K",
    output_format: "png",
  },
});

console.log(upscaleTask.data?.taskId);
```

It bills one image by the target `resolution`: 6 credits ($0.03) at 2K,
9 ($0.045) at 4K and 18 ($0.09) at 8K. A recorded 2K upscale of a
768x1024 cat photo returned one 1536x2048 JPEG and billed 6 credits
($0.03) at submission. See KIE's
[Nano Banana 3 Upscale](https://docs.kie.ai/market/google/nano-banana-3-upscale.md)
page.

## Nano Banana 3 segment

`nano-banana-3-segment` cuts out objects from one source image and
returns one transparent PNG per item in `objects`, in the same order
(or one image of the marked object when `marked_image_url` is sent
alone). `image_url` takes one public http(s) PNG or JPEG URL (up to
50 MB), and at least one of `objects` (1-6 non-blank descriptions of
1-200 characters each) or `marked_image_url` (a same-size copy of
`image_url` with a red box or circle marking the target; PNG or JPEG,
up to 50 MB) is required; when both are set, `objects` describes the
marked objects. `placement` is `"original"` (default: source aspect
ratio, object at its original position, transparent surroundings) or
`"centered"` (centered, tightly cropped, redrawn cleanly), `resolution`
is `"1K"` (default), `"2K"`, `"4K"` or `"8K"`, and `prompt` takes up to
500 characters of additional cutout instructions.

```typescript
const segmentTask = await kie.post.api.v1.jobs.createTask({
  model: "nano-banana-3-segment",
  input: {
    image_url: "https://example.com/images/photo.jpg",
    objects: ["the mint green bicycle", "the glass greenhouse"],
    placement: "original",
    resolution: "1K",
  },
});

console.log(segmentTask.data?.taskId);
```

It bills every returned image (one per object) by `resolution`: 4
credits ($0.02) at 1K, 6 ($0.03) at 2K, 9 ($0.045) at 4K and 18 ($0.09)
at 8K. `@apicity/cost` uses `objects.length` when `objects` is sent;
with `marked_image_url` alone it assumes 1 image and warns (pass
`costHints.outputImages` to override). A recorded 1K cutout of a cat
photo returned one transparent PNG in 15 s and billed 4 credits ($0.02)
at success. See KIE's
[Nano Banana 3 Segment](https://docs.kie.ai/market/google/nano-banana-3-segment.md)
page.

## Suno V6 music

Use `createTask` with `model: "ai-music-api/generate"` and set `input.model`
to `"V6"`, `"V6_MINI"`, `"V6_WILD"`, `"V6_1"` or `"V6_1_WILD"`. Suno v6.1
offers clearer sound, crisper vocals and closer adherence to detailed
prompts. Suno v6.1-wild expands on `V6_WILD` with a wider range of sounds
and more varied melodies. The legacy
`post.api.v1.generate` call and its V4 to V5_5 models are unchanged, but
KIE lists those versions as discontinued. `custom_mode`, `instrumental`
and `input.model` are required, and the input is snake_case. In custom
mode `title` (up to 80 characters) is required, along with at least one
of `style` (up to 1,000 characters), `lyrics` (up to 5,000 characters) or
`negative_tags`. The controls for `duration` (10-360 s),
`vocal_gender`, `style_weight`, `weirdness_constraint`, `audio_weight`,
`variety` and `max_mode` apply only there. With `custom_mode: false`,
send a `prompt` (up to 3,000 characters), `style`, `lyrics` or reference
URLs in `image_urls`, `video_urls`, `audio_urls` or `midi_urls`.
`V6_WILD`, `V6_1` and `V6_1_WILD` accept one MIDI reference. KIE switches
`V6` and `V6_MINI` to `V6_WILD` when you supply MIDI.

```typescript
const sunoTask = await kie.post.api.v1.jobs.createTask({
  model: "ai-music-api/generate",
  input: {
    custom_mode: true,
    instrumental: true,
    model: "V6_1",
    title: "V6.1 Test",
    style: "ambient piano",
    duration: 10,
  },
});

console.log(sunoTask.data?.taskId);
```

Each request costs 12 credits ($0.06) across versions and durations.
Max Mode (`input.max_mode: true`, custom mode only) costs 24 credits
($0.12). Poll `get.api.v1.jobs.recordInfo` for both tracks in `resultJson`.
Duration is a target. The recorded v6.1 request above returned tracks
of 10.56 s and 11.48 s. With the same target, `V6_1_WILD` returned
9.92 s and 9.6 s. Each request cost 12 credits. See KIE's
[Generate Music](https://docs.kie.ai/suno-api/generate-music.md) page.

## Suno Speech

Use `createTask` with `model: "ai-music-api/speech"` to generate spoken
audio with tone, rhythm, emotion and optional background music. Unlike
`ai-music-api/generate` (snake_case `custom_mode` and Max Mode), speech
uses a required camelCase `customMode` boolean that switches between two
disjoint input shapes:

- **Simple (`customMode: false`)**: requires `prompt` (1–3,000 trimmed
  characters; the model writes the script) and forbids `script`, `tone`,
  `variety`, `vocalGender` and `backgroundMusic`.
- **Advanced (`customMode: true`)**: requires `script` (1–5,000 trimmed
  characters, multiline supported), forbids `prompt`, and accepts optional
  `tone` (0–1,000 trimmed characters), `variety` (integer `0`–`4`),
  `vocalGender` (`"f"` or `"m"`, case-insensitive) and `backgroundMusic`
  (boolean).

Both modes accept optional `input.model` (`"V6_MINI"` default, `"V6"`,
`"V6_WILD"`, `"V6_1"` or `"V6_1_WILD"`). Strict validation refuses mode
mixing and snake_case music fields (`custom_mode`, `max_mode`) before
transport.

```typescript
const speechTask = await kie.post.api.v1.jobs.createTask({
  model: "ai-music-api/speech",
  input: {
    customMode: true,
    script: "Hello.",
  },
});

console.log(speechTask.data?.taskId);
```

Each request costs a flat 12 credits ($0.06) across both modes and all
five versions (no Max Mode multiplier). Poll `get.api.v1.jobs.recordInfo`
(allow at least 120 s; recent 7-day latency is P50 20 s / P90 43 s). The
completed task returns the generated tracks in both `data.resultJson`
(JSON-encoded `data[]`) and `data.response.data[]` (`audio_url`, `id`,
`duration`, `stream_audio_url`). The recorded minimal advanced-mode call
(`script: "Hello."`, default `V6_MINI`) completed in 20 s with two MP3
tracks (14.4 s and 19.16 s) and billed 12 credits ($0.06). See KIE's
[Generate Speech](https://docs.kie.ai/suno-api/generate-speech.md) page.

## GPT Image 2.6 models

KIE serves GPT Image 2.6 Sunburst and Flare through the shared
`kie.post.api.v1.jobs.createTask` endpoint as
`gpt-image-2-6/sunburst-text-to-image`,
`gpt-image-2-6/sunburst-image-to-image`,
`gpt-image-2-6/flare-text-to-image` and
`gpt-image-2-6/flare-image-to-image`. KIE spells the 2.6 ids
version-first, with a `/` before the tier (2.5 used
`gpt-image-2-5-sunburst-text-to-image`). The Flare pages are the
Sunburst pages under another name, so both tiers take the same fields
and rules. `prompt` (1-32,000
characters) is required, and image-to-image also requires 1-16
`input_urls`. The defaults are `aspect_ratio` `"auto"`, `resolution`
`"1K"`, `quality` `"medium"`, `complexity` `"high"`,
`moderation` `"low"`, `background` `"auto"` and `output_format`
`"png"`. The schemas enforce the pages' format rules:
`output_compression` (0-100) goes with jpeg or webp, the GIF fields
(`frame_count`, `frame_duration_ms`, and `size` on text-to-image) with
gif, and the `svg` object (`svg.model`, default `"gpt-5.6-luna"`) with
svg. A transparent background needs png, webp or gif. Image-to-image
takes an inpaint `mask_url` or a `markup` overlay, never both, and no
mask with gif or svg output.

If your image must show the word `kie`, use another provider. On
2026-12-25, one `gpt-image-2-6/sunburst-text-to-image` render showed
`AI API platform` in place of `kie` in both labels and code. The
prompt echoed in `param` still contained `kie`. The cause is unknown.

```typescript
declare const reference: string;

const textTask = await kie.post.api.v1.jobs.createTask({
  model: "gpt-image-2-6/sunburst-text-to-image",
  input: {
    prompt: "A red balloon.",
    quality: "low",
    complexity: "low",
    aspect_ratio: "1:1",
    output_format: "jpeg",
  },
});

const editTask = await kie.post.api.v1.jobs.createTask({
  model: "gpt-image-2-6/sunburst-image-to-image",
  input: {
    prompt: "Add a small red scarf to the cat.",
    input_urls: [reference],
    quality: "low",
  },
});

const flareTask = await kie.post.api.v1.jobs.createTask({
  model: "gpt-image-2-6/flare-image-to-image",
  input: {
    prompt: "Add a small red scarf to the cat.",
    input_urls: [reference],
    quality: "low",
  },
});

console.log(
  textTask.data?.taskId,
  editTask.data?.taskId,
  flareTask.data?.taskId
);
```

The models bill tokens, not images, at the same rates for both tiers:
per million tokens, 900 credits ($4.50) for text input, 1,440 ($7.20)
for image input, including the reference images, 5,400 ($27.00) for
image output, and cached input at a quarter of those rates. SVG output
also bills the `svg.model` author's tokens. No request shows the
generated image's tokens, so `@apicity/cost` prices them from the usage
you declare. See KIE's Sunburst
[text-to-image](https://docs.kie.ai/market/gpt/gpt-image-2-6-sunburst-text-to-image.md)
and [image-to-image](https://docs.kie.ai/market/gpt/gpt-image-2-6-sunburst-image-to-image.md)
pages and the Flare
[text-to-image](https://docs.kie.ai/market/gpt/gpt-image-2-6-flare-text-to-image.md)
and [image-to-image](https://docs.kie.ai/market/gpt/gpt-image-2-6-flare-image-to-image.md)
pages.

KIE also serves GPT Image 2.6 through an economy channel, at a flat 5
credits ($0.025) per image, as `gpt-image-2-6/economy-text-to-image`.
It renders 1K only, and its contract is narrower: eight `aspect_ratio`
values (`auto`, `1:1`, `16:9`, `9:16`, `3:2`, `2:3`, `21:9`, `4:3`),
`background`, and png or gif output, with no `quality`, `resolution` or
`complexity`. `prompt` (1-20,000 characters) and `aspect_ratio` are
required. KIE documents an `auto` default for `aspect_ratio`, but a task
sent without the field fails upstream with failCode 500 (refunded), so
the schema rejects it before the call. The other fields default as
documented: `background` `"auto"`, `output_format` `"png"`, and the
GIF-only `frame_count` and `frame_duration_ms` `"auto"`. KIE publishes
no gif price, so `@apicity/cost` quotes png output only.
`gpt-image-2-6/economy-image-to-image` takes the same fields without the
GIF ones, png output only, and up to 16 optional `input_urls`, at the
same 5 credits per image whatever the input count; `aspect_ratio` is
required there too. See KIE's economy
[text-to-image](https://docs.kie.ai/market/gpt/gpt-image-2-6-economy-text-to-image.md)
and [image-to-image](https://docs.kie.ai/market/gpt/gpt-image-2-6-economy-image-to-image.md)
pages.

```typescript
const economyTask = await kie.post.api.v1.jobs.createTask({
  model: "gpt-image-2-6/economy-text-to-image",
  input: { prompt: "A red balloon.", aspect_ratio: "auto" },
});

const economyEdit = await kie.post.api.v1.jobs.createTask({
  model: "gpt-image-2-6/economy-image-to-image",
  input: {
    prompt: "Add a small red scarf to the cat.",
    input_urls: [reference],
    aspect_ratio: "auto",
  },
});

console.log(economyTask.data?.taskId, economyEdit.data?.taskId);
```

## Gemini Omni Flash 1.2

KIE serves Gemini Omni Flash 1.2 through the shared
`kie.post.api.v1.jobs.createTask` endpoint as
`google/gemini-omni-flash-1-2`. One id covers four modes, chosen by the
inputs: text with optional reference `image_urls` (up to 6) and
`character_ids` (up to 2), a first frame, a first and last frame, and a
video edit (`video_list`, one clip of at most 15 s). `prompt` (1-20,000
characters) is required. `duration` is an integer from 3 to 15 seconds,
3 to 10 with a first and last frame, and is required in every mode but
the video edit, where it must not be sent: the output follows the input
video. The defaults are `aspect_ratio` `"16:9"` and `resolution`
`"720p"`, and `seeds` takes one integer from 10000 to 99999. The schema
enforces the page's rules: no reference images, video or characters with
a frame, `last_frame_url` only with `first_frame_url`, and at most 7
quota slots, one per reference image and two for a video. This is not
1.1's contract: 1.2 dropped `audio_ids`, takes `video_list` as plain URLs
and `duration` as an integer, and renamed `seed` to `seeds`.

```typescript
declare const clip: string;

const textTask = await kie.post.api.v1.jobs.createTask({
  model: "google/gemini-omni-flash-1-2",
  input: {
    prompt: "A red panda waves once, then holds still.",
    duration: 3,
    resolution: "360p",
  },
});

const editTask = await kie.post.api.v1.jobs.createTask({
  model: "google/gemini-omni-flash-1-2",
  input: {
    prompt: "Restyle the clip as a watercolor.",
    video_list: [clip],
  },
});

console.log(textTask.data?.taskId, editTask.data?.taskId);
```

The model bills output seconds by resolution: 4 credits ($0.02) per
second at 360p, 9 ($0.045) at 720p, 10 ($0.05) at 1080p and 22 ($0.11)
at 4k. A video edit bills the input video's length, so pass that length
to `@apicity/cost` as `costHints.durationSeconds`. See KIE's
[Gemini Omni 1.2 Flash](https://docs.kie.ai/market/google/gemini-omni-flash-1-2.md)
page.

## Gemini Omni Flash 1.2 Extend

`google/gemini-omni-flash-1-2-extend` adds 3-10 seconds (`duration`) to
the end of a completed `google/gemini-omni-flash-1-2` task or extend task,
named by `task_id`, with a `prompt` (1-20000 characters) for what happens
next and up to 3 reference `image_urls`. The source video must be 360p or
720p and at most 15 s long; the output keeps its resolution, and the new
task id can be extended again while the result stays within 15 s.

```typescript
declare const omniSourceTaskId: string;

const extendTask = await kie.post.api.v1.jobs.createTask({
  model: "google/gemini-omni-flash-1-2-extend",
  input: {
    task_id: omniSourceTaskId,
    prompt: "The red panda turns and walks out of frame.",
    duration: 3,
  },
});

console.log(extendTask.data?.taskId);
```

Only the added seconds bill, at the source's resolution: 4 credits ($0.02)
per second at 360p and 9 ($0.045) at 720p. The request does not carry that
resolution, so pass it to `@apicity/cost` as `costHints.inputResolution`
(`"360p"` or `"720p"`). A recorded 3 s extend of a 360p source billed 12
credits.

## Seedream 5.5 models

KIE serves Seedream 5.5 through the shared
`kie.post.api.v1.jobs.createTask` endpoint as
`seedream/5-5-text-to-image`, `seedream/5-5-image-to-image` and
`seedream/5-5-layer-decomposition`. KIE spells the 5.5 ids with a dash
(`seedream/5-5-...`), where 4.5 used a dot (`seedream/4.5-edit`); the
Seedream model alias reads both. The text and image models require
`prompt` (5-5,000 characters). Text-to-image also requires
`aspect_ratio`, one of eight ratios with no `"auto"`. Image-to-image
requires 1-10 `image_urls` and defaults `aspect_ratio` to `"auto"`. Both
default `size` to `"2K"`, `output_format` to `"png"`, `background` to
`"auto"` and `nsfw_checker` to `false`, and a transparent background
needs png output.

```typescript
declare const reference: string;

const generated = await kie.post.api.v1.jobs.createTask({
  model: "seedream/5-5-text-to-image",
  input: {
    prompt: "A red balloon floating over a quiet street.",
    aspect_ratio: "1:1",
    size: "1K",
  },
});

const edited = await kie.post.api.v1.jobs.createTask({
  model: "seedream/5-5-image-to-image",
  input: {
    prompt: "Add a small red scarf to the cat.",
    image_urls: [reference],
    size: "1K",
  },
});

console.log(generated.data?.taskId, edited.data?.taskId);
```

Each output image costs 3.6 credits ($0.018) at 1K or 1.5K, 6.3 credits
($0.0315) at 2K, or 14.2 credits ($0.071) at 3K. Image-to-image adds
1.44 credits ($0.0072) per input image. For a 3K edit, supply a fixed
`aspect_ratio` such as `1:1`.

Layer decomposition splits one `image_url` into a base image plus
separated layers. `prompt` (up to 2,000 characters, with optional
`<bbox>x1 y1 x2 y2</bbox>` positions) is optional. `size` defaults to
`"auto"`, which keeps the input size within 1K-2K. `output_format` sets
only the base image, since layers are always transparent PNG.
`max_images` (2-100, default 30) caps the returned images, the base
included.

```typescript
declare const source: string;

const layers = await kie.post.api.v1.jobs.createTask({
  model: "seedream/5-5-layer-decomposition",
  input: {
    image_url: source,
    size: "1K",
    max_images: 2,
  },
});

console.log(layers.data?.taskId);
```

It bills every returned image at the `size` rate, with `auto` at the 2K
rate, plus 1.44 credits for the input image. A 1K job that returned two
images cost 8.64 credits. `@apicity/cost` reads the returned count from
`costHints.outputImages`. Without it, the estimate assumes `max_images`
and warns that the figure is an upper bound. See KIE's
[text-to-image](https://docs.kie.ai/market/seedream/5-5-text-to-image.md),
[image-to-image](https://docs.kie.ai/market/seedream/5-5-image-to-image.md)
and
[layer decomposition](https://docs.kie.ai/market/seedream/5-5-layer-decomposition.md)
pages.

## MiniMax H3 Image

KIE serves MiniMax H3 Image through the shared
`kie.post.api.v1.jobs.createTask` endpoint as `minimax-h3/text-to-image`.
`prompt` (1-5,000 characters, Chinese or English) is required, and each
task returns one image. Size it with a tier and a ratio: `resolution`
(`"1K"`, `"2K"` or `"4K"`, about 1, 4 or 16 MP; default `"2K"`) and one
of eleven `aspect_ratio` values (default `"auto"`, which lets the prompt
rewriter choose). Or give a custom `width` and `height`: 1-8,192 pixels
each, 655,360-20,000,000 in total, between 1:3 and 3:1. The schema
rejects a custom size sent with `resolution` or `aspect_ratio`, as KIE
does, and a lone `width` or `height`. `expand_prompt` (default `true`)
rewrites the prompt into a detailed English description, and `seed`
(0-2,147,483,647) reproduces a result only with `expand_prompt: false`.
`output_format` is `"png"` (default) or `"jpeg"`. The result returns the
seed it used beside the image URL (`MiniMaxH3ImageTaskResultJsonSchema`).

```typescript
const tiered = await kie.post.api.v1.jobs.createTask({
  model: "minimax-h3/text-to-image",
  input: {
    prompt: "A red balloon.",
    aspect_ratio: "1:1",
    resolution: "1K",
    output_format: "jpeg",
  },
});

const custom = await kie.post.api.v1.jobs.createTask({
  model: "minimax-h3/text-to-image",
  input: { prompt: "A red balloon.", width: 1920, height: 1080 },
});

console.log(tiered.data?.taskId, custom.data?.taskId);
```

Each image bills by its total pixels: 1.8 credits ($0.009) up to 4.5 MP,
which covers 1K and 2K, and 5.5 ($0.0275) up to 20 MP (4K). A custom size
takes its tier from its pixels: up to 1.2 MP as 1K, up to 4.5 MP as 2K,
and larger as 4K, so 1920 x 1080 costs 1.8 credits.

`minimax-h3/image-edit` takes the same fields plus 1-16 reference
`image_urls` (public http(s) URLs, each at most 20 MB and 64 MP), which the
prompt names `<Picture 1>`, `<Picture 2>` and so on, in order. Its
`aspect_ratio` `"auto"` follows the first reference image.

```typescript
declare const reference: string;

const edited = await kie.post.api.v1.jobs.createTask({
  model: "minimax-h3/image-edit",
  input: {
    prompt: "Add a small red scarf to the cat in <Picture 1>.",
    image_urls: [reference],
    resolution: "1K",
  },
});

console.log(edited.data?.taskId);
```

Every reference image adds 0.5 credits ($0.0025), the first included, so a
1K edit of one image costs 2.3 credits. See KIE's
[text-to-image](https://docs.kie.ai/market/minimax-h3/text-to-image.md)
and [image edit](https://docs.kie.ai/market/minimax-h3/image-edit.md)
pages.

## KIE Image Upscale

KIE's own upscaler is `kie/image-upscale` on the shared
`kie.post.api.v1.jobs.createTask` endpoint. It takes one public http(s)
`image_url` (JPG, PNG, WEBP, or GIF, of which only the first frame is used;
at most 20 MB) and an `upscale_factor` of `"1"`, `"2"`, `"4"` or `"8"`
(default `"2"`) that multiplies the width and the height; `"1"` enhances
the image at its own size. The output must stay within 67,108,864 pixels
and 16,384 px per side: KIE checks the input's width x height x factor
squared at submission and answers 422, with no task and no charge, when
it is over. JPG and WEBP keep their format, and anything else comes back
as PNG.

```typescript
declare const photo: string;

const upscaled = await kie.post.api.v1.jobs.createTask({
  model: "kie/image-upscale",
  input: { image_url: photo, upscale_factor: "2" },
});

console.log(upscaled.data?.taskId);
```

Each task bills one tier by its total output pixels: 1.5 credits ($0.0075)
up to 4.19 MP (2K), 4 ($0.02) up to 16.78 MP (4K) and 12 ($0.06) up to
67.11 MP (8K), so a 768 x 1024 photo at the default factor (1536 x 2048
out) costs 1.5 credits. The request does not carry the input's size, so
pass it to `@apicity/cost` as `costHints.inputWidth` and
`costHints.inputHeight`; without them the estimate quotes the 8K tier as
an upper bound and warns. See KIE's
[Image Upscale](https://docs.kie.ai/market/kie/image-upscale.md) page.

## KIE Video Upscale

KIE's video upscaler is `video/upscale` on the same endpoint. It takes one
public http(s) `video_url` (MP4, MOV or MKV, at most 50 MB and 60 s; KIE
checks both after download, so an over-limit video fails the task rather
than the submit) and a `resolution` output box of `"1080P"`, `"2K"` or
`"4K"` (uppercase, exactly as written; default `"2K"`): 1920 x 1080,
2560 x 1440 or 3840 x 2160, rotated for portrait. The source is fitted
inside the box with its aspect ratio kept and nothing cropped, so a 720 x
960 clip at 1080P comes back 1080 x 1440. A larger source is scaled down
and enhanced. The output keeps the frame rate, frame count and audio.

```typescript
declare const clip: string;

const video = await kie.post.api.v1.jobs.createTask({
  model: "video/upscale",
  input: { video_url: clip, resolution: "1080P" },
});

console.log(video.data?.taskId);
```

Each second of input video bills at the box's rate: 1.5 credits
($0.0075) at 1080P, 3 ($0.015) at 2K and 6 ($0.03) at 4K, so a 3 s clip
at 1080P costs 4.5 credits. The request has no duration, so pass the
clip's length to `@apicity/cost` as `costHints.durationSeconds`. See
KIE's [Video Upscale](https://docs.kie.ai/market/kie/video-upscale.md)
page.

## Grok Imagine Upscale

`grok-imagine/upscale` upscales a finished `grok-imagine/text-to-video`
or `grok-imagine/image-to-video` task, named by its `task_id`, to the
`resolution` target `"720p"` (the default) or `"1080p"`.

```typescript
declare const grokVideoTaskId: string;

const grokUpscale = await kie.post.api.v1.jobs.createTask({
  model: "grok-imagine/upscale",
  input: { task_id: grokVideoTaskId, resolution: "1080p" },
});

console.log(grokUpscale.data?.taskId);
```

Each upscale bills one flat fee for its source-to-target pair: 10
credits ($0.05) for 480p to 720p, 30 ($0.15) for 480p to 1080p and 20
($0.10) for 720p to 1080p. KIE publishes no 720p-to-720p tier. The
request names the source task, not its resolution, so pass that
resolution to `@apicity/cost` as `costHints.inputResolution` (`"480p"`
or `"720p"`); without it the estimate fails closed. See KIE's
[Grok Imagine Upscale](https://docs.kie.ai/market/grok-imagine/upscale.md)
page.

## Seedance 2.5 audio

The exported schema defaults `bytedance/seedance-2-5` `generate_audio` to
`false`, which every recorded run sent. KIE's own default is `true`, and
createTask sends the request as written, so send `generate_audio: false`
for a silent clip. The price does not depend on it.

## Seedance 2.5 draft rendering

Create a `bytedance/seedance-2-5` task with `input.draft: true` and
`input.resolution: "480p"`, then poll `get.api.v1.jobs.recordInfo` until it
succeeds. Its task ID is valid for seven days. Submit a
`bytedance/seedance-2-5-draft` task with
`input: { draft_task_id: "<source-task-id>", resolution: "1080p" }`
to render it. Optional fields are `output_format` (`mp4` or `mov`),
`return_last_frame`, and `nsfw_checker`. Poll the render task for its video.

The render inherits source duration and video-input billing mode; the precursor
is charged separately. Cost estimates require `costHints.durationSeconds` and
`costHints.inputDurationSeconds` (explicitly `0` for a source without video).
These hints stay off the wire. See the
[upstream draft documentation](https://docs.kie.ai/market/bytedance/seedance-2-5-draft).

## Seedance 2.5 4K

`bytedance/seedance-2-5` takes `resolution: "4k"`: 3840x2160 at 16:9,
encoded as H.265 (HEVC) 10-bit, so the player or pipeline must decode
HEVC. It bills 251 credits ($1.255) per second without video input and
155 ($0.775) with it, on the input and output seconds together. Draft
mode stays 480p and the draft render stays 1080p. Seedance 2.5 also takes
`omni_reference_task_type` under the rules described for Flash below. See
KIE's [Seedance 2.5](https://docs.kie.ai/market/bytedance/seedance-2-5.md)
page.

## Seedance 2.5 Flash

`bytedance/seedance-2-5-flash` takes the Seedance 2.5 fields at lower
limits: a 20480-character prompt, up to 10 reference images, 5 videos and
5 audio clips, `480p` or `720p` only, and no draft mode. A text-to-video
request needs a `prompt`. `omni_reference_task_type` (`auto`, `reference`,
`edit` or `extend`) applies only with reference materials: `edit` and
`extend` need `reference_video_urls` and the `adaptive` aspect ratio, and
`edit` also needs `duration: -1`.

```typescript
const flash = await kie.post.api.v1.jobs.createTask({
  model: "bytedance/seedance-2-5-flash",
  input: {
    prompt: "A red kite drifts across a clear blue sky",
    resolution: "480p",
    duration: 4,
    generate_audio: false,
  },
});

console.log(flash.data?.taskId);
```

It bills per second by resolution and video input: 18.5 credits
($0.0925) at 480p and 41 ($0.205) at 720p without video input, and 11.5
($0.0575) and 25.5 ($0.1275) with it, on the input and output seconds
together. `duration` has no default: omitted, or `-1`, the model picks the
length and KIE bills what it generates, so pass the expected length to
`@apicity/cost` as `costHints.durationSeconds`. A recorded 4 s clip at
480p billed 74 credits ($0.37). See KIE's
[Seedance 2.5 Flash](https://docs.kie.ai/market/bytedance/seedance-2-5-flash.md)
page.

## Seedance 2.6

`bytedance/seedance-2-6` takes the Seedance 2.5 fields at `720p`, `1080p`
or `4k`, with a 20480-character prompt and no draft mode. One model id
covers text-to-video (`prompt`), image-to-video (`first_frame_url`, with an
optional `last_frame_url`) and reference-to-video (up to 30 images, 10
videos and 10 audio clips); frames and references cannot be combined.
`omni_reference_task_type` follows the rules described for 2.5 Flash above,
so `"edit"` and `"extend"` give video-to-video on `reference_video_urls`.

```typescript
declare const firstFrame: string;

const seedance26 = await kie.post.api.v1.jobs.createTask({
  model: "bytedance/seedance-2-6",
  input: {
    prompt: "The cat blinks slowly and turns its head toward the camera.",
    first_frame_url: firstFrame,
    resolution: "720p",
    duration: 4,
    generate_audio: false,
  },
});

console.log(seedance26.data?.taskId);
```

It bills per second by resolution and video input: 66.5 credits ($0.3325)
at 720p, 167.5 ($0.8375) at 1080p and 267 ($1.335) at 4k without video
input, and 40.5 ($0.2025), 100.5 ($0.5025) and 165.5 ($0.8275) with it, on
the input and output seconds together. An omitted `duration` is 5 s; with
`-1`, pass the expected length to `@apicity/cost` as
`costHints.durationSeconds`. The recorded call above on a 3:4 photo rendered
a 4.04 s 834x1112 clip in 235 s and billed 266 credits ($1.33). See KIE's
[Seedance 2.6](https://docs.kie.ai/market/bytedance/seedance-2-6.md) page.

## Seedance 2.6 Flash

`bytedance/seedance-2-6-flash` takes the Seedance 2.6 request above, under
the same rules, at `720p` or `1080p` with up to 10 reference images, 5
videos and 5 audio clips. Under KIE's 20% limited-time promotion (until
2027-01-31 24:00 UTC+8 / `2027-01-31T16:00:00Z`), it bills 22 credits
($0.11) per second at 720p and 45.2 ($0.226) at 1080p without video input,
and 13.2 ($0.066) and 27.2 ($0.136) with it, on the input and output
seconds together (regular rates afterwards: 27.5 / 56.5 and 16.5 / 34
credits/s). The Seedance 2.6 call above, recorded on Flash on 2026-12-23
before the promotion, billed 110 credits ($0.55) for a 4.04 s 834x1112
clip; that task took 663 s, so poll with a long timeout. See KIE's
[Seedance 2.6 Flash](https://docs.kie.ai/market/bytedance/seedance-2-6-flash.md)
page.

## Seedance 2 Mini createTask flow

Seedance 2 Mini also uses the shared KIE jobs endpoints. Submit
`model: "bytedance/seedance-2-mini"` to
`kie.post.api.v1.jobs.createTask`, then poll
`kie.get.api.v1.jobs.recordInfo(taskId)` or pass `callBackUrl` for
completion notifications.

```typescript
const miniTask = await kie.post.api.v1.jobs.createTask({
  model: "bytedance/seedance-2-mini",
  input: {
    prompt: "A compact launch video with crisp product details.",
    reference_image_urls: ["https://example.com/product.png"],
    reference_video_urls: ["https://example.com/source.mp4"],
    reference_audio_urls: ["https://example.com/voice.wav"],
    generate_audio: false,
    resolution: "720p",
    aspect_ratio: "16:9",
    duration: 15,
    web_search: false,
    nsfw_checker: true,
  },
  callBackUrl: "https://example.com/api/kie-callback",
});

const miniInfo = await kie.get.api.v1.jobs.recordInfo(
  miniTask.data!.taskId
);
const miniResult = miniInfo.data?.resultJson
  ? JSON.parse(miniInfo.data.resultJson)
  : null;
console.log(miniInfo.data?.state, miniResult?.resultUrls);
```

The example explicitly sets `duration: 15` as an upper-bound override.
When `duration` is omitted, the exported schema applies its 5-second
default.

`prompt` is optional and capped at 20000 characters. Media references
default to empty arrays when using the exported Zod schema. `duration`
is an integer from 4 to 15 seconds, `resolution` is `480p` or `720p`,
and `aspect_ratio` is one of `16:9`, `4:3`, `1:1`, `3:4`, `9:16`,
`21:9`, or `adaptive`. The schema defaults are `generate_audio: true`,
`resolution: "720p"`, `aspect_ratio: "16:9"`, `duration: 5`,
`web_search: false`, and `nsfw_checker: true`.

For image-to-video, pass `first_frame_url`, or `first_frame_url` and
`last_frame_url` (an image URL or `asset://{assetId}`) instead of
references: the docs make first frame, first and last frames, and
multimodal reference mutually exclusive, so a frame with any non-empty
`reference_*_urls` is refused. A frame is an image, so it bills in the
no-video column.

## LTX 2.5 Fast text-to-video

`ltx/2-5-fast-text-to-video` (Lightricks) makes video with native audio
from a 1-5000 character `prompt`: text in quotes is spoken as dialogue, and
`Shot 1 / Shot 2` writes several shots. `resolution` is `720p`, `1080p`
(default) or `1440p`; `fps` is 24 (default), 25, 48 or 50; `duration` is
6-20 seconds in steps of 2 (default 10), and only 6, 8 or 10 at `1440p` or
at 48 or 50 fps, which the schema refuses otherwise. `aspect_ratio` is
`16:9` (default), `9:16`, `1:1`, `3:2` or `2:3`, and `seed` is optional.

```typescript
const ltx = await kie.post.api.v1.jobs.createTask({
  model: "ltx/2-5-fast-text-to-video",
  input: {
    prompt: "A paper lantern drifts over a calm lake at dusk",
    resolution: "720p",
    duration: 6,
  },
});

console.log(ltx.data?.taskId);
```

It bills each second of video by resolution: 10.8 credits ($0.054) at
720p, 15.6 ($0.078) at 1080p and 22.8 ($0.114) at 1440p. The frame rate
does not change the price. A recorded 6 s clip at 720p billed 64.8 credits
($0.324). See KIE's
[LTX 2.5 Fast Text-to-Video](https://docs.kie.ai/market/ltx/2-5-fast-text-to-video.md)
page.

## LTX 2.5 Fast image-to-video

`ltx/2-5-fast-image-to-video` animates `image_url` (a public JPG, PNG or
WEBP URL up to 10 MB) as the first frame, with native audio, from a
1-5000 character `prompt`. The image sets the aspect ratio: the short side
equals `resolution` and ratios beyond 3:1 are capped at 3:1, so there is no
`aspect_ratio` field. `resolution`, `fps`, `duration` and `seed` work as on
the text-to-video model, including the 6, 8 or 10 second limit at `1440p`
or at 48 or 50 fps.

```typescript
const animated = await kie.post.api.v1.jobs.createTask({
  model: "ltx/2-5-fast-image-to-video",
  input: {
    image_url: "https://example.com/cat.jpg",
    prompt: "The cat slowly turns its head toward the camera",
    resolution: "720p",
    duration: 6,
  },
});

console.log(animated.data?.taskId);
```

It bills the Fast rates per second of video: 10.8 credits ($0.054) at
720p, 15.6 ($0.078) at 1080p and 22.8 ($0.114) at 1440p; the image adds
nothing. A recorded 6 s clip at 720p from a 768x1024 photo came back
720x960 and billed 64.8 credits ($0.324). See KIE's
[LTX 2.5 Fast Image-to-Video](https://docs.kie.ai/market/ltx/2-5-fast-image-to-video.md)
page.

## LTX 2.5 Fast audio-to-video

`ltx/2-5-fast-audio-to-video` makes a talking, singing or music video that
follows `audio_url` (MP3, WAV, M4A, AAC, OGG or FLAC, at least 2 seconds,
up to 50 MB), which becomes the soundtrack. `image_url` is an optional
first frame: with it the output keeps the image's aspect ratio, without it
the output is 16:9. `duration` is optional: 2-20 seconds (decimals allowed)
cut from the start of the audio, at most 10 at `1440p` or at 48 or 50 fps;
omitted, the video matches the audio, cut to that limit. The audio must not
be shorter than `duration`. `prompt`, `resolution`, `fps` and `seed` work
as on the text-to-video model.

```typescript
const talking = await kie.post.api.v1.jobs.createTask({
  model: "ltx/2-5-fast-audio-to-video",
  input: {
    audio_url: "https://example.com/voice.mp3",
    prompt: "A radio host speaks into a studio microphone",
    resolution: "720p",
    duration: 2,
  },
});

console.log(talking.data?.taskId);
```

It bills the Fast rates on the actual video length, to 0.01 s: 10.8
credits ($0.054) per second at 720p, 15.6 ($0.078) at 1080p and 22.8
($0.114) at 1440p. Without `duration` the request does not carry the
length, so pass the audio's length to `@apicity/cost` as
`costHints.durationSeconds`. A recorded 2 s clip at 720p billed 21.6
credits ($0.108), charged at success. See KIE's
[LTX 2.5 Fast Audio-to-Video](https://docs.kie.ai/market/ltx/2-5-fast-audio-to-video.md)
page.

## LTX 2.5 Pro text-to-video

`ltx/2-5-pro-text-to-video` is the Pro tier of LTX 2.5 text-to-video, with
finer faces, textures and on-screen text than Fast. It takes the Fast
model's `prompt`, `fps`, `aspect_ratio` and `seed`, but `resolution` is only
`720p` or `1080p` (default) and `duration` is 6, 8 or 10 seconds (default
10) at any frame rate.

```typescript
const pro = await kie.post.api.v1.jobs.createTask({
  model: "ltx/2-5-pro-text-to-video",
  input: {
    prompt: "A paper lantern drifts over a calm lake at dusk",
    resolution: "720p",
    duration: 6,
  },
});

console.log(pro.data?.taskId);
```

It bills each second of video by resolution: 14.4 credits ($0.072) at
720p and 20.4 ($0.102) at 1080p; the frame rate does not change the price.
A recorded 6 s clip at 720p billed 86.4 credits ($0.432). See KIE's
[LTX 2.5 Pro Text-to-Video](https://docs.kie.ai/market/ltx/2-5-pro-text-to-video.md)
page.

## LTX 2.5 Pro image-to-video

`ltx/2-5-pro-image-to-video` animates `image_url` (a public JPG, PNG or
WEBP URL up to 10 MB) as the first frame at the Pro tier. The image sets
the aspect ratio, so there is no `aspect_ratio` field. `resolution` is
`720p` or `1080p` (default), `duration` is 6, 8 or 10 seconds (default 10)
at any frame rate, and `prompt`, `fps` and `seed` work as on the other LTX
2.5 models.

```typescript
const proAnimated = await kie.post.api.v1.jobs.createTask({
  model: "ltx/2-5-pro-image-to-video",
  input: {
    image_url: "https://example.com/cat.jpg",
    prompt: "The cat slowly turns its head toward the camera",
    resolution: "720p",
    duration: 6,
  },
});

console.log(proAnimated.data?.taskId);
```

It bills the Pro rates per second of video: 14.4 credits ($0.072) at 720p
and 20.4 ($0.102) at 1080p; the image adds nothing. A recorded 6 s clip at
720p from a 768x1024 photo came back 720x960 and billed 86.4 credits
($0.432). See KIE's
[LTX 2.5 Pro Image-to-Video](https://docs.kie.ai/market/ltx/2-5-pro-image-to-video.md)
page.

## HappyWan video

`happywan/video` and `happywan/video-prime` share the base inputs and
modes. One request does text-to-video (`prompt`), first and last frames
(`first_frame_url`, `last_frame_url`), multi-reference video
(`reference_image_urls`, `reference_video_urls`, `reference_audio_urls`,
called Image1, Video1, Audio1 in the prompt), and editing or extending a
video (`reference_task_type` `edit` or `extend` with `reference_video_urls`
and `aspect_ratio` `adaptive`; `edit` keeps `duration` at -1). The frame
inputs cannot be combined with the reference lists. `duration` is 2-45
seconds or -1 (default), which lets the model pick the length. Both accept
`resolution` `480P`, `720P` or `1080P` (default); `happywan/video-prime`
also adds `4K` (10-bit H.265/HEVC, `output_format: "mp4"` only),
`dynamic_range` (`sdr` default, or `hdr` at `4K` only), and `aspect_ratio`
`UHD` (16:9, 3840x2160) and `DCI` (17:9, 4096x2160) at `4K` only and not
with `first_frame_url` or `last_frame_url`.

```typescript
const happyWan = await kie.post.api.v1.jobs.createTask({
  model: "happywan/video",
  input: {
    prompt: "A red paper kite rises over a green hill on a windy morning",
    resolution: "480P",
    aspect_ratio: "16:9",
    duration: 2,
  },
});

const happyWanPrime4k = await kie.post.api.v1.jobs.createTask({
  model: "happywan/video-prime",
  input: {
    prompt: "A small sailboat glides across a calm bay at sunrise",
    resolution: "4K",
    dynamic_range: "hdr",
    aspect_ratio: "UHD",
    duration: 2,
    output_format: "mp4",
  },
});

const happyWanExtend = await kie.post.api.v1.jobs.createTask({
  model: "happywan/video-prime",
  input: {
    prompt: "Continue Video1: the kite climbs into the clouds",
    reference_video_urls: ["https://example.com/kite.mp4"],
    reference_task_type: "extend",
    resolution: "720P",
    duration: 5,
  },
});

console.log(
  happyWan.data?.taskId,
  happyWanPrime4k.data?.taskId,
  happyWanExtend.data?.taskId
);
```

Both bill per second of video by resolution, including the seconds of the
`reference_video_urls` clips. HappyWan Video bills 10 / 20 / 40 credits
($0.05 / $0.10 / $0.20) per second at 480P / 720P / 1080P, input seconds at
the same rate. Prime bills output video at 13.6 / 28 / 56 / 102 / 118
credits ($0.068 / $0.14 / $0.28 / $0.51 / $0.59) per second at 480P / 720P
/ 1080P / 4K / 4K HDR, and input video at 8.16 / 16.8 / 33.6 / 62 / 62
credits ($0.0408 / $0.084 / $0.168 / $0.31 / $0.31) per second. With
`duration: -1` the length the model picks is billed, so `@apicity/cost`
needs `costHints.durationSeconds` for it, and
`costHints.inputDurationSeconds` for reference clips. Recorded 2 s clips
billed 20 credits ($0.10) on HappyWan Video at 480P, 27.2 credits ($0.136)
on Prime at 480P, and 204 credits ($1.02) on Prime at 4K SDR. See KIE's
[HappyWan Video](https://docs.kie.ai/market/happywan/video.md) and
[HappyWan Video Prime](https://docs.kie.ai/market/happywan/video-prime.md)
pages.

## Muse Image 2.0

Use `muse/image-2-0` to generate one image from a `prompt` of 1–32,000
characters. To edit an image, pass its public HTTP(S) URL in `images`.
To combine images, pass up to ten JPEG, PNG or WebP URLs and refer to
them as `@Image1` through `@Image10` in array order. Tags are case-sensitive.

```typescript
const imageTask = await kie.post.api.v1.jobs.createTask({
  model: "muse/image-2-0",
  input: {
    prompt: "Draw a cutaway of a mint-green modular building at dusk.",
    aspect_ratio: "9:16",
  },
});

console.log(imageTask.data?.taskId);
```

With a fixed `aspect_ratio`, `resolution` selects `1K` (default) or `2K`.
With `auto` (default), the model picks the shape and ignores `resolution`.
An exact `image_size` such as `"1280x720"` overrides both. The ratio must
be between 1:4 and 4:1. KIE rounds each side up to a multiple of 16 for
the pixel limit of 262,144–4,608,000. Choose `webp` (default), `png` or
`jpeg` with `output_format`.

Poll `get.api.v1.jobs.recordInfo` with the task ID. On success, parse
`resultJson` and read `resultUrls[0]`. KIE charges one credit ($0.005)
per image at either resolution. See the [Muse Image 2.0 API
reference](https://docs.kie.ai/market/muse/image-2-0).

## Muse Video 2.0

`muse/video-2-0` (Meta's Muse Video 2) is one model id for four usages,
chosen by the inputs you send: text to video (`prompt` only), image to
video (`reference_images` plus a prompt that names `@Image1`, for example
"use @Image1 as the first frame"), multimodal reference (up to 20
`reference_images`, 5 `reference_videos` totalling 30 s or less and 5
`reference_audios`, named `@ImageN`, `@VideoN` and `@AudioN` from 1, in
array order and case-sensitive) and continuing a shot (`previous_video`
plus a prompt about what happens next, which calls it "the previous
video", never `@Video`). Each media item is a public http(s) URL or
`{ image_url }`, `{ video_url }` or `{ audio_url }`. `ratio` is `"16:9"`
(default), `"9:16"`, `"1:1"`, `"4:3"`, `"3:4"`, `"21:9"` or `"auto"`;
`resolution` is only `"720p"`; `duration` is 4-30 seconds or -1 to let the
model decide (omitted, about 10 s). `images`, `aspect_ratio` and
`watermark` do not exist for this model, and a prompt tag past the end of
its list is refused before the request is sent.

```typescript
const museTask = await kie.post.api.v1.jobs.createTask({
  model: "muse/video-2-0",
  input: {
    prompt: "Use @Image1 as the first frame. The cat slowly blinks.",
    reference_images: ["https://example.com/cat.jpg"],
    duration: 4,
  },
});

console.log(museTask.data?.taskId);
```

It bills each second of the generated clip, an MP4 at 720p with sound, at
6 credits ($0.03); sound and reference images are included. The task
result reports the actual length, which can differ from `duration`, and
with `duration: -1` `@apicity/cost` needs `costHints.durationSeconds`.
`resultJson.resultUrls` holds the clip. The recorded call above (one
768x1024 image, `ratio` omitted) rendered in 61 s and billed 24 credits
($0.12) for a 4.00 s clip at 720x960, the image's 3:4 rather than the
documented 16:9 default, with AAC stereo sound: send `ratio` when the shape
matters. See KIE's
[Muse Video 2.0](https://docs.kie.ai/market/muse/video-2-0.md) page.

## MAGI-2 image-to-video

`magi-2/image-to-video` (Sand.ai's MAGI-2) animates `first_frame_url` as
`prompt` describes, in 1080p with sound. Both fields are required.
`last_frame_url` sets the frame the video ends on, `duration` is 4-30
whole seconds (default 5), `generate_audio: false` makes a silent video at
the same price, and `seed` is 0-2147483647. Frames are public JPG, PNG or
WEBP URLs up to 30 MB.

```typescript
const magiTask = await kie.post.api.v1.jobs.createTask({
  model: "magi-2/image-to-video",
  input: {
    first_frame_url: "https://example.com/first-frame.jpg",
    prompt: "He turns and holds up one palm. Sound: light rain.",
    duration: 4,
  },
});

console.log(magiTask.data?.taskId);
```

Each second of output costs 17.6 credits ($0.088). The recorded 4 s clip
cost 70.4 credits ($0.352) and took 146 s to render; KIE advises polling
for at least 660 s. There is no `aspect_ratio` field: the video follows the
first frame, but not to the pixel. An 895x1120 (4:5) frame gave a
1248x1664 (3:4) video. See KIE's
[MAGI-2 Image-to-Video](https://docs.kie.ai/market/magi-2/image-to-video.md)
page.

## MAGI-2 reference-to-video

`magi-2/reference-to-video` makes a new 1080p video with sound from a
`prompt` and at least one reference file. `reference_image_urls` takes up to
10 images (JPG, PNG or WEBP), `reference_video_urls` up to 5 clips (MP4 or
MOV) and `reference_audio_urls` up to 5 clips (MP3 or WAV). Each clip runs
2-30 s, with at most 30 s of video and 30 s of audio in all; the schema
cannot see clip lengths, so check them yourself. A request with no reference
is refused before it is sent.

```typescript
const magiReferenceTask = await kie.post.api.v1.jobs.createTask({
  model: "magi-2/reference-to-video",
  input: {
    prompt: "The man in the first reference image wades down the street.",
    reference_image_urls: [
      "https://example.com/scene.jpg",
      "https://example.com/face.jpg",
    ],
    duration: 4,
    aspect_ratio: "9:16",
  },
});

console.log(magiReferenceTask.data?.taskId);
```

KIE documents no reference token, so name a file by its position, as above.
`aspect_ratio` defaults to 16:9 whatever shape the references have: send it
for a vertical video. `duration`, `generate_audio` and `seed` work as they do
for image-to-video, at the same 17.6 credits ($0.088) per second; reference
files add nothing. The recorded 4 s clip from two images cost 70.4 credits
($0.352) and came back as 1080x1920 after 148 s. See KIE's
[MAGI-2 Reference-to-Video](https://docs.kie.ai/market/magi-2/reference-to-video.md)
page.

## Real-world example: Kling 3.0 Turbo createTask payloads

KIE's Kling 3.0 Turbo Quick Start exposes two createTask slugs:
`kling/v3-turbo-text-to-video` and
`kling/v3-turbo-image-to-video`. Both use the same
`kie.post.api.v1.jobs.createTask` endpoint as the rest of the KIE
media models; only the `model` and `input` block change.

```typescript
import { createKie } from "@apicity/kie";

const kie = createKie({ apiKey: process.env.KIE_API_KEY! });

const textTask = await kie.post.api.v1.jobs.createTask({
  model: "kling/v3-turbo-text-to-video",
  input: {
    prompt: "A cinematic drone shot over glass towers at sunrise.",
    duration: "5",
    aspect_ratio: "16:9",
    resolution: "720p",
  },
});

const imageTask = await kie.post.api.v1.jobs.createTask({
  model: "kling/v3-turbo-image-to-video",
  input: {
    prompt: "Animate the product photo with a slow studio turntable move.",
    image_urls: ["https://example.com/product.png"],
    duration: "5",
    resolution: "1080p",
  },
});

console.log(textTask.data?.taskId, imageTask.data?.taskId);
```

The image-to-video shape accepts exactly one `image_urls` entry. Both
Turbo shapes require `prompt`, numeric `duration`, and `resolution`
(`720p` or `1080p`); text-to-video additionally requires
`aspect_ratio` (`1:1`, `9:16`, or `16:9`).

## Real-world example: Kling 3.0 video with named element references

Kling 3.0/video has a feature most upstream video models lack — **named
element references**. You upload reference images for each subject, give
the subject a `name` and `description`, and refer back to it from the
prompt with `[name]` placeholders. The result preserves identity across
frames without prompt-engineering gymnastics.

The flow below is taken verbatim from
[`tests/integration/kie-kling-30-reference-bakeoff.test.ts`](../../../tests/integration/kie-kling-30-reference-bakeoff.test.ts)
and replays against
[`tests/recordings/kie_2079838932/kling-30-reference-bakeoff_875607413/recording.har`](../../../tests/recordings/kie_2079838932/kling-30-reference-bakeoff_875607413/recording.har),
so the response shapes match what Kie actually returns.

```typescript
import { readFileSync } from "node:fs";
import { createKie } from "@apicity/kie";

const kie = createKie({ apiKey: process.env.KIE_API_KEY! });

// 1. Upload each reference image. Kie returns a CDN-hosted
//    `downloadUrl` you'll thread through the job request — the bytes
//    themselves never live in the createTask payload.
async function upload(filename: string, mimeType: string): Promise<string> {
  const blob = new Blob([readFileSync(filename)], { type: mimeType });
  const res = await kie.post.api.fileStreamUpload({
    file: blob,
    filename,
    uploadPath: "images/test-uploads",
  });
  if (!res.data?.downloadUrl) throw new Error("upload failed");
  return res.data.downloadUrl;
}

// Two angles of the cat satisfy Kling's "2-4 images per element"
// minimum. The man only has one fixture, so we pass it twice.
const cat1  = await upload("cat1.jpg",  "image/jpeg");
const cat2  = await upload("cat2.jpg",  "image/jpeg");
const man   = await upload("man.jpg",   "image/jpeg");
const beach = await upload("beach.png", "image/png");

// 2. Submit the job. Each `kling_elements` entry binds a `name` to a
//    set of reference images; the prompt then refers to that subject
//    via `[name]`. `image_urls` carries general/setting references —
//    the beach plate here — that aren't tied to a named subject.
const task = await kie.post.api.v1.jobs.createTask({
  model: "kling-3.0/video",
  input: {
    prompt:
      "On a sandy beach with the ocean behind, [blue_suit_man] sits " +
      "cross-legged on the sand. [white_cat] climbs onto his lap, " +
      "purrs, and lifts a paw to bat playfully at his blue tie. " +
      "[blue_suit_man] smiles and waves at the camera with his free hand.",
    image_urls: [beach],
    kling_elements: [
      {
        name: "white_cat",
        description: "A white cat with mismatched yellow and blue eyes",
        element_input_urls: [cat1, cat2],
      },
      {
        name: "blue_suit_man",
        description: "A man wearing a blue suit and a blue tie",
        element_input_urls: [man, man],
      },
    ],
    sound: false,
    duration: "5",
    aspect_ratio: "16:9",
    mode: "std",
    multi_shots: false,
  },
});

if (!task.data?.taskId) throw new Error("createTask returned no taskId");
const taskId = task.data.taskId;
// → "56074f12319c68b246e5a03e05608f31"

// 3. Poll recordInfo until the job leaves the `generating` state.
//    Kie's terminal states are `success` and `fail` — anything else
//    (`waiting`, `queuing`, `generating`) means keep waiting.
let state: string = "waiting";
let resultJson: string | undefined;
for (let i = 0; i < 200; i++) {
  const info = await kie.get.api.v1.jobs.recordInfo(taskId);
  state = info.data?.state ?? "waiting";
  if (state === "success" || state === "fail") {
    resultJson = info.data?.resultJson;
    break;
  }
  await new Promise((r) => setTimeout(r, 10_000));
}
if (state !== "success" || !resultJson) throw new Error(`job ${state}`);

// 4. `resultJson` is a JSON-encoded string — parse it to get the
//    delivered media URLs. The shape is consistent across every kie
//    media model (single `resultUrls: string[]`).
const result = JSON.parse(resultJson) as { resultUrls: string[] };
console.log(result.resultUrls[0]);
// → "https://tempfile.aiquickdraw.com/k/56074f12319c68b246e5a03e05608f31_1_1777540551_7969.mp4"
```

**Notes**

- `kling_elements` accepts at most 3 named subjects, and each
  `element_input_urls` array must hold **2–4 images**. If you only have
  one reference per subject, repeat it (as the example does for `man`)
  to satisfy the minimum.
- The poll loop watches for the terminal states `success` and `fail` —
  anything else (`waiting`, `queuing`, `generating`) means keep going.
  There's no `check_after_secs` hint as on some other providers, so a
  10s cadence is conservative; in the recorded fixture the job
  completed after ~127s of generating (14 polls).
- `kie.post.api.v1.jobs.createTask` is the unified entry point for every
  media model in this provider — Kling, Wan, Seedance, Grok Imagine,
  GPT-Image-2, Qwen2, and others. Swap the `model` and `input` block;
  the rest of the flow (upload → createTask → poll → parse `resultJson`)
  is identical.
- For convenience, `submitMediaJob(provider, request)` and
  `uploadFile(provider, blob, filename, uploadPath)` re-export the same
  calls but throw `KieError` directly when the upstream envelope is
  missing the expected fields.
- Errors surface as `KieError` with `status`, `body`, and an upstream
  `code` attached, so
  `try { ... } catch (e) { if (e instanceof KieError) ... }` gives you
  the upstream error directly.

## Qwen2 image edit createTask flow

Qwen2 image edit uses the shared KIE jobs endpoint. Submit
`model: "qwen2/image-edit"` to `kie.post.api.v1.jobs.createTask`, then
poll `kie.get.api.v1.jobs.recordInfo(taskId)` or pass `callBackUrl`.

```typescript
const task = await kie.post.api.v1.jobs.createTask({
  model: "qwen2/image-edit",
  callBackUrl: "https://your-domain.com/api/callback",
  input: {
    prompt: "Add sunglasses to the subject",
    image_url: "https://example.com/source.png",
    image_size: "16:9",
    seed: 0,
    output_format: "png",
    nsfw_checker: false,
  },
});
```

`prompt` is required and capped at 800 characters. `image_url` is a
single source image URL, not file content; upload local images first and
pass the returned URL. KIE accepts JPEG, PNG, and WEBP images up to
10 MB. `image_size` defaults to `16:9` and accepts `1:1`, `2:3`, `3:2`,
`3:4`, `4:3`, `9:16`, `16:9`, and `21:9`. `output_format` defaults to
`png` and accepts `jpeg` or `png`. When supplied, `seed` must be an
integer; an omitted seed remains absent, and KIE publishes no bounds or
default. `nsfw_checker` defaults to `false`.

## Qwen2 text-to-image createTask flow

Qwen2 text-to-image uses the same shared KIE jobs endpoint. Submit
`model: "qwen2/text-to-image"` to `kie.post.api.v1.jobs.createTask`,
then poll `kie.get.api.v1.jobs.recordInfo(taskId)` or pass
`callBackUrl`.

```typescript
const task = await kie.post.api.v1.jobs.createTask({
  model: "qwen2/text-to-image",
  callBackUrl: "https://your-domain.com/api/callback",
  input: {
    prompt: "A serene mountain landscape at sunrise",
    image_size: "16:9",
    seed: 0,
    output_format: "png",
    nsfw_checker: false,
  },
});
```

`prompt` is required and capped at 800 characters. `image_size`
defaults to `16:9` and accepts `1:1`, `3:4`, `4:3`, `9:16`, and
`16:9`. `output_format` defaults to `png` and accepts `jpeg` or
`png`; `seed` must be an integer when provided; `nsfw_checker`
defaults to `false`.

## Wan 2.2 auxiliary model operations

Wan 2.2 speech-to-video, image-to-video, animate move, and animate replace
are four model operations on the same
`kie.post.api.v1.jobs.createTask` endpoint, not four endpoint methods. Type
the request at the package boundary, submit it, then read `data.taskId` and
poll the shared `kie.get.api.v1.jobs.recordInfo(taskId)` endpoint.

```typescript
import {
  createKie,
  type TaskResponse,
  type Wan22A14bImageToVideoTurboRequest,
  type Wan22A14bSpeechToVideoTurboRequest,
  type Wan22AnimateMoveRequest,
  type Wan22AnimateReplaceRequest,
} from "@apicity/kie";

const kie = createKie({ apiKey: process.env.KIE_API_KEY! });

const imageToVideo = {
  model: "wan/2-2-a14b-image-to-video-turbo",
  input: {
    image_url: "https://example.com/first-frame.png",
    prompt: "A slow camera push toward the subject",
  },
} satisfies Wan22A14bImageToVideoTurboRequest;

const speechToVideo = {
  model: "wan/2-2-a14b-speech-to-video-turbo",
  input: {
    prompt: "The presenter explains the product",
    image_url: "https://example.com/presenter.png",
    audio_url: "https://example.com/presenter.mp3",
  },
} satisfies Wan22A14bSpeechToVideoTurboRequest;

const animateMove = {
  model: "wan/2-2-animate-move",
  input: {
    video_url: "https://example.com/source.mp4",
    image_url: "https://example.com/subject.png",
  },
} satisfies Wan22AnimateMoveRequest;

const animateReplace = {
  model: "wan/2-2-animate-replace",
  input: {
    video_url: "https://example.com/source.mp4",
    image_url: "https://example.com/replacement.png",
  },
} satisfies Wan22AnimateReplaceRequest;

const task: TaskResponse = await kie.post.api.v1.jobs.createTask(imageToVideo);
const taskId = task.data?.taskId;
if (!taskId) throw new Error("KIE did not return a taskId");

const details = await kie.get.api.v1.jobs.recordInfo(taskId);
console.log(details.data?.state, details.data?.resultJson);
```

Use the same `createTask` call with `speechToVideo`, `animateMove`, or
`animateReplace` for the other operations. The required media fields are
public URLs; upload local assets before submission. A `callBackUrl` can be
provided instead of polling. See the
[Wan 2.2 auxiliary-media evidence matrix](../../../docs/kie-wan-22-auxiliary-media.md)
for the exact documented fields, defaults, response envelope, and evidence
boundary.
## Qwen Image 3 createTask flow

Qwen Image 3 has four exact Kie model ids: `qwen3/text-to-image`,
`qwen3/image-to-image`, `qwen3/pro-text-to-image`, and
`qwen3/pro-image-to-image`. See the official model pages for
[`qwen3/text-to-image`](https://docs.kie.ai/market/qwen3/text-to-image),
[`qwen3/image-to-image`](https://docs.kie.ai/market/qwen3/image-to-image),
[`qwen3/pro-text-to-image`](https://docs.kie.ai/market/qwen3-pro/text-to-image),
and
[`qwen3/pro-image-to-image`](https://docs.kie.ai/market/qwen3-pro/image-to-image).

Text-to-image accepts an optional `resolution`; there is no documented
default, so set it explicitly when constructing a request:

```typescript
const textTask = await kie.post.api.v1.jobs.createTask({
  model: "qwen3/text-to-image",
  input: {
    prompt: "A quiet alpine lake beneath the Milky Way",
    resolution: "2K",
    image_size: "16:9",
    output_format: "png",
    prompt_extend: true,
    nsfw_checker: false,
    seed: 1,
  },
});
```

Image-to-image uses the same shared fields plus `image_urls`, an array
of one to three public source-image URLs. Its `resolution` defaults to
`1K` when omitted:

```typescript
const imageTask = await kie.post.api.v1.jobs.createTask({
  model: "qwen3/pro-image-to-image",
  input: {
    prompt: "Turn this product photo into a watercolor illustration",
    image_urls: ["https://example.com/product.png"],
    image_size: "4:3",
    output_format: "jpeg",
    prompt_extend: true,
    nsfw_checker: false,
    seed: 1,
  },
});
```

## Grok Imagine Image 2.0 createTask flow

Grok Imagine Image 2.0 has four exact Kie model ids:
`grok-imagine-image-2-0/text-to-image`,
`grok-imagine-image-2-0/segment-map`,
`grok-imagine-image-2-0/image-edit`, and
`grok-imagine-image-2-0/segment-edit`. See the official model pages for
[`grok-imagine-image-2-0/text-to-image`](https://docs.kie.ai/market/grok-imagine-image-2-0/text-to-image),
[`grok-imagine-image-2-0/segment-map`](https://docs.kie.ai/market/grok-imagine-image-2-0/segment-map),
[`grok-imagine-image-2-0/image-edit`](https://docs.kie.ai/market/grok-imagine-image-2-0/image-to-image)
and
[`grok-imagine-image-2-0/segment-edit`](https://docs.kie.ai/market/grok-imagine-image-2-0/image-edit).
The slugs and ids cross over: the `.../image-to-image` page documents
`image-edit`, and the `.../image-edit` page, titled "Grok Imagine Image 2.0
Segment Edit", documents `segment-edit`; Kie serves no `.../segment-edit`
page. The ids were confirmed by live `createTask` rather than by their doc
slugs.

Text-to-image requires both a prompt and an `aspect_ratio`:

```typescript
async function waitForSuccess(taskId: string): Promise<string> {
  for (let attempt = 0; attempt < 180; attempt++) {
    const details = await kie.get.api.v1.jobs.recordInfo(taskId);
    const state = details.data?.state ?? "waiting";
    if (state === "success") return details.data?.resultJson ?? "{}";
    if (state === "fail") throw new Error(`KIE task ${taskId} failed`);
    await new Promise((resolve) => setTimeout(resolve, 5_000));
  }
  throw new Error(`KIE task ${taskId} timed out`);
}

const textTask = await kie.post.api.v1.jobs.createTask({
  model: "grok-imagine-image-2-0/text-to-image",
  input: {
    prompt: "A white cat with mismatched yellow and blue eyes",
    aspect_ratio: "1:1",
  },
});
const sourceTaskId = textTask.data?.taskId;
if (!sourceTaskId) throw new Error("KIE did not return a taskId");
await waitForSuccess(sourceTaskId);
```

Segment-map consumes that source task. After polling the segment task to
`success`, pick a segment from its `segments` output and pass its `index`
to segment-edit, with Kie's upstream `mask_indexs` spelling. Pass the
index values unchanged: segment-map counts from 0, and index 0 is usually
the main subject (here the cat):

```typescript
const segmentTask = await kie.post.api.v1.jobs.createTask({
  model: "grok-imagine-image-2-0/segment-map",
  input: { task_id: sourceTaskId },
});
const segmentTaskId = segmentTask.data?.taskId;
if (!segmentTaskId) throw new Error("KIE did not return a taskId");

const segmentResultJson = await waitForSuccess(segmentTaskId);
const segmentResult = JSON.parse(segmentResultJson) as {
  resultObject?: { segments?: Array<{ index: number }> };
};
const maskIndex = segmentResult.resultObject?.segments?.find(
  ({ index }) => index === 0,
)?.index;
if (maskIndex === undefined) throw new Error("No editable segment");

const segmentEditTask = await kie.post.api.v1.jobs.createTask({
  model: "grok-imagine-image-2-0/segment-edit",
  input: {
    prompt: "Give the cat a red bow tie",
    task_id: sourceTaskId,
    mask_indexs: [maskIndex],
  },
});
console.log(segmentEditTask.data?.taskId);
```

`grok-imagine-image-2-0/image-edit` edits 1-5 images by URL. It needs a
prompt of up to 8,000 characters and an `aspect_ratio` (`1:1`, `2:3`, `3:2`,
`16:9`, `9:16` or `auto`). KIE moved its old `task_id` + `mask_indexs` form
to segment-edit, so use segment-edit for that form. A recorded 1:1 edit of
an uploaded photo billed 4 credits ($0.02):

```typescript
const imageEditTask = await kie.post.api.v1.jobs.createTask({
  model: "grok-imagine-image-2-0/image-edit",
  input: {
    prompt: "Give the cat a red bow tie",
    aspect_ratio: "1:1",
    image_urls: ["https://example.com/cat.jpg"],
  },
});
console.log(imageEditTask.data?.taskId);
```

Segment-map also takes a direct http(s) `image_url` in place of a source
task, exactly one of the two. It is free either way: a recorded run on an
uploaded photo billed 0 credits and returned 36 named segments.

```typescript
const imageSegmentTask = await kie.post.api.v1.jobs.createTask({
  model: "grok-imagine-image-2-0/segment-map",
  input: { image_url: "https://example.com/cat.jpg" },
});
console.log(imageSegmentTask.data?.taskId);
```

## API Reference

69 endpoints across 32 groups. Each method mirrors an upstream URL path.

### anthropic

<details>
<summary><code>GET</code> <b><code>kie.get.anthropic.v1.models</code></b></summary>

<code>GET https://api.kie.ai/anthropic/v1/models</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/ai-agent/claude-code)

```typescript
const res = await kie.get.anthropic.v1.models({ /* ... */ });
```

Source: [`packages/provider/kie/src/kie.ts`](src/kie.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.post.anthropic.v1.messages</code></b></summary>

<code>POST https://api.kie.ai/anthropic/v1/messages</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/ai-agent/claude-code)

> **Latency:** this method uses the `createKie` `timeout`, which defaults to 30 s (30000 ms). KIE's agent proxy has answered it more slowly than that: the slowest successful call observed took 108 s (2026-09-30). Pass a larger `timeout` in milliseconds to `createKie`, for example `createKie({ apiKey, timeout: 300_000 })`. The option applies to every method of that client.

```typescript
const res = await kie.post.anthropic.v1.messages({ /* ... */ });
```

Source: [`packages/provider/kie/src/anthropic.ts`](src/anthropic.ts)

</details>

### chat

<details>
<summary><code>GET</code> <b><code>kie.get.api.v1.chat.credit</code></b></summary>

<code>GET https://api.kie.ai/api/v1/chat/credit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/common-api/get-account-credits)

```typescript
const res = await kie.get.api.v1.chat.credit();
```

Source: [`packages/provider/kie/src/kie.ts`](src/kie.ts)

</details>

### claude

<details>
<summary><code>POST</code> <b><code>kie.claude.post.v1.messages</code></b></summary>

<code>POST https://api.kie.ai/claude/v1/messages</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/market/claude/claude-sonnet-4-6)

```typescript
const res = await kie.claude.post.v1.messages({ /* ... */ });
```

Source: [`packages/provider/kie/src/claude.ts`](src/claude.ts)

</details>

### codex

<details>
<summary><code>POST</code> <b><code>kie.post.codex.v1.responses</code></b></summary>

<code>POST https://api.kie.ai/codex/v1/responses</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/market/chat/gpt-5-5)

```typescript
const res = await kie.post.codex.v1.responses({ /* ... */ });
```

Source: [`packages/provider/kie/src/responses.ts`](src/responses.ts)

</details>

### flux

<details>
<summary><code>GET</code> <b><code>kie.get.api.v1.flux.kontext.recordInfo</code></b></summary>

<code>GET https://api.kie.ai/api/v1/flux/kontext/record-info?taskId={taskId}</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/flux-kontext-api/get-image-details)

```typescript
const res = await kie.get.api.v1.flux.kontext.recordInfo("task_id");
```

Source: [`packages/provider/kie/src/kie.ts`](src/kie.ts)

</details>

### gemini

<details>
<summary><code>POST</code> <b><code>kie.gemini.post.v1.models.gemini36Flash.streamGenerateContent</code></b></summary>

<code>POST https://api.kie.ai/gemini/v1/models/gemini-3-6-flash:streamGenerateContent</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/market/gemini/gemini-3-6-flash)

> **HTTP 200 error bodies:** this method rejects with `KieError` when an HTTP 200 JSON body has no `candidates` array and carries either KIE's numeric `code` envelope (`{ code, msg }`, any `code` other than 200) or a top-level `error` object (such as KIE docs' `{ error: { message, type } }` or Google's `{ error: { code, message, status } }`).

```typescript
const res = await kie.gemini.post.v1.models.gemini36Flash.streamGenerateContent({ /* ... */ });
```

Source: [`packages/provider/kie/src/gemini.ts`](src/gemini.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.gemini.post.v1.models.gemini37Flash.streamGenerateContent</code></b></summary>

<code>POST https://api.kie.ai/gemini/v1/models/gemini-3-7-flash:streamGenerateContent</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/market/gemini/gemini-3-7-flash)

> **HTTP 200 error bodies:** this method rejects with `KieError` when an HTTP 200 JSON body has no `candidates` array and carries either KIE's numeric `code` envelope (`{ code, msg }`, any `code` other than 200) or a top-level `error` object (such as KIE docs' `{ error: { message, type } }` or Google's `{ error: { code, message, status } }`).

```typescript
const res = await kie.gemini.post.v1.models.gemini37Flash.streamGenerateContent({ /* ... */ });
```

Source: [`packages/provider/kie/src/gemini.ts`](src/gemini.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.gemini.post.v1.models.gemini38Flash.streamGenerateContent</code></b></summary>

<code>POST https://api.kie.ai/gemini/v1/models/gemini-3-8-flash:streamGenerateContent</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/market/gemini/gemini-3-8-flash)

> **HTTP 200 error bodies:** this method rejects with `KieError` when an HTTP 200 JSON body has no `candidates` array and carries either KIE's numeric `code` envelope (`{ code, msg }`, any `code` other than 200) or a top-level `error` object (such as KIE docs' `{ error: { message, type } }` or Google's `{ error: { code, message, status } }`).

```typescript
const res = await kie.gemini.post.v1.models.gemini38Flash.streamGenerateContent({ /* ... */ });
```

Source: [`packages/provider/kie/src/gemini.ts`](src/gemini.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.gemini.post.v1.models.gemini4Neon.streamGenerateContent</code></b></summary>

<code>POST https://api.kie.ai/gemini/v1/models/gemini-4-neon:streamGenerateContent</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/market/gemini/gemini-4-neon)

> **HTTP 200 error bodies:** this method rejects with `KieError` when an HTTP 200 JSON body has no `candidates` array and carries either KIE's numeric `code` envelope (`{ code, msg }`, any `code` other than 200) or a top-level `error` object (such as KIE docs' `{ error: { message, type } }` or Google's `{ error: { code, message, status } }`).

```typescript
const res = await kie.gemini.post.v1.models.gemini4Neon.streamGenerateContent({ /* ... */ });
```

Source: [`packages/provider/kie/src/gemini.ts`](src/gemini.ts)

</details>

### gemini31Pro

<details>
<summary><code>POST</code> <b><code>kie.gemini31Pro.post.v1.chat.completions</code></b></summary>

<code>POST https://api.kie.ai/gemini-3.1-pro/v1/chat/completions</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/market/gemini/gemini-3-1-pro)

```typescript
const res = await kie.gemini31Pro.post.v1.chat.completions({ /* ... */ });
```

Source: [`packages/provider/kie/src/gemini-31-pro.ts`](src/gemini-31-pro.ts)

</details>

### gemini36FlashOpenai

<details>
<summary><code>POST</code> <b><code>kie.gemini36FlashOpenai.post.v1.chat.completions</code></b></summary>

<code>POST https://api.kie.ai/gemini-3-6-flash-openai/v1/chat/completions</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/market/gemini/gemini-3-6-flash-openai)

```typescript
const res = await kie.gemini36FlashOpenai.post.v1.chat.completions({ /* ... */ });
```

Source: [`packages/provider/kie/src/gemini-36-flash-openai.ts`](src/gemini-36-flash-openai.ts)

</details>

### gemini37FlashOpenai

<details>
<summary><code>POST</code> <b><code>kie.gemini37FlashOpenai.post.v1.chat.completions</code></b></summary>

<code>POST https://api.kie.ai/gemini-3-7-flash-openai/v1/chat/completions</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/market/gemini/gemini-3-7-flash-openai)

```typescript
const res = await kie.gemini37FlashOpenai.post.v1.chat.completions({ /* ... */ });
```

Source: [`packages/provider/kie/src/gemini-37-flash-openai.ts`](src/gemini-37-flash-openai.ts)

</details>

### gemini38FlashOpenai

<details>
<summary><code>POST</code> <b><code>kie.gemini38FlashOpenai.post.v1.chat.completions</code></b></summary>

<code>POST https://api.kie.ai/gemini-3-8-flash-openai/v1/chat/completions</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/market/gemini/gemini-3-8-flash-openai)

```typescript
const res = await kie.gemini38FlashOpenai.post.v1.chat.completions({ /* ... */ });
```

Source: [`packages/provider/kie/src/gemini-38-flash-openai.ts`](src/gemini-38-flash-openai.ts)

</details>

### gemini3Pro

<details>
<summary><code>POST</code> <b><code>kie.gemini3Pro.post.v1.chat.completions</code></b></summary>

<code>POST https://api.kie.ai/gemini-3-pro/v1/chat/completions</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/market/gemini/gemini-3-pro)

```typescript
const res = await kie.gemini3Pro.post.v1.chat.completions({ /* ... */ });
```

Source: [`packages/provider/kie/src/gemini-3-pro.ts`](src/gemini-3-pro.ts)

</details>

### gemini4ArgonOpenai

<details>
<summary><code>POST</code> <b><code>kie.gemini4ArgonOpenai.post.v1.chat.completions</code></b></summary>

<code>POST https://api.kie.ai/gemini-4-argon-openai/v1/chat/completions</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/market/gemini/gemini-4-argon-openai)

```typescript
const res = await kie.gemini4ArgonOpenai.post.v1.chat.completions({ /* ... */ });
```

Source: [`packages/provider/kie/src/gemini-4-argon-openai.ts`](src/gemini-4-argon-openai.ts)

</details>

### gemini4NeonOpenai

<details>
<summary><code>POST</code> <b><code>kie.gemini4NeonOpenai.post.v1.chat.completions</code></b></summary>

<code>POST https://api.kie.ai/gemini-4-neon-openai/v1/chat/completions</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/market/gemini/gemini-4-neon-openai)

```typescript
const res = await kie.gemini4NeonOpenai.post.v1.chat.completions({ /* ... */ });
```

Source: [`packages/provider/kie/src/gemini-4-neon-openai.ts`](src/gemini-4-neon-openai.ts)

</details>

### generate

<details>
<summary><code>GET</code> <b><code>kie.suno.get.api.v1.generate.recordInfo</code></b></summary>

<code>GET https://api.kie.ai/api/v1/generate/record-info?taskId={taskId}</code>

Cost tier: <code>prohibitive</code>

```typescript
const res = await kie.suno.get.api.v1.generate.recordInfo("task_id");
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.suno.post.api.v1.generate</code></b></summary>

<code>POST https://api.kie.ai/api/v1/generate</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/suno-api/generate-music)

```typescript
const res = await kie.suno.post.api.v1.generate({ /* ... */ });
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.suno.post.api.v1.generate.addInstrumental</code></b></summary>

<code>POST https://api.kie.ai/api/v1/generate/add-instrumental</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/suno-api/add-instrumental)

```typescript
const res = await kie.suno.post.api.v1.generate.addInstrumental({ /* ... */ });
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.suno.post.api.v1.generate.addVocals</code></b></summary>

<code>POST https://api.kie.ai/api/v1/generate/add-vocals</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/suno-api/add-vocals)

```typescript
const res = await kie.suno.post.api.v1.generate.addVocals({ /* ... */ });
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.suno.post.api.v1.generate.extend</code></b></summary>

<code>POST https://api.kie.ai/api/v1/generate/extend</code>

Cost tier: <code>prohibitive</code>

```typescript
const res = await kie.suno.post.api.v1.generate.extend({ /* ... */ });
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.suno.post.api.v1.generate.generatePersona</code></b></summary>

<code>POST https://api.kie.ai/api/v1/generate/generate-persona</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/suno-api/generate-persona)

```typescript
const res = await kie.suno.post.api.v1.generate.generatePersona({ /* ... */ });
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.suno.post.api.v1.generate.getTimestampedLyrics</code></b></summary>

<code>POST https://api.kie.ai/api/v1/generate/get-timestamped-lyrics</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/suno-api/get-timestamped-lyrics)

```typescript
const res = await kie.suno.post.api.v1.generate.getTimestampedLyrics({ /* ... */ });
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.suno.post.api.v1.generate.mashup</code></b></summary>

<code>POST https://api.kie.ai/api/v1/generate/mashup</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/suno-api/generate-mashup)

```typescript
const res = await kie.suno.post.api.v1.generate.mashup({ /* ... */ });
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.suno.post.api.v1.generate.replaceSection</code></b></summary>

<code>POST https://api.kie.ai/api/v1/generate/replace-section</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/suno-api/replace-section)

```typescript
const res = await kie.suno.post.api.v1.generate.replaceSection({ /* ... */ });
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.suno.post.api.v1.generate.sounds</code></b></summary>

<code>POST https://api.kie.ai/api/v1/generate/sounds</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/suno-api/generate-sounds)

```typescript
const res = await kie.suno.post.api.v1.generate.sounds({ /* ... */ });
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.suno.post.api.v1.generate.uploadCover</code></b></summary>

<code>POST https://api.kie.ai/api/v1/generate/upload-cover</code>

Cost tier: <code>prohibitive</code>

```typescript
const res = await kie.suno.post.api.v1.generate.uploadCover({ /* ... */ });
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.suno.post.api.v1.generate.uploadExtend</code></b></summary>

<code>POST https://api.kie.ai/api/v1/generate/upload-extend</code>

Cost tier: <code>prohibitive</code>

```typescript
const res = await kie.suno.post.api.v1.generate.uploadExtend({ /* ... */ });
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

### gpt4oImage

<details>
<summary><code>GET</code> <b><code>kie.get.api.v1.gpt4oImage.recordInfo</code></b></summary>

<code>GET https://api.kie.ai/api/v1/gpt4o-image/record-info?taskId={taskId}</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/4o-image-api/get-4-o-image-details)

```typescript
const res = await kie.get.api.v1.gpt4oImage.recordInfo("task_id");
```

Source: [`packages/provider/kie/src/kie.ts`](src/kie.ts)

</details>

### gpt52

<details>
<summary><code>POST</code> <b><code>kie.gpt52.post.v1.chat.completions</code></b></summary>

<code>POST https://api.kie.ai/gpt-5-2/v1/chat/completions</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/market/chat/gpt-5-2)

```typescript
const res = await kie.gpt52.post.v1.chat.completions({ /* ... */ });
```

Source: [`packages/provider/kie/src/gpt-52.ts`](src/gpt-52.ts)

</details>

### grok

<details>
<summary><code>POST</code> <b><code>kie.post.grok.v1.responses</code></b></summary>

<code>POST https://api.kie.ai/grok/v1/responses</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/market/grok/grok-4-7)

```typescript
const res = await kie.post.grok.v1.responses({ /* ... */ });
```

Source: [`packages/provider/kie/src/responses.ts`](src/responses.ts)

</details>

### jobs

<details>
<summary><code>GET</code> <b><code>kie.get.api.v1.jobs.recordInfo</code></b></summary>

<code>GET https://api.kie.ai/api/v1/jobs/recordInfo?taskId={taskId}</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/market/common/get-task-detail)

```typescript
const res = await kie.get.api.v1.jobs.recordInfo("task_id");
```

Source: [`packages/provider/kie/src/kie.ts`](src/kie.ts)

</details>

### lyrics

<details>
<summary><code>GET</code> <b><code>kie.suno.get.api.v1.lyrics.recordInfo</code></b></summary>

<code>GET https://api.kie.ai/api/v1/lyrics/record-info?taskId={taskId}</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/suno-api/get-lyrics-details)

```typescript
const res = await kie.suno.get.api.v1.lyrics.recordInfo("task_id");
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.suno.post.api.v1.lyrics</code></b></summary>

<code>POST https://api.kie.ai/api/v1/lyrics</code>

Cost tier: <code>prohibitive</code>

```typescript
const res = await kie.suno.post.api.v1.lyrics({ /* ... */ });
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

### midi

<details>
<summary><code>GET</code> <b><code>kie.suno.get.api.v1.midi.recordInfo</code></b></summary>

<code>GET https://api.kie.ai/api/v1/midi/record-info?taskId={taskId}</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/suno-api/get-midi-details)

```typescript
const res = await kie.suno.get.api.v1.midi.recordInfo("task_id");
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.suno.post.api.v1.midi.generate</code></b></summary>

<code>POST https://api.kie.ai/api/v1/midi/generate</code>

Cost tier: <code>prohibitive</code>

```typescript
const res = await kie.suno.post.api.v1.midi.generate({ /* ... */ });
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

### models

<details>
<summary><code>GET</code> <b><code>kie.get.api.v1.models</code></b></summary>

<code>GET https://api.kie.ai/api/v1/models</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/ai-agent/install-kie-models)

```typescript
const res = await kie.get.api.v1.models({ /* ... */ });
```

Source: [`packages/provider/kie/src/kie.ts`](src/kie.ts)

</details>

<details>
<summary><code>GET</code> <b><code>kie.get.api.v1.models.modelSchema</code></b></summary>

<code>GET https://api.kie.ai/api/v1/models/{model}/schema</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/ai-agent/install-kie-models)

```typescript
const res = await kie.get.api.v1.models.modelSchema("model");
```

Source: [`packages/provider/kie/src/kie.ts`](src/kie.ts)

</details>

<details>
<summary><code>GET</code> <b><code>kie.get.api.v1.models.price</code></b></summary>

<code>GET https://api.kie.ai/api/v1/models/{model}/price</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/ai-agent/install-kie-models)

```typescript
const res = await kie.get.api.v1.models.price("model");
```

Source: [`packages/provider/kie/src/kie.ts`](src/kie.ts)

</details>

<details>
<summary><code>GET</code> <b><code>kie.get.api.v1.models.successRate</code></b></summary>

<code>GET https://api.kie.ai/api/v1/models/{model}/success-rate</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/ai-agent/install-kie-models)

```typescript
const res = await kie.get.api.v1.models.successRate("model");
```

Source: [`packages/provider/kie/src/kie.ts`](src/kie.ts)

</details>

### mp4

<details>
<summary><code>GET</code> <b><code>kie.suno.get.api.v1.mp4.recordInfo</code></b></summary>

<code>GET https://api.kie.ai/api/v1/mp4/record-info?taskId={taskId}</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/suno-api/get-music-video-details)

```typescript
const res = await kie.suno.get.api.v1.mp4.recordInfo("task_id");
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.suno.post.api.v1.mp4.generate</code></b></summary>

<code>POST https://api.kie.ai/api/v1/mp4/generate</code>

Cost tier: <code>prohibitive</code>

```typescript
const res = await kie.suno.post.api.v1.mp4.generate({ /* ... */ });
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

### openai

<details>
<summary><code>GET</code> <b><code>kie.get.openai.v1.models</code></b></summary>

<code>GET https://api.kie.ai/openai/v1/models</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/ai-agent/codex-cli)

```typescript
const res = await kie.get.openai.v1.models();
```

Source: [`packages/provider/kie/src/kie.ts`](src/kie.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.post.openai.v1.responses</code></b></summary>

<code>POST https://api.kie.ai/openai/v1/responses</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/market/kimi/kimi-k3)

```typescript
const res = await kie.post.openai.v1.responses({ /* ... */ });
```

Source: [`packages/provider/kie/src/responses.ts`](src/responses.ts)

</details>

### responses

<details>
<summary><code>POST</code> <b><code>kie.post.api.v1.responses</code></b></summary>

<code>POST https://api.kie.ai/api/v1/responses</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/market/codex/gpt-codex)

```typescript
const res = await kie.post.api.v1.responses({ /* ... */ });
```

Source: [`packages/provider/kie/src/responses.ts`](src/responses.ts)

</details>

### runway

<details>
<summary><code>GET</code> <b><code>kie.get.api.v1.runway.recordDetail</code></b></summary>

<code>GET https://api.kie.ai/api/v1/runway/record-detail?taskId={taskId}</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/runway-api/get-ai-video-details)

```typescript
const res = await kie.get.api.v1.runway.recordDetail("task_id");
```

Source: [`packages/provider/kie/src/kie.ts`](src/kie.ts)

</details>

### style

<details>
<summary><code>POST</code> <b><code>kie.suno.post.api.v1.style.generate</code></b></summary>

<code>POST https://api.kie.ai/api/v1/style/generate</code>

Cost tier: <code>prohibitive</code>

```typescript
const res = await kie.suno.post.api.v1.style.generate({ /* ... */ });
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

### suno

<details>
<summary><code>GET</code> <b><code>kie.suno.get.api.v1.suno.cover.recordInfo</code></b></summary>

<code>GET https://api.kie.ai/api/v1/suno/cover/record-info?taskId={taskId}</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/suno-api/get-cover-suno-details)

```typescript
const res = await kie.suno.get.api.v1.suno.cover.recordInfo("task_id");
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>GET</code> <b><code>kie.suno.get.api.v1.suno.recovery.recordInfo</code></b></summary>

<code>GET https://api.kie.ai/api/v1/suno/recovery/record-info?task_id={task_id}</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/suno-api/recovery-audio)

```typescript
const res = await kie.suno.get.api.v1.suno.recovery.recordInfo("task_id");
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.suno.post.api.v1.suno.cover.generate</code></b></summary>

<code>POST https://api.kie.ai/api/v1/suno/cover/generate</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/suno-api/cover-suno)

```typescript
const res = await kie.suno.post.api.v1.suno.cover.generate({ /* ... */ });
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.suno.post.api.v1.suno.recovery</code></b></summary>

<code>POST https://api.kie.ai/api/v1/suno/recovery</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/suno-api/recovery-audio)

```typescript
const res = await kie.suno.post.api.v1.suno.recovery({ /* ... */ });
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

### veo

<details>
<summary><code>GET</code> <b><code>kie.veo.get.api.v1.veo.get1080pVideo</code></b></summary>

<code>GET https://api.kie.ai/api/v1/veo/get-1080p-video?taskId={taskId}</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/veo3-api/get-veo-3-1080-p-video)

```typescript
const res = await kie.veo.get.api.v1.veo.get1080pVideo({ /* ... */ });
```

Source: [`packages/provider/kie/src/veo.ts`](src/veo.ts)

</details>

<details>
<summary><code>GET</code> <b><code>kie.veo.get.api.v1.veo.recordInfo</code></b></summary>

<code>GET https://api.kie.ai/api/v1/veo/record-info?taskId={taskId}</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/veo3-api/get-veo-3-video-details)

```typescript
const res = await kie.veo.get.api.v1.veo.recordInfo("task_id");
```

Source: [`packages/provider/kie/src/veo.ts`](src/veo.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.veo.post.api.v1.veo.extend</code></b></summary>

<code>POST https://api.kie.ai/api/v1/veo/extend</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/veo3-api/extend-video)

> Since 0.34.0 the schema rejects `fast` and `quality`. KIE retired both on 2026-12-09 and returns code 505 for either tier. Use `model: "lite"` or omit `model`. Both cost $0.15 per extension.

```typescript
const res = await kie.veo.post.api.v1.veo.extend({ /* ... */ });
```

Source: [`packages/provider/kie/src/veo.ts`](src/veo.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.veo.post.api.v1.veo.generate</code></b></summary>

<code>POST https://api.kie.ai/api/v1/veo/generate</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/veo3-api/generate-veo-3-video)

> KIE retired `veo3` (Quality) and `veo3_fast` on 2026-12-09. Since 0.34.0 the schema rejects both. Use `model: "veo3_lite"` for generation. KIE defaults to Lite, but cost estimates need an explicit model.

```typescript
const res = await kie.veo.post.api.v1.veo.generate({ /* ... */ });
```

Source: [`packages/provider/kie/src/veo.ts`](src/veo.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.veo.post.api.v1.veo.get4kVideo</code></b></summary>

<code>POST https://api.kie.ai/api/v1/veo/get-4k-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/veo3-api/get-veo-3-4k-video)

```typescript
const res = await kie.veo.post.api.v1.veo.get4kVideo({ /* ... */ });
```

Source: [`packages/provider/kie/src/veo.ts`](src/veo.ts)

</details>

### vocalRemoval

<details>
<summary><code>GET</code> <b><code>kie.suno.get.api.v1.vocalRemoval.recordInfo</code></b></summary>

<code>GET https://api.kie.ai/api/v1/vocal-removal/record-info?taskId={taskId}</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/suno-api/get-vocal-separation-details)

```typescript
const res = await kie.suno.get.api.v1.vocalRemoval.recordInfo("task_id");
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.suno.post.api.v1.vocalRemoval.generate</code></b></summary>

<code>POST https://api.kie.ai/api/v1/vocal-removal/generate</code>

Cost tier: <code>prohibitive</code>

```typescript
const res = await kie.suno.post.api.v1.vocalRemoval.generate({ /* ... */ });
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

### voice

<details>
<summary><code>GET</code> <b><code>kie.suno.get.api.v1.voice.recordInfo</code></b></summary>

<code>GET https://api.kie.ai/api/v1/voice/record-info?taskId={taskId}</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/suno-api/suno-voice-record-info)

```typescript
const res = await kie.suno.get.api.v1.voice.recordInfo("task_id");
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>GET</code> <b><code>kie.suno.get.api.v1.voice.validateInfo</code></b></summary>

<code>GET https://api.kie.ai/api/v1/voice/validate-info?taskId={taskId}</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/suno-api/suno-voice-validate-info)

```typescript
const res = await kie.suno.get.api.v1.voice.validateInfo("task_id");
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.suno.post.api.v1.voice.checkVoice</code></b></summary>

<code>POST https://api.kie.ai/api/v1/voice/check-voice</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/suno-api/suno-voice-check-voice)

```typescript
const res = await kie.suno.post.api.v1.voice.checkVoice({ /* ... */ });
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.suno.post.api.v1.voice.generate</code></b></summary>

<code>POST https://api.kie.ai/api/v1/voice/generate</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/suno-api/suno-voice-generate)

```typescript
const res = await kie.suno.post.api.v1.voice.generate({ /* ... */ });
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.suno.post.api.v1.voice.regenerate</code></b></summary>

<code>POST https://api.kie.ai/api/v1/voice/regenerate</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/suno-api/suno-voice-regenerate)

```typescript
const res = await kie.suno.post.api.v1.voice.regenerate({ /* ... */ });
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.suno.post.api.v1.voice.validate</code></b></summary>

<code>POST https://api.kie.ai/api/v1/voice/validate</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/suno-api/suno-voice-validate)

```typescript
const res = await kie.suno.post.api.v1.voice.validate({ /* ... */ });
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

### wav

<details>
<summary><code>GET</code> <b><code>kie.suno.get.api.v1.wav.recordInfo</code></b></summary>

<code>GET https://api.kie.ai/api/v1/wav/record-info?taskId={taskId}</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/suno-api/get-wav-details)

```typescript
const res = await kie.suno.get.api.v1.wav.recordInfo("task_id");
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.suno.post.api.v1.wav.generate</code></b></summary>

<code>POST https://api.kie.ai/api/v1/wav/generate</code>

Cost tier: <code>prohibitive</code>

```typescript
const res = await kie.suno.post.api.v1.wav.generate({ /* ... */ });
```

Source: [`packages/provider/kie/src/suno.ts`](src/suno.ts)

</details>

### xai

<details>
<summary><code>GET</code> <b><code>kie.get.xai.v1.models</code></b></summary>

<code>GET https://api.kie.ai/xai/v1/models</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/ai-agent/grok-build)

```typescript
const res = await kie.get.xai.v1.models();
```

Source: [`packages/provider/kie/src/kie.ts`](src/kie.ts)

</details>

<details>
<summary><code>POST</code> <b><code>kie.post.xai.v1.responses</code></b></summary>

<code>POST https://api.kie.ai/xai/v1/responses</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.kie.ai/ai-agent/grok-build)

```typescript
const res = await kie.post.xai.v1.responses({ /* ... */ });
```

Source: [`packages/provider/kie/src/responses.ts`](src/responses.ts)

</details>

## Middleware

```typescript
import { createKie, withRetry } from "@apicity/kie";

const kie = createKie({ apiKey: process.env.KIE_API_KEY! });
const listModels = withRetry(kie.get.api.v1.models, { retries: 3 });
```

Part of the [apicity](https://github.com/justintanner/apicity) monorepo.

## License

MIT — see [LICENSE](LICENSE).
