# Apicity in Rust

Every Apicity endpoint, the `apicity` command line and the `apicity-paygate`
program, written in Rust. JavaScript, TypeScript and Rust clients are generated
from the same description of the endpoints, and all of them run the same core.

|                    |                                                                                |
| ------------------ | ------------------------------------------------------------------------------ |
| Endpoints          | 2,161 of 38 providers: all that the TypeScript packages have                   |
| Command lines      | `apicity` and `apicity-paygate`, one binary each, without Node                 |
| JavaScript clients | `bindings/js`: ES modules over the core as WebAssembly, with `.d.ts`           |
| Rust client        | `bindings/rust/apicity`: a blocking method for every endpoint                  |
| Libraries          | `@apicity/cost` and `@apicity/har`, as Rust crates and as generated JavaScript |

The TypeScript packages in `packages/` are still here and unchanged. They are
what the Rust is held against.

## Use it

```bash
cd rust
cargo build --release
./target/release/apicity --help
./target/release/apicity describe openai v1.chat.completions --method POST
```

```js
import { createOpenAi } from "@apicity/rust-bindings/openai";

const openai = createOpenAi({ apiKey: process.env.OPENAI_API_KEY });
const answer = await openai.post.v1.chat.completions({
  model: "gpt-5",
  messages: [{ role: "user", content: "Say hello." }],
});
```

```rust
let openai = apicity::openai::OpenAi::from_env()?;
let answer = openai.post().v1().chat().completions(
    None,
    json!({"model": "gpt-5", "messages": [{"role": "user", "content": "Say hello."}]}),
)?;
```

The first call or schema judgment loads the core automatically. Node 18
and newer, Bun and Deno use embedded bytes. Workers use a static import
of a compiled WebAssembly module. See [runtime coverage](../docs/runtimes.md)
and [bundle sizes and startup](suite/loading.md). Nothing here is published
to npm or crates.io.

### Supplying credentials for one request in Rust

The blocking clients accept synchronous callbacks that are `Send + Sync + 'static`.
Each callback takes precedence over stored credentials. Returning an error stops
the request before the client opens a connection.

OpenF1 asks for a fresh token on every GET. An empty string omits the
`Authorization` header. The call to `POST /token` skips the callback.

```rust
let mut openf1 = apicity::openf1::OpenF1::new();
openf1.set_token_provider(move || tokens.current()); // apicity::Result<String>
let drivers = openf1.v1().drivers(None)?;
```

Polymarket calls the signer once per CLOB L2 request. It receives a
`&serde_json::Value` with `method`, `requestPath` without the query, and
`timestamp` in Unix seconds. When there is a body, `body` holds the exact
string the client will send. Return a JSON object with `address`, `signature`,
`apiKey`, `passphrase` and `timestamp`. All five are strings, with a number
also accepted for `timestamp`. Private-key order signing is separate.

```rust
let mut market = apicity::polymarket::Polymarket::new();
market.set_clob_l2_header_signer(move |request| signer.headers(request));
let orders = market.get().clob().data().orders(None)?;
```

## How it fits together

`migrate/` asks the built TypeScript packages what they do with every
endpoint and writes the answers to `spec/`. The core runs that spec. It does no
I/O itself: it says which request to send and is told what came back, so the
same code serves the blocking transport, the command line and WebAssembly.

| Crate                                                    | What it does                                                           |
| -------------------------------------------------------- | ---------------------------------------------------------------------- |
| `apicity-core`                                           | builds and signs requests, reads answers, the SDK's pay gate, sessions |
| `apicity-spec`                                           | the spec, embedded                                                     |
| `apicity-check`, `apicity-script`                        | judge a request as the packages' zod schemas do                        |
| `apicity-transport`                                      | sends the core's requests: HTTP, streams, WebSocket                    |
| `apicity-cost`, `apicity-har`                            | the two libraries                                                      |
| `apicity-cli`, `apicity-paygate`, `apicity-node`         | the two programs, and what they keep of Node's wording                 |
| `apicity-codegen`                                        | writes `bindings/`                                                     |
| `apicity-wasm`, `-cost-wasm`, `-har-wasm`, `apicity-abi` | the WebAssembly modules behind the JavaScript                          |
| `apicity-test`, `apicity-vectors`                        | the test runner, and what the crates' tests share                      |

## Test it

`apicity-test` is the test suite in Rust. It replays what the TypeScript
packages did, every recording in `tests/recordings`, and the captured Vitest
calls in `rust/spec/suite`.

### What a push waits for

CI checks every branch push, including drafts. The endpoint report needs
the push event. Open a draft early to get Rust checks. A topic branch
without a PR gets CI alone.

The Rust workflow checks pull requests that touch `rust/`, its workflow
or the shared inventory helper `.github/scripts/test-shards.mjs`.
GitHub tests the whole PR diff against the path filter, so a later push
that only changes other files still gets Rust checks. The PR run builds
the merge with main. At delivery its tree matches the tested head because
the gate requires that head to contain current main. Rust also checks those
paths on pushes to main and stable. Each main commit keeps its own run
even if a second change lands immediately.

The Linux `rust` job builds the workspace with the release panic strategy
(`abort`) and checks the rebuilt WebAssembly bindings. The Node-free and
Windows jobs use `panic=unwind` for both the programs and their tests so
they can share compiled dependencies. The Node-free build selects the test
targets and `apicity-test`. Cargo also builds the two command lines for their
integration tests. Since PR #1331 no job tests `panic=abort` on Windows.
Any job that ships a Windows program must build and test that profile.

The Linux, Node-free and Windows builds restore the registry and compiled dependencies by
runner image and architecture, Rust version, release flags, lockfile,
workspace manifest and WebAssembly build script. Only a successful push
job on main can save a miss. It first removes workspace outputs for both
targets so the next run always builds the checked-out sources. Other refs
only restore. GitHub also scopes caches by ref, so main cannot read a
branch or pull request cache. Publishing uses no cache.

CI always builds and checks the TypeScript packages. It runs lint,
type checks and drift checks alongside three Vitest replay shards.
`inventory` rejects missing or duplicate files and prints a digest of
every file, test position and name, including skipped and repeated names.
The endpoint report waits for both paths.

A TypeScript-only change waits for CI. A change to Rust sources also
waits for Rust. For hand-written Rust, the jobs use the TypeScript packages
and fixtures from the last follow. If the PR changes the spec, bindings
or migration tools, they build the PR's TypeScript instead and
`rust-parity` also checks spec drift. The `rust` job can rebuild and
check the bindings in parallel with that check.

Three groups of four runners share the work on Linux.

- `rust-capture` records calls on the generated bindings. It retries failed
  cases with the missing exports available from the packages. `rust-suite`
  rejoins whole files in path order, assigns shared calls to the first
  file to use them and checks every compressed byte against the capture.
  A stale index fails the job and leaves the computed index in the
  `stale-capture-replacement` artifact for one day. Regenerate the ledger
  after refreshing the index.
- `rust-packed` tests installed packages twice, with and without access
  to source. `rust-suite` checks both file inventories and all gap counts
  together with the package, public API and caller results from
  `rust-parity`. The latter also checks the runtimes and browser bundles.
- `rust-oracle` runs the two actual TypeScript command lines against
  the stored answers with `APICITY_ORACLE=node` and only loopback. It
  partitions Cargo's current list by exact test name. Live comparison catches
  stale answers that replay from the committed files alone cannot detect.
  The shards can restore the Node-free dependency cache and never save.

In run 53258265930 the last TypeScript shard finished after 336 s. The
capture and packed checks including the join took 607 s from the push.
The single run and all three sharded inventories had the same 18,184
test names. The JavaScript capture matched all 232,196 calls byte for
byte. Checking the CLI answers took 852 s on one runner (53263133895)
and 424 s on four (53265056757), with the same 260 tests.

### Node-free run and the ledger

With Rust `1.100.1`, `node` absent from `PATH`, and a loopback-only network
jail (after `cargo fetch --locked` outside the jail), `rust/suite/pure.sh`
runs the pure-Rust suite from `rust/` and exits with an error if `node` can be
started:

```bash
cargo test --release --workspace --locked --offline
./target/release/apicity-test all
./target/release/apicity-test ledger --check
```

`apicity-test all` runs four native parts: vectors, WebSocket sessions,
recordings, and the captured Vitest suite (`apicity-test suite`). The command
line and pay-gate differential tests read their committed TypeScript answers
from `rust/spec/oracle` and start no Node unless `APICITY_ORACLE=node` or
`APICITY_ORACLE=write` is set.

A case must be able to fail. The tests refuse an answer that says "no endpoint
at", because the command never ran, and one that says "fetch failed" without
showing the address, because a wrong one would pass. Many endpoints go to a host
of their own whatever `--base-url` says. Such a case needs `--verbose`, which
prints the method and the address, or `APICITY_HAR_CAPTURE=all`, which records
the headers and the body too; the sweeps over every endpoint add the second
themselves. A case that is about the refusal goes into the short list in
`crates/apicity-cli/tests/common/blank.rs`, with its reason.

For a warm edit to one crate, run `bash rust/suite/pure.sh -p apicity-cost`
from the repository root with the same prerequisites. Substitute the Cargo
package name you changed. Use the same profile settings for the initial
build and each iteration. CI sets `CARGO_PROFILE_RELEASE_LTO=false`,
`CARGO_PROFILE_RELEASE_CODEGEN_UNITS=16` and
`CARGO_PROFILE_RELEASE_PANIC=unwind` for this job.

This runs the crate's tests, rebuilds the replay program and checks the
ledger. It uses `cargo tree --invert` to find which of the three modules
depend on the crate. For example, `apicity-test suite --module cost`
selects whole Vitest files by captured calls, including setup calls,
regardless of the file's name. Multiple `--module` flags select their
union. If there is no matching module, the script replays every file.

On a warm Linux runner (run 53259798335), a one-file edit in `apicity-cost`
took 33.6 s including 3.9 s to replay 369 files. After a second edit,
`bash rust/suite/pure.sh` took 146.9 s, including 131.7 s for Cargo and
15.2 s for `apicity-test all`. Use the full command for verification.

`rust/suite/ledger.tsv` is generated (`./target/release/apicity-test ledger --write`,
run by `pnpm run rust:follow`) with one row per Vitest file under
`tests/{integration,functional,unit}/**/*.test.{ts,tsx}`: path, SHA-256, total
tests, replayed, mapped, excused, and open. Hand-written excuses live under
`rust/suite/reasons/<name>.tsv` (`file`, `test` or `*`, `code`, `sentence`)
and Rust test maps under `rust/suite/maps/<name>.tsv` (`file`, `test` or `*`,
`<path to .rs>::<fn name>`; for command-line tests,
`rust/crates/apicity-cli/tests/cli/<name>.rs::<fn name>`). Allowed codes (closed list): `zod-object`,
`typescript-export`, `typescript-internal`, `typescript-types`,
`documented-difference`, `data`, `javascript-tool`, `live-provider`,
`run-dependent`, and `open` (temporary, naming the child bead). A test whose
capture result is `failed` cannot take a final code (Rule L-1): only `open` or
`documented-difference` quoting a line from the accepted differences list here.
What is permanently excused by class: tests of JavaScript tooling, the Polly
recording harness, and recording helpers (`javascript-tool`), pure TypeScript
type tests (`typescript-types`), and opt-in live provider captures
(`live-provider`). Run `./target/release/apicity-test ledger --status` to print
totals without failing.

### Oracle and bindings checks (require Node)

```bash
APICITY_ORACLE=node APICITY_TEST_ROUND=1 cargo test --release -p apicity-cli \
  --test cli -- grammar:: odd_requests::   # other random calls than usual
node bindings/js/test/vectors.test.mjs     # the same vectors in JavaScript
```

`bindings/js/test` has five more: `cost`, `har`, `sessions`, `members` and
`answers`. The last holds every answer type of the `.d.ts` files against the
packages' own, and `npx tsc -p rust/bindings/js/tsconfig.json` compiles them.
It and the tests of the command lines need the TypeScript packages, so build
those first (`pnpm install && pnpm run build` at the root).

The project's own vitest suite also runs on the generated JavaScript in place
of the packages:

```bash
npx vitest run --config rust/suite/vitest.config.mjs
```

There 104 of its 17,884 tests fail; on the packages none does. 94 use `.schema`
as a zod object, 3 change `PRICING` while they run, 5 hold a function from
inside the KIE package against the error class of the bindings, one looks for a
header name of S3 in the caller's capitals, and one knows the random number
that Polymarket's package signs with.

No test reaches a provider. The scripts here empty their environment first, so
no key in your shell gets into a test or a file. The tests that start the
command lines refuse to run without a network jail. On macOS they use
`sandbox-exec`. On Linux use `docker run --network none`, or start a network
namespace with only loopback. From `rust/`, after building the TypeScript
packages, compile first so Cargo can fetch dependencies outside the jail.

```bash
cargo test --release -p apicity-cli --no-run
unshare -rn sh -c 'ip link set lo up && cargo test --release --offline -p apicity-cli'
```

On Windows, `cargo test --release --workspace` runs every crate's unit tests,
the `apicity-paygate` differential suite against Node, and the Windows CLI
integration tests (`crates/apicity-cli/tests/cli/windows.rs`); the Unix
differential tests require a POSIX pseudo-terminal and network jail.

## Generate it again

After each release the mayor files the daily **rust: follow main** bead.
From the repository root with dependencies installed, use Node 22.17.1
(its Unicode tables determine the spec), Rust 1.100.1 via rustup and the
`wasm32-unknown-unknown` target for that toolchain. Set `CARGO_BUILD_JOBS`
to limit parallel compilation.

```bash
pnpm run rust:follow
```

This builds the TypeScript packages, regenerates the spec with `--traces`,
updates the workspace version in `Cargo.toml` and `Cargo.lock`, fetches crates,
builds the release binaries and WebAssembly modules, generates the bindings,
captures the Vitest suite (`rust/spec/suite`), refreshes the committed Node
program oracle answers (`rust/spec/oracle` via `APICITY_ORACLE=write`), and
rewrites `rust/suite/ledger.tsv`. It then verifies spec, bindings, capture,
oracle, and ledger reproducibility and runs `rust/suite/pure.sh` with Node
absent from `PATH`, printing the minutes of each stage. Include any necessary
hand-written changes in the same PR.

CI checks the spec against the commit. It builds and tests the three
WebAssembly modules on Linux. `migrate/wasm.mjs` uses the workspace release
settings even when CI tunes the native build for faster tests. CI runs
`node --test rust/suite/loading.test.mjs` to verify that each committed
inline module matches its Workers binary. It then replaces both forms with
the runner's build before checking the rest of the generated tree.

Do not edit `spec/` or `bindings/` by hand. What the scripts cannot learn by
asking is written down in `migrate/hints.mjs`, `own-checks.mjs`,
`error-makers.mjs` and `unlisted.mjs`; each entry is checked against the
packages.

Written by hand in Rust, and so to be changed by hand when the TypeScript
changes: S3 and B2, Polymarket, five endpoints that send several requests
(three of YouTube's, one each of fal's and xAI's), the look at a request's
headers and address before it is sent, the WebSocket sessions, the pay gate,
the rules of `cost` and `har` that are no tables, and the two programs.

## What differs from the TypeScript packages

In the JavaScript clients:

- Each `.schema` uses the generated `Schema` class. It supports Standard
  Schema v1 and synchronous Rust validation. For the changes to composition,
  errors and inspection, see the [schema migration guide](suite/face/schema-breaks.md).
- Answers have the types the packages declare, under the same names. The
  events of WebSocket sessions do not: they are objects with unknown fields.
- A missing key or a bad base URL is an error at the first call. Four packages
  (alibaba, kimicoding, telegram, zaicoding) refuse to make the client, and so
  does telegram for a timeout that is not above 0.
- In a call, a field that holds `undefined` counts as left out, and `NaN` as
  `null`. In the packages, `undefined` turns off the package's own default for
  the field, and Google, KIE and Telegram refuse a field they do not know even
  then.
- `PRICING` is a copy: changing a row changes no estimate.
- S3 and B2 send your own headers with their names in lower case.

In the Rust client:

- A call blocks and there is no abort signal. Set a timeout with
  `client().set_timeout`. A stream is given to a closure item by item, which
  leaves it by returning `ControlFlow::Break(())`.

In every client and the command line:

- Whole numbers beyond 2^53 keep all their digits in a request.
- Your key is hidden in two places where a package prints it: when an answer of
  WaveSpeed's that is no JSON repeats it, and when an error answer repeats a key
  that you gave with a line break or a space at its end.
- A timeout beyond 24.8 days counts. In most packages Node's timer then ends
  the call at once.
- JSON nested deeper than 128 levels is refused (512 in a recording).
- A few malformed host names in punycode (`xn--…`) are taken where Node refuses
  them, or the other way round. No registry gives out such a name.
- A value of a type the endpoint does not take, or a required field left out,
  can end differently. The TypeScript package then often fails before it sends
  anything, where Rust sends what it was given. With every field of every
  endpoint left out or given one of 14 odd values, 485 of 233,715 calls ended
  differently.

In the command line:

- Header values outside ASCII are refused.
- `NODE_EXTRA_CA_CERTS` works. `NODE_OPTIONS`, `NODE_TLS_REJECT_UNAUTHORIZED`
  and `NODE_USE_ENV_PROXY` have no effect.
- A recording says `"runtime": "rust"`, and requests carry other client-added
  headers than Node's.
- An answer that says it is gzip and is not always ends in an error. On Node
  22.17.1 the TypeScript command line can end with status 0 and no output
  instead, when the body arrives after the headers. Node 22.24.0 no longer does
  this.

In WebSocket sessions opened from Rust:

- Compression is not offered, a proxy is not used, and there is no abort
  signal: use `timeout` and `close()`.

## Benchmarks

Measured on 2026-12-29 against `main` at 6e0e65fe6 (0.34.5 and the fixes after
it), on an Apple M1 Pro with Node 22.17.1 and Rust 1.100.1. Other programs were
running: the load average was 4 to 5 on ten cores. No figure holds a network:
calls go to a server on the same machine or to a stand-in for `fetch`.

The command line, from the start of the process to its end, median of 40 runs:

| Command                          | TypeScript |    Rust | Faster |
| -------------------------------- | ---------: | ------: | -----: |
| `version`                        |      64 ms |  3.3 ms |    20× |
| `commands --provider openai`     |     113 ms |  4.0 ms |    28× |
| `commands --json`                |     116 ms | 19.1 ms |     6× |
| `describe anthropic v1.messages` |     151 ms |  4.3 ms |    35× |
| `describe fal v1.queue.submit`   |     214 ms |  7.6 ms |    28× |
| a GET                            |     179 ms |  4.4 ms |    40× |
| a POST                           |     183 ms |  4.5 ms |    41× |

Node alone takes 32 ms to start. `commands --json` holds 79 MB of memory at
most in TypeScript and 35 MB in Rust. The Rust program is one file of 12 MB.

Inside a running process Rust is not faster everywhere:

| Work                                          | TypeScript |   Rust | Generated JavaScript |
| --------------------------------------------- | ---------: | -----: | -------------------: |
| Build a request and read its answer           |    14.2 µs | 8.6 µs |              41.5 µs |
| of which the stand-in for `fetch`             |     8.1 µs |   none |               7.9 µs |
| Estimate what a call costs                    |     1.2 µs | 3.8 µs |              16.1 µs |
| Read a recording and scrub it                 |     193 µs |  94 µs |               221 µs |
| Load `quo` and make a first call, new process |      51 ms |      – |                41 ms |
| Load `openai` and make a first call, the same |      64 ms |      – |                44 ms |
| Load `fal` and make a first call, the same    |     121 ms |      – |                57 ms |

- Per call Rust and TypeScript are about level: the stand-in also reads the
  JSON of the answer, which is half of Rust's 8.6 µs.
- The generated JavaScript loads sooner and is slower per call, since every
  call crosses into WebAssembly as JSON. A provider's answer takes tens of
  milliseconds at least, beside which neither shows.
- Estimates are slower in Rust. Many price rules are JavaScript functions in
  the package; Rust runs them in a small interpreter, and V8 compiles them.

The tests: `apicity-test all` takes 6 s for 326,688 vectors, 3,195 WebSocket
sessions and 7,528 recorded calls. The 17,884 tests of the vitest suite take
about 3 min on the TypeScript packages and 4 min on the generated JavaScript.
The 2,285 of them that replay recordings take 1 min 23 s on the packages when
run alone. The two do not check the same things, so this compares the wait, not
the work.

```bash
node bench/cli.mjs                         # the command lines
./target/release/apicity-test bench        # a call, in Rust
node bench/sdk.mjs ts                      # and in JavaScript: ts or wasm
./target/release/apicity-test bench-library
node bench/library.mjs ts                  # estimates and recordings
node bench/load.mjs                        # the first call of a new process
```

## What stays JavaScript for good

TypeScript users need the package declarations and the type definitions
they come from. JavaScript implements factories, callable namespaces,
`.schema`, `.example`, error classes, loading WebAssembly, fetch and WebSocket,
stream iterators, retry and fallback around callers' functions, and the
pay-gate bin. The generated `Schema` asks Rust to validate a value. The
migration tracks callers that use a schema as a zod object separately.

Keep checks of the bindings themselves, including type assertions, the
export report, packed consumers, runtime and README checks, Polly and the
recordings. The test expectations live in Vitest. The npm pack, release
and verification scripts, HAR viewer and Telegram report also stay here.

### Schema types

The index and the `/zod` entry export the same schema instances. Import
`SchemaTypes` from either entry to read the input and output types. For
example, a field with a default can be optional on input and required in
the result of `parse` or the success branch of `safeParse`.

```ts
import {
  BinanceAvgPriceRequestSchema as price,
  type SchemaTypes,
} from "@apicity/binance/zod";

type Input = SchemaTypes<typeof price>["input"];
type Output = SchemaTypes<typeof price>["output"];
const input: Input = { symbol: "ETH" };
const output: Output = price.parse(input);
const result = price["~standard"].validate(input);
```

`validate` uses the same synchronous check and returns `{ value }` or
`{ issues }`. The optional Standard Schema `types` member is for inference.
During migration, `migrate/schema-types.mjs` reads the built package
declarations with TypeScript and writes both types and the public `/zod`
aliases to `spec/schema-types/`. The generator emits these as declarations
only. This preserves distinctions that JSON Schema cannot express and
leaves the CLI documents unchanged.

### Measuring the packed packages

From the repository root, use Node 22.17.1 and run `pnpm install --frozen-lockfile`
and `pnpm run build` first. The Rust workflow's **Select the TypeScript oracle
for the committed spec** step selects the packages, lockfile, tests and
recordings before that build. A follow measures its own commit. Other Rust
changes use the last follow's TypeScript. The commands below consume that
checkout directly. They never select a second base.

```bash
pnpm run rust:parity --check    # recompute everything and check the baselines
pnpm run rust:parity            # regenerate face/*.tsv and parity.tsv for review
```

For individual measurements, run these in order after the build.

```bash
pnpm run rust:pack
pnpm run check:runtimes -- --generated
node rust/suite/bundles.mjs
node rust/suite/start.mjs
node --test rust/suite/loading.test.mjs
pnpm run rust:face --check
pnpm run rust:callers
pnpm run rust:packed
pnpm run rust:packed --without-source
node --test rust/suite/parity.test.mjs
```

`rust:pack` replaces only `rust/target/parity/`. It stages private copies of
the built packages in `packages/` and their generated counterparts in
`generated/` under that directory. The latter depend on a single private
`@apicity/core` at the exact bindings version. The CLI stays TypeScript.
Each side has `stage/`, npm `tarballs/` and a consumer `node_modules/`
installed from those archives with external dependencies linked from the
frozen install. All manifests set `private: true`. A `prepublishOnly` check
enforces it even for npm versions that otherwise accept a dry run.

`pnpm run rust:pack -- --copy-core` exercises the alternative layout with
a runtime in each package and no shared dependency. Run `rust:pack` again
to restore the default layout. On Linux CI, `node rust/suite/browser.mjs`
uses the outputs of `bundles.mjs` to test Chromium on loopback.

`rust:face` writes the reference in `rust/suite/face/`. With `--check` it
requires an exact match. Each file lists the export subpath, name or
client path, kind, runtime type and declaration or call signatures. The
generated report is in the scratch `face/` and `diff.tsv` records both
directions of assignment. For client calls it compares arguments and
results independently of properties like `.schema`. The declaration counts
follow TypeScript value symbols, including targets of type-only re-exports.
The runtime counts come from importing both sets of modules, including
default exports. Telegram's type-only schema re-exports in the reference
count as symbols. The generated index also provides those values at runtime.
This increases `runtime.added` as `schema.declarations.absent` falls.

The scratch report `schema-diff.tsv` compares inputs and outputs separately,
in both directions, for each exported schema. It checks the Standard Schema
types, the parsed value and the success data of both sync and async methods.
The `schema.types.*.zod` counts cover the type exports of the `/zod` entries.
The schema objects themselves still differ in the general export report.

`rust:callers` runs the tests project's compiler on the packed declarations.
See scratch `tsc.txt` for all errors and `schema-errors.txt` for the estimate
based on diagnostic codes and first-line messages.

Both packed runs resolve public imports through Node's export maps. Relative
imports use the existing adapters where the generated packages provide the
requested functionality. The second run disables source fallback and blocks
loading provider and CLI source. For a file that cannot be collected, count
each runnable test from the first run once. Inspect `with-source.json` and
`without-source.json` in scratch for individual results. `schema-tests.tsv`
lists likely zod failures by test name and error message. Linux uses a
loopback-only network namespace. On other platforms disconnect external
network interfaces first.

Review changes to the reference and the counts together. Positive counts
measure outstanding work. A rising count, an unmeasured row, a new count
without a baseline or an incomplete run fails the check. Run the scripts
directly with Node if the selected checkout predates the root script names.
