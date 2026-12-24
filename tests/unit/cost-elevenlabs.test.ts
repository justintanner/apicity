import { describe, it, expect } from "vitest";
import {
  computeEstimate,
  estimateEndpoint,
} from "../../packages/provider/cost/src/index";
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
    const musicV25 = endpoint("v1.music", {
      prompt: "Short gentle melody",
      model_id: "music_v2_5",
      music_length_ms: 3000,
    });
    expect(musicV25).toMatchObject({
      status: "priced",
      rateAsOf: "2026-12-11",
    });
    expect(musicV25.usd).toBeCloseTo(0.0075, 12);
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
    expect(hour).toMatchObject({ status: "priced", rateAsOf: "2026-12-24" });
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
  it("adds keyterm prompting and transcript editing to batch Scribe", () => {
    const scribe = (
      payload: Record<string, unknown>,
      durationSeconds: number | undefined,
      model_id = "scribe_v3"
    ) =>
      endpoint(
        "v1.speechToText",
        { model_id, ...payload },
        durationSeconds === undefined ? undefined : { durationSeconds }
      );
    const transcript_edit = "Remove filler words.";
    for (const model of ["scribe_v2", "scribe_v2_medical", "scribe_v3"]) {
      expect(scribe({}, 3600, model).usd).toBeCloseTo(0.2, 12);
      expect(scribe({ keyterms: ["Apicity"] }, 3600, model).usd).toBeCloseTo(
        0.25,
        12
      );
      expect(scribe({ transcript_edit }, 3600, model).usd).toBeCloseTo(
        0.266,
        12
      );
    }
    expect(
      scribe({ keyterms: ["Apicity"], transcript_edit }, 3600).usd
    ).toBeCloseTo(0.316, 12);

    // An edit bills at least 10 s of its own rate; the transcription does not.
    // The recorded dialog.mp3 call (speech-to-text-scribe-v3-transcript-edit)
    // metered 15.9520625 s: the clip's 5.9520625 s plus 10 s for the edit.
    const short = scribe({ transcript_edit }, 5.9520625);
    expect(short.usd).toBeCloseTo(
      (5.9520625 * 0.2) / 3600 + (10 * 0.066) / 3600,
      12
    );
    expect(short.warnings).toEqual([]);

    // Only more than 100 keyterms set the 20 s minimum.
    const terms = (count: number) =>
      Array.from({ length: count }, (_, i) => `term ${i}`);
    expect(scribe({ keyterms: terms(100) }, 6).usd).toBeCloseTo(
      (6 * 0.25) / 3600,
      12
    );
    expect(scribe({ keyterms: terms(101) }, 6).usd).toBeCloseTo(
      (20 * 0.25) / 3600,
      12
    );

    // Empty add-on values are not add-ons.
    expect(scribe({ keyterms: [], transcript_edit: "" }, 3600).usd).toBeCloseTo(
      0.2,
      12
    );
    expect(scribe({ transcript_edit }, undefined).status).toBe("unavailable");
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
  it("classifies POST v1.convai.realtime.clientSecrets as free and prices eleven_realtime_v1_max / mini", () => {
    const secret = endpoint("v1.convai.realtime.clientSecrets", {
      session: { model: "eleven_realtime_v1_max" },
    });
    expect(secret).toMatchObject({
      status: "zero",
      usd: 0,
      billing: { kind: "free" },
      warnings: [],
    });

    // Connected-audio floor without token hints: $0.08/min + warning.
    const maxFloor = computeEstimate({
      provider: "elevenlabs",
      payload: { session: { model: "eleven_realtime_v1_max" } },
      costHints: { durationSeconds: 60 },
    });
    expect(maxFloor.usd).toBeCloseTo(0.08, 12);
    expect(maxFloor.rateAsOf).toBe("2026-12-11");
    expect(maxFloor.warnings).toHaveLength(1);
    expect(maxFloor.warnings[0]).toContain("1.8");
    expect(maxFloor.warnings[0]).toContain("9");

    // Captured eleven_realtime_v1_max live session (conv_7101m9pcnc47f9h9v0w6g8nqqmjh):
    // 0.34999241194843006 min (20.999544716905804 s) audio + 719 in + 181 out
    // = 0.027999392955874405 + 0.0012942 + 0.001629 = 0.030922592955874406 USD
    // (exact match to upstream cost_fiat).
    const maxExact = computeEstimate({
      provider: "elevenlabs",
      payload: { session: { model: "eleven_realtime_v1_max" } },
      costHints: {
        durationSeconds: 0.34999241194843006 * 60,
        inputTokens: 719,
        outputTokens: 181,
      },
    });
    expect(maxExact.usd).toBeCloseTo(0.030922592955874406, 12);
    expect(maxExact.warnings).toEqual([]);
    expect(maxExact.breakdown).toMatchObject({
      unit: "seconds",
      perUnitUsd: 0.08 / 60,
    });
    expect(maxExact.breakdown.extraUsd).toBeCloseTo(0.0029232, 12);

    const miniExact = computeEstimate({
      provider: "elevenlabs",
      payload: { model: "eleven_realtime_v1_mini" },
      costHints: {
        durationSeconds: 60,
        inputTokens: 1_000_000,
        outputTokens: 1_000_000,
      },
    });
    expect(miniExact.usd).toBeCloseTo(0.08 + 0.2 + 6, 12);
    expect(miniExact.warnings).toEqual([]);

    // Fail closed when durationSeconds is absent or only one token hint is supplied.
    expect(
      computeEstimate({
        provider: "elevenlabs",
        payload: { session: { model: "eleven_realtime_v1_max" } },
      }).usd
    ).toBe(0);
    const partialTokens = computeEstimate({
      provider: "elevenlabs",
      payload: { session: { model: "eleven_realtime_v1_max" } },
      costHints: { durationSeconds: 60, inputTokens: 100 },
    });
    expect(partialTokens.usd).toBe(0);
    expect(partialTokens.warnings.join(" ")).toContain("outputTokens");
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
