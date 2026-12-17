import { appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createMachGen, type MachGenGenerateRequest } from "@apicity/machgen";
import { lastExchangeWasLive, setupPolly, teardownPolly } from "../harness";
import { CAT } from "../machgen-helpers";

// Public pricebook, 2026-12-17: Kling-v4 720p is 157000 micros/s gross, so
// 3 s quotes at 471000 micros. The row's 15% Generation Credit comes off
// the receipt's net cost.
const QUOTE_MICROS = 471000;
const CREDIT_MICROS = 70650;
const FLOOR_MICROS = 10_000_000;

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

describe("MachGen Kling 4.0", () => {
  // A made-up task id is a free lookup.
  it("answers 404 for an unknown task", async () => {
    const ctx = setupPolly("machgen/kling-v4-unknown-task");
    try {
      const machgen = createMachGen({
        apiKey: process.env.MACHGEN_API_KEY ?? "test-key",
      });
      const unknown = "00000000-0000-4000-8000-000000000000";
      await expect(machgen.api.v0.tasks(unknown)).rejects.toMatchObject({
        status: 404,
        detail: `Task ${unknown} not found`,
      });
    } finally {
      await teardownPolly(ctx);
    }
  });

  it("generates a 720p 3 s SDR image-to-video", async () => {
    const name = "machgen/kling-v4-i2v";
    const ctx = setupPolly(name);
    const apiKey = process.env.MACHGEN_API_KEY ?? "test-key";
    const provider = createMachGen({ apiKey, timeout: 120000 });
    try {
      // No aspect_ratio (the image sets it), fps or audio: MachGen fixes
      // Kling-v4 at 24 fps, and an omitted dynamic_range is SDR.
      const payload: MachGenGenerateRequest = {
        model: "Kling-v4",
        task_type: "I2V",
        prompt: "The cat slowly blinks and turns its head toward the window.",
        src_image_urls: [CAT],
        video_config: { height: 720, duration_secs: 3 },
      };
      expect(provider.api.v0.generate.schema.safeParse(payload).success).toBe(
        true
      );
      const estimate = computeEstimate({ provider: "machgen", payload });
      expect(estimate.warnings).toEqual([]);
      expect(Math.round(estimate.usd * 1e6)).toBe(QUOTE_MICROS);
      const before = await balance(apiKey);
      if (before - QUOTE_MICROS < FLOOR_MICROS) {
        throw new Error(
          `wallet ${before} micros would fall under ${FLOOR_MICROS} after this call`
        );
      }
      const task = await provider.api.v0.generate(payload);
      expect(task.task_id).toBeTruthy();
      if (lastExchangeWasLive(name)) {
        console.log(`Accepted ${name}: ${task.task_id}`);
        appendFileSync(
          process.env.MACHGEN_RECORDING_LEDGER ??
            join(tmpdir(), "apicity-machgen-submissions.jsonl"),
          JSON.stringify({
            utc: new Date().toISOString(),
            recording: name,
            task_id: task.task_id,
            estimate_usd: estimate.usd,
          }) + "\n"
        );
      }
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
      expect(status.metadata.model).toBe("Kling-v4");
      expect(status.task_output?.video).toMatch(/^https:\/\//);
      expect(status.task_output?.video).toContain(task.task_id);
      expect(billing.task_id).toBe(task.task_id);
      expect(billing.generation_cost_micros).toBe(QUOTE_MICROS);
      expect(billing.generation_credit_micros).toBe(CREDIT_MICROS);
      expect(billing.net_cost_micros).toBe(QUOTE_MICROS - CREDIT_MICROS);
      expect(before).toBeGreaterThan(QUOTE_MICROS);
    } finally {
      await teardownPolly(ctx);
    }
  }, 2400000);

  it("generates a 720p 3 s SDR reference-to-video", async () => {
    const r2vRecording = "machgen/kling-v4-r2v";
    const ctx = setupPolly(r2vRecording);
    const apiKey = process.env.MACHGEN_API_KEY ?? "test-key";
    const provider = createMachGen({ apiKey, timeout: 120000 });
    try {
      // Minimal R2V: one image named @cat, 720p, 3 s, SDR (omitted), 16:9.
      const payload: MachGenGenerateRequest = {
        model: "Kling-v4",
        task_type: "R2V",
        prompt:
          "The cat in @cat walks slowly across a sunlit wooden floor and turns toward the window.",
        src_image_urls: [CAT],
        subject_to_image_ids: { cat: [0] },
        video_config: { height: 720, aspect_ratio: "16:9", duration_secs: 3 },
      };
      expect(provider.api.v0.generate.schema.safeParse(payload).success).toBe(
        true
      );
      const estimate = computeEstimate({ provider: "machgen", payload });
      expect(estimate.warnings).toEqual([]);
      expect(Math.round(estimate.usd * 1e6)).toBe(QUOTE_MICROS);
      const before = await balance(apiKey);
      if (before - QUOTE_MICROS < FLOOR_MICROS) {
        throw new Error(
          `wallet ${before} micros would fall under ${FLOOR_MICROS} after this call`
        );
      }
      const task = await provider.api.v0.generate(payload);
      expect(task.task_id).toBeTruthy();
      if (lastExchangeWasLive(r2vRecording)) {
        console.log(`Accepted ${r2vRecording}: ${task.task_id}`);
        appendFileSync(
          process.env.MACHGEN_RECORDING_LEDGER ??
            join(tmpdir(), "apicity-machgen-submissions.jsonl"),
          JSON.stringify({
            utc: new Date().toISOString(),
            recording: r2vRecording,
            task_id: task.task_id,
            estimate_usd: estimate.usd,
          }) + "\n"
        );
      }
      let status = await provider.api.v0.tasks(task.task_id);
      for (
        let attempt = 0;
        attempt < 240 && !["COMPLETED", "FAILED"].includes(status.status);
        attempt++
      ) {
        // Recorded polls replay at once; wait only after a live one.
        if (lastExchangeWasLive(r2vRecording))
          await new Promise((resolve) => setTimeout(resolve, 10000));
        status = await provider.api.v0.tasks(task.task_id);
      }
      const billing = await provider.api.v0.tasks.billing(task.task_id);
      expect(status.status, status.error_msg ?? "task did not complete").toBe(
        "COMPLETED"
      );
      expect(status.metadata.model).toBe("Kling-v4");
      expect(status.task_output?.video).toMatch(/^https:\/\//);
      expect(status.task_output?.video).toContain(task.task_id);
      expect(billing.task_id).toBe(task.task_id);
      expect(billing.generation_cost_micros).toBe(QUOTE_MICROS);
      expect(billing.generation_credit_micros).toBe(CREDIT_MICROS);
      expect(billing.net_cost_micros).toBe(QUOTE_MICROS - CREDIT_MICROS);
      expect(before).toBeGreaterThan(QUOTE_MICROS);
    } finally {
      await teardownPolly(ctx);
    }
  }, 2400000);
});
