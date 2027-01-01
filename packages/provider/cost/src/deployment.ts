import {
  ALIBABA_SCOPED_MEDIA_RATES,
  ALIBABA_SCOPED_MEDIA_ROWS,
  ALIBABA_SCOPED_TOKEN_RATES,
  alibabaMediaScope,
} from "./pricing/alibaba";
import { ALIBABA_CHAT, type AlibabaScope } from "./pricing/alibaba-chat";
import type { CostHints } from "./types";
import type { PerUnitPricing, TokenPricing } from "./pricing/types";

const scopes: readonly string[] = [
  "International",
  "Chinese mainland",
  "Global",
  "US",
  "EU",
  "Japan",
  "Hong Kong",
];
export function alibabaScope(
  baseURL?: string,
  hints?: CostHints,
  model = ""
): { scope?: AlibabaScope | "Token Plan"; warning?: string; notes: string[] } {
  const hint = hints?.alibabaDeploymentScope;
  const notes: string[] = [];
  if (hint !== undefined && !scopes.includes(hint))
    return {
      warning: "alibaba: invalid costHints.alibabaDeploymentScope",
      notes,
    };
  let mapped: AlibabaScope | undefined;
  if (baseURL === undefined) {
    if (hint === undefined) {
      mapped = "Chinese mainland";
      notes.push(
        "Alibaba assumes Chinese mainland, the provider factory default baseURL scope."
      );
    }
  } else {
    let host: string;
    try {
      host = new URL(baseURL).hostname;
    } catch {
      return {
        warning:
          "alibaba: invalid baseURL; supply a valid URL and costHints.alibabaDeploymentScope",
        notes,
      };
    }
    // This plan shares the Singapore workspace DNS suffix but meters credits.
    if (
      host.replace(/\.$/, "") === "token-plan.ap-southeast-1.maas.aliyuncs.com"
    )
      return { scope: "Token Plan", notes };
    if (
      host === "dashscope.aliyuncs.com" ||
      /^[^.]+\.cn-beijing\.maas\.aliyuncs\.com$/.test(host)
    )
      mapped = "Chinese mainland";
    if (
      host === "dashscope-intl.aliyuncs.com" ||
      /^[^.]+\.ap-southeast-1\.maas\.aliyuncs\.com$/.test(host)
    )
      mapped = "International";
    // A Virginia workspace host alone does not name a scope, but a model that
    // is deployed only in the US scope does.
    if (
      alibabaMediaScope(model) === "US" &&
      /^[^.]+\.us-east-1\.maas\.aliyuncs\.com$/.test(host)
    )
      mapped = "US";
  }
  if (hint !== undefined && mapped !== undefined && hint !== mapped)
    return {
      warning:
        "alibaba: costHints.alibabaDeploymentScope conflicts with baseURL",
      notes,
    };
  const scope = hint ?? mapped;
  return scope
    ? { scope, notes }
    : {
        warning:
          "alibaba: pass costHints.alibabaDeploymentScope for an ambiguous or unknown baseURL",
        notes,
      };
}

// A media row quotes one scope. Another scope is priced only when its rates
// are bundled too.
export function alibabaMediaEntry(
  model: string,
  scope: AlibabaScope,
  row: PerUnitPricing
): { entry?: PerUnitPricing; warning?: string } {
  if (scope === alibabaMediaScope(model)) return { entry: row };
  const scopedRow = ALIBABA_SCOPED_MEDIA_ROWS[model]?.[scope];
  if (scopedRow) return { entry: scopedRow };
  const rates = ALIBABA_SCOPED_MEDIA_RATES[model]?.[scope];
  return rates
    ? { entry: { ...row, rates } }
    : {
        warning: `alibaba '${model}': no bundled media rate for scope '${scope}'`,
      };
}

export function alibabaTokenEntry(
  model: string,
  scope: AlibabaScope,
  payload: Record<string, unknown>,
  hints?: CostHints
): { entry?: TokenPricing; warning?: string } {
  const scopedFlat = ALIBABA_SCOPED_TOKEN_RATES[model];
  if (scopedFlat) {
    const entry = scopedFlat[scope];
    return entry
      ? { entry }
      : {
          warning: `alibaba '${model}': no bundled rate for scope '${scope}'`,
        };
  }
  const rows = ALIBABA_CHAT[model]?.[scope];
  if (!rows)
    return {
      warning: `alibaba '${model}': no bundled rate for scope '${scope}'`,
    };
  const input = hints?.inputTokens;
  if (input === undefined || !Number.isSafeInteger(input) || input < 0)
    return {
      warning:
        "alibaba: pass non-negative integer costHints.inputTokens to select the whole-request tier",
    };
  const matches = rows.filter(
    ([low, high]) =>
      (input > low || (input === 0 && low === 0)) && input <= high
  );
  const row = matches[0];
  if (matches.length > 1)
    return {
      warning: `alibaba '${model}': published regional rates disagree within scope '${scope}'; no figure is quoted`,
    };
  if (!row)
    return {
      warning: `alibaba '${model}': costHints.inputTokens exceeds the published tiers for '${scope}'`,
    };
  const thinking = payload.enable_thinking;
  if (thinking !== undefined && typeof thinking !== "boolean")
    return { warning: "alibaba: enable_thinking must be boolean" };
  if (row[3] !== row[4] && thinking === undefined)
    return {
      warning:
        "alibaba: enable_thinking is required to select the published output rate",
    };
  if (
    (row[5] === "thinking" && thinking === false) ||
    (row[5] === "non-thinking" && thinking === true)
  )
    return {
      warning:
        "alibaba: enable_thinking conflicts with the published model mode",
    };
  return {
    entry: {
      kind: "tokens",
      rate: { input: row[2], output: thinking ? row[4] : row[3] },
      source: {
        url: "https://www.alibabacloud.com/help/en/model-studio/model-pricing",
        asOf: "2026-11-04",
      },
    },
  };
}

// The non-text modalities a scoped Alibaba token model prices apart from text
// (Qwen-Audio-Realtime bills audio tokens at their own rates), read across
// the model's scopes so a scope without a row still reports that scope.
// Every other Alibaba token row is text-only.
export function alibabaAllowedModalities(
  model: string
): AllowedScopedModalities {
  const rows = Object.values(ALIBABA_SCOPED_TOKEN_RATES[model] ?? {});
  const prices = (modality: "image" | "audio" | "video") =>
    rows.some((row) => row?.modalityRates?.[modality] !== undefined);
  return {
    image: prices("image"),
    audio: prices("audio"),
    video: prices("video"),
  };
}

export interface AllowedScopedModalities {
  image?: boolean;
  audio?: boolean;
  video?: boolean;
}

function isAllowedGoogleMediaPart(
  key: string,
  value: unknown,
  allowed: AllowedScopedModalities
): boolean {
  if (key !== "inlineData" && key !== "fileData") return false;
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const mimeType = (value as Record<string, unknown>).mimeType;
  if (typeof mimeType !== "string") return false;
  const lower = mimeType.trim().toLowerCase();
  if (allowed.image && lower.startsWith("image/")) return true;
  if (allowed.audio && lower.startsWith("audio/")) return true;
  if (allowed.video && lower.startsWith("video/")) return true;
  return false;
}

export function scopedPayloadProblem(
  provider: "alibaba" | "google",
  payload: Record<string, unknown>,
  hints?: CostHints,
  allowedModalities: boolean | AllowedScopedModalities = false
): string | undefined {
  const allowed: AllowedScopedModalities =
    typeof allowedModalities !== "boolean"
      ? allowedModalities
      : provider === "google"
        ? { image: allowedModalities }
        : {};
  const textOnly = (value: unknown): boolean => {
    if (Array.isArray(value)) return value.every(textOnly);
    if (!value || typeof value !== "object") return true;
    const obj = value as Record<string, unknown>;
    if (
      provider === "google" &&
      ((obj.type === "image" && !allowed.image) ||
        (obj.type === "video" && !allowed.video) ||
        (obj.type === "audio" && !allowed.audio))
    ) {
      return false;
    }
    return Object.entries(obj).every(([key, child]) => {
      if (isAllowedGoogleMediaPart(key, child, allowed)) return true;
      return (
        ![
          "inlineData",
          "fileData",
          "inline_data",
          "file_data",
          "image_url",
          "video_url",
          "audio_url",
          "input_audio",
          "audio",
          "video",
          "image",
        ].includes(key) && textOnly(child)
      );
    });
  };
  if (
    !textOnly(payload) ||
    [
      ...(allowed.audio
        ? []
        : [hints?.audioInputTokens, hints?.audioOutputTokens]),
      ...(allowed.image
        ? []
        : [hints?.imageInputTokens, hints?.imageOutputTokens]),
      ...(allowed.video
        ? []
        : [hints?.videoInputTokens, hints?.videoOutputTokens]),
    ].some((v) => v !== undefined && v !== 0)
  )
    return `${provider}: non-text modality pricing is not bundled for this route`;
  const config = payload.generationConfig as
    | Record<string, unknown>
    | undefined;
  const modalities =
    config?.responseModalities ??
    payload.response_modalities ??
    payload.modalities;
  if (
    modalities !== undefined &&
    (!Array.isArray(modalities) ||
      modalities.some(
        (v) =>
          v !== "TEXT" &&
          v !== "text" &&
          !(allowed.image && (v === "IMAGE" || v === "image")) &&
          !(allowed.audio && (v === "AUDIO" || v === "audio")) &&
          !(allowed.video && (v === "VIDEO" || v === "video"))
      ))
  )
    return `${provider}: response modalities other than text are not bundled`;
  if (hints?.serviceTier === "batch" || payload.service_tier === "deferred")
    return `${provider}: batch pricing is not bundled for this route`;
  return undefined;
}
