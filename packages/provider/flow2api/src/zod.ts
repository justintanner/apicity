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
          "nano-banana-3 only; MEDIUM is its default and MINIMAL runs Nano Banana 2.1."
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
