import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  MACHGEN_I2I_MAX_IMAGES,
  MACHGEN_IMAGE_MODELS,
  MachGenGenerateRequestSchema,
} from "@apicity/machgen";
import { computeEstimate, PRICING, type CostHints } from "@apicity/cost";

const tokenEvidence = JSON.parse(
  readFileSync(
    "tests/fixtures/machgen-evidence/machgen-gpt-image-2-6-2026-11-18.json",
    "utf8"
  )
) as {
  contract: { models: Record<string, { i2i: { maxInputImages: number } }> };
  examples: {
    label: string;
    task_type: string;
    width: number;
    height: number;
    quality: string;
    references: number;
    discountedMicros: number;
  }[];
};
const tokenModels = MACHGEN_IMAGE_MODELS.filter((id) =>
  Object.hasOwn(tokenEvidence.contract.models, id)
);

const payload = {
  model: "GPT-Image-2",
  task_type: "T2I",
  prompt: "A red circle.",
  image_config: { width: 1280, height: 544 },
  optimization_level: "EXPRESS",
};
const parse = (overrides: Record<string, unknown>) =>
  MachGenGenerateRequestSchema.safeParse({ ...payload, ...overrides });
const sources = (count: number) =>
  Array.from({ length: count }, (_, i) => `https://example.com/${i}.jpg`);
const estimate = (overrides: Record<string, unknown> = {}) =>
  computeEstimate({
    provider: "machgen",
    payload: { ...payload, ...overrides },
  });

describe("MachGen image tasks", () => {
  it.each(MACHGEN_IMAGE_MODELS)(
    "accepts T2I and I2I for %s without video config",
    (model) => {
      // Every model takes this size; Muse Image 2.0 takes only listed ones.
      const image_config = { width: 1024, height: 1024 };
      expect(parse({ model, image_config }).success).toBe(true);
      expect(
        parse({
          model,
          image_config,
          task_type: "I2I",
          src_image_urls: ["https://example.com/cat.jpg"],
        }).success
      ).toBe(true);
      expect(
        parse({
          model,
          image_config,
          task_type: "I2I",
          src_task_ids: ["previous-image"],
        }).success
      ).toBe(true);
      expect(
        parse({
          model,
          task_type: "T2V",
          video_config: { height: 720, duration_secs: 3 },
        }).success
      ).toBe(false);
    }
  );
  it.each([...MACHGEN_IMAGE_MODELS, "Acme-Image-v9"])(
    "refuses more than 3 src_video_urls on %s T2I and I2I payloads, leaving 3 unchanged",
    (model) => {
      const image_config = { width: 1024, height: 1024 };
      const videos = (count: number) =>
        Array.from({ length: count }, (_, i) => `https://example.com/${i}.mp4`);
      for (const task_type of ["T2I", "I2I"] as const) {
        const base = {
          model,
          task_type,
          image_config,
          ...(task_type === "I2I" ? { src_image_urls: sources(1) } : {}),
        };
        expect(
          parse({ ...base, src_video_urls: videos(3) }).success,
          `${model} ${task_type} 3 videos`
        ).toBe(true);
        const refused = parse({ ...base, src_video_urls: videos(4) });
        expect(refused.success, `${model} ${task_type} 4 videos`).toBe(false);
        if (!refused.success) {
          expect(
            refused.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`)
          ).toEqual([
            `src_video_urls: ${task_type} accepts at most 3 source videos; got 4`,
          ]);
        }
      }
    }
  );
  it("requires the appropriate config and a source for edits", () => {
    expect(parse({ image_config: undefined }).success).toBe(false);
    expect(parse({ image_config: { width: 1280 } }).success).toBe(false);
    expect(parse({ image_config: { height: 0 } }).success).toBe(false);
    expect(parse({ task_type: "I2I" }).success).toBe(false);
    expect(
      parse({
        task_type: "I2I",
        src_image_urls: ["data:image/png;base64,AA=="],
      }).success
    ).toBe(false);
    expect(parse({ model: "MiniMax-H3" }).success).toBe(false);
    expect(parse({ model: "MiniMax-H3", task_type: "T2V" }).success).toBe(
      false
    );
    expect(
      parse({
        model: "MiniMax-H3",
        task_type: "T2V",
        video_config: { height: 480, duration_secs: 1 },
      }).success
    ).toBe(true);
  });
  it("pins each I2I source cap to MachGen's capability contract", () => {
    const evidence = JSON.parse(
      readFileSync(
        "tests/fixtures/machgen-evidence/machgen-image-caps-2026-11-01.json",
        "utf8"
      )
    ) as { contract: Record<string, { i2i: { maxInputImages: number } }> };
    expect(MACHGEN_I2I_MAX_IMAGES).toEqual({
      ...Object.fromEntries(
        Object.entries({
          ...evidence.contract,
          ...Object.fromEntries(
            tokenModels.map((id) => [id, tokenEvidence.contract.models[id]!])
          ),
        }).map(([model, entry]) => [model, entry.i2i.maxInputImages])
      ),
      // Registered 2026-11-20 from the Seedream 5.5 docs page.
      "Seedream-5.5": 10,
      // Registered 2026-12-07 from GET /api/v0/models and /generate contract.
      "MAI-Image-2.7": 5,
      "MAI-Image-2.7-Flash": 5,
      // Registered 2026-12-23, pinned in machgen-muse-image-2.test.ts.
      "Muse-Image-2.0": 10,
    });
    expect(Object.keys(MACHGEN_I2I_MAX_IMAGES)).toEqual([
      ...MACHGEN_IMAGE_MODELS,
    ]);
  });
  it("prices Seedream 5.5 from the 2026-11-20 docs page", () => {
    const quote = (overrides: Record<string, unknown>) =>
      estimate({
        model: "Seedream-5.5",
        optimization_level: undefined,
        image_config: { height: 1024 },
        ...overrides,
      });
    const one = quote({
      task_type: "I2I",
      src_image_urls: ["https://example.com/cat.jpg"],
    });
    expect(one.warnings).toEqual([]);
    expect(one.usd).toBeCloseTo(0.028, 6);
    expect(one.rateAsOf).toBe("2026-11-20");
    expect(
      quote({ image_config: { width: 1024, height: 1024 } }).usd
    ).toBeCloseTo(0.02, 6);
    expect(quote({ image_config: { height: 1536 } }).usd).toBeCloseTo(0.02, 6);
    expect(quote({ image_config: { height: 2048 } }).usd).toBeCloseTo(0.035, 6);
    expect(
      quote({
        image_config: { width: 2541, height: 1024 },
        image_output: { layers: { max_images: 2 } },
      }).usd
    ).toBeCloseTo(0.07, 6);
    expect(
      quote({
        task_type: "I2I",
        src_image_urls: [
          "https://example.com/a.jpg",
          "https://example.com/b.jpg",
        ],
      }).usd
    ).toBeCloseTo(0.036, 6);
    for (const [overrides, phrase] of [
      [{ image_config: { size_mode: "auto" } }, "automatic image size"],
      [{ image_config: { width: 100, height: 100 } }, "pixel range"],
      [{ image_config: { height: 720 } }, "square preset"],
      [{ task_type: "I2I", src_image_urls: [] }, "I2I requires a source"],
      [{ src_task_ids: ["previous"] }, "src_task_ids"],
      [{ image_output: { layers: { count: 2 } } }, "layers.max_images"],
    ] as const) {
      const result = quote(overrides);
      expect(result.usd, phrase).toBe(0);
      expect(result.warnings.join(" "), phrase).toContain(phrase);
    }
  });
  it("prices MAI-Image-2.7 from declared token usage and fails closed without hints", () => {
    const maiEvidence = JSON.parse(
      readFileSync(
        "tests/fixtures/machgen-evidence/machgen-mai-image-2-7-2026-12-07.json",
        "utf8"
      )
    ) as {
      recordedReceipt: {
        usage: {
          num_input_text_tokens: number;
          num_input_image_tokens: number;
          num_output_tokens: number;
        };
        generation_cost_micros: number;
      };
      recordedT2iReceipt: {
        usage: {
          num_input_text_tokens: number;
          num_input_image_tokens: number;
          num_output_tokens: number;
        };
        generation_cost_micros: number;
      };
    };
    const quote = (overrides: Record<string, unknown>, costHints?: CostHints) =>
      computeEstimate({
        provider: "machgen",
        payload: {
          model: "MAI-Image-2.7",
          task_type: "I2I",
          prompt: "A watercolor cat.",
          image_config: { width: 1024, height: 1024 },
          src_image_urls: ["https://example.com/cat.jpg"],
          ...overrides,
        },
        ...(costHints ? { costHints } : {}),
      });

    const { usage, generation_cost_micros } = maiEvidence.recordedReceipt;
    const recorded = quote(
      {},
      {
        inputTokens: usage.num_input_text_tokens + usage.num_input_image_tokens,
        imageInputTokens: usage.num_input_image_tokens,
        imageOutputTokens: usage.num_output_tokens,
        outputTokens: usage.num_output_tokens,
      }
    );
    expect(recorded.warnings).toEqual([]);
    expect(recorded.rateAsOf).toBe("2026-12-07");
    expect(Math.round(recorded.usd * 1e6)).toBe(generation_cost_micros);

    const t2iReceipt = maiEvidence.recordedT2iReceipt;
    const t2i = quote(
      { task_type: "T2I", src_image_urls: undefined },
      {
        inputTokens:
          t2iReceipt.usage.num_input_text_tokens +
          t2iReceipt.usage.num_input_image_tokens,
        imageInputTokens: t2iReceipt.usage.num_input_image_tokens,
        imageOutputTokens: t2iReceipt.usage.num_output_tokens,
        outputTokens: t2iReceipt.usage.num_output_tokens,
      }
    );
    expect(t2i.warnings).toEqual([]);
    expect(t2i.rateAsOf).toBe("2026-12-07");
    expect(Math.round(t2i.usd * 1e6)).toBe(t2iReceipt.generation_cost_micros);

    for (const [overrides, costHints, phrase] of [
      [{}, undefined, "costHints.inputTokens"],
      [{}, { inputTokens: 100, imageInputTokens: 50 }, "costHints.inputTokens"],
      [
        {},
        { inputTokens: 100, imageInputTokens: 101, imageOutputTokens: 1024 },
        "cannot exceed costHints.inputTokens",
      ],
      [
        {},
        { inputTokens: -1, imageInputTokens: 0, imageOutputTokens: 1024 },
        "non-negative integers",
      ],
      [
        {},
        { inputTokens: 10.5, imageInputTokens: 0, imageOutputTokens: 1024 },
        "non-negative integers",
      ],
      [
        {},
        {
          inputTokens: 100,
          imageInputTokens: 0,
          imageOutputTokens: 1024,
          outputTokens: 1000,
        },
        "cannot exceed costHints.outputTokens",
      ],
      [
        {},
        {
          inputTokens: 100,
          imageInputTokens: 0,
          imageOutputTokens: 1024,
          outputTokens: 1030,
        },
        "must equal costHints.imageOutputTokens",
      ],
      [
        { task_type: "T2V" },
        { inputTokens: 20, imageInputTokens: 0, imageOutputTokens: 1024 },
        "task_type must be T2I or I2I",
      ],
    ] as const) {
      const result = quote(overrides, costHints);
      expect(result.usd, phrase).toBe(0);
      expect(result.warnings.join(" "), phrase).toContain(phrase);
    }
  });
  it("matches every captured image pricebook row for both task types", () => {
    const evidence = JSON.parse(
      readFileSync(
        "tests/fixtures/machgen-evidence/machgen-image-pricebook-2026-10-30.json",
        "utf8"
      )
    ) as {
      prices: {
        model: string;
        width: number | null;
        height: number;
        optimization_level: string | null;
        unit_price_micros: number;
      }[];
    };
    expect(new Set(evidence.prices.map((row) => row.model))).toEqual(
      new Set(
        Object.entries(PRICING.machgen)
          .filter(
            ([id, row]) =>
              id !== "Seedream-5.5" &&
              id !== "Muse-Image-2.0" &&
              row.kind === "perUnit" &&
              row.unit === "images"
          )
          .map(([id]) => id)
      )
    );
    for (const row of evidence.prices) {
      for (const task_type of ["T2I", "I2I"]) {
        const result = estimate({
          model: row.model,
          task_type,
          image_config: {
            height: row.height,
            ...(row.width ? { width: row.width } : {}),
          },
          optimization_level: row.optimization_level ?? undefined,
        });
        expect(result.usd).toBeCloseTo(row.unit_price_micros / 1e6, 8);
        expect(result.warnings).toEqual([]);
      }
    }
  });
  it.each(tokenModels)(
    "explains unresolved token estimates for %s",
    (model) => {
      const config = { width: 1280, height: 720 };
      const settings = { quality: "low" };
      const cases: [Record<string, unknown>, string][] = [
        [{ task_type: "R2V" }, "task_type"],
        [{ image_output: undefined }, "quality"],
        [{ image_output: { quality: "auto" } }, "quality"],
        [{ image_output: { quality: "other" } }, "quality"],
        [{ image_config: { ...config, size_mode: "auto" } }, "image_config"],
        ...[
          { height: 720 },
          { width: 1281, height: 720 },
          { width: 1280, height: 720.5 },
          { width: 4096, height: 2048 },
          { width: 1280, height: 160 },
          { width: 640, height: 640 },
          { width: 3072, height: 3072 },
          { width: -1024, height: -1024 },
        ].map((image_config): [Record<string, unknown>, string] => [
          { image_config },
          "image_config",
        ]),
        [{ image_output: { ...settings, output_format: "gif" } }, "GIF"],
        [
          { image_output: { ...settings, partial_images: 1 } },
          "partial_images",
        ],
        [{ continuation_task_id: "previous" }, "continuation_task_id"],
        [{ src_task_ids: ["previous"] }, "src_task_ids"],
        [{ task_type: "I2I" }, "src_image_urls"],
        [{ src_image_urls: sources(1) }, "src_image_urls"],
      ];
      for (const [overrides, reason] of cases) {
        const result = estimate({
          model,
          image_config: config,
          image_output: settings,
          ...overrides,
        });
        expect(result.usd).toBe(0);
        expect(result.warnings).toEqual([expect.stringContaining(reason)]);
      }
    }
  );
  it("defaults GPT Image 2 to high quality and declines unknown prices", () => {
    expect(estimate().usd).toBe(0.001385);
    expect(estimate({ optimization_level: undefined }).usd).toBe(0.048);
    for (const overrides of [
      { optimization_level: "FAST" },
      { image_config: { height: 544 } },
      { image_config: { width: 1, height: 1 } },
      { task_type: "T2V" },
    ]) {
      expect(estimate(overrides).warnings.length).toBeGreaterThan(0);
    }
  });

  it("multiplies GPT Image 2.x estimates by top-level n and fails closed on invalid counts", () => {
    const gpt2N2 = estimate({ n: 2 });
    expect(gpt2N2.warnings).toEqual([]);
    expect(gpt2N2.breakdown.units).toBe(2);
    expect(gpt2N2.usd).toBeCloseTo(2 * 0.001385, 8);

    const gpt2N10 = estimate({ n: 10, optimization_level: undefined });
    expect(gpt2N10.warnings).toEqual([]);
    expect(gpt2N10.breakdown.units).toBe(10);
    expect(gpt2N10.usd).toBeCloseTo(10 * 0.048, 8);

    for (const model of ["GPT-Image-2.5-Sunburst", "GPT-Image-2.5-Flare"]) {
      const one = estimate({ model, optimization_level: undefined });
      const two = estimate({ model, optimization_level: undefined, n: 2 });
      expect(two.warnings).toEqual([]);
      expect(two.breakdown.units).toBe(2);
      expect(two.usd).toBeCloseTo(one.usd * 2, 8);
    }

    for (const model of tokenModels) {
      const t2iOne = estimate({
        model,
        optimization_level: undefined,
        image_config: { width: 1280, height: 720 },
        image_output: { quality: "low" },
      });
      const t2iTwo = estimate({
        model,
        optimization_level: undefined,
        image_config: { width: 1280, height: 720 },
        image_output: { quality: "low" },
        n: 2,
      });
      expect(t2iTwo.warnings).toEqual([]);
      expect(t2iTwo.usd).toBeCloseTo(t2iOne.usd * 2, 8);

      const i2iOne = estimate({
        model,
        task_type: "I2I",
        src_image_urls: sources(1),
        optimization_level: undefined,
        image_config: { width: 720, height: 1280 },
        image_output: { quality: "low" },
      });
      const i2iTwo = estimate({
        model,
        task_type: "I2I",
        src_image_urls: sources(1),
        optimization_level: undefined,
        image_config: { width: 720, height: 1280 },
        image_output: { quality: "low" },
        n: 2,
      });
      expect(i2iTwo.warnings).toEqual([]);
      expect(i2iTwo.usd).toBeCloseTo(i2iOne.usd * 2, 8);
      expect(i2iTwo.breakdown.extraUsd).toBeCloseTo(
        (i2iOne.breakdown.extraUsd ?? 0) * 2,
        8
      );

      for (const [overrides, phrase] of [
        [
          { image_output: { quality: "low", output_format: "svg" }, n: 2 },
          "image count",
        ],
        [
          { image_output: { quality: "low", layers: { max_images: 2 } }, n: 2 },
          "n=1",
        ],
        [
          { image_output: { quality: "low", max_images: 2 }, n: 2 },
          "image_output.max_images",
        ],
      ] as const) {
        const refused = estimate({
          model,
          optimization_level: undefined,
          image_config: { width: 1280, height: 720 },
          ...overrides,
        });
        expect(refused.usd, `${model} ${phrase}`).toBe(0);
        expect(refused.warnings.join(" "), `${model} ${phrase}`).toContain(
          phrase
        );
      }
    }

    for (const badN of [0, -1, 11, 1.5, "2"]) {
      const res = estimate({ n: badN });
      expect(res.usd, `n=${String(badN)}`).toBe(0);
      expect(res.warnings.join(" "), `n=${String(badN)}`).toContain(
        "integer from 1 to 10"
      );
    }

    // Surfaces with max_image_outputs === 1 accept n: 1 and fail closed on n > 1.
    for (const model of ["Nano-Banana-2", "Nano-Banana-2.1"]) {
      const ok = estimate({
        model,
        optimization_level: undefined,
        image_config: { height: 1024 },
        n: 1,
      });
      expect(ok.warnings).toEqual([]);
      expect(ok.usd).toBe(0.04);
      const bad = estimate({
        model,
        optimization_level: undefined,
        image_config: { height: 1024 },
        n: 2,
      });
      expect(bad.usd).toBe(0);
      expect(bad.warnings.join(" ")).toContain("image count");
    }

    const seedreamBad = estimate({
      model: "Seedream-5.5",
      optimization_level: undefined,
      image_config: { height: 1024 },
      n: 2,
    });
    expect(seedreamBad.usd).toBe(0);
    expect(seedreamBad.warnings.join(" ")).toContain("image count");

    const maiBad = computeEstimate({
      provider: "machgen",
      payload: {
        model: "MAI-Image-2.7",
        task_type: "T2I",
        prompt: "A red circle.",
        image_config: { width: 1024, height: 1024 },
        n: 2,
      },
      costHints: {
        inputTokens: 19,
        imageInputTokens: 0,
        imageOutputTokens: 1024,
      },
    });
    expect(maiBad.usd).toBe(0);
    expect(maiBad.warnings.join(" ")).toContain("image count");
  });
});
