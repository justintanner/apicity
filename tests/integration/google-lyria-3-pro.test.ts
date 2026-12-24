import { describe, it, expect, afterEach } from "vitest";
import {
  getPollyMode,
  recordingExists,
  setupPolly,
  teardownPolly,
  type PollyContext,
} from "../harness";
import { mintServiceAccountAuth } from "../google-service-account";
import {
  createGoogle,
  GoogleError,
  type GoogleInteractionContent,
  type GoogleInteractionResponse,
} from "@apicity/google";

const RECORDING_MODEL_NOT_FOUND = "google/lyria-3-pro-model-not-found";
const RECORDING_INSTRUMENTAL = "google/lyria-3-pro-instrumental";
const DEFAULT_PROJECT = "apicity-youtube";

let cachedAuth: Promise<{ oauthToken: string; project: string }> | undefined;

function needsLiveRecording(recordingName: string): boolean {
  const mode = getPollyMode();
  if (mode === "record" || mode === "passthrough") return true;
  if (mode === "record-missing") return !recordingExists(recordingName);
  return false;
}

/**
 * Resolves auth BEFORE `setupPolly` is called so the OAuth2 token exchange
 * never passes through Polly or gets recorded into the HAR.
 */
async function resolveAuth(
  recordingName: string
): Promise<{ oauthToken: string; project: string }> {
  if (!needsLiveRecording(recordingName)) {
    return { oauthToken: "test-oauth-token", project: DEFAULT_PROJECT };
  }
  cachedAuth ??= mintServiceAccountAuth(DEFAULT_PROJECT);
  return cachedAuth;
}

function findInlineAudio(
  result: GoogleInteractionResponse
): Extract<GoogleInteractionContent, { type: "audio" }> | undefined {
  for (const step of result.steps ?? []) {
    if (!("content" in step) || !Array.isArray(step.content)) continue;
    for (const part of step.content) {
      if (
        part.type === "audio" &&
        typeof part.data === "string" &&
        part.data.length > 1000
      ) {
        return part;
      }
    }
  }
  return undefined;
}

describe("google Lyria 3 Pro via Vertex Interactions API (global)", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) {
      await teardownPolly(ctx);
      ctx = undefined;
    }
  });

  it("rejects a bogus Lyria model id", async () => {
    const { oauthToken, project } = await resolveAuth(
      RECORDING_MODEL_NOT_FOUND
    );
    ctx = setupPolly(RECORDING_MODEL_NOT_FOUND);
    const google = createGoogle({ apiKey: "", oauthToken, timeout: 30000 });

    let caught: unknown;
    try {
      await google.v1.projects.locations.global.interactions(project, {
        model: "lyria-3-pro-preview-bogus",
        store: false,
        input: [
          {
            type: "user_input",
            content: [
              {
                type: "text",
                text: "Calm solo piano instrumental",
              },
            ],
          },
        ],
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(GoogleError);
    expect(caught).toMatchObject({ status: 400, code: "invalid_request" });
  });

  it("generates a minimal instrumental song with lyria-3-pro-preview", async () => {
    const { oauthToken, project } = await resolveAuth(RECORDING_INSTRUMENTAL);
    ctx = setupPolly(RECORDING_INSTRUMENTAL);
    const google = createGoogle({ apiKey: "", oauthToken, timeout: 300000 });

    const result = await google.v1.projects.locations.global.interactions(
      project,
      {
        model: "lyria-3-pro-preview",
        store: false,
        input: [
          {
            type: "user_input",
            content: [
              {
                type: "text",
                text: "Calm solo piano instrumental, 20 seconds long",
              },
            ],
          },
        ],
      }
    );

    expect(result.status).toBe("completed");
    expect(result.model).toBe("lyria-3-pro-preview");
    const audio = findInlineAudio(result);
    expect(audio?.mime_type).toMatch(/^audio\//);
    expect(audio?.data?.length ?? 0).toBeGreaterThan(1000);
  }, 300000);
});
