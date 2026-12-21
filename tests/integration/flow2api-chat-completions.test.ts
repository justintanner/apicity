import { afterEach, describe, expect, it } from "vitest";
import { createFlow2Api, Flow2ApiError } from "@apicity/flow2api";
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

// The non-streaming reply comes when the image is done; images took 30 to
// 45 s on generateContent, so a recording run waits up to 30 minutes.
const GENERATION_TIMEOUT_MS = 1_800_000;

// From `pnpm run gen:t2i-prompt -- --provider flow2api --model nano-banana-3
// --endpoint v1.chat.completions --max-chars 800` (2026-12-21).
const T2I_PROMPT =
  'Museum-grade 3D isometric diorama, 45° azimuth 35° elevation. Beveled glass plinth holds 5 ascending polished-concrete terraces: types.ts (459L, tallest), flow2api.ts (342L), zod.ts (233L), sse.ts (101L), index.ts (54L, ground). Atop types.ts mesa: 2 amber-resin slabs (metered) and 4 jade-glass slabs (free). Index.ts platform: 13 burnished-gold cassette tiles in 3×4+1 grid. Terrace risers show amber strip (v1beta, 4 endpoints) above cool-white strip (v1, 3 endpoints). Background: silhouetted 37-provider skyline, fal tower tallest. Title bold: "FLOW2API v0.33.13". Legend: "5 modules·7 endpoints·13 HAR". Museum spotlight upper-left, crisp shadow steps, cool blue-grey atmospheric haze.';

describe("flow2api v1.chat.completions integration", () => {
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
    "generates a 1K 16:9 image with nano-banana-3 as a markdown link",
    async () => {
      ctx = setupPollyWithPersistScrubber(
        "flow2api/chat-completions-text-to-image",
        scrubFlow2ApiGeneration
      );
      const flow2api = await connect();
      const req = {
        model: "nano-banana-3",
        messages: [{ role: "user", content: T2I_PROMPT }],
        generationConfig: {
          imageConfig: {
            aspectRatio: "16:9" as const,
            imageSize: "1K" as const,
          },
        },
      };
      expect(flow2api.v1.chat.completions.schema.safeParse(req).success).toBe(
        true
      );

      const completion = await flow2api.v1.chat.completions(req);

      expect(completion.object).toBe("chat.completion");
      expect(completion.id).toMatch(/^chatcmpl-\d+$/);
      expect(completion.model).toBe("flow2api");
      expect(completion.choices).toHaveLength(1);
      const [choice] = completion.choices;
      expect(choice.finish_reason).toBe("stop");
      expect(choice.message.role).toBe("assistant");
      // A Cloud CDN signed link to the Flow media; the recording keeps
      // Expires and KeyName, and the persist scrubber drops the Signature.
      expect(choice.message.content).toMatch(
        /^!\[Generated Image\]\(https:\/\/flow-content\.google\/image\/[0-9a-f-]{36}\?Expires=\d+&KeyName=[\w-]+(?:&Signature=[\w=-]+)?\)$/
      );
    },
    GENERATION_TIMEOUT_MS
  );

  it("rejects an empty prompt with a FastAPI 400", async () => {
    ctx = setupPollyWithPersistScrubber(
      "flow2api/chat-completions-empty-prompt",
      scrubFlow2ApiGeneration
    );
    const flow2api = await connect();
    const error = await flow2api.v1.chat
      .completions({
        model: "nano-banana-3",
        messages: [{ role: "user", content: "" }],
      })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(Flow2ApiError);
    expect(error).toMatchObject({
      status: 400,
      body: { detail: "Prompt cannot be empty" },
      message: "Flow2API error 400: Prompt cannot be empty",
    });
  });
});
