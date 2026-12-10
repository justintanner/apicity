import { describe, expect, it } from "vitest";
import { createKie } from "@apicity/kie";
import { ViduQ4ReferenceToVideoRequestSchema as schema } from "@apicity/kie/zod";
import { mintKieCreateTaskOtp, TEST_PAYGATE_SECRET } from "../../harness";

const model = "vidu-q4/reference-to-video" as const;
const input = {
  prompt: "A cat",
  reference_image_urls: ["https://example.com/cat.jpg"],
};

describe("Vidu Q4 reference-to-video", () => {
  it("requires the prompt and references", () =>
    expect(schema.safeParse({ model, input: {} }).success).toBe(false));
  it.each([0, 1, 15, 16])("checks reference image count %i", (count) => {
    const reference_image_urls = Array.from(
      { length: count },
      () => "https://example.com/cat.jpg"
    );
    expect(
      schema.safeParse({ model, input: { ...input, reference_image_urls } })
        .success
    ).toBe(count >= 1 && count <= 15);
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
