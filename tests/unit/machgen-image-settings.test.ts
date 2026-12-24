import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  MACHGEN_IMAGE_MODELS,
  MACHGEN_IMAGE_SURFACES,
  MachGenGenerateRequestSchema,
  MachGenUpscaleQuoteRequestSchema,
  type MachGenGenerateRequest,
} from "@apicity/machgen";
import { computeEstimate } from "@apicity/cost";

const evidence = JSON.parse(
  readFileSync(
    "tests/fixtures/machgen-evidence/machgen-image-settings-2026-11-18.json",
    "utf8"
  )
) as {
  modelList: {
    models: Record<string, Record<"T2I" | "I2I", Record<string, unknown>>>;
  };
  surfaces: Record<
    string,
    Record<
      "T2I" | "I2I",
      Omit<
        (typeof MACHGEN_IMAGE_SURFACES)["GPT-Image-2"]["T2I"],
        "maxImageOutputs"
      >
    >
  >;
  probes: {
    label: string;
    endpoint?: string;
    request: Record<string, unknown>;
    local: "accept" | "reject";
    localPhrase?: string;
  }[];
};

const nEvidence = JSON.parse(
  readFileSync(
    "tests/fixtures/machgen-evidence/machgen-image-n-2026-12-18.json",
    "utf8"
  )
) as {
  wallet: Record<"before" | "after", { balance_micros: number }>;
  modelList: Record<
    string,
    Record<
      "T2I" | "I2I",
      { max_image_outputs: number; max_native_images: number }
    >
  >;
  probes: {
    label: string;
    endpoint?: string;
    request: Record<string, unknown>;
    status: number;
    response: string;
    local: "accept" | "reject";
    localPhrase?: string;
  }[];
};

const base = {
  model: "GPT-Image-2",
  task_type: "T2I",
  prompt: "A red circle.",
  image_config: { height: 1024 },
} satisfies MachGenGenerateRequest;

describe("MachGen image settings", () => {
  it("matches the captured settings for both tasks of each registered model", () => {
    expect(Object.keys(MACHGEN_IMAGE_SURFACES)).toEqual([
      ...MACHGEN_IMAGE_MODELS,
    ]);
    // Seedream 5.5 was registered from the 2026-11-20 docs page, and
    // MAI-Image-2.7 and MAI-Image-2.7-Flash from the 2026-12-07 model list and
    // /generate contract. The 2026-11-18 fixture stays the record of the
    // models captured that day (before max_image_outputs was added on
    // 2026-12-13, pinned separately by machgen-image-n-2026-12-18.json).
    // Muse-Image-2.0 (2026-12-23) is pinned in machgen-muse-image-2.test.ts.
    const {
      "Seedream-5.5": seedream,
      "MAI-Image-2.7": maiImage27,
      "MAI-Image-2.7-Flash": maiImage27Flash,
      ...registered
    } = MACHGEN_IMAGE_SURFACES;
    const withoutMaxOutputs = (
      tasks: Record<
        "T2I" | "I2I",
        (typeof MACHGEN_IMAGE_SURFACES)["GPT-Image-2"]["T2I"]
      >
    ) => ({
      T2I: Object.fromEntries(
        Object.entries(tasks.T2I).filter(([key]) => key !== "maxImageOutputs")
      ),
      I2I: Object.fromEntries(
        Object.entries(tasks.I2I).filter(([key]) => key !== "maxImageOutputs")
      ),
    });
    expect(
      Object.fromEntries(
        Object.entries(registered)
          .filter(([model]) => model !== "Muse-Image-2.0")
          .map(([model, tasks]) => [model, withoutMaxOutputs(tasks)])
      )
    ).toEqual(evidence.surfaces);
    for (const [model, surfaces, file] of [
      [
        "MAI-Image-2.7",
        maiImage27,
        "tests/fixtures/machgen-evidence/machgen-mai-image-2-7-2026-12-07.json",
      ],
      [
        "MAI-Image-2.7-Flash",
        maiImage27Flash,
        "tests/fixtures/machgen-evidence/machgen-mai-image-2-7-flash-2026-12-07.json",
      ],
    ] as const) {
      const maiEvidence = JSON.parse(readFileSync(file, "utf8")) as {
        contract: { modelId: string; safetyIdentifier: boolean };
        modelList: Record<
          string,
          Record<"T2I" | "I2I", Record<string, unknown>>
        >;
      };
      expect(maiEvidence.contract.modelId).toBe(model);
      for (const task of ["T2I", "I2I"] as const) {
        const row = maiEvidence.modelList[model]![task];
        expect(surfaces[task], `${model} ${task}`).toEqual({
          qualities: row.image_qualities,
          complexities: row.image_complexities,
          backgrounds: row.image_backgrounds,
          outputFormats: row.output_formats,
          defaultOutputFormat: row.default_output_format,
          autoSize: row.supports_auto_image_size,
          mask: row.supports_image_mask,
          markup: row.supports_image_markup,
          continuation: row.image_continuation !== null,
          safetyIdentifier: maiEvidence.contract.safetyIdentifier,
          maxImageOutputs: nEvidence.modelList[model]![task].max_image_outputs,
        });
      }
    }
    expect(seedream.T2I).toEqual(seedream.I2I);
    expect(seedream.T2I).toEqual({
      qualities: [],
      complexities: [],
      backgrounds: ["auto", "opaque", "transparent"],
      outputFormats: ["png", "jpeg"],
      defaultOutputFormat: "png",
      autoSize: true,
      mask: false,
      markup: false,
      continuation: false,
      safetyIdentifier: true,
      safetyIdentifierMax: 64,
      resolutionTiers: ["1K", "1.5K", "2K"],
      maxImageOutputs: 1,
    });
    for (const model of MACHGEN_IMAGE_MODELS) {
      if (model === "Muse-Image-2.0") continue;
      for (const task of ["T2I", "I2I"] as const) {
        expect(
          MACHGEN_IMAGE_SURFACES[model][task].maxImageOutputs,
          `${model} ${task} maxImageOutputs`
        ).toBe(nEvidence.modelList[model]![task].max_image_outputs);
      }
      if (
        model === "Seedream-5.5" ||
        model === "MAI-Image-2.7" ||
        model === "MAI-Image-2.7-Flash"
      )
        continue;
      for (const task of ["T2I", "I2I"] as const) {
        const row = evidence.modelList.models[model][task];
        expect(MACHGEN_IMAGE_SURFACES[model][task]).toEqual({
          qualities: row.image_qualities,
          complexities: row.image_complexities,
          backgrounds: row.image_backgrounds,
          outputFormats: row.output_formats,
          ...(row.default_output_format === null
            ? {}
            : { defaultOutputFormat: row.default_output_format }),
          autoSize: row.supports_auto_image_size,
          mask: row.supports_image_mask,
          markup: row.supports_image_markup,
          continuation: row.image_continuation !== null,
          safetyIdentifier: model.startsWith("GPT-Image-"),
          maxImageOutputs: nEvidence.modelList[model]![task].max_image_outputs,
        });
      }
    }
    expect(nEvidence.wallet.after.balance_micros).toBe(
      nEvidence.wallet.before.balance_micros
    );
  });

  it.each(nEvidence.probes)(
    "matches the local n rule for $label",
    ({ endpoint, request, status, local, localPhrase }) => {
      expect(status).toBe(400);
      const schema = endpoint
        ? MachGenUpscaleQuoteRequestSchema
        : MachGenGenerateRequestSchema;
      const result = schema.safeParse(request);
      expect(result.success).toBe(local === "accept");
      if (localPhrase)
        expect(result.error?.issues.map((i) => i.message)).toContainEqual(
          expect.stringContaining(localPhrase)
        );
    }
  );

  it.each(evidence.probes)(
    "matches the local rule for $label",
    ({ endpoint, request, local, localPhrase }) => {
      const schema = endpoint
        ? MachGenUpscaleQuoteRequestSchema
        : MachGenGenerateRequestSchema;
      const result = schema.safeParse(request);
      expect(result.success).toBe(local === "accept");
      if (localPhrase)
        expect(result.error?.issues.map((i) => i.message)).toContainEqual(
          expect.stringContaining(localPhrase)
        );
    }
  );

  it("accepts Seedream 5.5 settings and refuses the ones the page excludes", () => {
    const sources = (count: number) =>
      Array.from({ length: count }, (_, i) => `https://example.com/${i}.jpg`);
    const request = {
      ...base,
      model: "Seedream-5.5",
      task_type: "I2I" as const,
      src_image_urls: sources(10),
      image_config: { height: 1024 },
      image_output: {
        output_format: "png" as const,
        partial_images: 3,
        layers: { max_images: 2 },
        watermark: true,
      },
      safety_identifier: "user-1",
    };
    expect(MachGenGenerateRequestSchema.parse(request)).toEqual(request);
    expect(
      MachGenGenerateRequestSchema.parse({
        ...request,
        src_image_urls: sources(1),
        image_config: { size_mode: "auto", resolution: "1.5K" },
        image_output: { output_format: "jpeg", watermark: true },
        safety_identifier: "a".repeat(64),
      }).image_config
    ).toEqual({ size_mode: "auto", resolution: "1.5K" });

    const reject = (overrides: Record<string, unknown>, phrase: string) => {
      const result = MachGenGenerateRequestSchema.safeParse({
        ...request,
        src_image_urls: sources(1),
        image_output: { output_format: "png" },
        ...overrides,
      });
      expect(result.success, phrase).toBe(false);
      if (!result.success)
        expect(
          result.error.issues.map((issue) => issue.message).join("\n")
        ).toContain(phrase);
    };
    reject({ image_output: { output_format: "gif" } }, "output_format='gif'");
    reject(
      { continuation_task_id: "previous" },
      "do not support image continuation"
    );
    reject(
      { image_output: { output_format: "jpeg", background: "transparent" } },
      "Transparent backgrounds require"
    );
    reject(
      { image_output: { background: "opaque", layers: { max_images: 2 } } },
      "Omit background"
    );
    reject({ src_image_urls: sources(11) }, "at most 10");
    reject({ safety_identifier: "a".repeat(65) }, "at most 64 ASCII");
    reject({ safety_identifier: "caf\u00e9" }, "at most 64 ASCII");
    reject(
      {
        model: "GPT-Image-2.6-Sunburst",
        image_config: { size_mode: "auto", resolution: "1K" },
      },
      "does not support resolution='1K'"
    );
  });

  it.each(["MAI-Image-2.7", "MAI-Image-2.7-Flash"])(
    "accepts %s settings and refuses unsupported controls",
    (model) => {
      const sources = (count: number) =>
        Array.from({ length: count }, (_, i) => `https://example.com/${i}.jpg`);
      const i2iRequest = {
        ...base,
        model,
        task_type: "I2I" as const,
        src_image_urls: sources(5),
        image_config: { width: 1024, height: 1024 },
        image_output: { output_format: "png" as const },
      };
      expect(MachGenGenerateRequestSchema.parse(i2iRequest)).toEqual(
        i2iRequest
      );
      const t2iTransparent = {
        ...base,
        model,
        task_type: "T2I" as const,
        image_config: { width: 1024, height: 1024 },
        image_output: {
          output_format: "png" as const,
          background: "transparent" as const,
        },
      };
      expect(MachGenGenerateRequestSchema.parse(t2iTransparent)).toEqual(
        t2iTransparent
      );

      const reject = (overrides: Record<string, unknown>, phrase: string) => {
        const result = MachGenGenerateRequestSchema.safeParse({
          ...i2iRequest,
          src_image_urls: sources(1),
          ...overrides,
        });
        expect(result.success, phrase).toBe(false);
        if (!result.success)
          expect(
            result.error.issues.map((issue) => issue.message).join("\n")
          ).toContain(phrase);
      };
      reject(
        { image_output: { output_format: "jpeg" } },
        "output_format='jpeg'"
      );
      reject(
        { image_output: { background: "transparent" } },
        "background='transparent'"
      );
      reject(
        {
          task_type: "T2I",
          src_image_urls: undefined,
          image_output: { background: "opaque" },
        },
        "background='opaque'"
      );
      reject(
        { image_config: { size_mode: "auto" } },
        "Automatic image size requires"
      );
      reject(
        { src_mask_url: "https://example.com/mask.png" },
        "do not support image masks"
      );
      reject(
        { src_markup_url: "https://example.com/markup.png" },
        "do not support image markup"
      );
      reject(
        { continuation_task_id: "previous" },
        "do not support image continuation"
      );
      reject({ safety_identifier: "user-1" }, "safety_identifier");
      reject({ src_image_urls: sources(6) }, "at most 5");
    }
  );

  it.each(
    MACHGEN_IMAGE_MODELS.filter((model) => model.startsWith("GPT-Image-"))
  )("leaves automatic size unpriced on %s", (model) => {
    const request = {
      ...base,
      model,
      image_config: { size_mode: "auto" },
      image_output: { quality: "low" },
    };
    expect(MachGenGenerateRequestSchema.safeParse(request).success).toBe(true);
    const quote = computeEstimate({ provider: "machgen", payload: request });
    expect(quote.usd).toBe(0);
    expect(quote.warnings.length).toBeGreaterThan(0);
  });
});
