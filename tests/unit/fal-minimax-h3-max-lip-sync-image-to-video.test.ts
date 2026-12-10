import { describe, expect, it } from "vitest";
import { FalMinimaxH3MaxLipSyncImageToVideoRequestSchema as schema } from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import { fal as falPricing } from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-08 (sha256
// 6fd934b1218d1a6e409590bca7536b9f2c0a294f075aaf3568f1639e9305cf52) and the
// unbilled 422 probes of the same day, which showed that upstream requires
// `image_url` and `audio_url` alone, closes `resolution` to four values,
// takes integers from 0 to 2147483647 for `seed`, accepts unknown fields,
// and checks neither media URL's form before generation.
const endpoint = "minimax/h3-max/lip-sync/image-to-video";
const input = {
  image_url: "https://example.com/portrait.jpg",
  audio_url: "https://example.com/speech.mp3",
};

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...input, ...body }).success;
}

describe("MiniMax H3 Max lip sync image-to-video contract", () => {
  it("requires the image and the audio and applies the documented defaults", () => {
    expect(schema.parse(input)).toStrictEqual({
      ...input,
      resolution: "768P",
      enable_transcription: false,
      enable_safety_checker: true,
    });
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ image_url: input.image_url }).success).toBe(
      false
    );
    expect(schema.safeParse({ audio_url: input.audio_url }).success).toBe(
      false
    );
  });

  it("leaves the input open, as upstream does", () => {
    expect(accepts({ unknown_field: 1 })).toBe(true);
  });

  it.each([
    "https://example.com/portrait.jpg",
    "http://example.com/portrait.jpg",
    "data:image/png;base64,iVBORw0KGgo=",
    "not a url",
    "",
  ])("passes the media URL %s through to upstream", (url) => {
    expect(accepts({ image_url: url })).toBe(true);
    expect(accepts({ audio_url: url })).toBe(true);
  });

  it.each([[["x"]], [5], [null]])(
    "refuses the non-string media URL %j",
    (url) => {
      expect(accepts({ image_url: url })).toBe(false);
      expect(accepts({ audio_url: url })).toBe(false);
    }
  );

  it.each(["480P", "768P", "1080P", "2K"])(
    "accepts resolution %s",
    (resolution) => expect(accepts({ resolution })).toBe(true)
  );

  it.each(["720P", "480p", "4K", ""])("rejects resolution %s", (resolution) =>
    expect(accepts({ resolution })).toBe(false)
  );

  it.each([0, 1, 2147483647, null])("accepts seed %s", (seed) =>
    expect(accepts({ seed })).toBe(true)
  );

  it.each([-1, 2147483648, 1.5])("rejects seed %s", (seed) =>
    expect(accepts({ seed })).toBe(false)
  );

  it.each(["enable_transcription", "enable_safety_checker"])(
    "takes %s as a boolean",
    (key) => {
      expect(accepts({ [key]: true })).toBe(true);
      expect(accepts({ [key]: false })).toBe(true);
      expect(accepts({ [key]: "maybe" })).toBe(false);
    }
  );

  it("describes every documented field, in upstream's order, without billing claims", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "image_url",
      "audio_url",
      "resolution",
      "enable_transcription",
      "seed",
      "enable_safety_checker",
    ]);
    for (const [key, field] of Object.entries(schema.shape)) {
      expect(field.description, key).toBeTruthy();
      expect(field.description ?? "", key).not.toMatch(/bill|price|\$|USD/i);
    }
  });

  it("quotes a duration hint as a lower bound", () => {
    const recorded = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { ...input, resolution: "480P" },
      costHints: { durationSeconds: 5.72 },
    });
    expect(recorded.usd).toBeCloseTo(0.286, 12);
    expect(recorded.breakdown.units).toBeCloseTo(5.72, 12);
    expect(recorded.breakdown.perUnitUsd).toBe(0.05);
    expect(recorded.warnings).toEqual([
      "fal 'minimax/h3-max/lip-sync/image-to-video': prices the hinted audio seconds only; fal may bill a longer whole-second length than the hint, so this estimate is a lower bound",
    ]);

    const exactFifteen = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { ...input, resolution: "768P" },
      costHints: { durationSeconds: 15 },
    });
    expect(exactFifteen.usd).toBeCloseTo(1.2, 12);
    expect(exactFifteen.breakdown.units).toBe(15);
    expect(exactFifteen.warnings[0]).not.toContain("1.2");

    const long = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { ...input, resolution: "2K" },
      costHints: { durationSeconds: 30 },
    });
    expect(long.usd).toBeCloseTo(11.52, 12);
    expect(long.breakdown.units).toBeCloseTo(36, 12);
    expect(long.breakdown.perUnitUsd).toBe(0.32);
    expect(long.warnings).toEqual([
      "fal 'minimax/h3-max/lip-sync/image-to-video': prices the hinted audio seconds only, with the card's 1.2 multiplier over 15 seconds; fal may bill a longer whole-second length than the hint, so this estimate is a lower bound",
    ]);
  });

  it("carries no local rate or slug, only a display name", () => {
    expect(falPricing[endpoint]).toBeUndefined();
    expect(
      (MODEL_SLUGS.fal as Record<string, string>)[endpoint]
    ).toBeUndefined();
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "H3 Max Lip Sync"
    );
  });
});
