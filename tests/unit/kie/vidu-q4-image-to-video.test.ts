import { describe, expect, it } from "vitest";
import { createKie } from "@apicity/kie";
import { ViduQ4ImageToVideoRequestSchema as schema } from "@apicity/kie/zod";
import { computeEstimate } from "../../../packages/provider/cost/src/compute";
import { mintKieCreateTaskOtp, TEST_PAYGATE_SECRET } from "../../harness";

const model = "vidu-q4/image-to-video" as const;
const input = { image_url: "https://example.com/cat.jpg" };
const estimate = (extra: Record<string, unknown> = {}) =>
  computeEstimate({
    provider: "kie",
    payload: { model, input: { ...input, ...extra } },
  });

describe("Vidu Q4 image-to-video", () => {
  it("requires the image", () =>
    expect(schema.safeParse({ model, input: {} }).success).toBe(false));
  it("uses documented defaults", () => {
    expect(estimate().usd).toBeCloseTo(0.38, 10);
    expect(estimate({ duration: 3 }).usd).toBeCloseTo(0.228, 10);
    expect(estimate({ resolution: "540p" }).usd).toBeCloseTo(0.18, 10);
  });
  it("rejects invalid input before transport", async () => {
    let calls = 0;
    const provider = createKie({
      apiKey: "test-key",
      paygate: { secret: TEST_PAYGATE_SECRET },
      fetch: async () => {
        calls++;
        throw new Error("Transport must not run");
      },
    });
    const request = { model, input: { ...input, duration: 2 } };
    await expect(
      provider.post.api.v1.jobs.createTask(
        request,
        mintKieCreateTaskOtp(request)
      )
    ).rejects.toMatchObject({ name: "KieError", status: 400 });
    expect(calls).toBe(0);
  });
});
