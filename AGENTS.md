# Agent Instructions

This project uses **bd** (beads) for issue tracking. Run `bd prime` for full workflow context.

**opencode users:** the [`opencode-beads`](https://github.com/joshuadavidthomas/opencode-beads) plugin auto-runs `bd prime` on session start and after compaction. Add it to your user-global opencode config (e.g. `~/.config/opencode/opencode.json`: `{ "plugin": ["opencode-beads"] }`). Without it, run `bd prime` manually at the start of each session.

## Quick Reference

```bash
bd ready              # Find available work
bd show <id>          # View issue details
bd update <id> --claim  # Claim work atomically
bd close <id>         # Complete work
# Remote beads sync is owned by the city's beads-maintenance loop; never run it by hand.
```

## Dolt Sync Recovery

**Symptom:** `bd dolt pull` fails with `Error 1105: cannot merge with uncommitted changes` after a bd schema migration.

**Invariant:** the `ignored_schema_migrations` bookkeeping table must stay UNTRACKED and listed in `dolt_ignore`. `dolt_ignore` follows git-ignore semantics: it exempts only untracked tables from Dolt's merge preflight. A tracked-but-dirty bookkeeping table blocks every pull.

**Validated recovery** (the only supported procedure — it preserves all bookkeeping rows in the working set):

```sql
CALL DOLT_RM('--cached','ignored_schema_migrations');
CALL DOLT_COMMIT('-m','untrack ignored_schema_migrations');
```

NEVER `dolt add -f` / force-commit the table: that re-tracks it and re-creates the hazard on the next migration.

**Verification:** run `scripts/check-bd-dolt-sync.sh` for the repeatable scratch + live check.

## Non-Interactive Shell Commands

**ALWAYS use non-interactive flags** with file operations to avoid hanging on confirmation prompts.

Shell commands like `cp`, `mv`, and `rm` may be aliased to include `-i` (interactive) mode on some systems, causing the agent to hang indefinitely waiting for y/n input.

**Use these forms instead:**

```bash
# Force overwrite without prompting
cp -f source dest           # NOT: cp source dest
mv -f source dest           # NOT: mv source dest
rm -f file                  # NOT: rm file

# For recursive operations
rm -rf directory            # NOT: rm -r directory
cp -rf source dest          # NOT: cp -r source dest
```

**Other commands that may prompt:**

- `scp` - use `-o BatchMode=yes` for non-interactive
- `ssh` - use `-o BatchMode=yes` to fail instead of prompting
- `apt-get` - use `-y` flag
- `brew` - use `HOMEBREW_NO_AUTO_UPDATE=1` env var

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
`@apicity/free-media-upload`, `@apicity/cost`, `@apicity/har`<!-- provider-inventory:providers:end -->). Each package is self-contained with a minimal dependency
footprint: every provider depends on `zod` for endpoint `.schema` definitions,
polymarket also depends on `viem` for EIP-712 order signing, and the OpenAI,
xAI, Alibaba, Google, ElevenLabs, and fal Realtime/inference/Live server transports
use `ws`.

Method paths mirror upstream API URL paths segment-by-segment; kebab-case becomes camelCase (e.g. `/v1/chat/completions` → `openai.v1.chat.completions()`).

`.claude/CLAUDE.md` is the canonical source for project conventions. This file is the self-sufficient summary for non-Claude harnesses (opencode, other agents). If they disagree, prefer `.claude/CLAUDE.md`.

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
on pull requests (`rust`, `rust-pure`, `rust-capture`, `rust-parity`,
`rust-windows` — open a draft PR early so the `Rust` workflow runs on it) and
checks spec drift, bindings, capture, parity, and Node-free tests, but **not**
`Oracle check` (`APICITY_ORACLE=node`): a lane that wrote under
`rust/spec/oracle/` or changed what the TypeScript CLI or pay-gate answers
still owes `pnpm run rust:follow -- --stage oracle-check` (or `--verify`).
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

A PR that changes `rust/` or `.github/workflows/rust.yml` must pass all five
Rust workflow jobs (`rust`, `rust-pure`, `rust-capture`, `rust-parity`, and
`rust-windows`). Once Rust lands on `main`, Rust PRs target `main` and go
through the normal merge gate.

### What stays JavaScript for good

Keep the TypeScript declarations and the JavaScript that callers use. This
includes factories and callable namespaces, `.schema` and `.example`, error
classes, the WebAssembly loader, fetch, WebSocket, stream iterators, retry
and fallback helpers and the pay-gate bin. The generated `Schema` delegates
validation to Rust. Code that needs a zod object is a separate migration.

Keep the consumer and type tests, export reports, runtime and README checks,
Polly recordings and npm packing, release and verification scripts. After a
TypeScript build, `pnpm run rust:parity --check` compares the private tarballs
and runs both packed suites. See `rust/README.md` before updating the baselines.

## apicity CLI

apicity is driven through the `apicity` CLI on PATH, never an MCP server. Run
`apicity --help` for the command set and `apicity skill` for the agent guide
(`apicity commands`, `apicity describe`, then the call). Credentials are
configured by the operator; never request, copy, or read them.

The full reference is [`packages/cli/README.md`](packages/cli/README.md).
MCP support was removed in September 2026; [`MCP.md`](MCP.md) is the migration
note.

## Commands

```bash
pnpm install                     # Install dependencies
pnpm run build                   # Build all packages
pnpm run gen:call-shapes         # Regenerate packages/cli/src/call-shapes.ts from the endpoint sources
pnpm run gen:call-shapes:check   # Check the generated call-shape table for drift (part of ci:local)
pnpm run gen:frontier            # Regenerate the frontier registry from scripts/frontier
pnpm run gen:frontier:check      # Check the frontier registry for drift (part of ci:local)
pnpm run fetch:frontier          # Download the frontier leaderboards into scripts/frontier (manual; not in CI)
pnpm run gen:endpoint-pricing-keys # Regenerate endpoint-to-pricing-key bindings
pnpm run gen:endpoint-pricing-keys:check # Check endpoint pricing bindings for drift
pnpm run gen:t2i-prompt -- --provider <name> --format <9:16|1:1> # 2-step LLM generator for an Apicity sales creative prompt (9:16 or 1:1) for a new T2I HAR test
pnpm run lint                    # Full lint: format check + ESLint + repo checks
pnpm run lint:after-format       # Full lint minus format check; safe after pnpm run format
pnpm run lint:provider -- <name-or-path> # Scoped ESLint + provider-relevant checks
pnpm run typecheck:provider -- <name-or-path> # Fast provider typecheck; falls back to full on shared/package diffs
pnpm run check:readme-types      # Type-check every TypeScript block in the generated READMEs and hand-written docs (part of ci:local)
pnpm run check:packed-types      # After build: pack every provider, type-check a node16 consumer (part of ci:local)
pnpm run check:runtimes          # After build: run the packed packages on Node 18/20, Bun, Deno and workerd (CI step; not in ci:local)
pnpm run test:run                # Run tests once (Polly.js replay; no network)
pnpm run test:affected           # Provider tests for provider-only diffs; full fallback otherwise
pnpm run test:provider -- <name-or-path> # Typecheck + replay one provider

pnpm run dev:record -- <file>    # Safe record for a NEW test (record-missing + 1Password)
pnpm run dev:rerecord -- <file>  # Destructive re-record (file filter required)
pnpm run format:changed -- [paths...] # Prettier only changed or supplied files
pnpm run dev:preflight:fast -- <name-or-path> # Fast provider gate: scoped format+lint, whole tests-project typecheck, provider typecheck+test, cross-cutting repo-wide guard tests
pnpm run dev:preflight:provider -- <name-or-path> # Explicit alias for the fast provider gate
pnpm run dev:preflight:changed -- [paths...] # Changed-file format/lint plus full typecheck+test
pnpm run dev:preflight           # Full local gate: format + typecheck + lint:after-format + test:run
pnpm run ci:local                # Full CI-style gate: audit + gen:examples:check + gen:call-shapes:check + gen:frontier:check + gen:endpoint-pricing-keys:check + doc-gen:check + check:readme-types + build + check:packed-types + typecheck:tests + lint + test:run
pnpm run harness:telegram -- --dry-run # Preview per-endpoint Telegram messages (changed recordings)
pnpm run harness:telegram -- --all <pattern> --dry-run # Preview ANY recording by name/path substring

pnpm run check:op                # Verify 1Password service account is working
pnpm run harness                 # Local HAR viewer at localhost:3475
```

Provider-scoped commands accept either `openai`-style names or paths such as
`packages/provider/openai/src/openai.ts` and
`tests/integration/openai-chat.test.ts`. For narrow provider work, use
`pnpm run dev:preflight:fast -- <name-or-path>`; it prints
the <!-- fast-gate-steps:start -->scoped format<!-- fast-gate-step:format -->
and scoped lint<!-- fast-gate-step:lint --> steps, the whole tests-project
typecheck<!-- fast-gate-step:typecheck-tests -->, the provider typecheck and
replay<!-- fast-gate-step:test-provider -->, and the
cross-cutting repo-wide guard tests<!-- fast-gate-step:cross-cutting --><!-- fast-gate-steps:end -->
as it runs them. From inside a provider package, run
`pnpm -w run dev:preflight:fast` to infer the provider
from pnpm's `INIT_CWD`. Keep `pnpm run dev:preflight` and
`pnpm run ci:local` for shared scripts/config, package metadata, docs, test
harness changes, release prep, or any ambiguous diff that needs the full
repository gate. Changed-file commands infer from `origin/main...HEAD`,
staged/unstaged changes, and untracked files, or accept explicit paths after
`--`. Use `pnpm run typecheck:provider -- <name-or-path>` for typecheck-only
local iteration; it falls back to the full typecheck when the diff, including
staged and unstaged files, touches another package or shared package/TypeScript
config.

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

## Shared Namespaces Across Sibling Slices

**Ownership.** When one upstream family splits across two or more slices — a
model family, a sub-provider, any nested namespace more than one slice touches —
the decomposition names exactly **one** slice as the **owner** of the shared
namespace scaffold. The owner declares the namespace itself (the `Object.assign`
callable, or the object literal carrying the children) together with its own
leaf; every sibling adds a **leaf only** and declares no scaffold. Without a
named owner each sibling declares the namespace independently and the
incompatibility exists only _between_ the branches, where no single-tree gate
can see it. That is `ac-c2cc4j` `RF-1` (review finding `RR-5`): four `fal`
slices each declared `geminiOmniFlash` — one as a callable, three as an object
with a single leaf — which merges to `TS2717` plus four duplicate keys in one
object literal, and only the callable slice declared the base endpoint, so
neither direction of the repair was expressible on any branch that existed.

**Reconciliation covers counts _and_ namespace shape.** A reconciliation slice
re-derives the run's pinned counts **and** runs the cross-ref namespace
comparison over every sibling ref in its run, attaching the output to its close:

```bash
pnpm run namespace-shapes -- --base <base> --ref <ref> --ref <ref> …
```

Copying that invocation into a bead description is sufficient to widen a future
reconciliation slice's scope. `--base` is load-bearing: every slice ref carries
the whole tree, so an unbased comparison reports every pre-existing path as
shared and every pre-existing callable leaf as a collision (default:
`git merge-base` of the supplied refs, falling back to `main`). `--provider`
scopes the run, `--dir` reads a checkout instead of a ref, `--json` prints the
machine-readable report, and the exit code is `1` when any collision is
reported, so a slice can gate on it. Reading is `git show` only — nothing is
checked out or merged. `SR` (`ac-kanu4b`) is why this clause exists: it ran a
counts-only contract, found the counts clean, and correctly closed `no-op` while
a `TS2717` collision sat in four of its siblings — the right verdict on the
wrong scope. The in-tree half is
`tests/unit/provider-namespace-shape.test.ts`, which runs in every fast gate's
cross-cutting block.

## Adding a New Endpoint

Work through the standard endpoint flow: research the upstream docs → add
types/schema/factory → record a HAR fixture → verify replay → preview the
Telegram message → run the gates → open the PR (one endpoint per PR).

Two invariants worth knowing:

- **URL comment (lint-enforced)** — a 2-line comment immediately above each endpoint property in the factory (`// {METHOD} {full upstream URL}` then `// Docs: {docs URL}`, or `// WS wss://{host}/{path}` then `// Docs: {docs URL}` for a WebSocket leaf; `WS` pairs only with `wss://`, and HTTP verbs only with `http(s)://`). Checked by `pnpm run lint:endpoints`; the docs hostname must be on the provider's allow-list in `scripts/check-endpoint-comments.mjs`. For overloaded endpoints, comment the default path.
- **endpoint-docs.tsv row (docs inventory, not lint-enforced)** — also add a matching `(provider, dotPath, method, fullUrl, docsUrl)` row in `scripts/endpoint-docs.tsv` (via `pnpm run endpoint-map`). Missing rows do not fail lint/CI; they degrade the generated README API Reference.
- **Call shape (generated)** — a new tsv row also needs `pnpm run gen:call-shapes`, which re-derives `packages/cli/src/call-shapes.ts` (how the CLI binds each flag). When the generator cannot classify a placeholder it names the row and refuses: read the leaf and add an `OVERRIDES` entry — with a `why` — in `scripts/lib/call-shapes.mjs`, then regenerate. `pnpm run gen:call-shapes:check` runs inside `ci:local`.
- **WebSocket-only endpoints** (no HTTP call at all):
  1. Add one hand-written row in `scripts/endpoint-docs.tsv`: `provider`, `dotPath`, `WS`, `wss://host/path`, docs URL. The `dotPath` mirrors the URL path (kebab-case to camelCase) with no query string. Three cases the kebab-case rule does not cover: a path segment that is literally `ws` is left out (the provider's `ws` key stands for it, and the endpoint walker drops every `ws` key); a segment that is a dotted gRPC service name splits at each dot; and a PascalCase segment becomes camelCase. So `/ws/google.cloud.aiplatform.v1.LlmBidiService/BidiGenerateContent` is `google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent`. The dot rule is for gRPC service names only: other dotted segments keep today's mapping (`wan-3.0` is `wan3p0`, `swagger.json` is `swaggerJson`, `v25.0` is `v25`). Never run `pnpm run endpoint-map` for it: that script rewrites method and URL to `?` for any leaf it cannot derive.
  2. Expose an async callable at `provider.ws.<dotPath>` with `.schema`: the zod schema of the client message that names the model, carrying `// WS wss://host/path` and `// Docs: <url>` above it. The CLI resolver maps a `WS` row to the `ws` key (refusing invocation with `usage`, while `describe`, `commands`, and `--help` work), and the endpoint walker walks an async leaf under `ws`.
  3. Complete the ordinary new-row chain: an exact `ENDPOINT_BILLING` record keyed `"WS <dotPath>"`, the two regenerated artifacts, the KIE manifest re-pin, and `doc-gen:<provider>`.
  4. Add a frontier row with `"transport": "websocket"` and a `note` saying how the session is used (resolves against the `WS` row at its `dotPath` when there is one, else against its `POST` row).
  5. No HAR. Polly does not record WebSocket frames: tests run against a local `WebSocketServer` and replay a committed transcript of real server events.
- **One endpoint per PR.**

**Wan models older than 3.0 are ignored** (operator, 2026-12-14). Do not add
endpoints, refresh rates, record or file work for Wan 2.x (for example
wan-2.7, wan2.7-t2v) on any provider, even when one appears on a frontier
board. Wan 3.0 and newer are in scope. Endpoints that already shipped stay;
removing them is a Breaking change, which ships only in a minor and only on
the operator's word.

## Integration Test Recording

An integration test of what a provider answers replays recorded HTTP through Polly.js: record the answer, do not write it by hand. Recordings live under `tests/recordings/` as HAR files and are committed alongside source.

A test may stub `fetch`, a WebSocket, timers or the clock for what a recording does not show: the request a call builds (URL, headers, signature, body), local validation, and error, timeout and retry handling. Put a new test of that kind in `tests/unit/` or `tests/functional/`. Polly does not record WebSocket frames, so those tests replay a committed transcript from a local server.

Some older integration files stub too, and stay as they are. `polymarket-clob-auth-structure.test.ts` pins the clock and passes its own `fetch` to check signed requests, and `fireworks-audio-streaming.test.ts` uses a fake socket. About 60 more (every `openf1-*` and `thesportsdb-*` file, for example) pass a `fetch` that returns a hand-written answer. Do not copy that for a new endpoint: record it.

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

Two recording modes:

- **`record-missing` (default, safe)** — Only records tests whose HAR files don't exist yet. Existing recordings replay from disk. Use this when _adding_ a new test. Safe without a file filter.
- **`record` (destructive)** — Overwrites existing HAR files. Use only when intentionally re-recording. **Hard-errors if run without a test file filter** (`tests/record.mjs` enforces this). Override with `POLLY_FORCE_ALL=1` only if you really mean to re-record everything.

Workflow for a new test:

```bash
# Record only the new test's fixtures; existing HARs untouched.
pnpm run dev:record -- tests/integration/<file>.test.ts

# Verify pure replay:
pnpm run test:run tests/integration/<file>.test.ts
```

For provider-only changes, `pnpm run test:affected` reads the current git diff
(committed, staged, unstaged, and untracked files) and runs the matching
`test:provider` subset. `cli` is scoped like a provider and selects the
`cli-*` test files. It falls back to full `pnpm run test:run` for shared
scripts/config, package metadata, unit or functional tests, docs, and ambiguous
paths. Run `pnpm run test:run` directly when you need an explicit full local
replay.

**Pitfall:** `pnpm run dev:rerecord` without a file filter will refuse to run (by design). Do not set `POLLY_FORCE_ALL=1` to force it — prefer deleting the specific recording directory and re-running `dev:record` on that one test.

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

API keys resolve at runtime via the 1Password CLI (`op run --env-file=.env`). The tracked `.env` file contains 1Password references only.

## Code Conventions

- ES modules; target ES2022; strict mode; `@typescript-eslint/no-explicit-any: "error"`
- Double quotes, semicolons, trailing commas (ES5), 2-space indent, 80 char width
- PascalCase for types/interfaces/errors, camelCase for functions
- Error classes: extend `Error`, include `status` field, named `<Provider>Error`
- Prefer `interface` over `type` for object shapes
- `Record<string, unknown>` for API request/response bodies

## Gascity Handoff

Some `bd` issues are owned by `jwt-gascity[bot]@users.noreply.github.com`. Do not reassign those unless you are the bot. Use `bd search gascity` to surface interop-related work.

<!-- BEGIN BEADS INTEGRATION v:1 profile:full hash:0a1bbe8a -->

## Issue Tracking with bd (beads)

**IMPORTANT**: This project uses **bd (beads)** for ALL issue tracking. Do NOT use markdown TODOs, task lists, or other tracking methods.

### Why bd?

- Dependency-aware: Track blockers and relationships between issues
- Git-friendly: Dolt-powered version control with native sync
- Agent-optimized: JSON output, ready work detection, discovered-from links
- Prevents duplicate tracking systems and confusion

### Quick Start

**Check for ready work:**

```bash
bd ready --json
```

**Create new issues:**

```bash
bd create "Issue title" --description="Detailed context" -t bug|feature|task -p 0-4 --json
bd create "Issue title" --description="What this issue is about" -p 1 --deps discovered-from:bd-123 --json
```

**Claim and update:**

```bash
bd update <id> --claim --json
bd update bd-42 --priority 1 --json
```

**Complete work:**

```bash
bd close bd-42 --reason "Completed" --json
```

### Issue Types

- `bug` - Something broken
- `feature` - New functionality
- `task` - Work item (tests, docs, refactoring)
- `epic` - Large feature with subtasks
- `chore` - Maintenance (dependencies, tooling)

### Priorities

- `0` - Critical (security, data loss, broken builds)
- `1` - High (major features, important bugs)
- `2` - Medium (default, nice-to-have)
- `3` - Low (polish, optimization)
- `4` - Backlog (future ideas)

### Workflow for AI Agents

1. **Check ready work**: `bd ready` shows unblocked issues
2. **Claim your task atomically**: `bd update <id> --claim`
3. **Work on it**: Implement, test, document
4. **Discover new work?** Create linked issue:
   - `bd create "Found bug" --description="Details about what was found" -p 1 --deps discovered-from:<parent-id>`
5. **Complete**: `bd close <id> --reason "Done"`

### Quality

- Use `--acceptance` and `--design` fields when creating issues
- Use `--validate` to check description completeness

### Lifecycle

- `bd defer <id>` / `bd supersede <id>` for issue management
- `bd stale` / `bd orphans` / `bd lint` for hygiene
- `bd human <id>` to flag for human decisions
- `bd formula list` / `bd mol pour <name>` for structured workflows

### Auto-Sync

bd automatically syncs via Dolt:

- Each write auto-commits to Dolt history
- No manual export/import needed!

**Architecture in one line:** issues live in a local Dolt DB; sync uses `refs/dolt/data` on your git remote; `.beads/issues.jsonl` is a passive export. See https://github.com/gastownhall/beads/blob/main/docs/SYNC_CONCEPTS.md for details and anti-patterns.

### Important Rules

- ✅ Use bd for ALL task tracking
- ✅ Always use `--json` flag for programmatic use
- ✅ Link discovered work with `discovered-from` dependencies
- ✅ Check `bd ready` before asking "what should I work on?"
- ❌ Do NOT create markdown TODO lists
- ❌ Do NOT use external issue trackers
- ❌ Do NOT duplicate tracking systems

For more details, see README.md and docs/QUICKSTART.md.

## Session Completion

**When ending a work session**, you MUST complete ALL steps below. Work is NOT complete until `git push` succeeds.

**MANDATORY WORKFLOW:**

1. **File issues for remaining work** - Create issues for anything that needs follow-up
2. **Run quality gates** (if code changed) - Tests, linters, builds
3. **Update issue status** - Close finished work, update in-progress items
4. **PUSH TO REMOTE** - This is MANDATORY:
   ```bash
   git pull --rebase
   git push
   git status  # MUST show "up to date with origin"
   ```
5. **Clean up** - Clear stashes, prune remote branches
6. **Verify** - All changes committed AND pushed
7. **Hand off** - Provide context for next session

**CRITICAL RULES:**

- Work is NOT complete until `git push` succeeds
- NEVER stop before pushing - that leaves work stranded locally
- NEVER say "ready to push when you are" - YOU must push
- If push fails, resolve and retry until it succeeds

<!-- END BEADS INTEGRATION -->

<!-- BEGIN BEADS CODEX SETUP: generated by bd setup codex -->

## Beads Issue Tracker

Use Beads (`bd`) for durable task tracking in repositories that include it. Use the `beads` skill at `.agents/skills/beads/SKILL.md` (project install) or `~/.agents/skills/beads/SKILL.md` (global install) for Beads workflow guidance, then use the `bd` CLI for issue operations.

### Quick Reference

```bash
bd ready                # Find available work
bd show <id>            # View issue details
bd update <id> --claim  # Claim work
bd close <id>           # Complete work
bd prime                # Refresh Beads context
```

### Rules

- Use `bd` for all task tracking; do not create markdown TODO lists.
- Run `bd prime` when Beads context is missing or stale. Codex 0.129.0+ can load Beads context automatically through native hooks; use `/hooks` to inspect or toggle them.
- Keep persistent project memory in Beads via `bd remember`; do not create ad hoc memory files.

**Architecture in one line:** issues live in a local Dolt DB; sync uses `refs/dolt/data` on your git remote; `.beads/issues.jsonl` is a passive export. See https://github.com/gastownhall/beads/blob/main/docs/SYNC_CONCEPTS.md for details and anti-patterns.

<!-- END BEADS CODEX SETUP -->
