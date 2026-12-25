import { Project, SyntaxKind, type Node } from "ts-morph";
import { describe, expect, it } from "vitest";

import { createFireworks } from "../../packages/provider/fireworks/src/index";
import { FireworksSFTResumeRequestSchema } from "../../packages/provider/fireworks/src/zod";
import {
  SCHEMA_REQUIRED_METHODS,
  endpointHasSchema,
  endpointTakesRequest,
  staticConfirmSchema,
  typeHasSchema,
} from "../../scripts/lib/endpoint-convention.mjs";

function makeEndpointFixture(code: string, fullUrl: string | null) {
  const project = new Project({
    useInMemoryFileSystem: true,
    compilerOptions: { strict: true, target: 99 },
  });
  const sf = project.createSourceFile("fixture.ts", code);
  const obj = sf
    .getVariableDeclarationOrThrow("api")
    .getInitializerIfKindOrThrow(SyntaxKind.ObjectLiteralExpression);
  const propNode = obj.getPropertyOrThrow("ep");
  let leafNode: Node | undefined = propNode.getFirstDescendantByKind(
    SyntaxKind.ArrowFunction
  );
  if (!leafNode) {
    leafNode = propNode.getFirstDescendantByKind(SyntaxKind.FunctionExpression);
  }
  if (!leafNode) {
    leafNode = sf.getFirstDescendantByKind(SyntaxKind.FunctionDeclaration);
  }
  return {
    provider: "fixture",
    dotPath: "v1.ep",
    method: "POST",
    fullUrl,
    propNode,
    commentNode: propNode,
    leafNode,
  };
}

describe("endpoint schema convention helpers", () => {
  it("enforces schemas on POST, PUT, and PATCH (not GET or DELETE)", () => {
    expect([...SCHEMA_REQUIRED_METHODS].sort()).toEqual([
      "PATCH",
      "POST",
      "PUT",
    ]);
  });

  it("treats { schema: undefined } and { schema: void 0 } as having no schema", () => {
    const withUndefined = makeEndpointFixture(
      `
      const api = {
        ep: Object.assign(async (_id: string) => {}, { schema: undefined }),
      };
      `,
      "https://api.example.com/v1/items/{_id}/cancel"
    );
    expect(staticConfirmSchema(withUndefined)).toBe(false);
    expect(typeHasSchema(withUndefined)).toBe(false);
    expect(endpointHasSchema(withUndefined)).toBe(false);

    const withVoid = makeEndpointFixture(
      `
      const api = {
        ep: Object.assign(async () => {}, { schema: void 0 }),
      };
      `,
      "https://api.example.com/v1/items/cancel"
    );
    expect(staticConfirmSchema(withVoid)).toBe(false);
    expect(typeHasSchema(withVoid)).toBe(false);
    expect(endpointHasSchema(withVoid)).toBe(false);
  });

  it("recognizes a real attached schema", () => {
    const withSchema = makeEndpointFixture(
      `
      const MySchema = { safeParse: (_x: unknown) => ({ success: true }) };
      const api = {
        ep: Object.assign(async (_req: { name: string }) => {}, { schema: MySchema }),
      };
      `,
      "https://api.example.com/v1/items"
    );
    expect(staticConfirmSchema(withSchema)).toBe(true);
    expect(typeHasSchema(withSchema)).toBe(true);
    expect(endpointHasSchema(withSchema)).toBe(true);
  });

  it("distinguishes body-less endpoints from request-taking endpoints", () => {
    const noArgs = makeEndpointFixture(
      `
      const api = {
        ep: async (_signal?: AbortSignal) => {},
      };
      `,
      "https://api.example.com/v1/heartbeats"
    );
    expect(endpointTakesRequest(noArgs)).toBe(false);

    const pathOnly = makeEndpointFixture(
      `
      const api = {
        ep: async (batchId: string, signal?: AbortSignal) => {},
      };
      `,
      "https://api.example.com/v1/batches/{batchId}:cancel"
    );
    expect(endpointTakesRequest(pathOnly)).toBe(false);

    const pathOnlyFromComment = makeEndpointFixture(
      `
      const api = {
        // POST https://api.example.com/v1/uploads/{id}/finalize
        // Docs: https://docs.example.com/uploads
        ep: async (id: string, signal?: AbortSignal) => {},
      };
      `,
      null
    );
    expect(endpointTakesRequest(pathOnlyFromComment)).toBe(false);

    const withBody = makeEndpointFixture(
      `
      const api = {
        ep: async (batchId: string, req: { items: string[] }, signal?: AbortSignal) => {},
      };
      `,
      "https://api.example.com/v1/batches/{batchId}/requests"
    );
    expect(endpointTakesRequest(withBody)).toBe(true);

    const withOptionalBody = makeEndpointFixture(
      `
      const api = {
        ep: async (collectionId: string, fileId: string, req?: { team_id?: string }, signal?: AbortSignal) => {},
      };
      `,
      "https://api.example.com/v1/collections/{collectionId}/documents/{fileId}"
    );
    expect(endpointTakesRequest(withOptionalBody)).toBe(true);

    const withPositionalUpload = makeEndpointFixture(
      `
      const api = {
        ep: async (file: Blob, filename: string, purpose?: string, signal?: AbortSignal) => {},
      };
      `,
      "https://api.example.com/v1/files"
    );
    expect(endpointTakesRequest(withPositionalUpload)).toBe(true);

    const withOptionalHeadersUnion = makeEndpointFixture(
      `
      interface L1Headers { address: string; signature: string; timestamp: string | number; }
      const api = {
        ep: async (headersOrSignal?: L1Headers | AbortSignal, signal?: AbortSignal) => {},
      };
      `,
      "https://api.example.com/auth/api-key"
    );
    expect(endpointTakesRequest(withOptionalHeadersUnion)).toBe(true);
  });
});

describe("Fireworks SFT resume schema", () => {
  it("attaches FireworksSFTResumeRequestSchema on post and flat namespaces", () => {
    const fw = createFireworks({ apiKey: "fw-test-key" });
    expect(
      fw.post.inference.v1.accounts.supervisedFineTuningJobs.resume.schema
    ).toBe(FireworksSFTResumeRequestSchema);
    expect(
      fw.inference.v1.accounts.supervisedFineTuningJobs.resume.schema
    ).toBe(FireworksSFTResumeRequestSchema);
  });

  it("validates accountId and jobId", () => {
    expect(
      FireworksSFTResumeRequestSchema.safeParse({
        accountId: "acct-1",
        jobId: "job-1",
      }).success
    ).toBe(true);
    expect(
      FireworksSFTResumeRequestSchema.safeParse({
        accountId: "",
        jobId: "job-1",
      }).success
    ).toBe(false);
    expect(
      FireworksSFTResumeRequestSchema.safeParse({
        accountId: "acct-1",
      }).success
    ).toBe(false);
  });
});
