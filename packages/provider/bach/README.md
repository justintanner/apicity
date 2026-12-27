# @apicity/bach

[![npm](https://img.shields.io/npm/v/@apicity/bach?color=cb0000)](https://www.npmjs.com/package/@apicity/bach)
[![dependencies](https://img.shields.io/badge/dependencies-1-blue)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue?logo=typescript&logoColor=white)](tsconfig.json)
[![docs](https://img.shields.io/badge/docs-bach.art-blue)](https://www.bach.art/docs)

Bach (Video Rebirth) video generation API provider.

Bach is the video model of Video Rebirth, which serves it at bach.art; the leaderboards list it as "Bach 1.0 Pro (Video Rebirth)". `api.vdr.video.v2.retrieve(taskId)` reads one video task until `data.status` is `TASK_SUCCEEDED`, when `data.video_url` holds the video, or `TASK_FAILED`, when `data.message` says why; `TASK_PENDING` and `TASK_PROCESSING` are still waiting. A finished task states its billed seconds in `data.usage.video_output` (0 on failure). The query is free, so after a timeout query the same id again. The call that creates a task is not wrapped yet. The key starts with `sk-bach-` and goes in `Authorization: Bearer`; Bach's older Access Key and Secret Key pairs, which sign a token, are not supported. Errors answer `{ code, message, data }` and reject with `BachError`, which keeps the HTTP status, the body and that `code` (1200 for an unknown task, 1100 for a rejected key).

Runtime dependencies:

- `zod@^4.6.6` — reserved for request schemas; the task query takes only a path parameter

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

1 endpoint across 1 group. Each method mirrors an upstream URL path.

### vdr

<details>
<summary><code>GET</code> <b><code>bach.api.vdr.video.v2.retrieve</code></b></summary>

<code>GET https://api-gen-na.bach.art/api/vdr/video/v2/{taskId}</code>

Cost tier: <code>cheap</code>

[Upstream docs ↗](https://www.bach.art/api/docs/query_task)

```typescript
const task = await bach.api.vdr.video.v2.retrieve("task_id");
```

Source: [`packages/provider/bach/src/bach.ts`](src/bach.ts)

</details>

Part of the [apicity](https://github.com/justintanner/apicity) monorepo.

## License

MIT — see [LICENSE](LICENSE).
