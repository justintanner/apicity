import { existsSync } from "node:fs";
import path from "node:path";
import { repoRoot } from "./provider-scope.mjs";

/**
 * Cross-cutting repo-wide guards cover invariants that provider-scoped fast
 * gates do not select consistently. Recording-enumeration guards walk the
 * ENTIRE tests/recordings corpus and compare it with a hardcoded allowlist.
 * Because they are not named after a single provider, provider-scoped runs skip
 * them:
 *
 *   - `test:provider <name>` resolves only `<name>*.test.ts`, in the top level
 *     of `tests/integration`, `tests/functional`, and `tests/unit`
 *   - `dev:preflight:fast` runs `test:provider` for one provider
 *   - `test:affected` runs `test:provider` per touched provider in providers mode
 *
 * So a recording added/removed under ONE provider (which classifies as a
 * provider-scoped diff) slips past the fast gate even though it can break these
 * whole-corpus assertions — exactly how a new googleflow upload recording that
 * was missing from the allowlist reached main and went red in full CI, which in
 * turn suppressed the endpoint-telegram notification (ac-05hrc / ac-stb7o).
 *
 * `tests/unit/retired-input-images.test.ts` checks both integration sources
 * and recorded requests. A pinned URL can name a retired image outside the
 * legacy folder, and a helper can hide the URL from the test (ac-jq2uia).
 *
 * Surface-inventory guards compare committed TSV artifacts against the live
 * endpoint surface (e.g. endpoint-cost-tiers). Those are not provider-named
 * either, so without this list a bead that adds an endpoint can ship without its
 * cost-tier row and only go red in full CI on main (ac-t2gfln).
 *
 * The endpoint-billing guard requires reviewed exact-row billing records,
 * owned unpriced exceptions and agreement with the paid-endpoint registry.
 * It also pins the generated billing TSV (ac-qky8c5).
 *
 * Source-pin guards hash cross-provider files into a frozen manifest.
 * `tests/unit/kie-pricing-reconciliation.test.ts` pins
 * `packages/provider/cost/src/slugs.ts` and `scripts/endpoint-docs.tsv` among
 * six source files. A diff confined to `packages/provider/cost/**` classifies as
 * the `cost` scope, whose 13 tests do not include this guard, so the pin can go
 * stale and fail only in full CI on main — exactly what `92323c18` repaired by
 * hand (ac-bwk953).
 *
 * The registry-parity guards compare cross-provider registries for key parity.
 * `tests/unit/cost-slugs.test.ts` requires `MODEL_SLUGS.fal` and `PRICING.fal`
 * to have identical key sets, a `MODEL_DISPLAY` entry for every slug in every
 * provider, every `PRICING.kie` key to resolve through both `modelSlug` and
 * `modelDisplay`, and `MODEL_SLUGS.googleflow` to key exactly to
 * `MODEL_DISPLAY.googleflow`. Those span providers, but the file is named after
 * none of them, so only the `cost` scope selects it: a `fal` bead that prices a
 * model without slugging it passes `dev:preflight:fast -- fal` and goes red only
 * in full CI (ac-y39i64). `tests/unit/cost-pricing.test.ts` asserts the mirror
 * direction — every registered `MODEL_SLUGS` entry has a `PRICING` entry, under
 * an explicit unpriced allowlist — and has the identical selection gap, so a
 * provider-scoped diff that registers a slug with no rate would otherwise still
 * pass the fast gate (ac-kabm2y).
 *
 * Credential-wiring guards assert that a recording's request host and the
 * credential its replaying test is wired to agree.
 * `tests/unit/recording-credential-hosts.test.ts` requires every `api.fal.ai`
 * recording to be replayed by a call site using `process.env.FAL_ADMIN_API_KEY`
 * and every `fal.run` / `queue.fal.run` / `rest.fal.ai` / `v3b.fal.media`
 * recording to use `process.env.FAL_API_KEY`. Replay never contacts fal, so a
 * miswired credential passes every gate and only fails the next `dev:record`
 * against a paid account. Association is file-scoped, so a fal test file must
 * use exactly one `FAL_*` credential; a file with zero or two distinct
 * expressions fails loudly rather than being guessed at. The file is
 * deliberately not named after a provider, so no provider scope selects it and
 * this registry entry is what runs it (ac-wt8fzl).
 *
 * The doc-inventory guards pin agent-facing prose to the repository itself.
 * `tests/unit/provider-inventory-docs.test.ts` derives the provider list and
 * the `build:*` / `doc-gen:*` alias sets from disk and fails
 * `.claude/CLAUDE.md`, `AGENTS.md`, or `README.md` when any of them stops
 * naming what ships. Adding a provider is a provider-scoped diff, so no
 * provider scope selects this guard; without the entry the overview drifted to
 * naming 23 of 29 providers and `googleflow` shipped with no `build:` alias at
 * all (ac-gk1mlr, ac-qclky0, ac-e1h1yj).
 *
 * The export-surface guard pins what each provider actually publishes.
 * `tests/unit/provider-export-surface.test.ts` walks every `src/**\/*.ts`
 * module of every provider, at any depth below `src/`, and fails an exported
 * `*Namespace` interface that the same provider's `src/index.ts` never
 * re-exports, under an explicit per-type baseline that goes stale in both
 * directions. `RR-2` was exactly that: `FalRunNanoBanana2LiteNamespace` was
 * declared public and unreachable
 * from `@apicity/fal`, and passed lint, `tsc --noEmit` and the whole replay
 * suite — no gate in this repository observed a declared-but-unexported public
 * type, so review caught it by eye (`ac-c2cc4j` finding `G2`, filed as
 * `ac-gvqa18`). The file is named after no provider, so no provider scope
 * selects it. It is parse-only — `ts.createSourceFile`, never a `ts.Program`,
 * which the two `*request-input-types.test.ts` files need and pay 120s of
 * timeout for.
 *
 * Widening it from `types.ts` alone to every `src/*.ts` module (`ac-9at9f2.8`)
 * grew the walk from 29 files / 0.96 MB to 216 / 4.72 MB and cost, on one
 * machine, +0.40s per walk parse-only (74.8ms to 470.9ms, medians of three
 * timed runs after a warm-up) and +1.5s on the guard file run alone (1.86s to
 * 3.37s wall, which pays for two walks). The block itself did not move: nine
 * files over parallel workers measured 5.720s before and 5.480s after (medians
 * of three), because this guard is not the block's critical path. So
 * `CROSS_CUTTING_COST_SECONDS` stays put — as does the divergence between it
 * and the 8.533s/9.878s recorded below, which predates this work and is not
 * reconciled by it.
 *
 * Recursing that walk below `src/` (`ac-bsl9tx`) added 19 files / 0.154 MiB to
 * the 245 files / 4.97 MiB it parses — the paragraph above sizes the same walk
 * by its 216 non-index modules / 4.72 MiB, so the two counts are of different
 * populations — and cost, on one machine with base and head interleaved,
 * +0.107s per walk parse-only (1.156s to 1.263s, medians of nine timed runs
 * after a warm-up) and +0.121s on the guard file run alone (2.613s to 2.734s
 * wall). That machine was loaded and its own base walk measures 1.156s against
 * the 470.9ms above, so these are same-machine deltas rather than levels
 * comparable with the paragraph above. The block did not move again: 7.840s
 * before and 7.921s after (medians of six interleaved runs, +0.082s, inside
 * that machine's run-to-run spread), so `CROSS_CUTTING_COST_SECONDS` stays put
 * a second time and the divergence noted above is still not reconciled here.
 *
 * `scripts/compare-namespace-shapes.mjs` is the cross-ref half of that same
 * invariant, and nothing in the repository imports it, so
 * `tests/unit/compare-namespace-shapes-cli.test.ts` is the only thing holding
 * its argument handling, base resolution and 0/1/2 exit contract. Both of the
 * command's input guards — an unresolvable `--ref` that read as an empty tree,
 * an explicit `--base` that degraded into the unbased mode — were false greens
 * caught by review rather than by a gate, which is why the CLI's own regression
 * cover is registered here rather than left to full CI (ac-nvlymt).
 *
 * The namespace-shape guard reads every provider factory's return tree and
 * pins the shape each namespace dot path resolves to. A shape disagreement
 * between sibling slices is invisible to every single-tree gate: four slices of
 * `ac-c2cc4j` each declared `fal`'s `geminiOmniFlash` namespace, one as a
 * callable and three as plain objects, and the incompatibility existed only
 * BETWEEN the branches, so each slice passed its own gate and the run reached
 * publish unflagged (`RF-1`, review finding `RR-5`, follow-up `ac-j4z1t1`).
 * `tests/unit/provider-namespace-shape.test.ts` runs the in-tree half — a dot
 * path the detector can no longer resolve, or one declared twice in a single
 * literal — and, like the rest of this list, is named after no provider, so no
 * provider scope selects it.
 *
 * The recorded-request-secrets guard reads the request side of every committed
 * recording. `tests/harness.ts` redacts `authorization` and the provider-key
 * headers before Polly persists a HAR, so a live key reaches the corpus only
 * through a hand edit or a harness regression. When the ac-0hyt0n review
 * planted both into a recording — `authorization: Bearer
 * kie0123456789abcdefLIVE` and an extra `x-goog-api-key` header — a literal
 * `ci:local` failed on neither. `tests/unit/har-request-secrets.test.ts` walks
 * every `tests/recordings/**\/*.har` and fails each request header that the
 * harness's table in `scripts/lib/har-secrets.mjs` (or the guard-only
 * `api-key`) names with a value other than its exact placeholder, naming file
 * and header. It imports that table from the harness, which applies and
 * re-exports it, so the guard and the redaction cannot drift; the import loads
 * Polly's modules but starts no Polly instance. A recording added under one
 * provider is a provider-scoped diff, and the file is named after no provider,
 * so this entry is what runs it in the fast gates (ac-1zmydw).
 * The same file holds every committed HAR and text fixture (`tests/recordings`,
 * `tests/failures`, `tests/fixtures`) to no live value for a signed-URL
 * credential parameter (`SIGNED_URL_QUERY_PARAMS`: AWS, OSS V1 and V4, TOS,
 * GCS); a committed ElevenLabs history response held two expired GCS signed
 * URLs until the list was widened (ac-rm9wz4).
 *
 * Example provenance checks match each example payload to its own successful
 * recorded exchange and validate static payloads against endpoint schemas.
 * Provider scopes cannot select this whole-corpus guard (ac-ygpjmh).
 *
 * The har report golden pins real fal and kie schemas against the versioned
 * learning report contract, including defaults and error attribution. Provider
 * scopes do not consistently select it (ac-45uanr).
 *
 * The captured-failures suite holds apicity to every provider rejection it has
 * recorded. `tests/integration/captured-failures.test.ts` runs the failed
 * request body of each `tests/failures/<provider>/<name>.har` through that
 * endpoint's local validation — the KIE createTask and xai video guards when
 * called, `.schema.safeParse` otherwise — and requires a rejection containing
 * the sidecar's rule phrase or a `tests/failures/passthrough.json` entry. A
 * provider diff that loosens a `.refine` or stops a guard from running is
 * provider-scoped, and the file is named after no provider, so this entry is
 * what runs it in the fast gates (ac-tsul8r).
 *
 * The recording-accuracy guard holds the tables to what providers actually
 * billed. `tests/unit/cost-recording-accuracy.test.ts` requires every committed
 * call with a stated charge and a priced estimate to agree within har cost's
 * tolerance, or be listed with a reason from docs/cost-learning-pass-1.md, and
 * a listed call that now agrees fails too. Its name selects it only under a
 * `cost` scope, while a recording that contradicts a rate lands under a
 * provider's. It reads only recordings holding a stated-charge field, 190 of
 * 1,057, to stay inside the block's budget (ac-ikcpvf).
 *
 * Two guards call every endpoint of every provider with a stand-in `fetch`, so
 * nothing is sent. `tests/unit/credential-in-errors.test.ts` gives each a key
 * with a line break inside and fails an error that quotes it (ac-xe33p6).
 * `tests/unit/ids-in-addresses.test.ts` gives each an id with a slash, a
 * question mark and a number sign, and fails an address that does not hold it
 * in one place (ac-hs6fqf). A new endpoint is a provider-scoped diff, and
 * neither file is named after a provider.
 *
 * The fast gates run these guards so a broken repo-wide invariant cannot pass
 * the local merge gate. They are filesystem- and source-parse-only (no Polly
 * replay, no network); `CROSS_CUTTING_COST_SECONDS` records their measured
 * cost.
 *
 * Add any whole-repo guard that provider scopes do not select consistently to
 * this list.
 */

/**
 * Measured wall-clock cost of the cross-cutting block, in seconds.
 *
 * This number was restated by hand in three places — this module,
 * `scripts/preflight-provider.mjs`, and the `.claude/CLAUDE.md` paragraph —
 * with nothing keeping them in agreement (ac-vsx186). It now lives here only;
 * the script prints `crossCuttingCostNote()` and the `.claude/CLAUDE.md` prose
 * is pinned to this value by `tests/unit/cross-cutting-tests.test.ts`.
 *
 * The value is the median of three runs of the WHOLE block at its then
 * eleven-entry membership - 918 tests across 11 files - measured on 2026-09-17
 * at commit f5226e3f on the reference host: an Intel Core i7-8700 @ 3.20GHz, 12
 * threads, Linux 6.8.0-124, Node v22.23.2. After one warm-up run, discarded
 * (12.236s at a 1-minute load average of 15.95), the three timed runs were
 * 13.744s, 14.885s and 15.277s wall at 1-minute load averages of 17.36, 19.10
 * and 22.08; the median is 14.885s, recorded here as 14.9 to one decimal place.
 * It replaces 8.6 by the rule below: the min-max spread 13.744-15.277s does not
 * contain 8.6 and the median does not round to it (ac-iag7fk).
 *
 * That session's 1-minute load regime, 17.36-22.08, sits above the 9.67-12.28
 * regime that produced 8.6. The two other regimes recorded for this host are
 * 3.60-5.87, at which the eleven-entry block measured 6.2 (5.351s, 6.274s and
 * 6.194s wall at 1-minute loads of 3.60, 4.99 and 5.87, the 2026-08-31
 * integration that added `tests/unit/compare-namespace-shapes-cli.test.ts`) and
 * 8.6 was kept as the loaded-end figure, and 16.7-21.3, at which it measured
 * 10.8 (13.402s, 9.812s and 10.812s, the ac-8kth4v review at 861f308f). A
 * figure is comparable only with its load beside it: whole-block runs of the
 * ten-entry list on this host spanned roughly 4.8s to 9.5s tracking concurrent
 * agent load, so a lower or higher re-measure in a different regime is load,
 * not the block changing.
 *
 * Naming the host is as much the point as the number is. No file recorded which
 * host produced the earlier figures, so three successive additions each
 * declined to overwrite a number they could not reproduce and the constant
 * drifted five entries behind the block (ac-wojr6j). The 8.6 it replaces was
 * the ten-entry measurement of ac-wojr6j - 700 tests across 10 files on this
 * same host - at 8.643s, 8.577s and 8.353s wall under 1-minute load averages of
 * 9.67, 11.52 and 12.28, median 8.577s. That measurement superseded both
 * figures before it: the 5.7 recorded at five entries, and the 5.8 median
 * recorded at nine entries on this same host (ac-j4z1t1). The 9.878s / 8.533s
 * pair that arrived with the export-surface guard describes a different,
 * unnamed machine and was never this block's cost on this one.
 *
 * Re-measured on 2026-10-07 for ac-1zmydw, which added the twelfth entry,
 * `tests/unit/har-request-secrets.test.ts` (966 tests across 12 files), on the
 * tree of that commit (parent 8d46a843). The host matched three of the four
 * facts - the model name, 12 threads, kernel 6.8.0-124-generic - but not the
 * fourth: Node is now v22.23.3, against the v22.23.2 above, so by the rule
 * below the value was not re-pinned. The figures agree with it anyway. After
 * one discarded warm-up (12.603s at a 1-minute load of 22.51), three timed
 * runs of the twelve entries were interleaved with three of the eleven before
 * them, as the plan's OQ-7 asked: 13.904s, 17.465s and 12.455s wall at
 * 1-minute loads of 25.31, 27.47 and 26.73 (median 13.904s, 13.9 to one
 * decimal), against 16.619s, 14.203s and 14.942s at 23.71, 27.94 and 28.43
 * for the eleven (953 tests, median 14.942s). The twelve-entry min-max,
 * 12.455-17.465s, contains 14.9, so the rule would keep it on a matching host
 * too. The new entry did not move the block; like the export-surface guard, it
 * is not the critical path. An earlier pass the same day, at 1-minute loads of
 * 10.62-12.80 and one test case short of this tree, gave 8.6 (8.584s, 8.631s
 * and 10.758s, against an 8.953s median for the eleven): the figure this host
 * gave in the comparable 9.67-12.28 regime, so again load, not the block.
 *
 * Every entry stays filesystem- and source-parse-only; the credential guard's
 * dominant cost is one JSON parse of the fal HAR corpus plus a single pass
 * over the test tree, and the namespace-shape guard parses all 29 provider
 * factories in about 0.3s. The request-secrets guard parses every HAR once and
 * imports `tests/harness.ts` for its table, which loads Polly's modules
 * without starting a Polly instance.
 *
 * Re-measured for ac-45uanr at base f5c2ddea with the HAR report golden:
 * fourteen entries, 1,028 tests in 14 files. Warm-up 19.487s (load 17.97);
 * timed runs 21.666s, 19.300s, 20.427s at loads 22.45, 26.22, 28.52
 * (median 20.427s). CPU i7-8700, 12 threads and kernel 6.8.0-124-generic
 * match, but Node v22.23.4 differs from v22.23.2. By the protocol below,
 * retain 14.9 rather than re-pin across Node versions and load regimes.
 *
 * Re-measured for ac-tsul8r at base e37de018 with the captured-failures
 * suite: fifteen entries, 1,045 tests in 15 files. Warm-up 18.701s (load
 * 20.63); timed runs 20.395s, 21.333s, 19.381s at loads 21.35, 24.99, 27.20
 * (median 20.395s). CPU, threads and kernel match; Node is still v22.23.4,
 * not v22.23.2, so 14.9 stays by the same rule.
 *
 * Re-measured for ac-qky8c5 at base 3b523dbe with endpoint billing:
 * sixteen entries, 1,097 tests in 16 files. Warm-up 28.507s (load 31.92);
 * timed runs 31.730s, 32.981s, 30.280s at loads 32.50, 35.91, 36.82
 * (median 31.730s). CPU, threads and kernel match the reference; Node
 * v22.23.4 differs from v22.23.2. Retain 14.9 by the protocol below.
 *
 * Re-measured for ac-ikcpvf at base acc9d7f5 with recording accuracy:
 * seventeen entries, 1,108 tests in 17 files. Warm-up 13.868s (load 13.58);
 * timed runs 15.931s, 19.295s, 13.145s at loads 14.48, 17.93, 19.97
 * (median 15.931s). Interleaved with the sixteen entries before it (17.731s,
 * 16.151s, 17.449s, median 17.449s) the block did not move. CPU, threads and
 * kernel match the reference; Node v22.23.4 differs from v22.23.2. Retain 14.9
 * by the protocol below.
 *
 * Re-measured for ac-hs6fqf at base 71306284f with the two endpoint-call
 * guards: nineteen entries, 1,343 tests in 19 files. Warm-up 8.361s (load
 * 4.14); timed runs 8.482s, 8.375s, 8.190s at loads 4.45, 6.30, 7.25 (median
 * 8.375s), interleaved with the seventeen entries before them (7.711s, 7.694s,
 * 7.766s, median 7.711s). None of the four host facts match: this was an Apple
 * M1 Pro, 10 threads, Darwin 27.3.0, Node v22.17.1. Retain 14.9 by the protocol
 * below.
 *
 * Re-measured for ac-jq2uia at base ac1726ebe with the retired image guard.
 * The twenty entries ran 1,355 tests in 20 files. After a 42.875s warm-up
 * (load 28.45), the runs took 42.468s, 41.276s and 50.496s at loads 27.50,
 * 26.89 and 30.29 (median 42.468s). The i7-8700 matches, but nproc reports
 * 10, the kernel is 6.8.0-163-generic and Node is v22.24.0. Keep 14.9 under
 * the protocol below.
 *
 * Re-measure when the membership changes, and record the result here. The
 * protocol is the one this figure was taken by (ac-iag7fk): on this host -
 * `/proc/cpuinfo` model name, `nproc`, `uname -r` and `node -v` must match the
 * four facts above, otherwise record the mismatch and do not re-pin - run one
 * discarded warm-up, then three timed runs back-to-back of `pnpm run test:run`
 * over every `CROSS_CUTTING_TESTS` entry, taking wall time from `date +%s%N`
 * before and after each run and `/proc/loadavg` immediately before it. M is the
 * median of the three wall figures to one decimal (ties up). Keep the pinned
 * value if the three runs' min-max contains it or M equals it; otherwise re-pin
 * to M. Record the commit, membership, test and file counts, the three wall
 * figures, the three 1-minute loads and the verdict here; the guard test names
 * the `.claude/CLAUDE.md` prose that has to move with it.
 */
export const CROSS_CUTTING_COST_SECONDS = 14.9;

/**
 * The one sentence describing the block's cost, built from the single source.
 *
 * @returns {string}
 */
export function crossCuttingCostNote() {
  // One decimal, as pinned: JavaScript would print 11.0 as "11".
  const seconds = CROSS_CUTTING_COST_SECONDS.toFixed(1);
  return (
    "filesystem- and source-parse-only (no Polly replay, no network); about " +
    `${seconds}s, last measured on an Intel i7-8700`
  );
}
export const CROSS_CUTTING_TESTS = [
  "tests/integration/upload-recordings.test.ts",
  "tests/integration/multipart-recordings.test.ts",
  "tests/unit/retired-input-images.test.ts",
  "tests/unit/endpoint-cost-tiers.test.ts",
  "tests/unit/endpoint-billing.test.ts",
  "tests/unit/kie-pricing-reconciliation.test.ts",
  "tests/unit/cost-slugs.test.ts",
  "tests/unit/cost-pricing.test.ts",
  "tests/unit/provider-inventory-docs.test.ts",
  "tests/unit/recording-credential-hosts.test.ts",
  "tests/unit/provider-export-surface.test.ts",
  "tests/unit/provider-namespace-shape.test.ts",
  "tests/unit/compare-namespace-shapes-cli.test.ts",
  "tests/unit/har-request-secrets.test.ts",
  "tests/unit/examples-from-failed-exchanges.test.ts",
  "tests/unit/har-report-golden.test.ts",
  "tests/integration/captured-failures.test.ts",
  "tests/unit/cost-recording-accuracy.test.ts",
  "tests/unit/credential-in-errors.test.ts",
  "tests/unit/ids-in-addresses.test.ts",
];

/**
 * Return the cross-cutting test paths, failing loudly if any listed file is
 * missing so a rename/removal cannot silently reopen the gate gap.
 *
 * @param {{ alreadySelected?: string[] }} [options]
 * @returns {string[]}
 */
export function listCrossCuttingTests({ alreadySelected = [] } = {}) {
  for (const relativePath of CROSS_CUTTING_TESTS) {
    if (!existsSync(path.join(repoRoot, relativePath))) {
      throw new Error(
        `Cross-cutting test "${relativePath}" is listed in ` +
          "scripts/lib/cross-cutting-tests.mjs but does not exist. Update " +
          "CROSS_CUTTING_TESTS after renaming or removing it."
      );
    }
  }

  const selected = new Set(alreadySelected);
  const remaining = CROSS_CUTTING_TESTS.filter((path) => !selected.has(path));

  // `pnpm run test:run` with zero file arguments runs the entire suite. Fall
  // back to the full list instead of turning a fully de-duplicated selection
  // into the gate's most expensive step.
  return remaining.length > 0 ? remaining : [...CROSS_CUTTING_TESTS];
}
