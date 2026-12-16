# @apicity/firecrawl

[![npm](https://img.shields.io/npm/v/@apicity/firecrawl?color=cb0000)](https://www.npmjs.com/package/@apicity/firecrawl)
[![dependencies](https://img.shields.io/badge/dependencies-1-blue)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue?logo=typescript&logoColor=white)](tsconfig.json)
[![docs](https://img.shields.io/badge/docs-docs.firecrawl.dev-blue)](https://docs.firecrawl.dev/api-reference/introduction)

Firecrawl API provider: team credit usage.

Firecrawl team credits. `v2.team.creditUsage()` is free and reads the remaining and plan credits with the current billing period. Authentication uses `Authorization: Bearer`. Errors answer `{ success: false, error, code? }` and reject with `FirecrawlError`, which keeps the HTTP status, the upstream `code` and the body.

Runtime dependencies:

- `zod@^4.6.6` — reserved for request schemas; the credit usage read takes no parameters

## Installation

```bash
npm install @apicity/firecrawl
# or
pnpm add @apicity/firecrawl
```

## Quick Start

```typescript
import { createFirecrawl } from "@apicity/firecrawl";

const firecrawl = createFirecrawl({ apiKey: process.env.FIRECRAWL_API_KEY! });
```

## API Reference

1 endpoint across 1 group. Each method mirrors an upstream URL path.

### team

<details>
<summary><code>GET</code> <b><code>firecrawl.v2.team.creditUsage</code></b></summary>

<code>GET https://api.firecrawl.dev/v2/team/credit-usage</code>

Cost tier: <code>cheap</code>

[Upstream docs ↗](https://docs.firecrawl.dev/api-reference/endpoint/credit-usage)

```typescript
const res = await firecrawl.v2.team.creditUsage();
```

Source: [`packages/provider/firecrawl/src/firecrawl.ts`](src/firecrawl.ts)

</details>

Part of the [apicity](https://github.com/justintanner/apicity) monorepo.

## License

MIT — see [LICENSE](LICENSE).
