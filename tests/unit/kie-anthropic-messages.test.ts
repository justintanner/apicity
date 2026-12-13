import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  KIE_ANTHROPIC_MESSAGES_MODELS,
  KieAnthropicMessagesRequestSchema,
} from "@apicity/kie/zod";

// The committed listing the enum is filled from (REQ-007 of ac-wma4p9).
// Only HTTP-200 entries whose body carries a `data` array count.
const LISTING = path.resolve(
  __dirname,
  "../recordings/kie_2079838932/anthropic-models_3079786156/recording.har"
);

function listingIds(): string[] {
  const har = JSON.parse(readFileSync(LISTING, "utf8")) as {
    log: {
      entries: {
        response: { status: number; content: { text?: string } };
      }[];
    };
  };
  const ids: string[] = [];
  const add = (id: string) => {
    if (!ids.includes(id)) ids.push(id);
  };
  for (const entry of har.log.entries) {
    if (entry.response.status !== 200) continue;
    const body = JSON.parse(entry.response.content.text ?? "null") as {
      data?: { id: string }[];
    } | null;
    if (!body || !Array.isArray(body.data)) continue;
    for (const model of body.data) add(model.id);
  }
  return ids;
}

const REQUEST = {
  model: "claude-synth-placeholder",
  max_tokens: 1,
  messages: [{ role: "user", content: "hi" }],
};

function parse(overrides: Record<string, unknown>) {
  return KieAnthropicMessagesRequestSchema.safeParse({
    ...REQUEST,
    model: KIE_ANTHROPIC_MESSAGES_MODELS[0],
    ...overrides,
  });
}

describe("anthropic.v1.messages model enum (REQ-007)", () => {
  it("holds exactly the listing ids, in listing order", () => {
    expect([...KIE_ANTHROPIC_MESSAGES_MODELS]).toEqual(listingIds());
  });

  it("accepts every listed id", () => {
    for (const model of listingIds()) {
      expect(parse({ model }).success, model).toBe(true);
    }
  });

  it("admits a later versioned Claude id through the alias", () => {
    expect(parse({ model: "claude-opus-9-9" }).success).toBe(true);
  });

  it.each(["claude-sonnet", "claude-4-6", "claude", "gpt-5-5", "grok-4-6"])(
    "rejects %s",
    (model) => {
      expect(parse({ model }).success).toBe(false);
    }
  );
});

describe("anthropic.v1.messages request schema (REQ-002)", () => {
  it("requires a positive integer max_tokens and at least one message", () => {
    expect(parse({}).success).toBe(true);
    expect(parse({ max_tokens: 0 }).success).toBe(false);
    expect(parse({ max_tokens: 1.5 }).success).toBe(false);
    expect(parse({ messages: [] }).success).toBe(false);
  });

  it("never advertises streaming", () => {
    expect(parse({ stream: false }).success).toBe(true);
    expect(parse({ stream: true }).success).toBe(false);
  });

  it("keeps tool_choice and thinking open by `type`", () => {
    expect(
      parse({
        tool_choice: { type: "any", disable_parallel_tool_use: true },
        thinking: { type: "enabled", budget_tokens: 1024 },
      }).success
    ).toBe(true);
  });

  it("accepts output_config effort and format, nullable, with a closed effort enum", () => {
    for (const effort of ["low", "medium", "high", "xhigh", "max", null]) {
      expect(
        parse({ thinking: { type: "adaptive" }, output_config: { effort } })
          .success
      ).toBe(true);
    }
    expect(
      parse({
        output_config: {
          format: {
            type: "json_schema",
            schema: { type: "object", properties: {} },
          },
        },
      }).success
    ).toBe(true);
    expect(parse({ output_config: { format: null } }).success).toBe(true);
    expect(parse({ output_config: {} }).success).toBe(true);
    expect(parse({ output_config: { effort: "extreme" } }).success).toBe(false);
    expect(parse({ output_config: { effort: "LOW" } }).success).toBe(false);
    expect(
      parse({ output_config: { format: { type: "json_object" } } }).success
    ).toBe(false);
  });
});
