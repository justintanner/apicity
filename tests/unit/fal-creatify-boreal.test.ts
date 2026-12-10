import { describe, expect, it } from "vitest";
import { type FalCreatifyBorealRequest } from "@apicity/fal";
import { FalCreatifyBorealRequestSchema as schema } from "@apicity/fal/zod";
const payload = {
  prompt: "A red panda waves once, then holds still.",
  duration: 1,
} satisfies FalCreatifyBorealRequest;
// Live OpenAPI 2026-10-16: 4de9559a3f93d1c11c0756430d5359a3f78579361451e79bc25d5316304f4020.
describe("Creatify Boreal", () => {
  it("requires prompt and preserves upstream defaults and optional nullable URLs", () => {
    expect(schema.parse({ prompt: "x" })).toEqual({
      prompt: "x",
      negative_prompt: "",
      resolution: "720p",
      aspect_ratio: "auto",
      duration: 10,
      manifest_disclosure: false,
      enable_safety_checker: true,
    });
    expect(schema.safeParse({}).success).toBe(false);
    expect(
      schema.parse({ ...payload, image_url: null, audio_url: null })
    ).toMatchObject({ image_url: null, audio_url: null });
    expect(
      schema.safeParse({ ...payload, image_url: "", audio_url: "" }).success
    ).toBe(true);
    expect(schema.safeParse({ ...payload, unknown: true }).success).toBe(true);
    expect(Object.keys(schema.shape).sort()).toEqual([
      "aspect_ratio",
      "audio_url",
      "duration",
      "enable_safety_checker",
      "image_url",
      "manifest_disclosure",
      "negative_prompt",
      "prompt",
      "resolution",
    ]);
  });
  it.each(["x", "x".repeat(5000)])("accepts prompt boundaries", (prompt) => {
    expect(schema.safeParse({ prompt }).success).toBe(true);
  });
  it.each(["", "x".repeat(5001), null, 3])(
    "rejects invalid prompt",
    (prompt) => {
      expect(schema.safeParse({ prompt }).success).toBe(false);
    }
  );
  it.each([1, 1.5, 10, 20])("accepts duration %s", (duration) => {
    expect(schema.safeParse({ ...payload, duration }).success).toBe(true);
  });
  it.each([0.99, 20.01, null, "1"])("rejects duration %s", (duration) => {
    expect(schema.safeParse({ ...payload, duration }).success).toBe(false);
  });
  it.each(["720p", "1080p", "2k"])("accepts resolution %s", (resolution) => {
    expect(schema.safeParse({ ...payload, resolution }).success).toBe(true);
  });
  it.each(["auto", "16:9", "9:16", "1:1", "4:3", "3:4"])(
    "accepts ratio %s",
    (aspect_ratio) => {
      expect(schema.safeParse({ ...payload, aspect_ratio }).success).toBe(true);
    }
  );
  it("rejects invalid optional field types and enum values", () => {
    for (const extra of [
      { resolution: "4k" },
      { aspect_ratio: "2:1" },
      { image_url: 3 },
      { audio_url: false },
      { negative_prompt: null },
      { manifest_disclosure: "false" },
      { enable_safety_checker: null },
    ])
      expect(schema.safeParse({ ...payload, ...extra }).success).toBe(false);
    expect(
      schema.safeParse({
        ...payload,
        negative_prompt: "",
        manifest_disclosure: true,
        enable_safety_checker: false,
      }).success
    ).toBe(true);
  });
});
