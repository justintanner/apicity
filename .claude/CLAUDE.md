# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Apicity is a TypeScript monorepo of standalone API provider packages
(<!-- provider-inventory:providers:start -->`@apicity/openai`, `@apicity/anthropic`, `@apicity/xai`, `@apicity/fal`,
`@apicity/google`, `@apicity/googleflow`, `@apicity/kie`, `@apicity/kimicoding`, `@apicity/machgen`,
`@apicity/alibaba`, `@apicity/fireworks`, `@apicity/zaicoding`, `@apicity/binance`,
`@apicity/polymarket`, `@apicity/simplefunctions`, `@apicity/openligadb`,
`@apicity/thesportsdb`, `@apicity/openf1`, `@apicity/endless`, `@apicity/tiktok-creative-center`,
`@apicity/nunchux`, `@apicity/omkar`, `@apicity/wavespeed`, `@apicity/agnes`, `@apicity/bach`, `@apicity/firecrawl`, `@apicity/flow2api`, `@apicity/elevenlabs`, `@apicity/s3`,
`@apicity/b2`, `@apicity/dropbox`, `@apicity/dolthub`, `@apicity/meta`,
`@apicity/telegram`, `@apicity/quo`, `@apicity/x`, `@apicity/youtube`,
`@apicity/free-media-upload`, `@apicity/cost`, `@apicity/har`<!-- provider-inventory:providers:end -->). Each package is self-contained with a minimal dependency footprint: every provider depends on `zod` (endpoint `.schema` definitions), polymarket also depends on `viem` for EIP-712 order signing, and the OpenAI, xAI, Alibaba, Google, ElevenLabs, and fal Realtime/inference/Live server transports use `ws`. Shared provider helpers are copied into packages as synced local source rather than consumed through workspace package dependencies. Based on [TetherAI](https://github.com/nbursa/TetherAI).

`@apicity/cost` is a dependency-free cross-provider helper: pure local USD cost/token estimation (`createCost`, `computeEstimate`, bundled rate tables), a committed frontier-model registry (`frontier`, `FRONTIER_TYPES`), plus the canonical OTP pay-gate (`withPaidGate`) source vendored into kie and xai.

`@apicity/har` is a dependency-free helper for HAR 1.2 serialization, secret scrubbing and Polly recording identities.

`@apicity/cli` (under `packages/cli`, not `packages/provider/`) is the `apicity` CLI and agent skill.

## Rust

`rust/` implements the API clients, libraries and command lines in Rust. The
TypeScript packages define their behavior. Never edit the generated files in
`rust/spec/` or `rust/bindings/` by hand.

Endpoint, fix and release PRs owe nothing under `rust/` and skip the Rust
tools. After each release the mayor files one daily bead, **rust: follow
main**. It is the only regular update to `rust/`. Run `pnpm run rust:follow`
from the root and review the generated changes together with any hand-written
fixes. The daily follow owes a green `apicity-test ledger --check` and
Node-free run (`rust/suite/pure.sh`), must state the ledger totals and every
reason row it added in its PR body, and may not grow the excused count without
an explicit line in its close note.

Before its last push (and after merging `main`), a follow lane runs
`pnpm run rust:follow` from the root (with `CARGO_BUILD_JOBS=3`, Node
`22.17.1`, and Rust `1.100.1`; pass `--vitest-workers <N>` or
`APICITY_VITEST_WORKERS=<N>` to cap Vitest workers on a shared host, or
`--no-parallel` to disable side-by-side execution). By default it hashes each
stage's declared inputs and outputs against stamps under ignored
`rust/target/follow-stamps/` (skipping unchanged stages), builds host binaries
and tests together with `CARGO_PROFILE_RELEASE_PANIC=unwind` (while
`migrate/wasm.mjs` keeps the workspace release settings and CI's `rust` job
builds `panic=abort`), runs `Capture` and `Node oracle answers` side by side
(capped to `<= 2 * CARGO_BUILD_JOBS`, i.e., 3 Vitest + 3 oracle workers when
`CARGO_BUILD_JOBS=3`), keeps `Bindings check`, `Ledger check`, and `Node-free
run` (`rust/suite/pure.sh`) on, and gates the three slow second-pass repeats
(`Spec check`, `Capture check`, and `Oracle check`) behind `--verify`. CI runs
all three checks on pull requests (`rust`, `rust-pure`, `rust-capture`,
`rust-packed`, `rust-parity`, `rust-suite`, `rust-oracle`, and `rust-windows`).
Pass `--stage <id[,id...]>` to run named stages only (`--list` shows stage
IDs), `--verify` when the PR changed `rust/migrate/` (including `follow.mjs`),
the capture tool (`rust/suite/capture*`, `on-bindings.mjs`,
`vitest.config.mjs`), or the CLI or pay-gate oracle harness, and `--all` to
ignore stamps and run every enabled stage (`--all --verify` for a full clean
reproducibility pass).

CI treats a change to `rust/spec/`, `rust/bindings/` or `rust/migrate/` as a
follow and checks the generated files against the PR's TypeScript. Other Rust
PRs still build and run the full tests, replays, and ledger check against the
committed spec and the last follow's TypeScript and fixtures. They need no
regeneration when `main` moves ahead.

For reference, the 27-commit update in PR #1316 on the 10-core worker took
4.6 minutes to build TypeScript, 39.7 to migrate with traces, 1.8 for a cold
release build without LTO, 0.9 for WebAssembly and under a second for code
generation. Hand-written fixes took about 12 minutes and PR CI took 24.
Allow extra time for the capture, oracle, ledger, and reproducibility checks.

Open a draft early. PRs changing `rust/`, `.github/workflows/rust.yml`
or `.github/scripts/test-shards.mjs` must pass all Rust jobs and shards
(`rust`, `rust-pure`, `rust-capture`, `rust-packed`, `rust-parity`,
`rust-suite`, `rust-oracle` and `rust-windows`). The oracle shards check
the stored answers against both TypeScript command lines. Target `main`
and use the normal merge gate.

## apicity CLI

apicity is driven through the `apicity` CLI on PATH, never an MCP server. Run
`apicity --help` for the command set and `apicity skill` for the agent guide
(`apicity commands`, `apicity describe`, then the call). Credentials are
configured by the operator; never request, copy, or read them.

The full reference is [`packages/cli/README.md`](../packages/cli/README.md).
MCP support was removed in September 2026; [`MCP.md`](../MCP.md) is the migration
note.

## Package Naming

Package names follow the pattern `@apicity/<provider>` where the provider name matches the upstream API name (lowercase).

## Endpoint Naming

Method paths mirror upstream API URL paths segment-by-segment. Kebab-case segments become camelCase. This is a strict convention — all endpoint properties must use camelCase, never bracket-notation kebab-case.

```
URL path:     /v1/chat/completions       →  openai.v1.chat.completions()
URL path:     /v1/language-models        →  xai.v1.languageModels()
URL path:     /api/v1/common/download-url →  kie.api.v1.common.downloadUrl()
URL path:     /v1/tokenize-text          →  xai.v1.tokenizeText()
```

POST, PUT, and PATCH endpoints that take a request expose a zod request schema as `.schema` (defined in the provider's `src/zod.ts`, attached via `Object.assign`). Body-less POST, PUT, and PATCH actions that take only URL path parameters or `AbortSignal` are exempt and carry `// schema-ok: <reason>` (enforced by `pnpm run lint:signatures` and `tests/unit/cli-catalog-resolution.test.ts`). Providers do not validate payloads at runtime; the schema is metadata for consumers — `apicity describe` converts it to JSON Schema for agents, and callers can `.schema.safeParse(data)` themselves.

## Commands

Every phase of the dev loop maps to a single named pnpm script. Prefer these
over raw `vitest` / `op run` invocations.

```bash
# Build / lint / format
pnpm install                     # Install dependencies
pnpm run build                   # Build all packages
pnpm run build:kimicoding        # Build single package (one alias per package; see below)
pnpm run doc-gen                 # Regenerate every provider README
pnpm run doc-gen:check           # Check generated READMEs for drift (part of ci:local)
pnpm run check:readme-types      # Type-check every TypeScript block in the generated READMEs and hand-written docs (part of ci:local)
pnpm run doc-gen:kie             # Regenerate one provider README (one alias per provider; see below)
pnpm run gen:call-shapes         # Regenerate packages/cli/src/call-shapes.ts from the endpoint sources
pnpm run gen:call-shapes:check   # Check the generated call-shape table for drift (part of ci:local)
pnpm run gen:frontier            # Regenerate the frontier registry from scripts/frontier
pnpm run gen:frontier:check      # Check the frontier registry for drift (part of ci:local)
pnpm run fetch:frontier          # Download the frontier leaderboards into scripts/frontier (manual; not in CI)
pnpm run gen:endpoint-pricing-keys # Regenerate endpoint-to-pricing-key bindings
pnpm run gen:endpoint-pricing-keys:check # Check endpoint pricing bindings for drift
pnpm run gen:t2i-prompt -- --provider <name> --format <9:16|1:1> # 2-step LLM generator for an Apicity sales creative prompt (9:16 or 1:1) for a new T2I HAR test
pnpm run gen:kie-pricing-manifest # Regenerate the committed KIE pricing manifest
pnpm run gen:kie-pricing-manifest:check # Check the KIE pricing manifest for drift
pnpm run check:kie-feed-drift    # Compare PRICING.kie with a live pull of KIE's public price feed (free, no key; not in CI)
pnpm run check:fal-schema-drift  # Compare fal request schemas with fal's live queue OpenAPI input schemas (free, no key; not in CI)
pnpm run gen:shared              # Sync canonical shared/provider-src files into provider copies
pnpm run gen:shared:check        # Check shared provider copies for drift
pnpm run typecheck               # Type-check all packages (tsc --noEmit; no emit, no docs)
pnpm run typecheck:provider -- <name-or-path> # Type-check one provider (+ tests project when the diff touches it); falls back to full on shared/package diffs
pnpm run check:packed-types      # After build: pack every provider, type-check a node16 consumer with skipLibCheck false (part of ci:local)
pnpm run check:runtimes          # After build: run the packed packages on Node 18/20, Bun, Deno and workerd (CI step; downloads them, linux-x64, not in ci:local)
pnpm run lint                    # Full lint; compare-payload check builds KIE into ignored dist
pnpm run lint:after-format       # Full lint minus prettier --check; safe after pnpm run format
pnpm run lint:provider <name-or-path> # Scoped ESLint + provider-relevant repo checks
pnpm run lint:fix                # Auto-fix lint issues
pnpm run format                  # Format with Prettier
pnpm run format:changed          # Format only changed or supplied files
pnpm run format:check            # Check formatting without writing (part of lint)

# Test (replay-only; no network, no keys)
pnpm run test:run                # Run all tests once (Polly.js replay)
pnpm run test:run <file>         # Replay a single test file
pnpm run test:affected           # Replay provider tests for provider-only diffs; falls back to test:run
pnpm run test:provider <name-or-path> # Typecheck + replay one provider's tests
pnpm run test                    # Run tests in watch mode

# Dev workflow (discrete per-phase aliases)
pnpm run dev:record -- <file>    # Safe record for a NEW test (record-missing + 1Password)
pnpm run dev:rerecord -- <file>  # Destructive re-record (guarded by tests/record.mjs)
pnpm run dev:preflight:fast -- <name-or-path> # fast provider gate: scoped format/lint, whole tests-project typecheck, provider typecheck/tests, cross-cutting repo-wide guard tests
pnpm run dev:preflight:provider <name-or-path> # explicit alias for the fast provider gate
pnpm run dev:preflight:changed   # changed-file format/lint plus full typecheck + replay suite
pnpm run dev:preflight           # full local gate: format + typecheck + lint:after-format + test:run
pnpm run ci:local                # full CI-style gate: audit + gen:examples:check + gen:call-shapes:check + gen:frontier:check + gen:endpoint-pricing-keys:check + doc-gen:check + check:readme-types + build + check:packed-types + typecheck:tests + lint + test:run

# Harness viewer + screenshots
pnpm run harness                 # HAR viewer at localhost:3475 (all recordings)
pnpm run harness:report          # Generate PR-diff harness report directory (SPA shell + per-commit JSON)
pnpm run harness:telegram -- --dry-run # Preview per-endpoint Telegram messages (changed recordings)
pnpm run harness:telegram -- --all <pattern> --dry-run # Preview ANY recording by name/path substring
pnpm run harness:screenshot      # Generate + screenshot the full harness report locally
pnpm run harness:screenshot:media # Generate + screenshot ONLY media-bearing recordings

# Secrets
pnpm run check:op                # Verify 1Password service account is working

# Standalone HAR viewer (serves only; for an HTML report of this branch's
# changed recordings, use pnpm run harness:report above)
pnpm exec tsx tests/harness-serve.ts path/to/file.har        # View specific HAR file(s)
pnpm exec tsx tests/harness-serve.ts tests/recordings/       # View a directory of recordings
pnpm exec tsx tests/harness-serve.ts --media-only <paths>    # View only media-bearing recordings
pnpm exec tsx tests/harness-serve.ts --git-approve <paths>   # Enable approve button (git add)
```

Every package has a single-package `build:<name>` alias, and every provider
with a generated README has a `doc-gen:<name>` alias. Both lists are pinned to
the repository by `tests/unit/provider-inventory-docs.test.ts`, so a new
package that ships without its aliases — or an alias documented here that no
longer exists — fails a gate rather than going stale.

- `build:` — <!-- provider-inventory:claude-build-scripts:start -->`build:agnes`, `build:alibaba`, `build:anthropic`, `build:b2`, `build:bach`, `build:binance`, `build:cli`, `build:cost`, `build:dolthub`, `build:dropbox`, `build:elevenlabs`, `build:endless`, `build:fal`, `build:firecrawl`, `build:fireworks`, `build:flow2api`, `build:free-media-upload`, `build:google`, `build:googleflow`, `build:har`, `build:kie`, `build:kimicoding`, `build:machgen`, `build:meta`, `build:nunchux`, `build:omkar`, `build:openai`, `build:openf1`, `build:openligadb`, `build:polymarket`, `build:quo`, `build:s3`, `build:simplefunctions`, `build:telegram`, `build:thesportsdb`, `build:tiktok-creative-center`, `build:wavespeed`, `build:x`, `build:xai`, `build:youtube`, `build:zaicoding`<!-- provider-inventory:claude-build-scripts:end -->
- `doc-gen:` — <!-- provider-inventory:claude-doc-gen-scripts:start -->`doc-gen:agnes`, `doc-gen:alibaba`, `doc-gen:anthropic`, `doc-gen:b2`, `doc-gen:bach`, `doc-gen:binance`, `doc-gen:dolthub`, `doc-gen:dropbox`, `doc-gen:elevenlabs`, `doc-gen:endless`, `doc-gen:fal`, `doc-gen:firecrawl`, `doc-gen:fireworks`, `doc-gen:flow2api`, `doc-gen:free-media-upload`, `doc-gen:google`, `doc-gen:googleflow`, `doc-gen:kie`, `doc-gen:kimicoding`, `doc-gen:machgen`, `doc-gen:meta`, `doc-gen:nunchux`, `doc-gen:omkar`, `doc-gen:openai`, `doc-gen:openf1`, `doc-gen:openligadb`, `doc-gen:polymarket`, `doc-gen:quo`, `doc-gen:s3`, `doc-gen:simplefunctions`, `doc-gen:telegram`, `doc-gen:thesportsdb`, `doc-gen:tiktok-creative-center`, `doc-gen:wavespeed`, `doc-gen:x`, `doc-gen:xai`, `doc-gen:youtube`, `doc-gen:zaicoding`<!-- provider-inventory:claude-doc-gen-scripts:end -->
  (`cost` and `har` are excluded: their READMEs are hand-written and they expose no endpoint
  surface.)

`pnpm run lint` intentionally rebuilds only `@apicity/kie` before the
compare-cost payload schema repository check. This makes the guard reliable on
a clean checkout without trusting stale output; the generated
`packages/provider/kie/dist/` directory remains ignored.

## Architecture

### Monorepo Structure

- **pnpm workspaces** with `packages/provider/*` and `examples/*`
- Each provider builds with `tsc` + a `scripts/dist.mjs` post-build step
- Output: `dist/src/index.js` + `dist/src/index.d.ts` per package

### Provider Pattern

All providers follow the same factory function pattern — a function that takes an options object (containing `apiKey`, optional `baseURL`, `timeout`, `fetch`) and returns a provider object whose method paths mirror the upstream API endpoint paths (e.g., `provider.v1.chat.completions()` for `/v1/chat/completions`). Callable namespaces (via `Object.assign`) serve dual purposes — e.g., `v1.models(params)` is callable and also has child methods like `v1.models.pricing(params)`. POST, PUT, and PATCH endpoints that take a request expose a zod request schema as `.schema`, attached via `Object.assign` (body-less actions are exempt with `// schema-ok:`).

```
packages/provider/<name>/
  src/
    index.ts       # Public exports (types + factory)
    types.ts       # All type definitions + error class
    <name>.ts      # Factory function + core implementation
    sse.ts         # SSE stream parsing (alibaba, anthropic, fireworks, flow2api, free-media-upload, kie, kimicoding)
    middleware.ts  # retry/fallback/rate-limit helpers; synced into 11 recipients
    guard-headers.ts # refuses a header value, such as an API key, that fetch would quote in its error; synced into 31 packages
    zod.ts         # Zod request schemas, attached to endpoints as .schema (all providers)
```

**openai** — Chat, embeddings, images, files, models, moderations, batches, responses, audio, fine-tuning
**xai** — Chat, images, video, files, batches, collections, search, models, auth, realtime, responses, tokenize-text
**fal** — Models (pricing, usage, analytics, requests), queue, serverless (files, logs, apps, metrics), workflows
**google** — Gemini express-mode generateContent
**kimicoding** — Messages, streaming, models, embeddings, countTokens
**kie** — Media generation (video/image/audio), sub-providers (veo, suno, chat, claude)
**anthropic** — Messages, streaming, batches, files, models, skills, admin/org APIs
**fireworks** — Chat, completions, embeddings, rerank, messages, audio (deprecated upstream), models, deployments, training
**alibaba** — Chat (Qwen3), streaming, models
**binance** — Spot REST public/general endpoints
**openligadb** — Public soccer match data, standings, and scorers
**elevenlabs** — Sound effect generation, text-to-speech, voices, user/subscription
**s3** — S3-compatible object storage (signing, buckets, objects)
**b2** — Backblaze B2 S3-compatible storage; S3-compatible signing/transport/schemas vendored from the s3 provider source (docs-only in `endpoint-docs.tsv`, excluded from the endpoint-walk lint)
**dolthub** — DoltHub API: SQL execution and Dolt database management
**polymarket** — Gamma, Data, and CLOB market-data/trading endpoints
**meta** — Instagram Graph API: posting reels via the public-URL flow (graph.instagram.com)
**telegram** — Telegram Bot API: send text, photo, video, audio messages
**machgen** — Video generation, task status, authenticated assets
**quo** — Quo business text messaging
**endless** — Endless public social trends: TikTok and X trends by region (no key)
**tiktok-creative-center** — TikTok Creative Center trending videos (unofficial endpoints, no key)
**omkar** — Omkar Cloud TikTok Scraper: TikTok's trending and Explore feeds by country (`API-Key` header, free plan)
**nunchux** — Account credits, plan and rate limits
**agnes** — Agnes AI (Sapiens AI) text-to-video generation (`v1.videos`) and task results (`agnesapi`)
**bach** — Video Rebirth's BACH API (Bach 1.0 Pro): asynchronous video generation (`api.vdr.video.v2`), free task results (`api.vdr.video.v2.retrieve`) and free uploads of reference media (`api.vdr.batchUpload.commit`, `api.vdr.batchUpload.status`)
**firecrawl** — Firecrawl Alexandria data tools on `v2.scrape` (Hirebase live job search), billed in credits, and team credit usage
**flow2api** — Self-hosted Flow2API server (Google Flow image and video models): Gemini-style generation (`v1beta.models.generateContent`, `streamGenerateContent`), OpenAI-style generation (`v1.chat.completions`) and model catalog (`v1.models`, `v1.models.aliases`, `v1beta.models`, `v1beta.models.retrieve`); `baseURL` names the server
**wavespeed** — WaveSpeed AI media generation: one POST per model id, then `api.v3.predictions.result` polls the prediction for its outputs
**x** — X (Twitter) social API for posting content (api.x.com)
**youtube** — YouTube Data API v3 for posting content
**free** — Free file hosting (tmpfiles.org, uguu.se, catbox.moe, litterbox, gofile.io, filebin.net, temp.sh, tmpfile.link)
**cost** — Dependency-free cross-provider USD cost/token estimation and canonical pay-gate source
**cli** — `apicity` CLI and agent skill (`packages/cli`)

### Testing

Integration tests replay recorded provider answers; unit and functional tests may stub:

- **Recorded** — an integration test of what a provider answers replays recorded HTTP through Polly.js: record the answer, do not write it by hand
- **Stubbed** — a test may stub `fetch`, a WebSocket, timers or the clock for what a recording does not show: the request a call builds (URL, headers, signature, body), local validation, and error, timeout and retry handling. Put a new test of that kind in `tests/unit/` or `tests/functional/`. Polly does not record WebSocket frames, so those tests replay a committed transcript from a local server
- **Older exceptions** — some integration files stub too, and stay as they are: `polymarket-clob-auth-structure.test.ts` (pinned clock, own `fetch`, checks signed requests), `fireworks-audio-streaming.test.ts` (fake socket) and about 60 more, every `openf1-*` and `thesportsdb-*` file among them, whose `fetch` returns a hand-written answer. Do not copy that for a new endpoint: record it
- **Config**: `tests/vitest.integration.ts` — includes `tests/integration/**/*.test.{ts,tsx}`, `tests/functional/**/*.test.{ts,tsx}`, and `tests/unit/**/*.test.{ts,tsx}`; 30s timeout
- **Setup**: `tests/integration-setup.ts` — aliases `@apicity/*` to source directories so tests run against source (not dist)

**Scope the loop to one provider.** While working on a single provider, don't replay the whole suite — run only that provider's tests with `pnpm test:provider <name-or-path>` (resolves `<name>.test.ts` + `<name>-*.test.ts` across the top level of `tests/integration`, `tests/functional`, and `tests/unit`, plus every `*.test.ts` in a one-directory-deep subdirectory named after the provider, e.g. `tests/unit/kie/`). `cli` is scoped like a provider and selects the `cli-*` test files. The argument can be a provider name, a path under `packages/provider/<name>`, or a matching integration test path. From inside a provider package, `pnpm -w run test:provider` and `pnpm -w run dev:preflight:fast` infer the provider from pnpm's `INIT_CWD`. For committed, staged, unstaged, or untracked provider-only diffs, `pnpm run test:affected` auto-selects the touched provider tests. It falls back to full `pnpm run test:run` for shared scripts/config, package metadata, unit or functional tests, docs, and other ambiguous changes. Run full `pnpm run test:run` directly when you need an explicit complete local replay. The **full suite is GitHub CI's responsibility**; locally you only need the provider you're touching. `pnpm run dev:preflight:fast -- <name-or-path>` prints and runs the fast provider checklist: <!-- fast-gate-steps:start -->scoped format<!-- fast-gate-step:format -->, scoped lint<!-- fast-gate-step:lint -->, the whole tests-project typecheck (`tsc --noEmit -p tests/tsconfig.json`)<!-- fast-gate-step:typecheck-tests -->, provider typecheck and replay<!-- fast-gate-step:test-provider -->, and the cross-cutting repo-wide guard tests<!-- fast-gate-step:cross-cutting --><!-- fast-gate-steps:end -->. Use `pnpm run dev:preflight` or `pnpm run ci:local` for shared tooling, package metadata, docs, test harness changes, release prep, or any ambiguous diff that needs the full repository gate.

**Cross-cutting repo-wide guard tests always run in the fast gates.** `scripts/lib/cross-cutting-tests.mjs` lists whole-repo guards that provider scopes do not select consistently: <!-- cross-cutting-tests:start -->the upload and multipart recording-corpus allowlists (`tests/integration/upload-recordings.test.ts`, `tests/integration/multipart-recordings.test.ts`), endpoint cost-tier and billing inventories (`tests/unit/endpoint-cost-tiers.test.ts`, `tests/unit/endpoint-billing.test.ts`: exact reviewed records, owned unpriced exceptions and paid-endpoint agreement), KIE pricing source-pin reconciliation (`tests/unit/kie-pricing-reconciliation.test.ts`), cross-provider registry parity in both directions (`tests/unit/cost-slugs.test.ts`: exact `fal` pricing/slug key sets, slug/display coverage for every provider, every `PRICING.kie` key resolving through `MODEL_SLUGS` and `MODEL_DISPLAY`, and exact `googleflow` slug/display keys; `tests/unit/cost-pricing.test.ts`: a `PRICING` entry for every registered `MODEL_SLUGS` entry, under an explicit unpriced allowlist), the documentation inventories (`tests/unit/provider-inventory-docs.test.ts`: the provider list and the `build:*` / `doc-gen:*` alias sets, derived from disk and pinned in `.claude/CLAUDE.md`, `AGENTS.md`, and `README.md`), and fal credential wiring (`tests/unit/recording-credential-hosts.test.ts`: every `api.fal.ai` recording must be replayed by a call site using `process.env.FAL_ADMIN_API_KEY` and every `fal.run` / `queue.fal.run` / `rest.fal.ai` / `v3b.fal.media` recording by one using `process.env.FAL_API_KEY` — unenforceable under replay, which never contacts fal, so a miswiring surfaces only at the next paid `dev:record`), the provider export surface (`tests/unit/provider-export-surface.test.ts`: every exported `*Namespace` interface declared in `packages/provider/*/src/**/*.ts` — at any depth below `src/`, the provider's own `index.ts` aside — must be re-exported from that provider's `index.ts`, under an explicit per-type baseline that fails stale entries in both directions — a declared-but-unexported public type passes lint, `tsc --noEmit` and the whole replay suite, so nothing else observes it), and cross-ref namespace shape (`tests/unit/provider-namespace-shape.test.ts`: every provider factory's return tree parsed to dot paths with a shape — callable, object, callable-with-children, or unresolved — pinned against a baseline of what the detector cannot resolve, so a namespace two sibling slices declare incompatibly is reported instead of merging into a duplicate key), and the namespace-shape CLI (`tests/unit/compare-namespace-shapes-cli.test.ts`: `scripts/compare-namespace-shapes.mjs` is imported by nothing, so this is the only cover for its argument handling, base resolution and 0/1/2 exit contract; both of its input guards were false greens caught by review rather than by a gate), and recorded request secrets (`tests/unit/har-request-secrets.test.ts`: in every committed recording, each request header that `tests/harness.ts` redacts at persist time — `authorization` as `Bearer ***`, and `x-api-key`, `xi-api-key`, `x-goog-api-key` and `x-amz-security-token` as `***`, the table it re-exports from `scripts/lib/har-secrets.mjs` — plus the guard-only `api-key` must hold exactly its placeholder; the harness redacts at record time, so only a hand edit or a harness regression can commit a live key, and when a review planted two such headers in a recording, a full `ci:local` failed on neither; the same file holds every committed HAR and text fixture under `tests/recordings`, `tests/failures` and `tests/fixtures` to no value but `***` or empty for a signed-URL credential parameter in `SIGNED_URL_QUERY_PARAMS` (AWS, OSS V1 and V4, TOS, GCS), which an ElevenLabs history response broke until `ac-rm9wz4`), and example provenance (`tests/unit/examples-from-failed-exchanges.test.ts`: every recorded example must match its own successful exchange, and every static payload must pass its endpoint schema), and the HAR report golden (`tests/unit/har-report-golden.test.ts`: real fal and kie schemas pinned to the deterministic learning-report contract), and captured payload failures (`tests/integration/captured-failures.test.ts`: the failed request body of every `tests/failures/<provider>/<name>.har` must be rejected by the endpoint's local validation — the KIE createTask and xai video guards when called, `.schema.safeParse` otherwise — with a message containing its `<name>.expect.json` rule phrase, or be listed with a reason in `tests/failures/passthrough.json`), and recording accuracy (`tests/unit/cost-recording-accuracy.test.ts`: every committed call with a stated charge and a priced estimate must agree within `har cost`'s tolerance, or be listed with a reason from `docs/cost-learning-pass-1.md`, so a rate edit cannot contradict a recorded bill unnoticed), retired input images (`tests/unit/retired-input-images.test.ts` checks integration files and recorded requests against a shrinking baseline), and calls to every endpoint with a stand-in `fetch` (`tests/unit/credential-in-errors.test.ts`: no error may quote the caller's key; `tests/unit/ids-in-addresses.test.ts`: an id with a slash, a question mark or a number sign in it must stay in its place in the address)<!-- cross-cutting-tests:end -->. Without the extra selection, provider-scoped work can leave a repo-wide invariant stale until full CI; `92323c18` was the hand repair for a cost-slug pin that followed exactly that path. When this guard fails with `source-checksum-mismatch` and the source change is intentional, re-pin with `pnpm run gen:kie-pricing-manifest` and commit the resulting diff; `pnpm run gen:kie-pricing-manifest:check` confirms it. Both `dev:preflight:fast` and `test:affected` (in its provider-scoped path) run entries their provider replay did not already select, or the full list when passthrough filters make de-duplication unsafe. They are filesystem- and source-parse-only (no Polly replay, no network) and cost about <!-- cross-cutting-cost:start -->14.9<!-- cross-cutting-cost:end -->s, the median of three whole-block runs at eleven entries on 2026-09-17 on an Intel Core i7-8700 @ 3.20GHz (12 threads, Linux 6.8.0-124, Node v22.23.2) at 1-minute load averages of 17.36, 19.10 and 22.08. The current block has twenty-entry membership. Re-measured at twelve entries on 2026-10-07 under Node v22.23.3, the block's three runs spanned 12.5s to 17.5s (median 13.9s) at 1-minute loads of 25.31 to 27.47, so the figure stands: the runs contain it, and the Node mismatch rules out a re-pin under the re-measure protocol anyway. That figure lives once in `CROSS_CUTTING_COST_SECONDS`; this sentence is pinned to it. Add any such guard to that list.

**Shared-namespace ownership across sibling slices.** When one upstream family
splits across two or more slices — a model family, a sub-provider, any nested
namespace more than one slice touches — the decomposition names exactly **one**
slice as the **owner** of the shared namespace scaffold. The owner declares the
namespace itself (the `Object.assign` callable, or the object literal that
carries the children) together with its own leaf; every sibling adds a **leaf
only** and declares no scaffold. Without a named owner each sibling declares the
namespace independently, and the incompatibility then exists only _between_ the
branches, where no single-tree gate can see it. That is `ac-c2cc4j` `RF-1`
(review finding `RR-5`): four `fal` slices each declared `geminiOmniFlash` — one
bound it to a callable, three declared it as an object with a single leaf —
which merges to `TS2717` plus four duplicate keys in one object literal. Only
the callable slice declared the base endpoint, so neither direction of the
repair was expressible on any branch that existed and the fix had to be
assembled on a new integration branch after every slice had closed.
`pnpm run namespace-shapes` reports that collision from the sibling refs while
the run can still act on it, and
`tests/unit/provider-namespace-shape.test.ts` is its in-tree half.

**The reconciliation contract is pinned counts _and_ namespace shape.** A
reconciliation slice re-derives the run's pinned counts **and** runs the
cross-ref namespace comparison over every sibling ref in its run, attaching the
output to its close:

```bash
pnpm run namespace-shapes -- --base <base> --ref <ref> --ref <ref> …
```

Copying that invocation into a bead description is sufficient to widen a future
reconciliation slice's scope. `--base` is load-bearing: every slice ref carries
the whole tree, so an unbased comparison reports every pre-existing path as
shared by every ref and every pre-existing callable leaf as a collision (default:
`git merge-base` of the supplied refs, falling back to `main`). Add
`--provider <name>` to scope the run, `--dir <path>` for a checkout rather than a
ref, and `--json` for the machine-readable report; the exit code is `1` when any
collision is reported, so a slice can gate on it. `SR` (`ac-kanu4b`) is why this
clause exists: it ran a counts-only contract, found the counts clean, and
correctly closed `no-op` while a `TS2717` collision sat in four of its siblings —
the right verdict on the wrong scope.

**Grep a diff's paths with `--name-only`, never bare `--stat`.** An acceptance
criterion or verification command that greps a path or file name out of a diff,
wherever it is written (requirements, plans, bead descriptions, review
evidence), must list the paths with `git diff --name-only` (or `--stat=200`),
never bare `git diff --stat`. `--stat` elides long paths to fit `COLUMNS` if
exported, else the terminal's width, else 80. A pipe into grep is not a
terminal, so the grep prints `0` for a criterion that passes, even in a wide
terminal, and a bare-`--stat` figure is not portable. `--name-only` is the
robust spelling: `--stat=200` still elides a longer path, and `--stat` prints a
rename as `{old => new}`. `ac-pfaypl`'s AC-08 was the case (`ac-tjei1o`).

**The tests-project typecheck always runs in the fast provider gate.** No provider package `tsconfig.json` includes `tests/**`, and Vitest compiles test files through esbuild, which strips types without checking them — so replaying a test proves nothing about its types. That gap went red on `main` twice with the scoped gate green (kimicoding's content union, xai's readonly spread; both fixed test-side in `73c8b0cc`). `dev:preflight:fast` therefore runs `pnpm run typecheck:tests` (`tsc --noEmit -p tests/tsconfig.json`) unconditionally and whole-tree: the step is not filtered by provider scope, so a type error in any file the tests project compiles fails the gate whichever provider you invoked it for. It costs one `tsc` run — measured at 22.5s, 25.5s, and 35s on three machines during this work — against the ~105s of the full `pnpm run typecheck`, which the fast gate still never invokes. `scripts/lib/tests-project.mjs` holds the invocation and the list of paths the project covers, shared with `typecheck:provider`. `test:affected` does **not** run this step: it is a test-selection helper, not the pre-push gate.

For typecheck-only local iteration, use
`pnpm run typecheck:provider -- <name-or-path>`. It checks
`origin/main...HEAD` plus staged and unstaged files: provider-only diffs run
that provider's `tsconfig.json`; diffs that touch another package or shared
package/TypeScript config fall back to the full `pnpm run typecheck` so
shared-package errors are not missed. When a provider-scoped diff also touches
a file the tests project compiles (`tests/**/*.ts(x)` outside the excludes in
`tests/tsconfig.json`), it runs `pnpm run typecheck:tests` after the provider
tsconfig, skipping it only when that first check already failed; the fallback
path needs no such step because
`pnpm run typecheck` already ends in the tests project. Two limits worth
knowing: the diff comes from git, so a brand-new test file that has never been
`git add`ed is not seen; and a change to provider _source_ that breaks a test's
types still classifies as provider-only here, so `typecheck:provider` will not
catch it — `dev:preflight:fast`, whose tests-project step is unconditional,
will. `dev:preflight:provider` still does not run the full monorepo typecheck,
but it does run `tsc --noEmit -p tests/tsconfig.json` in addition to the
selected provider's `tsc --noEmit` check that `test:provider` performs before
replaying tests.

Timing baseline recorded on 2026-06-30 in a fresh worktree:
`pnpm run typecheck` completed in 105.61s real time, while
`npx tsc --noEmit -p packages/provider/openai/tsconfig.json` completed in
5.79s real time. After adding the guarded script,
`pnpm run typecheck:provider -- openai --base=HEAD` completed in 10.33s real
time on the clean fast path.

Tests use `setupPolly(recordingName)` / `teardownPolly(ctx)` from `tests/harness.ts`. Recordings stored as HAR files in `tests/recordings/`. Auth headers are auto-redacted before persisting. Outside replay, `setupPolly` also lifts undici's 300 s headers and body timeouts until `teardownPolly`, so a slow sync call (a `fal.run` video) waits for the provider's own `timeout` instead of aborting after the provider has billed it.

**Media-to-media input images (operator, 2026-12-25).** Every new recording
that feeds an image into a generation — image-to-video, reference-to-video,
first/last frame, image edit, or any other media-to-media call — takes it
through `tests/street-scene-helpers.ts`, from `tests/fixtures/photos/` or
`tests/fixtures/stills/`. The photos are `danang.jpg` (the operator, the only
person) and eight of his own street photos of Bangkok, each with a written
scene that puts him in that street with monitor lizards behind him, shot like
an ordinary Instagram phone photo. The stills are those scenes as an image
edit drew them, one generated picture per street. An image edit is fed
`danang` and a street with `scenePhotoPrompt`. **A video starts from the
street's still**, so the man, the street and the lizards are already in the
first frame: image-to-video takes `stillUrl(street)` with
`stillClipPrompt(street)`, first/last frame takes the two stills of
`STREET_FIRST_LAST_FRAMES`, a reference-to-video endpoint that takes images
gets the still (and `danang` for his face) with
`stillClipPrompt(street, refs)`, and `PORTRAIT_CLIP_PROMPT` is for a
portrait-only endpoint. **Every clip is wordless physical comedy**: he lives
in Thailand and watches or joins everyday Thai life in an earnest, slightly
wrong way (a wai for a passing lizard, flip-flops left at the edge of a
puddle). The joke is on him, nobody speaks, nobody else is added, and the clip
should pass for real phone footage; keep a new beat off anything sacred (no
monk, temple, spirit house, royal image or anthem). Take the street with the
fewest recordings. An endpoint that fetches its inputs gets `photoUrl(id)` or
`stillUrl(street)`, pinned to the commit that added the file; one that takes
bytes gets `photoDataUrl(id)` or `stillDataUrl(street)`. The first such
recording,
`tests/integration/wavespeed-google-nano-banana-3-edit-street-scene.test.ts`,
is the one to copy for an image edit; it also makes the stills.
`tests/integration/wavespeed-kwaivgi-kling-v4-0-flash-image-to-video-street-still.test.ts`
is the one to copy for a video from a still. Never edit a
scene per model and never write a throwaway prompt
(`"Give the cat a small red knitted scarf"`): a paid generation must return a
picture or a clip worth keeping. Never add another person's photo; a new
street shot is the operator's own, prepared with
`tests/fixtures/photos/prepare.sh` (sRGB JPEG, every metadata segment removed,
plates and house numbers blurred) and looked at before it is committed, and so
is a new still (`tests/fixtures/stills/README.md`).
`tests/fixtures/legacy/` holds the retired man, charsheet, beach and studio
images only for recordings whose replay matches on them; do not use it for new
tests, and move a test to a street scene whenever you re-record it. The cat
is gone (operator, 2026-12-27): a test that read a cat picture or clip asks
`tests/retired-input-helpers.ts` for it and gets a blank stand-in of the same
length, which replays and refuses to be recorded. No new test may ask, and
only a test that asks may use `setupPollyByStoredBody`
(`tests/fixtures/legacy/README.md`).

**Thai TikTok footage for video inputs (operator, 2026-12-25).** Every new
recording that feeds a video into a generation — video-to-video, a video edit,
or reference-to-video with a video reference — takes real footage from Thai
TikTok and remakes it: the man in the green shirt replaces the clip's one
person, and the monitor lizards of his street still are in the background.
Pick the post from Thailand's feed through apicity
(`apicity omkar feed.explore --data '{"country":"TH","category":"<category>"}' --json`
or `apicity omkar feed.trending --data '{"country":"TH"}' --json`) and take it
only when one adult is the subject and the trim shows no other person's face;
there is no child, school uniform, monk, temple, spirit house or royal image;
nobody sings, talks to the camera or mouths words; it is not an ad, runs 5 s
or longer and is close to 9:16; and no caption, sticker, watermark or number
plate is on the picture. **No footage is committed**: a post is another
creator's work. In a folder outside the repository, cut a silent,
metadata-free 720x1280 trim with `tests/tiktok-clip-trim.sh` (at most 3 s
where the endpoint limits a reference video), look at the sheet of frames it
writes, put the trim on a temporary host with `tests/tiktok-clip-upload.ts`
just before recording, and commit only where it came from, in
`tests/tiktok-clip-helpers.ts`: the post, the creator and the pick in
`TIKTOK_CLIPS`, and the trim, its sha256 and its link in `TIKTOK_TRIMS`. Build
the prompt with `remakePrompt(clip, refs)` and send `stillUrl(street)` as the
image, with `photoUrl("danang")` for his face where the endpoint takes a
second one. Replay never fetches the link; a re-record cuts and uploads the
trim again under a new entry. The recordings to copy are
`tests/integration/wavespeed-kwaivgi-kling-v4-0-flash-video-edit-tiktok-remake.test.ts`
(a video edit) and
`tests/integration/wavespeed-google-gemini-omni-1-2-flash-reference-to-video-tiktok-remake.test.ts`
(a video reference). `tests/unit/tiktok-clip-helpers.test.ts` keeps video
files out of `tests/fixtures`.

**Text-to-image (T2I) HAR prompts (operator, 2026-12-25).** Every new
text-to-image HAR integration test draws a
**technical sales creative for Apicity** in one of two frames, **9:16** (a
story, a reel cover or the end card of a short video) or **1:1** (a feed
post): an image that could be posted to sell Apicity to an engineer, with a
short headline, up to three proof lines and one command, where every number
and name comes from the target provider and the codebase. Never reuse a house
prompt (`"A red paper boat..."`, `"A red panda..."`,
`"A clean product photo"`). Generate the prompt at authoring time via a
**2-step LLM call** with
`pnpm run gen:t2i-prompt -- --provider <provider> --format <9:16|1:1> [--model <id>] [--scope auto|provider|codebase] [--max-chars <n>]`
(Step 1 reads the codebase dossier, the product and brand facts and the T2I
prompts already recorded, proposes three creatives and picks the freshest;
Step 2 writes the grounded prompt for that frame within `--max-chars`). Take
the frame the provider has fewer recordings in and ask the endpoint for the
same frame (`aspect_ratio`, `size` or its own name for it); an endpoint that
offers neither takes the nearest it has. Commit the resulting static prompt
literal in the integration test so the recorded HAR stays single-provider and
Polly.js replay stays offline and deterministic. The first two such
recordings, in
`tests/integration/wavespeed-google-nano-banana-3-text-to-image-sales.test.ts`,
are the ones to copy. Tests written from 2026-12-21 to 2026-12-25 carry 3D
landscape prompts from the rule this one replaced: do not copy those. Existing
committed T2I HAR recordings stay untouched until intentionally re-recorded.

**Integration test recording workflow — NEVER skip this when adding/modifying integration tests:**

The recording system uses two modes, chosen based on whether you're adding new tests or explicitly overwriting existing ones:

- **`record-missing` (default)** — Only records tests whose HAR files don't already exist. Existing recordings replay from disk. Use this when _adding_ a new test. Safe to run without a file filter: it will only hit the network for new tests.
- **`record` (destructive)** — Overwrites existing HAR files. Use this only when you intentionally want to re-record an existing test (e.g., API payload changed). **Hard-errors if run without a test file filter** to prevent accidental full-suite re-records. Override with `POLLY_FORCE_ALL=1` if you really do need to re-record everything.

1. Write the test file in `tests/integration/`.
2. Record fixtures for the new test:

   ```bash
   # Default: record-missing. Only new tests hit the network; existing HARs untouched.
   # Uses 1Password CLI to resolve secrets from .env.
   pnpm run test:integration:record-missing
   ```

   Or target a specific file for speed:

   ```bash
   pnpm run test:integration:record-missing -- tests/integration/<file>.test.ts
   ```

   To intentionally re-record an existing test (destructive):

   ```bash
   pnpm run test:integration:record -- tests/integration/<file>.test.ts
   ```

3. Verify the test passes in pure replay mode:
   ```bash
   pnpm vitest run --config tests/vitest.integration.ts tests/integration/<file>.test.ts
   ```

**Resuming an interrupted recording.** Run the same
`pnpm run dev:record -- <file>` again. The harness saves each response before
returning it and keeps a `recording.har.partial` journal until teardown. The
rerun replays the saved exchanges and records missing GET, HEAD and OPTIONS
requests. It blocks other live requests while a previous submission is
unanswered or still needs to replay. Restore a changed request so it matches.
For an unanswered submission, check its status with the provider before
discarding the marker and sending it again. A partial recording makes
`recordingExists()` return false, blocks `dev:rerecord`, and fails recording
lint. Poll loops can use `lastExchangeWasLive(name)` to wait after live calls.

Recordings are committed alongside source code and included in PRs. CI no longer generates a harness report or screenshots on PRs; instead, on every push (any branch) the `endpoint-telegram` job sends one Telegram message per changed recording; one whose entry keys or request bodies were only rewritten in place holds nothing new and sends none. To inspect recording diffs locally, use the harness viewer (`pnpm run harness`, `pnpm run harness:report`, `pnpm run harness:telegram -- --dry-run`).

**Secrets management:**

API keys are resolved at runtime via the [1Password CLI](https://developer.1password.com/docs/cli/) (`op run --env-file=.env`). The tracked `.env` file contains `op://` secret references (e.g., `op://Apicity/OPENAI_API_KEY/password`). Both `test:integration:record` and `test:integration:record-missing` use `op run` automatically.

### CI

GitHub Actions (`ci.yml`) checks every branch push. **test** guards against cassette re-recording, installs dependencies, audits, type-checks README code blocks, builds, verifies artifacts, checks packed providers and supported runtimes, type-checks the tests and lints. Three **replay** shards run the full Vitest suite alongside it. **inventory** verifies their file lists. **endpoint-telegram** waits for both test and inventory before sending one Telegram message per changed recording. The harness viewer is local only.

**Audit exceptions.** `pnpm run audit` reads `scripts/audit-exceptions.json`.
An entry lets one advisory (a GHSA id on one package) through the gate until
its `expires` date, and exists only for an advisory with no patched release.
Every run prints each active entry. The gate fails on an expired entry, on an
entry that matches no current advisory, and on every other advisory. An entry
is an audit policy change that only the operator approves: never add, widen,
extend or renew one on your own, and never change the audit level to pass the
gate. A red audit with a patched release available is fixed by a
`pnpm.overrides` bump to the first patched version; one without a patched
release goes to the mayor. `tests/unit/audit-exceptions.test.ts` pins the
file's content.

## Code Conventions

- ES modules (`"type": "module"`) throughout
- Target ES2022, strict mode, `@typescript-eslint/no-explicit-any: "error"`
- Double quotes, semicolons, trailing commas (ES5), 2-space indent, 80 char width
- PascalCase for types/interfaces/errors, camelCase for functions
- Error classes: extend `Error`, include `status` field, named `<Provider>Error`
- Type guards: `is<Name>` pattern (e.g., `isAnthropicErrorBody`)
- Prefer `interface` over `type` for object shapes
- `Record<string, unknown>` for API request/response bodies
- **Closed response unions: a new member is Breaking.** A closed exported
  union of response objects keyed by `type` (`OpenAiResponseOutputItem`,
  `XaiResponseOutputItem`) can be matched exhaustively, so a new member stops
  caller code compiling: a `never` check, a final `else`, a table keyed by
  `type`, a field read before narrowing. Ship it as `feat(<provider>)!` with a
  **Breaking:** line that says how to migrate, in a minor, together with any
  other member that union is waiting for. Add a member only when a recording
  or capture carries the kind. Do not open such a union with a catch-all: a
  member typed `type: string`, branded or not, stays in every narrowed type and
  turns the other members' fields into `unknown`, and a closed list of
  unmodelled kinds only moves the lag (`ac-wrydrp`).
- **Model-identifier enums stay open.** When a field names an upstream _model_
  and upstream independently ships new identifiers in that family on its own
  cadence, write `z.enum([...known]).or(<FamilyAliasSchema>)`, where the alias
  is a `z.string().regex(...)` matching that provider's actual id grammar —
  never a bare `.or(z.string())`, which accepts typos. The known ids stay
  enumerated so `apicity describe` output and agents keep autocomplete. See
  `GoogleFlowVeoModelAliasSchema` in `packages/provider/googleflow/src/zod.ts`.
  Fixed vocabularies that are _not_ model registries — `quality`, `vad_model`,
  `apply_text_normalization`, tier enums like `SimpleFunctionsModelSchema` —
  stay closed `z.enum`s.

### Adding a New Endpoint

Work through the full flow in order: research the upstream docs →
add types/schema/factory → record a HAR fixture → verify replay →
preview the Telegram message → run the gates → open the PR → close the bead.

Two invariants worth knowing:

- **URL comment (lint-enforced)** — a 2-line comment immediately above each
  endpoint property in the factory
  (`// {METHOD} {full upstream URL}` then `// Docs: {docs URL}`, or
  `// WS wss://{host}/{path}` then `// Docs: {docs URL}` for a WebSocket leaf;
  `WS` pairs only with `wss://`, and HTTP verbs only with `http(s)://`). Checked
  by `pnpm run lint:endpoints` (`scripts/check-endpoint-comments.mjs`); the docs
  hostname must be on the provider's allow-list. For overloaded endpoints,
  comment the default path.
- **endpoint-docs.tsv row (docs inventory, not lint-enforced)** — also add a
  matching `(provider, dotPath, method, fullUrl, docsUrl)` row in
  `scripts/endpoint-docs.tsv` (written/refreshed by `pnpm run endpoint-map`).
  Missing rows do not fail lint or CI; they degrade the generated README API
  Reference. Keep the tsv in sync when adding endpoints.
- **Call shape (generated)** — a new tsv row also needs
  `pnpm run gen:call-shapes`, which re-derives
  `packages/cli/src/call-shapes.ts` (how the CLI binds each flag). When the
  generator cannot classify a placeholder it names the row and refuses; read
  the leaf and add an `OVERRIDES` entry — with a `why` — in
  `scripts/lib/call-shapes.mjs`, then regenerate.
  `pnpm run gen:call-shapes:check` runs inside `ci:local`.

  ```typescript
  // POST https://api.openai.com/v1/chat/completions
  // Docs: https://platform.openai.com/docs/api-reference/chat/create
  completions: Object.assign(async (req) => { ... }, { schema: ... })
  ```

- **WebSocket-only endpoints** (no HTTP call at all):
  1. Add one hand-written row in `scripts/endpoint-docs.tsv`: `provider`,
     `dotPath`, `WS`, `wss://host/path`, docs URL. The `dotPath` mirrors the
     URL path (kebab-case to camelCase) with no query string. Three cases the
     kebab-case rule does not cover: a path segment that is literally `ws` is
     left out (the provider's `ws` key stands for it, and the endpoint walker
     drops every `ws` key); a segment that is a dotted gRPC service name
     splits at each dot; and a PascalCase segment becomes camelCase. So
     `/ws/google.cloud.aiplatform.v1.LlmBidiService/BidiGenerateContent` is
     `google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent`. The dot
     rule is for gRPC service names only: other dotted segments keep today's
     mapping (`wan-3.0` is `wan3p0`, `swagger.json` is `swaggerJson`, `v25.0`
     is `v25`). Never run `pnpm run endpoint-map` for it: that script rewrites
     method and URL to `?` for any leaf it cannot derive.
  2. Expose an async callable at `provider.ws.<dotPath>` with `.schema`: the
     zod schema of the client message that names the model, carrying
     `// WS wss://host/path` and `// Docs: <url>` above it. The CLI resolver
     maps a `WS` row to the `ws` key (and refuses to invoke it with `usage`,
     while `describe`, `commands`, and `--help` keep working), and the endpoint
     walker walks an async leaf under `ws`.
  3. Complete the ordinary new-row chain: an exact `ENDPOINT_BILLING` record
     keyed `"WS <dotPath>"`, the two regenerated artifacts, the KIE manifest
     re-pin, and `doc-gen:<provider>`.
  4. Add a frontier row with `"transport": "websocket"` and a `note` saying how
     the session is used (resolves against the `WS` row at its `dotPath` when
     there is one, else against its `POST` row).
  5. No HAR. Polly does not record WebSocket frames: tests run against a local
     `WebSocketServer` and replay a committed transcript of real server events.

- **One endpoint per PR.**

**Wan models older than 3.0 are ignored** (operator, 2026-12-14). Do not add
endpoints, refresh rates, record or file work for Wan 2.x (for example
wan-2.7, wan2.7-t2v) on any provider, even when one appears on a frontier
board. Wan 3.0 and newer are in scope. Endpoints that already shipped stay;
removing them is a Breaking change, which ships only in a minor and only on
the operator's word.

## Development Workflow

Every phase of the dev loop is one `pnpm` command. Format/lint gates are also
wired into `dev:preflight`, so you don't need a separate hook step.

When editing files under `shared/provider-src/` or another canonical vendoring
source, run `pnpm run gen:shared` before linting so generated provider copies
stay in sync. `pnpm run lint` includes `gen:shared:check` and fails on drift.

| #   | Phase            | Command                                                                                                                                                                                                   |
| --- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Implement        | _(edit code — types, schema, factory, integration test)_                                                                                                                                                  |
| 2   | Record fixtures  | `pnpm run dev:record -- tests/integration/<file>.test.ts`                                                                                                                                                 |
| 3   | Verify replay    | `pnpm run test:provider <name-or-path>` or `pnpm run test:affected` for provider-only diffs                                                                                                               |
| 4   | Telegram preview | `pnpm run harness:telegram -- --dry-run`                                                                                                                                                                  |
| 5   | Pre-push         | `pnpm run dev:preflight:fast -- <name-or-path>` for provider work (includes the whole tests-project typecheck), `pnpm run dev:preflight:changed` for known changed-file work, or `dev:preflight` for full |
| 6   | CI dry-run       | `pnpm run ci:local`                                                                                                                                                                                       |
| 7   | Push + open PR   | `git push -u origin HEAD && gh pr create`                                                                                                                                                                 |
| 8   | CI               | _(automatic — replay suite on PR; Telegram per changed recording on every push)_                                                                                                                          |

**Escape hatches**

- `pnpm run dev:rerecord -- tests/integration/<file>.test.ts` — destructive
  re-record of an existing HAR. Requires a file filter (`POLLY_FORCE_ALL=1`
  overrides the guard).
- `pnpm run check:op` — confirm 1Password is resolving `.env`
  before recording.
- `pnpm run harness` — local HAR viewer at `localhost:3475`.
- `pnpm run harness:telegram -- --dry-run` — write
  `harness-telegram-messages.json` without sending. On every push (any branch) CI sends
  these same per-endpoint HTML messages when Telegram secrets are present.
- `pnpm run harness:screenshot:media` — generate a media-only PNG of the harness
  viewer locally, useful when iterating on `har-viewer.html` rendering.

### CI jobs

- **test** (every branch push) — guards against cassette re-recording
  (`POLLY_MODE` must be `replay`), then audit + generated-example drift check +
  generated-README drift check (`doc-gen:check`, which must precede the build
  because `pnpm run build` ends in `doc-gen`) + the README code-block type
  check (`check:readme-types`: every `ts` / `typescript` block of the
  generated provider READMEs and of the hand-written docs in
  `EXTRA_DOCUMENTS`, compiled against provider source) + build + verify
  artifacts +
  the packed-provider type check (`check:packed-types`: every provider packed
  and imported by a node16 consumer with `skipLibCheck: false`) + the
  supported-runtimes check (`check:runtimes`: the packed packages on the oldest
  Node each `engines` allows, Bun, Deno and `workerd`; known gaps in
  `docs/runtimes.md`) + the tests-project typecheck (`typecheck:tests`) + lint.
- **replay** and **inventory** (every branch push) run Polly.js replay
  across three Vitest shards and reject missing or duplicate files.
  Together with **test** this covers `ci:local` plus `check:runtimes`,
  which stays out of `ci:local` because it downloads the runtimes.
- **endpoint-telegram** (every push, any branch) — diffs recordings since the previous push
  and sends one Telegram message per changed recording (full headers, payloads,
  response, inline media). Skips cleanly when nothing changed, and leaves out a
  recording whose answers and their times are the ones the base already had.

The harness report/screenshot is no longer run in CI — it is a local-only tool
(`pnpm run harness`, `harness:report`, `harness:screenshot`).

<!-- BEGIN BEADS INTEGRATION v:1 profile:minimal hash:970c3bf2 -->

## Beads Issue Tracker

This project uses **bd (beads)** for issue tracking. Run `bd prime` to see full workflow context and commands.

### Quick Reference

```bash
bd ready              # Find available work
bd show <id>          # View issue details
bd update <id> --claim  # Claim work
bd close <id>         # Complete work
```

### Rules

- Use `bd` for ALL task tracking — do NOT use TodoWrite, TaskCreate, or markdown TODO lists
- Run `bd prime` for detailed command reference and session close protocol
- Use `bd remember` for persistent knowledge — do NOT use MEMORY.md files

**Architecture in one line:** issues live in a local Dolt DB; sync uses `refs/dolt/data` on your git remote; `.beads/issues.jsonl` is a passive export. See https://github.com/gastownhall/beads/blob/main/docs/SYNC_CONCEPTS.md for details and anti-patterns.

## Agent Context Profiles

The managed Beads block is task-tracking guidance, not permission to override repository, user, or orchestrator instructions.

- **Conservative (default)**: Use `bd` for task tracking. Do not run git commits, git pushes, or Dolt remote sync unless explicitly asked. At handoff, report changed files, validation, and suggested next commands.
- **Minimal**: Keep tool instruction files as pointers to `bd prime`; use the same conservative git policy unless active instructions say otherwise.
- **Team-maintainer**: Only when the repository explicitly opts in, agents may close beads, run quality gates, commit, and push as part of session close. A current "do not commit" or "do not push" instruction still wins.

## Session Completion

This protocol applies when ending a Beads implementation workflow. It is subordinate to explicit user, repository, and orchestrator instructions.

1. **File issues for remaining work** - Create beads for anything that needs follow-up
2. **Run quality gates** (if code changed) - Tests, linters, builds
3. **Update issue status** - Close finished work, update in-progress items
4. **Handle git/sync by active profile**:

   ```bash
   # Conservative/minimal/default: report status and proposed commands; wait for approval.
   git status

   # Team-maintainer opt-in only, unless current instructions forbid it:
   git pull --rebase
   git push
   git status
   ```

5. **Hand off** - Summarize changes, validation, issue status, and any blocked sync/commit/push step

**Critical rules:**

- Never run bd dolt push: the city's beads-maintenance loop owns remote beads sync, and a hand push races it; native bd updates and closes are enough.
- Explicit user or orchestrator instructions override this Beads block.
- Do not commit or push without clear authority from the active profile or the current user request.
- If a required sync or push is blocked, stop and report the exact command and error.
<!-- END BEADS INTEGRATION -->
