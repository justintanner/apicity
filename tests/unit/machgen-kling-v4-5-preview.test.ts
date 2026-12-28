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
// This account's model list and MachGen's free 400s, read 2026-12-23
// (ac-gdfuct, ac-roognj). The pricebook those recordings billed is in that
// file; the rates below are the 2026-12-28 re-read (ac-nedcqx).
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
  i2vWallet: Record<"before" | "after", { balance_micros: number }>;
  modelList: {
    surfaces: string[];
    maxPromptChars: number;
    i2v: { supportsLastFrame: boolean };
  };
};

// Public pricebook re-read 2026-12-28. Version 2, gross before 15% credit.
const pricebook = JSON.parse(
  readFileSync(
    "tests/fixtures/machgen-evidence/machgen-kling-v4-5-preview-pricebook-2026-12-28.json",
    "utf8"
  )
) as {
  asOf: string;
  prices: Array<{
    height: number;
    audio: boolean | null;
    has_input_video: boolean | null;
    task_type: string | null;
    unit: string;
    unit_price_micros: number;
    version: number;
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
const IMAGE = "https://example.com/cat.jpg";
const i2v = (
  video_config: Record<string, unknown>,
  overrides: Record<string, unknown> = {}
) => ({
  model: MODEL,
  task_type: "I2V",
  prompt: "The cat slowly blinks.",
  src_image_urls: [IMAGE],
  video_config: { height: 480, ...video_config },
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

  it("wires T2V and I2V with the model list's limits", () => {
    expect(evidence.modelList.surfaces).toEqual(["I2V", "T2V"]);
    expect(MACHGEN_VIDEO_MODEL_TASK_TYPES[MODEL]).toEqual(["T2V", "I2V"]);
    expect(Object.keys(MACHGEN_VIDEO_GRIDS[MODEL]!)).toEqual(["T2V", "I2V"]);
    expect(MACHGEN_VIDEO_GRIDS[MODEL]!.T2V!.promptChars!.ascii).toBe(
      evidence.modelList.maxPromptChars
    );
    expect(MACHGEN_VIDEO_GRIDS[MODEL]!.I2V!.endFrame).toBe(
      evidence.modelList.i2v.supportsLastFrame
    );
  });

  it("probed both tasks for free", () => {
    const tasks = evidence.probes.map((p) => p.label.split("-")[0]);
    expect(tasks.filter((t) => t === "i2v")).toHaveLength(21);
    expect(tasks.filter((t) => t !== "i2v")).toHaveLength(18);
    for (const { label, status } of evidence.probes)
      expect(status, label).toBe(400);
    expect(evidence.wallet.after).toEqual(evidence.wallet.before);
    expect(evidence.i2vWallet.after).toEqual(evidence.i2vWallet.before);
  });

  it("refuses each T2V request MachGen refused, for the same rule", () => {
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

  it("refuses each I2V request MachGen refused, for the same rule", () => {
    const d999 = `video_config.duration_secs: ${said("i2v-duration-480")}`;
    expect(said("i2v-duration-480")).toBe(
      said("t2v-duration-480").replace("T2V", "I2V")
    );
    for (const [label, path] of [
      ["i2v-height", "video_config.height"],
      ["i2v-height-720", "video_config.height"],
      // The image sets the ratio, so even adaptive is refused.
      ["i2v-ratio-16x9", "video_config.aspect_ratio"],
      ["i2v-ratio-adaptive", "video_config.aspect_ratio"],
      ["i2v-fps", "video_config.fps"],
      ["i2v-three-images", "src_image_urls"],
    ] as const)
      expect(issuesOf(label), label).toEqual([`${path}: ${said(label)}`, d999]);
    for (const label of [
      "i2v-duration-480",
      "i2v-duration-480-draft",
      "i2v-duration-1080",
      "i2v-audio",
      "i2v-both-ends",
      "i2v-lone-end",
      // Unlike T2V, MachGen does not check the prompt length before the
      // duration, so the schema leaves the documented 52,000 to it.
      "i2v-prompt-ascii-52000",
      "i2v-prompt-ascii-52001",
      "i2v-prompt-other-22000",
      "i2v-prompt-other-22001",
      "i2v-prompt-mixed-at",
      "i2v-prompt-mixed-over",
    ]) {
      expect(said(label), label).toBe(said("i2v-duration-480"));
      expect(issuesOf(label), label).toEqual([d999]);
    }
    expect(said("i2v-draft-1080")).toBe(`${MODEL} drafts require 480p`);
    expect(issuesOf("i2v-draft-1080")).toEqual([d999]);
    // MachGen reports the duration first; the schema also names the images.
    for (const [label, rule] of [
      ["i2v-no-image", "src_image_urls: "],
      ["i2v-keyframes-misaligned", "keyframe_indices: "],
    ] as const) {
      expect(said(label), label).toBe(said("i2v-duration-480"));
      const issues = issuesOf(label);
      expect(issues, label).toHaveLength(2);
      expect(issues, label).toContain(d999);
      expect(issues.join("\n"), label).toContain(rule);
    }
  });

  it("refuses R2V as MachGen does", () => {
    expect(said("r2v-task")).toBe(
      `${MODEL} does not support task_type=R2V; allowed task types: 'I2V', 'T2V'`
    );
    expect(
      errors(i2v({ duration_secs: 3 }, { task_type: "R2V" })).join()
    ).toContain(`${MODEL} does not support task_type=R2V`);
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

  it("accepts the I2V grid with a start frame, an end frame or both", () => {
    for (const height of [480, 1080])
      for (const duration_secs of [-1, 3, 45])
        for (const frames of [
          {},
          { keyframe_indices: [0] },
          { keyframe_indices: [-1] },
          { src_image_urls: [IMAGE, IMAGE] },
          { src_image_urls: [IMAGE, IMAGE], keyframe_indices: [0, -1] },
        ])
          expect(
            errors(i2v({ height, duration_secs, fps: 24 }, frames))
          ).toEqual([]);
    for (const duration_secs of [2, 46])
      expect(errors(i2v({ duration_secs }))).toHaveLength(1);
    expect(errors(i2v({ duration_secs: 3 }, { draft: true }))).toEqual([]);
  });
});

describe("MachGen Kling 4.5 Preview pricing", () => {
  const estimate = (payload: Record<string, unknown>, costHints?: CostHints) =>
    computeEstimate({ provider: "machgen", payload, costHints });

  it("matches every public pricebook row", () => {
    expect(pricebook.asOf).toBe("2026-12-28");
    expect(pricebook.prices.map((row) => row.height)).toEqual([480, 1080]);
    for (const row of pricebook.prices) {
      expect(row).toMatchObject({
        audio: null,
        has_input_video: null,
        task_type: null,
        unit: "PER_SECOND",
        version: 2,
        discount_percent: 0,
        generation_credit_percent: 15,
      });
      // The rows have no task-type axis, so I2V bills as T2V does.
      for (const payload of [
        t2v({ height: row.height, duration_secs: 10 }),
        i2v({ height: row.height, duration_secs: 10 }),
        i2v(
          { height: row.height, duration_secs: 10 },
          { src_image_urls: [IMAGE, IMAGE] }
        ),
        i2v(
          { height: row.height, duration_secs: 10 },
          { keyframe_indices: [-1] }
        ),
      ]) {
        const result = estimate(payload);
        expect(result.warnings).toEqual([]);
        expect(result.rateAsOf).toBe("2026-12-28");
        expect(Math.round(result.usd * 1e6)).toBe(10 * row.unit_price_micros);
      }
    }
    expect(MODEL_SLUGS.machgen[MODEL]).toBe("kling4p5");
    expect(MODEL_DISPLAY.machgen[MODEL]).toBe("Kling 4.5 Preview");
  });

  it("rounds a Smart length up to whole seconds", () => {
    // MachGen's docs: a 5.04 s draft bills 6 s, and so does its final.
    const smart = t2v({ duration_secs: -1 }, { draft: true });
    expect(estimate(smart, { durationSeconds: 5.04 }).usd).toBeCloseTo(
      6 * 0.066,
      10
    );
    expect(estimate(smart, { durationSeconds: 6 }).usd).toBeCloseTo(
      6 * 0.066,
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
      ).toBeCloseTo(6 * 0.246, 10);
  });

  it("fails closed on an unlisted height and on R2V", () => {
    for (const payload of [
      t2v({ height: 720, duration_secs: 3 }),
      i2v({ height: 720, duration_secs: 3 }),
      i2v({ duration_secs: 3 }, { task_type: "R2V" }),
    ]) {
      const result = estimate(payload);
      expect(result.usd).toBe(0);
      expect(result.warnings.length).toBeGreaterThan(0);
    }
  });
});
