import { afterEach, describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { createOpenAi, OpenAiError } from "@apicity/openai";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

// SDP lines end in CRLF (RFC 8866). The recording was made with CRLF, and git
// may check the fixture out with LF, which would change the body.
async function offerSdp(): Promise<string> {
  return (
    await readFile(
      new URL("../fixtures/openai-realtime-offer.sdp", import.meta.url),
      "utf8"
    )
  ).replace(/\r?\n/g, "\r\n");
}

describe("OpenAI Live sessions", () => {
  let ctx: PollyContext | undefined;
  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  it("creates a gpt-live-1 WebRTC session with an Astra Responses backend", async () => {
    ctx = setupPolly("openai/live-sessions");
    const provider = createOpenAi({
      apiKey: process.env.OPENAI_API_KEY ?? "sk-test-key",
    });
    const req = {
      session: {
        model: "gpt-live-1",
        instructions: "Be concise.",
        delegation: {
          type: "responses",
          responses: {
            model: "gpt-6.2-astra",
            reasoning: { effort: "medium" },
          },
        },
      },
      transport: { type: "webrtc", sdp: await offerSdp() },
    } satisfies Parameters<typeof provider.post.v1.live.sessions>[0];
    expect(provider.post.v1.live.sessions.schema.safeParse(req).success).toBe(
      true
    );

    const result = await provider.post.v1.live.sessions(req);

    expect(result.session.id).toEqual(expect.any(String));
    expect(result.session.id.length).toBeGreaterThan(0);
    expect(result.transport.type).toBe("webrtc");
    if (result.transport.type !== "webrtc") throw new Error("not webrtc");
    expect(result.transport.sdp).toContain("m=audio");
  });

  it("rejects an unknown GPT-Live model before creating a session", async () => {
    ctx = setupPolly("openai/live-sessions-not-found");
    const provider = createOpenAi({
      apiKey: process.env.OPENAI_API_KEY ?? "sk-test-key",
    });
    const req = {
      session: { model: "gpt-live-0-apicity-bogus" },
      transport: { type: "webrtc" as const, sdp: await offerSdp() },
    };
    // The local alias grammar refuses the id; the provider still sends it.
    expect(provider.post.v1.live.sessions.schema.safeParse(req).success).toBe(
      false
    );

    const error = await provider.post.v1.live
      .sessions(req)
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(OpenAiError);
    expect((error as OpenAiError).status).toBe(400);
    expect((error as OpenAiError).message).toContain(
      'Model "gpt-live-0-apicity-bogus" is not supported in realtime mode.'
    );
  });
});
