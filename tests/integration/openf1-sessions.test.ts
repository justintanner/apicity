import { describe, expect, it } from "vitest";

import { createOpenF1 } from "@apicity/openf1";

describe("openf1 sessions", () => {
  it("returns typed CSV text when csv=true", async () => {
    const requests: Array<{ url: string; method?: string }> = [];
    const openf1 = createOpenF1({
      fetch: async (input, init) => {
        requests.push({ url: String(input), method: init?.method });
        return new Response("session_key,session_name\n9140,Sprint\n", {
          headers: { "content-type": "text/csv" },
        });
      },
    });

    const result = await openf1.v1.sessions({
      csv: true,
      year: 2023,
    });

    expect(result).toBe("session_key,session_name\n9140,Sprint\n");
    const url = new URL(requests[0].url);
    expect(url.searchParams.get("csv")).toBe("true");
    expect(url.searchParams.get("year")).toBe("2023");
  });
});
