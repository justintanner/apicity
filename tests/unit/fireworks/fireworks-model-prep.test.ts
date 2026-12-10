import { afterEach, describe, expect, it, vi } from "vitest";
import { createFireworks } from "@apicity/fireworks";

function createJsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
    },
  });
}

describe("fireworks dataset upload validation", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("posts validateUpload to the dataset-specific endpoint and defaults to an empty payload", async () => {
    const mockFetch = vi.fn().mockResolvedValue(createJsonResponse({}));
    const provider = createFireworks({
      apiKey: "fw-test-key",
      fetch: mockFetch,
    });

    await provider.inference.v1.accounts.datasets.validateUpload(
      "acct-123",
      "dataset-456"
    );

    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [url, init] = mockFetch.mock.calls[0];

    expect(url).toBe(
      "https://api.fireworks.ai/v1/accounts/acct-123/datasets/dataset-456:validateUpload"
    );
    expect(init).toMatchObject({
      method: "POST",
      headers: {
        Authorization: "Bearer fw-test-key",
        "Content-Type": "application/json",
      },
      body: "{}",
    });
  });
});
