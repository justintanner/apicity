# @apicity/firecrawl

[![npm](https://img.shields.io/npm/v/@apicity/firecrawl?color=cb0000)](https://www.npmjs.com/package/@apicity/firecrawl)
[![dependencies](https://img.shields.io/badge/dependencies-1-blue)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue?logo=typescript&logoColor=white)](tsconfig.json)
[![docs](https://img.shields.io/badge/docs-docs.firecrawl.dev-blue)](https://docs.firecrawl.dev/api-reference/introduction)

Firecrawl API provider: Alexandria data tools such as Hirebase live job search, and team credit usage.

Firecrawl bills credits, not dollars. `v2.scrape` runs Alexandria data tools in its `alexandria` form: one `{ provider, capability, options }` call, or a batch of up to 20, each billing its tool's listed credits. Hirebase `jobs/search` finds live job postings at 2 credits per job returned, so `limit` caps the charge; an empty page costs nothing. `data.alexandria` holds one result per call, in order, and `data.creditsCost` the credits billed. The URL form of `v2.scrape` is not modelled yet. `v2.team.creditUsage()` reads the remaining and plan credits for free. Authentication uses `Authorization: Bearer`. Errors answer `{ success: false, error, code? }` and reject with `FirecrawlError`, which keeps the HTTP status, the upstream `code` (`unknown_capability`, `insufficient_credits`) and the body.

Runtime dependencies:

- `zod@^4.6.6` — request schemas attached to endpoint methods as `.schema`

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

2 endpoints across 2 groups. Each method mirrors an upstream URL path.

### scrape

<details>
<summary><code>POST</code> <b><code>firecrawl.v2.scrape</code></b></summary>

<code>POST https://api.firecrawl.dev/v2/scrape</code>

Cost tier: <code>expensive</code>

[Upstream docs ↗](https://docs.firecrawl.dev/api-reference/endpoint/scrape)

```typescript
const res = await firecrawl.v2.scrape({
  alexandria: {
    provider: "hirebase",
    capability: "jobs/search",
    options: { job_titles: ["Data Engineer"], limit: 1 },
  },
});
```

Source: [`packages/provider/firecrawl/src/firecrawl.ts`](src/firecrawl.ts)

</details>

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
