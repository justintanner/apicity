import { describe, expect, it } from "vitest";
import { type FalMurekaApiGenerateInstrumentalRequest } from "@apicity/fal";
import { FalMurekaApiGenerateInstrumentalRequestSchema as schema } from "@apicity/fal/zod";
// The recorded call. Prompt reused from
// tests/integration/elevenlabs-music.test.ts; mureka-7.6 is the cheapest
// documented model.
const recorded = {
  model: "mureka-7.6",
  prompt: "calm lo-fi piano loop",
} satisfies FalMurekaApiGenerateInstrumentalRequest;
const accepts = (body: Record<string, unknown>) =>
  schema.safeParse({ ...recorded, ...body }).success;

describe("Mureka instrumental generation", () => {
  it("mirrors the live input fields and fills only the model default", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "model",
      "prompt",
      "instrumental_id",
    ]);
    expect(schema.parse(recorded)).toEqual(recorded);
    expect(schema.parse({ prompt: "calm lo-fi piano loop" })).toEqual({
      model: "mureka-9.5",
      prompt: "calm lo-fi piano loop",
    });
    expect(schema.parse({ instrumental_id: "abc" })).toEqual({
      model: "mureka-9.5",
      instrumental_id: "abc",
    });
    // additionalProperties is not false: fal's validator reported no error
    // for an unknown field, nor for a string enable_safety_checker, which it
    // no longer declares (2026-10-15).
    expect(accepts({ unknown_field: 1 })).toBe(true);
    expect(accepts({ enable_safety_checker: "maybe" })).toBe(true);
  });

  it.each(["mureka-7.6", "mureka-8", "mureka-9", "mureka-9.5"])(
    "accepts the listed model %s",
    (model) => {
      expect(accepts({ model })).toBe(true);
    }
  );

  it("stays open to versioned Mureka ids without accepting typos", () => {
    // fal's own validator is closed (it refused mureka-6 with a 422 on
    // 2026-10-15); the schema stays open to Mureka's id grammar per
    // CLAUDE.md, so a model fal ships later needs no release here.
    for (const model of ["mureka-10", "mureka-9.6", "mureka-o1"]) {
      expect(accepts({ model }), model).toBe(true);
    }
    for (const model of [
      "mureka",
      "mureka-",
      "Mureka-9",
      "mureka-9.5.1",
      "mureka-9-turbo",
      "murek-9",
      "",
      null,
      9.5,
    ]) {
      expect(accepts({ model }), String(model)).toBe(false);
    }
  });

  it("bounds prompt to 1 to 1024 characters", () => {
    // fal's validator: "" string_too_short, 1025 characters string_too_long,
    // 1024 characters and a blank prompt accepted (2026-10-15).
    expect(accepts({ prompt: "a" })).toBe(true);
    expect(accepts({ prompt: "a".repeat(1024) })).toBe(true);
    expect(accepts({ prompt: "   " })).toBe(true);
    expect(accepts({ prompt: "" })).toBe(false);
    expect(accepts({ prompt: "a".repeat(1025) })).toBe(false);
    expect(accepts({ prompt: 1 })).toBe(false);
  });

  it("takes a nonempty instrumental_id, and null for the unused field", () => {
    // fal's validator: "" string_too_short, null accepted (2026-10-15).
    expect(schema.safeParse({ instrumental_id: "abc" }).success).toBe(true);
    expect(
      schema.safeParse({ instrumental_id: "abc", prompt: null }).success
    ).toBe(true);
    expect(accepts({ prompt: "x", instrumental_id: null })).toBe(true);
    expect(schema.safeParse({ instrumental_id: "" }).success).toBe(false);
    expect(schema.safeParse({ instrumental_id: 1 }).success).toBe(false);
  });

  it("requires exactly one of prompt or instrumental_id", () => {
    // Restated from both field descriptions. fal's field validator reported
    // no error for either case (2026-10-15), so upstream checks it after the
    // field rules.
    const issues = (body: Record<string, unknown>) =>
      schema
        .safeParse(body)
        .error?.issues.map((issue) => [issue.path, issue.message]);
    const rule = [
      ["prompt"],
      "Provide exactly one of prompt or instrumental_id.",
    ];
    expect(issues({ model: "mureka-7.6" })).toEqual([rule]);
    expect(issues({ prompt: null, instrumental_id: null })).toEqual([rule]);
    expect(issues({ ...recorded, instrumental_id: "abc" })).toEqual([rule]);
  });
});
