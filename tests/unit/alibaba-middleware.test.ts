// Tests for Alibaba middleware functions — pure HOFs, no API calls
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  withRetry,
  withFallback,
  createRateLimiter,
  withRateLimit,
} from "../../packages/provider/alibaba/src/middleware";

// Drives an async action to completion under fake timers without burning
// wall-clock. Mirrors the fal/xai test-speedup pattern (ac-6lf6): real backoff
// math is exercised, only the wait is virtualized.
async function runWithFakeTimers<T>(action: () => Promise<T>): Promise<T> {
  const result = action();
  result.catch(() => {});
  await vi.runAllTimersAsync();
  await Promise.resolve();
  return await result;
}
describe("withRetry", () => {
  // Fake timers for the whole describe: withRetry's backoff uses setTimeout
  // internally, so without this every retry test pays real baseMs (default
  // 300ms) of wall-clock. Scoped here so the rate-limiter describes below —
  // which genuinely test wall-clock timeouts — keep the real clock.
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("should throw after exhausting retries", async () => {
    const fn = async () => {
      throw Object.assign(new Error("always fail"), { status: 500 });
    };
    const retried = withRetry(fn, { retries: 2, baseMs: 1, jitter: false });
    await expect(runWithFakeTimers(() => retried(null))).rejects.toThrow(
      "always fail"
    );
  });

  it("should use default retry options when not specified", async () => {
    let calls = 0;
    const fn = async () => {
      calls++;
      if (calls < 2) throw Object.assign(new Error("fail"), { status: 500 });
      return "ok";
    };
    // Defaults (baseMs=300, retries=2, jitter=true) still drive the real delay
    // math; the fake clock just skips the ~300ms wait it used to burn.
    const retried = withRetry(fn);
    expect(await runWithFakeTimers(() => retried(null))).toBe("ok");
    expect(calls).toBe(2);
  });

  it("should handle errors with statusCode property", async () => {
    let calls = 0;
    const fn = async () => {
      calls++;
      if (calls < 2)
        throw Object.assign(new Error("fail"), { statusCode: 503 });
      return "ok";
    };
    const retried = withRetry(fn, { retries: 2, baseMs: 1, jitter: false });
    expect(await runWithFakeTimers(() => retried(null))).toBe("ok");
    expect(calls).toBe(2);
  });

  it("should handle errors with code property", async () => {
    let calls = 0;
    const fn = async () => {
      calls++;
      if (calls < 2) throw Object.assign(new Error("fail"), { code: 500 });
      return "ok";
    };
    const retried = withRetry(fn, { retries: 2, baseMs: 1, jitter: false });
    expect(await runWithFakeTimers(() => retried(null))).toBe("ok");
    expect(calls).toBe(2);
  });

  it("should treat unknown errors without status as transient", async () => {
    let calls = 0;
    const fn = async () => {
      calls++;
      if (calls < 2) throw new Error("network error");
      return "ok";
    };
    const retried = withRetry(fn, { retries: 2, baseMs: 1, jitter: false });
    expect(await runWithFakeTimers(() => retried(null))).toBe("ok");
    expect(calls).toBe(2);
  });
});

describe("withFallback", () => {
  it("should throw if given empty array", () => {
    expect(() => withFallback([])).toThrow(
      "withFallback requires at least one function"
    );
  });

  it("should pass request and signal through to all functions", async () => {
    const fn1 = async (req: string, _signal?: AbortSignal) => {
      throw new Error(`fail-${req}`);
    };
    const fn2 = async (req: string, signal?: AbortSignal) => {
      return `${req}-${signal ? "has-signal" : "no-signal"}`;
    };
    const fb = withFallback([fn1, fn2]);
    const controller = new AbortController();
    expect(await fb("test", controller.signal)).toBe("test-has-signal");
  });
});

describe("createRateLimiter", () => {
  it("should enforce concurrent limit", async () => {
    const limiter = createRateLimiter({ concurrent: 1 });
    const internal = limiter as unknown as {
      _acquire: () => Promise<void>;
      _release: () => void;
    };
    await internal._acquire();
    const second = internal._acquire();
    // second should be queued, not resolved yet
    expect(limiter.queued).toBe(1);
    internal._release();
    await second;
    expect(limiter.queued).toBe(0);
  });

  it("should enforce rpm limit", async () => {
    const limiter = createRateLimiter({ rpm: 1 });
    const internal = limiter as unknown as {
      _acquire: () => Promise<void>;
      _release: () => void;
    };
    await internal._acquire();
    internal._release();
    // Next acquire should be queued because rpm window is 60s
    const second = internal._acquire();
    expect(limiter.queued).toBe(1);
    limiter.dispose();
    await expect(second).rejects.toThrow("disposed");
  });

  it("should reject acquire after dispose", async () => {
    const limiter = createRateLimiter();
    limiter.dispose();
    const internal = limiter as unknown as { _acquire: () => Promise<void> };
    await expect(internal._acquire()).rejects.toThrow("disposed");
  });

  it("should handle abort signal while queued", async () => {
    const limiter = createRateLimiter({ concurrent: 1 });
    const internal = limiter as unknown as {
      _acquire: (signal?: AbortSignal) => Promise<void>;
    };
    await internal._acquire();
    const controller = new AbortController();
    const second = internal._acquire(controller.signal);
    controller.abort();
    await expect(second).rejects.toThrow("Rate limit queue aborted");
  });

  it("should reject immediately if signal already aborted", async () => {
    const limiter = createRateLimiter({ concurrent: 1 });
    const internal = limiter as unknown as {
      _acquire: (signal?: AbortSignal) => Promise<void>;
    };
    await internal._acquire();
    const controller = new AbortController();
    controller.abort();
    await expect(internal._acquire(controller.signal)).rejects.toThrow(
      "Rate limit queue aborted"
    );
  });
});

describe("withRateLimit", () => {
  it("should respect maxQueueMs option", async () => {
    const limiter = createRateLimiter({ concurrent: 1 });
    // Genuine wall-clock test: the slow call must hold the lone concurrency
    // slot long enough for the second call's 10ms queue timeout to fire, so
    // the two real timers must race on the platform clock. Deterministic fake
    // timers won't reproduce the "slot still held while timeout elapses" race.
    const slow = withRateLimit(async () => {
      const { promise, resolve } = (
        Promise as unknown as {
          withResolvers<T>(): { promise: Promise<T>; resolve: () => void };
        }
      ).withResolvers<void>();
      setTimeout(resolve, 100);
      await promise;
      return "slow";
    }, limiter);
    // Start slow call without awaiting
    const slowPromise = slow(null);
    // Second call should timeout because concurrent=1 and first hasn't finished
    const limited = withRateLimit(async () => "fast", limiter, {
      maxQueueMs: 10,
    });
    await expect(limited(null)).rejects.toThrow("timeout");
    await slowPromise;
  });
});
