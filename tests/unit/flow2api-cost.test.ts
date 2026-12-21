import { describe, expect, it } from "vitest";
import { classifyEndpoint, estimateEndpoint } from "@apicity/cost";

describe("flow2api billing", () => {
  it("meters generateContent in Flow credits without a USD estimate", () => {
    const estimate = estimateEndpoint({
      provider: "flow2api",
      method: "POST",
      dotPath: "v1beta.models.generateContent",
      payload: { contents: [{ parts: [{ text: "a lake" }] }] },
    });
    // A credit's USD value depends on the server account's plan.
    expect(estimate).toMatchObject({
      status: "unavailable",
      usd: 0,
      billing: { kind: "metered", unit: "credits" },
    });
    expect(estimate.billing.reason).toContain("Flow2API charges nothing");
    expect(
      classifyEndpoint("flow2api", "POST", "v1beta.models.generateContent")
    ).toBe("prohibitive");
  });

  it("bills chat completions the same way", () => {
    expect(
      estimateEndpoint({
        provider: "flow2api",
        method: "POST",
        dotPath: "v1.chat.completions",
        payload: {
          model: "nano-banana-3",
          messages: [{ role: "user", content: "a lake" }],
        },
      })
    ).toMatchObject({
      status: "unavailable",
      usd: 0,
      billing: { kind: "metered", unit: "credits" },
    });
    expect(classifyEndpoint("flow2api", "POST", "v1.chat.completions")).toBe(
      "prohibitive"
    );
  });

  it("bills the stream route the same way", () => {
    expect(
      estimateEndpoint({
        provider: "flow2api",
        method: "POST",
        dotPath: "v1beta.models.streamGenerateContent",
        payload: { contents: [{ parts: [{ text: "a lake" }] }] },
      })
    ).toMatchObject({
      status: "unavailable",
      usd: 0,
      billing: { kind: "metered", unit: "credits" },
    });
    expect(
      classifyEndpoint(
        "flow2api",
        "POST",
        "v1beta.models.streamGenerateContent"
      )
    ).toBe("prohibitive");
  });

  it("reads the model catalogs and one model for free", () => {
    expect(
      estimateEndpoint({
        provider: "flow2api",
        method: "GET",
        dotPath: "v1.models",
      })
    ).toMatchObject({ status: "zero", usd: 0, billing: { kind: "free" } });
    expect(classifyEndpoint("flow2api", "GET", "v1.models")).toBe("cheap");
    expect(
      estimateEndpoint({
        provider: "flow2api",
        method: "GET",
        dotPath: "v1.models.aliases",
      })
    ).toMatchObject({ status: "zero", usd: 0, billing: { kind: "free" } });
    expect(classifyEndpoint("flow2api", "GET", "v1.models.aliases")).toBe(
      "cheap"
    );
    expect(
      estimateEndpoint({
        provider: "flow2api",
        method: "GET",
        dotPath: "v1beta.models",
      })
    ).toMatchObject({ status: "zero", usd: 0, billing: { kind: "free" } });
    expect(classifyEndpoint("flow2api", "GET", "v1beta.models")).toBe("cheap");
    expect(
      estimateEndpoint({
        provider: "flow2api",
        method: "GET",
        dotPath: "v1beta.models.retrieve",
      })
    ).toMatchObject({ status: "zero", usd: 0, billing: { kind: "free" } });
    expect(classifyEndpoint("flow2api", "GET", "v1beta.models.retrieve")).toBe(
      "cheap"
    );
  });
});
