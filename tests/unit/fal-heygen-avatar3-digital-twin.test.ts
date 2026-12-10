import { describe, expect, it } from "vitest";
import { z } from "zod";
import { type FalHeygenAvatar3DigitalTwinRequest } from "@apicity/fal";
import { FalHeygenAvatar3DigitalTwinRequestSchema as schema } from "@apicity/fal/zod";
const recorded = {
  character: { avatar: "Abigail Office Front" },
  voice: { prompt: "A red panda waves once, then holds still.", voice: "Ivy" },
  resolution: "360p",
} satisfies FalHeygenAvatar3DigitalTwinRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("HeyGen Avatar 3 digital twin contract", () => {
  it("describes the documented fields in order with their defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "character",
      "voice",
      "audio_url",
      "resolution",
      "aspect_ratio",
      "enable_safety_checker",
    ]);
    expect(Object.keys(schema.shape.character.shape)).toEqual([
      "avatar",
      "avatar_style",
    ]);
    expect(Object.keys(schema.shape.voice.shape)).toEqual([
      "prompt",
      "voice",
      "voice_id",
      "speed",
    ]);
    expect(schema.parse(recorded)).toEqual({
      character: { avatar: "Abigail Office Front", avatar_style: "closeUp" },
      voice: {
        prompt: "A red panda waves once, then holds still.",
        voice: "Ivy",
        speed: 1,
      },
      resolution: "360p",
      aspect_ratio: "16:9",
      enable_safety_checker: true,
    });
  });

  it("keeps fal's published stock catalogs: 1286 avatars and 102 voices", () => {
    const avatars = z.toJSONSchema(schema.shape.character.shape.avatar).enum;
    expect(avatars).toHaveLength(1286);
    expect(avatars?.[0]).toBe("Abigail (Upper Body)");
    expect(avatars).toContain("Florin Business Sitting Side");
    const voiceField = z.toJSONSchema(schema.shape.voice.shape.voice);
    const voices = (voiceField.anyOf ?? []).flatMap((v) =>
      typeof v === "object" && Array.isArray(v.enum) ? v.enum : []
    );
    expect(voices).toHaveLength(102);
    expect(voices.slice(0, 3)).toEqual([
      "Warm Pro Narrator",
      "Chill Brian",
      "Ivy",
    ]);
    // fal's validator accepted names outside both lists in a free 422 probe;
    // the schema keeps the published contract.
    expect(accepts({ character: { avatar: "Nobody Real Front" } })).toBe(false);
  });

  it("restates the field rules fal's validator confirmed in free 422 probes", () => {
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ ...recorded, character: {} }).success).toBe(
      false
    );
    expect(
      accepts({
        character: { avatar: "Abigail Office Front", avatar_style: "square" },
      })
    ).toBe(false);
    expect(accepts({ voice: { prompt: "hi", speed: 2.5 } })).toBe(false);
    expect(accepts({ voice: { prompt: "hi", speed: 0.4 } })).toBe(false);
    expect(accepts({ voice: { prompt: "hi", speed: 2 } })).toBe(true);
    expect(accepts({ voice: {} })).toBe(true);
    expect(
      accepts({
        voice: { prompt: null, voice: null, voice_id: null, speed: null },
        audio_url: null,
      })
    ).toBe(true);
    expect(accepts({ aspect_ratio: "auto" })).toBe(false);
    expect(accepts({ aspect_ratio: "4:5" })).toBe(true);
    expect(accepts({ resolution: "4k" })).toBe(false);
    expect(accepts({ foo: 1 })).toBe(true);
  });
});
