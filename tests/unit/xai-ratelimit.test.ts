import { describe, it, expect, vi } from "vitest";

import {
  createRateLimiter,
  withRateLimit,
} from "../../packages/provider/xai/src/middleware";
import { XAI_RATE_LIMITS } from "../../packages/provider/xai/src/rate-limits";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

async function delay(ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
}

describe("createRateLimiter", () => {
  it("should reject after dispose", async () => {
    const limiter = createRateLimiter({ rpm: 1 });
    const fn = vi.fn().mockResolvedValue("ok");
    const wrapped = withRateLimit(fn, limiter);

    limiter.dispose();

    await expect(wrapped("req")).rejects.toThrow("RateLimiter is disposed");
  });

  it("should reject all queued requests on dispose", async () => {
    const limiter = createRateLimiter({ concurrent: 1 });
    let resolveFirst: () => void;
    const firstCall = new Promise<string>((resolve) => {
      resolveFirst = () => resolve("first");
    });
    const fn = vi.fn().mockReturnValueOnce(firstCall).mockResolvedValue("ok");
    const wrapped = withRateLimit(fn, limiter);

    // First call acquires the slot
    const p1 = wrapped("req1");

    // Wait for the first call to be in-flight
    await delay(5);

    // Second call queues
    const p2 = wrapped("req2");

    expect(limiter.active).toBe(1);
    expect(limiter.queued).toBe(1);

    limiter.dispose();

    await expect(p2).rejects.toThrow("RateLimiter disposed");

    // Resolve the first to clean up
    resolveFirst!();
    await expect(p1).resolves.toBe("first");
  });
});

describe("RPM limiting", () => {
  it("should queue requests beyond RPM limit", async () => {
    const limiter = createRateLimiter({ rpm: 2, maxQueueMs: 100 });
    const fn = vi.fn().mockResolvedValue("ok");
    const wrapped = withRateLimit(fn, limiter);

    // First 2 go through immediately
    await wrapped("req1");
    await wrapped("req2");

    expect(fn).toHaveBeenCalledTimes(2);

    // Third should queue and timeout since window won't slide in 100ms
    const p3 = wrapped("req3");
    const assertion = expect(p3).rejects.toThrow("Rate limit queue timeout");
    await delay(101);
    await assertion;
  });
});

describe("AbortSignal", () => {
  it("should reject immediately if signal already aborted", async () => {
    const limiter = createRateLimiter({ concurrent: 1 });
    const blocker = new Promise<string>(() => {});
    const fn = vi.fn().mockReturnValueOnce(blocker).mockResolvedValue("ok");
    const wrapped = withRateLimit(fn, limiter);

    // Fill the slot
    wrapped("req1");

    await delay(5);

    const controller = new AbortController();
    controller.abort();

    await expect(wrapped("req2", controller.signal)).rejects.toThrow(
      "Rate limit queue aborted"
    );

    limiter.dispose();
  });

  it("should cancel queued request when signal aborts", async () => {
    const limiter = createRateLimiter({ concurrent: 1 });
    let resolveFirst: (v: string) => void;
    const firstCall = new Promise<string>((resolve) => {
      resolveFirst = resolve;
    });
    const fn = vi.fn().mockReturnValueOnce(firstCall).mockResolvedValue("ok");
    const wrapped = withRateLimit(fn, limiter);

    const p1 = wrapped("req1");

    await delay(5);

    const controller = new AbortController();
    const p2 = wrapped("req2", controller.signal);

    await delay(5);
    expect(limiter.queued).toBe(1);

    controller.abort();

    await expect(p2).rejects.toThrow("Rate limit queue aborted");
    expect(limiter.queued).toBe(0);

    resolveFirst!("done");
    await p1;
  });
});

describe("shared limiter", () => {
  it("should share state across multiple wrapped functions", async () => {
    const limiter = createRateLimiter({ concurrent: 2 });
    const resolvers: Array<(v: string) => void> = [];
    const fn1 = vi.fn().mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          resolvers.push(resolve);
        })
    );
    const fn2 = vi.fn().mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          resolvers.push(resolve);
        })
    );
    const wrapped1 = withRateLimit(fn1, limiter);
    const wrapped2 = withRateLimit(fn2, limiter);

    const p1 = wrapped1("a");
    const p2 = wrapped2("b");

    await delay(5);

    expect(limiter.active).toBe(2);

    // Third call on either wrapper should queue
    const p3 = wrapped1("c");

    await delay(5);
    expect(limiter.queued).toBe(1);

    resolvers[0]("done");
    await p1;

    await delay(5);
    expect(limiter.queued).toBe(0);
    expect(limiter.active).toBe(2);

    resolvers[1]("done");
    resolvers[2]("done");
    await Promise.all([p2, p3]);
  });
});

describe("XAI_RATE_LIMITS", () => {
  it("should have correct tier presets", () => {
    expect(XAI_RATE_LIMITS.free).toEqual({ rpm: 5, concurrent: 2 });
    expect(XAI_RATE_LIMITS.tier1).toEqual({ rpm: 60, concurrent: 10 });
    expect(XAI_RATE_LIMITS.tier2).toEqual({ rpm: 200, concurrent: 25 });
    expect(XAI_RATE_LIMITS.tier3).toEqual({ rpm: 500, concurrent: 50 });
    expect(XAI_RATE_LIMITS.tier4).toEqual({ rpm: 1000, concurrent: 100 });
  });
});
