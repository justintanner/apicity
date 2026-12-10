import { afterEach, describe, it, expect, vi } from "vitest";

import { createKie } from "../../packages/provider/kie/src/kie";
import { mintOtp } from "../../packages/provider/kie/src/paygate";
import { kieRequest } from "../../packages/provider/kie/src/request";
import { KieError } from "../../packages/provider/kie/src/types";
import type {
  GeminiOmniVideoRequest,
  Seedance25Request,
} from "../../packages/provider/kie/src/types";
import { TEST_PAYGATE_SECRET, mintKieCreateTaskOtp } from "../harness";

describe("KIE request utilities", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("kieRequest", () => {
    it("should handle JSON parse errors in error response", async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: () => Promise.reject(new Error("Parse error")),
      });

      try {
        await kieRequest("https://api.kie.ai/test", {
          method: "POST",
          apiKey: "test-key",
          timeout: 30000,
          doFetch: mockFetch,
        });
      } catch (error) {
        expect(error).toBeInstanceOf(KieError);
        if (!(error instanceof KieError)) throw error;
        expect(error.message).toBe("Kie API error: 500");
      }
    });

    it("should set correct authorization header", async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({}),
      });

      await kieRequest("https://api.kie.ai/test", {
        method: "POST",
        apiKey: "my-api-key",
        timeout: 30000,
        doFetch: mockFetch,
      });

      const init = mockFetch.mock.calls[0][1];
      expect(init.headers.Authorization).toBe("Bearer my-api-key");
    });
  });

  describe("top-level KIE provider helpers", () => {
    it("serializes a complete Seedance 2.5 frame request", async () => {
      const secret = "test-paygate-secret";
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            code: 200,
            msg: "success",
            data: { taskId: "task_seedance_25_1234567890" },
          }),
          { status: 200 }
        )
      );
      const provider = createKie({
        apiKey: "test-key",
        baseURL: "https://api.kie.ai",
        fetch: mockFetch,
        paygate: { secret },
      });
      const request: Seedance25Request = {
        model: "bytedance/seedance-2-5",
        input: {
          prompt: "A quiet city street at sunrise.",
          first_frame_url: "https://example.com/first.png",
          last_frame_url: "asset://last-frame",
          reference_image_urls: [],
          reference_video_urls: [],
          reference_audio_urls: [],
          return_last_frame: true,
          generate_audio: false,
          resolution: "480p",
          aspect_ratio: "adaptive",
          duration: 30,
          output_format: "mov",
          web_search: true,
          nsfw_checker: true,
        },
        callBackUrl: "https://example.com/callback",
      };

      const result = await provider.post.api.v1.jobs.createTask(request, {
        otp: mintOtp(secret, {
          dotPath: "api.v1.jobs.createTask",
          request,
        }),
      });

      expect(result.data?.taskId).toBe("task_seedance_25_1234567890");
      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [url, init] = mockFetch.mock.calls[0];
      expect(url).toBe("https://api.kie.ai/api/v1/jobs/createTask");
      expect(init.method).toBe("POST");
      expect(JSON.parse(init.body as string)).toEqual(request);
    });

    // Provider-level dispatch pin for `gemini-omni-video`: the model-specific
    // schema is exercised elsewhere only through `safeParse`, so without this
    // test dropping the model's row from the `createTask` guard set would leave
    // the suite green.
    it("should reject an over-quota gemini-omni-video request before fetch", async () => {
      const mockFetch = vi.fn();
      const provider = createKie({
        apiKey: "test-key",
        baseURL: "https://api.kie.ai",
        fetch: mockFetch,
        paygate: { secret: TEST_PAYGATE_SECRET },
      });
      // image_urls (3) + video_list (1) * 2 + character_ids (3) = 8 > 7.
      const request: GeminiOmniVideoRequest = {
        model: "gemini-omni-video",
        input: {
          prompt: "Animate every supplied reference at once.",
          image_urls: [
            "https://example.com/scene-1.png",
            "https://example.com/scene-2.png",
            "https://example.com/scene-3.png",
          ],
          video_list: [
            {
              url: "https://example.com/source.mp4",
              start: 0,
              ends: 4,
            },
          ],
          character_ids: ["char_1", "char_2", "char_3"],
          duration: "6",
        },
      };

      const rejection = await provider.post.api.v1.jobs
        .createTask(request, mintKieCreateTaskOtp(request))
        .then(
          () => undefined,
          (error: unknown) => error
        );

      expect(rejection).toBeInstanceOf(KieError);
      const error = rejection as KieError;
      expect(error.status).toBe(400);
      expect(error.message).toContain("quota exceeded");
      const body = error.body as { issues?: unknown };
      expect(Array.isArray(body.issues)).toBe(true);
      expect((body.issues as unknown[]).length).toBeGreaterThan(0);
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("should pass optional fileName in multipart uploads", async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ code: 200, data: {} }), {
          status: 200,
        })
      );

      const provider = createKie({
        apiKey: "test-key",
        uploadBaseURL: "https://uploads.kie.ai",
        fetch: mockFetch,
      });

      await provider.post.api.fileStreamUpload({
        file: new Blob(["image-bytes"]),
        filename: "sample.png",
        uploadPath: "images/user-uploads",
        fileName: "custom-name.png",
      });

      const formData = mockFetch.mock.calls[0][1].body as FormData;
      expect(formData.get("fileName")).toBe("custom-name.png");
    });

    it("should surface credit lookup failures as KieError", async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ msg: "Insufficient credits" }), {
          status: 402,
        })
      );

      const provider = createKie({
        apiKey: "test-key",
        fetch: mockFetch,
      });

      await expect(provider.get.api.v1.chat.credit()).rejects.toMatchObject({
        message: "Failed to get credits: 402",
        status: 402,
        body: { msg: "Insufficient credits" },
      });
    });
  });
});
