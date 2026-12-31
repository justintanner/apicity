# @apicity/wavespeed

[![npm](https://img.shields.io/npm/v/@apicity/wavespeed?color=cb0000)](https://www.npmjs.com/package/@apicity/wavespeed)
[![dependencies](https://img.shields.io/badge/dependencies-1-blue)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue?logo=typescript&logoColor=white)](tsconfig.json)
[![docs](https://img.shields.io/badge/docs-wavespeed.ai-blue)](https://wavespeed.ai/docs/rest-api)

WaveSpeed AI media generation API provider.

WaveSpeed runs one endpoint per model id: a model call answers at once with a prediction id in `data.id`, and `api.v3.predictions.result` reads that prediction until `data.status` is `completed`, when `data.outputs` holds the results, or `failed`, `cancelled`, `timeout` or `deleted`. Poll at least 2 s apart, and never resubmit a model call automatically: a submit whose answer was lost may still have created, and billed, a task. The key goes in `Authorization: Bearer`. API errors answer `{ code, message }` and reject with `WaveSpeedError`, whose `code` is that envelope code (404 for an unknown prediction). Output URLs are temporary.

Runtime dependencies:

- `zod@^4.6.6` — request schemas attached to every POST endpoint as `.schema`, and the prediction statuses as `WaveSpeedPredictionStatusSchema`

## Installation

```bash
npm install @apicity/wavespeed
# or
pnpm add @apicity/wavespeed
```

## Quick Start

```typescript
import { createWaveSpeed } from "@apicity/wavespeed";

const wavespeed = createWaveSpeed({ apiKey: process.env.WAVESPEED_API_KEY! });
```

## API Reference

167 endpoints across 21 groups. Each method mirrors an upstream URL path.

### aceMusic

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.aceMusic.aceMusicV1</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/ace-music/ace-music-v1</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/ace-music/ace-music-v1)

```typescript
const res = await wavespeed.api.v3.aceMusic.aceMusicV1({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

### alibaba

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.happyhorse1p0.videoEdit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/happyhorse-1.0/video-edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/happyhorse-1.0/video-edit)

```typescript
const res = await wavespeed.api.v3.alibaba.happyhorse1p0.videoEdit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.happyhorse1p1.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/happyhorse-1.1/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/happyhorse-1.1/image-to-video)

```typescript
const res = await wavespeed.api.v3.alibaba.happyhorse1p1.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.happyhorse1p1.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/happyhorse-1.1/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/happyhorse-1.1/reference-to-video)

```typescript
const res = await wavespeed.api.v3.alibaba.happyhorse1p1.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.happywan.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/happywan/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/happywan/image-to-video)

```typescript
const res = await wavespeed.api.v3.alibaba.happywan.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.happywan.imageToVideoSpicy</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/happywan/image-to-video-spicy</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/happywan/image-to-video-spicy)

```typescript
const res = await wavespeed.api.v3.alibaba.happywan.imageToVideoSpicy({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.happywan.motionControl</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/happywan/motion-control</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/happywan/motion-control)

```typescript
const res = await wavespeed.api.v3.alibaba.happywan.motionControl({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.happywan.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/happywan/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/happywan/reference-to-video)

```typescript
const res = await wavespeed.api.v3.alibaba.happywan.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.happywan.talkingAvatar</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/happywan/talking-avatar</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/happywan/talking-avatar)

```typescript
const res = await wavespeed.api.v3.alibaba.happywan.talkingAvatar({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.happywan.textToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/happywan/text-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/happywan/text-to-video)

```typescript
const res = await wavespeed.api.v3.alibaba.happywan.textToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.happywan.videoEdit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/happywan/video-edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/happywan/video-edit)

```typescript
const res = await wavespeed.api.v3.alibaba.happywan.videoEdit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.happywan.videoExtend</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/happywan/video-extend</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/happywan/video-extend)

```typescript
const res = await wavespeed.api.v3.alibaba.happywan.videoExtend({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.happywanPrime.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/happywan-prime/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/happywan-prime/image-to-video)

```typescript
const res = await wavespeed.api.v3.alibaba.happywanPrime.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.happywanPrime.imageToVideoSpicy</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/happywan-prime/image-to-video-spicy</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/happywan-prime/image-to-video-spicy)

```typescript
const res = await wavespeed.api.v3.alibaba.happywanPrime.imageToVideoSpicy({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.happywanPrime.motionControl</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/happywan-prime/motion-control</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/happywan-prime/motion-control)

```typescript
const res = await wavespeed.api.v3.alibaba.happywanPrime.motionControl({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.happywanPrime.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/happywan-prime/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/happywan-prime/reference-to-video)

```typescript
const res = await wavespeed.api.v3.alibaba.happywanPrime.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.happywanPrime.talkingAvatar</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/happywan-prime/talking-avatar</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/happywan-prime/talking-avatar)

```typescript
const res = await wavespeed.api.v3.alibaba.happywanPrime.talkingAvatar({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.happywanPrime.textToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/happywan-prime/text-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/happywan-prime/text-to-video)

```typescript
const res = await wavespeed.api.v3.alibaba.happywanPrime.textToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.happywanPrime.videoEdit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/happywan-prime/video-edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/happywan-prime/video-edit)

```typescript
const res = await wavespeed.api.v3.alibaba.happywanPrime.videoEdit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.happywanPrime.videoExtend</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/happywan-prime/video-extend</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/happywan-prime/video-extend)

```typescript
const res = await wavespeed.api.v3.alibaba.happywanPrime.videoExtend({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.qwenAudio4.tts</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/qwen-audio-4/tts</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/qwen-audio-4/tts)

```typescript
const res = await wavespeed.api.v3.alibaba.qwenAudio4.tts({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.qwenImage3p5.edit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/qwen-image-3.5/edit</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/qwen-image-3.5/edit)

```typescript
const res = await wavespeed.api.v3.alibaba.qwenImage3p5.edit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.qwenImage3p5.textToImage</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/qwen-image-3.5/text-to-image</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/qwen-image-3.5/text-to-image)

```typescript
const res = await wavespeed.api.v3.alibaba.qwenImage3p5.textToImage({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.wan2p7.videoEdit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/wan-2.7/video-edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/wan-2.7/video-edit)

```typescript
const res = await wavespeed.api.v3.alibaba.wan2p7.videoEdit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.wan3p0.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/wan-3.0/image-to-video)

```typescript
const res = await wavespeed.api.v3.alibaba.wan3p0.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.wan3p0.imageToVideoSpicy</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0/image-to-video-spicy</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/wan-3.0/image-to-video-spicy)

```typescript
const res = await wavespeed.api.v3.alibaba.wan3p0.imageToVideoSpicy({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.wan3p0.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/wan-3.0/reference-to-video)

```typescript
const res = await wavespeed.api.v3.alibaba.wan3p0.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.wan3p0.textToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0/text-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/wan-3.0/text-to-video)

```typescript
const res = await wavespeed.api.v3.alibaba.wan3p0.textToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.wan3p0.videoEdit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0/video-edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/wan-3.0/video-edit)

```typescript
const res = await wavespeed.api.v3.alibaba.wan3p0.videoEdit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.wan3p0.videoExtend</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0/video-extend</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/wan-3.0/video-extend)

```typescript
const res = await wavespeed.api.v3.alibaba.wan3p0.videoExtend({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.wan3p0Prime.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0-prime/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/wan-3.0-prime/image-to-video)

```typescript
const res = await wavespeed.api.v3.alibaba.wan3p0Prime.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.wan3p0Prime.imageToVideoSpicy</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0-prime/image-to-video-spicy</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/wan-3.0-prime/image-to-video-spicy)

```typescript
const res = await wavespeed.api.v3.alibaba.wan3p0Prime.imageToVideoSpicy({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.wan3p0Prime.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0-prime/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/wan-3.0-prime/reference-to-video)

```typescript
const res = await wavespeed.api.v3.alibaba.wan3p0Prime.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.wan3p0Prime.textToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0-prime/text-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/wan-3.0-prime/text-to-video)

```typescript
const res = await wavespeed.api.v3.alibaba.wan3p0Prime.textToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.wan3p0Prime.videoEdit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0-prime/video-edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/wan-3.0-prime/video-edit)

```typescript
const res = await wavespeed.api.v3.alibaba.wan3p0Prime.videoEdit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.alibaba.wan3p0Prime.videoExtend</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0-prime/video-extend</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/alibaba/wan-3.0-prime/video-extend)

```typescript
const res = await wavespeed.api.v3.alibaba.wan3p0Prime.videoExtend({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

### blackForestLabs

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.blackForestLabs.flux3.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/black-forest-labs/flux-3/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/black-forest-labs/flux-3/image-to-video)

```typescript
const res = await wavespeed.api.v3.blackForestLabs.flux3.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.blackForestLabs.flux3.textToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/black-forest-labs/flux-3/text-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/black-forest-labs/flux-3/text-to-video)

```typescript
const res = await wavespeed.api.v3.blackForestLabs.flux3.textToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.blackForestLabs.flux3p1Image.edit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/black-forest-labs/flux-3.1-image/edit</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/black-forest-labs/flux-3.1-image/edit)

```typescript
const res = await wavespeed.api.v3.blackForestLabs.flux3p1Image.edit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.blackForestLabs.flux3p1Image.textToImage</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/black-forest-labs/flux-3.1-image/text-to-image</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/black-forest-labs/flux-3.1-image/text-to-image)

```typescript
const res = await wavespeed.api.v3.blackForestLabs.flux3p1Image.textToImage({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.blackForestLabs.flux3p1Video.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/black-forest-labs/flux-3.1-video/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/black-forest-labs/flux-3.1-video/image-to-video)

```typescript
const res = await wavespeed.api.v3.blackForestLabs.flux3p1Video.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.blackForestLabs.flux3p1Video.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/black-forest-labs/flux-3.1-video/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/black-forest-labs/flux-3.1-video/reference-to-video)

```typescript
const res = await wavespeed.api.v3.blackForestLabs.flux3p1Video.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.blackForestLabs.flux3p1Video.textToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/black-forest-labs/flux-3.1-video/text-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/black-forest-labs/flux-3.1-video/text-to-video)

```typescript
const res = await wavespeed.api.v3.blackForestLabs.flux3p1Video.textToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.blackForestLabs.flux3p1Video.videoEdit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/black-forest-labs/flux-3.1-video/video-edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/black-forest-labs/flux-3.1-video/video-edit)

```typescript
const res = await wavespeed.api.v3.blackForestLabs.flux3p1Video.videoEdit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

### bytedance

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedance2p0.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.0/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedance-2.0/image-to-video)

```typescript
const res = await wavespeed.api.v3.bytedance.seedance2p0.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedance2p0.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.0/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedance-2.0/reference-to-video)

```typescript
const res = await wavespeed.api.v3.bytedance.seedance2p0.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedance2p0.textToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.0/text-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedance-2.0/text-to-video)

```typescript
const res = await wavespeed.api.v3.bytedance.seedance2p0.textToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedance2p0.videoEdit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.0/video-edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedance-2.0/video-edit)

```typescript
const res = await wavespeed.api.v3.bytedance.seedance2p0.videoEdit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedance2p5.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.5/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedance-2.5/image-to-video)

```typescript
const res = await wavespeed.api.v3.bytedance.seedance2p5.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedance2p5.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.5/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedance-2.5/reference-to-video)

```typescript
const res = await wavespeed.api.v3.bytedance.seedance2p5.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedance2p5.textToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.5/text-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedance-2.5/text-to-video)

```typescript
const res = await wavespeed.api.v3.bytedance.seedance2p5.textToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedance2p5.videoEdit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.5/video-edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedance-2.5/video-edit)

```typescript
const res = await wavespeed.api.v3.bytedance.seedance2p5.videoEdit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedance2p5Flash.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.5-flash/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedance-2.5-flash/image-to-video)

```typescript
const res = await wavespeed.api.v3.bytedance.seedance2p5Flash.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedance2p5Flash.imageToVideoSpicy</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.5-flash/image-to-video-spicy</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedance-2.5-flash/image-to-video-spicy)

```typescript
const res = await wavespeed.api.v3.bytedance.seedance2p5Flash.imageToVideoSpicy({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedance2p5Flash.imageToVideoTurbo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.5-flash/image-to-video-turbo</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedance-2.5-flash/image-to-video-turbo)

```typescript
const res = await wavespeed.api.v3.bytedance.seedance2p5Flash.imageToVideoTurbo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedance2p5Flash.motionControl</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.5-flash/motion-control</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedance-2.5-flash/motion-control)

```typescript
const res = await wavespeed.api.v3.bytedance.seedance2p5Flash.motionControl({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedance2p5Flash.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.5-flash/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedance-2.5-flash/reference-to-video)

```typescript
const res = await wavespeed.api.v3.bytedance.seedance2p5Flash.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedance2p6.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.6/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedance-2.6/image-to-video)

```typescript
const res = await wavespeed.api.v3.bytedance.seedance2p6.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedance2p6.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.6/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedance-2.6/reference-to-video)

```typescript
const res = await wavespeed.api.v3.bytedance.seedance2p6.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedance2p6.textToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.6/text-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedance-2.6/text-to-video)

```typescript
const res = await wavespeed.api.v3.bytedance.seedance2p6.textToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedance2p6.videoEdit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.6/video-edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedance-2.6/video-edit)

```typescript
const res = await wavespeed.api.v3.bytedance.seedance2p6.videoEdit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedance2p6.videoExtend</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.6/video-extend</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedance-2.6/video-extend)

```typescript
const res = await wavespeed.api.v3.bytedance.seedance2p6.videoExtend({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedance2p6Flash.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.6-flash/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedance-2.6-flash/image-to-video)

```typescript
const res = await wavespeed.api.v3.bytedance.seedance2p6Flash.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedance2p6Flash.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.6-flash/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedance-2.6-flash/reference-to-video)

```typescript
const res = await wavespeed.api.v3.bytedance.seedance2p6Flash.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedance2p6Flash.textToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.6-flash/text-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedance-2.6-flash/text-to-video)

```typescript
const res = await wavespeed.api.v3.bytedance.seedance2p6Flash.textToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedance2p6Flash.videoEdit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.6-flash/video-edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedance-2.6-flash/video-edit)

```typescript
const res = await wavespeed.api.v3.bytedance.seedance2p6Flash.videoEdit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedance2p6Flash.videoExtend</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.6-flash/video-extend</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedance-2.6-flash/video-extend)

```typescript
const res = await wavespeed.api.v3.bytedance.seedance2p6Flash.videoExtend({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedreamV5p5</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedream-v5.5</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedream-v5.5)

```typescript
const res = await wavespeed.api.v3.bytedance.seedreamV5p5({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedreamV5p5.edit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedream-v5.5/edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedream-v5.5/edit)

The `resolution` defaults to `1k`. Each edit has a base price of $0.020 at `1k` or `1.5k`, $0.035 at `2k`, or $0.079 at `3k`. Each input image adds $0.008.

```typescript
const res = await wavespeed.api.v3.bytedance.seedreamV5p5.edit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.bytedance.seedreamV5p5.layerDecomposition</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/bytedance/seedream-v5.5/layer-decomposition</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/bytedance/seedream-v5.5/layer-decomposition)

```typescript
const res = await wavespeed.api.v3.bytedance.seedreamV5p5.layerDecomposition({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

### elevenlabs

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.elevenlabs.elevenV4</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/elevenlabs/eleven-v4</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/elevenlabs/eleven-v4)

```typescript
const res = await wavespeed.api.v3.elevenlabs.elevenV4({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.elevenlabs.elevenV4Turbo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/elevenlabs/eleven-v4-turbo</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/elevenlabs/eleven-v4-turbo)

```typescript
const res = await wavespeed.api.v3.elevenlabs.elevenV4Turbo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.elevenlabs.music</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/elevenlabs/music</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/elevenlabs/music)

```typescript
const res = await wavespeed.api.v3.elevenlabs.music({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.elevenlabs.musicV2</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/elevenlabs/music-v2</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/elevenlabs/music-v2)

```typescript
const res = await wavespeed.api.v3.elevenlabs.musicV2({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.elevenlabs.scribeV3</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/elevenlabs/scribe-v3</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/elevenlabs/scribe-v3)

```typescript
const res = await wavespeed.api.v3.elevenlabs.scribeV3({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

### google

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.google.gemini3p8Flash.textToSpeech</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/google/gemini-3.8-flash/text-to-speech</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/google/gemini-3.8-flash/text-to-speech)

```typescript
const res = await wavespeed.api.v3.google.gemini3p8Flash.textToSpeech({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.google.geminiOmni1p1Flash.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/google/gemini-omni-1.1-flash/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/google/gemini-omni-1.1-flash/image-to-video)

```typescript
const res = await wavespeed.api.v3.google.geminiOmni1p1Flash.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.google.geminiOmni1p1Flash.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/google/gemini-omni-1.1-flash/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/google/gemini-omni-1.1-flash/reference-to-video)

```typescript
const res = await wavespeed.api.v3.google.geminiOmni1p1Flash.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.google.geminiOmni1p1Flash.textToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/google/gemini-omni-1.1-flash/text-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/google/gemini-omni-1.1-flash/text-to-video)

```typescript
const res = await wavespeed.api.v3.google.geminiOmni1p1Flash.textToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.google.geminiOmni1p1Flash.videoEdit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/google/gemini-omni-1.1-flash/video-edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/google/gemini-omni-1.1-flash/video-edit)

```typescript
const res = await wavespeed.api.v3.google.geminiOmni1p1Flash.videoEdit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.google.geminiOmni1p2Flash.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/google/gemini-omni-1.2-flash/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/google/gemini-omni-1.2-flash/reference-to-video)

```typescript
const res = await wavespeed.api.v3.google.geminiOmni1p2Flash.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.google.geminiOmni1p2Flash.textToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/google/gemini-omni-1.2-flash/text-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/google/gemini-omni-1.2-flash/text-to-video)

```typescript
const res = await wavespeed.api.v3.google.geminiOmni1p2Flash.textToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.google.geminiOmni1p2Flash.videoEdit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/google/gemini-omni-1.2-flash/video-edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/google/gemini-omni-1.2-flash/video-edit)

```typescript
const res = await wavespeed.api.v3.google.geminiOmni1p2Flash.videoEdit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.google.lyria3Pro.music</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/google/lyria-3-pro/music</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/google/lyria-3-pro/music)

```typescript
const res = await wavespeed.api.v3.google.lyria3Pro.music({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.google.lyria3p5.music</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/google/lyria-3.5/music</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/google/lyria-3.5/music)

```typescript
const res = await wavespeed.api.v3.google.lyria3p5.music({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.google.lyria4.music</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/google/lyria-4/music</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/google/lyria-4/music)

```typescript
const res = await wavespeed.api.v3.google.lyria4.music({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.google.nanoBanana2p1.edit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/google/nano-banana-2.1/edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/google/nano-banana-2.1/edit)

```typescript
const res = await wavespeed.api.v3.google.nanoBanana2p1.edit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.google.nanoBanana2p1.textToImage</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/google/nano-banana-2.1/text-to-image</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/google/nano-banana-2.1/text-to-image)

```typescript
const res = await wavespeed.api.v3.google.nanoBanana2p1.textToImage({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.google.nanoBanana3.edit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/google/nano-banana-3/edit</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/google/nano-banana-3/edit)

```typescript
const res = await wavespeed.api.v3.google.nanoBanana3.edit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.google.nanoBanana3.layerDecomposition</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/google/nano-banana-3/layer-decomposition</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/google/nano-banana-3/layer-decomposition)

```typescript
const res = await wavespeed.api.v3.google.nanoBanana3.layerDecomposition({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.google.nanoBanana3.textToImage</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/google/nano-banana-3/text-to-image</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/google/nano-banana-3/text-to-image)

```typescript
const res = await wavespeed.api.v3.google.nanoBanana3.textToImage({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.google.nanoBanana3.textToVector</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/google/nano-banana-3/text-to-vector</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/google/nano-banana-3/text-to-vector)

```typescript
const res = await wavespeed.api.v3.google.nanoBanana3.textToVector({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.google.nanoBanana3.upscale</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/google/nano-banana-3/upscale</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/google/nano-banana-3/upscale)

```typescript
const res = await wavespeed.api.v3.google.nanoBanana3.upscale({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

### heygen

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.heygen.video1p0.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/heygen/video-1.0/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/heygen/video-1.0/image-to-video)

```typescript
const res = await wavespeed.api.v3.heygen.video1p0.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.heygen.video1p0.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/heygen/video-1.0/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/heygen/video-1.0/reference-to-video)

```typescript
const res = await wavespeed.api.v3.heygen.video1p0.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.heygen.video1p0.textToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/heygen/video-1.0/text-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/heygen/video-1.0/text-to-video)

```typescript
const res = await wavespeed.api.v3.heygen.video1p0.textToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.heygen.voice</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/heygen/voice</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/heygen/voice)

```typescript
const res = await wavespeed.api.v3.heygen.voice({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.heygen.voice.turbo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/heygen/voice/turbo</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/heygen/voice/turbo)

```typescript
const res = await wavespeed.api.v3.heygen.voice.turbo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

### kwaivgi

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.kwaivgi.klingImageV4p0.edit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-image-v4.0/edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/kwaivgi/kling-image-v4.0/edit)

```typescript
const res = await wavespeed.api.v3.kwaivgi.klingImageV4p0.edit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.kwaivgi.klingImageV4p0.imageSet</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-image-v4.0/image-set</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/kwaivgi/kling-image-v4.0/image-set)

```typescript
const res = await wavespeed.api.v3.kwaivgi.klingImageV4p0.imageSet({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.kwaivgi.klingImageV4p0.longImage</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-image-v4.0/long-image</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/kwaivgi/kling-image-v4.0/long-image)

```typescript
const res = await wavespeed.api.v3.kwaivgi.klingImageV4p0.longImage({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.kwaivgi.klingImageV4p0.textToImage</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-image-v4.0/text-to-image</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/kwaivgi/kling-image-v4.0/text-to-image)

```typescript
const res = await wavespeed.api.v3.kwaivgi.klingImageV4p0.textToImage({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.kwaivgi.klingV4p0.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-v4.0/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/kwaivgi/kling-v4.0/image-to-video)

```typescript
const res = await wavespeed.api.v3.kwaivgi.klingV4p0.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.kwaivgi.klingV4p0.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-v4.0/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/kwaivgi/kling-v4.0/reference-to-video)

```typescript
const res = await wavespeed.api.v3.kwaivgi.klingV4p0.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.kwaivgi.klingV4p0.textToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-v4.0/text-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/kwaivgi/kling-v4.0/text-to-video)

```typescript
const res = await wavespeed.api.v3.kwaivgi.klingV4p0.textToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.kwaivgi.klingV4p0.videoEdit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-v4.0/video-edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/kwaivgi/kling-v4.0/video-edit)

```typescript
const res = await wavespeed.api.v3.kwaivgi.klingV4p0.videoEdit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.kwaivgi.klingV4p0.videoExtend</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-v4.0/video-extend</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/kwaivgi/kling-v4.0/video-extend)

```typescript
const res = await wavespeed.api.v3.kwaivgi.klingV4p0.videoExtend({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.kwaivgi.klingV4p0Flash.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-v4.0-flash/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/kwaivgi/kling-v4.0-flash/image-to-video)

```typescript
const res = await wavespeed.api.v3.kwaivgi.klingV4p0Flash.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.kwaivgi.klingV4p0Flash.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-v4.0-flash/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/kwaivgi/kling-v4.0-flash/reference-to-video)

```typescript
const res = await wavespeed.api.v3.kwaivgi.klingV4p0Flash.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.kwaivgi.klingV4p0Flash.textToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-v4.0-flash/text-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/kwaivgi/kling-v4.0-flash/text-to-video)

```typescript
const res = await wavespeed.api.v3.kwaivgi.klingV4p0Flash.textToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.kwaivgi.klingV4p0Flash.videoEdit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-v4.0-flash/video-edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/kwaivgi/kling-v4.0-flash/video-edit)

```typescript
const res = await wavespeed.api.v3.kwaivgi.klingV4p0Flash.videoEdit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.kwaivgi.klingVideoO3Pro.videoEdit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-video-o3-pro/video-edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/kwaivgi/kling-video-o3-pro/video-edit)

```typescript
const res = await wavespeed.api.v3.kwaivgi.klingVideoO3Pro.videoEdit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

### meta

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.meta.museImage2.textToImage</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/meta/muse-image-2/text-to-image</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/meta/muse-image-2/text-to-image)

```typescript
const res = await wavespeed.api.v3.meta.museImage2.textToImage({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.meta.museVideo2.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/meta/muse-video-2/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/meta/muse-video-2/reference-to-video)

```typescript
const res = await wavespeed.api.v3.meta.museVideo2.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.meta.museVideo2.textToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/meta/muse-video-2/text-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/meta/muse-video-2/text-to-video)

```typescript
const res = await wavespeed.api.v3.meta.museVideo2.textToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.meta.museVideo2.videoEdit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/meta/muse-video-2/video-edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/meta/muse-video-2/video-edit)

```typescript
const res = await wavespeed.api.v3.meta.museVideo2.videoEdit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

### microsoft

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.microsoft.maiImage2p7.edit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/microsoft/mai-image-2.7/edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/microsoft/mai-image-2.7/edit)

```typescript
const res = await wavespeed.api.v3.microsoft.maiImage2p7.edit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.microsoft.maiImage2p7.textToImage</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/microsoft/mai-image-2.7/text-to-image</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/microsoft/mai-image-2.7/text-to-image)

```typescript
const res = await wavespeed.api.v3.microsoft.maiImage2p7.textToImage({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.microsoft.maiImage2p7Flash.edit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/microsoft/mai-image-2.7-flash/edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/microsoft/mai-image-2.7-flash/edit)

```typescript
const res = await wavespeed.api.v3.microsoft.maiImage2p7Flash.edit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.microsoft.maiImage2p7Flash.textToImage</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/microsoft/mai-image-2.7-flash/text-to-image</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/microsoft/mai-image-2.7-flash/text-to-image)

```typescript
const res = await wavespeed.api.v3.microsoft.maiImage2p7Flash.textToImage({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

### minimax

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.minimax.h3.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/minimax/h3/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/minimax/h3/image-to-video)

```typescript
const res = await wavespeed.api.v3.minimax.h3.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.minimax.h3.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/minimax/h3/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/minimax/h3/reference-to-video)

```typescript
const res = await wavespeed.api.v3.minimax.h3.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.minimax.h3.textToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/minimax/h3/text-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/minimax/h3/text-to-video)

```typescript
const res = await wavespeed.api.v3.minimax.h3.textToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.minimax.h3Highspeed.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/minimax/h3-highspeed/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/minimax/h3-highspeed/image-to-video)

```typescript
const res = await wavespeed.api.v3.minimax.h3Highspeed.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.minimax.h3Highspeed.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/minimax/h3-highspeed/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/minimax/h3-highspeed/reference-to-video)

```typescript
const res = await wavespeed.api.v3.minimax.h3Highspeed.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.minimax.h3Highspeed.textToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/minimax/h3-highspeed/text-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/minimax/h3-highspeed/text-to-video)

```typescript
const res = await wavespeed.api.v3.minimax.h3Highspeed.textToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.minimax.h3Lite.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/minimax/h3-lite/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/minimax/h3-lite/image-to-video)

```typescript
const res = await wavespeed.api.v3.minimax.h3Lite.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.minimax.h3Lite.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/minimax/h3-lite/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/minimax/h3-lite/reference-to-video)

```typescript
const res = await wavespeed.api.v3.minimax.h3Lite.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.minimax.h3Lite.textToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/minimax/h3-lite/text-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/minimax/h3-lite/text-to-video)

```typescript
const res = await wavespeed.api.v3.minimax.h3Lite.textToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

### murekaAi

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.murekaAi.murekaV9.generateBgm</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/mureka-ai/mureka-v9/generate-bgm</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/mureka-ai/mureka-v9/generate-bgm)

```typescript
const res = await wavespeed.api.v3.murekaAi.murekaV9.generateBgm({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.murekaAi.murekaV9.generateSong</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/mureka-ai/mureka-v9/generate-song</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/mureka-ai/mureka-v9/generate-song)

```typescript
const res = await wavespeed.api.v3.murekaAi.murekaV9.generateSong({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.murekaAi.murekaV9p5.generateBgm</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/mureka-ai/mureka-v9.5/generate-bgm</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/mureka-ai/mureka-v9.5/generate-bgm)

```typescript
const res = await wavespeed.api.v3.murekaAi.murekaV9p5.generateBgm({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.murekaAi.murekaV9p5.generateSong</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/mureka-ai/mureka-v9.5/generate-song</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/mureka-ai/mureka-v9.5/generate-song)

```typescript
const res = await wavespeed.api.v3.murekaAi.murekaV9p5.generateSong({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.murekaAi.murekaV9p5.promptToSong</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/mureka-ai/mureka-v9.5/prompt-to-song</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/mureka-ai/mureka-v9.5/prompt-to-song)

```typescript
const res = await wavespeed.api.v3.murekaAi.murekaV9p5.promptToSong({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.murekaAi.murekaV9p6.generateBgm</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/mureka-ai/mureka-v9.6/generate-bgm</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/mureka-ai/mureka-v9.6/generate-bgm)

```typescript
const res = await wavespeed.api.v3.murekaAi.murekaV9p6.generateBgm({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.murekaAi.murekaV9p6.generateSong</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/mureka-ai/mureka-v9.6/generate-song</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://wavespeed.ai/models/mureka-ai/mureka-v9.6/generate-song)

```typescript
const res = await wavespeed.api.v3.murekaAi.murekaV9p6.generateSong({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

### openai

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.openai.gptImage2.edit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/openai/gpt-image-2/edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/openai/gpt-image-2/edit)

```typescript
const res = await wavespeed.api.v3.openai.gptImage2.edit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.openai.gptImage2.textToImage</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/openai/gpt-image-2/text-to-image</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/openai/gpt-image-2/text-to-image)

```typescript
const res = await wavespeed.api.v3.openai.gptImage2.textToImage({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.openai.gptImage2p5Flare.edit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/openai/gpt-image-2.5-flare/edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/openai/gpt-image-2.5-flare/edit)

The optional `background` defaults to `opaque`. Use `auto` to let the model choose or `transparent` for a transparent PNG regardless of `output_format`. All three options have the same price.

```typescript
const res = await wavespeed.api.v3.openai.gptImage2p5Flare.edit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.openai.gptImage2p5Flare.textToImage</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/openai/gpt-image-2.5-flare/text-to-image</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/openai/gpt-image-2.5-flare/text-to-image)

The optional `background` defaults to `opaque`. Use `auto` to let the model choose or `transparent` for a transparent PNG regardless of `output_format`. All three options have the same price.

```typescript
const res = await wavespeed.api.v3.openai.gptImage2p5Flare.textToImage({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.openai.gptImage2p5Sunburst.edit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/openai/gpt-image-2.5-sunburst/edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/openai/gpt-image-2.5-sunburst/edit)

The optional `background` defaults to `opaque`. Use `auto` to let the model choose or `transparent` for a transparent PNG regardless of `output_format`. All three options have the same price.

```typescript
const res = await wavespeed.api.v3.openai.gptImage2p5Sunburst.edit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.openai.gptImage2p5Sunburst.textToImage</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/openai/gpt-image-2.5-sunburst/text-to-image</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/openai/gpt-image-2.5-sunburst/text-to-image)

The optional `background` defaults to `opaque`. Use `auto` to let the model choose or `transparent` for a transparent PNG regardless of `output_format`. All three options have the same price.

```typescript
const res = await wavespeed.api.v3.openai.gptImage2p5Sunburst.textToImage({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.openai.gptImage2p6Flare.edit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/openai/gpt-image-2.6-flare/edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/openai/gpt-image-2.6-flare/edit)

The optional `background` defaults to `opaque`. Use `auto` to let the model choose or `transparent` for a transparent PNG regardless of `output_format`. All three options have the same price.

```typescript
const res = await wavespeed.api.v3.openai.gptImage2p6Flare.edit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.openai.gptImage2p6Flare.textToImage</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/openai/gpt-image-2.6-flare/text-to-image</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/openai/gpt-image-2.6-flare/text-to-image)

The optional `background` defaults to `opaque`. Use `auto` to let the model choose or `transparent` for a transparent PNG regardless of `output_format`. All three options have the same price.

```typescript
const res = await wavespeed.api.v3.openai.gptImage2p6Flare.textToImage({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.openai.gptImage2p6Sunburst.edit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/openai/gpt-image-2.6-sunburst/edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/openai/gpt-image-2.6-sunburst/edit)

The optional `background` defaults to `opaque`. Use `auto` to let the model choose or `transparent` for a transparent PNG regardless of `output_format`. All three options have the same price.

```typescript
const res = await wavespeed.api.v3.openai.gptImage2p6Sunburst.edit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.openai.gptImage2p6Sunburst.textToImage</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/openai/gpt-image-2.6-sunburst/text-to-image</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/openai/gpt-image-2.6-sunburst/text-to-image)

The optional `background` defaults to `opaque`. Use `auto` to let the model choose or `transparent` for a transparent PNG regardless of `output_format`. All three options have the same price.

```typescript
const res = await wavespeed.api.v3.openai.gptImage2p6Sunburst.textToImage({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

### pixverse

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.pixverse.pixverseV7.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/pixverse/pixverse-v7/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/pixverse/pixverse-v7/image-to-video)

```typescript
const res = await wavespeed.api.v3.pixverse.pixverseV7.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.pixverse.pixverseV7.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/pixverse/pixverse-v7/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/pixverse/pixverse-v7/reference-to-video)

```typescript
const res = await wavespeed.api.v3.pixverse.pixverseV7.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.pixverse.pixverseV7.textToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/pixverse/pixverse-v7/text-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/pixverse/pixverse-v7/text-to-video)

```typescript
const res = await wavespeed.api.v3.pixverse.pixverseV7.textToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

### predictions

<details>
<summary><code>GET</code> <b><code>wavespeed.api.v3.predictions.result</code></b></summary>

<code>GET https://api.wavespeed.ai/api/v3/predictions/{id}/result</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/docs/get-result)

```typescript
const prediction = await wavespeed.api.v3.predictions.result("prediction_id");
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

### prunaAi

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.prunaAi.pVideo2Pro.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/pruna-ai/p-video-2-pro/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/pruna-ai/p-video-2-pro/image-to-video)

```typescript
const res = await wavespeed.api.v3.prunaAi.pVideo2Pro.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

### runwayml

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.runwayml.aleph2</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/runwayml/aleph-2</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/runwayml/aleph-2)

```typescript
const res = await wavespeed.api.v3.runwayml.aleph2({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

### sandAi

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.sandAi.magi2.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/sand-ai/magi-2/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/sand-ai/magi-2/image-to-video)

```typescript
const res = await wavespeed.api.v3.sandAi.magi2.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.sandAi.magi2.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/sand-ai/magi-2/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/sand-ai/magi-2/reference-to-video)

```typescript
const res = await wavespeed.api.v3.sandAi.magi2.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.sandAi.magi2.textToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/sand-ai/magi-2/text-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/sand-ai/magi-2/text-to-video)

```typescript
const res = await wavespeed.api.v3.sandAi.magi2.textToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

### skyworkAi

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.skyworkAi.skyreelsV4.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/skywork-ai/skyreels-v4/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/skywork-ai/skyreels-v4/image-to-video)

```typescript
const res = await wavespeed.api.v3.skyworkAi.skyreelsV4.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.skyworkAi.skyreelsV4.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/skywork-ai/skyreels-v4/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/skywork-ai/skyreels-v4/reference-to-video)

```typescript
const res = await wavespeed.api.v3.skyworkAi.skyreelsV4.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.skyworkAi.skyreelsV4.textToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/skywork-ai/skyreels-v4/text-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/skywork-ai/skyreels-v4/text-to-video)

```typescript
const res = await wavespeed.api.v3.skyworkAi.skyreelsV4.textToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

### wavespeedAi

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.wavespeedAi.minimaxH3.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/wavespeed-ai/minimax-h3/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/wavespeed-ai/minimax-h3/image-to-video)

```typescript
const res = await wavespeed.api.v3.wavespeedAi.minimaxH3.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.wavespeedAi.minimaxH3.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/wavespeed-ai/minimax-h3/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/wavespeed-ai/minimax-h3/reference-to-video)

```typescript
const res = await wavespeed.api.v3.wavespeedAi.minimaxH3.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.wavespeedAi.minimaxH3.textToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/wavespeed-ai/minimax-h3/text-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/wavespeed-ai/minimax-h3/text-to-video)

```typescript
const res = await wavespeed.api.v3.wavespeedAi.minimaxH3.textToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.wavespeedAi.minimaxH3.videoEdit</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/wavespeed-ai/minimax-h3/video-edit</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/wavespeed-ai/minimax-h3/video-edit)

```typescript
const res = await wavespeed.api.v3.wavespeedAi.minimaxH3.videoEdit({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.wavespeedAi.minimaxH3Singularity.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/wavespeed-ai/minimax-h3-singularity/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/wavespeed-ai/minimax-h3-singularity/image-to-video)

```typescript
const res = await wavespeed.api.v3.wavespeedAi.minimaxH3Singularity.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.wavespeedAi.minimaxH3Singularity.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/wavespeed-ai/minimax-h3-singularity/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/wavespeed-ai/minimax-h3-singularity/reference-to-video)

```typescript
const res = await wavespeed.api.v3.wavespeedAi.minimaxH3Singularity.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

### xAi

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.xAi.grokImagineImageV2p0.textToImage</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/x-ai/grok-imagine-image-v2.0/text-to-image</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/x-ai/grok-imagine-image-v2.0/text-to-image)

```typescript
const res = await wavespeed.api.v3.xAi.grokImagineImageV2p0.textToImage({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.xAi.grokImagineVideoV1p5.imageToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/x-ai/grok-imagine-video-v1.5/image-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/x-ai/grok-imagine-video-v1.5/image-to-video)

```typescript
const res = await wavespeed.api.v3.xAi.grokImagineVideoV1p5.imageToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

<details>
<summary><code>POST</code> <b><code>wavespeed.api.v3.xAi.grokImagineVideoV1p5.referenceToVideo</code></b></summary>

<code>POST https://api.wavespeed.ai/api/v3/x-ai/grok-imagine-video-v1.5/reference-to-video</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://wavespeed.ai/models/x-ai/grok-imagine-video-v1.5/reference-to-video)

```typescript
const res = await wavespeed.api.v3.xAi.grokImagineVideoV1p5.referenceToVideo({ /* ... */ });
```

Source: [`packages/provider/wavespeed/src/wavespeed.ts`](src/wavespeed.ts)

</details>

Part of the [apicity](https://github.com/justintanner/apicity) monorepo.

## License

MIT — see [LICENSE](LICENSE).
