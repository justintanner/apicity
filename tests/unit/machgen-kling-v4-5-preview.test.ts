import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
  computeEstimate,
  type CostHints,
} from "@apicity/cost";
import {
  MACHGEN_VIDEO_GRIDS,
  MACHGEN_VIDEO_MODEL_TASK_TYPES,
  MachGenGenerateRequestSchema,
} from "@apicity/machgen/zod";

const MODEL = "Kling-v4.5-preview";
// This account's model list, the public pricebook and MachGen's free 400s,
// all read 2026-12-23 (ac-gdfuct).
const evidence = JSON.parse(
  readFileSync(
    "tests/fixtures/machgen-evidence/machgen-kling-v4-5-preview-2026-12-23.json",
    "utf8"
  )
) as {
  probes: Array<{
    label: string;
    promptRuns?: Array<[string, number]>;
    request: Record<string, unknown>;
    status: number;
    response: string;
  }>;
  wallet: Record<"before" | "after", { balance_micros: number }>;
  modelList: { surfaces: string[]; maxPromptChars: number };
  pricebook: Array<{
    height: number;
    audio: boolean | null;
    has_input_video: boolean | null;
    task_type: string | null;
    unit: string;
    unit_price_micros: number;
    discount_percent: number;
    generation_credit_percent: number;
  }>;
};

const errors = (request: Record<string, unknown>) => {
  const result = MachGenGenerateRequestSchema.safeParse(request);
  return result.success
    ? []
    : result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
};
const t2v = (
  video_config: Record<string, unknown>,
  overrides: Record<string, unknown> = {}
) => ({
  model: MODEL,
  task_type: "T2V",
  prompt: "A cat walks across a sunlit wooden floor.",
  video_config: { height: 480, aspect_ratio: "16:9", ...video_config },
  ...overrides,
});

describe("MachGen Kling 4.5 Preview contract", () => {
  const probe = (label: string) => {
    const found = evidence.probes.find((p) => p.label === label);
    expect(found, label).toBeDefined();
    return found!;
  };
  // MachGen lists allowed values in brackets; the schema's list has none.
  const said = (label: string) => probe(label).response.replace(/[[\]]/g, "");
  const issuesOf = (label: string) => {
    const { request, promptRuns } = probe(label);
    return errors({
      ...request,
      prompt: promptRuns
        ? promptRuns.map(([char, count]) => char.repeat(count)).join("")
        : request.prompt,
    });
  };

  it("wires T2V with the model list's limits", () => {
    expect(evidence.modelList.surfaces).toEqual(["I2V", "T2V"]);
    expect(MACHGEN_VIDEO_MODEL_TASK_TYPES[MODEL]).toEqual(["T2V"]);
    expect(Object.keys(MACHGEN_VIDEO_GRIDS[MODEL]!)).toEqual(["T2V"]);
    expect(MACHGEN_VIDEO_GRIDS[MODEL]!.T2V!.promptChars!.ascii).toBe(
      evidence.modelList.maxPromptChars
    );
  });

  it("refuses each request MachGen refused, for the same rule", () => {
    expect(evidence.probes).toHaveLength(18);
    for (const { label, status } of evidence.probes)
      expect(status, label).toBe(400);
    expect(evidence.wallet.after).toEqual(evidence.wallet.before);
    const d999 = `video_config.duration_secs: ${said("t2v-duration-480")}`;
    // MachGen reports its first failing check; the schema reports each rule.
    for (const label of ["t2v-height", "t2v-height-720"])
      expect(issuesOf(label), label).toEqual([
        `video_config.height: ${said(label)}`,
        d999,
      ]);
    expect(issuesOf("t2v-fps")).toEqual([
      `video_config.fps: ${said("t2v-fps")}`,
      d999,
    ]);
    // Neither ratio is in MachGen's shared enum, so the field refuses it.
    for (const label of ["t2v-ratio", "t2v-ratio-3x2"]) {
      expect(said(label), label).toContain("does not support T2V aspect_ratio");
      const issues = issuesOf(label);
      expect(issues, label).toHaveLength(1);
      expect(issues[0], label).toMatch(/^video_config\.aspect_ratio: /);
    }
    for (const label of [
      "t2v-duration-480",
      "t2v-duration-480-draft",
      "t2v-duration-1080",
      // MachGen does not check audio or dynamic_range before the duration.
      "t2v-audio",
      "t2v-hdr",
      // At the prompt limit: 52,000 ASCII, 22,000 other characters, or
      // 26,000 and 11,000 together.
      "t2v-prompt-ascii-52000",
      "t2v-prompt-other-22000",
      "t2v-prompt-mixed-at",
    ]) {
      expect(said(label), label).toBe(said("t2v-duration-480"));
      expect(issuesOf(label), label).toEqual([d999]);
    }
    for (const label of [
      "t2v-prompt-ascii-52001",
      "t2v-prompt-other-22001",
      "t2v-prompt-mixed-over",
    ]) {
      expect(said(label), label).toBe(
        "Prompt exceeds the combined character limit"
      );
      const [prompt, ...rest] = issuesOf(label);
      expect(prompt, label).toContain(`prompt: ${said(label)}: ${MODEL} T2V`);
      expect(rest, label).toEqual([d999]);
    }
    // The schema leaves the draft height to MachGen.
    expect(said("t2v-draft-1080")).toBe(`${MODEL} drafts require 480p`);
    expect(issuesOf("t2v-draft-1080")).toEqual([d999]);
  });

  it("refuses R2V as MachGen does, and I2V until it is wired", () => {
    expect(said("r2v-task")).toBe(
      `${MODEL} does not support task_type=R2V; allowed task types: 'I2V', 'T2V'`
    );
    for (const task_type of ["R2V", "I2V"])
      expect(
        errors(
          t2v(
            { duration_secs: 3 },
            { task_type, src_image_urls: ["https://example.com/cat.jpg"] }
          )
        ).join(),
        task_type
      ).toContain(`${MODEL} does not support task_type=${task_type}`);
  });

  it("accepts the whole grid, a draft and its final", () => {
    for (const height of [480, 1080])
      for (const duration_secs of [-1, 3, 45])
        for (const aspect_ratio of ["adaptive", "16:9", "21:9"])
          expect(
            errors(t2v({ height, duration_secs, aspect_ratio, fps: 24 }))
          ).toEqual([]);
    for (const duration_secs of [2, 46])
      expect(errors(t2v({ duration_secs }))).toHaveLength(1);
    expect(errors(t2v({ duration_secs: -1 }, { draft: true }))).toEqual([]);
    expect(
      errors(
        t2v(
          { height: 1080, duration_secs: -1 },
          { draft_source_task_id: "00000000-0000-4000-8000-000000000000" }
        )
      )
    ).toEqual([]);
  });
});

describe("MachGen Kling 4.5 Preview pricing", () => {
  const estimate = (payload: Record<string, unknown>, costHints?: CostHints) =>
    computeEstimate({ provider: "machgen", payload, costHints });

  it("matches every public pricebook row", () => {
    expect(evidence.pricebook.map((row) => row.height)).toEqual([480, 1080]);
    for (const row of evidence.pricebook) {
      expect(row).toMatchObject({
        audio: null,
        has_input_video: null,
        task_type: null,
        unit: "PER_SECOND",
        discount_percent: 0,
        generation_credit_percent: 0,
      });
      const result = estimate(t2v({ height: row.height, duration_secs: 10 }));
      expect(result.warnings).toEqual([]);
      expect(result.rateAsOf).toBe("2026-12-23");
      expect(Math.round(result.usd * 1e6)).toBe(10 * row.unit_price_micros);
    }
    expect(MODEL_SLUGS.machgen[MODEL]).toBe("kling4p5");
    expect(MODEL_DISPLAY.machgen[MODEL]).toBe("Kling 4.5 Preview");
  });

  it("rounds a Smart length up to whole seconds", () => {
    // MachGen's docs: a 5.04 s draft bills 6 s, and so does its final.
    const smart = t2v({ duration_secs: -1 }, { draft: true });
    expect(estimate(smart, { durationSeconds: 5.04 }).usd).toBeCloseTo(
      6 * 0.049,
      10
    );
    expect(estimate(smart, { durationSeconds: 6 }).usd).toBeCloseTo(
      6 * 0.049,
      10
    );
    const unknown = estimate(smart);
    expect(unknown.usd).toBe(0);
    expect(unknown.warnings.join()).toContain("costHints.durationSeconds");
  });

  it("prices a draft's final at 1080p", () => {
    for (const height of [480, 1080])
      expect(
        estimate(
          t2v({ height, duration_secs: 6 }, { draft_source_task_id: "draft" })
        ).usd
      ).toBeCloseTo(6 * 0.197, 10);
  });

  it("fails closed on an unlisted height and on unwired I2V", () => {
    for (const payload of [
      t2v({ height: 720, duration_secs: 3 }),
      t2v(
        { duration_secs: 3 },
        { task_type: "I2V", src_image_urls: ["https://example.com/cat.jpg"] }
      ),
    ]) {
      const result = estimate(payload);
      expect(result.usd).toBe(0);
      expect(result.warnings.length).toBeGreaterThan(0);
    }
  });
});
