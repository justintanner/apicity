import { describe, expect, it } from "vitest";

import {
  GptImage25FlareTextToImageRequestSchema as RootGptImage25FlareTextToImageRequestSchema,
  GptImage25FlareImageToImageRequestSchema as RootGptImage25FlareImageToImageRequestSchema,
  GptImage25SunburstTextToImageRequestSchema as RootGptImage25SunburstTextToImageRequestSchema,
  GptImage25SunburstImageToImageRequestSchema as RootGptImage25SunburstImageToImageRequestSchema,
  type GptImage25FlareTextToImageRequest,
  type GptImage25FlareImageToImageRequest,
  type GptImage25SunburstTextToImageRequest,
  type GptImage25SunburstImageToImageRequest,
} from "@apicity/kie";
import {
  GptImage25FlareTextToImageRequestSchema,
  GptImage25FlareImageToImageRequestSchema,
  GptImage25SunburstTextToImageRequestSchema,
  GptImage25SunburstImageToImageRequestSchema,
  KIE_MEDIA_MODELS,
} from "@apicity/kie/zod";

import { CREATE_TASK_GUARDS } from "../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";

const GPT_IMAGE_25_CONTRACTS = [
  {
    model: "gpt-image-2-5-flare-image-to-image",
    schema: GptImage25FlareImageToImageRequestSchema,
    request: {
      model: "gpt-image-2-5-flare-image-to-image",
      input: {
        prompt: "Add a red bow tie to the subject.",
        input_urls: ["https://example.com/"],
        aspect_ratio: "auto",
        resolution: "4K",
        background: "transparent",
      },
    } satisfies GptImage25FlareImageToImageRequest,
  },
  {
    model: "gpt-image-2-5-flare-text-to-image",
    schema: GptImage25FlareTextToImageRequestSchema,
    request: {
      model: "gpt-image-2-5-flare-text-to-image",
      input: {
        prompt:
          "A cinematic night city poster with neon reflections on a rainy street.",
        aspect_ratio: "3:2",
        resolution: "1K",
        background: "transparent",
      },
    } satisfies GptImage25FlareTextToImageRequest,
  },
  {
    model: "gpt-image-2-5-sunburst-image-to-image",
    schema: GptImage25SunburstImageToImageRequestSchema,
    request: {
      model: "gpt-image-2-5-sunburst-image-to-image",
      input: {
        prompt: "Add a red bow tie to the subject.",
        input_urls: ["https://example.com/"],
        aspect_ratio: "auto",
        resolution: "4K",
        background: "opaque",
      },
    } satisfies GptImage25SunburstImageToImageRequest,
  },
  {
    model: "gpt-image-2-5-sunburst-text-to-image",
    schema: GptImage25SunburstTextToImageRequestSchema,
    request: {
      model: "gpt-image-2-5-sunburst-text-to-image",
      input: {
        prompt: "A sunburst poster with warm golden rays over a skyline.",
        aspect_ratio: "4:3",
        resolution: "2K",
        background: "opaque",
      },
    } satisfies GptImage25SunburstTextToImageRequest,
  },
] as const;

const GPT_IMAGE_25_MODELS = GPT_IMAGE_25_CONTRACTS.map(({ model }) => model);

const GPT_IMAGE_25_ALIAS_REJECTS = [
  "gpt-image-2-5",
  "gpt-image-2-5-flare",
  "gpt-image-x-flare-text-to-image",
] as const;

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

describe("Kie GPT Image 2.5 request contracts", () => {
  it.each(GPT_IMAGE_25_ALIAS_REJECTS)(
    "rejects the truncated alias %j",
    (model) => {
      for (const contract of GPT_IMAGE_25_CONTRACTS) {
        const result = contract.schema.safeParse({
          ...contract.request,
          model,
        });
        expect(result.success).toBe(false);
      }
    }
  );

  it("rejects an unknown aspect_ratio", () => {
    const base = GPT_IMAGE_25_CONTRACTS[1];
    const result = base.schema.safeParse({
      model: base.model,
      input: { ...base.request.input, aspect_ratio: "5:5" },
    });
    expect(result.success).toBe(false);
    expect(issueAt(result, ["input", "aspect_ratio"])).toBe(true);
  });

  it('rejects background "blurred"', () => {
    const base = GPT_IMAGE_25_CONTRACTS[1];
    const result = base.schema.safeParse({
      model: base.model,
      input: { ...base.request.input, background: "blurred" },
    });
    expect(result.success).toBe(false);
    expect(issueAt(result, ["input", "background"])).toBe(true);
  });
});

describe("Kie GPT Image 2.5 registries and descriptors", () => {
  it("has exactly the same four ids in the roster, guards, and descriptors", () => {
    const prefix = "gpt-image-2-5-";
    expect(
      KIE_MEDIA_MODELS.filter((model) => model.startsWith(prefix))
    ).toEqual(GPT_IMAGE_25_MODELS);
    expect(
      Object.keys(CREATE_TASK_GUARDS).filter((model) =>
        model.startsWith(prefix)
      )
    ).toEqual(GPT_IMAGE_25_MODELS);
    expect(
      Object.keys(modelInputSchemas).filter((model) => model.startsWith(prefix))
    ).toEqual(GPT_IMAGE_25_MODELS);

    for (const contract of GPT_IMAGE_25_CONTRACTS) {
      expect(CREATE_TASK_GUARDS[contract.model]).toBe(contract.schema);
    }
  });

  it("exposes exact descriptor fields with prompt and input_urls required and resolution defaulting to 1K", () => {
    for (const contract of GPT_IMAGE_25_CONTRACTS) {
      const descriptor = modelInputSchemas[contract.model];
      expect(descriptor.type, contract.model).toBe("image");
      expect(descriptor.fields.prompt.required, contract.model).toBe(true);
      expect(descriptor.fields.resolution.default, contract.model).toBe("1K");
      if (contract.model.endsWith("image-to-image")) {
        expect(descriptor.fields.input_urls.required, contract.model).toBe(
          true
        );
      } else {
        expect(descriptor.fields.input_urls, contract.model).toBeUndefined();
      }
    }
  });
});

describe("Kie GPT Image 2.5 public exports", () => {
  it("keeps root schema values identical to the zod subpath", () => {
    expect(RootGptImage25FlareTextToImageRequestSchema).toBe(
      GptImage25FlareTextToImageRequestSchema
    );
    expect(RootGptImage25FlareImageToImageRequestSchema).toBe(
      GptImage25FlareImageToImageRequestSchema
    );
    expect(RootGptImage25SunburstTextToImageRequestSchema).toBe(
      GptImage25SunburstTextToImageRequestSchema
    );
    expect(RootGptImage25SunburstImageToImageRequestSchema).toBe(
      GptImage25SunburstImageToImageRequestSchema
    );
  });
});
