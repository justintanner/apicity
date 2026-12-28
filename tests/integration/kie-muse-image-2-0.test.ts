import { afterEach, describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import {
  createKie,
  type KieTaskInfoData,
  type MediaGenerationRequest,
  type MuseImage20Request,
} from "@apicity/kie";
import {
  getPollyMode,
  lastExchangeWasLive,
  mintKieCreateTaskOtp,
  setupPolly,
  teardownPolly,
  TEST_PAYGATE_SECRET,
  type PollyContext,
} from "../harness";

// https://docs.kie.ai/market/muse/image-2-0 (2026-12-28).
// gen:t2i-prompt --provider kie --model muse/image-2-0 --format 9:16
// KIE defaults to 1K for this frame. One output costs 1 credit ($0.005).
const request = {
  model: "muse/image-2-0",
  input: {
    prompt:
      "A vertical 9:16 typographic technical sales poster on a #07190f near-black green ground, all content kept between 13% and 79% from the top of the frame. At 14% from top, the wordmark 'apicity' centred in small #72e7aa mint lowercase monospace lettering, spaced wide. Occupying the upper-middle third of the frame, a precise 3D architectural cutaway of a rectangular software module rendered in isometric perspective: the translucent dark shell is sliced open to reveal a compact internal grid of unlabelled endpoint slots arranged in tight rows — active slots glow solid #72e7aa mint, idle slots show hollow #63c7d8 cyan outlines, the outer face of the shell has a shallow engraved surface texture, ambient occlusion deepens the near-black cavity, cool rim light in #63c7d8 traces the cut edges. Below the cutaway at roughly 58% from top, a single headline in large bold lowercase monospace, #72e7aa mint: 'Kie wired. 81 endpoints ready.' Three proof lines stacked beneath in smaller #c6f2d8 pale mint lowercase monospace: 'POST 57, GET 24' then '198 recorded HAR tests' then '@apicity/kie v0.34.4'. At 76% from top, a rounded pill shape in #72e7aa mint containing the command in #07190f near-black lowercase monospace: 'apicity commands --provider kie'. No people, no faces, no logos, no QR code, no web address. Designed advertisement quality, not clip art.",
    aspect_ratio: "9:16",
  },
} satisfies MuseImage20Request;

function client() {
  return createKie({
    paygate: { secret: TEST_PAYGATE_SECRET },
    apiKey: process.env.KIE_API_KEY ?? "test-key",
  });
}

describe("kie muse/image-2-0 integration", () => {
  let ctx: PollyContext | undefined;
  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  it("rejects an unknown Muse Image id with 422 (free)", async () => {
    ctx = setupPolly("kie/muse-image-2-0-model-not-found");
    // KIE handles unlisted model ids, which have no local guard.
    const bogus = {
      ...request,
      model: "muse/image-2-0-bogus",
    } as unknown as MediaGenerationRequest;
    const task = await client().post.api.v1.jobs.createTask(
      bogus,
      mintKieCreateTaskOtp(bogus)
    );
    expect(task.code).toBe(422);
    expect(task.msg).toMatch(/not supported/i);
    expect(task.data?.taskId).toBeFalsy();
  });

  it(
    "generates one vertical image and bills one credit",
    { timeout: 950_000 },
    async () => {
      const recording = "kie/muse-image-2-0";
      ctx = setupPolly(recording);
      const provider = client();
      const task = await provider.post.api.v1.jobs.createTask(
        request,
        mintKieCreateTaskOtp(request)
      );
      expect(task.code).toBe(200);
      expect(task.data?.taskId).toBeTruthy();
      const taskId = task.data!.taskId!;
      let result: KieTaskInfoData | undefined;
      for (let i = 0; i < 90; i++) {
        const info = await provider.get.api.v1.jobs.recordInfo(taskId);
        result = info.data;
        if (result?.state === "success" || result?.state === "fail") break;
        if (getPollyMode() !== "replay" && lastExchangeWasLive(recording))
          await new Promise((resolve) => setTimeout(resolve, 10_000));
      }
      expect(result).toMatchObject({
        taskId,
        model: request.model,
        state: "success",
        creditsConsumed: 1,
      });
      const parsed = JSON.parse(result!.resultJson!) as {
        resultUrls: string[];
      };
      expect(parsed.resultUrls).toEqual([expect.stringMatching(/^https:\/\//)]);
      const estimate = computeEstimate({ provider: "kie", payload: request });
      expect(estimate.warnings).toEqual([]);
      expect(estimate.usd).toBe(0.005);
    }
  );
});
