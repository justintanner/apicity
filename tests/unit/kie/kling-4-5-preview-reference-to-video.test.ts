import { describe, expect, it } from "vitest";
import { computeEstimate, PRICING } from "@apicity/cost";
import {
  CreateTaskRequestSchema,
  Kling45PreviewReferenceToVideoRequestSchema,
} from "@apicity/kie/zod";
import { CREATE_TASK_GUARDS } from "../../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../../packages/provider/kie/src/model-schemas";

// Contract: https://docs.kie.ai/market/kling/v4-5-preview-reference-to-video
// (read 2026-12-27; the free
// GET /api/v1/models/kling-4.5-preview/reference-to-video/schema matches).
const model = "kling-4.5-preview/reference-to-video" as const;
const schema = Kling45PreviewReferenceToVideoRequestSchema;
const image1 = "https://example.com/still.jpg";
const image2 = "https://example.com/face.jpg";
const image3 = "https://example.com/street.jpg";
const CREDIT = 0.005;

const accepts = (input: Record<string, unknown>) =>
  schema.safeParse({ model, input }).success;
const issues = (input: Record<string, unknown>) =>
  (schema.safeParse({ model, input }).error?.issues ?? []).map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
const estimate = (input: Record<string, unknown>, durationSeconds?: number) =>
  computeEstimate({
    provider: "kie",
    payload: { model, input },
    ...(durationSeconds === undefined
      ? {}
      : { costHints: { durationSeconds } }),
  });

describe("Kling 4.5 Preview reference-to-video schema", () => {
  it("is the createTask guard for its model id", () => {
    expect(CREATE_TASK_GUARDS[model]).toBe(schema);
  });

  it("requires both prompt and image_urls", () => {
    expect(
      accepts({ prompt: "The scene in @image_1.", image_urls: [image1] })
    ).toBe(true);
    expect(accepts({})).toBe(false);
    expect(accepts({ prompt: "No images." })).toBe(false);
    expect(accepts({ image_urls: [image1] })).toBe(false);
    expect(accepts({ prompt: "", image_urls: [image1] })).toBe(false);
    expect(accepts({ prompt: "Empty list.", image_urls: [] })).toBe(false);
  });

  // A resolution default here would turn a plain draft into the refused 1080p
  // draft and would hide KIE's draft-dependent default.
  it("leaves KIE's resolution and duration defaults to KIE", () => {
    expect(
      CreateTaskRequestSchema.parse({
        model,
        input: { prompt: "The man in @image_1 waves.", image_urls: [image1] },
      }).input
    ).toEqual({
      prompt: "The man in @image_1 waves.",
      image_urls: [image1],
      aspect_ratio: "16:9",
      draft: false,
    });
  });

  it("accepts the documented example request", () => {
    expect(
      schema.safeParse({
        model,
        callBackUrl: "https://your-domain.com/api/callback",
        input: {
          prompt:
            "The cat from @image_1 sits on the hood of the car from @image_2, parked on the neon-lit street from @image_3.",
          image_urls: [image1, image2, image3],
          aspect_ratio: "16:9",
          resolution: "1080p",
          duration: 5,
        },
      }).success
    ).toBe(true);
  });

  it("bounds image_urls to 1-9 public http(s) URLs", () => {
    const nine = Array.from(
      { length: 9 },
      (_, i) => `https://example.com/${i + 1}.jpg`
    );
    expect(accepts({ prompt: "Using @image_9.", image_urls: nine })).toBe(true);
    expect(
      accepts({
        prompt: "Too many images.",
        image_urls: [...nine, "https://example.com/10.jpg"],
      })
    ).toBe(false);
    for (const url of ["still.jpg", "data:image/png;base64,AAAA", ""]) {
      expect(accepts({ prompt: "Bad url.", image_urls: [url] })).toBe(false);
    }
  });

  it("bounds prompt to a flat 20,000 characters", () => {
    expect(accepts({ prompt: "a".repeat(20000), image_urls: [image1] })).toBe(
      true
    );
    expect(accepts({ prompt: "a".repeat(20001), image_urls: [image1] })).toBe(
      false
    );
  });

  it("accepts the six fixed aspect ratios and refuses auto", () => {
    for (const aspect_ratio of ["16:9", "9:16", "1:1", "21:9", "4:3", "3:4"]) {
      expect(
        accepts({ prompt: "Clip.", image_urls: [image1], aspect_ratio })
      ).toBe(true);
    }
    expect(
      accepts({ prompt: "Clip.", image_urls: [image1], aspect_ratio: "auto" })
    ).toBe(false);
  });

  it("rejects @image_N tags past the end of image_urls (and @image_0)", () => {
    expect(
      issues({ prompt: "The man in @image_2 waves.", image_urls: [image1] })
    ).toEqual([
      {
        path: "input.prompt",
        message: expect.stringMatching(/@image_2.*past image_urls/),
      },
    ]);
    expect(
      issues({
        prompt: "Using @image_0 and @image_10.",
        image_urls: [image1, image2],
      })
    ).toEqual([
      {
        path: "input.prompt",
        message: expect.stringMatching(/@image_0.*past image_urls/),
      },
      {
        path: "input.prompt",
        message: expect.stringMatching(/@image_10.*past image_urls/),
      },
    ]);
    // Leading zero is not a valid @image_1..@image_N tag.
    expect(
      accepts({ prompt: "Look at @image_01.", image_urls: [image1] })
    ).toBe(false);
  });

  it("treats @image1 and @image 1 as plain text (underscore required)", () => {
    expect(
      accepts({
        prompt: "Plain text @image9 and @image 9 without underscore.",
        image_urls: [image1],
      })
    ).toBe(true);
    // In draft mode, @image1 does NOT satisfy the @image_1 mention requirement.
    expect(
      issues({
        prompt: "Plain text @image1 only.",
        image_urls: [image1],
        draft: true,
      })
    ).toEqual([
      {
        path: "input.prompt",
        message: expect.stringMatching(/must mention @image_1/),
      },
    ]);
  });

  it("refuses a 1080p draft and requires every image to be named in draft mode", () => {
    expect(
      accepts({
        prompt: "The man in @image_1 waves.",
        image_urls: [image1],
        draft: true,
      })
    ).toBe(true);
    expect(
      accepts({
        prompt: "The man in @image_1 and @image_2 waves.",
        image_urls: [image1, image2],
        draft: true,
        resolution: "480p",
      })
    ).toBe(true);
    expect(
      accepts({
        prompt: "No tags needed when draft is false.",
        image_urls: [image1, image2],
        draft: false,
        resolution: "1080p",
      })
    ).toBe(true);
    expect(
      issues({
        prompt: "The man in @image_1 waves.",
        image_urls: [image1],
        draft: true,
        resolution: "1080p",
      })
    ).toEqual([
      {
        path: "input.resolution",
        message: expect.stringMatching(/draft true makes a 480p draft/),
      },
    ]);
    expect(
      issues({
        prompt: "No image tags at all.",
        image_urls: [image1],
        draft: true,
      })
    ).toEqual([
      {
        path: "input.prompt",
        message: expect.stringMatching(/must mention @image_1/),
      },
    ]);
    expect(
      issues({
        prompt: "Only mentions @image_1.",
        image_urls: [image1, image2],
        draft: true,
      })
    ).toEqual([
      {
        path: "input.prompt",
        message: expect.stringMatching(/must mention @image_2/),
      },
    ]);
  });

  it.each(["480P", "720p", "4k"])("rejects resolution %s", (resolution) => {
    expect(accepts({ prompt: "Clip.", image_urls: [image1], resolution })).toBe(
      false
    );
  });

  it.each([3, 45])("accepts a %d s duration", (duration) => {
    expect(accepts({ prompt: "Clip.", image_urls: [image1], duration })).toBe(
      true
    );
  });

  it.each([2, 46, 5.5, -1, "10", null])("rejects duration %j", (duration) => {
    expect(accepts({ prompt: "Clip.", image_urls: [image1], duration })).toBe(
      false
    );
  });

  it("refuses fields the model does not have", () => {
    for (const field of [
      { first_frame_url: image1 },
      { last_frame_url: image1 },
      { sound: true },
      { video_urls: ["https://example.com/clip.mp4"] },
    ]) {
      expect(accepts({ prompt: "Clip.", image_urls: [image1], ...field })).toBe(
        false
      );
    }
  });

  it("describes the same fields in modelInputSchemas", () => {
    const { type, fields } = modelInputSchemas[model];
    expect(type).toBe("video");
    expect(Object.keys(fields)).toEqual(Object.keys(schema.shape.input.shape));
    expect(fields.prompt.required).toBe(true);
    expect(fields.image_urls.required).toBe(true);
    for (const name of ["aspect_ratio", "resolution", "duration"]) {
      expect(fields[name].required).toBeUndefined();
    }
    expect(fields.aspect_ratio).toMatchObject({
      enum: ["16:9", "9:16", "1:1", "21:9", "4:3", "3:4"],
      default: "16:9",
    });
    expect(fields.resolution).toMatchObject({ enum: ["480p", "1080p"] });
    expect(fields.resolution.default).toBeUndefined();
    expect(fields.duration).toMatchObject({ minimum: 3, maximum: 45 });
    expect(fields.duration.default).toBeUndefined();
    expect(fields.draft).toMatchObject({ type: "boolean", default: false });
  });
});

describe("Kling 4.5 Preview reference-to-video pricing", () => {
  it("cites the feed anchor", () => {
    expect(PRICING.kie[model].source).toEqual({
      url: "https://kie.ai/kling-4-5?model=kling-4.5-preview%2Freference-to-video",
      asOf: "2026-12-27",
    });
  });

  it("prices the recorded 3 s 480p clip at 35.4 credits", () => {
    const result = estimate({
      prompt: "The man in @image_1 and @image_2 waves.",
      image_urls: [image1, image2],
      aspect_ratio: "9:16",
      resolution: "480p",
      duration: 3,
    });
    expect(result.usd).toBeCloseTo(35.4 * CREDIT, 12);
    expect(result.breakdown).toMatchObject({ units: 3, unit: "seconds" });
    expect(result.warnings).toEqual([]);
  });

  it.each([
    ["1080p", { resolution: "1080p" }, 44.2],
    ["1080p when resolution is omitted", {}, 44.2],
    ["480p for a draft with no resolution", { draft: true }, 11.8],
    ["480p for a 480p draft", { draft: true, resolution: "480p" }, 11.8],
  ])("prices a second at %s", (_name, input, credits) => {
    const result = estimate({
      prompt: "The man in @image_1 waves.",
      image_urls: [image1],
      duration: 10,
      ...input,
    });
    expect(result.usd).toBeCloseTo(10 * credits * CREDIT, 12);
    expect(result.warnings).toEqual([]);
  });

  it("adds nothing for extra reference images", () => {
    const one = estimate({
      prompt: "Clip with @image_1.",
      image_urls: [image1],
      resolution: "480p",
      duration: 5,
    });
    const three = estimate({
      prompt: "Clip with @image_1, @image_2, @image_3.",
      image_urls: [image1, image2, image3],
      resolution: "480p",
      duration: 5,
    });
    expect(three.usd).toBe(one.usd);
  });

  // 10 x 44.2 = 442 credits ($2.21): what omitted duration + 1080p costs.
  it.each([undefined, "", "  \n"])(
    "prices an omitted duration at 10 s when the prompt is %j",
    (prompt) => {
      const result = estimate({ image_urls: [image1], prompt });
      expect(result.usd).toBeCloseTo(2.21, 12);
      expect(result.breakdown).toMatchObject({ units: 10, unit: "seconds" });
      expect(result.warnings).toEqual([]);
    }
  );

  it("prices an omitted duration at 10 s with draft true even when the prompt states another length", () => {
    const result = estimate({
      prompt: "A 5-second video of @image_1 waving.",
      image_urls: [image1],
      draft: true,
    });
    expect(result.usd).toBeCloseTo(10 * 11.8 * CREDIT, 12);
    expect(result.breakdown).toMatchObject({ units: 10, unit: "seconds" });
    expect(result.warnings).toEqual([]);

    // Explicit duration still wins over the 10 s omitted-draft default.
    const explicit = estimate({
      prompt: "A 5-second video of @image_1 waving.",
      image_urls: [image1],
      draft: true,
      duration: 3,
    });
    expect(explicit.usd).toBeCloseTo(3 * 11.8 * CREDIT, 12);
    expect(explicit.warnings).toEqual([]);
  });

  it("does not guess the length a non-draft prompt may state", () => {
    const input = {
      prompt: "A 5-second video of @image_1.",
      image_urls: [image1],
    };
    const unknown = estimate(input);
    expect(unknown.usd).toBe(0);
    expect(unknown.warnings).toEqual([
      expect.stringMatching(
        /duration is omitted.*or 10 s when it states none.*costHints\.durationSeconds/
      ),
    ]);
    const hinted = estimate(input, 5);
    expect(hinted.usd).toBeCloseTo(5 * 44.2 * CREDIT, 12);
    expect(hinted.warnings).toEqual([]);
  });

  it("prices the sent duration over a hint", () => {
    expect(
      estimate(
        {
          prompt: "The man in @image_1 waves.",
          image_urls: [image1],
          resolution: "480p",
          duration: 3,
        },
        20
      ).usd
    ).toBeCloseTo(35.4 * CREDIT, 12);
  });

  it("fails closed on a null duration or an unpriced resolution", () => {
    for (const input of [
      {
        prompt: "Clip.",
        image_urls: [image1],
        resolution: "480p",
        duration: null,
      },
      {
        prompt: "Clip.",
        image_urls: [image1],
        resolution: "720p",
        duration: 3,
      },
    ]) {
      const result = estimate(input);
      expect(result.usd).toBe(0);
      expect(result.warnings).toHaveLength(1);
    }
  });
});
