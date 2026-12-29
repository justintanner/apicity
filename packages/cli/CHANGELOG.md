# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- `apicity bach api.vdr.video.v2.retrieve --taskId <id>` reads one Bach 1.0 Pro (Video Rebirth) video task, for free. The key comes from `BACH_API_KEY` (ac-2ag26y).

- `@apicity/cli` accepts `{"$file": "<path>"}` in `--data` for Anthropic file uploads, skill creation and skill versions, and for xAI file uploads. Use `describe` to find the file slots. Each file can be up to 512 MiB. Approval hashes and captures use the file digest, size, name and type (ac-z1pgtf).

- `apicity frontier` lists 13 types: the six image and video boards, plus speech-to-text, streaming speech-to-text, text-to-speech, controlled-voice text-to-speech, speech-to-speech, and vocal and instrumental music. Each type gets a `metric` column (`elo`, `wer (%)` or `index`); the JSON carries the metric object. `apicity frontier <type>` heads column 3 with the board's metric and formats each score the way `docs/frontier.md` does (`1162`, `1.73%`, `90.1`). A row that opens a realtime session shows `(websocket)` beside its dotPath. `--json` rows add `score` and `metric` (and `transport` when set), keep `elo` on Elo boards, and omit it elsewhere. A type with no snapshot yet prints `no data yet` (ac-7hs25l).

- Persist inline base64 media under `bytesBase64Encoded` (such as Vertex AI Veo MP4s) to the output directory with sibling `bytesBase64Encoded_savedTo` and `bytesBase64Encoded_bytes` fields (replacing the raw base64 string with `<saved: N bytes>`), download `gcsUri` (`gs://bucket/object`) outputs via the GCS JSON media API, and forward optional `GOOGLE_OAUTH_TOKEN` to `@apicity/google` and GCS downloads (jt-h1k8.2).
- On a host with a pay-gate secret, the operator can mint a provider grant for one provider (`apicity-paygate grant mint --secret-file <path> --provider fal --ttl 4h`, default `1h`, max `24h`) to `$APICITY_PAYGATE_GRANT_DIR/<provider>.grant` (else `~/.config/apicity/paygate-grants/<provider>.grant`). Every `gate: "cli"` endpoint of that provider (584 across 17 billed providers) runs without `--otp` until expiry and appends a line to `uses.jsonl` (`ts`, `grant`, `provider`, `method`, `dotPath`, `requestHash`, `expires`, `cwd`). The 27 `gate: "sdk"` registry endpoints (`kie` 21, `xai` 6) never accept grants and still require a per-request OTP. Exported: `GrantRefusal`, `GrantRefusalCode`, `GRANT_USES_FILE` (ac-upjl0y).

- `apicity frontier <type>` prints an adapter beside the model id when
  the row has one, and prints that row's note under the table.
  `--json` keeps `adapter` and `note` on the row.
- `apicity frontier <type>` adds a price column from the bundled cost tables
  (`0.04-0.16 USD/s`, `0.08 USD/image`, `dynamic`, or `-`). `--json` includes
  the price object.
- `apicity frontier` lists image and video task types, and
  `apicity frontier <type>` lists the ranked models and the endpoint to call.
  `--provider` filters one provider. `--json` and `--quiet` follow the
  discovery output rule.
- Initial release.
- `apicity setup 1password --op-vault <vault> --op-token <token>` saves the
  1Password vault and service-account token to the CLI's env file
  (`APICITY_OP_VAULT` and `APICITY_OP_SERVICE_TOKEN`, the token as given, so
  `env:VAR` keeps it off disk) and checks the pair once with `op item list`.
  `--no-verify` skips the check, and `--remove` deletes the two lines. A new
  directory is created `0700` and a new file `0600`.
- `op://vault/item/field` references in the env file or the environment
  resolve for the provider a call addresses, all of them in one `op inject`,
  with the configured token or `op`'s own sign-in.

### Changed

- `apicity --help` summarises `frontier` as "Rank image, video, speech and music models and their prices.", and the README's command table and Frontier section, plus the skill's frontier paragraph, cover all 13 types: the type codes by medium, the score column (`elo`, `wer (%)`, `index`), the `(websocket)` dotPath marker and the `--json` row fields (ac-bc91yf).

- **Breaking:** On a host with a pay-gate secret, `apicity` now needs an OTP for every endpoint it marks paid (611 of 1,950 today: 27 `sdk`-gated registry rows plus 584 `cli`-gated rows across `metered`, `accrual`, and `unpriced`, LLM calls and S3 requests included), not only the 27 in `PAID_ENDPOINTS`. Nothing changes on a host without a secret, except passing `--otp` on any paid endpoint outside the registry now exits 4 with `paygate-not-configured` instead of being ignored. `gated` is now equal to `paid` on every row; `select(.gate == "sdk")` lists the 27 it used to mark (`CatalogEntry` gains required `gate: "sdk" | "cli" | "none"`, and `apicity describe` adds a `gate:` line). CLI-gated endpoints keep their existing provider call signatures (`bindArguments` adds `{ otp }` only for `gate: "sdk"` rows) and are verified by `dispatchThroughGate` / `@apicity/cost`'s `dispatchGated`, hashing `{ path, body }` when `pathParams` are non-empty or the merged request body otherwise. Pay-gate refusal hints now emit `--provider`, `--method`, `--dot-path`, and `--request-hash` instead of `--payload-file` and carry `meta.requestHash`. Exported helpers: `GateKind`, `gateRequest`, `dispatchThroughGate`, `GatedCall` (ac-cbun15). To keep an armed host working, mint a grant for each provider (see Added).

- `apicity` discovery: `paid` now follows each endpoint's reviewed billing record instead of the pay-gate registry, so it says whether a call bills. On this base 595 of 1,933 rows read paid (27 before): metered, accrual and unpriced billing reads paid; free, followup and subscription do not. Two new fields: `billing` (the record's kind) and `gated` (in the pay-gate registry; the same 27 rows). `select(.gated)` gives what `select(.paid)` gave before. `CatalogEntry` gains the two required fields. Invocation is unchanged: only `gated` binds the `--otp` approval slot, so a billed endpoint outside the registry is still called with the body alone (ac-e65yyk).

- **Breaking:** the pay gate is opt-in. With no `--paygate-secret-file` and no
  `APICITY_PAYGATE_SECRET_FILE`, a paid endpoint call now goes upstream
  directly. Naming a secret file arms the OTP gate, whose behavior is
  unchanged. An `--otp` given with no secret configured exits 4 `paygate`, and
  its `hint` names `paygate-not-configured`, `--paygate-secret-file` and
  `APICITY_PAYGATE_SECRET_FILE`. A secret file that is empty after trimming is
  exit 1 `usage` (`<path> is empty`) before any provider is built, where it
  used to exit 4. `apicity doctor`'s Paygate Secret File row reports an unset
  file at `ok` ("the pay gate is off") rather than as a warning, and an empty
  file as an `error`. Migration: if you relied on paid calls failing closed by
  default, set `--paygate-secret-file` or `APICITY_PAYGATE_SECRET_FILE`.
- Env-file `op://` lines now resolve, for the addressed provider's variables,
  instead of being skipped. Explicit setting references also resolve for
  `S3_REGION`, `S3_ENDPOINT`, `B2_ENDPOINT` and `POLYMARKET_SIGNATURE_TYPE`,
  in the same batch as credentials, without adding required credentials or
  automatic vault lookups. Other references are neither resolved nor
  exported, and a reference that cannot be resolved is exit 3 `auth`, naming
  the variable and the reference.
- A 1Password token without a vault is accepted: it authenticates `op://`
  references, and only the vault convention needs both. A vault without a
  token is still exit 1 `usage`.
- `configured` in `apicity providers`, `commands` and `describe`, and doctor's
  Providers row, now counts an env-file literal, an `op://` reference and the
  vault convention (vault and token both configured), including a pair saved
  in the env file. Those commands still never run `op`.
- `apicity doctor`'s 1Password CLI row reads the vault and token from flags,
  the environment and the env file. It reports a token alone as `ok`, a vault
  alone as an `error`, and with both lists the vault once and warns, by name,
  about provider variables it lacks. It names where the token came from and
  never prints a literal one.
- `SETUP_FORMS` gains `"1password"`; `apicity setup --remove` and the other
  forms' `--remove` never open the env file.
- The Claude Code plugin's SessionStart hook reads `apicity providers --json`
  instead of `apicity doctor --json`, so it never reaches 1Password. The line
  it prints is unchanged.
- `isProviderConfigured(name, env, sources?)`: with `sources` from the new
  `readCredentialSources`, it applies the meaning above; without, it answers
  exactly as before.
- `resolveCredentials` resolves `op://` references ahead of the vault
  convention, accepts a token without a vault, and takes two more seams,
  `listItemTitles` and `injectSecrets`, which `EndpointOptions` passes through.
- `OpInject` takes an optional second parameter, the token the `op` child
  receives as `OP_SERVICE_ACCOUNT_TOKEN`.
- `SubprocessOptions` gains an optional `env`, the variables layered over the
  child's inherited environment, and `SubprocessResult` an optional
  `notFound`, set when the binary is missing.
- `loadCatalog`, `listProviders`, `describeEndpoint`, `runCommands`,
  `runProviders` and `runDescribe` take a `flags` option (`envFile`,
  `opVault`, `opToken`), and their `configured` field now reads the env file
  and counts `op://` references and the vault convention.

### Fixed

- A bare call no longer deletes on five paths whose name does not say that they delete: `fireworks inference.v1.accounts.apiKeys` and `simplefunctions` `api.dashboard2.marketWatch.panels`, `api.portfolio.secrets`, `api.thesis.positions` and `api.thesis.strategies`. It exits `ambiguous` (8) and sends nothing. A script that deletes with one of them has to add `--method DELETE` (ac-pnxdpd).

- The request hash that an OTP approves now covers a member named `__proto__`. It was sent but left out of the hash, so two requests that differed only there shared one approval (ac-clozuw).

- No longer lists fal `GET v1.models.requests.payloads`, which sent DELETE and so erased the stored input and output of a request for good. To erase them, pass `--method DELETE`. Without it, `apicity fal v1.models.requests.payloads` still exits `ambiguous` and sends nothing (ac-1fu8xu).

- `kie api.v1.jobs.recordInfo` now saves each segment mask once. The path appears beside its `maskUrl` as `maskUrl_savedTo` and in `resultJson_savedTo` when the link appears in `resultJson` (ac-9r8m2q).

- X media status accepts `--mediaId 123` or `--data '{"media_id":"123"}'`. xAI batchGet accepts `--data '{"fileIds":["f1","f2"]}'`. Bare JSON strings and arrays still work for these calls. Quote the X ID in JSON. The ElevenLabs RAG overview takes no ID. Use `.ragIndex.get --documentationId` for a single document. Discovery lists additional arguments in `dataParams`. The CLI rejects unexpected request bodies before sending anything (ac-za4kjn).

- Overloaded collection/by-id rows across `openai` (7), `polymarket` (6), and `xai` (9) no longer expose internal union parameter names (`idOrOpts`, `reqOrId`, `modelIdOrSignal`, `paramsOrIdOrSignal`, `paramsOrFileId`, `paramsOrFileIdOrSignal`, `paramsOrVoiceIdOrSignal`, `paramsOrConditionIdOrSignal`) in `fullUrl`, `pathParams`, or error hints. Each row now shows its collection/create URL (including `POST https://api.openai.com/v1/chat/completions`) and accepts a plain optional flag (`--id`, `--modelId`, `--fileId`, `--voiceId`, `--conditionId`) while preserving the old internal name as a hidden alias (ac-c9kqo6).
- Links in the lists `resultUrls` (KIE) and `outputs` (WaveSpeed) and in the JSON string `resultJson` (KIE) are now downloaded, so `kie api.v1.jobs.recordInfo` and `wavespeed api.v3.predictions.result` save a finished task's files. Before, they printed the links and saved nothing. `<key>_savedTo` is a list of paths there: in the order of the list, or one per distinct link in the order `resultJson` names them, with `null` for an item that was not saved. The original values stay as they were. A link that one response repeats is now fetched once, whatever its key, and every place it appears reports the same path (ac-24zt0r).
- Inline base64 media in Gemini Interactions `steps[].content[]` items (`{ type, mime_type, data }` when `type` is `image`, `video` or `audio` and `mime_type` is `image/*`, `video/*` or `audio/*`), ElevenLabs speech/dialogue with timestamps (`audio_base64`, typed by the request's `output_format` such as `pcm_16000` or `wav_44100`, defaulting to MP3) and ElevenLabs voice design/remix previews (`previews[].audio_base_64`, typed by `media_type`) is now saved to the output directory instead of printed on stdout, with `<key>_savedTo`, `<key>_bytes` and `<saved: N bytes>`, and `audio/mpeg` saves with a `.mp3` extension (ac-g8p4b0).
- Inline base64 media in Gemini's `inlineData: { mimeType, data }` and OpenAI Images' `b64_json` is now saved to the output directory instead of printed on stdout, with `<key>_savedTo` and `<key>_bytes` siblings and the base64 string replaced by `<saved: N bytes>`, as `bytesBase64Encoded` already was. An http(s) link in Gemini's `fileData.fileUri` (a Flow2API video, say) is downloaded and reported in `fileUri_savedTo`. This covers `flow2api` and `google` `generateContent` (and `streamGenerateContent`), and the `openai`, `nunchux` and `xai` image calls (ac-1gbash).
- Captured calls record the endpoint's HTTP method in `log._apicity.method`, and `apicity har report` uses it to resolve a local-only call on a dot path with several methods (such as OpenAI `v1.responses`) instead of listing it as `method-ambiguous`. Older captures without the field are unchanged (ac-nq4uuw).
- Armed OTPs are now single-use across separate CLI runs via an on-disk consumed-token ledger (`$APICITY_PAYGATE_LEDGER_DIR`, else `~/.config/apicity/paygate-consumed/` at mode `0700`). Marker filenames hash `jti` with SHA-256 and store the token's `exp` so markers prune only after expiry; exclusive file creation (`O_EXCL`) stops concurrent races with `otp-replayed`, and an unwritable ledger refuses calls before dispatch (`paygate-ledger-unwritable`, naming the directory). Passed to both `gate: "sdk"` (`instantiateProvider` -> `kie`/`xai` factories) and `gate: "cli"` (`dispatchThroughGate` -> `dispatchGated`); unarmed hosts, un-gated calls, bad OTPs, and provider grants never touch or create the ledger (ac-ykn4bs).

- An upload ticket, an object carrying `upload_url` or `uploadUrl` such as
  the answer of fal's `storage.upload.initiate` and `initiateMultipart`, is
  returned as sent instead of having its `file_url` downloaded. Nothing exists
  there until the bytes are uploaded and fal's CDN holds that GET open, so the
  call printed nothing until it was killed. Any other download that goes 60
  seconds without data (`DOWNLOAD_STALL_TIMEOUT_MS`) is now abandoned and
  reported in its `<key>_savedTo` as an error instead of waiting forever;
  `downloadUrlsInResult` takes an optional `{ stallTimeoutMs }`.

- Discovery and endpoint commands now apply the same last-flag-wins rule
  when both `--op-token` and `--op-service-token` are supplied, including
  empty values. Unreadable default env files again report their path.

- Preserve multiline 1Password values, including CRLF and trailing newlines,
  in both vault-convention and `op://` reference batches. Resolution still
  uses one `op inject` call; malformed output is rejected without exposing
  resolved values.

- Endpoint descriptions shown by `apicity describe` include root
  request-schema guidance, including the ElevenLabs text-to-speech limit that
  applies when `model_id` is omitted.
