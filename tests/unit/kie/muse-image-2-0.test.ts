import { describe, expect, it } from "vitest";
import { computeEstimate, PRICING } from "@apicity/cost";
import {
  CreateTaskRequestSchema,
  KieMediaModelSchema,
  MuseImage20RequestSchema,
} from "@apicity/kie/zod";
import { CREATE_TASK_GUARDS } from "../../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../../packages/provider/kie/src/model-schemas";

const model = "muse/image-2-0";
const prompt = "Draw a folding screen.";
const image = "https://example.com/screen.webp";
const parse = (input: Record<string, unknown>) =>
  MuseImage20RequestSchema.safeParse({ model, input });

describe("Muse Image 2.0", () => {
  it("guards the listed id without admitting aliases", () => {
    expect(CREATE_TASK_GUARDS[model]).toBe(MuseImage20RequestSchema);
    expect(KieMediaModelSchema.safeParse(model).success).toBe(true);
    for (const id of [
      "muse/image-2-0-bogus",
      "muse/image-3-0",
      "muse/image-2",
    ]) {
      expect(KieMediaModelSchema.safeParse(id).success).toBe(false);
    }
  });

  it("requires only a nonblank prompt for generation", () => {
    expect(
      CreateTaskRequestSchema.parse({ model, input: { prompt } }).input
    ).toEqual({
      prompt,
      aspect_ratio: "auto",
      resolution: "1K",
      output_format: "webp",
    });
    expect(parse({}).success).toBe(false);
    expect(parse({ prompt: "a" }).success).toBe(true);
    expect(parse({ prompt: "a".repeat(32000) }).success).toBe(true);
    expect(parse({ prompt: "a".repeat(32001) }).success).toBe(false);
    expect(parse({ prompt: "   " }).success).toBe(false);
    expect(parse({ prompt: "" }).success).toBe(false);
  });

  it("accepts a single edit or a composite of up to ten images", () => {
    expect(parse({ prompt: "Repaint it.", images: [image] }).success).toBe(
      true
    );
    expect(
      parse({
        prompt: "Put @Image1 behind @Image10.",
        images: Array(10).fill(image),
        aspect_ratio: "1:4",
        resolution: "2K",
        output_format: "png",
      }).success
    ).toBe(true);
    expect(
      parse({ prompt: "Print @image1.", output_format: "jpeg" }).success
    ).toBe(true);
  });

  it("checks each case-sensitive tag against its one-based position", () => {
    for (const text of ["@Image0", "@Image1 and @Image2", "@Image11"]) {
      const result = parse({ prompt: text, images: [image] });
      expect(result.error?.issues[0]).toMatchObject({
        path: ["input", "prompt"],
        message: expect.stringContaining("images has 1 item"),
      });
    }
    expect(parse({ prompt: "Retouch @Image1." }).success).toBe(false);
  });

  it.each(
    [
      [],
      Array(11).fill(image),
      ["data:image/png;base64,AAAA"],
      ["ftp://example.com/file.png"],
      ["relative.jpg"],
      [{ image_url: image }],
    ].map((images) => ({ images }))
  )("rejects invalid images (case %#)", ({ images }) => {
    expect(parse({ prompt, images }).success).toBe(false);
  });

  it.each([
    ["aspect_ratio", ""],
    ["aspect_ratio", "8:1"],
    ["resolution", ""],
    ["resolution", "4K"],
    ["output_format", ""],
    ["output_format", "jpg"],
    ["model", model],
    ["n", 2],
    ["reference_images", [image]],
  ])("rejects unsupported %s (case %#)", (field, value) => {
    expect(parse({ prompt, [field]: value }).success).toBe(false);
  });

  it.each([
    ["512x512", true],
    ["497x497", true],
    ["496x512", false],
    ["2560x1800", false],
    ["2400x1920", true],
    ["2401x1920", false],
    ["1024x256", true],
    ["256x1024", true],
    ["1025x256", false],
    ["256x1025", false],
    ["256x1023", true],
    ["0x1024", false],
    ["512X512", false],
    ["512.5x512", false],
    ["512 x 512", false],
    ["", false],
    [512, false],
  ])("checks exact dimensions %s and rounded pixel count", (image_size, ok) => {
    expect(parse({ prompt, image_size }).success).toBe(ok);
  });

  it("preserves exact size even when other size controls are present", () => {
    const input = {
      prompt,
      image_size: "1280x720",
      aspect_ratio: "4:1",
      resolution: "2K",
    };
    expect(parse(input).data?.input).toMatchObject(input);
  });

  it("describes the request fields, bounds and presets", () => {
    const { type, fields } = modelInputSchemas[model];
    expect(type).toBe("image");
    expect(Object.keys(fields)).toEqual(
      Object.keys(MuseImage20RequestSchema.shape.input.shape)
    );
    expect(Object.keys(fields).filter((key) => fields[key].required)).toEqual([
      "prompt",
    ]);
    expect(fields.prompt).toMatchObject({ minLength: 1, maxLength: 32000 });
    expect(fields.images).toMatchObject({ minItems: 1, maxItems: 10 });
    expect(fields.aspect_ratio.enum).toEqual([
      "auto",
      "1:1",
      "2:3",
      "3:2",
      "3:4",
      "4:3",
      "4:5",
      "5:4",
      "9:16",
      "16:9",
      "21:9",
      "1:4",
      "4:1",
    ]);
    expect(fields.resolution.enum).toEqual(["1K", "2K"]);
    expect(fields.output_format.enum).toEqual(["webp", "png", "jpeg"]);
  });

  it("prices a single output at one credit for all sizes and reference counts", () => {
    expect(PRICING.kie[model].source).toEqual({
      url: "https://kie.ai/muse-image-2?model=muse%2Fimage-2-0",
      asOf: "2026-12-28",
    });
    for (const extra of [
      {},
      { aspect_ratio: "9:16", resolution: "1K" },
      { aspect_ratio: "1:1", resolution: "2K", images: [image] },
      { image_size: "1280x720", images: [image, image] },
    ]) {
      const estimate = computeEstimate({
        provider: "kie",
        payload: { model, input: { prompt, ...extra } },
      });
      expect(estimate.warnings).toEqual([]);
      expect(estimate.usd).toBe(0.005);
    }
  });
});
