import { describe, expect, it } from "vitest";
import { computeEstimate, classifyEstimate } from "@apicity/cost";

const estimate = (model: string, input: Record<string, unknown>) =>
  computeEstimate({ provider: "kie", payload: { model, input } });

describe("KIE Wan 2.6 Flash current feed", () => {
  it.each(["wan/2-6-flash-image-to-video", "wan/2-6-flash-video-to-video"])(
    "preserves documented defaults but requires audio for %s",
    (model) => {
      expect(estimate(model, { audio: false }).usd).toBe(0.15);
      expect(estimate(model, { audio: true }).usd).toBe(0.3);
      for (const audio of [undefined, null, "true", 1]) {
        expect(classifyEstimate(estimate(model, { audio }))).toBe(
          "prohibitive"
        );
      }
      for (const input of [
        { audio: false, duration: "30" },
        { audio: true, resolution: "4k" },
      ]) {
        expect(classifyEstimate(estimate(model, input))).toBe("prohibitive");
      }
    }
  );
});
