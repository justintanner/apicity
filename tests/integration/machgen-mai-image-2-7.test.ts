import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import {
  createMachGen,
  MachGenError,
  type MachGenGenerateRequest,
} from "@apicity/machgen";
import {
  lastExchangeWasLive,
  recordingExists,
  setupPolly,
  teardownPolly,
} from "../harness";
import { CAT } from "../machgen-helpers";
import { scaleTimeout } from "../time-scale";

// https://www.machgen.ai/pricing and /pricing.txt (read 2026-12-07):
// MAI-Image-2.7 bills by token usage across all sizes: $5/1M text input,
// $8/1M image input, and $34/1M image output. The recorded 1024x1024 edit of
// cat1.jpg used 19 text-input, 768 image-input, and 1,017 image-output tokens
// (19*5 + 768*8 + 1017*34 = 40,817 micros = $0.040817). The recorded 1024x1024
// text-to-image call used 19 text-input, 0 image-input, and 1,024 image-output
// tokens (19*5 + 1024*34 = 34,911 micros = $0.034911).
const RECORDED_MICROS = 40_817;
const RECORDED_T2I_MICROS = 34_911;

interface MaiUsage {
  num_input_text_tokens: number;
  num_input_image_tokens: number;
  num_output_tokens: number;
  num_web_calls?: number;
}

const payload: MachGenGenerateRequest = {
  model: "MAI-Image-2.7",
  task_type: "I2I",
  prompt: "A watercolor of the same cat sitting in a sunny window.",
  image_config: { width: 1024, height: 1024 },
  src_image_urls: [CAT],
};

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
  it(
    "rejects an unknown model id without billing",
    async () => {
      const ctx = setupPolly("machgen/mai-image-2-7-unknown-model");
      const apiKey = process.env.MACHGEN_API_KEY ?? "test-key";
      const provider = createMachGen({ apiKey, timeout: 120000 });
      try {
        const before = await balance(apiKey);
        const missing: MachGenGenerateRequest = {
          ...payload,
          model: "MAI-Image-2.7-Missing",
        };
        expect(provider.api.v0.generate.schema.safeParse(missing).success).toBe(
          true
        );
        await expect(provider.api.v0.generate(missing)).rejects.toBeInstanceOf(
          MachGenError
        );
        expect(await balance(apiKey)).toBe(before);
      } finally {
        await teardownPolly(ctx);
      }
    },
    scaleTimeout(120000)
  );

  it(
    "edits one 1024 image and matches the token-billed receipt",
    async () => {
      const i2iRecording = "machgen/mai-image-2-7-i2i";
      const live =
        process.env.POLLY_MODE === "record" ||
        (process.env.POLLY_MODE === "record-missing" &&
          !recordingExists(i2iRecording));
      const ctx = setupPolly(i2iRecording);
      const apiKey = process.env.MACHGEN_API_KEY ?? "test-key";
      const provider = createMachGen({ apiKey, timeout: 120000 });
      try {
        expect(provider.api.v0.generate.schema.safeParse(payload).success).toBe(
          true
        );
        const upfront = computeEstimate({ provider: "machgen", payload });
        expect(upfront.usd).toBe(0);
        expect(upfront.warnings).toHaveLength(1);
        expect(upfront.warnings[0]).toContain("costHints.inputTokens");

        const before = await balance(apiKey);
        const task = await provider.api.v0.generate(payload);
        expect(task.task_id).toBeTruthy();
        let status = await provider.api.v0.tasks(task.task_id);
        for (
          let attempt = 0;
          attempt < 90 && !["COMPLETED", "FAILED"].includes(status.status);
          attempt++
        ) {
          if (live && lastExchangeWasLive(i2iRecording))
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
          num_input_image_tokens: 768,
          num_output_tokens: 1017,
        });

        const estimate = computeEstimate({
          provider: "machgen",
          payload,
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
        expect(Math.round(estimate.usd * 1e6)).toBe(RECORDED_MICROS);
        expect(billing.generation_credit_micros).toBe(0);
        expect(billing.net_cost_micros).toBe(billing.generation_cost_micros);
        expect(billing.generation_cost_micros).toBe(RECORDED_MICROS);
        expect(before - after).toBe(billing.net_cost_micros);
      } finally {
        await teardownPolly(ctx);
      }
    },
    scaleTimeout(520000)
  );

  it(
    "generates one 1024 image and matches the token-billed receipt",
    async () => {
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
    },
    scaleTimeout(520000)
  );
});

// https://www.machgen.ai/pricing and /pricing.txt (read 2026-12-07):
// MAI-Image-2.7-Flash bills by token usage across all sizes: $1.75/1M text
// input, $2.50/1M image input, and $10/1M image output. The recorded
// 1024x1024 edit of cat1.jpg used 19 text-input, 768 image-input, and 1,017
// image-output tokens (19*1.75 + 768*2.5 + 1017*10 = 12,123.25, billed as
// 12,123 micros = $0.012123; task 18ffda88). The recorded 1024x1024
// text-to-image call used 19 text-input, 0 image-input, and 1,024 image-output
// tokens (19*1.75 + 1024*10 = 10,273.25, billed as 10,273 micros = $0.010273;
// task bd5b540e).
const RECORDED_FLASH_MICROS = 12_123;
const RECORDED_FLASH_T2I_MICROS = 10_273;

const flashPayload: MachGenGenerateRequest = {
  ...payload,
  model: "MAI-Image-2.7-Flash",
};

const flashT2iPayload: MachGenGenerateRequest = {
  ...t2iPayload,
  model: "MAI-Image-2.7-Flash",
};

describe("MachGen MAI-Image-2.7-Flash", () => {
  it(
    "edits one 1024 image and matches the token-billed receipt",
    async () => {
      const flashI2iRecording = "machgen/mai-image-2-7-flash-i2i";
      const live =
        process.env.POLLY_MODE === "record" ||
        (process.env.POLLY_MODE === "record-missing" &&
          !recordingExists(flashI2iRecording));
      const ctx = setupPolly(flashI2iRecording);
      const apiKey = process.env.MACHGEN_API_KEY ?? "test-key";
      const provider = createMachGen({ apiKey, timeout: 120000 });
      try {
        expect(
          provider.api.v0.generate.schema.safeParse(flashPayload).success
        ).toBe(true);
        const upfront = computeEstimate({
          provider: "machgen",
          payload: flashPayload,
        });
        expect(upfront.usd).toBe(0);
        expect(upfront.warnings).toHaveLength(1);
        expect(upfront.warnings[0]).toContain("costHints.inputTokens");

        const before = await balance(apiKey);
        const task = await provider.api.v0.generate(flashPayload);
        expect(task.task_id).toBeTruthy();
        let status = await provider.api.v0.tasks(task.task_id);
        for (
          let attempt = 0;
          attempt < 90 && !["COMPLETED", "FAILED"].includes(status.status);
          attempt++
        ) {
          if (live && lastExchangeWasLive(flashI2iRecording))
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
          num_input_image_tokens: 768,
          num_output_tokens: 1017,
        });

        const estimate = computeEstimate({
          provider: "machgen",
          payload: flashPayload,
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
        expect(Math.round(estimate.usd * 1e6)).toBe(RECORDED_FLASH_MICROS);
        expect(billing.generation_credit_micros).toBe(0);
        expect(billing.net_cost_micros).toBe(billing.generation_cost_micros);
        expect(billing.generation_cost_micros).toBe(RECORDED_FLASH_MICROS);
        expect(before - after).toBe(billing.net_cost_micros);
      } finally {
        await teardownPolly(ctx);
      }
    },
    scaleTimeout(520000)
  );

  it(
    "generates one 1024 image and matches the token-billed receipt",
    async () => {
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
    },
    scaleTimeout(520000)
  );
});
