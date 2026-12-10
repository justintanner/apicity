import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  setupPollyForFileUploads,
  teardownPolly,
  type PollyContext,
} from "../harness";
import { createFireworks, FireworksError } from "@apicity/fireworks";

describe("fireworks audio batch integration", () => {
  let ctx: PollyContext;

  describe("batch transcription submit with invalid endpoint", () => {
    beforeEach(() => {
      ctx = setupPollyForFileUploads("fireworks/audio-batch-transcription");
    });

    afterEach(async () => {
      await teardownPolly(ctx);
    });

    it("should reject submission with unknown endpoint_id", async () => {
      const provider = createFireworks({
        apiKey: process.env.FIREWORKS_API_KEY ?? "fw-test-key",
      });

      const audioBlob = new Blob([new Uint8Array(1024).fill(0)], {
        type: "audio/mp3",
      });

      await expect(
        provider.inference.v1.audio.batch.transcriptions({
          file: audioBlob,
          endpoint_id: "ep-test-123",
          model: "whisper-v3",
          language: "en",
          response_format: "json",
        })
      ).rejects.toMatchObject({
        name: "FireworksError",
        status: 400,
      });
    });
  });

  describe("batch translation submit with invalid endpoint", () => {
    beforeEach(() => {
      ctx = setupPollyForFileUploads("fireworks/audio-batch-translation");
    });

    afterEach(async () => {
      await teardownPolly(ctx);
    });

    it("should reject submission with unknown endpoint_id", async () => {
      const provider = createFireworks({
        apiKey: process.env.FIREWORKS_API_KEY ?? "fw-test-key",
      });

      const audioBlob = new Blob([new Uint8Array(1024).fill(0)], {
        type: "audio/mp3",
      });

      const err = await provider.inference.v1.audio.batch
        .translations({
          file: audioBlob,
          endpoint_id: "ep-test-123",
          model: "whisper-v3",
          language: "en",
          response_format: "json",
        })
        .catch((e: unknown) => e);

      expect(err).toBeInstanceOf(FireworksError);
      expect((err as FireworksError).status).toBe(400);
    });
  });
});
