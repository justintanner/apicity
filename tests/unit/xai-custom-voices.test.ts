import { describe, expect, it, vi } from "vitest";

import { createXai } from "../../packages/provider/xai/src/xai";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("xAI custom voices endpoint wiring", () => {
  it("lists and retrieves custom voices from the inference API", async () => {
    const listBody = {
      voices: [{ voice_id: "nlbqfwie", name: "Friendly Narrator" }],
      pagination_token: null,
    };
    const getBody = {
      voice_id: "voice1234",
      name: "Support Voice",
    };
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(listBody))
      .mockResolvedValueOnce(jsonResponse(getBody));
    const provider = createXai({ apiKey: "xai-test", fetch: mockFetch });

    await expect(
      provider.get.v1.customVoices({
        limit: 50,
        pagination_token: "next-page",
      })
    ).resolves.toEqual(listBody);
    await expect(provider.get.v1.customVoices("voice/1234")).resolves.toEqual(
      getBody
    );

    const [listUrl, listInit] = mockFetch.mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(listUrl).toBe(
      "https://api.x.ai/v1/custom-voices?limit=50&pagination_token=next-page"
    );
    expect(listInit.method).toBe("GET");

    const [getUrl, getInit] = mockFetch.mock.calls[1] as [string, RequestInit];
    expect(getUrl).toBe("https://api.x.ai/v1/custom-voices/voice%2F1234");
    expect(getInit.method).toBe("GET");
  });
});
