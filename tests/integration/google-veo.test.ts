import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it, expect, afterEach } from "vitest";
import {
  lastExchangeWasLive,
  recordingExists,
  setupPolly,
  teardownPolly,
  type PollyContext,
} from "../harness";
import {
  createGoogle,
  GoogleError,
  type GoogleLongRunningOperation,
} from "@apicity/google";
import { downloadUrlsInResult } from "../../packages/cli/src/output";
import { scaleTimeout } from "../time-scale";

const RECORDING_NOT_FOUND = "google/veo-fetch-operation-not-found";
const RECORDING_VEO_LITE = "google/veo-3-1-lite-t2v";
const DEFAULT_PROJECT = "apicity-youtube";
const LOCATION = "us-central1";
const MODEL = "veo-3.1-lite-generate-001";

function shouldUseLiveKey(ctx: PollyContext, recordingName: string): boolean {
  if (ctx.mode === "record" || ctx.mode === "passthrough") return true;
  if (ctx.mode === "record-missing") return !recordingExists(recordingName);
  return false;
}

function apiKeyForMode(ctx: PollyContext, recordingName: string): string {
  if (!shouldUseLiveKey(ctx, recordingName)) return "test-key";
  const key = process.env.GOOGLE_API_KEY ?? process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error("GOOGLE_API_KEY is required to record Google Veo HARs");
  }
  return key;
}

function projectForMode(ctx: PollyContext, recordingName: string): string {
  if (!shouldUseLiveKey(ctx, recordingName)) return DEFAULT_PROJECT;
  return process.env.GOOGLE_CLOUD_PROJECT ?? DEFAULT_PROJECT;
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

describe("google Veo via Vertex AI predictLongRunning + fetchPredictOperation", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) {
      await teardownPolly(ctx);
      ctx = undefined;
    }
  });

  it("returns 404 NOT_FOUND for a bogus operationName on fetchPredictOperation", async () => {
    ctx = setupPolly(RECORDING_NOT_FOUND);
    const project = projectForMode(ctx, RECORDING_NOT_FOUND);
    const google = createGoogle({
      apiKey: apiKeyForMode(ctx, RECORDING_NOT_FOUND),
      timeout: 30000,
    });

    let caught: unknown;
    try {
      await google.v1.projects.locations.publishers.google.models.fetchPredictOperation(
        project,
        LOCATION,
        MODEL,
        {
          operationName: `projects/${project}/locations/${LOCATION}/publishers/google/models/${MODEL}/operations/00000000-0000-0000-0000-000000000000`,
        }
      );
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(GoogleError);
    expect(caught).toMatchObject({ status: 404, code: "NOT_FOUND" });
  });

  it(
    "generates a 4s 720p silent video with veo-3.1-lite-generate-001 and saves the MP4",
    async () => {
      ctx = setupPolly(RECORDING_VEO_LITE);
      const project = projectForMode(ctx, RECORDING_VEO_LITE);
      const google = createGoogle({
        apiKey: apiKeyForMode(ctx, RECORDING_VEO_LITE),
        timeout: 120000,
      });

      const started =
        await google.v1.projects.locations.publishers.google.models.predictLongRunning(
          project,
          LOCATION,
          MODEL,
          {
            instances: [
              {
                prompt: "A red paper boat drifts slowly across a still pond.",
              },
            ],
            parameters: {
              aspectRatio: "16:9",
              durationSeconds: 4,
              resolution: "720p",
              generateAudio: false,
              sampleCount: 1,
            },
          }
        );

      expect(started.name).toMatch(
        /^projects\/[^/]+\/locations\/us-central1\/publishers\/google\/models\/veo-3\.1-lite-generate-001\/operations\/.+$/
      );

      let op: GoogleLongRunningOperation = started;
      const maxPolls = 60;
      for (let attempt = 0; attempt < maxPolls && !op.done; attempt++) {
        if (lastExchangeWasLive(RECORDING_VEO_LITE)) {
          await sleep(5000);
        }
        op =
          await google.v1.projects.locations.publishers.google.models.fetchPredictOperation(
            project,
            LOCATION,
            MODEL,
            { operationName: started.name }
          );
      }

      expect(op.done).toBe(true);
      expect(op.error).toBeUndefined();
      const video = op.response?.videos?.[0];
      expect(video?.mimeType).toBe("video/mp4");
      expect(typeof video?.bytesBase64Encoded).toBe("string");
      expect(video?.bytesBase64Encoded?.length ?? 0).toBeGreaterThan(10000);

      const mp4Bytes = Buffer.from(video!.bytesBase64Encoded!, "base64");
      expect(mp4Bytes.subarray(4, 8).toString("ascii")).toBe("ftyp");

      const outDir = mkdtempSync(join(tmpdir(), "apicity-veo-test-"));
      try {
        const persisted = (await downloadUrlsInResult(
          op,
          outDir,
          "google__v1.projects.locations.publishers.google.models.fetchPredictOperation"
        )) as {
          response: {
            videos: Array<{
              bytesBase64Encoded: string;
              bytesBase64Encoded_savedTo: string;
              bytesBase64Encoded_bytes: number;
              mimeType: string;
            }>;
          };
        };
        const saved = persisted.response.videos[0];
        expect(saved.bytesBase64Encoded).toBe(
          `<saved: ${mp4Bytes.byteLength} bytes>`
        );
        expect(saved.bytesBase64Encoded_bytes).toBe(mp4Bytes.byteLength);
        expect(saved.bytesBase64Encoded_savedTo).toMatch(/\.mp4$/);
        expect(existsSync(saved.bytesBase64Encoded_savedTo)).toBe(true);
        expect(
          readFileSync(saved.bytesBase64Encoded_savedTo).equals(mp4Bytes)
        ).toBe(true);
      } finally {
        rmSync(outDir, { recursive: true, force: true });
      }
    },
    scaleTimeout(300000)
  );
});
