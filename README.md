<h1 align="center"><img src="docs/images/readme/banner.svg" alt="apicity" width="820"></h1>

<p align="center">
  <a href="#status"><img alt="Status: pre-alpha" src="https://img.shields.io/badge/status-pre--alpha-f0a35e?style=flat-square&labelColor=04120c"></a> <a href="https://www.npmjs.com/package/@apicity/cli"><img alt="npm version" src="https://img.shields.io/npm/v/@apicity/cli?style=flat-square&labelColor=04120c&color=72e7aa"></a>
  <a href="https://github.com/justintanner/apicity/actions/workflows/ci.yml"><img alt="CI status" src="https://img.shields.io/github/actions/workflow/status/justintanner/apicity/ci.yml?branch=main&style=flat-square&labelColor=04120c&label=CI"></a> <a href="package.json"><img alt="Node.js 18 or newer" src="https://img.shields.io/badge/node-%3E%3D18-72e7aa?style=flat-square&labelColor=04120c"></a>
  <a href="tsconfig.base.json"><img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-63c7d8?style=flat-square&labelColor=04120c"></a> <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/npm/l/@apicity/cli?style=flat-square&labelColor=04120c&color=72e7aa"></a>
</p>

> [!WARNING]
> **apicity is pre-alpha.** Endpoints, schemas and command output still change
> between releases. Try it, and pin exact versions if you build on it.

One command and one function per upstream endpoint, for AI image, video,
speech and music generation, LLMs, social posting, storage and market data.
TypeScript, ESM, and an opt-in pay gate for paid endpoints. Most providers depend only on zod ([exceptions](docs/providers.md)),
and `@apicity/cost` provides local SDK cost estimates for most billing endpoints ([coverage and exceptions](packages/provider/cost/README.md#coverage)).

<p align="center"><img src="docs/images/readme/terminal.svg" alt="A terminal running two commands: apicity frontier lists the model leaderboards apicity tracks, and apicity describe prints one endpoint with its method, URL, billing and pay gate" width="760"></p>

## Install

```bash
npm install -g @apicity/cli
# or, without installing:
npx -y @apicity/cli@latest providers
```

Node.js 20 or newer for the CLI. Each provider is also its own package for Node
18+, Cloudflare Workers, Deno and Bun ([gaps](docs/runtimes.md#known-gaps)): `npm install @apicity/kie`.

## Getting started

```bash
apicity providers                 # who exists, which env var, which are set
apicity commands --provider xai   # one provider's endpoints
apicity describe xai v1.tokenizeText
apicity xai v1.tokenizeText --data '{"model":"grok-3","text":"Hello, world!"}'
```

Discovery is offline; only the call needs a key. Keys come from the
environment, an env file or 1Password: `apicity help environment`.

## Using the CLI

```bash
apicity kie api.v1.jobs.createTask --data '{"model":"minimax-h3/image-to-video","input":{...}}'
apicity commands --json | jq '.data[] | select(.paid)'   # billed or SDK-gated endpoints
apicity doctor                                           # the install, in twelve rows
```

Every command explains itself with `--help`. At a terminal the output is made
for reading. Piped, or with `--json`, a command writes one JSON envelope
`{ok, data}`, plus `summary` when the command sets one; `--quiet` writes the
data alone. See `apicity describe` for charges (`billing`) and approval rules
(`gate`). For five free KIE calls, `gateReason` explains why an armed
[SDK gate](docs/paygate.md) still requires a per-request OTP.

## Frontier models

```bash
apicity frontier                    # 13 types: t2i, i2i, t2v, i2v, v2v, r2v, stt, stt-streaming,
                                    # tts, tts-clone, s2s, music-vocal, music-instrumental
apicity frontier i2v                # top 10 image-to-video models, the call, and the price
apicity frontier tts --provider elevenlabs
```

```ts
import { frontier } from "@apicity/cost";
frontier("i2v");
frontier("t2i", { provider: "fal" });
```

A committed snapshot of the Artificial Analysis leaderboards, top 10 per type,
never fetched at runtime. [docs/frontier.md](docs/frontier.md) has the current
ranking and the refresh procedure.

## Library

```ts
import { createKie } from "@apicity/kie";

const kie = createKie({ apiKey: process.env.KIE_API_KEY! });
await kie.post.api.v1.jobs.createTask({
  model: "minimax-h3/image-to-video",
  input: { prompt: "...", first_frame_url: "...", duration: 4 },
});
```

Every endpoint is a plain async function, and every POST, PUT and PATCH
endpoint that takes a request has a zod `.schema`. `withRetry`, `withFallback`
and `withRateLimit` wrap any of them: [docs/middleware.md](docs/middleware.md).

## Coding agents

```bash
apicity setup claude   # the skill plus the Claude Code plugin
apicity setup codex    # the skill Codex reads
apicity skill          # print the skill
```

Agents discover endpoints with `apicity commands` and `apicity describe`, then
call them. There is no MCP server: [MCP.md](MCP.md).

## Providers

<!-- provider-inventory:providers:start -->

<!-- prettier-ignore -->
[@apicity/machgen](packages/provider/machgen), [@apicity/openai](packages/provider/openai), [@apicity/anthropic](packages/provider/anthropic), [@apicity/xai](packages/provider/xai), [@apicity/fal](packages/provider/fal), [@apicity/google](packages/provider/google),
[@apicity/kie](packages/provider/kie), [@apicity/alibaba](packages/provider/alibaba), [@apicity/binance](packages/provider/binance), [@apicity/openligadb](packages/provider/openligadb), [@apicity/fireworks](packages/provider/fireworks), [@apicity/kimicoding](packages/provider/kimicoding),
[@apicity/elevenlabs](packages/provider/elevenlabs), [@apicity/s3](packages/provider/s3), [@apicity/b2](packages/provider/b2), [@apicity/free-media-upload](packages/provider/free-media-upload), [@apicity/x](packages/provider/x), [@apicity/meta](packages/provider/meta),
[@apicity/polymarket](packages/provider/polymarket), [@apicity/simplefunctions](packages/provider/simplefunctions), [@apicity/telegram](packages/provider/telegram), [@apicity/quo](packages/provider/quo), [@apicity/thesportsdb](packages/provider/thesportsdb), [@apicity/googleflow](packages/provider/googleflow),
[@apicity/zaicoding](packages/provider/zaicoding), [@apicity/openf1](packages/provider/openf1), [@apicity/endless](packages/provider/endless), [@apicity/tiktok-creative-center](packages/provider/tiktok-creative-center), [@apicity/nunchux](packages/provider/nunchux), [@apicity/omkar](packages/provider/omkar), [@apicity/agnes](packages/provider/agnes), [@apicity/bach](packages/provider/bach), [@apicity/firecrawl](packages/provider/firecrawl), [@apicity/flow2api](packages/provider/flow2api),
[@apicity/wavespeed](packages/provider/wavespeed), [@apicity/dropbox](packages/provider/dropbox), [@apicity/dolthub](packages/provider/dolthub), [@apicity/youtube](packages/provider/youtube), [@apicity/cost](packages/provider/cost), [@apicity/har](packages/provider/har).

<!-- provider-inventory:providers:end -->

[docs/providers.md](docs/providers.md) says what each one covers.

## Docs

- [packages/cli/README.md](packages/cli/README.md): every command, flag, output format and exit code
- [docs/frontier.md](docs/frontier.md): the frontier ranking by type and how it is refreshed
- [docs/paygate.md](docs/paygate.md): the OTP pay gate (see [@apicity/cost](packages/provider/cost/README.md#coverage) for cost estimate coverage)
- [docs/middleware.md](docs/middleware.md): retry, fallback and rate limiting
- [docs/providers.md](docs/providers.md): what each provider package covers
- [docs/top-down.md](docs/top-down.md): the whole project on one poster, and the code behind each line on it
- [docs/zod-compatibility.md](docs/zod-compatibility.md): Zod 3 and Zod 4 in one repository
- [MCP.md](MCP.md): migrating from `@apicity/mcp-server`

## Development

Run `pnpm install`, `pnpm run build`, then `pnpm run test:run`. [CONTRIBUTING.md](CONTRIBUTING.md)
covers the gates, the provider loop and the [recording rules](CONTRIBUTING.md#recording-rules).

## Status

Pre-alpha. The packages publish together as `0.x` releases, and a release can
change a schema, a command's output or a default: see the [changelog](CHANGELOG.md).

## Credits

- [@basedrick](https://github.com/basedrick): opt-in Polymarket CLOB V2 builder code ([#1037](https://github.com/justintanner/apicity/pull/1037))

Based on [TetherAI](https://github.com/nbursa/TetherAI).

## License

MIT. See [LICENSE](LICENSE).
