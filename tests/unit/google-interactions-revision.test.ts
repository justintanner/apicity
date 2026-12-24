import { describe, expect, it } from "vitest";
import { createGoogle } from "@apicity/google";

// Lyria calls without this header came back with no steps (ac-2hzgx7). The
// recorded Omni calls got steps without it, so other models are sent none.
async function sentRevision(
  request: { model: string } | { agent: string }
): Promise<string | null> {
  let headers = new Headers();
  const google = createGoogle({
    apiKey: "",
    oauthToken: "test-oauth-token",
    fetch: async (_input, init) => {
      headers = new Headers(init?.headers);
      return Response.json({ status: "completed", steps: [] });
    },
  });
  await google.v1.projects.locations.global.interactions("test-project", {
    ...request,
    store: false,
    input: "Calm solo piano instrumental",
  });
  expect(headers.get("authorization")).toBe("Bearer test-oauth-token");
  expect(headers.get("content-type")).toBe("application/json");
  return headers.get("api-revision");
}

describe("google Vertex Interactions Api-Revision header", () => {
  it.each(["lyria-3-pro-preview", "lyria-3-clip-preview"])(
    "names the steps revision for %s",
    async (model) => {
      expect(await sentRevision({ model })).toBe("2026-05-20");
    }
  );

  it.each([
    { model: "gemini-omni-1.2-flash" },
    { model: "gemini-3.8-flash" },
    { agent: "deep-research-preview-04-2026" },
  ])("sends no revision for %o", async (request) => {
    expect(await sentRevision(request)).toBeNull();
  });
});
