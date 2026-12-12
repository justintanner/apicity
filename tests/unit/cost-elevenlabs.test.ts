import { describe, it, expect } from "vitest";
import { estimateEndpoint } from "../../packages/provider/cost/src/index";
import type { CostHints } from "../../packages/provider/cost/src/types";

const endpoint = (
  dotPath: string,
  payload: Record<string, unknown> = {},
  costHints?: CostHints
) =>
  estimateEndpoint({
    provider: "elevenlabs",
    method: "POST",
    dotPath,
    payload,
    costHints,
  });
describe("ElevenLabs P2 list rates and endpoint routing", () => {
  it.each([
    ["v1.music", 0.15],
    ["v1.music.detailed", 0.15],
    ["v1.music.stream", 0.15],
    ["v1.music.upload", 0.15],
    ["v1.music.videoToMusic", 0.15],
    ["v1.soundGeneration", 0.12],
    ["v1.audioIsolation", 0.12],
    ["v1.audioIsolation.stream", 0.12],
    ["v1.speechToSpeech", 0.12],
    ["v1.speechToSpeech.stream", 0.12],
    ["v1.forcedAlignment", 0.2 / 60],
  ] as const)("maps %s to its rate", (path, usd) => {
    expect(endpoint(path, {}, { durationSeconds: 60 })).toMatchObject({
      status: "priced",
      warnings: [],
    });
    expect(endpoint(path, {}, { durationSeconds: 60 }).usd).toBeCloseTo(
      usd,
      12
    );
  });
  it("uses wire durations before hints and sums dialogue texts", () => {
    expect(
      endpoint("v1.music", { music_length_ms: 120000 }, { durationSeconds: 60 })
        .usd
    ).toBeCloseTo(0.3, 12);
    expect(
      endpoint(
        "v1.soundGeneration",
        { duration_seconds: 30 },
        { durationSeconds: 60 }
      ).usd
    ).toBeCloseTo(0.06, 12);
    expect(
      endpoint("v1.textToDialogue", {
        inputs: [{ text: "x".repeat(500) }, { text: "y".repeat(500) }],
      }).usd
    ).toBeCloseTo(0.08, 12);
    expect(
      endpoint("v1.textToDialogue", { inputs: [{ text: "ok" }, {}] }).status
    ).toBe("unavailable");
  });
  it.each([
    "v1.studio.projects.create",
    "v1.studio.projects.content.update",
    "v1.audioNative",
    "v1.audioNative.content.update",
  ])("only bills %s with auto_convert", (path) => {
    for (const auto_convert of [undefined, false])
      expect(endpoint(path, { auto_convert })).toMatchObject({
        usd: 0,
        status: "zero",
        warnings: [],
        zeroReason: expect.stringContaining("not converted"),
        billing: { kind: "metered" },
      });
    expect(
      endpoint(path, {
        auto_convert: true,
        model_id: "eleven_v4",
      }).warnings.join(" ")
    ).toContain("costHints.characters");
    expect(
      endpoint(
        path,
        { auto_convert: true, model_id: "eleven_v4" },
        { characters: 1000 }
      )
    ).toMatchObject({ status: "priced", usd: 0.08 });
  });
  it.each([
    "v1.studio.projects.convert",
    "v1.studio.projects.chapters.convert",
  ])("requires explicit model and characters for %s", (path) => {
    expect(
      endpoint(path, {}, { characters: 1000 }).warnings.join(" ")
    ).toContain("costHints.model");
    expect(
      endpoint(path, {}, { characters: 1000, model: "eleven_v4" }).usd
    ).toBeCloseTo(0.08, 12);
    expect(
      endpoint(
        path,
        { model_id: "eleven_flash_v2", text: "x".repeat(100) },
        { characters: 1000, model: "eleven_v4" }
      ).usd
    ).toBeCloseTo(0.004, 12);
  });
  it("ignores model hints outside the documented project conversion routes", () => {
    expect(
      endpoint("v1.textToSpeech", { text: "hello" }, { model: "eleven_v4" })
        .status
    ).toBe("unavailable");
  });
  it("prices v1.speechToText for scribe_v3 at the $0.20/hour batch rate", () => {
    const hour = endpoint(
      "v1.speechToText",
      { model_id: "scribe_v3" },
      { durationSeconds: 3600 }
    );
    expect(hour).toMatchObject({ status: "priced", rateAsOf: "2026-12-11" });
    expect(hour.usd).toBeCloseTo(0.2, 12);
    // The recorded 5.952 s dialog.mp3 call (speech-to-text-scribe-v3): its
    // list-rate equivalent; the account was charged 3 plan credits.
    expect(
      endpoint(
        "v1.speechToText",
        { model_id: "scribe_v3" },
        { durationSeconds: 5.9520625 }
      ).usd
    ).toBeCloseTo(0.000330670138889, 12);
    expect(endpoint("v1.speechToText", { model_id: "scribe_v3" }).status).toBe(
      "unavailable"
    );
  });
  it("prices WS v1.speechToText.realtime per audio second by model_id", () => {
    const realtime = (
      payload: Record<string, unknown>,
      costHints?: CostHints
    ) =>
      estimateEndpoint({
        provider: "elevenlabs",
        method: "WS",
        dotPath: "v1.speechToText.realtime",
        payload,
        costHints,
      });
    const hour = realtime(
      { model_id: "scribe_v3_live" },
      { durationSeconds: 3600 }
    );
    expect(hour).toMatchObject({ status: "priced", rateAsOf: "2026-12-11" });
    expect(hour.billing).toMatchObject({ kind: "metered", unit: "seconds" });
    expect(hour.usd).toBeCloseTo(0.22, 12);
    expect(
      realtime({ model_id: "scribe_v2_realtime" }, { durationSeconds: 3600 })
        .usd
    ).toBeCloseTo(0.22, 12);
    // The captured session (elevenlabs-speech-to-text-realtime-scribe-v3-live)
    // sent 2.0 s of audio; the usage API stated minutes_used 0.0333 and one
    // plan credit.
    expect(
      realtime({ model_id: "scribe_v3_live" }, { durationSeconds: 2 }).usd
    ).toBeCloseTo(0.000122222222222, 12);
    expect(realtime({ model_id: "scribe_v3_live" }).status).toBe("unavailable");
  });
  it("prices v1.textToSpeech for eleven_v4 and eleven_v4_turbo per character", () => {
    const turbo = endpoint("v1.textToSpeech", {
      text: "Hello.",
      model_id: "eleven_v4_turbo",
    });
    expect(turbo).toMatchObject({ status: "priced", rateAsOf: "2026-12-11" });
    expect(turbo.usd).toBeCloseTo(0.00024, 12);

    const v4 = endpoint("v1.textToSpeech", {
      text: "Hello.",
      model_id: "eleven_v4",
    });
    expect(v4).toMatchObject({ status: "priced", rateAsOf: "2026-12-11" });
    expect(v4.usd).toBeCloseTo(0.00048, 12);
  });
  it.each([
    ["dubbing_v1", true, 0.33],
    ["dubbing_v1", false, 0.5],
    ["dubbing_v2", false, 2.2],
  ] as const)("prices %s watermark=%s", (dubbing_model, watermark, usd) => {
    expect(
      endpoint(
        "v1.dubbing.create",
        { dubbing_model, watermark },
        { durationSeconds: 60 }
      ).usd
    ).toBeCloseTo(usd, 12);
  });
  it.each(["v1.music.stemSeparation", "v1.productions.orders.submit"])(
    "keeps %s unavailable without a list rate",
    (path) => {
      expect(endpoint(path)).toMatchObject({
        status: "unavailable",
        billing: { kind: "metered" },
        warnings: [expect.stringContaining("no published list rate")],
      });
    }
  );
});
