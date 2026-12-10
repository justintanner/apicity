import { describe, expect, it } from "vitest";

import {
  MiniMaxH3ImageTaskResultJsonSchema as RootMiniMaxH3ImageTaskResultJsonSchema,
  MiniMaxH3TextToImageRequestSchema as RootMiniMaxH3TextToImageRequestSchema,
} from "@apicity/kie";
import {
  KIE_MEDIA_MODELS,
  KieMediaModelSchema,
  MiniMaxH3ImageAspectRatioSchema,
  MiniMaxH3ImageOutputFormatSchema,
  MiniMaxH3ImageResolutionSchema,
  MiniMaxH3ImageTaskResultJsonSchema,
  MiniMaxH3TextToImageRequestSchema,
} from "@apicity/kie/zod";
import { CREATE_TASK_GUARDS } from "../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";

const MODEL = "minimax-h3/text-to-image" as const;

const ASPECT_RATIOS = [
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
] as const;

function issueAt(
  result: { success: boolean; error?: { issues: unknown[] } },
  path: string[]
) {
  if (result.success || !result.error) return false;
  return result.error.issues.some((issue) => {
    if (typeof issue !== "object" || issue === null || !("path" in issue)) {
      return false;
    }
    const issuePath = issue.path;
    return Array.isArray(issuePath) && issuePath.join(".") === path.join(".");
  });
}

function parseInput(input: Record<string, unknown>) {
  return MiniMaxH3TextToImageRequestSchema.safeParse({ model: MODEL, input });
}

describe("Kie MiniMax H3 text-to-image request contract", () => {
  it("rejects a lone dimension, a custom size with a tier or ratio, and sizes out of bounds", () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ width: 1920 }, "height"],
      [{ height: 1080 }, "width"],
      [{ width: 1920, height: 1080, resolution: "2K" }, "resolution"],
      [{ width: 1920, height: 1080, aspect_ratio: "16:9" }, "aspect_ratio"],
      [{ width: 800, height: 800 }, "width"], // 640,000 pixels
      [{ width: 5000, height: 4001 }, "width"], // 20,005,000 pixels
      [{ width: 3001, height: 1000 }, "width"], // wider than 3:1
      [{ width: 1000, height: 3001 }, "width"], // taller than 1:3
      [{ width: 8193, height: 2731 }, "width"], // past the 8192 edge
      [{ width: 1920.5, height: 1080 }, "width"],
    ];
    for (const [size, field] of cases) {
      const result = parseInput({ prompt: "A red balloon.", ...size });
      expect(result.success, JSON.stringify(size)).toBe(false);
      expect(issueAt(result, ["input", field]), JSON.stringify(size)).toBe(
        true
      );
    }
  });
});

describe("Kie MiniMax H3 text-to-image model id", () => {
  it("lists the id; the H3 family stays enum-only", () => {
    expect(KIE_MEDIA_MODELS).toContain(MODEL);
    expect(KieMediaModelSchema.safeParse(MODEL).success).toBe(true);
    expect(
      KieMediaModelSchema.safeParse("minimax-h3/text-to-image-hd").success
    ).toBe(false);
  });

  it("is registered in the guards and the descriptors", () => {
    expect(CREATE_TASK_GUARDS[MODEL]).toBe(MiniMaxH3TextToImageRequestSchema);
    const descriptor = modelInputSchemas[MODEL];
    expect(descriptor.type).toBe("image");
    expect(Object.keys(descriptor.fields)).toEqual([
      "prompt",
      "aspect_ratio",
      "resolution",
      "seed",
      "expand_prompt",
      "output_format",
      "width",
      "height",
    ]);
    expect(descriptor.fields.prompt).toMatchObject({
      required: true,
      minLength: 1,
      maxLength: 5000,
    });
    expect(descriptor.fields.aspect_ratio.enum).toEqual([...ASPECT_RATIOS]);
    expect(descriptor.fields.aspect_ratio.enum).toEqual(
      MiniMaxH3ImageAspectRatioSchema.options
    );
    expect(descriptor.fields.aspect_ratio.default).toBe("auto");
    expect(descriptor.fields.resolution.enum).toEqual(
      MiniMaxH3ImageResolutionSchema.options
    );
    expect(descriptor.fields.resolution.default).toBe("2K");
    expect(descriptor.fields.output_format.enum).toEqual(
      MiniMaxH3ImageOutputFormatSchema.options
    );
    expect(descriptor.fields.output_format.default).toBe("png");
    expect(descriptor.fields.expand_prompt.default).toBe(true);
    for (const field of ["seed", "width", "height"] as const) {
      expect(descriptor.fields[field].type).toBe("integer");
      expect(descriptor.fields[field].required).toBeUndefined();
    }
    expect(descriptor.fields.seed).toMatchObject({
      minimum: 0,
      maximum: 2147483647,
    });
    expect(descriptor.fields.width).toMatchObject({
      minimum: 1,
      maximum: 8192,
    });
    expect(descriptor.fields.height).toMatchObject({
      minimum: 1,
      maximum: 8192,
    });
  });
});

describe("Kie MiniMax H3 Image task result", () => {
  it("reads the recorded resultJson, seed included", () => {
    // From the 2026-11-12 recording: one JPEG URL and the seed it used.
    const recorded = JSON.parse(
      '{"resultUrls":["https://tempfile.aiquickdraw.com/js/y1/ad344ec5359d37f6a952ac9b.jpg"],"seed":1903329667}'
    ) as unknown;
    const parsed = MiniMaxH3ImageTaskResultJsonSchema.parse(recorded);
    expect(parsed.seed).toBe(1903329667);
    expect(parsed.resultUrls).toHaveLength(1);
    // The docs callback example has no seed.
    expect(
      MiniMaxH3ImageTaskResultJsonSchema.safeParse({
        resultUrls: [
          "https://tempfile.aiquickdraw.com/js/y1/9ef89580655a9e961ad0adb2.png",
        ],
      }).success
    ).toBe(true);
    expect(MiniMaxH3ImageTaskResultJsonSchema.safeParse({}).success).toBe(
      false
    );
    expect(
      MiniMaxH3ImageTaskResultJsonSchema.safeParse({ resultUrls: [] }).success
    ).toBe(false);
  });
});

describe("Kie MiniMax H3 text-to-image public exports", () => {
  it("keeps the root schema values identical to the zod subpath", () => {
    expect(RootMiniMaxH3TextToImageRequestSchema).toBe(
      MiniMaxH3TextToImageRequestSchema
    );
    expect(RootMiniMaxH3ImageTaskResultJsonSchema).toBe(
      MiniMaxH3ImageTaskResultJsonSchema
    );
  });
});
