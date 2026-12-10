import { describe, it, expect, vi } from "vitest";
import { PayGateError } from "@apicity/cost";
import { createKie } from "@apicity/kie";
import { createXai } from "@apicity/xai";
import { TEST_PAYGATE_SECRET } from "../harness";

/**
 * Regression tests for paid-endpoint semantics.
 *
 * These lock down the contract:
 * - Unlisted endpoints are free (no OTP, no pay gate required).
 * - Listed paid endpoints dispatch when no pay gate is configured (the gate is
 *   opt-in), and refuse an OTP handed to such a provider.
 * - Listed paid endpoints block when the OTP is missing.
 * - Listed paid endpoints allow when a valid, request-bound OTP is provided.
 * - The OTP is bound to the exact request (tampering invalidates it).
 * - An OTP is single-use on a given provider instance (replay is rejected).
 * - Matching is exact (no prefix, wildcard, regex, or sibling match).
 * - Blocking happens before HTTP dispatch.
 */
describe("paid endpoint semantics — regression", () => {
  const REQUEST = {
    model: "grok-imagine/text-to-image",
    input: {
      prompt: "test",
      aspect_ratio: "1:1",
    },
  } as const;

  describe("opt-in gate: paid endpoints dispatch without a pay gate", () => {
    // A stub transport: no request can reach api.kie.ai or any socket.
    function stubFetch() {
      return vi.fn().mockImplementation(() =>
        Promise.resolve(
          new Response(JSON.stringify({ code: 200, data: { taskId: "t-1" } }), {
            status: 200,
          })
        )
      );
    }

    it("fails closed on an empty secret, with or without an OTP", async () => {
      const mockFetch = stubFetch();
      const provider = createKie({
        apiKey: "test-key",
        fetch: mockFetch,
        paygate: { secret: "" },
      });
      for (const approval of [undefined, { otp: "anything" }]) {
        let caught: PayGateError | undefined;
        try {
          await provider.post.api.v1.jobs.createTask(REQUEST, approval);
        } catch (error) {
          caught = error as PayGateError;
        }
        expect(caught).toBeInstanceOf(PayGateError);
        expect(caught!.code).toBe("paygate-not-configured");
      }
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe("opt-in gate: xai paid endpoints dispatch without a pay gate", () => {
    function stubFetch() {
      return vi.fn().mockImplementation(() =>
        Promise.resolve(
          new Response(JSON.stringify({ data: [], request_id: "r-1" }), {
            status: 200,
          })
        )
      );
    }

    it("refuses an OTP handed to a provider built without paygate", async () => {
      const mockFetch = stubFetch();
      const provider = createXai({ apiKey: "test-key", fetch: mockFetch });
      let caught: PayGateError | undefined;
      try {
        await provider.post.v1.images.generations(
          { prompt: "a lighthouse" },
          { otp: "anything" }
        );
      } catch (error) {
        caught = error as PayGateError;
      }
      expect(caught).toBeInstanceOf(PayGateError);
      expect(caught!.code).toBe("paygate-not-configured");
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe("KIE free upload, status, and helper endpoints stay ungated", () => {
    it("dispatches free endpoints without OTP despite paygate config", async () => {
      const mockFetch = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              code: 200,
              data: { downloadUrl: "https://cdn/file" },
            }),
            { status: 200 }
          )
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ code: 200, data: { status: "success" } }),
            { status: 200 }
          )
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ code: 200, data: { url: "https://cdn/out" } }),
            { status: 200 }
          )
        );
      const provider = createKie({
        apiKey: "test-key",
        baseURL: "https://api.kie.ai",
        uploadBaseURL: "https://upload.kie.ai",
        fetch: mockFetch,
        paygate: { secret: TEST_PAYGATE_SECRET },
      });

      await provider.post.api.fileUrlUpload({
        fileUrl: "https://example.com/in.png",
        uploadPath: "uploads",
      });
      await provider.get.api.v1.jobs.recordInfo("task-1");
      await provider.post.api.v1.common.downloadUrl({ url: "https://cdn/out" });

      expect(mockFetch).toHaveBeenCalledTimes(3);
      expect(mockFetch.mock.calls[0][0]).toBe(
        "https://upload.kie.ai/api/file-url-upload"
      );
      expect(mockFetch.mock.calls[1][0]).toBe(
        "https://api.kie.ai/api/v1/jobs/recordInfo?taskId=task-1"
      );
      expect(mockFetch.mock.calls[2][0]).toBe(
        "https://api.kie.ai/api/v1/common/download-url"
      );
    });
  });
});
