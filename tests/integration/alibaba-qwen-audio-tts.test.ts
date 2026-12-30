import { afterEach, describe, expect, it } from "vitest";
import {
  AlibabaError,
  createAlibaba,
  type AlibabaSpeechSynthesizerFormat,
} from "@apicity/alibaba";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("alibaba Qwen-Audio-TTS speech synthesis integration", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) {
      await teardownPolly(ctx);
      ctx = undefined;
    }
  });

  it("rejects an unknown model id with InvalidParameter before synthesizing", async () => {
    ctx = setupPolly("alibaba/qwen-audio-tts-not-found");

    const provider = createAlibaba({
      apiKey: process.env.DASHSCOPE_API_KEY ?? "test-key",
    });

    const error = await provider.post.api.v1.services.audio.tts
      .speechSynthesizer({
        model: "qwen-audio-3.1-tts-plus-bogus",
        input: { text: "Hello.", voice: "longanhuan_v3.1" },
      })
      .then(
        () => undefined,
        (e: unknown) => e
      );

    expect(error).toBeInstanceOf(AlibabaError);
    const apiError = error as AlibabaError;
    expect(apiError.status).toBe(400);
    expect(apiError.code).toBe("InvalidParameter");
    expect(apiError.message).toContain("Model not exist");
  });

  it("synthesizes a short phrase and returns the audio URL and billed characters", async () => {
    ctx = setupPolly("alibaba/qwen-audio-3-1-tts-plus");

    const provider = createAlibaba({
      apiKey: process.env.DASHSCOPE_API_KEY ?? "test-key",
    });

    const response =
      await provider.post.api.v1.services.audio.tts.speechSynthesizer({
        model: "qwen-audio-3.1-tts-plus",
        input: { text: "Hello.", voice: "longanhuan_v3.1" },
      });

    expect(response.request_id).toBeTruthy();
    expect(response.output.finish_reason).toBe("stop");
    expect(response.output.audio?.url).toMatch(/^https?:\/\//);
    expect(response.usage?.characters).toBe(6);
  }, 120_000);

  it("rejects an unknown qwen-audio-3.1-tts-flash model id with InvalidParameter", async () => {
    ctx = setupPolly("alibaba/qwen-audio-3-1-tts-flash-not-found");

    const provider = createAlibaba({
      apiKey: process.env.DASHSCOPE_API_KEY ?? "test-key",
    });

    const error = await provider.post.api.v1.services.audio.tts
      .speechSynthesizer({
        model: "qwen-audio-3.1-tts-flash-bogus",
        input: { text: "Hello.", voice: "longanhuan_v3.1" },
      })
      .then(
        () => undefined,
        (e: unknown) => e
      );

    expect(error).toBeInstanceOf(AlibabaError);
    const apiError = error as AlibabaError;
    expect(apiError.status).toBe(400);
    expect(apiError.code).toBe("InvalidParameter");
    expect(apiError.message).toContain("Model not exist");
  });

  it("rejects a bogus format for qwen-audio-4-tts before synthesizing", async () => {
    ctx = setupPolly("alibaba/qwen-audio-4-tts-bad-format");

    const provider = createAlibaba({
      apiKey: process.env.DASHSCOPE_API_KEY ?? "test-key",
    });

    const error = await provider.post.api.v1.services.audio.tts
      .speechSynthesizer({
        model: "qwen-audio-4-tts",
        input: {
          text: "Hello.",
          voice: "longanhuan_v4",
          format: "bogus" as AlibabaSpeechSynthesizerFormat,
        },
      })
      .then(
        () => undefined,
        (e: unknown) => e
      );

    expect(error).toBeInstanceOf(AlibabaError);
    const apiError = error as AlibabaError;
    expect(apiError.status).toBe(400);
    expect(apiError.code).toBe("InvalidParameter");
    expect(apiError.message).toContain("format is invalid");
  });

  it("synthesizes a short phrase with a qwen-audio-4-tts system voice and bills its characters", async () => {
    ctx = setupPolly("alibaba/qwen-audio-4-tts");

    const provider = createAlibaba({
      apiKey: process.env.DASHSCOPE_API_KEY ?? "test-key",
    });

    const response =
      await provider.post.api.v1.services.audio.tts.speechSynthesizer({
        model: "qwen-audio-4-tts",
        input: { text: "Hello from Apicity.", voice: "longanhuan_v4" },
      });

    expect(response.request_id).toBeTruthy();
    expect(response.output.finish_reason).toBe("stop");
    expect(response.output.audio?.url).toMatch(/^https?:\/\//);
    expect(response.usage?.characters).toBe(19);
  }, 120_000);
});
