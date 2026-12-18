import { appendFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import {
  createMachGen,
  MACHGEN_SPEECH_SURFACES,
  MachGenGenerateRequestSchema,
  type MachGenGenerateRequest,
} from "@apicity/machgen";
import { lastExchangeWasLive, setupPolly, teardownPolly } from "../harness";

// Public pricebook, 2026-12-18: Fish-Drama-3 is 50 micros per UTF-8 byte, with
// no discount and no Generation Credit, so "Hello." (6 bytes) quotes 300 micros.
const QUOTE_MICROS = 300;
// The operator's MachGen wallet floor (spend rules, 2026-12-18).
const FLOOR_MICROS = 7_000_000;
// Sarah, a premade voice that GET /api/v0/audio/voices?model=Fish-Drama-3&
// task_type=T2S listed for this account on 2026-12-18.
const VOICE = "933563129e564b19a115bedd57b7406a";

interface Probe {
  label: string;
  request: Record<string, unknown> & { audio_config?: Record<string, unknown> };
  status: number;
  stage?: "body" | "admission";
  response: string;
}
interface Evidence {
  modelList: Record<
    "T2S" | "T2D",
    {
      audio_config_fields: string[];
      max_prompt_chars: number;
      output_formats: string[];
    }
  >;
  taskTypes?: string[];
  voices: { voice_id: string }[];
  pricebook: { unit: string; unit_price_micros: number };
  wallet: Record<"before" | "after", { balance_micros: number }>;
  probes: Probe[];
}
const read = (name: string) =>
  JSON.parse(
    readFileSync(`tests/fixtures/machgen-evidence/${name}`, "utf8")
  ) as Evidence;
const evidence = read("machgen-fish-drama-3-2026-12-18.json");
// The same 41 request bodies, sent for Fish-S3-Pro earlier the same day.
const s3Pro = read("machgen-fish-s3-pro-2026-12-18.json");

const issues = (payload: unknown) => {
  const result = MachGenGenerateRequestSchema.safeParse(payload);
  return result.success
    ? []
    : result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
};
const asS3Pro = (text: string) =>
  text.replaceAll("Fish-Drama-3", "Fish-S3-Pro");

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

describe("MachGen Fish-Drama-3", () => {
  it("restates MachGen's Fish-Drama-3 speech rules", () => {
    for (const task of ["T2S", "T2D"] as const) {
      const listed = evidence.modelList[task];
      const surface = MACHGEN_SPEECH_SURFACES["Fish-Drama-3"]?.[task];
      expect(surface?.fields, task).toEqual(listed.audio_config_fields);
      expect(surface?.maxChars, task).toBe(listed.max_prompt_chars);
      expect(surface?.outputFormats, task).toEqual(listed.output_formats);
      expect(listed, task).toEqual(s3Pro.modelList[task]);
    }
    // AUDIO_EDIT is listed too, and not wrapped.
    expect(evidence.taskTypes).toEqual(["AUDIO_EDIT", "T2D", "T2S"]);
    expect(evidence.voices.map((v) => v.voice_id)).toContain(VOICE);
    expect(evidence.pricebook).toMatchObject({
      unit: "PER_UTF8_BYTE",
      unit_price_micros: 50,
    });
    expect(evidence.wallet.after.balance_micros).toBe(
      evidence.wallet.before.balance_micros
    );

    // MachGen answered every probe as it answered Fish-S3-Pro's, and the
    // local schema answers each request as it answers Fish-S3-Pro's.
    expect(evidence.probes.map((p) => p.label)).toEqual(
      s3Pro.probes.map((p) => p.label)
    );
    for (const p of evidence.probes) {
      const twin = s3Pro.probes.find((q) => q.label === p.label)!;
      expect(p.request, p.label).toEqual({
        ...twin.request,
        model: "Fish-Drama-3",
      });
      expect([p.status, p.stage], p.label).toEqual([twin.status, twin.stage]);
      if (p.label === "t2v-unsupported") continue;
      expect(asS3Pro(p.response), p.label).toBe(twin.response);
      expect(issues(p.request).map(asS3Pro), p.label).toEqual(
        issues(twin.request)
      );
    }

    const probe = (label: string) => {
      const found = evidence.probes.find((p) => p.label === label);
      expect(found, label).toBeDefined();
      return found!;
    };
    // A "+badnorm" probe paired its rule with apply_text_normalization
    // "bogus", a check MachGen runs later: drop the pairing to see the rule.
    const restates = (label: string, path: string) => {
      const p = probe(label);
      expect(p.status, label).toBe(400);
      expect(label.endsWith("+badnorm"), label).toBe(true);
      const config = { ...p.request.audio_config };
      expect(config.apply_text_normalization, label).toBe("bogus");
      delete config.apply_text_normalization;
      expect(issues({ ...p.request, audio_config: config }), label).toEqual([
        `${path}: ${p.response}`,
      ]);
    };
    restates("t2s-novoice+badnorm", "audio_config.voice_id");
    restates("t2s-prompt1001+badnorm", "prompt");
    restates("t2d-11voices+badnorm", "audio_config.turns");
    restates("t2d-21turns+badnorm", "audio_config.turns");
    restates("t2s-speed-low+badnorm", "audio_config.speed");
    restates("t2s-speed-high+badnorm", "audio_config.speed");
    restates("t2d-speed+badnorm", "audio_config.speed");

    // Fish-Drama-3 is a speech model only here; MachGen also lists AUDIO_EDIT.
    expect(probe("t2v-unsupported").response).toBe(
      "Fish-Drama-3 does not support task_type=T2V; allowed task types: ['AUDIO_EDIT', 'T2D', 'T2S']"
    );
    expect(issues(probe("t2v-unsupported").request)).toEqual([
      "task_type: Fish-Drama-3 supports only T2S and T2D",
    ]);
  });

  // A made-up model id is refused before any task is accepted.
  it("answers 400 for an unknown model", async () => {
    const ctx = setupPolly("machgen/fish-drama-3-unknown-model");
    try {
      const machgen = createMachGen({
        apiKey: process.env.MACHGEN_API_KEY ?? "test-key",
      });
      const payload: MachGenGenerateRequest = {
        model: "Fish-Drama-0",
        task_type: "T2S",
        prompt: "Hello.",
        audio_config: { voice_id: VOICE },
      };
      expect(machgen.api.v0.generate.schema.safeParse(payload).success).toBe(
        true
      );
      await expect(machgen.api.v0.generate(payload)).rejects.toMatchObject({
        status: 400,
        detail:
          "Invalid model id: Fish-Drama-0 - check https://www.machgen.ai/docs/models for the full list of supported models",
      });
    } finally {
      await teardownPolly(ctx);
    }
  });

  it("speaks a six-byte prompt and bills the per-UTF-8-byte quote", async () => {
    const name = "machgen/fish-drama-3-t2s";
    const ctx = setupPolly(name);
    const apiKey = process.env.MACHGEN_API_KEY ?? "test-key";
    const provider = createMachGen({ apiKey, timeout: 120000 });
    try {
      const payload: MachGenGenerateRequest = {
        model: "Fish-Drama-3",
        task_type: "T2S",
        prompt: "Hello.",
        audio_config: { voice_id: VOICE },
      };
      expect(provider.api.v0.generate.schema.safeParse(payload).success).toBe(
        true
      );
      const estimate = computeEstimate({ provider: "machgen", payload });
      expect(estimate.warnings).toEqual([]);
      expect(estimate.rateAsOf).toBe("2026-12-18");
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
        attempt < 60 && !["COMPLETED", "FAILED"].includes(status.status);
        attempt++
      ) {
        // Recorded polls replay at once; wait only after a live one.
        if (lastExchangeWasLive(name))
          await new Promise((resolve) => setTimeout(resolve, 3000));
        status = await provider.api.v0.tasks(task.task_id);
      }
      const billing = await provider.api.v0.tasks.billing(task.task_id);
      const after = await balance(apiKey);
      if (lastExchangeWasLive(name))
        console.log(
          `Completed ${name}: status=${status.status} billing=${JSON.stringify(billing)} before=${before} after=${after}`
        );
      expect(status.status, status.error_msg ?? "task did not complete").toBe(
        "COMPLETED"
      );
      expect(status.metadata.model).toBe("Fish-Drama-3");
      expect(status.metadata.task_type).toBe("T2S");
      expect(status.task_output?.audio).toBe(
        `https://api.machgen.ai/api/v0/assets/${task.task_id}`
      );
      expect(billing.task_id).toBe(task.task_id);
      expect(billing.generation_cost_micros).toBe(QUOTE_MICROS);
      expect(billing.generation_credit_micros).toBe(0);
      expect(billing.net_cost_micros).toBe(QUOTE_MICROS);
      expect(before - after).toBe(billing.net_cost_micros);
    } finally {
      await teardownPolly(ctx);
    }
  }, 600000);
});
