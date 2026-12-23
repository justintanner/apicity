import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { computeEstimate, MODEL_DISPLAY, MODEL_SLUGS } from "@apicity/cost";
import { createWaveSpeed } from "@apicity/wavespeed";

// Seedance 2.6 on WaveSpeed. Every model is checked against its own evidence
// fixture: the published schema, the page's price record and the free quotes
// (POST /api/v3/model/price) read the same day.
interface Property {
  type: string;
  enum?: string[];
  default?: unknown;
  minimum?: number;
  maximum?: number;
  maxItems?: number;
}
interface Quote {
  case: string;
  inputs: Record<string, unknown>;
  inputDurationSeconds?: number;
}
interface Evidence {
  model: string;
  request_schema: {
    required: string[];
    additionalProperties: boolean;
    properties: Record<string, Property>;
    "x-order-properties": string[];
  };
  page: { base_price: number; discount_rate: number };
  llmsPricing: string;
  quotes: (Quote & { price: number; discounted_price: number })[];
  unvalidated: Quote[];
  rejected: (Quote & { status: number; message: string })[];
}

const requests: { url: string; init: RequestInit }[] = [];
const fetchStub = vi.fn(async (url: string, init: RequestInit) => {
  requests.push({ url, init });
  return new Response(
    JSON.stringify({ code: 200, message: "success", data: { id: "p1" } }),
    { status: 200, headers: { "content-type": "application/json" } }
  );
});
const { bytedance } = createWaveSpeed({
  apiKey: "ws-key",
  fetch: fetchStub as unknown as typeof fetch,
}).api.v3;

const LEAVES = [
  {
    model: "bytedance/seedance-2.6/image-to-video",
    endpoint: bytedance.seedance2p6.imageToVideo,
    asOf: "2026-12-23",
    slug: "sd2p6",
    display: "Seedance 2.6",
    billsInput: false,
    // Bodies the free quote priced although the published schema forbids them.
    refusedLocally: [
      "output_format webm",
      "no prompt",
      "no image",
      "empty body",
    ],
  },
  {
    model: "bytedance/seedance-2.6/reference-to-video",
    endpoint: bytedance.seedance2p6.referenceToVideo,
    asOf: "2026-12-23",
    slug: "sd2p6",
    display: "Seedance 2.6",
    billsInput: true,
    refusedLocally: [
      "output_format webm",
      "aspect_ratio 2:1",
      "no prompt",
      "empty body",
      "31 reference_images (over maxItems)",
      "11 reference_audios (over maxItems)",
    ],
  },
  {
    model: "bytedance/seedance-2.6/video-edit",
    endpoint: bytedance.seedance2p6.videoEdit,
    asOf: "2026-12-23",
    slug: "sd2p6",
    display: "Seedance 2.6 Edit",
    billsInput: true,
    refusedLocally: [
      "output_format webm",
      "no prompt",
      "no video",
      "empty body",
      "31 reference_images (over maxItems)",
      "11 reference_audios (over maxItems)",
    ],
  },
  {
    model: "bytedance/seedance-2.6-flash/image-to-video",
    endpoint: bytedance.seedance2p6Flash.imageToVideo,
    asOf: "2026-12-23",
    slug: "sd2p6flash",
    display: "Seedance 2.6 Flash",
    billsInput: false,
    refusedLocally: [
      "output_format webm",
      "no prompt",
      "no image",
      "empty body",
    ],
  },
  {
    model: "bytedance/seedance-2.6-flash/reference-to-video",
    endpoint: bytedance.seedance2p6Flash.referenceToVideo,
    asOf: "2026-12-23",
    slug: "sd2p6flash",
    display: "Seedance 2.6 Flash",
    billsInput: true,
    refusedLocally: [
      "output_format webm",
      "aspect_ratio 2:1",
      "no prompt",
      "empty body",
      "11 reference_images (over maxItems)",
      "6 reference_audios (over maxItems)",
    ],
  },
  {
    model: "bytedance/seedance-2.6-flash/video-edit",
    endpoint: bytedance.seedance2p6Flash.videoEdit,
    asOf: "2026-12-23",
    slug: "sd2p6flash",
    display: "Seedance 2.6 Flash Edit",
    billsInput: true,
    refusedLocally: [
      "output_format webm",
      "no prompt",
      "no video",
      "empty body",
      "11 reference_images (over maxItems)",
      "6 reference_audios (over maxItems)",
    ],
  },
  {
    model: "bytedance/seedance-2.6/video-extend",
    endpoint: bytedance.seedance2p6.videoExtend,
    asOf: "2026-12-23",
    slug: "sd2p6",
    display: "Seedance 2.6 Extend",
    billsInput: true,
    refusedLocally: ["no prompt", "no video", "empty body"],
  },
  {
    model: "bytedance/seedance-2.6-flash/video-extend",
    endpoint: bytedance.seedance2p6Flash.videoExtend,
    asOf: "2026-12-23",
    slug: "sd2p6flash",
    display: "Seedance 2.6 Flash Extend",
    billsInput: true,
    refusedLocally: ["no prompt", "no video", "empty body"],
  },
  {
    model: "bytedance/seedance-2.6/text-to-video",
    endpoint: bytedance.seedance2p6.textToVideo,
    asOf: "2026-12-23",
    slug: "sd2p6",
    display: "Seedance 2.6",
    billsInput: true,
    refusedLocally: [
      "output_format webm",
      "aspect_ratio 2:1",
      "no prompt",
      "empty body",
      "31 reference_images (over maxItems)",
      "11 reference_audios (over maxItems)",
    ],
  },
  {
    model: "bytedance/seedance-2.6-flash/text-to-video",
    endpoint: bytedance.seedance2p6Flash.textToVideo,
    asOf: "2026-12-23",
    slug: "sd2p6flash",
    display: "Seedance 2.6 Flash",
    billsInput: true,
    refusedLocally: [
      "output_format webm",
      "aspect_ratio 2:1",
      "no prompt",
      "empty body",
      "11 reference_images (over maxItems)",
      "6 reference_audios (over maxItems)",
    ],
  },
] as const;

const estimate = (
  endpoint: string,
  payload: Record<string, unknown>,
  inputDurationSeconds?: number
) =>
  computeEstimate({
    provider: "wavespeed",
    endpoint,
    payload,
    costHints: { inputDurationSeconds },
  });

describe.each(LEAVES)(
  "wavespeed $model",
  ({ model, endpoint, asOf, slug, display, billsInput, refusedLocally }) => {
    const evidence = JSON.parse(
      readFileSync(
        `tests/fixtures/wavespeed-evidence/${model.replaceAll("/", "-")}-${asOf}.json`,
        "utf8"
      )
    ) as Evidence;
    const catalog = evidence.request_schema;
    const { schema } = endpoint;
    const recorded = evidence.quotes[0]!;

    it("publishes WaveSpeed's fields, order, bounds and defaults", () => {
      const json = z.toJSONSchema(schema) as unknown as {
        required: string[];
        properties: Record<string, Property>;
      };
      expect(evidence.model).toBe(model);
      expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
      expect([...json.required].sort()).toEqual([...catalog.required].sort());
      for (const [name, field] of Object.entries(catalog.properties)) {
        const local = json.properties[name]!;
        for (const key of [
          "type",
          "enum",
          "minimum",
          "maximum",
          "maxItems",
        ] as const)
          expect(local[key], `${name}.${key}`).toEqual(field[key]);
        if (field.default !== undefined)
          expect(
            (schema.shape as Record<string, z.ZodType>)[name]?.description
          ).toContain(`WaveSpeed default: \`${String(field.default)}\``);
      }
    });

    it("accepts what WaveSpeed quoted and refuses what it refused", () => {
      for (const quote of evidence.quotes)
        expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
      expect(evidence.rejected.length).toBeGreaterThan(0);
      for (const quote of evidence.rejected)
        expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
      expect(
        evidence.unvalidated
          .filter(({ inputs }) => !schema.safeParse(inputs).success)
          .map((quote) => quote.case)
      ).toEqual(refusedLocally);
    });

    it("posts the recorded payload to the model's submit URL", async () => {
      requests.length = 0;
      await (
        endpoint as unknown as (
          body: Record<string, unknown>
        ) => Promise<unknown>
      )(recorded.inputs);

      expect(requests).toHaveLength(1);
      expect(requests[0]?.init.method).toBe("POST");
      expect(requests[0]?.url).toBe(`https://api.wavespeed.ai/api/v3/${model}`);
      expect(JSON.parse(String(requests[0]?.init.body))).toEqual(
        recorded.inputs
      );
    });

    it("prices every quote at its list price", () => {
      for (const quote of evidence.quotes) {
        const result = estimate(
          model,
          quote.inputs,
          quote.inputDurationSeconds
        );
        expect(result.warnings, quote.case).toEqual([]);
        expect(result.usd, quote.case).toBeCloseTo(quote.price, 9);
        // The promotion is not in the table.
        expect(quote.discounted_price).toBeCloseTo(
          (quote.price * evidence.page.discount_rate) / 100,
          9
        );
      }
    });

    it("fails closed on a resolution WaveSpeed does not price", () => {
      for (const resolution of ["480p", "2k", 720]) {
        const result = estimate(
          model,
          { ...recorded.inputs, resolution },
          recorded.inputDurationSeconds
        );
        expect(result.usd, String(resolution)).toBe(0);
        expect(result.warnings, String(resolution)).not.toEqual([]);
      }
    });

    it("fails closed when the input bills and its length is unknown", () => {
      const measured = evidence.quotes.filter(
        (quote) => quote.inputDurationSeconds !== undefined
      );
      expect(measured.length > 0).toBe(billsInput);
      for (const quote of measured) {
        const result = estimate(model, quote.inputs);
        expect(result.usd, quote.case).toBe(0);
        expect(result.warnings.join(" "), quote.case).toContain(
          "inputDurationSeconds"
        );
      }
    });

    it("names the model", () => {
      expect(MODEL_SLUGS.wavespeed[model]).toBe(slug);
      expect(MODEL_DISPLAY.wavespeed[model]).toBe(display);
    });
  }
);

describe.each([
  {
    model: "bytedance/seedance-2.6/reference-to-video",
    asOf: "2026-12-23",
    resolutions: ["720p", "1080p", "4k"],
  },
  {
    model: "bytedance/seedance-2.6-flash/reference-to-video",
    asOf: "2026-12-23",
    resolutions: ["720p", "1080p"],
  },
  {
    model: "bytedance/seedance-2.6/video-extend",
    asOf: "2026-12-23",
    resolutions: ["720p", "1080p", "4k"],
  },
  {
    model: "bytedance/seedance-2.6-flash/video-extend",
    asOf: "2026-12-23",
    resolutions: ["720p", "1080p"],
  },
  {
    model: "bytedance/seedance-2.6/text-to-video",
    asOf: "2026-12-23",
    resolutions: ["720p", "1080p", "4k"],
  },
  {
    model: "bytedance/seedance-2.6-flash/text-to-video",
    asOf: "2026-12-23",
    resolutions: ["720p", "1080p"],
  },
])("wavespeed $model with input video", ({ model, asOf, resolutions }) => {
  const clip = "https://example.com/clip.mp4";
  const extend = model.endsWith("/video-extend");
  const { llmsPricing } = JSON.parse(
    readFileSync(
      `tests/fixtures/wavespeed-evidence/${model.replaceAll("/", "-")}-${asOf}.json`,
      "utf8"
    )
  ) as Evidence;

  it("matches every list price in the llms.txt input table", () => {
    // Rows read "| 2 s + 5 s | ~~$list~~ $payable | …" per resolution.
    const rows = [...llmsPricing.matchAll(/^\| (\d+) s \+ (\d+) s \|(.+)$/gm)];
    expect(rows).toHaveLength(6);
    for (const [, reference, duration, cells] of rows) {
      const list = [...cells!.matchAll(/~~\$([\d.]+)~~/g)].map((m) =>
        Number(m[1])
      );
      expect(list).toHaveLength(resolutions.length);
      resolutions.forEach((resolution, i) => {
        const { usd } = estimate(
          model,
          {
            prompt: "p",
            ...(extend ? { video: clip } : { reference_videos: [clip] }),
            resolution,
            duration: Number(duration),
          },
          Number(reference)
        );
        expect(usd, `${reference}+${duration} ${resolution}`).toBeCloseTo(
          list[i]!,
          9
        );
      });
    }
  });

  // An extension takes one source, so only reference lists have clips to count.
  if (!extend)
    it("counts at least 2 s for each reference clip", () => {
      const at = (clips: number, seconds: number) =>
        estimate(
          model,
          {
            prompt: "p",
            reference_videos: Array<string>(clips).fill(clip),
            duration: 4,
          },
          seconds
        ).usd;
      expect(at(1, 1)).toBe(at(1, 3)); // 4 s of output bills 3 s of input.
      expect(at(4, 4)).toBe(at(1, 8));
    });
});

describe.each([
  { model: "bytedance/seedance-2.6/video-edit", asOf: "2026-12-23" },
  { model: "bytedance/seedance-2.6-flash/video-edit", asOf: "2026-12-23" },
])("wavespeed $model source length", ({ model, asOf }) => {
  const { llmsPricing } = JSON.parse(
    readFileSync(
      `tests/fixtures/wavespeed-evidence/${model.replaceAll("/", "-")}-${asOf}.json`,
      "utf8"
    )
  ) as Evidence;
  const at = (seconds: number, resolution = "720p") =>
    estimate(
      model,
      { prompt: "p", video: "https://example.com/clip.mp4", resolution },
      seconds
    ).usd;

  it("matches every list price in the llms.txt table", () => {
    // Rows read "| 720p | ~~$list~~ $payable | …": per second, then 4, 5, 10
    // and 30 s.
    expect(llmsPricing).toContain(
      "| Resolution | Per second | 4 s | 5 s | 10 s | 30 s |"
    );
    const rows = [...llmsPricing.matchAll(/^\| (720p|1080p|4K) \|(.+)$/gm)];
    expect(rows.length).toBeGreaterThan(1);
    for (const [, resolution, cells] of rows) {
      const list = [...cells!.matchAll(/~~\$([\d.]+)~~/g)].map((m) =>
        Number(m[1])
      );
      expect(list).toHaveLength(5);
      [4, 5, 10, 30].forEach((seconds, i) =>
        expect(
          at(seconds, resolution!.toLowerCase()),
          `${resolution} ${seconds} s`
        ).toBeCloseTo(list[i + 1]!, 9)
      );
    }
  });

  it("rounds the source up and holds it to 4-30 s", () => {
    expect(at(1)).toBe(at(4));
    expect(at(3.2)).toBe(at(4));
    expect(at(8.04)).toBe(at(9));
    expect(at(45)).toBe(at(30));
  });
});
