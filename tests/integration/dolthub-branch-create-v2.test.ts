import { afterEach, describe, expect, it } from "vitest";
import {
  createDoltHub,
  DoltHubError,
  DoltHubV2BranchCreateRequestSchema,
} from "@apicity/dolthub";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("dolthub v2 branch create", () => {
  it("omits the Authorization header when no apiToken is set", async () => {
    let capturedHeaders: Record<string, string> = {};
    const provider = createDoltHub({
      fetch: async (_url, init) => {
        capturedHeaders = (init?.headers as Record<string, string>) ?? {};
        return new Response(
          JSON.stringify({
            data: {
              name: "b",
              head_commit_sha: "s",
              last_updated_at: "t",
            },
            meta: {},
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    await provider.api.v2.databases.branches.create({
      owner: "dolthub",
      database: "ip-to-country",
      name: "b",
      from: { branch: "main" },
    });

    expect(capturedHeaders.authorization).toBeUndefined();
  });

  it("validates the request body via the exported zod schema", () => {
    // The `from` field is a discriminated union: exactly one of branch/commit.
    expect(
      DoltHubV2BranchCreateRequestSchema.safeParse({
        owner: "dolthub",
        database: "ip-to-country",
        name: "feature-x",
        from: { branch: "main" },
      }).success
    ).toBe(true);
    expect(
      DoltHubV2BranchCreateRequestSchema.safeParse({
        owner: "dolthub",
        database: "ip-to-country",
        name: "feature-x",
        from: { commit: "vt1u8gdsovtj0qq2qmd6he7n5o4mq2qm" },
      }).success
    ).toBe(true);
    // A `from` object with neither branch nor commit is rejected.
    expect(
      DoltHubV2BranchCreateRequestSchema.safeParse({
        owner: "dolthub",
        database: "ip-to-country",
        name: "feature-x",
        from: { nonsense: "x" },
      }).success
    ).toBe(false);
  });
});

describe("dolthub v2 branch create integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("surfaces the live 401 problem-details for an unauthenticated create", async () => {
    ctx = setupPolly("dolthub/branch-create-unauthenticated");
    // No apiToken: the live v2 endpoint returns an RFC 9457 problem-details 401
    // without mutating anything. This exercises the real v2 transport + the
    // problem-details -> DoltHubError mapping end-to-end against DoltHub.
    const provider = createDoltHub();
    let capturedError: unknown;
    try {
      await provider.api.v2.databases.branches.create({
        owner: "dolthub",
        database: "ip-to-country",
        name: "apicity-branch-probe",
        from: { branch: "main" },
      });
    } catch (err) {
      capturedError = err;
    }
    expect(capturedError).toBeInstanceOf(DoltHubError);
    const err = capturedError as DoltHubError;
    expect(err.status).toBe(401);
    expect(err.code).toBe("UNAUTHENTICATED");
    expect(err.title).toBeTruthy();
  });
});
