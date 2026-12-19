import { describe, expect, it } from "vitest";
import {
  CreateTaskRequestSchema,
  MuseVideo20RequestSchema,
} from "@apicity/kie/zod";
import { CREATE_TASK_GUARDS } from "../../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../../packages/provider/kie/src/model-schemas";
import { computeEstimate } from "../../../packages/provider/cost/src/compute";
import evidence from "../../fixtures/kie-pricing-evidence/muse-video-2-0-2026-12-19.json";

// Contract: https://docs.kie.ai/market/muse/video-2-0 (read 2026-12-18 and
// 2026-12-19; the free GET /api/v1/models/muse/video-2-0/schema matches).
const model = "muse/video-2-0" as const;
const schema = MuseVideo20RequestSchema;
const image = "https://example.com/cat.jpg";
const video = "https://example.com/shot.mp4";
const audio = "https://example.com/voice.wav";
const prompt = "Use @Image1 as the first frame. The cat slowly blinks.";

const parse = (input: Record<string, unknown>) =>
  schema.safeParse({ model, input });

const estimate = (
  input: Record<string, unknown>,
  costHints?: Record<string, number>
) =>
  computeEstimate({
    provider: "kie",
    payload: { model, input },
    ...(costHints ? { costHints } : {}),
  });

describe("Muse Video 2.0 (muse/video-2-0)", () => {
  it("is the createTask guard for its model id", () => {
    expect(CREATE_TASK_GUARDS[model]).toBe(schema);
  });

  it("requires only a non-blank prompt", () => {
    expect(parse({}).success).toBe(false);
    expect(parse({ prompt: "" }).success).toBe(false);
    expect(parse({ prompt: "   " }).success).toBe(false);
    expect(parse({ prompt: "A trucker slams his plate down." }).success).toBe(
      true
    );
  });

  it("bounds the prompt at 32,000 characters", () => {
    expect(parse({ prompt: "x".repeat(32000) }).success).toBe(true);
    expect(parse({ prompt: "x".repeat(32001) }).success).toBe(false);
  });

  it("applies the documented defaults", () => {
    expect(
      CreateTaskRequestSchema.parse({ model, input: { prompt: "A cat." } })
        .input
    ).toEqual({
      prompt: "A cat.",
      ratio: "16:9",
      resolution: "720p",
      duration: 10,
    });
  });

  it("accepts the documented example request", () => {
    expect(
      schema.safeParse({
        model,
        callBackUrl: "https://your-domain.com/api/callback",
        input: {
          prompt:
            'Night, a roadside diner. A trucker slams his plate down: "I said no onions."',
          ratio: "16:9",
          duration: 10,
          resolution: "720p",
        },
      }).success
    ).toBe(true);
  });

  it("accepts image to video: one reference image named @Image1", () => {
    expect(
      parse({ prompt, reference_images: [image], duration: 4 }).success
    ).toBe(true);
  });

  it("accepts each media item as a URL string or an object holding it", () => {
    expect(
      parse({
        prompt:
          "The person from @Image2 walks with the camera move of @Video1, speaking with the voice of @Audio1, past @Image1.",
        reference_images: [image, { image_url: image }],
        reference_videos: [{ video_url: video }],
        reference_audios: [audio, { audio_url: audio }],
      }).success
    ).toBe(true);
    expect(
      parse({ prompt: "The previous video goes on.", previous_video: video })
        .success
    ).toBe(true);
    expect(
      parse({
        prompt: "The previous video goes on.",
        previous_video: { video_url: video },
      }).success
    ).toBe(true);
  });

  it("caps the media lists at 20 images, 5 videos and 5 audios", () => {
    const tagless = "A quiet street at dusk.";
    expect(
      parse({ prompt: tagless, reference_images: Array(20).fill(image) })
        .success
    ).toBe(true);
    expect(
      parse({ prompt: tagless, reference_images: Array(21).fill(image) })
        .success
    ).toBe(false);
    expect(
      parse({ prompt: tagless, reference_videos: Array(6).fill(video) }).success
    ).toBe(false);
    expect(
      parse({ prompt: tagless, reference_audios: Array(6).fill(audio) }).success
    ).toBe(false);
  });

  it.each([
    "data:image/png;base64,AAAA",
    "ftp://example.com/cat.jpg",
    "not a url",
  ])("refuses the non-http(s) media URL %s", (url) => {
    expect(parse({ prompt, reference_images: [url] }).success).toBe(false);
    expect(
      parse({ prompt, reference_images: [{ image_url: url }] }).success
    ).toBe(false);
  });

  it("refuses a prompt tag past the end of its list", () => {
    const missing = parse({ prompt, reference_images: [] });
    expect(missing.success).toBe(false);
    expect(missing.error?.issues[0]?.message).toBe(
      "muse/video-2-0 prompt names @Image1, but reference_images has 0 items (tags count from 1 in array order)"
    );
    expect(missing.error?.issues[0]?.path).toEqual(["input", "prompt"]);

    const second = parse({
      prompt: "@Image1 waves at @Image2.",
      reference_images: [image],
    });
    expect(second.error?.issues[0]?.message).toMatch(
      /names @Image2, but reference_images has 1 item \(/
    );
    expect(
      parse({ prompt: "@Image0 waves.", reference_images: [image] }).success
    ).toBe(false);
    expect(
      parse({ prompt: "In the style of @Audio1.", reference_images: [image] })
        .success
    ).toBe(false);
  });

  it("points a @Video tag at previous_video's own wording", () => {
    const result = parse({
      prompt: "@Video1 continues.",
      previous_video: video,
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toMatch(
      /call previous_video "the previous video", not @Video1$/
    );
  });

  it("ignores lowercase look-alikes, which are not tags", () => {
    expect(parse({ prompt: "Email @image1 later." }).success).toBe(true);
  });

  it.each([
    ["images", [image], /send reference_images/],
    ["aspect_ratio", "16:9", /send ratio/],
    ["watermark", true, /no watermark field/],
  ])("refuses %s, which KIE answers with 422", (field, value, message) => {
    const result = parse({ prompt: "A cat.", [field]: value });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toMatch(message);
  });

  it.each(["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "auto"])(
    "accepts ratio %s",
    (ratio) => {
      expect(parse({ prompt: "A cat.", ratio }).success).toBe(true);
    }
  );

  it.each(["2:3", "3:2", "16:10", "AUTO"])("rejects ratio %s", (ratio) => {
    expect(parse({ prompt: "A cat.", ratio }).success).toBe(false);
  });

  it.each(["1080p", "480p", "720P"])("rejects resolution %s", (resolution) => {
    expect(parse({ prompt: "A cat.", resolution }).success).toBe(false);
  });

  it.each([-1, 4, 10, 30])("accepts duration %d", (duration) => {
    expect(parse({ prompt: "A cat.", duration }).success).toBe(true);
  });

  it.each([0, 3, 31, -2, 4.5, "10", null])(
    "rejects duration %j",
    (duration) => {
      expect(parse({ prompt: "A cat.", duration }).success).toBe(false);
    }
  );

  it("describes the same fields in modelInputSchemas", () => {
    const fields = modelInputSchemas[model].fields;
    expect(Object.keys(fields)).toEqual([
      "prompt",
      "reference_images",
      "reference_videos",
      "reference_audios",
      "previous_video",
      "ratio",
      "resolution",
      "duration",
      "nsfw_checker",
    ]);
    expect(fields.prompt).toMatchObject({
      required: true,
      minLength: 1,
      maxLength: 32000,
    });
    expect(fields.reference_images).toMatchObject({ maxItems: 20 });
    expect(fields.reference_videos).toMatchObject({ maxItems: 5 });
    expect(fields.reference_audios).toMatchObject({ maxItems: 5 });
    expect(fields.ratio).toMatchObject({
      enum: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "auto"],
      default: "16:9",
    });
    expect(fields.resolution).toMatchObject({
      enum: ["720p"],
      default: "720p",
    });
    expect(fields.duration).toMatchObject({
      minimum: -1,
      maximum: 30,
      default: 10,
    });
  });
});

describe("Muse Video 2.0 pricing", () => {
  it("holds the dated feed row and the matching pricingDesc", () => {
    expect(evidence.feed.rows).toHaveLength(1);
    expect(evidence.feed.rows[0]).toMatchObject({
      modelDescription: "Muse Video 2.0, video generation, 720p",
      creditPrice: "6",
      creditUnit: "per second",
      usdPrice: "0.03",
    });
    expect(evidence.model_price.pricingDesc).toMatch(
      /6 credits \(\$0\.03\)\/s/
    );
  });

  it("prices the 4 s image-to-video clip at 24 credits ($0.12)", () => {
    const result = estimate({ prompt, reference_images: [image], duration: 4 });
    expect(result.usd).toBeCloseTo(0.12, 12);
    expect(result.breakdown?.units).toBe(4);
    expect(result.warnings).toEqual([]);
    expect(result.rateAsOf).toBe("2026-12-19");
  });

  it("prices 30 s at $0.90, whatever the ratio", () => {
    for (const ratio of ["16:9", "21:9", "auto"]) {
      const result = estimate({ prompt: "A cat.", ratio, duration: 30 });
      expect(result.usd).toBeCloseTo(0.9, 12);
      expect(result.warnings).toEqual([]);
    }
  });

  it("charges reference media and previous_video nothing extra", () => {
    const bare = estimate({ prompt: "A cat.", duration: 8 });
    const loaded = estimate({
      prompt: "@Image1 and @Image2 move like @Video1 to @Audio1.",
      reference_images: [image, image],
      reference_videos: [video],
      reference_audios: [audio],
      previous_video: video,
      duration: 8,
    });
    expect(bare.usd).toBeCloseTo(0.24, 12);
    expect(loaded.usd).toBe(bare.usd);
  });

  it("prices an omitted duration at the documented 10 s, or the stated length", () => {
    expect(estimate({ prompt: "A cat." }).usd).toBeCloseTo(0.3, 12);
    expect(
      estimate({ prompt: "A cat." }, { durationSeconds: 12 }).usd
    ).toBeCloseTo(0.36, 12);
  });

  it("prices duration -1 only from costHints.durationSeconds", () => {
    const blind = estimate({ prompt: "A cat.", duration: -1 });
    expect(blind.usd).toBe(0);
    expect(blind.warnings).not.toEqual([]);

    const stated = estimate(
      { prompt: "A cat.", duration: -1 },
      { durationSeconds: 14 }
    );
    expect(stated.usd).toBeCloseTo(0.42, 12);
    expect(stated.warnings).toEqual([]);
  });

  it("bills the wire duration over a hint", () => {
    expect(
      estimate({ prompt: "A cat.", duration: 5 }, { durationSeconds: 20 }).usd
    ).toBeCloseTo(0.15, 12);
  });

  it("fails closed on a null duration", () => {
    const result = estimate({ prompt: "A cat.", duration: null });
    expect(result.usd).toBe(0);
    expect(result.warnings).not.toEqual([]);
  });
});
