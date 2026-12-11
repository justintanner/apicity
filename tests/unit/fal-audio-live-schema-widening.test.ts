import { describe, expect, it } from "vitest";
import { z } from "zod";
import { FAL_ENDPOINT_REQUEST_SCHEMAS } from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";

// Optional inputs that the keyless fal schema drift check
// (pnpm run check:fal-schema-drift) reported as MISSING on the audio and music
// top-10 endpoints, re-read from each queue OpenAPI on 2026-12-11. The new
// fields are accepted, a value of the wrong type is still refused, and none of
// them changes a price.

type EndpointId = keyof typeof FAL_ENDPOINT_REQUEST_SCHEMAS;

// The smallest body each endpoint accepts, so a row tests only its field.
const BASE: Partial<Record<EndpointId, Record<string, unknown>>> = {
  "mureka/api/generate/song": { lyrics: "[verse]\nMorning light\n" },
  "mureka/api/generate/instrumental": { prompt: "Calm solo piano" },
  "google/gemini-3.8-flash-tts": { prompt: "Hello." },
  "google/gemini-3.8-flash-lite-tts": { prompt: "Hello." },
  "elevenlabs/tts/eleven-v4-turbo": { text: "Hello." },
  "elevenlabs/tts/eleven-v4": { text: "Hello." },
  "google/lyria-3.5": { prompt: "Calm solo piano" },
  "elevenlabs/music/v2.5": { prompt: "Calm solo piano", music_length_ms: 3000 },
};

const SAFETY_CHECKER_ENDPOINTS = Object.keys(BASE) as EndpointId[];

function schemaFor(endpoint: EndpointId): z.ZodType {
  return FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint] as z.ZodType;
}

function accepts(endpoint: EndpointId, body: Record<string, unknown>) {
  return schemaFor(endpoint).safeParse({ ...BASE[endpoint], ...body }).success;
}

describe("fal audio and music schemas widened on 2026-12-11", () => {
  it.each(SAFETY_CHECKER_ENDPOINTS)(
    "%s takes enable_safety_checker, defaulting to true",
    (endpoint) => {
      expect(accepts(endpoint, {})).toBe(true);
      expect(accepts(endpoint, { enable_safety_checker: true })).toBe(true);
      expect(accepts(endpoint, { enable_safety_checker: false })).toBe(true);
      expect(accepts(endpoint, { enable_safety_checker: "false" })).toBe(false);
      const parsed = schemaFor(endpoint).parse(BASE[endpoint]) as Record<
        string,
        unknown
      >;
      expect(parsed.enable_safety_checker).toBe(true);
    }
  );

  it.each(["google/gemini-3.8-flash-tts", "google/gemini-3.8-flash-lite-tts"])(
    "%s stays strict about fields it does not list",
    (endpoint) => {
      expect(accepts(endpoint as EndpointId, { legacy: true })).toBe(false);
    }
  );

  it.each(["mureka/api/generate/song", "mureka/api/generate/instrumental"])(
    "%s closes output_format to mp3, wav and flac, defaulting to mp3",
    (endpoint) => {
      const id = endpoint as EndpointId;
      for (const format of ["mp3", "wav", "flac"])
        expect(accepts(id, { output_format: format })).toBe(true);
      for (const format of ["ogg", "MP3", "", null])
        expect(accepts(id, { output_format: format })).toBe(false);
      const parsed = schemaFor(id).parse(BASE[id]) as Record<string, unknown>;
      expect(parsed.output_format).toBe("mp3");
    }
  );

  it("bounds the Mureka song duration to whole seconds from 120 to 300", () => {
    const id = "mureka/api/generate/song";
    for (const duration of [120, 240, 300, null, undefined])
      expect(accepts(id, { model: "mureka-9.5", duration })).toBe(true);
    for (const duration of [119, 301, 150.5, "180"])
      expect(accepts(id, { model: "mureka-9.5", duration })).toBe(false);
    const parsed = schemaFor(id).parse(BASE[id]) as Record<string, unknown>;
    expect(parsed).not.toHaveProperty("duration");
  });

  it("leaves the Mureka per-song prices unchanged by the new fields", () => {
    const estimate = (endpoint: string, payload: Record<string, unknown>) =>
      computeEstimate({ provider: "fal", endpoint, payload }).usd;
    const song = BASE["mureka/api/generate/song"];
    const instrumental = BASE["mureka/api/generate/instrumental"];
    expect(estimate("mureka/api/generate/song", { ...song })).toBe(0.15);
    expect(
      estimate("mureka/api/generate/song", {
        ...song,
        duration: 300,
        output_format: "flac",
        enable_safety_checker: false,
      })
    ).toBe(0.15);
    expect(
      estimate("mureka/api/generate/instrumental", { ...instrumental })
    ).toBe(
      estimate("mureka/api/generate/instrumental", {
        ...instrumental,
        output_format: "wav",
        enable_safety_checker: false,
      })
    );
  });
});
