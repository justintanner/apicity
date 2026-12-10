import { describe, expect, it } from "vitest";

import { MiniMaxH3ImageEditRequestSchema as RootMiniMaxH3ImageEditRequestSchema } from "@apicity/kie";
import {
  KIE_MEDIA_MODELS,
  KieMediaModelSchema,
  MiniMaxH3ImageEditRequestSchema,
  MiniMaxH3ImageTaskResultJsonSchema,
} from "@apicity/kie/zod";
import { CREATE_TASK_GUARDS } from "../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";

const MODEL = "minimax-h3/image-edit" as const;

describe("Kie MiniMax H3 image-edit model id", () => {
  it("lists the id; the H3 family stays enum-only", () => {
    expect(KIE_MEDIA_MODELS).toContain(MODEL);
    expect(KieMediaModelSchema.safeParse(MODEL).success).toBe(true);
    expect(
      KieMediaModelSchema.safeParse("minimax-h3/image-edit-pro").success
    ).toBe(false);
  });

  it("is registered in the guards and the descriptors", () => {
    expect(CREATE_TASK_GUARDS[MODEL]).toBe(MiniMaxH3ImageEditRequestSchema);
    const descriptor = modelInputSchemas[MODEL];
    expect(descriptor.type).toBe("image");
    expect(Object.keys(descriptor.fields)).toEqual([
      "prompt",
      "aspect_ratio",
      "resolution",
      "seed",
      "expand_prompt",
      "output_format",
      "image_urls",
      "width",
      "height",
    ]);
    expect(descriptor.fields.image_urls).toMatchObject({
      type: "array",
      required: true,
      minItems: 1,
      maxItems: 16,
      items: { type: "string" },
    });
    expect(descriptor.fields.prompt).toMatchObject({
      required: true,
      minLength: 1,
      maxLength: 5000,
    });
    expect(descriptor.fields.aspect_ratio.default).toBe("auto");
    // The fields text-to-image describes in the same words are the same
    // objects here.
    const textToImage = modelInputSchemas["minimax-h3/text-to-image"].fields;
    for (const field of [
      "resolution",
      "seed",
      "expand_prompt",
      "output_format",
      "width",
      "height",
    ] as const) {
      expect(descriptor.fields[field], field).toBe(textToImage[field]);
    }
  });
});

describe("Kie MiniMax H3 image-edit task result", () => {
  it("reads the recorded resultJson, seed included", () => {
    // From the 2026-11-12 recording: one JPEG URL and the seed it used.
    const recorded = JSON.parse(
      '{"resultUrls":["https://tempfile.aiquickdraw.com/js/y1/b94ea63bc1557928e63dbcd0.jpg"],"seed":838955410}'
    ) as unknown;
    expect(MiniMaxH3ImageTaskResultJsonSchema.parse(recorded).seed).toBe(
      838955410
    );
  });
});

describe("Kie MiniMax H3 image-edit public exports", () => {
  it("keeps the root schema value identical to the zod subpath", () => {
    expect(RootMiniMaxH3ImageEditRequestSchema).toBe(
      MiniMaxH3ImageEditRequestSchema
    );
  });
});
