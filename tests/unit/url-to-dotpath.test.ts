import { describe, expect, it } from "vitest";
import {
  urlToDotPath,
  urlToDotString,
} from "../../scripts/lib/url-to-dotpath.mjs";

describe("urlToDotPath", () => {
  it("filters conventional server-script filenames from paths", () => {
    expect(
      urlToDotPath("https://tmpfiles.org/upload/index.html", {
        keepFullHostname: true,
      })
    ).toEqual(["tmpfiles", "org", "upload"]);
    expect(
      urlToDotPath("https://catbox.moe/user/API.PHP", {
        keepFullHostname: true,
      })
    ).toEqual(["catbox", "moe", "user"]);
    expect(urlToDotPath("/v1/hooks/callback.cgi")).toEqual(["v1", "hooks"]);
  });

  it("returns null for invalid or empty URLs", () => {
    expect(urlToDotPath("")).toBeNull();
    expect(urlToDotPath("not a url")).toBeNull();
    expect(urlToDotPath("ftp://example.com/v1/files")).toBeNull();
    expect(urlToDotPath(null)).toBeNull();
  });
});

describe("urlToDotString", () => {
  it("joins URL dot path segments with periods", () => {
    expect(urlToDotString("https://queue.fal.run/v1/image-to-video")).toBe(
      "queue.v1.imageToVideo"
    );
  });

  it("returns null when the URL has no dot path segments", () => {
    expect(urlToDotString("https://api.openai.com")).toBeNull();
  });
});
