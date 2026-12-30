import { afterEach, describe, expect, it } from "vitest";
import { createFal, FalError, type FalGoogleLyria4Request } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

const PROMPT = "Calm solo piano. Instrumental only, no vocals.";

describe("fal Google Lyria 4", () => {
  let ctx: PollyContext | undefined;
  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  // "ogg" is not a documented output_format, so fal refuses the body before it
  // generates (x-fal-billable-units: 0).
  it("surfaces fal's 422 for an output format outside the enum", async () => {
    ctx = setupPolly("fal/google-lyria-4-invalid-output-format");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    const payload = { prompt: PROMPT, output_format: "ogg" };
    const { lyria4 } = provider.run.google;
    expect(lyria4.schema.safeParse(payload).success).toBe(false);
    const err = await lyria4(
      payload as unknown as FalGoogleLyria4Request
    ).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(FalError);
    expect((err as FalError).status).toBe(422);
    expect((err as FalError).body).toMatchObject({
      detail: [{ loc: ["body", "output_format"], type: "literal_error" }],
    });
  });

  // Minimal recording: a short instrumental prompt and no optional field, at
  // the flat price per track.
  it("generates an instrumental track from a minimal prompt", async () => {
    ctx = setupPolly("fal/google-lyria-4");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 1800000,
    });
    const payload = { prompt: PROMPT } satisfies FalGoogleLyria4Request;
    const { lyria4 } = provider.run.google;
    expect(lyria4.schema.safeParse(payload).success).toBe(true);
    const result = await lyria4(payload);
    expect(result.audio.url).toMatch(/^https:\/\//);
  }, 1800000);
});
