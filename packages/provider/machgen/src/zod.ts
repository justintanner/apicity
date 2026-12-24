import { z } from "zod";

export const MachGenUploadRequestSchema = z.object({
  file: z
    .instanceof(Blob)
    .describe("SDK Blob input; JSON cannot carry file bytes"),
  filename: z.string().min(1),
});

// Video task types per model, from https://www.machgen.ai/docs/models
// (2026-10-25). Vidu-Upscale-Pro is on the pricebook but not in the models
// table, and MachGen answered HTTP 500 to every request for it that day, so it
// passes unchecked like any other id. SHARPEN is in the TaskInput reference
// (https://www.machgen.ai/docs/reference#taskinput), not the models table;
// MachGen's quote priced it for MiniMax-H3 alone on 2026-10-31. RECAST is
// MiniMax-H3 only (https://www.machgen.ai/docs/rest_api/models/recast, and the
// models table's Recast column on 2026-12-17).
export const MACHGEN_VIDEO_MODEL_TASK_TYPES = {
  "Wan2.2-A14B": ["T2V", "I2V"],
  "LTX-2.3-Pro": ["T2V", "I2V"],
  "Vidu-Q3-Turbo": ["T2V", "I2V", "R2V"],
  "Vidu-Q3-Pro": ["T2V", "I2V", "R2V"],
  "MiniMax-H3": ["T2V", "I2V", "R2V", "UPSCALE", "SHARPEN", "RECAST"],
  "MiniMax-H3-Turbo": ["T2V", "I2V", "R2V"],
  "Seedance-2.5": ["T2V", "I2V", "R2V"],
  "Seedance-2.0": ["T2V", "I2V", "R2V"],
  "Seedance-2.0-Fast": ["T2V", "I2V", "R2V"],
  "Seedance-2.0-Mini": ["T2V", "I2V", "R2V"],
  "Kling-v3": ["T2V", "I2V"],
  "Kling-o3": ["T2V", "R2V"],
  "Vidu-Q3": ["R2V"],
  "Vidu-Q4-Preview": ["I2V", "R2V"],
  "Vidu-Q3-Pro-Fast": ["I2V"],
  "Alibaba-Wan-3.0": ["T2V", "I2V", "R2V"],
  "Veo-3.1": ["T2V"],
  "Veo-3.1-Fast": ["T2V"],
  "Pixverse-V6": ["T2V", "I2V", "R2V"],
  "Pixverse-C1": ["T2V", "I2V", "R2V"],
  "HappyHorse-1.1": ["T2V", "I2V", "R2V"],
  "HappyHorse-1.0": ["T2V", "I2V", "R2V"],
  "Grok-Imagine-Video": ["T2V"],
  "Grok-Imagine-Video-1.5": ["I2V"],
  // Private on the docs site. This account's GET /api/v0/models listed it
  // on 2026-11-19 (F2F, I2V, R2V, T2V, UPSCALE). F2F is not a generate task
  // type, as with Wan 3.0. A last frame is capped at 10 s; the grid has no
  // field for that cap.
  "Gemini-Omni-1.2-Flash": ["T2V", "I2V", "R2V", "UPSCALE"],
  // On the pricing page and this account's GET /api/v0/models (F2F, I2V,
  // R2V, T2V on 2026-11-25), absent from /docs/models. F2F is not a
  // generate task type.
  "Seedance-2.5-Flash": ["T2V", "I2V", "R2V"],
  // Kling 4.0 (https://www.machgen.ai/docs/rest_api/models/kling). This
  // account's GET /api/v0/models also lists T2V on 2026-12-17; I2V and R2V
  // are wired and priced.
  "Kling-v4": ["I2V", "R2V"],
  // On this account's GET /api/v0/models (F2F, I2V, R2V, T2V) and the public
  // pricebook on 2026-12-23, absent from the docs' models table. F2F is not a
  // generate task type.
  "Seedance-2.6": ["T2V", "I2V", "R2V"],
  // Kling 4.5 Preview (https://www.machgen.ai/docs/rest_api/models/kling).
  // Both tasks are in this account's GET /api/v0/models on 2026-12-23.
  "Kling-v4.5-preview": ["T2V", "I2V"],
  "Topaz-Video-Precision": ["UPSCALE"],
  "Topaz-Video-Precision-Animation": ["UPSCALE"],
  "Topaz-Video-Generative": ["UPSCALE"],
  "Topaz-Video-Generative-Fast": ["UPSCALE"],
} as const;

export type MachGenVideoModel = keyof typeof MACHGEN_VIDEO_MODEL_TASK_TYPES;

export interface MachGenVideoGrid {
  heights: readonly number[];
  /** Accepted `duration_secs` values; -1 asks the model for a Smart length. */
  durations: readonly number[];
  /** Accepted `aspect_ratio` values. Empty: the ratio comes from the image. */
  aspectRatios?: readonly string[];
  /** I2V: `src_image_urls` entry 1 is used as the end frame. */
  endFrame?: boolean;
  /** I2V: `keyframe_indices: [-1]` animates toward one image as the end frame. */
  loneEndFrame?: boolean;
  /** R2V: the most references of each kind; 0 means the model takes none. */
  references?: {
    images?: number;
    videos?: number;
    audios?: number;
    /** Images, videos and audio clips together. */
    total?: number;
  };
  /** R2V: an image or video reference is required; audio alone is refused. */
  visualReference?: boolean;
  /** R2V: `reference_video_start_secs` may be non-zero. */
  startOffset?: boolean;
  /** R2V: accepted `reference_video_operation` values. */
  operations?: readonly ("reference" | "edit" | "extend")[];
  /**
   * R2V: when `"requested"`, `reference_video_operation: "edit"` validates
   * `duration_secs` instead of matching the source video's length.
   */
  editDuration?: "requested";
  /**
   * R2V: the most Kling library elements accepted in `video_config.element_ids`.
   * A grid that declares it also checks Kling's reference names: element IDs
   * paired 1:1 with handles, `voice_references`, `audio_source` and
   * `image_roles`. Every other model and task caps `element_ids` and
   * `element_handles` at 3 each and leaves the rest to MachGen.
   */
  maxElements?: number;
  /** Accepted `fps` values, where MachGen checks them. */
  fps?: readonly number[];
  /**
   * The prompt limit in code points: `ascii` characters, or `nonAscii` ones
   * (code point above 127), shared in proportion in a mixed prompt.
   */
  promptChars?: { ascii: number; nonAscii: number };
}

/** UPSCALE target heights (the output's short edge) and engines per model. */
export interface MachGenUpscaleGrid {
  heights: readonly number[];
  /** Accepted `upscale_config.engine` values, when MachGen checks them. */
  engines?: readonly string[];
}

/** SHARPEN heights per model. */
export interface MachGenSharpenGrid {
  heights: readonly number[];
}

/** RECAST output settings per model. */
export interface MachGenRecastGrid {
  heights: readonly number[];
  /** Accepted `duration_secs`: the source's length rounded up. */
  durations: readonly number[];
  /** Accepted `fps` values; the output is always this rate. */
  fps: readonly number[];
  /** The most prompt characters MachGen accepts. */
  maxPromptChars: number;
}

const secs = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);
const WIDE = ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"];
const ADAPTIVE = ["adaptive", ...WIDE];
const VIDU = ["16:9", "9:16", "1:1", "4:3"];
const SEEDANCE_T2V = {
  durations: [-1, ...secs(4, 15)],
  aspectRatios: ADAPTIVE,
};
const SEEDANCE_I2V = { ...SEEDANCE_T2V, endFrame: true };
// MachGen's height 400s added 540 on 2026-11-18
// (tests/fixtures/machgen-evidence/machgen-h3-heights-2026-11-18.json).
// 540 and 1080 are private heights: the model list omits them and a request
// from an account without access answers 403, so the grids keep them only
// because the 400s list them.
const H3_HEIGHTS = [480, 540, 768, 1080, 1440];
const H3_TURBO_HEIGHTS = [480, 540, 768, 1080];
const H3_T2V = { aspectRatios: WIDE };
const H3_I2V = { aspectRatios: ADAPTIVE, endFrame: true, loneEndFrame: true };
// R2V reference limits come from MachGen's capability contract; the 400s
// in machgen-grids-2026-10-25.json confirm a sample of them.
const H3_R2V = {
  aspectRatios: ADAPTIVE,
  references: { images: 9, videos: 3, audios: 3, total: 15 },
  startOffset: true,
  operations: ["reference"] as const,
};
const SEEDANCE_2_R2V = {
  durations: [-1, ...secs(4, 15)],
  aspectRatios: ADAPTIVE,
  visualReference: true,
  operations: ["reference"] as const,
};
const IMAGES_ONLY = (images: number) => ({
  references: { images, videos: 0, audios: 0 },
});

// T2V, I2V and R2V grids, read from MachGen's 400 responses to off-grid
// requests on 2026-10-25
// (tests/fixtures/machgen-evidence/machgen-grids-2026-10-25.json).
export const MACHGEN_VIDEO_GRIDS: Readonly<
  Record<
    string,
    Readonly<Partial<Record<"T2V" | "I2V" | "R2V", MachGenVideoGrid>>>
  >
> = {
  "Wan2.2-A14B": {
    T2V: { heights: [480, 720], durations: [5], aspectRatios: ["16:9"] },
    I2V: { heights: [480, 720], durations: [5], aspectRatios: ["16:9"] },
  },
  "LTX-2.3-Pro": {
    T2V: {
      heights: [1080, 1440, 2160],
      durations: [6, 8, 10],
      aspectRatios: ["16:9"],
    },
    I2V: {
      heights: [1080, 1440, 2160],
      durations: [6, 8, 10],
      aspectRatios: ["16:9"],
      endFrame: true,
    },
  },
  "Vidu-Q3-Turbo": {
    T2V: { heights: [540, 720], durations: secs(1, 16), aspectRatios: VIDU },
    I2V: {
      heights: [540, 720],
      durations: secs(1, 16),
      aspectRatios: [],
      endFrame: true,
    },
    R2V: {
      heights: [540, 720],
      durations: secs(1, 16),
      aspectRatios: VIDU,
      ...IMAGES_ONLY(7),
    },
  },
  "Vidu-Q3-Pro": {
    T2V: {
      heights: [540, 720, 1080],
      durations: secs(1, 16),
      aspectRatios: VIDU,
    },
    I2V: {
      heights: [540, 720, 1080],
      durations: secs(1, 16),
      aspectRatios: [],
      endFrame: true,
    },
    R2V: {
      heights: [540, 720],
      durations: secs(1, 16),
      aspectRatios: VIDU,
      ...IMAGES_ONLY(7),
    },
  },
  "MiniMax-H3": {
    T2V: { heights: H3_HEIGHTS, durations: secs(1, 30), ...H3_T2V },
    I2V: { heights: H3_HEIGHTS, durations: secs(1, 30), ...H3_I2V },
    R2V: { heights: H3_HEIGHTS, durations: secs(1, 30), ...H3_R2V },
  },
  // 1-15 s since 2026-11-11 (4-15 on 2026-10-25), from the model list and
  // 400s in tests/fixtures/machgen-evidence/machgen-turbo-durations-2026-11-11.json.
  "MiniMax-H3-Turbo": {
    T2V: { heights: H3_TURBO_HEIGHTS, durations: secs(1, 15), ...H3_T2V },
    I2V: { heights: H3_TURBO_HEIGHTS, durations: secs(1, 15), ...H3_I2V },
    R2V: { heights: H3_TURBO_HEIGHTS, durations: secs(1, 15), ...H3_R2V },
  },
  // 2160p since 2026-11-25. This account's model list names it on
  // T2V, I2V, R2V and F2F, and a T2V height of 999 answered 400
  // with allowed heights [480, 720, 1080, 2160]. See
  // machgen-seedance-2-5-2160-2026-11-25.json. F2F is not a
  // generate task type. Seedance-2.5-Flash stays at 480/720.
  "Seedance-2.5": {
    T2V: {
      heights: [480, 720, 1080, 2160],
      durations: [-1, ...secs(4, 30)],
      aspectRatios: ADAPTIVE,
    },
    I2V: {
      heights: [480, 720, 1080, 2160],
      durations: [-1, ...secs(4, 30)],
      aspectRatios: ["adaptive"],
      endFrame: true,
    },
    R2V: {
      heights: [480, 720, 1080, 2160],
      durations: [-1, ...secs(4, 30)],
      aspectRatios: ADAPTIVE,
      operations: ["reference", "edit", "extend"],
    },
  },
  "Seedance-2.0": {
    T2V: { heights: [480, 720, 1080, 2160], ...SEEDANCE_T2V },
    I2V: { heights: [480, 720, 1080, 2160], ...SEEDANCE_I2V },
    R2V: {
      heights: [480, 720, 1080, 2160],
      ...SEEDANCE_2_R2V,
      references: { images: 9, videos: 3, audios: 3 },
    },
  },
  "Seedance-2.0-Fast": {
    T2V: { heights: [480, 720], ...SEEDANCE_T2V },
    I2V: { heights: [480, 720], ...SEEDANCE_I2V },
    R2V: {
      heights: [480, 720],
      ...SEEDANCE_2_R2V,
      references: { images: 9, videos: 3, audios: 3, total: 12 },
    },
  },
  "Seedance-2.0-Mini": {
    T2V: { heights: [480, 720], ...SEEDANCE_T2V },
    I2V: { heights: [480, 720], ...SEEDANCE_I2V },
    R2V: {
      heights: [480, 720],
      ...SEEDANCE_2_R2V,
      references: { images: 9, videos: 3, audios: 3, total: 12 },
    },
  },
  "Kling-v3": {
    T2V: {
      heights: [720, 1080, 2160],
      durations: secs(3, 15),
      aspectRatios: ["16:9", "9:16", "1:1"],
    },
    I2V: {
      heights: [720, 1080, 2160],
      durations: secs(3, 15),
      aspectRatios: [],
      endFrame: true,
    },
  },
  "Kling-o3": {
    T2V: {
      heights: [720, 1080, 2160],
      durations: secs(3, 15),
      aspectRatios: ["16:9", "9:16", "1:1"],
    },
    R2V: {
      heights: [720, 1080, 2160],
      durations: secs(3, 15),
      aspectRatios: ["16:9", "9:16", "1:1"],
      ...IMAGES_ONLY(7),
    },
  },
  "Vidu-Q3": {
    R2V: {
      heights: [540, 720, 1080],
      durations: secs(3, 16),
      aspectRatios: VIDU,
      ...IMAGES_ONLY(7),
    },
  },
  "Vidu-Q4-Preview": {
    I2V: {
      heights: [540, 720, 1080, 1440, 2160],
      durations: secs(3, 16),
      aspectRatios: [],
    },
    R2V: {
      heights: [540, 720, 1080, 1440, 2160],
      durations: secs(3, 16),
      aspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4"],
      references: { videos: 0, audios: 3 },
    },
  },
  "Vidu-Q3-Pro-Fast": {
    I2V: { heights: [720, 1080], durations: secs(1, 16), aspectRatios: [] },
  },
  "Alibaba-Wan-3.0": {
    T2V: {
      heights: [480, 720, 1080],
      durations: [-1, ...secs(2, 30)],
      aspectRatios: ["adaptive", "16:9", "9:16", "1:1", "4:3", "3:4"],
    },
    I2V: {
      heights: [480, 720, 1080],
      durations: [-1, ...secs(2, 30)],
      aspectRatios: ["adaptive", "16:9", "9:16", "1:1", "4:3", "3:4"],
      endFrame: true,
    },
    R2V: {
      heights: [480, 720, 1080],
      durations: [-1, ...secs(2, 30)],
      aspectRatios: ["adaptive", "16:9", "9:16", "1:1", "4:3", "3:4"],
    },
  },
  "Veo-3.1": {
    T2V: {
      heights: [720, 1080, 2160],
      durations: [4, 6, 8],
      aspectRatios: ["16:9", "9:16"],
    },
  },
  "Veo-3.1-Fast": {
    T2V: {
      heights: [720, 1080, 2160],
      durations: [4, 6, 8],
      aspectRatios: ["16:9", "9:16"],
    },
  },
  "Pixverse-V6": {
    T2V: {
      heights: [360, 540, 720, 1080],
      durations: secs(1, 15),
      aspectRatios: VIDU,
    },
    I2V: {
      heights: [360, 540, 720, 1080],
      durations: secs(1, 15),
      aspectRatios: [],
    },
    R2V: {
      heights: [360, 540, 720, 1080],
      durations: secs(1, 15),
      aspectRatios: VIDU,
      ...IMAGES_ONLY(3),
    },
  },
  "Pixverse-C1": {
    T2V: {
      heights: [360, 540, 720, 1080],
      durations: secs(1, 15),
      aspectRatios: VIDU,
    },
    I2V: {
      heights: [360, 540, 720, 1080],
      durations: secs(1, 15),
      aspectRatios: [],
    },
    R2V: {
      heights: [360, 540, 720, 1080],
      durations: secs(1, 15),
      aspectRatios: VIDU,
      ...IMAGES_ONLY(3),
    },
  },
  "HappyHorse-1.1": {
    T2V: {
      heights: [720, 1080],
      durations: secs(3, 15),
      aspectRatios: [...VIDU, "21:9"],
    },
    I2V: { heights: [720, 1080], durations: secs(3, 15), aspectRatios: [] },
    R2V: {
      heights: [720, 1080],
      durations: secs(3, 15),
      aspectRatios: [...VIDU, "21:9"],
    },
  },
  "HappyHorse-1.0": {
    T2V: {
      heights: [720, 1080],
      durations: secs(3, 15),
      aspectRatios: [...VIDU, "21:9"],
    },
    I2V: { heights: [720, 1080], durations: secs(3, 15), aspectRatios: [] },
    R2V: {
      heights: [720, 1080],
      durations: secs(3, 15),
      aspectRatios: [...VIDU, "21:9"],
    },
  },
  "Grok-Imagine-Video": {
    T2V: { heights: [480, 720], durations: secs(1, 15), aspectRatios: VIDU },
  },
  "Grok-Imagine-Video-1.5": {
    I2V: {
      heights: [480, 720, 1080],
      durations: secs(1, 15),
      aspectRatios: [],
    },
  },
  // GET /api/v0/models, 2026-11-19. R2V edit allows one video and two
  // images, and extend allows one video at 3-10 s; the grid stores the
  // surface maximums (6 images, 3 videos, no audio) and surface durations.
  "Gemini-Omni-1.2-Flash": {
    T2V: {
      heights: [360, 720, 1080, 2160],
      durations: secs(3, 15),
      aspectRatios: ["16:9", "9:16"],
    },
    I2V: {
      heights: [360, 720, 1080, 2160],
      durations: secs(3, 15),
      aspectRatios: ["16:9", "9:16"],
      endFrame: true,
    },
    R2V: {
      heights: [360, 720, 1080, 2160],
      durations: [-1, ...secs(3, 15)],
      aspectRatios: ["adaptive", "16:9", "9:16"],
      references: { images: 6, videos: 3, audios: 0 },
      operations: ["reference", "edit", "extend"],
    },
  },
  // GET /api/v0/models, 2026-11-25. R2V lists 10 images, 5 videos and 5
  // audio clips, as Alibaba-Wan-3.0 does, and no reference_video_operation
  // controls; as there, the documented 9 / 3 / 3 reference ceilings apply.
  "Seedance-2.5-Flash": {
    T2V: {
      heights: [480, 720],
      durations: [-1, ...secs(4, 30)],
      aspectRatios: ADAPTIVE,
    },
    I2V: {
      heights: [480, 720],
      durations: [-1, ...secs(4, 30)],
      aspectRatios: ["adaptive"],
      endFrame: true,
    },
    R2V: {
      heights: [480, 720],
      durations: [-1, ...secs(4, 30)],
      aspectRatios: ADAPTIVE,
    },
  },
  // GET /api/v0/models and MachGen's 400s, 2026-12-17
  // (tests/fixtures/machgen-evidence/machgen-kling-v4-i2v-2026-12-17.json and
  // machgen-kling-v4-r2v-2026-12-17.json). I2V takes the ratio from the image
  // and allows an end frame alone or both ends. R2V takes up to 10 images and
  // 5 videos (15 in all, no audio), reference or edit (with requested
  // duration_secs), and up to 7 elements. Prompts take 26,000 ASCII or 11,000
  // other characters.
  "Kling-v4": {
    I2V: {
      heights: [720, 1080, 2160],
      durations: [-1, ...secs(3, 30)],
      aspectRatios: [],
      endFrame: true,
      loneEndFrame: true,
      fps: [24],
      promptChars: { ascii: 26000, nonAscii: 11000 },
    },
    R2V: {
      heights: [720, 1080, 2160],
      durations: [-1, ...secs(3, 30)],
      aspectRatios: ADAPTIVE,
      references: { images: 10, videos: 5, audios: 0, total: 15 },
      operations: ["reference", "edit"],
      editDuration: "requested",
      maxElements: 7,
      fps: [24],
      promptChars: { ascii: 26000, nonAscii: 11000 },
    },
  },
  // GET /api/v0/models and MachGen's 400s, 2026-12-23
  // (tests/fixtures/machgen-evidence/machgen-seedance-2-6-2026-12-23.json):
  // Seedance-2.5's surfaces without 480p or draft mode. The R2V reference
  // counts are the model list's, where the REST docs now send callers for
  // them. That list also says an edit or extend takes the adaptive ratio, an
  // edit's source runs at least 4 s, and a prompt has at most 25,000
  // characters; the grid leaves those three to MachGen, as on Seedance-2.5.
  "Seedance-2.6": {
    T2V: {
      heights: [720, 1080, 2160],
      durations: [-1, ...secs(4, 30)],
      aspectRatios: ADAPTIVE,
    },
    I2V: {
      heights: [720, 1080, 2160],
      durations: [-1, ...secs(4, 30)],
      aspectRatios: ["adaptive"],
      endFrame: true,
    },
    R2V: {
      heights: [720, 1080, 2160],
      durations: [-1, ...secs(4, 30)],
      aspectRatios: ADAPTIVE,
      references: { images: 30, videos: 10, audios: 10 },
      operations: ["reference", "edit", "extend"],
    },
  },
  // GET /api/v0/models, MachGen's 400s and its Kling docs page, 2026-12-23
  // (tests/fixtures/machgen-evidence/machgen-kling-v4-5-preview-2026-12-23.json).
  // MachGen marks every 480p clip as a draft and refuses `draft: true` at
  // 1080p, a rule the grid leaves to it. Sound is always on: this model has no
  // audio switch. I2V takes the ratio from the image and, per the docs, an end
  // frame alone or both ends. Its prompt limit counts 52,000 characters after
  // MachGen expands @image1 and @image2, so the grid leaves that to MachGen.
  "Kling-v4.5-preview": {
    T2V: {
      heights: [480, 1080],
      durations: [-1, ...secs(3, 45)],
      aspectRatios: ADAPTIVE,
      fps: [24],
      promptChars: { ascii: 52000, nonAscii: 22000 },
    },
    I2V: {
      heights: [480, 1080],
      durations: [-1, ...secs(3, 45)],
      aspectRatios: [],
      endFrame: true,
      loneEndFrame: true,
      fps: [24],
    },
  },
};

// UPSCALE target heights, read from 400s of MachGen's upscale quote, and the
// engines it checks (2026-10-25). MachGen also requires a target above the
// source's height, which depends on the source.
export const MACHGEN_VIDEO_UPSCALE: Readonly<
  Record<string, MachGenUpscaleGrid>
> = {
  "MiniMax-H3": { heights: [1440] },
  "Topaz-Video-Precision": {
    heights: [1080, 1440, 2160, 4320],
    engines: [
      "artemis-hq",
      "artemis-lq",
      "artemis-mq",
      "gaia-cg",
      "gaia-hq",
      "proteus",
    ],
  },
  "Topaz-Video-Precision-Animation": {
    heights: [720, 960, 1080, 1440, 2160, 4320],
    engines: ["gaia-2"],
  },
  "Topaz-Video-Generative": {
    heights: [1080, 1440, 2160],
    engines: [
      "starlight-hq",
      "starlight-mini",
      "starlight-precise-2-5",
      "starlight-sharp",
    ],
  },
  "Topaz-Video-Generative-Fast": {
    heights: [1080, 1440, 2160],
    engines: ["starlight-fast-2"],
  },
  // Target heights from GET /api/v0/models on 2026-11-19. No engine list.
  "Gemini-Omni-1.2-Flash": { heights: [720, 1080, 2160] },
};

// SHARPEN heights, read from 400s of MachGen's upscale quote on 2026-10-31
// (tests/fixtures/machgen-evidence/machgen-sharpen-2026-10-31.json). The web
// app's capability contract also lists 1440, which the quote refuses.
export const MACHGEN_VIDEO_SHARPEN: Readonly<
  Record<string, MachGenSharpenGrid>
> = {
  "MiniMax-H3": { heights: [480, 768] },
};

// RECAST settings, read from MachGen's generate 400s and this account's
// GET /api/v0/models on 2026-12-17
// (tests/fixtures/machgen-evidence/machgen-recast-2026-12-17.json).
export const MACHGEN_VIDEO_RECAST: Readonly<Record<string, MachGenRecastGrid>> =
  {
    "MiniMax-H3": {
      heights: [768],
      durations: secs(1, 30),
      fps: [24],
      maxPromptChars: 4000,
    },
  };

// What a RECAST replaces in the source video. `target` describes the subject
// as it appears in the source, not the reference image.
export const MachGenEditConfigSchema = z.object({
  scope: z.enum(["person", "head", "clothing", "object", "background"]),
  target: z.string().max(500).optional(),
});

export const MachGenModelAliasSchema = z
  .string()
  .regex(/^[A-Za-z][A-Za-z0-9.]*(?:-[A-Za-z0-9.]+)+$/);
export const MachGenVideoConfigSchema = z.object({
  height: z.number().int().positive(),
  width: z.number().int().positive().optional(),
  duration_secs: z.number().int().min(-1).optional(),
  num_frames: z.number().int().positive().optional(),
  aspect_ratio: z
    .enum(["adaptive", "16:9", "9:16", "1:1", "4:3", "3:4", "21:9"])
    .optional(),
  fps: z.number().int().positive().optional(),
  audio: z.boolean().optional(),
  bitrate_mode: z.enum(["standard", "high"]).optional(),
  sharpen: z.boolean().optional(),
  infer_steps: z.number().int().positive().optional(),
  guidance_scale: z.array(z.number()).optional(),
  // Kling-v3 and Kling-o3 only.
  multi_prompt: z.array(z.string()).min(1).max(6).optional(),
  shot_type: z.enum(["customize", "intelligence"]).optional(),
  shot_durations: z.array(z.number().int().min(1)).optional(),
  element_ids: z.array(z.number().int()).optional(),
  element_handles: z.array(z.string()).optional(),
  // Kling-v3 only.
  negative_prompt: z.string().optional(),
  // Kling-v4 R2V: "native" (default) generates sound; "original" keeps the
  // first video's audio (requires a video and cannot combine with voices).
  audio_source: z.enum(["native", "original"]).optional(),
  // Kling-v4 R2V: one role per src_image_urls entry, without keyframe_indices.
  image_roles: z
    .array(
      z.enum(["first_frame", "middle_frame", "last_frame", "reference_image"])
    )
    .optional(),
  // Kling-v4 R2V: up to three distinct handle names mapped to voice IDs.
  voice_references: z.record(z.string(), z.string()).optional(),
  // Kling-v4: HDR at 1080p and 2160p only, per MachGen's docs. MachGen
  // answers 403 "not available for your account" to accounts without HDR
  // access (this one, on 2026-12-17). Omitted means sdr.
  dynamic_range: z.enum(["sdr", "hdr"]).optional(),
  // Kling-v4: true returns only the watermarked video.
  watermark: z.boolean().optional(),
});

// Engine and tuning knobs for UPSCALE; Topaz takes model-specific knobs
// (detail, noise, grain, ...) that MachGen passes through.
export const MachGenUpscaleConfigSchema = z
  .object({ engine: z.string().optional() })
  .passthrough();

const list = (values: readonly unknown[]) => values.join(", ");
const isHttpUrl = (url: string) => /^https?:\/\//i.test(url);

/** Frontier image models supported by the existing async generate endpoint. */
export const MACHGEN_IMAGE_MODELS = [
  "GPT-Image-2",
  "GPT-Image-2.5-Sunburst",
  "GPT-Image-2.5-Flare",
  "GPT-Image-2.6-Sunburst",
  "GPT-Image-2.6-Flare",
  "Nano-Banana-2",
  "Nano-Banana-2.1",
  "Seedream-5.5",
  "MAI-Image-2.7",
  "MAI-Image-2.7-Flash",
  "Muse-Image-2.0",
] as const;

// The most I2I source images each image model takes: its i2i maxInputImages
// in MachGen's capability contract, read from the
// https://www.machgen.ai/generate bundle on 2026-11-01
// (tests/fixtures/machgen-evidence/machgen-image-caps-2026-11-01.json).
export const MACHGEN_I2I_MAX_IMAGES: Readonly<Record<string, number>> = {
  "GPT-Image-2": 16,
  "GPT-Image-2.5-Sunburst": 16,
  "GPT-Image-2.5-Flare": 16,
  "GPT-Image-2.6-Sunburst": 16,
  "GPT-Image-2.6-Flare": 16,
  "Nano-Banana-2": 14,
  "Nano-Banana-2.1": 14,
  "Seedream-5.5": 10,
  "MAI-Image-2.7": 5,
  "MAI-Image-2.7-Flash": 5,
  "Muse-Image-2.0": 10,
};

// MachGen's REST docs capped references at 9 images, 3 videos and 3 audio
// clips (https://www.machgen.ai/docs/rest_api#reference-video-and-audio); by
// 2026-12-23 that section says the counts depend on the model. Every video
// task keeps the old ceilings unless an R2V grid declares its own (Kling-v4's
// 10 images and 5 videos, Seedance-2.6's 30, 10 and 10).
const VIDEO_MAX_IMAGES = 9;
const VIDEO_MAX_VIDEOS = 3;
const MAX_AUDIOS = 3;
// The element cap of a grid without maxElements, as 0.33.7 set it on the
// element_ids and element_handles fields.
const LEGACY_MAX_ELEMENTS = 3;

const AUTO_SIZE_CONFLICT =
  "Automatic image size requires a supported model and no explicit dimensions or ratio";

export const MachGenImageConfigSchema = z
  .object({
    size_mode: z.literal("explicit").optional(),
    height: z.number().int().positive(),
    width: z.number().int().positive().optional(),
    aspect_ratio: z.string().optional(),
    infer_steps: z.number().int().positive().optional(),
    guidance_scale: z.array(z.number()).optional(),
  })
  .describe(
    "Set height and optionally width or aspect_ratio for explicit sizing (the default)."
  );

const autoDimension = z.never({ error: AUTO_SIZE_CONFLICT }).optional();
export const MachGenImageAutoSizeConfigSchema = MachGenImageConfigSchema.extend(
  {
    size_mode: z.literal("auto"),
    height: autoDimension,
    width: autoDimension,
    aspect_ratio: autoDimension,
    resolution: z.enum(["1K", "1.5K", "2K"]).optional(),
  }
).describe(
  "Let the model choose the size. Omit height, width and aspect_ratio. Seedream 5.5 may set resolution to 1K, 1.5K or 2K. @apicity/cost cannot estimate an automatically sized image."
);

export const MachGenGenerateImageConfigSchema = z.discriminatedUnion(
  "size_mode",
  [MachGenImageConfigSchema, MachGenImageAutoSizeConfigSchema]
);

const baselineQualities = ["auto", "low", "medium", "high"] as const;
const qualities = [...baselineQualities, "xhigh", "max"] as const;
const complexities = ["low", "medium", "high"] as const;
const backgrounds = ["auto", "opaque", "transparent"] as const;
const rasterFormats = ["png", "jpeg", "webp"] as const;
const outputFormats = [...rasterFormats, "svg", "gif"] as const;

export const MachGenImageOutputSchema = z
  .object({
    quality: z
      .enum(qualities)
      .optional()
      .describe(
        "Omitted or auto lets the model choose. GPT Image 2.6 reserves the max price and bills the returned quality."
      ),
    complexity: z
      .enum(complexities)
      .optional()
      .describe("Planning effort before rendering on GPT Image 2.6."),
    background: z
      .enum(backgrounds)
      .optional()
      .describe("Transparent output requires PNG or WebP."),
    output_format: z
      .enum(outputFormats)
      .optional()
      .describe(
        "GPT Image 2 and 2.5 support PNG, JPEG and WebP. GPT Image 2.6 also supports GIF and can generate SVG on T2I."
      ),
    output_compression: z
      .number()
      .int()
      .min(0)
      .max(100)
      .optional()
      .describe("Compression setting for JPEG or WebP."),
    frame_count: z
      .number()
      .int()
      .min(2)
      .max(16)
      .optional()
      .describe("Number of frames in a GIF."),
    frame_duration_ms: z
      .number()
      .int()
      .min(20)
      .max(655350)
      .optional()
      .describe("Duration of each GIF frame in milliseconds."),
    partial_images: z
      .number()
      .int()
      .min(0)
      .max(3)
      .optional()
      .describe("Intermediate previews for PNG, JPEG or WebP."),
    svg: z
      .object({
        model: z
          .enum(["gpt-5.5"])
          .or(z.string().regex(/^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/))
          .describe("SVG author model, for example gpt-5.5."),
        reasoning: z
          .object({
            effort: z
              .enum([
                "none",
                "minimal",
                "low",
                "medium",
                "high",
                "xhigh",
                "max",
              ])
              .optional(),
          })
          .optional(),
      })
      .optional()
      .describe("Author model and reasoning settings for SVG output."),
  })
  // Layers and watermark are not first-class fields. Seedream 5.5 uses both.
  .passthrough();

export interface MachGenImageSurface {
  qualities: readonly string[];
  complexities: readonly string[];
  backgrounds: readonly string[];
  outputFormats: readonly string[];
  defaultOutputFormat?: string;
  autoSize: boolean;
  mask: boolean;
  markup: boolean;
  continuation: boolean;
  safetyIdentifier: boolean;
  /** When set, safety_identifier must be ASCII and no longer than this. */
  safetyIdentifierMax?: number;
  /** Automatic-size resolution tiers. Absent means the field is refused. */
  resolutionTiers?: readonly string[];
  /** Maximum top-level `n` independent image tasks accepted on this surface. */
  maxImageOutputs: number;
  /**
   * The only [width, height] pairs the surface takes, by aspect ratio. Absent
   * means the schema leaves the size to MachGen.
   */
  sizes?: Readonly<Record<string, readonly (readonly [number, number])[]>>;
}

// GET /api/v0/models?kind=image, 2026-11-18, plus max_image_outputs read
// 2026-12-18 (machgen-image-n-2026-12-18.json). The web capability contract
// supplies safetyIdentifier. The dated machgen-evidence fixtures pin both.
const gptImage2: MachGenImageSurface = {
  qualities: baselineQualities,
  complexities: [],
  backgrounds,
  outputFormats: rasterFormats,
  defaultOutputFormat: "png",
  autoSize: true,
  mask: false,
  markup: false,
  continuation: false,
  safetyIdentifier: true,
  maxImageOutputs: 10,
};
const gptImage25 = { ...gptImage2, qualities };
const gptImage26 = { ...gptImage25, complexities, outputFormats };
const gptImage25Tasks = {
  T2I: gptImage25,
  I2I: { ...gptImage25, mask: true, markup: true },
};
const gptImage26Tasks = {
  T2I: gptImage26,
  I2I: {
    ...gptImage26,
    outputFormats: [...rasterFormats, "gif"],
    mask: true,
    markup: true,
    continuation: true,
  },
};
const nanoBanana: MachGenImageSurface = {
  qualities: [],
  complexities: [],
  backgrounds: [],
  outputFormats: [],
  autoSize: false,
  mask: false,
  markup: false,
  continuation: false,
  safetyIdentifier: false,
  maxImageOutputs: 1,
};
const nanoBananaTasks = { T2I: nanoBanana, I2I: nanoBanana };
// Docs and this account's model list, re-read 2026-11-20.
// https://www.machgen.ai/docs/rest_api/models/seedream-5-5
const seedream: MachGenImageSurface = {
  qualities: [],
  complexities: [],
  backgrounds,
  outputFormats: ["png", "jpeg"],
  defaultOutputFormat: "png",
  autoSize: true,
  mask: false,
  markup: false,
  continuation: false,
  safetyIdentifier: true,
  safetyIdentifierMax: 64,
  resolutionTiers: ["1K", "1.5K", "2K"],
  maxImageOutputs: 1,
};
const seedreamTasks = { T2I: seedream, I2I: seedream };
// This account's GET /api/v0/models and /generate capability contract, read
// 2026-12-07. Absent from /docs/models; listed on /pricing and /pricing.txt.
// MAI-Image-2.7-Flash lists the same T2I and I2I surfaces as MAI-Image-2.7.
const maiImage27I2i: MachGenImageSurface = {
  qualities: [],
  complexities: [],
  backgrounds: [],
  outputFormats: ["png"],
  defaultOutputFormat: "png",
  autoSize: false,
  mask: false,
  markup: false,
  continuation: false,
  safetyIdentifier: false,
  maxImageOutputs: 1,
};
const maiImage27Tasks = {
  T2I: {
    ...maiImage27I2i,
    backgrounds: ["auto", "transparent"] as const,
  },
  I2I: maiImage27I2i,
};
// This account's GET /api/v0/models, the /generate capability contract, the
// docs and MachGen's free 400s, all read 2026-12-23. Each ratio has a 1K and
// a 2K pair at one price.
// https://www.machgen.ai/docs/rest_api/models/muse-2
const museImage2: MachGenImageSurface = {
  qualities: [],
  complexities: [],
  backgrounds: [],
  outputFormats: [],
  autoSize: false,
  mask: false,
  markup: false,
  continuation: false,
  safetyIdentifier: false,
  maxImageOutputs: 1,
  sizes: {
    "21:9": [
      [1568, 672],
      [3136, 1344],
    ],
    "16:9": [
      [1280, 720],
      [2560, 1440],
    ],
    "3:2": [
      [1248, 832],
      [2496, 1664],
    ],
    "4:3": [
      [1152, 864],
      [2304, 1728],
    ],
    "5:4": [
      [1120, 896],
      [2240, 1792],
    ],
    "1:1": [
      [1024, 1024],
      [2048, 2048],
    ],
    "4:5": [
      [896, 1120],
      [1792, 2240],
    ],
    "3:4": [
      [864, 1152],
      [1728, 2304],
    ],
    "2:3": [
      [832, 1248],
      [1664, 2496],
    ],
    "9:16": [
      [720, 1280],
      [1440, 2560],
    ],
  },
};
const museImage2Tasks = { T2I: museImage2, I2I: museImage2 };
type ImageModel = (typeof MACHGEN_IMAGE_MODELS)[number];
export const MACHGEN_IMAGE_SURFACES: Readonly<
  Record<ImageModel, Readonly<Record<"T2I" | "I2I", MachGenImageSurface>>>
> = {
  "GPT-Image-2": { T2I: gptImage2, I2I: { ...gptImage2, mask: true } },
  "GPT-Image-2.5-Sunburst": gptImage25Tasks,
  "GPT-Image-2.5-Flare": gptImage25Tasks,
  "GPT-Image-2.6-Sunburst": gptImage26Tasks,
  "GPT-Image-2.6-Flare": gptImage26Tasks,
  "Nano-Banana-2": nanoBananaTasks,
  "Nano-Banana-2.1": nanoBananaTasks,
  "Seedream-5.5": seedreamTasks,
  "MAI-Image-2.7": maiImage27Tasks,
  "MAI-Image-2.7-Flash": maiImage27Tasks,
  "Muse-Image-2.0": museImage2Tasks,
};

const isImageModel = (model: string): model is ImageModel =>
  Object.hasOwn(MACHGEN_IMAGE_SURFACES, model);

/** One speaker turn of a T2D request: all spoken text lives in the turns. */
export const MachGenDialogueTurnSchema = z.object({
  voice_id: z.string(),
  text: z.string(),
});

// AudioConfig for speech (T2S) and dialogue (T2D), per MachGen's reference
// (https://www.machgen.ai/docs/reference#audioconfig, read 2026-12-18). Which
// fields a model takes is MACHGEN_SPEECH_SURFACES[model][task].fields.
export const MachGenAudioConfigSchema = z.object({
  // T2S only. GET /api/v0/audio/voices?model=<id>&task_type=T2S lists them.
  voice_id: z.string().optional(),
  // T2D only.
  turns: z.array(MachGenDialogueTurnSchema).optional(),
  stability: z.number().min(0).max(1).optional(),
  similarity_boost: z.number().min(0).max(1).optional(),
  // T2S only.
  style: z.number().min(0).max(1).optional(),
  use_speaker_boost: z.boolean().optional(),
  speed: z.number().positive().optional(),
  output_format: z.string().optional(),
  apply_text_normalization: z.enum(["auto", "on", "off"]).optional(),
  // Fish Audio speech and dialogue.
  normalization_language: z
    .string()
    .min(1)
    .max(35)
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional(),
  temperature: z.number().min(0).max(1).optional(),
  top_p: z.number().min(0.01).max(1).optional(),
  repetition_penalty: z.number().min(0).max(2).optional(),
  volume: z.number().min(-20).max(20).optional(),
  sample_rate: z.number().int().positive().optional(),
});

/** What one audio model's T2S or T2D surface takes. */
export interface MachGenSpeechSurface {
  /** The audio_config fields it takes; MachGen refuses any other. */
  fields: readonly string[];
  /** T2S counts the prompt, T2D the text of every turn. */
  maxChars: number;
  outputFormats: readonly string[];
  /** T2D: the most distinct voice_id values across the turns. */
  maxVoices?: number;
  /** T2D: the most dialogue turns accepted. */
  maxTurns?: number;
  /** T2S: inclusive [min, max] range for audio_config.speed. */
  speedRange?: readonly [number, number];
}
const ELEVENLABS_SPEECH_FORMATS = [
  "mp3_22050_32",
  "mp3_24000_48",
  "mp3_44100_32",
  "mp3_44100_64",
  "mp3_44100_96",
  "mp3_44100_128",
  "mp3_44100_192",
  "opus_48000_32",
  "opus_48000_64",
  "opus_48000_96",
  "opus_48000_128",
  "opus_48000_192",
] as const;
const FISH_AUDIO_SPEECH_FORMATS = [
  "wav_8000",
  "pcm_8000",
  "wav_16000",
  "pcm_16000",
  "wav_24000",
  "pcm_24000",
  "wav_32000",
  "pcm_32000",
  "wav_44100",
  "pcm_44100",
  "mp3_32000_64",
  "mp3_32000_128",
  "mp3_32000_192",
  "mp3_44100_64",
  "mp3_44100_128",
  "mp3_44100_192",
  "opus_48000_auto",
  "opus_48000_24",
  "opus_48000_32",
  "opus_48000_48",
  "opus_48000_64",
] as const;
const elevenSpeechFields = [
  "stability",
  "similarity_boost",
  "output_format",
  "apply_text_normalization",
] as const;
const fishSpeechSharedFields = [
  "output_format",
  "apply_text_normalization",
  "normalization_language",
  "temperature",
  "top_p",
  "repetition_penalty",
  "volume",
] as const;
// Fish Audio S3 Pro and Drama 3 list identical T2S and T2D surfaces, and the
// same 41 probes drew the same 400s from both on 2026-12-18.
const FISH_AUDIO_SPEECH_SURFACE: Readonly<
  Record<"T2S" | "T2D", MachGenSpeechSurface>
> = {
  T2S: {
    fields: [
      "voice_id",
      "output_format",
      "speed",
      "apply_text_normalization",
      "normalization_language",
      "temperature",
      "top_p",
      "repetition_penalty",
      "volume",
    ],
    maxChars: 1000,
    outputFormats: FISH_AUDIO_SPEECH_FORMATS,
    speedRange: [0.5, 2],
  },
  T2D: {
    fields: ["turns", ...fishSpeechSharedFields],
    maxChars: 1000,
    outputFormats: FISH_AUDIO_SPEECH_FORMATS,
    maxVoices: 10,
    maxTurns: 20,
  },
};
// This account's GET /api/v0/models (audio_config_fields, max_prompt_chars,
// output_formats) and MachGen's 400s, read 2026-12-18
// (tests/fixtures/machgen-evidence/machgen-eleven-v4-2026-12-18.json,
// machgen-fish-s3-pro-2026-12-18.json and
// machgen-fish-drama-3-2026-12-18.json). The model list does not carry the
// T2D voice/turn caps or the T2S speed range; the 400s do.
export const MACHGEN_SPEECH_SURFACES: Readonly<
  Record<string, Readonly<Partial<Record<"T2S" | "T2D", MachGenSpeechSurface>>>>
> = {
  "Eleven-v4": {
    T2S: {
      fields: ["voice_id", ...elevenSpeechFields],
      maxChars: 10000,
      outputFormats: ELEVENLABS_SPEECH_FORMATS,
    },
    T2D: {
      fields: ["turns", ...elevenSpeechFields],
      maxChars: 2000,
      outputFormats: ELEVENLABS_SPEECH_FORMATS,
      maxVoices: 10,
    },
  },
  "Fish-S3-Pro": FISH_AUDIO_SPEECH_SURFACE,
  // Its AUDIO_EDIT surface is not wrapped.
  "Fish-Drama-3": FISH_AUDIO_SPEECH_SURFACE,
};
/** Audio models on the generate call, and the speech tasks each takes. */
export const MACHGEN_AUDIO_MODELS = [
  "Eleven-v4",
  "Fish-S3-Pro",
  "Fish-Drama-3",
] as const;
const isAudioModel = (model: string) =>
  Object.hasOwn(MACHGEN_SPEECH_SURFACES, model);
// MachGen counts characters as Python does: code points.
const chars = (text: string) => [...text].length;

type SpeechIssue = (path: (string | number)[], message: string) => void;
// Each message restates a 400 MachGen answered on 2026-12-18. Models outside
// MACHGEN_SPEECH_SURFACES get only the task-level checks.
function checkSpeech(
  req: {
    model: string;
    task_type: "T2S" | "T2D";
    prompt: string;
    audio_config?: z.infer<typeof MachGenAudioConfigSchema>;
    src_image_urls?: string[];
    src_video_urls?: string[];
    src_audio_urls?: string[];
  },
  issue: SpeechIssue
) {
  const task = req.task_type;
  const config = req.audio_config;
  if (!config) {
    issue(["audio_config"], `audio_config is required for task_type=${task}`);
    return;
  }
  if (task === "T2S" && config.turns !== undefined)
    issue(
      ["audio_config", "turns"],
      "audio_config.turns is only valid for T2D; got T2S"
    );
  if (task === "T2D" && !config.turns?.length)
    issue(["audio_config", "turns"], "audio_config.turns is required for T2D");
  const surface = MACHGEN_SPEECH_SURFACES[req.model]?.[task];
  if (!surface) return;
  const name = `${req.model} ${task}`;
  if (task === "T2S" && config.voice_id === undefined)
    issue(["audio_config", "voice_id"], `${name} requires a voice`);
  for (const [key, value] of Object.entries(config)) {
    if (value === undefined || surface.fields.includes(key)) continue;
    if (task === "T2S" && key === "turns") continue;
    issue(["audio_config", key], `${name} does not support: ${key}`);
  }
  const format = config.output_format;
  if (format !== undefined && !surface.outputFormats.includes(format))
    issue(
      ["audio_config", "output_format"],
      `${name} does not support output_format='${format}'; allowed: [${surface.outputFormats.map((f) => `'${f}'`).join(", ")}]`
    );
  if (
    surface.speedRange !== undefined &&
    config.speed !== undefined &&
    (config.speed < surface.speedRange[0] ||
      config.speed > surface.speedRange[1])
  )
    issue(
      ["audio_config", "speed"],
      `${name} requires speed between ${surface.speedRange[0].toFixed(1)} and ${surface.speedRange[1].toFixed(1)}`
    );
  const turns = task === "T2D" ? (config.turns ?? []) : [];
  if (task === "T2S" && !req.prompt.trim())
    issue(["prompt"], `${name} requires non-empty text`);
  if (
    task === "T2D" &&
    turns.length > 0 &&
    turns.some((turn) => !turn.text.trim())
  )
    issue(["audio_config", "turns"], `${name} requires non-empty text`);
  const count =
    task === "T2S"
      ? chars(req.prompt)
      : turns.reduce((sum, turn) => sum + chars(turn.text), 0);
  if (count > surface.maxChars)
    issue(
      task === "T2S" ? ["prompt"] : ["audio_config", "turns"],
      `${name} accepts at most ${surface.maxChars} characters; got ${count}`
    );
  const voices = new Set(turns.map((turn) => turn.voice_id)).size;
  if (surface.maxVoices !== undefined && voices > surface.maxVoices)
    issue(
      ["audio_config", "turns"],
      `${name} accepts at most ${surface.maxVoices} distinct voices; got ${voices}`
    );
  if (surface.maxTurns !== undefined && turns.length > surface.maxTurns)
    issue(
      ["audio_config", "turns"],
      `${name} accepts at most ${surface.maxTurns} dialogue turns`
    );
  if (req.src_image_urls?.length)
    issue(["src_image_urls"], `${name} does not accept image reference inputs`);
  if (req.src_video_urls?.length)
    issue(["src_video_urls"], `${name} does not accept source videos`);
  if (req.src_audio_urls?.length)
    issue(
      ["src_audio_urls"],
      `${name} does not accept audio clip reference inputs`
    );
}

const imageSettingsFields = z.object({
  image_config: MachGenGenerateImageConfigSchema.optional(),
  image_output: MachGenImageOutputSchema.optional(),
  src_mask_url: z
    .string()
    .optional()
    .describe("Edit mask for GPT Image 2, 2.5 or 2.6 I2I."),
  src_markup_url: z
    .string()
    .optional()
    .describe(
      "Markup layer for GPT Image 2.5 or 2.6 I2I. Omit the edit mask when using markup."
    ),
  continuation_task_id: z
    .string()
    .optional()
    .describe(
      "Continue a previous GPT Image 2.6 edit by task ID. Counts as an I2I source."
    ),
  safety_identifier: z
    .string()
    .max(128)
    .optional()
    .describe(
      "End-user identifier. GPT Image 2, 2.5 and 2.6 accept 128 characters. Seedream 5.5 accepts 64 ASCII characters."
    ),
  n: z
    .number()
    .int()
    .min(1)
    .max(10)
    .optional()
    .describe(
      "Number of independent image tasks to submit (1-10) on surfaces with maxImageOutputs > 1 (GPT Image 2.x T2I and I2I). Each task is billed separately and returned in task_ids. Omit or set 1 for SVG, layer extraction or image_output.max_images."
    ),
});

type ImageSettings = z.infer<typeof imageSettingsFields>;
type ReportIssue = (path: (string | number)[], message: string) => void;

const UNSUPPORTED_MARKUP =
  "This model and task type do not support image markup";
const UNSUPPORTED_CONTINUATION =
  "This model and task type do not support image continuation";
const UNSUPPORTED_SAFETY_IDENTIFIER =
  "This model does not support safety_identifier";
const UNSUPPORTED_IMAGE_COUNT =
  "The selected model and format do not support this image count";

// MachGen reads a height alone as a square, and a height with an aspect_ratio
// as that ratio's width, then takes only the listed pairs.
function checkImageSize(
  config: z.infer<typeof MachGenImageConfigSchema>,
  model: string,
  task: string,
  sizes: NonNullable<MachGenImageSurface["sizes"]>,
  issue: ReportIssue
) {
  const { width, height, aspect_ratio } = config;
  const ratio = Object.keys(sizes).find((key) =>
    sizes[key]!.some(
      ([w, h]) =>
        h === height &&
        (width === undefined ? key === (aspect_ratio ?? "1:1") : w === width)
    )
  );
  if (ratio === undefined) {
    const asked =
      width === undefined
        ? `height=${height} at aspect_ratio='${aspect_ratio ?? "1:1"}'`
        : `size=${width}x${height}`;
    const pairs = Object.values(sizes).flat();
    issue(
      ["image_config"],
      `${model} does not support ${task} ${asked}; allowed sizes: ${list(pairs.map((pair) => pair.join("x")))}`
    );
  } else if (aspect_ratio !== undefined && aspect_ratio !== ratio)
    issue(
      ["image_config", "aspect_ratio"],
      `${model} ${task} size=${width}x${height} requires aspect_ratio='${ratio}'; got '${aspect_ratio}'`
    );
}

function checkImageSettings(
  req: ImageSettings,
  model: string,
  task: string,
  surface: MachGenImageSurface,
  issue: ReportIssue
) {
  const modelTask = `${model} ${task}`;
  const output = req.image_output ?? {};
  for (const [field, allowed] of [
    ["quality", surface.qualities],
    ["complexity", surface.complexities],
    ["background", surface.backgrounds],
    ["output_format", surface.outputFormats],
  ] as const) {
    const value = output[field];
    if (value !== undefined && !allowed.includes(value))
      issue(
        ["image_output", field],
        `${modelTask} does not support ${field}='${value}'; allowed: ${list(allowed) || "none"}`
      );
  }

  if (req.image_config?.size_mode === "auto") {
    if (!surface.autoSize)
      issue(["image_config", "size_mode"], AUTO_SIZE_CONFLICT);
  } else if (req.image_config && surface.sizes)
    checkImageSize(req.image_config, model, task, surface.sizes, issue);
  const mask = req.src_mask_url !== undefined;
  const markup = req.src_markup_url !== undefined;
  const continuation = req.continuation_task_id !== undefined;
  const previews = (output.partial_images ?? 0) > 0;
  if (mask && !surface.mask)
    issue(
      ["src_mask_url"],
      "This model and task type do not support image masks"
    );
  if (markup && !surface.markup) issue(["src_markup_url"], UNSUPPORTED_MARKUP);
  if (continuation && !surface.continuation)
    issue(["continuation_task_id"], UNSUPPORTED_CONTINUATION);
  if (req.safety_identifier !== undefined && !surface.safetyIdentifier)
    issue(["safety_identifier"], UNSUPPORTED_SAFETY_IDENTIFIER);
  if (
    req.safety_identifier !== undefined &&
    surface.safetyIdentifierMax !== undefined &&
    (req.safety_identifier.length > surface.safetyIdentifierMax ||
      [...req.safety_identifier].some((char) => char.charCodeAt(0) > 0x7f))
  )
    issue(
      ["safety_identifier"],
      `safety_identifier must be at most ${surface.safetyIdentifierMax} ASCII characters`
    );
  const resolution = (req.image_config as { resolution?: string } | undefined)
    ?.resolution;
  if (resolution !== undefined) {
    const tiers = surface.resolutionTiers ?? [];
    if (!tiers.includes(resolution))
      issue(
        ["image_config", "resolution"],
        `${modelTask} does not support resolution='${resolution}'${
          tiers.length ? `; allowed: ${list(tiers)}` : ""
        }`
      );
  }
  const layers = (output as { layers?: unknown }).layers;
  if (layers !== undefined && output.background !== undefined)
    issue(
      ["image_output", "background"],
      "Omit background when extracting layers"
    );
  if (mask && markup)
    issue(
      ["src_markup_url"],
      "Image markup cannot be combined with an edit mask"
    );
  if (continuation && (mask || markup))
    issue(
      ["continuation_task_id"],
      "Image continuation cannot be combined with markup or a mask"
    );
  if (continuation && previews)
    issue(
      ["image_output", "partial_images"],
      "Intermediate previews are not supported for continued edits"
    );

  // Nano Banana publishes no default format or format-dependent settings.
  const format = output.output_format ?? surface.defaultOutputFormat;
  const count = req.n ?? 1;
  if (count > 1) {
    if (count > surface.maxImageOutputs || format === "svg")
      issue(["n"], UNSUPPORTED_IMAGE_COUNT);
    if (layers !== undefined) issue(["n"], "Layer extraction requires n=1");
    if ((output as { max_images?: unknown }).max_images !== undefined)
      issue(["n"], "Use either n or image_output.max_images");
  }
  if (format === undefined) return;
  if (
    output.background === "transparent" &&
    format !== "png" &&
    format !== "webp"
  )
    issue(
      ["image_output", "background"],
      "Transparent backgrounds require output_format png or webp"
    );
  if (
    output.output_compression !== undefined &&
    format !== "jpeg" &&
    format !== "webp"
  )
    issue(
      ["image_output", "output_compression"],
      "output_compression requires output_format jpeg or webp"
    );
  if (
    (output.frame_count !== undefined ||
      output.frame_duration_ms !== undefined) &&
    format !== "gif"
  )
    issue(
      ["image_output", "output_format"],
      "Animation controls require GIF output"
    );
  if (output.svg !== undefined && format !== "svg")
    issue(
      ["image_output", "svg"],
      "Vector author settings require supported SVG output"
    );
  if (rasterFormats.some((raster) => raster === format)) return;
  if (previews)
    issue(
      ["image_output", "partial_images"],
      "Partial images require PNG, JPEG or WebP output"
    );
  if (mask)
    issue(["src_mask_url"], "Image masks require PNG, JPEG or WebP output");
  if (markup)
    issue(["src_markup_url"], "Image markup requires PNG, JPEG or WebP output");
  if (continuation)
    issue(
      ["continuation_task_id"],
      "Image continuation requires PNG, JPEG or WebP output"
    );
}

export const MachGenGenerateRequestSchema = z
  .object({
    ...imageSettingsFields.shape,
    model: z
      .enum(
        Object.keys(MACHGEN_VIDEO_MODEL_TASK_TYPES) as [
          MachGenVideoModel,
          ...MachGenVideoModel[],
        ]
      )
      .or(z.enum(MACHGEN_IMAGE_MODELS))
      .or(z.enum(MACHGEN_AUDIO_MODELS))
      .or(MachGenModelAliasSchema),
    task_type: z.enum([
      "T2V",
      "I2V",
      "R2V",
      "UPSCALE",
      "SHARPEN",
      "RECAST",
      "T2I",
      "I2I",
      "T2S",
      "T2D",
    ]),
    // Unused for T2D, whose text lives in audio_config.turns.
    prompt: z.string(),
    video_config: MachGenVideoConfigSchema.optional(),
    // Required for T2S and T2D.
    audio_config: MachGenAudioConfigSchema.optional(),
    // RECAST only.
    edit_config: MachGenEditConfigSchema.optional(),
    upscale_config: MachGenUpscaleConfigSchema.optional(),
    enhance_prompt: z.boolean().optional(),
    prompt_enhancement_level: z
      .enum(["DEFAULT", "FAST", "BALANCED", "DEEP"])
      .optional(),
    prompt_enhancer: z.string().optional(),
    seed: z.number().int().optional(),
    optimization_level: z.enum(["STANDARD", "FAST", "EXPRESS"]).optional(),
    adapter: z.string().optional(),
    // The image cap depends on the task and model, so the refinement checks it.
    src_image_urls: z.array(z.string()).optional(),
    keyframe_indices: z
      .array(z.union([z.literal(0), z.literal(-1)]))
      .optional(),
    // The video cap depends on the model's R2V grid, so the refinement checks it.
    src_video_urls: z.array(z.string()).optional(),
    // The audio cap depends on the model's R2V grid, so the refinement checks it.
    src_audio_urls: z.array(z.string()).optional(),
    src_task_ids: z.array(z.string()).optional(),
    src_file_urls: z.array(z.string()).max(1).optional(),
    src_webpage_urls: z.array(z.string()).max(1).optional(),
    reference_video_operation: z
      .enum(["reference", "edit", "extend"])
      .optional(),
    // Seconds into each reference video, aligned with src_video_urls.
    reference_video_start_secs: z.array(z.number().nonnegative()).optional(),
    reference_order: z
      .array(
        z.object({
          type: z.enum(["image", "video", "audio"]),
          index: z.number().int().nonnegative(),
        })
      )
      .optional(),
    subject_to_image_ids: z
      .record(z.string(), z.array(z.number().int()))
      .optional(),
    subject_to_video_ids: z
      .record(z.string(), z.array(z.number().int()))
      .optional(),
    subject_to_audio_ids: z
      .record(z.string(), z.array(z.number().int()))
      .optional(),
    moderate: z.boolean().optional(),
    webhook_url: z.string().optional(),
    draft: z.boolean().optional(),
    draft_source_task_id: z.string().optional(),
  })
  // MachGen answers each of these with HTTP 400 before accepting the task;
  // the messages restate its own. Models outside the matrix pass unchecked.
  .superRefine((req, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: "custom", path, message });
    const images = req.src_image_urls ?? [];
    const videos = req.src_video_urls ?? [];
    const audios = req.src_audio_urls ?? [];
    const keyframes = req.keyframe_indices;
    // Every task keeps this cap unless an R2V grid sets its own, checked below.
    const gridAudioCap =
      req.task_type === "R2V"
        ? MACHGEN_VIDEO_GRIDS[req.model]?.R2V?.references?.audios
        : undefined;
    if (audios.length > MAX_AUDIOS && gridAudioCap === undefined)
      issue(
        ["src_audio_urls"],
        `${req.task_type} accepts at most ${MAX_AUDIOS} reference audio clips; got ${audios.length}`
      );
    const imageModel = isImageModel(req.model) ? req.model : undefined;
    if (req.task_type === "T2S" || req.task_type === "T2D") {
      if (
        imageModel ||
        Object.hasOwn(MACHGEN_VIDEO_MODEL_TASK_TYPES, req.model)
      )
        issue(["task_type"], `${req.model} does not support ${req.task_type}`);
      if ((req.n ?? 1) > 1) issue(["n"], UNSUPPORTED_IMAGE_COUNT);
      checkSpeech({ ...req, task_type: req.task_type }, issue);
      return;
    }
    if (isAudioModel(req.model)) {
      issue(["task_type"], `${req.model} supports only T2S and T2D`);
      return;
    }
    if (req.task_type === "T2I" || req.task_type === "I2I") {
      if (Object.hasOwn(MACHGEN_VIDEO_MODEL_TASK_TYPES, req.model))
        issue(["task_type"], `${req.model} does not support ${req.task_type}`);
      if (!req.image_config)
        issue(["image_config"], "image_config is required for image tasks");
      if (
        req.task_type === "I2I" &&
        !images.length &&
        !req.src_task_ids?.length &&
        req.continuation_task_id === undefined
      )
        issue(["src_image_urls"], "I2I requires a source image or source task");
      if (imageModel)
        checkImageSettings(
          req,
          imageModel,
          req.task_type,
          MACHGEN_IMAGE_SURFACES[imageModel][req.task_type],
          issue
        );
      const cap = imageModel ? MACHGEN_I2I_MAX_IMAGES[imageModel] : undefined;
      if (req.task_type === "I2I" && cap !== undefined && images.length > cap)
        issue(
          ["src_image_urls"],
          `${req.model} I2I accepts at most ${cap} source images; got ${images.length}`
        );
      images.forEach((url, i) => {
        if (!isHttpUrl(url))
          issue(
            ["src_image_urls", i],
            "async image tasks require public http(s) source URLs"
          );
      });
      return;
    }
    if (imageModel)
      issue(["task_type"], `${req.model} supports only T2I and I2I`);
    if ((req.n ?? 1) > 1) issue(["n"], UNSUPPORTED_IMAGE_COUNT);
    if (req.image_config?.size_mode === "auto")
      issue(["image_config", "size_mode"], AUTO_SIZE_CONFLICT);
    if (Object.hasOwn(MACHGEN_VIDEO_MODEL_TASK_TYPES, req.model)) {
      if (req.image_output !== undefined)
        issue(["image_output"], "Image output controls require an image task");
      if (req.src_markup_url !== undefined)
        issue(["src_markup_url"], UNSUPPORTED_MARKUP);
      if (req.continuation_task_id !== undefined)
        issue(["continuation_task_id"], UNSUPPORTED_CONTINUATION);
      if (req.safety_identifier !== undefined)
        issue(["safety_identifier"], UNSUPPORTED_SAFETY_IDENTIFIER);
    }
    // I2V and an R2V grid with its own image cap check a lower cap below.
    const r2v = req.task_type === "R2V";
    const gridImageCap = r2v
      ? MACHGEN_VIDEO_GRIDS[req.model]?.R2V?.references?.images
      : undefined;
    if (
      images.length > VIDEO_MAX_IMAGES &&
      req.task_type !== "I2V" &&
      req.task_type !== "RECAST" &&
      gridImageCap === undefined
    )
      issue(
        ["src_image_urls"],
        `${req.task_type} accepts at most ${VIDEO_MAX_IMAGES} ${r2v ? "reference" : "source"} images; got ${images.length}`
      );
    const gridVideoCap = r2v
      ? MACHGEN_VIDEO_GRIDS[req.model]?.R2V?.references?.videos
      : undefined;
    if (videos.length > VIDEO_MAX_VIDEOS && gridVideoCap === undefined)
      issue(
        ["src_video_urls"],
        `${req.task_type} accepts at most ${VIDEO_MAX_VIDEOS} ${r2v ? "reference" : "source"} videos; got ${videos.length}`
      );
    if (!req.video_config) {
      issue(["video_config"], "video_config is required for video tasks");
      return;
    }
    const { duration_secs, num_frames } = req.video_config;
    if ((duration_secs === undefined) === (num_frames === undefined))
      issue(
        ["video_config"],
        "set exactly one of duration_secs and num_frames"
      );
    // UPSCALE and RECAST accept uploaded inputs; SHARPEN checks owned
    // inputs below.
    const uploads = req.task_type === "UPSCALE" || req.task_type === "RECAST";
    if (req.task_type !== "SHARPEN")
      videos.forEach((url, i) => {
        if (
          !isHttpUrl(url) &&
          !(uploads && url.startsWith("@input/") && url.length > 7)
        )
          issue(
            ["src_video_urls", i],
            uploads
              ? `${req.task_type} src_video_urls takes public http(s) URLs or nonempty @input/ references`
              : "src_video_urls takes public http(s) URLs; reference a MachGen output with src_task_ids"
          );
      });
    const subjects = new Map<string, string>();
    for (const [map, refs] of [
      ["subject_to_image_ids", images],
      ["subject_to_video_ids", videos],
      ["subject_to_audio_ids", audios],
    ] as const) {
      for (const [name, indices] of Object.entries(req[map] ?? {})) {
        const seen = subjects.get(name);
        if (seen)
          issue(
            [map, name],
            `subject ${name} appears in both ${seen} and ${map}; a name may appear in only one map`
          );
        subjects.set(name, map);
        // src_task_ids may append outputs after the URLs, so only check URL lists.
        if (!req.src_task_ids?.length)
          for (const index of indices)
            if (index < 0 || index >= refs.length)
              issue(
                [map, name],
                `${map} ${name} points at index ${index}, but there are ${refs.length} references`
              );
      }
    }
    // Kling-v4 R2V's reference-name rules apply where the model's grid for
    // the task declares maxElements. Every other model and task keeps the
    // checks of 0.33.7: at most 3 element_ids and 3 element_handles, nothing
    // else on the element, voice, audio_source and image_roles fields.
    const elementIds = req.video_config.element_ids;
    const elementHandles = req.video_config.element_handles;
    const gridTask = req.task_type;
    const maxElements =
      gridTask === "T2V" || gridTask === "I2V" || gridTask === "R2V"
        ? MACHGEN_VIDEO_GRIDS[req.model]?.[gridTask]?.maxElements
        : undefined;
    if (maxElements === undefined) {
      for (const [key, values] of [
        ["element_ids", elementIds],
        ["element_handles", elementHandles],
      ] as const)
        if (values && values.length > LEGACY_MAX_ELEMENTS)
          issue(
            ["video_config", key],
            `${req.model} accepts at most ${LEGACY_MAX_ELEMENTS} ${key}; got ${values.length}`
          );
    } else {
      const elementHandleSet = new Set<string>();
      if (elementIds !== undefined || elementHandles !== undefined) {
        const ids = elementIds ?? [];
        const handles = elementHandles ?? [];
        const uniqueIds = new Set(ids);
        if (
          ids.length !== handles.length ||
          uniqueIds.size !== ids.length ||
          ids.some((id) => id <= 0) ||
          handles.some((h) => !h.trim())
        )
          issue(
            ["video_config", "element_ids"],
            "Provide one handle per unique positive element ID"
          );
        if (ids.length > maxElements)
          issue(
            ["video_config", "element_ids"],
            `${req.model} accepts at most ${maxElements} elements; got ${ids.length}`
          );
        for (const handle of handles) {
          if (
            !handle ||
            /[\s@]/.test(handle) ||
            subjects.has(handle) ||
            elementHandleSet.has(handle)
          )
            issue(
              ["video_config", "element_handles"],
              "Reference names must be unique without spaces or @"
            );
          elementHandleSet.add(handle);
        }
      }
      const voiceRefs = req.video_config.voice_references;
      const voiceEntries = voiceRefs ? Object.entries(voiceRefs) : [];
      if (voiceEntries.length > 3)
        issue(
          ["video_config", "voice_references"],
          "At most 3 voice references are supported"
        );
      const seenVoices = new Set<string>();
      for (const [name, id] of voiceEntries) {
        if (!id.trim())
          issue(["video_config", "voice_references", name], "Invalid voice ID");
        if (
          !name ||
          /[\s@]/.test(name) ||
          subjects.has(name) ||
          elementHandleSet.has(name) ||
          seenVoices.has(name)
        )
          issue(
            ["video_config", "voice_references", name],
            "Reference names must be unique without spaces or @"
          );
        seenVoices.add(name);
      }
      const audioSource = req.video_config.audio_source;
      if (audioSource !== undefined && req.video_config.audio === false)
        issue(
          ["video_config", "audio_source"],
          "Audio source conflicts with disabled audio"
        );
      if (
        audioSource === "original" &&
        ((!videos.length && !req.src_task_ids?.length && !elementIds?.length) ||
          voiceEntries.length > 0)
      )
        issue(
          ["video_config", "audio_source"],
          "Original audio requires a video and cannot be combined with voices"
        );
      const imageRoles = req.video_config.image_roles;
      if (imageRoles !== undefined) {
        if (imageRoles.length !== images.length || keyframes !== undefined)
          issue(
            ["video_config", "image_roles"],
            "Supply one image role per source image without keyframe_indices"
          );
        let firstCount = 0;
        let lastCount = 0;
        let stage = 0;
        let badOrder = false;
        for (const role of imageRoles) {
          if (role === "first_frame") {
            if (firstCount > 0 || stage > 1) badOrder = true;
            firstCount++;
            stage = Math.max(stage, 1);
          } else if (role === "middle_frame") {
            if (stage > 2) badOrder = true;
            stage = Math.max(stage, 2);
          } else if (role === "last_frame") {
            if (lastCount > 0) badOrder = true;
            lastCount++;
            stage = 3;
          }
        }
        if (badOrder)
          issue(
            ["video_config", "image_roles"],
            "Keyframes must be unique at the ends and in playback order"
          );
      }
    }
    if (req.task_type === "I2V") {
      if (images.length > 2)
        issue(
          ["src_image_urls"],
          `I2V accepts at most 2 source images; got ${images.length}`
        );
      if (keyframes && keyframes.length !== images.length)
        issue(
          ["keyframe_indices"],
          `keyframe_indices has ${keyframes.length} entries for ${images.length} source images; they must align`
        );
    }
    if (!Object.hasOwn(MACHGEN_VIDEO_MODEL_TASK_TYPES, req.model)) return;
    const model = req.model as MachGenVideoModel;
    const tasks: readonly string[] = MACHGEN_VIDEO_MODEL_TASK_TYPES[model];
    if (!tasks.includes(req.task_type)) {
      issue(
        ["task_type"],
        `${model} does not support task_type=${req.task_type}; allowed task types: ${list(tasks)}`
      );
      return;
    }
    const { height, aspect_ratio } = req.video_config;
    if (req.task_type !== "RECAST" && req.edit_config !== undefined)
      issue(
        ["edit_config"],
        `${model} ${req.task_type} does not accept edit_config`
      );
    if (req.task_type === "RECAST") {
      const recast = MACHGEN_VIDEO_RECAST[model];
      if (!recast) return;
      if (req.edit_config === undefined)
        issue(["edit_config"], `${model} RECAST requires edit_config`);
      if (!req.prompt)
        issue(["prompt"], `${model} RECAST requires a non-empty prompt`);
      // MachGen counts characters, not UTF-16 code units.
      const chars = Array.from(req.prompt).length;
      if (chars > recast.maxPromptChars)
        issue(
          ["prompt"],
          `${model} RECAST accepts at most ${recast.maxPromptChars} prompt characters; got ${chars}`
        );
      // One source video: an owned task's output, an @input/ upload or a URL.
      if ((req.src_task_ids?.length ?? 0) + videos.length !== 1)
        issue(["src_video_urls"], "Recast requires one source video");
      // MachGen's own wording, "1 source images", restated as sent.
      if (images.length !== 1)
        issue(
          ["src_image_urls"],
          `${model} RECAST accepts exactly 1 source images; got ${images.length}`
        );
      if (!recast.heights.includes(height))
        issue(
          ["video_config", "height"],
          `${model} does not support RECAST height=${height}; allowed heights: ${list(recast.heights)}`
        );
      if (aspect_ratio !== undefined)
        issue(
          ["video_config", "aspect_ratio"],
          `${model} does not support configurable aspect_ratio for RECAST`
        );
      if (
        duration_secs !== undefined &&
        !recast.durations.includes(duration_secs)
      )
        issue(
          ["video_config", "duration_secs"],
          `${model} does not support RECAST duration_secs=${duration_secs}; allowed durations: ${list(recast.durations)}`
        );
      const { fps } = req.video_config;
      if (fps !== undefined && !recast.fps.includes(fps))
        issue(
          ["video_config", "fps"],
          `${model} RECAST does not support fps=${fps}; allowed frame rates: ${list(recast.fps)}`
        );
      if (num_frames !== undefined)
        issue(
          ["video_config", "num_frames"],
          `${model} RECAST does not accept num_frames`
        );
      return;
    }
    if (req.task_type === "UPSCALE") {
      if (!req.src_task_ids?.length && !videos.length && !images.length)
        issue(
          ["src_task_ids"],
          "a source video or image is required for UPSCALE"
        );
      const upscale = MACHGEN_VIDEO_UPSCALE[model];
      if (!upscale) return;
      if (!upscale.heights.includes(height))
        issue(
          ["video_config", "height"],
          `${model} does not support UPSCALE height=${height}; allowed heights: ${list(upscale.heights)}`
        );
      const engine = req.upscale_config?.engine;
      if (
        engine !== undefined &&
        upscale.engines &&
        !upscale.engines.includes(engine)
      )
        issue(
          ["upscale_config", "engine"],
          `${model} does not support UPSCALE engine=${engine}; allowed engines: ${list(upscale.engines)}`
        );
      return;
    }
    if (req.task_type === "SHARPEN") {
      // One owned video: a MachGen task's output, or an upload referenced as
      // @input/<artifact_path>. A public URL is not owned.
      if (videos.some((url) => !url.startsWith("@input/")))
        issue(
          ["src_video_urls"],
          "SHARPEN requires an owned uploaded or generated video"
        );
      const sources = (req.src_task_ids?.length ?? 0) + videos.length;
      if (sources === 0)
        issue(
          ["src_task_ids"],
          "SHARPEN requires an owned uploaded or generated video"
        );
      if (sources > 1)
        issue(["src_task_ids"], "SHARPEN accepts one source video");
      if (num_frames !== undefined)
        issue(
          ["video_config", "num_frames"],
          `${model} SHARPEN does not accept num_frames`
        );
      const sharpen = MACHGEN_VIDEO_SHARPEN[model];
      if (sharpen && !sharpen.heights.includes(height))
        issue(
          ["video_config", "height"],
          `${model} does not support SHARPEN height=${height}; allowed heights: ${list(sharpen.heights)}`
        );
      return;
    }
    const grid = MACHGEN_VIDEO_GRIDS[model]?.[req.task_type];
    if (!grid) return;
    const task = req.task_type;
    if (!grid.heights.includes(height))
      issue(
        ["video_config", "height"],
        `${model} does not support ${task} height=${height}; allowed heights: ${list(grid.heights)}`
      );
    if (
      aspect_ratio !== undefined &&
      grid.aspectRatios &&
      !grid.aspectRatios.includes(aspect_ratio)
    )
      issue(
        ["video_config", "aspect_ratio"],
        grid.aspectRatios.length === 0
          ? `${model} does not support configurable aspect_ratio for ${task}`
          : `${model} does not support ${task} aspect_ratio='${aspect_ratio}'; allowed aspect ratios: ${list(grid.aspectRatios)}`
      );
    const requestedFps = req.video_config.fps;
    if (
      requestedFps !== undefined &&
      grid.fps &&
      !grid.fps.includes(requestedFps)
    )
      issue(
        ["video_config", "fps"],
        `${model} ${task} does not support fps=${requestedFps}; allowed frame rates: ${list(grid.fps)}`
      );
    if (grid.promptChars) {
      // ascii / limit + other / limit <= 1, in integers. MachGen counts code
      // points and treats any above 127 as non-ASCII.
      const { ascii, nonAscii } = grid.promptChars;
      let plain = 0;
      let other = 0;
      for (const char of req.prompt)
        if (char.codePointAt(0)! > 127) other++;
        else plain++;
      if (plain * nonAscii + other * ascii > ascii * nonAscii)
        issue(
          ["prompt"],
          `Prompt exceeds the combined character limit: ${model} ${task} takes ${ascii} ASCII or ${nonAscii} other characters, shared in proportion`
        );
    }
    // An edit matches the source's length (ignoring duration_secs) unless the
    // model's R2V grid declares requested edit durations (Kling-v4).
    if (
      duration_secs !== undefined &&
      (req.reference_video_operation !== "edit" ||
        grid.editDuration === "requested") &&
      !grid.durations.includes(duration_secs)
    )
      issue(
        ["video_config", "duration_secs"],
        `${model} does not support ${task} duration_secs=${duration_secs}; allowed durations: ${list(grid.durations)}`
      );
    if (task === "R2V") {
      const caps = grid.references ?? {};
      for (const [kind, refs, path, noun] of [
        ["images", images, "src_image_urls", "reference images"],
        ["videos", videos, "src_video_urls", "reference videos"],
        ["audios", audios, "src_audio_urls", "reference audio clips"],
      ] as const) {
        const cap = caps[kind];
        if (cap !== undefined && refs.length > cap)
          issue(
            [path],
            `${model} R2V accepts at most ${cap} ${noun}; got ${refs.length}`
          );
      }
      const total = images.length + videos.length + audios.length;
      if (caps.total !== undefined && total > caps.total)
        issue(
          ["src_image_urls"],
          `${model} R2V accepts at most ${caps.total} reference files; got ${total}`
        );
      if (
        grid.visualReference &&
        audios.length > 0 &&
        !images.length &&
        !videos.length &&
        !req.src_task_ids?.length
      )
        issue(
          ["src_audio_urls"],
          `${model} R2V audio references require at least one image or video reference`
        );
      const starts = req.reference_video_start_secs;
      if (
        starts &&
        !req.src_task_ids?.length &&
        starts.length !== videos.length
      )
        issue(
          ["reference_video_start_secs"],
          `reference_video_start_secs has ${starts.length} entries for ${videos.length} reference videos; they must align`
        );
      if (starts?.some((start) => start > 0) && !grid.startOffset)
        issue(
          ["reference_video_start_secs"],
          `${model} R2V reads every reference video from its start; it does not support reference_video_start_secs`
        );
      const operation = req.reference_video_operation;
      if (
        operation !== undefined &&
        grid.operations &&
        !grid.operations.includes(operation)
      )
        issue(
          ["reference_video_operation"],
          `${model} R2V does not support reference_video_operation='${operation}'; allowed operations: ${list(grid.operations)}`
        );
      return;
    }
    if (task !== "I2V") return;
    if (images.length === 0)
      issue(
        ["src_image_urls"],
        `${model} I2V accepts one source image, or two to pin a start and end frame; got 0`
      );
    if (images.length === 2 && !grid.endFrame)
      issue(
        ["src_image_urls"],
        `${model} I2V accepts one source image; it does not support a last frame`
      );
    if (keyframes?.length === 1 && keyframes[0] === -1 && !grid.loneEndFrame)
      issue(
        ["keyframe_indices"],
        `${model} I2V does not render towards a lone last frame; send the first frame as image 0`
      );
  });

const UPSCALE_MODELS = Object.entries(MACHGEN_VIDEO_MODEL_TASK_TYPES)
  .filter(([, tasks]) => (tasks as readonly string[]).includes("UPSCALE"))
  .map(([model]) => model) as [MachGenVideoModel, ...MachGenVideoModel[]];

// The upscale quote takes generate's task input and keeps its checks, since
// MachGen answers a bad quote with the same 400s (2026-10-25 probes).
export const MachGenUpscaleQuoteRequestSchema =
  MachGenGenerateRequestSchema.safeExtend({
    model: z.enum(UPSCALE_MODELS).or(MachGenModelAliasSchema),
    task_type: z.literal("UPSCALE"),
  }).describe(
    "An UPSCALE task input, as api.v0.generate takes it, priced without " +
      "creating a task. MachGen's REST docs do not list this endpoint " +
      "(read 2026-10-26), so MachGen may change it without notice."
  );

// Custom LoRAs, https://www.machgen.ai/docs/rest_api/custom-loras (read
// 2026-11-11). Free reserve probes that day
// (tests/fixtures/machgen-evidence/machgen-adapter-reserve-2026-11-11.json)
// answered HTTP 400 before reserving anything. They named every field below
// as required, rejected unknown keys in both configs, and set the bounds
// pinned here: size_bytes 9 to 5000000000, a lowercase hex md5, 1 to 1000
// steps, guidance_scale exactly 1, shifts above 0, and the three sampling
// rules the docs list. MachGen's sampler list also names `renoise`, which the
// docs leave out.

/** Lowercase kebab-case base-model ids, the grammar of `minimax-h3`. */
export const MachGenAdapterBaseModelAliasSchema = z
  .string()
  .regex(/^[a-z][a-z0-9.]*(?:-[a-z0-9.]+)+$/);

/** How the weights file was trained and how its tensors are named. */
export const MachGenAdapterConfigSchema = z
  .object({
    base_model: z.enum(["minimax-h3"]).or(MachGenAdapterBaseModelAliasSchema),
    base_partition: z
      .enum(["FL2VA", "Ref2VA"])
      .describe("FL2VA LoRAs serve T2V and I2V; Ref2VA LoRAs serve R2V"),
    export_format: z.enum([
      "machgen-h3-direct-v1",
      "h3-native-v1",
      "h3-comfy-packed-v1",
      "h3-diffusers-hyperflow-v1",
    ]),
    scaling: z.discriminatedUnion("mode", [
      z.object({ mode: z.literal("unit") }),
      z.object({ mode: z.literal("alpha_over_rank"), alpha: z.number() }),
      z.object({ mode: z.literal("alpha_tensor_over_rank") }),
    ]),
  })
  .strict();

/** The sampling recipe the LoRA was trained for. */
export const MachGenAdapterSamplingSchema = z
  .object({
    num_inference_steps: z.number().int().min(1).max(1000),
    guidance_scale: z.literal(1),
    video_shift: z.number().positive(),
    audio_shift: z.number().positive(),
    sampler: z.enum(["euler", "res_multistep", "renoise"]),
    sigma_grid: z.enum(["linspace", "simple", "fixed"]),
    fixed_sigmas: z
      .array(z.number())
      .optional()
      .describe("Fixed grid only: steps + 1 values, strictly from 1 down to 0"),
  })
  .superRefine((sampling, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });
    if (
      sampling.sampler === "res_multistep" &&
      sampling.sigma_grid !== "simple"
    )
      issue("sigma_grid", "res_multistep requires the simple sigma grid");
    if (sampling.sigma_grid !== "linspace" && sampling.audio_shift !== 3)
      issue("audio_shift", "simple and fixed grids require audio_shift 3.0");
    const sigmas = sampling.fixed_sigmas ?? [];
    if (
      sampling.sigma_grid === "fixed" &&
      (sigmas.length !== sampling.num_inference_steps + 1 ||
        sigmas[0] !== 1 ||
        sigmas[sigmas.length - 1] !== 0 ||
        sigmas.some((sigma, i) => i > 0 && sigma >= sigmas[i - 1]))
    )
      issue(
        "fixed_sigmas",
        "fixed_sigmas must decrease strictly from 1 to 0 with steps+1 entries"
      );
  });

/** Default strength, trigger phrase and sampling recipe for the LoRA. */
export const MachGenAdapterInferenceConfigSchema = z
  .object({
    default_strength: z.number(),
    trigger_prompt: z
      .string()
      .describe(
        "Prepended to every prompt; empty when there is no trigger word"
      ),
    sampling: MachGenAdapterSamplingSchema,
  })
  .strict();

export const MachGenAdapterCreateRequestSchema = z
  .object({
    model: z
      .enum(["MiniMax-H3"])
      .or(MachGenModelAliasSchema)
      .describe("Sent as the ?model= query parameter"),
    size_bytes: z
      .number()
      .int()
      .min(9)
      .max(5_000_000_000)
      .describe("The weights file's exact size in bytes; at most 5 GB"),
    md5: z
      .string()
      .regex(/^[0-9a-f]{32}$/)
      .describe("The weights file's MD5, lowercase hex"),
    adapter_config: MachGenAdapterConfigSchema,
    inference_config: MachGenAdapterInferenceConfigSchema,
  })
  .describe(
    "Reserves a custom-LoRA upload for MiniMax-H3, the only model with " +
      "custom LoRAs (read 2026-11-11). model goes in the ?model= query and " +
      "the rest in the JSON body. Reserving bills nothing. The response's " +
      "one-time upload_url accepts the .safetensors file by PUT for 7 days, " +
      "and anyone holding it can write the file, so treat it like a password. " +
      "Commit the upload next. The adapter id is derived from the file and " +
      "both configs, so reserving the same upload again returns the same id " +
      "and a fresh upload_url, which retires the previous one."
  );
