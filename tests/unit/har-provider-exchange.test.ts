import { describe, expect, it } from "vitest";
import { entryToProviderExchange, type HarEntry } from "@apicity/har";

describe("entryToProviderExchange", () => {
  it("tolerates a response with no headers or content", () => {
    const bare = {
      request: { method: "GET", url: "https://api.openai.com/v1/models" },
      response: { status: 204 },
    } as unknown as HarEntry;
    const exchange = entryToProviderExchange(bare);
    expect(exchange.responseHeaders).toEqual({});
    expect(exchange.responseBody).toBeNull();
  });

  it("recognizes Google us and eu multi-region rep hosts without matching unrelated rep hosts", () => {
    for (const url of [
      "https://aiplatform.us.rep.googleapis.com/v1/projects/p/locations/us/publishers/google/models/gemini-transcribe-1:generateContent",
      "https://aiplatform.eu.rep.googleapis.com/v1/projects/p/locations/eu/publishers/google/models/gemini-transcribe-1:generateContent",
    ]) {
      const exchange = entryToProviderExchange({
        request: { method: "POST", url },
        response: { status: 200 },
      } as unknown as HarEntry);
      expect(exchange.provider).toBe("google");
    }

    for (const url of [
      "https://evil.rep.googleapis.com/v1/projects/p/locations/us/publishers/google/models/gemini-transcribe-1:generateContent",
      "https://aiplatform.ap.rep.googleapis.com/v1/projects/p/locations/ap/publishers/google/models/gemini-transcribe-1:generateContent",
    ]) {
      const exchange = entryToProviderExchange({
        request: { method: "POST", url },
        response: { status: 200 },
      } as unknown as HarEntry);
      expect(exchange.provider).toBe("");
    }
  });
});
