import { describe, expect, it } from "vitest";

import {
  GptImage26FlareImageToImageRequestSchema as RootGptImage26FlareImageToImageRequestSchema,
  GptImage26FlareTextToImageRequestSchema as RootGptImage26FlareTextToImageRequestSchema,
  GptImage26SunburstImageToImageRequestSchema as RootGptImage26SunburstImageToImageRequestSchema,
  GptImage26SunburstTextToImageRequestSchema as RootGptImage26SunburstTextToImageRequestSchema,
  type GptImage26FlareImageToImageRequest,
  type GptImage26FlareTextToImageRequest,
  type GptImage26SunburstImageToImageRequest,
  type GptImage26SunburstTextToImageRequest,
} from "@apicity/kie";
import {
  GptImage26FlareImageToImageRequestSchema,
  GptImage26FlareTextToImageRequestSchema,
  GptImage26SunburstImageToImageRequestSchema,
  GptImage26SunburstTextToImageRequestSchema,
  KIE_MEDIA_MODELS,
  KieMediaModelSchema,
} from "@apicity/kie/zod";

import { CREATE_TASK_GUARDS } from "../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";

// The three request examples of each page (read 2026-11-12): a static image,
// a GIF and an SVG. The text-to-image SVG example names `gpt-5.4-mini`, which
// the page's own svg.model enum does not list; the open author-model alias
// accepts it.
const GPT_IMAGE_26_CONTRACTS = [
  {
    model: "gpt-image-2-6/sunburst-text-to-image",
    schema: GptImage26SunburstTextToImageRequestSchema,
    request: {
      model: "gpt-image-2-6/sunburst-text-to-image",
      callBackUrl: "https://your-domain.com/api/callback",
      input: {
        prompt:
          'A cinematic product photo of a red maple leaf on dark stone, soft side light, shallow depth of field, with a small paper tag that reads "BATCH 07".',
        aspect_ratio: "16:9",
        resolution: "1K",
        quality: "medium",
        background: "auto",
        output_format: "png",
      },
    } satisfies GptImage26SunburstTextToImageRequest,
    gif: {
      model: "gpt-image-2-6/sunburst-text-to-image",
      input: {
        prompt: "a waving flag",
        output_format: "gif",
        size: "512x512",
        frame_count: 9,
        frame_duration_ms: 200,
      },
    } satisfies GptImage26SunburstTextToImageRequest,
    svg: {
      model: "gpt-image-2-6/sunburst-text-to-image",
      input: {
        prompt: "a simple maple leaf icon",
        output_format: "svg",
        svg: { model: "gpt-5.4-mini" },
      },
    } satisfies GptImage26SunburstTextToImageRequest,
    minimal: { prompt: "A red balloon." },
  },
  {
    model: "gpt-image-2-6/sunburst-image-to-image",
    schema: GptImage26SunburstImageToImageRequestSchema,
    request: {
      model: "gpt-image-2-6/sunburst-image-to-image",
      callBackUrl: "https://your-domain.com/api/callback",
      input: {
        prompt: "restyle as cinematic still",
        input_urls: ["https://example.com/a.png"],
        resolution: "1K",
        output_format: "png",
      },
    } satisfies GptImage26SunburstImageToImageRequest,
    gif: {
      model: "gpt-image-2-6/sunburst-image-to-image",
      input: {
        prompt: "a waving flag",
        input_urls: ["https://example.com/a.png"],
        output_format: "gif",
        frame_count: 9,
        frame_duration_ms: 200,
      },
    } satisfies GptImage26SunburstImageToImageRequest,
    svg: {
      model: "gpt-image-2-6/sunburst-image-to-image",
      input: {
        prompt: "a simple maple leaf icon",
        input_urls: ["https://example.com/a.png"],
        output_format: "svg",
        svg: { model: "gpt-5.6-luna" },
      },
    } satisfies GptImage26SunburstImageToImageRequest,
    minimal: {
      prompt: "Add a small red scarf to the cat.",
      input_urls: ["https://example.com/a.png"],
    },
  },
  {
    model: "gpt-image-2-6/flare-text-to-image",
    schema: GptImage26FlareTextToImageRequestSchema,
    request: {
      model: "gpt-image-2-6/flare-text-to-image",
      callBackUrl: "https://your-domain.com/api/callback",
      input: {
        prompt:
          'A cinematic product photo of a red maple leaf on dark stone, soft side light, shallow depth of field, with a small paper tag that reads "BATCH 07".',
        aspect_ratio: "16:9",
        resolution: "1K",
        quality: "medium",
        background: "auto",
        output_format: "png",
      },
    } satisfies GptImage26FlareTextToImageRequest,
    gif: {
      model: "gpt-image-2-6/flare-text-to-image",
      input: {
        prompt: "a waving flag",
        output_format: "gif",
        size: "512x512",
        frame_count: 9,
        frame_duration_ms: 200,
      },
    } satisfies GptImage26FlareTextToImageRequest,
    svg: {
      model: "gpt-image-2-6/flare-text-to-image",
      input: {
        prompt: "a simple maple leaf icon",
        output_format: "svg",
        svg: { model: "gpt-5.4-mini" },
      },
    } satisfies GptImage26FlareTextToImageRequest,
    minimal: { prompt: "A red balloon." },
  },
  {
    model: "gpt-image-2-6/flare-image-to-image",
    schema: GptImage26FlareImageToImageRequestSchema,
    request: {
      model: "gpt-image-2-6/flare-image-to-image",
      callBackUrl: "https://your-domain.com/api/callback",
      input: {
        prompt: "restyle as cinematic still",
        input_urls: ["https://example.com/a.png"],
        resolution: "1K",
        output_format: "png",
      },
    } satisfies GptImage26FlareImageToImageRequest,
    gif: {
      model: "gpt-image-2-6/flare-image-to-image",
      input: {
        prompt: "a waving flag",
        input_urls: ["https://example.com/a.png"],
        output_format: "gif",
        frame_count: 9,
        frame_duration_ms: 200,
      },
    } satisfies GptImage26FlareImageToImageRequest,
    svg: {
      model: "gpt-image-2-6/flare-image-to-image",
      input: {
        prompt: "a simple maple leaf icon",
        input_urls: ["https://example.com/a.png"],
        output_format: "svg",
        svg: { model: "gpt-5.6-luna" },
      },
    } satisfies GptImage26FlareImageToImageRequest,
    minimal: {
      prompt: "Add a small red scarf to the cat.",
      input_urls: ["https://example.com/a.png"],
    },
  },
] as const;

const GPT_IMAGE_26_MODELS = GPT_IMAGE_26_CONTRACTS.map(({ model }) => model);
const IMAGE_TO_IMAGE_CONTRACTS = GPT_IMAGE_26_CONTRACTS.filter(({ model }) =>
  model.endsWith("-image-to-image")
);

function issueAt(
  result: { success: boolean; error?: { issues: unknown[] } },
  path: string[]
) {
  if (result.success || !result.error) return false;
  return result.error.issues.some((issue) => {
    if (typeof issue !== "object" || issue === null || !("path" in issue)) {
      return false;
    }
    const issuePath = issue.path;
    return Array.isArray(issuePath) && issuePath.join(".") === path.join(".");
  });
}

describe("Kie GPT Image 2.6 request contracts", () => {
  it("keeps mask_url and markup apart, and mask_url off gif and svg", () => {
    for (const contract of IMAGE_TO_IMAGE_CONTRACTS) {
      const base = {
        prompt: "an edit",
        input_urls: ["https://example.com/a.png"],
      };
      for (const patch of [
        { mask_url: "https://example.com/mask.png" },
        { markup: "https://example.com/markup.png" },
        { markup: "https://example.com/markup.png", output_format: "gif" },
      ]) {
        const result = contract.schema.safeParse({
          model: contract.model,
          input: { ...base, ...patch },
        });
        expect(result.success, JSON.stringify(patch)).toBe(true);
      }
      const both = contract.schema.safeParse({
        model: contract.model,
        input: {
          ...base,
          mask_url: "https://example.com/mask.png",
          markup: "https://example.com/markup.png",
        },
      });
      expect(both.success).toBe(false);
      expect(issueAt(both, ["input", "markup"])).toBe(true);
      for (const output_format of ["gif", "svg"] as const) {
        const result = contract.schema.safeParse({
          model: contract.model,
          input: {
            ...base,
            mask_url: "https://example.com/mask.png",
            output_format,
          },
        });
        expect(result.success, output_format).toBe(false);
        expect(issueAt(result, ["input", "mask_url"]), output_format).toBe(
          true
        );
      }
    }
  });

  it("applies the shared format rules to image-to-image", () => {
    for (const contract of IMAGE_TO_IMAGE_CONTRACTS) {
      const base = {
        prompt: "an edit",
        input_urls: ["https://example.com/a.png"],
      };
      for (const [field, patch] of [
        ["background", { background: "transparent", output_format: "jpeg" }],
        ["output_compression", { output_compression: 50 }],
        ["frame_count", { frame_count: 9 }],
        ["svg", { svg: { model: "gpt-5.6-luna" } }],
      ] as const) {
        const result = contract.schema.safeParse({
          model: contract.model,
          input: { ...base, ...patch },
        });
        expect(result.success, field).toBe(false);
        expect(issueAt(result, ["input", field]), field).toBe(true);
      }
    }
  });
});

describe("Kie GPT Image 2.6 model ids", () => {
  it("lists the ids and keeps the family alias open to the 2.6 grammar", () => {
    for (const model of GPT_IMAGE_26_MODELS) {
      expect(KIE_MEDIA_MODELS).toContain(model);
    }
    for (const model of [
      "gpt-image-2-7/sunburst-text-to-image",
      "gpt-image-2-6/ember-image-to-image",
      "gpt-image-3/economy-text-to-image",
    ]) {
      expect(KieMediaModelSchema.safeParse(model).success, model).toBe(true);
    }
    for (const model of [
      "gpt-image-2-6",
      "gpt-image-2-6/sunburst",
      "gpt-image-2-6/text-to-image",
      "gpt-image-2-6/sunburst/text-to-image",
      "gpt-image-2-6//sunburst-text-to-image",
    ]) {
      expect(KieMediaModelSchema.safeParse(model).success, model).toBe(false);
    }
  });
});

describe("Kie GPT Image 2.6 registries and descriptors", () => {
  it("has the same ids in the roster, guards, and descriptors", () => {
    // The economy channel has its own contract and its own tests
    // (kie-gpt-image-2-6-economy-*.test.ts), so this roster is the
    // token-billed Sunburst and Flare ids only.
    const tokenBilled = (model: string) =>
      model.startsWith("gpt-image-2-6/") &&
      !model.startsWith("gpt-image-2-6/economy-");
    expect(KIE_MEDIA_MODELS.filter(tokenBilled)).toEqual(GPT_IMAGE_26_MODELS);
    expect(Object.keys(CREATE_TASK_GUARDS).filter(tokenBilled)).toEqual(
      GPT_IMAGE_26_MODELS
    );
    expect(Object.keys(modelInputSchemas).filter(tokenBilled)).toEqual(
      GPT_IMAGE_26_MODELS
    );
    for (const contract of GPT_IMAGE_26_CONTRACTS) {
      expect(CREATE_TASK_GUARDS[contract.model]).toBe(contract.schema);
    }
  });

  it("describes the Flare fields exactly as the Sunburst ones", () => {
    expect(modelInputSchemas["gpt-image-2-6/flare-text-to-image"]).toEqual(
      modelInputSchemas["gpt-image-2-6/sunburst-text-to-image"]
    );
    expect(modelInputSchemas["gpt-image-2-6/flare-image-to-image"]).toEqual(
      modelInputSchemas["gpt-image-2-6/sunburst-image-to-image"]
    );
  });

  it("describes every image-to-image field, with prompt and input_urls required", () => {
    const descriptor =
      modelInputSchemas["gpt-image-2-6/sunburst-image-to-image"];
    expect(descriptor.type).toBe("image");
    expect(Object.keys(descriptor.fields)).toEqual([
      "prompt",
      "input_urls",
      "mask_url",
      "markup",
      "aspect_ratio",
      "resolution",
      "quality",
      "background",
      "output_format",
      "complexity",
      "moderation",
      "output_compression",
      "frame_count",
      "frame_duration_ms",
      "svg",
    ]);
    expect(descriptor.fields.prompt.required).toBe(true);
    expect(descriptor.fields.input_urls.required).toBe(true);
    expect(descriptor.fields.input_urls.maxItems).toBe(16);
    expect(descriptor.fields.resolution.default).toBe("1K");
  });

  it("describes every request field with the documented defaults", () => {
    const descriptor =
      modelInputSchemas["gpt-image-2-6/sunburst-text-to-image"];
    expect(descriptor.type).toBe("image");
    expect(Object.keys(descriptor.fields)).toEqual([
      "prompt",
      "aspect_ratio",
      "resolution",
      "quality",
      "background",
      "output_format",
      "complexity",
      "moderation",
      "output_compression",
      "size",
      "frame_count",
      "frame_duration_ms",
      "svg",
    ]);
    expect(descriptor.fields.prompt.required).toBe(true);
    expect(descriptor.fields.resolution.default).toBe("1K");
    expect(descriptor.fields.quality.default).toBe("medium");
    expect(descriptor.fields.complexity.default).toBe("high");
    expect(descriptor.fields.svg.properties?.model.default).toBe(
      "gpt-5.6-luna"
    );
  });
});

describe("Kie GPT Image 2.6 public exports", () => {
  it("keeps root schema values identical to the zod subpath", () => {
    expect(RootGptImage26SunburstTextToImageRequestSchema).toBe(
      GptImage26SunburstTextToImageRequestSchema
    );
    expect(RootGptImage26SunburstImageToImageRequestSchema).toBe(
      GptImage26SunburstImageToImageRequestSchema
    );
    expect(RootGptImage26FlareTextToImageRequestSchema).toBe(
      GptImage26FlareTextToImageRequestSchema
    );
    expect(RootGptImage26FlareImageToImageRequestSchema).toBe(
      GptImage26FlareImageToImageRequestSchema
    );
  });
});
