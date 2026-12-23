# @apicity/nunchux

[![npm](https://img.shields.io/npm/v/@apicity/nunchux?color=cb0000)](https://www.npmjs.com/package/@apicity/nunchux)
[![dependencies](https://img.shields.io/badge/dependencies-1-blue)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue?logo=typescript&logoColor=white)](tsconfig.json)
[![docs](https://img.shields.io/badge/docs-docs.nunchux.ai-blue)](https://docs.nunchux.ai/credits-pricing)

Nunchux AI media generation API provider.

Nunchux account credits and plan limits. `v1.credits()` is free and takes no job slot, but counts toward the request rate limit. Authentication uses `Authorization: Bearer`. `NunchuxError` preserves the HTTP status, error code and body across standard and partner errors.

Runtime dependencies:

- `zod@^4.6.6` — request schemas attached to POST endpoints as `.schema`; the credits read takes no parameters

## Installation

```bash
npm install @apicity/nunchux
# or
pnpm add @apicity/nunchux
```

## Quick Start

```typescript
import { createNunchux } from "@apicity/nunchux";

const nunchux = createNunchux({ apiKey: process.env.NUNCHUX_API_KEY! });
```

## API Reference

25 endpoints across 8 groups. Each method mirrors an upstream URL path.

### alibaba

<details>
<summary><code>POST</code> <b><code>nunchux.v1.alibaba.services.aigc.videoGeneration.videoSynthesis</code></b></summary>

<code>POST https://api.nunchux.com/v1/alibaba/services/aigc/video-generation/video-synthesis</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.nunchux.ai/partner-models/wan)

Wan 3.0 Prime (`wan3.0-video-prime`) output costs $0.068 per second at 480P, $0.14 at 720P or $0.28 at 1080P, against $0.05, $0.10 or $0.20 for `wan3.0-video`. Its default of 5 seconds at 1080P costs $1.40. Both Wan 3.0 grades take 2–30 whole seconds. Reference video adds its total length, capped at 15 seconds, at the same rate, and input plus output can't exceed 30 seconds. Wan 2.7 generation rates apply to `wan2.7-t2v`, `wan2.7-i2v` and `wan2.7-r2v`. Output costs $0.10 per second at 720P or $0.15 at 1080P. The default is 5 seconds at 1080P ($0.75). You can request 2–15 whole seconds. For reference video, add the total input clip length, capped at 5 seconds per request, at the same rate. Pass the reference video total as `costHints.inputDurationSeconds` when estimating. [Nunchux pricing](https://api.nunchux.com/pricing) · [Wan billing](https://docs.nunchux.ai/partner-models/wan#billing-for-video-inputs)

```typescript
const res = await nunchux.v1.alibaba.services.aigc.videoGeneration.videoSynthesis({ /* ... */ });
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

<details>
<summary><code>GET</code> <b><code>nunchux.v1.alibaba.tasks</code></b></summary>

<code>GET https://api.nunchux.com/v1/alibaba/tasks/{task_id}</code>

Cost tier: <code>cheap</code>

[Upstream docs ↗](https://docs.nunchux.ai/partner-models/wan)

```typescript
const res = await nunchux.v1.alibaba.tasks("task_id");
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

### bytedance

<details>
<summary><code>POST</code> <b><code>nunchux.v1.bytedance.contents.generations.tasks</code></b></summary>

<code>POST https://api.nunchux.com/v1/bytedance/contents/generations/tasks</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.nunchux.ai/partner-models/seedance)

```typescript
const res = await nunchux.v1.bytedance.contents.generations.tasks({ /* ... */ });
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

<details>
<summary><code>GET</code> <b><code>nunchux.v1.bytedance.contents.generations.tasks.retrieve</code></b></summary>

<code>GET https://api.nunchux.com/v1/bytedance/contents/generations/tasks/{task_id}</code>

Cost tier: <code>cheap</code>

[Upstream docs ↗](https://docs.nunchux.ai/partner-models/seedance)

```typescript
const res = await nunchux.v1.bytedance.contents.generations.tasks.retrieve("task_id");
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

<details>
<summary><code>POST</code> <b><code>nunchux.v2.bytedance.contents.generations.tasks</code></b></summary>

<code>POST https://api.nunchux.com/v2/bytedance/contents/generations/tasks</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.nunchux.ai/partner-models/seedance)

Serves Seedance 2.6 (`dreamina-seedance-2-6-261215`) at `720p`, `1080p` or `4k`, Seedance 2.6 Flash (`dreamina-seedance-2-6-flash-261215`) at `720p` or `1080p`, and Seedance 2.5 Flash (`dreamina-seedance-2-5-flash-261115`) at `480p` or `720p`. The items in `content` choose text-to-video, image-to-video or reference-to-video. Seedance 2.6 costs $11.70, $12.80 or $5.20 per million video tokens at `720p`, `1080p` or `4k`, and $7.00, $7.70 or $3.20 with a reference video. Seedance 2.6 Flash costs $4.70 or $4.20 at `720p` or `1080p`, and $2.80 or $2.50 with a reference video. The reference video's length also bills: pass it as `costHints.inputDurationSeconds`. On 2026-12-23 the Nunchux docs page did not list the 2.6 models yet; their resolutions come from the API's own refusals and their rates from the price feed. [Nunchux pricing](https://api.nunchux.com/pricing)

```typescript
const res = await nunchux.v2.bytedance.contents.generations.tasks({ /* ... */ });
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

<details>
<summary><code>GET</code> <b><code>nunchux.v2.bytedance.contents.generations.tasks.retrieve</code></b></summary>

<code>GET https://api.nunchux.com/v2/bytedance/contents/generations/tasks/{task_id}</code>

Cost tier: <code>cheap</code>

[Upstream docs ↗](https://docs.nunchux.ai/partner-models/seedance)

```typescript
const res = await nunchux.v2.bytedance.contents.generations.tasks.retrieve("task_id");
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

<details>
<summary><code>POST</code> <b><code>nunchux.v2.bytedance.images.generations</code></b></summary>

<code>POST https://api.nunchux.com/v2/bytedance/images/generations</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.nunchux.ai/partner-models/seedream)

Seedream 5.5 returns one image URL in the response. To generate from a text prompt, omit `image`. For an edit, send one to ten HTTPS URLs or base64 image data URIs in `image`. A 1K or 1.5K output costs $0.02. A 2K output (the default) costs $0.035. Custom sizes up to 2,601,123 pixels use the lower rate. Each input image adds $0.008. [Nunchux pricing](https://nunchux.ai/pricing)

```typescript
const res = await nunchux.v2.bytedance.images.generations({ /* ... */ });
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

### credits

<details>
<summary><code>GET</code> <b><code>nunchux.v1.credits</code></b></summary>

<code>GET https://api.nunchux.com/v1/credits</code>

Cost tier: <code>cheap</code>

[Upstream docs ↗](https://docs.nunchux.ai/credits-pricing)

```typescript
const res = await nunchux.v1.credits();
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

### google

<details>
<summary><code>POST</code> <b><code>nunchux.v1.google.v1beta.interactions</code></b></summary>

<code>POST https://api.nunchux.com/v1/google/v1beta/interactions</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.nunchux.ai/partner-models/nano-banana)

```typescript
const res = await nunchux.v1.google.v1beta.interactions({ /* ... */ });
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

<details>
<summary><code>POST</code> <b><code>nunchux.v2.google.v1beta.interactions</code></b></summary>

<code>POST https://api.nunchux.com/v2/google/v1beta/interactions</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.nunchux.ai/partner-models/nano-banana)

Nano Banana 3 (`gemini-nano-banana-3`) is served on this route only; `/v1` refuses it. The request takes the same fields as `v1.google.v1beta.interactions`, and the image comes back in the response. Set `image_size` to `1K` ($0.0336), `2K` ($0.0504) or `4K` ($0.113). An omitted size bills at 4K, and `512` is refused. [Nunchux pricing](https://nunchux.ai/pricing)

```typescript
const res = await nunchux.v2.google.v1beta.interactions({ /* ... */ });
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

### klingai

<details>
<summary><code>POST</code> <b><code>nunchux.v1.klingai.imageToVideo.kling4p0</code></b></summary>

<code>POST https://api.nunchux.com/v1/klingai/image-to-video/kling-4.0</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.nunchux.ai/partner-models/kling)

```typescript
const res = await nunchux.v1.klingai.imageToVideo.kling4p0({ /* ... */ });
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

<details>
<summary><code>POST</code> <b><code>nunchux.v1.klingai.omniVideo.kling4p0</code></b></summary>

<code>POST https://api.nunchux.com/v1/klingai/omni-video/kling-4.0</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.nunchux.ai/partner-models/kling)

```typescript
const res = await nunchux.v1.klingai.omniVideo.kling4p0({ /* ... */ });
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

<details>
<summary><code>GET</code> <b><code>nunchux.v1.klingai.tasks</code></b></summary>

<code>GET https://api.nunchux.com/v1/klingai/tasks?task_ids={task_ids}</code>

Cost tier: <code>cheap</code>

[Upstream docs ↗](https://docs.nunchux.ai/partner-models/kling)

```typescript
const res = await nunchux.v1.klingai.tasks("task_ids");
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

<details>
<summary><code>POST</code> <b><code>nunchux.v1.klingai.textToVideo.kling4p0</code></b></summary>

<code>POST https://api.nunchux.com/v1/klingai/text-to-video/kling-4.0</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.nunchux.ai/partner-models/kling)

```typescript
const res = await nunchux.v1.klingai.textToVideo.kling4p0({ /* ... */ });
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

<details>
<summary><code>POST</code> <b><code>nunchux.v2.klingai.imageGeneration.klingImage4p0</code></b></summary>

<code>POST https://api.nunchux.com/v2/klingai/image-generation/kling-image-4.0</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.nunchux.ai/partner-models/kling-image)

Send one prompt and up to ten named reference images or elements in `contents`. Reference images need public HTTPS URLs. Poll the returned `data.id` with `v2.klingai.imageTasks` for the completed images. The default is one 2K image. Each output costs $0.063 at 2K, $0.094 at 4K or $0.157 at 8K. Each reference adds $0.003 per task. For an automatic series, pass the returned image count in `costHints.outputImages` when estimating. [Nunchux pricing](https://api.nunchux.com/pricing)

```typescript
const res = await nunchux.v2.klingai.imageGeneration.klingImage4p0({ /* ... */ });
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

<details>
<summary><code>GET</code> <b><code>nunchux.v2.klingai.imageTasks</code></b></summary>

<code>GET https://api.nunchux.com/v2/klingai/image-tasks?task_ids={task_ids}</code>

Cost tier: <code>cheap</code>

[Upstream docs ↗](https://docs.nunchux.ai/partner-models/kling-image)

```typescript
const res = await nunchux.v2.klingai.imageTasks("task_ids");
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

<details>
<summary><code>POST</code> <b><code>nunchux.v2.klingai.imageToVideo.kling4p0Flash</code></b></summary>

<code>POST https://api.nunchux.com/v2/klingai/image-to-video/kling-4.0-flash</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.nunchux.ai/partner-models/kling)

```typescript
const res = await nunchux.v2.klingai.imageToVideo.kling4p0Flash({ /* ... */ });
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

<details>
<summary><code>POST</code> <b><code>nunchux.v2.klingai.omniVideo.kling4p0Flash</code></b></summary>

<code>POST https://api.nunchux.com/v2/klingai/omni-video/kling-4.0-flash</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.nunchux.ai/partner-models/kling)

```typescript
const res = await nunchux.v2.klingai.omniVideo.kling4p0Flash({ /* ... */ });
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

<details>
<summary><code>GET</code> <b><code>nunchux.v2.klingai.tasks</code></b></summary>

<code>GET https://api.nunchux.com/v2/klingai/tasks?task_ids={task_ids}</code>

Cost tier: <code>cheap</code>

[Upstream docs ↗](https://docs.nunchux.ai/partner-models/kling)

```typescript
const res = await nunchux.v2.klingai.tasks("task_ids");
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

<details>
<summary><code>POST</code> <b><code>nunchux.v2.klingai.textToVideo.kling4p0Flash</code></b></summary>

<code>POST https://api.nunchux.com/v2/klingai/text-to-video/kling-4.0-flash</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.nunchux.ai/partner-models/kling)

```typescript
const res = await nunchux.v2.klingai.textToVideo.kling4p0Flash({ /* ... */ });
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

### minimax

<details>
<summary><code>GET</code> <b><code>nunchux.v1.minimax.v2.query.videoGeneration</code></b></summary>

<code>GET https://api.nunchux.com/v1/minimax/v2/query/video_generation/{task_id}</code>

Cost tier: <code>cheap</code>

[Upstream docs ↗](https://docs.nunchux.ai/partner-models/minimax)

```typescript
const res = await nunchux.v1.minimax.v2.query.videoGeneration("task_id");
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

<details>
<summary><code>POST</code> <b><code>nunchux.v1.minimax.v2.videoGeneration</code></b></summary>

<code>POST https://api.nunchux.com/v1/minimax/v2/video_generation</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.nunchux.ai/partner-models/minimax)

```typescript
const res = await nunchux.v1.minimax.v2.videoGeneration({ /* ... */ });
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

### openai

<details>
<summary><code>POST</code> <b><code>nunchux.v2.openai.images.edits</code></b></summary>

<code>POST https://api.nunchux.com/v2/openai/images/edits</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.nunchux.ai/partner-models/gpt-image)

> Artificial Analysis ranks GPT Image 2.5 and 2.6 Sunburst and Flare at `max` quality. On Nunchux these models support `low`, `medium`, `high` and `auto`, which renders at `high`. On `gpt-image-2`, choose `low`, `medium` or `auto`. The default is `auto`, which renders at `medium`. Only GPT Image 2.6 accepts `complexity`. An edit takes 1 to 16 `images`, each with an HTTPS or `data:image` URL in `image_url`. You can also supply one `mask` or one `markup`. The synchronous response contains base64 image data. Streaming and partial images are unavailable. [GPT Image](https://docs.nunchux.ai/partner-models/gpt-image). All five models bill $5 per million text-input tokens, $8 per million image-input tokens (including the mask or markup), and $30 per million image-output tokens. [Nunchux pricing](https://api.nunchux.com/pricing).

```typescript
const res = await nunchux.v2.openai.images.edits({ /* ... */ });
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

<details>
<summary><code>POST</code> <b><code>nunchux.v2.openai.images.generations</code></b></summary>

<code>POST https://api.nunchux.com/v2/openai/images/generations</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.nunchux.ai/partner-models/gpt-image)

> Artificial Analysis ranks GPT Image 2.5 and 2.6 Sunburst and Flare at `max` quality, and GPT Image 2 at `high`. On 2.5 and 2.6, Nunchux offers `low`, `medium`, `high` and `auto`, which renders at `high`. `gpt-image-2` accepts `low`, `medium` and `auto`; `auto` renders at `medium`, and `high` returns 400, so the board's high setting cannot be reproduced. Only GPT Image 2.6 accepts `complexity`. Generation takes a text prompt and returns base64 images synchronously. The route rejects `xhigh` and `max` quality and the fields `images`, `mask`, `markup`, `stream` and `partial_images`. All five models bill $5 per million text-input tokens, $8 per million image-input tokens and $30 per million image-output tokens. [GPT Image](https://docs.nunchux.ai/partner-models/gpt-image) · [Nunchux pricing](https://api.nunchux.com/pricing)

```typescript
const res = await nunchux.v2.openai.images.generations({ /* ... */ });
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

### videos

<details>
<summary><code>POST</code> <b><code>nunchux.v1.videos.generations</code></b></summary>

<code>POST https://api.nunchux.com/v1/videos/generations</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://docs.nunchux.ai/nunchux-optimized/minimax-h3-fast)

```typescript
const res = await nunchux.v1.videos.generations({ /* ... */ });
```

Source: [`packages/provider/nunchux/src/nunchux.ts`](src/nunchux.ts)

</details>

Part of the [apicity](https://github.com/justintanner/apicity) monorepo.

## License

MIT — see [LICENSE](LICENSE).
