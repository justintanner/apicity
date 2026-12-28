import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createMachGen, type MachGenGenerateRequest } from "@apicity/machgen";
import { lastExchangeWasLive, setupPolly, teardownPolly } from "../harness";
import { CAT } from "../machgen-helpers";

// The 2026-12-23 recordings billed 49000 micros/s with no Generation Credit
// (147000 micros for 3 s). The public pricebook re-read 2026-12-28 is 66000
// micros/s at 480p, gross before a 15% Generation Credit.
const RECORDED_MICROS = 3 * 49000;
const ESTIMATE_MICROS = 3 * 66000;
const FLOOR_MICROS = 7_000_000;

async function balance(apiKey: string): Promise<number> {
  const response = await fetch(
    "https://api.machgen.ai/api/v0/billing/account",
    { headers: { Authorization: `Bearer ${apiKey}` } }
  );
  expect(response.status).toBe(200);
  const body = (await response.json()) as { balance_micros: number };
  expect(Number.isFinite(body.balance_micros)).toBe(true);
  return body.balance_micros;
}

/** Render a 480p 3 s clip to completion and check its bill. */
async function render(name: string, payload: MachGenGenerateRequest) {
  const apiKey = process.env.MACHGEN_API_KEY ?? "test-key";
  const provider = createMachGen({ apiKey, timeout: 120000 });
  expect(provider.api.v0.generate.schema.safeParse(payload).success).toBe(true);
  const estimate = computeEstimate({ provider: "machgen", payload });
  expect(estimate.warnings).toEqual([]);
  expect(Math.round(estimate.usd * 1e6)).toBe(ESTIMATE_MICROS);
  const before = await balance(apiKey);
  if (before - ESTIMATE_MICROS < FLOOR_MICROS) {
    throw new Error(
      `wallet ${before} micros would fall under ${FLOOR_MICROS} after this call`
    );
  }
  const task = await provider.api.v0.generate(payload);
  expect(task.task_id).toBeTruthy();
  if (lastExchangeWasLive(name))
    console.log(`Accepted ${name}: ${task.task_id}`);
  let status = await provider.api.v0.tasks(task.task_id);
  for (
    let attempt = 0;
    attempt < 240 && !["COMPLETED", "FAILED"].includes(status.status);
    attempt++
  ) {
    // Recorded polls replay at once; wait only after a live one.
    if (lastExchangeWasLive(name))
      await new Promise((resolve) => setTimeout(resolve, 10000));
    status = await provider.api.v0.tasks(task.task_id);
  }
  const billing = await provider.api.v0.tasks.billing(task.task_id);
  expect(status.status, status.error_msg ?? "task did not complete").toBe(
    "COMPLETED"
  );
  expect(status.metadata.model).toBe("Kling-v4.5-preview");
  expect(status.task_output?.video).toMatch(/^https:\/\//);
  expect(billing.task_id).toBe(task.task_id);
  expect(billing.generation_cost_micros).toBe(RECORDED_MICROS);
  expect(billing.generation_credit_micros).toBe(0);
  expect(billing.net_cost_micros).toBe(RECORDED_MICROS);
}

describe("MachGen Kling 4.5 Preview", () => {
  // MachGen refuses an off-grid request before it accepts a task, so these
  // two calls are free. duration_secs 999 keeps them refused if MachGen ever
  // drops the rule under test.
  it("refuses a 720p text-to-video with HTTP 400", async () => {
    const ctx = setupPolly("machgen/kling-v4-5-preview-refused");
    try {
      const machgen = createMachGen({
        apiKey: process.env.MACHGEN_API_KEY ?? "test-key",
      });
      const payload: MachGenGenerateRequest = {
        model: "Kling-v4.5-preview",
        task_type: "T2V",
        prompt: "A paper lantern drifts over a quiet river at dusk.",
        video_config: { height: 720, duration_secs: 999, aspect_ratio: "16:9" },
      };
      expect(machgen.api.v0.generate.schema.safeParse(payload).success).toBe(
        false
      );
      await expect(machgen.api.v0.generate(payload)).rejects.toMatchObject({
        status: 400,
        detail:
          "Kling-v4.5-preview does not support T2V height=720; allowed heights: [480, 1080]",
      });
    } finally {
      await teardownPolly(ctx);
    }
  });

  it("refuses an image-to-video aspect_ratio with HTTP 400", async () => {
    const ctx = setupPolly("machgen/kling-v4-5-preview-i2v-refused");
    try {
      const machgen = createMachGen({
        apiKey: process.env.MACHGEN_API_KEY ?? "test-key",
      });
      const payload: MachGenGenerateRequest = {
        model: "Kling-v4.5-preview",
        task_type: "I2V",
        prompt: "The cat slowly blinks and turns its head toward the window.",
        src_image_urls: [CAT],
        video_config: { height: 480, duration_secs: 999, aspect_ratio: "16:9" },
      };
      expect(machgen.api.v0.generate.schema.safeParse(payload).success).toBe(
        false
      );
      await expect(machgen.api.v0.generate(payload)).rejects.toMatchObject({
        status: 400,
        detail:
          "Kling-v4.5-preview does not support configurable aspect_ratio for I2V",
      });
    } finally {
      await teardownPolly(ctx);
    }
  });

  it("generates a 480p 3 s text-to-video", async () => {
    const ctx = setupPolly("machgen/kling-v4-5-preview-t2v");
    try {
      await render("machgen/kling-v4-5-preview-t2v", {
        model: "Kling-v4.5-preview",
        task_type: "T2V",
        prompt: "A paper lantern drifts over a quiet river at dusk.",
        video_config: { height: 480, duration_secs: 3, aspect_ratio: "16:9" },
      });
    } finally {
      await teardownPolly(ctx);
    }
  }, 2500000);

  it("generates a 480p 3 s image-to-video", async () => {
    const ctx = setupPolly("machgen/kling-v4-5-preview-i2v");
    try {
      await render("machgen/kling-v4-5-preview-i2v", {
        model: "Kling-v4.5-preview",
        task_type: "I2V",
        prompt: "The cat slowly blinks and turns its head toward the window.",
        src_image_urls: [CAT],
        video_config: { height: 480, duration_secs: 3 },
      });
    } finally {
      await teardownPolly(ctx);
    }
  }, 2500000);
});
