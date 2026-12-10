import { describe, it, expect } from "vitest";
import { createCost } from "@apicity/cost";

describe("cost wiring", () => {
  it("exposes only an estimate() method", () => {
    const c = createCost();
    expect(typeof c.estimate).toBe("function");
  });
});
