# Runtimes

Every provider package is ESM and runs on Node 18 or newer, Cloudflare Workers,
Deno and Bun. The CLI needs Node 20 or newer.

CI checks this on every push with `pnpm run check:runtimes`. It packs the
packages the way npm ships them, imports every entry point on each runtime and
makes seven calls against a local server. These cover a keyless call, signed S3, a
file upload, a signed Polymarket call and three realtime sockets. Other endpoints
are not called there. Before the calls it exercises synchronous schema
validation, a cost calculation and HAR response parsing.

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

## Private generated packages

The Rust workflow's `rust-parity` job tests the installed generated
tarballs with the same CLI and runtime checks as above. No consumer calls
`init()`. To reproduce the check after a TypeScript build, run
`pnpm run rust:pack` and `pnpm run check:runtimes -- --generated` with
Node 22.17.1.

| Runtime            | How the first synchronous use works                                                                                                    |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Node 18 and newer  | Decode the bundled base64 with `Buffer.from` or `Uint8Array.fromBase64`, then compile and instantiate synchronously.                   |
| Bun and Deno       | Use the same embedded bytes and synchronous WebAssembly APIs. An `atob` fallback covers runtimes without either decoder.               |
| Cloudflare Workers | The `workerd` condition selects a static `.wasm` import. The runtime supplies a compiled module and the first use creates an instance. |

Creating a client, reading constants and constructing errors require no
compilation. The first `parse` or `safeParse` loads the provider core.
Cost and HAR each have their own module. The default bundles need no file
beside the JavaScript. Workers need a bundler that handles
[static WebAssembly imports](https://developers.cloudflare.com/workers/wrangler/bundling/).
Their generated entry points load without Node compatibility. Capturing
HAR files to disk still requires a Node filesystem.

The generated KIE upload and signed Polymarket checks pass on Node 18.
The xAI feed still needs a WebSocket implementation on Node 18 and 20
(`Socket is not a constructor`). The Workers realtime subpath still fails
with `WebSocket is not a constructor`. The two sets of expected failures
are checked independently, including their error text.

In the [Chromium test](https://github.com/justintanner/apicity/actions/runs/53222930697),
both the main thread and a module worker ran the bundled schema synchronously.
See the [sizes and browser limits](../rust/suite/loading.md) before adding
schema validation to a browser bundle.

## Changing a runtime

The versions and the gaps live in `scripts/lib/runtimes.mjs`. The check fails
when a gap appears and also when one closes, so update this page with it. It
runs on linux-x64 and keeps the runtimes, about 670 MB unpacked, under
`node_modules/.cache`.
