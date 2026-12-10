import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  classifyEndpoint,
  endpointBilling,
  estimateEndpoint,
} from "@apicity/cost";

const estimate = (method: string, dotPath: string, payload = {}) =>
  estimateEndpoint({ provider: "s3", method, dotPath, payload });
const exceptions = [
  "POST objects.restore",
  "POST objects.selectContent",
  "POST objectLambda.writeGetObjectResponse",
  "GET buckets.createSession",
  "POST buckets.createMetadataConfiguration",
  "POST buckets.createMetadataTableConfiguration",
  "PUT buckets.updateMetadataInventoryTable",
  "PUT buckets.updateMetadataJournalTable",
];

describe("AWS S3 request classes", () => {
  it.each([
    [{ region: "eu-west-1" }, "region"],
    [{ region: null }, "region"],
    [{ storageClass: "GLACIER" }, "storageClass"],
    [{ storageClass: "EXPRESS_ONEZONE" }, "storageClass"],
    [{ storageClass: null }, "storageClass"],
  ])("fails closed on unsupported settings %j", (payload, field) => {
    const result = estimate("PUT", "objects.put", payload);
    expect(result.status).toBe("unavailable");
    expect(result.breakdown.perUnitUsd).toBeUndefined();
    expect(result.warnings.join(" ")).toContain(field);
  });

  it("pins all 112 rows, the eight exceptions and the sub-cent tier exception", () => {
    const rows = readFileSync("scripts/endpoint-docs.tsv", "utf8")
      .trim()
      .split("\n")
      .slice(1)
      .map((line) => line.split("\t"))
      .filter(([provider]) => provider === "s3");
    expect(rows).toHaveLength(112);
    const unpriced: string[] = [];
    for (const [, path, method] of rows) {
      const result = estimate(method, path);
      expect(result.warnings.join(" ")).toContain(
        "storage, egress and non-AWS endpoints are excluded"
      );
      if (endpointBilling("s3", method, path).kind === "unpriced") {
        unpriced.push(`${method} ${path}`);
      } else {
        expect(["priced", "zero"]).toContain(result.status);
        expect(result.usd).toBeLessThan(0.01);
        expect(classifyEndpoint("s3", method, path)).toBe("cheap");
      }
    }
    expect(unpriced.sort()).toEqual([...exceptions].sort());
  });
});
