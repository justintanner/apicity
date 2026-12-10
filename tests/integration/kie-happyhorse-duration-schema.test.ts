import { describe, expect, it } from "vitest";
import {
  HappyHorseDurationSchema,
  type HappyHorseDuration,
} from "@apicity/kie";

describe("kie happyhorse duration schema", () => {
  it("exports a public HappyHorse duration schema and type", () => {
    const duration: HappyHorseDuration = 3;

    expect(HappyHorseDurationSchema.safeParse(duration).success).toBe(true);
    expect(HappyHorseDurationSchema.safeParse(15).success).toBe(true);
    expect(HappyHorseDurationSchema.safeParse(2).success).toBe(false);
    expect(HappyHorseDurationSchema.safeParse(16).success).toBe(false);
    expect(HappyHorseDurationSchema.safeParse(3.5).success).toBe(false);
  });
});
