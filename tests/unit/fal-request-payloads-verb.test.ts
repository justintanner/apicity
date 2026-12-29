import { describe, expect, it } from "vitest";

import { createFal } from "../../packages/provider/fal/src/fal";
import { FalError } from "../../packages/provider/fal/src/types";
import type { FalProvider } from "../../packages/provider/fal/src/types";

interface SentRequest {
  url: string;
  method: string | undefined;
  headers: Headers;
}

interface RecordingProvider {
  fal: FalProvider;
  sent: SentRequest[];
}

function recordingProvider(): RecordingProvider {
  const sent: SentRequest[] = [];
  const recordRequest: typeof fetch = async (input, init) => {
    sent.push({
      url: String(input),
      method: init?.method,
      headers: new Headers(init?.headers),
    });
    return Response.json({ cdn_delete_results: [] });
  };
  return {
    fal: createFal({ apiKey: "fal-test-key", fetch: recordRequest }),
    sent,
  };
}

const PAYLOADS_URL = "https://api.fal.ai/v1/models/requests/req-1/payloads";

describe("fal stored request payloads", () => {
  it("sends nothing from the GET name, which used to erase them", async () => {
    const { fal, sent } = recordingProvider();

    const refused = fal.get.v1.models.requests.payloads({
      request_id: "req-1",
    });

    await expect(refused).rejects.toBeInstanceOf(FalError);
    await expect(refused).rejects.toMatchObject({
      status: 405,
      message: expect.stringContaining("v1.models.requests.payloads"),
    });
    expect(sent).toEqual([]);
  });

  it.each([
    ["v1", (fal: FalProvider) => fal.v1.models.requests.payloads],
    ["delete.v1", (fal: FalProvider) => fal.delete.v1.models.requests.payloads],
  ])("erases them with DELETE from %s", async (_name, payloadsOf) => {
    const { fal, sent } = recordingProvider();

    await payloadsOf(fal)({ request_id: "req-1", idempotency_key: "once" });

    expect(sent.map(({ url, method }) => ({ url, method }))).toEqual([
      { url: PAYLOADS_URL, method: "DELETE" },
    ]);
    expect(sent[0].headers.get("Idempotency-Key")).toBe("once");
  });

  it("still lists requests by endpoint with GET", async () => {
    const { fal, sent } = recordingProvider();

    await fal.get.v1.models.requests.byEndpoint({
      endpoint_id: "fal-ai/flux/dev",
    });

    expect(sent.map(({ url, method }) => ({ url, method }))).toEqual([
      {
        url: "https://api.fal.ai/v1/models/requests/by-endpoint?endpoint_id=fal-ai%2Fflux%2Fdev",
        method: "GET",
      },
    ]);
  });
});
