# apicity, top down

One poster of the whole project. Read it from the top: a call goes down through
six layers, and the result comes back up as one JSON envelope.

[![apicity, top down: six stacked layers from the callers at the top to the upstream APIs at the bottom, with a caption beside each layer and the 37 providers listed in a band underneath](images/top-down/apicity-top-down.jpg)](images/top-down/apicity-top-down.jpg)

The numbers on it are those of release 0.34.0, and they change with every
release: 0.34.1, published the same day, has 2,153 endpoints, 800 that bill and
1,744 with a schema.

## What each line rests on

Every line on the poster was checked against the 0.34.0 packages on 2026-12-25.
Where the code did not support a line, the line was rewritten. What else the
check found is in [top-down-findings.md](top-down-findings.md).

| On the poster                                                      | What backs it                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| v0.34.0 · MIT                                                      | `version` and `license` in `packages/cli/package.json` at the `v0.34.0` tag, and `LICENSE`.                                                                                                                                                                                                                                            |
| pre-alpha                                                          | The [Status](../README.md#status) section of the README. Nothing in the code states it.                                                                                                                                                                                                                                                |
| One command and one function per upstream endpoint                 | All 2,150 catalog rows resolve to a function (`resolveEndpointFn` in `packages/cli/src/registry.ts`), and each row is the command `apicity <provider> <dotPath>`. The CLI describes the 7 `WS` rows but does not call them (`assertCallableEntry` in `src/main.ts`).                                                                   |
| `apicity providers`, `apicity setup claude`, the built-in commands | `BUILTIN_COMMANDS` in `packages/cli/src/commands.ts`.                                                                                                                                                                                                                                                                                  |
| `createKie({ apiKey })`, `kie.post.api.v1.jobs.createTask`         | `packages/provider/kie/src/kie.ts`, and `KieOptionsSchema` in its `zod.ts`.                                                                                                                                                                                                                                                            |
| ESM packages, Node 18+                                             | `"type": "module"` and `engines.node` of `>=18.0.0` in every provider `package.json`. The CLI itself needs Node 20. At 0.34.0 CI ran on Node 22 only; [runtimes.md](runtimes.md) has what it checks now.                                                                                                                               |
| no MCP server                                                      | [MCP.md](../MCP.md). No package depends on an MCP SDK.                                                                                                                                                                                                                                                                                 |
| 37 providers · 2,150 endpoints                                     | `apicity providers --json` and `apicity commands --json`.                                                                                                                                                                                                                                                                              |
| the dotPath mirrors the URL                                        | `apicity describe openai v1.chat.completions --method POST`.                                                                                                                                                                                                                                                                           |
| zod schemas on 1,741 of 2,150 endpoints                            | The endpoint functions that carry a `.schema`, which `apicity describe` prints as `schema`. Of the 409 without one, 316 are `GET` rows and 57 are `DELETE` rows.                                                                                                                                                                       |
| discovery needs no key and no network                              | `readCredentialSources` in `packages/cli/src/credentials.ts`. `providers`, `commands`, `describe` and `frontier` all answered with no credential set and the network blocked.                                                                                                                                                          |
| frontier: ranked models for 13 task types                          | `apicity frontier --json` and [frontier.md](frontier.md). Each type follows up to ten models of its leaderboard, and apicity has an endpoint for four to ten of them.                                                                                                                                                                  |
| KEYS: env → env file → 1Password                                   | `resolveCredentials` in `packages/cli/src/credentials.ts`, for the called provider's variables only.                                                                                                                                                                                                                                   |
| COST: local price tables                                           | `@apicity/cost`: `createCost().estimate()` answers with no key and no network. 658 of the 797 billing endpoints have a pricing key (`ENDPOINT_PRICING_KEYS`).                                                                                                                                                                          |
| 797 of 2,150 endpoints bill                                        | The rows with `paid: true` in `apicity commands --json`.                                                                                                                                                                                                                                                                               |
| PAY GATE: off until armed, then an OTP or a grant                  | `packages/cli/src/main.ts` gates a call only when a pay-gate secret is configured. `dispatchThroughGate` in `src/paygate.ts` checks the grant or the OTP for the 770 rows gated in the CLI; the 27 `kie` and `xai` rows are gated inside their packages by `withPaidGate` and take an OTP only. [paygate.md](paygate.md) has the rest. |
| HAR: opt-in capture with secrets scrubbed                          | `captureSettings` in `packages/cli/src/har.ts` defaults to `off`, and `scrubHar` is in `@apicity/har`. A captured call made with a dummy Telegram token stored its URL as `bot***`.                                                                                                                                                    |
| one standalone client per provider                                 | No provider package depends on another `@apicity` package.                                                                                                                                                                                                                                                                             |
| 37 provider packages · 30 depend only on zod                       | `dependencies` in each `package.json`. `alibaba`, `elevenlabs`, `fal`, `google`, `openai` and `xai` add `ws`, and `polymarket` adds `viem`.                                                                                                                                                                                            |
| every endpoint is a plain function                                 | 2,150 of 2,150 catalog rows resolve to a function.                                                                                                                                                                                                                                                                                     |
| withRetry · withFallback in 11 packages · withRateLimit in 10      | The exports of each package. [middleware.md](middleware.md) names them.                                                                                                                                                                                                                                                                |
| integration tests replay recorded HTTP (Polly.js)                  | `tests/integration`, the HAR files under `tests/recordings`, and the `@pollyjs` packages in the root `package.json`.                                                                                                                                                                                                                   |
| stdout `{ ok: true, data }`, stderr `{ ok: false, … }`             | `packages/cli/src/envelope.ts`.                                                                                                                                                                                                                                                                                                        |
| media URLs and binaries saved to disk                              | `writeBinary` and `downloadUrlsInResult` in `packages/cli/src/output.ts`. In 0.34.0, base64 media inside a JSON result is saved only under the key `bytesBase64Encoded`.                                                                                                                                                               |
| exit code 0 to 8                                                   | `EXIT_CODES` in `packages/cli/src/errors.ts`.                                                                                                                                                                                                                                                                                          |
| `npm install -g @apicity/cli`                                      | `name` and `bin` in `packages/cli/package.json`.                                                                                                                                                                                                                                                                                       |
| the seven groups in the band at the bottom                         | The poster's own grouping. The code has no groups: [providers.md](providers.md) says what each provider covers.                                                                                                                                                                                                                        |

## Counting again

```bash
apicity version                                                     # 0.34.0
apicity providers --json | jq '.data | length'                      # 37
apicity commands --json | jq '.data | length'                       # 2150
apicity commands --json | jq '[.data[] | select(.paid)] | length'   # 797
apicity commands --json | jq '[.data[] | select(.method == "WS")] | length'  # 7
apicity frontier --json | jq '.data | length'                       # 13
```

The comments show what 0.34.0 prints. To count that release when another one is
installed, name it: `npx -y @apicity/cli@0.34.0 commands --json`.

Run them outside a checkout of this repository. Up to 0.34.1, an installed CLI
that runs inside one counts the checkout's catalog instead of its own: 2,153
endpoints on 2026-12-25. That is finding 2 in
[top-down-findings.md](top-down-findings.md).

The schema count has no one-line command. It is the number of rows for which
`apicity describe <provider> <dotPath> --method <method> --json` answers with a
`schema`.

## How the image was made

The picture is GPT Image 2.6 Sunburst at quality max, 3840×2160, rendered on
2026-12-25 with `apicity fal openai.gptImage2p6.sunburst.textToImage`. Image
models misspell, so the lettering was finished by hand: five glyphs were
repaired with the render's own letters, nine of the lines that the check above
changed were set again in type over the render, and one was cut short. A
release that changes a number needs its line set again.
