import { describe, expect, it } from "vitest";
import { FalBriaFiboEdit1p5VirtualTryOnRequestSchema as schema } from "@apicity/fal/zod";
const payload = {
  person_image_url:
    "https://labs-assets.bria.ai/fal-examples/fibo-edit-1.5/virtual-try-on/person.jpg",
  garment_image_urls: [
    "https://labs-assets.bria.ai/fal-examples/fibo-edit-1.5/virtual-try-on/garment-1.jpg",
  ],
};

describe("Bria Fibo Edit 1.5 Virtual Try On", () => {
  it("accepts the minimal documented request and keeps an unknown field", () => {
    expect(schema.safeParse(payload).success).toBe(true);
    expect(schema.safeParse({ ...payload, legacy: true }).success).toBe(true);
  });
});
