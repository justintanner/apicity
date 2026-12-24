import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MODEL_DISPLAY, MODEL_SLUGS, computeEstimate } from "@apicity/cost";
import {
  MACHGEN_I2I_MAX_IMAGES,
  MACHGEN_IMAGE_SURFACES,
  MachGenGenerateRequestSchema,
} from "@apicity/machgen";

const MODEL = "Muse-Image-2.0";
const TASKS = ["T2I", "I2I"] as const;
// This account's model list, the public pricebook, the docs and MachGen's
// free 400s, all read 2026-12-23 (ac-2u3qvl).
const evidence = JSON.parse(
  readFileSync(
    "tests/fixtures/machgen-evidence/machgen-muse-image-2-2026-12-23.json",
    "utf8"
  )
) as {
  wallet: Record<"before" | "after", { balance_micros: number }>;
  contract: { i2iMaxInputImages: number };
  modelList: Record<
    (typeof TASKS)[number],
    {
      aspect_ratios: string[];
      sizes: [number, number][];
      image_qualities: string[];
      image_complexities: string[];
      image_backgrounds: string[];
      output_formats: string[];
      default_output_format: string | null;
      supports_auto_image_size: boolean;
      supports_image_mask: boolean;
      supports_image_markup: boolean;
      image_continuation: unknown;
      max_input_images: number | null;
      max_image_outputs: number;
    }
  >;
  pricebook: {
    unit: string;
    unit_price_micros: number;
    discount_percent: number;
    generation_credit_percent: number;
  };
  probes: Array<{
    label: string;
    request: Record<string, unknown>;
    status: number;
    response: string;
  }>;
  recordedReceipt: { generation_cost_micros: number };
};

const sources = (count: number) =>
  Array.from({ length: count }, (_, i) => `https://example.com/${i}.jpg`);
const t2i = (
  image_config: Record<string, unknown>,
  overrides: Record<string, unknown> = {}
) => ({
  model: MODEL,
  task_type: "T2I",
  prompt: "A copper observatory on a basalt cliff at dawn.",
  image_config,
  ...overrides,
});
const errors = (request: Record<string, unknown>) => {
  const result = MachGenGenerateRequestSchema.safeParse(request);
  return result.success ? [] : result.error.issues.map((i) => i.message);
};
/** MachGen lists sizes as [(1568, 672), ...]; the schema as 1568x672, ... */
const said = (response: string) =>
  response.replace(/\((\d+), (\d+)\)/g, "$1x$2").replace(/[[\]]/g, "");
const probe = (label: string) => {
  const found = evidence.probes.find((p) => p.label === label);
  expect(found, label).toBeDefined();
  return found!;
};

describe("MachGen Muse Image 2.0 contract", () => {
  const surfaces = MACHGEN_IMAGE_SURFACES[MODEL];

  it.each(TASKS)("matches the model list's %s settings and sizes", (task) => {
    const row = evidence.modelList[task];
    const { sizes, ...settings } = surfaces[task];
    expect(settings).toEqual({
      qualities: row.image_qualities,
      complexities: row.image_complexities,
      backgrounds: row.image_backgrounds,
      outputFormats: row.output_formats,
      autoSize: row.supports_auto_image_size,
      mask: row.supports_image_mask,
      markup: row.supports_image_markup,
      continuation: row.image_continuation !== null,
      safetyIdentifier: false,
      maxImageOutputs: row.max_image_outputs,
    });
    expect(row.default_output_format).toBeNull();
    const pairs = Object.values(sizes!).flat();
    expect(pairs).toHaveLength(20);
    expect(new Set(pairs.map(String))).toEqual(new Set(row.sizes.map(String)));
    expect(new Set(Object.keys(sizes!))).toEqual(new Set(row.aspect_ratios));
    for (const [ratio, [oneK, twoK]] of Object.entries(sizes!)) {
      const [w, h] = ratio.split(":").map(Number);
      expect(oneK![0] * h!, ratio).toBe(oneK![1] * w!);
      expect(twoK, ratio).toEqual([oneK![0] * 2, oneK![1] * 2]);
    }
  });

  it("caps edits at the model list's source images", () => {
    const cap = MACHGEN_I2I_MAX_IMAGES[MODEL]!;
    expect(cap).toBe(evidence.modelList.I2I.max_input_images);
    expect(cap).toBe(evidence.contract.i2iMaxInputImages);
    const edit = (count: number) =>
      errors(
        t2i(
          { width: 1024, height: 1024 },
          { task_type: "I2I", src_image_urls: sources(count) }
        )
      );
    expect(edit(1)).toEqual([]);
    expect(edit(cap)).toEqual([]);
    expect(edit(cap + 1)).toEqual([
      `${MODEL} I2I accepts at most ${cap} source images; got ${cap + 1}`,
    ]);
  });

  it("accepts every listed pair, with or without its ratio", () => {
    for (const task of TASKS)
      for (const [aspect_ratio, pairs] of Object.entries(surfaces[task].sizes!))
        for (const [width, height] of pairs)
          for (const config of [
            { width, height },
            { width, height, aspect_ratio },
            { height, aspect_ratio },
          ])
            expect(
              errors(
                t2i(config, { task_type: task, src_task_ids: ["previous"] })
              ),
              JSON.stringify(config)
            ).toEqual([]);
    // A height alone is a square.
    expect(errors(t2i({ height: 1024 }))).toEqual([]);
    expect(errors(t2i({ height: 2048 }))).toEqual([]);
  });

  it("probed both tasks for free", () => {
    expect(evidence.probes).toHaveLength(22);
    for (const { label, status } of evidence.probes)
      expect(status, label).toBe(400);
    expect(evidence.wallet.after).toEqual(evidence.wallet.before);
  });

  it("refuses each request MachGen refused, for the same rule", () => {
    // Every other probe carries this second fault, which kept it free.
    const noSource = "I2I requires a source image or source task";
    const auto = probe("A01-t2i-auto-size").response;
    for (const label of ["A01-t2i-auto-size", "A07-t2i-seed-auto-size"])
      expect(errors(probe(label).request), label).toEqual([auto]);
    for (const label of [
      "A02-t2i-n2-auto-size",
      "A06-t2i-safety-identifier-auto-size",
    ]) {
      const { request, response } = probe(label);
      expect(errors(request).sort(), label).toEqual([response, auto].sort());
    }
    for (const field of [
      "A03-t2i-output-format-png-auto-size",
      "A04-t2i-background-transparent-auto-size",
      "A05-t2i-quality-low-auto-size",
    ]) {
      const { request, response } = probe(field);
      expect(errors(request), field).toEqual([
        response.replace("allowed: []", "allowed: none"),
        auto,
      ]);
    }
    // MachGen passed these sizes and stopped at the missing source.
    for (const label of [
      "B01-i2i-no-source",
      "B04-i2i-no-source-height-only",
      "C02-i2i-no-source-height-2048",
      "C04-i2i-no-source-720-ratio-16-9",
      "C06-i2i-no-source-2k-ratio-21-9",
    ]) {
      expect(probe(label).response, label).toContain("got 0");
      expect(errors(probe(label).request), label).toEqual([noSource]);
    }
    for (const label of [
      "B02-i2i-no-source-off-list-pair",
      "B03-i2i-no-source-height-999",
      "C05-i2i-no-source-pair-and-other-ratio",
    ]) {
      const { request, response } = probe(label);
      expect(errors(request).map(said).map(sortSizes), label).toEqual([
        noSource,
        sortSizes(said(response)),
      ]);
    }
    const pair = probe("C08-t2i-off-list-pair");
    expect(errors(pair.request).map(sortSizes)).toEqual([
      sortSizes(said(pair.response)),
    ]);
    // MachGen names the width it worked out; the schema names the request.
    for (const [label, asked, derived] of [
      ["B05-i2i-no-source-ratio-mismatch", "1024 at 16:9", "1821x1024"],
      ["B06-i2i-no-source-ratio-bogus", "1024 at 7:3", "2390x1024"],
      ["C01-i2i-no-source-height-720", "720 at 1:1", "720x720"],
      ["C03-i2i-no-source-height-1280", "1280 at 1:1", "1280x1280"],
    ] as const) {
      const { request, response } = probe(label);
      const [height, ratio] = asked.split(" at ");
      expect(response, label).toContain(`does not support I2I size=${derived}`);
      const issues = errors(request);
      expect(issues, label).toHaveLength(2);
      expect(issues[1], label).toContain(
        `${MODEL} does not support I2I height=${height} at aspect_ratio='${ratio}'; allowed sizes: `
      );
    }
    const mask = probe("B07-i2i-no-source-mask");
    expect(errors(mask.request)).toEqual([noSource, mask.response]);
    const eleven = probe("C07-i2i-11-sources");
    expect(eleven.response).toBe(
      `${MODEL} I2I accepts 1 to 10 input images; got 11`
    );
    expect(errors(eleven.request)).toEqual([
      `${MODEL} I2I accepts at most 10 source images; got 11`,
    ]);
  });

  it("refuses markup, continuation and video tasks", () => {
    const edit = (overrides: Record<string, unknown>) =>
      errors(
        t2i(
          { width: 1024, height: 1024 },
          { task_type: "I2I", src_image_urls: sources(1), ...overrides }
        )
      );
    expect(edit({ src_markup_url: "https://example.com/m.png" })).toEqual([
      "This model and task type do not support image markup",
    ]);
    expect(edit({ continuation_task_id: "previous" })).toEqual([
      "This model and task type do not support image continuation",
    ]);
    expect(
      errors({
        model: MODEL,
        task_type: "T2V",
        prompt: "A cat.",
        video_config: { height: 720, duration_secs: 4 },
      })
    ).toContain(`${MODEL} supports only T2I and I2I`);
  });
});

/** Puts the sizes a message lists in one order; MachGen groups them by tier. */
function sortSizes(message: string) {
  const [head, sizes] = message.split("allowed sizes: ");
  return sizes === undefined
    ? message
    : `${head}allowed sizes: ${sizes.split(", ").sort().join(", ")}`;
}

describe("MachGen Muse Image 2.0 pricing", () => {
  const estimate = (request: Record<string, unknown>) =>
    computeEstimate({ provider: "machgen", payload: request });
  const micros = evidence.pricebook.unit_price_micros;

  it("bills one flat rate per image, whatever the size or sources", () => {
    expect(evidence.pricebook).toMatchObject({
      unit: "PER_IMAGE",
      unit_price_micros: 5000,
      discount_percent: 0,
      generation_credit_percent: 0,
    });
    for (const request of [
      t2i({ width: 1024, height: 1024 }),
      t2i({ width: 3136, height: 1344 }),
      t2i({ height: 720, aspect_ratio: "16:9" }, { n: 1 }),
      t2i({ height: 1024 }, { task_type: "I2I", src_image_urls: sources(10) }),
    ]) {
      const result = estimate(request);
      expect(result.warnings).toEqual([]);
      expect(Math.round(result.usd * 1e6)).toBe(micros);
      expect(result.rateAsOf).toBe("2026-12-23");
    }
    expect(evidence.recordedReceipt.generation_cost_micros).toBe(micros);
  });

  it("declines requests MachGen refuses", () => {
    for (const [overrides, phrase] of [
      [{ n: 2 }, "image count"],
      [{ n: 0 }, "integer from 1 to 10"],
      [{ task_type: "T2V" }, ""],
      [{ image_config: { size_mode: "auto" } }, ""],
    ] as const) {
      const result = estimate(
        t2i({ width: 1024, height: 1024 }, { ...overrides })
      );
      expect(result.usd, JSON.stringify(overrides)).toBe(0);
      expect(result.warnings.length).toBeGreaterThan(0);
      expect(result.warnings.join(" ")).toContain(phrase);
    }
  });

  it("names the model apart from Muse Image 1 and Muse Video 2", () => {
    expect(MODEL_SLUGS.machgen[MODEL]).toBe("musei2");
    expect(MODEL_DISPLAY.machgen[MODEL]).toBe("Muse Image 2");
    expect(MODEL_SLUGS.fal["meta/muse-image/text-to-image"]).toBe("muse");
    expect(MODEL_SLUGS.fal["meta/muse-video-2/text-to-video"]).toBe("musev2");
  });
});
