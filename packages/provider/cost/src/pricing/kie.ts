import type { CostHints } from "../types";
import type { ModelPricing, PerUnitPricing } from "./types";
import {
  asNumber,
  asObject,
  asString,
  coerceSeconds,
  hintInputSeconds,
  hintSeconds,
} from "./helpers";

// Source URL is the kie.ai product page for the model (the anchor the kie
// pricing feed carries for its rows) or, where an entry says so, a docs.kie.ai
// page or a web.archive.org capture of a kie.ai page kie has since removed;
// it prints or documents the cited rate. Every entry cites it through
// pricePage with the date its rate was last read, not the date a citation was
// repaired. No entry cites the kie.ai/market gallery, which answers HTTP 200
// with no model content for any path (a soft 404). Rate keys mirror the
// upstream payload values verbatim
// (kling: payload.input.mode is "std"|"pro"|"4K"; seedance: payload.input.
// resolution is "480p"|"720p"|"1080p"|"4k"; etc.) — there is no internal
// translation layer between the caller's payload and the rate selector.
//
// Page-evidence admissibility (ac-4v9ck1 REQ-001). A product-page
// pricingDesc may originate an entry with NO feed row only when all four
// conditions hold:
//   1. Page-declared: the model id equals <userPath>/<path> of an object in
//      the family page's "groupData":[...] array. A ?model= deep link that
//      answers HTTP 200 is not evidence: kie.ai ignores the query string and
//      serves the family SPA for any value, including
//      ?model=pixverse-v6%2Fdoes-not-exist (ac-8a8b42 probe, 2026-09-16).
//   2. Non-empty and complete: that object's pricingDesc is non-empty and
//      states a rate for every cell the entry's selectors can reach. A
//      declared tab with an EMPTY pricingDesc is positive evidence that
//      upstream publishes no rate for it; such an id stays unpriced.
//   3. Credit-reconciled: every USD figure in the pricingDesc equals its own
//      credit figure x $0.005. Where they disagree the credit basis is what
//      is billed and the row is a rate conflict (ac-1fwbfh D-1, ac-pfaypl),
//      not a clean page adoption.
//   4. Archived: the page URL, the page body sha256, the verbatim pricingDesc
//      and the fetch timestamp are archived as run evidence, and the entry's
//      source.asOf is the page-read date.
// Fail-safe: an id failing any condition keeps no pricing key, so
// computeEstimate warns and costTier returns prohibitive. Precedents the
// rule reconciles: the omnihuman-1-5 human-identification /
// subject-detection pair (declared on https://kie.ai/omnihuman-1-5 with an
// empty pricingDesc, unpriced). The rule is comment text; nothing enforces it.

// Source stamp for entries refreshed from the dated KIE pricing pulls. REQ-008
// wants a page URL plus an asOf on each touched entry, so the date lives in one
// place rather than being retyped per entry.
const pricePage = (url: string, asOf = "2026-08-06") => ({ url, asOf });

// Rows that carried no date of their own until this read: every cell agrees with
// the feed pulled on this date (pnpm run check:kie-feed-drift, ac-xk7p41).
const FEED_REREAD_AS_OF = "2026-11-05";

// KIE repriced these Kling models on 2026-11-05, when a promotion ended: the
// feed's discountRate fell, 42.86 to 10 on Kling 2.1 Master, and every rate rose,
// 1.08x to 2.02x. Credits are what KIE bills, at 0.005 USD each. Dated pull:
// tests/fixtures/kie-pricing-evidence/feed-drift-2026-11-05.json (ac-6jp17g).
const KLING_REPRICED_AS_OF = "2026-11-05";

// The page read behind the ByteDance entries priced from their kie.ai
// product pages under the rule above (Seedream 3.0 / 4.0, Seedance 1.0 Lite;
// ac-egs1ww): the UTC date of the archived read those unchanged entries cite.
const BYTEDANCE_PAGE_AS_OF = "2026-09-26";

// KIE updated 14 ByteDance Seedance cells in its public price feed and
// GET /api/v1/models pricingDesc (ac-qkpmgo; archived in
// tests/fixtures/kie-pricing-evidence/seedance-rates-2026-12-25.json):
// permanent rate increases on Seedance V1 Pro and V1 Pro Fast, plus a 20% off
// limited-time promotion on Seedance 2.6 Flash until 2027-01-31 24:00 UTC+8
// (2027-01-31T16:00:00Z).
const SEEDANCE_REPRICED_AS_OF = "2026-12-25";

// Seconds of output, resolved in a fixed precedence:
//   1. payload.input.duration — the upstream wire field, what kie actually
//      bills. Present-but-uncoercible stops here rather than falling through,
//      so a malformed wire value never silently prices off another tier.
//   2. costHints.durationSeconds — the declared cost-only channel, for models
//      whose schema has no duration field (veo, and the edit/extend endpoints
//      that inherit the source clip's length).
//   3. payload.duration — the deprecated 0.8.0 top-level convention, still
//      honoured so existing callers keep their current estimate.
const seconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const wire = asObject(p.input)?.duration;
  if (wire !== undefined && wire !== null) return coerceSeconds(wire);
  return hintSeconds(hints) ?? coerceSeconds(p.duration);
};

// Wan 3.0 accepts `duration: -1`, a sentinel selecting a model-chosen
// "intelligent duration" rather than a length. `coerceSeconds` would hand that
// straight through as -1 and the per-second rate would quote a NEGATIVE cost
// with no warning, which is worse than quoting nothing. Nothing in the request
// determines the realized length, so the sentinel resolves through the hint
// channel if the caller knows it and otherwise fails closed.
const wan30Seconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const resolved = seconds(p, hints);
  if (resolved === undefined) return undefined;
  return resolved < 0 ? hintSeconds(hints) : resolved;
};

// Wan 2.2 speech-to-video publishes frame-count defaults (80 frames at 16
// frames/s) rather than a duration field. Derive the exact output length from
// the two finite wire values, applying each documented default independently.
const wanSpeechSeconds = (p: Record<string, unknown>): number | undefined => {
  const input = asObject(p.input);
  const frames = asNumber(
    input?.num_frames === undefined ? 80 : input.num_frames
  );
  const framesPerSecond = asNumber(
    input?.frames_per_second === undefined ? 16 : input.frames_per_second
  );
  if (frames === undefined || frames <= 0) return undefined;
  if (framesPerSecond === undefined || framesPerSecond <= 0) return undefined;
  return frames / framesPerSecond;
};

// Seedance 2.5 reserves -1 as a request-side duration sentinel. It is not a
// billable duration: only a positive cost hint can replace it. A parsed
// request with no duration uses the documented five-second default, while a
// raw request with an explicit invalid/negative duration fails closed.
const seedance25Seconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const wire = asObject(p.input)?.duration;
  if (wire !== undefined && wire !== null) {
    const value = coerceSeconds(wire);
    return value !== undefined && value > 0 ? value : hintSeconds(hints);
  }

  const hinted = hintSeconds(hints);
  if (hinted !== undefined) return hinted;

  if (p.duration !== undefined && p.duration !== null) {
    const value = coerceSeconds(p.duration);
    return value !== undefined && value > 0 ? value : undefined;
  }

  return 5;
};

// Seedance 2.5 Flash documents no duration default: omitted, like the -1
// sentinel, the model chooses the length and KIE bills what it generates. So
// only a positive wire duration or a positive cost hint prices the output.
const seedance25FlashSeconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const wire = asObject(p.input)?.duration;
  if (wire !== undefined && wire !== null) {
    const value = coerceSeconds(wire);
    if (value !== undefined && value > 0) return value;
  }
  return hintSeconds(hints);
};

// Seedance 2.0 Mini takes the same -1 sentinel as Seedance 2.5 (docs re-read
// 2026-11-20, ac-6n1pli: "With duration = -1, billing follows the duration
// actually generated"). As in seedance25Seconds, a non-positive wire duration
// is not a billable length: only a positive cost hint replaces it, and
// without one the estimate fails closed. Every other request resolves exactly
// as `seconds` does, so an omitted duration still reads the hint and then
// fails closed, as before.
const seedance2MiniSeconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const resolved = seconds(p, hints);
  if (resolved === undefined) return undefined;
  return resolved > 0 ? resolved : hintSeconds(hints);
};

// Vidu Q4 bills the wire duration, defaulting to five seconds.
// Neither a cost-only hint nor the legacy top-level estimate field changes
// that request. Explicit malformed values (including null) fail closed.
const viduQ4Seconds = (p: Record<string, unknown>): number | undefined => {
  const wire = asObject(p.input)?.duration;
  return wire === undefined ? 5 : coerceSeconds(wire);
};

// LTX 2.5 text- and image-to-video bill the wire duration, an enum of whole
// seconds, defaulting to the documented 10 s. Explicit malformed values
// (including null) fail closed.
const ltx25Seconds = (p: Record<string, unknown>): number | undefined => {
  const wire = asObject(p.input)?.duration;
  return wire === undefined ? 10 : coerceSeconds(wire);
};

// PixVerse V7 bills the wire duration, whole seconds from 3 to 60, and the
// docs default an omitted one to 10 s. An explicit malformed value (including
// null) fails closed.
const pixverseV7Seconds = (p: Record<string, unknown>): number | undefined => {
  const wire = asObject(p.input)?.duration;
  return wire === undefined ? 10 : coerceSeconds(wire);
};

// Muse Video 2.0 bills each second of the clip it generates. The wire
// duration is a whole number of seconds (4-30) or the -1 sentinel, which lets
// the model choose the length: the request does not carry it, so only a
// positive costHints.durationSeconds prices -1, and without one the estimate
// fails closed. Omitted, the model makes "about 10 seconds" (docs default
// 10): a positive hint states the real length, else 10 s. An explicit
// malformed value (including null) fails closed.
const museVideo20Seconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const wire = asObject(p.input)?.duration;
  if (wire === undefined) return hintSeconds(hints) ?? 10;
  const value = coerceSeconds(wire);
  if (value === undefined) return undefined;
  return value > 0 ? value : hintSeconds(hints);
};

// Tri-state read of PixVerse V7 reference-to-video's input.video_references:
// `false` when absent, null or empty, `true` when a non-empty array,
// `undefined` when present but not an array, so a malformed list never prices
// as an output-only request.
const pixverseV7ReferenceVideos = (
  p: Record<string, unknown>
): boolean | undefined => {
  const videos = asObject(p.input)?.video_references;
  if (videos === undefined || videos === null) return false;
  if (!Array.isArray(videos)) return undefined;
  return videos.length > 0;
};

// PixVerse V7 reference-to-video billable seconds: "output seconds + the
// total length of all reference videos (added together, then rounded up to a
// whole second once), up to 90 billable seconds per request" (docs, models
// API pricingDesc and GET /api/v1/models/{model}/price, read 2026-12-16).
// The request carries no clip lengths, so their summed length comes from
// costHints.inputDurationSeconds, rounded up once here; a request with
// reference videos and no declaration fails closed. Without reference videos
// only the output seconds bill. Reference images and audio are free.
const PIXVERSE_V7_MAX_BILLED_SECONDS = 90;
const pixverseV7ReferenceSeconds: SecondsResolver = (p, hints) => {
  const output = pixverseV7Seconds(p);
  if (output === undefined) return undefined;
  const videos = pixverseV7ReferenceVideos(p);
  if (videos === undefined) return undefined;
  let input = 0;
  if (videos) {
    const declared = hintInputSeconds(hints);
    if (declared === undefined) return undefined;
    input = Math.ceil(declared);
  }
  return Math.min(output + input, PIXVERSE_V7_MAX_BILLED_SECONDS);
};

// Names the missing reference-video declaration, and only that: an
// underivable output duration keeps evaluatePerUnit's generic warning.
const pixverseV7ReferenceWarning = (
  p: Record<string, unknown>,
  hints?: CostHints
): string[] => {
  if (pixverseV7Seconds(p) === undefined) return [];
  const key = "pixverse-v7/reference-to-video";
  const videos = pixverseV7ReferenceVideos(p);
  if (videos === undefined) {
    return [
      `kie '${key}': video_references is not an array, so the reference ` +
        "video length cannot be counted; KIE bills output seconds plus the " +
        "reference videos' total length. Pass the references as an array " +
        "and declare their total length as costHints.inputDurationSeconds",
    ];
  }
  if (videos && hintInputSeconds(hints) === undefined) {
    return [
      `kie '${key}': video_references carry no clip length in the request ` +
        "and KIE bills output seconds plus the reference videos' total " +
        "length (rounded up once, up to 90 s); declare that total as " +
        "costHints.inputDurationSeconds",
    ];
  }
  return [];
};

// LTX 2.5 Fast audio-to-video bills "the actual output length (which follows
// your audio, to 0.01 s)". A wire duration (2-20, decimals allowed) is that
// length: KIE cuts it from the start of the audio. Omitted, the video matches
// the audio, cut to the limit (20 s, or 10 s at 1440p or at 48 or 50 fps),
// and the request does not carry the audio's length, so it comes from
// costHints.durationSeconds and fails closed without it. An explicit malformed
// or non-positive duration also fails closed.
const ltx25AudioSeconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const input = asObject(p.input);
  const wire = input?.duration;
  if (wire !== undefined) {
    const value = coerceSeconds(wire);
    return value !== undefined && value > 0 ? value : undefined;
  }
  const audio = hintSeconds(hints);
  if (audio === undefined) return undefined;
  const fps = asNumber(input?.fps);
  const limit =
    asString(input?.resolution) === "1440p" || fps === 48 || fps === 50
      ? 10
      : 20;
  return Math.min(audio, limit);
};

// Seedance 1.0 Lite/Pro use the same wire-only duration semantics.
const seedanceV1Seconds = (p: Record<string, unknown>): number | undefined => {
  const wire = asObject(p.input)?.duration;
  return wire === undefined ? 5 : coerceSeconds(wire);
};

// OmniHuman 2.0 renders whole seconds of video and bills the video. In the
// recorded generation a 6.008 s driving audio became a 7.000 s video (168
// frames at 24 fps) billed 98 credits = 7 x 14, so the declared audio length
// prices rounded up to the next whole second.
const omnihuman20Seconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const value = seconds(p, hints);
  return value === undefined ? undefined : Math.ceil(value);
};

// Rate-key form of a selector field upstream types as a number. `asString`
// deliberately rejects non-strings, so a numeric wire value — runway's
// `duration: 5` is a numeric literal union, not a string — would otherwise
// pick `undefined` and miss the rate table entirely.
const scalarKey = (value: unknown): string | undefined =>
  typeof value === "number" && Number.isFinite(value)
    ? String(value)
    : asString(value);

const inputResolution = (p: Record<string, unknown>): string | undefined =>
  asString(asObject(p.input)?.resolution);

const inputMode = (p: Record<string, unknown>): string | undefined =>
  asString(asObject(p.input)?.mode);

const hasReferenceVideoInput = (p: Record<string, unknown>): boolean => {
  const referenceVideoUrls = asObject(p.input)?.reference_video_urls;
  return Array.isArray(referenceVideoUrls) && referenceVideoUrls.length > 0;
};

// Tri-state read of `input.reference_video_urls`, the field the Wan 3.0,
// Seedance and MiniMax H3 pages bill as input video duration: `false` when
// absent, null or an empty array (no video input), `true` when a non-empty
// array, `undefined` when present but not an array — a malformed wire value
// must never price as a text-only request. hasReferenceVideoInput above stays
// boolean for the seedance column selectors, which map a malformed field to
// "no-video" (the wrapped units resolver fails such a payload closed first).
const referenceVideoInput = (
  p: Record<string, unknown>
): boolean | undefined => {
  const urls = asObject(p.input)?.reference_video_urls;
  if (urls === undefined || urls === null) return false;
  if (!Array.isArray(urls)) return undefined;
  return urls.length > 0;
};

// Kling 4.0 Image bills each output image: `count`, 1 when omitted in the
// default mode. Series mode requires an explicit count, so a series request
// without one, or any count outside 1-10, fails closed.
const kling40ImageCount = (p: Record<string, unknown>): number | undefined => {
  const input = asObject(p.input);
  const count = input?.count;
  if (count === undefined || count === null) {
    return input?.mode === "series" ? undefined : 1;
  }
  return typeof count === "number" &&
    Number.isInteger(count) &&
    count >= 1 &&
    count <= 10
    ? count
    : undefined;
};

// Kling 4.0 Image adds 0.5 credits ($0.0025) for each reference image and
// each element. An absent list counts as none; a list that is not an array
// fails closed.
const kling40ImageReferenceExtra = (
  p: Record<string, unknown>
): number | undefined => {
  const input = asObject(p.input);
  let references = 0;
  for (const field of ["image_urls", "elements"] as const) {
    const value = input?.[field];
    if (value === undefined || value === null) continue;
    if (!Array.isArray(value)) return undefined;
    references += value.length;
  }
  return references * 0.0025;
};

// The source resolution a Gemini Omni Flash 1.2 extend bills at, from
// costHints.inputResolution; anything but 360p or 720p counts as absent.
const omniExtendResolution = (hints?: CostHints): string | undefined => {
  const value = asString(hints?.inputResolution);
  return value === "360p" || value === "720p" ? value : undefined;
};

// The resolution a Grok Imagine upscale starts from, from
// costHints.inputResolution: 480p or 720p, the two sources KIE prices an
// upscale from. Anything else counts as absent.
const grokUpscaleSource = (hints?: CostHints): string | undefined => {
  const value = asString(hints?.inputResolution);
  return value === "480p" || value === "720p" ? value : undefined;
};

// The upscale target, input.resolution: 720p when omitted (the docs default)
// or 1080p. Any other value counts as absent.
const grokUpscaleTarget = (p: Record<string, unknown>): string | undefined => {
  const value = asObject(p.input)?.resolution;
  if (value === undefined) return "720p";
  return value === "720p" || value === "1080p" ? value : undefined;
};

// Grok Imagine upscale rates, USD per upscale, keyed "<source>|<target>".
const GROK_UPSCALE_RATES: Record<string, number> = {
  "480p|720p": 0.05,
  "480p|1080p": 0.15,
  "720p|1080p": 0.1,
};

// Kling 4.0 Long Image adds 0.5 credits ($0.0025) for each input image: the
// product images in image_urls and a webpage style_image or subject_image.
// A non-array image_urls or a non-string single image fails closed.
const kling40LongImageInputExtra = (
  p: Record<string, unknown>
): number | undefined => {
  const input = asObject(p.input);
  let images = 0;
  const urls = input?.image_urls;
  if (urls !== undefined && urls !== null) {
    if (!Array.isArray(urls)) return undefined;
    images += urls.length;
  }
  for (const field of ["style_image", "subject_image"] as const) {
    const value = input?.[field];
    if (value === undefined || value === null) continue;
    if (typeof value !== "string") return undefined;
    images += 1;
  }
  return images * 0.0025;
};

type SecondsResolver = PerUnitPricing["units"];

// kie's "(input video duration + output video duration) x unit price" rule,
// wrapped around an entry's output-seconds resolver. With no video input the
// billable seconds are the output seconds, unchanged; with reference clips
// the caller's declared clip length (costHints.inputDurationSeconds) is added,
// and a reference-video request with no valid declaration fails closed rather
// than quoting output-only. Named for the rule, not for Wan: every entry
// whose page states it on input.reference_video_urls wraps its own
// output-seconds resolver here — both Wan 3.0 entries, the seedance-2 /
// seedance-2-fast / seedance-2-mini trio, seedance-2-5 and
// minimax-h3/reference-to-video (ac-u8y5xg; pages re-read 2026-09-17).
// happyhorse/video-edit states the same rule on its required video_url and
// resolves it through happyHorseEditSeconds below, since referenceVideoInput
// returns false for every payload of its shape. kling-3.0-omni is
// deliberately NOT wrapped; its entry comment carries the evidence.
const inputPlusOutputSeconds =
  (outputSeconds: SecondsResolver): SecondsResolver =>
  (p, hints) => {
    const output = outputSeconds(p, hints);
    if (output === undefined) return undefined;
    const video = referenceVideoInput(p);
    if (video === undefined) return undefined;
    if (!video) return output;
    const input = hintInputSeconds(hints);
    return input === undefined ? undefined : output + input;
  };

// Names the missing declaration when, and only when, the input side is what
// fails the estimate closed: output seconds resolve, reference clips are
// present (or the field is malformed) and no valid inputDurationSeconds is
// declared. Every other shortfall — an omitted duration, the -1 sentinel
// without costHints.durationSeconds — returns [] so evaluatePerUnit keeps its
// generic could-not-derive-units warning and its durationSeconds advice,
// whether or not clips are present.
const inputDurationWarning =
  (key: string, outputSeconds: SecondsResolver) =>
  (p: Record<string, unknown>, hints?: CostHints): string[] => {
    if (outputSeconds(p, hints) === undefined) return [];
    const video = referenceVideoInput(p);
    if (video === undefined) {
      return [
        `kie '${key}': reference_video_urls is not an array, so the input ` +
          "video duration cannot be counted; the page bills (input video " +
          "duration + output video duration) x rate. Pass the clip URLs as " +
          "an array and declare their total length as " +
          "costHints.inputDurationSeconds",
      ];
    }
    if (video && hintInputSeconds(hints) === undefined) {
      return [
        `kie '${key}': reference_video_urls carry no clip duration in the ` +
          "request and the page bills (input video duration + output video " +
          "duration) x rate; declare the clips' total length as " +
          "costHints.inputDurationSeconds",
      ];
    }
    return [];
  };

// happyhorse/video-edit's billable seconds. Its page bills (input video
// duration + output video duration) x rate on the required source video_url,
// whose length the request never carries; the output matches the source, so
// the declared costHints.durationSeconds stands in for both sides unless the
// caller overrides the input side with costHints.inputDurationSeconds. An
// underivable output length returns undefined either way, which keeps the
// generic could-not-derive-units warning byte-identical.
const happyHorseEditSeconds: SecondsResolver = (p, hints) => {
  const output = seconds(p, hints);
  if (output === undefined) return undefined;
  return output + (hintInputSeconds(hints) ?? output);
};

// Kling 4.0 bills the wire duration, defaulting to five seconds. Explicit
// malformed values (including null) fail closed.
const kling40Seconds = (p: Record<string, unknown>): number | undefined => {
  const wire = asObject(p.input)?.duration;
  return wire === undefined ? 5 : coerceSeconds(wire);
};

// Video input on kling-4.0/reference-to-video: a reference video_urls clip or
// a video subject in elements. Images, image subjects and voices bill as no
// video input. Tri-state like referenceVideoInput: `undefined` when either
// list is present but not an array, so a malformed request never prices on
// the no-video ladder.
const kling40VideoInput = (p: Record<string, unknown>): boolean | undefined => {
  const input = asObject(p.input);
  const videos = input?.video_urls ?? [];
  const elements = input?.elements ?? [];
  if (!Array.isArray(videos) || !Array.isArray(elements)) return undefined;
  return (
    videos.length > 0 ||
    elements.some((element) => asObject(element)?.video_url !== undefined)
  );
};

// With video input the page bills rate x (output x 2) while the summed input
// clips are no longer than the output, and rate x (input + output) past that:
// output + max(output, input) seconds. The clips carry no duration in the
// request, so the input side is costHints.inputDurationSeconds and a video
// request without it fails closed.
const kling40ReferenceSeconds: SecondsResolver = (p, hints) => {
  const output = kling40Seconds(p);
  if (output === undefined) return undefined;
  const video = kling40VideoInput(p);
  if (video === undefined) return undefined;
  if (!video) return output;
  const input = hintInputSeconds(hints);
  return input === undefined ? undefined : output + Math.max(output, input);
};

// Names the missing declaration only when the input side is what fails the
// estimate closed, as inputDurationWarning does for reference_video_urls.
// Shared by the Kling 4.0 reference model and its Flash tier.
const kling40ReferenceWarning =
  (key: string) =>
  (p: Record<string, unknown>, hints?: CostHints): string[] => {
    if (kling40Seconds(p) === undefined) return [];
    const video = kling40VideoInput(p);
    if (video === undefined) {
      return [
        `kie '${key}': video_urls or elements is not an ` +
          "array, so the video input cannot be read; pass both as arrays",
      ];
    }
    if (video && hintInputSeconds(hints) === undefined) {
      return [
        `kie '${key}': reference videos and video ` +
          "elements carry no duration in the request and the page bills " +
          "rate x (output + max(output, input)) seconds; declare the input " +
          "clips' total length as costHints.inputDurationSeconds",
      ];
    }
    return [];
  };

const KLING_40_HDR_RATES: Record<string, number> = {
  "1080p": 0.0425,
  "4k": 0.07,
};

const kling40HdrWarning = (
  key: string,
  p: Record<string, unknown>
): string[] => {
  const rawRange = asObject(p.input)?.dynamic_range;
  if (rawRange === undefined || rawRange === "sdr") return [];
  if (rawRange !== "hdr") {
    return [
      `kie '${key}': unsupported dynamic_range '${String(rawRange)}'; pass "sdr" or "hdr"`,
    ];
  }
  const resolution = inputResolution(p) ?? "720p";
  if (!(resolution in KLING_40_HDR_RATES)) {
    return [
      `kie '${key}': dynamic_range "hdr" is only supported at 1080p and 4k, not ${resolution}`,
    ];
  }
  return [];
};

// HDR adds 8.5 credits/s ($0.0425/s) at 1080p or 14 credits/s ($0.07/s) at 4k on
// output seconds only (reference video input duration is not charged for HDR).
// 720p with HDR is rejected by upstream, so fail closed.
const kling40HdrExtra = (p: Record<string, unknown>): number | undefined => {
  const rawRange = asObject(p.input)?.dynamic_range;
  if (rawRange === undefined || rawRange === "sdr") return 0;
  if (rawRange !== "hdr") return undefined;
  const output = kling40Seconds(p);
  if (output === undefined) return undefined;
  const rate = KLING_40_HDR_RATES[inputResolution(p) ?? "720p"];
  return rate === undefined ? undefined : output * rate;
};

// Both Wan 3.0 entries: resolution-tiered per second on the (input + output)
// rule. Mirrors tieredVideoPage's `resolution` picker and `1080P` default byte
// for byte; only the units resolver and the warn hook differ. Spreading
// tieredVideoPage(...) and adding `warn` does not compile (its return type is
// the ModelPricing union and `warn` is unknown to TokenPricing), and a warn
// parameter on the shared helper would widen a builder twenty entries use.
const wan30Video = (
  key: string,
  rates: Record<string, number>,
  url: string,
  asOf: string
): ModelPricing => ({
  kind: "perUnit",
  unit: "seconds",
  units: inputPlusOutputSeconds(wan30Seconds),
  select: [{ name: "resolution", pick: (p) => inputResolution(p) ?? "1080P" }],
  rates,
  warn: inputDurationWarning(key, wan30Seconds),
  source: pricePage(url, asOf),
});

// happywan/video-prime bills output seconds at the output rate and the
// reference_video_urls clips' seconds at a separate, lower input rate, both by
// the request's resolution and dynamic_range ("generated video ... input
// reference video ...", models pricingDesc read 2026-12-17, re-read 2026-12-18).
// The variant key is the resolution plus `|hdr` for HDR; `sdr` is the default
// and adds nothing, so HDR below 4K or an unknown dynamic_range fails closed.
// The output side is the units, exactly as wan30Video reads it (-1 resolves
// through costHints.durationSeconds or fails closed); the input side is the
// exact `extra`, from the declared costHints.inputDurationSeconds. No video
// input adds 0; clips without a declared length, or a malformed list, fail the
// estimate closed.
const happyWanPrimeInputRates: Record<string, number> = {
  "480P": 0.0408,
  "720P": 0.084,
  "1080P": 0.168,
  "4K": 0.31,
  "4K|hdr": 0.31,
};

const happyWanResolution = (p: Record<string, unknown>): string =>
  inputResolution(p) ?? "1080P";

const happyWanPrimeDynamicRange = (
  p: Record<string, unknown>
): string | undefined => {
  const range = asObject(p.input)?.dynamic_range;
  if (range === undefined || range === "sdr") return undefined;
  return typeof range === "string" && range.length > 0 ? range : "__invalid__";
};

const happyWanPrimeVariant = (p: Record<string, unknown>): string =>
  [happyWanResolution(p), happyWanPrimeDynamicRange(p)]
    .filter((v): v is string => v !== undefined)
    .join("|");

const happyWanPrimeInputExtra = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const video = referenceVideoInput(p);
  if (video === undefined) return undefined;
  if (!video) return 0;
  const input = hintInputSeconds(hints);
  const rate = happyWanPrimeInputRates[happyWanPrimeVariant(p)];
  return input === undefined || rate === undefined ? undefined : input * rate;
};

// Names the missing input-side declaration, as inputDurationWarning does for
// the single-rate rule, with Prime's two-rate wording.
const happyWanPrimeWarning =
  (key: string) =>
  (p: Record<string, unknown>, hints?: CostHints): string[] => {
    if (wan30Seconds(p, hints) === undefined) return [];
    const video = referenceVideoInput(p);
    if (video === undefined) {
      return [
        `kie '${key}': reference_video_urls is not an array, so the input ` +
          "video duration cannot be counted; the page bills input video " +
          "seconds at the input rate on top of output seconds. Pass the " +
          "clip URLs as an array and declare their total length as " +
          "costHints.inputDurationSeconds",
      ];
    }
    if (video && hintInputSeconds(hints) === undefined) {
      return [
        `kie '${key}': reference_video_urls carry no clip duration in the ` +
          "request and the page bills input video seconds at the input " +
          "rate on top of output seconds; declare the clips' total length " +
          "as costHints.inputDurationSeconds",
      ];
    }
    return [];
  };

const happyWanVideoPrime = (
  key: string,
  rates: Record<string, number>,
  url: string,
  asOf: string
): ModelPricing => ({
  kind: "perUnit",
  unit: "seconds",
  units: wan30Seconds,
  select: [
    { name: "resolution", pick: happyWanResolution },
    { name: "dynamic_range", pick: happyWanPrimeDynamicRange },
  ],
  rates,
  extra: happyWanPrimeInputExtra,
  warn: happyWanPrimeWarning(key),
  source: pricePage(url, asOf),
});

const hasVideoListInput = (p: Record<string, unknown>): boolean => {
  const videoList = asObject(p.input)?.video_list;
  return Array.isArray(videoList) && videoList.length > 0;
};

// gemini-omni-video and google/gemini-omni-flash-1-1 (repriced 2026-12-09):
// seconds of output by resolution, default 720p. Without a `video_list` clip
// the units are the selected duration (wire `duration`, then the hint). With
// one, upstream ignores `duration` and bills the input video's length, which
// the request does not carry: the units come only from
// costHints.durationSeconds, and without it the estimate fails closed.
const GEMINI_OMNI_PER_SECOND_AS_OF = "2026-12-09";
const geminiOmniSeconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined =>
  hasVideoListInput(p) ? hintSeconds(hints) : seconds(p, hints);
const geminiOmniPerSecond = (
  key: string,
  rates: Record<string, number>,
  url: string
): ModelPricing => ({
  kind: "perUnit",
  unit: "seconds",
  units: geminiOmniSeconds,
  select: [{ name: "resolution", pick: (p) => inputResolution(p) ?? "720p" }],
  rates,
  warn: (p, hints) =>
    hasVideoListInput(p) && hintSeconds(hints) === undefined
      ? [
          `kie '${key}': video edit ignores duration and bills the input video's length; declare it as costHints.durationSeconds`,
        ]
      : [],
  source: pricePage(url, GEMINI_OMNI_PER_SECOND_AS_OF),
});

// Images per createTask request. Two batch spellings appear across kie's image
// schemas: `input.n` (wan/2-7-image*) and `input.num_images`, which the
// ideogram and qwen/image-edit schemas declare as a STRING enum
// ("1"|"2"|"3"|"4"). asNumber rejects strings, so reading num_images through
// it would silently price `num_images: "3"` as a single image — the numeric
// coercion below is deliberate. Anything uncoercible (absent, null, an empty
// or non-numeric string, a non-scalar) falls back to one image.
const imageCount = (p: Record<string, unknown>): number => {
  const input = asObject(p.input);
  const declared = input?.num_images ?? input?.n;
  const count =
    typeof declared === "number" || typeof declared === "string"
      ? Number(declared)
      : NaN;
  return Number.isFinite(count) && count > 0 ? count : 1;
};

// Seedream 4.0 (bytedance/seedream-v4-edit and -text-to-image) bills the
// images a job returns. The prompt and max_images (integer 1-6, schema
// default 1) decide that count together and max_images caps it, so the cap is
// the estimate: an upper bound, never an under-quote. imageCount would read
// num_images / n, which the V4 schemas do not declare, and quote one image
// for six. An absent max_images takes the schema default; any other value
// that is not a positive integer (0, 2.5, "3", null) fails closed.
const seedreamV4Images = (p: Record<string, unknown>): number | undefined => {
  const declared = asObject(p.input)?.max_images;
  if (declared === undefined) return 1;
  return typeof declared === "number" &&
    Number.isInteger(declared) &&
    declared > 0
    ? declared
    : undefined;
};

// Seedream 5 Pro edit charges $0.0025 for each input image after the first.
// The schema caps image_urls at ten, so the surcharge is a finite exact count
// rather than a media-size guess.
const seedreamProEditExtra = (
  p: Record<string, unknown>
): number | undefined => {
  const images = asObject(p.input)?.image_urls;
  if (!Array.isArray(images) || images.length === 0) return undefined;
  if (images.some((image) => typeof image !== "string")) return undefined;
  return Math.max(0, images.length - 1) * 0.0025;
};

// Seedream 5.5 bills every input image at 1.44 credits ($0.0072), the first
// included, unlike Seedream 5 Pro's after-the-first rule. The request schema
// takes one to ten image_urls; any other shape fails closed.
const seedream55InputImageExtra = (
  p: Record<string, unknown>
): number | undefined => {
  const images = asObject(p.input)?.image_urls;
  if (!Array.isArray(images) || images.length === 0 || images.length > 10) {
    return undefined;
  }
  if (images.some((image) => typeof image !== "string")) return undefined;
  return images.length * 0.0072;
};

// Seedream 5.5 layer decomposition bills every image a job returns, the base
// image included, and max_images (integer 2-100, schema default 30) caps that
// count. costHints.outputImages states the returned count; without it the
// cap is the estimate, an upper bound, and a warning says so. A cap outside
// 2-100, or a hint that is not a positive integer within the cap, fails
// closed.
const seedream55LayerCap = (p: Record<string, unknown>): number | undefined => {
  const declared = asObject(p.input)?.max_images;
  if (declared === undefined) return 30;
  return typeof declared === "number" &&
    Number.isInteger(declared) &&
    declared >= 2 &&
    declared <= 100
    ? declared
    : undefined;
};

const seedream55LayerImages = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const cap = seedream55LayerCap(p);
  if (cap === undefined) return undefined;
  const count = hints?.outputImages;
  if (count === undefined) return cap;
  return typeof count === "number" &&
    Number.isInteger(count) &&
    count > 0 &&
    count <= cap
    ? count
    : undefined;
};

const seedream55LayerWarnings = (
  p: Record<string, unknown>,
  hints?: CostHints
): string[] => {
  const cap = seedream55LayerCap(p);
  if (cap !== undefined && hints?.outputImages === undefined) {
    return [
      `seedream/5-5-layer-decomposition bills each returned image; without costHints.outputImages this estimate assumes max_images (${cap}), an upper bound.`,
    ];
  }
  if (seedream55LayerImages(p, hints) === undefined) {
    return [
      "seedream/5-5-layer-decomposition needs max_images as an integer 2-100 and costHints.outputImages as a positive integer no greater than it.",
    ];
  }
  return [];
};

// The one source image of a Seedream 5.5 layer decomposition bills 1.44
// credits ($0.0072) on top of the output images.
const seedream55LayerInputExtra = (
  p: Record<string, unknown>
): number | undefined =>
  typeof asObject(p.input)?.image_url === "string" ? 0.0072 : undefined;

// GPT Image 2.6 economy returns one image per task. Only png output has a
// published price; gif, or any other format, fails closed.
const gptImage26EconomyImages = (
  p: Record<string, unknown>
): number | undefined =>
  (asString(asObject(p.input)?.output_format) ?? "png") === "png"
    ? 1
    : undefined;

const gptImage26EconomyWarnings =
  (model: string) =>
  (p: Record<string, unknown>): string[] =>
    gptImage26EconomyImages(p) === undefined
      ? [
          `${model} has a published price for png output only; kie does not say what a gif costs.`,
        ]
      : [];

// Qwen 3 image-to-image publishes a separate $0.0025 "input" row per image
// with no "first image free" qualifier. Charge every reference image rather
// than borrowing Seedream's after-the-first rule. The request schemas require
// one to three image_urls, so only that finite, exact range is accepted.
const qwen3InputImageExtra = (
  p: Record<string, unknown>
): number | undefined => {
  const images = asObject(p.input)?.image_urls;
  if (!Array.isArray(images) || images.length === 0 || images.length > 3) {
    return undefined;
  }
  if (images.some((image) => typeof image !== "string")) return undefined;
  return images.length * 0.0025;
};

// PixVerse V6 publishes every reachable video rate as a quality × audio cell.
// Text/image/reference schemas default generate_audio_switch to false, while
// extend deliberately leaves it optional with no upstream default. Preserve
// that distinction here: the former three can select "no-audio" when omitted;
// extend must receive an explicit boolean or fail closed.
// `path` is a tab the page's groupData declares; the 2026-09-11 feed anchors
// every PixVerse row at https://kie.ai/pixverse-v6?model=pixverse-v6%2F<path>.
// Each entry below passes the path of the anchor its own feed rows carry, so
// text-to-video passes image-to-video rather than a tab of its own name.
// `asOf` defaults to the 2026-08-22 catalog date the four feed-anchored
// entries were priced from; a page-sourced entry (transition) passes the
// date its own page was read. `product` names the kie.ai page and model
// prefix: V6 Max is its own page, https://kie.ai/pixverse-v6-max.
const pixverseV6 = (
  rates: Record<string, number>,
  path: string,
  defaultAudio: boolean,
  asOf = "2026-08-22",
  product = "pixverse-v6"
): ModelPricing => ({
  kind: "perUnit",
  unit: "seconds",
  units: seconds,
  select: [
    {
      name: "quality",
      pick: (p) => asString(asObject(p.input)?.quality),
      required: true,
    },
    {
      name: "audio",
      pick: (p) => {
        const value = asObject(p.input)?.generate_audio_switch;
        if (value === true) return "audio";
        if (value === false || (value === undefined && defaultAudio)) {
          return "no-audio";
        }
        return undefined;
      },
      ...(defaultAudio ? {} : { required: true }),
    },
  ],
  rates,
  source: pricePage(
    `https://kie.ai/${product}?model=${product}%2F${path}`,
    asOf
  ),
});

const flatImage = (perUnit: number, url: string): ModelPricing => ({
  kind: "perUnit",
  unit: "images",
  units: imageCount,
  select: [],
  rates: { "": perUnit },
  source: pricePage(url, FEED_REREAD_AS_OF),
});

// Flat per-call rate for endpoints that bill once per request regardless
// of input shape (Suno endpoints, etc.).
const flatGen = (perUnit: number, url: string): ModelPricing => ({
  kind: "perUnit",
  unit: "generations",
  units: () => 1,
  select: [],
  rates: { "": perUnit },
  source: pricePage(url, FEED_REREAD_AS_OF),
});

// Suno request with the Max Mode double KIE published on 2026-12-14.
// The empty variant is the feed row that does not say Max Mode. max_mode
// true selects the doubled row. createTask sends the flag on input; the
// legacy direct endpoints send it on the body. Omitting it keeps the base.
const sunoMaxMode = (base: number, max: number, url: string): ModelPricing => ({
  kind: "perUnit",
  unit: "generations",
  units: () => 1,
  select: [
    {
      name: "max_mode",
      pick: (payload) => {
        const input = asObject(payload.input);
        const flag = input ? input.max_mode : payload.max_mode;
        return flag === true ? "max" : undefined;
      },
    },
  ],
  rates: { "": base, max },
  source: pricePage(url, "2026-12-14"),
});

// flatGen / flatImage variants for the non-createTask endpoints; they stamp
// asOf through pricePage. The image variant fixes units at 1 because these
// flat payloads carry no batch field (no `input.n` to read).
const flatGenPage = (perUnit: number, url: string): ModelPricing => ({
  kind: "perUnit",
  unit: "generations",
  units: () => 1,
  select: [],
  rates: { "": perUnit },
  source: pricePage(url),
});

const flatImagePage = (perUnit: number, url: string): ModelPricing => ({
  kind: "perUnit",
  unit: "images",
  units: () => 1,
  select: [],
  rates: { "": perUnit },
  source: pricePage(url),
});

// flatImage with a pricePage asOf stamp, for the createTask families refreshed
// from a dated pull. Unlike flatImagePage above, units run through imageCount,
// so the families that do declare a batch field (ideogram remix / character*)
// scale with it.
//
// `asOf` and `units` default to the 2026-08-06 pull and to imageCount. A
// page-sourced entry passes the date its page was read, and a family that
// counts its images from another field passes its own counter (Seedream 4.0's
// max_images).
const flatImagePricePage = (
  perUnit: number,
  url: string,
  asOf = "2026-08-06",
  units: (p: Record<string, unknown>) => number | undefined = imageCount
): ModelPricing => ({
  kind: "perUnit",
  unit: "images",
  units,
  select: [],
  rates: { "": perUnit },
  source: pricePage(url, asOf),
});

// Per-image entry tiered by ONE nested `input` field — the createTask image
// families each publish a single price axis (quality, resolution or
// rendering_speed) and the rate keys mirror that field's values verbatim.
//
// `defaultValue` is applied only where upstream documents a default for the
// field. Where it does not, an omitted field selects no rate and the estimate
// fails rather than guessing a tier.
const tieredImagePage = (
  field: string,
  rates: Record<string, number>,
  url: string,
  defaultValue?: string,
  asOf = "2026-08-06",
  extra?: (
    payload: Record<string, unknown>,
    hints?: CostHints
  ) => number | undefined
): PerUnitPricing => ({
  kind: "perUnit",
  unit: "images",
  units: imageCount,
  select: [
    {
      name: field,
      pick: (p) => asString(asObject(p.input)?.[field]) ?? defaultValue,
      ...(defaultValue === undefined ? { required: true } : {}),
    },
  ],
  rates,
  ...(extra ? { extra } : {}),
  source: pricePage(url, asOf),
});

// KIE documents custom dimensions overriding resolution, but publishes no
// dimension-to-price mapping. Do not quote the ignored resolution tier.
const flux3KleinImagePage = (url: string): ModelPricing => ({
  ...tieredImagePage(
    "resolution",
    { "1K": 0.008, "2K": 0.0125, "4K": 0.0325 },
    url,
    "1K",
    "2026-10-21"
  ),
  select: [
    {
      name: "resolution",
      required: true,
      pick: (payload) => {
        const input = asObject(payload.input);
        if (input?.width !== undefined || input?.height !== undefined)
          return undefined;
        return asString(input?.resolution) ?? "1K";
      },
    },
  ],
});

// Output images a layer-decomposition job actually returns. The request
// schema has no count field, so imageCount's default of 1 underquotes a
// multi-layer result. A missing or non-positive hint fails closed.
const outputImageCount = (hints?: CostHints): number | undefined => {
  const count = hints?.outputImages;
  return typeof count === "number" && Number.isInteger(count) && count > 0
    ? count
    : undefined;
};

// Nano Banana 3 layer decomposition bills every returned image, the
// background included, at the resolution tier. Without costHints.outputImages,
// an integer input.num_layers (3-6) or an input.layer_prompts array (3-6
// non-blank strings) gives the requested layer count, while still warning that
// billing follows the layers actually returned. When neither specifies a count
// (omitted or num_layers: "auto"), KIE's models API pricingDesc and product
// page say "a request usually returns 3–6 images", so the estimate assumes 6,
// the top of that range, and warns that it is not an upper bound. Any invalid
// count, malformed layer_prompts, conflicting num_layers vs layer_prompts, or
// non-positive costHints.outputImages fails closed.
const NANO_BANANA_3_LAYER_ASSUMED_IMAGES = 6;

type NanoBanana3LayerRequestCount =
  | { kind: "auto" }
  | { kind: "requested"; count: number; source: string }
  | { kind: "invalid"; reason: string };

const isValidNanoBanana3LayerCount = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= 3 &&
  value <= 6;

const isValidNanoBanana3LayerPrompts = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.length >= 3 &&
  value.length <= 6 &&
  value.every(
    (item) =>
      typeof item === "string" && item.length <= 500 && item.trim().length > 0
  );

const resolveNanoBanana3LayerRequestCount = (
  payload: Record<string, unknown>
): NanoBanana3LayerRequestCount => {
  const input = asObject(payload.input);
  const rawNumLayers = input?.num_layers;
  const rawLayerPrompts = input?.layer_prompts;

  let numLayers: number | undefined;
  if (rawNumLayers !== undefined && rawNumLayers !== "auto") {
    if (!isValidNanoBanana3LayerCount(rawNumLayers)) {
      return {
        kind: "invalid",
        reason:
          'nano-banana-3-layer-decomposition expects input.num_layers to be "auto" or an integer from 3 to 6.',
      };
    }
    numLayers = rawNumLayers;
  }

  let promptCount: number | undefined;
  if (rawLayerPrompts !== undefined) {
    if (!isValidNanoBanana3LayerPrompts(rawLayerPrompts)) {
      return {
        kind: "invalid",
        reason:
          "nano-banana-3-layer-decomposition expects input.layer_prompts to be 3-6 non-blank strings (max 500 chars each).",
      };
    }
    promptCount = rawLayerPrompts.length;
  }

  if (
    numLayers !== undefined &&
    promptCount !== undefined &&
    numLayers !== promptCount
  ) {
    return {
      kind: "invalid",
      reason: `nano-banana-3-layer-decomposition requires input.num_layers (${numLayers}) to be "auto" or equal to input.layer_prompts.length (${promptCount}).`,
    };
  }

  if (numLayers !== undefined && promptCount !== undefined) {
    return {
      kind: "requested",
      count: numLayers,
      source: "input.num_layers and input.layer_prompts",
    };
  }
  if (numLayers !== undefined) {
    return {
      kind: "requested",
      count: numLayers,
      source: "input.num_layers",
    };
  }
  if (promptCount !== undefined) {
    return {
      kind: "requested",
      count: promptCount,
      source: "input.layer_prompts",
    };
  }
  return { kind: "auto" };
};

const nanoBanana3LayerImages = (
  payload: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  if (hints?.outputImages !== undefined) {
    return outputImageCount(hints);
  }
  const requested = resolveNanoBanana3LayerRequestCount(payload);
  if (requested.kind === "requested") return requested.count;
  if (requested.kind === "invalid") return undefined;
  return NANO_BANANA_3_LAYER_ASSUMED_IMAGES;
};

const nanoBanana3LayerWarnings = (
  payload: Record<string, unknown>,
  hints?: CostHints
): string[] => {
  if (hints?.outputImages !== undefined) {
    return outputImageCount(hints) === undefined
      ? [
          "nano-banana-3-layer-decomposition needs costHints.outputImages as a positive integer.",
        ]
      : [];
  }
  const requested = resolveNanoBanana3LayerRequestCount(payload);
  if (requested.kind === "invalid") {
    return [requested.reason];
  }
  if (requested.kind === "requested") {
    return [
      `nano-banana-3-layer-decomposition bills each returned image, the background included; this estimate uses the ${requested.count} layers requested via ${requested.source}, but the bill follows the layers actually returned (pass costHints.outputImages once known).`,
    ];
  }
  return [
    `nano-banana-3-layer-decomposition bills each returned image, the background included, and the model decides the count; without costHints.outputImages, an integer input.num_layers, or input.layer_prompts this estimate assumes ${NANO_BANANA_3_LAYER_ASSUMED_IMAGES}, the top of the 3-6 images KIE says a request usually returns, not an upper bound.`,
  ];
};

// Nano Banana 3 segment bills each output image at the resolution tier
// (4/6/9/18 credits at 1K/2K/4K/8K). When input.objects is provided (1-6
// non-blank strings of 1-200 chars), KIE returns one transparent PNG per item
// in objects (whether or not input.marked_image_url is also set). When
// input.marked_image_url is sent alone, KIE's docs say one image of the marked
// object is returned; because the payload carries no explicit item count,
// without costHints.outputImages the estimate quotes 1 image and warns.
// Passing costHints.outputImages overrides with an exact count and no warning.
// Missing both objects and marked_image_url, malformed inputs, or non-positive
// costHints.outputImages fail closed.
type NanoBanana3SegmentRequestCount =
  | { kind: "objects"; count: number }
  | { kind: "markedOnly" }
  | { kind: "invalid"; reason: string };

const isValidNanoBanana3SegmentObjects = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.length >= 1 &&
  value.length <= 6 &&
  value.every(
    (item) =>
      typeof item === "string" && item.length <= 200 && item.trim().length > 0
  );

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

const resolveNanoBanana3SegmentRequestCount = (
  payload: Record<string, unknown>
): NanoBanana3SegmentRequestCount => {
  const input = asObject(payload.input);
  const rawObjects = input?.objects;
  const rawMarkedImageUrl = input?.marked_image_url;

  if (rawMarkedImageUrl !== undefined && !isNonEmptyString(rawMarkedImageUrl)) {
    return {
      kind: "invalid",
      reason:
        "nano-banana-3-segment expects input.marked_image_url to be a non-empty URL string.",
    };
  }

  if (rawObjects !== undefined) {
    if (!isValidNanoBanana3SegmentObjects(rawObjects)) {
      return {
        kind: "invalid",
        reason:
          "nano-banana-3-segment expects input.objects to be 1-6 non-blank strings (max 200 chars each).",
      };
    }
    return { kind: "objects", count: rawObjects.length };
  }

  if (rawMarkedImageUrl !== undefined) {
    return { kind: "markedOnly" };
  }

  return {
    kind: "invalid",
    reason:
      "nano-banana-3-segment requires input.objects (1-6 non-blank strings) or input.marked_image_url (or pass costHints.outputImages).",
  };
};

const nanoBanana3SegmentImages = (
  payload: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  if (hints?.outputImages !== undefined) {
    return outputImageCount(hints);
  }
  const requested = resolveNanoBanana3SegmentRequestCount(payload);
  if (requested.kind === "objects") return requested.count;
  if (requested.kind === "markedOnly") return 1;
  return undefined;
};

const nanoBanana3SegmentWarnings = (
  payload: Record<string, unknown>,
  hints?: CostHints
): string[] => {
  if (hints?.outputImages !== undefined) {
    return outputImageCount(hints) === undefined
      ? [
          "nano-banana-3-segment needs costHints.outputImages as a positive integer.",
        ]
      : [];
  }
  const requested = resolveNanoBanana3SegmentRequestCount(payload);
  if (requested.kind === "invalid") {
    return [requested.reason];
  }
  if (requested.kind === "markedOnly") {
    return [
      "nano-banana-3-segment bills each returned image; without input.objects or costHints.outputImages, a marked_image_url-only request assumes 1 output image (per KIE's docs), not an upper bound if multiple objects are marked—pass costHints.outputImages once known.",
    ];
  }
  return [];
};

const layerDecompositionPage = (
  rates: Record<string, number>,
  url: string,
  asOf: string,
  missingCountWarning: string
): ModelPricing => ({
  kind: "perUnit",
  unit: "images",
  units: (_payload, hints) => outputImageCount(hints),
  warn: (_payload, hints) =>
    outputImageCount(hints) === undefined ? [missingCountWarning] : [],
  select: [
    {
      name: "size",
      pick: (p) => asString(asObject(p.input)?.size) ?? "auto",
    },
  ],
  rates,
  source: pricePage(url, asOf),
});

// Image entry tiered by input.resolution (e.g. "1K"|"2K"|"4K").
// Optional `defaultResolution` is applied when the payload omits
// input.resolution (matches the upstream schema default).
const tieredImage = (
  rates: Record<string, number>,
  url: string,
  defaultResolution?: string
): ModelPricing => ({
  kind: "perUnit",
  unit: "images",
  units: imageCount,
  select: [
    {
      name: "resolution",
      pick: (p) => asString(asObject(p.input)?.resolution) ?? defaultResolution,
      ...(defaultResolution === undefined ? { required: true } : {}),
    },
  ],
  rates,
  source: pricePage(url, FEED_REREAD_AS_OF),
});

const happyHorse11Video = (variant: string): ModelPricing => ({
  kind: "perUnit",
  unit: "seconds",
  units: seconds,
  select: [
    {
      name: "resolution",
      pick: (p) => asString(asObject(p.input)?.resolution) ?? "1080p",
    },
  ],
  rates: { "720p": 0.1125, "1080p": 0.145 },
  source: pricePage(
    `https://kie.ai/happyhorse-1-1?model=happyhorse-1-1%2F${variant}`
  ),
});

// KIE bills Veo 3.1 Lite once per video at the top-level resolution
// (default 720p), regardless of duration or costHints.durationSeconds.
// KIE defaults to veo3_lite, but generation estimates need an explicit
// payload.model to look up a rate.
const veoPerVideo = (rates: Record<string, number>): ModelPricing => ({
  kind: "perUnit",
  unit: "generations",
  units: () => 1,
  select: [
    { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
  ],
  rates,
  source: pricePage("https://kie.ai/veo-3-1"),
});

// Rate-key form of a Kling market `input.duration`. Those schemas type the
// field as the STRING enum "5"|"10", so the key mirrors the wire value
// verbatim; scalarKey additionally tolerates the numeric spelling (5) a
// loosely-typed caller might send, which asString alone would drop.
//
// `defaultDuration` is applied only where upstream documents a default. The
// kling-2.6 pair passes none — `duration` is required there and no default is
// published, so an omitted field selects no rate and the estimate fails
// instead of guessing a tier.
const inputDurationKey = (
  p: Record<string, unknown>,
  defaultDuration?: string
): string | undefined =>
  scalarKey(asObject(p.input)?.duration) ?? defaultDuration;

// Per-video entry keyed by duration (Kling markets, Hailuo 02 standard): kie
// bills these families once per video, so `duration` selects a RATE instead of
// scaling one — units are fixed at 1 and the costHints.durationSeconds channel
// does not apply (same shape as veo).
const perVideoByDuration = (
  rates: Record<string, number>,
  url: string,
  defaultDuration?: string,
  asOf?: string
): ModelPricing => ({
  kind: "perUnit",
  unit: "generations",
  units: () => 1,
  select: [
    {
      name: "duration",
      pick: (p) => inputDurationKey(p, defaultDuration),
      ...(defaultDuration === undefined ? { required: true } : {}),
    },
  ],
  rates,
  source: pricePage(url, asOf),
});

// Per-video entry keyed by duration × resolution (Hailuo 02 image-to-video
// standard, both Hailuo 2.3 models, and the wan 2.5 pair). Same per-video basis
// as `perVideoByDuration`; the second axis exists because kie prices those
// cells separately. Only cells the page actually publishes get a rate, so an
// unpublished combination (2.3 at 10s/1080P, which upstream documents as
// unsupported) finds no rate and fails the estimate rather than being invented
// here.
//
// Each default is applied only where upstream documents one — same rule as
// `perVideoByDuration`. The Hailuo entries pass both, so an omitted field
// prices the documented row; the wan 2.5 pair passes neither, so an omitted
// field selects no rate and the estimate fails instead of guessing a cell.
//
// `asOf` defaults to the 2026-08-06 pull; a page-sourced entry (Seedance 1.0
// Pro Fast) passes the date its page was read.
const perVideoByDurationAndResolution = (
  rates: Record<string, number>,
  url: string,
  defaultDuration?: string,
  defaultResolution?: string,
  asOf = "2026-08-06"
): ModelPricing => ({
  kind: "perUnit",
  unit: "generations",
  units: () => 1,
  select: [
    {
      name: "duration",
      pick: (p) => inputDurationKey(p, defaultDuration),
      ...(defaultDuration === undefined ? { required: true } : {}),
    },
    {
      name: "resolution",
      pick: (p) => inputResolution(p) ?? defaultResolution,
      ...(defaultResolution === undefined ? { required: true } : {}),
    },
  ],
  rates,
  source: pricePage(url, asOf),
});

// November feed publishes all twenty Wan 2.6 Flash cells. Audio has no
// documented default, so require an explicit boolean even on the optional
// video-to-video wire field. Duration and resolution retain schema defaults.
const wan26Flash = (
  rates: Record<string, number>,
  model: string
): ModelPricing => ({
  kind: "perUnit",
  unit: "generations",
  units: () => 1,
  select: [
    { name: "duration", pick: (p) => inputDurationKey(p, "5") },
    { name: "resolution", pick: (p) => inputResolution(p) ?? "1080p" },
    {
      name: "audio",
      required: true,
      pick: (p) => {
        const audio = asObject(p.input)?.audio;
        return typeof audio === "boolean"
          ? audio
            ? "audio"
            : "no-audio"
          : undefined;
      },
    },
  ],
  rates,
  source: pricePage(
    `https://kie.ai/wan-2-6-flash?model=${encodeURIComponent(model)}`,
    "2026-11-04"
  ),
});

// Per-video entry keyed by resolution alone (the wan 2.2 A14B turbo pair). Same
// per-video basis as the two helpers above, minus the duration axis: kie bills
// these off one fixed ~5s clip and the schemas declare no duration field at
// all, so there is nothing for a second selector to read and the
// costHints.durationSeconds channel does not apply.
const perVideoByResolution = (
  rates: Record<string, number>,
  url: string,
  defaultResolution?: string
): ModelPricing => ({
  kind: "perUnit",
  unit: "generations",
  units: () => 1,
  select: [
    {
      name: "resolution",
      pick: (p) => inputResolution(p) ?? defaultResolution,
      ...(defaultResolution === undefined ? { required: true } : {}),
    },
  ],
  rates,
  source: pricePage(url),
});

// Kling 2.6 text/image-to-video: 4 per-video rates, duration × sound. The
// sound selector follows the kling-3.0 pattern (a "sound" segment appended to
// the key when the toggle is on), minus its multi_shots clause — the 2.6
// schemas have no multi_shots field.
const kling26Video = (url: string): ModelPricing => ({
  kind: "perUnit",
  unit: "generations",
  units: () => 1,
  select: [
    { name: "duration", pick: (p) => inputDurationKey(p), required: true },
    {
      name: "sound",
      pick: (p) => {
        const sound = asObject(p.input)?.sound;
        return sound === true
          ? "sound"
          : sound === false
            ? "silent"
            : undefined;
      },
      required: true,
    },
  ],
  rates: {
    "5|silent": 0.315,
    "10|silent": 0.63,
    "5|sound": 0.63,
    "10|sound": 1.26,
  },
  source: pricePage(url, KLING_REPRICED_AS_OF),
});

// Per-second video entry tiered by ONE nested `input` field, sourced from a
// kie pricing page URL rather than a /market/ slug. `defaultValue` mirrors the
// model's documented schema default and is applied only when the field is
// absent.
const tieredVideoPage = (
  field: string,
  rates: Record<string, number>,
  url: string,
  defaultValue?: string,
  asOf = "2026-08-06",
  units: (
    payload: Record<string, unknown>,
    hints?: CostHints
  ) => number | undefined = seconds
): ModelPricing => ({
  kind: "perUnit",
  unit: "seconds",
  units,
  select: [
    {
      name: field,
      pick: (p) => asString(asObject(p.input)?.[field]) ?? defaultValue,
      ...(defaultValue === undefined ? { required: true } : {}),
    },
  ],
  rates,
  source: pricePage(url, asOf),
});

// LTX 2.5 (Lightricks, ac-ujmlmh): seconds of output video by resolution,
// default 1080p; fps does not change the price. Every model's feed rows read
// "LTX 2.5 <Fast|Pro>, <task>, <resolution>" under the anchor
// https://kie.ai/ltx-2-5?model=<id>, which the models API pricingDesc
// repeats.
const LTX_25_AS_OF = "2026-11-20";
const ltx25Page = (
  model: string,
  rates: Record<string, number>,
  units: (
    payload: Record<string, unknown>,
    hints?: CostHints
  ) => number | undefined = ltx25Seconds
) =>
  tieredVideoPage(
    "resolution",
    rates,
    `https://kie.ai/ltx-2-5?model=${encodeURIComponent(model)}`,
    "1080p",
    LTX_25_AS_OF,
    units
  );

// Kling 4.5 Preview (ac-a6gs26, ac-fl3ig6, ac-lfrhsj) bills each second of output
// video by resolution, sound included: 11.8 credits ($0.059) at 480p and 44.2
// credits ($0.221) at 1080p. The feed rows "kling 4.5 preview, <task>,
// <resolution>", the models API pricingDesc, GET /api/v1/models/{model}/price
// and https://kie.ai/kling-4-5 agree, read 2026-12-27
// (tests/fixtures/kie-pricing-evidence/kling-4-5-preview-text-to-video-2026-12-27.json,
// tests/fixtures/kie-pricing-evidence/kling-4-5-preview-image-to-video-2026-12-27.json,
// tests/fixtures/kie-pricing-evidence/kling-4-5-preview-reference-to-video-2026-12-27.json).
// Recorded 3 s 480p clips billed exactly 35.4 credits, at success. An omitted
// resolution is 1080p, or 480p for a draft, which costs the same as any 480p
// clip. Reference images add nothing to the price.
//
// An omitted duration bills "the length stated in your prompt", or
// `unstatedSeconds` when it states none. On reference-to-video
// (`draftFixesOmittedDuration`), `draft: true` with an omitted duration always
// makes `unstatedSeconds` (10 s), ignoring any length stated in the prompt.
// Text-to-video requires a prompt. Estimate its unstated length with a
// warning unless the caller supplies the length via costHints.durationSeconds.
// The image variants require that hint when a prompt could set the length.
// A malformed wire duration (including null) always fails closed.
const KLING_45_PREVIEW_AS_OF = "2026-12-27";
const kling45PreviewVideo = (
  model: string,
  unstatedSeconds: number,
  options?: {
    draftFixesOmittedDuration?: boolean;
    estimateUnstatedSeconds?: boolean;
  }
): ModelPricing => {
  const draftFixesOmittedDuration = options?.draftFixesOmittedDuration === true;
  const draftFixed = (p: Record<string, unknown>): boolean =>
    draftFixesOmittedDuration && asObject(p.input)?.draft === true;
  const lengthIsInPrompt = (p: Record<string, unknown>): boolean => {
    const input = asObject(p.input);
    return (
      input?.duration === undefined &&
      !draftFixed(p) &&
      Boolean(asString(input?.prompt)?.trim())
    );
  };
  return {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) => {
      const wire = asObject(p.input)?.duration;
      if (wire !== undefined) return coerceSeconds(wire);
      if (draftFixed(p)) return unstatedSeconds;
      const hinted = hintSeconds(hints);
      if (hinted !== undefined) return hinted;
      if (lengthIsInPrompt(p) && !options?.estimateUnstatedSeconds)
        return undefined;
      return unstatedSeconds;
    },
    select: [
      {
        name: "resolution",
        pick: (p) =>
          inputResolution(p) ??
          (asObject(p.input)?.draft === true ? "480p" : "1080p"),
      },
    ],
    rates: { "480p": 0.059, "1080p": 0.221 },
    warn: (p, hints) =>
      lengthIsInPrompt(p) && hintSeconds(hints) === undefined
        ? [
            options?.estimateUnstatedSeconds
              ? `kie '${model}' assumes ${unstatedSeconds} s with duration omitted. If the prompt specifies a length, pass it in costHints.durationSeconds.`
              : `kie '${model}': duration is omitted, so KIE bills the length the ` +
                `prompt states, or ${unstatedSeconds} s when it states none; ` +
                "send input.duration, or pass the billed length as " +
                "costHints.durationSeconds",
          ]
        : [],
    source: pricePage(
      `https://kie.ai/kling-4-5?model=${encodeURIComponent(model)}`,
      KLING_45_PREVIEW_AS_OF
    ),
  };
};

// MAGI-2 (Sand.ai, ac-q90ngj) bills each second of output video at 17.6
// credits ($0.088) at 1080p, its only resolution, with or without sound;
// reference images, videos and audio add nothing. The feed rows
// "MAGI-2, <task>, 1080p", the models API pricingDesc,
// GET /api/v1/models/{model}/price and https://kie.ai/magi-2 agree, read
// 2026-12-27
// (tests/fixtures/kie-pricing-evidence/magi-2-<task>-2026-12-27.json).
// An omitted duration is KIE's documented 5 s; a malformed one (including
// null) fails closed.
const MAGI_2_AS_OF = "2026-12-27";
const magi2Video = (model: string): ModelPricing =>
  tieredVideoPage(
    "resolution",
    { "1080p": 0.088 },
    `https://kie.ai/magi-2?model=${encodeURIComponent(model)}`,
    "1080p",
    MAGI_2_AS_OF,
    (p) => {
      const wire = asObject(p.input)?.duration;
      return wire === undefined ? 5 : coerceSeconds(wire);
    }
  );

// Flat per-second video rate for the families whose evidence is a kie pricing
// page URL rather than a /market/ slug.
const flatVideoPage = (
  perUnit: number,
  url: string,
  asOf?: string
): ModelPricing => ({
  kind: "perUnit",
  unit: "seconds",
  units: seconds,
  select: [],
  rates: { "": perUnit },
  source: pricePage(url, asOf),
});

// kie resells ElevenLabs TTS through createTask and publishes those rates per
// 1000 characters; the table stores the per-CHARACTER rate (page USD / 1000)
// so units stay the raw character count, exactly like the elevenlabs provider
// entries. The text lives under the createTask `input` envelope here, not at
// the payload root.
const inputCharacters = (p: Record<string, unknown>): number | undefined => {
  const text = asString(asObject(p.input)?.text);
  return text ? text.length : undefined;
};

// text-to-dialogue bills the whole conversation: every turn's `text` summed.
// A malformed turn (no string `text`) stops the derivation rather than
// silently under-billing the rest — the same present-but-uncoercible rule the
// `seconds` helper applies to durations.
const dialogueCharacters = (p: Record<string, unknown>): number | undefined => {
  const dialogue = asObject(p.input)?.dialogue;
  if (!Array.isArray(dialogue)) return undefined;
  let total = 0;
  for (const turn of dialogue) {
    const text = asString(asObject(turn)?.text);
    if (text === undefined) return undefined;
    total += text.length;
  }
  return total > 0 ? total : undefined;
};

// Eleven v4 takes either a single `text` or a `dialogue` of {text, voice}
// segments, and KIE uses the dialogue (ignoring `text`) when both are sent, so
// units follow the same choice: the dialogue's summed text when a dialogue is
// present, else the single text.
const textOrDialogueCharacters = (
  p: Record<string, unknown>
): number | undefined =>
  asObject(p.input)?.dialogue !== undefined
    ? dialogueCharacters(p)
    : inputCharacters(p);

const perCharacterPage = (
  perUnit: number,
  url: string,
  units: (p: Record<string, unknown>) => number | undefined = inputCharacters,
  asOf = "2026-08-06"
): ModelPricing => ({
  kind: "perUnit",
  unit: "characters",
  units,
  select: [],
  rates: { "": perUnit },
  source: pricePage(url, asOf),
});

// MiniMax H3 (Hailuo 03): 2 tiers by resolution. The 2026-09-11 pull lists
// 8 credits/s ($0.04) at 768P and 13 credits/s ($0.065) at 2K, halved from
// the 2026-08-11 figures (16 / 26 credits, $0.08 / $0.13); confirmed by
// https://kie.ai/minimax-h3 on 2026-09-11. Documented upstream default is 2K
// when input.resolution is omitted. Output duration is a required wire
// field (int 4–15), so the output side needs no costHints channel.
//
// The page separately charges 4 credits ($0.02) per input image, halved
// from $0.04, and states "the first 5 images are free; additional images
// are charged separately" (https://kie.ai/minimax-h3, identical on the
// three ?model= pages; confirmed 2026-09-16, probe
// product-page-pricing-probe-2026-09-16T05-40-37Z.json under
// plans/ac-qbb8gt/build/evidence/). The callable image and reference-image
// fields expose finite counts, so the additive charge is exact: images
// across reference_image_urls, first_frame_url and last_frame_url are
// counted per request and only those beyond the fifth are charged. No
// committed recording holds a creditsConsumed value for an image-bearing
// job, so the threshold rests on the page text this entry already cites.
//
// Reference-video input is billed on both sides: the page states "Total Cost
// = Unit Price x (Generated Video Duration + Input Video Duration) +
// Additional Image Cost" (re-read 2026-09-17, ac-u8y5xg), and the docs bound
// reference_video_urls at three clips of 2–15 s, 15 s in total, with no
// duration in the request. miniMaxH3Video therefore wraps its resolver in
// inputPlusOutputSeconds: a reference-video request prices only with
// costHints.inputDurationSeconds — (input video duration + output seconds) x
// the resolution rate, plus the image surcharge — and fails closed with a
// warning naming that hint otherwise. No committed recording bills a
// reference-video job for this family either. The builder is shared by the
// three keys; the text- and image-to-video schemas carry no
// reference_video_urls, so their parsed payloads never reach the rule.

// Per-request free allowance from the page: the sixth image onward is
// charged.
const MINIMAX_H3_FREE_INPUT_IMAGES = 5;

const miniMaxH3Extra = (p: Record<string, unknown>): number | undefined => {
  const input = asObject(p.input);
  // A malformed reference_video_urls already fails the units resolver closed
  // (referenceVideoInput); the guard stays so the surcharge never prices a
  // payload the resolver rejected. Clips themselves are billed as seconds
  // through inputPlusOutputSeconds, never as an extra charge.
  const videos = input?.reference_video_urls;
  if (videos !== undefined && !Array.isArray(videos)) return undefined;

  let imageCount = 0;
  const referenceImages = input?.reference_image_urls;
  if (referenceImages !== undefined) {
    if (!Array.isArray(referenceImages)) return undefined;
    if (referenceImages.some((image) => typeof image !== "string")) {
      return undefined;
    }
    imageCount += referenceImages.length;
  }

  for (const field of ["first_frame_url", "last_frame_url"]) {
    const image = input?.[field];
    if (image === undefined) continue;
    if (typeof image !== "string") return undefined;
    imageCount += 1;
  }

  return Math.max(0, imageCount - MINIMAX_H3_FREE_INPUT_IMAGES) * 0.02;
};

const miniMaxH3Video = (key: string, url: string): ModelPricing => ({
  kind: "perUnit",
  unit: "seconds",
  units: inputPlusOutputSeconds(seconds),
  select: [
    {
      name: "resolution",
      pick: (p) => asString(asObject(p.input)?.resolution) ?? "2K",
    },
  ],
  rates: { "768P": 0.04, "2K": 0.065 },
  extra: miniMaxH3Extra,
  warn: inputDurationWarning(key, seconds),
  source: pricePage(url, "2026-09-11"),
});

// MiniMax H3 Image bills each output image by its total pixels (feed rows
// "MiniMax H3 Image, <task>, 1K / 2K (≤4.5 MP)" and "..., 4K (≤20 MP)", and
// the GET /api/v1/models pricingDesc, read 2026-11-12): 1.8 credits ($0.009)
// up to 4.5 MP, which covers the 1K and 2K tiers, and 5.5 credits ($0.0275)
// up to 20 MP (4K). The tier comes from `resolution` (documented default 2K)
// or, for a custom size, from width x height: the docs map up to 1,200,000
// pixels to 1K, up to 4,500,000 to 2K and anything larger to 4K. The pick
// fails closed on a size KIE rejects: one dimension alone, a custom size sent
// with resolution or aspect_ratio, a total outside 655,360-20,000,000 pixels,
// or a side ratio beyond 3:1. One image per task.
const miniMaxH3ImageTier = (p: Record<string, unknown>): string | undefined => {
  const input = asObject(p.input);
  const width = input?.width;
  const height = input?.height;
  if (width === undefined && height === undefined) {
    return asString(input?.resolution) ?? "2K";
  }
  if (
    typeof width !== "number" ||
    typeof height !== "number" ||
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    input?.resolution !== undefined ||
    input?.aspect_ratio !== undefined
  ) {
    return undefined;
  }
  const pixels = width * height;
  if (
    pixels < 655_360 ||
    pixels > 20_000_000 ||
    width > 3 * height ||
    height > 3 * width
  ) {
    return undefined;
  }
  if (pixels <= 1_200_000) return "1K";
  return pixels <= 4_500_000 ? "2K" : "4K";
};

// Image edit also bills every reference image, the first included: 0.5
// credits ($0.0025) each (feed row "MiniMax H3 Image, image edit, reference
// image (each)" and the pricingDesc, read 2026-11-12). The schema takes one to
// sixteen image_urls; any other shape fails closed.
const miniMaxH3ImageEditExtra = (
  p: Record<string, unknown>
): number | undefined => {
  const images = asObject(p.input)?.image_urls;
  if (!Array.isArray(images) || images.length === 0 || images.length > 16) {
    return undefined;
  }
  if (images.some((image) => typeof image !== "string")) return undefined;
  return images.length * 0.0025;
};

const miniMaxH3ImagePage = (
  url: string,
  extra?: (p: Record<string, unknown>) => number | undefined
): ModelPricing => ({
  kind: "perUnit",
  unit: "images",
  units: () => 1,
  select: [{ name: "resolution", required: true, pick: miniMaxH3ImageTier }],
  rates: { "1K": 0.009, "2K": 0.009, "4K": 0.0275 },
  ...(extra ? { extra } : {}),
  source: pricePage(url, "2026-11-12"),
});

// KIE Image Upscale bills one tier per task by its total OUTPUT pixels: the
// input width x height times upscale_factor squared (factor "1" keeps the
// input size). The payload cannot show that product, because the request
// carries only the image's URL, so the size comes from costHints.inputWidth
// and costHints.inputHeight. The tier edges are the docs table's own outputs
// (1024 x 1024 at factor 2, 4 and 8): up to 2048 x 2048 = 4,194,304 pixels
// ("≤ 4.19 MP") is 2K, up to 4096 x 4096 = 16,777,216 ("≤ 16.78 MP") is 4K,
// and up to 8192 x 8192 = 67,108,864 ("≤ 67.11 MP"), KIE's output cap, is 8K.
// Without a declared size the estimate quotes 8K, the most a task can bill, and
// warns. Fails closed on a factor outside "1" | "2" | "4" | "8", on a lone or
// non-integer hint, and on a size KIE answers with 422 and no charge (over
// 67,108,864 output pixels or 16,384 px per side).
const KIE_IMAGE_UPSCALE_FACTORS = new Set(["1", "2", "4", "8"]);
const KIE_IMAGE_UPSCALE_TIERS = [
  ["2K", 2048 * 2048],
  ["4K", 4096 * 4096],
  ["8K", 8192 * 8192],
] as const;
const KIE_IMAGE_UPSCALE_MAX_SIDE = 16_384;

type KieImageUpscaleSize =
  | { kind: "declared"; tier: string }
  | { kind: "undeclared" }
  | { kind: "invalid"; reason: string };

const isPositiveInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

const kieImageUpscaleSize = (
  p: Record<string, unknown>,
  hints?: CostHints
): KieImageUpscaleSize => {
  const declared = asObject(p.input)?.upscale_factor;
  const factor = declared === undefined ? "2" : declared;
  if (typeof factor !== "string" || !KIE_IMAGE_UPSCALE_FACTORS.has(factor)) {
    return {
      kind: "invalid",
      reason: 'upscale_factor must be the string "1", "2", "4" or "8"',
    };
  }
  const width = hints?.inputWidth;
  const height = hints?.inputHeight;
  if (width === undefined && height === undefined) {
    return { kind: "undeclared" };
  }
  if (!isPositiveInteger(width) || !isPositiveInteger(height)) {
    return {
      kind: "invalid",
      reason:
        "costHints.inputWidth and costHints.inputHeight must both be positive integers",
    };
  }
  const outWidth = width * Number(factor);
  const outHeight = height * Number(factor);
  const pixels = outWidth * outHeight;
  const tier = KIE_IMAGE_UPSCALE_TIERS.find(([, max]) => pixels <= max)?.[0];
  if (
    tier === undefined ||
    outWidth > KIE_IMAGE_UPSCALE_MAX_SIDE ||
    outHeight > KIE_IMAGE_UPSCALE_MAX_SIDE
  ) {
    return {
      kind: "invalid",
      reason: `a ${outWidth} x ${outHeight} output is over KIE's limits (67,108,864 pixels, 16,384 px per side), which KIE answers with 422 and no charge`,
    };
  }
  return { kind: "declared", tier };
};

const kieImageUpscaleWarnings = (
  p: Record<string, unknown>,
  hints?: CostHints
): string[] => {
  const size = kieImageUpscaleSize(p, hints);
  if (size.kind === "undeclared") {
    return [
      "kie 'kie/image-upscale' bills one tier by its output pixels (input width x height x upscale_factor squared), which the request cannot show; without costHints.inputWidth and costHints.inputHeight this estimate quotes the 8K tier, an upper bound.",
    ];
  }
  return size.kind === "invalid"
    ? [`kie 'kie/image-upscale': ${size.reason}.`]
    : [];
};

export const kie: Record<string, ModelPricing> = {
  // Vidu Q4 bills output seconds; audio does not change the rate.
  // HAR (2026-10-14): 3 s at 540p, audio omitted, creditsConsumed=21.6
  // (3 × 7.2 credits = $0.108), matching the published rate.
  "vidu-q4/image-to-video": tieredVideoPage(
    "resolution",
    { "540p": 0.036, "720p": 0.076, "1080p": 0.096, "2k": 0.152, "4k": 0.312 },
    "https://kie.ai/vidu-q4?model=vidu-q4%2Fimage-to-video",
    "720p",
    "2026-10-14",
    viduQ4Seconds
  ),
  // Vidu Q4 reference-to-video bills output seconds, independently of audio.
  // HAR (2026-10-14): 3 s at 540p, audio false, creditsConsumed=21.6
  // (3 × 7.2 credits = $0.108), matching the published rate.
  "vidu-q4/reference-to-video": tieredVideoPage(
    "resolution",
    { "540p": 0.036, "720p": 0.076, "1080p": 0.096, "2k": 0.152, "4k": 0.312 },
    "https://kie.ai/vidu-q4?model=vidu-q4%2Freference-to-video",
    "720p",
    "2026-10-14",
    viduQ4Seconds
  ),
  // ltx/2-5-fast-text-to-video: 10.8 / 15.6 / 22.8 credits ($0.054 / $0.078
  // / $0.114) per second at 720p / 1080p / 1440p, from the 2026-11-19 feed
  // rows and pricingDesc, re-read 2026-11-20 (evidence in
  // tests/fixtures/kie-pricing-evidence/ltx-2-5-fast-text-to-video-2026-11-20.json).
  // Duration defaults to 10 s.
  "ltx/2-5-fast-text-to-video": ltx25Page("ltx/2-5-fast-text-to-video", {
    "720p": 0.054,
    "1080p": 0.078,
    "1440p": 0.114,
  }),
  // ltx/2-5-fast-image-to-video: the same Fast rates per second of video at
  // 720p / 1080p / 1440p (feed rows "LTX 2.5 Fast, image to video, <res>" and
  // pricingDesc, re-read 2026-11-20; evidence in
  // tests/fixtures/kie-pricing-evidence/ltx-2-5-fast-image-to-video-2026-11-20.json).
  // The first-frame image adds no charge. Duration defaults to 10 s.
  "ltx/2-5-fast-image-to-video": ltx25Page("ltx/2-5-fast-image-to-video", {
    "720p": 0.054,
    "1080p": 0.078,
    "1440p": 0.114,
  }),
  // ltx/2-5-fast-audio-to-video: the same Fast rates per second, "billed on
  // the actual output length (which follows your audio, to 0.01 s)" (feed
  // rows "LTX 2.5 Fast, audio to video, <res>" and pricingDesc, re-read
  // 2026-11-20; evidence in
  // tests/fixtures/kie-pricing-evidence/ltx-2-5-fast-audio-to-video-2026-11-20.json).
  // Seconds resolve through ltx25AudioSeconds: the wire duration, else the
  // declared audio length cut to the limit.
  "ltx/2-5-fast-audio-to-video": ltx25Page(
    "ltx/2-5-fast-audio-to-video",
    { "720p": 0.054, "1080p": 0.078, "1440p": 0.114 },
    ltx25AudioSeconds
  ),
  // ltx/2-5-pro-text-to-video: 14.4 / 20.4 credits ($0.072 / $0.102) per
  // second at 720p / 1080p, the only Pro resolutions (feed rows "LTX 2.5 Pro,
  // text to video, <res>" and pricingDesc, re-read 2026-11-20; evidence in
  // tests/fixtures/kie-pricing-evidence/ltx-2-5-pro-text-to-video-2026-11-20.json).
  // Duration defaults to 10 s.
  "ltx/2-5-pro-text-to-video": ltx25Page("ltx/2-5-pro-text-to-video", {
    "720p": 0.072,
    "1080p": 0.102,
  }),
  // ltx/2-5-pro-image-to-video: the same Pro rates per second of video at
  // 720p / 1080p (feed rows "LTX 2.5 Pro, image to video, <res>" and
  // pricingDesc, re-read 2026-11-20; evidence in
  // tests/fixtures/kie-pricing-evidence/ltx-2-5-pro-image-to-video-2026-11-20.json).
  // The first-frame image adds no charge. Duration defaults to 10 s.
  "ltx/2-5-pro-image-to-video": ltx25Page("ltx/2-5-pro-image-to-video", {
    "720p": 0.072,
    "1080p": 0.102,
  }),
  veo3_lite: veoPerVideo({ "720p": 0.15, "1080p": 0.175, "4k": 0.75 }),

  // Veo auxiliaries — keyed by ENDPOINT, not by payload.model: the caller
  // passes the synthetic key as EstimateRequest.endpoint ("veo/extend",
  // "veo/get-1080p-video", "veo/get-4k-video"), exactly the convention the
  // suno rows below use, and the upstream payload stays untouched.
  //
  // Extend defaults to Lite (30 credits). Keep the selector so explicit
  // retired tiers fail to price instead of silently getting the Lite rate.
  "veo/extend": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [{ name: "model", pick: (p) => asString(p.model) ?? "lite" }],
    rates: { lite: 0.15 },
    source: pricePage("https://kie.ai/veo-3-1?model=veo%2Fextend"),
  },

  // Resolution upgrades, billed once per video on top of the original
  // generation. Neither request carries a tier selector (taskId + index only),
  // so both are flat.
  "veo/get-1080p-video": flatGenPage(
    0.025,
    "https://kie.ai/veo-3-1?model=veo%2Fget-1080p-video"
  ),
  "veo/get-4k-video": flatGenPage(
    0.6,
    "https://docs.kie.ai/veo3-api/get-veo-3-4k-video"
  ),

  // Kling 3.0 video: 6 rates, mode × sound. mode ∈ {"std","pro","4K"}.
  // 4K rate is the same with or without sound. Cites the 2026-09-11 feed
  // anchor https://kie.ai/kling-3-0, a single-tab page (ac-48rps2).
  "kling-3.0/video": {
    kind: "perUnit",
    unit: "seconds",
    units: seconds,
    select: [
      { name: "mode", pick: inputMode, required: true },
      {
        name: "sound",
        pick: (p) => {
          const input = asObject(p.input);
          return input?.sound === true ||
            (input?.sound === undefined && input?.multi_shots === true)
            ? "sound"
            : undefined;
        },
      },
    ],
    rates: {
      std: 0.0755,
      "std|sound": 0.1135,
      pro: 0.101,
      "pro|sound": 0.151,
      "4K": 0.3775,
      "4K|sound": 0.3775,
    },
    source: pricePage("https://kie.ai/kling-3-0", KLING_REPRICED_AS_OF),
  },

  // Kling 3.0 motion-control: 2 tiers by mode ("720p"|"1080p"). Audio is
  // not separately priced for motion-control. Cites the 2026-09-11 feed
  // anchor https://kie.ai/kling-3-motion-control, a single-tab page.
  "kling-3.0/motion-control": {
    kind: "perUnit",
    unit: "seconds",
    units: seconds,
    select: [{ name: "mode", pick: inputMode, required: true }],
    rates: { "720p": 0.1135, "1080p": 0.151 },
    source: pricePage(
      "https://kie.ai/kling-3-motion-control",
      KLING_REPRICED_AS_OF
    ),
  },

  // Kling O3 / Kling 3.0 Omni: all four tasks bill per output second. Text
  // and image input share the resolution × native-audio ladder. Reference
  // input adds a distinct video-input tier, while transformation always uses
  // that video-input ladder. The schemas document 720p as the unconditional
  // resolution default, so raw cost payloads use the same fallback.
  //
  // Output seconds only, on purpose (ac-u8y5xg): the family's four page tabs
  // print the "with video input" tier and no "(input video duration + output
  // video duration)" rule (kie.ai/kling-o3, re-read 2026-09-16 and
  // 2026-09-17), and the committed recordings agree. At the rates before the
  // 2026-11-05 reprice, the text-to-video fixture
  // (kling-30-omni-text-to-video_899269928: 720p, duration 5, audio off)
  // billed 70 credits = 5 s x 14, and its 5-second result clip is the
  // single video_urls entry of the transformation fixture
  // (kling-30-omni-transformation_2355785254: 720p, duration omitted), which
  // billed 100 credits = 5 s x 20 — the video-input cell for the output
  // seconds alone, where the rule would bill (5 + 5) x 20 = 200. So
  // costHints.inputDurationSeconds is ignored by both video-input entries,
  // and tests/unit/cost-pricing.test.ts pins that.
  "kling-3.0-omni/text-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: seconds,
    select: [
      { name: "resolution", pick: (p) => inputResolution(p) ?? "720p" },
      {
        name: "audio",
        pick: (p) => (asObject(p.input)?.audio === true ? "audio" : undefined),
      },
    ],
    rates: {
      "720p": 0.0755,
      "720p|audio": 0.101,
      "1080p": 0.101,
      "1080p|audio": 0.126,
      "4k": 0.3775,
      "4k|audio": 0.3775,
    },
    source: pricePage(
      "https://kie.ai/kling-o3?model=kling-3.0-omni%2Ftext-to-video",
      KLING_REPRICED_AS_OF
    ),
  },
  "kling-3.0-omni/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: seconds,
    select: [
      { name: "resolution", pick: (p) => inputResolution(p) ?? "720p" },
      {
        name: "audio",
        pick: (p) => (asObject(p.input)?.audio === true ? "audio" : undefined),
      },
    ],
    rates: {
      "720p": 0.0755,
      "720p|audio": 0.101,
      "1080p": 0.101,
      "1080p|audio": 0.126,
      "4k": 0.3775,
      "4k|audio": 0.3775,
    },
    source: pricePage(
      "https://kie.ai/kling-o3?model=kling-3.0-omni%2Fimage-to-video",
      KLING_REPRICED_AS_OF
    ),
  },
  "kling-3.0-omni/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: seconds,
    select: [
      { name: "resolution", pick: (p) => inputResolution(p) ?? "720p" },
      {
        name: "mode",
        pick: (p) => {
          const input = asObject(p.input);
          const videoUrls = input?.video_urls;
          if (Array.isArray(videoUrls) && videoUrls.length > 0) return "video";
          return input?.audio === true ? "audio" : undefined;
        },
      },
    ],
    rates: {
      "720p": 0.0755,
      "720p|audio": 0.101,
      "720p|video": 0.1135,
      "1080p": 0.101,
      "1080p|audio": 0.126,
      "1080p|video": 0.151,
      "4k": 0.3775,
      "4k|audio": 0.3775,
      "4k|video": 0.3775,
    },
    source: pricePage(
      "https://kie.ai/kling-o3?model=kling-3.0-omni%2Freference-to-video",
      KLING_REPRICED_AS_OF
    ),
  },
  "kling-3.0-omni/transformation": {
    kind: "perUnit",
    unit: "seconds",
    units: seconds,
    select: [{ name: "resolution", pick: (p) => inputResolution(p) ?? "720p" }],
    rates: { "720p": 0.1135, "1080p": 0.151, "4k": 0.3775 },
    source: pricePage(
      "https://kie.ai/kling-o3?model=kling-3.0-omni%2Ftransformation",
      KLING_REPRICED_AS_OF
    ),
  },

  // Kling 4.0: both tasks bill the output seconds (3-30, default 5) at 720p
  // 28.5 credits ($0.1425), 1080p 42.5 credits ($0.2125), and 4k 99 credits
  // ($0.495), resolution default 720p. Reference-to-video with video input
  // switches to 17 credits ($0.085), 25.5 credits ($0.1275), and 59 credits
  // ($0.295) on output + max(output, input) seconds (kling40ReferenceSeconds).
  // Setting dynamic_range to "hdr" (1080p and 4k only; 720p fails closed)
  // adds +8.5 credits/s ($0.0425) at 1080p or +14 credits/s ($0.07) at 4k on
  // output seconds only (kling40HdrExtra). Live feed rows, kie.ai/kling-4-0,
  // and GET /api/v1/models/{id}/price agree; read 2026-10-25 and 2026-11-21
  // (tests/fixtures/kie-pricing-evidence/kling-4-0-2026-11-21.json).
  "kling-4.0/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: kling40ReferenceSeconds,
    select: [
      { name: "resolution", pick: (p) => inputResolution(p) ?? "720p" },
      {
        name: "video",
        pick: (p) => (kling40VideoInput(p) ? "video" : undefined),
      },
    ],
    rates: {
      "720p": 0.1425,
      "720p|video": 0.085,
      "1080p": 0.2125,
      "1080p|video": 0.1275,
      "4k": 0.495,
      "4k|video": 0.295,
    },
    extra: kling40HdrExtra,
    warn: (p, hints) => [
      ...kling40ReferenceWarning("kling-4.0/reference-to-video")(p, hints),
      ...kling40HdrWarning("kling-4.0/reference-to-video", p),
    ],
    source: pricePage(
      "https://kie.ai/kling-4-0?model=kling-4.0%2Freference-to-video",
      "2026-11-21"
    ),
  },
  "kling-4.0/keyframe-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: kling40Seconds,
    select: [{ name: "resolution", pick: (p) => inputResolution(p) ?? "720p" }],
    rates: { "720p": 0.1425, "1080p": 0.2125, "4k": 0.495 },
    extra: kling40HdrExtra,
    warn: (p) => kling40HdrWarning("kling-4.0/keyframe-to-video", p),
    source: pricePage(
      "https://kie.ai/kling-4-0?model=kling-4.0%2Fkeyframe-to-video",
      "2026-11-21"
    ),
  },

  // Kling 4.0 Flash keyframe-to-video bills the output seconds (3-20, default
  // 5) at its only resolution, 720p: 17 credits ($0.085) per second (feed row
  // "kling 4.0 flash, keyframe-to-video, 720P" and the pricingDesc, read
  // 2026-11-12). The docs callback examples (285 credits for 10 s) are copies
  // of the non-Flash page's, not Flash bills. A recorded 3 s clip billed 51
  // credits at submission (task 62fe12784956c0a508180622b41b5933; evidence in
  // tests/fixtures/kie-pricing-evidence/kling-40-flash-keyframe-to-video-2026-11-12.json).
  "kling-4.0/flash-keyframe-to-video": tieredVideoPage(
    "resolution",
    { "720p": 0.085 },
    "https://kie.ai/kling-4-0-flash?model=kling-4.0%2Fflash-keyframe-to-video",
    "720p",
    "2026-11-12",
    kling40Seconds
  ),

  // Kling 4.0 Flash reference-to-video bills at 720p, its only resolution: 17
  // credits ($0.085) per output second without video input, and with video
  // input (video_urls or a video element) 11.3 credits ($0.0565) per second
  // on output + max(output, input) seconds, as Kling 4.0's reference model
  // bills (feed rows "kling 4.0 flash, reference-to-video, 720P ..." and the
  // pricingDesc, read 2026-11-12). The docs callback examples (425 credits for
  // 10 s) are copies of the non-Flash page's, not Flash bills. A recorded 3 s
  // clip from one reference image billed 51 credits at submission (task
  // a62dde4a03c2eb1942edd41800ec4e8b; evidence in
  // tests/fixtures/kie-pricing-evidence/kling-40-flash-reference-to-video-2026-11-12.json).
  "kling-4.0/flash-reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: kling40ReferenceSeconds,
    select: [
      { name: "resolution", pick: (p) => inputResolution(p) ?? "720p" },
      {
        name: "video",
        pick: (p) => (kling40VideoInput(p) ? "video" : undefined),
      },
    ],
    rates: { "720p": 0.085, "720p|video": 0.0565 },
    warn: kling40ReferenceWarning("kling-4.0/flash-reference-to-video"),
    source: pricePage(
      "https://kie.ai/kling-4-0-flash?model=kling-4.0%2Fflash-reference-to-video",
      "2026-11-12"
    ),
  },

  // Kling 4.5 Preview: kling45PreviewVideo holds the rates and the evidence.
  "kling-4.5-preview/text-to-video": kling45PreviewVideo(
    "kling-4.5-preview/text-to-video",
    30,
    { estimateUnstatedSeconds: true }
  ),
  "kling-4.5-preview/image-to-video": kling45PreviewVideo(
    "kling-4.5-preview/image-to-video",
    30
  ),
  "kling-4.5-preview/reference-to-video": kling45PreviewVideo(
    "kling-4.5-preview/reference-to-video",
    10,
    { draftFixesOmittedDuration: true }
  ),

  // kling-4-0/image (Kling 4.0 Image, ac-i4vebc): per output image by
  // resolution, in default or series mode: 11.3 / 17 / 28.3 credits ($0.0565 /
  // $0.085 / $0.1415) at 2k / 4k / 8k, plus 0.5 credits ($0.0025) for each
  // reference image or element. The 2026-11-19 feed rows ("kling image 4.0,
  // image, 2K" ... "reference image or element (each)") and the models API
  // pricingDesc agree (evidence in
  // tests/fixtures/kie-pricing-evidence/kling-4-0-image-2026-11-19.json). The
  // output count is `count`, default 1, which series mode requires; the
  // reference charge is read as once per task, as the pricingDesc words it
  // ("Each reference image or element adds 0.5 credits"), and no recorded run
  // has references yet. A recorded 2k text-to-image billed 11.3 credits.
  "kling-4-0/image": {
    kind: "perUnit",
    unit: "images",
    units: kling40ImageCount,
    select: [{ name: "resolution", pick: (p) => inputResolution(p) ?? "2k" }],
    rates: { "2k": 0.0565, "4k": 0.085, "8k": 0.1415 },
    extra: kling40ImageReferenceExtra,
    source: pricePage(
      "https://kie.ai/kling-image-4-0?model=kling-4-0%2Fimage",
      "2026-11-19"
    ),
  },

  // kling-4-0/long-image (Kling 4.0 Long Image, ac-zakqnf): one long image
  // per task, priced by skill, length and resolution, plus 0.5 credits
  // ($0.0025) for each input image (product, style or subject). The
  // 2026-11-19 feed rows ("kling image 4.0, long-image, E-commerce Short 1K"
  // ... "Webpage 2K", "input image (each)") and the models API pricingDesc
  // agree: ecommerce Short 42.5 / 51, Medium 84.5 / 99, Long 141 / 155
  // credits and webpage 99 / 107.5 credits at 1K / 2K. The docs' resolution
  // text says the price depends only on resolution; the feed is followed.
  // An ecommerce request without length is medium (the docs default). A
  // recorded ecommerce Short 1K page from one product image billed 43
  // credits (evidence in
  // tests/fixtures/kie-pricing-evidence/kling-4-0-long-image-2026-11-19.json).
  "kling-4-0/long-image": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [
      {
        name: "skill",
        required: true,
        pick: (p) => {
          const skill = asString(asObject(p.input)?.skill)?.toLowerCase();
          return skill === "ecommerce" || skill === "webpage"
            ? skill
            : undefined;
        },
      },
      {
        name: "length",
        pick: (p) => {
          const input = asObject(p.input);
          if (asString(input?.skill)?.toLowerCase() !== "ecommerce") {
            return undefined;
          }
          return asString(input?.length) ?? "medium";
        },
      },
      { name: "resolution", pick: (p) => inputResolution(p) ?? "2k" },
    ],
    rates: {
      "ecommerce|short|1k": 0.2125,
      "ecommerce|short|2k": 0.255,
      "ecommerce|medium|1k": 0.4225,
      "ecommerce|medium|2k": 0.495,
      "ecommerce|long|1k": 0.705,
      "ecommerce|long|2k": 0.775,
      "webpage|1k": 0.495,
      "webpage|2k": 0.5375,
    },
    extra: kling40LongImageInputExtra,
    source: pricePage(
      "https://kie.ai/kling-image-4-0?model=kling-4-0%2Flong-image",
      "2026-11-19"
    ),
  },

  // Kling 3.0 Turbo: 2 tiers by resolution. The 2026-11-05 feed prints 720p =
  // 20.2 credits/s ($0.101) and 1080p = 25.2 credits/s ($0.126).
  "kling/v3-turbo-image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: seconds,
    select: [{ name: "resolution", pick: inputResolution, required: true }],
    rates: { "720p": 0.101, "1080p": 0.126 },
    source: pricePage("https://kie.ai/kling-3-0-turbo", KLING_REPRICED_AS_OF),
  },
  "kling/v3-turbo-text-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: seconds,
    select: [{ name: "resolution", pick: (p) => inputResolution(p) ?? "720p" }],
    rates: { "720p": 0.101, "1080p": 0.126 },
    source: pricePage("https://kie.ai/kling-3-0-turbo", KLING_REPRICED_AS_OF),
  },

  // wan/2.2 A14B Turbo text/image-to-video — per VIDEO, not per second. kie
  // bills one fixed ~5s clip and neither schema declares a duration field, so
  // resolution is the only axis: 480p 40 credits ($0.20), 720p 80 credits
  // ($0.40). 720p is both the documented and the schema default, so an omitted
  // resolution prices the 720p row.
  //
  // kie also publishes a 580p cell for both directions (60 credits, $0.30) and
  // it is deliberately absent here: the docs fragments enumerate `resolution`
  // as 480p|720p only — mirrored by `Wan22A14bTurboResolutionSchema` — so no
  // request this package can build reaches that row. Add the cell if upstream
  // ever widens the enum.
  "wan/2-2-a14b-text-to-video-turbo": perVideoByResolution(
    { "480p": 0.2, "720p": 0.4 },
    "https://kie.ai/wan/v2-2?model=wan%2F2-2-a14b-text-to-video-turbo",
    "720p"
  ),
  "wan/2-2-a14b-image-to-video-turbo": perVideoByResolution(
    { "480p": 0.2, "720p": 0.4 },
    "https://kie.ai/wan/v2-2?model=wan%2F2-2-a14b-image-to-video-turbo",
    "720p"
  ),

  // wan/2.2 A14B Turbo speech-to-video — per SECOND by resolution: 12 / 18 / 24
  // credits ($0.06 / $0.09 / $0.12). All three cells are reachable
  // (`Wan22ExtendedResolutionSchema`), and the default pick mirrors the
  // schema's "480p".
  //
  // The schema's output length is exact from num_frames / frames_per_second,
  // including the documented 80/16 defaults and non-default combinations.
  "wan/2-2-a14b-speech-to-video-turbo": tieredVideoPage(
    "resolution",
    { "480p": 0.06, "580p": 0.09, "720p": 0.12 },
    "https://kie.ai/wan-speech-to-video-turbo",
    "480p",
    "2026-08-11",
    wanSpeechSeconds
  ),

  // wan/2.2 Animate move/replace — per SECOND by resolution: 6 / 9.5 / 12.5
  // credits ($0.03 / $0.0475 / $0.0625). Both ops share one page and one rate
  // card. Neither schema has a duration field (the output inherits the driving
  // video's length), so seconds arrive through costHints.durationSeconds.
  "wan/2-2-animate-move": tieredVideoPage(
    "resolution",
    { "480p": 0.03, "580p": 0.0475, "720p": 0.0625 },
    "https://kie.ai/wan-animate",
    "480p",
    "2026-08-11"
  ),
  "wan/2-2-animate-replace": tieredVideoPage(
    "resolution",
    { "480p": 0.03, "580p": 0.0475, "720p": 0.0625 },
    "https://kie.ai/wan-animate",
    "480p",
    "2026-08-11"
  ),

  // wan/2.5 text/image-to-video — per VIDEO by duration × resolution, with all
  // four cells published: 5s/720p $0.30, 5s/1080p $0.50, 10s/720p $0.60,
  // 10s/1080p $1.00.
  //
  // Neither axis takes a fallback. `duration` is a required "5"|"10" string
  // enum with no documented default, and the docs fragments give `resolution`
  // an enum plus an *example* of 1080p but no `default:` key. An omitted field
  // therefore selects no rate and fails loudly rather than quoting a tier
  // upstream never named — the kling-2.6 / grok-imagine precedent.
  "wan/2-5-text-to-video": perVideoByDurationAndResolution(
    { "5|720p": 0.3, "5|1080p": 0.5, "10|720p": 0.6, "10|1080p": 1 },
    "https://kie.ai/wan-2-5?model=wan%2F2-5-text-to-video"
  ),
  "wan/2-5-image-to-video": perVideoByDurationAndResolution(
    { "5|720p": 0.3, "5|1080p": 0.5, "10|720p": 0.6, "10|1080p": 1 },
    "https://kie.ai/wan-2-5?model=wan%2F2-5-image-to-video"
  ),

  // wan/2.6 standard trio — per VIDEO by duration × resolution, every cell
  // listed. The 2026-11-04 feed and https://kie.ai/wan-2-6 print 105 and 210
  // credits at 5 s and 10 s 1080p, where the frozen pull printed 104.5 and 209.5
  // (tests/fixtures/kie-pricing-evidence/feed-drift-2026-11-04.json). No recording
  // bills these cells.
  //   5s  $0.35 / $0.525       10s $0.70 / $1.05        15s $1.05 / $1.575
  //
  // Two asymmetries against the wan 2.5 pair directly above:
  //
  //  - Both axes take a fallback here. All five wan 2.6 schemas document
  //    `duration` default "5" and `resolution` default "1080p", so an omitted
  //    field prices the documented 5s/1080p row instead of failing. The 2.5
  //    pair documents neither default, which is why it passes none.
  //  - video-to-video stops at 10s. Its Wan26VideoDurationSchema is "5"|"10"
  //    while the text- and image-input siblings take "5"|"10"|"15", so it gets
  //    four cells, not six. The kie page prints 15s rows across the family, but
  //    pricing a duration this model's own guard rejects would quote a video
  //    that cannot be ordered.
  //
  "wan/2-6-flash-image-to-video": wan26Flash(
    {
      "15|1080p|no-audio": 0.45,
      "10|1080p|no-audio": 0.3,
      "5|1080p|no-audio": 0.15,
      "10|1080p|audio": 0.6,
      "15|1080p|audio": 0.9,
      "5|1080p|audio": 0.3,
      "15|720p|no-audio": 0.3,
      "5|720p|no-audio": 0.1,
      "10|720p|no-audio": 0.2,
      "15|720p|audio": 0.6,
      "10|720p|audio": 0.4,
      "5|720p|audio": 0.2,
    },
    "wan/2-6-flash-image-to-video"
  ),
  "wan/2-6-flash-video-to-video": wan26Flash(
    {
      "5|1080p|no-audio": 0.15,
      "10|1080p|no-audio": 0.3,
      "10|1080p|audio": 0.6,
      "5|1080p|audio": 0.3,
      "5|720p|no-audio": 0.1,
      "10|720p|no-audio": 0.2,
      "10|720p|audio": 0.4,
      "5|720p|audio": 0.2,
    },
    "wan/2-6-flash-video-to-video"
  ),
  "wan/2-6-text-to-video": {
    ...perVideoByDurationAndResolution(
      {
        "5|720p": 0.35,
        "5|1080p": 0.525,
        "10|720p": 0.7,
        "10|1080p": 1.05,
        "15|720p": 1.05,
        "15|1080p": 1.575,
      },
      "https://kie.ai/wan-2-6?model=wan%2F2-6-text-to-video",
      "5",
      "1080p"
    ),
    source: pricePage(
      "https://kie.ai/wan-2-6?model=wan%2F2-6-text-to-video",
      "2026-11-04"
    ),
  },
  "wan/2-6-image-to-video": {
    ...perVideoByDurationAndResolution(
      {
        "5|720p": 0.35,
        "5|1080p": 0.525,
        "10|720p": 0.7,
        "10|1080p": 1.05,
        "15|720p": 1.05,
        "15|1080p": 1.575,
      },
      "https://kie.ai/wan-2-6?model=wan%2F2-6-image-to-video",
      "5",
      "1080p"
    ),
    source: pricePage(
      "https://kie.ai/wan-2-6?model=wan%2F2-6-image-to-video",
      "2026-11-04"
    ),
  },
  "wan/2-6-video-to-video": {
    ...perVideoByDurationAndResolution(
      {
        "5|720p": 0.35,
        "5|1080p": 0.525,
        "10|720p": 0.7,
        "10|1080p": 1.05,
      },
      "https://kie.ai/wan-2-6?model=wan%2F2-6-video-to-video",
      "5",
      "1080p"
    ),
    source: pricePage(
      "https://kie.ai/wan-2-6?model=wan%2F2-6-video-to-video",
      "2026-11-04"
    ),
  },

  // wan/3.0 video — resolution-tiered per second, from the 2026-09-11 catalog
  // pull. Both models bill on the request's `resolution`, which kie spells in
  // UPPERCASE for this family, so the rate keys are the wire values verbatim.
  //
  // 480P and 1080P are the catalog's published `usdPrice`, reducing exactly
  // from their `creditPrice` at the $0.005 basis the rest of the catalog
  // follows:
  //   standard  480P $0.04    1080P $0.16
  //   prime     480P $0.0612  720P $0.126    1080P $0.252
  //
  // The standard 720P cell is a documented three-way conflict on the pull
  // date: the feed publishes $0.09 at 16 credits, while
  // https://kie.ai/wan3.0-video prints "16 credits/s for 720P ($0.08/s)" and
  // the $0.005 credit basis both give $0.08 — and the 2026-08-25 feed had
  // instead published the duplicated 1080P figure $0.16. Resolved to the
  // page-and-credit figure $0.08, following the seedance-2 / grok-image-video
  // rate-conflict precedents (keep the credit-basis figure in the runtime,
  // record the feed's USD as the conflict); the feed's $0.09 is recorded as
  // an explicit `rate-conflict` (`wan-3-0-720p-rate-conflict`, exception
  // `wan/3-0-video|720P`) so the guard neither executes nor hides it.
  //
  // prime 480P — creditPrice 12.2 implies $0.061 against a published
  //   $0.0612, a rounding artifact in the credit column (12.24 shown as
  //   12.2). The published figure is the more precise of the two.
  //
  // Correct from a real invoice when one exists; until then the guard keeps
  // this table equal to the official evidence rather than to inference.
  //
  // A `-1` duration selects a model-chosen "intelligent duration". Left to the
  // shared `seconds` resolver that would pass through as -1 and quote a
  // negative cost, so these two entries use `wan30Seconds`, which fails closed
  // on the sentinel unless the caller declares the realized length through
  // costHints.durationSeconds. An omitted duration also fails closed, matching
  // every other kie video entry.
  //
  // Both pages also print the billing rule: "(input video duration + output
  // video duration) x unit price" (byte-identical on 2026-09-11 and
  // 2026-09-16; probe product-page-pricing-probe-2026-09-16T113759Z.json
  // under plans/ac-ge9l10/build/evidence/). The input side is the summed
  // length of the `reference_video_urls` clips — the docs bound each clip to
  // 1-15 s, the total to 15 s and input + output to 30 s — and the clips are
  // URLs with no duration in the request, so it is caller-declared through
  // costHints.inputDurationSeconds (wan30Video above). With no video input
  // the estimate is the output-only figure it always was; a reference-video
  // request with no valid declaration fails closed with a warning naming the
  // hint, as the sentinel fails closed without costHints.durationSeconds. No
  // other Wan 3.0 input (images, audio, a document, a link) carries a
  // duration charge on either page. No committed recording holds a
  // creditsConsumed value for a Wan 3.0 job, so the rule rests on the page
  // text these entries already cite (ac-ge9l10).
  //
  // Both entries cite the family's live feed anchors,
  // https://kie.ai/wan3.0-video and https://kie.ai/wan3.0-video-prime (HTTP
  // 200 on 2026-09-11); the original `?model=wan%2F3-0-video` and
  // `?model=wan%2F3-0-video-prime` page URLs both answered HTTP 404 that day.
  // The prime URL was hand-authored in 029c451a because the 2026-08-25 feed
  // rows for the model carried an empty anchor; the 2026-09-11 feed is the
  // first to publish one, and on 2026-09-11 the live prime page printed the
  // same three cells (12.2 / 25.2 / 50.4 credits/s) as this table (ac-8zpa7l).
  "wan/3-0-video": wan30Video(
    "wan/3-0-video",
    { "480P": 0.04, "720P": 0.08, "1080P": 0.16 },
    "https://kie.ai/wan3.0-video",
    "2026-09-11"
  ),
  "wan/3-0-video-prime": wan30Video(
    "wan/3-0-video-prime",
    { "480P": 0.0612, "720P": 0.126, "1080P": 0.252 },
    "https://kie.ai/wan3.0-video-prime",
    "2026-08-25"
  ),

  // HappyWan (https://docs.kie.ai/market/happywan/video and .../video-prime,
  // read 2026-12-08). Both bill per second by resolution, 1080P by default.
  // Evidence: tests/fixtures/kie-pricing-evidence/happywan-2026-12-08.json
  // (the live feed rows and the models API pricingDesc, which agree).
  //
  // happywan/video: 10 / 20 / 40 credits ($0.05 / $0.10 / $0.20) per second
  // at 480P / 720P / 1080P, on "output video duration + total duration of the
  // input videos in reference_video_urls" ("input video seconds are billed at
  // the same rate as output seconds"): Wan 3.0's rule, so wan30Video. The
  // default `duration: -1` bills the length the model picks, which the
  // request does not carry, so it needs costHints.durationSeconds.
  "happywan/video": wan30Video(
    "happywan/video",
    { "480P": 0.05, "720P": 0.1, "1080P": 0.2 },
    "https://kie.ai/happywan?model=happywan%2Fvideo",
    "2026-12-08"
  ),
  // happywan/video-prime: output video 13.6 / 28 / 56 / 102 / 118 credits
  // ($0.068 / $0.14 / $0.28 / $0.51 / $0.59) per second at 480P / 720P /
  // 1080P / 4K / 4K HDR, and input reference video 8.16 / 16.8 / 33.6 / 62 /
  // 62 credits ($0.0408 / $0.084 / $0.168 / $0.31 / $0.31) per second.
  // Evidence: tests/fixtures/kie-pricing-evidence/happywan-prime-4k-2026-12-17.json
  // (re-read live 2026-12-18).
  "happywan/video-prime": happyWanVideoPrime(
    "happywan/video-prime",
    {
      "480P": 0.068,
      "720P": 0.14,
      "1080P": 0.28,
      "4K": 0.51,
      "4K|hdr": 0.59,
    },
    "https://kie.ai/happywan?model=happywan%2Fvideo-prime",
    "2026-12-18"
  ),

  // Muse Image 2.0 returns one image, including edits and composites.
  // The KIE feed and /api/v1/models/muse/image-2-0/price agree on one
  // credit for both 1K and 2K, regardless of the reference count.
  "muse/image-2-0": flatImagePricePage(
    0.005,
    "https://kie.ai/muse-image-2?model=muse%2Fimage-2-0",
    "2026-12-28",
    () => 1
  ),
  // Muse Video 2.0 (Meta): 6 credits ($0.03) per second of generated video at
  // 720p, its only resolution, from the feed row "Muse Video 2.0, video
  // generation, 720p" (anchor https://kie.ai/muse-video-2?model=muse%2Fvideo-2-0)
  // and the models API pricingDesc, read 2026-12-18 and again 2026-12-19,
  // tests/fixtures/kie-pricing-evidence/muse-video-2-0-2026-12-19.json. The
  // pricingDesc and the product page bill "per second of generated video" and
  // say sound and reference images are included. Neither names a charge for
  // reference_videos, reference_audios or previous_video (no recording covers
  // them yet), so only the output seconds price. duration: museVideo20Seconds.
  "muse/video-2-0": tieredVideoPage(
    "resolution",
    { "720p": 0.03 },
    "https://kie.ai/muse-video-2?model=muse%2Fvideo-2-0",
    "720p",
    "2026-12-19",
    museVideo20Seconds
  ),

  // MAGI-2: magi2Video holds the rate and the evidence.
  "magi-2/image-to-video": magi2Video("magi-2/image-to-video"),
  "magi-2/reference-to-video": magi2Video("magi-2/reference-to-video"),

  // wan/2.7 video — resolution-tiered per second as of the 2026-08-06 pull
  // (was a flat $0.10/s across all four variants, which overcharged 720p by
  // 25% and undercharged 1080p by 17%). All four variants share the same two
  // cells: 720p 16 credits/s ($0.08), 1080p 24 credits/s ($0.12). The schemas
  // declare `resolution` as "720p"|"1080p" and document 1080p as the default,
  // so an omitted field prices the 1080p row.
  "wan/2-7-text-to-video": tieredVideoPage(
    "resolution",
    { "720p": 0.08, "1080p": 0.12 },
    "https://kie.ai/wan-2-7-video?model=wan%2F2-7-text-to-video",
    "1080p"
  ),
  "wan/2-7-image-to-video": tieredVideoPage(
    "resolution",
    { "720p": 0.08, "1080p": 0.12 },
    "https://kie.ai/wan-2-7-video?model=wan%2F2-7-image-to-video",
    "1080p"
  ),
  "wan/2-7-r2v": tieredVideoPage(
    "resolution",
    { "720p": 0.08, "1080p": 0.12 },
    "https://kie.ai/wan-2-7-video?model=wan%2F2-7-r2v",
    "1080p"
  ),
  "wan/2-7-videoedit": tieredVideoPage(
    "resolution",
    { "720p": 0.08, "1080p": 0.12 },
    "https://kie.ai/wan-2-7-video?model=wan%2F2-7-videoedit",
    "1080p"
  ),

  // PixVerse V6 — per output second by the request's literal `quality` and
  // `generate_audio_switch` fields. The 2026-08-22 KIE catalog publishes one
  // shared ladder for text/image generation, a matching Extend ladder whose
  // only disagreeing cell is the 540p-with-audio defect recorded below, and a
  // higher Reference To Video ladder. Image-to-video requests that use
  // template_id have no caller-visible duration, so `seconds` returns
  // undefined and the estimator fails closed instead of guessing the
  // template's fixed length. Transition is priced from its own page tab under
  // the page-evidence rule in the header (ac-4v9ck1): the feed still has no
  // transition row in any snapshot or in the 2026-09-16 live pull.
  //
  // Citations (ac-8a8b42): the four entries cite the 2026-09-11 feed anchors,
  // three distinct deep links on https://kie.ai/pixverse-v6 with ?model=
  // pixverse-v6%2Fextend, %2Freference-to-video and %2Fimage-to-video.
  // text-to-video shares image-to-video's link because the feed prices both
  // directions on one "Text /Image to Video" row set anchored there. They
  // previously cited the POST-only pricing feed endpoint on api.kie.ai,
  // written in 5dafa5ab because the 2026-08-22 and 2026-08-25 rows carried
  // an empty anchor; a GET of that endpoint answers a JSON error body ("GET
  // request not supported"), not a page.
  //
  // Extend 540p-with-audio (ac-pfaypl): the feed row "pixverse-v6, Extend,
  // 540p(with aiduo)" prices 7.2 credits/s yet prints usdPrice 0.028 and
  // falPrice 0.035, the pair of the adjacent 5.6-credit rows (usdPrice is
  // falPrice x 0.8, so a copied falPrice copies the USD). The cell has read
  // that way in every pull since the first (2026-08-22, 08-25, 09-11 and the
  // 2026-09-16 scratch pull), so no refresh corrects it. The runtime holds
  // 0.036 on four agreeing sources: 7.2 credits x 0.005 USD; the product
  // page's extend tab ("540P: ... 7.2 credits/s ($0.036/s, with audio)",
  // read 2026-09-16); the text/image ladder's identical 540p|audio cell; and
  // the committed HARs, which bill PixVerse at the published credit price
  // (extend 360p 1 s: 4.0 credits; text-to-video 720p 5 s: 36.0 credits =
  // 7.2/s). The feed's 0.028 is recorded as an explicit `rate-conflict`
  // (`pixverse-v6-extend-540p-rate-conflict`, exception
  // `pixverse-v6/extend|540p|audio`, both in
  // scripts/lib/kie-pricing-reconciliation-rules.mjs), never quoted. The
  // transition tab prints the shared ladder although the feed still has no
  // row; transition is priced below from that tab under the header's
  // page-evidence rule (ac-4v9ck1).
  "pixverse-v6/text-to-video": pixverseV6(
    {
      "360p|no-audio": 0.02,
      "360p|audio": 0.028,
      "540p|no-audio": 0.028,
      "540p|audio": 0.036,
      "720p|no-audio": 0.036,
      "720p|audio": 0.048,
      "1080p|no-audio": 0.072,
      "1080p|audio": 0.092,
    },
    "image-to-video",
    true
  ),
  "pixverse-v6/image-to-video": pixverseV6(
    {
      "360p|no-audio": 0.02,
      "360p|audio": 0.028,
      "540p|no-audio": 0.028,
      "540p|audio": 0.036,
      "720p|no-audio": 0.036,
      "720p|audio": 0.048,
      "1080p|no-audio": 0.072,
      "1080p|audio": 0.092,
    },
    "image-to-video",
    true
  ),
  "pixverse-v6/extend": pixverseV6(
    {
      "360p|no-audio": 0.02,
      "360p|audio": 0.028,
      "540p|no-audio": 0.028,
      "540p|audio": 0.036,
      "720p|no-audio": 0.036,
      "720p|audio": 0.048,
      "1080p|no-audio": 0.072,
      "1080p|audio": 0.092,
    },
    "extend",
    false
  ),
  // The feed read 2026-11-04 prints the shared ladder for reference-to-video
  // too, in place of September's 4.5-20.7 credits, and the committed HAR billed
  // 4 credits for 1 s at 360p without audio (cost learning pass 1).
  "pixverse-v6/reference-to-video": pixverseV6(
    {
      "360p|no-audio": 0.02,
      "360p|audio": 0.028,
      "540p|no-audio": 0.028,
      "540p|audio": 0.036,
      "720p|no-audio": 0.036,
      "720p|audio": 0.048,
      "1080p|no-audio": 0.072,
      "1080p|audio": 0.092,
    },
    "reference-to-video",
    true,
    "2026-11-04"
  ),
  // transition: page-sourced (ac-4v9ck1). No feed row in any snapshot; the
  // page's groupData declares the transition tab and its pricingDesc prints
  // the shared text/image ladder byte-for-byte (every USD cell = credits x
  // $0.005; 4.0/5.6/5.6/7.2/7.2/9.6/14.4/18.4 credits/s). Unlike its four
  // siblings, `path` is the tab's own name because there is no feed anchor
  // to inherit. generate_audio_switch defaults to false in
  // PixverseV6TransitionInputSchema, so an omitted switch selects no-audio
  // (extend's explicit-boolean rule does not apply). The manifest classifies
  // the key upstream-unmappable with linkedRows [] on purpose; its eight
  // runtime variants are pricing-only exceptions citing the page read.
  "pixverse-v6/transition": pixverseV6(
    {
      "360p|no-audio": 0.02,
      "360p|audio": 0.028,
      "540p|no-audio": 0.028,
      "540p|audio": 0.036,
      "720p|no-audio": 0.036,
      "720p|audio": 0.048,
      "1080p|no-audio": 0.072,
      "1080p|audio": 0.092,
    },
    "transition",
    true,
    "2026-09-22"
  ),

  // PixVerse V6 Max — the same quality × audio selection as V6 on a ladder of
  // its own. The live feed's eight "pixverse-v6-max, Text /Image to Video"
  // rows, both tabs of https://kie.ai/pixverse-v6-max and the two docs
  // callback examples (5 s 720p without audio = 44 credits, both models)
  // agree, at $0.005 per credit; read 2026-10-25,
  // tests/fixtures/kie-pricing-evidence/pixverse-v6-max-2026-10-25.json.
  // Both entries cite the feed anchor, which is image-to-video's tab, as the
  // V6 text-to-video entry does. generate_audio_switch defaults to false in
  // both request schemas, so an omitted switch selects no-audio.
  "pixverse-v6-max/text-to-video": pixverseV6(
    {
      "360p|no-audio": 0.024,
      "360p|audio": 0.036,
      "540p|no-audio": 0.036,
      "540p|audio": 0.044,
      "720p|no-audio": 0.044,
      "720p|audio": 0.06,
      "1080p|no-audio": 0.088,
      "1080p|audio": 0.112,
    },
    "image-to-video",
    true,
    "2026-10-25",
    "pixverse-v6-max"
  ),
  "pixverse-v6-max/image-to-video": pixverseV6(
    {
      "360p|no-audio": 0.024,
      "360p|audio": 0.036,
      "540p|no-audio": 0.036,
      "540p|audio": 0.044,
      "720p|no-audio": 0.044,
      "720p|audio": 0.06,
      "1080p|no-audio": 0.088,
      "1080p|audio": 0.112,
    },
    "image-to-video",
    true,
    "2026-10-25",
    "pixverse-v6-max"
  ),

  // PixVerse V7 text-to-video — per second of output by input.quality: 7.2 /
  // 14.2 / 28.4 / 53.4 credits ($0.036 / $0.071 / $0.142 / $0.267) at 480p /
  // 720p / 1080p / 2k, from the feed rows "pixverse-v7, Text to Video,
  // <quality>" (anchor https://kie.ai/pixverse-v7?model=pixverse-v7%2Ftext-to-video),
  // the models API pricingDesc and the docs, read 2026-12-15,
  // tests/fixtures/kie-pricing-evidence/pixverse-v7-2026-12-15.json. Unlike
  // V6, generated audio adds no charge, so only quality selects a rate. The
  // docs default an omitted quality to 1080p and an omitted duration to 10 s.
  "pixverse-v7/text-to-video": tieredVideoPage(
    "quality",
    { "480p": 0.036, "720p": 0.071, "1080p": 0.142, "2k": 0.267 },
    "https://kie.ai/pixverse-v7?model=pixverse-v7%2Ftext-to-video",
    "1080p",
    "2026-12-15",
    pixverseV7Seconds
  ),

  // PixVerse V7 image-to-video — the same per-second rates by input.quality
  // as text-to-video, from the feed rows "pixverse-v7, Image to Video,
  // <quality>" (anchor https://kie.ai/pixverse-v7?model=pixverse-v7%2Fimage-to-video),
  // the models API pricingDesc, GET /api/v1/models/{model}/price and the docs,
  // read 2026-12-16,
  // tests/fixtures/kie-pricing-evidence/pixverse-v7-image-to-video-2026-12-16.json.
  // The input image and generated audio add no charge; the same 1080p and
  // 10 s defaults apply.
  "pixverse-v7/image-to-video": tieredVideoPage(
    "quality",
    { "480p": 0.036, "720p": 0.071, "1080p": 0.142, "2k": 0.267 },
    "https://kie.ai/pixverse-v7?model=pixverse-v7%2Fimage-to-video",
    "1080p",
    "2026-12-16",
    pixverseV7Seconds
  ),

  // PixVerse V7 reference-to-video — the same per-second rates by
  // input.quality, from the feed rows "pixverse-v7, Reference to Video,
  // <quality>" (anchor https://kie.ai/pixverse-v7?model=pixverse-v7%2Freference-to-video),
  // the models API pricingDesc, GET /api/v1/models/{model}/price and the docs,
  // read 2026-12-16,
  // tests/fixtures/kie-pricing-evidence/pixverse-v7-reference-to-video-2026-12-16.json.
  // The billed seconds add the reference videos' declared total length to the
  // output (pixverseV7ReferenceSeconds), up to 90; reference images, reference
  // audio and generated audio are free. The same 1080p and 10 s defaults
  // apply. Written out rather than spread from tieredVideoPage, whose
  // ModelPricing return type has no `warn` (see wan30Video).
  "pixverse-v7/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: pixverseV7ReferenceSeconds,
    select: [
      {
        name: "quality",
        pick: (p) => asString(asObject(p.input)?.quality) ?? "1080p",
      },
    ],
    rates: { "480p": 0.036, "720p": 0.071, "1080p": 0.142, "2k": 0.267 },
    warn: pixverseV7ReferenceWarning,
    source: pricePage(
      "https://kie.ai/pixverse-v7?model=pixverse-v7%2Freference-to-video",
      "2026-12-16"
    ),
  },

  // grok-imagine: 3 tiers by resolution as of the 2026-08-06 pull (1080p is
  // new; 480p and 720p both rose). Audio is always on (no toggle in the kie
  // input schema). The 1080p cell is DERIVED from credits: both directions
  // bill 8 credits/s, and while text-to-video prints $0.04, the
  // image-to-video row prints a malformed "$0.004" — 8 × $0.005 = $0.04 is
  // the page's own uniform basis, so both directions carry it.
  //
  // The schemas document 480p as the default resolution but declare no schema
  // default, and these two entries have never applied one: an omitted
  // resolution still finds no rate and fails loudly rather than quoting the
  // cheapest tier.
  "grok-imagine/text-to-video": tieredVideoPage(
    "resolution",
    { "480p": 0.012, "720p": 0.0225, "1080p": 0.04 },
    "https://kie.ai/grok-imagine?model=grok-imagine%2Ftext-to-video"
  ),
  "grok-imagine/image-to-video": tieredVideoPage(
    "resolution",
    { "480p": 0.012, "720p": 0.0225, "1080p": 0.04 },
    "https://kie.ai/grok-imagine?model=grok-imagine%2Fimage-to-video"
  ),

  // grok-imagine-video-1-5-preview: image-to-video, 3 tiers by resolution.
  // The live feed lists 480p and 720p only (read 2026-10-25). The 1080p cell
  // is the third entry of the page pricingDesc, "8 credits per second for
  // 720p (≈ $0.04)". That second 720p rate is the 1080p tier the docs added,
  // at the grok-imagine/* suite's 1080p 8 credits/s, and a 1 s 1080p
  // recording billed 8 credits (tests/fixtures/kie-pricing-evidence/
  // grok-imagine-video-1-5-preview-2026-10-25.json). Defaults to 480p (the
  // documented model default) when the payload omits input.resolution.
  "grok-imagine-video-1-5-preview": tieredVideoPage(
    "resolution",
    { "480p": 0.012, "720p": 0.0225, "1080p": 0.04 },
    "https://kie.ai/grok-imagine-video-1.5",
    "480p",
    "2026-10-25"
  ),

  // grok-imagine images — kie returns a fixed bundle per call (6 default,
  // 4 with input.enable_pro=true for t2i; 2 for i2i). The caller can't
  // request n=1, so price is flat per generation. Both cite their 2026-09-11
  // feed anchors, page-declared ?model= tabs of https://kie.ai/grok-imagine
  // (ac-48rps2).
  "grok-imagine/text-to-image": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [
      {
        name: "enable_pro",
        pick: (p) =>
          asObject(p.input)?.enable_pro === true ? "pro" : undefined,
      },
    ],
    rates: { "": 0.02, pro: 0.025 },
    source: pricePage(
      "https://kie.ai/grok-imagine?model=grok-imagine%2Ftext-to-image",
      FEED_REREAD_AS_OF
    ),
  },
  "grok-imagine/image-to-image": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [],
    rates: { "": 0.02 },
    source: pricePage(
      "https://kie.ai/grok-imagine?model=grok-imagine%2Fimage-to-image",
      FEED_REREAD_AS_OF
    ),
  },

  // grok-imagine-image-2-0: rechecked against the 2026-08-22 catalog, whose
  // Text to Image and Image Edit rows still publish 4 credits = $0.02/image.
  // The WI-4 lifecycle recording's terminal recordInfo responses independently
  // report the same 4.0 credits, and text-to-image returned exactly one result
  // URL, so both calls remain flat per generation.
  "grok-imagine-image-2-0/text-to-image": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [],
    rates: { "": 0.02 },
    source: pricePage(
      "https://docs.kie.ai/market/grok-imagine-image-2-0/text-to-image",
      "2026-08-22"
    ),
  },
  // tests/recordings/kie_2079838932/grok-imagine-image-2-lifecycle_1692809741/
  // recording.har reports creditsConsumed: 0.0 for the successful segment-map
  // task. This is an evidenced free operation, not a fail-closed sentinel. The
  // image_url input (ac-mtdgxe) is free too: the 2026-11-19 feed row prints 0
  // credits per image, the models API says "Generate segment map is free", and
  // grok-imagine-image-2-segment-map-image-url_4225565567 billed 0.0.
  "grok-imagine-image-2-0/segment-map": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [],
    rates: { "": 0 },
    source: pricePage(
      "https://docs.kie.ai/market/grok-imagine-image-2-0/segment-map",
      "2026-08-22"
    ),
  },
  // image-edit takes 1-5 image_urls since KIE re-pointed it (ac-sb6m5h); the
  // 2026-11-19 feed row ("grok-imagine-image-2-0, Image Edit") and the models
  // API pricingDesc still print 4 credits ($0.02) per image, and the
  // recording grok-imagine-image-2-image-edit_* of that form billed 4.
  "grok-imagine-image-2-0/image-edit": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [],
    rates: { "": 0.02 },
    source: pricePage(
      "https://kie.ai/grok-imagine-image-2?model=grok-imagine-image-2-0%2Fimage-edit",
      "2026-11-19"
    ),
  },
  // segment-edit's only documentation is the image-edit slug — Kie serves no
  // .../segment-edit page — and the 2026-08-22 pricing catalog lists neither.
  // The rate is live billing evidence: the terminal recordInfo in
  // tests/recordings/kie_2079838932/grok-imagine-image-2-segment-edit_1829777927/
  // recording.har reports creditsConsumed 4.0 for the successful segment-edit
  // task, the same 4 credits = $0.02/image the family's other paid rows charge.
  "grok-imagine-image-2-0/segment-edit": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [],
    rates: { "": 0.02 },
    source: pricePage(
      "https://docs.kie.ai/market/grok-imagine-image-2-0/image-edit",
      "2026-08-28"
    ),
  },

  // grok-imagine/extend: flat per-generation, 4 rates indexed by
  // (extend_times, resolution). The evidenced request contract keeps
  // extend_times as the exact strings "6" and "10"; numeric values do not
  // select a tier. Resolution is inherited from the source video, so callers
  // pass top-level `resolution` as pricing-only metadata. Resolution is not
  // part of CostHints yet, so this legacy side field remains distinct from the
  // durationSeconds hint channel.
  "grok-imagine/extend": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [
      {
        name: "extend_times",
        pick: (p) => asString(asObject(p.input)?.extend_times),
        required: true,
      },
      {
        name: "resolution",
        pick: (p) =>
          asString(asObject(p.input)?.resolution) ?? asString(p.resolution),
        required: true,
      },
    ],
    rates: {
      "6|480p": 0.072,
      "6|720p": 0.135,
      "10|480p": 0.12,
      "10|720p": 0.225,
    },
    source: pricePage(
      "https://kie.ai/grok-imagine?model=grok-imagine%2Fextend"
    ),
  },

  // grok-imagine/upscale (ac-xnzcl4) bills one flat fee per upscale, keyed by
  // the source video's resolution and the target: 10 credits ($0.05) for
  // 480p→720p, 30 ($0.15) for 480p→1080p and 20 ($0.10) for 720p→1080p. The
  // 2026-11-19 feed rows and the models API pricingDesc agree (evidence in
  // tests/fixtures/kie-pricing-evidence/grok-imagine-upscale-2026-11-19.json).
  // The target is `input.resolution`, 720p by default or 1080p. The request
  // names the source task, not its resolution, so the estimate needs
  // costHints.inputResolution ("480p" or "720p"). It fails closed without
  // it, and on a pair KIE does not price (a 720p source at the 720p target).
  "grok-imagine/upscale": {
    kind: "perUnit",
    unit: "generations",
    units: (p, hints) =>
      Object.hasOwn(
        GROK_UPSCALE_RATES,
        `${grokUpscaleSource(hints)}|${grokUpscaleTarget(p)}`
      )
        ? 1
        : undefined,
    select: [
      {
        name: "inputResolution",
        required: true,
        pick: (_p, hints) => grokUpscaleSource(hints),
      },
      { name: "resolution", required: true, pick: grokUpscaleTarget },
    ],
    rates: GROK_UPSCALE_RATES,
    warn: (p, hints) => {
      const source = grokUpscaleSource(hints);
      const target = grokUpscaleTarget(p);
      if (source === undefined) {
        return [
          "kie 'grok-imagine/upscale': the request names a source task, not its resolution, and KIE prices each source-to-target pair, so the estimate fails closed; declare costHints.inputResolution (480p or 720p)",
        ];
      }
      if (target === undefined) {
        return [
          "kie 'grok-imagine/upscale': input.resolution must be 720p or 1080p, so the estimate fails closed",
        ];
      }
      return Object.hasOwn(GROK_UPSCALE_RATES, `${source}|${target}`)
        ? []
        : [
            `kie 'grok-imagine/upscale': KIE publishes no ${source}→${target} tier (only 480p→720p, 480p→1080p and 720p→1080p), so the estimate fails closed`,
          ];
    },
    source: pricePage(
      "https://kie.ai/grok-imagine?model=grok-imagine%2Fupscale",
      "2026-11-19"
    ),
  },

  // happyhorse (1.0): 2 tiers by resolution. Audio always on for t2v/i2v/r2v.
  // The 2026-08-06 pull cut both cells: 28 credits/s ($0.14) at 720p and
  // 48 credits/s ($0.24) at 1080p (was $0.155 / $0.265, i.e. the old table
  // over-quoted every happyhorse call by ~10%).
  "happyhorse/text-to-video": tieredVideoPage(
    "resolution",
    { "720p": 0.14, "1080p": 0.24 },
    "https://kie.ai/happyhorse-1-0?model=happyhorse%2Ftext-to-video"
  ),
  "happyhorse/image-to-video": tieredVideoPage(
    "resolution",
    { "720p": 0.14, "1080p": 0.24 },
    "https://kie.ai/happyhorse-1-0?model=happyhorse%2Fimage-to-video"
  ),
  "happyhorse/reference-to-video": tieredVideoPage(
    "resolution",
    { "720p": 0.14, "1080p": 0.24 },
    "https://kie.ai/happyhorse-1-0?model=happyhorse%2Freference-to-video"
  ),
  // happyhorse/video-edit: same tiered rates as the other happyhorse video
  // entries, billed on both sides — its page tab prints "Total Cost = Unit
  // Price x (Input Video Duration + Output Video Duration)" (re-read
  // 2026-09-17, ac-u8y5xg). The schema has no duration field: the docs bound
  // only the required source video_url (3–60 s) and the output matches it,
  // so callers declare that length as costHints.durationSeconds and
  // happyHorseEditSeconds counts it as input video duration + output;
  // costHints.inputDurationSeconds overrides the input side when the clip
  // and the edit differ in length. No committed recording bills this entry
  // with a creditsConsumed value.
  "happyhorse/video-edit": tieredVideoPage(
    "resolution",
    { "720p": 0.14, "1080p": 0.24 },
    "https://kie.ai/happyhorse-1-0?model=happyhorse%2Fvideo-edit",
    undefined,
    "2026-08-06",
    happyHorseEditSeconds
  ),

  // happyhorse-1-1: 2 tiers by resolution. The 2026-08-06 pull lists
  // 22.5 credits/s ($0.1125) at 720p and 29 credits/s ($0.145) at 1080p
  // (was 33 / 44 credits, $0.165 / $0.22). High-tier +10% bonus credit
  // top-ups lower the effective credit price by about 10%, but this table
  // stores list USD rates only.
  "happyhorse-1-1/text-to-video": happyHorse11Video("text-to-video"),
  "happyhorse-1-1/image-to-video": happyHorse11Video("image-to-video"),
  "happyhorse-1-1/reference-to-video": happyHorse11Video("reference-to-video"),

  // minimax-h3: 2 tiers by resolution. The 2026-09-11 pull lists
  // 8 credits/s ($0.04) at 768P and 13 credits/s ($0.065) at 2K, halved from
  // the 2026-08-11 figures (16 / 26 credits, $0.08 / $0.13).
  // Documented upstream default remains 2K. reference-to-video bills
  // (input video duration + output video duration) x rate on its
  // reference_video_urls through costHints.inputDurationSeconds; see
  // miniMaxH3Video above for the page sentence, the docs bound and the
  // fail-closed contract.
  "minimax-h3/text-to-video": miniMaxH3Video(
    "minimax-h3/text-to-video",
    "https://kie.ai/minimax-h3?model=minimax-h3%2Ftext-to-video"
  ),
  "minimax-h3/image-to-video": miniMaxH3Video(
    "minimax-h3/image-to-video",
    "https://kie.ai/minimax-h3?model=minimax-h3%2Fimage-to-video"
  ),
  "minimax-h3/reference-to-video": miniMaxH3Video(
    "minimax-h3/reference-to-video",
    "https://kie.ai/minimax-h3?model=minimax-h3%2Freference-to-video"
  ),

  // MiniMax H3 Image text-to-image: per output image by tier or custom size
  // (see miniMaxH3ImagePage above; feed rows "MiniMax H3 Image, text to
  // image, ...", read 2026-11-12). The docs callback example carries no bill;
  // a recorded 1K generation billed 1.8 credits at submission (task
  // 7c97e22118cc8a819300eb1ca5100341; evidence in
  // tests/fixtures/kie-pricing-evidence/minimax-h3-text-to-image-2026-11-12.json).
  "minimax-h3/text-to-image": miniMaxH3ImagePage(
    "https://kie.ai/minimax-h3-image?model=minimax-h3%2Ftext-to-image"
  ),

  // MiniMax H3 Image edit: per output image by tier or custom size, as
  // text-to-image, plus 0.5 credits ($0.0025) per reference image, the first
  // included (feed rows "MiniMax H3 Image, image edit, ...", read
  // 2026-11-12). The docs callback example carries no bill; a recorded 1K
  // edit of cat1.jpg billed 2.3 = 1.8 + 0.5 credits at submission (task
  // 2a2f03ba4ff0c11320da534dc10d0817; evidence in
  // tests/fixtures/kie-pricing-evidence/minimax-h3-image-edit-2026-11-12.json).
  "minimax-h3/image-edit": miniMaxH3ImagePage(
    "https://kie.ai/minimax-h3-image?model=minimax-h3%2Fimage-edit",
    miniMaxH3ImageEditExtra
  ),

  // ---------------------------------------------------------------------
  // Hailuo 02 and Hailuo 2.3 (MiniMax) — the two families the provider
  // exposes that had no pricing at all before the 2026-08-06 pull. Both bill
  // PER VIDEO: kie prices each published (tier × duration × resolution) cell
  // as one flat charge, so `duration` is a rate dimension and never a unit
  // count. Every USD cell below is the page's own and agrees with its credit
  // cell at the uniform 1 credit = $0.005 basis (Pro 6s/1080p: 57 credits =
  // $0.285), so no rate here is derived.
  //
  // Only published cells get keys. Hailuo 2.3 publishes no 10s/1080P row —
  // upstream documents 10s as unsupported at that resolution — so such a
  // request finds no rate and the estimate fails loudly instead of quoting an
  // invented tier.
  // ---------------------------------------------------------------------

  // Hailuo 02 Pro — the page publishes exactly one cell (1080p, 6s), and the
  // schemas carry neither a duration nor a resolution field, so the entry is
  // flat with nothing to select.
  "hailuo/02-text-to-video-pro": flatGenPage(
    0.285,
    "https://kie.ai/hailuo-api?model=hailuo%2F02-text-to-video-pro"
  ),
  "hailuo/02-image-to-video-pro": flatGenPage(
    0.285,
    "https://kie.ai/hailuo-api?model=hailuo%2F02-image-to-video-pro"
  ),

  // Hailuo 02 Standard text-to-video — 768p only (the schema has no resolution
  // field), duration "6"|"10" with documented default "6".
  "hailuo/02-text-to-video-standard": perVideoByDuration(
    { "6": 0.15, "10": 0.25 },
    "https://kie.ai/hailuo-api?model=hailuo%2F02-text-to-video-standard",
    "6"
  ),

  // Hailuo 02 Standard image-to-video — duration "6"|"10" (documented default
  // "10", unusually) × resolution "512P"|"768P" (default "768P"), so an
  // omitted-field request prices the 10s/768P row.
  //
  // The 2026-08-06 page publishes three of these four cells: 10s/768P $0.25,
  // 6s/512P $0.06 and 10s/512P $0.10. It carries no explicit 6s/768P row, but
  // REQ-002 prices that cell at the text-to-video Standard 6s/768P rate
  // (30 credits = $0.15) — the two Standard tiers share every cell the page
  // does print, so the gap reads as a missing row rather than a missing
  // capability.
  "hailuo/02-image-to-video-standard": perVideoByDurationAndResolution(
    {
      "6|768P": 0.15,
      "10|768P": 0.25,
      "6|512P": 0.06,
      "10|512P": 0.1,
    },
    "https://kie.ai/hailuo-api?model=hailuo%2F02-image-to-video-standard",
    "10",
    "768P"
  ),

  // Hailuo 2.3 image-to-video — duration "6"|"10" (default "6") × resolution
  // "768P"|"1080P" (default "768P"). No 10s/1080P cell in either tier.
  "hailuo/2-3-image-to-video-pro": perVideoByDurationAndResolution(
    { "6|768P": 0.225, "10|768P": 0.45, "6|1080P": 0.4 },
    "https://kie.ai/hailuo-2-3?model=hailuo%2F2-3-image-to-video-pro",
    "6",
    "768P"
  ),
  "hailuo/2-3-image-to-video-standard": perVideoByDurationAndResolution(
    { "6|768P": 0.15, "10|768P": 0.25, "6|1080P": 0.25 },
    "https://kie.ai/hailuo-2-3?model=hailuo%2F2-3-image-to-video-standard",
    "6",
    "768P"
  ),

  // omnihuman-1-5: flat 27 credits/s ($0.135). KIE publishes one rate — the
  // output_resolution (720/1080) and pe_fast_mode switches do not change it.
  // The schema has no duration field. Pass the driving audio length as
  // costHints.durationSeconds.
  "omnihuman-1-5": {
    kind: "perUnit",
    unit: "seconds",
    units: seconds,
    select: [],
    rates: { "": 0.135 },
    source: pricePage("https://kie.ai/omnihuman-1-5", "2026-07-20"),
  },

  // OmniHuman 1.5's registered human-identification and subject-detection
  // utilities are separate analysis operations, not aliases of the billed lip
  // sync model above. Rechecked 2026-08-22: the 441-row KIE catalog contains
  // only the lip-sync family row. The human-identification and
  // subject-detection pages under
  // https://docs.kie.ai/market/omnihuman-1-5/ publish request contracts but no
  // rate or explicit zero-cost statement, and both ids are declared in the
  // groupData of https://kie.ai/omnihuman-1-5 with an EMPTY pricingDesc
  // (sweep of 2026-09-20, ac-4v9ck1) — the page-evidence rule's positive
  // "no published rate" case, beside the billed lip-sync tab's own ladder.
  // With no billing evidence they keep no pricing key and fail safe into the
  // prohibitive tier rather than being assumed free or borrowing lip-sync.

  // omnihuman-2-0: flat 14 credits/s ($0.07) on the output video, which is
  // 720P and follows the driving audio (4-300 s) in whole seconds. The live
  // feed row ("omnihuman-2-0, avatar video, 720p"), the
  // https://kie.ai/omnihuman-2-0 pricingDesc and the recorded generation (98
  // credits for a 7 s video from 6.008 s of audio) agree; read 2026-10-25,
  // tests/fixtures/kie-pricing-evidence/omnihuman-2-0-2026-10-25.json. The
  // docs callback example's 1.23 credits is a template (placeholder task id
  // and timestamps), not a billing record. Like 1.5, the schema has no
  // duration field, so callers declare the audio length as
  // costHints.durationSeconds, which omnihuman20Seconds rounds up;
  // enable_watermark does not change the rate.
  "omnihuman-2-0": {
    kind: "perUnit",
    unit: "seconds",
    units: omnihuman20Seconds,
    select: [],
    rates: { "": 0.07 },
    source: pricePage(
      "https://kie.ai/omnihuman-2-0?model=omnihuman-2-0",
      "2026-10-25"
    ),
  },

  // longcat/avatar-1-6 (LongCat Avatar 1.6, Meituan): per second of output
  // video by `input.resolution` ("480p" 6 credits = $0.03/s, "720p" 12
  // credits = $0.06/s, documented default "720p"). The live feed rows
  // ("LongCat Avatar 1.6, avatar video, 480p" and "720p"), GET /api/v1/models
  // pricingDesc, GET /api/v1/models/longcat/avatar-1-6/price, the docs read
  // 2026-12-20 (tests/fixtures/kie-pricing-evidence/longcat-avatar-1-6-2026-12-20.json)
  // and the recorded 1.00 s 480p generation (creditsConsumed 6 = $0.03,
  // charged at completion) all agree: billed on the actual video length
  // following audio_url (1-180 s, to 0.01 s). Schema has no duration field, so
  // callers declare the audio length as costHints.durationSeconds;
  // nsfw_checker and seed do not change the rate.
  "longcat/avatar-1-6": tieredVideoPage(
    "resolution",
    { "480p": 0.03, "720p": 0.06 },
    "https://kie.ai/longcat-avatar-1-6?model=longcat%2Favatar-1-6",
    "720p",
    "2026-12-20"
  ),

  // volcengine/video-to-video-lip-sync: flat 8 credits/s ($0.04). Both
  // input.mode tiers ("lite"/"basic") bill at the same published rate, so
  // there is no mode selector. Schema has no duration field (length follows
  // the source video), so callers must declare that length as
  // costHints.durationSeconds.
  "volcengine/video-to-video-lip-sync": {
    kind: "perUnit",
    unit: "seconds",
    units: seconds,
    select: [],
    rates: { "": 0.04 },
    source: pricePage(
      "https://kie.ai/volcengine-video-to-video-lip-sync",
      "2026-07-20"
    ),
  },

  // bytedance/seedance-2: 8 rates, resolution × videoInput. The page's two
  // columns are "with video input" / "no video input", and this family's video
  // input is input.reference_video_urls — the same hasReferenceVideoInput the
  // mini entry below already selects on. first_frame_url is an IMAGE seed, so
  // an image-seeded generation bills in the "no video input" column. The
  // 2026-08-06 pull supplies the cells, including a 4K tier: 128 credits/s
  // ($0.64) with video input, 208 credits/s ($1.04) without.
  //
  // The cheaper column is cheaper because it bills both sides: the tab's Note
  // reads "'With video input' has a lower unit price due to a different
  // calculation method: No video = Price x Output; With video = Price x
  // (Input + Output)" (re-read 2026-09-17, ac-u8y5xg; the -fast and -mini
  // tabs print the same sentence). The docs bound reference_video_urls at
  // three clips, 15 s in total, with no duration in the request, so the
  // input video duration is costHints.inputDurationSeconds and a
  // reference-video request without it fails closed (inputPlusOutputSeconds
  // and inputDurationWarning). No committed recording bills a reference-video
  // job with creditsConsumed for any of the three entries; the multimodal
  // fixture predates that field.
  //
  // Billing evidence, which corrected an earlier reading of that discriminator:
  // tests/recordings/kie_2079838932/bytedance-seedance-2-4k_1424029474/recording.har
  // sends first_frame_url and NO reference_video_urls at resolution "4k",
  // duration 4, and its terminal recordInfo reports creditsConsumed 832.0 —
  // $4.16 at the family's 1 credit = $0.005 basis, exactly 4 s × $1.04, the
  // "no video input" 4K rate. This entry previously keyed the column off
  // first_frame_url and so priced that same payload at 4 s × $0.64 = $2.56, a
  // 38% underestimate flowing into the OTP pay-gate. The mini fixture agrees
  // from the other side: an image input with no reference video bills 38
  // credits for 4 s at 480p = 4 × $0.0475, mini's "no video input" rate.
  //
  // As of ac-8cfo6r the 4K tier is schema-reachable: the shipped
  // Seedance2InputSchema accepts resolution "4k" — lowercase, the spelling
  // upstream's request grammar actually takes. The uppercase "4K" from the
  // pricing page label is rejected on the wire ({"code":422,"msg":"Invalid
  // resolution"}, observed live 2026-08-06 under ac-8cfo6r WI-4 and not
  // retained as a committed fixture), so the rate keys below follow the
  // payload value, as veo3_lite and gemini-omni already do.
  // inputResolution reads input.resolution verbatim with no case folding, so
  // key and schema member must stay byte-identical. Two checks hold that:
  // the seedance-2 4k rows in scripts/compare-video-cost.mjs fail
  // `pnpm run lint:compare-payloads` if the SCHEMA member drifts (every lineup
  // row is parsed against the shipped schema), and the 4k pin in
  // tests/unit/cost-pricing.test.ts fails if EITHER side drifts (it parses,
  // then estimates the parsed payload, and rejects a "not found in pricing
  // table" warning). The lint never loads @apicity/cost, so it cannot see a
  // rate-key rename on its own.
  "bytedance/seedance-2": {
    kind: "perUnit",
    unit: "seconds",
    units: inputPlusOutputSeconds(seconds),
    select: [
      { name: "resolution", pick: inputResolution, required: true },
      {
        name: "videoInput",
        pick: (p) => (hasReferenceVideoInput(p) ? "video" : "no-video"),
      },
    ],
    rates: {
      "480p|video": 0.0575,
      "480p|no-video": 0.095,
      "720p|video": 0.125,
      "720p|no-video": 0.205,
      "1080p|video": 0.31,
      "1080p|no-video": 0.51,
      "4k|video": 0.64,
      "4k|no-video": 1.04,
    },
    warn: inputDurationWarning("bytedance/seedance-2", seconds),
    source: pricePage(
      "https://kie.ai/seedance-2-0?model=bytedance%2Fseedance-2"
    ),
  },

  // bytedance/seedance-2-fast: 4 rates (no 1080p tier). Same page, same column
  // semantics as seedance-2 above, so the same reference-video discriminator
  // and the same (input video duration + output video duration) x rate wrap
  // (its tab prints the same Note; the docs bound reference_video_urls at
  // three clips, 15 s in total) — by analogy, since no creditsConsumed
  // observation exists for this model.
  "bytedance/seedance-2-fast": {
    kind: "perUnit",
    unit: "seconds",
    units: inputPlusOutputSeconds(seconds),
    select: [
      { name: "resolution", pick: (p) => inputResolution(p) ?? "720p" },
      {
        name: "videoInput",
        pick: (p) => (hasReferenceVideoInput(p) ? "video" : "no-video"),
      },
    ],
    rates: {
      "480p|video": 0.034,
      "480p|no-video": 0.059,
      "720p|video": 0.075,
      "720p|no-video": 0.124,
    },
    warn: inputDurationWarning("bytedance/seedance-2-fast", seconds),
    source: pricePage(
      "https://kie.ai/seedance-2-0?model=bytedance%2Fseedance-2-fast",
      "2026-08-11"
    ),
  },

  // bytedance/seedance-2-5: per second by resolution x video input, on the
  // (input video duration + output video duration) x rate rule. The page's
  // "with video" / "no video" columns were keyed on generate_audio from
  // b40fe154 (2026-08-11) until ac-u8y5xg (2026-09-17) with no billing
  // observation behind it; four readings put the axis on video input:
  // (1) the tab's own Note explains the cheaper column by "With video =
  // Price x (Input + Output)", the sentence the seedance-2 / -fast / -mini
  // tabs print; (2) the docs say generate_audio: true is "Generate with
  // audio (higher cost)", the opposite direction of the cheaper cell;
  // (3) the frozen feed labels the rows "480p with video" / "480p no video";
  // (4) both committed recordings (bytedance-seedance-2-5_3348277354 and
  // bytedance-seedance-2-5-cat-reference_2250709771: 480p, 4 s,
  // generate_audio false, no reference video) billed 112 credits = 4 s x 28,
  // the 480P "no video" cell. The docs bound reference_video_urls at ten
  // clips of 2–30 s, 30 s in total, with no duration in the request, so the
  // input side is costHints.inputDurationSeconds as for seedance-2. The
  // audio surcharge the docs mention is unpublished and unmodelled:
  // generate_audio selects no rate. Resolution defaults to 720p; output
  // seconds resolve through seedance25Seconds (documented 5 s default, the
  // -1 sentinel via costHints.durationSeconds). All eight published cells are
  // retained verbatim under the video-input keys. The 4K tier (resolution
  // "4k") arrived on 2026-11-19: the price feed (anchor
  // https://kie.ai/seedance-2-5) and the GET /api/v1/models pricingDesc agree
  // on 155 / 251 credits/s ($0.775 / $1.255) with / without video input, and
  // re-print the six older cells unchanged
  // (tests/fixtures/kie-pricing-evidence/seedance-2-5-4k-2026-11-19.json).
  "bytedance/seedance-2-5": {
    kind: "perUnit",
    unit: "seconds",
    units: inputPlusOutputSeconds(seedance25Seconds),
    select: [
      {
        name: "resolution",
        pick: (p) => inputResolution(p) ?? "720p",
      },
      {
        name: "videoInput",
        pick: (p) => (hasReferenceVideoInput(p) ? "video" : "no-video"),
      },
    ],
    rates: {
      "480p|video": 0.085,
      "480p|no-video": 0.14,
      "720p|video": 0.19,
      "720p|no-video": 0.315,
      "1080p|video": 0.475,
      "1080p|no-video": 0.79,
      "4k|video": 0.775,
      "4k|no-video": 1.255,
    },
    warn: inputDurationWarning("bytedance/seedance-2-5", seedance25Seconds),
    source: pricePage("https://kie.ai/seedance-2-5", "2026-11-19"),
  },

  // The render inherits source-draft inputs and duration, neither of which
  // is present in draft_task_id. Require explicit cost hints, including zero
  // input seconds to confirm a source without video, rather than guessing.
  "bytedance/seedance-2-5-draft": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => {
      const output = hintSeconds(hints);
      const input = hints?.inputDurationSeconds;
      if (
        !output ||
        typeof input !== "number" ||
        !Number.isFinite(input) ||
        input < 0
      )
        return undefined;
      return output + input;
    },
    select: [
      { name: "resolution", required: true, pick: (p) => inputResolution(p) },
      {
        name: "videoInput",
        required: true,
        pick: (_p, hints) => {
          const input = hints?.inputDurationSeconds;
          if (typeof input !== "number" || !Number.isFinite(input) || input < 0)
            return undefined;
          return input > 0 ? "video" : "no-video";
        },
      },
    ],
    rates: { "1080p|video": 0.475, "1080p|no-video": 0.79 },
    warn: () => [
      "Seedance 2.5 draft render inherits billed duration and video-input mode from draft_task_id. Declare costHints.durationSeconds and costHints.inputDurationSeconds (0 for no video); the precursor is billed separately.",
    ],
    source: pricePage(
      "https://kie.ai/seedance-2-5?model=bytedance%2Fseedance-2-5-draft",
      "2026-10-22"
    ),
  },

  // bytedance/seedance-2-5-flash: per second by resolution x video input, on
  // the (input video duration + output video duration) x rate rule that the
  // Flash pricingDesc states as Seedance 2.5's does. The 2026-11-19 feed rows
  // and the GET /api/v1/models pricingDesc agree: 480p 11.5 / 18.5 credits/s
  // ($0.0575 / $0.0925), 720p 25.5 / 41 credits/s ($0.1275 / $0.205), with /
  // without video input, and no 1080p tier
  // (tests/fixtures/kie-pricing-evidence/seedance-2-5-flash-2026-11-19.json).
  // Resolution defaults to 720p. Output seconds resolve through
  // seedance25FlashSeconds: no default, so an omitted or -1 duration needs
  // costHints.durationSeconds. The committed recording
  // (bytedance-seedance-2-5-flash_4278848297: 480p, 4 s, no video input)
  // billed 74 credits = 4 s x 18.5, at success.
  "bytedance/seedance-2-5-flash": {
    kind: "perUnit",
    unit: "seconds",
    units: inputPlusOutputSeconds(seedance25FlashSeconds),
    select: [
      {
        name: "resolution",
        pick: (p) => inputResolution(p) ?? "720p",
      },
      {
        name: "videoInput",
        pick: (p) => (hasReferenceVideoInput(p) ? "video" : "no-video"),
      },
    ],
    rates: {
      "480p|video": 0.0575,
      "480p|no-video": 0.0925,
      "720p|video": 0.1275,
      "720p|no-video": 0.205,
    },
    warn: inputDurationWarning(
      "bytedance/seedance-2-5-flash",
      seedance25FlashSeconds
    ),
    source: pricePage("https://kie.ai/seedance-2-5-flash", "2026-11-19"),
  },

  // bytedance/seedance-2-6: per second by resolution x video input, on the
  // same (input video duration + output video duration) x rate rule. The
  // 2026-12-23 feed rows and the GET /api/v1/models pricingDesc agree: 720p
  // 40.5 / 66.5 credits/s ($0.2025 / $0.3325), 1080p 100.5 / 167.5 ($0.5025 /
  // $0.8375), 4K 165.5 / 267 ($0.8275 / $1.335), with / without video input,
  // and no 480p tier
  // (tests/fixtures/kie-pricing-evidence/seedance-2-6-2026-12-23.json).
  // Reference images and audio add no billable seconds. Resolution defaults
  // to 720p and duration to 5 s, as on Seedance 2.5; -1 needs
  // costHints.durationSeconds. The committed recording
  // (bytedance-seedance-2-6_3331499735: 720p, 4 s, one first frame) billed 266
  // credits = 4 s x 66.5, at success.
  "bytedance/seedance-2-6": {
    kind: "perUnit",
    unit: "seconds",
    units: inputPlusOutputSeconds(seedance25Seconds),
    select: [
      {
        name: "resolution",
        pick: (p) => inputResolution(p) ?? "720p",
      },
      {
        name: "videoInput",
        pick: (p) => (hasReferenceVideoInput(p) ? "video" : "no-video"),
      },
    ],
    rates: {
      "720p|video": 0.2025,
      "720p|no-video": 0.3325,
      "1080p|video": 0.5025,
      "1080p|no-video": 0.8375,
      "4k|video": 0.8275,
      "4k|no-video": 1.335,
    },
    warn: inputDurationWarning("bytedance/seedance-2-6", seedance25Seconds),
    source: pricePage("https://kie.ai/seedance-2-6", "2026-12-23"),
  },

  // bytedance/seedance-2-6-flash: the Seedance 2.6 rule at Flash rates.
  // Limited-time promotion: 20% off all resolutions until 2027-01-31 24:00
  // UTC+8 (2027-01-31T16:00:00Z); regular prices apply afterwards. The
  // 2026-12-25 feed pull and GET /api/v1/models pricingDesc agree on the promo
  // cells: 720p 13.2 / 22 credits/s ($0.066 / $0.11), 1080p 27.2 / 45.2
  // ($0.136 / $0.226), with / without video input, and no 480p or 4K tier
  // (tests/fixtures/kie-pricing-evidence/seedance-rates-2026-12-25.json).
  // Regular rates after 2027-01-31T16:00:00Z: 720p 16.5 / 27.5 credits/s
  // ($0.0825 / $0.1375), 1080p 34 / 56.5 ($0.17 / $0.2825)
  // (tests/fixtures/kie-pricing-evidence/seedance-2-6-flash-2026-12-23.json).
  // Unlike 2.5 Flash, an omitted duration has a documented default, 5 s. The
  // committed recording (bytedance-seedance-2-6-flash_693536892: 720p, 4 s, one
  // first frame, captured 2026-12-23 before the promo) billed 110 credits =
  // 4 s x 27.5 at the regular rate.
  "bytedance/seedance-2-6-flash": {
    kind: "perUnit",
    unit: "seconds",
    units: inputPlusOutputSeconds(seedance25Seconds),
    select: [
      {
        name: "resolution",
        pick: (p) => inputResolution(p) ?? "720p",
      },
      {
        name: "videoInput",
        pick: (p) => (hasReferenceVideoInput(p) ? "video" : "no-video"),
      },
    ],
    rates: {
      "720p|video": 0.066,
      "720p|no-video": 0.11,
      "1080p|video": 0.136,
      "1080p|no-video": 0.226,
    },
    warn: inputDurationWarning(
      "bytedance/seedance-2-6-flash",
      seedance25Seconds
    ),
    source: pricePage(
      "https://kie.ai/seedance-2-6-flash",
      SEEDANCE_REPRICED_AS_OF
    ),
  },

  // bytedance/seedance-2-mini: 4 rates, resolution x reference video input.
  // Rates refreshed from the 2026-08-11 pull: 480p video input = 2.4
  // credits/s ($0.012), 480p no video input = 3.8 credits/s ($0.019),
  // 720p video input = 5 credits/s ($0.025), 720p no video input =
  // 8.2 credits/s ($0.041). Its tab prints the seedance-2 Note, so the video
  // column bills (input video duration + output video duration) x rate on
  // the same reference_video_urls (three clips, 15 s in total) through
  // costHints.inputDurationSeconds, failing closed without it. Output seconds
  // resolve through seedance2MiniSeconds: the -1 sentinel (automatic length,
  // billed by the generated length) needs costHints.durationSeconds, and with
  // reference clips only the output side comes from that hint.
  "bytedance/seedance-2-mini": {
    kind: "perUnit",
    unit: "seconds",
    units: inputPlusOutputSeconds(seedance2MiniSeconds),
    select: [
      { name: "resolution", pick: (p) => inputResolution(p) ?? "720p" },
      {
        name: "videoInput",
        pick: (p) => (hasReferenceVideoInput(p) ? "video" : "no-video"),
      },
    ],
    rates: {
      "480p|video": 0.012,
      "480p|no-video": 0.019,
      "720p|video": 0.025,
      "720p|no-video": 0.041,
    },
    warn: inputDurationWarning(
      "bytedance/seedance-2-mini",
      seedance2MiniSeconds
    ),
    source: pricePage("https://kie.ai/seedance-2-0-mini", "2026-08-11"),
  },

  // ---------------------------------------------------------------------
  // createTask video families from the 2026-08-06 pricing pull. All are
  // model-keyed (flat payload `model` + nested `input`), and every rate key
  // mirrors an `input` field's upstream value verbatim. Every USD cell below
  // is the page's own, and each agrees with its credit cell at the family's
  // uniform 1 credit = $0.005 basis (e.g. kling 2.6 5s silent: 55 credits =
  // $0.275), so no rate here is derived.
  //
  // Two shapes appear. The Kling per-VIDEO families bill once per generation,
  // so `duration` selects a rate and units are fixed at 1. The per-SECOND
  // families multiply their rate by the output length; where the schema has no
  // duration field (motion-control, ai-avatar, topaz video, infinitalk — the
  // length follows the driving audio/video), the caller must declare it as
  // costHints.durationSeconds, exactly like omnihuman-1-5 and the volcengine
  // lip-sync entry above.
  // ---------------------------------------------------------------------

  // Kling 2.6 — per video, 4 rates by duration × sound. `duration` ("5"|"10")
  // and `sound` are both REQUIRED by the 2.6 schemas and neither documents a
  // default, so there is no duration fallback: an omitted duration selects no
  // rate and the estimate fails rather than quoting the 5s tier.
  "kling-2.6/text-to-video": kling26Video(
    "https://kie.ai/kling-2-6?model=kling-2.6%2Ftext-to-video"
  ),
  "kling-2.6/image-to-video": kling26Video(
    "https://kie.ai/kling-2-6?model=kling-2.6%2Fimage-to-video"
  ),

  // Kling 2.6 motion-control — per second by `input.mode` ("720p"|"1080p",
  // lowercase in the schema even though the page prints 720P/1080P). The
  // schema has no duration field (the output follows the motion video), so
  // callers must declare that length as costHints.durationSeconds.
  "kling-2.6/motion-control": tieredVideoPage(
    "mode",
    { "720p": 0.063, "1080p": 0.101 },
    "https://kie.ai/kling-2.6-motion-control",
    undefined,
    KLING_REPRICED_AS_OF
  ),

  // Kling AI Avatar — flat per second, one rate per tier (Standard 720p
  // $0.0505, Pro 1080p $0.101). Neither schema carries a resolution knob: the
  // tier IS the model id, and the page's resolution column is fixed per tier.
  // No duration field either (length follows the driving audio, page-capped at
  // 15s), so the seconds come from costHints.durationSeconds.
  //
  // The page anchors name older model ids (kling/v1-avatar-standard,
  // kling/ai-avatar-v1-pro) than the createTask catalogue's
  // kling/ai-avatar-{standard,pro}; the keys here are the ids callers actually
  // put in `payload.model`, and the anchor URLs are kept as the rate evidence.
  "kling/ai-avatar-standard": flatVideoPage(
    0.0505,
    "https://kie.ai/kling-ai-avatar?model=kling%2Fv1-avatar-standard",
    KLING_REPRICED_AS_OF
  ),
  "kling/ai-avatar-pro": flatVideoPage(
    0.101,
    "https://kie.ai/kling-ai-avatar?model=kling%2Fai-avatar-v1-pro",
    KLING_REPRICED_AS_OF
  ),

  // Kling 2.5 Turbo Pro — per video: 5s $0.315, 10s $0.63. `duration` is
  // optional in the schema and documents an upstream default of 5, applied as
  // the absent-field fallback.
  "kling/v2-5-turbo-text-to-video-pro": perVideoByDuration(
    { "5": 0.315, "10": 0.63 },
    "https://kie.ai/kling-2-5?model=kling%2Fv2-5-turbo-text-to-video-pro",
    "5",
    KLING_REPRICED_AS_OF
  ),
  "kling/v2-5-turbo-image-to-video-pro": perVideoByDuration(
    { "5": 0.315, "10": 0.63 },
    "https://kie.ai/kling-2-5?model=kling%2Fv2-5-turbo-image-to-video-pro",
    "5",
    KLING_REPRICED_AS_OF
  ),

  // Kling 2.1 — per video, three tiers on one page: Standard $0.2525/$0.505,
  // Pro $0.44/$0.88, Master $1.26/$2.52 (5s/10s). Same optional `duration`
  // with a documented default of 5 as the 2.5 turbo pair above.
  "kling/v2-1-standard": perVideoByDuration(
    { "5": 0.2525, "10": 0.505 },
    "https://kie.ai/kling/v2-1?model=kling%2Fv2-1-standard",
    "5",
    KLING_REPRICED_AS_OF
  ),
  "kling/v2-1-pro": perVideoByDuration(
    { "5": 0.44, "10": 0.88 },
    "https://kie.ai/kling/v2-1?model=kling%2Fv2-1-pro",
    "5",
    KLING_REPRICED_AS_OF
  ),
  "kling/v2-1-master-text-to-video": perVideoByDuration(
    { "5": 1.26, "10": 2.52 },
    "https://kie.ai/kling/v2-1?model=kling%2Fv2-1-master-text-to-video",
    "5",
    KLING_REPRICED_AS_OF
  ),
  "kling/v2-1-master-image-to-video": perVideoByDuration(
    { "5": 1.26, "10": 2.52 },
    "https://kie.ai/kling/v2-1?model=kling%2Fv2-1-master-image-to-video",
    "5",
    KLING_REPRICED_AS_OF
  ),

  // Seedance 1.0 — the five bytedance/v1-* ids, originally priced from
  // https://kie.ai/bytedance/seedance-v1 as read on 2026-09-26 (ac-egs1ww).
  // Neither the 2026-08-22 441-row KIE catalog nor the 2026-09-11 feed has a
  // row for any of them, and the five matching pages under
  // https://docs.kie.ai/market/bytedance/v1- (lite-image-to-video,
  // lite-text-to-video, pro-fast-image-to-video, pro-image-to-video,
  // pro-text-to-video) publish request contracts but no operation rate. Lite
  // stays at 2 / 4.5 / 10 credits/s ($0.01 / $0.0225 / $0.05) at 480p / 720p /
  // 1080p. Pro rose in the 2026-12-24/25 feed and GET /api/v1/models
  // pricingDesc (ac-qkpmgo; seedance-rates-2026-12-25.json) from 2.8 / 6 / 14
  // to 4.62 / 10.26 / 23.26 credits/s ($0.0231 / $0.0513 / $0.1163). The page
  // says a second "costs about" its credits; the credit and USD figures
  // reconcile at 1 credit = $0.005, so the qualifier reads as presentation, not
  // as a different rate. All four apply the schemas' documented 720p and 5 s
  // defaults (seedanceV1Seconds).
  "bytedance/v1-lite-image-to-video": tieredVideoPage(
    "resolution",
    { "480p": 0.01, "720p": 0.0225, "1080p": 0.05 },
    "https://kie.ai/bytedance/seedance-v1?model=bytedance%2Fv1-lite-image-to-video",
    "720p",
    BYTEDANCE_PAGE_AS_OF,
    seedanceV1Seconds
  ),
  "bytedance/v1-lite-text-to-video": tieredVideoPage(
    "resolution",
    { "480p": 0.01, "720p": 0.0225, "1080p": 0.05 },
    "https://kie.ai/bytedance/seedance-v1?model=bytedance%2Fv1-lite-text-to-video",
    "720p",
    BYTEDANCE_PAGE_AS_OF,
    seedanceV1Seconds
  ),
  "bytedance/v1-pro-image-to-video": tieredVideoPage(
    "resolution",
    { "480p": 0.0231, "720p": 0.0513, "1080p": 0.1163 },
    "https://kie.ai/bytedance/seedance-v1?model=bytedance%2Fv1-pro-image-to-video",
    "720p",
    SEEDANCE_REPRICED_AS_OF,
    seedanceV1Seconds
  ),
  "bytedance/v1-pro-text-to-video": tieredVideoPage(
    "resolution",
    { "480p": 0.0231, "720p": 0.0513, "1080p": 0.1163 },
    "https://kie.ai/bytedance/seedance-v1?model=bytedance%2Fv1-pro-text-to-video",
    "720p",
    SEEDANCE_REPRICED_AS_OF,
    seedanceV1Seconds
  ),
  // Pro Fast bills per clip, not per second. In the 2026-12-24/25 feed and
  // GET /api/v1/models pricingDesc (ac-qkpmgo; seedance-rates-2026-12-25.json)
  // it rose from 16 / 36 credits at 720p and 36 / 72 at 1080p to 20.52 / 41.04
  // credits ($0.1026 / $0.2052) for a 5 s / 10 s clip at 720p and 46.51 / 93.02
  // ($0.23255 / $0.4651) at 1080p. Each cell stays a per-video rate keyed by
  // duration x resolution, with the schema defaults 5 s and 720p; the schema
  // offers no 480p. The fast rate is still not inferred by scaling a
  // standard/pro cell.
  "bytedance/v1-pro-fast-image-to-video": perVideoByDurationAndResolution(
    {
      "5|720p": 0.1026,
      "10|720p": 0.2052,
      "5|1080p": 0.23255,
      "10|1080p": 0.4651,
    },
    "https://kie.ai/bytedance/seedance-v1?model=bytedance%2Fv1-pro-fast-image-to-video",
    "5",
    "720p",
    SEEDANCE_REPRICED_AS_OF
  ),

  // Topaz Video Upscaler — per second by `input.upscale_factor`. Unlike the
  // image upscaler above, this page publishes the factors themselves (1x/2x
  // $0.04, 4x $0.07), so the schema's own knob keys the rates directly and no
  // floor-plus-warning fallback is needed. The documented default "2" is the
  // absent-field fallback. No duration field — the output matches the source
  // clip, so callers declare it as costHints.durationSeconds.
  "topaz/video-upscale": tieredVideoPage(
    "upscale_factor",
    { "1": 0.04, "2": 0.04, "4": 0.07 },
    "https://kie.ai/topaz-video-upscaler",
    "2"
  ),

  // InfiniTalk — per second by `input.resolution` ("480p" $0.015, "720p"
  // $0.06), with the schema's documented "480p" default as the absent-field
  // fallback. No duration field (length follows the driving audio, page-capped
  // at 15s) → costHints.durationSeconds, kling-avatar style.
  "infinitalk/from-audio": tieredVideoPage(
    "resolution",
    { "480p": 0.015, "720p": 0.06 },
    "https://kie.ai/infinitalk",
    "480p"
  ),

  // Runway — keyed by ENDPOINT ("runway/generate", "runway/extend"): these are
  // dedicated non-createTask endpoints whose flat payload carries no model id,
  // so the caller supplies the synthetic key as EstimateRequest.endpoint.
  //
  // runway/generate bills per video by duration × quality. Both fields are
  // REQUIRED by RunwayGenerateRequestSchema, so neither selector takes a
  // fallback: an omitted field fails the estimate rather than guessing a tier.
  // `duration` is a numeric literal union (5 | 10) on the wire, hence
  // scalarKey rather than asString. There is deliberately no "10|1080p" rate —
  // upstream documents the combo as unsupported ("If 10-second video is
  // selected, 1080p resolution cannot be used") and publishes no row for it,
  // so that request fails the estimate instead of quoting an invented price.
  "runway/generate": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [
      { name: "duration", pick: (p) => scalarKey(p.duration), required: true },
      { name: "quality", pick: (p) => asString(p.quality), required: true },
    ],
    rates: { "5|720p": 0.06, "10|720p": 0.15, "5|1080p": 0.15 },
    source: pricePage("https://kie.ai/runway-api"),
  },

  // runway/extend bills per video by quality alone — RunwayExtendRequestSchema
  // has no duration field, so there is nothing else to key on. The pricing
  // page publishes no separate Extend row, so these are the generate 5s rates
  // for each quality tier; revisit if upstream ever prints an Extend row.
  "runway/extend": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [
      { name: "quality", pick: (p) => asString(p.quality), required: true },
    ],
    rates: { "720p": 0.06, "1080p": 0.15 },
    source: pricePage("https://kie.ai/runway-api"),
  },

  // Image models — per-image USD. Resolution-tiered families
  // (nano-banana-2, gpt-image-2) require input.resolution; flat-rate
  // families (qwen2, seedream/5-lite) only need the model string.
  // wan/2-7-image accepts an `n` field for batch generation.
  // Citations (ac-48rps2): nano-banana-2, nano-banana-pro, gpt-image-2-*,
  // wan/2-7-image*, qwen2/* and seedream/5-lite-* cite the 2026-09-11 feed
  // anchors verbatim: the bare page where the feed anchors a bare page
  // (qwen2/image-edit, wan/2-7-image, and the single-tab nano-banana-2 and
  // nano-banana-pro pages), the page-declared ?model= tab elsewhere. They
  // previously cited kie.ai/market/<slug> gallery URLs, which answer HTTP 200
  // for any path and render no model content (soft 404, ac-c2n4pa
  // 2026-09-16). Pages read on 2026-09-17: each prints the runtime's cells;
  // the Qwen Image 2.0 page rounds its 5.6-credit / $0.028 rate to "~ $0.03".
  // KIE's dedicated Nano Banana page lists 4 credits (~$0.02) per image.
  "nano-banana": {
    ...flatImage(0.02, "https://kie.ai/nano-banana"),
    source: pricePage("https://kie.ai/nano-banana", "2026-07-22"),
  },
  "nano-banana-2": tieredImage(
    { "1K": 0.04, "2K": 0.06, "4K": 0.09 },
    "https://kie.ai/nano-banana-2",
    "2K"
  ),
  // nano-banana-pro: 1K and 2K share the $0.09 rate per the marketplace
  // ("1/2K"), 4K is $0.12.
  "nano-banana-pro": tieredImage(
    { "1K": 0.09, "2K": 0.09, "4K": 0.12 },
    "https://kie.ai/nano-banana-pro",
    "2K"
  ),
  "gpt-image-2-text-to-image": tieredImage(
    { "1K": 0.03, "2K": 0.05, "4K": 0.08 },
    "https://kie.ai/gpt-image-2?model=gpt-image-2-text-to-image",
    "2K"
  ),
  "gpt-image-2-image-to-image": tieredImage(
    { "1K": 0.03, "2K": 0.05, "4K": 0.08 },
    "https://kie.ai/gpt-image-2?model=gpt-image-2-image-to-image",
    "2K"
  ),
  // GPT Image 2.5 (flare / sunburst): per image by input.resolution,
  // default 1K, observed on 2026-09-11 (probe task
  // 366e2065ed94e590a9e1201e1f1e1704 rendered at the explicit-1K control's
  // size and was billed 6 credits). Rates from the official feed on
  // 2026-09-11 (6 / 10 / 16 credits); the flare rows anchor
  // https://kie.ai/gpt-image-2-5 and the sunburst rows the ?model= deep link
  // of the same page.
  "gpt-image-2-5-flare-text-to-image": tieredImagePage(
    "resolution",
    { "1K": 0.03, "2K": 0.05, "4K": 0.08 },
    "https://kie.ai/gpt-image-2-5?model=gpt-image-2-5-flare-text-to-image",
    "1K",
    "2026-09-11"
  ),
  "gpt-image-2-5-flare-image-to-image": tieredImagePage(
    "resolution",
    { "1K": 0.03, "2K": 0.05, "4K": 0.08 },
    "https://kie.ai/gpt-image-2-5?model=gpt-image-2-5-flare-image-to-image",
    "1K",
    "2026-09-11"
  ),
  "gpt-image-2-5-sunburst-text-to-image": tieredImagePage(
    "resolution",
    { "1K": 0.03, "2K": 0.05, "4K": 0.08 },
    "https://kie.ai/gpt-image-2-5?model=gpt-image-2-5-sunburst-text-to-image",
    "1K",
    "2026-09-11"
  ),
  "gpt-image-2-5-sunburst-image-to-image": tieredImagePage(
    "resolution",
    { "1K": 0.03, "2K": 0.05, "4K": 0.08 },
    "https://kie.ai/gpt-image-2-5?model=gpt-image-2-5-sunburst-image-to-image",
    "1K",
    "2026-09-11"
  ),
  // GPT Image 2.6 Sunburst bills tokens, not images. Official feed rows read
  // 2026-11-12, per million tokens: text input 900 credits (4.50 USD), cached
  // text input 225 (1.125), image input 1,440 (7.20), cached image input 360
  // (1.80) and image output 5,400 (27.00), which kie's pricingDesc calls 10 %
  // below OpenAI's list. The model writes no text, so `rate.output` is 0, as
  // OpenAI's gpt-image-1-mini row has it, and declared usage puts every output
  // token in imageOutputTokens. SVG output also bills the svg.model author's
  // tokens (gpt-5.6-luna 36 / 216 credits per 1M, gpt-6-sol 360 / 1,800,
  // gpt-5.6-terra 360 / 2,160), which this row does not carry. No payload
  // shows the generated image's tokens or the planning (complexity) tokens,
  // so the row is priced from declared modality usage only. A recorded 1K
  // low-quality jpeg billed 4.46 credits at success and 0 while waiting
  // (task 4bb42093014580bcab6af684e0c6127f; evidence in
  // tests/fixtures/kie-pricing-evidence/gpt-image-2-6-sunburst-text-to-image-2026-11-12.json).
  "gpt-image-2-6/sunburst-text-to-image": {
    kind: "tokens",
    rate: { input: 4.5, output: 0, cacheRead: 1.125 },
    modalityRates: { image: { input: 7.2, output: 27, cacheRead: 1.8 } },
    source: pricePage(
      "https://kie.ai/gpt-image-2-6?model=gpt-image-2-6%2Fsunburst-text-to-image",
      "2026-11-12"
    ),
  },
  // Image-to-image shares the text-to-image feed rows ("text-to-image /
  // image-to-image") and rates; the reference images bill as image input. A
  // recorded edit of cat1.jpg at the same settings billed 5.58 credits, 1.12
  // more than text-to-image (task 849d4463ce7bab4426141e3addc56aa3; evidence
  // in tests/fixtures/kie-pricing-evidence/gpt-image-2-6-sunburst-image-to-image-2026-11-12.json).
  "gpt-image-2-6/sunburst-image-to-image": {
    kind: "tokens",
    rate: { input: 4.5, output: 0, cacheRead: 1.125 },
    modalityRates: { image: { input: 7.2, output: 27, cacheRead: 1.8 } },
    source: pricePage(
      "https://kie.ai/gpt-image-2-6?model=gpt-image-2-6%2Fsunburst-image-to-image",
      "2026-11-12"
    ),
  },
  // GPT Image 2.6 Flare text-to-image is the feed anchor of Flare's own rows
  // ("gpt-image-2-6-flare, text-to-image / image-to-image", read 2026-11-12),
  // which carry the same five token rates as Sunburst, so the row matches
  // Sunburst's. A recorded 1K low-quality jpeg at the Sunburst recording's
  // settings billed the same 4.46 credits at success (task
  // cb76d3eac9e7f8aa7b662257e40e644a; evidence in
  // tests/fixtures/kie-pricing-evidence/gpt-image-2-6-flare-text-to-image-2026-11-12.json).
  "gpt-image-2-6/flare-text-to-image": {
    kind: "tokens",
    rate: { input: 4.5, output: 0, cacheRead: 1.125 },
    modalityRates: { image: { input: 7.2, output: 27, cacheRead: 1.8 } },
    source: pricePage(
      "https://kie.ai/gpt-image-2-6?model=gpt-image-2-6%2Fflare-text-to-image",
      "2026-11-12"
    ),
  },
  // GPT Image 2.6 Flare prints its own feed rows ("gpt-image-2-6-flare,
  // text-to-image / image-to-image", read 2026-11-12, anchored on the Flare
  // text-to-image tab) at the same five token rates as Sunburst, so the row
  // matches Sunburst's. A recorded edit of cat1.jpg at the Sunburst edit's
  // settings billed the same 5.58 credits at success (task
  // 1fd6fe650706d823d47cc3d290ba0854; evidence in
  // tests/fixtures/kie-pricing-evidence/gpt-image-2-6-flare-image-to-image-2026-11-12.json).
  "gpt-image-2-6/flare-image-to-image": {
    kind: "tokens",
    rate: { input: 4.5, output: 0, cacheRead: 1.125 },
    modalityRates: { image: { input: 7.2, output: 27, cacheRead: 1.8 } },
    source: pricePage(
      "https://kie.ai/gpt-image-2-6?model=gpt-image-2-6%2Fflare-text-to-image",
      "2026-11-12"
    ),
  },
  // GPT Image 2.6 through kie's economy channel bills a flat 5 credits
  // ($0.025) per 1K image, the only size it serves (feed row
  // "gpt-image-2-6-economy, text-to-image, 1K" and the models API
  // pricingDesc, read 2026-11-12 and again 2026-11-19; the recording billed
  // 5 credits). The pages do not say whether a GIF costs the same, so only png
  // output is priced: a gif request fails closed and says why.
  "gpt-image-2-6/economy-text-to-image": {
    kind: "perUnit",
    unit: "images",
    units: gptImage26EconomyImages,
    select: [],
    rates: { "": 0.025 },
    warn: gptImage26EconomyWarnings("gpt-image-2-6/economy-text-to-image"),
    source: pricePage(
      "https://kie.ai/gpt-image-2-6?model=gpt-image-2-6%2Feconomy-text-to-image",
      "2026-11-19"
    ),
  },
  // Image-to-image on the economy channel bills the same flat 5 credits
  // ($0.025) per 1K image (feed row "gpt-image-2-6-economy, image-to-image,
  // 1K" and the models API pricingDesc, read 2026-11-12 and 2026-11-19), with
  // no charge per input image. It takes png output only.
  "gpt-image-2-6/economy-image-to-image": {
    kind: "perUnit",
    unit: "images",
    units: gptImage26EconomyImages,
    select: [],
    rates: { "": 0.025 },
    warn: gptImage26EconomyWarnings("gpt-image-2-6/economy-image-to-image"),
    source: pricePage(
      "https://kie.ai/gpt-image-2-6?model=gpt-image-2-6%2Feconomy-image-to-image",
      "2026-11-19"
    ),
  },
  "wan/2-7-image": flatImage(0.024, "https://kie.ai/wan-2-7-image"),
  "wan/2-7-image-pro": flatImage(
    0.06,
    "https://kie.ai/wan-2-7-image?model=wan%2F2-7-image-pro"
  ),
  "qwen2/text-to-image": flatImage(
    0.028,
    "https://kie.ai/qwen-image-2?model=qwen2%2Ftext-to-image"
  ),
  "qwen2/image-edit": flatImage(0.028, "https://kie.ai/qwen-image-2"),

  // Qwen 2.1 — per image by input.resolution (default 1K), from the
  // product-page pricingDesc observed 2026-09-28: 4 credits per 1K image
  // and 8 credits per 2K image at the 1 credit = $0.005 basis ($0.02 /
  // $0.04). The page's high-tier top-up rows are payment discounts, not
  // model rates. Both modalities share the page, and the recorded
  // create-task billing is 4.0 credits per generation at the 1K default
  // for each (tests/recordings/kie_2079838932/qwen21-*).
  "qwen2-1/text-to-image": tieredImagePage(
    "resolution",
    { "1K": 0.02, "2K": 0.04 },
    "https://kie.ai/qwen-image-2.1?model=qwen2-1%2Ftext-to-image",
    "1K",
    "2026-09-28"
  ),
  "qwen2-1/image-to-image": tieredImagePage(
    "resolution",
    { "1K": 0.02, "2K": 0.04 },
    "https://kie.ai/qwen-image-2.1?model=qwen2-1%2Fimage-to-image",
    "1K",
    "2026-09-28"
  ),

  // Qwen 3 — the 2026-08-22 catalog publishes identical 1K/2K base output
  // rates, so resolution is not a billing axis for the base pair. Pro keeps
  // the literal 1K/2K selector; only image-to-image documents a 1K default.
  "qwen3/text-to-image": {
    kind: "perUnit",
    unit: "images",
    units: imageCount,
    select: [],
    rates: { "": 0.024 },
    source: pricePage(
      "https://kie.ai/qwen-image-3?model=qwen3%2Ftext-to-image",
      "2026-08-22"
    ),
  },
  "qwen3/image-to-image": {
    kind: "perUnit",
    unit: "images",
    units: imageCount,
    select: [],
    rates: { "": 0.024 },
    extra: qwen3InputImageExtra,
    source: pricePage(
      "https://kie.ai/qwen-image-3?model=qwen3%2Fimage-to-image",
      "2026-08-22"
    ),
  },
  "qwen3/pro-text-to-image": tieredImagePage(
    "resolution",
    { "1K": 0.032, "2K": 0.06 },
    "https://kie.ai/qwen-image-3?model=qwen3%2Fpro-text-to-image",
    undefined,
    "2026-08-22"
  ),
  "qwen3/pro-image-to-image": tieredImagePage(
    "resolution",
    { "1K": 0.032, "2K": 0.06 },
    "https://kie.ai/qwen-image-3?model=qwen3%2Fpro-image-to-image",
    "1K",
    "2026-08-22",
    qwen3InputImageExtra
  ),
  "seedream/5-lite-text-to-image": flatImage(
    0.0275,
    "https://kie.ai/seedream5-0-lite?model=seedream%2F5-lite-text-to-image"
  ),
  "seedream/5-lite-image-to-image": flatImage(
    0.0275,
    "https://kie.ai/seedream5-0-lite?model=seedream%2F5-lite-image-to-image"
  ),

  // ---------------------------------------------------------------------
  // createTask image families from the 2026-08-06 pricing pull. All are
  // model-keyed (flat payload `model` + nested `input`), and every rate key
  // mirrors an `input` field's upstream value verbatim.
  //
  // Absent-field fallbacks follow one rule throughout this block: apply the
  // documented upstream default where the model's own docs page publishes one,
  // and omit the fallback where it does not — an omitted field then selects no
  // rate and the estimate fails instead of quoting an invented tier. The
  // ideogram entries below are where that rule visibly splits a family.
  // ---------------------------------------------------------------------

  // Seedream 5 Pro — per image by `input.quality`. The page prices output
  // resolution (1K $0.035, 1.5K $0.035, 2K $0.07) while the schema's only tier
  // knob is quality; docs.kie.ai states "Basic outputs 1K images, while High
  // outputs 2K images", so basic → the $0.035 rows and high → the $0.07 row.
  // The 1.5K row collapses into `basic` at the same price, so no page row is
  // lost. Both live createTask schemas require `quality`; no helper default is
  // applied even though the docs list "basic" as a default.
  //
  // The image-to-image entry adds the exact finite input-image surcharge below
  // (0.5 credits = $0.0025 per image beyond the first, which is free).
  // The page's separate Layer Decomposition rows now have their own callable
  // pricing key below.
  // Official KIE pricing feed, 2026-10-05: 3.24 credits per image at
  // every size, with one credit equal to $0.005.
  "seedream/5-flash-text-to-image": tieredImagePage(
    "size",
    { "1K": 0.0162, "1.5K": 0.0162, "2K": 0.0162 },
    "https://kie.ai/seedream-5-0-flash?model=seedream%2F5-flash-text-to-image",
    "1K",
    "2026-10-05"
  ),
  "seedream/5-flash-image-to-image": tieredImagePage(
    "size",
    { "1K": 0.0162, "1.5K": 0.0162, "2K": 0.0162 },
    "https://kie.ai/seedream-5-0-flash?model=seedream%2F5-flash-image-to-image",
    "1K",
    "2026-10-05"
  ),
  "seedream/5-pro-text-to-image": tieredImagePage(
    "quality",
    { basic: 0.035, high: 0.07 },
    "https://kie.ai/seedream-5-0-pro?model=seedream%2F5-pro-text-to-image"
  ),
  "seedream/5-pro-image-to-image": tieredImagePage(
    "quality",
    { basic: 0.035, high: 0.07 },
    "https://kie.ai/seedream-5-0-pro",
    undefined,
    "2026-08-11",
    seedreamProEditExtra
  ),

  // Seedream 5.5 image-to-image bills per output image by size, plus every
  // input image (feed rows "seedream 5.5, Image to image, <size>" and
  // "seedream 5.5, input image, Image to image / layer decomposition", read
  // 2026-11-12): 3.6 credits ($0.018) at 1K and 1.5K, 6.3 ($0.0315) at the
  // 2K default, plus 1.44 credits ($0.0072) per input image. The docs
  // callback example (task e456034b56036f9e976eeecb0fbb49b4) billed 7.74 =
  // 6.3 + 1.44 for a 2K edit of one image, and a recorded 1K edit of cat1.jpg
  // billed 5.04 = 3.6 + 1.44 at submission (task
  // 837dc178693fcc0b79511e0e2c44da89; evidence in
  // tests/fixtures/kie-pricing-evidence/seedream-5-5-image-to-image-2026-11-12.json).
  // The 2026-11-27 feed adds 3K at 14.2 credits per output image.
  "seedream/5-5-image-to-image": tieredImagePage(
    "size",
    { "1K": 0.018, "1.5K": 0.018, "2K": 0.0315, "3K": 0.071 },
    "https://kie.ai/seedream-5-5?model=seedream%2F5-5-image-to-image",
    "2K",
    "2026-11-27",
    seedream55InputImageExtra
  ),

  // Seedream 5.5 text-to-image bills per output image by size (feed rows
  // "seedream 5.5, Text to image, <size>", read 2026-11-12): 3.6 credits
  // ($0.018) at 1K and 1.5K, 6.3 ($0.0315) at the 2K default. The docs
  // callback example (task b0e3febbf194d27a345de523d3321555) billed 6.3 at
  // 2K, and a recorded 1K generation billed 3.6 at submission (task
  // d4232162cc61d531f375fd036fca4cda; evidence in
  // tests/fixtures/kie-pricing-evidence/seedream-5-5-text-to-image-2026-11-12.json).
  // The 2026-11-27 feed adds 3K at 14.2 credits per output image.
  "seedream/5-5-text-to-image": tieredImagePage(
    "size",
    { "1K": 0.018, "1.5K": 0.018, "2K": 0.0315, "3K": 0.071 },
    "https://kie.ai/seedream-5-5?model=seedream%2F5-5-text-to-image",
    "2K",
    "2026-11-27"
  ),

  // Seedream 5.5 layer decomposition bills each returned image by size, the
  // base image included, plus the input image (feed rows "seedream 5.5,
  // layer-decomposition, <size>" and "seedream 5.5, input image, Image to
  // image / layer decomposition", read 2026-11-12): 3.6 credits ($0.018) at
  // 1K and 1.5K, 6.3 ($0.0315) at 2K and at the auto default, plus 1.44
  // ($0.0072) for the input image. The docs callback example (task
  // 37431da86ba51e56243d5ed2b277053d) billed 20.34 = 1.44 + 3 x 6.3 for
  // three images at auto (evidence in
  // tests/fixtures/kie-pricing-evidence/seedream-5-5-layer-decomposition-2026-11-12.json).
  "seedream/5-5-layer-decomposition": {
    kind: "perUnit",
    unit: "images",
    units: seedream55LayerImages,
    warn: seedream55LayerWarnings,
    select: [
      {
        name: "size",
        // auto keeps the input size and bills at the 2K rate.
        pick: (p) => {
          const size = asString(asObject(p.input)?.size) ?? "auto";
          return size === "auto" ? "2K" : size;
        },
      },
    ],
    rates: { "1K": 0.018, "1.5K": 0.018, "2K": 0.0315 },
    extra: seedream55LayerInputExtra,
    source: pricePage(
      "https://kie.ai/seedream-5-5?model=seedream%2F5-5-layer-decomposition",
      "2026-11-12"
    ),
  },

  // Seedream 5 Pro layer decomposition — per returned image by output
  // size. The callable schema exposes auto|1K|1.5K|2K and defaults to auto;
  // KIE only publishes priced 1K/1.5K/2K cells, so auto remains an explicit
  // unsupported selector rather than inheriting a guessed tier. The live
  // auto recording returned two images and consumed 14 credits, which is
  // two times the published 1K/1.5K cell, so the count comes from
  // costHints.outputImages and is never assumed.
  "seedream/5-pro-layer-decomposition": layerDecompositionPage(
    { "1K": 0.035, "1.5K": 0.035, "2K": 0.07 },
    "https://kie.ai/seedream-5-0-pro",
    "2026-08-11",
    "Seedream 5 Pro layers bills each output image; pass a positive integer costHints.outputImages."
  ),
  // Flash's three published size tiers all cost 3.24 credits. As with Pro,
  // auto has no explicit published tier, so it remains unestimated. The
  // live fixture returned two images and consumed 6.48 credits.
  "seedream/5-flash-layer-decomposition": layerDecompositionPage(
    { "1K": 0.0162, "1.5K": 0.0162, "2K": 0.0162 },
    "https://kie.ai/seedream-5-0-flash?model=seedream%2F5-flash-layer-decomposition",
    "2026-10-05",
    "Seedream 5 Flash layers bills each output image; pass a positive integer costHints.outputImages."
  ),

  // Seedream 4.5 — flat $0.0325/image on both published rows. The schema
  // carries a basic/high quality tier, but the page prices only one rate for
  // the family, so quality is not a rate key here.
  //
  // OQ-3 RESOLVED: the "seedream 4.5" page family's anchors name the model ids
  // `seedream/4.5-text-to-image` and `seedream/4.5-edit` (catalogued
  // KIE_MEDIA_MODELS ids, each with its own createTask schema), so
  // those are the keys — a pricing key must equal what the caller puts in
  // `payload.model`. The ByteDance ids are a DIFFERENT product
  // generation, priced separately below. Rechecked
  // 2026-08-22 against the fresh 441-row catalog plus the three operation
  // pages under https://docs.kie.ai/market/bytedance/: `bytedance/seedream` is
  // "Seedream3.0" and both `bytedance/seedream-v4-{edit,text-to-image}` are
  // "Seedream4.0"; none of those docs pages publishes a price. The kie.ai
  // product pages do, and the three entries below cite them (ac-egs1ww)
  // rather than borrowing the 4.5 rate for 3.0/4.0 traffic.
  "seedream/4.5-text-to-image": flatImagePricePage(
    0.0325,
    "https://kie.ai/seedream-4-5?model=seedream%2F4.5-text-to-image"
  ),
  "seedream/4.5-edit": flatImagePricePage(
    0.0325,
    "https://kie.ai/seedream-4-5?model=seedream%2F4.5-edit"
  ),

  // Seedream 3.0 / 4.0 — the three bytedance/seedream* ids, priced from their
  // own kie.ai product pages as read on 2026-09-26 (ac-egs1ww). Neither the
  // 2026-08-22 catalog nor the 2026-09-11 feed has a row for them; each page
  // declares its ids in its groupData and prints a credit figure whose USD
  // figure is credits x $0.005, so each id meets the page-evidence rule in the
  // header. https://kie.ai/seedream declares one tab and prints "3.5 credits
  // per image ($0.0175)" for Seedream V3; the V3 schema has no count field, so
  // a request is one image and image_size does not move the price.
  "bytedance/seedream": flatImagePricePage(
    0.0175,
    "https://kie.ai/seedream",
    BYTEDANCE_PAGE_AS_OF
  ),
  // https://kie.ai/seedream-api declares both 4.0 tabs and prints "5 credits
  // per image (~$0.025)" for each, "independent of image resolution" and
  // "solely determined by the final number of images returned"; the tilde is
  // presentation (5 x $0.005 is exactly $0.025). The edit model's 1-10 input
  // images add nothing. seedreamV4Images counts the returned images by their
  // cap, max_images, so the estimate is the job's upper bound.
  "bytedance/seedream-v4-edit": flatImagePricePage(
    0.025,
    "https://kie.ai/seedream-api?model=bytedance%2Fseedream-v4-edit",
    BYTEDANCE_PAGE_AS_OF,
    seedreamV4Images
  ),
  "bytedance/seedream-v4-text-to-image": flatImagePricePage(
    0.025,
    "https://kie.ai/seedream-api?model=bytedance%2Fseedream-v4-text-to-image",
    BYTEDANCE_PAGE_AS_OF,
    seedreamV4Images
  ),

  // Nano Banana 2 Lite — flat $0.02/image (the page lists one "1k" row, and
  // the schema's only knob is aspect_ratio).
  "nano-banana-2-lite": flatImagePricePage(
    0.02,
    "https://kie.ai/nano-banana-2-lite"
  ),
  // Nano Banana 2.1 — per image by input.resolution. The product page and
  // the public pricing feed on 2026-10-08 print 4 credits ($0.02) at 1K,
  // 6 credits ($0.03) at 2K, and 9 credits ($0.045) at 4K. The schema
  // default is 1K, so an omitted resolution uses that rate.
  "nano-banana-2-1": tieredImagePage(
    "resolution",
    { "1K": 0.02, "2K": 0.03, "4K": 0.045 },
    "https://kie.ai/nano-banana-2-1",
    "1K",
    "2026-10-08"
  ),
  // Nano Banana 3 — per image by input.resolution. The public pricing feed,
  // the models API pricingDesc and the product page (re-read 2026-12-11) print
  // 4 credits ($0.02) at 1K, 6 ($0.03) at 2K, 9 ($0.045) at 4K and 18 ($0.09)
  // at 8K. Each task returns one image; the documented default is 1K. KIE
  // publishes no surcharge for image_input, background, video_url, mask_url or
  // output_format.
  "nano-banana-3": tieredImagePage(
    "resolution",
    { "1K": 0.02, "2K": 0.03, "4K": 0.045, "8K": 0.09 },
    "https://kie.ai/nano-banana-3",
    "1K",
    "2026-12-11"
  ),
  // Nano Banana 3 layer decomposition — per returned image by
  // input.resolution, each layer and the background counted: the same
  // 4/6/9/18 credits ($0.02/$0.03/$0.045/$0.09) at 1K/2K/4K/8K as
  // nano-banana-3, from the feed rows "nano-banana-3-layer-decomposition,
  // layer-decomposition, <tier>", the models API pricingDesc and the product
  // page (re-read 2026-12-11). The source image and aspect_ratio have no price
  // of their own. Returned count comes from costHints.outputImages; without it,
  // an integer input.num_layers (3-6) or input.layer_prompts (3-6 items) sets
  // the requested count (still warning that billing follows returned layers),
  // and otherwise the default 1K request is quoted at 6 images, $0.12 (see
  // nanoBanana3LayerImages).
  "nano-banana-3-layer-decomposition": {
    kind: "perUnit",
    unit: "images",
    units: nanoBanana3LayerImages,
    warn: nanoBanana3LayerWarnings,
    select: [
      {
        name: "resolution",
        pick: (p) => asString(asObject(p.input)?.resolution) ?? "1K",
      },
    ],
    rates: { "1K": 0.02, "2K": 0.03, "4K": 0.045, "8K": 0.09 },
    source: pricePage("https://kie.ai/nano-banana-3", "2026-12-11"),
  },
  // Nano Banana 3 upscale — per upscaled image by input.resolution, the
  // target tier: 6 credits ($0.03) at 2K, 9 ($0.045) at 4K and 18 ($0.09) at
  // 8K, from the feed rows "nano-banana-3-upscale, image-upscale, <tier>" and
  // the models API pricingDesc read 2026-12-11. There is no 1K tier; the
  // documented default is 2K. Each task returns one image, and neither the
  // source image nor output_format has a price of its own.
  "nano-banana-3-upscale": tieredImagePage(
    "resolution",
    { "2K": 0.03, "4K": 0.045, "8K": 0.09 },
    "https://kie.ai/nano-banana-3",
    "2K",
    "2026-12-11"
  ),
  // Nano Banana 3 segment — per output image (one per object) by
  // input.resolution: 4/6/9/18 credits ($0.02/$0.03/$0.045/$0.09) at
  // 1K/2K/4K/8K, from the feed rows "nano-banana-3-segment, segment, <tier>"
  // and the models API pricingDesc (read 2026-12-11). Unit count comes from
  // costHints.outputImages when passed, else input.objects.length (1-6 items),
  // else 1 with a warning when input.marked_image_url is sent alone.
  // placement, image_url, and prompt carry no published surcharge.
  "nano-banana-3-segment": {
    kind: "perUnit",
    unit: "images",
    units: nanoBanana3SegmentImages,
    warn: nanoBanana3SegmentWarnings,
    select: [
      {
        name: "resolution",
        pick: (p) => asString(asObject(p.input)?.resolution) ?? "1K",
      },
    ],
    rates: { "1K": 0.02, "2K": 0.03, "4K": 0.045, "8K": 0.09 },
    source: pricePage("https://kie.ai/nano-banana-3", "2026-12-11"),
  },

  // GPT Image 1.5 — per image by `input.quality`: medium $0.02, high $0.11.
  // docs.kie.ai documents the default as "medium" on both models, applied as
  // the absent-field fallback (the t2i zod schema keeps quality required, so
  // the fallback only bites on partial payloads there).
  "gpt-image/1.5-text-to-image": tieredImagePage(
    "quality",
    { medium: 0.02, high: 0.11 },
    "https://kie.ai/gpt-image-1.5?model=gpt-image%2F1.5-text-to-image",
    "medium"
  ),
  "gpt-image/1.5-image-to-image": tieredImagePage(
    "quality",
    { medium: 0.02, high: 0.11 },
    "https://kie.ai/gpt-image-1.5?model=gpt-image%2F1.5-image-to-image",
    "medium"
  ),

  // Imagen 4 — three flat per-image tiers. The page prints the base and Fast
  // rows "per request" and the Ultra row "per image"; the schemas carry no
  // batch field, so one request is one image either way.
  "google/imagen4": flatImagePricePage(
    0.04,
    "https://kie.ai/google/imagen4?model=google%2Fimagen4"
  ),
  "google/imagen4-fast": flatImagePricePage(
    0.02,
    "https://kie.ai/google/imagen4?model=google%2Fimagen4-fast"
  ),
  "google/imagen4-ultra": flatImagePricePage(
    0.06,
    "https://kie.ai/google/imagen4?model=google%2Fimagen4-ultra"
  ),

  // Namespaced Nano Banana ids — $0.02/image each, the same rate as the bare
  // `nano-banana` key above. They are distinct pricing keys because they are
  // distinct model ids on the wire; a caller sending "google/nano-banana"
  // would otherwise miss the table entirely.
  "google/nano-banana": flatImagePricePage(0.02, "https://kie.ai/nano-banana"),
  "google/nano-banana-edit": flatImagePricePage(
    0.02,
    "https://kie.ai/nano-banana?model=google%2Fnano-banana-edit"
  ),

  // Z-Image — flat $0.004/image (aspect_ratio is the only knob).
  "z-image": flatImagePricePage(0.004, "https://kie.ai/z-image"),

  "flux-3/klein-text-to-image": flux3KleinImagePage(
    "https://kie.ai/flux-3?model=flux-3%2Fklein-text-to-image"
  ),
  "flux-3/klein-edit-image": flux3KleinImagePage(
    "https://kie.ai/flux-3?model=flux-3%2Fklein-edit-image"
  ),

  // Flux 2 — per image by `input.resolution`. Flex is the expensive tier
  // (1K $0.07, 2K $0.12), Pro the cheap one (1K $0.025, 2K $0.035). The field
  // is required by the zod schema and documents an upstream default of 1K,
  // applied as the absent-field fallback.
  "flux-2/flex-text-to-image": tieredImagePage(
    "resolution",
    { "1K": 0.07, "2K": 0.12 },
    "https://kie.ai/flux-2?model=flux-2%2Fflex-text-to-image",
    "1K"
  ),
  "flux-2/flex-image-to-image": tieredImagePage(
    "resolution",
    { "1K": 0.07, "2K": 0.12 },
    "https://kie.ai/flux-2?model=flux-2%2Fflex-image-to-image",
    "1K"
  ),
  "flux-2/pro-text-to-image": tieredImagePage(
    "resolution",
    { "1K": 0.025, "2K": 0.035 },
    "https://kie.ai/flux-2?model=flux-2%2Fpro-text-to-image",
    "1K"
  ),
  "flux-2/pro-image-to-image": tieredImagePage(
    "resolution",
    { "1K": 0.025, "2K": 0.035 },
    "https://kie.ai/flux-2?model=flux-2%2Fpro-image-to-image",
    "1K"
  ),

  // Ideogram — per image by `input.rendering_speed`, two rate ladders: V3
  // (TURBO $0.0175 / BALANCED $0.035 / QUALITY $0.05) and Character
  // (TURBO $0.06 / BALANCED $0.09 / QUALITY $0.12).
  //
  // The BALANCED fallback is NOT applied uniformly, because upstream does not
  // document it uniformly: the v3-edit, character, character-edit and
  // character-remix OpenAPI specs print "Default value: `BALANCED`" (mirrored
  // as `default: "BALANCED"` in kie's model-schemas.ts), while
  // v3-text-to-image and v3-remix print the enum with no default at all
  // (verified against docs.kie.ai 2026-08-06). Those two therefore fail the
  // estimate on an omitted rendering_speed rather than quoting the middle
  // tier. NOTE: the v3-text-to-image field *description* in model-schemas.ts
  // still says "documented default BALANCED"; the live spec does not, and the
  // spec wins here.
  //
  // `num_images` is a STRING enum on v3-remix and the character models and is
  // honoured through imageCount's numeric coercion — see that helper.
  "ideogram/v3-text-to-image": tieredImagePage(
    "rendering_speed",
    { TURBO: 0.0175, BALANCED: 0.035, QUALITY: 0.05 },
    "https://kie.ai/ideogram/v3?model=ideogram%2Fv3-text-to-image"
  ),
  "ideogram/v3-edit": tieredImagePage(
    "rendering_speed",
    { TURBO: 0.0175, BALANCED: 0.035, QUALITY: 0.05 },
    "https://kie.ai/ideogram/v3?model=ideogram%2Fv3-edit",
    "BALANCED"
  ),
  "ideogram/v3-remix": tieredImagePage(
    "rendering_speed",
    { TURBO: 0.0175, BALANCED: 0.035, QUALITY: 0.05 },
    "https://kie.ai/ideogram/v3?model=ideogram%2Fv3-remix"
  ),
  "ideogram/character": tieredImagePage(
    "rendering_speed",
    { TURBO: 0.06, BALANCED: 0.09, QUALITY: 0.12 },
    "https://kie.ai/ideogram/character?model=ideogram%2Fcharacter",
    "BALANCED"
  ),
  "ideogram/character-edit": tieredImagePage(
    "rendering_speed",
    { TURBO: 0.06, BALANCED: 0.09, QUALITY: 0.12 },
    "https://kie.ai/ideogram/character?model=ideogram%2Fcharacter-edit",
    "BALANCED"
  ),
  "ideogram/character-remix": tieredImagePage(
    "rendering_speed",
    { TURBO: 0.06, BALANCED: 0.09, QUALITY: 0.12 },
    "https://kie.ai/ideogram/character?model=ideogram%2Fcharacter-remix",
    "BALANCED"
  ),

  // Recraft image utilities — flat per image, no tier field in either schema.
  "recraft/crisp-upscale": flatImagePricePage(
    0.0025,
    "https://kie.ai/recraft-crisp-upscale"
  ),
  "recraft/remove-background": flatImagePricePage(
    0.005,
    "https://kie.ai/recraft-remove-background"
  ),

  // Topaz Image Upscaler — the page's three rows are OUTPUT resolutions
  // (2K $0.05, 4K $0.10, 8K $0.20), but the request schema's only knob is
  // `upscale_factor` ("1"|"2"|"4"), and docs.kie.ai publishes no mapping from
  // a factor to an output tier. Fail closed because the source image's
  // resolution is not carried by the payload.
  "topaz/image-upscale": {
    kind: "perUnit",
    unit: "images",
    units: () => undefined,
    select: [],
    rates: { "": 0 },
    warn: () => [
      "kie 'topaz/image-upscale': billed by OUTPUT resolution (2K $0.05, " +
        "4K $0.10, 8K $0.20) which the request schema cannot express — " +
        "upscale_factor has no documented output mapping, so the estimate " +
        "fails closed",
    ],
    source: pricePage("https://kie.ai/topaz-image-upscale"),
  },

  // KIE Image Upscale — one image per task, billed by its total output pixels
  // (feed rows "Kie Image Upscale, image-upscale, 2K (≤4.19 MP)", "4K (≤16.78
  // MP)" and "8K (≤67.11 MP)", and the GET /api/v1/models pricingDesc, read
  // 2026-11-12): 1.5 credits ($0.0075), 4 ($0.02) and 12 ($0.06). Unlike
  // Topaz above, KIE documents how a request maps to a tier, but the tier is
  // not payload-derived: it follows the input's size times upscale_factor
  // squared, and the request carries only the image's URL, so the size is the
  // caller's costHints.inputWidth / inputHeight (see kieImageUpscaleSize).
  "kie/image-upscale": {
    kind: "perUnit",
    unit: "images",
    units: (p, hints) =>
      kieImageUpscaleSize(p, hints).kind === "invalid" ? undefined : 1,
    select: [
      {
        name: "tier",
        required: true,
        pick: (p, hints) => {
          const size = kieImageUpscaleSize(p, hints);
          if (size.kind === "undeclared") return "8K";
          return size.kind === "declared" ? size.tier : undefined;
        },
      },
    ],
    rates: { "2K": 0.0075, "4K": 0.02, "8K": 0.06 },
    warn: kieImageUpscaleWarnings,
    source: pricePage("https://kie.ai/image-upscaler", "2026-11-12"),
  },

  // KIE Video Upscale — per second of INPUT video by the `resolution` output
  // box (feed rows "KIE Video Upscale, Video to Video, <res> output, per
  // second" and the GET /api/v1/models pricingDesc, read 2026-11-12): 1.5 / 3
  // / 6 credits ($0.0075 / $0.015 / $0.03) for 1080P / 2K / 4K, with the
  // documented default 2K as the absent-field fallback. The request has no
  // duration field, so callers declare the source clip's length as
  // costHints.durationSeconds, as for topaz/video-upscale.
  "video/upscale": tieredVideoPage(
    "resolution",
    { "1080P": 0.0075, "2K": 0.015, "4K": 0.03 },
    "https://kie.ai/video-upscaler",
    "2K",
    "2026-11-12"
  ),

  // Qwen Image — text-to-image and image-edit bill a FIXED number of credits
  // per input.image_size preset (1 credit = $0.005), charged at submission:
  // every probe's first recordInfo poll already showed its final
  // creditsConsumed. The bill tracks the preset, not the output, which is not
  // the page's nominal size (text-to-image square and square_hd both came back
  // 1328x1328, at 1 and 5 credits). Billed credits per preset, text-to-image /
  // image-edit, one 2026-10-16 recording per cell under
  // tests/recordings/kie_2079838932/qwen-{text-to-image,image-edit}-<preset>_*
  // (ac-dgvqms P1 to P3, ac-ul6b3m T1 to T4 and E1 to E5): square 1 / 2,
  // square_hd 5 / 7, portrait_4_3 3 / 5, portrait_16_9 2 / 4, landscape_4_3
  // 3 / 5, landscape_16_9 2 / 4. Every probe sent only prompt, image_size and
  // (image-edit) image_url, so acceleration, num_inference_steps and
  // guidance_scale stayed at their schema defaults; no source publishes them
  // as a price axis.
  //
  // The published per-megapixel figures are contradicted by that billing: the
  // feed's 4 (text-to-image) and 5 (image-edit) credits/MP, the image-edit
  // page's about $0.03/MP, and its per-image README table at about 3.33
  // credits/MP, whose cells the billed image-edit credits double exactly. The
  // README also says to multiply per image, which is the only source for
  // scaling image-edit by num_images; no probe billed more than one image.
  //
  // text-to-image has no default: upstream dropped square_hd ("Set this field
  // explicitly", docs and live schema read 2026-10-16), so a payload without
  // image_size quotes nothing. image-edit documents landscape_4_3.
  "qwen/text-to-image": tieredImagePage(
    "image_size",
    {
      square: 0.005,
      square_hd: 0.025,
      portrait_4_3: 0.015,
      portrait_16_9: 0.01,
      landscape_4_3: 0.015,
      landscape_16_9: 0.01,
    },
    "https://kie.ai/qwen-image",
    undefined,
    "2026-10-16"
  ),
  // `qwen/image-to-image` bills PER IMAGE: 4 credits ($0.02). The live feed row,
  // the https://kie.ai/qwen-image groupData pricingDesc ("Qwen Image-to-Image
  // costs 4 credits per image (= $0.02)") and KIE's /models catalog and
  // /models/{id}/price agree (read 2026-10-16, ac-dgvqms), and the docs
  // callback example bills 4 credits for a 1536x1024 (1.57 MP) source. The
  // frozen 2026-09-11 feed cell priced it per megapixel. The schema has no size
  // or batch field, so one call is one image. All three owned billing probes
  // failed upstream with a 500 after KIE charged 4.0 credits at submission and
  // refunded it: ac-dgvqms P5 twice on a 1672x941 PNG and ac-ul6b3m I1 on the
  // 1024x1008 cat2.jpg. That submission charge is billing evidence for the
  // per-image unit (per-megapixel billing would have charged the 1.57 MP source
  // 8 or about 6.3), but no successful recording backs this entry yet.
  "qwen/image-to-image": flatImagePricePage(
    0.02,
    "https://kie.ai/qwen-image",
    "2026-10-16",
    () => 1
  ),
  "qwen/image-edit": tieredImagePage(
    "image_size",
    {
      square: 0.01,
      square_hd: 0.035,
      portrait_4_3: 0.025,
      portrait_16_9: 0.02,
      landscape_4_3: 0.025,
      landscape_16_9: 0.02,
    },
    "https://kie.ai/qwen/image-edit",
    "landscape_4_3",
    "2026-10-16"
  ),

  // gpt4o-image/generate — endpoint-keyed. One published rate, 6 credits
  // ($0.03) per image; the schema has no batch field, so one call is one
  // image.
  "gpt4o-image/generate": flatImagePage(0.03, "https://kie.ai/4o-image-api"),

  // Flux Kontext — model-keyed off the FLAT payload's `model` enum (the
  // /api/v1/flux/kontext/generate body has no nested `input`). The keys equal
  // the upstream model ids, so a caller that passes one as
  // EstimateRequest.endpoint resolves the same entry either way.
  // Upstream documents flux-kontext-pro as the default model, but a
  // model-keyed entry cannot apply it: with `payload.model` omitted and no
  // caller endpoint there is no pricing key at all, so the estimate fails by
  // engine rule (same as the veo entries above). Recorded, never applied.
  "flux-kontext-pro": flatImagePage(0.025, "https://kie.ai/flux-kontext-api"),
  "flux-kontext-max": flatImagePage(0.05, "https://kie.ai/flux-kontext-api"),

  // ElevenLabs TTS resold through createTask (2026-08-06 pull). kie publishes
  // these per 1000 characters; each entry stores page USD / 1000 as its
  // per-character rate, so units are the character count — the same basis as
  // the elevenlabs provider's own table, which lets a caller compare the two
  // routes to the same model without a unit conversion. Neither schema has a
  // price tier, so all three are flat.
  "elevenlabs/text-to-speech-multilingual-v2": perCharacterPage(
    0.00006,
    "https://kie.ai/elevenlabs-tts?model=elevenlabs%2Ftext-to-speech-multilingual-v2"
  ),
  "elevenlabs/text-to-speech-turbo-2-5": perCharacterPage(
    0.00003,
    "https://kie.ai/elevenlabs-tts?model=elevenlabs%2Ftext-to-speech-turbo-2-5"
  ),
  // Eleven v4: 11.2 credits ($0.056) per 1,000 characters, "billed by actual
  // character count" (models pricingDesc read 2026-12-11 for ac-hdp8yq; the
  // 2026-12-12 feed row and /price agree), so the per-character rate is
  // 0.056 / 1000. Two recordings on 2026-12-12: 100 characters billed exactly
  // 1.12 credits, while 6 billed 0.11, the same ~10-character short-text floor
  // seen on v4 Turbo that the table leaves out.
  "elevenlabs/text-to-speech-v4": perCharacterPage(
    0.000056,
    "https://kie.ai/elevenlabs-v4?model=elevenlabs%2Ftext-to-speech-v4",
    textOrDialogueCharacters,
    "2026-12-11"
  ),
  // Eleven v4 Turbo: 5.6 credits ($0.028) per 1,000 characters, "billed by
  // actual character count" (models pricingDesc read 2026-12-11 for
  // ac-hdp8yq; the 2026-12-12 feed row and /price agree), so the
  // per-character rate is 0.028 / 1000. Two recordings on 2026-12-12: 100
  // characters billed exactly 0.56 credits, while 6 billed 0.06, a floor on
  // very short text that two calls cannot pin down and the table leaves out.
  "elevenlabs/text-to-speech-v4-turbo": perCharacterPage(
    0.000028,
    "https://kie.ai/elevenlabs-v4?model=elevenlabs%2Ftext-to-speech-v4-turbo",
    textOrDialogueCharacters,
    "2026-12-11"
  ),
  // Dialogue v3 bills the same way but has no single `text` field: the
  // request is an array of {text, voice} turns, and the charge covers all of
  // them, so units sum every turn's text.
  "elevenlabs/text-to-dialogue-v3": perCharacterPage(
    0.00007,
    "https://kie.ai/elevenlabs/text-to-dialogue-v3",
    dialogueCharacters,
    "2026-08-11"
  ),

  // ElevenLabs audio-isolation and sound-effect-v2 remain deliberately
  // unpriced. Rechecked 2026-08-22: neither has a row in the fresh 441-row KIE
  // catalog, and their pages under https://docs.kie.ai/market/elevenlabs/
  // publish request contracts but no operation rate or explicit zero. The
  // cross-provider ruling is to use costHints.durationSeconds when a simple
  // per-second rate exists but duration is absent from the payload; it cannot
  // manufacture the missing rate here. Both ids therefore keep no pricing key
  // and fail safe into the prohibitive tier rather than borrowing a TTS rate.

  // nvidia/nemotron-3-5-transcribe (Nemotron 3.5 Transcribe, NVIDIA):
  // speech-to-text transcription and translation billed per decoded input
  // second at 0.005 credits/s ($0.000025/s), equivalent to 0.3 credits
  // ($0.0015) per minute in the public model-pricing feed
  // ("nemotron-3-5-transcribe, speech-to-text, all features").
  // GET /api/v1/models pricingDesc,
  // GET /api/v1/models/nvidia/nemotron-3-5-transcribe/price and
  // https://kie.ai/nemotron-3-5-transcribe (read 2026-12-28; archived in
  // tests/fixtures/kie-pricing-evidence/nvidia-nemotron-3-5-transcribe-2026-12-28.json)
  // agree: word timestamps, speaker labels and translation are included at no
  // extra cost. The request carries only audio_url (no duration field), so
  // callers declare the audio length as costHints.durationSeconds; omission
  // fails closed. Recorded 5.95 s dialog.mp3 task billed 0.03 credits
  // ($0.00015; 5.95 * 0.005 = 0.02975 credits, rounded at settlement).
  "nvidia/nemotron-3-5-transcribe": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => hintSeconds(hints),
    select: [],
    rates: { "": 0.000025 },
    source: pricePage("https://kie.ai/nemotron-3-5-transcribe", "2026-12-28"),
  },

  // bytedance/seed-audio-1-5-text-to-audio (Seed Audio 1.5 Text to Audio,
  // ByteDance): speech, dialogue, sound effects and music billed on actual
  // output length at 0.45 credits/s ($0.00225/s, $0.135/min), billed to 0.01
  // credit; failed tasks are not charged.
  // The public model-pricing feed row
  // ("Seed Audio 1.5, text to audio, output audio"), GET /api/v1/models
  // pricingDesc, GET /api/v1/models/bytedance/seed-audio-1-5-text-to-audio/price
  // and https://kie.ai/seed-audio-1-5?model=bytedance%2Fseed-audio-1-5-text-to-audio
  // (read 2026-12-28; archived in
  // tests/fixtures/kie-pricing-evidence/bytedance-seed-audio-1-5-text-to-audio-2026-12-28.json)
  // agree. Reference voices/image and output_format do not change the rate.
  // The request carries no duration field (output length depends on the
  // generated audio), so callers declare the expected output length as
  // costHints.durationSeconds; omission fails closed. Recorded minimal spoken
  // line ('A narrator says: "Hello."', ~0.49 s MP3 output) billed 0.22 credits
  // ($0.0011; wallet 6571.15 -> 6570.93).
  "bytedance/seed-audio-1-5-text-to-audio": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => hintSeconds(hints),
    select: [],
    rates: { "": 0.00225 },
    source: pricePage(
      "https://kie.ai/seed-audio-1-5?model=bytedance%2Fseed-audio-1-5-text-to-audio",
      "2026-12-28"
    ),
  },

  // Suno music generation on createTask: model "ai-music-api/generate", with
  // the Suno version in input.model. All versions share the same base rate.
  // Each request costs 12 credits ($0.06). input.max_mode true (custom mode
  // only) is the Max Mode row KIE published on 2026-12-14: 24 credits
  // ($0.12). A request that omits the flag stays at the base rate, the same
  // figure as the legacy suno/generate row below.
  "ai-music-api/generate": sunoMaxMode(
    0.06,
    0.12,
    "https://kie.ai/suno-api?model=ai-music-api%2Fgenerate"
  ),

  // Suno Speech on createTask: model "ai-music-api/speech", with optional Suno
  // version in input.model (V6_MINI default, V6, V6_WILD, V6_1, V6_1_WILD) and
  // camelCase customMode switching Simple vs Advanced mode. Flat 12 credits
  // ($0.06) per request across both modes and all five versions (no Max Mode
  // multiplier, no top-up bonus assumed). The public model-pricing feed row
  // ("Suno, Generate Speech", anchor https://kie.ai/suno-api?model=ai-music-api%2Fspeech,
  // which 301-redirects to https://kie.ai/music-api?model=ai-music-api%2Fspeech),
  // GET /api/v1/models pricingDesc and GET /api/v1/models/ai-music-api/speech/price
  // (read 2026-12-28; archived in
  // tests/fixtures/kie-pricing-evidence/suno-speech-2026-12-28.json) all agree.
  // Verified against the 2026-12-28 recorded minimal call (two tracks, 14.4 s
  // and 19.16 s, billed 12 credits = $0.06; wallet 6546.93 -> 6534.93).
  "ai-music-api/speech": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [],
    rates: { "": 0.06 },
    source: pricePage(
      "https://kie.ai/suno-api?model=ai-music-api%2Fspeech",
      "2026-12-28"
    ),
  },

  // Suno: keyed by endpoint, NOT by audio model version. The kie payload's
  // `model` field is V3_5/.../V5_5 (audio version), but pricing is the
  // same across versions and varies per endpoint. Callers pass the
  // synthetic key via EstimateRequest.endpoint (e.g. "suno/generate"), and
  // the upstream payload stays untouched. Flat rates unless noted.
  // Citations (ac-48rps2): these entries cite the 2026-09-11 feed anchors,
  // https://kie.ai/suno-api?model=ai-music-api%2F<tab> deep links the page
  // declares; the bare page for suno/extend and suno/add-vocals-generate,
  // whose feed rows anchor the bare page; and the extend tab for
  // suno/upload-extend, which has no feed row of its own. suno/lyrics and
  // suno/replace-music-section-generate cite the page's generate-lyrics and
  // replace-section tabs instead of their feed anchors, which are
  // docs.kie.ai pages that print no price. They previously cited the
  // kie.ai/market/suno/suno gallery (soft 404). Page read on 2026-09-17:
  // every tab prints the runtime's base rate. On 2026-12-14 KIE added a
  // Max Mode row at double that rate for extend, upload-cover, mashup,
  // replace-section, add-instrumental and add-vocals (and for
  // ai-music-api/generate above). Those six use sunoMaxMode. The rest stay
  // flatGen. suno/upload-extend still has no feed row.
  "suno/generate": flatGen(
    0.06,
    "https://kie.ai/suno-api?model=ai-music-api%2Fgenerate"
  ),
  "suno/extend": sunoMaxMode(0.06, 0.12, "https://kie.ai/suno-api"),
  "suno/upload-cover": sunoMaxMode(
    0.06,
    0.12,
    "https://kie.ai/suno-api?model=ai-music-api%2Fupload-and-cover-audio"
  ),
  "suno/upload-extend": flatGen(
    0.06,
    "https://kie.ai/suno-api?model=ai-music-api%2Fextend"
  ),
  "suno/wav-generate": flatGen(
    0.002,
    "https://kie.ai/suno-api?model=ai-music-api%2Fconvert-to-wav-format"
  ),
  "suno/mp4-generate": flatGen(
    0.01,
    "https://kie.ai/suno-api?model=ai-music-api%2Fcreate-music-video"
  ),
  "suno/lyrics": flatGen(
    0.002,
    "https://kie.ai/suno-api?model=ai-music-api%2Fgenerate-lyrics"
  ),
  "suno/style-generate": flatGen(
    0.002,
    "https://kie.ai/suno-api?model=ai-music-api%2Fboost-music-style"
  ),

  // suno/vocal-removal-generate: 2 rates by `payload.type`.
  // "separate_vocal" → $0.05 (Vocal Separation)
  // "split_stem"     → $0.25 (Multi-Stem Separation; the page qualifies this
  //                    row "without stemName")
  // Schema marks `type` optional; we don't assume a default.
  // UNMAPPABLE: the page publishes a third row on this same separate-vocals
  // endpoint — "Advanced Split", 20 credits ($0.10) — discriminated by a
  // stem-name argument that SunoVocalRemovalRequest does not have (`type` is
  // its only knob). Schema changes are out of scope, so the row is recorded
  // here rather than priced; it needs a schema field before it can key a rate.
  "suno/vocal-removal-generate": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [{ name: "type", pick: (p) => asString(p.type), required: true }],
    rates: { separate_vocal: 0.05, split_stem: 0.25 },
    source: pricePage(
      "https://kie.ai/suno-api?model=ai-music-api%2Fseparate-vocals",
      "2026-08-11"
    ),
  },

  // Suno endpoints added after the first pull. sounds stays flat. The
  // other four gained a Max Mode double on 2026-12-14 (mashup, add-vocals
  // and add-instrumental 24 credits / $0.12; replace-section 10 / $0.05)
  // and cite the same page tabs as before.
  "suno/mashup-generate": sunoMaxMode(
    0.06,
    0.12,
    "https://kie.ai/suno-api?model=ai-music-api%2Fmashup"
  ),
  "suno/replace-music-section-generate": sunoMaxMode(
    0.025,
    0.05,
    "https://kie.ai/suno-api?model=ai-music-api%2Freplace-section"
  ),
  "suno/sounds-generate": flatGen(
    0.0125,
    "https://kie.ai/suno-api?model=ai-music-api%2Fsounds"
  ),
  "suno/add-instrumental-generate": sunoMaxMode(
    0.06,
    0.12,
    "https://kie.ai/suno-api?model=ai-music-api%2Fadd-instrumental"
  ),
  "suno/add-vocals-generate": sunoMaxMode(
    0.06,
    0.12,
    "https://kie.ai/suno-api"
  ),

  // suno/timestamped-lyrics — 0.5 credits ($0.0025) per request, for
  // POST /api/v1/generate/get-timestamped-lyrics. Key follows the existing
  // "suno/<segment>" grammar above.
  "suno/timestamped-lyrics": flatGenPage(
    0.0025,
    "https://kie.ai/suno-api?model=ai-music-api%2FtimeStamped-lyrics"
  ),

  // Suno rows the page publishes at 0 credits. They are entries — not
  // omissions — so an estimate resolves $0 with perUnitUsd 0 instead of
  // failing with "model not found". This flips no gating: kie is
  // provider-wide `prohibitive` in ENDPOINT_COST_POLICIES, so all three
  // dotPaths stay example-gated, `endpoint-cost-tiers.tsv` does not move, and
  // the OTP pay-gate registry keeps gating them.
  //
  // "suno/cover-generate" is POST /api/v1/suno/cover/generate (the cover-image
  // row) — distinct from "suno/upload-cover" above, which is
  // upload-and-cover-audio at $0.06.
  "suno/cover-generate": flatGenPage(
    0,
    "https://kie.ai/suno-api?model=ai-music-api%2Fcover-generate"
  ),
  "suno/persona-generate": flatGenPage(
    0,
    "https://kie.ai/suno-api?model=ai-music-api%2Fgenerate-persona"
  ),
  "suno/midi-generate": flatGenPage(
    0,
    "https://kie.ai/suno-api?model=ai-music-api%2Fgenerate-midi-from-audio"
  ),

  // gemini-omni-video and google/gemini-omni-flash-1-1 bill per second of
  // output by resolution since KIE republished both on 2026-12-09, the shape
  // google/gemini-omni-flash-1-2 already had. The feed rows ("<model>, video,
  // <res>") and the GET /api/v1/models pricingDesc of both ids print 9 / 10 /
  // 22 credits per second at 720p / 1080p / 4k, and Flash 1.1 adds 360p at 4,
  // at $0.005/credit. They replace the per-video duration x resolution rows of
  // the 2026-09-11 pull (63 credits for 4 s at 720p, now 36). Text and image
  // requests bill the selected duration. Video edit (a `video_list` clip)
  // ignores `duration` upstream and bills the input video's length at the
  // same rates, so callers declare that length as costHints.durationSeconds
  // (evidence in
  // tests/fixtures/kie-pricing-evidence/gemini-omni-per-second-2026-12-09.json).
  "gemini-omni-video": geminiOmniPerSecond(
    "gemini-omni-video",
    { "720p": 0.045, "1080p": 0.05, "4k": 0.11 },
    "https://kie.ai/gemini-omni"
  ),
  "google/gemini-omni-flash-1-1": geminiOmniPerSecond(
    "google/gemini-omni-flash-1-1",
    { "360p": 0.02, "720p": 0.045, "1080p": 0.05, "4k": 0.11 },
    "https://kie.ai/gemini-omni-1-1-flash"
  ),

  // google/gemini-omni-flash-1-2 bills per second of output by resolution:
  // the feed rows ("google/gemini-omni-flash-1-2, video, <res>", read
  // 2026-11-12) print 4 / 9 / 10 / 22 credits per second at 360p / 720p /
  // 1080p / 4k, at $0.005/credit, and the models API pricingDesc agrees. Text,
  // image and first/last-frame requests bill the selected duration. Video edit
  // (`video_list`) sends no duration and bills the input video's length at the
  // same rates, so callers declare that length as costHints.durationSeconds.
  // The docs callback example (1.23 credits) is a template, not a bill. A
  // recorded 3 s 360p text-to-video billed 12 credits at submission, the 360p
  // row exactly (task c6c161fdcbe9accdadd137823bf9470c; evidence in
  // tests/fixtures/kie-pricing-evidence/google-gemini-omni-flash-1-2-2026-11-12.json).
  "google/gemini-omni-flash-1-2": tieredVideoPage(
    "resolution",
    { "360p": 0.02, "720p": 0.045, "1080p": 0.05, "4k": 0.11 },
    "https://kie.ai/gemini-omni-1-2-flash",
    "720p",
    "2026-11-12"
  ),

  // google/gemini-omni-flash-1-2-extend (ac-20k2yx) bills only the added
  // seconds (input.duration, 3-10) at the 1.2 rates of the source's
  // resolution, which the output keeps: 4 credits ($0.02) per second at 360p
  // and 9 ($0.045) at 720p; 1080p and 4k sources cannot be extended yet. The
  // 2026-11-19 feed rows ("google/gemini-omni-flash-1-2-extend, video, 360p /
  // 720p") and the models API pricingDesc agree (evidence in
  // tests/fixtures/kie-pricing-evidence/google-gemini-omni-flash-1-2-extend-2026-11-19.json).
  // The request names a source task, not its resolution, so the estimate
  // needs costHints.inputResolution ("360p" or "720p") and fails closed
  // without it.
  "google/gemini-omni-flash-1-2-extend": {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) => {
      if (omniExtendResolution(hints) === undefined) return undefined;
      const added = asObject(p.input)?.duration;
      return typeof added === "number" &&
        Number.isInteger(added) &&
        added >= 3 &&
        added <= 10
        ? added
        : undefined;
    },
    select: [
      {
        name: "resolution",
        required: true,
        pick: (_p, hints) => omniExtendResolution(hints),
      },
    ],
    rates: { "360p": 0.02, "720p": 0.045 },
    warn: (_p, hints) =>
      omniExtendResolution(hints) === undefined
        ? [
            "kie 'google/gemini-omni-flash-1-2-extend': the request names a source task, not its resolution, and the added seconds bill at that resolution; declare costHints.inputResolution (360p or 720p)",
          ]
        : [],
    source: pricePage(
      "https://kie.ai/gemini-omni-1-2-flash?model=google%2Fgemini-omni-flash-1-2-extend",
      "2026-11-19"
    ),
  },

  // The two other OTP pay-gated Gemini Omni routes — `api.v1.omni.audio.create`
  // and `api.v1.omni.character.create` (paid-endpoints.ts) — are INTENTIONALLY
  // unpriced: the 2026-08-06 pull publishes no rate for either (0 of 404 rows;
  // the only omni rows are the gemini-omni-video generation cells above). A
  // guessed rate would be worse than none, so both keep the fail-safe
  // `prohibitive` tier they already had and their estimates fail loudly rather
  // than quoting a number. Pinned negatively in tests/unit/cost-pricing.test.ts.

  // Gemini TTS is the one KIE family billed purely per token. The 2026-08-22
  // catalog publishes exact rows for both ids — $14 per one million
  // audio-output tokens and $0.70 per one million input tokens, identical for
  // the 2.5 Pro and 3.1 Flash models — so the rates are evidence, not
  // inference. What the request does NOT carry is either token count, and KIE
  // publishes no characters-to-tokens conversion, so the counts come from the
  // caller through `costHints.inputTokens` / `costHints.outputTokens`.
  // `computeEstimate` routes these two on `kind` and fails closed with a
  // warning when either count is absent, rather than approximating from the
  // text length (ac-6lg2s0).
  //
  // Both entries cite the 2026-09-11 feed anchors,
  // https://kie.ai/gemini-2.5-pro-preview-tts and
  // https://kie.ai/gemini-3.1-flash-tts (HTTP 200 on 2026-09-16; each page
  // prints the $0.70 / $14.00 per-million-token cells above). The previous
  // kie.ai/gemini-2-5-pro-tts and kie.ai/gemini-3-1-flash-tts slugs were
  // hand-authored in 00c59d6d because the 2026-08-22 rows carried an empty
  // anchor; both answered HTTP 404 on 2026-09-16 (ac-c2n4pa).
  //
  // Evidence rows, tests/fixtures/kie-pricing-evidence/
  // kie-pricing-snapshot-2026-08-22T08-03-40-316Z.json:
  //   "Gemini 2.5 Pro TTS, Text to Speech, Audio Output"  usdPrice 14
  //   "Gemini 2.5 Pro TTS, Text to Speech, Input"         usdPrice 0.7
  //   "Gemini 3.1 Flash TTS, Text to Speech, Audio Output" usdPrice 14
  //   "Gemini 3.1 Flash TTS, Text to Speech, input"        usdPrice 0.7
  // all with creditUnit "per million tokens".
  "google/gemini-2-5-pro-tts": {
    kind: "tokens",
    rate: { input: 0.7, output: 14 },
    source: pricePage(
      "https://kie.ai/gemini-2.5-pro-preview-tts",
      "2026-08-22"
    ),
  },
  "google/gemini-3-1-flash-tts": {
    kind: "tokens",
    rate: { input: 0.7, output: 14 },
    source: pricePage("https://kie.ai/gemini-3.1-flash-tts", "2026-08-22"),
  },
  // Official feed: per million text-input tokens and audio-output tokens.
  "google/gemini-3-8-flash-tts": {
    kind: "tokens",
    rate: { input: 0.35, output: 6.3 },
    source: pricePage("https://kie.ai/gemini-3.8-flash-tts", "2026-10-05"),
  },
  "google/gemini-3-8-flash-lite-tts": {
    kind: "tokens",
    rate: { input: 0.35, output: 4.2 },
    source: pricePage("https://kie.ai/gemini-3.8-flash-lite-tts", "2026-10-05"),
  },

  // Chat models billed per token. Counts come from costHints, the same
  // declared-token path as Gemini TTS. A published cache rate makes that
  // count required: inputTokens is the total, and the cache counts are
  // disjoint subsets. High-tier top-up bonuses (~10%) are not applied.
  //
  // Page-evidence rule (pricing/kie.ts header), read 2026-10-22. Each
  // groupData object has an empty path, so the model id is userPath.
  // pricingDesc USD equals credits × $0.005. Archived in
  // tests/fixtures/kie-pricing-evidence/chat-models-2026-10-22.json.
  // https://kie.ai/gpt-6-1-sol — Input 120 ($0.60), Cached Input 6 ($0.03),
  // Cache Writes 150 ($0.75), Output 600 ($3.00) per million tokens.
  "gpt-6-1-sol": {
    kind: "tokens",
    rate: { input: 0.6, output: 3, cacheRead: 0.03, cacheWrite: 0.75 },
    source: pricePage("https://kie.ai/gpt-6-1-sol", "2026-10-22"),
  },
  // Public pricing feed read 2026-12-13; credits × $0.005 per million.
  // Verbatim feed rows archived in
  // tests/fixtures/kie-pricing-evidence/chat-models-2026-12-13.json.
  // https://kie.ai/gpt-6-3-astra — Input 480 ($2.40), Cached Input 24 ($0.12),
  // Cache Writes 600 ($3.00), Output 2,400 ($12.00) per million tokens.
  "gpt-6-3-astra": {
    kind: "tokens",
    rate: { input: 2.4, output: 12, cacheRead: 0.12, cacheWrite: 3 },
    source: pricePage("https://kie.ai/gpt-6-3-astra", "2026-12-13"),
  },
  // https://kie.ai/claude-haiku-5-5 — Input 12 ($0.06) and Output 60 ($0.30)
  // per million tokens. The card publishes no cache rate.
  "claude-haiku-5-5": {
    kind: "tokens",
    rate: { input: 0.06, output: 0.3 },
    source: pricePage("https://kie.ai/claude-haiku-5-5", "2026-10-22"),
  },

  // Public pricing feed read 2026-11-04; credits × $0.005 per million.
  // Wire IDs and feed rows are archived in chat-models-2026-11-04.json.
  // Bonus top-ups are excluded. Missing cache rates remain unsupported.
  "gpt-6-1-terra": {
    kind: "tokens",
    rate: { input: 0.3, output: 1.5, cacheRead: 0.015, cacheWrite: 0.375 },
    source: pricePage("https://kie.ai/gpt-6-1-terra", "2026-11-04"),
  },
  // Gemini 4 Argon is the permanent exception to "missing cache rates": KIE
  // has published a cached-input rate for it since 2026-11-19 (8 credits,
  // $0.04 per million tokens), but paired cold+warm probes on 2026-11-22
  // (ac-o8ihgj / ac-pillso, tests/fixtures/kie-pricing-evidence/
  // gemini-4-argon-cache-probe-2026-11-22.json; ~5.7k-token static prefix,
  // 3 s gap on both OpenAI-compat and native Gemini endpoints) returned no
  // cached-token count in either wire shape and billed credits_consumed at the
  // full uncached 160 credits/1M ($0.80/1M) input rate (0.92/1.19 and
  // 0.92/0.92 credits; no cache discount). Every input token stays quoted at
  // the $0.80 input rate and a declared cached count still gets no quote.
  // Both keys read this page.
  "gemini-4-argon": {
    kind: "tokens",
    rate: { input: 0.8, output: 4.0 },
    source: pricePage("https://kie.ai/gemini-4-argon", "2026-11-04"),
  },
  "gemini-4-argon-openai": {
    kind: "tokens",
    rate: { input: 0.8, output: 4.0 },
    source: pricePage("https://kie.ai/gemini-4-argon", "2026-11-04"),
  },
  // Public pricing feed read 2026-12-13; credits × $0.005 per million.
  // Verbatim feed rows and live response observation archived in
  // tests/fixtures/kie-pricing-evidence/gemini-4-neon-2026-12-13.json.
  // https://kie.ai/gemini-4-neon — Input 240 ($1.20), Output 1,200 ($6.00),
  // and Cached Input 12 ($0.06) per million tokens. Like gemini-4-argon-openai,
  // the OpenAI-compat response reports no cached-token count in `usage`
  // (`prompt_tokens`, `completion_tokens`, `total_tokens`,
  // `completion_tokens_details.reasoning_tokens` only) and bills uncached
  // input + output at 240/1,200 credits/1M; omit `cacheRead` so declared
  // input/output estimates quote at $1.20/$6.00 (upper bound) and declared
  // cached counts fail closed until paired cache-hit billing is verified.
  "gemini-4-neon-openai": {
    kind: "tokens",
    rate: { input: 1.2, output: 6 },
    source: pricePage("https://kie.ai/gemini-4-neon", "2026-12-13"),
  },
  // Public pricing feed read 2026-12-13; credits × $0.005 per million.
  // https://kie.ai/gemini-4-neon — Input 240 ($1.20), Output 1,200 ($6.00)
  // and Cached Input 12 ($0.06) per million tokens, 60% below Vertex. The
  // native streamGenerateContent route bills like Argon's: a paired cold+warm
  // probe on 2026-12-13 (~6.9k-token static prefix, 3 s apart; ac-hdwswi,
  // tests/fixtures/kie-pricing-evidence/gemini-4-neon-cache-probe-2026-12-13.json)
  // reported no cached-token count and billed both calls 1.67 credits, the
  // full uncached 240 credits/1M input. So cacheRead stays unapplied, and a
  // declared cached count gets no quote. Thinking tokens bill as output: the
  // recording kie/gemini-4-neon-xhigh reports thoughtsTokenCount 16 and
  // states 0.03 credits for 32 input + 19 output tokens.
  "gemini-4-neon": {
    kind: "tokens",
    rate: { input: 1.2, output: 6 },
    source: pricePage("https://kie.ai/gemini-4-neon", "2026-12-13"),
  },
  "gemini-3.1-pro": {
    kind: "tokens",
    rate: { input: 0.5, output: 3.5 },
    source: pricePage("https://kie.ai/gemini-3-1-pro", "2026-11-04"),
  },
  "claude-sonnet-5-5": {
    kind: "tokens",
    rate: { input: 0.8, output: 4.0 },
    source: pricePage("https://kie.ai/claude-sonnet-5-5", "2026-11-04"),
  },
  "claude-opus-5-5": {
    kind: "tokens",
    rate: { input: 1.6, output: 8.0 },
    source: pricePage("https://kie.ai/claude-opus-5-5", "2026-11-04"),
  },
  "gpt-6-luna": {
    kind: "tokens",
    rate: { input: 0.03, output: 0.15, cacheRead: 0.003, cacheWrite: 0.0375 },
    source: pricePage(
      "https://kie.ai/gpt-6-sol-and-luna?model=gpt-6-luna",
      "2026-11-04"
    ),
  },
  "gpt-6-sol": {
    kind: "tokens",
    rate: { input: 0.6, output: 3.0, cacheRead: 0.06, cacheWrite: 0.75 },
    source: pricePage(
      "https://kie.ai/gpt-6-sol-and-luna?model=gpt-6-sol",
      "2026-11-04"
    ),
  },
  "kimi-k3": {
    kind: "tokens",
    rate: { input: 2.4, output: 12.0, cacheRead: 0.24 },
    source: pricePage("https://kie.ai/kimi-k3", "2026-11-04"),
  },
  "deepseek-v4-1-flash": {
    kind: "tokens",
    rate: { input: 0.12, output: 0.475, cacheRead: 0.0025 },
    source: pricePage("https://kie.ai/deepseek-v4-1-Flash", "2026-11-04"),
  },
  "grok-4-7": {
    kind: "tokens",
    rate: { input: 0.8, output: 2.4, cacheRead: 0.2 },
    source: pricePage("https://kie.ai/grok-4-7", "2026-11-04"),
  },
  "gpt-6-astra": {
    kind: "tokens",
    rate: { input: 2.8, output: 14.0, cacheRead: 0.28, cacheWrite: 3.5 },
    source: pricePage("https://kie.ai/gpt-6-astra", "2026-11-04"),
  },
  "gemini-3-8-flash": {
    kind: "tokens",
    rate: { input: 0.225, output: 1.125 },
    source: pricePage("https://kie.ai/gemini-3-8-flash", "2026-11-04"),
  },
  "gemini-3-8-flash-openai": {
    kind: "tokens",
    rate: { input: 0.225, output: 1.125 },
    source: pricePage("https://kie.ai/gemini-3-8-flash", "2026-11-04"),
  },
  "gemini-3-7-flash": {
    kind: "tokens",
    rate: { input: 0.225, output: 1.125 },
    source: pricePage("https://kie.ai/gemini-3-7-flash", "2026-11-04"),
  },
  "gemini-3-7-flash-openai": {
    kind: "tokens",
    rate: { input: 0.225, output: 1.125 },
    source: pricePage("https://kie.ai/gemini-3-7-flash", "2026-11-04"),
  },
  "grok-4-6": {
    kind: "tokens",
    rate: { input: 0.8, output: 2.4, cacheRead: 0.2 },
    source: pricePage("https://kie.ai/grok-4-6", "2026-11-04"),
  },
  "claude-opus-5": {
    kind: "tokens",
    rate: { input: 2.0, output: 10.0 },
    source: pricePage("https://kie.ai/claude-opus-5", "2026-11-04"),
  },
  "gemini-3-6-flash": {
    kind: "tokens",
    rate: { input: 0.225, output: 1.125 },
    source: pricePage("https://kie.ai/gemini-3-6-flash", "2026-11-04"),
  },
  "gemini-3-6-flash-openai": {
    kind: "tokens",
    rate: { input: 0.225, output: 1.125 },
    source: pricePage("https://kie.ai/gemini-3-6-flash", "2026-11-04"),
  },
  "gpt-5-6-terra": {
    kind: "tokens",
    rate: { input: 0.56, output: 3.36, cacheRead: 0.056, cacheWrite: 0.7 },
    source: pricePage(
      "https://kie.ai/gpt-5-6?model=gpt-5-6-terra",
      "2026-11-04"
    ),
  },
  "gpt-5-6-sol": {
    kind: "tokens",
    rate: { input: 1.4, output: 8.4, cacheRead: 0.14, cacheWrite: 1.75 },
    source: pricePage("https://kie.ai/gpt-5-6?model=gpt-5-6-sol", "2026-11-04"),
  },
  // gpt-5-6-luna: 20 / 120 / 2 / 25 credits per million tokens for input,
  // output, cached input and cache writes since the 2026-12-08 feed
  // (tests/fixtures/kie-pricing-evidence/chat-models-2026-12-08.json). KIE's
  // list price is unchanged; its discount fell from 72% to 50%, up from
  // 11.2 / 67.2 / 1.12 / 14 credits on 2026-11-04 (ac-6l0ej0).
  "gpt-5-6-luna": {
    kind: "tokens",
    rate: { input: 0.1, output: 0.6, cacheRead: 0.01, cacheWrite: 0.125 },
    source: pricePage(
      "https://kie.ai/gpt-5-6?model=gpt-5-6-luna",
      "2026-12-08"
    ),
  },
  "grok-4-5": {
    kind: "tokens",
    rate: { input: 0.8, output: 2.4, cacheRead: 0.12 },
    source: pricePage("https://kie.ai/grok-4-5", "2026-11-04"),
  },
  "claude-sonnet-5": {
    kind: "tokens",
    rate: { input: 0.85, output: 4.275 },
    source: pricePage("https://kie.ai/claude-sonnet-5", "2026-11-04"),
  },
  "claude-fable-5": {
    kind: "tokens",
    rate: { input: 4.0, output: 20.0 },
    source: pricePage("https://kie.ai/claude-fable-5", "2026-11-04"),
  },
  "claude-opus-4-8": {
    kind: "tokens",
    rate: { input: 2.0, output: 10.0 },
    source: pricePage("https://kie.ai/claude-opus-4.8", "2026-11-04"),
  },
  "claude-opus-4-7": {
    kind: "tokens",
    rate: { input: 1.425, output: 7.15 },
    source: pricePage("https://kie.ai/claude-opus-4-7", "2026-11-04"),
  },
  "gpt-5-5": {
    kind: "tokens",
    rate: { input: 1.4, output: 8.4, cacheRead: 0.14 },
    source: pricePage("https://kie.ai/gpt-5-5", "2026-11-04"),
  },
  "gpt-5.5": {
    kind: "tokens",
    rate: { input: 1.4, output: 8.4, cacheRead: 0.14 },
    source: pricePage("https://kie.ai/gpt-5-5", "2026-11-04"),
  },
  "claude-haiku-4-5": {
    kind: "tokens",
    rate: { input: 0.275, output: 1.425 },
    source: pricePage("https://kie.ai/claude-haiku-4-5", "2026-11-04"),
  },
  "claude-opus-4-6": {
    kind: "tokens",
    rate: { input: 1.425, output: 7.15 },
    source: pricePage("https://kie.ai/claude-opus-4-6", "2026-11-04"),
  },
  "claude-sonnet-4-6": {
    kind: "tokens",
    rate: { input: 0.85, output: 4.275 },
    source: pricePage("https://kie.ai/claude-sonnet-4-6", "2026-11-04"),
  },
  "claude-sonnet-4-5": {
    kind: "tokens",
    rate: { input: 0.85, output: 4.275 },
    source: pricePage("https://kie.ai/claude-sonnet-4-5", "2026-11-04"),
  },
  "claude-opus-4-5": {
    kind: "tokens",
    rate: { input: 1.425, output: 7.15 },
    source: pricePage("https://kie.ai/claude-opus-4-5", "2026-11-04"),
  },
  "gpt-5-2": {
    kind: "tokens",
    rate: { input: 0.4375, output: 3.5 },
    source: pricePage("https://kie.ai/gpt-5-2", "2026-11-04"),
  },
  "gemini-3-pro": {
    kind: "tokens",
    rate: { input: 0.5, output: 3.5 },
    source: pricePage("https://kie.ai/gemini-3-pro", "2026-11-04"),
  },
};
