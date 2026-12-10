import { describe, expect, expectTypeOf, it } from "vitest";

import {
  type Wan27ImageParsedRequest,
  type Wan27ImageProParsedRequest,
  type Wan27ImageProRequest,
  type Wan27ImageProRequestInput,
  type Wan27ImageRequest,
  type Wan27ImageRequestInput,
} from "@apicity/kie";
import {
  Wan27ImageInputSchema,
  Wan27ImageProRequestSchema,
  Wan27ImageRequestSchema,
} from "@apicity/kie/zod";

import { modelInputSchemas } from "../../../packages/provider/kie/src/model-schemas";

const PROMPT = "Place a small lantern beside the cabin door.";
const COORDINATE_INDEXES = [0, 1, 2, 3] as const;
const INTEGER_BOX = [
  Number.MIN_SAFE_INTEGER - 1,
  0,
  42,
  Number.MAX_SAFE_INTEGER + 1,
] as const;
const OMITTED_BBOX = Symbol("omitted bbox_list");

const MODEL_CASES = [
  {
    model: "wan/2-7-image",
    schema: Wan27ImageRequestSchema,
    guardedFractionIndex: 0,
  },
  {
    model: "wan/2-7-image-pro",
    schema: Wan27ImageProRequestSchema,
    guardedFractionIndex: 3,
  },
] as const;

const NON_INTEGER_COORDINATES = [
  { label: "numeric string", value: "1" },
  { label: "NaN", value: Number.NaN },
  { label: "positive infinity", value: Number.POSITIVE_INFINITY },
  { label: "negative infinity", value: Number.NEGATIVE_INFINITY },
] as const;

function boxWithCoordinate(index: number, value: unknown): unknown[] {
  const box: unknown[] = [0, 1, 2, 3];
  box[index] = value;
  return box;
}

function requestWithBbox(
  model: (typeof MODEL_CASES)[number]["model"],
  bboxList: unknown
): Record<string, unknown> {
  return {
    model,
    input: {
      prompt: PROMPT,
      resolution: "2K",
      bbox_list: bboxList,
    },
  };
}

type Coordinate<T extends number[][][] | undefined> =
  NonNullable<T>[number][number][number];

describe("KIE WAN 2.7 image bounding-box contract", () => {
  describe("shared input schema", () => {
    it("accepts and preserves representative unbounded integers", () => {
      const result = Wan27ImageInputSchema.safeParse({
        prompt: PROMPT,
        bbox_list: [[INTEGER_BOX]],
      });

      expect(result.success).toBe(true);
      if (!result.success) throw result.error;
      expect(result.data.bbox_list?.[0]?.[0]).toEqual(INTEGER_BOX);
    });

    it.each(COORDINATE_INDEXES)(
      "rejects a fraction at coordinate index %i",
      (index) => {
        const result = Wan27ImageInputSchema.safeParse({
          prompt: PROMPT,
          bbox_list: [[boxWithCoordinate(index, index + 0.5)]],
        });

        expect(result.success).toBe(false);
        if (result.success) throw new Error("expected fractional rejection");
        expect(result.error.issues).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ path: ["bbox_list", 0, 0, index] }),
          ])
        );
      }
    );

    it.each(NON_INTEGER_COORDINATES)(
      "rejects $label without coercion",
      ({ value }) => {
        const result = Wan27ImageInputSchema.safeParse({
          prompt: PROMPT,
          bbox_list: [[boxWithCoordinate(2, value)]],
        });

        expect(result.success).toBe(false);
        if (result.success) throw new Error("expected coordinate rejection");
        expect(result.error.issues).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ path: ["bbox_list", 0, 0, 2] }),
          ])
        );
      }
    );

    it.each([
      { label: "omission", bboxList: OMITTED_BBOX, accepted: true },
      { label: "an empty outer list", bboxList: [], accepted: true },
      { label: "an empty per-image list", bboxList: [[]], accepted: true },
      {
        label: "an outer list longer than input_urls permits",
        bboxList: Array.from({ length: 10 }, () => []),
        accepted: true,
      },
      {
        label: "two boxes for one image",
        bboxList: [
          [
            [0, 1, 2, 3],
            [4, 5, 6, 7],
          ],
        ],
        accepted: true,
      },
      {
        label: "a three-coordinate box",
        bboxList: [[[0, 1, 2]]],
        accepted: false,
      },
      {
        label: "a five-coordinate box",
        bboxList: [[[0, 1, 2, 3, 4]]],
        accepted: false,
      },
      {
        label: "three boxes for one image",
        bboxList: [
          [
            [0, 1, 2, 3],
            [4, 5, 6, 7],
            [8, 9, 10, 11],
          ],
        ],
        accepted: false,
      },
    ])("preserves structural behavior for $label", ({ bboxList, accepted }) => {
      const input = {
        prompt: PROMPT,
        ...(bboxList === OMITTED_BBOX ? {} : { bbox_list: bboxList }),
      };

      expect(Wan27ImageInputSchema.safeParse(input).success).toBe(accepted);
    });
  });

  describe.each(MODEL_CASES)("$model exact schema", ({ model, schema }) => {
    it.each(COORDINATE_INDEXES)(
      "rejects a fraction at coordinate index %i",
      (index) => {
        const result = schema.safeParse(
          requestWithBbox(model, [[boxWithCoordinate(index, index + 0.25)]])
        );

        expect(result.success).toBe(false);
        if (result.success) throw new Error("expected fractional rejection");
        expect(result.error.issues).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              path: ["input", "bbox_list", 0, 0, index],
            }),
          ])
        );
      }
    );

    it.each(NON_INTEGER_COORDINATES)(
      "rejects $label at the coordinate leaf",
      ({ value }) => {
        const result = schema.safeParse(
          requestWithBbox(model, [[boxWithCoordinate(1, value)]])
        );

        expect(result.success).toBe(false);
        if (result.success) throw new Error("expected coordinate rejection");
        expect(result.error.issues).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              path: ["input", "bbox_list", 0, 0, 1],
            }),
          ])
        );
      }
    );
  });

  it("shares the complete nested integer descriptor across both models", () => {
    const imageField = modelInputSchemas["wan/2-7-image"].fields.bbox_list;
    const proField = modelInputSchemas["wan/2-7-image-pro"].fields.bbox_list;

    expect(imageField).toBe(proField);
    expect(imageField.type).toBe("array");
    expect(imageField).not.toHaveProperty("required");
    expect(imageField).not.toHaveProperty("minItems");
    expect(imageField).not.toHaveProperty("maxItems");
    expect(imageField).not.toHaveProperty("default");
    expect(imageField.description).toContain("max 2 per image");
    expect(imageField.description).toContain("four integer coordinates");
    expect(imageField.description).toContain("[x1, y1, x2, y2]");

    const perImage = imageField.items;
    expect(perImage).toMatchObject({ type: "array", maxItems: 2 });
    expect(perImage).not.toHaveProperty("minItems");
    const box = perImage?.items;
    expect(box).toMatchObject({
      type: "array",
      minItems: 4,
      maxItems: 4,
    });
    const coordinate = box?.items;
    expect(coordinate).toEqual({ type: "integer" });
    expect(coordinate).not.toHaveProperty("minimum");
    expect(coordinate).not.toHaveProperty("maximum");
    expect(coordinate).not.toHaveProperty("default");
  });

  it("keeps request and parsed coordinate leaves typed as numbers", () => {
    expectTypeOf<
      Coordinate<Wan27ImageRequest["input"]["bbox_list"]>
    >().toEqualTypeOf<number>();
    expectTypeOf<
      Coordinate<Wan27ImageRequestInput["input"]["bbox_list"]>
    >().toEqualTypeOf<number>();
    expectTypeOf<
      Coordinate<Wan27ImageParsedRequest["input"]["bbox_list"]>
    >().toEqualTypeOf<number>();
    expectTypeOf<
      Coordinate<Wan27ImageProRequest["input"]["bbox_list"]>
    >().toEqualTypeOf<number>();
    expectTypeOf<
      Coordinate<Wan27ImageProRequestInput["input"]["bbox_list"]>
    >().toEqualTypeOf<number>();
    expectTypeOf<
      Coordinate<Wan27ImageProParsedRequest["input"]["bbox_list"]>
    >().toEqualTypeOf<number>();
  });
});
