import crypto from "node:crypto";

export const DEFAULT_GOOGLE_CLOUD_PROJECT = "apicity-youtube";

interface ServiceAccountJson {
  client_email: string;
  private_key: string;
  token_uri: string;
  project_id?: string;
}

/**
 * Mints a Google Cloud OAuth access token from GOOGLE_SERVICE_ACCOUNT_JSON
 * (a service-account key) for live Vertex AI calls. The project is
 * GOOGLE_CLOUD_PROJECT, else the key's project_id, else `fallbackProject`.
 *
 * The token and the key never go into a recording, a transcript or a log.
 * Call this before `setupPolly` so the token exchange is not recorded.
 */
export async function mintServiceAccountAuth(
  fallbackProject: string = DEFAULT_GOOGLE_CLOUD_PROJECT
): Promise<{
  oauthToken: string;
  project: string;
}> {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) {
    throw new Error(
      "GOOGLE_SERVICE_ACCOUNT_JSON is required for live Vertex AI calls"
    );
  }
  const sa = JSON.parse(raw) as ServiceAccountJson;
  const now = Math.floor(Date.now() / 1000);
  const b64u = (obj: unknown) =>
    Buffer.from(JSON.stringify(obj)).toString("base64url");
  const header = b64u({ alg: "RS256", typ: "JWT" });
  const claim = b64u({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/cloud-platform",
    aud: sa.token_uri,
    iat: now,
    exp: now + 3600,
  });
  const signature = crypto
    .createSign("RSA-SHA256")
    .update(`${header}.${claim}`)
    .sign(sa.private_key, "base64url");

  const tokenRes = await fetch(sa.token_uri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${header}.${claim}.${signature}`,
    }),
  });
  if (!tokenRes.ok) {
    throw new Error(
      `Failed to mint Google OAuth token (${tokenRes.status}): ${await tokenRes.text()}`
    );
  }
  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  if (!tokenJson.access_token) {
    throw new Error("Google OAuth token response omitted access_token");
  }
  return {
    oauthToken: tokenJson.access_token,
    project:
      process.env.GOOGLE_CLOUD_PROJECT ?? sa.project_id ?? fallbackProject,
  };
}
