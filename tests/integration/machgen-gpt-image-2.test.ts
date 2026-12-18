import { appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createMachGen, type MachGenGenerateRequest } from "@apicity/machgen";
import { computeEstimate } from "@apicity/cost";
import {
  lastExchangeWasLive,
  setupPolly,
  teardownPolly,
  recordingExists,
} from "../harness";

// Operator's MachGen wallet floor (spend rules, 2026-12-18).
const FLOOR_MICROS = 7_000_000;
const EXPRESS_1280X544_MICROS = 1385;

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

describe("MachGen GPT Image 2", () => {
  it("generates one EXPRESS image through the existing async endpoint", async () => {
    const name = "machgen/gpt-image-2-t2i";
    const live =
      process.env.POLLY_MODE === "record" ||
      (process.env.POLLY_MODE === "record-missing" && !recordingExists(name));
    const ctx = setupPolly(name);
    const machgen = createMachGen({
      apiKey: process.env.MACHGEN_API_KEY ?? "test-key",
      timeout: 120000,
    });
    try {
      const payload = {
        model: "GPT-Image-2",
        task_type: "T2I" as const,
        prompt: "A small red circle centered on a plain white background.",
        image_config: { width: 1280, height: 544 },
        optimization_level: "EXPRESS" as const,
      };
      expect(machgen.api.v0.generate.schema.safeParse(payload).success).toBe(
        true
      );
      const estimate = computeEstimate({ provider: "machgen", payload });
      expect(estimate.usd).toBe(0.001385);
      const task = await machgen.api.v0.generate(payload);
      expect(task.task_id).toBeTruthy();
      if (live) {
        console.log(`Accepted ${name}: ${task.task_id}`);
        appendFileSync(
          join(tmpdir(), "apicity-machgen-submissions.jsonl"),
          JSON.stringify({
            utc: new Date().toISOString(),
            recording: name,
            task_id: task.task_id,
            model: payload.model,
            task_type: payload.task_type,
            estimate_usd: estimate.usd,
          }) + "\n"
        );
      }
      let status = await machgen.api.v0.tasks(task.task_id);
      for (
        let attempt = 0;
        attempt < 180 && !["COMPLETED", "FAILED"].includes(status.status);
        attempt++
      ) {
        if (live) await new Promise((resolve) => setTimeout(resolve, 10000));
        status = await machgen.api.v0.tasks(task.task_id);
      }
      const billing = await machgen.api.v0.tasks.billing(task.task_id);
      if (live) console.log(JSON.stringify({ recording: name, ...billing }));
      expect(status.status, status.error_msg ?? "task did not complete").toBe(
        "COMPLETED"
      );
      expect(status.task_output?.image).toMatch(/^https:\/\//);
      expect(billing.task_id).toBe(task.task_id);
      expect(billing.generation_cost_micros / 1e6).toBe(estimate.usd);
      expect(billing.net_cost_micros).toBe(
        billing.generation_cost_micros - billing.generation_credit_micros
      );
    } finally {
      await teardownPolly(ctx);
    }
  }, 2000000);

  it("submits two independent EXPRESS tasks with top-level n and polls both task_ids", async () => {
    const multiName = "machgen/gpt-image-2-t2i-n2";
    const ctx = setupPolly(multiName);
    const apiKey = process.env.MACHGEN_API_KEY ?? "test-key";
    const machgen = createMachGen({ apiKey, timeout: 120000 });
    try {
      const payload: MachGenGenerateRequest = {
        model: "GPT-Image-2",
        task_type: "T2I",
        prompt: "A small red circle centered on a plain white background.",
        image_config: { width: 1280, height: 544 },
        optimization_level: "EXPRESS",
        n: 2,
      };
      expect(machgen.api.v0.generate.schema.safeParse(payload).success).toBe(
        true
      );
      const estimate = computeEstimate({ provider: "machgen", payload });
      expect(estimate.warnings).toEqual([]);
      expect(estimate.breakdown.units).toBe(2);
      expect(Math.round(estimate.usd * 1e6)).toBe(EXPRESS_1280X544_MICROS * 2);

      const before = await balance(apiKey);
      if (before - EXPRESS_1280X544_MICROS * 2 < FLOOR_MICROS) {
        throw new Error(
          `wallet ${before} micros would fall under ${FLOOR_MICROS} after this call`
        );
      }

      const response = await machgen.api.v0.generate(payload);
      expect(response.task_id).toBeTruthy();
      expect(response.task_ids).toHaveLength(2);
      expect(response.task_ids?.[0]).toBe(response.task_id);
      const taskIds = response.task_ids!;
      expect(new Set(taskIds).size).toBe(2);
      if (lastExchangeWasLive(multiName)) {
        console.log(`Accepted ${multiName}: ${taskIds.join(", ")}`);
        appendFileSync(
          process.env.MACHGEN_RECORDING_LEDGER ??
            join(tmpdir(), "apicity-machgen-submissions.jsonl"),
          JSON.stringify({
            utc: new Date().toISOString(),
            recording: multiName,
            task_id: response.task_id,
            task_ids: taskIds,
            model: payload.model,
            task_type: payload.task_type,
            n: payload.n,
            estimate_usd: estimate.usd,
          }) + "\n"
        );
      }

      const statuses = [];
      for (const taskId of taskIds) {
        let status = await machgen.api.v0.tasks(taskId);
        for (
          let attempt = 0;
          attempt < 180 && !["COMPLETED", "FAILED"].includes(status.status);
          attempt++
        ) {
          if (lastExchangeWasLive(multiName))
            await new Promise((resolve) => setTimeout(resolve, 5000));
          status = await machgen.api.v0.tasks(taskId);
        }
        statuses.push(status);
      }

      const receipts = [];
      for (const taskId of taskIds) {
        receipts.push(await machgen.api.v0.tasks.billing(taskId));
      }
      const after = await balance(apiKey);
      if (lastExchangeWasLive(multiName)) {
        console.log(
          JSON.stringify({
            recording: multiName,
            before,
            after,
            receipts,
          })
        );
      }

      for (let i = 0; i < taskIds.length; i++) {
        const status = statuses[i]!;
        const billing = receipts[i]!;
        expect(
          status.status,
          status.error_msg ?? `task ${taskIds[i]} did not complete`
        ).toBe("COMPLETED");
        expect(status.task_output?.image).toMatch(/^https:\/\//);
        expect(billing.task_id).toBe(taskIds[i]);
        expect(billing.generation_cost_micros).toBe(EXPRESS_1280X544_MICROS);
        expect(billing.net_cost_micros).toBe(
          billing.generation_cost_micros - billing.generation_credit_micros
        );
      }

      const totalGrossMicros = receipts.reduce(
        (sum, r) => sum + r.generation_cost_micros,
        0
      );
      const totalNetMicros = receipts.reduce(
        (sum, r) => sum + r.net_cost_micros,
        0
      );
      expect(totalGrossMicros / 1e6).toBeCloseTo(estimate.usd, 8);
      expect(before - after).toBe(totalNetMicros);
    } finally {
      await teardownPolly(ctx);
    }
  }, 2000000);
});
