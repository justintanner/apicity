import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  setupPolly,
  setupPollyByStoredBody,
  teardownPolly,
  type RawPollyMode,
} from "../harness";

// A committed recording whose entry is keyed to the stored form of its body,
// where a placeholder stands in place of the picture.
const RECORDING = "nunchux/gpt-image-2-image-edit";
const EDIT_URL = "https://api.nunchux.com/v2/openai/images/edits";
const PROMPT = "add a small red bow tie";
const MISS = "Recording for the following request is not found";

function edit(prompt: string, byte: number): Promise<Response> {
  const picture = Buffer.alloc(900, byte).toString("base64");
  return fetch(EDIT_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: "gpt-image-2",
      prompt,
      images: [{ image_url: `data:image/jpeg;base64,${picture}` }],
      size: "1024x1024",
      quality: "low",
      n: 1,
    }),
  });
}

describe("setupPollyByStoredBody", () => {
  beforeEach(() => {
    vi.stubEnv("POLLY_MODE", "replay");
    // Polly logs each miss with the whole request; keep it out of the run.
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it.each([0, 1])(
    "finds the recording for a picture whose every byte is %i",
    async (byte) => {
      const ctx = setupPollyByStoredBody(RECORDING);

      expect((await edit(PROMPT, byte)).status).toBe(200);
      await expect(teardownPolly(ctx)).resolves.toBeUndefined();
    }
  );

  it("finds nothing for another word in the prompt", async () => {
    const ctx = setupPollyByStoredBody(RECORDING);

    await expect(edit("add a small blue bow tie", 0)).rejects.toThrow(MISS);
    await expect(teardownPolly(ctx)).rejects.toThrow(`POST ${EDIT_URL}`);
  });

  it("leaves the exact lookup of every other test alone", async () => {
    const ctx = setupPolly(RECORDING);

    await expect(edit(PROMPT, 0)).rejects.toThrow(MISS);
    await expect(teardownPolly(ctx)).rejects.toThrow(`POST ${EDIT_URL}`);
  });

  // In these modes a request without a recording would go to the provider,
  // with a blank picture in it.
  it.each<RawPollyMode>(["record-missing", "record", "passthrough"])(
    "still only replays when POLLY_MODE is %s",
    async (mode) => {
      vi.stubEnv("POLLY_MODE", mode);
      const ctx = setupPollyByStoredBody(RECORDING);

      expect(ctx.mode).toBe("replay");
      expect(ctx.polly.config).toMatchObject({
        mode: "replay",
        recordIfMissing: false,
      });
      await teardownPolly(ctx);
    }
  );
});
