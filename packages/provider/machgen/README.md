# @apicity/machgen

[![npm](https://img.shields.io/npm/v/@apicity/machgen?color=cb0000)](https://www.npmjs.com/package/@apicity/machgen)
[![dependencies](https://img.shields.io/badge/dependencies-1-blue)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue?logo=typescript&logoColor=white)](tsconfig.json)
[![docs](https://img.shields.io/badge/docs-machgen.ai-blue)](https://www.machgen.ai/docs/rest_api)

MachGen video generation API provider.

Image generation uses the same `api.v0.generate` method: set `task_type` to `T2I` or `I2I` and supply `image_config` with `height` and optional `width`/`aspect_ratio`. For automatic sizing on GPT Image, send `image_config: { size_mode: "auto" }` and omit `height`, `width` and `aspect_ratio`. Automatic sizing has no upfront cost estimate. The frontier image IDs are `GPT-Image-2`, `GPT-Image-2.5-Sunburst`, `GPT-Image-2.5-Flare`, `GPT-Image-2.6-Sunburst`, `GPT-Image-2.6-Flare`, `Nano-Banana-2` and `Nano-Banana-2.1`. Edits take public HTTP(S) `src_image_urls`, up to 16 on the GPT Image models and 14 on the Nano Banana models (`MACHGEN_I2I_MAX_IMAGES`), or previous image `src_task_ids`. GPT Image edits accept `src_mask_url`. Versions 2.5 and 2.6 also accept `src_markup_url`. An edit can include either a mask or markup. On 2.6, `continuation_task_id` alone can supply the source for a continued edit. GPT Image accepts a `safety_identifier` of up to 128 characters. `Seedream-5.5` is registered for T2I and I2I. It is private on this account; the docs page was re-read 2026-11-20. An edit takes up to 10 public HTTP(S) source images. Output is PNG or JPEG. Backgrounds are auto, opaque or transparent, and transparent needs PNG. Automatic sizing may set `resolution` to `1K`, `1.5K` or `2K` and has no upfront estimate. Square presets are 1024, 1536 and 2048. A custom size is 921,600 to 4,624,220 pixels. `image_output.layers` extracts extra images: omit `background`, and `max_images` is the priced output count. `watermark` passes through. `safety_identifier` is at most 64 ASCII characters. The docs price is 0.008 USD per input image plus 0.020 USD per output through 2,601,123 pixels, or 0.035 USD through 4,624,220. The public pricebook the same day lists one flat 0.020 USD per image and no input surcharge. `MAI-Image-2.7` and `MAI-Image-2.7-Flash` are registered for T2I and I2I (read 2026-12-07 from this account's model list and `/pricing`). Both list the same settings. An edit takes up to 5 public HTTP(S) JPEG or PNG source images, and output is PNG across 16 fixed sizes (1K and 2K tiers across 8 aspect ratios). T2I accepts `auto` or `transparent` backgrounds; I2I accepts no background setting. Automatic sizing, masks, markup, continuation and `safety_identifier` are unsupported. MachGen bills both by token usage: `MAI-Image-2.7` at $5 per 1M text input tokens, $8 per 1M image input tokens and $34 per 1M image output tokens, `MAI-Image-2.7-Flash` at $1.75, $2.50 and $10. Pass `costHints.inputTokens`, `costHints.imageInputTokens` and `costHints.imageOutputTokens` from the task `usage` to price a call; upfront estimates fail closed without them. `Muse-Image-2.0` (Muse Image 2) is registered for T2I and I2I (read 2026-12-23 from this account's model list, the docs and MachGen's 400s). MachGen offers it to accounts with early access. It takes 20 fixed sizes: a 1K and a 2K pair in each of `21:9`, `16:9`, `3:2`, `4:3`, `5:4`, `1:1`, `4:5`, `3:4`, `2:3` and `9:16`, listed in `MACHGEN_IMAGE_SURFACES[model][task_type].sizes`. Send `width` and `height`, or `height` with `aspect_ratio`; a `height` alone is a square. An edit takes up to 10 public HTTP(S) JPEG, PNG or WebP source images. The model takes none of the `image_output` render settings, and no automatic sizing, mask, markup, continuation or `safety_identifier`. The public pricebook bills one flat 0.005 USD per image with no Generation Credit, and the docs say that rate covers both sizes and the source images. The recorded 1024×1024 generation billed exactly 0.005 USD, took 404 s and returned a WebP; no edit is recorded. Use `MACHGEN_IMAGE_SURFACES[model][task_type]` to look up supported settings. In `image_output`, set `quality`, `background`, `output_format`, JPEG/WebP `output_compression` or raster `partial_images`. GPT Image 2.6 adds `complexity` and GIF controls (`frame_count`, `frame_duration_ms`) for both tasks. T2I also supports SVG author settings (`svg.model`, `svg.reasoning.effort`). Unregistered image model aliases follow the field types and bounds and may pass additional output settings. For GPT Image 2.x (`GPT-Image-2`, `GPT-Image-2.5-*`, `GPT-Image-2.6-*`, both `T2I` and `I2I`; surfaces with `maxImageOutputs: 10`), top-level `n` (integer 1-10) submits independent image tasks in one request: `task_id` identifies the first task, `task_ids` lists every submitted task ID in order when `n > 1`, and each task is polled and billed separately (`@apicity/cost` multiplies the per-task estimate by `n`). Omit `n` or set `n: 1` for SVG output, `image_output.layers` or `image_output.max_images`. If submission stops partway through, MachGen answers a `partial_admission` error and lists already-admitted task IDs in the comma-separated `X-MachGen-Task-Ids` response header — retrieve those tasks instead of retrying the whole request, which can duplicate charges. Poll `api.v0.tasks` for `task_output.image`. GPT Image 2 defaults to high quality; `optimization_level: "EXPRESS"` selects low quality. The recorded 1280×544 EXPRESS request billed $0.001385 before Generation Credit (and $0.00277 across two independent tasks with `n: 2`). For GPT Image 2.6, the requested dimensions and `image_output.quality` determine the output-token count. With auto or omitted quality, MachGen reserves the maximum price and bills the quality it returns. Each source image in an edit adds 7,024 tokens. The discounted rate is $0.000021 per token. Sunburst and Flare bill the same. At low quality, the recorded 1280×720 generations billed $0.009345 each. The recorded 720×1280 edits with one source image billed $0.156849 each. Send `Alibaba-Wan-3.0` requests with MachGen's documented `video_config`: `aspect_ratio: "adaptive"`, `fps: 30` and `audio: true`. On 2026-10-22, seven Wan 3.0 tasks that omitted `aspect_ratio` and `fps` and sent `audio: false` were accepted, then failed upstream with `Request Rejected` at zero charge. With the documented config, 2-second 480p T2V, I2V and R2V requests completed. Which of the three fields MachGen requires has not been isolated. `Gemini-Omni-1.2-Flash` is on this account's model list (read 2026-11-19) and absent from the public docs. T2V and I2V take 360, 720, 1080 or 2160, 16:9 or 9:16, and 3-15 s. R2V also takes adaptive and a smart duration, up to 6 images and 3 videos, and reference, edit or extend. The public pricebook bills 0.023172 USD/s at 360p with no Generation Credit. A recorded 360p 3 s clip billed 0.073664 USD against that quote of 0.069516 USD. `Seedance-2.5-Flash` is on the pricing page and this account's model list (read 2026-11-25) and absent from the public docs table. It takes 480p or 720p and -1 or 4-30 s for T2V, I2V and R2V; I2V is adaptive only and takes an end frame. R2V keeps the documented 9 image, 3 video and 3 audio reference ceilings, although the model list allows 10, 5 and 5. The public pricebook bills 0.067253 USD/s at 480p with no Generation Credit, and a recorded 480p 4 s image-to-video billed exactly that quote, 0.269012 USD. `Seedance-2.6` is on this account's model list and the public pricebook (read 2026-12-23) and absent from the docs' models table. It takes 720, 1080 or 2160 and -1 or 4-30 s for T2V, I2V and R2V, with no 480p and no draft mode; I2V is adaptive only and takes an end frame. R2V takes up to 30 images, 10 videos and 10 audio clips. It is also the video-to-video surface: `reference_video_operation: "edit"` changes a source video of at least 4 s and keeps its length, and `"extend"` continues one; send `aspect_ratio: "adaptive"` with both. Prompts take up to 25,000 characters. The public pricebook bills 0.25272 / 0.62208 / 1.01088 USD/s at 720p / 1080p / 2160p, or 0.1512 / 0.37422 / 0.62208 on input plus output seconds with a reference video, gross before a 15% Generation Credit. A recorded 720p 4 s image-to-video billed 1.01088 USD gross, the estimate, and 0.859248 USD net. `Kling-v4.5-preview` (Kling 4.5 Preview) is wired for T2V and I2V, from this account's model list, MachGen's 400s and the docs (read 2026-12-23). Both take 480 or 1080, -1 (Smart) or 3-45 s and 24 fps. T2V takes `adaptive`, `16:9`, `9:16`, `1:1`, `4:3`, `3:4` or `21:9`, and prompts up to 52,000 ASCII or 22,000 other characters. I2V has no aspect_ratio (the first image sets it) and takes a start frame, both ends, or an end frame alone (`keyframe_indices: [-1]`). Name the images `@image1` and `@image2` in the prompt; MachGen caps it at 52,000 characters after expanding them, which the schema does not check. Each side of an image is at least 300 pixels, its width-to-height ratio 2:5 to 5:2 and its file at most 30 MiB. The model always generates sound; there is no audio switch. A 480p clip is a draft, with or without `draft: true` (which MachGen refuses at 1080p); within 14 days, `draft_source_task_id` with `height: 1080` renders it as a separately billed final. The public pricebook re-read 2026-12-28 bills 0.066 / 0.246 USD/s at 480p / 1080p, gross before a 15% Generation Credit; a Smart length bills the delivered seconds rounded up. The recorded 480p 3 s text-to-video and image-to-video each billed 0.147 USD on 2026-12-23, before this rate, and their task metadata read `draft: true` although neither request had a `draft`. `Kling-v4` (Kling 4.0) is wired for I2V and R2V, from this account's model list, MachGen's 400s and the docs (read 2026-12-17); the model list also names T2V. Both take 720, 1080 or 2160, -1 (Smart) or 3-30 s and 24 fps. I2V has no aspect_ratio (the image sets it) and takes a start frame, both ends, or an end frame alone. R2V takes `adaptive`, `16:9`, `9:16`, `1:1`, `4:3`, `3:4` or `21:9`, up to 10 images and 5 videos (15 in all, no audio), and `reference` or `edit` (edit still validates `duration_secs`). `video_config` adds `dynamic_range` (`"sdr"` or `"hdr"`, HDR at 1080p and 2160p only; MachGen answered 403 to it for this account), `watermark`, `audio_source` (`"native"` or `"original"`), `image_roles` (`first_frame`, `middle_frame`, `last_frame`, `reference_image`), `voice_references` (up to 3) and up to 7 `element_ids`/`element_handles`. The public pricebook bills 0.157 / 0.235 / 0.549 USD/s at 720p / 1080p / 2160p without input video and 0.094 / 0.141 / 0.329 USD/s with an R2V reference video (on `max(ceil(input) + output, 2 * output)` seconds), gross before a 15% Generation Credit, with no audio or HDR axis; non-empty `element_ids` fails closed. Recorded 720p 3 s image-to-video and one-image reference-to-video calls each billed 0.471 USD gross, the estimate, and 0.40035 USD net. `Eleven-v4` (ElevenLabs v4) speech runs on the same call. `T2S` speaks `prompt` (up to 10,000 characters) in `audio_config.voice_id`; `T2D` speaks `audio_config.turns` (`{ voice_id, text }`, up to 2,000 characters and 10 distinct voices) and ignores `prompt`. Voice IDs come from the account's voice library, for example the premade `JBFqnCBsd6RMkjVDRZzb` (George). Both tasks take `stability` and `similarity_boost` (0-1), `apply_text_normalization` (`auto`, `on` or `off`) and an mp3 or opus `output_format` (default `mp3_44100_128`); `MACHGEN_SPEECH_SURFACES[model][task_type]` lists them, and MachGen refuses any other `audio_config` field. Poll `api.v0.tasks` for `task_output.audio`. The public pricebook bills 0.00008 USD per character of the spoken text with no Generation Credit, and the recorded six-character `T2S` billed exactly 0.00048 USD. `Fish-S3-Pro` (Fish Audio S3 Pro) also runs on `api.v0.generate` for `T2S` and `T2D` (up to 1,000 characters, counted as code points; up to 20 turns across 10 distinct voices for `T2D`), with Fish Audio premade voices such as `933563129e564b19a115bedd57b7406a` (Sarah). Both tasks take `apply_text_normalization`, `normalization_language` (1-35 ASCII `[A-Za-z0-9_-]` characters), `temperature` (0-1), `top_p` (0.01-1), `repetition_penalty` (0-2), `volume` (-20 to 20) and 21 `wav`, `pcm`, `mp3` or `opus` `output_format` values (default `mp3_44100_128`); `T2S` also accepts `speed` (0.5-2.0). The public pricebook bills 0.000015 USD per UTF-8 byte of the spoken text (with `<|speaker:N|>` line prefixes for `T2D`) and no Generation Credit, and the recorded six-byte `T2S` billed exactly 0.00009 USD. `Fish-Drama-3` (Fish Audio Drama 3) takes the same `T2S` and `T2D` requests, voices and limits as `Fish-S3-Pro` at 0.00005 USD per UTF-8 byte, and the recorded six-byte `T2S` billed exactly 0.0003 USD; its `AUDIO_EDIT` task is not wrapped.

Runtime dependencies:

- `zod@^4.6.6` — request schemas attached to every POST endpoint as `.schema`

## Installation

```bash
npm install @apicity/machgen
# or
pnpm add @apicity/machgen
```

## Quick Start

```typescript
import { createMachGen } from "@apicity/machgen";

const machgen = createMachGen({ apiKey: process.env.MACHGEN_API_KEY! });
```

## Upload a local video

Use the SDK with a `Blob` and an explicit nonempty filename. CLI JSON
cannot carry a Blob; there is no upload file/path flag.

```ts
import { readFileSync } from "node:fs";
import { createMachGen } from "@apicity/machgen";
const machgen = createMachGen({ timeout: 120000 });
const upload = await machgen.api.v0.upload({
  file: new Blob([readFileSync("clip.mp4")], { type: "video/mp4" }),
  filename: "clip.mp4",
});
const source = "@input/" + upload.artifact_path;
// Use source in src_video_urls for a later quote or generation request.
```

Upload only media you own or have permission to use. Upload creates an
owned input reference; it does not start generation. Prefix the returned
`artifact_path` exactly once with `@input/`. Optional `duration_secs`,
`fps` and `frame_count` metadata may be absent or null.

This endpoint supports small multipart uploads. Upstream H3/Wan docs
say 50 MB, but the official Python client switches away from multipart
above 32 MiB; stay comfortably below 32 MiB. Larger/direct/resumable
uploads are outside this SDK method. Upload pricing is unconfirmed.

The default timeout remains 30 seconds. Set an explicit upload timeout
as above when needed, and pass an AbortSignal as the second argument.
Blob.type supplies the MIME type, falling back to application/octet-stream.

## Video models

Pass a `model` id with a `task_type` it supports. For the ids below,
`machgen.api.v0.generate.schema` also checks the height, `duration_secs`
and `aspect_ratio` against the model's grid (`MACHGEN_VIDEO_GRIDS`, which
holds each T2V and R2V grid too), the I2V frame rules, the R2V reference
limits, the UPSCALE targets (`MACHGEN_VIDEO_UPSCALE`), the SHARPEN
heights (`MACHGEN_VIDEO_SHARPEN`) and the RECAST settings
(`MACHGEN_VIDEO_RECAST`); other ids pass unchecked. MachGen
answers an off-grid request with HTTP 400 before it accepts the task, and
does not bill it. The grids were read from those 400 responses on
2026-10-25, the SHARPEN heights on
2026-10-31, the 540p height of MiniMax-H3 and MiniMax-H3-Turbo on
2026-11-18, and the RECAST settings and the Kling-v4 I2V and R2V grids on
2026-12-17. For Kling-v4 the schema also checks `fps` (24 only) and the
prompt length: 26,000 ASCII or 11,000 other characters, shared in
proportion. The Seedance-2.6 and Kling-v4.5-preview grids are from the
model list and those 400 responses on 2026-12-23. Kling-v4.5-preview
also takes 24 fps only, and up to 52,000 ASCII or 22,000 other T2V prompt
characters.
Seedance-2.5 gained 2160p on 2026-11-25: this account's
model list names it, and a T2V height of 999 was refused with allowed
heights 480, 720, 1080 and 2160. `-1` asks the model for a Smart length.

| Model | T2V | I2V | R2V | UPSCALE | SHARPEN | RECAST | I2V frames | I2V heights | I2V seconds | Priced |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `Wan2.2-A14B` | ✓ | ✓ |  |  |  |  |  | 480, 720 | 5 | T2V, I2V |
| `LTX-2.3-Pro` | ✓ | ✓ |  |  |  |  | start + end | 1080, 1440, 2160 | 6, 8, 10 | T2V, I2V |
| `Vidu-Q3-Turbo` | ✓ | ✓ | ✓ |  |  |  | start + end | 540, 720 | 1-16 | T2V, I2V, R2V |
| `Vidu-Q3-Pro` | ✓ | ✓ | ✓ |  |  |  | start + end | 540, 720, 1080 | 1-16 | T2V, I2V, R2V |
| `MiniMax-H3` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | start + end, or end only | 480, 540, 768, 1080, 1440 | 1-30 | T2V, I2V, R2V, UPSCALE, SHARPEN, RECAST |
| `MiniMax-H3-Turbo` | ✓ | ✓ | ✓ |  |  |  | start + end, or end only | 480, 540, 768, 1080 | 1-15 | T2V, I2V, R2V |
| `Seedance-2.5` | ✓ | ✓ | ✓ |  |  |  | start + end | 480, 720, 1080, 2160 | -1, 4-30 | T2V, I2V, R2V |
| `Seedance-2.0` | ✓ | ✓ | ✓ |  |  |  | start + end | 480, 720, 1080, 2160 | -1, 4-15 | T2V, I2V, R2V |
| `Seedance-2.0-Fast` | ✓ | ✓ | ✓ |  |  |  | start + end | 480, 720 | -1, 4-15 | T2V, I2V, R2V |
| `Seedance-2.0-Mini` | ✓ | ✓ | ✓ |  |  |  | start + end | 480, 720 | -1, 4-15 | T2V, I2V, R2V |
| `Kling-v3` | ✓ | ✓ |  |  |  |  | start + end | 720, 1080, 2160 | 3-15 | T2V, I2V |
| `Kling-o3` | ✓ |  | ✓ |  |  |  |  |  |  | T2V, R2V |
| `Vidu-Q3` |  |  | ✓ |  |  |  |  |  |  | R2V |
| `Vidu-Q4-Preview` |  | ✓ | ✓ |  |  |  |  | 540, 720, 1080, 1440, 2160 | 3-16 | I2V, R2V |
| `Vidu-Q3-Pro-Fast` |  | ✓ |  |  |  |  |  | 720, 1080 | 1-16 | I2V |
| `Alibaba-Wan-3.0` | ✓ | ✓ | ✓ |  |  |  | start + end | 480, 720, 1080 | -1, 2-30 | T2V, I2V, R2V |
| `Veo-3.1` | ✓ |  |  |  |  |  |  |  |  | T2V |
| `Veo-3.1-Fast` | ✓ |  |  |  |  |  |  |  |  | T2V |
| `Pixverse-V6` | ✓ | ✓ | ✓ |  |  |  |  | 360, 540, 720, 1080 | 1-15 | T2V, I2V, R2V |
| `Pixverse-C1` | ✓ | ✓ | ✓ |  |  |  |  | 360, 540, 720, 1080 | 1-15 | T2V, I2V, R2V |
| `HappyHorse-1.1` | ✓ | ✓ | ✓ |  |  |  |  | 720, 1080 | 3-15 | T2V, I2V, R2V |
| `HappyHorse-1.0` | ✓ | ✓ | ✓ |  |  |  |  | 720, 1080 | 3-15 | T2V, I2V, R2V |
| `Grok-Imagine-Video` | ✓ |  |  |  |  |  |  |  |  | T2V |
| `Grok-Imagine-Video-1.5` |  | ✓ |  |  |  |  |  | 480, 720, 1080 | 1-15 | I2V |
| `Gemini-Omni-1.2-Flash` | ✓ | ✓ | ✓ | ✓ |  |  | start + end | 360, 720, 1080, 2160 | 3-15 | T2V, I2V, R2V, UPSCALE |
| `Seedance-2.5-Flash` | ✓ | ✓ | ✓ |  |  |  | start + end | 480, 720 | -1, 4-30 | T2V, I2V, R2V |
| `Kling-v4` |  | ✓ | ✓ |  |  |  | start + end, or end only | 720, 1080, 2160 | -1, 3-30 | I2V, R2V |
| `Seedance-2.6` | ✓ | ✓ | ✓ |  |  |  | start + end | 720, 1080, 2160 | -1, 4-30 | T2V, I2V, R2V |
| `Kling-v4.5-preview` | ✓ | ✓ |  |  |  |  | start + end, or end only | 480, 1080 | -1, 3-45 | T2V, I2V |
| `Topaz-Video-Precision` |  |  |  | ✓ |  |  |  |  |  |  |
| `Topaz-Video-Precision-Animation` |  |  |  | ✓ |  |  |  |  |  |  |
| `Topaz-Video-Generative` |  |  |  | ✓ |  |  |  |  |  |  |
| `Topaz-Video-Generative-Fast` |  |  |  | ✓ |  |  |  |  |  |  |

An I2V request takes one start frame in `src_image_urls`. Where the table
lists "start + end", entry 1 is the end frame; "end only" means
`keyframe_indices: [-1]` animates toward a single image used as the end
frame. MachGen also accepts `task_type: "F2F"` for two-image I2V; the
schema keeps the documented I2V form. MiniMax-H3 and MiniMax-H3-Turbo list
540p and 1080p, but MachGen answers 403 to accounts without access to
them, and the pricebook has no rate for either. The pricebook's
LTX-2.3-Pro 540p and 720p tiers are not requestable.

### Reference-to-video

An R2V request takes reference images, videos and audio clips in
`src_image_urls`, `src_video_urls` (public http(s) URLs) and
`src_audio_urls`, or earlier outputs in `src_task_ids`.
`reference_video_start_secs` lists one start second per reference video.
`reference_video_operation` edits or extends the video instead of using
it as a reference; an edit renders at the video's own length (ignoring
`duration_secs`) except on Kling-v4, where edit validates the requested
`duration_secs` (or `-1` Smart).
Beyond the caps below, every video task takes at most 9 images in
`src_image_urls`, the limit MachGen documents for references, and at
most 3 each in `src_video_urls` and `src_audio_urls` (Kling-v4 R2V
raises those to 10 images and 5 videos, 15 in all, and Seedance-2.6 R2V
to 30 images, 10 videos and 10 audio clips).

| Model | R2V heights | R2V seconds | References | Reference video |
| --- | --- | --- | --- | --- |
| `Vidu-Q3-Turbo` | 540, 720 | 1-16 | up to 7 images; no videos or audio | none |
| `Vidu-Q3-Pro` | 540, 720 | 1-16 | up to 7 images; no videos or audio | none |
| `MiniMax-H3` | 480, 540, 768, 1080, 1440 | 1-30 | up to 9 images, 3 videos, 3 audio; 15 in all | reference; start offsets |
| `MiniMax-H3-Turbo` | 480, 540, 768, 1080 | 1-15 | up to 9 images, 3 videos, 3 audio; 15 in all | reference; start offsets |
| `Seedance-2.5` | 480, 720, 1080, 2160 | -1, 4-30 | not checked | reference, edit, extend |
| `Seedance-2.0` | 480, 720, 1080, 2160 | -1, 4-15 | up to 9 images, 3 videos, 3 audio; audio needs an image or video | reference |
| `Seedance-2.0-Fast` | 480, 720 | -1, 4-15 | up to 9 images, 3 videos, 3 audio; 12 in all; audio needs an image or video | reference |
| `Seedance-2.0-Mini` | 480, 720 | -1, 4-15 | up to 9 images, 3 videos, 3 audio; 12 in all; audio needs an image or video | reference |
| `Kling-o3` | 720, 1080, 2160 | 3-15 | up to 7 images; no videos or audio | none |
| `Vidu-Q3` | 540, 720, 1080 | 3-16 | up to 7 images; no videos or audio | none |
| `Vidu-Q4-Preview` | 540, 720, 1080, 1440, 2160 | 3-16 | up to 3 audio; no videos; images not checked | none |
| `Alibaba-Wan-3.0` | 480, 720, 1080 | -1, 2-30 | not checked | not checked |
| `Pixverse-V6` | 360, 540, 720, 1080 | 1-15 | up to 3 images; no videos or audio | none |
| `Pixverse-C1` | 360, 540, 720, 1080 | 1-15 | up to 3 images; no videos or audio | none |
| `HappyHorse-1.1` | 720, 1080 | 3-15 | not checked | not checked |
| `HappyHorse-1.0` | 720, 1080 | 3-15 | not checked | not checked |
| `Gemini-Omni-1.2-Flash` | 360, 720, 1080, 2160 | -1, 3-15 | up to 6 images, 3 videos; no audio | reference, edit, extend |
| `Seedance-2.5-Flash` | 480, 720 | -1, 4-30 | not checked | not checked |
| `Kling-v4` | 720, 1080, 2160 | -1, 3-30 | up to 10 images, 5 videos; no audio; 15 in all | reference, edit |
| `Seedance-2.6` | 720, 1080, 2160 | -1, 4-30 | up to 30 images, 10 videos, 10 audio | reference, edit, extend |

### Upscale and sharpen

An `UPSCALE` task re-renders a finished video, named in `src_task_ids` or
`src_video_urls`, at the target `video_config.height`; set
`duration_secs` to the source's length. MiniMax-H3 upscales only its own
768p outputs of 5 s or more. MachGen also rejects a target at or below the
source's height, and a `gaia-2` target above twice it; those depend on the
source, so the schema cannot check them.

| Model | Target heights | Engines | Priced |
| --- | --- | --- | --- |
| `MiniMax-H3` | 1440 |  | ✓ |
| `Topaz-Video-Precision` | 1080, 1440, 2160, 4320 | `artemis-hq`, `artemis-lq`, `artemis-mq`, `gaia-cg`, `gaia-hq`, `proteus` |  |
| `Topaz-Video-Precision-Animation` | 720, 960, 1080, 1440, 2160, 4320 | `gaia-2` |  |
| `Topaz-Video-Generative` | 1080, 1440, 2160 | `starlight-hq`, `starlight-mini`, `starlight-precise-2-5`, `starlight-sharp` |  |
| `Topaz-Video-Generative-Fast` | 1080, 1440, 2160 | `starlight-fast-2` |  |
| `Gemini-Omni-1.2-Flash` | 720, 1080, 2160 |  | ✓ |

A `SHARPEN` task sharpens one owned video and keeps its length: a MachGen
output named in `src_task_ids`, or an upload referenced as
`@input/<artifact_path>` in `src_video_urls`. MachGen refuses a public
URL. It takes `duration_secs`, not `num_frames`. MachGen's quote prices
the source's height and seconds, whatever the request's height or
`duration_secs`, so set `video_config.height` to the source's height.

| Model | Heights | Priced |
| --- | --- | --- |
| `MiniMax-H3` | 480, 768 | ✓ |

### Recast

A `RECAST` task replaces a person, head, outfit, object or background in
one source video, guided by one reference image in `src_image_urls` and
the `prompt`, which names the subject in the source. Set
`edit_config.scope` to one of `person`, `head`, `clothing`, `object`, `background`; the optional
`edit_config.target` (at most 500 characters) describes that subject as it
appears in the source. The source is a MachGen output named in
`src_task_ids`, or an upload referenced as `@input/<artifact_path>` in
`src_video_urls`. The output follows the source: set `duration_secs` to
the source's length rounded up, and omit `num_frames`, `width` and
`aspect_ratio`. The schema refuses `edit_config` on every other task, as
MachGen does.

| Model | Heights | Seconds | fps | Prompt characters | Priced |
| --- | --- | --- | --- | --- | --- |
| `MiniMax-H3` | 768 | 1-30 | 24 | 4000 | ✓ |

**Priced** lists the task types `computeEstimate` from `@apicity/cost`
prices per output second. An R2V reference video also bills the seconds
MachGen reads from it, after any start offset, so pass their total as
`costHints.inputDurationSeconds`; an edit's output is that long too
(except on Kling-v4, where edit bills the requested `duration_secs`, and
reference videos bill `max(ceil(input) + output, 2 * output)` seconds at
the lower `has_input_video` rate; non-empty `element_ids` fails closed
because video characters change the rate and billed seconds). An
upscale bills by its source's length, so it needs the same hint;
MiniMax-H3 bills those seconds in and out, and Gemini-Omni-1.2-Flash
bills them once, as output only. Gemini-Omni-1.2-Flash also adds
$0.001680 per reference image and $0.008688 per reference-video second,
at every height. Its edit bills the source's length at the requested
height plus that video rate. Its extend bills at most ten seconds of the
source at that rate, and the new seconds at the source frame's short
side snapped up to 360, 720, 1080 or 2160; `video_config.height` is
ignored, so pass `costHints.inputResolution` or both
`costHints.inputWidth` and `costHints.inputHeight`. A sharpen needs the
hint too
and bills the seconds once. A recast bills its output seconds only,
`duration_secs`, at $0.15 per second; the source is not billed again.
Topaz bills vendor credits that
depend on the source's frames and resolution, so `computeEstimate` does
not price it; `api.v0.upscale.quote` asks MachGen for the exact price, and
`resolveMachGenUpscaleEstimate` turns that quote into an estimate.
Kling-v3, Kling-o3 and the Pixverse models price audio on
and off apart, so set `video_config.audio`. `api.v0.tasks.billing`
returns a finished task's actual charge in micro-USD.

```typescript
import { createMachGen } from "@apicity/machgen";

const machgen = createMachGen({ apiKey: process.env.MACHGEN_API_KEY! });

const task = await machgen.api.v0.generate({
  model: "MiniMax-H3-Turbo",
  task_type: "I2V",
  prompt: "The cat slowly blinks and turns its head toward the window.",
  video_config: { height: 480, duration_secs: 4 },
  src_image_urls: [
    "https://example.com/start.jpg",
    "https://example.com/end.jpg",
  ],
});

let status = await machgen.api.v0.tasks(task.task_id);
while (status.status === "PENDING" || status.status === "RUNNING") {
  await new Promise((resolve) => setTimeout(resolve, 10_000));
  status = await machgen.api.v0.tasks(task.task_id);
}
const bill = await machgen.api.v0.tasks.billing(task.task_id);
console.log(bill.generation_cost_micros / 1e6); // 0.06
```

## API Reference

11 endpoints across 6 groups. Each method mirrors an upstream URL path.

### adapters

<details>
<summary><code>POST</code> <b><code>machgen.api.v0.adapters.commit</code></b></summary>

<code>POST https://api.machgen.ai/api/v0/adapters/{adapterId}/commit</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://www.machgen.ai/docs/rest_api/custom-loras#3-commit)

> **Send the file first:** `PUT` the `.safetensors` bytes to the reserve's `upload_url` with `Content-Type: application/octet-stream`. That URL belongs to Google Cloud Storage, not MachGen, so apicity has no method for it. Commit then checks the file's size, MD5 and safetensors header and answers the upload with `status: "ready"` (without `expires_at`, `chunk_size` or `upload_url`, read 2026-11-11). It bills nothing and is safe to repeat. A 409 means the file has not arrived or a newer reserve replaced its URL: reserve again and resend.

```typescript
const res = await machgen.api.v0.adapters.commit("adapter_id");
```

Source: [`packages/provider/machgen/src/machgen.ts`](src/machgen.ts)

</details>

<details>
<summary><code>POST</code> <b><code>machgen.api.v0.adapters.create</code></b></summary>

<code>POST https://api.machgen.ai/api/v0/adapters?model={model}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://www.machgen.ai/docs/rest_api/custom-loras#1-reserve)

> **Write capability:** the reserve answers a one-time `upload_url` that takes the `.safetensors` weights by `PUT` for 7 days, and anyone holding it can write the file, so keep it out of logs and recordings. apicity's recording of this call keeps only `https://storage.googleapis.com/***`. Reserving bills nothing, and `MiniMax-H3` is the only model with custom LoRAs (read 2026-11-11). `model` goes in the `?model=` query and the rest in the JSON body. Send the file to the latest `upload_url`, then commit it (`POST /api/v0/adapters/{adapter_id}/commit`). Reserving the same file and configs again returns the same `adapter` id and a fresh `upload_url`, which retires the previous one.

```typescript
const res = await machgen.api.v0.adapters.create({ /* ... */ });
```

Source: [`packages/provider/machgen/src/machgen.ts`](src/machgen.ts)

</details>

<details>
<summary><code>DELETE</code> <b><code>machgen.api.v0.adapters.del</code></b></summary>

<code>DELETE https://api.machgen.ai/api/v0/adapters/{adapterId}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://www.machgen.ai/docs/rest_api/custom-loras#manage)

```typescript
const res = await machgen.api.v0.adapters.del("adapter_id");
```

Source: [`packages/provider/machgen/src/machgen.ts`](src/machgen.ts)

</details>

<details>
<summary><code>GET</code> <b><code>machgen.api.v0.adapters.list</code></b></summary>

<code>GET https://api.machgen.ai/api/v0/adapters</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://www.machgen.ai/docs/rest_api/custom-loras#manage)

```typescript
const res = await machgen.api.v0.adapters.list();
```

Source: [`packages/provider/machgen/src/machgen.ts`](src/machgen.ts)

</details>

<details>
<summary><code>GET</code> <b><code>machgen.api.v0.adapters.retrieve</code></b></summary>

<code>GET https://api.machgen.ai/api/v0/adapters/{adapterId}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://www.machgen.ai/docs/rest_api/custom-loras#manage)

```typescript
const res = await machgen.api.v0.adapters.retrieve("adapter_id");
```

Source: [`packages/provider/machgen/src/machgen.ts`](src/machgen.ts)

</details>

### assets

<details>
<summary><code>GET</code> <b><code>machgen.api.v0.assets</code></b></summary>

<code>GET https://api.machgen.ai/api/v0/assets/{taskId}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://www.machgen.ai/docs/rest_api#check-status-and-download)

```typescript
const res = await machgen.api.v0.assets("task_id");
```

Source: [`packages/provider/machgen/src/machgen.ts`](src/machgen.ts)

</details>

### generate

<details>
<summary><code>POST</code> <b><code>machgen.api.v0.generate</code></b></summary>

<code>POST https://api.machgen.ai/api/v0/generate</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://www.machgen.ai/docs/rest_api#submit-a-task)

```typescript
const res = await machgen.api.v0.generate({ /* ... */ });
```

Source: [`packages/provider/machgen/src/machgen.ts`](src/machgen.ts)

</details>

### tasks

<details>
<summary><code>GET</code> <b><code>machgen.api.v0.tasks</code></b></summary>

<code>GET https://api.machgen.ai/api/v0/tasks/{taskId}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://www.machgen.ai/docs/reference#taskstatusresponse)

```typescript
const res = await machgen.api.v0.tasks("task_id");
```

Source: [`packages/provider/machgen/src/machgen.ts`](src/machgen.ts)

</details>

<details>
<summary><code>GET</code> <b><code>machgen.api.v0.tasks.billing</code></b></summary>

<code>GET https://api.machgen.ai/api/v0/tasks/{taskId}/billing</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://www.machgen.ai/docs/rest_api#check-what-a-task-cost)

```typescript
const res = await machgen.api.v0.tasks.billing("task_id");
```

Source: [`packages/provider/machgen/src/machgen.ts`](src/machgen.ts)

</details>

### upload

<details>
<summary><code>POST</code> <b><code>machgen.api.v0.upload</code></b></summary>

<code>POST https://api.machgen.ai/api/v0/upload</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://www.machgen.ai/docs/rest_api/models/h3#upscale-your-own-video-to-2k)

```typescript
const res = await machgen.api.v0.upload({ /* ... */ });
```

Source: [`packages/provider/machgen/src/machgen.ts`](src/machgen.ts)

</details>

### upscale

<details>
<summary><code>POST</code> <b><code>machgen.api.v0.upscale.quote</code></b></summary>

<code>POST https://api.machgen.ai/api/v0/upscale/quote</code>

Cost tier: <code>expensive</code>

> **Undocumented upstream:** MachGen's REST docs do not list this endpoint (read 2026-10-26), so MachGen may change or remove it without notice. MachGen's web app prices an upscale with it before submitting, and the MCP server's `quote_video_upscale` tool ([docs](https://www.machgen.ai/docs/mcp#tools)) is the documented form of the same check. The quote is free, creates no task and answers `{ cost_micros }`, the micro-USD the upscale of a source you own would bill; a recorded Topaz upscale billed exactly its quote. On 2026-10-26 a 2160p Topaz Video Generative Fast upscale of a 4 s 480p task quoted 596000 micros (recording `machgen/topaz-video-generative-fast-upscale-quote`). `resolveMachGenUpscaleEstimate` in `@apicity/cost` turns a quote into an estimate.

```typescript
const res = await machgen.api.v0.upscale.quote({ /* ... */ });
```

Source: [`packages/provider/machgen/src/machgen.ts`](src/machgen.ts)

</details>

Part of the [apicity](https://github.com/justintanner/apicity) monorepo.

## License

MIT — see [LICENSE](LICENSE).
