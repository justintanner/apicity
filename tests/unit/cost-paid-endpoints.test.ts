import { describe, it, expect } from "vitest";
import { PAID_ENDPOINTS } from "../../packages/provider/cost/src/paid-endpoints";

describe("paid-endpoint registry", () => {
  it("has the expected paid entries for KIE media generation", () => {
    const entries = [
      { method: "POST", dotPath: "api.v1.jobs.createTask" },
      { method: "POST", dotPath: "api.v1.veo.generate" },
      { method: "POST", dotPath: "api.v1.veo.extend" },
      { method: "GET", dotPath: "api.v1.veo.get1080pVideo" },
      { method: "POST", dotPath: "api.v1.veo.get4kVideo" },
    ];
    for (const { method, dotPath } of entries) {
      const entry = PAID_ENDPOINTS.find(
        (e) =>
          e.key.provider === "kie" &&
          e.key.method === method &&
          e.key.dotPath === dotPath
      );
      expect(entry).toBeDefined();
      expect(entry!.info.reason).toMatch(/direct marginal compute cost/);
      expect(entry!.info.estimatorId).toBe("kie-per-unit");
      expect(entry!.info.costNotes).toMatch(/Billed per/);
    }
  });

  it("registry is small and reviewable", () => {
    expect(PAID_ENDPOINTS.length).toBeGreaterThanOrEqual(1);
    // Every entry must have a human-readable reason.
    for (const entry of PAID_ENDPOINTS) {
      expect(entry.info.reason).toBeTruthy();
      expect(typeof entry.info.reason).toBe("string");
    }
  });
});
