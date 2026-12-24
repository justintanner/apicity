import { describe, it, expect } from "vitest";
import {
  VeoGenerateRequestSchema,
  VeoExtendRequestSchema,
  VeoGet1080pVideoRequestSchema,
  VeoGet1080pVideoResponseSchema,
  VeoGet4kVideoRequestSchema,
  VeoGet4kVideoResponseSchema,
} from "../../packages/provider/kie/src/zod";

describe("KIE Veo provider", () => {
  describe("VeoGenerateRequestSchema", () => {
    it("should expose safeParse", () => {
      expect(typeof VeoGenerateRequestSchema.safeParse).toBe("function");
    });

    it("should expose parse", () => {
      expect(typeof VeoGenerateRequestSchema.parse).toBe("function");
    });
  });

  describe("VeoExtendRequestSchema", () => {
    it("should expose safeParse", () => {
      expect(typeof VeoExtendRequestSchema.safeParse).toBe("function");
    });

    it("should expose parse", () => {
      expect(typeof VeoExtendRequestSchema.parse).toBe("function");
    });
  });

  describe("VeoGet1080pVideo schemas", () => {
    it("should expose request and response safeParse", () => {
      expect(typeof VeoGet1080pVideoRequestSchema.safeParse).toBe("function");
      expect(typeof VeoGet1080pVideoResponseSchema.safeParse).toBe("function");
    });
  });

  describe("VeoGet4kVideo schemas", () => {
    it("should expose request and response safeParse", () => {
      expect(typeof VeoGet4kVideoRequestSchema.safeParse).toBe("function");
      expect(typeof VeoGet4kVideoResponseSchema.safeParse).toBe("function");
    });
  });

  describe("generate payload validation", () => {
    it("should validate valid generate payload", () => {
      const payload = {
        prompt: "A cat playing piano",
        model: "veo3_lite",
        aspectRatio: "16:9",
      };

      const result = VeoGenerateRequestSchema.safeParse(payload);
      expect(result.success).toBe(true);
    });

    it("should validate minimal generate payload", () => {
      const payload = {
        prompt: "A beautiful sunset",
      };

      const result = VeoGenerateRequestSchema.safeParse(payload);
      expect(result.success).toBe(true);
    });

    it("should reject payload without required prompt", () => {
      const payload = {
        model: "veo3_lite",
      };

      const result = VeoGenerateRequestSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error?.issues.some((i) => i.path.includes("prompt"))).toBe(
        true
      );
    });

    it.each(["veo3", "veo3_fast"])(
      "directs callers of retired %s to Lite",
      (model) => {
        const result = VeoGenerateRequestSchema.safeParse({
          prompt: "Test",
          model,
        });
        expect(result.error?.issues).toMatchObject([
          { path: ["model"], message: expect.stringContaining("veo3_lite") },
        ]);
      }
    );

    it("should reject invalid model enum", () => {
      const payload = {
        prompt: "Test",
        model: "invalid_model",
      };

      const result = VeoGenerateRequestSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error?.issues.some((i) => i.path.includes("model"))).toBe(
        true
      );
    });

    it("should reject invalid aspectRatio enum", () => {
      const payload = {
        prompt: "Test",
        aspectRatio: "4:3",
      };

      const result = VeoGenerateRequestSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(
        result.error?.issues.some((i) => i.path.includes("aspectRatio"))
      ).toBe(true);
    });

    it("should reject invalid generationType enum", () => {
      const payload = {
        prompt: "Test",
        generationType: "INVALID_TYPE",
      };

      const result = VeoGenerateRequestSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(
        result.error?.issues.some((i) => i.path.includes("generationType"))
      ).toBe(true);
    });

    it("should validate with all optional fields", () => {
      const payload = {
        prompt: "A dog running",
        model: "veo3_lite",
        aspectRatio: "9:16",
        generationType: "TEXT_2_VIDEO",
        imageUrls: ["https://example.com/image1.jpg"],
        seeds: 12345,
        watermark: "Sample",
        enableTranslation: true,
        resolution: "1080p",
        duration: 8,
        callBackUrl: "https://example.com/callback",
        enableFallback: false,
      };

      const result = VeoGenerateRequestSchema.safeParse(payload);
      expect(result.success).toBe(true);
    });

    it("should accept documented resolution and duration values", () => {
      for (const resolution of ["720p", "1080p", "4k"] as const) {
        const result = VeoGenerateRequestSchema.safeParse({
          prompt: "A cat playing piano",
          resolution,
        });
        expect(result.success).toBe(true);
      }
      for (const duration of [4, 6, 8] as const) {
        const result = VeoGenerateRequestSchema.safeParse({
          prompt: "A cat playing piano",
          duration,
        });
        expect(result.success).toBe(true);
      }
    });

    it("should reject invalid resolution and duration", () => {
      const badRes = VeoGenerateRequestSchema.safeParse({
        prompt: "Test",
        resolution: "480p",
      });
      expect(badRes.success).toBe(false);
      expect(
        badRes.error?.issues.some((i) => i.path.includes("resolution"))
      ).toBe(true);

      const badDur = VeoGenerateRequestSchema.safeParse({
        prompt: "Test",
        duration: 5,
      });
      expect(badDur.success).toBe(false);
      expect(
        badDur.error?.issues.some((i) => i.path.includes("duration"))
      ).toBe(true);
    });
  });

  describe("extend payload validation", () => {
    it("should validate valid extend payload", () => {
      const payload = {
        taskId: "task-123",
        prompt: "Extend the video",
      };

      const result = VeoExtendRequestSchema.safeParse(payload);
      expect(result.success).toBe(true);
    });

    it("should reject payload without taskId", () => {
      const payload = {
        prompt: "Extend the video",
      };

      const result = VeoExtendRequestSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error?.issues.some((i) => i.path.includes("taskId"))).toBe(
        true
      );
    });

    it("should reject payload without prompt", () => {
      const payload = {
        taskId: "task-123",
      };

      const result = VeoExtendRequestSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error?.issues.some((i) => i.path.includes("prompt"))).toBe(
        true
      );
    });

    it("should validate with model option", () => {
      const payload = {
        taskId: "task-123",
        prompt: "Extend",
        model: "lite",
      };

      const result = VeoExtendRequestSchema.safeParse(payload);
      expect(result.success).toBe(true);
    });

    it.each(["fast", "quality"])("rejects the retired %s tier", (model) => {
      const result = VeoExtendRequestSchema.safeParse({
        taskId: "task-123",
        prompt: "Extend",
        model,
      });
      expect(result.error?.issues).toMatchObject([{ path: ["model"] }]);
    });

    it("should reject invalid model option", () => {
      const payload = {
        taskId: "task-123",
        prompt: "Extend",
        model: "invalid",
      };

      const result = VeoExtendRequestSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error?.issues.some((i) => i.path.includes("model"))).toBe(
        true
      );
    });

    it("should accept callBackUrl on extend", () => {
      const result = VeoExtendRequestSchema.safeParse({
        taskId: "task-123",
        prompt: "Extend the video",
        callBackUrl: "https://example.com/veo-extend-callback",
      });
      expect(result.success).toBe(true);
    });
  });

  describe("get1080pVideo payload validation", () => {
    it("should validate valid request payload", () => {
      const result = VeoGet1080pVideoRequestSchema.safeParse({
        taskId: "veo-task-123",
        index: 0,
      });
      expect(result.success).toBe(true);
    });

    it("should reject missing taskId", () => {
      const result = VeoGet1080pVideoRequestSchema.safeParse({ index: 0 });
      expect(result.success).toBe(false);
      expect(result.error?.issues.some((i) => i.path.includes("taskId"))).toBe(
        true
      );
    });

    it("should reject negative index", () => {
      const result = VeoGet1080pVideoRequestSchema.safeParse({
        taskId: "veo-task-123",
        index: -1,
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.some((i) => i.path.includes("index"))).toBe(
        true
      );
    });

    it("should validate response payload", () => {
      const result = VeoGet1080pVideoResponseSchema.safeParse({
        code: 200,
        msg: "success",
        data: {
          resultUrl: "https://example.com/video.mp4",
        },
      });
      expect(result.success).toBe(true);
    });
  });

  describe("get4kVideo payload validation", () => {
    it("should validate valid request payload", () => {
      const result = VeoGet4kVideoRequestSchema.safeParse({
        taskId: "veo-task-123",
        index: 0,
        callBackUrl: "https://example.com/4k-callback",
      });
      expect(result.success).toBe(true);
    });

    it("should validate minimal request payload", () => {
      const result = VeoGet4kVideoRequestSchema.safeParse({
        taskId: "veo-task-123",
      });
      expect(result.success).toBe(true);
    });

    it("should reject missing taskId", () => {
      const result = VeoGet4kVideoRequestSchema.safeParse({ index: 0 });
      expect(result.success).toBe(false);
      expect(result.error?.issues.some((i) => i.path.includes("taskId"))).toBe(
        true
      );
    });

    it("should reject negative index", () => {
      const result = VeoGet4kVideoRequestSchema.safeParse({
        taskId: "veo-task-123",
        index: -1,
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.some((i) => i.path.includes("index"))).toBe(
        true
      );
    });

    it("should validate response payload with null urls", () => {
      const result = VeoGet4kVideoResponseSchema.safeParse({
        code: 200,
        msg: "success",
        data: {
          taskId: "veo-task-123",
          resultUrls: null,
          imageUrls: null,
        },
      });
      expect(result.success).toBe(true);
    });

    it("should validate response payload with result urls", () => {
      const result = VeoGet4kVideoResponseSchema.safeParse({
        code: 200,
        msg: "success",
        data: {
          taskId: "veo-task-123",
          resultUrls: ["https://example.com/video-4k.mp4"],
          imageUrls: ["https://example.com/thumb.jpg"],
        },
      });
      expect(result.success).toBe(true);
    });

    it("should validate null data envelope", () => {
      const result = VeoGet4kVideoResponseSchema.safeParse({
        code: 422,
        msg: "Record does not exist",
        data: null,
      });
      expect(result.success).toBe(true);
    });
  });
});
