/**
 * Canonical per-endpoint cost-tier classification for the whole provider
 * surface.
 *
 * The numeric tiers and their boundaries live in {@link ./cost-tier} — there is
 * exactly ONE cost-tier scale for the monorepo. This module maps every provider
 * endpoint onto that scale so tooling (example gating, docs) can ask a single
 * question: "what tier is this endpoint?".
 *
 * ## Fail-closed by construction
 *
 * {@link classifyEndpoint} is TOTAL: it returns a tier for ANY
 * (provider, method, dotPath), and its default is `prohibitive`. An endpoint is
 * only lifted out of `prohibitive` when an explicit, reviewed policy in
 * {@link ENDPOINT_COST_POLICIES} says so. An unlisted endpoint — a brand-new
 * one, or one whose provider carries no policy — is therefore `prohibitive`,
 * never `cheap`/`expensive` by default.
 *
 * `cheap` is only ever assigned to providers whose ENTIRE surface has no
 * marginal USD compute cost (public data APIs and free file hosts). Documented
 * sub-cent AWS S3 request classes are an explicit exception; its unpriced
 * feature routes remain prohibitive. Other providers that meter tokens/units
 * are classified at least `expensive`; media-generation providers
 * (image/video/audio synthesis) are `prohibitive` because a single call is
 * routinely dollars and its exact cost is request-dependent and underivable
 * without the concrete payload.
 *
 * ## Precedence
 *
 * A policy matches an endpoint when its `provider` matches and its optional
 * `method`/`dotPath` (when present) match too. The MOST SPECIFIC matching policy
 * wins: an exact `dotPath` entry overrides a provider-wide default. This lets a
 * mostly-`expensive` provider carve out specific `prohibitive` generation
 * endpoints (e.g. xAI image/video) without listing every sibling.
 *
 * This module is additive and pure: no new dependencies, no mutation of any
 * estimate, no runtime I/O.
 */

import type { CostTier } from "./cost-tier";

/**
 * The tier assigned to an endpoint. Identical to the canonical {@link CostTier}
 * scale — an endpoint tier is just a cost tier applied to an endpoint.
 */
export type EndpointCostTier = CostTier;

/**
 * The matcher half of a cost policy. `provider` is required; `method` and
 * `dotPath` narrow the match. Omitting `method`/`dotPath` makes the policy a
 * provider-wide default.
 */
export interface EndpointCostPolicyMatch {
  provider: string;
  /** Uppercase HTTP method (e.g. "POST"). Omitted = matches any method. */
  method?: string;
  /** Exact dotPath (e.g. "v1.images.generations"). Omitted = any dotPath. */
  dotPath?: string;
}

/** An explicit, reviewed cost-tier assignment for a set of endpoints. */
export interface EndpointCostPolicy {
  match: EndpointCostPolicyMatch;
  tier: EndpointCostTier;
  /** Human-readable justification for the tier. */
  rationale: string;
}

/**
 * The canonical, explicit cost-tier policies.
 *
 * Ordering is for human readability only; {@link resolveEndpointCostPolicy}
 * selects by specificity, not position. Every provider on the endpoint surface
 * MUST appear here (a provider-wide default at minimum); the sync check in
 * `tests/unit/endpoint-cost-tiers.test.ts` fails otherwise.
 */
export const ENDPOINT_COST_POLICIES: readonly EndpointCostPolicy[] = [
  {
    match: { provider: "nunchux", method: "GET", dotPath: "v1.alibaba.tasks" },
    tier: "cheap",
    rationale: "Free task status poll; no job slot or compute charge",
  },
  {
    match: {
      provider: "nunchux",
      method: "GET",
      dotPath: "v1.bytedance.contents.generations.tasks.retrieve",
    },
    tier: "cheap",
    rationale: "Free task status poll; no job slot or compute charge",
  },
  {
    match: {
      provider: "nunchux",
      method: "GET",
      dotPath: "v2.bytedance.contents.generations.tasks.retrieve",
    },
    tier: "cheap",
    rationale: "Free task status poll; no job slot or compute charge",
  },
  {
    match: {
      provider: "nunchux",
      method: "GET",
      dotPath: "v1.klingai.tasks",
    },
    tier: "cheap",
    rationale: "Free task status poll; no job slot or compute charge",
  },
  {
    match: {
      provider: "nunchux",
      method: "GET",
      dotPath: "v2.klingai.imageTasks",
    },
    tier: "cheap",
    rationale: "Free task status poll; no job slot or compute charge",
  },
  {
    match: {
      provider: "nunchux",
      method: "GET",
      dotPath: "v2.klingai.tasks",
    },
    tier: "cheap",
    rationale: "Free task status poll; no job slot or compute charge",
  },
  {
    match: {
      provider: "nunchux",
      method: "POST",
      dotPath: "v1.alibaba.services.aigc.videoGeneration.videoSynthesis",
    },
    tier: "prohibitive",
    rationale:
      "Bills generated video seconds and applicable input video seconds at the selected model and resolution rate",
  },
  {
    match: { provider: "nunchux" },
    tier: "prohibitive",
    rationale: "Media generation costs depend on model and inputs",
  },
  {
    match: { provider: "nunchux", method: "GET", dotPath: "v1.credits" },
    tier: "cheap",
    rationale:
      "Free account credit balance read; no job slot or compute charge",
  },
  {
    match: {
      provider: "nunchux",
      method: "GET",
      dotPath: "v1.minimax.v2.query.videoGeneration",
    },
    tier: "cheap",
    rationale: "Free task status poll; no job slot or compute charge",
  },
  // ── cheap: no marginal USD compute cost ────────────────────────────────
  // Public market-data / sports-data / open-data REST. No per-call USD charge.
  {
    match: { provider: "binance" },
    tier: "cheap",
    rationale: "Public spot market-data REST; no per-call USD compute cost",
  },
  {
    match: { provider: "openligadb" },
    tier: "cheap",
    rationale: "Free public soccer match-data API; no per-call USD cost",
  },
  {
    match: { provider: "thesportsdb" },
    tier: "cheap",
    rationale: "Free public sports-data API; no per-call USD cost",
  },
  {
    match: { provider: "openf1" },
    tier: "cheap",
    rationale: "Free public Formula 1 data API; no per-call USD cost",
  },
  {
    match: { provider: "endless" },
    tier: "cheap",
    rationale: "Free public social-trends API; no key, no per-call USD cost",
  },
  {
    match: { provider: "tiktok-creative-center" },
    tier: "cheap",
    rationale: "Free public Creative Center trend data; no key, no USD cost",
  },
  {
    match: { provider: "omkar" },
    tier: "cheap",
    rationale: "Free plan of 1,000 requests a month; no per-call USD cost",
  },
  {
    match: { provider: "simplefunctions" },
    tier: "cheap",
    rationale: "Public agent/world data API; no per-call USD compute cost",
  },
  {
    match: { provider: "polymarket" },
    tier: "cheap",
    rationale:
      "Gamma/Data/CLOB market-data + trading REST; the API call itself has " +
      "no USD compute cost (order settlement is on-chain, not an API charge)",
  },
  // Object storage: per-request billing is a small fraction of a cent (<< $0.01).
  {
    match: { provider: "s3" },
    tier: "cheap",
    rationale:
      "AWS S3 documented Standard requests and Express rename are sub-cent; DELETE is free. Exception to the priced-provider floor; feature charges override below.",
  },
  {
    match: { provider: "s3", method: "POST", dotPath: "objects.restore" },
    tier: "prohibitive",
    rationale: "Archive storage class and retrieval tier are not modeled",
  },
  {
    match: { provider: "s3", method: "POST", dotPath: "objects.selectContent" },
    tier: "prohibitive",
    rationale: "SELECT scanned and returned bytes are not modeled",
  },
  {
    match: {
      provider: "s3",
      method: "POST",
      dotPath: "objectLambda.writeGetObjectResponse",
    },
    tier: "prohibitive",
    rationale:
      "Object Lambda returned bytes and Lambda charges are not modeled",
  },
  {
    match: { provider: "s3", method: "GET", dotPath: "buckets.createSession" },
    tier: "prohibitive",
    rationale: "Express session has no independently pinned per-call rate",
  },
  {
    match: {
      provider: "s3",
      method: "POST",
      dotPath: "buckets.createMetadataConfiguration",
    },
    tier: "prohibitive",
    rationale: "S3 Metadata feature charges are not modeled",
  },
  {
    match: {
      provider: "s3",
      method: "POST",
      dotPath: "buckets.createMetadataTableConfiguration",
    },
    tier: "prohibitive",
    rationale: "S3 Metadata feature charges are not modeled",
  },
  {
    match: {
      provider: "s3",
      method: "PUT",
      dotPath: "buckets.updateMetadataInventoryTable",
    },
    tier: "prohibitive",
    rationale: "S3 Metadata feature charges are not modeled",
  },
  {
    match: {
      provider: "s3",
      method: "PUT",
      dotPath: "buckets.updateMetadataJournalTable",
    },
    tier: "prohibitive",
    rationale: "S3 Metadata feature charges are not modeled",
  },
  {
    match: { provider: "b2" },
    tier: "cheap",
    rationale:
      "Backblaze B2 S3-compatible request ops; per-request cost << $0.01",
  },
  {
    match: { provider: "dolthub" },
    tier: "cheap",
    rationale: "DoltHub SQL/database API; no per-call USD compute cost",
  },
  {
    match: { provider: "dropbox" },
    tier: "cheap",
    rationale: "Dropbox file/metadata operations; no per-call USD compute cost",
  },
  // Free file hosts and free social-posting APIs (no per-call USD charge).
  {
    match: { provider: "free-media-upload" },
    tier: "cheap",
    rationale: "Free file-hosting upload endpoints; no per-call USD cost",
  },
  {
    match: { provider: "telegram" },
    tier: "cheap",
    rationale: "Telegram Bot API; free, no per-call USD compute cost",
  },
  {
    match: { provider: "meta" },
    tier: "cheap",
    rationale:
      "Instagram Graph posting API; free, no per-call USD compute cost",
  },
  {
    match: { provider: "youtube" },
    tier: "cheap",
    rationale:
      "YouTube Data API v3; quota-limited but free (no USD compute cost)",
  },

  // ── expensive: metered token/unit cost, bounded per typical call ────────
  {
    match: { provider: "x" },
    tier: "expensive",
    rationale:
      "X bills writes per request and reads per returned resource; counts and URL-bearing posts can exceed the cheap threshold",
  },
  {
    match: { provider: "openai" },
    tier: "expensive",
    rationale:
      "Metered LLM/inference provider; per-call token cost bills real money",
  },
  {
    match: { provider: "anthropic" },
    tier: "expensive",
    rationale: "Metered LLM provider; per-call token cost bills real money",
  },
  {
    match: { provider: "xai" },
    tier: "expensive",
    rationale:
      "Metered LLM/inference provider; per-call token cost bills real money",
  },
  {
    match: { provider: "fireworks" },
    tier: "expensive",
    rationale:
      "Metered LLM/inference provider; per-call token cost bills real money",
  },
  {
    match: {
      provider: "alibaba",
      method: "POST",
      dotPath: "api.v1.services.aigc.videoGeneration.videoSynthesis",
    },
    tier: "prohibitive",
    rationale:
      "Video generation bills by duration and resolution on pay-as-you-go deployments or consumes plan credits on Token Plan",
  },
  {
    match: { provider: "agnes" },
    tier: "prohibitive",
    rationale:
      "Video generation billed per output second; a 5 s Agnes Video 3.0 " +
      "Preview clip lists at $0.40 and the cost depends on the request",
  },
  {
    match: { provider: "agnes", method: "GET", dotPath: "agnesapi" },
    tier: "expensive",
    rationale:
      "Free video task status query (billing row: free); a priced " +
      "provider is never cheap, so it sits below the prohibitive create",
  },
  {
    match: { provider: "bach" },
    tier: "prohibitive",
    rationale:
      "Video generation billed per second of output and reference video; a " +
      "5 s Bach 1.0 Pro clip lists at $0.60 at 1080p, the default, and the " +
      "cost depends on the request",
  },
  {
    match: {
      provider: "bach",
      method: "GET",
      dotPath: "api.vdr.video.v2.retrieve",
    },
    tier: "expensive",
    rationale:
      "Free video task status query (billing row: free); a priced " +
      "provider is never cheap, so it sits below the prohibitive create",
  },
  {
    match: {
      provider: "bach",
      method: "POST",
      dotPath: "api.vdr.batchUpload.commit",
    },
    tier: "expensive",
    rationale:
      "Free upload of reference media (billing row: free); a priced " +
      "provider is never cheap, so it sits below the prohibitive create",
  },
  {
    match: {
      provider: "bach",
      method: "GET",
      dotPath: "api.vdr.batchUpload.status",
    },
    tier: "expensive",
    rationale:
      "Free upload status query (billing row: free); a priced " +
      "provider is never cheap, so it sits below the prohibitive create",
  },
  {
    match: {
      provider: "firecrawl",
      method: "GET",
      dotPath: "v2.team.creditUsage",
    },
    tier: "cheap",
    rationale: "Free team credit balance read; charges no credits",
  },
  {
    match: { provider: "firecrawl", method: "POST", dotPath: "v2.scrape" },
    tier: "expensive",
    rationale:
      "Alexandria tools bill Firecrawl credits per call, up to 200 for a " +
      "100-job Hirebase page and 168 for a salary benchmark; a credit's USD " +
      "value depends on the plan",
  },
  {
    match: { provider: "flow2api" },
    tier: "prohibitive",
    rationale:
      "Self-hosted Google Flow media generation: video draws Google Flow " +
      "credits from the server's pooled account and every generation a " +
      "captcha solve; the cost depends on that account's plan and solver",
  },
  {
    match: { provider: "flow2api", method: "GET", dotPath: "v1.models" },
    tier: "cheap",
    rationale:
      "Free model catalog read built from the server's code; no Flow " +
      "account, captcha solve or credits",
  },
  {
    match: {
      provider: "flow2api",
      method: "GET",
      dotPath: "v1.models.aliases",
    },
    tier: "cheap",
    rationale:
      "Free read of the base model aliases built from the server's code; " +
      "no Flow account, captcha solve or credits",
  },
  {
    match: { provider: "flow2api", method: "GET", dotPath: "v1beta.models" },
    tier: "cheap",
    rationale:
      "Free Gemini-shaped model catalog read built from the server's code; " +
      "no Flow account, captcha solve or credits",
  },
  {
    match: {
      provider: "flow2api",
      method: "GET",
      dotPath: "v1beta.models.retrieve",
    },
    tier: "cheap",
    rationale:
      "Free read of one model from the catalog built from the server's " +
      "code; no Flow account, captcha solve or credits",
  },
  {
    match: { provider: "alibaba" },
    tier: "expensive",
    rationale:
      "Metered Qwen LLM provider; per-call token cost bills real money",
  },
  {
    match: { provider: "kimicoding" },
    tier: "expensive",
    rationale: "Metered LLM provider; per-call token cost bills real money",
  },
  {
    match: { provider: "zaicoding" },
    tier: "expensive",
    rationale:
      "Metered z.ai coding LLM provider; per-call token cost bills real money",
  },
  {
    match: { provider: "google" },
    tier: "expensive",
    rationale:
      "Metered Gemini generateContent; per-call token cost bills real money",
  },
  {
    match: { provider: "elevenlabs" },
    tier: "expensive",
    rationale:
      "Metered text-to-speech / audio provider; per-character billing bills " +
      "real money",
  },
  {
    match: { provider: "quo" },
    tier: "expensive",
    rationale:
      "Metered SMS provider; per-segment messaging charges bill real money",
  },
  {
    match: { provider: "machgen", method: "POST", dotPath: "api.v0.upload" },
    tier: "prohibitive",
    rationale:
      "Upload pricing is unconfirmed; a flat balance in one authorized probe is not an upstream free-rate guarantee.",
  },
  {
    match: { provider: "machgen" },
    tier: "expensive",
    rationale:
      "Per-second video generation priced per model by computeEstimate before the call; status, billing and asset reads, the free upscale quote and custom-LoRA management share the provider policy.",
  },

  {
    match: { provider: "fal", method: "POST", dotPath: "kling.v4.longImage" },
    tier: "expensive",
    rationale:
      "One long image costs up to $0.871 for a 2K long ecommerce page with three product references",
  },

  {
    match: {
      provider: "fal",
      method: "POST",
      dotPath: "microsoft.maiImage2p7.flash.textToImage",
    },
    tier: "expensive",
    rationale:
      "One image costs $0.01024 per 1,024 output tokens plus $1.75 per million input tokens, with a 4-megapixel image and 20,000-character prompt limit",
  },

  {
    match: {
      provider: "fal",
      method: "POST",
      dotPath: "microsoft.maiTranscribe2.speechToText",
    },
    tier: "expensive",
    rationale:
      "Speech-to-text lists at $0.10 per hour of input audio, billed per second up to 2 hours ($0.20 max)",
  },

  {
    match: {
      provider: "fal",
      method: "WS",
      dotPath: "microsoft.maiTranscribe2Streaming.realtime",
    },
    tier: "expensive",
    rationale:
      "Streaming speech-to-text WebSocket session lists at $0.00015 per second of session time (up to 3,600 s timeout, $0.54 max per session)",
  },

  {
    match: {
      provider: "fal",
      method: "POST",
      dotPath: "alibaba.qwenImage3p5.edit",
    },
    tier: "expensive",
    rationale:
      "Image editing lists at $0.008 per input image (1–10 images) plus $0.012 (<= 2,250,000 px) or $0.024 (> 2,250,000 px) per output image (1–6 outputs), up to $0.224 per call",
  },

  {
    match: {
      provider: "fal",
      method: "POST",
      dotPath: "alibaba.qwenImage3p5.textToImage",
    },
    tier: "expensive",
    rationale:
      "Text-to-image lists at $0.012 (<= 2,250,000 px) or $0.024 (> 2,250,000 px) per output image (1–6 outputs), up to $0.144 per call",
  },

  {
    match: {
      provider: "fal",
      method: "POST",
      dotPath: "bytedance.seedream.v5p5.textToImage",
    },
    tier: "expensive",
    rationale:
      "Generation costs $0.03 to $0.1185 per output image, up to $0.711 for six 4K images",
  },

  // ── prohibitive: media generation (dollars per call, request-dependent) ─
  {
    match: {
      provider: "fal",
      method: "POST",
      dotPath: "bytedance.seedream.v5p5.layerize",
    },
    tier: "prohibitive",
    rationale:
      "Layer decomposition bills $0.012 for the input image plus $0.03 to $0.0405 per returned image, up to $4.062 for 100 2K outputs",
  },
  {
    match: {
      provider: "fal",
      method: "POST",
      dotPath: "nanoBanana3.textToImage",
    },
    tier: "prohibitive",
    rationale:
      "Token-billed at $35.294/1M image output tokens (~$0.04 at 1K, ~$0.40 at 8K per image); up to four 8K images exceed $1.60 before thinking tokens",
  },
  {
    match: {
      provider: "fal",
      method: "POST",
      dotPath: "nanoBanana3.edit",
    },
    tier: "prohibitive",
    rationale:
      "Token-billed at $35.294/1M image output tokens (~$0.04 at 1K, ~$0.40 at 8K per image) plus $1.764/1M input image tokens; up to four 8K images exceed $1.60 before thinking tokens",
  },
  {
    match: {
      provider: "fal",
      method: "POST",
      dotPath: "nanoBanana3.upsample",
    },
    tier: "prohibitive",
    rationale:
      "Token-billed at $35.294/1M image output tokens (~$0.06 at 2K, ~$0.40 at 8K per image) plus $1.764/1M input image tokens; up to fourteen 8K upsamples exceed $5.60",
  },
  {
    match: {
      provider: "fal",
      method: "POST",
      dotPath: "nanoBanana3.segment",
    },
    tier: "prohibitive",
    rationale:
      "Token-billed at $35.294/1M image output tokens (~$0.04 at 1K, ~$0.40 at 8K per cutout) plus $1.764/1M input image tokens; up to ten 8K cutouts exceed $4.00 before thinking tokens",
  },
  {
    match: {
      provider: "fal",
      method: "POST",
      dotPath: "nanoBanana3.layerDecomposition",
    },
    tier: "prohibitive",
    rationale:
      "Token-billed at $35.294/1M image output tokens per layer (~$0.04 at 1K, ~$0.40 at 8K per layer) plus $1.764/1M input image tokens; six 8K layers exceed $2.40 before thinking tokens",
  },
  {
    match: {
      provider: "fal",
      method: "POST",
      dotPath: "nanoBanana3.svgLayering",
    },
    tier: "prohibitive",
    rationale:
      "Token-billed at $8.823/1M text+thinking output (the SVG markup) and $35.294/1M image output plus $1.764/1M input text+image tokens (up to 14 reference images); a 1K minimal-thinking call billed $0.0156, and high thinking or 4K/8K output is unrecorded",
  },
  {
    match: {
      provider: "fal",
      method: "POST",
      dotPath: "nanoBanana3.densePerception",
    },
    tier: "prohibitive",
    rationale:
      "Token-billed at $35.294/1M image output tokens per perception map (~$0.04 at 1K, ~$0.40 at 8K) plus $1.764/1M input image and $8.823/1M text+thinking tokens; a 1K minimal-thinking map billed $0.0492, and the default high thinking at 2K or 8K is unrecorded",
  },
  {
    match: {
      provider: "fal",
      method: "POST",
      dotPath: "nanoBanana3.videoToImage",
    },
    tier: "prohibitive",
    rationale:
      "Token-billed at $35.294/1M image output tokens (~$0.04 at 1K, ~$0.40 at 8K per image) plus $1.764/1M input video, image and text tokens; up to four 8K images exceed $1.60 before the video and thinking tokens, and a 1K minimal-thinking image from a 3 s clip billed $0.0489",
  },
  {
    match: {
      provider: "fal",
      method: "POST",
      dotPath: "kling.v4.imageToImage",
    },
    tier: "prohibitive",
    rationale:
      "A ten-image series at 8K costs $1.57 plus $0.003 per reference image or element",
  },
  {
    match: { provider: "fal", method: "POST", dotPath: "kling.v4.textToImage" },
    tier: "prohibitive",
    rationale: "A ten-image series at 8K costs $1.57",
  },
  {
    match: { provider: "fal" },
    tier: "prohibitive",
    rationale:
      "Media-generation marketplace (image/video/audio synthesis); per-call " +
      "cost is model-dependent and routinely exceeds $1",
  },
  {
    match: { provider: "kie" },
    tier: "prohibitive",
    rationale:
      "Media-generation provider (video/image/audio); per-unit cost is " +
      "request-dependent and routinely exceeds $1",
  },
  {
    match: { provider: "googleflow" },
    tier: "prohibitive",
    rationale:
      "Third-party proxy for Google Flow (Veo) video generation; per-call " +
      "media-generation cost is high and request-dependent",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.aceMusic.aceMusicV1",
    },
    tier: "expensive",
    rationale: "One song costs $0.15 regardless of length, lyrics or format",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.kwaivgi.klingImageV4p0.longImage",
    },
    tier: "expensive",
    rationale:
      "One long page costs $0.238–$0.871 including up to three input images",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.microsoft.maiImage2p7Flash.textToImage",
    },
    tier: "expensive",
    rationale: "One image costs $0.025 at 1K or $0.041 at 2K",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.bytedance.seedreamV5p5",
    },
    tier: "expensive",
    rationale:
      "One generated image lists at $0.020, $0.035 or $0.079 depending on resolution",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.bytedance.seedreamV5p5.layerDecomposition",
    },
    tier: "prohibitive",
    rationale:
      "Billing uses the requested image limit; 100 images at 2K plus the input photo list at $3.508",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.blackForestLabs.flux3p1Image.textToImage",
    },
    tier: "expensive",
    rationale:
      "One generated image lists at $0.015–$0.110 in fast mode or $0.030–$0.280 in quality mode across 1K–4K",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.blackForestLabs.flux3p1Image.edit",
    },
    tier: "expensive",
    rationale:
      "One edited image lists at $0.015–$0.110 in fast mode or $0.030–$0.280 in quality mode across 1K–4K",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.google.nanoBanana3.textToImage",
    },
    tier: "expensive",
    rationale:
      "One generated image lists at $0.040–$0.350 across 1K–8K, plus $0.015 for each enabled search ($0.380 max)",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.google.nanoBanana3.edit",
    },
    tier: "expensive",
    rationale:
      "One edited image lists at $0.040–$0.350 across 1K–8K, plus $0.002 per input image and $0.015 for each enabled search ($0.408 max with 14 images at 8K)",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.google.nanoBanana3.textToVector",
    },
    tier: "expensive",
    rationale:
      "One SVG lists at a flat $0.120, whatever the reference images or aspect ratio",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.google.nanoBanana3.layerDecomposition",
    },
    tier: "expensive",
    rationale:
      "Each requested layer (3–6, default 4) lists at $0.040 (1K), $0.060 (2K) or $0.120 (4K): $0.120–$0.720 per call",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.google.nanoBanana3.upscale",
    },
    tier: "expensive",
    rationale:
      "One upscaled image lists at $0.050 (2K, default), $0.120 (4K) or $0.350 (8K), whatever the output format",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.elevenlabs.elevenV4",
    },
    tier: "prohibitive",
    rationale:
      "Text-to-speech lists at $0.120 per 1,000 characters ($0.00012–$1.200 across the 1–10,000 characters WaveSpeed accepts)",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.elevenlabs.elevenV4Turbo",
    },
    tier: "expensive",
    rationale:
      "Text-to-speech lists at $0.060 per 1,000 characters ($0.00006–$0.600 across the 1–10,000 characters WaveSpeed accepts)",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.elevenlabs.music",
    },
    tier: "prohibitive",
    rationale:
      "Music generation lists at $0.010/s prorated by music_length_ms ($0.050 for 5 s, $0.100 default 10 s, up to $3.000 for 300 s)",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.elevenlabs.musicV2",
    },
    tier: "prohibitive",
    rationale:
      "Music generation lists at $0.750 per started minute of music_length_ms ($0.750 for 3-60 s, up to $7.500 for 600 s)",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.elevenlabs.scribeV3",
    },
    tier: "expensive",
    rationale:
      "Speech-to-text lists at $0.010/min ($0.012/min with keyterms), 10 s minimum ($0.001667/$0.002) and 60 min cap ($0.600/$0.720)",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.heygen.voice",
    },
    tier: "expensive",
    rationale:
      "Text-to-speech lists at $0.035 per 1,000 characters with a 1,000-character minimum ($0.035–$0.175 across 1–5,000 characters)",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.heygen.voice.turbo",
    },
    tier: "expensive",
    rationale:
      "Text-to-speech lists at $0.005 per 1,000 characters with a 1,000-character minimum ($0.005–$0.025 across 1–5,000 characters)",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.alibaba.qwenAudio4.tts",
    },
    tier: "expensive",
    rationale:
      "Text-to-speech lists at $0.035 per 1,000 billable characters ($0.000035–$0.700 across 1–20,000 characters, counting each Han character twice)",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.alibaba.qwenImage3p5.edit",
    },
    tier: "expensive",
    rationale:
      "One edited image lists at $0.012 (1k, default) or $0.024 (2k) plus $0.008 per input image ($0.020–$0.104 across 1–10 images)",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.alibaba.qwenImage3p5.textToImage",
    },
    tier: "expensive",
    rationale:
      "One generated image lists at $0.012 (1k, default) or $0.024 (2k)",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.meta.museImage2.textToImage",
    },
    tier: "expensive",
    rationale: "One paid image costs $0.01 at 1K or 2K in JPEG, PNG or WebP",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.murekaAi.murekaV9.generateBgm",
    },
    tier: "expensive",
    rationale:
      "Background-music generation lists at $0.07 per track ($0.07–$0.21 across number_of_songs 1–3; output_format and instrumental_id add nothing)",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.murekaAi.murekaV9.generateSong",
    },
    tier: "expensive",
    rationale:
      "Vocal song generation lists at $0.07 per song ($0.07–$0.21 across number_of_songs 1–3; prompt, output_format, and uploaded file IDs add nothing)",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.google.lyria3Pro.music",
    },
    tier: "expensive",
    rationale:
      "One music track lists at a flat $0.08 per run, whatever the prompt; the optional reference image adds nothing",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.google.lyria3p5.music",
    },
    tier: "expensive",
    rationale:
      "One song lists at a flat $0.10 per run, whatever the prompt; the optional reference image adds nothing",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.google.lyria4.music",
    },
    tier: "expensive",
    rationale:
      "One song lists at a flat $0.125 per run, whatever its length; the optional reference clip and WAV output add nothing",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.google.gemini3p8Flash.textToSpeech",
    },
    tier: "prohibitive",
    rationale:
      "Text-to-speech lists at $0.050 per 1,000 billable characters with a 1,000-character minimum ($0.050–$0.500 for one speaker); a dialogue of up to 100 turns bills every turn and can list above $1",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.murekaAi.murekaV9p5.generateBgm",
    },
    tier: "expensive",
    rationale:
      "One background-music track lists at a flat $0.225 per request, whatever the prompt or output_format",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.murekaAi.murekaV9p5.generateSong",
    },
    tier: "expensive",
    rationale:
      "One generated song lists at a flat $0.225 per request, whatever the lyrics, prompt, gender, output_format, or uploaded file IDs",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.murekaAi.murekaV9p5.promptToSong",
    },
    tier: "expensive",
    rationale:
      "One song generated from a prompt lists at a flat $0.75 per request, whatever the prompt, styles, output_format, or uploaded file IDs",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.murekaAi.murekaV9p6.generateBgm",
    },
    tier: "expensive",
    rationale:
      "One background-music track lists at a flat $0.225 per request, whatever the prompt, duration, or output_format",
  },
  {
    match: {
      provider: "wavespeed",
      method: "POST",
      dotPath: "api.v3.murekaAi.murekaV9p6.generateSong",
    },
    tier: "expensive",
    rationale:
      "One generated song lists at a flat $0.225 per request, whatever the lyrics, prompt, duration, gender, output_format, or uploaded file IDs",
  },
  {
    match: { provider: "wavespeed" },
    tier: "prohibitive",
    rationale:
      "Per-model media-generation marketplace; per-call cost depends on the " +
      "model and inputs and routinely exceeds $1. The prediction result " +
      "read shares the provider policy",
  },

  // ── exact prohibitive overrides inside otherwise-`expensive` providers ──
  {
    match: { provider: "x", method: "GET", dotPath: "v2.media.upload" },
    tier: "prohibitive",
    rationale:
      "X media upload needs a console rate; no public price class is published",
  },
  {
    match: {
      provider: "x",
      method: "POST",
      dotPath: "v2.media.upload.initialize",
    },
    tier: "prohibitive",
    rationale:
      "X media upload needs a console rate; no public price class is published",
  },
  {
    match: { provider: "x", method: "POST", dotPath: "v2.media.upload.append" },
    tier: "prohibitive",
    rationale:
      "X media upload needs a console rate; no public price class is published",
  },
  {
    match: {
      provider: "x",
      method: "POST",
      dotPath: "v2.media.upload.finalize",
    },
    tier: "prohibitive",
    rationale:
      "X media upload needs a console rate; no public price class is published",
  },
  // xAI image/video generation: these mirror the paid-endpoint registry and
  // incur direct media-generation cost, unlike xAI's metered text endpoints.
  {
    match: {
      provider: "xai",
      method: "POST",
      dotPath: "v1.images.generations",
    },
    tier: "prohibitive",
    rationale: "Image generation; direct media-generation cost per image",
  },
  {
    match: { provider: "xai", method: "POST", dotPath: "v1.images.edits" },
    tier: "prohibitive",
    rationale: "Image edit; direct media-generation cost per image",
  },
  {
    match: {
      provider: "xai",
      method: "POST",
      dotPath: "v1.videos.generations",
    },
    tier: "prohibitive",
    rationale: "Video generation; direct media-generation cost per video",
  },
  {
    match: {
      provider: "xai",
      method: "POST",
      dotPath: "v1.videos.generations.imageToVideo",
    },
    tier: "prohibitive",
    rationale:
      "Image-to-video generation; direct media-generation cost per video",
  },
  {
    match: { provider: "xai", method: "POST", dotPath: "v1.videos.edits" },
    tier: "prohibitive",
    rationale: "Video edit; direct media-generation cost per video",
  },
  {
    match: { provider: "xai", method: "POST", dotPath: "v1.videos.extensions" },
    tier: "prohibitive",
    rationale: "Video extension; direct media-generation cost per video",
  },
];

/** Specificity score: a more specific match (more fixed fields) wins. */
function policySpecificity(match: EndpointCostPolicyMatch): number {
  // dotPath is the strongest signal, then method. Provider alone scores 0.
  return (
    (match.dotPath !== undefined ? 2 : 0) + (match.method !== undefined ? 1 : 0)
  );
}

/**
 * Resolve the most-specific explicit cost policy for an endpoint.
 *
 * Returns `undefined` when no policy matches — meaning the endpoint has no
 * explicit classification and {@link classifyEndpoint} will fail closed to
 * `prohibitive`. The sync check uses this to detect endpoints that lack an
 * explicit tier.
 */
export function resolveEndpointCostPolicy(
  provider: string,
  method: string,
  dotPath: string
): EndpointCostPolicy | undefined {
  let best: EndpointCostPolicy | undefined;
  let bestScore = -1;
  for (const policy of ENDPOINT_COST_POLICIES) {
    const { match } = policy;
    if (match.provider !== provider) continue;
    if (match.method !== undefined && match.method !== method) continue;
    if (match.dotPath !== undefined && match.dotPath !== dotPath) continue;
    const score = policySpecificity(match);
    if (score > bestScore) {
      best = policy;
      bestScore = score;
    }
  }
  return best;
}

/**
 * Classify an endpoint into a cost tier.
 *
 * Total and fail-closed: any endpoint with no explicit policy — unlisted, or
 * belonging to a provider with no policy — is `prohibitive`, never
 * `cheap`/`expensive`.
 */
export function classifyEndpoint(
  provider: string,
  method: string,
  dotPath: string
): EndpointCostTier {
  const policy = resolveEndpointCostPolicy(provider, method, dotPath);
  return policy ? policy.tier : "prohibitive";
}

/**
 * Whether an endpoint carries an explicit cost policy (as opposed to falling
 * through to the fail-closed `prohibitive` default). The sync check requires
 * this to be `true` for every endpoint on the surface.
 */
export function isEndpointExplicitlyClassified(
  provider: string,
  method: string,
  dotPath: string
): boolean {
  return resolveEndpointCostPolicy(provider, method, dotPath) !== undefined;
}

/** Cost tiers an example runner must not execute without an explicit opt-in. */
export const GATED_COST_TIERS: readonly EndpointCostTier[] = [
  "expensive",
  "prohibitive",
];

/**
 * Whether an example for this endpoint may run by default (no opt-in required).
 *
 * Only `cheap` endpoints run by default. Expensive and prohibitive endpoints —
 * and any unlisted/unknown endpoint, which classifies as prohibitive — are
 * gated behind an explicit opt-in so example runners never incur real cost by
 * default.
 */
export function shouldRunEndpointByDefault(
  provider: string,
  method: string,
  dotPath: string
): boolean {
  return classifyEndpoint(provider, method, dotPath) === "cheap";
}
