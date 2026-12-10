import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createMachGen, type MachGenGenerateRequest } from "@apicity/machgen";
import {
  lastExchangeWasLive,
  recordingExists,
  setupPolly,
  teardownPolly,
} from "../harness";
const RECORDED_T2I_MICROS = 34_911;

interface MaiUsage {
  num_input_text_tokens: number;
  num_input_image_tokens: number;
  num_output_tokens: number;
  num_web_calls?: number;
}

const t2iPayload: MachGenGenerateRequest = {
  model: "MAI-Image-2.7",
  task_type: "T2I",
  prompt: "A red paper boat floating on calm water at sunrise.",
  image_config: { width: 1024, height: 1024 },
};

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

describe("MachGen MAI-Image-2.7", () => {
  it("generates one 1024 image and matches the token-billed receipt", async () => {
    const t2iRecording = "machgen/mai-image-2-7-t2i";
    const live =
      process.env.POLLY_MODE === "record" ||
      (process.env.POLLY_MODE === "record-missing" &&
        !recordingExists(t2iRecording));
    const ctx = setupPolly(t2iRecording);
    const apiKey = process.env.MACHGEN_API_KEY ?? "test-key";
    const provider = createMachGen({ apiKey, timeout: 120000 });
    try {
      expect(
        provider.api.v0.generate.schema.safeParse(t2iPayload).success
      ).toBe(true);
      const upfront = computeEstimate({
        provider: "machgen",
        payload: t2iPayload,
      });
      expect(upfront.usd).toBe(0);
      expect(upfront.warnings).toHaveLength(1);
      expect(upfront.warnings[0]).toContain("costHints.inputTokens");

      const before = await balance(apiKey);
      const task = await provider.api.v0.generate(t2iPayload);
      expect(task.task_id).toBeTruthy();
      let status = await provider.api.v0.tasks(task.task_id);
      for (
        let attempt = 0;
        attempt < 90 && !["COMPLETED", "FAILED"].includes(status.status);
        attempt++
      ) {
        if (live && lastExchangeWasLive(t2iRecording))
          await new Promise((resolve) => setTimeout(resolve, 5000));
        status = await provider.api.v0.tasks(task.task_id);
      }
      const billing = await provider.api.v0.tasks.billing(task.task_id);
      const after = await balance(apiKey);

      expect(status.status, status.error_msg ?? "task did not complete").toBe(
        "COMPLETED"
      );
      expect(status.task_output?.image).toMatch(/^https:\/\//);

      const usage = status.usage as MaiUsage | undefined;
      expect(usage).toMatchObject({
        num_input_text_tokens: 19,
        num_input_image_tokens: 0,
        num_output_tokens: 1024,
      });

      const estimate = computeEstimate({
        provider: "machgen",
        payload: t2iPayload,
        costHints: {
          inputTokens:
            usage!.num_input_text_tokens + usage!.num_input_image_tokens,
          imageInputTokens: usage!.num_input_image_tokens,
          imageOutputTokens: usage!.num_output_tokens,
          outputTokens: usage!.num_output_tokens,
        },
      });
      expect(estimate.warnings).toEqual([]);
      expect(estimate.rateAsOf).toBe("2026-12-07");
      expect(Math.round(estimate.usd * 1e6)).toBe(RECORDED_T2I_MICROS);
      expect(billing.generation_credit_micros).toBe(0);
      expect(billing.net_cost_micros).toBe(billing.generation_cost_micros);
      expect(billing.generation_cost_micros).toBe(RECORDED_T2I_MICROS);
      expect(before - after).toBe(billing.net_cost_micros);
    } finally {
      await teardownPolly(ctx);
    }
  }, 520000);
});
const RECORDED_FLASH_T2I_MICROS = 10_273;

const flashT2iPayload: MachGenGenerateRequest = {
  ...t2iPayload,
  model: "MAI-Image-2.7-Flash",
};

describe("MachGen MAI-Image-2.7-Flash", () => {
  it("generates one 1024 image and matches the token-billed receipt", async () => {
    const flashT2iRecording = "machgen/mai-image-2-7-flash-t2i";
    const live =
      process.env.POLLY_MODE === "record" ||
      (process.env.POLLY_MODE === "record-missing" &&
        !recordingExists(flashT2iRecording));
    const ctx = setupPolly(flashT2iRecording);
    const apiKey = process.env.MACHGEN_API_KEY ?? "test-key";
    const provider = createMachGen({ apiKey, timeout: 120000 });
    try {
      expect(
        provider.api.v0.generate.schema.safeParse(flashT2iPayload).success
      ).toBe(true);
      const upfront = computeEstimate({
        provider: "machgen",
        payload: flashT2iPayload,
      });
      expect(upfront.usd).toBe(0);
      expect(upfront.warnings).toHaveLength(1);
      expect(upfront.warnings[0]).toContain("costHints.inputTokens");

      const before = await balance(apiKey);
      const task = await provider.api.v0.generate(flashT2iPayload);
      expect(task.task_id).toBeTruthy();
      let status = await provider.api.v0.tasks(task.task_id);
      for (
        let attempt = 0;
        attempt < 90 && !["COMPLETED", "FAILED"].includes(status.status);
        attempt++
      ) {
        if (live && lastExchangeWasLive(flashT2iRecording))
          await new Promise((resolve) => setTimeout(resolve, 5000));
        status = await provider.api.v0.tasks(task.task_id);
      }
      const billing = await provider.api.v0.tasks.billing(task.task_id);
      const after = await balance(apiKey);

      expect(status.status, status.error_msg ?? "task did not complete").toBe(
        "COMPLETED"
      );
      expect(status.task_output?.image).toMatch(/^https:\/\//);

      const usage = status.usage as MaiUsage | undefined;
      expect(usage).toMatchObject({
        num_input_text_tokens: 19,
        num_input_image_tokens: 0,
        num_output_tokens: 1024,
      });

      const estimate = computeEstimate({
        provider: "machgen",
        payload: flashT2iPayload,
        costHints: {
          inputTokens:
            usage!.num_input_text_tokens + usage!.num_input_image_tokens,
          imageInputTokens: usage!.num_input_image_tokens,
          imageOutputTokens: usage!.num_output_tokens,
          outputTokens: usage!.num_output_tokens,
        },
      });
      expect(estimate.warnings).toEqual([]);
      expect(estimate.rateAsOf).toBe("2026-12-07");
      expect(Math.round(estimate.usd * 1e6)).toBe(RECORDED_FLASH_T2I_MICROS);
      expect(billing.generation_credit_micros).toBe(0);
      expect(billing.net_cost_micros).toBe(billing.generation_cost_micros);
      expect(billing.generation_cost_micros).toBe(RECORDED_FLASH_T2I_MICROS);
      expect(before - after).toBe(billing.net_cost_micros);
    } finally {
      await teardownPolly(ctx);
    }
  }, 520000);
});
