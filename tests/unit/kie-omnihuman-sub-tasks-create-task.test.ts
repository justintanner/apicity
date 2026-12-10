import { describe, it, expect } from "vitest";
import {
  Omnihuman15HumanIdentificationRequestSchema,
  Omnihuman15SubjectDetectionRequestSchema,
  KieMediaModelSchema,
} from "../../packages/provider/kie/src/zod";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";

describe("Omnihuman 1.5 sub-tasks createTask models (ac-v921wc)", () => {
  const models = [
    "omnihuman-1-5/human-identification",
    "omnihuman-1-5/subject-detection",
  ] as const;

  it.each(models)("lists %s on KieMediaModelSchema", (model) => {
    expect(KieMediaModelSchema.safeParse(model).success).toBe(true);
  });

  it("rejects human-identification without image_url", () => {
    expect(
      Omnihuman15HumanIdentificationRequestSchema.safeParse({
        model: "omnihuman-1-5/human-identification",
        input: {},
      }).success
    ).toBe(false);
  });

  it("rejects subject-detection with a non-URL image_url", () => {
    expect(
      Omnihuman15SubjectDetectionRequestSchema.safeParse({
        model: "omnihuman-1-5/subject-detection",
        input: {
          image_url: "not-a-url",
        },
      }).success
    ).toBe(false);
  });

  it("rejects bad callBackUrl on human-identification", () => {
    expect(
      Omnihuman15HumanIdentificationRequestSchema.safeParse({
        model: "omnihuman-1-5/human-identification",
        callBackUrl: "not-a-url",
        input: {
          image_url: "https://example.com/portrait.png",
        },
      }).success
    ).toBe(false);
  });

  it("exposes modelInputSchemas for both sub-task models", () => {
    expect(modelInputSchemas["omnihuman-1-5/human-identification"].type).toBe(
      "image"
    );
    expect(
      modelInputSchemas["omnihuman-1-5/human-identification"].fields.image_url
        ?.required
    ).toBe(true);
    expect(modelInputSchemas["omnihuman-1-5/subject-detection"].type).toBe(
      "image"
    );
    expect(
      modelInputSchemas["omnihuman-1-5/subject-detection"].fields.image_url
        ?.required
    ).toBe(true);
  });
});
