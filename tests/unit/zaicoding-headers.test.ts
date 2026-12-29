import { expect, it } from "vitest";

import { createZaiCoding } from "@apicity/zaicoding";

// A caller's own fetch may add a header with `init.headers.set()`.
it("gives fetch a Headers object", async () => {
  const seen: Array<Record<string, string>> = [];
  const zaicoding = createZaiCoding({
    apiKey: "made-up",
    fetch: async (_input, init) => {
      const headers = init?.headers as Headers;
      headers.set("X-Trace", "1");
      seen.push(Object.fromEntries(headers));
      return Response.json({ choices: [] });
    },
  });

  await zaicoding.post.api.coding.paas.v4.chat.completions({
    model: "glm-5",
    messages: [{ role: "user", content: "x" }],
  });
  await zaicoding.get.api.monitor.usage.quota.limit();

  expect(seen).toEqual([
    {
      authorization: "Bearer made-up",
      "content-type": "application/json",
      "x-trace": "1",
    },
    {
      "accept-language": "en-US,en",
      authorization: "made-up",
      "x-trace": "1",
    },
  ]);
});
