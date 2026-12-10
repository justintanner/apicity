import { describe, expect, it } from "vitest";

import { createOpenF1, OpenF1Error } from "@apicity/openf1";
import type { OpenF1Interval } from "@apicity/openf1";

interface FetchCall {
  url: string;
  init?: RequestInit;
}

const sampleInterval: OpenF1Interval = {
  date: "2023-09-17T13:31:02.395000+00:00",
  driver_number: 1,
  gap_to_leader: 41.019,
  interval: 0.003,
  meeting_key: 1219,
  session_key: 9165,
};

function inputUrl(input: string | URL | Request): string {
  if (typeof input === "string") {
    return input;
  }
  if (input instanceof URL) {
    return input.toString();
  }
  return input.url;
}

function createJsonFetch(
  calls: FetchCall[],
  body: unknown = [sampleInterval],
  status = 200
): typeof fetch {
  return async (input, init) => {
    calls.push({ url: inputUrl(input), init });
    return new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });
  };
}

describe("openf1 intervals", () => {
  it("maps non-ok responses to OpenF1Error", async () => {
    const openf1 = createOpenF1({
      fetch: createJsonFetch([], { detail: "No results found." }, 404),
    });

    await expect(openf1.v1.intervals({ session_key: 1 })).rejects.toMatchObject(
      {
        name: "OpenF1Error",
        status: 404,
        body: { detail: "No results found." },
      } satisfies Partial<OpenF1Error>
    );
  });
});
