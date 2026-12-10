import { describe, it, expect, afterEach } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { createKie } from "@apicity/kie";
import { mintKieOmniOtp, TEST_PAYGATE_SECRET } from "../harness";

describe("kie audio endpoints integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("creates a Gemini Omni Audio voice preset", async () => {
    ctx = setupPolly("kie/audio/gemini-omni-audio-create");

    const provider = createKie({
      apiKey: process.env.KIE_API_KEY ?? "kie-test-key",
      paygate: { secret: TEST_PAYGATE_SECRET },
    });

    const request = {
      audio_id: "achernar" as const,
      name: "Apicity HAR Test Narrator",
      voice_description:
        "A calm, clear, friendly voice for a short API smoke test.",
      example_dialogue: "Hello from the Apicity Kie audio HAR test.",
    };

    const result = await provider.post.api.v1.omni.audio.create(
      request,
      mintKieOmniOtp("api.v1.omni.audio.create", request)
    );

    expect(result).toBeDefined();
    expect(result.code).toBe(200);
    expect(result.msg).toBe("success");
    expect(result.data?.audioId).toBeTruthy();
    expect(result.data?.kieAudioId).toBe(result.data?.audioId);
    expect(result.data?.name).toBeTruthy();
  });
});
