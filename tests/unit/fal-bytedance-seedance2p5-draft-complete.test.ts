import { describe, expect, it } from "vitest";
import { type FalBytedanceSeedance2p5DraftCompleteRequest } from "@apicity/fal";
import { FalBytedanceSeedance2p5DraftCompleteRequestSchema as schema } from "@apicity/fal/zod";
const payload = {
  draft_id: "draft-123",
} satisfies FalBytedanceSeedance2p5DraftCompleteRequest;
const valid = (extra: Record<string, unknown>) =>
  schema.safeParse({ ...payload, ...extra }).success;

describe("Bytedance Seedance 2.5 draft completion", () => {
  it("requires a draft_id of 1 to 8192 characters", () => {
    expect(schema.safeParse({}).success).toBe(false);
    for (const draft_id of [undefined, null, 7, ""])
      expect(valid({ draft_id })).toBe(false);
    for (const draft_id of ["x", "x".repeat(8192)])
      expect(valid({ draft_id })).toBe(true);
    expect(valid({ draft_id: "x".repeat(8193) })).toBe(false);
  });
  it("defaults resolution to 1080p and codec to auto", () => {
    expect(schema.parse(payload)).toEqual({
      draft_id: payload.draft_id,
      resolution: "1080p",
      codec: "auto",
    });
    expect(valid({ resolution: "1080p" })).toBe(true);
    expect(valid({ resolution: "4k" })).toBe(true);
    for (const resolution of ["720p", "8k", null])
      expect(valid({ resolution })).toBe(false);
  });
  it("takes the three codecs and nothing else", () => {
    for (const codec of ["auto", "H264", "H265"])
      expect(valid({ codec })).toBe(true);
    for (const codec of ["h264", "VP9", "bogus", null])
      expect(valid({ codec })).toBe(false);
  });
  it("leaves the input open, as upstream does not close it", () => {
    expect(valid({ seed: 7 })).toBe(true);
  });
});
