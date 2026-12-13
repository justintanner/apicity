import { describe, expect, it } from "vitest";

import {
  KIE_RESPONSES_MODELS,
  KieApiResponsesRequestSchema,
  KieResponsesRequestSchema,
} from "@apicity/kie/zod";

// The four kie Responses catalogue ids confirmed live on 2026-08-28: each was
// posted to both Responses surfaces, `POST /codex/v1/responses` streamed
// `event: response.created` for all four, and `POST /api/v1/responses`
// answered `422 "The model is not supported"` for all four. The surfaces carry
// disjoint model vocabularies, so every id belongs to exactly one of them.
const CODEX_CATALOGUE_IDS = [
  "gpt-5-4",
  "gpt-5-6-luna",
  "gpt-5-6-sol",
  "gpt-5-6-terra",
] as const;

// GPT-6 ids kie documents on the codex path
// (https://docs.kie.ai/market/chat/gpt-6-astra, /gpt-6-luna, /gpt-6-sol,
// /gpt-6-1-sol, /gpt-6-3-astra). gpt-6-astra (kie/gpt-6-astra-responses,
// 2026-09-27), gpt-6-1-sol (kie/gpt-6-1-sol-responses, 2026-10-22), and
// gpt-6-3-astra (kie/gpt-6-3-astra-responses, 2026-12-13) were called live.
// gpt-6-luna and gpt-6-sol are enumerated from their docs pages alone.
const GPT_6_CATALOGUE_IDS = [
  "gpt-6-astra",
  "gpt-6-luna",
  "gpt-6-sol",
  "gpt-6-1-sol",
  "gpt-6-3-astra",
] as const;

// In the enum on the *other* surface, and served there — the control that keeps
// the cross-surface rejection below from being vacuous.
const API_SURFACE_CONTROL = "gpt-5.4-codex";

function codexParse(model: string) {
  return KieResponsesRequestSchema.safeParse({
    model,
    input: "summarize this thread",
  });
}

function apiParse(model: string) {
  return KieApiResponsesRequestSchema.safeParse({
    model,
    input: "summarize this thread",
  });
}

// `KieResponsesModelSchema` is `z.enum(KIE_RESPONSES_MODELS)` unioned with
// `KieOpenAiModelAliasSchema`, and all four ids satisfy that alias grammar —
// so `safeParse` succeeded for every one of them before they were enumerated,
// and a success still cannot say which branch matched. A positive assertion
// written through safeParse alone would therefore have been green against an
// unchanged tree. Enum membership is asserted directly instead, against the
// exported backing array and against the enum branch `apicity describe`
// shows to agents.
describe("kie codex Responses catalogue ids", () => {
  it.each(CODEX_CATALOGUE_IDS)(
    "enumerates %s in KIE_RESPONSES_MODELS",
    (model) => {
      expect(KIE_RESPONSES_MODELS).toContain(model);
    }
  );

  it.each(CODEX_CATALOGUE_IDS)("still parses %s on the codex path", (model) => {
    expect(codexParse(model).success).toBe(true);
  });

  // The cross-surface negative. `/api/v1/responses` rejected all four live, and
  // KieApiCodexModelAliasSchema requires a `-codex` suffix none of them carries,
  // so adding them to the codex path must not make them parse here.
  it.each(CODEX_CATALOGUE_IDS)(
    "rejects %s on the /api/v1/responses schema",
    (model) => {
      const result = apiParse(model);

      expect(result.success).toBe(false);
      expect(
        (result.error?.issues ?? []).some((issue) =>
          issue.path.includes("model")
        )
      ).toBe(true);
    }
  );

  it("still accepts the api-surface control the codex path does not serve", () => {
    expect(apiParse(API_SURFACE_CONTROL).success).toBe(true);
    expect(KIE_RESPONSES_MODELS).not.toContain(API_SURFACE_CONTROL);
  });
});

// The same five pins for the GPT-6 ids. Like the four above, every one already
// parsed through the alias hatch before it was enumerated, so membership and
// the enum branch are the assertions that fail on a tree without them.
describe("kie codex Responses GPT-6 ids", () => {
  it.each(GPT_6_CATALOGUE_IDS)(
    "enumerates %s in KIE_RESPONSES_MODELS",
    (model) => {
      expect(KIE_RESPONSES_MODELS).toContain(model);
    }
  );

  it.each(GPT_6_CATALOGUE_IDS)("still parses %s on the codex path", (model) => {
    expect(codexParse(model).success).toBe(true);
  });

  it.each(GPT_6_CATALOGUE_IDS)(
    "rejects %s on the /api/v1/responses schema",
    (model) => {
      const result = apiParse(model);

      expect(result.success).toBe(false);
      expect(
        (result.error?.issues ?? []).some((issue) =>
          issue.path.includes("model")
        )
      ).toBe(true);
    }
  );

  it("accepts max reasoning effort on the codex path (gpt-6-3-astra)", () => {
    const result = KieResponsesRequestSchema.safeParse({
      model: "gpt-6-3-astra",
      input: "summarize this thread",
      reasoning: { effort: "max" },
    });

    expect(result.success).toBe(true);
  });
});
