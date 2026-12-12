# @apicity/agnes

[![npm](https://img.shields.io/npm/v/@apicity/agnes?color=cb0000)](https://www.npmjs.com/package/@apicity/agnes)
[![dependencies](https://img.shields.io/badge/dependencies-1-blue)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue?logo=typescript&logoColor=white)](tsconfig.json)
[![docs](https://img.shields.io/badge/docs-wiki.agnes-ai.com-blue)](https://wiki.agnes-ai.com/en/docs/overview)

Agnes AI (Sapiens AI) video generation API provider.

Agnes AI (Sapiens AI) serves its video models asynchronously: a create call answers with a `video_id`, and `agnesapi` reads that task with the `model_name` it was created with until `status` is `completed`, when the top-level `url` holds the video, or `failed`. `queued` and `in_progress` are still pending. A query is free; a query timeout, a 429 or a 5xx does not fail the task, so query the same `video_id` again and never resubmit a paid create automatically. The query path has no `/v1` prefix. The key goes in `Authorization: Bearer`. Errors answer `{ error: { code, message, type } }` and reject with `AgnesError`, whose `code` is that envelope code (404 for an unknown task) and `type` its type (`AgnesAI_error` for a rejected key).

Runtime dependencies:

- `zod@^4.6.6` — request schemas attached to endpoint methods as `.schema`

## Installation

```bash
npm install @apicity/agnes
# or
pnpm add @apicity/agnes
```

## Quick Start

```typescript
import { createAgnes } from "@apicity/agnes";

const agnes = createAgnes({ apiKey: process.env.AGNES_AI_API_KEY! });
```

## API Reference

1 endpoint across 1 group. Each method mirrors an upstream URL path.

### agnesapi

<details>
<summary><code>GET</code> <b><code>agnes.agnesapi</code></b></summary>

<code>GET https://apihub.agnes-ai.com/agnesapi{query}</code>

Cost tier: <code>cheap</code>

[Upstream docs ↗](https://wiki.agnes-ai.com/en/docs/agnes-video-30-preview)

```typescript
const task = await agnes.agnesapi({
  video_id: "video_id",
  model_name: "agnes-video-3.0-preview",
});
```

Source: [`packages/provider/agnes/src/agnes.ts`](src/agnes.ts)

</details>

Part of the [apicity](https://github.com/justintanner/apicity) monorepo.

## License

MIT — see [LICENSE](LICENSE).
