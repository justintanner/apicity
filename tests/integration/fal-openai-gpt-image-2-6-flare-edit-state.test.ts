import { afterEach, describe, expect, it } from "vitest";
import {
  createFal,
  type FalOpenaiGptImage2p6FlareEditRequest,
} from "@apicity/fal";
import {
  setupPollyWithPersistScrubber,
  teardownPolly,
  type PersistedHarRecording,
  type PollyContext,
} from "../harness";
import { photoUrl, scenePhotoPrompt } from "../street-scene-helpers";

// State can be tens of megabytes. Replay checks the first turn only, so
// keep the length of an oversized state without storing its opaque payload.
function shortenEditState({ response }: PersistedHarRecording): void {
  if (!response) return;
  const { content } = response;
  if (!content?.text || !content.mimeType?.includes("json")) return;
  const body = JSON.parse(content.text) as Record<string, unknown>;
  const state = body.encrypted_edit_state;
  if (typeof state === "string" && state.length > 100_000) {
    body.encrypted_edit_state = `[truncated edit state of ${state.length} characters]`;
    content.text = JSON.stringify(body);
    content.size = Buffer.byteLength(content.text);
    response.bodySize = content.size;
  }
}

describe("fal GPT Image 2.6 Flare edit state", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("requests the state for a later edit of the street photo", async () => {
    ctx = setupPollyWithPersistScrubber(
      "fal/openai-gpt-image-2-6-flare-edit-state",
      shortenEditState
    );
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 900_000,
    });
    const edit = fal.run.openai.gptImage2p6.flare.edit;
    const street = "soiWires";
    const request: FalOpenaiGptImage2p6FlareEditRequest = {
      prompt: scenePhotoPrompt(street),
      image_urls: [photoUrl("danang"), photoUrl(street)],
      quality: "low",
      reasoning_effort: "low",
      num_images: 1,
      return_edit_state: true,
    };
    expect(edit.schema.safeParse(request).success).toBe(true);
    const result = await edit(request);
    expect(result.images).toHaveLength(1);
    expect(result.images[0].url).toMatch(/^https?:\/\//);
    expect(result.encrypted_edit_state).toBeTypeOf("string");
    expect(result.encrypted_edit_state?.length).toBeGreaterThan(0);
  }, 900_000);
});
