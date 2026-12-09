import { describe, expect, it } from "vitest";
import { createKie } from "@apicity/kie";
import {
  CreateTaskRequestSchema,
  NanoBanana3RequestSchema,
} from "@apicity/kie/zod";
import { computeEstimate } from "../../../packages/provider/cost/src/compute";
import { mintKieCreateTaskOtp, TEST_PAYGATE_SECRET } from "../../harness";

// Contract: https://docs.kie.ai/market/google/nano-banana-3 (read 2026-12-09).
const model = "nano-banana-3" as const;
const schema = NanoBanana3RequestSchema;

const urls = (count: number) =>
  Array.from(
    { length: count },
    (_, index) => `https://example.com/reference-${index}.png`
  );

describe("Nano Banana 3", () => {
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

  it("requires a prompt", () => {
    expect(
      schema.safeParse({ model, input: { image_input: urls(1) } }).success
    ).toBe(false);
  });

  it("applies the documented defaults and has no output_format", () => {
    const parsed = CreateTaskRequestSchema.parse({
      model,
      input: { prompt: "A red apple on a white table", output_format: "png" },
    });
    expect(parsed.input).toEqual({
      prompt: "A red apple on a white table",
      aspect_ratio: "auto",
      resolution: "1K",
      background: "auto",
    });
  });

  it("accepts fourteen reference images and rejects fifteen", () => {
    expect(
      schema.safeParse({
        model,
        input: {
          prompt: "Combine these into one product shot",
          image_input: urls(14),
          aspect_ratio: "1:8",
          resolution: "8K",
          background: "transparent",
        },
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        model,
        input: { prompt: "A product variation", image_input: urls(15) },
      }).success
    ).toBe(false);
  });

  it("accepts an empty image_input for text-to-image", () => {
    expect(
      schema.safeParse({
        model,
        input: { prompt: "A red apple", image_input: [] },
      }).success
    ).toBe(true);
  });

  it.each([
    "1:1",
    "2:3",
    "3:2",
    "1:4",
    "4:1",
    "3:4",
    "4:3",
    "4:5",
    "5:4",
    "1:8",
    "8:1",
    "9:16",
    "16:9",
    "21:9",
    "auto",
  ])("accepts aspect_ratio %s", (aspect_ratio) => {
    expect(
      schema.safeParse({
        model,
        input: { prompt: "A red apple", aspect_ratio },
      }).success
    ).toBe(true);
  });

  it.each(["auto", "transparent", "opaque"])(
    "accepts background %s",
    (background) => {
      expect(
        schema.safeParse({
          model,
          input: { prompt: "A red apple", background },
        }).success
      ).toBe(true);
    }
  );

  it.each([
    { resolution: "16K" },
    { resolution: "8k" },
    { aspect_ratio: "2:1" },
    { background: "white" },
    { image_input: ["not a url"] },
  ])("rejects unsupported input %j", (extra) => {
    expect(
      schema.safeParse({ model, input: { prompt: "A red apple", ...extra } })
        .success
    ).toBe(false);
  });

  it.each([
    ["1K", 0.02],
    ["2K", 0.03],
    ["4K", 0.045],
    ["8K", 0.09],
  ] as const)("prices resolution %s at $%s", (resolution, usd) => {
    const payload = {
      model,
      input: { prompt: "A red apple", resolution },
    };
    expect(schema.safeParse(payload).success).toBe(true);
    const estimate = computeEstimate({ provider: "kie", payload });
    expect(estimate.usd).toBe(usd);
    expect(estimate.warnings).toEqual([]);
  });

  it("prices an omitted resolution at the documented 1K default", () => {
    const estimate = computeEstimate({
      provider: "kie",
      payload: { model, input: { prompt: "A red apple" } },
    });
    expect(estimate.usd).toBe(0.02);
    expect(estimate.warnings).toEqual([]);
  });

  it("does not price an undocumented resolution", () => {
    const estimate = computeEstimate({
      provider: "kie",
      payload: { model, input: { prompt: "A red apple", resolution: "16K" } },
    });
    expect(estimate.usd).toBe(0);
    expect(estimate.warnings).not.toEqual([]);
  });

  it("rejects an unsupported resolution before transport", async () => {
    let calls = 0;
    const provider = createKie({
      apiKey: "test-key",
      paygate: { secret: TEST_PAYGATE_SECRET },
      fetch: async () => {
        calls++;
        throw new Error("Transport must not run");
      },
    });
    const request = {
      model,
      input: { prompt: "A red apple", resolution: "16K" },
    };
    await expect(
      provider.post.api.v1.jobs.createTask(
        request as Parameters<typeof provider.post.api.v1.jobs.createTask>[0],
        mintKieCreateTaskOtp(request)
      )
    ).rejects.toMatchObject({ name: "KieError", status: 400 });
    expect(calls).toBe(0);
  });
});
