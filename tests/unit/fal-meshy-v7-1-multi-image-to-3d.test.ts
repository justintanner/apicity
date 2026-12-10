import { describe, expect, it } from "vitest";
import { FalMeshyV7p1MultiImageTo3dRequestSchema as schema } from "@apicity/fal/zod";
const payload = {
  image_urls: [
    "https://v3b.fal.media/files/b/0a8b90e0/BFLE9VDlZqsryU-UA3BoD_image_004.png",
  ],
};

describe("Meshy 7.1 Multi Image To 3d", () => {
  it("accepts the minimal documented request and keeps an unknown field", () => {
    expect(schema.safeParse(payload).success).toBe(true);
    expect(schema.safeParse({ ...payload, legacy: true }).success).toBe(true);
  });
});
