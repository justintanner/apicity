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
  AlibabaVideoMediaTypeSchema,
  AlibabaVideoSynthesisModelSchema,
  AlibabaVideoSynthesisRequestObjectSchema,
  AlibabaVideoSynthesisRequestSchema,
} from "../../packages/provider/alibaba/src/zod";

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
      "happywan",
      "happywan-prime",
      "happywan-prime-us",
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
      "happywan",
      "happywan-prime",
      "happywan-prime-us",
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
      "happywan",
      "happywan-prime",
      "happywan-prime-us",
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
            "happywan",
            "happywan-prime",
            "happywan-prime-us",
          ],
        },
        { type: "string" },
      ],
    });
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
