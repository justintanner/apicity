import { describe, expect, it } from "vitest";
import {
  CreateTaskRequestSchema,
  NanoBanana21RequestSchema,
} from "@apicity/kie/zod";

const model = "nano-banana-2-1" as const;
const schema = NanoBanana21RequestSchema;

describe("Nano Banana 2.1", () => {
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

  it("applies the documented defaults and drops unknown fields", () => {
    const parsed = CreateTaskRequestSchema.parse({
      model,
      input: { prompt: "A red apple on a white table", google_search: true },
    });
    expect(parsed.input).toEqual({
      prompt: "A red apple on a white table",
      aspect_ratio: "auto",
      resolution: "1K",
      output_format: "jpg",
    });
  });

  it("accepts ten reference images and rejects eleven", () => {
    const urls = (count: number) =>
      Array.from(
        { length: count },
        (_, index) => `https://example.com/reference-${index}.png`
      );
    expect(
      schema.safeParse({
        model,
        input: {
          prompt: "A product variation",
          image_input: urls(10),
          aspect_ratio: "8:1",
          resolution: "4K",
          output_format: "png",
        },
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        model,
        input: { prompt: "A product variation", image_input: urls(11) },
      }).success
    ).toBe(false);
  });

  it.each([
    { resolution: "8K" },
    { output_format: "jpeg" },
    { aspect_ratio: "square" },
  ])("rejects unsupported input %j", (extra) => {
    expect(
      schema.safeParse({ model, input: { prompt: "A red apple", ...extra } })
        .success
    ).toBe(false);
  });
});
