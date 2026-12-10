import { describe, it, expect } from "vitest";
import {
  InfinitalkFromAudioRequestSchema,
  ZImageRequestSchema,
  KieMediaModelSchema,
} from "../../packages/provider/kie/src/zod";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";

describe("Singleton vendors createTask models (ac-64c647)", () => {
  const models = ["infinitalk/from-audio", "z-image"] as const;

  it.each(models)("lists %s on KieMediaModelSchema", (model) => {
    expect(KieMediaModelSchema.safeParse(model).success).toBe(true);
  });

  it("rejects incomplete infinitalk input", () => {
    expect(
      InfinitalkFromAudioRequestSchema.safeParse({
        model: "infinitalk/from-audio",
        input: {
          image_url: "https://example.com/x.png",
        },
      }).success
    ).toBe(false);
  });

  it("rejects z-image without aspect_ratio", () => {
    expect(
      ZImageRequestSchema.safeParse({
        model: "z-image",
        input: {
          prompt: "A red bicycle",
        },
      }).success
    ).toBe(false);
  });

  it("exposes modelInputSchemas for both models", () => {
    expect(modelInputSchemas["infinitalk/from-audio"].type).toBe("video");
    expect(
      modelInputSchemas["infinitalk/from-audio"].fields.image_url?.required
    ).toBe(true);
    expect(
      modelInputSchemas["infinitalk/from-audio"].fields.audio_url?.required
    ).toBe(true);
    expect(modelInputSchemas["z-image"].type).toBe("image");
    expect(modelInputSchemas["z-image"].fields.prompt?.required).toBe(true);
    expect(modelInputSchemas["z-image"].fields.aspect_ratio?.required).toBe(
      true
    );
  });
});
