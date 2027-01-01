import { afterEach, describe, expect, it } from "vitest";
import {
  createFal,
  FalError,
  type FalAlibabaQwenImage3p5TextToImageRequest,
} from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

// Generated 2026-12-31 with pnpm run gen:t2i-prompt -- --provider fal
// --model alibaba/qwen-image-3.5/text-to-image --endpoint
// alibaba.qwenImage3p5.textToImage --format 9:16 --max-chars 1400.
// Edited slightly so the 13 category rows use decorative horizontal bars
// with no unscripted text (staying at five pieces of in-image copy).
const VERTICAL_PROMPT =
  "A vertical 9:16 typographic technical sales poster on a #07190f near-black green ground, all content kept between 13% and 79% from the top. At 14% from top, the wordmark 'apicity' centred in small #72e7aa mint monospace, weight regular, tracking wide. At 23% from top, a two-line centred headline in bold monospace: 'fal covers every' on the first line, 'leaderboard category' on the second, colour #72e7aa mint, each line roughly 72% of frame width. Behind the list, the numeral '13' rendered enormous at 80% frame width, centred at 52% from top, colour #72e7aa at 8% opacity, monospace, acting as a watermark digit—no other background element. From 37% to 68% from top, a left-aligned column of 13 horizontal rows, each row a small filled #63c7d8 cyan square glyph followed by a pale-mint #c6f2d8 decorative horizontal rule bar with no written text; the rows are evenly spaced, left margin 14% from frame edge, sharp-edged, no rounded corners, no gradients. At 74% from top, a centred dark panel (#0d2418) spanning 80% frame width and 7% frame height with the command 'apicity frontier t2i' set in #63c7d8 cyan monospace, weight medium, inside it. No photography, no people, no faces, no third-party logos, no QR codes, no web addresses. Flat design, zero gradients, zero drop shadows, zero clip art.";

// One 9:16 portrait (576x1024 = 589,824 px <= 2,250,000 px 1K tier):
// $0.012 x 1 output image (3 units x $0.004).
const PAYLOAD = {
  prompt: VERTICAL_PROMPT,
  image_size: "portrait_16_9",
} satisfies FalAlibabaQwenImage3p5TextToImageRequest;

describe("fal Alibaba Qwen Image 3.5 text-to-image", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  // The queue keys status on the app id (alibaba/qwen-image-3.5), and a
  // request id it never issued is a 404 (free).
  it("reads a queue request that does not exist without a paid call", async () => {
    ctx = setupPolly(
      "fal/alibaba-qwen-image-3-5-text-to-image-status-not-found"
    );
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
    ctx = setupPolly(
      "fal/alibaba-qwen-image-3-5-text-to-image-invalid-output-format"
    );
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    const payload = { ...PAYLOAD, output_format: "bmp" };
    const { textToImage } = provider.run.alibaba.qwenImage3p5;
    expect(textToImage.schema.safeParse(payload).success).toBe(false);
    const err = await textToImage(
      payload as unknown as FalAlibabaQwenImage3p5TextToImageRequest
    ).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(FalError);
    expect((err as FalError).status).toBe(422);
    expect((err as FalError).body).toMatchObject({
      detail: [{ loc: ["body", "output_format"], type: "literal_error" }],
    });
  });

  // Minimal 1K vertical 9:16 Apicity sales creative at portrait_16_9
  // (576x1024).
  it("renders one vertical Apicity sales creative with Qwen Image 3.5", async () => {
    ctx = setupPolly("fal/alibaba-qwen-image-3-5-text-to-image");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 900_000,
    });
    const { textToImage } = provider.run.alibaba.qwenImage3p5;
    expect(textToImage.schema.safeParse(PAYLOAD).success).toBe(true);
    const result = await textToImage(PAYLOAD);
    expect(result.images).toHaveLength(1);
    expect(result.images[0].url).toMatch(/^https:\/\//);
  }, 900_000);
});
