// Tests for OpenAI middleware functions — pure HOFs, no API calls
// Tests withRetry and withFallback from the OpenAI provider middleware
import { describe, it, expect } from "vitest";
import {
  withRetry,
  withFallback,
} from "../../packages/provider/openai/src/middleware";

describe("withRetry", () => {
  it("should use default retry options when not specified", async () => {
    let calls = 0;
    const fn = async () => {
      calls++;
      if (calls < 2) throw Object.assign(new Error("fail"), { status: 500 });
      return "ok";
    };
    // Default: retries=2, baseMs=300, factor=2, jitter=true
    const retried = withRetry(fn);
    expect(await retried(null)).toBe("ok");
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
    expect(await retried(null)).toBe("ok");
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
    expect(await retried(null)).toBe("ok");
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
    expect(await retried(null)).toBe("ok");
    expect(calls).toBe(2);
  });
});

describe("withFallback", () => {
  it("should throw if given empty array", () => {
    expect(() => withFallback([])).toThrow(
      "withFallback requires at least one function"
    );
  });
});
