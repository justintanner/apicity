// Tests for Fal middleware functions — pure HOFs, no API calls
// Tests withRetry and withFallback from the Fal provider middleware
import { describe, it, expect, vi } from "vitest";
import {
  withRetry,
  withFallback,
} from "../../packages/provider/fal/src/middleware";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

async function runWithFakeTimers<T>(action: () => Promise<T>): Promise<T> {
  const result = action();
  result.catch(() => {});
  await vi.runAllTimersAsync();
  await Promise.resolve();
  return await result;
}

describe("withRetry", () => {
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
    // Default: retries=2, baseMs=300, factor=2, jitter=true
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

  it("should treat errors with null status as transient", async () => {
    let calls = 0;
    const fn = async () => {
      calls++;
      if (calls < 2) throw Object.assign(new Error("fail"), { status: null });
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

  it("should not call onFallback when first function succeeds", async () => {
    const errors: Array<{ error: unknown; index: number }> = [];
    const fn1 = async () => "success";
    const fn2 = async () => "backup";
    const fb = withFallback([fn1, fn2], {
      onFallback: (error, index) => errors.push({ error, index }),
    });
    expect(await fb(null)).toBe("success");
    expect(errors).toHaveLength(0);
  });
});
