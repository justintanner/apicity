import { describe, it, expect } from "vitest";
import {
  Hailuo02TextToVideoProRequestSchema,
  Hailuo02TextToVideoStandardRequestSchema,
  Hailuo02ImageToVideoProRequestSchema,
  Hailuo23ImageToVideoProRequestSchema,
  KieMediaModelSchema,
} from "../../packages/provider/kie/src/zod";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";

describe("Hailuo createTask models (ac-la0bbj)", () => {
  const models = [
    "hailuo/02-image-to-video-pro",
    "hailuo/02-image-to-video-standard",
    "hailuo/02-text-to-video-pro",
    "hailuo/02-text-to-video-standard",
    "hailuo/2-3-image-to-video-pro",
    "hailuo/2-3-image-to-video-standard",
  ] as const;

  it.each(models)("lists %s on KieMediaModelSchema", (model) => {
    expect(KieMediaModelSchema.safeParse(model).success).toBe(true);
  });

  it("rejects text-to-video-pro without prompt", () => {
    expect(
      Hailuo02TextToVideoProRequestSchema.safeParse({
        model: "hailuo/02-text-to-video-pro",
        input: {},
      }).success
    ).toBe(false);
  });

  it("rejects image-to-video without image_url", () => {
    expect(
      Hailuo02ImageToVideoProRequestSchema.safeParse({
        model: "hailuo/02-image-to-video-pro",
        input: {
          prompt: "Animate this still frame into a gentle camera push-in",
        },
      }).success
    ).toBe(false);
  });

  it("rejects numeric duration strings that are not 6 or 10", () => {
    expect(
      Hailuo02TextToVideoStandardRequestSchema.safeParse({
        model: "hailuo/02-text-to-video-standard",
        input: {
          prompt: "A quiet forest path in morning light with soft fog",
          duration: "8",
        },
      }).success
    ).toBe(false);
  });

  it("rejects number duration (numeric-string-only)", () => {
    expect(
      Hailuo02TextToVideoStandardRequestSchema.safeParse({
        model: "hailuo/02-text-to-video-standard",
        input: {
          prompt: "A quiet forest path in morning light with soft fog",
          duration: 6,
        },
      }).success
    ).toBe(false);
  });

  it("rejects 10s at 1080P on 2-3 image-to-video", () => {
    expect(
      Hailuo23ImageToVideoProRequestSchema.safeParse({
        model: "hailuo/2-3-image-to-video-pro",
        input: {
          prompt: "Animate this still frame into a gentle camera push-in",
          image_url: "https://example.com/frame.png",
          duration: "10",
          resolution: "1080P",
        },
      }).success
    ).toBe(false);
  });

  it("rejects prompt longer than 1500 on 02 models", () => {
    expect(
      Hailuo02TextToVideoProRequestSchema.safeParse({
        model: "hailuo/02-text-to-video-pro",
        input: {
          prompt: "x".repeat(1501),
        },
      }).success
    ).toBe(false);
  });

  it("exposes modelInputSchemas for all six Hailuo models", () => {
    for (const model of models) {
      expect(modelInputSchemas[model].type).toBe("video");
      expect(modelInputSchemas[model].fields.prompt?.required).toBe(true);
    }

    expect(
      modelInputSchemas["hailuo/02-image-to-video-pro"].fields.image_url
        ?.required
    ).toBe(true);
    expect(
      modelInputSchemas["hailuo/02-text-to-video-pro"].fields.image_url
    ).toBeUndefined();
    expect(
      modelInputSchemas["hailuo/02-text-to-video-standard"].fields.duration
        ?.enum
    ).toEqual(["6", "10"]);
    expect(
      modelInputSchemas["hailuo/02-image-to-video-standard"].fields.resolution
        ?.enum
    ).toEqual(["512P", "768P"]);
    expect(
      modelInputSchemas["hailuo/2-3-image-to-video-pro"].fields.resolution?.enum
    ).toEqual(["768P", "1080P"]);
    expect(
      modelInputSchemas["hailuo/2-3-image-to-video-standard"].fields
        .prompt_optimizer
    ).toBeUndefined();
  });
});
