import { describe, expect, it } from "vitest";

import {
  Seedream55BackgroundSchema as RootSeedream55BackgroundSchema,
  Seedream55ImageToImageRequestSchema as RootSeedream55ImageToImageRequestSchema,
  Seedream55OutputFormatSchema as RootSeedream55OutputFormatSchema,
  Seedream55SizeSchema as RootSeedream55SizeSchema,
  type Seedream55ImageToImageRequest,
} from "@apicity/kie";
import {
  KIE_MEDIA_MODELS,
  KieMediaModelSchema,
  Seedream55BackgroundSchema,
  Seedream55ImageToImageRequestSchema,
  Seedream55OutputFormatSchema,
  Seedream55SizeSchema,
} from "@apicity/kie/zod";

import { CREATE_TASK_GUARDS } from "../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";

const MODEL = "seedream/5-5-image-to-image" as const;

// The docs request example (read 2026-11-12).
const DOCUMENTED_REQUEST = {
  model: MODEL,
  callBackUrl: "https://your-domain.com/api/callback",
  input: {
    prompt:
      "Keep the model's pose and the flowing shape of the liquid dress unchanged. Change the clothing material from silver metal to completely transparent clear water (or glass).",
    image_urls: [
      "https://static.aiquickdraw.com/tools/example/1764851484363_ScV1s2aq.webp",
    ],
    aspect_ratio: "1:1",
    size: "2K",
    output_format: "png",
    background: "auto",
    nsfw_checker: false,
  },
} satisfies Seedream55ImageToImageRequest;

const IMAGE = "https://example.com/a.png";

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
  return Seedream55ImageToImageRequestSchema.safeParse({ model: MODEL, input });
}

describe("Kie Seedream 5.5 image-to-image request contract", () => {
  it("requires a fixed aspect ratio for a 3K edit", () => {
    const input = { ...DOCUMENTED_REQUEST.input, size: "3K" };
    expect(parseInput(input).success).toBe(true);
    for (const aspect_ratio of ["auto", undefined]) {
      expect(
        issueAt(parseInput({ ...input, aspect_ratio }), [
          "input",
          "aspect_ratio",
        ])
      ).toBe(true);
    }
  });

  it("rejects values outside the documented enums", () => {
    for (const [field, value] of [
      ["size", "4K"],
      ["aspect_ratio", "5:4"],
      ["output_format", "webp"],
      ["background", "blurred"],
    ] as const) {
      const result = parseInput({
        prompt: "Make it blue",
        image_urls: [IMAGE],
        [field]: value,
      });
      expect(result.success, field).toBe(false);
      expect(issueAt(result, ["input", field]), field).toBe(true);
    }
  });
});

describe("Kie Seedream 5.5 model ids", () => {
  it("lists the id and reads kie's dashed minor version as a Seedream version", () => {
    expect(KIE_MEDIA_MODELS).toContain(MODEL);
    for (const model of [
      MODEL,
      "seedream/5-5-text-to-image",
      "seedream/5-6-pro-text-to-image",
      "seedream/5-pro-image-to-image",
      "seedream/4.5-edit",
    ]) {
      expect(KieMediaModelSchema.safeParse(model).success, model).toBe(true);
    }
    for (const model of ["seedream/5-5", "seedream/5--5-edit", "seedream/5"]) {
      expect(KieMediaModelSchema.safeParse(model).success, model).toBe(false);
    }
  });

  it("is registered in the guards and the descriptors", () => {
    expect(CREATE_TASK_GUARDS[MODEL]).toBe(Seedream55ImageToImageRequestSchema);
    const descriptor = modelInputSchemas[MODEL];
    expect(descriptor.type).toBe("image");
    expect(Object.keys(descriptor.fields)).toEqual([
      "prompt",
      "image_urls",
      "aspect_ratio",
      "size",
      "output_format",
      "background",
      "nsfw_checker",
    ]);
    expect(descriptor.fields.prompt.required).toBe(true);
    expect(descriptor.fields.image_urls.required).toBe(true);
    expect(descriptor.fields.image_urls.maxItems).toBe(10);
    expect(descriptor.fields.size.enum).toEqual(["1K", "1.5K", "2K", "3K"]);
    expect(descriptor.fields.size.default).toBe("2K");
    expect(descriptor.fields.aspect_ratio.default).toBe("auto");
  });
});

describe("Kie Seedream 5.5 public exports", () => {
  it("keeps root schema values identical to the zod subpath", () => {
    expect(RootSeedream55ImageToImageRequestSchema).toBe(
      Seedream55ImageToImageRequestSchema
    );
    expect(RootSeedream55SizeSchema).toBe(Seedream55SizeSchema);
    expect(RootSeedream55OutputFormatSchema).toBe(Seedream55OutputFormatSchema);
    expect(RootSeedream55BackgroundSchema).toBe(Seedream55BackgroundSchema);
  });
});
