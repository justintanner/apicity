import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createMachGen, type MachGenGenerateRequest } from "@apicity/machgen";
import { lastExchangeWasLive, setupPolly, teardownPolly } from "../harness";

// Public pricebook, 2026-12-23: 5000 micros per image, no Generation Credit.
const IMAGE_MICROS = 5000;
const FLOOR_MICROS = 7_000_000;

// From `pnpm run gen:t2i-prompt -- --provider machgen --model Muse-Image-2.0
// --endpoint api.v0.generate --max-chars 700 --llm google` (2026-12-23).
const T2I_PROMPT =
  "Museum-grade 3D isometric model of @apicity/machgen v0.33.15 in dark basalt and polished copper. Central 2202L monolith labeled 'zod.ts' towers over three stepped plinths: 'types.ts 253L', 'machgen.ts 248L', 'index.ts 78L'. In the cliffside, 11 endpoint portals: 5 amber POST arches, 5 cyan GET gates, 1 DELETE sluice, beside 60 glowing HAR embrasures. Seven braided suspension bridges with 31 copper cables connect outward to seven bastions labeled 'i2i', 't2i', 'r2v', 't2v', 'v2v', 'i2v', 'tts'. Cinematic raking dawn sunlight through mist, ultra-detailed architectural diorama, dark slate base.";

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

describe("MachGen Muse Image 2.0", () => {
  // MachGen refuses an off-list size before it accepts a task, so this is free.
  it("refuses a 1024x768 text-to-image with HTTP 400", async () => {
    const ctx = setupPolly("machgen/muse-image-2-refused");
    try {
      const machgen = createMachGen({
        apiKey: process.env.MACHGEN_API_KEY ?? "test-key",
      });
      const payload: MachGenGenerateRequest = {
        model: "Muse-Image-2.0",
        task_type: "T2I",
        prompt: T2I_PROMPT,
        image_config: { width: 1024, height: 768 },
      };
      expect(machgen.api.v0.generate.schema.safeParse(payload).success).toBe(
        false
      );
      await expect(machgen.api.v0.generate(payload)).rejects.toMatchObject({
        status: 400,
        detail: expect.stringContaining(
          "Muse-Image-2.0 does not support T2I size=1024x768; allowed sizes: ["
        ),
      });
    } finally {
      await teardownPolly(ctx);
    }
  });

  it("generates one 1024x1024 image and bills the pricebook rate", async () => {
    const name = "machgen/muse-image-2-t2i";
    const ctx = setupPolly(name);
    const apiKey = process.env.MACHGEN_API_KEY ?? "test-key";
    const machgen = createMachGen({ apiKey, timeout: 120000 });
    const payload: MachGenGenerateRequest = {
      model: "Muse-Image-2.0",
      task_type: "T2I",
      prompt: T2I_PROMPT,
      image_config: { width: 1024, height: 1024 },
    };
    try {
      expect(machgen.api.v0.generate.schema.safeParse(payload).success).toBe(
        true
      );
      const estimate = computeEstimate({ provider: "machgen", payload });
      expect(estimate.warnings).toEqual([]);
      expect(Math.round(estimate.usd * 1e6)).toBe(IMAGE_MICROS);

      const before = await balance(apiKey);
      if (before - IMAGE_MICROS < FLOOR_MICROS) {
        throw new Error(
          `wallet ${before} micros would fall under ${FLOOR_MICROS} after this call`
        );
      }
      const task = await machgen.api.v0.generate(payload);
      expect(task.task_id).toBeTruthy();
      if (lastExchangeWasLive(name))
        console.log(`Accepted ${name}: ${task.task_id}`);
      let status = await machgen.api.v0.tasks(task.task_id);
      for (
        let attempt = 0;
        attempt < 240 && !["COMPLETED", "FAILED"].includes(status.status);
        attempt++
      ) {
        // Recorded polls replay at once; wait only after a live one. The
        // recorded image took 404 s.
        if (lastExchangeWasLive(name))
          await new Promise((resolve) => setTimeout(resolve, 5000));
        status = await machgen.api.v0.tasks(task.task_id);
      }
      const billing = await machgen.api.v0.tasks.billing(task.task_id);
      expect(status.status, status.error_msg ?? "task did not complete").toBe(
        "COMPLETED"
      );
      expect(status.metadata.model).toBe("Muse-Image-2.0");
      expect(status.task_output?.image).toMatch(/^https:\/\//);
      expect(billing.task_id).toBe(task.task_id);
      expect(billing.generation_cost_micros).toBe(IMAGE_MICROS);
      expect(billing.generation_credit_micros).toBe(0);
      expect(billing.net_cost_micros).toBe(IMAGE_MICROS);
    } finally {
      await teardownPolly(ctx);
    }
  }, 1300000);
});
