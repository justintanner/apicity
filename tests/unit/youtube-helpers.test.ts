import { describe, it, expect } from "vitest";
import {
  buildQuery,
  extractVideoId,
} from "../../packages/provider/youtube/src/youtube";

describe("buildQuery", () => {
  it("returns empty string for empty params", () => {
    expect(buildQuery({})).toBe("");
  });
});

describe("extractVideoId", () => {
  it("returns null for empty string", () => {
    expect(extractVideoId("")).toBe(null);
  });
});
