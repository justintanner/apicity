import { describe, it, expect } from "vitest";
import {
  buildQuery,
  extractVideoId,
  decodeHtmlEntities,
  parseTranscriptXml,
} from "../../packages/provider/youtube/src/youtube";

describe("buildQuery", () => {
  it("returns empty string for empty params", () => {
    expect(buildQuery({})).toBe("");
  });
});

describe("extractVideoId", () => {
  it("returns null for empty string", () => {
    expect(extractVideoId("")).toBe(null);
  });
});

describe("decodeHtmlEntities", () => {
  it("decodes &quot;", () => {
    expect(decodeHtmlEntities("&quot;hello&quot;")).toBe('"hello"');
  });

  it("decodes &amp;", () => {
    expect(decodeHtmlEntities("A &amp; B")).toBe("A & B");
  });

  it("decodes &lt; and &gt;", () => {
    expect(decodeHtmlEntities("&lt;tag&gt;")).toBe("<tag>");
  });

  it("decodes &#39;", () => {
    expect(decodeHtmlEntities("It&#39;s great")).toBe("It's great");
  });

  it("decodes &#x27;", () => {
    expect(decodeHtmlEntities("It&#x27;s great")).toBe("It's great");
  });

  it("decodes &apos;", () => {
    expect(decodeHtmlEntities("It&apos;s great")).toBe("It's great");
  });

  it("decodes multiple entities", () => {
    expect(
      decodeHtmlEntities("&quot;A&quot; &amp; &lt;B&gt; &apos;C&apos;")
    ).toBe("\"A\" & <B> 'C'");
  });

  it("returns plain text unchanged", () => {
    expect(decodeHtmlEntities("hello world")).toBe("hello world");
  });
});

describe("parseTranscriptXml", () => {
  it("parses single transcript segment", () => {
    const xml = '<text start="1.23" dur="4.56">Hello world</text>';
    const result = parseTranscriptXml(xml);
    expect(result).toEqual([
      { start: 1.23, duration: 4.56, text: "Hello world" },
    ]);
  });

  it("parses multiple transcript segments", () => {
    const xml =
      '<text start="0.0" dur="2.0">First</text><text start="2.0" dur="3.0">Second</text>';
    const result = parseTranscriptXml(xml);
    expect(result).toEqual([
      { start: 0, duration: 2, text: "First" },
      { start: 2, duration: 3, text: "Second" },
    ]);
  });

  it("returns empty array for empty XML", () => {
    expect(parseTranscriptXml("")).toEqual([]);
  });

  it("returns empty array when no text elements", () => {
    expect(parseTranscriptXml("<root><other/></root>")).toEqual([]);
  });

  it("decodes HTML entities in text", () => {
    const xml = '<text start="1.0" dur="2.0">A &amp; B</text>';
    const result = parseTranscriptXml(xml);
    expect(result).toEqual([{ start: 1, duration: 2, text: "A & B" }]);
  });

  it("handles text with extra attributes on element", () => {
    const xml = '<text start="5.0" dur="1.0" some-attr="value">Content</text>';
    const result = parseTranscriptXml(xml);
    expect(result).toEqual([{ start: 5, duration: 1, text: "Content" }]);
  });
});
