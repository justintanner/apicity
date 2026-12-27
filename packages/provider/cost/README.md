# @apicity/cost

Cross-provider cost & token estimation for the
[apicity](https://github.com/justintanner/apicity) monorepo: a USD figure for a
planned API call to the billed providers (openai, anthropic, xai, kimicoding,
fireworks, alibaba, kie, elevenlabs, machgen, nunchux, wavespeed, x — see [Coverage](#coverage)),
computed purely locally from bundled rate tables — no keys, no network.

Zero dependencies, and not a wrapper for any single upstream API — a deliberate
cross-provider helper. Provider packages keep their runtime pay-gate verifier
bundled locally; this package remains the canonical place to estimate costs,
mint OTPs, and document the shared OTP format.

## Endpoint billing and forecasts

`endpointBilling(provider, method, dotPath)` returns the reviewed billing
record for an endpoint. Unknown endpoints (including new rows of known
providers) return `kind: "unpriced"`.

`estimateEndpoint` accepts any provider and returns `status: "priced"`,
`"zero"`, or `"unavailable"`. Free calls, followups and flat subscriptions
return zero with `zeroReason`; accrual and unpriced calls return unavailable
with a warning. A numeric zero alone never means a call is free.

```ts
import { estimateEndpoint } from "@apicity/cost";

const estimate = estimateEndpoint({
  provider: "kie",
  method: "POST",
  dotPath: "api.v1.generate.extend",
  payload: { model: "V5" },
});
```

Fixed fal and WaveSpeed paths and KIE Suno operations resolve their pricing
keys automatically. Dynamic routes such as `fal.v1.queue.submit` still need
`endpoint`, and an explicit `endpoint` overrides the generated key.

The default `mode: "strict"` delegates metered calls to `computeEstimate`
unchanged. For token models with bundled cache-write rates, `mode: "forecast"` can use
input text and an output-token limit before usage exists: `range.low` prices
all estimated input as cache reads with no output; `range.high` prices all
input as cache writes plus the full output limit. `usd` equals the high
scenario. These chars/4 scenarios are forecasts, not guaranteed bounds.
Declared usage, unsupported tiers and multimodal inputs retain strict
validation. Forecasts never replace strict estimation in the paygate.

Maintainers add exact reviewed records to `ENDPOINT_BILLING`; new rows fail
the coverage guard. Unpriced exceptions in
`tests/unit/endpoint-billing-unpriced.json` name the responsible price child.
Regenerate the inventory with
`UPDATE_ENDPOINT_BILLING=1 pnpm run test:run tests/unit/endpoint-billing.test.ts`
and the pricing-key module with `pnpm run gen:endpoint-pricing-keys`.

X uses separate pricing keys for `POST v2.tweets` (`post`), `GET v2.tweets`
(`posts-read`), and `GET v2.users.me` (`users-read`); `estimateEndpoint`
resolves them by method. Posts cost 0.015 USD, or 0.20 USD when text contains
a URL. Detection conservatively covers scheme, www, and bare-domain URLs;
the summoned-post discount cannot be inferred from a request. Reads require
`costHints.resources`, a positive safe integer count of returned resources,
at 0.005 USD per post or 0.010 USD per user. Missing, zero, and invalid counts
fail closed. These routes do not qualify for the Owned Reads discount.
Read estimates carry an informational upper-bound note because X deduplicates
resources within a UTC day. The four media-upload routes remain unpriced:
a console rate is needed, and Media Metadata pricing does not apply to uploads.

Anthropic strict endpoint estimates require declared input, output, cache-read and
cache-write counts. `cacheWriteInputTokens` is the total across retention windows;
`cacheWrite1hInputTokens` is its one-hour subset (five-minute writes are the
remainder). If any request `cache_control.ttl` is `"1h"`, positive writes require
that subset explicitly. Without a declared one-hour TTL, an omitted subset keeps
the five-minute default. Actuals use the response's `cache_creation` split, infer
one missing split from the total, and reject inconsistent counts. The optional
field survives `mergeActuals` with its usual last-reported-value semantics.

Anthropic forecasts use the highest declared cache TTL for the high scenario;
unknown TTLs fail closed. The low scenario assumes cached input and no output.
`POST v1.messages.batches` supports forecasts only: it sums each item's model and
TTL scenario at the 50% batch rate and reports the range in `notes`. One invalid
item makes the whole batch unavailable. Global usage hints cannot price a batch.
Declared usage prices Haiku 5.5 prompts above 100,000 total input tokens at the
published long-context rate. Tools remain an incompleteness warning; unsupported
speed, tier and inference geography fail closed. The no-hint `computeEstimate`
path retains its existing heuristic behavior for paygate compatibility.

## Frontier models

`frontier(type)` returns the committed snapshot of frontier image and video
models for one task type (`t2i`, `i2i`, `t2v`, `i2v`, `v2v`, `r2v`): one row
per mapped endpoint, in rank order. Each row's `price` comes from the pricing
tables in this package: `{ unit, min, max, asOf, url }` is the min and max of
a per-unit rate, `{ unit: "dynamic" }` is a fal endpoint priced from billed
units, and `null` means unpriced or token-priced. It reads no files and makes
no network call. `apicity frontier <type>` prints the same rows, with `price`
rendered as `0.04-0.16 USD/s`, `0.08 USD/image`, `dynamic` or `-`.

```ts
import { frontier } from "@apicity/cost";

frontier("i2v");
```

## Install

```bash
npm install @apicity/cost
# or
pnpm add @apicity/cost
```

## Quick Start

`c.estimate(req)` takes the **exact JSON body you would POST upstream** and
lightly parses out the price-affecting fields (model, resolution, duration,
message contents, etc.) — the object you build for the real call doubles as
the estimate input. A handful of per-second endpoints bill on a length their
request body does not carry; those take it out-of-band via `costHints`, never
inside `payload` — see [Cost-only hints](#cost-only-hints).

```ts
import { createCost } from "@apicity/cost";

const c = createCost(); // no options, no keys — pure local math

// openai chat — same body you'd POST to /v1/chat/completions
const a = c.estimate({
  provider: "openai",
  payload: {
    model: "gpt-5",
    messages: [{ role: "user", content: "Estimate this prompt's cost." }],
    max_tokens: 1000,
  },
});
// → { usd: 0.01..., source: "tokens-heuristic+table", breakdown: { inputTokens: 8, outputTokens: 1000, ... } }

// kie — same body you'd POST to /api/v1/jobs/createTask
const k = c.estimate({
  provider: "kie",
  payload: {
    model: "bytedance/seedance-2",
    input: {
      prompt: "...",
      first_frame_url: "https://...",
      resolution: "720p",
      duration: 8,
      web_search: false,
    },
  },
});
// rate entry reads model + input.resolution + reference-video presence
// + input.duration. A first_frame_url is an image seed, not a video input, so
// this payload prices in the "no video input" column → 720p|no-video × 8 s.
// Pass input.reference_video_urls to reach the cheaper 720p|video rate.

// kie endpoints whose pricing isn't keyed by payload.model (e.g. Suno) take
// an explicit `endpoint` discriminator that wins the pricing lookup
const s = c.estimate({
  provider: "kie",
  endpoint: "suno/generate",
  payload: { model: "V5_5", prompt: "..." },
});

// elevenlabs TTS — payload is the /v1/text-to-speech body
const e = c.estimate({
  provider: "elevenlabs",
  payload: { model_id: "eleven_flash_v2_5", text: "Hello world" },
});

// elevenlabs speech-to-text — the body has no duration. 600 s is 10 minutes
// of Scribe v2 at $0.20/hour.
const stt = c.estimate({
  provider: "elevenlabs",
  payload: { model_id: "scribe_v2" },
  costHints: { durationSeconds: 600 },
});

// free → always $0
const z = c.estimate({ provider: "free-media-upload" });
```

`estimate()` is synchronous — nothing to await.

## Return shape

```ts
import type { CostModalityBreakdown } from "@apicity/cost";

interface CostEstimate {
  usd: number;
  currency: "USD";
  source:
    | "tokens-heuristic+table" // openai/anthropic/kimicoding/fireworks/alibaba — chars/4 ≈ tokens × bundled rate
    | "declared-tokens+table" // costHints token counts × bundled rate (declared openai usage, kie Gemini TTS and token-priced kie chat models)
    | "per-unit-table" // elevenlabs/kie — payload-derived units × bundled rate
    | "free";
  breakdown: {
    inputTokens?: number;
    outputTokens?: number;
    units?: number;
    unit?:
      | "tokens"
      | "characters"
      | "seconds"
      | "images"
      | "songs"
      | "generations";
    inputUsdPerMillion?: number;
    outputUsdPerMillion?: number;
    perUnitUsd?: number;
    // declared openai usage only — see "Declared usage (openai)"
    cacheReadInputTokens?: number;
    cacheWriteInputTokens?: number;
    cacheWrite1hInputTokens?: number;
    cacheReadUsdPerMillion?: number;
    cacheWriteUsdPerMillion?: number;
    contextTier?: "short" | "long";
    modalities?: {
      // per-modality rows (gpt-realtime-2.1)
      text: CostModalityBreakdown;
      audio?: CostModalityBreakdown;
      image?: CostModalityBreakdown;
    };
  };
  rateAsOf: string | null; // YYYY-MM-DD — the rate entry's as-of date, or PRICING_AS_OF when no entry applies
  warnings: string[]; // non-empty when fallback fired (unknown model, missing max_tokens, missing duration, etc.)
}
```

`source` is the load-bearing field: `per-unit-table` is exact when the bundled
rate is current; `tokens-heuristic+table` (chars/4 ≈ tokens) is rougher —
treat it as ±20%. Nothing calls upstream.

## How payloads are parsed

MachGen reads `model`, `task_type`, `video_config` and source media, with
cost-only hints for unknown output, reference-video and upscale-source
lengths.

Nunchux selects a list price by `payload.model`. Nano Banana 2.1 prices one
image by `response_format.image_size`. Omitting the size selects 4K.
Nunchux applies a standard 10% discount to Google calls. For models with
billed input media, `costHints.inputDurationSeconds` supplies its duration.

WaveSpeed payloads carry no model field: pass the WaveSpeed model id
(`alibaba/wan-3.0/text-to-video`) as `endpoint`. Rows price WaveSpeed's list
rate, before any promotion. A model that bills a media input by its length
reads that length from `costHints.inputDurationSeconds` and fails closed
without it.

Each provider has a small extractor in `src/extract/` that pulls the fields
the rate table discriminates on. Unrecognized payloads return `usd: 0` plus a
warning instead of throwing — a missing `input.resolution` on a kie seedance
payload, or a model not in the bundled table, yields a diagnosable
`CostEstimate`, never an exception.

Text providers (openai / anthropic / xai / kimicoding / fireworks / alibaba):
the extractor flattens the chat `messages` array (or `input` / `prompt` /
`text`) into one string for token counting; non-text content parts (images,
audio, tool calls) are dropped.

Per-unit providers (kie / elevenlabs): payload-shape knowledge lives in each
rate entry's closures in `src/pricing/kie.ts` / `src/pricing/elevenlabs.ts` —
`units(payload)` derives the billable quantity (seconds, characters, images)
and ordered `select` pickers resolve the rate variant from fields like
`input.resolution` and `input.reference_video_urls` (video vs no-video for the
seedance-2 family — an image seed is not a video input). Image models
price per image; resolution-tiered families require `input.resolution`;
endpoint-keyed pricing (e.g. Suno) uses the `EstimateRequest.endpoint`
discriminator instead of `payload.model`. `endpoint` and `costHints` are the
only two estimate inputs that are not read out of `payload` — see
[Cost-only hints](#cost-only-hints) for the second.

## Cost-only hints

Some upstream endpoints bill per second of output while their request schema
carries **no duration field at all** — the length follows a source or driving
asset (a video to lip-sync, an audio track, a model-fixed clip). Upstream
infers it; the caller usually knows it; the payload has nowhere to put it.
`costHints` is that channel:

```ts
interface CostHints {
  resources?: number;
  durationSeconds?: number;
  inputDurationSeconds?: number;
  inputResolution?: "480p" | "720p" | (string & {});
  aspectRatio?:
    | "21:9"
    | "16:9"
    | "4:3"
    | "1:1"
    | "3:4"
    | "9:16"
    | (string & {});
  googleFlowPlan?: "plus" | "pro" | "ultra-99" | "ultra" | (string & {});
  inputTokens?: number;
  outputTokens?: number;
  cacheReadInputTokens?: number;
  cacheWriteInputTokens?: number;
  cacheWrite1hInputTokens?: number;
  audioInputTokens?: number;
  imageInputTokens?: number;
  cacheReadAudioInputTokens?: number;
  cacheReadImageInputTokens?: number;
  audioOutputTokens?: number;
  serviceTier?: string;
  regionalProcessing?: boolean;
}
```

It is a sibling of `payload` on `EstimateRequest`, not a field inside it:

```ts
const est = c.estimate({
  provider: "kie",
  payload: {
    model: "omnihuman-1-5",
    input: { image_url: "...", audio_url: "..." },
  },
  costHints: { durationSeconds: 8 }, // driving-audio length, known to the caller
});
// → { usd: 1.08, source: "per-unit-table", breakdown: { units: 8, unit: "seconds", perUnitUsd: 0.135 }, ... }
```

Without the hint the same call returns `usd: 0` plus a missing-units warning —
`omnihuman-1-5` has no schema field the estimator could read instead.

**`costHints` is not part of the upstream body.** It is read only by the local
rate tables: never sent upstream, never merged or copied into a request, never
canonicalized, and never hashed. That is the point of keeping it out of
`payload` — see [Hash and OTP guarantee](#hash-and-otp-guarantee) below.

### Precedence

Duration resolves in a fixed order (kie):

1. **`payload.input.duration`** — the upstream wire field, what kie actually
   bills. Present-but-uncoercible stops here rather than falling through, so a
   malformed wire value never silently prices off another tier.
2. **`costHints.durationSeconds`** — this channel. A zero, negative or
   non-numeric hint counts as absent.
3. **`payload.duration`** — the **deprecated** top-level convention from
   0.8.0. Still honoured, so existing callers keep their current estimate, but
   new code should use `costHints.durationSeconds`.

xAI text rates refreshed on 2026-11-04 include cached input and the current
Grok 4.7, 4.6, 4.5, 4.3, 4.20 and Build 0.1 families and their catalog aliases.
At **200,000 or more total input tokens**, the long-context rate applies to
all input, cached input and output tokens. Those models require
`costHints.inputTokens`, `outputTokens` and `cacheReadInputTokens` (zero when
none); missing counts fail closed in strict and forecast modes. `grok-4`,
`grok-3`, `grok-4-fast` and `grok-4-1-fast` behave the same way at Grok 4.3's
rates, because they still resolve but have billed as `grok-4.3` since
[xAI retired them](https://docs.x.ai/developers/migration/may-15-retirement.md)
on 2026-05-15.

For xAI text, `costHints.serviceTier` overrides `payload.service_tier`:
`default`/`auto` use Standard and `priority` applies 2x. For actuals, the
response tier determines what ran. `costHints.regionalProcessing: true`
means the US endpoint, applying 1.1x only on Grok 4.6 and 4.7; it combines
with priority and long context. Unsupported tiers/regions, including batch,
fail closed. Tool-bearing requests retain a token estimate with a warning
that tool fees are excluded, so they cannot yield a derived actual.

`estimateEndpoint` resolves xAI `v1.tts` (15 USD per million text characters),
`POST v1.stt` (0.10 USD/hour on REST, requiring `costHints.durationSeconds`),
`WS v1.stt` (0.20 USD/hour streaming, +0.05 USD/hour when `redact` is set,
requiring `costHints.durationSeconds`), `v1.documents.search` (0.0025
USD/request), and `GET v1.files.content` (0.20 USD/GiB). Downloads require `costHints.downloadBytes`, a positive
finite byte count divided by `2**30` to obtain binary GiB; invalid or
missing counts fail closed. These hints stay outside the payload and signed
bytes. Download actual extraction is not implemented. File and collection
storage and queued batch requests remain accrual rows. Conditional violation
fees are not predicted. Image/video pricing and gate policy remain unchanged.

On `xai`, top-level `payload.duration` _is_ the real wire field
(`v1/videos/generations` posts it), so there the order is `payload.duration`
then `costHints.durationSeconds`; only `v1/videos/edits`, which has no
`duration` in its schema, reaches the hint.

KIE bills `veo3_lite` per video at the requested resolution. Set `model` to
`veo3_lite` for a generation estimate. For `veo/extend`, set `model` to
`lite` or omit it. Neither estimate needs `costHints.durationSeconds`.

### Endpoints that need it

| Provider     | Pricing key                                   | Length follows                           |
| ------------ | --------------------------------------------- | ---------------------------------------- |
| `kie`        | `happyhorse/video-edit`                       | source `video_url`, billed on both sides |
| `kie`        | `kling-3.0/motion-control`                    | motion video                             |
| `kie`        | `omnihuman-1-5`                               | driving audio                            |
| `kie`        | `omnihuman-2-0`                               | driving audio                            |
| `kie`        | `longcat/avatar-1-6`                          | driving audio                            |
| `kie`        | `volcengine/video-to-video-lip-sync`          | source video                             |
| `xai`        | `v1/videos/edits`                             | source video                             |
| `xai`        | `speech-to-text` / `speech-to-text-streaming` | input audio                              |
| `xai`        | `grok-voice-3.0`                              | connected audio                          |
| `fal`        | `fal-ai/wan/v2.7/edit-video`                  | source video                             |
| `fal`        | Seedance 2.0 / 2.5, duration `"auto"`         | the model's pick                         |
| `fal`        | `bytedance/seedance-2.5/draft/complete`       | the draft, with `aspectRatio`            |
| `fal`        | `bytedance/seedance-2.5/us/draft/complete`    | the draft, with `aspectRatio`            |
| `elevenlabs` | `scribe_v2`                                   | input audio                              |
| `elevenlabs` | `scribe_v2_medical`                           | input audio                              |
| `elevenlabs` | `scribe_v2_realtime`                          | input audio                              |

wan edit-video defaults `duration` to `0` ("match the source clip"). That is
not a length, so it reaches the hint exactly like an omitted field would. The
fal Seedance entries default `duration` to `"auto"`, which lets the model pick
the length, so an omitted or `"auto"` duration prices only through
`costHints.durationSeconds`, as whole seconds in the endpoint's range (4-15 on
the 2.0 series, 4-30 on 2.5). A completed 2.5 draft keeps the draft's
duration and aspect ratio, and its request carries neither: pass both
`durationSeconds` and `aspectRatio` (see
[Output size](#output-size-fal-seedance) below).

Every other per-second entry reads a real wire duration; passing `costHints`
alongside one is harmless — the wire field wins.

### Input video duration (kie, fal)

Eight kie entries, three fal Seedance entries and fal's Grok extend bill on
**both** sides of the request. For kie: their product pages
print the rule "(input video duration + output video duration) × unit price"
(Wan 3.0 confirmed 2026-09-16; the Seedance 2 family, Seedance 2.5, HappyHorse
video-edit and MiniMax H3 re-read 2026-09-17), and the input side is a clip
whose length the request never carries — for most of them the summed length of
the `reference_video_urls` clips (Wan 3.0: each 1–15 s, at most 15 s in total;
Seedance 2 / 2 Fast / 2 Mini and MiniMax H3: at most 15 s in total; Seedance
2.5: at most 30 s). `costHints.inputDurationSeconds` is how the caller declares
it:

```ts
const payload = {
  model: "wan/3-0-video",
  input: {
    prompt: "...",
    resolution: "720P",
    duration: 5,
    reference_video_urls: ["https://.../clip.mp4"], // a 10 s clip
  },
};

c.estimate({ provider: "kie", payload });
// → usd: 0, warnings: ["kie 'wan/3-0-video': reference_video_urls carry no clip duration in the request and the page bills (input video duration + output video duration) x rate; declare the clips' total length as costHints.inputDurationSeconds"]

c.estimate({
  provider: "kie",
  payload,
  costHints: { inputDurationSeconds: 10 },
});
// → usd: 1.2, breakdown: { units: 15, unit: "seconds", perUnitUsd: 0.08 } — (5 + 10) s × $0.08
```

Without the hint a reference-video request **fails closed** (`usd: 0` and one
warning naming the field and the hint) rather than quoting the output-only
figure the page says is wrong, and a `reference_video_urls` that is not an
array fails closed the same way. With no video input — text, images, audio, a
document or a link — the hint is ignored and the estimate is unchanged, exactly
as `costHints.durationSeconds` is ignored beside a wire `duration`. Output
seconds still resolve as above (the wire `duration` first,
`costHints.durationSeconds` for the `-1` sentinel), so a sentinel request with
clips needs both hints. A zero, negative or non-numeric value counts as absent.
Like every `costHints` field it is cost-only: never merged into `payload`, never
sent upstream, never canonicalized or signed — see [Hash and OTP
guarantee](#hash-and-otp-guarantee) below.

| Provider  | Pricing key                                    | Input side follows                                                                            |
| --------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `kie`     | `wan/3-0-video`                                | `reference_video_urls` clip length                                                            |
| `kie`     | `wan/3-0-video-prime`                          | `reference_video_urls` clip length                                                            |
| `kie`     | `bytedance/seedance-2`                         | `reference_video_urls` clip length                                                            |
| `kie`     | `bytedance/seedance-2-fast`                    | `reference_video_urls` clip length                                                            |
| `kie`     | `bytedance/seedance-2-mini`                    | `reference_video_urls` clip length                                                            |
| `kie`     | `bytedance/seedance-2-5`                       | `reference_video_urls` clip length (the "with video" column; audio selects no rate)           |
| `kie`     | `minimax-h3/reference-to-video`                | `reference_video_urls` clip length, plus the image surcharge                                  |
| `kie`     | `happyhorse/video-edit`                        | source `video_url`: the declared `durationSeconds` unless `inputDurationSeconds` overrides it |
| `fal`     | `bytedance/seedance-2.0/us/reference-to-video` | `video_urls` clip length, at least 4 s                                                        |
| `fal`     | `bytedance/seedance-2.5/reference-to-video`    | `video_urls` clip length, at least 4 s                                                        |
| `fal`     | `bytedance/seedance-2.5/us/reference-to-video` | `video_urls` clip length, at least 4 s                                                        |
| `fal`     | `xai/grok-imagine-video/extend-video`          | source `video_url` length, with `inputResolution`                                             |
| `alibaba` | `wan2.7-videoedit`                             | source video length                                                                           |
| `alibaba` | `wan3.0-video`, `wan3.0-video-prime`           | `reference_video` clip length (when passed)                                                   |
| `alibaba` | `happyhorse-1.0-video-edit`                    | source `video` length (3–15 s; fails closed above 15 s)                                       |
| `alibaba` | `happywan`, `happywan-prime`                   | `reference_video` clip length (when passed; fails closed above 45 s)                          |
| `alibaba` | `happywan-prime-us`                            | `reference_video` clip length (when passed; fails closed above 45 s)                          |
| `bach`    | `Bach-1.0-Pro` and its Ads and Film variants   | Total video length in `input.reference_inputs` for `r2v`                                      |

For Bach `r2v`, pass the total duration of the reference videos as
`costHints.inputDurationSeconds`. An estimate with video references fails
closed without it. Bach accepts up to three clips of at least 2 s each and
16 s in total. The estimate rounds input and output up to whole seconds
separately and prices both at the output resolution. Images and audio are free.
With `input.task_mode: "edit"`, the single 5–16 s video determines the output
length, regardless of `input.duration`. For example, a 5 s edit at 480p reports
`usage.video_output: 5` and costs (5 + 5) × $0.03 = $0.30 at
[Bach's published rates](https://www.bach.art/api/docs/pricing).

`xai/grok-imagine-video/extend-video` bills the new `duration` seconds at 0.05
USD/s (480p) or 0.07 USD/s (720p), plus 0.01 USD per source second. The output
keeps the source's resolution, at most 720p, and the request has no resolution
field, so an estimate needs both `inputDurationSeconds` and `inputResolution`
(`"480p"` or `"720p"`; a larger source declares `"720p"`), and fails closed
without them.

`wan2.7-videoedit` bills its source's seconds beside its output's, at 0.10 USD/s
(720P) or 0.15 USD/s (1080P, the default). The output keeps the source's length,
and `parameters.duration` only truncates it, so an estimate fails closed without
`inputDurationSeconds`, with or without a `duration`. `happyhorse-1.0-video-edit`
bills the same way at International rates of 0.14 USD/s (720P) or 0.24 USD/s
(1080P, the default) for 3–15 s sources, and fails closed above 15 s because
DashScope truncates outputs to 15 s without confirming whether input seconds
past 15 bill. `happywan` bills output seconds, plus reference-video seconds
when any are passed, at International rates of 0.05 USD/s (480P), 0.10 USD/s
(720P), or 0.20 USD/s (1080P, the default). Omitted duration and `-1` choose a
length in 2–45 s, so an estimate needs `costHints.durationSeconds`. A reference
video needs `costHints.inputDurationSeconds` and fails closed above 45 s.
`happywan-prime`, the fast version, bills the same seconds at its own
International rates: output at 0.068 USD/s (480P), 0.14 USD/s (720P), 0.28
USD/s (1080P), 0.51 USD/s (4K), or 0.59 USD/s (4K with `dynamic_range:
"hdr"`), and reference-video input at a lower 0.0408, 0.084, 0.168, or 0.31
USD/s (4K, either dynamic range). HDR below 4K, or 4K on `happywan`, has no
published rate and fails closed. China (Beijing) and Global publish a lower
per-second column for both models that this table does not quote.
`happywan-prime-us` bills the same way in the US scope only, at US (Virginia)
rates that equal the International `happywan-prime` ones.

The fal Seedance entries bill the clips' frames (24 per declared second) at
the output's size, then multiply the whole count by 0.6. A clip length under
4 s fails closed, and an images- or audio-only reference bills the output
alone. `bytedance/seedance-2.5/draft/complete` and its US twin read the same
field as the draft's clip length: a valid value prices the completion with
video inputs.

`happyhorse/video-edit` needs no second hint in the common case: the output
matches the source clip, so `{ durationSeconds: 6 }` alone prices 12 s
(`(6 + 6) × $0.14 = $1.68` at 720p); pass `inputDurationSeconds` when the two
lengths differ. `bytedance/seedance-2-5`'s "with video" / "no video" columns
follow the same field, so its schema defaults (audio on, no video) price in
the "no video" cell at `5 × $0.315`; the docs' audio surcharge is unpublished
and not modelled.

**Not modelled: `kling-3.0-omni/reference-to-video` and
`kling-3.0-omni/transformation`.** Their page tabs print a "with video input"
per-second tier and no input-duration rule (re-read 2026-09-16 and
2026-09-17), and the committed transformation recording
(`kling-30-omni-transformation_2355785254`: a 5-second source clip, 720p)
billed 100 credits = 5 s × 20 credits/s, the rate before KIE's 2026-11-05 reprice
— the output seconds alone, where the rule would bill 200. Both entries keep billing output seconds at the
video-input tier, and `inputDurationSeconds` is ignored for them.

### Output size (fal Seedance)

fal bills Seedance 2.0, 2.0 Fast and 2.5 in tokens of the delivered video:
`width x height x frames / 1024` at each card's rate per 1000 tokens. Width
and height come from ByteDance's published output-size table for the model,
resolution and aspect ratio (BytePlus ModelArk video-generation tutorial,
read 2026-10-17), and frames are `24 x duration + 1`, the 97 frames every
recorded "4" s call delivered. So an estimate needs an explicit resolution
(default `720p`), a fixed `aspect_ratio` (`21:9`, `16:9`, `4:3`, `1:1`, `3:4`
or `9:16`) and a digit duration or `costHints.durationSeconds`:

```ts
c.estimate({
  provider: "fal",
  endpoint: "bytedance/seedance-2.0/text-to-video",
  payload: {
    prompt: "...",
    resolution: "720p",
    aspect_ratio: "16:9",
    duration: "5",
  },
});
// → usd: 1.5246, breakdown: { units: 108900, unit: "tokens", perUnitUsd: 0.000014 } — 1280 x 720 x 121 / 1024 tokens at $0.014 / 1000
```

These fail closed (`usd: 0` and one warning naming the cause or the hint):
`aspect_ratio` `"auto"` (the default), duration `"auto"` without the hint,
reference clips without `inputDurationSeconds` or shorter than 4 s, 2.5
reference-to-video `task` `"editing"` or `"extension"`, 2.0 US above 720p
(its card publishes no rate there), 2.0 US reference-to-video without
`video_urls`, and a completed draft without `durationSeconds` or
`aspectRatio`. 2.5's `draft: true` prices as 480p, and audio, bitrate and
codec never change the price.

Four ids stay on `FAL_DYNAMIC_PRICING_ENDPOINTS`: 2.0 and 2.0 Fast
reference-to-video (unrecorded, and 2.0 US reference divides by 1000 where
its card says 1024), and 2.5 and 2.5 US image-to-video, whose output follows
the input image's aspect.

### Plan tier (googleflow)

`googleflow` bills in **Google Flow credits**, not USD, so a USD estimate is
`credits x the plan's credit value`. Four Google AI plan tiers set that value,
and — where upstream documents it — the per-generation credit cost:

| Tier            | Plan                                             | Credit value    | Notes                                    |
| --------------- | ------------------------------------------------ | --------------- | ---------------------------------------- |
| `plus`          | Google AI Plus, $4.99/mo, 200 credits            | `$0.025`/credit | The non-Ultra credit costs.              |
| `pro` (default) | Google AI Pro, $19.99/mo, 1,000 credits          | `$0.02`/credit  | The non-Ultra credit costs.              |
| `ultra-99`      | Google AI Ultra $99, $99.99/mo, 10,000 credits   | `$0.01`/credit  | Veo Lite credit costs are halved (10→5). |
| `ultra`         | Google AI Ultra $199, $199.99/mo, 25,000 credits | `$0.008`/credit | Veo Lite credit costs are halved (10→5). |

Each credit value is the plan price divided by its monthly credits, rounded up
as useapi.net rounds it, so the rounding only ever over-estimates. Google's own
credits page calls the two Ultra plans Ultra $100 and Ultra $200; `ultra` keeps
meaning the $199 plan, as it did before `ultra-99` existed.

`costHints.googleFlowPlan` selects the tier. It **defaults to `pro`** when
omitted, so existing callers get byte-for-byte the same estimate as before this
field existed. Pro is not the highest basis: it under-estimates a Plus account
by a fifth, so a Plus caller passes `"plus"`, and a pay-gate that does not know
the plan can pass `"plus"` for the upper bound:

```ts
// default (omitted) — Pro basis
c.estimate({
  provider: "googleflow",
  payload: { model: "veo-3.1-lite", prompt: "a cat" },
}).usd; // → 0.20  (10 credits × $0.02)

// Ultra $199 account
c.estimate({
  provider: "googleflow",
  payload: { model: "veo-3.1-lite", prompt: "a cat" },
  costHints: { googleFlowPlan: "ultra" },
}).usd; // → 0.04  (5 credits × $0.008)
```

Per-model USD by tier (Veo Lite `source.asOf: "2026-07-20"`, images
`source.asOf: "2026-10-17"`, and the three retired ids `source.asOf:
"2026-12-09"`; the tier credit values were read 2026-10-17, and Plus again on
2026-12-08, after Google cut it from $7.99 to $4.99 a month):

| Model                         | `plus` USD              | `pro` USD               | `ultra-99` USD          | `ultra` USD                |
| ----------------------------- | ----------------------- | ----------------------- | ----------------------- | -------------------------- |
| `veo-3.1-quality` (retired)   | $0.60                   | $0.48                   | $0.24                   | $0.192                     |
| `veo-3.1-fast` (retired)      | $0.25                   | $0.20                   | $0.05                   | $0.04                      |
| `veo-3.1-lite`                | $0.25                   | $0.20                   | $0.05                   | $0.04                      |
| `veo-3.1-lite-low-priority`   | $0.00                   | $0.00                   | $0.00                   | $0.00                      |
| `omni-flash` 720p (4/6/8/10s) | $0.30/$0.45/$0.60/$0.75 | $0.24/$0.36/$0.48/$0.60 | $0.12/$0.18/$0.24/$0.30 | $0.096/$0.144/$0.192/$0.24 |
| `omni-flash` 360p (4/6/8/10s) | $0.10/$0.15/$0.20/$0.25 | $0.08/$0.12/$0.16/$0.20 | $0.04/$0.06/$0.08/$0.10 | $0.032/$0.048/$0.064/$0.08 |
| image models, per image       | $0.00                   | $0.00                   | $0.00                   | $0.00                      |

Google retired Veo 3.1 Fast, Veo 3.1 Quality and Omni 1.1 Flash in Flow on
2026-12-05. useapi.net still takes the three ids and runs each on a live model,
which bills its own credits (endpoint page and changelog, read 2026-12-09):
`veo-3.1-fast` runs as `veo-3.1-lite` (10 credits, 5 on Ultra; was 20 and 10),
`veo-3.1-quality` as an 8 s `omni-flash-1.2` generation at 720p (24 credits;
was 100), and `omni-flash` as `omni-flash-1.2` at the same length and
resolution (12/18/24/30 credits at 720p and 4/6/8/10 at 360p for 4/6/8/10 s;
was 7/10/12/15 and 4/5/6/7). `veo-3.1-lite` is also the model upstream runs
when `model` is omitted, and `estimateEndpoint` prices `POST v1.videos` with no
model as `veo-3.1-lite`; `computeEstimate` still needs a model or an endpoint.

`omni-flash` and `omni-flash-1.2` read `resolution` from the payload: `720p`
(the default) or `360p`, which upstream prices at a third of the credits. Any
other value fails the estimate with a "no rate for variant" warning, since
upstream rejects it.

A video edit (`referenceVideo_1`) on either id bills the edited slice like an
`omni-flash-1.2` generation of the slice's length, 3 credits a second at 720p
and 1 at 360p (twice that past 10 s). The slice is read from
`startFrameIndex_1` / `endFrameIndex_1` on the 24 fps timeline, else
`costHints.durationSeconds`, else `costHints.inputDurationSeconds`. With none
of the three the estimate quotes the longest edit from the start frame, 15 s
from frame 0 (60 credits at 720p, 20 at 360p), and warns that it is an upper
bound. An `omni-flash-1.2` edit that upstream refuses (an explicit `duration`,
a slice out of range or out of order, a start past the declared source) fails
closed. `omni-flash` priced every edit at a flat 20 credits (10 at 360p) before
the retirement, so every `omni-flash` edit keeps a quote: it ignores
`duration`, and an unusable slice quotes the 15 s upper bound with a warning
that names the slice.

The image models are the `POST /images` ids `nano-banana-2-lite`,
`nano-banana-2`, `nano-banana-pro`, and the deprecated aliases `nano-banana`
and `imagen-4`. Google Flow includes image generation in every plan, so each
image is 0 credits on every tier. `count` (1-4) defaults to 4 images.

For every priced model the tiers are strictly ordered: `plus` > `pro` >
`ultra-99` > `ultra`. The exceptions are the image models and
`veo-3.1-lite-low-priority`, which are `$0` on every tier. That model runs only
on Ultra $199, for zero credits; every other plan is refused upstream before
any credit is drawn.

An **unrecognized** tier falls back to the Plus basis, the highest credit value
(never `$0`, and never an under-charge), and adds a warning naming the value.
Matching is exact, so `"Plus"` or `"ultra-199"` is unrecognized too:

```ts
const est = c.estimate({
  provider: "googleflow",
  payload: { model: "veo-3.1-lite", prompt: "a cat" },
  costHints: { googleFlowPlan: "platinum" },
});
est.usd; // → 0.25  (Plus basis: 10 credits × $0.025)
est.warnings; // → ["googleflow: unknown plan tier 'platinum', using Plus basis"]
```

Like every `costHints` field, `googleFlowPlan` is **cost-only**: it is read only
by the local rate table, never merged into `payload`, never sent upstream, and
never canonicalized or signed — see [Hash and OTP
guarantee](#hash-and-otp-guarantee) below.

### Declared usage (openai)

An OpenAI response reports what it billed in `usage`. Pass those counts as
`costHints` and the openai route prices them exactly, instead of estimating
chars/4 tokens from the payload. Declaring any of `inputTokens`,
`outputTokens`, `cacheReadInputTokens` or `cacheWriteInputTokens` (or a
[Realtime](#realtime-gpt-realtime-21) modality count) switches an openai
estimate to `source: "declared-tokens+table"`; without them the chars/4 path
is unchanged for legacy models. `gpt-5.6-sol` always requires declared
usage.

| `costHints`             | Responses API `usage`                     | Chat Completions `usage`                   |
| ----------------------- | ----------------------------------------- | ------------------------------------------ |
| `inputTokens`           | `input_tokens`                            | `prompt_tokens`                            |
| `cacheReadInputTokens`  | `input_tokens_details.cached_tokens`      | `prompt_tokens_details.cached_tokens`      |
| `cacheWriteInputTokens` | `input_tokens_details.cache_write_tokens` | `prompt_tokens_details.cache_write_tokens` |
| `outputTokens`          | `output_tokens`                           | `completion_tokens`                        |
| `serviceTier`           | `service_tier`                            | `service_tier`                             |

`inputTokens` is the **total** input. The cached and cache-write counts are
subsets of it that never overlap, so the uncached remainder is `inputTokens`
minus both, and no token is billed twice. Do not pass an uncached-only count
as `inputTokens`: subsets larger than the total fail the estimate.
`service_tier` is a top-level response field, outside `usage`.
`outputTokens` already includes reasoning tokens; never add
`reasoning_tokens` on top.

`gpt-5.6-sol` (Standard processing, rates verified 2026-12-02 against
[OpenAI's pricing page](https://developers.openai.com/api/docs/pricing)) is
priced only this way:

| Input tokens in the request | Input  | Cached input | Cache writes | Output |
| --------------------------- | ------ | ------------ | ------------ | ------ |
| up to 272,000               | $5.00  | $0.50        | $6.25        | $30.00 |
| more than 272,000           | $10.00 | $1.00        | $12.50       | $45.00 |

USD per million tokens. Above 272,000 total input tokens (cached and
cache-write tokens count toward it) the **whole request** bills at the
long-context rates, and `breakdown.contextTier` says which tier applied. Cache
writes are 1.25x the uncached input rate; GPT-5.6 writes the cache by default,
so both cache counts are required (`0` when the response reports none).
OpenAI's promotional prices ($4.00 / $0.40 / $5.00 / $20.00 up to 272,000
input tokens) ended on November 30, 2026; these are the Standard prices that
followed.

```ts
c.estimate({
  provider: "openai",
  payload: { model: "gpt-5.6-sol", input: "..." },
  costHints: {
    inputTokens: 15_000, // usage.input_tokens
    cacheReadInputTokens: 12_000, // usage.input_tokens_details.cached_tokens
    cacheWriteInputTokens: 3_000, // usage.input_tokens_details.cache_write_tokens
    outputTokens: 500, // usage.output_tokens
  },
}).usd; // → 0.03975  (12,000 × $0.50 + 3,000 × $6.25 + 500 × $30, per million)
```

Every gap returns `usd: 0` with one warning and no rate in the breakdown, so
`classifyEstimate` reads it as unknown (`prohibitive`), never as cheap:

- `gpt-5.6-sol` with no declared usage: chars/4 cannot see cache writes or
  which side of 272,000 a request falls on.
- A missing count, or one that is not a non-negative integer.
- Cache subsets larger than `inputTokens`.
- A positive cache count on a model with no bundled rate for it (the older
  openai rows carry input and output rates only).
- A service tier other than Standard: `costHints.serviceTier`, else the
  request's `service_tier`, must be absent, `"default"` or `"auto"`. Batch,
  Flex, Fast (`"priority"`/`"fast"`) and Scale prices are not bundled. Pass the
  response's `service_tier`: a project whose default tier is Fast runs
  `"auto"` requests on Fast.
- `regionalProcessing: true`: data-residency (regional processing) and FedRAMP
  endpoints bill a 10% uplift that is not bundled.
- Extended cache writes (`prompt_cache_retention` `"12h"`/`"24h"`, Responses
  request-level `prompt_cache_options.ttl: "12h"`, per-breakpoint
  `prompt_cache_breakpoint.ttl: "12h"`, mixed-retention requests, or response
  `cache_write_tokens_details.ttl_12h_tokens > 0`): only the default 30-minute
  write rate is bundled. Explicit-mode requests whose visible `input`
  breakpoints all override to `"30m"` (with no `previous_response_id` or
  `conversation`) still price at the 30-minute rate.

#### Realtime (gpt-realtime-2.1)

The Realtime API bills text, audio and image tokens at separate rates, so
`gpt-realtime-2.1` is priced only from a Realtime `response.done` usage that
splits them. Pass the totals and the audio and image subsets; text is what
remains of each total, so no text count is passed:

| `costHints`                 | Realtime `response.done` `usage`                         |
| --------------------------- | -------------------------------------------------------- |
| `inputTokens`               | `input_tokens`                                           |
| `cacheReadInputTokens`      | `input_token_details.cached_tokens`                      |
| `audioInputTokens`          | `input_token_details.audio_tokens`                       |
| `imageInputTokens`          | `input_token_details.image_tokens`                       |
| `cacheReadAudioInputTokens` | `input_token_details.cached_tokens_details.audio_tokens` |
| `cacheReadImageInputTokens` | `input_token_details.cached_tokens_details.image_tokens` |
| `outputTokens`              | `output_tokens`                                          |
| `audioOutputTokens`         | `output_token_details.audio_tokens`                      |

Rates verified 2026-10-19 against
[OpenAI's pricing page](https://developers.openai.com/api/docs/pricing), USD
per million tokens:

| Modality | Input  | Cached input | Output |
| -------- | ------ | ------------ | ------ |
| Text     | $4.00  | $0.40        | $24.00 |
| Audio    | $32.00 | $0.40        | $64.00 |
| Image    | $5.00  | $0.50        | none   |

```ts
c.estimate({
  provider: "openai",
  payload: { model: "gpt-realtime-2.1" },
  costHints: {
    inputTokens: 132, // 119 text + 13 audio + 0 image
    cacheReadInputTokens: 64, // all text
    audioInputTokens: 13,
    imageInputTokens: 0,
    cacheReadAudioInputTokens: 0,
    cacheReadImageInputTokens: 0,
    outputTokens: 121, // 30 text + 91 audio
    audioOutputTokens: 91,
  },
}).usd; // → 0.0072056  (55 × $4 + 64 × $0.40 + 13 × $32 + 30 × $24 + 91 × $64, per million)
```

All eight counts are required (`0` when none); audio tokens are never
estimated from text. `breakdown.modalities` gives each modality's counts and
rates. Besides the cases above, a declared usage also fails closed when the
audio and image counts do not fit inside their totals, when the cached text
would exceed the text input, when a cache-write count is declared (no
cache-write rate is published for this model), or when audio or image counts
are declared for a model with no rate for that modality. Input transcription
is billed by a separate transcription model and is not included.

`extractActual` reads the same eight counts from a Realtime `response.done`
body and forwards them into that pricing. Native singular containers
(`input_token_details`, `output_token_details`) and the plural names
(`input_tokens_details`, `output_tokens_details`) both count.
`cached_tokens_details` supplies the cached audio and image counts. When
`cached_tokens` is 0 and that object is absent, both cached modality counts
are 0, because a zero total has only that split. A positive `cached_tokens`
without the split, or any other missing required count, stays unpriced:
`derivedUsd` is null and `warnings` name the missing hints.

### Hash and OTP guarantee

`costHints` lives outside `payload`, so `canonicalHash(payload)` is
byte-identical whether or not you estimate with hints, and an OTP minted for a
payload still verifies after that payload is estimated:

```ts
import { createCost, mintOtp } from "@apicity/cost";
import type { KieProvider, MediaGenerationRequest } from "@apicity/kie";

declare const secret: string; // the pay-gate secret
declare const provider: KieProvider; // built with that secret

const c = createCost();
const payload = {
  model: "omnihuman-1-5",
  input: { image_url: "...", audio_url: "..." },
} satisfies MediaGenerationRequest;
const otp = mintOtp(secret, {
  dotPath: "api.v1.jobs.createTask",
  request: payload,
});

c.estimate({ provider: "kie", payload, costHints: { durationSeconds: 8 } });

// same object, unmodified — the OTP's requestHash still matches
await provider.post.api.v1.jobs.createTask(payload, { otp });
```

One object can safely serve as estimate input, hashed request, and POST body.
Putting the duration inside `payload` instead would either ship a field
upstream never sees or bind the OTP to a hash the real call cannot reproduce.

## Actual cost

`computeEstimate` says what a call should cost. `extractActual` says what it did
cost, from the provider's own response. It is pure and local, like the rest of
this package, and it never guesses. `@apicity/har`'s `entryToProviderExchange`
turns a captured HAR entry into the `ProviderExchange` it reads; the two packages
do not import each other.

```ts
import { compareCost, extractActual, mergeActuals } from "@apicity/cost";
import type { CostEstimate, ProviderExchange } from "@apicity/cost";

declare const submit: ProviderExchange; // the POST that started the task
declare const poll: ProviderExchange; // its terminal read
declare const quoted: CostEstimate; // what computeEstimate said beforehand

const actual = mergeActuals([extractActual(submit), extractActual(poll)]);
actual.usd; // statedUsd ?? derivedUsd
actual.basis; // "stated" | "derived" | "usage-only" | "none"
actual.settled; // false until a terminal read arrives

compareCost(quoted, actual).verdict; // "match", "over", "under", ...
```

`compareCost` takes any `QuotedEstimate`, so an estimate read back from a capture's
`log._apicity.estimate` works too.

`basis` says how far to trust the figure:

| `basis`      | Means                                                                 |
| ------------ | --------------------------------------------------------------------- |
| `stated`     | The provider gave the charge, or a fixed conversion of it             |
| `derived`    | The response's usage times a bundled rate                             |
| `usage-only` | Usage was reported, but no bundled rate prices it; `warnings` say why |
| `none`       | The response has nothing to read; `warnings` say so                   |

Where each provider states its charge:

| Provider              | Charge                                                                                                                                          | Usage                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| xai                   | `usage.cost_in_usd_ticks`, 1e10 ticks per USD                                                                                                   | Tokens; `video.duration`                                                                    |
| kie                   | `data.creditsConsumed` or `credits_consumed`, 0.005 USD per credit                                                                              | Tokens, in Anthropic, OpenAI or Gemini shape by route                                       |
| machgen               | `generation_cost_micros` (`statedListUsd`) and `net_cost_micros` (`statedUsd`), from the free `api.v0.tasks.billing`                            | `metadata.duration_secs`                                                                    |
| elevenlabs            | `fiat-cost-before-overages` when above 0; inside a plan's quota it reads 0, which is not a charge. `character-cost` is `usage.credits`, not USD | `audio_duration_secs`; `metadata.charging` on agent conversations                           |
| fal                   | `usage.cost` on openrouter routes only                                                                                                          | `x-fal-billable-units`, in fal's own unit, as `usage.billableUnits`, with no derived figure |
| openai, anthropic     | None                                                                                                                                            | Tokens, cached, cache write                                                                 |
| alibaba               | None                                                                                                                                            | Tokens; `usage.duration`; `usage.image_count`                                               |
| fireworks             | None                                                                                                                                            | Tokens, cached; GPU seconds on jobs                                                         |
| kimicoding, zaicoding | None; flat plans                                                                                                                                | Tokens, cached                                                                              |
| google                | None                                                                                                                                            | `usageMetadata.*`                                                                           |
| wavespeed, s3, x, quo | None; `basis` is `none`                                                                                                                         | None                                                                                        |

`usage.inputTokens` is always the total. Anthropic-shaped responses report the
uncached remainder in `input_tokens`, so the extractor adds the cache counts.
`usage.outputTokens` holds reasoning too, even where `total_tokens` is the only
place a response counts it.

`derivedUsd` covers what a bundled rate covers. A charge the rate cannot see
leaves it null with a warning: a web search or other server tool, US-only
inference, fast mode, a regional endpoint, or
KIE cached tokens on a card with no cache rate.

`settled` is false on a KIE `createTask`, a fal queue submit or status read, a
MachGen `generate`, any in-flight poll, and a captured stream cut short before its
final usage. A 4xx ends the call, except a MachGen receipt's 409, which means the
task has not finished.

`mergeActuals` takes the exchanges of **one** call, in order. A later figure
replaces an earlier one, because the terminal read holds the final bill, and the
last part says whether the call is settled. Units a poll reports are priced at the
rate the submit's request selected. It does not sum several calls: split them
first. A merge that looks like several calls says so in `warnings`.

`compareCost` compares against `statedListUsd ?? usd`, so a credit or promotion
that lowers what was paid is not reported as a rate error. An unsettled figure can
still move, so it compares as `no-actual`. The default tolerance is 0.02. `deltaUsd`
is estimate minus actual, and `ratio` is estimate over actual.

## Bundled pricing

MachGen rates are gross USD per second, verified 2026-10-25 against
https://www.machgen.ai/pricing, before any Generation Credit rebate.

Nunchux Nano Banana 2.1 lists at $0.0336 for 1K, $0.0504 for 2K and $0.113
for 4K. The public and authenticated pricing feeds include the Google discount.

WaveSpeed rates are list USD, read 2026-11-02 from the pricing record each
model page embeds (`https://wavespeed.ai/models/<model id>`) and checked
against WaveSpeed's free price quotes. A running promotion bills less; the
billing record shows both amounts.

Every rate carries the date it was last read in `source.asOf`, and ships in
`src/pricing/` as per-provider modules covering each provider's most common
models. `PRICING_AS_OF` (currently `2026-04-30`) only dates an estimate with no
entry to cite. Unknown models return `usd: 0` plus a warning, never throw.

```ts
import { PRICING, PRICING_AS_OF } from "@apicity/cost";
```

Maintenance is manual: re-fetch the upstream pricing page, edit the provider's
module in `src/pricing/`, and set the entry's `source.asOf` to that date.

## Coverage

| Provider                                                           | source                   | Notes                                                                                                                                                       |
| ------------------------------------------------------------------ | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `openai`, `anthropic`, `xai`, `kimicoding`, `fireworks`, `alibaba` | `tokens-heuristic+table` | chars/4 ≈ tokens — no upstream call                                                                                                                         |
| `openai` with declared usage                                       | `declared-tokens+table`  | response `usage` counts; required for `gpt-5.6-sol` and `gpt-realtime-2.1`                                                                                  |
| `openai` GPT Image models                                          | `per-unit-table`         | `gpt-image-2`, 2.5 and 2.6 per image output token from quality and size; `auto`, `gif` and `svg` fail closed, and input tokens are excluded (floor warning) |
| `elevenlabs`                                                       | `per-unit-table`         | TTS per character; Scribe STT per second via `costHints.durationSeconds`                                                                                    |
| `machgen`                                                          | `per-unit-table`         | per second of video by height; duration bands, audio tiers and input-video hints                                                                            |
| `x`                                                                | `per-unit-table`         | posts per request with a URL-sensitive rate; reads per declared resource; media upload unpriced                                                             |
| `nunchux`                                                          | `per-unit-table`         | per image by output size at list rates, keyed by `payload.model`                                                                                            |
| `wavespeed`                                                        | `per-unit-table`         | per second of video by resolution at list rates; keyed by the WaveSpeed model id in `endpoint`                                                              |
| `kie`                                                              | `per-unit-table`         | per second of video / per image / per generation; `endpoint` discriminator for Suno                                                                         |
| `free`                                                             | `free`                   | always $0                                                                                                                                                   |

### Exceptions and unavailable estimates

Cost estimation is a local SDK call (`createCost().estimate()` and
`estimateEndpoint()`) and is also stored as a quote on HAR captures;
`@apicity/cli` does not print a cost estimate when running a call.

Non-billing endpoints (`free`, `followup`, and flat `subscription` records in
`ENDPOINT_BILLING`) return `status: "zero"` with a `zeroReason`. Billing
endpoints return `status: "unavailable"` (fail closed with a warning) in four
cases:

- **Accrual endpoints** (`kind: "accrual"` in `ENDPOINT_BILLING`): ongoing
  deployments, storage, fine-tuning jobs, or agent sessions with no per-call
  price.
- **Explicitly unpriced endpoints** (`kind: "unpriced"`, listed with reasons in
  `tests/unit/endpoint-billing-unpriced.json`): endpoints with no published
  per-call USD rate (such as Telegram Stars gifts, X media uploads, deprecated
  Fireworks audio routes, and unmodeled S3 features).
- **Dynamically priced `fal` endpoints** (`FAL_DYNAMIC_PRICING_ENDPOINTS`; see
  [Dynamically priced fal endpoints](#dynamically-priced-fal-endpoints)):
  endpoints whose billed unit is reported at runtime in `x-fal-billable-units`
  or priced via `resolveFalDynamicEstimate`.
- **Metered endpoints missing inputs or bundled rates**: endpoints whose billed
  unit is not in the request body require `costHints` (see
  [Cost-only hints](#cost-only-hints)), and models or pricing tiers without
  bundled rates fail closed (see [Out of scope](#out-of-scope)).

**xAI voice pricing.** `grok-voice-3.0` is priced per connected audio second at
$0.08 per minute ($4.80 per hour, stored as `0.08 / 60` USD/s) from xAI's
[pricing page](https://docs.x.ai/developers/pricing.md) (read 2026-12-11),
requiring `costHints.durationSeconds`. Text inputs bill $0.004 each on top
outside the per-second rate, so the estimate warns that it is a floor.
`grok-voice-think-fast-2.0` stays deliberately unpriced: its estimate is
`usd: 0` with a model-not-found warning (`prohibitive`), and no other voice
id's rate is copied onto it. Where xAI reports `cost_in_usd_ticks`
(USD = ticks / 1e10), that is the actual charge: record it as the cost and
never add an estimate to it. `@apicity/cost` never reads ticks.

## Dynamically priced fal endpoints

fal endpoints on `FAL_DYNAMIC_PRICING_ENDPOINTS` bill a unit the request does
not fix (compute seconds, output metadata or tokens), so `computeEstimate`
returns `usd: 0` with a warning for them, except the H3 Max per-second floors
below. fal reports the billed units after the call, in the
`x-fal-billable-units` response header. fal's pricing API
(`POST https://api.fal.ai/v1/models/pricing/estimate`, with `FAL_ADMIN_API_KEY`)
prices a quantity, never a request payload. `resolveFalDynamicEstimate` takes
fal's estimator and the quantity to price:

```ts
import { createFal } from "@apicity/fal";
import { resolveFalDynamicEstimate } from "@apicity/cost";

const fal = createFal({ apiKey: process.env.FAL_ADMIN_API_KEY! });
const est = await resolveFalDynamicEstimate(
  "google/gemini-omni-flash/v1.1/text-to-video",
  { prompt: "a red panda", duration: 5 },
  fal.v1.models.pricing.estimate,
  { unitQuantity: 5 } // billed units, e.g. a prior call's x-fal-billable-units
);
```

- `unitQuantity` prices those units at fal's unit price (`unit_price`), with no
  warning.
- `callQuantity` asks for fal's historical average per call
  (`historical_api_price`). It ignores the payload, says so in a warning, and
  can be far from this request's cost.
- With neither, nothing is called: the local `usd: 0` comes back with a warning
  naming both options.
- `unitQuantity: 0` (exactly, including `-0`) is a call fal billed nothing.
  The result is 0 USD with a `zeroReason`, and the pricing API is not called.
  A static endpoint ignores `unitQuantity` and keeps its local quote.

For endpoints whose card and recorded bill have been checked, the
`computeEstimate` warning also names the billed unit and why the request
cannot fix it (`FAL_DYNAMIC_BILLED_UNITS` in `src/pricing/fal.ts`).

Six H3 Max endpoints stay on the dynamic list and also have a local lower
bound when the per-second part of the card is fixed. Extend, insert, and
reference-to-video (including turbo reference-to-video) use the payload's
`duration` and `resolution`. 3d-to-video and lip-sync have no duration field;
they use `costHints.durationSeconds` plus an explicit `resolution`, and stay
on the dynamic warning without that hint. The quote is requested or hinted
seconds times the card rate (3d at least 5 seconds; lip-sync times 1.2 over
15 seconds). Reference tokens beyond the included 4,096, a possible 0.7 s
overrun, generated reference images, and a longer whole-second lip-sync bill
are named in the warning and are not added. An omitted duration or resolution
does not take the schema default.

A caller that holds a live estimator should not pass `callQuantity: 1` for
those ids. When the floor applies, `resolveFalDynamicEstimate` returns it and
does not call the estimator, whether `callQuantity` is set or neither quantity
is. Pass `unitQuantity` from a finished call's `x-fal-billable-units` for the
exact billed price, token surcharge included. `unitQuantity: 0` is still 0 USD
with a `zeroReason`, even when a floor would otherwise apply.

Statically priced endpoints never reach the network. `cache` (for example
`createFalEstimateCache({ ttlMs })`) collapses repeat lookups. Its key is the
endpoint, the estimate type and the quantity. A `keyFor` result replaces the
endpoint part, and the estimate type and quantity are always appended.

## MachGen upscale quotes

A Topaz upscale on MachGen bills vendor credits that depend on the source
video's frames and resolution, not on the request, so `computeEstimate`
returns `usd: 0` with a warning for it. MachGen prices the exact request with
its free upscale quote, `machgen.api.v0.upscale.quote`
(`POST https://api.machgen.ai/api/v0/upscale/quote`), which creates no task.
MachGen's REST docs do not list that endpoint (read 2026-10-26), so MachGen
may change it without notice. `resolveMachGenUpscaleEstimate` takes the quote
function:

```ts
import { createMachGen } from "@apicity/machgen";
import { resolveMachGenUpscaleEstimate } from "@apicity/cost";

declare const sourceTaskId: string; // a finished task you own

const machgen = createMachGen({ apiKey: process.env.MACHGEN_API_KEY });
const est = await resolveMachGenUpscaleEstimate(
  {
    model: "Topaz-Video-Precision",
    task_type: "UPSCALE",
    prompt: "",
    src_task_ids: [sourceTaskId],
    video_config: { height: 1080, duration_secs: 4 },
  },
  machgen.api.v0.upscale.quote
);
```

- A request `isMachGenQuotePriced` accepts, an UPSCALE on a model the table has
  no rates for, is priced at the quote's `cost_micros` / 1e6, with no warning
  and `rateAsOf: null`. The recorded Topaz upscale billed exactly its quote.
- Every other request falls through to `computeEstimate` and never reaches the
  network. MiniMax-H3's upscale stays local: pass
  `{ hints: { inputDurationSeconds } }`.
- A failed or malformed quote degrades to the local `usd: 0`, with a warning
  that carries the error.

## Paid endpoint guard (OTP pay gate)

The cost package keeps a small, explicit **paid-endpoint registry** used for
OTP minting and documentation. Provider packages bundle the matching runtime
registry for their own paid endpoints. Endpoints **not** in the registry are
not gated and need no caller changes; that does not make them free, which is
what each endpoint's billing record (`endpointBilling`) says.

The gate is **opt-in**. A provider constructed without a pay-gate secret
dispatches its paid endpoints like any other endpoint. Constructing it with a
shared **HMAC secret** arms the gate, and from then on every gated call needs an
**OTP** minted from that secret and bound to the exact request (single-use
within one `ReplayStore` instance; cross-process single-use requires a
persistent `ReplayStore`). An armed gate is fail-closed and does **no** cost
estimation — pure authorization: a gated call cannot fire unless the caller
presents a valid, request-bound OTP. The autonomous caller never holds the
secret, so it cannot self-approve; only the human or code client that holds the
secret can mint. There are **no environment variables and no key files** for the
provider package OTP gate — the secret is passed in via factory options (while
`@apicity/cli` adds `--paygate-secret-file` / `APICITY_PAYGATE_SECRET_FILE` and
its CLI-only grant directory `$APICITY_PAYGATE_GRANT_DIR` /
`~/.config/apicity/paygate-grants`).

An OTP presented to a provider or CLI built without a secret is refused with
`paygate-not-configured`, never silently dropped: whoever passes one believes a
gate exists. Armed or not, `apicity describe` reports `paid: true` and
`gated: true` for all of `PAID_ENDPOINTS` (`gate: "sdk"`) and other billed
`endpointBilling` records (`gate: "cli"`). KIE documents five voice and Omni
operations as free. For these, `gateReason` explains why operator policy
still gates task creation. Outside the registry, `free`, `followup` and
`subscription` rows stay ungated (`gate: "none"`).

### Registry model

- `PAID_ENDPOINTS` is the canonical list of endpoints that provider packages
  enforce themselves (`gate: "sdk"`): exact `(provider, method, dotPath)`
  triples — no regex, prefix, wildcard, or inferred matching.
- Unlisted endpoints pass through `withPaidGate` / `dispatchWithPaidGate` in
  direct SDK calls without an OTP or configuration. `@apicity/cli` checks
  every other billed endpoint (`gate: "cli"`, determined from
  `endpointBilling`) through `dispatchGated` before calling the provider
  function.
- Listed endpoints dispatch when the provider was built without a secret, and
  need a valid OTP once a secret arms the gate.

### Token format

OTP tokens are a dependency-free compact envelope:

```text
<base64url(payloadJson)>.<base64url(HMAC-SHA256(payloadSegment, secret))>
```

The signature is HMAC-SHA256 over the exact base64url payload segment bytes,
verified in constant time. Payload schema:

```ts
interface PayGateOtpPayload {
  v: 1; // version
  jti: string; // random 128-bit hex (unique token id)
  provider: string; // e.g. "kie"
  method: string; // e.g. "POST"
  dotPath: string; // e.g. "api.v1.jobs.createTask"
  requestHash: `sha256:${string}`; // sha256 of canonical request JSON
  iat: number; // issued-at unix seconds
  exp: number; // expiration unix seconds
}
```

### Configuration

The code client arms the gate by supplying a `PayGateConfig` via factory
options. Omitting `paygate` leaves the gate off: paid endpoints dispatch with no
OTP, and an OTP passed to one is refused with `paygate-not-configured`. A
config that is supplied but carries an empty `secret` (say
`{ secret: process.env.PAYGATE_SECRET ?? "" }` with the variable unset) does
**not** turn the gate off: every paid call fails closed with
`paygate-not-configured`, with or without an OTP, because whoever supplied the
config meant to arm it.

```ts
interface PayGateConfig {
  secret: string; // shared HMAC secret (the code client holds it)
  replayStore?: ReplayStore; // defaults to an in-process Set, per provider instance
  now?: () => number; // clock injection for tests; defaults to Date.now
}

interface ReplayStore {
  has(jti: string): boolean;
  add(jti: string): void;
}
```

```ts
import { createKie } from "@apicity/kie";

declare function loadSecret(): string; // your secret manager / config

// Gate off: paid endpoints dispatch.
const open = createKie({ apiKey: process.env.KIE_API_KEY! });

// Gate armed: paid endpoints need an OTP minted from this secret.
const provider = createKie({
  apiKey: process.env.KIE_API_KEY!,
  paygate: { secret: loadSecret() },
});
```

### Minting OTPs

`mintOtp` is pure and env-free — the secret is passed explicitly and the OTP
binds to the exact request via its canonical hash:

```ts
import { mintOtp } from "@apicity/cost";

declare const secret: string; // the secret the provider was built with
declare const payload: Record<string, unknown>; // the request body

const otp = mintOtp(secret, {
  dotPath: "api.v1.jobs.createTask", // provider/method resolved from the registry
  request: payload, // pass either `request` or precomputed `requestHash`
  ttl: "10m", // seconds or "10m" / "1h" / "1d"; defaults to 10m
});
```

You can also mint from a precomputed `sha256:<64 hex>` digest (for example
`meta.requestHash` from a CLI refusal) by passing `requestHash` instead of
`request` (provide one of the two, never both):

```ts nocheck
const hashOtp = mintOtp(secret, {
  provider: "elevenlabs",
  method: "POST",
  dotPath: "v1.textToSpeech",
  requestHash: "sha256:...",
});
```

### Request canonicalization

Before hashing, the payload is canonicalized — serialized to JSON with
recursively **sorted object keys**, array order preserved, non-JSON values
(functions, undefined, circular references) rejected — then SHA-256 hashed and
prefixed `sha256:`. Change any byte of the request and verification fails.

### Replay protection

Each OTP `jti` is single-use within a `ReplayStore`. The default `ReplayStore` is
an in-process `Set` scoped to one provider instance (`createReplayStore()`); pass
a custom `replayStore` for cross-process or persistent protection (`@apicity/cli`
supplies its on-disk ledger at `$APICITY_PAYGATE_LEDGER_DIR` or
`~/.config/apicity/paygate-consumed/`, per OS user and per host). The `jti` is
consumed **before** dispatch — see [Retry semantics](#retry-semantics).

### Public interface

```ts nocheck
interface PayGateApproval {
  otp: string;
}

async function dispatchGated<T>(
  provider: string,
  method: string,
  dotPath: string,
  payload: unknown,
  approval: PayGateApproval | undefined,
  dispatch: () => Promise<T>,
  config?: PayGateConfig
): Promise<T>;

async function dispatchWithPaidGate<T>(
  provider: string,
  method: string,
  dotPath: string,
  payload: Record<string, unknown>,
  approval: PayGateApproval | undefined,
  dispatch: () => Promise<T>,
  config?: PayGateConfig
): Promise<T>;
```

Paid endpoint APIs accept the approval as a second options object:

```ts
import type { KieProvider } from "@apicity/kie";

declare const provider: KieProvider; // built with paygate: { secret }
declare const otp: string; // minted for this exact request

const task = await provider.post.api.v1.jobs.createTask(
  {
    model: "kling-3.0/video",
    input: { prompt: "...", duration: "5", mode: "std", multi_shots: false },
  },
  { otp }
);
```

### Guard behavior

Each failed check throws `PayGateError` with the code shown:

1. **Preflight** — `dispatchWithPaidGate` dispatches endpoints not in
   `PAID_ENDPOINTS` immediately; `dispatchGated` skips this preflight and
   applies steps 2–8 unconditionally.
2. **Configuration** — a provider built without `paygate` has no gate: an OTP
   in `approval` → `paygate-not-configured`; with no OTP the call dispatches
   and no later step runs. A provider built with `paygate` whose `secret` is
   empty → `paygate-not-configured`, with or without an OTP. Every later step
   applies only to an armed gate.
3. **OTP presence** — missing `approval.otp` → `otp-missing`.
4. **Signature** — constant-time HMAC check of the payload segment →
   `otp-invalid-signature` on mismatch.
5. **Expiration** — `exp` in the past → `otp-expired`.
6. **Request binding** — `provider`, `method`, `dotPath`, and `requestHash`
   must match the actual call → `otp-mismatched-request`.
7. **Replay check** — `jti` already in the store → `otp-replayed`.
8. **Consume + dispatch** — the `jti` is recorded, then the HTTP request
   fires.

```ts nocheck
import { PayGateError } from "@apicity/cost";

try {
  await provider.post.api.v1.jobs.createTask({ ... }, { otp });
} catch (e) {
  if (e instanceof PayGateError) {
    // e.code: paygate-not-configured | otp-missing | otp-malformed
    //         | otp-invalid-signature | otp-expired
    //         | otp-mismatched-request | otp-replayed
    // paygate-not-configured: an OTP reached a provider built without a
    // secret, or the supplied secret is empty. The rest come from an armed
    // gate.
  } else throw e;
}
```

### Failure modes

| Condition                                       | `PayGateError.code`      |
| ----------------------------------------------- | ------------------------ |
| OTP passed to a provider built without a secret | `paygate-not-configured` |
| Provider built with an empty secret             | `paygate-not-configured` |
| Paid endpoint without OTP (armed)               | `otp-missing`            |
| Malformed envelope                              | `otp-malformed`          |
| Invalid HMAC signature                          | `otp-invalid-signature`  |
| Expired OTP (`exp` < now)                       | `otp-expired`            |
| Mismatched provider/method/dotPath              | `otp-mismatched-request` |
| Mismatched request hash                         | `otp-mismatched-request` |
| Replayed OTP (`jti` seen)                       | `otp-replayed`           |

### CLI: minting OTPs

The `apicity-paygate` binary (installed with `npm install -g @apicity/cost` or
invoked via `npx -p @apicity/cost apicity-paygate`) mints OTPs from either
`--payload-file` or a precomputed `--request-hash` (one of the two, never
both), and manages provider grants (`grant mint`, `grant list`, `grant revoke`).
The secret is read from a **file** (never an env var), and tokens/secrets are
never printed on grant commands:

```bash
apicity-paygate otp mint \
  --secret-file ./paygate.secret \
  --provider elevenlabs \
  --method POST \
  --dot-path v1.textToSpeech \
  --request-hash sha256:<hex> \
  --ttl 10m

# --payload-file still works for single-object requests without path parameters:
apicity-paygate otp mint \
  --secret-file ./paygate.secret \
  --dot-path api.v1.jobs.createTask \
  --payload-file request.json \
  --ttl 10m

# Provider grants (for CLI-gated endpoints only; default 1h, max 24h):
apicity-paygate grant mint --secret-file ./paygate.secret --provider fal --ttl 4h
apicity-paygate grant list --secret-file ./paygate.secret
apicity-paygate grant revoke --provider fal
```

### Grants

Provider grants live in a dedicated module (`paygate-grant.ts`, excluded from
provider copies in `@apicity/kie` and `@apicity/xai`) so direct SDK gates stay
OTP-only while `@apicity/cli` can accept time-boxed grants for `gate: "cli"`
endpoints:

- **Token format:** `apicity-grant-v1.<base64url(payloadJson)>.<base64url(signature)>`,
  signed with HMAC-SHA256 over `"apicity-grant-v1." + payloadSegment` (domain-separated
  from bare OTPs). Payload claims: `{ v: 1, jti, provider, iat, exp }`.
- **Constants:** `GRANT_TOKEN_PREFIX` (`"apicity-grant-v1."`),
  `GRANT_DEFAULT_TTL_SECONDS` (`3600`), `GRANT_MAX_TTL_SECONDS` (`86400`),
  `GRANT_CLOCK_SKEW_SECONDS` (`300`).
- **Helpers:** `mintGrant(secret, { provider, ttl })`, `verifyGrant({ token,
secret, provider, nowSeconds })`, `isGrantProviderName(name)`,
  `grantFileName(provider)` (`<provider>.grant`), and `grantDirectory(env)`
  (`$APICITY_PAYGATE_GRANT_DIR` else `<home>/.config/apicity/paygate-grants`).

| Condition                            | `GrantVerifyFailureCode`    |
| ------------------------------------ | --------------------------- |
| Wrong prefix, envelope, claims, >24h | `grant-malformed`           |
| Invalid HMAC signature               | `grant-invalid-signature`   |
| `iat` more than 300s in the future   | `grant-not-yet-valid`       |
| Past `exp` (`nowSeconds > exp`)      | `grant-expired`             |
| Token provider differs from target   | `grant-mismatched-provider` |

### Wiring the gate into a custom provider

`@apicity/kie` and `@apicity/xai` bundle their runtime gate locally so the
provider packages stay standalone. This package still exports `withPaidGate`
and `dispatchWithPaidGate` for custom provider trees that want the same
behavior. The walker descends the HTTP-method roots (`post`, `get`, `delete`,
`patch`, `put`) and routes every leaf whose `(provider, method, dotPath)` is in
`PAID_ENDPOINTS` through `dispatchWithPaidGate`; free leaves pass through
unchanged, and schema records and other non-route properties are returned by
reference.

```ts nocheck
import { createReplayStore, withPaidGate } from "@apicity/cost";

export function createKie(opts: KieOptions): KieProvider {
  const paygate = opts.paygate
    ? {
        ...opts.paygate,
        replayStore: opts.paygate.replayStore ?? createReplayStore(),
      }
    : undefined;

  // ...build endpoint functions...
  return withPaidGate(
    "kie",
    {
      veo: withPaidGate("kie", createVeoProvider(...), { config: paygate }),
      modelInputSchemas,               // data, untouched
      post: { api: { v1: { jobs: { createTask: Object.assign(createTask, { schema }) } } } },
      get:  { api: { v1: { jobs: { recordInfo } } } },
    },
    { config: paygate }
  );
}
```

The gate is generic for custom trees, but published provider packages should
not depend on `@apicity/cost` for runtime gating.

### Retry semantics

The OTP `jti` is consumed **before** `dispatch()` runs: if dispatch later
fails (network error, upstream 5xx, abort), it stays consumed and the caller
must mint a fresh OTP to retry. This is intentional — otherwise a hostile
caller could replay a single OTP on every transient failure. Within one
`ReplayStore` instance, each OTP `jti` is single-use authority for one network
attempt.

### apicity CLI

`@apicity/cli` is the code client. With no `--paygate-secret-file` and no
`APICITY_PAYGATE_SECRET_FILE`, calls without `--otp` go upstream directly on
every row; an `--otp` on any paid row on such a host exits 4 `paygate` with
`paygate-not-configured`. Naming a secret file arms the gate for every paid
endpoint (`gated: true`). The `kie` and `xai` SDKs check `gate: "sdk"` via
`withPaidGate`. The CLI checks `gate: "cli"` via `dispatchGated`.
The CLI uses the secret to **verify** OTPs. A refusal prints the full
`--request-hash` mint command and `meta.requestHash`.
To check what a `requestHash` covers, run the caller's command without `--otp`
(no upstream call fires). Pass `--otp <token>` once minted; one OTP covers one
endpoint and exact request until `--ttl` expires (`10m` default), and in the CLI
an OTP is spent by the first run that presents it via the on-disk ledger at
`$APICITY_PAYGATE_LEDGER_DIR` (else `~/.config/apicity/paygate-consumed/`, per
host and OS user, as tamper-proof as the secret file; a provider grant is not
spent in this ledger). A secret file that is empty is a `usage` error, never a
disarmed gate.

### Minimal operator workflow

1. **Arm the gate** (one-time): generate a secret, store it (secret manager /
   file), and pass it as `paygate: { secret }` (or point the CLI's
   `--paygate-secret-file` at it). Skip this step and paid calls dispatch
   without an OTP.
2. **Prepare a request** JSON file.
3. **Mint an OTP** with the [CLI above](#cli-minting-otps).
4. **Pass the OTP to the caller** (copy-paste, secrets manager, etc.).
5. **Caller uses it**:
   ```ts nocheck
   await provider.post.api.v1.jobs.createTask({ ... }, { otp: "<paste>" });
   ```

## Out of scope

- No-hint `computeEstimate()` uses the legacy Anthropic heuristic; use declared hints or endpoint forecasts for cache pricing
- Batch API discount (50% off across providers), and OpenAI's Flex, Fast and Scale tiers
- OpenAI's 10% regional-processing (data residency) and FedRAMP uplift
- OpenAI built-in tool fees (web search, file search, containers), billed per call beside tokens
- The `gpt-5.6` alias and `gpt-5.6-terra` / `gpt-5.6-luna`: only the exact `gpt-5.6-sol` id is priced
- Other Realtime models (`gpt-realtime-2.1-mini`, `gpt-realtime-2`, `gpt-realtime`, ...), Realtime input transcription, and GPT-Live voice minutes
- The end of a promotional price: the estimator has no clock, so `rateAsOf` dates each rate
- Tier-based fallback for fireworks (parameter-count brackets)
- Suno per-song pricing on kie (no stable published rate)
- Caller-side `pricingOverrides`

Part of the [apicity](https://github.com/justintanner/apicity) monorepo.

## License

MIT — see [LICENSE](LICENSE).

### MachGen

MachGen is included in bundled pricing and coverage for every image-to-video model in its models table: Wan 2.2 A14B, LTX 2.3 Pro, Vidu Q3 Turbo, Vidu Q3 Pro, MiniMax H3, MiniMax H3 Turbo, Seedance 2.5, 2.0, 2.0 Fast and 2.0 Mini, Kling 3.0, Vidu Q4 Preview, Vidu Q3 Pro Fast, Wan 3.0, PixVerse V6 and C1, HappyHorse 1.1 and 1.0, and Grok Imagine Video 1.5, plus the T2V-only Veo 3.1, Veo 3.1 Fast and Grok Imagine Video. Seedance 2.5 Flash, which is on the pricing page and the account model list but not that table, is priced for T2V, I2V and R2V from the 2026-11-25 public pricebook. Seedance 2.6, on the same two sources, is priced for T2V, I2V and R2V from the 2026-12-23 public pricebook. Kling 4.5 Preview (`Kling-v4.5-preview`) is priced for T2V and I2V, whichever frames an I2V sends, from the public pricebook re-read 2026-12-28: 0.066 / 0.246 USD/s at 480p / 1080p, gross before a 15% Generation Credit, on whole seconds, so a Smart length in `costHints.durationSeconds` rounds up, and a `draft_source_task_id` final at 1080p. Kling 4.0 (`Kling-v4`) is priced for I2V and R2V from the 2026-12-17 public pricebook: 0.157 / 0.235 / 0.549 USD/s at 720p / 1080p / 2160p without input video, and 0.094 / 0.141 / 0.329 USD/s with an R2V reference video (`has_input_video: true`) on `max(ceil(input) + output, 2 * output)` seconds (`inputVideoMinBilledOutputMultiple: 2`), before its 15% Generation Credit; an end frame, HDR, a watermark, `image_roles`, `audio_source` or `voice_references` does not change the rate, edit mode bills the requested `duration_secs` (or `costHints.durationSeconds` for `-1`), and non-empty `video_config.element_ids` and unwired T2V fail closed. Each is priced for its T2V and I2V tasks, including an I2V end frame, and every model that takes R2V is priced for it, Kling 3.0 Omni and Vidu Q3 included. UPSCALE is priced on MiniMax H3, which bills the source's seconds in and out, and on Gemini Omni 1.2 Flash, which bills them once as output at its pricebook list rate (re-read 2026-11-30; its 50% promotion ends 2026-11-30T16:00Z); the Topaz upscalers bill vendor credits that depend on the source, so they fail closed, as does Vidu Upscale Pro, which answered HTTP 500 to every request on 2026-10-25. `resolveMachGenUpscaleEstimate` prices those upscales with MachGen's own quote instead (see [MachGen upscale quotes](#machgen-upscale-quotes)). Payloads are parsed by `model`, `task_type`, `video_config` and source media. Rates are gross USD per second before Generation Credit. Duration bands bill one band at a time: H3 above 15 seconds, and Vidu Q3 Turbo from 1-5, 6-10 and 11-16 seconds. Kling 3.0, Kling 3.0 Omni and PixVerse price audio on and off apart, so they need `video_config.audio`. MiniMax H3 Turbo is at its limited-time promotional rate of 0.015 USD/s (list 0.02) until 2027-01-01T07:59Z, re-read from the pricebook on 2026-11-01 after its 0.01 USD/s promotion ended. Pass `costHints.durationSeconds` for Smart duration. Pass `costHints.inputDurationSeconds` for the seconds MachGen reads from an R2V reference video after any start offset, which it bills on top of the output (an edit also renders that length), and for an upscale's source length. Gemini Omni 1.2 Flash is the exception to the shared reference-video rate: a reference image adds $0.001680 and each reference-video second adds $0.008688, at every height, including audio. An edit bills the source's length at the requested height plus that video rate. An extend bills at most ten seconds of the source at that rate and the new seconds at the source frame's short side snapped up to 360, 720, 1080 or 2160; `video_config.height` is ignored, so pass `costHints.inputResolution` (`360p`, `720p`, `1080p`, `2160p` or `4k`) or `costHints.inputWidth` and `costHints.inputHeight`. Unknown rates, hidden task references, unpublished H3 1080p and sharpen pricing fail closed. `tests/fixtures/machgen-evidence/machgen-pricing-2026-10-25.json` maps every 2026-10-25 pricebook row to the request shapes it prices.

ElevenLabs estimates use dated API list prices. `notes` are informational and do not change pricing or actual-cost derivation; `warnings` indicate incomplete or unavailable estimates. Plan credits may cost less. `character-cost` is reported as credits, never converted to USD. Conversion calls can pass `costHints.characters` when text is absent, and project/chapter conversion calls can pass `costHints.model`. Inline text and `payload.model_id` take precedence. Hints are cost-only and never modify the request. Conditional `auto_convert` calls return `zeroReason` when conversion is disabled.

S3 estimates cover one AWS request at the us-east-1 Standard baseline, or Express One Zone for rename. Supplied `payload.region` and `payload.storageClass` must match that bundled baseline; other values fail closed. The assumption is recorded in `notes`. Every S3 result warns that storage, egress and non-AWS endpoints are excluded, so these request-only estimates do not derive a complete actual cost. DELETE, CANCEL and multi-object delete return a documented zero. Restore, SELECT, Object Lambda writes, metadata configuration/update and CreateSession remain unavailable because their feature charges are not modeled.

Fireworks uses dated serverless rates and the full model/router IDs from its pricing and mode guides. Standard and published Priority rates include cached input; Fast and US modes use their documented router IDs. Unsupported tiers, regions, batch/Spot settings and unknown model metadata fail closed. Legacy short identifiers keep their display names but no longer carry stale prices. Size bands are applied only to independently pinned model metadata, with cached input billed at the uniform band rate. Embeddings accept text, token-ID arrays or declared `costHints.inputTokens`; reranking requires that count because its query/document template adds tokens. Qwen3 Reranker 8B is priced from the embedding guide at $0.20 per million input tokens. Audio and image workflow prices remain unavailable because Fireworks withdrew them. The last archived copy of its pricing page to list them is from 2026-04-29, and its changelog deprecated both products on 2026-06-10 (read 2026-11-05, `ac-8l1x3z`). That copy's figures are not pinned: Whisper V3 Large at 0.0015 USD and Turbo at 0.0009 USD per audio minute, with batch 40% less and diarization 40% more; FLUX.1 [dev] at 0.0005 USD and [schnell] at 0.00035 USD per step; and Kontext Pro at 0.04 USD and Max at 0.08 USD per image. Deployment, training and batch jobs remain accrual. No network calls occur during estimation.

### Alibaba and Google deployment context

Pass `baseURL` alongside the payload when estimating Alibaba or Google calls.
Alibaba also accepts `costHints.alibabaDeploymentScope` (`International`,
`Chinese mainland`, `Global`, `US`, `EU`, `Japan`, or `Hong Kong`). The selector
is required for custom hosts and workspace-dependent regions; conflicting
unambiguous host/scope values fail closed. Without either field, the estimator
uses Alibaba's factory-default Chinese mainland scope and adds a note. The
bundled International media rates never price mainland traffic.
`happywan-prime-us` is deployed in the `US` scope only, so its rates apply to a
`{WorkspaceId}.us-east-1.maas.aliyuncs.com` `baseURL` or an explicit `US` hint.

On `https://token-plan.ap-southeast-1.maas.aliyuncs.com`, video generation
consumes Token Plan credits. Pass that origin as `baseURL` to get an
`unavailable` USD estimate even when the same model has an International
pay-as-you-go rate. After the task completes, Model Studio’s **Usage** page
shows the credits consumed. [Token Plan video billing](https://www.alibabacloud.com/help/en/model-studio/token-plan-video-generation)

Alibaba chat uses declared `inputTokens` and `outputTokens` to select the
whole-request tier. Where thinking changes the output rate, pass the request's
`enable_thinking` value. Current text list rates exclude temporary promotions;
unbundled cache, modality and time-of-day rates fail closed. Historical model
identities can remain in the catalog without an available current scoped rate.

Google reads the model from `endpoint`, matching the generateContent path
parameter, and requires declared token counts (including `cacheReadInputTokens`
for models with a cache rate, and `imageInputTokens`/`imageOutputTokens`/
`cacheReadImageInputTokens` for `gemini-nano-banana-2.1` and
`gemini-nano-banana-3`, which both bill $1.50/1M input tokens, $0.15/1M cached input tokens, $7.50/1M text/reasoning
output tokens, and $30/1M image output tokens). The payload is never modified.
Rates are dated Standard global snapshots; regional hosts, unsupported
modalities and tiers fail closed. Actuals use `usageMetadata`, adding thoughts
to candidate output tokens. Alibaba's retired `qwen3-max` recording remains
usage-only because the current price card has no row.

### Coding plan comparisons and remaining endpoint rates

`estimateEndpoint` returns zero with a plan-specific `zeroReason` for Kimi
Code and Z.ai coding subscriptions. To compare platform list prices, call
`computeEstimate` explicitly with `provider: "kimicoding"` or `"zaicoding"`,
a documented platform model key, and token `costHints`. The result includes a
comparison note; `extractActual` never derives a list-price charge for these
plans. Unmapped Kimi wire ids (`k3-256k`, `k2p5`, `k3.1-pro`) are unavailable,
not guessed aliases. Historical Kimi K2/K2.5 table entries remain for registry
compatibility but are unavailable for current comparisons. Kimi comparisons
use the default cache-write rate; one-hour TTL comparisons are unavailable.
The one-hour cache hint remains Anthropic-only.

Quo SMS estimates use its published 160/70-character segmentation and $0.01
base rate. Non-GSM text and destinations outside a single US/Canada number
carry warnings because encoding or country rates can change the charge.
Flow extensions run Omni 1.2 Flash, the only extend model since Google removed
Veo extend on 2026-11-18: 3 credits per added second at 720p and 1 at 360p, for
3 to 10 seconds (default 8). Without `resolution` the extension keeps the
source's, so pass `costHints.inputResolution` (`360p` or `720p`); with neither
the estimate quotes 720p, the upper bound, and warns. A Veo model fails closed.
Video upscale prices 720p and 1080p at zero credits for a video of up to 10 s
then 1 credit per second above 10, and 4K at 50 credits on Ultra plans up to
10 s then 5 credits per second above 10 (up to 15 s; above 15 s fails closed).
Pass the source length as `costHints.inputDurationSeconds`; without a valid hint
the estimate quotes the 15 s upper bound and warns. GIF and
concatenate remain unavailable: neither Google nor useapi prices them, and no
receipt exists (read 2026-11-05, `ac-3y6egd`).
KIE retired Gemini 2.5 Pro and 3.5 Flash (read 2026-11-05). Those three
routes are removed from `@apicity/kie` and from this billing table
(`ac-62hbwl`), so an estimate for one of those dot paths fails closed.
Suno recovery remains unavailable: KIE's catalog lists it with a null price,
and no receipt exists (`ac-27hri6`).
Every retained endpoint-billing exception records a reason and an open
follow-up or mayor ruling in the registry and its guard allowlist.
