# Runtimes

Every provider package is ESM and runs on Node 18 or newer, Cloudflare Workers,
Deno and Bun. The CLI needs Node 20 or newer.

CI checks this on every push with `pnpm run check:runtimes`. It packs the
packages the way npm ships them, imports every entry point on each runtime and
makes seven calls against a local server: a call with no key, a signed S3 call, a
file upload, a signed Polymarket call and three realtime sockets. Other endpoints
are not called there.

| Runtime            | Version CI runs        |
| ------------------ | ---------------------- |
| Node, providers    | 18.0.0, and 20.0.0     |
| Node, CLI          | 20.0.0                 |
| Bun                | 1.5.0                  |
| Deno               | 2.9.10                 |
| Cloudflare Workers | `workerd` 1.20261223.1 |

The replay tests run on Node 22.

## Known gaps

**Node 18** has no global `File` or `crypto`. These need Node 20:

- `kie`: `post.api.fileStreamUpload`. `fileUrlUpload` and `fileBase64Upload` do
  not use `File`.
- `polymarket`: CLOB calls signed with your API key.

**Node 18 and 20** have no global `WebSocket`. These need Node 22:

- `xai`: `ws.v1.realtime`. `connectXaiRealtime` from `@apicity/xai/realtime`
  works on Node 18.
- `fireworks`: `ws.inference.v1.audio.transcriptions.streaming`, unless you pass
  a `WebSocket` implementation to `createFireworks`.

**Cloudflare Workers**

- `b2`, `cost`, `har`, `kie`, `s3` and `xai` import Node built-in modules.
  Workers offers those by default from compatibility date 2026-08-04. With an
  earlier date, set the `nodejs_compat` flag.
- A socket cannot carry a header there, so `xai` `ws.v1.realtime({ model })`
  sends the token as the `xai-client-secret.<token>` subprotocol, as in a
  browser. Pass it an ephemeral `token` from `post.v1.realtime.clientSecrets`.
- The `/realtime` subpaths of `alibaba`, `elevenlabs`, `fal`, `google`, `openai`
  and `xai` load, but cannot open a socket: they use the `ws` package, which
  does not run there.

Bun and Deno have no known gaps.

## Changing a runtime

The versions and the gaps live in `scripts/lib/runtimes.mjs`. The check fails
when a gap appears and also when one closes, so update this page with it. It
runs on linux-x64 and keeps the runtimes, about 670 MB unpacked, under
`node_modules/.cache`.
