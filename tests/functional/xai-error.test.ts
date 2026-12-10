// Unit tests for xAI XaiError class — no API calls
import { describe, it, expect } from "vitest";
import { XaiError } from "../../packages/provider/xai/src/types";

describe("xAI XaiError", () => {
  it("handles 401 unauthorized", () => {
    const error = new XaiError("Unauthorized", 401);
    expect(error.status).toBe(401);
  });
});
