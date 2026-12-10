import { describe, it, expect } from "vitest";

import { createSunoProvider } from "../../packages/provider/kie/src/suno";
import { SunoGenerateRequestSchema } from "../../packages/provider/kie/src/zod";
import type { SunoMidiRecordInfoResponse } from "@apicity/kie";

interface CapturedRequest {
  url: string;
  init: RequestInit | undefined;
}

function makeStubFetch(responseBody: unknown): {
  fetch: typeof fetch;
  captured: CapturedRequest[];
} {
  const captured: CapturedRequest[] = [];
  const fetchImpl = (async (
    input: RequestInfo | URL,
    init?: RequestInit
  ): Promise<Response> => {
    captured.push({ url: String(input), init });
    return new Response(JSON.stringify(responseBody), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as unknown as typeof fetch;
  return { fetch: fetchImpl, captured };
}

const ALL_MODELS = [
  "V3_5",
  "V4",
  "V4_5",
  "V4_5PLUS",
  "V4_5ALL",
  "V5",
  "V5_5",
] as const;

const VALID_GENERATE = {
  prompt: "A happy pop song about summer",
  model: "V4" as const,
  instrumental: false,
  customMode: true,
  callBackUrl: "https://example.com/cb",
};

describe("KIE Suno provider", () => {
  const createProvider = (responseBody: unknown = { code: 200, msg: "ok" }) => {
    const { fetch, captured } = makeStubFetch(responseBody);
    const provider = createSunoProvider(
      "https://api.kie.ai",
      "test-api-key",
      fetch,
      30000
    );
    return { provider, captured };
  };

  describe("SunoGenerateRequestSchema", () => {
    it("accepts the canonical valid payload", () => {
      const result = SunoGenerateRequestSchema.safeParse(VALID_GENERATE);
      expect(result.success).toBe(true);
    });

    it("requires callBackUrl", () => {
      const { callBackUrl: _drop, ...withoutCallback } = VALID_GENERATE;
      void _drop;
      const result = SunoGenerateRequestSchema.safeParse(withoutCallback);
      expect(result.success).toBe(false);
      expect(
        result.error?.issues.some((i) => i.path.includes("callBackUrl"))
      ).toBe(true);
    });

    it.each(["prompt", "model", "instrumental", "customMode"] as const)(
      "rejects payload missing required field %s",
      (field) => {
        const payload: Record<string, unknown> = { ...VALID_GENERATE };
        delete payload[field];
        const result = SunoGenerateRequestSchema.safeParse(payload);
        expect(result.success).toBe(false);
        expect(result.error?.issues.some((i) => i.path.includes(field))).toBe(
          true
        );
      }
    );

    // `model` is now an open enum (SunoModelAliasSchema in zod.ts), so the
    // not-yet-listed version `V6` validates by design and can no longer stand
    // in for an unknown literal here. The negative keeps its job with a
    // near-miss of a listed id — `V4-5` uses a hyphen where Suno's grammar
    // uses an underscore. Full accept/alias/reject coverage for every opened
    // kie model field lives in tests/unit/kie-zod.test.ts.
    it("rejects an unknown model literal", () => {
      const result = SunoGenerateRequestSchema.safeParse({
        ...VALID_GENERATE,
        model: "V4-5",
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.some((i) => i.path.includes("model"))).toBe(
        true
      );
    });

    it("accepts a not-yet-listed Suno version alias", () => {
      const result = SunoGenerateRequestSchema.safeParse({
        ...VALID_GENERATE,
        model: "V6",
      });
      expect(result.success).toBe(true);
    });

    it.each(ALL_MODELS)("accepts model %s", (model) => {
      const result = SunoGenerateRequestSchema.safeParse({
        ...VALID_GENERATE,
        model,
      });
      expect(result.success).toBe(true);
    });

    it("accepts the full set of optional fields", () => {
      const result = SunoGenerateRequestSchema.safeParse({
        ...VALID_GENERATE,
        style: "Jazz Fusion",
        negativeTags: "rock, pop",
        title: "My Jazz Song",
        vocalGender: "f",
        styleWeight: 0.7,
        weirdnessConstraint: 0.2,
        audioWeight: 0.5,
        personaId: "persona-123",
      });
      expect(result.success).toBe(true);
    });

    it.each([
      ["styleWeight", -0.1],
      ["styleWeight", 1.1],
      ["weirdnessConstraint", 1.5],
      ["audioWeight", -1],
    ] as const)("rejects %s outside 0..1 (%s)", (field, value) => {
      const result = SunoGenerateRequestSchema.safeParse({
        ...VALID_GENERATE,
        [field]: value,
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.some((i) => i.path.includes(field))).toBe(
        true
      );
    });

    it("rejects vocalGender outside 'm'|'f'", () => {
      const result = SunoGenerateRequestSchema.safeParse({
        ...VALID_GENERATE,
        vocalGender: "x",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("POST /api/v1/generate/add-vocals", () => {
    const VALID_ADD_VOCALS = {
      uploadUrl: "https://example.com/instrumental.mp3",
      prompt: "A calm vocal about summer dreams",
      title: "Summer Dreams",
      style: "soft pop",
      negativeTags: "heavy metal, strong drum beats",
      callBackUrl: "https://example.com/cb",
      model: "V4_5PLUS" as const,
    };

    it("requires non-empty negativeTags", () => {
      const { provider } = createProvider();
      const result = provider.post.api.v1.generate.addVocals.schema.safeParse({
        ...VALID_ADD_VOCALS,
        negativeTags: "",
      });

      expect(result.success).toBe(false);
    });
  });

  describe("GET /api/v1/midi/record-info", () => {
    // The populated example from https://docs.kie.ai/suno-api/get-midi-details.
    const POPULATED = {
      code: 200,
      msg: "success",
      data: {
        taskId: "5c79****be8e",
        recordTaskId: -1,
        audioId: "e231****-****-****-****-****8cadc7dc",
        callbackUrl: "https://example.callback",
        completeTime: 1760335255000,
        createTime: 1760335251000,
        successFlag: 1,
        errorCode: null,
        errorMessage: null,
        midiData: {
          state: "complete",
          instruments: [
            {
              name: "Drums",
              notes: [
                {
                  pitch: 73,
                  start: 0.036458333333333336,
                  end: 0.18229166666666666,
                  velocity: 1,
                },
              ],
            },
          ],
        },
      },
    };

    // Typed reads, not just a passthrough parse: the response schema is
    // `.passthrough()`, so a positive safeParse stays green even if a
    // documented field is dropped from the schema. Reading each field off the
    // typed result makes `tsc -p tests/tsconfig.json` fail on that regression,
    // including for the optional/nullable members a negative parse cannot
    // reach.
    it("types every documented field on the response", async () => {
      const { provider } = createProvider(POPULATED);
      const result: SunoMidiRecordInfoResponse =
        await provider.get.api.v1.midi.recordInfo("task-1");
      const data = result.data;
      const instrument = data?.midiData?.instruments?.[0];
      const note = instrument?.notes[0];

      expect(result.code).toBe(200);
      expect(result.msg).toBe("success");
      expect(data?.taskId).toBe("5c79****be8e");
      expect(data?.recordTaskId).toBe(-1);
      expect(data?.audioId).toBe("e231****-****-****-****-****8cadc7dc");
      expect(data?.callbackUrl).toBe("https://example.callback");
      expect(data?.createTime).toBe(1760335251000);
      expect(data?.completeTime).toBe(1760335255000);
      expect(data?.successFlag).toBe(1);
      expect(data?.errorCode).toBeNull();
      expect(data?.errorMessage).toBeNull();
      expect(data?.midiData?.state).toBe("complete");
      expect(instrument?.name).toBe("Drums");
      expect(note?.pitch).toBe(73);
      expect(note?.start).toBe(0.036458333333333336);
      expect(note?.end).toBe(0.18229166666666666);
      expect(note?.velocity).toBe(1);
    });
  });

  describe("authorization header", () => {
    it("sends Bearer <apiKey> on POST requests", async () => {
      const { provider, captured } = createProvider({ code: 200 });
      await provider.post.api.v1.generate(VALID_GENERATE);
      const headers = captured[0].init?.headers as
        | Record<string, string>
        | undefined;
      const authVal =
        headers?.["Authorization"] ?? headers?.["authorization"] ?? "";
      expect(authVal).toBe("Bearer test-api-key");
    });
  });
});
