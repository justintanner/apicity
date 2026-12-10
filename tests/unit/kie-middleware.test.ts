import { describe, it, expect, vi } from "vitest";

import {
  withRetry,
  withFallback,
} from "../../packages/provider/kie/src/middleware";

describe("KIE middleware", () => {
  describe("withRetry", () => {
    it("should retry on 429 errors", async () => {
      // 429 is a transient error (rate limiting), so it should be retried
      const fn = vi
        .fn()
        .mockRejectedValueOnce({ statusCode: 429 })
        .mockResolvedValue({ success: true });
      const wrapped = withRetry(fn, { retries: 2, baseMs: 10, jitter: false });

      const result = await wrapped({});
      expect(result).toEqual({ success: true });
      expect(fn).toHaveBeenCalledTimes(2);
    });

    it("should retry on 500+ errors", async () => {
      const fn = vi
        .fn()
        .mockRejectedValueOnce({ code: 500 })
        .mockResolvedValue({ success: true });

      const wrapped = withRetry(fn, { retries: 2, baseMs: 10, jitter: false });
      const result = await wrapped({});

      expect(result).toEqual({ success: true });
      expect(fn).toHaveBeenCalledTimes(2);
    });

    it("should throw after max retries exceeded", async () => {
      const error = new Error("Persistent failure");
      const fn = vi.fn().mockRejectedValue(error);
      const wrapped = withRetry(fn, { retries: 2, baseMs: 10, jitter: false });

      await expect(wrapped({})).rejects.toEqual(error);
      expect(fn).toHaveBeenCalledTimes(3); // initial + 2 retries
    });

    it("should use default options when none provided", async () => {
      const fn = vi.fn().mockResolvedValue({ success: true });
      const wrapped = withRetry(fn);

      const result = await wrapped({});

      expect(result).toEqual({ success: true });
      expect(fn).toHaveBeenCalledTimes(1);
    });
  });

  describe("withFallback", () => {
    it("should throw error when no functions provided", async () => {
      expect(() => withFallback([])).toThrow(
        "withFallback requires at least one function"
      );
    });
  });
});
