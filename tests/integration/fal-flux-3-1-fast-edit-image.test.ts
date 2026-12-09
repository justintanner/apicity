import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { createFal, FalError } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { scaleTimeout } from "../time-scale";

describe("fal FLUX 3.1 Image (Fast) edit-image", () => {
  let ctx: PollyContext | undefined;
  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  // Free read: fal's queue keys requests by the app id
  // (blackforestlabs/flux-3.1), and a request id it never issued is a 404.
  it("reads a queue request that does not exist without a paid call", async () => {
    ctx = setupPolly("fal/flux-3-1-fast-edit-image-status-not-found");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    const err = await provider.v1.queue
      .status({
        endpoint_id: "blackforestlabs/flux-3.1",
        request_id: "00000000-0000-4000-8000-000000000000",
      })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(FalError);
    expect((err as FalError).status).toBe(404);
    expect((err as FalError).body).toEqual({ status: "NOT_FOUND" });
  });

  // Minimal edit: owned cat photo + prompt, no optional input, so fal
  // defaults to one 1K image ($0.015).
  it(
    "edits the owned cat photo at default 1K",
    async () => {
      ctx = setupPolly("fal/flux-3-1-fast-edit-image");
      const provider = createFal({
        apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
        timeout: 900000,
      });
      const cat = readFileSync(
        new URL("../fixtures/cat1.jpg", import.meta.url)
      );
      const result = await provider.run.blackforestlabs.flux3p1.fast.editImage({
        prompt: "Add a small blue collar to the cat.",
        image_urls: [`data:image/jpeg;base64,${cat.toString("base64")}`],
      });
      expect(result.images).toHaveLength(1);
      expect(result.images[0].url).toMatch(/^https?:\/\//);
    },
    scaleTimeout(900000)
  );
});
