import { describe, expect, it } from "vitest";
import { computeEstimate, PRICING } from "@apicity/cost";
import type { CostHints } from "@apicity/cost";
import evidence from "../fixtures/kie-pricing-evidence/kie-image-upscale-2026-11-12.json";

// KIE bills Kie Image Upscale once per task by its total OUTPUT pixels (feed
// and models API read 2026-11-12): 1.5 credits up to 4.19 MP (2K), 4 up to
// 16.78 MP (4K) and 12 up to 67.11 MP (8K). The output is the input's width x
// height times upscale_factor squared, and the request carries only the image
// URL, so the caller declares the input size as costHints.
const MODEL = "kie/image-upscale";
const CREDIT = 0.005;
const IMAGE = "https://example.com/cat.jpg";

const estimate = (input: Record<string, unknown>, costHints?: CostHints) =>
  computeEstimate({
    provider: "kie",
    payload: { model: MODEL, input },
    ...(costHints ? { costHints } : {}),
  });

const size = (inputWidth: number, inputHeight: number): CostHints => ({
  inputWidth,
  inputHeight,
});

describe("kie Kie Image Upscale pricing", () => {
  // "Kie Image Upscale, image-upscale, 2K (≤4.19 MP)" names one tier. The docs
  // table reaches each tier edge from a 1024 x 1024 input at factor 2, 4, 8.
  const factorOf = { "2K": "2", "4K": "4", "8K": "8" } as const;
  const tierOf = (description: string) =>
    description.split(", ").at(-1)!.split(" ")[0] as keyof typeof factorOf;

  it("has a feed row for every tier", () => {
    expect(
      evidence.feed.rows.map((row) => tierOf(row.modelDescription))
    ).toEqual(["2K", "4K", "8K"]);
  });

  it.each(evidence.feed.rows)("prices $modelDescription", (row) => {
    const result = estimate(
      {
        image_url: IMAGE,
        upscale_factor: factorOf[tierOf(row.modelDescription)],
      },
      size(1024, 1024)
    );
    expect(result.usd).toBeCloseTo(Number(row.creditPrice) * CREDIT, 12);
    expect(result.usd).toBeCloseTo(Number(row.usdPrice), 12);
    expect(result.warnings).toEqual([]);
    expect(result.rateAsOf).toBe("2026-11-12");
    expect(result.breakdown).toMatchObject({ units: 1, unit: "images" });
  });

  it('prices the default factor, "2", when the request omits it', () => {
    expect(estimate({ image_url: IMAGE }, size(768, 1024)).usd).toBeCloseTo(
      1.5 * CREDIT,
      12
    );
    expect(estimate({ image_url: IMAGE }, size(2048, 2048)).usd).toBeCloseTo(
      4 * CREDIT,
      12
    );
  });

  it.each([
    // The docs' own 422 example: 1646 x 1646 at factor 8 is 173 MP.
    [{ upscale_factor: "8" }, size(1646, 1646), "67,108,864 pixels"],
    // 2049 x 8 = 16,392 px on one side, though only 6.7 MP in all.
    [{ upscale_factor: "8" }, size(2049, 50), "16,384 px per side"],
    [{ upscale_factor: "1" }, size(8193, 8192), "67,108,864 pixels"],
  ] as const)(
    "fails closed on a size KIE rejects with 422 (%j, %j)",
    (fields, hints, limit) => {
      const result = estimate({ image_url: IMAGE, ...fields }, hints);
      expect(result.usd).toBe(0);
      expect(result.breakdown).toEqual({});
      expect(result.warnings.join(" ")).toContain(limit);
      expect(result.warnings.join(" ")).toContain("422 and no charge");
    }
  );

  it.each([
    [{ inputWidth: 1024 }],
    [{ inputHeight: 1024 }],
    [{ inputWidth: 0, inputHeight: 1024 }],
    [{ inputWidth: -1024, inputHeight: 1024 }],
    [{ inputWidth: 1024.5, inputHeight: 1024 }],
    [{ inputWidth: Number.NaN, inputHeight: 1024 }],
    [{ inputWidth: "1024", inputHeight: 1024 } as unknown as CostHints],
  ])("fails closed on an unusable declared size %j", (hints) => {
    const result = estimate({ image_url: IMAGE, upscale_factor: "2" }, hints);
    expect(result.usd).toBe(0);
    expect(result.warnings).toEqual([
      "kie 'kie/image-upscale': costHints.inputWidth and costHints.inputHeight must both be positive integers.",
    ]);
  });

  it.each(["3", "16", 2, null])(
    "fails closed on the factor %j, which the schema rejects",
    (upscale_factor) => {
      const result = estimate(
        { image_url: IMAGE, upscale_factor },
        size(1024, 1024)
      );
      expect(result.usd).toBe(0);
      expect(result.warnings).toEqual([
        'kie \'kie/image-upscale\': upscale_factor must be the string "1", "2", "4" or "8".',
      ]);
    }
  );

  it("cites the feed anchor, read on 2026-11-12", () => {
    expect(PRICING.kie[MODEL]).toMatchObject({
      kind: "perUnit",
      unit: "images",
      rates: { "2K": 0.0075, "4K": 0.02, "8K": 0.06 },
      source: { url: "https://kie.ai/image-upscaler", asOf: "2026-11-12" },
    });
    for (const row of evidence.feed.rows) {
      expect(row.anchor).toBe("https://kie.ai/image-upscaler");
    }
  });

  it("has no docs billing example to reproduce", () => {
    expect(
      evidence.docs[0].callbackExamples.map(
        (example) => example.creditsConsumed
      )
    ).toEqual([null]);
  });
});
