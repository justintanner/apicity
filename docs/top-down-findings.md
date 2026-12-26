# What the top-down check found

On 2026-12-25 every line of the [top-down poster](top-down.md) was checked
against release 0.34.0. This page records what that check found: seven faults
in the CLI, four sentences in the docs that say more than the code holds, one
open question, and two things seen at a provider that nothing in this
repository can confirm.

Each finding names the command or the code that shows it, and the bead that
tracks it. The beads hold the current state (`bd show <id>`). This page is a
dated record and is not kept up to date.

## The findings

| #   | Finding                                                             | Bead        |
| --- | ------------------------------------------------------------------- | ----------- |
| 1   | `--verbose` prints credentials that travel in the URL               | `ac-junwot` |
| 2   | An installed CLI reads its catalog from the working directory       | `ac-mu34b3` |
| 3   | Media links in KIE and WaveSpeed results are not saved              | `ac-24zt0r` |
| 4   | Seven rows take an argument the catalog does not list               | `ac-za4kjn` |
| 5   | 22 rows show internal parameter names as URL placeholders and flags | `ac-c9kqo6` |
| 6   | `youtube videoMetadata` has method `?` and URL `?`                  | `ac-t30hxt` |
| 7   | Five KIE rows read `paid: true` with `billing: "free"`              | `ac-lyy5yd` |
| 8   | The docs name runtimes that nothing tests                           | `ac-qqn00p` |
| 9   | "providers that depend only on zod, a cost estimate for every call" | `ac-f58fhq` |
| 10  | "Every endpoint is a plain async function with a zod `.schema`."    | `ac-fe3x1c` |
| 11  | "All tests use Polly.js HTTP record/replay — no mocks."             | `ac-yr2qoa` |
| 12  | Should GET endpoints carry a schema?                                | `ac-xms0pf` |
| 13  | Flow2API refuses `thinkingLevel: "HIGH"`                            | `ac-9qevm0` |
| 14  | KIE rendered "AI API platform" where the prompt said "kie"          | `ac-j3xt5o` |

All fourteen were found on 0.34.0. Findings 1 to 12 were checked again on
0.34.1, published the same day, and all twelve held. Where a count differs
between the two releases, both are given. On `main` at `f500d3b9b`, three
commits after 0.34.1, finding 2 is fixed and the other eleven still stand: those
commits change only how the CLI loads its catalog and saves media.

## Running the checks again

Install a release in a folder of its own. Do not run the checks inside a
checkout of this repository: finding 2 is the reason.

```bash
mkdir check && cd check
npm install --prefix . @apicity/cli@0.34.0
export PATH="$PWD/node_modules/.bin:$PATH"
export CLI_PKG="$PWD/node_modules/@apicity/cli"
apicity version                                  # 0.34.0
```

Every credential on this page is made up. No check needs a real key, and none
bills. Log lines are shown without their elapsed time.

## Faults in the CLI

### 1. `--verbose` prints credentials that travel in the URL

`--verbose` writes one line per HTTP call with the full request URL. Telegram
and version 1 of TheSportsDB carry the credential in the URL path, so the line
shows it on stderr:

```
$ TELEGRAM_BOT_KEY=000000:FAKETOKEN apicity telegram getMe --verbose --json
[apicity] POST https://api.telegram.org/bot000000:FAKETOKEN/getMe → 401
$ THESPORTSDB_API_KEY=FAKEKEY apicity thesportsdb v1.allSports --verbose --json
[apicity] GET https://www.thesportsdb.com/api/v1/json/FAKEKEY/all_sports.php → 400
```

That is all 180 Telegram rows and 38 of the 84 TheSportsDB rows.

`installVerboseFetch` in `packages/cli/src/verbose.ts` logs the URL as fetched.
Its comment says "never a header, never a body, so a credential cannot reach
the log", and `packages/cli/README.md` says of the flag "Never a header or a
body." `createTelegram` puts the token into its base URL,
`https://api.telegram.org/bot{token}`, and
`packages/provider/thesportsdb/src/thesportsdb.ts` builds
`/${apiKey}/all_sports.php`. A HAR capture of the same Telegram call already
hides it: the stored URL is `https://api.telegram.org/bot***/getMe`.

No other provider does this. On 0.34.1, each of the 31 providers that take a
credential was called with `--verbose` and with every one of its credential
variables set to one made-up marker. All 31 logged a request, and only these
two logged the marker as a credential. `b2` logged it inside the host name,
which is where `B2_REGION` goes, and a region is not a secret.

### 2. An installed CLI reads its catalog from the working directory

Up to 0.34.1, `loadTsv()` in `packages/cli/src/registry.ts` tries
`./scripts/endpoint-docs.tsv` in the working directory before the catalog that
ships with the package. The functions it calls always come from the installed
packages, so in a folder that has such a file, discovery and calls disagree:

```bash
mkdir -p planted/scripts && cd planted
printf 'provider\tdotPath\tmethod\tfullUrl\tdocsUrl\nopenai\tv1.models\tGET\thttps://api.openai.com/v1/models\thttps://example.com/docs\n' > scripts/endpoint-docs.tsv
apicity commands --json | jq '.data | length'                     # 1, not 2150
apicity describe openai v1.chat.completions --method POST --json  # not_found
cd ..
```

A checkout of this repository is such a folder. With 0.34.0 installed,
`apicity commands` run inside a checkout at `2768006c2` listed that checkout's
2,153 rows. `apicity describe fal kling.v4p5Preview.textToVideo` answered `ok`
for a row 0.34.0 does not have, and calling it failed with "the provider tree
has no function at `kling.v4p5Preview.textToVideo` for `POST`".

A planted row cannot unmark an endpoint that bills. With a planted row for
`kie api.v1.jobs.createTask`, `describe` shows the planted URL and still
answers `paid: true` and `gated: true`, because those come from `@apicity/cost`
(`billingLookup` in `packages/cli/src/catalog.ts`).

Fixed on `main` by #1219: a built CLI reads only the catalog in its own `dist/`.

### 3. Media links in KIE and WaveSpeed results are not saved

In 0.34.0 and 0.34.1 the CLI downloads a link only when it is a string under
one of eleven keys (`URL_KEYS` in `packages/cli/src/output.ts`). A finished KIE
or WaveSpeed task returns its media in another shape, so the CLI prints the
link, saves nothing and adds no `_savedTo` key:

| Call                                  | Where the links are                                                                                                    |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `kie api.v1.jobs.recordInfo`          | `data.resultJson`, a JSON string that holds `{"resultUrls": [...]}`, and `data.response.resultUrls`, an array of links |
| `wavespeed api.v3.predictions.result` | `data.outputs`, an array of links                                                                                      |

`skills/apicity/SKILL.md` tells agents that "Media is already saved". Under
`tests/recordings` at `v0.34.1`, 87 KIE recordings and 158 WaveSpeed recordings
hold these shapes.

The check needs no key and no provider call. Its links point at a closed local
port, so an attempted download shows up as an error:

```js
// shapes.mjs: node shapes.mjs "$CLI_PKG"
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const index = pathToFileURL(join(process.argv[2], "dist/src/index.js")).href;
const { downloadUrlsInResult } = await import(index);
const link = "http://127.0.0.1:9/a.png";
const shapes = {
  control: { images: [{ url: link }] },
  kieResultJson: {
    data: { resultJson: JSON.stringify({ resultUrls: [link] }) },
  },
  kieResultUrls: { data: { response: { resultUrls: [link] } } },
  wavespeedOutputs: { data: { outputs: [link] } },
};
for (const [name, shape] of Object.entries(shapes)) {
  const out = await downloadUrlsInResult(shape, "out", name);
  console.log(name, JSON.stringify(out));
}
```

`control` gains a `url_savedTo` key that holds the download error. The other
three come back unchanged.

In both releases the same holds for inline base64 under Gemini's `inlineData`
and OpenAI's `b64_json`, and for Gemini's `fileData.fileUri` (`ac-1gbash`).
#1216 fixed those three on `main`. The KIE and WaveSpeed shapes are still
unsaved there: the same shapes, run through `output.ts` at `f500d3b9b`, came
back unchanged.

### 4. Seven rows take an argument the catalog does not list

The CLI binds the path parameters a row lists and then passes the `--data`
request as the next argument (`bindArguments` in `packages/cli/src/invoke.ts`).
The functions behind seven rows take something else. Each was tried with a
made-up key:

| Row                                                       | The function takes                       | What happens                                                                                                                                                                                                 |
| --------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `x GET v2.media.upload`                                   | `mediaId`                                | `--data '{"media_id":"123"}'` requests `?media_id=%5Bobject%20Object%5D&command=STATUS`, and `--mediaId 123` is refused as an unknown flag. Only `--data '"123"'`, a bare JSON string, sends `media_id=123`. |
| `xai GET managementApi.v1.collections.documents.batchGet` | `collectionId`, `fileIds`                | `--data '{"fileIds":["f1","f2"]}'` fails before any request with `fileIds.map is not a function`. Only `--data '["f1","f2"]'`, a bare JSON array, sends both ids.                                            |
| `elevenlabs GET v1.convai.knowledgeBase.ragIndex`         | `documentationId`, in the wrong function | The row is the overview, `GET /v1/convai/knowledge-base/rag-index`. It resolves to the function of another row, `v1.convai.knowledgeBase.ragIndex.get`, and requests `/knowledge-base/undefined/rag-index`.  |
| `anthropic POST v1.files`                                 | `file`, a `Blob`                         | `--data '{"file":"hello"}'` sends a multipart body whose `file` field is the text `[object Object]`.                                                                                                         |
| `xai POST v1.files`                                       | `file`, `filename`, `purpose`            | Fails before any request: `Failed to execute 'append' on 'FormData': parameter 2 is not of type 'Blob'`.                                                                                                     |
| `anthropic POST v1.skills.create`                         | `displayTitle`, `files`                  | Fails before any request: `files is not iterable`.                                                                                                                                                           |
| `anthropic POST v1.skills.versions.create`                | `skillId`, `files`                       | The same: `files is not iterable`.                                                                                                                                                                           |

So the two read rows of X and xAI can be called, but only with a request form
that `apicity describe` does not show: it lists no parameter for `mediaId` or
`fileIds`. The X row is the status poll of a media upload. The four upload rows
cannot upload anything: each needs a `Blob`, and a JSON request cannot carry
one. The ElevenLabs overview cannot be reached; the per-document call works
through its own row.

```
$ X_ACCESS_TOKEN=made-up apicity x v2.media.upload --method GET --data '{"media_id":"123"}' --verbose --json
[apicity] GET https://api.x.com/2/media/upload?media_id=%5Bobject%20Object%5D&command=STATUS → 403
$ X_ACCESS_TOKEN=made-up apicity x v2.media.upload --method GET --data '"123"' --verbose --json
[apicity] GET https://api.x.com/2/media/upload?media_id=123&command=STATUS → 403
```

The ElevenLabs row is a different fault. In the provider's `get` tree,
`ragIndex` is an object with the children `overview` and `get`, and
`walkPathOrMethodLeaf` in `packages/cli/src/registry.ts` falls through to the
child named after the HTTP method. It is the only pair of rows with different
URLs that resolve to one function.

### 5. 22 rows show internal parameter names as URL placeholders and flags

Some functions take an id, a list request or nothing in one overloaded
argument. For those rows the catalog shows that argument's name as the URL
placeholder and as the flag:

```bash
apicity commands --json | jq -r '.data[] | select(.pathParams | map(test("Or[A-Z]")) | any) | "\(.provider) \(.method) \(.dotPath) \(.fullUrl)"'
```

This prints 22 rows: 7 of openai, 6 of polymarket and 9 of xai. For example,
`openai GET v1.batches https://api.openai.com/v1/batches/{idOrOpts}`.

- `openai POST v1.chat.completions` shows
  `https://api.openai.com/v1/chat/completions/{id}` with
  `pathParams: ["reqOrId"]`. That is the URL that updates a stored completion,
  not the one that creates one.
- Reading one batch takes `--idOrOpts batch_x`. `--id batch_x` is refused as an
  unknown flag.

The requests go to the right place: `apicity openai v1.batches --method GET`
requests `/v1/batches`, and with `--idOrOpts batch_x` it requests
`/v1/batches/batch_x`. What is wrong is the name. It comes from the endpoint
comments that `scripts/endpoint-docs.tsv` is generated from, such as
`// GET https://api.openai.com/v1/batches/{idOrOpts}` in
`packages/provider/openai/src/openai.ts`.

### 6. `youtube videoMetadata` has method `?` and URL `?`

```
$ apicity describe youtube videoMetadata --json | jq -c '.data | {method, fullUrl}'
{"method":"?","fullUrl":"?"}
$ apicity describe youtube videoMetadata --method GET --json
{"ok":false,"error":"no GET endpoint at youtube videoMetadata","code":"not_found","hint":"available: ?","meta":{"methods":["?"]}}
```

The call works, and it is a GET:
`apicity youtube videoMetadata --data '{"videoId":"jNQXAC9IVRw"}' --verbose --json`
logs `GET https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=jNQXAC9IVRw&format=json → 200`.

The row in `scripts/endpoint-docs.tsv` has `?` in both columns, although the
comment the catalog is generated from is in place above `getVideoMetadata` in
`packages/provider/youtube/src/youtube.ts`. It is the only such row.
`scripts/endpoint-map.mjs` prints rows with a missing method or URL and still
exits 0, and no lint or CI step runs it.

### 7. Five KIE rows read `paid: true` with `billing: "free"`

```bash
apicity commands --json | jq -r '.data[] | select(.paid and .billing == "free") | "\(.provider) \(.method) \(.dotPath)"'
```

This prints `kie POST` for `api.v1.omni.audio.create`,
`api.v1.omni.character.create`, `api.v1.voice.generate`,
`api.v1.voice.validate` and `api.v1.voice.regenerate`. They are the only rows
where the two fields disagree. Each is gated in the SDK (`gate: "sdk"`), so on
an armed host each needs an OTP.

Two tables in `@apicity/cost` disagree. `PAID_ENDPOINTS` lists the five with
the estimator `kie-per-unit`. `ENDPOINT_BILLING` marks them `free`, with the
reason "Docs: this endpoint is free. PAID_ENDPOINTS still lists it, so R1's
guard needs a named exception (see gaps-by-child.md section R1)." The CLI
follows the first: `const paid = inRegistry || isBilledKind(billing);` in
`packages/cli/src/catalog.ts`. [cost-coverage.md](cost-coverage.md) names the
same gap.

## What the docs say

### 8. The docs name runtimes that nothing tests

`README.md` says "Each provider is also its own package that runs on Node 18+,
Cloudflare Workers, Deno and Bun", and `CONTRIBUTING.md` says "**Runtime** —
Node 18+, Cloudflare Workers, Deno, Bun. ESM only." All 39 packages under
`packages/provider` declare `engines.node` as `>=18.0.0`; the CLI declares
`>=20.0.0`.

CI runs Node 22 in both jobs of `.github/workflows/ci.yml`, and `release.yml`
runs Node 24. Apart from those two sentences, no file in the repository names
Deno, Bun, workerd or wrangler.

Tried by hand on 2026-12-25, with the 40 packages that `@apicity/cli` installs
(37 providers, `cli`, `cost` and `har`), in both releases:

| Runtime                  | Result                                                                                                                                                   |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node 18.20.8             | All 40 import. `kie.post.api.fileStreamUpload` throws `ReferenceError: File is not defined`: it calls `new File(...)`, and Node 18 has no `File` global. |
| Node 20.20.2 and 22.24.0 | All 40 import, and the same call reaches the request.                                                                                                    |
| Bun 1.5.0                | All 40 import, and `createBinance().api.v3.time()` answers.                                                                                              |
| Cloudflare Workers       | Not tried. `b2`, `s3`, `kie` and `xai` import `node:crypto`, and `alibaba`, `elevenlabs`, `fal`, `google`, `openai` and `xai` import `ws`.               |
| Deno                     | Not tried.                                                                                                                                               |

### 9. "providers that depend only on zod, a cost estimate for every call"

`README.md`: "TypeScript, ESM, providers that depend only on zod, a cost
estimate for every call, and an opt-in pay gate for paid endpoints."

**Dependencies.** 30 of the 37 provider packages depend on `zod` alone.
`alibaba`, `elevenlabs`, `fal`, `google`, `openai` and `xai` also depend on
`ws`, and `polymarket` also depends on `viem`.
[providers.md](providers.md) already says so.

**Cost.** `estimateEndpoint` in `@apicity/cost` answers for every row that
bills, but not always with an amount. Its answer has a `status`: `priced`,
`zero` or `unavailable`. Each billing row was asked with its own recorded
example request, the one `apicity describe` prints, or with an empty request
where there is none:

|                                 | 0.34.0 | 0.34.1 |
| ------------------------------- | ------ | ------ |
| Rows that bill                  | 797    | 800    |
| of them with an example request | 592    | 595    |
| `priced`                        | 483    | 486    |
| `zero`                          | 9      | 9      |
| `unavailable`                   | 305    | 305    |

The 305 are all 41 `accrual` rows, which have no amount per call, all 27
`unpriced` rows, which have no rate yet, and 237 `metered` rows. 213 of the 305
have an example request and still get no amount. The two largest groups among
those: 88 bill on a unit the estimator cannot derive from the request, and 64
need a hint the caller must add, such as `costHints.inputDurationSeconds` for
the length of an input video.

```js
// estimates.mjs: node estimates.mjs "$CLI_PKG"
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const load = (path) => import(pathToFileURL(join(process.argv[2], path)).href);
const cli = await load("dist/src/index.js");
const cost = await load("../cost/dist/src/index.js");

const options = { env: {}, flags: {} };
const rows = (await cli.loadCatalog(options)).filter((row) => row.paid);
const tally = { priced: 0, zero: 0, unavailable: 0 };
for (const { provider, method, dotPath } of rows) {
  const described = await cli.describeEndpoint(provider, dotPath, {
    ...options,
    method,
  });
  const payload = described.example?.payload ?? {};
  const answer = cost.estimateEndpoint({ provider, method, dotPath, payload });
  tally[answer.status] += 1;
}
console.log(rows.length, tally); // 797 { priced: 483, zero: 9, unavailable: 305 }
```

A pricing key is not the same thing as an amount. `ENDPOINT_PRICING_KEYS` has
one for 658 of the 797 rows. In the count above, 24 rows without a key are
priced from the model their request names, and 195 rows with a key are
`unavailable`.

An estimate for every call is the epic `ac-0lt830`. `ac-f58fhq` is about the
sentence.

### 10. "Every endpoint is a plain async function with a zod `.schema`."

That is `README.md`. The repository's own rule is narrower: "every POST
endpoint exposes a `.schema`" (`CONTRIBUTING.md`), and "POST endpoints expose a
zod request schema as `.schema`" (`.claude/CLAUDE.md`).

In 0.34.0, 1,741 of the 2,150 rows resolve to a function with a `.schema`, and
in 0.34.1, 1,744 of 2,153. In both, 409 do not: 316 `GET`, 57 `DELETE`, 34
`POST`, 1 `PUT` and 1 `PATCH`.

Of the 36 `POST`, `PUT` and `PATCH` rows, 30 take only path parameters or
nothing, so there is no request to validate. They are calls such as cancel,
resume and convert. Six take a request and have no schema:

| Row                                                                    | The function takes              | Bills |
| ---------------------------------------------------------------------- | ------------------------------- | ----- |
| `xai POST v1.batches.requests`                                         | `batchId`, `req`                | yes   |
| `xai POST managementApi.v1.collections.documents`                      | `collectionId`, `fileId`, `req` | yes   |
| `xai POST v1.files`                                                    | `file`, `filename`, `purpose`   | yes   |
| `fireworks POST inference.v1.accounts.supervisedFineTuningJobs.resume` | `req`                           | yes   |
| `polymarket PUT clob.balanceAllowance`                                 | `params`                        | no    |
| `polymarket POST clob.auth.apiKey`                                     | optional headers                | no    |

To count the 409 again:

```js
// recount.mjs: node recount.mjs "$CLI_PKG"
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const dist = join(process.argv[2], "dist/src");
const cli = await import(pathToFileURL(join(dist, "index.js")).href);
const registry = await import(pathToFileURL(join(dist, "registry.js")).href);

const rows = await cli.loadCatalog({ env: {}, flags: {} });
const instances = new Map();
let without = 0;
for (const row of rows) {
  if (!instances.has(row.provider)) {
    instances.set(
      row.provider,
      await cli.instantiateForIntrospection(row.provider)
    );
  }
  const provider = instances.get(row.provider);
  const fn = registry.resolveEndpointFn(provider, row.method, row.dotPath);
  if (fn.schema === undefined) without += 1;
}
console.log(rows.length, without); // 2150 409
```

### 11. "All tests use Polly.js HTTP record/replay — no mocks."

That is `AGENTS.md`, and `.claude/CLAUDE.md` says the same.

At `v0.34.1` there are 1,688 test files: 1,030 under `tests/integration`, 621
under `tests/unit` and 37 under `tests/functional`. 959 of the integration
files use the Polly helpers. 11 of the unit files name Polly, and none of the
functional files do.

45 files call a vitest stub:

```bash
git grep -l -E 'vi\.(fn|spyOn|stubGlobal|mock)\(' v0.34.1 -- tests | grep -c '\.test\.ts$'   # 45
```

- 41 under `tests/unit`. One, `release-notes-composed.test.ts`, uses `vi.mock`.
- 2 under `tests/integration`: `fireworks-audio-streaming.test.ts` builds a
  fake socket, and `polymarket-clob-auth-structure.test.ts` pins the clock and
  `Math.random`.
- 2 under `tests/functional`: `middleware.test.ts` and `quo-core.test.ts`.

9 unit files replace the global `fetch`. 7 of them are among the 41, and the
other 2 assign `globalThis.fetch` without a vitest call:

```bash
git grep -l -P '^\s*(globalThis|global)\.fetch\s*=(?!=)|stubGlobal\(\s*"fetch"|spyOn\((globalThis|global),\s*"fetch"' v0.34.1 -- tests | grep -c '\.test\.ts$'   # 9
```

So the sentence describes the 959 recorded integration files. "All tests" and
"no mocks" both say too much.

## An open question

### 12. Should GET endpoints carry a schema?

The rule in finding 10 covers `POST` only. 373 `GET` and `DELETE` rows have no
`.schema`, in both releases:

| The function takes                                                                                | Rows |
| ------------------------------------------------------------------------------------------------- | ---- |
| nothing                                                                                           | 71   |
| only path parameters                                                                              | 150  |
| a query or options object (`params`, `req`, `opts`, `options`, or an overload such as `idOrOpts`) | 143  |
| a model id or nothing (`modelIdOrSignal`, four xai rows)                                          | 4    |
| optional headers (two polymarket rows)                                                            | 2    |
| an argument the catalog does not list (the three read rows of finding 4)                          | 3    |

The 143 by provider: polymarket 65, fireworks 31, openai 12, fal 11, xai 8,
anthropic 5, dolthub 5, zaicoding 3, and one each in alibaba, meta and youtube.

For 132 of the 143, `apicity describe` lists no request field, and for 70 of
them it lists no parameter at all. For example, `polymarket GET clob.book`
needs `token_id`, and `describe` answers `pathParams: []`, `requestParams: []`
and no `schema`.

Whether they should carry one is the operator's decision. A yes is about 143
schemas across 11 providers.

## Seen at a provider

These two were each seen once, on 2026-12-25, while the poster was being
rendered. They are about upstream services, so no code in this repository can
confirm them. Neither was tried again, because each attempt is a generation on
the operator's account.

### 13. Flow2API refuses `thinkingLevel: "HIGH"`

`thinkingLevel` in `packages/provider/flow2api/src/zod.ts` is the enum
`MINIMAL`, `LOW`, `MEDIUM`, `HIGH`, described as "nano-banana-3 only; MEDIUM is
its default and MINIMAL runs Nano Banana 2.1." The server's own
`v1.models.aliases` listed `gemini-3.1-flash-image-thinking-high` with the
sizes 2k, 4k and 8k.

`apicity flow2api v1beta.models.generateContent --model nano-banana-3`, sent
with `imageConfig` `{"aspectRatio": "16:9", "imageSize": "4K"}` and
`thinkingConfig` `{"thinkingLevel": "HIGH"}`, was refused after about 6
seconds:

```
Flow2API error 500: Generation failed: Flow frontend RPC rejected: rpc=ogiZ0b, code=[5, None, [['type.googleapis.com/google.rpc.ErrorInfo', ['UNKNOWN_MODEL_KEY']]]]
```

The same request without `thinkingConfig` rendered a 4K image. The error does
not say which part of the request was refused.

### 14. KIE rendered "AI API platform" where the prompt said "kie"

One render: `kie api.v1.jobs.createTask`, model
`gpt-image-2-6/sunburst-text-to-image`, 4K, 16:9, quality `max`, 73.75 credits.
The prompt held the whole word `kie` seven times, each in a label to be drawn,
such as `apicity kie api.v1.jobs.createTask --data-file job.json`. The picture
has `AI API platform` in all seven places:
`apicity AI API platform api.v1.jobs.createTask --data-file job.json`,
`from '@apicity/AI API platform'`, and so on. `createKie`, where the letters
are part of a longer word, came out intact.

The finished task's echoed `param` still holds the prompt as sent, so the
answer does not show the replacement.

The same prompt then went through `fal openai.gptImage2p6.sunburst.textToImage`
to the same model, with one sentence added that asks for each label to be
proofread and names `kie` as a provider name to keep. That render has `kie` in
all seven places.

`packages/provider/kie/README.md` has no note about it.
