import { describe, expect, it } from "vitest";
import {
  type FalMurekaApiGenerateSongRequest,
  type FalMurekaApiGenerateSongResponse,
  type FalMurekaGeneratedSong,
} from "@apicity/fal";
import { FalMurekaApiGenerateSongRequestSchema as schema } from "@apicity/fal/zod";
import {
  classifyEndpoint,
  classifyEstimate,
  endpointBilling,
  estimateEndpoint,
} from "@apicity/cost";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import {
  FAL_DYNAMIC_PRICING_ENDPOINTS,
  fal as falPricing,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Live OpenAPI 2026-10-15: enable_safety_checker removed from the archived input.
// Live OpenAPI 2026-12-11: enable_safety_checker is back, with output_format and
// duration (tests/unit/fal-audio-live-schema-widening.test.ts).
// Live OpenAPI 2026-12-21 / 2026-12-23: num_outputs (1-3, default 1, each song
// billed separately) and the songs[] output array (ac-gs5mft).
const endpoint = "mureka/api/generate/song";
// The recorded call. Prompt reused from
// tests/integration/fal-minimax-music-3.test.ts; mureka-7.6 is the cheapest
// documented model.
const recorded = {
  model: "mureka-7.6",
  lyrics: "[verse]\nMorning light filtering through the pine\n",
  prompt: "acoustic pop",
} satisfies FalMurekaApiGenerateSongRequest;
const accepts = (body: Record<string, unknown>) =>
  schema.safeParse({ ...recorded, ...body }).success;

describe("Mureka song generation", () => {
  it.each(["mureka", "murek-9", "mureka-9-turbo", "mureka-9.5.1", "", null, 9])(
    "rejects malformed model %s",
    (model) => {
      expect(accepts({ model })).toBe(false);
    }
  );
  it("requires genres from the documented list in prompt mode", () => {
    const styles = [
      "pop",
      "rock",
      "jazz",
      "r&b",
      "edm",
      "ambient",
      "folk",
      "latin",
      "k-pop",
      "j-pop",
      "house",
      "gospel",
      "lo-fi",
    ];
    expect(accepts({ lyrics: null, styles })).toBe(true);
    expect(accepts({ styles: null })).toBe(true);
    for (const invalid of [[], ["country"], "pop", [1]])
      expect(accepts({ lyrics: null, styles: invalid })).toBe(false);
    expect(accepts({ styles: ["pop"] })).toBe(false);
  });
  it("rejects melody combined with prompt, reference or vocal ID", () => {
    for (const field of ["prompt", "reference_id", "vocal_id"]) {
      const result = schema.safeParse({
        lyrics: "words",
        melody_id: "melody",
        [field]: "id",
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0].path).toEqual(["melody_id"]);
    }
    expect(
      schema.safeParse({
        lyrics: "words",
        melody_id: "melody",
        prompt: null,
        reference_id: null,
        vocal_id: null,
      }).success
    ).toBe(true);
  });

  it("bounds num_outputs to integers from 1 to 3, defaulting to 1", () => {
    expect(schema.parse(recorded).num_outputs).toBe(1);
    for (const num_outputs of [1, 2, 3, undefined]) {
      expect(accepts({ num_outputs })).toBe(true);
    }
    for (const num_outputs of [0, 4, -1, 1.5, "2", null]) {
      expect(accepts({ num_outputs })).toBe(false);
    }
  });

  it("models songs[] and lossless audio fields on the response type", () => {
    const item = {
      song_id: "song-1",
      audio: { url: "https://fal.media/files/song-1.mp3" },
      wav_audio: null,
      flac_audio: null,
      duration: 120000,
      lyrics_sections: null,
    } satisfies FalMurekaGeneratedSong;
    const response = {
      ...item,
      songs: [item],
    } satisfies FalMurekaApiGenerateSongResponse;
    expect(response.songs).toHaveLength(1);
  });

  it("prices every documented model, mode, and num_outputs (1-3)", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS as readonly string[]).not.toContain(
      endpoint
    );
    expect(falPricing[endpoint].source.asOf).toBe("2026-11-04");
    expect(MODEL_SLUGS.fal[endpoint]).toBe("mureka");
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("Mureka Song");
    expect(
      endpointBilling("fal", "POST", "mureka.api.generate.song")
    ).toMatchObject({
      kind: "metered",
      unit: "units",
    });
    expect(classifyEndpoint("fal", "POST", "mureka.api.generate.song")).toBe(
      "prohibitive"
    );
    const estimate = (payload: Record<string, unknown>) =>
      computeEstimate({ provider: "fal", endpoint, payload });
    expect(estimate(recorded).usd).toBe(0.03);
    expect(estimate(recorded).breakdown.units).toBe(1);
    expect(estimate(recorded).warnings).toEqual([]);
    for (const [model, lyricsRate, promptRate] of [
      ["mureka-7.6", 0.03, 0.3],
      ["mureka-o2", 0.045, 0.3],
      ["mureka-8", 0.045, 0.3],
      ["mureka-9", 0.045, 0.3],
      ["mureka-9.5", 0.15, 0.5],
    ] as const) {
      expect(estimate({ ...recorded, model }).usd).toBe(lyricsRate);
      expect(estimate({ model, prompt: "acoustic pop" }).usd).toBe(promptRate);
      expect(
        estimate({ model, prompt: "acoustic pop", lyrics: null }).usd
      ).toBe(promptRate);
      for (const num_outputs of [1, 2, 3] as const) {
        const lyricsEst = estimate({ ...recorded, model, num_outputs });
        expect(lyricsEst.usd).toBeCloseTo(lyricsRate * num_outputs, 10);
        expect(lyricsEst.breakdown.units).toBe(num_outputs);
        expect(lyricsEst.warnings).toEqual([]);
        const promptEst = estimate({
          model,
          prompt: "acoustic pop",
          num_outputs,
        });
        expect(promptEst.usd).toBeCloseTo(promptRate * num_outputs, 10);
        expect(promptEst.breakdown.units).toBe(num_outputs);
        expect(promptEst.warnings).toEqual([]);
      }
    }
    expect(estimate({ lyrics: "words" }).usd).toBe(0.15);
    expect(estimate({ prompt: "acoustic pop" }).usd).toBe(0.5);
    // Most expensive cell: mureka-9.5 prompt mode with 3 outputs -> $1.50 (prohibitive).
    const maxCell = estimateEndpoint({
      provider: "fal",
      method: "POST",
      dotPath: "mureka.api.generate.song",
      payload: { model: "mureka-9.5", prompt: "acoustic pop", num_outputs: 3 },
    });
    expect(maxCell.usd).toBe(1.5);
    expect(maxCell.breakdown.units).toBe(3);
    expect(maxCell.warnings).toEqual([]);
    expect(classifyEstimate(maxCell)).toBe("prohibitive");
    // Out-of-range or non-integer num_outputs fail closed.
    for (const num_outputs of [0, 4, -1, 1.5, "2", null]) {
      const invalid = estimate({ ...recorded, num_outputs });
      expect(invalid.usd).toBe(0);
      expect(invalid.warnings.length).toBeGreaterThan(0);
    }
    expect(
      estimate({ ...recorded, model: "mureka-10" }).warnings.length
    ).toBeGreaterThan(0);
  });
});
