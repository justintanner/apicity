import { describe, expect, it } from "vitest";
import {
  CreateTaskRequestSchema,
  NanoBanana3OutputFormatSchema,
  NanoBanana3RequestSchema,
} from "@apicity/kie/zod";
import { modelInputSchemas } from "../../../packages/provider/kie/src/model-schemas";
import { computeEstimate } from "../../../packages/provider/cost/src/compute";

// Contract: https://docs.kie.ai/market/google/nano-banana-3 (re-read 2026-12-11).
const model = "nano-banana-3" as const;
const schema = NanoBanana3RequestSchema;
const mask_url = "https://example.com/mask.png";
const video_url = "https://example.com/reference.mp4";

const urls = (count: number) =>
  Array.from(
    { length: count },
    (_, index) => `https://example.com/reference-${index}.png`
  );

describe("Nano Banana 3", () => {
  it.each([1, 20000])("accepts a %i-character prompt", (length) => {
    expect(
      schema.safeParse({ model, input: { prompt: "p".repeat(length) } }).success
    ).toBe(true);
  });

  it.each([0, 20001])("rejects a %i-character prompt", (length) => {
    expect(
      schema.safeParse({ model, input: { prompt: "p".repeat(length) } }).success
    ).toBe(false);
  });

  it("requires a prompt", () => {
    expect(
      schema.safeParse({ model, input: { image_input: urls(1) } }).success
    ).toBe(false);
  });

  it("accepts fourteen reference images and rejects fifteen", () => {
    expect(
      schema.safeParse({
        model,
        input: {
          prompt: "Combine these into one product shot",
          image_input: urls(14),
          aspect_ratio: "1:8",
          resolution: "8K",
          background: "transparent",
          output_format: "webp",
        },
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        model,
        input: { prompt: "A product variation", image_input: urls(15) },
      }).success
    ).toBe(false);
  });

  it("accepts an empty image_input for text-to-image", () => {
    expect(
      schema.safeParse({
        model,
        input: { prompt: "A red apple", image_input: [] },
      }).success
    ).toBe(true);
  });

  it("applies the documented defaults including output_format auto", () => {
    const parsed = CreateTaskRequestSchema.parse({
      model,
      input: { prompt: "A red apple" },
    });
    expect(parsed.input).toEqual({
      prompt: "A red apple",
      aspect_ratio: "auto",
      resolution: "1K",
      background: "auto",
      output_format: "auto",
    });
  });

  it.each([
    "1:1",
    "2:3",
    "3:2",
    "1:4",
    "4:1",
    "3:4",
    "4:3",
    "4:5",
    "5:4",
    "1:8",
    "8:1",
    "9:16",
    "16:9",
    "21:9",
    "auto",
  ])("accepts aspect_ratio %s", (aspect_ratio) => {
    expect(
      schema.safeParse({
        model,
        input: { prompt: "A red apple", aspect_ratio },
      }).success
    ).toBe(true);
  });

  it.each(["auto", "transparent", "opaque"])(
    "accepts background %s",
    (background) => {
      expect(
        schema.safeParse({
          model,
          input: { prompt: "A red apple", background },
        }).success
      ).toBe(true);
    }
  );

  it.each(["auto", "png", "jpeg", "jpg", "webp"])(
    "accepts output_format %s",
    (output_format) => {
      expect(
        NanoBanana3OutputFormatSchema.safeParse(output_format).success
      ).toBe(true);
      expect(
        schema.safeParse({
          model,
          input: { prompt: "A red apple", output_format },
        }).success
      ).toBe(true);
    }
  );

  it.each([
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtu.be/dQw4w9WgXcQ",
    "https://example.com/clip.mp4",
    "http://example.com/clip.webm",
  ])("accepts http(s) video_url %s", (url) => {
    expect(
      schema.safeParse({
        model,
        input: {
          prompt: "Paint a frame inspired by this video",
          video_url: url,
          image_input: urls(14),
        },
      }).success
    ).toBe(true);
  });

  it.each([
    "ftp://example.com/clip.mp4",
    "file:///tmp/clip.mp4",
    "data:video/mp4;base64,AAAA",
    "not a url",
  ])("rejects non-http(s) video_url %s", (url) => {
    expect(
      schema.safeParse({
        model,
        input: { prompt: "A red apple", video_url: url },
      }).success
    ).toBe(false);
  });

  it("accepts mask_url with 1 to 13 image_input entries and auto aspect_ratio/background", () => {
    for (const count of [1, 13]) {
      expect(
        schema.safeParse({
          model,
          input: {
            prompt: "Replace the sky inside the mask",
            image_input: urls(count),
            mask_url,
            aspect_ratio: "auto",
            background: "auto",
            output_format: "png",
          },
        }).success
      ).toBe(true);
    }
    expect(
      schema.safeParse({
        model,
        input: {
          prompt: "Replace the sky inside the mask",
          image_input: urls(1),
          mask_url: "http://example.com/mask.png",
        },
      }).success
    ).toBe(true);
  });

  it.each([
    "ftp://example.com/mask.png",
    "file:///tmp/mask.png",
    "data:image/png;base64,AAAA",
    "not a url",
  ])("rejects non-http(s) mask_url %s", (url) => {
    expect(
      schema.safeParse({
        model,
        input: {
          prompt: "Replace the sky",
          image_input: urls(1),
          mask_url: url,
        },
      }).success
    ).toBe(false);
  });

  it("rejects mask_url without image_input or with an empty image_input", () => {
    for (const extra of [{}, { image_input: [] }]) {
      const parsed = schema.safeParse({
        model,
        input: { prompt: "Replace the sky", mask_url, ...extra },
      });
      expect(parsed.success).toBe(false);
      expect(
        parsed.error?.issues.some(
          (i) => i.path.join(".") === "input.image_input"
        )
      ).toBe(true);
    }
  });

  it("rejects mask_url with fourteen image_input entries", () => {
    const parsed = schema.safeParse({
      model,
      input: {
        prompt: "Replace the sky",
        image_input: urls(14),
        mask_url,
      },
    });
    expect(parsed.success).toBe(false);
    expect(
      parsed.error?.issues.some((i) => i.path.join(".") === "input.image_input")
    ).toBe(true);
  });

  it("rejects mask_url with a non-auto aspect_ratio", () => {
    const parsed = schema.safeParse({
      model,
      input: {
        prompt: "Replace the sky",
        image_input: urls(1),
        mask_url,
        aspect_ratio: "16:9",
      },
    });
    expect(parsed.success).toBe(false);
    expect(
      parsed.error?.issues.some(
        (i) => i.path.join(".") === "input.aspect_ratio"
      )
    ).toBe(true);
  });

  it.each(["transparent", "opaque"] as const)(
    "rejects mask_url with background %s",
    (background) => {
      const parsed = schema.safeParse({
        model,
        input: {
          prompt: "Replace the sky",
          image_input: urls(1),
          mask_url,
          background,
        },
      });
      expect(parsed.success).toBe(false);
      expect(
        parsed.error?.issues.some(
          (i) => i.path.join(".") === "input.background"
        )
      ).toBe(true);
    }
  );

  it("rejects mask_url combined with video_url", () => {
    const parsed = schema.safeParse({
      model,
      input: {
        prompt: "Replace the sky",
        image_input: urls(1),
        mask_url,
        video_url,
      },
    });
    expect(parsed.success).toBe(false);
    expect(
      parsed.error?.issues.some((i) => i.path.join(".") === "input.mask_url")
    ).toBe(true);
  });

  it.each([
    { resolution: "16K" },
    { resolution: "8k" },
    { aspect_ratio: "2:1" },
    { background: "white" },
    { output_format: "gif" },
    { output_format: "PNG" },
    { image_input: ["not a url"] },
  ])("rejects unsupported input %j", (extra) => {
    expect(
      schema.safeParse({ model, input: { prompt: "A red apple", ...extra } })
        .success
    ).toBe(false);
  });

  it("exposes video_url, mask_url, and output_format in modelInputSchemas", () => {
    const fields = modelInputSchemas[model].fields;
    expect(fields.video_url?.type).toBe("string");
    expect(fields.mask_url?.type).toBe("string");
    expect(fields.output_format).toMatchObject({
      type: "string",
      enum: ["auto", "png", "jpeg", "jpg", "webp"],
      default: "auto",
    });
  });

  it("prices video_url, mask_url, and output_format without a surcharge", () => {
    const withVideo = computeEstimate({
      provider: "kie",
      payload: {
        model,
        input: {
          prompt: "Paint a frame",
          video_url,
          resolution: "2K",
          output_format: "webp",
        },
      },
    });
    const withMask = computeEstimate({
      provider: "kie",
      payload: {
        model,
        input: {
          prompt: "Edit the sky",
          image_input: urls(2),
          mask_url,
          resolution: "4K",
          output_format: "png",
        },
      },
    });
    expect(withVideo.usd).toBeCloseTo(0.03, 12);
    expect(withVideo.rateAsOf).toBe("2026-12-11");
    expect(withVideo.warnings).toEqual([]);
    expect(withMask.usd).toBeCloseTo(0.045, 12);
    expect(withMask.rateAsOf).toBe("2026-12-11");
    expect(withMask.warnings).toEqual([]);
  });
});
