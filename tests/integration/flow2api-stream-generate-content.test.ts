import { afterEach, describe, expect, it } from "vitest";
import {
  createFlow2Api,
  Flow2ApiError,
  type Flow2ApiStreamGenerateContentChunk,
} from "@apicity/flow2api";
import {
  setupPollyWithPersistScrubber,
  teardownPolly,
  type PollyContext,
} from "../harness";
import {
  openFlow2ApiForwarder,
  scrubFlow2ApiGeneration,
  type Flow2ApiForwarder,
} from "../flow2api-helpers";

// The stream's headers arrive at once; the image itself took 30 to 45 s on
// generateContent, so a recording run waits up to 30 minutes for the end.
const GENERATION_TIMEOUT_MS = 1_800_000;

// From `pnpm run gen:t2i-prompt -- --provider flow2api --model nano-banana-3
// --endpoint v1beta.models.streamGenerateContent --max-chars 800` (2026-12-21).
const T2I_PROMPT =
  "Museum-quality isometric 3/4 front-left 3D geological cross-section diorama, 30° down-tilt, 5° Dutch tilt. Five strata bottom-to-top: jet-black bedrock 'types.ts 291L', dark granite 'flow2api.ts 261L', ochre sandstone 'zod.ts 133L', ash shale 'sse.ts 101L', pale clay cap 'index.ts 39L'. Surface: 2 molten-amber POST volcanic vents labeled v1beta, 1 aquamarine GET artesian spring labeled v1. Seven translucent amber HAR fossil nodules embedded in sandstone and shale strata. Block floats above desaturated slate-blue monorepo plain; 36 ghost provider columns recede into fog, fal column towering 361 units vs flow2api outcrop 3 units. Bold white labels per stratum. Single warm-key raking spotlight, diffuse studio fill. Title: FLOW2API · 5 FILES · 3 ENDPOINTS · 7 HARs";

describe("flow2api v1beta.models.streamGenerateContent integration", () => {
  let ctx: PollyContext;
  let forwarder: Flow2ApiForwarder | undefined;
  afterEach(async () => {
    await teardownPolly(ctx);
    await forwarder?.close();
    forwarder = undefined;
  });

  // Call after the test's setupPollyWithPersistScrubber.
  async function connect() {
    forwarder = await openFlow2ApiForwarder(ctx);
    return createFlow2Api({
      apiKey: process.env.FLOW2API_API_KEY ?? "flow2api-test-key",
    });
  }

  it(
    "streams progress text, then a 1K 16:9 image, with nano-banana-3",
    async () => {
      ctx = setupPollyWithPersistScrubber(
        "flow2api/stream-generate-content-text-to-image",
        scrubFlow2ApiGeneration
      );
      const flow2api = await connect();
      const req = {
        contents: [{ role: "user" as const, parts: [{ text: T2I_PROMPT }] }],
        generationConfig: {
          responseModalities: ["IMAGE"],
          imageConfig: {
            aspectRatio: "16:9" as const,
            imageSize: "1K" as const,
          },
        },
      };
      expect(
        flow2api.v1beta.models.streamGenerateContent.schema.safeParse(req)
          .success
      ).toBe(true);

      const chunks: Flow2ApiStreamGenerateContentChunk[] = [];
      for await (const chunk of await flow2api.v1beta.models.streamGenerateContent(
        "nano-banana-3",
        req
      )) {
        chunks.push(chunk);
      }

      // Four progress lines (in Chinese whatever Accept-Language says), then
      // the image with finishReason.
      expect(chunks).toHaveLength(5);
      for (const chunk of chunks) {
        expect(chunk.modelVersion).toBe(
          "gemini-3.1-flash-image-thinking-medium-landscape"
        );
        expect(chunk.candidates).toHaveLength(1);
      }
      for (const chunk of chunks.slice(0, -1)) {
        const [candidate] = chunk.candidates;
        expect(candidate.finishReason).toBeUndefined();
        expect(candidate.content?.parts).toEqual([
          { text: expect.any(String) },
        ]);
      }
      const [last] = chunks[chunks.length - 1].candidates;
      expect(last.finishReason).toBe("STOP");
      expect(last.content?.parts).toHaveLength(1);
      const [image] = last.content?.parts ?? [];
      expect(image.inlineData?.mimeType).toBe("image/jpeg");
      expect(image.inlineData?.data.length).toBeGreaterThan(1000);
    },
    GENERATION_TIMEOUT_MS
  );

  it("rejects an empty prompt with a JSON 400 before streaming", async () => {
    ctx = setupPollyWithPersistScrubber(
      "flow2api/stream-generate-content-empty-prompt",
      scrubFlow2ApiGeneration
    );
    const flow2api = await connect();
    const error = await flow2api.v1beta.models
      .streamGenerateContent("nano-banana-3", {
        contents: [{ role: "user", parts: [{ text: "" }] }],
      })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(Flow2ApiError);
    expect(error).toMatchObject({
      status: 400,
      body: {
        error: {
          code: 400,
          message: "Prompt cannot be empty",
          status: "INVALID_ARGUMENT",
        },
      },
      message: "Flow2API error 400: Prompt cannot be empty",
    });
  });
});
