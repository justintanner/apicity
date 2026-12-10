import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import {
  withRetry,
  withFallback,
} from "../../packages/provider/anthropic/src/middleware";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

// Drives an async action forward under fake timers without burning wall-clock.
// Mirrors the pattern established by the fal/xai test-speedup epic (ac-6lf6):
// kick off the action (its retry/backoff `setTimeout` calls are queued on the
// fake clock), flush every scheduled timer + the microtasks they gate, then
// settle the result. Real backoff math is still exercised — only the wait is
// virtualized.
async function runWithFakeTimers<T>(action: () => Promise<T>): Promise<T> {
  const result = action();
  result.catch(() => {});
  await vi.runAllTimersAsync();
  await Promise.resolve();
  return await result;
}

describe("anthropic middleware", () => {
  describe("withRetry", () => {
    it("should retry on transient errors (429, 500, 529)", async () => {
      const fn = vi
        .fn()
        .mockRejectedValueOnce({ status: 429 })
        .mockRejectedValueOnce({ statusCode: 500 })
        .mockResolvedValue("success");

      const wrapped = withRetry(fn, { retries: 3, baseMs: 10, jitter: false });
      const result = await runWithFakeTimers(() => wrapped("req"));

      expect(result).toBe("success");
      expect(fn).toHaveBeenCalledTimes(3);
    });

    it("should retry on 529 overloaded error", async () => {
      const fn = vi
        .fn()
        .mockRejectedValueOnce({ code: 529 })
        .mockResolvedValue("success");

      const wrapped = withRetry(fn, { retries: 2, baseMs: 10, jitter: false });
      const result = await runWithFakeTimers(() => wrapped("req"));

      expect(result).toBe("success");
      expect(fn).toHaveBeenCalledTimes(2);
    });

    it("should treat errors without status as transient", async () => {
      const fn = vi
        .fn()
        .mockRejectedValueOnce(new Error("Network error"))
        .mockResolvedValue("success");

      const wrapped = withRetry(fn, { retries: 2, baseMs: 10, jitter: false });
      const result = await runWithFakeTimers(() => wrapped("req"));

      expect(result).toBe("success");
      expect(fn).toHaveBeenCalledTimes(2);
    });

    it("should use default values when options not provided", async () => {
      const fn = vi
        .fn()
        .mockRejectedValueOnce({ status: 429 })
        .mockRejectedValueOnce({ status: 429 })
        .mockResolvedValue("success");

      // Defaults (baseMs=300, factor=2, retries=2, jitter=true) still drive the
      // real delay math; the fake clock just skips the ~900ms wait it used to
      // burn on every run.
      const wrapped = withRetry(fn, {});
      const result = await runWithFakeTimers(() => wrapped("req"));

      expect(result).toBe("success");
      // Default retries is 2
      expect(fn).toHaveBeenCalledTimes(3);
    });
  });

  describe("withFallback", () => {
    it("should throw error when no functions provided", () => {
      expect(() => withFallback([])).toThrow(
        "withFallback requires at least one function"
      );
    });
  });

  describe("combined usage", () => {
    it("should work withFallback wrapping withRetry", async () => {
      const fn1 = withRetry(
        vi.fn().mockRejectedValue({ status: 400 }), // non-transient error
        { retries: 2, baseMs: 10, jitter: false }
      );
      const fn2 = vi.fn().mockResolvedValue("success");

      const wrapped = withFallback([fn1, fn2]);
      const result = await runWithFakeTimers(() => wrapped("req"));

      // fn1 retries but fails on 400, falls back to fn2
      expect(result).toBe("success");
    });
  });
});
