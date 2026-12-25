import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect, afterEach } from "vitest";
import {
  setupPolly,
  setupPollyForFileUploads,
  teardownPolly,
  getPollyMode,
  mintKieCreateTaskOtp,
  TEST_PAYGATE_SECRET,
  type PollyContext,
} from "../harness";
import { createKie, type MediaGenerationRequest } from "@apicity/kie";
import { LongcatAvatar16TaskResultJsonSchema } from "@apicity/kie/zod";

/**
 * Deterministically slice a canonical 44-byte-header 16-bit mono 16 kHz PCM
 * WAV to an exact duration in seconds without adding a new binary fixture.
 */
function slicePcmWavSeconds(wav: Buffer, durationSeconds: number): Buffer {
  const sampleRate = wav.readUInt32LE(24);
  const blockAlign = wav.readUInt16LE(32);
  const dataOffset = 44;
  const dataBytes = Math.round(sampleRate * durationSeconds) * blockAlign;
  const out = Buffer.alloc(dataOffset + dataBytes);
  wav.copy(out, 0, 0, dataOffset);
  wav.copy(out, dataOffset, dataOffset, dataOffset + dataBytes);
  out.writeUInt32LE(36 + dataBytes, 4);
  out.writeUInt32LE(dataBytes, 40);
  return out;
}

// Contract: https://docs.kie.ai/market/longcat/avatar-1-6.md (read 2026-12-20;
// matches GET /api/v1/models/longcat/avatar-1-6/schema). LongCat Avatar 1.6
// bills 6 credits ($0.03)/s at 480p and 12 credits ($0.06)/s at 720p on the
// actual output video length (follows the driving audio, 1-180 s, to 0.01 s).
describe("kie longcat/avatar-1-6 integration", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  it("should reject an unknown LongCat model id with 422 (free)", async () => {
    ctx = setupPolly("kie/longcat-avatar-1-6-model-not-found");

    const provider = createKie({
      paygate: { secret: TEST_PAYGATE_SECRET },
      apiKey: process.env.KIE_API_KEY ?? "test-key",
    });

    // An unlisted id has no CREATE_TASK_GUARDS entry, so it reaches KIE, which
    // refuses it with 422 at no charge.
    const request = {
      model: "longcat/avatar-1-6-bogus",
      input: {
        image_url: "https://example.com/portrait.jpg",
        audio_url: "https://example.com/speech.wav",
        resolution: "480p",
      },
    } as unknown as MediaGenerationRequest;
    const task = await provider.post.api.v1.jobs.createTask(
      request,
      mintKieCreateTaskOtp(request)
    );

    expect(task.code).toBe(422);
    expect(task.msg).toMatch(/not supported/i);
    expect(task.data?.taskId).toBeFalsy();
  });

  it(
    "uploads a portrait and 1 s speech clip, creates a 480p task and polls to a successful video",
    { timeout: 1_500_000 },
    async () => {
      ctx = setupPollyForFileUploads("kie/longcat-avatar-1-6");

      const provider = createKie({
        paygate: { secret: TEST_PAYGATE_SECRET },
        apiKey: process.env.KIE_API_KEY ?? "test-key",
      });
      const image = await provider.post.api.fileStreamUpload({
        file: new Blob(
          [
            readFileSync(
              resolve(__dirname, "../fixtures/legacy/2026-12/man.jpg")
            ),
          ],
          { type: "image/jpeg" }
        ),
        filename: "man.jpg",
        uploadPath: "images/test-uploads",
      });
      const speechOneSecond = slicePcmWavSeconds(
        readFileSync(resolve(__dirname, "../fixtures/dialog-16k-mono.wav")),
        1
      );
      const audio = await provider.post.api.fileStreamUpload({
        file: new Blob([new Uint8Array(speechOneSecond)], {
          type: "audio/wav",
        }),
        filename: "dialog-1s.wav",
        uploadPath: "audio/test-uploads",
      });
      expect(image.data?.downloadUrl).toBeTruthy();
      expect(audio.data?.downloadUrl).toBeTruthy();

      // Cheapest call: 480p, 1.00 s audio, no optional prompt/seed/nsfw_checker.
      const request = {
        model: "longcat/avatar-1-6",
        input: {
          image_url: image.data!.downloadUrl,
          audio_url: audio.data!.downloadUrl,
          resolution: "480p",
        },
      } satisfies MediaGenerationRequest;

      const task = await provider.post.api.v1.jobs.createTask(
        request,
        mintKieCreateTaskOtp(request)
      );

      expect(task.code).toBe(200);
      expect(task.data?.taskId).toBeTruthy();

      const taskId = task.data!.taskId!;
      const pollDelay = getPollyMode() === "replay" ? 0 : 5_000;
      let state = "waiting";
      let resultJson: string | undefined;
      let model: string | undefined;
      let creditsConsumed: number | undefined;

      for (let i = 0; i < 240; i++) {
        const info = await provider.get.api.v1.jobs.recordInfo(taskId);
        state = info.data?.state ?? "waiting";
        if (state === "success" || state === "fail") {
          expect(info.data?.taskId).toBe(taskId);
          model = info.data?.model;
          resultJson = info.data?.resultJson;
          creditsConsumed = (
            info.data as { creditsConsumed?: number } | undefined
          )?.creditsConsumed;
          break;
        }
        if (pollDelay)
          await new Promise((resolve) => setTimeout(resolve, pollDelay));
      }

      expect(state).toBe("success");
      expect(model).toBe("longcat/avatar-1-6");
      const result = LongcatAvatar16TaskResultJsonSchema.parse(
        JSON.parse(resultJson!)
      );
      expect(result.resultUrls[0]).toMatch(/^https?:\/\//);
      // 1.00 s at 480p: 6 credits ($0.03), charged on completion.
      expect(creditsConsumed).toBeCloseTo(6, 5);
    }
  );
});
