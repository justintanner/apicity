import { describe, expect, it } from "vitest";

import { createOpenF1, OpenF1Error } from "@apicity/openf1";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("openf1 team radio", () => {
  it("returns typed CSV text when csv=true", async () => {
    const requests: Array<{ url: string; method?: string }> = [];
    const openf1 = createOpenF1({
      fetch: async (input, init) => {
        requests.push({ url: String(input), method: init?.method });
        return new Response("date,driver_number,recording_url\n2023,11,url\n", {
          headers: { "content-type": "text/csv" },
        });
      },
    });

    const result = await openf1.v1.teamRadio({
      csv: true,
      meeting_key: "latest",
    });

    expect(result).toBe("date,driver_number,recording_url\n2023,11,url\n");
    const url = new URL(requests[0].url);
    expect(url.searchParams.get("csv")).toBe("true");
    expect(url.searchParams.get("meeting_key")).toBe("latest");
  });

  it("maps non-ok responses to OpenF1Error", async () => {
    const openf1 = createOpenF1({
      fetch: async () => jsonResponse({ detail: "No results found." }, 404),
    });

    await expect(openf1.v1.teamRadio({ session_key: 1 })).rejects.toMatchObject(
      {
        name: "OpenF1Error",
        status: 404,
        body: { detail: "No results found." },
      } satisfies Partial<OpenF1Error>
    );
  });
});
