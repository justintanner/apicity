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
});
