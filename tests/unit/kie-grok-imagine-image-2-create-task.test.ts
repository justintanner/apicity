import { describe, expect, it } from "vitest";

import {
  GrokImagineImage2ImageEditRequestSchema as RootGrokImagineImage2ImageEditRequestSchema,
  GrokImagineImage2SegmentEditRequestSchema as RootGrokImagineImage2SegmentEditRequestSchema,
  GrokImagineImage2SegmentMapRequestSchema as RootGrokImagineImage2SegmentMapRequestSchema,
  GrokImagineImage2TextToImageRequestSchema as RootGrokImagineImage2TextToImageRequestSchema,
  type GrokImagineImage2ImageEditRequest,
  type GrokImagineImage2SegmentEditRequest,
  type GrokImagineImage2SegmentMapRequest,
  type GrokImagineImage2TextToImageRequest,
} from "@apicity/kie";
import {
  GrokImagineImage2ImageEditRequestSchema,
  GrokImagineImage2SegmentEditRequestSchema,
  GrokImagineImage2SegmentMapRequestSchema,
  GrokImagineImage2TextToImageRequestSchema,
  KIE_MEDIA_MODELS,
} from "@apicity/kie/zod";

import { CREATE_TASK_GUARDS } from "../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";

const GROK_IMAGINE_IMAGE_2_CONTRACTS = [
  {
    model: "grok-imagine-image-2-0/text-to-image",
    schema: GrokImagineImage2TextToImageRequestSchema,
    request: {
      model: "grok-imagine-image-2-0/text-to-image",
      input: {
        prompt:
          "A white cat with mismatched yellow and blue eyes in soft light",
        aspect_ratio: "1:1",
      },
    } satisfies GrokImagineImage2TextToImageRequest,
  },
  {
    model: "grok-imagine-image-2-0/segment-map",
    schema: GrokImagineImage2SegmentMapRequestSchema,
    request: {
      model: "grok-imagine-image-2-0/segment-map",
      input: { task_id: "task-cat-source" },
    } satisfies GrokImagineImage2SegmentMapRequest,
  },
  {
    model: "grok-imagine-image-2-0/image-edit",
    schema: GrokImagineImage2ImageEditRequestSchema,
    request: {
      model: "grok-imagine-image-2-0/image-edit",
      input: {
        prompt: "Give the cat a red bow tie",
        aspect_ratio: "1:1",
        image_urls: ["https://example.com/cat.jpg"],
      },
    } satisfies GrokImagineImage2ImageEditRequest,
  },
  {
    model: "grok-imagine-image-2-0/segment-edit",
    schema: GrokImagineImage2SegmentEditRequestSchema,
    request: {
      model: "grok-imagine-image-2-0/segment-edit",
      input: {
        prompt: "Give the cat a red bow tie",
        task_id: "task-cat-source",
        mask_indexs: [1],
      },
    } satisfies GrokImagineImage2SegmentEditRequest,
  },
] as const;

const GROK_IMAGINE_IMAGE_2_MODELS = GROK_IMAGINE_IMAGE_2_CONTRACTS.map(
  ({ model }) => model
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

describe("Kie Grok Imagine Image 2.0 request contracts", () => {
  // KIE moved the task_id + mask_indexs form to segment-edit by 2026-11-19
  // and re-pointed image-edit to image_urls (ac-sb6m5h).
  it("refuses image-edit's retired task_id form, which segment-edit keeps", () => {
    const retired = {
      prompt: "Remove the selected person",
      task_id: "task-source",
      mask_indexs: [1, 2],
    };
    const result = GrokImagineImage2ImageEditRequestSchema.safeParse({
      model: "grok-imagine-image-2-0/image-edit",
      input: retired,
    });
    expect(result.success).toBe(false);
    expect(issueAt(result, ["input", "image_urls"])).toBe(true);
    expect(issueAt(result, ["input", "aspect_ratio"])).toBe(true);

    expect(
      GrokImagineImage2SegmentEditRequestSchema.parse({
        model: "grok-imagine-image-2-0/segment-edit",
        input: retired,
      }).input.mask_indexs
    ).toEqual([1, 2]);
  });

  it("rejects invalid text-to-image prompts and aspect ratios", () => {
    const base = GROK_IMAGINE_IMAGE_2_CONTRACTS[0].request;
    const cases = [
      { input: { aspect_ratio: "1:1" }, path: ["input", "prompt"] },
      {
        input: { prompt: "", aspect_ratio: "1:1" },
        path: ["input", "prompt"],
      },
      {
        input: { prompt: base.input.prompt },
        path: ["input", "aspect_ratio"],
      },
      {
        input: { prompt: base.input.prompt, aspect_ratio: "4:3" },
        path: ["input", "aspect_ratio"],
      },
    ] as const;

    for (const invalid of cases) {
      const result = GrokImagineImage2TextToImageRequestSchema.safeParse({
        model: base.model,
        input: invalid.input,
      });
      expect(result.success).toBe(false);
      expect(issueAt(result, [...invalid.path])).toBe(true);
    }
  });

  it("rejects invalid image-edit prompts, aspect ratios, and image URLs", () => {
    const base = GROK_IMAGINE_IMAGE_2_CONTRACTS[2].request;
    const url = (n: number) => `https://example.com/cat-${n}.jpg`;
    const cases = [
      {
        input: { aspect_ratio: "1:1", image_urls: [url(1)] },
        path: ["input", "prompt"],
      },
      {
        input: { ...base.input, prompt: "" },
        path: ["input", "prompt"],
      },
      {
        input: { ...base.input, prompt: "x".repeat(8001) },
        path: ["input", "prompt"],
      },
      {
        input: { prompt: base.input.prompt, image_urls: [url(1)] },
        path: ["input", "aspect_ratio"],
      },
      {
        input: { ...base.input, aspect_ratio: "4:3" },
        path: ["input", "aspect_ratio"],
      },
      {
        input: { prompt: base.input.prompt, aspect_ratio: "1:1" },
        path: ["input", "image_urls"],
      },
      {
        input: { ...base.input, image_urls: [] },
        path: ["input", "image_urls"],
      },
      {
        input: { ...base.input, image_urls: [1, 2, 3, 4, 5, 6].map(url) },
        path: ["input", "image_urls"],
      },
      {
        input: { ...base.input, image_urls: ["cat.jpg"] },
        path: ["input", "image_urls", "0"],
      },
    ] as const;

    for (const invalid of cases) {
      const result = GrokImagineImage2ImageEditRequestSchema.safeParse({
        model: base.model,
        input: invalid.input,
      });
      expect(result.success).toBe(false);
      expect(issueAt(result, [...invalid.path])).toBe(true);
    }
  });

  it("rejects segment-edit inputs and mask indices below 0", () => {
    const base = GROK_IMAGINE_IMAGE_2_CONTRACTS[3].request;
    const cases = [
      { input: { task_id: base.input.task_id }, path: ["input", "prompt"] },
      {
        input: { prompt: base.input.prompt },
        path: ["input", "task_id"],
      },
      {
        input: { prompt: base.input.prompt, task_id: "" },
        path: ["input", "task_id"],
      },
      {
        input: { ...base.input, mask_indexs: [] },
        path: ["input", "mask_indexs"],
      },
      // The segment-map result counts from 0, and segment-edit documents
      // `minimum: 0` since 2026-11-19 (ac-4asuok); -1 names no segment.
      {
        input: { ...base.input, mask_indexs: [-1] },
        path: ["input", "mask_indexs", "0"],
      },
      {
        input: { ...base.input, mask_indexs: [1.5] },
        path: ["input", "mask_indexs", "0"],
      },
    ] as const;

    for (const invalid of cases) {
      const result = GrokImagineImage2SegmentEditRequestSchema.safeParse({
        model: base.model,
        input: invalid.input,
      });
      expect(result.success).toBe(false);
      expect(issueAt(result, [...invalid.path])).toBe(true);
    }
  });

  it.each([[[0]], [[1]], [[0, 2]]])(
    "accepts segment-edit mask_indexs %j",
    (mask_indexs) => {
      const base = GROK_IMAGINE_IMAGE_2_CONTRACTS[3].request;
      const result = GrokImagineImage2SegmentEditRequestSchema.safeParse({
        model: base.model,
        input: { ...base.input, mask_indexs },
      });
      expect(result.success).toBe(true);
      expect(result.data?.input.mask_indexs).toEqual(mask_indexs);
    }
  );
});

describe("Kie Grok Imagine Image 2.0 registries and descriptors", () => {
  it("has exactly the same four ids in the roster, guards, and descriptors", () => {
    const prefix = "grok-imagine-image-2-0/";
    expect(
      KIE_MEDIA_MODELS.filter((model) => model.startsWith(prefix))
    ).toEqual(GROK_IMAGINE_IMAGE_2_MODELS);
    expect(
      Object.keys(CREATE_TASK_GUARDS).filter((model) =>
        model.startsWith(prefix)
      )
    ).toEqual(GROK_IMAGINE_IMAGE_2_MODELS);
    expect(
      Object.keys(modelInputSchemas).filter((model) => model.startsWith(prefix))
    ).toEqual(GROK_IMAGINE_IMAGE_2_MODELS);

    for (const contract of GROK_IMAGINE_IMAGE_2_CONTRACTS) {
      expect(CREATE_TASK_GUARDS[contract.model]).toBe(contract.schema);
    }
  });

  it("exposes exact descriptor fields and constraints", () => {
    const textToImage =
      modelInputSchemas["grok-imagine-image-2-0/text-to-image"];
    expect(textToImage.type).toBe("image");
    expect(Object.keys(textToImage.fields).sort()).toEqual([
      "aspect_ratio",
      "prompt",
    ]);
    expect(textToImage.fields.prompt).toMatchObject({
      type: "string",
      required: true,
      minLength: 1,
    });
    expect(textToImage.fields.aspect_ratio).toMatchObject({
      type: "string",
      required: true,
      enum: ["1:1", "2:3", "3:2", "16:9", "9:16"],
    });
    expect(textToImage.fields.aspect_ratio.default).toBeUndefined();

    const segmentMap = modelInputSchemas["grok-imagine-image-2-0/segment-map"];
    expect(segmentMap.type).toBe("image");
    expect(Object.keys(segmentMap.fields)).toEqual(["task_id", "image_url"]);
    expect(Object.keys(segmentMap.fields)).toEqual(
      Object.keys(GrokImagineImage2SegmentMapRequestSchema.shape.input.shape)
    );
    // oneOf { task_id } | { image_url } (ac-mtdgxe): neither is required alone.
    expect(segmentMap.fields.task_id).toMatchObject({
      type: "string",
      minLength: 1,
    });
    expect(segmentMap.fields.task_id.required).toBeUndefined();
    expect(segmentMap.fields.image_url).toMatchObject({ type: "string" });
    expect(segmentMap.fields.image_url.required).toBeUndefined();
    for (const field of ["task_id", "image_url"]) {
      expect(segmentMap.fields[field].description).toContain(
        "exactly one of task_id or image_url"
      );
    }
    expect(segmentMap.fields.task_id.description).toContain("segments[]");
    expect(segmentMap.fields.task_id.description).toContain("maskUrl");
    expect(segmentMap.fields.task_id.description).toContain("name");
    expect(segmentMap.fields.task_id.description).toContain("index");

    const imageEdit = modelInputSchemas["grok-imagine-image-2-0/image-edit"];
    expect(imageEdit.type).toBe("image");
    expect(Object.keys(imageEdit.fields).sort()).toEqual([
      "aspect_ratio",
      "image_urls",
      "prompt",
    ]);
    expect(Object.keys(imageEdit.fields).sort()).toEqual(
      Object.keys(
        GrokImagineImage2ImageEditRequestSchema.shape.input.shape
      ).sort()
    );
    expect(imageEdit.fields.prompt).toMatchObject({
      type: "string",
      required: true,
      minLength: 1,
      maxLength: 8000,
    });
    expect(imageEdit.fields.aspect_ratio).toMatchObject({
      type: "string",
      required: true,
      enum: ["1:1", "2:3", "3:2", "16:9", "9:16", "auto"],
    });
    expect(imageEdit.fields.aspect_ratio.default).toBeUndefined();
    expect(imageEdit.fields.image_urls).toMatchObject({
      type: "array",
      required: true,
      minItems: 1,
      maxItems: 5,
      items: { type: "string" },
    });
    expect(imageEdit.fields.image_urls.description).toContain("segment-edit");

    const segmentEdit =
      modelInputSchemas["grok-imagine-image-2-0/segment-edit"];
    expect(segmentEdit.type).toBe("image");
    expect(Object.keys(segmentEdit.fields).sort()).toEqual([
      "mask_indexs",
      "prompt",
      "task_id",
    ]);
    expect(segmentEdit.fields.prompt).toMatchObject({
      type: "string",
      required: true,
      minLength: 1,
    });
    expect(segmentEdit.fields.task_id).toMatchObject({
      type: "string",
      required: true,
      minLength: 1,
    });
    expect(segmentEdit.fields.mask_indexs).toMatchObject({
      type: "array",
      minItems: 1,
      items: { type: "integer", minimum: 0 },
    });
    expect(segmentEdit.fields.mask_indexs.description).toContain(
      "counted from 0"
    );
    expect(segmentEdit.fields.mask_indexs.description).not.toMatch(
      /one-based|positive integer/
    );
    expect(segmentEdit.fields.mask_indexs.required).toBeUndefined();
  });
});

describe("Kie Grok Imagine Image 2.0 public exports", () => {
  it("keeps root schema values identical to the zod subpath", () => {
    expect(RootGrokImagineImage2TextToImageRequestSchema).toBe(
      GrokImagineImage2TextToImageRequestSchema
    );
    expect(RootGrokImagineImage2SegmentMapRequestSchema).toBe(
      GrokImagineImage2SegmentMapRequestSchema
    );
    expect(RootGrokImagineImage2ImageEditRequestSchema).toBe(
      GrokImagineImage2ImageEditRequestSchema
    );
    expect(RootGrokImagineImage2SegmentEditRequestSchema).toBe(
      GrokImagineImage2SegmentEditRequestSchema
    );
  });
});
