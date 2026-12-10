import { describe, expect, it } from "vitest";
import { type FalMurekaApiGeneratePodcastRequest } from "@apicity/fal";
import { FalMurekaApiGeneratePodcastRequestSchema as schema } from "@apicity/fal/zod";
const recorded = {
  conversations: [
    { text: "Hello from Apicity. Have a wonderful day.", voice: "Emma" },
    { text: "A red panda waves once, then holds still.", voice: "Ethan" },
  ],
} satisfies FalMurekaApiGeneratePodcastRequest;
const accepts = (body: Record<string, unknown>) =>
  schema.safeParse({ ...recorded, ...body }).success;

describe("Mureka podcast generation", () => {
  it("requires conversations without adding defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(["conversations"]);
    expect(schema.parse(recorded)).toEqual(recorded);
    for (const body of [{}, { conversations: null }, { conversations: {} }])
      expect(schema.safeParse(body).success).toBe(false);
    expect(accepts({ extra: true })).toBe(true);
  });
  it("bounds conversations at one to ten turns", () => {
    for (const count of [1, 10])
      expect(
        accepts({ conversations: Array(count).fill(recorded.conversations[0]) })
      ).toBe(true);
    for (const count of [0, 11])
      expect(
        accepts({ conversations: Array(count).fill(recorded.conversations[0]) })
      ).toBe(false);
  });
  it("requires text and voice for each turn", () => {
    for (const turn of [{}, { text: "hi" }, { voice: "Emma" }, null, "hi"])
      expect(accepts({ conversations: [turn] })).toBe(false);
  });
  it("bounds each text at one to four hundred characters", () => {
    for (const text of ["a", "a".repeat(400)])
      expect(accepts({ conversations: [{ text, voice: "Emma" }] })).toBe(true);
    for (const text of ["", "a".repeat(401), null, 1])
      expect(accepts({ conversations: [{ text, voice: "Emma" }] })).toBe(false);
  });
  it("accepts only the five documented voices", () => {
    for (const voice of ["Ethan", "Victoria", "Jake", "Luna", "Emma"])
      expect(accepts({ conversations: [{ text: "hi", voice }] })).toBe(true);
    for (const voice of ["ethan", "Other", "", null, 1])
      expect(accepts({ conversations: [{ text: "hi", voice }] })).toBe(false);
  });
});
