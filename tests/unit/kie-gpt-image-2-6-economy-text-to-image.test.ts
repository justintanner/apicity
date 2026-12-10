import { describe, expect, it } from "vitest";

import { GptImage26EconomyTextToImageRequestSchema as RootSchema } from "@apicity/kie";
import {
  GptImage26EconomyTextToImageRequestSchema,
  KIE_MEDIA_MODELS,
} from "@apicity/kie/zod";

import { CREATE_TASK_GUARDS } from "../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";

const MODEL = "gpt-image-2-6/economy-text-to-image";
const schema = GptImage26EconomyTextToImageRequestSchema;

const parse = (input: Record<string, unknown>) =>
  schema.safeParse({ model: MODEL, input });

const issueAt = (result: ReturnType<typeof parse>, path: string): boolean =>
  !result.success &&
  result.error.issues.some((issue) => issue.path.join(".") === path);

describe("Kie GPT Image 2.6 economy text-to-image contract", () => {
  it("exports one schema from the root and the zod entry", () => {
    expect(RootSchema).toBe(GptImage26EconomyTextToImageRequestSchema);
  });

  it("sets frame fields explicitly only with gif output", () => {
    for (const frames of [
      { frame_count: "9" },
      { frame_count: "64", frame_duration_ms: 20 },
      { frame_duration_ms: 2000 },
    ]) {
      expect(
        parse({
          prompt: "x",
          aspect_ratio: "auto",
          output_format: "gif",
          ...frames,
        }).success
      ).toBe(true);
    }
    for (const [field, value] of [
      ["frame_count", "9"],
      ["frame_duration_ms", 120],
    ] as const) {
      const result = parse({
        prompt: "x",
        aspect_ratio: "auto",
        output_format: "png",
        [field]: value,
      });
      expect(issueAt(result, `input.${field}`), field).toBe(true);
    }
  });
});

describe("Kie GPT Image 2.6 economy text-to-image registries", () => {
  it("is catalogued, guarded and described", () => {
    expect(KIE_MEDIA_MODELS).toContain(MODEL);
    expect(CREATE_TASK_GUARDS[MODEL]).toBe(schema);
    expect(modelInputSchemas[MODEL].type).toBe("image");
  });

  it("describes every documented field, with prompt and aspect_ratio required", () => {
    const { fields } = modelInputSchemas[MODEL];
    expect(Object.keys(fields)).toEqual([
      "prompt",
      "aspect_ratio",
      "background",
      "output_format",
      "frame_count",
      "frame_duration_ms",
    ]);
    expect(
      Object.entries(fields)
        .filter(([, field]) => field.required)
        .map(([name]) => name)
    ).toEqual(["prompt", "aspect_ratio"]);
    expect(fields.aspect_ratio.default).toBeUndefined();
    expect(fields.background.default).toBe("auto");
    expect(fields.output_format.default).toBe("png");
    expect(fields.frame_count.default).toBe("auto");
    expect(fields.frame_duration_ms.default).toBe("auto");
  });
});
