# @apicity/cli

One command per upstream endpoint, for every `@apicity/*` provider package —
plus the agent skill that teaches a coding agent to find and call them.

The endpoint list is the monorepo's `scripts/endpoint-docs.tsv` (bundled as
`dist/endpoint-docs.tsv` for installed users), so the command surface stays in
lockstep with the providers: no curated subset, no new abstractions.

Renamed from `@apicity/mcp-server`. MCP support was removed in September 2026;
[MCP.md](../../MCP.md) is the migration note.

## Install

```bash
npm install -g @apicity/cli
# or run it without installing
npx -y @apicity/cli@latest commands --provider openai
```

Use `@latest` with `npx`; bare `npx -y @apicity/cli` can reuse an older cached
package that does not know newer flags. Node.js 20 or newer.

## Calling an endpoint

```text
apicity <provider> <dotPath> [--method M] [--<param> <value>…] [--data <json>] [global flags]
```

`<dotPath>` is the endpoint's path in the provider tree, exactly as
`scripts/endpoint-docs.tsv` and the provider READMEs spell it:

```bash
apicity xai v1.tokenizeText --data '{"model":"grok-3","text":"Hello, world!"}'
apicity openai v1.models --method GET
apicity binance api.v3.time
```

Discovery comes first and costs nothing — no credential, no network, no
provider package loaded:

```bash
apicity providers                     # every provider, its env vars, whether set
apicity commands --provider openligadb # that provider's endpoints
apicity describe xai v1.tokenizeText  # one endpoint: schema, example, call shape
apicity xai v1.tokenizeText --help    # the same description, from the call form
```

A dotPath that carries more than one HTTP method exits `ambiguous` (8) until
`--method` picks one. So do six dotPaths that only delete, although their name
does not say so; pass `--method DELETE` to run one:

- `fal v1.models.requests.payloads`, which erases the stored input and output of
  a request for good
- `fireworks inference.v1.accounts.apiKeys`
- `simplefunctions api.dashboard2.marketWatch.panels`
- `simplefunctions api.portfolio.secrets`
- `simplefunctions api.thesis.positions`
- `simplefunctions api.thesis.strategies`

A `WS` row does not make an HTTP dotPath ambiguous on its own, and invoking a
`WS` row exits `usage` (1) because the CLI does not open WebSocket sessions (use
`apicity describe <provider> <dotPath>` — with `--method WS` when the path also
answers HTTP — for the message schema, then open the session from code).
`apicity <provider>` on its own is shorthand for
`apicity commands --provider <provider>`.

### Parameters

`apicity describe` shows which values an endpoint accepts. Write a flag as
`--<name> <value>` or `--<name>=<value>`.

- **Path parameters** are passed to the endpoint function as arguments.
  `apicity describe` lists them as `pathParams`.

  ```bash
  apicity openai v1.files.content --method GET --id file-abc123
  ```

- **Request fields** are merged into the request object, so a flag and `--data`
  are interchangeable. `apicity describe` lists them as `requestParams`.

  ```bash
  apicity s3 objects.get --bucket my-bucket --key photo.png
  apicity s3 objects.get --data '{"bucket":"my-bucket","key":"photo.png"}'
  ```

- **Additional arguments** appear in `dataParams` when the endpoint takes
  arguments outside the URL. Pass them by name in `--data`. Check
  `callShape.arguments` in `describe --json` for types, aliases and optional
  values. A string also works as a flag. Keep large IDs in quotes in JSON
  to preserve every digit.

  ```bash
  apicity x v2.media.upload --method GET --mediaId 123
  apicity x v2.media.upload --method GET --data '{"media_id":"123"}'
  apicity xai managementApi.v1.collections.documents.batchGet --collectionId c1 --data '{"fileIds":["f1","f2"]}'
  ```

- **Provider-supplied placeholders** come from the factory. For example,
  passing Telegram's `{token}` or thesportsdb's `{apiKey}` as a flag is a
  usage error.

Both `--vector_store_id` and `--vectorStoreId` work for the same placeholder.
For additional arguments either spelling also works in JSON. Choose one
spelling per argument. A flag overrides the same key in `--data`.

Put other request fields, including ordinary query filters, in `--data`.
Flags carry strings and `--data` preserves JSON types.

```bash
apicity omkar feed.trending --data '{"country":"TH"}'
```

### The request body

`--data '<json>'`, `--data-file <path>`, or `--data -` to read stdin — that
last one is the only stdin the CLI ever reads, and nothing prompts. Passing
both `--data` and `--data-file` is a usage error, as is a body that is not
valid JSON.

When `callShape.body` is `"none"`, the function has no request object.
Only its declared arguments can go in `--data`. A bare value fills the
next argument, so `--data '"123"'` works for X media status and
`--data '["f1","f2"]'` works for xAI batchGet. A bare string can also fill
an optional path ID when its flag is absent. Omit `--data` when there is
no argument left.

For the ElevenLabs RAG overview use `apicity elevenlabs
v1.convai.knowledgeBase.ragIndex --method GET`. To inspect one document use
`apicity elevenlabs v1.convai.knowledgeBase.ragIndex.get --documentationId doc_1`.

### Upload a local file

Put `{"$file": "<path>"}` in the JSON at a `file` slot shown by
`apicity describe`. In `describe --json`, look for `type: "file"` or a nested
path such as `files: ["[].data"]` in `callShape.arguments`. These four calls
accept files.

```bash
apicity anthropic v1.files --data '{"file":{"$file":"./report.pdf"}}'
apicity anthropic v1.skills.create --data '{"display_title":"Reports","files":[{"path":"reports/SKILL.md","data":{"$file":"./reports/SKILL.md"}}]}'
apicity anthropic v1.skills.versions.create --skillId skill_1 --data '{"files":[{"path":"reports/SKILL.md","data":{"$file":"./reports/SKILL.md"}}]}'
apicity xai v1.files --method POST --data '{"file":{"$file":"./notes.txt"},"filename":"notes.txt","purpose":"assistants"}'
```

The optional `name` and `type` keys override the local basename and inferred
media type, as in `{"$file":"./source","name":"report.pdf","type":"application/pdf"}`.
Unknown extensions leave the type empty. Anthropic skills use each item's
`path` as its multipart filename. xAI requires its own `filename` even when
you set `name`. Both `displayTitle` and `display_title` work for a skill.

Relative paths start in the working directory, including when `--data-file`
supplies the JSON. Each file must be readable, regular and at most 512 MiB.
The CLI follows symlinks and refuses the active env file, the pay-gate
secret file, files in `~/.config/apicity`, and files in the configured grant,
ledger and HAR directories. A bare string or `@path` at a file slot, extra
keys on a marker, and `$file` anywhere else are usage errors.

The CLI reads each file once. Approval hashes, `meta.request` in the JSON
envelope and the HAR request context use a descriptor in place of the file.
`--verbose` logs the descriptors. Each contains the SHA-256 digest, byte
count, name and media type. Local paths and file contents stay out of these
records. The HTTP capture summarizes multipart file parts separately.

## Global flags

Every flag below works on the **endpoint form**. An endpoint's own parameter
flags come from its call shape, so a provider that ships a `--json` parameter
tomorrow cannot collide with this table.

The built-ins read their own smaller sets, because each has argv the shared
table has no business interpreting: `commands`, `describe` and `providers` take
`--json` and `--quiet` plus `--provider` and `--method`, and `--env-file`,
`--op-vault` and `--op-token`, which decide what they count as configured;
`skill`, `setup` and `doctor` take `--json` and `--remove`, and
`setup 1password` also `--no-verify`. Passing one of the flags below to a
built-in that does not know it is a usage error (`--verbose needs a value`,
exit 1) rather than a silent no-op, and `doctor` names an argument it ignored
on stderr.

| Flag                            | Description                                                                                                                                                                                     |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--json`                        | Force the machine envelope, even at a terminal. With `--quiet`, force compact JSON.                                                                                                             |
| `--quiet`                       | Print the data alone, without the envelope.                                                                                                                                                     |
| `--capture-har [all\|failures]` | Capture scrubbed endpoint calls; bare means all. Overrides APICITY_HAR_CAPTURE.                                                                                                                 |
| `--verbose`                     | Log the method, scrubbed URL, status or error name, and elapsed time to stderr for each HTTP call. Headers and bodies are omitted.                                                              |
| `--method <M>`                  | Pick one method when a dotPath answers several.                                                                                                                                                 |
| `--data <json>`                 | The request body; `-` reads stdin.                                                                                                                                                              |
| `--data-file <path>`            | The request body, read from a file; `-` reads stdin.                                                                                                                                            |
| `--otp <token>`                 | A gated endpoint's OTP approval, needed only when the operator armed the gate; refused with no secret ([Paid endpoints](#paid-endpoints)).                                                      |
| `--output-dir <path>`           | Where binary results and downloaded media land. Also `APICITY_OUTPUT_DIR`.                                                                                                                      |
| `--env-file <path>`             | Load provider settings from a dotenv file. Set env vars win; `op://` references resolve (see [1Password](#1password)).                                                                          |
| `--op-vault <vault>`            | The vault convention: fill missing credentials from `op://<vault>/<ENV_VAR>/password`. Also `APICITY_OP_VAULT`.                                                                                 |
| `--op-token <token>`            | 1Password service-account token: a literal, `env:VAR`, `$VAR`, or a variable name. It also authenticates `op://` references. `--op-service-token` is an alias. Also `APICITY_OP_SERVICE_TOKEN`. |
| `--paygate-secret-file <path>`  | Arms the pay gate: the shared HMAC secret that verifies gated-endpoint OTPs. Unset, the gate is off. Also `APICITY_PAYGATE_SECRET_FILE`.                                                        |
| `--base-url <url>`              | Override the provider's base URL (see the note below).                                                                                                                                          |
| `--timeout <ms>`                | Override the provider's request timeout, in milliseconds.                                                                                                                                       |
| `--help`, `-h`                  | On the endpoint form, describe the endpoint; otherwise print usage.                                                                                                                             |
| `--version`                     | Print the package version.                                                                                                                                                                      |

**`--base-url` and `--timeout` reach the addressed factory, and support is not
uniform.** They are merged into the factory's options as `baseURL` (`baseUrl`
for zaicoding, the one factory that spells it that way) and `timeout` in
milliseconds. A factory that reads neither ignores them silently rather than
failing; a few — alibaba, for one — compose a second upstream base from the
origin of what you pass rather than its whole path; and an endpoint whose
upstream lives on its own host (xai's management API, fireworks' inference
base) keeps that host whatever `--base-url` says.

Use `--verbose` to check the requested URL. The log masks Telegram bot tokens
and TheSportsDB v1 keys with `***` and removes known signing credentials from
download URLs. With `--base-url` on an endpoint that puts a credential in the
URL, the log replaces the whole URL with `***`. Other query values can still
contain private data.

## Built-in commands

| Command                          | What it does                                                                                                                                                                             |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apicity commands`               | Every endpoint, or one provider's with `--provider`. `--json` for a catalog.                                                                                                             |
| `apicity describe <p> <dotPath>` | One endpoint: method, URL, docs URL, path parameters, request parameters, whether it is paid, its billing kind, whether and where it is gated (`gated`, `gate`), and the request schema. |
| `apicity providers`              | Every provider, the env vars it reads (names only) and whether it is configured.                                                                                                         |
| `apicity frontier [type]`        | Ranked image, video, speech and music models for a task type. `--provider` filters. `--json` for the rows.                                                                               |
| `apicity skill`                  | Print the agent skill this package ships, byte for byte.                                                                                                                                 |
| `apicity skill install`          | Install that skill into `~/.agents/skills/apicity`. `--remove` undoes it.                                                                                                                |
| `apicity setup claude`           | Install the skill and the Claude Code plugin.                                                                                                                                            |
| `apicity setup codex`            | Install the skill Codex reads.                                                                                                                                                           |
| `apicity setup agents`           | Install the skill; connect an agent when exactly one is unambiguous.                                                                                                                     |
| `apicity setup 1password`        | Save `--op-vault` and `--op-token` to the env file and check them once; `--no-verify`, `--remove`.                                                                                       |
| `apicity setup`                  | `setup agents`. `--remove` removes the plugin and everything this CLI wrote.                                                                                                             |
| `apicity doctor`                 | Twelve rows about this host's install, always exit 0.                                                                                                                                    |
| `apicity help [topic]`           | Usage, or one of the topics `output`, `exit-codes`, `environment`, `agents`.                                                                                                             |
| `apicity version`                | The package version.                                                                                                                                                                     |

## Frontier models

`apicity frontier` lists the 13 task types: image (`t2i`, `i2i`), video (`t2v`, `i2v`, `v2v`, `r2v`), speech (`stt`, `stt-streaming`, `tts`, `tts-clone`, `s2s`) and music (`music-vocal`, `music-instrumental`), each with its leaderboard, capture date, mapped models and `metric`. `apicity frontier <type>` takes a code, a long name (`text-to-speech`) or an alias (`asr`), and lists the ranked models, the score in the board's metric, the endpoint to call (`dotPath`, and `modelId` when the endpoint is shared), and a `price` from the bundled cost tables (`0.04-0.16 USD/s`, `0.08 USD/image`, `dynamic`, or `-`). The score column is `elo` (image, video, text-to-speech and music; higher is better), `wer (%)` (speech-to-text; lower is better) or `index` (speech-to-speech, 0-100; higher is better). A row whose call opens a realtime session prints `(websocket)` after its dotPath, and a row's note prints under the table, as does the list of ranked models no wrapped provider serves (`not yet in apicity`). `--json` rows carry `score`, `metric`, `elo` on Elo boards only, `transport` when set, and the price object. `--provider` keeps one provider's rows. The list is a committed snapshot; the tables are in [docs/frontier.md](../../docs/frontier.md).

## Environment variables

| Variable                      | Effect                                                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `APICITY_ENV_FILE`            | The dotenv file to load when `--env-file` is absent.                                                               |
| `APICITY_OP_VAULT`            | The 1Password vault, as `--op-vault`; `apicity setup 1password` saves it.                                          |
| `APICITY_OP_SERVICE_TOKEN`    | The 1Password token, as `--op-token`; `apicity setup 1password` saves it.                                          |
| `APICITY_PAYGATE_SECRET_FILE` | The pay-gate secret file that arms the gate, as `--paygate-secret-file`.                                           |
| `APICITY_PAYGATE_GRANT_DIR`   | Provider grant directory; defaults to `~/.config/apicity/paygate-grants` (`--env-file` moves it for the CLI only). |
| `APICITY_PAYGATE_LEDGER_DIR`  | Consumed-OTP ledger directory; defaults to `~/.config/apicity/paygate-consumed`.                                   |
| `APICITY_HAR_CAPTURE`         | `all`, `failures` or `off` (default). Endpoint flag wins.                                                          |
| `APICITY_HAR_DIR`             | Capture directory; defaults to `$HOME/.config/apicity/har`.                                                        |
| `APICITY_OUTPUT_DIR`          | Where results land, as `--output-dir`.                                                                             |
| `APICITY_SETUP_AGENT`         | `claude`, `codex`, `all` or `none` — what `apicity setup agents` connects.                                         |
| `CLAUDE_PROJECT_DIR`          | Read by Claude Code sessions; the output directory when nothing else says.                                         |
| Provider variables            | One or more per provider; see [Credentials](#credentials).                                                         |

With no `--env-file` and no `APICITY_ENV_FILE`, a call loads
`~/.config/apicity/.env` when that file exists. For each variable of the
addressed provider — that provider alone, never all 28 — the first source that
has one wins:

1. a value already set in the environment;
2. a literal in the env file;
3. an `op://` reference, the environment's before the env file's, resolved
   through `op` (see [1Password](#1password));
4. the vault convention, `op://<vault>/<VAR>/password`, when a vault and a
   token are both configured.

## Exit codes

`apicity help exit-codes` prints this table. Branch on the `code` field of the
error envelope rather than on the number: several codes share a status and the
numbers may gain siblings.

```text
code                    exit
0                       0
usage, skill_unmanaged  1
not_found               2
auth                    3
forbidden, paygate      4
rate_limit              5
network                 6
api, setup_incomplete   7
ambiguous               8
```

| `code`             | Raised when                                                                                                                                                                  |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `usage`            | An unknown flag, a missing required `--<param>`, invalid `--data`, an unreadable `--data-file`, or a refused flag combination.                                               |
| `skill_unmanaged`  | A skill directory exists that this CLI did not write, so it will not be overwritten.                                                                                         |
| `not_found`        | An unknown provider, command or dotPath; a `--method` naming a method the dotPath does not answer (exit 2; `hint` lists the methods it does); or upstream answered HTTP 404. |
| `auth`             | The addressed provider has no credential configured, a 1Password read failed, or upstream answered HTTP 401.                                                                 |
| `forbidden`        | Upstream answered HTTP 403.                                                                                                                                                  |
| `paygate`          | The operator's armed gate refused a missing, malformed, expired, mismatched or replayed OTP, or an `--otp` reached a host with no secret. Its code is in `hint`.             |
| `rate_limit`       | Upstream answered HTTP 429.                                                                                                                                                  |
| `network`          | The request never landed: DNS failure, refused connection, abort or timeout.                                                                                                 |
| `api`              | Any other upstream non-2xx status or provider exception, and local operational failures such as an unwritable output directory.                                              |
| `setup_incomplete` | An agent that was asked for explicitly is not installed, or the packaged skill is missing.                                                                                   |
| `ambiguous`        | The dotPath answers several methods, or only deletes although its name does not say so, and `--method` was not given.                                                        |

## Credentials

Every provider reads its credential from the environment. The CLI prints
variable **names** and whether they are set — never a value, on any command, in
any mode.

| Provider                 | Env var                                                                                                                                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `openai`                 | `OPENAI_API_KEY`                                                                                                                                                                                              |
| `xai`                    | `XAI_API_KEY`                                                                                                                                                                                                 |
| `anthropic`              | `ANTHROPIC_API_KEY`                                                                                                                                                                                           |
| `fireworks`              | `FIREWORKS_API_KEY`                                                                                                                                                                                           |
| `fal`                    | `FAL_API_KEY`                                                                                                                                                                                                 |
| `google`                 | `GOOGLE_API_KEY`                                                                                                                                                                                              |
| `googleflow`             | `GOOGLE_FLOW_API_KEY`                                                                                                                                                                                         |
| `dolthub`                | `DOLTHUB_API_KEY`                                                                                                                                                                                             |
| `dropbox`                | `DROPBOX_OAUTH_TOKEN`                                                                                                                                                                                         |
| `simplefunctions`        | `SIMPLEFUNCTIONS_API_KEY` _(optional — keyless endpoints work without it)_                                                                                                                                    |
| `kie`                    | `KIE_API_KEY`                                                                                                                                                                                                 |
| `kimicoding`             | `KIMI_CODING_API_KEY`                                                                                                                                                                                         |
| `alibaba`                | `DASHSCOPE_API_KEY`                                                                                                                                                                                           |
| `zaicoding`              | `ZAI_CODING_PLAN_API_KEY`                                                                                                                                                                                     |
| `binance`                | _(none — public API)_                                                                                                                                                                                         |
| `openligadb`             | _(none — public API)_                                                                                                                                                                                         |
| `openf1`                 | _(none — public API)_                                                                                                                                                                                         |
| `endless`                | _(none — public API)_                                                                                                                                                                                         |
| `tiktok-creative-center` | _(none — public API)_                                                                                                                                                                                         |
| `elevenlabs`             | `ELEVENLABS_API_KEY`                                                                                                                                                                                          |
| `s3`                     | `S3_ACCESS_KEY_ID` + `S3_SECRET_ACCESS_KEY`                                                                                                                                                                   |
| `b2`                     | `B2_ACCESS_KEY_ID` + `B2_SECRET_ACCESS_KEY` + `B2_REGION`                                                                                                                                                     |
| `x`                      | `X_ACCESS_TOKEN`                                                                                                                                                                                              |
| `meta`                   | `IG_ACCESS_TOKEN`                                                                                                                                                                                             |
| `polymarket`             | `POLYMARKET_CLOB_API_KEY` + `POLYMARKET_CLOB_API_SECRET` + `POLYMARKET_CLOB_API_PASSPHRASE` + `POLYMARKET_ADDRESS` + `POLYMARKET_PRIVATE_KEY` + `POLYMARKET_FUNDER_ADDRESS` _(public market data needs none)_ |
| `free-media-upload`      | _(none — public API)_                                                                                                                                                                                         |
| `youtube`                | `YOUTUBE_ACCESS_TOKEN` _(optional — keyless endpoints work without it)_                                                                                                                                       |
| `telegram`               | `TELEGRAM_BOT_KEY`                                                                                                                                                                                            |
| `machgen`                | `MACHGEN_API_KEY`                                                                                                                                                                                             |
| `quo`                    | `QUO_API_KEY`                                                                                                                                                                                                 |
| `omkar`                  | `OMKAR_API_KEY`                                                                                                                                                                                               |
| `nunchux`                | `NUNCHUX_API_KEY`                                                                                                                                                                                             |
| `wavespeed`              | `WAVESPEED_API_KEY`                                                                                                                                                                                           |
| `agnes`                  | `AGNES_AI_API_KEY`                                                                                                                                                                                            |
| `bach`                   | `BACH_API_KEY`                                                                                                                                                                                                |
| `firecrawl`              | `FIRECRAWL_API_KEY`                                                                                                                                                                                           |
| `flow2api`               | `FLOW2API_API_KEY` _(`FLOW2API_BASE_URL` sets the server origin; `--base-url` wins)_                                                                                                                          |
| `thesportsdb`            | `THESPORTSDB_API_KEY` _(optional — keyless endpoints work without it)_                                                                                                                                        |

`apicity providers` prints this table for the machine you are on, with a
`configured` column. `POLYMARKET_SIGNATURE_TYPE` is public configuration rather
than a secret: set it to the account's verified value (`0`, `1`, `2` or `3`)
alongside the credential bundle, as a literal or an explicit `op://` reference.
Polymarket refuses to load a credential bundle without it.

### 1Password

An env file can hold `op://<vault>/<item>/<field>` references instead of
literals. That is the format `op run --env-file` reads, and the one this
repository's own `.env` uses, where an item's title need not match its
variable:

```bash
FIREWORKS_API_KEY=op://Apicity/FIREWORKS_AI_API_KEY/password
```

A call resolves the references of the provider it addresses, and only those,
in one `op inject` however many there are. `op` authenticates with the
configured service-account token when there is one (`--op-token`,
`APICITY_OP_SERVICE_TOKEN` or the env file), and otherwise with its own
sign-in: `OP_SERVICE_ACCOUNT_TOKEN`, the desktop app, or `op signin`. A
reference names its own vault, so it needs no `--op-vault`. One that cannot be
resolved is exit 3 `auth`, naming the variable and the reference, never a
value. In addition to the credential variables listed above, explicit
references resolve for these existing factory settings:

| Provider     | Additional reference variables |
| ------------ | ------------------------------ |
| `s3`         | `S3_REGION`, `S3_ENDPOINT`     |
| `b2`         | `B2_ENDPOINT`                  |
| `polymarket` | `POLYMARKET_SIGNATURE_TYPE`    |
| All others   | None                           |

Settings and credentials share the same reference batch and precedence rules.
These settings are not added to the credential requirements, the offline
`configured` check, or automatic vault-convention lookup. Omitted settings
retain their existing defaults and factory validation. `B2_REGION` remains
part of B2's required credential-variable set. `FIREWORKS_ACCOUNT_ID` and
`XAI_MANAGEMENT_API_KEY` are not CLI factory inputs and are not resolved;
this does not introduce account-ID defaults or management-key wiring.

The vault convention fills what is still missing from
`op://<vault>/<VAR>/password`, once a vault and a token are both configured.
An item the vault lacks is exit 3 `auth`, naming the variable and the
reference it expected, except for the four providers whose credential is
optional: `polymarket`, `simplefunctions`, `thesportsdb` and `youtube` take
the items the vault has and skip the rest, so their keyless endpoints work
with a vault that holds none of them. A vault that holds part of polymarket's
bundle resolves that part, and polymarket then applies its own rule: without
`POLYMARKET_SIGNATURE_TYPE` it refuses the bundle with exit 7 `api`.
Save the pair once, and every later call on this host uses it:

```bash
apicity setup 1password --op-vault Apicity --op-token env:OP_SERVICE_ACCOUNT_TOKEN
```

That writes `APICITY_OP_VAULT` and `APICITY_OP_SERVICE_TOKEN` to the env file
a call loads, replacing those two lines in place and leaving every other line
as it was. The token is saved exactly as given, so the `env:VAR` form keeps
the secret itself off disk: prefer it to a literal. A directory the command
creates is `0700` and a file `0600`; an existing file keeps its mode. It asks
nothing: the vault and token come from the flags, else from those two
variables in the environment, never from the file. It then checks the pair
once with `op item list`, with the token in `op`'s environment rather than on
its command line, and answers exit 7 when `op` is missing, 3 when 1Password
refuses the pair and 6 on a timeout; the lines stay written either way.
`--no-verify` skips that check, and `apicity setup 1password --remove` deletes
the two lines and nothing else.

In `apicity providers`, `commands` and `describe`, `configured` means the CLI
knows where each credential comes from: a variable in the environment, a
literal or `op://` reference in the env file, or the vault convention when a
vault and a token are both configured. Those commands never run `op`, so
whether the vault really holds an item shows at call time and in
`apicity doctor`.

## Output

One rule decides everything the CLI prints: `--json`, **or** a stdout that is
not a terminal, selects the machine envelopes; a terminal without `--json`
selects the pretty form. Both carry the same data.

```jsonc
// success, on stdout
{ "ok": true, "data": { … }, "summary": "…", "meta": { … } }

// failure, on stderr — one line, and nothing on stdout
{ "ok": false, "error": "…", "code": "…", "hint": "…", "meta": { … } }
```

`hint` is present only when the CLI, or the provider error itself, has one.

**The discovery commands answer the same envelope.** `commands`, `describe`
and `providers` — and the `apicity <provider>` and `--help` forms that reuse
them — put their result under `data` like every other command (`skill install`,
`setup`, `doctor`, and any endpoint call), so a `jq` filter reads it there:

```bash
apicity commands --provider openligadb --json | jq '.data | length'
apicity describe kie api.v1.jobs.createTask --json | jq '.data.paid'
```

At a terminal without `--json`, `commands` and `providers` print an aligned
table and `describe` a text block instead. A **failure** follows the one rule
above on every path, discovery included: the error envelope whenever stdout is
a pipe or `--json` is passed, and `Error:` plus `hint:` lines at a terminal
without it.

Success goes to stdout and failure to stderr, never both for one invocation.
`--quiet` prints the data alone — compactly with `--json`, so
`apicity … --json --quiet` is one line a shell can hand to another program.

**Media and binary results are persisted, not printed.** A binary response
(`openai v1.audio.speech`, say) is written to the output directory and the data
becomes `{ savedTo, bytes }`. In a JSON response, the CLI downloads HTTP and
HTTPS links under `url`, `downloadUrl`, `download_url`, `audio_url`, `audioUrl`,
`video_url`, `videoUrl`, `image_url`, `imageUrl`, `fileUrl`, `file_url`,
`maskUrl` and Gemini's `fileData.fileUri`. It adds a sibling `<key>_savedTo`
beside each link. For `resultUrls` (KIE) and `outputs` (WaveSpeed), the paths
in `<key>_savedTo` follow the list order. For KIE's `resultJson` string, the
paths follow the order of the first occurrence of each distinct link. An item
that was not saved is `null`, and the original value stays as it was. For KIE
segment masks, `data.response.resultObject.segments[].maskUrl_savedTo` and
`data.resultJson_savedTo` report the same path for each repeated link. `gcsUri`
(`gs://bucket/object`) values are fetched from the GCS JSON media API (using
`GOOGLE_OAUTH_TOKEN` as Bearer auth for `google` when set) and reported in
`gcsUri_savedTo`.
Inline base64 media is decoded and written to the output directory. The base64
string becomes a compact `<saved: N bytes>` summary, with `<key>_savedTo` and
`<key>_bytes` siblings. Six shapes are recognized:

- `bytesBase64Encoded` (Vertex AI, such as Veo videos), typed by the `mimeType`
  beside it.
- `inlineData: { mimeType, data }` (Gemini `generateContent` images and speech),
  reported as `data_savedTo` and `data_bytes` inside `inlineData`.
- `{ type, mime_type, data }` (Gemini Interactions `steps[].content[]` images,
  videos and audio, when `type` is `image`, `video` or `audio` and `mime_type`
  starts with `image/`, `video/` or `audio/`), reported as `data_savedTo` and
  `data_bytes`. A `data` key anywhere else is left alone.
- `b64_json` (OpenAI Images), typed by the response's `output_format`, else by
  the `mime_type` beside it, else by what the endpoint makes (PNG for an
  image).
- `audio_base64` (ElevenLabs speech and dialogue with timestamps), typed by the
  request's `output_format` (for example `pcm_16000` or `wav_44100`), else MP3.
- `audio_base_64` (ElevenLabs voice design and remix previews), typed by the
  `media_type` beside it.

A URL that answers with a web page (`text/html`), such as a web-search
citation, is left as sent: the transfer stops at the headers and nothing is
saved. When one response yields several files, each name ends in its number
(`-1`, `-2`, …), so downloads that finish in the same millisecond never
overwrite each other. A link that one response repeats is fetched once, and every
place it appears reports the same path.
An object that also carries an `upload_url` or `uploadUrl` is an upload ticket
(`fal storage.upload.initiate`, say): nothing exists at its URLs until you PUT
the bytes, so none of them is fetched and the object comes back as sent. An
`endless` result comes back as sent too: its `url` fields are TikTok and X
pages, not media.
A download that fails is inlined as `<key>_savedTo: "error: …"` (in a list, as
that item's entry) and never fails the call. One that goes 60 seconds without
receiving any data counts as failed, so a stalled transfer cannot hold the
result back. The directory is `--output-dir`, else `APICITY_OUTPUT_DIR`, else
`CLAUDE_PROJECT_DIR`, else the working directory.

Streaming endpoints are buffered into an array rather than streamed: the CLI
prints one document.

## Paid endpoints

In `apicity commands` and `apicity describe`, `billing` gives the reviewed
billing kind. The CLI sets `paid` and `gated` for `metered`, `accrual`,
`unpriced`, any unknown billing kind, and every entry in the SDK gate
registry. Before calling a billed endpoint, explain the charge.

KIE documents five voice and Omni operations as free. For example, run
`apicity describe kie api.v1.voice.validate --json`. Its `billing` is `"free"`
and `paid` is `true` because the operator gates task creation. On these rows
`gateReason` explains the approval requirement in both commands' JSON output
and in the terminal view of `describe`. Explain the gate without announcing a
charge.

The `gate` field shows where an armed host checks approval.

- `"sdk"` requires a per-request OTP for entries in `PAID_ENDPOINTS`. Both
  direct SDK and CLI calls go through the provider package's check.
- `"cli"` checks other billed calls in the CLI before calling the provider
  function. Direct SDK use stays unchanged.
- `"none"` leaves `free`, `followup` and `subscription` rows outside the SDK
  registry ungated.

The pay gate is **opt-in**. With no `--paygate-secret-file` and no
`APICITY_PAYGATE_SECRET_FILE`, calls without `--otp` go upstream directly on
every row. An `--otp` given on any paid row on such a host exits 4 `paygate`,
with `paygate-not-configured` repeated in `hint`: it is refused rather than
silently dropped, because whoever passes one believes a gate exists. A secret
file that reads as empty is exit 1 `usage` (`<path> is empty`), raised before
any provider is built, never a disarmed gate.

Naming a secret file arms the gate: the CLI holds the shared HMAC secret to
_verify_ an OTP (it never mints, and `grep -rn mintOtp packages/cli/src` finds
nothing). A missing or bad OTP fails closed with exit 4 (`otp-missing`,
`otp-expired`, `otp-mismatched-request`, …) repeated in `hint` along with the
exact mint command and `meta.requestHash`. A human mints an OTP out-of-band
from that secret:

```bash
apicity-paygate otp mint \
  --secret-file ./paygate.secret \
  --provider openai \
  --method POST \
  --dot-path v1.embeddings \
  --request-hash sha256:<hex>

apicity openai v1.embeddings --data-file request.json --otp <token>
```

For xAI file uploads use `--request-hash` with the refusal's `meta.requestHash`.
The hash covers the file descriptor in `meta.request`. The original JSON
with a local `$file` path would give a different hash.

For other rows with no URL path parameters (including all `"sdk"` registry rows), the
hashed request is the merged JSON body (`--bucket b` and `--data '{"bucket":"b"}'`
produce the same hash), so `--payload-file request.json` still mints for those
single-object requests. For `"cli"` rows with URL path parameters (`pathParams`),
the CLI hashes `{ "path": { <param>: <value> }, "body": <request> }` keyed by
`pathParams`. To check what a `requestHash` covers before minting, run the
caller's command without `--otp`: the refusal prints the exact same
`requestHash` without touching the provider.

Each OTP covers one provider, method, and `dotPath`, one exact request, is valid
until expiration (`10m` by default or `--ttl <duration>` with no upper limit),
and is spent on disk by the first run that presents it (a failed upstream call
still consumes its OTP). Consumed markers live under
`$APICITY_PAYGATE_LEDGER_DIR` (else `~/.config/apicity/paygate-consumed/`,
created `0700`, named by a SHA-256 hash of `jti` and pruned strictly past the
token's `exp`). This ledger is per host and per OS user (two hosts sharing one
secret do not share consumed tokens), and it is as tamper-proof as the secret
file: a caller running as the same OS user who could delete ledger files could
also read the secret, so the ledger closes accidental or careless replay rather
than hostile same-user tampering. Because `@apicity/cli` must read the secret
file, grant directory, and ledger when armed, the gate relies on agent rule
adherence. See [@apicity/cost](../provider/cost) and
[docs/paygate.md](../../docs/paygate.md) for the full spec.

### Grants

On an armed host, the operator can alternatively mint a time-boxed **provider
grant** (`1h` default, `24h` max) for any provider whose endpoints the CLI
gates (`gate: "cli"`). The `gate: "sdk"` registry rows (`kie` and `xai`) never
accept grants and still require an OTP per exact request.

```bash
# Install @apicity/cost globally or invoke via npx (`@apicity/cli` does not place apicity-paygate on PATH):
npx -p @apicity/cost apicity-paygate grant mint \
  --secret-file ./paygate.secret \
  --provider fal \
  --ttl 4h

npx -p @apicity/cost apicity-paygate grant list --secret-file ./paygate.secret
npx -p @apicity/cost apicity-paygate grant revoke --provider fal
```

Grants live at `$APICITY_PAYGATE_GRANT_DIR/<provider>.grant` (else
`~/.config/apicity/paygate-grants/<provider>.grant`) with mode `0600` inside a
`0700` directory; no CLI flag or env var carries the token itself, and nothing
ever prints the token. Setting `APICITY_PAYGATE_GRANT_DIR` in the CLI's `.env`
moves the directory for the CLI only (which is why refusal hints include
`--grant-dir <dir>`). A grant is reusable across calls and processes for that
OS user until its expiry — not single-use, and not bound to one session or
lane. An explicit `--otp` on a call always decides alone without checking or
recording against any grant file. Every call approved under a grant appends an
audit line (`ts`, `grant`, `provider`, `method`, `dotPath`, `requestHash`,
`expires`, `cwd`) to `<grant dir>/uses.jsonl` (`0600`) before dispatching (or
fails closed with `grant-unrecorded`). Removing the file with `grant revoke`
stops calls reading that directory, while copies kept elsewhere stay valid
until expiry; rotating the secret voids all grants and OTPs immediately. Keep
grant directories outside repositories and synced folders, and transfer grant
files directly without pasting tokens.

## The skill and the Claude Code plugin

`apicity skill` prints the agent skill this package ships — the guide that
teaches an agent the three discovery steps and the call. `apicity skill
install` writes it to `~/.agents/skills/apicity`, the location Codex and other
agents read directly, and links `~/.claude/skills/apicity` at it for Claude
Code.

Every directory this CLI writes carries `.managed-by-apicity` and an
`.installed-version` stamp. **Shape is not ownership**: a skill directory
without that marker was written by someone else, so the CLI refuses to
overwrite or remove it (`skill_unmanaged`, exit 1) and `--remove` reports it
under `kept`.

```bash
apicity setup claude   # skill + marketplace + plugin install
apicity setup codex    # skill; nothing is ever written under ~/.codex
apicity setup agents   # skill, plus whichever agent is unambiguous here
apicity setup --remove # uninstall the plugin, remove only what this CLI wrote
```

`apicity setup 1password` is the fourth form, and it touches only the env
file: see [1Password](#1password). Its `--remove` deletes the two lines it
wrote, `--no-verify` skips its `op item list` check, and no other form's
`--remove` ever opens the env file.

`setup claude` installs the skill first and unconditionally — the half that
works on every host — then runs `claude plugin marketplace add`,
`marketplace update` and `plugin install`, and decides the outcome by re-reading
`installed_plugins.json` rather than by trusting an exit status. It is
idempotent. `APICITY_SETUP_AGENT` (`claude`, `codex`, `all`, `none`) overrides
detection for `setup agents`; a typo warns and falls back to detection, because
that command's whole contract is that it finishes without asking anybody
anything.

`apicity doctor` reports twelve fixed rows — CLI and Node versions, env file,
1Password CLI and vault, pay-gate secret, output directory, providers
configured, skill install, skill freshness, Claude plugin and Codex — each
`ok`, `warning` or `error` with a `hint`. A check that does not apply to this
host says so at `ok` rather than disappearing, so `.data` has the same twelve
indices everywhere. It always exits 0: it is a report, not a gate. A skill
older than the installed CLI is a warning that names `apicity skill install`;
nothing re-syncs itself behind your back. The pay-gate secret row is `ok` when
no secret file is named by flag, the environment or the env file, because the
gate is then off; it is `error` for a file that is unreadable or empty, and it
never prints the file's contents.

The 1Password row finds the vault and the token as a call does, flag first,
then the environment, then the env file, and names where the token came from:
`env:VAR`, `$VAR` or a set variable name is shown, and a literal is only ever
called one. A token alone is `ok`, since `op://` references resolve with it. A
vault alone is an `error`, because every call then exits `usage`. With both,
doctor runs `op item list` on the vault once and warns, by name, about each
provider variable that nothing else supplies and the vault has no item for.
The Providers row counts providers the way `apicity providers` does, offline.

## What we took from hey-cli

This CLI is modelled on [basecamp/hey-cli](https://github.com/basecamp/hey-cli),
and the debt is worth naming precisely. **Adopted:** one binary whose
subcommands document themselves through `--help`; the success envelope
`{ok, data, summary, meta}` and the error envelope `{ok, error, code, hint,
meta}` with the same field names and semantics; `--quiet` for the data alone;
stable exit codes 0–8 printed by `apicity help exit-codes` as `hey help
exit-codes` prints hey's; a `commands --json` catalog, here derived from
`endpoint-docs.tsv`; the help topics, as `output`, `exit-codes`, `environment`
and `agents` (hey's `linked-accounts` has no apicity equivalent); `doctor` with
its `{name, status, message, hint}` rows; `skill` and `skill install` with an
ownership marker and a version stamp, spelled `.managed-by-apicity`;
`setup claude`, `setup codex` and `setup agents` with `--remove` and an
`APICITY_SETUP_AGENT` override where hey reads `HEY_SETUP_AGENT`; the
`.claude-plugin/` layout — `plugin.json`, the skills link and the SessionStart
liveness hook — plus a marketplace manifest so the repository installs; and
the README-and-`AGENTS.md` guidance for agents, here as the root README's
"Coding agents", this file, and the `apicity CLI` sections in
`.claude/CLAUDE.md` and `AGENTS.md`. **Adapted:** hey's styled
terminal output and JSON-when-piped rule, which here prints pretty data at a
terminal and the envelope everywhere else, with `--json` forcing it; hey's
`.surface` snapshot and `check-surface-compat`, replaced by a catalog-parity
test against `endpoint-docs.tsv` plus a pinned list of built-in commands; and
hey's automatic once-per-release skill re-sync, replaced by `doctor` reporting
a stale install for `apicity skill install` to refresh. hey's `API-COVERAGE.md`
and `STYLE.md` needed no equivalent: `scripts/endpoint-docs.tsv` already is the
inventory, and this repository's conventions live in `.claude/CLAUDE.md`.

**Not adopted, and why.** `--jq`: `--quiet` piped into real `jq` does the job,
so the built-in filter can wait. `--ids-only`, `--count`, `--markdown`,
`--html`, `--styled` and `--stats`: results here are arbitrary provider JSON
with no common list or id shape to shape. The first-run wizard, the interactive
sign-in offer and `HEY_NONINTERACTIVE`: apicity authenticates with API keys the
operator configures, there is nothing to sign into, nothing prompts, and bare
`apicity` prints help. Browser OAuth, the system keyring and the `auth` command
family: environment variables, a `.env` file and 1Password are the credential
story. The TUI, `watch`, `upgrade`, the installer scripts and the packaging
matrix (Homebrew, mise, Nix, deb, Scoop, Omarchy), the `.size-budget` and the
separate skills-sync repository: npm distributes this package, and the skill
ships inside it. hey's `mcp` subcommand: the operator removed MCP support
entirely on 2026-09-17, so there is no server to expose.

### Switching from `@apicity/mcp-server`

`@apicity/mcp-server` was renamed `@apicity/cli`, and MCP support ended with
`@apicity/mcp-server` 0.11.2: the CLI has no server to register.

1. **Install the CLI.** `npm install -g @apicity/cli` (or run it through
   `npx -y @apicity/cli@latest`).
2. **Check the host.** `apicity doctor` reports the CLI and Node versions, the
   env file, 1Password, the pay-gate secret, the output directory, how many
   providers are configured, and the skill and plugin install — one row each,
   `--json` for a machine.
3. **Connect the agents.** `apicity setup claude` installs the skill and the
   Claude Code plugin; `apicity setup codex` installs the skill Codex reads.
   `apicity setup agents` does whichever is unambiguous on this host.
4. **Remove the old MCP registration.** `claude mcp remove apicity`,
   `codex mcp remove apicity`, or delete the `mcpServers.apicity` entry from
   the client's config file. Agents reach the endpoints through the CLI and the
   skill from here on.
5. **Retire a launcher script.** A launcher that execs the old server bin from
   `node_modules/.bin` has nothing left to launch: remove it together with its
   `@apicity/mcp-server` dependency rather than repointing it. This
   repository's own city launcher is one such script.
6. **Tell the agents that cannot install plugins.** Add a short section to the
   project's `AGENTS.md` (and `CLAUDE.md` or `.claude/CLAUDE.md`, for Claude Code):

   > apicity is driven through the `apicity` CLI on PATH, never an MCP server.
   > Run `apicity --help` for the command set and `apicity skill` for the agent
   > guide (`apicity commands`, `apicity describe`, then the call). Credentials
   > are configured by the operator; never request, copy, or read them.

7. **After the release, the operator deprecates the old package** — a manual,
   post-publish step no part of the build performs:

   ```bash
   npm deprecate @apicity/mcp-server "Replaced by @apicity/cli; MCP support was removed, use the apicity CLI and agent skill"
   ```

## Programmatic use

```ts
import { loadCatalog } from "@apicity/cli";

const endpoints = await loadCatalog();
console.log(endpoints.filter((e) => e.provider === "openai").length);
```

`runMain()`, `zodToJsonSchema()`, `loadEnvFile()`, the pay-gate helpers
(`GateKind`, `gateRequest()`, `dispatchThroughGate()`, `GatedCall`,
`GrantRefusal`, `GrantRefusalCode`, `GRANT_USES_FILE`, `LedgerRefusal`,
`createPaygateLedgerStore()`, `ledgerDirectory()`, `ledgerMarkerName()`,
`readOtpExpirySeconds()`), and the 1Password helpers
are exported too. For diagnostics and bulk checks, `buildRegistry()` resolves
the tsv in one pass against every provider it can instantiate, skipping any
whose required credential is unset; `loadCatalog()` above is the cheap path.

Part of the [apicity](https://github.com/justintanner/apicity) monorepo.

## License

MIT — see [LICENSE](LICENSE).

## HAR capture

Capture is opt-in: pass `--capture-har` (all calls) or
`--capture-har failures` on an endpoint, or set `APICITY_HAR_CAPTURE` to
`all`, `failures` or `off`. The flag wins; the default is off and writes
nothing. `APICITY_HAR_DIR` defaults to `$HOME/.config/apicity/har`.
The CLI creates the capture directory with mode 0700 on the first capture write.
Success and error envelopes include `meta.har` when a file was written;
`--verbose` also prints its path on stderr. Successful calls in failures mode
have no file or `meta.har`. Capture errors do not change the endpoint result.
Media downloads and WebSockets are outside the capture scope.

```bash
apicity har list --dir ./captures --since 2026-10-01 --failures --provider openai --json
apicity har show <file-or-callId> --dir ./captures --bodies --json
apicity har scrub <file.har> [more.har ...] --check
apicity har scrub <file.har> [more.har ...]
```

`list` reads `index.jsonl`, newest first (ts, provider, endpoint, outcome,
status, file). `show` summarizes the call outcome, duration, context and each
exchange's method, URL, status, size, role and pollRepeat. `--bodies` adds
scrubbed request/response bodies and call input. `scrub` rewrites changed
files in place; `--check` only checks, names files needing changes and exits 1.
Management commands use local files and need no provider credentials.
`apicity doctor` reports capture mode, directory and writability without
creating the directory. Captures retain prompts, model parameters, media URLs
and responses; the shipped scrubber removes known credential fields, not
arbitrary sensitive text. Review captures before sharing them.

### HAR learning reports

Run `apicity har report <path...> [--provider fal,kie] [--endpoint dot.path]
[--since iso] [--baseline dir | --no-baseline] [--json]` to analyze captures or
legacy HAR recordings offline. Extract archives first. Output is Markdown even
when redirected; `--json` emits `{ok: true, data: ...}` with `schemaVersion: 1`.
Reports group errors, compare real request schemas, summarize defaults and
response drift, and include local failures. Nothing is sent to a provider.
See [the report contract](../../docs/har-capture.md#learning-report) for units,
filters, baseline rules and unavailable sections.

### HAR cost reports

Run `apicity har cost <path...> [--provider fal,kie] [--endpoint dot.path]
[--model m] [--since iso] [--tolerance 0.02] [--json]` to see what calls actually
cost and how many tokens they used, per provider, endpoint and model, from captures
or legacy HAR recordings. Output is Markdown even when redirected; `--json` emits
`{ok: true, data: ...}` with `schemaVersion: 1`. Equal inputs give equal bytes.
The report sets each call's quote, or today's tables when no quote was stored,
against its actual, and it lists rate corrections that a provider's stated charges
point to, as leads to check. Nothing is sent to a provider. See
[the report contract](../../docs/har-capture.md#cost-report).
