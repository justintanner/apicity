# @apicity/flow2api

[![npm](https://img.shields.io/npm/v/@apicity/flow2api?color=cb0000)](https://www.npmjs.com/package/@apicity/flow2api)
[![dependencies](https://img.shields.io/badge/dependencies-1-blue)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue?logo=typescript&logoColor=white)](tsconfig.json)
[![docs](https://img.shields.io/badge/docs-github.com-blue)](https://github.com/justintanner/flow2api/blob/main/README.md)

Flow2API provider: the model catalog of a self-hosted Flow2API server, which serves Google Flow image and video models through Gemini- and OpenAI-style routes.

Flow2API is a self-hosted FastAPI server that pools Google Flow accounts and serves Flow image and video models through Gemini- and OpenAI-style routes. It has no shared host: `baseURL` names your server (default `http://localhost:8000`, upstream's default), and the apicity CLI reads it from `FLOW2API_BASE_URL`. `v1.models()` reads the server's model catalog for free. Every call sends the server's API key as `Authorization: Bearer`, and `Accept-Language: en` so error text comes back in English. Errors reject with `Flow2ApiError`, which keeps the HTTP status and the body: FastAPI's `{ detail }` (a string, or a 422 list of issues) or the Gemini-style `{ error: { code, message, status } }`. Generations are synchronous, so the default timeout is 25 minutes; Node's built-in `fetch` stops waiting for response headers after 300 s whatever the timeout, so a longer call needs a caller-supplied `fetch` with a more patient dispatcher.

Runtime dependencies:

- `zod@^4.6.6` — reserved for request schemas; the model catalog read takes no parameters

## Installation

```bash
npm install @apicity/flow2api
# or
pnpm add @apicity/flow2api
```

## Quick Start

```typescript
import { createFlow2Api } from "@apicity/flow2api";

const flow2api = createFlow2Api({
  apiKey: process.env.FLOW2API_API_KEY!,
  baseURL: process.env.FLOW2API_BASE_URL ?? "http://localhost:8000",
});
```

## API Reference

1 endpoint across 1 group. Each method mirrors an upstream URL path.

### models

<details>
<summary><code>GET</code> <b><code>flow2api.v1.models</code></b></summary>

<code>GET http://localhost:8000/v1/models</code>

Cost tier: <code>cheap</code>

[Upstream docs ↗](https://github.com/justintanner/flow2api/blob/main/src/api/routes.py)

```typescript
const res = await flow2api.v1.models();
```

Source: [`packages/provider/flow2api/src/flow2api.ts`](src/flow2api.ts)

</details>

Part of the [apicity](https://github.com/justintanner/apicity) monorepo.

## License

MIT — see [LICENSE](LICENSE).
