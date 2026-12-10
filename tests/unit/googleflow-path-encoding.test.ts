// Tests for the Google Flow path-identifier encoding policy (REQ-005/AC-005).
//
// useapi.net carries `:` and `@` as significant bytes inside a path segment —
// its documented `GET /jobs/{jobId}` example is
// `/jobs/j1731859234567v-u12345-email:jo***@gmail.com-bot:google-flow`. Both
// are legal unescaped in a path segment per RFC 3986 section 3.3 (`pchar`),
// so `encodePathSegment` must preserve them while still escaping the
// characters that genuinely break path parsing.
import { describe, it, expect } from "vitest";
import { encodePathSegment } from "../../packages/provider/googleflow/src/google";

describe("encodePathSegment", () => {
  it("preserves upstream-significant characters", () => {
    expect(encodePathSegment("job:123@account")).toBe("job:123@account");
  });

  it("preserves the colons in a real character reference-id", () => {
    const ref = "user:12345-email:6a6f-character:f470f1b5-imgs:2";
    expect(encodePathSegment(ref)).toBe(ref);
  });

  it("still escapes path-breaking characters", () => {
    expect(encodePathSegment("char/ref")).toBe("char%2Fref");
    expect(encodePathSegment("with space")).toBe("with%20space");
    expect(encodePathSegment("q?a")).toBe("q%3Fa");
    expect(encodePathSegment("frag#ment")).toBe("frag%23ment");
    expect(encodePathSegment("pct%enc")).toBe("pct%25enc");
    expect(encodePathSegment("ctrl\u0001x")).toBe("ctrl%01x");
  });

  it("does not corrupt an already-escaped-looking literal", () => {
    // A literal "%3A" must survive as an escaped percent, not collapse to ":".
    expect(encodePathSegment("a%3Ab")).toBe("a%253Ab");
  });

  it("escapes non-ASCII as UTF-8", () => {
    expect(encodePathSegment("café")).toBe("caf%C3%A9");
  });
});
