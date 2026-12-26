import { describe, expect, it } from "vitest";
import { createAlibaba } from "@apicity/alibaba";

// The README tells a `happywan-prime-us` caller to set `baseURL` to the US
// (Virginia) workspace origin. This checks the requests that builds. It makes
// no claim about what Alibaba answers: there is no recorded call for this id.
describe("alibaba workspace host", () => {
  it("submits and polls on the workspace origin passed as baseURL", async () => {
    const calls: { url: string; init: RequestInit | undefined }[] = [];
    const provider = createAlibaba({
      apiKey: "us-key",
      baseURL: "https://ws-example.us-east-1.maas.aliyuncs.com",
      fetch: async (input, init) => {
        calls.push({ url: String(input), init });
        return new Response("{}", {
          headers: { "content-type": "application/json" },
        });
      },
    });

    const request = {
      model: "happywan-prime-us" as const,
      input: { prompt: "A red cube slowly rotates on a white table" },
      parameters: { resolution: "480P" as const, duration: 2 },
    };
    await provider.post.api.v1.services.aigc.videoGeneration.videoSynthesis(
      request
    );
    await provider.get.api.v1.tasks("task-id");

    expect(calls.map((call) => [call.init?.method, call.url])).toEqual([
      [
        "POST",
        "https://ws-example.us-east-1.maas.aliyuncs.com/api/v1/services/aigc/video-generation/video-synthesis",
      ],
      [
        "GET",
        "https://ws-example.us-east-1.maas.aliyuncs.com/api/v1/tasks/task-id",
      ],
    ]);
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual(request);
    for (const call of calls) {
      expect(new Headers(call.init?.headers).get("authorization")).toBe(
        "Bearer us-key"
      );
    }
    expect(new Headers(calls[0]?.init?.headers).get("x-dashscope-async")).toBe(
      "enable"
    );
  });
});
