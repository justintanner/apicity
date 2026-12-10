import { describe, it, expect } from "vitest";

import {
  withRetry,
  type RetryOptions,
  type FallbackOptions,
} from "../../packages/provider/fireworks/src/middleware";

describe("withRetry", () => {
  it("should use default retry options when not specified", async () => {
    let calls = 0;
    const fn = async (_req: null) => {
      calls++;
      if (calls < 2) throw Object.assign(new Error("fail"), { status: 500 });
      return "ok";
    };
    const retried = withRetry(fn); // uses defaults
    expect(await retried(null)).toBe("ok");
    expect(calls).toBe(2);
  });

  it("should treat errors without status as transient", async () => {
    let calls = 0;
    const fn = async (_req: null) => {
      calls++;
      if (calls < 2) throw new Error("network error");
      return "ok";
    };
    const retried = withRetry(fn, { retries: 2, baseMs: 1, jitter: false });
    expect(await retried(null)).toBe("ok");
    expect(calls).toBe(2);
  });

  it("should treat statusCode property as status", async () => {
    let calls = 0;
    const fn = async (_req: null) => {
      calls++;
      if (calls < 2)
        throw Object.assign(new Error("server error"), { statusCode: 500 });
      return "ok";
    };
    const retried = withRetry(fn, { retries: 2, baseMs: 1, jitter: false });
    expect(await retried(null)).toBe("ok");
    expect(calls).toBe(2);
  });

  it("should treat code property as status", async () => {
    let calls = 0;
    const fn = async (_req: null) => {
      calls++;
      if (calls < 2)
        throw Object.assign(new Error("server error"), { code: 500 });
      return "ok";
    };
    const retried = withRetry(fn, { retries: 2, baseMs: 1, jitter: false });
    expect(await retried(null)).toBe("ok");
    expect(calls).toBe(2);
  });
});

describe("RetryOptions type", () => {
  it("accepts all retry options", () => {
    const opts: RetryOptions = {
      retries: 5,
      baseMs: 100,
      factor: 3,
      jitter: true,
    };
    expect(opts.retries).toBe(5);
    expect(opts.baseMs).toBe(100);
    expect(opts.factor).toBe(3);
    expect(opts.jitter).toBe(true);
  });

  it("accepts partial retry options", () => {
    const opts: RetryOptions = {
      retries: 3,
    };
    expect(opts.retries).toBe(3);
  });

  it("accepts empty retry options", () => {
    const opts: RetryOptions = {};
    expect(opts).toEqual({});
  });
});

describe("FallbackOptions type", () => {
  it("accepts onFallback callback", () => {
    const onFallback = (_error: unknown, _index: number) => {};
    const opts: FallbackOptions = {
      onFallback,
    };
    expect(opts.onFallback).toBe(onFallback);
  });

  it("accepts empty fallback options", () => {
    const opts: FallbackOptions = {};
    expect(opts).toEqual({});
  });
});
