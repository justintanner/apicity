import { describe, it, expect } from "vitest";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import type { CostHints } from "../../packages/provider/cost/src/types";
import { canonicalHash } from "../../packages/provider/cost/src/paygate";

describe("computeEstimate", () => {
  describe("token-billed providers", () => {
    it("estimates anthropic with messages and system", () => {
      const req = {
        provider: "anthropic" as const,
        payload: {
          model: "claude-opus-4-7",
          system: "You are a helpful assistant",
          messages: [{ role: "user", content: "test" }],
          max_tokens: 200,
        },
      };
      const result = computeEstimate(req);
      expect(result.usd).toBeGreaterThan(0);
      expect(result.source).toBe("tokens-heuristic+table");
      expect(result.breakdown.inputUsdPerMillion).toBe(5);
      expect(result.breakdown.outputUsdPerMillion).toBe(25);
      expect(result.warnings).toEqual([]);
    });

    it("fails for anthropic when model is missing", () => {
      const req = {
        provider: "anthropic" as const,
        payload: {
          messages: [{ role: "user", content: "hello" }],
          max_tokens: 10,
        },
      };
      const result = computeEstimate(req);
      expect(result.usd).toBe(0);
      expect(result.warnings).toContain("anthropic: payload.model is required");
    });

    it("estimates alibaba wan2.7-videoedit on its source plus its output", () => {
      const estimate = (
        parameters: Record<string, unknown>,
        costHints?: CostHints
      ) =>
        computeEstimate({
          provider: "alibaba" as const,
          baseURL: "https://dashscope-intl.aliyuncs.com",
          payload: {
            model: "wan2.7-videoedit",
            input: { media: [{ type: "video", url: "https://x/a.mp4" }] },
            parameters,
          },
          ...(costHints ? { costHints } : {}),
        });
      const declared = { inputDurationSeconds: 10 };

      // The output keeps the source's length: omitted, or the 0 that asks for it.
      for (const parameters of [
        { resolution: "720P" },
        { resolution: "720P", duration: 0 },
      ]) {
        const result = estimate(parameters, declared);
        expect(result.usd).toBeCloseTo(2, 10);
        expect(result.breakdown).toMatchObject({ units: 20, perUnitUsd: 0.1 });
        expect(result.warnings).toEqual([]);
      }
      // A duration truncates the output, and cannot lengthen it.
      expect(
        estimate({ resolution: "720P", duration: 4 }, declared).breakdown.units
      ).toBe(14);
      expect(
        estimate(
          { resolution: "720P", duration: 8 },
          { inputDurationSeconds: 5 }
        ).breakdown.units
      ).toBe(10);
      // 1080P is the default, at its own rate.
      expect(estimate({}, declared).usd).toBeCloseTo(3, 10);
      expect(
        estimate({ resolution: "1080P" }, declared).breakdown.perUnitUsd
      ).toBe(0.15);
    });

    it("estimates alibaba wan2.7-i2v by resolution, defaulting to 1080P for 5 s", () => {
      const estimate = (parameters?: Record<string, unknown>) =>
        computeEstimate({
          provider: "alibaba" as const,
          baseURL: "https://dashscope-intl.aliyuncs.com",
          payload: {
            model: "wan2.7-i2v",
            input: { media: [{ type: "first_frame", url: "https://x/a.png" }] },
            ...(parameters ? { parameters } : {}),
          },
        });
      const hd = estimate({ resolution: "1080P", duration: 4 });
      expect(hd.usd).toBeCloseTo(0.6, 10);
      expect(hd.warnings).toEqual([]);

      const bare = estimate();
      expect(bare.breakdown).toMatchObject({ units: 5, perUnitUsd: 0.15 });
      expect(bare.usd).toBeCloseTo(0.75, 10);

      // A resolution with no published rate fails closed.
      expect(estimate({ resolution: "4K" }).usd).toBe(0);
    });

    it("estimates alibaba image models per image, scaling with parameters.n", () => {
      const one = computeEstimate({
        provider: "alibaba" as const,
        baseURL: "https://dashscope-intl.aliyuncs.com",
        payload: {
          model: "qwen-image-2.0",
          input: { messages: [] },
        },
      });
      expect(one.breakdown).toMatchObject({
        units: 1,
        unit: "images",
        perUnitUsd: 0.035,
      });
      expect(one.usd).toBeCloseTo(0.035, 10);

      const four = computeEstimate({
        provider: "alibaba" as const,
        baseURL: "https://dashscope-intl.aliyuncs.com",
        payload: {
          model: "qwen-image-2.0",
          input: { messages: [] },
          parameters: { n: 4 },
        },
      });
      expect(four.usd).toBeCloseTo(0.14, 10);

      const wan = computeEstimate({
        provider: "alibaba" as const,
        baseURL: "https://dashscope-intl.aliyuncs.com",
        payload: {
          model: "wan2.7-image",
          input: { messages: [] },
          parameters: { n: 3 },
        },
      });
      expect(wan.usd).toBeCloseTo(0.09, 10);
    });

    it("fails when model is missing for token provider", () => {
      const req = {
        provider: "alibaba" as const,
        payload: {
          messages: [{ role: "user", content: "hello" }],
          max_tokens: 10,
        },
      };
      const result = computeEstimate(req);
      expect(result.usd).toBe(0);
      expect(result.warnings).toContain("alibaba: payload.model is required");
    });

    it("includes image content in token count (text only)", () => {
      const req = {
        provider: "openai" as const,
        payload: {
          model: "gpt-5",
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: "hello" },
                {
                  type: "image_url",
                  image_url: { url: "https://example.com/image.png" },
                },
              ],
            },
          ],
          max_tokens: 50,
        },
      };
      const result = computeEstimate(req);
      expect(result.usd).toBeGreaterThan(0);
      // Only text should be counted, image skipped
      expect(result.breakdown.inputTokens).toBe(Math.ceil("hello".length / 4));
      expect(result.warnings).toEqual([]);
    });
  });

  describe("per-unit providers", () => {
    // docs.x.ai publishes one figure per video model, the 480p rate. The
    // other tiers and the input-image charges are recorded 1 s bills.
    describe("xai video resolution", () => {
      // A pinned frame bills as one input image (planning ac-yrfzhy D6). xAI's
      // cookbook reports 1.44 for a 10 s 720p time-lapse with a first frame,
      // 2 keyframes and a last frame, and 1.42 and 0.71 for clips from
      // references and voices.
      it.each([
        [
          "a first frame, two keyframes and a last frame",
          10,
          {
            image: { url: "https://x/first.jpg" },
            keyframes: [
              { image: { url: "https://x/k1.jpg" }, timestamp_s: 3 },
              { image: { url: "https://x/k2.jpg" }, timestamp_s: 6 },
            ],
            last_frame: { url: "https://x/last.jpg" },
          },
          1.44,
        ],
        [
          "a stored last frame",
          10,
          {
            image: { url: "https://x/first.jpg" },
            keyframes: [
              { image: { url: "https://x/k1.jpg" }, timestamp_s: 3 },
              { image: { url: "https://x/k2.jpg" }, timestamp_s: 6 },
            ],
            last_frame_file_id: "file_last",
          },
          1.44,
        ],
        [
          "two references and two voices",
          10,
          {
            reference_images: [
              { url: "https://x/a.jpg" },
              { url: "https://x/b.jpg" },
            ],
            reference_audios: [{ voice_id: "eve" }, { voice_id: "leo" }],
          },
          1.42,
        ],
        [
          "one reference and one voice",
          5,
          {
            reference_images: [{ url: "https://x/a.jpg" }],
            reference_audios: [{ voice_id: "eve" }],
          },
          0.71,
        ],
      ])("prices %s on 1.5", (_label, duration, body, usd) => {
        const result = computeEstimate({
          provider: "xai" as const,
          endpoint: "v1.videos.generations",
          payload: {
            model: "grok-imagine-video-1.5",
            duration,
            resolution: "720p",
            ...body,
          },
        });
        expect(result.usd).toBeCloseTo(usd, 10);
        expect(result.warnings).toEqual([]);
      });

      it("fails closed when keyframes is not a list", () => {
        const result = computeEstimate({
          provider: "xai" as const,
          endpoint: "v1.videos.generations",
          payload: {
            model: "grok-imagine-video-1.5",
            duration: 1,
            keyframes: { image: { url: "https://x/k.jpg" }, timestamp_s: 0.5 },
          },
        });
        expect(result.usd).toBe(0);
        expect(result.warnings).toEqual([
          "xai 'grok-imagine-video-1.5': could not derive exact additional charge from payload",
        ]);
      });

      it("keeps the 480p rate and warns for an edit of a source video", () => {
        const result = computeEstimate({
          provider: "xai" as const,
          endpoint: "v1.videos.edits",
          payload: {
            model: "grok-imagine-video",
            prompt: "x",
            video: { url: "https://x/v.mp4" },
          },
          costHints: { durationSeconds: 6 },
        });
        expect(result.usd).toBeCloseTo(0.3, 10); // 6 seconds * 0.05
        expect(result.warnings).toEqual([
          "xai 'grok-imagine-video': the output keeps the source video's resolution, and a source above 480p bills above the published 480p rate of 0.05 USD/s, so this estimate is a floor",
        ]);
      });
    });

    // GET /v1/image-generation-models lists the quality x resolution grid;
    // `auto` serves low for a generation and medium for an edit. Edits also
    // bill each input image once per request (recorded bills, ac-k7qv4n).
    describe("xai grok-imagine-image-2.0", () => {
      it.each([
        [
          "quality high, which has no listed price",
          { quality: "high" },
          "xai 'grok-imagine-image-2.0': no rate for variant 'high|1k' (selectors: quality, resolution)",
        ],
        [
          "a non-string resolution",
          { resolution: 2 },
          "xai 'grok-imagine-image-2.0': missing required selector(s): resolution",
        ],
        [
          "an images field that is not a list",
          { images: "c.jpg", quality: "low" },
          "xai 'grok-imagine-image-2.0': could not derive exact additional charge from payload",
        ],
      ])("fails closed for %s", (_label, body, warning) => {
        const result = computeEstimate({
          provider: "xai" as const,
          endpoint: "v1.images.edits",
          payload: { model: "grok-imagine-image-2.0", prompt: "x", ...body },
        });
        expect(result.usd).toBe(0);
        expect(result.warnings).toEqual([warning]);
      });
    });

    it("keeps omitted optional selectors working for non-Kie providers", () => {
      const fal = computeEstimate({
        provider: "fal" as const,
        endpoint: "fal-ai/nano-banana-2",
        payload: {},
      });
      expect(fal.usd).toBe(0.08);
      expect(fal.warnings).toEqual([]);

      const googleflow = computeEstimate({
        provider: "googleflow" as const,
        payload: { model: "veo-3.1-fast", prompt: "a cat" },
      });
      // veo-3.1-fast runs as veo-3.1-lite since 2026-12-05: 10 credits.
      expect(googleflow.usd).toBe(10 * 0.02);
      expect(googleflow.warnings).toEqual([]);
    });
  });

  describe("googleflow", () => {
    it("prices omni-flash at 360p for a third of the 720p credits", () => {
      const at = (payload: Record<string, unknown>) =>
        computeEstimate({
          provider: "googleflow" as const,
          payload: {
            model: "omni-flash",
            prompt: "a cat",
            resolution: "360p",
            ...payload,
          },
        });
      // 4 / 6 / 8 / 10 credits * $0.02 (was 4 / 5 / 6 / 7)
      expect(at({ duration: 4 }).usd).toBe(4 * 0.02);
      expect(at({ duration: 6 }).usd).toBe(6 * 0.02);
      expect(at({ duration: 8 }).usd).toBe(8 * 0.02);
      expect(at({ duration: 10 }).usd).toBe(10 * 0.02);
      expect(at({}).usd).toBe(8 * 0.02); // upstream default duration is 8
      // A 360p edit of a 3 s slice (frames 0-72 at 24 fps) is 3 credits.
      const edit = at({
        referenceVideo_1: "https://example.com/in.mp4",
        endFrameIndex_1: 72,
      });
      expect(edit.usd).toBe(3 * 0.02);
      expect(edit.warnings).toEqual([]);
      expect(edit.rateAsOf).toBe("2026-12-09");
    });

    // An omni-flash edit bills its slice like omni-flash-1.2 (was a flat 20
    // credits at 720p and 10 at 360p). Without the slice length it quotes the
    // longest edit, an upper bound, instead of failing closed, so a request
    // that had a quote keeps one (R4, R5).
    const editUpperBound = (model: string, seconds = 15) =>
      `googleflow '${model}': V2V edit bills the edited slice's seconds; without endFrameIndex_1, costHints.durationSeconds or costHints.inputDurationSeconds this estimate quotes the longest edit (${seconds} s), an upper bound`;

    it("prices an omni-flash or omni-flash-1.2 edit by its slice, or the 15 s upper bound", () => {
      for (const model of ["omni-flash", "omni-flash-1.2"]) {
        const at = (
          payload: Record<string, unknown>,
          costHints?: {
            durationSeconds?: number;
            inputDurationSeconds?: number;
          }
        ) =>
          computeEstimate({
            provider: "googleflow" as const,
            payload: {
              model,
              prompt: "a cat",
              referenceVideo_1: "video-media-1",
              ...payload,
            },
            ...(costHints ? { costHints } : {}),
          });
        // No slice length: 15 s, 60 credits at 720p and 20 at 360p.
        const upper720 = at({});
        expect(upper720.usd, model).toBeCloseTo(1.2, 10);
        expect(upper720.warnings, model).toEqual([editUpperBound(model)]);
        const upper360 = at({ resolution: "360p" });
        expect(upper360.usd, model).toBeCloseTo(0.4, 10);
        expect(upper360.warnings, model).toEqual([editUpperBound(model)]);
        // A start frame shortens the longest edit: frames 120-360 are 10 s.
        const fromStart = at({ startFrameIndex_1: 120 });
        expect(fromStart.usd, model).toBeCloseTo(30 * 0.02, 10);
        expect(fromStart.warnings, model).toEqual([editUpperBound(model, 10)]);
        // Any one of the three inputs makes it exact.
        expect(
          at({ resolution: "360p", endFrameIndex_1: 72 }).warnings,
          model
        ).toEqual([]);
        expect(at({}, { durationSeconds: 5 }).usd, model).toBeCloseTo(
          15 * 0.02,
          10
        );
        expect(at({}, { inputDurationSeconds: 6 }).warnings, model).toEqual([]);
        expect(at({}, { inputDurationSeconds: 6 }).usd, model).toBeCloseTo(
          18 * 0.02,
          10
        );
        // A 1 s slice bills its one second at the per-second rate.
        expect(at({ endFrameIndex_1: 24 }).usd, model).toBeCloseTo(
          3 * 0.02,
          10
        );
        // An unusable slice (out of order, or a start past the declared
        // source) fails closed on omni-flash-1.2, as it did before. Every
        // omni-flash edit had a flat quote, so it keeps one: the upper bound.
        for (const [payload, costHints] of [
          [{ startFrameIndex_1: 96, endFrameIndex_1: 48 }, undefined],
          [{ startFrameIndex_1: 240 }, { inputDurationSeconds: 8 }],
        ] as const) {
          const bad = at(payload, costHints);
          const label = `${model} ${JSON.stringify(payload)}`;
          if (model === "omni-flash-1.2") {
            expect(bad.usd, label).toBe(0);
            expect(bad.warnings, label).toHaveLength(1);
            expect(bad.warnings[0], label).toContain("out of range");
          } else {
            expect(bad.usd, label).toBeCloseTo(1.2, 10);
            expect(bad.warnings, label).toEqual([
              `googleflow 'omni-flash': V2V edit slice is out of range: startFrameIndex_1 0-359, endFrameIndex_1 1-360 and after startFrameIndex_1, within the source's length; this estimate quotes the longest edit (15 s), an upper bound`,
            ]);
          }
        }
      }
    });

    it("prices omni-flash-1.2 per second (3-10s base, 11-15s double) at 720p and 360p", () => {
      const at = (
        payload: Record<string, unknown>,
        costHints?: {
          googleFlowPlan?: string;
          durationSeconds?: number;
          inputDurationSeconds?: number;
        }
      ) =>
        computeEstimate({
          provider: "googleflow" as const,
          payload: { model: "omni-flash-1.2", prompt: "a cat", ...payload },
          ...(costHints ? { costHints } : {}),
        });
      // 720p (default): 3 cr/s for 1..10s, +6 cr/s above 10s, * $0.02 on Pro
      expect(at({ duration: 3 }).usd).toBeCloseTo(0.18, 10); // 9 cr
      expect(at({}).usd).toBeCloseTo(0.48, 10); // default 8s = 24 cr
      expect(at({ duration: 8, resolution: "720p" }).usd).toBeCloseTo(0.48, 10);
      expect(at({ duration: 10 }).usd).toBeCloseTo(0.6, 10); // 30 cr
      expect(at({ duration: 11 }).usd).toBeCloseTo(0.72, 10); // 36 cr
      expect(at({ duration: 15 }).usd).toBeCloseTo(1.2, 10); // 60 cr
      // 360p: 1 cr/s for 1..10s, +2 cr/s above 10s, * $0.02 on Pro
      expect(at({ duration: 3, resolution: "360p" }).usd).toBeCloseTo(0.06, 10); // 3 cr
      expect(at({ duration: 8, resolution: "360p" }).usd).toBeCloseTo(0.16, 10); // 8 cr
      expect(at({ duration: 10, resolution: "360p" }).usd).toBeCloseTo(0.2, 10); // 10 cr
      expect(at({ duration: 11, resolution: "360p" }).usd).toBeCloseTo(
        0.24,
        10
      ); // 12 cr
      expect(at({ duration: 15, resolution: "360p" }).usd).toBeCloseTo(0.4, 10); // 20 cr
      expect(at({ duration: 3, resolution: "360p" }).rateAsOf).toBe(
        "2026-11-22"
      );
      expect(at({ duration: 3, resolution: "360p" }).warnings).toEqual([]);
      // Plan tiers on 3s 360p (3 credits) and 15s 720p (60 credits)
      expect(
        at({ duration: 3, resolution: "360p" }, { googleFlowPlan: "plus" }).usd
      ).toBeCloseTo(0.075, 10);
      expect(
        at({ duration: 3, resolution: "360p" }, { googleFlowPlan: "ultra-99" })
          .usd
      ).toBeCloseTo(0.03, 10);
      expect(
        at({ duration: 3, resolution: "360p" }, { googleFlowPlan: "ultra" }).usd
      ).toBeCloseTo(0.024, 10);
      expect(at({ duration: 15 }, { googleFlowPlan: "ultra" }).usd).toBeCloseTo(
        0.48,
        10
      );
      // Count multiplies generations
      expect(at({ duration: 3, resolution: "360p", count: 2 }).usd).toBeCloseTo(
        0.12,
        10
      );
      // V2V edit derives length from trim window (24 fps) or costHints
      expect(
        at({
          referenceVideo_1: "video-media-1",
          resolution: "360p",
          endFrameIndex_1: 72,
        }).usd
      ).toBeCloseTo(0.06, 10); // 3s slice = 3 cr
      expect(
        at({
          referenceVideo_1: "video-media-1",
          startFrameIndex_1: 24,
          endFrameIndex_1: 96,
        }).usd
      ).toBeCloseTo(0.18, 10); // 3s slice at 720p = 9 cr
      expect(
        at(
          { referenceVideo_1: "video-media-1", resolution: "360p" },
          { durationSeconds: 5 }
        ).usd
      ).toBeCloseTo(0.1, 10); // 5 cr
      expect(
        at(
          { referenceVideo_1: "video-media-1", resolution: "360p" },
          { inputDurationSeconds: 20 }
        ).usd
      ).toBeCloseTo(0.4, 10); // capped to 15s = 20 cr
      // V2V edit without a slice length quotes the 15 s upper bound (60 cr)
      // and warns; with an explicit duration it still fails closed.
      const missingSlice = at({ referenceVideo_1: "video-media-1" });
      expect(missingSlice.usd).toBeCloseTo(1.2, 10);
      expect(missingSlice.warnings).toEqual([editUpperBound("omni-flash-1.2")]);
      const v2vWithDuration = at({
        referenceVideo_1: "video-media-1",
        duration: 5,
      });
      expect(v2vWithDuration.usd).toBe(0);
      expect(v2vWithDuration.warnings[0]).toContain("explicit duration");
      // Invalid duration / I2V-FL > 10s / invalid resolution fail closed
      expect(at({ duration: 2 }).warnings.length).toBeGreaterThan(0);
      expect(at({ duration: 16 }).warnings.length).toBeGreaterThan(0);
      expect(
        at({ startImage: "s", endImage: "e", duration: 11 }).warnings.length
      ).toBeGreaterThan(0);
      expect(at({ resolution: "1080p" }).warnings.length).toBeGreaterThan(0);
    });

    // --- plan-tier selector (costHints.googleFlowPlan) ---

    const priceGoogleflow = (
      model: string,
      extra: Record<string, unknown> = {},
      costHints?: { googleFlowPlan?: string }
    ) =>
      computeEstimate({
        provider: "googleflow" as const,
        payload: { model, prompt: "a cat", ...extra },
        ...(costHints ? { costHints } : {}),
      });

    it("counts image variations and reads the plan the same way as video", () => {
      const one = priceGoogleflow("nano-banana-pro", { count: 1 });
      expect(one.breakdown.units).toBe(1);
      expect(one.usd).toBe(0);

      const unknownPlan = priceGoogleflow(
        "nano-banana-pro",
        {},
        { googleFlowPlan: "platinum" }
      );
      expect(unknownPlan.usd).toBe(0);
      expect(unknownPlan.breakdown.perUnitUsd).toBe(0);
      expect(unknownPlan.warnings).toEqual([
        "googleflow: unknown plan tier 'platinum', using Plus basis",
      ]);
    });
  });

  // A hint is a cost-only input: it must never reach the bytes the caller
  // POSTs upstream, and therefore never the bytes canonicalHash / mintOtp
  // sign. If estimating with a hint could change either, an OTP minted for a
  // payload before the estimate would stop verifying after it.
  describe("cost hints stay off the wire", () => {
    const buildPayload = () => ({
      model: "omnihuman-1-5",
      input: {
        image_url: "https://example.com/a.png",
        audio_url: "https://example.com/a.mp3",
      },
    });

    it("leaves canonicalHash(payload) byte-identical with and without a hint", () => {
      const payload = buildPayload();
      const before = canonicalHash(payload);

      computeEstimate({ provider: "kie" as const, payload });
      const withoutHint = canonicalHash(payload);

      const hinted = computeEstimate({
        provider: "kie" as const,
        payload,
        costHints: { durationSeconds: 8 },
      });
      const withHint = canonicalHash(payload);

      // The hint did bound the estimate — otherwise this test would pass
      // trivially on a code path that never reads costHints at all.
      expect(hinted.usd).toBeCloseTo(1.08, 10); // 8 * 0.135

      expect(before).toMatch(/^sha256:[0-9a-f]{64}$/);
      expect(withoutHint).toBe(before);
      expect(withHint).toBe(before);
    });

    it("does not mutate the caller's payload or add own keys", () => {
      const payload = buildPayload();
      const snapshot = structuredClone(payload);
      const keysBefore = Object.keys(payload);

      computeEstimate({
        provider: "kie" as const,
        payload,
        costHints: { durationSeconds: 8 },
      });

      expect(payload).toEqual(snapshot);
      expect(Object.keys(payload)).toEqual(keysBefore);
      expect("costHints" in payload).toBe(false);
      expect("durationSeconds" in payload).toBe(false);
    });
    it("keeps inputDurationSeconds off the wire for a wan 3.0 reference-video payload", () => {
      const payload = {
        model: "wan/3-0-video",
        input: {
          prompt: "x",
          resolution: "720P",
          duration: 5,
          reference_video_urls: ["https://example.com/clip.mp4"],
        },
      };
      const snapshot = structuredClone(payload);
      const before = canonicalHash(payload);

      const unhinted = computeEstimate({ provider: "kie" as const, payload });
      const hinted = computeEstimate({
        provider: "kie" as const,
        payload,
        costHints: { inputDurationSeconds: 10 },
      });
      const after = canonicalHash(payload);

      // The hint did change the figure — otherwise this test would pass on a
      // path that never reads costHints.inputDurationSeconds at all.
      expect(unhinted.usd).toBe(0);
      expect(hinted.usd).toBeCloseTo(1.2, 10); // (5 + 10) * 0.08

      expect(after).toBe(before);
      expect(payload).toEqual(snapshot);
      expect("costHints" in payload).toBe(false);
      expect("inputDurationSeconds" in payload.input).toBe(false);
    });

    // The same guarantee for each family that adopted the input-duration rule
    // after Wan 3.0 (ac-u8y5xg). Each case proves the hint changed the figure
    // first, so a path that never read costHints could not pass it.
    const expectInputHintOffTheWire = (
      payload: { model: string; input: Record<string, unknown> },
      costHints: { durationSeconds?: number; inputDurationSeconds: number },
      hintedUsd: number
    ) => {
      const snapshot = structuredClone(payload);
      const before = canonicalHash(payload);

      const unhinted = computeEstimate({ provider: "kie" as const, payload });
      const hinted = computeEstimate({
        provider: "kie" as const,
        payload,
        costHints,
      });
      const after = canonicalHash(payload);

      expect(unhinted.usd).not.toBeCloseTo(hintedUsd, 10);
      expect(hinted.usd).toBeCloseTo(hintedUsd, 10);

      expect(after).toBe(before);
      expect(payload).toEqual(snapshot);
      expect("costHints" in payload).toBe(false);
      expect("inputDurationSeconds" in payload.input).toBe(false);
      expect("durationSeconds" in payload.input).toBe(false);
    };

    it("keeps inputDurationSeconds off the wire for a seedance-2 reference-video payload", () => {
      expectInputHintOffTheWire(
        {
          model: "bytedance/seedance-2",
          input: {
            prompt: "x",
            resolution: "720p",
            duration: 5,
            reference_video_urls: ["https://example.com/clip.mp4"],
          },
        },
        { inputDurationSeconds: 10 },
        1.875 // (5 + 10) * 0.125
      );
    });

    it("keeps inputDurationSeconds off the wire for a seedance-2-5 reference-video payload", () => {
      expectInputHintOffTheWire(
        {
          model: "bytedance/seedance-2-5",
          input: {
            prompt: "x",
            resolution: "720p",
            duration: 6,
            reference_video_urls: ["https://example.com/clip.mp4"],
          },
        },
        { inputDurationSeconds: 6 },
        2.28 // (6 + 6) * 0.19
      );
    });

    it("keeps inputDurationSeconds off the wire for a minimax-h3 reference-video payload", () => {
      expectInputHintOffTheWire(
        {
          model: "minimax-h3/reference-to-video",
          input: {
            prompt: "x",
            resolution: "2K",
            duration: 6,
            reference_video_urls: ["https://example.com/clip.mp4"],
          },
        },
        { inputDurationSeconds: 4 },
        0.65 // (6 + 4) * 0.065
      );
    });

    it("keeps both hints off the wire for a happyhorse/video-edit payload", () => {
      expectInputHintOffTheWire(
        {
          model: "happyhorse/video-edit",
          input: {
            prompt: "x",
            resolution: "720p",
            video_url: "https://example.com/in.mp4",
          },
        },
        { durationSeconds: 6, inputDurationSeconds: 10 },
        2.24 // (6 + 10) * 0.14
      );
    });
  });
});
