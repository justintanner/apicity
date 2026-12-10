import { describe, it, expect } from "vitest";

import type { Wan22A14bSpeechToVideoTurboRequest } from "@apicity/kie";
import {
  CreateTaskRequestSchema,
  Wan22A14bImageToVideoTurboRequestSchema,
  Wan22A14bSpeechToVideoTurboRequestSchema,
  Wan22A14bTextToVideoTurboRequestSchema,
  Wan22AnimateMoveRequestSchema,
  Wan22AnimateReplaceRequestSchema,
  Wan25ImageToVideoRequestSchema,
  Wan25TextToVideoRequestSchema,
  Wan26FlashImageToVideoRequestSchema,
  Wan26ImageToVideoRequestSchema,
} from "../../packages/provider/kie/src/zod";

/**
 * WAN createTask models with per-model request members (ac-n4ib21).
 * Each needs a per-model request member so CreateTaskRequestSchema accepts it.
 *
 * The wan/2-2-* and wan/2-5-* ids (ac-t2cgdc) and the five wan/2-6-* ids
 * (ac-3r4t90) are all KIE_MEDIA_MODELS entries, so they also carry
 * CREATE_TASK_GUARDS entries and modelInputSchemas descriptors. Guard-level
 * rejection is table-driven in tests/unit/kie/create-task-guards.test.ts; the
 * block at the bottom of this file covers the transport half.
 */
describe("kie WAN createTask models", () => {
  describe("wan/2-2-a14b-image-to-video-turbo", () => {
    it("defaults resolution, acceleration, and nsfw_checker", () => {
      const parsed = Wan22A14bImageToVideoTurboRequestSchema.parse({
        model: "wan/2-2-a14b-image-to-video-turbo",
        input: {
          image_url: "https://example.com/frame.png",
          prompt: "A quiet harbour at first light",
        },
      });
      expect(parsed.input.resolution).toBe("720p");
      expect(parsed.input.acceleration).toBe("none");
      expect(parsed.input.nsfw_checker).toBe(false);
    });

    it.each([
      {
        name: "missing image_url",
        input: { prompt: "missing image" },
      },
      {
        name: "missing prompt",
        input: { image_url: "https://example.com/frame.png" },
      },
      {
        name: "prompt over 5000 characters",
        input: {
          image_url: "https://example.com/frame.png",
          prompt: "x".repeat(5001),
        },
      },
      {
        name: "invalid resolution",
        input: {
          image_url: "https://example.com/frame.png",
          prompt: "A scene",
          resolution: "1080p",
        },
      },
      {
        name: "invalid acceleration",
        input: {
          image_url: "https://example.com/frame.png",
          prompt: "A scene",
          acceleration: "fast",
        },
      },
    ])("rejects $name", ({ input }) => {
      expect(
        Wan22A14bImageToVideoTurboRequestSchema.safeParse({
          model: "wan/2-2-a14b-image-to-video-turbo",
          input,
        }).success
      ).toBe(false);
    });
  });

  describe("wan/2-2-a14b-speech-to-video-turbo", () => {
    const request = {
      model: "wan/2-2-a14b-speech-to-video-turbo",
      input: {
        prompt: "The lady is talking",
        image_url: "https://example.com/face.png",
        audio_url: "https://example.com/speech.mp3",
      },
    } satisfies Wan22A14bSpeechToVideoTurboRequest;

    it.each([
      {
        name: "missing prompt",
        input: {
          image_url: "https://example.com/face.png",
          audio_url: "https://example.com/speech.mp3",
        },
      },
      {
        name: "missing image_url",
        input: {
          prompt: "talking",
          audio_url: "https://example.com/speech.mp3",
        },
      },
      {
        name: "prompt over 5000 characters",
        input: {
          prompt: "x".repeat(5001),
          image_url: "https://example.com/face.png",
          audio_url: "https://example.com/speech.mp3",
        },
      },
      {
        name: "num_frames below the lower bound",
        input: { ...request.input, num_frames: 39 },
      },
      {
        name: "num_frames above the upper bound",
        input: { ...request.input, num_frames: 121 },
      },
      {
        name: "num_frames off the required step",
        input: { ...request.input, num_frames: 41 },
      },
      {
        name: "frames_per_second below the lower bound",
        input: { ...request.input, frames_per_second: 3 },
      },
      {
        name: "frames_per_second above the upper bound",
        input: { ...request.input, frames_per_second: 61 },
      },
      {
        name: "negative_prompt over 500 characters",
        input: { ...request.input, negative_prompt: "x".repeat(501) },
      },
      {
        name: "num_inference_steps below the lower bound",
        input: { ...request.input, num_inference_steps: 1 },
      },
      {
        name: "num_inference_steps above the upper bound",
        input: { ...request.input, num_inference_steps: 41 },
      },
      {
        name: "guidance_scale below the lower bound",
        input: { ...request.input, guidance_scale: 0.9 },
      },
      {
        name: "guidance_scale above the upper bound",
        input: { ...request.input, guidance_scale: 10.1 },
      },
      {
        name: "guidance_scale off the required step",
        input: { ...request.input, guidance_scale: 1.05 },
      },
      {
        name: "shift below the lower bound",
        input: { ...request.input, shift: 0.9 },
      },
      {
        name: "shift above the upper bound",
        input: { ...request.input, shift: 10.1 },
      },
      {
        name: "shift off the required step",
        input: { ...request.input, shift: 1.05 },
      },
      {
        name: "invalid resolution",
        input: { ...request.input, resolution: "1080p" },
      },
    ])("rejects $name", ({ input }) => {
      expect(
        Wan22A14bSpeechToVideoTurboRequestSchema.safeParse({
          model: "wan/2-2-a14b-speech-to-video-turbo",
          input,
        }).success
      ).toBe(false);
    });
  });

  describe("wan/2-2-a14b-text-to-video-turbo", () => {
    it.each(["16:9", "9:16"] as const)(
      "accepts aspect_ratio %s",
      (aspect_ratio) => {
        expect(
          Wan22A14bTextToVideoTurboRequestSchema.safeParse({
            model: "wan/2-2-a14b-text-to-video-turbo",
            input: {
              prompt: "A cinematic landscape",
              aspect_ratio,
            },
          }).success
        ).toBe(true);
      }
    );
  });

  describe("wan/2-2-animate-move", () => {
    it.each([
      {
        name: "missing video_url",
        input: { image_url: "https://example.com/subject.png" },
      },
      {
        name: "missing image_url",
        input: { video_url: "https://example.com/motion.mp4" },
      },
      {
        name: "invalid resolution",
        input: {
          video_url: "https://example.com/motion.mp4",
          image_url: "https://example.com/subject.png",
          resolution: "1080p",
        },
      },
    ])("rejects $name", ({ input }) => {
      expect(
        Wan22AnimateMoveRequestSchema.safeParse({
          model: "wan/2-2-animate-move",
          input,
        }).success
      ).toBe(false);
    });
  });

  describe("wan/2-2-animate-replace", () => {
    it.each([
      {
        name: "missing video_url",
        input: { image_url: "https://example.com/subject.png" },
      },
      {
        name: "missing image_url",
        input: { video_url: "https://example.com/motion.mp4" },
      },
      {
        name: "invalid resolution",
        input: {
          video_url: "https://example.com/motion.mp4",
          image_url: "https://example.com/subject.png",
          resolution: "1080p",
        },
      },
    ])("rejects $name", ({ input }) => {
      expect(
        Wan22AnimateReplaceRequestSchema.safeParse({
          model: "wan/2-2-animate-replace",
          input,
        }).success
      ).toBe(false);
    });
  });

  describe("wan/2-5-image-to-video", () => {
    it("requires duration without injecting a default", () => {
      const missing = Wan25ImageToVideoRequestSchema.safeParse({
        model: "wan/2-5-image-to-video",
        input: {
          prompt: "Camera slowly pushes in",
          image_url: "https://example.com/start.png",
        },
      });
      expect(missing.success).toBe(false);
      expect(
        missing.error?.issues.some((i) => i.path.includes("duration"))
      ).toBe(true);
    });
  });

  /**
   * `seed` bounds are not uniform across the 2.2/2.5 fragments: only the two
   * turbo text-to-video/image-to-video pages document Min 0 / Max 2147483647.
   * Speech-to-video and both 2.5 pages type `seed` as a bare integer, and no
   * page's prose promises a server-applied default (a random seed is chosen
   * when `seed` is omitted), so none of them injects one.
   */
  describe("seed bounds follow each model's fragment", () => {
    const bounded = [
      {
        model: "wan/2-2-a14b-image-to-video-turbo" as const,
        schema: Wan22A14bImageToVideoTurboRequestSchema,
        input: {
          image_url: "https://example.com/frame.png",
          prompt: "A quiet harbour at first light",
        },
      },
      {
        model: "wan/2-2-a14b-text-to-video-turbo" as const,
        schema: Wan22A14bTextToVideoTurboRequestSchema,
        input: { prompt: "A quiet harbour at first light" },
      },
    ];

    it.each(bounded)(
      "bounds seed to 0–2147483647 on $model",
      ({ model, schema, input }) => {
        expect(
          schema.safeParse({ model, input: { ...input, seed: 2147483647 } })
            .success
        ).toBe(true);
        expect(
          schema.safeParse({ model, input: { ...input, seed: 2147483648 } })
            .success
        ).toBe(false);
        expect(
          schema.safeParse({ model, input: { ...input, seed: -1 } }).success
        ).toBe(false);
      }
    );

    const unbounded = [
      {
        model: "wan/2-2-a14b-speech-to-video-turbo" as const,
        schema: Wan22A14bSpeechToVideoTurboRequestSchema,
        input: {
          prompt: "The lady is talking",
          image_url: "https://example.com/face.png",
          audio_url: "https://example.com/speech.mp3",
        },
      },
      {
        model: "wan/2-5-image-to-video" as const,
        schema: Wan25ImageToVideoRequestSchema,
        input: {
          prompt: "Camera slowly pushes in",
          image_url: "https://example.com/start.png",
          duration: "5",
        },
      },
      {
        model: "wan/2-5-text-to-video" as const,
        schema: Wan25TextToVideoRequestSchema,
        input: {
          prompt: "A flock of birds over a mountain lake",
          duration: "5",
        },
      },
    ];

    it.each(unbounded)(
      "leaves seed unbounded on $model",
      ({ model, schema, input }) => {
        for (const seed of [-1, 0, 4294967295]) {
          expect(
            schema.safeParse({ model, input: { ...input, seed } }).success
          ).toBe(true);
        }
        expect(
          schema.safeParse({ model, input: { ...input, seed: 1.5 } }).success
        ).toBe(false);
      }
    );

    it("never injects a seed default", () => {
      for (const { model, schema, input } of [...bounded, ...unbounded]) {
        const parsed = schema.parse({ model, input });
        expect(parsed.input.seed).toBeUndefined();
      }
    });
  });

  describe("wan/2-6-flash-image-to-video", () => {
    it("rejects prompt shorter than 2 characters", () => {
      expect(
        Wan26FlashImageToVideoRequestSchema.safeParse({
          model: "wan/2-6-flash-image-to-video",
          input: {
            prompt: "x",
            image_urls: ["https://example.com/fox.webp"],
            audio: false,
          },
        }).success
      ).toBe(false);
    });
  });

  describe("wan/2-6-image-to-video", () => {
    it.each(["5", "10", "15"] as const)("accepts duration %s", (duration) => {
      expect(
        Wan26ImageToVideoRequestSchema.safeParse({
          model: "wan/2-6-image-to-video",
          input: {
            prompt: "Camera orbit around the subject",
            image_urls: ["https://example.com/subject.png"],
            duration,
          },
        }).success
      ).toBe(true);
    });
  });

  it("rejects all twelve models when the body is empty", () => {
    const models = [
      "wan/2-2-a14b-image-to-video-turbo",
      "wan/2-2-a14b-speech-to-video-turbo",
      "wan/2-2-a14b-text-to-video-turbo",
      "wan/2-2-animate-move",
      "wan/2-2-animate-replace",
      "wan/2-5-image-to-video",
      "wan/2-5-text-to-video",
      "wan/2-6-flash-image-to-video",
      "wan/2-6-flash-video-to-video",
      "wan/2-6-image-to-video",
      "wan/2-6-text-to-video",
      "wan/2-6-video-to-video",
    ] as const;

    for (const model of models) {
      expect(
        CreateTaskRequestSchema.safeParse({ model, input: {} }).success
      ).toBe(false);
    }
  });
});
