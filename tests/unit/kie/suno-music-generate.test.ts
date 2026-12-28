import { describe, expect, it } from "vitest";
import {
  CreateTaskRequestSchema,
  SunoGenerateRequestSchema,
  SunoMusicGenerateRequestSchema,
  SunoMusicModelSchema,
} from "@apicity/kie/zod";
import { CREATE_TASK_GUARDS } from "../../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../../packages/provider/kie/src/model-schemas";
import { computeEstimate } from "../../../packages/provider/cost/src/compute";

// Contract: https://docs.kie.ai/suno-api/generate-music and
// GET /api/v1/models/ai-music-api/generate/schema (read 2026-12-28).
const model = "ai-music-api/generate" as const;
const versions = ["V6", "V6_MINI", "V6_WILD", "V6_1", "V6_1_WILD"] as const;
const schema = SunoMusicGenerateRequestSchema;

const custom = (input: Record<string, unknown>) => ({
  model,
  input: {
    custom_mode: true,
    instrumental: true,
    model: "V6",
    title: "Test",
    style: "ambient piano",
    ...input,
  },
});

const simple = (input: Record<string, unknown>) => ({
  model,
  input: {
    custom_mode: false,
    instrumental: false,
    model: "V6",
    ...input,
  },
});

const messages = (value: unknown) => {
  const result = schema.safeParse(value);
  return result.success
    ? []
    : result.error.issues.map((issue) => issue.message);
};

describe("Suno music on createTask (ai-music-api/generate)", () => {
  it("guards the id on createTask", () => {
    expect(CREATE_TASK_GUARDS[model]).toBe(schema);
  });

  it("accepts the recorded custom-mode request", () => {
    expect(messages(custom({ duration: 10 }))).toEqual([]);
  });

  it("accepts the docs' prompt-only simple-mode example", () => {
    expect(
      messages(
        simple({ prompt: "An upbeat acoustic song about a summer road trip" })
      )
    ).toEqual([]);
  });

  it.each([...versions, "V7", "V6_PRO", "V5_5"])(
    "accepts the Suno version %s",
    (version) => {
      expect(messages(custom({ model: version }))).toEqual([]);
    }
  );

  it.each(["V6_WILD", "V6_1", "V6_1_WILD"])(
    "keeps %s for a simple-mode MIDI reference",
    (version) => {
      const request = simple({
        model: version,
        midi_urls: ["https://example.com/riff.mid"],
      });
      expect(CreateTaskRequestSchema.parse(request)).toEqual(request);
    }
  );

  it.each(["v6", "V6-MINI", "V6_mini", "V6.1-WILD", "chirp-hawk", ""])(
    "rejects the version %j",
    (version) => {
      expect(schema.safeParse(custom({ model: version })).success).toBe(false);
    }
  );

  it("requires custom_mode, instrumental and model", () => {
    for (const field of ["custom_mode", "instrumental", "model"]) {
      const request = custom({});
      delete (request.input as Record<string, unknown>)[field];
      expect(schema.safeParse(request).success).toBe(false);
    }
  });

  it("requires a title in custom mode", () => {
    expect(messages(custom({ title: undefined }))).toEqual([
      "title is required when custom_mode is true",
    ]);
    expect(messages(custom({ title: "  " }))).toEqual([
      "title is required when custom_mode is true",
    ]);
  });

  it("caps title at 80, style at 1000 and lyrics at 5000 characters", () => {
    expect(messages(custom({ title: "t".repeat(80) }))).toEqual([]);
    expect(schema.safeParse(custom({ title: "t".repeat(81) })).success).toBe(
      false
    );
    expect(messages(custom({ style: "s".repeat(1000) }))).toEqual([]);
    expect(schema.safeParse(custom({ style: "s".repeat(1001) })).success).toBe(
      false
    );
    expect(
      messages(custom({ instrumental: false, lyrics: "l".repeat(5000) }))
    ).toEqual([]);
    expect(
      schema.safeParse(
        custom({ instrumental: false, lyrics: "l".repeat(5001) })
      ).success
    ).toBe(false);
  });

  it("needs style, lyrics or negative_tags in custom mode", () => {
    expect(messages(custom({ style: undefined }))).toEqual([
      "custom_mode needs at least one of style, lyrics or negative_tags",
    ]);
    expect(
      messages(custom({ style: undefined, negative_tags: "Heavy Metal" }))
    ).toEqual([]);
    expect(
      messages(
        custom({ style: undefined, instrumental: false, lyrics: "[Verse] la" })
      )
    ).toEqual([]);
  });

  it("rejects reference URLs in custom mode", () => {
    expect(
      messages(custom({ image_urls: ["https://example.com/cover.png"] }))
    ).toEqual(["image_urls is only valid when custom_mode is false"]);
  });

  it("rejects audio_weight with instrumental", () => {
    expect(messages(custom({ audio_weight: 0.5 }))).toEqual([
      "audio_weight is not supported when instrumental is true",
    ]);
    expect(
      messages(custom({ instrumental: false, audio_weight: 0.5 }))
    ).toEqual([]);
  });

  it("bounds duration to 10-360 seconds", () => {
    expect(messages(custom({ duration: 360 }))).toEqual([]);
    expect(schema.safeParse(custom({ duration: 9 })).success).toBe(false);
    expect(schema.safeParse(custom({ duration: 361 })).success).toBe(false);
  });

  it("takes weights in hundredths and variety as an integer 0-4", () => {
    expect(
      messages(
        custom({
          style_weight: 0.65,
          weirdness_constraint: 0.07,
          variety: 4,
          vocal_gender: "f",
          persona_id: "persona_123",
          persona_model: "style_persona",
        })
      )
    ).toEqual([]);
    expect(schema.safeParse(custom({ style_weight: 0.655 })).success).toBe(
      false
    );
    expect(schema.safeParse(custom({ style_weight: 1.01 })).success).toBe(
      false
    );
    expect(schema.safeParse(custom({ variety: 1.5 })).success).toBe(false);
    expect(schema.safeParse(custom({ variety: 5 })).success).toBe(false);
  });

  it.each([
    "duration",
    "vocal_gender",
    "style_weight",
    "weirdness_constraint",
    "audio_weight",
    "variety",
    "max_mode",
  ])("rejects the custom-only %s in simple mode", (field) => {
    const value =
      field === "vocal_gender"
        ? "m"
        : field === "duration"
          ? 30
          : field === "max_mode"
            ? true
            : 1;
    expect(messages(simple({ style: "Jazz", [field]: value }))).toEqual([
      `${field} is only valid when custom_mode is true`,
    ]);
  });

  it("needs a prompt, style, lyrics or reference in simple mode", () => {
    expect(messages(simple({}))).toEqual([
      "custom_mode false needs a prompt, style, lyrics or a reference URL",
    ]);
    expect(messages(simple({ style: "Jazz" }))).toEqual([]);
    expect(
      messages(simple({ midi_urls: ["https://example.com/riff.mid"] }))
    ).toEqual([]);
  });

  it("caps the simple-mode prompt at 3000 characters", () => {
    expect(messages(simple({ prompt: "p".repeat(3000) }))).toEqual([]);
    expect(messages(simple({ prompt: "p".repeat(3001) }))).toEqual([
      "prompt is limited to 3000 characters when custom_mode is false",
    ]);
    expect(
      messages(custom({ instrumental: false, prompt: "p".repeat(5000) }))
    ).toEqual([]);
  });

  it("caps each reference list and the attachment total at 10", () => {
    const urls = (count: number, ext: string) =>
      Array.from(
        { length: count },
        (_, index) => `https://example.com/ref-${index}.${ext}`
      );
    expect(
      schema.safeParse(simple({ image_urls: urls(6, "png") })).success
    ).toBe(false);
    expect(
      schema.safeParse(simple({ video_urls: urls(2, "mp4") })).success
    ).toBe(false);
    expect(
      schema.safeParse(simple({ midi_urls: urls(2, "mid") })).success
    ).toBe(false);
    expect(
      messages(
        simple({
          style: "Jazz",
          image_urls: urls(5, "png"),
          audio_urls: urls(4, "mp3"),
        })
      )
    ).toEqual([]);
    expect(
      messages(
        simple({
          style: "Jazz",
          lyrics: "[Verse] la",
          image_urls: urls(5, "png"),
          audio_urls: urls(4, "mp3"),
        })
      )
    ).toEqual([
      "style, lyrics and reference URLs together are limited to 10 attachments",
    ]);
  });

  it("routes through CreateTaskRequestSchema without defaults", () => {
    const request = custom({ duration: 10 });
    expect(CreateTaskRequestSchema.parse(request)).toEqual(request);
  });

  it("leaves the legacy /api/v1/generate schema unchanged", () => {
    expect(SunoGenerateRequestSchema.shape.customMode).toBeDefined();
    expect(
      SunoGenerateRequestSchema.safeParse({
        prompt: "A calm piano piece",
        model: "V5_5",
        instrumental: true,
        customMode: false,
        callBackUrl: "https://example.com/callback",
      }).success
    ).toBe(true);
  });

  it("describes the input in modelInputSchemas", () => {
    const fields = modelInputSchemas[model].fields;
    expect(modelInputSchemas[model].type).toBe("audio");
    expect(SunoMusicModelSchema.options).toEqual(versions);
    expect(fields.model).toMatchObject({
      required: true,
      enum: versions,
    });
    expect(fields.midi_urls?.description).toMatch(/\bV6_1\b/);
    for (const field of [
      "model",
      "midi_urls",
      "persona_model",
      "duration",
      "max_mode",
    ]) {
      expect(fields[field]?.description).toContain("V6_1_WILD");
    }
    expect(fields.style?.maxLength).toBe(1000);
    expect(fields.lyrics?.maxLength).toBe(5000);
    expect(fields.title?.maxLength).toBe(80);
    expect(fields.custom_mode?.required).toBe(true);
    expect(fields.instrumental?.required).toBe(true);
    expect(fields.duration).toMatchObject({ minimum: 10, maximum: 360 });
    expect(fields.max_mode).toMatchObject({ type: "boolean" });
  });

  it("accepts max_mode in custom mode", () => {
    expect(messages(custom({ max_mode: true }))).toEqual([]);
  });

  it.each(versions)(
    "prices a %s request at 0.06 USD, and Max Mode at 0.12",
    (version) => {
      const estimate = computeEstimate({
        provider: "kie",
        payload: custom({ model: version, duration: 360 }),
      });
      expect(estimate.usd).toBeCloseTo(0.06, 12);
      expect(estimate.rateAsOf).toBe("2026-12-14");
      expect(estimate.warnings).toEqual([]);
      const max = computeEstimate({
        provider: "kie",
        payload: custom({ model: version, max_mode: true }),
      });
      expect(max.usd).toBeCloseTo(0.12, 12);
      expect(max.rateAsOf).toBe("2026-12-14");
      expect(max.warnings).toEqual([]);
    }
  );
});
