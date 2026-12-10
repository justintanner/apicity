import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Middleware functions
import {
  withRetry,
  withStreamRetry,
} from "../../packages/provider/kimicoding/src/middleware";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

// Drives an async action forward under fake timers without burning wall-clock.
// Kick off the action (its retry/backoff `setTimeout` calls queue on the fake
// clock), flush every scheduled timer and the microtasks they gate — including
// those an async generator yields between — then settle the result. Mirrors the
// fal/xai test-speedup pattern (ac-6lf6); real backoff math is still exercised,
// only the wait is virtualized.
async function runWithFakeTimers<T>(action: () => Promise<T>): Promise<T> {
  const result = action();
  result.catch(() => {});
  await vi.runAllTimersAsync();
  await Promise.resolve();
  return await result;
}

describe("middleware", () => {
  describe("withRetry", () => {
    it("should retry on 5xx errors", async () => {
      const fn = vi
        .fn()
        .mockRejectedValueOnce({ statusCode: 503 })
        .mockResolvedValue("success");

      const wrapped = withRetry(fn, { retries: 2, baseMs: 10, jitter: false });
      const result = await runWithFakeTimers(() => wrapped("request"));

      expect(result).toBe("success");
      expect(fn).toHaveBeenCalledTimes(2);
    });

    it("should retry when error has code property", async () => {
      const fn = vi
        .fn()
        .mockRejectedValueOnce({ code: 500 })
        .mockResolvedValue("success");

      const wrapped = withRetry(fn, { retries: 2, baseMs: 10, jitter: false });
      const result = await runWithFakeTimers(() => wrapped("request"));

      expect(result).toBe("success");
      expect(fn).toHaveBeenCalledTimes(2);
    });

    it("should apply jitter to delay", async () => {
      const fn = vi
        .fn()
        .mockRejectedValueOnce(new Error("Error"))
        .mockResolvedValue("success");

      const wrapped = withRetry(fn, { retries: 2, baseMs: 100, jitter: true });

      // Assert the SCHEDULED delay (jittered to 0.8–1.2 × baseMs) rather than
      // burning ~100ms of wall-clock. The fake clock virtualizes the wait; the
      // spy captures the real ms handed to setTimeout.
      const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout");
      await runWithFakeTimers(() => wrapped("request"));
      const delay = setTimeoutSpy.mock.calls.at(-1)?.[1];
      setTimeoutSpy.mockRestore();

      expect(delay).toBeGreaterThanOrEqual(80);
      expect(delay).toBeLessThanOrEqual(120);
      expect(fn).toHaveBeenCalledTimes(2);
    });
  });

  describe("withStreamRetry", () => {
    it("should not retry on non-transient stream errors", async () => {
      // eslint-disable-next-line require-yield
      async function* failingStream(): AsyncIterable<string> {
        throw Object.assign(new Error("Client error"), { status: 400 });
      }

      const fn = vi.fn().mockImplementation(() => failingStream());
      const wrapped = withStreamRetry(fn);

      await expect(
        runWithFakeTimers(async () => {
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          for await (const _ of wrapped("request")) {
            // consume
          }
        })
      ).rejects.toThrow("Client error");

      expect(fn).toHaveBeenCalledTimes(1);
    });
  });
});
