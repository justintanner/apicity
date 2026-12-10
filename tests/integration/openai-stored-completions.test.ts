import { describe, it, expect, afterEach } from "vitest";
import {
  recordingExists,
  setupPolly,
  teardownPolly,
  type PollyContext,
} from "../harness";
import { createOpenAi } from "@apicity/openai";
import type {
  OpenAiStoredCompletionListResponse,
  OpenAiStoredCompletionMessageListResponse,
} from "@apicity/openai";

describe("openai stored completions integration", () => {
  let ctx: PollyContext;
  const messagesRecordingName = "openai/stored-completions-messages";

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("should list stored completions", async () => {
    ctx = setupPolly("openai/stored-completions-list");
    const provider = createOpenAi({
      apiKey: process.env.OPENAI_API_KEY ?? "sk-test-key",
    });

    const result: OpenAiStoredCompletionListResponse =
      await provider.get.v1.chat.completions();

    expect(result.object).toBe("list");
    expect(Array.isArray(result.data)).toBe(true);
    expect(typeof result.has_more).toBe("boolean");
  });

  it("should list stored completions with limit", async () => {
    ctx = setupPolly("openai/stored-completions-list-limit");
    const provider = createOpenAi({
      apiKey: process.env.OPENAI_API_KEY ?? "sk-test-key",
    });

    const result = await provider.get.v1.chat.completions({ limit: 1 });

    expect(result.object).toBe("list");
    expect(Array.isArray(result.data)).toBe(true);
    expect(result.data.length).toBeLessThanOrEqual(1);
  });

  it("should list messages of a stored completion", async () => {
    const hadRecording = recordingExists(messagesRecordingName);
    ctx = setupPolly(messagesRecordingName);
    const provider = createOpenAi({
      apiKey: process.env.OPENAI_API_KEY ?? "sk-test-key",
    });

    // Create a stored completion
    const created = await provider.post.v1.chat.completions({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "You are a helpful assistant." },
        { role: "user", content: "Say the word test." },
      ],
      store: true,
    });
    expect(created.id).toBeTruthy();

    if (
      ctx.mode === "record" ||
      (ctx.mode === "record-missing" && !hadRecording)
    ) {
      // Brief delay for stored completion indexing when recording live.
      await new Promise((r) => setTimeout(r, 5000));
    }

    // List messages
    const messages: OpenAiStoredCompletionMessageListResponse =
      await provider.get.v1.chat.completions.messages(created.id);

    expect(messages.object).toBe("list");
    expect(Array.isArray(messages.data)).toBe(true);
    expect(messages.data.length).toBeGreaterThan(0);

    // Clean up
    await provider.delete.v1.chat.completions(created.id);
  });
});
