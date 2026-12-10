// Tests for type guard functions — pure validation logic, no API calls
import { describe, it, expect } from "vitest";
import { createKimiCoding } from "../../packages/provider/kimicoding/src/kimicoding";

describe("kimicoding isAnthropicErrorBody type guard", () => {
  it("handles null response body", async () => {
    let capturedError: Error | null = null;
    const mockFetch = (): Promise<Response> => {
      return Promise.resolve(
        new Response(JSON.stringify(null), { status: 500 })
      );
    };
    const p = createKimiCoding({
      apiKey: "test",
      fetch: mockFetch as typeof fetch,
    });
    try {
      await p.get.coding.v1.models();
    } catch (err) {
      capturedError = err as Error;
    }
    expect(capturedError).not.toBeNull();
    expect(capturedError?.message).toContain("KimiCoding error: 500");
  });
});
