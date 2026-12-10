import { describe, it, expect } from "vitest";
import { createDoltHub } from "@apicity/dolthub";

describe("dolthub v2 user get", () => {
  it("should issue a single Bearer GET to /api/v2/user and unwrap the envelope", async () => {
    // AC-1/AC-3: a single v2 GET with `Authorization: Bearer <token>`, no body,
    // resolving to the `{ data, meta }` envelope's unwrapped `data` payload.
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    const provider = createDoltHub({
      apiToken: "dh_test_token",
      fetch: async (url, init) => {
        capturedUrl = String(url);
        capturedInit = init;
        return new Response(
          JSON.stringify({
            data: {
              username: "taylor",
              display_name: "Taylor",
              bio: "database enthusiast",
              location: "SF",
              website_url: "https://example.com",
              profile_pic_url: "https://www.dolthub.com/avatars/taylor.png",
              email_addresses: [
                {
                  address: "taylor@example.com",
                  is_primary: true,
                  is_verified: true,
                },
              ],
            },
            meta: {},
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    const user = await provider.api.v2.user.get();

    // Envelope `data` is unwrapped into the typed user profile.
    expect(user.username).toBe("taylor");
    expect(user.display_name).toBe("Taylor");
    expect(user.email_addresses).toEqual([
      { address: "taylor@example.com", is_primary: true, is_verified: true },
    ]);

    // Parameterless GET to the v2 user path.
    expect(capturedUrl).toBe("https://www.dolthub.com/api/v2/user");
    expect(capturedInit?.method).toBe("GET");
    // GET has no request body.
    expect(capturedInit?.body).toBeUndefined();

    // v2 uses Bearer auth (not v1alpha1's `token` scheme).
    const headers = (capturedInit?.headers as Record<string, string>) ?? {};
    expect(headers.authorization).toBe("Bearer dh_test_token");
  });

  it("should omit the Authorization header when no apiToken is set", async () => {
    let capturedHeaders: Record<string, string> = {};
    const provider = createDoltHub({
      fetch: async (_url, init) => {
        capturedHeaders = (init?.headers as Record<string, string>) ?? {};
        return new Response(
          JSON.stringify({
            data: {
              username: "anon",
              display_name: "Anon",
              email_addresses: [],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    await provider.api.v2.user.get();
    expect(capturedHeaders.authorization).toBeUndefined();
  });
});
