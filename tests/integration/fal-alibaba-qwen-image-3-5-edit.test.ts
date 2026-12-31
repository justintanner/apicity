import { afterEach, describe, expect, it } from "vitest";
import {
  createFal,
  FalError,
  type FalAlibabaQwenImage3p5EditRequest,
} from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { photoUrl, scenePhotoPrompt } from "../street-scene-helpers";

// One 3:4 portrait (768x1024 = 786,432 px <= 2,250,000 px 1K tier):
// $0.008 x 2 input images + $0.012 x 1 output image = $0.028 (7 units).
const PAYLOAD = {
  prompt: scenePhotoPrompt("floodAlley", {
    person: "image 1",
    street: "image 2",
  }),
  image_urls: [photoUrl("danang"), photoUrl("floodAlley")],
  image_size: "portrait_4_3",
} satisfies FalAlibabaQwenImage3p5EditRequest;

describe("fal Alibaba Qwen Image 3.5 edit", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  // The queue keys status on the app id (alibaba/qwen-image-3.5), and a
  // request id it never issued is a 404 (free).
  it("reads a queue request that does not exist without a paid call", async () => {
    ctx = setupPolly("fal/alibaba-qwen-image-3-5-edit-status-not-found");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    const err = await provider.v1.queue
      .status({
        endpoint_id: "alibaba/qwen-image-3.5",
        request_id: "00000000-0000-4000-8000-000000000001",
      })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(FalError);
    expect((err as FalError).status).toBe(404);
    expect((err as FalError).body).toEqual({ status: "NOT_FOUND" });
  });

  // "bmp" is not a documented output_format, so fal refuses the body before it
  // generates (x-fal-billable-units: 0, free).
  it("surfaces fal's 422 for an output format outside the enum", async () => {
    ctx = setupPolly("fal/alibaba-qwen-image-3-5-edit-invalid-output-format");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    const payload = { ...PAYLOAD, output_format: "bmp" };
    const { edit } = provider.run.alibaba.qwenImage3p5;
    expect(edit.schema.safeParse(payload).success).toBe(false);
    const err = await edit(
      payload as unknown as FalAlibabaQwenImage3p5EditRequest
    ).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(FalError);
    expect((err as FalError).status).toBe(422);
    expect((err as FalError).body).toMatchObject({
      detail: [{ loc: ["body", "output_format"], type: "literal_error" }],
    });
  });

  // Minimal 1K street-scene edit with two reference images (danang +
  // floodAlley) at portrait_4_3 (768x1024).
  it("edits the man from danang.jpg into the flooded alley with Qwen Image 3.5", async () => {
    ctx = setupPolly("fal/alibaba-qwen-image-3-5-edit");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 900_000,
    });
    const { edit } = provider.run.alibaba.qwenImage3p5;
    expect(edit.schema.safeParse(PAYLOAD).success).toBe(true);
    const result = await edit(PAYLOAD);
    expect(result.images).toHaveLength(1);
    expect(result.images[0].url).toMatch(/^https:\/\//);
  }, 900_000);
});
