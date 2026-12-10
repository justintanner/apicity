import { describe, expect, it } from "vitest";
import { FalBriaFiboEdit1p5ProductHoldingRequestSchema as schema } from "@apicity/fal/zod";
const payload = {
  person_image_url:
    "https://labs-assets.bria.ai/fal-examples/fibo-edit-1.5/product-holding/person.jpg",
  product_image_urls: [
    "https://labs-assets.bria.ai/fal-examples/fibo-edit-1.5/product-holding/product.jpg",
  ],
};

describe("Bria Fibo Edit 1.5 Product Holding", () => {
  it("accepts the minimal documented request and keeps an unknown field", () => {
    expect(schema.safeParse(payload).success).toBe(true);
    expect(schema.safeParse({ ...payload, legacy: true }).success).toBe(true);
  });
});
