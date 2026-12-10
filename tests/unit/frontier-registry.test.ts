/**
 * The frontier registry is a committed leaderboard snapshot, one directory
 * per task type. Mapped endpoints have to keep resolving, every board is
 * pinned, the derived r2v list has to match its sources, and the generated
 * registry and docs/frontier.md have to match a fresh render. Nothing here
 * contacts the network.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import type { ZodType } from "zod";
import { describe, expect, it } from "vitest";
import {
  FRONTIER,
  PRICING,
  PRICING_AS_OF,
  frontier,
  frontierType,
} from "@apicity/cost";
import {
  NunchuxAlibabaVideoSynthesisRequestSchema,
  NunchuxBytedanceGenerationTasksRequestSchema,
  NunchuxBytedanceV2GenerationTasksRequestSchema,
  NunchuxSeedream55RequestSchema,
  NunchuxGoogleInteractionsRequestSchema,
  NunchuxGoogleV2InteractionsRequestSchema,
  NunchuxMinimaxVideoGenerationRequestSchema,
  NunchuxKlingImage4RequestSchema,
  NunchuxKling4OmniVideoRequestSchema,
  NunchuxKling4FlashOmniVideoRequestSchema,
  NunchuxVideosGenerationsRequestSchema,
  NunchuxOpenAiImagesEditsRequestSchema,
  NunchuxOpenAiImagesGenerationsRequestSchema,
} from "@apicity/nunchux";
import { createFal } from "@apicity/fal";
import { createWaveSpeed } from "@apicity/wavespeed";
import { GoogleFlowVideosRequestSchema } from "@apicity/googleflow/zod";
import { VeoGenerateRequestSchema } from "@apicity/kie/zod";
import {
  MACHGEN_IMAGE_MODELS,
  MACHGEN_VIDEO_GRIDS,
  MACHGEN_VIDEO_MODEL_TASK_TYPES,
} from "@apicity/machgen";
import {
  XAI_GROK_IMAGINE_VIDEO,
  XAI_GROK_IMAGINE_VIDEO_1_5,
  XaiImageGenerateRequestSchema,
  XaiVideoGenerateRequestSchema,
} from "@apicity/xai/zod";
import { AlibabaVideoSynthesisRequestSchema } from "@apicity/alibaba/zod";
import { resolveEndpointFn } from "../../packages/cli/src/registry";
import {
  zodToJsonSchema,
  type JsonSchema,
} from "../../packages/cli/src/schema";
import {
  formatFrontierPrice,
  formatFrontierRate,
  frontierPrice,
} from "../../packages/provider/cost/src/frontier/price";
import { FAL_DYNAMIC_PRICING_ENDPOINTS } from "../../packages/provider/cost/src/pricing/fal";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";
import {
  DOCS_PATH,
  ENDPOINT_DOCS_PATH,
  FRONTIER_DATA_PATH,
  TYPE_KEYWORDS,
  catalogProblems,
  derivedProblems,
  endpointMapProblems,
  formatEndpoints,
  loadCatalog,
  loadEndpointDocRows,
  loadFrontierModel,
  providerSourceText,
  renderFrontierDocument,
  renderFrontierModule,
  resolutionProblems,
  snapshotProblems,
  sourceHasExactUrl,
  structuralProblems,
  textCarriesTypeKeyword,
} from "../../scripts/lib/frontier-models.mjs";
import { repoRoot } from "../../scripts/lib/provider-scope.mjs";

const KIE_IMAGE_FIELDS = [
  "image_urls",
  "first_frame_url",
  "image_url",
  "start_image_url",
  "first_frame",
] as const;

/** Image inputs on a KIE image model. Size and count fields are not inputs. */
const KIE_IMAGE_INPUT_FIELDS = [
  "image",
  "image_input",
  "image_url",
  "image_urls",
  "input_urls",
  "reference_image_urls",
] as const;

const T2I_SEED: ReadonlyArray<readonly [number, string, string, number]> = [
  [1, "GPT Image 2.6 Sunburst (max)", "OpenAI", 1266],
  [2, "GPT Image 2.6 Flare (max)", "OpenAI", 1227],
  [3, "GPT Image 2.5 Sunburst (max)", "OpenAI", 1227],
  [4, "Nano Banana 3", "Google", 1212],
  [5, "GPT Image 2.5 Flare (max)", "OpenAI", 1211],
  [6, "MAI-Image-2.7", "Microsoft AI", 1206],
  [7, "GPT Image 2 (high)", "OpenAI", 1198],
  [8, "FLUX 3.1 Image (Fast)", "Black Forest Labs", 1186],
  [9, "FLUX 3.1 Image (Quality)", "Black Forest Labs", 1183],
  [10, "Kling Image 4.0", "KlingAI", 1178],
];

const I2I_SEED: ReadonlyArray<readonly [number, string, string, number]> = [
  [1, "MAI-Image-2.7", "Microsoft AI", 1217],
  [2, "GPT Image 2.6 Sunburst (max)", "OpenAI", 1211],
  [3, "GPT Image 2.6 Flare (max)", "OpenAI", 1207],
  [4, "GPT Image 2.5 Sunburst (max)", "OpenAI", 1205],
  [5, "Nano Banana 3", "Google", 1189],
  [6, "GPT Image 2.5 Flare (max)", "OpenAI", 1189],
  [7, "Kling Image 4.0", "KlingAI", 1183],
  [8, "MAI-Image-2.7-Flash", "Microsoft AI", 1179],
  [9, "FLUX 3.1 Image (Quality)", "Black Forest Labs", 1170],
  [10, "FLUX 3.1 Image (Fast)", "Black Forest Labs", 1161],
];

const I2I_UNMAPPED: string[] = [];

const I2V_SEED: ReadonlyArray<readonly [number, string, string, number]> = [
  [1, "Dreamina Seedance 2.5", "ByteDance Seed", 1163],
  [2, "MAGI-2", "Sand.ai", 1162],
  [3, "Utopai X", "Utopai Studios", 1151],
  [4, "Boreal-H3", "Creatify", 1144],
  [5, "Dreamina Seedance 2.0", "ByteDance Seed", 1141],
  [6, "Kling 4.0", "KlingAI", 1140],
  [7, "MiniMax H3 (768p)", "MiniMax", 1136],
  [8, "Dreamina Seedance 2.5 Flash (720p)", "ByteDance Seed", 1130],
  [9, "HiDream-O1-Video-1.1", "HiDream", 1129],
  [10, "HeyGen Video 1", "HeyGen", 1125],
];

const T2V_SEED: ReadonlyArray<readonly [number, string, string, number]> = [
  [1, "Agnes Video 3.0 Preview", "Sapiens AI", 1178],
  [2, "Utopai X", "Utopai Studios", 1172],
  [3, "Wan 3.0", "Alibaba", 1172],
  [4, "MiniMax H3 (768p)", "MiniMax", 1163],
  [5, "Hyperflow H3", "Video Rebirth", 1156],
  [6, "Dreamina Seedance 2.5", "ByteDance Seed", 1151],
  [7, "FLUX 3 Max", "Fal", 1151],
  [8, "Gemini Omni Flash 1.2", "Google", 1150],
  [9, "MAGI-2", "Sand.ai", 1149],
  [10, "MiniMax H3 Max", "Fal", 1147],
];

const V2V_SEED: ReadonlyArray<readonly [number, string, string, number]> = [
  [1, "Wan 3.0", "Alibaba", 1216],
  [2, "Gemini Omni Flash 1.2", "Google", 1176],
  [3, "Dreamina Seedance 2.5", "ByteDance Seed", 1167],
  [4, "Hyperflow H3", "Video Rebirth", 1163],
  [5, "Gemini Omni Flash 1.1", "Google", 1155],
  [6, "MiniMax H3 (768p)", "MiniMax", 1149],
  [7, "HappyHorse-1.0", "Alibaba-ATH", 1097],
  [8, "Wan 2.7", "Alibaba", 1082],
  [9, "Pika H3 Flex", "Pika Art", 1074],
  [10, "Dreamina Seedance 2.0", "ByteDance Seed", 1066],
];

/**
 * Derived: each Elo is the better of the model's t2v and i2v Elos. Equal
 * Elos keep source order, the t2v model first (1163: MiniMax H3 (768p)
 * before Dreamina Seedance 2.5).
 */
const R2V_SEED: ReadonlyArray<readonly [number, string, string, number]> = [
  [1, "Wan 3.0", "Alibaba", 1172],
  [2, "MiniMax H3 (768p)", "MiniMax", 1163],
  [3, "Dreamina Seedance 2.5", "ByteDance Seed", 1163],
  [4, "MAGI-2", "Sand.ai", 1162],
  [5, "Hyperflow H3", "Video Rebirth", 1156],
  [6, "Gemini Omni Flash 1.2", "Google", 1150],
  [7, "MiniMax H3 Max", "Fal", 1147],
  [8, "Dreamina Seedance 2.0", "ByteDance Seed", 1141],
  [9, "Kling 4.0", "KlingAI", 1140],
  [10, "Dreamina Seedance 2.5 Flash (720p)", "ByteDance Seed", 1130],
];

const T2V_UNMAPPED = ["Agnes Video 3.0 Preview", "Utopai X"];
const I2V_UNMAPPED = ["Utopai X", "Boreal-H3", "HiDream-O1-Video-1.1"];
const V2V_UNMAPPED: string[] = [];

/** Source models outside the derived top ten, in source order. */
const R2V_LEFT_OUT = [
  "Agnes Video 3.0 Preview",
  "Utopai X",
  "FLUX 3 Max",
  "Boreal-H3",
  "HiDream-O1-Video-1.1",
  "HeyGen Video 1",
];

/**
 * Source models below Dreamina Seedance 2.5 Flash (720p)'s reference-to-video
 * cutoff of 1130.
 */
const R2V_BELOW_CUT = ["HiDream-O1-Video-1.1", "HeyGen Video 1"];

/** KIE's shared createTask call, which a modelId selects. */
const KIE_CREATE_TASK = { provider: "kie", dotPath: "api.v1.jobs.createTask" };

/** KIE field names that carry media rather than a setting. */
const KIE_MEDIA_FIELD =
  /(_url|_urls|_list|_ids|_references|task_id)$|^reference_/;

/** KIE fields that take a source or reference video. */
const KIE_VIDEO_INPUT_FIELDS = [
  "video_url",
  "video_urls",
  "video_list",
  "reference_video",
  "reference_video_urls",
] as const;

/** A KIE id named for an image or reference operation is not text-to-video. */
const KIE_NOT_TEXT_TO_VIDEO = /image-to-video|reference-to-video|r2v/;

/** Extend, reframe, upscale, lip-sync and motion transfer are not edits. */
const KIE_NOT_AN_EDIT =
  /extend|reframe|upscale|lip-sync|motion-control|animate/;

const ALIBABA_VIDEO_SYNTHESIS =
  "api.v1.services.aigc.videoGeneration.videoSynthesis";

/** MachGen task types per frontier type. It has no V2V task type. */
const MACHGEN_TASK: Readonly<Record<string, string>> = {
  t2i: "T2I",
  i2i: "I2I",
  t2v: "T2V",
  i2v: "I2V",
  r2v: "R2V",
};

/** MachGen video model ids on its shared generate call. */
const MACHGEN_IDS: Readonly<Record<string, string>> = {
  "Wan 3.0": "Alibaba-Wan-3.0",
  "MiniMax H3 (768p)": "MiniMax-H3",
  "Dreamina Seedance 2.5": "Seedance-2.5",
  "Dreamina Seedance 2.0": "Seedance-2.0",
  "Gemini Omni Flash 1.2": "Gemini-Omni-1.2-Flash",
  "Dreamina Seedance 2.5 Flash (720p)": "Seedance-2.5-Flash",
};

/** The MachGen image ids per frontier model, on the same generate call. */
const MACHGEN_IMAGE_IDS: Readonly<Record<string, string>> = {
  "GPT Image 2.6 Sunburst (max)": "GPT-Image-2.6-Sunburst",
  "GPT Image 2.5 Sunburst (max)": "GPT-Image-2.5-Sunburst",
  "GPT Image 2.6 Flare (max)": "GPT-Image-2.6-Flare",
  "MAI-Image-2.7": "MAI-Image-2.7",
  "GPT Image 2.5 Flare (max)": "GPT-Image-2.5-Flare",
  "GPT Image 2 (high)": "GPT-Image-2",
};

/**
 * True when MachGen lists the frontier type's task for this model id. Every
 * image model runs both T2I and I2I, and no video task.
 */
function machgenHas(type: string, modelId: string): boolean {
  if (type === "v2v") {
    return (
      MACHGEN_VIDEO_GRIDS[modelId]?.R2V?.operations?.includes("edit") ?? false
    );
  }
  const task = MACHGEN_TASK[type];
  if (task === undefined) return false;
  if (task === "T2I" || task === "I2I") {
    return (MACHGEN_IMAGE_MODELS as readonly string[]).includes(modelId);
  }
  const tasks: Readonly<Record<string, readonly string[]>> =
    MACHGEN_VIDEO_MODEL_TASK_TYPES;
  return (tasks[modelId] ?? []).includes(task);
}

/**
 * Image ids on shared calls whose model is a free string. Their schemas name
 * no model, so each id is pinned here from the upstream list that names it
 * for the call.
 */
const FREE_STRING_IMAGE_MODELS: ReadonlyArray<{
  type: "t2i" | "i2i";
  provider: string;
  dotPath: string;
  modelId: string;
}> = [
  // https://docs.x.ai/developers/models lists it at 0.04 USD/image.
  {
    type: "t2i",
    provider: "xai",
    dotPath: "v1.images.generations",
    modelId: "grok-imagine-image-2.0",
  },
  // https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/start/express-mode/overview
  // lists it among the express-mode models.
  {
    type: "t2i",
    provider: "google",
    dotPath: "v1.publishers.google.models.generateContent",
    modelId: "gemini-3.1-flash-image",
  },
  // https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/nano-banana-2-1
  // documents global Vertex generateContent image generation and editing.
  ...(["t2i", "i2i"] as const).map((type) => ({
    type,
    provider: "google" as const,
    dotPath:
      "v1.projects.locations.global.publishers.google.models.generateContent",
    modelId: "gemini-nano-banana-2.1",
  })),
  // https://docs.cloud.google.com/gemini/platform/models/gemini/nano-banana-3
  // (read 2026-12-09) serves it only on locations/global and lists image
  // generation and image editing as supported.
  ...(["t2i", "i2i"] as const).map((type) => ({
    type,
    provider: "google" as const,
    dotPath:
      "v1.projects.locations.global.publishers.google.models.generateContent",
    modelId: "gemini-nano-banana-3",
  })),
  // Each https://developers.openai.com/api/docs/models/<id> page (read
  // 2026-10-31 and 2026-11-21) marks v1/images/generations and
  // v1/images/edits supported.
  ...(
    [
      ["t2i", "v1.images.generations"],
      ["i2i", "v1.images.edits"],
    ] as const
  ).flatMap(([type, dotPath]) =>
    [
      "gpt-image-2.6-sunburst",
      "gpt-image-2.6-flare",
      "gpt-image-2.5-sunburst",
      "gpt-image-2.5-flare",
      "gpt-image-2",
    ].map((modelId) => ({ type, provider: "openai", dotPath, modelId }))
  ),
  {
    type: "t2i",
    provider: "openai",
    dotPath: "v1.images.generations",
    modelId: "gpt-image-1.5",
  },
];

function readQuoted(block: string): string[] {
  return [...block.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
}

function readConstArray(source: string, name: string): string[] {
  const match = source.match(
    new RegExp(`const ${name} = \\[([\\s\\S]*?)\\] as const`)
  );
  if (!match?.[1]) throw new Error(`missing ${name}`);
  return readQuoted(match[1]);
}

function readGoogleFlowImageModels(source: string): string[] {
  const match = source.match(
    /export const GoogleFlowImagesRequestSchema = z[\s\S]*?model: z\s*\.enum\(\[([\s\S]*?)\]\)/
  );
  if (!match?.[1]) throw new Error("missing googleflow image model enum");
  return readQuoted(match[1]);
}

function readVeoModels(source: string): string[] {
  const match = source.match(
    /export const VeoGenerateRequestSchema = z\.object\(\{[\s\S]*?\.enum\(\[([\s\S]*?)\]\)\s*\.or\(KieVeoModelAliasSchema\)/
  );
  if (!match?.[1]) throw new Error("missing kie Veo model enum");
  return readQuoted(match[1]);
}

function kieCreateTaskModels(): Set<string> {
  const ids = new Set<string>();
  for (const [id, schema] of Object.entries(modelInputSchemas)) {
    if (schema.type !== "image" && schema.type !== "video") continue;
    const imageBacked =
      id.includes("image-to-video") ||
      KIE_IMAGE_FIELDS.some((name) => name in schema.fields);
    if (imageBacked) ids.add(id);
  }
  return ids;
}

/**
 * A KIE image id is edit-only when it cannot run from a prompt alone: a
 * required image input, or a name that is an edit / image-to-image operation.
 * An optional image field keeps the id in both registries.
 */
function isKieEditOnly(
  id: string,
  imageFields: ReadonlyArray<readonly [string, { required?: boolean }]>
): boolean {
  if (imageFields.some(([, field]) => field.required === true)) return true;
  return (
    id.includes("image-to-image") ||
    id.includes("image-edit") ||
    id.endsWith("/edit") ||
    id.endsWith("-edit")
  );
}

function kieImageTaskModels(): { t2i: Set<string>; i2i: Set<string> } {
  const t2i = new Set<string>();
  const i2i = new Set<string>();
  for (const [id, schema] of Object.entries(modelInputSchemas)) {
    if (schema.type !== "image") continue;
    const imageFields = Object.entries(schema.fields).filter(([name]) =>
      (KIE_IMAGE_INPUT_FIELDS as readonly string[]).includes(name)
    );
    if (!isKieEditOnly(id, imageFields)) t2i.add(id);
    if (imageFields.length > 0) i2i.add(id);
  }
  return { t2i, i2i };
}

/**
 * KIE video ids per type. A t2v id runs from a prompt alone: no required
 * media and no image or reference operation in its name. A v2v id takes a
 * video and is not an extend, reframe, upscale, lip-sync or motion transfer.
 * An r2v id takes a reference: a field named for one or described as one.
 */
function kieVideoTaskModels(): Record<"t2v" | "v2v" | "r2v", Set<string>> {
  const registry = {
    t2v: new Set<string>(),
    v2v: new Set<string>(),
    r2v: new Set<string>(),
  };
  for (const [id, schema] of Object.entries(modelInputSchemas)) {
    if (schema.type !== "video") continue;
    const fields = Object.entries(schema.fields);
    const needsMedia = fields.some(
      ([name, field]) => field.required === true && KIE_MEDIA_FIELD.test(name)
    );
    if (!needsMedia && !KIE_NOT_TEXT_TO_VIDEO.test(id)) registry.t2v.add(id);
    const takesVideo = fields.some(([name]) =>
      (KIE_VIDEO_INPUT_FIELDS as readonly string[]).includes(name)
    );
    if (takesVideo && !KIE_NOT_AN_EDIT.test(id)) registry.v2v.add(id);
    const takesReference = fields.some(
      ([name, field]) =>
        name.startsWith("reference_") ||
        name.endsWith("_references") ||
        /^reference\b/i.test(field.description ?? "")
    );
    if (takesReference) registry.r2v.add(id);
  }
  return registry;
}

/**
 * Google Flow models whose POST /videos branch declares a reference image
 * slot (R2V) or a source video slot (the Omni Flash V2V edit).
 */
function googleflowVideoModes(): Record<"r2v" | "v2v", Set<string>> {
  const schema = zodToJsonSchema(GoogleFlowVideosRequestSchema);
  const modes = { r2v: new Set<string>(), v2v: new Set<string>() };
  for (const branch of (schema.anyOf ?? []) as JsonSchema[]) {
    const properties = (branch.properties ?? {}) as Record<string, JsonSchema>;
    const model = properties.model?.const;
    if (typeof model !== "string") continue;
    if ("referenceImage_1" in properties) modes.r2v.add(model);
    if ("referenceVideo_1" in properties) modes.v2v.add(model);
  }
  return modes;
}

/**
 * A fal leaf documents a video edit when the request schema `apicity
 * describe` prints takes a source video and says "edit": an edit leaf, or a
 * task mode such as Seedance 2.5's `task: "editing"`.
 */
function falLeafEditsVideo(
  fal: Record<string, unknown>,
  dotPath: string
): boolean {
  const schema = resolveEndpointFn(fal, "POST", dotPath)?.schema;
  if (schema === undefined) return false;
  const json = zodToJsonSchema(schema);
  const inputs = Object.keys((json.properties ?? {}) as JsonSchema);
  return (
    inputs.some((name) => /^(video_urls?|reference_video_urls)$/.test(name)) &&
    /\bedit/i.test(JSON.stringify(json))
  );
}

/**
 * A WaveSpeed leaf documents video-to-video when its request schema takes a
 * `video` input that it describes as edited: `.../video-edit` carries no v2v
 * keyword.
 */
function wavespeedLeafEditsVideo(
  wavespeed: Record<string, unknown>,
  dotPath: string
): boolean {
  const schema = resolveEndpointFn(wavespeed, "POST", dotPath)?.schema;
  if (schema === undefined) return false;
  const json = zodToJsonSchema(schema);
  const inputs = Object.keys((json.properties ?? {}) as JsonSchema);
  return inputs.includes("video") && /\bedit/i.test(JSON.stringify(json));
}

/**
 * A fal leaf documents text-to-image when the request schema `apicity
 * describe` prints takes a prompt and an image count or size, and no media
 * input: GPT Image 2's `openai/gpt-image-2` names no type in its path.
 */
function falLeafMakesImageFromText(
  fal: Record<string, unknown>,
  dotPath: string
): boolean {
  const schema = resolveEndpointFn(fal, "POST", dotPath)?.schema;
  if (schema === undefined) return false;
  const inputs = Object.keys(
    (zodToJsonSchema(schema).properties ?? {}) as JsonSchema
  );
  return (
    inputs.includes("prompt") &&
    inputs.some((name) => name === "num_images" || name === "image_size") &&
    !inputs.some((name) => /_urls?$|^(image|images|video|audio)$/.test(name))
  );
}

function liveRegistry() {
  const kieZod = readFileSync(
    path.join(repoRoot, "packages/provider/kie/src/zod.ts"),
    "utf8"
  );
  const googleflowZod = readFileSync(
    path.join(repoRoot, "packages/provider/googleflow/src/zod.ts"),
    "utf8"
  );
  const alibabaZod = readFileSync(
    path.join(repoRoot, "packages/provider/alibaba/src/zod.ts"),
    "utf8"
  );
  const kieVeo = new Set(readVeoModels(kieZod));
  for (const model of kieVeo) {
    const parsed = VeoGenerateRequestSchema.safeParse({
      prompt: "frontier",
      model,
      imageUrls: ["https://example.com/frame.png"],
      generationType: "FIRST_AND_LAST_FRAMES_2_VIDEO",
    });
    if (!parsed.success) {
      throw new Error(`kie Veo model ${model} does not accept an image`);
    }
  }
  const kieCreateTask = kieCreateTaskModels();
  const kieImage = kieImageTaskModels();
  const kieVideo = kieVideoTaskModels();
  const googleflowVideos = new Set(
    readConstArray(googleflowZod, "VIDEOS_ENUMERATED_MODELS")
  );
  const googleflowModes = googleflowVideoModes();
  const googleflowImages = new Set(readGoogleFlowImageModels(googleflowZod));
  const alibabaModels = readConstArray(alibabaZod, "VIDEO_SYNTHESIS_MODELS");
  const alibabaVideoByOp = {
    t2v: new Set(
      alibabaModels.filter(
        (model) =>
          AlibabaVideoSynthesisRequestSchema.safeParse({
            model,
            input: { prompt: "frontier" },
          }).success
      )
    ),
    i2v: new Set(
      alibabaModels.filter(
        (model) =>
          AlibabaVideoSynthesisRequestSchema.safeParse({
            model,
            input: {
              prompt: "frontier",
              media: [
                { type: "first_frame", url: "https://example.com/frame.png" },
              ],
            },
          }).success
      )
    ),
    r2v: new Set(
      alibabaModels.filter(
        (model) =>
          AlibabaVideoSynthesisRequestSchema.safeParse({
            model,
            input: {
              prompt: "frontier",
              media: [
                {
                  type: "reference_image",
                  url: "https://example.com/reference.png",
                },
              ],
            },
          }).success
      )
    ),
    v2v: new Set(
      alibabaModels.filter(
        (model) =>
          AlibabaVideoSynthesisRequestSchema.safeParse({
            model,
            input: {
              prompt: "frontier",
              media: [
                {
                  type:
                    model === "wan2.7-videoedit" ||
                    model === "happyhorse-1.0-video-edit"
                      ? "video"
                      : "reference_video",
                  url: "https://example.com/clip.mp4",
                },
              ],
            },
          }).success
      )
    ),
  };
  const xaiReferenceVideo = new Set(
    [XAI_GROK_IMAGINE_VIDEO, XAI_GROK_IMAGINE_VIDEO_1_5].filter(
      (model) =>
        XaiVideoGenerateRequestSchema.safeParse({
          model,
          prompt: "frontier",
          reference_images: [{ url: "https://example.com/reference.png" }],
        }).success
    )
  );
  const xaiImageVideo = new Set(
    [XAI_GROK_IMAGINE_VIDEO, XAI_GROK_IMAGINE_VIDEO_1_5].filter(
      (model) =>
        XaiVideoGenerateRequestSchema.safeParse({
          model,
          prompt: "frontier",
          image: { url: "https://example.com/frame.png" },
        }).success
    )
  );
  const fal = createFal({ apiKey: "frontier" }) as unknown as Record<
    string,
    unknown
  >;
  const sources = new Map<string, string>();
  const sourceHasUrl = (provider: string, url: string) => {
    let source = sources.get(provider);
    if (source === undefined) {
      source = providerSourceText(provider);
      sources.set(provider, source);
    }
    return sourceHasExactUrl(source, url);
  };
  const registryHas = (
    type: string,
    entry: {
      provider: string;
      dotPath: string;
      modelId?: string;
      adapter?: string;
    }
  ) => {
    if (entry.provider === "machgen" && entry.dotPath === "api.v0.generate") {
      // v2v for an adapter is R2V with a video reference. The wire model
      // stays off v2v unless its grid documents an edit.
      if (type === "v2v" && entry.adapter) {
        const videos =
          MACHGEN_VIDEO_GRIDS[entry.modelId ?? ""]?.R2V?.references?.videos ??
          0;
        return (
          videos > 0 &&
          entry.modelId !== undefined &&
          machgenHas("r2v", entry.modelId)
        );
      }
      return entry.modelId !== undefined && machgenHas(type, entry.modelId);
    }
    if (type === "t2i" || type === "i2i") {
      if (entry.modelId === undefined) return false;
      if (
        entry.provider === "kie" &&
        entry.dotPath === "api.v1.jobs.createTask"
      ) {
        const ids = type === "t2i" ? kieImage.t2i : kieImage.i2i;
        return ids.has(entry.modelId);
      }
      if (
        entry.provider === "nunchux" &&
        entry.dotPath === "v1.google.v1beta.interactions"
      ) {
        return NunchuxGoogleInteractionsRequestSchema.shape.model.options[0].options.some(
          (id) => id === entry.modelId
        );
      }
      // Nano Banana 3 answers on /v2 only; /v1 refuses it before the fetch.
      if (
        entry.provider === "nunchux" &&
        entry.dotPath === "v2.google.v1beta.interactions"
      ) {
        return NunchuxGoogleV2InteractionsRequestSchema.shape.model.options[0].options.some(
          (id) => id === entry.modelId
        );
      }
      if (
        entry.provider === "nunchux" &&
        entry.dotPath === "v2.openai.images.generations"
      ) {
        return (
          type === "t2i" &&
          NunchuxOpenAiImagesGenerationsRequestSchema.shape.model.options[0].options.some(
            (id) => id === entry.modelId
          )
        );
      }
      if (
        entry.provider === "nunchux" &&
        entry.dotPath === "v2.bytedance.images.generations"
      ) {
        return (
          type === "i2i" &&
          NunchuxSeedream55RequestSchema.safeParse({
            model: entry.modelId,
            prompt: "Paint the cat",
            image: "https://example.com/cat.jpg",
          }).success
        );
      }
      if (
        entry.provider === "nunchux" &&
        entry.dotPath === "v2.openai.images.edits"
      ) {
        return (
          type === "i2i" &&
          NunchuxOpenAiImagesEditsRequestSchema.shape.model.options[0].options.some(
            (id) => id === entry.modelId
          )
        );
      }
      if (entry.provider === "googleflow" && entry.dotPath === "v1.images") {
        return googleflowImages.has(entry.modelId);
      }
      return FREE_STRING_IMAGE_MODELS.some(
        (pinned) =>
          pinned.type === type &&
          pinned.provider === entry.provider &&
          pinned.dotPath === entry.dotPath &&
          pinned.modelId === entry.modelId
      );
    }
    if (
      (type === "t2v" || type === "r2v" || type === "v2v") &&
      entry.provider === "nunchux" &&
      entry.dotPath ===
        "v1.alibaba.services.aigc.videoGeneration.videoSynthesis"
    ) {
      return NunchuxAlibabaVideoSynthesisRequestSchema.shape.model.options[0].options.some(
        (id) =>
          id === entry.modelId &&
          (type === "v2v"
            ? /video-?edit$/.test(id)
            : id === "wan3.0-video" ||
              id === "wan3.0-video-prime" ||
              id.endsWith(`-${type}`))
      );
    }
    if (
      (type === "t2v" || type === "i2v" || type === "r2v") &&
      entry.provider === "nunchux" &&
      entry.dotPath === "v2.bytedance.contents.generations.tasks"
    ) {
      return NunchuxBytedanceV2GenerationTasksRequestSchema.shape.model.options[0].options.some(
        (id) => id === entry.modelId
      );
    }
    if (
      (type === "t2v" || type === "i2v" || type === "r2v") &&
      entry.provider === "nunchux" &&
      entry.dotPath === "v1.videos.generations"
    ) {
      return NunchuxVideosGenerationsRequestSchema.shape.model.options[0].options.some(
        (id) =>
          entry.modelId === id &&
          id.endsWith(type === "r2v" ? "-ref2va" : "-fl2va")
      );
    }
    // MiniMax-H3 serves t2v, i2v and r2v on the one call.
    if (
      (type === "t2v" || type === "i2v" || type === "r2v") &&
      entry.provider === "nunchux" &&
      entry.dotPath === "v1.minimax.v2.videoGeneration"
    ) {
      return NunchuxMinimaxVideoGenerationRequestSchema.shape.model.options[0].options.some(
        (id) => id === entry.modelId
      );
    }
    if (
      (type === "t2v" || type === "i2v" || type === "r2v") &&
      entry.provider === "nunchux" &&
      entry.dotPath === "v1.bytedance.contents.generations.tasks"
    ) {
      // Nunchux lists 2.0 for text and first-frame inputs. The 2.5 recording
      // also confirms reference-to-video on this shared endpoint.
      return NunchuxBytedanceGenerationTasksRequestSchema.shape.model.options[0].options.some(
        (id) =>
          id === entry.modelId &&
          (type !== "r2v" || id === "dreamina-seedance-2-5-260628")
      );
    }
    if (type === "t2v" || type === "v2v" || type === "r2v") {
      if (entry.modelId === undefined) return false;
      if (
        entry.provider === "kie" &&
        entry.dotPath === "api.v1.jobs.createTask"
      ) {
        return kieVideo[type].has(entry.modelId);
      }
      if (entry.provider === "googleflow" && entry.dotPath === "v1.videos") {
        const ids = type === "t2v" ? googleflowVideos : googleflowModes[type];
        return ids.has(entry.modelId);
      }
      if (
        entry.provider === "alibaba" &&
        entry.dotPath === ALIBABA_VIDEO_SYNTHESIS
      ) {
        return alibabaVideoByOp[type].has(entry.modelId);
      }
      if (
        entry.provider === "xai" &&
        entry.dotPath === "v1.videos.generations"
      ) {
        return type === "r2v" && xaiReferenceVideo.has(entry.modelId);
      }
      if (
        entry.provider === "google" &&
        entry.dotPath === "v1.projects.locations.global.interactions"
      ) {
        return (
          entry.modelId === "gemini-omni-1.2-flash" ||
          entry.modelId === "gemini-omni-1.1-flash-preview"
        );
      }
      return false;
    }
    if (type !== "i2v" || entry.modelId === undefined) return false;
    if (
      entry.provider === "kie" &&
      entry.dotPath === "api.v1.jobs.createTask"
    ) {
      return kieCreateTask.has(entry.modelId);
    }
    if (entry.provider === "kie" && entry.dotPath === "api.v1.veo.generate") {
      return kieVeo.has(entry.modelId);
    }
    if (entry.provider === "googleflow" && entry.dotPath === "v1.videos") {
      return googleflowVideos.has(entry.modelId);
    }
    if (
      entry.provider === "alibaba" &&
      entry.dotPath === ALIBABA_VIDEO_SYNTHESIS
    ) {
      return alibabaVideoByOp.i2v.has(entry.modelId);
    }
    if (entry.provider === "xai" && entry.dotPath === "v1.videos.generations") {
      return xaiImageVideo.has(entry.modelId);
    }
    return false;
  };
  const wavespeed = createWaveSpeed({ apiKey: "frontier" });
  const klingImageSet = wavespeed.api.v3.kwaivgi.klingImageV4p0.imageSet.schema;
  const nunchuxOmniSchemas = new Map<string, ZodType>([
    ["v1.klingai.omniVideo.kling4p0", NunchuxKling4OmniVideoRequestSchema],
    [
      "v2.klingai.omniVideo.kling4p0Flash",
      NunchuxKling4FlashOmniVideoRequestSchema,
    ],
  ]);
  const leafDocuments = (
    type: string,
    entry: { provider: string; dotPath: string }
  ) =>
    (entry.provider === "wavespeed" &&
      entry.dotPath === "api.v3.kwaivgi.klingImageV4p0.imageSet" &&
      (type === "t2i" || type === "i2i") &&
      "images" in klingImageSet.shape &&
      klingImageSet.safeParse({
        prompt: "Show two views of a cat.",
        num_images: 2,
        ...(type === "i2i" ? { images: ["https://example.com/cat.jpg"] } : {}),
      }).success) ||
    (entry.provider === "wavespeed" &&
      entry.dotPath === "api.v3.kwaivgi.klingImageV4p0.longImage" &&
      (type === "t2i" || type === "i2i") &&
      wavespeed.api.v3.kwaivgi.klingImageV4p0.longImage.schema.safeParse({
        prompt: "Design a vertical page for a cat print.",
        ...(type === "i2i"
          ? { page_type: "ecommerce", images: ["https://example.com/cat.jpg"] }
          : { page_type: "webpage" }),
      }).success) ||
    (entry.provider === "wavespeed" &&
      type === "i2i" &&
      entry.dotPath === "api.v3.bytedance.seedreamV5p5.layerDecomposition" &&
      wavespeed.api.v3.bytedance.seedreamV5p5.layerDecomposition.schema.safeParse(
        {
          image: "https://example.com/cat.jpg",
          prompt: "Isolate the cat from the background.",
        }
      ).success) ||
    (entry.provider === "nunchux" &&
      entry.dotPath === "v2.klingai.imageGeneration.klingImage4p0" &&
      (type === "t2i" || type === "i2i") &&
      NunchuxKlingImage4RequestSchema.safeParse({
        contents:
          type === "t2i"
            ? [{ type: "prompt", text: "Paint a cat" }]
            : [
                { type: "prompt", text: "Paint @cat" },
                {
                  type: "refer_image",
                  id: "cat",
                  url: "https://example.com/cat.jpg",
                },
              ],
      }).success) ||
    (entry.provider === "nunchux" &&
      (type === "r2v" || type === "v2v") &&
      nunchuxOmniSchemas.get(entry.dotPath)?.safeParse({
        contents: [
          { type: "prompt", text: "A cat moves" },
          {
            type: type === "r2v" ? "refer_image" : "base_video",
            url: "https://example.com/ref",
          },
        ],
      }).success) ||
    (entry.provider === "fal" &&
      ((type === "v2v" && falLeafEditsVideo(fal, entry.dotPath)) ||
        (type === "t2i" && falLeafMakesImageFromText(fal, entry.dotPath)))) ||
    (entry.provider === "wavespeed" &&
      type === "v2v" &&
      wavespeedLeafEditsVideo(
        wavespeed as unknown as Record<string, unknown>,
        entry.dotPath
      ));
  return {
    docsRows: loadEndpointDocRows(),
    sourceHasUrl,
    registryHas,
    leafDocuments,
  };
}

interface EndpointRecord {
  provider: string;
  dotPath: string;
  modelId?: string;
  pricingKey?: string;
  adapter?: string;
  note?: string;
}

/** Each model's MachGen rows; a model with none is left out. */
function machgenRows(
  map: Record<string, EndpointRecord[]>
): Record<string, EndpointRecord[]> {
  return Object.fromEntries(
    Object.entries(map)
      .map(
        ([model, list]) =>
          [model, list.filter((entry) => entry.provider === "machgen")] as const
      )
      .filter(([, list]) => list.length > 0)
  );
}

/** One MachGen generate row per model, with the id `ids` maps it to. */
function machgenGenerate(
  models: string[],
  ids: Readonly<Record<string, string>>
): Record<string, EndpointRecord[]> {
  return Object.fromEntries(
    models.map((model) => [
      model,
      [
        {
          provider: "machgen",
          dotPath: "api.v0.generate",
          modelId: ids[model],
        },
      ],
    ])
  );
}

function frontierFiles(type: string) {
  const dir = path.join(repoRoot, "scripts/frontier", type);
  return {
    snapshot: JSON.parse(
      readFileSync(path.join(dir, "leaderboard.json"), "utf8")
    ) as {
      leaderboardId?: string;
      derived?: boolean;
      sources?: string[];
      sourceUrl: string;
      capturedOn: string;
      methodology: string;
      entries: Array<{
        rank: number;
        model: string;
        creator: string;
        elo: number;
      }>;
    },
    endpointMap: JSON.parse(
      readFileSync(path.join(dir, "endpoints.json"), "utf8")
    ) as Record<string, EndpointRecord[]>,
  };
}

type VideoType = "t2v" | "i2v" | "r2v";

/** The leaf name and KIE id suffix of each video operation. */
const VIDEO_OPERATION: Record<VideoType, { leaf: string; kie: string }> = {
  t2v: { leaf: "textToVideo", kie: "/text-to-video" },
  i2v: { leaf: "imageToVideo", kie: "/image-to-video" },
  r2v: { leaf: "referenceToVideo", kie: "/reference-to-video" },
};

function endpointLabel(entry: EndpointRecord): string {
  return `${entry.provider} ${entry.modelId ?? entry.dotPath}`;
}

/**
 * The `to` endpoint a `from` endpoint implies for the same model: the
 * sibling leaf or KIE id of the other operation, or the same shared callable
 * when its model id is in the `to` registry.
 */
function impliedEndpoint(
  entry: EndpointRecord,
  from: VideoType,
  to: VideoType,
  ctx: ReturnType<typeof liveRegistry>
): EndpointRecord | undefined {
  if (entry.modelId === undefined) {
    const segments = entry.dotPath.split(".");
    if (segments[segments.length - 1] !== VIDEO_OPERATION[from].leaf) {
      return undefined;
    }
    const dotPath = [...segments.slice(0, -1), VIDEO_OPERATION[to].leaf].join(
      "."
    );
    const listed = ctx.docsRows.some(
      (row) =>
        row.provider === entry.provider &&
        row.dotPath === dotPath &&
        row.method === "POST"
    );
    return listed ? { provider: entry.provider, dotPath } : undefined;
  }
  const suffix = VIDEO_OPERATION[from].kie;
  if (entry.modelId.endsWith(suffix)) {
    const modelId =
      entry.modelId.slice(0, -suffix.length) + VIDEO_OPERATION[to].kie;
    return Object.prototype.hasOwnProperty.call(modelInputSchemas, modelId)
      ? { ...entry, modelId }
      : undefined;
  }
  if (entry.modelId.endsWith("-to-video")) return undefined;
  // An adapter names one board's product. It does not pull that product
  // onto the derived reference-to-video board: v2v is its video-reference row.
  if (to === "r2v" && entry.adapter) return undefined;
  return ctx.registryHas(to, entry) ? entry : undefined;
}

/**
 * Endpoints one video type implies for another and the map leaves out. A
 * model off a board is simply unranked there, but r2v is derived: a t2v or
 * i2v model that implies an r2v endpoint belongs on it, unless `belowCut`
 * names it (see `belowDerivedCut`).
 */
function crossTypeProblems(
  maps: Record<VideoType, Record<string, EndpointRecord[]>>,
  ctx: ReturnType<typeof liveRegistry>,
  belowCut: ReadonlySet<string> = new Set()
): string[] {
  const problems: string[] = [];
  const types: VideoType[] = ["t2v", "i2v", "r2v"];
  for (const from of types) {
    for (const to of types) {
      if (from === to) continue;
      for (const [model, list] of Object.entries(maps[from])) {
        const target = maps[to][model];
        if (target === undefined && to !== "r2v") continue;
        if (target === undefined && belowCut.has(model)) continue;
        for (const entry of list) {
          const implied = impliedEndpoint(entry, from, to, ctx);
          if (implied === undefined) continue;
          const listed = (target ?? []).some(
            (candidate) =>
              candidate.provider === implied.provider &&
              candidate.dotPath === implied.dotPath &&
              candidate.modelId === implied.modelId &&
              candidate.adapter === implied.adapter
          );
          if (!listed) {
            problems.push(
              `${model}: ${from} ${endpointLabel(entry)} implies ${to} ${endpointLabel(implied)}`
            );
          }
        }
      }
    }
  }
  return problems;
}

/**
 * Source models absent from a full derived board whose better source Elo is
 * below its last entry. The derivation keeps the top 10 only, so such a model
 * is off r2v even with an r2v endpoint. An equal Elo is not below the cut.
 */
function belowDerivedCut(
  derived: ReadonlyArray<{ model: string; elo: number }>,
  boards: ReadonlyArray<{
    entries: ReadonlyArray<{ model: string; elo: number }>;
  }>
): Set<string> {
  if (derived.length < 10) return new Set();
  const floor = Math.min(...derived.map((entry) => entry.elo));
  const onBoard = new Set(derived.map((entry) => entry.model));
  const best = new Map<string, number>();
  for (const board of boards) {
    for (const entry of board.entries) {
      best.set(entry.model, Math.max(best.get(entry.model) ?? 0, entry.elo));
    }
  }
  return new Set(
    [...best]
      .filter(([model, elo]) => !onBoard.has(model) && elo < floor)
      .map(([model]) => model)
  );
}

function listFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir)) {
    const child = path.join(dir, entry);
    if (statSync(child).isDirectory()) found.push(...listFiles(child));
    else found.push(child);
  }
  return found;
}

/** Drop fenced examples so provider README snippets are not this guard. */
function withoutFences(source: string): string {
  return source.replace(/```[\s\S]*?```/g, "");
}

describe("frontier snapshots", () => {
  const { snapshot, endpointMap } = frontierFiles("i2v");

  it("accepts the catalog and every present type directory", () => {
    expect(catalogProblems(loadCatalog())).toEqual([]);
    expect(structuralProblems()).toEqual([]);
  });

  it("commits the AA-Video-I2V v2.1 top 10 verbatim", () => {
    expect(snapshot.leaderboardId).toBe("AA-Video-I2V v2.1");
    expect(snapshot.sourceUrl).toBe(
      "https://artificialanalysis.ai/video/leaderboard/image-to-video"
    );
    expect(snapshot.capturedOn).toBe("2026-12-09");
    expect(snapshot.methodology).toBe(
      "Elo from blind comparisons by validated private evaluators."
    );
    expect(
      snapshot.entries.map((entry) => [
        entry.rank,
        entry.model,
        entry.creator,
        entry.elo,
      ])
    ).toEqual(I2V_SEED.map((row) => [...row]));
    expect(snapshotProblems(snapshot)).toEqual([]);
    expect(unmappedNames(endpointMap)).toEqual(I2V_UNMAPPED);
    expect(mappedCount(endpointMap)).toBe(7);
    expect(Object.keys(endpointMap)).toHaveLength(10);
    expect(endpointMap["Kling 4.0"]).toEqual([
      {
        provider: "fal",
        dotPath: "kling.v4.imageToVideo",
        pricingKey: "kling/v4/image-to-video",
      },
      {
        provider: "fal",
        dotPath: "kling.v4.flash.imageToVideo",
        pricingKey: "kling/v4/flash/image-to-video",
      },
      { ...KIE_CREATE_TASK, modelId: "kling-4.0/keyframe-to-video" },
      { ...KIE_CREATE_TASK, modelId: "kling-4.0/flash-keyframe-to-video" },
      {
        provider: "wavespeed",
        dotPath: "api.v3.kwaivgi.klingV4p0.imageToVideo",
        pricingKey: "kwaivgi/kling-v4.0/image-to-video",
      },
      {
        provider: "wavespeed",
        dotPath: "api.v3.kwaivgi.klingV4p0Flash.imageToVideo",
        pricingKey: "kwaivgi/kling-v4.0-flash/image-to-video",
      },
      {
        provider: "nunchux",
        dotPath: "v1.klingai.imageToVideo.kling4p0",
        pricingKey: "klingai/image-to-video/kling-4.0",
      },
      {
        provider: "nunchux",
        dotPath: "v2.klingai.imageToVideo.kling4p0Flash",
        pricingKey: "klingai/image-to-video/kling-4.0-flash",
      },
    ]);
  });

  it("rejects a snapshot whose ranks skip, repeat, or pass 10", () => {
    const broken = {
      ...snapshot,
      entries: snapshot.entries.map((entry, index) =>
        index === 2 ? { ...entry, rank: 2 } : entry
      ),
    };
    const problems = snapshotProblems(broken);
    expect(problems.some((problem) => problem.includes("duplicated"))).toBe(
      true
    );
    expect(problems.some((problem) => problem.includes("missing 3"))).toBe(
      true
    );

    const extra = {
      ...snapshot,
      entries: [
        ...snapshot.entries,
        { rank: 11, model: "Eleventh", creator: "Nobody", elo: 1 },
      ],
    };
    expect(
      snapshotProblems(extra).some((problem) => problem.includes("top 10"))
    ).toBe(true);
  });

  it("requires an explicit endpoint list for every leaderboard model", () => {
    const dropped = { ...endpointMap };
    delete dropped["HeyGen Video 1"];
    expect(
      endpointMapProblems(snapshot, dropped).some((problem) =>
        problem.includes("HeyGen Video 1")
      )
    ).toBe(true);
    expect(
      endpointMapProblems(snapshot, { ...endpointMap, Extra: [] }).some(
        (problem) => problem.includes("Extra")
      )
    ).toBe(true);
  });

  it("resolves every mapped i2v endpoint in the live registries", () => {
    const problems = resolutionProblems("i2v", endpointMap, liveRegistry());
    expect(problems).toEqual([]);
  });

  it("reports an endpoint URL that has left the provider source", () => {
    const problems = resolutionProblems("i2v", endpointMap, {
      ...liveRegistry(),
      sourceHasUrl: () => false,
    });
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.every((problem) => problem.includes("is not in"))).toBe(
      true
    );
  });

  it("matches a dedicated leaf by the type keyword and not by editVideo", () => {
    expect(textCarriesTypeKeyword("i2v", "minimax.h3.imageToVideo")).toBe(true);
    expect(textCarriesTypeKeyword("t2i", "nanoBanana2.textToImage")).toBe(true);
    expect(textCarriesTypeKeyword("t2i", "gptImage1p5")).toBe(false);
    expect(textCarriesTypeKeyword("i2i", "models.edit")).toBe(true);
    expect(textCarriesTypeKeyword("i2i", "microsoft.maiImage2p5Pro.edit")).toBe(
      true
    );
    expect(textCarriesTypeKeyword("i2i", "models.editVideo")).toBe(false);
    expect(textCarriesTypeKeyword("t2v", "textToVideo")).toBe(true);
    expect(Object.keys(TYPE_KEYWORDS)).toEqual([
      "t2i",
      "i2i",
      "t2v",
      "i2v",
      "v2v",
      "r2v",
    ]);

    const ctx = {
      docsRows: [
        {
          provider: "fal",
          dotPath: "demo.editVideo",
          method: "POST",
          fullUrl: "https://example.com/editVideo",
          docsUrl: "",
        },
      ],
      sourceHasUrl: () => true,
      registryHas: () => false,
    };
    expect(
      resolutionProblems(
        "i2i",
        { Demo: [{ provider: "fal", dotPath: "demo.editVideo" }] },
        ctx
      ).some((problem) => problem.includes("is not a i2i endpoint"))
    ).toBe(true);
  });

  it("renders an empty endpoint list as not yet in apicity", () => {
    expect(formatEndpoints([])).toBe("not yet in apicity");
  });
});

function unmappedNames(endpointMap: Record<string, unknown[]>): string[] {
  return Object.entries(endpointMap)
    .filter(([, list]) => Array.isArray(list) && list.length === 0)
    .map(([model]) => model);
}

function mappedCount(endpointMap: Record<string, unknown[]>): number {
  return Object.values(endpointMap).filter(
    (list) => Array.isArray(list) && list.length > 0
  ).length;
}

describe("frontier image snapshots", () => {
  const t2i = frontierFiles("t2i");
  const i2i = frontierFiles("i2i");

  it("commits the AA-Image-T2I v2.1 top 10 verbatim", () => {
    expect(t2i.snapshot.leaderboardId).toBe("AA-Image-T2I v2.1");
    expect(t2i.snapshot.sourceUrl).toBe(
      "https://artificialanalysis.ai/image/leaderboard/text-to-image"
    );
    expect(t2i.snapshot.capturedOn).toBe("2026-12-09");
    expect(t2i.snapshot.methodology).toBe(
      "Models are ranked using an Elo rating system derived from blind comparisons judged by our validated private evaluators."
    );
    expect(
      t2i.snapshot.entries.map((entry) => [
        entry.rank,
        entry.model,
        entry.creator,
        entry.elo,
      ])
    ).toEqual(T2I_SEED.map((row) => [...row]));
    expect(snapshotProblems(t2i.snapshot)).toEqual([]);
    expect(unmappedNames(t2i.endpointMap)).toEqual([]);
    expect(mappedCount(t2i.endpointMap)).toBe(10);
    expect(Object.keys(t2i.endpointMap)).toHaveLength(10);
  });

  it("commits the AA-Image-Editing v2.1 top 10 verbatim", () => {
    expect(i2i.snapshot.leaderboardId).toBe("AA-Image-Editing v2.1");
    expect(i2i.snapshot.sourceUrl).toBe(
      "https://artificialanalysis.ai/image/leaderboard/editing"
    );
    expect(i2i.snapshot.capturedOn).toBe("2026-12-09");
    expect(i2i.snapshot.methodology).toBe(
      "Ranks image models on editing an image from a text instruction, by Elo from pairwise human preference votes."
    );
    expect(
      i2i.snapshot.entries.map((entry) => [
        entry.rank,
        entry.model,
        entry.creator,
        entry.elo,
      ])
    ).toEqual(I2I_SEED.map((row) => [...row]));
    expect(snapshotProblems(i2i.snapshot)).toEqual([]);
    expect(unmappedNames(i2i.endpointMap)).toEqual(I2I_UNMAPPED);
    expect(mappedCount(i2i.endpointMap)).toBe(10);
    expect(Object.keys(i2i.endpointMap)).toHaveLength(10);
  });

  it("keeps text-to-image ids out of the edit-only registry", () => {
    const { t2i: text, i2i: edit } = kieImageTaskModels();
    expect(text.has("nano-banana-2-1")).toBe(true);
    expect(edit.has("nano-banana-2-1")).toBe(true);
    expect(text.has("gpt-image-2-text-to-image")).toBe(true);
    expect(edit.has("gpt-image-2-text-to-image")).toBe(false);
    expect(text.has("gpt-image-2-image-to-image")).toBe(false);
    expect(edit.has("gpt-image-2-image-to-image")).toBe(true);
    expect(text.has("grok-imagine-image-2-0/image-edit")).toBe(false);
    expect(edit.has("grok-imagine-image-2-0/text-to-image")).toBe(false);
    expect(edit.has("seedream/5-pro-image-to-image")).toBe(true);
    expect(text.has("seedream/5-pro-text-to-image")).toBe(true);
  });

  it("maps MAI-Image-2.7 text-to-image to fal, WaveSpeed and MachGen", () => {
    expect(t2i.endpointMap["MAI-Image-2.7"]).toEqual([
      {
        provider: "fal",
        dotPath: "microsoft.maiImage2p7.textToImage",
        pricingKey: "microsoft/mai-image-2.7/text-to-image",
      },
      {
        provider: "wavespeed",
        dotPath: "api.v3.microsoft.maiImage2p7.textToImage",
        pricingKey: "microsoft/mai-image-2.7/text-to-image",
      },
      {
        provider: "machgen",
        dotPath: "api.v0.generate",
        modelId: "MAI-Image-2.7",
      },
    ]);
  });

  it("lists Nunchux GPT Image text-to-image below max quality", () => {
    const nunchux = {
      provider: "nunchux",
      dotPath: "v2.openai.images.generations",
    };
    expect(t2i.endpointMap["GPT Image 2.6 Sunburst (max)"]).toContainEqual({
      ...nunchux,
      modelId: "gpt-image-2.6-sunburst",
    });
    expect(t2i.endpointMap["GPT Image 2.6 Flare (max)"]).toContainEqual({
      ...nunchux,
      modelId: "gpt-image-2.6-flare",
    });
    expect(t2i.endpointMap["GPT Image 2.5 Sunburst (max)"]).toContainEqual({
      ...nunchux,
      modelId: "gpt-image-2.5-sunburst",
    });
    expect(t2i.endpointMap["GPT Image 2.5 Flare (max)"]).toContainEqual({
      ...nunchux,
      modelId: "gpt-image-2.5-flare",
    });
    expect(t2i.endpointMap["GPT Image 2 (high)"]).toContainEqual({
      ...nunchux,
      modelId: "gpt-image-2",
      note: "Nunchux caps gpt-image-2 at medium quality. auto renders at medium, and high is rejected, so the board's high setting cannot be reproduced.",
    });
    // The board's (max) setting is not on this route.
    expect(
      NunchuxOpenAiImagesGenerationsRequestSchema.safeParse({
        model: "gpt-image-2.6-sunburst",
        prompt: "a red paper lantern",
        quality: "max",
      }).success
    ).toBe(false);
    expect(
      NunchuxOpenAiImagesGenerationsRequestSchema.shape.model.options[0].options
    ).toEqual([
      "gpt-image-2.6-sunburst",
      "gpt-image-2.6-flare",
      "gpt-image-2.5-sunburst",
      "gpt-image-2.5-flare",
      "gpt-image-2",
    ]);
    expect(
      NunchuxOpenAiImagesGenerationsRequestSchema.safeParse({
        model: "gpt-image-2",
        prompt: "a red paper lantern",
        quality: "high",
      }).success
    ).toBe(false);
  });

  it("lists Nunchux GPT Image edits below max quality", () => {
    const nunchux = {
      provider: "nunchux",
      dotPath: "v2.openai.images.edits",
    };
    expect(i2i.endpointMap["GPT Image 2.6 Sunburst (max)"]).toContainEqual({
      ...nunchux,
      modelId: "gpt-image-2.6-sunburst",
    });
    expect(i2i.endpointMap["GPT Image 2.6 Flare (max)"]).toContainEqual({
      ...nunchux,
      modelId: "gpt-image-2.6-flare",
    });
    expect(i2i.endpointMap["GPT Image 2.5 Sunburst (max)"]).toContainEqual({
      ...nunchux,
      modelId: "gpt-image-2.5-sunburst",
    });
    expect(i2i.endpointMap["GPT Image 2.5 Flare (max)"]).toContainEqual({
      ...nunchux,
      modelId: "gpt-image-2.5-flare",
    });
    // The board's (max) setting is not on this route.
    expect(
      NunchuxOpenAiImagesEditsRequestSchema.safeParse({
        model: "gpt-image-2.6-sunburst",
        prompt: "make the lantern blue",
        images: [{ image_url: "https://example.com/lantern.png" }],
        quality: "max",
      }).success
    ).toBe(false);
    expect(
      NunchuxOpenAiImagesEditsRequestSchema.shape.model.options[0].options
    ).toEqual([
      "gpt-image-2.6-sunburst",
      "gpt-image-2.6-flare",
      "gpt-image-2.5-sunburst",
      "gpt-image-2.5-flare",
      "gpt-image-2",
    ]);
  });

  // Nano Banana 2.1 left t2i on 2026-12-09; Nano Banana 3's Flow rows
  // (ac-fi1oz2) keep the board read live, and this synthetic row keeps an
  // off-board v1.images id resolving through the enum read too.
  it("resolves a Google Flow image id on t2i and i2i", () => {
    const ctx = liveRegistry();
    for (const type of ["t2i", "i2i"] as const) {
      expect(
        resolutionProblems(
          type,
          {
            Demo: [
              {
                provider: "googleflow",
                dotPath: "v1.images",
                modelId: "nano-banana-2",
              },
            ],
          },
          ctx
        )
      ).toEqual([]);
    }
  });

  it("maps WaveSpeed FLUX 3.1 Image to both Quality and Fast rows with explicit mode notes", () => {
    expect(t2i.endpointMap["FLUX 3.1 Image (Quality)"]).toContainEqual({
      provider: "wavespeed",
      dotPath: "api.v3.blackForestLabs.flux3p1Image.textToImage",
      pricingKey: "black-forest-labs/flux-3.1-image/text-to-image",
      note: 'WaveSpeed serves Quality and Fast on one endpoint. Omit mode or pass mode="quality" for Quality.',
    });
    expect(t2i.endpointMap["FLUX 3.1 Image (Fast)"]).toContainEqual({
      provider: "wavespeed",
      dotPath: "api.v3.blackForestLabs.flux3p1Image.textToImage",
      pricingKey: "black-forest-labs/flux-3.1-image/text-to-image",
      note: 'WaveSpeed serves Quality and Fast on one endpoint. Pass mode="fast" for Fast; omitting mode selects Quality.',
    });
    expect(i2i.endpointMap["FLUX 3.1 Image (Quality)"]).toContainEqual({
      provider: "wavespeed",
      dotPath: "api.v3.blackForestLabs.flux3p1Image.edit",
      pricingKey: "black-forest-labs/flux-3.1-image/edit",
      note: 'WaveSpeed serves Quality and Fast on one endpoint. Omit mode or pass mode="quality" for Quality.',
    });
    expect(i2i.endpointMap["FLUX 3.1 Image (Fast)"]).toContainEqual({
      provider: "wavespeed",
      dotPath: "api.v3.blackForestLabs.flux3p1Image.edit",
      pricingKey: "black-forest-labs/flux-3.1-image/edit",
      note: 'WaveSpeed serves Quality and Fast on one endpoint. Pass mode="fast" for Fast; omitting mode selects Quality.',
    });
  });

  it("lists the same Nunchux Kling Image 4.0 endpoint for generation and editing", () => {
    for (const board of [t2i, i2i]) {
      expect(board.endpointMap["Kling Image 4.0"]).toContainEqual({
        provider: "nunchux",
        dotPath: "v2.klingai.imageGeneration.klingImage4p0",
        pricingKey: "klingai/image-generation/kling-image-4.0",
      });
    }
  });

  it("resolves every mapped t2i and i2i endpoint", () => {
    expect(resolutionProblems("t2i", t2i.endpointMap, liveRegistry())).toEqual(
      []
    );
    expect(resolutionProblems("i2i", i2i.endpointMap, liveRegistry())).toEqual(
      []
    );
  });

  it("refuses an edit-only id on t2i and a text-only id on i2i", () => {
    const ctx = liveRegistry();
    const kie = {
      provider: "kie",
      dotPath: "api.v1.jobs.createTask",
    };
    expect(
      resolutionProblems(
        "t2i",
        {
          Demo: [{ ...kie, modelId: "gpt-image-2-image-to-image" }],
        },
        ctx
      ).some((problem) => problem.includes("t2i model registry"))
    ).toBe(true);
    expect(
      resolutionProblems(
        "i2i",
        {
          Demo: [{ ...kie, modelId: "gpt-image-2-text-to-image" }],
        },
        ctx
      ).some((problem) => problem.includes("i2i model registry"))
    ).toBe(true);
    expect(
      resolutionProblems(
        "t2i",
        {
          Demo: [
            {
              provider: "googleflow",
              dotPath: "v1.images",
              modelId: "nano-banana-2.1",
            },
          ],
        },
        ctx
      ).some((problem) => problem.includes("t2i model registry"))
    ).toBe(true);
  });

  // openai.gptImage2 carries no type keyword; it resolves on t2i because its
  // schema takes a prompt and an image count and size, and no media input.
  it("maps GPT Image 2 through fal, KIE, MachGen, OpenAI, WaveSpeed and Nunchux", () => {
    expect(textCarriesTypeKeyword("t2i", "openai.gptImage2")).toBe(false);
    expect(t2i.endpointMap["GPT Image 2 (high)"]).toEqual([
      {
        provider: "fal",
        dotPath: "openai.gptImage2",
        pricingKey: "openai/gpt-image-2",
      },
      {
        provider: "kie",
        dotPath: "api.v1.jobs.createTask",
        modelId: "gpt-image-2-text-to-image",
      },
      {
        provider: "machgen",
        dotPath: "api.v0.generate",
        modelId: "GPT-Image-2",
      },
      {
        provider: "openai",
        dotPath: "v1.images.generations",
        modelId: "gpt-image-2",
      },
      {
        provider: "wavespeed",
        dotPath: "api.v3.openai.gptImage2.textToImage",
        pricingKey: "openai/gpt-image-2/text-to-image",
      },
      {
        provider: "nunchux",
        dotPath: "v2.openai.images.generations",
        modelId: "gpt-image-2",
        note: "Nunchux caps gpt-image-2 at medium quality. auto renders at medium, and high is rejected, so the board's high setting cannot be reproduced.",
      },
    ]);
  });

  // PRICING.openai prices each GPT Image id, so the rows carry no pricingKey.
  it("lists OpenAI's images calls on every mapped GPT Image row", () => {
    const openaiRows = (
      map: Record<string, ReadonlyArray<{ provider: string }>>
    ) =>
      Object.fromEntries(
        Object.entries(map).flatMap(([model, entries]) =>
          entries
            .filter((entry) => entry.provider === "openai")
            .map((entry) => [model, entry])
        )
      );
    const row = (dotPath: string, modelId: string) => ({
      provider: "openai",
      dotPath,
      modelId,
    });
    expect(openaiRows(t2i.endpointMap)).toEqual({
      "GPT Image 2.6 Sunburst (max)": row(
        "v1.images.generations",
        "gpt-image-2.6-sunburst"
      ),
      "GPT Image 2.6 Flare (max)": row(
        "v1.images.generations",
        "gpt-image-2.6-flare"
      ),
      "GPT Image 2.5 Sunburst (max)": row(
        "v1.images.generations",
        "gpt-image-2.5-sunburst"
      ),
      "GPT Image 2.5 Flare (max)": row(
        "v1.images.generations",
        "gpt-image-2.5-flare"
      ),
      "GPT Image 2 (high)": row("v1.images.generations", "gpt-image-2"),
    });
    expect(openaiRows(i2i.endpointMap)).toEqual({
      "GPT Image 2.6 Sunburst (max)": row(
        "v1.images.edits",
        "gpt-image-2.6-sunburst"
      ),
      "GPT Image 2.6 Flare (max)": row(
        "v1.images.edits",
        "gpt-image-2.6-flare"
      ),
      "GPT Image 2.5 Sunburst (max)": row(
        "v1.images.edits",
        "gpt-image-2.5-sunburst"
      ),
      "GPT Image 2.5 Flare (max)": row(
        "v1.images.edits",
        "gpt-image-2.5-flare"
      ),
    });
  });

  it("takes an unnamed t2i leaf only when its schema documents text to image", () => {
    const ctx = liveRegistry();
    expect(
      ctx.leafDocuments("t2i", { provider: "fal", dotPath: "openai.gptImage2" })
    ).toBe(true);
    for (const dotPath of [
      "openai.gptImage2.edit",
      "krea.v3.edit",
      "minimax.h3.textToVideo",
    ]) {
      expect(ctx.leafDocuments("t2i", { provider: "fal", dotPath })).toBe(
        false
      );
    }
    expect(
      resolutionProblems(
        "t2i",
        { Demo: [{ provider: "fal", dotPath: "openai.gptImage2.edit" }] },
        ctx
      )
    ).toEqual(['"Demo"[0] fal openai.gptImage2.edit is not a t2i endpoint']);
    expect(
      ctx.leafDocuments("i2i", { provider: "fal", dotPath: "openai.gptImage2" })
    ).toBe(false);
  });

  it("takes a free-string image id only from the pinned upstream list", () => {
    const ctx = liveRegistry();
    const xai = { provider: "xai", dotPath: "v1.images.generations" };
    const google = {
      provider: "google",
      dotPath: "v1.publishers.google.models.generateContent",
    };
    const refused = (type: string, entry: EndpointRecord) =>
      resolutionProblems(type, { Demo: [entry] }, ctx).some((problem) =>
        problem.includes(`${type} model registry`)
      );
    expect(refused("t2i", { ...xai, modelId: "grok-imagine-image-2.0" })).toBe(
      false
    );
    expect(refused("t2i", { ...xai, modelId: "grok-imagine-image" })).toBe(
      true
    );
    expect(refused("i2i", { ...xai, modelId: "grok-imagine-image-2.0" })).toBe(
      true
    );
    expect(
      refused("t2i", { ...google, modelId: "gemini-3.1-flash-image" })
    ).toBe(false);
    expect(refused("t2i", { ...google, modelId: "gemini-3-pro-image" })).toBe(
      true
    );
    const googleGlobal = {
      provider: "google",
      dotPath:
        "v1.projects.locations.global.publishers.google.models.generateContent",
    };
    expect(
      refused("t2i", { ...googleGlobal, modelId: "gemini-nano-banana-2.1" })
    ).toBe(false);
    expect(
      refused("i2i", { ...googleGlobal, modelId: "gemini-nano-banana-2.1" })
    ).toBe(false);
    expect(
      refused("t2i", { ...googleGlobal, modelId: "gemini-3-pro-image" })
    ).toBe(true);
    // The schema takes any model string, so the pin is the only list.
    expect(
      XaiImageGenerateRequestSchema.safeParse({
        prompt: "frontier",
        model: "grok-imagine-image-2.0",
      }).success
    ).toBe(true);

    expect(t2i.endpointMap["Grok Imagine Image 2.0"]).toBeUndefined();
  });

  it("lists MachGen through its generate call for t2i and i2i", () => {
    expect(machgenRows(t2i.endpointMap)).toEqual(
      machgenGenerate(Object.keys(MACHGEN_IMAGE_IDS), MACHGEN_IMAGE_IDS)
    );
    expect(machgenRows(i2i.endpointMap)).toEqual(
      machgenGenerate(
        [
          "MAI-Image-2.7",
          "GPT Image 2.6 Sunburst (max)",
          "GPT Image 2.6 Flare (max)",
          "GPT Image 2.5 Sunburst (max)",
          "GPT Image 2.5 Flare (max)",
          "MAI-Image-2.7-Flash",
        ],
        {
          ...MACHGEN_IMAGE_IDS,
          "MAI-Image-2.7-Flash": "MAI-Image-2.7-Flash",
        }
      )
    );
  });
});

function seedRows(snapshot: {
  entries: Array<{ rank: number; model: string; creator: string; elo: number }>;
}) {
  return snapshot.entries.map((entry) => [
    entry.rank,
    entry.model,
    entry.creator,
    entry.elo,
  ]);
}

describe("frontier video snapshots", () => {
  const t2v = frontierFiles("t2v");
  const i2v = frontierFiles("i2v");
  const v2v = frontierFiles("v2v");
  const r2v = frontierFiles("r2v");
  const kie = { provider: "kie", dotPath: "api.v1.jobs.createTask" };
  /** The boards r2v re-ranks, in the order its snapshot names them. */
  const sources = [t2v.snapshot, i2v.snapshot].map((snapshot) => ({
    leaderboardId: snapshot.leaderboardId ?? "",
    entries: snapshot.entries,
  }));

  it("commits the AA-Video-T2V v2.1 top 10 verbatim", () => {
    expect(t2v.snapshot.leaderboardId).toBe("AA-Video-T2V v2.1");
    expect(t2v.snapshot.sourceUrl).toBe(
      "https://artificialanalysis.ai/video/leaderboard/text-to-video"
    );
    expect(t2v.snapshot.capturedOn).toBe("2026-12-09");
    expect(t2v.snapshot.methodology).toBe(
      "Elo from blind comparisons by validated private evaluators."
    );
    expect(seedRows(t2v.snapshot)).toEqual(T2V_SEED.map((row) => [...row]));
    expect(snapshotProblems(t2v.snapshot)).toEqual([]);
    expect(unmappedNames(t2v.endpointMap)).toEqual(T2V_UNMAPPED);
    expect(mappedCount(t2v.endpointMap)).toBe(8);
    expect(Object.keys(t2v.endpointMap)).toHaveLength(10);
    expect(t2v.endpointMap["MAGI-2"]).toEqual([
      {
        provider: "wavespeed",
        dotPath: "api.v3.sandAi.magi2.textToVideo",
        pricingKey: "sand-ai/magi-2/text-to-video",
      },
      {
        provider: "fal",
        dotPath: "sandAi.magi2.textToVideo",
        pricingKey: "sand-ai/magi-2/text-to-video",
      },
    ]);
  });

  it("commits the AA-Video-Editing v1.2 top 10 verbatim", () => {
    expect(v2v.snapshot.leaderboardId).toBe("AA-Video-Editing v1.2");
    expect(v2v.snapshot.sourceUrl).toBe(
      "https://artificialanalysis.ai/video/leaderboard/video-editing"
    );
    expect(v2v.snapshot.capturedOn).toBe("2026-12-09");
    expect(v2v.snapshot.methodology).toBe(
      "Ranks video models on editing a video from a text instruction, audio kept, by Elo from pairwise human preference votes."
    );
    expect(seedRows(v2v.snapshot)).toEqual(V2V_SEED.map((row) => [...row]));
    expect(snapshotProblems(v2v.snapshot)).toEqual([]);
    expect(unmappedNames(v2v.endpointMap)).toEqual(V2V_UNMAPPED);
    expect(mappedCount(v2v.endpointMap)).toBe(10);
    expect(Object.keys(v2v.endpointMap)).toHaveLength(10);
  });

  it("derives r2v from the t2v and i2v top 10", () => {
    expect(r2v.snapshot.derived).toBe(true);
    expect(r2v.snapshot.sources).toEqual([
      "AA-Video-T2V v2.1",
      "AA-Video-I2V v2.1",
    ]);
    expect(r2v.snapshot).not.toHaveProperty("leaderboardId");
    expect(r2v.snapshot.sourceUrl).toBe(t2v.snapshot.sourceUrl);
    expect(r2v.snapshot.capturedOn).toBe("2026-12-09");
    expect(r2v.snapshot.methodology).toBe(
      "Derived: models from the text-to-video and image-to-video top 10 with a reference-to-video endpoint, ordered by the better of their two Elos; Artificial Analysis publishes no reference-to-video leaderboard."
    );
    expect(seedRows(r2v.snapshot)).toEqual(R2V_SEED.map((row) => [...row]));
    expect(snapshotProblems(r2v.snapshot)).toEqual([]);
    expect(derivedProblems(r2v.snapshot, r2v.endpointMap, sources)).toEqual([]);
    expect(unmappedNames(r2v.endpointMap)).toEqual([]);
    expect(mappedCount(r2v.endpointMap)).toBe(10);
    expect(r2v.endpointMap["MAGI-2"]).toEqual([
      {
        provider: "wavespeed",
        dotPath: "api.v3.sandAi.magi2.referenceToVideo",
        pricingKey: "sand-ai/magi-2/reference-to-video",
      },
      {
        provider: "fal",
        dotPath: "sandAi.magi2.referenceToVideo",
        pricingKey: "sand-ai/magi-2/reference-to-video",
      },
    ]);
    expect(r2v.endpointMap["Kling 4.0"]).toEqual([
      {
        provider: "fal",
        dotPath: "kling.v4.referenceToVideo",
        pricingKey: "kling/v4/reference-to-video",
      },
      {
        provider: "fal",
        dotPath: "kling.v4.flash.referenceToVideo",
        pricingKey: "kling/v4/flash/reference-to-video",
      },
      { ...KIE_CREATE_TASK, modelId: "kling-4.0/reference-to-video" },
      { ...KIE_CREATE_TASK, modelId: "kling-4.0/flash-reference-to-video" },
      {
        provider: "wavespeed",
        dotPath: "api.v3.kwaivgi.klingV4p0.referenceToVideo",
        pricingKey: "kwaivgi/kling-v4.0/reference-to-video",
      },
      {
        provider: "wavespeed",
        dotPath: "api.v3.kwaivgi.klingV4p0Flash.referenceToVideo",
        pricingKey: "kwaivgi/kling-v4.0-flash/reference-to-video",
      },
      {
        provider: "nunchux",
        dotPath: "v1.klingai.omniVideo.kling4p0",
        pricingKey: "klingai/omni-video/kling-4.0",
      },
      {
        provider: "nunchux",
        dotPath: "v2.klingai.omniVideo.kling4p0Flash",
        pricingKey: "klingai/omni-video/kling-4.0-flash",
      },
    ]);

    const ranked = [
      ...new Set([
        ...Object.keys(t2v.endpointMap),
        ...Object.keys(i2v.endpointMap),
      ]),
    ];
    expect(ranked.filter((model) => !(model in r2v.endpointMap))).toEqual(
      R2V_LEFT_OUT
    );
  });

  it("refuses a derived entry out of order, off its sources, or unmapped", () => {
    const entries = r2v.snapshot.entries;
    const problemsFor = (
      changed: Array<(typeof entries)[number]>,
      endpointMap = r2v.endpointMap,
      boards = sources
    ) =>
      derivedProblems(
        { ...r2v.snapshot, entries: changed },
        endpointMap,
        boards
      );

    // MAGI-2 (1162) ahead of Dreamina Seedance 2.5 (1163).
    const swapped = [entries[3], entries[2], ...entries.slice(4)];
    expect(
      problemsFor([entries[0], entries[1], ...swapped]).some((problem) =>
        problem.includes("best Elo down")
      )
    ).toBe(true);
    // Dreamina Seedance 2.5 (1163, i2v) ahead of MiniMax H3 (768p) (1163, t2v).
    const tied = [entries[2], entries[1], ...entries.slice(3)];
    expect(
      problemsFor([entries[0], ...tied]).some((problem) =>
        problem.includes("best Elo down")
      )
    ).toBe(true);
    // Dreamina Seedance 2.5 has 1151 on t2v and its better 1163 on i2v.
    expect(
      problemsFor(
        entries.map((entry) =>
          entry.model === "Dreamina Seedance 2.5"
            ? { ...entry, elo: 1151 }
            : entry
        )
      ).some((problem) => problem.includes("elo must be 1163"))
    ).toBe(true);
    // MiniMax H3 Max reaches r2v from t2v alone, so a creator that board
    // does not give it is refused.
    const creditMiniMax = (entry: (typeof entries)[number]) =>
      entry.model === "MiniMax H3 Max"
        ? { ...entry, creator: "MiniMax" }
        : entry;
    expect(
      problemsFor(
        entries.map(creditMiniMax),
        r2v.endpointMap,
        sources.map((source) =>
          source.leaderboardId === "AA-Video-I2V v2.1"
            ? { ...source, entries: source.entries.map(creditMiniMax) }
            : source
        )
      ).some((problem) => problem.includes("AA-Video-T2V v2.1 gives it"))
    ).toBe(true);
    // Aleph 2.0 is on the video-editing board, which r2v does not re-rank.
    expect(
      problemsFor([
        ...entries,
        { rank: 7, model: "Aleph 2.0", creator: "Runway", elo: 1006 },
      ]).some((problem) => problem.includes("is in no source snapshot"))
    ).toBe(true);
    expect(
      problemsFor(entries, { ...r2v.endpointMap, "MiniMax H3 Max": [] }).some(
        (problem) => problem.includes("has no endpoint")
      )
    ).toBe(true);
  });

  it("refuses a derived snapshot with a leaderboardId or without sources", () => {
    expect(
      snapshotProblems({ ...r2v.snapshot, leaderboardId: "AA-Video-R2V" })
    ).toContain(
      "a derived snapshot names its sources instead of a leaderboardId"
    );
    expect(snapshotProblems({ ...r2v.snapshot, sources: [] })).toContain(
      "snapshot.sources must list the source leaderboard ids"
    );
    expect(
      snapshotProblems({ ...t2v.snapshot, sources: ["AA-Video-I2V v2.1"] })
    ).toContain("snapshot.sources belongs to a derived snapshot");
  });

  it("matches t2v, v2v and r2v leaves by their type keywords", () => {
    expect(textCarriesTypeKeyword("t2v", "minimax.h3.textToVideo")).toBe(true);
    expect(textCarriesTypeKeyword("t2v", "minimax.h3.imageToVideo")).toBe(
      false
    );
    expect(textCarriesTypeKeyword("v2v", "wan.v2p7.editVideo")).toBe(true);
    expect(
      textCarriesTypeKeyword(
        "v2v",
        "https://fal.run/fal-ai/wan/v2.7/edit-video"
      )
    ).toBe(true);
    expect(textCarriesTypeKeyword("v2v", "geminiOmniFlash.v1p1.edit")).toBe(
      false
    );
    expect(textCarriesTypeKeyword("v2v", "minimax.h3Max.extendVideo")).toBe(
      false
    );
    expect(textCarriesTypeKeyword("r2v", "minimax.h3.referenceToVideo")).toBe(
      true
    );
    expect(
      textCarriesTypeKeyword(
        "r2v",
        "https://fal.run/minimax/h3/reference-to-video"
      )
    ).toBe(true);
    expect(textCarriesTypeKeyword("r2v", "minimax.h3.imageToVideo")).toBe(
      false
    );
  });

  it("sorts KIE video ids into the t2v, v2v and r2v registries", () => {
    const { t2v: text, v2v: edit, r2v: reference } = kieVideoTaskModels();
    for (const id of [
      "wan/3-0-video",
      "minimax-h3/text-to-video",
      "bytedance/seedance-2-5",
      "google/gemini-omni-flash-1-1",
      "google/gemini-omni-flash-1-2",
    ]) {
      expect(text.has(id), id).toBe(true);
    }
    for (const id of [
      "minimax-h3/image-to-video",
      "minimax-h3/reference-to-video",
      "grok-imagine-video-1-5-preview",
      "kling-3.0-omni/transformation",
      "bytedance/seedance-2-5-draft",
    ]) {
      expect(text.has(id), id).toBe(false);
    }
    for (const id of [
      "happyhorse/video-edit",
      "wan/2-7-videoedit",
      "kling-3.0-omni/transformation",
      "google/gemini-omni-flash-1-2",
    ]) {
      expect(edit.has(id), id).toBe(true);
    }
    for (const id of [
      "minimax-h3/text-to-video",
      "topaz/video-upscale",
      "volcengine/video-to-video-lip-sync",
      "pixverse-v6/extend",
    ]) {
      expect(edit.has(id), id).toBe(false);
    }
    for (const id of [
      "minimax-h3/reference-to-video",
      "happyhorse-1-1/reference-to-video",
      "wan/3-0-video",
      "google/gemini-omni-flash-1-1",
      "google/gemini-omni-flash-1-2",
    ]) {
      expect(reference.has(id), id).toBe(true);
    }
    for (const id of [
      "grok-imagine/image-to-video",
      "happyhorse-1-1/image-to-video",
      "minimax-h3/text-to-video",
    ]) {
      expect(reference.has(id), id).toBe(false);
    }
  });

  it("resolves every mapped t2v, v2v and r2v endpoint", () => {
    const ctx = liveRegistry();
    expect(resolutionProblems("t2v", t2v.endpointMap, ctx)).toEqual([]);
    expect(resolutionProblems("v2v", v2v.endpointMap, ctx)).toEqual([]);
    expect(resolutionProblems("r2v", r2v.endpointMap, ctx)).toEqual([]);
  });

  it("takes a WaveSpeed video-edit leaf as v2v from its schema", () => {
    const ctx = liveRegistry();
    expect(
      ctx.leafDocuments("v2v", {
        provider: "wavespeed",
        dotPath: "api.v3.alibaba.wan3p0.videoEdit",
      })
    ).toBe(true);
    expect(
      ctx.leafDocuments("v2v", {
        provider: "wavespeed",
        dotPath: "api.v3.alibaba.wan3p0.imageToVideo",
      })
    ).toBe(false);
    expect(
      ctx.leafDocuments("r2v", {
        provider: "wavespeed",
        dotPath: "api.v3.alibaba.wan3p0.videoEdit",
      })
    ).toBe(false);
  });

  it("takes an unnamed v2v leaf only when its schema documents a video edit", () => {
    const ctx = liveRegistry();
    for (const dotPath of [
      "geminiOmniFlash.v1p1.edit",
      "bytedance.seedance2p5.referenceToVideo",
      "bytedance.seedance2p5.us.referenceToVideo",
    ]) {
      expect(ctx.leafDocuments("v2v", { provider: "fal", dotPath })).toBe(true);
    }
    for (const dotPath of [
      "bytedance.seedance2p0.referenceToVideo",
      "minimax.h3Max.extendVideo",
      "wan.v2p7.edit",
    ]) {
      expect(ctx.leafDocuments("v2v", { provider: "fal", dotPath })).toBe(
        false
      );
      expect(
        resolutionProblems("v2v", { Demo: [{ provider: "fal", dotPath }] }, ctx)
      ).toEqual([`"Demo"[0] fal ${dotPath} is not a v2v endpoint`]);
    }
    expect(
      ctx.leafDocuments("r2v", {
        provider: "fal",
        dotPath: "geminiOmniFlash.v1p1.edit",
      })
    ).toBe(false);
  });

  it("refuses an id outside each video registry", () => {
    const ctx = liveRegistry();
    const refused = (type: string, entry: EndpointRecord) =>
      resolutionProblems(type, { Demo: [entry] }, ctx).some((problem) =>
        problem.includes(`${type} model registry`)
      );
    expect(
      refused("t2v", { ...kie, modelId: "minimax-h3/image-to-video" })
    ).toBe(true);
    expect(
      refused("v2v", { ...kie, modelId: "minimax-h3/text-to-video" })
    ).toBe(true);
    expect(refused("v2v", { ...kie, modelId: "topaz/video-upscale" })).toBe(
      true
    );
    expect(
      refused("r2v", { ...kie, modelId: "grok-imagine/image-to-video" })
    ).toBe(true);
    const googleflow = { provider: "googleflow", dotPath: "v1.videos" };
    expect(refused("r2v", { ...googleflow, modelId: "veo-3.1-quality" })).toBe(
      true
    );
    expect(refused("v2v", { ...googleflow, modelId: "veo-3.1-fast" })).toBe(
      true
    );
    expect(
      refused("v2v", {
        provider: "alibaba",
        dotPath: ALIBABA_VIDEO_SYNTHESIS,
        modelId: "wan2.7-i2v",
      })
    ).toBe(true);
    expect(
      refused("r2v", {
        provider: "xai",
        dotPath: "v1.videos.generations",
        modelId: "grok-imagine-image-quality",
      })
    ).toBe(true);
    expect(
      refused("i2v", {
        provider: "xai",
        dotPath: "v1.videos.generations",
        modelId: "grok-imagine-image-quality",
      })
    ).toBe(true);
  });

  it("lists MachGen through its generate call for each supported video mode", () => {
    const expected = (models: string[]) => machgenGenerate(models, MACHGEN_IDS);
    const hyperflow = {
      provider: "machgen",
      dotPath: "api.v0.generate",
      modelId: "MiniMax-H3-Turbo",
      adapter: "hyperflow",
      note: "The open weights are the product, reached through MiniMax-H3-Turbo at 480p and 768p. Video-to-video is reference-to-video with a video reference.",
    };
    const pika = {
      provider: "machgen",
      dotPath: "api.v0.generate",
      modelId: "MiniMax-H3-Turbo",
      adapter: "pika_h3_flex",
      note: "MachGen runs the open weights through MiniMax-H3-Turbo at 480p and 768p. The board rated Pika's own 1080p service, which apicity does not wrap. This is how the model is reached through apicity, not that it equals the rated service. Video-to-video is reference-to-video with a video reference.",
    };
    expect(machgenRows(t2v.endpointMap)).toEqual({
      ...expected([
        "Wan 3.0",
        "MiniMax H3 (768p)",
        "Dreamina Seedance 2.5",
        "Gemini Omni Flash 1.2",
      ]),
      "Hyperflow H3": [hyperflow],
    });
    expect(machgenRows(i2v.endpointMap)).toEqual({
      ...expected([
        "Dreamina Seedance 2.5",
        "Dreamina Seedance 2.0",
        "MiniMax H3 (768p)",
        "Dreamina Seedance 2.5 Flash (720p)",
      ]),
    });
    expect(machgenRows(r2v.endpointMap)).toEqual({
      ...expected([
        "Wan 3.0",
        "MiniMax H3 (768p)",
        "Dreamina Seedance 2.5",
        "Dreamina Seedance 2.0",
        "Gemini Omni Flash 1.2",
        "Dreamina Seedance 2.5 Flash (720p)",
      ]),
      "Hyperflow H3": [hyperflow],
    });
    expect(machgenRows(v2v.endpointMap)).toEqual({
      ...expected(["Gemini Omni Flash 1.2", "Dreamina Seedance 2.5"]),
      "Hyperflow H3": [hyperflow],
      "Pika H3 Flex": [pika],
    });
  });

  it("refuses a MachGen id on a type MachGen does not run it for", () => {
    const ctx = liveRegistry();
    const refused = (type: string, modelId: string) =>
      resolutionProblems(
        type,
        {
          Demo: [{ provider: "machgen", dotPath: "api.v0.generate", modelId }],
        },
        ctx
      ).some((problem) => problem.includes(`machgen ${type} model registry`));
    expect(refused("i2v", "Grok-Imagine-Video-1.5")).toBe(false);
    expect(refused("t2v", "Grok-Imagine-Video-1.5")).toBe(true);
    expect(refused("r2v", "Grok-Imagine-Video-1.5")).toBe(true);
    for (const type of ["t2v", "i2v", "r2v"]) {
      expect(refused(type, "Topaz-Video-Precision"), type).toBe(true);
    }
    expect(refused("i2v", "MiniMax-H3-Turbo")).toBe(false);
    expect(refused("t2v", "Vidu-Q4-Preview")).toBe(true);
    expect(refused("v2v", "MiniMax-H3-Turbo")).toBe(true);
    expect(
      resolutionProblems(
        "v2v",
        {
          Demo: [
            {
              provider: "machgen",
              dotPath: "api.v0.generate",
              modelId: "MiniMax-H3-Turbo",
              adapter: "hyperflow",
            },
          ],
        },
        ctx
      )
    ).toEqual([]);
    expect(
      impliedEndpoint(
        {
          provider: "machgen",
          dotPath: "api.v0.generate",
          modelId: "MiniMax-H3-Turbo",
          adapter: "hyperflow",
        },
        "t2v",
        "r2v",
        ctx
      )
    ).toBeUndefined();
    expect(refused("v2v", "Seedance-2.5")).toBe(false);
    expect(refused("v2v", "Gemini-Omni-1.2-Flash")).toBe(false);
    expect(refused("t2v", "Gemini-Omni-1.2-Flash")).toBe(false);
    expect(refused("i2v", "Gemini-Omni-1.2-Flash")).toBe(false);
    expect(refused("r2v", "Gemini-Omni-1.2-Flash")).toBe(false);
    expect(refused("i2v", "Seedance-2.5-Flash")).toBe(false);
    expect(refused("r2v", "Seedance-2.5-Flash")).toBe(false);
    // No edit operation on its R2V surface.
    expect(refused("v2v", "Seedance-2.5-Flash")).toBe(true);
    expect(refused("v2v", "Seedance-2.0")).toBe(true);
    expect(refused("v2v", "Alibaba-Wan-3.0")).toBe(true);
    expect(refused("t2i", "MiniMax-H3")).toBe(true);
    expect(refused("t2i", "GPT-Image-2")).toBe(false);
    expect(refused("i2i", "Nano-Banana-2")).toBe(false);
    expect(refused("i2v", "GPT-Image-2")).toBe(true);
    expect(refused("v2v", "Nano-Banana-2.1")).toBe(true);
  });

  it("lists the same model's endpoints across t2v, i2v and r2v", () => {
    const ctx = liveRegistry();
    const maps = {
      t2v: t2v.endpointMap,
      i2v: i2v.endpointMap,
      r2v: r2v.endpointMap,
    };
    const belowCut = belowDerivedCut(r2v.snapshot.entries, sources);
    expect([...belowCut]).toEqual(R2V_BELOW_CUT);
    expect(crossTypeProblems(maps, ctx, belowCut)).toEqual([]);
    // HeyGen Video 1 has reference endpoints below the cutoff.
    expect(crossTypeProblems(maps, ctx)).toEqual([
      "HeyGen Video 1: i2v fal heygen.heygenVideo.imageToVideo implies r2v fal heygen.heygenVideo.referenceToVideo",
      "HeyGen Video 1: i2v wavespeed api.v3.heygen.video1p0.imageToVideo implies r2v wavespeed api.v3.heygen.video1p0.referenceToVideo",
    ]);

    const withoutTwin = {
      ...maps,
      r2v: {
        ...maps.r2v,
        "Dreamina Seedance 2.5": maps.r2v["Dreamina Seedance 2.5"].filter(
          (entry) => !entry.dotPath.includes(".us.")
        ),
      },
    };
    expect(crossTypeProblems(withoutTwin, ctx)).toContain(
      "Dreamina Seedance 2.5: t2v fal bytedance.seedance2p5.us.textToVideo implies r2v fal bytedance.seedance2p5.us.referenceToVideo"
    );
    const withoutModel = { ...maps, r2v: { ...maps.r2v } };
    delete withoutModel.r2v["MiniMax H3 (768p)"];
    expect(crossTypeProblems(withoutModel, ctx)).toContain(
      "MiniMax H3 (768p): i2v kie minimax-h3/image-to-video implies r2v kie minimax-h3/reference-to-video"
    );

    // A KIE row that names no model id is on the same call but is not the
    // twin of the r2v shared id, so the i2v twin is missing.
    const withoutModelId = {
      ...maps,
      i2v: {
        ...maps.i2v,
        "Dreamina Seedance 2.0": maps.i2v["Dreamina Seedance 2.0"].map(
          (entry) =>
            entry.provider === "kie"
              ? {
                  provider: "kie",
                  dotPath: entry.dotPath,
                  pricingKey: "unpriced",
                }
              : entry
        ),
      },
    };
    expect(crossTypeProblems(withoutModelId, ctx)).toContain(
      "Dreamina Seedance 2.0: r2v kie bytedance/seedance-2 implies i2v kie bytedance/seedance-2"
    );
  });
});

describe("frontier generated registry", () => {
  it("keeps data.ts equal to a fresh render and FRONTIER equal to the JSON", async () => {
    const rendered = await renderFrontierModule();
    expect(readFileSync(FRONTIER_DATA_PATH, "utf8")).toBe(rendered);
    expect(rendered).toContain("Generated by pnpm run gen:frontier");
    expect(rendered).toContain("Do not edit");

    const { snapshot, endpointMap } = frontierFiles("i2v");
    expect(FRONTIER.i2v.entries.map((entry) => entry.model)).toEqual(
      snapshot.entries.map((entry) => entry.model)
    );
    for (const entry of FRONTIER.i2v.entries) {
      expect(entry.endpoints).toEqual(endpointMap[entry.model]);
    }
    for (const type of ["t2i", "i2i", "t2v", "v2v", "r2v"] as const) {
      const files = frontierFiles(type);
      expect(FRONTIER[type].entries.map((entry) => entry.model)).toEqual(
        files.snapshot.entries.map((entry) => entry.model)
      );
      for (const entry of FRONTIER[type].entries) {
        expect(entry.endpoints).toEqual(files.endpointMap[entry.model]);
      }
    }
    expect(FRONTIER.r2v).toMatchObject({
      leaderboardId: "",
      sourceUrl:
        "https://artificialanalysis.ai/video/leaderboard/text-to-video",
      capturedOn: "2026-12-09",
    });
    expect(frontier("video-editing")).toEqual(frontier("v2v"));
    // googleflow's omni-flash runs as Omni 1.2 Flash since Google retired
    // Omni 1.1 Flash on 2026-12-05, so it no longer reaches the 1.1 row.
    expect(
      frontier("v2v", { provider: "googleflow" }).map((row) => row.model)
    ).toEqual(["Gemini Omni Flash 1.2"]);
    expect(
      frontier("video-editing", { provider: "googleflow" }).map(
        (row) => row.model
      )
    ).toEqual(["Gemini Omni Flash 1.2"]);
    expect(
      frontier("r2v", { provider: "googleflow" }).map((row) => row.model)
    ).toEqual(["Gemini Omni Flash 1.2"]);
    expect(
      frontier("t2v", { provider: "googleflow" }).map((row) => row.model)
    ).toEqual(["Gemini Omni Flash 1.2"]);
    expect(
      frontier("v2v", { provider: "google" }).map((row) => row.model)
    ).toEqual(["Gemini Omni Flash 1.2", "Gemini Omni Flash 1.1"]);
    expect(
      frontier("r2v", { provider: "google" }).map((row) => row.model)
    ).toEqual(["Gemini Omni Flash 1.2"]);
    expect(
      frontier("t2v", { provider: "google" }).map((row) => row.model)
    ).toEqual(["Gemini Omni Flash 1.2"]);
    expect([...new Set(frontier("r2v").map((row) => row.model))]).toEqual(
      R2V_SEED.map((row) => row[1])
    );

    // An unmapped model has no endpoint, so it yields no row.
    const rows = frontier("i2v");
    expect([...new Set(rows.map((row) => row.model))]).toEqual(
      I2V_SEED.map((row) => row[1]).filter(
        (model) => !I2V_UNMAPPED.includes(model)
      )
    );
    expect(frontier("image-to-video")).toEqual(rows);
    expect(
      frontier("t2v").find((row) => row.model === "Hyperflow H3")
    ).toMatchObject({
      provider: "machgen",
      dotPath: "api.v0.generate",
      modelId: "MiniMax-H3-Turbo",
      adapter: "hyperflow",
    });
    expect(
      frontier("v2v").find((row) => row.model === "Pika H3 Flex")?.note
    ).toContain("1080p");
    expect(frontierType("image-editing")).toBe("i2i");
    expect(frontierType("nope")).toBeUndefined();
    expect(() => frontier("nope")).toThrow(RangeError);
    expect(() => frontier("nope")).toThrow(/t2i, i2i, t2v, i2v, v2v, r2v/);

    const model = loadFrontierModel();
    expect(model.frontier.i2v.entries).toEqual(FRONTIER.i2v.entries);
  });

  it("keeps docs/frontier.md equal to a fresh render", async () => {
    const rendered = await renderFrontierDocument();
    const doc = readFileSync(DOCS_PATH, "utf8");
    expect(doc).toBe(rendered);
    expect(doc).toContain("Coverage policy (2026-10-22)");
    expect(doc).toContain(
      "reference-to-video is derived because no leaderboard"
    );
    expect(doc).toContain("leaderboard\nexists.");
    expect(doc).toContain("image-to-video),\ncaptured 2026-12-09");
    expect(doc).toContain("text-to-image),\ncaptured 2026-12-09");
    expect(doc).toContain("editing),\ncaptured 2026-12-09");
    expect(doc).toContain("text-to-video),\ncaptured 2026-12-09");
    expect(doc).toContain("video-editing),\ncaptured 2026-12-09");
    expect(doc).toContain("not yet in apicity");
    expect(doc).not.toMatch(/^, captured /m);
    expect(doc).not.toContain("no data yet");
    for (const heading of [
      "## text-to-image (`t2i`)",
      "## image-to-image (`i2i`)",
      "## text-to-video (`t2v`)",
      "## image-to-video (`i2v`)",
      "## video-to-video (`v2v`)",
      "## reference-to-video (`r2v`)",
    ]) {
      expect(doc).toContain(heading);
    }
    const derived = doc.slice(doc.indexOf("## reference-to-video"));
    expect(derived).toContain(
      "[AA-Video-T2V v2.1](https://artificialanalysis.ai/video/leaderboard/text-to-video)\nand\n[AA-Video-I2V v2.1](https://artificialanalysis.ai/video/leaderboard/image-to-video),\ncaptured 2026-12-09. Derived:"
    );
    expect(doc).toContain("fal `minimax.h3.imageToVideo`");
    expect(doc).toContain("kie `minimax-h3/image-to-video`");
    expect(doc).toContain("fal `geminiOmniFlash.v1p1.edit`");
    expect(doc).toContain("FLUX 3.1 Image (Quality)");
    expect(doc).toContain("machgen `Alibaba-Wan-3.0`");
    expect(doc).toContain("machgen `MiniMax-H3-Turbo adapter=hyperflow`");
    expect(doc).toContain("machgen `MiniMax-H3-Turbo adapter=pika_h3_flex`");
    expect(doc).toContain("which apicity does not wrap");
    expect(doc).toContain("## Refresh");
    expect(doc).toContain("re-derives `r2v`");
    expect(doc).toMatch(
      /\| Rank \| Model +\| Creator +\| Elo +\| Price +\| apicity endpoints +\|/
    );
    expect(doc).toContain("Prices as of");
    // MachGen's MiniMax-H3 range spans its whole table, SHARPEN included.
    expect(doc).toContain(
      "0.05-0.16 USD/s, 0.04-0.065 USD/s, 0.015-0.15 USD/s"
    );
    expect(doc).toContain("or a price");
  });

  it("points the root README at the doc and drops the old table", () => {
    const readme = readFileSync(path.join(repoRoot, "README.md"), "utf8");
    const using = readme.indexOf("## Using the CLI");
    const section = readme.indexOf("## Frontier models");
    const library = readme.indexOf("\n## Library\n");
    expect(using).toBeGreaterThan(-1);
    expect(section).toBeGreaterThan(using);
    expect(library).toBeGreaterThan(section);
    expect(readme).toContain("apicity frontier");
    expect(readme).toContain('frontier("i2v")');
    expect(readme).toContain('import { frontier } from "@apicity/cost"');
    expect(readme).toContain("docs/frontier.md");
    expect(readme).not.toContain("## Features");
    expect(readme).not.toContain("\n## Example\n");
    expect(readme).not.toContain("frontier-models:");
    expect(readme).not.toContain("| Rank |");
    expect(readme).not.toContain("Frontier image-to-video models");
  });

  it("does not download the leaderboard from authored code", () => {
    const authored = [
      ...listFiles(path.join(repoRoot, "scripts/lib")).filter((file) =>
        file.endsWith(".mjs")
      ),
      path.join(repoRoot, "scripts/gen-frontier.mjs"),
      path.join(repoRoot, "scripts/lib/frontier-price-catalog.ts"),
      path.join(repoRoot, "packages/provider/cost/src/frontier/index.ts"),
      path.join(repoRoot, "packages/provider/cost/src/frontier/price.ts"),
    ];
    for (const file of authored) {
      const text = readFileSync(file, "utf8");
      expect(text, file).not.toMatch(/\bfetch\s*\(/);
      expect(text, file).not.toContain("node:http");
      expect(text, file).not.toContain("artificialanalysis.ai");
    }

    const docGen = readFileSync(
      path.join(repoRoot, "scripts/doc-gen.mjs"),
      "utf8"
    );
    const docGenCode = withoutFences(docGen);
    expect(docGenCode).toContain("syncFrontierDoc");
    expect(docGenCode).not.toMatch(/\bfetch\s*\(/);
    expect(docGenCode).not.toContain("node:http");
    expect(docGen).not.toContain("artificialanalysis.ai");
    expect(docGen).toContain(
      'import { syncFrontierDoc } from "./lib/frontier-models.mjs"'
    );
    expect(docGen).toContain("syncFrontierDoc({ check })");

    const data = readFileSync(FRONTIER_DATA_PATH, "utf8");
    expect(data).not.toMatch(/\bfetch\s*\(/);
    expect(data).not.toContain("node:http");
    expect(readFileSync(ENDPOINT_DOCS_PATH, "utf8")).not.toContain(
      "artificialanalysis.ai"
    );
    const frontierDir = path.join(repoRoot, "scripts/frontier");
    for (const file of listFiles(frontierDir)) {
      const text = readFileSync(file, "utf8");
      const isSnapshot =
        file.endsWith("leaderboard.json") || file.endsWith("catalog.json");
      if (isSnapshot) {
        expect(text).toContain("artificialanalysis.ai");
      } else {
        expect(text, file).not.toContain("artificialanalysis.ai");
      }
    }
  });
});

const RATE_SUFFIX: Record<string, string> = {
  seconds: "s",
  images: "image",
  generations: "generation",
  megapixels: "megapixel",
  songs: "song",
  characters: "character",
  tokens: "token",
};

interface LooseRate {
  kind: string;
  unit: string;
  rates: Record<string, number>;
  source: { asOf?: string; url: string };
}

describe("frontier prices", () => {
  const dynamic = new Set<string>(FAL_DYNAMIC_PRICING_ENDPOINTS);
  const docs = loadEndpointDocRows();
  const tables = PRICING as unknown as Record<
    string,
    Record<string, LooseRate>
  >;

  function postUrl(provider: string, dotPath: string): string {
    const rows = docs.filter(
      (row) =>
        row.provider === provider &&
        row.dotPath === dotPath &&
        row.method === "POST"
    );
    expect(rows, `${provider} ${dotPath}`).toHaveLength(1);
    return rows[0]?.fullUrl ?? "";
  }

  it("requires pricingKey on a dedicated leaf", () => {
    const snapshot = { entries: [{ model: "Demo" }] };
    expect(
      endpointMapProblems(snapshot, {
        Demo: [{ provider: "fal", dotPath: "minimax.h3.imageToVideo" }],
      }).some((problem) => problem.includes("pricingKey"))
    ).toBe(true);
    expect(
      endpointMapProblems(snapshot, {
        Demo: [
          {
            provider: "fal",
            dotPath: "minimax.h3.imageToVideo",
            pricingKey: "unpriced",
          },
        ],
      })
    ).toEqual([]);
  });

  it("renders the design examples and the token and unpriced cases", () => {
    expect(formatFrontierPrice(null)).toBe("-");
    expect(formatFrontierPrice({ unit: "dynamic" })).toBe("dynamic");
    expect(
      formatFrontierPrice({
        unit: "seconds",
        min: 0.04,
        max: 0.16,
        asOf: "2026-01-01",
        url: "https://example.invalid",
      })
    ).toBe("0.04-0.16 USD/s");
    expect(
      formatFrontierPrice({
        unit: "images",
        min: 0.08,
        max: 0.08,
        asOf: "2026-01-01",
        url: "https://example.invalid",
      })
    ).toBe("0.08 USD/image");
    expect(
      frontierPrice({
        provider: "xai",
        dotPath: "v1.images.generations",
        modelId: "grok-imagine-image-2.0",
      })
    ).toMatchObject({ unit: "generations" });
    expect(
      frontierPrice({
        provider: "xai",
        dotPath: "v1.chat.completions",
        modelId: "grok-4",
      })
    ).toBeNull();
    expect(
      frontierPrice({
        provider: "fal",
        dotPath: "example.leaf",
        pricingKey: "unpriced",
      })
    ).toBeNull();
    expect(() =>
      frontierPrice({
        provider: "kie",
        dotPath: "api.v1.jobs.createTask",
        modelId: "not-a-model",
      })
    ).toThrow(/unpriced/);
  });

  it("resolves every frontier key and matches the rendered rate", () => {
    const types = ["t2i", "i2i", "t2v", "i2v", "v2v", "r2v"] as const;
    for (const type of types) {
      const { endpointMap } = frontierFiles(type);
      for (const [model, list] of Object.entries(endpointMap)) {
        list.forEach((entry, index) => {
          const where = `${type} ${model}[${index}] ${entry.provider}`;
          const table = tables[entry.provider];
          // A shared call prices by its modelId once the table has a rate,
          // so an "unpriced" row has to drop its pricingKey when one lands.
          if (
            entry.modelId !== undefined &&
            table?.[entry.modelId] !== undefined
          ) {
            expect(entry.pricingKey, where).toBeUndefined();
          }
          if (entry.provider === "fal") {
            const id = new URL(
              postUrl(entry.provider, entry.dotPath)
            ).pathname.replace(/^\//, "");
            expect(entry.pricingKey, where).toBe(id);
            expect(
              dynamic.has(id) || table?.[id] !== undefined || id === "unpriced",
              where
            ).toBe(true);
          }
        });
      }

      for (const row of frontier(type)) {
        const entry = endpointMap[row.model]?.find(
          (candidate) =>
            candidate.provider === row.provider &&
            candidate.dotPath === row.dotPath &&
            candidate.modelId === row.modelId
        );
        expect(entry, `${type} ${row.model} ${row.provider}`).toBeDefined();
        if (entry === undefined) continue;
        const key = entry.pricingKey ?? entry.modelId ?? "";
        const where = `${type} ${row.model} ${row.provider} ${key}`;
        const rendered = formatFrontierPrice(row.price);
        if (key === "unpriced") {
          expect(row.price, where).toBeNull();
          expect(rendered).toBe("-");
          continue;
        }
        if (row.provider === "fal" && dynamic.has(key)) {
          expect(row.price, where).toEqual({ unit: "dynamic" });
          expect(rendered).toBe("dynamic");
          continue;
        }
        const priced = tables[row.provider]?.[key];
        expect(priced, where).toBeDefined();
        if (priced === undefined) continue;
        if (priced.kind === "tokens") {
          expect(row.price, where).toBeNull();
          expect(rendered).toBe("-");
          continue;
        }
        const values = Object.values(priced.rates);
        expect(row.price, where).toMatchObject({
          unit: priced.unit,
          min: Number(Math.min(...values).toFixed(10)),
          max: Number(Math.max(...values).toFixed(10)),
          asOf: priced.source.asOf ?? PRICING_AS_OF,
          url: priced.source.url,
        });
        if (row.price === null || row.price.unit === "dynamic") {
          throw new Error(`${where} should be a per-unit price`);
        }
        const suffix = RATE_SUFFIX[row.price.unit];
        const min = formatFrontierRate(row.price.min);
        const max = formatFrontierRate(row.price.max);
        const expected =
          min === max ? `${min} USD/${suffix}` : `${min}-${max} USD/${suffix}`;
        expect(rendered, where).toBe(expected);
      }
    }

    for (const row of frontier("i2v")) {
      if (row.provider !== "kie" && row.provider !== "fal") continue;
      expect(row.price, `${row.provider} ${row.dotPath}`).not.toBeNull();
      if (row.provider === "fal" && row.price?.unit !== "dynamic") {
        expect(row.price).toMatchObject({ unit: expect.any(String) });
        expect(typeof row.price?.min).toBe("number");
      }
    }
  });
});
