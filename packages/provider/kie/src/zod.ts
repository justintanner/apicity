import { z } from "zod";
import type { PayGateConfig } from "./paygate";

// ---------------------------------------------------------------------------
// Enums / named union types
// ---------------------------------------------------------------------------

// kie's media catalogue is an *aggregator*: one `createTask` endpoint fronting
// ~50 ids drawn from a dozen unrelated vendors, each of which ships new ids on
// its own cadence. .claude/CLAUDE.md -> Code Conventions -> "Model-identifier
// enums stay open" therefore applies — but a single regex wide enough to span
// `kling-3.0/video`, `nano-banana-2`, `wan/2-7-r2v` and
// `elevenlabs/sound-effect-v2` at once degenerates toward `.*`, which is the
// precise failure that rule exists to prevent. So the hatch is one alias *per
// vendor family*, each anchored on that vendor's own prefix and unioned in
// separately below. `tests/unit/kie-zod.test.ts` pins the partition: every
// alias must match all of its own family's listed ids and none of the other
// catalogue entries.

// Kling ships two id shapes behind this endpoint: a versioned namespace
// (`kling-3.0/video`) and a bare namespace carrying the version inside the
// task segment (`kling/v3-turbo-text-to-video`). Both branches are written
// out. The `/` is load-bearing — `kling3.0/video` is a typo, not an
// unreleased model — and so is the lowercase-alphanumeric task grammar. A
// version may carry the literal `-preview` (`kling-4.5-preview/...`, four task
// ids in KIE's docs on 2026-12-27) and no other suffix, so
// `kling-4.5-previw/image-to-video` stays a typo.
const KieMediaKlingModelAliasSchema = z
  .string()
  .regex(
    /^kling(?:-\d+(?:\.\d+)*(?:-preview)?)?\/[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,
    "Expected a listed model or a kie Kling alias (e.g. kling-3.5/video)"
  );

// Kling Omni is versioned separately from the core Kling namespace:
// `kling-3.0-omni/text-to-video`. Keeping the literal `-omni` family segment
// separate avoids widening the existing Kling hatch to arbitrary suffixes on
// every Kling version while still admitting future Omni versions and tasks.
const KieMediaKlingOmniModelAliasSchema = z
  .string()
  .regex(
    /^kling-\d+(?:\.\d+)*-omni\/[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,
    "Expected a listed model or a kie Kling Omni alias (e.g. kling-3.5-omni/text-to-video)"
  );

// Grok Imagine also ships two shapes: the slash-namespaced task form
// (`grok-imagine/upscale`) and a dashed product id
// (`grok-imagine-video-1-5-preview`). Both are spelled out. The `imagine`
// segment is what keeps this alias off kie's *other* Grok surface — the
// text-only `grok-4-5` of KieGrokResponsesRequestSchema is a different family
// and must not become a valid media model.
const KieMediaGrokImagineModelAliasSchema = z
  .string()
  .regex(
    /^grok-imagine(?:\/|-)[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,
    "Expected a listed model or a kie Grok Imagine alias (e.g. grok-imagine/text-to-audio)"
  );

// Nano Banana is a flat dashed family: the `nano-banana-` prefix plus one or
// more variant segments, which may be a tier (`pro`) or a version (`2`). The
// trailing segment is load-bearing: without it the bare family name
// `nano-banana` would parse, and the underscored `nano_banana_2` — a
// plausible transcription of the same product — is not an id kie accepts.
const KieMediaNanoBananaModelAliasSchema = z
  .string()
  .regex(
    /^nano-banana-[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Expected a listed model or a kie Nano Banana alias (e.g. nano-banana-3)"
  );

// kie's GPT Image ids are `gpt-image`, a `/` or `-` separator, a version
// whose parts are joined by `.` or `-` (`1.5`, `2`, `2-5`), then optional
// lowercase variant segments (`flare`, `sunburst`), then a required
// `-text-to-image` or `-image-to-image` task suffix. Since 2.6 a `/` may
// separate the version from the first variant segment instead of a `-`
// (`gpt-image-2-6/sunburst-text-to-image`).
// The suffix is anchored because the family ships variant segments: without
// the anchor, `gpt-image-2-5-flare` (version plus one segment) would read as a
// model. The anchor also keeps truncations and kie's unrelated `gpt-5-5`
// responses id off this field.
const KieMediaGptImageModelAliasSchema = z
  .string()
  .regex(
    /^gpt-image(?:\/|-)\d+(?:[.-]\d+)*(?:\/[a-z][a-z0-9]*)?(?:-[a-z][a-z0-9]*)*-(?:text|image)-to-image$/,
    "Expected a listed model or a kie GPT Image alias (e.g. gpt-image-3-text-to-image)"
  );

// Seedream is namespaced, version-first, then tier and task segments:
// `seedream/<version>-<tier>-<task>`. Requiring the leading digit after the
// slash is what separates it from ByteDance's other line in this catalogue —
// `bytedance/seedance-2` is one character away and a different family. kie
// writes a minor version with a dot (`seedream/4.5-edit`) or, from 5.5, a dash
// (`seedream/5-5-image-to-image`); a version segment is digits only, so
// `seedream/5-pro-*` still reads as version 5 and the `pro` tier.
const KieMediaSeedreamModelAliasSchema = z
  .string()
  .regex(
    /^seedream\/\d+(?:[.-]\d+)*(?:-[a-z][a-z0-9]*)+$/,
    "Expected a listed model or a kie Seedream alias (e.g. seedream/6-pro-text-to-image)"
  );

// kie's versioned Qwen media ids put the major version in the namespace itself
// (`qwen2/image-edit`), so the version is required before the `/`. Version
// segments are dot- or dash-joined (`qwen2.5/image-edit`,
// `qwen2-1/text-to-image`), matching kie's dashed version spelling on wan and
// kling. That is a different grammar from Alibaba's first-party
// `qwen-image-2.0` / `qwen-image-edit` ids, which name a different product
// line and must not cross over. Unversioned `qwen/*` ids (text-to-image,
// image-edit, image-to-image) are deliberate enum-only catalogue entries —
// the alias is not widened to accept them (operator ruling ac-ly4x9j /
// ac-7hi3xx).
const KieMediaQwenModelAliasSchema = z
  .string()
  .regex(
    /^qwen\d+(?:[.-]\d+)*\/[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,
    "Expected a listed model or a kie Qwen alias (e.g. qwen2-1/image-to-image)"
  );

// Seedance is versioned with optional size/speed variants under ByteDance's
// namespace: `bytedance/seedance-<version>[-<variant>]`. The alias is anchored
// on the `seedance` product, not on the bare `bytedance/` namespace: a
// wildcard product segment there would silently accept every future ByteDance
// line, which is the catch-all this file is avoiding.
const KieMediaSeedanceModelAliasSchema = z
  .string()
  .regex(
    /^bytedance\/seedance-\d+(?:\.\d+)*(?:-[a-z][a-z0-9]*)*$/,
    "Expected a listed model or a kie Seedance alias (e.g. bytedance/seedance-3)"
  );

// kie writes Wan versions with dashes inside a namespace
// (`wan/2-7-image-to-video`), where Alibaba's first-party ids for the same
// upstream model family use dots and no namespace (`wan2.7-i2v`). The `/` and
// the dashed version are therefore both load-bearing here, and this alias is
// deliberately not a reuse of alibaba's AlibabaWanModelAliasSchema.
const KieMediaWanModelAliasSchema = z
  .string()
  .regex(
    /^wan\/\d+(?:-\d+)*-[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,
    "Expected a listed model or a kie Wan alias (e.g. wan/2-8-image-to-video)"
  );

// HappyHorse ships the same task set under a bare namespace and under a
// dash-versioned one (`happyhorse/text-to-video`,
// `happyhorse-1-1/text-to-video`), so the version group is optional and both
// branches are written out. A namespace on its own (`happyhorse-1-1`) is not
// a model id.
const KieMediaHappyHorseModelAliasSchema = z
  .string()
  .regex(
    /^happyhorse(?:-\d+(?:-\d+)*)?\/[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,
    "Expected a listed model or a kie HappyHorse alias (e.g. happyhorse-2-0/text-to-video)"
  );

// kie exposes ElevenLabs as a namespace of dash-joined task ids
// (`elevenlabs/text-to-speech-turbo-2-5`), with the model version trailing the
// task rather than leading it. That is a different grammar from ElevenLabs'
// own underscored `eleven_flash_v3` ids — which the @apicity/elevenlabs
// provider validates — so an ElevenLabs-native id is a foreign family here and
// stays rejected.
const KieMediaElevenLabsModelAliasSchema = z
  .string()
  .regex(
    /^elevenlabs\/[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,
    "Expected a listed model or a kie ElevenLabs alias (e.g. elevenlabs/text-to-speech-flash-v3)"
  );

// kie namespaces PixVerse by dashed product version, then the task slug:
// `pixverse-v6/text-to-video`. The `-v` prefix on the version is what
// separates a real id from the bare product name — `pixverse/…` and
// `pixverse6/…` are typos, not future releases — and the task segment is
// required because `pixverse-v6` alone names the family, not a model. A
// lowercase tier may follow the version (`pixverse-v6-max/text-to-video`);
// it is letters only, so `pixverse-v6-5/…` stays a typo of `pixverse-v6.5`.
const KieMediaPixverseModelAliasSchema = z
  .string()
  .regex(
    /^pixverse-v\d+(?:\.\d+)*(?:-[a-z]+)?\/[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,
    "Expected a listed model or a kie PixVerse alias (e.g. pixverse-v8/text-to-video)"
  );

// The catalogue itself, in upstream's order — not regrouped by family, since
// reordering would read as renames in review and the alias comments above
// already state each family's membership.
//
// Singleton / fixed-product ids that stay enum-only with no alias hatch:
// `omnihuman-1-5` plus its two sub-tasks (`omnihuman-1-5/human-identification`,
// `omnihuman-1-5/subject-detection`), `volcengine/video-to-video-lip-sync`,
// `gemini-omni-video` and `omnihuman-2-0`. Omnihuman's sub-tasks are
// path-suffixed siblings of a fixed product slug, not a versioned family
// grammar — nothing here distinguishes `omnihuman-<major>-<minor>` from a
// product name, so any regex would be a guess that either rejects the real
// next release or widens into the wildcard this file exists to avoid. They
// gain an alias only if kie ships a grammar that can be justified; until then
// each new id from those vendors is an explicit enum addition. `omnihuman-2-0`
// is one: it shares 1.5's dashed version spelling but neither its request
// contract nor its sub-tasks.
//
// Vidu Q4 stays enum-only: documented operations do not establish a version grammar.
// MiniMax H3 also stays enum-only across its video and image task variants.
// The approved surface is exactly these H3 ids: neither the video task slugs
// nor the MiniMax H3 Image ones (`minimax-h3/text-to-image`,
// `minimax-h3/image-edit`) establish a version grammar or authorize arbitrary
// future task slugs.
//
// Google market ids (`google/gemini-*-tts`, `google/imagen4*`,
// `google/nano-banana*`, `google/gemini-omni-flash-1-1`,
// `google/gemini-omni-flash-1-2`) stay enum-only. The five imagen/nano-banana
// ids, the two TTS models and the Gemini Omni Flash models do not establish a
// safe open `google/…` alias grammar — the product segments (imagen4,
// nano-banana, gemini-*-tts) are not a versioned family that would justify an
// open hatch. Gemini Omni Flash 1.1 and 1.2 do share a version spelling, but
// 1.2 rewrote the request contract (integer duration, plain video_list URLs,
// no audio_ids), so a `google/gemini-omni-flash-*` hatch would admit ids whose
// contract no schema here describes; each release is added explicitly.
// Topaz likewise stays enum-only: `topaz/image-upscale` and
// `topaz/video-upscale` are the only two ids kie documents for the vendor, and
// the task segment (`image-upscale` / `video-upscale`) is not a versioned
// grammar that would justify an open alias hatch.
// KIE's own `kie/image-upscale`, the first `kie/` market id, is enum-only too:
// one id is not a grammar, so no pattern could tell a future `kie/…` tool from
// a typo of this one.
// KIE's `video/upscale`, its video upscaler and the first `video/` market id,
// is enum-only for the same reason: one id is not a grammar.
// Unversioned Qwen v1 (`qwen/text-to-image`, `qwen/image-edit`,
// `qwen/image-to-image`) is also enum-only: the Qwen alias requires a digit
// before `/` for `qwen2/*` (and future versioned) ids, and was deliberately
// not widened (ac-ly4x9j).
//
// `infinitalk/from-audio` and `z-image` are single-sample vendors — each is the
// only id kie documents for its product — so both stay enum-only with no alias
// hatch until a second family member ships (zod.ts:155-166 convention).
//
// Ideogram likewise stays enum-only: the six documented task slugs
// (`character`, `character-edit`, `character-remix`, `v3-edit`, `v3-remix`,
// `v3-text-to-image`) are discrete product surfaces, not a versioned grammar
// that would justify an open `ideogram/…` alias hatch.
export const KIE_MEDIA_MODELS = [
  "kling-3.0/video",
  "kling-3.0/motion-control",
  "kling/v3-turbo-image-to-video",
  "kling/v3-turbo-text-to-video",
  // Documented Kling createTask models (alias-accepted; catalogue for guards
  // + modelInputSchemas). Docs under https://docs.kie.ai/market/kling/.
  "kling-2.6/image-to-video",
  "kling-2.6/motion-control",
  "kling-2.6/text-to-video",
  "kling/ai-avatar-pro",
  "kling/ai-avatar-standard",
  "kling/v2-1-master-image-to-video",
  "kling/v2-1-master-text-to-video",
  "kling/v2-1-pro",
  "kling/v2-1-standard",
  "kling/v2-5-turbo-image-to-video-pro",
  "kling/v2-5-turbo-text-to-video-pro",
  // Kling O3 / Kling 3.0 Omni. Docs under
  // https://docs.kie.ai/market/kling/.
  "kling-3.0-omni/text-to-video",
  "kling-3.0-omni/image-to-video",
  "kling-3.0-omni/reference-to-video",
  "kling-3.0-omni/transformation",
  // Kling 4.0. Docs under https://docs.kie.ai/market/kling/.
  "kling-4.0/reference-to-video",
  "kling-4.0/keyframe-to-video",
  // Kling 4.0 Flash: 720p-only. The Kling alias already reads the id.
  "kling-4.0/flash-keyframe-to-video",
  "kling-4.0/flash-reference-to-video",
  // Kling 4.5 Preview. Docs under https://docs.kie.ai/market/kling/.
  "kling-4.5-preview/text-to-video",
  "kling-4.5-preview/image-to-video",
  "kling-4.5-preview/reference-to-video",
  // Kling 4.0 Image (ac-i4vebc). KIE spells this id with a dashed version
  // (`kling-4-0/image`), unlike the dotted `kling-4.0/...` video ids, so it is
  // enum-only: widening the Kling alias to dashed versions would also admit
  // typos such as `kling-3-0/video`.
  "kling-4-0/image",
  "kling-4-0/long-image",
  "grok-imagine/text-to-image",
  "grok-imagine/image-to-image",
  "grok-imagine/text-to-video",
  "grok-imagine/image-to-video",
  "grok-imagine-video-1-5-preview",
  "nano-banana-pro",
  "nano-banana-2",
  "nano-banana-2-1",
  "nano-banana-3",
  "nano-banana-3-layer-decomposition",
  "nano-banana-3-upscale",
  "nano-banana-3-segment",
  "nano-banana-2-lite",
  "gpt-image/1.5-image-to-image",
  "gpt-image/1.5-text-to-image",
  "gpt-image-2-image-to-image",
  "gpt-image-2-text-to-image",
  "gpt-image-2-5-flare-image-to-image",
  "gpt-image-2-5-flare-text-to-image",
  "gpt-image-2-5-sunburst-image-to-image",
  "gpt-image-2-5-sunburst-text-to-image",
  // GPT Image 2.6. Docs under https://docs.kie.ai/market/gpt/.
  "gpt-image-2-6/sunburst-text-to-image",
  "gpt-image-2-6/sunburst-image-to-image",
  "gpt-image-2-6/flare-text-to-image",
  "gpt-image-2-6/flare-image-to-image",
  "gpt-image-2-6/economy-text-to-image",
  "gpt-image-2-6/economy-image-to-image",
  "seedream/5-lite-image-to-image",
  "seedream/5-lite-text-to-image",
  "seedream/5-pro-image-to-image",
  "seedream/5-pro-text-to-image",
  "seedream/5-flash-text-to-image",
  "seedream/5-flash-image-to-image",
  "seedream/5-pro-layer-decomposition",
  "seedream/5-flash-layer-decomposition",
  // Seedream 5.5 (kie dashes the minor version). Docs under
  // https://docs.kie.ai/market/seedream/.
  "seedream/5-5-image-to-image",
  "seedream/5-5-text-to-image",
  "seedream/5-5-layer-decomposition",
  "seedream/4.5-text-to-image",
  "seedream/4.5-edit",
  "grok-imagine/extend",
  "grok-imagine/upscale",
  "grok-imagine-image-2-0/text-to-image",
  "grok-imagine-image-2-0/segment-map",
  "grok-imagine-image-2-0/image-edit",
  "grok-imagine-image-2-0/segment-edit",
  "qwen2/text-to-image",
  "qwen2/image-edit",
  // Qwen Image 2.1 — dashed-version namespace sibling of qwen2. Docs under
  // https://docs.kie.ai/market/qwen2-1/.
  "qwen2-1/text-to-image",
  "qwen2-1/image-to-image",
  "qwen3/text-to-image",
  "qwen3/image-to-image",
  "qwen3/pro-text-to-image",
  "qwen3/pro-image-to-image",
  "qwen/text-to-image",
  "qwen/image-edit",
  "qwen/image-to-image",
  "bytedance/seedance-2-fast",
  "bytedance/seedance-2",
  "bytedance/seedance-2-5",
  "bytedance/seedance-2-5-draft",
  "bytedance/seedance-2-5-flash",
  "bytedance/seedance-2-6",
  "bytedance/seedance-2-6-flash",
  "bytedance/seedance-2-mini",
  // ByteDance non-Seedance createTask models — enum-only (Seedance alias is
  // product-anchored; seedream, v1-* and seed-audio-* ids do not match it).
  "bytedance/seedream",
  "bytedance/seedream-v4-edit",
  "bytedance/seedream-v4-text-to-image",
  "bytedance/v1-lite-image-to-video",
  "bytedance/v1-lite-text-to-video",
  "bytedance/v1-pro-fast-image-to-video",
  "bytedance/v1-pro-image-to-video",
  "bytedance/v1-pro-text-to-video",
  // Docs: https://docs.kie.ai/market/bytedance/seed-audio-1-5-text-to-audio
  "bytedance/seed-audio-1-5-text-to-audio",
  "wan/3-0-video",
  "wan/3-0-video-prime",
  "wan/2-7-image-to-video",
  "wan/2-7-text-to-video",
  "wan/2-7-r2v",
  "wan/2-7-videoedit",
  "wan/2-7-image",
  "wan/2-7-image-pro",
  // Documented WAN 2.2/2.5 createTask models (alias-accepted; catalogue for
  // guards + modelInputSchemas). Docs under https://docs.kie.ai/market/wan/.
  "wan/2-2-a14b-image-to-video-turbo",
  "wan/2-2-a14b-speech-to-video-turbo",
  "wan/2-2-a14b-text-to-video-turbo",
  "wan/2-2-animate-move",
  "wan/2-2-animate-replace",
  "wan/2-5-image-to-video",
  "wan/2-5-text-to-video",
  // Documented Wan 2.6 createTask models (alias-accepted; catalogue for
  // guards + modelInputSchemas). Docs under https://docs.kie.ai/market/wan/.
  "wan/2-6-flash-image-to-video",
  "wan/2-6-flash-video-to-video",
  "wan/2-6-image-to-video",
  "wan/2-6-text-to-video",
  "wan/2-6-video-to-video",
  "happyhorse/text-to-video",
  "happyhorse/image-to-video",
  "happyhorse/reference-to-video",
  "happyhorse/video-edit",
  "happyhorse-1-1/text-to-video",
  "happyhorse-1-1/image-to-video",
  "happyhorse-1-1/reference-to-video",
  "omnihuman-1-5",
  // Omnihuman sub-tasks — enum-only siblings of the bare product id (no alias).
  "omnihuman-1-5/human-identification",
  "omnihuman-1-5/subject-detection",
  // OmniHuman 2.0. Docs: https://docs.kie.ai/market/omnihuman-2-0
  "omnihuman-2-0",
  "volcengine/video-to-video-lip-sync",
  "gemini-omni-video",
  "elevenlabs/audio-isolation",
  "elevenlabs/text-to-dialogue-v3",
  "elevenlabs/text-to-speech-multilingual-v2",
  "elevenlabs/text-to-speech-turbo-2-5",
  // Docs: https://docs.kie.ai/market/elevenlabs/text-to-speech-v4
  "elevenlabs/text-to-speech-v4",
  // Docs: https://docs.kie.ai/market/elevenlabs/text-to-speech-v4-turbo
  "elevenlabs/text-to-speech-v4-turbo",
  "elevenlabs/sound-effect-v2",
  // Suno music on createTask. Docs: https://docs.kie.ai/suno-api/generate-music
  "ai-music-api/generate",
  // Suno speech on createTask. Docs: https://docs.kie.ai/suno-api/generate-speech
  "ai-music-api/speech",
  // Recraft image utilities — singleton vendor ids (no alias hatch yet).
  "recraft/crisp-upscale",
  "recraft/remove-background",
  "pixverse-v6/text-to-video",
  "pixverse-v6/image-to-video",
  "pixverse-v6/transition",
  "pixverse-v6/extend",
  "pixverse-v6/reference-to-video",
  // PixVerse V6 Max. Docs under https://docs.kie.ai/market/pixverse/.
  "pixverse-v6-max/text-to-video",
  "pixverse-v6-max/image-to-video",
  // PixVerse V7. Docs under https://docs.kie.ai/market/pixverse/.
  "pixverse-v7/text-to-video",
  "pixverse-v7/image-to-video",
  "pixverse-v7/reference-to-video",
  "minimax-h3/text-to-video",
  "minimax-h3/image-to-video",
  "minimax-h3/reference-to-video",
  // MiniMax H3 Image. Docs under https://docs.kie.ai/market/minimax-h3/.
  "minimax-h3/text-to-image",
  "minimax-h3/image-edit",
  "google/gemini-2-5-pro-tts",
  "google/gemini-3-1-flash-tts",
  "google/gemini-3-8-flash-tts",
  "google/gemini-3-8-flash-lite-tts",
  // Gemini Omni Flash 1.1 and 1.2 — google/ namespaced, enum-only (no alias).
  "google/gemini-omni-flash-1-1",
  "google/gemini-omni-flash-1-2",
  "google/gemini-omni-flash-1-2-extend",
  // Google Imagen 4 + namespaced Nano Banana — enum-only (no google/ alias).
  "google/imagen4",
  "google/imagen4-fast",
  "google/imagen4-ultra",
  "google/nano-banana",
  "google/nano-banana-edit",
  "topaz/image-upscale",
  "topaz/video-upscale",
  // KIE's own image upscaler — enum-only (one id, no `kie/` alias). Docs under
  // https://docs.kie.ai/market/kie/.
  "kie/image-upscale",
  // KIE's own video upscaler — enum-only (one id, no `video/` alias). Docs:
  // https://docs.kie.ai/market/kie/video-upscale.
  "video/upscale",
  // Singleton vendor ids (no alias hatch yet).
  "infinitalk/from-audio",
  "z-image",
  // Flux-2 image models — enum-only vendor (no alias hatch; task segment is
  // not a version grammar). Doc path uses `flux2`; model ids use `flux-2/…`.
  "flux-2/flex-image-to-image",
  "flux-2/flex-text-to-image",
  "flux-2/pro-image-to-image",
  "flux-2/pro-text-to-image",
  "flux-3/klein-text-to-image",
  "flux-3/klein-edit-image",
  // Ideogram — enum-only vendor (no alias hatch).
  "ideogram/character",
  "ideogram/character-edit",
  "ideogram/character-remix",
  "ideogram/v3-edit",
  "ideogram/v3-remix",
  "ideogram/v3-text-to-image",
  // Hailuo video models — enum-only vendor (task + tier segments are not a
  // version grammar). Six documented market models; no alias hatch.
  "hailuo/02-image-to-video-pro",
  "hailuo/02-image-to-video-standard",
  "hailuo/02-text-to-video-pro",
  "hailuo/02-text-to-video-standard",
  "hailuo/2-3-image-to-video-pro",
  "hailuo/2-3-image-to-video-standard",
  // Vidu Q4 — explicit operations, no family alias.
  "vidu-q4/image-to-video",
  "vidu-q4/reference-to-video",
  // LTX 2.5 (Lightricks) — enum-only vendor (no alias hatch). Docs under
  // https://docs.kie.ai/market/ltx/.
  "ltx/2-5-fast-text-to-video",
  "ltx/2-5-fast-image-to-video",
  "ltx/2-5-fast-audio-to-video",
  "ltx/2-5-pro-text-to-video",
  "ltx/2-5-pro-image-to-video",
  // HappyWan — enum-only vendor (two fixed products, no version grammar; the
  // Wan alias needs a dashed version after `wan/`). Docs under
  // https://docs.kie.ai/market/happywan/.
  "happywan/video",
  "happywan/video-prime",
  // Muse (Meta) — enum-only vendor, one image id and one video id. Docs under
  // https://docs.kie.ai/market/muse/.
  "muse/image-2-0",
  "muse/video-2-0",
  // MAGI-2 (Sand.ai) — enum-only vendor (one version, no alias grammar). Docs
  // under https://docs.kie.ai/market/magi-2/.
  "magi-2/image-to-video",
  "magi-2/reference-to-video",
  // LongCat (Meituan) — enum-only vendor (single-sample vendor; no alias hatch).
  // Docs: https://docs.kie.ai/market/longcat/avatar-1-6
  "longcat/avatar-1-6",
  // NVIDIA — enum-only vendor (single-sample vendor; no alias hatch).
  // Docs: https://docs.kie.ai/market/nvidia/nemotron-3-5-transcribe
  "nvidia/nemotron-3-5-transcribe",
] as const;

export const KieMediaModelSchema = z
  .enum(KIE_MEDIA_MODELS)
  .or(KieMediaKlingModelAliasSchema)
  .or(KieMediaKlingOmniModelAliasSchema)
  .or(KieMediaGrokImagineModelAliasSchema)
  .or(KieMediaNanoBananaModelAliasSchema)
  .or(KieMediaGptImageModelAliasSchema)
  .or(KieMediaSeedreamModelAliasSchema)
  .or(KieMediaQwenModelAliasSchema)
  .or(KieMediaSeedanceModelAliasSchema)
  .or(KieMediaWanModelAliasSchema)
  .or(KieMediaHappyHorseModelAliasSchema)
  .or(KieMediaElevenLabsModelAliasSchema)
  .or(KieMediaPixverseModelAliasSchema);

export const MediaTypeSchema = z.enum([
  "image",
  "video",
  "audio",
  "transcription",
]);

export const GeminiOmniAudioVoiceIds = [
  "achernar",
  "achird",
  "algenib",
  "algieba",
  "alnilam",
  "aoede",
  "autonoe",
  "callirrhoe",
  "charon",
  "despina",
  "enceladus",
  "erinome",
  "fenrir",
  "gacrux",
  "iapetus",
  "kore",
  "laomedeia",
  "leda",
  "orus",
  "puck",
  "pulcherrima",
  "rasalgethi",
  "sadachbia",
  "sadaltager",
  "schedar",
  "sulafat",
  "umbriel",
  "vindemiatrix",
  "zephyr",
  "zubenelgenubi",
] as const;

export const GeminiOmniAudioVoiceIdSchema = z.enum(GeminiOmniAudioVoiceIds);

// Google Gemini TTS market models use PascalCase voice display names (Zephyr,
// Fenrir, …), which is a different surface from the lowercase
// GeminiOmniAudioVoiceIds used by gemini-omni-audio create.
export const GoogleGeminiTtsVoiceNames = [
  "Achernar",
  "Achird",
  "Algenib",
  "Algieba",
  "Alnilam",
  "Aoede",
  "Autonoe",
  "Callirrhoe",
  "Charon",
  "Despina",
  "Enceladus",
  "Erinome",
  "Fenrir",
  "Gacrux",
  "Iapetus",
  "Kore",
  "Laomedeia",
  "Leda",
  "Orus",
  "Puck",
  "Pulcherrima",
  "Rasalgethi",
  "Sadachbia",
  "Sadaltager",
  "Schedar",
  "Sulafat",
  "Umbriel",
  "Vindemiatrix",
  "Zephyr",
  "Zubenelgenubi",
] as const;

export const GoogleGeminiTtsVoiceNameSchema = z.enum(GoogleGeminiTtsVoiceNames);

export const GoogleGeminiTtsAccentSchema = z.enum([
  "Neutral",
  "American (Gen)",
  "American (Valley)",
  "American (South)",
  "British (RP)",
  "British (Brixton)",
  "Transatlantic",
  "Australian",
]);

export const GoogleGeminiTtsStyleSchema = z.enum([
  "Vocal Smile",
  "Newscaster",
  "Whisper",
  "Empathetic",
  "Promo/Hype",
  "Deadpan",
]);

export const GoogleGeminiTtsPaceSchema = z.enum([
  "Natural",
  "Rapid Fire",
  "The Drift",
  "Staccato",
]);

// Upstream requires 「Speaker N」 (e.g. "Speaker 1"). Digits are unrestricted
// so multi-speaker casts beyond 9 remain valid. Implemented as refine (not
// .regex) so the pattern does not appear in JSON Schema as a numeric-string
// candidate for the numeric-input compatibility audit.
export const GoogleGeminiTtsSpeakerIdSchema = z
  .string()
  .refine((value) => /^Speaker \d+$/.test(value), {
    message: 'Expected a speaker id in "Speaker N" format (e.g. "Speaker 1")',
  });

export const GoogleGeminiTtsTemperatureContract = {
  minimum: 0,
  maximum: 2,
  default: 1,
} as const;

export const GoogleGeminiTtsDialogueTextMaxLength = 10000;

export const KieGeminiRoleSchema = z.enum(["user", "model"]);

export const KieGeminiThinkingLevelSchema = z.enum(["low", "high"]);

export const KieGeminiInlineDataSchema = z.object({
  mime_type: z.string().min(1),
  data: z.string().min(1),
});

export const KieGeminiFileDataSchema = z.object({
  mime_type: z.string().min(1),
  file_uri: z.string().min(1),
});

export const KieGeminiPartSchema = z
  .object({
    text: z.string().optional(),
    inline_data: KieGeminiInlineDataSchema.optional(),
    file_data: KieGeminiFileDataSchema.optional(),
  })
  .strict()
  .refine(
    (part) =>
      part.text !== undefined ||
      part.inline_data !== undefined ||
      part.file_data !== undefined,
    {
      message: "parts entries must include text, inline_data, or file_data",
    }
  );

export const KieGeminiContentSchema = z.object({
  role: KieGeminiRoleSchema,
  parts: z.array(KieGeminiPartSchema).min(1),
});

export const KieGeminiFunctionParametersSchema = z
  .object({
    type: z.string().optional(),
    properties: z.record(z.string(), z.unknown()).optional(),
    required: z.array(z.string()).optional(),
  })
  .passthrough();

export const KieGeminiFunctionDeclarationSchema = z
  .object({
    name: z.string().min(1),
    description: z.string().optional(),
    parameters: KieGeminiFunctionParametersSchema.optional(),
  })
  .passthrough();

export const KieGeminiGoogleSearchSchema = z.object({}).strict();

export const KieGeminiGoogleSearchToolSchema = z
  .object({
    googleSearch: KieGeminiGoogleSearchSchema,
  })
  .strict();

export const KieGeminiFunctionDeclarationsToolSchema = z
  .object({
    functionDeclarations: z.array(KieGeminiFunctionDeclarationSchema).min(1),
  })
  .strict();

export const KieGeminiToolSchema = z
  .object({
    googleSearch: KieGeminiGoogleSearchSchema.optional(),
    functionDeclarations: z
      .array(KieGeminiFunctionDeclarationSchema)
      .min(1)
      .optional(),
  })
  .strict()
  .refine(
    (tool) =>
      tool.googleSearch !== undefined ||
      tool.functionDeclarations !== undefined,
    {
      message:
        "tools entries must include googleSearch or functionDeclarations",
    }
  );

export const KieGeminiThinkingConfigSchema = z
  .object({
    includeThoughts: z.boolean().optional(),
    thinkingLevel: KieGeminiThinkingLevelSchema.optional(),
  })
  .strict();

export const KieGeminiGenerationConfigSchema = z
  .object({
    temperature: z.number().optional(),
    topP: z.number().optional(),
    topK: z.number().optional(),
    candidateCount: z.number().int().positive().optional(),
    maxOutputTokens: z.number().int().positive().optional(),
    stopSequences: z.array(z.string()).optional(),
    thinkingConfig: KieGeminiThinkingConfigSchema.optional(),
  })
  .passthrough();

// Docs: https://docs.kie.ai/market/gemini/gemini-3-6-flash
export const KieGemini36FlashStreamGenerateContentRequestSchema = z
  .object({
    stream: z.boolean().default(true),
    contents: z.array(KieGeminiContentSchema).min(1),
    tools: z.array(KieGeminiToolSchema).optional(),
    generationConfig: KieGeminiGenerationConfigSchema.optional(),
  })
  .passthrough();

// Docs: https://docs.kie.ai/market/gemini/gemini-3-7-flash
export const KieGemini37FlashStreamGenerateContentRequestSchema = z
  .object({
    stream: z.boolean().default(true),
    contents: z.array(KieGeminiContentSchema).min(1),
    tools: z.array(KieGeminiToolSchema).optional(),
    generationConfig: KieGeminiGenerationConfigSchema.optional(),
  })
  .passthrough();

// Docs: https://docs.kie.ai/market/gemini/gemini-3-8-flash
export const KieGemini38FlashStreamGenerateContentRequestSchema = z
  .object({
    stream: z.boolean().default(true),
    contents: z.array(KieGeminiContentSchema).min(1),
    tools: z.array(KieGeminiToolSchema).optional(),
    generationConfig: KieGeminiGenerationConfigSchema.optional(),
  })
  .passthrough();

// Gemini 4 Neon thinks at four documented levels, two more than the 3.x Flash
// routes: `low`, `medium`, `high` (the default) and `xhigh`. KIE's docs
// (read 2026-12-13) say `minimal` is ignored and that `temperature`, `topP`
// and `topK` have no effect on Gemini 4; the shared generation fields stay
// accepted so a request built for the Flash routes still parses.
export const KieGemini4NeonThinkingLevelSchema = z.enum([
  "low",
  "medium",
  "high",
  "xhigh",
]);

export const KieGemini4NeonThinkingConfigSchema = z
  .object({
    includeThoughts: z.boolean().optional(),
    thinkingLevel: KieGemini4NeonThinkingLevelSchema.optional(),
  })
  .strict();

export const KieGemini4NeonGenerationConfigSchema =
  KieGeminiGenerationConfigSchema.extend({
    thinkingConfig: KieGemini4NeonThinkingConfigSchema.optional(),
  });

// Docs: https://docs.kie.ai/market/gemini/gemini-4-neon
export const KieGemini4NeonStreamGenerateContentRequestSchema = z
  .object({
    stream: z.boolean().default(true),
    contents: z.array(KieGeminiContentSchema).min(1),
    tools: z.array(KieGeminiToolSchema).optional(),
    generationConfig: KieGemini4NeonGenerationConfigSchema.optional(),
  })
  .passthrough();

export const KieGemini31ProMessageRoleSchema = z.enum([
  "developer",
  "system",
  "user",
  "assistant",
  "tool",
]);

export const KieGemini31ProContentItemTypeSchema = z.enum([
  "text",
  "image_url",
]);

export const KieGemini31ProReasoningEffortSchema = z.enum(["low", "high"]);

export const KieGemini31ProToolTypeSchema = z.enum(["function"]);

export const KieGemini31ProToolFunctionNameSchema = z.enum(["googleSearch"]);

export const KieGemini31ProTextContentItemSchema = z
  .object({
    type: z.literal("text"),
    text: z.string(),
  })
  .strict();

export const KieGemini31ProMediaContentItemSchema = z
  .object({
    type: z.literal("image_url"),
    image_url: z.object({ url: z.string().url() }).strict(),
  })
  .strict();

export const KieGemini31ProContentItemSchema = z.discriminatedUnion("type", [
  KieGemini31ProTextContentItemSchema,
  KieGemini31ProMediaContentItemSchema,
]);

// A message's content is a non-empty string or the documented parts array.
// KIE's gpt-5-2 proxy (same OpenAI-compatible family) answered the parts
// array with an empty completion on 2026-10-01; the live test sends a string.
export const KieGemini31ProMessageSchema = z
  .object({
    role: KieGemini31ProMessageRoleSchema,
    content: z.union([
      z.string().min(1),
      z.array(KieGemini31ProContentItemSchema).min(1),
    ]),
  })
  .passthrough();

export const KieGemini31ProToolFunctionParametersSchema = z
  .object({
    type: z.literal("object"),
    properties: z.record(z.string(), z.unknown()).optional(),
    required: z.array(z.string()).optional(),
  })
  .passthrough();

export const KieGemini31ProToolFunctionSchema = z
  .object({
    name: KieGemini31ProToolFunctionNameSchema,
    description: z.string().optional(),
    parameters: KieGemini31ProToolFunctionParametersSchema.optional(),
  })
  .passthrough();

export const KieGemini31ProToolSchema = z
  .object({
    type: KieGemini31ProToolTypeSchema,
    function: KieGemini31ProToolFunctionSchema,
  })
  .strict();

// Docs: https://docs.kie.ai/market/gemini/gemini-3-1-pro (2026-10-15)
// No `model` field; `stream` and `include_thoughts` default to false,
// while `reasoning_effort` defaults to "high".
export const KieGemini31ProChatCompletionsRequestSchema = z
  .object({
    messages: z.array(KieGemini31ProMessageSchema).min(1),
    stream: z.boolean().default(false),
    tools: z.array(KieGemini31ProToolSchema).min(0).optional(),
    include_thoughts: z.boolean().default(false),
    reasoning_effort: KieGemini31ProReasoningEffortSchema.default("high"),
  })
  .passthrough();

export type KieGemini31ProMessageRole = z.infer<
  typeof KieGemini31ProMessageRoleSchema
>;
export type KieGemini31ProContentItemType = z.infer<
  typeof KieGemini31ProContentItemTypeSchema
>;
export type KieGemini31ProReasoningEffort = z.infer<
  typeof KieGemini31ProReasoningEffortSchema
>;
export type KieGemini31ProToolType = z.infer<
  typeof KieGemini31ProToolTypeSchema
>;
export type KieGemini31ProToolFunctionName = z.infer<
  typeof KieGemini31ProToolFunctionNameSchema
>;
export type KieGemini31ProTextContentItem = z.infer<
  typeof KieGemini31ProTextContentItemSchema
>;
export type KieGemini31ProMediaContentItem = z.infer<
  typeof KieGemini31ProMediaContentItemSchema
>;
export type KieGemini31ProContentItem = z.infer<
  typeof KieGemini31ProContentItemSchema
>;
export type KieGemini31ProMessage = z.infer<typeof KieGemini31ProMessageSchema>;
export type KieGemini31ProToolFunctionParameters = z.infer<
  typeof KieGemini31ProToolFunctionParametersSchema
>;
export type KieGemini31ProToolFunction = z.infer<
  typeof KieGemini31ProToolFunctionSchema
>;
export type KieGemini31ProTool = z.infer<typeof KieGemini31ProToolSchema>;
export type KieGemini31ProChatCompletionsRequest = z.input<
  typeof KieGemini31ProChatCompletionsRequestSchema
>;
export type KieGemini31ProChatCompletionsRequestInput =
  KieGemini31ProChatCompletionsRequest;
export type KieGemini31ProChatCompletionsParsedRequest = z.output<
  typeof KieGemini31ProChatCompletionsRequestSchema
>;

// GPT 5.2 OpenAI-compatible chat completions
// Docs: https://docs.kie.ai/market/chat/gpt-5-2
// The swept catalog document declares exactly messages, tools and
// reasoning_effort: no model, stream or max-token field. A message's content
// is a non-empty string or the documented parts array: the proxy answered the
// parts array with an empty completion when measured on 2026-10-01.
export const KieGpt52MessageRoleSchema = z.enum([
  "developer",
  "system",
  "user",
  "assistant",
  "tool",
]);

export const KieGpt52ContentItemTypeSchema = z.enum(["text", "image_url"]);

export const KieGpt52ReasoningEffortSchema = z.enum(["low", "high"]);

export const KieGpt52ToolTypeSchema = z.enum(["function"]);

export const KieGpt52ToolFunctionNameSchema = z.enum(["web_search"]);

export const KieGpt52TextContentItemSchema = z
  .object({
    type: z.literal("text"),
    text: z.string(),
  })
  .strict();

export const KieGpt52MediaContentItemSchema = z
  .object({
    type: z.literal("image_url"),
    image_url: z.object({ url: z.string().url() }).strict(),
  })
  .strict();

export const KieGpt52ContentItemSchema = z.discriminatedUnion("type", [
  KieGpt52TextContentItemSchema,
  KieGpt52MediaContentItemSchema,
]);

export const KieGpt52MessageSchema = z
  .object({
    role: KieGpt52MessageRoleSchema,
    content: z.union([
      z.string().min(1),
      z.array(KieGpt52ContentItemSchema).min(1),
    ]),
  })
  .passthrough();

export const KieGpt52ToolFunctionParametersSchema = z
  .object({
    type: z.literal("object"),
    properties: z.record(z.string(), z.unknown()).optional(),
    required: z.array(z.string()).optional(),
  })
  .passthrough();

export const KieGpt52ToolFunctionSchema = z
  .object({
    name: KieGpt52ToolFunctionNameSchema,
    description: z.string().optional(),
    parameters: KieGpt52ToolFunctionParametersSchema.optional(),
  })
  .passthrough();

export const KieGpt52ToolSchema = z
  .object({
    type: KieGpt52ToolTypeSchema,
    function: KieGpt52ToolFunctionSchema,
  })
  .strict();

export const KieGpt52ChatCompletionsRequestSchema = z
  .object({
    messages: z.array(KieGpt52MessageSchema).min(1),
    tools: z.array(KieGpt52ToolSchema).min(0).optional(),
    reasoning_effort: KieGpt52ReasoningEffortSchema.default("high"),
  })
  .passthrough();

export type KieGpt52MessageRole = z.infer<typeof KieGpt52MessageRoleSchema>;
export type KieGpt52ContentItemType = z.infer<
  typeof KieGpt52ContentItemTypeSchema
>;
export type KieGpt52ReasoningEffort = z.infer<
  typeof KieGpt52ReasoningEffortSchema
>;
export type KieGpt52ToolType = z.infer<typeof KieGpt52ToolTypeSchema>;
export type KieGpt52ToolFunctionName = z.infer<
  typeof KieGpt52ToolFunctionNameSchema
>;
export type KieGpt52TextContentItem = z.infer<
  typeof KieGpt52TextContentItemSchema
>;
export type KieGpt52MediaContentItem = z.infer<
  typeof KieGpt52MediaContentItemSchema
>;
export type KieGpt52ContentItem = z.infer<typeof KieGpt52ContentItemSchema>;
export type KieGpt52Message = z.infer<typeof KieGpt52MessageSchema>;
export type KieGpt52ToolFunctionParameters = z.infer<
  typeof KieGpt52ToolFunctionParametersSchema
>;
export type KieGpt52ToolFunction = z.infer<typeof KieGpt52ToolFunctionSchema>;
export type KieGpt52Tool = z.infer<typeof KieGpt52ToolSchema>;
export type KieGpt52ChatCompletionsRequest = z.input<
  typeof KieGpt52ChatCompletionsRequestSchema
>;
export type KieGpt52ChatCompletionsRequestInput =
  KieGpt52ChatCompletionsRequest;
export type KieGpt52ChatCompletionsParsedRequest = z.output<
  typeof KieGpt52ChatCompletionsRequestSchema
>;

// Gemini 3.6 Flash OpenAI-compatible chat completions
// Docs: https://docs.kie.ai/market/gemini/gemini-3-6-flash-openai
export const KieGemini36FlashOpenaiMessageRoleSchema = z.enum([
  "developer",
  "system",
  "user",
  "assistant",
  "tool",
]);

export const KieGemini36FlashOpenaiContentItemTypeSchema = z.enum([
  "text",
  "image_url",
]);

export const KieGemini36FlashOpenaiReasoningEffortSchema = z.enum([
  "low",
  "high",
]);

export const KieGemini36FlashOpenaiToolTypeSchema = z.enum(["function"]);

export const KieGemini36FlashOpenaiTextContentItemSchema = z
  .object({
    type: z.literal("text"),
    text: z.string(),
  })
  .strict();

export const KieGemini36FlashOpenaiMediaContentItemSchema = z
  .object({
    type: z.literal("image_url"),
    image_url: z.object({ url: z.string().url() }).strict(),
  })
  .strict();

export const KieGemini36FlashOpenaiContentItemSchema = z.discriminatedUnion(
  "type",
  [
    KieGemini36FlashOpenaiTextContentItemSchema,
    KieGemini36FlashOpenaiMediaContentItemSchema,
  ]
);

export const KieGemini36FlashOpenaiMessageSchema = z
  .object({
    role: KieGemini36FlashOpenaiMessageRoleSchema,
    content: z.array(KieGemini36FlashOpenaiContentItemSchema).min(1),
  })
  .passthrough();

export const KieGemini36FlashOpenaiToolFunctionParametersSchema = z
  .object({
    type: z.literal("object"),
    properties: z.record(z.string(), z.unknown()).optional(),
    required: z.array(z.string()).optional(),
  })
  .passthrough();

// googleSearch or custom function declarations (mutually exclusive upstream).
export const KieGemini36FlashOpenaiToolFunctionSchema = z
  .object({
    name: z.string().min(1),
    description: z.string().optional(),
    parameters: KieGemini36FlashOpenaiToolFunctionParametersSchema.optional(),
  })
  .passthrough();

export const KieGemini36FlashOpenaiToolSchema = z
  .object({
    type: KieGemini36FlashOpenaiToolTypeSchema,
    function: KieGemini36FlashOpenaiToolFunctionSchema,
  })
  .strict();

export const KieGemini36FlashOpenaiResponseFormatSchema = z
  .object({
    type: z.string().optional(),
    json_schema: z.record(z.string(), z.unknown()).optional(),
    properties: z.record(z.string(), z.unknown()).optional(),
  })
  .passthrough();

// Docs: https://docs.kie.ai/market/gemini/gemini-3-6-flash-openai (2026-10-15)
// No `model` field; `stream` defaults to false. `include_thoughts` and
// `reasoning_effort` have examples but no declared defaults.
export const KieGemini36FlashOpenaiChatCompletionsRequestSchema = z
  .object({
    messages: z.array(KieGemini36FlashOpenaiMessageSchema).min(1),
    stream: z.boolean().default(false),
    tools: z.array(KieGemini36FlashOpenaiToolSchema).min(0).optional(),
    include_thoughts: z.boolean().optional(),
    reasoning_effort: KieGemini36FlashOpenaiReasoningEffortSchema.optional(),
    response_format: KieGemini36FlashOpenaiResponseFormatSchema.optional(),
  })
  .passthrough();

export type KieGemini36FlashOpenaiMessageRole = z.infer<
  typeof KieGemini36FlashOpenaiMessageRoleSchema
>;
export type KieGemini36FlashOpenaiContentItemType = z.infer<
  typeof KieGemini36FlashOpenaiContentItemTypeSchema
>;
export type KieGemini36FlashOpenaiReasoningEffort = z.infer<
  typeof KieGemini36FlashOpenaiReasoningEffortSchema
>;
export type KieGemini36FlashOpenaiToolType = z.infer<
  typeof KieGemini36FlashOpenaiToolTypeSchema
>;
export type KieGemini36FlashOpenaiTextContentItem = z.infer<
  typeof KieGemini36FlashOpenaiTextContentItemSchema
>;
export type KieGemini36FlashOpenaiMediaContentItem = z.infer<
  typeof KieGemini36FlashOpenaiMediaContentItemSchema
>;
export type KieGemini36FlashOpenaiContentItem = z.infer<
  typeof KieGemini36FlashOpenaiContentItemSchema
>;
export type KieGemini36FlashOpenaiMessage = z.infer<
  typeof KieGemini36FlashOpenaiMessageSchema
>;
export type KieGemini36FlashOpenaiToolFunctionParameters = z.infer<
  typeof KieGemini36FlashOpenaiToolFunctionParametersSchema
>;
export type KieGemini36FlashOpenaiToolFunction = z.infer<
  typeof KieGemini36FlashOpenaiToolFunctionSchema
>;
export type KieGemini36FlashOpenaiTool = z.infer<
  typeof KieGemini36FlashOpenaiToolSchema
>;
export type KieGemini36FlashOpenaiResponseFormat = z.infer<
  typeof KieGemini36FlashOpenaiResponseFormatSchema
>;
export type KieGemini36FlashOpenaiChatCompletionsRequest = z.input<
  typeof KieGemini36FlashOpenaiChatCompletionsRequestSchema
>;
export type KieGemini36FlashOpenaiChatCompletionsRequestInput =
  KieGemini36FlashOpenaiChatCompletionsRequest;
export type KieGemini36FlashOpenaiChatCompletionsParsedRequest = z.output<
  typeof KieGemini36FlashOpenaiChatCompletionsRequestSchema
>;

// Gemini 3.7 Flash OpenAI-compatible chat completions
// Docs: https://docs.kie.ai/market/gemini/gemini-3-7-flash-openai
export const KieGemini37FlashOpenaiMessageRoleSchema = z.enum([
  "developer",
  "system",
  "user",
  "assistant",
  "tool",
]);

export const KieGemini37FlashOpenaiContentItemTypeSchema = z.enum([
  "text",
  "image_url",
]);

export const KieGemini37FlashOpenaiReasoningEffortSchema = z.enum([
  "low",
  "high",
]);

export const KieGemini37FlashOpenaiToolTypeSchema = z.enum(["function"]);

export const KieGemini37FlashOpenaiTextContentItemSchema = z
  .object({
    type: z.literal("text"),
    text: z.string(),
  })
  .strict();

// Images, video, audio, and PDFs all travel as `image_url`; only `url` changes.
export const KieGemini37FlashOpenaiMediaContentItemSchema = z
  .object({
    type: z.literal("image_url"),
    image_url: z.object({ url: z.string().url() }).strict(),
  })
  .strict();

export const KieGemini37FlashOpenaiContentItemSchema = z.discriminatedUnion(
  "type",
  [
    KieGemini37FlashOpenaiTextContentItemSchema,
    KieGemini37FlashOpenaiMediaContentItemSchema,
  ]
);

export const KieGemini37FlashOpenaiMessageSchema = z
  .object({
    role: KieGemini37FlashOpenaiMessageRoleSchema,
    content: z.array(KieGemini37FlashOpenaiContentItemSchema).min(1),
  })
  .passthrough();

export const KieGemini37FlashOpenaiToolFunctionParametersSchema = z
  .object({
    type: z.literal("object"),
    properties: z.record(z.string(), z.unknown()).optional(),
    required: z.array(z.string()).optional(),
  })
  .passthrough();

// googleSearch or custom function declarations (mutually exclusive upstream).
export const KieGemini37FlashOpenaiToolFunctionSchema = z
  .object({
    name: z.string().min(1),
    description: z.string().optional(),
    parameters: KieGemini37FlashOpenaiToolFunctionParametersSchema.optional(),
  })
  .passthrough();

export const KieGemini37FlashOpenaiToolSchema = z
  .object({
    type: KieGemini37FlashOpenaiToolTypeSchema,
    function: KieGemini37FlashOpenaiToolFunctionSchema,
  })
  .strict();

export const KieGemini37FlashOpenaiResponseFormatSchema = z
  .object({
    type: z.string().optional(),
    json_schema: z.record(z.string(), z.unknown()).optional(),
    properties: z.record(z.string(), z.unknown()).optional(),
  })
  .passthrough();

// Docs: https://docs.kie.ai/market/gemini/gemini-3-7-flash-openai (2026-10-15)
// No `model` field; `stream` defaults to false. `include_thoughts` and
// `reasoning_effort` have examples but no declared defaults.
export const KieGemini37FlashOpenaiChatCompletionsRequestSchema = z
  .object({
    messages: z.array(KieGemini37FlashOpenaiMessageSchema).min(1),
    stream: z.boolean().default(false),
    tools: z.array(KieGemini37FlashOpenaiToolSchema).min(0).optional(),
    include_thoughts: z.boolean().optional(),
    reasoning_effort: KieGemini37FlashOpenaiReasoningEffortSchema.optional(),
    response_format: KieGemini37FlashOpenaiResponseFormatSchema.optional(),
  })
  .passthrough();

export type KieGemini37FlashOpenaiMessageRole = z.infer<
  typeof KieGemini37FlashOpenaiMessageRoleSchema
>;
export type KieGemini37FlashOpenaiContentItemType = z.infer<
  typeof KieGemini37FlashOpenaiContentItemTypeSchema
>;
export type KieGemini37FlashOpenaiReasoningEffort = z.infer<
  typeof KieGemini37FlashOpenaiReasoningEffortSchema
>;
export type KieGemini37FlashOpenaiToolType = z.infer<
  typeof KieGemini37FlashOpenaiToolTypeSchema
>;
export type KieGemini37FlashOpenaiTextContentItem = z.infer<
  typeof KieGemini37FlashOpenaiTextContentItemSchema
>;
export type KieGemini37FlashOpenaiMediaContentItem = z.infer<
  typeof KieGemini37FlashOpenaiMediaContentItemSchema
>;
export type KieGemini37FlashOpenaiContentItem = z.infer<
  typeof KieGemini37FlashOpenaiContentItemSchema
>;
export type KieGemini37FlashOpenaiMessage = z.infer<
  typeof KieGemini37FlashOpenaiMessageSchema
>;
export type KieGemini37FlashOpenaiToolFunctionParameters = z.infer<
  typeof KieGemini37FlashOpenaiToolFunctionParametersSchema
>;
export type KieGemini37FlashOpenaiToolFunction = z.infer<
  typeof KieGemini37FlashOpenaiToolFunctionSchema
>;
export type KieGemini37FlashOpenaiTool = z.infer<
  typeof KieGemini37FlashOpenaiToolSchema
>;
export type KieGemini37FlashOpenaiResponseFormat = z.infer<
  typeof KieGemini37FlashOpenaiResponseFormatSchema
>;
export type KieGemini37FlashOpenaiChatCompletionsRequest = z.input<
  typeof KieGemini37FlashOpenaiChatCompletionsRequestSchema
>;
export type KieGemini37FlashOpenaiChatCompletionsRequestInput =
  KieGemini37FlashOpenaiChatCompletionsRequest;
export type KieGemini37FlashOpenaiChatCompletionsParsedRequest = z.output<
  typeof KieGemini37FlashOpenaiChatCompletionsRequestSchema
>;

// Gemini 3.8 Flash OpenAI-compatible chat completions
// Docs: https://docs.kie.ai/market/gemini/gemini-3-8-flash-openai
export const KieGemini38FlashOpenaiMessageRoleSchema = z.enum([
  "developer",
  "system",
  "user",
  "assistant",
  "tool",
]);

export const KieGemini38FlashOpenaiContentItemTypeSchema = z.enum([
  "text",
  "image_url",
]);

export const KieGemini38FlashOpenaiReasoningEffortSchema = z.enum([
  "low",
  "high",
]);

export const KieGemini38FlashOpenaiToolTypeSchema = z.enum(["function"]);

export const KieGemini38FlashOpenaiTextContentItemSchema = z
  .object({
    type: z.literal("text"),
    text: z.string(),
  })
  .strict();

// Images, video, audio, and PDFs all travel as `image_url`; only `url` changes.
export const KieGemini38FlashOpenaiMediaContentItemSchema = z
  .object({
    type: z.literal("image_url"),
    image_url: z.object({ url: z.string().url() }).strict(),
  })
  .strict();

export const KieGemini38FlashOpenaiContentItemSchema = z.discriminatedUnion(
  "type",
  [
    KieGemini38FlashOpenaiTextContentItemSchema,
    KieGemini38FlashOpenaiMediaContentItemSchema,
  ]
);

export const KieGemini38FlashOpenaiMessageSchema = z
  .object({
    role: KieGemini38FlashOpenaiMessageRoleSchema,
    content: z.array(KieGemini38FlashOpenaiContentItemSchema).min(1),
  })
  .passthrough();

export const KieGemini38FlashOpenaiToolFunctionParametersSchema = z
  .object({
    type: z.literal("object"),
    properties: z.record(z.string(), z.unknown()).optional(),
    required: z.array(z.string()).optional(),
  })
  .passthrough();

// googleSearch or custom function declarations (mutually exclusive upstream).
export const KieGemini38FlashOpenaiToolFunctionSchema = z
  .object({
    name: z.string().min(1),
    description: z.string().optional(),
    parameters: KieGemini38FlashOpenaiToolFunctionParametersSchema.optional(),
  })
  .passthrough();

export const KieGemini38FlashOpenaiToolSchema = z
  .object({
    type: KieGemini38FlashOpenaiToolTypeSchema,
    function: KieGemini38FlashOpenaiToolFunctionSchema,
  })
  .strict();

export const KieGemini38FlashOpenaiResponseFormatSchema = z
  .object({
    type: z.string().optional(),
    json_schema: z.record(z.string(), z.unknown()).optional(),
    properties: z.record(z.string(), z.unknown()).optional(),
  })
  .passthrough();

// Docs: https://docs.kie.ai/market/gemini/gemini-3-8-flash-openai (2026-10-15)
// No `model` field; `stream` defaults to false. `include_thoughts` and
// `reasoning_effort` have examples but no declared defaults.
export const KieGemini38FlashOpenaiChatCompletionsRequestSchema = z
  .object({
    messages: z.array(KieGemini38FlashOpenaiMessageSchema).min(1),
    stream: z.boolean().default(false),
    tools: z.array(KieGemini38FlashOpenaiToolSchema).min(0).optional(),
    include_thoughts: z.boolean().optional(),
    reasoning_effort: KieGemini38FlashOpenaiReasoningEffortSchema.optional(),
    response_format: KieGemini38FlashOpenaiResponseFormatSchema.optional(),
  })
  .passthrough();

export type KieGemini38FlashOpenaiMessageRole = z.infer<
  typeof KieGemini38FlashOpenaiMessageRoleSchema
>;
export type KieGemini38FlashOpenaiContentItemType = z.infer<
  typeof KieGemini38FlashOpenaiContentItemTypeSchema
>;
export type KieGemini38FlashOpenaiReasoningEffort = z.infer<
  typeof KieGemini38FlashOpenaiReasoningEffortSchema
>;
export type KieGemini38FlashOpenaiToolType = z.infer<
  typeof KieGemini38FlashOpenaiToolTypeSchema
>;
export type KieGemini38FlashOpenaiTextContentItem = z.infer<
  typeof KieGemini38FlashOpenaiTextContentItemSchema
>;
export type KieGemini38FlashOpenaiMediaContentItem = z.infer<
  typeof KieGemini38FlashOpenaiMediaContentItemSchema
>;
export type KieGemini38FlashOpenaiContentItem = z.infer<
  typeof KieGemini38FlashOpenaiContentItemSchema
>;
export type KieGemini38FlashOpenaiMessage = z.infer<
  typeof KieGemini38FlashOpenaiMessageSchema
>;
export type KieGemini38FlashOpenaiToolFunctionParameters = z.infer<
  typeof KieGemini38FlashOpenaiToolFunctionParametersSchema
>;
export type KieGemini38FlashOpenaiToolFunction = z.infer<
  typeof KieGemini38FlashOpenaiToolFunctionSchema
>;
export type KieGemini38FlashOpenaiTool = z.infer<
  typeof KieGemini38FlashOpenaiToolSchema
>;
export type KieGemini38FlashOpenaiResponseFormat = z.infer<
  typeof KieGemini38FlashOpenaiResponseFormatSchema
>;
export type KieGemini38FlashOpenaiChatCompletionsRequest = z.input<
  typeof KieGemini38FlashOpenaiChatCompletionsRequestSchema
>;
export type KieGemini38FlashOpenaiChatCompletionsRequestInput =
  KieGemini38FlashOpenaiChatCompletionsRequest;
export type KieGemini38FlashOpenaiChatCompletionsParsedRequest = z.output<
  typeof KieGemini38FlashOpenaiChatCompletionsRequestSchema
>;

// Gemini 4 Argon OpenAI-compatible chat completions
// Docs: https://docs.kie.ai/market/gemini/gemini-4-argon-openai
export const KieGemini4ArgonOpenaiMessageRoleSchema = z.enum([
  "developer",
  "system",
  "user",
  "assistant",
  "tool",
]);

export const KieGemini4ArgonOpenaiContentItemTypeSchema = z.enum([
  "text",
  "image_url",
]);

export const KieGemini4ArgonOpenaiReasoningEffortSchema = z.enum([
  "low",
  "high",
]);

export const KieGemini4ArgonOpenaiToolTypeSchema = z.enum(["function"]);

export const KieGemini4ArgonOpenaiTextContentItemSchema = z
  .object({
    type: z.literal("text"),
    text: z.string(),
  })
  .strict();

// Images, video, audio, and PDFs all travel as `image_url`; only `url` changes.
export const KieGemini4ArgonOpenaiMediaContentItemSchema = z
  .object({
    type: z.literal("image_url"),
    image_url: z.object({ url: z.string().url() }).strict(),
  })
  .strict();

export const KieGemini4ArgonOpenaiContentItemSchema = z.discriminatedUnion(
  "type",
  [
    KieGemini4ArgonOpenaiTextContentItemSchema,
    KieGemini4ArgonOpenaiMediaContentItemSchema,
  ]
);

export const KieGemini4ArgonOpenaiMessageSchema = z
  .object({
    role: KieGemini4ArgonOpenaiMessageRoleSchema,
    content: z.array(KieGemini4ArgonOpenaiContentItemSchema).min(1),
  })
  .passthrough();

export const KieGemini4ArgonOpenaiToolFunctionParametersSchema = z
  .object({
    type: z.literal("object"),
    properties: z.record(z.string(), z.unknown()).optional(),
    required: z.array(z.string()).optional(),
  })
  .passthrough();

// googleSearch or custom function declarations (mutually exclusive upstream).
export const KieGemini4ArgonOpenaiToolFunctionSchema = z
  .object({
    name: z.string().min(1),
    description: z.string().optional(),
    parameters: KieGemini4ArgonOpenaiToolFunctionParametersSchema.optional(),
  })
  .passthrough();

export const KieGemini4ArgonOpenaiToolSchema = z
  .object({
    type: KieGemini4ArgonOpenaiToolTypeSchema,
    function: KieGemini4ArgonOpenaiToolFunctionSchema,
  })
  .strict();

export const KieGemini4ArgonOpenaiResponseFormatSchema = z
  .object({
    type: z.string().optional(),
    json_schema: z.record(z.string(), z.unknown()).optional(),
    properties: z.record(z.string(), z.unknown()).optional(),
  })
  .passthrough();

// The docs declare no `model` field and default `stream` to false; they show
// `include_thoughts` and `reasoning_effort` examples but declare no default.
export const KieGemini4ArgonOpenaiChatCompletionsRequestSchema = z
  .object({
    messages: z.array(KieGemini4ArgonOpenaiMessageSchema).min(1),
    stream: z.boolean().default(false),
    tools: z.array(KieGemini4ArgonOpenaiToolSchema).min(0).optional(),
    include_thoughts: z.boolean().optional(),
    reasoning_effort: KieGemini4ArgonOpenaiReasoningEffortSchema.optional(),
    response_format: KieGemini4ArgonOpenaiResponseFormatSchema.optional(),
  })
  .passthrough();

export type KieGemini4ArgonOpenaiMessageRole = z.infer<
  typeof KieGemini4ArgonOpenaiMessageRoleSchema
>;
export type KieGemini4ArgonOpenaiContentItemType = z.infer<
  typeof KieGemini4ArgonOpenaiContentItemTypeSchema
>;
export type KieGemini4ArgonOpenaiReasoningEffort = z.infer<
  typeof KieGemini4ArgonOpenaiReasoningEffortSchema
>;
export type KieGemini4ArgonOpenaiToolType = z.infer<
  typeof KieGemini4ArgonOpenaiToolTypeSchema
>;
export type KieGemini4ArgonOpenaiTextContentItem = z.infer<
  typeof KieGemini4ArgonOpenaiTextContentItemSchema
>;
export type KieGemini4ArgonOpenaiMediaContentItem = z.infer<
  typeof KieGemini4ArgonOpenaiMediaContentItemSchema
>;
export type KieGemini4ArgonOpenaiContentItem = z.infer<
  typeof KieGemini4ArgonOpenaiContentItemSchema
>;
export type KieGemini4ArgonOpenaiMessage = z.infer<
  typeof KieGemini4ArgonOpenaiMessageSchema
>;
export type KieGemini4ArgonOpenaiToolFunctionParameters = z.infer<
  typeof KieGemini4ArgonOpenaiToolFunctionParametersSchema
>;
export type KieGemini4ArgonOpenaiToolFunction = z.infer<
  typeof KieGemini4ArgonOpenaiToolFunctionSchema
>;
export type KieGemini4ArgonOpenaiTool = z.infer<
  typeof KieGemini4ArgonOpenaiToolSchema
>;
export type KieGemini4ArgonOpenaiResponseFormat = z.infer<
  typeof KieGemini4ArgonOpenaiResponseFormatSchema
>;
export type KieGemini4ArgonOpenaiChatCompletionsRequest = z.input<
  typeof KieGemini4ArgonOpenaiChatCompletionsRequestSchema
>;
export type KieGemini4ArgonOpenaiChatCompletionsRequestInput =
  KieGemini4ArgonOpenaiChatCompletionsRequest;
export type KieGemini4ArgonOpenaiChatCompletionsParsedRequest = z.output<
  typeof KieGemini4ArgonOpenaiChatCompletionsRequestSchema
>;

// Gemini 4 Neon OpenAI-compatible chat completions
// Docs: https://docs.kie.ai/market/gemini/gemini-4-neon-openai (2026-12-13)
export const KieGemini4NeonOpenaiMessageRoleSchema = z.enum([
  "developer",
  "system",
  "user",
  "assistant",
  "tool",
]);

export const KieGemini4NeonOpenaiContentItemTypeSchema = z.enum([
  "text",
  "image_url",
]);

export const KieGemini4NeonOpenaiReasoningEffortSchema = z.enum([
  "low",
  "medium",
  "high",
  "xhigh",
]);

export const KieGemini4NeonOpenaiToolTypeSchema = z.enum(["function"]);

export const KieGemini4NeonOpenaiTextContentItemSchema = z
  .object({
    type: z.literal("text"),
    text: z.string(),
  })
  .strict();

// Images, video, audio, and PDFs all travel as `image_url`; only `url` changes.
export const KieGemini4NeonOpenaiMediaContentItemSchema = z
  .object({
    type: z.literal("image_url"),
    image_url: z.object({ url: z.string().url() }).strict(),
  })
  .strict();

export const KieGemini4NeonOpenaiContentItemSchema = z.discriminatedUnion(
  "type",
  [
    KieGemini4NeonOpenaiTextContentItemSchema,
    KieGemini4NeonOpenaiMediaContentItemSchema,
  ]
);

export const KieGemini4NeonOpenaiMessageSchema = z
  .object({
    role: KieGemini4NeonOpenaiMessageRoleSchema,
    content: z.array(KieGemini4NeonOpenaiContentItemSchema).min(1),
  })
  .passthrough();

export const KieGemini4NeonOpenaiToolFunctionParametersSchema = z
  .object({
    type: z.literal("object"),
    properties: z.record(z.string(), z.unknown()).optional(),
    required: z.array(z.string()).optional(),
  })
  .passthrough();

// googleSearch or custom function declarations (mutually exclusive upstream).
export const KieGemini4NeonOpenaiToolFunctionSchema = z
  .object({
    name: z.string().min(1),
    description: z.string().optional(),
    parameters: KieGemini4NeonOpenaiToolFunctionParametersSchema.optional(),
  })
  .passthrough();

export const KieGemini4NeonOpenaiToolSchema = z
  .object({
    type: KieGemini4NeonOpenaiToolTypeSchema,
    function: KieGemini4NeonOpenaiToolFunctionSchema,
  })
  .strict();

export const KieGemini4NeonOpenaiResponseFormatSchema = z
  .object({
    type: z.string().optional(),
    json_schema: z.record(z.string(), z.unknown()).optional(),
    properties: z.record(z.string(), z.unknown()).optional(),
  })
  .passthrough();

// The docs declare no `model` field and default `stream` to false; `reasoning_effort`
// accepts low/medium/high/xhigh (upstream ignores `minimal` and defaults to high),
// and stays optional so callers control what goes on the wire.
export const KieGemini4NeonOpenaiChatCompletionsRequestSchema = z
  .object({
    messages: z.array(KieGemini4NeonOpenaiMessageSchema).min(1),
    stream: z.boolean().default(false),
    tools: z.array(KieGemini4NeonOpenaiToolSchema).min(0).optional(),
    include_thoughts: z.boolean().optional(),
    reasoning_effort: KieGemini4NeonOpenaiReasoningEffortSchema.optional(),
    response_format: KieGemini4NeonOpenaiResponseFormatSchema.optional(),
  })
  .passthrough();

export type KieGemini4NeonOpenaiMessageRole = z.infer<
  typeof KieGemini4NeonOpenaiMessageRoleSchema
>;
export type KieGemini4NeonOpenaiContentItemType = z.infer<
  typeof KieGemini4NeonOpenaiContentItemTypeSchema
>;
export type KieGemini4NeonOpenaiReasoningEffort = z.infer<
  typeof KieGemini4NeonOpenaiReasoningEffortSchema
>;
export type KieGemini4NeonOpenaiToolType = z.infer<
  typeof KieGemini4NeonOpenaiToolTypeSchema
>;
export type KieGemini4NeonOpenaiTextContentItem = z.infer<
  typeof KieGemini4NeonOpenaiTextContentItemSchema
>;
export type KieGemini4NeonOpenaiMediaContentItem = z.infer<
  typeof KieGemini4NeonOpenaiMediaContentItemSchema
>;
export type KieGemini4NeonOpenaiContentItem = z.infer<
  typeof KieGemini4NeonOpenaiContentItemSchema
>;
export type KieGemini4NeonOpenaiMessage = z.infer<
  typeof KieGemini4NeonOpenaiMessageSchema
>;
export type KieGemini4NeonOpenaiToolFunctionParameters = z.infer<
  typeof KieGemini4NeonOpenaiToolFunctionParametersSchema
>;
export type KieGemini4NeonOpenaiToolFunction = z.infer<
  typeof KieGemini4NeonOpenaiToolFunctionSchema
>;
export type KieGemini4NeonOpenaiTool = z.infer<
  typeof KieGemini4NeonOpenaiToolSchema
>;
export type KieGemini4NeonOpenaiResponseFormat = z.infer<
  typeof KieGemini4NeonOpenaiResponseFormatSchema
>;
export type KieGemini4NeonOpenaiChatCompletionsRequest = z.input<
  typeof KieGemini4NeonOpenaiChatCompletionsRequestSchema
>;
export type KieGemini4NeonOpenaiChatCompletionsRequestInput =
  KieGemini4NeonOpenaiChatCompletionsRequest;
export type KieGemini4NeonOpenaiChatCompletionsParsedRequest = z.output<
  typeof KieGemini4NeonOpenaiChatCompletionsRequestSchema
>;

// Gemini 3 Pro OpenAI-compatible chat completions
// Docs: https://docs.kie.ai/market/gemini/gemini-3-pro
export const KieGemini3ProMessageRoleSchema = z.enum([
  "developer",
  "system",
  "user",
  "assistant",
  "tool",
]);

export const KieGemini3ProContentItemTypeSchema = z.enum(["text", "image_url"]);

export const KieGemini3ProReasoningEffortSchema = z.enum(["low", "high"]);

export const KieGemini3ProToolTypeSchema = z.enum(["function"]);

export const KieGemini3ProTextContentItemSchema = z
  .object({
    type: z.literal("text"),
    text: z.string(),
  })
  .strict();

export const KieGemini3ProMediaContentItemSchema = z
  .object({
    type: z.literal("image_url"),
    image_url: z.object({ url: z.string().url() }).strict(),
  })
  .strict();

export const KieGemini3ProContentItemSchema = z.discriminatedUnion("type", [
  KieGemini3ProTextContentItemSchema,
  KieGemini3ProMediaContentItemSchema,
]);

export const KieGemini3ProMessageSchema = z
  .object({
    role: KieGemini3ProMessageRoleSchema,
    content: z.array(KieGemini3ProContentItemSchema).min(1),
  })
  .passthrough();

export const KieGemini3ProToolFunctionParametersSchema = z
  .object({
    type: z.literal("object"),
    properties: z.record(z.string(), z.unknown()).optional(),
    required: z.array(z.string()).optional(),
  })
  .passthrough();

// googleSearch or custom function declarations (mutually exclusive upstream).
export const KieGemini3ProToolFunctionSchema = z
  .object({
    name: z.string().min(1),
    description: z.string().optional(),
    parameters: KieGemini3ProToolFunctionParametersSchema.optional(),
  })
  .passthrough();

export const KieGemini3ProToolSchema = z
  .object({
    type: KieGemini3ProToolTypeSchema,
    function: KieGemini3ProToolFunctionSchema,
  })
  .strict();

export const KieGemini3ProResponseFormatSchema = z
  .object({
    type: z.string().optional(),
    json_schema: z.record(z.string(), z.unknown()).optional(),
    properties: z.record(z.string(), z.unknown()).optional(),
  })
  .passthrough();

// Docs: https://docs.kie.ai/market/gemini/gemini-3-pro (2026-10-15)
// No `model` field; `stream` and `include_thoughts` default to false,
// while `reasoning_effort` defaults to "high".
export const KieGemini3ProChatCompletionsRequestSchema = z
  .object({
    messages: z.array(KieGemini3ProMessageSchema).min(1),
    stream: z.boolean().default(false),
    tools: z.array(KieGemini3ProToolSchema).min(0).optional(),
    include_thoughts: z.boolean().default(false),
    reasoning_effort: KieGemini3ProReasoningEffortSchema.default("high"),
    response_format: KieGemini3ProResponseFormatSchema.optional(),
  })
  .passthrough();

export type KieGemini3ProMessageRole = z.infer<
  typeof KieGemini3ProMessageRoleSchema
>;
export type KieGemini3ProContentItemType = z.infer<
  typeof KieGemini3ProContentItemTypeSchema
>;
export type KieGemini3ProReasoningEffort = z.infer<
  typeof KieGemini3ProReasoningEffortSchema
>;
export type KieGemini3ProToolType = z.infer<typeof KieGemini3ProToolTypeSchema>;
export type KieGemini3ProTextContentItem = z.infer<
  typeof KieGemini3ProTextContentItemSchema
>;
export type KieGemini3ProMediaContentItem = z.infer<
  typeof KieGemini3ProMediaContentItemSchema
>;
export type KieGemini3ProContentItem = z.infer<
  typeof KieGemini3ProContentItemSchema
>;
export type KieGemini3ProMessage = z.infer<typeof KieGemini3ProMessageSchema>;
export type KieGemini3ProToolFunctionParameters = z.infer<
  typeof KieGemini3ProToolFunctionParametersSchema
>;
export type KieGemini3ProToolFunction = z.infer<
  typeof KieGemini3ProToolFunctionSchema
>;
export type KieGemini3ProTool = z.infer<typeof KieGemini3ProToolSchema>;
export type KieGemini3ProResponseFormat = z.infer<
  typeof KieGemini3ProResponseFormatSchema
>;
export type KieGemini3ProChatCompletionsRequest = z.input<
  typeof KieGemini3ProChatCompletionsRequestSchema
>;
export type KieGemini3ProChatCompletionsRequestInput =
  KieGemini3ProChatCompletionsRequest;
export type KieGemini3ProChatCompletionsParsedRequest = z.output<
  typeof KieGemini3ProChatCompletionsRequestSchema
>;

export const KlingDurationSchema = z.enum([
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "11",
  "12",
  "13",
  "14",
  "15",
]);

export const KlingAspectRatioSchema = z.enum(["16:9", "9:16", "1:1"]);

export const KlingModeSchema = z.enum(["std", "pro", "4K"]);

export const KlingV3TurboResolutionSchema = z.enum(["720p", "1080p"]);

export const KlingV3TurboAspectRatioSchema = z.enum(["1:1", "9:16", "16:9"]);

export const KlingV3TurboDurationSchema = z.string().regex(/^[1-9]\d*$/);

export const KlingV3TurboTextToVideoDurationSchema = z.enum([
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "11",
  "12",
  "13",
  "14",
  "15",
]);

export const GrokTextToVideoModeSchema = z.enum(["fun", "normal", "spicy"]);

export const GrokImageToVideoModeSchema = z.enum(["fun", "normal", "spicy"]);

export const GrokImagineModeSchema = z.enum(["fun", "normal", "spicy"]);

export const GrokTextToVideoAspectRatioSchema = z.enum([
  "2:3",
  "3:2",
  "1:1",
  "16:9",
  "9:16",
]);

export const GrokImageToVideoAspectRatioSchema = z.enum([
  "2:3",
  "3:2",
  "1:1",
  "16:9",
  "9:16",
]);

const GrokDurationNumberSchema = z.number().int().min(6).max(30);

const GrokDurationStringSchema = z.string().regex(/^(?:[6-9]|[12][0-9]|30)$/);

export const GrokTextToVideoDurationSchema = z.union([
  GrokDurationNumberSchema,
  GrokDurationStringSchema,
]);

export const GrokImageToVideoDurationSchema = z.union([
  GrokDurationNumberSchema,
  GrokDurationStringSchema,
]);

// The bounded Grok Extend matrix recorded in
// docs/kie-numeric-input-compatibility.md accepts only these JSON strings.
// Keep the caller's representation unchanged; do not coerce numbers.
export const GrokImagineDurationSchema = z.enum(["6", "10"]);

export const GrokImagineResolutionSchema = z.enum(["480p", "720p", "1080p"]);

const GrokImagineLegacyResolutionSchema = z.enum(["480p", "720p"]);

const GROK_IMAGINE_IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"];

function isGrokImagineImageUrl(value: string): boolean {
  try {
    const pathname = new URL(value).pathname.toLowerCase();
    return GROK_IMAGINE_IMAGE_EXTENSIONS.some((ext) => pathname.endsWith(ext));
  } catch {
    return false;
  }
}

export const GrokImagineImageUrlSchema = z
  .string()
  .url()
  .refine(isGrokImagineImageUrl, {
    message: "image_urls entries must be JPEG, PNG, or WEBP URLs",
  });

// The current KIE Grok Imagine 1.5 Quick Start still publishes video calls under
// the existing grok-imagine/text-to-video and grok-imagine/image-to-video suite
// slugs. KIE still documents the separate image-to-video preview slug, and
// only that slug takes the 2026-10-22 frame controls.
export const GrokVideo15AspectRatioSchema = z.enum([
  "auto",
  "1:1",
  "16:9",
  "9:16",
  "4:3",
  "3:4",
  "3:2",
  "2:3",
]);

export const NanoBananaResolutionSchema = z.enum(["1K", "2K", "4K"]);

export const NanoBananaOutputFormatSchema = z.enum(["png", "jpg"]);

export const GptImageQualitySchema = z.enum(["medium", "high"]);

export const Qwen2ImageSizeSchema = z.enum([
  "1:1",
  "3:4",
  "4:3",
  "9:16",
  "16:9",
]);

// Qwen Image 3 supports two output resolutions, eight aspect-ratio presets,
// and PNG or JPEG output across its standard and Pro models.
export const Qwen3ResolutionSchema = z.enum(["1K", "2K"]);

export const Qwen3ImageSizeSchema = z.enum([
  "1:1",
  "3:2",
  "2:3",
  "4:3",
  "3:4",
  "16:9",
  "9:16",
  "21:9",
]);

export const Qwen3OutputFormatSchema = z.enum(["png", "jpeg"]);

// Unversioned Qwen (`qwen/*`) uses fal-style named size tokens, not aspect
// ratios. Shared by text-to-image and image-edit.
// Docs: https://docs.kie.ai/market/qwen/text-to-image
// Docs: https://docs.kie.ai/market/qwen/image-edit
export const QwenImageSizeSchema = z.enum([
  "square",
  "square_hd",
  "portrait_4_3",
  "portrait_16_9",
  "landscape_4_3",
  "landscape_16_9",
]);

// Shared acceleration enum for all three unversioned Qwen models.
// Docs: https://docs.kie.ai/market/qwen/text-to-image
// Docs: https://docs.kie.ai/market/qwen/image-edit
// Docs: https://docs.kie.ai/market/qwen/image-to-image
export const QwenAccelerationSchema = z.enum(["none", "regular", "high"]);

// image-edit documents num_images as a numeric-string enum (not a number).
// Docs: https://docs.kie.ai/market/qwen/image-edit
export const QwenImageEditNumImagesSchema = z.enum(["1", "2", "3", "4"]);

export const Wan27ResolutionSchema = z.enum(["720p", "1080p"]);

export const Wan27AspectRatioSchema = z.enum([
  "16:9",
  "9:16",
  "1:1",
  "4:3",
  "3:4",
]);

export const Wan27AudioSettingSchema = z.enum(["auto", "origin"]);

export const Wan27ImageResolutionSchema = z.enum(["1K", "2K", "4K"]);

export const Wan27ImageAspectRatioSchema = z.enum([
  "1:1",
  "16:9",
  "4:3",
  "21:9",
  "3:4",
  "9:16",
  "8:1",
  "1:8",
]);

export const Wan27VideoEditDurationValues = [
  0, 2, 3, 4, 5, 6, 7, 8, 9, 10,
] as const;

export type Wan27VideoEditDuration =
  (typeof Wan27VideoEditDurationValues)[number];

export const Wan27VideoEditDurationSchema = z
  .number()
  .int()
  .min(0)
  .max(10)
  .refine((duration) => duration === 0 || duration >= 2, {
    message: "Duration must be 0 or an integer from 2 to 10.",
  })
  .describe(
    "Duration in seconds, 0 or 2-10."
  ) as z.ZodType<Wan27VideoEditDuration>;

export const HappyHorseResolutionSchema = z.enum(["720p", "1080p"]);

export const HappyHorseAspectRatioSchema = z.enum([
  "16:9",
  "9:16",
  "1:1",
  "4:3",
  "3:4",
]);

export const HappyHorse11AspectRatioSchema = z.enum([
  "16:9",
  "9:16",
  "3:4",
  "4:3",
  "4:5",
  "5:4",
  "1:1",
  "9:21",
  "21:9",
]);

export const HappyHorseAudioSettingSchema = z.enum(["auto", "origin"]);

export const HAPPYHORSE_DURATION_MIN_SECONDS = 3;
export const HAPPYHORSE_DURATION_MAX_SECONDS = 15;
export const HappyHorseDurationSchema = z
  .number()
  .int()
  .min(HAPPYHORSE_DURATION_MIN_SECONDS)
  .max(HAPPYHORSE_DURATION_MAX_SECONDS);

export const Omnihuman15OutputResolutionSchema = z.enum(["720", "1080"]);

export const VolcengineVideoToVideoLipSyncModeSchema = z.enum([
  "lite",
  "basic",
]);

export const GeminiOmniVideoDurationSchema = z.enum(["4", "6", "8", "10"]);

export const GeminiOmniVideoAspectRatioSchema = z.enum(["16:9", "9:16"]);

export const GeminiOmniVideoResolutionSchema = z.enum(["720p", "1080p", "4k"]);

export const GoogleGeminiOmniFlash11ResolutionSchema = z.enum([
  "360p",
  "720p",
  "1080p",
  "4k",
]);

export const Seedance2MiniResolutionSchema = z.enum(["480p", "720p"]);

export const Seedance2MiniAspectRatioSchema = z.enum([
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "9:16",
  "21:9",
  "adaptive",
]);

export const Seedance2MiniTaskStateSchema = z.enum([
  "waiting",
  "success",
  "fail",
]);

export const MiniMaxH3PromptSchema = z.string().min(1).max(7000);
export const MiniMaxH3DurationSchema = z.number().int().min(4).max(15);
export const MiniMaxH3ResolutionSchema = z.enum(["768P", "2K"]);
export const MiniMaxH3FixedAspectRatioSchema = z.enum([
  "21:9",
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "9:16",
]);
export const MiniMaxH3ReferenceAspectRatioSchema = z.enum([
  "adaptive",
  ...MiniMaxH3FixedAspectRatioSchema.options,
]);

const MINIMAX_H3_MEDIA_ADDRESS_PROTOCOLS = new Set(["http:", "https:", "oss:"]);

function isMiniMaxH3MediaAddress(value: string): boolean {
  try {
    return MINIMAX_H3_MEDIA_ADDRESS_PROTOCOLS.has(new URL(value).protocol);
  } catch {
    return false;
  }
}

export const MiniMaxH3MediaAddressSchema = z
  .string()
  .url()
  .refine(isMiniMaxH3MediaAddress, {
    message: "Expected an HTTP, HTTPS, or OSS media address",
  });

// Reference media durations for minimax-h3/reference-to-video, in
// milliseconds, the unit Kie reports them in. A URL carries no duration, so
// the request schema can only describe these windows; callers check local
// media against them before submitting. The docs give videos and audio the
// same rule: 2-15 s per file and at most 15 s across all files
// (https://docs.kie.ai/market/minimax-h3/reference-to-video, read
// 2026-10-17). Kie enforces the video per-file window at submission: a
// 29.9 s clip was rejected with "content[2].video_url: invalid param: video
// duration 29917 ms, expected [2000, 15000] ms (2013)". The audio window and
// both combined caps are documented upstream but not yet observed at runtime.
export const MiniMaxH3ReferenceClipDurationMs = {
  video: { minimum: 2000, maximum: 15000, maximumTotal: 15000 },
  audio: { minimum: 2000, maximum: 15000, maximumTotal: 15000 },
} as const;

function describeMiniMaxH3ReferenceClipWindow(window: {
  minimum: number;
  maximum: number;
  maximumTotal: number;
}): string {
  return `Each file must last ${window.minimum}-${window.maximum} ms (${window.minimum / 1000}-${window.maximum / 1000} seconds), with ${window.maximumTotal} ms combined at most`;
}

// ---------------------------------------------------------------------------
// Sub-schemas (composable building blocks)
// ---------------------------------------------------------------------------

export const KlingElementSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
  element_input_urls: z.array(z.string()).optional(),
  element_input_video_urls: z.array(z.string()).optional(),
});

export const MultiShotPromptSchema = z.object({
  prompt: z.string().min(1).max(500),
  duration: z.number().int().min(1).max(12),
});

export const KlingOmniResolutionSchema = z.enum(["720p", "1080p", "4k"]);
export const KlingOmniDurationSchema = z.number().int().min(3).max(15);
export const KlingOmniAspectRatioSchema = z.enum([
  "16:9",
  "9:16",
  "1:1",
  "auto",
]);

export const KlingOmniMediaReferenceSchema = z
  .string()
  .refine((value) => /^(https?|oss):\/\//.test(value), {
    message: "Expected an HTTP, HTTPS, or OSS media reference",
  });

export const KlingOmniMultiShotPromptSchema = z.object({
  prompt: z.string().min(1).max(512),
  duration: z.number().int().min(1).max(15),
});

export const KlingOmniMultiPromptSchema = z
  .array(KlingOmniMultiShotPromptSchema)
  .max(6);

export const KlingOmniElementSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
  element_input_urls: z.array(KlingOmniMediaReferenceSchema).min(1).max(4),
  element_input_audio_urls: z.array(KlingOmniMediaReferenceSchema).optional(),
  start_time: z.number().int().optional(),
  end_time: z.number().int().optional(),
});

const KlingOmniPromptSchema = z
  .string()
  .min(1)
  .max(3072)
  .refine((value) => value.trim().length > 0, {
    message: "Prompt must contain a non-whitespace character",
  });

const KlingOmniPreferMultiShotsSchema = z
  .boolean()
  .optional()
  .describe(
    "Enable intelligent shot planning; mutually exclusive with customize_multi_shots"
  );

interface KlingOmniMultiShotInput {
  customize_multi_shots?: boolean;
  prefer_multi_shots?: boolean;
  multi_prompt?: Array<z.input<typeof KlingOmniMultiShotPromptSchema>>;
}

function refineKlingOmniMultiShots(
  input: KlingOmniMultiShotInput,
  ctx: z.RefinementCtx
): void {
  if (input.customize_multi_shots && input.prefer_multi_shots) {
    ctx.addIssue({
      code: "custom",
      message:
        "customize_multi_shots and prefer_multi_shots cannot both be true",
      path: ["input", "prefer_multi_shots"],
    });
  }

  if (
    input.customize_multi_shots === true &&
    (input.multi_prompt?.length ?? 0) === 0
  ) {
    ctx.addIssue({
      code: "custom",
      message:
        "customize_multi_shots=true requires a non-empty multi_prompt array",
      path: ["input", "multi_prompt"],
    });
  }

  if (
    input.customize_multi_shots === false &&
    (input.multi_prompt?.length ?? 0) > 0
  ) {
    ctx.addIssue({
      code: "custom",
      message:
        "customize_multi_shots=false requires multi_prompt to be empty or omitted",
      path: ["input", "multi_prompt"],
    });
  }
}

export const Wan27ImageColorPaletteSchema = z.object({
  hex: z.string().min(1),
  ratio: z.string().min(1),
});

// ---------------------------------------------------------------------------
// Media request schemas
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Kling market createTask models (2.6 / v2.1 / v2.5 / AI Avatar)
// Docs: https://docs.kie.ai/market/kling/
// ---------------------------------------------------------------------------

// Shared numeric-string duration for older Kling market models ("5" | "10").
export const KlingMarketDurationSchema = z.enum(["5", "10"]);

// Shared CFG scale (0–1, step 0.1 in docs; keep continuous number bounds).
export const KlingCfgScaleSchema = z.number().min(0).max(1);

// Docs: https://docs.kie.ai/market/kling/text-to-video
// Required: prompt, sound, aspect_ratio, duration. Prompt max 1000.
export const Kling26TextToVideoRequestSchema = z.object({
  model: z.literal("kling-2.6/text-to-video"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(2500),
    sound: z.boolean(),
    aspect_ratio: KlingAspectRatioSchema,
    duration: KlingMarketDurationSchema,
  }),
});

// Docs: https://docs.kie.ai/market/kling/image-to-video
// Required: prompt, image_urls (max 1), sound, duration.
export const Kling26ImageToVideoRequestSchema = z.object({
  model: z.literal("kling-2.6/image-to-video"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(2500),
    image_urls: z.array(z.string().min(1)).min(1).max(1),
    sound: z.boolean(),
    duration: KlingMarketDurationSchema,
  }),
});

// Docs: https://docs.kie.ai/market/kling/motion-control
// Required: input_urls (max 1), video_urls (max 1), character_orientation, mode.
// mode values are 720p|1080p (OpenAPI enum; description mentions std/pro).
export const Kling26MotionControlRequestSchema = z.object({
  model: z.literal("kling-2.6/motion-control"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().max(2500).optional(),
    input_urls: z.array(z.string().min(1)).min(1).max(1),
    video_urls: z.array(z.string().min(1)).min(1).max(1),
    character_orientation: z.enum(["image", "video"]),
    mode: z.enum(["720p", "1080p"]),
  }),
});

// Shared AI Avatar input (pro + standard). Prompt required; empty string allowed.
const KlingAiAvatarInputSchema = z.object({
  image_url: z.string().min(1),
  audio_url: z.string().min(1),
  prompt: z.string().max(5000),
});

// Docs: https://docs.kie.ai/market/kling/ai-avatar-pro
export const KlingAiAvatarProRequestSchema = z.object({
  model: z.literal("kling/ai-avatar-pro"),
  callBackUrl: z.string().optional(),
  input: KlingAiAvatarInputSchema,
});

// Docs: https://docs.kie.ai/market/kling/ai-avatar-standard
export const KlingAiAvatarStandardRequestSchema = z.object({
  model: z.literal("kling/ai-avatar-standard"),
  callBackUrl: z.string().optional(),
  input: KlingAiAvatarInputSchema,
});

// Docs: https://docs.kie.ai/market/kling/v2-1-master-image-to-video
// Required: prompt (max 5000), image_url. Optional: duration, negative_prompt,
// cfg_scale. Do not inject documented defaults so createTask preserves omit.
export const KlingV21MasterImageToVideoRequestSchema = z.object({
  model: z.literal("kling/v2-1-master-image-to-video"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    image_url: z.string().min(1),
    duration: KlingMarketDurationSchema.optional(),
    negative_prompt: z.string().max(500).optional(),
    cfg_scale: KlingCfgScaleSchema.optional(),
  }),
});

// Docs: https://docs.kie.ai/market/kling/v2-1-master-text-to-video
// Required: prompt. Optional: duration, aspect_ratio, negative_prompt, cfg_scale.
export const KlingV21MasterTextToVideoRequestSchema = z.object({
  model: z.literal("kling/v2-1-master-text-to-video"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    duration: KlingMarketDurationSchema.optional(),
    aspect_ratio: KlingAspectRatioSchema.optional(),
    negative_prompt: z.string().max(500).optional(),
    cfg_scale: KlingCfgScaleSchema.optional(),
  }),
});

// Docs: https://docs.kie.ai/market/kling/v2-1-pro
// Required: prompt, image_url. Optional: duration, negative_prompt, cfg_scale,
// tail_image_url.
export const KlingV21ProRequestSchema = z.object({
  model: z.literal("kling/v2-1-pro"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    image_url: z.string().min(1),
    duration: KlingMarketDurationSchema.optional(),
    negative_prompt: z.string().max(500).optional(),
    cfg_scale: KlingCfgScaleSchema.optional(),
    tail_image_url: z.string().min(1).optional(),
  }),
});

// Docs: https://docs.kie.ai/market/kling/v2-1-standard
// Required: prompt, image_url. Optional: duration, negative_prompt, cfg_scale.
// No tail_image_url on standard.
export const KlingV21StandardRequestSchema = z.object({
  model: z.literal("kling/v2-1-standard"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    image_url: z.string().min(1),
    duration: KlingMarketDurationSchema.optional(),
    negative_prompt: z.string().max(500).optional(),
    cfg_scale: KlingCfgScaleSchema.optional(),
  }),
});

// Docs: https://docs.kie.ai/market/kling/v25-turbo-image-to-video-pro
// Required: prompt (max 2500), image_url. Optional: tail_image_url, duration,
// negative_prompt, cfg_scale. (Upstream schema enum is buggy; model id is
// kling/v2-5-turbo-image-to-video-pro.)
export const KlingV25TurboImageToVideoProRequestSchema = z.object({
  model: z.literal("kling/v2-5-turbo-image-to-video-pro"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(2500),
    image_url: z.string().min(1),
    tail_image_url: z.string().min(1).optional(),
    duration: KlingMarketDurationSchema.optional(),
    negative_prompt: z.string().max(2496).optional(),
    cfg_scale: KlingCfgScaleSchema.optional(),
  }),
});

// Docs: https://docs.kie.ai/market/kling/v25-turbo-text-to-video-pro
// Required: prompt (max 2500). Optional: duration, aspect_ratio,
// negative_prompt (max 2500), cfg_scale.
export const KlingV25TurboTextToVideoProRequestSchema = z.object({
  model: z.literal("kling/v2-5-turbo-text-to-video-pro"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(2500),
    duration: KlingMarketDurationSchema.optional(),
    aspect_ratio: KlingAspectRatioSchema.optional(),
    negative_prompt: z.string().max(2500).optional(),
    cfg_scale: KlingCfgScaleSchema.optional(),
  }),
});

export const KlingVideoRequestSchema = z.object({
  model: z.literal("kling-3.0/video"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().optional(),
    image_urls: z.array(z.string()).optional(),
    // `sound` is optional, not required: modelInputSchemas omits `required`
    // for it and documents "default false, true when multi_shots". The
    // default is context-dependent, so it is deliberately left un-`.default()`
    // as well — pinning `.default(false)` locally would send an explicit
    // `false` the caller never chose and suppress the upstream promotion to
    // `true` under multi-shot mode. Let the caller omit it and let Kie decide.
    sound: z.boolean().optional(),
    duration: KlingDurationSchema,
    aspect_ratio: KlingAspectRatioSchema.optional(),
    mode: KlingModeSchema,
    multi_shots: z.boolean(),
    multi_prompt: z.array(MultiShotPromptSchema).optional(),
    kling_elements: z.array(KlingElementSchema).max(3).optional(),
  }),
});

export const KlingV3TurboImageToVideoRequestSchema = z.object({
  model: z.literal("kling/v3-turbo-image-to-video"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1),
    image_urls: z.array(z.string().min(1)).min(1).max(1),
    duration: KlingV3TurboDurationSchema,
    resolution: KlingV3TurboResolutionSchema,
  }),
});

export const KlingV3TurboTextToVideoRequestSchema = z.object({
  model: z.literal("kling/v3-turbo-text-to-video"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    prompt: z.string().min(1).max(2500),
    duration: KlingV3TurboTextToVideoDurationSchema.default("5"),
    aspect_ratio: KlingV3TurboAspectRatioSchema.default("16:9"),
    resolution: KlingV3TurboResolutionSchema.default("720p"),
  }),
});

export const KlingMotionControlRequestSchema = z.object({
  model: z.literal("kling-3.0/motion-control"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().optional(),
    input_urls: z.array(z.string()).min(1).max(1),
    video_urls: z.array(z.string()).min(1),
    mode: z.enum(["720p", "1080p"]).optional(),
    character_orientation: z.enum(["video", "image"]).optional(),
    background_source: z.enum(["input_video", "input_image"]).optional(),
  }),
});

// ---------------------------------------------------------------------------
// Kling 3.0 Omni createTask models
// Docs: https://docs.kie.ai/market/kling/v3-omni-text-to-video
//       https://docs.kie.ai/market/kling/v3-omni-image-to-video
//       https://docs.kie.ai/market/kling/v3-omni-reference-to-video
//       https://docs.kie.ai/market/kling/v3-omni-transformation
// ---------------------------------------------------------------------------

// Input objects remain plain ZodObjects so metadata consumers can inspect
// `.shape`; rules that depend on a complete scenario live on the requests.
export const KlingOmniTextToVideoInputSchema = z.object({
  prompt: KlingOmniPromptSchema,
  customize_multi_shots: z
    .boolean()
    .default(true)
    .describe(
      "Enable custom shots. Upstream defaults this to true for text-to-video, which requires a non-empty multi_prompt; explicitly pass false for a prompt-only request."
    ),
  prefer_multi_shots: KlingOmniPreferMultiShotsSchema,
  multi_prompt: KlingOmniMultiPromptSchema.optional(),
  elements: z
    .array(KlingOmniElementSchema)
    .max(7)
    .optional()
    .describe(
      "One-time subjects: up to 7 multi-image subjects, up to 3 video subjects, or up to 3 video plus 4 multi-image subjects"
    ),
  audio: z
    .boolean()
    .optional()
    .describe("Generate audio; upstream default false"),
  resolution: KlingOmniResolutionSchema.default("720p"),
  aspect_ratio: z.enum(["16:9", "9:16", "1:1"]).default("16:9"),
  duration: KlingOmniDurationSchema.default(5),
});

const KlingOmniTextToVideoRequestObjectSchema = z.object({
  model: z.literal("kling-3.0-omni/text-to-video"),
  callBackUrl: z.string().url().optional(),
  input: KlingOmniTextToVideoInputSchema,
});

export const KlingOmniTextToVideoRequestSchema =
  KlingOmniTextToVideoRequestObjectSchema.superRefine((value, ctx) => {
    refineKlingOmniMultiShots(value.input, ctx);
  });

export const KlingOmniImageToVideoInputSchema = z.object({
  prompt: KlingOmniPromptSchema,
  image_urls: z
    .array(KlingOmniMediaReferenceSchema)
    .min(1)
    .max(2)
    .describe(
      "One URL supplies the first frame; two URLs supply first and last frames"
    ),
  duration: KlingOmniDurationSchema.default(5),
  resolution: KlingOmniResolutionSchema.default("720p"),
  aspect_ratio: KlingOmniAspectRatioSchema.optional().describe(
    "Output aspect ratio; upstream default auto, with fixed ratios available for custom multi-shot mode"
  ),
  audio: z.boolean().optional(),
  customize_multi_shots: z.boolean().optional(),
  prefer_multi_shots: KlingOmniPreferMultiShotsSchema,
  multi_prompt: KlingOmniMultiPromptSchema.optional(),
  elements: z
    .array(KlingOmniElementSchema)
    .max(3)
    .optional()
    .describe("One-time subject assets, up to 3 subjects"),
});

const KlingOmniImageToVideoRequestObjectSchema = z.object({
  model: z.literal("kling-3.0-omni/image-to-video"),
  callBackUrl: z.string().url().optional(),
  input: KlingOmniImageToVideoInputSchema,
});

export const KlingOmniImageToVideoRequestSchema =
  KlingOmniImageToVideoRequestObjectSchema.superRefine((value, ctx) => {
    refineKlingOmniMultiShots(value.input, ctx);

    if (
      value.input.aspect_ratio !== undefined &&
      value.input.aspect_ratio !== "auto" &&
      value.input.customize_multi_shots !== true
    ) {
      ctx.addIssue({
        code: "custom",
        message:
          "Image-to-video fixed aspect ratios require customize_multi_shots=true; otherwise use auto",
        path: ["input", "aspect_ratio"],
      });
    }
  });

export const KlingOmniReferenceToVideoInputSchema = z.object({
  prompt: KlingOmniPromptSchema,
  image_urls: z.array(KlingOmniMediaReferenceSchema).min(1).max(7).optional(),
  video_urls: z.array(KlingOmniMediaReferenceSchema).min(1).max(1).optional(),
  duration: KlingOmniDurationSchema.default(5),
  resolution: KlingOmniResolutionSchema.default("720p"),
  aspect_ratio: KlingOmniAspectRatioSchema.optional().describe(
    "Fixed ratios apply without video or with video plus images; video-only input requires explicit auto"
  ),
  audio: z
    .boolean()
    .optional()
    .describe("Video-backed requests require explicit false"),
  customize_multi_shots: z.boolean().optional(),
  prefer_multi_shots: KlingOmniPreferMultiShotsSchema,
  multi_prompt: KlingOmniMultiPromptSchema.optional(),
  elements: z
    .array(KlingOmniElementSchema)
    .optional()
    .describe(
      "Subject assets share the reference quota; video-backed requests impose the upstream composition limits"
    ),
});

const KlingOmniReferenceToVideoRequestObjectSchema = z.object({
  model: z.literal("kling-3.0-omni/reference-to-video"),
  callBackUrl: z.string().url().optional(),
  input: KlingOmniReferenceToVideoInputSchema,
});

export const KlingOmniReferenceToVideoRequestSchema =
  KlingOmniReferenceToVideoRequestObjectSchema.superRefine((value, ctx) => {
    const { input } = value;
    const hasImages = Boolean(input.image_urls?.length);
    const hasVideo = Boolean(input.video_urls?.length);

    refineKlingOmniMultiShots(input, ctx);

    if (!hasImages && !hasVideo) {
      ctx.addIssue({
        code: "custom",
        message:
          "reference-to-video requires a non-empty image_urls or video_urls array",
        path: ["input", "image_urls"],
      });
      return;
    }

    if (!hasVideo) {
      if (input.aspect_ratio === "auto") {
        ctx.addIssue({
          code: "custom",
          message: "Reference requests without video do not accept auto",
          path: ["input", "aspect_ratio"],
        });
      }
      return;
    }

    if (input.audio !== false) {
      ctx.addIssue({
        code: "custom",
        message: "Reference requests with video require audio=false",
        path: ["input", "audio"],
      });
    }

    if (!hasImages && input.aspect_ratio !== "auto") {
      ctx.addIssue({
        code: "custom",
        message: "Reference requests with video only require aspect_ratio=auto",
        path: ["input", "aspect_ratio"],
      });
    }

    if (hasImages && input.aspect_ratio === "auto") {
      ctx.addIssue({
        code: "custom",
        message:
          "Reference requests with video and images require a fixed aspect ratio when provided",
        path: ["input", "aspect_ratio"],
      });
    }

    if ((input.image_urls?.length ?? 0) > 4) {
      ctx.addIssue({
        code: "custom",
        message: "Reference requests with video accept at most 4 image_urls",
        path: ["input", "image_urls"],
      });
    }
  });

export const KlingOmniTransformationInputSchema = z.object({
  prompt: KlingOmniPromptSchema,
  image_urls: z.array(KlingOmniMediaReferenceSchema).min(1).max(4).optional(),
  video_urls: z.array(KlingOmniMediaReferenceSchema).min(1).max(1),
  duration: z
    .string()
    .optional()
    .describe("String duration supported only by the video-with-images shape"),
  resolution: KlingOmniResolutionSchema.default("720p"),
  aspect_ratio: KlingOmniAspectRatioSchema.optional().describe(
    "Video-only input uses auto; video with images uses 16:9, 9:16, or 1:1"
  ),
  audio: z.boolean().optional(),
  elements: z
    .array(KlingOmniElementSchema)
    .max(7)
    .optional()
    .describe(
      "One-time subjects: up to 7 multi-image subjects, up to 3 video subjects, or up to 3 video plus 4 multi-image subjects"
    ),
});

const KlingOmniTransformationRequestObjectSchema = z.object({
  model: z.literal("kling-3.0-omni/transformation"),
  callBackUrl: z.string().url().optional(),
  input: KlingOmniTransformationInputSchema,
});

export const KlingOmniTransformationRequestSchema =
  KlingOmniTransformationRequestObjectSchema.superRefine((value, ctx) => {
    const { input } = value;
    const hasImages = Boolean(input.image_urls?.length);

    if (!hasImages && input.aspect_ratio !== "auto") {
      ctx.addIssue({
        code: "custom",
        message:
          "Transformation requests with video only require aspect_ratio=auto",
        path: ["input", "aspect_ratio"],
      });
    }

    if (!hasImages && input.duration !== undefined) {
      ctx.addIssue({
        code: "custom",
        message:
          "Transformation duration is supported only when image_urls are present",
        path: ["input", "duration"],
      });
    }

    if (hasImages && input.aspect_ratio === "auto") {
      ctx.addIssue({
        code: "custom",
        message:
          "Transformation requests with images do not accept aspect_ratio=auto",
        path: ["input", "aspect_ratio"],
      });
    }
  });

// ---------------------------------------------------------------------------
// Kling 4.0 createTask models
// Docs: https://docs.kie.ai/market/kling/v4-reference-to-video
//       https://docs.kie.ai/market/kling/v4-keyframe-to-video
// ---------------------------------------------------------------------------

export const Kling40ResolutionSchema = z.enum(["720p", "1080p", "4k"]);
export const Kling40DynamicRangeSchema = z.enum(["sdr", "hdr"]);
export const Kling40DurationSchema = z.number().int().min(3).max(30);
export const Kling40FixedAspectRatioSchema = z.enum([
  "16:9",
  "9:16",
  "1:1",
  "21:9",
  "4:3",
  "3:4",
]);
export const Kling40AspectRatioSchema = z.enum([
  "auto",
  ...Kling40FixedAspectRatioSchema.options,
]);
export const Kling40MediaUrlSchema = z.string().regex(/^https?:\/\/.+/);
export const Kling40ElementTagSchema = z.enum([
  "character",
  "animal",
  "prop",
  "costume",
  "scene",
  "effect",
  "others",
]);

const Kling40PromptSchema = z.string().min(1).max(8000);

// The @name an element or voice is mentioned by. Uniqueness across both
// lists and the reserved positional tags are checked on the request.
const Kling40MaterialNameSchema = z
  .string()
  .regex(/^[\u4e00-\u9fa5A-Za-z0-9_]{1,20}$/)
  .describe(
    "Mentioned in the prompt as @name: 1-20 Chinese characters, letters, digits or underscores, unique across elements and voices (case-insensitive). image_N, video_N, keyframe_N, object_N, audio_N, first_frame and last_frame are reserved"
  );

const KLING_40_RESERVED_NAME =
  /^(?:(?:image|video|keyframe|object|audio)_\d+|first_frame|last_frame)$/i;

export const Kling40ElementSchema = z.object({
  name: Kling40MaterialNameSchema,
  image_urls: z
    .array(Kling40MediaUrlSchema)
    .min(2)
    .max(4)
    .optional()
    .describe(
      "Image subject: 2-4 image URLs, the first is the primary view; exclusive with video_url"
    ),
  video_url: Kling40MediaUrlSchema.optional().describe(
    "Video subject: one 3-8 s single-shot character video, shortest side at least 700 px; exclusive with image_urls"
  ),
  tag: Kling40ElementTagSchema.optional().describe(
    "Subject category; inferred from the primary image when omitted. A video subject is always character"
  ),
  description: z.string().max(100).optional(),
  voice_url: Kling40MediaUrlSchema.optional().describe(
    "Reference audio bound to a character subject; not mentionable on its own and outside the voices quota"
  ),
});

export const Kling40VoiceSchema = z.object({
  name: Kling40MaterialNameSchema,
  audio_url: Kling40MediaUrlSchema.describe(
    "Reference audio URL; the task fails when no usable voice is detected"
  ),
});

// Input objects remain plain ZodObjects so metadata consumers can inspect
// `.shape`; quotas and naming rules across the material lists live on the
// request.
export const Kling40ReferenceToVideoInputSchema = z.object({
  prompt: Kling40PromptSchema.describe(
    "Video prompt (1-8000 characters). Mention materials as @image_1, @video_1 or @name; every mention must match a material in this request"
  ),
  duration: Kling40DurationSchema.default(5),
  resolution: Kling40ResolutionSchema.default("720p"),
  dynamic_range: Kling40DynamicRangeSchema.default("sdr").describe(
    "Dynamic range: sdr (default) or hdr; hdr is supported only with resolution 1080p or 4k"
  ),
  aspect_ratio: Kling40AspectRatioSchema.optional().describe(
    "Output aspect ratio; upstream uses auto when any material is provided and 16:9 otherwise"
  ),
  image_urls: z
    .array(Kling40MediaUrlSchema)
    .max(10)
    .default([])
    .describe(
      "Reference images, mentioned as @image_1, @image_2, ... in order; each side 300-65536 px, aspect ratio 0.40-2.5"
    ),
  video_urls: z
    .array(Kling40MediaUrlSchema)
    .max(5)
    .default([])
    .describe(
      "Reference videos of 2-30 s each, mentioned as @video_1, @video_2, ...; at most 5 together with video elements"
    ),
  keep_original_sound: z
    .boolean()
    .default(false)
    .describe(
      "Keep the reference videos' audio; applies only with video_urls, otherwise native audio is generated"
    ),
  elements: z
    .array(Kling40ElementSchema)
    .max(7)
    .default([])
    .describe("Subjects for this task, at most 3 of them video subjects"),
  voices: z
    .array(Kling40VoiceSchema)
    .max(3)
    .default([])
    .describe("Standalone voice references, mentioned as @name"),
});

// HDR output is supported only at 1080p or 4k; upstream rejects 720p + hdr.
function validateKling40DynamicRange(
  input: { resolution: Kling40Resolution; dynamic_range: Kling40DynamicRange },
  ctx: z.RefinementCtx
): void {
  if (input.dynamic_range === "hdr" && input.resolution === "720p") {
    ctx.addIssue({
      code: "custom",
      message:
        'dynamic_range "hdr" requires resolution "1080p" or "4k" (720p is not supported)',
      path: ["input", "dynamic_range"],
    });
  }
}

const Kling40ReferenceToVideoRequestObjectSchema = z.object({
  model: z.literal("kling-4.0/reference-to-video"),
  callBackUrl: z.string().url().optional(),
  input: Kling40ReferenceToVideoInputSchema,
});

export const Kling40ReferenceToVideoRequestSchema =
  Kling40ReferenceToVideoRequestObjectSchema.superRefine((value, ctx) => {
    const { input } = value;
    validateKling40DynamicRange(input, ctx);
    const issue = (message: string, path: Array<string | number>) =>
      ctx.addIssue({ code: "custom", message, path: ["input", ...path] });

    input.elements.forEach((element, index) => {
      const isVideo = element.video_url !== undefined;
      if (isVideo === (element.image_urls !== undefined)) {
        issue("An element takes either 2-4 image_urls or one video_url", [
          "elements",
          index,
        ]);
      }
      if (element.tag === undefined || element.tag === "character") return;
      if (isVideo) {
        issue("A video element is always a character subject", [
          "elements",
          index,
          "tag",
        ]);
      } else if (element.voice_url !== undefined) {
        issue("voice_url binds only to a character subject", [
          "elements",
          index,
          "voice_url",
        ]);
      }
    });

    const videoElements = input.elements.filter(
      (element) => element.video_url !== undefined
    ).length;
    if (videoElements > 3) {
      issue("At most 3 elements can be video subjects", ["elements"]);
    }
    if (input.video_urls.length + videoElements > 5) {
      issue("video_urls and video elements together cannot exceed 5", [
        "video_urls",
      ]);
    }
    const materials =
      input.image_urls.length +
      input.video_urls.length +
      input.elements.length +
      input.voices.length;
    if (materials > 15) {
      issue(
        "image_urls, video_urls, elements and voices together cannot exceed 15",
        ["elements"]
      );
    }

    const seen = new Set<string>();
    const named = [
      ...input.elements.map((element, index) => ({
        name: element.name,
        path: ["elements", index, "name"],
      })),
      ...input.voices.map((voice, index) => ({
        name: voice.name,
        path: ["voices", index, "name"],
      })),
    ];
    for (const { name, path } of named) {
      if (KLING_40_RESERVED_NAME.test(name)) {
        issue(`${name} is a reserved material name`, path);
      } else if (seen.has(name.toLowerCase())) {
        issue(
          `${name} repeats a name in elements or voices (case-insensitive)`,
          path
        );
      }
      seen.add(name.toLowerCase());
    }
  });

export const Kling40KeyframeToVideoInputSchema = z.object({
  prompt: Kling40PromptSchema.describe(
    "Video prompt (1-8000 characters). Mention frames as @first_frame, @keyframe_1, ... and @last_frame; only frames in this request can be mentioned"
  ),
  duration: Kling40DurationSchema.default(5).describe(
    "Output seconds, 3-30 (default 5). Also caps first + keyframes + last: 3 s allows 4 frames, one more per second, 10 from 9 s"
  ),
  resolution: Kling40ResolutionSchema.default("720p"),
  dynamic_range: Kling40DynamicRangeSchema.default("sdr").describe(
    "Dynamic range: sdr (default) or hdr; hdr is supported only with resolution 1080p or 4k"
  ),
  aspect_ratio: Kling40AspectRatioSchema.optional().describe(
    "Used only without frames (text-to-video, default 16:9); with frames the output follows the first frame"
  ),
  first_frame_url: Kling40MediaUrlSchema.optional().describe(
    "First-frame image URL, mentioned as @first_frame"
  ),
  keyframe_urls: z
    .array(Kling40MediaUrlSchema)
    .max(8)
    .default([])
    .describe(
      "Middle-frame image URLs in chronological order, mentioned as @keyframe_1, @keyframe_2, ..."
    ),
  last_frame_url: Kling40MediaUrlSchema.optional().describe(
    "Last-frame image URL, mentioned as @last_frame"
  ),
});

const Kling40KeyframeToVideoRequestObjectSchema = z.object({
  model: z.literal("kling-4.0/keyframe-to-video"),
  callBackUrl: z.string().url().optional(),
  input: Kling40KeyframeToVideoInputSchema,
});

// Upstream creates the task and only then fails it on the frame cap, so the
// cap is checked here before an OTP is spent.
export const Kling40KeyframeToVideoRequestSchema =
  Kling40KeyframeToVideoRequestObjectSchema.superRefine((value, ctx) => {
    const { input } = value;
    validateKling40DynamicRange(input, ctx);
    const frames =
      (input.first_frame_url === undefined ? 0 : 1) +
      input.keyframe_urls.length +
      (input.last_frame_url === undefined ? 0 : 1);
    const maxFrames = Math.min(input.duration + 1, 10);
    if (frames > maxFrames) {
      ctx.addIssue({
        code: "custom",
        message: `duration ${input.duration}s allows at most ${maxFrames} frames (first + keyframes + last), got ${frames}`,
        path: ["input", "keyframe_urls"],
      });
    }
  });

// resultJson of a successful Kling 4.0 task, either model: `resultUrls` holds
// the generated .mp4 URLs. JSON.parse(data.resultJson) before validating.
export const Kling40TaskResultJsonSchema = z.object({
  resultUrls: z.array(z.string().url()).min(1),
});

// Kling 4.0 Flash (docs read 2026-11-12): a cheaper 720p-only tier of the
// Kling 4.0 tasks, with shorter clips (3-20 s, default 5). Both Flash models
// share these limits.
export const Kling40FlashDurationSchema = z.number().int().min(3).max(20);
export const Kling40FlashResolutionSchema = z.enum(["720p"]);

// Docs: https://docs.kie.ai/market/kling/v4-flash-keyframe-to-video
// Flash keyframe-to-video takes at most a first frame: middle frames and a
// last frame are not supported, and upstream rejects them, so the input is
// strict and refuses keyframe_urls, last_frame_url or any other undocumented
// field locally. There is no auto ratio.
export const Kling40FlashKeyframeToVideoRequestSchema = z.object({
  model: z.literal("kling-4.0/flash-keyframe-to-video"),
  callBackUrl: z.string().url().optional(),
  input: z
    .object({
      prompt: Kling40PromptSchema.describe(
        "Video description, 1-8000 characters. When first_frame_url is provided, mention it as @first_frame. Middle frames and a last frame are not supported on Kling 4.0 Flash: sending keyframes or last_frame is rejected."
      ),
      duration: Kling40FlashDurationSchema.default(5).describe(
        "Output video duration in seconds. Integer from 3 to 20. Default: 5."
      ),
      resolution: Kling40FlashResolutionSchema.default("720p").describe(
        "Output resolution. Kling 4.0 Flash only supports 720p. Default: 720p."
      ),
      aspect_ratio: Kling40FixedAspectRatioSchema.optional().describe(
        "Output aspect ratio: 16:9, 9:16, 1:1, 21:9, 4:3 or 3:4. There is no auto. Only used when first_frame_url is omitted (text-to-video); default 16:9. When a first frame is provided, the output follows that image's aspect ratio."
      ),
      first_frame_url: Kling40MediaUrlSchema.optional().describe(
        "Optional first-frame image URL, mentioned in the prompt as @first_frame. If omitted, the request is plain text-to-video."
      ),
    })
    .strict(),
});

// Docs: https://docs.kie.ai/market/kling/v4-flash-reference-to-video
// Flash reference-to-video differs from Kling 4.0's in four ways: duration
// 3-20, 720p only, no standalone voices, and an element `type` (image |
// video, default image) that must match the subject's media. The input is
// strict, so `voices` and any other undocumented field fail locally.
export const Kling40FlashElementSchema = Kling40ElementSchema.extend({
  type: z
    .enum(["image", "video"])
    .default("image")
    .describe(
      "Subject type, default image: an image subject takes 2-4 image_urls and no video_url; a video subject takes one video_url (3-8 s, single shot) and no image_urls, and is always a character"
    ),
});

export const Kling40FlashReferenceToVideoRequestSchema = z
  .object({
    model: z.literal("kling-4.0/flash-reference-to-video"),
    callBackUrl: z.string().url().optional(),
    input: z
      .object({
        prompt: Kling40PromptSchema.describe(
          "Video description, 1-8000 characters. Mention assets as @image_1, @image_2, ... (image_urls, in order), @video_1, @video_2, ... (video_urls) and @name (elements); every mention must match an asset in this request, otherwise the request is rejected."
        ),
        duration: Kling40FlashDurationSchema.default(5).describe(
          "Output video duration in seconds. Integer from 3 to 20. Default: 5."
        ),
        resolution: Kling40FlashResolutionSchema.default("720p").describe(
          "Output resolution. Kling 4.0 Flash only supports 720p. Default: 720p."
        ),
        aspect_ratio: Kling40AspectRatioSchema.optional().describe(
          "Output aspect ratio. Optional: if omitted, upstream uses auto when any reference asset is provided and 16:9 when none is."
        ),
        image_urls: z
          .array(Kling40MediaUrlSchema)
          .max(10)
          .default([])
          .describe(
            "Reference images, up to 10 public URLs, mentioned as @image_1, @image_2, ... in array order."
          ),
        video_urls: z
          .array(Kling40MediaUrlSchema)
          .max(5)
          .default([])
          .describe(
            "Reference videos, up to 5 public URLs, mentioned as @video_1, @video_2, .... Reference videos plus video subjects in elements cannot exceed 5, and their combined duration must be 2-20 seconds (upstream fails the task at completion otherwise; URLs are not inspected locally). Video input bills the output and the input seconds."
          ),
        keep_original_sound: z
          .boolean()
          .default(false)
          .describe(
            "Keep the reference videos' original audio; takes effect only with video_urls. Default false; without a reference video, native audio is always generated."
          ),
        elements: z
          .array(Kling40FlashElementSchema)
          .max(7)
          .default([])
          .describe(
            "Subjects used only for this task, up to 7, at most 3 of them video subjects, mentioned as @name. image_urls, video_urls and elements together cannot exceed 15 items. Standalone voices are not supported on Kling 4.0 Flash."
          ),
      })
      .strict(),
  })
  .superRefine((value, ctx) => {
    const { input } = value;
    const issue = (message: string, path: Array<string | number>) =>
      ctx.addIssue({ code: "custom", message, path: ["input", ...path] });

    input.elements.forEach((element, index) => {
      const isVideo = element.type === "video";
      const mediaMatches = isVideo
        ? element.video_url !== undefined && element.image_urls === undefined
        : element.image_urls !== undefined && element.video_url === undefined;
      if (!mediaMatches) {
        issue(
          isVideo
            ? "A video element takes one video_url and no image_urls"
            : "An image element (the default type) takes 2-4 image_urls and no video_url",
          ["elements", index]
        );
      }
      if (element.tag === undefined || element.tag === "character") return;
      if (isVideo) {
        issue("A video element is always a character subject", [
          "elements",
          index,
          "tag",
        ]);
      } else if (element.voice_url !== undefined) {
        issue("voice_url binds only to a character subject", [
          "elements",
          index,
          "voice_url",
        ]);
      }
    });

    const videoElements = input.elements.filter(
      (element) => element.type === "video"
    ).length;
    if (videoElements > 3) {
      issue("At most 3 elements can be video subjects", ["elements"]);
    }
    if (input.video_urls.length + videoElements > 5) {
      issue("video_urls and video elements together cannot exceed 5", [
        "video_urls",
      ]);
    }
    if (
      input.image_urls.length +
        input.video_urls.length +
        input.elements.length >
      15
    ) {
      issue("image_urls, video_urls and elements together cannot exceed 15", [
        "elements",
      ]);
    }

    const seen = new Set<string>();
    input.elements.forEach((element, index) => {
      const path = ["elements", index, "name"];
      if (KLING_40_RESERVED_NAME.test(element.name)) {
        issue(`${element.name} is a reserved material name`, path);
      } else if (seen.has(element.name.toLowerCase())) {
        issue(
          `${element.name} repeats a name in elements (case-insensitive)`,
          path
        );
      }
      seen.add(element.name.toLowerCase());
    });
  });

// ---------------------------------------------------------------------------
// Kling 4.5 Preview createTask models
// Docs: https://docs.kie.ai/market/kling/v4-5-preview-text-to-video
//       https://docs.kie.ai/market/kling/v4-5-preview-image-to-video
//       https://docs.kie.ai/market/kling/v4-5-preview-reference-to-video
// ---------------------------------------------------------------------------

// What every Kling 4.5 Preview generation id shares, read on 2026-12-27 from
// the image-, text- and reference-to-video docs pages: `resolution`,
// `duration`, `draft` and the rule that a draft is 480p. Each input is strict,
// as KIE documents it (`additionalProperties: false`). Sound is always
// generated: there is no audio switch.
//
// `resolution` has no zod default on purpose. KIE's default depends on
// `draft` (1080p, or 480p for a draft), and a default applied here would make
// `draft: true` with no resolution look like the refused 1080p draft.
export const Kling45PreviewResolutionSchema = z.enum(["480p", "1080p"]);
export const Kling45PreviewDurationSchema = z.number().int().min(3).max(45);
export const Kling45PreviewAspectRatioSchema = z.enum([
  "16:9",
  "9:16",
  "1:1",
  "21:9",
  "4:3",
  "3:4",
]);

const kling45PreviewResolutionField =
  Kling45PreviewResolutionSchema.optional().describe(
    "Output resolution: 480p or 1080p. Omitted, KIE uses 1080p, or 480p when draft is true; that default is KIE's and is not filled in here"
  );
const kling45PreviewDraftField = z
  .boolean()
  .default(false)
  .describe(
    "true makes a 480p draft (resolution 480p or omitted; 1080p is refused), billed like any 480p clip. Within 14 days KIE's kling-4.5-preview/draft-to-video turns it into a 1080p video; apicity has no schema or price for that id yet. A clip made with false cannot be converted later, even at 480p"
  );

const validateKling45PreviewDraft = (
  input: { resolution?: Kling45PreviewResolution; draft: boolean },
  ctx: z.RefinementCtx
): void => {
  if (input.draft && input.resolution === "1080p") {
    ctx.addIssue({
      code: "custom",
      message:
        'draft true makes a 480p draft: send resolution "480p" or omit it (KIE refuses "1080p")',
      path: ["input", "resolution"],
    });
  }
};

// The prompt limit of image- and text-to-video: 52,000 characters of English
// or 20,000 with none, a mixed prompt by the sum of the two shares. KIE does
// not define "English"; ASCII is counted as English here, in code points, as
// MachGen counts the same model's prompt.
const KLING_45_PREVIEW_PROMPT_CHARS = { english: 52000, other: 20000 } as const;

const validateKling45PreviewPrompt = (
  prompt: string,
  ctx: z.RefinementCtx
): void => {
  const { english, other } = KLING_45_PREVIEW_PROMPT_CHARS;
  let plain = 0;
  let rest = 0;
  for (const char of prompt) {
    if (char.codePointAt(0)! > 127) rest++;
    else plain++;
  }
  // plain / english + rest / other <= 1, in integers.
  if (plain * other + rest * english > english * other) {
    ctx.addIssue({
      code: "custom",
      message: `prompt is too long: KIE takes ${english} English or ${other} other characters, shared in proportion (got ${plain} and ${rest})`,
      path: ["input", "prompt"],
    });
  }
};

// Only text-to-video accepts auto alongside the six fixed aspect ratios.
export const Kling45PreviewTextToVideoAspectRatioSchema = z.enum([
  "auto",
  ...Kling45PreviewAspectRatioSchema.options,
]);

export const Kling45PreviewTextToVideoInputSchema = z
  .object({
    prompt: z
      .string()
      .min(1)
      .max(KLING_45_PREVIEW_PROMPT_CHARS.english)
      .describe(
        "Describe what to show or avoid. Use up to 52,000 English characters or 20,000 other characters. For mixed text, the sum of those two fractions must be at most one."
      ),
    aspect_ratio: Kling45PreviewTextToVideoAspectRatioSchema.default(
      "auto"
    ).describe(
      "With auto, KIE follows the aspect ratio in the prompt or uses 16:9."
    ),
    resolution: kling45PreviewResolutionField,
    duration: Kling45PreviewDurationSchema.optional().describe(
      "Output length in whole seconds, 3-45. If omitted, KIE bills the length in the prompt or 30 s if it gives none."
    ),
    draft: kling45PreviewDraftField,
  })
  .strict();

export const Kling45PreviewTextToVideoRequestSchema = z
  .object({
    model: z.literal("kling-4.5-preview/text-to-video"),
    callBackUrl: z.string().url().optional(),
    input: Kling45PreviewTextToVideoInputSchema,
  })
  .superRefine(({ input }, ctx) => {
    validateKling45PreviewDraft(input, ctx);
    validateKling45PreviewPrompt(input.prompt, ctx);
  });

// Docs: https://docs.kie.ai/market/kling/v4-5-preview-image-to-video
// The free GET /api/v1/models/kling-4.5-preview/image-to-video/schema lists the
// same fields (2026-12-27).
export const Kling45PreviewImageToVideoInputSchema = z
  .object({
    prompt: z
      .string()
      .max(KLING_45_PREVIEW_PROMPT_CHARS.english)
      .optional()
      .describe(
        "What happens in the video, including what to avoid. Optional. Up to 52,000 characters of English or 20,000 with none; in a mixed prompt, English / 52,000 + other / 20,000 must not exceed 1. A length stated here applies only when duration is omitted"
      ),
    first_frame_url: Kling40MediaUrlSchema.describe(
      "Start frame, a public http(s) URL. Required. JPG, JPEG or PNG, up to 30 MB, each side at least 300 px, aspect ratio 2:5 to 5:2. There is no aspect_ratio field"
    ),
    last_frame_url: Kling40MediaUrlSchema.optional().describe(
      "End frame, a public http(s) URL with the start frame's limits. Works only together with first_frame_url"
    ),
    resolution: kling45PreviewResolutionField,
    duration: Kling45PreviewDurationSchema.optional().describe(
      'Output length in whole seconds, 3-45. No default: omitted, the model takes the length the prompt states (for example "a 5-second video") or makes 30 s, and that length is billed'
    ),
    draft: kling45PreviewDraftField,
  })
  .strict();

export const Kling45PreviewImageToVideoRequestSchema = z
  .object({
    model: z.literal("kling-4.5-preview/image-to-video"),
    callBackUrl: z.string().url().optional(),
    input: Kling45PreviewImageToVideoInputSchema,
  })
  .superRefine(({ input }, ctx) => {
    validateKling45PreviewDraft(input, ctx);
    if (input.prompt !== undefined) {
      validateKling45PreviewPrompt(input.prompt, ctx);
    }
  });

// Matches @image_<digits> reference tags in a Kling 4.5 Preview r2v prompt.
// Docs: the underscore is required; `@image1` and `@image 1` are plain text.
const KLING_45_PREVIEW_IMAGE_TAG =
  /(?<![A-Za-z0-9_])@image_(\d+)(?![A-Za-z0-9_])/g;

// Docs: https://docs.kie.ai/market/kling/v4-5-preview-reference-to-video
// The free GET /api/v1/models/kling-4.5-preview/reference-to-video/schema
// lists the same fields (2026-12-27). Unlike image-to-video, prompt is
// required with a flat 20,000-character limit, aspect_ratio has six fixed
// values (no auto), and an omitted duration is 10 s (always 10 s when draft is
// true, even if the prompt states another length).
export const Kling45PreviewReferenceToVideoInputSchema = z
  .object({
    prompt: z
      .string()
      .min(1)
      .max(20000)
      .describe(
        "What happens in the video, including what to avoid. Required, 1-20,000 characters. Reference images in image_urls as @image_1, @image_2, ... @image_9 in array order (the underscore is required: @image1 and @image 1 are treated as plain text). Only reference images passed in image_urls. A length stated here applies only when duration is omitted and draft is false"
      ),
    image_urls: z
      .array(Kling40MediaUrlSchema)
      .min(1)
      .max(9)
      .describe(
        "Reference images, 1-9 public http(s) URLs. Required. PNG or JPEG, up to 30 MB each, width and height at least 300 px, aspect ratio 0.40-2.50 (2:5 to 5:2). Order matters: @image_1 is the first URL, @image_2 the second, and so on"
      ),
    aspect_ratio: Kling45PreviewAspectRatioSchema.default("16:9").describe(
      "Output aspect ratio (width:height). Optional, default 16:9. Supports 16:9, 9:16, 1:1, 21:9, 4:3, 3:4; auto is not supported"
    ),
    resolution: kling45PreviewResolutionField,
    duration: Kling45PreviewDurationSchema.optional().describe(
      'Output length in whole seconds, 3-45. No default: omitted, the model takes the length the prompt states (for example "a 5-second video") or makes 10 s; with draft true, an omitted duration always gives 10 s even if the prompt states another length. You are billed for the actual length'
    ),
    draft: kling45PreviewDraftField.describe(
      "true makes a 480p draft (resolution 480p or omitted; 1080p is refused), billed like any 480p clip. Every image in image_urls must be mentioned in the prompt (@image_1, @image_2, ...), even a single image, and an omitted duration always gives 10 s. Within 14 days KIE's kling-4.5-preview/draft-to-video turns it into a 1080p video; apicity has no schema or price for that id yet"
    ),
  })
  .strict();

export const Kling45PreviewReferenceToVideoRequestSchema = z
  .object({
    model: z.literal("kling-4.5-preview/reference-to-video"),
    callBackUrl: z.string().url().optional(),
    input: Kling45PreviewReferenceToVideoInputSchema,
  })
  .superRefine(({ input }, ctx) => {
    validateKling45PreviewDraft(input, ctx);

    const count = input.image_urls.length;
    const mentioned = new Set<number>();
    const invalidTags = new Set<string>();
    for (const match of input.prompt.matchAll(KLING_45_PREVIEW_IMAGE_TAG)) {
      const raw = match[1];
      const index = Number(raw);
      if (/^[1-9]\d*$/.test(raw) && index >= 1 && index <= count) {
        mentioned.add(index);
      } else if (!invalidTags.has(match[0])) {
        invalidTags.add(match[0]);
        const range = count === 1 ? "@image_1" : `@image_1 to @image_${count}`;
        ctx.addIssue({
          code: "custom",
          message: `The prompt references ${match[0]}, which is past image_urls (${count} item${count === 1 ? "" : "s"}): use ${range} in image_urls order`,
          path: ["input", "prompt"],
        });
      }
    }

    if (input.draft) {
      for (let i = 1; i <= count; i++) {
        if (!mentioned.has(i)) {
          ctx.addIssue({
            code: "custom",
            message: `The prompt must mention @image_${i}: when draft is true, every image in image_urls must be mentioned in the prompt (@image_1${count > 1 ? ` to @image_${count}` : ""})`,
            path: ["input", "prompt"],
          });
        }
      }
    }
  });

// Kling 4.0 Image, from https://docs.kie.ai/market/kling-4-0/image as read on
// 2026-11-19 (ac-i4vebc). One id covers text-to-image (no image_urls) and
// image-to-image (reference images mentioned as @image_1, @image_2, ... and
// elements as @name). `mode: "series"` makes a coherent set of images and
// requires `count` 2-10; the default mode takes `count` 1-9 (default 1).
// Reference images and elements together cannot exceed 10. Element names
// share the Kling 4.0 grammar, but only image_N and object_N are reserved
// here. The output is PNG at 2k and 4k and JPEG at 8k. KIE answers a mention
// of a missing image or element with a parameter error and creates no task,
// so mentions are not checked locally, as on the Kling 4.0 video models.
export const Kling40ImageModeSchema = z.enum(["default", "series"]);
export const Kling40ImageResolutionSchema = z.enum(["2k", "4k", "8k"]);
export const Kling40ImageAspectRatioSchema = z.enum([
  "auto",
  "9:16",
  "2:3",
  "3:4",
  "1:1",
  "4:3",
  "3:2",
  "16:9",
  "21:9",
]);

const KLING_40_IMAGE_RESERVED_NAME = /^(?:image|object)_\d+$/i;

export const Kling40ImageElementSchema = z.object({
  name: z
    .string()
    .regex(/^[\u4e00-\u9fa5A-Za-z0-9_]{1,20}$/)
    .describe(
      "Mentioned in the prompt as @name: 1-20 Chinese characters, letters, digits or underscores, unique across elements (case-insensitive). image_N and object_N are reserved"
    ),
  image_urls: z
    .array(Kling40MediaUrlSchema)
    .min(2)
    .max(4)
    .describe(
      "2-4 public images of the same subject from different angles; the first is the primary view. jpg, jpeg or png, up to 20 MB each"
    ),
  tag: Kling40ElementTagSchema.optional().describe(
    "Subject category; inferred when omitted"
  ),
  description: z.string().max(100).optional(),
});

export const Kling40ImageInputSchema = z
  .object({
    prompt: z
      .string()
      .min(1)
      .max(20000)
      .describe(
        "Image prompt (1-20000 characters). Mention reference images as @image_1, @image_2, ... in image_urls order and elements as @name; put text to render in quotation marks"
      ),
    image_urls: z
      .array(Kling40MediaUrlSchema)
      .max(10)
      .default([])
      .describe(
        "Reference images for image-to-image, up to 10 public jpg, jpeg or png URLs (20 MB each); omit for text-to-image. Each adds 0.5 credits"
      ),
    elements: z
      .array(Kling40ImageElementSchema)
      .max(10)
      .default([])
      .describe(
        "Subjects for this task only, mentioned as @name; image_urls and elements together cannot exceed 10. Each adds 0.5 credits"
      ),
    mode: Kling40ImageModeSchema.default("default").describe(
      "default: standard generation, count 1-9; series: a coherent set of images, count required, 2-10"
    ),
    resolution: Kling40ImageResolutionSchema.default("2k").describe(
      "Output resolution (default 2k); 2k and 4k usually return PNG, 8k returns JPEG"
    ),
    aspect_ratio: Kling40ImageAspectRatioSchema.default("auto").describe(
      "Output aspect ratio (default auto: the model chooses from the prompt and references)"
    ),
    count: z
      .number()
      .int()
      .min(1)
      .max(10)
      .optional()
      .describe(
        "Images to generate, each billed: 1-9 in default mode (omitted: 1), required and 2-10 in series mode"
      ),
  })
  .strict();

export const Kling40ImageRequestSchema = z
  .object({
    model: z.literal("kling-4-0/image"),
    callBackUrl: z.string().url().optional(),
    input: Kling40ImageInputSchema,
  })
  .superRefine((value, ctx) => {
    const { input } = value;
    const issue = (message: string, path: Array<string | number>) =>
      ctx.addIssue({ code: "custom", message, path: ["input", ...path] });

    if (input.image_urls.length + input.elements.length > 10) {
      issue("image_urls and elements together cannot exceed 10", ["elements"]);
    }

    if (input.mode === "series") {
      if (input.count === undefined) {
        issue("series mode requires count (2-10)", ["count"]);
      } else if (input.count < 2) {
        issue("series mode takes a count of 2-10", ["count"]);
      }
    } else if (input.count !== undefined && input.count > 9) {
      issue("default mode takes a count of 1-9", ["count"]);
    }

    const seen = new Set<string>();
    input.elements.forEach((element, index) => {
      const path = ["elements", index, "name"];
      if (KLING_40_IMAGE_RESERVED_NAME.test(element.name)) {
        issue(`${element.name} is a reserved element name`, path);
      } else if (seen.has(element.name.toLowerCase())) {
        issue(
          `${element.name} repeats a name in elements (case-insensitive)`,
          path
        );
      }
      seen.add(element.name.toLowerCase());
    });
  });

// Kling 4.0 Long Image, from https://docs.kie.ai/market/kling-4-0/long-image
// as read on 2026-11-19 (ac-zakqnf). One tall image in one of two skills:
// `ecommerce` (a product detail page from 1-3 product images, mentioned as
// @image_1..., with a `length` of short, medium or long, default medium) or
// `webpage` (a web page design, with an optional `style_image` mentioned as
// @style and `subject_image` as @subject). KIE answers a field of the other
// skill with 422, which the request schema refuses first. `length` carries
// no zod default so that a parsed webpage request does not hold one. The
// docs say the price depends only on resolution, but the feed rows and the
// pricingDesc price each skill and length separately; @apicity/cost follows
// the feed.
export const Kling40LongImageSkillSchema = z.enum(["ecommerce", "webpage"]);
export const Kling40LongImageLengthSchema = z.enum(["short", "medium", "long"]);
export const Kling40LongImageResolutionSchema = z.enum(["1k", "2k"]);

export const Kling40LongImageInputSchema = z
  .object({
    prompt: z
      .string()
      .min(1)
      .max(20000)
      .describe(
        "Prompt (1-20000 characters). ecommerce: mention product images as @image_1, @image_2, ...; webpage: mention style_image as @style and subject_image as @subject. Any @ followed by a letter, digit, underscore or Chinese character is read as a mention"
      ),
    skill: Kling40LongImageSkillSchema.describe(
      "ecommerce: a product detail page from image_urls, with length; webpage: a web page design, with optional style_image and subject_image"
    ),
    image_urls: z
      .array(Kling40MediaUrlSchema)
      .min(1)
      .max(3)
      .optional()
      .describe(
        "ecommerce only, required there: 1-3 public jpg, jpeg or png product images (20 MB each), mentioned as @image_1... Each adds 0.5 credits"
      ),
    style_image: Kling40MediaUrlSchema.optional().describe(
      "webpage only: a style reference image, mentioned as @style. Adds 0.5 credits"
    ),
    subject_image: Kling40MediaUrlSchema.optional().describe(
      "webpage only: a subject reference image kept in the output, mentioned as @subject. Adds 0.5 credits"
    ),
    length: Kling40LongImageLengthSchema.optional().describe(
      "ecommerce only: short (about 2-5 sections), medium (6-10, the default) or long (11-18)"
    ),
    resolution: Kling40LongImageResolutionSchema.default("2k").describe(
      "Output resolution, 1k or 2k (default 2k)"
    ),
  })
  .strict();

export const Kling40LongImageRequestSchema = z
  .object({
    model: z.literal("kling-4-0/long-image"),
    callBackUrl: z.string().url().optional(),
    input: Kling40LongImageInputSchema,
  })
  .superRefine((value, ctx) => {
    const { input } = value;
    const issue = (message: string, field: string) =>
      ctx.addIssue({ code: "custom", message, path: ["input", field] });
    if (input.skill === "ecommerce") {
      if (input.image_urls === undefined) {
        issue(
          "ecommerce requires image_urls (1-3 product images)",
          "image_urls"
        );
      }
      for (const field of ["style_image", "subject_image"] as const) {
        if (input[field] !== undefined) {
          issue(`${field} is webpage only`, field);
        }
      }
    } else {
      for (const field of ["image_urls", "length"] as const) {
        if (input[field] !== undefined) {
          issue(`${field} is ecommerce only`, field);
        }
      }
    }
  });

export const GrokTextToImageRequestSchema = z.object({
  model: z.literal("grok-imagine/text-to-image"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    aspect_ratio: z.enum(["2:3", "3:2", "1:1", "16:9", "9:16"]).default("16:9"),
    nsfw_checker: z.boolean().default(false),
    enable_pro: z.boolean().optional(),
  }),
});

export const Qwen2TextToImageRequestSchema = z.object({
  model: z.literal("qwen2/text-to-image"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    image_size: Qwen2ImageSizeSchema.default("16:9"),
    seed: z.number().int().optional(),
    output_format: z.enum(["jpeg", "png"]).default("png"),
    nsfw_checker: z.boolean().default(false),
  }),
});

export const Qwen2ImageEditRequestSchema = z.object({
  model: z.literal("qwen2/image-edit"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(800),
    image_url: z.string().min(1),
    image_size: z
      .enum(["1:1", "2:3", "3:2", "3:4", "4:3", "9:16", "16:9", "21:9"])
      .default("16:9"),
    output_format: z.enum(["jpeg", "png"]).default("png"),
    seed: z.number().multipleOf(1).optional(),
    nsfw_checker: z.boolean().default(false),
  }),
});

// Qwen Image 2.1 shares one input vocabulary across both tasks (aspect_ratio
// with resolution tiers 1K/2K, native transparency, prompt enhancement), so
// the enums are declared once. Docs under
// https://docs.kie.ai/market/qwen2-1/.
export const Qwen21AspectRatioSchema = z.enum([
  "1:1",
  "4:3",
  "3:4",
  "3:2",
  "2:3",
  "16:9",
  "9:16",
  "21:9",
  "9:21",
]);

export const Qwen21ResolutionSchema = z.enum(["1K", "2K"]);

export const Qwen21BackgroundSchema = z.enum(["opaque", "transparent"]);

export const Qwen21OutputFormatSchema = z.enum(["png", "webp", "jpeg"]);

const qwen21SharedInputShape = {
  resolution: Qwen21ResolutionSchema.default("1K"),
  background: Qwen21BackgroundSchema.default("opaque"),
  output_format: Qwen21OutputFormatSchema.default("png"),
  enhance_prompt: z.boolean().default(true),
  seed: z.number().int().optional(),
  nsfw_checker: z.boolean().default(false),
};

// Docs: https://docs.kie.ai/market/qwen2-1/text-to-image
export const Qwen21TextToImageRequestSchema = z.object({
  model: z.literal("qwen2-1/text-to-image"),
  callBackUrl: z.string().url().optional(),
  input: z
    .object({
      prompt: z.string().min(1).max(5000),
      aspect_ratio: Qwen21AspectRatioSchema.default("1:1"),
      ...qwen21SharedInputShape,
    })
    .strict(),
});

// In local-edit mode the mask must pair with exactly one reference image and
// cannot combine with a transparent background — kie answers 422 to either
// violation, so both are guarded here rather than left to the transport.
const refineQwen21Mask = (
  value: {
    input: {
      image_urls: string[];
      mask_url?: string;
      background?: string;
    };
  },
  ctx: z.RefinementCtx
) => {
  if (value.input.mask_url === undefined) return;
  if (value.input.image_urls.length !== 1) {
    ctx.addIssue({
      code: "custom",
      message:
        "mask_url requires exactly one image_urls entry (local-edit mode)",
      path: ["input", "mask_url"],
    });
  }
  if (value.input.background === "transparent") {
    ctx.addIssue({
      code: "custom",
      message: "mask_url cannot be combined with background transparent",
      path: ["input", "background"],
    });
  }
};

// Docs: https://docs.kie.ai/market/qwen2-1/image-to-image
export const Qwen21ImageToImageRequestSchema = z
  .object({
    model: z.literal("qwen2-1/image-to-image"),
    callBackUrl: z.string().url().optional(),
    input: z
      .object({
        image_urls: z.array(z.string().url()).min(1).max(10),
        prompt: z.string().min(1).max(5000),
        mask_url: z.string().url().optional(),
        aspect_ratio: z
          .union([z.literal("auto"), Qwen21AspectRatioSchema])
          .default("auto"),
        ...qwen21SharedInputShape,
      })
      .strict(),
  })
  .superRefine(refineQwen21Mask);

const qwen3SharedInputShape = {
  prompt: z.string().max(5000),
  image_size: Qwen3ImageSizeSchema.default("16:9"),
  output_format: Qwen3OutputFormatSchema.default("png"),
  prompt_extend: z.boolean().default(true),
  nsfw_checker: z.boolean().default(false),
  negative_prompt: z.string().max(5000).optional(),
  seed: z.number().int().min(0).max(2147483647).default(1),
};

const Qwen3TextToImageInputSchema = z
  .object({
    ...qwen3SharedInputShape,
    resolution: Qwen3ResolutionSchema.optional(),
  })
  .strict();

const Qwen3ImageToImageInputSchema = z
  .object({
    ...qwen3SharedInputShape,
    image_urls: z.array(z.string().url()).min(1).max(3),
    resolution: Qwen3ResolutionSchema.default("1K"),
  })
  .strict();

// Docs: https://docs.kie.ai/market/qwen3/text-to-image
export const Qwen3TextToImageRequestSchema = z.object({
  model: z.literal("qwen3/text-to-image"),
  callBackUrl: z.string().url().optional(),
  input: Qwen3TextToImageInputSchema,
});

// Docs: https://docs.kie.ai/market/qwen3/image-to-image
export const Qwen3ImageToImageRequestSchema = z.object({
  model: z.literal("qwen3/image-to-image"),
  callBackUrl: z.string().url().optional(),
  input: Qwen3ImageToImageInputSchema,
});

// Docs: https://docs.kie.ai/market/qwen3-pro/text-to-image
export const Qwen3ProTextToImageRequestSchema = z.object({
  model: z.literal("qwen3/pro-text-to-image"),
  callBackUrl: z.string().url().optional(),
  input: Qwen3TextToImageInputSchema,
});

// Docs: https://docs.kie.ai/market/qwen3-pro/image-to-image
export const Qwen3ProImageToImageRequestSchema = z.object({
  model: z.literal("qwen3/pro-image-to-image"),
  callBackUrl: z.string().url().optional(),
  input: Qwen3ImageToImageInputSchema,
});

// Unversioned Qwen v1 createTask models (enum-only; alias stays digit-required).
// Docs: https://docs.kie.ai/market/qwen/text-to-image
export const QwenTextToImageRequestSchema = z.object({
  model: z.literal("qwen/text-to-image"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    // Docs and KIE's live /models/qwen/text-to-image/schema (2026-10-16) give
    // image_size no default: "The size of the generated image. Set this field
    // explicitly." It is still not required. The 2026-09-10 docs defaulted it
    // to square_hd.
    image_size: QwenImageSizeSchema.optional(),
    num_inference_steps: z.number().min(2).max(250).default(30),
    seed: z.number().int().optional(),
    guidance_scale: z.number().min(0).max(20).default(2.5),
    enable_safety_checker: z.boolean().optional(),
    output_format: z.enum(["png", "jpeg"]).default("png"),
    negative_prompt: z.string().max(500).optional(),
    acceleration: QwenAccelerationSchema.default("none"),
    nsfw_checker: z.boolean().default(false),
  }),
});

// Docs: https://docs.kie.ai/market/qwen/image-edit
export const QwenImageEditRequestSchema = z.object({
  model: z.literal("qwen/image-edit"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    prompt: z.string().min(1).max(2000),
    // File URL after upload (jpeg/png/webp, max 10 MB) — not file content.
    image_url: z.string().min(1),
    acceleration: QwenAccelerationSchema.default("none"),
    image_size: QwenImageSizeSchema.default("landscape_4_3"),
    // OpenAPI declares number with step 1; max 49 (not 250 like t2i/i2i).
    num_inference_steps: z.number().min(2).max(49).default(25),
    seed: z.number().int().optional(),
    guidance_scale: z.number().min(0).max(20).default(4),
    sync_mode: z.boolean().optional(),
    // Numeric-string enum per OpenAPI (`"1"` | `"2"` | `"3"` | `"4"`).
    num_images: QwenImageEditNumImagesSchema.optional(),
    enable_safety_checker: z.boolean().optional(),
    output_format: z.enum(["jpeg", "png"]).default("png"),
    negative_prompt: z.string().max(500).optional(),
    nsfw_checker: z.boolean().default(false),
  }),
});

// Docs: https://docs.kie.ai/market/qwen/image-to-image
export const QwenImageToImageRequestSchema = z.object({
  model: z.literal("qwen/image-to-image"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    // File URL after upload (jpeg/png/webp, max 10 MB) — not file content.
    image_url: z.string().min(1),
    strength: z.number().min(0).max(1).default(0.8),
    output_format: z.enum(["png", "jpeg"]).default("png"),
    acceleration: QwenAccelerationSchema.default("none"),
    negative_prompt: z.string().max(500).optional(),
    seed: z.number().int().optional(),
    num_inference_steps: z.number().min(2).max(250).default(30),
    guidance_scale: z.number().min(0).max(20).default(2.5),
    enable_safety_checker: z.boolean().optional(),
    nsfw_checker: z.boolean().default(false),
  }),
});

export const GrokImageToImageRequestSchema = z.object({
  model: z.literal("grok-imagine/image-to-image"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().max(390000).optional(),
    image_urls: z.array(z.string()).min(1).max(5),
    nsfw_checker: z.boolean().default(false),
  }),
});

export const GrokTextToVideoRequestSchema = z.object({
  model: z.literal("grok-imagine/text-to-video"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    aspect_ratio: GrokTextToVideoAspectRatioSchema.optional(),
    mode: GrokTextToVideoModeSchema.optional(),
    duration: GrokTextToVideoDurationSchema.optional(),
    resolution: GrokImagineResolutionSchema.optional(),
    nsfw_checker: z.boolean().default(false),
  }),
});

export const GrokImageToVideoRequestSchema = z
  .object({
    model: z.literal("grok-imagine/image-to-video"),
    callBackUrl: z.string().url().optional(),
    input: z.object({
      prompt: z.string().max(4096).optional(),
      image_urls: z
        .array(GrokImagineImageUrlSchema)
        .min(1)
        .max(7, "grok-imagine/image-to-video accepts at most 7 image_urls")
        .optional(),
      task_id: z.string().min(1).max(100).optional(),
      index: z.number().int().min(0).max(5).default(0),
      mode: GrokImageToVideoModeSchema.default("normal"),
      duration: GrokImageToVideoDurationSchema.default(6),
      resolution: GrokImagineResolutionSchema.default("480p"),
      aspect_ratio: GrokImageToVideoAspectRatioSchema.default("16:9"),
      nsfw_checker: z.boolean().default(false),
    }),
  })
  .superRefine((v, ctx) => {
    const hasImageUrls = Boolean(v.input.image_urls?.length);
    const hasTaskId = Boolean(v.input.task_id);

    if (hasImageUrls === hasTaskId) {
      ctx.addIssue({
        code: "custom",
        message:
          "grok-imagine/image-to-video requires exactly one of image_urls or task_id",
        path: ["input", "image_urls"],
      });
    }

    if (hasImageUrls && v.input.mode === "spicy") {
      ctx.addIssue({
        code: "custom",
        message:
          "grok-imagine/image-to-video spicy mode is unavailable with external image_urls",
        path: ["input", "mode"],
      });
    }

    if (
      v.input.resolution === "1080p" &&
      (v.input.image_urls?.length ?? 0) > 1
    ) {
      ctx.addIssue({
        code: "custom",
        message:
          "grok-imagine/image-to-video accepts exactly 1 image_url at 1080p",
        path: ["input", "image_urls"],
      });
    }
  });

// A mid-video keyframe: an image pinned at timestamp_s seconds.
export const GrokVideo15KeyframeSchema = z.object({
  url: z.string().describe("Keyframe image URL"),
  timestamp_s: z
    .number()
    .positive()
    .describe(
      "Seconds into the video, greater than 0 and less than duration; keyframes at least 1/3 s apart"
    ),
});

// Docs: https://docs.kie.ai/market/grok-imagine/1-5-preview
// The frame controls (first_frame_url, last_frame_url, loop_url, keyframes)
// arrived on 2026-10-22 and exist only on this slug, not on the
// grok-imagine/* suite slugs. The docs added 1080p by 2026-10-25, with one
// image only at that resolution, and now default nsfw_checker to false.
export const GrokVideo15PreviewInputSchema = z.object({
  prompt: z.string().max(4096).optional(),
  image_urls: z.array(z.string()).min(1),
  aspect_ratio: GrokVideo15AspectRatioSchema.default("auto"),
  resolution: GrokImagineResolutionSchema.default("480p"),
  duration: z.number().int().min(1).max(15).default(8),
  first_frame_url: z
    .string()
    .optional()
    .describe("First-frame image URL; can be sent with image_urls"),
  last_frame_url: z.string().optional().describe("Last-frame image URL"),
  loop_url: z
    .string()
    .optional()
    .describe(
      "One image URL used as both the first and the last frame; cannot be combined with a different first_frame_url or last_frame_url"
    ),
  keyframes: z
    .array(GrokVideo15KeyframeSchema)
    .max(4)
    .optional()
    .describe(
      "Up to 4 mid-video keyframes, each an image url pinned at timestamp_s seconds"
    ),
  enable_audio: z
    .boolean()
    .default(true)
    .describe(
      "Generate an audio track (default true; false returns a video without one)"
    ),
  nsfw_checker: z.boolean().default(false),
});

// KIE's docs put each keyframe strictly inside the clip and at least 1/3 s
// from the next, forbid pairing loop_url with a different end frame, and
// allow one image at 1080p. The guard checks all four before an OTP is spent.
export const GrokVideo15PreviewRequestSchema = z
  .object({
    model: z.literal("grok-imagine-video-1-5-preview"),
    callBackUrl: z.string().optional(),
    input: GrokVideo15PreviewInputSchema,
  })
  .superRefine((v, ctx) => {
    const { duration, keyframes = [], loop_url } = v.input;

    keyframes.forEach(({ timestamp_s }, index) => {
      if (timestamp_s >= duration) {
        ctx.addIssue({
          code: "custom",
          message: `keyframe timestamp_s must be less than duration (${duration}s)`,
          path: ["input", "keyframes", index, "timestamp_s"],
        });
      }
    });

    const times = keyframes
      .map(({ timestamp_s }) => timestamp_s)
      .sort((a, b) => a - b);
    // The epsilon absorbs float error in exact thirds such as 2/3 - 1/3.
    if (times.some((t, i) => i > 0 && t - times[i - 1] < 1 / 3 - 1e-9)) {
      ctx.addIssue({
        code: "custom",
        message: "keyframes must be at least 1/3 second apart",
        path: ["input", "keyframes"],
      });
    }

    for (const field of ["first_frame_url", "last_frame_url"] as const) {
      const frame = v.input[field];
      if (loop_url !== undefined && frame !== undefined && frame !== loop_url) {
        ctx.addIssue({
          code: "custom",
          message: `loop_url cannot be combined with a different ${field}`,
          path: ["input", field],
        });
      }
    }

    if (v.input.resolution === "1080p" && v.input.image_urls.length > 1) {
      ctx.addIssue({
        code: "custom",
        message:
          "grok-imagine-video-1-5-preview accepts exactly 1 image_url at 1080p",
        path: ["input", "image_urls"],
      });
    }
  });

export const GrokVideoExtendRequestSchema = z.object({
  model: z.literal("grok-imagine/extend"),
  callBackUrl: z.string().optional(),
  // Top-level cost hint naming the source video's resolution (recording sends
  // "480p"); retains the evidence-backed legacy resolution vocabulary.
  resolution: GrokImagineLegacyResolutionSchema.optional(),
  input: z.object({
    task_id: z.string().min(1).max(100),
    prompt: z.string().min(1).max(5000),
    // Current evidence accepts fractional positions and rejects omission.
    // KIE applies no usable default, so preserve the required number as sent.
    extend_at: z.number().min(0),
    extend_times: GrokImagineDurationSchema,
  }),
});

// The docs (re-read 2026-11-19, ac-xnzcl4) take `input.resolution`, the
// target: 720p (default) or 1080p. The source is the referenced
// grok-imagine/text-to-video or image-to-video task's resolution, which the
// request does not carry; KIE prices each source-to-target pair.
// Docs: https://docs.kie.ai/market/grok-imagine/upscale
export const GrokVideoUpscaleResolutionSchema = z.enum(["720p", "1080p"]);

export const GrokVideoUpscaleRequestSchema = z.object({
  model: z.literal("grok-imagine/upscale"),
  callBackUrl: z.string().optional(),
  input: z.object({
    task_id: z.string().min(1).max(100),
    resolution: GrokVideoUpscaleResolutionSchema.default("720p"),
  }),
});

// Creates an image from a required prompt and aspect ratio.
// Docs: https://docs.kie.ai/market/grok-imagine-image-2-0/text-to-image
export const GrokImagineImage2TextToImageRequestSchema = z.object({
  model: z.literal("grok-imagine-image-2-0/text-to-image"),
  callBackUrl: z.string().url().optional(),
  input: z
    .object({
      prompt: z.string().min(1),
      aspect_ratio: z.enum(["1:1", "2:3", "3:2", "16:9", "9:16"]),
    })
    .strict(),
});

// Results include `segments[]` entries shaped as `{ maskUrl, name, index }`.
// The docs (re-read 2026-11-19, ac-mtdgxe) take `input` as oneOf { task_id }
// (an existing grok-imagine-image-2-0/text-to-image task) or { image_url } (a
// direct image URL). The input stays a plain object so consumers can read
// `.shape`; the request-level refinement takes exactly one of the two.
// Docs: https://docs.kie.ai/market/grok-imagine-image-2-0/segment-map
export const GrokImagineImage2SegmentMapInputSchema = z
  .object({
    task_id: z
      .string()
      .min(1)
      .optional()
      .describe(
        "ID of an existing grok-imagine-image-2-0/text-to-image task; exactly one of task_id or image_url"
      ),
    image_url: z
      .string()
      .url()
      .regex(/^https?:\/\/.+/, "Expected a public http(s) URL")
      .optional()
      .describe(
        "Public http(s) URL of the image to segment; exactly one of task_id or image_url"
      ),
  })
  .strict();

export const GrokImagineImage2SegmentMapRequestSchema = z
  .object({
    model: z.literal("grok-imagine-image-2-0/segment-map"),
    callBackUrl: z.string().url().optional(),
    input: GrokImagineImage2SegmentMapInputSchema,
  })
  .superRefine((v, ctx) => {
    const hasTask = v.input.task_id !== undefined;
    const hasImage = v.input.image_url !== undefined;
    if (hasTask && hasImage) {
      ctx.addIssue({
        code: "custom",
        message:
          "grok-imagine-image-2-0/segment-map takes task_id or image_url, not both",
        path: ["input", "image_url"],
      });
    } else if (!hasTask && !hasImage) {
      ctx.addIssue({
        code: "custom",
        message:
          "grok-imagine-image-2-0/segment-map requires task_id or image_url",
        path: ["input", "task_id"],
      });
    }
  });

// Edits 1-5 reference images. KIE re-pointed this id by 2026-11-19
// (ac-sb6m5h): its page is now .../grok-imagine-image-2-0/image-to-image,
// titled "Grok Imagine Image 2.0 Image Edit", and takes a prompt (up to 8,000
// characters), a required aspect_ratio and required image_urls. The old
// task_id + mask_indexs form moved to grok-imagine-image-2-0/segment-edit
// (documented on .../image-edit); a free probe of the old body on this id
// answered 422 "image_urls is required".
// Docs: https://docs.kie.ai/market/grok-imagine-image-2-0/image-to-image
export const GrokImagineImage2ImageEditAspectRatioSchema = z.enum([
  "1:1",
  "2:3",
  "3:2",
  "16:9",
  "9:16",
  "auto",
]);

export const GrokImagineImage2ImageEditRequestSchema = z.object({
  model: z.literal("grok-imagine-image-2-0/image-edit"),
  callBackUrl: z.string().url().optional(),
  input: z
    .object({
      prompt: z.string().min(1).max(8000),
      aspect_ratio: GrokImagineImage2ImageEditAspectRatioSchema,
      image_urls: z.array(z.string().url()).min(1).max(5),
    })
    .strict(),
});

// Segment-aware edit of an existing task. Kie's doc slug and its model id
// disagree for this one: the page at .../grok-imagine-image-2-0/image-edit is
// titled "Grok Imagine Image 2.0 Segment Edit" and documents this id, while
// .../grok-imagine-image-2-0/segment-edit is a 404. Confirmed live rather than
// from the slug: `createTask` with `input: {}` answers 500 "This field is
// required" for this id and 422 "The model name you specified is not
// supported" for an unknown sibling.
//
// `mask_indexs` entries are the `index` values of the segment-map result,
// which counts its segments from 0 (index 0 is usually the main subject). The
// docs read on 2026-11-19 give `items.minimum: 0` ("0-based"); the 2026-08-28
// page said `minimum: 1`, and a recorded segment-edit sent index 0
// (ac-4asuok).
// Docs: https://docs.kie.ai/market/grok-imagine-image-2-0/image-edit
export const GrokImagineImage2SegmentEditRequestSchema = z.object({
  model: z.literal("grok-imagine-image-2-0/segment-edit"),
  callBackUrl: z.string().url().optional(),
  input: z
    .object({
      prompt: z.string().min(1),
      task_id: z.string().min(1),
      mask_indexs: z.array(z.number().int().min(0)).min(1).optional(),
    })
    .strict(),
});

export const NanoBananaProRequestSchema = z.object({
  model: z.literal("nano-banana-pro"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1),
    image_input: z.array(z.string()).max(8).optional(),
    aspect_ratio: z
      .enum([
        "1:1",
        "2:3",
        "3:2",
        "3:4",
        "4:3",
        "4:5",
        "5:4",
        "9:16",
        "16:9",
        "21:9",
        "auto",
      ])
      .default("16:9"),
    resolution: NanoBananaResolutionSchema.default("2K"),
    output_format: NanoBananaOutputFormatSchema.optional(),
  }),
});

// Inner input schema kept unrefined so callers can walk `.shape` for slot
// introspection (see Seedance2InputSchema for full rationale).
export const Seedance2FastInputSchema = z.object({
  prompt: z.string().min(3).max(20000),
  first_frame_url: z.string().optional(),
  last_frame_url: z.string().optional(),
  reference_image_urls: z.array(z.string()).max(9).optional(),
  reference_video_urls: z.array(z.string()).max(3).optional(),
  reference_audio_urls: z.array(z.string()).max(3).optional(),
  /** @deprecated */
  return_last_frame: z.boolean().optional(),
  generate_audio: z.boolean().optional(),
  resolution: z.enum(["480p", "720p"]).optional(),
  aspect_ratio: z
    .enum(["1:1", "4:3", "3:4", "16:9", "9:16", "21:9", "adaptive"])
    .optional(),
  duration: z.number().int().min(4).max(15).default(5),
  web_search: z.boolean().optional(),
  nsfw_checker: z.boolean().default(false),
});

const Seedance2FastRequestObjectSchema = z.object({
  model: z.literal("bytedance/seedance-2-fast"),
  callBackUrl: z.string().optional(),
  input: Seedance2FastInputSchema,
});

// Mirrors the bytedance/seedance-2 mutual-exclusion rule — fast variant
// shares the input shape and the same documented constraint that
// first/last frames and multimodal references are mutually exclusive.
export const Seedance2FastRequestSchema =
  Seedance2FastRequestObjectSchema.refine(
    (v) => {
      const hasReference =
        (v.input.reference_image_urls?.length ?? 0) > 0 ||
        (v.input.reference_video_urls?.length ?? 0) > 0 ||
        (v.input.reference_audio_urls?.length ?? 0) > 0;
      const hasFrame =
        Boolean(v.input.first_frame_url) || Boolean(v.input.last_frame_url);
      return !(hasReference && hasFrame);
    },
    {
      message:
        "bytedance/seedance-2-fast does not accept reference_image_urls, reference_video_urls, or reference_audio_urls combined with first_frame_url or last_frame_url (these scenarios are mutually exclusive)",
      path: ["input", "reference_image_urls"],
    }
  );

// Inner input schema kept unrefined so callers (e.g. videocity) can walk
// `.shape` for slot-constraint introspection — wrapping the request in
// `.refine()` below turns it into ZodEffects and hides `.shape`.
export const Seedance2InputSchema = z.object({
  prompt: z.string().min(3).max(20000),
  first_frame_url: z.string().optional(),
  last_frame_url: z.string().optional(),
  reference_image_urls: z.array(z.string()).max(9).optional(),
  reference_video_urls: z.array(z.string()).max(3).optional(),
  reference_audio_urls: z.array(z.string()).max(3).optional(),
  /** @deprecated */
  return_last_frame: z.boolean().optional(),
  generate_audio: z.boolean().optional(),
  // "4k" is lowercase, matching the enum kie documents at
  // https://docs.kie.ai/market/bytedance/seedance-2
  // (["480p","720p","1080p","4k"]) — that page is the authority for this
  // member. The uppercase "4K" from the pricing page label is rejected on the
  // wire: createTask answered {"code":422,"msg":"Invalid resolution"} when it
  // was tried live on 2026-08-06 (ac-8cfo6r WI-4, first attempt). That 422 was
  // not retained as a committed fixture — the recording behind
  // tests/integration/kie-bytedance-seedance-2-4k.test.ts holds the accepted
  // "4k" request only.
  resolution: z.enum(["480p", "720p", "1080p", "4k"]).optional(),
  aspect_ratio: z
    .enum(["1:1", "4:3", "3:4", "16:9", "9:16", "21:9", "adaptive"])
    .optional(),
  duration: z.number().int().min(4).max(15).default(5),
  web_search: z.boolean().optional(),
  nsfw_checker: z.boolean().default(false),
});

const Seedance2RequestObjectSchema = z.object({
  model: z.literal("bytedance/seedance-2"),
  callBackUrl: z.string().optional(),
  input: Seedance2InputSchema,
});

// Per Kie docs, bytedance/seedance-2 has three mutually exclusive scenarios:
// Image-to-Video (first frame), Image-to-Video (first + last frames), and
// Multimodal Reference-to-Video (any of reference_image_urls /
// reference_video_urls / reference_audio_urls). Mixing first/last frames
// with any reference_* field returns "The reference video and the first
// and last frames are mutually exclusive, and only one scene can be
// selected" from createTask. Enforce at the SDK boundary.
export const Seedance2RequestSchema = Seedance2RequestObjectSchema.refine(
  (v) => {
    const hasReference =
      (v.input.reference_image_urls?.length ?? 0) > 0 ||
      (v.input.reference_video_urls?.length ?? 0) > 0 ||
      (v.input.reference_audio_urls?.length ?? 0) > 0;
    const hasFrame =
      Boolean(v.input.first_frame_url) || Boolean(v.input.last_frame_url);
    return !(hasReference && hasFrame);
  },
  {
    message:
      "bytedance/seedance-2 does not accept reference_image_urls, reference_video_urls, or reference_audio_urls combined with first_frame_url or last_frame_url (these scenarios are mutually exclusive)",
    path: ["input", "reference_image_urls"],
  }
);

const Seedance25MediaReferenceSchema = z.string().refine((value) => {
  if (value.startsWith("asset://")) {
    return /^asset:\/\/[^\s]+$/.test(value);
  }

  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}, "Expected a valid media URL or non-empty asset:// reference");

// omni_reference_task_type, documented for Seedance 2.5 and 2.5 Flash
// (docs.kie.ai, read 2026-11-19): it names the task type of a multimodal
// reference request instead of leaving it to automatic detection.
export const Seedance25OmniReferenceTaskTypeSchema = z.enum([
  "auto",
  "reference",
  "edit",
  "extend",
]);

// The input is intentionally kept as a plain object so schema consumers can
// inspect `.shape`; request-level scenario rules live on the outer schema.
export const Seedance25InputSchema = z.object({
  prompt: z.string().max(30000).optional(),
  first_frame_url: Seedance25MediaReferenceSchema.optional(),
  last_frame_url: Seedance25MediaReferenceSchema.optional(),
  reference_image_urls: z
    .array(Seedance25MediaReferenceSchema)
    .max(30)
    .optional(),
  reference_video_urls: z
    .array(Seedance25MediaReferenceSchema)
    .max(10)
    .optional(),
  reference_audio_urls: z
    .array(Seedance25MediaReferenceSchema)
    .max(10)
    .optional(),
  omni_reference_task_type: Seedance25OmniReferenceTaskTypeSchema.optional(),
  return_last_frame: z.boolean().default(false),
  // KIE's default is true, but every recorded run sent false, so the schema
  // defaults to false (operator decision, 2026-10-25). createTask sends the
  // request as written, so an omitted field still gets KIE's true.
  generate_audio: z.boolean().default(false),
  // 4k since 2026-11-19 (docs.kie.ai and the price feed, ac-vggwxn): 3840x2160
  // at 16:9, encoded as H.265 (HEVC) 10-bit.
  resolution: z
    .enum(["480p", "720p", "1080p", "4k"])
    .default("720p")
    .describe(
      "Output resolution (default 720p); 4k is 3840x2160 at 16:9, H.265 (HEVC) 10-bit"
    ),
  aspect_ratio: z
    .enum(["1:1", "4:3", "3:4", "16:9", "9:16", "21:9", "adaptive"])
    .default("adaptive")
    .describe(
      "Output aspect ratio (default adaptive); first_frame_url or last_frame_url requires adaptive"
    ),
  duration: z
    .union([z.literal(-1), z.number().int().min(4).max(30)])
    .default(5),
  output_format: z.enum(["mp4", "mov"]).default("mp4"),
  web_search: z.boolean().optional(),
  draft: z.boolean().default(false),
  nsfw_checker: z.boolean().default(false),
});

const Seedance25RequestObjectSchema = z.object({
  model: z.literal("bytedance/seedance-2-5"),
  callBackUrl: z.string().url().optional(),
  input: Seedance25InputSchema,
});

const SEEDANCE_25_REFERENCE_FIELDS = [
  "reference_image_urls",
  "reference_video_urls",
  "reference_audio_urls",
] as const;

interface Seedance25ScenarioInput {
  prompt?: string;
  first_frame_url?: string;
  last_frame_url?: string;
  reference_image_urls?: string[];
  reference_video_urls?: string[];
  reference_audio_urls?: string[];
  omni_reference_task_type?: z.infer<
    typeof Seedance25OmniReferenceTaskTypeSchema
  >;
  aspect_ratio: string;
  duration?: number;
}

function hasSeedance25Reference(input: Seedance25ScenarioInput): boolean {
  return SEEDANCE_25_REFERENCE_FIELDS.some(
    (field) => (input[field]?.length ?? 0) > 0
  );
}

// Seedance 2.5, 2.6 and their Flash models document the same three exclusive
// scenarios: first frame, first and last frames, and multimodal reference.
// On 2.5 and 2.5 Flash, named by adaptiveFrameLabel, a frame request also
// takes only the adaptive aspect ratio; the 2.6 pages state no such rule.
function addSeedance25ScenarioIssues(
  input: Seedance25ScenarioInput,
  ctx: z.RefinementCtx,
  adaptiveFrameLabel?: string
): void {
  const hasFirstFrame = Boolean(input.first_frame_url);
  const hasLastFrame = Boolean(input.last_frame_url);
  const hasFrame = hasFirstFrame || hasLastFrame;

  if (hasLastFrame && !hasFirstFrame) {
    ctx.addIssue({
      code: "custom",
      message: "last_frame_url requires first_frame_url",
      path: ["input", "last_frame_url"],
    });
  }

  if (!hasFrame) {
    return;
  }

  if (adaptiveFrameLabel && input.aspect_ratio !== "adaptive") {
    ctx.addIssue({
      code: "custom",
      message: `${adaptiveFrameLabel} first-frame and first-last-frame tasks only support adaptive aspect ratio`,
      path: ["input", "aspect_ratio"],
    });
  }

  for (const field of SEEDANCE_25_REFERENCE_FIELDS) {
    if ((input[field]?.length ?? 0) > 0) {
      ctx.addIssue({
        code: "custom",
        message: `${field} cannot be combined with first_frame_url or last_frame_url`,
        path: ["input", field],
      });
    }
  }
}

// With no frame and no reference the request is text-to-video, which has
// nothing to generate from without a prompt.
function addSeedancePromptIssue(
  input: Seedance25ScenarioInput,
  ctx: z.RefinementCtx,
  label: string
): void {
  if (input.first_frame_url || input.prompt || hasSeedance25Reference(input)) {
    return;
  }
  ctx.addIssue({
    code: "custom",
    message: `${label} text-to-video requires prompt`,
    path: ["input", "prompt"],
  });
}

// Seedance 2.5, 2.6 and their Flash models document the same
// omni_reference_task_type rules: it takes effect only with reference
// materials (KIE rejects it on text-to-video and frame requests), edit and
// extend need a reference video and the adaptive aspect ratio, and edit also
// needs duration -1.
function addSeedance25OmniReferenceIssues(
  input: Seedance25ScenarioInput,
  ctx: z.RefinementCtx
): void {
  const taskType = input.omni_reference_task_type;
  if (taskType === undefined) return;
  if (!hasSeedance25Reference(input)) {
    ctx.addIssue({
      code: "custom",
      message:
        "omni_reference_task_type requires reference_image_urls, reference_video_urls or reference_audio_urls",
      path: ["input", "omni_reference_task_type"],
    });
    return;
  }
  if (taskType !== "edit" && taskType !== "extend") return;
  if ((input.reference_video_urls?.length ?? 0) === 0) {
    ctx.addIssue({
      code: "custom",
      message: `omni_reference_task_type ${taskType} requires reference_video_urls`,
      path: ["input", "reference_video_urls"],
    });
  }
  if (input.aspect_ratio !== "adaptive") {
    ctx.addIssue({
      code: "custom",
      message: `omni_reference_task_type ${taskType} requires adaptive aspect_ratio`,
      path: ["input", "aspect_ratio"],
    });
  }
  if (taskType === "edit" && input.duration !== -1) {
    ctx.addIssue({
      code: "custom",
      message: "omni_reference_task_type edit requires duration -1",
      path: ["input", "duration"],
    });
  }
}

export const Seedance25RequestSchema =
  Seedance25RequestObjectSchema.superRefine((value, ctx) => {
    const { input } = value;
    if (input.draft && input.resolution !== "480p") {
      ctx.addIssue({
        code: "custom",
        message: "Seedance 2.5 draft mode requires 480p resolution",
        path: ["input", "resolution"],
      });
    }
    addSeedance25ScenarioIssues(input, ctx, "Seedance 2.5");
    addSeedance25OmniReferenceIssues(input, ctx);
  });

export const Seedance25DraftInputSchema = z.object({
  draft_task_id: z.string().min(1),
  resolution: z.literal("1080p"),
  output_format: z.enum(["mp4", "mov"]).optional(),
  return_last_frame: z.boolean().default(false),
  nsfw_checker: z.boolean().default(false),
});

export const Seedance25DraftRequestSchema = z.object({
  model: z.literal("bytedance/seedance-2-5-draft"),
  callBackUrl: z.string().url().optional(),
  input: Seedance25DraftInputSchema,
});

// Seedance 2.5 Flash, from https://docs.kie.ai/market/bytedance/seedance-2-5-flash
// as read on 2026-11-19 (ac-zrziuf). It takes the Seedance 2.5 fields with
// lower limits: a 20480-character prompt, up to 10 reference images, 5 videos
// and 5 audio clips, 480p or 720p only, and no draft mode. duration has no
// default: an omitted duration lets the model choose, and KIE bills the
// length it generates.
export const Seedance25FlashInputSchema = z.object({
  prompt: z.string().max(20480).optional(),
  first_frame_url: Seedance25MediaReferenceSchema.optional(),
  last_frame_url: Seedance25MediaReferenceSchema.optional(),
  reference_image_urls: z
    .array(Seedance25MediaReferenceSchema)
    .max(10)
    .optional(),
  reference_video_urls: z
    .array(Seedance25MediaReferenceSchema)
    .max(5)
    .optional(),
  reference_audio_urls: z
    .array(Seedance25MediaReferenceSchema)
    .max(5)
    .optional(),
  omni_reference_task_type: Seedance25OmniReferenceTaskTypeSchema.optional(),
  return_last_frame: z.boolean().default(false),
  // KIE's default is true. This follows the Seedance 2.5 default of false
  // (operator decision, 2026-10-25); createTask sends the request as
  // written, so an omitted field still gets KIE's true.
  generate_audio: z.boolean().default(false),
  resolution: z.enum(["480p", "720p"]).default("720p"),
  aspect_ratio: z
    .enum(["1:1", "4:3", "3:4", "16:9", "9:16", "21:9", "adaptive"])
    .default("adaptive")
    .describe(
      "Output aspect ratio (default adaptive); first_frame_url or last_frame_url requires adaptive"
    ),
  duration: z
    .union([z.literal(-1), z.number().int().min(4).max(30)])
    .optional()
    .describe(
      "Duration in seconds: 4-30, or -1 for automatic length; omitted, the model chooses and KIE bills the generated length"
    ),
  output_format: z.enum(["mp4", "mov"]).default("mp4"),
  web_search: z.boolean().optional(),
  nsfw_checker: z.boolean().default(false),
});

const Seedance25FlashRequestObjectSchema = z.object({
  model: z.literal("bytedance/seedance-2-5-flash"),
  callBackUrl: z.string().url().optional(),
  input: Seedance25FlashInputSchema,
});

export const Seedance25FlashRequestSchema =
  Seedance25FlashRequestObjectSchema.superRefine((value, ctx) => {
    const { input } = value;
    addSeedance25ScenarioIssues(input, ctx, "Seedance 2.5 Flash");
    addSeedancePromptIssue(input, ctx, "Seedance 2.5 Flash");
    addSeedance25OmniReferenceIssues(input, ctx);
  });

// Seedance 2.6, from https://docs.kie.ai/market/bytedance/seedance-2-6 and the
// free GET /api/v1/models/{model}/schema, both read on 2026-12-23 (ac-pilgjw).
// It takes the Seedance 2.5 fields and reference limits with a 20480-character
// prompt, 720p, 1080p or 4k, and no draft mode. An omitted duration is 5 s.
export const Seedance26InputSchema = z.object({
  prompt: z.string().max(20480).optional(),
  first_frame_url: Seedance25MediaReferenceSchema.optional(),
  last_frame_url: Seedance25MediaReferenceSchema.optional(),
  reference_image_urls: z
    .array(Seedance25MediaReferenceSchema)
    .max(30)
    .optional(),
  reference_video_urls: z
    .array(Seedance25MediaReferenceSchema)
    .max(10)
    .optional(),
  reference_audio_urls: z
    .array(Seedance25MediaReferenceSchema)
    .max(10)
    .optional(),
  omni_reference_task_type: Seedance25OmniReferenceTaskTypeSchema.optional(),
  return_last_frame: z.boolean().default(false),
  // KIE's default is true. This follows the Seedance 2.5 default of false
  // (operator decision, 2026-10-25); createTask sends the request as
  // written, so an omitted field still gets KIE's true.
  generate_audio: z.boolean().default(false),
  resolution: z
    .enum(["720p", "1080p", "4k"])
    .default("720p")
    .describe(
      "Output resolution (default 720p); 1080p and 4k are H.265 (HEVC) 10-bit"
    ),
  aspect_ratio: z
    .enum(["1:1", "4:3", "3:4", "16:9", "9:16", "21:9", "adaptive"])
    .default("adaptive"),
  duration: z
    .union([z.literal(-1), z.number().int().min(4).max(30)])
    .default(5)
    .describe(
      "Duration in seconds: 4-30 (default 5), or -1 for automatic length, billed at the generated length"
    ),
  output_format: z.enum(["mp4", "mov"]).default("mp4"),
  web_search: z.boolean().optional(),
  nsfw_checker: z.boolean().default(false),
});

const Seedance26RequestObjectSchema = z.object({
  model: z.literal("bytedance/seedance-2-6"),
  callBackUrl: z.string().url().optional(),
  input: Seedance26InputSchema,
});

export const Seedance26RequestSchema =
  Seedance26RequestObjectSchema.superRefine((value, ctx) => {
    const { input } = value;
    addSeedance25ScenarioIssues(input, ctx);
    addSeedancePromptIssue(input, ctx, "Seedance 2.6");
    addSeedance25OmniReferenceIssues(input, ctx);
  });

// Seedance 2.6 Flash, from https://docs.kie.ai/market/bytedance/seedance-2-6-flash
// as read on 2026-12-23 (ac-jeqzyh). It takes the Seedance 2.6 fields and
// rules with up to 10 reference images, 5 videos and 5 audio clips, and no 4k.
export const Seedance26FlashInputSchema = Seedance26InputSchema.extend({
  reference_image_urls: z
    .array(Seedance25MediaReferenceSchema)
    .max(10)
    .optional(),
  reference_video_urls: z
    .array(Seedance25MediaReferenceSchema)
    .max(5)
    .optional(),
  reference_audio_urls: z
    .array(Seedance25MediaReferenceSchema)
    .max(5)
    .optional(),
  resolution: z
    .enum(["720p", "1080p"])
    .default("720p")
    .describe("Output resolution (default 720p); 1080p is H.265 (HEVC) 10-bit"),
});

const Seedance26FlashRequestObjectSchema = z.object({
  model: z.literal("bytedance/seedance-2-6-flash"),
  callBackUrl: z.string().url().optional(),
  input: Seedance26FlashInputSchema,
});

export const Seedance26FlashRequestSchema =
  Seedance26FlashRequestObjectSchema.superRefine((value, ctx) => {
    const { input } = value;
    addSeedance25ScenarioIssues(input, ctx);
    addSeedancePromptIssue(input, ctx, "Seedance 2.6 Flash");
    addSeedance25OmniReferenceIssues(input, ctx);
  });

// Seedance 2.0 Mini. The docs, re-read on 2026-11-19 (ac-7cp4o7), add
// first_frame_url and last_frame_url (an image URL or asset://{assetId}) and
// list three mutually exclusive scenarios: first frame, first and last
// frames, and multimodal reference. "Do not combine first_frame_url /
// last_frame_url with any reference_* field" is enforced on the request
// schema. Unlike Seedance 2.5, the Mini page states no adaptive aspect_ratio
// requirement for a frame and does not say last_frame_url needs
// first_frame_url, so neither is enforced. The input stays a plain object so
// consumers can read `.shape`. The same page, re-read on 2026-11-20
// (ac-6n1pli), defines duration as "Video duration in 4-15 seconds or -1."
// with default 5 and says "With duration = -1, billing follows the duration
// actually generated", so -1 is accepted as its own literal next to 4-15, as
// on Seedance 2.5.
export const Seedance2MiniInputSchema = z.object({
  prompt: z.string().max(20000).optional(),
  first_frame_url: Seedance25MediaReferenceSchema.optional().describe(
    "First frame image URL or asset://{assetId}; cannot be combined with reference_*_urls"
  ),
  last_frame_url: Seedance25MediaReferenceSchema.optional().describe(
    "Last frame image URL or asset://{assetId}, for the first-and-last-frames scenario; cannot be combined with reference_*_urls"
  ),
  reference_image_urls: z.array(z.string()).max(9).default([]),
  reference_video_urls: z.array(z.string()).max(3).default([]),
  reference_audio_urls: z.array(z.string()).max(3).default([]),
  generate_audio: z.boolean().default(true),
  resolution: Seedance2MiniResolutionSchema.default("720p"),
  aspect_ratio: Seedance2MiniAspectRatioSchema.default("16:9"),
  duration: z
    .union([z.literal(-1), z.number().int().min(4).max(15)])
    .default(5)
    .describe(
      "Duration in seconds: 4-15, or -1 for automatic length (default 5); with -1, KIE bills the generated length"
    ),
  web_search: z.boolean().default(false),
  nsfw_checker: z.boolean().default(true),
});

export const Seedance2MiniRequestSchema = z
  .object({
    model: z.literal("bytedance/seedance-2-mini"),
    callBackUrl: z.string().url().optional(),
    input: Seedance2MiniInputSchema,
  })
  .superRefine((value, ctx) => {
    const { input } = value;
    if (!input.first_frame_url && !input.last_frame_url) return;
    for (const field of SEEDANCE_25_REFERENCE_FIELDS) {
      if ((input[field]?.length ?? 0) > 0) {
        ctx.addIssue({
          code: "custom",
          message: `${field} cannot be combined with first_frame_url or last_frame_url`,
          path: ["input", field],
        });
      }
    }
  });

// ---------------------------------------------------------------------------
// ByteDance non-Seedance createTask models (ac-ww94di)
// Docs live under market/seedream/* and market/bytedance/v1-* paths; model ids
// use the bytedance/ namespace. Seedance alias does not cover these products.
// ---------------------------------------------------------------------------

// Docs: https://docs.kie.ai/market/seedream/seedream (Seedream 3.0)
export const BytedanceSeedreamImageSizeSchema = z.enum([
  "square",
  "square_hd",
  "portrait_4_3",
  "portrait_16_9",
  "landscape_4_3",
  "landscape_16_9",
]);

export const BytedanceSeedreamInputSchema = z.object({
  prompt: z.string().min(3).max(5000),
  image_size: BytedanceSeedreamImageSizeSchema.default("square_hd"),
  guidance_scale: z.number().min(1).max(10).default(2.5),
  seed: z.number().int().optional(),
});

export const BytedanceSeedreamRequestSchema = z.object({
  model: z.literal("bytedance/seedream"),
  callBackUrl: z.string().optional(),
  input: BytedanceSeedreamInputSchema,
});

// Shared image_size / resolution enums for Seedream 4.0 text-to-image + edit.
// Docs: https://docs.kie.ai/market/seedream/seedream-v4-text-to-image
// Docs: https://docs.kie.ai/market/seedream/seedream-v4-edit
export const BytedanceSeedreamV4ImageSizeSchema = z.enum([
  "square",
  "square_hd",
  "portrait_4_3",
  "portrait_3_2",
  "portrait_16_9",
  "landscape_4_3",
  "landscape_3_2",
  "landscape_16_9",
  "landscape_21_9",
]);

export const BytedanceSeedreamV4ImageResolutionSchema = z.enum([
  "1K",
  "2K",
  "4K",
]);

export const BytedanceSeedreamV4TextToImageInputSchema = z.object({
  prompt: z.string().min(3).max(5000),
  image_size: BytedanceSeedreamV4ImageSizeSchema.default("square_hd"),
  image_resolution: BytedanceSeedreamV4ImageResolutionSchema.default("1K"),
  max_images: z.number().int().min(1).max(6).default(1),
  seed: z.number().int().optional(),
  nsfw_checker: z.boolean().default(false),
});

export const BytedanceSeedreamV4TextToImageRequestSchema = z.object({
  model: z.literal("bytedance/seedream-v4-text-to-image"),
  callBackUrl: z.string().optional(),
  input: BytedanceSeedreamV4TextToImageInputSchema,
});

export const BytedanceSeedreamV4EditInputSchema = z.object({
  prompt: z.string().min(3).max(5000),
  image_urls: z.array(z.string()).min(1).max(10),
  image_size: BytedanceSeedreamV4ImageSizeSchema.default("square_hd"),
  image_resolution: BytedanceSeedreamV4ImageResolutionSchema.default("1K"),
  max_images: z.number().int().min(1).max(6).default(1),
  seed: z.number().int().optional(),
  nsfw_checker: z.boolean().default(false),
});

export const BytedanceSeedreamV4EditRequestSchema = z.object({
  model: z.literal("bytedance/seedream-v4-edit"),
  callBackUrl: z.string().optional(),
  input: BytedanceSeedreamV4EditInputSchema,
});

// Shared video field vocabs for bytedance/v1-* models.
// Docs: https://docs.kie.ai/market/bytedance/v1-pro-text-to-video (and siblings)
export const BytedanceV1VideoDurationSchema = z.enum(["5", "10"]);
export const BytedanceV1VideoResolutionSchema = z.enum([
  "480p",
  "720p",
  "1080p",
]);
export const BytedanceV1ProFastVideoResolutionSchema = z.enum([
  "720p",
  "1080p",
]);
export const BytedanceV1LiteTextAspectRatioSchema = z.enum([
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "9:16",
  "9:21",
]);
export const BytedanceV1ProTextAspectRatioSchema = z.enum([
  "21:9",
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "9:16",
]);

const bytedanceV1SeedField = z
  .number()
  .int()
  .min(-1)
  .max(2147483647)
  .optional();

export const BytedanceV1LiteImageToVideoInputSchema = z.object({
  prompt: z.string().min(3).max(10000),
  image_url: z.string().min(1),
  resolution: BytedanceV1VideoResolutionSchema.default("720p"),
  duration: BytedanceV1VideoDurationSchema.default("5"),
  camera_fixed: z.boolean().optional(),
  seed: bytedanceV1SeedField,
  enable_safety_checker: z.boolean().optional(),
  end_image_url: z.string().optional(),
  nsfw_checker: z.boolean().default(false),
});

export const BytedanceV1LiteImageToVideoRequestSchema = z.object({
  model: z.literal("bytedance/v1-lite-image-to-video"),
  callBackUrl: z.string().optional(),
  input: BytedanceV1LiteImageToVideoInputSchema,
});

export const BytedanceV1LiteTextToVideoInputSchema = z.object({
  prompt: z.string().min(3).max(10000),
  aspect_ratio: BytedanceV1LiteTextAspectRatioSchema.default("16:9"),
  resolution: BytedanceV1VideoResolutionSchema.default("720p"),
  duration: BytedanceV1VideoDurationSchema.default("5"),
  camera_fixed: z.boolean().optional(),
  seed: bytedanceV1SeedField,
  enable_safety_checker: z.boolean().optional(),
  nsfw_checker: z.boolean().default(false),
});

export const BytedanceV1LiteTextToVideoRequestSchema = z.object({
  model: z.literal("bytedance/v1-lite-text-to-video"),
  callBackUrl: z.string().optional(),
  input: BytedanceV1LiteTextToVideoInputSchema,
});

export const BytedanceV1ProFastImageToVideoInputSchema = z.object({
  prompt: z.string().min(3).max(10000),
  image_url: z.string().min(1),
  resolution: BytedanceV1ProFastVideoResolutionSchema.default("720p"),
  duration: BytedanceV1VideoDurationSchema.default("5"),
  nsfw_checker: z.boolean().default(false),
});

export const BytedanceV1ProFastImageToVideoRequestSchema = z.object({
  model: z.literal("bytedance/v1-pro-fast-image-to-video"),
  callBackUrl: z.string().optional(),
  input: BytedanceV1ProFastImageToVideoInputSchema,
});

export const BytedanceV1ProImageToVideoInputSchema = z.object({
  prompt: z.string().min(3).max(10000),
  image_url: z.string().min(1),
  resolution: BytedanceV1VideoResolutionSchema.default("720p"),
  duration: BytedanceV1VideoDurationSchema.default("5"),
  camera_fixed: z.boolean().optional(),
  seed: bytedanceV1SeedField,
  enable_safety_checker: z.boolean().optional(),
  nsfw_checker: z.boolean().default(false),
});

export const BytedanceV1ProImageToVideoRequestSchema = z.object({
  model: z.literal("bytedance/v1-pro-image-to-video"),
  callBackUrl: z.string().optional(),
  input: BytedanceV1ProImageToVideoInputSchema,
});

export const BytedanceV1ProTextToVideoInputSchema = z.object({
  prompt: z.string().min(3).max(10000),
  aspect_ratio: BytedanceV1ProTextAspectRatioSchema.default("16:9"),
  resolution: BytedanceV1VideoResolutionSchema.default("720p"),
  duration: BytedanceV1VideoDurationSchema.default("5"),
  camera_fixed: z.boolean().optional(),
  seed: bytedanceV1SeedField,
  enable_safety_checker: z.boolean().optional(),
  nsfw_checker: z.boolean().default(false),
});

export const BytedanceV1ProTextToVideoRequestSchema = z.object({
  model: z.literal("bytedance/v1-pro-text-to-video"),
  callBackUrl: z.string().optional(),
  input: BytedanceV1ProTextToVideoInputSchema,
});

// Seed Audio 1.5 Text to Audio (ByteDance) — speech, dialogue, sound effects
// and music on POST /api/v1/jobs/createTask.
// Docs: https://docs.kie.ai/market/bytedance/seed-audio-1-5-text-to-audio
// (read 2026-12-28; matches
// GET /api/v1/models/bytedance/seed-audio-1-5-text-to-audio/schema).
// Prompt must contain the exact spoken words in quotes; prompts with only
// sound effects or music are rejected. Optional reference_audio_urls (up to 6
// MP3/WAV voices) and reference_image_url (one scene image) are mutually
// exclusive. Strict input rejects sibling-only fields (video_url, audio_url,
// target_language, even empty strings) before transport.
export const BytedanceSeedAudio15OutputFormatSchema = z.enum(["mp3", "wav"]);

export const BytedanceSeedAudio15MediaUrlSchema = z
  .string()
  .url()
  .regex(/^https?:\/\/.+/i, "Expected a public http(s) URL");

const BYTEDANCE_SEED_AUDIO_15_QUOTED_SPEECH_RE =
  /"[^"]*\S[^"]*"|\u201c[^\u201d]*\S[^\u201d]*\u201d|\u300c[^\u300d]*\S[^\u300d]*\u300d|\u300e[^\u300f]*\S[^\u300f]*\u300f|\u00ab[^\u00bb]*\S[^\u00bb]*\u00bb/;

export const BytedanceSeedAudio15TextToAudioInputSchema = z
  .object({
    prompt: z
      .string()
      .min(1)
      .max(10000)
      .describe(
        'Required. Up to 10,000 characters. Must contain the exact words to be spoken in quotes (e.g. `A narrator says: "Hello."`); prompts with only music or sound effects are rejected. Describe speaker, emotion, pace, sound effects, music, or an optional timeline'
      ),
    reference_audio_urls: z
      .array(BytedanceSeedAudio15MediaUrlSchema)
      .min(1)
      .max(6)
      .optional()
      .describe(
        "Optional. Up to 6 public http(s) reference voice URLs (MP3 or WAV, 2-30 s and up to 15 MB each, 180 s total). Cannot be combined with reference_image_url"
      ),
    reference_image_url: BytedanceSeedAudio15MediaUrlSchema.optional().describe(
      "Optional. One public http(s) reference image URL for the scene (JPEG, PNG, WEBP, BMP, TIFF, GIF, HEIC or HEIF; under 10 MB, 300-6000 px per side, aspect ratio 0.4-2.5). Cannot be combined with reference_audio_urls"
    ),
    output_format: BytedanceSeedAudio15OutputFormatSchema.default(
      "mp3"
    ).describe("Optional. Output audio format: mp3 (default) or wav"),
  })
  .strict()
  .superRefine((input, ctx) => {
    if (!BYTEDANCE_SEED_AUDIO_15_QUOTED_SPEECH_RE.test(input.prompt)) {
      ctx.addIssue({
        code: "custom",
        message:
          "bytedance/seed-audio-1-5-text-to-audio prompt must include the exact words to be spoken in quotes (prompts with only music or sound effects are rejected)",
        path: ["prompt"],
      });
    }
    if (
      input.reference_audio_urls !== undefined &&
      input.reference_image_url !== undefined
    ) {
      ctx.addIssue({
        code: "custom",
        message:
          "bytedance/seed-audio-1-5-text-to-audio cannot combine reference_audio_urls with reference_image_url (these fields are mutually exclusive)",
        path: ["reference_image_url"],
      });
    }
  });

export const BytedanceSeedAudio15TextToAudioRequestSchema = z.object({
  model: z.literal("bytedance/seed-audio-1-5-text-to-audio"),
  callBackUrl: z.string().url().optional(),
  input: BytedanceSeedAudio15TextToAudioInputSchema,
});

// The finished task's resultJson carries resultUrls with one audio file in the
// selected output_format.
export const BytedanceSeedAudio15TextToAudioTaskResultJsonSchema = z.object({
  resultUrls: z.array(z.string().url()).min(1),
});

export const NanoBanana2RequestSchema = z.object({
  model: z.literal("nano-banana-2"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    prompt: z.string().min(1).max(20000),
    image_input: z.array(z.string().url()).max(14).optional(),
    aspect_ratio: z
      .enum([
        "1:1",
        "1:4",
        "1:8",
        "2:3",
        "3:2",
        "3:4",
        "4:1",
        "4:3",
        "4:5",
        "5:4",
        "8:1",
        "9:16",
        "16:9",
        "21:9",
        "auto",
      ])
      .default("auto"),
    resolution: NanoBananaResolutionSchema.default("1K"),
    output_format: NanoBananaOutputFormatSchema.default("jpg"),
  }),
});

// Docs: https://docs.kie.ai/market/vidu-q4/image-to-video
export const ViduQ4ResolutionSchema = z.enum([
  "540p",
  "720p",
  "1080p",
  "2k",
  "4k",
]);
export const ViduQ4DurationSchema = z.number().int().min(3).max(16);
export const ViduQ4MediaUrlSchema = z.string().refine((value) => {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}, "Expected an HTTP(S) media URL");

export const ViduQ4ImageToVideoRequestSchema = z.object({
  model: z.literal("vidu-q4/image-to-video"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    image_url: ViduQ4MediaUrlSchema.describe(
      "JPG/JPEG/PNG/WEBP image, up to 50 MB; output inherits its aspect ratio"
    ),
    prompt: z.string().max(20000).optional(),
    duration: ViduQ4DurationSchema.default(5),
    resolution: ViduQ4ResolutionSchema.default("720p"),
    audio: z.boolean().default(true),
  }),
});

// Docs: https://docs.kie.ai/market/vidu-q4/reference-to-video
export const ViduQ4ReferenceAspectRatioSchema = z.enum([
  "16:9",
  "9:16",
  "1:1",
  "4:3",
  "3:4",
]);
export const ViduQ4ReferenceToVideoRequestSchema = z.object({
  model: z.literal("vidu-q4/reference-to-video"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    prompt: z.string().min(1).max(20000),
    reference_image_urls: z
      .array(ViduQ4MediaUrlSchema)
      .min(1)
      .max(15)
      .describe(
        "JPG/JPEG/PNG/WEBP reference images, referenced in prompt by order"
      ),
    reference_audio_urls: z
      .array(ViduQ4MediaUrlSchema)
      .max(3)
      .optional()
      .describe("MP3 references, 3-12 seconds each, up to 50 MB"),
    aspect_ratio: ViduQ4ReferenceAspectRatioSchema.default("16:9"),
    duration: ViduQ4DurationSchema.default(5),
    resolution: ViduQ4ResolutionSchema.default("720p"),
    audio: z.boolean().default(true),
  }),
});

// ---------------------------------------------------------------------------
// LTX 2.5 (Lightricks). Docs under https://docs.kie.ai/market/ltx/.
// ---------------------------------------------------------------------------
// The five LTX 2.5 pages (Fast text-, image- and audio-to-video, Pro text- and
// image-to-video), read on 2026-11-19 and re-read on 2026-11-20 (ac-ujmlmh),
// share one input contract: a prompt of 1-5000 characters (text in quotes is
// spoken; "Shot 1 / Shot 2" writes several shots), fps 24 | 25 | 48 | 50
// (default 24, "Does not change the price") and an optional integer seed
// 0-2147483647. The two text-to-video pages add one aspect_ratio enum. Every
// task makes video with native audio. The ids are enum-only: `ltx/` is one
// vendor's task slugs, not a version grammar.
export const Ltx25FpsSchema = z.union([
  z.literal(24),
  z.literal(25),
  z.literal(48),
  z.literal(50),
]);
export const Ltx25AspectRatioSchema = z.enum([
  "16:9",
  "9:16",
  "1:1",
  "3:2",
  "2:3",
]);
export const Ltx25SeedSchema = z.number().int().min(0).max(2147483647);

// LTX 2.5 Fast: 720p | 1080p | 1440p (the short side; default 1080p) and a
// duration of 6-20 seconds in steps of 2 (default 10). The page: "6, 8, 10,
// 12, 14, 16, 18 or 20 at 720p / 1080p with 24 / 25 fps; only 6, 8 or 10 at
// 1440p or at 48 / 50 fps."
export const Ltx25FastResolutionSchema = z.enum(["720p", "1080p", "1440p"]);
export const Ltx25FastDurationSchema = z.union([
  z.literal(6),
  z.literal(8),
  z.literal(10),
  z.literal(12),
  z.literal(14),
  z.literal(16),
  z.literal(18),
  z.literal(20),
]);

// The longest LTX 2.5 Fast clip at 1440p or at 48 or 50 fps.
const LTX_25_FAST_SHORT_MAX_SECONDS = 10;

// Refuses an LTX 2.5 Fast duration past 10 seconds at 1440p or at 48 or 50
// fps. It reads the parsed input, whose defaults (1080p, 24 fps, 10 s) are
// KIE's own, so an omitted field never conflicts. Audio-to-video's duration
// is optional (omitted, the audio's length, cut to the limit) and takes any
// number from 2, so its message names the limit rather than the enum.
function addLtx25FastDurationIssues(
  input: { resolution: string; fps: number; duration?: number },
  ctx: z.RefinementCtx,
  allowed = "only 6, 8 or 10 seconds"
): void {
  if (
    input.duration === undefined ||
    input.duration <= LTX_25_FAST_SHORT_MAX_SECONDS
  )
    return;
  const limitedBy =
    input.resolution === "1440p"
      ? "1440p"
      : input.fps === 48 || input.fps === 50
        ? `${input.fps} fps`
        : undefined;
  if (!limitedBy) return;
  ctx.addIssue({
    code: "custom",
    message: `LTX 2.5 Fast allows ${allowed} at ${limitedBy}`,
    path: ["input", "duration"],
  });
}

// Docs: https://docs.kie.ai/market/ltx/2-5-fast-text-to-video
export const Ltx25FastTextToVideoInputSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(5000)
    .describe(
      'Text prompt, 1-5000 characters; text in quotes is spoken as dialogue, and "Shot 1 / Shot 2" writes several shots'
    ),
  resolution: Ltx25FastResolutionSchema.default("1080p").describe(
    "Output resolution, the short side (default 1080p); billing depends on resolution"
  ),
  fps: Ltx25FpsSchema.default(24).describe(
    "Frame rate (default 24); does not change the price"
  ),
  duration: Ltx25FastDurationSchema.default(10).describe(
    "Seconds (default 10): 6-20 in steps of 2 at 720p or 1080p with 24 or 25 fps; only 6, 8 or 10 at 1440p or at 48 or 50 fps"
  ),
  aspect_ratio: Ltx25AspectRatioSchema.default("16:9"),
  seed: Ltx25SeedSchema.optional().describe(
    "Random seed 0-2147483647; random when omitted"
  ),
});

export const Ltx25FastTextToVideoRequestSchema = z
  .object({
    model: z.literal("ltx/2-5-fast-text-to-video"),
    callBackUrl: z.string().url().optional(),
    input: Ltx25FastTextToVideoInputSchema,
  })
  .superRefine((value, ctx) => addLtx25FastDurationIssues(value.input, ctx));

// Docs: https://docs.kie.ai/market/ltx/2-5-fast-image-to-video
// The image is the first frame and sets the output's aspect ratio (the short
// side equals the resolution; ratios beyond 3:1 are capped at 3:1), so there
// is no aspect_ratio field. The docs print an example URL as image_url's
// "default"; the field is required and has none here (ac-ey3b9p).
export const Ltx25FastImageToVideoInputSchema = z.object({
  image_url: z
    .string()
    .url()
    .describe(
      "Public URL of the first-frame image (JPG, PNG or WEBP, up to 10 MB); the output keeps its aspect ratio, capped at 3:1"
    ),
  prompt: z
    .string()
    .min(1)
    .max(5000)
    .describe(
      'Text prompt, 1-5000 characters; text in quotes is spoken as dialogue, and "Shot 1 / Shot 2" writes several shots'
    ),
  resolution: Ltx25FastResolutionSchema.default("1080p").describe(
    "Output resolution, the short side (default 1080p); billing depends on resolution"
  ),
  fps: Ltx25FpsSchema.default(24).describe(
    "Frame rate (default 24); does not change the price"
  ),
  duration: Ltx25FastDurationSchema.default(10).describe(
    "Seconds (default 10): 6-20 in steps of 2 at 720p or 1080p with 24 or 25 fps; only 6, 8 or 10 at 1440p or at 48 or 50 fps"
  ),
  seed: Ltx25SeedSchema.optional().describe(
    "Random seed 0-2147483647; random when omitted"
  ),
});

export const Ltx25FastImageToVideoRequestSchema = z
  .object({
    model: z.literal("ltx/2-5-fast-image-to-video"),
    callBackUrl: z.string().url().optional(),
    input: Ltx25FastImageToVideoInputSchema,
  })
  .superRefine((value, ctx) => addLtx25FastDurationIssues(value.input, ctx));

// Docs: https://docs.kie.ai/market/ltx/2-5-fast-audio-to-video
// A video that follows an input audio clip (speech, singing or music); the
// audio is kept as the soundtrack. image_url is an optional first frame
// (with it the output keeps the image's aspect ratio, without it 16:9).
// duration is an optional number, 2-20 with decimals, at most 10 at 1440p or
// at 48 or 50 fps, cut from the start of the audio; omitted, the video
// matches the audio, cut to the limit. "The audio must not be shorter than
// this value", which only KIE can check. The page's summary still says
// "6-20 s"; the field's own definition (minimum 2) is followed (ac-ium3f4).
export const Ltx25FastAudioToVideoInputSchema = z.object({
  audio_url: z
    .string()
    .url()
    .describe(
      "Public URL of the input audio (MP3, WAV, M4A, AAC, OGG or FLAC; at least 2 seconds, up to 50 MB); it becomes the soundtrack"
    ),
  image_url: z
    .string()
    .url()
    .optional()
    .describe(
      "Optional first-frame image URL (JPG, PNG or WEBP, up to 10 MB); the output keeps its aspect ratio, otherwise 16:9"
    ),
  prompt: z
    .string()
    .min(1)
    .max(5000)
    .describe(
      'Text prompt, 1-5000 characters; text in quotes is spoken as dialogue, and "Shot 1 / Shot 2" writes several shots'
    ),
  resolution: Ltx25FastResolutionSchema.default("1080p").describe(
    "Output resolution, the short side (default 1080p); billing depends on resolution"
  ),
  fps: Ltx25FpsSchema.default(24).describe(
    "Frame rate (default 24); does not change the price"
  ),
  duration: z
    .number()
    .min(2)
    .max(20)
    .optional()
    .describe(
      "Seconds cut from the start of the audio, 2-20 (decimals allowed), at most 10 at 1440p or at 48 or 50 fps; omitted, the audio's length up to that limit"
    ),
  seed: Ltx25SeedSchema.optional().describe(
    "Random seed 0-2147483647; random when omitted"
  ),
});

export const Ltx25FastAudioToVideoRequestSchema = z
  .object({
    model: z.literal("ltx/2-5-fast-audio-to-video"),
    callBackUrl: z.string().url().optional(),
    input: Ltx25FastAudioToVideoInputSchema,
  })
  .superRefine((value, ctx) =>
    addLtx25FastDurationIssues(value.input, ctx, "at most 10 seconds")
  );

// LTX 2.5 Pro: 720p | 1080p (default 1080p) and 6, 8 or 10 seconds (default
// 10) "at any frame rate", so the Fast tier's 1440p / 48-50 fps limit does
// not apply. Shared by Pro text- and image-to-video (ac-dwmekr).
export const Ltx25ProResolutionSchema = z.enum(["720p", "1080p"]);
export const Ltx25ProDurationSchema = z.union([
  z.literal(6),
  z.literal(8),
  z.literal(10),
]);

// Docs: https://docs.kie.ai/market/ltx/2-5-pro-text-to-video
export const Ltx25ProTextToVideoInputSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(5000)
    .describe(
      'Text prompt, 1-5000 characters; text in quotes is spoken as dialogue, and "Shot 1 / Shot 2" writes several shots'
    ),
  resolution: Ltx25ProResolutionSchema.default("1080p").describe(
    "Output resolution, the short side (default 1080p); billing depends on resolution"
  ),
  fps: Ltx25FpsSchema.default(24).describe(
    "Frame rate (default 24); does not change the price"
  ),
  duration: Ltx25ProDurationSchema.default(10).describe(
    "Seconds: 6, 8 or 10 (default 10), at any frame rate"
  ),
  aspect_ratio: Ltx25AspectRatioSchema.default("16:9"),
  seed: Ltx25SeedSchema.optional().describe(
    "Random seed 0-2147483647; random when omitted"
  ),
});

export const Ltx25ProTextToVideoRequestSchema = z.object({
  model: z.literal("ltx/2-5-pro-text-to-video"),
  callBackUrl: z.string().url().optional(),
  input: Ltx25ProTextToVideoInputSchema,
});

// Docs: https://docs.kie.ai/market/ltx/2-5-pro-image-to-video
// The image is the first frame and sets the output's aspect ratio (the short
// side equals the resolution; ratios beyond 3:1 are capped at 3:1), so there
// is no aspect_ratio field (ac-kevvtj).
export const Ltx25ProImageToVideoInputSchema = z.object({
  image_url: z
    .string()
    .url()
    .describe(
      "Public URL of the first-frame image (JPG, PNG or WEBP, up to 10 MB); the output keeps its aspect ratio, capped at 3:1"
    ),
  prompt: z
    .string()
    .min(1)
    .max(5000)
    .describe(
      'Text prompt, 1-5000 characters; text in quotes is spoken as dialogue, and "Shot 1 / Shot 2" writes several shots'
    ),
  resolution: Ltx25ProResolutionSchema.default("1080p").describe(
    "Output resolution, the short side (default 1080p); billing depends on resolution"
  ),
  fps: Ltx25FpsSchema.default(24).describe(
    "Frame rate (default 24); does not change the price"
  ),
  duration: Ltx25ProDurationSchema.default(10).describe(
    "Seconds: 6, 8 or 10 (default 10), at any frame rate"
  ),
  seed: Ltx25SeedSchema.optional().describe(
    "Random seed 0-2147483647; random when omitted"
  ),
});

export const Ltx25ProImageToVideoRequestSchema = z.object({
  model: z.literal("ltx/2-5-pro-image-to-video"),
  callBackUrl: z.string().url().optional(),
  input: Ltx25ProImageToVideoInputSchema,
});

// ---------------------------------------------------------------------------
// HappyWan video (standard + prime)
// ---------------------------------------------------------------------------

// Docs: https://docs.kie.ai/market/happywan/video
// Docs: https://docs.kie.ai/market/happywan/video-prime
// Both share the base inputs, modes and duration rules; resolution is UPPERCASE
// on the wire, as on Wan 3.0. On 2026-12-17 happywan/video-prime alone added a
// 4K tier (10-bit H.265/HEVC, mp4 only), dynamic_range ("sdr" | "hdr", hdr at
// 4K only), and aspect_ratio "UHD" / "DCI" (at 4K only, not with first/last
// frames). happywan/video stays at 480P | 720P | 1080P with no dynamic_range.
export const HappyWanResolutionSchema = z.enum(["480P", "720P", "1080P"]);

export const HappyWanVideoPrimeResolutionSchema = z.enum([
  "480P",
  "720P",
  "1080P",
  "4K",
]);

export const HappyWanVideoPrimeDynamicRangeSchema = z.enum(["sdr", "hdr"]);

export const HappyWanAspectRatioSchema = z.enum([
  "adaptive",
  "21:9",
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "9:16",
]);

export const HappyWanVideoPrimeAspectRatioSchema = z.enum([
  "adaptive",
  "21:9",
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "9:16",
  "UHD",
  "DCI",
]);

// -1 (the default) lets the model pick the length; otherwise a whole number
// of seconds from 2 to 45. The sentinel is its own literal, not a widened
// range, so 0 and 1 stay invalid.
export const HappyWanDurationSchema = z.union([
  z.literal(-1),
  z.number().int().min(2).max(45),
]);

export const HappyWanReferenceTaskTypeSchema = z.enum([
  "auto",
  "reference",
  "edit",
  "extend",
]);

export const HappyWanOutputFormatSchema = z.enum(["mp4", "mov"]);

export const HappyWanVideoInputSchema = z.object({
  prompt: z
    .string()
    .max(20000)
    .optional()
    .describe(
      "Text prompt, up to 20,000 characters; refer to reference media as Image1, Video1, Audio1 in array order. Optional when any image, video or audio input is given"
    ),
  first_frame_url: z
    .string()
    .optional()
    .describe(
      "First-frame image URL; cannot be combined with any reference_*_urls"
    ),
  last_frame_url: z
    .string()
    .optional()
    .describe(
      "Last-frame image URL; cannot be combined with any reference_*_urls"
    ),
  reference_image_urls: z
    .array(z.string())
    .max(50)
    .optional()
    .describe("Up to 50 reference images, Image1, Image2 ... in array order"),
  reference_video_urls: z
    .array(z.string())
    .max(10)
    .optional()
    .describe(
      "Up to 10 reference videos (MP4/MOV, each 2-45 s, 45 s in total; input plus output at most 90 s), Video1, Video2 ... in array order. Required by edit and extend; their seconds are billed too"
    ),
  reference_audio_urls: z
    .array(z.string())
    .max(10)
    .optional()
    .describe(
      "Up to 10 reference audio clips (MP3/WAV, each 2-45 s, 45 s in total), Audio1, Audio2 ... in array order"
    ),
  reference_task_type: HappyWanReferenceTaskTypeSchema.default("auto").describe(
    "How the inputs are used (default auto): reference, edit (edit the input video) or extend (continue it); edit and extend need reference_video_urls and aspect_ratio adaptive, and edit needs duration -1"
  ),
  resolution: HappyWanResolutionSchema.default("1080P").describe(
    "Output resolution (default 1080P); billing depends on resolution"
  ),
  aspect_ratio: HappyWanAspectRatioSchema.default("adaptive").describe(
    "Output aspect ratio (default adaptive, picked from the inputs and prompt)"
  ),
  duration: HappyWanDurationSchema.default(-1).describe(
    "Output seconds: -1 (default, the model picks the length, which is billed) or 2-45"
  ),
  audio: z
    .boolean()
    .default(true)
    .describe("Whether the output video has sound (default true)"),
  output_format: HappyWanOutputFormatSchema.default("mp4").describe(
    "Output container (default mp4)"
  ),
  return_last_frame: z
    .boolean()
    .default(false)
    .describe(
      "Also return the output's last frame as a JPEG, lastFrameUrl (default false)"
    ),
  nsfw_checker: z
    .boolean()
    .default(false)
    .describe("Extra content filtering (default false)"),
});

export const HappyWanVideoPrimeInputSchema = z.object({
  prompt: HappyWanVideoInputSchema.shape.prompt,
  first_frame_url: HappyWanVideoInputSchema.shape.first_frame_url,
  last_frame_url: HappyWanVideoInputSchema.shape.last_frame_url,
  reference_image_urls: HappyWanVideoInputSchema.shape.reference_image_urls,
  reference_video_urls: HappyWanVideoInputSchema.shape.reference_video_urls,
  reference_audio_urls: HappyWanVideoInputSchema.shape.reference_audio_urls,
  reference_task_type: HappyWanVideoInputSchema.shape.reference_task_type,
  resolution: HappyWanVideoPrimeResolutionSchema.default("1080P").describe(
    'Output resolution (default 1080P); "4K" outputs 10-bit H.265/HEVC video and requires output_format "mp4". Billing depends on resolution'
  ),
  dynamic_range: HappyWanVideoPrimeDynamicRangeSchema.default("sdr").describe(
    'Dynamic range of the output video (default sdr); "hdr" is only available when resolution is "4K". Billing depends on dynamic range'
  ),
  aspect_ratio: HappyWanVideoPrimeAspectRatioSchema.default(
    "adaptive"
  ).describe(
    'Output aspect ratio (default adaptive, picked from the inputs and prompt). "UHD" (16:9, 3840x2160) and "DCI" (17:9, 4096x2160) are only available when resolution is "4K" and not with first_frame_url or last_frame_url'
  ),
  duration: HappyWanVideoInputSchema.shape.duration,
  audio: HappyWanVideoInputSchema.shape.audio,
  output_format: HappyWanOutputFormatSchema.default("mp4").describe(
    'Output container (default mp4); only "mp4" is supported when resolution is "4K"'
  ),
  return_last_frame: HappyWanVideoInputSchema.shape.return_last_frame,
  nsfw_checker: HappyWanVideoInputSchema.shape.nsfw_checker,
});

type HappyWanVideoParsedInput = z.output<typeof HappyWanVideoInputSchema>;
type HappyWanVideoPrimeParsedInput = z.output<
  typeof HappyWanVideoPrimeInputSchema
>;

// The documented cross-field rules, on the parsed input, whose defaults
// (auto, adaptive, -1, sdr) are KIE's own, so an omitted field never conflicts.
// The clip-length totals (45 s of reference video or audio, 90 s of input plus
// output) depend on media the request only links to, so they stay upstream.
function addHappyWanVideoIssues(
  input: Omit<HappyWanVideoParsedInput, "resolution" | "aspect_ratio"> & {
    resolution: string;
    aspect_ratio: string;
  },
  ctx: z.RefinementCtx,
  model: string
): void {
  const references = Boolean(
    input.reference_image_urls?.length ||
    input.reference_video_urls?.length ||
    input.reference_audio_urls?.length
  );
  if ((input.first_frame_url || input.last_frame_url) && references) {
    ctx.addIssue({
      code: "custom",
      message: `${model} does not accept first_frame_url or last_frame_url combined with reference_image_urls, reference_video_urls or reference_audio_urls`,
      path: ["input", "first_frame_url"],
    });
  }
  const task = input.reference_task_type;
  if (task === "edit" || task === "extend") {
    if (!input.reference_video_urls?.length) {
      ctx.addIssue({
        code: "custom",
        message: `${model} reference_task_type "${task}" requires reference_video_urls`,
        path: ["input", "reference_video_urls"],
      });
    }
    if (input.aspect_ratio !== "adaptive") {
      ctx.addIssue({
        code: "custom",
        message: `${model} reference_task_type "${task}" supports only aspect_ratio "adaptive"`,
        path: ["input", "aspect_ratio"],
      });
    }
  }
  if (task === "edit" && input.duration !== -1) {
    ctx.addIssue({
      code: "custom",
      message: `${model} reference_task_type "edit" supports only duration -1`,
      path: ["input", "duration"],
    });
  }
  if (
    !input.prompt &&
    !input.first_frame_url &&
    !input.last_frame_url &&
    !references
  ) {
    ctx.addIssue({
      code: "custom",
      message: `${model} requires a prompt or at least one image, video or audio input`,
      path: ["input", "prompt"],
    });
  }
}

function addHappyWanVideoPrimeIssues(
  input: HappyWanVideoPrimeParsedInput,
  ctx: z.RefinementCtx
): void {
  const model = "happywan/video-prime";
  if (input.dynamic_range === "hdr" && input.resolution !== "4K") {
    ctx.addIssue({
      code: "custom",
      message: `${model} dynamic_range "hdr" is only supported when resolution is "4K"`,
      path: ["input", "dynamic_range"],
    });
  }
  const is4kOnlyAspectRatio =
    input.aspect_ratio === "UHD" || input.aspect_ratio === "DCI";
  if (is4kOnlyAspectRatio && input.resolution !== "4K") {
    ctx.addIssue({
      code: "custom",
      message: `${model} aspect_ratio "${input.aspect_ratio}" is only supported when resolution is "4K"`,
      path: ["input", "aspect_ratio"],
    });
  }
  if (is4kOnlyAspectRatio && (input.first_frame_url || input.last_frame_url)) {
    ctx.addIssue({
      code: "custom",
      message: `${model} aspect_ratio "${input.aspect_ratio}" is not supported with first_frame_url or last_frame_url`,
      path: ["input", "aspect_ratio"],
    });
  }
  if (input.resolution === "4K" && input.output_format !== "mp4") {
    ctx.addIssue({
      code: "custom",
      message: `${model} resolution "4K" supports only output_format "mp4"`,
      path: ["input", "output_format"],
    });
  }
}

export const HappyWanVideoRequestSchema = z
  .object({
    model: z.literal("happywan/video"),
    callBackUrl: z.string().url().optional(),
    input: HappyWanVideoInputSchema,
  })
  .superRefine((value, ctx) =>
    addHappyWanVideoIssues(value.input, ctx, "happywan/video")
  );

export const HappyWanVideoPrimeRequestSchema = z
  .object({
    model: z.literal("happywan/video-prime"),
    callBackUrl: z.string().url().optional(),
    input: HappyWanVideoPrimeInputSchema,
  })
  .superRefine((value, ctx) => {
    addHappyWanVideoIssues(value.input, ctx, "happywan/video-prime");
    addHappyWanVideoPrimeIssues(value.input, ctx);
  });

const MuseHttpUrlSchema = z
  .string()
  .url()
  .regex(/^https?:\/\/.+/i, "Expected a public http(s) URL");

const MusePromptSchema = z
  .string()
  .min(1)
  .max(32000)
  .regex(/\S/, "prompt cannot be blank");

// Muse Image 2.0 (Meta). https://docs.kie.ai/market/muse/image-2-0
// The exact dimensions determine the ratio. Only the pixel budget uses
// the dimensions rounded up to 16-pixel blocks.
function validMuseImageSize(size: string): boolean {
  const [width, height] = size.split("x").map(Number);
  const pixels = Math.ceil(width / 16) * Math.ceil(height / 16) * 256;
  return (
    pixels >= 262144 &&
    pixels <= 4608000 &&
    width <= 4 * height &&
    height <= 4 * width
  );
}

export const MuseImage20AspectRatioSchema = z.enum([
  "auto",
  "1:1",
  "2:3",
  "3:2",
  "3:4",
  "4:3",
  "4:5",
  "5:4",
  "9:16",
  "16:9",
  "21:9",
  "1:4",
  "4:1",
]);
export const MuseImage20ResolutionSchema = z.enum(["1K", "2K"]);
export const MuseImage20OutputFormatSchema = z.enum(["webp", "png", "jpeg"]);

// KIE rejects any extra input field (including n and model) with 422.
export const MuseImage20InputSchema = z.strictObject({
  prompt: MusePromptSchema.describe(
    "Describe the image or edit in 1-32,000 characters. Refer to images as @Image1 through @Image10 in array order (case-sensitive)"
  ),
  aspect_ratio: MuseImage20AspectRatioSchema.default("auto").describe(
    "Output shape. With auto the model chooses the shape and ignores resolution"
  ),
  resolution: MuseImage20ResolutionSchema.default("1K").describe(
    "Output size for a specific aspect_ratio. Both sizes cost one credit"
  ),
  image_size: z
    .string()
    .regex(/^[0-9]+x[0-9]+$/)
    .refine(
      validMuseImageSize,
      "Expected WxH with a ratio from 1:4 to 4:1 and 262,144-4,608,000 pixels after rounding each side up to a multiple of 16"
    )
    .optional()
    .describe(
      "Exact pixel dimensions such as 1280x720. Overrides aspect_ratio and resolution"
    ),
  images: z
    .array(MuseHttpUrlSchema)
    .min(1)
    .max(10)
    .optional()
    .describe(
      "Public HTTP(S) URLs of JPEG, PNG or WebP images. Supply one to edit or up to ten to combine"
    ),
  output_format: MuseImage20OutputFormatSchema.default("webp").describe(
    "File format for the single output image"
  ),
});

// Muse Video 2.0 (Meta). Docs: https://docs.kie.ai/market/muse/video-2-0
// (read 2026-12-18 and again, unchanged, 2026-12-19; the free
// GET /api/v1/models/muse/video-2-0/schema matches). One model id covers four
// usages, chosen by the inputs sent: text to video (prompt only), image to
// video (reference_images plus a prompt that names @Image1, e.g. "use @Image1
// as the first frame"), multimodal reference (reference_images,
// reference_videos and reference_audios named @ImageN / @VideoN / @AudioN,
// numbered from 1 in array order, case-sensitive) and continuing a shot
// (previous_video plus a prompt about what happens next, which calls it "the
// previous video", never @Video). A media item is a public http(s) URL or an
// object holding it. The output is one 720p MP4 with sound. KIE says images,
// aspect_ratio and watermark do not exist for this model and answer 422, so
// they are declared `never` and fail before an OTP is spent. The input
// videos' 30 s total is documented only: the request carries no lengths.
// KIE bills each second of generated video; sound and reference media are
// included (product page, 2026-12-19).
export const MuseVideo20RatioSchema = z.enum([
  "16:9",
  "9:16",
  "1:1",
  "4:3",
  "3:4",
  "21:9",
  "auto",
]);

export const MuseVideo20InputSchema = z.object({
  prompt: MusePromptSchema.describe(
    'What happens in the clip (1-32,000 characters, not blank). Name reference media as @Image1, @Video1, @Audio1 (numbered from 1 in array order, case-sensitive), e.g. "use @Image1 as the first frame" for image to video. With previous_video, call it "the previous video" and describe only what happens next'
  ),
  reference_images: z
    .array(
      z.union([MuseHttpUrlSchema, z.object({ image_url: MuseHttpUrlSchema })])
    )
    .max(20)
    .optional()
    .describe(
      'Reference images, up to 20 (JPEG, PNG or WebP), each a public http(s) URL or {"image_url": "..."}, named @Image1, @Image2, ... in the prompt. One image plus a prompt naming @Image1 as the first frame is image to video'
    ),
  reference_videos: z
    .array(
      z.union([MuseHttpUrlSchema, z.object({ video_url: MuseHttpUrlSchema })])
    )
    .max(5)
    .optional()
    .describe(
      'Reference videos, up to 5 MP4 or MOV clips totalling 30 s or less, each a public http(s) URL or {"video_url": "..."}, named @Video1, @Video2, ... in the prompt (to edit a clip or borrow its camera movement)'
    ),
  reference_audios: z
    .array(
      z.union([MuseHttpUrlSchema, z.object({ audio_url: MuseHttpUrlSchema })])
    )
    .max(5)
    .optional()
    .describe(
      'Reference audio, up to 5 clips (WAV, MP3, OGG, FLAC or M4A), each a public http(s) URL or {"audio_url": "..."}, named @Audio1, @Audio2, ... in the prompt (a voice or music)'
    ),
  previous_video: z
    .union([MuseHttpUrlSchema, z.object({ video_url: MuseHttpUrlSchema })])
    .optional()
    .describe(
      'The shot to continue from, a public http(s) URL or {"video_url": "..."}. The result is a new clip that picks up from its last frame, not the two joined. Can be combined with reference media'
    ),
  ratio: MuseVideo20RatioSchema.default("16:9").describe(
    "Output aspect ratio (documented default 16:9): 16:9 and 9:16 give 1280x720 and 720x1280, 1:1 720x720, 4:3 and 3:4 960x720 and 720x960, 21:9 1344x576; auto lets the model choose from the prompt. With ratio omitted, a 768x1024 first-frame image came back 720x960 (2026-12-19), so send ratio when the shape matters"
  ),
  resolution: z
    .enum(["720p"])
    .default("720p")
    .describe("Output resolution; only 720p (the default)"),
  duration: z
    .union([z.literal(-1), z.number().int().min(4).max(30)])
    .default(10)
    .describe(
      "Output length in whole seconds, 4-30, or -1 to let the model decide (default 10: about 10 s when omitted). The task result reports the actual length, which is what bills"
    ),
  nsfw_checker: z
    .boolean()
    .optional()
    .describe(
      "Extra content filtering; omitted or false returns the model's result directly"
    ),
  images: z
    .never({
      error:
        "muse/video-2-0 has no images field (KIE answers 422); send reference_images",
    })
    .optional()
    .describe("Not accepted: use reference_images"),
  aspect_ratio: z
    .never({
      error:
        "muse/video-2-0 has no aspect_ratio field (KIE answers 422); send ratio",
    })
    .optional()
    .describe("Not accepted: use ratio"),
  watermark: z
    .never({
      error: "muse/video-2-0 has no watermark field (KIE answers 422)",
    })
    .optional()
    .describe("Not accepted"),
});

const MUSE_VIDEO_20_TAG_LISTS = {
  Image: "reference_images",
  Video: "reference_videos",
  Audio: "reference_audios",
} as const;

// Both Muse models number references from one in array order. Only
// Muse Video has audio and video lists.
function checkMuseReferences(
  request:
    | { model: "muse/image-2-0"; input: MuseImage20ParsedInput }
    | { model: "muse/video-2-0"; input: MuseVideo20ParsedInput },
  ctx: z.RefinementCtx
) {
  for (const match of request.input.prompt.matchAll(
    /@(Image|Video|Audio)(\d+)/g
  )) {
    const kind = match[1] as keyof typeof MUSE_VIDEO_20_TAG_LISTS;
    let field: string;
    let count: number;
    let hint = "";
    if (request.model === "muse/image-2-0") {
      if (kind !== "Image") continue;
      field = "images";
      count = request.input.images?.length ?? 0;
    } else {
      const key = MUSE_VIDEO_20_TAG_LISTS[kind];
      field = key;
      count = request.input[key]?.length ?? 0;
      if (
        kind === "Video" &&
        request.input.previous_video !== undefined &&
        count === 0
      )
        hint = '; call previous_video "the previous video", not @Video1';
    }
    const index = Number(match[2]);
    if (index >= 1 && index <= count) continue;
    ctx.addIssue({
      code: "custom",
      message: `${request.model} prompt names ${match[0]}, but ${field} has ${count} item${count === 1 ? "" : "s"} (tags count from 1 in array order)${hint}`,
      path: ["input", "prompt"],
    });
  }
}

export const MuseImage20RequestSchema = z
  .object({
    model: z.literal("muse/image-2-0"),
    callBackUrl: z.string().url().optional(),
    input: MuseImage20InputSchema,
  })
  .superRefine(checkMuseReferences);

export const MuseVideo20RequestSchema = z
  .object({
    model: z.literal("muse/video-2-0"),
    callBackUrl: z.string().url().optional(),
    input: MuseVideo20InputSchema,
  })
  .superRefine(checkMuseReferences);

// ---------------------------------------------------------------------------
// MAGI-2 (Sand.ai) createTask models
// Docs: https://docs.kie.ai/market/magi-2/image-to-video
//       https://docs.kie.ai/market/magi-2/reference-to-video
// ---------------------------------------------------------------------------

// What every MAGI-2 id shares, read on 2026-12-27 from the image-, text- and
// reference-to-video docs pages: a required prompt, `duration`, `resolution`
// (1080p only), `generate_audio` and `seed`. KIE bills each second of output
// video at one rate, with or without sound. The fields are KIE's own: fal and
// WaveSpeed name the frames differently, and fal takes a larger seed.
export const Magi2ResolutionSchema = z.enum(["1080p"]);
export const Magi2DurationSchema = z.number().int().min(4).max(30);

const Magi2MediaUrlSchema = z
  .string()
  .url()
  .regex(/^https?:\/\/.+/i, "Expected a public http(s) URL");

const magi2PromptField = z.string().min(1).max(15000);
const magi2DurationField = Magi2DurationSchema.default(5).describe(
  "Output length in whole seconds, 4-30 (default 5). Billed per second"
);
const magi2ResolutionField = Magi2ResolutionSchema.default("1080p").describe(
  "Output resolution; only 1080p (the default)"
);
const magi2GenerateAudioField = z
  .boolean()
  .default(true)
  .describe(
    "Generate sound with the video: dialogue, sound effects, ambience (default true). false gives a silent video at the same price"
  );
const magi2SeedField = z
  .number()
  .int()
  .min(0)
  .max(2147483647)
  .optional()
  .describe("Optional random seed (0-2147483647); random if omitted");

// Docs: https://docs.kie.ai/market/magi-2/image-to-video
// The free GET /api/v1/models/magi-2/image-to-video/schema lists the same
// fields (2026-12-27).
export const Magi2ImageToVideoInputSchema = z.object({
  first_frame_url: Magi2MediaUrlSchema.describe(
    "First frame, a public http(s) URL. Required. JPG, PNG or WEBP, up to 30 MB. The output follows its aspect ratio (a 4:5 frame came back 3:4 on 2026-12-27); there is no aspect_ratio field"
  ),
  last_frame_url: Magi2MediaUrlSchema.optional().describe(
    "Optional last frame, a public http(s) URL (JPG, PNG or WEBP, up to 30 MB); the video ends on it"
  ),
  prompt: magi2PromptField.describe(
    "The motion, camera moves and sound, 1-15,000 characters. Put dialogue in quotes"
  ),
  duration: magi2DurationField,
  resolution: magi2ResolutionField,
  generate_audio: magi2GenerateAudioField,
  seed: magi2SeedField,
});

export const Magi2ImageToVideoRequestSchema = z.object({
  model: z.literal("magi-2/image-to-video"),
  callBackUrl: z.string().url().optional(),
  input: Magi2ImageToVideoInputSchema,
});

export const Magi2AspectRatioSchema = z.enum([
  "21:9",
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "9:16",
]);

// Docs: https://docs.kie.ai/market/magi-2/reference-to-video
// The free GET /api/v1/models/magi-2/reference-to-video/schema lists the same
// fields (2026-12-28). The clip lengths (2-30 s each, 30 s in all per kind)
// are not in the request, so they are described and not checked.
export const Magi2ReferenceToVideoInputSchema = z.object({
  prompt: magi2PromptField.describe(
    'The subjects, action, camera moves and sound, and how to use each reference file, 1-15,000 characters. KIE documents no reference token: name a file in words, such as "the first reference image". Put dialogue in quotes'
  ),
  reference_image_urls: z
    .array(Magi2MediaUrlSchema)
    .max(10)
    .optional()
    .describe(
      "Reference images, up to 10 public http(s) URLs (JPG, PNG or WEBP). A request needs at least one reference image, video or audio clip"
    ),
  reference_video_urls: z
    .array(Magi2MediaUrlSchema)
    .max(5)
    .optional()
    .describe(
      "Reference videos, up to 5 public http(s) URLs (MP4 or MOV), 2-30 s each and 30 s in all. Their length is not billed"
    ),
  reference_audio_urls: z
    .array(Magi2MediaUrlSchema)
    .max(5)
    .optional()
    .describe(
      "Reference audio clips, up to 5 public http(s) URLs (MP3 or WAV), 2-30 s each and 30 s in all. Their length is not billed"
    ),
  duration: magi2DurationField,
  aspect_ratio: Magi2AspectRatioSchema.default("16:9").describe(
    "Output aspect ratio, default 16:9: 21:9, 16:9, 4:3, 1:1, 3:4 or 9:16. It does not follow the reference files"
  ),
  resolution: magi2ResolutionField,
  generate_audio: magi2GenerateAudioField,
  seed: magi2SeedField,
});

export const Magi2ReferenceToVideoRequestSchema = z
  .object({
    model: z.literal("magi-2/reference-to-video"),
    callBackUrl: z.string().url().optional(),
    input: Magi2ReferenceToVideoInputSchema,
  })
  .superRefine(({ input }, ctx) => {
    if (
      !input.reference_image_urls?.length &&
      !input.reference_video_urls?.length &&
      !input.reference_audio_urls?.length
    ) {
      ctx.addIssue({
        code: "custom",
        message:
          "magi-2/reference-to-video needs at least one reference_image_urls, reference_video_urls or reference_audio_urls entry",
        path: ["input", "reference_image_urls"],
      });
    }
  });

// Docs: https://docs.kie.ai/market/google/nanobanana-2-1
// Same knobs as Nano Banana 2, except image_input accepts at most 10 URLs.
export const NanoBanana21RequestSchema = z.object({
  model: z.literal("nano-banana-2-1"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    prompt: z.string().min(1).max(20000),
    image_input: z.array(z.string().url()).max(10).optional(),
    aspect_ratio: z
      .enum([
        "1:1",
        "1:4",
        "1:8",
        "2:3",
        "3:2",
        "3:4",
        "4:1",
        "4:3",
        "4:5",
        "5:4",
        "8:1",
        "9:16",
        "16:9",
        "21:9",
        "auto",
      ])
      .default("auto"),
    resolution: NanoBananaResolutionSchema.default("1K"),
    output_format: NanoBananaOutputFormatSchema.default("jpg"),
  }),
});

// Docs: https://docs.kie.ai/market/google/nano-banana-3 (re-read 2026-12-11)
// One id covers text-to-image (prompt only), image-to-image (up to 14
// references in image_input), video-referenced generation (video_url), and
// mask editing (mask_url). Against Nano Banana 2.1 it takes up to 14
// references, adds an 8K tier, `background`, `video_url`, `mask_url`, and
// `output_format` (`auto` by default: usually a JPEG, or a PNG when
// `background` is `"transparent"`; with a transparent background, use `"png"`
// or `"webp"` to keep transparency). The docs also restrict reference images to
// PNG or JPEG when `background` is transparent or opaque, require `mask_url` to
// be a PNG of at most 50 MB matching the first `image_input` image's displayed
// dimensions, and cap `video_url` files to MP4/MOV/WebM of at most 100 MB and
// 10 minutes with duration metadata; a URL does not say its file type, size,
// dimensions or duration, so those file-level rules are not checked here.
export const NanoBanana3AspectRatioSchema = z.enum([
  "1:1",
  "2:3",
  "3:2",
  "1:4",
  "4:1",
  "3:4",
  "4:3",
  "4:5",
  "5:4",
  "1:8",
  "8:1",
  "9:16",
  "16:9",
  "21:9",
  "auto",
]);

export const NanoBanana3ResolutionSchema = z.enum(["1K", "2K", "4K", "8K"]);

export const NanoBanana3BackgroundSchema = z.enum([
  "auto",
  "transparent",
  "opaque",
]);

export const NanoBanana3OutputFormatSchema = z.enum([
  "auto",
  "png",
  "jpeg",
  "jpg",
  "webp",
]);

const NanoBanana3HttpUrlSchema = z
  .string()
  .url()
  .regex(/^https?:\/\/.+/i, "Expected an http or https URL");

const refineNanoBanana3 = (
  value: {
    input: {
      image_input?: string[];
      aspect_ratio: string;
      background: string;
      video_url?: string;
      mask_url?: string;
    };
  },
  ctx: z.RefinementCtx
) => {
  const { input } = value;
  if (input.mask_url === undefined) return;
  const imageCount = input.image_input?.length ?? 0;
  if (imageCount === 0) {
    ctx.addIssue({
      code: "custom",
      message:
        "mask_url requires at least one image in image_input (the first image is edited)",
      path: ["input", "image_input"],
    });
  } else if (imageCount > 13) {
    ctx.addIssue({
      code: "custom",
      message: "image_input accepts at most 13 images when mask_url is set",
      path: ["input", "image_input"],
    });
  }
  if (input.aspect_ratio !== "auto") {
    ctx.addIssue({
      code: "custom",
      message: "aspect_ratio must be auto when mask_url is set",
      path: ["input", "aspect_ratio"],
    });
  }
  if (input.background === "transparent" || input.background === "opaque") {
    ctx.addIssue({
      code: "custom",
      message:
        "background cannot be transparent or opaque when mask_url is set",
      path: ["input", "background"],
    });
  }
  if (input.video_url !== undefined) {
    ctx.addIssue({
      code: "custom",
      message: "mask_url cannot be combined with video_url",
      path: ["input", "mask_url"],
    });
  }
};

export const NanoBanana3RequestSchema = z
  .object({
    model: z.literal("nano-banana-3"),
    callBackUrl: z.string().url().optional(),
    input: z.object({
      prompt: z.string().min(1).max(20000),
      // Up to 10 object images and up to 4 character images; JPEG, PNG or WEBP,
      // 50 MB each (at most 13 images when mask_url is set, with the first
      // image edited and the rest used as references). Omit or [] for
      // text-to-image.
      image_input: z.array(z.string().url()).max(14).optional(),
      aspect_ratio: NanoBanana3AspectRatioSchema.default("auto"),
      resolution: NanoBanana3ResolutionSchema.default("1K"),
      background: NanoBanana3BackgroundSchema.default("auto"),
      video_url: NanoBanana3HttpUrlSchema.optional().describe(
        "Optional http(s) URL of a reference video: a public YouTube link (youtube.com or youtu.be) or an MP4, MOV or WebM file (max 100 MB and 10 minutes; must carry duration metadata). Can be combined with image_input; cannot be combined with mask_url."
      ),
      mask_url: NanoBanana3HttpUrlSchema.optional().describe(
        "Optional http(s) URL of a PNG mask image (max 50 MB, same width and height as the first image_input image; white = editable, black = keep). Requires image_input (max 13 images), aspect_ratio auto, background auto, and no video_url."
      ),
      output_format: NanoBanana3OutputFormatSchema.default("auto").describe(
        "Output file format (default auto: usually a JPEG, or a PNG when background is transparent). With a transparent background use png or webp (WebP keeps transparency); jpg and jpeg both return a JPEG."
      ),
    }),
  })
  .superRefine(refineNanoBanana3);

// Docs: https://docs.kie.ai/market/google/nano-banana-3-layer-decomposition
// (re-read 2026-12-11)
// Splits one image into PNG layers: an opaque background layer with the
// elements removed plus one transparent PNG per element, each at its original
// position. By default (`num_layers: "auto"`) the model decides the layer
// count; `num_layers` (integer 3-6, including the background) requests a
// specific total, and `layer_prompts` (3-6 non-blank descriptions of 1-500
// characters, the first for the background) splits layers item by item. When
// both are set, `num_layers` must be `"auto"` or equal to
// `layer_prompts.length`. KIE bills every returned image, the background
// included, at the `resolution` tier. `image_url` must be exactly one public
// PNG or JPEG URL of at most 50 MB; a URL does not say its file type or size,
// so only its form is checked here. Without a prompt every visual element gets
// its own layer.
export const NanoBanana3LayerDecompositionNumLayersSchema = z.union([
  z.number().int().min(3).max(6),
  z.literal("auto"),
]);

const NanoBanana3LayerPromptSchema = z
  .string()
  .min(1)
  .max(500)
  .refine((value) => value.trim().length > 0, {
    message: "layer_prompts items cannot be blank",
  });

const refineNanoBanana3LayerDecomposition = (
  value: {
    input: {
      num_layers: number | "auto";
      layer_prompts?: string[];
    };
  },
  ctx: z.RefinementCtx
) => {
  const { num_layers, layer_prompts } = value.input;
  if (
    layer_prompts !== undefined &&
    typeof num_layers === "number" &&
    num_layers !== layer_prompts.length
  ) {
    ctx.addIssue({
      code: "custom",
      message:
        "num_layers must be auto or equal to layer_prompts.length when both are set",
      path: ["input", "num_layers"],
    });
  }
};

export const NanoBanana3LayerDecompositionRequestSchema = z
  .object({
    model: z.literal("nano-banana-3-layer-decomposition"),
    callBackUrl: z.string().url().optional(),
    input: z.object({
      image_url: z.string().url(),
      prompt: z.string().max(2000).optional(),
      resolution: NanoBanana3ResolutionSchema.default("1K"),
      aspect_ratio: NanoBanana3AspectRatioSchema.default("auto").describe(
        "Aspect ratio of each output layer (default auto: usually follows the source image)."
      ),
      num_layers: NanoBanana3LayerDecompositionNumLayersSchema.default(
        "auto"
      ).describe(
        'Total layers including the background: integer 3-6 or "auto" (default auto: the model decides). Billing follows the number of layers actually returned. When layer_prompts is also set, must be "auto" or equal to layer_prompts.length.'
      ),
      layer_prompts: z
        .array(NanoBanana3LayerPromptSchema)
        .min(3)
        .max(6)
        .optional()
        .describe(
          "Descriptions of the layers to separate (3-6 non-blank items, 1-500 chars each): the first describes the background layer and each following item describes one element layer. When num_layers is also set, num_layers must be auto or equal to the item count."
        ),
    }),
  })
  .superRefine(refineNanoBanana3LayerDecomposition);

// Docs: https://docs.kie.ai/market/google/nano-banana-3-upscale (read
// 2026-12-11)
// Upscales one image to 2K, 4K or 8K and keeps its composition and aspect
// ratio; there is no prompt. `resultJson.resultUrls` holds one upscaled image,
// and KIE bills it by the target `resolution` (`2K` by default). The tiers are
// 2K, 4K and 8K only: unlike the other Nano Banana 3 ids there is no 1K.
// `output_format` is `auto` by default, which returns a JPEG. `image_url` must
// be exactly one public PNG or JPEG URL of at most 50 MB, each side 16 to
// 16,384 px, at most 8192x8192 pixels in total and an aspect ratio between 1:8
// and 8:1; a URL does not say its file type, size or dimensions, so only its
// form is checked here.
export const NanoBanana3UpscaleResolutionSchema = z.enum(["2K", "4K", "8K"]);

export const NanoBanana3UpscaleOutputFormatSchema = z.enum([
  "auto",
  "jpeg",
  "png",
  "webp",
]);

export const NanoBanana3UpscaleRequestSchema = z.object({
  model: z.literal("nano-banana-3-upscale"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    image_url: z.string().url(),
    resolution: NanoBanana3UpscaleResolutionSchema.default("2K").describe(
      "Target resolution of the upscaled image: 2K (default), 4K or 8K. KIE bills by this tier. 8K works best with a source image at 2K or above; a smaller one can still be upscaled to 8K, which takes longer."
    ),
    output_format: NanoBanana3UpscaleOutputFormatSchema.default(
      "auto"
    ).describe(
      "File format of the upscaled image: auto (default, returns a JPEG), jpeg, png or webp."
    ),
  }),
});

// Docs: https://docs.kie.ai/market/google/nano-banana-3-segment
// (read 2026-12-11)
// Cuts out objects from one source image and returns one transparent PNG per
// item in `objects` (in the same order), or one image of the marked object
// when `marked_image_url` is sent alone. At least one of `objects` (1-6
// non-blank strings of 1-200 characters) and `marked_image_url` (a marked copy
// of `image_url` with the same dimensions) is required; when both are set,
// `objects` describes the marked objects. `image_url` and `marked_image_url`
// must be publicly accessible PNG or JPEG URLs of at most 50 MB; a URL does
// not carry its file type, size or dimensions, so only its http(s) form is
// checked here. `placement` defaults to `"original"` (same aspect ratio, object
// at original position) vs `"centered"` (centered, tightly cropped, redrawn as
// a cleaner version); `resolution` defaults to `"1K"` (`1K`/`2K`/`4K`/`8K`).
// KIE bills each output image at the `resolution` tier.
export const NanoBanana3SegmentPlacementSchema = z.enum([
  "original",
  "centered",
]);

const NanoBanana3SegmentObjectSchema = z
  .string()
  .min(1)
  .max(200)
  .refine((value) => value.trim().length > 0, {
    message: "objects items cannot be blank",
  });

const refineNanoBanana3Segment = (
  value: {
    input: {
      objects?: string[];
      marked_image_url?: string;
    };
  },
  ctx: z.RefinementCtx
) => {
  if (
    value.input.objects === undefined &&
    value.input.marked_image_url === undefined
  ) {
    ctx.addIssue({
      code: "custom",
      message:
        "At least one of input.objects or input.marked_image_url is required",
      path: ["input", "objects"],
    });
  }
};

export const NanoBanana3SegmentRequestSchema = z
  .object({
    model: z.literal("nano-banana-3-segment"),
    callBackUrl: z.string().url().optional(),
    input: z.object({
      image_url: NanoBanana3HttpUrlSchema.describe(
        "Public http(s) URL of the source image (PNG or JPEG, max 50 MB)."
      ),
      objects: z
        .array(NanoBanana3SegmentObjectSchema)
        .min(1)
        .max(6)
        .optional()
        .describe(
          "Objects to cut out (1-6 non-blank strings, 1-200 chars each; one transparent PNG per item, in order). At least one of objects or marked_image_url is required; when both are set, items describe the marked objects."
        ),
      marked_image_url: NanoBanana3HttpUrlSchema.optional().describe(
        "Public http(s) URL of a marked copy of image_url (PNG or JPEG, max 50 MB, same dimensions) with the target object marked by a red box or circle. At least one of objects or marked_image_url is required; when used alone, one image of the marked object is returned."
      ),
      placement: NanoBanana3SegmentPlacementSchema.default("original").describe(
        'How each cutout is placed in its output (default "original": source aspect ratio with object at its original position and transparent surroundings; "centered": centered, tightly cropped, and redrawn as a cleaner version).'
      ),
      resolution: NanoBanana3ResolutionSchema.default("1K").describe(
        'Resolution tier of each output image by pixel area ("1K", "2K", "4K", or "8K"; default "1K").'
      ),
      prompt: z
        .string()
        .max(500)
        .optional()
        .describe(
          "Optional additional instructions for the cutout (max 500 chars)."
        ),
    }),
  })
  .superRefine(refineNanoBanana3Segment);

// Docs: https://docs.kie.ai/market/google/nano-banana-2-lite
// Lite uses `image_urls` (not `image_input`) and has no resolution/output_format.
export const NanoBanana2LiteAspectRatioSchema = z.enum([
  "1:1",
  "1:4",
  "1:8",
  "2:3",
  "3:2",
  "3:4",
  "4:1",
  "4:3",
  "4:5",
  "5:4",
  "8:1",
  "9:16",
  "16:9",
  "21:9",
  "auto",
]);

export const NanoBanana2LiteRequestSchema = z.object({
  model: z.literal("nano-banana-2-lite"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    prompt: z.string().min(1).max(20000),
    // Optional references; omit or [] for pure text-to-image. Max 10.
    image_urls: z.array(z.string()).max(10).optional(),
    aspect_ratio: NanoBanana2LiteAspectRatioSchema.default("auto"),
  }),
});

export const GptImageToImageRequestSchema = z.object({
  model: z.literal("gpt-image/1.5-image-to-image"),
  callBackUrl: z.string().optional(),
  input: z.object({
    input_urls: z.array(z.string()).min(1).max(4),
    prompt: z.string().min(1),
    aspect_ratio: z.enum(["1:1", "2:3", "3:2"]).optional(),
    quality: GptImageQualitySchema.optional(),
  }),
});

// Docs: https://docs.kie.ai/market/gpt-image/1-5-text-to-image
// OpenAPI marks aspect_ratio and quality required (documented defaults 1:1 /
// medium). Keep them required without local defaults so callers choose.
export const GptImage15TextToImageAspectRatioSchema = z.enum([
  "1:1",
  "2:3",
  "3:2",
]);

export const GptImage15TextToImageRequestSchema = z.object({
  model: z.literal("gpt-image/1.5-text-to-image"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1),
    aspect_ratio: GptImage15TextToImageAspectRatioSchema,
    quality: GptImageQualitySchema,
  }),
});

// GPT Image 2 text-to-image and image-to-image, from the docs read on
// 2026-11-19 (ac-ftdouc). Both pages now take the same 16 aspect ratios
// (image-to-image gained 2:1, 1:2, 3:1, 1:3 and 9:21) and an optional
// `background`, "only supported when the resolution is 1K"; that rule is
// enforced below. The pages also say 2K does not support 5:4, 4:5, 3:1, 1:3
// or 9:21 and 4K does not support 3:1, 1:3 or 9:21. Those combinations are
// described on the fields but not refused locally: text-to-image has accepted
// them since it shipped, so refusing them now would break callers (the
// mayor's no-tightening ruling of 2026-11-19), and KIE refuses them at task
// creation.
export const GptImage2BackgroundSchema = z.enum([
  "transparent",
  "opaque",
  "auto",
]);

const refineGptImage2Background = (
  value: { input: { resolution?: string; background?: string } },
  ctx: z.RefinementCtx
) => {
  if (
    value.input.background !== undefined &&
    value.input.resolution !== undefined &&
    value.input.resolution !== "1K"
  ) {
    ctx.addIssue({
      code: "custom",
      message: "background is only supported at 1K resolution",
      path: ["input", "background"],
    });
  }
};

export const GptImage2ImageToImageAspectRatioSchema = z.enum([
  "auto",
  "1:1",
  "3:2",
  "2:3",
  "4:3",
  "3:4",
  "5:4",
  "4:5",
  "16:9",
  "9:16",
  "2:1",
  "1:2",
  "3:1",
  "1:3",
  "21:9",
  "9:21",
]);

export const GptImage2ImageToImageResolutionSchema = z.enum(["1K", "2K", "4K"]);

export const GptImage2ImageToImageRequestSchema = z
  .object({
    model: z.literal("gpt-image-2-image-to-image"),
    callBackUrl: z.string().optional(),
    input: z.object({
      prompt: z.string().min(1).max(20000),
      input_urls: z.array(z.string()).min(1).max(16),
      aspect_ratio: GptImage2ImageToImageAspectRatioSchema.default("auto"),
      resolution: GptImage2ImageToImageResolutionSchema.default("1K"),
      background: GptImage2BackgroundSchema.optional(),
      nsfw_checker: z.boolean().default(false),
    }),
  })
  .superRefine(refineGptImage2Background);

export const GptImage2TextToImageAspectRatioSchema = z.enum([
  "auto",
  "1:1",
  "3:2",
  "2:3",
  "4:3",
  "3:4",
  "5:4",
  "4:5",
  "9:16",
  "16:9",
  "2:1",
  "1:2",
  "3:1",
  "1:3",
  "21:9",
  "9:21",
]);

export const GptImage2TextToImageResolutionSchema = z.enum(["1K", "2K", "4K"]);

export const GptImage2TextToImageRequestSchema = z
  .object({
    model: z.literal("gpt-image-2-text-to-image"),
    callBackUrl: z.string().optional(),
    input: z.object({
      prompt: z.string().min(1).max(20000),
      aspect_ratio: GptImage2TextToImageAspectRatioSchema.default("auto"),
      resolution: GptImage2TextToImageResolutionSchema.default("1K"),
      background: GptImage2BackgroundSchema.optional(),
      nsfw_checker: z.boolean().default(false),
    }),
  })
  .superRefine(refineGptImage2Background);

export const GptImage25AspectRatioSchema = z.enum([
  "auto",
  "1:1",
  "3:2",
  "2:3",
  "4:3",
  "3:4",
  "16:9",
  "9:16",
  "21:9",
  "27:16",
  "16:27",
  "9:8",
  "8:9",
]);
// Default observed 2026-09-11: an omitted `resolution` (probe task
// 366e2065ed94e590a9e1201e1f1e1704, prompt "A lighthouse on a rocky
// headland...") rendered at 1672x941 and was billed 6 credits, matching the
// explicit-1K control (task d3ae2f2a30160c174c3b02886486f85b, same 1672x941,
// same 6 credits) exactly (plans/ac-1m1js4 REQ-009). The requests still post
// exactly what the caller sends (kie.ts createTask), so the recorded probe
// body carries no resolution.
export const GptImage25ResolutionSchema = z.enum(["1K", "2K", "4K"]);
export const GptImage25BackgroundSchema = z.enum([
  "transparent",
  "opaque",
  "auto",
]);

// The pages: "The 27:16, 16:27, 9:8 and 8:9 aspect ratios support 1K only.
// 2K and 4K are available for other aspect ratios."
const GPT_IMAGE_25_ONE_K_ONLY_RATIOS = new Set([
  "27:16",
  "16:27",
  "9:8",
  "8:9",
]);
const refineGptImage25Resolution = (
  value: { input: { aspect_ratio: string; resolution?: string } },
  ctx: z.RefinementCtx
) => {
  if (
    GPT_IMAGE_25_ONE_K_ONLY_RATIOS.has(value.input.aspect_ratio) &&
    value.input.resolution !== undefined &&
    value.input.resolution !== "1K"
  ) {
    ctx.addIssue({
      code: "custom",
      message:
        "27:16, 16:27, 9:8 and 8:9 support 1K only; 2K and 4K need another aspect_ratio",
      path: ["input", "resolution"],
    });
  }
};

// Docs: https://docs.kie.ai/market/gpt/gpt-image-2-5-flare-text-to-image
export const GptImage25FlareTextToImageRequestSchema = z
  .object({
    model: z.literal("gpt-image-2-5-flare-text-to-image"),
    callBackUrl: z.string().optional(),
    input: z.object({
      prompt: z.string().min(1).max(20000),
      aspect_ratio: GptImage25AspectRatioSchema.default("auto"),
      resolution: GptImage25ResolutionSchema.default("1K"),
      background: GptImage25BackgroundSchema.optional(),
    }),
  })
  .superRefine(refineGptImage25Resolution);

// Docs: https://docs.kie.ai/market/gpt/gpt-image-2-5-flare-image-to-image
export const GptImage25FlareImageToImageRequestSchema = z
  .object({
    model: z.literal("gpt-image-2-5-flare-image-to-image"),
    callBackUrl: z.string().optional(),
    input: z.object({
      prompt: z.string().min(1).max(20000),
      input_urls: z.array(z.string()).min(1).max(16),
      aspect_ratio: GptImage25AspectRatioSchema.default("auto"),
      resolution: GptImage25ResolutionSchema.default("1K"),
      background: GptImage25BackgroundSchema.optional(),
    }),
  })
  .superRefine(refineGptImage25Resolution);

// Docs: https://docs.kie.ai/market/gpt/gpt-image-2-5-sunburst-text-to-image
export const GptImage25SunburstTextToImageRequestSchema = z
  .object({
    model: z.literal("gpt-image-2-5-sunburst-text-to-image"),
    callBackUrl: z.string().optional(),
    input: z.object({
      prompt: z.string().min(1).max(20000),
      aspect_ratio: GptImage25AspectRatioSchema.default("auto"),
      resolution: GptImage25ResolutionSchema.default("1K"),
      background: GptImage25BackgroundSchema.optional(),
    }),
  })
  .superRefine(refineGptImage25Resolution);

// Docs: https://docs.kie.ai/market/gpt/gpt-image-2-5-sunburst-image-to-image
export const GptImage25SunburstImageToImageRequestSchema = z
  .object({
    model: z.literal("gpt-image-2-5-sunburst-image-to-image"),
    callBackUrl: z.string().optional(),
    input: z.object({
      prompt: z.string().min(1).max(20000),
      input_urls: z.array(z.string()).min(1).max(16),
      aspect_ratio: GptImage25AspectRatioSchema.default("auto"),
      resolution: GptImage25ResolutionSchema.default("1K"),
      background: GptImage25BackgroundSchema.optional(),
    }),
  })
  .superRefine(refineGptImage25Resolution);

// GPT Image 2.6 (Sunburst, Flare), from the docs OpenAPI read on 2026-11-12.
// kie spells the 2.6 ids version-first with a `/` before the tier and task
// (`gpt-image-2-6/sunburst-text-to-image`), where 2.5 joined everything with
// dashes. The Sunburst and Flare pages are identical apart from their names.
// The models bill tokens: text input, image input and image output, plus the
// SVG author model's tokens for `svg` output.
export const GptImage26AspectRatioSchema = z.enum([
  "auto",
  "1:1",
  "3:2",
  "2:3",
  "4:3",
  "3:4",
  "5:4",
  "4:5",
  "16:9",
  "9:16",
  "2:1",
  "1:2",
  "21:9",
  "9:21",
  "3:1",
  "1:3",
]);
export const GptImage26ResolutionSchema = z.enum(["1K", "2K", "4K"]);
export const GptImage26QualitySchema = z.enum([
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
  "auto",
]);
export const GptImage26BackgroundSchema = z.enum([
  "transparent",
  "opaque",
  "auto",
]);
export const GptImage26OutputFormatSchema = z.enum([
  "png",
  "jpeg",
  "webp",
  "gif",
  "svg",
]);
export const GptImage26ComplexitySchema = z.enum(["low", "medium", "high"]);
export const GptImage26ModerationSchema = z.enum(["auto", "low"]);

// `svg.model` names the kie chat model that writes the SVG. kie adds chat
// models on its own cadence, so the three documented ids stay enumerated and
// the alias admits the same `gpt-<version>-<name>` grammar (`gpt-6-sol`,
// `gpt-5.6-luna`), as fal's GPT Image 2.6 `svg_model` does.
export const GptImage26SvgModelSchema = z
  .enum(["gpt-6-sol", "gpt-5.6-luna", "gpt-5.6-terra"])
  .or(
    z
      .string()
      .regex(
        /^gpt-\d+(?:\.\d+)?-[a-z]+$/,
        "Expected a listed SVG author model or a kie GPT chat id (e.g. gpt-6-luna)"
      )
  );
export const GptImage26SvgSchema = z.object({
  model: GptImage26SvgModelSchema.default("gpt-5.6-luna"),
});

// The GIF per-frame size: `auto` (currently 512x512) or WIDTHxHEIGHT with both
// edges multiples of 16. The sprite-sheet limits (each side at most 3840, at
// most 8,294,400 pixels, a long/short ratio of at most 3:1) depend on
// `frame_count`; kie answers 400 when a sheet breaks them.
export const GptImage26GifSizeSchema = z
  .string()
  .regex(/^(?:auto|\d+x\d+)$/, "Expected auto or WIDTHxHEIGHT (e.g. 512x512)")
  .refine(
    (value) =>
      value === "auto" ||
      value.split("x").every((edge) => Number(edge) % 16 === 0),
    "GIF frame width and height must both be multiples of 16"
  );

// Format-conditional fields, as the pages state them: a transparent
// background needs png, webp or gif (the image-to-image page says so in all
// three places; one text-to-image line omits gif); output_compression is for
// jpeg and webp only; size, frame_count and frame_duration_ms are GIF fields;
// the svg object is sent only for svg output.
const GPT_IMAGE_26_TRANSPARENT_FORMATS: ReadonlySet<string> = new Set([
  "png",
  "webp",
  "gif",
]);
const GPT_IMAGE_26_COMPRESSED_FORMATS: ReadonlySet<string> = new Set([
  "jpeg",
  "webp",
]);
const GPT_IMAGE_26_GIF_FIELDS = [
  "size",
  "frame_count",
  "frame_duration_ms",
] as const;
const refineGptImage26Output = (
  value: {
    input: {
      output_format: string;
      background: string;
      output_compression?: number;
      size?: string;
      frame_count?: number;
      frame_duration_ms?: number;
      svg?: unknown;
    };
  },
  ctx: z.RefinementCtx
) => {
  const { input } = value;
  const format = input.output_format;
  if (
    input.background === "transparent" &&
    !GPT_IMAGE_26_TRANSPARENT_FORMATS.has(format)
  ) {
    ctx.addIssue({
      code: "custom",
      message: "background transparent needs output_format png, webp or gif",
      path: ["input", "background"],
    });
  }
  if (
    input.output_compression !== undefined &&
    !GPT_IMAGE_26_COMPRESSED_FORMATS.has(format)
  ) {
    ctx.addIssue({
      code: "custom",
      message:
        "output_compression applies to jpeg and webp only; omit it for other formats",
      path: ["input", "output_compression"],
    });
  }
  if (format !== "gif") {
    for (const field of GPT_IMAGE_26_GIF_FIELDS) {
      if (input[field] !== undefined) {
        ctx.addIssue({
          code: "custom",
          message: `${field} is a GIF field; send it only with output_format gif`,
          path: ["input", field],
        });
      }
    }
  }
  if (input.svg !== undefined && format !== "svg") {
    ctx.addIssue({
      code: "custom",
      message: "svg is sent only with output_format svg",
      path: ["input", "svg"],
    });
  }
};

// Docs: https://docs.kie.ai/market/gpt/gpt-image-2-6-sunburst-text-to-image
export const GptImage26SunburstTextToImageRequestSchema = z
  .object({
    model: z.literal("gpt-image-2-6/sunburst-text-to-image"),
    callBackUrl: z.string().optional(),
    input: z.object({
      prompt: z.string().min(1).max(32000),
      aspect_ratio: GptImage26AspectRatioSchema.default("auto"),
      resolution: GptImage26ResolutionSchema.default("1K"),
      quality: GptImage26QualitySchema.default("medium"),
      background: GptImage26BackgroundSchema.default("auto"),
      output_format: GptImage26OutputFormatSchema.default("png"),
      complexity: GptImage26ComplexitySchema.default("high"),
      moderation: GptImage26ModerationSchema.default("low"),
      output_compression: z.number().int().min(0).max(100).optional(),
      size: GptImage26GifSizeSchema.optional(),
      frame_count: z.number().int().min(2).max(16).optional(),
      frame_duration_ms: z.number().int().min(20).max(2000).optional(),
      svg: GptImage26SvgSchema.optional(),
    }),
  })
  .superRefine(refineGptImage26Output);

// Image-to-image adds the edit inputs: up to 16 reference images, an inpaint
// `mask_url`, or `markup` (a transparent PNG overlaid on the first reference).
// The page: mask_url and markup "cannot be used together", and mask_url is
// not sent with gif or svg output. There is no GIF `size` field here.
const refineGptImage26Edit = (
  value: {
    input: { output_format: string; mask_url?: string; markup?: string };
  },
  ctx: z.RefinementCtx
) => {
  const { input } = value;
  if (input.mask_url !== undefined && input.markup !== undefined) {
    ctx.addIssue({
      code: "custom",
      message: "mask_url and markup cannot be used together",
      path: ["input", "markup"],
    });
  }
  if (
    input.mask_url !== undefined &&
    (input.output_format === "gif" || input.output_format === "svg")
  ) {
    ctx.addIssue({
      code: "custom",
      message: "mask_url is not sent with gif or svg output",
      path: ["input", "mask_url"],
    });
  }
};

// Docs: https://docs.kie.ai/market/gpt/gpt-image-2-6-sunburst-image-to-image
export const GptImage26SunburstImageToImageRequestSchema = z
  .object({
    model: z.literal("gpt-image-2-6/sunburst-image-to-image"),
    callBackUrl: z.string().optional(),
    input: z.object({
      prompt: z.string().min(1).max(32000),
      input_urls: z.array(z.string()).min(1).max(16),
      mask_url: z.string().optional(),
      markup: z.string().optional(),
      aspect_ratio: GptImage26AspectRatioSchema.default("auto"),
      resolution: GptImage26ResolutionSchema.default("1K"),
      quality: GptImage26QualitySchema.default("medium"),
      background: GptImage26BackgroundSchema.default("auto"),
      output_format: GptImage26OutputFormatSchema.default("png"),
      complexity: GptImage26ComplexitySchema.default("high"),
      moderation: GptImage26ModerationSchema.default("low"),
      output_compression: z.number().int().min(0).max(100).optional(),
      frame_count: z.number().int().min(2).max(16).optional(),
      frame_duration_ms: z.number().int().min(20).max(2000).optional(),
      svg: GptImage26SvgSchema.optional(),
    }),
  })
  .superRefine(refineGptImage26Output)
  .superRefine(refineGptImage26Edit);

// The Flare pages equal the Sunburst pages apart from their names, so each
// Flare schema repeats its Sunburst twin's fields and rules.
// Docs: https://docs.kie.ai/market/gpt/gpt-image-2-6-flare-text-to-image
export const GptImage26FlareTextToImageRequestSchema = z
  .object({
    model: z.literal("gpt-image-2-6/flare-text-to-image"),
    callBackUrl: z.string().optional(),
    input: z.object({
      prompt: z.string().min(1).max(32000),
      aspect_ratio: GptImage26AspectRatioSchema.default("auto"),
      resolution: GptImage26ResolutionSchema.default("1K"),
      quality: GptImage26QualitySchema.default("medium"),
      background: GptImage26BackgroundSchema.default("auto"),
      output_format: GptImage26OutputFormatSchema.default("png"),
      complexity: GptImage26ComplexitySchema.default("high"),
      moderation: GptImage26ModerationSchema.default("low"),
      output_compression: z.number().int().min(0).max(100).optional(),
      size: GptImage26GifSizeSchema.optional(),
      frame_count: z.number().int().min(2).max(16).optional(),
      frame_duration_ms: z.number().int().min(20).max(2000).optional(),
      svg: GptImage26SvgSchema.optional(),
    }),
  })
  .superRefine(refineGptImage26Output);

// Docs: https://docs.kie.ai/market/gpt/gpt-image-2-6-flare-image-to-image
export const GptImage26FlareImageToImageRequestSchema = z
  .object({
    model: z.literal("gpt-image-2-6/flare-image-to-image"),
    callBackUrl: z.string().optional(),
    input: z.object({
      prompt: z.string().min(1).max(32000),
      input_urls: z.array(z.string()).min(1).max(16),
      mask_url: z.string().optional(),
      markup: z.string().optional(),
      aspect_ratio: GptImage26AspectRatioSchema.default("auto"),
      resolution: GptImage26ResolutionSchema.default("1K"),
      quality: GptImage26QualitySchema.default("medium"),
      background: GptImage26BackgroundSchema.default("auto"),
      output_format: GptImage26OutputFormatSchema.default("png"),
      complexity: GptImage26ComplexitySchema.default("high"),
      moderation: GptImage26ModerationSchema.default("low"),
      output_compression: z.number().int().min(0).max(100).optional(),
      frame_count: z.number().int().min(2).max(16).optional(),
      frame_duration_ms: z.number().int().min(20).max(2000).optional(),
      svg: GptImage26SvgSchema.optional(),
    }),
  })
  .superRefine(refineGptImage26Output)
  .superRefine(refineGptImage26Edit);

// Seedream 5.0 Lite quality tiers and output formats, from the text-to-image
// and image-to-image docs read on 2026-11-19 (ac-bxpbil): basic outputs 2K,
// high 3K and ultra 4K images. The models shipped with basic and high and no
// output format. KIE bills a flat 5.5 credits per image at every tier.
// Docs: https://docs.kie.ai/market/seedream/5-lite-text-to-image
export const SeedreamLiteQualitySchema = z.enum(["basic", "high", "ultra"]);

// The docs list png and jpeg with no default and say "Set this field
// explicitly", without making it required. It stays optional with no local
// default, so an omitted format is never sent and existing callers keep
// working.
export const SeedreamLiteOutputFormatSchema = z.enum(["png", "jpeg"]);

// GPT Image 2.6 through kie's economy channel, from the docs OpenAPI read on
// 2026-11-12 and 2026-11-19. kie: "Same GPT Image 2.6 model, served through
// our economy channel at a flat per-image price, 1K only". The contract is
// narrower than Sunburst and Flare, so it has its own blocks: eight aspect
// ratios, no quality, resolution or complexity, png or gif only, and a
// string-valued `frame_count`. `frame_count` and `frame_duration_ms` default
// to `auto` (the docs example sends both with png) and take an explicit value
// only with gif output.
export const GptImage26EconomyAspectRatioSchema = z.enum([
  "auto",
  "1:1",
  "16:9",
  "9:16",
  "3:2",
  "2:3",
  "21:9",
  "4:3",
]);
export const GptImage26EconomyOutputFormatSchema = z.enum(["png", "gif"]);
export const GptImage26EconomyFrameCountSchema = z.enum([
  "auto",
  "4",
  "9",
  "16",
  "25",
  "36",
  "64",
]);
// Any integer from 20 to 2000 ms (kie rounds it to a multiple of 10), or auto.
export const GptImage26EconomyFrameDurationSchema = z.union([
  z.literal("auto"),
  z.number().int().min(20).max(2000),
]);

const refineGptImage26Economy = (
  value: {
    input: {
      output_format: string;
      frame_count: string;
      frame_duration_ms: number | "auto";
    };
  },
  ctx: z.RefinementCtx
) => {
  if (value.input.output_format === "gif") return;
  for (const field of ["frame_count", "frame_duration_ms"] as const) {
    if (value.input[field] !== "auto") {
      ctx.addIssue({
        code: "custom",
        message: `${field} is a GIF field; leave it auto unless output_format is gif`,
        path: ["input", field],
      });
    }
  }
};

// `aspect_ratio` is required here, although the docs mark it optional with an
// `auto` default. Kie does not apply that default: four createTask calls that
// sent only `prompt` (2026-11-12 and 2026-11-19) were accepted, then failed
// upstream within 0.4 s with failCode 500 "Internal Error, Please try again
// later." (credits refunded). The same prompt plus `aspect_ratio: "auto"`
// alone succeeded and billed 5 credits, as did the docs request example's body
// with every field set. So `aspect_ratio` carries no `.default()` and the
// createTask guard rejects a body without it locally. The other optional
// fields keep their documented defaults. Do not relax `aspect_ratio` to
// `.optional()` or `.default()` without re-confirming against a live
// createTask call.
// Docs: https://docs.kie.ai/market/gpt/gpt-image-2-6-economy-text-to-image
export const GptImage26EconomyTextToImageRequestSchema = z
  .object({
    model: z.literal("gpt-image-2-6/economy-text-to-image"),
    callBackUrl: z.string().optional(),
    input: z.object({
      prompt: z.string().min(1).max(20000),
      aspect_ratio: GptImage26EconomyAspectRatioSchema,
      background: GptImage26BackgroundSchema.default("auto"),
      output_format: GptImage26EconomyOutputFormatSchema.default("png"),
      frame_count: GptImage26EconomyFrameCountSchema.default("auto"),
      frame_duration_ms: GptImage26EconomyFrameDurationSchema.default("auto"),
    }),
  })
  .superRefine(refineGptImage26Economy);

// Image-to-image on the economy channel takes png output only, with no GIF
// fields. The docs make `input_urls` optional (up to 16 JPEG, PNG or WebP
// URLs). `aspect_ratio` is required here for the reason text-to-image gives:
// kie documents an `auto` default but fails a task sent without the field.
// Docs: https://docs.kie.ai/market/gpt/gpt-image-2-6-economy-image-to-image
export const GptImage26EconomyImageToImageOutputFormatSchema = z.enum(["png"]);

export const GptImage26EconomyImageToImageRequestSchema = z.object({
  model: z.literal("gpt-image-2-6/economy-image-to-image"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(20000),
    input_urls: z.array(z.string()).max(16).optional(),
    aspect_ratio: GptImage26EconomyAspectRatioSchema,
    background: GptImage26BackgroundSchema.default("auto"),
    output_format:
      GptImage26EconomyImageToImageOutputFormatSchema.default("png"),
  }),
});

// `quality` is required here despite carrying an upstream default. Kie's docs
// list it as optional defaulting to `basic`, but POST /api/v1/jobs/createTask
// answers 422 with `{"code":422,"msg":"This field is required"}` when the key
// is absent from `input` — the documented default is never applied server-side
// for the seedream/5-lite models. Omitting `.default("basic")` here is
// deliberate: defaulting locally would paper over the upstream 422 and send a
// quality the caller never chose. Required-ness forces callers to pick
// basic/high/ultra explicitly. Do not relax to `.optional()` or `.default()`
// without re-confirming against a live createTask call.
// Docs: https://docs.kie.ai/market/seedream-5-lite-image-to-image
export const SeedreamImageToImageRequestSchema = z.object({
  model: z.literal("seedream/5-lite-image-to-image"),
  callBackUrl: z.string().optional(),
  input: z.object({
    image_urls: z.array(z.string()).min(1).max(14),
    prompt: z.string().min(3).max(3000),
    aspect_ratio: z
      .enum(["1:1", "4:3", "3:4", "16:9", "9:16", "2:3", "3:2", "21:9"])
      .default("16:9"),
    quality: SeedreamLiteQualitySchema,
    output_format: SeedreamLiteOutputFormatSchema.optional(),
    nsfw_checker: z.boolean().default(false),
  }),
});

// `quality` is required for the same reason as the image-to-image sibling
// above: Kie documents a `basic` default, but seedream/5-lite createTask
// answers `"This field is required"` when the key is absent. See the note on
// SeedreamImageToImageRequestSchema.
// Docs: https://docs.kie.ai/market/seedream/5-lite-text-to-image
export const SeedreamTextToImageRequestSchema = z.object({
  model: z.literal("seedream/5-lite-text-to-image"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(3).max(3000),
    aspect_ratio: z
      .enum(["1:1", "4:3", "3:4", "16:9", "9:16", "2:3", "3:2", "21:9"])
      .default("16:9"),
    quality: SeedreamLiteQualitySchema,
    output_format: SeedreamLiteOutputFormatSchema.optional(),
    nsfw_checker: z.boolean().default(false),
  }),
});

// The eight Seedream 5 Pro aspect ratios, shared by text-to-image and
// image-to-image. Both docs pages list 21:9, as read on 2026-11-19
// (ac-51w0vl); the models shipped with the first seven.
// Docs: https://docs.kie.ai/market/seedream/5-pro-text-to-image
export const SeedreamProAspectRatioSchema = z.enum([
  "1:1",
  "4:3",
  "3:4",
  "16:9",
  "9:16",
  "2:3",
  "3:2",
  "21:9",
]);

// seedream/5-pro-image-to-image is the higher-fidelity sibling of the lite
// variant: fewer input images (max 10 vs 14) and an extra png/jpeg
// output_format. Like the lite models, Kie rejects createTask with
// `"This field is required"` when `quality` is missing despite docs listing a
// default, so treat it as required at the SDK boundary.
// Docs: https://docs.kie.ai/market/seedream/5-pro-image-to-image
export const SeedreamProImageToImageRequestSchema = z.object({
  model: z.literal("seedream/5-pro-image-to-image"),
  callBackUrl: z.string().optional(),
  input: z.object({
    image_urls: z.array(z.string()).min(1).max(10),
    prompt: z.string().min(3).max(5000),
    aspect_ratio: SeedreamProAspectRatioSchema.default("1:1"),
    quality: z.enum(["basic", "high"]),
    output_format: z.enum(["png", "jpeg"]).default("png"),
    nsfw_checker: z.boolean().default(false),
  }),
});

// seedream/5-pro-text-to-image is the text-only sibling of the pro
// image-to-image model: same aspect ratios, quality tiers, and png/jpeg
// output_format, but no image_urls input. Like the other seedream models,
// Kie rejects createTask with `"This field is required"` when `quality` is
// missing despite the docs listing a default, so treat it as required at the
// SDK boundary.
// Docs: https://docs.kie.ai/market/seedream/5-pro-text-to-image
export const SeedreamProTextToImageRequestSchema = z.object({
  model: z.literal("seedream/5-pro-text-to-image"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(3).max(5000),
    aspect_ratio: SeedreamProAspectRatioSchema.default("1:1"),
    quality: z.enum(["basic", "high"]),
    output_format: z.enum(["png", "jpeg"]).default("png"),
    nsfw_checker: z.boolean().default(false),
  }),
});

// Docs: https://docs.kie.ai/market/seedream/5-flash-text-to-image
// Flash uses size rather than the Pro model's quality selector.
export const SeedreamFlashTextToImageRequestSchema = z.object({
  model: z.literal("seedream/5-flash-text-to-image"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    prompt: z.string().min(3).max(5000),
    aspect_ratio: z
      .enum(["1:1", "4:3", "3:4", "16:9", "9:16", "2:3", "3:2", "21:9"])
      .default("1:1"),
    size: z.enum(["1K", "1.5K", "2K"]).default("1K"),
    output_format: z.enum(["png", "jpeg"]).default("png"),
    nsfw_checker: z.boolean().optional(),
  }),
});

// Docs: https://docs.kie.ai/market/seedream/5-flash-image-to-image
export const SeedreamFlashImageToImageRequestSchema = z.object({
  model: z.literal("seedream/5-flash-image-to-image"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    image_urls: z.array(z.string().url()).min(1).max(10),
    prompt: z.string().min(3).max(5000),
    aspect_ratio: z
      .enum(["1:1", "4:3", "3:4", "16:9", "9:16", "2:3", "3:2", "21:9"])
      .default("1:1"),
    size: z.enum(["1K", "1.5K", "2K"]).default("1K"),
    output_format: z.enum(["png", "jpeg"]).default("png"),
    nsfw_checker: z.boolean().optional(),
  }),
});

// Seedream 5 Pro layer decomposition accepts one remote source image and
// separates automatically detected or prompt-selected elements into layers.
// The documented defaults are applied when parsing, while createTask still
// sends the caller's original request unchanged after validation.
export const SeedreamProLayerDecompositionRequestSchema = z.object({
  model: z.literal("seedream/5-pro-layer-decomposition"),
  callBackUrl: z.string().optional(),
  input: z.object({
    image_url: z.string().url(),
    prompt: z.string().max(5000).optional(),
    size: z.enum(["auto", "1K", "1.5K", "2K"]).default("auto"),
    output_format: z.enum(["png", "jpeg"]).default("jpeg"),
  }),
});

// Docs: https://docs.kie.ai/market/seedream/5-flash-layer-decomposition
// The product page also exposes the optional nsfw_checker field.
export const SeedreamFlashLayerDecompositionRequestSchema = z.object({
  model: z.literal("seedream/5-flash-layer-decomposition"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    image_url: z.string().url(),
    prompt: z.string().min(3).max(5000).optional(),
    size: z.enum(["auto", "1K", "1.5K", "2K"]).default("auto"),
    output_format: z.enum(["png", "jpeg"]).default("jpeg"),
    nsfw_checker: z.boolean().optional(),
  }),
});

// Seedream 5.5 generation and editing, from the OpenAPI read on 2026-11-27.
// Both take a size tier (default 2K) that sets the price, png or jpeg
// output, and a `background` whose `transparent` needs png. Each input image
// bills on top of the output image.
export const Seedream55SizeSchema = z.enum(["1K", "1.5K", "2K", "3K"]);
export const Seedream55OutputFormatSchema = z.enum(["png", "jpeg"]);
export const Seedream55BackgroundSchema = z.enum([
  "auto",
  "transparent",
  "opaque",
]);

const refineSeedream55Background = (
  value: { input: { background: string; output_format: string } },
  ctx: z.RefinementCtx
) => {
  if (
    value.input.background === "transparent" &&
    value.input.output_format !== "png"
  ) {
    ctx.addIssue({
      code: "custom",
      message:
        "background transparent is available only with output_format png",
      path: ["input", "background"],
    });
  }
};

// Docs: https://docs.kie.ai/market/seedream/5-5-image-to-image
export const Seedream55ImageToImageRequestSchema = z
  .object({
    model: z.literal("seedream/5-5-image-to-image"),
    callBackUrl: z.string().optional(),
    input: z.object({
      prompt: z.string().min(5).max(5000),
      image_urls: z.array(z.string().url()).min(1).max(10),
      aspect_ratio: z
        .enum([
          "1:1",
          "4:3",
          "3:4",
          "16:9",
          "9:16",
          "2:3",
          "3:2",
          "21:9",
          "auto",
        ])
        .default("auto"),
      size: Seedream55SizeSchema.default("2K"),
      output_format: Seedream55OutputFormatSchema.default("png"),
      background: Seedream55BackgroundSchema.default("auto"),
      nsfw_checker: z.boolean().default(false),
    }),
  })
  .superRefine(refineSeedream55Background)
  .refine(({ input }) => input.size !== "3K" || input.aspect_ratio !== "auto", {
    message: "3K requires a fixed aspect_ratio",
    path: ["input", "aspect_ratio"],
  });

// Docs: https://docs.kie.ai/market/seedream/5-5-text-to-image
// Text-to-image requires `aspect_ratio` and has no `auto` value; the other
// fields share image-to-image's enums, defaults and background rule.
export const Seedream55TextToImageRequestSchema = z
  .object({
    model: z.literal("seedream/5-5-text-to-image"),
    callBackUrl: z.string().optional(),
    input: z.object({
      prompt: z.string().min(5).max(5000),
      aspect_ratio: z.enum([
        "1:1",
        "4:3",
        "3:4",
        "16:9",
        "9:16",
        "2:3",
        "3:2",
        "21:9",
      ]),
      size: Seedream55SizeSchema.default("2K"),
      output_format: Seedream55OutputFormatSchema.default("png"),
      background: Seedream55BackgroundSchema.default("auto"),
      nsfw_checker: z.boolean().default(false),
    }),
  })
  .superRefine(refineSeedream55Background);

// Docs: https://docs.kie.ai/market/seedream/5-5-layer-decomposition
// One source image splits into a base image plus separated layers. `size`
// adds `auto` (keep the input size, clamped to 1K-2K; billed at the 2K rate),
// `output_format` sets only the base image (layers are always transparent
// PNG), and `max_images` caps the returned images, the base included. KIE
// bills the images it actually returns. There is no `background` field.
export const Seedream55LayerDecompositionRequestSchema = z.object({
  model: z.literal("seedream/5-5-layer-decomposition"),
  callBackUrl: z.string().optional(),
  input: z.object({
    image_url: z.string().url(),
    prompt: z.string().max(2000).optional(),
    size: z.enum(["auto", "1K", "1.5K", "2K"]).default("auto"),
    output_format: Seedream55OutputFormatSchema.default("png"),
    max_images: z.number().int().min(2).max(100).default(30),
    text_recognition: z.boolean().default(false),
    nsfw_checker: z.boolean().default(false),
  }),
});

// seedream/4.5-text-to-image is a catalogued Seedream id: a KIE_MEDIA_MODELS
// entry whose createTask request member is guarded by CREATE_TASK_GUARDS, so
// malformed payloads are rejected locally rather than transmitted.
// Docs: https://docs.kie.ai/market/seedream/4-5-text-to-image
// OpenAPI lists aspect_ratio + quality as required; quality is kept required
// without `.default()` for the same documented-defaults trap as seedream/5-*.
export const Seedream45TextToImageRequestSchema = z.object({
  model: z.literal("seedream/4.5-text-to-image"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(3).max(3000),
    aspect_ratio: z
      .enum(["1:1", "4:3", "3:4", "16:9", "9:16", "2:3", "3:2", "21:9"])
      .default("1:1"),
    quality: z.enum(["basic", "high"]),
    nsfw_checker: z.boolean().default(false),
  }),
});

// seedream/4.5-edit is the image-edit sibling of 4.5 text-to-image: same
// aspect ratios (including 21:9) and quality tiers, plus image_urls (max 14).
// Docs: https://docs.kie.ai/market/seedream/4-5-edit
export const Seedream45EditRequestSchema = z.object({
  model: z.literal("seedream/4.5-edit"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(3).max(3000),
    image_urls: z.array(z.string()).min(1).max(14),
    aspect_ratio: z
      .enum(["1:1", "4:3", "3:4", "16:9", "9:16", "2:3", "3:2", "21:9"])
      .default("1:1"),
    quality: z.enum(["basic", "high"]),
    nsfw_checker: z.boolean().default(false),
  }),
});

export const RecraftCrispUpscaleRequestSchema = z.object({
  model: z.literal("recraft/crisp-upscale"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    image: z.string().min(1),
  }),
});

export const RecraftRemoveBackgroundRequestSchema = z.object({
  model: z.literal("recraft/remove-background"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    image: z.string().min(1),
  }),
});

export const HappyHorseTextToVideoRequestSchema = z.object({
  model: z.literal("happyhorse/text-to-video"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    resolution: HappyHorseResolutionSchema.optional(),
    aspect_ratio: HappyHorseAspectRatioSchema.optional(),
    duration: HappyHorseDurationSchema.optional(),
    seed: z.number().int().min(0).max(2147483647).optional(),
  }),
});

export const HappyHorseImageToVideoRequestSchema = z.object({
  model: z.literal("happyhorse/image-to-video"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().max(5000).optional(),
    image_urls: z.array(z.string()).min(1).max(1),
    resolution: HappyHorseResolutionSchema.optional(),
    duration: HappyHorseDurationSchema.optional(),
    seed: z.number().int().min(0).max(2147483647).optional(),
  }),
});

export const HappyHorseReferenceToVideoRequestSchema = z.object({
  model: z.literal("happyhorse/reference-to-video"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    reference_image: z.array(z.string()).min(1).max(9),
    resolution: HappyHorseResolutionSchema.optional(),
    aspect_ratio: HappyHorseAspectRatioSchema.optional(),
    duration: HappyHorseDurationSchema.optional(),
    seed: z.number().int().min(0).max(2147483647).optional(),
  }),
});

export const HappyHorseVideoEditRequestSchema = z.object({
  model: z.literal("happyhorse/video-edit"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    video_url: z.string().min(1),
    reference_image: z.array(z.string()).max(5).optional(),
    resolution: HappyHorseResolutionSchema.optional(),
    audio_setting: HappyHorseAudioSettingSchema.optional(),
    seed: z.number().int().min(0).max(2147483647).optional(),
  }),
});

export const HappyHorse11TextToVideoRequestSchema = z.object({
  model: z.literal("happyhorse-1-1/text-to-video"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    resolution: HappyHorseResolutionSchema.default("1080p"),
    aspect_ratio: HappyHorse11AspectRatioSchema.default("16:9"),
    duration: HappyHorseDurationSchema.default(5),
  }),
});

export const HappyHorse11ImageToVideoRequestSchema = z.object({
  model: z.literal("happyhorse-1-1/image-to-video"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().max(5000).default(""),
    image_urls: z.array(z.string().url()).min(1).max(1),
    resolution: HappyHorseResolutionSchema.default("1080p"),
    duration: HappyHorseDurationSchema.default(5),
  }),
});

export const HappyHorse11ReferenceToVideoRequestSchema = z.object({
  model: z.literal("happyhorse-1-1/reference-to-video"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    reference_image: z.array(z.string().url()).min(1).max(9),
    resolution: HappyHorseResolutionSchema.default("1080p"),
    aspect_ratio: HappyHorse11AspectRatioSchema.default("16:9"),
    duration: HappyHorseDurationSchema.default(5),
  }),
});

export const HappyHorse11ResponseCodeSchema = z.union([
  z.literal(200),
  z.literal(401),
  z.literal(402),
  z.literal(404),
  z.literal(422),
  z.literal(429),
  z.literal(433),
  z.literal(455),
  z.literal(500),
  z.literal(501),
  z.literal(505),
]);

export const HappyHorse11ErrorResponseCodeSchema = z.union([
  z.literal(401),
  z.literal(402),
  z.literal(404),
  z.literal(422),
  z.literal(429),
  z.literal(433),
  z.literal(455),
  z.literal(500),
  z.literal(501),
  z.literal(505),
]);

export const HappyHorse11CreateTaskResponseSchema = z.union([
  z.object({
    code: z.literal(200),
    msg: z.string(),
    data: z.object({
      taskId: z.string(),
    }),
  }),
  z.object({
    code: HappyHorse11ErrorResponseCodeSchema,
    msg: z.string(),
    data: z.unknown().optional(),
  }),
]);

export const Omnihuman15RequestSchema = z.object({
  model: z.literal("omnihuman-1-5"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    image_url: z.string().url(),
    mask_url: z.array(z.string().url()).max(5).optional(),
    audio_url: z.string().url(),
    prompt: z.string().max(1000).optional(),
    output_resolution: Omnihuman15OutputResolutionSchema.default("1080"),
    pe_fast_mode: z.boolean().default(false),
    seed: z.number().int().min(-1).default(-1),
  }),
});

// Omnihuman 1.5 human identification (portrait subject recognition).
// Docs: https://docs.kie.ai/market/omnihuman-1-5/human-identification
export const Omnihuman15HumanIdentificationRequestSchema = z.object({
  model: z.literal("omnihuman-1-5/human-identification"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    // Portrait image URL (jpg/png/jpeg, max 5 MB, under 4096x4096).
    image_url: z.string().url(),
  }),
});

// Omnihuman 1.5 subject detection (up to 5 subjects in a portrait).
// Docs: https://docs.kie.ai/market/omnihuman-1-5/subject-detection
export const Omnihuman15SubjectDetectionRequestSchema = z.object({
  model: z.literal("omnihuman-1-5/subject-detection"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    // Portrait image URL (jpg/png/jpeg, max 5 MB); up to 5 subjects detected.
    image_url: z.string().url(),
  }),
});

// OmniHuman 2.0 (docs read 2026-10-25). A new request contract, not a
// revision of 1.5's: the one source image travels as a one-element
// image_urls array, enable_watermark (default true) is new, and 1.5's
// mask_url, output_resolution, pe_fast_mode and seed are gone. The 720P
// output follows the driving audio's length, which upstream bounds at
// 4-300 s; a URL cannot show that length, so only the description states it
// (the recorded 6.008 s clip rendered 7 whole seconds). The 1.5
// sub-tasks have no 2.0 counterpart: 2.0 takes no mask_url for
// subject-detection masks, and kie documents no 2.0 helper.
export const Omnihuman20InputSchema = z.object({
  image_urls: z
    .array(z.string().url())
    .min(1)
    .max(1)
    .describe(
      "Exactly one source image URL (jpeg, png, webp, bmp, tiff, gif, heic or heif; under 30 MB; aspect ratio 0.4-2.5; each side 300-6000 px)"
    ),
  audio_url: z
    .string()
    .url()
    .describe(
      "Driving audio URL for motion and lip sync (wav or mp3, 4-300 seconds, under 15 MB); the video length follows the audio"
    ),
  prompt: z
    .string()
    .max(300)
    .optional()
    .describe(
      "Optional scene, motion and camera direction, up to 300 characters (Chinese, English, Japanese, Korean, Mexican Spanish or Indonesian)"
    ),
  enable_watermark: z
    .boolean()
    .default(true)
    .describe("Add a watermark to the output video (default true)"),
});

export const Omnihuman20RequestSchema = z.object({
  model: z.literal("omnihuman-2-0"),
  callBackUrl: z.string().url().optional(),
  input: Omnihuman20InputSchema,
});

// The finished task's resultJson carries the MP4 as its single resultUrls
// entry.
export const Omnihuman20TaskResultJsonSchema = z.object({
  resultUrls: z.array(z.string().url()).min(1),
});

// LongCat Avatar 1.6 (Meituan) — image + audio to talking/singing MP4 at 25 fps.
// Docs: https://docs.kie.ai/market/longcat/avatar-1-6 (read 2026-12-20; matches
// GET /api/v1/models/longcat/avatar-1-6/schema). Output length follows audio_url
// (1-180 s), billed per output second to 0.01 s by resolution (480p or 720p).
export const LongcatAvatar16ResolutionSchema = z.enum(["480p", "720p"]);

export const LongcatAvatar16InputSchema = z.object({
  image_url: z
    .string()
    .url()
    .describe(
      "Public URL of one image of a single speaking subject (person, cartoon or 3D character). JPG, PNG or WEBP, up to 20 MB, width and height at least 256 px. Recommended aspect ratio 0.4-2.5; center-cropped to the nearest supported output size"
    ),
  audio_url: z
    .string()
    .url()
    .describe(
      "Public URL of the speech or singing audio clip (MP3, WAV, M4A, AAC, OGG or FLAC, 1-180 seconds, up to 50 MB). The video is as long as the audio and keeps it as the soundtrack"
    ),
  prompt: z
    .string()
    .max(2000)
    .optional()
    .describe(
      "Optional motion, expression, head/hand movement and camera direction, up to 2,000 characters (English recommended); omitted, the subject talks naturally"
    ),
  resolution: LongcatAvatar16ResolutionSchema.default("720p").describe(
    "Output resolution, lowercase: 480p or 720p (default 720p). Billing depends on resolution. Output is 25 fps"
  ),
  seed: z
    .number()
    .int()
    .min(0)
    .max(2147483647)
    .optional()
    .describe(
      "Optional random seed (0-2147483647); same seed with the same inputs gives the same video; random if omitted"
    ),
  nsfw_checker: z
    .boolean()
    .optional()
    .describe(
      "Optional. Every request's prompt and image are reviewed before generation, whether true, false or omitted; a flagged request fails with failCode 400 and is not charged"
    ),
});

export const LongcatAvatar16RequestSchema = z.object({
  model: z.literal("longcat/avatar-1-6"),
  callBackUrl: z.string().url().optional(),
  input: LongcatAvatar16InputSchema,
});

// The finished task's resultJson carries the MP4 as its single resultUrls
// entry.
export const LongcatAvatar16TaskResultJsonSchema = z.object({
  resultUrls: z.array(z.string().url()).min(1),
});

// Nemotron 3.5 Transcribe (NVIDIA) — speech-to-text transcription and
// translation on POST /api/v1/jobs/createTask.
// Docs: https://docs.kie.ai/market/nvidia/nemotron-3-5-transcribe (read
// 2026-12-28; matches GET /api/v1/models/nvidia/nemotron-3-5-transcribe/schema).
// Auto-detects 40 spoken languages, optional word-level timestamps with speaker
// labels, or translation to/from English across 32 target languages. Billed per
// decoded input second at 0.005 credits/s (0.3 credits/min, $0.0015/min);
// timestamps and translation are included at no extra cost.
export const NvidiaNemotron35TranscribeTargetLanguageSchema = z.enum([
  "en",
  "zh",
  "ja",
  "ko",
  "fr",
  "de",
  "es",
  "pt",
  "it",
  "ru",
  "nl",
  "pl",
  "cs",
  "sk",
  "hi",
  "bg",
  "hr",
  "da",
  "et",
  "fi",
  "hu",
  "lv",
  "lt",
  "ro",
  "sl",
  "sv",
  "th",
  "uk",
  "ar",
  "el",
  "he",
  "mt",
]);

export const NvidiaNemotron35TranscribeAudioUrlSchema = z
  .string()
  .url()
  .regex(/^https?:\/\/.+/i, "Expected a public http(s) URL");

export const NvidiaNemotron35TranscribeInputSchema = z
  .object({
    audio_url: NvidiaNemotron35TranscribeAudioUrlSchema.describe(
      "Public http(s) URL of the audio to transcribe, or of a video with an audio track (only the sound is used). Must be directly downloadable without login; upload local files with the File Upload API first. Formats: MP3, WAV, M4A/AAC, FLAC, OGG/Opus, WEBM, MP4, MOV; up to 60 minutes and 200 MB"
    ),
    timestamps: z
      .boolean()
      .default(false)
      .describe(
        "When true, the result file includes word-level start and end times (seconds) and speaker labels (text_with_speakers, words, diarization). Transcription only; cannot be combined with target_language. Default false"
      ),
    target_language:
      NvidiaNemotron35TranscribeTargetLanguageSchema.optional().describe(
        "Omit to transcribe in the spoken language (40 languages auto-detected). Set to translate speech to or from English across 32 target language codes; cannot be combined with timestamps: true"
      ),
  })
  .superRefine((input, ctx) => {
    if (input.timestamps === true && input.target_language !== undefined) {
      ctx.addIssue({
        code: "custom",
        message:
          "nvidia/nemotron-3-5-transcribe cannot combine timestamps: true with target_language",
        path: ["target_language"],
      });
    }
  });

export const NvidiaNemotron35TranscribeRequestSchema = z.object({
  model: z.literal("nvidia/nemotron-3-5-transcribe"),
  callBackUrl: z.string().url().optional(),
  input: NvidiaNemotron35TranscribeInputSchema,
});

// The finished task's resultJson carries a resultObject (text, decoded audio
// duration in seconds, temporary JSON result file url, and expires_at) and can
// succeed without resultUrls.
export const NvidiaNemotron35TranscribeResultObjectSchema = z.object({
  text: z.string(),
  duration: z.number().nonnegative(),
  url: z.string().url(),
  expires_at: z.string().min(1),
});

export const NvidiaNemotron35TranscribeTaskResultJsonSchema = z.object({
  resultObject: NvidiaNemotron35TranscribeResultObjectSchema,
});

export const VolcengineVideoToVideoLipSyncRequestSchema = z.object({
  model: z.literal("volcengine/video-to-video-lip-sync"),
  callBackUrl: z.string().optional(),
  input: z.object({
    mode: VolcengineVideoToVideoLipSyncModeSchema,
    video_url: z.string().min(1),
    audio_url: z.string().min(1),
    separate_vocal: z.boolean().default(false),
    open_scenedet: z.boolean().default(false),
    align_audio: z.boolean().default(true),
    align_audio_reverse: z.boolean().default(false),
    templ_start_seconds: z.number().min(0).default(0),
  }),
});

const GeminiOmniVideoListItemSchema = z
  .object({
    url: z.string().url(),
    start: z.number().min(0),
    ends: z.number().min(0),
  })
  .superRefine((value, ctx) => {
    if (value.ends <= value.start) {
      ctx.addIssue({
        code: "custom",
        message: "ends must be greater than start",
        path: ["ends"],
      });
    }

    if (value.ends - value.start >= 10) {
      ctx.addIssue({
        code: "custom",
        message: "video clip duration must be less than 10 seconds",
        path: ["ends"],
      });
    }
  });

export const GeminiOmniVideoRequestSchema = z
  .object({
    model: z.literal("gemini-omni-video"),
    callBackUrl: z.string().url().optional(),
    input: z.object({
      prompt: z.string().min(1).max(20000),
      image_urls: z.array(z.string().url()).max(7).optional(),
      audio_ids: z.array(z.string().min(1)).max(3).optional(),
      video_list: z.array(GeminiOmniVideoListItemSchema).max(1).optional(),
      character_ids: z.array(z.string().min(1)).max(3).optional(),
      duration: GeminiOmniVideoDurationSchema,
      aspect_ratio: GeminiOmniVideoAspectRatioSchema.optional(),
      seed: z.number().int().min(0).max(2147483647).optional(),
      resolution: GeminiOmniVideoResolutionSchema.default("720p"),
    }),
  })
  .superRefine((value, ctx) => {
    const imageUnits = value.input.image_urls?.length ?? 0;
    const videoUnits = (value.input.video_list?.length ?? 0) * 2;
    const characterUnits = value.input.character_ids?.length ?? 0;
    const quotaUnits = imageUnits + videoUnits + characterUnits;

    if (quotaUnits > 7) {
      ctx.addIssue({
        code: "custom",
        message:
          "gemini-omni-video quota exceeded: image_urls + video_list * 2 + character_ids must be <= 7",
        path: ["input", "image_urls"],
      });
    }
  });

// Docs: https://docs.kie.ai/market/google/gemini-omni-flash-1-1
const GoogleGeminiOmniFlash11VideoListItemSchema = z
  .object({
    url: z.string().url(),
    start: z.number().min(0),
    ends: z.number().min(0),
  })
  .superRefine((value, ctx) => {
    if (value.ends <= value.start) {
      ctx.addIssue({
        code: "custom",
        message: "ends must be greater than start",
        path: ["ends"],
      });
    }

    if (value.ends - value.start > 10) {
      ctx.addIssue({
        code: "custom",
        message: "video clip duration must not exceed 10 seconds",
        path: ["ends"],
      });
    }
  });

export const GoogleGeminiOmniFlash11RequestSchema = z
  .object({
    model: z.literal("google/gemini-omni-flash-1-1"),
    callBackUrl: z.string().url().optional(),
    input: z.object({
      prompt: z.string().min(1).max(20000),
      image_urls: z.array(z.string().url()).max(7).optional(),
      first_frame_url: z.string().url().optional(),
      last_frame_url: z.string().url().optional(),
      audio_ids: z.array(z.string().min(1)).max(3).optional(),
      video_list: z
        .array(GoogleGeminiOmniFlash11VideoListItemSchema)
        .max(1)
        .optional(),
      character_ids: z.array(z.string().min(1)).max(7).optional(),
      duration: GeminiOmniVideoDurationSchema,
      aspect_ratio: GeminiOmniVideoAspectRatioSchema.optional(),
      seed: z.number().int().min(0).max(2147483647).optional(),
      resolution: GoogleGeminiOmniFlash11ResolutionSchema.default("720p"),
    }),
  })
  .superRefine((value, ctx) => {
    const hasElements = (values: readonly unknown[] | undefined) =>
      values !== undefined && values.length > 0;

    if (
      value.input.last_frame_url !== undefined &&
      value.input.first_frame_url === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        message: "last_frame_url requires first_frame_url",
        path: ["input", "last_frame_url"],
      });
    }

    if (value.input.first_frame_url !== undefined) {
      if (hasElements(value.input.image_urls)) {
        ctx.addIssue({
          code: "custom",
          message: "first_frame_url cannot be combined with image_urls",
          path: ["input", "image_urls"],
        });
      }
      if (hasElements(value.input.audio_ids)) {
        ctx.addIssue({
          code: "custom",
          message: "first_frame_url cannot be combined with audio_ids",
          path: ["input", "audio_ids"],
        });
      }
      if (hasElements(value.input.video_list)) {
        ctx.addIssue({
          code: "custom",
          message: "first_frame_url cannot be combined with video_list",
          path: ["input", "video_list"],
        });
      }
      if (hasElements(value.input.character_ids)) {
        ctx.addIssue({
          code: "custom",
          message: "first_frame_url cannot be combined with character_ids",
          path: ["input", "character_ids"],
        });
      }
    }

    if (
      (value.input.character_ids?.length ?? 0) > 3 &&
      (value.input.video_list?.length ?? 0) > 0
    ) {
      ctx.addIssue({
        code: "custom",
        message: "character_ids must be <= 3 when video_list is provided",
        path: ["input", "character_ids"],
      });
    }

    const imageUnits = value.input.image_urls?.length ?? 0;
    const videoUnits = (value.input.video_list?.length ?? 0) * 2;
    const characterUnits = value.input.character_ids?.length ?? 0;
    const quotaUnits = imageUnits + videoUnits + characterUnits;

    if (quotaUnits > 7) {
      ctx.addIssue({
        code: "custom",
        message:
          "google/gemini-omni-flash-1-1 quota exceeded: image_urls + video_list * 2 + character_ids must be <= 7",
        path: ["input", "image_urls"],
      });
    }
  });

// Gemini Omni 1.2 Flash, from the docs OpenAPI re-read on 2026-11-12. One id
// serves four modes, chosen by the inputs: text / reference images /
// characters, first frame only, first and last frame, and video edit
// (`video_list`). 1.2 is not 1.1's contract: `duration` is an integer, 3-15
// (3-10 with first and last frame), and is not sent in video-edit mode, where
// the output follows the input video; `video_list` holds plain URLs; `seeds`
// replaces `seed`; `aspect_ratio` adds `auto` (16:9 without a reference
// image); `audio_ids` is gone and `character_ids` takes at most 2, outside the
// 7-slot quota (1 per reference image, 2 for a video). The resolution values
// are 1.1's.
export const GoogleGeminiOmniFlash12AspectRatioSchema = z.enum([
  "16:9",
  "9:16",
  "auto",
]);

// Docs: https://docs.kie.ai/market/google/gemini-omni-flash-1-2
export const GoogleGeminiOmniFlash12RequestSchema = z
  .object({
    model: z.literal("google/gemini-omni-flash-1-2"),
    callBackUrl: z.string().url().optional(),
    input: z.object({
      prompt: z.string().min(1).max(20000),
      duration: z.number().int().min(3).max(15).optional(),
      aspect_ratio: GoogleGeminiOmniFlash12AspectRatioSchema.default("16:9"),
      resolution: GoogleGeminiOmniFlash11ResolutionSchema.default("720p"),
      seeds: z.number().int().min(10000).max(99999).optional(),
      image_urls: z.array(z.string().url()).max(6).optional(),
      character_ids: z.array(z.string().min(1)).max(2).optional(),
      first_frame_url: z.string().url().optional(),
      last_frame_url: z.string().url().optional(),
      video_list: z.array(z.string().url()).max(1).optional(),
    }),
  })
  .superRefine((value, ctx) => {
    const { input } = value;
    const hasElements = (values: readonly unknown[] | undefined) =>
      values !== undefined && values.length > 0;
    const firstFrame = input.first_frame_url !== undefined;
    const lastFrame = input.last_frame_url !== undefined;
    const videoEdit = hasElements(input.video_list);

    if (lastFrame && !firstFrame) {
      ctx.addIssue({
        code: "custom",
        message: "last_frame_url requires first_frame_url",
        path: ["input", "last_frame_url"],
      });
    }

    if (firstFrame || lastFrame) {
      for (const field of [
        "image_urls",
        "video_list",
        "character_ids",
      ] as const) {
        if (hasElements(input[field])) {
          ctx.addIssue({
            code: "custom",
            message: `${field} cannot be combined with first_frame_url or last_frame_url`,
            path: ["input", field],
          });
        }
      }
    }

    if (videoEdit) {
      if (input.duration !== undefined) {
        ctx.addIssue({
          code: "custom",
          message:
            "duration is not sent with video_list: the output follows the input video",
          path: ["input", "duration"],
        });
      }
    } else if (input.duration === undefined) {
      ctx.addIssue({
        code: "custom",
        message: "duration is required unless video_list is set",
        path: ["input", "duration"],
      });
    } else if (firstFrame && lastFrame && input.duration > 10) {
      ctx.addIssue({
        code: "custom",
        message:
          "duration must be 3-10 with first_frame_url and last_frame_url",
        path: ["input", "duration"],
      });
    }

    const quotaSlots = (input.image_urls?.length ?? 0) + (videoEdit ? 2 : 0);
    if (quotaSlots > 7) {
      ctx.addIssue({
        code: "custom",
        message:
          "google/gemini-omni-flash-1-2 quota exceeded: image_urls + 2 for a video_list entry must be <= 7",
        path: ["input", "image_urls"],
      });
    }
  });

// Gemini Omni Flash 1.2 Extend, from
// https://docs.kie.ai/market/google/gemini-omni-flash-1-2-extend as read on
// 2026-11-19 (ac-20k2yx). It appends 3-10 s to the end of a completed
// google/gemini-omni-flash-1-2 task, or of a completed extend task, whose
// video must be 360p or 720p (1080p and 4k are not supported yet) and at most
// 15 s long. The output keeps the source resolution, a successful extend
// returns a new task id that can be extended again while the result stays
// within 15 s, and only the added seconds bill. The request has no resolution
// field, so a cost estimate needs the source's as costHints.inputResolution.
// Docs: https://docs.kie.ai/market/google/gemini-omni-flash-1-2-extend
export const GoogleGeminiOmniFlash12ExtendRequestSchema = z.object({
  model: z.literal("google/gemini-omni-flash-1-2-extend"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    task_id: z
      .string()
      .min(1)
      .describe(
        "A completed google/gemini-omni-flash-1-2 or extend task whose video is 360p or 720p and at most 15 s long"
      ),
    prompt: z
      .string()
      .min(1)
      .max(20000)
      .describe(
        "What happens next (1-20000 characters): action, camera, environment and sound"
      ),
    duration: z
      .number()
      .int()
      .min(3)
      .max(10)
      .describe(
        "Seconds to add at the end, 3-10; the output is about the source length plus this. Only these seconds bill"
      ),
    image_urls: z
      .array(z.string().url())
      .max(3)
      .optional()
      .describe(
        "Up to 3 public png, jpeg or webp reference images (20 MB each) that keep people and objects consistent"
      ),
  }),
});

export const ElevenLabsTextToSpeechNumericContract = {
  stability: { minimum: 0, maximum: 1, default: 0.5 },
  similarity_boost: { minimum: 0, maximum: 1, default: 0.75 },
  style: { minimum: 0, maximum: 1, default: 0 },
  speed: { minimum: 0.7, maximum: 1.2, default: 1 },
} as const;

export const ElevenLabsTextToDialogueStabilityContract = {
  values: [0, 0.5, 1],
  default: 0.5,
} as const;

const ElevenLabsTextToSpeechInputSchema = z.object({
  text: z.string().min(1),
  voice: z.string().min(1),
  stability: z
    .number()
    .min(ElevenLabsTextToSpeechNumericContract.stability.minimum)
    .max(ElevenLabsTextToSpeechNumericContract.stability.maximum)
    .default(ElevenLabsTextToSpeechNumericContract.stability.default),
  similarity_boost: z
    .number()
    .min(ElevenLabsTextToSpeechNumericContract.similarity_boost.minimum)
    .max(ElevenLabsTextToSpeechNumericContract.similarity_boost.maximum)
    .default(ElevenLabsTextToSpeechNumericContract.similarity_boost.default),
  style: z
    .number()
    .min(ElevenLabsTextToSpeechNumericContract.style.minimum)
    .max(ElevenLabsTextToSpeechNumericContract.style.maximum)
    .default(ElevenLabsTextToSpeechNumericContract.style.default),
  speed: z
    .number()
    .min(ElevenLabsTextToSpeechNumericContract.speed.minimum)
    .max(ElevenLabsTextToSpeechNumericContract.speed.maximum)
    .default(ElevenLabsTextToSpeechNumericContract.speed.default),
  timestamps: z.boolean().optional(),
  previous_text: z.string().optional(),
  next_text: z.string().optional(),
  language_code: z.string().optional(),
});

export const ElevenLabsAudioIsolationRequestSchema = z.object({
  model: z.literal("elevenlabs/audio-isolation"),
  callBackUrl: z.string().optional(),
  input: z.object({
    audio_url: z.string().min(1),
  }),
});

export const ElevenLabsTextToDialogueV3RequestSchema = z.object({
  model: z.literal("elevenlabs/text-to-dialogue-v3"),
  callBackUrl: z.string().optional(),
  input: z.object({
    dialogue: z
      .array(
        z.object({
          text: z.string().min(1),
          voice: z.string().min(1),
        })
      )
      .min(1),
    stability: z
      .union([
        z.literal(ElevenLabsTextToDialogueStabilityContract.values[0]),
        z.literal(ElevenLabsTextToDialogueStabilityContract.values[1]),
        z.literal(ElevenLabsTextToDialogueStabilityContract.values[2]),
      ])
      .default(ElevenLabsTextToDialogueStabilityContract.default),
  }),
});

export const ElevenLabsTextToSpeechMultilingualV2RequestSchema = z.object({
  model: z.literal("elevenlabs/text-to-speech-multilingual-v2"),
  callBackUrl: z.string().optional(),
  input: ElevenLabsTextToSpeechInputSchema,
});

export const ElevenLabsTextToSpeechTurbo25RequestSchema = z.object({
  model: z.literal("elevenlabs/text-to-speech-turbo-2-5"),
  callBackUrl: z.string().optional(),
  input: ElevenLabsTextToSpeechInputSchema,
});

// ElevenLabs Eleven v4 on createTask. KIE documents
// `elevenlabs/text-to-speech-v4` and `elevenlabs/text-to-speech-v4-turbo`
// with byte-identical input contracts (both docs read 2026-12-11 and re-read
// 2026-12-12 unchanged, and their free GET /api/v1/models/{model}/schema
// endpoints agree), so the input is one shared schema and each model adds
// only its request leaf.
// Docs: https://docs.kie.ai/market/elevenlabs/text-to-speech-v4
// Docs: https://docs.kie.ai/market/elevenlabs/text-to-speech-v4-turbo
//
// One form or the other: `text` + `voice` for a single speaker, or `dialogue`
// (at least one {text, voice} segment) for several. When `dialogue` is sent,
// KIE uses it and ignores `text`, so both together are accepted.
export const ELEVENLABS_TTS_V4_MAX_CHARACTERS = 10_000;

// `language_code` values, in the docs' order. Omit the field for automatic
// detection.
export const ElevenLabsTextToSpeechV4LanguageCodes = [
  "af",
  "am",
  "ar",
  "hy",
  "as",
  "ast",
  "az",
  "be",
  "bn",
  "bs",
  "bg",
  "my",
  "yue",
  "ca",
  "ceb",
  "ny",
  "hr",
  "cs",
  "da",
  "nl",
  "en",
  "et",
  "fil",
  "fi",
  "fr",
  "ff",
  "gl",
  "ka",
  "de",
  "el",
  "gu",
  "ha",
  "he",
  "hi",
  "hu",
  "is",
  "id",
  "ga",
  "it",
  "ja",
  "jv",
  "kam",
  "kn",
  "kk",
  "ky",
  "ko",
  "lo",
  "lv",
  "ln",
  "lt",
  "lg",
  "lb",
  "mk",
  "ms",
  "ml",
  "mt",
  "zh",
  "mi",
  "mr",
  "mn",
  "ne",
  "no",
  "oc",
  "or",
  "ps",
  "fa",
  "pl",
  "pt",
  "pa",
  "ro",
  "ru",
  "sr",
  "sn",
  "sd",
  "sk",
  "sl",
  "so",
  "ckb",
  "es",
  "sw",
  "sv",
  "tg",
  "ta",
  "te",
  "th",
  "tr",
  "uk",
  "ur",
  "uz",
  "vi",
  "cy",
  "wo",
  "yo",
  "zu",
] as const;

export const ElevenLabsTextToSpeechV4LanguageCodeSchema = z.enum(
  ElevenLabsTextToSpeechV4LanguageCodes
);

export const ElevenLabsTextToSpeechV4FilterPresetSchema = z.enum([
  "old_radio",
  "robot",
  "cheap_microphone",
  "phone",
  "low_quality_phone",
  "bright_phone",
]);

export const ElevenLabsTextToSpeechV4BackgroundNoiseSchema = z.enum([
  "call_center",
  "cafe",
  "city",
  "keyboard",
]);

export const ElevenLabsTextToSpeechV4EnvironmentSchema = z.enum([
  "small_room",
  "big_room",
  "hall",
  "tunnel",
  "street",
  "valley",
  "forest",
]);

// The Filter, Noise, Space and Distance effects of the ElevenLabs website, at
// no extra cost. Each may be used alone or combined; omit the whole object for
// none. The upstream defaults (distance 0, send_level 1, pan 0) are left to
// KIE rather than materialized here.
export const ElevenLabsTextToSpeechV4AudioEffectsSchema = z.object({
  filter_preset_id: ElevenLabsTextToSpeechV4FilterPresetSchema.optional(),
  background_noise_id: ElevenLabsTextToSpeechV4BackgroundNoiseSchema.optional(),
  environment_id: ElevenLabsTextToSpeechV4EnvironmentSchema.optional(),
  distance: z
    .number()
    .min(0)
    .max(1)
    .optional()
    .describe(
      "Speaker distance from the microphone, 0 (close) to 1; website presets Near 0.25, Medium 0.6, Far 1; upstream default 0"
    ),
  send_level: z
    .number()
    .min(0)
    .max(1)
    .optional()
    .describe(
      "With environment_id: share of the voice sent to the reverb, 0 (off) to 1 (all); upstream default 1"
    ),
  pan: z
    .number()
    .min(-1)
    .max(1)
    .optional()
    .describe(
      "Stereo position, -1 (far left) through 0 (center) to 1 (far right); upstream default 0"
    ),
});

export const ElevenLabsTextToSpeechV4DialogueSegmentSchema = z.object({
  text: z.string().min(1).max(ELEVENLABS_TTS_V4_MAX_CHARACTERS),
  voice: z.string().min(1),
});

export const ElevenLabsTextToSpeechV4InputSchema = z
  .object({
    text: z
      .string()
      .min(1)
      .max(ELEVENLABS_TTS_V4_MAX_CHARACTERS)
      .optional()
      .describe(
        "Single-speaker text, up to 10,000 characters; inline audio tags such as [laughs] count toward the length. Required unless dialogue is sent, ignored when it is"
      ),
    voice: z
      .string()
      .min(1)
      .optional()
      .describe(
        "Preset voice ID (e.g. TX3LPaxmHKxFdv7VOQHJ) or its name (e.g. Liam); required unless dialogue is sent"
      ),
    dialogue: z
      .array(ElevenLabsTextToSpeechV4DialogueSegmentSchema)
      .min(1)
      .optional()
      .describe(
        "Multi-speaker dialogue spoken in order; each segment has its own text and voice, 10,000 characters across all segments"
      ),
    stability: z
      .number()
      .min(ElevenLabsTextToSpeechNumericContract.stability.minimum)
      .max(ElevenLabsTextToSpeechNumericContract.stability.maximum)
      .default(ElevenLabsTextToSpeechNumericContract.stability.default),
    similarity_boost: z
      .number()
      .min(ElevenLabsTextToSpeechNumericContract.similarity_boost.minimum)
      .max(ElevenLabsTextToSpeechNumericContract.similarity_boost.maximum)
      .default(ElevenLabsTextToSpeechNumericContract.similarity_boost.default),
    language_code:
      ElevenLabsTextToSpeechV4LanguageCodeSchema.optional().describe(
        "Pronunciation and normalization language; omit for automatic detection"
      ),
    audio_effects: ElevenLabsTextToSpeechV4AudioEffectsSchema.optional(),
  })
  .superRefine((input, ctx) => {
    if (input.dialogue === undefined) {
      if (input.text === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["text"],
          message: "text is required when dialogue is not provided",
        });
      }
      if (input.voice === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["voice"],
          message: "voice is required when dialogue is not provided",
        });
      }
      return;
    }
    const characters = input.dialogue.reduce(
      (sum, segment) => sum + segment.text.length,
      0
    );
    if (characters > ELEVENLABS_TTS_V4_MAX_CHARACTERS) {
      ctx.addIssue({
        code: "custom",
        path: ["dialogue"],
        message: `dialogue text is limited to ${ELEVENLABS_TTS_V4_MAX_CHARACTERS} characters across all segments`,
      });
    }
  });

export const ElevenLabsTextToSpeechV4RequestSchema = z.object({
  model: z.literal("elevenlabs/text-to-speech-v4"),
  callBackUrl: z.string().url().optional(),
  input: ElevenLabsTextToSpeechV4InputSchema,
});

export const ElevenLabsTextToSpeechV4TurboRequestSchema = z.object({
  model: z.literal("elevenlabs/text-to-speech-v4-turbo"),
  callBackUrl: z.string().url().optional(),
  input: ElevenLabsTextToSpeechV4InputSchema,
});

export const ElevenLabsSoundEffectV2RequestSchema = z.object({
  model: z.literal("elevenlabs/sound-effect-v2"),
  callBackUrl: z.string().optional(),
  input: z.object({
    text: z.string(),
    loop: z.boolean().optional(),
    prompt_influence: z.number().optional(),
    output_format: z.string().optional(),
  }),
});

// ---------------------------------------------------------------------------
// Wan 3.0 video (standard + prime)
// ---------------------------------------------------------------------------

// Kie spells the Wan 3.0 tiers in UPPERCASE, unlike the lowercase "720p" the
// 2.7 models use — the wire values are verbatim upstream, so the two families
// legitimately differ here.
// Docs: https://docs.kie.ai/market/wan/3-0-video
export const Wan30ResolutionSchema = z.enum(["480P", "720P", "1080P"]);

export const Wan30AspectRatioSchema = z.enum([
  "adaptive",
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "9:16",
]);

// Published range is [2, 30] seconds, with -1 selecting a model-chosen
// "intelligent duration". -1 is a sentinel rather than a length, so it is
// spelled as its own literal instead of widening the numeric range.
export const Wan30DurationSchema = z.union([
  z.literal(-1),
  z.number().int().min(2).max(30),
]);

// The standard and prime models publish byte-identical inputs — only the model
// id and the marketing description differ (standard vs high-speed) — so one
// shape backs both request schemas.
const Wan30InputShape = {
  // Up to 20,000 characters; excess is truncated upstream. Required for
  // text-to-video; recommended alongside media for every other mode. In
  // reference mode, address the media as Image1/Video1/Audio1 in the prompt.
  prompt: z.string().max(20000).optional(),
  // First/last frame mode. Cannot be combined with any reference_* array.
  first_frame_url: z.string().optional(),
  last_frame_url: z.string().optional(),
  // All-purpose reference mode. Array order maps to Image1, Video1, Audio1...
  reference_image_urls: z.array(z.string()).max(10).optional(),
  // Each clip 1-15s, total <= 15s; input duration + `duration` <= 30s.
  reference_video_urls: z.array(z.string()).max(5).optional(),
  // Each clip 1-15s, total <= 15s. Not recommended as the only media input.
  reference_audio_urls: z.array(z.string()).max(5).optional(),
  // File-to-video and link-to-video. Mutually exclusive with each other and
  // with the first/last-frame parameters.
  reference_file_urls: z.array(z.string()).max(1).optional(),
  reference_link_urls: z.array(z.string()).max(1).optional(),
  resolution: Wan30ResolutionSchema.optional(),
  aspect_ratio: Wan30AspectRatioSchema.optional(),
  duration: Wan30DurationSchema.optional(),
  audio: z.boolean().optional(),
  seed: z.number().int().min(0).max(2147483647).optional(),
  nsfw_checker: z.boolean().default(false),
};

// The three documented exclusivity rules, applied on the outer object so the
// `input.*` fields stay introspectable — the same placement rule the 2.7
// schemas above follow. Written out per model rather than shared through a
// helper: a generic wrapper erases the inferred input types, which is what
// `modelRequestSchemas` in kie.ts indexes.
export const Wan30VideoRequestSchema = z
  .object({
    model: z.literal("wan/3-0-video"),
    callBackUrl: z.string().optional(),
    input: z.object(Wan30InputShape),
  })
  .refine(
    (v) =>
      !(
        (v.input.first_frame_url || v.input.last_frame_url) &&
        (v.input.reference_image_urls?.length ||
          v.input.reference_video_urls?.length ||
          v.input.reference_audio_urls?.length ||
          v.input.reference_file_urls?.length ||
          v.input.reference_link_urls?.length)
      ),
    {
      message:
        "wan/3-0-video does not accept first_frame_url or last_frame_url combined with any reference_* parameter",
      path: ["input", "first_frame_url"],
    }
  )
  .refine(
    (v) =>
      !(
        v.input.reference_file_urls?.length &&
        v.input.reference_link_urls?.length
      ),
    {
      message:
        "wan/3-0-video does not accept reference_file_urls combined with reference_link_urls",
      path: ["input", "reference_file_urls"],
    }
  )
  .refine(
    (v) =>
      Boolean(v.input.prompt) ||
      Boolean(v.input.first_frame_url) ||
      Boolean(v.input.last_frame_url) ||
      Boolean(v.input.reference_image_urls?.length) ||
      Boolean(v.input.reference_video_urls?.length) ||
      Boolean(v.input.reference_audio_urls?.length) ||
      Boolean(v.input.reference_file_urls?.length) ||
      Boolean(v.input.reference_link_urls?.length),
    {
      message: "wan/3-0-video requires a prompt or at least one media input",
      path: ["input", "prompt"],
    }
  );

export const Wan30VideoPrimeRequestSchema = z
  .object({
    model: z.literal("wan/3-0-video-prime"),
    callBackUrl: z.string().optional(),
    input: z.object(Wan30InputShape),
  })
  .refine(
    (v) =>
      !(
        (v.input.first_frame_url || v.input.last_frame_url) &&
        (v.input.reference_image_urls?.length ||
          v.input.reference_video_urls?.length ||
          v.input.reference_audio_urls?.length ||
          v.input.reference_file_urls?.length ||
          v.input.reference_link_urls?.length)
      ),
    {
      message:
        "wan/3-0-video-prime does not accept first_frame_url or last_frame_url combined with any reference_* parameter",
      path: ["input", "first_frame_url"],
    }
  )
  .refine(
    (v) =>
      !(
        v.input.reference_file_urls?.length &&
        v.input.reference_link_urls?.length
      ),
    {
      message:
        "wan/3-0-video-prime does not accept reference_file_urls combined with reference_link_urls",
      path: ["input", "reference_file_urls"],
    }
  )
  .refine(
    (v) =>
      Boolean(v.input.prompt) ||
      Boolean(v.input.first_frame_url) ||
      Boolean(v.input.last_frame_url) ||
      Boolean(v.input.reference_image_urls?.length) ||
      Boolean(v.input.reference_video_urls?.length) ||
      Boolean(v.input.reference_audio_urls?.length) ||
      Boolean(v.input.reference_file_urls?.length) ||
      Boolean(v.input.reference_link_urls?.length),
    {
      message:
        "wan/3-0-video-prime requires a prompt or at least one media input",
      path: ["input", "prompt"],
    }
  );

// Refines live on the outer request object (not the `input` sub-object) so
// that `input.*` fields remain introspectable by downstream tools that walk
// ZodArray/ZodObject defs (e.g. videocity's readSlotConstraints).
export const Wan27ImageToVideoRequestSchema = z
  .object({
    model: z.literal("wan/2-7-image-to-video"),
    callBackUrl: z.string().optional(),
    input: z.object({
      prompt: z.string().min(1).max(5000),
      negative_prompt: z.string().max(500).optional(),
      first_frame_url: z.string().optional(),
      last_frame_url: z.string().optional(),
      first_clip_url: z.string().optional(),
      driving_audio_url: z.string().optional(),
      resolution: Wan27ResolutionSchema.optional(),
      duration: z.number().int().min(2).max(15).optional(),
      prompt_extend: z.boolean().optional(),
      watermark: z.boolean().optional(),
      seed: z.number().int().min(0).max(2147483647).optional(),
      nsfw_checker: z.boolean().default(false),
    }),
  })
  .refine(
    (v) =>
      Boolean(v.input.first_frame_url) ||
      Boolean(v.input.last_frame_url) ||
      Boolean(v.input.first_clip_url),
    {
      message:
        "wan/2-7-image-to-video requires at least one of first_frame_url, last_frame_url, or first_clip_url",
      path: ["input", "first_frame_url"],
    }
  )
  .refine(
    (v) =>
      !(
        v.input.first_clip_url &&
        (v.input.first_frame_url || v.input.last_frame_url)
      ),
    {
      message:
        "wan/2-7-image-to-video does not accept first_clip_url combined with first_frame_url or last_frame_url",
      path: ["input", "first_clip_url"],
    }
  );

export const Wan27TextToVideoRequestSchema = z.object({
  model: z.literal("wan/2-7-text-to-video"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    negative_prompt: z.string().max(500).optional(),
    audio_url: z.string().optional(),
    resolution: Wan27ResolutionSchema.optional(),
    ratio: Wan27AspectRatioSchema.optional(),
    duration: z.number().int().min(2).max(15).optional(),
    prompt_extend: z.boolean().optional(),
    watermark: z.boolean().optional(),
    seed: z.number().int().min(0).max(2147483647).optional(),
    nsfw_checker: z.boolean().default(false),
  }),
});

// Per-field max(5) on reference_image/reference_video; the combined-≤5 cap is
// enforced by callers (would require a wrapper-level refine, which would
// turn this into ZodEffects and break `.shape` introspection used by
// videocity's slot-constraint readers).
export const Wan27RefToVideoRequestSchema = z.object({
  model: z.literal("wan/2-7-r2v"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    negative_prompt: z.string().max(500).optional(),
    reference_image: z.array(z.string()).max(5).optional(),
    reference_video: z.array(z.string()).max(5).optional(),
    first_frame: z.string().optional(),
    reference_voice: z.string().optional(),
    resolution: Wan27ResolutionSchema.optional(),
    aspect_ratio: Wan27AspectRatioSchema.optional(),
    duration: z.number().int().min(2).max(10).optional(),
    prompt_extend: z.boolean().optional(),
    watermark: z.boolean().optional(),
    seed: z.number().int().min(0).max(2147483647).optional(),
    nsfw_checker: z.boolean().default(false),
  }),
});

export const Wan27VideoEditRequestSchema = z.object({
  model: z.literal("wan/2-7-videoedit"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().max(5000).optional(),
    negative_prompt: z.string().max(500).optional(),
    video_url: z.string().min(1),
    reference_image: z.string().optional(),
    resolution: Wan27ResolutionSchema.optional(),
    aspect_ratio: Wan27AspectRatioSchema.optional(),
    duration: Wan27VideoEditDurationSchema.optional(),
    audio_setting: Wan27AudioSettingSchema.optional(),
    prompt_extend: z.boolean().optional(),
    watermark: z.boolean().optional(),
    seed: z.number().int().min(0).max(2147483647).optional(),
    nsfw_checker: z.boolean().default(false),
  }),
});

const Wan27ImageInputShape = {
  prompt: z.string().min(1).max(5000),
  input_urls: z.array(z.string()).max(9).optional(),
  aspect_ratio: Wan27ImageAspectRatioSchema.default("16:9"),
  enable_sequential: z.boolean().optional(),
  n: z.number().int().min(1).max(12).optional(),
  resolution: Wan27ImageResolutionSchema.optional(),
  thinking_mode: z.boolean().optional(),
  color_palette: z
    .array(Wan27ImageColorPaletteSchema)
    .min(3)
    .max(10)
    .optional(),
  bbox_list: z
    .array(z.array(z.array(z.number().multipleOf(1)).length(4)).max(2))
    .optional(),
  watermark: z.boolean().optional(),
  seed: z.number().int().min(0).max(2147483647).optional(),
  nsfw_checker: z.boolean().default(false),
} as const;

const wan27ImageAspectRatioRequiresResolution = (v: {
  input: { aspect_ratio?: unknown; resolution?: unknown };
}): boolean =>
  v.input.aspect_ratio === undefined || v.input.resolution !== undefined;

const wan27ImageAspectRatioRefinement = {
  message: "aspect_ratio requires resolution",
  path: ["input", "resolution"] as Array<string | number>,
};

const wan27Image4KRequiresNonSequentialTextToImage = (v: {
  input: {
    resolution?: unknown;
    enable_sequential?: unknown;
    input_urls?: unknown;
  };
}): boolean => {
  if (v.input.resolution !== "4K") return true;
  if (v.input.enable_sequential === true) return false;
  const urls = v.input.input_urls;
  if (Array.isArray(urls) && urls.length > 0) return false;
  return true;
};

const wan27Image4KRefinement = {
  message: "resolution 4K is only supported for non-sequential text-to-image",
  path: ["input", "resolution"] as Array<string | number>,
};

export const Wan27ImageInputSchema = z.object(Wan27ImageInputShape);

const Wan27ImageRequestObjectSchema = z.object({
  model: z.literal("wan/2-7-image"),
  callBackUrl: z.string().optional(),
  input: Wan27ImageInputSchema,
});

const Wan27ImageProRequestObjectSchema = z.object({
  model: z.literal("wan/2-7-image-pro"),
  callBackUrl: z.string().optional(),
  input: Wan27ImageInputSchema,
});

export const Wan27ImageRequestSchema = Wan27ImageRequestObjectSchema.refine(
  wan27ImageAspectRatioRequiresResolution,
  wan27ImageAspectRatioRefinement
).refine(wan27Image4KRequiresNonSequentialTextToImage, wan27Image4KRefinement);

export const Wan27ImageProRequestSchema =
  Wan27ImageProRequestObjectSchema.refine(
    wan27ImageAspectRatioRequiresResolution,
    wan27ImageAspectRatioRefinement
  ).refine(
    wan27Image4KRequiresNonSequentialTextToImage,
    wan27Image4KRefinement
  );

// ---------------------------------------------------------------------------
// WAN 2.2 / 2.5 / 2.6 createTask models that match KieMediaWanModelAliasSchema.
// Each needs a per-model request member so CreateTaskRequestSchema /
// MediaGenerationRequestSchema accept it.
//
// Ids that are also KIE_MEDIA_MODELS entries additionally require a
// CREATE_TASK_GUARDS row and a modelInputSchemas descriptor, because both are
// total over KieMediaModel; the alias covers the rest and future family
// members either way.
// Docs: https://docs.kie.ai/market/wan/
// ---------------------------------------------------------------------------

export const Wan22A14bTurboResolutionSchema = z.enum(["480p", "720p"]);
export const Wan22A14bTurboAccelerationSchema = z.enum(["none", "regular"]);
export const Wan22A14bTurboAspectRatioSchema = z.enum(["16:9", "9:16"]);
export const Wan22ExtendedResolutionSchema = z.enum(["480p", "580p", "720p"]);
export const Wan25DurationSchema = z.enum(["5", "10"]);
export const Wan25ResolutionSchema = z.enum(["720p", "1080p"]);
export const Wan25AspectRatioSchema = z.enum(["16:9", "9:16", "1:1"]);
export const Wan26DurationSchema = z.enum(["5", "10", "15"]);
export const Wan26VideoDurationSchema = z.enum(["5", "10"]);
export const Wan26ResolutionSchema = z.enum(["720p", "1080p"]);

// Only the 2.2 turbo text-to-video/image-to-video fragments bound `seed`
// (Min: 0, Max: 2147483647); the speech-to-video and both 2.5 fragments type it
// as a bare integer, so those use a plain `z.number().int()`. No model gets a
// `.default()` — every fragment's prose says a random seed is chosen when it is
// omitted, so injecting the documented `default: 0` would pin generation
// (documented-defaults trap).
const wanSeedField = z.number().int().min(0).max(2147483647).optional();

const wanSpeechNumFramesField = z
  .number()
  .int()
  .min(40)
  .max(120)
  .refine((value) => value % 4 === 0, {
    message: "must be a multiple of 4",
  });

// Check tenths by scaling to an integer instead of using a floating-point
// remainder with 0.1, whose binary representation can reject valid values.
const wanSpeechTenthsField = (defaultValue: number) =>
  z
    .number()
    .min(1)
    .max(10)
    .refine((value) => Number.isInteger(value * 10), {
      message: "must be in increments of 0.1",
    })
    .default(defaultValue);

// Docs: https://docs.kie.ai/market/wan/2-2-a14b-image-to-video-turbo
export const Wan22A14bImageToVideoTurboRequestSchema = z.object({
  model: z.literal("wan/2-2-a14b-image-to-video-turbo"),
  callBackUrl: z.string().optional(),
  input: z.object({
    image_url: z.string().min(1),
    prompt: z.string().min(1).max(5000),
    resolution: Wan22A14bTurboResolutionSchema.default("720p"),
    enable_prompt_expansion: z.boolean().optional(),
    seed: wanSeedField,
    acceleration: Wan22A14bTurboAccelerationSchema.default("none"),
    nsfw_checker: z.boolean().default(false),
  }),
});

// Docs: https://docs.kie.ai/market/wan/2-2-a14b-speech-to-video-turbo
export const Wan22A14bSpeechToVideoTurboRequestSchema = z.object({
  model: z.literal("wan/2-2-a14b-speech-to-video-turbo"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    image_url: z.string().min(1),
    audio_url: z.string().min(1),
    num_frames: wanSpeechNumFramesField.default(80),
    frames_per_second: z.number().int().min(4).max(60).default(16),
    resolution: Wan22ExtendedResolutionSchema.default("480p"),
    negative_prompt: z.string().max(500).optional(),
    seed: z.number().int().optional(),
    num_inference_steps: z.number().int().min(2).max(40).default(27),
    guidance_scale: wanSpeechTenthsField(3.5),
    shift: wanSpeechTenthsField(5),
    nsfw_checker: z.boolean().default(false),
  }),
});

// Docs: https://docs.kie.ai/market/wan/2-2-a14b-text-to-video-turbo
export const Wan22A14bTextToVideoTurboRequestSchema = z.object({
  model: z.literal("wan/2-2-a14b-text-to-video-turbo"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    resolution: Wan22A14bTurboResolutionSchema.default("720p"),
    aspect_ratio: Wan22A14bTurboAspectRatioSchema.default("16:9"),
    enable_prompt_expansion: z.boolean().optional(),
    seed: wanSeedField,
    acceleration: Wan22A14bTurboAccelerationSchema.default("none"),
    nsfw_checker: z.boolean().default(false),
  }),
});

// Docs: https://docs.kie.ai/market/wan/2-2-animate-move
export const Wan22AnimateMoveRequestSchema = z.object({
  model: z.literal("wan/2-2-animate-move"),
  callBackUrl: z.string().optional(),
  input: z.object({
    video_url: z.string().min(1),
    image_url: z.string().min(1),
    resolution: Wan22ExtendedResolutionSchema.default("480p"),
    nsfw_checker: z.boolean().default(false),
  }),
});

// Docs: https://docs.kie.ai/market/wan/2-2-animate-replace
export const Wan22AnimateReplaceRequestSchema = z.object({
  model: z.literal("wan/2-2-animate-replace"),
  callBackUrl: z.string().optional(),
  input: z.object({
    video_url: z.string().min(1),
    image_url: z.string().min(1),
    resolution: Wan22ExtendedResolutionSchema.default("480p"),
    nsfw_checker: z.boolean().default(false),
  }),
});

// Docs: https://docs.kie.ai/market/wan/2-5-image-to-video
// duration is required with no OpenAPI default — keep required without
// `.default()` (documented-defaults trap).
export const Wan25ImageToVideoRequestSchema = z.object({
  model: z.literal("wan/2-5-image-to-video"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(800),
    image_url: z.string().min(1),
    duration: Wan25DurationSchema,
    resolution: Wan25ResolutionSchema.optional(),
    negative_prompt: z.string().max(500).optional(),
    enable_prompt_expansion: z.boolean().optional(),
    seed: z.number().int().optional(),
    nsfw_checker: z.boolean().default(false),
  }),
});

// Docs: https://docs.kie.ai/market/wan/2-5-text-to-video
export const Wan25TextToVideoRequestSchema = z.object({
  model: z.literal("wan/2-5-text-to-video"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(800),
    duration: Wan25DurationSchema,
    aspect_ratio: Wan25AspectRatioSchema.optional(),
    resolution: Wan25ResolutionSchema.optional(),
    negative_prompt: z.string().max(500).optional(),
    enable_prompt_expansion: z.boolean().optional(),
    seed: z.number().int().optional(),
    nsfw_checker: z.boolean().default(false),
  }),
});

// Docs: https://docs.kie.ai/market/wan/2-6-flash-image-to-video
// `audio` is required (pricing differs with/without sound); no default.
export const Wan26FlashImageToVideoRequestSchema = z.object({
  model: z.literal("wan/2-6-flash-image-to-video"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(2).max(1500),
    image_urls: z.array(z.string().min(1)).min(1).max(1),
    duration: Wan26DurationSchema.default("5"),
    resolution: Wan26ResolutionSchema.default("1080p"),
    audio: z.boolean(),
    multi_shots: z.boolean().optional(),
    nsfw_checker: z.boolean().default(false),
  }),
});

// Docs: https://docs.kie.ai/market/wan/2-6-flash-video-to-video
export const Wan26FlashVideoToVideoRequestSchema = z.object({
  model: z.literal("wan/2-6-flash-video-to-video"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(2).max(1500),
    video_urls: z.array(z.string().min(1)).min(1).max(3),
    duration: Wan26VideoDurationSchema.default("5"),
    resolution: Wan26ResolutionSchema.default("1080p"),
    audio: z.boolean().optional(),
    multi_shots: z.boolean().optional(),
    nsfw_checker: z.boolean().default(false),
  }),
});

// Docs: https://docs.kie.ai/market/wan/2-6-image-to-video
export const Wan26ImageToVideoRequestSchema = z.object({
  model: z.literal("wan/2-6-image-to-video"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(2).max(5000),
    image_urls: z.array(z.string().min(1)).min(1).max(1),
    duration: Wan26DurationSchema.default("5"),
    resolution: Wan26ResolutionSchema.default("1080p"),
    multi_shots: z.boolean().default(false),
    nsfw_checker: z.boolean().default(false),
  }),
});

// Docs: https://docs.kie.ai/market/wan/2-6-text-to-video
export const Wan26TextToVideoRequestSchema = z.object({
  model: z.literal("wan/2-6-text-to-video"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    duration: Wan26DurationSchema.default("5"),
    resolution: Wan26ResolutionSchema.default("1080p"),
    multi_shots: z.boolean().default(false),
    nsfw_checker: z.boolean().default(false),
  }),
});

// Docs: https://docs.kie.ai/market/wan/2-6-video-to-video
export const Wan26VideoToVideoRequestSchema = z.object({
  model: z.literal("wan/2-6-video-to-video"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(2).max(5000),
    video_urls: z.array(z.string().min(1)).min(1).max(3),
    duration: Wan26VideoDurationSchema.default("5"),
    resolution: Wan26ResolutionSchema.default("1080p"),
    multi_shots: z.boolean().default(false),
    nsfw_checker: z.boolean().default(false),
  }),
});

// PixVerse V6 shared value domains. Every model in the family draws prompt,
// quality, duration, and seed from these same ranges, and the two that expose
// aspect_ratio (text-to-video, reference-to-video) share its eight values, so
// each domain is spelled out once here rather than per model.
const PixverseV6PromptSchema = z.string().min(3).max(5000);
const PixverseV6QualitySchema = z.enum(["360p", "540p", "720p", "1080p"]);
const PixverseV6AspectRatioSchema = z.enum([
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "9:16",
  "2:3",
  "3:2",
  "21:9",
]);
const PixverseV6DurationSchema = z.number().int().min(1).max(15);
const PixverseV6SeedSchema = z.number().int().min(0).max(2147483647);

// PixVerse V6 text-to-video. The upstream spec documents defaults for
// aspect_ratio (16:9), quality (720p), and duration (5) yet still marks them
// required — the server never applies documented defaults (the same trap
// seedream/seedance hit), so the schema keeps them required and records the
// defaults only in the modelInputSchemas registry metadata. The same holds for
// every PixVerse V6 model below.
export const PixverseV6TextToVideoInputSchema = z.object({
  prompt: PixverseV6PromptSchema,
  aspect_ratio: PixverseV6AspectRatioSchema,
  quality: PixverseV6QualitySchema,
  duration: PixverseV6DurationSchema,
  generate_audio_switch: z.boolean().default(false),
  generate_multi_clip_switch: z.boolean().default(false),
  seed: PixverseV6SeedSchema.optional(),
});

export const PixverseV6TextToVideoRequestSchema = z.object({
  model: z.literal("pixverse-v6/text-to-video"),
  callBackUrl: z.string().url().optional(),
  input: PixverseV6TextToVideoInputSchema,
});

// PixVerse V6 image-to-video. Upstream carries no aspect_ratio field here, and
// duration is exclusive with template_id: a template fixes the duration, so
// passing both is rejected. image_urls' 1..2 bounds are an SDK-side tightening
// — upstream encodes neither minItems nor maxItems and states "up to 2" only
// in prose.
export const PixverseV6ImageToVideoInputSchema = z.object({
  prompt: PixverseV6PromptSchema,
  image_urls: z.array(z.string().url()).min(1).max(2),
  quality: PixverseV6QualitySchema,
  duration: PixverseV6DurationSchema.optional(),
  template_id: z.string().min(1).optional(),
  generate_audio_switch: z.boolean().default(false),
  generate_multi_clip_switch: z.boolean().default(false),
  seed: PixverseV6SeedSchema.optional(),
});

export const PixverseV6ImageToVideoRequestSchema = z
  .object({
    model: z.literal("pixverse-v6/image-to-video"),
    callBackUrl: z.string().url().optional(),
    input: PixverseV6ImageToVideoInputSchema,
  })
  .superRefine((v, ctx) => {
    // Presence, not truthiness: `Boolean(0)` would read a supplied
    // `duration: 0` as absent and emit a spurious exclusivity issue on top of
    // the range failure. (The grok-imagine precedent above uses
    // `Boolean(image_urls?.length)` because there an empty array *is* absent —
    // not the same case.)
    const hasDuration = v.input.duration !== undefined;
    const hasTemplateId = v.input.template_id !== undefined;

    if (hasDuration === hasTemplateId) {
      ctx.addIssue({
        code: "custom",
        message:
          "pixverse-v6/image-to-video requires exactly one of duration or template_id",
        path: ["input", "duration"],
      });
    }

    // Upstream states this rule only in its 422 envelope
    // (tests/failures/kie/pixverse-v6-image-to-video-multi-image-without-template.har):
    // a multi-image payload must carry the template whose effect_type matches
    // the image count.
    if (v.input.image_urls.length > 1 && !hasTemplateId) {
      ctx.addIssue({
        code: "custom",
        message:
          "template_id cannot be empty when multiple image_urls are provided",
        path: ["input", "template_id"],
      });
    }
  });

// PixVerse V6 first & last frame transition. No aspect_ratio and no
// generate_multi_clip_switch upstream; both frame URLs are required.
export const PixverseV6TransitionInputSchema = z.object({
  prompt: PixverseV6PromptSchema,
  first_frame_image_url: z.string().url(),
  last_frame_image_url: z.string().url(),
  quality: PixverseV6QualitySchema,
  duration: PixverseV6DurationSchema,
  generate_audio_switch: z.boolean().default(false),
  seed: PixverseV6SeedSchema.optional(),
});

export const PixverseV6TransitionRequestSchema = z.object({
  model: z.literal("pixverse-v6/transition"),
  callBackUrl: z.string().url().optional(),
  input: PixverseV6TransitionInputSchema,
});

// PixVerse V6 extend. The camelCase `taskId` beside snake_case `video_url` is
// upstream's own inconsistency, reproduced verbatim because renaming it would
// silently produce 422s. Upstream encodes the exclusivity as a two-variant
// anyOf, and its prose calls the two fields "mutually exclusive"; the
// refinement below is that rule. generate_audio_switch is optional rather than
// defaulted here: extend is the one model in the family for which upstream
// documents no default for it.
export const PixverseV6ExtendInputSchema = z.object({
  prompt: PixverseV6PromptSchema,
  duration: PixverseV6DurationSchema,
  quality: PixverseV6QualitySchema,
  taskId: z.string().min(1).optional(),
  video_url: z.string().url().optional(),
  generate_audio_switch: z.boolean().optional(),
  seed: PixverseV6SeedSchema.optional(),
});

export const PixverseV6ExtendRequestSchema = z
  .object({
    model: z.literal("pixverse-v6/extend"),
    callBackUrl: z.string().url().optional(),
    input: PixverseV6ExtendInputSchema,
  })
  .superRefine((v, ctx) => {
    if ((v.input.taskId !== undefined) === (v.input.video_url !== undefined)) {
      ctx.addIssue({
        code: "custom",
        message:
          "pixverse-v6/extend requires exactly one of taskId or video_url",
        path: ["input", "video_url"],
      });
    }
  });

const PixverseV6ImageReferenceSchema = z.object({
  image_url: z.string().url(),
  type: z.enum(["subject", "background"]).default("subject"),
  ref_name: z.string().min(1).max(30).optional(),
});

// PixVerse V6 reference-to-video. aspect_ratio and quality are required here
// even though both document defaults — upstream's required array wins.
export const PixverseV6ReferenceToVideoInputSchema = z.object({
  prompt: PixverseV6PromptSchema,
  image_references: z.array(PixverseV6ImageReferenceSchema).min(1).max(7),
  aspect_ratio: PixverseV6AspectRatioSchema,
  quality: PixverseV6QualitySchema,
  duration: PixverseV6DurationSchema,
  generate_audio_switch: z.boolean().default(false),
  seed: PixverseV6SeedSchema.optional(),
});

export const PixverseV6ReferenceToVideoRequestSchema = z
  .object({
    model: z.literal("pixverse-v6/reference-to-video"),
    callBackUrl: z.string().url().optional(),
    input: PixverseV6ReferenceToVideoInputSchema,
  })
  .superRefine((v, ctx) => {
    // Upstream: "ref_name must be unique within the same list." A duplicate
    // makes an `@name` mention in the prompt ambiguous. Unnamed references are
    // not compared — ref_name is optional, so any number may be omitted.
    const seen = new Set<string>();

    for (const [index, reference] of v.input.image_references.entries()) {
      const refName = reference.ref_name;
      if (refName === undefined) continue;

      if (seen.has(refName)) {
        ctx.addIssue({
          code: "custom",
          message: `pixverse-v6/reference-to-video requires unique ref_name values within image_references (duplicate: ${refName})`,
          path: ["input", "image_references", index, "ref_name"],
        });
      }

      seen.add(refName);
    }
  });

// PixVerse V6 Max (docs read 2026-10-25). It shares the V6 quality, aspect
// ratio, duration and seed domains, but its prompt only has to be non-empty.
// Upstream calls quality case-insensitive; the enum keeps the documented
// lowercase spelling, the form the cost estimator selects a rate by. Every
// field upstream marks required stays required, and generate_audio_switch
// keeps its documented false default. Upstream documents neither of V6's
// generate_multi_clip_switch and template_id for V6 Max, so neither schema
// declares them.
const PixverseV6MaxPromptSchema = z
  .string()
  .min(1)
  .max(5000)
  .describe("Generation prompt (1-5000 characters)");
const PixverseV6MaxQualitySchema = PixverseV6QualitySchema.describe(
  "Output resolution: 360p, 540p, 720p or 1080p"
);
const PixverseV6MaxDurationSchema = PixverseV6DurationSchema.describe(
  "Output length in seconds, 1-15"
);
const PixverseV6MaxAudioSchema = z
  .boolean()
  .default(false)
  .describe(
    "Generate native audio synchronized with the video (default false)"
  );
const PixverseV6MaxSeedSchema = PixverseV6SeedSchema.describe(
  "Random seed, 0-2147483647; omit it for a random seed"
);

export const PixverseV6MaxTextToVideoInputSchema = z.object({
  prompt: PixverseV6MaxPromptSchema,
  aspect_ratio: PixverseV6AspectRatioSchema.describe("Output aspect ratio"),
  quality: PixverseV6MaxQualitySchema,
  duration: PixverseV6MaxDurationSchema,
  generate_audio_switch: PixverseV6MaxAudioSchema,
  seed: PixverseV6MaxSeedSchema.optional(),
});

export const PixverseV6MaxTextToVideoRequestSchema = z.object({
  model: z.literal("pixverse-v6-max/text-to-video"),
  callBackUrl: z.string().url().optional(),
  input: PixverseV6MaxTextToVideoInputSchema,
});

// Image-to-video animates exactly one first frame, and upstream says "do not
// send aspect_ratio": the output follows the image. aspect_ratio is declared
// `never` so a text-to-video payload reused here fails before an OTP is spent
// instead of reaching upstream with a field it documents as forbidden.
export const PixverseV6MaxImageToVideoInputSchema = z.object({
  prompt: PixverseV6MaxPromptSchema,
  image_urls: z
    .array(z.string().url())
    .min(1)
    .max(1)
    .describe(
      "Exactly one first-frame image URL (HTTP, HTTPS or OSS; JPG, JPEG, PNG or WebP, each side at most 10,000 px, at most 20 MB). The output aspect ratio follows this image"
    ),
  aspect_ratio: z
    .never({
      error:
        "pixverse-v6-max/image-to-video takes its aspect ratio from the source image; do not send aspect_ratio",
    })
    .optional()
    .describe("Not accepted: the output aspect ratio follows the source image"),
  quality: PixverseV6MaxQualitySchema,
  duration: PixverseV6MaxDurationSchema,
  generate_audio_switch: PixverseV6MaxAudioSchema,
  seed: PixverseV6MaxSeedSchema.optional(),
});

export const PixverseV6MaxImageToVideoRequestSchema = z.object({
  model: z.literal("pixverse-v6-max/image-to-video"),
  callBackUrl: z.string().url().optional(),
  input: PixverseV6MaxImageToVideoInputSchema,
});

// Both V6 Max models return their clip as resultJson's single resultUrls
// entry.
export const PixverseV6MaxTaskResultJsonSchema = z.object({
  resultUrls: z.array(z.string().url()).min(1),
});

// PixVerse V7 text-to-video. Docs: https://docs.kie.ai/market/pixverse/v7-text-to-video
// (read 2026-12-15; the free GET /api/v1/models/pixverse-v7/text-to-video/schema
// matches). Unlike V6 and V6 Max, V7 marks only the prompt required and
// documents a default for every other field: aspect_ratio 16:9, duration 10,
// quality 1080p and generate_audio_switch true. The schema carries those
// defaults, so a parsed request shows what KIE applies; createTask still sends
// the payload as written. V7 drops 360p and 540p and adds 2k (lowercase on the
// wire), takes any whole duration from 3 to 60 seconds, and allows a prompt of
// up to 20,000 characters. It keeps V6's eight aspect ratios and has no seed.
// KIE bills per second of output at the selected quality; generated audio
// costs nothing extra.
export const PixverseV7QualitySchema = z.enum(["480p", "720p", "1080p", "2k"]);

// Fields every PixVerse V7 model documents identically.
const PixverseV7DurationSchema = z
  .number()
  .int()
  .min(3)
  .max(60)
  .default(10)
  .describe(
    "Output length in whole seconds, 3-60 (default 10); billed per second"
  );
const PixverseV7DefaultQualitySchema = PixverseV7QualitySchema.default(
  "1080p"
).describe(
  "Output resolution: 480p, 720p, 1080p (default) or 2k; billed per second at this quality"
);
const PixverseV7AudioSchema = z
  .boolean()
  .default(true)
  .describe(
    "Generate audio together with the video (default true); no extra charge"
  );

export const PixverseV7TextToVideoInputSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(20000)
    .describe(
      "Text prompt describing the subject, the scene and the camera movement (1-20,000 characters)"
    ),
  aspect_ratio: PixverseV6AspectRatioSchema.default("16:9").describe(
    "Output aspect ratio (default 16:9)"
  ),
  duration: PixverseV7DurationSchema,
  quality: PixverseV7DefaultQualitySchema,
  generate_audio_switch: PixverseV7AudioSchema,
});

export const PixverseV7TextToVideoRequestSchema = z.object({
  model: z.literal("pixverse-v7/text-to-video"),
  callBackUrl: z.string().url().optional(),
  input: PixverseV7TextToVideoInputSchema,
});

// PixVerse V7 image-to-video. Docs: https://docs.kie.ai/market/pixverse/v7-image-to-video
// (read 2026-12-16; the free GET /api/v1/models/pixverse-v7/image-to-video/schema
// matches). Only image_urls is required: exactly one image, whose aspect ratio
// the output follows, so the endpoint has no aspect_ratio field; it is
// declared `never` so a text-to-video payload reused here fails before an OTP
// is spent. The prompt is optional (up to 20,000 characters). duration,
// quality and generate_audio_switch match text-to-video, defaults included,
// and so does the bill: per second of output at the selected quality, audio
// free.
export const PixverseV7ImageToVideoInputSchema = z.object({
  image_urls: z
    .array(z.string().url())
    .min(1)
    .max(1)
    .describe(
      "Exactly one image URL to animate (HTTP or HTTPS; JPG, JPEG, PNG or WebP, at most 20 MB, each side at most 10,000 px). The output aspect ratio follows this image"
    ),
  prompt: z
    .string()
    .max(20000)
    .optional()
    .describe(
      "Optional description of the motion you want in the image (up to 20,000 characters)"
    ),
  aspect_ratio: z
    .never({
      error:
        "pixverse-v7/image-to-video takes its aspect ratio from the source image; do not send aspect_ratio",
    })
    .optional()
    .describe("Not accepted: the output aspect ratio follows the source image"),
  duration: PixverseV7DurationSchema,
  quality: PixverseV7DefaultQualitySchema,
  generate_audio_switch: PixverseV7AudioSchema,
});

export const PixverseV7ImageToVideoRequestSchema = z.object({
  model: z.literal("pixverse-v7/image-to-video"),
  callBackUrl: z.string().url().optional(),
  input: PixverseV7ImageToVideoInputSchema,
});

// PixVerse V7 reference-to-video ("Fusion"). Docs:
// https://docs.kie.ai/market/pixverse/v7-reference-to-video (read 2026-12-16;
// the free GET /api/v1/models/pixverse-v7/reference-to-video/schema matches).
// The prompt (1-20,000 characters) is the only field the spec marks required,
// and the docs add that a request needs at least one image or video
// reference; audio references are optional extras. Each reference is an
// object with its URL and an optional ref_name, which the prompt calls as `@`
// + the name followed by a space; names must be unique across all three
// lists. The per-file limits (sizes, 3-30 s clips, 30 s of video and 30 s of
// audio in total) are documented only, since the request carries no lengths.
// aspect_ratio adds `auto` to text-to-video's eight ratios, default 16:9;
// duration, quality and generate_audio_switch match text-to-video. KIE bills
// per second at the selected quality: the output duration plus the summed
// length of the reference videos (rounded up once), up to 90 billed seconds.
// Reference images, reference audio and generated audio are free.
const PixverseV7RefNameSchema = z
  .string()
  .optional()
  .describe(
    "Optional name to call this reference in the prompt as `@` + the name, followed by a space; unique across all references in the request"
  );

export const PixverseV7ReferenceToVideoInputSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(20000)
    .describe(
      "How to use each reference, calling it as `@` + its ref_name followed by a space (1-20,000 characters)"
    ),
  image_references: z
    .array(
      z.object({
        image_url: z
          .string()
          .url()
          .describe(
            "Reference image URL (HTTP or HTTPS; JPG, JPEG, PNG or WebP, at most 10 MB, each side at most 4,096 px)"
          ),
        ref_name: PixverseV7RefNameSchema,
      })
    )
    .max(30)
    .optional()
    .describe(
      "Reference images, up to 30, for how subjects and scenes look; free. A request needs at least one image or video reference"
    ),
  video_references: z
    .array(
      z.object({
        video_url: z
          .string()
          .url()
          .describe(
            "Reference video URL (HTTP or HTTPS; MP4 or MOV, 3-30 s, at most 50 MB, each side at most 1,920 px)"
          ),
        ref_name: PixverseV7RefNameSchema,
      })
    )
    .max(5)
    .optional()
    .describe(
      "Reference videos, up to 5 and 30 s in total, for camera movement and motion. Their summed length, rounded up once, is billed on top of the output, up to 90 billed seconds. A request needs at least one image or video reference"
    ),
  audio_references: z
    .array(
      z.object({
        audio_url: z
          .string()
          .url()
          .describe(
            "Reference audio URL (HTTP or HTTPS; MP3, M4A or WAV, 3-30 s, at most 15 MB)"
          ),
        ref_name: PixverseV7RefNameSchema,
      })
    )
    .max(5)
    .optional()
    .describe(
      "Optional reference audio clips, up to 5 and 30 s in total, to set the rhythm; free. Use with at least one image or video reference"
    ),
  aspect_ratio: z
    .enum(["auto", "16:9", "4:3", "3:2", "21:9", "1:1", "9:16", "3:4", "2:3"])
    .default("16:9")
    .describe("Output aspect ratio; auto lets the model choose (default 16:9)"),
  duration: PixverseV7DurationSchema.describe(
    "Output length in whole seconds, 3-60 (default 10), not counting reference videos; billed per second"
  ),
  quality: PixverseV7DefaultQualitySchema,
  generate_audio_switch: PixverseV7AudioSchema,
});

export const PixverseV7ReferenceToVideoRequestSchema = z
  .object({
    model: z.literal("pixverse-v7/reference-to-video"),
    callBackUrl: z.string().url().optional(),
    input: PixverseV7ReferenceToVideoInputSchema,
  })
  .superRefine((v, ctx) => {
    const { image_references, video_references, audio_references } = v.input;
    if (!image_references?.length && !video_references?.length) {
      ctx.addIssue({
        code: "custom",
        message:
          "pixverse-v7/reference-to-video needs at least one image_references or video_references entry",
        path: ["input"],
      });
    }
    // Upstream: names "must be unique across all references in the request",
    // so an `@name` in the prompt points at one reference. Unnamed references
    // are not compared.
    const seen = new Set<string>();
    const lists = [
      ["image_references", image_references],
      ["video_references", video_references],
      ["audio_references", audio_references],
    ] as const;
    for (const [field, list] of lists) {
      for (const [index, reference] of (list ?? []).entries()) {
        const refName = reference.ref_name;
        if (refName === undefined) continue;
        if (seen.has(refName)) {
          ctx.addIssue({
            code: "custom",
            message: `pixverse-v7/reference-to-video requires unique ref_name values across all references (duplicate: ${refName})`,
            path: ["input", field, index, "ref_name"],
          });
        }
        seen.add(refName);
      }
    }
  });

export const MiniMaxH3TextToVideoInputSchema = z
  .object({
    prompt: MiniMaxH3PromptSchema,
    aspect_ratio: MiniMaxH3FixedAspectRatioSchema,
    duration: MiniMaxH3DurationSchema,
    resolution: MiniMaxH3ResolutionSchema.optional(),
  })
  .strict();

export const MiniMaxH3TextToVideoRequestSchema = z.object({
  model: z.literal("minimax-h3/text-to-video"),
  callBackUrl: z.string().url().optional(),
  input: MiniMaxH3TextToVideoInputSchema,
});

export const MiniMaxH3ImageToVideoInputSchema = z
  .object({
    prompt: MiniMaxH3PromptSchema,
    first_frame_url: MiniMaxH3MediaAddressSchema.optional(),
    last_frame_url: MiniMaxH3MediaAddressSchema.optional(),
    duration: MiniMaxH3DurationSchema,
    resolution: MiniMaxH3ResolutionSchema.optional(),
  })
  .strict();

export const MiniMaxH3ImageToVideoRequestSchema = z
  .object({
    model: z.literal("minimax-h3/image-to-video"),
    callBackUrl: z.string().url().optional(),
    input: MiniMaxH3ImageToVideoInputSchema,
  })
  .superRefine((value, ctx) => {
    if (
      value.input.first_frame_url === undefined &&
      value.input.last_frame_url === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        message:
          "At least one of input.first_frame_url or input.last_frame_url is required",
        path: ["input", "first_frame_url"],
      });
    }
  });

export const MiniMaxH3ReferenceToVideoInputSchema = z
  .object({
    prompt: MiniMaxH3PromptSchema,
    reference_image_urls: z
      .array(MiniMaxH3MediaAddressSchema)
      .max(9)
      .optional(),
    reference_video_urls: z
      .array(MiniMaxH3MediaAddressSchema)
      .max(3)
      .optional()
      .describe(
        `MP4/MOV reference videos. ${describeMiniMaxH3ReferenceClipWindow(MiniMaxH3ReferenceClipDurationMs.video)}; Kie rejects a clip outside the per-file window at submission. URLs are not inspected locally, so check local media against MiniMaxH3ReferenceClipDurationMs.video.`
      ),
    reference_audio_urls: z
      .array(MiniMaxH3MediaAddressSchema)
      .max(3)
      .optional()
      .describe(
        `WAV/MP3 reference audio; it cannot be the sole reference. ${describeMiniMaxH3ReferenceClipWindow(MiniMaxH3ReferenceClipDurationMs.audio)}, as documented upstream but not yet observed at runtime. URLs are not inspected locally, so check local media against MiniMaxH3ReferenceClipDurationMs.audio.`
      ),
    aspect_ratio: MiniMaxH3ReferenceAspectRatioSchema.optional(),
    duration: MiniMaxH3DurationSchema,
    resolution: MiniMaxH3ResolutionSchema.optional(),
  })
  .strict();

export const MiniMaxH3ReferenceToVideoRequestSchema = z
  .object({
    model: z.literal("minimax-h3/reference-to-video"),
    callBackUrl: z.string().url().optional(),
    input: MiniMaxH3ReferenceToVideoInputSchema,
  })
  .superRefine((value, ctx) => {
    const hasImageReference = Boolean(value.input.reference_image_urls?.length);
    const hasVideoReference = Boolean(value.input.reference_video_urls?.length);

    if (!hasImageReference && !hasVideoReference) {
      ctx.addIssue({
        code: "custom",
        message:
          "At least one non-empty input.reference_image_urls or input.reference_video_urls array is required",
        path: ["input", "reference_image_urls"],
      });
    }
  });

// MiniMax H3 Image, from the docs OpenAPI read on 2026-11-12. One image per
// task, sized by a tier and a ratio (`resolution` 1K | 2K | 4K, default 2K;
// `aspect_ratio`, default auto) or by a custom `width` x `height`, never both.
// The image prompt is 1-5000 characters, not the video models' 1-7000.
// `resolution` and `aspect_ratio` state their documented defaults in their
// descriptions rather than as zod defaults: a parsed default would read as a
// caller's value and trip the custom-size rule below.
export const MiniMaxH3ImagePromptSchema = z.string().min(1).max(5000);
export const MiniMaxH3ImageAspectRatioSchema = z.enum([
  "auto",
  "1:1",
  "5:4",
  "4:3",
  "3:2",
  "16:9",
  "21:9",
  "4:5",
  "3:4",
  "2:3",
  "9:16",
]);
export const MiniMaxH3ImageResolutionSchema = z.enum(["1K", "2K", "4K"]);
export const MiniMaxH3ImageOutputFormatSchema = z.enum(["png", "jpeg"]);
export const MiniMaxH3ImageSeedSchema = z.number().int().min(0).max(2147483647);
export const MiniMaxH3ImageDimensionSchema = z.number().int().min(1).max(8192);

// The custom size, as the pages state it: width and height go together,
// never with resolution or aspect_ratio, total 655,360-20,000,000 pixels,
// and keep width : height between 1:3 and 3:1.
const MINIMAX_H3_IMAGE_MIN_PIXELS = 655_360;
const MINIMAX_H3_IMAGE_MAX_PIXELS = 20_000_000;
const MINIMAX_H3_IMAGE_MAX_SIDE_RATIO = 3;

const refineMiniMaxH3ImageSize = (
  value: {
    input: {
      aspect_ratio?: string;
      resolution?: string;
      width?: number;
      height?: number;
    };
  },
  ctx: z.RefinementCtx
) => {
  const { aspect_ratio, resolution, width, height } = value.input;
  if (width === undefined && height === undefined) return;
  if (width === undefined || height === undefined) {
    ctx.addIssue({
      code: "custom",
      message: "width and height must be set together",
      path: ["input", width === undefined ? "width" : "height"],
    });
    return;
  }
  for (const [field, present] of [
    ["resolution", resolution !== undefined],
    ["aspect_ratio", aspect_ratio !== undefined],
  ] as const) {
    if (present) {
      ctx.addIssue({
        code: "custom",
        message: `${field} cannot be sent with width and height`,
        path: ["input", field],
      });
    }
  }
  const pixels = width * height;
  if (
    pixels < MINIMAX_H3_IMAGE_MIN_PIXELS ||
    pixels > MINIMAX_H3_IMAGE_MAX_PIXELS
  ) {
    ctx.addIssue({
      code: "custom",
      message: "width x height must total 655,360-20,000,000 pixels",
      path: ["input", "width"],
    });
  }
  if (
    width > height * MINIMAX_H3_IMAGE_MAX_SIDE_RATIO ||
    height > width * MINIMAX_H3_IMAGE_MAX_SIDE_RATIO
  ) {
    ctx.addIssue({
      code: "custom",
      message: "width : height must be between 1:3 and 3:1",
      path: ["input", "width"],
    });
  }
};

// The fields both MiniMax H3 Image models describe in the same words.
const miniMaxH3ImageSeedField = MiniMaxH3ImageSeedSchema.optional().describe(
  "Random seed, 0-2147483647. Optional; a random seed is used when omitted, and the actual seed is returned with the result. With prompt expansion on, the rewritten prompt differs each time, so results are only reproducible when expand_prompt is false."
);
const miniMaxH3ImageOutputFormatField =
  MiniMaxH3ImageOutputFormatSchema.default("png").describe(
    "Output image format. Optional, default png. JPEG uses quality 95 and is much smaller; 4K PNG files are very large, so use JPEG when you need smaller files."
  );
const miniMaxH3ImageWidthField =
  MiniMaxH3ImageDimensionSchema.optional().describe(
    "Custom output width in pixels, 1-8192. Optional. width and height must be set together; when they are set, do not pass resolution or aspect_ratio. Total pixels (width x height) must be between 655,360 and 20,000,000, and width : height between 1:3 and 3:1; the output is exactly this size. Billing tier by total pixels: up to 1,200,000 -> 1K, up to 4,500,000 -> 2K, above -> 4K."
  );
const miniMaxH3ImageHeightField =
  MiniMaxH3ImageDimensionSchema.optional().describe(
    "Custom output height in pixels, 1-8192. Optional, but must be set together with width. See width for limits, priority and billing."
  );

// Docs: https://docs.kie.ai/market/minimax-h3/text-to-image
export const MiniMaxH3TextToImageRequestSchema = z
  .object({
    model: z.literal("minimax-h3/text-to-image"),
    callBackUrl: z.string().url().optional(),
    input: z
      .object({
        prompt: MiniMaxH3ImagePromptSchema.describe(
          "Text prompt, 1-5000 characters; Chinese and English are both supported."
        ),
        aspect_ratio: MiniMaxH3ImageAspectRatioSchema.optional().describe(
          "Aspect ratio of the output image. Optional, defaults to auto: the prompt rewriter chooses a ratio based on the content; when expand_prompt is false, auto uses 1:1. Do not pass together with width/height."
        ),
        resolution: MiniMaxH3ImageResolutionSchema.optional().describe(
          "Output size tier. Optional, default 2K. 1K: about 1 MP; 2K: about 4 MP; 4K: about 16 MP, the officially recommended quality tier. Each image is billed by this tier. Do not pass together with width/height; with a custom size, billing follows its total pixels."
        ),
        seed: miniMaxH3ImageSeedField,
        expand_prompt: z
          .boolean()
          .default(true)
          .describe(
            "Whether to rewrite the prompt into a detailed English description before generating. Optional, default true (recommended for better image quality); with aspect_ratio auto, the rewriter also chooses the ratio. false: the prompt is used as-is."
          ),
        output_format: miniMaxH3ImageOutputFormatField,
        width: miniMaxH3ImageWidthField,
        height: miniMaxH3ImageHeightField,
      })
      .strict(),
  })
  .superRefine(refineMiniMaxH3ImageSize);

// Docs: https://docs.kie.ai/market/minimax-h3/image-edit
// Image edit adds 1-16 reference images, each billed; `auto` follows the
// first reference image's aspect ratio rather than the prompt rewriter's.
export const MiniMaxH3ImageEditRequestSchema = z
  .object({
    model: z.literal("minimax-h3/image-edit"),
    callBackUrl: z.string().url().optional(),
    input: z
      .object({
        prompt: MiniMaxH3ImagePromptSchema.describe(
          "Editing instruction, 1-5000 characters; Chinese and English are both supported. Refer to reference images as <Picture 1>, <Picture 2>, ... (in image_urls order)."
        ),
        aspect_ratio: MiniMaxH3ImageAspectRatioSchema.optional().describe(
          "Aspect ratio of the output image. Optional, defaults to auto: follows the aspect ratio of the first reference image (any ratio between 1:3 and 3:1). Do not pass together with width/height."
        ),
        resolution: MiniMaxH3ImageResolutionSchema.optional().describe(
          "Output size tier. Optional, default 2K. 1K: about 1 MP; 2K: about 4 MP; 4K: about 16 MP, the officially recommended quality tier. Each image is billed by this tier, plus a charge for each reference image. Do not pass together with width/height; with a custom size, billing follows its total pixels."
        ),
        seed: miniMaxH3ImageSeedField,
        expand_prompt: z
          .boolean()
          .default(true)
          .describe(
            "Whether to rewrite the prompt into a detailed English description before generating. Optional, default true (recommended for better image quality). false: the prompt is used as-is."
          ),
        output_format: miniMaxH3ImageOutputFormatField,
        image_urls: z
          .array(z.string().regex(/^https?:\/\/.+/))
          .min(1)
          .max(16)
          .describe(
            "Reference image URLs (publicly accessible http(s):// URLs, not file content), 1-16; the order defines <Picture 1>, <Picture 2>, ... Each image is at most 20 MB and 64 MP; JPG, PNG, WEBP, HEIC or BMP (transparent backgrounds are filled with white). Every reference image is billed, the first included."
          ),
        width: miniMaxH3ImageWidthField,
        height: miniMaxH3ImageHeightField,
      })
      .strict(),
  })
  .superRefine(refineMiniMaxH3ImageSize);

// The finished task's resultJson carries the image as its single resultUrls
// entry, plus the seed it used: the docs say the actual seed is returned with
// the result, and the 2026-11-12 recording's resultJson held one. The docs
// callback example omits it, so it stays optional here.
export const MiniMaxH3ImageTaskResultJsonSchema = z.object({
  resultUrls: z.array(z.string().url()).min(1),
  seed: z.number().int().optional(),
});

// Google Gemini TTS createTask models share one input shape. Sources:
// - https://docs.kie.ai/google/gemini-2-5-pro-tts
// - https://docs.kie.ai/market/google/gemini-3-1-flash-tts
//
// temperature is optional with a documented default of 1; the SDK enforces the
// 0–2 range without injecting the default on parse so createTask preserves an
// omitted field. speakers[].speaker_id must be "Speaker N"; text is capped at
// GoogleGeminiTtsDialogueTextMaxLength.
export const GoogleGeminiTtsSpeakerSchema = z
  .object({
    speaker_id: GoogleGeminiTtsSpeakerIdSchema,
    voice_name: GoogleGeminiTtsVoiceNameSchema,
    audio_profile: z.string().optional(),
    accent: GoogleGeminiTtsAccentSchema,
    style: GoogleGeminiTtsStyleSchema.optional(),
    pace: GoogleGeminiTtsPaceSchema.optional(),
  })
  .strict();

export const GoogleGeminiTtsDialogueTurnSchema = z
  .object({
    speaker_id: GoogleGeminiTtsSpeakerIdSchema,
    text: z.string().min(1).max(GoogleGeminiTtsDialogueTextMaxLength),
  })
  .strict();

export const GoogleGeminiTtsInputSchema = z
  .object({
    temperature: z
      .number()
      .min(GoogleGeminiTtsTemperatureContract.minimum)
      .max(GoogleGeminiTtsTemperatureContract.maximum)
      .optional(),
    scene: z.string().optional(),
    sample_context: z.string().optional(),
    speakers: z.array(GoogleGeminiTtsSpeakerSchema).min(1),
    dialogue_turns: z.array(GoogleGeminiTtsDialogueTurnSchema).min(1),
  })
  .strict();

export const GoogleGemini25ProTtsRequestSchema = z.object({
  model: z.literal("google/gemini-2-5-pro-tts"),
  callBackUrl: z.string().url().optional(),
  input: GoogleGeminiTtsInputSchema,
});

export const GoogleGemini31FlashTtsRequestSchema = z.object({
  model: z.literal("google/gemini-3-1-flash-tts"),
  callBackUrl: z.string().url().optional(),
  input: GoogleGeminiTtsInputSchema,
});

// Docs: https://docs.kie.ai/market/google/gemini-3-8-flash-tts
// Version 3.8 uses a new voice catalog and per-turn freeform style.
export const GoogleGemini38TtsVoiceNames = [
  "Bodi",
  "Lumi",
  "Sadaltager",
  "Sola",
  "Sulafat",
  "Varo",
  "Zephyr",
  "Koda",
  "Kore",
  "Nika",
  "Tavi",
  "Zeno",
  "Algenib",
  "Despina",
  "Erinome",
  "Kira",
  "Ludo",
  "Mako",
  "Rasalgethi",
  "Rina",
  "Alnilam",
  "Brio",
  "Jori",
  "Laomedeia",
  "Rami",
  "Veda",
  "Achird",
  "Enzo",
  "Riko",
  "Sami",
  "Zali",
  "Zubenelgenubi",
  "Algieba",
  "Aoede",
  "Autonoe",
  "Callirrhoe",
  "Enceladus",
  "Gero",
  "Iapetus",
  "Neno",
  "Olin",
  "Tari",
  "Umbriel",
  "Achernar",
  "Charon",
  "Daro",
  "Fola",
  "Hali",
  "Milo",
  "Puck",
  "Arlo",
  "Cleo",
  "Fenrir",
  "Finn",
  "Leda",
  "Lora",
  "Orus",
  "Enya",
  "Jett",
  "Knox",
  "Nyla",
  "Sadachbia",
  "Vindemiatrix",
  "Cruz",
  "Elio",
  "Gacrux",
  "Pulcherrima",
  "Schedar",
  "Tova",
  "Zuri",
] as const;
export const GoogleGemini38TtsVoiceNameSchema = z.enum(
  GoogleGemini38TtsVoiceNames
);
export const GoogleGemini38TtsSpeakerSchema = z
  .object({
    speaker_id: GoogleGeminiTtsSpeakerIdSchema,
    voice_name: GoogleGemini38TtsVoiceNameSchema.default("Fola"),
  })
  .strict();
export const GoogleGemini38TtsDialogueTurnSchema = z
  .object({
    speaker_id: GoogleGeminiTtsSpeakerIdSchema,
    text: z.string().min(1).max(10000),
    style: z.string().optional(),
  })
  .strict();
export const GoogleGemini38TtsInputSchema = z
  .object({
    temperature: z.number().min(0).max(2).default(1),
    speakers: z.array(GoogleGemini38TtsSpeakerSchema).min(1),
    filler_words: z.boolean().default(false),
    dialogue_turns: z.array(GoogleGemini38TtsDialogueTurnSchema).min(1),
  })
  .strict();
export const GoogleGemini38FlashTtsRequestSchema = z.object({
  model: z.literal("google/gemini-3-8-flash-tts"),
  callBackUrl: z.string().url().optional(),
  input: GoogleGemini38TtsInputSchema,
});

// Docs: https://docs.kie.ai/market/google/gemini-3-8-flash-lite-tts
export const GoogleGemini38FlashLiteTtsRequestSchema = z.object({
  model: z.literal("google/gemini-3-8-flash-lite-tts"),
  callBackUrl: z.string().url().optional(),
  input: GoogleGemini38TtsInputSchema,
});

// ---------------------------------------------------------------------------
// Google Imagen 4 + namespaced Nano Banana createTask models
// Docs: https://docs.kie.ai/market/google/imagen4 and siblings
// Note: these are `google/…` market ids (enum-only). Flat `nano-banana-*` ids
// already live elsewhere in this file under the Nano Banana alias family.
// ---------------------------------------------------------------------------

// Imagen 4 aspect ratios (shared by imagen4 / imagen4-fast / imagen4-ultra).
export const GoogleImagen4AspectRatioSchema = z.enum([
  "1:1",
  "16:9",
  "9:16",
  "3:4",
  "4:3",
  "auto",
]);

// imagen4 + imagen4-ultra: seed is a free-form string (max 500).
// imagen4-fast OpenAPI types seed as integer instead.
const GoogleImagen4StringSeedInputSchema = z.object({
  prompt: z.string().min(1).max(5000),
  negative_prompt: z.string().max(5000).optional(),
  aspect_ratio: GoogleImagen4AspectRatioSchema.optional(),
  seed: z.string().max(500).optional(),
});

const GoogleImagen4FastInputSchema = z.object({
  prompt: z.string().min(1).max(5000),
  negative_prompt: z.string().max(5000).optional(),
  aspect_ratio: GoogleImagen4AspectRatioSchema.optional(),
  seed: z.number().int().optional(),
});

// Docs: https://docs.kie.ai/market/google/imagen4
export const GoogleImagen4RequestSchema = z.object({
  model: z.literal("google/imagen4"),
  callBackUrl: z.string().optional(),
  input: GoogleImagen4StringSeedInputSchema,
});

// Docs: https://docs.kie.ai/market/google/imagen4-fast
export const GoogleImagen4FastRequestSchema = z.object({
  model: z.literal("google/imagen4-fast"),
  callBackUrl: z.string().optional(),
  input: GoogleImagen4FastInputSchema,
});

// Docs: https://docs.kie.ai/market/google/imagen4-ultra
export const GoogleImagen4UltraRequestSchema = z.object({
  model: z.literal("google/imagen4-ultra"),
  callBackUrl: z.string().optional(),
  input: GoogleImagen4StringSeedInputSchema,
});

// Namespaced google/nano-banana* (distinct from flat nano-banana-*).
export const GoogleNanoBananaAspectRatioSchema = z.enum([
  "1:1",
  "9:16",
  "16:9",
  "3:4",
  "4:3",
  "3:2",
  "2:3",
  "5:4",
  "4:5",
  "21:9",
  "auto",
]);

// OpenAPI uses `jpeg` (not `jpg`) for these namespaced google models.
export const GoogleNanoBananaOutputFormatSchema = z.enum(["png", "jpeg"]);

// Docs: https://docs.kie.ai/market/google/nano-banana
export const GoogleNanoBananaRequestSchema = z.object({
  model: z.literal("google/nano-banana"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(20000),
    output_format: GoogleNanoBananaOutputFormatSchema.optional(),
    aspect_ratio: GoogleNanoBananaAspectRatioSchema.optional(),
    // Deprecated upstream in favor of aspect_ratio; still accepted for wire
    // compatibility with older clients / docs examples.
    image_size: GoogleNanoBananaAspectRatioSchema.optional(),
    nsfw_checker: z.boolean().optional(),
  }),
});

// Docs: https://docs.kie.ai/market/google/nano-banana-edit
export const GoogleNanoBananaEditRequestSchema = z.object({
  model: z.literal("google/nano-banana-edit"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(20000),
    // 1–10 reference image URLs after upload (jpeg/png/webp, max 10 MB each).
    image_urls: z.array(z.string()).min(1).max(10),
    output_format: GoogleNanoBananaOutputFormatSchema.optional(),
    aspect_ratio: GoogleNanoBananaAspectRatioSchema.optional(),
    // Deprecated upstream in favor of aspect_ratio; still accepted for wire
    // compatibility with older clients / docs examples.
    image_size: GoogleNanoBananaAspectRatioSchema.optional(),
  }),
});

// Topaz upscale factor is a string enum in the upstream OpenAPI (not a number):
// "1" | "2" | "4". Shared by both Topaz createTask models.
// Docs: https://docs.kie.ai/market/topaz/image-upscale
// Docs: https://docs.kie.ai/market/topaz/video-upscale
export const TopazUpscaleFactorSchema = z.enum(["1", "2", "4"]);

export const TopazImageUpscaleRequestSchema = z.object({
  model: z.literal("topaz/image-upscale"),
  callBackUrl: z.string().optional(),
  input: z.object({
    // File URL after upload (jpeg/png/webp, max 10 MB) — not file content.
    image_url: z.string().min(1),
    // Required by the image-upscale OpenAPI `required` list (documented default
    // is "2", but omitting still fails upstream validation).
    upscale_factor: TopazUpscaleFactorSchema,
  }),
});

export const TopazVideoUpscaleRequestSchema = z.object({
  model: z.literal("topaz/video-upscale"),
  callBackUrl: z.string().optional(),
  input: z.object({
    // File URL after upload (mp4/quicktime/mkv, max 50 MB) — not file content.
    video_url: z.string().min(1),
    // Optional on video-upscale; documented default is "2".
    upscale_factor: TopazUpscaleFactorSchema.optional(),
  }),
});

// KIE Image Upscale, KIE's own upscaler, from the docs OpenAPI read on
// 2026-11-12. `upscale_factor` multiplies the width and the height ("1" is a
// same-size enhancement), and each task bills one tier by its total output
// pixels. The output must stay within 67,108,864 pixels and 16,384 px per
// side: KIE checks input width x height x factor squared at submission and
// answers 422, with no task and no charge, when it is over. The request does
// not carry the input's size, so that check stays upstream's. The page also
// says numbers are accepted, but it declares a string enum and its example
// sends a string, so the schema keeps the declared strings, as Topaz does.
export const KieImageUpscaleFactorSchema = z.enum(["1", "2", "4", "8"]);

// Docs: https://docs.kie.ai/market/kie/image-upscale
export const KieImageUpscaleRequestSchema = z.object({
  model: z.literal("kie/image-upscale"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    image_url: z
      .string()
      .url()
      .regex(/^https?:\/\/.+/, "Expected a public http(s) URL")
      .describe(
        "URL of the image to upscale. Required. Must be a publicly downloadable HTTP(S) URL, at most 20 MB, in JPG, PNG, WEBP or GIF (only the first frame is used); use a file URL after upload, not the file content itself."
      ),
    upscale_factor: KieImageUpscaleFactorSchema.default("2").describe(
      'Upscale factor applied to both width and height, keeping the aspect ratio. Optional: "1", "2", "4" or "8", default "2". 1 is a same-size quality enhancement (denoise, sharpen, preserve text) that keeps the dimensions; 2, 4 and 8 multiply the input width and height. The output must stay within 67 MP (about 8192 x 8192) and 16,384 px per side, or KIE rejects the request with 422 and does not charge it. The billing tier (2K, 4K or 8K) follows the total output pixels.'
    ),
  }),
});

// KIE Video Upscale, KIE's own video upscaler, from the docs OpenAPI read on
// 2026-11-12. `resolution` is an output box (landscape 1080P 1920x1080, 2K
// 2560x1440, 4K 3840x2160; portrait boxes rotated): the source is fitted
// inside it with its aspect ratio kept and nothing cropped, a larger source
// is scaled down and enhanced, and one already at the box is only enhanced.
// The output keeps the frame rate, frame count and audio. KIE checks the
// 50 MB and 60 s limits after download, so an over-limit video fails the
// task, not the submit. The enum is uppercase, exactly as the docs write it.
export const KieVideoUpscaleResolutionSchema = z.enum(["1080P", "2K", "4K"]);

// Docs: https://docs.kie.ai/market/kie/video-upscale
export const KieVideoUpscaleRequestSchema = z.object({
  model: z.literal("video/upscale"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    video_url: z
      .string()
      .url()
      .regex(/^https?:\/\/.+/, "Expected a public http(s) URL")
      .describe(
        "URL of the video to upscale. Required. Must be a publicly downloadable HTTP(S) URL, at most 50 MB and 60 seconds, in MP4, MOV or MKV; use a file URL after upload, not the file content itself. KIE checks the size and length after download, so an over-limit video fails the task rather than the submit."
      ),
    resolution: KieVideoUpscaleResolutionSchema.default("2K").describe(
      "Target output box. Optional: 1080P, 2K or 4K (uppercase, exactly as shown), default 2K. The source is fitted into the box with its aspect ratio kept and nothing cropped: a source larger than the box is scaled down to it and enhanced, and one already at the box is only enhanced. Landscape boxes are 1080P 1920x1080, 2K 2560x1440 and 4K 3840x2160; portrait boxes are rotated 90 degrees. Each second of input video bills at this box's rate."
    ),
  }),
});

// Infinitalk talking-head video from a portrait + audio drive.
// Docs: https://docs.kie.ai/market/infinitalk/from-audio
export const InfinitalkFromAudioResolutionSchema = z.enum(["480p", "720p"]);

export const InfinitalkFromAudioRequestSchema = z.object({
  model: z.literal("infinitalk/from-audio"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    // File URL after upload (jpeg/png/webp, max 10 MB) — not file content.
    image_url: z.string().min(1),
    // File URL after upload (mpeg/wav/aac/mp4/ogg, max 10 MB) — not file content.
    audio_url: z.string().min(1),
    prompt: z.string().min(1).max(5000),
    // Optional; documented default is "480p".
    resolution: InfinitalkFromAudioResolutionSchema.optional(),
    // Documented valid range is 10000–1000000.
    seed: z.number().int().min(10000).max(1000000).optional(),
  }),
});

// Z-Image text-to-image singleton.
// Docs: https://docs.kie.ai/market/z-image/z-image
export const ZImageAspectRatioSchema = z.enum([
  "1:1",
  "4:3",
  "3:4",
  "16:9",
  "9:16",
]);

export const ZImageRequestSchema = z.object({
  model: z.literal("z-image"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    prompt: z.string().min(1).max(1000),
    // Required by the OpenAPI `required` list (documented default is "1:1").
    aspect_ratio: ZImageAspectRatioSchema,
    // Optional; documented default is false.
    nsfw_checker: z.boolean().default(false),
  }),
});

// Ideogram createTask models — enum-only vendor (no alias hatch).
// Docs: https://docs.kie.ai/market/ideogram/v3-text-to-image
// Docs: https://docs.kie.ai/market/ideogram/v3-edit
// Docs: https://docs.kie.ai/market/ideogram/v3-remix
// Docs: https://docs.kie.ai/market/ideogram/character
// Docs: https://docs.kie.ai/market/ideogram/character-edit
// Docs: https://docs.kie.ai/market/ideogram/character-remix
export const IdeogramRenderingSpeedSchema = z.enum([
  "TURBO",
  "BALANCED",
  "QUALITY",
]);

export const IdeogramImageSizeSchema = z.enum([
  "square",
  "square_hd",
  "portrait_4_3",
  "portrait_16_9",
  "landscape_4_3",
  "landscape_16_9",
]);

// Numeric-string enum per OpenAPI (`"1"` | `"2"` | `"3"` | `"4"`).
export const IdeogramNumImagesSchema = z.enum(["1", "2", "3", "4"]);

// V3 style surface (text-to-image / remix). Cannot be used with style_codes.
export const IdeogramV3StyleSchema = z.enum([
  "AUTO",
  "GENERAL",
  "REALISTIC",
  "DESIGN",
]);

// Character style surface (character / character-edit / character-remix).
export const IdeogramCharacterStyleSchema = z.enum([
  "AUTO",
  "REALISTIC",
  "FICTION",
]);

export const IdeogramV3TextToImageRequestSchema = z.object({
  model: z.literal("ideogram/v3-text-to-image"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    rendering_speed: IdeogramRenderingSpeedSchema.optional(),
    style: IdeogramV3StyleSchema.optional(),
    expand_prompt: z.boolean().optional(),
    image_size: IdeogramImageSizeSchema.optional(),
    seed: z.number().int().optional(),
    negative_prompt: z.string().max(5000).optional(),
  }),
});

export const IdeogramV3EditRequestSchema = z.object({
  model: z.literal("ideogram/v3-edit"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    // File URL after upload (jpeg/png/webp, max 10 MB) — not file content.
    image_url: z.string().min(1),
    // File URL after upload (jpeg/png/webp, max 10 MB) — not file content.
    mask_url: z.string().min(1),
    rendering_speed: IdeogramRenderingSpeedSchema.optional(),
    expand_prompt: z.boolean().optional(),
    seed: z.number().int().optional(),
  }),
});

export const IdeogramV3RemixRequestSchema = z.object({
  model: z.literal("ideogram/v3-remix"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    // File URL after upload (jpeg/png/webp, max 10 MB) — not file content.
    image_url: z.string().min(1),
    rendering_speed: IdeogramRenderingSpeedSchema.optional(),
    style: IdeogramV3StyleSchema.optional(),
    expand_prompt: z.boolean().optional(),
    image_size: IdeogramImageSizeSchema.optional(),
    num_images: IdeogramNumImagesSchema.optional(),
    seed: z.number().int().optional(),
    // Documented range 0.01–1 step 0.01.
    strength: z.number().min(0.01).max(1).optional(),
    negative_prompt: z.string().max(5000).optional(),
  }),
});

export const IdeogramCharacterRequestSchema = z.object({
  model: z.literal("ideogram/character"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    // Currently only 1 image is supported; rest ignored. Total size max 10 MB.
    reference_image_urls: z.array(z.string().min(1)).min(1),
    rendering_speed: IdeogramRenderingSpeedSchema.optional(),
    style: IdeogramCharacterStyleSchema.optional(),
    expand_prompt: z.boolean().optional(),
    num_images: IdeogramNumImagesSchema.optional(),
    image_size: IdeogramImageSizeSchema.optional(),
    seed: z.number().int().optional(),
    negative_prompt: z.string().max(5000).optional(),
  }),
});

export const IdeogramCharacterEditRequestSchema = z.object({
  model: z.literal("ideogram/character-edit"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    // File URL after upload (jpeg/png/webp, max 10 MB) — not file content.
    image_url: z.string().min(1),
    // File URL after upload (jpeg/png/webp, max 10 MB) — not file content.
    mask_url: z.string().min(1),
    // Currently only 1 image is supported; rest ignored. Total size max 10 MB.
    reference_image_urls: z.array(z.string().min(1)).min(1),
    rendering_speed: IdeogramRenderingSpeedSchema.optional(),
    style: IdeogramCharacterStyleSchema.optional(),
    expand_prompt: z.boolean().optional(),
    num_images: IdeogramNumImagesSchema.optional(),
    seed: z.number().int().optional(),
  }),
});

export const IdeogramCharacterRemixRequestSchema = z.object({
  model: z.literal("ideogram/character-remix"),
  callBackUrl: z.string().url().optional(),
  input: z.object({
    prompt: z.string().min(1).max(5000),
    // File URL after upload (jpeg/png/webp, max 10 MB) — not file content.
    image_url: z.string().min(1),
    // Currently only 1 image is supported; rest ignored. Total size max 10 MB.
    reference_image_urls: z.array(z.string().min(1)).min(1),
    rendering_speed: IdeogramRenderingSpeedSchema.optional(),
    style: IdeogramCharacterStyleSchema.optional(),
    expand_prompt: z.boolean().optional(),
    image_size: IdeogramImageSizeSchema.optional(),
    num_images: IdeogramNumImagesSchema.optional(),
    seed: z.number().int().optional(),
    // Documented range 0.1–1 step 0.1.
    strength: z.number().min(0.1).max(1).optional(),
    // Character-remix OpenAPI caps negative_prompt at 500 (not 5000).
    negative_prompt: z.string().max(500).optional(),
    // Style reference image URLs (jpeg/png/webp, max 10 MB total).
    image_urls: z.array(z.string().min(1)).optional(),
    // OpenAPI types this as a string URL (empty string allowed in examples).
    reference_mask_urls: z.string().optional(),
  }),
});

// ---------------------------------------------------------------------------
// Flux-2 market createTask models (pro + flex, text/image to image)
// Docs: https://docs.kie.ai/market/flux2/pro-text-to-image and siblings
// Note: doc path segment is `flux2`; model ids are `flux-2/…`.
// ---------------------------------------------------------------------------

// Text-to-image aspect ratios (pro + flex share the same closed set; no auto).
export const Flux2TextToImageAspectRatioSchema = z.enum([
  "1:1",
  "4:3",
  "3:4",
  "16:9",
  "9:16",
  "3:2",
  "2:3",
]);

// Image-to-image adds `auto` (match first input image ratio).
export const Flux2ImageToImageAspectRatioSchema = z.enum([
  "1:1",
  "4:3",
  "3:4",
  "16:9",
  "9:16",
  "3:2",
  "2:3",
  "auto",
]);

export const Flux2ResolutionSchema = z.enum(["1K", "2K"]);

// Shared input shape for flux-2/*-text-to-image (pro and flex).
// OpenAPI marks prompt, aspect_ratio, and resolution required (documented
// defaults 1:1 / 1K). Keep them required without local defaults so callers
// choose. prompt length is 3–5000.
const Flux2TextToImageInputSchema = z.object({
  prompt: z.string().min(3).max(5000),
  aspect_ratio: Flux2TextToImageAspectRatioSchema,
  resolution: Flux2ResolutionSchema,
  nsfw_checker: z.boolean().default(false),
});

// Shared input shape for flux-2/*-image-to-image (pro and flex).
// input_urls is 1–8 reference image URLs after upload.
const Flux2ImageToImageInputSchema = z.object({
  input_urls: z.array(z.string()).min(1).max(8),
  prompt: z.string().min(3).max(5000),
  aspect_ratio: Flux2ImageToImageAspectRatioSchema,
  resolution: Flux2ResolutionSchema,
  nsfw_checker: z.boolean().default(false),
});

// Docs: https://docs.kie.ai/market/flux2/pro-text-to-image
export const Flux2ProTextToImageRequestSchema = z.object({
  model: z.literal("flux-2/pro-text-to-image"),
  callBackUrl: z.string().optional(),
  input: Flux2TextToImageInputSchema,
});

// Docs: https://docs.kie.ai/market/flux2/flex-text-to-image
export const Flux2FlexTextToImageRequestSchema = z.object({
  model: z.literal("flux-2/flex-text-to-image"),
  callBackUrl: z.string().optional(),
  input: Flux2TextToImageInputSchema,
});

// Docs: https://docs.kie.ai/market/flux2/pro-image-to-image
export const Flux2ProImageToImageRequestSchema = z.object({
  model: z.literal("flux-2/pro-image-to-image"),
  callBackUrl: z.string().optional(),
  input: Flux2ImageToImageInputSchema,
});

// Docs: https://docs.kie.ai/market/flux2/flex-image-to-image
export const Flux2FlexImageToImageRequestSchema = z.object({
  model: z.literal("flux-2/flex-image-to-image"),
  callBackUrl: z.string().optional(),
  input: Flux2ImageToImageInputSchema,
});

// ---------------------------------------------------------------------------
// FLUX 3 Klein image models. Custom dimensions override ratio/resolution.
export const Flux3KleinAspectRatioSchema = z.enum([
  "1:1",
  "4:3",
  "3:4",
  "3:2",
  "2:3",
  "16:9",
  "9:16",
  "21:9",
  "9:21",
]);
export const Flux3KleinResolutionSchema = z.enum(["1K", "2K", "4K"]);
const flux3KleinInputShape = {
  prompt: z.string().min(1).max(5000),
  resolution: Flux3KleinResolutionSchema.default("1K"),
  width: z.number().int().min(256).max(4096).optional(),
  height: z.number().int().min(256).max(4096).optional(),
  output_format: z.enum(["png", "jpeg", "webp"]).default("png"),
  num_images: z.number().int().min(1).max(4).default(1),
  seed: z.number().int().min(0).max(2147483647).optional(),
  enhance_prompt: z.boolean().default(true),
  nsfw_checker: z.boolean().default(false),
};
const refineFlux3KleinDimensions = (
  value: { input: { width?: number; height?: number } },
  ctx: z.RefinementCtx
) => {
  const { width, height } = value.input;
  if ((width === undefined) !== (height === undefined)) {
    ctx.addIssue({
      code: "custom",
      path: ["input", "width"],
      message: "width and height must be supplied together",
    });
  } else if (
    width !== undefined &&
    height !== undefined &&
    (width / height < 0.4 || width / height > 2.5)
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["input", "width"],
      message: "Custom width:height must be between 1:2.5 and 2.5:1",
    });
  }
};

// Docs: https://docs.kie.ai/market/flux3/klein-text-to-image
export const Flux3KleinTextToImageRequestSchema = z
  .object({
    model: z.literal("flux-3/klein-text-to-image"),
    callBackUrl: z.string().optional(),
    input: z.object({
      ...flux3KleinInputShape,
      aspect_ratio: Flux3KleinAspectRatioSchema.default("1:1"),
    }),
  })
  .superRefine(refineFlux3KleinDimensions);

// Docs: https://docs.kie.ai/market/flux3/klein-edit-image
export const Flux3KleinEditImageRequestSchema = z
  .object({
    model: z.literal("flux-3/klein-edit-image"),
    callBackUrl: z.string().optional(),
    input: z.object({
      ...flux3KleinInputShape,
      image_urls: z
        .array(z.string().regex(/^https?:\/\/.+/))
        .min(1)
        .max(10),
      aspect_ratio: z
        .enum([...Flux3KleinAspectRatioSchema.options, "auto"])
        .default("auto"),
    }),
  })
  .superRefine(refineFlux3KleinDimensions);

// ---------------------------------------------------------------------------
// Hailuo market createTask models (02 + 2-3, text/image to video)
// Docs: https://docs.kie.ai/market/hailuo/02-text-to-video-pro and siblings
// ---------------------------------------------------------------------------

// Duration is a numeric string enum on all Hailuo models that expose it.
// OpenAPI declares string "6" | "10"; keep exact strings (reject numbers).
export const HailuoDurationSchema = z.enum(["6", "10"]);

// 02-image-to-video-standard only (pro has no resolution field).
export const Hailuo02StandardResolutionSchema = z.enum(["512P", "768P"]);

// 2-3 image-to-video pro + standard.
export const Hailuo23ResolutionSchema = z.enum(["768P", "1080P"]);

// Shared: 10s is unsupported at 1080P (documented for 2-3 variants).
function refineHailuoNoTenSecondsAt1080P(
  input: { duration?: "6" | "10"; resolution?: "768P" | "1080P" },
  ctx: z.RefinementCtx
): void {
  if (input.duration === "10" && input.resolution === "1080P") {
    ctx.addIssue({
      code: "custom",
      message:
        "hailuo 2-3 image-to-video does not support 10 second videos at 1080P",
      path: ["duration"],
    });
  }
}

// Docs: https://docs.kie.ai/market/hailuo/02-text-to-video-pro
// Required: prompt (max 1500). Optional: prompt_optimizer, nsfw_checker.
export const Hailuo02TextToVideoProRequestSchema = z.object({
  model: z.literal("hailuo/02-text-to-video-pro"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(1500),
    prompt_optimizer: z.boolean().optional(),
    nsfw_checker: z.boolean().default(false),
  }),
});

// Docs: https://docs.kie.ai/market/hailuo/02-text-to-video-standard
// Required: prompt. Optional: duration (default "6"), prompt_optimizer,
// nsfw_checker. Do not inject duration default so createTask preserves omit.
export const Hailuo02TextToVideoStandardRequestSchema = z.object({
  model: z.literal("hailuo/02-text-to-video-standard"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(1500),
    duration: HailuoDurationSchema.optional(),
    prompt_optimizer: z.boolean().optional(),
    nsfw_checker: z.boolean().default(false),
  }),
});

// Docs: https://docs.kie.ai/market/hailuo/02-image-to-video-pro
// Required: prompt, image_url. Optional: end_image_url, prompt_optimizer,
// nsfw_checker. No duration/resolution fields on pro.
export const Hailuo02ImageToVideoProRequestSchema = z.object({
  model: z.literal("hailuo/02-image-to-video-pro"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(1500),
    // File URL after upload (jpeg/png/webp, max 10 MB) — not file content.
    image_url: z.string().min(1),
    end_image_url: z.string().min(1).optional(),
    prompt_optimizer: z.boolean().optional(),
    nsfw_checker: z.boolean().default(false),
  }),
});

// Docs: https://docs.kie.ai/market/hailuo/02-image-to-video-standard
// Required: prompt, image_url. Optional: end_image_url, duration (default
// "10"), resolution (512P|768P, default 768P), prompt_optimizer, nsfw_checker.
export const Hailuo02ImageToVideoStandardRequestSchema = z.object({
  model: z.literal("hailuo/02-image-to-video-standard"),
  callBackUrl: z.string().optional(),
  input: z.object({
    prompt: z.string().min(1).max(1500),
    image_url: z.string().min(1),
    end_image_url: z.string().min(1).optional(),
    duration: HailuoDurationSchema.optional(),
    resolution: Hailuo02StandardResolutionSchema.optional(),
    prompt_optimizer: z.boolean().optional(),
    nsfw_checker: z.boolean().default(false),
  }),
});

// Shared input for hailuo/2-3-image-to-video-{pro,standard}.
// Required: prompt (max 5000), image_url. Optional: duration (default "6"),
// resolution (768P|1080P, default 768P), nsfw_checker. No end_image_url or
// prompt_optimizer on 2-3.
const Hailuo23ImageToVideoInputSchema = z
  .object({
    prompt: z.string().min(1).max(5000),
    image_url: z.string().min(1),
    duration: HailuoDurationSchema.optional(),
    resolution: Hailuo23ResolutionSchema.optional(),
    nsfw_checker: z.boolean().default(false),
  })
  .superRefine(refineHailuoNoTenSecondsAt1080P);

// Docs: https://docs.kie.ai/market/hailuo/2-3-image-to-video-pro
export const Hailuo23ImageToVideoProRequestSchema = z.object({
  model: z.literal("hailuo/2-3-image-to-video-pro"),
  callBackUrl: z.string().optional(),
  input: Hailuo23ImageToVideoInputSchema,
});

// Docs: https://docs.kie.ai/market/hailuo/2-3-image-to-video-standard
export const Hailuo23ImageToVideoStandardRequestSchema = z.object({
  model: z.literal("hailuo/2-3-image-to-video-standard"),
  callBackUrl: z.string().optional(),
  input: Hailuo23ImageToVideoInputSchema,
});

// ---------------------------------------------------------------------------
// Wan 2.7 task result schemas (parsed from KieTaskInfoData.resultJson)
//
// kie wraps async task results in a JSON envelope on `resultJson`. Both image
// and video Wan 2.7 endpoints return the same shape: an array of result URLs
// (image URLs for image jobs; one video URL for video jobs) plus an optional
// passthrough `resultObject` for endpoint-specific metadata. Consumers should
// `JSON.parse(data.resultJson)` then validate with these.
// ---------------------------------------------------------------------------

export const Wan27TaskResultJsonSchema = z.object({
  resultUrls: z.array(z.string().url()).min(1),
  resultObject: z.record(z.string(), z.unknown()).optional(),
});

export const Wan27VideoResultSchema = Wan27TaskResultJsonSchema;
export const Wan27ImageResultSchema = Wan27TaskResultJsonSchema;

export const Seedance2MiniTaskResultJsonSchema = z
  .object({
    resultUrls: z.array(z.string().url()).optional(),
    resultObject: z.record(z.string(), z.unknown()).optional(),
  })
  .refine((v) => v.resultUrls !== undefined || v.resultObject !== undefined, {
    message: "resultJson must include resultUrls or resultObject",
  });

export const Seedance2MiniRecordInfoDataSchema = z.object({
  taskId: z.string().min(1),
  model: z.literal("bytedance/seedance-2-mini"),
  state: Seedance2MiniTaskStateSchema,
  param: z.string().min(1),
  resultJson: z.string().optional(),
  failCode: z.string().nullable(),
  failMsg: z.string().nullable(),
  costTime: z.number().int().nullable(),
  completeTime: z.number().int().nullable(),
  createTime: z.number().int(),
});

export const Seedance2MiniRecordInfoResponseSchema = z.object({
  code: z.number().int(),
  msg: z.string(),
  data: Seedance2MiniRecordInfoDataSchema.optional(),
});

export const RecordInfoRequestSchema = z.object({
  taskId: z.string().min(1),
});

export const Gpt4oImageRecordInfoDataSchema = z.object({
  taskId: z.string().optional(),
  paramJson: z.string().optional(),
  completeTime: z.number().int().nullable().optional(),
  response: z
    .object({
      resultUrls: z.array(z.string()).optional(),
    })
    .nullable()
    .optional(),
  successFlag: z.number().int().optional(),
  status: z
    .enum(["GENERATING", "SUCCESS", "CREATE_TASK_FAILED", "GENERATE_FAILED"])
    .optional(),
  errorCode: z.number().int().nullable().optional(),
  errorMessage: z.string().nullable().optional(),
  createTime: z.number().int().nullable().optional(),
  progress: z.string().nullable().optional(),
});

export const Gpt4oImageRecordInfoResponseSchema = z.object({
  code: z.number().int(),
  msg: z.string(),
  data: Gpt4oImageRecordInfoDataSchema.nullable().optional(),
});

export const TaskResponseSchema = z.object({
  code: z.number().int(),
  msg: z.string(),
  data: z
    .object({
      taskId: z.string().min(1),
    })
    .optional(),
});

// ---------------------------------------------------------------------------
// Upload schemas
// ---------------------------------------------------------------------------

const blobSchema = z.instanceof(Blob);

export const UploadMediaRequestSchema = z.object({
  file: blobSchema,
  filename: z.string().min(1),
  uploadPath: z.string().min(1),
  fileName: z.string().optional(),
  mimeType: z.string().optional(),
});

export const FileUrlUploadRequestSchema = z.object({
  fileUrl: z.string().min(1),
  uploadPath: z.string().min(1),
  fileName: z.string().optional(),
});

export const FileBase64UploadRequestSchema = z.object({
  base64Data: z.string().min(1),
  uploadPath: z.string().min(1),
  fileName: z.string().optional(),
  mimeType: z.string().optional(),
});

// ---------------------------------------------------------------------------
// Download URL
// ---------------------------------------------------------------------------

export const DownloadUrlRequestSchema = z.object({
  url: z.string().min(1),
});

// POST /api/v1/gpt4o-image/download-url — convert a 4o image URL to a
// temporary direct download URL (valid ~20 minutes). Distinct from the
// common download-url route, which only takes `url`.
export const Gpt4oImageDownloadUrlRequestSchema = z.object({
  taskId: z.string().min(1),
  url: z.string().min(1),
});

export const GeminiOmniAudioCreateRequestSchema = z.object({
  audio_id: GeminiOmniAudioVoiceIdSchema,
  name: z.string().min(1).max(210),
  voice_description: z.string().min(1).max(20000).optional(),
  example_dialogue: z.string().min(1).max(120).optional(),
});

export const GeminiOmniCharacterCreateRequestSchema = z.object({
  descriptions: z.string().min(1),
  image_urls: z.array(z.string().url()).min(1).max(1),
  audio_ids: z.array(z.string().min(1)).optional(),
  character_name: z.string().min(1).optional(),
});

export const GeminiOmniCharacterCreateDataSchema = z.object({
  characterId: z.string().min(1),
  characterName: z.string().min(1),
  imageUrl: z.string().url(),
});

export const GeminiOmniCharacterCreateResponseSchema = z.object({
  code: z.number().optional(),
  msg: z.string(),
  data: GeminiOmniCharacterCreateDataSchema.optional(),
});

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

export const KieOptionsSchema = z.object({
  apiKey: z.string().min(1),
  baseURL: z.string().url().optional(),
  uploadBaseURL: z.string().url().optional(),
  timeout: z.number().int().positive().optional(),
  fetch: z
    .custom<
      (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >()
    .optional(),
  // Pay-gate configuration (shared HMAC secret). Optional: without it, paid
  // endpoints such as createTask dispatch directly, and an OTP passed to one
  // is refused with paygate-not-configured. A non-empty secret arms the OTP
  // gate; an empty one fails closed with paygate-not-configured.
  paygate: z.custom<PayGateConfig>().optional(),
});

const CreateTaskEnvelopeSchema = z.object({
  model: KieMediaModelSchema,
  callBackUrl: z.string().optional(),
  input: z.record(z.string(), z.unknown()),
});

// ---------------------------------------------------------------------------
// Sub-provider schemas: Veo
// ---------------------------------------------------------------------------

// Keep future KIE aliases such as veo4_fast open. The two retired ids also
// match the alias grammar, so exclude them in the pattern itself to keep
// Zod and the JSON Schema in `apicity describe` in sync.
const KieVeoModelAliasSchema = z
  .string()
  .regex(
    /^(?!veo3(?:_fast)?$)veo\d+(?:_[a-z0-9]+)*$/,
    "Expected veo3_lite or an underscored KIE Veo alias (e.g. veo4_fast). KIE retired veo3 and veo3_fast on 2026-12-09. Use veo3_lite."
  );

// Closed quality/length vocabs: upstream documents a fixed set of resolution
// and duration values (not a model registry that ships new ids independently).
export const VeoResolutionSchema = z.enum(["720p", "1080p", "4k"]);
export const VeoDurationSchema = z.union([
  z.literal(4),
  z.literal(6),
  z.literal(8),
]);

export const VeoGenerateRequestSchema = z.object({
  prompt: z.string().min(1),
  model: z
    .enum(["veo3_lite"])
    .or(KieVeoModelAliasSchema)
    .optional()
    .describe(
      "Use `veo3_lite` (the default) for Veo 3.1. KIE retired `veo3` and `veo3_fast` on 2026-12-09."
    ),
  aspectRatio: z.enum(["16:9", "9:16", "Auto"]).optional(),
  generationType: z
    .enum([
      "TEXT_2_VIDEO",
      "REFERENCE_2_VIDEO",
      "FIRST_AND_LAST_FRAMES_2_VIDEO",
    ])
    .optional(),
  imageUrls: z.array(z.string()).optional(),
  seeds: z.number().optional(),
  watermark: z.string().optional(),
  enableTranslation: z.boolean().optional(),
  // Docs: https://docs.kie.ai/veo3-api/generate-veo-3-video
  resolution: VeoResolutionSchema.optional(),
  duration: VeoDurationSchema.optional(),
  callBackUrl: z.string().optional(),
  // Deprecated upstream; still accepted for callers that send it.
  enableFallback: z.boolean().optional(),
});

export const VeoExtendRequestSchema = z.object({
  taskId: z.string().min(1),
  prompt: z.string().min(1),
  // Extension tiers form a closed set. Generation aliases do not apply here.
  model: z
    .enum(["lite"])
    .optional()
    .describe(
      "Use `lite` (the default) for extensions. KIE retired `fast` and `quality` on 2026-12-09 and rejects both with code 505."
    ),
  seeds: z.number().optional(),
  watermark: z.string().optional(),
  // Docs: https://docs.kie.ai/veo3-api/extend-video
  callBackUrl: z.string().optional(),
});

export const VeoGet1080pVideoRequestSchema = z.object({
  taskId: z.string().min(1),
  index: z.number().int().min(0).optional(),
});

export const VeoGet1080pVideoResponseSchema = z.object({
  code: z.number(),
  msg: z.string().optional(),
  data: z
    .object({
      resultUrl: z.string().url(),
    })
    .nullable()
    .optional(),
});

// Docs: https://docs.kie.ai/veo3-api/get-veo-3-4k-video
// POST body (unlike 1080p which is GET + query). Additional credits; optional
// callBackUrl for completion notifications.
export const VeoGet4kVideoRequestSchema = z.object({
  taskId: z.string().min(1),
  index: z.number().int().min(0).optional(),
  callBackUrl: z.string().optional(),
});

export const VeoGet4kVideoResponseSchema = z.object({
  code: z.number(),
  msg: z.string().optional(),
  data: z
    .object({
      taskId: z.string().optional(),
      resultUrls: z.array(z.string()).nullable().optional(),
      imageUrls: z.array(z.string()).nullable().optional(),
    })
    .nullable()
    .optional(),
});

export const VeoRecordInfoRequestSchema = z.object({
  taskId: z.string().min(1),
});

// successFlag: 0 GENERATING, 1 SUCCESS, 2 CREATE_TASK_FAILED, 3 GENERATE_FAILED
export const VeoSuccessFlagSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
]);

export const VeoRecordInfoResultSchema = z
  .object({
    taskId: z.string().optional(),
    resultUrls: z.array(z.string()).optional(),
    originUrls: z.array(z.string()).optional(),
    fullResultUrls: z.array(z.string()).optional(),
    resolution: z.string().optional(),
    mediaIds: z.array(z.string()).optional(),
  })
  .passthrough();

export const VeoRecordInfoDataSchema = z.object({
  taskId: z.string(),
  paramJson: z.string().optional(),
  completeTime: z.string().nullable().optional(),
  response: VeoRecordInfoResultSchema.nullable().optional(),
  successFlag: VeoSuccessFlagSchema,
  errorCode: z.union([z.number().int(), z.string()]).nullable().optional(),
  errorMessage: z.string().nullable().optional(),
  createTime: z.string().optional(),
  fallbackFlag: z.boolean().optional(),
});

export const VeoRecordInfoResponseSchema = z.object({
  code: z.number().int(),
  msg: z.string(),
  data: VeoRecordInfoDataSchema.nullable().optional(),
});

export type VeoGenerateRequest = z.input<typeof VeoGenerateRequestSchema>;
export type VeoGenerateRequestInput = VeoGenerateRequest;
export type VeoGenerateParsedRequest = z.output<
  typeof VeoGenerateRequestSchema
>;
export type VeoExtendRequest = z.input<typeof VeoExtendRequestSchema>;
export type VeoExtendRequestInput = VeoExtendRequest;
export type VeoExtendParsedRequest = z.output<typeof VeoExtendRequestSchema>;
export type VeoGet1080pVideoRequest = z.input<
  typeof VeoGet1080pVideoRequestSchema
>;
export type VeoGet1080pVideoRequestInput = VeoGet1080pVideoRequest;
export type VeoGet1080pVideoParsedRequest = z.output<
  typeof VeoGet1080pVideoRequestSchema
>;
export type VeoGet1080pVideoResponse = z.output<
  typeof VeoGet1080pVideoResponseSchema
>;
export type VeoGet4kVideoRequest = z.input<typeof VeoGet4kVideoRequestSchema>;
export type VeoGet4kVideoRequestInput = VeoGet4kVideoRequest;
export type VeoGet4kVideoParsedRequest = z.output<
  typeof VeoGet4kVideoRequestSchema
>;
export type VeoGet4kVideoResponse = z.output<
  typeof VeoGet4kVideoResponseSchema
>;
export type VeoRecordInfoRequest = z.input<typeof VeoRecordInfoRequestSchema>;
export type VeoRecordInfoRequestInput = VeoRecordInfoRequest;
export type VeoRecordInfoParsedRequest = z.output<
  typeof VeoRecordInfoRequestSchema
>;
export type VeoSuccessFlag = z.infer<typeof VeoSuccessFlagSchema>;
export type VeoRecordInfoResult = z.infer<typeof VeoRecordInfoResultSchema>;
export type VeoRecordInfoData = z.infer<typeof VeoRecordInfoDataSchema>;
export type VeoRecordInfoResponse = z.infer<typeof VeoRecordInfoResponseSchema>;
export type VeoModel = "veo3_lite";
export type VeoGenerationType =
  | "TEXT_2_VIDEO"
  | "REFERENCE_2_VIDEO"
  | "FIRST_AND_LAST_FRAMES_2_VIDEO";

// ---------------------------------------------------------------------------
// Flux Kontext schemas
// ---------------------------------------------------------------------------

export const FluxKontextAspectRatioSchema = z.enum([
  "21:9",
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "9:16",
]);

// Black Forest Labs adds Flux Kontext tiers before this package's enum catches
// up, so the enum below is unioned with an alias escape hatch. The grammar is
// the `flux-kontext-` family prefix followed by one or more lowercase
// alphanumeric variant segments, e.g. flux-kontext-pro, flux-kontext-max,
// flux-kontext-ultra. The trailing segment is the load-bearing part: an
// unnarrowed string hatch — or one that stopped at the family prefix — would
// accept the bare family name `flux-kontext` and the uppercased
// `FLUX-KONTEXT-PRO`. Anything that is not a variant-suffixed Flux Kontext id
// must be added to the enum explicitly.
const FluxKontextModelAliasSchema = z
  .string()
  .regex(
    /^flux-kontext-[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Expected a listed model or a Flux Kontext alias (e.g. flux-kontext-ultra)"
  );

const FLUX_KONTEXT_MODELS = ["flux-kontext-pro", "flux-kontext-max"] as const;

export const FluxKontextModelSchema = z
  .enum(FLUX_KONTEXT_MODELS)
  .or(FluxKontextModelAliasSchema);

export const FluxKontextGenerateRequestSchema = z.object({
  prompt: z.string().min(1),
  enableTranslation: z.boolean().optional(),
  uploadCn: z.boolean().optional(),
  // Required only for image-editing mode (edit the referenced image).
  inputImage: z.string().url().optional(),
  aspectRatio: FluxKontextAspectRatioSchema.optional(),
  outputFormat: z.enum(["jpeg", "png"]).optional(),
  promptUpsampling: z.boolean().optional(),
  model: FluxKontextModelSchema.optional(),
  callBackUrl: z.string().url().optional(),
  safetyTolerance: z.number().int().min(0).max(6).optional(),
  watermark: z.string().optional(),
});

export type FluxKontextGenerateRequest = z.input<
  typeof FluxKontextGenerateRequestSchema
>;
export type FluxKontextGenerateRequestInput = FluxKontextGenerateRequest;
export type FluxKontextGenerateParsedRequest = z.output<
  typeof FluxKontextGenerateRequestSchema
>;
// Written out rather than `z.infer<typeof FluxKontextModelSchema>`: the schema
// is `enum | alias`, and `z.infer` over that collapses to bare `string`, which
// silently drops both autocomplete and typo rejection for every consumer of
// this exported name. Restating the listed ids and mirroring the runtime hatch
// with `string & {}` keeps the schema and the type accepting the same values
// while the literals stay visible in editors. Same treatment for
// KieResponsesModel and KieGrokResponsesModel below; KieMediaModel is the one
// deliberate exception and says why at its own declaration.
export type FluxKontextModel =
  | (typeof FLUX_KONTEXT_MODELS)[number]
  | (string & {});
export type FluxKontextAspectRatio = z.infer<
  typeof FluxKontextAspectRatioSchema
>;

// successFlag: 0 GENERATING, 1 SUCCESS, 2 CREATE_TASK_FAILED, 3 GENERATE_FAILED
export const FluxKontextSuccessFlagSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
]);

export const FluxKontextRecordInfoRequestSchema = z.object({
  taskId: z.string().min(1),
});

export const FluxKontextRecordInfoDataSchema = z.object({
  taskId: z.string(),
  paramJson: z.string().optional(),
  completeTime: z.string().nullable().optional(),
  response: z
    .object({
      originImageUrl: z.string().optional(),
      resultImageUrl: z.string().optional(),
    })
    .nullable()
    .optional(),
  successFlag: FluxKontextSuccessFlagSchema,
  errorCode: z.number().int().nullable().optional(),
  errorMessage: z.string().nullable().optional(),
  createTime: z.string().optional(),
});

export const FluxKontextRecordInfoResponseSchema = z.object({
  code: z.number().int(),
  msg: z.string(),
  data: FluxKontextRecordInfoDataSchema.nullable().optional(),
});

export type FluxKontextRecordInfoRequest = z.input<
  typeof FluxKontextRecordInfoRequestSchema
>;
export type FluxKontextRecordInfoRequestInput = FluxKontextRecordInfoRequest;
export type FluxKontextSuccessFlag = z.infer<
  typeof FluxKontextSuccessFlagSchema
>;
export type FluxKontextRecordInfoData = z.infer<
  typeof FluxKontextRecordInfoDataSchema
>;
export type FluxKontextRecordInfoResponse = z.infer<
  typeof FluxKontextRecordInfoResponseSchema
>;

// ---------------------------------------------------------------------------
// 4o Image schemas
// ---------------------------------------------------------------------------

export const Gpt4oImageSizeSchema = z.enum(["1:1", "3:2", "2:3"]);

export const Gpt4oImageFallbackModelSchema = z.enum([
  "GPT_IMAGE_1",
  "FLUX_MAX",
]);

export const Gpt4oImageGenerateRequestSchema = z
  .object({
    // One of `prompt` / `filesUrl` must be provided (enforced below).
    prompt: z.string().min(1).optional(),
    // Up to 5 reference image URLs.
    filesUrl: z.array(z.string().url()).max(5).optional(),
    size: Gpt4oImageSizeSchema,
    // Mask URL for inpainting: black = modify, white = preserve.
    maskUrl: z.string().url().optional(),
    callBackUrl: z.string().url().optional(),
    isEnhance: z.boolean().optional(),
    uploadCn: z.boolean().optional(),
    enableFallback: z.boolean().optional(),
    fallbackModel: Gpt4oImageFallbackModelSchema.optional(),
  })
  .refine((req) => req.prompt !== undefined || req.filesUrl !== undefined, {
    message: "At least one of `prompt` or `filesUrl` must be provided",
  });

export type Gpt4oImageGenerateRequest = z.input<
  typeof Gpt4oImageGenerateRequestSchema
>;
export type Gpt4oImageGenerateRequestInput = Gpt4oImageGenerateRequest;
export type Gpt4oImageGenerateParsedRequest = z.output<
  typeof Gpt4oImageGenerateRequestSchema
>;
export type Gpt4oImageSize = z.infer<typeof Gpt4oImageSizeSchema>;
export type Gpt4oImageFallbackModel = z.infer<
  typeof Gpt4oImageFallbackModelSchema
>;

// ---------------------------------------------------------------------------
// Runway schemas
// ---------------------------------------------------------------------------

export const RunwayQualitySchema = z.enum(["720p", "1080p"]);

// Aspect ratio is required only for text-only generation (no imageUrl); when
// an imageUrl is supplied the reference image determines the aspect ratio.
export const RunwayAspectRatioSchema = z.enum([
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "9:16",
]);

// Video length in seconds. 10s is incompatible with 1080p (per upstream docs).
export const RunwayDurationSchema = z.union([z.literal(5), z.literal(10)]);

export const RunwayGenerateRequestSchema = z.object({
  prompt: z.string().min(1).max(1800),
  duration: RunwayDurationSchema,
  quality: RunwayQualitySchema,
  // Reference image to animate; also determines the output aspect ratio.
  imageUrl: z.string().url().optional(),
  // Required for text-only generation (omit when imageUrl is provided).
  aspectRatio: RunwayAspectRatioSchema.optional(),
  // Overlay text; empty string means no watermark.
  waterMark: z.string().optional(),
  callBackUrl: z.string().url().optional(),
});

export const RunwayExtendRequestSchema = z.object({
  // Task id of the original Runway generation to continue.
  taskId: z.string().min(1),
  prompt: z.string().min(1),
  quality: RunwayQualitySchema,
  waterMark: z.string().optional(),
  callBackUrl: z.string().url().optional(),
});

// Response shape for GET /api/v1/runway/record-detail.
export const RunwayVideoInfoSchema = z.object({
  videoId: z.string().optional(),
  taskId: z.string().optional(),
  videoUrl: z.string().optional(),
  imageUrl: z.string().optional(),
});

export const RunwayGenerateParamSchema = z
  .object({
    prompt: z.string().optional(),
    imageUrl: z.string().optional(),
    expandPrompt: z.boolean().optional(),
  })
  .passthrough();

export const RunwayRecordDetailDataSchema = z.object({
  taskId: z.string().optional(),
  parentTaskId: z.string().nullable().optional(),
  generateParam: RunwayGenerateParamSchema.nullable().optional(),
  state: z.string().optional(),
  generateTime: z.string().nullable().optional(),
  videoInfo: RunwayVideoInfoSchema.nullable().optional(),
  failCode: z.number().int().nullable().optional(),
  failMsg: z.string().nullable().optional(),
  expireFlag: z.number().int().nullable().optional(),
});

export const RunwayRecordDetailResponseSchema = z.object({
  code: z.number().int(),
  msg: z.string(),
  data: RunwayRecordDetailDataSchema.nullable().optional(),
});

export type RunwayGenerateRequest = z.input<typeof RunwayGenerateRequestSchema>;
export type RunwayGenerateRequestInput = RunwayGenerateRequest;
export type RunwayGenerateParsedRequest = z.output<
  typeof RunwayGenerateRequestSchema
>;
export type RunwayExtendRequest = z.input<typeof RunwayExtendRequestSchema>;
export type RunwayExtendRequestInput = RunwayExtendRequest;
export type RunwayExtendParsedRequest = z.output<
  typeof RunwayExtendRequestSchema
>;
export type RunwayQuality = z.infer<typeof RunwayQualitySchema>;
export type RunwayAspectRatio = z.infer<typeof RunwayAspectRatioSchema>;
export type RunwayDuration = z.infer<typeof RunwayDurationSchema>;
export type RunwayRecordDetailResponseSchemaType = z.infer<
  typeof RunwayRecordDetailResponseSchema
>;

// ---------------------------------------------------------------------------
// Sub-provider schemas: Suno
// ---------------------------------------------------------------------------

// Suno ships new model versions before this package's enum catches up, so the
// enum below is unioned with an alias escape hatch. Suno's grammar is an
// uppercase `V`, a major version, optional `_`-joined point releases, and an
// optional `PLUS`/`ALL` capability suffix, e.g. V4_5PLUS, V5_5, V6. Case and
// separator are the load-bearing parts: an unnarrowed string hatch would
// accept the lowercase `v5`, the hyphenated `V4-5`, the mixed-case `V4_5plus`
// and even `music_v1`. Anything that is not a Suno version id must be added to
// the enum explicitly.
export const SunoModelAliasSchema = z
  .string()
  .regex(
    /^V\d+(?:_\d+)*(?:PLUS|ALL)?$/,
    "Expected a listed model or a Suno version alias (e.g. V5_5PLUS)"
  );

export const SunoGenerateRequestSchema = z.object({
  prompt: z.string().min(1),
  model: z
    .enum(["V3_5", "V4", "V4_5", "V4_5PLUS", "V4_5ALL", "V5", "V5_5"])
    .or(SunoModelAliasSchema),
  instrumental: z.boolean(),
  customMode: z.boolean(),
  callBackUrl: z.string().min(1),
  style: z.string().optional(),
  negativeTags: z.string().optional(),
  title: z.string().optional(),
  vocalGender: z.enum(["m", "f"]).optional(),
  styleWeight: z.number().min(0).max(1).optional(),
  weirdnessConstraint: z.number().min(0).max(1).optional(),
  audioWeight: z.number().min(0).max(1).optional(),
  personaId: z.string().optional(),
});

export type SunoGenerateRequest = z.input<typeof SunoGenerateRequestSchema>;
export type SunoGenerateRequestInput = SunoGenerateRequest;
export type SunoGenerateParsedRequest = z.output<
  typeof SunoGenerateRequestSchema
>;
export type SunoModel =
  | "V3_5"
  | "V4"
  | "V4_5"
  | "V4_5PLUS"
  | "V4_5ALL"
  | "V5"
  | "V5_5";

// Suno music generation on the unified createTask route: model
// "ai-music-api/generate", with the Suno version in `input.model`. KIE moved
// Suno generation here and marked the legacy POST /api/v1/generate versions
// (V4..V5_5) Discontinued; that endpoint and SunoGenerateRequestSchema stay as
// they are. The input is snake_case, unlike the legacy camelCase body.
// Docs: https://docs.kie.ai/suno-api/generate-music (read 2026-12-28).
//
// The version grammar extends SunoModelAliasSchema's with an `_`-joined
// uppercase tier (V6_MINI, V6_WILD), so a later V6_* or V7 id passes without a
// release while the lowercase `v6` or hyphenated `V6-MINI` still fail.
export const SunoMusicModelAliasSchema = z
  .string()
  .regex(
    /^V\d+(?:_\d+)*(?:PLUS|ALL|_[A-Z]+)?$/,
    "Expected a listed model or a Suno version alias (e.g. V6_MINI)"
  );

export const SunoMusicModelSchema = z.enum([
  "V6",
  "V6_MINI",
  "V6_WILD",
  "V6_1",
  "V6_1_WILD",
]);
const sunoMusicVersions = SunoMusicModelSchema.options.join(", ");

export const SunoMusicPersonaModelSchema = z.enum([
  "style_persona",
  "voice_persona",
]);

// Fields KIE documents as custom-mode only ("do not pass" them otherwise).
const SUNO_MUSIC_CUSTOM_ONLY_FIELDS = [
  "duration",
  "vocal_gender",
  "style_weight",
  "weirdness_constraint",
  "audio_weight",
  "variety",
  "max_mode",
] as const;

// Reference arrays KIE documents as valid only in non-custom mode.
const SUNO_MUSIC_REFERENCE_FIELDS = [
  "image_urls",
  "video_urls",
  "audio_urls",
  "midi_urls",
] as const;

const SunoMusicWeightSchema = z.number().min(0).max(1).multipleOf(0.01);

export const SunoMusicGenerateInputSchema = z.object({
  custom_mode: z
    .boolean()
    .describe(
      "true: custom mode (title required; style, lyrics or negative_tags); false: simple mode driven by prompt and references"
    ),
  instrumental: z.boolean().describe("Generate music without vocals"),
  model: SunoMusicModelSchema.or(SunoMusicModelAliasSchema).describe(
    "V6 (rich detail), V6_MINI (fast), V6_WILD (bold), V6_1 (clearer sound, crisper vocals and closer adherence to detailed prompts) or V6_1_WILD (a wider range of sounds and more varied melodies than V6_WILD)"
  ),
  prompt: z
    .string()
    .max(5000)
    .optional()
    .describe(
      "Custom mode: sung as lyrics when lyrics is absent. Simple mode: the core idea, max 3000 characters"
    ),
  lyrics: z
    .string()
    .max(5000)
    .optional()
    .describe("Lyrics; in custom mode they take priority over prompt"),
  style: z.string().max(1000).optional().describe("Music style, e.g. Jazz"),
  title: z
    .string()
    .max(80)
    .optional()
    .describe("Track title; required in custom mode"),
  negative_tags: z.string().optional().describe("Styles or traits to exclude"),
  vocal_gender: z
    .enum(["m", "f"])
    .optional()
    .describe("Custom mode only; raises the probability, not a guarantee"),
  style_weight: SunoMusicWeightSchema.optional().describe(
    "Custom mode only; 0-1, two decimals"
  ),
  weirdness_constraint: SunoMusicWeightSchema.optional().describe(
    "Custom mode only; 0-1, two decimals"
  ),
  audio_weight: SunoMusicWeightSchema.optional().describe(
    "Custom mode only and not with instrumental; 0-1, two decimals"
  ),
  variety: z
    .number()
    .int()
    .min(0)
    .max(4)
    .optional()
    .describe("Custom mode only; 0 off to 4 max variation, upstream default 1"),
  persona_id: z.string().optional().describe("Persona ID or Voice ID"),
  persona_model: SunoMusicPersonaModelSchema.optional().describe(
    `Style or voice persona for ${sunoMusicVersions}.`
  ),
  duration: z
    .number()
    .min(10)
    .max(360)
    .optional()
    .describe(
      `Target length of 10-360 seconds for ${sunoMusicVersions} in custom mode. Omit to let the model choose.`
    ),
  max_mode: z
    .boolean()
    .optional()
    .describe(
      `Max Mode costs twice as many credits. Available in custom mode for ${sunoMusicVersions}.`
    ),
  image_urls: z
    .array(z.string().url())
    .max(5)
    .optional()
    .describe("Simple mode only; up to 5 images (jpeg, png, webp, bmp)"),
  video_urls: z
    .array(z.string().url())
    .max(1)
    .optional()
    .describe("Simple mode only; 1 video (mp4, mov, webm), up to 241 s"),
  audio_urls: z
    .array(z.string().url())
    .optional()
    .describe("Simple mode only; audio between 6 s and 30 min each"),
  midi_urls: z
    .array(z.string().url())
    .max(1)
    .optional()
    .describe(
      "One MIDI file in simple mode for V6_WILD, V6_1 or V6_1_WILD. KIE switches V6 and V6_MINI to V6_WILD."
    ),
});

export const SunoMusicGenerateRequestSchema = z
  .object({
    model: z.literal("ai-music-api/generate"),
    callBackUrl: z.string().url().optional(),
    input: SunoMusicGenerateInputSchema,
  })
  .superRefine((value, ctx) => {
    const input = value.input;
    const filled = (text: string | undefined) =>
      text !== undefined && text.trim().length > 0;
    if (input.custom_mode) {
      if (!filled(input.title)) {
        ctx.addIssue({
          code: "custom",
          path: ["input", "title"],
          message: "title is required when custom_mode is true",
        });
      }
      if (
        !filled(input.style) &&
        !filled(input.lyrics) &&
        !filled(input.negative_tags)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["input"],
          message:
            "custom_mode needs at least one of style, lyrics or negative_tags",
        });
      }
      for (const field of SUNO_MUSIC_REFERENCE_FIELDS) {
        if (input[field] !== undefined) {
          ctx.addIssue({
            code: "custom",
            path: ["input", field],
            message: `${field} is only valid when custom_mode is false`,
          });
        }
      }
      if (input.instrumental && input.audio_weight !== undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["input", "audio_weight"],
          message: "audio_weight is not supported when instrumental is true",
        });
      }
      return;
    }
    for (const field of SUNO_MUSIC_CUSTOM_ONLY_FIELDS) {
      if (input[field] !== undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["input", field],
          message: `${field} is only valid when custom_mode is true`,
        });
      }
    }
    if (input.prompt !== undefined && input.prompt.length > 3000) {
      ctx.addIssue({
        code: "custom",
        path: ["input", "prompt"],
        message:
          "prompt is limited to 3000 characters when custom_mode is false",
      });
    }
    const references = SUNO_MUSIC_REFERENCE_FIELDS.reduce(
      (sum, field) => sum + (input[field]?.length ?? 0),
      0
    );
    const attachments =
      references +
      (filled(input.style) ? 1 : 0) +
      (filled(input.lyrics) ? 1 : 0);
    // The docs' rule omits prompt, but their own request example is a
    // prompt-only simple-mode call, so prompt counts toward the minimum.
    if (attachments === 0 && !filled(input.prompt)) {
      ctx.addIssue({
        code: "custom",
        path: ["input"],
        message:
          "custom_mode false needs a prompt, style, lyrics or a reference URL",
      });
    }
    if (attachments > 10) {
      ctx.addIssue({
        code: "custom",
        path: ["input"],
        message:
          "style, lyrics and reference URLs together are limited to 10 attachments",
      });
    }
  });

export type SunoMusicModel = z.infer<typeof SunoMusicModelSchema>;
export type SunoMusicPersonaModel = z.infer<typeof SunoMusicPersonaModelSchema>;
export type SunoMusicGenerateRequest = z.input<
  typeof SunoMusicGenerateRequestSchema
>;
export type SunoMusicGenerateRequestInput = SunoMusicGenerateRequest;
export type SunoMusicGenerateParsedRequest = z.output<
  typeof SunoMusicGenerateRequestSchema
>;

// Suno Speech generation on the unified createTask route: model
// "ai-music-api/speech", with optional Suno version in `input.model` (default
// V6_MINI). Unlike `ai-music-api/generate` (snake_case `custom_mode` and Max
// Mode), speech uses camelCase `customMode` switching between two disjoint
// shapes: Simple (`customMode: false`) takes `prompt` (1-3,000 trimmed chars)
// only; Advanced (`customMode: true`) takes `script` (1-5,000 trimmed chars)
// and optional `tone` (0-1,000 trimmed chars), `variety` (integer 0-4),
// `vocalGender` (`f` or `m`, case-insensitive) and `backgroundMusic` (boolean).
// Docs: https://docs.kie.ai/suno-api/generate-speech (read 2026-12-28; matches
// GET /api/v1/models/ai-music-api/speech/schema).
export const SunoSpeechModelSchema = z.enum([
  "V6_MINI",
  "V6",
  "V6_WILD",
  "V6_1",
  "V6_1_WILD",
]);

export const SunoSpeechVocalGenderSchema = z.enum(["f", "m", "F", "M"]);

const SUNO_SPEECH_ADVANCED_ONLY_FIELDS = [
  "script",
  "tone",
  "variety",
  "vocalGender",
  "backgroundMusic",
] as const;

export const SunoSpeechInputSchema = z
  .object({
    customMode: z
      .boolean()
      .describe(
        "Mode switch. Required. false is Simple (scene prompt; the model writes the script), true is Advanced (explicit script plus optional voice/style controls)"
      ),
    model: SunoSpeechModelSchema.or(SunoMusicModelAliasSchema)
      .optional()
      .describe(
        "Optional, available in both modes. Suno model version used for speech (default V6_MINI): V6_MINI, V6, V6_WILD, V6_1 or V6_1_WILD"
      ),
    prompt: z
      .string()
      .optional()
      .describe(
        "Simple mode only (customMode: false). Required scene description; the model writes the script. After trimming whitespace, 1-3,000 characters"
      ),
    script: z
      .string()
      .optional()
      .describe(
        "Advanced mode only (customMode: true). Required text to be spoken. After trimming whitespace, 1-5,000 characters; multiline is supported"
      ),
    tone: z
      .string()
      .optional()
      .describe(
        "Advanced mode only, optional. Tone, rhythm, emotion, setting, accent and accompaniment style. After trimming whitespace, 0-1,000 characters"
      ),
    variety: z
      .number()
      .int()
      .min(0, "variety must be between 0 and 4")
      .max(4, "variety must be between 0 and 4")
      .optional()
      .describe(
        "Advanced mode only, optional. Integer from 0 (exact style) to 4 (unreasonably varied)"
      ),
    vocalGender: SunoSpeechVocalGenderSchema.optional().describe(
      "Advanced mode only, optional. Vocal gender: f or m (case-insensitive). Do not send female or male"
    ),
    backgroundMusic: z
      .boolean()
      .optional()
      .describe(
        "Advanced mode only, optional. Whether to add background music (true: on, false: off)"
      ),
  })
  .strict()
  .superRefine((input, ctx) => {
    if (!input.customMode) {
      const trimmedPrompt = input.prompt?.trim();
      if (!trimmedPrompt) {
        ctx.addIssue({
          code: "custom",
          path: ["prompt"],
          message:
            "prompt is required when customMode is false (1-3000 characters after trimming)",
        });
      } else if (trimmedPrompt.length > 3000) {
        ctx.addIssue({
          code: "custom",
          path: ["prompt"],
          message: "prompt must be at most 3000 characters after trimming",
        });
      }
      for (const field of SUNO_SPEECH_ADVANCED_ONLY_FIELDS) {
        if (input[field] !== undefined) {
          ctx.addIssue({
            code: "custom",
            path: [field],
            message: `${field} is only supported when customMode is true`,
          });
        }
      }
      return;
    }

    const trimmedScript = input.script?.trim();
    if (!trimmedScript) {
      ctx.addIssue({
        code: "custom",
        path: ["script"],
        message:
          "script is required when customMode is true (1-5000 characters after trimming)",
      });
    } else if (trimmedScript.length > 5000) {
      ctx.addIssue({
        code: "custom",
        path: ["script"],
        message: "script must be at most 5000 characters after trimming",
      });
    }
    if (input.prompt !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["prompt"],
        message: "prompt is only supported when customMode is false",
      });
    }
    if (input.tone !== undefined && input.tone.trim().length > 1000) {
      ctx.addIssue({
        code: "custom",
        path: ["tone"],
        message: "tone must be at most 1000 characters after trimming",
      });
    }
  });

export const SunoSpeechRequestSchema = z.object({
  model: z.literal("ai-music-api/speech"),
  callBackUrl: z.string().url().optional(),
  input: SunoSpeechInputSchema,
});

// Completed Suno Speech tasks return the same track envelope both as a JSON
// string in `data.resultJson` and as an object in `data.response`.
export const SunoSpeechTrackSchema = z
  .object({
    id: z.string().min(1),
    audio_url: z.string().url(),
    duration: z.number().nonnegative(),
    stream_audio_url: z.string().url().optional(),
    image_url: z.string().url().optional(),
    prompt: z.string().optional(),
    model_name: z.string().optional(),
    title: z.string().optional(),
    tags: z.string().optional(),
    createTime: z.number().optional(),
  })
  .passthrough();

export const SunoSpeechTaskResultJsonSchema = z
  .object({
    code: z.number().optional(),
    msg: z.string().optional(),
    task_id: z.string().optional(),
    data: z.array(SunoSpeechTrackSchema).min(1),
  })
  .passthrough();

export type SunoSpeechModel = z.infer<typeof SunoSpeechModelSchema>;
export type SunoSpeechVocalGender = z.infer<typeof SunoSpeechVocalGenderSchema>;
export type SunoSpeechInput = z.input<typeof SunoSpeechInputSchema>;
export type SunoSpeechParsedInput = z.output<typeof SunoSpeechInputSchema>;
export type SunoSpeechRequest = z.input<typeof SunoSpeechRequestSchema>;
export type SunoSpeechRequestInput = SunoSpeechRequest;
export type SunoSpeechParsedRequest = z.output<typeof SunoSpeechRequestSchema>;
export type SunoSpeechTrack = z.infer<typeof SunoSpeechTrackSchema>;
export type SunoSpeechTaskResultJson = z.infer<
  typeof SunoSpeechTaskResultJsonSchema
>;

// Suno request and response schemas, relocated here from `suno.ts` so the
// factory declares no schema of its own. The 42 the endpoints attach are
// exported; the helpers they are composed from stay module-private.
export const SunoExtendRequestSchema = z.object({
  defaultParamFlag: z.boolean(),
  audioId: z.string().min(1),
  prompt: z.string().min(1),
  model: z
    .enum(["V3_5", "V4", "V4_5", "V4_5PLUS", "V4_5ALL", "V5", "V5_5"])
    .or(SunoModelAliasSchema),
  callBackUrl: z.string().min(1),
  style: z.string().optional(),
  title: z.string().optional(),
  continueAt: z.number().optional(),
  negativeTags: z.string().optional(),
  vocalGender: z.enum(["m", "f"]).optional(),
  styleWeight: z.number().min(0).max(1).optional(),
  weirdnessConstraint: z.number().min(0).max(1).optional(),
  audioWeight: z.number().min(0).max(1).optional(),
  personaId: z.string().optional(),
});

export const SunoWavRequestSchema = z.object({
  taskId: z.string().min(1),
  audioId: z.string().min(1),
  callBackUrl: z.string().min(1),
});

export const SunoWavRecordInfoRequestSchema = z
  .object({
    taskId: z.string().min(1),
  })
  .passthrough();

const SunoWavTaskStatusSchema = z.enum([
  "PENDING",
  "SUCCESS",
  "CREATE_TASK_FAILED",
  "GENERATE_WAV_FAILED",
  "CALLBACK_EXCEPTION",
]);

const SunoWavRecordInfoDataSchema = z
  .object({
    taskId: z.string(),
    musicId: z.string(),
    callbackUrl: z.string(),
    musicIndex: z.number().int(),
    completeTime: z.string().nullable().optional(),
    response: z
      .object({
        audioWavUrl: z.string(),
      })
      .passthrough()
      .nullable()
      .optional(),
    successFlag: SunoWavTaskStatusSchema,
    createTime: z.string(),
    errorCode: z.number().int().nullable(),
    errorMessage: z.string().nullable(),
  })
  .passthrough();

export const SunoWavRecordInfoResponseSchema = z
  .object({
    code: z.number().int(),
    msg: z.string().optional(),
    data: SunoWavRecordInfoDataSchema.nullable().optional(),
  })
  .passthrough();

export const SunoVocalRemovalRequestSchema = z.object({
  taskId: z.string().min(1),
  audioId: z.string().min(1),
  callBackUrl: z.string().min(1),
  type: z.enum(["separate_vocal", "split_stem"]).optional(),
});

export const SunoVocalRemovalRecordInfoRequestSchema = z
  .object({
    taskId: z.string().min(1),
  })
  .passthrough();

const SunoVocalRemovalTaskStatusSchema = z.enum([
  "PENDING",
  "SUCCESS",
  "CREATE_TASK_FAILED",
  "GENERATE_AUDIO_FAILED",
  "CALLBACK_EXCEPTION",
]);

const SunoVocalRemovalOriginDataItemSchema = z
  .object({
    duration: z.number().optional(),
    audio_url: z.string().optional(),
    stem_type_group_name: z.string().optional(),
    id: z.string().optional(),
  })
  .passthrough();

const SunoVocalRemovalRecordInfoResultSchema = z
  .object({
    id: z.string().nullable().optional(),
    originUrl: z.string().nullable().optional(),
    originData: z.array(SunoVocalRemovalOriginDataItemSchema).optional(),
    instrumentalUrl: z.string().nullable().optional(),
    vocalUrl: z.string().nullable().optional(),
    backingVocalsUrl: z.string().nullable().optional(),
    drumsUrl: z.string().nullable().optional(),
    bassUrl: z.string().nullable().optional(),
    guitarUrl: z.string().nullable().optional(),
    pianoUrl: z.string().nullable().optional(),
    keyboardUrl: z.string().nullable().optional(),
    percussionUrl: z.string().nullable().optional(),
    stringsUrl: z.string().nullable().optional(),
    synthUrl: z.string().nullable().optional(),
    fxUrl: z.string().nullable().optional(),
    brassUrl: z.string().nullable().optional(),
    woodwindsUrl: z.string().nullable().optional(),
  })
  .passthrough();

const SunoVocalRemovalRecordInfoDataSchema = z
  .object({
    taskId: z.string(),
    musicId: z.string().optional(),
    callbackUrl: z.string().optional(),
    musicIndex: z.number().int().optional(),
    // Upstream examples send epoch millis; docs also mention date-time strings.
    completeTime: z.union([z.string(), z.number()]).nullable().optional(),
    response: SunoVocalRemovalRecordInfoResultSchema.nullable().optional(),
    successFlag: SunoVocalRemovalTaskStatusSchema.optional(),
    createTime: z.union([z.string(), z.number()]).optional(),
    errorCode: z.number().nullable().optional(),
    errorMessage: z.string().nullable().optional(),
  })
  .passthrough();

export const SunoVocalRemovalRecordInfoResponseSchema = z
  .object({
    code: z.number().int(),
    msg: z.string().optional(),
    data: SunoVocalRemovalRecordInfoDataSchema.nullable().optional(),
  })
  .passthrough();

export const SunoVoiceRecordInfoRequestSchema = z
  .object({
    taskId: z.string().min(1),
  })
  .passthrough();

const SunoVoiceTaskStatusSchema = z.enum([
  "wait_processing",
  "processing_validate",
  "processing_validate_fail",
  "wait_validating",
  "success",
  "fail",
]);

const SunoVoiceRecordInfoDataSchema = z
  .object({
    taskId: z.string(),
    voiceId: z.string(),
    status: SunoVoiceTaskStatusSchema,
    errorCode: z.number().int().nullable(),
    errorMessage: z.string().nullable(),
  })
  .passthrough();

export const SunoVoiceRecordInfoResponseSchema = z
  .object({
    code: z.number().int(),
    msg: z.string().optional(),
    data: SunoVoiceRecordInfoDataSchema.nullable().optional(),
  })
  .passthrough();

export const SunoVoiceValidateInfoRequestSchema = z
  .object({
    taskId: z.string().min(1),
  })
  .passthrough();

const SunoVoiceValidateInfoDataSchema = z
  .object({
    taskId: z.string(),
    validateInfo: z.string(),
    status: SunoVoiceTaskStatusSchema,
    errorCode: z.number().int().nullable(),
    errorMessage: z.string().nullable(),
  })
  .passthrough();

export const SunoVoiceValidateInfoResponseSchema = z
  .object({
    code: z.number().int(),
    msg: z.string().optional(),
    data: SunoVoiceValidateInfoDataSchema.nullable().optional(),
  })
  .passthrough();

const SunoVoiceSingerSkillLevelSchema = z.enum([
  "beginner",
  "intermediate",
  "advanced",
  "professional",
]);

export const SunoVoiceGenerateRequestSchema = z
  .object({
    taskId: z.string().min(1),
    verifyUrl: z.string().min(1),
    voiceName: z.string().optional(),
    description: z.string().optional(),
    style: z.string().optional(),
    callBackUrl: z.string().optional(),
    singerSkillLevel: SunoVoiceSingerSkillLevelSchema.optional(),
  })
  .passthrough();

export const SunoVoiceValidateRequestSchema = z
  .object({
    voiceUrl: z.string().min(1),
    vocalStartS: z.number().int(),
    vocalEndS: z.number().int(),
    language: z.string().optional(),
    callBackUrl: z.string().optional(),
  })
  .passthrough();

const SunoVoiceValidateDataSchema = z
  .object({
    taskId: z.string(),
  })
  .passthrough();

export const SunoVoiceValidateResponseSchema = z
  .object({
    code: z.number().int(),
    msg: z.string().optional(),
    data: SunoVoiceValidateDataSchema.nullable().optional(),
  })
  .passthrough();

// `calBackUrl` is upstream-documented with ONE l (not callBackUrl).
// Intentional — see SunoVoiceRegenerateRequest and operator ruling ac-7eu6oi.
export const SunoVoiceRegenerateRequestSchema = z
  .object({
    taskId: z.string().min(1),
    calBackUrl: z.string().min(1),
  })
  .passthrough();

const SunoVoiceRegenerateDataSchema = z
  .object({
    taskId: z.string(),
  })
  .passthrough();

export const SunoVoiceRegenerateResponseSchema = z
  .object({
    code: z.number().int(),
    msg: z.string().optional(),
    data: SunoVoiceRegenerateDataSchema.nullable().optional(),
  })
  .passthrough();

// `task_id` is upstream-documented snake_case (not taskId). Intentional —
// see SunoVoiceCheckVoiceRequest and operator ruling ac-7eu6oi.
export const SunoVoiceCheckVoiceRequestSchema = z
  .object({
    task_id: z.string().min(1),
  })
  .passthrough();

const SunoVoiceCheckVoiceDataSchema = z
  .object({
    isAvailable: z.boolean(),
  })
  .passthrough();

export const SunoVoiceCheckVoiceResponseSchema = z
  .object({
    code: z.number().int(),
    msg: z.string().optional(),
    data: SunoVoiceCheckVoiceDataSchema.nullable().optional(),
  })
  .passthrough();

export const SunoGeneratePersonaRequestSchema = z
  .object({
    taskId: z.string().min(1),
    audioId: z.string().min(1),
    name: z.string().min(1),
    description: z.string().min(1),
    vocalStart: z.number().min(0).optional(),
    vocalEnd: z.number().min(0).optional(),
    style: z.string().optional(),
  })
  .passthrough();

const SunoGeneratePersonaDataSchema = z
  .object({
    personaId: z.string().optional(),
    name: z.string().optional(),
    description: z.string().optional(),
  })
  .passthrough();

export const SunoGeneratePersonaResponseSchema = z
  .object({
    code: z.number().int(),
    msg: z.string().optional(),
    data: SunoGeneratePersonaDataSchema.nullable().optional(),
  })
  .passthrough();

export const SunoGetTimestampedLyricsRequestSchema = z
  .object({
    taskId: z.string().min(1),
    audioId: z.string().min(1),
  })
  .passthrough();

const SunoAlignedWordSchema = z
  .object({
    word: z.string().optional(),
    success: z.boolean().optional(),
    startS: z.number().optional(),
    endS: z.number().optional(),
    palign: z.number().int().optional(),
  })
  .passthrough();

const SunoGetTimestampedLyricsDataSchema = z
  .object({
    alignedWords: z.array(SunoAlignedWordSchema).optional(),
    waveformData: z.array(z.number()).optional(),
    hootCer: z.number().optional(),
    isStreamed: z.boolean().optional(),
  })
  .passthrough();

export const SunoGetTimestampedLyricsResponseSchema = z
  .object({
    code: z.number().int(),
    msg: z.string().optional(),
    data: SunoGetTimestampedLyricsDataSchema.nullable().optional(),
  })
  .passthrough();

export const SunoCoverGenerateRequestSchema = z
  .object({
    taskId: z.string().min(1),
    callBackUrl: z.string().min(1),
  })
  .passthrough();

export const SunoCoverRecordInfoRequestSchema = z
  .object({
    taskId: z.string().min(1),
  })
  .passthrough();

const SunoCoverRecordInfoResultSchema = z
  .object({
    images: z.array(z.string()).optional(),
  })
  .passthrough();

const SunoCoverRecordInfoDataSchema = z
  .object({
    taskId: z.string(),
    parentTaskId: z.string().optional(),
    callbackUrl: z.string().optional(),
    completeTime: z.string().nullable().optional(),
    response: SunoCoverRecordInfoResultSchema.nullable().optional(),
    successFlag: z.number().int().optional(),
    createTime: z.string().optional(),
    errorCode: z.number().int().nullable().optional(),
    errorMessage: z.string().nullable().optional(),
  })
  .passthrough();

export const SunoCoverRecordInfoResponseSchema = z
  .object({
    code: z.number().int(),
    msg: z.string().optional(),
    data: SunoCoverRecordInfoDataSchema.nullable().optional(),
  })
  .passthrough();

export const SunoRecoveryRecordInfoRequestSchema = z
  .object({ task_id: z.string().min(1) })
  .passthrough();

export const SunoRecoveryRecordInfoResponseSchema = z
  .object({
    code: z.number().int(),
    msg: z.string().optional(),
    data: z.array(z.object({}).passthrough()).nullable().optional(),
  })
  .passthrough();

export const SunoRecoveryRequestSchema = z.object({
  task_id: z.string().min(1),
  call_back_url: z.string().optional(),
});

export const SunoMp4RequestSchema = z.object({
  taskId: z.string().min(1),
  audioId: z.string().min(1),
  callBackUrl: z.string().min(1),
  author: z.string().max(50).optional(),
  domainName: z.string().max(50).optional(),
});

export const SunoMp4RecordInfoRequestSchema = z.object({
  taskId: z.string().min(1),
});

const SunoMp4TaskStatusSchema = z.enum([
  "PENDING",
  "SUCCESS",
  "CREATE_TASK_FAILED",
  "GENERATE_MP4_FAILED",
]);

const SunoMp4RecordInfoResultSchema = z
  .object({
    videoUrl: z.string().optional(),
  })
  .passthrough();

const SunoMp4RecordInfoDataSchema = z
  .object({
    taskId: z.string(),
    musicId: z.string(),
    callbackUrl: z.string(),
    musicIndex: z.number().int(),
    completeTime: z.string().nullable().optional(),
    response: SunoMp4RecordInfoResultSchema.nullable().optional(),
    successFlag: SunoMp4TaskStatusSchema,
    createTime: z.string(),
    errorCode: z.number().int().nullable().optional(),
    errorMessage: z.string().nullable().optional(),
  })
  .passthrough();

export const SunoMp4RecordInfoResponseSchema = z.object({
  code: z.number().int(),
  msg: z.string().optional(),
  data: SunoMp4RecordInfoDataSchema.nullable().optional(),
});

export const SunoLyricsRequestSchema = z.object({
  prompt: z.string().min(1).max(200),
  callBackUrl: z.string().min(1),
});

export const SunoLyricsRecordInfoRequestSchema = z.object({
  taskId: z.string().min(1),
});

const SunoLyricsTaskStatusSchema = z.enum([
  "PENDING",
  "SUCCESS",
  "CREATE_TASK_FAILED",
  "GENERATE_LYRICS_FAILED",
  "CALLBACK_EXCEPTION",
  "SENSITIVE_WORD_ERROR",
]);

const SunoLyricsVariationSchema = z
  .object({
    text: z.string(),
    title: z.string(),
    status: z.string().optional(),
    errorMessage: z.string().optional(),
  })
  .passthrough();

export const SunoLyricsRecordInfoResponseSchema = z.object({
  code: z.number().int(),
  msg: z.string().optional(),
  data: z
    .object({
      taskId: z.string(),
      param: z.string().optional(),
      response: z
        .object({
          taskId: z.string().optional(),
          data: z.array(SunoLyricsVariationSchema).optional(),
        })
        .passthrough()
        .nullable()
        .optional(),
      status: SunoLyricsTaskStatusSchema.optional(),
      errorCode: z.number().int().nullable().optional(),
      errorMessage: z.string().nullable().optional(),
    })
    .passthrough()
    .nullable()
    .optional(),
});

export const SunoBoostStyleRequestSchema = z.object({
  content: z.string().min(1),
});

export const SunoUploadCoverRequestSchema = z.object({
  uploadUrl: z.string().min(1),
  prompt: z.string().min(1),
  customMode: z.boolean(),
  instrumental: z.boolean(),
  model: z
    .enum(["V3_5", "V4", "V4_5", "V4_5PLUS", "V4_5ALL", "V5", "V5_5"])
    .or(SunoModelAliasSchema),
  callBackUrl: z.string().min(1),
  style: z.string().optional(),
  title: z.string().optional(),
  negativeTags: z.string().optional(),
  vocalGender: z.enum(["m", "f"]).optional(),
  styleWeight: z.number().min(0).max(1).optional(),
  weirdnessConstraint: z.number().min(0).max(1).optional(),
  audioWeight: z.number().min(0).max(1).optional(),
  personaId: z.string().optional(),
});

export const SunoUploadExtendRequestSchema = z.object({
  uploadUrl: z.string().min(1),
  defaultParamFlag: z.boolean(),
  instrumental: z.boolean(),
  continueAt: z.number(),
  model: z
    .enum(["V3_5", "V4", "V4_5", "V4_5PLUS", "V4_5ALL", "V5", "V5_5"])
    .or(SunoModelAliasSchema),
  callBackUrl: z.string().min(1),
  prompt: z.string().optional(),
  style: z.string().optional(),
  title: z.string().optional(),
  negativeTags: z.string().optional(),
  vocalGender: z.enum(["m", "f"]).optional(),
  styleWeight: z.number().min(0).max(1).optional(),
  weirdnessConstraint: z.number().min(0).max(1).optional(),
  audioWeight: z.number().min(0).max(1).optional(),
  personaId: z.string().optional(),
});

export const SunoMidiRequestSchema = z.object({
  taskId: z.string().min(1),
  callBackUrl: z.string().min(1),
  audioId: z.string().optional(),
});

export const SunoMidiRecordInfoRequestSchema = z.object({
  taskId: z.string().min(1),
});

const SunoMidiSuccessFlagSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
]);

const SunoMidiNoteSchema = z
  .object({
    pitch: z.number(),
    start: z.number(),
    end: z.number(),
    velocity: z.number(),
  })
  .passthrough();

const SunoMidiInstrumentSchema = z
  .object({
    name: z.string(),
    notes: z.array(SunoMidiNoteSchema),
  })
  .passthrough();

const SunoMidiDataSchema = z
  .object({
    state: z.string().optional(),
    instruments: z.array(SunoMidiInstrumentSchema).optional(),
  })
  .passthrough();

export const SunoMidiRecordInfoResponseSchema = z
  .object({
    code: z.number().int(),
    msg: z.string().optional(),
    data: z
      .object({
        taskId: z.string(),
        successFlag: SunoMidiSuccessFlagSchema,
        recordTaskId: z.number().int().optional(),
        audioId: z.string().optional(),
        callbackUrl: z.string().optional(),
        createTime: z.number().int().optional(),
        completeTime: z.number().int().nullable().optional(),
        errorCode: z
          .union([z.string(), z.number().int()])
          .nullable()
          .optional(),
        errorMessage: z.string().nullable().optional(),
        midiData: SunoMidiDataSchema.nullable().optional(),
      })
      .passthrough()
      .nullable()
      .optional(),
  })
  .passthrough();

export const SunoMashupRequestSchema = z.object({
  uploadUrlList: z.tuple([z.string().min(1), z.string().min(1)]),
  customMode: z.boolean(),
  model: z
    .enum(["V4", "V4_5", "V4_5PLUS", "V4_5ALL", "V5", "V5_5"])
    .or(SunoModelAliasSchema),
  callBackUrl: z.string().min(1),
  prompt: z.string().optional(),
  style: z.string().optional(),
  title: z.string().optional(),
  instrumental: z.boolean().optional(),
  vocalGender: z.enum(["m", "f"]).optional(),
  styleWeight: z.number().min(0).max(1).optional(),
  weirdnessConstraint: z.number().min(0).max(1).optional(),
  audioWeight: z.number().min(0).max(1).optional(),
});

export const SunoReplaceSectionRequestSchema = z.object({
  taskId: z.string().min(1),
  audioId: z.string().min(1),
  prompt: z.string().min(1),
  tags: z.string().min(1),
  title: z.string().min(1),
  infillStartS: z.number().min(0),
  infillEndS: z.number().min(0),
  negativeTags: z.string().optional(),
  fullLyrics: z.string().optional(),
  callBackUrl: z.string().optional(),
});

export const SunoSoundsRequestSchema = z.object({
  prompt: z.string().min(1),
  model: z.enum(["V5", "V5_5"]).or(SunoModelAliasSchema),
  soundLoop: z.boolean().optional(),
  soundTempo: z.number().min(1).max(300).optional(),
  soundKey: z
    .enum([
      "Cm",
      "C#m",
      "Dm",
      "D#m",
      "Em",
      "Fm",
      "F#m",
      "Gm",
      "G#m",
      "Am",
      "A#m",
      "Bm",
      "C",
      "C#",
      "D",
      "D#",
      "E",
      "F",
      "F#",
      "G",
      "G#",
      "A",
      "A#",
      "B",
    ])
    .optional(),
  grabLyrics: z.boolean().optional(),
  callBackUrl: z.string().optional(),
});

export const SunoAddInstrumentalRequestSchema = z.object({
  uploadUrl: z.string().min(1),
  title: z.string().min(1),
  tags: z.string().min(1),
  callBackUrl: z.string().min(1),
  model: z
    .enum(["V3_5", "V4", "V4_5", "V4_5PLUS", "V4_5ALL", "V5", "V5_5"])
    .or(SunoModelAliasSchema),
  negativeTags: z.string().optional(),
  vocalGender: z.enum(["m", "f"]).optional(),
  styleWeight: z.number().min(0).max(1).optional(),
  weirdnessConstraint: z.number().min(0).max(1).optional(),
  audioWeight: z.number().min(0).max(1).optional(),
});

export const SunoAddVocalsRequestSchema = z.object({
  uploadUrl: z.string().min(1),
  prompt: z.string().min(1),
  title: z.string().min(1),
  style: z.string().min(1),
  negativeTags: z.string().min(1),
  callBackUrl: z.string().min(1),
  model: z
    .enum(["V3_5", "V4", "V4_5", "V4_5PLUS", "V4_5ALL", "V5", "V5_5"])
    .or(SunoModelAliasSchema),
  vocalGender: z.enum(["m", "f"]).optional(),
  styleWeight: z.number().min(0).max(1).optional(),
  weirdnessConstraint: z.number().min(0).max(1).optional(),
  audioWeight: z.number().min(0).max(1).optional(),
});

// ---------------------------------------------------------------------------
// Sub-provider schemas: Chat (GPT-5.5 / GPT-5.2 via Kie)
// ---------------------------------------------------------------------------

export const KieChatContentPartSchema = z.object({
  type: z.enum(["text", "image_url"]),
  text: z.string().optional(),
  image_url: z.object({ url: z.string() }).optional(),
});

export const KieChatMessageSchema = z.object({
  role: z.enum(["user", "assistant", "system"]),
  content: z.union([z.string(), z.array(KieChatContentPartSchema)]),
});

export const KieChatRequestSchema = z.object({
  model: z.string(),
  messages: z.array(KieChatMessageSchema),
  temperature: z.number().min(0).max(2).optional(),
  max_tokens: z.number().int().positive().optional(),
  stream: z.boolean().optional(),
  response_format: z
    .object({
      type: z.enum(["text", "json_object", "json_schema"]),
      json_schema: z.record(z.string(), z.unknown()).optional(),
    })
    .optional(),
});

export type KieChatContentPart = z.infer<typeof KieChatContentPartSchema>;
export type KieChatMessage = z.infer<typeof KieChatMessageSchema>;
export type KieChatRequest = z.input<typeof KieChatRequestSchema>;
export type KieChatRequestInput = KieChatRequest;
export type KieChatParsedRequest = z.output<typeof KieChatRequestSchema>;

// ---------------------------------------------------------------------------
// Sub-provider schemas: Responses (GPT-5.5 via Kie)
// ---------------------------------------------------------------------------

// kie exposes new OpenAI GPT point releases behind the Responses endpoint
// before this package's enum catches up, so the enum below is unioned with an
// alias escape hatch. The grammar is `gpt-` then a version whose parts are
// joined by `-` or `.`, then optional lowercase variant segments, e.g.
// gpt-5-5, gpt-6, gpt-5-5-mini. An unnarrowed string hatch would accept the
// spelled-out `gpt-five`, the truncated `gpt-`, and even a Grok id on an
// OpenAI-only field; anything that is not a versioned GPT id must be added to
// the enum explicitly.
const KieOpenAiModelAliasSchema = z
  .string()
  .regex(
    /^gpt-\d+(?:[-.]\d+)*(?:-[a-z0-9]+)*$/,
    "Expected a listed model or a versioned GPT alias (e.g. gpt-5-5-mini)"
  );

// Live probe 2026-08-28: `POST /codex/v1/responses` serves gpt-5-4,
// gpt-5-6-luna, gpt-5-6-sol and gpt-5-6-terra, while `/api/v1/responses`
// answers `422 "The model is not supported"` for every one of them — the two
// Responses surfaces carry disjoint model vocabularies, and the `-codex` ids
// belong to the sibling below, not to the path spelled `codex`. All four
// already match the alias grammar above, so enumerating them buys agent
// autocomplete in `apicity describe`, not acceptance. Exported because that
// distinction is unobservable through safeParse: a success cannot say which
// branch matched, so only membership in this array pins the enum entries.
//
// The GPT-6 ids come from kie's docs, each page documenting this same path
// with a one-id `model` enum: https://docs.kie.ai/market/chat/gpt-6-astra,
// https://docs.kie.ai/market/chat/gpt-6-luna,
// https://docs.kie.ai/market/chat/gpt-6-sol,
// https://docs.kie.ai/market/chat/gpt-6-1-sol (read 2026-10-22), and
// https://docs.kie.ai/market/chat/gpt-6-3-astra (read 2026-12-13). Requests
// send `gpt-6-1-sol` / `gpt-6-3-astra`; responses report the dotted
// `gpt-6.1-sol` / `gpt-6.3-astra`. gpt-6-astra, gpt-6-1-sol and gpt-6-3-astra
// are backed by recorded completed responses (kie/gpt-6-astra-responses,
// recorded 2026-09-27; kie/gpt-6-1-sol-responses, recorded 2026-10-22;
// kie/gpt-6-3-astra-responses, recorded 2026-12-13). gpt-6-luna and gpt-6-sol
// rest on those docs pages and the kie.ai/gpt-6-sol-and-luna product page
// alone; neither was called live. All five match the alias grammar too, so
// listing them adds autocomplete only.
export const KIE_RESPONSES_MODELS = [
  "gpt-5-4",
  "gpt-5-5",
  "gpt-5-6-luna",
  "gpt-5-6-sol",
  "gpt-5-6-terra",
  "gpt-6-astra",
  "gpt-6-luna",
  "gpt-6-sol",
  "gpt-6-1-sol",
  "gpt-6-3-astra",
] as const;

export const KieResponsesModelSchema = z
  .enum(KIE_RESPONSES_MODELS)
  .or(KieOpenAiModelAliasSchema);

export const KieResponsesReasoningEffortSchema = z.enum([
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
]);

export const KieResponsesMessageRoleSchema = z.enum([
  "user",
  "assistant",
  "system",
  "developer",
  "tool",
]);

export const KieResponsesInputTextSchema = z.object({
  type: z.literal("input_text"),
  text: z.string().min(1),
});

export const KieResponsesInputImageSchema = z.object({
  type: z.literal("input_image"),
  image_url: z.string().url(),
});

export const KieResponsesInputFileSchema = z.object({
  type: z.literal("input_file"),
  file_url: z.string().url(),
});

export const KieResponsesInputContentSchema = z.discriminatedUnion("type", [
  KieResponsesInputTextSchema,
  KieResponsesInputImageSchema,
  KieResponsesInputFileSchema,
]);

export const KieResponsesInputMessageSchema = z.object({
  role: KieResponsesMessageRoleSchema,
  content: z.array(KieResponsesInputContentSchema).min(1),
});

export const KieResponsesReasoningSchema = z.object({
  effort: KieResponsesReasoningEffortSchema.default("low").optional(),
});

export const KieResponsesWebSearchToolSchema = z.object({
  type: z.literal("web_search"),
});

export const KieResponsesFunctionToolSchema = z.object({
  type: z.literal("function"),
  name: z.string().min(1),
  description: z.string().min(1),
  parameters: z.record(z.string(), z.unknown()),
});

export const KieResponsesToolSchema = z.discriminatedUnion("type", [
  KieResponsesWebSearchToolSchema,
  KieResponsesFunctionToolSchema,
]);

export const KieResponsesToolsSchema = z
  .array(KieResponsesToolSchema)
  .superRefine((tools, ctx) => {
    const hasWebSearch = tools.some((tool) => tool.type === "web_search");
    const hasFunction = tools.some((tool) => tool.type === "function");
    if (hasWebSearch && hasFunction) {
      ctx.addIssue({
        code: "custom",
        message:
          "web_search and function tools are mutually exclusive for Kie responses",
      });
    }
  });

export const KieResponsesRequestSchema = z.object({
  model: KieResponsesModelSchema,
  stream: z.boolean().default(false).optional(),
  input: z.union([
    z.string().min(1),
    z.array(KieResponsesInputMessageSchema).min(1),
  ]),
  reasoning: KieResponsesReasoningSchema.optional(),
  tools: KieResponsesToolsSchema.optional(),
  tool_choice: z.string().optional(),
});

// Literal ids + hatch rather than `z.infer` — see FluxKontextModel above.
export type KieResponsesModel =
  | (typeof KIE_RESPONSES_MODELS)[number]
  | (string & {});
export type KieResponsesReasoningEffort = z.infer<
  typeof KieResponsesReasoningEffortSchema
>;
export type KieResponsesMessageRole = z.infer<
  typeof KieResponsesMessageRoleSchema
>;
export type KieResponsesInputText = z.infer<typeof KieResponsesInputTextSchema>;
export type KieResponsesInputImage = z.infer<
  typeof KieResponsesInputImageSchema
>;
export type KieResponsesInputFile = z.infer<typeof KieResponsesInputFileSchema>;
export type KieResponsesInputContent = z.infer<
  typeof KieResponsesInputContentSchema
>;
export type KieResponsesInputMessage = z.infer<
  typeof KieResponsesInputMessageSchema
>;
export type KieResponsesReasoning = z.infer<typeof KieResponsesReasoningSchema>;
export type KieResponsesWebSearchTool = z.infer<
  typeof KieResponsesWebSearchToolSchema
>;
export type KieResponsesFunctionTool = z.infer<
  typeof KieResponsesFunctionToolSchema
>;
export type KieResponsesTool = z.infer<typeof KieResponsesToolSchema>;
export type KieResponsesRequest = z.input<typeof KieResponsesRequestSchema>;
export type KieResponsesParsedRequest = z.output<
  typeof KieResponsesRequestSchema
>;

// Grok 4.5 shares the Kie Responses request contract, differing only by model.
// Reuse the codex input/message/reasoning/tools sub-schemas so the mixed
// web_search + function rejection (KieResponsesToolsSchema) behaves identically.
//
// xAI ships new Grok point releases on its own cadence, so the enum below gets
// the same treatment as its GPT sibling. The grammar is `grok-` then a version
// whose parts are joined by `-` or `.`, then optional lowercase variant
// segments, e.g. grok-4-5, grok-5, grok-4-5-fast. This is a separate alias
// from KieOpenAiModelAliasSchema on purpose: sharing one would make `gpt-5-5`
// a valid Grok model. Anything that is not a versioned Grok id must be added
// to the enum explicitly.
const KieGrokModelAliasSchema = z
  .string()
  .regex(
    /^grok-\d+(?:[-.]\d+)*(?:-[a-z0-9]+)*$/,
    "Expected a listed model or a versioned Grok alias (e.g. grok-4-5-fast)"
  );

// grok-4-7 comes from https://docs.kie.ai/market/grok/grok-4-7 as read on
// 2026-09-28: same `/grok/v1/responses` path, one-id model enum, and a
// reasoning.effort ladder that already fits KieResponsesReasoningSchema.
const KIE_GROK_RESPONSES_MODELS = ["grok-4-5", "grok-4-6", "grok-4-7"] as const;

export const KieGrokResponsesModelSchema = z
  .enum(KIE_GROK_RESPONSES_MODELS)
  .or(KieGrokModelAliasSchema);

export const KieGrokResponsesRequestSchema = z.object({
  model: KieGrokResponsesModelSchema,
  stream: z.boolean().default(false).optional(),
  input: z.union([
    z.string().min(1),
    z.array(KieResponsesInputMessageSchema).min(1),
  ]),
  reasoning: KieResponsesReasoningSchema.optional(),
  tools: KieResponsesToolsSchema.optional(),
  tool_choice: z.string().optional(),
});

// Literal ids + hatch rather than `z.infer` — see FluxKontextModel above.
export type KieGrokResponsesModel =
  | (typeof KIE_GROK_RESPONSES_MODELS)[number]
  | (string & {});
export type KieGrokResponsesRequest = z.input<
  typeof KieGrokResponsesRequestSchema
>;

// Grok Build's `POST /xai/v1/responses` (https://docs.kie.ai/ai-agent/grok-build)
// is a different URL from `/grok/v1/responses`, so it has its own model set:
// exactly the ids `GET /xai/v1/models` returned in the recording
// kie/xai-models (recorded 2026-09-30), in listing order. The docs say the id KIE
// reads is the listing id (`grok-4-6`) and that Grok Build's bundled dotted
// spelling (`grok-4.6`) is rejected, so this alias is hyphen-only, unlike
// KieGrokModelAliasSchema, which admits `grok-4.6` on the `/grok` path. A
// listed id outside the grammar (for example a `grok-code-*` id) parses
// through the enum only; the alias is not loosened to admit it.
const KieXaiModelAliasSchema = z
  .string()
  .regex(
    /^grok-\d+(?:-\d+)*(?:-[a-z0-9]+)*$/,
    "Expected a listed model or a versioned Grok alias (e.g. grok-4-6)"
  );

export const KIE_XAI_RESPONSES_MODELS = [
  "grok-4-7",
  "grok-4-6",
  "grok-4-5",
  "grok-4-3",
] as const;

export const KieXaiResponsesModelSchema = z
  .enum(KIE_XAI_RESPONSES_MODELS)
  .or(KieXaiModelAliasSchema);

// Same request contract as the Grok and Codex Responses siblings, reusing
// their sub-schemas so the mixed web_search + function rejection
// (KieResponsesToolsSchema) behaves identically.
export const KieXaiResponsesRequestSchema = z.object({
  model: KieXaiResponsesModelSchema,
  stream: z.boolean().default(false).optional(),
  input: z.union([
    z.string().min(1),
    z.array(KieResponsesInputMessageSchema).min(1),
  ]),
  reasoning: KieResponsesReasoningSchema.optional(),
  tools: KieResponsesToolsSchema.optional(),
  tool_choice: z.string().optional(),
});

// Literal ids + hatch rather than `z.infer` — see FluxKontextModel above.
export type KieXaiResponsesModel =
  | (typeof KIE_XAI_RESPONSES_MODELS)[number]
  | (string & {});
export type KieXaiResponsesRequest = z.input<
  typeof KieXaiResponsesRequestSchema
>;

// Unified GPT Codex Responses (`POST /api/v1/responses`). Distinct from the
// codex-path sibling at `/codex/v1/responses` (gpt-5-5 family) — same request
// contract, different model family. Docs list five `*-codex` ids; the alias
// hatch accepts future versioned codex ids such as `gpt-5.5-codex` without a
// schema bump. Sharing KieOpenAiModelAliasSchema would also accept `gpt-5-5`
// (the wrong surface), so this grammar requires the `-codex` suffix.
const KieApiCodexModelAliasSchema = z
  .string()
  .regex(
    /^gpt-\d+(?:\.\d+)*-codex(?:-[a-z0-9]+)*$/,
    "Expected a listed model or a versioned GPT Codex alias (e.g. gpt-5.5-codex)"
  );

const KIE_API_RESPONSES_MODELS = [
  "gpt-5-codex",
  "gpt-5.1-codex",
  "gpt-5.2-codex",
  "gpt-5.3-codex",
  "gpt-5.4-codex",
] as const;

export const KieApiResponsesModelSchema = z
  .enum(KIE_API_RESPONSES_MODELS)
  .or(KieApiCodexModelAliasSchema);

// Reuse the codex/grok input/message/reasoning/tools sub-schemas so the mixed
// web_search + function rejection (KieResponsesToolsSchema) behaves identically.
export const KieApiResponsesRequestSchema = z.object({
  model: KieApiResponsesModelSchema,
  stream: z.boolean().default(false).optional(),
  input: z.union([
    z.string().min(1),
    z.array(KieResponsesInputMessageSchema).min(1),
  ]),
  reasoning: KieResponsesReasoningSchema.optional(),
  tools: KieResponsesToolsSchema.optional(),
  tool_choice: z.string().optional(),
});

// Literal ids + hatch rather than `z.infer` — see FluxKontextModel above.
export type KieApiResponsesModel =
  | (typeof KIE_API_RESPONSES_MODELS)[number]
  | (string & {});
export type KieApiResponsesRequest = z.input<
  typeof KieApiResponsesRequestSchema
>;

// Unified OpenAI-compatible Responses (`POST /openai/v1/responses`). Kie
// fronts several chat families on this one path: Kimi K3
// (https://docs.kie.ai/market/kimi/kimi-k3) and DeepSeek V4.1 Flash
// (https://docs.kie.ai/market/deepseek-v4-1-flash), each documented with a
// one-id `model` enum as read on 2026-09-28, and the models Codex CLI runs on
// (https://docs.kie.ai/ai-agent/codex-cli), whose only authoritative list is
// `GET /openai/v1/models`. The enum is the two documented ids followed by
// every other id that listing returned in the recording kie/openai-models
// (recorded 2026-09-30), in listing order. The alias joins the Kimi, DeepSeek
// and GPT id bodies at one alternation, so the describe JSON Schema stays the
// flat enum + pattern pair the triage harness pins; it still rejects the
// spelled-out `gpt-five`, the truncated `gpt-` and any Grok id. Anything
// outside these three grammars must be added to the enum.
const KieOpenAiResponsesModelAliasSchema = z
  .string()
  .regex(
    /^(?:kimi-k\d+|deepseek-v\d+|gpt-\d+)(?:[-.]\d+)*(?:-[a-z0-9]+)*$/,
    "Expected a listed model or a versioned Kimi/DeepSeek/GPT alias (e.g. kimi-k4, deepseek-v4-1 or gpt-6)"
  );

const KIE_OPENAI_RESPONSES_MODELS = [
  "kimi-k3",
  "deepseek-v4-1-flash",
  "gpt-6.1-sol",
  "gpt-6-astra",
  "gpt-6-sol",
  "gpt-6-luna",
  "gpt-5.6-sol",
  "gpt-5.6-terra",
  "gpt-5.6-luna",
  "gpt-5.5",
  "gpt-5.4",
] as const;

export const KieOpenAiResponsesModelSchema = z
  .enum(KIE_OPENAI_RESPONSES_MODELS)
  .or(KieOpenAiResponsesModelAliasSchema);

// Kimi documents low/medium/high; DeepSeek widens the ladder with
// none/minimal (reasoning off) and xhigh/max. The endpoint serves both
// families, so the schema carries the union; a family-specific level is
// upstream's 422 to reject, not ours.
export const KieOpenAiResponsesReasoningEffortSchema = z.enum([
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
]);

// DeepSeek-only alternative to `reasoning.effort`: configure either one,
// not both (docs: "configure either one, not both").
export const KieResponsesThinkingSchema = z.object({
  type: z.enum(["enabled", "disabled", "auto"]).optional(),
});

export const KieResponsesTextFormatSchema = z.object({
  type: z.enum(["text", "json_object", "json_schema"]),
  name: z.string().optional(),
  description: z.string().optional(),
  schema: z.record(z.string(), z.unknown()).optional(),
  strict: z.boolean().optional(),
});

export const KieResponsesTextSchema = z.object({
  format: KieResponsesTextFormatSchema,
});

// Both families document function tools only: Kimi ignores built-ins such as
// web_search, DeepSeek accepts only `function`. Keep this endpoint's tools
// function-only rather than reusing KieResponsesToolsSchema, whose
// web_search arm would bless a tool this path never acts on.
export const KieOpenAiResponsesToolChoiceSchema = z.union([
  z.string(),
  z.object({
    type: z.literal("function"),
    name: z.string().min(1),
  }),
]);

export const KieOpenAiResponsesRequestSchema = z.object({
  model: KieOpenAiResponsesModelSchema,
  stream: z.boolean().default(false).optional(),
  input: z.union([
    z.string().min(1),
    z.array(KieResponsesInputMessageSchema).min(1),
  ]),
  instructions: z.string().optional(),
  reasoning: z
    .object({ effort: KieOpenAiResponsesReasoningEffortSchema.optional() })
    .optional(),
  thinking: KieResponsesThinkingSchema.optional(),
  tools: z.array(KieResponsesFunctionToolSchema).optional(),
  tool_choice: KieOpenAiResponsesToolChoiceSchema.optional(),
  text: KieResponsesTextSchema.optional(),
});

// Literal ids + hatch rather than `z.infer` — see FluxKontextModel above.
export type KieOpenAiResponsesModel =
  | (typeof KIE_OPENAI_RESPONSES_MODELS)[number]
  | (string & {});
export type KieResponsesThinking = z.infer<typeof KieResponsesThinkingSchema>;
export type KieResponsesTextFormat = z.infer<
  typeof KieResponsesTextFormatSchema
>;
export type KieResponsesText = z.infer<typeof KieResponsesTextSchema>;
export type KieOpenAiResponsesRequest = z.input<
  typeof KieOpenAiResponsesRequestSchema
>;
export type KieOpenAiResponsesParsedRequest = z.output<
  typeof KieOpenAiResponsesRequestSchema
>;

// ---------------------------------------------------------------------------
// Sub-provider schemas: Claude (via Kie)
// ---------------------------------------------------------------------------

export const KieClaudeToolInputSchemaSchema = z.object({
  type: z.string(),
  properties: z.record(z.string(), z.unknown()).optional(),
  required: z.array(z.string()).optional(),
});

export const KieClaudeToolSchema = z.object({
  name: z.string(),
  description: z.string(),
  input_schema: KieClaudeToolInputSchemaSchema,
});

export const KieClaudeContentPartSchema = z
  .object({
    type: z.string(),
    text: z.string().optional(),
  })
  .passthrough();

export const KieClaudeMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.union([z.string(), z.array(KieClaudeContentPartSchema)]),
});

// Anthropic ships new Claude releases before this package's enum catches up,
// so the enum below is unioned with an alias escape hatch. The grammar is
// `claude-`, a lowercase family name, at least one `-`-joined numeric version
// part, then optional lowercase variant segments, e.g. claude-sonnet-4-6,
// claude-haiku-4-5, claude-opus-5-0. Requiring both the family name and the
// version is the load-bearing part: an unnarrowed string hatch would accept
// the versionless `claude-sonnet`, the familyless `claude-4-6`, and `gpt-5-5`
// on a Claude-only field. Anything else must be added to the enum explicitly.
const KieClaudeModelAliasSchema = z
  .string()
  .regex(
    /^claude-[a-z]+(?:-\d+)+(?:-[a-z0-9]+)*$/,
    "Expected a listed model or a versioned Claude alias (e.g. claude-opus-5-0)"
  );

// https://docs.kie.ai/market/claude/claude-haiku-5-5 documents this path
// with a one-id enum, read 2026-10-22. The id already matches the alias
// grammar, so listing it adds autocomplete only. Backed by the recording
// kie/claude-haiku-5-5-chat-hello.
export const KieClaudeRequestSchema = z.object({
  model: z
    .enum([
      "claude-sonnet-4-6",
      "claude-haiku-4-5",
      "claude-haiku-5-5",
      "claude-opus-5",
    ])
    .or(KieClaudeModelAliasSchema),
  messages: z.array(KieClaudeMessageSchema),
  tools: z.array(KieClaudeToolSchema).optional(),
  thinkingFlag: z.boolean().optional(),
  stream: z.boolean().optional(),
});

export type KieClaudeToolInputSchema = z.infer<
  typeof KieClaudeToolInputSchemaSchema
>;
export type KieClaudeTool = z.infer<typeof KieClaudeToolSchema>;
export type KieClaudeContentPart = z.infer<typeof KieClaudeContentPartSchema>;
export type KieClaudeMessage = z.infer<typeof KieClaudeMessageSchema>;
export type KieClaudeRequest = z.input<typeof KieClaudeRequestSchema>;
export type KieClaudeRequestInput = KieClaudeRequest;
export type KieClaudeParsedRequest = z.output<typeof KieClaudeRequestSchema>;

// ---------------------------------------------------------------------------
// Coding-agent proxy: Claude Code (`https://api.kie.ai/anthropic`)
// ---------------------------------------------------------------------------

// `GET /anthropic/v1/models` pages the Anthropic way: while `has_more` is true,
// ask again with `after_id` set to the page's `last_id`
// (https://docs.kie.ai/ai-agent/claude-code). KIE documents no other query
// parameter, so Anthropic's `before_id` and `limit` stay out until a recording
// shows KIE honours them.
export const KieAnthropicModelsRequestSchema = z.object({
  after_id: z.string().min(1).optional(),
});

export type KieAnthropicModelsRequest = z.input<
  typeof KieAnthropicModelsRequestSchema
>;

// `POST /anthropic/v1/messages` serves the Anthropic Messages protocol as is
// (https://docs.kie.ai/ai-agent/claude-code). The enum is exactly the ids
// `GET /anthropic/v1/models` returned in the recording kie/anthropic-models
// (recorded 2026-09-30), in listing order: never ids from memory or from the
// general taskType=Chat catalog. KieClaudeModelAliasSchema admits a later
// versioned id without a schema bump. A listed id outside that grammar (for
// example a dated id) parses through the enum only; the alias is not loosened
// to admit it.
export const KIE_ANTHROPIC_MESSAGES_MODELS = [
  "claude-fable-5",
  "claude-opus-5-5",
  "claude-opus-5",
  "claude-sonnet-5-5",
  "claude-sonnet-5",
  "claude-opus-4-8",
  "claude-opus-4-7",
  "claude-opus-4-6",
  "claude-sonnet-4-6",
  "claude-opus-4-5",
  "claude-sonnet-4-5",
  "claude-haiku-4-5",
] as const;

export const KieAnthropicMessagesModelSchema = z
  .enum(KIE_ANTHROPIC_MESSAGES_MODELS)
  .or(KieClaudeModelAliasSchema);

export const KieAnthropicTextBlockSchema = z
  .object({ type: z.literal("text"), text: z.string() })
  .passthrough();

export const KieAnthropicToolSchema = z
  .object({
    name: z.string().min(1),
    description: z.string().optional(),
    input_schema: z.object({ type: z.string() }).passthrough(),
  })
  .passthrough();

// Anthropic adds `tool_choice` and `thinking` variants on its own cadence, so
// both stay open objects keyed by a string `type`.
export const KieAnthropicTypedObjectSchema = z
  .object({ type: z.string() })
  .passthrough();

// `output_config` as the Anthropic Messages API reference documents it
// (https://platform.claude.com/docs/en/api/messages/create) and as
// @apicity/anthropic types it: `effort` is the control that remains under
// adaptive thinking, `format` constrains the reply to a JSON schema. Both are
// optional and nullable upstream. Effort is a fixed vocabulary, not a model
// registry, so its enum stays closed. KIE forwards it: the recording
// kie/anthropic-messages-effort (claude-opus-5-5, adaptive thinking, effort
// "low") answered 200 end_turn.
export const KieAnthropicEffortSchema = z.enum([
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
]);

export const KieAnthropicJsonOutputFormatSchema = z.object({
  type: z.literal("json_schema"),
  schema: z.record(z.string(), z.unknown()),
});

export const KieAnthropicOutputConfigSchema = z.object({
  effort: KieAnthropicEffortSchema.nullable().optional(),
  format: KieAnthropicJsonOutputFormatSchema.nullable().optional(),
});

export const KieAnthropicMessagesRequestSchema = z
  .object({
    model: KieAnthropicMessagesModelSchema,
    max_tokens: z.number().int().min(1),
    messages: z.array(KieClaudeMessageSchema).min(1),
    system: z
      .union([z.string(), z.array(KieAnthropicTextBlockSchema)])
      .optional(),
    temperature: z.number().min(0).max(1).optional(),
    top_p: z.number().min(0).max(1).optional(),
    top_k: z.number().int().min(0).optional(),
    stop_sequences: z.array(z.string()).optional(),
    tools: z.array(KieAnthropicToolSchema).optional(),
    tool_choice: KieAnthropicTypedObjectSchema.optional(),
    thinking: KieAnthropicTypedObjectSchema.optional(),
    output_config: KieAnthropicOutputConfigSchema.optional(),
    metadata: z
      .object({ user_id: z.string().optional() })
      .passthrough()
      .optional(),
    // This leaf parses one JSON Message and does not stream (ac-wma4p9 OQ-3),
    // so the schema never advertises `stream: true`.
    stream: z.literal(false).optional(),
  })
  .describe(
    "Anthropic Messages request for KIE's Claude Code proxy. Latency: " +
      "this method uses the client timeout, which defaults to 30 s " +
      "(30000 ms), and KIE's agent proxy has answered it more slowly: " +
      "the slowest successful call observed took 108 s (2026-09-30). " +
      "Pass --timeout <ms>, for example --timeout 300000. It sets " +
      "createKie's timeout, which applies to every method of that " +
      "client."
  );

// Literal ids + hatch rather than `z.infer` — see FluxKontextModel above.
export type KieAnthropicMessagesModel =
  | (typeof KIE_ANTHROPIC_MESSAGES_MODELS)[number]
  | (string & {});

// ---------------------------------------------------------------------------
// Model discovery (`https://api.kie.ai/api/v1/models`, the kie-models skill)
// ---------------------------------------------------------------------------

// The task types of the recording kie/models-catalog, in first-appearance
// order, so `apicity describe` lists the vocabulary. KIE adds categories on
// its own cadence, and an unknown one only matches nothing (`total: 0`), so a
// new title-case category parses through the alias instead of failing.
export const KIE_MODEL_TASK_TYPES = [
  "Text to Video",
  "Image to Video",
  "Image Editing",
  "Text to Image",
  "Image to Image",
  "Speech to Video",
  "Text to Speech",
  "Lip Sync",
  "Video to Video",
  "Text to Music",
  "Audio to Audio",
  "Chat",
  "Video Editing",
] as const;

export const KieModelTaskTypeAliasSchema = z
  .string()
  .regex(/^[A-Z][A-Za-z0-9]*(?: [A-Za-z0-9]+)*$/);

export const KieModelTaskTypeSchema = z
  .enum(KIE_MODEL_TASK_TYPES)
  .or(KieModelTaskTypeAliasSchema);

// `GET /api/v1/models` takes three combinable filters and no paging. A
// `taskType` array is sent as one comma-joined parameter, so the schema
// describes one category per string.
export const KieModelsRequestSchema = z.object({
  /** One task type, or several, sent as one comma-joined parameter. */
  taskType: z
    .union([KieModelTaskTypeSchema, z.array(KieModelTaskTypeSchema)])
    .optional(),
  /** A provider name, for example `Kling`. */
  provider: z.string().optional(),
  /** A free-text keyword. */
  q: z.string().optional(),
});

/**
 * The filters of `GET /api/v1/models`. Values within `taskType` are OR-ed and
 * the three filters are AND-ed; an empty value is not sent.
 */
export type KieModelsRequest = z.input<typeof KieModelsRequestSchema>;

// `GET /api/v1/models/{model}/…` takes a catalog id: one segment, or two
// joined by one `/`, each starting with a letter or digit. Ids are
// case-sensitive. Not an enum (ac-cygxx7 OQ-3): the legal ids are exactly what
// the catalog returns, and the kie-models skill says to read them from it.
export const KieCatalogModelIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*(?:\/[A-Za-z0-9][A-Za-z0-9._-]*)?$/);

export const KieModelIdRequestSchema = z.object({
  /** A catalog id: one segment, or two joined by one `/`. Case-sensitive. */
  model: KieCatalogModelIdSchema,
});

/** The path input of the per-model leaves, as their `.schema` names it. */
export type KieModelIdRequest = z.input<typeof KieModelIdRequestSchema>;

// ---------------------------------------------------------------------------
// Media generation request (discriminated union on model)
// ---------------------------------------------------------------------------

// Plain union (not discriminatedUnion) so individual members can be refined —
// discriminatedUnion requires ZodObject members, but `.refine()` wraps an
// object in ZodEffects. Parsing cost is slightly higher (tries each member)
// but accepted for the added input-contract validation.
export const MediaGenerationRequestSchema = z.union([
  KlingVideoRequestSchema,
  KlingMotionControlRequestSchema,
  KlingV3TurboImageToVideoRequestSchema,
  KlingV3TurboTextToVideoRequestSchema,
  Kling26TextToVideoRequestSchema,
  Kling26ImageToVideoRequestSchema,
  Kling26MotionControlRequestSchema,
  KlingAiAvatarProRequestSchema,
  KlingAiAvatarStandardRequestSchema,
  KlingV21MasterImageToVideoRequestSchema,
  KlingV21MasterTextToVideoRequestSchema,
  KlingV21ProRequestSchema,
  KlingV21StandardRequestSchema,
  KlingV25TurboImageToVideoProRequestSchema,
  KlingV25TurboTextToVideoProRequestSchema,
  KlingOmniTextToVideoRequestSchema,
  KlingOmniImageToVideoRequestSchema,
  KlingOmniReferenceToVideoRequestSchema,
  KlingOmniTransformationRequestSchema,
  Kling40ReferenceToVideoRequestSchema,
  Kling40KeyframeToVideoRequestSchema,
  Kling40FlashKeyframeToVideoRequestSchema,
  Kling40FlashReferenceToVideoRequestSchema,
  Kling45PreviewTextToVideoRequestSchema,
  Kling45PreviewImageToVideoRequestSchema,
  Kling45PreviewReferenceToVideoRequestSchema,
  Kling40ImageRequestSchema,
  Kling40LongImageRequestSchema,
  GrokTextToImageRequestSchema,
  GrokImageToImageRequestSchema,
  GrokTextToVideoRequestSchema,
  GrokImageToVideoRequestSchema,
  GrokVideo15PreviewRequestSchema,
  GrokVideoExtendRequestSchema,
  GrokVideoUpscaleRequestSchema,
  GrokImagineImage2TextToImageRequestSchema,
  GrokImagineImage2SegmentMapRequestSchema,
  GrokImagineImage2ImageEditRequestSchema,
  GrokImagineImage2SegmentEditRequestSchema,
  NanoBananaProRequestSchema,
  NanoBanana2RequestSchema,
  NanoBanana21RequestSchema,
  NanoBanana3RequestSchema,
  NanoBanana3LayerDecompositionRequestSchema,
  NanoBanana3UpscaleRequestSchema,
  NanoBanana3SegmentRequestSchema,
  ViduQ4ImageToVideoRequestSchema,
  ViduQ4ReferenceToVideoRequestSchema,
  Ltx25FastTextToVideoRequestSchema,
  Ltx25FastImageToVideoRequestSchema,
  Ltx25FastAudioToVideoRequestSchema,
  Ltx25ProTextToVideoRequestSchema,
  Ltx25ProImageToVideoRequestSchema,
  HappyWanVideoRequestSchema,
  HappyWanVideoPrimeRequestSchema,
  MuseImage20RequestSchema,
  MuseVideo20RequestSchema,
  Magi2ImageToVideoRequestSchema,
  Magi2ReferenceToVideoRequestSchema,
  LongcatAvatar16RequestSchema,
  NvidiaNemotron35TranscribeRequestSchema,
  NanoBanana2LiteRequestSchema,
  GptImageToImageRequestSchema,
  GptImage15TextToImageRequestSchema,
  GptImage2ImageToImageRequestSchema,
  GptImage2TextToImageRequestSchema,
  GptImage25FlareImageToImageRequestSchema,
  GptImage25FlareTextToImageRequestSchema,
  GptImage25SunburstImageToImageRequestSchema,
  GptImage25SunburstTextToImageRequestSchema,
  GptImage26SunburstTextToImageRequestSchema,
  GptImage26SunburstImageToImageRequestSchema,
  GptImage26FlareTextToImageRequestSchema,
  GptImage26FlareImageToImageRequestSchema,
  GptImage26EconomyTextToImageRequestSchema,
  GptImage26EconomyImageToImageRequestSchema,
  SeedreamImageToImageRequestSchema,
  SeedreamTextToImageRequestSchema,
  SeedreamProImageToImageRequestSchema,
  SeedreamProTextToImageRequestSchema,
  SeedreamFlashTextToImageRequestSchema,
  SeedreamFlashImageToImageRequestSchema,
  SeedreamProLayerDecompositionRequestSchema,
  SeedreamFlashLayerDecompositionRequestSchema,
  Seedream55ImageToImageRequestSchema,
  Seedream55TextToImageRequestSchema,
  Seedream55LayerDecompositionRequestSchema,
  Seedream45TextToImageRequestSchema,
  Seedream45EditRequestSchema,
  Qwen2TextToImageRequestSchema,
  Qwen2ImageEditRequestSchema,
  Qwen21TextToImageRequestSchema,
  Qwen21ImageToImageRequestSchema,
  Qwen3TextToImageRequestSchema,
  Qwen3ImageToImageRequestSchema,
  Qwen3ProTextToImageRequestSchema,
  Qwen3ProImageToImageRequestSchema,
  QwenTextToImageRequestSchema,
  QwenImageEditRequestSchema,
  QwenImageToImageRequestSchema,
  Seedance2FastRequestSchema,
  Seedance2RequestSchema,
  Seedance25RequestSchema,
  Seedance25DraftRequestSchema,
  Seedance25FlashRequestSchema,
  Seedance26RequestSchema,
  Seedance26FlashRequestSchema,
  Seedance2MiniRequestSchema,
  BytedanceSeedreamRequestSchema,
  BytedanceSeedreamV4EditRequestSchema,
  BytedanceSeedreamV4TextToImageRequestSchema,
  BytedanceV1LiteImageToVideoRequestSchema,
  BytedanceV1LiteTextToVideoRequestSchema,
  BytedanceV1ProFastImageToVideoRequestSchema,
  BytedanceV1ProImageToVideoRequestSchema,
  BytedanceV1ProTextToVideoRequestSchema,
  BytedanceSeedAudio15TextToAudioRequestSchema,
  Wan30VideoRequestSchema,
  Wan30VideoPrimeRequestSchema,
  Wan27ImageToVideoRequestSchema,
  Wan27TextToVideoRequestSchema,
  Wan27RefToVideoRequestSchema,
  Wan27VideoEditRequestSchema,
  Wan27ImageRequestSchema,
  Wan27ImageProRequestSchema,
  Wan22A14bImageToVideoTurboRequestSchema,
  Wan22A14bSpeechToVideoTurboRequestSchema,
  Wan22A14bTextToVideoTurboRequestSchema,
  Wan22AnimateMoveRequestSchema,
  Wan22AnimateReplaceRequestSchema,
  Wan25ImageToVideoRequestSchema,
  Wan25TextToVideoRequestSchema,
  Wan26FlashImageToVideoRequestSchema,
  Wan26FlashVideoToVideoRequestSchema,
  Wan26ImageToVideoRequestSchema,
  Wan26TextToVideoRequestSchema,
  Wan26VideoToVideoRequestSchema,
  HappyHorseTextToVideoRequestSchema,
  HappyHorseImageToVideoRequestSchema,
  HappyHorseReferenceToVideoRequestSchema,
  HappyHorseVideoEditRequestSchema,
  HappyHorse11TextToVideoRequestSchema,
  HappyHorse11ImageToVideoRequestSchema,
  HappyHorse11ReferenceToVideoRequestSchema,
  Omnihuman15RequestSchema,
  Omnihuman15HumanIdentificationRequestSchema,
  Omnihuman15SubjectDetectionRequestSchema,
  Omnihuman20RequestSchema,
  VolcengineVideoToVideoLipSyncRequestSchema,
  GeminiOmniVideoRequestSchema,
  GoogleGeminiOmniFlash11RequestSchema,
  GoogleGeminiOmniFlash12RequestSchema,
  GoogleGeminiOmniFlash12ExtendRequestSchema,
  ElevenLabsAudioIsolationRequestSchema,
  ElevenLabsTextToDialogueV3RequestSchema,
  ElevenLabsTextToSpeechMultilingualV2RequestSchema,
  ElevenLabsTextToSpeechTurbo25RequestSchema,
  ElevenLabsTextToSpeechV4RequestSchema,
  ElevenLabsTextToSpeechV4TurboRequestSchema,
  ElevenLabsSoundEffectV2RequestSchema,
  SunoMusicGenerateRequestSchema,
  SunoSpeechRequestSchema,
  RecraftCrispUpscaleRequestSchema,
  RecraftRemoveBackgroundRequestSchema,
  PixverseV6TextToVideoRequestSchema,
  PixverseV6ImageToVideoRequestSchema,
  PixverseV6TransitionRequestSchema,
  PixverseV6ExtendRequestSchema,
  PixverseV6ReferenceToVideoRequestSchema,
  PixverseV6MaxTextToVideoRequestSchema,
  PixverseV6MaxImageToVideoRequestSchema,
  PixverseV7TextToVideoRequestSchema,
  PixverseV7ImageToVideoRequestSchema,
  PixverseV7ReferenceToVideoRequestSchema,
  MiniMaxH3TextToVideoRequestSchema,
  MiniMaxH3ImageToVideoRequestSchema,
  MiniMaxH3ReferenceToVideoRequestSchema,
  MiniMaxH3TextToImageRequestSchema,
  MiniMaxH3ImageEditRequestSchema,
  GoogleGemini25ProTtsRequestSchema,
  GoogleGemini31FlashTtsRequestSchema,
  GoogleGemini38FlashTtsRequestSchema,
  GoogleGemini38FlashLiteTtsRequestSchema,
  GoogleImagen4RequestSchema,
  GoogleImagen4FastRequestSchema,
  GoogleImagen4UltraRequestSchema,
  GoogleNanoBananaRequestSchema,
  GoogleNanoBananaEditRequestSchema,
  TopazImageUpscaleRequestSchema,
  TopazVideoUpscaleRequestSchema,
  KieImageUpscaleRequestSchema,
  KieVideoUpscaleRequestSchema,
  InfinitalkFromAudioRequestSchema,
  ZImageRequestSchema,
  Flux3KleinTextToImageRequestSchema,
  Flux3KleinEditImageRequestSchema,
  Flux2ProTextToImageRequestSchema,
  Flux2FlexTextToImageRequestSchema,
  Flux2ProImageToImageRequestSchema,
  Flux2FlexImageToImageRequestSchema,
  Hailuo02TextToVideoProRequestSchema,
  Hailuo02TextToVideoStandardRequestSchema,
  Hailuo02ImageToVideoProRequestSchema,
  Hailuo02ImageToVideoStandardRequestSchema,
  Hailuo23ImageToVideoProRequestSchema,
  Hailuo23ImageToVideoStandardRequestSchema,
  IdeogramV3TextToImageRequestSchema,
  IdeogramV3EditRequestSchema,
  IdeogramV3RemixRequestSchema,
  IdeogramCharacterRequestSchema,
  IdeogramCharacterEditRequestSchema,
  IdeogramCharacterRemixRequestSchema,
]);

// ---------------------------------------------------------------------------
// CreateTask request (alias for MediaGenerationRequest — what the createTask
// endpoint actually receives)
// ---------------------------------------------------------------------------

export const CreateTaskRequestSchema = CreateTaskEnvelopeSchema.pipe(
  MediaGenerationRequestSchema
);

// ---------------------------------------------------------------------------
// Inferred types (source of truth — replaces hand-written interfaces)
// ---------------------------------------------------------------------------

// Deliberately taken from KIE_MEDIA_MODELS rather than
// `z.infer<typeof KieMediaModelSchema>`: the *schema* is open (per-family
// alias hatches), but the *type* must stay the literal union of the listed
// ids, because it keys `Record<KieMediaModel, ModelInputSchema>` in
// model-schemas.ts and types.ts. Inferring it off the open schema widens it to
// `string`, which stops that Record requiring an entry per model and stops it
// rejecting a typo'd key — silently, with no tsc error anywhere.
//
// This is also the one open-enum type in this file that omits the
// `| (string & {})` hatch its siblings carry (FluxKontextModel,
// KieResponsesModel, KieGrokResponsesModel). That is deliberate, not an
// oversight: the hatch would reintroduce exactly the `string` widening the
// Record keying above depends on rejecting. Callers that need an unlisted id
// still get it — the *schema* accepts it, and every request type takes its
// model field from the schema, not from this alias.
export type KieMediaModel = (typeof KIE_MEDIA_MODELS)[number];

type AssertTrue<T extends true> = T;

// Compile-level pin for the line above. `Record<string, …>` and
// `Record<never, …>` both accept the model-schemas object literal without
// complaint, so nothing downstream catches a widened KieMediaModel on its own.
// This does: re-point the type at the open schema and the condition below
// resolves to `false`, which fails `AssertTrue`'s `extends true` constraint and
// errors here. The matching runtime pin (every listed id has exactly one
// modelInputSchemas entry) lives in tests/unit/kie-zod.test.ts.
export type KieMediaModelStaysLiteral = AssertTrue<
  string extends KieMediaModel ? false : true
>;

// The sibling pin, for the open-enum types that *do* carry the
// `| (string & {})` hatch. `string extends T` is `true` for those by
// construction, so the check above cannot be reused; this one asks the question
// that still discriminates them — are there literal members left to
// autocomplete? Re-point any of the types below at
// `z.infer<typeof …Schema>` and its literals vanish, `LiteralPart` resolves to
// `never`, and `AssertTrue` errors here. Without this, nothing in the repo
// notices: types are erased before any test runs, and every one of these ids is
// assignable both before and after the widening.
type LiteralPart<T> = T extends string ? (string extends T ? never : T) : never;
type StaysAutocompletable<T> = [LiteralPart<T>] extends [never] ? false : true;

export type FluxKontextModelKeepsLiterals = AssertTrue<
  StaysAutocompletable<FluxKontextModel>
>;
export type KieResponsesModelKeepsLiterals = AssertTrue<
  StaysAutocompletable<KieResponsesModel>
>;
export type KieGrokResponsesModelKeepsLiterals = AssertTrue<
  StaysAutocompletable<KieGrokResponsesModel>
>;
export type KieApiResponsesModelKeepsLiterals = AssertTrue<
  StaysAutocompletable<KieApiResponsesModel>
>;
export type KieAnthropicMessagesModelKeepsLiterals = AssertTrue<
  StaysAutocompletable<KieAnthropicMessagesModel>
>;
export type KieXaiResponsesModelKeepsLiterals = AssertTrue<
  StaysAutocompletable<KieXaiResponsesModel>
>;
export type KieOpenAiResponsesModelKeepsLiterals = AssertTrue<
  StaysAutocompletable<KieOpenAiResponsesModel>
>;

export type MediaType = z.infer<typeof MediaTypeSchema>;

export type KlingDuration = z.infer<typeof KlingDurationSchema>;
export type KlingAspectRatio = z.infer<typeof KlingAspectRatioSchema>;
export type KlingMode = z.infer<typeof KlingModeSchema>;
export type KlingV3TurboDuration = z.infer<typeof KlingV3TurboDurationSchema>;
export type KlingV3TurboTextToVideoDuration = z.infer<
  typeof KlingV3TurboTextToVideoDurationSchema
>;
export type KlingV3TurboResolution = z.infer<
  typeof KlingV3TurboResolutionSchema
>;
export type KlingV3TurboAspectRatio = z.infer<
  typeof KlingV3TurboAspectRatioSchema
>;
export type GrokImagineMode = z.infer<typeof GrokImagineModeSchema>;
export type GrokTextToVideoMode = z.infer<typeof GrokTextToVideoModeSchema>;
export type GrokImageToVideoMode = z.infer<typeof GrokImageToVideoModeSchema>;
export type GrokTextToVideoAspectRatio = z.infer<
  typeof GrokTextToVideoAspectRatioSchema
>;
export type GrokImageToVideoAspectRatio = z.infer<
  typeof GrokImageToVideoAspectRatioSchema
>;
export type GrokTextToVideoDuration = z.infer<
  typeof GrokTextToVideoDurationSchema
>;
export type GrokImagineDuration = z.infer<typeof GrokImagineDurationSchema>;
export type GrokImageToVideoDuration = z.infer<
  typeof GrokImageToVideoDurationSchema
>;
export type GrokImagineResolution = z.infer<typeof GrokImagineResolutionSchema>;
export type GrokVideo15AspectRatio = z.infer<
  typeof GrokVideo15AspectRatioSchema
>;
export type NanoBananaResolution = z.infer<typeof NanoBananaResolutionSchema>;
export type NanoBananaOutputFormat = z.infer<
  typeof NanoBananaOutputFormatSchema
>;
export type GptImageQuality = z.infer<typeof GptImageQualitySchema>;
export type Qwen2ImageSize = z.infer<typeof Qwen2ImageSizeSchema>;
export type Qwen3Resolution = z.infer<typeof Qwen3ResolutionSchema>;
export type Qwen3ImageSize = z.infer<typeof Qwen3ImageSizeSchema>;
export type Qwen3OutputFormat = z.infer<typeof Qwen3OutputFormatSchema>;
export type QwenImageSize = z.infer<typeof QwenImageSizeSchema>;
export type QwenAcceleration = z.infer<typeof QwenAccelerationSchema>;
export type QwenImageEditNumImages = z.infer<
  typeof QwenImageEditNumImagesSchema
>;
export type Wan27Resolution = z.infer<typeof Wan27ResolutionSchema>;
export type Wan27AspectRatio = z.infer<typeof Wan27AspectRatioSchema>;
export type Wan27AudioSetting = z.infer<typeof Wan27AudioSettingSchema>;
export type Wan27ImageResolution = z.infer<typeof Wan27ImageResolutionSchema>;
export type Wan27ImageAspectRatio = z.infer<typeof Wan27ImageAspectRatioSchema>;
export type HappyHorseResolution = z.infer<typeof HappyHorseResolutionSchema>;
export type HappyHorseAspectRatio = z.infer<typeof HappyHorseAspectRatioSchema>;
export type HappyHorse11AspectRatio = z.infer<
  typeof HappyHorse11AspectRatioSchema
>;
export type HappyHorseAudioSetting = z.infer<
  typeof HappyHorseAudioSettingSchema
>;
export type HappyHorseDuration = z.infer<typeof HappyHorseDurationSchema>;
export type Omnihuman15OutputResolution = z.infer<
  typeof Omnihuman15OutputResolutionSchema
>;
export type VolcengineVideoToVideoLipSyncMode = z.infer<
  typeof VolcengineVideoToVideoLipSyncModeSchema
>;
export type GeminiOmniVideoDuration = z.infer<
  typeof GeminiOmniVideoDurationSchema
>;
export type GeminiOmniVideoAspectRatio = z.infer<
  typeof GeminiOmniVideoAspectRatioSchema
>;
export type GeminiOmniVideoResolution = z.infer<
  typeof GeminiOmniVideoResolutionSchema
>;
export type GoogleGeminiOmniFlash11Resolution = z.infer<
  typeof GoogleGeminiOmniFlash11ResolutionSchema
>;
export type GoogleGeminiOmniFlash12AspectRatio = z.infer<
  typeof GoogleGeminiOmniFlash12AspectRatioSchema
>;
export type Seedance2MiniResolution = z.infer<
  typeof Seedance2MiniResolutionSchema
>;
export type Seedance2MiniAspectRatio = z.infer<
  typeof Seedance2MiniAspectRatioSchema
>;
export type Seedance2MiniTaskState = z.infer<
  typeof Seedance2MiniTaskStateSchema
>;
export type MiniMaxH3Prompt = z.infer<typeof MiniMaxH3PromptSchema>;
export type MiniMaxH3Duration = z.infer<typeof MiniMaxH3DurationSchema>;
export type MiniMaxH3Resolution = z.infer<typeof MiniMaxH3ResolutionSchema>;
export type MiniMaxH3FixedAspectRatio = z.infer<
  typeof MiniMaxH3FixedAspectRatioSchema
>;
export type MiniMaxH3ReferenceAspectRatio = z.infer<
  typeof MiniMaxH3ReferenceAspectRatioSchema
>;
export type MiniMaxH3MediaAddress = z.infer<typeof MiniMaxH3MediaAddressSchema>;
export type MiniMaxH3ImageAspectRatio = z.infer<
  typeof MiniMaxH3ImageAspectRatioSchema
>;
export type MiniMaxH3ImageResolution = z.infer<
  typeof MiniMaxH3ImageResolutionSchema
>;
export type MiniMaxH3ImageOutputFormat = z.infer<
  typeof MiniMaxH3ImageOutputFormatSchema
>;
export type KlingOmniResolution = z.infer<typeof KlingOmniResolutionSchema>;
export type KlingOmniDuration = z.infer<typeof KlingOmniDurationSchema>;
export type KlingOmniAspectRatio = z.infer<typeof KlingOmniAspectRatioSchema>;
export type KlingOmniMediaReference = z.infer<
  typeof KlingOmniMediaReferenceSchema
>;
export type KlingOmniMultiShotPrompt = z.input<
  typeof KlingOmniMultiShotPromptSchema
>;
export type KlingOmniElement = z.input<typeof KlingOmniElementSchema>;
export type Kling40Resolution = z.infer<typeof Kling40ResolutionSchema>;
export type Kling40DynamicRange = z.infer<typeof Kling40DynamicRangeSchema>;
export type Kling40Duration = z.infer<typeof Kling40DurationSchema>;
export type Kling40AspectRatio = z.infer<typeof Kling40AspectRatioSchema>;
export type Kling40ElementTag = z.infer<typeof Kling40ElementTagSchema>;
export type Kling40Element = z.input<typeof Kling40ElementSchema>;
export type Kling40Voice = z.input<typeof Kling40VoiceSchema>;
export type Kling40TaskResultJson = z.infer<typeof Kling40TaskResultJsonSchema>;
export type Kling40FlashDuration = z.infer<typeof Kling40FlashDurationSchema>;
export type Kling40FlashElement = z.infer<typeof Kling40FlashElementSchema>;
export type Kling40FlashResolution = z.infer<
  typeof Kling40FlashResolutionSchema
>;
export type GoogleGeminiTtsVoiceName = z.infer<
  typeof GoogleGeminiTtsVoiceNameSchema
>;
export type GoogleGeminiTtsAccent = z.infer<typeof GoogleGeminiTtsAccentSchema>;
export type GoogleGeminiTtsStyle = z.infer<typeof GoogleGeminiTtsStyleSchema>;
export type GoogleGeminiTtsPace = z.infer<typeof GoogleGeminiTtsPaceSchema>;
export type GoogleGeminiTtsSpeakerId = z.infer<
  typeof GoogleGeminiTtsSpeakerIdSchema
>;
export type GoogleGeminiTtsSpeaker = z.input<
  typeof GoogleGeminiTtsSpeakerSchema
>;
export type GoogleGeminiTtsDialogueTurn = z.input<
  typeof GoogleGeminiTtsDialogueTurnSchema
>;

export type KlingElement = z.infer<typeof KlingElementSchema>;
export type MultiShotPrompt = z.infer<typeof MultiShotPromptSchema>;
export type Wan27ImageColorPalette = z.infer<
  typeof Wan27ImageColorPaletteSchema
>;

export type KlingVideoRequest = z.input<typeof KlingVideoRequestSchema>;
export type KlingVideoRequestInput = KlingVideoRequest;
export type KlingVideoParsedRequest = z.output<typeof KlingVideoRequestSchema>;
export type KlingMotionControlRequest = z.input<
  typeof KlingMotionControlRequestSchema
>;
export type KlingMotionControlRequestInput = KlingMotionControlRequest;
export type KlingMotionControlParsedRequest = z.output<
  typeof KlingMotionControlRequestSchema
>;
export type KlingV3TurboImageToVideoRequest = z.input<
  typeof KlingV3TurboImageToVideoRequestSchema
>;
export type KlingV3TurboImageToVideoRequestInput =
  KlingV3TurboImageToVideoRequest;
export type KlingV3TurboImageToVideoParsedRequest = z.output<
  typeof KlingV3TurboImageToVideoRequestSchema
>;
export type KlingV3TurboTextToVideoRequest = z.input<
  typeof KlingV3TurboTextToVideoRequestSchema
>;
export type KlingV3TurboTextToVideoRequestInput =
  KlingV3TurboTextToVideoRequest;
export type KlingV3TurboTextToVideoParsedRequest = z.output<
  typeof KlingV3TurboTextToVideoRequestSchema
>;
export type KlingMarketDuration = z.infer<typeof KlingMarketDurationSchema>;
export type KlingCfgScale = z.infer<typeof KlingCfgScaleSchema>;
export type Kling26TextToVideoRequest = z.input<
  typeof Kling26TextToVideoRequestSchema
>;
export type Kling26TextToVideoRequestInput = Kling26TextToVideoRequest;
export type Kling26TextToVideoParsedRequest = z.output<
  typeof Kling26TextToVideoRequestSchema
>;
export type Kling26ImageToVideoRequest = z.input<
  typeof Kling26ImageToVideoRequestSchema
>;
export type Kling26ImageToVideoRequestInput = Kling26ImageToVideoRequest;
export type Kling26ImageToVideoParsedRequest = z.output<
  typeof Kling26ImageToVideoRequestSchema
>;
export type Kling26MotionControlRequest = z.input<
  typeof Kling26MotionControlRequestSchema
>;
export type Kling26MotionControlRequestInput = Kling26MotionControlRequest;
export type Kling26MotionControlParsedRequest = z.output<
  typeof Kling26MotionControlRequestSchema
>;
export type KlingAiAvatarProRequest = z.input<
  typeof KlingAiAvatarProRequestSchema
>;
export type KlingAiAvatarProRequestInput = KlingAiAvatarProRequest;
export type KlingAiAvatarProParsedRequest = z.output<
  typeof KlingAiAvatarProRequestSchema
>;
export type KlingAiAvatarStandardRequest = z.input<
  typeof KlingAiAvatarStandardRequestSchema
>;
export type KlingAiAvatarStandardRequestInput = KlingAiAvatarStandardRequest;
export type KlingAiAvatarStandardParsedRequest = z.output<
  typeof KlingAiAvatarStandardRequestSchema
>;
export type KlingV21MasterImageToVideoRequest = z.input<
  typeof KlingV21MasterImageToVideoRequestSchema
>;
export type KlingV21MasterImageToVideoRequestInput =
  KlingV21MasterImageToVideoRequest;
export type KlingV21MasterImageToVideoParsedRequest = z.output<
  typeof KlingV21MasterImageToVideoRequestSchema
>;
export type KlingV21MasterTextToVideoRequest = z.input<
  typeof KlingV21MasterTextToVideoRequestSchema
>;
export type KlingV21MasterTextToVideoRequestInput =
  KlingV21MasterTextToVideoRequest;
export type KlingV21MasterTextToVideoParsedRequest = z.output<
  typeof KlingV21MasterTextToVideoRequestSchema
>;
export type KlingV21ProRequest = z.input<typeof KlingV21ProRequestSchema>;
export type KlingV21ProRequestInput = KlingV21ProRequest;
export type KlingV21ProParsedRequest = z.output<
  typeof KlingV21ProRequestSchema
>;
export type KlingV21StandardRequest = z.input<
  typeof KlingV21StandardRequestSchema
>;
export type KlingV21StandardRequestInput = KlingV21StandardRequest;
export type KlingV21StandardParsedRequest = z.output<
  typeof KlingV21StandardRequestSchema
>;
export type KlingV25TurboImageToVideoProRequest = z.input<
  typeof KlingV25TurboImageToVideoProRequestSchema
>;
export type KlingV25TurboImageToVideoProRequestInput =
  KlingV25TurboImageToVideoProRequest;
export type KlingV25TurboImageToVideoProParsedRequest = z.output<
  typeof KlingV25TurboImageToVideoProRequestSchema
>;
export type KlingV25TurboTextToVideoProRequest = z.input<
  typeof KlingV25TurboTextToVideoProRequestSchema
>;
export type KlingV25TurboTextToVideoProRequestInput =
  KlingV25TurboTextToVideoProRequest;
export type KlingV25TurboTextToVideoProParsedRequest = z.output<
  typeof KlingV25TurboTextToVideoProRequestSchema
>;
export type KlingOmniTextToVideoInput = z.input<
  typeof KlingOmniTextToVideoInputSchema
>;
export type KlingOmniTextToVideoParsedInput = z.output<
  typeof KlingOmniTextToVideoInputSchema
>;
export type KlingOmniTextToVideoRequest = z.input<
  typeof KlingOmniTextToVideoRequestSchema
>;
export type KlingOmniTextToVideoRequestInput = KlingOmniTextToVideoRequest;
export type KlingOmniTextToVideoParsedRequest = z.output<
  typeof KlingOmniTextToVideoRequestSchema
>;
export type KlingOmniImageToVideoInput = z.input<
  typeof KlingOmniImageToVideoInputSchema
>;
export type KlingOmniImageToVideoParsedInput = z.output<
  typeof KlingOmniImageToVideoInputSchema
>;
export type KlingOmniImageToVideoRequest = z.input<
  typeof KlingOmniImageToVideoRequestSchema
>;
export type KlingOmniImageToVideoRequestInput = KlingOmniImageToVideoRequest;
export type KlingOmniImageToVideoParsedRequest = z.output<
  typeof KlingOmniImageToVideoRequestSchema
>;
export type KlingOmniReferenceToVideoInput = z.input<
  typeof KlingOmniReferenceToVideoInputSchema
>;
export type KlingOmniReferenceToVideoParsedInput = z.output<
  typeof KlingOmniReferenceToVideoInputSchema
>;
export type KlingOmniReferenceToVideoRequest = z.input<
  typeof KlingOmniReferenceToVideoRequestSchema
>;
export type KlingOmniReferenceToVideoRequestInput =
  KlingOmniReferenceToVideoRequest;
export type KlingOmniReferenceToVideoParsedRequest = z.output<
  typeof KlingOmniReferenceToVideoRequestSchema
>;
export type KlingOmniTransformationInput = z.input<
  typeof KlingOmniTransformationInputSchema
>;
export type KlingOmniTransformationParsedInput = z.output<
  typeof KlingOmniTransformationInputSchema
>;
export type KlingOmniTransformationRequest = z.input<
  typeof KlingOmniTransformationRequestSchema
>;
export type KlingOmniTransformationRequestInput =
  KlingOmniTransformationRequest;
export type KlingOmniTransformationParsedRequest = z.output<
  typeof KlingOmniTransformationRequestSchema
>;
export type Kling40ReferenceToVideoInput = z.input<
  typeof Kling40ReferenceToVideoInputSchema
>;
export type Kling40ReferenceToVideoParsedInput = z.output<
  typeof Kling40ReferenceToVideoInputSchema
>;
export type Kling40ReferenceToVideoRequest = z.input<
  typeof Kling40ReferenceToVideoRequestSchema
>;
export type Kling40ReferenceToVideoRequestInput =
  Kling40ReferenceToVideoRequest;
export type Kling40ReferenceToVideoParsedRequest = z.output<
  typeof Kling40ReferenceToVideoRequestSchema
>;
export type Kling40KeyframeToVideoInput = z.input<
  typeof Kling40KeyframeToVideoInputSchema
>;
export type Kling40KeyframeToVideoParsedInput = z.output<
  typeof Kling40KeyframeToVideoInputSchema
>;
export type Kling40KeyframeToVideoRequest = z.input<
  typeof Kling40KeyframeToVideoRequestSchema
>;
export type Kling40KeyframeToVideoRequestInput = Kling40KeyframeToVideoRequest;
export type Kling40KeyframeToVideoParsedRequest = z.output<
  typeof Kling40KeyframeToVideoRequestSchema
>;
export type Kling40FlashKeyframeToVideoRequest = z.input<
  typeof Kling40FlashKeyframeToVideoRequestSchema
>;
export type Kling40FlashKeyframeToVideoRequestInput =
  Kling40FlashKeyframeToVideoRequest;
export type Kling40FlashKeyframeToVideoParsedRequest = z.output<
  typeof Kling40FlashKeyframeToVideoRequestSchema
>;
export type Kling40FlashReferenceToVideoRequest = z.input<
  typeof Kling40FlashReferenceToVideoRequestSchema
>;
export type Kling40FlashReferenceToVideoRequestInput =
  Kling40FlashReferenceToVideoRequest;
export type Kling40FlashReferenceToVideoParsedRequest = z.output<
  typeof Kling40FlashReferenceToVideoRequestSchema
>;
export type Kling45PreviewResolution = z.infer<
  typeof Kling45PreviewResolutionSchema
>;
export type Kling45PreviewAspectRatio = z.infer<
  typeof Kling45PreviewAspectRatioSchema
>;
export type Kling45PreviewTextToVideoAspectRatio = z.infer<
  typeof Kling45PreviewTextToVideoAspectRatioSchema
>;
export type Kling45PreviewTextToVideoInput = z.input<
  typeof Kling45PreviewTextToVideoInputSchema
>;
export type Kling45PreviewTextToVideoParsedInput = z.output<
  typeof Kling45PreviewTextToVideoInputSchema
>;
export type Kling45PreviewTextToVideoRequest = z.input<
  typeof Kling45PreviewTextToVideoRequestSchema
>;
export type Kling45PreviewTextToVideoRequestInput =
  Kling45PreviewTextToVideoRequest;
export type Kling45PreviewTextToVideoParsedRequest = z.output<
  typeof Kling45PreviewTextToVideoRequestSchema
>;
export type Kling45PreviewImageToVideoInput = z.input<
  typeof Kling45PreviewImageToVideoInputSchema
>;
export type Kling45PreviewImageToVideoParsedInput = z.output<
  typeof Kling45PreviewImageToVideoInputSchema
>;
export type Kling45PreviewImageToVideoRequest = z.input<
  typeof Kling45PreviewImageToVideoRequestSchema
>;
export type Kling45PreviewImageToVideoRequestInput =
  Kling45PreviewImageToVideoRequest;
export type Kling45PreviewImageToVideoParsedRequest = z.output<
  typeof Kling45PreviewImageToVideoRequestSchema
>;
export type Kling45PreviewReferenceToVideoInput = z.input<
  typeof Kling45PreviewReferenceToVideoInputSchema
>;
export type Kling45PreviewReferenceToVideoParsedInput = z.output<
  typeof Kling45PreviewReferenceToVideoInputSchema
>;
export type Kling45PreviewReferenceToVideoRequest = z.input<
  typeof Kling45PreviewReferenceToVideoRequestSchema
>;
export type Kling45PreviewReferenceToVideoRequestInput =
  Kling45PreviewReferenceToVideoRequest;
export type Kling45PreviewReferenceToVideoParsedRequest = z.output<
  typeof Kling45PreviewReferenceToVideoRequestSchema
>;
export type Kling40ImageMode = z.infer<typeof Kling40ImageModeSchema>;
export type Kling40ImageResolution = z.infer<
  typeof Kling40ImageResolutionSchema
>;
export type Kling40ImageAspectRatio = z.infer<
  typeof Kling40ImageAspectRatioSchema
>;
export type Kling40ImageElement = z.input<typeof Kling40ImageElementSchema>;
export type Kling40ImageRequest = z.input<typeof Kling40ImageRequestSchema>;
export type Kling40ImageRequestInput = Kling40ImageRequest;
export type Kling40ImageParsedRequest = z.output<
  typeof Kling40ImageRequestSchema
>;
export type Kling40LongImageSkill = z.infer<typeof Kling40LongImageSkillSchema>;
export type Kling40LongImageLength = z.infer<
  typeof Kling40LongImageLengthSchema
>;
export type Kling40LongImageResolution = z.infer<
  typeof Kling40LongImageResolutionSchema
>;
export type Kling40LongImageRequest = z.input<
  typeof Kling40LongImageRequestSchema
>;
export type Kling40LongImageRequestInput = Kling40LongImageRequest;
export type Kling40LongImageParsedRequest = z.output<
  typeof Kling40LongImageRequestSchema
>;
export type GrokTextToImageRequest = z.input<
  typeof GrokTextToImageRequestSchema
>;
export type GrokTextToImageRequestInput = GrokTextToImageRequest;
export type GrokTextToImageParsedRequest = z.output<
  typeof GrokTextToImageRequestSchema
>;
export type Qwen2TextToImageRequest = z.input<
  typeof Qwen2TextToImageRequestSchema
>;
export type Qwen2TextToImageRequestInput = Qwen2TextToImageRequest;
export type Qwen2TextToImageParsedRequest = z.output<
  typeof Qwen2TextToImageRequestSchema
>;
export type Qwen2ImageEditRequest = z.input<typeof Qwen2ImageEditRequestSchema>;
export type Qwen2ImageEditRequestInput = Qwen2ImageEditRequest;
export type Qwen2ImageEditParsedRequest = z.output<
  typeof Qwen2ImageEditRequestSchema
>;
export type Qwen21AspectRatio = z.infer<typeof Qwen21AspectRatioSchema>;
export type Qwen21Resolution = z.infer<typeof Qwen21ResolutionSchema>;
export type Qwen21Background = z.infer<typeof Qwen21BackgroundSchema>;
export type Qwen21OutputFormat = z.infer<typeof Qwen21OutputFormatSchema>;
export type Qwen21TextToImageRequest = z.input<
  typeof Qwen21TextToImageRequestSchema
>;
export type Qwen21TextToImageRequestInput = Qwen21TextToImageRequest;
export type Qwen21TextToImageParsedRequest = z.output<
  typeof Qwen21TextToImageRequestSchema
>;
export type Qwen21ImageToImageRequest = z.input<
  typeof Qwen21ImageToImageRequestSchema
>;
export type Qwen21ImageToImageRequestInput = Qwen21ImageToImageRequest;
export type Qwen21ImageToImageParsedRequest = z.output<
  typeof Qwen21ImageToImageRequestSchema
>;
export type Qwen3TextToImageRequest = z.input<
  typeof Qwen3TextToImageRequestSchema
>;
export type Qwen3TextToImageRequestInput = Qwen3TextToImageRequest;
export type Qwen3TextToImageParsedRequest = z.output<
  typeof Qwen3TextToImageRequestSchema
>;
export type Qwen3ImageToImageRequest = z.input<
  typeof Qwen3ImageToImageRequestSchema
>;
export type Qwen3ImageToImageRequestInput = Qwen3ImageToImageRequest;
export type Qwen3ImageToImageParsedRequest = z.output<
  typeof Qwen3ImageToImageRequestSchema
>;
export type Qwen3ProTextToImageRequest = z.input<
  typeof Qwen3ProTextToImageRequestSchema
>;
export type Qwen3ProTextToImageRequestInput = Qwen3ProTextToImageRequest;
export type Qwen3ProTextToImageParsedRequest = z.output<
  typeof Qwen3ProTextToImageRequestSchema
>;
export type Qwen3ProImageToImageRequest = z.input<
  typeof Qwen3ProImageToImageRequestSchema
>;
export type Qwen3ProImageToImageRequestInput = Qwen3ProImageToImageRequest;
export type Qwen3ProImageToImageParsedRequest = z.output<
  typeof Qwen3ProImageToImageRequestSchema
>;
export type QwenTextToImageRequest = z.input<
  typeof QwenTextToImageRequestSchema
>;
export type QwenTextToImageRequestInput = QwenTextToImageRequest;
export type QwenTextToImageParsedRequest = z.output<
  typeof QwenTextToImageRequestSchema
>;
export type QwenImageEditRequest = z.input<typeof QwenImageEditRequestSchema>;
export type QwenImageEditRequestInput = QwenImageEditRequest;
export type QwenImageEditParsedRequest = z.output<
  typeof QwenImageEditRequestSchema
>;
export type QwenImageToImageRequest = z.input<
  typeof QwenImageToImageRequestSchema
>;
export type QwenImageToImageRequestInput = QwenImageToImageRequest;
export type QwenImageToImageParsedRequest = z.output<
  typeof QwenImageToImageRequestSchema
>;
export type GrokImageToImageRequest = z.input<
  typeof GrokImageToImageRequestSchema
>;
export type GrokImageToImageRequestInput = GrokImageToImageRequest;
export type GrokImageToImageParsedRequest = z.output<
  typeof GrokImageToImageRequestSchema
>;
export type GrokTextToVideoRequest = z.input<
  typeof GrokTextToVideoRequestSchema
>;
export type GrokTextToVideoRequestInput = GrokTextToVideoRequest;
export type GrokTextToVideoParsedRequest = z.output<
  typeof GrokTextToVideoRequestSchema
>;
export type GrokImageToVideoRequest = z.input<
  typeof GrokImageToVideoRequestSchema
>;
export type GrokImageToVideoRequestInput = GrokImageToVideoRequest;
export type GrokImageToVideoParsedRequest = z.output<
  typeof GrokImageToVideoRequestSchema
>;
export type GrokVideo15Keyframe = z.input<typeof GrokVideo15KeyframeSchema>;
export type GrokVideo15PreviewInput = z.input<
  typeof GrokVideo15PreviewInputSchema
>;
export type GrokVideo15PreviewRequest = z.input<
  typeof GrokVideo15PreviewRequestSchema
>;
export type GrokVideo15PreviewRequestInput = GrokVideo15PreviewRequest;
export type GrokVideo15PreviewParsedRequest = z.output<
  typeof GrokVideo15PreviewRequestSchema
>;
export type GrokVideoExtendRequest = z.input<
  typeof GrokVideoExtendRequestSchema
>;
export type GrokVideoExtendRequestInput = GrokVideoExtendRequest;
export type GrokVideoExtendParsedRequest = z.output<
  typeof GrokVideoExtendRequestSchema
>;
export type GrokVideoUpscaleRequest = z.input<
  typeof GrokVideoUpscaleRequestSchema
>;
export type GrokVideoUpscaleRequestInput = GrokVideoUpscaleRequest;
export type GrokVideoUpscaleParsedRequest = z.output<
  typeof GrokVideoUpscaleRequestSchema
>;
export type GrokImagineImage2TextToImageRequest = z.input<
  typeof GrokImagineImage2TextToImageRequestSchema
>;
export type GrokImagineImage2TextToImageRequestInput =
  GrokImagineImage2TextToImageRequest;
export type GrokImagineImage2TextToImageParsedRequest = z.output<
  typeof GrokImagineImage2TextToImageRequestSchema
>;
export type GrokImagineImage2SegmentMapRequest = z.input<
  typeof GrokImagineImage2SegmentMapRequestSchema
>;
export type GrokImagineImage2SegmentMapRequestInput =
  GrokImagineImage2SegmentMapRequest;
export type GrokImagineImage2SegmentMapParsedRequest = z.output<
  typeof GrokImagineImage2SegmentMapRequestSchema
>;
export type GrokImagineImage2ImageEditAspectRatio = z.infer<
  typeof GrokImagineImage2ImageEditAspectRatioSchema
>;
export type GrokImagineImage2ImageEditRequest = z.input<
  typeof GrokImagineImage2ImageEditRequestSchema
>;
export type GrokImagineImage2ImageEditRequestInput =
  GrokImagineImage2ImageEditRequest;
export type GrokImagineImage2ImageEditParsedRequest = z.output<
  typeof GrokImagineImage2ImageEditRequestSchema
>;
export type GrokImagineImage2SegmentEditRequest = z.input<
  typeof GrokImagineImage2SegmentEditRequestSchema
>;
export type GrokImagineImage2SegmentEditRequestInput =
  GrokImagineImage2SegmentEditRequest;
export type GrokImagineImage2SegmentEditParsedRequest = z.output<
  typeof GrokImagineImage2SegmentEditRequestSchema
>;
export type NanoBananaProRequest = z.input<typeof NanoBananaProRequestSchema>;
export type NanoBananaProRequestInput = NanoBananaProRequest;
export type NanoBananaProParsedRequest = z.output<
  typeof NanoBananaProRequestSchema
>;
export type Seedance2FastInput = z.infer<typeof Seedance2FastInputSchema>;
export type Seedance2FastRequest = z.input<typeof Seedance2FastRequestSchema>;
export type Seedance2FastRequestInput = Seedance2FastRequest;
export type Seedance2FastParsedRequest = z.output<
  typeof Seedance2FastRequestSchema
>;
export type Seedance2Input = z.infer<typeof Seedance2InputSchema>;
export type Seedance2Request = z.input<typeof Seedance2RequestSchema>;
export type Seedance2RequestInput = Seedance2Request;
export type Seedance2ParsedRequest = z.output<typeof Seedance2RequestSchema>;
export type Seedance25Input = z.infer<typeof Seedance25InputSchema>;
export type Seedance25Request = z.input<typeof Seedance25RequestSchema>;
export type Seedance25RequestInput = Seedance25Request;
export type Seedance25ParsedRequest = z.output<typeof Seedance25RequestSchema>;
export type Seedance2MiniInput = z.infer<typeof Seedance2MiniInputSchema>;
export type Seedance2MiniRequest = z.input<typeof Seedance2MiniRequestSchema>;
export type Seedance2MiniRequestInput = Seedance2MiniRequest;
export type Seedance2MiniParsedRequest = z.output<
  typeof Seedance2MiniRequestSchema
>;
export type BytedanceSeedreamImageSize = z.infer<
  typeof BytedanceSeedreamImageSizeSchema
>;
export type BytedanceSeedreamInput = z.infer<
  typeof BytedanceSeedreamInputSchema
>;
export type BytedanceSeedreamRequest = z.input<
  typeof BytedanceSeedreamRequestSchema
>;
export type BytedanceSeedreamRequestInput = BytedanceSeedreamRequest;
export type BytedanceSeedreamParsedRequest = z.output<
  typeof BytedanceSeedreamRequestSchema
>;
export type BytedanceSeedreamV4ImageSize = z.infer<
  typeof BytedanceSeedreamV4ImageSizeSchema
>;
export type BytedanceSeedreamV4ImageResolution = z.infer<
  typeof BytedanceSeedreamV4ImageResolutionSchema
>;
export type BytedanceSeedreamV4TextToImageInput = z.infer<
  typeof BytedanceSeedreamV4TextToImageInputSchema
>;
export type BytedanceSeedreamV4TextToImageRequest = z.input<
  typeof BytedanceSeedreamV4TextToImageRequestSchema
>;
export type BytedanceSeedreamV4TextToImageRequestInput =
  BytedanceSeedreamV4TextToImageRequest;
export type BytedanceSeedreamV4TextToImageParsedRequest = z.output<
  typeof BytedanceSeedreamV4TextToImageRequestSchema
>;
export type BytedanceSeedreamV4EditInput = z.infer<
  typeof BytedanceSeedreamV4EditInputSchema
>;
export type BytedanceSeedreamV4EditRequest = z.input<
  typeof BytedanceSeedreamV4EditRequestSchema
>;
export type BytedanceSeedreamV4EditRequestInput =
  BytedanceSeedreamV4EditRequest;
export type BytedanceSeedreamV4EditParsedRequest = z.output<
  typeof BytedanceSeedreamV4EditRequestSchema
>;
export type BytedanceV1VideoDuration = z.infer<
  typeof BytedanceV1VideoDurationSchema
>;
export type BytedanceV1VideoResolution = z.infer<
  typeof BytedanceV1VideoResolutionSchema
>;
export type BytedanceV1ProFastVideoResolution = z.infer<
  typeof BytedanceV1ProFastVideoResolutionSchema
>;
export type BytedanceV1LiteTextAspectRatio = z.infer<
  typeof BytedanceV1LiteTextAspectRatioSchema
>;
export type BytedanceV1ProTextAspectRatio = z.infer<
  typeof BytedanceV1ProTextAspectRatioSchema
>;
export type BytedanceV1LiteImageToVideoInput = z.infer<
  typeof BytedanceV1LiteImageToVideoInputSchema
>;
export type BytedanceV1LiteImageToVideoRequest = z.input<
  typeof BytedanceV1LiteImageToVideoRequestSchema
>;
export type BytedanceV1LiteImageToVideoRequestInput =
  BytedanceV1LiteImageToVideoRequest;
export type BytedanceV1LiteImageToVideoParsedRequest = z.output<
  typeof BytedanceV1LiteImageToVideoRequestSchema
>;
export type BytedanceV1LiteTextToVideoInput = z.infer<
  typeof BytedanceV1LiteTextToVideoInputSchema
>;
export type BytedanceV1LiteTextToVideoRequest = z.input<
  typeof BytedanceV1LiteTextToVideoRequestSchema
>;
export type BytedanceV1LiteTextToVideoRequestInput =
  BytedanceV1LiteTextToVideoRequest;
export type BytedanceV1LiteTextToVideoParsedRequest = z.output<
  typeof BytedanceV1LiteTextToVideoRequestSchema
>;
export type BytedanceV1ProFastImageToVideoInput = z.infer<
  typeof BytedanceV1ProFastImageToVideoInputSchema
>;
export type BytedanceV1ProFastImageToVideoRequest = z.input<
  typeof BytedanceV1ProFastImageToVideoRequestSchema
>;
export type BytedanceV1ProFastImageToVideoRequestInput =
  BytedanceV1ProFastImageToVideoRequest;
export type BytedanceV1ProFastImageToVideoParsedRequest = z.output<
  typeof BytedanceV1ProFastImageToVideoRequestSchema
>;
export type BytedanceV1ProImageToVideoInput = z.infer<
  typeof BytedanceV1ProImageToVideoInputSchema
>;
export type BytedanceV1ProImageToVideoRequest = z.input<
  typeof BytedanceV1ProImageToVideoRequestSchema
>;
export type BytedanceV1ProImageToVideoRequestInput =
  BytedanceV1ProImageToVideoRequest;
export type BytedanceV1ProImageToVideoParsedRequest = z.output<
  typeof BytedanceV1ProImageToVideoRequestSchema
>;
export type BytedanceV1ProTextToVideoInput = z.infer<
  typeof BytedanceV1ProTextToVideoInputSchema
>;
export type BytedanceV1ProTextToVideoRequest = z.input<
  typeof BytedanceV1ProTextToVideoRequestSchema
>;
export type BytedanceV1ProTextToVideoRequestInput =
  BytedanceV1ProTextToVideoRequest;
export type BytedanceV1ProTextToVideoParsedRequest = z.output<
  typeof BytedanceV1ProTextToVideoRequestSchema
>;
export type BytedanceSeedAudio15OutputFormat = z.infer<
  typeof BytedanceSeedAudio15OutputFormatSchema
>;
export type BytedanceSeedAudio15TextToAudioInput = z.input<
  typeof BytedanceSeedAudio15TextToAudioInputSchema
>;
export type BytedanceSeedAudio15TextToAudioParsedInput = z.output<
  typeof BytedanceSeedAudio15TextToAudioInputSchema
>;
export type BytedanceSeedAudio15TextToAudioRequest = z.input<
  typeof BytedanceSeedAudio15TextToAudioRequestSchema
>;
export type BytedanceSeedAudio15TextToAudioRequestInput =
  BytedanceSeedAudio15TextToAudioRequest;
export type BytedanceSeedAudio15TextToAudioParsedRequest = z.output<
  typeof BytedanceSeedAudio15TextToAudioRequestSchema
>;
export type BytedanceSeedAudio15TextToAudioTaskResultJson = z.infer<
  typeof BytedanceSeedAudio15TextToAudioTaskResultJsonSchema
>;
export type NanoBanana2Request = z.input<typeof NanoBanana2RequestSchema>;
export type NanoBanana2RequestInput = NanoBanana2Request;
export type NanoBanana2ParsedRequest = z.output<
  typeof NanoBanana2RequestSchema
>;
export type NanoBanana21Request = z.input<typeof NanoBanana21RequestSchema>;
export type NanoBanana21RequestInput = NanoBanana21Request;
export type NanoBanana21ParsedRequest = z.output<
  typeof NanoBanana21RequestSchema
>;
export type NanoBanana3AspectRatio = z.infer<
  typeof NanoBanana3AspectRatioSchema
>;
export type NanoBanana3Resolution = z.infer<typeof NanoBanana3ResolutionSchema>;
export type NanoBanana3Background = z.infer<typeof NanoBanana3BackgroundSchema>;
export type NanoBanana3OutputFormat = z.infer<
  typeof NanoBanana3OutputFormatSchema
>;
export type NanoBanana3Request = z.input<typeof NanoBanana3RequestSchema>;
export type NanoBanana3RequestInput = NanoBanana3Request;
export type NanoBanana3ParsedRequest = z.output<
  typeof NanoBanana3RequestSchema
>;
export type NanoBanana3LayerDecompositionNumLayers = z.infer<
  typeof NanoBanana3LayerDecompositionNumLayersSchema
>;
export type NanoBanana3LayerDecompositionRequest = z.input<
  typeof NanoBanana3LayerDecompositionRequestSchema
>;
export type NanoBanana3LayerDecompositionRequestInput =
  NanoBanana3LayerDecompositionRequest;
export type NanoBanana3LayerDecompositionParsedRequest = z.output<
  typeof NanoBanana3LayerDecompositionRequestSchema
>;
export type NanoBanana3UpscaleResolution = z.infer<
  typeof NanoBanana3UpscaleResolutionSchema
>;
export type NanoBanana3UpscaleOutputFormat = z.infer<
  typeof NanoBanana3UpscaleOutputFormatSchema
>;
export type NanoBanana3UpscaleRequest = z.input<
  typeof NanoBanana3UpscaleRequestSchema
>;
export type NanoBanana3UpscaleRequestInput = NanoBanana3UpscaleRequest;
export type NanoBanana3UpscaleParsedRequest = z.output<
  typeof NanoBanana3UpscaleRequestSchema
>;
export type NanoBanana3SegmentPlacement = z.infer<
  typeof NanoBanana3SegmentPlacementSchema
>;
export type NanoBanana3SegmentRequest = z.input<
  typeof NanoBanana3SegmentRequestSchema
>;
export type NanoBanana3SegmentRequestInput = NanoBanana3SegmentRequest;
export type NanoBanana3SegmentParsedRequest = z.output<
  typeof NanoBanana3SegmentRequestSchema
>;
export type NanoBanana2LiteAspectRatio = z.infer<
  typeof NanoBanana2LiteAspectRatioSchema
>;
export type NanoBanana2LiteRequest = z.input<
  typeof NanoBanana2LiteRequestSchema
>;
export type NanoBanana2LiteRequestInput = NanoBanana2LiteRequest;
export type NanoBanana2LiteParsedRequest = z.output<
  typeof NanoBanana2LiteRequestSchema
>;
export type GptImageToImageRequest = z.input<
  typeof GptImageToImageRequestSchema
>;
export type GptImageToImageRequestInput = GptImageToImageRequest;
export type GptImageToImageParsedRequest = z.output<
  typeof GptImageToImageRequestSchema
>;
export type GptImage15TextToImageAspectRatio = z.infer<
  typeof GptImage15TextToImageAspectRatioSchema
>;
export type GptImage15TextToImageRequest = z.input<
  typeof GptImage15TextToImageRequestSchema
>;
export type GptImage15TextToImageRequestInput = GptImage15TextToImageRequest;
export type GptImage15TextToImageParsedRequest = z.output<
  typeof GptImage15TextToImageRequestSchema
>;
export type GptImage2Background = z.infer<typeof GptImage2BackgroundSchema>;
export type GptImage2ImageToImageAspectRatio = z.infer<
  typeof GptImage2ImageToImageAspectRatioSchema
>;
export type GptImage2ImageToImageResolution = z.infer<
  typeof GptImage2ImageToImageResolutionSchema
>;
export type GptImage2ImageToImageRequest = z.input<
  typeof GptImage2ImageToImageRequestSchema
>;
export type GptImage2ImageToImageRequestInput = GptImage2ImageToImageRequest;
export type GptImage2ImageToImageParsedRequest = z.output<
  typeof GptImage2ImageToImageRequestSchema
>;
export type GptImage2TextToImageAspectRatio = z.infer<
  typeof GptImage2TextToImageAspectRatioSchema
>;
export type GptImage2TextToImageResolution = z.infer<
  typeof GptImage2TextToImageResolutionSchema
>;
export type GptImage2TextToImageRequest = z.input<
  typeof GptImage2TextToImageRequestSchema
>;
export type GptImage2TextToImageRequestInput = GptImage2TextToImageRequest;
export type GptImage2TextToImageParsedRequest = z.output<
  typeof GptImage2TextToImageRequestSchema
>;
export type GptImage25AspectRatio = z.infer<typeof GptImage25AspectRatioSchema>;
export type GptImage25Resolution = z.infer<typeof GptImage25ResolutionSchema>;
export type GptImage25Background = z.infer<typeof GptImage25BackgroundSchema>;
export type GptImage25FlareTextToImageRequest = z.input<
  typeof GptImage25FlareTextToImageRequestSchema
>;
export type GptImage25FlareTextToImageRequestInput =
  GptImage25FlareTextToImageRequest;
export type GptImage25FlareTextToImageParsedRequest = z.output<
  typeof GptImage25FlareTextToImageRequestSchema
>;
export type GptImage25FlareImageToImageRequest = z.input<
  typeof GptImage25FlareImageToImageRequestSchema
>;
export type GptImage25FlareImageToImageRequestInput =
  GptImage25FlareImageToImageRequest;
export type GptImage25FlareImageToImageParsedRequest = z.output<
  typeof GptImage25FlareImageToImageRequestSchema
>;
export type GptImage25SunburstTextToImageRequest = z.input<
  typeof GptImage25SunburstTextToImageRequestSchema
>;
export type GptImage25SunburstTextToImageRequestInput =
  GptImage25SunburstTextToImageRequest;
export type GptImage25SunburstTextToImageParsedRequest = z.output<
  typeof GptImage25SunburstTextToImageRequestSchema
>;
export type GptImage25SunburstImageToImageRequest = z.input<
  typeof GptImage25SunburstImageToImageRequestSchema
>;
export type GptImage25SunburstImageToImageRequestInput =
  GptImage25SunburstImageToImageRequest;
export type GptImage25SunburstImageToImageParsedRequest = z.output<
  typeof GptImage25SunburstImageToImageRequestSchema
>;
export type GptImage26AspectRatio = z.infer<typeof GptImage26AspectRatioSchema>;
export type GptImage26Resolution = z.infer<typeof GptImage26ResolutionSchema>;
export type GptImage26Quality = z.infer<typeof GptImage26QualitySchema>;
export type GptImage26Background = z.infer<typeof GptImage26BackgroundSchema>;
export type GptImage26OutputFormat = z.infer<
  typeof GptImage26OutputFormatSchema
>;
export type GptImage26Complexity = z.infer<typeof GptImage26ComplexitySchema>;
export type GptImage26Moderation = z.infer<typeof GptImage26ModerationSchema>;
export type GptImage26SvgModel = z.infer<typeof GptImage26SvgModelSchema>;
export type GptImage26SunburstTextToImageRequest = z.input<
  typeof GptImage26SunburstTextToImageRequestSchema
>;
export type GptImage26SunburstTextToImageRequestInput =
  GptImage26SunburstTextToImageRequest;
export type GptImage26SunburstTextToImageParsedRequest = z.output<
  typeof GptImage26SunburstTextToImageRequestSchema
>;
export type GptImage26SunburstImageToImageRequest = z.input<
  typeof GptImage26SunburstImageToImageRequestSchema
>;
export type GptImage26SunburstImageToImageRequestInput =
  GptImage26SunburstImageToImageRequest;
export type GptImage26SunburstImageToImageParsedRequest = z.output<
  typeof GptImage26SunburstImageToImageRequestSchema
>;
export type GptImage26FlareTextToImageRequest = z.input<
  typeof GptImage26FlareTextToImageRequestSchema
>;
export type GptImage26FlareTextToImageRequestInput =
  GptImage26FlareTextToImageRequest;
export type GptImage26FlareTextToImageParsedRequest = z.output<
  typeof GptImage26FlareTextToImageRequestSchema
>;
export type GptImage26FlareImageToImageRequest = z.input<
  typeof GptImage26FlareImageToImageRequestSchema
>;
export type GptImage26FlareImageToImageRequestInput =
  GptImage26FlareImageToImageRequest;
export type GptImage26FlareImageToImageParsedRequest = z.output<
  typeof GptImage26FlareImageToImageRequestSchema
>;
export type GptImage26EconomyAspectRatio = z.infer<
  typeof GptImage26EconomyAspectRatioSchema
>;
export type GptImage26EconomyOutputFormat = z.infer<
  typeof GptImage26EconomyOutputFormatSchema
>;
export type GptImage26EconomyFrameCount = z.infer<
  typeof GptImage26EconomyFrameCountSchema
>;
export type GptImage26EconomyTextToImageRequest = z.input<
  typeof GptImage26EconomyTextToImageRequestSchema
>;
export type GptImage26EconomyTextToImageRequestInput =
  GptImage26EconomyTextToImageRequest;
export type GptImage26EconomyTextToImageParsedRequest = z.output<
  typeof GptImage26EconomyTextToImageRequestSchema
>;
export type GptImage26EconomyImageToImageOutputFormat = z.infer<
  typeof GptImage26EconomyImageToImageOutputFormatSchema
>;
export type GptImage26EconomyImageToImageRequest = z.input<
  typeof GptImage26EconomyImageToImageRequestSchema
>;
export type GptImage26EconomyImageToImageRequestInput =
  GptImage26EconomyImageToImageRequest;
export type GptImage26EconomyImageToImageParsedRequest = z.output<
  typeof GptImage26EconomyImageToImageRequestSchema
>;
export type SeedreamImageToImageRequest = z.input<
  typeof SeedreamImageToImageRequestSchema
>;
export type SeedreamImageToImageRequestInput = SeedreamImageToImageRequest;
export type SeedreamImageToImageParsedRequest = z.output<
  typeof SeedreamImageToImageRequestSchema
>;
export type SeedreamTextToImageRequest = z.input<
  typeof SeedreamTextToImageRequestSchema
>;
export type SeedreamTextToImageRequestInput = SeedreamTextToImageRequest;
export type SeedreamTextToImageParsedRequest = z.output<
  typeof SeedreamTextToImageRequestSchema
>;
export type SeedreamProImageToImageRequest = z.input<
  typeof SeedreamProImageToImageRequestSchema
>;
export type SeedreamProImageToImageRequestInput =
  SeedreamProImageToImageRequest;
export type SeedreamProImageToImageParsedRequest = z.output<
  typeof SeedreamProImageToImageRequestSchema
>;
export type SeedreamProTextToImageRequest = z.input<
  typeof SeedreamProTextToImageRequestSchema
>;
export type SeedreamProTextToImageRequestInput = SeedreamProTextToImageRequest;
export type SeedreamProTextToImageParsedRequest = z.output<
  typeof SeedreamProTextToImageRequestSchema
>;
export type SeedreamProLayerDecompositionRequest = z.input<
  typeof SeedreamProLayerDecompositionRequestSchema
>;
export type SeedreamProLayerDecompositionRequestInput =
  SeedreamProLayerDecompositionRequest;
export type SeedreamProLayerDecompositionParsedRequest = z.output<
  typeof SeedreamProLayerDecompositionRequestSchema
>;
export type Seedream45TextToImageRequest = z.input<
  typeof Seedream45TextToImageRequestSchema
>;
export type Seedream45TextToImageRequestInput = Seedream45TextToImageRequest;
export type Seedream45TextToImageParsedRequest = z.output<
  typeof Seedream45TextToImageRequestSchema
>;
export type Seedream45EditRequest = z.input<typeof Seedream45EditRequestSchema>;
export type Seedream45EditRequestInput = Seedream45EditRequest;
export type Seedream45EditParsedRequest = z.output<
  typeof Seedream45EditRequestSchema
>;
export type PixverseV6TextToVideoInput = z.infer<
  typeof PixverseV6TextToVideoInputSchema
>;
export type PixverseV6TextToVideoRequest = z.input<
  typeof PixverseV6TextToVideoRequestSchema
>;
export type PixverseV6TextToVideoRequestInput = PixverseV6TextToVideoRequest;
export type PixverseV6TextToVideoParsedRequest = z.output<
  typeof PixverseV6TextToVideoRequestSchema
>;
export type PixverseV6ImageToVideoInput = z.infer<
  typeof PixverseV6ImageToVideoInputSchema
>;
export type PixverseV6ImageToVideoRequest = z.input<
  typeof PixverseV6ImageToVideoRequestSchema
>;
export type PixverseV6ImageToVideoRequestInput = PixverseV6ImageToVideoRequest;
export type PixverseV6ImageToVideoParsedRequest = z.output<
  typeof PixverseV6ImageToVideoRequestSchema
>;
export type PixverseV6TransitionInput = z.infer<
  typeof PixverseV6TransitionInputSchema
>;
export type PixverseV6TransitionRequest = z.input<
  typeof PixverseV6TransitionRequestSchema
>;
export type PixverseV6TransitionRequestInput = PixverseV6TransitionRequest;
export type PixverseV6TransitionParsedRequest = z.output<
  typeof PixverseV6TransitionRequestSchema
>;
export type PixverseV6ExtendInput = z.infer<typeof PixverseV6ExtendInputSchema>;
export type PixverseV6ExtendRequest = z.input<
  typeof PixverseV6ExtendRequestSchema
>;
export type PixverseV6ExtendRequestInput = PixverseV6ExtendRequest;
export type PixverseV6ExtendParsedRequest = z.output<
  typeof PixverseV6ExtendRequestSchema
>;
export type PixverseV6ReferenceToVideoInput = z.infer<
  typeof PixverseV6ReferenceToVideoInputSchema
>;
export type PixverseV6ReferenceToVideoRequest = z.input<
  typeof PixverseV6ReferenceToVideoRequestSchema
>;
export type PixverseV6ReferenceToVideoRequestInput =
  PixverseV6ReferenceToVideoRequest;
export type PixverseV6ReferenceToVideoParsedRequest = z.output<
  typeof PixverseV6ReferenceToVideoRequestSchema
>;
export type PixverseV6MaxTextToVideoInput = z.input<
  typeof PixverseV6MaxTextToVideoInputSchema
>;
export type PixverseV6MaxTextToVideoParsedInput = z.output<
  typeof PixverseV6MaxTextToVideoInputSchema
>;
export type PixverseV6MaxTextToVideoRequest = z.input<
  typeof PixverseV6MaxTextToVideoRequestSchema
>;
export type PixverseV6MaxTextToVideoRequestInput =
  PixverseV6MaxTextToVideoRequest;
export type PixverseV6MaxTextToVideoParsedRequest = z.output<
  typeof PixverseV6MaxTextToVideoRequestSchema
>;
export type PixverseV6MaxImageToVideoInput = z.input<
  typeof PixverseV6MaxImageToVideoInputSchema
>;
export type PixverseV6MaxImageToVideoParsedInput = z.output<
  typeof PixverseV6MaxImageToVideoInputSchema
>;
export type PixverseV6MaxImageToVideoRequest = z.input<
  typeof PixverseV6MaxImageToVideoRequestSchema
>;
export type PixverseV6MaxImageToVideoRequestInput =
  PixverseV6MaxImageToVideoRequest;
export type PixverseV6MaxImageToVideoParsedRequest = z.output<
  typeof PixverseV6MaxImageToVideoRequestSchema
>;
export type PixverseV7Quality = z.infer<typeof PixverseV7QualitySchema>;
export type PixverseV7TextToVideoInput = z.input<
  typeof PixverseV7TextToVideoInputSchema
>;
export type PixverseV7TextToVideoParsedInput = z.output<
  typeof PixverseV7TextToVideoInputSchema
>;
export type PixverseV7TextToVideoRequest = z.input<
  typeof PixverseV7TextToVideoRequestSchema
>;
export type PixverseV7TextToVideoRequestInput = PixverseV7TextToVideoRequest;
export type PixverseV7TextToVideoParsedRequest = z.output<
  typeof PixverseV7TextToVideoRequestSchema
>;
export type PixverseV7ImageToVideoInput = z.input<
  typeof PixverseV7ImageToVideoInputSchema
>;
export type PixverseV7ImageToVideoParsedInput = z.output<
  typeof PixverseV7ImageToVideoInputSchema
>;
export type PixverseV7ImageToVideoRequest = z.input<
  typeof PixverseV7ImageToVideoRequestSchema
>;
export type PixverseV7ImageToVideoRequestInput = PixverseV7ImageToVideoRequest;
export type PixverseV7ImageToVideoParsedRequest = z.output<
  typeof PixverseV7ImageToVideoRequestSchema
>;
export type PixverseV7ReferenceToVideoInput = z.input<
  typeof PixverseV7ReferenceToVideoInputSchema
>;
export type PixverseV7ReferenceToVideoParsedInput = z.output<
  typeof PixverseV7ReferenceToVideoInputSchema
>;
export type PixverseV7ReferenceToVideoRequest = z.input<
  typeof PixverseV7ReferenceToVideoRequestSchema
>;
export type PixverseV7ReferenceToVideoRequestInput =
  PixverseV7ReferenceToVideoRequest;
export type PixverseV7ReferenceToVideoParsedRequest = z.output<
  typeof PixverseV7ReferenceToVideoRequestSchema
>;
export type PixverseV6MaxTaskResultJson = z.infer<
  typeof PixverseV6MaxTaskResultJsonSchema
>;
export type MiniMaxH3TextToVideoInput = z.input<
  typeof MiniMaxH3TextToVideoInputSchema
>;
export type MiniMaxH3TextToVideoParsedInput = z.output<
  typeof MiniMaxH3TextToVideoInputSchema
>;
export type MiniMaxH3TextToVideoRequest = z.input<
  typeof MiniMaxH3TextToVideoRequestSchema
>;
export type MiniMaxH3TextToVideoRequestInput = MiniMaxH3TextToVideoRequest;
export type MiniMaxH3TextToVideoParsedRequest = z.output<
  typeof MiniMaxH3TextToVideoRequestSchema
>;
export type MiniMaxH3ImageToVideoInput = z.input<
  typeof MiniMaxH3ImageToVideoInputSchema
>;
export type MiniMaxH3ImageToVideoParsedInput = z.output<
  typeof MiniMaxH3ImageToVideoInputSchema
>;
export type MiniMaxH3ImageToVideoRequest = z.input<
  typeof MiniMaxH3ImageToVideoRequestSchema
>;
export type MiniMaxH3ImageToVideoRequestInput = MiniMaxH3ImageToVideoRequest;
export type MiniMaxH3ImageToVideoParsedRequest = z.output<
  typeof MiniMaxH3ImageToVideoRequestSchema
>;
export type MiniMaxH3ReferenceToVideoInput = z.input<
  typeof MiniMaxH3ReferenceToVideoInputSchema
>;
export type MiniMaxH3ReferenceToVideoParsedInput = z.output<
  typeof MiniMaxH3ReferenceToVideoInputSchema
>;
export type MiniMaxH3ReferenceToVideoRequest = z.input<
  typeof MiniMaxH3ReferenceToVideoRequestSchema
>;
export type MiniMaxH3ReferenceToVideoRequestInput =
  MiniMaxH3ReferenceToVideoRequest;
export type MiniMaxH3ReferenceToVideoParsedRequest = z.output<
  typeof MiniMaxH3ReferenceToVideoRequestSchema
>;
export type MiniMaxH3TextToImageRequest = z.input<
  typeof MiniMaxH3TextToImageRequestSchema
>;
export type MiniMaxH3TextToImageRequestInput = MiniMaxH3TextToImageRequest;
export type MiniMaxH3TextToImageParsedRequest = z.output<
  typeof MiniMaxH3TextToImageRequestSchema
>;
export type MiniMaxH3ImageEditRequest = z.input<
  typeof MiniMaxH3ImageEditRequestSchema
>;
export type MiniMaxH3ImageEditRequestInput = MiniMaxH3ImageEditRequest;
export type MiniMaxH3ImageEditParsedRequest = z.output<
  typeof MiniMaxH3ImageEditRequestSchema
>;
export type MiniMaxH3ImageTaskResultJson = z.infer<
  typeof MiniMaxH3ImageTaskResultJsonSchema
>;
export type GoogleGeminiTtsInput = z.input<typeof GoogleGeminiTtsInputSchema>;
export type GoogleGeminiTtsParsedInput = z.output<
  typeof GoogleGeminiTtsInputSchema
>;
export type GoogleGemini25ProTtsRequest = z.input<
  typeof GoogleGemini25ProTtsRequestSchema
>;
export type GoogleGemini25ProTtsRequestInput = GoogleGemini25ProTtsRequest;
export type GoogleGemini25ProTtsParsedRequest = z.output<
  typeof GoogleGemini25ProTtsRequestSchema
>;
export type GoogleGemini31FlashTtsRequest = z.input<
  typeof GoogleGemini31FlashTtsRequestSchema
>;
export type GoogleGemini31FlashTtsRequestInput = GoogleGemini31FlashTtsRequest;
export type GoogleGemini31FlashTtsParsedRequest = z.output<
  typeof GoogleGemini31FlashTtsRequestSchema
>;
export type GoogleImagen4AspectRatio = z.infer<
  typeof GoogleImagen4AspectRatioSchema
>;
export type GoogleImagen4Request = z.input<typeof GoogleImagen4RequestSchema>;
export type GoogleImagen4RequestInput = GoogleImagen4Request;
export type GoogleImagen4ParsedRequest = z.output<
  typeof GoogleImagen4RequestSchema
>;
export type GoogleImagen4FastRequest = z.input<
  typeof GoogleImagen4FastRequestSchema
>;
export type GoogleImagen4FastRequestInput = GoogleImagen4FastRequest;
export type GoogleImagen4FastParsedRequest = z.output<
  typeof GoogleImagen4FastRequestSchema
>;
export type GoogleImagen4UltraRequest = z.input<
  typeof GoogleImagen4UltraRequestSchema
>;
export type GoogleImagen4UltraRequestInput = GoogleImagen4UltraRequest;
export type GoogleImagen4UltraParsedRequest = z.output<
  typeof GoogleImagen4UltraRequestSchema
>;
export type GoogleNanoBananaAspectRatio = z.infer<
  typeof GoogleNanoBananaAspectRatioSchema
>;
export type GoogleNanoBananaOutputFormat = z.infer<
  typeof GoogleNanoBananaOutputFormatSchema
>;
export type GoogleNanoBananaRequest = z.input<
  typeof GoogleNanoBananaRequestSchema
>;
export type GoogleNanoBananaRequestInput = GoogleNanoBananaRequest;
export type GoogleNanoBananaParsedRequest = z.output<
  typeof GoogleNanoBananaRequestSchema
>;
export type GoogleNanoBananaEditRequest = z.input<
  typeof GoogleNanoBananaEditRequestSchema
>;
export type GoogleNanoBananaEditRequestInput = GoogleNanoBananaEditRequest;
export type GoogleNanoBananaEditParsedRequest = z.output<
  typeof GoogleNanoBananaEditRequestSchema
>;

export type TopazUpscaleFactor = z.infer<typeof TopazUpscaleFactorSchema>;
export type TopazImageUpscaleRequest = z.input<
  typeof TopazImageUpscaleRequestSchema
>;
export type TopazImageUpscaleRequestInput = TopazImageUpscaleRequest;
export type TopazImageUpscaleParsedRequest = z.output<
  typeof TopazImageUpscaleRequestSchema
>;
export type TopazVideoUpscaleRequest = z.input<
  typeof TopazVideoUpscaleRequestSchema
>;
export type TopazVideoUpscaleRequestInput = TopazVideoUpscaleRequest;
export type TopazVideoUpscaleParsedRequest = z.output<
  typeof TopazVideoUpscaleRequestSchema
>;
export type KieImageUpscaleFactor = z.infer<typeof KieImageUpscaleFactorSchema>;
export type KieImageUpscaleRequest = z.input<
  typeof KieImageUpscaleRequestSchema
>;
export type KieImageUpscaleRequestInput = KieImageUpscaleRequest;
export type KieImageUpscaleParsedRequest = z.output<
  typeof KieImageUpscaleRequestSchema
>;
export type KieVideoUpscaleResolution = z.infer<
  typeof KieVideoUpscaleResolutionSchema
>;
export type KieVideoUpscaleRequest = z.input<
  typeof KieVideoUpscaleRequestSchema
>;
export type KieVideoUpscaleRequestInput = KieVideoUpscaleRequest;
export type KieVideoUpscaleParsedRequest = z.output<
  typeof KieVideoUpscaleRequestSchema
>;
export type InfinitalkFromAudioResolution = z.infer<
  typeof InfinitalkFromAudioResolutionSchema
>;
export type InfinitalkFromAudioRequest = z.input<
  typeof InfinitalkFromAudioRequestSchema
>;
export type InfinitalkFromAudioRequestInput = InfinitalkFromAudioRequest;
export type InfinitalkFromAudioParsedRequest = z.output<
  typeof InfinitalkFromAudioRequestSchema
>;
export type ZImageAspectRatio = z.infer<typeof ZImageAspectRatioSchema>;
export type ZImageRequest = z.input<typeof ZImageRequestSchema>;
export type ZImageRequestInput = ZImageRequest;
export type ZImageParsedRequest = z.output<typeof ZImageRequestSchema>;
export type Flux2TextToImageAspectRatio = z.infer<
  typeof Flux2TextToImageAspectRatioSchema
>;
export type Flux2ImageToImageAspectRatio = z.infer<
  typeof Flux2ImageToImageAspectRatioSchema
>;
export type Flux2Resolution = z.infer<typeof Flux2ResolutionSchema>;
export type Flux2ProTextToImageRequest = z.input<
  typeof Flux2ProTextToImageRequestSchema
>;
export type Flux2ProTextToImageRequestInput = Flux2ProTextToImageRequest;
export type Flux2ProTextToImageParsedRequest = z.output<
  typeof Flux2ProTextToImageRequestSchema
>;
export type Flux2FlexTextToImageRequest = z.input<
  typeof Flux2FlexTextToImageRequestSchema
>;
export type Flux2FlexTextToImageRequestInput = Flux2FlexTextToImageRequest;
export type Flux2FlexTextToImageParsedRequest = z.output<
  typeof Flux2FlexTextToImageRequestSchema
>;
export type Flux2ProImageToImageRequest = z.input<
  typeof Flux2ProImageToImageRequestSchema
>;
export type Flux2ProImageToImageRequestInput = Flux2ProImageToImageRequest;
export type Flux2ProImageToImageParsedRequest = z.output<
  typeof Flux2ProImageToImageRequestSchema
>;
export type Flux2FlexImageToImageRequest = z.input<
  typeof Flux2FlexImageToImageRequestSchema
>;
export type Flux2FlexImageToImageRequestInput = Flux2FlexImageToImageRequest;
export type Flux2FlexImageToImageParsedRequest = z.output<
  typeof Flux2FlexImageToImageRequestSchema
>;
export type IdeogramRenderingSpeed = z.infer<
  typeof IdeogramRenderingSpeedSchema
>;
export type IdeogramImageSize = z.infer<typeof IdeogramImageSizeSchema>;
export type IdeogramNumImages = z.infer<typeof IdeogramNumImagesSchema>;
export type IdeogramV3Style = z.infer<typeof IdeogramV3StyleSchema>;
export type IdeogramCharacterStyle = z.infer<
  typeof IdeogramCharacterStyleSchema
>;
export type IdeogramV3TextToImageRequest = z.input<
  typeof IdeogramV3TextToImageRequestSchema
>;
export type IdeogramV3TextToImageRequestInput = IdeogramV3TextToImageRequest;
export type IdeogramV3TextToImageParsedRequest = z.output<
  typeof IdeogramV3TextToImageRequestSchema
>;
export type IdeogramV3EditRequest = z.input<typeof IdeogramV3EditRequestSchema>;
export type IdeogramV3EditRequestInput = IdeogramV3EditRequest;
export type IdeogramV3EditParsedRequest = z.output<
  typeof IdeogramV3EditRequestSchema
>;
export type IdeogramV3RemixRequest = z.input<
  typeof IdeogramV3RemixRequestSchema
>;
export type IdeogramV3RemixRequestInput = IdeogramV3RemixRequest;
export type IdeogramV3RemixParsedRequest = z.output<
  typeof IdeogramV3RemixRequestSchema
>;
export type IdeogramCharacterRequest = z.input<
  typeof IdeogramCharacterRequestSchema
>;
export type IdeogramCharacterRequestInput = IdeogramCharacterRequest;
export type IdeogramCharacterParsedRequest = z.output<
  typeof IdeogramCharacterRequestSchema
>;
export type IdeogramCharacterEditRequest = z.input<
  typeof IdeogramCharacterEditRequestSchema
>;
export type IdeogramCharacterEditRequestInput = IdeogramCharacterEditRequest;
export type IdeogramCharacterEditParsedRequest = z.output<
  typeof IdeogramCharacterEditRequestSchema
>;
export type IdeogramCharacterRemixRequest = z.input<
  typeof IdeogramCharacterRemixRequestSchema
>;
export type IdeogramCharacterRemixRequestInput = IdeogramCharacterRemixRequest;
export type IdeogramCharacterRemixParsedRequest = z.output<
  typeof IdeogramCharacterRemixRequestSchema
>;
export type HailuoDuration = z.infer<typeof HailuoDurationSchema>;
export type Hailuo02StandardResolution = z.infer<
  typeof Hailuo02StandardResolutionSchema
>;
export type Hailuo23Resolution = z.infer<typeof Hailuo23ResolutionSchema>;
export type Hailuo02TextToVideoProRequest = z.input<
  typeof Hailuo02TextToVideoProRequestSchema
>;
export type Hailuo02TextToVideoProRequestInput = Hailuo02TextToVideoProRequest;
export type Hailuo02TextToVideoProParsedRequest = z.output<
  typeof Hailuo02TextToVideoProRequestSchema
>;
export type Hailuo02TextToVideoStandardRequest = z.input<
  typeof Hailuo02TextToVideoStandardRequestSchema
>;
export type Hailuo02TextToVideoStandardRequestInput =
  Hailuo02TextToVideoStandardRequest;
export type Hailuo02TextToVideoStandardParsedRequest = z.output<
  typeof Hailuo02TextToVideoStandardRequestSchema
>;
export type Hailuo02ImageToVideoProRequest = z.input<
  typeof Hailuo02ImageToVideoProRequestSchema
>;
export type Hailuo02ImageToVideoProRequestInput =
  Hailuo02ImageToVideoProRequest;
export type Hailuo02ImageToVideoProParsedRequest = z.output<
  typeof Hailuo02ImageToVideoProRequestSchema
>;
export type Hailuo02ImageToVideoStandardRequest = z.input<
  typeof Hailuo02ImageToVideoStandardRequestSchema
>;
export type Hailuo02ImageToVideoStandardRequestInput =
  Hailuo02ImageToVideoStandardRequest;
export type Hailuo02ImageToVideoStandardParsedRequest = z.output<
  typeof Hailuo02ImageToVideoStandardRequestSchema
>;
export type Hailuo23ImageToVideoProRequest = z.input<
  typeof Hailuo23ImageToVideoProRequestSchema
>;
export type Hailuo23ImageToVideoProRequestInput =
  Hailuo23ImageToVideoProRequest;
export type Hailuo23ImageToVideoProParsedRequest = z.output<
  typeof Hailuo23ImageToVideoProRequestSchema
>;
export type Hailuo23ImageToVideoStandardRequest = z.input<
  typeof Hailuo23ImageToVideoStandardRequestSchema
>;
export type Hailuo23ImageToVideoStandardRequestInput =
  Hailuo23ImageToVideoStandardRequest;
export type Hailuo23ImageToVideoStandardParsedRequest = z.output<
  typeof Hailuo23ImageToVideoStandardRequestSchema
>;
export type Wan27ImageToVideoRequest = z.input<
  typeof Wan27ImageToVideoRequestSchema
>;
export type Wan27ImageToVideoRequestInput = Wan27ImageToVideoRequest;
export type Wan27ImageToVideoParsedRequest = z.output<
  typeof Wan27ImageToVideoRequestSchema
>;
export type Wan27TextToVideoRequest = z.input<
  typeof Wan27TextToVideoRequestSchema
>;
export type Wan27TextToVideoRequestInput = Wan27TextToVideoRequest;
export type Wan27TextToVideoParsedRequest = z.output<
  typeof Wan27TextToVideoRequestSchema
>;
export type Wan27RefToVideoRequest = z.input<
  typeof Wan27RefToVideoRequestSchema
>;
export type Wan27RefToVideoRequestInput = Wan27RefToVideoRequest;
export type Wan27RefToVideoParsedRequest = z.output<
  typeof Wan27RefToVideoRequestSchema
>;
export type Wan27VideoEditRequest = z.input<typeof Wan27VideoEditRequestSchema>;
export type Wan27VideoEditRequestInput = Wan27VideoEditRequest;
export type Wan27VideoEditParsedRequest = z.output<
  typeof Wan27VideoEditRequestSchema
>;
export type Wan27ImageRequest = z.input<typeof Wan27ImageRequestSchema>;
export type Wan27ImageRequestInput = Wan27ImageRequest;
export type Wan27ImageParsedRequest = z.output<typeof Wan27ImageRequestSchema>;
export type Wan27ImageProRequest = z.input<typeof Wan27ImageProRequestSchema>;
export type Wan27ImageProRequestInput = Wan27ImageProRequest;
export type Wan27ImageProParsedRequest = z.output<
  typeof Wan27ImageProRequestSchema
>;
export type Wan22A14bTurboResolution = z.infer<
  typeof Wan22A14bTurboResolutionSchema
>;
export type Wan22A14bTurboAcceleration = z.infer<
  typeof Wan22A14bTurboAccelerationSchema
>;
export type Wan22A14bTurboAspectRatio = z.infer<
  typeof Wan22A14bTurboAspectRatioSchema
>;
export type Wan22ExtendedResolution = z.infer<
  typeof Wan22ExtendedResolutionSchema
>;
export type Wan25Duration = z.infer<typeof Wan25DurationSchema>;
export type Wan25Resolution = z.infer<typeof Wan25ResolutionSchema>;
export type Wan25AspectRatio = z.infer<typeof Wan25AspectRatioSchema>;
export type Wan26Duration = z.infer<typeof Wan26DurationSchema>;
export type Wan26VideoDuration = z.infer<typeof Wan26VideoDurationSchema>;
export type Wan26Resolution = z.infer<typeof Wan26ResolutionSchema>;
export type Wan22A14bImageToVideoTurboRequest = z.input<
  typeof Wan22A14bImageToVideoTurboRequestSchema
>;
export type Wan22A14bImageToVideoTurboRequestInput =
  Wan22A14bImageToVideoTurboRequest;
export type Wan22A14bImageToVideoTurboParsedRequest = z.output<
  typeof Wan22A14bImageToVideoTurboRequestSchema
>;
export type Wan22A14bSpeechToVideoTurboRequest = z.input<
  typeof Wan22A14bSpeechToVideoTurboRequestSchema
>;
export type Wan22A14bSpeechToVideoTurboRequestInput =
  Wan22A14bSpeechToVideoTurboRequest;
export type Wan22A14bSpeechToVideoTurboParsedRequest = z.output<
  typeof Wan22A14bSpeechToVideoTurboRequestSchema
>;
export type Wan22A14bTextToVideoTurboRequest = z.input<
  typeof Wan22A14bTextToVideoTurboRequestSchema
>;
export type Wan22A14bTextToVideoTurboRequestInput =
  Wan22A14bTextToVideoTurboRequest;
export type Wan22A14bTextToVideoTurboParsedRequest = z.output<
  typeof Wan22A14bTextToVideoTurboRequestSchema
>;
export type Wan22AnimateMoveRequest = z.input<
  typeof Wan22AnimateMoveRequestSchema
>;
export type Wan22AnimateMoveRequestInput = Wan22AnimateMoveRequest;
export type Wan22AnimateMoveParsedRequest = z.output<
  typeof Wan22AnimateMoveRequestSchema
>;
export type Wan22AnimateReplaceRequest = z.input<
  typeof Wan22AnimateReplaceRequestSchema
>;
export type Wan22AnimateReplaceRequestInput = Wan22AnimateReplaceRequest;
export type Wan22AnimateReplaceParsedRequest = z.output<
  typeof Wan22AnimateReplaceRequestSchema
>;
export type Wan25ImageToVideoRequest = z.input<
  typeof Wan25ImageToVideoRequestSchema
>;
export type Wan25ImageToVideoRequestInput = Wan25ImageToVideoRequest;
export type Wan25ImageToVideoParsedRequest = z.output<
  typeof Wan25ImageToVideoRequestSchema
>;
export type Wan25TextToVideoRequest = z.input<
  typeof Wan25TextToVideoRequestSchema
>;
export type Wan25TextToVideoRequestInput = Wan25TextToVideoRequest;
export type Wan25TextToVideoParsedRequest = z.output<
  typeof Wan25TextToVideoRequestSchema
>;
export type Wan26FlashImageToVideoRequest = z.input<
  typeof Wan26FlashImageToVideoRequestSchema
>;
export type Wan26FlashImageToVideoRequestInput = Wan26FlashImageToVideoRequest;
export type Wan26FlashImageToVideoParsedRequest = z.output<
  typeof Wan26FlashImageToVideoRequestSchema
>;
export type Wan26FlashVideoToVideoRequest = z.input<
  typeof Wan26FlashVideoToVideoRequestSchema
>;
export type Wan26FlashVideoToVideoRequestInput = Wan26FlashVideoToVideoRequest;
export type Wan26FlashVideoToVideoParsedRequest = z.output<
  typeof Wan26FlashVideoToVideoRequestSchema
>;
export type Wan26ImageToVideoRequest = z.input<
  typeof Wan26ImageToVideoRequestSchema
>;
export type Wan26ImageToVideoRequestInput = Wan26ImageToVideoRequest;
export type Wan26ImageToVideoParsedRequest = z.output<
  typeof Wan26ImageToVideoRequestSchema
>;
export type Wan26TextToVideoRequest = z.input<
  typeof Wan26TextToVideoRequestSchema
>;
export type Wan26TextToVideoRequestInput = Wan26TextToVideoRequest;
export type Wan26TextToVideoParsedRequest = z.output<
  typeof Wan26TextToVideoRequestSchema
>;
export type Wan26VideoToVideoRequest = z.input<
  typeof Wan26VideoToVideoRequestSchema
>;
export type Wan26VideoToVideoRequestInput = Wan26VideoToVideoRequest;
export type Wan26VideoToVideoParsedRequest = z.output<
  typeof Wan26VideoToVideoRequestSchema
>;
export type HappyHorseTextToVideoRequest = z.input<
  typeof HappyHorseTextToVideoRequestSchema
>;
export type HappyHorseTextToVideoRequestInput = HappyHorseTextToVideoRequest;
export type HappyHorseTextToVideoParsedRequest = z.output<
  typeof HappyHorseTextToVideoRequestSchema
>;
export type HappyHorseImageToVideoRequest = z.input<
  typeof HappyHorseImageToVideoRequestSchema
>;
export type HappyHorseImageToVideoRequestInput = HappyHorseImageToVideoRequest;
export type HappyHorseImageToVideoParsedRequest = z.output<
  typeof HappyHorseImageToVideoRequestSchema
>;
export type HappyHorseReferenceToVideoRequest = z.input<
  typeof HappyHorseReferenceToVideoRequestSchema
>;
export type HappyHorseReferenceToVideoRequestInput =
  HappyHorseReferenceToVideoRequest;
export type HappyHorseReferenceToVideoParsedRequest = z.output<
  typeof HappyHorseReferenceToVideoRequestSchema
>;
export type HappyHorseVideoEditRequest = z.input<
  typeof HappyHorseVideoEditRequestSchema
>;
export type HappyHorseVideoEditRequestInput = HappyHorseVideoEditRequest;
export type HappyHorseVideoEditParsedRequest = z.output<
  typeof HappyHorseVideoEditRequestSchema
>;
export type HappyHorse11TextToVideoRequest = z.input<
  typeof HappyHorse11TextToVideoRequestSchema
>;
export type HappyHorse11TextToVideoRequestInput =
  HappyHorse11TextToVideoRequest;
export type HappyHorse11TextToVideoParsedRequest = z.output<
  typeof HappyHorse11TextToVideoRequestSchema
>;
export type HappyHorse11ImageToVideoRequest = z.input<
  typeof HappyHorse11ImageToVideoRequestSchema
>;
export type HappyHorse11ImageToVideoRequestInput =
  HappyHorse11ImageToVideoRequest;
export type HappyHorse11ImageToVideoParsedRequest = z.output<
  typeof HappyHorse11ImageToVideoRequestSchema
>;
export type HappyHorse11ReferenceToVideoRequest = z.input<
  typeof HappyHorse11ReferenceToVideoRequestSchema
>;
export type HappyHorse11ReferenceToVideoRequestInput =
  HappyHorse11ReferenceToVideoRequest;
export type HappyHorse11ReferenceToVideoParsedRequest = z.output<
  typeof HappyHorse11ReferenceToVideoRequestSchema
>;
export type HappyHorse11CreateTaskResponse = z.infer<
  typeof HappyHorse11CreateTaskResponseSchema
>;
export type Omnihuman15Request = z.input<typeof Omnihuman15RequestSchema>;
export type Omnihuman15RequestInput = Omnihuman15Request;
export type Omnihuman15ParsedRequest = z.output<
  typeof Omnihuman15RequestSchema
>;
export type Omnihuman15HumanIdentificationRequest = z.input<
  typeof Omnihuman15HumanIdentificationRequestSchema
>;
export type Omnihuman15HumanIdentificationRequestInput =
  Omnihuman15HumanIdentificationRequest;
export type Omnihuman15HumanIdentificationParsedRequest = z.output<
  typeof Omnihuman15HumanIdentificationRequestSchema
>;
export type Omnihuman15SubjectDetectionRequest = z.input<
  typeof Omnihuman15SubjectDetectionRequestSchema
>;
export type Omnihuman15SubjectDetectionRequestInput =
  Omnihuman15SubjectDetectionRequest;
export type Omnihuman15SubjectDetectionParsedRequest = z.output<
  typeof Omnihuman15SubjectDetectionRequestSchema
>;
export type Omnihuman20Input = z.input<typeof Omnihuman20InputSchema>;
export type Omnihuman20ParsedInput = z.output<typeof Omnihuman20InputSchema>;
export type Omnihuman20Request = z.input<typeof Omnihuman20RequestSchema>;
export type Omnihuman20RequestInput = Omnihuman20Request;
export type Omnihuman20ParsedRequest = z.output<
  typeof Omnihuman20RequestSchema
>;
export type Omnihuman20TaskResultJson = z.infer<
  typeof Omnihuman20TaskResultJsonSchema
>;
export type LongcatAvatar16Resolution = z.infer<
  typeof LongcatAvatar16ResolutionSchema
>;
export type LongcatAvatar16Input = z.input<typeof LongcatAvatar16InputSchema>;
export type LongcatAvatar16ParsedInput = z.output<
  typeof LongcatAvatar16InputSchema
>;
export type LongcatAvatar16Request = z.input<
  typeof LongcatAvatar16RequestSchema
>;
export type LongcatAvatar16RequestInput = LongcatAvatar16Request;
export type LongcatAvatar16ParsedRequest = z.output<
  typeof LongcatAvatar16RequestSchema
>;
export type LongcatAvatar16TaskResultJson = z.infer<
  typeof LongcatAvatar16TaskResultJsonSchema
>;
export type NvidiaNemotron35TranscribeTargetLanguage = z.infer<
  typeof NvidiaNemotron35TranscribeTargetLanguageSchema
>;
export type NvidiaNemotron35TranscribeInput = z.input<
  typeof NvidiaNemotron35TranscribeInputSchema
>;
export type NvidiaNemotron35TranscribeParsedInput = z.output<
  typeof NvidiaNemotron35TranscribeInputSchema
>;
export type NvidiaNemotron35TranscribeRequest = z.input<
  typeof NvidiaNemotron35TranscribeRequestSchema
>;
export type NvidiaNemotron35TranscribeRequestInput =
  NvidiaNemotron35TranscribeRequest;
export type NvidiaNemotron35TranscribeParsedRequest = z.output<
  typeof NvidiaNemotron35TranscribeRequestSchema
>;
export type NvidiaNemotron35TranscribeResultObject = z.infer<
  typeof NvidiaNemotron35TranscribeResultObjectSchema
>;
export type NvidiaNemotron35TranscribeTaskResultJson = z.infer<
  typeof NvidiaNemotron35TranscribeTaskResultJsonSchema
>;
export type VolcengineVideoToVideoLipSyncRequest = z.input<
  typeof VolcengineVideoToVideoLipSyncRequestSchema
>;
export type VolcengineVideoToVideoLipSyncRequestInput =
  VolcengineVideoToVideoLipSyncRequest;
export type VolcengineVideoToVideoLipSyncParsedRequest = z.output<
  typeof VolcengineVideoToVideoLipSyncRequestSchema
>;
export type GeminiOmniVideoRequest = z.input<
  typeof GeminiOmniVideoRequestSchema
>;
export type GeminiOmniVideoRequestInput = GeminiOmniVideoRequest;
export type GeminiOmniVideoParsedRequest = z.output<
  typeof GeminiOmniVideoRequestSchema
>;
export type GoogleGeminiOmniFlash11Request = z.input<
  typeof GoogleGeminiOmniFlash11RequestSchema
>;
export type GoogleGeminiOmniFlash11RequestInput =
  GoogleGeminiOmniFlash11Request;
export type GoogleGeminiOmniFlash11ParsedRequest = z.output<
  typeof GoogleGeminiOmniFlash11RequestSchema
>;
export type GoogleGeminiOmniFlash12Request = z.input<
  typeof GoogleGeminiOmniFlash12RequestSchema
>;
export type GoogleGeminiOmniFlash12RequestInput =
  GoogleGeminiOmniFlash12Request;
export type GoogleGeminiOmniFlash12ParsedRequest = z.output<
  typeof GoogleGeminiOmniFlash12RequestSchema
>;
export type GoogleGeminiOmniFlash12ExtendRequest = z.input<
  typeof GoogleGeminiOmniFlash12ExtendRequestSchema
>;
export type GoogleGeminiOmniFlash12ExtendRequestInput =
  GoogleGeminiOmniFlash12ExtendRequest;
export type GoogleGeminiOmniFlash12ExtendParsedRequest = z.output<
  typeof GoogleGeminiOmniFlash12ExtendRequestSchema
>;
export type ElevenLabsAudioIsolationRequest = z.input<
  typeof ElevenLabsAudioIsolationRequestSchema
>;
export type ElevenLabsAudioIsolationRequestInput =
  ElevenLabsAudioIsolationRequest;
export type ElevenLabsAudioIsolationParsedRequest = z.output<
  typeof ElevenLabsAudioIsolationRequestSchema
>;
export type ElevenLabsTextToDialogueV3Request = z.input<
  typeof ElevenLabsTextToDialogueV3RequestSchema
>;
export type ElevenLabsTextToDialogueV3RequestInput =
  ElevenLabsTextToDialogueV3Request;
export type ElevenLabsTextToDialogueV3ParsedRequest = z.output<
  typeof ElevenLabsTextToDialogueV3RequestSchema
>;
export type ElevenLabsTextToSpeechMultilingualV2Request = z.input<
  typeof ElevenLabsTextToSpeechMultilingualV2RequestSchema
>;
export type ElevenLabsTextToSpeechMultilingualV2RequestInput =
  ElevenLabsTextToSpeechMultilingualV2Request;
export type ElevenLabsTextToSpeechMultilingualV2ParsedRequest = z.output<
  typeof ElevenLabsTextToSpeechMultilingualV2RequestSchema
>;
export type ElevenLabsTextToSpeechTurbo25Request = z.input<
  typeof ElevenLabsTextToSpeechTurbo25RequestSchema
>;
export type ElevenLabsTextToSpeechTurbo25RequestInput =
  ElevenLabsTextToSpeechTurbo25Request;
export type ElevenLabsTextToSpeechTurbo25ParsedRequest = z.output<
  typeof ElevenLabsTextToSpeechTurbo25RequestSchema
>;
export type ElevenLabsTextToSpeechV4Request = z.input<
  typeof ElevenLabsTextToSpeechV4RequestSchema
>;
export type ElevenLabsTextToSpeechV4RequestInput =
  ElevenLabsTextToSpeechV4Request;
export type ElevenLabsTextToSpeechV4ParsedRequest = z.output<
  typeof ElevenLabsTextToSpeechV4RequestSchema
>;
export type ElevenLabsTextToSpeechV4TurboRequest = z.input<
  typeof ElevenLabsTextToSpeechV4TurboRequestSchema
>;
export type ElevenLabsTextToSpeechV4TurboRequestInput =
  ElevenLabsTextToSpeechV4TurboRequest;
export type ElevenLabsTextToSpeechV4TurboParsedRequest = z.output<
  typeof ElevenLabsTextToSpeechV4TurboRequestSchema
>;
export type ElevenLabsTextToSpeechV4LanguageCode = z.infer<
  typeof ElevenLabsTextToSpeechV4LanguageCodeSchema
>;
export type ElevenLabsTextToSpeechV4AudioEffects = z.input<
  typeof ElevenLabsTextToSpeechV4AudioEffectsSchema
>;
export type ElevenLabsSoundEffectV2Request = z.input<
  typeof ElevenLabsSoundEffectV2RequestSchema
>;
export type ElevenLabsSoundEffectV2RequestInput =
  ElevenLabsSoundEffectV2Request;
export type ElevenLabsSoundEffectV2ParsedRequest = z.output<
  typeof ElevenLabsSoundEffectV2RequestSchema
>;
export type Wan27TaskResultJson = z.infer<typeof Wan27TaskResultJsonSchema>;
export type Wan27VideoResult = z.infer<typeof Wan27VideoResultSchema>;
export type Wan27ImageResult = z.infer<typeof Wan27ImageResultSchema>;
export type Seedance2MiniTaskResultJson = z.infer<
  typeof Seedance2MiniTaskResultJsonSchema
>;
export type Seedance2MiniRecordInfoData = z.infer<
  typeof Seedance2MiniRecordInfoDataSchema
>;
export type Seedance2MiniRecordInfoResponse = z.infer<
  typeof Seedance2MiniRecordInfoResponseSchema
>;
export type RecordInfoRequest = z.input<typeof RecordInfoRequestSchema>;
export type RecordInfoRequestInput = RecordInfoRequest;
export type Gpt4oImageRecordInfoResponseSchemaType = z.infer<
  typeof Gpt4oImageRecordInfoResponseSchema
>;
export type TaskResponseParsed = z.output<typeof TaskResponseSchema>;

export type UploadMediaRequest = z.input<typeof UploadMediaRequestSchema>;
export type UploadMediaRequestInput = UploadMediaRequest;
export type UploadMediaParsedRequest = z.output<
  typeof UploadMediaRequestSchema
>;
export type FileUrlUploadRequest = z.input<typeof FileUrlUploadRequestSchema>;
export type FileUrlUploadRequestInput = FileUrlUploadRequest;
export type FileUrlUploadParsedRequest = z.output<
  typeof FileUrlUploadRequestSchema
>;
export type FileBase64UploadRequest = z.input<
  typeof FileBase64UploadRequestSchema
>;
export type FileBase64UploadRequestInput = FileBase64UploadRequest;
export type FileBase64UploadParsedRequest = z.output<
  typeof FileBase64UploadRequestSchema
>;
export type DownloadUrlRequest = z.input<typeof DownloadUrlRequestSchema>;
export type DownloadUrlRequestInput = DownloadUrlRequest;
export type DownloadUrlParsedRequest = z.output<
  typeof DownloadUrlRequestSchema
>;
export type Gpt4oImageDownloadUrlRequest = z.input<
  typeof Gpt4oImageDownloadUrlRequestSchema
>;
export type Gpt4oImageDownloadUrlRequestInput = Gpt4oImageDownloadUrlRequest;
export type Gpt4oImageDownloadUrlParsedRequest = z.output<
  typeof Gpt4oImageDownloadUrlRequestSchema
>;
export type GeminiOmniAudioVoiceId = z.infer<
  typeof GeminiOmniAudioVoiceIdSchema
>;
export type GeminiOmniAudioCreateRequest = z.input<
  typeof GeminiOmniAudioCreateRequestSchema
>;
export type GeminiOmniAudioCreateRequestInput = GeminiOmniAudioCreateRequest;
export type GeminiOmniAudioCreateParsedRequest = z.output<
  typeof GeminiOmniAudioCreateRequestSchema
>;
export type GeminiOmniCharacterCreateRequest = z.input<
  typeof GeminiOmniCharacterCreateRequestSchema
>;
export type GeminiOmniCharacterCreateRequestInput =
  GeminiOmniCharacterCreateRequest;
export type GeminiOmniCharacterCreateParsedRequest = z.output<
  typeof GeminiOmniCharacterCreateRequestSchema
>;
export type GeminiOmniCharacterCreateData = z.output<
  typeof GeminiOmniCharacterCreateDataSchema
>;
export type GeminiOmniCharacterCreateResponse = z.output<
  typeof GeminiOmniCharacterCreateResponseSchema
>;
export type KieGeminiRole = z.infer<typeof KieGeminiRoleSchema>;
export type KieGeminiThinkingLevel = z.infer<
  typeof KieGeminiThinkingLevelSchema
>;
export type KieGeminiInlineData = z.infer<typeof KieGeminiInlineDataSchema>;
export type KieGeminiFileData = z.infer<typeof KieGeminiFileDataSchema>;
export type KieGeminiPart = z.infer<typeof KieGeminiPartSchema>;
export type KieGeminiContent = z.infer<typeof KieGeminiContentSchema>;
export type KieGeminiFunctionParameters = z.infer<
  typeof KieGeminiFunctionParametersSchema
>;
export type KieGeminiFunctionDeclaration = z.infer<
  typeof KieGeminiFunctionDeclarationSchema
>;
export type KieGeminiGoogleSearch = z.infer<typeof KieGeminiGoogleSearchSchema>;
export type KieGeminiGoogleSearchTool = z.infer<
  typeof KieGeminiGoogleSearchToolSchema
>;
export type KieGeminiFunctionDeclarationsTool = z.infer<
  typeof KieGeminiFunctionDeclarationsToolSchema
>;
export type KieGeminiTool = z.infer<typeof KieGeminiToolSchema>;
export type KieGeminiThinkingConfig = z.infer<
  typeof KieGeminiThinkingConfigSchema
>;
export type KieGeminiGenerationConfig = z.infer<
  typeof KieGeminiGenerationConfigSchema
>;
export type KieGemini36FlashStreamGenerateContentRequest = z.input<
  typeof KieGemini36FlashStreamGenerateContentRequestSchema
>;
export type KieGemini36FlashStreamGenerateContentParsedRequest = z.output<
  typeof KieGemini36FlashStreamGenerateContentRequestSchema
>;
export type KieGemini37FlashStreamGenerateContentRequest = z.input<
  typeof KieGemini37FlashStreamGenerateContentRequestSchema
>;
export type KieGemini37FlashStreamGenerateContentParsedRequest = z.output<
  typeof KieGemini37FlashStreamGenerateContentRequestSchema
>;
export type KieGemini38FlashStreamGenerateContentRequest = z.input<
  typeof KieGemini38FlashStreamGenerateContentRequestSchema
>;
export type KieGemini38FlashStreamGenerateContentParsedRequest = z.output<
  typeof KieGemini38FlashStreamGenerateContentRequestSchema
>;
export type KieGemini4NeonThinkingLevel = z.infer<
  typeof KieGemini4NeonThinkingLevelSchema
>;
export type KieGemini4NeonThinkingConfig = z.infer<
  typeof KieGemini4NeonThinkingConfigSchema
>;
export type KieGemini4NeonGenerationConfig = z.infer<
  typeof KieGemini4NeonGenerationConfigSchema
>;
export type KieGemini4NeonStreamGenerateContentRequest = z.input<
  typeof KieGemini4NeonStreamGenerateContentRequestSchema
>;
export type KieGemini4NeonStreamGenerateContentParsedRequest = z.output<
  typeof KieGemini4NeonStreamGenerateContentRequestSchema
>;
export type KieOptions = z.infer<typeof KieOptionsSchema>;

export type MediaGenerationRequest = z.input<
  typeof MediaGenerationRequestSchema
>;
export type MediaGenerationRequestInput = MediaGenerationRequest;
export type MediaGenerationParsedRequest = z.output<
  typeof MediaGenerationRequestSchema
>;

export type SeedreamFlashTextToImageRequest = z.input<
  typeof SeedreamFlashTextToImageRequestSchema
>;
export type SeedreamFlashTextToImageRequestInput =
  SeedreamFlashTextToImageRequest;
export type SeedreamFlashTextToImageParsedRequest = z.output<
  typeof SeedreamFlashTextToImageRequestSchema
>;

export type SeedreamFlashImageToImageRequest = z.input<
  typeof SeedreamFlashImageToImageRequestSchema
>;
export type SeedreamFlashImageToImageRequestInput =
  SeedreamFlashImageToImageRequest;
export type SeedreamFlashImageToImageParsedRequest = z.output<
  typeof SeedreamFlashImageToImageRequestSchema
>;

export type SeedreamFlashLayerDecompositionRequest = z.input<
  typeof SeedreamFlashLayerDecompositionRequestSchema
>;
export type SeedreamFlashLayerDecompositionRequestInput =
  SeedreamFlashLayerDecompositionRequest;
export type SeedreamFlashLayerDecompositionParsedRequest = z.output<
  typeof SeedreamFlashLayerDecompositionRequestSchema
>;

export type Seedream55Size = z.infer<typeof Seedream55SizeSchema>;
export type Seedream55OutputFormat = z.infer<
  typeof Seedream55OutputFormatSchema
>;
export type Seedream55Background = z.infer<typeof Seedream55BackgroundSchema>;
export type Seedream55ImageToImageRequest = z.input<
  typeof Seedream55ImageToImageRequestSchema
>;
export type Seedream55ImageToImageRequestInput = Seedream55ImageToImageRequest;
export type Seedream55ImageToImageParsedRequest = z.output<
  typeof Seedream55ImageToImageRequestSchema
>;
export type Seedream55TextToImageRequest = z.input<
  typeof Seedream55TextToImageRequestSchema
>;
export type Seedream55TextToImageRequestInput = Seedream55TextToImageRequest;
export type Seedream55TextToImageParsedRequest = z.output<
  typeof Seedream55TextToImageRequestSchema
>;
export type Seedream55LayerDecompositionRequest = z.input<
  typeof Seedream55LayerDecompositionRequestSchema
>;
export type Seedream55LayerDecompositionRequestInput =
  Seedream55LayerDecompositionRequest;
export type Seedream55LayerDecompositionParsedRequest = z.output<
  typeof Seedream55LayerDecompositionRequestSchema
>;

export type GoogleGemini38FlashTtsRequest = z.input<
  typeof GoogleGemini38FlashTtsRequestSchema
>;
export type GoogleGemini38FlashTtsRequestInput = GoogleGemini38FlashTtsRequest;
export type GoogleGemini38FlashTtsParsedRequest = z.output<
  typeof GoogleGemini38FlashTtsRequestSchema
>;

export type GoogleGemini38FlashLiteTtsRequest = z.input<
  typeof GoogleGemini38FlashLiteTtsRequestSchema
>;
export type GoogleGemini38FlashLiteTtsRequestInput =
  GoogleGemini38FlashLiteTtsRequest;
export type GoogleGemini38FlashLiteTtsParsedRequest = z.output<
  typeof GoogleGemini38FlashLiteTtsRequestSchema
>;

export type ViduQ4Resolution = z.infer<typeof ViduQ4ResolutionSchema>;
export type ViduQ4Duration = z.infer<typeof ViduQ4DurationSchema>;
export type ViduQ4ImageToVideoRequest = z.input<
  typeof ViduQ4ImageToVideoRequestSchema
>;
export type ViduQ4ImageToVideoRequestInput = ViduQ4ImageToVideoRequest;
export type ViduQ4ImageToVideoParsedRequest = z.output<
  typeof ViduQ4ImageToVideoRequestSchema
>;

export type Ltx25Fps = z.infer<typeof Ltx25FpsSchema>;
export type Ltx25AspectRatio = z.infer<typeof Ltx25AspectRatioSchema>;
export type Ltx25FastResolution = z.infer<typeof Ltx25FastResolutionSchema>;
export type Ltx25FastDuration = z.infer<typeof Ltx25FastDurationSchema>;
export type Ltx25FastTextToVideoInput = z.infer<
  typeof Ltx25FastTextToVideoInputSchema
>;
export type Ltx25FastTextToVideoRequest = z.input<
  typeof Ltx25FastTextToVideoRequestSchema
>;
export type Ltx25FastTextToVideoRequestInput = Ltx25FastTextToVideoRequest;
export type Ltx25FastTextToVideoParsedRequest = z.output<
  typeof Ltx25FastTextToVideoRequestSchema
>;
export type Ltx25FastImageToVideoInput = z.infer<
  typeof Ltx25FastImageToVideoInputSchema
>;
export type Ltx25FastImageToVideoRequest = z.input<
  typeof Ltx25FastImageToVideoRequestSchema
>;
export type Ltx25FastImageToVideoRequestInput = Ltx25FastImageToVideoRequest;
export type Ltx25FastImageToVideoParsedRequest = z.output<
  typeof Ltx25FastImageToVideoRequestSchema
>;
export type Ltx25FastAudioToVideoInput = z.infer<
  typeof Ltx25FastAudioToVideoInputSchema
>;
export type Ltx25FastAudioToVideoRequest = z.input<
  typeof Ltx25FastAudioToVideoRequestSchema
>;
export type Ltx25FastAudioToVideoRequestInput = Ltx25FastAudioToVideoRequest;
export type Ltx25FastAudioToVideoParsedRequest = z.output<
  typeof Ltx25FastAudioToVideoRequestSchema
>;
export type Ltx25ProResolution = z.infer<typeof Ltx25ProResolutionSchema>;
export type Ltx25ProDuration = z.infer<typeof Ltx25ProDurationSchema>;
export type Ltx25ProTextToVideoInput = z.infer<
  typeof Ltx25ProTextToVideoInputSchema
>;
export type Ltx25ProTextToVideoRequest = z.input<
  typeof Ltx25ProTextToVideoRequestSchema
>;
export type Ltx25ProTextToVideoRequestInput = Ltx25ProTextToVideoRequest;
export type Ltx25ProTextToVideoParsedRequest = z.output<
  typeof Ltx25ProTextToVideoRequestSchema
>;
export type Ltx25ProImageToVideoInput = z.infer<
  typeof Ltx25ProImageToVideoInputSchema
>;
export type Ltx25ProImageToVideoRequest = z.input<
  typeof Ltx25ProImageToVideoRequestSchema
>;
export type Ltx25ProImageToVideoRequestInput = Ltx25ProImageToVideoRequest;
export type Ltx25ProImageToVideoParsedRequest = z.output<
  typeof Ltx25ProImageToVideoRequestSchema
>;
export type HappyWanResolution = z.infer<typeof HappyWanResolutionSchema>;
export type HappyWanVideoPrimeResolution = z.infer<
  typeof HappyWanVideoPrimeResolutionSchema
>;
export type HappyWanVideoPrimeDynamicRange = z.infer<
  typeof HappyWanVideoPrimeDynamicRangeSchema
>;
export type HappyWanAspectRatio = z.infer<typeof HappyWanAspectRatioSchema>;
export type HappyWanVideoPrimeAspectRatio = z.infer<
  typeof HappyWanVideoPrimeAspectRatioSchema
>;
export type HappyWanDuration = z.infer<typeof HappyWanDurationSchema>;
export type HappyWanReferenceTaskType = z.infer<
  typeof HappyWanReferenceTaskTypeSchema
>;
export type HappyWanOutputFormat = z.infer<typeof HappyWanOutputFormatSchema>;
export type HappyWanVideoInput = z.infer<typeof HappyWanVideoInputSchema>;
export type HappyWanVideoPrimeInput = z.infer<
  typeof HappyWanVideoPrimeInputSchema
>;
export type HappyWanVideoRequest = z.input<typeof HappyWanVideoRequestSchema>;
export type HappyWanVideoRequestInput = HappyWanVideoRequest;
export type HappyWanVideoParsedRequest = z.output<
  typeof HappyWanVideoRequestSchema
>;
export type HappyWanVideoPrimeRequest = z.input<
  typeof HappyWanVideoPrimeRequestSchema
>;
export type HappyWanVideoPrimeRequestInput = HappyWanVideoPrimeRequest;
export type HappyWanVideoPrimeParsedRequest = z.output<
  typeof HappyWanVideoPrimeRequestSchema
>;
export type MuseImage20AspectRatio = z.infer<
  typeof MuseImage20AspectRatioSchema
>;
export type MuseImage20Resolution = z.infer<typeof MuseImage20ResolutionSchema>;
export type MuseImage20OutputFormat = z.infer<
  typeof MuseImage20OutputFormatSchema
>;
export type MuseImage20Input = z.input<typeof MuseImage20InputSchema>;
export type MuseImage20ParsedInput = z.output<typeof MuseImage20InputSchema>;
export type MuseImage20Request = z.input<typeof MuseImage20RequestSchema>;
export type MuseImage20RequestInput = MuseImage20Request;
export type MuseImage20ParsedRequest = z.output<
  typeof MuseImage20RequestSchema
>;

export type MuseVideo20Ratio = z.infer<typeof MuseVideo20RatioSchema>;
export type MuseVideo20Input = z.input<typeof MuseVideo20InputSchema>;
export type MuseVideo20ParsedInput = z.output<typeof MuseVideo20InputSchema>;
export type MuseVideo20Request = z.input<typeof MuseVideo20RequestSchema>;
export type MuseVideo20RequestInput = MuseVideo20Request;
export type MuseVideo20ParsedRequest = z.output<
  typeof MuseVideo20RequestSchema
>;
export type Magi2Resolution = z.infer<typeof Magi2ResolutionSchema>;
export type Magi2ImageToVideoInput = z.input<
  typeof Magi2ImageToVideoInputSchema
>;
export type Magi2ImageToVideoParsedInput = z.output<
  typeof Magi2ImageToVideoInputSchema
>;
export type Magi2ImageToVideoRequest = z.input<
  typeof Magi2ImageToVideoRequestSchema
>;
export type Magi2ImageToVideoRequestInput = Magi2ImageToVideoRequest;
export type Magi2ImageToVideoParsedRequest = z.output<
  typeof Magi2ImageToVideoRequestSchema
>;
export type Magi2AspectRatio = z.infer<typeof Magi2AspectRatioSchema>;
export type Magi2ReferenceToVideoInput = z.input<
  typeof Magi2ReferenceToVideoInputSchema
>;
export type Magi2ReferenceToVideoParsedInput = z.output<
  typeof Magi2ReferenceToVideoInputSchema
>;
export type Magi2ReferenceToVideoRequest = z.input<
  typeof Magi2ReferenceToVideoRequestSchema
>;
export type Magi2ReferenceToVideoRequestInput = Magi2ReferenceToVideoRequest;
export type Magi2ReferenceToVideoParsedRequest = z.output<
  typeof Magi2ReferenceToVideoRequestSchema
>;

export type ViduQ4ReferenceAspectRatio = z.infer<
  typeof ViduQ4ReferenceAspectRatioSchema
>;
export type ViduQ4ReferenceToVideoRequest = z.input<
  typeof ViduQ4ReferenceToVideoRequestSchema
>;
export type ViduQ4ReferenceToVideoRequestInput = ViduQ4ReferenceToVideoRequest;
export type ViduQ4ReferenceToVideoParsedRequest = z.output<
  typeof ViduQ4ReferenceToVideoRequestSchema
>;

export type Flux3KleinAspectRatio = z.infer<typeof Flux3KleinAspectRatioSchema>;

export type Flux3KleinResolution = z.infer<typeof Flux3KleinResolutionSchema>;

export type Flux3KleinTextToImageRequest = z.input<
  typeof Flux3KleinTextToImageRequestSchema
>;
export type Flux3KleinTextToImageRequestInput = Flux3KleinTextToImageRequest;
export type Flux3KleinTextToImageParsedRequest = z.output<
  typeof Flux3KleinTextToImageRequestSchema
>;

export type Flux3KleinEditImageRequest = z.input<
  typeof Flux3KleinEditImageRequestSchema
>;
export type Flux3KleinEditImageRequestInput = Flux3KleinEditImageRequest;
export type Flux3KleinEditImageParsedRequest = z.output<
  typeof Flux3KleinEditImageRequestSchema
>;

export type Seedance25DraftInput = z.infer<typeof Seedance25DraftInputSchema>;
export type Seedance25DraftRequest = z.input<
  typeof Seedance25DraftRequestSchema
>;
export type Seedance25DraftRequestInput = Seedance25DraftRequest;
export type Seedance25DraftParsedRequest = z.output<
  typeof Seedance25DraftRequestSchema
>;

export type Seedance25FlashInput = z.infer<typeof Seedance25FlashInputSchema>;
export type Seedance25FlashRequest = z.input<
  typeof Seedance25FlashRequestSchema
>;
export type Seedance25FlashRequestInput = Seedance25FlashRequest;
export type Seedance25FlashParsedRequest = z.output<
  typeof Seedance25FlashRequestSchema
>;

export type Seedance26Input = z.infer<typeof Seedance26InputSchema>;
export type Seedance26Request = z.input<typeof Seedance26RequestSchema>;
export type Seedance26RequestInput = Seedance26Request;
export type Seedance26ParsedRequest = z.output<typeof Seedance26RequestSchema>;

export type Seedance26FlashInput = z.infer<typeof Seedance26FlashInputSchema>;
export type Seedance26FlashRequest = z.input<
  typeof Seedance26FlashRequestSchema
>;
export type Seedance26FlashRequestInput = Seedance26FlashRequest;
export type Seedance26FlashParsedRequest = z.output<
  typeof Seedance26FlashRequestSchema
>;
