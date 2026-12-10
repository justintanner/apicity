import { describe, expect, it } from "vitest";
import { type FalOpenrouterRouterDecisionsRequest } from "@apicity/fal";
import { FalOpenrouterRouterDecisionsRequestSchema as schema } from "@apicity/fal/zod";
const question = {
  type: "noul",
  instructions: "Is this message a greeting?",
} as const;
const payload = {
  state: "Hello from Apicity. Have a wonderful day.",
  questions: { is_greeting: question },
} satisfies FalOpenrouterRouterDecisionsRequest;
const record = (n: number) =>
  Object.fromEntries(
    Array.from({ length: n }, (_, i) => [String(i), "option"])
  );
describe("OpenRouter Router decisions", () => {
  it("requires state and nonempty questions and applies defaults strictly", () => {
    expect(schema.parse(payload)).toEqual({
      ...payload,
      model: "typesafe/jev-1.13",
      enable_safety_checker: true,
    });
    for (const body of [
      {},
      { state: "x" },
      { questions: payload.questions },
      { ...payload, questions: {} },
      { ...payload, extra: 1 },
    ])
      expect(schema.safeParse(body).success).toBe(false);
  });
  it.each([
    "text",
    {},
    [],
    [
      "text",
      { type: "image_url", image_url: { url: "data:image/png;base64,YQ==" } },
    ],
  ])("accepts live structured state/instructions", (value) => {
    expect(
      schema.safeParse({
        ...payload,
        state: value,
        questions: { q: { ...question, instructions: value } },
      }).success
    ).toBe(true);
  });
  it.each([null, 1, true])(
    "rejects unsupported state/instructions",
    (value) => {
      expect(schema.safeParse({ ...payload, state: value }).success).toBe(
        false
      );
      expect(
        schema.safeParse({
          ...payload,
          questions: { q: { ...question, instructions: value } },
        }).success
      ).toBe(false);
    }
  );
  it("accepts live image_urls and optional nullable session", () => {
    for (const image_urls of [
      null,
      [],
      ["https://example.com/a.png", "data:image/png;base64,YQ=="],
    ])
      expect(schema.safeParse({ ...payload, image_urls }).success).toBe(true);
    for (const image_urls of ["url", [1]])
      expect(schema.safeParse({ ...payload, image_urls }).success).toBe(false);
    for (const session_id of [null, "", "x".repeat(256)])
      expect(schema.safeParse({ ...payload, session_id }).success).toBe(true);
    expect(
      schema.safeParse({ ...payload, session_id: "x".repeat(257) }).success
    ).toBe(false);
    expect(
      schema.safeParse({ ...payload, enable_safety_checker: false }).success
    ).toBe(true);
    expect(
      schema.safeParse({ ...payload, enable_safety_checker: "true" }).success
    ).toBe(false);
  });
  it("supports vendor/model aliases while rejecting malformed model identifiers", () => {
    for (const model of [
      "typesafe/jev-1.13",
      "typesafe/jev-1.14",
      "vendor/new-model-v2",
    ])
      expect(schema.safeParse({ ...payload, model }).success).toBe(true);
    for (const model of [
      "",
      "typo",
      "/model",
      "vendor/",
      "vendor/model with spaces",
    ])
      expect(schema.safeParse({ ...payload, model }).success).toBe(false);
  });
  it("requires a supported question discriminator and instructions", () => {
    for (const q of [
      { type: "bad", instructions: "x" },
      { type: "noul" },
      { instructions: "x" },
      { type: "choice", instructions: "x" },
      { type: "score", instructions: "x" },
    ])
      expect(schema.safeParse({ ...payload, questions: { q } }).success).toBe(
        false
      );
  });
  it("validates noul outcome criteria", () => {
    for (const criteria of [
      null,
      { true: "yes", false: "no" },
      { true: { x: 1 }, false: [] },
    ])
      expect(
        schema.safeParse({
          ...payload,
          questions: { q: { ...question, criteria } },
        }).success
      ).toBe(true);
    for (const criteria of [{}, { true: "yes" }, { true: 1, false: false }])
      expect(
        schema.safeParse({
          ...payload,
          questions: { q: { ...question, criteria } },
        }).success
      ).toBe(false);
  });
  it("validates choice count and structured option values", () => {
    for (const n of [2, 255])
      expect(
        schema.safeParse({
          ...payload,
          questions: {
            q: {
              type: "choice",
              instructions: { text: "choose" },
              criteria: record(n),
            },
          },
        }).success
      ).toBe(true);
    for (const n of [0, 1, 256])
      expect(
        schema.safeParse({
          ...payload,
          questions: {
            q: { type: "choice", instructions: "choose", criteria: record(n) },
          },
        }).success
      ).toBe(false);
    expect(
      schema.safeParse({
        ...payload,
        questions: {
          q: {
            type: "choice",
            instructions: [],
            criteria: { a: null, b: { x: 1 }, c: [] },
          },
        },
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        ...payload,
        questions: {
          q: {
            type: "choice",
            instructions: "choose",
            criteria: { a: 1, b: true },
          },
        },
      }).success
    ).toBe(false);
  });
  it("validates score level count and structured descriptions", () => {
    for (const n of [2, 10])
      expect(
        schema.safeParse({
          ...payload,
          questions: {
            q: {
              type: "score",
              instructions: [],
              criteria: Array(n).fill("level"),
            },
          },
        }).success
      ).toBe(true);
    for (const criteria of [
      [],
      ["one"],
      Array(11).fill("level"),
      [null, "x"],
      [1, "x"],
    ])
      expect(
        schema.safeParse({
          ...payload,
          questions: { q: { type: "score", instructions: "score", criteria } },
        }).success
      ).toBe(false);
  });
});
