# @apicity/bach

[![npm](https://img.shields.io/npm/v/@apicity/bach?color=cb0000)](https://www.npmjs.com/package/@apicity/bach)
[![dependencies](https://img.shields.io/badge/dependencies-1-blue)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue?logo=typescript&logoColor=white)](tsconfig.json)
[![docs](https://img.shields.io/badge/docs-bach.art-blue)](https://www.bach.art/docs)

Bach (Video Rebirth) video generation API provider.

Bach is the video model of Video Rebirth, which serves it at bach.art; the leaderboards list it as "Bach 1.0 Pro (Video Rebirth)". `api.vdr.video.v2` creates an asynchronous video generation task (`t2v`, `i2v`, `r2v`, or `r2v` with `task_mode: "edit"`) and answers with `data.task_id`; `api.vdr.video.v2.retrieve(taskId)` reads that task for free until `data.status` is `TASK_SUCCEEDED`, when `data.video_url` holds the video, or `TASK_FAILED`, when `data.message` says why (`TASK_PENDING` and `TASK_PROCESSING` are still waiting). A finished task states its billed output seconds in `data.usage.video_output` (0 on failure). Generated and reference video seconds bill by output resolution: 480p $0.03/s, 1080p $0.12/s, 4k $0.24/s across `Bach-1.0-Pro`, `Bach-1.0-Pro-Ads` and `Bach-1.0-Pro-Film`. Reference images and audio are free. At 480p, the recorded 5-second text-to-video task (`t2v`) cost $0.15. The 4-second reference-to-video task (`r2v`) cost $0.12 with one image in `input.reference_inputs`, named `@Image1` in the prompt. After a timeout, query the same id again to avoid paying for a second task. `api.vdr.batchUpload.commit` uploads reference images, videos and audio for free and answers with `data.batch_id`. Send public URLs or Base64 data as `{ upload_type, images }`, and local files as `{ files }` (a `File`, or a `Blob` with a media `type`), with `items` for a list of URLs or Base64 data in the same batch. Raise `timeout` for large files. `api.vdr.batchUpload.status(batchId)` reads the batch for free until `data.status` is `TASK_SUCCEEDED`. That means finished, not that every file was uploaded: each item of `data.results` has its own `status`, with an `image_url` good for 30 days or an `error_message`. Match results by `index`, because their order varies. Give each URL or Base64 asset its own `image_name` or none: a repeated name replaces the earlier file, and its link can go on serving the old one. The key starts with `sk-bach-` and goes in `Authorization: Bearer`; Bach's older Access Key and Secret Key pairs, which sign a token, are not supported. Errors answer `{ code, message, data? }` and reject with `BachError`, which keeps the HTTP status, the body and that `code` (1000 for invalid input, 1200 for an unknown task or batch, 1100 for a rejected key).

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

4 endpoints across 1 group. Each method mirrors an upstream URL path.

### vdr

<details>
<summary><code>POST</code> <b><code>bach.api.vdr.batchUpload.commit</code></b></summary>

<code>POST https://api-gen-na.bach.art/api/vdr/batch-upload/commit</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://www.bach.art/api/docs/upload_references)

```typescript
const batch = await bach.api.vdr.batchUpload.commit({
  upload_type: "url",
  images: [{ image_data: "https://example.com/first.png" }],
});
```

Source: [`packages/provider/bach/src/bach.ts`](src/bach.ts)

</details>

<details>
<summary><code>GET</code> <b><code>bach.api.vdr.batchUpload.status</code></b></summary>

<code>GET https://api-gen-na.bach.art/api/vdr/batch-upload/status/{batchId}</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://www.bach.art/api/docs/upload_references)

```typescript
// Upload an image, wait for its link, then make a video from it.
const { data: batch } = await bach.api.vdr.batchUpload.commit({
  upload_type: "url",
  images: [{ image_data: "https://example.com/first.png" }],
});
let upload = await bach.api.vdr.batchUpload.status(batch.batch_id);
while (upload.data.status !== "TASK_SUCCEEDED") {
  await new Promise((resolve) => setTimeout(resolve, 3000));
  upload = await bach.api.vdr.batchUpload.status(batch.batch_id);
}
// The batch is finished, but each file has its own status.
const file = upload.data.results?.find((result) => result.index === 0);
if (!file?.image_url) throw new Error(file?.error_message);
const created = await bach.api.vdr.video.v2({
  input: {
    task: "i2v",
    prompt: "The camera slowly pushes in.",
    resolution: "480p",
    image_url: file.image_url,
  },
});
```

Source: [`packages/provider/bach/src/bach.ts`](src/bach.ts)

</details>

<details>
<summary><code>POST</code> <b><code>bach.api.vdr.video.v2</code></b></summary>

<code>POST https://api-gen-na.bach.art/api/vdr/video/v2</code>

Cost tier: <code>prohibitive</code>

[Upstream docs ↗](https://www.bach.art/api/docs/create_task)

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
