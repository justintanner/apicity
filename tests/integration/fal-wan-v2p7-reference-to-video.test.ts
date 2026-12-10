import { describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";

describe("fal wan v2.7 reference-to-video schema", () => {
  it("rejects zero duration for reference-to-video", () => {
    const provider = createFal({ apiKey: "fal-test-key" });
    const v = provider.run.wan.v2p7.referenceToVideo.schema.safeParse({
      prompt: "Animate the reference character walking through a garden.",
      reference_image_urls: ["https://example.com/reference.png"],
      duration: 0,
    });

    expect(v.success).toBe(false);
    if (v.success) throw new Error("expected failure");
    expect(v.error.issues.some((i) => i.path.includes("duration"))).toBe(true);
  });
});
