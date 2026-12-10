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
});
