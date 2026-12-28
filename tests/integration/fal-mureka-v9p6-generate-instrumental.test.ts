import { afterEach, describe, expect, it } from "vitest";
import {
  createFal,
  FalError,
  type FalMurekaV9p6GenerateInstrumentalRequest,
} from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

const PROMPT = "Calm lo-fi hip hop beat with soft piano";

describe("fal Mureka V9.6 instrumental generation", () => {
  let ctx: PollyContext | undefined;
  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  // "ogg" is not a documented output_format, so fal refuses the body before it
  // generates (x-fal-billable-units: 0).
  it("surfaces fal's 422 for an output format outside the enum", async () => {
    ctx = setupPolly(
      "fal/mureka-v9p6-generate-instrumental-invalid-output-format"
    );
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    const payload = { prompt: PROMPT, output_format: "ogg" };
    const { instrumental } = provider.run.mureka.v9p6.generate;
    expect(instrumental.schema.safeParse(payload).success).toBe(false);
    const err = await instrumental(
      payload as unknown as FalMurekaV9p6GenerateInstrumentalRequest
    ).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(FalError);
    expect((err as FalError).status).toBe(422);
    expect((err as FalError).body).toMatchObject({
      detail: [{ loc: ["body", "output_format"], type: "literal_error" }],
    });
  });

  // Minimal recording: one track from a prompt, at the flat price per track.
  it("generates an instrumental and returns a reusable song id", async () => {
    ctx = setupPolly("fal/mureka-v9p6-generate-instrumental");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 1800000,
    });
    const payload = {
      prompt: PROMPT,
      num_outputs: 1,
      output_format: "mp3",
    } satisfies FalMurekaV9p6GenerateInstrumentalRequest;
    const { instrumental } = provider.run.mureka.v9p6.generate;
    expect(instrumental.schema.safeParse(payload).success).toBe(true);
    const result = await instrumental(payload);
    expect(result.audio.url).toMatch(/^https:\/\//);
    expect(result.song_id).toEqual(expect.stringMatching(/.+/));
    expect(result.songs).toHaveLength(1);
    expect(result.songs?.[0].audio.url).toBe(result.audio.url);
  }, 1800000);
});
