// Internal Vertex AI location routing shared by HTTP (google.ts) and Live
// WebSocket (realtime.ts) surfaces. Kept dependency-free so dist/src/google.js
// never imports `ws`.

export const VERTEX_LOCATION_RE = /^[a-z0-9-]+$/;

// The global endpoint has no location prefix; the us and eu multi-regions
// serve HTTP and Live traffic on their regional-endpoint (`rep`) hosts
// (`{us,eu}-aiplatform.googleapis.com` rejects HTTP with 400 Invalid hostname
// and WebSockets with 404); single regions use `{location}-aiplatform.googleapis.com`.
export function vertexLocationHost(location: string): string {
  if (location === "global") return "aiplatform.googleapis.com";
  if (location === "us" || location === "eu") {
    return `aiplatform.${location}.rep.googleapis.com`;
  }
  return `${location}-aiplatform.googleapis.com`;
}
