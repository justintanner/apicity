import { describe, expect, it } from "vitest";
import { createKie } from "@apicity/kie";
import {
  CreateTaskRequestSchema,
  NanoBanana3SegmentPlacementSchema,
  NanoBanana3SegmentRequestSchema,
} from "@apicity/kie/zod";
import { modelInputSchemas } from "../../../packages/provider/kie/src/model-schemas";
import { computeEstimate } from "../../../packages/provider/cost/src/compute";
import { mintKieCreateTaskOtp, TEST_PAYGATE_SECRET } from "../../harness";

// Contract: https://docs.kie.ai/market/google/nano-banana-3-segment
// (read 2026-12-11).
const model = "nano-banana-3-segment" as const;
const schema = NanoBanana3SegmentRequestSchema;
const image_url = "https://example.com/images/photo.jpg";
const marked_image_url = "https://example.com/images/photo-marked.jpg";

const estimate = (
  input: Record<string, unknown>,
  costHints?: { outputImages?: number }
) =>
  computeEstimate({
    provider: "kie",
    payload: { model, input },
    ...(costHints ? { costHints } : {}),
  });

describe("Nano Banana 3 segment", () => {
  it("requires image_url and at least one of objects or marked_image_url", () => {
    expect(schema.safeParse({ model, input: {} }).success).toBe(false);
    expect(
      schema.safeParse({ model, input: { objects: ["the cat"] } }).success
    ).toBe(false);

    const missingTarget = schema.safeParse({ model, input: { image_url } });
    expect(missingTarget.success).toBe(false);
    expect(
      missingTarget.error?.issues.some(
        (issue) => issue.path.join(".") === "input.objects"
      )
    ).toBe(true);

    expect(
      schema.safeParse({
        model,
        input: { image_url, prompt: "exclude the reflection" },
      }).success
    ).toBe(false);

    expect(
      schema.safeParse({ model, input: { image_url, objects: ["the cat"] } })
        .success
    ).toBe(true);
    expect(
      schema.safeParse({ model, input: { image_url, marked_image_url } })
        .success
    ).toBe(true);
    expect(
      schema.safeParse({
        model,
        input: {
          image_url,
          objects: ["the red box object"],
          marked_image_url,
        },
      }).success
    ).toBe(true);
  });

  it.each([
    "not a url",
    "ftp://example.com/photo.jpg",
    "file:///tmp/photo.jpg",
    "data:image/png;base64,AAAA",
    [image_url],
  ])("rejects image_url %j", (value) => {
    expect(
      schema.safeParse({
        model,
        input: { image_url: value, objects: ["the cat"] },
      }).success
    ).toBe(false);
  });

  it.each([
    "not a url",
    "ftp://example.com/marked.jpg",
    "file:///tmp/marked.jpg",
    "data:image/png;base64,AAAA",
  ])("rejects marked_image_url %j", (value) => {
    expect(
      schema.safeParse({
        model,
        input: { image_url, marked_image_url: value },
      }).success
    ).toBe(false);
  });

  it.each([1, 2, 6])("accepts %i object description(s)", (count) => {
    const objects = Array.from({ length: count }, (_, i) => `object ${i + 1}`);
    expect(
      schema.safeParse({ model, input: { image_url, objects } }).success
    ).toBe(true);
  });

  it("accepts 1-character and 200-character object items", () => {
    expect(
      schema.safeParse({
        model,
        input: { image_url, objects: ["a", "b".repeat(200)] },
      }).success
    ).toBe(true);
  });

  it.each([
    { label: "empty array", objects: [] },
    {
      label: "seven items",
      objects: ["1", "2", "3", "4", "5", "6", "7"],
    },
    { label: "empty string item", objects: [""] },
    { label: "whitespace-only item", objects: ["   \t\n "] },
    { label: "201-character item", objects: ["x".repeat(201)] },
  ])("rejects objects with $label", ({ objects }) => {
    expect(
      schema.safeParse({ model, input: { image_url, objects } }).success
    ).toBe(false);
  });

  it.each(["original", "centered"] as const)(
    "accepts placement %s",
    (placement) => {
      expect(
        NanoBanana3SegmentPlacementSchema.safeParse(placement).success
      ).toBe(true);
      expect(
        schema.safeParse({
          model,
          input: { image_url, objects: ["the cat"], placement },
        }).success
      ).toBe(true);
    }
  );

  it.each(["cropped", "ORIGINAL", "auto"])(
    "rejects placement %s",
    (placement) => {
      expect(
        schema.safeParse({
          model,
          input: { image_url, objects: ["the cat"], placement },
        }).success
      ).toBe(false);
    }
  );

  it.each(["1K", "2K", "4K", "8K"])("accepts resolution %s", (resolution) => {
    expect(
      schema.safeParse({
        model,
        input: { image_url, objects: ["the cat"], resolution },
      }).success
    ).toBe(true);
  });

  it.each(["16K", "8k", "auto"])("rejects resolution %s", (resolution) => {
    expect(
      schema.safeParse({
        model,
        input: { image_url, objects: ["the cat"], resolution },
      }).success
    ).toBe(false);
  });

  it.each([0, 500])("accepts a %i-character prompt", (length) => {
    expect(
      schema.safeParse({
        model,
        input: { image_url, objects: ["the cat"], prompt: "p".repeat(length) },
      }).success
    ).toBe(true);
  });

  it("rejects a 501-character prompt", () => {
    expect(
      schema.safeParse({
        model,
        input: { image_url, objects: ["the cat"], prompt: "p".repeat(501) },
      }).success
    ).toBe(false);
  });

  it("applies the documented defaults and drops fields it does not take", () => {
    const parsed = CreateTaskRequestSchema.parse({
      model,
      input: {
        image_url,
        objects: ["the cat"],
        aspect_ratio: "16:9",
        output_format: "png",
      },
    });
    expect(parsed.input).toEqual({
      image_url,
      objects: ["the cat"],
      placement: "original",
      resolution: "1K",
    });
  });

  it("exposes all six documented fields in modelInputSchemas", () => {
    const fields = modelInputSchemas[model].fields;
    expect(Object.keys(fields).sort()).toEqual([
      "image_url",
      "marked_image_url",
      "objects",
      "placement",
      "prompt",
      "resolution",
    ]);
    expect(fields.image_url?.required).toBe(true);
    expect(fields.objects).toMatchObject({
      type: "array",
      minItems: 1,
      maxItems: 6,
      items: { type: "string", minLength: 1, maxLength: 200 },
    });
    expect(fields.marked_image_url?.type).toBe("string");
    expect(fields.placement).toMatchObject({
      type: "string",
      enum: ["original", "centered"],
      default: "original",
    });
    expect(fields.resolution).toMatchObject({
      type: "string",
      enum: ["1K", "2K", "4K", "8K"],
      default: "1K",
    });
    expect(fields.prompt).toMatchObject({
      type: "string",
      maxLength: 500,
    });
  });

  // Per output image (one per object): 4/6/9/18 credits ($0.02/$0.03/$0.045/$0.09)
  // at 1K/2K/4K/8K (2026-12-11 feed and models API pricingDesc).
  it.each([
    ["1K", 0.02],
    ["2K", 0.03],
    ["4K", 0.045],
    ["8K", 0.09],
  ] as const)("prices each %s object at $%s", (resolution, usd) => {
    const result = estimate({
      image_url,
      objects: ["the cat", "the couch", "the lamp"],
      resolution,
    });
    expect(result.usd).toBeCloseTo(3 * usd, 12);
    expect(result.breakdown?.units).toBe(3);
    expect(result.warnings).toEqual([]);
    expect(result.rateAsOf).toBe("2026-12-11");
  });

  it("matches KIE's worked example: 2 objects at 1K cost 8 credits ($0.04)", () => {
    const result = estimate({
      image_url,
      objects: ["the mint green bicycle", "the glass greenhouse"],
      resolution: "1K",
    });
    expect(result.usd).toBeCloseTo(8 * 0.005, 12);
    expect(result.breakdown?.units).toBe(2);
    expect(result.warnings).toEqual([]);
  });

  it("prices an omitted resolution at the documented 1K default and ignores placement/prompt surcharges", () => {
    const result = estimate({
      image_url,
      objects: ["the cat"],
      placement: "centered",
      prompt: "exclude the shadow",
    });
    expect(result.usd).toBeCloseTo(0.02, 12);
    expect(result.breakdown?.units).toBe(1);
    expect(result.warnings).toEqual([]);
  });

  it("counts objects.length without warning when both objects and marked_image_url are set", () => {
    const result = estimate({
      image_url,
      objects: ["first box", "second box"],
      marked_image_url,
      resolution: "2K",
    });
    expect(result.usd).toBeCloseTo(0.06, 12);
    expect(result.breakdown?.units).toBe(2);
    expect(result.warnings).toEqual([]);
  });

  it("quotes a marked_image_url-only request at 1 image and warns", () => {
    const result = estimate({
      image_url,
      marked_image_url,
      resolution: "2K",
    });
    expect(result.usd).toBeCloseTo(0.03, 12);
    expect(result.breakdown?.units).toBe(1);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("costHints.outputImages");
  });

  it("prefers costHints.outputImages without warning", () => {
    const fromMarked = estimate(
      { image_url, marked_image_url, resolution: "4K" },
      { outputImages: 2 }
    );
    expect(fromMarked.usd).toBeCloseTo(0.09, 12);
    expect(fromMarked.breakdown?.units).toBe(2);
    expect(fromMarked.warnings).toEqual([]);

    const fromObjects = estimate(
      { image_url, objects: ["the cat"], resolution: "1K" },
      { outputImages: 3 }
    );
    expect(fromObjects.usd).toBeCloseTo(0.06, 12);
    expect(fromObjects.breakdown?.units).toBe(3);
    expect(fromObjects.warnings).toEqual([]);
  });

  it.each([0, -1, 2.5])(
    "fails closed on costHints.outputImages %s",
    (outputImages) => {
      const result = estimate(
        { image_url, objects: ["the cat"] },
        { outputImages }
      );
      expect(result.usd).toBe(0);
      expect(result.warnings).not.toEqual([]);
    }
  );

  it.each([
    { label: "neither objects nor marked_image_url", input: { image_url } },
    { label: "empty objects array", input: { image_url, objects: [] } },
    {
      label: "more than 6 objects",
      input: { image_url, objects: ["1", "2", "3", "4", "5", "6", "7"] },
    },
    { label: "blank object item", input: { image_url, objects: ["   "] } },
    {
      label: "201-char object item",
      input: { image_url, objects: ["a".repeat(201)] },
    },
    {
      label: "blank marked_image_url",
      input: { image_url, marked_image_url: "   " },
    },
    {
      label: "undocumented resolution",
      input: { image_url, objects: ["the cat"], resolution: "16K" },
    },
  ])("fails closed on $label", ({ input }) => {
    const result = estimate(input);
    expect(result.usd).toBe(0);
    expect(result.warnings).not.toEqual([]);
  });

  it("rejects a request missing both objects and marked_image_url before transport", async () => {
    let calls = 0;
    const provider = createKie({
      apiKey: "test-key",
      paygate: { secret: TEST_PAYGATE_SECRET },
      fetch: async () => {
        calls++;
        throw new Error("Transport must not run");
      },
    });
    const request = { model, input: { image_url } };
    await expect(
      provider.post.api.v1.jobs.createTask(
        request as Parameters<typeof provider.post.api.v1.jobs.createTask>[0],
        mintKieCreateTaskOtp(request)
      )
    ).rejects.toMatchObject({ name: "KieError", status: 400 });
    expect(calls).toBe(0);
  });
});
