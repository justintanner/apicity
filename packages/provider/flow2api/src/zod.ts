import { z } from "zod";

// Request shapes of the deployed build (fork commit d1bfbb5): its OpenAPI
// schemas GeminiGenerateContentRequest, GeminiContent, GeminiPart,
// GenerationConfigParam, ImageConfig and ThinkingConfig, plus the fields
// src/core/model_resolver.py reads beyond them (top-level aspectRatio and
// imageSize, videoConfig.durationSeconds).

// The 14 Gemini ratios the model resolver maps; a video model takes only
// 16:9 or 9:16 and falls back to 16:9 for any other.
const Flow2ApiAspectRatioSchema = z
  .enum([
    "16:9",
    "9:16",
    "1:1",
    "4:3",
    "3:4",
    "2:3",
    "3:2",
    "4:5",
    "5:4",
    "21:9",
    "1:4",
    "4:1",
    "1:8",
    "8:1",
  ])
  .describe(
    "Aspect ratio. Image models take all 14; video models take 16:9 or 9:16. Unset, an image model follows the first input image, else 16:9."
  );

const Flow2ApiImageSizeSchema = z
  .enum(["1K", "2K", "4K", "8K", "1080p"])
  .describe(
    "Output size tier. Image models upscale to 2K, 4K or 8K (1K is the default); Veo 3.1 Quality takes 1080p or 4K."
  );

export const Flow2ApiInlineDataSchema = z.object({
  mimeType: z
    .string()
    .describe(
      "image/* for an input image; on an Omni model, one video/* part is the source clip of a video edit."
    ),
  data: z.string().describe("Base64 bytes, without a data: prefix."),
});

export const Flow2ApiFileDataSchema = z.object({
  fileUri: z
    .string()
    .describe(
      "http(s) or data: URL of an input image the server downloads; extend://<mediaId> names a Flow video to extend."
    ),
  mimeType: z.string().optional().describe("image/* when set."),
});

export const Flow2ApiPartSchema = z.object({
  text: z.string().optional().describe("Prompt text."),
  inlineData: Flow2ApiInlineDataSchema.optional(),
  fileData: Flow2ApiFileDataSchema.optional(),
});

export const Flow2ApiContentSchema = z.object({
  role: z
    .enum(["user", "model"])
    .optional()
    .describe("Only the last user turn is read: its text, images and clip."),
  parts: z.array(Flow2ApiPartSchema),
});

export const Flow2ApiGenerationConfigSchema = z.object({
  responseModalities: z.array(z.string()).optional(),
  responseMimeType: z
    .string()
    .optional()
    .describe(
      "image/svg+xml sends an image model's request to gemini-flow-svg."
    ),
  imageConfig: z
    .object({
      aspectRatio: Flow2ApiAspectRatioSchema.optional(),
      imageSize: Flow2ApiImageSizeSchema.optional(),
      segmentEdits: z
        .array(z.unknown())
        .optional()
        .describe(
          "Flow segment edits; with an input image they allow an empty prompt."
        ),
    })
    .optional(),
  thinkingConfig: z
    .object({
      thinkingLevel: z
        .enum(["MINIMAL", "LOW", "MEDIUM", "HIGH"])
        .optional()
        .describe(
          "nano-banana-3 only; MEDIUM is its default and MINIMAL runs Nano Banana 2.1. Google Flow refused HIGH at 4K and 16:9 with UNKNOWN_MODEL_KEY on 2026-12-25 (tried once); the same request without thinkingConfig rendered."
        ),
    })
    .optional(),
  videoConfig: z
    .object({
      durationSeconds: z
        .number()
        .int()
        .min(3)
        .max(15)
        .optional()
        .describe(
          "Clip length: omni-1.2-flash 3 to 15 (default 8), omni-1.2-flash-extend 3 to 10, Veo 3.1 4, 6 or 8. An Omni video edit keeps its source clip's length."
        ),
    })
    .optional(),
  aspectRatio: Flow2ApiAspectRatioSchema.optional().describe(
    "Read when imageConfig.aspectRatio is unset."
  ),
  imageSize: Flow2ApiImageSizeSchema.optional().describe(
    "Read when imageConfig.imageSize is unset."
  ),
});

export const Flow2ApiGenerateContentRequestSchema = z.object({
  contents: z
    .array(Flow2ApiContentSchema)
    .min(1)
    .describe(
      "The conversation; the last user turn carries the prompt, up to 3 reference images for Omni, and an Omni edit's source clip."
    ),
  systemInstruction: Flow2ApiContentSchema.optional().describe(
    "Prepended to the prompt, except a generic system prompt sent to a media model."
  ),
  generationConfig: Flow2ApiGenerationConfigSchema.optional(),
});

// The ids `GET /v1/models` listed on 2026-12-21; the catalog changes weekly,
// so any id in Flow2API's grammar (lowercase words, digits, dots and
// hyphens, e.g. an alias or a fully suffixed internal id) is accepted too.
const Flow2ApiModelIdAliasSchema = z
  .string()
  .regex(
    /^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/,
    "Expected a listed model or a Flow2API model id (e.g. nano-banana-3)"
  );

export const Flow2ApiChatModelSchema = z
  .enum([
    "nano-banana-3",
    "gemini-3.1-flash-image",
    "gemini-3.1-flash-lite-image",
    "gemini-3.0-pro-image",
    "gemini-flow-svg",
    "gemini-flow-layers",
    "gemini-flow-segments",
    "omni-1.2-flash",
    "omni-1.2-flash-extend",
    "veo-3.1-fast",
    "veo-3.1-quality",
    "veo-3.1-lite",
    "veo-3.1-fast-extend",
    "veo-3.1-quality-extend",
    "veo-3.1-lite-extend",
  ])
  .or(Flow2ApiModelIdAliasSchema)
  .describe(
    "A model from v1.models() or an alias from v1.models.aliases(); generationConfig picks the aspect ratio, size or duration."
  );

export const Flow2ApiChatContentPartSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("text"),
    text: z.string(),
  }),
  z.object({
    type: z.literal("image_url"),
    image_url: z.object({
      url: z
        .string()
        .describe(
          "A reference image as an http(s) URL or a data: URI, or extend://<mediaId> to extend a generated video."
        ),
    }),
  }),
]);

export const Flow2ApiChatMessageSchema = z.object({
  role: z
    .string()
    .describe(
      "user, assistant or system; the prompt and images come from the last message."
    ),
  content: z.union([z.string(), z.array(Flow2ApiChatContentPartSchema)]),
});

export const Flow2ApiChatCompletionRequestSchema = z.object({
  model: Flow2ApiChatModelSchema,
  messages: z
    .array(Flow2ApiChatMessageSchema)
    .min(1)
    .optional()
    .describe(
      "OpenAI-style messages; one of messages or contents is required."
    ),
  stream: z
    .boolean()
    .optional()
    .describe(
      "true answers a server-sent event stream: progress as reasoning_content deltas, then the media as content, then [DONE]."
    ),
  temperature: z
    .number()
    .optional()
    .describe("Accepted for OpenAI compatibility; the server ignores it."),
  max_tokens: z
    .number()
    .int()
    .optional()
    .describe("Accepted for OpenAI compatibility; the server ignores it."),
  image: z
    .string()
    .optional()
    .describe(
      "A reference image URL or data: URI, used when the last message carries none."
    ),
  video: z
    .string()
    .optional()
    .describe("Accepted by the request model; the server does not read it."),
  generationConfig: Flow2ApiGenerationConfigSchema.optional(),
  contents: z
    .array(Flow2ApiContentSchema)
    .optional()
    .describe("Gemini-style contents, read when messages is absent."),
});
