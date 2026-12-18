# Releasing `@apicity/*`

Apicity ships public `@apicity/*` workspace packages in lockstep — providers
under `packages/provider/*` plus `packages/cli`. The release workflow
discovers the package set from package manifests so newly added packages ship
with the rest. All releases use one three-part `X.Y.Z` version and publish to
the npm `latest` tag.

## Branch model

| Branch   | Role                                                                   |
| -------- | ---------------------------------------------------------------------- |
| `main`   | Where agents and humans land work. CI runs here on every PR.           |
| `stable` | Release branch. Releases cut from `stable`; `vX.Y.Z` tags pushed here. |

The release flow is: feature work → green `main` tests and CI →
fast-forward `stable` → publish.

`stable` is enforced by the `stable-release-only` GitHub ruleset: all pushes
are rejected except through the release deploy key
(`/gc/.gc/secrets/apicity-stable-deploy-key` on the server) or by a repo
admin. Agent work sessions cannot move `stable` — if a push to `stable` is
rejected, that is working as intended; land the work on `main`.

## Versioning

Use only standard three-part semver versions:

```
0.4.1
0.5.0
1.0.0
```

Bump in lockstep across all public `@apicity/*` packages. Don't drift one
package's version without bumping the rest — the `prepare-release-commit`
step enforces this. Do not use suffix identifiers or alternate npm tags.

## How to release

Releases are driven by the compiler-v2 `mol-apicity-release` Gas City workflow.
The workflow has one executable step that carries
`gc.run_target=apicity/gc.opus_5p5` (the Claude Opus 5.5 owner lane) by default.
The whole release stays in one owner turn so it cannot strand itself between
release phases.

### Which copy of the formula runs

`mol-apicity-release` exists in two places, and the scope decides which one you
get. `gc formula show mol-apicity-release --json` lists the layers in
`search_paths`, lowest priority first, and the last layer holding the formula
wins:

| Scope | You are in it with                                                                                                | `search_paths` ends at                           | The copy you get                          |
| ----- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------- |
| City  | `--city /gc`, or a working directory of `/gc` with no `GC_RIG` set                                                | `/gc/formulas`                                   | the pack import pinned in `/gc/pack.toml` |
| Rig   | `--rig apicity`, `GC_RIG=apicity` (set in every rig agent's session), or a working directory inside `/gc/apicity` | `/gc/apicity/formulas`, the rig's `formulas_dir` | the rig checkout's working tree           |

**A release pour compiles in rig scope**, wherever you run the sling from.
`gc sling apicity/core.control-dispatcher` targets a rig agent, and sling
resolves the formula through that agent's rig layers (`SlingFormulaSearchPaths`
in the gc 1.5.1 source). So `gc formula show` in city scope does not show the
copy a sling would pour.

The two copies move separately:

- **The rig copy** moves with the rig checkout. Fast-forwarding `/gc/apicity`
  changes rig scope at once and leaves city scope alone.
- **The pinned copy** moves only with the pin, and the pin never moves on its
  own, so a city registered once keeps serving that day's formula in city scope.
  This went wrong in `ac-1yyttm`: the installed copy was ten days and one merged
  PR behind `main` — missing the `check:npm-auth` gate entirely — while
  `gc import check` reported `Import state OK` throughout, because it validates
  the install against its own lock and never against upstream.

**A formula change ships to the city with the next pin move.** The mayor's pour
runs `move-pin.sh` first, at the pour-time `main` commit. It fast-forwards the
rig checkout, moves the pin to that commit and runs `gc import install`, so both
scopes resolve the same bytes for that pour. If the fast-forward is refused, it
stops with the pin unedited. A sling you run by hand skips all of this and pours
whatever the rig checkout holds.

The pin still matters even though a pour compiles from the rig. It governs the
city-scope formula, the `apicity-release.apicity` skill agents load, and the
commit the city's `tests/test_image_versions.sh` expects in `pack.toml` and
`packs.lock`.

### Register or refresh the release pack

**First registration**, once per city:

```bash
gc import add /gc/apicity --name apicity-release
gc import install
gc reload
```

**Refreshing an existing pin is a different operation**, and neither verb an
operator reaches for first performs it. Both were run against the live stale
city on 2026-08-31:

| Command                                            | What it actually does                                                                                                                                                                    |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gc import upgrade apicity-release`                | prints `Upgraded import` and exits **0** while moving only `pin.fetched`. A `sha:` constraint pins exactly, so there is nothing to upgrade within it. The reassuring output is the trap. |
| `gc import add /gc/apicity --name apicity-release` | exits **1** with `import already exists`, with or without `--version`.                                                                                                                   |

What moves the pin is editing the declared version and reinstalling. The mayor's
`move-pin.sh` does this at pour time. By hand, fast-forward the rig too, so that
both scopes land on the same commit:

```bash
git -C /gc/apicity fetch origin main
git -C /gc/apicity merge --ff-only origin/main   # the copy a pour compiles
git -C /gc/apicity rev-parse main    # the commit you want the city to serve

# In /gc/pack.toml, under [imports.apicity-release], set:
#   version = "sha:<that commit>"

gc import install
gc reload
```

Then **verify by content, not by exit code**. `gc formula show` proves the
formula loads; it does not prove it is the current one, and `gc import check`
exits 0 against a pin years out of date:

```bash
gc formula show mol-apicity-release --city /gc    # the pinned copy loads
gc formula show mol-apicity-release --rig apicity # the rig copy loads
pnpm run check:pack-freshness         # exit 0 = the pin equals main

# Byte-level proof. The installed copy is content-addressed, so its directory
# changes every time the pin moves and stale copies linger beside it; after a
# refresh, the rig's digest and the installed digest must equal the checkout's.
sha256sum .beads/formulas/mol-apicity-release.formula.toml
sha256sum /gc/apicity/formulas/mol-apicity-release.formula.toml
find /root/.gc/cache/repos -path '*/.beads/formulas/mol-apicity-release.formula.toml' -exec sha256sum {} +
```

**Rollback** if a refresh goes wrong: restore the previous `version` string in
`/gc/pack.toml`, then `gc import install && gc reload`.

### Why the refresh is manual

Nothing in this repository refreshes the pin. The mayor's pour does it from the
city side, and anything else is the manual step above, with a loud check. What
was rejected, and why:

- **A post-merge CI job that re-pins and reloads.** GitHub-hosted runners have
  neither the `gc` binary nor access to `/gc`, and giving CI authority to mutate
  city state needs an authorization story this change does not have.
- **A git `post-merge` hook.** `.beads/hooks/post-merge` is beads-managed ("Do
  not remove these markers") and is not installed into `.git/hooks`, which is
  empty — there is no live hook to extend.
- **A hard gate inside `mol-apicity-release` itself.** The stale copy is the one
  that would carry the gate, so it cannot detect its own staleness. This is the
  same reason the defect survived a release.
- **Kept: manual refresh plus a repo-owned check at release preflight.** The
  smallest change consistent with the requirement, granting no new authority,
  and the check lives somewhere it can actually be edited.

### Release preflight

Run these checks before slinging a release. Each is cheap here and expensive
later:

```bash
pnpm run check:npm-auth        # the publish credential (publish_via=token)
pnpm run check:pack-freshness  # the pack pin against main
pnpm run check:kie-feed-drift  # the KIE price table against KIE's live feed
```

The formula runs the feed check itself, but it runs after the slow gates, so
running it here first can save a stopped release.

With `publish_via=workflow`, the publish credential is each package's trusted
publisher, not the token. Before the pour, the mayor reads
`.github/workflows/release.yml` at `origin/main` and sets `release_yml_sha256`
to its sha256. Leave `pnpm run check:npm-trust` to the formula: it dispatches a
real `release.yml` run in `preflight` mode, and `load-context` runs it from a
clean `main` at `origin/main`. `check:npm-auth` still tells you whether the old
token exists, which the workflow path's failure rules fall back on.

The freshness check finds the enclosing `city.toml` from the repository, so
a rig's own `pack.toml` does not hide city imports. For a checkout outside the
city, pass `pnpm run check:pack-freshness -- --city /path/to/city`.

It compares the pin with the local `main` ref, which in the city is the rig
checkout's branch, so a rig that has not fast-forwarded can report `fresh`
against an old `main`. It never reads the rig's copy of the formula. Before a
sling you run by hand, also compare `git -C /gc/apicity rev-parse HEAD` with
`origin/main`, because that checkout is what the pour compiles.

`check:pack-freshness` exit codes:

| Exit | Verdict           | Meaning                                                                                                                                            |
| ---- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | `fresh`           | the pin equals `main`. Verifies the _pin_, not the installed bytes — pair it with `gc import check`, which covers the other half                   |
| 0    | `skipped`         | `gc` is not on `PATH`, so freshness was **not verified**. This is not a pass                                                                       |
| 1    | `stale-content`   | the pin is behind `main` and watched pack content differs: the pinned copy carries behavior this repository has replaced                           |
| 1    | `stale-pin`       | the pin is behind `main` but served content is identical. Re-pin anyway, so the next content change is not withheld                                |
| 1    | `pin-unreachable` | the pinned commit is not in this checkout's history, so freshness could not be decided                                                             |
| 1    | `head-unknown`    | `main` could not be resolved in this checkout, so freshness could not be decided. Prints no `sha:` repair line — there is no commit to re-pin onto |
| 1    | `import-missing`  | no `pack:apicity-release` import exists — register it                                                                                              |
| 2    | —                 | the check itself failed unexpectedly. Also not a pass                                                                                              |

Two of those exit 0 and only one is a pass; a `skipped` run says `NOT verified`
in full. **Do not wire this check into `lint`, `lint:repo`, or `ci:local`** —
GitHub-hosted runners have neither `gc` nor `/gc`, so it would report `skipped`
there forever and buy nothing.

`check:npm-auth`'s exit codes are documented under [Rotating the npm publish
token](#rotating-the-npm-publish-token).

Once preflight is green, start a release from a fresh tracking bead:

```bash
# 1. File a release tracking bead
bd create --title="Release Apicity v0.4.1" --type=task --priority=2
# → returns na-XXX

# 2. Launch the workflow through the control dispatcher
gc sling apicity/core.control-dispatcher mol-apicity-release --formula \
  --var release_bead=na-XXX \
  --var version=0.4.1
```

Do not manually sling child steps.

Two variables choose the publish path. The mayor sets both at the pour:

| Variable             | Default | Meaning                                                                                                                                                                              |
| -------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `publish_via`        | `token` | `token`: the box publishes with the npm token. `workflow`: the lane pushes `stable` and dispatches `.github/workflows/release.yml`, which publishes by npm trusted publishing (OIDC) |
| `release_yml_sha256` | empty   | workflow path only: the sha256 of `.github/workflows/release.yml` at the pour commit, set after reading the file. Empty or different stops the release before any gate               |

```bash
gc sling apicity/core.control-dispatcher mol-apicity-release --formula \
  --var release_bead=na-XXX \
  --var version=0.4.1 \
  --var publish_via=workflow \
  --var release_yml_sha256=<sha256>   # of release.yml at the pour commit
```

The lane never fills in or changes `release_yml_sha256`. The formula parts that
only one path runs sit between `==> WORKFLOW PATH ONLY` / `==> TOKEN PATH ONLY`
and their `<== END` lines. With `publish_via=token`, the step is the token-only
step from before the workflow path existed:
`tests/unit/release-publish-via.test.ts` pins it.

The single executable formula step runs these release sub-steps in order:

This list is numbered from 1; the formula's own `# Sub-step N` headers are
numbered from 0. They are offset by one — the formula's "Sub-step 6" is item 7
here. Identify a step by name, never by number.

1. Singleton guard — refuse duplicate concurrent releases.
2. `load-context` — verify clean working tree, read the release bead, and run
   `pnpm run check:npm-auth`. A non-zero exit stops the release here, before
   any gate spends time — see [Rotating the npm publish
   token](#rotating-the-npm-publish-token). With `publish_via=workflow`, three
   checks replace `check:npm-auth`, in this order: the sha256 of
   `.github/workflows/release.yml` at `origin/main` must equal
   `release_yml_sha256`; the GitHub environment `npm-publish` must exist and let
   only the branch `stable` deploy; and `pnpm run check:npm-trust` must find a
   working trusted publisher for every package. It reads the package list
   from the checkout, so the lane first checks out `main`, clean and equal to
   `origin/main`. A failed hash, environment or checkout check stops the
   release and the lane mails the mayor one line. `check:npm-trust` exit 1 (a
   package without a working trusted publisher) stops it and the lane mails
   the failing rows of its table; exit 2 (GitHub or the registry could not be
   reached) runs the block once more, and a second exit 2 stops it; exit 3 (a
   package not on npm yet) stops it for the operator's first publish
3. `verify-main-gates` — on `main`, run `pnpm run ci:local` (builds before
   tests), then `pnpm run test:run`, and verify GitHub CI is green for
   `origin/main`. Then run `pnpm run check:kie-feed-drift`, which CI cannot run
   because it reads the live feed. Exit 1 (a cell differs) stops the release and
   names the cell. Exit 2 (the feed cannot be read) is a warning recorded on the
   release bead, never a stop
4. `sync-stable-and-preflight` — fast-forward `stable` from `origin/main`,
   then run `pnpm run ci:local` (build + lint + tests)
5. `prepare-release-commit` — verify every package has
   `publishConfig.access=public` + `LICENSE`, write `version` to all package
   manifests, and commit
6. `publish-dry-run` — `pnpm publish --dry-run` and inspect tarballs; when
   `dry_run=true`, stop here without publishing
7. **`publish`** — `pnpm publish --tag latest` with `NPM_TOKEN` from the
   `apicity` 1Password vault. Re-runs `pnpm run check:npm-auth`, then keeps its
   own `npm whoami` against the temp npmrc that `pnpm publish` actually uses —
   the two checks cover different things and both still run. With
   `publish_via=workflow`, GitHub publishes instead. The lane checks
   `release.yml`'s sha256 again, at the release commit, then pushes `stable`
   with the deploy key, because GitHub can only build a commit it has. If the
   release changes a file the publish run executes (`release.yml`,
   `scripts/release-npm.mjs`, or a module it imports: `scripts/lib/release-npm.mjs`
   and `scripts/lib/check-npm-trust.mjs`), it dispatches `mode=dry-run` first.
   Right before each dispatch it checks `release.yml`'s sha256 at the release
   commit and the environment `npm-publish` again. Then it
   dispatches `mode=publish` with the release SHA and version, and watches the
   run in foreground waits of at most 9 minutes. The run publishes every
   provider, waits until npm shows them all, and publishes `@apicity/cli` last.
   The lane then checks the registry from the box: `npm view` for every package
   at the version. After `stable` is pushed, the release only goes forward; see
   [Recovering from a partial publish](#recovering-from-a-partial-publish)
8. `tag-push-and-github-release` — `git tag v<version>`, push `stable` + tag,
   and create or update the GitHub release page for
   `v<version>` with New and Updated sections from closed bead work since the
   previous release, excluding release workflow noise. With
   `publish_via=workflow`, `stable` is already pushed, so this pushes only the
   tag
9. `sync-main-and-smoke-install` — fast-forward `main` to the release commit,
   push it, then `npm install @apicity/openai@latest` in `/tmp` and
   dynamic-import
10. `close` — close the release bead, `bd remember` the version

## What the formula does NOT do automatically

- **Create or repair npm credentials.** The formula now _detects_ a bad
  publish credential early: `load-context` runs `pnpm run check:npm-auth` and
  stops the release before any gate is spent. It does not repair anything —
  minting and storing a new token is manual. See [Rotating the npm publish
  token](#rotating-the-npm-publish-token). With `publish_via=workflow`,
  `load-context` runs the workflow path's three checks instead (the sha256 of
  `release.yml`, the environment `npm-publish`, `check:npm-trust`). The formula
  never creates or changes the GitHub environment `npm-publish` or a package's
  trusted publisher: a missing or wrong one stops the release, and the operator
  sets it up.
- **Create or repair GitHub credentials.** `verify-main-gates` reads GitHub CI
  with `gh run list`, and the `tag-push-and-github-release` step uses
  `gh auth status` and `gh release`. With `publish_via=workflow`, `gh` is needed
  from `load-context` on: `gh api` reads the environment, `check:npm-trust`
  dispatches a preflight run, and `publish` dispatches, lists, watches, reads
  and downloads `release.yml` runs. Authenticate the GitHub CLI before the
  release; if a `gh` call fails for want of it, the release stops.
- **Decide divergence resolution.** If `stable` has diverged from `main` before
  release, or if `main` has moved before the post-release fast-forward, the
  formula stops and you decide. Before anything is published or pushed, you may
  rebase, cherry-pick or abort. Once the release commit is on npm or on
  `origin/stable` (the token path's publish, the workflow path's push in
  `publish`), it stays: never a rebase or reset of `stable`, never an abort,
  and never a cherry-pick onto `main`, which would leave the release commit out
  of `main`'s history and stop the next release's fast-forward of `stable`.
  `main` takes the release by a true merge commit of `stable` into `main`. A
  workflow release that parks after the push resumes as the formula's header
  says (resuming a parked release); hold the next pour until it is done.
- **Refresh its own copy.** A poured release runs the copy the sling compiled,
  so a copy that has fallen behind cannot notice it has — that is how the v0.11.1
  release ran without the `check:npm-auth` gate that `main` already carried
  (`ac-1yyttm`). `pnpm run check:pack-freshness` watches the pin from outside;
  run it at preflight. See [Which copy of the formula
  runs](#which-copy-of-the-formula-runs).

## Publishing credentials

Every release still publishes with the npm granular token until the cut-over to
`publish_via=workflow` completes (see [How to release](#how-to-release)). After
the cut-over, nightly releases publish through GitHub Actions npm trusted
publishing (OIDC) with no long-lived publish token on the box.

### Rotating the npm publish token

The publishing account is the sole maintainer of `@apicity/openai`, so a dead
token blocks every release.

**Mint a granular access token for the current direct-publish workflow.**

1. Under **Packages and scopes**, select **Read and write (publish and stage)**
   for the `@apicity` scope. **Read and write (stage only)** allows a release
   to be staged for maintainer approval and cannot run a direct `npm publish`.
2. Tick **Bypass two-factor authentication**. npm leaves this box unchecked by
   default. Without it, login and release gates can succeed before the
   non-interactive publish fails with `EOTP`.
   [Creating a granular token](https://docs.npmjs.com/creating-and-viewing-access-tokens/)
3. Check **Publishing access** on each package. It must allow a granular token
   with bypass enabled. **Require two-factor authentication and disallow tokens**
   blocks this workflow even when the token has bypass enabled.
   [Package publishing access](https://docs.npmjs.com/requiring-2fa-for-package-publishing-and-settings-modification)
4. Choose an expiration date and rotate before it. The npm token guide lets
   you select a date without stating a maximum. npm's published policy for new
   write tokens gives a seven-day default and a 90-day maximum.
   [npm token guide](https://docs.npmjs.com/about-access-tokens) ·
   [npm token lifetime policy](https://github.blog/changelog/2025-09-29-strengthening-npm-security-important-changes-to-authentication-and-token-management/)

npm targets January 2027 for removing direct publishing with bypass tokens.
After that change this release workflow will need trusted publishing (OIDC)
or staged publishing with maintainer approval.
[npm's direct-publish timeline](https://github.blog/changelog/2026-07-31-restricting-npm-bypass-2fa-granular-access-tokens/) ·
[Stage-only tokens](https://github.blog/changelog/2026-09-18-stage-only-npm-tokens-for-safer-automation/)

**Store it in 1Password, then redeploy so the host picks it up.** There is one
publish credential on this rig, reachable two ways:

- `op://apicity/NPM_TOKEN/password` — authoritative. The formula and
  `check:npm-auth` both read it directly with `op read`.
- the `NPM_TOKEN` environment variable — what manual `npm` calls on the rig
  use, because `/root/.npmrc` holds `_authToken=${NPM_TOKEN}` and npm
  interpolates it at read time.

That environment source is Kamal. `NPM_TOKEN` is an `env.secret: NPM_TOKEN`
entry in the deploy configuration on the deploy host (`config/deploy.yml`),
resolved from the same 1Password item and injected into the container when it
starts. This repository tracks none of that configuration.

**A process environment is fixed at start**, so writing the new token into
1Password does not reach the container that is already running. The tmux server
and every shell and agent session already running under it keep the old value
until the container is **redeployed or restarted**. Do that after storing the
token: a rotation that stops at the 1Password item leaves the host on the dead
credential, and `check:npm-auth` will keep reporting the divergence.

Rotation therefore updates the 1Password item, then redeploys so the
`NPM_TOKEN` environment source re-resolves, and **leaves `/root/.npmrc`
alone**. That file is a template, not a cached credential; rewriting it with a
literal token would put a secret at rest in plaintext for no gain.

Once the container is back, confirm the result with:

```bash
pnpm run check:npm-auth
```

Exit 0 names the account returned by `npm whoami`. It confirms login only.
npm checks publish rights and the 2FA bypass at publish time.
The check expects a granular `npm_`-prefixed token and reports a value
without that prefix as `secret-malformed`. Exit 1 (`credential-rejected`) means the
registry is healthy and refused the token. Exit 2 (`registry-unreachable`) means
the check could not reach the registry and proves nothing about the token —
retry rather than rotating. Exit 3/4 mean the secret is missing or malformed.

**Rotation symptoms**

- `E401` from `npm whoami` with a healthy registry means the stored token
  has expired or been revoked.
- `EOTP` from a non-interactive `npm publish` after login succeeds means
  the token is missing **Bypass two-factor authentication**. Check the
  package's publishing access as well.
- `E_STAGE_REQUIRED` from `npm publish` means the token is stage-only.

**If you need a working `npm` before the redeploy lands**, re-read the token
into the shell you are sitting in:

```bash
export NPM_TOKEN="$(op read 'op://apicity/NPM_TOKEN/password')"
```

That affects the current shell only. A new shell, the tmux server, and every
already-running agent session still carry the stale value, so it is a stopgap
for one manual `npm` call and **not a substitute for the redeploy**. Run it
after the confirmation above, not before — exporting first makes
`check:npm-auth` read the fresh value and report no divergence, hiding the very
thing you are checking for.

**Record the expiry date at rotation time**, in the 1Password item. Granular
tokens expire silently: the registry simply starts returning `401`, which is
indistinguishable from a revoked token. The observed history of the token this
check was built for:

| Date       | Observation                                                           |
| ---------- | --------------------------------------------------------------------- |
| 2026-05-31 | 1Password item last updated (token minted)                            |
| 2026-08-25 | still publishing successfully                                         |
| 2026-08-30 | `npm whoami` → `E401`, `npm ping` → `PONG` (registry healthy)         |
| 2026-08-30 | rotated in 1Password; container predates it, so `$NPM_TOKEN` is stale |
| 2026-08-31 | `check:npm-auth` exits 0, warns `$NPM_TOKEN` differs from 1Password   |

**Then re-pour the release:**

```bash
gc sling apicity/core.control-dispatcher mol-apicity-release --formula \
  --var release_bead=ac-vfz4u4 --var version=0.11.1
```

#### `check:op` does not cover this token

`pnpm run check:op` validates `.env`, and `NPM_TOKEN` has no `.env` assignment,
so `scripts/check-op.mjs` never inspects it. A green `check:op` says nothing
about publish rights. `pnpm run check:npm-auth` is the publish-credential gate.

Keeping `NPM_TOKEN` out of `.env` is **deliberate**: `.env` is what recording
sessions load through `op run`, and a recording session must never hold publish
rights. Do not add it.

#### A note on refreshing `/root/.npmrc`

The requirement that drove this work asked for `/root/.npmrc` to be "refreshed
from that same value" on rotation. It is deliberately not done, because the file
already resolves to whatever `NPM_TOKEN` holds, which is the authoritative
token once the container has been redeployed (above) — writing a literal secret
into it would store a credential in plaintext on the host and gain nothing. The
intent (one credential store to rotate, nothing at rest in plaintext) is met;
the literal wording is not. Until the redeploy lands, the running container
still carries the old value, and the per-shell `export` above is the stopgap for
that window — not a literal token in the file.

### Trusted publisher setup (bulk)

Setting up trusted publishers for existing `@apicity/*` packages is an
**operator-only** step run on the operator's own computer in their own
`npm login` session with WebAuthn 2FA (security key or passkey). A release lane
cannot run `npm trust`: bypass-2FA granular tokens are refused by the registry.
The script uses only Node built-ins (`node >= 20`) and runs directly from a
fresh clone with no `pnpm install` needed.

**Before setup day (GitHub owner only):** in `justintanner/apicity`, open
**Settings → Environments** and create the environment `npm-publish` with
**Deployment branches and tags** set to **Selected branches and tags**, a
single branch rule `stable`, and no required reviewers. The environment must
exist with that rule before any trusted publisher or workflow run names it,
otherwise GitHub creates an unprotected environment automatically. Ensure
`.github/workflows/release.yml` is already on both `main` and `stable` (see
[How to release](#how-to-release)).

**Run on a day with a release that night:**

```bash
npm login

# 1. Dry run (default): changes nothing and prints every command it would run
node scripts/npm-trust-setup.mjs

# 2. Apply to every publishable @apicity/* package (providers + @apicity/cli)
node scripts/npm-trust-setup.mjs --apply

# Optional: limit to specific packages
node scripts/npm-trust-setup.mjs --apply @apicity/openai @apicity/cli
```

- If installed `npm` is older than `11.15.0`, the script announces it and runs
  every npm command through `npx --yes npm@11.21.3`.
- If `gh` is installed and signed in, the script verifies that `npm-publish`
  exists in `justintanner/apicity` with `stable` as its only deployment branch
  before writing anything. If `gh` is not available, pass
  `--environment-checked` after confirming those exact settings in GitHub
  **Settings → Environments**. (`--environment-checked` never overrides a live
  failure from `gh`.)
- On the first WebAuthn 2FA prompt, tick **Skip two-factor authentication for
  the next 5 minutes** so the following npm commands run without another
  prompt; the script prints this reminder before its first npm command that
  can prompt. The script pauses 2 seconds after each write. If the run
  outlasts the 5 minutes, npm asks again: tick the box again.
- Existing differing publishers are **never replaced or deleted** unless you
  explicitly pass `--replace` together with `--apply` (which revokes the old
  publisher with `npm trust revoke <name> --id=<id>` before creating the
  expected one). The ids come only from `npm trust list <name> --json` of the
  same package in the same run. When a package has **more than one** stored
  publisher, `--replace` revokes **every one of them, including one that
  already matches**, then creates the expected publisher once. A package with
  exactly one matching publisher is `already set`; `--replace` never revokes
  it.

The script prints each step as it happens: the npm account it is signed in
as, the GitHub environment verdict, the 2FA reminder, and a progress line
before each package's commands (`[3/39] @apicity/<name>: creating the trusted
publisher (npm trust github)`), between npm's own prompts. Errors go to
stderr. The result table comes at the end.

After the write loop, the script reads back `npm trust list <name> --json` for
every package on npm and compares repository (`justintanner/apicity`), workflow
file (`release.yml`), environment (`npm-publish`), and both permissions
(`createPackage`, `createStagedPackage`) field by field.

Read-back table results:

| Result        | Meaning                                                                              |
| ------------- | ------------------------------------------------------------------------------------ |
| `set`         | Publisher was created in this run and matched every field on read-back               |
| `renewed`     | Matching publisher was revoked and recreated under `--renew`, and matched read-back  |
| `already set` | Matching publisher was already stored; no write was performed                        |
| `differs`     | A different or extra publisher is stored (or read-back disagreed on a field)         |
| `not on npm`  | `npm view <name> version` answered `E404` for that name; no trust command was called |
| `failed`      | `npm trust list`, `npm trust github`, `npm trust revoke`, or registry check errored  |
| `unreadable`  | `npm trust list --json` output did not match the expected schema (fail closed)       |

`scripts/npm-trust-setup.mjs` exit codes:

| Exit | Meaning                                                                                                                   |
| ---- | ------------------------------------------------------------------------------------------------------------------------- |
| `0`  | Dry run printed, or (with `--apply`) every package is `set`, `renewed`, or `already set` after read-back                  |
| `1`  | Verification or operation failure — at least one package is `not on npm`, `differs`, `failed`, or `unreadable`            |
| `2`  | Precondition failure — `npm` unavailable, `npm whoami` failed, `npm-publish` environment check failed, or repo unreadable |
| `64` | Usage error — unknown flag, invalid/duplicate package name, or empty package list                                         |

A registry check that fails in any other way (a timeout, another error code,
an empty answer) gives `failed`, never `not on npm`.

**48-hour rule:** a newly created trusted publisher expires unless a real
release publishes through it within 48 hours (2 days). Once `--apply` exits `0`
and sets publishers, the script prints `reply done to the mayor`: reply `done`
to the mayor so the setup-day preflight/dry run and that night's
`publish_via=workflow` release can validate every publisher. A run that sets
some publishers but exits `1` prints the 48-hour notice and `Do not reply done
yet`; fix the other rows and re-run `--apply` until it exits `0`.

If a setup day was not followed by a workflow release within 48 hours, npm
expires the unvalidated publishers while keeping them visible, and
`npm trust list --json` shows no expiry (npm 11.21.3 prints only `id`, `type`,
`file`, `repository`, `environment` and `permissions`), so an ordinary re-run
reads them as `already set`, and `--replace` leaves them in place because their
fields match. To renew them on a day with a release that night, pass `--renew`
with `--apply` (`node scripts/npm-trust-setup.mjs --apply --renew`; dry run
`node scripts/npm-trust-setup.mjs --renew` prints the commands without changing
anything). Because npm refuses a duplicate create over an existing publisher,
`--renew` revokes each matching stored publisher by its `id`
(`npm trust revoke <name> --id=<id>`), creates it again (`npm trust github`),
reads it back as `renewed`, and prints the 48-hour notice. Without `--renew`,
matching publishers are left untouched.

### Bootstrapping a new package (no-token path)

npm requires a package to exist on the registry before a trusted publisher can
be configured for it. Under the no-token path, no stage-only token is kept on
the box. Instead, the operator runs `scripts/npm-new-package.mjs` once on their
own computer from their own `npm login` session with WebAuthn 2FA. Like the
bulk script, it requires only plain `node` (`>= 20`) from a fresh clone with no
`pnpm install`.

**Merge rule after cut-over:** a new provider's first pull request merges **only
after** its package exists on npm and has a working trusted publisher. If the
operator has not bootstrapped the package yet, only that provider's pull
request waits — the nightly release is unaffected.

```bash
# 1. Dry run (default): changes nothing and prints every command it would run
node scripts/npm-new-package.mjs @apicity/<name>

# 2. Publish the 0.0.0 placeholder (if not yet on npm) and set up its trusted publisher
node scripts/npm-new-package.mjs --apply @apicity/<name>
```

- If `@apicity/<name>` is already on npm, the script skips publishing and goes
  straight to the trusted-publisher step, so re-running after a partial first
  run is safe.
- Otherwise it builds a fresh temporary directory containing only
  `package.json` (`version: "0.0.0"`, placeholder description, `MIT`,
  `repository.url = "git+https://github.com/justintanner/apicity.git"`,
  `publishConfig.access = "public"`, and no `scripts`, `dependencies`, `bin`,
  `main` or `files`), a two-line `README.md`, and the repository root
  `LICENSE`. It publishes from there with `npm publish --access public`
  (prompting for 2FA) and removes the directory after the publish, after a
  failed publish and on Ctrl-C. It waits until
  `npm view @apicity/<name> version` answers with a version, configures the
  GitHub trusted publisher, and runs the same field-by-field read-back as the
  bulk script. Like the bulk script, it prints each step as it happens and
  errors go to stderr.
- It publishes the placeholder only when `npm view @apicity/<name> version`
  answers `E404` for that name. Any other failure of that check (a timeout,
  another error code, an empty answer) stops the script with exit `1` before
  anything is published, and prints the first error line.
- Accepts the same `--environment-checked`, `--replace`, and `--renew` flags as
  `scripts/npm-trust-setup.mjs` (never replacing an existing differing
  publisher without `--replace`, and never revoking a matching publisher
  without `--renew`).

`scripts/npm-new-package.mjs` exit codes:

| Exit | Meaning                                                                                                                                                      |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `0`  | Dry run printed, or (with `--apply`) the package is on npm and its trusted publisher is `set`, `renewed`, or `already set` on read-back                      |
| `1`  | Verification or operation failure — registry check failed, placeholder publish failed, visibility timed out, or read-back is `differs`/`failed`/`unreadable` |
| `2`  | Precondition failure — `npm` unavailable, `npm whoami` failed, `npm-publish` environment check failed, or `LICENSE` missing                                  |
| `64` | Usage error — unknown flag, missing/extra arguments, or package name not matching `@apicity/<lowercase-kebab>`                                               |

**48-hour rule:** a newly created trusted publisher expires unless a real
release publishes through it within 48 hours (2 days). Once the script exits
`0`, the provider's pull request can merge so that the night's release
publishes the real version and validates the publisher.

**While npm processes an upload:** after `npm publish` succeeds (often with the
notice `"Your package is being processed and may take a few minutes to become
available"`), npm scans and indexes the upload in the background for several
minutes. During that window `npm view <package> version` still answers `E404`,
and a second publish of `0.0.0` is refused because that version is already
uploaded; `scripts/npm-new-package.mjs` waits up to 30 minutes with a progress
line about once a minute and treats that refusal as already uploaded instead of
failing. To tell a staged version waiting for your two-factor approval from one
that npm is still processing, run `npm stage list <package>`: a staged version
appears in that list, while a version that npm is still processing shows nothing
staged (`No staged versions of package name "<package>".`).

### What still needs a token or the operator

OIDC trusted publishing authorizes publishing (and staging, when enabled) from
`.github/workflows/release.yml`, and nothing else. `npm deprecate` (and
`npm unpublish` within 72 hours of publish) cannot run through trusted
publishing — those actions still require either an npm token with write access
to the package or the operator running them from their own `npm login` session
with 2FA. See [Recovering from a partial
publish](#recovering-from-a-partial-publish).

## Dry-run

Set `--var dry_run=true` to walk the formula through `publish-dry-run` and
stop. No real publish, no git tag, no push. Useful for testing the formula
itself or for sanity-checking tarball contents on a feature branch.

With `publish_via=workflow`, a dry run still needs `release_yml_sha256`, and
`load-context` still dispatches a real `release.yml` run in `preflight` mode on
GitHub Actions through `pnpm run check:npm-trust`. That run publishes nothing,
but it needs a clean `main` at `origin/main`, so the workflow path's dry run
does not run on a feature branch.

```bash
gc sling apicity/core.control-dispatcher mol-apicity-release --formula \
  --var release_bead=na-XXX \
  --var version=0.4.1 \
  --var dry_run=true
```

## Recovering from a partial publish

`pnpm -r publish` is not atomic. If publish fails partway (network blip,
expired OTP), some packages may already be live. npm rejects re-publishing
the same version, so simply retrying `pnpm publish --tag latest` is
safe — it'll skip the already-published packages and try the rest.

With `publish_via=workflow`, a partial publish is a failed run of
`release.yml`. `stable` is already pushed, so the release only goes forward:

- **A second dispatch of the same commit.** Never a new version number, never a
  reset or force-push of `stable`. pnpm skips every version that is already on
  npm, so the second run publishes the rest, `@apicity/cli` last.
- **Wait first.** The lane reads what the failed run attempted: its result
  table, or, for a run with no table (cancelled, timed out, or its runner
  died), GitHub's step list and the raw log of the run's job. Before each
  upload, the two publish steps print `release-npm: publish attempt <package>`,
  and those lines alone name what was attempted. A step that was cut also
  counts the next package it walks, after the last one its log names, that npm
  does not show (a clean E404): it may have been in flight. `npm view` for each
  package at the version says what is visible. Attempted and not visible means
  wait, at most 30 minutes after the run ended, then dispatch once more. The
  table alone never proves an upload: pnpm can label an npm killed by a signal
  as uploaded. When neither the table nor the log can say what was attempted
  (gh fails, the log is empty, a publish step that started has no attempt line,
  or `npm view` fails with anything but E404 three times), the lane stops
  before any second dispatch and mails the mayor.
- **Staged versions.** A version the run attempted that npm still does not
  show after 30 minutes is not uploaded again: a second upload fails with E409
  ("Cannot publish over previously staged version"). While the old token
  exists, the lane first reads npm's staged list for it: `absent` means nothing
  was uploaded and a dispatch may upload it, `validating` means keep waiting.
  Otherwise the lane stops before the tag and mails the mayor with the package,
  the version and its status. The operator approves it under Staged Packages on
  npmjs.com, and a further dispatch then finishes the release.
- **Token fallback.** If the second run fails too, the lane first applies the
  same reading, waiting and staged path to it, and dispatches no third run.
  Only when every version it attempted is visible and packages are still
  missing, and the old token still exists (`pnpm run check:npm-auth` exits 0),
  the lane publishes the rest from the box with the token block, once: an E409
  there is the staged path, not a retry. Then it mails the mayor. Without the
  token it stops before the tag and mails the mayor.
- **One dispatch at a time.** The lane records every dispatch (mode, run id,
  commit, time) in a `/tmp` file and in the release bead's notes, and reads the
  union of the two before it dispatches. It dispatches nothing while a run of
  the same mode for the release commit is open or less than 10 minutes old on
  GitHub, or recorded less than 10 minutes ago and not yet listed by GitHub as
  completed. A further `publish` needs an explicit switch, `AGAIN`, equal to
  the larger of the publish runs GitHub holds and the record holds. So running a
  block twice still dispatches once, also in the seconds before GitHub lists a
  new run. Every stop after the push says that `stable` is pushed and at which
  commit.

If a published version is broken, `npm deprecate @apicity/<pkg>@<version>
"reason"` from the publishing account. Within 72h of publish you can
`npm unpublish` instead, but deprecate is preferred for any version
consumers might already have installed. Neither works through trusted
publishing: it publishes only. Deprecating needs an npm token with write access
to the package, or the operator in their own `npm login` session.
