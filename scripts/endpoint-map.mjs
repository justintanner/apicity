#!/usr/bin/env node
import { loadProject, walkAllEndpoints } from "./lib/endpoint-walk.mjs";
import { parseEndpointComment } from "./check-endpoint-comments.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUT_PATH = path.join(__dirname, "endpoint-docs.tsv");

async function main() {
  const project = loadProject();
  const rows = [];
  const seen = new Set();
  for await (const ep of walkAllEndpoints(project)) {
    const comment = parseEndpointComment(ep.commentNode ?? ep.propNode);
    const method = ep.method ?? comment?.method ?? "?";
    const fullUrl = ep.fullUrl ?? comment?.url ?? "?";
    const docsUrl = comment?.docsUrl ?? "";
    const key = `${ep.provider}\t${ep.dotPath}\t${method}\t${fullUrl}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({
      provider: ep.provider,
      dotPath: ep.dotPath,
      method,
      fullUrl,
      docsUrl,
    });
  }
  rows.sort((a, b) => {
    if (a.provider !== b.provider) return a.provider < b.provider ? -1 : 1;
    if (a.dotPath !== b.dotPath) return a.dotPath < b.dotPath ? -1 : 1;
    if (a.method !== b.method) return a.method < b.method ? -1 : 1;
    return 0;
  });

  // Preserve existing docsUrl values from an existing TSV.
  const existing = new Map();
  if (fs.existsSync(OUT_PATH)) {
    const text = fs.readFileSync(OUT_PATH, "utf8");
    const lines = text.split("\n").filter(Boolean);
    for (let i = 1; i < lines.length; i++) {
      const [provider, dotPath, , , docsUrl] = lines[i].split("\t");
      existing.set(`${provider}\t${dotPath}`, docsUrl ?? "");
    }
  }

  const header = ["provider", "dotPath", "method", "fullUrl", "docsUrl"].join(
    "\t"
  );
  const body = rows
    .map((r) => {
      const key = `${r.provider}\t${r.dotPath}`;
      const prev = existing.get(key);
      const docs = prev && prev.length > 0 ? prev : r.docsUrl;
      return [r.provider, r.dotPath, r.method, r.fullUrl, docs].join("\t");
    })
    .join("\n");

  // Fail if any row is missing a method or fullUrl so `?` cannot ship.
  const missing = rows.filter((r) => r.method === "?" || r.fullUrl === "?");
  if (missing.length > 0) {
    console.error(`\n${missing.length} endpoints with missing method/URL:`);
    for (const r of missing.slice(0, 30)) {
      console.error(
        `  ${r.provider}.${r.dotPath}  method=${r.method}  url=${r.fullUrl}`
      );
    }
    if (missing.length > 30) {
      console.error(`  ... +${missing.length - 30} more`);
    }
    process.exit(1);
  }

  fs.writeFileSync(OUT_PATH, header + "\n" + body + "\n");

  // Print a summary
  const counts = new Map();
  for (const r of rows) {
    counts.set(r.provider, (counts.get(r.provider) ?? 0) + 1);
  }
  console.log(
    `Wrote ${rows.length} endpoints to ${path.relative(process.cwd(), OUT_PATH)}`
  );
  for (const [p, n] of [...counts.entries()].sort()) {
    console.log(`  ${p}: ${n}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
