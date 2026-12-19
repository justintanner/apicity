import { afterEach, describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { createOpenAi, OpenAiError } from "@apicity/openai";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

// SDP lines end in CRLF (RFC 8866). The recording was made with CRLF, and git
// may check the fixture out with LF, which would change the body.
async function offerSdp(
  fixture = "openai-realtime-offer.sdp"
): Promise<string> {
  return (
    await readFile(new URL(`../fixtures/${fixture}`, import.meta.url), "utf8")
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

  // GPT-Live-1.2 (2026-12-18) takes camera video on the same WebRTC peer
  // connection: the offer carries a sendonly H.264 video section.
  it("creates a gpt-live-1.2 WebRTC session with video, low speech eagerness and caller audio for Responses", async () => {
    ctx = setupPolly("openai/live-sessions-gpt-live-1-2");
    const provider = createOpenAi({
      apiKey: process.env.OPENAI_API_KEY ?? "sk-test-key",
    });
    const req = {
      session: {
        model: "gpt-live-1.2",
        instructions: "Be concise. Describe what the caller shows you.",
        audio: { output: { voice: "tanyang" } },
        speech_eagerness: "low",
        delegation: {
          type: "responses",
          responses: {
            model: "gpt-6.3-astra",
            include_input_audio: true,
            reasoning: { effort: "low" },
          },
        },
      },
      transport: {
        type: "webrtc",
        sdp: await offerSdp("openai-live-offer-video.sdp"),
      },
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
    // A nonzero port accepts the camera track; the answer only receives it.
    expect(result.transport.sdp).toMatch(/m=video [1-9]/);
    expect(result.transport.sdp).toContain("a=rtpmap:102 H264/90000");
    expect(result.transport.sdp).toContain("a=recvonly");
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
