import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createFlow2Api,
  Flow2ApiError,
  type Flow2ApiGenerateContentRequest,
  type Flow2ApiGenerateContentResponse,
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

// Generations are synchronous: an image took about a minute and an Omni edit
// about five in production, so a recording run waits up to 30 minutes.
const GENERATION_TIMEOUT_MS = 1_800_000;

// From `pnpm run gen:t2i-prompt -- --provider flow2api --model nano-banana-3
// --endpoint v1beta.models.generateContent --max-chars 800` (2026-12-21).
const T2I_PROMPT =
  "3D museum-grade visualization: Roman limestone aqueduct bridges a sandstone canyon. Left cliff: indigo glass plateau labeled v1beta, 1 POST amber glow. Right cliff: ivory marble plateau labeled v1, 1 GET teal glow. Bridge carries 2 luminous water channels (HAR recordings). Mid-span: 4 brass obelisks — types.ts 249L tallest, flow2api.ts 164L, zod.ts 133L, index.ts 36L stub. Canyon floor: gold free-stratum band labeled 1306. Background mesas: fal 361 (tallest spire), elevenlabs 293. 37 provider skyline fades to violet haze. Title bold: FLOW2API v0.33.13. Late-afternoon sun upper-left, long shadows. 35° elevated wide-angle from v1beta cliff.";

function fixtureBase64(name: string): string {
  return readFileSync(
    path.resolve(import.meta.dirname, "../fixtures", name)
  ).toString("base64");
}

function partsOf(response: Flow2ApiGenerateContentResponse) {
  expect(response.candidates).toHaveLength(1);
  const [candidate] = response.candidates;
  expect(candidate.content.role).toBe("model");
  expect(candidate.finishReason).toBe("STOP");
  return candidate.content.parts;
}

function expectImage(response: Flow2ApiGenerateContentResponse): void {
  const image = partsOf(response).find((part) =>
    part.inlineData?.mimeType.startsWith("image/")
  );
  expect(image?.inlineData?.data.length).toBeGreaterThan(1000);
}

function expectVideo(response: Flow2ApiGenerateContentResponse): void {
  const video = partsOf(response).find((part) =>
    part.fileData?.mimeType?.startsWith("video/")
  );
  expect(video?.fileData?.fileUri).toMatch(/^https?:\/\//);
}

describe("flow2api v1beta.models.generateContent integration", () => {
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

  async function generate(model: string, req: Flow2ApiGenerateContentRequest) {
    const flow2api = await connect();
    expect(
      flow2api.v1beta.models.generateContent.schema.safeParse(req).success
    ).toBe(true);
    return flow2api.v1beta.models.generateContent(model, req);
  }

  it(
    "generates a 1K 16:9 image with nano-banana-3",
    async () => {
      ctx = setupPollyWithPersistScrubber(
        "flow2api/generate-content-text-to-image",
        scrubFlow2ApiGeneration
      );
      const response = await generate("nano-banana-3", {
        contents: [{ role: "user", parts: [{ text: T2I_PROMPT }] }],
        generationConfig: {
          responseModalities: ["IMAGE"],
          imageConfig: { aspectRatio: "16:9", imageSize: "1K" },
        },
      });
      expectImage(response);
      expect(response.modelVersion).toBe(
        "gemini-3.1-flash-image-thinking-medium-landscape"
      );
    },
    GENERATION_TIMEOUT_MS
  );

  it(
    "edits an input image with nano-banana-3",
    async () => {
      ctx = setupPollyWithPersistScrubber(
        "flow2api/generate-content-image-edit",
        scrubFlow2ApiGeneration
      );
      const response = await generate("nano-banana-3", {
        contents: [
          {
            role: "user",
            parts: [
              {
                text: "Place this cat on a sunlit wooden windowsill beside a pot of basil. Keep the cat's fur pattern, pose and expression unchanged.",
              },
              {
                inlineData: {
                  mimeType: "image/jpeg",
                  data: fixtureBase64("legacy/2026-12/cat1.jpg"),
                },
              },
            ],
          },
        ],
        generationConfig: { responseModalities: ["IMAGE"] },
      });
      expectImage(response);
      // With no aspect ratio, the resolver follows the input image.
      expect(response.modelVersion).toBe(
        "gemini-3.1-flash-image-thinking-medium-landscape"
      );
    },
    GENERATION_TIMEOUT_MS
  );

  it(
    "generates a 3 s 16:9 text-to-video clip with omni-1.2-flash",
    async () => {
      ctx = setupPollyWithPersistScrubber(
        "flow2api/generate-content-text-to-video",
        scrubFlow2ApiGeneration
      );
      const response = await generate("omni-1.2-flash", {
        contents: [
          {
            role: "user",
            parts: [
              {
                text: "A paper lantern rises slowly over a calm lake at dusk while the camera tilts up to follow it.",
              },
            ],
          },
        ],
        generationConfig: {
          aspectRatio: "16:9",
          videoConfig: { durationSeconds: 3 },
        },
      });
      expectVideo(response);
      expect(response.modelVersion).toBe("omni-1.2-flash-3s-landscape");
    },
    GENERATION_TIMEOUT_MS
  );

  it(
    "edits a 3 s source clip with omni-1.2-flash",
    async () => {
      ctx = setupPollyWithPersistScrubber(
        "flow2api/generate-content-video-edit",
        scrubFlow2ApiGeneration
      );
      const response = await generate("omni-1.2-flash", {
        contents: [
          {
            role: "user",
            parts: [
              {
                text: "Make snow fall gently around the cat. Keep the cat, its motion and the camera unchanged.",
              },
              {
                inlineData: {
                  mimeType: "video/mp4",
                  data: fixtureBase64("cat1-kling-o3-3s.mp4"),
                },
              },
            ],
          },
        ],
      });
      expectVideo(response);
      // The resolver names its 8 s default when no duration is sent; the
      // edit itself keeps the source clip's length.
      expect(response.modelVersion).toBe("omni-1.2-flash-8s-landscape");
    },
    GENERATION_TIMEOUT_MS
  );

  it("rejects an empty prompt with a Gemini-style 400", async () => {
    ctx = setupPollyWithPersistScrubber(
      "flow2api/generate-content-empty-prompt",
      scrubFlow2ApiGeneration
    );
    const flow2api = await connect();
    const error = await flow2api.v1beta.models
      .generateContent("nano-banana-3", {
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
