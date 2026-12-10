import { describe, expect, it } from "vitest";
import { Kling40ImageRequestSchema } from "../../packages/provider/kie/src/zod";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";

// Kling 4.0 Image, from https://docs.kie.ai/market/kling-4-0/image as read on
// 2026-11-19 (ac-i4vebc).
const model = "kling-4-0/image";
const IMAGE = "https://example.com/a.png";
const element = (name: string) => ({
  name,
  image_urls: ["https://example.com/front.jpg", "https://example.com/side.jpg"],
});

const parse = (input: Record<string, unknown>) =>
  Kling40ImageRequestSchema.safeParse({ model, input });

const messages = (input: Record<string, unknown>) => {
  const result = parse(input);
  return result.success ? [] : result.error.issues.map((i) => i.message);
};

describe("Kling 4.0 Image request schema", () => {
  it.each(["1k", "2K", "1080p"])("rejects resolution %s", (resolution) => {
    expect(parse({ prompt: "x", resolution }).success).toBe(false);
  });

  it("takes count 1-9 in the default mode", () => {
    expect(messages({ prompt: "x", count: 1 })).toEqual([]);
    expect(messages({ prompt: "x", count: 9 })).toEqual([]);
    expect(messages({ prompt: "x", count: 10 })).toEqual([
      "default mode takes a count of 1-9",
    ]);
    for (const count of [0, 1.5, "2"]) {
      expect(parse({ prompt: "x", count }).success, String(count)).toBe(false);
    }
  });

  it("requires count 2-10 in series mode", () => {
    expect(messages({ prompt: "x", mode: "series" })).toEqual([
      "series mode requires count (2-10)",
    ]);
    expect(messages({ prompt: "x", mode: "series", count: 1 })).toEqual([
      "series mode takes a count of 2-10",
    ]);
    expect(messages({ prompt: "x", mode: "series", count: 2 })).toEqual([]);
    expect(messages({ prompt: "x", mode: "series", count: 10 })).toEqual([]);
    expect(parse({ prompt: "x", mode: "series", count: 11 }).success).toBe(
      false
    );
  });

  it("holds image_urls and elements to 10 together", () => {
    expect(
      messages({
        prompt: "x",
        image_urls: Array.from({ length: 10 }, () => IMAGE),
      })
    ).toEqual([]);
    expect(
      messages({
        prompt: "x",
        image_urls: Array.from({ length: 6 }, () => IMAGE),
        elements: ["A", "B", "C", "D", "E"].map(element),
      })
    ).toEqual(["image_urls and elements together cannot exceed 10"]);
    expect(
      parse({
        prompt: "x",
        image_urls: Array.from({ length: 11 }, () => IMAGE),
      }).success
    ).toBe(false);
  });

  it("refuses reserved and repeated element names", () => {
    expect(
      messages({
        prompt: "x",
        elements: [element("image_1"), element("Object_2"), element("Hero")],
      })
    ).toEqual([
      "image_1 is a reserved element name",
      "Object_2 is a reserved element name",
    ]);
    expect(
      messages({ prompt: "x", elements: [element("Hero"), element("hero")] })
    ).toEqual(["hero repeats a name in elements (case-insensitive)"]);
    // video_N is reserved on the Kling 4.0 video models, not here.
    expect(messages({ prompt: "x", elements: [element("video_1")] })).toEqual(
      []
    );
  });

  it("describes the same fields it parses", () => {
    const descriptor = modelInputSchemas[model];
    expect(descriptor.type).toBe("image");
    expect(Object.keys(descriptor.fields).sort()).toEqual(
      Object.keys(Kling40ImageRequestSchema.shape.input.shape).sort()
    );
    expect(descriptor.fields.prompt).toMatchObject({
      required: true,
      maxLength: 20000,
    });
    expect(descriptor.fields.resolution.enum).toEqual(["2k", "4k", "8k"]);
    expect(descriptor.fields.count).toMatchObject({
      type: "integer",
      minimum: 1,
      maximum: 10,
    });
    expect(descriptor.fields.count).not.toHaveProperty("default");
  });
});
