/**
 * Codebase context collector and 2-step LLM prompt pipeline for future
 * text-to-image (T2I) HAR integration tests.
 *
 * Operator policy (2026-12-21): every new T2I HAR integration test should
 * depict a useful, original 3D landscape/architectural visualization grounded
 * in real data from the target provider package and/or the entire apicity
 * codebase—produced by a 2-step LLM workflow (Step 1: inspect the codebase and
 * existing T2I prompts to invent & pick a distinct 3D visualization concept;
 * Step 2: synthesize the concrete, grounded T2I prompt)—instead of reusing
 * generic house prompts ("A red paper boat...", "A red panda...").
 *
 * The committed integration test holds the resulting static prompt string so
 * each HAR fixture stays single-provider and Polly.js replay stays offline and
 * deterministic.
 */

import fs from "node:fs";
import path from "node:path";
import { REPO_ROOT } from "./provider-inventory.mjs";

/** Supported LLM providers for the 2-step authoring workflow, in preference order. */
export const LLM_PROVIDER_ORDER = ["anthropic", "openai", "google", "xai"];

/** Default chat models for each supported LLM provider. */
export const DEFAULT_LLM_MODELS = {
  anthropic: "claude-sonnet-4-6",
  openai: "gpt-5.4-2026-03-05",
  google: "gemini-3.8-flash",
  xai: "grok-3-fast",
};

/** Legacy boilerplate T2I prompts that future tests must not reuse. */
export const LEGACY_BOILERPLATE_PROMPTS = [
  "A red paper boat drifts across a calm pond at sunrise.",
  "A red paper boat on a still pond, soft morning light.",
  "A red panda waves once, then holds still.",
  "A clean product photo",
];

/** Default maximum character budget for generated T2I prompts. */
export const DEFAULT_MAX_CHARS = 1400;

/** Filename/content heuristics identifying T2I integration test files. */
const T2I_FILE_PATTERN =
  /(?:text-to-image|t2i|images|imagen|nano-banana|flux|seedream|gpt-image|krea|mai-image|kling-image|qwen-image|wan.*image|bria|ideogram|recraft)/i;

const NON_T2I_FILE_PATTERN =
  /(?:image-to-video|reference-to-video|video-to-video|text-to-video|i2v|r2v|t2v|v2v|speech|audio|voice|music|edit|upscale|upsample|segment|layer-decomposition|dense-perception|svg-layering|video-to-image)/i;

/**
 * Parse a tab-separated file with a header row into plain objects.
 *
 * @param {string} text
 * @returns {Array<Record<string, string>>}
 */
export function parseTsv(text) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.length > 0);
  if (lines.length === 0) return [];
  const headers = lines[0].split("\t");
  const rows = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split("\t");
    const row = {};
    for (let j = 0; j < headers.length; j += 1) {
      row[headers[j]] = cols[j] ?? "";
    }
    rows.push(row);
  }
  return rows;
}

/**
 * Count `recording.har` files beneath `dir`.
 *
 * @param {string} dir
 * @returns {number}
 */
function countHarFiles(dir) {
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile() && entry.name === "recording.har") {
        total += 1;
      }
    }
  }
  return total;
}

/**
 * Read frontier board coverage directly from `scripts/frontier/`.
 *
 * @param {string} repoRoot
 * @param {string | undefined} provider
 */
function readFrontierSummary(repoRoot, provider) {
  const frontierDir = path.join(repoRoot, "scripts", "frontier");
  if (!fs.existsSync(frontierDir)) {
    return {
      boardCount: 0,
      totalSlots: 0,
      coveredModels: 0,
      cov2p: 0,
      cov1: 0,
      cov0: 0,
      totalBridges: 0,
      topProviders: [],
      boards: [],
      providerBoards: [],
    };
  }

  const dirs = fs
    .readdirSync(frontierDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  const providerLinks = {};
  const boards = [];
  const providerBoards = [];
  let totalSlots = 0;
  let coveredModels = 0;
  let cov2p = 0;
  let cov1 = 0;
  let cov0 = 0;
  let totalBridges = 0;

  for (const board of dirs) {
    const endpointsPath = path.join(frontierDir, board, "endpoints.json");
    const leaderboardPath = path.join(frontierDir, board, "leaderboard.json");
    if (!fs.existsSync(endpointsPath)) continue;

    let endpointsMap = {};
    try {
      endpointsMap = JSON.parse(fs.readFileSync(endpointsPath, "utf8"));
    } catch {
      continue;
    }

    let slotCount = Object.keys(endpointsMap).length;
    if (fs.existsSync(leaderboardPath)) {
      try {
        const lb = JSON.parse(fs.readFileSync(leaderboardPath, "utf8"));
        if (Array.isArray(lb.models)) {
          slotCount = lb.models.length;
        } else if (Array.isArray(lb.entries)) {
          slotCount = lb.entries.length;
        } else if (Array.isArray(lb)) {
          slotCount = lb.length;
        }
      } catch {
        // Keep fallback count.
      }
    }

    let bCovered = 0;
    let b2 = 0;
    let b1 = 0;
    let bLinks = 0;
    let provLinksInBoard = 0;

    for (const entries of Object.values(endpointsMap)) {
      if (!Array.isArray(entries) || entries.length === 0) continue;
      bCovered += 1;
      const provs = new Set();
      for (const entry of entries) {
        if (entry && typeof entry.provider === "string") {
          provs.add(entry.provider);
          providerLinks[entry.provider] =
            (providerLinks[entry.provider] ?? 0) + 1;
          bLinks += 1;
          if (provider && entry.provider === provider) {
            provLinksInBoard += 1;
          }
        }
      }
      if (provs.size >= 2) {
        b2 += 1;
      } else if (provs.size === 1) {
        b1 += 1;
      }
    }

    const b0 = Math.max(0, slotCount - bCovered);
    totalSlots += slotCount;
    coveredModels += bCovered;
    cov2p += b2;
    cov1 += b1;
    cov0 += b0;
    totalBridges += bLinks;

    boards.push({
      board,
      slots: slotCount,
      covered: bCovered,
      cov2p: b2,
      cov1: b1,
      cov0: b0,
      bridges: bLinks,
    });

    if (provider && provLinksInBoard > 0) {
      providerBoards.push({ board, links: provLinksInBoard });
    }
  }

  const topProviders = Object.entries(providerLinks)
    .sort((a, b) => b[1] - a[1])
    .map(([name, bridges]) => ({ provider: name, bridges }));

  return {
    boardCount: boards.length,
    totalSlots,
    coveredModels,
    cov2p,
    cov1,
    cov0,
    totalBridges,
    topProviders,
    boards,
    providerBoards,
  };
}

/**
 * Scan `tests/integration/` for prompts already used in T2I integration tests
 * so Step 1 avoids repeating scenes or reverting to boilerplate prompts.
 *
 * @param {string} repoRoot
 * @param {{ provider?: string, maxPrompts?: number }} [options]
 */
export function collectExistingT2iPrompts(repoRoot = REPO_ROOT, options = {}) {
  const { provider, maxPrompts = 24 } = options;
  const integrationDir = path.join(repoRoot, "tests", "integration");
  if (!fs.existsSync(integrationDir)) {
    return { providerPrompts: [], codebasePrompts: [], boilerplateCount: 0 };
  }

  const files = fs
    .readdirSync(integrationDir)
    .filter((name) => name.endsWith(".test.ts"))
    .sort();

  const boilerplateSet = new Set(
    LEGACY_BOILERPLATE_PROMPTS.map((p) => p.toLowerCase())
  );
  const seen = new Set();
  const providerPrompts = [];
  const codebasePrompts = [];
  let boilerplateCount = 0;

  // Matches simple single-line string literals assigned to `prompt:`
  const singleLinePromptRe = /\bprompt\s*:\s*"((?:[^"\\]|\\.)+)"/g;
  // Matches `[ "...", "..." ].join(" ")` or `.join("\n")` assigned to `prompt:`
  const arrayPromptRe =
    /\bprompt\s*:\s*\[([\s\S]{1,4000}?)\]\s*\.join\(\s*"(?:\\n| )"\s*\)/g;

  for (const file of files) {
    if (!T2I_FILE_PATTERN.test(file)) continue;
    if (NON_T2I_FILE_PATTERN.test(file) && !/text-to-image|t2i/i.test(file)) {
      continue;
    }

    const fullPath = path.join(integrationDir, file);
    let src;
    try {
      src = fs.readFileSync(fullPath, "utf8");
    } catch {
      continue;
    }

    const found = [];
    for (const match of src.matchAll(singleLinePromptRe)) {
      const value = match[1].replace(/\\"/g, '"').replace(/\\n/g, " ").trim();
      if (value.length >= 12) found.push(value);
    }
    for (const match of src.matchAll(arrayPromptRe)) {
      const chunks = [];
      for (const strMatch of match[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)) {
        chunks.push(strMatch[1].replace(/\\"/g, '"'));
      }
      const value = chunks.join(" ").replace(/\s+/g, " ").trim();
      if (value.length >= 12) found.push(value);
    }

    const isTargetProvider =
      typeof provider === "string" &&
      (file.startsWith(`${provider}-`) || file.startsWith(`${provider}.`));

    for (const raw of found) {
      const normalized = raw.replace(/\s+/g, " ").trim();
      if (boilerplateSet.has(normalized.toLowerCase())) {
        boilerplateCount += 1;
        continue;
      }
      const key = normalized.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const snippet =
        normalized.length > 220 ? `${normalized.slice(0, 217)}...` : normalized;
      const entry = { file, prompt: snippet };
      if (isTargetProvider) {
        providerPrompts.push(entry);
      } else {
        codebasePrompts.push(entry);
      }
    }
  }

  return {
    providerPrompts: providerPrompts.slice(0, maxPrompts),
    codebasePrompts: codebasePrompts.slice(0, maxPrompts),
    boilerplateCount,
  };
}

/**
 * Inspect source files and README overview for a specific provider package.
 *
 * @param {string} repoRoot
 * @param {string} provider
 */
function readProviderSourceDetails(repoRoot, provider) {
  const pkgDir = path.join(repoRoot, "packages", "provider", provider);
  if (!fs.existsSync(pkgDir)) return null;

  let pkgMeta = {};
  const pkgJsonPath = path.join(pkgDir, "package.json");
  if (fs.existsSync(pkgJsonPath)) {
    try {
      pkgMeta = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8"));
    } catch {
      pkgMeta = {};
    }
  }

  const srcDir = path.join(pkgDir, "src");
  const srcFiles = [];
  if (fs.existsSync(srcDir)) {
    const walk = (dir, prefix = "") => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full, rel);
        } else if (entry.isFile() && /\.(ts|js|mjs)$/.test(entry.name)) {
          if (entry.name === "example.ts") continue;
          const lines = fs.readFileSync(full, "utf8").split(/\r?\n/).length;
          srcFiles.push({ file: rel, lines });
        }
      }
    };
    walk(srcDir);
    srcFiles.sort((a, b) => b.lines - a.lines);
  }

  let readmeSummary = "";
  const readmePath = path.join(pkgDir, "README.md");
  if (fs.existsSync(readmePath)) {
    const lines = fs
      .readFileSync(readmePath, "utf8")
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0 && !line.startsWith("```"))
      .slice(0, 12);
    readmeSummary = lines.join("\n");
  }

  return {
    packageName: pkgMeta.name ?? `@apicity/${provider}`,
    version: pkgMeta.version ?? "",
    description: pkgMeta.description ?? "",
    dependencies: Object.keys(pkgMeta.dependencies ?? {}),
    sourceFiles: srcFiles.slice(0, 18),
    totalSourceFiles: srcFiles.length,
    readmeSummary,
  };
}

/**
 * Collect grounded repository and target-provider metrics from disk (offline).
 *
 * @param {string} [repoRoot]
 * @param {{
 *   provider?: string,
 *   model?: string,
 *   endpoint?: string,
 *   scope?: "auto" | "provider" | "codebase",
 * }} [options]
 */
export function collectCodebaseContext(repoRoot = REPO_ROOT, options = {}) {
  const { provider, model, endpoint, scope = "auto" } = options;

  if (!["auto", "provider", "codebase"].includes(scope)) {
    throw new Error(
      `Invalid --scope "${scope}". Expected one of: auto, provider, codebase.`
    );
  }
  if (scope === "provider" && !provider) {
    throw new Error("--scope provider requires --provider <name>.");
  }

  const providerRoot = path.join(repoRoot, "packages", "provider");
  const allProviderDirs = fs.existsSync(providerRoot)
    ? fs
        .readdirSync(providerRoot, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
        .sort()
    : [];

  const docsTsvPath = path.join(repoRoot, "scripts", "endpoint-docs.tsv");
  const docRows = fs.existsSync(docsTsvPath)
    ? parseTsv(fs.readFileSync(docsTsvPath, "utf8"))
    : [];

  const billingTsvPath = path.join(repoRoot, "scripts", "endpoint-billing.tsv");
  const billingRows = fs.existsSync(billingTsvPath)
    ? parseTsv(fs.readFileSync(billingTsvPath, "utf8"))
    : [];

  const providerEndpointCounts = {};
  const methodCounts = {};
  const wsEndpoints = [];

  for (const row of docRows) {
    const p = row.provider;
    const m = row.method;
    if (p) providerEndpointCounts[p] = (providerEndpointCounts[p] ?? 0) + 1;
    if (m) methodCounts[m] = (methodCounts[m] ?? 0) + 1;
    if (m === "WS") {
      wsEndpoints.push(`${p} ${row.dotPath}`);
    }
  }

  const knownProviders = new Set([
    ...allProviderDirs,
    ...Object.keys(providerEndpointCounts),
  ]);

  if (provider && !knownProviders.has(provider)) {
    throw new Error(
      `Unknown provider "${provider}". Available providers: ${[
        ...knownProviders,
      ]
        .sort()
        .join(", ")}`
    );
  }

  const billingCounts = {};
  const providerBillingCounts = {};
  for (const row of billingRows) {
    const kind = row.kind;
    if (kind) {
      billingCounts[kind] = (billingCounts[kind] ?? 0) + 1;
      if (provider && row.provider === provider) {
        providerBillingCounts[kind] = (providerBillingCounts[kind] ?? 0) + 1;
      }
    }
  }

  const sharedDir = path.join(repoRoot, "shared", "provider-src");
  const sharedHelpers = fs.existsSync(sharedDir)
    ? fs
        .readdirSync(sharedDir)
        .filter((name) => !name.startsWith(".") && name !== "README.md")
        .sort()
    : [];

  const recordingsDir = path.join(repoRoot, "tests", "recordings");
  const totalHarRecordings = countHarFiles(recordingsDir);

  let providerDetail = null;
  if (provider) {
    const provRows = docRows.filter((r) => r.provider === provider);
    const provMethodCounts = {};
    const namespaceCounts = {};
    const provWs = [];

    for (const r of provRows) {
      provMethodCounts[r.method] = (provMethodCounts[r.method] ?? 0) + 1;
      const topNs = (r.dotPath ?? "").split(".")[0] || "(root)";
      namespaceCounts[topNs] = (namespaceCounts[topNs] ?? 0) + 1;
      if (r.method === "WS") provWs.push(r.dotPath);
    }

    const topNamespaces = Object.entries(namespaceCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14)
      .map(([namespace, count]) => ({ namespace, count }));

    let providerHarRecordings = 0;
    if (fs.existsSync(recordingsDir)) {
      for (const entry of fs.readdirSync(recordingsDir, {
        withFileTypes: true,
      })) {
        if (
          entry.isDirectory() &&
          (entry.name === provider || entry.name.startsWith(`${provider}_`))
        ) {
          providerHarRecordings += countHarFiles(
            path.join(recordingsDir, entry.name)
          );
        }
      }
    }

    providerDetail = {
      name: provider,
      endpointCount: provRows.length,
      methodCounts: provMethodCounts,
      billingCounts: providerBillingCounts,
      topNamespaces,
      wsEndpoints: provWs,
      sampleDotPaths: provRows
        .slice(0, 20)
        .map((r) => `${r.method} ${r.dotPath}`),
      harRecordings: providerHarRecordings,
      source: readProviderSourceDetails(repoRoot, provider),
    };
  }

  const frontier = readFrontierSummary(repoRoot, provider);
  const existingPrompts = collectExistingT2iPrompts(repoRoot, { provider });

  const topProviders = Object.entries(providerEndpointCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([name, endpoints]) => ({ provider: name, endpoints }));

  const resolvedScope =
    scope === "auto" ? (provider ? "provider-in-codebase" : "codebase") : scope;

  return {
    resolvedScope,
    target: {
      provider: provider ?? null,
      model: model ?? null,
      endpoint: endpoint ?? null,
    },
    codebase: {
      apiProviderCount: Object.keys(providerEndpointCounts).length,
      totalProviderPackages: allProviderDirs.length,
      corePackages: ["@apicity/cli", "@apicity/cost", "@apicity/har"],
      totalEndpoints: docRows.length,
      methodCounts,
      wsEndpoints,
      billingCounts,
      sharedHelpers,
      totalHarRecordings,
      topProviders: topProviders.slice(0, 18),
      frontier,
    },
    provider: providerDetail,
    existingPrompts,
  };
}

/**
 * Render the collected codebase & provider context into a concise markdown
 * dossier for the LLM calls.
 *
 * @param {ReturnType<typeof collectCodebaseContext>} context
 * @returns {string}
 */
export function formatDossierMarkdown(context) {
  const { codebase, provider, target, existingPrompts } = context;
  const lines = [];

  lines.push("# Apicity Codebase Dossier (Verified Ground Truth)");
  lines.push("");
  lines.push(
    `- Scope: \`${context.resolvedScope}\`` +
      (target.provider ? ` | Target provider: \`${target.provider}\`` : "") +
      (target.model ? ` | Target T2I model: \`${target.model}\`` : "") +
      (target.endpoint ? ` | Target endpoint: \`${target.endpoint}\`` : "")
  );
  lines.push(
    `- Monorepo scale: ${codebase.apiProviderCount} API providers (${codebase.totalProviderPackages} packages under packages/provider/ plus @apicity/cli), ${codebase.totalEndpoints} total endpoints, ${codebase.totalHarRecordings} scrubbed HAR recordings`
  );
  lines.push(`- Core packages: ${codebase.corePackages.join(", ")}`);
  lines.push(
    `- Shared bedrock (shared/provider-src): ${codebase.sharedHelpers.join(", ")}`
  );
  lines.push(
    `- HTTP/WS methods: ${Object.entries(codebase.methodCounts)
      .map(([k, v]) => `${k} ${v}`)
      .join(", ")}`
  );
  lines.push(
    `- Billing strata: ${Object.entries(codebase.billingCounts)
      .map(([k, v]) => `${k} ${v}`)
      .join(", ")}`
  );
  lines.push(
    `- Top providers by endpoint count: ${codebase.topProviders
      .slice(0, 14)
      .map((p) => `${p.provider} (${p.endpoints})`)
      .join(", ")}`
  );
  lines.push(
    `- Frontier coverage: ${codebase.frontier.boardCount} boards, ${codebase.frontier.coveredModels}/${codebase.frontier.totalSlots} top-10 models covered (${codebase.frontier.cov2p} with 2+ providers, ${codebase.frontier.cov1} single-provider, ${codebase.frontier.cov0} gaps), ${codebase.frontier.totalBridges} provider bridges`
  );
  if (codebase.frontier.topProviders.length > 0) {
    lines.push(
      `- Top frontier bridge providers: ${codebase.frontier.topProviders
        .slice(0, 10)
        .map((p) => `${p.provider} (${p.bridges})`)
        .join(", ")}`
    );
  }
  if (codebase.wsEndpoints.length > 0) {
    lines.push(
      `- WebSocket realtime routes (${codebase.wsEndpoints.length}): ${codebase.wsEndpoints.join("; ")}`
    );
  }

  if (provider) {
    lines.push("");
    lines.push(`## Target Provider: \`${provider.name}\``);
    if (provider.source) {
      lines.push(
        `- Package: \`${provider.source.packageName}\` v${provider.source.version}` +
          (provider.source.description
            ? ` — ${provider.source.description}`
            : "")
      );
      lines.push(
        `- Runtime dependencies: ${provider.source.dependencies.join(", ") || "none"}`
      );
      lines.push(
        `- Source modules (${provider.source.totalSourceFiles} files): ${provider.source.sourceFiles
          .slice(0, 12)
          .map((f) => `${f.file} (${f.lines}L)`)
          .join(", ")}`
      );
    }
    lines.push(
      `- Endpoints: ${provider.endpointCount} (${Object.entries(
        provider.methodCounts
      )
        .map(([k, v]) => `${k} ${v}`)
        .join(", ")})`
    );
    lines.push(
      `- Billing breakdown: ${
        Object.entries(provider.billingCounts)
          .map(([k, v]) => `${k} ${v}`)
          .join(", ") || "none"
      }`
    );
    lines.push(`- Committed HAR recordings: ${provider.harRecordings}`);
    if (provider.topNamespaces.length > 0) {
      lines.push(
        `- Major endpoint namespaces: ${provider.topNamespaces
          .map((ns) => `${ns.namespace} (${ns.count})`)
          .join(", ")}`
      );
    }
    if (codebase.frontier.providerBoards.length > 0) {
      lines.push(
        `- Frontier boards served by ${provider.name}: ${codebase.frontier.providerBoards
          .map((b) => `${b.board} (${b.links} links)`)
          .join(", ")}`
      );
    }
    if (provider.wsEndpoints.length > 0) {
      lines.push(`- WebSocket routes: ${provider.wsEndpoints.join(", ")}`);
    }
  }

  lines.push("");
  lines.push("## Existing T2I Prompts & Styles to Avoid Repeating");
  lines.push(
    `- NEVER reuse legacy boilerplate prompts (${LEGACY_BOILERPLATE_PROMPTS.map((p) => `"${p}"`).join(", ")}).`
  );
  if (existingPrompts.providerPrompts.length > 0) {
    lines.push(`- Existing prompts already recorded for ${target.provider}:`);
    for (const item of existingPrompts.providerPrompts.slice(0, 8)) {
      lines.push(`  - [${item.file}] ${item.prompt}`);
    }
  }
  if (existingPrompts.codebasePrompts.length > 0) {
    lines.push("- Sample existing prompts across other T2I tests:");
    for (const item of existingPrompts.codebasePrompts.slice(0, 8)) {
      lines.push(`  - [${item.file}] ${item.prompt}`);
    }
  }

  return lines.join("\n");
}

/**
 * Build the Step 1 LLM messages: inspect the codebase dossier, brainstorm
 * three distinct useful 3D landscape visualizations, and choose the freshest one.
 *
 * @param {ReturnType<typeof collectCodebaseContext>} context
 * @param {{ direction?: string }} [opts]
 */
export function buildStep1Messages(context, opts = {}) {
  const dossier = formatDossierMarkdown(context);
  const scopeGuidance =
    context.resolvedScope === "provider"
      ? `Focus directly on the \`${context.target.provider}\` provider's modules, namespaces, billing tiers, and HAR recordings as a 3D landscape.`
      : context.resolvedScope === "provider-in-codebase"
        ? `Spotlight the \`${context.target.provider}\` provider's architecture, modules, namespaces, and billing/frontier role as a rich 3D landscape anchored within the broader Apicity ecosystem.`
        : "Represent the entire Apicity monorepo (all 36 providers, core packages, frontier coverage, transports, and HAR vault) as a cohesive 3D landscape.";

  const system = [
    "You are an expert technical architect and 3D information designer for the Apicity TypeScript monorepo.",
    "This is Step 1 of a 2-step workflow that creates unique, useful 3D landscape visualization prompts for text-to-image (T2I) HAR integration tests.",
    "Rules:",
    "1. Imagine the codebase / provider modules as a physical 3D landscape where geometry, elevation, bridges, strata, lighting, or flow encode REAL engineering facts from the dossier.",
    "2. Brainstorm 3 genuinely distinct, useful 3D visualizations (different visual metaphors, palettes, materials, camera perspectives, and engineering questions answered).",
    "3. Select the single freshest, most informative concept that does NOT duplicate any existing prompt or style listed in the dossier.",
    "4. Every metric, count, package, or module name must come verbatim from the dossier—never invent numbers.",
    "5. Keep every JSON string concise (1-2 short sentences max per field) so the complete JSON response stays compact.",
    "6. Respond with STRICT valid JSON only (no markdown fences, no commentary).",
  ].join("\n");

  const userParts = [
    dossier,
    "",
    "## Step 1 Task",
    scopeGuidance,
    opts.direction ? `Additional creative direction: ${opts.direction}` : "",
    "",
    "Return a single JSON object with this exact shape:",
    JSON.stringify(
      {
        candidates: [
          {
            title: "Short uppercase visualization title",
            visualMetaphor:
              "Distinct 3D physical/landscape form, palette, material language, and camera angle",
            usefulness:
              "What concrete architectural, coverage, cost, or runtime insight an engineer gains at a glance",
          },
        ],
        selectedIndex: 0,
        selected: {
          title: "Short uppercase visualization title",
          subtitle: "Concise real-metrics subtitle (verbatim facts)",
          visualMetaphor:
            "Detailed 3D landscape form (e.g. terraced canyon, floating glass-and-brass cutaway, glowing bathymetric archipelago, architectural scale diorama, elevated aqueduct delta)",
          paletteAndLighting: "Color palette, materials, studio/sky lighting",
          cameraAngle: "Exact 3D framing and perspective",
          usefulness: "Why this visualization is genuinely useful",
          landmarks: [
            "Named 3D landmark mapped to a real module/namespace/metric",
          ],
          verifiedMetrics: ["Exact verified label or stat from the dossier"],
        },
      },
      null,
      2
    ),
  ].filter(Boolean);

  return { system, user: userParts.join("\n") };
}

/**
 * Build the Step 2 LLM messages: turn the chosen Step 1 3D concept into a
 * single, self-contained, razor-sharp T2I prompt respecting `maxChars`.
 *
 * @param {ReturnType<typeof collectCodebaseContext>} context
 * @param {Record<string, unknown>} step1
 * @param {{ maxChars?: number, direction?: string }} [opts]
 */
export function buildStep2Messages(context, step1, opts = {}) {
  const maxChars = opts.maxChars ?? DEFAULT_MAX_CHARS;
  const targetChars = Math.max(200, Math.floor(maxChars * 0.88));
  const dossier = formatDossierMarkdown(context);

  const system = [
    "You are an expert 3D art director and technical prompt engineer for text-to-image models.",
    "This is Step 2 of a 2-step workflow: convert the Step 1 architectural 3D landscape concept into ONE final, self-contained, vivid text-to-image prompt for a HAR integration test.",
    "Rules:",
    `1. The final prompt MUST be at most ${maxChars} characters (aim for roughly ${targetChars} characters—dense, specific, zero fluff).`,
    "2. Every number, provider name, module name, and count in the prompt MUST come verbatim from the verified dossier.",
    "3. Keep in-image text labels short, bold, and clean (title, compact legend, concise callouts) so T2I models render legible typography.",
    "4. Specify concrete 3D perspective, tactile materials, lighting, background, and spatial hierarchy so the rendered image looks like a museum-grade 3D visualization—never generic clipart or stock subjects.",
    "5. Respond with STRICT valid JSON only (no markdown fences, no commentary).",
  ].join("\n");

  const user = [
    "## Verified Dossier (Ground Truth)",
    dossier,
    "",
    "## Step 1 Selected Concept",
    JSON.stringify(step1, null, 2),
    opts.direction ? `\nAdditional direction: ${opts.direction}` : "",
    "",
    "## Step 2 Task",
    `Synthesize the final T2I prompt (strict maximum: ${maxChars} characters).`,
    "Return a single JSON object with this exact shape:",
    JSON.stringify(
      {
        title: "Visualization title",
        conceptSummary: "One-sentence summary of what the 3D landscape encodes",
        prompt: "Final self-contained 3D text-to-image prompt",
      },
      null,
      2
    ),
  ].join("\n");

  return { system, user };
}

/**
 * Extract and parse a JSON object from an LLM text response (handling fenced
 * code blocks or leading/trailing prose).
 *
 * @param {string} rawText
 * @returns {Record<string, unknown>}
 */
export function extractJsonObject(rawText) {
  if (typeof rawText !== "string" || rawText.trim().length === 0) {
    throw new Error("LLM returned an empty response.");
  }
  const trimmed = rawText.trim();

  // Direct parse first.
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // Fall through to fence/brace extraction.
  }

  // Strip ```json ... ``` fences if present.
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    try {
      const parsed = JSON.parse(fenced[1].trim());
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed;
      }
    } catch {
      // Fall through to outermost brace extraction.
    }
  }

  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const candidate = trimmed.slice(firstBrace, lastBrace + 1);
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed;
      }
    } catch {
      // Fall through to error.
    }
  }

  const snippet =
    trimmed.length > 320
      ? `${trimmed.slice(0, 180)} ... ${trimmed.slice(-120)}`
      : trimmed;
  throw new Error(
    `Could not parse a JSON object from LLM response: ${snippet}`
  );
}

/**
 * Extract the text body from an `apicity` CLI response's `data` payload for
 * any of the supported LLM providers.
 *
 * @param {string} llmProvider
 * @param {Record<string, unknown>} data
 * @returns {string}
 */
export function extractLlmResponseText(llmProvider, data) {
  if (!data || typeof data !== "object") {
    throw new Error(`Empty response data from ${llmProvider}.`);
  }

  if (llmProvider === "anthropic") {
    if (data.stop_reason === "max_tokens") {
      throw new Error(
        "Anthropic response was truncated at max_tokens before completing JSON."
      );
    }
    const content = Array.isArray(data.content) ? data.content : [];
    const text = content
      .filter(
        (block) =>
          block && block.type === "text" && typeof block.text === "string"
      )
      .map((block) => block.text)
      .join("\n")
      .trim();
    if (!text) throw new Error("Anthropic response contained no text blocks.");
    return text;
  }

  if (llmProvider === "openai" || llmProvider === "xai") {
    const choices = Array.isArray(data.choices) ? data.choices : [];
    if (choices[0]?.finish_reason === "length") {
      throw new Error(
        `${llmProvider} response was truncated at max_tokens before completing JSON.`
      );
    }
    const msg = choices[0]?.message;
    const text = typeof msg?.content === "string" ? msg.content.trim() : "";
    if (!text) {
      throw new Error(`${llmProvider} response contained no message content.`);
    }
    return text;
  }

  if (llmProvider === "google") {
    const candidates = Array.isArray(data.candidates) ? data.candidates : [];
    if (candidates[0]?.finishReason === "MAX_TOKENS") {
      throw new Error(
        "Google response was truncated at maxOutputTokens before completing JSON."
      );
    }
    const parts = Array.isArray(candidates[0]?.content?.parts)
      ? candidates[0].content.parts
      : [];
    const text = parts
      .filter((p) => p && typeof p.text === "string")
      .map((p) => p.text)
      .join("\n")
      .trim();
    if (!text) throw new Error("Google response contained no text parts.");
    return text;
  }

  throw new Error(`Unsupported LLM provider "${llmProvider}".`);
}

/**
 * Build the `apicity` CLI invocation descriptor (dotPath, extra flags, request
 * JSON payload) for a single LLM step.
 *
 * @param {{
 *   llmProvider: string,
 *   llmModel?: string,
 *   system: string,
 *   user: string,
 *   maxTokens?: number,
 *   timeoutMs?: number,
 * }} params
 */
export function buildApicityLlmRequest(params) {
  const {
    llmProvider,
    llmModel = DEFAULT_LLM_MODELS[llmProvider],
    system,
    user,
    maxTokens = 4096,
    timeoutMs = 120000,
  } = params;

  if (!LLM_PROVIDER_ORDER.includes(llmProvider)) {
    throw new Error(
      `Unsupported --llm "${llmProvider}". Expected one of: ${LLM_PROVIDER_ORDER.join(", ")}.`
    );
  }

  if (llmProvider === "anthropic") {
    return {
      endpointLabel: "anthropic v1.messages",
      args: [
        "anthropic",
        "v1.messages",
        "--timeout",
        String(timeoutMs),
        "--json",
      ],
      payload: {
        model: llmModel,
        max_tokens: maxTokens,
        system,
        messages: [{ role: "user", content: user }],
      },
    };
  }

  if (llmProvider === "openai") {
    return {
      endpointLabel: "openai v1.chat.completions (POST)",
      args: [
        "openai",
        "v1.chat.completions",
        "--method",
        "POST",
        "--timeout",
        String(timeoutMs),
        "--json",
      ],
      payload: {
        model: llmModel,
        max_completion_tokens: maxTokens,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      },
    };
  }

  if (llmProvider === "xai") {
    return {
      endpointLabel: "xai v1.chat.completions",
      args: [
        "xai",
        "v1.chat.completions",
        "--timeout",
        String(timeoutMs),
        "--json",
      ],
      payload: {
        model: llmModel,
        max_tokens: maxTokens,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      },
    };
  }

  // google (express mode)
  return {
    endpointLabel: "google v1.publishers.google.models.generateContent",
    args: [
      "google",
      "v1.publishers.google.models.generateContent",
      "--model",
      llmModel,
      "--timeout",
      String(timeoutMs),
      "--json",
    ],
    payload: {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: {
        maxOutputTokens: maxTokens,
      },
    },
  };
}

/**
 * Clamp a prompt safely to `maxChars` on a sentence or word boundary when an
 * LLM slightly overshoots the requested budget.
 *
 * @param {string} prompt
 * @param {number} maxChars
 * @returns {{ prompt: string, truncated: boolean }}
 */
export function enforcePromptBudget(prompt, maxChars) {
  const clean = prompt.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) {
    return { prompt: clean, truncated: false };
  }
  const slice = clean.slice(0, maxChars);
  const lastPeriod = slice.lastIndexOf(". ");
  if (lastPeriod >= Math.floor(maxChars * 0.65)) {
    return { prompt: slice.slice(0, lastPeriod + 1).trim(), truncated: true };
  }
  const lastSpace = slice.lastIndexOf(" ");
  if (lastSpace >= Math.floor(maxChars * 0.75)) {
    return { prompt: slice.slice(0, lastSpace).trim(), truncated: true };
  }
  return { prompt: slice.trim(), truncated: true };
}

/**
 * Execute the full 2-step LLM workflow using an injected `callLlm` callback.
 *
 * @param {{
 *   context: ReturnType<typeof collectCodebaseContext>,
 *   callLlm: (step: { step: 1 | 2, system: string, user: string }) => Promise<string>,
 *   maxChars?: number,
 *   direction?: string,
 * }} options
 */
export async function runTwoStepT2iPrompt(options) {
  const { context, callLlm, maxChars = DEFAULT_MAX_CHARS, direction } = options;

  const step1Messages = buildStep1Messages(context, { direction });
  const step1Raw = await callLlm({
    step: 1,
    system: step1Messages.system,
    user: step1Messages.user,
  });
  const step1 = extractJsonObject(step1Raw);
  if (!step1.selected || typeof step1.selected !== "object") {
    throw new Error("Step 1 LLM output is missing the `selected` concept.");
  }

  const step2Messages = buildStep2Messages(context, step1, {
    maxChars,
    direction,
  });
  const step2Raw = await callLlm({
    step: 2,
    system: step2Messages.system,
    user: step2Messages.user,
  });
  const step2 = extractJsonObject(step2Raw);
  if (typeof step2.prompt !== "string" || step2.prompt.trim().length < 40) {
    throw new Error(
      "Step 2 LLM output is missing a non-trivial `prompt` string."
    );
  }

  const { prompt, truncated } = enforcePromptBudget(step2.prompt, maxChars);
  return {
    title:
      typeof step2.title === "string" && step2.title.trim()
        ? step2.title.trim()
        : String(step1.selected.title ?? "Apicity 3D Landscape"),
    conceptSummary:
      typeof step2.conceptSummary === "string" && step2.conceptSummary.trim()
        ? step2.conceptSummary.trim()
        : String(step1.selected.usefulness ?? ""),
    prompt,
    truncated,
    charCount: prompt.length,
    step1,
    step2,
  };
}
