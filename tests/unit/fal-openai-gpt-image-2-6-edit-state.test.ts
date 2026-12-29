import { describe, expect, it } from "vitest";
import {
  FalOpenaiGptImage2p6FlareEditRequestSchema,
  FalOpenaiGptImage2p6SunburstEditRequestSchema,
} from "@apicity/fal/zod";
import { computeEstimate } from "@apicity/cost";

describe.each([
  ["flare", FalOpenaiGptImage2p6FlareEditRequestSchema],
  ["sunburst", FalOpenaiGptImage2p6SunburstEditRequestSchema],
] as const)("GPT Image 2.6 %s edit state", (model, schema) => {
  const request = {
    prompt: "Brighten the sky",
    image_urls: ["https://example.com/latest.png"],
  };

  it("requests state only when opted in", () => {
    const parsed = schema.parse(request);
    expect(parsed.return_edit_state).toBe(false);
    expect(parsed.encrypted_edit_state).toBeUndefined();
    expect(
      schema.parse({ ...request, return_edit_state: true }).return_edit_state
    ).toBe(true);
    expect(
      schema.safeParse({ ...request, return_edit_state: "true" }).success
    ).toBe(false);
    expect(schema.shape.return_edit_state.description).toContain(
      "mask or markup"
    );
  });

  it("accepts null or 1 to 33,555,456 characters of state", () => {
    const state = schema.shape.encrypted_edit_state;
    expect(state.description).toContain("more input tokens");
    expect(state.parse(null)).toBeNull();
    expect(state.safeParse("").success).toBe(false);
    expect(state.parse("x")).toBe("x");
    const longest = "x".repeat(33_555_456);
    expect(state.safeParse(longest).success).toBe(true);
    expect(state.safeParse(longest + "x").success).toBe(false);
  });

  it("preserves the state and warns that the token count varies", () => {
    const payload = schema.parse({
      ...request,
      encrypted_edit_state: "opaque==",
    });
    expect(payload.encrypted_edit_state).toBe("opaque==");
    const result = computeEstimate({
      provider: "fal",
      endpoint: `openai/gpt-image-2.6/${model}/edit`,
      payload,
    });
    expect(result.usd).toBe(0);
    expect(result.warnings[0]).toContain("do not fix actual token usage");
  });
});
