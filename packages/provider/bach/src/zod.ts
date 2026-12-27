import { z } from "zod";

const HttpUrlSchema = z.url({ protocol: /^https?$/ });

export const BachVideoModelSchema = z.enum([
  "Bach-1.0-Pro",
  "Bach-1.0-Pro-Ads",
  "Bach-1.0-Pro-Film",
]);

export const BachVideoTaskTypeSchema = z.enum(["t2v", "i2v", "r2v"]);

export const BachVideoTaskModeSchema = z.enum(["auto", "edit"]);

export const BachVideoAspectRatioSchema = z.enum([
  "4:3",
  "3:4",
  "16:9",
  "9:16",
  "21:9",
  "1:1",
  "auto",
]);

// Docs and pricing publish `480p`, `1080p`, and `4k`. A live validation probe
// on 2026-12-27 also listed `720p` in its error text, but neither the create
// reference nor the pricing page documents or prices `720p`, so the schema
// stays on the documented values.
export const BachVideoResolutionSchema = z.enum(["480p", "1080p", "4k"]);

export const BachVideoReferenceInputTypeSchema = z.enum([
  "image",
  "video",
  "audio",
]);

export const BachVideoReferenceInputSchema = z.object({
  type: BachVideoReferenceInputTypeSchema.describe(
    "Reference media type: `image`, `video`, or `audio`."
  ),
  url: HttpUrlSchema.describe(
    "Publicly reachable HTTP/HTTPS media URL (images ≤ 10 MB, videos ≤ 30 MB, audio ≤ 15 MB)."
  ),
  start_time: z
    .number()
    .min(0)
    .optional()
    .describe("Start offset within this asset, in seconds (≥ 0)."),
});

export const BachVideoV2InputSchema = z.object({
  task: BachVideoTaskTypeSchema.optional().describe(
    "Generation mode: `t2v` (default), `i2v` (first and/or last frame), or `r2v` (multimodal reference)."
  ),
  task_mode: BachVideoTaskModeSchema.optional().describe(
    'Multimodal reference sub-mode. Defaults to `auto`. An `edit` requires `task: "r2v"` and exactly one 5–16 s video in `reference_inputs`. The output follows its length and aspect ratio. Bach bills both videos.'
  ),
  prompt: z
    .string()
    .min(1)
    .max(6500)
    .refine((value) => value.trim().length > 0, {
      message: "prompt must not be blank",
    })
    .describe(
      "Text prompt describing the video (not blank, at most 6,500 characters). In `r2v`, cite assets as `@Image1`, `@Video1`, `@Audio1`."
    ),
  duration: z
    .number()
    .min(4)
    .max(30)
    .optional()
    .describe(
      'Output duration in seconds (default 5; decimals allowed, billed rounded up to the next whole second): 5–16 for `t2v`/`i2v`, 4–30 for `r2v`; ignored in `task_mode: "edit"`.'
    ),
  generate_audio: z
    .boolean()
    .optional()
    .describe("Whether the output keeps an audio track (default `true`)."),
  aspect_ratio: BachVideoAspectRatioSchema.optional().describe(
    'Output aspect ratio (`16:9` default for `t2v`/`r2v`; `i2v` always uses `auto`; ignored in `task_mode: "edit"`).'
  ),
  resolution: BachVideoResolutionSchema.optional().describe(
    "Output resolution: `480p` ($0.03/s), `1080p` ($0.12/s, default), or `4k` ($0.24/s)."
  ),
  seed: z
    .number()
    .int()
    .min(1)
    .max(100000)
    .optional()
    .describe("Random seed (integer 1–100000)."),
  image_url: HttpUrlSchema.optional().describe(
    "First-frame public HTTP/HTTPS image URL (≤ 10 MB; `i2v` only; required if `end_image_url` is omitted)."
  ),
  end_image_url: HttpUrlSchema.optional().describe(
    "Last-frame public HTTP/HTTPS image URL (≤ 10 MB; `i2v` only; required if `image_url` is omitted)."
  ),
  reference_inputs: z
    .array(BachVideoReferenceInputSchema)
    .optional()
    .describe(
      "Reference media (`r2v` only; non-empty, at least one image or video; at most 12 items and 9 images, or 18 items and 16 images when `duration` > 16; at most 3 videos and 3 audio files)."
    ),
});

export const BachVideoV2RequestObjectSchema = z.object({
  model_name: BachVideoModelSchema.optional().describe(
    "Model name: `Bach-1.0-Pro` (default), `Bach-1.0-Pro-Ads`, or `Bach-1.0-Pro-Film`. Case-insensitive upstream."
  ),
  callback_url: HttpUrlSchema.max(500)
    .optional()
    .describe(
      "HTTP/HTTPS callback URL notified on task status changes (at most 500 characters)."
    ),
  input: BachVideoV2InputSchema.describe("Video generation parameters."),
});

export const BachVideoV2RequestSchema =
  BachVideoV2RequestObjectSchema.superRefine((req, ctx) => {
    const { input } = req;
    const task = input.task ?? "t2v";
    const taskMode = input.task_mode ?? "auto";

    if (taskMode === "edit" && task !== "r2v") {
      ctx.addIssue({
        code: "custom",
        path: ["input", "task_mode"],
        message: 'task_mode "edit" requires task "r2v"',
      });
    }

    if (
      input.duration !== undefined &&
      (task === "t2v" || task === "i2v") &&
      (input.duration < 5 || input.duration > 16)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["input", "duration"],
        message: `${task} duration must be between 5 and 16 seconds`,
      });
    }

    if (task === "i2v") {
      if (input.image_url === undefined && input.end_image_url === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["input", "image_url"],
          message: "i2v requires image_url or end_image_url",
        });
      }
    } else {
      if (input.image_url !== undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["input", "image_url"],
          message: 'image_url is only used with task "i2v"',
        });
      }
      if (input.end_image_url !== undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["input", "end_image_url"],
          message: 'end_image_url is only used with task "i2v"',
        });
      }
    }

    if (task === "r2v") {
      const refs = input.reference_inputs;
      if (!refs || refs.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["input", "reference_inputs"],
          message: "r2v requires a non-empty reference_inputs array",
        });
      } else {
        let images = 0;
        let videos = 0;
        let audios = 0;
        for (const item of refs) {
          if (item.type === "image") images++;
          else if (item.type === "video") videos++;
          else if (item.type === "audio") audios++;
        }
        if (images === 0 && videos === 0) {
          ctx.addIssue({
            code: "custom",
            path: ["input", "reference_inputs"],
            message:
              "reference_inputs requires at least one image or video (audio-only is not allowed)",
          });
        }
        const extended = taskMode !== "edit" && (input.duration ?? 5) > 16;
        const maxTotal = extended ? 18 : 12;
        const maxImages = extended ? 16 : 9;
        if (refs.length > maxTotal) {
          ctx.addIssue({
            code: "custom",
            path: ["input", "reference_inputs"],
            message: `reference_inputs accepts at most ${maxTotal} items${extended ? " when duration is above 16 s" : ""}`,
          });
        }
        if (images > maxImages) {
          ctx.addIssue({
            code: "custom",
            path: ["input", "reference_inputs"],
            message: `reference_inputs accepts at most ${maxImages} images${extended ? " when duration is above 16 s" : ""}`,
          });
        }
        if (videos > 3) {
          ctx.addIssue({
            code: "custom",
            path: ["input", "reference_inputs"],
            message: "reference_inputs accepts at most 3 videos",
          });
        }
        if (audios > 3) {
          ctx.addIssue({
            code: "custom",
            path: ["input", "reference_inputs"],
            message: "reference_inputs accepts at most 3 audio files",
          });
        }
        if (taskMode === "edit" && videos !== 1) {
          ctx.addIssue({
            code: "custom",
            path: ["input", "reference_inputs"],
            message:
              'task_mode "edit" requires exactly one video in reference_inputs',
          });
        }
      }
    } else if (input.reference_inputs !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["input", "reference_inputs"],
        message: 'reference_inputs is only used with task "r2v"',
      });
    }
  });
