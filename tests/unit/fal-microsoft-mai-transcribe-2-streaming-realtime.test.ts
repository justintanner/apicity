import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import {
  createFal,
  type FalMicrosoftMaiTranscribe2StreamingRealtimeEvent,
  type FalMicrosoftMaiTranscribe2StreamingRealtimeEventInput,
  type FalMicrosoftMaiTranscribe2StreamingRealtimeParsedEvent,
} from "@apicity/fal";
import {
  FalMicrosoftMaiTranscribe2StreamingRealtimeEventSchema as schema,
  FAL_ENDPOINT_REQUEST_SCHEMAS,
} from "@apicity/fal/zod";
import {
  ENDPOINT_PRICING_KEYS,
  MODEL_DISPLAY,
  MODEL_SLUGS,
  PRICING,
  classifyEndpoint,
  computeEstimate,
  endpointBilling,
  estimateEndpoint,
  resolveEndpointCostPolicy,
} from "@apicity/cost";

const endpointId = "microsoft/mai-transcribe-2-streaming/realtime";
const dotPath = "microsoft.maiTranscribe2Streaming.realtime";

describe("Microsoft MAI-Transcribe-2-Streaming realtime contract", () => {
  it("mounts the WebSocket leaf under fal.ws.microsoft.maiTranscribe2Streaming.realtime", () => {
    const provider = createFal({ apiKey: "test-key" });
    expect(Object.keys(provider.ws)).toEqual(["microsoft"]);
    expect(Object.keys(provider.ws.microsoft)).toEqual([
      "maiTranscribe2Streaming",
    ]);
    expect(Object.keys(provider.ws.microsoft.maiTranscribe2Streaming)).toEqual([
      "realtime",
    ]);
    expect(provider.ws.microsoft.maiTranscribe2Streaming.realtime.schema).toBe(
      schema
    );
    // WebSocket-only leaf has no HTTP queue POST schema in FAL_ENDPOINT_REQUEST_SCHEMAS.
    expect(endpointId in FAL_ENDPOINT_REQUEST_SCHEMAS).toBe(false);

    expectTypeOf<FalMicrosoftMaiTranscribe2StreamingRealtimeEvent>().toEqualTypeOf<
      z.input<typeof schema>
    >();
    expectTypeOf<FalMicrosoftMaiTranscribe2StreamingRealtimeEventInput>().toEqualTypeOf<FalMicrosoftMaiTranscribe2StreamingRealtimeEvent>();
    expectTypeOf<FalMicrosoftMaiTranscribe2StreamingRealtimeParsedEvent>().toEqualTypeOf<
      z.output<typeof schema>
    >();
  });

  it("accepts the documented realtime client events and 60-language ISO codes", () => {
    const validEvents = [
      {
        type: "session.update",
        session: {
          type: "transcription",
          audio: {
            input: {
              format: { type: "audio/pcm", rate: 16000 },
              transcription: {
                model: "MAI-Transcribe-2-Streaming",
                language: "en",
                prompt: null,
              },
            },
          },
        },
      },
      {
        type: "session.update",
        session: {
          audio: {
            input: {
              transcription: { language: null },
            },
          },
        },
      },
      {
        type: "session.update",
        session: {
          audio: {
            input: {
              transcription: { language: "yue" },
            },
          },
        },
      },
      {
        type: "input_audio_buffer.append",
        audio: "AAAA",
        event_id: "evt_1",
      },
      {
        type: "input_audio_buffer.commit",
      },
      // Loose object passes forward-compatible event types and extra fields.
      {
        type: "input_audio_buffer.clear",
        extra_field: true,
      },
    ];
    for (const event of validEvents) {
      expect(schema.safeParse(event).success, JSON.stringify(event)).toBe(true);
    }
  });

  it("rejects malformed client events", () => {
    const invalidEvents = [
      {},
      { type: "" },
      {
        type: "session.update",
        session: {
          type: "chat",
        },
      },
      {
        type: "session.update",
        session: {
          audio: {
            input: {
              format: { type: "audio/mp3", rate: 16000 },
            },
          },
        },
      },
      {
        type: "session.update",
        session: {
          audio: {
            input: {
              format: { type: "audio/pcm", rate: 0 },
            },
          },
        },
      },
      {
        type: "session.update",
        session: {
          audio: {
            input: {
              format: { type: "audio/pcm", rate: 16000.5 },
            },
          },
        },
      },
      {
        type: "session.update",
        session: {
          audio: {
            input: {
              transcription: { language: "en-US" },
            },
          },
        },
      },
      {
        type: "session.update",
        session: {
          audio: {
            input: {
              transcription: { language: "xx" },
            },
          },
        },
      },
    ];
    for (const event of invalidEvents) {
      expect(schema.safeParse(event).success, JSON.stringify(event)).toBe(
        false
      );
    }
  });
});

describe("Microsoft MAI-Transcribe-2-Streaming realtime pricing and cost policy", () => {
  it("binds WS microsoft.maiTranscribe2Streaming.realtime to its pricing key, billing, and cost tier", () => {
    expect(ENDPOINT_PRICING_KEYS[`fal WS ${dotPath}`]).toBe(endpointId);
    expect(endpointBilling("fal", "WS", dotPath)).toMatchObject({
      kind: "metered",
      unit: "seconds",
    });
    expect(classifyEndpoint("fal", "WS", dotPath)).toBe("expensive");
    expect(resolveEndpointCostPolicy("fal", "WS", dotPath)).toMatchObject({
      match: {
        provider: "fal",
        method: "WS",
        dotPath,
      },
      tier: "expensive",
    });
  });

  it("prices session time at $0.00015 per second via estimateEndpoint and computeEstimate", () => {
    // Matches the live captured session receipt (6.684 s billed as 7 s = $0.00105 USD).
    const liveReceipt = estimateEndpoint({
      provider: "fal",
      method: "WS",
      dotPath,
      payload: {},
      costHints: { durationSeconds: 7 },
    });
    expect(liveReceipt).toMatchObject({
      status: "priced",
      rateAsOf: "2026-12-24",
      billing: { kind: "metered", unit: "seconds" },
    });
    expect(liveReceipt.usd).toBeCloseTo(0.00105, 10);

    const oneMinute = computeEstimate({
      provider: "fal",
      endpoint: endpointId,
      payload: {},
      costHints: { durationSeconds: 60 },
    });
    expect(oneMinute.warnings).toEqual([]);
    expect(oneMinute.usd).toBeCloseTo(0.009, 10);
    expect(oneMinute.breakdown).toEqual({
      units: 60,
      unit: "seconds",
      perUnitUsd: 0.00015,
    });
  });

  it("fails closed when costHints.durationSeconds is omitted", () => {
    const missingEndpoint = estimateEndpoint({
      provider: "fal",
      method: "WS",
      dotPath,
      payload: {},
    });
    expect(missingEndpoint.status).toBe("unavailable");

    const missingCompute = computeEstimate({
      provider: "fal",
      endpoint: endpointId,
      payload: {},
    });
    expect(missingCompute.usd).toBe(0);
    expect(missingCompute.warnings.length).toBeGreaterThan(0);
  });

  it("carries the card source, slug, and display name", () => {
    expect(PRICING.fal[endpointId]?.source).toEqual({
      url: `https://fal.ai/models/${endpointId}`,
      asOf: "2026-12-24",
    });
    expect(MODEL_SLUGS.fal[endpointId]).toBe("maitranscribe2rt");
    expect(MODEL_DISPLAY.fal[endpointId]).toBe("MAI-Transcribe-2-Streaming");
  });
});
