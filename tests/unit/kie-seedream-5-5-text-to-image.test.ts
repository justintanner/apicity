import { describe, expect, it } from "vitest";

import { Seedream55TextToImageRequestSchema as RootSeedream55TextToImageRequestSchema } from "@apicity/kie";
import {
  KIE_MEDIA_MODELS,
  KieMediaModelSchema,
  Seedream55TextToImageRequestSchema,
} from "@apicity/kie/zod";

import { CREATE_TASK_GUARDS } from "../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";

const MODEL = "seedream/5-5-text-to-image" as const;

const ASPECT_RATIOS = [
  "1:1",
  "4:3",
  "3:4",
  "16:9",
  "9:16",
  "2:3",
  "3:2",
  "21:9",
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
  return Seedream55TextToImageRequestSchema.safeParse({ model: MODEL, input });
}

describe("Kie Seedream 5.5 text-to-image request contract", () => {
  it("rejects values outside the documented enums and a non-boolean nsfw_checker", () => {
    for (const [field, value] of [
      ["size", "4K"],
      ["output_format", "webp"],
      ["background", "blurred"],
      ["nsfw_checker", "false"],
    ] as const) {
      const result = parseInput({
        prompt: "A red balloon",
        aspect_ratio: "1:1",
        [field]: value,
      });
      expect(result.success, field).toBe(false);
      expect(issueAt(result, ["input", field]), field).toBe(true);
    }
  });
});

describe("Kie Seedream 5.5 text-to-image model id", () => {
  it("lists the id, which the Seedream alias also reads", () => {
    expect(KIE_MEDIA_MODELS).toContain(MODEL);
    expect(KieMediaModelSchema.safeParse(MODEL).success).toBe(true);
  });

  it("is registered in the guards and the descriptors", () => {
    expect(CREATE_TASK_GUARDS[MODEL]).toBe(Seedream55TextToImageRequestSchema);
    const descriptor = modelInputSchemas[MODEL];
    expect(descriptor.type).toBe("image");
    expect(Object.keys(descriptor.fields)).toEqual([
      "prompt",
      "aspect_ratio",
      "size",
      "output_format",
      "background",
      "nsfw_checker",
    ]);
    expect(descriptor.fields.prompt.required).toBe(true);
    expect(descriptor.fields.aspect_ratio.required).toBe(true);
    expect(descriptor.fields.aspect_ratio.enum).toEqual([...ASPECT_RATIOS]);
    expect(descriptor.fields.aspect_ratio.default).toBeUndefined();
    expect(descriptor.fields.size.enum).toEqual(["1K", "1.5K", "2K", "3K"]);
    expect(descriptor.fields.size.default).toBe("2K");
    expect(descriptor.fields.output_format.default).toBe("png");
    expect(descriptor.fields.background.default).toBe("auto");
  });
});

describe("Kie Seedream 5.5 text-to-image public exports", () => {
  it("keeps the root schema value identical to the zod subpath", () => {
    expect(RootSeedream55TextToImageRequestSchema).toBe(
      Seedream55TextToImageRequestSchema
    );
  });
});
