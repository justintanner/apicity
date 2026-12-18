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

// Public pricebook, 2026-12-18: Eleven-v4 is 80 micros per character, with
// no discount and no Generation Credit, so "Hello." quotes 480 micros.
const QUOTE_MICROS = 480;
// The operator's MachGen wallet floor (spend rules, 2026-12-18).
const FLOOR_MICROS = 7_000_000;
// George, a premade voice that GET /api/v0/audio/voices?model=Eleven-v4&
// task_type=T2S listed for this account on 2026-12-18.
const VOICE = "JBFqnCBsd6RMkjVDRZzb";

interface Probe {
  label: string;
  request: Record<string, unknown> & { audio_config?: Record<string, unknown> };
  status: number;
  stage?: "body" | "admission";
  response?: string;
  outcome?: { status: string; net_cost_micros: number };
}
const evidence = JSON.parse(
  readFileSync(
    "tests/fixtures/machgen-evidence/machgen-eleven-v4-2026-12-18.json",
    "utf8"
  )
) as {
  modelList: Record<
    "T2S" | "T2D",
    {
      audio_config_fields: string[];
      max_prompt_chars: number;
      output_formats: string[];
    }
  >;
  voices: { voice_id: string }[];
  pricebook: { unit: string; unit_price_micros: number };
  wallet: Record<"before" | "after", { balance_micros: number }>;
  probes: Probe[];
};

const issues = (payload: unknown) => {
  const result = MachGenGenerateRequestSchema.safeParse(payload);
  return result.success
    ? []
    : result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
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

describe("MachGen Eleven-v4", () => {
  it("restates MachGen's Eleven-v4 speech rules", () => {
    for (const task of ["T2S", "T2D"] as const) {
      const listed = evidence.modelList[task];
      const surface = MACHGEN_SPEECH_SURFACES["Eleven-v4"]?.[task];
      expect(surface?.fields, task).toEqual(listed.audio_config_fields);
      expect(surface?.maxChars, task).toBe(listed.max_prompt_chars);
      expect(surface?.outputFormats, task).toEqual(listed.output_formats);
    }
    expect(evidence.voices.map((v) => v.voice_id)).toContain(VOICE);
    expect(evidence.pricebook).toMatchObject({
      unit: "PER_CHARACTER",
      unit_price_micros: 80,
    });
    // MachGen accepted one probe, which failed upstream unbilled, so the
    // wallet did not move.
    expect(evidence.wallet.after.balance_micros).toBe(
      evidence.wallet.before.balance_micros
    );
    const probe = (label: string) => {
      const found = evidence.probes.find((p) => p.label === label);
      expect(found, label).toBeDefined();
      return found!;
    };
    // A "+badnorm" probe paired its rule with apply_text_normalization
    // "bogus", a check MachGen runs later: drop the pairing to see the rule.
    const unpaired = (label: string) => {
      const { request } = probe(label);
      if (!label.endsWith("+badnorm")) return request;
      const config = { ...request.audio_config };
      expect(config.apply_text_normalization, label).toBe("bogus");
      delete config.apply_text_normalization;
      return { ...request, audio_config: config };
    };
    const restates = (label: string, path: string) => {
      const p = probe(label);
      expect(p.status, label).toBe(400);
      expect(issues(unpaired(label)), label).toEqual([
        `${path}: ${p.response}`,
      ]);
    };
    restates("t2s-no-audio-config", "audio_config");
    restates("t2d-no-audio-config", "audio_config");
    restates("t2s-empty-audio-config", "audio_config.voice_id");
    restates("t2s-bogus-format", "audio_config.output_format");
    restates("t2d-empty-audio-config", "audio_config.turns");
    restates("t2d-empty-turns", "audio_config.turns");
    restates("t2d-noturns+badnorm", "audio_config.turns");
    restates("t2s-turns+badnorm", "audio_config.turns");
    restates("t2s-style+badnorm", "audio_config.style");
    restates("t2s-speaker-boost+badnorm", "audio_config.use_speaker_boost");
    restates("t2s-temperature+badnorm", "audio_config.temperature");
    restates("t2s-prompt10001+badnorm", "prompt");
    restates("t2s-image-url+badnorm", "src_image_urls");
    restates("t2d-11voices+badnorm", "audio_config.turns");
    restates("t2d-text2001+badnorm", "audio_config.turns");
    restates("t2d-voiceid+badnorm", "audio_config.voice_id");
    restates("t2d-badformat+badnorm", "audio_config.output_format");
    // MachGen checks the voice first, then the format, then normalization.
    expect(probe("order-novoice-badformat").response).toBe(
      probe("t2s-empty-audio-config").response
    );
    expect(probe("order-badformat-badnorm").response).toBe(
      probe("t2s-bogus-format").response
    );
    // Field-level checks word these the schema library's way.
    expect(probe("t2s-bogus-normalization").response).toBe(
      "apply_text_normalization must be one of ['auto', 'on', 'off']; got 'bogus'"
    );
    expect(issues(probe("t2s-bogus-normalization").request)).toEqual([
      'audio_config.apply_text_normalization: Invalid option: expected one of "auto"|"on"|"off"',
    ]);
    expect(probe("t2d-turn-missing-voice")).toMatchObject({
      stage: "body",
      response: "audio_config.turns.0.voice_id: Field required",
    });
    expect(issues(probe("t2d-turn-missing-voice").request)).toEqual([
      "audio_config.turns.0.voice_id: Invalid input: expected string, received undefined",
    ]);
    // MachGen passes stability 5 to ElevenLabs, which rejects it unbilled;
    // the schema keeps the documented 0-1 range.
    expect(probe("t2s-stability-out-of-range")).toMatchObject({
      status: 200,
      outcome: { status: "FAILED", net_cost_micros: 0 },
    });
    expect(issues(probe("t2s-stability-out-of-range").request)).toEqual([
      "audio_config.stability: Too big: expected number to be <=1",
    ]);
    // MachGen does not check the voice id before normalization.
    expect(issues(unpaired("t2s-bogus-voice+badnorm"))).toEqual([]);
    expect(issues(unpaired("t2d-bogus-turn-voice+badnorm"))).toEqual([]);
    // 10000 characters and 10 voices are allowed.
    const t2s = probe("t2s-empty-audio-config").request;
    expect(
      issues({
        ...t2s,
        prompt: "a".repeat(10000),
        audio_config: { voice_id: VOICE },
      })
    ).toEqual([]);
    const voices = evidence.voices.slice(0, 10).map((v) => v.voice_id);
    expect(
      issues({
        model: "Eleven-v4",
        task_type: "T2D",
        prompt: "",
        audio_config: {
          turns: voices.map((voice_id) => ({ voice_id, text: "Hi" })),
        },
      })
    ).toEqual([]);
    // Eleven-v4 is a speech model only; the video and image models take no
    // speech task.
    expect(issues({ ...t2s, task_type: "T2V" })).toEqual([
      "task_type: Eleven-v4 supports only T2S and T2D",
    ]);
    expect(
      issues({ ...t2s, model: "Kling-v4", audio_config: { voice_id: VOICE } })
    ).toEqual(["task_type: Kling-v4 does not support T2S"]);
  });

  // A made-up model id is refused before any task is accepted.
  it("answers 400 for an unknown model", async () => {
    const ctx = setupPolly("machgen/eleven-v4-unknown-model");
    try {
      const machgen = createMachGen({
        apiKey: process.env.MACHGEN_API_KEY ?? "test-key",
      });
      const payload: MachGenGenerateRequest = {
        model: "Eleven-v0-Bogus",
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
          "Invalid model id: Eleven-v0-Bogus - check https://www.machgen.ai/docs/models for the full list of supported models",
      });
    } finally {
      await teardownPolly(ctx);
    }
  });

  it("speaks a six-character prompt and bills the per-character quote", async () => {
    const name = "machgen/eleven-v4-t2s";
    const ctx = setupPolly(name);
    const apiKey = process.env.MACHGEN_API_KEY ?? "test-key";
    const provider = createMachGen({ apiKey, timeout: 120000 });
    try {
      const payload: MachGenGenerateRequest = {
        model: "Eleven-v4",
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
      expect(status.status, status.error_msg ?? "task did not complete").toBe(
        "COMPLETED"
      );
      expect(status.metadata.model).toBe("Eleven-v4");
      expect(status.metadata.task_type).toBe("T2S");
      // A 0.72 s 44.1 kHz mono mp3 (read through api.v0.assets on
      // 2026-12-18).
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
