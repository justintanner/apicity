import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  getZodDefaultValue,
  getZodEnumValues,
  getZodObjectShape,
  isOptionalZodSchema,
  zodToJsonSchema,
  type JsonSchema,
} from "../../packages/cli/src/schema";
import {
  AlibabaMultimodalGenerationRequestSchema,
  AlibabaQwenImageEditSlotsSchema,
  AlibabaQwenImageGenerationSlotsSchema,
  AlibabaVideoMediaTypeSchema,
  AlibabaVideoSynthesisModelSchema,
  AlibabaVideoSynthesisRequestObjectSchema,
  AlibabaVideoSynthesisRequestSchema,
} from "../../packages/provider/alibaba/src/zod";
import {
  FalWanV2p7EditVideoRequestSchema,
  FalWanV2p7ReferenceToVideoRequestSchema,
} from "../../packages/provider/fal/src/zod";
import {
  CreateTaskRequestSchema,
  GrokImageToVideoRequestSchema,
  GrokTextToVideoRequestSchema,
  GrokVideoExtendRequestSchema,
  Seedance2FastRequestSchema,
  Wan27VideoEditRequestSchema,
} from "../../packages/provider/kie/src/zod";
import { XaiVideoGenerateRequestSchema } from "../../packages/provider/xai/src/zod";
import type { XaiVideoReferenceAudio } from "../../packages/provider/xai/src";

describe("Zod schema introspection helpers", () => {
  it("extracts enum values without direct unwrap/options access", () => {
    const wrapped = z
      .enum(["square", "wide"])
      .default("square")
      .optional()
      .nullable();

    expect(getZodEnumValues(wrapped)).toEqual(["square", "wide"]);
    expect(getZodDefaultValue(wrapped)).toBe("square");
  });

  it("extracts shapes across optional/default/nullable/refined fields", () => {
    const refinedString = z
      .string()
      .min(1)
      .refine((value) => value !== "nope");
    const schema = z.object({
      bare: z.string(),
      optional: z.string().optional(),
      defaulted: z.enum(["small", "large"]).default("small"),
      nullable: z.string().nullable(),
      refined: refinedString,
    });

    const shape = getZodObjectShape(schema);
    expect(Object.keys(shape ?? {})).toEqual([
      "bare",
      "optional",
      "defaulted",
      "nullable",
      "refined",
    ]);
    expect(isOptionalZodSchema(shape?.optional)).toBe(true);
    expect(isOptionalZodSchema(shape?.defaulted)).toBe(true);
    expect(isOptionalZodSchema(shape?.nullable)).toBe(false);

    const json = zodToJsonSchema(schema);
    const properties = propertiesOf(json);
    expect(json.required).toEqual(["bare", "nullable", "refined"]);
    expect(properties.defaulted).toMatchObject({
      type: "string",
      enum: ["small", "large"],
      default: "small",
    });
    expect(properties.nullable).toMatchObject({
      anyOf: [{ type: "string" }, { type: "null" }],
    });
  });

  it("extracts Zod 4 enum values and refined object shapes from Alibaba", () => {
    expect(getZodEnumValues(AlibabaVideoMediaTypeSchema.optional())).toEqual([
      "first_frame",
      "last_frame",
      "driving_audio",
      "first_clip",
      "video",
      "reference_image",
      "reference_video",
      "reference_audio",
      "file",
      "link",
    ]);

    // The Wan video model enum is open — `z.enum([...]).or(<alias>)` — so it is
    // a union, and getZodEnumValues only reads plain enums. The listed ids stay
    // reachable through the JSON Schema `apicity describe` actually ships, which is
    // what a client's completion list is built from.
    expect(getZodEnumValues(AlibabaVideoSynthesisModelSchema)).toEqual([]);
    expect(enumBranchOf(AlibabaVideoSynthesisModelSchema)).toEqual([
      "wan3.0-video",
      "wan3.0-video-prime",
      "wan2.7-i2v",
      "wan2.7-i2v-2026-04-25",
      "wan2.7-videoedit",
      "happyhorse-1.0-video-edit",
    ]);

    const objectShape = getZodObjectShape(
      AlibabaVideoSynthesisRequestObjectSchema
    );
    expect(Object.keys(objectShape ?? {})).toEqual([
      "model",
      "input",
      "parameters",
    ]);
    expect(enumBranchOf(objectShape?.model)).toEqual([
      "wan3.0-video",
      "wan3.0-video-prime",
      "wan2.7-i2v",
      "wan2.7-i2v-2026-04-25",
      "wan2.7-videoedit",
      "happyhorse-1.0-video-edit",
    ]);

    const shape = getZodObjectShape(AlibabaVideoSynthesisRequestSchema);
    expect(Object.keys(shape ?? {})).toEqual(["model", "input", "parameters"]);
    expect(enumBranchOf(shape?.model)).toEqual([
      "wan3.0-video",
      "wan3.0-video-prime",
      "wan2.7-i2v",
      "wan2.7-i2v-2026-04-25",
      "wan2.7-videoedit",
      "happyhorse-1.0-video-edit",
    ]);

    const json = zodToJsonSchema(AlibabaVideoSynthesisRequestSchema);
    const properties = propertiesOf(json);
    expect(properties.model).toMatchObject({
      anyOf: [
        {
          type: "string",
          enum: [
            "wan3.0-video",
            "wan3.0-video-prime",
            "wan2.7-i2v",
            "wan2.7-i2v-2026-04-25",
            "wan2.7-videoedit",
            "happyhorse-1.0-video-edit",
          ],
        },
        { type: "string" },
      ],
    });
  });
});

describe("Zod schema conversion", () => {
  it("preserves Zod 4 string, integer, array, regex, and default metadata", () => {
    const schema = zodToJsonSchema(
      z.object({
        title: z
          .string()
          .min(2)
          .max(20)
          .regex(/^[a-z]+$/),
        count: z.number().int().min(1).max(10).default(3),
        tags: z.array(z.string().min(1)).min(1).max(5),
        link: z.string().url().optional(),
      })
    );

    const props = propertiesOf(schema);
    expect(schema.required).toEqual(["title", "tags"]);
    expect(props.title.minLength).toBe(2);
    expect(props.title.maxLength).toBe(20);
    expect(props.title.pattern).toBe("^[a-z]+$");
    expect(props.count.type).toBe("integer");
    expect(props.count.minimum).toBe(1);
    expect(props.count.maximum).toBe(10);
    expect(props.count.default).toBe(3);
    expect(props.tags.minItems).toBe(1);
    expect(props.tags.maxItems).toBe(5);
    expect((props.tags.items as JsonSchema).minLength).toBe(1);
    expect(props.link.format).toBe("uri");
  });

  it("preserves constraints from a KIE Zod-derived model request schema", () => {
    const schema = zodToJsonSchema(GrokTextToVideoRequestSchema);
    const inputSchema = propertiesOf(schema).input;
    const inputProps = propertiesOf(inputSchema);

    expect(inputProps.prompt.minLength).toBe(1);
    expect(inputProps.prompt.maxLength).toBe(5000);
    expect(inputProps.duration.anyOf).toEqual([
      { type: "integer", minimum: 6, maximum: 30 },
      { type: "string", pattern: "^(?:[6-9]|[12][0-9]|30)$" },
    ]);
    expect(inputProps.resolution).toEqual({
      type: "string",
      enum: ["480p", "720p", "1080p"],
    });
    expect(inputSchema.required).not.toContain("resolution");
    expect(inputProps.resolution.default).toBeUndefined();
  });

  it("exposes the exact Grok Extend field contract", () => {
    const schema = zodToJsonSchema(GrokVideoExtendRequestSchema);
    const inputSchema = propertiesOf(schema).input;
    const inputProperties = propertiesOf(inputSchema);

    expect(inputSchema.required).toEqual([
      "task_id",
      "prompt",
      "extend_at",
      "extend_times",
    ]);
    expect(inputProperties.extend_at).toEqual({
      type: "number",
      minimum: 0,
    });
    expect(inputProperties.extend_times).toEqual({
      type: "string",
      enum: ["6", "10"],
    });
    expect(propertiesOf(schema).resolution).toEqual({
      type: "string",
      enum: ["480p", "720p"],
    });
  });

  it("exposes split Alibaba Qwen image model and slot schemas", () => {
    const requestJson = zodToJsonSchema(
      AlibabaMultimodalGenerationRequestSchema
    );
    const branches = requestJson.anyOf as Array<Record<string, unknown>>;
    expect(branches).toHaveLength(2);

    // Both Qwen enums are open, so each branch's `model` is itself an anyOf of
    // the listed ids plus the family alias. The listed ids stay first and
    // complete so agents keep their suggestion list.
    expect(openEnumBranch(propertiesOf(branches[0]).model)).toEqual([
      "qwen-image-2.0-pro",
      "qwen-image-2.0-pro-2026-03-03",
      "qwen-image-2.0",
      "qwen-image-2.0-2026-03-03",
    ]);

    expect(openEnumBranch(propertiesOf(branches[1]).model)).toEqual([
      "qwen-image-edit-max",
      "qwen-image-edit-max-2026-01-16",
      "qwen-image-edit-plus",
      "qwen-image-edit-plus-2025-12-15",
      "qwen-image-edit-plus-2025-10-30",
      "qwen-image-edit",
    ]);

    const generationSlots = propertiesOf(
      zodToJsonSchema(AlibabaQwenImageGenerationSlotsSchema)
    );
    expect(generationSlots.text).toMatchObject({
      type: "array",
      minItems: 1,
      maxItems: 1,
    });
    expect(generationSlots.images).toMatchObject({
      type: "array",
      maxItems: 3,
    });

    const editSlots = propertiesOf(
      zodToJsonSchema(AlibabaQwenImageEditSlotsSchema)
    );
    expect(editSlots.text).toMatchObject({
      type: "array",
      minItems: 1,
      maxItems: 1,
    });
    expect(editSlots.images).toMatchObject({
      type: "array",
      minItems: 1,
      maxItems: 3,
    });
  });

  it("lists KIE Zod 4 media enum defaults in JSON Schema output", () => {
    const json = zodToJsonSchema(GrokImageToVideoRequestSchema);
    const requestProperties = propertiesOf(json);
    const inputProperties = propertiesOf(requestProperties.input);

    expect(inputProperties.mode).toMatchObject({
      type: "string",
      enum: ["fun", "normal", "spicy"],
      default: "normal",
    });
    expect(inputProperties.resolution).toMatchObject({
      type: "string",
      enum: ["480p", "720p", "1080p"],
      default: "480p",
    });
    expect(json.type).toBe("object");
    expect(requestProperties.input.type).toBe("object");
    expect(inputProperties.image_urls.maxItems).toBe(7);
    expect(inputProperties.duration).toEqual({
      anyOf: [
        { type: "integer", minimum: 6, maximum: 30 },
        { type: "string", pattern: "^(?:[6-9]|[12][0-9]|30)$" },
      ],
      default: 6,
    });
    expect(inputProperties.nsfw_checker).toMatchObject({
      type: "boolean",
      default: false,
    });
  });

  it("extracts shapes from KIE refined request objects", () => {
    const seedanceShape = getZodObjectShape(Seedance2FastRequestSchema);
    const wanShape = getZodObjectShape(Wan27VideoEditRequestSchema);

    expect(Object.keys(seedanceShape ?? {})).toEqual([
      "model",
      "callBackUrl",
      "input",
    ]);
    expect(Object.keys(wanShape ?? {})).toEqual([
      "model",
      "callBackUrl",
      "input",
    ]);

    const wanJson = zodToJsonSchema(Wan27VideoEditRequestSchema);
    const wanInput = propertiesOf(propertiesOf(wanJson).input);
    expect(wanInput.duration).toMatchObject({
      type: "integer",
    });
    expect(wanInput.audio_setting).toMatchObject({
      type: "string",
      enum: ["auto", "origin"],
    });
  });

  it("exposes fal WAN 2.7 reference duration bounds in JSON Schema", () => {
    const referenceJson = zodToJsonSchema(
      FalWanV2p7ReferenceToVideoRequestSchema
    );
    const referenceProperties = propertiesOf(referenceJson);

    expect(referenceProperties.duration).toMatchObject({
      type: "integer",
      minimum: 2,
      maximum: 10,
    });

    const editJson = zodToJsonSchema(FalWanV2p7EditVideoRequestSchema);
    const editProperties = propertiesOf(editJson);
    expect(editProperties.duration).toMatchObject({
      type: "integer",
      minimum: 0,
      maximum: 10,
    });
  });

  it("exposes xAI reference images and preset voices in JSON Schema", () => {
    const voice: XaiVideoReferenceAudio = { voice_id: "Eve" };
    expect(voice.voice_id).toBe("Eve");

    const json = zodToJsonSchema(XaiVideoGenerateRequestSchema);
    const properties = propertiesOf(json);
    expect(properties.reference_images).toMatchObject({
      type: "array",
      maxItems: 14,
    });
    expect(properties.reference_audios).toMatchObject({
      type: "array",
      maxItems: 3,
    });
    expect(properties.keyframes).toMatchObject({
      type: "array",
      maxItems: 4,
    });
    expect(properties.last_frame).toBeDefined();
    const audioItems = properties.reference_audios.items as JsonSchema;
    expect(propertiesOf(audioItems)).toMatchObject({
      voice_id: { type: "string", minLength: 1 },
    });
    expect(audioItems.required).toEqual(["voice_id"]);
  });

  it("keeps KIE createTask pipeline output visible to agent consumers", () => {
    const schema = zodToJsonSchema(CreateTaskRequestSchema);
    const variants = schema.anyOf as JsonSchema[];

    expect(schema.type).toBe("object");
    expect(propertiesOf(schema).model).toBeDefined();
    expect(propertiesOf(schema).input).toBeDefined();
    expect(Array.isArray(variants)).toBe(true);
    expect(variants.length).toBeGreaterThan(1);
  });
});

// An opened model enum converts to `anyOf: [{enum: [...listed]}, {pattern}]`.
// Both branches matter: the first is the client-facing suggestion list, the
// second is the escape hatch that keeps a not-yet-listed upstream id valid.
function openEnumBranch(json: unknown): unknown[] {
  const branches = (json as JsonSchema).anyOf as JsonSchema[];
  expect(branches).toHaveLength(2);
  expect(branches[1].type).toBe("string");
  expect(branches[1].pattern).toBeDefined();
  return branches[0].enum as unknown[];
}

function enumBranchOf(schema: unknown): unknown[] {
  return openEnumBranch(zodToJsonSchema(schema));
}

function propertiesOf(schema: unknown): Record<string, JsonSchema> {
  expect(schema).toMatchObject({ type: "object" });
  const properties = (schema as JsonSchema).properties;
  expect(properties).toBeDefined();
  return properties as Record<string, JsonSchema>;
}
