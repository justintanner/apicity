import { z } from "zod";

import {
  ChatContentPartSchema,
  ChatImageUrlPartSchema,
  ChatTextPartSchema,
  ChatToolChoiceSchema,
  ChatToolFunctionSchema,
  ChatToolSchema,
} from "./chat-fragments-zod";

// ---------------------------------------------------------------------------
// Sub-schemas (composable building blocks)
// ---------------------------------------------------------------------------

export const AlibabaFunctionDefinitionSchema = ChatToolFunctionSchema;

export const AlibabaToolSchema = ChatToolSchema;

export const AlibabaToolCallFunctionSchema = z.object({
  name: z.string(),
  arguments: z.string(),
});

export const AlibabaToolCallSchema = z.object({
  id: z.string(),
  type: z.literal("function"),
  function: AlibabaToolCallFunctionSchema,
});

export const AlibabaTextPartSchema = ChatTextPartSchema;

export const AlibabaImageUrlPartSchema = ChatImageUrlPartSchema;

export const AlibabaContentPartSchema = ChatContentPartSchema;

export const AlibabaMessageSchema = z.object({
  role: z.enum(["system", "user", "assistant", "tool"]),
  content: z.union([z.string(), z.array(AlibabaContentPartSchema), z.null()]),
  name: z.string().optional(),
  tool_calls: z.array(AlibabaToolCallSchema).optional(),
  tool_call_id: z.string().optional(),
});

export const AlibabaStreamOptionsSchema = z.object({
  include_usage: z.boolean().optional(),
});

export const AlibabaResponseFormatSchema = z.object({
  type: z.enum(["text", "json_object"]),
});

// ---------------------------------------------------------------------------
// Chat completions request
// ---------------------------------------------------------------------------

export const AlibabaChatRequestSchema = z.object({
  model: z.string(),
  messages: z.array(AlibabaMessageSchema),
  temperature: z.number().optional(),
  top_p: z.number().optional(),
  max_tokens: z.number().optional(),
  n: z.number().optional(),
  stop: z.union([z.string(), z.array(z.string())]).optional(),
  stream: z.boolean().optional(),
  seed: z.number().optional(),
  presence_penalty: z.number().optional(),
  tools: z.array(AlibabaToolSchema).optional(),
  tool_choice: ChatToolChoiceSchema.optional(),
  stream_options: AlibabaStreamOptionsSchema.optional(),
  response_format: AlibabaResponseFormatSchema.optional(),
  enable_search: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// Video synthesis request
//
// Covers DashScope video synthesis for the listed families:
//   - wan2.7-i2v (image-to-video) accepts media types
//     first_frame/last_frame/driving_audio/first_clip for 2-15 s. Its dated
//     snapshot wan2.7-i2v-2026-04-25 takes the same rules.
//   - wan2.7-videoedit (instruction-based video editing) accepts exactly one
//     `video` media entry plus up to 4 `reference_image` entries.
//   - wan3.0-video / wan3.0-video-prime accept prompt-only text-to-video,
//     frames, and reference media for -1 or 2-30 s.
//   - happyhorse-1.0-video-edit accepts one video plus reference images.
//   - happywan (all-in-one) and its fast version happywan-prime accept
//     prompt-only text-to-video, first/last frames, reference media, edit,
//     and extend for -1 or 2-45 s. happywan-prime alone adds 4K output, with
//     an HDR dynamic range and the UHD (16:9) and DCI (17:9) ratios at 4K.
//     happywan-prime-us is the US (Virginia) deployment of happywan-prime and
//     takes the same requests on a US workspace host.
//
// Per-model business rules (required/allowed media, parameter applicability,
// duration caps) are enforced via outer .refine() so the inner field shapes
// stay introspectable by UI layers.
// ---------------------------------------------------------------------------

export const AlibabaVideoMediaTypeSchema = z.enum([
  "first_frame",
  "last_frame",
  "driving_audio",
  "first_clip",
  "video",
  "reference_image",
  "reference_video",
  "reference_audio",
  "file",
  "link",
]);

export const AlibabaVideoMediaSchema = z.object({
  type: AlibabaVideoMediaTypeSchema,
  url: z.string().min(1),
});

// Upstream ships new Wan and HappyHorse point releases and task variants on
// their own cadence, so model enums are unioned with a narrow alias escape
// hatch. DashScope's Wan id grammar is `wan<version>` — a dot-separated numeric
// version attached directly to `wan` — followed by one or more lowercase
// alphanumeric task/tier segments (e.g. wan2.7-i2v, wan2.7-image-pro).
// HappyHorse video-synthesis ids follow `happyhorse-<version>-<segments>`
// (e.g. happyhorse-1.0-video-edit). Anchoring the version to the prefix keeps
// malformed strings like `wan-2.7-i2v`, `wanx-i2v`, and `happy-horse-1.0-edit`
// rejected, while `AlibabaWanModelAliasSchema` keeps Wan-only image generation
// isolated from HappyHorse video ids.
const WAN_MODEL_ALIAS_REGEX = /^wan\d+(?:\.\d+)*-[a-z0-9]+(?:-[a-z0-9]+)*$/;

const AlibabaWanModelAliasSchema = z
  .string()
  .regex(
    WAN_MODEL_ALIAS_REGEX,
    "Expected a listed model or a versioned Wan alias (e.g. wan3.0-i2v)"
  );

const AlibabaVideoSynthesisModelAliasSchema = z
  .string()
  .regex(
    /^(?:wan\d+(?:\.\d+)*|happyhorse-\d+(?:\.\d+)*)-[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Expected a listed model or a versioned Wan/HappyHorse alias (e.g. wan3.0-i2v, happyhorse-1.0-video-edit)"
  );

const VIDEO_SYNTHESIS_MODELS = [
  "wan3.0-video",
  "wan3.0-video-prime",
  "wan2.7-i2v",
  "wan2.7-i2v-2026-04-25",
  "wan2.7-videoedit",
  "happyhorse-1.0-video-edit",
  "happywan",
  "happywan-prime",
  "happywan-prime-us",
] as const;

const REPEATABLE_VIDEO_MEDIA_TYPES = new Set([
  "reference_image",
  "reference_video",
  "reference_audio",
]);

const WAN27_I2V_MEDIA_TYPES = new Set([
  "first_frame",
  "last_frame",
  "driving_audio",
  "first_clip",
]);

const WAN30_MEDIA_TYPES = new Set([
  "first_frame",
  "last_frame",
  "reference_image",
  "reference_video",
  "reference_audio",
  "file",
  "link",
]);

const HAPPYWAN_MEDIA_TYPES = new Set([
  "first_frame",
  "last_frame",
  "reference_image",
  "reference_video",
  "reference_audio",
]);

// wan2.7-i2v-2026-04-25 is the April 25, 2026 snapshot of wan2.7-i2v. The
// image-to-video API reference uses it as its example model, so it takes
// every wan2.7-i2v rule below.
const isWan27I2vModel = (model: string): boolean =>
  model === "wan2.7-i2v" || model === "wan2.7-i2v-2026-04-25";

const isWan27VideoModel = (model: string): boolean =>
  isWan27I2vModel(model) || model === "wan2.7-videoedit";

const isWan30VideoModel = (model: string): boolean =>
  model === "wan3.0-video" || model === "wan3.0-video-prime";

const isHappyHorseVideoEditModel = (model: string): boolean =>
  model === "happyhorse-1.0-video-edit";

// happywan-prime-us is happywan-prime deployed in US (Virginia). The API
// reference gives both ids one rule set.
const isHappyWanPrimeModel = (model: string): boolean =>
  model === "happywan-prime" || model === "happywan-prime-us";

// happywan-prime is the fast version of happywan with the same capabilities,
// so it takes every happywan rule below.
const isHappyWanModel = (model: string): boolean =>
  model === "happywan" || isHappyWanPrimeModel(model);

// Alias ids stay open: upstream decides which new fields and values they take.
const isListedVideoModel = (model: string): boolean =>
  (VIDEO_SYNTHESIS_MODELS as readonly string[]).includes(model);

export const AlibabaVideoSynthesisModelSchema = z
  .enum(VIDEO_SYNTHESIS_MODELS)
  .or(AlibabaVideoSynthesisModelAliasSchema);

export const AlibabaVideoSynthesisInputSchema = z.object({
  // HappyWan allows 25,000 characters. Listed Wan 3.0 stays at 20,000 and
  // Wan 2.7 / HappyHorse at 5,000 via the refines below.
  prompt: z.string().max(25000).optional(),
  negative_prompt: z.string().max(500).optional(),
  // HappyWan allows 50 images + 10 videos + 10 audio clips. Listed models
  // keep their tighter caps in the refines below.
  media: z.array(AlibabaVideoMediaSchema).min(1).max(70).optional(),
});

export const AlibabaVideoSynthesisParametersSchema = z.object({
  // 4K is happywan-prime and happywan-prime-us only (12-bit output: H.265, or
  // ProRes 4444 for an unwatermarked mov).
  resolution: z.enum(["480P", "720P", "1080P", "4K"]).optional(),
  // HappyWan only; `hdr` needs resolution 4K. Defaults to `sdr`.
  dynamic_range: z.enum(["sdr", "hdr"]).optional(),
  // UHD (16:9) and DCI (17:9) frames exist at 4K only.
  ratio: z
    .enum([
      "adaptive",
      "21:9",
      "16:9",
      "4:3",
      "1:1",
      "3:4",
      "9:16",
      "UHD",
      "DCI",
    ])
    .optional(),
  // HappyWan allows -1 or 2-45 s. Wan 3.0 stays at 2-30 via its refine.
  duration: z
    .union([z.literal(-1), z.literal(0), z.number().int().min(2).max(45)])
    .optional(),
  audio: z.boolean().optional(),
  audio_setting: z.enum(["auto", "origin"]).optional(),
  prompt_extend: z.boolean().optional(),
  watermark: z.boolean().optional(),
  seed: z
    .union([z.literal(-1), z.number().int().min(0).max(2147483647)])
    .optional(),
  reference_task_type: z
    .enum(["auto", "reference", "edit", "extend"])
    .optional(),
  return_last_frame: z.boolean().optional(),
  output_format: z.enum(["mp4", "mov"]).optional(),
});

export const AlibabaVideoSynthesisRequestObjectSchema = z.object({
  model: AlibabaVideoSynthesisModelSchema,
  input: AlibabaVideoSynthesisInputSchema,
  parameters: AlibabaVideoSynthesisParametersSchema.optional(),
});

const VideoSynthesisRequest = AlibabaVideoSynthesisRequestObjectSchema;

export const AlibabaVideoSynthesisRequestSchema = VideoSynthesisRequest.refine(
  (v) => {
    const media = v.input.media ?? [];
    const nonRef = media
      .map((m) => m.type)
      .filter((t) => !REPEATABLE_VIDEO_MEDIA_TYPES.has(t));
    return new Set(nonRef).size === nonRef.length;
  },
  {
    message:
      "media entries must have unique `type` values (except reference_image, reference_video, and reference_audio)",
    path: ["input", "media"],
  }
)
  .refine(
    (v) => !isWan27VideoModel(v.model) || (v.input.media?.length ?? 0) >= 1,
    {
      message: "wan2.7 video models require a non-empty media array",
      path: ["input", "media"],
    }
  )
  .refine(
    (v) => !isWan27VideoModel(v.model) || (v.input.media?.length ?? 0) <= 5,
    {
      message: "wan2.7 video models accept at most 5 media entries",
      path: ["input", "media"],
    }
  )
  .refine(
    (v) =>
      !isWan27VideoModel(v.model) ||
      v.input.prompt === undefined ||
      v.input.prompt.length <= 5000,
    {
      message: "wan2.7 video prompt must be at most 5000 characters",
      path: ["input", "prompt"],
    }
  )
  .refine(
    (v) => !isWan27VideoModel(v.model) || v.parameters?.resolution !== "480P",
    {
      message: "480P resolution is not supported by wan2.7 video models",
      path: ["parameters", "resolution"],
    }
  )
  // The image-to-video API reference documents `duration` as an integer in
  // [2, 15] (default 5); a first_clip continuation bills the whole output
  // length. Video editing keeps its own 10 s ceiling.
  .refine(
    (v) =>
      !isWan27I2vModel(v.model) ||
      v.parameters?.duration === undefined ||
      v.parameters.duration === 0 ||
      (v.parameters.duration >= 2 && v.parameters.duration <= 15),
    {
      message: "wan2.7-i2v duration must be 0 or between 2 and 15 seconds",
      path: ["parameters", "duration"],
    }
  )
  .refine(
    (v) =>
      v.model !== "wan2.7-videoedit" ||
      v.parameters?.duration === undefined ||
      v.parameters.duration === 0 ||
      (v.parameters.duration >= 2 && v.parameters.duration <= 10),
    {
      message:
        "wan2.7-videoedit duration must be 0 or between 2 and 10 seconds",
      path: ["parameters", "duration"],
    }
  )
  .refine(
    (v) => !isWan27VideoModel(v.model) || v.parameters?.audio === undefined,
    {
      message: "audio is only supported by wan3.0 video models",
      path: ["parameters", "audio"],
    }
  )
  .refine(
    (v) =>
      !isWan27VideoModel(v.model) ||
      v.parameters?.seed === undefined ||
      v.parameters.seed >= 0,
    {
      message: "wan2.7 video seed must be at least 0",
      path: ["parameters", "seed"],
    }
  )
  .refine(
    (v) => {
      if (!isWan27I2vModel(v.model)) return true;
      return (v.input.media ?? []).some(
        (m) =>
          m.type === "first_frame" ||
          m.type === "last_frame" ||
          m.type === "first_clip"
      );
    },
    {
      message:
        "wan2.7-i2v requires at least one media entry of type first_frame, last_frame, or first_clip",
      path: ["input", "media"],
    }
  )
  .refine(
    (v) => {
      if (!isWan27I2vModel(v.model)) return true;
      const media = v.input.media ?? [];
      const hasFirstClip = media.some((m) => m.type === "first_clip");
      const hasFrame = media.some(
        (m) => m.type === "first_frame" || m.type === "last_frame"
      );
      return !(hasFirstClip && hasFrame);
    },
    {
      message:
        "wan2.7-i2v does not accept first_clip combined with first_frame or last_frame",
      path: ["input", "media"],
    }
  )
  .refine(
    (v) => {
      if (!isWan27I2vModel(v.model)) return true;
      return (v.input.media ?? []).every((m) =>
        WAN27_I2V_MEDIA_TYPES.has(m.type)
      );
    },
    {
      message:
        "wan2.7-i2v only accepts media of type first_frame, last_frame, driving_audio, or first_clip",
      path: ["input", "media"],
    }
  )
  .refine(
    (v) => {
      if (v.model !== "wan2.7-videoedit") return true;
      return (
        (v.input.media ?? []).filter((m) => m.type === "video").length === 1
      );
    },
    {
      message:
        "wan2.7-videoedit requires exactly one media entry of type video",
      path: ["input", "media"],
    }
  )
  .refine(
    (v) => {
      if (v.model !== "wan2.7-videoedit") return true;
      return (
        (v.input.media ?? []).filter((m) => m.type === "reference_image")
          .length <= 4
      );
    },
    {
      message:
        "wan2.7-videoedit accepts at most 4 media entries of type reference_image",
      path: ["input", "media"],
    }
  )
  .refine(
    (v) => {
      if (v.model !== "wan2.7-videoedit") return true;
      return (v.input.media ?? []).every(
        (m) => m.type === "video" || m.type === "reference_image"
      );
    },
    {
      message:
        "wan2.7-videoedit only accepts media of type video or reference_image",
      path: ["input", "media"],
    }
  )
  .refine(
    (v) =>
      v.model !== "wan2.7-videoedit" ||
      v.parameters?.ratio === undefined ||
      (v.parameters.ratio !== "adaptive" && v.parameters.ratio !== "21:9"),
    {
      message: "wan2.7-videoedit does not support adaptive or 21:9 ratio",
      path: ["parameters", "ratio"],
    }
  )

  // The wan2.7 refinements above skip for an id that arrives through the alias
  // hatch, leaving upstream as the authority on new models while preserving
  // listed wan2.7 behaviour. Key the wan2.7-videoedit-only denials directly on
  // the listed non-videoedit wan2.7 ids (and deny audio_setting on listed
  // wan3.0) so hatched ids like wan3.0-videoedit stay unblocked.
  .refine(
    (v) => !isWan27I2vModel(v.model) || v.parameters?.ratio === undefined,
    {
      message: "ratio is not supported by wan2.7-i2v",
      path: ["parameters", "ratio"],
    }
  )
  .refine(
    (v) =>
      (!isWan27I2vModel(v.model) &&
        !isWan30VideoModel(v.model) &&
        !isHappyWanModel(v.model)) ||
      v.parameters?.audio_setting === undefined,
    {
      message:
        "audio_setting is only supported by wan2.7-videoedit and happyhorse-1.0-video-edit",
      path: ["parameters", "audio_setting"],
    }
  )
  .refine(
    (v) =>
      !isWan30VideoModel(v.model) ||
      (typeof v.input.prompt === "string" && v.input.prompt.length > 0) ||
      (v.input.media?.length ?? 0) > 0,
    {
      message: "wan3.0 requires either prompt or media",
      path: ["input"],
    }
  )
  .refine(
    (v) =>
      !isWan30VideoModel(v.model) ||
      (v.input.media ?? []).every((m) => WAN30_MEDIA_TYPES.has(m.type)),
    {
      message:
        "wan3.0 only accepts media types first_frame, last_frame, reference_image, reference_video, reference_audio, file, or link",
      path: ["input", "media"],
    }
  )
  .refine(
    (v) => {
      if (!isWan30VideoModel(v.model)) return true;
      const types = (v.input.media ?? []).map((m) => m.type);
      const hasFrame =
        types.includes("first_frame") || types.includes("last_frame");
      const hasOther = types.some(
        (t) => t !== "first_frame" && t !== "last_frame"
      );
      return !(hasFrame && hasOther);
    },
    {
      message:
        "wan3.0 cannot combine first_frame/last_frame with reference, file, or link media",
      path: ["input", "media"],
    }
  )
  .refine(
    (v) => {
      if (!isWan30VideoModel(v.model)) return true;
      const types = (v.input.media ?? []).map((m) => m.type);
      return !types.includes("last_frame") || types.includes("first_frame");
    },
    {
      message: "wan3.0 last_frame requires first_frame",
      path: ["input", "media"],
    }
  )
  .refine(
    (v) => {
      if (!isWan30VideoModel(v.model)) return true;
      const types = (v.input.media ?? []).map((m) => m.type);
      return !(types.includes("file") && types.includes("link"));
    },
    {
      message: "wan3.0 cannot combine file and link media",
      path: ["input", "media"],
    }
  )
  .refine(
    (v) => {
      if (!isWan30VideoModel(v.model)) return true;
      const media = v.input.media ?? [];
      return (
        media.filter((m) => m.type === "reference_image").length <= 10 &&
        media.filter((m) => m.type === "reference_video").length <= 5 &&
        media.filter((m) => m.type === "reference_audio").length <= 5
      );
    },
    {
      message:
        "wan3.0 accepts at most 10 reference_image, 5 reference_video, and 5 reference_audio entries",
      path: ["input", "media"],
    }
  )
  .refine(
    (v) => {
      if (!isWan30VideoModel(v.model)) return true;
      const duration = v.parameters?.duration;
      if (duration === undefined || duration === -1) return true;
      return duration >= 2 && duration <= 30;
    },
    {
      message: "wan3.0 duration must be -1 or between 2 and 30 seconds",
      path: ["parameters", "duration"],
    }
  )
  .refine(
    (v) =>
      !isWan30VideoModel(v.model) ||
      v.input.prompt === undefined ||
      v.input.prompt.length <= 20000,
    {
      message: "wan3.0 prompt must be at most 20000 characters",
      path: ["input", "prompt"],
    }
  )
  .refine(
    (v) => {
      if (!isWan30VideoModel(v.model)) return true;
      const hasDocOrLink = (v.input.media ?? []).some(
        (m) => m.type === "file" || m.type === "link"
      );
      return !hasDocOrLink || v.parameters?.prompt_extend !== false;
    },
    {
      message:
        "wan3.0 requires prompt_extend not to be false with file or link",
      path: ["parameters", "prompt_extend"],
    }
  )
  .refine(
    (v) =>
      !isHappyHorseVideoEditModel(v.model) ||
      (typeof v.input.prompt === "string" && v.input.prompt.length > 0),
    {
      message: "happyhorse-1.0-video-edit requires a non-empty prompt",
      path: ["input", "prompt"],
    }
  )
  .refine(
    (v) =>
      !isHappyHorseVideoEditModel(v.model) ||
      v.input.prompt === undefined ||
      v.input.prompt.length <= 5000,
    {
      message:
        "happyhorse-1.0-video-edit prompt must be at most 5000 characters",
      path: ["input", "prompt"],
    }
  )
  .refine(
    (v) =>
      !isHappyHorseVideoEditModel(v.model) ||
      v.input.negative_prompt === undefined,
    {
      message: "happyhorse-1.0-video-edit does not support negative_prompt",
      path: ["input", "negative_prompt"],
    }
  )
  .refine(
    (v) => {
      if (!isHappyHorseVideoEditModel(v.model)) return true;
      return (
        (v.input.media ?? []).filter((m) => m.type === "video").length === 1
      );
    },
    {
      message:
        "happyhorse-1.0-video-edit requires exactly one media entry of type video",
      path: ["input", "media"],
    }
  )
  .refine(
    (v) => {
      if (!isHappyHorseVideoEditModel(v.model)) return true;
      return (
        (v.input.media ?? []).filter((m) => m.type === "reference_image")
          .length <= 5
      );
    },
    {
      message:
        "happyhorse-1.0-video-edit accepts at most 5 media entries of type reference_image",
      path: ["input", "media"],
    }
  )
  .refine(
    (v) => {
      if (!isHappyHorseVideoEditModel(v.model)) return true;
      return (v.input.media ?? []).every(
        (m) => m.type === "video" || m.type === "reference_image"
      );
    },
    {
      message:
        "happyhorse-1.0-video-edit only accepts media of type video or reference_image",
      path: ["input", "media"],
    }
  )
  .refine(
    (v) =>
      !isHappyHorseVideoEditModel(v.model) ||
      v.parameters?.resolution !== "480P",
    {
      message: "480P resolution is not supported by happyhorse-1.0-video-edit",
      path: ["parameters", "resolution"],
    }
  )
  .refine(
    (v) =>
      !isHappyHorseVideoEditModel(v.model) || v.parameters?.ratio === undefined,
    {
      message: "happyhorse-1.0-video-edit does not support ratio",
      path: ["parameters", "ratio"],
    }
  )
  .refine(
    (v) =>
      !isHappyHorseVideoEditModel(v.model) ||
      v.parameters?.duration === undefined,
    {
      message: "happyhorse-1.0-video-edit does not support duration",
      path: ["parameters", "duration"],
    }
  )
  .refine(
    (v) =>
      !isHappyHorseVideoEditModel(v.model) || v.parameters?.audio === undefined,
    {
      message: "happyhorse-1.0-video-edit does not support audio",
      path: ["parameters", "audio"],
    }
  )
  .refine(
    (v) =>
      !isHappyHorseVideoEditModel(v.model) ||
      v.parameters?.prompt_extend === undefined,
    {
      message: "happyhorse-1.0-video-edit does not support prompt_extend",
      path: ["parameters", "prompt_extend"],
    }
  )
  .refine(
    (v) =>
      !isHappyHorseVideoEditModel(v.model) ||
      v.parameters?.seed === undefined ||
      v.parameters.seed >= 0,
    {
      message: "happyhorse-1.0-video-edit seed must be at least 0",
      path: ["parameters", "seed"],
    }
  )
  .refine(
    (v) =>
      !isHappyWanModel(v.model) ||
      (typeof v.input.prompt === "string" && v.input.prompt.length > 0) ||
      (v.input.media?.length ?? 0) > 0,
    {
      message: "happywan requires either prompt or media",
      path: ["input"],
    }
  )
  .refine(
    (v) =>
      !isHappyWanModel(v.model) ||
      (v.input.media ?? []).every((m) => HAPPYWAN_MEDIA_TYPES.has(m.type)),
    {
      message:
        "happywan only accepts media types first_frame, last_frame, reference_image, reference_video, or reference_audio",
      path: ["input", "media"],
    }
  )
  .refine(
    (v) => {
      if (!isHappyWanModel(v.model)) return true;
      const types = (v.input.media ?? []).map((m) => m.type);
      const hasFrame =
        types.includes("first_frame") || types.includes("last_frame");
      const hasReference = types.some((t) => t.startsWith("reference_"));
      return !(hasFrame && hasReference);
    },
    {
      message:
        "happywan cannot combine first_frame/last_frame with reference media",
      path: ["input", "media"],
    }
  )
  .refine(
    (v) => {
      if (!isHappyWanModel(v.model)) return true;
      const media = v.input.media ?? [];
      return (
        media.filter((m) => m.type === "reference_image").length <= 50 &&
        media.filter((m) => m.type === "reference_video").length <= 10 &&
        media.filter((m) => m.type === "reference_audio").length <= 10
      );
    },
    {
      message:
        "happywan accepts at most 50 reference_image, 10 reference_video, and 10 reference_audio entries",
      path: ["input", "media"],
    }
  )
  .refine(
    (v) => {
      if (!isHappyWanModel(v.model)) return true;
      const duration = v.parameters?.duration;
      if (duration === undefined || duration === -1) return true;
      return duration >= 2 && duration <= 45;
    },
    {
      message: "happywan duration must be -1 or between 2 and 45 seconds",
      path: ["parameters", "duration"],
    }
  )
  .refine(
    (v) => !isHappyWanModel(v.model) || v.input.negative_prompt === undefined,
    {
      message: "happywan does not support negative_prompt",
      path: ["input", "negative_prompt"],
    }
  )
  .refine(
    (v) =>
      !isHappyWanModel(v.model) || v.parameters?.prompt_extend === undefined,
    {
      message: "happywan does not support prompt_extend",
      path: ["parameters", "prompt_extend"],
    }
  )
  .refine(
    (v) => !isHappyWanModel(v.model) || v.parameters?.seed === undefined,
    {
      message: "happywan does not support seed",
      path: ["parameters", "seed"],
    }
  )
  .refine(
    (v) => {
      if (!isHappyWanModel(v.model)) return true;
      const task = v.parameters?.reference_task_type;
      if (task === undefined || task === "auto") return true;
      const types = (v.input.media ?? []).map((m) => m.type);
      const hasFrame =
        types.includes("first_frame") || types.includes("last_frame");
      return types.length > 0 && !hasFrame;
    },
    {
      message:
        "happywan text-to-video and image-to-video require reference_task_type auto",
      path: ["parameters", "reference_task_type"],
    }
  )
  .refine(
    (v) => {
      if (!isHappyWanModel(v.model)) return true;
      const task = v.parameters?.reference_task_type;
      if (task !== "edit" && task !== "extend") return true;
      const types = (v.input.media ?? []).map((m) => m.type);
      const hasFrame =
        types.includes("first_frame") || types.includes("last_frame");
      return types.includes("reference_video") && !hasFrame;
    },
    {
      message:
        "happywan edit and extend require a reference_video and cannot include first_frame or last_frame",
      path: ["input", "media"],
    }
  )
  .refine(
    (v) => {
      if (!isHappyWanModel(v.model)) return true;
      if (v.parameters?.reference_task_type !== "extend") return true;
      return (v.input.media ?? []).every((m) => m.type === "reference_video");
    },
    {
      message: "happywan extend only accepts media of type reference_video",
      path: ["input", "media"],
    }
  )
  .refine(
    (v) => {
      if (!isHappyWanModel(v.model)) return true;
      if (v.parameters?.reference_task_type !== "edit") return true;
      const ratio = v.parameters.ratio;
      const duration = v.parameters.duration;
      return (
        (ratio === undefined || ratio === "adaptive") &&
        (duration === undefined || duration === -1)
      );
    },
    {
      message: "happywan edit requires ratio adaptive and duration -1",
      path: ["parameters", "reference_task_type"],
    }
  )
  .refine(
    (v) => {
      if (!isHappyWanModel(v.model)) return true;
      if (v.parameters?.reference_task_type !== "extend") return true;
      const ratio = v.parameters.ratio;
      return ratio === undefined || ratio === "adaptive";
    },
    {
      message: "happywan extend requires ratio adaptive",
      path: ["parameters", "ratio"],
    }
  )
  .refine(
    (v) =>
      v.parameters?.resolution !== "4K" ||
      isHappyWanPrimeModel(v.model) ||
      !isListedVideoModel(v.model),
    {
      message:
        "4K resolution is only supported by happywan-prime and happywan-prime-us",
      path: ["parameters", "resolution"],
    }
  )
  .refine(
    (v) =>
      v.parameters?.dynamic_range === undefined ||
      isHappyWanModel(v.model) ||
      !isListedVideoModel(v.model),
    {
      message:
        "dynamic_range is only supported by happywan, happywan-prime, and happywan-prime-us",
      path: ["parameters", "dynamic_range"],
    }
  )
  .refine(
    (v) =>
      v.parameters?.dynamic_range !== "hdr" || v.parameters.resolution === "4K",
    {
      message: "dynamic_range hdr requires resolution 4K",
      path: ["parameters", "dynamic_range"],
    }
  )
  .refine(
    (v) =>
      (v.parameters?.ratio !== "UHD" && v.parameters?.ratio !== "DCI") ||
      v.parameters.resolution === "4K",
    {
      message: "ratio UHD and DCI require resolution 4K",
      path: ["parameters", "ratio"],
    }
  )
  .refine(
    (v) =>
      isHappyWanModel(v.model) ||
      (v.parameters?.reference_task_type === undefined &&
        v.parameters?.return_last_frame === undefined &&
        v.parameters?.output_format === undefined) ||
      !isListedVideoModel(v.model),
    {
      message:
        "reference_task_type, return_last_frame, and output_format are only supported by happywan, happywan-prime, and happywan-prime-us",
      path: ["parameters"],
    }
  );

// ---------------------------------------------------------------------------
// Image generation request (Wan 2.7 — async)
// ---------------------------------------------------------------------------

export const AlibabaImageTextContentSchema = z.object({
  text: z.string().max(5000),
});

export const AlibabaImageImageContentSchema = z.object({
  image: z.string(),
});

export const AlibabaImageContentSchema = z.union([
  AlibabaImageTextContentSchema,
  AlibabaImageImageContentSchema,
]);

export const AlibabaImageGenerationMessageSchema = z.object({
  role: z.literal("user"),
  content: z.array(AlibabaImageContentSchema),
});

export const AlibabaImageGenerationInputSchema = z.object({
  messages: z.array(AlibabaImageGenerationMessageSchema).length(1),
});

export const AlibabaColorPaletteItemSchema = z.object({
  hex: z.string(),
  ratio: z.string(),
});

export const AlibabaImageGenerationParametersSchema = z.object({
  size: z
    .union([z.enum(["1K", "2K", "4K"]), z.string().regex(/^\d+\*\d+$/)])
    .optional(),
  n: z.number().int().min(1).max(12).optional(),
  negative_prompt: z.string().max(500).optional(),
  prompt_extend: z.boolean().optional(),
  watermark: z.boolean().optional(),
  thinking_mode: z.boolean().optional(),
  color_palette: z
    .array(AlibabaColorPaletteItemSchema)
    .min(3)
    .max(10)
    .optional(),
  seed: z.number().int().min(0).max(2147483647).optional(),
  enable_sequential: z.boolean().optional(),
  bbox_list: z.array(z.array(z.array(z.number()))).optional(),
});

const WAN_IMAGE_GENERATION_MODELS = [
  "wan2.7-image-pro",
  "wan2.7-image",
] as const;

export const AlibabaImageGenerationRequestSchema = z.object({
  // Wan-only image endpoint, so it keeps AlibabaWanModelAliasSchema while
  // AlibabaVideoSynthesisModelSchema adds the HappyHorse family.
  model: z.enum(WAN_IMAGE_GENERATION_MODELS).or(AlibabaWanModelAliasSchema),
  input: AlibabaImageGenerationInputSchema,
  parameters: AlibabaImageGenerationParametersSchema.optional(),
});

// UI-hint companion: the wan2.7 image generation endpoint accepts up to 9
// reference images embedded in `input.messages[0].content` alongside the text
// prompt. That messages-shape makes a direct `.max()` impossible on the
// request schema, so this sibling array schema exists purely for Zod
// introspection by UI layers (e.g. videocity's readSlotConstraints). It is
// not used to validate outgoing requests — enforcement of the 9-slot cap
// happens in callers that pack the messages payload.
export const AlibabaImageReferenceSlotsSchema = z.array(z.string()).max(9);

// ---------------------------------------------------------------------------
// Multimodal generation (Qwen image generation/editing — sync)
//
// Covers the DashScope Qwen image multimodal protocol at
// /api/v1/services/aigc/multimodal-generation/generation. Generation-capable
// qwen-image-* models accept one text instruction plus 0-3 optional images.
// Edit-only qwen-image-edit* models require one text instruction plus 1-3
// images. Stable IDs and dated snapshots are kept in separate model schemas so
// downstream tools can expose the two capability surfaces independently.
// ---------------------------------------------------------------------------

const QWEN_IMAGE_GENERATION_MODELS = [
  "qwen-image-2.0-pro",
  "qwen-image-2.0-pro-2026-03-03",
  "qwen-image-2.0",
  "qwen-image-2.0-2026-03-03",
] as const;

const QWEN_IMAGE_GENERATION_STABLE_MODELS = [
  "qwen-image-2.0-pro",
  "qwen-image-2.0",
] as const;

const QWEN_IMAGE_EDIT_MODELS = [
  "qwen-image-edit-max",
  "qwen-image-edit-max-2026-01-16",
  "qwen-image-edit-plus",
  "qwen-image-edit-plus-2025-12-15",
  "qwen-image-edit-plus-2025-10-30",
  "qwen-image-edit",
] as const;

const QWEN_IMAGE_EDIT_STABLE_MODELS = [
  "qwen-image-edit-max",
  "qwen-image-edit-plus",
  "qwen-image-edit",
] as const;

const QWEN_IMAGE_EDIT_MODEL_SET = new Set<string>(QWEN_IMAGE_EDIT_MODELS);

// DashScope ships new qwen-image point releases and dated snapshots before this
// package's enums catch up, so both Qwen enums are unioned with an alias escape
// hatch. The generation grammar is `qwen-image-<version>` — a dot-separated
// numeric version — followed by optional lowercase tier or date segments, e.g.
// qwen-image-3.0, qwen-image-2.1-pro. Requiring a digit immediately after
// `qwen-image-` is what keeps the edit family out of the generation hatch; a
// looser `/^qwen-image(?:-[a-z0-9.]+)*$/` would accept `qwen-image-edit-max`
// here and collapse the two capability surfaces the enums exist to separate.
//
// `abort` is what keeps the two families' error reporting apart. The two
// request schemas below form a union, and zod only surfaces a single branch's
// own issues when exactly one branch is still "live"; a non-aborting model
// mismatch leaves both branches live and collapses a precise
// `input.messages[0].content` issue into a generic union error. Failing this
// family's grammar makes the whole branch inapplicable, so it stops there.
const AlibabaQwenImageGenerationModelAliasSchema = z
  .string()
  .regex(/^qwen-image-\d+(?:\.\d+)*(?:-[a-z0-9]+)*$/, {
    error:
      "Expected a listed model or a versioned qwen-image alias (e.g. qwen-image-3.0)",
    abort: true,
  });

// The edit grammar is the literal `qwen-image-edit` prefix followed by optional
// lowercase tier or date segments, e.g. qwen-image-edit-ultra,
// qwen-image-edit-max-2026-01-16. Requiring a `-` before each segment is what
// rejects near-misses such as `qwen-image-editx`.
// `abort` here for the same reason as the generation alias above.
const AlibabaQwenImageEditModelAliasSchema = z
  .string()
  .regex(/^qwen-image-edit(?:-[a-z0-9]+)*$/, {
    error:
      "Expected a listed model or a qwen-image-edit alias (e.g. qwen-image-edit-ultra)",
    abort: true,
  });

export const AlibabaQwenImageGenerationModelSchema = z
  .enum(QWEN_IMAGE_GENERATION_MODELS)
  .or(AlibabaQwenImageGenerationModelAliasSchema);

// Closed on purpose: a curated stable-only subset that deliberately excludes the
// preview and dated-snapshot ids in QWEN_IMAGE_GENERATION_MODELS. An open alias
// would readmit exactly what the subset exists to exclude.
export const AlibabaQwenImageGenerationStableModelSchema = z.enum(
  QWEN_IMAGE_GENERATION_STABLE_MODELS
);

export const AlibabaQwenImageEditModelSchema = z
  .enum(QWEN_IMAGE_EDIT_MODELS)
  .or(AlibabaQwenImageEditModelAliasSchema);

// Closed on purpose, for the same reason as the generation stable subset above:
// it curates the dated snapshots out, and an alias would put them back.
export const AlibabaQwenImageEditStableModelSchema = z.enum(
  QWEN_IMAGE_EDIT_STABLE_MODELS
);

export const AlibabaQwenImageModelSchema = z.union([
  AlibabaQwenImageGenerationModelSchema,
  AlibabaQwenImageEditModelSchema,
]);

// Stays closed transitively: both members are curated stable-only subsets, so
// admitting an unlisted id here would defeat both of them at once.
export const AlibabaQwenImageStableModelSchema = z.union([
  AlibabaQwenImageGenerationStableModelSchema,
  AlibabaQwenImageEditStableModelSchema,
]);

export const AlibabaQwenImageTextSlotsSchema = z
  .array(z.string())
  .min(1)
  .max(1);

export const AlibabaQwenImageGenerationImageSlotsSchema = z
  .array(z.string())
  .max(3);

export const AlibabaQwenImageEditImageSlotsSchema = z
  .array(z.string())
  .min(1)
  .max(3);

export const AlibabaQwenImageGenerationSlotsSchema = z.object({
  text: AlibabaQwenImageTextSlotsSchema,
  images: AlibabaQwenImageGenerationImageSlotsSchema,
});

export const AlibabaQwenImageEditSlotsSchema = z.object({
  text: AlibabaQwenImageTextSlotsSchema,
  images: AlibabaQwenImageEditImageSlotsSchema,
});

export const AlibabaMultimodalGenerationMessageSchema = z.object({
  role: z.literal("user"),
  content: z.array(AlibabaImageContentSchema).min(1).max(4),
});

export const AlibabaQwenImageGenerationMessageSchema = z.object({
  role: z.literal("user"),
  content: z.array(AlibabaImageContentSchema).min(1).max(4),
});

export const AlibabaQwenImageEditMessageSchema = z.object({
  role: z.literal("user"),
  content: z.array(AlibabaImageContentSchema).min(2).max(4),
});

export const AlibabaMultimodalGenerationInputSchema = z.object({
  messages: z.array(AlibabaMultimodalGenerationMessageSchema).length(1),
});

export const AlibabaQwenImageGenerationInputSchema = z.object({
  messages: z.array(AlibabaQwenImageGenerationMessageSchema).length(1),
});

export const AlibabaQwenImageEditInputSchema = z.object({
  messages: z.array(AlibabaQwenImageEditMessageSchema).length(1),
});

export const AlibabaMultimodalGenerationParametersSchema = z.object({
  n: z.number().int().min(1).max(6).optional(),
  negative_prompt: z.string().max(500).optional(),
  size: z.string().optional(),
  prompt_extend: z.boolean().optional(),
  watermark: z.boolean().optional(),
  seed: z.number().int().min(0).max(2147483647).optional(),
});

export const AlibabaQwenImageGenerationRequestSchema = z.object({
  model: AlibabaQwenImageGenerationModelSchema,
  input: AlibabaQwenImageGenerationInputSchema,
  parameters: AlibabaMultimodalGenerationParametersSchema.optional(),
});

export const AlibabaQwenImageEditRequestSchema = z.object({
  model: AlibabaQwenImageEditModelSchema,
  input: AlibabaQwenImageEditInputSchema,
  parameters: AlibabaMultimodalGenerationParametersSchema.optional(),
});

const countAlibabaImageContentParts = (
  parts: Array<z.infer<typeof AlibabaImageContentSchema>>
): { text: number; image: number } => ({
  text: parts.filter((p) => "text" in p).length,
  image: parts.filter((p) => "image" in p).length,
});

// A plain union rather than z.discriminatedUnion("model", …): opening the two
// Qwen enums turns each branch's `model` into a union with no finite value set,
// and zod cannot build a discriminator map from that — it throws on every
// parse, listed ids included. The branches stay mutually exclusive by
// construction (the generation alias requires a digit right after
// `qwen-image-`, the edit alias requires the literal `edit`), so exactly one
// branch ever applies to a given id and zod reports that branch's issues with
// their original paths — except where the surviving branch fails with an
// aborting issue: a wrong-typed `input`, which is `invalid_type` on an object
// and therefore fatal, or, since zod 4.6.6, a `content` array over its
// `max(4)`, which fails before any part is parsed. That kills the last live
// branch, and the union falls back to a single pathless `invalid_union` at
// the root, for listed ids as much as for aliased ones. Both shapes are
// pinned in tests/unit/alibaba-zod.test.ts.
export const AlibabaMultimodalGenerationRequestSchema = z
  .union([
    AlibabaQwenImageGenerationRequestSchema,
    AlibabaQwenImageEditRequestSchema,
  ])
  .refine(
    (v) => {
      // No message at all: the `messages` rule has reported that already.
      const [message] = v.input.messages;
      if (!message) return true;
      const { text, image } = countAlibabaImageContentParts(message.content);
      return text === 1 && image <= 3;
    },
    {
      message: "content must contain exactly 1 text and 0–3 image parts",
      path: ["input", "messages", 0, "content"],
    }
  )
  .refine(
    (v) => {
      const [message] = v.input.messages;
      if (!message || !QWEN_IMAGE_EDIT_MODEL_SET.has(v.model)) return true;
      return countAlibabaImageContentParts(message.content).image >= 1;
    },
    {
      message: "qwen-image-edit* models require at least 1 image part",
      path: ["input", "messages", 0, "content"],
    }
  )
  .refine(
    (v) => v.model !== "qwen-image-edit" || (v.parameters?.n ?? 1) === 1,
    {
      message: "qwen-image-edit only supports n=1",
      path: ["parameters", "n"],
    }
  )
  .refine(
    (v) => v.model !== "qwen-image-edit" || v.parameters?.size === undefined,
    {
      message: "qwen-image-edit does not support custom size",
      path: ["parameters", "size"],
    }
  )
  .refine(
    (v) =>
      v.model !== "qwen-image-edit" ||
      v.parameters?.prompt_extend === undefined,
    {
      message: "qwen-image-edit does not support prompt_extend",
      path: ["parameters", "prompt_extend"],
    }
  );

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

export const AlibabaOptionsSchema = z.object({
  apiKey: z.string().min(1),
  baseURL: z.string().url().optional(),
  timeout: z.number().int().positive().optional(),
  fetch: z
    .custom<
      (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >()
    .optional(),
});

// ---------------------------------------------------------------------------
// Inferred types (source of truth — replaces hand-written interfaces)
// ---------------------------------------------------------------------------

export type AlibabaFunctionDefinition = z.infer<
  typeof AlibabaFunctionDefinitionSchema
>;
export type AlibabaTool = z.infer<typeof AlibabaToolSchema>;
export type AlibabaToolCallFunction = z.infer<
  typeof AlibabaToolCallFunctionSchema
>;
export type AlibabaToolCall = z.infer<typeof AlibabaToolCallSchema>;
export type AlibabaTextPart = z.infer<typeof AlibabaTextPartSchema>;
export type AlibabaImageUrlPart = z.infer<typeof AlibabaImageUrlPartSchema>;
export type AlibabaContentPart = z.infer<typeof AlibabaContentPartSchema>;
export type AlibabaMessage = z.infer<typeof AlibabaMessageSchema>;
export type AlibabaStreamOptions = z.infer<typeof AlibabaStreamOptionsSchema>;
export type AlibabaResponseFormat = z.infer<typeof AlibabaResponseFormatSchema>;
export type AlibabaChatRequest = z.input<typeof AlibabaChatRequestSchema>;
export type AlibabaChatRequestInput = AlibabaChatRequest;
export type AlibabaChatParsedRequest = z.output<
  typeof AlibabaChatRequestSchema
>;
export type AlibabaVideoMediaType = z.infer<typeof AlibabaVideoMediaTypeSchema>;
export type AlibabaVideoMedia = z.infer<typeof AlibabaVideoMediaSchema>;
// Written out rather than `z.infer<typeof AlibabaVideoSynthesisModelSchema>`:
// the schema is `enum | alias`, and `z.infer` over that collapses to bare
// `string`, which silently drops both autocomplete and typo rejection for
// every consumer of this exported name. Restating the listed ids and mirroring
// the runtime hatch with `string & {}` keeps the schema and the type accepting
// the same values while the literals stay visible in editors. Same treatment
// for the two Qwen image model aliases below.
export type AlibabaVideoSynthesisModel =
  | (typeof VIDEO_SYNTHESIS_MODELS)[number]
  | (string & {});
export type AlibabaVideoSynthesisInput = z.infer<
  typeof AlibabaVideoSynthesisInputSchema
>;
export type AlibabaVideoSynthesisParameters = z.infer<
  typeof AlibabaVideoSynthesisParametersSchema
>;
export type AlibabaVideoSynthesisRequestObject = z.infer<
  typeof AlibabaVideoSynthesisRequestObjectSchema
>;
export type AlibabaVideoSynthesisRequest = z.input<
  typeof AlibabaVideoSynthesisRequestSchema
>;
export type AlibabaVideoSynthesisRequestInput = AlibabaVideoSynthesisRequest;
export type AlibabaVideoSynthesisParsedRequest = z.output<
  typeof AlibabaVideoSynthesisRequestSchema
>;
export type AlibabaImageTextContent = z.infer<
  typeof AlibabaImageTextContentSchema
>;
export type AlibabaImageImageContent = z.infer<
  typeof AlibabaImageImageContentSchema
>;
export type AlibabaImageContent = z.infer<typeof AlibabaImageContentSchema>;
export type AlibabaImageGenerationMessage = z.infer<
  typeof AlibabaImageGenerationMessageSchema
>;
export type AlibabaImageGenerationInput = z.infer<
  typeof AlibabaImageGenerationInputSchema
>;
export type AlibabaColorPaletteItem = z.infer<
  typeof AlibabaColorPaletteItemSchema
>;
export type AlibabaImageGenerationParameters = z.infer<
  typeof AlibabaImageGenerationParametersSchema
>;
export type AlibabaImageGenerationRequest = z.input<
  typeof AlibabaImageGenerationRequestSchema
>;
export type AlibabaImageGenerationRequestInput = AlibabaImageGenerationRequest;
export type AlibabaImageGenerationParsedRequest = z.output<
  typeof AlibabaImageGenerationRequestSchema
>;
export type AlibabaImageReferenceSlots = z.infer<
  typeof AlibabaImageReferenceSlotsSchema
>;
// Literal ids + hatch rather than `z.infer` — see AlibabaVideoSynthesisModel.
export type AlibabaQwenImageGenerationModel =
  | (typeof QWEN_IMAGE_GENERATION_MODELS)[number]
  | (string & {});
export type AlibabaQwenImageGenerationStableModel = z.infer<
  typeof AlibabaQwenImageGenerationStableModelSchema
>;
// Literal ids + hatch rather than `z.infer` — see AlibabaVideoSynthesisModel.
export type AlibabaQwenImageEditModel =
  | (typeof QWEN_IMAGE_EDIT_MODELS)[number]
  | (string & {});
export type AlibabaQwenImageEditStableModel = z.infer<
  typeof AlibabaQwenImageEditStableModelSchema
>;
// Named members rather than `z.infer` — see AlibabaVideoSynthesisModel. The
// schema here unions the two opened schemas above, so `z.infer` over it yields
// `string | string` = bare `string`, undoing for the union exactly what the two
// member types just did for themselves.
export type AlibabaQwenImageModel =
  | AlibabaQwenImageGenerationModel
  | AlibabaQwenImageEditModel;
export type AlibabaQwenImageStableModel = z.infer<
  typeof AlibabaQwenImageStableModelSchema
>;

type AssertTrue<T extends true> = T;

// Compile-level pin for the four open-enum types above. Each carries the
// `| (string & {})` hatch, so `string extends T` is `true` for all of them by
// construction and cannot discriminate; this asks the question that can — are
// there literal members left to autocomplete? Re-point any of them at
// `z.infer<typeof …Schema>` and its literals vanish, `LiteralPart` resolves to
// `never`, and `AssertTrue` errors here. Without this, nothing in the repo
// notices: types are erased before any test runs, and every one of these ids is
// assignable both before and after the widening. Mirrors the pins in
// kie/src/zod.ts.
type LiteralPart<T> = T extends string ? (string extends T ? never : T) : never;
type StaysAutocompletable<T> = [LiteralPart<T>] extends [never] ? false : true;

export type AlibabaVideoSynthesisModelKeepsLiterals = AssertTrue<
  StaysAutocompletable<AlibabaVideoSynthesisModel>
>;
export type AlibabaQwenImageGenerationModelKeepsLiterals = AssertTrue<
  StaysAutocompletable<AlibabaQwenImageGenerationModel>
>;
export type AlibabaQwenImageEditModelKeepsLiterals = AssertTrue<
  StaysAutocompletable<AlibabaQwenImageEditModel>
>;
export type AlibabaQwenImageModelKeepsLiterals = AssertTrue<
  StaysAutocompletable<AlibabaQwenImageModel>
>;

export type AlibabaQwenImageTextSlots = z.infer<
  typeof AlibabaQwenImageTextSlotsSchema
>;
export type AlibabaQwenImageGenerationImageSlots = z.infer<
  typeof AlibabaQwenImageGenerationImageSlotsSchema
>;
export type AlibabaQwenImageEditImageSlots = z.infer<
  typeof AlibabaQwenImageEditImageSlotsSchema
>;
export type AlibabaQwenImageGenerationSlots = z.infer<
  typeof AlibabaQwenImageGenerationSlotsSchema
>;
export type AlibabaQwenImageEditSlots = z.infer<
  typeof AlibabaQwenImageEditSlotsSchema
>;
export type AlibabaQwenImageGenerationMessage = z.infer<
  typeof AlibabaQwenImageGenerationMessageSchema
>;
export type AlibabaQwenImageEditMessage = z.infer<
  typeof AlibabaQwenImageEditMessageSchema
>;
export type AlibabaQwenImageGenerationInput = z.infer<
  typeof AlibabaQwenImageGenerationInputSchema
>;
export type AlibabaQwenImageEditInput = z.infer<
  typeof AlibabaQwenImageEditInputSchema
>;
export type AlibabaQwenImageGenerationRequest = z.input<
  typeof AlibabaQwenImageGenerationRequestSchema
>;
export type AlibabaQwenImageGenerationRequestInput =
  AlibabaQwenImageGenerationRequest;
export type AlibabaQwenImageGenerationParsedRequest = z.output<
  typeof AlibabaQwenImageGenerationRequestSchema
>;
export type AlibabaQwenImageEditRequest = z.input<
  typeof AlibabaQwenImageEditRequestSchema
>;
export type AlibabaQwenImageEditRequestInput = AlibabaQwenImageEditRequest;
export type AlibabaQwenImageEditParsedRequest = z.output<
  typeof AlibabaQwenImageEditRequestSchema
>;
export type AlibabaMultimodalGenerationMessage = z.infer<
  typeof AlibabaMultimodalGenerationMessageSchema
>;
export type AlibabaMultimodalGenerationInput = z.infer<
  typeof AlibabaMultimodalGenerationInputSchema
>;
export type AlibabaMultimodalGenerationParameters = z.infer<
  typeof AlibabaMultimodalGenerationParametersSchema
>;
export type AlibabaMultimodalGenerationRequest = z.input<
  typeof AlibabaMultimodalGenerationRequestSchema
>;
export type AlibabaMultimodalGenerationRequestInput =
  AlibabaMultimodalGenerationRequest;
export type AlibabaMultimodalGenerationParsedRequest = z.output<
  typeof AlibabaMultimodalGenerationRequestSchema
>;
export type AlibabaOptions = z.infer<typeof AlibabaOptionsSchema>;

// ---------------------------------------------------------------------------
// Response sub-schemas (chat, image-gen, multimodal, video tasks, uploads)
// ---------------------------------------------------------------------------

export const AlibabaRoleSchema = z.enum([
  "system",
  "user",
  "assistant",
  "tool",
]);

export const AlibabaFinishReasonSchema = z
  .enum(["stop", "length", "tool_calls", "content_filter", "null"])
  .or(z.string());

export const AlibabaTaskStatusSchema = z.enum([
  "PENDING",
  "RUNNING",
  "SUSPENDED",
  "SUCCEEDED",
  "FAILED",
  "CANCELED",
  "UNKNOWN",
]);

// -- Chat response ----------------------------------------------------------

export const AlibabaChatResponseMessageSchema = z.object({
  role: AlibabaRoleSchema,
  content: z.string().nullable(),
  tool_calls: z.array(AlibabaToolCallSchema).optional(),
});

export const AlibabaChatChoiceSchema = z.object({
  index: z.number().int(),
  message: AlibabaChatResponseMessageSchema,
  finish_reason: AlibabaFinishReasonSchema.nullable(),
});

export const AlibabaUsageSchema = z.object({
  prompt_tokens: z.number().int(),
  completion_tokens: z.number().int(),
  total_tokens: z.number().int(),
});

export const AlibabaChatResponseSchema = z.object({
  id: z.string(),
  object: z.string(),
  created: z.number(),
  model: z.string(),
  choices: z.array(AlibabaChatChoiceSchema),
  usage: AlibabaUsageSchema.optional(),
});

// -- Streaming response -----------------------------------------------------

export const AlibabaChatStreamDeltaSchema = z.object({
  role: AlibabaRoleSchema.optional(),
  content: z.string().nullable().optional(),
  tool_calls: z.array(AlibabaToolCallSchema).optional(),
});

export const AlibabaChatStreamChoiceSchema = z.object({
  index: z.number().int(),
  delta: AlibabaChatStreamDeltaSchema,
  finish_reason: AlibabaFinishReasonSchema.nullable(),
});

export const AlibabaChatStreamChunkSchema = z.object({
  id: z.string(),
  object: z.string(),
  created: z.number(),
  model: z.string(),
  choices: z.array(AlibabaChatStreamChoiceSchema),
  usage: AlibabaUsageSchema.optional(),
});

// -- Models -----------------------------------------------------------------

export const AlibabaModelSchema = z.object({
  id: z.string(),
  object: z.string(),
  created: z.number(),
  owned_by: z.string(),
});

export const AlibabaModelListResponseSchema = z.object({
  object: z.string(),
  data: z.array(AlibabaModelSchema),
  first_id: z.string(),
  last_id: z.string(),
  has_more: z.boolean(),
});

// -- Image generation (Wan 2.7 — async) -------------------------------------

export const AlibabaImageGenerationContentSchema = z.object({
  type: z.literal("image"),
  image: z.string(),
});

export const AlibabaImageGenerationResultMessageSchema = z.object({
  role: z.literal("assistant"),
  content: z.array(AlibabaImageGenerationContentSchema),
});

export const AlibabaImageGenerationChoiceSchema = z.object({
  finish_reason: AlibabaFinishReasonSchema,
  message: AlibabaImageGenerationResultMessageSchema,
});

export const AlibabaImageGenerationSubmitOutputSchema = z.object({
  task_id: z.string(),
  task_status: AlibabaTaskStatusSchema,
});

export const AlibabaImageGenerationSubmitResponseSchema = z.object({
  output: AlibabaImageGenerationSubmitOutputSchema,
  request_id: z.string(),
});

// -- Multimodal generation (Qwen image editing — sync) ----------------------

export const AlibabaMultimodalGenerationImagePartSchema = z.object({
  image: z.string(),
});

export const AlibabaMultimodalGenerationResultMessageSchema = z.object({
  role: z.literal("assistant"),
  content: z.array(AlibabaMultimodalGenerationImagePartSchema),
});

export const AlibabaMultimodalGenerationChoiceSchema = z.object({
  finish_reason: AlibabaFinishReasonSchema,
  message: AlibabaMultimodalGenerationResultMessageSchema,
});

export const AlibabaMultimodalGenerationOutputSchema = z.object({
  choices: z.array(AlibabaMultimodalGenerationChoiceSchema),
});

export const AlibabaMultimodalGenerationUsageSchema = z.object({
  image_count: z.number().int().optional(),
  width: z.number().int().optional(),
  height: z.number().int().optional(),
  input_tokens: z.number().int().optional(),
  output_tokens: z.number().int().optional(),
  characters: z.number().int().optional(),
});

export const AlibabaMultimodalGenerationResponseSchema = z.object({
  output: AlibabaMultimodalGenerationOutputSchema,
  usage: AlibabaMultimodalGenerationUsageSchema.optional(),
  request_id: z.string(),
});

// -- Video synthesis (native DashScope /api/v1) -----------------------------

export const AlibabaVideoSynthesisSubmitOutputSchema = z.object({
  task_id: z.string(),
  task_status: AlibabaTaskStatusSchema,
});

export const AlibabaVideoSynthesisSubmitResponseSchema = z.object({
  output: AlibabaVideoSynthesisSubmitOutputSchema,
  request_id: z.string(),
});

export const AlibabaTaskOutputSchema = z.object({
  task_id: z.string(),
  task_status: AlibabaTaskStatusSchema,
  submit_time: z.string().optional(),
  scheduled_time: z.string().optional(),
  end_time: z.string().optional(),
  video_url: z.string().optional(),
  code: z.string().optional(),
  message: z.string().optional(),
  orig_prompt: z.string().optional(),
  actual_prompt: z.string().optional(),
  finished: z.boolean().optional(),
  choices: z.array(AlibabaImageGenerationChoiceSchema).optional(),
});

export const AlibabaTaskUsageSchema = z.object({
  duration: z.number().optional(),
  input_video_duration: z.number().optional(),
  output_video_duration: z.number().optional(),
  SR: z.number().optional(),
  video_count: z.number().int().optional(),
  image_count: z.number().int().optional(),
  size: z.string().optional(),
  input_tokens: z.number().int().optional(),
  output_tokens: z.number().int().optional(),
  total_tokens: z.number().int().optional(),
});

export const AlibabaTaskStatusResponseSchema = z.object({
  model: z.string().optional(),
  output: AlibabaTaskOutputSchema,
  usage: AlibabaTaskUsageSchema.optional(),
  request_id: z.string(),
});

// -- Upload policy (native DashScope /api/v1/uploads) -----------------------

export const AlibabaUploadPolicyDataSchema = z.object({
  policy: z.string(),
  signature: z.string(),
  upload_dir: z.string(),
  upload_host: z.string(),
  expire_in_seconds: z.number(),
  oss_access_key_id: z.string(),
  x_oss_object_acl: z.string(),
  x_oss_forbid_overwrite: z.string(),
});

export const AlibabaUploadPolicyResponseSchema = z.object({
  data: AlibabaUploadPolicyDataSchema,
  request_id: z.string(),
});

// -- Inferred response types -----------------------------------------------

export type AlibabaRole = z.infer<typeof AlibabaRoleSchema>;
export type AlibabaFinishReason = z.infer<typeof AlibabaFinishReasonSchema>;
export type AlibabaTaskStatus = z.infer<typeof AlibabaTaskStatusSchema>;
export type AlibabaChatResponseMessage = z.infer<
  typeof AlibabaChatResponseMessageSchema
>;
export type AlibabaChatChoice = z.infer<typeof AlibabaChatChoiceSchema>;
export type AlibabaUsage = z.infer<typeof AlibabaUsageSchema>;
export type AlibabaChatResponse = z.infer<typeof AlibabaChatResponseSchema>;
export type AlibabaChatStreamDelta = z.infer<
  typeof AlibabaChatStreamDeltaSchema
>;
export type AlibabaChatStreamChoice = z.infer<
  typeof AlibabaChatStreamChoiceSchema
>;
export type AlibabaChatStreamChunk = z.infer<
  typeof AlibabaChatStreamChunkSchema
>;
export type AlibabaModel = z.infer<typeof AlibabaModelSchema>;
export type AlibabaModelListResponse = z.infer<
  typeof AlibabaModelListResponseSchema
>;
export type AlibabaImageGenerationContent = z.infer<
  typeof AlibabaImageGenerationContentSchema
>;
export type AlibabaImageGenerationResultMessage = z.infer<
  typeof AlibabaImageGenerationResultMessageSchema
>;
export type AlibabaImageGenerationChoice = z.infer<
  typeof AlibabaImageGenerationChoiceSchema
>;
export type AlibabaImageGenerationSubmitOutput = z.infer<
  typeof AlibabaImageGenerationSubmitOutputSchema
>;
export type AlibabaImageGenerationSubmitResponse = z.infer<
  typeof AlibabaImageGenerationSubmitResponseSchema
>;
export type AlibabaMultimodalGenerationImagePart = z.infer<
  typeof AlibabaMultimodalGenerationImagePartSchema
>;
export type AlibabaMultimodalGenerationResultMessage = z.infer<
  typeof AlibabaMultimodalGenerationResultMessageSchema
>;
export type AlibabaMultimodalGenerationChoice = z.infer<
  typeof AlibabaMultimodalGenerationChoiceSchema
>;
export type AlibabaMultimodalGenerationOutput = z.infer<
  typeof AlibabaMultimodalGenerationOutputSchema
>;
export type AlibabaMultimodalGenerationUsage = z.infer<
  typeof AlibabaMultimodalGenerationUsageSchema
>;
export type AlibabaMultimodalGenerationResponse = z.infer<
  typeof AlibabaMultimodalGenerationResponseSchema
>;
export type AlibabaVideoSynthesisSubmitOutput = z.infer<
  typeof AlibabaVideoSynthesisSubmitOutputSchema
>;
export type AlibabaVideoSynthesisSubmitResponse = z.infer<
  typeof AlibabaVideoSynthesisSubmitResponseSchema
>;
export type AlibabaTaskOutput = z.infer<typeof AlibabaTaskOutputSchema>;
export type AlibabaTaskUsage = z.infer<typeof AlibabaTaskUsageSchema>;
export type AlibabaTaskStatusResponse = z.infer<
  typeof AlibabaTaskStatusResponseSchema
>;
export type AlibabaUploadPolicyData = z.infer<
  typeof AlibabaUploadPolicyDataSchema
>;
export type AlibabaUploadPolicyResponse = z.infer<
  typeof AlibabaUploadPolicyResponseSchema
>;

// ---------------------------------------------------------------------------
// DashScope WebSocket inference: wss://dashscope.aliyuncs.com/api-ws/v1/inference
// Fun-ASR-Realtime and Qwen-Audio-ASR (task_group audio, task asr, function
// recognition)
// ---------------------------------------------------------------------------

// Dated snapshots and variants ship on DashScope's own cadence, so the id
// stays open to the family grammar; `fun-asr` (file transcription) is not
// served on this socket and does not match.
export const AlibabaFunAsrRealtimeModelAliasSchema = z
  .string()
  .regex(/^fun-asr(?:-[a-z0-9]+)*-realtime(?:-\d{4}-\d{2}-\d{2})?$/);

export const AlibabaFunAsrRealtimeModelSchema = z
  .enum([
    "fun-asr-realtime",
    "fun-asr-realtime-2026-02-28",
    "fun-asr-flash-8k-realtime",
    "fun-asr-flash-8k-realtime-2026-01-28",
  ])
  .or(AlibabaFunAsrRealtimeModelAliasSchema);

export const AlibabaFunAsrRealtimeFormatSchema = z.enum([
  "pcm",
  "wav",
  "mp3",
  "opus",
  "speex",
  "aac",
  "amr",
]);

export const AlibabaFunAsrRealtimeParametersSchema = z.object({
  format: AlibabaFunAsrRealtimeFormatSchema,
  sample_rate: z.number().int().positive(),
  vocabulary_id: z.string().optional(),
  language_hints: z.array(z.string()).optional(),
  max_sentence_silence: z.number().int().min(200).max(6000).optional(),
  multi_threshold_mode_enabled: z.boolean().optional(),
  heartbeat: z.boolean().optional(),
  speech_noise_threshold: z.number().min(-1).max(1).optional(),
  special_word_filter: z.string().optional(),
});

export const AlibabaFunAsrRealtimeContextMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.array(
    z.object({ type: z.enum(["input_text", "text"]), text: z.string() })
  ),
});

export const AlibabaFunAsrRealtimeInputSchema = z.object({
  context: z.array(AlibabaFunAsrRealtimeContextMessageSchema).optional(),
});

export const AlibabaFunAsrRealtimeRunTaskPayloadSchema = z.object({
  task_group: z.literal("audio"),
  task: z.literal("asr"),
  function: z.literal("recognition"),
  model: AlibabaFunAsrRealtimeModelSchema,
  parameters: AlibabaFunAsrRealtimeParametersSchema,
  input: AlibabaFunAsrRealtimeInputSchema,
});

// Qwen-Audio-ASR-Message (task_group audio, task asr, function recognition)
// shares the socket and the run-task / finish-task envelope with
// Fun-ASR-Realtime but documents its own parameters: 16 kHz only, VAD model
// choice, instant hot words, dialect and filler-word switches, and a
// role-paired conversation context. Versions and dated snapshots ship on
// DashScope's own cadence, so the id stays open to the family grammar.
export const AlibabaQwenAsrMessageModelAliasSchema = z
  .string()
  .regex(
    /^qwen-audio-\d+(?:\.\d+)?-asr(?:-[a-z0-9]+)*-message(?:-\d{4}-\d{2}-\d{2})?$/
  );

export const AlibabaQwenAsrMessageModelSchema = z
  .enum(["qwen-audio-3.1-asr-flash-message"])
  .or(AlibabaQwenAsrMessageModelAliasSchema);

export const AlibabaQwenAsrMessageLanguageSchema = z.enum([
  "zh",
  "en",
  "ja",
  "ko",
  "vi",
  "th",
  "id",
  "ms",
  "tl",
  "hi",
  "ar",
  "fr",
  "de",
  "es",
  "pt",
  "ru",
  "it",
  "nl",
  "sv",
  "da",
  "fi",
  "no",
  "el",
  "pl",
  "cs",
  "hu",
  "ro",
  "bg",
  "hr",
  "sk",
]);

export const AlibabaQwenAsrMessageParametersSchema = z.object({
  format: AlibabaFunAsrRealtimeFormatSchema,
  sample_rate: z.literal(16000),
  disfluency_removal_enabled: z.boolean().optional(),
  intermediate_result_enabled: z.boolean().optional(),
  keep_dialect: z.boolean().optional(),
  vad_model: z.enum(["near_meeting_16k", "far_field_meeting_16k"]).optional(),
  max_sentence_silence: z.number().int().min(200).max(6000).optional(),
  speech_noise_threshold: z.number().min(-1).max(1).optional(),
  vocabulary_id: z.string().optional(),
  // Instant hot words: weight 1-5, or 50 for a super hot word.
  vocabulary: z
    .record(
      z.string(),
      z.union([z.number().int().min(1).max(5), z.literal(50)])
    )
    .optional(),
  language_hints: z.array(AlibabaQwenAsrMessageLanguageSchema).optional(),
  heartbeat: z.boolean().optional(),
});

// A user turn carries `input_text` (earlier recognition results or a domain
// word list); an assistant turn carries `text` (the LLM's earlier replies).
export const AlibabaQwenAsrMessageContextMessageSchema = z.discriminatedUnion(
  "role",
  [
    z.object({
      role: z.literal("user"),
      content: z.array(
        z.object({ type: z.literal("input_text"), text: z.string() })
      ),
    }),
    z.object({
      role: z.literal("assistant"),
      content: z.array(z.object({ type: z.literal("text"), text: z.string() })),
    }),
  ]
);

export const AlibabaQwenAsrMessageInputSchema = z.object({
  context: z.array(AlibabaQwenAsrMessageContextMessageSchema).optional(),
});

export const AlibabaQwenAsrMessageRunTaskPayloadSchema = z.object({
  task_group: z.literal("audio"),
  task: z.literal("asr"),
  function: z.literal("recognition"),
  model: AlibabaQwenAsrMessageModelSchema,
  parameters: AlibabaQwenAsrMessageParametersSchema,
  input: AlibabaQwenAsrMessageInputSchema,
});

// Qwen-Audio-ASR-Streaming accepts the Fun-ASR audio formats, sample rates
// and segmentation controls, with the same context turns as ASR-Message.
export const AlibabaQwenAsrStreamingModelAliasSchema = z
  .string()
  .regex(
    /^qwen-audio-\d+(?:\.\d+)?-asr(?:-[a-z0-9]+)*-streaming(?:-\d{4}-\d{2}-\d{2})?$/
  );

export const AlibabaQwenAsrStreamingModelSchema = z
  .enum(["qwen-audio-4-asr-streaming"])
  .or(AlibabaQwenAsrStreamingModelAliasSchema);

export const AlibabaQwenAsrStreamingParametersSchema =
  AlibabaFunAsrRealtimeParametersSchema.extend({
    keep_dialect: z.boolean().optional(),
    vocabulary: z
      .record(z.string(), z.literal([1, 2, 3, 4, 5, 50]))
      .refine(
        (words) =>
          Object.values(words).filter((weight) => weight === 50).length <= 50,
        "At most 50 hot words may have weight 50"
      )
      .optional(),
    intermediate_result_enabled: z.boolean().optional(),
    disfluency_removal_enabled: z.boolean().optional(),
    smooth_level: z.literal([1, 2, 3, 4]).optional(),
    smooth_prompt: z.string().optional(),
    speaker_diarization_enabled: z
      .boolean()
      .describe("Invitation only")
      .optional(),
  })
    .refine(
      (p) => !p.disfluency_removal_enabled || !p.speaker_diarization_enabled,
      {
        path: ["speaker_diarization_enabled"],
        message:
          "Speaker diarization cannot be combined with disfluency removal",
      }
    )
    .refine(
      (p) =>
        !p.disfluency_removal_enabled ||
        p.smooth_level === undefined ||
        !p.smooth_prompt?.trim(),
      {
        path: ["smooth_prompt"],
        message:
          "Choose smooth_level or smooth_prompt when disfluency removal is enabled",
      }
    );

export const AlibabaQwenAsrStreamingInputSchema =
  AlibabaQwenAsrMessageInputSchema;

export const AlibabaQwenAsrStreamingRunTaskPayloadSchema =
  AlibabaQwenAsrMessageRunTaskPayloadSchema.extend({
    model: AlibabaQwenAsrStreamingModelSchema,
    parameters: AlibabaQwenAsrStreamingParametersSchema,
  });

export const AlibabaInferenceRunTaskRequestSchema = z.object({
  header: z.object({
    action: z.literal("run-task"),
    task_id: z.string().min(1),
    streaming: z.literal("duplex"),
  }),
  payload: z.union([
    AlibabaFunAsrRealtimeRunTaskPayloadSchema,
    AlibabaQwenAsrMessageRunTaskPayloadSchema,
    AlibabaQwenAsrStreamingRunTaskPayloadSchema,
  ]),
});

// Qwen-Audio-ASR-Message and ASR-Streaming replace context mid-task.
export const AlibabaInferenceContinueTaskRequestSchema = z.object({
  header: z.object({
    action: z.literal("continue-task"),
    task_id: z.string().min(1),
    streaming: z.literal("duplex"),
  }),
  payload: z.object({ input: AlibabaQwenAsrMessageInputSchema }),
});

export type AlibabaFunAsrRealtimeModel = z.infer<
  typeof AlibabaFunAsrRealtimeModelSchema
>;
export type AlibabaFunAsrRealtimeFormat = z.infer<
  typeof AlibabaFunAsrRealtimeFormatSchema
>;
export type AlibabaFunAsrRealtimeParameters = z.infer<
  typeof AlibabaFunAsrRealtimeParametersSchema
>;
export type AlibabaFunAsrRealtimeContextMessage = z.infer<
  typeof AlibabaFunAsrRealtimeContextMessageSchema
>;
export type AlibabaFunAsrRealtimeInput = z.infer<
  typeof AlibabaFunAsrRealtimeInputSchema
>;
export type AlibabaFunAsrRealtimeRunTaskPayload = z.infer<
  typeof AlibabaFunAsrRealtimeRunTaskPayloadSchema
>;
export type AlibabaQwenAsrMessageModel = z.infer<
  typeof AlibabaQwenAsrMessageModelSchema
>;
export type AlibabaQwenAsrMessageLanguage = z.infer<
  typeof AlibabaQwenAsrMessageLanguageSchema
>;
export type AlibabaQwenAsrMessageParameters = z.infer<
  typeof AlibabaQwenAsrMessageParametersSchema
>;
export type AlibabaQwenAsrMessageContextMessage = z.infer<
  typeof AlibabaQwenAsrMessageContextMessageSchema
>;
export type AlibabaQwenAsrMessageInput = z.infer<
  typeof AlibabaQwenAsrMessageInputSchema
>;
export type AlibabaQwenAsrMessageRunTaskPayload = z.infer<
  typeof AlibabaQwenAsrMessageRunTaskPayloadSchema
>;
export type AlibabaQwenAsrStreamingModel = z.infer<
  typeof AlibabaQwenAsrStreamingModelSchema
>;
export type AlibabaQwenAsrStreamingParameters = z.infer<
  typeof AlibabaQwenAsrStreamingParametersSchema
>;
export type AlibabaQwenAsrStreamingInput = z.infer<
  typeof AlibabaQwenAsrStreamingInputSchema
>;
export type AlibabaQwenAsrStreamingRunTaskPayload = z.infer<
  typeof AlibabaQwenAsrStreamingRunTaskPayloadSchema
>;
export type AlibabaInferenceRunTaskRequest = z.infer<
  typeof AlibabaInferenceRunTaskRequestSchema
>;
export type AlibabaInferenceContinueTaskRequest = z.infer<
  typeof AlibabaInferenceContinueTaskRequestSchema
>;

// ---------------------------------------------------------------------------
// Non-real-time speech recognition (native DashScope /api/v1)
// POST /api/v1/services/aigc/multimodal-generation/generation — Qwen-Audio-ASR
//
// Shares its URL with the Qwen image models above and nothing else: the
// request carries audio and conversation turns, and the answer sits at the top
// level of the response instead of under `output`.
// ---------------------------------------------------------------------------

// Snapshots and tiers ship on DashScope's own cadence, so the id stays open to
// the family grammar from version 4 on. The 3.x ids answer under `output` in
// another shape. `-streaming` and `-message` ids run on the inference
// WebSocket and `-filetrans` ids on the asynchronous transcription route.
//
// The static type keeps the family prefix, because that is what lets the
// overloads of `multimodalGeneration.generation` tell a speech request from an
// image one. `abort` keeps the error paths of the two families apart, as it
// does for the image aliases.
type QwenAudioAsrModelId = `qwen-audio-${string}-asr${string}`;
export const AlibabaQwenAudioAsrModelAliasSchema = z
  .string()
  .regex(
    /^qwen-audio-(?:[4-9]|[1-9]\d+)(?:\.\d+)?-asr(?:-(?!(?:streaming|message|filetrans)(?:-|$))[a-z0-9]+)*$/,
    {
      error:
        "Expected qwen-audio-4-asr or a later non-streaming qwen-audio ASR id",
      abort: true,
    }
  ) as unknown as z.ZodType<QwenAudioAsrModelId, QwenAudioAsrModelId>;

export const AlibabaQwenAudioAsrModelSchema = z
  .enum(["qwen-audio-4-asr"])
  .or(AlibabaQwenAudioAsrModelAliasSchema);

export const AlibabaQwenAudioAsrFormatSchema = z.enum([
  "aac",
  "amr",
  "avi",
  "flac",
  "flv",
  "m4a",
  "mkv",
  "mov",
  "mp3",
  "mp4",
  "mpeg",
  "ogg",
  "opus",
  "wav",
  "webm",
  "wma",
  "wmv",
]);

export const AlibabaQwenAudioAsrLanguageSchema = z.enum([
  ...AlibabaQwenAsrMessageLanguageSchema.options,
  "tr",
  "fa",
  "mr",
  "ml",
  "ne",
  "ky",
  "az",
  "ka",
  "hy",
  "sl",
  "sq",
  "et",
  "lv",
  "lt",
  "ca",
  "eu",
  "gl",
  "or",
  "dv",
  "as",
  "kmr",
  "tig",
  "fy",
  "ba",
  "be",
  "tt",
  "ia",
  "mhr",
  "tok",
]);

export const AlibabaQwenAudioAsrAudioPartSchema = z.object({
  type: z.literal("input_audio"),
  input_audio: z.object({
    data: z
      .string()
      .min(1)
      .describe(
        "Public URL (up to 2 GB) or Base64 data URI (request body up to 10 MB) of up to 5 minutes of audio"
      ),
  }),
});

// A user turn carries audio or `input_text` context (an earlier transcript or
// a list of domain terms); an assistant turn carries `text` (an earlier model
// reply).
export const AlibabaQwenAudioAsrMessageSchema = z.discriminatedUnion("role", [
  z.object({
    role: z.literal("user"),
    content: z
      .array(
        z.discriminatedUnion("type", [
          AlibabaQwenAudioAsrAudioPartSchema,
          z.object({ type: z.literal("input_text"), text: z.string() }),
        ])
      )
      .min(1),
  }),
  z.object({
    role: z.literal("assistant"),
    content: z
      .array(z.object({ type: z.literal("text"), text: z.string() }))
      .min(1),
  }),
]);

export const AlibabaQwenAudioAsrInputSchema = z.object({
  messages: z
    .array(AlibabaQwenAudioAsrMessageSchema)
    .min(1)
    .refine(
      (messages) => {
        const audio = messages.flatMap((message, index) =>
          message.content.flatMap((part) =>
            part.type === "input_audio" ? [index] : []
          )
        );
        return audio.length === 1 && audio[0] === messages.length - 1;
      },
      {
        message:
          "Send exactly one input_audio part, in the last message; context turns come before it",
      }
    ),
});

export const AlibabaQwenAudioAsrParametersSchema = z.object({
  format: AlibabaQwenAudioAsrFormatSchema,
  // Documented as a string, unlike the WebSocket models' number.
  sample_rate: z
    .string()
    .regex(/^[1-9]\d*$/)
    .describe('Audio sample rate in Hz, as a string such as "16000"')
    .optional(),
  acoustic_scene: z
    .enum(["far_field", "near_field"])
    .describe(
      "far_field (the default) for a room microphone, near_field for close speech such as a phone call"
    )
    .optional(),
  diarization_enabled: z
    .boolean()
    .describe(
      "Label the speakers of mono audio; read sentences[].speaker_id in the response"
    )
    .optional(),
  keep_dialect: z.boolean().optional(),
  language_hints: z
    .array(AlibabaQwenAudioAsrLanguageSchema)
    .describe("Only the first four codes take effect")
    .optional(),
  vocabulary_id: z.string().optional(),
  // Instant hot words: weight 1-5, or 50 for up to 50 super hot words.
  vocabulary: AlibabaQwenAsrStreamingParametersSchema.shape.vocabulary,
});

export const AlibabaQwenAudioAsrRequestSchema = z.object({
  model: AlibabaQwenAudioAsrModelSchema,
  input: AlibabaQwenAudioAsrInputSchema,
  parameters: AlibabaQwenAudioAsrParametersSchema,
});

// Everything multimodalGeneration.generation accepts: what `apicity describe`
// shows and what a payload of either family validates against. The image
// request schema stays the image one.
export const AlibabaMultimodalGenerationEndpointSchema = z.union([
  AlibabaMultimodalGenerationRequestSchema,
  AlibabaQwenAudioAsrRequestSchema,
]);

export const AlibabaQwenAudioAsrWordSchema = z.object({
  begin_time: z.number().int(),
  end_time: z.number().int().nullable(),
  text: z.string(),
  punctuation: z.string().optional(),
  fixed: z.boolean().optional(),
  speaker_id: z.number().int().nullable().optional(),
});

export const AlibabaQwenAudioAsrSentenceSchema = z.object({
  sentence_id: z.number().int(),
  begin_time: z.number().int(),
  end_time: z.number().int().nullable(),
  text: z.string(),
  channel_id: z.number().int().optional(),
  speaker_id: z.number().int().nullable().optional(),
  sentence_end: z.boolean().optional(),
  words: z.array(AlibabaQwenAudioAsrWordSchema).optional(),
});

// Only `duration` is billed: the whole audio in seconds, silence included.
// `input_tokens` counts the free context and `output_tokens` is always 0.
export const AlibabaQwenAudioAsrUsageSchema = z.object({
  duration: z.number().int(),
  input_tokens: z.number().int().optional(),
  output_tokens: z.number().int().optional(),
  total_tokens: z.number().int().optional(),
});

export const AlibabaQwenAudioAsrResponseSchema = z.object({
  text: z.string(),
  sentence: AlibabaQwenAudioAsrSentenceSchema.optional(),
  // With diarization_enabled only.
  sentences: z.array(AlibabaQwenAudioAsrSentenceSchema).optional(),
  usage: AlibabaQwenAudioAsrUsageSchema.optional(),
  request_id: z.string().optional(),
});

export type AlibabaQwenAudioAsrModel = z.infer<
  typeof AlibabaQwenAudioAsrModelSchema
>;
export type AlibabaQwenAudioAsrFormat = z.infer<
  typeof AlibabaQwenAudioAsrFormatSchema
>;
export type AlibabaQwenAudioAsrLanguage = z.infer<
  typeof AlibabaQwenAudioAsrLanguageSchema
>;
export type AlibabaQwenAudioAsrMessage = z.infer<
  typeof AlibabaQwenAudioAsrMessageSchema
>;
export type AlibabaQwenAudioAsrInput = z.infer<
  typeof AlibabaQwenAudioAsrInputSchema
>;
export type AlibabaQwenAudioAsrParameters = z.infer<
  typeof AlibabaQwenAudioAsrParametersSchema
>;
export type AlibabaQwenAudioAsrRequest = z.input<
  typeof AlibabaQwenAudioAsrRequestSchema
>;
export type AlibabaQwenAudioAsrWord = z.infer<
  typeof AlibabaQwenAudioAsrWordSchema
>;
export type AlibabaQwenAudioAsrSentence = z.infer<
  typeof AlibabaQwenAudioAsrSentenceSchema
>;
export type AlibabaQwenAudioAsrUsage = z.infer<
  typeof AlibabaQwenAudioAsrUsageSchema
>;
export type AlibabaQwenAudioAsrResponse = z.infer<
  typeof AlibabaQwenAudioAsrResponseSchema
>;

// ---------------------------------------------------------------------------
// Non-real-time speech synthesis (native DashScope /api/v1)
// POST /api/v1/services/audio/tts/SpeechSynthesizer — Qwen-Audio-TTS
// ---------------------------------------------------------------------------

// Qwen-Audio-TTS ids ship on DashScope's own cadence (3.0 and 3.1 tiers, then
// 4, plus dated snapshots), so the id stays open to the family grammar. CosyVoice and
// Qwen3-TTS share the route but not this request shape and do not match.
export const AlibabaQwenAudioTtsModelAliasSchema = z
  .string()
  .regex(
    /^qwen-audio-\d+(?:\.\d+)?-tts(?:-[a-z0-9]+)*(?:-\d{4}-\d{2}-\d{2})?$/
  );

export const AlibabaQwenAudioTtsModelSchema = z
  .enum([
    "qwen-audio-4-tts",
    "qwen-audio-3.1-tts-plus",
    "qwen-audio-3.1-tts-flash",
  ])
  .or(AlibabaQwenAudioTtsModelAliasSchema);

export const AlibabaSpeechSynthesizerFormatSchema = z.enum([
  "mp3",
  "pcm",
  "wav",
  "opus",
]);

// opus accepts 8000, 12000, 16000, 24000 and 48000 only.
export const AlibabaSpeechSynthesizerSampleRateSchema = z.union([
  z.literal(8000),
  z.literal(12000),
  z.literal(16000),
  z.literal(22050),
  z.literal(24000),
  z.literal(44100),
  z.literal(48000),
]);

// qwen-audio-4-tts only. `prosody` (the default) favours natural flow and is
// the only mode for system voices; `similarity` keeps a cloned voice closest to
// its reference recording.
export const AlibabaSpeechSynthesizerSpeechModeSchema = z.enum([
  "prosody",
  "similarity",
]);

export const AlibabaSpeechSynthesizerHotFixSchema = z.object({
  // Each entry maps a word to its Pinyin pronunciation.
  pronunciation: z.array(z.record(z.string(), z.string())).optional(),
  // Each entry maps source text to the text read in its place.
  replace: z.array(z.record(z.string(), z.string())).optional(),
});

export const AlibabaSpeechSynthesizerInputSchema = z.object({
  // qwen-audio-3.1-tts-flash bills input and output tokens; character-billed
  // models (qwen-audio-4-tts, qwen-audio-3.1-tts-plus) bill characters (a
  // Chinese character counts as 2, any other as 1; SSML tags are not counted).
  text: z.string().min(1),
  // A system voice listed for the model, or a cloned or designed voice id
  // created for this same target model.
  voice: z.string().min(1),
  // The next four fields apply only to qwen-audio-4-tts. No rule here checks
  // `model`: the API decides what it does with them on another model.
  speaker_timbre: z
    .string()
    .min(1)
    .optional()
    .describe(
      "qwen-audio-4-tts only: the cloned voice id that gives the timbre; defaults to the timbre of voice. System voices are not supported."
    ),
  speaker_prosody: z
    .string()
    .min(1)
    .optional()
    .describe(
      "qwen-audio-4-tts only: the cloned voice id that gives the speaking style, intonation and rhythm; defaults to the prosody of voice. System voices are not supported."
    ),
  speech_mode: AlibabaSpeechSynthesizerSpeechModeSchema.optional().describe(
    "qwen-audio-4-tts only: prosody (default) favours natural flow; similarity stays closest to the reference recording and needs a cloned voice."
  ),
  duration: z
    .number()
    .min(0)
    .max(60)
    .optional()
    .describe(
      "qwen-audio-4-tts only: target length of the whole audio in seconds, up to 60, fractions allowed; 0 is the same as leaving it out. rate applies after it."
    ),
  format: AlibabaSpeechSynthesizerFormatSchema.optional(),
  sample_rate: AlibabaSpeechSynthesizerSampleRateSchema.optional(),
  // kbps; applies only when format is opus.
  bit_rate: z.number().int().min(6).max(510).optional(),
  volume: z.number().int().min(0).max(100).optional(),
  rate: z.number().min(0.5).max(2).optional(),
  pitch: z.number().min(0.5).max(2).optional(),
  enable_ssml: z.boolean().optional(),
  // Streaming (SSE) output only.
  word_timestamp_enabled: z.boolean().optional(),
  seed: z.number().int().min(0).max(65535).optional(),
  // Only the first code takes effect, e.g. ["en"].
  language_hints: z.array(z.string()).optional(),
  instruction: z.string().optional(),
  enable_aigc_tag: z.boolean().optional(),
  // Apply only when enable_aigc_tag is true.
  aigc_propagator: z.string().optional(),
  aigc_propagate_id: z.string().optional(),
  hot_fix: AlibabaSpeechSynthesizerHotFixSchema.optional(),
  enable_llm_tn: z
    .boolean()
    .optional()
    .describe(
      "Whether an LLM decides how numbers, units and other expressions are read aloud (default true, which increases time to the first audio chunk); false disables LLM-based text normalization."
    ),
  enable_markdown_filter: z.boolean().optional(),
});

export const AlibabaSpeechSynthesizerRequestSchema = z.object({
  model: AlibabaQwenAudioTtsModelSchema,
  input: AlibabaSpeechSynthesizerInputSchema,
});

export const AlibabaSpeechSynthesizerAudioSchema = z.object({
  // Empty in a non-streaming response; download the audio from `url`.
  data: z.string().optional(),
  // The complete audio file, valid for 24 hours.
  url: z.string().optional(),
  id: z.string().optional(),
  expires_at: z.number().int().optional(),
});

export const AlibabaSpeechSynthesizerOutputSchema = z.object({
  finish_reason: z.string().optional(),
  audio: AlibabaSpeechSynthesizerAudioSchema.optional(),
});

// qwen-audio-3.1-tts-flash bills `input_tokens` and `output_tokens`;
// character-billed models (qwen-audio-4-tts, qwen-audio-3.1-tts-plus) bill
// `characters` and report the token fields alongside.
export const AlibabaSpeechSynthesizerUsageSchema = z.object({
  input_tokens: z.number().int().optional(),
  output_tokens: z.number().int().optional(),
  total_tokens: z.number().int().optional(),
  characters: z.number().int().optional(),
});

export const AlibabaSpeechSynthesizerResponseSchema = z.object({
  output: AlibabaSpeechSynthesizerOutputSchema,
  usage: AlibabaSpeechSynthesizerUsageSchema.optional(),
  request_id: z.string(),
});

export type AlibabaQwenAudioTtsModel = z.infer<
  typeof AlibabaQwenAudioTtsModelSchema
>;
export type AlibabaSpeechSynthesizerFormat = z.infer<
  typeof AlibabaSpeechSynthesizerFormatSchema
>;
export type AlibabaSpeechSynthesizerSampleRate = z.infer<
  typeof AlibabaSpeechSynthesizerSampleRateSchema
>;
export type AlibabaSpeechSynthesizerSpeechMode = z.infer<
  typeof AlibabaSpeechSynthesizerSpeechModeSchema
>;
export type AlibabaSpeechSynthesizerHotFix = z.infer<
  typeof AlibabaSpeechSynthesizerHotFixSchema
>;
export type AlibabaSpeechSynthesizerInput = z.infer<
  typeof AlibabaSpeechSynthesizerInputSchema
>;
export type AlibabaSpeechSynthesizerRequest = z.input<
  typeof AlibabaSpeechSynthesizerRequestSchema
>;
export type AlibabaSpeechSynthesizerParsedRequest = z.output<
  typeof AlibabaSpeechSynthesizerRequestSchema
>;
export type AlibabaSpeechSynthesizerAudio = z.infer<
  typeof AlibabaSpeechSynthesizerAudioSchema
>;
export type AlibabaSpeechSynthesizerOutput = z.infer<
  typeof AlibabaSpeechSynthesizerOutputSchema
>;
export type AlibabaSpeechSynthesizerUsage = z.infer<
  typeof AlibabaSpeechSynthesizerUsageSchema
>;
export type AlibabaSpeechSynthesizerResponse = z.infer<
  typeof AlibabaSpeechSynthesizerResponseSchema
>;

// ---------------------------------------------------------------------------
// Voice enrollment (native DashScope /api/v1)
// POST /api/v1/services/audio/tts/customization — Qwen-Audio / CosyVoice
// voice cloning: create, list, query, update and delete custom voices.
// ---------------------------------------------------------------------------

// A reference recording: a public URL or a Base64 data URI
// (`data:audio/wav;base64,...`). WAV (16-bit), MP3 or M4A, at most 10 MB,
// 16 kHz or more, 10–20 s recommended (at most 60 s) with at least 5 s of
// continuous single-speaker reading.
export const AlibabaVoiceEnrollmentAudioSchema = z.string().min(1);

export const AlibabaVoiceEnrollmentCreateInputSchema = z.object({
  action: z.literal("create_voice"),
  // The model that will use the voice (a Qwen-Audio-TTS, Qwen-Audio-Realtime
  // or CosyVoice model); synthesis with the voice must name the same model.
  target_model: z.string().min(1),
  // Letters and digits only, up to 10 characters. The voice id becomes
  // `{target_model}-{prefix}-{unique id}`.
  prefix: z.string().regex(/^[A-Za-z0-9]{1,10}$/),
  // Required unless the legacy `url` is given.
  audio: AlibabaVoiceEnrollmentAudioSchema.optional(),
  // Legacy alias of `audio`, being deprecated upstream.
  url: AlibabaVoiceEnrollmentAudioSchema.optional(),
  // The language of the reference audio, e.g. ["en"]; one entry. Default ["zh"].
  language_hints: z.array(z.string()).length(1).optional(),
  // Seconds of reference audio kept after preprocessing. Default 10.
  max_prompt_audio_length: z.number().min(3).max(30).optional(),
  // Noise reduction, enhancement and volume leveling. Default false.
  enable_preprocess: z.boolean().optional(),
  // A string flag upstream, not a boolean. Default "false".
  enable_volume_normalization: z.enum(["true", "false"]).optional(),
});

export const AlibabaVoiceEnrollmentListInputSchema = z.object({
  action: z.literal("list_voice"),
  // Filters the list by voice-name prefix.
  prefix: z.string().optional(),
  page_index: z.number().int().min(0).optional(),
  page_size: z.number().int().min(1).optional(),
});

export const AlibabaVoiceEnrollmentQueryInputSchema = z.object({
  action: z.literal("query_voice"),
  voice_id: z.string().min(1),
});

export const AlibabaVoiceEnrollmentUpdateInputSchema = z.object({
  action: z.literal("update_voice"),
  voice_id: z.string().min(1),
  // The new reference recording; required unless the legacy `url` is given.
  audio: AlibabaVoiceEnrollmentAudioSchema.optional(),
  url: AlibabaVoiceEnrollmentAudioSchema.optional(),
});

export const AlibabaVoiceEnrollmentDeleteInputSchema = z.object({
  action: z.literal("delete_voice"),
  voice_id: z.string().min(1),
});

export const AlibabaVoiceEnrollmentInputSchema = z.discriminatedUnion(
  "action",
  [
    AlibabaVoiceEnrollmentCreateInputSchema,
    AlibabaVoiceEnrollmentListInputSchema,
    AlibabaVoiceEnrollmentQueryInputSchema,
    AlibabaVoiceEnrollmentUpdateInputSchema,
    AlibabaVoiceEnrollmentDeleteInputSchema,
  ]
);

export const AlibabaVoiceEnrollmentRequestSchema = z
  .object({
    model: z.literal("voice-enrollment"),
    input: AlibabaVoiceEnrollmentInputSchema,
  })
  .refine(
    (v) =>
      (v.input.action !== "create_voice" &&
        v.input.action !== "update_voice") ||
      v.input.audio !== undefined ||
      v.input.url !== undefined,
    {
      message: "create_voice and update_voice need audio (or the legacy url)",
      path: ["input", "audio"],
    }
  );

// Status values documented upstream: DEPLOYING (in review), OK (usable),
// UNDEPLOYED (review failed). Left open so a new upstream status is not a
// breaking change.
export const AlibabaVoiceEnrollmentVoiceSchema = z.object({
  voice_id: z.string(),
  target_model: z.string().optional(),
  gmt_create: z.string().optional(),
  gmt_modified: z.string().optional(),
  status: z.string().optional(),
});

// Fields depend on the action: create returns voice_id; list returns
// voice_list with paging; query returns the voice's details; update and
// delete return an empty object.
export const AlibabaVoiceEnrollmentOutputSchema = z.object({
  voice_id: z.string().optional(),
  // Returned by create_voice; empty ({}) in the 2026-12-11 recording.
  preview_audio: z.record(z.string(), z.unknown()).optional(),
  voice_list: z.array(AlibabaVoiceEnrollmentVoiceSchema).optional(),
  page_index: z.number().int().optional(),
  page_size: z.number().int().optional(),
  total_count: z.number().int().optional(),
  resource_link: z.string().optional(),
  target_model: z.string().optional(),
  gmt_create: z.string().optional(),
  gmt_modified: z.string().optional(),
  status: z.string().optional(),
});

export const AlibabaVoiceEnrollmentResponseSchema = z.object({
  output: AlibabaVoiceEnrollmentOutputSchema,
  usage: z.object({ count: z.number().int().optional() }).optional(),
  request_id: z.string(),
});

export type AlibabaVoiceEnrollmentCreateInput = z.infer<
  typeof AlibabaVoiceEnrollmentCreateInputSchema
>;
export type AlibabaVoiceEnrollmentListInput = z.infer<
  typeof AlibabaVoiceEnrollmentListInputSchema
>;
export type AlibabaVoiceEnrollmentQueryInput = z.infer<
  typeof AlibabaVoiceEnrollmentQueryInputSchema
>;
export type AlibabaVoiceEnrollmentUpdateInput = z.infer<
  typeof AlibabaVoiceEnrollmentUpdateInputSchema
>;
export type AlibabaVoiceEnrollmentDeleteInput = z.infer<
  typeof AlibabaVoiceEnrollmentDeleteInputSchema
>;
export type AlibabaVoiceEnrollmentInput = z.infer<
  typeof AlibabaVoiceEnrollmentInputSchema
>;
export type AlibabaVoiceEnrollmentRequest = z.input<
  typeof AlibabaVoiceEnrollmentRequestSchema
>;
export type AlibabaVoiceEnrollmentParsedRequest = z.output<
  typeof AlibabaVoiceEnrollmentRequestSchema
>;
export type AlibabaVoiceEnrollmentVoice = z.infer<
  typeof AlibabaVoiceEnrollmentVoiceSchema
>;
export type AlibabaVoiceEnrollmentOutput = z.infer<
  typeof AlibabaVoiceEnrollmentOutputSchema
>;
export type AlibabaVoiceEnrollmentResponse = z.infer<
  typeof AlibabaVoiceEnrollmentResponseSchema
>;

// ---------------------------------------------------------------------------
// DashScope Realtime WebSocket: wss://dashscope.aliyuncs.com/api-ws/v1/realtime
// Qwen-Audio-Realtime voice chat (OpenAI-Realtime-style JSON events)
// ---------------------------------------------------------------------------

// The socket takes the model in its `model` query parameter, not in a client
// event. Qwen-Audio-Realtime ids ship on DashScope's own cadence (3.0 and 3.1
// tiers, Plus and Flash, plus dated snapshots), so the id stays open to the
// family grammar. Qwen-Omni-Realtime and the other models the same socket
// serves take different session fields and do not match.
export const AlibabaQwenAudioRealtimeModelAliasSchema = z
  .string()
  .regex(
    /^qwen-audio-\d+\.\d+-realtime-(?:plus|flash)(?:-\d{4}-\d{2}-\d{2})?$/
  );

export const AlibabaQwenAudioRealtimeModelSchema = z
  .enum([
    "qwen-audio-3.1-realtime-plus",
    "qwen-audio-3.1-realtime-flash",
    "qwen-audio-3.0-realtime-plus",
    "qwen-audio-3.0-realtime-flash",
  ])
  .or(AlibabaQwenAudioRealtimeModelAliasSchema);

// The connection parameters: the URL query of the socket.
export const AlibabaRealtimeParamsSchema = z.object({
  model: AlibabaQwenAudioRealtimeModelSchema.describe(
    "Qwen-Audio-Realtime model id, sent as the socket's `model` query parameter."
  ),
});

export const AlibabaRealtimeTurnDetectionSchema = z.object({
  type: z.enum(["server_vad", "smart_turn", "smart_turn_v2"]).optional(),
  threshold: z.number().min(-1).max(1).optional(),
  silence_duration_ms: z.number().int().min(200).max(6000).optional(),
  // smart_turn / smart_turn_v2 only, first session.update only; 16 kHz PCM
  // or WAV samples of the target speaker.
  voiceprint_audio_urls: z.array(z.string().url()).max(5).optional(),
});

export const AlibabaRealtimeFunctionToolSchema = z.object({
  type: z.literal("function"),
  function: z.object({
    name: z.string().min(1),
    description: z.string().optional(),
    parameters: z.record(z.string(), z.unknown()).optional(),
  }),
});

export const AlibabaRealtimeSessionConfigSchema = z.object({
  modalities: z
    .union([
      z.tuple([z.literal("text")]),
      z.tuple([z.literal("audio"), z.literal("text")]),
      z.tuple([z.literal("text"), z.literal("audio")]),
    ])
    .optional(),
  // System or cloned voice; only the first session.update sets it. 3.0
  // Plus/Flash default to `longanqian`, 3.1 to `longanqian_v3.1`.
  voice: z.string().min(1).optional(),
  speech_rate: z.number().min(0.5).max(2).optional(),
  enable_speech_emotion: z.boolean().optional(),
  instructions: z.string().optional(),
  // Input is 16 kHz 16-bit mono PCM, output 24 kHz 16-bit mono PCM.
  input_audio_format: z.literal("pcm").optional(),
  output_audio_format: z.literal("pcm").optional(),
  input_audio_transcription: z
    .object({
      language: z.string().optional(),
      corpus: z
        .object({
          vocabulary: z.record(z.string(), z.number().int()),
        })
        .optional(),
    })
    .optional(),
  output_audio: z.object({ language: z.string().optional() }).optional(),
  max_history_turns: z.number().int().min(1).max(50).optional(),
  enable_search: z.boolean().optional(),
  search_options: z
    .object({ enable_source: z.boolean().optional() })
    .optional(),
  tools: z.array(AlibabaRealtimeFunctionToolSchema).optional(),
  // null selects push-to-talk; omitted keeps server_vad with its defaults.
  turn_detection: AlibabaRealtimeTurnDetectionSchema.nullable().optional(),
});

export const AlibabaRealtimeSessionUpdateEventSchema = z.object({
  type: z.literal("session.update"),
  event_id: z.string().optional(),
  session: AlibabaRealtimeSessionConfigSchema,
});

export type AlibabaQwenAudioRealtimeModel = z.infer<
  typeof AlibabaQwenAudioRealtimeModelSchema
>;
export type AlibabaRealtimeParams = z.infer<typeof AlibabaRealtimeParamsSchema>;
export type AlibabaRealtimeTurnDetection = z.infer<
  typeof AlibabaRealtimeTurnDetectionSchema
>;
export type AlibabaRealtimeFunctionTool = z.infer<
  typeof AlibabaRealtimeFunctionToolSchema
>;
export type AlibabaRealtimeSessionConfig = z.infer<
  typeof AlibabaRealtimeSessionConfigSchema
>;
export type AlibabaRealtimeSessionUpdateEvent = z.infer<
  typeof AlibabaRealtimeSessionUpdateEventSchema
>;

// ---------------------------------------------------------------------------
// Qwen-Audio-Live WebSocket:
// wss://{WorkspaceId}.cn-beijing.maas.aliyuncs.com/api-ws/v1/live
// Full-duplex voice chat (session.* JSON events), workspace hosts only
// ---------------------------------------------------------------------------

// The socket takes the service model in its `model` query parameter. Ids ship
// on DashScope's own cadence, so the id stays open to the family grammar from
// version 4 on. qwen-audio-3.1-live shares the socket but requires other
// session fields, and does not match.
export const AlibabaQwenAudioLiveModelAliasSchema = z
  .string()
  .regex(
    /^qwen-audio-(?:[4-9]|[1-9]\d+)(?:\.\d+)?-live(?:-[a-z0-9]+)*$/,
    "Expected qwen-audio-4-live or a later Qwen-Audio-Live id"
  );

export const AlibabaQwenAudioLiveModelSchema = z
  .enum(["qwen-audio-4-live"])
  .or(AlibabaQwenAudioLiveModelAliasSchema);

// The connection parameters: the URL query of the socket.
export const AlibabaLiveParamsSchema = z.object({
  model: AlibabaQwenAudioLiveModelSchema.describe(
    "Qwen-Audio-Live model id, sent as the socket's `model` query parameter. The `alpha` or `beta` version is `session.model` in session.update."
  ),
});

// The built-in voices, served on `session.model: "beta"` only.
export const AlibabaLiveVoiceSchema = z.enum([
  "zhixia",
  "yunshu",
  "xiaoman",
  "wanfeng",
  "qingyou",
  "poxiao",
  "maiya",
  "wulong",
  "xuesong",
  "tinglan",
  "xiyu",
  "nanchuan",
]);

export const AlibabaLiveEventIdSchema = z.string().min(1).max(128);

export const AlibabaLiveFunctionToolSchema = z.object({
  type: z.literal("function"),
  name: z.string().min(1),
  description: z.string().optional(),
  parameters: z.record(z.string(), z.unknown()).optional(),
});

const liveHistoryText = z
  .string()
  .regex(/\S/, "Expected at least one non-whitespace character");

export const AlibabaLiveHistoryMessageSchema = z.discriminatedUnion("role", [
  z.object({
    type: z.literal("message"),
    role: z.literal("user"),
    content: z
      .array(z.object({ type: z.literal("input_text"), text: liveHistoryText }))
      .min(1),
  }),
  z.object({
    type: z.literal("message"),
    role: z.literal("assistant"),
    content: z
      .array(
        z.object({ type: z.literal("output_text"), text: liveHistoryText })
      )
      .min(1),
  }),
]);

// `responses` hands tasks to a backend Responses model, whose tokens bill
// beside the session. Its tools follow the Responses API, so a tool of
// another type passes through.
export const AlibabaLiveDelegationSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("none") }),
  z.object({ type: z.literal("client") }),
  z.object({
    type: z.literal("responses"),
    responses: z.object({
      model: z
        .string()
        .min(1)
        .describe("Backend Responses model id, such as qwen4-max"),
      instructions: z.string().optional(),
      tools: z
        .array(
          z.union([
            AlibabaLiveFunctionToolSchema,
            z
              .object({
                type: z
                  .string()
                  .min(1)
                  .refine((type) => type !== "function", {
                    message: "A function tool requires a name",
                  }),
              })
              .passthrough(),
          ])
        )
        .optional(),
    }),
  }),
]);

export const AlibabaLiveTransportSchema = z.object({
  type: z.enum(["websocket", "rtc", "aoq"]).optional(),
  sdp: z.string().min(1).optional().describe("Offer SDP, required for rtc"),
  aoq: z.object({ ws_audio: z.boolean().optional() }).optional(),
});

export const AlibabaLiveSessionConfigSchema = z
  .object({
    model: z
      .enum(["beta", "alpha"])
      .optional()
      .describe("Version of qwen-audio-4-live; the default is beta"),
    instructions: z.string().optional(),
    modalities: z
      .array(z.enum(["audio", "text"]))
      .min(1)
      .optional(),
    voice: z
      .string()
      .min(1)
      .optional()
      .describe(
        "A built-in voice (beta only: zhixia, the default, yunshu, xiaoman, wanfeng, qingyou, poxiao, maiya, wulong, xuesong, tinglan, xiyu, nanchuan) or a cloned voice id"
      ),
    // input, wake_policy and idle_timeout_s: the first session.update only.
    input: z.array(AlibabaLiveHistoryMessageSchema).max(128).optional(),
    wake_policy: z
      .object({
        type: z.literal("speech").optional(),
        vad_threshold: z.number().min(0).max(1).optional(),
      })
      .optional(),
    idle_timeout_s: z
      .number()
      .int()
      .min(5)
      .max(60)
      .optional()
      .describe("Idle seconds before standby; requires wake_policy"),
    // Input is 16 kHz 16-bit mono PCM, output 24 kHz 16-bit mono PCM.
    input_audio_format: z.literal("pcm").optional(),
    output_audio_format: z.literal("pcm").optional(),
    tools: z.array(AlibabaLiveFunctionToolSchema).optional(),
    delegation: AlibabaLiveDelegationSchema,
    transport: AlibabaLiveTransportSchema.optional(),
  })
  .superRefine((session, ctx) => {
    if (
      session.idle_timeout_s !== undefined &&
      session.wake_policy === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["wake_policy"],
        message: "idle_timeout_s requires wake_policy",
      });
    }
    if (
      session.model === "alpha" &&
      AlibabaLiveVoiceSchema.safeParse(session.voice).success
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["voice"],
        message: "The built-in voices require session.model beta",
      });
    }
    if (
      session.transport?.type === "rtc" &&
      session.transport.sdp === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["transport", "sdp"],
        message: "The rtc transport requires an offer SDP",
      });
    }
  });

export const AlibabaLiveSessionUpdateEventSchema = z.object({
  type: z.literal("session.update"),
  event_id: AlibabaLiveEventIdSchema,
  session: AlibabaLiveSessionConfigSchema,
});

export type AlibabaQwenAudioLiveModel = z.infer<
  typeof AlibabaQwenAudioLiveModelSchema
>;
export type AlibabaLiveParams = z.infer<typeof AlibabaLiveParamsSchema>;
export type AlibabaLiveVoice = z.infer<typeof AlibabaLiveVoiceSchema>;
export type AlibabaLiveFunctionTool = z.infer<
  typeof AlibabaLiveFunctionToolSchema
>;
export type AlibabaLiveHistoryMessage = z.infer<
  typeof AlibabaLiveHistoryMessageSchema
>;
export type AlibabaLiveDelegation = z.infer<typeof AlibabaLiveDelegationSchema>;
export type AlibabaLiveTransport = z.infer<typeof AlibabaLiveTransportSchema>;
export type AlibabaLiveSessionConfig = z.infer<
  typeof AlibabaLiveSessionConfigSchema
>;
export type AlibabaLiveSessionUpdateEvent = z.infer<
  typeof AlibabaLiveSessionUpdateEventSchema
>;
