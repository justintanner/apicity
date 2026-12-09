import { describe, expect, it } from "vitest";
import { createKie } from "@apicity/kie";
import {
  CreateTaskRequestSchema,
  NanoBanana3LayerDecompositionRequestSchema,
} from "@apicity/kie/zod";
import { computeEstimate } from "../../../packages/provider/cost/src/compute";
import { mintKieCreateTaskOtp, TEST_PAYGATE_SECRET } from "../../harness";

// Contract: https://docs.kie.ai/market/google/nano-banana-3-layer-decomposition
// (read 2026-12-09).
const model = "nano-banana-3-layer-decomposition" as const;
const schema = NanoBanana3LayerDecompositionRequestSchema;
const image_url = "https://example.com/bakery-window.jpg";

const estimate = (
  input: Record<string, unknown>,
  costHints?: { outputImages?: number }
) =>
  computeEstimate({
    provider: "kie",
    payload: { model, input },
    ...(costHints ? { costHints } : {}),
  });

describe("Nano Banana 3 layer decomposition", () => {
  it("requires image_url", () => {
    expect(schema.safeParse({ model, input: {} }).success).toBe(false);
    expect(
      schema.safeParse({ model, input: { prompt: "Split the baker" } }).success
    ).toBe(false);
    expect(schema.safeParse({ model, input: { image_url } }).success).toBe(
      true
    );
  });

  it.each([["not a url"], [[image_url]]])("rejects image_url %j", (value) => {
    expect(
      schema.safeParse({ model, input: { image_url: value } }).success
    ).toBe(false);
  });

  it.each([0, 2000])("accepts a %i-character prompt", (length) => {
    expect(
      schema.safeParse({
        model,
        input: { image_url, prompt: "p".repeat(length) },
      }).success
    ).toBe(true);
  });

  it("rejects a 2001-character prompt", () => {
    expect(
      schema.safeParse({
        model,
        input: { image_url, prompt: "p".repeat(2001) },
      }).success
    ).toBe(false);
  });

  it("applies the documented 1K default and drops fields it does not take", () => {
    const parsed = CreateTaskRequestSchema.parse({
      model,
      input: { image_url, aspect_ratio: "16:9", output_format: "png" },
    });
    expect(parsed.input).toEqual({ image_url, resolution: "1K" });
  });

  it.each(["1K", "2K", "4K", "8K"])("accepts resolution %s", (resolution) => {
    expect(
      schema.safeParse({ model, input: { image_url, resolution } }).success
    ).toBe(true);
  });

  it.each(["16K", "8k", "auto"])("rejects resolution %s", (resolution) => {
    expect(
      schema.safeParse({ model, input: { image_url, resolution } }).success
    ).toBe(false);
  });

  // Each returned image, the background included, bills at the resolution
  // tier (2026-12-09 feed, models API pricingDesc and product page).
  it.each([
    ["1K", 0.02],
    ["2K", 0.03],
    ["4K", 0.045],
    ["8K", 0.09],
  ] as const)("prices each %s image at $%s", (resolution, usd) => {
    const result = estimate({ image_url, resolution }, { outputImages: 5 });
    expect(result.usd).toBeCloseTo(5 * usd, 12);
    expect(result.warnings).toEqual([]);
    expect(result.rateAsOf).toBe("2026-12-09");
  });

  it("matches KIE's worked example: 5 images at 2K cost 30 credits", () => {
    expect(
      estimate({ image_url, resolution: "2K" }, { outputImages: 5 }).usd
    ).toBeCloseTo(30 * 0.005, 12);
  });

  // tests/recordings/kie_2079838932/nano-banana-3-layer-decomposition_3789745077:
  // cat1.jpg at 1K returned a JPEG background and four PNG layers (all
  // 864x1152) and billed 20 credits at success; the wallet fell 13011.19 ->
  // 12991.19 on 2026-12-09.
  it("matches the recorded bill: five 1K images billed 20 credits", () => {
    const result = estimate(
      { image_url, resolution: "1K" },
      { outputImages: 5 }
    );
    expect(result.usd).toBeCloseTo(20 * 0.005, 12);
    expect(result.warnings).toEqual([]);
  });

  it("quotes the default request at 6 images, the top of KIE's usual 3-6, and warns", () => {
    const result = estimate({ image_url });
    expect(result.usd).toBeCloseTo(0.12, 12);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("costHints.outputImages");
    expect(result.warnings[0]).toContain("not an upper bound");
  });

  it("prices an omitted resolution at the documented 1K default", () => {
    expect(estimate({ image_url }, { outputImages: 3 }).usd).toBeCloseTo(
      0.06,
      12
    );
  });

  it.each([0, -1, 2.5])(
    "fails closed on costHints.outputImages %s",
    (outputImages) => {
      const result = estimate({ image_url }, { outputImages });
      expect(result.usd).toBe(0);
      expect(result.warnings).not.toEqual([]);
    }
  );

  it("does not price an undocumented resolution", () => {
    const result = estimate(
      { image_url, resolution: "16K" },
      { outputImages: 3 }
    );
    expect(result.usd).toBe(0);
    expect(result.warnings).not.toEqual([]);
  });

  it("rejects a request without image_url before transport", async () => {
    let calls = 0;
    const provider = createKie({
      apiKey: "test-key",
      paygate: { secret: TEST_PAYGATE_SECRET },
      fetch: async () => {
        calls++;
        throw new Error("Transport must not run");
      },
    });
    const request = { model, input: { prompt: "Split the baker" } };
    await expect(
      provider.post.api.v1.jobs.createTask(
        request as Parameters<typeof provider.post.api.v1.jobs.createTask>[0],
        mintKieCreateTaskOtp(request)
      )
    ).rejects.toMatchObject({ name: "KieError", status: 400 });
    expect(calls).toBe(0);
  });
});
