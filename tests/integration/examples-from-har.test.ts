import { describe, expect, test } from "vitest";
import { createYouTube } from "@apicity/youtube";

interface EndpointExample {
  source: string;
  payload: unknown;
}

// `.example` is attached to endpoint functions at runtime (gen:examples) but
// absent from their declared types; read it through a structural cast.
const exampleOf = (endpoint: unknown): EndpointExample | undefined =>
  (endpoint as { example?: EndpointExample }).example;

// Replay-safe: no Polly, no network. These tests verify that the
// HAR-derived examples extracted by `pnpm run gen:examples` end up
// attached to endpoint functions at runtime and pass schema validation.
describe("HAR-derived examples on endpoints", () => {
  test("youtube videos.insert uses a sanitized upload example", () => {
    const client = createYouTube({ accessToken: "test-token" });
    const ex = exampleOf(client.videos.insert);

    expect(ex).toBeDefined();
    expect(ex?.source).toBe("youtube/videos-insert");
    expect(ex?.payload).toMatchObject({
      video: {
        _file: true,
        filename: "jump.mp4",
        contentType: "video/mp4",
        size: 1318021,
      },
      snippet: {
        title: "Apicity jump.mp4 test upload",
      },
      status: {
        privacyStatus: "unlisted",
      },
    });
    expect(JSON.stringify(ex?.payload)).not.toContain("Bearer");
  });
});
