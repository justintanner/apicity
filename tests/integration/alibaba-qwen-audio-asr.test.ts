import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  AlibabaError,
  createAlibaba,
  type AlibabaQwenAudioAsrRequest,
} from "@apicity/alibaba";
import { AlibabaQwenAudioAsrResponseSchema } from "@apicity/alibaba/zod";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

const speech = readFileSync(
  fileURLToPath(new URL("../fixtures/dialog-16k-mono.wav", import.meta.url))
).toString("base64");

const request = (model: AlibabaQwenAudioAsrRequest["model"], data: string) =>
  ({
    model,
    input: {
      messages: [
        {
          role: "user",
          content: [{ type: "input_audio", input_audio: { data } }],
        },
      ],
    },
    parameters: { format: "wav" },
  }) satisfies AlibabaQwenAudioAsrRequest;

describe("alibaba Qwen-Audio-ASR speech recognition integration", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) {
      await teardownPolly(ctx);
      ctx = undefined;
    }
  });

  it("rejects an unknown model id with InvalidParameter before transcribing", async () => {
    ctx = setupPolly("alibaba/qwen-audio-4-asr-not-found");

    const provider = createAlibaba({
      apiKey: process.env.DASHSCOPE_API_KEY ?? "test-key",
    });

    const error = await provider.post.api.v1.services.aigc.multimodalGeneration
      .generation(
        request("qwen-audio-4-asr-bogus", "data:audio/wav;base64,UklGRg==")
      )
      .then(
        () => undefined,
        (e: unknown) => e
      );

    expect(error).toBeInstanceOf(AlibabaError);
    const apiError = error as AlibabaError;
    expect(apiError.status).toBe(404);
    expect(apiError.code).toBe("InvalidParameter");
    expect(apiError.message).toContain("Model not exist");
  });

  it("transcribes a short clip and returns the text and billed seconds at the top level", async () => {
    ctx = setupPolly("alibaba/qwen-audio-4-asr");

    const provider = createAlibaba({
      apiKey: process.env.DASHSCOPE_API_KEY ?? "test-key",
      timeout: 120_000,
    });

    const response =
      await provider.post.api.v1.services.aigc.multimodalGeneration.generation(
        request("qwen-audio-4-asr", `data:audio/wav;base64,${speech}`)
      );

    expect(response).not.toHaveProperty("output");
    expect(response.text.trim()).toBe(
      "Hello, welcome to the meeting. Today we will discuss the project timeline and deliverables."
    );
    expect(response.sentence?.words?.length).toBeGreaterThan(0);
    // The clip runs 5.95 s.
    expect(response.usage?.duration).toBe(6);
    expect(AlibabaQwenAudioAsrResponseSchema.strict().parse(response)).toEqual(
      response
    );
  }, 180_000);
});
