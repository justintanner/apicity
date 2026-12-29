# @apicity/bach

[![npm](https://img.shields.io/npm/v/@apicity/bach?color=cb0000)](https://www.npmjs.com/package/@apicity/bach)
[![dependencies](https://img.shields.io/badge/dependencies-1-blue)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue?logo=typescript&logoColor=white)](tsconfig.json)
[![docs](https://img.shields.io/badge/docs-bach.art-blue)](https://www.bach.art/docs)

Bach (Video Rebirth) video generation API provider.

Bach is the video model of Video Rebirth, which serves it at bach.art; the leaderboards list it as "Bach 1.0 Pro (Video Rebirth)". `api.vdr.video.v2` creates an asynchronous video generation task (`t2v`, `i2v`, `r2v`, or `r2v` with `task_mode: "edit"`) and answers with `data.task_id`; `api.vdr.video.v2.retrieve(taskId)` reads that task for free until `data.status` is `TASK_SUCCEEDED`, when `data.video_url` holds the video, or `TASK_FAILED`, when `data.message` says why (`TASK_PENDING` and `TASK_PROCESSING` are still waiting). A finished task states its billed output seconds in `data.usage.video_output` (0 on failure). Generated and reference video seconds bill by output resolution: 480p $0.03/s, 1080p $0.12/s, 4k $0.24/s across `Bach-1.0-Pro`, `Bach-1.0-Pro-Ads` and `Bach-1.0-Pro-Film`. Reference images and audio are free. After a timeout, query the same task ID again to avoid paying twice. The key starts with `sk-bach-` and goes in `Authorization: Bearer`; Bach's older Access Key and Secret Key pairs, which sign a token, are not supported. Errors answer `{ code, message, data? }` and reject with `BachError`, which keeps the HTTP status, the body and that `code` (1000 for invalid input, 1200 for an unknown task, 1100 for a rejected key).

Runtime dependencies:

- `zod@^4.6.6` — request schemas attached to endpoint methods as `.schema`

## Installation

```bash
npm install @apicity/bach
# or
pnpm add @apicity/bach
```

## Quick Start

```typescript
import { createBach } from "@apicity/bach";

const bach = createBach({ apiKey: process.env.BACH_API_KEY! });
```

## API Reference

2 endpoints across 1 group. Each method mirrors an upstream URL path.

### vdr

<details>
<summary><code>POST</code> <b><code>bach.api.vdr.video.v2</code></b></summary>

<code>POST https://api-gen-na.bach.art/api/vdr/video/v2</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://www.bach.art/api/docs/create_task)

To edit a video, set `input.task` to `"r2v"` and `input.task_mode` to `"edit"`. Include one 5–16 s video in `input.reference_inputs` and refer to it as `@Video1` in the prompt. The source determines the output duration and aspect ratio. Bach bills both videos at the [output resolution’s rate](https://www.bach.art/api/docs/pricing). For a 5 s edit at 480p, `data.usage.video_output` reports 5 seconds and the 10 billed seconds cost $0.30.

```typescript
const created = await bach.api.vdr.video.v2({
  model_name: "Bach-1.0-Pro",
  input: {
    task: "i2v",
    prompt: "The cat slowly blinks.",
    duration: 5,
    resolution: "480p",
    image_url: "https://example.com/first.png",
  },
});
```

Source: [`packages/provider/bach/src/bach.ts`](src/bach.ts)

</details>

<details>
<summary><code>GET</code> <b><code>bach.api.vdr.video.v2.retrieve</code></b></summary>

<code>GET https://api-gen-na.bach.art/api/vdr/video/v2/{taskId}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://www.bach.art/api/docs/query_task)

```typescript
const task = await bach.api.vdr.video.v2.retrieve("task_id");
```

Source: [`packages/provider/bach/src/bach.ts`](src/bach.ts)

</details>

Part of the [apicity](https://github.com/justintanner/apicity) monorepo.

## License

MIT — see [LICENSE](LICENSE).
