import type { CostHints } from "../types";
import type { ModelPricing, PerUnitPricing } from "./types";
import { asNumber, asString } from "./helpers";

// Google Flow (via the useapi.net proxy) does not bill in USD. It bills in
// Google Flow credits drawn from the Google AI subscription attached to the
// account, so a USD estimate is credits x the plan's credit value.
//
// Credit costs per generation come from the upstream endpoint docs:
//   Veo 3.1 Lite                 non-Ultra 10 / Ultra 5
//   Veo 3.1 Lite Lower Priority  0 (Google AI Ultra $199 only)
//   Omni 1.2 Flash, 720p         3-10s: 3 cr/s (9..30), 11-15s: +6 cr/s (36..60)
//   Omni 1.2 Flash, 360p         3-10s: 1 cr/s (3..10), 11-15s: +2 cr/s (12..20)
//   Omni 1.2 Flash + V2V         same as generation of the edited slice length
// The Omni 1.2 Flash figures are from the 2026-11-22 read of the endpoint page
// and confirmed against the live GET /accounts/{email} videoModels catalog
// (macaron_cookie_*).
//
// Google retired Veo 3.1 Fast, Veo 3.1 Quality and Omni 1.1 Flash in Flow on
// 2026-12-05. useapi.net still takes the three ids and runs each on a live
// model, which then bills its own credits (endpoint page "Retired models" and
// changelog of 2026-12-07, read 2026-12-09):
//   veo-3.1-fast     runs as veo-3.1-lite: non-Ultra 10 / Ultra 5 (was 20 / 10)
//   veo-3.1-quality  runs as omni-flash-1.2 at 720p; its schema takes 8 s
//                    only, so 24 credits on every plan (was 100)
//   omni-flash       runs as omni-flash-1.2 at the same length and resolution:
//                    720p 4s 12 / 6s 18 / 8s 24 / 10s 30 (was 7/10/12/15),
//                    360p 4s 4 / 6s 6 / 8s 8 / 10s 10 (was 4/5/6/7), and an
//                    edit bills its slice like omni-flash-1.2 (was a flat 20
//                    at 720p and 10 at 360p)
//
// Image generation draws no credits on any plan. The Google Flow overview
// lists Nano Banana Pro, Nano Banana 2.1 and Nano Banana 2 Lite as
// "included" on Flow Pro and Flow Ultra, and image generation works even on
// a free account (read 2026-10-17):
//   nano-banana-2-lite (default), nano-banana-2 (Nano Banana 2.1),
//   nano-banana-pro, and the deprecated aliases nano-banana
//   (-> nano-banana-2) and imagen-4 (-> nano-banana-2-lite)    0
// Nano Banana 3 joined POST /images on 2026-12-08; the endpoint page says both
// of its sizes, 1k and 2k, cost no Google Flow credits (read 2026-12-09):
//   nano-banana-3                                               0
//
// Four Google AI plan tiers set the credit -> USD value. The overview's tier
// table (https://useapi.net/docs/api-google-flow-v1) and Google's own credits
// page (https://support.google.com/flow/answer/16526234), both read
// 2026-10-17, give the price and the monthly allowance. Plus was re-read on
// 2026-12-08: Google cut it from $7.99 to $4.99 a month (the overview, dated
// 2026-12-06), still for 200 credits, so its value fell from $0.04:
//   plus      Google AI Plus,       $4.99/mo   for    200 credits => $0.025 / credit
//   pro       Google AI Pro,        $19.99/mo  for  1,000 credits => $0.02  / credit
//   ultra-99  Google AI Ultra $99,  $99.99/mo  for 10,000 credits => $0.01  / credit
//   ultra     Google AI Ultra $199, $199.99/mo for 25,000 credits => $0.008 / credit
// Each value is the quotient rounded up to the overview's "~cost / credit"
// figure (0.02495, 0.01999, 0.009999 and 0.0079996 exactly), so the rounding
// only ever over-estimates. Google prices Pro at $9.99/mo for the first six
// months; the list price is the basis. Google calls the two Ultra plans
// "Ultra $100" and "Ultra $200"; `ultra` keeps meaning the $199 plan, as it
// did when it was the only Ultra tier.
//
// The credit *costs* also differ by tier, but only where upstream documents a
// halved Ultra cost: Veo Lite 10 -> 5 on both Ultra plans, which veo-3.1-fast
// now takes too. Every Omni cost, veo-3.1-quality's included, is the same on
// every plan, so for those only the credit *value* changes.
// veo-3.1-lite-low-priority runs only on Ultra $199, for zero credits; every
// other plan is refused upstream before any credit is drawn, so it is $0 on
// every plan. The image models are zero-credit on every plan too. Those are
// the models where the four tiers are not strictly ordered
// plus > pro > ultra-99 > ultra.
//
// | Model                       | Plus x $0.025 | Pro x $0.02 | Ultra $99 x $0.01 | Ultra $199 x $0.008 |
// | --------------------------- | ------------- | ----------- | ----------------- | ------------------- |
// | veo-3.1-quality (retired)   | 24   $0.60    | 24   $0.48  | 24   $0.24        | 24   $0.192         |
// | veo-3.1-fast (retired)      | 10   $0.25    | 10   $0.20  | 5    $0.05        | 5    $0.04          |
// | veo-3.1-lite                | 10   $0.25    | 10   $0.20  | 5    $0.05        | 5    $0.04          |
// | veo-3.1-lite-low-priority   | 0    $0.00    | 0    $0.00  | 0    $0.00        | 0    $0.00          |
// | omni-flash 720p 4/6/8/10s   | 12/18/24/30 credits on every plan (retired; Omni 1.2 Flash credits)    |
// | omni-flash 360p 4/6/8/10s   | 4/6/8/10 credits on every plan (retired; Omni 1.2 Flash credits)       |
// | omni-flash(-1.2) V2V edit   | the slice's seconds at the Omni 1.2 Flash rate; 15 s bound unknown     |
// | each image model, /image    | 0    $0.00   | 0    $0.00  | 0    $0.00        | 0    $0.00          |
//
// The tier is a COST-ONLY selector read from costHints.googleFlowPlan; it is
// never in the request payload, never merged into it, and never signed.
// Omitted => "pro", the default since the selector was added (byte-for-byte
// the pre-selector output); a Plus account must pass "plus", since Pro
// under-estimates it by a fifth. An unrecognized value => "plus", the highest
// credit value, so a tier the estimator cannot read is never under-charged,
// and it warns, naming the value.
const PLANS = {
  plus: { creditUsd: 0.025, ultraCredits: false },
  pro: { creditUsd: 0.02, ultraCredits: false },
  "ultra-99": { creditUsd: 0.01, ultraCredits: true },
  ultra: { creditUsd: 0.008, ultraCredits: true },
} as const;
type Plan = keyof typeof PLANS;
const PLAN_NAMES = Object.keys(PLANS) as Plan[];

const isKnownPlan = (value: unknown): value is Plan =>
  typeof value === "string" && Object.hasOwn(PLANS, value);

// Per-plan USD for one generation (or image). `nonUltra` / `ultra` are the
// credit costs upstream publishes for non-Ultra and Ultra plans; a cost that
// is the same on every plan passes the same number twice. `variant` prefixes
// each plan key ("duration-8|plus"); a flat entry has none ("plus").
const planRates = (
  { nonUltra, ultra }: { nonUltra: number; ultra: number },
  variant?: string
): Record<string, number> =>
  Object.fromEntries(
    PLAN_NAMES.map((plan) => {
      const { creditUsd, ultraCredits } = PLANS[plan];
      const credits = ultraCredits ? ultra : nonUltra;
      return [variant ? `${variant}|${plan}` : plan, credits * creditUsd];
    })
  );

// omni-flash credits are the same on every plan.
const everyPlan = (variant: string, credits: number): Record<string, number> =>
  planRates({ nonUltra: credits, ultra: credits }, variant);

const source = {
  url: "https://useapi.net/docs/api-google-flow-v1/post-google-flow-videos",
  // First googleflow rates land after the global PRICING_AS_OF of 2026-04-30,
  // so they carry their own stamp (OQ-7: per-entry `source.asOf` is the
  // existing mechanism for this; PRICING_AS_OF stays global). The plan tier
  // changes the credit basis, not the rate's provenance date or URL.
  asOf: "2026-07-20",
};

// The three ids Google retired on 2026-12-05 were re-priced to the models
// they now run, from the 2026-12-09 read of the endpoint page's "Retired models"
// table and the useapi.net changelog entry of 2026-12-07.
const retiredSource = {
  url: "https://useapi.net/docs/api-google-flow-v1/post-google-flow-videos",
  asOf: "2026-12-09",
};

// Omni 1.2 Flash credit schedule read 2026-11-22 from the endpoint page and
// confirmed against the live Google Flow account videoModels catalog.
const omniFlash12Source = {
  url: "https://useapi.net/docs/api-google-flow-v1/post-google-flow-videos",
  asOf: "2026-11-22",
};

// The image rates' provenance: the overview's pricing table, which is where
// the "included" entries are published, read when the image entries landed.
const imageSource = {
  url: "https://useapi.net/docs/api-google-flow-v1",
  asOf: "2026-10-17",
};

// Nano Banana 3's zero rate comes from the POST /images page itself (dated
// 2026-12-08): "Both sizes cost no Google Flow credits."
const nanoBanana3Source = {
  url: "https://useapi.net/docs/api-google-flow-v1/post-google-flow-images",
  asOf: "2026-12-09",
};

// `count` is the number of video variations to generate (1-4, default 1);
// each variation is a separate generation and draws its own credits.
const generations = (p: Record<string, unknown>): number =>
  asNumber(p.count) ?? 1;

// `count` is the number of image variations to generate (1-4); POST /images
// defaults it to 4, unlike POST /videos.
const images = (p: Record<string, unknown>): number => asNumber(p.count) ?? 4;

// Cost-only plan-tier selector. Reads ONLY costHints.googleFlowPlan and always
// returns a known plan key, so the variant lookup never misses (and the
// estimate is never the zero-USD "no rate for variant" path). Omitted
// normalizes to "pro", the compatible default; an unrecognized value
// normalizes to "plus", the highest credit value, and planWarn names it.
const planPick = (
  _payload: Record<string, unknown>,
  hints?: CostHints
): Plan => {
  const plan = hints?.googleFlowPlan;
  if (plan === undefined) return "pro";
  return isKnownPlan(plan) ? plan : "plus";
};

// Warn — without changing the price — when the caller passes a tier that is
// not a known plan. planPick has already fallen back to the Plus basis; this
// only surfaces that fallback and names the bad value (REQ-005). Empty for
// the four known plans and for omitted, so default parity (REQ-001) still
// sees warnings: [].
const planWarn = (
  _payload: Record<string, unknown>,
  hints?: CostHints
): string[] => {
  const plan = hints?.googleFlowPlan;
  return plan !== undefined && !isKnownPlan(plan)
    ? [`googleflow: unknown plan tier '${plan}', using Plus basis`]
    : [];
};

// Flat per-generation rate — the Veo tiers charge the same credits regardless
// of duration, but both the credit *value* and (for Lite/Fast) the credit
// *cost* depend on the plan tier. `nonUltra` / `ultra` are the credit costs;
// the `plan` selector picks among the four resolved USD rates.
const flatVideo = (
  credits: {
    nonUltra: number;
    ultra: number;
  },
  rateSource: PerUnitPricing["source"] = source
): PerUnitPricing => ({
  kind: "perUnit",
  unit: "generations",
  units: generations,
  select: [{ name: "plan", pick: planPick }],
  rates: planRates(credits),
  warn: planWarn,
  source: rateSource,
});

// Per-image rate on the same plan tiers as video. Every Flow image model is
// included in every plan, so each plan's rate is an explicit 0, a real $0
// estimate rather than a missing rate.
const flatImage = (
  credits: {
    nonUltra: number;
    ultra: number;
  },
  rateSource: PerUnitPricing["source"] = imageSource
): PerUnitPricing => ({
  kind: "perUnit",
  unit: "images",
  units: images,
  select: [{ name: "plan", pick: planPick }],
  rates: planRates(credits),
  warn: planWarn,
  source: rateSource,
});

// `resolution` is omni-flash only: 720p (the default) or 360p, which roughly
// halves the credits on omni-flash and cuts them to a third on omni-flash-1.2.
// 720p stays out of the variant key, so the default keys read as they always
// have. Any other value lands on a key with no rate and the estimate fails
// closed, as upstream rejects the request.
const omniFlashResolution = (
  p: Record<string, unknown>
): string | undefined => {
  const resolution = asString(p.resolution);
  return resolution === "720p" ? undefined : resolution;
};

// Omni 1.2 Flash supports whole seconds 3..15 at 3 cr/s (720p) or 1 cr/s (360p)
// for the first 10 s, and twice that per second past 10 s.
const OMNI_12_DURATIONS = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
] as const;

const omni12Credits = (
  seconds: number,
  resolution: "360p" | "720p"
): number => {
  const base = resolution === "360p" ? 1 : 3;
  return seconds <= 10 ? seconds * base : (10 + (seconds - 10) * 2) * base;
};

const omni12Rates = (): Record<string, number> => {
  const rates: Record<string, number> = {};
  for (const seconds of OMNI_12_DURATIONS) {
    Object.assign(
      rates,
      everyPlan(`duration-${seconds}`, omni12Credits(seconds, "720p")),
      everyPlan(`duration-${seconds}|360p`, omni12Credits(seconds, "360p"))
    );
  }
  return { ...rates, ...omniEditRates() };
};

// A video edit (referenceVideo_1) on omni-flash-1.2, and on omni-flash, which
// runs as omni-flash-1.2 since 2026-12-05, takes no duration: it re-renders a
// slice of the source on a 24 fps timeline of at most 360 frames (15 s) and
// bills the same credits as a generation of the slice's length, the same per
// second rate below 3 s ("at 360p that is 1 credit a second of the slice").
// The slice comes from startFrameIndex_1 / endFrameIndex_1; without
// endFrameIndex_1 it runs to the end of the source, so the caller declares it
// as costHints.durationSeconds or the source length as
// costHints.inputDurationSeconds. With none of the three the estimate quotes
// the longest edit from the start frame (15 s from frame 0), an upper bound,
// and omniEditWarn says so. On omni-flash-1.2 a request upstream refuses (an
// explicit duration, a frame index out of range or out of order, a start past
// the declared source) is "invalid" and fails closed. On omni-flash every
// edit had a quote while it was a flat price, and keeps one: the duration is
// ignored, as the flat price ignored it, and an unusable slice quotes the
// 15 s upper bound with a warning that names the slice.
const OMNI_EDIT_FRAMES = 360;
const OMNI_EDIT_FPS = 24;
const OMNI_EDIT_SECONDS = OMNI_EDIT_FRAMES / OMNI_EDIT_FPS;

type OmniEditSlice =
  | { seconds: number; bound: boolean; outOfRange?: true }
  | { invalid: "duration" | "slice" };

type OmniModel = "omni-flash" | "omni-flash-1.2";

const omniEditSlice = (
  model: OmniModel,
  p: Record<string, unknown>,
  hints?: CostHints
): OmniEditSlice => {
  const slice = readOmniEditSlice(model, p, hints);
  return model === "omni-flash" && "invalid" in slice
    ? { seconds: OMNI_EDIT_SECONDS, bound: true, outOfRange: true }
    : slice;
};

const readOmniEditSlice = (
  model: OmniModel,
  p: Record<string, unknown>,
  hints?: CostHints
): OmniEditSlice => {
  if (model === "omni-flash-1.2" && p.duration !== undefined) {
    return { invalid: "duration" };
  }
  const rawStart =
    p.startFrameIndex_1 === undefined ? 0 : asNumber(p.startFrameIndex_1);
  if (
    rawStart === undefined ||
    !Number.isInteger(rawStart) ||
    rawStart < 0 ||
    rawStart >= OMNI_EDIT_FRAMES
  ) {
    return { invalid: "slice" };
  }
  if (p.endFrameIndex_1 !== undefined) {
    const rawEnd = asNumber(p.endFrameIndex_1);
    if (
      rawEnd === undefined ||
      !Number.isInteger(rawEnd) ||
      rawEnd < 1 ||
      rawEnd > OMNI_EDIT_FRAMES ||
      rawEnd <= rawStart
    ) {
      return { invalid: "slice" };
    }
    return {
      seconds: Math.ceil((rawEnd - rawStart) / OMNI_EDIT_FPS),
      bound: false,
    };
  }
  const declared = hints?.durationSeconds;
  if (
    typeof declared === "number" &&
    Number.isFinite(declared) &&
    declared > 0
  ) {
    return { seconds: Math.ceil(declared), bound: false };
  }
  const inputSeconds = hints?.inputDurationSeconds;
  if (
    typeof inputSeconds === "number" &&
    Number.isFinite(inputSeconds) &&
    inputSeconds > 0
  ) {
    const slice =
      Math.min(OMNI_EDIT_SECONDS, inputSeconds) - rawStart / OMNI_EDIT_FPS;
    return slice > 0
      ? { seconds: Math.ceil(slice), bound: false }
      : { invalid: "slice" };
  }
  return {
    seconds: Math.ceil((OMNI_EDIT_FRAMES - rawStart) / OMNI_EDIT_FPS),
    bound: true,
  };
};

const omniEditRates = (): Record<string, number> => {
  const rates: Record<string, number> = {};
  for (let seconds = 1; seconds <= OMNI_EDIT_SECONDS; seconds++) {
    Object.assign(
      rates,
      everyPlan(`edit-${seconds}`, omni12Credits(seconds, "720p")),
      everyPlan(`edit-${seconds}|360p`, omni12Credits(seconds, "360p"))
    );
  }
  return rates;
};

// Edits key on `edit-<seconds>`, apart from the generation `duration-<n>`
// keys, so a 1 or 2 s slice is priced without pricing a 1 or 2 s generation,
// which upstream refuses.
const omniEditVariant = (
  model: OmniModel,
  p: Record<string, unknown>,
  hints?: CostHints
): string => {
  const slice = omniEditSlice(model, p, hints);
  return "invalid" in slice ? "edit-invalid" : `edit-${slice.seconds}`;
};

const omniUnits =
  (model: OmniModel) =>
  (p: Record<string, unknown>, hints?: CostHints): number | undefined =>
    asString(p.referenceVideo_1) && "invalid" in omniEditSlice(model, p, hints)
      ? undefined
      : generations(p);

const omniEditWarn =
  (model: OmniModel) =>
  (p: Record<string, unknown>, hints?: CostHints): string[] => {
    const warnings: string[] = [];
    if (asString(p.referenceVideo_1)) {
      const slice = omniEditSlice(model, p, hints);
      const outOfRange = `googleflow '${model}': V2V edit slice is out of range: startFrameIndex_1 0-359, endFrameIndex_1 1-360 and after startFrameIndex_1, within the source's length`;
      if ("invalid" in slice) {
        warnings.push(
          slice.invalid === "duration"
            ? `googleflow '${model}': V2V edit (referenceVideo_1) does not accept an explicit duration`
            : outOfRange
        );
      } else if (slice.outOfRange) {
        warnings.push(
          `${outOfRange}; this estimate quotes the longest edit (${slice.seconds} s), an upper bound`
        );
      } else if (slice.bound) {
        warnings.push(
          `googleflow '${model}': V2V edit bills the edited slice's seconds; without endFrameIndex_1, costHints.durationSeconds or costHints.inputDurationSeconds this estimate quotes the longest edit (${slice.seconds} s), an upper bound`
        );
      }
    }
    warnings.push(...planWarn(p, hints));
    return warnings;
  };

const omniFlash12Variant = (
  p: Record<string, unknown>,
  hints?: CostHints
): string => {
  if (asString(p.referenceVideo_1)) {
    return omniEditVariant("omni-flash-1.2", p, hints);
  }
  const raw = p.duration === undefined ? 8 : asNumber(p.duration);
  if (raw === undefined) return `duration-${String(p.duration)}`;
  if (asString(p.startImage) && asString(p.endImage) && raw > 10) {
    return `i2v-fl-duration-${raw}`;
  }
  return `duration-${raw}`;
};

// omni-flash (Omni 1.1 Flash, retired 2026-12-05) runs as omni-flash-1.2 at
// the same length and resolution, so it takes the Omni 1.2 Flash credits.
// Its duration grid stays 4/6/8/10 (default 8): the endpoint page lists no
// other length for the retired id.
const OMNI_FLASH_DURATIONS = [4, 6, 8, 10] as const;

const omniFlashVariant = (
  p: Record<string, unknown>,
  hints?: CostHints
): string =>
  asString(p.referenceVideo_1)
    ? omniEditVariant("omni-flash", p, hints)
    : `duration-${asNumber(p.duration) ?? 8}`;

const omniFlashRates = (): Record<string, number> => {
  const rates: Record<string, number> = {};
  for (const seconds of OMNI_FLASH_DURATIONS) {
    Object.assign(
      rates,
      everyPlan(`duration-${seconds}`, omni12Credits(seconds, "720p")),
      everyPlan(`duration-${seconds}|360p`, omni12Credits(seconds, "360p"))
    );
  }
  return { ...rates, ...omniEditRates() };
};

// POST /videos/extend. Omni 1.2 Flash is the default and the only model that
// extends since Google removed the Veo models from Flow's Extend on
// 2026-11-18. It adds 3 to 10 whole seconds (default 8) and bills them like an
// Omni 1.2 Flash generation of the added length, the same on every plan: 3
// credits a second at 720p and 1 at 360p. Re-read 2026-12-08 from the endpoint
// page (updated 2026-12-06) and Google's credits page, and confirmed against
// the live GET /accounts/{email} videoModels catalog
// (macaron_cookie_extend_{3..10}s at 9..30 credits and ..._360p at 3..10; no
// Veo extension model is listed).
const EXTEND_MODEL = "omni-flash-1.2";
const EXTEND_DURATIONS = [3, 4, 5, 6, 7, 8, 9, 10] as const;

const extendModelOk = (p: Record<string, unknown>): boolean =>
  p.model === undefined || p.model === EXTEND_MODEL;

const extendSeconds = (p: Record<string, unknown>): number | undefined => {
  const raw = p.duration === undefined ? 8 : p.duration;
  return typeof raw === "number" &&
    Number.isInteger(raw) &&
    raw >= 3 &&
    raw <= 10
    ? raw
    : undefined;
};

const isExtendResolution = (value: unknown): value is "360p" | "720p" =>
  value === "360p" || value === "720p";

// `resolution` defaults to the source video's, which the request does not
// carry. The payload wins; then costHints.inputResolution; with neither the
// estimate quotes 720p, the higher of the only two extend rates, so it is an
// upper bound and extendWarn says so. A payload value upstream does not
// offer is "invalid" and fails closed.
const extendResolution = (
  p: Record<string, unknown>,
  hints?: CostHints
): "360p" | "720p" | "invalid" | undefined => {
  if (p.resolution !== undefined) {
    return isExtendResolution(p.resolution) ? p.resolution : "invalid";
  }
  return isExtendResolution(hints?.inputResolution)
    ? hints.inputResolution
    : undefined;
};

const extendUnits = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined =>
  extendModelOk(p) &&
  extendSeconds(p) !== undefined &&
  extendResolution(p, hints) !== "invalid"
    ? generations(p)
    : undefined;

const extendRates = (): Record<string, number> => {
  const rates: Record<string, number> = {};
  for (const seconds of EXTEND_DURATIONS) {
    Object.assign(
      rates,
      everyPlan(`duration-${seconds}`, omni12Credits(seconds, "720p")),
      everyPlan(`duration-${seconds}|360p`, omni12Credits(seconds, "360p"))
    );
  }
  return rates;
};

const extendWarn = (
  p: Record<string, unknown>,
  hints?: CostHints
): string[] => {
  if (!extendModelOk(p)) {
    return [
      `googleflow 'videos/extend': model '${String(p.model)}' does not extend videos; Omni 1.2 Flash (omni-flash-1.2, the default) is the only extend model since Google removed Veo extend on 2026-11-18`,
    ];
  }
  if (extendSeconds(p) === undefined) {
    return [
      "googleflow 'videos/extend': duration is the seconds to add, a whole number from 3 to 10 (default 8)",
    ];
  }
  const resolution = extendResolution(p, hints);
  if (resolution === "invalid") {
    return ["googleflow 'videos/extend': resolution must be 360p or 720p"];
  }
  const warnings: string[] = [];
  if (resolution === undefined) {
    warnings.push(
      "googleflow 'videos/extend': resolution defaults to the source video's, which the request does not carry; without costHints.inputResolution (360p or 720p) this estimate assumes 720p, the upper bound"
    );
  }
  warnings.push(...planWarn(p, hints));
  return warnings;
};

// POST /videos/upscale. 720p and 1080p (default) are free for videos up to 10 s
// on paid plans, then 1 credit per second above 10 (max 15 s = 5 credits). 4K
// (Ultra $99 / Ultra $199 only) is 50 credits up to 10 s, then 5 credits per
// second above 10 (max 15 s = 75 credits). Google refuses videos longer than
// 15 s with HTTP 400 before solving a captcha. Because the request carries no
// duration, source length is read from costHints.inputDurationSeconds; without
// a valid hint, the estimate quotes the 15 s upper bound and warns. Re-read
// 2026-12-09 from the endpoint page (updated 2026-12-06).
const UPSCALE_FREE_SECONDS = 10;
const UPSCALE_MAX_SECONDS = 15;

const upscaleInputDuration = (hints?: CostHints): number | undefined => {
  const d = hints?.inputDurationSeconds;
  return typeof d === "number" && Number.isFinite(d) && d > 0 ? d : undefined;
};

const upscaleUnits = (
  _p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const d = upscaleInputDuration(hints);
  return d !== undefined && d > UPSCALE_MAX_SECONDS ? undefined : 1;
};

const upscaleExtra = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const planName = hints?.googleFlowPlan ?? "pro";
  if (!isKnownPlan(planName)) return undefined;
  const d = upscaleInputDuration(hints);
  if (d !== undefined && d > UPSCALE_MAX_SECONDS) return undefined;
  const extraSeconds =
    d === undefined
      ? UPSCALE_MAX_SECONDS - UPSCALE_FREE_SECONDS
      : d > UPSCALE_FREE_SECONDS
        ? Math.ceil(d - UPSCALE_FREE_SECONDS)
        : 0;
  if (extraSeconds === 0) return 0;
  const resolution = asString(p.resolution) ?? "1080p";
  const creditsPerSecond = resolution === "4K" ? 5 : 1;
  return extraSeconds * creditsPerSecond * PLANS[planName].creditUsd;
};

const upscaleWarn = (
  p: Record<string, unknown>,
  hints?: CostHints
): string[] => {
  const d = upscaleInputDuration(hints);
  if (d !== undefined && d > UPSCALE_MAX_SECONDS) {
    return [
      `googleflow 'videos/upscale': Google upscales videos of up to ${UPSCALE_MAX_SECONDS} seconds (costHints.inputDurationSeconds was ${d})`,
    ];
  }
  const warnings: string[] = [];
  if (d === undefined) {
    warnings.push(
      "googleflow 'videos/upscale': credits past 10 s depend on source length (up to 15 s); without costHints.inputDurationSeconds this estimate quotes the 15 s upper bound"
    );
  }
  warnings.push(...planWarn(p, hints));
  return warnings;
};

export const googleflow: Record<string, ModelPricing> = {
  "videos/extend": {
    kind: "perUnit",
    unit: "generations",
    units: extendUnits,
    // Selector order matches the Omni entries: [variant, resolution, plan],
    // e.g. "duration-8|pro" at 720p or "duration-3|360p|ultra".
    select: [
      { name: "variant", pick: (p) => `duration-${extendSeconds(p)}` },
      {
        name: "resolution",
        pick: (p, hints) =>
          extendResolution(p, hints) === "360p" ? "360p" : undefined,
      },
      { name: "plan", pick: planPick },
    ],
    rates: extendRates(),
    warn: extendWarn,
    source: {
      url: "https://useapi.net/docs/api-google-flow-v1/post-google-flow-videos-extend",
      asOf: "2026-12-08",
    },
  },
  "videos/upscale": {
    kind: "perUnit",
    unit: "generations",
    units: upscaleUnits,
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "1080p" },
      { name: "plan", pick: (_p, hints) => hints?.googleFlowPlan ?? "pro" },
    ],
    rates: {
      ...everyPlan("720p", 0),
      ...everyPlan("1080p", 0),
      "4K|ultra": 50 * PLANS.ultra.creditUsd,
      "4K|ultra-99": 50 * PLANS["ultra-99"].creditUsd,
    },
    extra: upscaleExtra,
    warn: upscaleWarn,
    source: {
      url: "https://useapi.net/docs/api-google-flow-v1/post-google-flow-videos-upscale",
      asOf: "2026-12-09",
    },
  },
  // Retired 2026-12-05: runs as omni-flash-1.2 at 720p. Its schema takes 8 s
  // only, so it bills an 8 s Omni 1.2 Flash generation, 24 credits.
  "veo-3.1-quality": flatVideo({ nonUltra: 24, ultra: 24 }, retiredSource),
  // Retired 2026-12-05: runs as veo-3.1-lite, at the Lite credits.
  "veo-3.1-fast": flatVideo({ nonUltra: 10, ultra: 5 }, retiredSource),
  // The default when model is omitted (estimateEndpoint prices that case).
  "veo-3.1-lite": flatVideo({ nonUltra: 10, ultra: 5 }),
  // Ultra $199 only, and free of credits there — a real $0 estimate, not a
  // missing rate. Every other plan is refused upstream before any credit is
  // drawn, so it is $0 there too: the exception to plus > pro > ultra-99 >
  // ultra.
  "veo-3.1-lite-low-priority": flatVideo({ nonUltra: 0, ultra: 0 }),

  // Retired 2026-12-05: runs as omni-flash-1.2 at the same length and
  // resolution, and an edit bills its slice the same way.
  "omni-flash": {
    kind: "perUnit",
    unit: "generations",
    units: omniUnits("omni-flash"),
    // Selector order is [variant, resolution, plan], so the variant key is
    // e.g. "duration-8|pro" at 720p or "edit-3|360p|ultra-99".
    select: [
      { name: "variant", pick: omniFlashVariant },
      { name: "resolution", pick: omniFlashResolution },
      { name: "plan", pick: planPick },
    ],
    rates: omniFlashRates(),
    warn: omniEditWarn("omni-flash"),
    source: retiredSource,
  },

  "omni-flash-1.2": {
    kind: "perUnit",
    unit: "generations",
    units: omniUnits("omni-flash-1.2"),
    // Selector order matches omni-flash: [variant, resolution, plan], e.g.
    // "duration-3|360p|pro" or "duration-15|ultra".
    select: [
      { name: "variant", pick: omniFlash12Variant },
      { name: "resolution", pick: omniFlashResolution },
      { name: "plan", pick: planPick },
    ],
    rates: omni12Rates(),
    warn: omniEditWarn("omni-flash-1.2"),
    source: omniFlash12Source,
  },

  // POST /images models: included in every plan, so zero credits per image
  // on every tier.
  "nano-banana-3": flatImage({ nonUltra: 0, ultra: 0 }, nanoBanana3Source),
  "nano-banana-2-lite": flatImage({ nonUltra: 0, ultra: 0 }),
  "nano-banana-2": flatImage({ nonUltra: 0, ultra: 0 }),
  "nano-banana-pro": flatImage({ nonUltra: 0, ultra: 0 }),
  // Deprecated aliases upstream still accepts: nano-banana runs
  // nano-banana-2, and imagen-4 runs nano-banana-2-lite (Google removed Imagen
  // from Flow in July 2026).
  "nano-banana": flatImage({ nonUltra: 0, ultra: 0 }),
  "imagen-4": flatImage({ nonUltra: 0, ultra: 0 }),
};
