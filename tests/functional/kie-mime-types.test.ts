// Tests for Kie MIME type utilities — pure functions, no API calls
import { describe, it, expect } from "vitest";
import { createKie } from "../../packages/provider/kie/src/kie";

describe("kie inferMimeType", () => {
  // Helper to create a mock fetch that returns a fresh Response each call
  const mockFetch = (responseFactory: () => Response): typeof fetch => {
    return (): Promise<Response> => Promise.resolve(responseFactory());
  };

  it("throws error for filename without extension", async () => {
    const p = createKie({
      apiKey: "test",
      fetch: mockFetch(() => new Response("", { status: 200 })),
    });
    const file = new Blob(["test content"]);
    await expect(
      p.post.api.fileStreamUpload({
        file,
        filename: "noextension",
        uploadPath: "uploads",
      })
    ).rejects.toThrow(/Cannot determine MIME type/);
  });
});

describe("kie fileBase64Upload with inferMimeType", () => {
  const mockFetch = (responseFactory: () => Response): typeof fetch => {
    return (): Promise<Response> => Promise.resolve(responseFactory());
  };

  const successResponse = () =>
    new Response(JSON.stringify({ data: { downloadUrl: "http://test" } }), {
      status: 200,
    });

  it("proceeds without mimeType when not provided for base64 uploads", async () => {
    const p = createKie({
      apiKey: "test",
      fetch: mockFetch(successResponse),
    });
    // For base64 uploads, if mimeType is not provided, it just omits it
    await expect(
      p.post.api.fileBase64Upload({
        base64Data: "aGVsbG8=",
        uploadPath: "uploads",
      })
    ).resolves.toBeDefined();
  });
});
