import { describe, expect, it } from "vitest";
import { createKie } from "@apicity/kie";
import {
  CreateTaskRequestSchema,
  ViduQ4ReferenceToVideoRequestSchema as schema,
} from "@apicity/kie/zod";
import { mintKieCreateTaskOtp, TEST_PAYGATE_SECRET } from "../../harness";

const model = "vidu-q4/reference-to-video" as const;
const input = {
  prompt: "A cat",
  reference_image_urls: ["https://example.com/cat.jpg"],
};

describe("Vidu Q4 reference-to-video", () => {
  it.each([1, 20000])("accepts prompt length %i", (length) => {
    expect(
      schema.safeParse({
        model,
        input: { ...input, prompt: "p".repeat(length) },
      }).success
    ).toBe(true);
  });
  it.each([
    { prompt: "" },
    { prompt: "p".repeat(20001) },
    { duration: 2 },
    { duration: 17 },
    { duration: 3.5 },
    { resolution: "8k" },
    { reference_image_urls: ["ftp://example.com/cat.jpg"] },
    { reference_image_urls: ["invalid"] },
  ])("rejects invalid input %#", (extra) => {
    expect(
      schema.safeParse({ model, input: { ...input, ...extra } }).success
    ).toBe(false);
  });
  it("requires the prompt and references", () =>
    expect(schema.safeParse({ model, input: {} }).success).toBe(false));
  it.each([3, 16])("accepts duration boundary %i", (duration) =>
    expect(
      schema.safeParse({ model, input: { ...input, duration } }).success
    ).toBe(true)
  );
  it("applies defaults and strips unknown fields", () => {
    expect(
      CreateTaskRequestSchema.parse({
        model,
        input: { ...input, unknown_field: true },
      }).input
    ).toEqual({
      ...input,
      duration: 5,
      resolution: "720p",
      audio: true,
      aspect_ratio: "16:9",
    });
  });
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
  it.each([3, 4])("checks reference audio count %i", (count) => {
    const reference_audio_urls = Array.from(
      { length: count },
      () => "https://example.com/audio.mp3"
    );
    expect(
      schema.safeParse({ model, input: { ...input, reference_audio_urls } })
        .success
    ).toBe(count <= 3);
  });
  it.each(["16:9", "9:16", "1:1", "4:3", "3:4"])(
    "accepts aspect ratio %s",
    (aspect_ratio) => {
      expect(
        schema.safeParse({ model, input: { ...input, aspect_ratio } }).success
      ).toBe(true);
    }
  );
  it("rejects unsupported ratio and non-HTTP audio", () => {
    expect(
      schema.safeParse({ model, input: { ...input, aspect_ratio: "21:9" } })
        .success
    ).toBe(false);
    expect(
      schema.safeParse({
        model,
        input: {
          ...input,
          reference_audio_urls: ["ftp://example.com/audio.mp3"],
        },
      }).success
    ).toBe(false);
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
