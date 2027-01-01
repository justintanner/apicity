#!/usr/bin/env node
/**
 * Documentation Generator for Apicity Providers
 *
 * Generates README.md files with a collapsible API Reference section
 * sourced from the endpoint walker + endpoint-docs.tsv.
 *
 *   node scripts/doc-gen.mjs              # regenerate every provider README
 *   node scripts/doc-gen.mjs <provider>   # regenerate one provider README
 *   node scripts/doc-gen.mjs --check      # exit 1 if any README is stale
 *
 * Also refreshes docs/frontier.md from the checked-in frontier snapshots.
 * That file is never downloaded.
 *
 * Every mode exits 1 before rendering anything when an `ENDPOINT_NOTES` key
 * matches no generated endpoint.
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import fsSync from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  loadProject,
  walkAllEndpoints,
  METHOD_KEYS,
  STREAM_KEYS,
  PROVIDERS,
  TSV_ONLY_PROVIDERS,
} from "./lib/endpoint-walk.mjs";
import {
  displayDotPath,
  resolveEndpointLabels,
} from "./lib/endpoint-labels.mjs";
import { syncFrontierDoc } from "./lib/frontier-models.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");
const TSV_PATH = path.join(__dirname, "endpoint-docs.tsv");
const COST_TIERS_TSV_PATH = path.join(__dirname, "endpoint-cost-tiers.tsv");

function loadCostTierMap() {
  const map = new Map();
  if (!fsSync.existsSync(COST_TIERS_TSV_PATH)) return map;
  const text = fsSync.readFileSync(COST_TIERS_TSV_PATH, "utf8");
  const lines = text.split("\n").filter(Boolean);
  for (let i = 1; i < lines.length; i++) {
    const [provider, dotPath, method, tier] = lines[i].split("\t");
    map.set(`${provider}\t${dotPath}\t${method}`, tier);
  }
  return map;
}

// Canonical per-endpoint cost tier (from @apicity/cost via the generated
// scripts/endpoint-cost-tiers.tsv). Surfaced in each endpoint's docs.
const COST_TIER_MAP = loadCostTierMap();

function loadEndpointDocsRows() {
  const rows = [];
  if (!fsSync.existsSync(TSV_PATH)) return rows;
  const text = fsSync.readFileSync(TSV_PATH, "utf8");
  const lines = text.split("\n").filter(Boolean);
  for (let i = 1; i < lines.length; i++) {
    const [provider, dotPath, method, fullUrl, docsUrl] = lines[i].split("\t");
    rows.push({
      provider,
      dotPath,
      method,
      fullUrl,
      docsUrl: docsUrl ?? "",
    });
  }
  return rows;
}

function loadDocsTsv() {
  const byKey = new Map();
  const byDotPath = new Map();
  for (const row of loadEndpointDocsRows()) {
    byKey.set(`${row.provider}\t${row.dotPath}\t${row.method}`, row);
    const dotPathKey = `${row.provider}\t${row.dotPath}`;
    const rows = byDotPath.get(dotPathKey) ?? [];
    rows.push(row);
    byDotPath.set(dotPathKey, rows);
  }
  return { byKey, byDotPath };
}

function cleanTsvValue(value) {
  return value && value !== "?" ? value : null;
}

/**
 * The logical dot path of a leaf literally named `stream`, `ws` or `run`, with
 * that leaf kept: `logicalDotPath` drops those names wherever they sit, but
 * fal's `v1.serverless.logs.stream` and simplefunctions'
 * `api.dashboard2.marketWatch.panels.run` are tsv rows under the full name.
 * Null for any other leaf, so no other block's lookup changes.
 *
 * @param {string} providerName
 * @param {{ fullDotPath?: string }} ep
 * @returns {string | null}
 */
function leafDotPath(providerName, ep) {
  const segs = String(ep.fullDotPath ?? "")
    .split(".")
    .filter(Boolean);
  const leaf = segs[segs.length - 1];
  if (!leaf || !STREAM_KEYS.has(leaf.toLowerCase())) return null;
  const kept = segs
    .slice(0, -1)
    .filter((seg) => !isCollapsedSegment(seg, providerName));
  return [...kept, leaf].join(".");
}

/**
 * The `scripts/endpoint-docs.tsv` row that documents one rendered block.
 *
 * `label` is the heading the block renders under (from `resolveEndpointLabels`)
 * and is tried first: a row naming the rendered label describes exactly that
 * block. `displayDotPath` stays in the list as the *fallback* that keeps a
 * relabelled stream sibling on its canonical sibling's row while no row names
 * the label itself.
 */
function resolveEndpointDocRow(docs, ep, providerName, label) {
  const displayPath = displayDotPath(providerName, ep);
  const dotPaths = [
    ...new Set(
      [label, displayPath, ep.dotPath, leafDotPath(providerName, ep)].filter(
        Boolean
      )
    ),
  ];
  const isWsLeaf = String(ep.fullDotPath ?? "").split(".")[0] === "ws";
  const method = ep.method ?? (isWsLeaf ? "WS" : "?");

  for (const dotPath of dotPaths) {
    const row = docs.byKey.get(`${ep.provider}\t${dotPath}\t${method}`);
    if (row) return row;
  }

  for (const dotPath of dotPaths) {
    const rows = docs.byDotPath.get(`${ep.provider}\t${dotPath}`) ?? [];
    const concreteRows = rows.filter(
      (row) => cleanTsvValue(row.method) || cleanTsvValue(row.fullUrl)
    );
    if (concreteRows.length === 1) return concreteRows[0];
  }

  return null;
}

export async function collectEndpointsByProvider() {
  const project = loadProject();
  const byProvider = new Map();
  for await (const ep of walkAllEndpoints(project)) {
    const list = byProvider.get(ep.provider) ?? [];
    list.push(ep);
    byProvider.set(ep.provider, list);
  }
  for (const provider of TSV_ONLY_PROVIDERS) {
    const endpoints = loadEndpointDocsRows()
      .filter((row) => row.provider === provider)
      .map((row) => ({
        ...row,
        file: `packages/provider/${provider}/src/${provider}.ts`,
        factory: resolveFactory(provider),
        fullDotPath: row.dotPath,
        path: row.fullUrl,
      }));
    byProvider.set(provider, endpoints);
  }
  return byProvider;
}

function sectionKey(dotPath) {
  if (!dotPath) return "general";
  const segments = dotPath.split(".");
  for (const seg of segments) {
    if (/^v\d+$/i.test(seg)) continue;
    if (seg === "api") continue;
    return seg;
  }
  return "general";
}

/**
 * Whether one parameter is the cancellation slot every endpoint takes,
 * `signal?: AbortSignal`. The rule is `isSignalParam`'s in
 * `scripts/gen-call-shapes.mjs`: the declared type must be exactly the signal,
 * because several overloaded endpoints declare a union that merely includes it
 * (`modelIdOrSignal?: string | AbortSignal`), and those are real inputs.
 */
function isSignalParam(param) {
  const typeText = (param.getTypeNode()?.getText() ?? "").trim();
  if (typeText === "AbortSignal" || typeText === "AbortSignal | undefined") {
    return true;
  }
  return param.getName() === "signal" && typeText === "";
}

/**
 * Whether a walked leaf takes no argument: its function declares no parameter
 * but an optional `AbortSignal`, so its usage snippet is a bare `()` call. The
 * generic request placeholder would land in the signal slot, where it does not
 * type-check. A helper-built leaf (`jsonBody(...)` and its siblings) always
 * takes a request, and a TSV-only endpoint has no leaf, so both keep the
 * placeholder.
 *
 * @param {{leafNode?: import("ts-morph").Node}} ep
 * @returns {boolean}
 */
export function takesNoArgument(ep) {
  const leaf = ep.leafNode;
  if (typeof leaf?.getParameters !== "function") return false;
  return leaf
    .getParameters()
    .every(
      (param) =>
        isSignalParam(param) &&
        (param.hasQuestionToken() || param.hasInitializer())
    );
}

/**
 * The string placeholders of a walked leaf whose only inputs are required
 * `string` parameters, or `null` for any other leaf. Each placeholder is its
 * parameter's name in snake_case (`taskId` → `"task_id"`), so the usage
 * snippet passes a string where the leaf takes one. The generic request
 * placeholder `{ /* ... *\/ }` there documents a body object that the leaf
 * does not accept (ac-aecn9s). A trailing optional `AbortSignal` is left out,
 * as `takesNoArgument` leaves it out. A leaf with no string parameter, an
 * optional or defaulted one, any other type, a required signal, or no
 * parameter list at all (helper-built, TSV-only) keeps the generic fallback.
 *
 * @param {{leafNode?: import("ts-morph").Node}} ep
 * @returns {string[] | null}
 */
export function stringArguments(ep) {
  const leaf = ep.leafNode;
  if (typeof leaf?.getParameters !== "function") return null;
  const names = [];
  let signalSeen = false;
  for (const param of leaf.getParameters()) {
    if (isSignalParam(param)) {
      if (!param.hasQuestionToken() && !param.hasInitializer()) return null;
      signalSeen = true;
      continue;
    }
    const typeText = (param.getTypeNode()?.getText() ?? "").trim();
    if (
      signalSeen ||
      typeText !== "string" ||
      param.hasQuestionToken() ||
      param.hasInitializer() ||
      param.isRestParameter()
    ) {
      return null;
    }
    names.push(
      param
        .getName()
        .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
        .toLowerCase()
    );
  }
  return names.length > 0 ? names : null;
}

// The provider's name as a variable in README code: a hyphenated name
// (free-media-upload) is not a valid identifier, so it is camelCased.
function providerVariable(providerName) {
  return providerName.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
}

function formatUsageSnippet(
  providerName,
  dotPath,
  callPath = dotPath,
  noArgument = false,
  stringArgs = null
) {
  // `dotPath` is the collapsed display label. Special cases match that label.
  // `callPath` is the copy-pasteable path, which may put back a verb or leaf
  // the label dropped (ac-kqdzn9).
  const variable = providerVariable(providerName);
  const call = callPath ? `${variable}.${callPath}` : variable;
  if (
    providerName === "google" &&
    dotPath === "v1.publishers.google.models.countTokens"
  ) {
    return [
      `const res = await ${call}(`,
      '  "gemini-2.5-flash",',
      "  {",
      '    contents: [{ role: "user", parts: [{ text: "How does AI work?" }] }],',
      "  }",
      ");",
    ].join("\n");
  }
  if (
    providerName === "google" &&
    dotPath === "v1.publishers.google.models.generateContent"
  ) {
    return [
      `const res = await ${call}(`,
      '  "gemini-2.5-flash",',
      "  {",
      '    contents: [{ role: "user", parts: [{ text: "How does AI work?" }] }],',
      "  }",
      ");",
    ].join("\n");
  }
  if (
    providerName === "google" &&
    dotPath === "v1.projects.locations.global.interactions"
  ) {
    if (callPath.startsWith("get.")) {
      return `const res = await ${call}("your-project-id", "interaction-id");`;
    }
    return [
      `const res = await ${call}("your-project-id", {`,
      '  model: "gemini-omni-1.2-flash",',
      "  store: false,",
      "  input: [",
      "    {",
      '      type: "user_input",',
      '      content: [{ type: "text", text: "A red paper boat drifts across a pond." }],',
      "    },",
      "  ],",
      "  response_format: [",
      "    {",
      '      type: "video",',
      '      delivery: "inline",',
      '      aspect_ratio: "16:9",',
      '      resolution: "360p",',
      '      duration: "3s",',
      "    },",
      "  ],",
      "});",
    ].join("\n");
  }
  if (
    providerName === "google" &&
    dotPath ===
      "v1.projects.locations.global.publishers.google.models.generateContent"
  ) {
    return [
      `const res = await ${call}(`,
      '  "your-project-id",',
      '  "gemini-nano-banana-2.1",',
      "  {",
      '    contents: [{ role: "user", parts: [{ text: "A red origami crane" }] }],',
      "    generationConfig: {",
      '      responseModalities: ["IMAGE"],',
      '      imageConfig: { aspectRatio: "1:1", imageSize: "1K" },',
      "    },",
      "  }",
      ");",
    ].join("\n");
  }
  if (
    providerName === "google" &&
    dotPath === "v1.projects.locations.publishers.google.models.generateContent"
  ) {
    return [
      `const res = await ${call}(`,
      '  "your-project-id",',
      '  "us",',
      '  "gemini-transcribe-1",',
      "  {",
      "    contents: [",
      "      {",
      '        role: "user",',
      "        parts: [",
      "          {",
      "            inlineData: {",
      '              mimeType: "audio/wav",',
      '              data: "<base64-encoded-wav>",',
      "            },",
      "          },",
      "        ],",
      "      },",
      "    ],",
      "    generationConfig: {",
      "      audioTranscriptionConfig: {",
      '        mode: "VERBATIM",',
      "        wordTimestamp: true,",
      "      },",
      "    },",
      "  }",
      ");",
    ].join("\n");
  }
  if (
    providerName === "google" &&
    dotPath ===
      "v1.projects.locations.publishers.google.models.predictLongRunning"
  ) {
    return [
      `const op = await ${call}(`,
      '  "your-project-id",',
      '  "us-central1",',
      '  "veo-3.1-lite-generate-001",',
      "  {",
      '    instances: [{ prompt: "A red paper boat drifting across a still pond." }],',
      "    parameters: {",
      '      aspectRatio: "16:9",',
      "      durationSeconds: 4,",
      '      resolution: "720p",',
      "      generateAudio: false,",
      "      sampleCount: 1,",
      "    },",
      "  }",
      ");",
    ].join("\n");
  }
  if (
    providerName === "google" &&
    dotPath ===
      "v1.projects.locations.publishers.google.models.fetchPredictOperation"
  ) {
    return [
      `const status = await ${call}(`,
      '  "your-project-id",',
      '  "us-central1",',
      '  "veo-3.1-lite-generate-001",',
      "  {",
      '    operationName: "projects/your-project-id/locations/us-central1/publishers/google/models/veo-3.1-lite-generate-001/operations/op-id",',
      "  }",
      ");",
    ].join("\n");
  }
  if (providerName === "openligadb" && dotPath === "getavailablesports") {
    return `const sports = await ${call}();`;
  }
  if (providerName === "endless" && dotPath === "social.tiktokTrends.public") {
    return `const trends = await ${call}({ region: "thailand" });`;
  }
  if (providerName === "endless" && dotPath === "social.trends.public") {
    return `const trends = await ${call}({ region: "worldwide" });`;
  }
  if (
    providerName === "tiktok-creative-center" &&
    dotPath === "ads.creativeOne.report.getTopContentsOverview"
  ) {
    return `const overview = await ${call}();`;
  }
  if (
    providerName === "tiktok-creative-center" &&
    dotPath === "ads.creativeOne.report.creativeCenterGetTopContentsList"
  ) {
    return [
      `const top = await ${call}({`,
      '  countryCode: "TH",',
      "  periodDimension: 3,",
      "  periodEndTimestamp: 1792886400,",
      "  orderByMetric: 1,",
      "});",
    ].join("\n");
  }
  if (providerName === "omkar" && dotPath === "feed.trending") {
    return `const feed = await ${call}({ country: "TH" });`;
  }
  if (providerName === "omkar" && dotPath === "feed.explore") {
    return `const feed = await ${call}({ country: "TH", category: "all" });`;
  }
  if (providerName === "omkar" && dotPath === "feed.explore.categories") {
    return `const categories = await ${call}();`;
  }
  if (providerName === "wavespeed" && dotPath === "api.v3.predictions.result") {
    return `const prediction = await ${call}("prediction_id");`;
  }
  if (
    providerName === "flow2api" &&
    dotPath === "v1beta.models.generateContent"
  ) {
    return [
      `const res = await ${call}("nano-banana-3", {`,
      "  contents: [",
      '    { role: "user", parts: [{ text: "A paper lantern over a lake at dusk" }] },',
      "  ],",
      '  generationConfig: { imageConfig: { aspectRatio: "16:9" } },',
      "});",
    ].join("\n");
  }
  if (
    providerName === "flow2api" &&
    dotPath === "v1beta.models.streamGenerateContent"
  ) {
    return [
      `const stream = await ${call}("nano-banana-3", {`,
      "  contents: [",
      '    { role: "user", parts: [{ text: "A paper lantern over a lake at dusk" }] },',
      "  ],",
      "});",
      "for await (const chunk of stream) {",
      "  console.log(chunk.candidates[0].content?.parts);",
      "}",
    ].join("\n");
  }
  if (providerName === "flow2api" && dotPath === "v1.chat.completions") {
    return [
      `const res = await ${call}({`,
      '  model: "nano-banana-3",',
      '  messages: [{ role: "user", content: "A paper lantern over a lake at dusk" }],',
      '  generationConfig: { imageConfig: { aspectRatio: "16:9" } },',
      "});",
      "console.log(res.choices[0].message.content);",
    ].join("\n");
  }
  if (providerName === "firecrawl" && dotPath === "v2.scrape") {
    return [
      `const res = await ${call}({`,
      "  alexandria: {",
      '    provider: "hirebase",',
      '    capability: "jobs/search",',
      '    options: { job_titles: ["Data Engineer"], limit: 1 },',
      "  },",
      "});",
    ].join("\n");
  }
  if (providerName === "bach" && dotPath === "api.vdr.video.v2") {
    return [
      `const created = await ${call}({`,
      '  model_name: "Bach-1.0-Pro",',
      "  input: {",
      '    task: "i2v",',
      '    prompt: "The cat slowly blinks.",',
      "    duration: 5,",
      '    resolution: "480p",',
      '    image_url: "https://example.com/first.png",',
      "  },",
      "});",
    ].join("\n");
  }
  if (providerName === "bach" && dotPath === "api.vdr.batchUpload.commit") {
    return [
      `const batch = await ${call}({`,
      '  upload_type: "url",',
      '  images: [{ image_data: "https://example.com/first.png" }],',
      "});",
    ].join("\n");
  }
  if (providerName === "bach" && dotPath === "api.vdr.batchUpload.status") {
    return [
      "// Upload an image, wait for its link, then make a video from it.",
      "const { data: batch } = await bach.api.vdr.batchUpload.commit({",
      '  upload_type: "url",',
      '  images: [{ image_data: "https://example.com/first.png" }],',
      "});",
      `let upload = await ${call}(batch.batch_id);`,
      'while (upload.data.status !== "TASK_SUCCEEDED") {',
      "  await new Promise((resolve) => setTimeout(resolve, 3000));",
      `  upload = await ${call}(batch.batch_id);`,
      "}",
      "// The batch is finished, but each file has its own status.",
      "const file = upload.data.results?.find((result) => result.index === 0);",
      "if (!file?.image_url) throw new Error(file?.error_message);",
      "const created = await bach.api.vdr.video.v2({",
      "  input: {",
      '    task: "i2v",',
      '    prompt: "The camera slowly pushes in.",',
      '    resolution: "480p",',
      "    image_url: file.image_url,",
      "  },",
      "});",
    ].join("\n");
  }
  if (providerName === "bach" && dotPath === "api.vdr.video.v2.retrieve") {
    return `const task = await ${call}("task_id");`;
  }
  if (providerName === "agnes" && dotPath === "agnesapi") {
    return [
      `const task = await ${call}({`,
      '  video_id: "video_id",',
      '  model_name: "agnes-video-3.0-preview",',
      "});",
    ].join("\n");
  }
  if (providerName === "openf1" && dotPath === "token") {
    return [
      `const token = await ${call}({`,
      '  username: "driver@example.com",',
      '  password: "placeholder-password",',
      "});",
    ].join("\n");
  }
  if (providerName === "openligadb" && dotPath === "getavailableleagues") {
    return `const leagues = await ${call}();`;
  }
  if (
    providerName === "openligadb" &&
    dotPath === "getavailableleagues.bySeason"
  ) {
    return `const leagues = await ${call}({ season: 2024 });`;
  }
  if (providerName === "openligadb" && dotPath === "getavailablegroups") {
    return `const groups = await ${call}({ leagueShortcut: "bl1", leagueSeason: 2024 });`;
  }
  if (providerName === "openligadb" && dotPath === "getcurrentgroup") {
    return `const group = await ${call}({ leagueShortcut: "bl1" });`;
  }
  if (providerName === "openligadb" && dotPath === "getlastchangedate") {
    return [
      `const changedAt = await ${call}({`,
      '  leagueShortcut: "bl1",',
      "  leagueSeason: 2024,",
      "  groupOrderId: 1,",
      "});",
    ].join("\n");
  }
  if (providerName === "openligadb" && dotPath === "getresultinfos") {
    return `const resultInfo = await ${call}({ leagueId: 4500 });`;
  }
  if (providerName === "openligadb" && dotPath === "getavailableteams") {
    return `const teams = await ${call}({ leagueShortcut: "bl1", leagueSeason: 2024 });`;
  }
  if (
    providerName === "openligadb" &&
    (dotPath === "getnextmatchbyleagueteam" ||
      dotPath === "getlastmatchbyleagueteam")
  ) {
    return [
      `const match = await ${call}({`,
      "  leagueId: 4500,",
      "  teamId: 40,",
      "});",
    ].join("\n");
  }
  if (
    providerName === "openligadb" &&
    (dotPath === "getnextmatchbyleagueshortcut" ||
      dotPath === "getlastmatchbyleagueshortcut")
  ) {
    return `const match = await ${call}({ leagueShortcut: "bl1" });`;
  }
  if (providerName === "openligadb" && dotPath === "getmatchesbyteam") {
    return [
      `const matches = await ${call}({`,
      '  teamFilterstring: "Bayern",',
      "  weekCountPast: 4,",
      "  weekCountFuture: 2,",
      "});",
    ].join("\n");
  }
  if (providerName === "openligadb" && dotPath === "getmatchesbyteamid") {
    return [
      `const matches = await ${call}({`,
      "  teamId: 40,",
      "  weekCountPast: 4,",
      "  weekCountFuture: 2,",
      "});",
    ].join("\n");
  }
  if (providerName === "elevenlabs" && dotPath === "v1.textToSpeech") {
    return `const res = await ${call}("voice_id", { /* ... */ });`;
  }
  if (providerName === "elevenlabs" && dotPath === "v1.voices") {
    return `const res = await ${call}("voice_id", { /* ... */ });`;
  }
  if (providerName === "elevenlabs" && dotPath === "v1.voices.pvc.captcha") {
    return [
      "declare const recording: Blob;",
      "",
      `const res = await ${call}("voice_id", { recording });`,
    ].join("\n");
  }
  if (providerName === "elevenlabs" && dotPath === "v1.voices.pvc.samples") {
    return `const res = await ${call}("voice_id", "sample_id", { /* ... */ });`;
  }
  if (
    providerName === "elevenlabs" &&
    (dotPath === "v1.voices.pvc.train" ||
      dotPath === "v1.voices.pvc.verification")
  ) {
    return `const res = await ${call}("voice_id", { /* ... */ });`;
  }
  if (
    providerName === "openligadb" &&
    (dotPath === "getbltable" || dotPath === "getgrouptable")
  ) {
    return [
      `const res = await ${call}({`,
      '  leagueShortcut: "bl1",',
      "  leagueSeason: 2024,",
      "});",
    ].join("\n");
  }
  if (providerName === "openligadb" && dotPath === "getgoalgetters") {
    return [
      `const res = await ${call}({`,
      '  leagueShortcut: "bl1",',
      "  leagueSeason: 2024,",
      "});",
    ].join("\n");
  }
  if (providerName === "simplefunctions" && dotPath === "api.public.query") {
    return [
      `const res = await ${call}({`,
      '  q: "Fed rate cut",',
      '  sources: ["kalshi", "polymarket"],',
      "  limit: 3,",
      "});",
    ].join("\n");
  }
  if (providerName === "simplefunctions" && dotPath === "data.v1.markets") {
    return [
      `const res = await ${call}({`,
      '  q: "newsom",',
      '  venue: "kalshi",',
      "});",
    ].join("\n");
  }
  if (
    providerName === "simplefunctions" &&
    dotPath === "data.v1.markets.featured"
  ) {
    return `const res = await ${call}({ n: 50 });`;
  }
  if (
    providerName === "simplefunctions" &&
    dotPath === "data.v1.markets.retrieve"
  ) {
    return `const res = await ${call}("KXPRESNOMD-28-GN");`;
  }
  if (providerName === "simplefunctions" && dotPath === "data.v1.search") {
    return [
      `const res = await ${call}({`,
      '  q: "rate cut",',
      "  limit: 10,",
      '  venue: "kalshi",',
      "});",
    ].join("\n");
  }
  if (providerName === "simplefunctions" && dotPath === "data.v1.movers") {
    return [
      `const res = await ${call}({`,
      '  window: "1h",',
      "  n: 50,",
      "  minVol: 1000,",
      '  dir: "both",',
      "});",
    ].join("\n");
  }
  if (providerName === "simplefunctions" && dotPath === "data.v1.orderbook") {
    return `const res = await ${call}("KXPRESNOMD-28-GN");`;
  }
  if (providerName === "simplefunctions" && dotPath === "data.v1.candles") {
    return [
      `const res = await ${call}("KXPRESNOMD-28-GN", {`,
      '  tf: "1h",',
      "  limit: 500,",
      "});",
    ].join("\n");
  }
  if (providerName === "simplefunctions" && dotPath === "data.v1.trades") {
    return `const res = await ${call}("KXPRESNOMD-28-GN", { limit: 50 });`;
  }
  if (providerName === "openligadb" && dotPath === "getmatchdata.byId") {
    return `const res = await ${call}({ matchId: 68720 });`;
  }
  if (
    providerName === "openligadb" &&
    dotPath === "getmatchdata.byLeagueSeason"
  ) {
    return [
      `const res = await ${call}({`,
      '  leagueShortcut: "bl1",',
      "  leagueSeason: 2024,",
      "});",
    ].join("\n");
  }
  if (
    providerName === "openligadb" &&
    dotPath === "getmatchdata.byLeagueSeasonGroup"
  ) {
    return [
      `const res = await ${call}({`,
      '  leagueShortcut: "bl1",',
      "  leagueSeason: 2024,",
      "  groupOrderId: 1,",
      "});",
    ].join("\n");
  }
  if (
    providerName === "openligadb" &&
    dotPath === "getmatchdata.byLeagueSeasonTeam"
  ) {
    return [
      `const res = await ${call}({`,
      '  leagueShortcut: "bl1",',
      "  leagueSeason: 2024,",
      '  teamFilterstring: "Bayern",',
      "});",
    ].join("\n");
  }
  if (providerName === "openligadb" && dotPath === "getmatchdata.byTeams") {
    return `const res = await ${call}({ teamId1: 16, teamId2: 40 });`;
  }
  if (providerName === "simplefunctions" && dotPath === "api.public.market") {
    return [
      `const res = await ${call}({`,
      '  ticker: "KXRATECUT-26DEC31",',
      "  depth: true,",
      "});",
    ].join("\n");
  }
  if (
    providerName === "simplefunctions" &&
    dotPath === "api.public.market.history"
  ) {
    return [
      `const res = await ${call}({`,
      '  ticker: "KXRATECUT-26DEC31",',
      "});",
    ].join("\n");
  }
  if (
    providerName === "simplefunctions" &&
    dotPath === "api.public.market.candles"
  ) {
    return [
      `const res = await ${call}({`,
      '  ticker: "KXRATECUT-26DEC31",',
      '  venue: "kalshi",',
      '  timeframe: "1m",',
      "  limit: 500,",
      "});",
    ].join("\n");
  }
  if (noArgument) return `const res = await ${call}();`;
  if (stringArgs) {
    const args = stringArgs.map((name) => JSON.stringify(name)).join(", ");
    return `const res = await ${call}(${args});`;
  }
  return `const res = await ${call}({ /* ... */ });`;
}

const KIE_GEMINI_HTTP_200_ERROR_NOTE = [
  "> **HTTP 200 error bodies:** this method rejects with `KieError` when an",
  "HTTP 200 JSON body has no `candidates` array and carries either KIE's",
  "numeric `code` envelope (`{ code, msg }`, any `code` other than 200) or a",
  "top-level `error` object (such as KIE docs' `{ error: { message, type } }`",
  "or Google's `{ error: { code, message, status } }`).",
].join(" ");

/**
 * README note for a Fireworks audio endpoint, deprecated upstream on 2026-06-10
 * and kept callable because part of the family still answers (ac-8l1x3z).
 * `state` is what that endpoint's host did with a valid key on 2026-11-05.
 */
function fireworksDeprecatedAudioNote(state) {
  return [
    "> **Deprecated:** Fireworks deprecated audio inference on 2026-06-10, gave",
    "no shutdown date, and no longer publishes a rate for it, so a cost",
    `estimate fails closed. On 2026-11-05 ${state}`,
    "This method still sends requests unchanged, but Fireworks may stop",
    "answering them without notice.",
  ].join(" ");
}

const FIREWORKS_AUDIO_HOSTS_STATE = [
  "`audio-prod` answered 401 to a valid key on real and made-up paths alike,",
  "and `audio-turbo` answered 503 with no healthy upstream.",
].join(" ");

const FIREWORKS_AUDIO_BATCH_STATE = [
  "`audio-batch` answered `submitted` to an empty request with",
  "`endpoint_id=audio-prod` or `audio-turbo`, and the status endpoint answered",
  "404 for the ids it issued. Whether a real submission runs is unproven.",
].join(" ");

/**
 * README notes for single endpoints, keyed `provider<TAB>label<TAB>method`:
 * the dot path the endpoint's README heading prints and the method its block
 * renders (`endpointNoteKey`). A key that names no rendered block fails the
 * run (`assertEndpointNotesMatch`) instead of dropping its note.
 */
export const ENDPOINT_NOTES = new Map([
  [
    "xai\tv1.videos.generations.imageToVideo\tPOST",
    [
      "Once xAI returns a `request_id`, `withRetry` will never start another",
      "video for this call. The helper retries transient status reads after",
      "`pollIntervalMs`. Each read counts toward `maxPolls`. The helper throws",
      "the last error after three consecutive failures or a failed final read.",
    ].join(" "),
  ],
  [
    "wavespeed\tapi.v3.bytedance.seedreamV5p5.edit\tPOST",
    "The `resolution` defaults to `1k`. Each edit has a base price of $0.020 at `1k` or `1.5k`, $0.035 at `2k`, or $0.079 at `3k`. Each input image adds $0.008.",
  ],
  ...[
    "gptImage2p6Sunburst.textToImage",
    "gptImage2p6Sunburst.edit",
    "gptImage2p6Flare.textToImage",
    "gptImage2p6Flare.edit",
    "gptImage2p5Sunburst.textToImage",
    "gptImage2p5Sunburst.edit",
    "gptImage2p5Flare.textToImage",
    "gptImage2p5Flare.edit",
  ].map((method) => [
    `wavespeed\tapi.v3.openai.${method}\tPOST`,
    "The optional `background` defaults to `opaque`. Use `auto` to let the model choose or `transparent` for a transparent PNG regardless of `output_format`. All three options have the same price.",
  ]),
  [
    "google\tv1.projects.locations.global.interactions\tPOST",
    [
      "Project-scoped global Vertex AI Interactions API route (requires OAuth2",
      "Bearer auth via `oauthToken`, not `x-goog-api-key`). Serves global-only",
      "video models `gemini-omni-1.2-flash` (3-15 s, $12/1M video-out tokens)",
      "and `gemini-omni-1.1-flash-preview` (3-10 s, $17.50/1M video-out tokens)",
      "at `360p`, `720p`, `1080p`, or `4k` across `16:9`/`9:16` with inline or",
      "GCS URI delivery, alongside $1.50/1M input and $9.00/1M text/reasoning",
      "output tokens. Also serves `lyria-3-pro-preview` (full songs up to 184 s,",
      "$0.08 each) and `lyria-3-clip-preview` (30 s clips) with `store: false`:",
      "the MP3 is the base64 `data` of the `audio` part in `steps[].content[]`,",
      "after text parts with the lyrics or structure and a caption. Lyria",
      "requests carry `Api-Revision: 2026-05-20`; calls without it came",
      "back `completed` with no `steps`.",
    ].join(" "),
  ],
  [
    "google\tv1.projects.locations.global.publishers.google.models.generateContent\tPOST",
    [
      "Project-scoped global Vertex AI route, required by global-only models",
      "such as `gemini-nano-banana-2.1` and `gemini-nano-banana-3` (express",
      "mode routes to `europe-west1` and returns 404). Nano Banana 2.1 supports",
      "1K/2K/4K image outputs and Nano Banana 3 adds 8K, across 14 aspect",
      "ratios and up to 14 input images. Both bill $1.50/1M input tokens ($0.15",
      "cached), $7.50/1M text/reasoning output tokens, and $30/1M image output",
      "tokens (`usageMetadata`). Nano Banana 3 alone also takes",
      "`imageConfig.background` (`AUTO`, `TRANSPARENT`, `OPAQUE`),",
      "`imageConfig.task` (`UPSCALE`, `SVG_LAYERING`) and binary-mask editing",
      "via `parts[].imageMetadata.referenceType` (`BASE_IMAGE`, `MASK`); the",
      "route refuses those fields for other models and refuses the",
      "combinations Google documents as HTTP 400 before fetch.",
      "`SVG_LAYERING` returns an `image/svg+xml` part and then a PNG preview;",
      "each layer or upscaled image bills as a separate image.",
    ].join(" "),
  ],
  [
    "google\tv1.projects.locations.publishers.google.models.generateContent\tPOST",
    [
      "Project-scoped regional and multi-region Vertex AI `generateContent` route,",
      "required by multi-region-only models such as `gemini-transcribe-1` (which",
      "returns 404 on `locations/global` and single regions). Routes `us` and `eu`",
      "to `aiplatform.{location}.rep.googleapis.com`, single regions (such as",
      "`us-central1`) to `{location}-aiplatform.googleapis.com`, and `global` to",
      "`aiplatform.googleapis.com` unless `baseURL` is overridden. Accepts",
      "`x-goog-api-key` or OAuth2 Bearer auth via `oauthToken`. For",
      "`gemini-transcribe-1`, pass inline or GCS audio parts and optional",
      "`generationConfig.audioTranscriptionConfig` (`mode` `VERBATIM` or `SMART`,",
      "`wordTimestamp`, `diarization`, `languageCodes`, `customVocabulary`,",
      "`sourceText`; `wordTimestamp` and `diarization` are refused with `SMART`);",
      "lists at $1.25/1M audio input tokens (~25 tok/s) and $7.50/1M text output",
      "tokens (`usageMetadata`).",
    ].join(" "),
  ],
  [
    "google\tv1.projects.locations.publishers.google.models.predictLongRunning\tPOST",
    [
      "Starts an asynchronous Vertex AI Veo video generation job (returns an",
      "operation `name` to poll with `fetchPredictOperation`). Routes multi-regions",
      "`us` and `eu` to `aiplatform.{location}.rep.googleapis.com`, single-region",
      "locations (such as `us-central1`) to `{location}-aiplatform.googleapis.com`,",
      "and `global` to `aiplatform.googleapis.com` unless `baseURL` is overridden.",
      "Accepts `x-goog-api-key` on regional and multi-region hosts or OAuth2 Bearer",
      "auth via `oauthToken` on regional, multi-region, and global hosts. Omit",
      "`parameters.storageUri` to return inline `bytesBase64Encoded` MP4 bytes, or",
      "pass `gs://...` to write to Cloud Storage.",
    ].join(" "),
  ],
  [
    "google\tv1.projects.locations.publishers.google.models.fetchPredictOperation\tPOST",
    [
      "Polls a Vertex AI Veo long-running operation returned by",
      "`predictLongRunning` until `done: true`, yielding `response.videos[]`",
      "with `bytesBase64Encoded` or `gcsUri` plus `mimeType`. When called",
      "through `apicity`, inline `bytesBase64Encoded` and `gcsUri` MP4 outputs",
      "are saved automatically to the output directory.",
    ].join(" "),
  ],
  [
    "openai\tv1.images.generations\tPOST",
    [
      "Serves `gpt-image-2.6-sunburst`, `gpt-image-2.6-flare`,",
      "`gpt-image-2.5-sunburst`, `gpt-image-2.5-flare` and `gpt-image-2`.",
      "The 2.6 models accept `complexity` (`low`, `medium` or",
      "`high`, default `high`, no extra fee) and `output_format` `gif` or",
      "`svg` (`svg` requires `n: 1`). `@apicity/cost` prices 2.6 raster",
      "images from the guide's calculator at $30/1M image output tokens",
      "(applying the `4.2` low and `3.3` medium multipliers) with a floor",
      "warning for unbilled input tokens; `auto`, `gif` and `svg` fail",
      "closed.",
    ].join(" "),
  ],
  [
    "openai\tv1.images.edits\tPOST",
    [
      "Serves `gpt-image-2.6-sunburst`, `gpt-image-2.6-flare`,",
      "`gpt-image-2.5-sunburst`, `gpt-image-2.5-flare` and `gpt-image-2`.",
      "Accepts `complexity` (`low`, `medium` or `high`), a visual `markup`",
      'overlay alongside `image`, `WIDTHxHEIGHT` custom sizes and `"gif"`',
      "output (edits do not support `svg`). `@apicity/cost` prices 2.6",
      "raster outputs at $30/1M image output tokens as a floor.",
    ].join(" "),
  ],
  [
    "nunchux\tv1.alibaba.services.aigc.videoGeneration.videoSynthesis\tPOST",
    [
      "Wan 3.0 Prime (`wan3.0-video-prime`) output costs $0.068 per second at 480P,",
      "$0.14 at 720P or $0.28 at 1080P, against $0.05, $0.10 or $0.20 for `wan3.0-video`.",
      "Its default of 5 seconds at 1080P costs $1.40. Both Wan 3.0 grades take 2–30",
      "whole seconds. Reference video adds its total length, capped at 15 seconds, at",
      "the same rate, and input plus output can't exceed 30 seconds.",
      "Wan 2.7 generation rates apply to `wan2.7-t2v`, `wan2.7-i2v` and `wan2.7-r2v`.",
      "Output costs $0.10 per second at 720P or $0.15 at 1080P.",
      "The default is 5 seconds at 1080P ($0.75). You can request 2–15 whole seconds.",
      "For reference video, add the total input clip length, capped at 5 seconds",
      "per request, at the same rate. Pass the reference video total as",
      "`costHints.inputDurationSeconds` when estimating.",
      "[Nunchux pricing](https://api.nunchux.com/pricing) ·",
      "[Wan billing](https://docs.nunchux.ai/partner-models/wan#billing-for-video-inputs)",
    ].join(" "),
  ],
  [
    "nunchux\tv2.bytedance.images.generations\tPOST",
    [
      "Seedream 5.5 returns one image URL in the response. To generate from a text",
      "prompt, omit `image`. For an edit, send one to ten",
      "HTTPS URLs or base64 image data URIs in `image`. A 1K or 1.5K output costs $0.02.",
      "A 2K output (the default) costs $0.035. Custom sizes up to 2,601,123 pixels",
      "use the lower rate. Each input image adds $0.008.",
      "[Nunchux pricing](https://nunchux.ai/pricing)",
    ].join(" "),
  ],
  [
    "nunchux\tv2.bytedance.contents.generations.tasks\tPOST",
    [
      "Serves Seedance 2.6 (`dreamina-seedance-2-6-261215`) at `720p`, `1080p` or",
      "`4k`, Seedance 2.6 Flash (`dreamina-seedance-2-6-flash-261215`) at `720p` or",
      "`1080p`, and Seedance 2.5 Flash (`dreamina-seedance-2-5-flash-261115`) at",
      "`480p` or `720p`. The items in `content` choose text-to-video, image-to-video",
      "or reference-to-video. Seedance 2.6 costs $11.70, $12.80 or $5.20 per million",
      "video tokens at `720p`, `1080p` or `4k`, and $7.00, $7.70 or $3.20 with a",
      "reference video. Seedance 2.6 Flash costs $4.70 or $4.20 at `720p` or `1080p`,",
      "and $2.80 or $2.50 with a reference video. The reference video's length also",
      "bills: pass it as `costHints.inputDurationSeconds`. On 2026-12-23 the Nunchux",
      "docs page did not list the 2.6 models yet; their resolutions come from the",
      "API's own refusals and their rates from the price feed.",
      "[Nunchux pricing](https://api.nunchux.com/pricing)",
    ].join(" "),
  ],
  [
    "nunchux\tv2.google.v1beta.interactions\tPOST",
    [
      "Nano Banana 3 (`gemini-nano-banana-3`) is served on this route only; `/v1`",
      "refuses it. The request takes the same fields as `v1.google.v1beta.interactions`,",
      "and the image comes back in the response. Set `image_size` to `1K` ($0.0336),",
      "`2K` ($0.0504) or `4K` ($0.113). An omitted size bills at 4K, and `512` is refused.",
      "[Nunchux pricing](https://nunchux.ai/pricing)",
    ].join(" "),
  ],
  [
    "nunchux\tv2.klingai.imageGeneration.klingImage4p0\tPOST",
    [
      "Send one prompt and up to ten named reference images or elements in `contents`.",
      "Reference images need public HTTPS URLs. Poll the returned `data.id` with",
      "`v2.klingai.imageTasks` for the completed images. The default is one 2K image.",
      "Each output costs $0.063 at 2K, $0.094 at 4K or $0.157 at 8K.",
      "Each reference adds $0.003 per task. For an automatic series, pass the returned",
      "image count in `costHints.outputImages` when estimating. [Nunchux pricing](https://api.nunchux.com/pricing)",
    ].join(" "),
  ],
  [
    "nunchux\tv2.openai.images.generations\tPOST",
    [
      "> Artificial Analysis ranks GPT Image 2.5 and 2.6 Sunburst and Flare",
      "at `max` quality, and GPT Image 2 at `high`. On 2.5 and 2.6, Nunchux",
      "offers `low`, `medium`, `high` and `auto`, which renders at `high`.",
      "`gpt-image-2` accepts `low`, `medium` and `auto`; `auto` renders at",
      "`medium`, and `high` returns 400, so the board's high setting cannot",
      "be reproduced. Only GPT Image 2.6 accepts `complexity`. Generation",
      "takes a text prompt and returns base64 images synchronously. The",
      "route rejects `xhigh` and `max` quality and the fields `images`,",
      "`mask`, `markup`, `stream` and `partial_images`. All five models",
      "bill $5 per million text-input tokens, $8 per million image-input",
      "tokens and $30 per million image-output tokens.",
      "[GPT Image](https://docs.nunchux.ai/partner-models/gpt-image) ·",
      "[Nunchux pricing](https://api.nunchux.com/pricing)",
    ].join(" "),
  ],
  [
    "nunchux\tv2.openai.images.edits\tPOST",
    [
      "> Artificial Analysis ranks GPT Image 2.5 and 2.6 Sunburst and Flare",
      "at `max` quality. On Nunchux these models support",
      "`low`, `medium`, `high` and `auto`, which renders at `high`.",
      "On `gpt-image-2`, choose `low`, `medium` or `auto`. The default",
      "is `auto`, which renders at `medium`. Only GPT Image 2.6 accepts",
      "`complexity`. An edit takes 1 to 16",
      "`images`, each with an HTTPS or `data:image` URL in `image_url`.",
      "You can also supply one `mask` or one `markup`. The synchronous",
      "response contains base64 image data. Streaming and partial images",
      "are unavailable. [GPT Image](https://docs.nunchux.ai/partner-models/gpt-image).",
      "All five models bill $5 per million text-input tokens, $8 per million",
      "image-input tokens (including the mask or markup), and $30 per million",
      "image-output tokens. [Nunchux pricing](https://api.nunchux.com/pricing).",
    ].join(" "),
  ],
  [
    "fireworks\tinference.v1.audio.transcriptions\tPOST",
    fireworksDeprecatedAudioNote(FIREWORKS_AUDIO_HOSTS_STATE),
  ],
  [
    "fireworks\tinference.v1.audio.translations\tPOST",
    fireworksDeprecatedAudioNote(FIREWORKS_AUDIO_HOSTS_STATE),
  ],
  [
    "fireworks\tinference.v1.audio.batch.transcriptions\tPOST",
    fireworksDeprecatedAudioNote(FIREWORKS_AUDIO_BATCH_STATE),
  ],
  [
    "fireworks\tinference.v1.audio.batch.translations\tPOST",
    fireworksDeprecatedAudioNote(FIREWORKS_AUDIO_BATCH_STATE),
  ],
  [
    "fireworks\tinference.v1.audio.batch\tGET",
    fireworksDeprecatedAudioNote(FIREWORKS_AUDIO_BATCH_STATE),
  ],
  [
    "polymarket\tclob.markets\tGET",
    [
      "> **Legacy compatibility:** current public market discovery is documented",
      "on the Gamma `/markets` pages. The CLOB `/markets` compatibility path",
      "is retained for existing callers and is documented by the CLOB OpenAPI",
      "spec.",
    ].join(" "),
  ],
  [
    "polymarket\tclob.placeOrder\tPOST",
    [
      "> For builder attribution, set `clobBuilderCode` in `createPolymarket`",
      "or pass `builder` to `placeOrder` to override it for one order.",
      "Use a `0x` prefix followed by 64 hex digits. When both options are",
      "omitted, the order is signed with 32 zero bytes.",
    ].join(" "),
  ],
  [
    "polymarket\tgamma.events\tGET",
    [
      "> **Deprecated upstream:** the replay fixture for the list form",
      "`GET /events?...` returned `Deprecation: true`,",
      "`Sunset: Fri, 01 May 2026 00:00:00 GMT`, and",
      '`Warning: 299 - "use /events/keyset"`. This compatibility method',
      "remains for existing bare-array `/events` callers; prefer",
      "`polymarket.gamma.events.keyset()` for new paginated event lists.",
    ].join(" "),
  ],
  [
    "kie\tgemini.post.v1.models.gemini36Flash.streamGenerateContent\tPOST",
    KIE_GEMINI_HTTP_200_ERROR_NOTE,
  ],
  [
    "kie\tgemini.post.v1.models.gemini37Flash.streamGenerateContent\tPOST",
    KIE_GEMINI_HTTP_200_ERROR_NOTE,
  ],
  [
    "kie\tgemini.post.v1.models.gemini38Flash.streamGenerateContent\tPOST",
    KIE_GEMINI_HTTP_200_ERROR_NOTE,
  ],
  [
    "kie\tgemini.post.v1.models.gemini4Neon.streamGenerateContent\tPOST",
    KIE_GEMINI_HTTP_200_ERROR_NOTE,
  ],
  [
    "kie\tveo.post.api.v1.veo.generate\tPOST",
    [
      "> KIE retired `veo3` (Quality) and `veo3_fast` on 2026-12-09.",
      'Since 0.34.0 the schema rejects both. Use `model: "veo3_lite"`',
      "for generation. KIE defaults to Lite, but cost estimates need",
      "an explicit model.",
    ].join(" "),
  ],
  [
    "kie\tveo.post.api.v1.veo.extend\tPOST",
    [
      "> Since 0.34.0 the schema rejects `fast` and `quality`. KIE retired",
      "both on 2026-12-09 and returns code 505 for either tier.",
      'Use `model: "lite"` or omit `model`. Both cost $0.15 per extension.',
    ].join(" "),
  ],
  [
    "kie\tpost.anthropic.v1.messages\tPOST",
    [
      "> **Latency:** this method uses the `createKie` `timeout`, which",
      "defaults to 30 s (30000 ms). KIE's agent proxy has answered it more",
      "slowly than that: the slowest successful call observed took 108 s",
      "(2026-09-30). Pass a larger `timeout` in milliseconds to",
      "`createKie`, for example `createKie({ apiKey, timeout: 300_000 })`.",
      "The option applies to every method of that client.",
    ].join(" "),
  ],
  [
    "machgen\tapi.v0.upscale.quote\tPOST",
    [
      "> **Undocumented upstream:** MachGen's REST docs do not list this",
      "endpoint (read 2026-10-26), so MachGen may change or remove it without",
      "notice. MachGen's web app prices an upscale with it before submitting,",
      "and the MCP server's `quote_video_upscale` tool",
      "([docs](https://www.machgen.ai/docs/mcp#tools)) is the documented form",
      "of the same check. The quote is free, creates no task and answers",
      "`{ cost_micros }`, the micro-USD the upscale of a source you own would",
      "bill; a recorded Topaz upscale billed exactly its quote. On 2026-10-26 a",
      "2160p Topaz Video Generative Fast upscale of a 4 s 480p task quoted",
      "596000 micros (recording",
      "`machgen/topaz-video-generative-fast-upscale-quote`).",
      "`resolveMachGenUpscaleEstimate` in `@apicity/cost` turns a quote into",
      "an estimate.",
    ].join(" "),
  ],
  [
    "machgen\tapi.v0.adapters.create\tPOST",
    [
      "> **Write capability:** the reserve answers a one-time `upload_url`",
      "that takes the `.safetensors` weights by `PUT` for 7 days, and anyone",
      "holding it can write the file, so keep it out of logs and recordings.",
      "apicity's recording of this call keeps only `https://storage.googleapis.com/***`.",
      "Reserving bills nothing, and `MiniMax-H3` is the only model with custom",
      "LoRAs (read 2026-11-11). `model` goes in the `?model=` query and the",
      "rest in the JSON body. Send the file to the latest `upload_url`, then",
      "commit it (`POST /api/v0/adapters/{adapter_id}/commit`). Reserving the",
      "same file and configs again returns the same `adapter` id and a fresh",
      "`upload_url`, which retires the previous one.",
    ].join(" "),
  ],
  [
    "machgen\tapi.v0.adapters.commit\tPOST",
    [
      "> **Send the file first:** `PUT` the `.safetensors` bytes to the",
      "reserve's `upload_url` with `Content-Type: application/octet-stream`.",
      "That URL belongs to Google Cloud Storage, not MachGen, so apicity has",
      "no method for it. Commit then checks the file's size, MD5 and",
      'safetensors header and answers the upload with `status: "ready"`',
      "(without `expires_at`, `chunk_size` or `upload_url`, read 2026-11-11).",
      "It bills nothing and is safe to repeat. A 409 means the file has not",
      "arrived or a newer reserve replaced its URL: reserve again and resend.",
    ].join(" "),
  ],
]);

const PROVIDER_NOTES = new Map([
  [
    "flow2api",
    [
      "Flow2API is a self-hosted FastAPI server that pools Google Flow",
      "accounts and serves Flow image and video models through Gemini- and",
      "OpenAI-style routes. It has no shared host: `baseURL` names your",
      "server (default `http://localhost:8000`, upstream's default), and the",
      "apicity CLI reads it from `FLOW2API_BASE_URL`. `v1.models()` reads the",
      "server's model catalog for free, `v1.models.aliases()` the base model",
      "names the resolver accepts with `generationConfig` (each with what it",
      "takes: aspect ratios, sizes, durations), and `v1beta.models()` the catalog",
      "in Gemini shape (`models/<id>` names); `v1beta.models.retrieve(model)`",
      "reads one entry by bare id, and an unknown id rejects with a 404",
      "(`Model not found: <id>`). `v1beta.models.generateContent(model,",
      "req)` generates an image (`nano-banana-3`: inline base64 in",
      "`candidates[0].content.parts`) or a video (`omni-1.2-flash`,",
      "`generationConfig.videoConfig.durationSeconds` 3 to 15, default 8: a",
      "`fileData.fileUri` link); one inline `video/*` part on an Omni model",
      "makes it a video edit that keeps the clip's length.",
      "`v1beta.models.streamGenerateContent(model, req)` takes the same request",
      "and resolves to an async iterable of Gemini-shaped chunks: progress text",
      "parts first (in Chinese whatever `Accept-Language` says), then the media",
      "part with `finishReason`; a generation error arrives as one event and",
      "rejects the iteration with `Flow2ApiError`. `v1.chat.completions(req)`",
      "is the OpenAI-compatible face of the same generation: `messages` (the",
      "last one carries the prompt and any `image_url` parts) or Gemini",
      "`contents`, plus `generationConfig`; it resolves to one",
      "`chat.completion` whose `choices[0].message.content` is the media as",
      "markdown (`![Generated Image](<url>)`, or an html `<video>` block),",
      "or with `stream: true` to an async iterable of chunks (progress as",
      "`reasoning_content`, then the media as `content`); its errors are",
      "FastAPI's `{ detail }` or `{ error: { message, status_code } }`. Video draws Google",
      "Flow credits from the server's account (Omni Flash 1.2: 3 a second at",
      "720p) and every generation a captcha solve, so never resubmit one",
      "automatically. Every call sends the server's API key",
      "as `Authorization: Bearer`, and `Accept-Language: en` so error text",
      "comes back in English. Errors reject with `Flow2ApiError`, which keeps",
      "the HTTP status and the body: FastAPI's `{ detail }` (a string, or a",
      "422 list of issues) or the Gemini-style",
      "`{ error: { code, message, status } }`. When Google Flow answers",
      "`UNKNOWN_MODEL_KEY`, which does not say what it refused, the error also",
      "has a `hint` naming the model, `thinkingLevel` and `imageSize` of the",
      "request; the CLI prints it. On 2026-12-25 Flow refused `nano-banana-3`",
      "with `thinkingLevel` `HIGH` at `4K` and `16:9` that way (tried once),",
      "though the same request without `thinkingConfig` rendered.",
      "`generateContent` answers only",
      "when the generation is done, so the default timeout, which also bounds",
      "a whole stream, is 25 minutes. Node's built-in `fetch` stops waiting for",
      "response headers after 300 s whatever the timeout, so a call that may",
      "run longer (an Omni edit has taken 312 s) belongs on",
      "`streamGenerateContent`, whose headers arrive at once.",
    ].join(" "),
  ],
  [
    "firecrawl",
    [
      "Firecrawl bills credits, not dollars. `v2.scrape` runs Alexandria data",
      "tools in its `alexandria` form: one `{ provider, capability, options }`",
      "call, or a batch of up to 20, each billing its tool's listed credits.",
      "Hirebase `jobs/search` finds live job postings at 2 credits per job",
      "returned, so `limit` caps the charge; an empty page costs nothing.",
      "`data.alexandria` holds one result per call, in order, and",
      "`data.creditsCost` the credits billed. The URL form of `v2.scrape` is",
      "not modelled yet. `v2.team.creditUsage()` reads the remaining and",
      "plan credits for free. Authentication uses `Authorization: Bearer`.",
      "Errors answer `{ success: false, error, code? }` and reject with",
      "`FirecrawlError`, which keeps the HTTP status, the upstream `code`",
      "(`unknown_capability`, `insufficient_credits`) and the body.",
    ].join(" "),
  ],
  [
    "bach",
    [
      "Bach is the video model of Video Rebirth, which serves it at bach.art;",
      'the leaderboards list it as "Bach 1.0 Pro (Video Rebirth)".',
      "`api.vdr.video.v2` creates an asynchronous video generation task",
      '(`t2v`, `i2v`, `r2v`, or `r2v` with `task_mode: "edit"`) and answers',
      "with `data.task_id`; `api.vdr.video.v2.retrieve(taskId)` reads that",
      "task for free until `data.status` is `TASK_SUCCEEDED`, when",
      "`data.video_url` holds the video, or `TASK_FAILED`, when `data.message`",
      "says why (`TASK_PENDING` and `TASK_PROCESSING` are still waiting). A",
      "finished task states its billed output seconds in",
      "`data.usage.video_output` (0 on failure). Generated and reference video",
      "seconds bill by output resolution: 480p $0.03/s, 1080p $0.12/s, 4k",
      "$0.24/s across `Bach-1.0-Pro`, `Bach-1.0-Pro-Ads` and",
      "`Bach-1.0-Pro-Film`. Reference images and audio are free. At 480p,",
      "the recorded 5-second text-to-video task (`t2v`) cost $0.15. The",
      "4-second reference-to-video task (`r2v`) cost $0.12 with one image",
      "in `input.reference_inputs`, named `@Image1` in the prompt. After a",
      "timeout, query the same id again to avoid paying for a second task.",
      "`api.vdr.batchUpload.commit` uploads reference images, videos",
      "and audio for free and answers with `data.batch_id`. Send public URLs",
      "or Base64 data as `{ upload_type, images }`, and local files as",
      "`{ files }` (a `File`, or a `Blob` with a media `type`), with `items`",
      "for a list of URLs or Base64 data in the same batch. Raise `timeout`",
      "for large files. `api.vdr.batchUpload.status(batchId)` reads the batch",
      "for free until `data.status` is `TASK_SUCCEEDED`. That means finished,",
      "not that every file was uploaded: each item of `data.results` has its",
      "own `status`, with an `image_url` good for 30 days or an",
      "`error_message`. Match results by `index`, because their order varies.",
      "Give each URL or Base64 asset its own `image_name` or none: a repeated",
      "name replaces the earlier file, and its link can go on serving the old",
      "one.",
      "The key starts with `sk-bach-` and goes in `Authorization:",
      "Bearer`; Bach's older Access Key and Secret Key pairs, which sign a",
      "token, are not supported. Errors answer `{ code, message, data? }` and",
      "reject with `BachError`, which keeps the HTTP status, the body and",
      "that `code` (1000 for invalid input, 1200 for an unknown task or batch, 1100",
      "for a rejected key).",
    ].join(" "),
  ],
  [
    "agnes",
    [
      "Agnes AI (Sapiens AI) serves its video models asynchronously:",
      "`v1.videos` creates a task (Agnes Video 3.0 Preview is text-to-video at",
      "1080P, 0.08 USD per output second) and answers at once with a",
      "`video_id`, and `agnesapi` reads that task with the `model_name` it",
      "was created with until `status` is `completed`, when the top-level",
      "`url` holds the video, or `failed`; `queued`, `pending` and",
      "`in_progress` are still waiting. A query is free; a query timeout, a",
      "429 or a 5xx does not fail the task, so query the same `video_id`",
      "again and never resubmit a paid create automatically. A task can wait",
      "at `pending` for most of an hour, and Agnes may then fail it with",
      "`error.code` `task_failed`. A create made while the video queue is",
      "full answers 503 with `code` `video_queue_full` and no task id;",
      "retry it later. The query path",
      "has no `/v1` prefix. The key goes in `Authorization: Bearer`. Errors",
      "answer `{ error: { code, message, type } }`, or the gateway's flat",
      "`{ code, message, data }`, and reject with `AgnesError`, whose `code`",
      "is that envelope code (404 for an unknown task, `video_queue_full`)",
      "and `type` its type (`AgnesAI_error` for a rejected key).",
    ].join(" "),
  ],
  [
    "nunchux",
    "Nunchux account credits and plan limits. `v1.credits()` is free and " +
      "takes no job slot, but counts toward the request rate limit. " +
      "Authentication uses `Authorization: Bearer`. `NunchuxError` preserves " +
      "the HTTP status, error code and body across standard and partner errors.",
  ],
  [
    "omkar",
    [
      "Omkar Cloud's TikTok Scraper scrapes TikTok live on every call, so a",
      "feed call returns a fresh batch each time. The key goes in the",
      "`API-Key` header. The free plan allows 1,000 successful (HTTP 200)",
      "requests a month; errors are not charged, and",
      "`GET https://tiktok-scraper.omkar.cloud/account/usage` reports usage",
      "without spending a request. Every gateway error is JSON with a stable",
      "`code` (`missing_api_key`, `invalid_api_key`, `quota_exceeded`,",
      "`rate_limited`, ...), which rejects with `OmkarError` (`code`).",
      "Media and subtitle links are signed TikTok CDN URLs that expire.",
    ].join(" "),
  ],
  [
    "wavespeed",
    [
      "WaveSpeed runs one endpoint per model id: a model call answers at once",
      "with a prediction id in `data.id`, and `api.v3.predictions.result`",
      "reads that prediction until `data.status` is `completed`, when",
      "`data.outputs` holds the results, or `failed`, `cancelled`, `timeout`",
      "or `deleted`. Poll at least 2 s apart, and never resubmit a model call",
      "automatically: a submit whose answer was lost may still have created,",
      "and billed, a task. The key goes in `Authorization: Bearer`. API",
      "errors answer `{ code, message }` and reject with `WaveSpeedError`,",
      "whose `code` is that envelope code (404 for an unknown prediction).",
      "Output URLs are temporary.",
    ].join(" "),
  ],
  [
    "tiktok-creative-center",
    [
      "These are unofficial, undocumented endpoints behind TikTok Creative",
      "Center's Trending videos page",
      "(https://ads.tiktok.com/creative/creativeCenter/trends/video), and",
      "TikTok can change or remove them without notice. They need no key.",
      "Without a TikTok One session every list holds the top 4 rows of",
      "page 1, whatever `page` and `limit` ask, and the client does not",
      "support a session cookie. TikTok sends item, author and creator ids as",
      "JSON numbers above 2^53, so `itemID`, `authorID` and `creatorID` come",
      "back as strings with every digit. Creative Center reports a failure as",
      "HTTP 200 with a nonzero `BaseResp.StatusCode`, which rejects with",
      "`TiktokCreativeCenterError` (`statusCode`). The overview reports the",
      "latest daily, weekly and monthly period ends, the values a list's",
      "`periodEndTimestamp` takes. A row's video page is",
      "`https://www.tiktok.com/@<handlerName>/video/<itemID>`; `videoURL`",
      "is a signed CDN link that expires.",
    ].join(" "),
  ],
  [
    "endless",
    [
      "Endless's public social endpoints need no key; its authenticated API",
      "is not covered. `region` is a slug from",
      "`EndlessTikTokTrendsRegionSchema.options` for TikTok trends or",
      "`EndlessTrendsRegionSchema.options` for X trends, and any other value",
      "is a 404 whose `EndlessError.code` is `invalid_path_parameter`. Every",
      "call sends `Endless-Api-Version: 1` unless `apiVersion` names another",
      "major.",
    ].join(" "),
  ],
  [
    "openai",
    [
      "Realtime voice over WebRTC: `openai.post.v1.realtime.calls({ sdp,",
      "session })` sends the browser's SDP offer and resolves to the SDP",
      "answer plus the `callId` (from the `Location` header). The",
      "`@apicity/openai/realtime` subpath exports `connectOpenAiRealtime`, which",
      "opens a server-side WebSocket to that call (`callId`) or to a new",
      "session (`model`): `send()` client events such as `session.update`, and",
      "receive server events through `onEvent`.",
      "`openai.post.v1.realtime.calls.hangup(callId)` ends the call.",
      "GPT-Live (`gpt-live-1.2`, `gpt-live-1.1`, and `gpt-live-1` until",
      "2027-06-01): `openai.post.v1.live.sessions({ session, transport })`",
      "creates a Live session from a WebRTC SDP offer, or places an outbound",
      "SIP call, and resolves to `session.id` plus the SDP answer. A WebRTC",
      "create bills 15 seconds of voice at initialization, credited once the",
      "session runs. `gpt-live-1.2` also takes the caller's camera: add an",
      "H.264 video section to the offer (0.02 USD per minute of video on top",
      "of the 0.05 USD active rate). `session.speech_eagerness` (`low`,",
      "`medium`, `high`) sets how readily it replies in a pause, and",
      "`delegation.responses.include_input_audio` sends the caller's last turn",
      "as audio to the Responses backend.",
      "Over the primary WebSocket, `openai.ws.v1.live.sessions({ onEvent })`",
      "(or `connectOpenAiLive` from `@apicity/openai/realtime`) opens",
      "`wss://api.openai.com/v1/live/sessions`: `send()` `session.start`",
      "(model, `audio.format`, voice, delegation), wait for `session.started`,",
      "stream base64 audio with `session.input_audio.append`, and end with",
      "`session.close`, whose `session.closed` event carries `usage.seconds`.",
    ].join(" "),
  ],
  [
    "binance",
    [
      "Binance coverage is focused on public REST market-data reads across",
      "Spot, USD-M Futures, COIN-M Futures, and Options.",
      "The COIN-M Old Trades Lookup endpoint (`GET /dapi/v1/historicalTrades`) is intentionally not exposed because Binance requires an API key for it.",
      "USD-M Old Trades Lookup (`GET /fapi/v1/historicalTrades`), signed trade, account, and user endpoints are out of scope.",
    ].join(" "),
  ],
  [
    "simplefunctions",
    [
      "SimpleFunctions exposes two REST surfaces here: analytical Query API",
      "calls use `https://simplefunctions.dev`, while real-time market-data",
      "calls under `simplefunctions.data.v1.*` use the separate",
      "`https://data.simplefunctions.dev/v1` data API base URL.",
      "Authenticated dashboard, thesis, portfolio, alerting, tool, and runtime",
      "routes also live under `simplefunctions.api.*` on the analytical host.",
      "`simplefunctions.api.public.market({ ticker })` mirrors",
      "`sf inspect <ticker> --json`; pass `depth: true` for the public",
      "orderbook view used by `sf book <ticker> --json`.",
      "The current public WebSocket endpoint is `wss://app.simplefunctions.dev/ws`;",
      "do not model `wss://data.simplefunctions.dev/v1/ws` as active until",
      "upstream routing changes.",
    ].join(" "),
  ],
  [
    "openligadb",
    [
      "OpenLigaDB is a public read-only API. `createOpenLigaDB()` does not",
      "take credentials, and the provider does not send auth headers.",
    ].join(" "),
  ],
  // Return types stay generic by design (GF-S4..S10); the typed path is the
  // exported response schemas (ac-j3d6ki.7).
  [
    "googleflow",
    [
      "Every method resolves to the generic `GoogleFlowResponse` and never",
      "validates the response body. For typed access, parse the result with",
      "the response schema the package exports for that endpoint; each schema",
      "has a same-name `z.output` type. For example,",
      "`GoogleFlowImagesResponseSchema.parse(await flow.v1.images(req))` types",
      "`media[].image.generatedImage.fifeUrl`. The schemas follow useapi.net's",
      "documented response models and are not yet verified against live",
      "responses, so parsing reports any drift instead of trusting it.",
    ].join(" "),
  ],
  [
    "machgen",
    [
      "Image generation uses the same `api.v0.generate` method: set",
      "`task_type` to `T2I` or `I2I` and supply `image_config` with `height`",
      "and optional `width`/`aspect_ratio`. For automatic sizing on GPT Image, send",
      '`image_config: { size_mode: "auto" }` and omit `height`, `width` and `aspect_ratio`.',
      "Automatic sizing has no upfront cost estimate. The frontier image IDs are",
      "`GPT-Image-2`, `GPT-Image-2.5-Sunburst`, `GPT-Image-2.5-Flare`,",
      "`GPT-Image-2.6-Sunburst`, `GPT-Image-2.6-Flare`, `Nano-Banana-2` and `Nano-Banana-2.1`. Edits take public HTTP(S)",
      "`src_image_urls`, up to 16 on the GPT Image models and 14 on the Nano",
      "Banana models (`MACHGEN_I2I_MAX_IMAGES`), or previous image",
      "`src_task_ids`. GPT Image edits accept `src_mask_url`. Versions 2.5 and 2.6 also accept `src_markup_url`.",
      "An edit can include either a mask or markup. On 2.6, `continuation_task_id` alone can supply the source for a continued edit.",
      "GPT Image accepts a `safety_identifier` of up to 128 characters.",
      "`Seedream-5.5` is registered for T2I and I2I. It is private on this account; the docs page was re-read 2026-11-20.",
      "An edit takes up to 10 public HTTP(S) source images. Output is PNG or JPEG.",
      "Backgrounds are auto, opaque or transparent, and transparent needs PNG.",
      "Automatic sizing may set `resolution` to `1K`, `1.5K` or `2K` and has no upfront estimate.",
      "Square presets are 1024, 1536 and 2048. A custom size is 921,600 to 4,624,220 pixels.",
      "`image_output.layers` extracts extra images: omit `background`, and `max_images` is the priced output count. `watermark` passes through.",
      "`safety_identifier` is at most 64 ASCII characters.",
      "The docs price is 0.008 USD per input image plus 0.020 USD per output through 2,601,123 pixels, or 0.035 USD through 4,624,220.",
      "The public pricebook the same day lists one flat 0.020 USD per image and no input surcharge.",
      "`MAI-Image-2.7` and `MAI-Image-2.7-Flash` are registered for T2I and I2I (read 2026-12-07 from this account's model list and `/pricing`). Both list the same settings.",
      "An edit takes up to 5 public HTTP(S) JPEG or PNG source images, and output is PNG across 16 fixed sizes (1K and 2K tiers across 8 aspect ratios).",
      "T2I accepts `auto` or `transparent` backgrounds; I2I accepts no background setting. Automatic sizing, masks, markup, continuation and `safety_identifier` are unsupported.",
      "MachGen bills both by token usage: `MAI-Image-2.7` at $5 per 1M text input tokens, $8 per 1M image input tokens and $34 per 1M image output tokens, `MAI-Image-2.7-Flash` at $1.75, $2.50 and $10. Pass `costHints.inputTokens`, `costHints.imageInputTokens` and `costHints.imageOutputTokens` from the task `usage` to price a call; upfront estimates fail closed without them.",
      "`Muse-Image-2.0` (Muse Image 2) is registered for T2I and I2I (read 2026-12-23 from this account's model list, the docs and MachGen's 400s). MachGen offers it to accounts with early access.",
      "It takes 20 fixed sizes: a 1K and a 2K pair in each of `21:9`, `16:9`, `3:2`, `4:3`, `5:4`, `1:1`, `4:5`, `3:4`, `2:3` and `9:16`, listed in `MACHGEN_IMAGE_SURFACES[model][task_type].sizes`. Send `width` and `height`, or `height` with `aspect_ratio`; a `height` alone is a square.",
      "An edit takes up to 10 public HTTP(S) JPEG, PNG or WebP source images. The model takes none of the `image_output` render settings, and no automatic sizing, mask, markup, continuation or `safety_identifier`.",
      "The public pricebook bills one flat 0.005 USD per image with no Generation Credit, and the docs say that rate covers both sizes and the source images. The recorded 1024×1024 generation billed exactly 0.005 USD, took 404 s and returned a WebP; no edit is recorded.",
      "Use `MACHGEN_IMAGE_SURFACES[model][task_type]` to look up supported settings.",
      "In `image_output`, set `quality`, `background`, `output_format`, JPEG/WebP `output_compression` or raster `partial_images`.",
      "GPT Image 2.6 adds `complexity` and GIF controls (`frame_count`, `frame_duration_ms`) for both tasks. T2I also supports SVG author settings (`svg.model`, `svg.reasoning.effort`).",
      "Unregistered image model aliases follow the field types and bounds and may pass additional output settings.",
      "For GPT Image 2.x (`GPT-Image-2`, `GPT-Image-2.5-*`, `GPT-Image-2.6-*`, both `T2I` and `I2I`; surfaces with `maxImageOutputs: 10`), top-level `n` (integer 1-10) submits independent image tasks in one request: `task_id` identifies the first task, `task_ids` lists every submitted task ID in order when `n > 1`, and each task is polled and billed separately (`@apicity/cost` multiplies the per-task estimate by `n`). Omit `n` or set `n: 1` for SVG output, `image_output.layers` or `image_output.max_images`. If submission stops partway through, MachGen answers a `partial_admission` error and lists already-admitted task IDs in the comma-separated `X-MachGen-Task-Ids` response header — retrieve those tasks instead of retrying the whole request, which can duplicate charges.",
      "Poll `api.v0.tasks` for `task_output.image`. GPT",
      "Image 2 defaults to high quality;",
      '`optimization_level: "EXPRESS"` selects low quality. The recorded',
      "1280×544 EXPRESS request billed $0.001385 before Generation Credit (and $0.00277 across two independent tasks with `n: 2`).",
      "For GPT Image 2.6, the requested dimensions and `image_output.quality` determine the output-token count.",
      "With auto or omitted quality, MachGen reserves the maximum price and bills the quality it returns.",
      "Each source image in an edit adds 7,024 tokens. The discounted rate is $0.000021 per token.",
      "Sunburst and Flare bill the same. At low quality, the recorded 1280×720 generations billed $0.009345 each.",
      "The recorded 720×1280 edits with one source image billed $0.156849 each.",
      "Send `Alibaba-Wan-3.0` requests with MachGen's documented",
      '`video_config`: `aspect_ratio: "adaptive"`, `fps: 30` and `audio: true`.',
      "On 2026-10-22, seven Wan 3.0 tasks that omitted `aspect_ratio` and",
      "`fps` and sent `audio: false` were accepted, then failed upstream with",
      "`Request Rejected` at zero charge. With the documented config, 2-second",
      "480p T2V, I2V and R2V requests completed. Which of the three fields",
      "MachGen requires has not been isolated.",
      "`Gemini-Omni-1.2-Flash` is on this account's model list (read",
      "2026-11-19) and absent from the public docs. T2V and I2V take 360,",
      "720, 1080 or 2160, 16:9 or 9:16, and 3-15 s. R2V also takes adaptive",
      "and a smart duration, up to 6 images and 3 videos, and reference,",
      "edit or extend. The public pricebook bills 0.023172 USD/s at 360p",
      "with no Generation Credit. A recorded 360p 3 s clip billed 0.073664",
      "USD against that quote of 0.069516 USD.",
      "`Seedance-2.5-Flash` is on the pricing page and this account's model",
      "list (read 2026-11-25) and absent from the public docs table. It takes",
      "480p or 720p and -1 or 4-30 s for T2V, I2V and R2V; I2V is adaptive",
      "only and takes an end frame. R2V keeps the documented 9 image, 3 video",
      "and 3 audio reference ceilings, although the model list allows 10, 5",
      "and 5. The public pricebook bills 0.067253 USD/s at 480p with no",
      "Generation Credit, and a recorded 480p 4 s image-to-video billed",
      "exactly that quote, 0.269012 USD.",
      "`Seedance-2.6` is on this account's model list and the public pricebook",
      "(read 2026-12-23) and absent from the docs' models table. It takes 720,",
      "1080 or 2160 and -1 or 4-30 s for T2V, I2V and R2V, with no 480p and no",
      "draft mode; I2V is adaptive only and takes an end frame. R2V takes up to",
      "30 images, 10 videos and 10 audio clips. It is also the video-to-video",
      'surface: `reference_video_operation: "edit"` changes a source video of',
      'at least 4 s and keeps its length, and `"extend"` continues one; send',
      '`aspect_ratio: "adaptive"` with both. Prompts take up to 25,000',
      "characters. The public pricebook bills 0.25272 / 0.62208 / 1.01088",
      "USD/s at 720p / 1080p / 2160p, or 0.1512 / 0.37422 / 0.62208 on input",
      "plus output seconds with a reference video, gross before a 15%",
      "Generation Credit. A recorded 720p 4 s image-to-video billed 1.01088 USD",
      "gross, the estimate, and 0.859248 USD net.",
      "`Kling-v4.5-preview` (Kling 4.5 Preview) is wired for T2V and I2V, from",
      "this account's model list, MachGen's 400s and the docs (read",
      "2026-12-23). Both take 480 or 1080, -1 (Smart) or 3-45 s and 24 fps.",
      "T2V takes `adaptive`, `16:9`, `9:16`, `1:1`, `4:3`, `3:4` or `21:9`, and",
      "prompts up to 52,000 ASCII or 22,000 other characters. I2V has no",
      "aspect_ratio (the first image sets it) and takes a start frame, both",
      "ends, or an end frame alone (`keyframe_indices: [-1]`). Name the images",
      "`@image1` and `@image2` in the prompt; MachGen caps it at 52,000",
      "characters after expanding them, which the schema does not check. Each",
      "side of an image is at least 300 pixels, its width-to-height ratio 2:5",
      "to 5:2 and its file at most 30 MiB. The model",
      "always generates sound; there is no audio switch. A 480p clip is a",
      "draft, with or without `draft: true` (which MachGen refuses at 1080p);",
      "within 14 days, `draft_source_task_id` with `height: 1080` renders it as",
      "a separately billed final. The public pricebook re-read 2026-12-28",
      "bills 0.066 / 0.246 USD/s at 480p / 1080p, gross before a 15%",
      "Generation Credit; a Smart length bills the delivered seconds rounded",
      "up. The recorded 480p 3 s text-to-video and image-to-video each billed",
      "0.147 USD on 2026-12-23, before this rate, and their task metadata",
      "read `draft: true` although neither request had a `draft`.",
      "`Kling-v4` (Kling 4.0) is wired for I2V and R2V, from this account's model",
      "list, MachGen's 400s and the docs (read 2026-12-17); the model list",
      "also names T2V. Both take 720, 1080 or 2160, -1 (Smart) or 3-30 s and",
      "24 fps. I2V has no aspect_ratio (the image sets it) and takes a start",
      "frame, both ends, or an end frame alone. R2V takes `adaptive`, `16:9`,",
      "`9:16`, `1:1`, `4:3`, `3:4` or `21:9`, up to 10 images and 5 videos",
      "(15 in all, no audio), and `reference` or `edit` (edit still validates",
      '`duration_secs`). `video_config` adds `dynamic_range` (`"sdr"` or',
      '`"hdr"`, HDR at 1080p and 2160p only; MachGen answered 403 to it for',
      'this account), `watermark`, `audio_source` (`"native"` or',
      '`"original"`), `image_roles` (`first_frame`, `middle_frame`,',
      "`last_frame`, `reference_image`), `voice_references` (up to 3) and up",
      "to 7 `element_ids`/`element_handles`. The public pricebook bills",
      "0.157 / 0.235 / 0.549 USD/s at 720p / 1080p / 2160p without input",
      "video and 0.094 / 0.141 / 0.329 USD/s with an R2V reference video",
      "(on `max(ceil(input) + output, 2 * output)` seconds), gross before a",
      "15% Generation Credit, with no audio or HDR axis; non-empty",
      "`element_ids` fails closed. Recorded 720p 3 s image-to-video and",
      "one-image reference-to-video calls each billed 0.471 USD gross,",
      "the estimate, and 0.40035 USD net.",
      "`Eleven-v4` (ElevenLabs v4) speech runs on the same call. `T2S` speaks",
      "`prompt` (up to 10,000 characters) in `audio_config.voice_id`; `T2D`",
      "speaks `audio_config.turns` (`{ voice_id, text }`, up to 2,000",
      "characters and 10 distinct voices) and ignores `prompt`. Voice IDs come",
      "from the account's voice library, for example the premade",
      "`JBFqnCBsd6RMkjVDRZzb` (George). Both tasks take `stability` and",
      "`similarity_boost` (0-1), `apply_text_normalization` (`auto`, `on` or",
      "`off`) and an mp3 or opus `output_format` (default `mp3_44100_128`);",
      "`MACHGEN_SPEECH_SURFACES[model][task_type]` lists them, and MachGen",
      "refuses any other `audio_config` field. Poll `api.v0.tasks` for",
      "`task_output.audio`. The public pricebook bills 0.00008 USD per",
      "character of the spoken text with no Generation Credit, and the",
      "recorded six-character `T2S` billed exactly 0.00048 USD.",
      "`Fish-S3-Pro` (Fish Audio S3 Pro) also runs on `api.v0.generate` for",
      "`T2S` and `T2D` (up to 1,000 characters, counted as code points; up to",
      "20 turns across 10 distinct voices for `T2D`), with Fish Audio premade",
      "voices such as `933563129e564b19a115bedd57b7406a` (Sarah). Both tasks",
      "take `apply_text_normalization`, `normalization_language` (1-35",
      "ASCII `[A-Za-z0-9_-]` characters), `temperature` (0-1), `top_p`",
      "(0.01-1), `repetition_penalty` (0-2), `volume` (-20 to 20) and 21",
      "`wav`, `pcm`, `mp3` or `opus` `output_format` values (default",
      "`mp3_44100_128`); `T2S` also accepts `speed` (0.5-2.0). The public",
      "pricebook bills 0.000015 USD per UTF-8 byte of the spoken text (with",
      "`<|speaker:N|>` line prefixes for `T2D`) and no Generation Credit, and",
      "the recorded six-byte `T2S` billed exactly 0.00009 USD.",
      "`Fish-Drama-3` (Fish Audio Drama 3) takes the same `T2S` and `T2D`",
      "requests, voices and limits as `Fish-S3-Pro` at 0.00005 USD per UTF-8",
      "byte, and the recorded six-byte `T2S` billed exactly 0.0003 USD; its",
      "`AUDIO_EDIT` task is not wrapped.",
    ].join(" "),
  ],
]);

function renderBinancePublicDataGuide() {
  return [
    "## Public Market Data",
    "",
    "`createBinance()` works without credentials for the public market-data",
    "surface. Pass `apiKey` only when you intentionally call a Binance",
    "endpoint that is documented as API-key or `MARKET_DATA`; signed trade,",
    "account, and user-data-stream endpoints are not exposed by this package.",
    "",
    "| Surface | Namespace | Default host | Auth |",
    "|---------|-----------|--------------|------|",
    "| Spot REST | `binance.api.v3.*` | `https://api.binance.com` | No key for public market data; optional `apiKey` header when supplied |",
    "| Spot market-data-only REST | `binance.api.v3.*` with `spotBaseURL` | `https://data-api.binance.vision` | No key |",
    "| USD-M Futures | `binance.fapi.v1.*`, `binance.fapi.v2.*`, `binance.futures.data.*` | `https://fapi.binance.com` | No key for exposed endpoints |",
    "| COIN-M Futures | `binance.dapi.v1.*`, `binance.coinMFutures.data.*` | `https://dapi.binance.com` | No key for exposed endpoints |",
    "| Options | `binance.eapi.v1.*` | `https://eapi.binance.com` | No key for exposed endpoints |",
    "",
    "To send existing Spot public calls to Binance's market-data-only host,",
    "override the Spot base URL. This keeps the same `api.v3` method paths",
    "while changing the host:",
    "",
    "```typescript",
    "const binance = createBinance({",
    '  spotBaseURL: "https://data-api.binance.vision",',
    "});",
    "",
    "const exchangeInfo = await binance.api.v3.exchangeInfo({",
    '  symbol: "BTCUSDT",',
    "  showPermissionSets: false,",
    "});",
    "```",
    "",
    "You can also configure every public host explicitly:",
    "",
    "```typescript",
    "const binance = createBinance({",
    "  publicBaseURLs: {",
    '    spot: "https://data-api.binance.vision",',
    '    spotData: "https://data-api.binance.vision",',
    '    fapi: "https://fapi.binance.com",',
    '    dapi: "https://dapi.binance.com",',
    '    eapi: "https://eapi.binance.com",',
    "  },",
    "});",
    "```",
    "",
    "`binance.public.*` contains explicit no-auth smoke aliases for each",
    "public surface, and `binance.public.coinMFutures.*` mirrors the COIN-M",
    "public REST tree. Use the top-level namespaces above for the full",
    "implemented market-data surface.",
    "",
    "The `https://data.binance.vision` static archive serves public ZIP and",
    "checksum files for historical Spot, USD-M, and COIN-M datasets. It is",
    "intentionally outside this JSON REST provider; archive downloads need",
    "separate binary/checksum handling and tests.",
    "",
  ].join("\n");
}

function renderSimpleFunctionsPublicMarketGuide() {
  return [
    "## Public Market APIs",
    "",
    "`simplefunctions.api.public.*` mirrors the hosted `/api/public/*`",
    "surface on `https://simplefunctions.dev`. Most basic reads work without",
    "an API key. Passing `createSimpleFunctions({ apiKey })` adds the",
    "`Authorization: Bearer ...` header and may unlock higher rate limits,",
    "higher model tiers, or user-specific overlays on routes that support",
    "them.",
    "",
    "Most public routes are CDN cached with `Cache-Control: public,",
    "s-maxage=N`; route TTLs vary. Common TTLs are: markets, scan, and",
    "screen at 60 seconds; query, query-gov, and query-econ at 5-10 minutes",
    "in memory plus 5 minute CDN stale-while-revalidate; index and regime at",
    "30 seconds; legislation and congress members at 1 hour ISR.",
    "",
    "| Group | Methods | Purpose |",
    "|-------|---------|---------|",
    "| Markets | `markets`, `newmarkets`, `scan`, `screen`, `screenByTickers`, `search`, `market`, `market.history`, `marketMicrostructureHistory`, `liveTickers`, `market.candles` | Market universe, recently listed markets, keyword/series/market scans, indicator screens, explicit ticker screens, search, detail, history, spread/depth/flow history, live-priced tickers, and OHLCV candles. |",
    "| Cross-venue | `crossVenue.pairs`, `crossVenue.stats` | Kalshi to Polymarket pairs, pair counts, and confidence distribution. |",
    "| Regime and index | `regime.scan`, `index`, `index.history`, `calibration` | Current regime labels, SimpleFunctions Index v2 gauges, index history, and calibration. |",
    "| Probability index | `odds`, `oddsMd` | Liquidity-weighted YES probability snapshot for the `/odds` page, refreshed every 15 minutes; `oddsMd` is the Markdown variant for agents, capped at 500 slugs upstream. |",
    "| Calendar and milestones | `calendar`, `yieldCurves`, `yieldCurves.event` | Upcoming resolutions and event yield curves. |",
    "| Liquidity and contagion | `liquidityByTheme`, `contagion` | Liquidity grouped by theme and lagging related markets. |",
    "| Government data | `queryGov`, `legislation`, `legislation.byBillId`, `congress.members`, `congress.member` | Congress-mirror-backed bill, member, and treaty search plus bill/member detail. |",
    "| Economic data | `queryEcon`, `fred`, `databento`, `tradMarkets` | FRED-mirror-backed series search, FRED details, Databento traditional markets, and traditional market anchors. |",
    "| Content | `query`, `topic`, `answer`, `glossary`, `glossary.entry`, `guide`, `highlights`, `briefing`, `diff`, `discuss` | Headline cross-venue search, topic and stable answer data, glossary, agent guide, editorial highlights, briefing, daily diff, and discussion topics. |",
    "| Skills | `skills`, `skill` | Public skill catalog and one skill by slug. |",
    "| Theses and opinions | `theses`, `thesis`, `opinions`, `opinions.entry` | Public theses and editorial opinions. |",
    "| Technicals | `technicals`, `technicals.entry` | Technical guides and one guide by slug. |",
    "| Ideas | `ideas`, `ideas.byId` | Trade ideas and one idea by id. |",
    "| Context | `context` | Global market context without thesis payloads. |",
    "",
    "### Market candles",
    "",
    "`simplefunctions.api.public.market.candles` is the hosted API mapping for",
    "the strict `market.candles` SDK/Agent contract. The Vercel API route",
    "proxies to the terminal/Fly candle service and normalizes the response",
    "for SDK consumers.",
    "",
    "```typescript",
    "const candles = await simplefunctions.api.public.market.candles({",
    '  ticker: "KXRATECUT-26DEC31",',
    '  venue: "kalshi",',
    '  timeframe: "1m",',
    "  limit: 500,",
    "});",
    "```",
    "",
    "| Parameter | Values | Notes |",
    "|-----------|--------|-------|",
    "| `venue` | `kalshi`, `polymarket` | Optional. Use it when the ticker or id is ambiguous. |",
    "| `timeframe` / `tf` | `1m`, `5m`, `15m`, `1h`, `1d` | Default is `1m`. |",
    "| `limit` | number | Default is 500, max is 2000 upstream. |",
    "",
    "The probability index routes accept `category`, `band`, and `limit`.",
    "`band` can be `mid` for probabilities near 50% or `moving` for recently",
    "shifted questions.",
    "",
    "`GET /api/public/regime/history` is deprecated and returns `410 Gone`.",
    "Use `regime.scan` for current regime labels and",
    "`marketMicrostructureHistory` for spread/depth history.",
    "",
  ].join("\n");
}

function renderTheSportsDBAuthGuide() {
  return [
    "## V2 Authentication",
    "",
    "V1 calls default to TheSportsDB's free `123` key in the URL path when",
    "`apiKey` is omitted. V2 is premium-only and sends the same `apiKey` in",
    "the `X-API-KEY` header; V2 methods throw locally if no key is configured.",
    "",
    "```typescript",
    "const thesportsdb = createTheSportsDB({",
    "  apiKey: process.env.THESPORTSDB_API_KEY!,",
    "});",
    "",
    "const teams = await thesportsdb.v2.search.team({",
    '  teamName: "Manchester United",',
    "});",
    "```",
    "",
    "For V1 premium calls, the same `apiKey` option is encoded into the",
    "path segment instead of a header:",
    "",
    "```typescript",
    "const premiumV1 = createTheSportsDB({",
    "  apiKey: process.env.THESPORTSDB_API_KEY!,",
    "});",
    "",
    "const broadcasts = await premiumV1.v1.eventstv({",
    '  channel: "Peacock_Premium",',
    "});",
    "```",
    "",
  ].join("\n");
}

function renderTheSportsDBOperationalNotes() {
  return [
    "## Operational Notes",
    "",
    "All implemented TheSportsDB endpoints are read-only `GET` calls. The",
    "provider does not expose mutating endpoints.",
    "",
    "The implemented API surface has no pagination parameters. Upstream",
    "responses use endpoint-specific wrapper arrays and documented result",
    "limits; empty and no-result wrappers remain representable as `null` or",
    "empty arrays.",
    "",
    "Non-2xx responses throw `TheSportsDBError` with `status` and parsed",
    "`body` where possible. Rate-limit responses keep their upstream `429`",
    "status and body. V2 methods throw a local `401` before fetch when no",
    "`apiKey` is configured for `X-API-KEY` authentication.",
    "",
  ].join("\n");
}

function renderSimpleFunctionsAuthenticatedGuide() {
  return [
    "## Authenticated APIs",
    "",
    "Passing `createSimpleFunctions({ apiKey })` adds",
    "`Authorization: Bearer ...` to authenticated dashboard, thesis,",
    "portfolio, alerting, tool, and runtime routes. The CLI-auth and",
    "session-oriented Market Watch routes can also be called with a custom",
    "`fetch` implementation that supplies browser/session cookies instead of",
    "a local API key.",
    "",
    "| Group | Methods | Purpose |",
    "|-------|---------|---------|",
    "| API keys and auth | `api.keys`, `api.keys.create`, `api.keys.delete`, `api.auth.cli.*`, `api.signup` | API-key lifecycle, CLI login handshakes, and signup. |",
    "| Account | `api.feed`, `api.dashboard.usage` | Authenticated feed and usage telemetry. |",
    "| Theses | `api.thesis.*` | Create, retrieve, update, fork, evaluate, augment, publish, and attach positions, strategies, videos, or context to private theses. |",
    "| Portfolio | `api.portfolio.*` | Portfolio state, config, ticks, trades, ledger imports, fills, positions, activity, attribution, risk, views, strategy, secrets, and triggers. |",
    "| Execution | `api.intents.*`, `api.runtime.exec.*` | Execution-intent lifecycle and runtime execution triggers. |",
    "| Watch and alerts | `api.watch.*`, `api.alertRules.*`, `api.webhookEndpoints.*`, `api.alertDeliveries.*` | Watch objects, alert rules, webhook endpoints, delivery history, and test/refresh actions. |",
    "| Tools | `api.contracts.tools`, `api.tools`, `api.skills`, `api.prompt`, `api.mcp.*`, `api.proxy.*` | Tool catalogs, prompt payloads, MCP transport, and raw speech proxy responses. |",
    "| Market Watch | `api.dashboard2.marketWatchV2`, `api.dashboard2.marketWatch.panels.*` | Session-backed Market Watch dashboard reads and panel CRUD. |",
    "",
  ].join("\n");
}

/**
 * Segments `logicalDotPath` drops. `s3` has no verb namespace, so a leading
 * `get` there is a real key and must stay.
 *
 * @param {string} segment
 * @param {string} providerName
 * @returns {boolean}
 */
function isCollapsedSegment(segment, providerName) {
  const lower = segment.toLowerCase();
  if (providerName !== "s3" && METHOD_KEYS.has(lower)) return true;
  return STREAM_KEYS.has(lower);
}

/**
 * The copy-pasteable call path for one rendered block.
 *
 * The display label drops HTTP-verb segments and `run` / `stream` / `ws`
 * wherever they sit. That is not always a path on the factory:
 *
 *   - Some factories expose only verb namespaces. `createOpenAI` returns
 *     `post` / `get` / `delete`, so `openai.v1.audio.speech` does not
 *     resolve and `openai.post.v1.audio.speech` does (ac-kqdzn9). A verb
 *     is not a universal alias.
 *   - `run` / `stream` / `ws` are real namespaces. `FalProvider` has no
 *     top-level `alibaba`, so the collapsed label rendered
 *     `fal.alibaba.wan3p0.textToVideo(...)`, which does not compile
 *     (ac-5xsd5z).
 *   - A trailing or interior leaf (`delete`, `get`, `stream`) is the
 *     function. The collapsed label stops on the namespace object:
 *     `fireworks.inference.v1.accounts.apiKeys` is not callable,
 *     `.delete` is.
 *
 * `fullDotPath` is the access path the walker found. When the label is that
 * path with only the collapsed segments removed, put those segments back.
 * A label that already contains `fullDotPath` — including one with a
 * disambiguating prefix `fullDotPath` does not have, such as kie `suno.` —
 * is kept. Rebuilding every snippet from `fullDotPath` alone would drop
 * that prefix.
 *
 * @param {{fullDotPath?: string}} ep
 * @param {string} dotPath - the collapsed display label
 * @param {string} providerName
 * @returns {string}
 */
function callableDotPath(ep, dotPath, providerName) {
  if (!ep.fullDotPath) return dotPath;
  const full = ep.fullDotPath.split(".");
  const label = dotPath.split(".").filter((segment) => segment.length > 0);
  const fullText = full.join(".");
  const labelText = label.join(".");
  if (labelText === fullText || labelText.endsWith(`.${fullText}`)) {
    return dotPath;
  }
  const logical = full.filter(
    (segment) => !isCollapsedSegment(segment, providerName)
  );
  const logicalText = logical.join(".");
  if (logicalText.length > 0 && labelText === logicalText) return fullText;
  if (
    logicalText.length > 0 &&
    labelText.endsWith(`.${logicalText}`) &&
    label.length > logical.length
  ) {
    const prefix = label.slice(0, label.length - logical.length);
    return [...prefix, ...full].join(".");
  }
  // The label is already a distinct path (a sibling labelled with its own
  // fullDotPath, or a label that retained `stream`). Do not prepend.
  return dotPath;
}

/**
 * The `ENDPOINT_NOTES` key of one rendered block: its provider, its display
 * label (the dot path its heading prints) and the method the block renders.
 * `renderEndpointDetails` looks notes up by it, and `endpointNoteKeys` lists
 * every key a provider's README can look up.
 */
function endpointNoteKey(providerName, label, method) {
  return `${providerName}\t${label}\t${method ?? ""}`;
}

function renderEndpointDetails(ep, providerName, docsUrl, tier, dotPath) {
  const method = ep.method ?? "";
  const headerCode = method ? `<code>${method}</code> ` : "";
  const summary = `${headerCode}<b><code>${providerName}${dotPath ? "." + dotPath : ""}</code></b>`;

  const urlLine = ep.fullUrl
    ? `<code>${method ? method + " " : ""}${ep.fullUrl}</code>`
    : "";
  const tierLine = tier ? `Cost tier: <code>${tier}</code>` : "";
  const docsLine =
    docsUrl && docsUrl.length > 0 ? `[Upstream docs ↗](${docsUrl})` : "";
  const noteLine =
    ENDPOINT_NOTES.get(endpointNoteKey(providerName, dotPath, method)) ?? "";

  // The snippet is copy-pasteable source, so it must name a callable on the
  // factory. The <summary> heading keeps the collapsed label. See
  // `callableDotPath` for which segments are put back (ac-kqdzn9). A leaf
  // that takes nothing but an optional AbortSignal is a bare `()` call, and
  // one that takes only strings passes string placeholders (ac-aecn9s).
  const usage = formatUsageSnippet(
    providerName,
    dotPath,
    callableDotPath(ep, dotPath, providerName),
    takesNoArgument(ep),
    stringArguments(ep)
  );
  const relSrc = ep.file.replace(
    new RegExp(`^packages/provider/${providerName}/`),
    ""
  );
  const sourceLine = `Source: [\`${ep.file}\`](${relSrc})`;

  const lines = ["<details>", `<summary>${summary}</summary>`, ""];
  if (urlLine) lines.push(urlLine, "");
  if (tierLine) lines.push(tierLine, "");
  if (docsLine) lines.push(docsLine, "");
  if (noteLine) lines.push(noteLine, "");
  lines.push("```typescript", usage, "```", "");
  lines.push(sourceLine, "", "</details>", "");
  return lines.join("\n");
}

function groupEndpoints(endpoints) {
  const groups = new Map();
  for (const ep of endpoints) {
    const key = sectionKey(ep.dotPath);
    const list = groups.get(key) ?? [];
    list.push(ep);
    groups.set(key, list);
  }
  for (const list of groups.values()) {
    list.sort((a, b) => {
      const aPath = a.fullDotPath ?? a.dotPath ?? "";
      const bPath = b.fullDotPath ?? b.dotPath ?? "";
      if (aPath !== bPath) return aPath < bPath ? -1 : 1;
      return (a.method ?? "").localeCompare(b.method ?? "");
    });
  }
  return new Map([...groups.entries()].sort(([a], [b]) => a.localeCompare(b)));
}

/**
 * One rendered block's endpoint-docs.tsv row, and the endpoint with the
 * method and URL that row fills in. `renderApiReference` renders the enriched
 * endpoint and `endpointNoteKeys` keys on it, so a note key names exactly the
 * block a README prints.
 */
function enrichEndpoint(docs, ep, providerName, label) {
  const docRow = resolveEndpointDocRow(docs, ep, providerName, label);
  const endpoint = docRow
    ? {
        ...ep,
        method: ep.method ?? cleanTsvValue(docRow.method),
        fullUrl: ep.fullUrl ?? cleanTsvValue(docRow.fullUrl),
      }
    : ep;
  return { docRow, endpoint };
}

export function renderApiReference(providerName, endpoints) {
  const sections = ["## API Reference", ""];
  // Verb aliases of one path collapse to a single block; genuinely distinct
  // siblings (stream variants) keep a block each under a distinct label.
  const { labels, rendered } = resolveEndpointLabels(providerName, endpoints);
  if (rendered.length === 0) {
    sections.push("_No endpoints discovered for this provider yet._", "");
    return { text: sections.join("\n"), renderedCount: 0 };
  }

  const groups = groupEndpoints(rendered);
  sections.push(
    `${rendered.length} endpoint${rendered.length === 1 ? "" : "s"} across ${groups.size} group${groups.size === 1 ? "" : "s"}. Each method mirrors an upstream URL path.`,
    ""
  );

  const docs = loadDocsTsv();
  for (const [group, list] of groups) {
    sections.push(`### ${group}`, "");
    for (const ep of list) {
      const label = labels.get(ep);
      const { docRow, endpoint: enrichedEndpoint } = enrichEndpoint(
        docs,
        ep,
        providerName,
        label
      );
      const tierKey = `${providerName}\t${
        docRow?.dotPath ??
        enrichedEndpoint.fullDotPath ??
        enrichedEndpoint.dotPath
      }\t${docRow?.method ?? enrichedEndpoint.method ?? ""}`;
      const tier = COST_TIER_MAP.get(tierKey) ?? "prohibitive";
      sections.push(
        renderEndpointDetails(
          enrichedEndpoint,
          providerName,
          docRow?.docsUrl ?? "",
          tier,
          label
        )
      );
    }
  }
  return { text: sections.join("\n"), renderedCount: rendered.length };
}

/**
 * Every `ENDPOINT_NOTES` key that `providerName`'s README can look up: one per
 * block `renderApiReference` renders for `endpoints`.
 */
function endpointNoteKeys(providerName, endpoints, docs) {
  const { labels, rendered } = resolveEndpointLabels(providerName, endpoints);
  return new Set(
    rendered.map((ep) => {
      const label = labels.get(ep);
      const { endpoint } = enrichEndpoint(docs, ep, providerName, label);
      return endpointNoteKey(providerName, label, endpoint.method);
    })
  );
}

/**
 * Throws unless every `notes` key names a block its provider's README renders.
 * A key that matches nothing drops its note silently, and the README
 * regenerated without the note still passes `--check` (ac-shq7sd: one renamed
 * gemini key left the kie README with four of its five notes).
 *
 * Each key is checked against its own provider's endpoints, whichever
 * providers a run renders, so a single-provider run (`doc-gen:fal`) checks the
 * kie and polymarket keys too and never fails a valid one.
 *
 * @param {Map<string, object[]>} endpointsByProvider - every provider's
 *   endpoints, as `collectEndpointsByProvider` returns them
 * @param {Map<string, string>} [notes]
 */
export function assertEndpointNotesMatch(
  endpointsByProvider,
  notes = ENDPOINT_NOTES
) {
  const docs = loadDocsTsv();
  const keysByProvider = new Map();
  const unmatched = [];
  for (const key of notes.keys()) {
    const [provider] = key.split("\t");
    if (!keysByProvider.has(provider)) {
      const endpoints = endpointsByProvider.get(provider) ?? [];
      keysByProvider.set(provider, endpointNoteKeys(provider, endpoints, docs));
    }
    if (!keysByProvider.get(provider).has(key)) {
      unmatched.push(`  provider ${provider}: ${JSON.stringify(key)}`);
    }
  }
  if (unmatched.length === 0) return;

  const count = unmatched.length;
  const summary =
    count === 1
      ? "1 ENDPOINT_NOTES key matches no generated endpoint, so its note " +
        "never renders:"
      : `${count} ENDPOINT_NOTES keys match no generated endpoint, so their ` +
        "notes never render:";
  throw new Error(
    [
      summary,
      ...unmatched,
      'Each key is "<provider>\\t<label>\\t<method>" of a block a README ' +
        "renders; fix or remove it in scripts/doc-gen.mjs.",
    ].join("\n")
  );
}

async function extractProviderMetadata(providerDir) {
  const pkgPath = path.join(providerDir, "package.json");
  let pkg = {};
  try {
    pkg = JSON.parse(await fs.readFile(pkgPath, "utf8"));
  } catch {
    // Ignore
  }
  return { pkg };
}

function renderXaiRateLimiting() {
  return [
    "## Rate Limiting",
    "",
    "Client-side rate limiting that queues requests to stay within xAI API limits.",
    "",
    "```typescript",
    "import {",
    "  createXai,",
    "  withRateLimit,",
    "  withRetry,",
    "  createRateLimiter,",
    "  XAI_RATE_LIMITS,",
    '} from "@apicity/xai";',
    "",
    "const xai = createXai({ apiKey: process.env.XAI_API_KEY! });",
    "```",
    "",
    "### Using xAI tier presets",
    "",
    "```typescript",
    "// Use built-in tier presets (free, tier1, tier2, tier3, tier4)",
    "const limiter = createRateLimiter(XAI_RATE_LIMITS.tier1);",
    "// => { rpm: 60, concurrent: 10 }",
    "",
    "const chat = withRateLimit(xai.post.v1.chat.completions, limiter);",
    "```",
    "",
    "### Custom limits",
    "",
    "```typescript",
    "const limiter = createRateLimiter({ rpm: 30, concurrent: 5 });",
    "const chat = withRateLimit(xai.post.v1.chat.completions, limiter);",
    "```",
    "",
    "### Shared limiter across endpoints",
    "",
    "RPM limits apply globally, so share a single limiter across all endpoints:",
    "",
    "```typescript",
    "const limiter = createRateLimiter(XAI_RATE_LIMITS.tier2);",
    "",
    "const chat = withRateLimit(xai.post.v1.chat.completions, limiter);",
    "const responses = withRateLimit(xai.post.v1.responses, limiter);",
    "```",
    "",
    "### Composing with retry",
    "",
    "Place `withRateLimit` innermost so retries count against the limit:",
    "",
    "```typescript",
    "const limiter = createRateLimiter(XAI_RATE_LIMITS.tier1);",
    "",
    "const chat = withRetry(",
    "  withRateLimit(xai.post.v1.chat.completions, limiter),",
    "  { retries: 2 }",
    ");",
    "```",
    "",
    "### Batch processing",
    "",
    "Fire requests in parallel — the limiter handles pacing automatically:",
    "",
    "```typescript",
    "const limiter = createRateLimiter(XAI_RATE_LIMITS.tier1);",
    "const chat = withRateLimit(xai.post.v1.chat.completions, limiter);",
    'const prompts = ["Name a prime number.", "Name a noble gas."];',
    "",
    "const results = await Promise.all(",
    "  prompts.map((p) =>",
    "    chat({",
    '      model: "grok-3",',
    '      messages: [{ role: "user", content: p }],',
    "    })",
    "  )",
    ");",
    "```",
    "",
    "### xAI rate limit tiers",
    "",
    "| Preset | RPM | Concurrent | Spend threshold |",
    "|--------|-----|------------|-----------------|",
    "| `free` | 5 | 2 | $0 |",
    "| `tier1` | 60 | 10 | $0+ |",
    "| `tier2` | 200 | 25 | $100+ |",
    "| `tier3` | 500 | 50 | $500+ |",
    "| `tier4` | 1000 | 100 | $1,000+ |",
    "",
  ].join("\n");
}

function renderXSetup() {
  return [
    "## Setup",
    "",
    "X requires an **OAuth 2.0 user-context access token** to post or upload",
    "media. App-only Bearer tokens are read-only and rejected by the upload",
    "and tweets endpoints.",
    "",
    "### 1. Configure your X app",
    "",
    "Open [console.x.com](https://console.x.com) and make sure your app lives",
    "in a **Pay Per Use** project — the legacy *Free* project is deprecated",
    "and v2 endpoints reject its tokens with `client-not-enrolled`. Move the",
    "app from the Apps list if needed.",
    "",
    "Then open the app and click **User authentication settings → Set up**:",
    "",
    "- Type of App: **Web App, Automated App or Bot** (this yields a Client Secret)",
    "- App permissions: **Read and write**",
    "- Callback URI: `http://127.0.0.1:8765/callback`",
    "- Website URL: any valid URL",
    "",
    "Save and copy the **OAuth 2.0 Client ID** and **Client Secret**.",
    "",
    "### 2. Load credits",
    "",
    "Pay-per-use bills per write (~$0.015 / post). Open **Billing → Credits**",
    "and load the minimum (typically $5). Without credits, write endpoints",
    "return `402 Your enrolled account does not have any credits to fulfill",
    "this request` — even though authentication itself succeeds.",
    "",
    "### 3. Mint an access token",
    "",
    "Save the script below as `mint-x-token.mjs` and run it:",
    "",
    "```bash",
    "X_CLIENT_ID=<your-client-id> \\",
    "X_CLIENT_SECRET=<your-client-secret> \\",
    "  node mint-x-token.mjs",
    "```",
    "",
    "It prints an authorize URL — open it, click **Authorize app**, and the",
    "helper captures the redirect on `127.0.0.1:8765` and prints the access",
    "token + refresh token. Access tokens last 2 hours; the refresh token",
    "(via `offline.access` scope) lets you mint a new one without",
    "re-authorizing.",
    "",
    "<details>",
    "<summary><code>mint-x-token.mjs</code> — OAuth 2.0 PKCE helper</summary>",
    "",
    "```javascript",
    'import http from "node:http";',
    'import crypto from "node:crypto";',
    'import { createXOAuth } from "@apicity/x";',
    "",
    "const CLIENT_ID = process.env.X_CLIENT_ID;",
    "const CLIENT_SECRET = process.env.X_CLIENT_SECRET;",
    'const REDIRECT = "http://127.0.0.1:8765/callback";',
    "const SCOPES = [",
    '  "tweet.read",',
    '  "tweet.write",',
    '  "media.write",',
    '  "users.read",',
    '  "offline.access",',
    '].join(" ");',
    "",
    "if (!CLIENT_ID || !CLIENT_SECRET) {",
    '  console.error("Set X_CLIENT_ID and X_CLIENT_SECRET");',
    "  process.exit(1);",
    "}",
    "",
    'const verifier = crypto.randomBytes(32).toString("base64url");',
    "const challenge = crypto",
    '  .createHash("sha256")',
    "  .update(verifier)",
    '  .digest("base64url");',
    'const state = crypto.randomBytes(16).toString("hex");',
    "",
    'const authURL = new URL("https://x.com/i/oauth2/authorize");',
    'authURL.searchParams.set("response_type", "code");',
    'authURL.searchParams.set("client_id", CLIENT_ID);',
    'authURL.searchParams.set("redirect_uri", REDIRECT);',
    'authURL.searchParams.set("scope", SCOPES);',
    'authURL.searchParams.set("state", state);',
    'authURL.searchParams.set("code_challenge", challenge);',
    'authURL.searchParams.set("code_challenge_method", "S256");',
    "",
    'console.log("Open this URL and click \\"Authorize app\\":\\n" + authURL.toString());',
    "",
    "const server = http.createServer(async (req, res) => {",
    "  const url = new URL(req.url, REDIRECT);",
    '  if (!url.pathname.startsWith("/callback")) {',
    "    res.writeHead(404).end();",
    "    return;",
    "  }",
    '  const code = url.searchParams.get("code");',
    '  if (!code || url.searchParams.get("state") !== state) {',
    '    res.writeHead(400).end("bad state");',
    "    server.close();",
    "    process.exit(1);",
    "  }",
    "  const oauth = createXOAuth({",
    "    clientId: CLIENT_ID,",
    "    clientSecret: CLIENT_SECRET,",
    "  });",
    "  const tok = await oauth.post.v2.oauth2.token({",
    '    grant_type: "authorization_code",',
    "    code,",
    "    redirect_uri: REDIRECT,",
    "    code_verifier: verifier,",
    "  });",
    "  console.log(JSON.stringify(tok, null, 2));",
    '  res.writeHead(200).end("Authorized — check your terminal.");',
    "  server.close();",
    "});",
    "",
    'server.listen(8765, "127.0.0.1");',
    "```",
    "",
    "</details>",
    "",
    "### 4. Use the token",
    "",
    "```typescript",
    'import { createX } from "@apicity/x";',
    "",
    "const x = createX({ accessToken: process.env.X_ACCESS_TOKEN! });",
    "",
    "await x.post.v2.tweets({",
    '  text: "hello from @apicity/x",',
    "});",
    "```",
    "",
    "### 5. Refresh the token",
    "",
    "Access tokens expire after 2 hours. Use `createXOAuth` with the refresh",
    "token from step 3 to mint a fresh one without re-authorizing. Refresh",
    "tokens may rotate — persist `refresh_token` from the response when X",
    "returns one, and keep the old one when it's omitted.",
    "",
    "```typescript",
    'import { createXOAuth } from "@apicity/x";',
    "",
    "declare const storedRefreshToken: string; // the refresh_token from step 3",
    "",
    "const oauth = createXOAuth({",
    "  clientId: process.env.X_CLIENT_ID!,",
    "  clientSecret: process.env.X_CLIENT_SECRET!,",
    "});",
    "",
    "const tok = await oauth.post.v2.oauth2.token({",
    '  grant_type: "refresh_token",',
    "  refresh_token: storedRefreshToken,",
    "});",
    "```",
    "",
  ].join("\n");
}

// Mined from tests/recordings/x_*/post-video_*/recording.har — the same
// flow that tests/integration/x-post-video.test.ts replays end-to-end.
function renderXExample() {
  return [
    "## Real-world example: post a video",
    "",
    "Posting a video on X is a four-call dance — initialize a chunked",
    "media upload, append the bytes, finalize to kick off transcoding,",
    "poll until the media is ready, then attach the resulting `media_id`",
    "to the tweet. The flow below is taken verbatim from",
    "[`tests/integration/x-post-video.test.ts`](../../../tests/integration/x-post-video.test.ts)",
    "and replays against",
    "[`tests/recordings/x_*/post-video_*/recording.har`](../../../tests/recordings/),",
    "so the response shapes match what X actually returns.",
    "",
    "```typescript",
    'import { readFileSync } from "node:fs";',
    'import { createX } from "@apicity/x";',
    "",
    "const x = createX({ accessToken: process.env.X_ACCESS_TOKEN! });",
    "",
    "// 1. Initialize a chunked upload — declare the media type, total",
    "//    byte length, and category up-front. X reserves a media_id we'll",
    "//    thread through every later call.",
    'const bytes = readFileSync("./jump.mp4"); // 1,318,021 bytes in the recording',
    "const init = await x.post.v2.media.upload.initialize({",
    '  media_type: "video/mp4",',
    "  total_bytes: bytes.length,",
    '  media_category: "tweet_video",',
    "});",
    "const mediaId = init.data.id;",
    '// → "2050123807214718976"',
    "",
    "// 2. Append the bytes. For files >5MB slice the buffer into",
    "//    segments and call append once per chunk with segment_index 0..n.",
    "await x.post.v2.media.upload.append(mediaId, {",
    '  media: new Blob([bytes], { type: "video/mp4" }),',
    "  segment_index: 0,",
    "});",
    "",
    "// 3. Finalize. X queues server-side transcoding and returns",
    '//    processing_info.state = "pending" while the worker is busy.',
    "const fin = await x.post.v2.media.upload.finalize(mediaId);",
    '// fin.data.processing_info → { state: "pending", check_after_secs: 1 }',
    "",
    "// 4. Poll status until the media is ready. Honor",
    "//    `check_after_secs` so the loop respects X's pacing hint.",
    'let state = fin.data.processing_info?.state ?? "succeeded";',
    "let wait = fin.data.processing_info?.check_after_secs ?? 1;",
    'while (state === "pending" || state === "in_progress") {',
    "  await new Promise((r) => setTimeout(r, wait * 1000));",
    "  const status = await x.get.v2.media.upload(mediaId);",
    '  state = status.data.processing_info?.state ?? "succeeded";',
    "  wait = status.data.processing_info?.check_after_secs ?? 1;",
    "}",
    '// status.data.processing_info → { state: "succeeded", progress_percent: 100 }',
    "",
    "// 5. Post the tweet, attaching the now-ready media id.",
    "const tweet = await x.post.v2.tweets({",
    '  text: "jump",',
    "  media: { media_ids: [mediaId] },",
    "});",
    "",
    "console.log(tweet.data.id);",
    '// → "2050123819986378933"',
    "console.log(tweet.data.text);",
    '// → "jump https://t.co/X8cTIpcy3s"',
    "//   X auto-appends the attached media's t.co URL to the returned",
    '//   text — the literal request body just had "jump".',
    "```",
    "",
    "**Notes**",
    "",
    "- `media_category` must match the asset: `tweet_video`, `tweet_image`,",
    "  `tweet_gif`, or `amplify_video` for long-form. Mismatches are rejected",
    "  at finalize, not initialize.",
    "- Uploads expire after `data.expires_after_secs` (24h). If you finalize",
    "  but never reference the `media_id` in a tweet, it is garbage-collected.",
    "- Errors from any step throw `XError` with `status` and the parsed body",
    "  attached, so `try { ... } catch (e) { if (e instanceof XError) ... }`",
    "  gives you the upstream `errors[0].message` or `detail` directly.",
    "",
  ].join("\n");
}

// Mined from tests/recordings/xai_3613880225/vision-analysis-json_243984103/
// recording.har — the same call that tests/integration/xai-vision-json.test.ts
// replays end-to-end.
function renderXaiExample() {
  return [
    "## Real-world example: structured vision analysis with Grok-4",
    "",
    "Hand Grok-4 a portrait, a system prompt that nails down the output schema,",
    'and `text.format.type: "json_object"` — get back a reproduction-ready',
    "JSON description with deterministic shot/pose vocabulary. The flow below",
    "is taken verbatim from",
    "[`tests/integration/xai-vision-json.test.ts`](../../../tests/integration/xai-vision-json.test.ts)",
    "and replays against",
    "[`tests/recordings/xai_3613880225/vision-analysis-json_243984103/recording.har`](../../../tests/recordings/xai_3613880225/vision-analysis-json_243984103/recording.har),",
    "so the response shapes match what xAI actually returns.",
    "",
    "```typescript",
    'import { readFile } from "node:fs/promises";',
    'import { createXai } from "@apicity/xai";',
    "",
    "const xai = createXai({ apiKey: process.env.XAI_API_KEY! });",
    "",
    "// 1. Load the image and inline it as a data URL. xAI also accepts",
    "//    https:// URLs, but inlining keeps the call self-contained and",
    "//    works against private hosts.",
    'const image = await readFile("./portrait.jpg");',
    'const base64 = image.toString("base64");',
    "",
    "// 2. The system prompt enumerates the legal vocabulary for `shot` and",
    "//    constrains `pose` to body geometry only. Combined with",
    '//    `text.format.type: "json_object"` this gives Grok no room to drift',
    "//    off-schema — temperature 0 keeps the result reproducible.",
    "const SYSTEM_PROMPT = [",
    '  "You are an expert image-to-prompt analyst.",',
    '  "Return only a JSON object with keys prompt, shot, and pose.",',
    '  "prompt: a single-paragraph reproduction-ready image prompt, 1900 characters or fewer, with no line breaks.",',
    "  'shot: exactly \"<size>, <angle>\" where size is one of extreme close-up, close-up, medium close-up, medium shot, medium long shot, long shot, or extreme long shot, and angle is one of eye-level, low-angle, high-angle, overhead, or dutch.',",
    '  "pose: only body geometry for human figures, with no clothing, hair, background, or lighting details.",',
    '].join(" ");',
    "",
    "// 3. Multimodal Responses request: system turn + a user turn whose",
    "//    content is an array of `input_image` + `input_text` parts.",
    "const result = await xai.post.v1.responses({",
    '  model: "grok-4",',
    "  input: [",
    '    { role: "system", content: SYSTEM_PROMPT },',
    "    {",
    '      role: "user",',
    "      content: [",
    "        {",
    '          type: "input_image",',
    "          image_url: `data:image/jpeg;base64,${base64}`,",
    '          detail: "high",',
    "        },",
    "        {",
    '          type: "input_text",',
    '          text: \'Analyze this image and produce a reproduction-ready JSON description with keys "prompt", "shot", and "pose".\',',
    "        },",
    "      ],",
    "    },",
    "  ],",
    '  text: { format: { type: "json_object" } },',
    "  store: false,",
    "  temperature: 0,",
    "  max_output_tokens: 300,",
    "});",
    "",
    "// 4. The Responses API wraps output in a typed item array. Find the",
    "//    assistant message, then the first `output_text` part inside it.",
    '//    Discriminated unions narrow `item.type === "message"` so',
    "//    `item.content` is statically typed.",
    'const message = result.output.find((item) => item.type === "message");',
    "const outputText =",
    '  message?.type === "message"',
    '    ? message.content.find((part) => part.type === "output_text")?.text',
    "    : undefined;",
    "",
    'if (!outputText) throw new Error("Grok did not return output_text");',
    "",
    "const analysis = JSON.parse(outputText) as {",
    "  prompt: string;",
    "  shot: string;",
    "  pose: string;",
    "};",
    "",
    "console.log(analysis.shot);",
    '// → "medium close-up, eye-level"',
    "",
    "console.log(analysis.pose);",
    '// → "upright torso facing forward, head straight and centered, shoulders squared, arms relaxed downward (implied)"',
    "",
    "// 5. Reasoning-token accounting. Grok-4 spent 623 of its 728 output",
    "//    tokens reasoning before emitting the 105-token JSON answer —",
    "//    surfaced in `usage.output_tokens_details.reasoning_tokens`.",
    "console.log(result.usage);",
    "// → {",
    "//     input_tokens: 2684,",
    "//     input_tokens_details: { cached_tokens: 679 },",
    "//     output_tokens: 728,",
    "//     output_tokens_details: { reasoning_tokens: 623 },",
    "//     total_tokens: 3412,",
    "//   }",
    "```",
    "",
    "**Notes**",
    "",
    "- `store: false` keeps the response off xAI's history surface. Flip to",
    "  `true` to chain follow-ups via `previous_response_id` — useful for",
    '  multi-turn refinement ("now describe the wardrobe") without re-uploading',
    "  the image each time.",
    "- The Responses output array also carries reasoning items and tool calls",
    "  when present. Always discriminate on `item.type` before reading content;",
    "  TypeScript's narrowing keeps you honest.",
    "- For raw chat-style usage without the Responses wrapping, use",
    "  `xai.post.v1.chat.completions` instead — same auth, same model catalog,",
    "  just OpenAI-compatible request/response shapes.",
    "- Errors surface as `XaiError` with `status` and the parsed body attached,",
    "  so `try { ... } catch (e) { if (e instanceof XaiError) ... }` gives you",
    "  the upstream error directly.",
    "",
  ].join("\n");
}

function renderXaiImagineFilesIntegration() {
  return [
    "## Imagine Files API integration",
    "",
    "xAI Imagine image and video endpoints can reference private Files API",
    "assets directly and can persist generated assets back to Files storage.",
    "",
    "- Inputs: anywhere Imagine accepts a public URL or base64 image/video,",
    "  pass a stored `file_id` instead. Apicity accepts the raw REST shape",
    "  (`image: { file_id }`, `images: [{ file_id }]`,",
    "  `last_frame: { file_id }`, `video: { file_id }`,",
    "  `reference_images: [{ file_id }]`) plus convenience aliases",
    "  (`image_file_id`, `image_file_ids`, `last_frame_file_id`,",
    "  `video_file_id`, and `reference_image_file_ids`) that are normalized",
    "  before the HTTP request.",
    "- Outputs: pass `storage_options` with a required `filename` to persist",
    "  the generated image or video. Omit `public_url` or set it to `false`",
    "  for a private file; set `public_url: true` or",
    "  `public_url: { expires_after: 86400 }` to create a shareable URL.",
    "- Responses still include the default ephemeral `imgen.x.ai` or",
    "  `vidgen.x.ai` generation URL. When storage is requested, the",
    "  persistent Files metadata is returned as `file_output` on the",
    "  generated image or completed video.",
    "",
    "### Reference-to-video, pinned frames and preset voices",
    "",
    "`xai.post.v1.videos.generations` supports reference-to-video requests with",
    "up to 14 reference images on the `grok-imagine-video-1.5` family (7 on",
    "`grok-imagine-video`), one to three preset voices, or both. Image",
    "references may use public HTTPS URLs, data URIs, or Files API IDs in any",
    "mixture. Preset voices use open, case-insensitive xAI voice identifiers;",
    "Apicity preserves each `voice_id` exactly and leaves voice recognition to",
    "xAI. Preset voices and pinned frames require the `grok-imagine-video-1.5`",
    "family, including its `-preview` and dated aliases. Model-less requests",
    "with references, a last frame or keyframes default to the canonical",
    "`grok-imagine-video-1.5` model.",
    "",
    "```typescript",
    "const video = await xai.post.v1.videos.generations({",
    '  prompt: "The person from <IMAGE_0> speaks the line with the voice from <AUDIO_0>",',
    '  model: "grok-imagine-video-1.5",',
    '  reference_images: [{ url: "https://example.com/character.png" }],',
    '  reference_audios: [{ voice_id: "eve" }],',
    "  duration: 15,",
    "});",
    "```",
    "",
    "On the 1.5 family a request can also pin frames. `image` (or",
    "`image_file_id`) is the first frame, alone or beside references;",
    "`last_frame` (or `last_frame_file_id`) is the last frame; and `keyframes`",
    "pins up to four images inside the clip. Each keyframe's `timestamp_s` must",
    "be greater than 0 and less than `duration` (8 seconds when omitted). xAI",
    "snaps keyframes to a 1/3-second grid, so two keyframes that round to the",
    "same slot are rejected. `prompt` is optional whenever a frame is pinned;",
    "text-to-video and reference-only requests still need one. A pinned first",
    "frame takes `<IMAGE_0>`, and the reference images then start at",
    "`<IMAGE_1>`.",
    "",
    "```typescript",
    "const timeLapse = await xai.post.v1.videos.generations({",
    '  model: "grok-imagine-video-1.5",',
    '  image: { url: "https://example.com/dawn.png" },',
    "  keyframes: [",
    '    { image: { url: "https://example.com/noon.png" }, timestamp_s: 3.5 },',
    '    { image: { url: "https://example.com/dusk.png" }, timestamp_s: 6.5 },',
    "  ],",
    '  last_frame: { url: "https://example.com/night.png" },',
    "  duration: 10,",
    '  resolution: "720p",',
    "});",
    "```",
    "",
    "The same callable accepts image-only and audio-only reference requests.",
    "Empty reference and keyframe arrays are inactive. A source video (`video`",
    "or `video_file_id`) excludes references and pinned frames on every model,",
    "and `grok-imagine-video` also refuses an `image` beside references. Prompt",
    "markers such as `<IMAGE_0>` and `<AUDIO_0>` are passed through unchanged.",
    "",
    "### Stored input field map",
    "",
    "Use these fields when an image or video already lives in xAI Files",
    "storage. Apicity normalizes the convenience aliases into the REST",
    "`file_id` object shape before sending the request.",
    "",
    "| Apicity call | Stored input field | Sent to xAI |",
    "| --- | --- | --- |",
    "| `xai.post.v1.images.edits` | `image_file_id` | `image: { file_id }` |",
    "| `xai.post.v1.images.edits` | `image_file_ids` | `images: [{ file_id }]` |",
    "| `xai.post.v1.videos.generations` | `image_file_id` | `image: { file_id }` |",
    "| `xai.post.v1.videos.generations` | `last_frame_file_id` | `last_frame: { file_id }` |",
    "| `xai.post.v1.videos.generations` | `reference_image_file_ids` | `reference_images: [{ file_id }]` |",
    "| `xai.post.v1.videos.generations.imageToVideo` | `image_file_id` | `image: { file_id }` |",
    "| `xai.post.v1.videos.edits` | `video_file_id` | `video: { file_id }` |",
    "| `xai.post.v1.videos.extensions` | `video_file_id` | `video: { file_id }` |",
    "",
    "You can also pass the raw REST fields directly. `images` and",
    "`reference_images` entries can mix `{ file_id }` and `{ url }`",
    "items in the same request, which is useful when only some references",
    "are already private Files assets. Stored images must be PNG, JPEG,",
    "or WebP; stored videos must be MP4; and the file upload must be",
    "complete before it is referenced by an Imagine endpoint.",
    "",
    "```typescript",
    "const gen = await xai.post.v1.images.generations({",
    '  prompt: "A futuristic city skyline at night",',
    '  model: "grok-imagine-image-2.0",',
    '  quality: "low",',
    '  storage_options: { filename: "city.jpg" },',
    "});",
    "const city = gen.data[0].file_output!.file_id!;",
    "",
    "const edit = await xai.post.v1.images.edits({",
    '  prompt: "Add neon signs to the buildings",',
    '  model: "grok-imagine-image-2.0",',
    '  quality: "low",',
    "  image_file_id: city,",
    '  storage_options: { filename: "city-neon.jpg" },',
    "});",
    "const neonCity = edit.data[0].file_output!.file_id!;",
    "",
    "const video = await xai.post.v1.videos.generations({",
    '  prompt: "A camera pulls back through the city",',
    '  model: "grok-imagine-video",',
    "  duration: 5,",
    "  image_file_id: neonCity,",
    "  storage_options: {",
    '    filename: "city-loop.mp4",',
    "    public_url: true,",
    "  },",
    "});",
    "",
    "const done = await xai.get.v1.videos(video.request_id);",
    "console.log(done.video?.url);",
    "console.log(done.video?.file_output?.public_url);",
    "```",
    "",
    "See xAI's",
    "[Imagine Files API integration](https://docs.x.ai/developers/model-capabilities/imagine/files),",
    "[Referencing Files as Input](https://docs.x.ai/developers/model-capabilities/imagine/files/inputs),",
    "[Persisting Generated Output](https://docs.x.ai/developers/model-capabilities/imagine/files/outputs),",
    "[Managing Files](https://docs.x.ai/developers/files/managing-files),",
    "and [Files Public URLs](https://docs.x.ai/developers/files/public-urls)",
    "docs for uploads, expiration, and public URL lifecycle details.",
    "",
  ].join("\n");
}

function renderXaiFilesPublicUrls() {
  return [
    "## Files Public URLs",
    "",
    "Files uploaded to xAI storage are private by default. Use",
    "`xai.post.v1.files.publicUrl(fileId)` to create a shareable",
    "xAI CDN URL for an existing file, then revoke that URL independently",
    "with `xai.post.v1.files.publicUrl.revoke(fileId)` when sharing",
    "should stop. Revoking the public URL leaves the private file intact.",
    "",
    "```typescript",
    "const file = await xai.post.v1.files(",
    '  new Blob(["diagram"], { type: "image/png" }),',
    '  "diagram.png",',
    '  "assistants"',
    ");",
    "",
    "const created = await xai.post.v1.files.publicUrl(file.id, {",
    "  expires_after: 86400,",
    "});",
    "console.log(created.public_url);",
    "console.log(created.expires_at);",
    "",
    "const withPublicUrls = await xai.get.v1.files({",
    '  filter: "public_url != null",',
    "});",
    "console.log(withPublicUrls.data[0]?.public_url);",
    "",
    "await xai.post.v1.files.publicUrl.revoke(file.id);",
    "```",
    "",
    "**Public URL lifecycle**",
    "",
    "- Empty create bodies use xAI defaults. Pass `expires_after` in seconds",
    "  to auto-revoke the URL after 1 hour to 30 days.",
    "- A public URL cannot outlive its file. If the file has its own",
    "  `expires_at`, an omitted public URL expiry inherits the file expiry;",
    "  an explicit `expires_after` must fit inside the file's remaining",
    "  lifetime.",
    "- Create is idempotent while a file already has an active public URL:",
    "  repeated calls return the same URL token and can update its expiry.",
    "- `get.v1.files(fileId)` and `get.v1.files({ filter })` preserve",
    "  `public_url` and `public_url_expires_at` metadata so callers can",
    "  audit which files are currently public.",
    "",
    "See xAI's",
    "[Files Public URLs](https://docs.x.ai/developers/files/public-urls),",
    "[Managing Files](https://docs.x.ai/developers/files/managing-files),",
    "and [Imagine Files API integration](https://docs.x.ai/developers/model-capabilities/imagine/files)",
    "docs for supported content types, size limits, and the",
    "`storage_options.public_url` generation path.",
    "",
  ].join("\n");
}

function renderXaiRealtimeServerTransport() {
  return [
    "## Realtime server transport",
    "",
    "`@apicity/xai/realtime` exports `connectXaiRealtime`, a WebSocket",
    "transport for server-side voice sessions built on `ws`. It sends your",
    "API key as an `Authorization: Bearer` header, so keep it on the server;",
    "browsers should connect with an ephemeral secret from",
    "`xai.post.v1.realtime.clientSecrets` instead.",
    "",
    "```typescript",
    'import { connectXaiRealtime } from "@apicity/xai/realtime";',
    "",
    "const connection = await connectXaiRealtime({",
    "  apiKey: process.env.XAI_API_KEY!,",
    '  model: "grok-voice-latest",',
    "  onEvent: (event) => console.log(event.type),",
    "});",
    "",
    "connection.send({",
    '  type: "session.update",',
    '  session: { voice: "eve", audio: { output: { speed: 1.1 } } },',
    "});",
    "",
    "// Speak a scripted line without model inference. The force_message",
    "// item is the whole turn, so do not follow it with response.create.",
    "connection.send({",
    '  type: "conversation.item.create",',
    "  item: {",
    '    type: "force_message",',
    '    role: "assistant",',
    "    interruptible: false,",
    '    content: [{ type: "output_text", text: "This call is being recorded." }],',
    "  },",
    "});",
    "",
    "connection.close();",
    "await connection.closed;",
    "```",
    "",
    "- Pass `callId` instead of `model` to attach to an inbound SIP call.",
    "- `audio.output.speed` is a playback multiplier from 0.7 to 1.5",
    "  (default 1.0).",
    "- `interruptible: false` drops caller audio until the force message",
    "  finishes playing (default `true`).",
    "- `timeout` bounds the handshake (default 15 s) and `signal` aborts it",
    "  or an open connection. A rejected handshake rejects with `XaiError`",
    "  carrying the HTTP status and parsed body.",
    "- A server event that is not a JSON text frame with a `type` closes the",
    "  connection and reports `Invalid Realtime event` through `onError`.",
    "",
    "See xAI's",
    "[Speech to Speech](https://docs.x.ai/developers/model-capabilities/audio/speech-to-speech)",
    "docs for session parameters and events.",
    "",
  ].join("\n");
}

function renderXaiSttServerTransport() {
  return [
    "## Streaming speech-to-text WebSocket transport",
    "",
    "`@apicity/xai/realtime` also exports `connectXaiStt` and `xaiSttURL`,",
    "a `ws`-backed WebSocket transport for `wss://api.x.ai/v1/stt`",
    "(`grok-voice-transcribe-2.0`). It sends your API key in an",
    "`Authorization: Bearer` header, so run it on the server. You can also",
    "open a session through the factory leaf `xai.ws.v1.stt(options)`, which",
    "lazy-loads `./realtime` so the main `@apicity/xai` entry point never",
    "imports `ws`.",
    "",
    "```typescript",
    'import { connectXaiStt } from "@apicity/xai/realtime";',
    "",
    "const connection = await connectXaiStt({",
    "  apiKey: process.env.XAI_API_KEY!,",
    "  params: {",
    '    model: "grok-voice-transcribe-2.0",',
    '    encoding: "pcm",',
    "    sample_rate: 16000,",
    "    interim_results: true,",
    "    endpointing: 500,",
    "  },",
    "  onEvent: (event) => {",
    '    if (event.type === "transcript.partial" && event.is_final) {',
    "      console.log(event.text);",
    "    }",
    '    if (event.type === "transcript.done") {',
    '      console.log("Duration (s):", event.duration);',
    "    }",
    "  },",
    "  onError: (error) => console.error(error.message),",
    "});",
    "",
    "// Wait for `transcript.created`, stream binary PCM frames, then flush:",
    "connection.sendAudio(new Uint8Array(3200)); // 100 ms of 16 kHz mono PCM16",
    'connection.send({ type: "audio.done" });',
    "",
    "connection.close();",
    "await connection.closed;",
    "```",
    "",
    "- Session configuration (`model`, `encoding`, `sample_rate`,",
    "  `interim_results`, `endpointing`, `language`, `format`, `multichannel`,",
    "  `channels`, `diarize`, `keyterm`, `filler_words`, `smart_turn`,",
    "  `smart_turn_timeout`, `vad_threshold`, `redact`) travels on the",
    "  WebSocket query string and is validated by",
    "  `xai.ws.v1.stt.schema` (`XaiSttStreamingParamsSchema`).",
    '- `encoding: "opus"` supports mono only (`channels: 1`,',
    "  `multichannel: false`); `multichannel: true` requires `channels >= 2`;",
    "  `format: true` requires a non-empty `language`.",
    "- `baseURL` accepts an `http(s)://` API origin and maps it to",
    "  `ws(s)://<host>/v1/stt`; a `ws(s)://` URL with an explicit path is",
    "  used as given.",
    "- `timeout` bounds the handshake (default 15 s) and `signal` aborts it",
    "  or an open connection. A rejected handshake (for example HTTP 404 on",
    "  an unknown model or HTTP 400 on invalid query params) rejects with",
    "  `XaiError` carrying the HTTP status and parsed body.",
    "- A server frame that is not a JSON text event with a string `type`",
    "  closes the connection and reports `Invalid STT event` through",
    "  `onError`.",
    "",
    "See xAI's",
    "[Speech to Text](https://docs.x.ai/developers/model-capabilities/audio/speech-to-text)",
    "docs for query parameters, audio encodings, and event payloads.",
    "",
  ].join("\n");
}

// Mined from tests/recordings/fal_2801268556/storage-upload-initiate_29504192/
// (POST initiate → PUT bytes) and
// tests/recordings/fal_2801268556/xai-grok-imagine-video-image-to-video_3537765232/
// (POST grok-imagine-video image-to-video) — the same calls that
// fal-storage-upload-initiate.test.ts and fal-xai-grok-imagine-video.test.ts
// replay end-to-end.
function renderFalRealtimeServerTransport() {
  return [
    "## Realtime WebSocket transport",
    "",
    "`@apicity/fal/realtime` exports `connectFalMaiTranscribe2StreamingRealtime`",
    "and `falMaiTranscribe2StreamingRealtimeURL`, a `ws`-backed WebSocket",
    "transport for `wss://fal.run/microsoft/mai-transcribe-2-streaming/realtime`",
    "(MAI-Transcribe-2-Streaming, 60 languages). It authenticates the upgrade",
    "with `Authorization: Key <apiKey>`, so run it on the server (browsers",
    "cannot set WebSocket headers and use a short-lived `fal_jwt_token`",
    "instead). You can also open a session through the factory leaf",
    "`fal.ws.microsoft.maiTranscribe2Streaming.realtime(options)`, which",
    "lazy-loads `./realtime` so the main `@apicity/fal` entry point never",
    "imports `ws`.",
    "",
    "```typescript",
    'import { createFal } from "@apicity/fal";',
    "",
    "const fal = createFal({",
    "  apiKey: process.env.FAL_API_KEY!,",
    "});",
    "",
    "const connection = await fal.ws.microsoft.maiTranscribe2Streaming.realtime({",
    "  onEvent: (event) => {",
    '    if (event.type === "conversation.item.input_audio_transcription.delta") {',
    '      process.stdout.write(event.delta ?? "");',
    "    }",
    '    if (event.type === "conversation.item.input_audio_transcription.completed") {',
    '      console.log("\\nFinal:", event.transcript);',
    "    }",
    "  },",
    "  onError: (error) => console.error(error.message),",
    "});",
    "",
    "// Optional: configure input PCM16 sample rate and language",
    "connection.send({",
    '  type: "session.update",',
    "  session: {",
    '    type: "transcription",',
    "    audio: {",
    "      input: {",
    '        format: { type: "audio/pcm", rate: 16000 },',
    '        transcription: { language: "en" },',
    "      },",
    "    },",
    "  },",
    "});",
    "",
    "// Stream base64 PCM16 mono chunks (MessagePack-framed on the wire), then commit:",
    "connection.sendAudio(new Uint8Array(3200)); // 100 ms of 16 kHz mono PCM16",
    "connection.commit();",
    "",
    "connection.close();",
    "await connection.closed;",
    "```",
    "",
    "- Outgoing client events (`session.update`, `input_audio_buffer.append`,",
    "  `input_audio_buffer.commit`) are MessagePack-encoded into binary WebSocket",
    "  frames and described by",
    "  `fal.ws.microsoft.maiTranscribe2Streaming.realtime.schema`",
    "  (`FalMicrosoftMaiTranscribe2StreamingRealtimeEventSchema`).",
    "- Incoming binary MessagePack frames (and JSON text event frames) are",
    "  decoded and delivered to `onEvent` (`session.created`, `session.updated`,",
    "  `conversation.item.input_audio_transcription.intermediate`, `.delta`,",
    "  `input_audio_buffer.committed`, `conversation.item.added`, `.done`,",
    "  `.completed`, and `error`). Fal runner timing metadata (`x-fal-message`)",
    "  is skipped automatically.",
    "- Upstream accepts the upgrade before validating credentials: bad or",
    '  missing keys arrive as a JSON `{ status: "error", error }` text frame',
    "  followed by close code `1008`, which `onError` surfaces as a `FalError`",
    '  with `status: 401` and `type: "authorization_error"`.',
    "- `sendAudio(chunk)` base64-encodes PCM16 mono bytes into an",
    "  `input_audio_buffer.append` event; `commit()` sends",
    "  `input_audio_buffer.commit`. `timeout` bounds the handshake (default",
    "  15 s) and `signal` aborts it or an open session.",
    "- Billing is $0.00015 per second of active session time.",
    "",
    "See fal's",
    "[MAI-Transcribe-2-Streaming Realtime](https://fal.ai/models/microsoft/mai-transcribe-2-streaming/realtime/api)",
    "reference for protocol details.",
    "",
  ].join("\n");
}

function renderFalExample() {
  return [
    "## Real-world example: upload a portrait, render a Grok Imagine video",
    "",
    "fal's signature flow is upload-once, reuse-everywhere — drop bytes onto",
    "fal's CDN via a presigned PUT, then thread the resulting",
    "`https://*.fal.media/` URL through any model endpoint. The two-step",
    "snippet below combines",
    "[`tests/integration/fal-storage-upload-initiate.test.ts`](../../../tests/integration/fal-storage-upload-initiate.test.ts)",
    "(POST initiate → PUT bytes) with",
    "[`tests/integration/fal-xai-grok-imagine-video.test.ts`](../../../tests/integration/fal-xai-grok-imagine-video.test.ts)",
    "(image-to-video generation), so every URL, byte count, and asset id",
    "below comes from real recorded HARs.",
    "",
    "```typescript",
    'import { readFile } from "node:fs/promises";',
    'import { createFal } from "@apicity/fal";',
    "",
    "const fal = createFal({ apiKey: process.env.FAL_API_KEY! });",
    "",
    "// 1. Reserve a signed upload slot. `initiate` returns two URLs: a",
    "//    permanent `file_url` you'll feed to downstream models, and a",
    "//    presigned `upload_url` you PUT the bytes to. Both point at the",
    "//    same fal CDN — no third-party hosting needed.",
    "const slot = await fal.storage.upload.initiate({",
    '  file_name: "man.jpg",',
    '  content_type: "image/jpeg",',
    "});",
    "console.log(slot.file_url);",
    '// → "https://v3b.fal.media/files/b/0a96d564/QR9a1l-E0UuoR6zOHUMlX_man.jpg"',
    "//   (the `cat1.jpg` recording shows the same URL shape with a",
    "//    cat1 suffix; the suffix tracks `file_name` you passed in.)",
    "",
    "// 2. PUT the bytes to the presigned URL. fal storage is plain HTTP —",
    "//    no SDK call needed, just `fetch` with a matching Content-Type.",
    "//    The signature on `upload_url` expires after a short window;",
    "//    upload promptly. The resulting `file_url` is durable and",
    "//    fetchable by every fal model endpoint.",
    'const bytes = await readFile("./man.jpg");',
    "const put = await fetch(slot.upload_url, {",
    '  method: "PUT",',
    '  headers: { "Content-Type": "image/jpeg" },',
    "  body: bytes,",
    "});",
    "if (!put.ok) throw new Error(`upload failed: ${put.status}`);",
    "",
    "// 3. Hand the now-permanent `file_url` to xAI's Grok Imagine image-to-",
    "//    video model. fal returns the MP4 on the same fal CDN. `duration`",
    '//    runs from 1 to 15 seconds, and `resolution` is "480p" or "720p".',
    "const result = await fal.run.xai.grokImagineVideo.imageToVideo({",
    '  prompt: "the man waves at the camera as the wind blows his hair",',
    "  image_url: slot.file_url,",
    '  aspect_ratio: "16:9",',
    '  resolution: "720p",',
    "  duration: 6,",
    "});",
    "",
    "console.log(result.video.url);",
    '// → "https://v3b.fal.media/files/b/0a96be18/bMSvmG4X4YNIsdUfc_MgD_6Ypo1qmx.mp4"',
    "console.log(result.video.file_size);",
    "// → 3110943   // ~3 MB MP4 for a 6-second 720p clip",
    "```",
    "",
    "**Notes**",
    "",
    "- The recorded Grok Imagine HAR inlines the image as a",
    "  `data:image/jpeg;base64,…` URL — fal accepts both inline data URLs",
    "  and any `https://` URL it can reach. Uploading via fal storage",
    "  first keeps request bodies tiny (350 KB → <1 KB) and lets you reuse",
    "  the asset across multiple model calls without re-encoding.",
    "- The package re-exports a one-call `uploadFile(provider, { data,",
    "  filename, contentType })` helper that wraps the initiate-then-PUT",
    "  dance and returns the `file_url` directly — use it when you don't",
    "  need granular control over the lifecycle or signed URL.",
    "- Every POST endpoint exposes a Zod schema: call",
    "  `fal.run.xai.grokImagineVideo.imageToVideo.schema.safeParse(input)` to",
    "  validate a payload before paying for inference.",
    "- WAN 2.7 reference-to-video validates generated duration as 2–10",
    "  seconds. `duration: 0` remains limited to source-clip edit-video",
    "  flows where it means keeping the original clip length.",
    "- Long-running calls accept an `AbortSignal` second argument and",
    "  compose with the package's middleware, e.g.",
    "  `withRetry(fal.run.xai.grokImagineVideo.imageToVideo, { retries: 3 })`",
    "  from `@apicity/fal` to ride out transient queue / 429s.",
    "- Errors throw `FalError` with `status`, `type`, `request_id`, and the",
    "  parsed `body` attached:",
    "  `try { ... } catch (e) { if (e instanceof FalError) console.error(e.status, e.body); }`.",
    "",
  ].join("\n");
}

// Mined from tests/recordings/kie_2079838932/kling-30-reference-bakeoff_875607413/
// recording.har — the same flow that
// tests/integration/kie-kling-30-reference-bakeoff.test.ts replays end-to-end.
function renderKieExample() {
  return [
    "## Media URLs",
    "",
    "Request schemas validate the construction boundary and accept any string",
    "in media input fields — including local slugs such as `@img-ref-1` or",
    "`@asset/photo.png` for assets that have not been uploaded yet. kie.ai",
    "fetches media from the public internet at task-creation time, so before",
    "calling `createTask` you must upload local assets and substitute publicly",
    "reachable URLs (e.g. `https://example.com/image.png`).",
    "",
    "## Omnihuman 1.5 model slug",
    "",
    "KIE's Omnihuman 1.5 model uses the shared",
    "`kie.post.api.v1.jobs.createTask` endpoint. Send the",
    "`omnihuman-1-5` model slug with a portrait image URL and a driving",
    "audio URL; KIE returns `{ code, msg, data: { taskId } }`, and final",
    "video results are retrieved through",
    "`kie.get.api.v1.jobs.recordInfo(taskId)` or delivered to",
    "`callBackUrl`.",
    "",
    "```typescript",
    "const task = await kie.post.api.v1.jobs.createTask({",
    '  model: "omnihuman-1-5",',
    "  input: {",
    '    image_url: "https://example.com/portrait.png",',
    '    mask_url: ["https://example.com/mask.png"],',
    '    audio_url: "https://example.com/speech.mp3",',
    '    prompt: "A person speaking naturally with gentle expressions.",',
    '    output_resolution: "1080",',
    "    pe_fast_mode: false,",
    "    seed: -1,",
    "  },",
    '  callBackUrl: "https://example.com/api/callback",',
    "});",
    "```",
    "",
    "`image_url` accepts JPEG, PNG, or WEBP portrait images up to 10 MB.",
    "`mask_url` is optional and accepts at most 5 subject mask image URLs.",
    "`audio_url` accepts MP3, WAV, AAC, OGG, or MP4 audio up to 10 MB and",
    'less than 60 seconds. Use `output_resolution: "720"` or `"1080"`;',
    'defaults are `"1080"` for resolution, `false` for `pe_fast_mode`, and',
    "`-1` for a random seed.",
    "",
    "## OmniHuman 2.0 model",
    "",
    "KIE serves OmniHuman 2.0 through the shared",
    "`kie.post.api.v1.jobs.createTask` endpoint as `omnihuman-2-0`. It",
    "animates one source image with a driving audio track: `image_urls` takes",
    "exactly one image URL and `audio_url` a WAV or MP3 of 4 to 300 seconds.",
    "The optional `prompt` (up to 300 characters) directs the scene, motion",
    "and camera, and `enable_watermark` defaults to `true`.",
    "",
    "```typescript",
    "declare const portrait: string;",
    "declare const speech: string;",
    "",
    "const task = await kie.post.api.v1.jobs.createTask({",
    '  model: "omnihuman-2-0",',
    "  input: {",
    "    image_urls: [portrait],",
    "    audio_url: speech,",
    '    prompt: "A news anchor delivers the line calmly to the camera",',
    "    enable_watermark: false,",
    "  },",
    "});",
    "",
    "console.log(task.data?.taskId);",
    "```",
    "",
    "The output is a 720P MP4 whose length follows the audio. OmniHuman 2.0",
    "has none of 1.5's `mask_url`, `output_resolution`, `pe_fast_mode` and",
    "`seed`, and the 1.5 human-identification and subject-detection sub-tasks",
    "have no 2.0 counterpart. `Omnihuman20TaskResultJsonSchema` parses the",
    "finished task's `resultJson`.",
    "",
    "It bills 14 credits ($0.07) per output second, in whole seconds: a",
    "6.008 s audio clip rendered a 7 s video and billed 98 credits. The",
    "request carries no duration, so pass the audio length as",
    "`costHints.durationSeconds` to estimate it; the estimate rounds it up the",
    "same way. See KIE's",
    "[OmniHuman 2.0](https://docs.kie.ai/market/omnihuman-2-0.md) page.",
    "",
    "## LongCat Avatar 1.6 model",
    "",
    "KIE serves Meituan's LongCat Avatar 1.6 through the shared",
    "`kie.post.api.v1.jobs.createTask` endpoint as `longcat/avatar-1-6`. It",
    "animates one single-subject portrait or character image (`image_url`,",
    "JPG/PNG/WEBP, up to 20 MB, at least 256 px on each side) with a speech or",
    "singing audio track (`audio_url`, MP3/WAV/M4A/AAC/OGG/FLAC, 1 to 180",
    "seconds, up to 50 MB). Optional `prompt` (up to 2,000 characters) guides",
    'expression, gesture and camera motion; `resolution` is `"480p"` or',
    '`"720p"` (default `"720p"`); `seed` is an integer from 0 to 2147483647;',
    "and `nsfw_checker` is an optional boolean (KIE reviews every prompt and",
    "image regardless of its value).",
    "",
    "```typescript",
    "declare const portrait: string;",
    "declare const speech: string;",
    "",
    "const task = await kie.post.api.v1.jobs.createTask({",
    '  model: "longcat/avatar-1-6",',
    "  input: {",
    "    image_url: portrait,",
    "    audio_url: speech,",
    '    resolution: "480p",',
    "  },",
    "});",
    "",
    "console.log(task.data?.taskId);",
    "```",
    "",
    "The output is a 25 fps MP4 whose length follows the input audio, keeping",
    "the audio as its soundtrack. `LongcatAvatar16TaskResultJsonSchema` parses",
    "the finished task's `resultJson`.",
    "",
    "It bills 6 credits ($0.03) per output second at `480p` and 12 credits",
    "($0.06) per output second at `720p` (to 0.01 s). The recorded 480p call",
    "above with a 1.00 s speech clip rendered a 1.00 s 608x640 25 fps MP4 in",
    "43 s and billed 6 credits ($0.03) on completion. The request carries no",
    "duration field, so pass the audio length as `costHints.durationSeconds` to",
    "estimate it. See KIE's",
    "[LongCat Avatar 1.6](https://docs.kie.ai/market/longcat/avatar-1-6.md)",
    "page.",
    "",
    "## Nemotron 3.5 Transcribe model",
    "",
    "KIE serves NVIDIA's Nemotron 3.5 Transcribe speech-to-text model through",
    "the shared `kie.post.api.v1.jobs.createTask` endpoint as",
    "`nvidia/nemotron-3-5-transcribe`. It takes one public http(s) `audio_url`",
    "(MP3, WAV, M4A/AAC, FLAC, OGG/Opus, WEBM, or an MP4/MOV video with an",
    "audio track; up to 60 minutes and 200 MB) and transcribes whole files with",
    "automatic detection across 40 spoken languages. Optional `timestamps`",
    "(boolean, default `false`) adds word-level timings and speaker labels to",
    "the result file; optional `target_language` translates to or from English",
    "across 32 target language codes (`en`, `zh`, `ja`, `ko`, `fr`, `de`, `es`,",
    "`pt`, `it`, `ru`, `nl`, `pl`, `cs`, `sk`, `hi`, `bg`, `hr`, `da`, `et`,",
    "`fi`, `hu`, `lv`, `lt`, `ro`, `sl`, `sv`, `th`, `uk`, `ar`, `el`, `he`,",
    "`mt`). `timestamps: true` and `target_language` cannot be combined; the",
    "createTask guard refuses that combination before the request is sent.",
    "",
    "```typescript",
    "declare const audioUrl: string;",
    "",
    "const transcribeTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "nvidia/nemotron-3-5-transcribe",',
    "  input: {",
    "    audio_url: audioUrl,",
    "  },",
    "});",
    "",
    "console.log(transcribeTask.data?.taskId);",
    "```",
    "",
    'When `kie.get.api.v1.jobs.recordInfo` reaches `state: "success"`,',
    "`resultJson` carries `resultObject` (`text`, decoded `duration` in",
    "seconds, temporary JSON result `url` and `expires_at`) and succeeds",
    "without `resultUrls`. `NvidiaNemotron35TranscribeTaskResultJsonSchema`",
    "parses that payload. Allow at least 120 s for polling (recent 7-day",
    "latency is P50 2 s / P90 7 s).",
    "",
    "It bills 0.005 credits ($0.000025) per decoded input second (0.3 credits,",
    "$0.0015 per minute in the pricing feed), with word timestamps, speaker",
    "labels and translation included at no extra cost. The request carries no",
    "duration field, so pass the audio length as `costHints.durationSeconds` to",
    "estimate it. The recorded 5.95 s `dialog.mp3` call finished in 1 s and",
    "billed 0.03 credits ($0.00015). See KIE's",
    "[Nemotron 3.5 Transcribe](https://docs.kie.ai/market/nvidia/nemotron-3-5-transcribe.md)",
    "page.",
    "",
    "## Seed Audio 1.5 Text to Audio model",
    "",
    "KIE serves ByteDance's Seed Audio 1.5 Text to Audio model through the",
    "shared `kie.post.api.v1.jobs.createTask` endpoint as",
    "`bytedance/seed-audio-1-5-text-to-audio`. Required `prompt` (1–10,000",
    "characters) must include the exact words to be spoken in quotes (prompts",
    "with only music or sound effects are rejected). Optional",
    "`reference_audio_urls` (1–6 public http(s) MP3/WAV voice URLs, 2–30 s and",
    "up to 15 MB each, 180 s total) and `reference_image_url` (one public",
    "http(s) JPEG/PNG/WEBP/BMP/TIFF/GIF/HEIC/HEIF scene image under 10 MB,",
    "300–6,000 px per side, ratio 0.4–2.5) are mutually exclusive; optional",
    '`output_format` selects `"mp3"` (default) or `"wav"`. Sibling-only fields',
    "(`video_url`, `audio_url`, `target_language`, even empty) are refused by",
    "the createTask guard before the request is sent.",
    "",
    "```typescript",
    "const seedAudioTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "bytedance/seed-audio-1-5-text-to-audio",',
    "  input: {",
    "    prompt: 'A narrator says: \"Hello.\"',",
    "  },",
    "});",
    "",
    "console.log(seedAudioTask.data?.taskId);",
    "```",
    "",
    'When `kie.get.api.v1.jobs.recordInfo` reaches `state: "success"`,',
    "`resultJson` carries `resultUrls` with one generated audio file in the",
    "selected format. `BytedanceSeedAudio15TextToAudioTaskResultJsonSchema`",
    "parses that payload. Allow at least 180 s for polling (recent 7-day",
    "latency is P50 35 s / P90 64 s).",
    "",
    "It bills 0.45 credits ($0.00225) per actual output audio second",
    "($0.135/min, billed to 0.01 credit; failed tasks are not charged),",
    "regardless of `output_format` or optional references. The request carries",
    "no duration field, so pass the expected output length as",
    "`costHints.durationSeconds` to estimate it. The recorded minimal spoken",
    'line (`A narrator says: "Hello."`, ~0.49 s MP3 output) finished in 11 s',
    "and billed 0.22 credits ($0.0011). See KIE's",
    "[Seed Audio 1.5 Text to Audio](https://docs.kie.ai/market/bytedance/seed-audio-1-5-text-to-audio.md)",
    "page.",
    "",
    "## Gemini Omni Character endpoint",
    "",
    "Gemini Omni Character has its own direct endpoint:",
    "`kie.post.api.v1.omni.character.create`. Use it to create a reusable",
    "character reference for `gemini-omni-video`; the returned",
    "`data.characterId` can be passed in that model's `character_ids` array.",
    "If you already created voice traits through Gemini Omni Audio, pass those",
    "`audio_ids` to guide the character's tone or persona.",
    "",
    "```typescript",
    "const character = await kie.post.api.v1.omni.character.create({",
    '  descriptions: "A confident presenter in a blue blazer.",',
    '  image_urls: ["https://example.com/presenter.png"],',
    '  audio_ids: ["audio_01hx8p0demo"],',
    '  character_name: "Presenter",',
    "});",
    "",
    "const video = await kie.post.api.v1.jobs.createTask({",
    '  model: "gemini-omni-video",',
    "  input: {",
    '    prompt: "Presenter explains the product in a bright studio.",',
    "    character_ids: [character.data!.characterId],",
    '    duration: "4",',
    "  },",
    "});",
    "```",
    "",
    "The request field is `descriptions` (plural). `image_urls` is required",
    "and accepts exactly one public reference image, up to KIE's 20 MB",
    "upstream limit. See https://docs.kie.ai/market/gemini-omni-character",
    "for the full upstream contract.",
    "",
    "## Grok Imagine 1.5 model slugs",
    "",
    "KIE's current Grok Imagine Quick Start markets Grok Imagine 1.5 through",
    "the existing `grok-imagine/text-to-video` and",
    "`grok-imagine/image-to-video` createTask slugs rather than a new stable",
    "`grok-imagine-video-1-5` slug. The package keeps",
    "`grok-imagine-video-1-5-preview` for older recordings and callers, but",
    "new 1.5 integrations should start with the suite slugs shown at",
    "https://kie.ai/grok-imagine.",
    "",
    "```typescript",
    "const textVideo = await kie.post.api.v1.jobs.createTask({",
    '  model: "grok-imagine/text-to-video",',
    "  input: {",
    '    prompt: "A golden sunset over calm ocean waves",',
    '    aspect_ratio: "16:9",',
    '    mode: "normal",',
    "    duration: 6,",
    '    resolution: "480p",',
    "    nsfw_checker: true,",
    "  },",
    "});",
    "",
    "declare const referenceImageUrl: string;",
    "",
    "const imageVideo = await kie.post.api.v1.jobs.createTask({",
    '  model: "grok-imagine/image-to-video",',
    "  input: {",
    "    image_urls: [referenceImageUrl],",
    '    prompt: "@image1 smiles and waves at the camera",',
    '    aspect_ratio: "16:9",',
    '    mode: "fun",',
    '    duration: "6",',
    '    resolution: "720p",',
    "    nsfw_checker: true,",
    "  },",
    "});",
    "```",
    "",
    "For image-to-video, send either `image_urls` or `task_id` plus `index`",
    "from an earlier Grok image generation. Do not send both in one request.",
    "External `image_urls` must point to JPEG, PNG, or WEBP images; KIE's",
    'upstream limit is 7 images and 10 MB per image. `mode: "spicy"` is',
    "only available when sourcing the image from a previous Grok `task_id`,",
    "not from external image URLs.",
    "Active image-to-video prompts are capped at 4096 characters, and",
    "both Grok video models accept `duration` as either a JSON integer or a",
    "canonical decimal integer string from 6 through 30. Values such as `6` and",
    '`"6"` are forwarded in the representation supplied by the caller; Apicity',
    "does not coerce between them. Whitespace, signs, decimals, leading zeroes, and",
    "out-of-range values remain invalid. See KIE's current",
    "[text-to-video](https://docs.kie.ai/market/grok-imagine/text-to-video.md) and",
    "[image-to-video](https://docs.kie.ai/market/grok-imagine/image-to-video.md)",
    "sources and the repository's",
    "[numeric-input compatibility audit](../../../docs/kie-numeric-input-compatibility.md)",
    "for the evidence and field-specific decisions.",
    "",
    "## Grok Imagine 1.5 preview frame controls",
    "",
    "Only `grok-imagine-video-1-5-preview` takes KIE's frame controls, added",
    "on 2026-10-22: `first_frame_url`, `last_frame_url`, `loop_url` and up",
    "to four `keyframes`, each an image `url` pinned at `timestamp_s`",
    "seconds. Each `timestamp_s` must be greater than 0 and less than",
    "`duration` (default 8), and keyframes must be at least 1/3 second",
    "apart; the createTask guard rejects a violation before the request",
    "leaves. `loop_url` uses one image as both the first and the last frame,",
    "so it cannot be combined with a different `first_frame_url` or",
    "`last_frame_url`. `image_urls` stays required.",
    "",
    "```typescript",
    "declare const anchorImageUrl: string;",
    "declare const studioImageUrl: string;",
    "",
    "const framed = await kie.post.api.v1.jobs.createTask({",
    '  model: "grok-imagine-video-1-5-preview",',
    "  input: {",
    '    prompt: "The camera pulls back across the control room, then returns.",',
    "    image_urls: [anchorImageUrl],",
    "    first_frame_url: anchorImageUrl,",
    "    keyframes: [{ url: studioImageUrl, timestamp_s: 1.5 }],",
    "    last_frame_url: anchorImageUrl,",
    '    resolution: "480p",',
    "    duration: 3,",
    "  },",
    "});",
    "```",
    "",
    "KIE's OpenAPI types `timestamp_s` as an integer, but the API accepted",
    "and stored `1.5` in a recorded task, so Apicity accepts any number in",
    "range. Its docs also cap `image_urls` at one image, but a two-image",
    "request succeeded, so the schema still accepts more at 480p and 720p.",
    'At `resolution: "1080p"` it takes exactly one image, as the docs say.',
    "`enable_audio` defaults to `true`; `false` returned a video with no",
    "audio track, although KIE's page says the audio cannot be turned off.",
    "`nsfw_checker` defaults to `false`, as KIE's docs now say. Frame",
    "controls do not change the price: 2.4 credits ($0.012) per",
    "second at 480p, 4.5 credits ($0.0225) at 720p and 8 credits ($0.04)",
    "at 1080p. See",
    "https://docs.kie.ai/market/grok-imagine/1-5-preview for the upstream",
    "contract.",
    "",
    "## Grok Imagine Extend numeric contract",
    "",
    "`grok-imagine/extend` requires a completed source task and preserves",
    "both contract fields exactly as supplied. `extend_at` is a required JSON",
    "number with minimum `0`; fractional positions are accepted, omission is",
    "rejected, and Apicity does not inject KIE's advertised default. The",
    '`extend_times` field is the required string enum `"6" | "10"`; JSON',
    "numbers and malformed strings are rejected rather than coerced.",
    "",
    "```typescript",
    "declare const completed480pTaskId: string;",
    "",
    "const extended = await kie.post.api.v1.jobs.createTask({",
    '  model: "grok-imagine/extend",',
    '  resolution: "480p", // Pricing hint for the source resolution.',
    "  input: {",
    "    task_id: completed480pTaskId,",
    '    prompt: "Continue the scene with a gentle camera drift.",',
    "    extend_at: 2.5,",
    '    extend_times: "6",',
    "  },",
    "});",
    "```",
    "",
    "The current contract comes from the repository's bounded compatibility",
    "matrix. See the",
    "[numeric-input compatibility audit](../../../docs/kie-numeric-input-compatibility.md)",
    "for the official-source conflict, historical observation, live results,",
    "and no-coercion decision.",
    "",
    "## ElevenLabs numeric contracts",
    "",
    "The two KIE text-to-speech models share the same inclusive numeric contract:",
    "",
    "| Models | Field | Minimum | Maximum | Default |",
    "| --- | --- | ---: | ---: | ---: |",
    "| `elevenlabs/text-to-speech-multilingual-v2`, `elevenlabs/text-to-speech-turbo-2-5` | `stability` | 0 | 1 | 0.5 |",
    "| same | `similarity_boost` | 0 | 1 | 0.75 |",
    "| same | `style` | 0 | 1 | 0 |",
    "| same | `speed` | 0.7 | 1.2 | 1 |",
    "",
    "For `elevenlabs/text-to-dialogue-v3`, `stability` accepts only the discrete",
    "values `0`, `0.5`, and `1`, and defaults to `0.5`.",
    "",
    "Parsing with the exported Zod request schemas materializes these defaults in",
    "the parsed result. Calling `kie.post.api.v1.jobs.createTask` is intentionally",
    "different: it validates the request but serializes the original caller object,",
    "so omitted settings remain omitted on the wire. Explicit valid values are",
    "preserved in both direct parsing and transport.",
    "",
    "See KIE's official pages for",
    "[dialogue v3](https://docs.kie.ai/market/elevenlabs/text-to-dialogue-v3.md),",
    "[multilingual v2](https://docs.kie.ai/market/elevenlabs/text-to-speech-multilingual-v2.md),",
    "and [turbo 2.5](https://docs.kie.ai/market/elevenlabs/text-to-speech-turbo-2-5.md).",
    "",
    "## ElevenLabs Eleven v4 and Eleven v4 Turbo",
    "",
    '`"elevenlabs/text-to-speech-v4"` (quality-first) and',
    '`"elevenlabs/text-to-speech-v4-turbo"` (low-latency) share the same input',
    "contract. Send either `text` (up to 10,000 characters) and `voice` for one",
    "speaker, or `dialogue`, at least one `{ text, voice }` segment with 10,000",
    "characters across all of them, for several; with `dialogue` the top-level",
    "`text` is ignored. `voice` is a preset voice ID or its name (for example",
    "`Liam`); there is no voice cloning. Inline audio tags such as `[laughs]`",
    "count as characters. `stability` and `similarity_boost` keep the 0-1 range",
    "and defaults above, `language_code` takes one of 94 codes (omit it for",
    "automatic detection), and `audio_effects` adds optional `filter_preset_id`,",
    "`background_noise_id`, `environment_id`, `distance`, `send_level` and",
    "`pan` at no extra cost. KIE bills 11.2 credits ($0.056) per 1,000",
    "characters for Eleven v4 and 5.6 credits ($0.028) per 1,000 characters for",
    "Eleven v4 Turbo by actual count, with no per-request minimum.",
    "",
    "```ts",
    "const elevenV4Task = await kie.post.api.v1.jobs.createTask({",
    '  model: "elevenlabs/text-to-speech-v4",',
    "  input: {",
    '    text: "[warmly] Welcome! [laughs] Nice to meet you.",',
    '    voice: "TX3LPaxmHKxFdv7VOQHJ",',
    '    audio_effects: { filter_preset_id: "phone", distance: 0.25 },',
    "  },",
    "});",
    "```",
    "",
    "`ElevenLabsTextToSpeechV4RequestSchema`,",
    "`ElevenLabsTextToSpeechV4TurboRequestSchema`, and the shared",
    "`ElevenLabsTextToSpeechV4InputSchema` are exported. See KIE's",
    "[Eleven v4](https://docs.kie.ai/market/elevenlabs/text-to-speech-v4.md)",
    "and",
    "[Eleven v4 Turbo](https://docs.kie.ai/market/elevenlabs/text-to-speech-v4-turbo.md)",
    "pages.",
    "",
    "`createTask` returns `{ code, msg, data: { taskId } }`. For production",
    "workloads, pass `callBackUrl` so KIE can notify you when the job",
    "finishes. Without a callback, poll",
    "`kie.get.api.v1.jobs.recordInfo(taskId)` until `state` is `success` or",
    "`fail`; successful responses carry generated media URLs in the",
    "`resultJson` string.",
    "",
    "## HappyHorse 1.1 model slugs",
    "",
    "KIE exposes Alibaba HappyHorse 1.1 through the same shared",
    "`kie.post.api.v1.jobs.createTask` endpoint. Use the 1.1 model slugs",
    "`happyhorse-1-1/text-to-video`, `happyhorse-1-1/image-to-video`, and",
    "`happyhorse-1-1/reference-to-video` with the input shapes shown in",
    "KIE's docs at https://docs.kie.ai/market/happyhorse-1-1/text-to-video,",
    "https://docs.kie.ai/market/happyhorse-1-1/image-to-video, and",
    "https://docs.kie.ai/market/happyhorse-1-1/reference-to-video.",
    "",
    "```typescript",
    "const textTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "happyhorse-1-1/text-to-video",',
    "  input: {",
    '    prompt: "A dog running on the earth",',
    '    resolution: "1080p",',
    '    aspect_ratio: "16:9",',
    "    duration: 5,",
    "  },",
    '  callBackUrl: "https://example.com/api/callback",',
    "});",
    "",
    "const imageTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "happyhorse-1-1/image-to-video",',
    "  input: {",
    '    image_urls: ["https://example.com/first-frame.png"],',
    '    prompt: "A cat running on the grass",',
    '    resolution: "1080p",',
    "    duration: 5,",
    "  },",
    "});",
    "",
    "const referenceTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "happyhorse-1-1/reference-to-video",',
    "  input: {",
    '    reference_image: ["https://example.com/reference.png"],',
    '    prompt: "A cat running on the grass",',
    '    resolution: "1080p",',
    '    aspect_ratio: "16:9",',
    "    duration: 5,",
    "  },",
    "});",
    "",
    "console.log(",
    "  textTask.data?.taskId,",
    "  imageTask.data?.taskId,",
    "  referenceTask.data?.taskId,",
    ");",
    "```",
    "",
    "For 1.1 image-to-video, `image_urls` is required and accepts exactly",
    "one first-frame image URL. For 1.1 reference-to-video,",
    "`reference_image` accepts 1-9 image URLs and prompts can refer to",
    "the images by position. All three generation modes use `resolution`",
    '(`"720p"` or `"1080p"`) and integer `duration` from 3 to 15 seconds;',
    "text-to-video and reference-to-video also expose the wider 1.1",
    'aspect-ratio set including `"21:9"` and `"9:21"`.',
    "",
    "## Kling 4.0 reference and keyframe models",
    "",
    "KIE serves Kling 4.0 through the shared `kie.post.api.v1.jobs.createTask`",
    "endpoint as `kling-4.0/reference-to-video` and",
    "`kling-4.0/keyframe-to-video`. Both take `prompt` (1-8000 characters), an",
    "integer `duration` from 3 to 30 seconds (default 5), `resolution`",
    '(`"720p"`, the default, `"1080p"` or `"4k"`), `dynamic_range`',
    '(`"sdr"`, the default, or `"hdr"`, supported only with `"1080p"` or',
    '`"4k"`), and an optional `aspect_ratio` (`"auto"`, `"16:9"`, `"9:16"`,',
    '`"1:1"`, `"21:9"`, `"4:3"` or `"3:4"`).',
    "",
    "```typescript",
    "declare const catFront: string;",
    "declare const catSide: string;",
    "",
    "const referenceTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "kling-4.0/reference-to-video",',
    "  input: {",
    '    prompt: "@Cat walks past the doll in @image_1",',
    "    duration: 5,",
    '    image_urls: ["https://example.com/doll.png"],',
    '    elements: [{ name: "Cat", image_urls: [catFront, catSide] }],',
    "  },",
    "});",
    "",
    "const keyframeTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "kling-4.0/keyframe-to-video",',
    "  input: {",
    "    prompt:",
    '      "The cat in @first_frame turns as in @keyframe_1, then sits in @last_frame",',
    "    duration: 5,",
    "    first_frame_url: catFront,",
    "    keyframe_urls: [catSide],",
    "    last_frame_url: catFront,",
    "  },",
    "});",
    "",
    "console.log(referenceTask.data?.taskId, keyframeTask.data?.taskId);",
    "```",
    "",
    "Without materials, reference-to-video is plain text-to-video. Mention",
    "reference images as `@image_1`, `@image_2`, ..., reference videos as",
    "`@video_1`, ..., and `elements` subjects or `voices` by `name`; every",
    "mention must match a material in the request. The request schema checks",
    "the documented limits: 10 images, 5 videos counting video subjects, 7",
    "elements of which at most 3 are video subjects, 3 voices and 15 materials",
    "in all. An element takes either 2-4 `image_urls` or one `video_url`, and",
    "names are unique (case-insensitive) and avoid reserved tags such as",
    "`image_1` or `first_frame`. Keyframe-to-video allows `duration + 1`",
    "frames (first + keyframes + last), at most 10.",
    "",
    "Both models bill the output seconds (99 credits / $0.495 per second at",
    "`4k`, or 59 credits / $0.295 with video input). Reference-to-video with",
    "video input (`video_urls` or a video subject) bills a lower per-second",
    "rate on output + max(output, input) seconds, so its cost estimate needs",
    "the summed input clip length as `costHints.inputDurationSeconds`. HDR",
    '(`dynamic_range: "hdr"`) adds 8.5 credits ($0.0425) per output second at',
    "`1080p` and 14 credits ($0.07) per output second at `4k` (input duration",
    "is not charged for HDR). See KIE's",
    "[reference-to-video](https://docs.kie.ai/market/kling/v4-reference-to-video.md)",
    "and [keyframe-to-video](https://docs.kie.ai/market/kling/v4-keyframe-to-video.md)",
    "pages.",
    "",
    "## Kling 4.0 Flash",
    "",
    "Kling 4.0 Flash is a cheaper 720p-only tier, served as",
    "`kling-4.0/flash-keyframe-to-video`. It takes `prompt` (1-8000",
    "characters), an integer `duration` from 3 to 20 seconds (default 5),",
    '`resolution` `"720p"` (the only value and the default) and an optional',
    "`first_frame_url`, mentioned as `@first_frame`; without it the request is",
    "text-to-video. Flash takes no middle frames and no last frame: the input",
    "schema is strict, so `keyframe_urls`, `last_frame_url` and any other",
    "undocumented field are rejected before the request is sent. Without a",
    'first frame, `aspect_ratio` sets the shape (`"16:9"`, the default,',
    '`"9:16"`, `"1:1"`, `"21:9"`, `"4:3"` or `"3:4"`; there is no `"auto"`);',
    "with one, the video",
    "follows the frame.",
    "",
    "```typescript",
    "declare const catFront: string;",
    "",
    "const flashTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "kling-4.0/flash-keyframe-to-video",',
    "  input: {",
    '    prompt: "@first_frame The cat turns its head toward the camera.",',
    "    duration: 3,",
    "    first_frame_url: catFront,",
    "  },",
    "});",
    "",
    "console.log(flashTask.data?.taskId);",
    "```",
    "",
    "It bills the output seconds at 17 credits ($0.085) per second, so a 3 s",
    "clip costs 51 credits. The docs page's callback examples (285 credits for",
    "10 s) are copies of the non-Flash page's, not Flash bills.",
    "",
    "`kling-4.0/flash-reference-to-video` takes the same `prompt`, `duration`",
    'and `resolution`, an optional `aspect_ratio` that also accepts `"auto"`,',
    "and reference materials as Kling 4.0 reference-to-video does:",
    "`image_urls` (up to 10), `video_urls` (up to 5, 2-20 s combined with",
    "video elements), `keep_original_sound` and `elements` (up to 7, at most",
    "3 video subjects; 15 materials in all). Flash has no standalone `voices`,",
    'and each element takes a `type`: `"image"` (the default) with 2-4',
    '`image_urls`, or `"video"` with one `video_url`.',
    "",
    "```typescript",
    "declare const catImage: string;",
    "",
    "const referenceTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "kling-4.0/flash-reference-to-video",',
    "  input: {",
    '    prompt: "@image_1 The cat turns its head toward the camera.",',
    "    duration: 3,",
    "    image_urls: [catImage],",
    "  },",
    "});",
    "",
    "console.log(referenceTask.data?.taskId);",
    "```",
    "",
    "Without video input it bills 17 credits per output second. With video",
    "input (`video_urls` or a video element) it bills 11.3 credits ($0.0565)",
    "per second on output + max(output, input) seconds, so pass the summed",
    "input clip length to `@apicity/cost` as `costHints.inputDurationSeconds`.",
    "See KIE's",
    "[Flash keyframe-to-video](https://docs.kie.ai/market/kling/v4-flash-keyframe-to-video.md)",
    "and [Flash reference-to-video](https://docs.kie.ai/market/kling/v4-flash-reference-to-video.md)",
    "pages.",
    "",
    "## Kling 4.5 Preview text-to-video",
    "",
    "`kling-4.5-preview/text-to-video` generates a 3–45 second video with sound",
    "from a required `prompt`. It accepts no media inputs or audio switch.",
    "For mixed text, divide the English character count by 52,000 and the other",
    "character count by 20,000. The sum must be at most one. The local check",
    "counts ASCII characters as English.",
    "",
    "```typescript",
    "const kling45TextTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "kling-4.5-preview/text-to-video",',
    "  input: {",
    "    prompt:",
    '      "On a flooded Bangkok street, a man in a green T-shirt steps aside " +',
    '      "and bows as two water monitors swim past. Handheld phone footage, " +',
    '      "street sounds only.",',
    '    aspect_ratio: "9:16",',
    '    resolution: "480p",',
    "    duration: 3,",
    "  },",
    "});",
    "",
    "console.log(kling45TextTask.data?.taskId);",
    "```",
    "",
    "**Set both `duration` and `resolution` to control the cost.** KIE charges",
    "11.8 credits ($0.059) per second at 480p or 44.2 credits ($0.221) at 1080p.",
    "The recorded 3 s clip at 480p cost 35.4 credits ($0.177). Omitting both",
    "fields gives 1080p and the length stated in the prompt, or 30 s ($6.63)",
    "if it gives none. Without `duration`, `@apicity/cost` estimates 30 s and",
    "warns unless you pass the prompt's length as `costHints.durationSeconds`.",
    "",
    "The default `aspect_ratio` of `auto` follows the prompt or uses 16:9.",
    "You can also specify 21:9, 16:9, 4:3, 1:1, 3:4 or 9:16. For a draft, set",
    "`draft: true` and omit `resolution` or choose `480p`. The client rejects",
    "1080p drafts. Poll `kie.get.api.v1.jobs.recordInfo(taskId)` for the",
    "result, allowing at least 780 seconds, or supply `callBackUrl`. See",
    "[KIE's text-to-video guide](https://docs.kie.ai/market/kling/v4-5-preview-text-to-video).",
    "",
    "## Kling 4.5 Preview image-to-video",
    "",
    "`kling-4.5-preview/image-to-video` animates `first_frame_url`, the one",
    "required field (JPG, JPEG or PNG up to 30 MB, each side at least 300 px,",
    "aspect ratio 2:5 to 5:2), and can end on `last_frame_url`. `prompt` is",
    "optional, up to 52,000 characters of English or 20,000 with none.",
    "Sound is always generated, and there is no `aspect_ratio` field.",
    "",
    "```typescript",
    "const kling45Task = await kie.post.api.v1.jobs.createTask({",
    '  model: "kling-4.5-preview/image-to-video",',
    "  input: {",
    '    prompt: "He turns, bows to the lizard, and straightens up.",',
    '    first_frame_url: "https://example.com/first-frame.jpg",',
    '    resolution: "480p",',
    "    duration: 3,",
    "  },",
    "});",
    "",
    "console.log(kling45Task.data?.taskId);",
    "```",
    "",
    "It bills each second of output at 11.8 credits ($0.059) at 480p or 44.2",
    "credits ($0.221) at 1080p. The recorded 3 s 480p clip cost 35.4 credits",
    "($0.177) and took 122 s to render; an 895x1120 first frame gave a 560x704",
    "video. **Send both `resolution` and `duration`.** Without them KIE makes a",
    "1080p video as long as the prompt states, or 30 seconds when it states",
    "none: 1,326 credits ($6.63). With `duration` omitted, `@apicity/cost`",
    "prices a request that has a prompt only from `costHints.durationSeconds`.",
    "",
    "`draft: true` makes a 480p draft at the 480p price; `1080p` with it is",
    "refused before the request is sent. KIE can turn a draft into a 1080p video",
    "within 14 days through `kling-4.5-preview/draft-to-video`, an id apicity",
    "has no schema or price for yet. See KIE's",
    "[Kling 4.5 Preview Image To Video](https://docs.kie.ai/market/kling/v4-5-preview-image-to-video.md)",
    "page.",
    "",
    "## Kling 4.5 Preview reference-to-video",
    "",
    "`kling-4.5-preview/reference-to-video` generates a 3-45 s video with sound",
    "from a required `prompt` (1-20,000 characters) and 1-9 reference images in",
    "`image_urls` (PNG or JPEG up to 30 MB, each side at least 300 px, aspect",
    "ratio 2:5 to 5:2), named in the prompt as `@image_1` to `@image_9` in array",
    "order (the underscore is required: `@image1` is plain text). `aspect_ratio`",
    'takes `"16:9"` (default), `"9:16"`, `"1:1"`, `"21:9"`, `"4:3"` or `"3:4"`',
    "(no `auto`). The opening frames of a generated clip may show the reference",
    "images; Kling documents this behavior.",
    "",
    "```typescript",
    "const kling45R2vTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "kling-4.5-preview/reference-to-video",',
    "  input: {",
    '    prompt: "The man in @image_1 (face in @image_2) tiptoes past the lizard.",',
    "    image_urls: [",
    '      "https://example.com/still.jpg",',
    '      "https://example.com/face.jpg",',
    "    ],",
    '    aspect_ratio: "9:16",',
    '    resolution: "480p",',
    "    duration: 3,",
    "  },",
    "});",
    "",
    "console.log(kling45R2vTask.data?.taskId);",
    "```",
    "",
    "It bills each second of output at 11.8 credits ($0.059) at 480p or 44.2",
    "credits ($0.221) at 1080p; reference images add nothing to the price.",
    "The recorded 3 s 480p clip (`9:16`, two reference images) cost 35.4 credits",
    "($0.177) and took 150 s to render as 480x848 H.264 with stereo sound.",
    "**Send both `resolution` and `duration`.** Without them KIE makes a 1080p",
    "video as long as the prompt states, or 10 seconds when it states none:",
    "442 credits ($2.21). With `duration` omitted on a non-draft request,",
    "`@apicity/cost` prices a prompt only from `costHints.durationSeconds`.",
    "",
    "`draft: true` makes a 480p draft at the 480p price (`1080p` is refused),",
    "requires every image in `image_urls` to be named as `@image_1` ... `@image_N`",
    "in the prompt (even a single image), and always bills 10 seconds when",
    "`duration` is omitted. Tags past the end of `image_urls` are also refused",
    "locally. KIE can turn a draft into a 1080p video within 14 days through",
    "`kling-4.5-preview/draft-to-video`, an id apicity has no schema or price for",
    "yet. See KIE's",
    "[Kling 4.5 Preview Reference To Video](https://docs.kie.ai/market/kling/v4-5-preview-reference-to-video.md)",
    "page.",
    "",
    "## Kling 4.0 Image",
    "",
    "`kling-4-0/image` (note the dashed version) covers text-to-image and",
    "image-to-image. It takes a `prompt` (1-20000 characters), optional",
    "`image_urls` (up to 10, mentioned as `@image_1`, `@image_2`, ...) and",
    "`elements` (subjects mentioned as `@name`, each with 2-4 `image_urls`; 10",
    'references in all), `resolution` `"2k"` (default), `"4k"` or `"8k"`,',
    '`aspect_ratio` (default `"auto"`), and `mode`: `"default"` takes `count`',
    '1-9 (omitted: 1), and `"series"` makes a coherent set and requires',
    "`count` 2-10. The input is strict, so undocumented fields are rejected.",
    "",
    "```typescript",
    "const klingImageTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "kling-4-0/image",',
    "  input: {",
    '    prompt: "A red apple on a white table, studio lighting",',
    '    resolution: "2k",',
    '    aspect_ratio: "1:1",',
    "    count: 1,",
    "  },",
    "});",
    "",
    "console.log(klingImageTask.data?.taskId);",
    "```",
    "",
    "It bills each output image: 11.3 credits ($0.0565) at 2k, 17 ($0.085) at",
    "4k and 28.3 ($0.1415) at 8k, plus 0.5 credits ($0.0025) for each",
    "reference image or element. A recorded 2k image billed 11.3 credits. 8k",
    "returns JPEG and 2k and 4k usually PNG, so do not assume the file",
    "extension.",
    "",
    "## Kling 4.0 Long Image",
    "",
    "`kling-4-0/long-image` renders one tall image in one of two `skill`s.",
    '`"ecommerce"` builds a product detail page from 1-3 `image_urls`',
    "(mentioned as `@image_1`, ...), with a `length` of `short`, `medium` (the",
    'default) or `long`. `"webpage"` designs a web page, with an optional',
    "`style_image` (`@style`) and `subject_image` (`@subject`). A field of the",
    "other skill is refused before the request is sent, as KIE would answer it",
    "with 422. `resolution` is `1k` or `2k` (default `2k`).",
    "",
    "```typescript",
    "declare const productImageUrl: string;",
    "",
    "const longImageTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "kling-4-0/long-image",',
    "  input: {",
    '    prompt: "A short product detail page for @image_1",',
    '    skill: "ecommerce",',
    "    image_urls: [productImageUrl],",
    '    length: "short",',
    '    resolution: "1k",',
    "  },",
    "});",
    "",
    "console.log(longImageTask.data?.taskId);",
    "```",
    "",
    "It bills per long image by skill, length and resolution: ecommerce Short",
    "42.5 / 51, Medium 84.5 / 99 and Long 141 / 155 credits, webpage 99 / 107.5",
    "credits at 1k / 2k, plus 0.5 credits for each input image. The docs say",
    "only resolution sets the price, but KIE's price feed prices each skill and",
    "length, and `@apicity/cost` follows the feed. A recorded ecommerce Short",
    "1k page from one image billed 43 credits ($0.215).",
    "",
    "## PixVerse V6 Max text and image models",
    "",
    "KIE serves PixVerse V6 Max through the shared",
    "`kie.post.api.v1.jobs.createTask` endpoint as",
    "`pixverse-v6-max/text-to-video` and `pixverse-v6-max/image-to-video`.",
    'Both require `prompt` (1-5000 characters), `quality` (`"360p"`,',
    '`"540p"`, `"720p"` or `"1080p"`) and an integer `duration` from 1 to 15',
    "seconds, and take an optional `generate_audio_switch` (default `false`)",
    'and `seed`. Text-to-video also requires `aspect_ratio` (`"16:9"`,',
    '`"4:3"`, `"1:1"`, `"3:4"`, `"9:16"`, `"2:3"`, `"3:2"` or `"21:9"`).',
    "",
    "```typescript",
    "declare const firstFrame: string;",
    "",
    "const textTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "pixverse-v6-max/text-to-video",',
    "  input: {",
    '    prompt: "A paper boat drifts across a calm pond at sunrise",',
    '    aspect_ratio: "16:9",',
    '    quality: "720p",',
    "    duration: 5,",
    "    generate_audio_switch: true,",
    "  },",
    "});",
    "",
    "const imageTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "pixverse-v6-max/image-to-video",',
    "  input: {",
    '    prompt: "The cat turns its head toward the camera",',
    "    image_urls: [firstFrame],",
    '    quality: "720p",',
    "    duration: 5,",
    "  },",
    "});",
    "",
    "console.log(textTask.data?.taskId, imageTask.data?.taskId);",
    "```",
    "",
    "Image-to-video animates exactly one first-frame image, and the output",
    "follows its aspect ratio: the request schema rejects `aspect_ratio` there,",
    "as KIE's docs say not to send it. KIE documents neither of V6's",
    "`generate_multi_clip_switch` and `template_id` for V6 Max.",
    "`PixverseV6MaxTaskResultJsonSchema` parses the finished task's",
    "`resultJson`.",
    "",
    "Both models bill output seconds by quality and audio, from 4.8 credits",
    "($0.024) per second at 360p without audio to 22.4 credits ($0.112) at",
    "1080p with audio. See KIE's",
    "[text-to-video](https://docs.kie.ai/market/pixverse/v6-max-text-to-video.md)",
    "and [image-to-video](https://docs.kie.ai/market/pixverse/v6-max-image-to-video.md)",
    "pages.",
    "",
    "## PixVerse V7 text-to-video",
    "",
    "`pixverse-v7/text-to-video` renders a clip from a `prompt` (1-20,000",
    "characters), the only required field. KIE documents a default for every",
    'other field: `aspect_ratio` `"16:9"` (or `"4:3"`, `"3:2"`, `"21:9"`,',
    '`"1:1"`, `"9:16"`, `"3:4"`, `"2:3"`), an integer `duration` of 10',
    'seconds (3 to 60), `quality` `"1080p"` (or `"480p"`, `"720p"`, `"2k"`)',
    "and `generate_audio_switch` `true`. Unlike V6 there is no `seed`, and",
    "`360p` and `540p` are gone.",
    "",
    "```typescript",
    "const v7Task = await kie.post.api.v1.jobs.createTask({",
    '  model: "pixverse-v7/text-to-video",',
    "  input: {",
    '    prompt: "A paper boat drifts across a calm pond at sunrise",',
    '    quality: "720p",',
    "    duration: 5,",
    "  },",
    "});",
    "",
    "console.log(v7Task.data?.taskId);",
    "```",
    "",
    "It bills seconds of output by `quality`: 7.2 credits ($0.036) per second",
    "at 480p, 14.2 ($0.071) at 720p, 28.4 ($0.142) at 1080p and 53.4 ($0.267)",
    "at 2k; generated audio costs nothing extra. A recorded 3 s 480p request",
    "with nothing optional returned a 3 s 854x480 clip with audio in 37 s and",
    "billed 21.6 credits ($0.108) at success. `resultJson.resultUrls` holds",
    "the clip. See KIE's",
    "[PixVerse V7 Text-to-Video](https://docs.kie.ai/market/pixverse/v7-text-to-video.md)",
    "page.",
    "",
    "## PixVerse V7 image-to-video",
    "",
    "`pixverse-v7/image-to-video` animates exactly one image in `image_urls`,",
    "the only required field; the output follows the image's aspect ratio, so",
    "there is no `aspect_ratio`. `prompt` (up to 20,000 characters) is",
    "optional, and `duration`, `quality` and `generate_audio_switch` take the",
    "same values and defaults as text-to-video: 10 seconds (3 to 60),",
    '`"1080p"` (or `"480p"`, `"720p"`, `"2k"`) and `true`.',
    "",
    "```typescript",
    "const v7ImageTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "pixverse-v7/image-to-video",',
    "  input: {",
    '    image_urls: ["https://example.com/input-image.png"],',
    '    prompt: "The camera slowly pushes in as the cat turns its head",',
    '    quality: "720p",',
    "    duration: 5,",
    "  },",
    "});",
    "",
    "console.log(v7ImageTask.data?.taskId);",
    "```",
    "",
    "It bills like text-to-video: 7.2 credits ($0.036) per second of output",
    "at 480p, 14.2 ($0.071) at 720p, 28.4 ($0.142) at 1080p and 53.4",
    "($0.267) at 2k; the input image and generated audio cost nothing extra.",
    "A recorded 3 s 480p request from a 768x1024 image, with no prompt,",
    "returned a 3 s 540x720 clip with audio in 46 s and billed 21.6 credits",
    "($0.108) at success. See KIE's",
    "[PixVerse V7 Image-to-Video](https://docs.kie.ai/market/pixverse/v7-image-to-video.md)",
    "page.",
    "",
    "## PixVerse V7 reference-to-video",
    "",
    '`pixverse-v7/reference-to-video` (KIE\'s "Video Fusion") builds a clip',
    "from references: up to 30 `image_references` for how subjects and scenes",
    "look, up to 5 `video_references` (30 s in total) for camera movement and",
    "motion, and up to 5 optional `audio_references` (30 s in total) for the",
    "rhythm. Send at least one image or video reference. Each reference is an",
    "object with its URL and an optional `ref_name`, unique across all three",
    "lists, which the required `prompt` (1-20,000 characters) calls as `@`",
    "plus the name followed by a space. `aspect_ratio` adds `auto` to the",
    "text-to-video ratios (default `16:9`), and `duration`, `quality` and",
    "`generate_audio_switch` take the text-to-video values and defaults.",
    "",
    "```typescript",
    "const v7FusionTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "pixverse-v7/reference-to-video",',
    "  input: {",
    '    prompt: "@hero walks through the market following the camera move of @move .",',
    "    image_references: [",
    '      { image_url: "https://example.com/hero.png", ref_name: "hero" },',
    "    ],",
    "    video_references: [",
    '      { video_url: "https://example.com/move.mp4", ref_name: "move" },',
    "    ],",
    '    quality: "720p",',
    "    duration: 5,",
    "  },",
    "});",
    "",
    "console.log(v7FusionTask.data?.taskId);",
    "```",
    "",
    "It bills per second at the text-to-video rates (7.2 credits, $0.036, at",
    "480p; 14.2, $0.071, at 720p; 28.4, $0.142, at 1080p; 53.4, $0.267, at",
    "2k), but the billed seconds are the output duration plus the total",
    "length of the reference videos, added together and rounded up once, up",
    "to 90 seconds. Reference images, reference audio and generated audio",
    "cost nothing. The request carries no clip lengths, so `@apicity/cost`",
    "prices a request with reference videos only when",
    "`costHints.inputDurationSeconds` declares their total. A recorded 3 s",
    "480p request from one reference image, with nothing else optional,",
    "returned a 3 s 854x480 clip with audio in 38 s and billed 21.6 credits",
    "($0.108) at success. See KIE's",
    "[PixVerse V7 Fusion / Reference-to-Video](https://docs.kie.ai/market/pixverse/v7-reference-to-video.md)",
    "page.",
    "",
    "## Nano Banana 3",
    "",
    "`nano-banana-3` covers text-to-image, image-to-image, video-referenced",
    "generation and mask editing: send only a `prompt` (1-20,000 characters),",
    "or add up to 14 reference image URLs in `image_input` (up to 10 object",
    "and 4 character images; JPEG, PNG or WEBP, 50 MB each), an optional",
    "http(s) `video_url` (public YouTube link or MP4/MOV/WebM file, up to",
    "100 MB and 10 minutes with duration metadata; combinable with",
    "`image_input`), or an optional http(s) PNG `mask_url` (up to 50 MB, same",
    "dimensions as the first `image_input` image; white = editable, black =",
    "keep; requires `image_input` with at most 13 images, `aspect_ratio`",
    '`"auto"`, `background` `"auto"`, and no `video_url`). `aspect_ratio`',
    'takes 14 ratios from `1:8` to `8:1` or `"auto"` (the default),',
    '`resolution` is `"1K"` (default), `"2K"`, `"4K"` or `"8K"`, `background`',
    'is `"auto"` (default), `"transparent"` or `"opaque"`, and `output_format`',
    'is `"auto"` (default: usually a JPEG, or a PNG when `background` is',
    '`"transparent"`), `"png"`, `"jpeg"`, `"jpg"` or `"webp"` (use `"png"` or',
    '`"webp"` to keep transparency). With a transparent or opaque background',
    "KIE accepts only PNG or JPEG references. Each task returns one image.",
    "",
    "```typescript",
    "const nanoBanana3Task = await kie.post.api.v1.jobs.createTask({",
    '  model: "nano-banana-3",',
    "  input: {",
    '    prompt: "A red apple on a white table",',
    '    aspect_ratio: "1:1",',
    '    resolution: "1K",',
    "  },",
    "});",
    "",
    "console.log(nanoBanana3Task.data?.taskId);",
    "```",
    "",
    "It bills each image by `resolution`: 4 credits ($0.02) at 1K, 6 ($0.03)",
    "at 2K, 9 ($0.045) at 4K and 18 ($0.09) at 8K, with no published",
    "surcharge for `video_url` or `mask_url`. A recorded 1K image billed",
    "4 credits at submission. See KIE's",
    "[Nano Banana 3](https://docs.kie.ai/market/google/nano-banana-3.md)",
    "page.",
    "",
    "## Nano Banana 3 layer decomposition",
    "",
    "`nano-banana-3-layer-decomposition` splits one image into PNG layers: an",
    "opaque background layer with the elements removed plus one transparent",
    "PNG per element, each at its position in the original. `image_url` takes",
    "exactly one public PNG or JPEG URL (up to 50 MB), the optional `prompt`",
    "(up to 2,000 characters) names the elements to separate (without it",
    'every visual element gets its own layer), `resolution` is `"1K"`',
    '(default), `"2K"`, `"4K"` or `"8K"` for each layer, `aspect_ratio` is',
    'one of 14 ratios or `"auto"` (default), `num_layers` is an integer 3-6',
    'or `"auto"` (default: the model decides), and `layer_prompts` takes 3-6',
    "non-blank strings (1-500 characters each; the first describes the",
    "background layer, then each element layer; when paired with `num_layers`,",
    '`num_layers` must be `"auto"` or equal to the item count).',
    "",
    "```typescript",
    "const layersTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "nano-banana-3-layer-decomposition",',
    "  input: {",
    '    image_url: "https://example.com/bakery-window.jpg",',
    '    prompt: "Put the baker and the shop sign on separate layers.",',
    '    resolution: "1K",',
    "  },",
    "});",
    "",
    "console.log(layersTask.data?.taskId);",
    "```",
    "",
    "It bills every returned image, the background included, by",
    "`resolution`: 4 credits ($0.02) at 1K, 6 ($0.03) at 2K, 9 ($0.045) at",
    "4K and 18 ($0.09) at 8K. KIE says a request usually returns 3 to 6",
    "images. Pass the returned count to `@apicity/cost` as",
    "`costHints.outputImages`; without it an integer `num_layers` or",
    "`layer_prompts` supplies the requested count (still warning that billing",
    "follows the layers actually returned), and otherwise the estimate assumes",
    "6 and warns. A recorded 1K split of a cat photo returned five images and",
    "billed 20 credits ($0.10) at success. See KIE's",
    "[Nano Banana 3 Layer Decomposition](https://docs.kie.ai/market/google/nano-banana-3-layer-decomposition.md)",
    "page.",
    "",
    "## Nano Banana 3 upscale",
    "",
    "`nano-banana-3-upscale` upscales one image and keeps its composition and",
    "aspect ratio; it takes no prompt. `image_url` takes exactly one public",
    "PNG or JPEG URL (up to 50 MB, each side 16 to 16,384 px, at most",
    "8192x8192 pixels in total, aspect ratio between 1:8 and 8:1),",
    '`resolution` is the target tier, `"2K"` (default), `"4K"` or `"8K"`',
    '(there is no `"1K"`), and `output_format` is `"auto"` (default, which',
    'returns a JPEG), `"jpeg"`, `"png"` or `"webp"`. `resultJson.resultUrls`',
    "holds one upscaled image.",
    "",
    "```typescript",
    "const upscaleTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "nano-banana-3-upscale",',
    "  input: {",
    '    image_url: "https://example.com/images/photo.jpg",',
    '    resolution: "4K",',
    '    output_format: "png",',
    "  },",
    "});",
    "",
    "console.log(upscaleTask.data?.taskId);",
    "```",
    "",
    "It bills one image by the target `resolution`: 6 credits ($0.03) at 2K,",
    "9 ($0.045) at 4K and 18 ($0.09) at 8K. A recorded 2K upscale of a",
    "768x1024 cat photo returned one 1536x2048 JPEG and billed 6 credits",
    "($0.03) at submission. See KIE's",
    "[Nano Banana 3 Upscale](https://docs.kie.ai/market/google/nano-banana-3-upscale.md)",
    "page.",
    "",
    "## Nano Banana 3 segment",
    "",
    "`nano-banana-3-segment` cuts out objects from one source image and",
    "returns one transparent PNG per item in `objects`, in the same order",
    "(or one image of the marked object when `marked_image_url` is sent",
    "alone). `image_url` takes one public http(s) PNG or JPEG URL (up to",
    "50 MB), and at least one of `objects` (1-6 non-blank descriptions of",
    "1-200 characters each) or `marked_image_url` (a same-size copy of",
    "`image_url` with a red box or circle marking the target; PNG or JPEG,",
    "up to 50 MB) is required; when both are set, `objects` describes the",
    'marked objects. `placement` is `"original"` (default: source aspect',
    "ratio, object at its original position, transparent surroundings) or",
    '`"centered"` (centered, tightly cropped, redrawn cleanly), `resolution`',
    'is `"1K"` (default), `"2K"`, `"4K"` or `"8K"`, and `prompt` takes up to',
    "500 characters of additional cutout instructions.",
    "",
    "```typescript",
    "const segmentTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "nano-banana-3-segment",',
    "  input: {",
    '    image_url: "https://example.com/images/photo.jpg",',
    '    objects: ["the mint green bicycle", "the glass greenhouse"],',
    '    placement: "original",',
    '    resolution: "1K",',
    "  },",
    "});",
    "",
    "console.log(segmentTask.data?.taskId);",
    "```",
    "",
    "It bills every returned image (one per object) by `resolution`: 4",
    "credits ($0.02) at 1K, 6 ($0.03) at 2K, 9 ($0.045) at 4K and 18 ($0.09)",
    "at 8K. `@apicity/cost` uses `objects.length` when `objects` is sent;",
    "with `marked_image_url` alone it assumes 1 image and warns (pass",
    "`costHints.outputImages` to override). A recorded 1K cutout of a cat",
    "photo returned one transparent PNG in 15 s and billed 4 credits ($0.02)",
    "at success. See KIE's",
    "[Nano Banana 3 Segment](https://docs.kie.ai/market/google/nano-banana-3-segment.md)",
    "page.",
    "",
    "## Suno V6 music",
    "",
    'Use `createTask` with `model: "ai-music-api/generate"` and set `input.model`',
    'to `"V6"`, `"V6_MINI"`, `"V6_WILD"`, `"V6_1"` or `"V6_1_WILD"`. Suno v6.1',
    "offers clearer sound, crisper vocals and closer adherence to detailed",
    "prompts. Suno v6.1-wild expands on `V6_WILD` with a wider range of sounds",
    "and more varied melodies. The legacy",
    "`post.api.v1.generate` call and its V4 to V5_5 models are unchanged, but",
    "KIE lists those versions as discontinued. `custom_mode`, `instrumental`",
    "and `input.model` are required, and the input is snake_case. In custom",
    "mode `title` (up to 80 characters) is required, along with at least one",
    "of `style` (up to 1,000 characters), `lyrics` (up to 5,000 characters) or",
    "`negative_tags`. The controls for `duration` (10-360 s),",
    "`vocal_gender`, `style_weight`, `weirdness_constraint`, `audio_weight`,",
    "`variety` and `max_mode` apply only there. With `custom_mode: false`,",
    "send a `prompt` (up to 3,000 characters), `style`, `lyrics` or reference",
    "URLs in `image_urls`, `video_urls`, `audio_urls` or `midi_urls`.",
    "`V6_WILD`, `V6_1` and `V6_1_WILD` accept one MIDI reference. KIE switches",
    "`V6` and `V6_MINI` to `V6_WILD` when you supply MIDI.",
    "",
    "```typescript",
    "const sunoTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "ai-music-api/generate",',
    "  input: {",
    "    custom_mode: true,",
    "    instrumental: true,",
    '    model: "V6_1",',
    '    title: "V6.1 Test",',
    '    style: "ambient piano",',
    "    duration: 10,",
    "  },",
    "});",
    "",
    "console.log(sunoTask.data?.taskId);",
    "```",
    "",
    "Each request costs 12 credits ($0.06) across versions and durations.",
    "Max Mode (`input.max_mode: true`, custom mode only) costs 24 credits",
    "($0.12). Poll `get.api.v1.jobs.recordInfo` for both tracks in `resultJson`.",
    "Duration is a target. The recorded v6.1 request above returned tracks",
    "of 10.56 s and 11.48 s. With the same target, `V6_1_WILD` returned",
    "9.92 s and 9.6 s. Each request cost 12 credits. See KIE's",
    "[Generate Music](https://docs.kie.ai/suno-api/generate-music.md) page.",
    "",
    "## Suno Speech",
    "",
    'Use `createTask` with `model: "ai-music-api/speech"` to generate spoken',
    "audio with tone, rhythm, emotion and optional background music. Unlike",
    "`ai-music-api/generate` (snake_case `custom_mode` and Max Mode), speech",
    "uses a required camelCase `customMode` boolean that switches between two",
    "disjoint input shapes:",
    "",
    "- **Simple (`customMode: false`)**: requires `prompt` (1–3,000 trimmed",
    "  characters; the model writes the script) and forbids `script`, `tone`,",
    "  `variety`, `vocalGender` and `backgroundMusic`.",
    "- **Advanced (`customMode: true`)**: requires `script` (1–5,000 trimmed",
    "  characters, multiline supported), forbids `prompt`, and accepts optional",
    "  `tone` (0–1,000 trimmed characters), `variety` (integer `0`–`4`),",
    '  `vocalGender` (`"f"` or `"m"`, case-insensitive) and `backgroundMusic`',
    "  (boolean).",
    "",
    'Both modes accept optional `input.model` (`"V6_MINI"` default, `"V6"`,',
    '`"V6_WILD"`, `"V6_1"` or `"V6_1_WILD"`). Strict validation refuses mode',
    "mixing and snake_case music fields (`custom_mode`, `max_mode`) before",
    "transport.",
    "",
    "```typescript",
    "const speechTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "ai-music-api/speech",',
    "  input: {",
    "    customMode: true,",
    '    script: "Hello.",',
    "  },",
    "});",
    "",
    "console.log(speechTask.data?.taskId);",
    "```",
    "",
    "Each request costs a flat 12 credits ($0.06) across both modes and all",
    "five versions (no Max Mode multiplier). Poll `get.api.v1.jobs.recordInfo`",
    "(allow at least 120 s; recent 7-day latency is P50 20 s / P90 43 s). The",
    "completed task returns the generated tracks in both `data.resultJson`",
    "(JSON-encoded `data[]`) and `data.response.data[]` (`audio_url`, `id`,",
    "`duration`, `stream_audio_url`). The recorded minimal advanced-mode call",
    '(`script: "Hello."`, default `V6_MINI`) completed in 20 s with two MP3',
    "tracks (14.4 s and 19.16 s) and billed 12 credits ($0.06). See KIE's",
    "[Generate Speech](https://docs.kie.ai/suno-api/generate-speech.md) page.",
    "",
    "## GPT Image 2.6 models",
    "",
    "KIE serves GPT Image 2.6 Sunburst and Flare through the shared",
    "`kie.post.api.v1.jobs.createTask` endpoint as",
    "`gpt-image-2-6/sunburst-text-to-image`,",
    "`gpt-image-2-6/sunburst-image-to-image`,",
    "`gpt-image-2-6/flare-text-to-image` and",
    "`gpt-image-2-6/flare-image-to-image`. KIE spells the 2.6 ids",
    "version-first, with a `/` before the tier (2.5 used",
    "`gpt-image-2-5-sunburst-text-to-image`). The Flare pages are the",
    "Sunburst pages under another name, so both tiers take the same fields",
    "and rules. `prompt` (1-32,000",
    "characters) is required, and image-to-image also requires 1-16",
    '`input_urls`. The defaults are `aspect_ratio` `"auto"`, `resolution`',
    '`"1K"`, `quality` `"medium"`, `complexity` `"high"`,',
    '`moderation` `"low"`, `background` `"auto"` and `output_format`',
    '`"png"`. The schemas enforce the pages\' format rules:',
    "`output_compression` (0-100) goes with jpeg or webp, the GIF fields",
    "(`frame_count`, `frame_duration_ms`, and `size` on text-to-image) with",
    'gif, and the `svg` object (`svg.model`, default `"gpt-5.6-luna"`) with',
    "svg. A transparent background needs png, webp or gif. Image-to-image",
    "takes an inpaint `mask_url` or a `markup` overlay, never both, and no",
    "mask with gif or svg output.",
    "",
    "If your image must show the word `kie`, use another provider. On",
    "2026-12-25, one `gpt-image-2-6/sunburst-text-to-image` render showed",
    "`AI API platform` in place of `kie` in both labels and code. The",
    "prompt echoed in `param` still contained `kie`. The cause is unknown.",
    "",
    "```typescript",
    "declare const reference: string;",
    "",
    "const textTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "gpt-image-2-6/sunburst-text-to-image",',
    "  input: {",
    '    prompt: "A red balloon.",',
    '    quality: "low",',
    '    complexity: "low",',
    '    aspect_ratio: "1:1",',
    '    output_format: "jpeg",',
    "  },",
    "});",
    "",
    "const editTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "gpt-image-2-6/sunburst-image-to-image",',
    "  input: {",
    '    prompt: "Add a small red scarf to the cat.",',
    "    input_urls: [reference],",
    '    quality: "low",',
    "  },",
    "});",
    "",
    "const flareTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "gpt-image-2-6/flare-image-to-image",',
    "  input: {",
    '    prompt: "Add a small red scarf to the cat.",',
    "    input_urls: [reference],",
    '    quality: "low",',
    "  },",
    "});",
    "",
    "console.log(",
    "  textTask.data?.taskId,",
    "  editTask.data?.taskId,",
    "  flareTask.data?.taskId",
    ");",
    "```",
    "",
    "The models bill tokens, not images, at the same rates for both tiers:",
    "per million tokens, 900 credits ($4.50) for text input, 1,440 ($7.20)",
    "for image input, including the reference images, 5,400 ($27.00) for",
    "image output, and cached input at a quarter of those rates. SVG output",
    "also bills the `svg.model` author's tokens. No request shows the",
    "generated image's tokens, so `@apicity/cost` prices them from the usage",
    "you declare. See KIE's Sunburst",
    "[text-to-image](https://docs.kie.ai/market/gpt/gpt-image-2-6-sunburst-text-to-image.md)",
    "and [image-to-image](https://docs.kie.ai/market/gpt/gpt-image-2-6-sunburst-image-to-image.md)",
    "pages and the Flare",
    "[text-to-image](https://docs.kie.ai/market/gpt/gpt-image-2-6-flare-text-to-image.md)",
    "and [image-to-image](https://docs.kie.ai/market/gpt/gpt-image-2-6-flare-image-to-image.md)",
    "pages.",
    "",
    "KIE also serves GPT Image 2.6 through an economy channel, at a flat 5",
    "credits ($0.025) per image, as `gpt-image-2-6/economy-text-to-image`.",
    "It renders 1K only, and its contract is narrower: eight `aspect_ratio`",
    "values (`auto`, `1:1`, `16:9`, `9:16`, `3:2`, `2:3`, `21:9`, `4:3`),",
    "`background`, and png or gif output, with no `quality`, `resolution` or",
    "`complexity`. `prompt` (1-20,000 characters) and `aspect_ratio` are",
    "required. KIE documents an `auto` default for `aspect_ratio`, but a task",
    "sent without the field fails upstream with failCode 500 (refunded), so",
    "the schema rejects it before the call. The other fields default as",
    'documented: `background` `"auto"`, `output_format` `"png"`, and the',
    'GIF-only `frame_count` and `frame_duration_ms` `"auto"`. KIE publishes',
    "no gif price, so `@apicity/cost` quotes png output only.",
    "`gpt-image-2-6/economy-image-to-image` takes the same fields without the",
    "GIF ones, png output only, and up to 16 optional `input_urls`, at the",
    "same 5 credits per image whatever the input count; `aspect_ratio` is",
    "required there too. See KIE's economy",
    "[text-to-image](https://docs.kie.ai/market/gpt/gpt-image-2-6-economy-text-to-image.md)",
    "and [image-to-image](https://docs.kie.ai/market/gpt/gpt-image-2-6-economy-image-to-image.md)",
    "pages.",
    "",
    "```typescript",
    "const economyTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "gpt-image-2-6/economy-text-to-image",',
    '  input: { prompt: "A red balloon.", aspect_ratio: "auto" },',
    "});",
    "",
    "const economyEdit = await kie.post.api.v1.jobs.createTask({",
    '  model: "gpt-image-2-6/economy-image-to-image",',
    "  input: {",
    '    prompt: "Add a small red scarf to the cat.",',
    "    input_urls: [reference],",
    '    aspect_ratio: "auto",',
    "  },",
    "});",
    "",
    "console.log(economyTask.data?.taskId, economyEdit.data?.taskId);",
    "```",
    "",
    "## Gemini Omni Flash 1.2",
    "",
    "KIE serves Gemini Omni Flash 1.2 through the shared",
    "`kie.post.api.v1.jobs.createTask` endpoint as",
    "`google/gemini-omni-flash-1-2`. One id covers four modes, chosen by the",
    "inputs: text with optional reference `image_urls` (up to 6) and",
    "`character_ids` (up to 2), a first frame, a first and last frame, and a",
    "video edit (`video_list`, one clip of at most 15 s). `prompt` (1-20,000",
    "characters) is required. `duration` is an integer from 3 to 15 seconds,",
    "3 to 10 with a first and last frame, and is required in every mode but",
    "the video edit, where it must not be sent: the output follows the input",
    'video. The defaults are `aspect_ratio` `"16:9"` and `resolution`',
    '`"720p"`, and `seeds` takes one integer from 10000 to 99999. The schema',
    "enforces the page's rules: no reference images, video or characters with",
    "a frame, `last_frame_url` only with `first_frame_url`, and at most 7",
    "quota slots, one per reference image and two for a video. This is not",
    "1.1's contract: 1.2 dropped `audio_ids`, takes `video_list` as plain URLs",
    "and `duration` as an integer, and renamed `seed` to `seeds`.",
    "",
    "```typescript",
    "declare const clip: string;",
    "",
    "const textTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "google/gemini-omni-flash-1-2",',
    "  input: {",
    '    prompt: "A red panda waves once, then holds still.",',
    "    duration: 3,",
    '    resolution: "360p",',
    "  },",
    "});",
    "",
    "const editTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "google/gemini-omni-flash-1-2",',
    "  input: {",
    '    prompt: "Restyle the clip as a watercolor.",',
    "    video_list: [clip],",
    "  },",
    "});",
    "",
    "console.log(textTask.data?.taskId, editTask.data?.taskId);",
    "```",
    "",
    "The model bills output seconds by resolution: 4 credits ($0.02) per",
    "second at 360p, 9 ($0.045) at 720p, 10 ($0.05) at 1080p and 22 ($0.11)",
    "at 4k. A video edit bills the input video's length, so pass that length",
    "to `@apicity/cost` as `costHints.durationSeconds`. See KIE's",
    "[Gemini Omni 1.2 Flash](https://docs.kie.ai/market/google/gemini-omni-flash-1-2.md)",
    "page.",
    "",
    "## Gemini Omni Flash 1.2 Extend",
    "",
    "`google/gemini-omni-flash-1-2-extend` adds 3-10 seconds (`duration`) to",
    "the end of a completed `google/gemini-omni-flash-1-2` task or extend task,",
    "named by `task_id`, with a `prompt` (1-20000 characters) for what happens",
    "next and up to 3 reference `image_urls`. The source video must be 360p or",
    "720p and at most 15 s long; the output keeps its resolution, and the new",
    "task id can be extended again while the result stays within 15 s.",
    "",
    "```typescript",
    "declare const omniSourceTaskId: string;",
    "",
    "const extendTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "google/gemini-omni-flash-1-2-extend",',
    "  input: {",
    "    task_id: omniSourceTaskId,",
    '    prompt: "The red panda turns and walks out of frame.",',
    "    duration: 3,",
    "  },",
    "});",
    "",
    "console.log(extendTask.data?.taskId);",
    "```",
    "",
    "Only the added seconds bill, at the source's resolution: 4 credits ($0.02)",
    "per second at 360p and 9 ($0.045) at 720p. The request does not carry that",
    "resolution, so pass it to `@apicity/cost` as `costHints.inputResolution`",
    '(`"360p"` or `"720p"`). A recorded 3 s extend of a 360p source billed 12',
    "credits.",
    "",
    "## Seedream 5.5 models",
    "",
    "KIE serves Seedream 5.5 through the shared",
    "`kie.post.api.v1.jobs.createTask` endpoint as",
    "`seedream/5-5-text-to-image`, `seedream/5-5-image-to-image` and",
    "`seedream/5-5-layer-decomposition`. KIE spells the 5.5 ids with a dash",
    "(`seedream/5-5-...`), where 4.5 used a dot (`seedream/4.5-edit`); the",
    "Seedream model alias reads both. The text and image models require",
    "`prompt` (5-5,000 characters). Text-to-image also requires",
    '`aspect_ratio`, one of eight ratios with no `"auto"`. Image-to-image',
    'requires 1-10 `image_urls` and defaults `aspect_ratio` to `"auto"`. Both',
    'default `size` to `"2K"`, `output_format` to `"png"`, `background` to',
    '`"auto"` and `nsfw_checker` to `false`, and a transparent background',
    "needs png output.",
    "",
    "```typescript",
    "declare const reference: string;",
    "",
    "const generated = await kie.post.api.v1.jobs.createTask({",
    '  model: "seedream/5-5-text-to-image",',
    "  input: {",
    '    prompt: "A red balloon floating over a quiet street.",',
    '    aspect_ratio: "1:1",',
    '    size: "1K",',
    "  },",
    "});",
    "",
    "const edited = await kie.post.api.v1.jobs.createTask({",
    '  model: "seedream/5-5-image-to-image",',
    "  input: {",
    '    prompt: "Add a small red scarf to the cat.",',
    "    image_urls: [reference],",
    '    size: "1K",',
    "  },",
    "});",
    "",
    "console.log(generated.data?.taskId, edited.data?.taskId);",
    "```",
    "",
    "Each output image costs 3.6 credits ($0.018) at 1K or 1.5K, 6.3 credits",
    "($0.0315) at 2K, or 14.2 credits ($0.071) at 3K. Image-to-image adds",
    "1.44 credits ($0.0072) per input image. For a 3K edit, supply a fixed",
    "`aspect_ratio` such as `1:1`.",
    "",
    "Layer decomposition splits one `image_url` into a base image plus",
    "separated layers. `prompt` (up to 2,000 characters, with optional",
    "`<bbox>x1 y1 x2 y2</bbox>` positions) is optional. `size` defaults to",
    '`"auto"`, which keeps the input size within 1K-2K. `output_format` sets',
    "only the base image, since layers are always transparent PNG.",
    "`max_images` (2-100, default 30) caps the returned images, the base",
    "included.",
    "",
    "```typescript",
    "declare const source: string;",
    "",
    "const layers = await kie.post.api.v1.jobs.createTask({",
    '  model: "seedream/5-5-layer-decomposition",',
    "  input: {",
    "    image_url: source,",
    '    size: "1K",',
    "    max_images: 2,",
    "  },",
    "});",
    "",
    "console.log(layers.data?.taskId);",
    "```",
    "",
    "It bills every returned image at the `size` rate, with `auto` at the 2K",
    "rate, plus 1.44 credits for the input image. A 1K job that returned two",
    "images cost 8.64 credits. `@apicity/cost` reads the returned count from",
    "`costHints.outputImages`. Without it, the estimate assumes `max_images`",
    "and warns that the figure is an upper bound. See KIE's",
    "[text-to-image](https://docs.kie.ai/market/seedream/5-5-text-to-image.md),",
    "[image-to-image](https://docs.kie.ai/market/seedream/5-5-image-to-image.md)",
    "and",
    "[layer decomposition](https://docs.kie.ai/market/seedream/5-5-layer-decomposition.md)",
    "pages.",
    "",
    "## MiniMax H3 Image",
    "",
    "KIE serves MiniMax H3 Image through the shared",
    "`kie.post.api.v1.jobs.createTask` endpoint as `minimax-h3/text-to-image`.",
    "`prompt` (1-5,000 characters, Chinese or English) is required, and each",
    "task returns one image. Size it with a tier and a ratio: `resolution`",
    '(`"1K"`, `"2K"` or `"4K"`, about 1, 4 or 16 MP; default `"2K"`) and one',
    'of eleven `aspect_ratio` values (default `"auto"`, which lets the prompt',
    "rewriter choose). Or give a custom `width` and `height`: 1-8,192 pixels",
    "each, 655,360-20,000,000 in total, between 1:3 and 3:1. The schema",
    "rejects a custom size sent with `resolution` or `aspect_ratio`, as KIE",
    "does, and a lone `width` or `height`. `expand_prompt` (default `true`)",
    "rewrites the prompt into a detailed English description, and `seed`",
    "(0-2,147,483,647) reproduces a result only with `expand_prompt: false`.",
    '`output_format` is `"png"` (default) or `"jpeg"`. The result returns the',
    "seed it used beside the image URL (`MiniMaxH3ImageTaskResultJsonSchema`).",
    "",
    "```typescript",
    "const tiered = await kie.post.api.v1.jobs.createTask({",
    '  model: "minimax-h3/text-to-image",',
    "  input: {",
    '    prompt: "A red balloon.",',
    '    aspect_ratio: "1:1",',
    '    resolution: "1K",',
    '    output_format: "jpeg",',
    "  },",
    "});",
    "",
    "const custom = await kie.post.api.v1.jobs.createTask({",
    '  model: "minimax-h3/text-to-image",',
    '  input: { prompt: "A red balloon.", width: 1920, height: 1080 },',
    "});",
    "",
    "console.log(tiered.data?.taskId, custom.data?.taskId);",
    "```",
    "",
    "Each image bills by its total pixels: 1.8 credits ($0.009) up to 4.5 MP,",
    "which covers 1K and 2K, and 5.5 ($0.0275) up to 20 MP (4K). A custom size",
    "takes its tier from its pixels: up to 1.2 MP as 1K, up to 4.5 MP as 2K,",
    "and larger as 4K, so 1920 x 1080 costs 1.8 credits.",
    "",
    "`minimax-h3/image-edit` takes the same fields plus 1-16 reference",
    "`image_urls` (public http(s) URLs, each at most 20 MB and 64 MP), which the",
    "prompt names `<Picture 1>`, `<Picture 2>` and so on, in order. Its",
    '`aspect_ratio` `"auto"` follows the first reference image.',
    "",
    "```typescript",
    "declare const reference: string;",
    "",
    "const edited = await kie.post.api.v1.jobs.createTask({",
    '  model: "minimax-h3/image-edit",',
    "  input: {",
    '    prompt: "Add a small red scarf to the cat in <Picture 1>.",',
    "    image_urls: [reference],",
    '    resolution: "1K",',
    "  },",
    "});",
    "",
    "console.log(edited.data?.taskId);",
    "```",
    "",
    "Every reference image adds 0.5 credits ($0.0025), the first included, so a",
    "1K edit of one image costs 2.3 credits. See KIE's",
    "[text-to-image](https://docs.kie.ai/market/minimax-h3/text-to-image.md)",
    "and [image edit](https://docs.kie.ai/market/minimax-h3/image-edit.md)",
    "pages.",
    "",
    "## KIE Image Upscale",
    "",
    "KIE's own upscaler is `kie/image-upscale` on the shared",
    "`kie.post.api.v1.jobs.createTask` endpoint. It takes one public http(s)",
    "`image_url` (JPG, PNG, WEBP, or GIF, of which only the first frame is used;",
    'at most 20 MB) and an `upscale_factor` of `"1"`, `"2"`, `"4"` or `"8"`',
    '(default `"2"`) that multiplies the width and the height; `"1"` enhances',
    "the image at its own size. The output must stay within 67,108,864 pixels",
    "and 16,384 px per side: KIE checks the input's width x height x factor",
    "squared at submission and answers 422, with no task and no charge, when",
    "it is over. JPG and WEBP keep their format, and anything else comes back",
    "as PNG.",
    "",
    "```typescript",
    "declare const photo: string;",
    "",
    "const upscaled = await kie.post.api.v1.jobs.createTask({",
    '  model: "kie/image-upscale",',
    '  input: { image_url: photo, upscale_factor: "2" },',
    "});",
    "",
    "console.log(upscaled.data?.taskId);",
    "```",
    "",
    "Each task bills one tier by its total output pixels: 1.5 credits ($0.0075)",
    "up to 4.19 MP (2K), 4 ($0.02) up to 16.78 MP (4K) and 12 ($0.06) up to",
    "67.11 MP (8K), so a 768 x 1024 photo at the default factor (1536 x 2048",
    "out) costs 1.5 credits. The request does not carry the input's size, so",
    "pass it to `@apicity/cost` as `costHints.inputWidth` and",
    "`costHints.inputHeight`; without them the estimate quotes the 8K tier as",
    "an upper bound and warns. See KIE's",
    "[Image Upscale](https://docs.kie.ai/market/kie/image-upscale.md) page.",
    "",
    "## KIE Video Upscale",
    "",
    "KIE's video upscaler is `video/upscale` on the same endpoint. It takes one",
    "public http(s) `video_url` (MP4, MOV or MKV, at most 50 MB and 60 s; KIE",
    "checks both after download, so an over-limit video fails the task rather",
    'than the submit) and a `resolution` output box of `"1080P"`, `"2K"` or',
    '`"4K"` (uppercase, exactly as written; default `"2K"`): 1920 x 1080,',
    "2560 x 1440 or 3840 x 2160, rotated for portrait. The source is fitted",
    "inside the box with its aspect ratio kept and nothing cropped, so a 720 x",
    "960 clip at 1080P comes back 1080 x 1440. A larger source is scaled down",
    "and enhanced. The output keeps the frame rate, frame count and audio.",
    "",
    "```typescript",
    "declare const clip: string;",
    "",
    "const video = await kie.post.api.v1.jobs.createTask({",
    '  model: "video/upscale",',
    '  input: { video_url: clip, resolution: "1080P" },',
    "});",
    "",
    "console.log(video.data?.taskId);",
    "```",
    "",
    "Each second of input video bills at the box's rate: 1.5 credits",
    "($0.0075) at 1080P, 3 ($0.015) at 2K and 6 ($0.03) at 4K, so a 3 s clip",
    "at 1080P costs 4.5 credits. The request has no duration, so pass the",
    "clip's length to `@apicity/cost` as `costHints.durationSeconds`. See",
    "KIE's [Video Upscale](https://docs.kie.ai/market/kie/video-upscale.md)",
    "page.",
    "",
    "## Grok Imagine Upscale",
    "",
    "`grok-imagine/upscale` upscales a finished `grok-imagine/text-to-video`",
    "or `grok-imagine/image-to-video` task, named by its `task_id`, to the",
    '`resolution` target `"720p"` (the default) or `"1080p"`.',
    "",
    "```typescript",
    "declare const grokVideoTaskId: string;",
    "",
    "const grokUpscale = await kie.post.api.v1.jobs.createTask({",
    '  model: "grok-imagine/upscale",',
    '  input: { task_id: grokVideoTaskId, resolution: "1080p" },',
    "});",
    "",
    "console.log(grokUpscale.data?.taskId);",
    "```",
    "",
    "Each upscale bills one flat fee for its source-to-target pair: 10",
    "credits ($0.05) for 480p to 720p, 30 ($0.15) for 480p to 1080p and 20",
    "($0.10) for 720p to 1080p. KIE publishes no 720p-to-720p tier. The",
    "request names the source task, not its resolution, so pass that",
    'resolution to `@apicity/cost` as `costHints.inputResolution` (`"480p"`',
    'or `"720p"`); without it the estimate fails closed. See KIE\'s',
    "[Grok Imagine Upscale](https://docs.kie.ai/market/grok-imagine/upscale.md)",
    "page.",
    "",
    "## Seedance 2.5 audio",
    "",
    "The exported schema defaults `bytedance/seedance-2-5` `generate_audio` to",
    "`false`, which every recorded run sent. KIE's own default is `true`, and",
    "createTask sends the request as written, so send `generate_audio: false`",
    "for a silent clip. The price does not depend on it.",
    "",
    "## Seedance 2.5 draft rendering",
    "",
    "Create a `bytedance/seedance-2-5` task with `input.draft: true` and",
    '`input.resolution: "480p"`, then poll `get.api.v1.jobs.recordInfo` until it',
    "succeeds. Its task ID is valid for seven days. Submit a",
    "`bytedance/seedance-2-5-draft` task with",
    '`input: { draft_task_id: "<source-task-id>", resolution: "1080p" }`',
    "to render it. Optional fields are `output_format` (`mp4` or `mov`),",
    "`return_last_frame`, and `nsfw_checker`. Poll the render task for its video.",
    "",
    "The render inherits source duration and video-input billing mode; the precursor",
    "is charged separately. Cost estimates require `costHints.durationSeconds` and",
    "`costHints.inputDurationSeconds` (explicitly `0` for a source without video).",
    "These hints stay off the wire. See the",
    "[upstream draft documentation](https://docs.kie.ai/market/bytedance/seedance-2-5-draft).",
    "",
    "## Seedance 2.5 4K",
    "",
    '`bytedance/seedance-2-5` takes `resolution: "4k"`: 3840x2160 at 16:9,',
    "encoded as H.265 (HEVC) 10-bit, so the player or pipeline must decode",
    "HEVC. It bills 251 credits ($1.255) per second without video input and",
    "155 ($0.775) with it, on the input and output seconds together. Draft",
    "mode stays 480p and the draft render stays 1080p. Seedance 2.5 also takes",
    "`omni_reference_task_type` under the rules described for Flash below. See",
    "KIE's [Seedance 2.5](https://docs.kie.ai/market/bytedance/seedance-2-5.md)",
    "page.",
    "",
    "## Seedance 2.5 Flash",
    "",
    "`bytedance/seedance-2-5-flash` takes the Seedance 2.5 fields at lower",
    "limits: a 20480-character prompt, up to 10 reference images, 5 videos and",
    "5 audio clips, `480p` or `720p` only, and no draft mode. A text-to-video",
    "request needs a `prompt`. `omni_reference_task_type` (`auto`, `reference`,",
    "`edit` or `extend`) applies only with reference materials: `edit` and",
    "`extend` need `reference_video_urls` and the `adaptive` aspect ratio, and",
    "`edit` also needs `duration: -1`.",
    "",
    "```typescript",
    "const flash = await kie.post.api.v1.jobs.createTask({",
    '  model: "bytedance/seedance-2-5-flash",',
    "  input: {",
    '    prompt: "A red kite drifts across a clear blue sky",',
    '    resolution: "480p",',
    "    duration: 4,",
    "    generate_audio: false,",
    "  },",
    "});",
    "",
    "console.log(flash.data?.taskId);",
    "```",
    "",
    "It bills per second by resolution and video input: 18.5 credits",
    "($0.0925) at 480p and 41 ($0.205) at 720p without video input, and 11.5",
    "($0.0575) and 25.5 ($0.1275) with it, on the input and output seconds",
    "together. `duration` has no default: omitted, or `-1`, the model picks the",
    "length and KIE bills what it generates, so pass the expected length to",
    "`@apicity/cost` as `costHints.durationSeconds`. A recorded 4 s clip at",
    "480p billed 74 credits ($0.37). See KIE's",
    "[Seedance 2.5 Flash](https://docs.kie.ai/market/bytedance/seedance-2-5-flash.md)",
    "page.",
    "",
    "## Seedance 2.6",
    "",
    "`bytedance/seedance-2-6` takes the Seedance 2.5 fields at `720p`, `1080p`",
    "or `4k`, with a 20480-character prompt and no draft mode. One model id",
    "covers text-to-video (`prompt`), image-to-video (`first_frame_url`, with an",
    "optional `last_frame_url`) and reference-to-video (up to 30 images, 10",
    "videos and 10 audio clips); frames and references cannot be combined.",
    "`omni_reference_task_type` follows the rules described for 2.5 Flash above,",
    'so `"edit"` and `"extend"` give video-to-video on `reference_video_urls`.',
    "",
    "```typescript",
    "declare const firstFrame: string;",
    "",
    "const seedance26 = await kie.post.api.v1.jobs.createTask({",
    '  model: "bytedance/seedance-2-6",',
    "  input: {",
    '    prompt: "The cat blinks slowly and turns its head toward the camera.",',
    "    first_frame_url: firstFrame,",
    '    resolution: "720p",',
    "    duration: 4,",
    "    generate_audio: false,",
    "  },",
    "});",
    "",
    "console.log(seedance26.data?.taskId);",
    "```",
    "",
    "It bills per second by resolution and video input: 66.5 credits ($0.3325)",
    "at 720p, 167.5 ($0.8375) at 1080p and 267 ($1.335) at 4k without video",
    "input, and 40.5 ($0.2025), 100.5 ($0.5025) and 165.5 ($0.8275) with it, on",
    "the input and output seconds together. An omitted `duration` is 5 s; with",
    "`-1`, pass the expected length to `@apicity/cost` as",
    "`costHints.durationSeconds`. The recorded call above on a 3:4 photo rendered",
    "a 4.04 s 834x1112 clip in 235 s and billed 266 credits ($1.33). See KIE's",
    "[Seedance 2.6](https://docs.kie.ai/market/bytedance/seedance-2-6.md) page.",
    "",
    "## Seedance 2.6 Flash",
    "",
    "`bytedance/seedance-2-6-flash` takes the Seedance 2.6 request above, under",
    "the same rules, at `720p` or `1080p` with up to 10 reference images, 5",
    "videos and 5 audio clips. Under KIE's 20% limited-time promotion (until",
    "2027-01-31 24:00 UTC+8 / `2027-01-31T16:00:00Z`), it bills 22 credits",
    "($0.11) per second at 720p and 45.2 ($0.226) at 1080p without video input,",
    "and 13.2 ($0.066) and 27.2 ($0.136) with it, on the input and output",
    "seconds together (regular rates afterwards: 27.5 / 56.5 and 16.5 / 34",
    "credits/s). The Seedance 2.6 call above, recorded on Flash on 2026-12-23",
    "before the promotion, billed 110 credits ($0.55) for a 4.04 s 834x1112",
    "clip; that task took 663 s, so poll with a long timeout. See KIE's",
    "[Seedance 2.6 Flash](https://docs.kie.ai/market/bytedance/seedance-2-6-flash.md)",
    "page.",
    "",
    "## Seedance 2 Mini createTask flow",
    "",
    "Seedance 2 Mini also uses the shared KIE jobs endpoints. Submit",
    '`model: "bytedance/seedance-2-mini"` to',
    "`kie.post.api.v1.jobs.createTask`, then poll",
    "`kie.get.api.v1.jobs.recordInfo(taskId)` or pass `callBackUrl` for",
    "completion notifications.",
    "",
    "```typescript",
    "const miniTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "bytedance/seedance-2-mini",',
    "  input: {",
    '    prompt: "A compact launch video with crisp product details.",',
    '    reference_image_urls: ["https://example.com/product.png"],',
    '    reference_video_urls: ["https://example.com/source.mp4"],',
    '    reference_audio_urls: ["https://example.com/voice.wav"],',
    "    generate_audio: false,",
    '    resolution: "720p",',
    '    aspect_ratio: "16:9",',
    "    duration: 15,",
    "    web_search: false,",
    "    nsfw_checker: true,",
    "  },",
    '  callBackUrl: "https://example.com/api/kie-callback",',
    "});",
    "",
    "const miniInfo = await kie.get.api.v1.jobs.recordInfo(",
    "  miniTask.data!.taskId",
    ");",
    "const miniResult = miniInfo.data?.resultJson",
    "  ? JSON.parse(miniInfo.data.resultJson)",
    "  : null;",
    "console.log(miniInfo.data?.state, miniResult?.resultUrls);",
    "```",
    "",
    "The example explicitly sets `duration: 15` as an upper-bound override.",
    "When `duration` is omitted, the exported schema applies its 5-second",
    "default.",
    "",
    "`prompt` is optional and capped at 20000 characters. Media references",
    "default to empty arrays when using the exported Zod schema. `duration`",
    "is an integer from 4 to 15 seconds, `resolution` is `480p` or `720p`,",
    "and `aspect_ratio` is one of `16:9`, `4:3`, `1:1`, `3:4`, `9:16`,",
    "`21:9`, or `adaptive`. The schema defaults are `generate_audio: true`,",
    '`resolution: "720p"`, `aspect_ratio: "16:9"`, `duration: 5`,',
    "`web_search: false`, and `nsfw_checker: true`.",
    "",
    "For image-to-video, pass `first_frame_url`, or `first_frame_url` and",
    "`last_frame_url` (an image URL or `asset://{assetId}`) instead of",
    "references: the docs make first frame, first and last frames, and",
    "multimodal reference mutually exclusive, so a frame with any non-empty",
    "`reference_*_urls` is refused. A frame is an image, so it bills in the",
    "no-video column.",
    "",
    "## LTX 2.5 Fast text-to-video",
    "",
    "`ltx/2-5-fast-text-to-video` (Lightricks) makes video with native audio",
    "from a 1-5000 character `prompt`: text in quotes is spoken as dialogue, and",
    "`Shot 1 / Shot 2` writes several shots. `resolution` is `720p`, `1080p`",
    "(default) or `1440p`; `fps` is 24 (default), 25, 48 or 50; `duration` is",
    "6-20 seconds in steps of 2 (default 10), and only 6, 8 or 10 at `1440p` or",
    "at 48 or 50 fps, which the schema refuses otherwise. `aspect_ratio` is",
    "`16:9` (default), `9:16`, `1:1`, `3:2` or `2:3`, and `seed` is optional.",
    "",
    "```typescript",
    "const ltx = await kie.post.api.v1.jobs.createTask({",
    '  model: "ltx/2-5-fast-text-to-video",',
    "  input: {",
    '    prompt: "A paper lantern drifts over a calm lake at dusk",',
    '    resolution: "720p",',
    "    duration: 6,",
    "  },",
    "});",
    "",
    "console.log(ltx.data?.taskId);",
    "```",
    "",
    "It bills each second of video by resolution: 10.8 credits ($0.054) at",
    "720p, 15.6 ($0.078) at 1080p and 22.8 ($0.114) at 1440p. The frame rate",
    "does not change the price. A recorded 6 s clip at 720p billed 64.8 credits",
    "($0.324). See KIE's",
    "[LTX 2.5 Fast Text-to-Video](https://docs.kie.ai/market/ltx/2-5-fast-text-to-video.md)",
    "page.",
    "",
    "## LTX 2.5 Fast image-to-video",
    "",
    "`ltx/2-5-fast-image-to-video` animates `image_url` (a public JPG, PNG or",
    "WEBP URL up to 10 MB) as the first frame, with native audio, from a",
    "1-5000 character `prompt`. The image sets the aspect ratio: the short side",
    "equals `resolution` and ratios beyond 3:1 are capped at 3:1, so there is no",
    "`aspect_ratio` field. `resolution`, `fps`, `duration` and `seed` work as on",
    "the text-to-video model, including the 6, 8 or 10 second limit at `1440p`",
    "or at 48 or 50 fps.",
    "",
    "```typescript",
    "const animated = await kie.post.api.v1.jobs.createTask({",
    '  model: "ltx/2-5-fast-image-to-video",',
    "  input: {",
    '    image_url: "https://example.com/cat.jpg",',
    '    prompt: "The cat slowly turns its head toward the camera",',
    '    resolution: "720p",',
    "    duration: 6,",
    "  },",
    "});",
    "",
    "console.log(animated.data?.taskId);",
    "```",
    "",
    "It bills the Fast rates per second of video: 10.8 credits ($0.054) at",
    "720p, 15.6 ($0.078) at 1080p and 22.8 ($0.114) at 1440p; the image adds",
    "nothing. A recorded 6 s clip at 720p from a 768x1024 photo came back",
    "720x960 and billed 64.8 credits ($0.324). See KIE's",
    "[LTX 2.5 Fast Image-to-Video](https://docs.kie.ai/market/ltx/2-5-fast-image-to-video.md)",
    "page.",
    "",
    "## LTX 2.5 Fast audio-to-video",
    "",
    "`ltx/2-5-fast-audio-to-video` makes a talking, singing or music video that",
    "follows `audio_url` (MP3, WAV, M4A, AAC, OGG or FLAC, at least 2 seconds,",
    "up to 50 MB), which becomes the soundtrack. `image_url` is an optional",
    "first frame: with it the output keeps the image's aspect ratio, without it",
    "the output is 16:9. `duration` is optional: 2-20 seconds (decimals allowed)",
    "cut from the start of the audio, at most 10 at `1440p` or at 48 or 50 fps;",
    "omitted, the video matches the audio, cut to that limit. The audio must not",
    "be shorter than `duration`. `prompt`, `resolution`, `fps` and `seed` work",
    "as on the text-to-video model.",
    "",
    "```typescript",
    "const talking = await kie.post.api.v1.jobs.createTask({",
    '  model: "ltx/2-5-fast-audio-to-video",',
    "  input: {",
    '    audio_url: "https://example.com/voice.mp3",',
    '    prompt: "A radio host speaks into a studio microphone",',
    '    resolution: "720p",',
    "    duration: 2,",
    "  },",
    "});",
    "",
    "console.log(talking.data?.taskId);",
    "```",
    "",
    "It bills the Fast rates on the actual video length, to 0.01 s: 10.8",
    "credits ($0.054) per second at 720p, 15.6 ($0.078) at 1080p and 22.8",
    "($0.114) at 1440p. Without `duration` the request does not carry the",
    "length, so pass the audio's length to `@apicity/cost` as",
    "`costHints.durationSeconds`. A recorded 2 s clip at 720p billed 21.6",
    "credits ($0.108), charged at success. See KIE's",
    "[LTX 2.5 Fast Audio-to-Video](https://docs.kie.ai/market/ltx/2-5-fast-audio-to-video.md)",
    "page.",
    "",
    "## LTX 2.5 Pro text-to-video",
    "",
    "`ltx/2-5-pro-text-to-video` is the Pro tier of LTX 2.5 text-to-video, with",
    "finer faces, textures and on-screen text than Fast. It takes the Fast",
    "model's `prompt`, `fps`, `aspect_ratio` and `seed`, but `resolution` is only",
    "`720p` or `1080p` (default) and `duration` is 6, 8 or 10 seconds (default",
    "10) at any frame rate.",
    "",
    "```typescript",
    "const pro = await kie.post.api.v1.jobs.createTask({",
    '  model: "ltx/2-5-pro-text-to-video",',
    "  input: {",
    '    prompt: "A paper lantern drifts over a calm lake at dusk",',
    '    resolution: "720p",',
    "    duration: 6,",
    "  },",
    "});",
    "",
    "console.log(pro.data?.taskId);",
    "```",
    "",
    "It bills each second of video by resolution: 14.4 credits ($0.072) at",
    "720p and 20.4 ($0.102) at 1080p; the frame rate does not change the price.",
    "A recorded 6 s clip at 720p billed 86.4 credits ($0.432). See KIE's",
    "[LTX 2.5 Pro Text-to-Video](https://docs.kie.ai/market/ltx/2-5-pro-text-to-video.md)",
    "page.",
    "",
    "## LTX 2.5 Pro image-to-video",
    "",
    "`ltx/2-5-pro-image-to-video` animates `image_url` (a public JPG, PNG or",
    "WEBP URL up to 10 MB) as the first frame at the Pro tier. The image sets",
    "the aspect ratio, so there is no `aspect_ratio` field. `resolution` is",
    "`720p` or `1080p` (default), `duration` is 6, 8 or 10 seconds (default 10)",
    "at any frame rate, and `prompt`, `fps` and `seed` work as on the other LTX",
    "2.5 models.",
    "",
    "```typescript",
    "const proAnimated = await kie.post.api.v1.jobs.createTask({",
    '  model: "ltx/2-5-pro-image-to-video",',
    "  input: {",
    '    image_url: "https://example.com/cat.jpg",',
    '    prompt: "The cat slowly turns its head toward the camera",',
    '    resolution: "720p",',
    "    duration: 6,",
    "  },",
    "});",
    "",
    "console.log(proAnimated.data?.taskId);",
    "```",
    "",
    "It bills the Pro rates per second of video: 14.4 credits ($0.072) at 720p",
    "and 20.4 ($0.102) at 1080p; the image adds nothing. A recorded 6 s clip at",
    "720p from a 768x1024 photo came back 720x960 and billed 86.4 credits",
    "($0.432). See KIE's",
    "[LTX 2.5 Pro Image-to-Video](https://docs.kie.ai/market/ltx/2-5-pro-image-to-video.md)",
    "page.",
    "",
    "## HappyWan video",
    "",
    "`happywan/video` and `happywan/video-prime` share the base inputs and",
    "modes. One request does text-to-video (`prompt`), first and last frames",
    "(`first_frame_url`, `last_frame_url`), multi-reference video",
    "(`reference_image_urls`, `reference_video_urls`, `reference_audio_urls`,",
    "called Image1, Video1, Audio1 in the prompt), and editing or extending a",
    "video (`reference_task_type` `edit` or `extend` with `reference_video_urls`",
    "and `aspect_ratio` `adaptive`; `edit` keeps `duration` at -1). The frame",
    "inputs cannot be combined with the reference lists. `duration` is 2-45",
    "seconds or -1 (default), which lets the model pick the length. Both accept",
    "`resolution` `480P`, `720P` or `1080P` (default); `happywan/video-prime`",
    'also adds `4K` (10-bit H.265/HEVC, `output_format: "mp4"` only),',
    "`dynamic_range` (`sdr` default, or `hdr` at `4K` only), and `aspect_ratio`",
    "`UHD` (16:9, 3840x2160) and `DCI` (17:9, 4096x2160) at `4K` only and not",
    "with `first_frame_url` or `last_frame_url`.",
    "",
    "```typescript",
    "const happyWan = await kie.post.api.v1.jobs.createTask({",
    '  model: "happywan/video",',
    "  input: {",
    '    prompt: "A red paper kite rises over a green hill on a windy morning",',
    '    resolution: "480P",',
    '    aspect_ratio: "16:9",',
    "    duration: 2,",
    "  },",
    "});",
    "",
    "const happyWanPrime4k = await kie.post.api.v1.jobs.createTask({",
    '  model: "happywan/video-prime",',
    "  input: {",
    '    prompt: "A small sailboat glides across a calm bay at sunrise",',
    '    resolution: "4K",',
    '    dynamic_range: "hdr",',
    '    aspect_ratio: "UHD",',
    "    duration: 2,",
    '    output_format: "mp4",',
    "  },",
    "});",
    "",
    "const happyWanExtend = await kie.post.api.v1.jobs.createTask({",
    '  model: "happywan/video-prime",',
    "  input: {",
    '    prompt: "Continue Video1: the kite climbs into the clouds",',
    '    reference_video_urls: ["https://example.com/kite.mp4"],',
    '    reference_task_type: "extend",',
    '    resolution: "720P",',
    "    duration: 5,",
    "  },",
    "});",
    "",
    "console.log(",
    "  happyWan.data?.taskId,",
    "  happyWanPrime4k.data?.taskId,",
    "  happyWanExtend.data?.taskId",
    ");",
    "```",
    "",
    "Both bill per second of video by resolution, including the seconds of the",
    "`reference_video_urls` clips. HappyWan Video bills 10 / 20 / 40 credits",
    "($0.05 / $0.10 / $0.20) per second at 480P / 720P / 1080P, input seconds at",
    "the same rate. Prime bills output video at 13.6 / 28 / 56 / 102 / 118",
    "credits ($0.068 / $0.14 / $0.28 / $0.51 / $0.59) per second at 480P / 720P",
    "/ 1080P / 4K / 4K HDR, and input video at 8.16 / 16.8 / 33.6 / 62 / 62",
    "credits ($0.0408 / $0.084 / $0.168 / $0.31 / $0.31) per second. With",
    "`duration: -1` the length the model picks is billed, so `@apicity/cost`",
    "needs `costHints.durationSeconds` for it, and",
    "`costHints.inputDurationSeconds` for reference clips. Recorded 2 s clips",
    "billed 20 credits ($0.10) on HappyWan Video at 480P, 27.2 credits ($0.136)",
    "on Prime at 480P, and 204 credits ($1.02) on Prime at 4K SDR. See KIE's",
    "[HappyWan Video](https://docs.kie.ai/market/happywan/video.md) and",
    "[HappyWan Video Prime](https://docs.kie.ai/market/happywan/video-prime.md)",
    "pages.",
    "",
    "## Muse Image 2.0",
    "",
    "Use `muse/image-2-0` to generate one image from a `prompt` of 1–32,000",
    "characters. To edit an image, pass its public HTTP(S) URL in `images`.",
    "To combine images, pass up to ten JPEG, PNG or WebP URLs and refer to",
    "them as `@Image1` through `@Image10` in array order. Tags are case-sensitive.",
    "",
    "```typescript",
    "const imageTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "muse/image-2-0",',
    "  input: {",
    '    prompt: "Draw a cutaway of a mint-green modular building at dusk.",',
    '    aspect_ratio: "9:16",',
    "  },",
    "});",
    "",
    "console.log(imageTask.data?.taskId);",
    "```",
    "",
    "With a fixed `aspect_ratio`, `resolution` selects `1K` (default) or `2K`.",
    "With `auto` (default), the model picks the shape and ignores `resolution`.",
    'An exact `image_size` such as `"1280x720"` overrides both. The ratio must',
    "be between 1:4 and 4:1. KIE rounds each side up to a multiple of 16 for",
    "the pixel limit of 262,144–4,608,000. Choose `webp` (default), `png` or",
    "`jpeg` with `output_format`.",
    "",
    "Poll `get.api.v1.jobs.recordInfo` with the task ID. On success, parse",
    "`resultJson` and read `resultUrls[0]`. KIE charges one credit ($0.005)",
    "per image at either resolution. See the [Muse Image 2.0 API",
    "reference](https://docs.kie.ai/market/muse/image-2-0).",
    "",
    "## Muse Video 2.0",
    "",
    "`muse/video-2-0` (Meta's Muse Video 2) is one model id for four usages,",
    "chosen by the inputs you send: text to video (`prompt` only), image to",
    "video (`reference_images` plus a prompt that names `@Image1`, for example",
    '"use @Image1 as the first frame"), multimodal reference (up to 20',
    "`reference_images`, 5 `reference_videos` totalling 30 s or less and 5",
    "`reference_audios`, named `@ImageN`, `@VideoN` and `@AudioN` from 1, in",
    "array order and case-sensitive) and continuing a shot (`previous_video`",
    'plus a prompt about what happens next, which calls it "the previous',
    'video", never `@Video`). Each media item is a public http(s) URL or',
    '`{ image_url }`, `{ video_url }` or `{ audio_url }`. `ratio` is `"16:9"`',
    '(default), `"9:16"`, `"1:1"`, `"4:3"`, `"3:4"`, `"21:9"` or `"auto"`;',
    '`resolution` is only `"720p"`; `duration` is 4-30 seconds or -1 to let the',
    "model decide (omitted, about 10 s). `images`, `aspect_ratio` and",
    "`watermark` do not exist for this model, and a prompt tag past the end of",
    "its list is refused before the request is sent.",
    "",
    "```typescript",
    "const museTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "muse/video-2-0",',
    "  input: {",
    '    prompt: "Use @Image1 as the first frame. The cat slowly blinks.",',
    '    reference_images: ["https://example.com/cat.jpg"],',
    "    duration: 4,",
    "  },",
    "});",
    "",
    "console.log(museTask.data?.taskId);",
    "```",
    "",
    "It bills each second of the generated clip, an MP4 at 720p with sound, at",
    "6 credits ($0.03); sound and reference images are included. The task",
    "result reports the actual length, which can differ from `duration`, and",
    "with `duration: -1` `@apicity/cost` needs `costHints.durationSeconds`.",
    "`resultJson.resultUrls` holds the clip. The recorded call above (one",
    "768x1024 image, `ratio` omitted) rendered in 61 s and billed 24 credits",
    "($0.12) for a 4.00 s clip at 720x960, the image's 3:4 rather than the",
    "documented 16:9 default, with AAC stereo sound: send `ratio` when the shape",
    "matters. See KIE's",
    "[Muse Video 2.0](https://docs.kie.ai/market/muse/video-2-0.md) page.",
    "",
    "## MAGI-2 image-to-video",
    "",
    "`magi-2/image-to-video` (Sand.ai's MAGI-2) animates `first_frame_url` as",
    "`prompt` describes, in 1080p with sound. Both fields are required.",
    "`last_frame_url` sets the frame the video ends on, `duration` is 4-30",
    "whole seconds (default 5), `generate_audio: false` makes a silent video at",
    "the same price, and `seed` is 0-2147483647. Frames are public JPG, PNG or",
    "WEBP URLs up to 30 MB.",
    "",
    "```typescript",
    "const magiTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "magi-2/image-to-video",',
    "  input: {",
    '    first_frame_url: "https://example.com/first-frame.jpg",',
    '    prompt: "He turns and holds up one palm. Sound: light rain.",',
    "    duration: 4,",
    "  },",
    "});",
    "",
    "console.log(magiTask.data?.taskId);",
    "```",
    "",
    "Each second of output costs 17.6 credits ($0.088). The recorded 4 s clip",
    "cost 70.4 credits ($0.352) and took 146 s to render; KIE advises polling",
    "for at least 660 s. There is no `aspect_ratio` field: the video follows the",
    "first frame, but not to the pixel. An 895x1120 (4:5) frame gave a",
    "1248x1664 (3:4) video. See KIE's",
    "[MAGI-2 Image-to-Video](https://docs.kie.ai/market/magi-2/image-to-video.md)",
    "page.",
    "",
    "## MAGI-2 reference-to-video",
    "",
    "`magi-2/reference-to-video` makes a new 1080p video with sound from a",
    "`prompt` and at least one reference file. `reference_image_urls` takes up to",
    "10 images (JPG, PNG or WEBP), `reference_video_urls` up to 5 clips (MP4 or",
    "MOV) and `reference_audio_urls` up to 5 clips (MP3 or WAV). Each clip runs",
    "2-30 s, with at most 30 s of video and 30 s of audio in all; the schema",
    "cannot see clip lengths, so check them yourself. A request with no reference",
    "is refused before it is sent.",
    "",
    "```typescript",
    "const magiReferenceTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "magi-2/reference-to-video",',
    "  input: {",
    '    prompt: "The man in the first reference image wades down the street.",',
    "    reference_image_urls: [",
    '      "https://example.com/scene.jpg",',
    '      "https://example.com/face.jpg",',
    "    ],",
    "    duration: 4,",
    '    aspect_ratio: "9:16",',
    "  },",
    "});",
    "",
    "console.log(magiReferenceTask.data?.taskId);",
    "```",
    "",
    "KIE documents no reference token, so name a file by its position, as above.",
    "`aspect_ratio` defaults to 16:9 whatever shape the references have: send it",
    "for a vertical video. `duration`, `generate_audio` and `seed` work as they do",
    "for image-to-video, at the same 17.6 credits ($0.088) per second; reference",
    "files add nothing. The recorded 4 s clip from two images cost 70.4 credits",
    "($0.352) and came back as 1080x1920 after 148 s. See KIE's",
    "[MAGI-2 Reference-to-Video](https://docs.kie.ai/market/magi-2/reference-to-video.md)",
    "page.",
    "",
    "## Real-world example: Kling 3.0 Turbo createTask payloads",
    "",
    "KIE's Kling 3.0 Turbo Quick Start exposes two createTask slugs:",
    "`kling/v3-turbo-text-to-video` and",
    "`kling/v3-turbo-image-to-video`. Both use the same",
    "`kie.post.api.v1.jobs.createTask` endpoint as the rest of the KIE",
    "media models; only the `model` and `input` block change.",
    "",
    "```typescript",
    'import { createKie } from "@apicity/kie";',
    "",
    "const kie = createKie({ apiKey: process.env.KIE_API_KEY! });",
    "",
    "const textTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "kling/v3-turbo-text-to-video",',
    "  input: {",
    '    prompt: "A cinematic drone shot over glass towers at sunrise.",',
    '    duration: "5",',
    '    aspect_ratio: "16:9",',
    '    resolution: "720p",',
    "  },",
    "});",
    "",
    "const imageTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "kling/v3-turbo-image-to-video",',
    "  input: {",
    '    prompt: "Animate the product photo with a slow studio turntable move.",',
    '    image_urls: ["https://example.com/product.png"],',
    '    duration: "5",',
    '    resolution: "1080p",',
    "  },",
    "});",
    "",
    "console.log(textTask.data?.taskId, imageTask.data?.taskId);",
    "```",
    "",
    "The image-to-video shape accepts exactly one `image_urls` entry. Both",
    "Turbo shapes require `prompt`, numeric `duration`, and `resolution`",
    "(`720p` or `1080p`); text-to-video additionally requires",
    "`aspect_ratio` (`1:1`, `9:16`, or `16:9`).",
    "",
    "## Real-world example: Kling 3.0 video with named element references",
    "",
    "Kling 3.0/video has a feature most upstream video models lack — **named",
    "element references**. You upload reference images for each subject, give",
    "the subject a `name` and `description`, and refer back to it from the",
    "prompt with `[name]` placeholders. The result preserves identity across",
    "frames without prompt-engineering gymnastics.",
    "",
    "The flow below is taken verbatim from",
    "[`tests/integration/kie-kling-30-reference-bakeoff.test.ts`](../../../tests/integration/kie-kling-30-reference-bakeoff.test.ts)",
    "and replays against",
    "[`tests/recordings/kie_2079838932/kling-30-reference-bakeoff_875607413/recording.har`](../../../tests/recordings/kie_2079838932/kling-30-reference-bakeoff_875607413/recording.har),",
    "so the response shapes match what Kie actually returns.",
    "",
    "```typescript",
    'import { readFileSync } from "node:fs";',
    'import { createKie } from "@apicity/kie";',
    "",
    "const kie = createKie({ apiKey: process.env.KIE_API_KEY! });",
    "",
    "// 1. Upload each reference image. Kie returns a CDN-hosted",
    "//    `downloadUrl` you'll thread through the job request — the bytes",
    "//    themselves never live in the createTask payload.",
    "async function upload(filename: string, mimeType: string): Promise<string> {",
    "  const blob = new Blob([readFileSync(filename)], { type: mimeType });",
    "  const res = await kie.post.api.fileStreamUpload({",
    "    file: blob,",
    "    filename,",
    '    uploadPath: "images/test-uploads",',
    "  });",
    '  if (!res.data?.downloadUrl) throw new Error("upload failed");',
    "  return res.data.downloadUrl;",
    "}",
    "",
    '// Two angles of the cat satisfy Kling\'s "2-4 images per element"',
    "// minimum. The man only has one fixture, so we pass it twice.",
    'const cat1  = await upload("cat1.jpg",  "image/jpeg");',
    'const cat2  = await upload("cat2.jpg",  "image/jpeg");',
    'const man   = await upload("man.jpg",   "image/jpeg");',
    'const beach = await upload("beach.png", "image/png");',
    "",
    "// 2. Submit the job. Each `kling_elements` entry binds a `name` to a",
    "//    set of reference images; the prompt then refers to that subject",
    "//    via `[name]`. `image_urls` carries general/setting references —",
    "//    the beach plate here — that aren't tied to a named subject.",
    "const task = await kie.post.api.v1.jobs.createTask({",
    '  model: "kling-3.0/video",',
    "  input: {",
    "    prompt:",
    '      "On a sandy beach with the ocean behind, [blue_suit_man] sits " +',
    '      "cross-legged on the sand. [white_cat] climbs onto his lap, " +',
    '      "purrs, and lifts a paw to bat playfully at his blue tie. " +',
    '      "[blue_suit_man] smiles and waves at the camera with his free hand.",',
    "    image_urls: [beach],",
    "    kling_elements: [",
    "      {",
    '        name: "white_cat",',
    '        description: "A white cat with mismatched yellow and blue eyes",',
    "        element_input_urls: [cat1, cat2],",
    "      },",
    "      {",
    '        name: "blue_suit_man",',
    '        description: "A man wearing a blue suit and a blue tie",',
    "        element_input_urls: [man, man],",
    "      },",
    "    ],",
    "    sound: false,",
    '    duration: "5",',
    '    aspect_ratio: "16:9",',
    '    mode: "std",',
    "    multi_shots: false,",
    "  },",
    "});",
    "",
    'if (!task.data?.taskId) throw new Error("createTask returned no taskId");',
    "const taskId = task.data.taskId;",
    '// → "56074f12319c68b246e5a03e05608f31"',
    "",
    "// 3. Poll recordInfo until the job leaves the `generating` state.",
    "//    Kie's terminal states are `success` and `fail` — anything else",
    "//    (`waiting`, `queuing`, `generating`) means keep waiting.",
    'let state: string = "waiting";',
    "let resultJson: string | undefined;",
    "for (let i = 0; i < 200; i++) {",
    "  const info = await kie.get.api.v1.jobs.recordInfo(taskId);",
    '  state = info.data?.state ?? "waiting";',
    '  if (state === "success" || state === "fail") {',
    "    resultJson = info.data?.resultJson;",
    "    break;",
    "  }",
    "  await new Promise((r) => setTimeout(r, 10_000));",
    "}",
    'if (state !== "success" || !resultJson) throw new Error(`job ${state}`);',
    "",
    "// 4. `resultJson` is a JSON-encoded string — parse it to get the",
    "//    delivered media URLs. The shape is consistent across every kie",
    "//    media model (single `resultUrls: string[]`).",
    "const result = JSON.parse(resultJson) as { resultUrls: string[] };",
    "console.log(result.resultUrls[0]);",
    '// → "https://tempfile.aiquickdraw.com/k/56074f12319c68b246e5a03e05608f31_1_1777540551_7969.mp4"',
    "```",
    "",
    "**Notes**",
    "",
    "- `kling_elements` accepts at most 3 named subjects, and each",
    "  `element_input_urls` array must hold **2–4 images**. If you only have",
    "  one reference per subject, repeat it (as the example does for `man`)",
    "  to satisfy the minimum.",
    "- The poll loop watches for the terminal states `success` and `fail` —",
    "  anything else (`waiting`, `queuing`, `generating`) means keep going.",
    "  There's no `check_after_secs` hint as on some other providers, so a",
    "  10s cadence is conservative; in the recorded fixture the job",
    "  completed after ~127s of generating (14 polls).",
    "- `kie.post.api.v1.jobs.createTask` is the unified entry point for every",
    "  media model in this provider — Kling, Wan, Seedance, Grok Imagine,",
    "  GPT-Image-2, Qwen2, and others. Swap the `model` and `input` block;",
    "  the rest of the flow (upload → createTask → poll → parse `resultJson`)",
    "  is identical.",
    "- For convenience, `submitMediaJob(provider, request)` and",
    "  `uploadFile(provider, blob, filename, uploadPath)` re-export the same",
    "  calls but throw `KieError` directly when the upstream envelope is",
    "  missing the expected fields.",
    "- Errors surface as `KieError` with `status`, `body`, and an upstream",
    "  `code` attached, so",
    "  `try { ... } catch (e) { if (e instanceof KieError) ... }` gives you",
    "  the upstream error directly.",
    "",
    "## Qwen2 image edit createTask flow",
    "",
    "Qwen2 image edit uses the shared KIE jobs endpoint. Submit",
    '`model: "qwen2/image-edit"` to `kie.post.api.v1.jobs.createTask`, then',
    "poll `kie.get.api.v1.jobs.recordInfo(taskId)` or pass `callBackUrl`.",
    "",
    "```typescript",
    "const task = await kie.post.api.v1.jobs.createTask({",
    '  model: "qwen2/image-edit",',
    '  callBackUrl: "https://your-domain.com/api/callback",',
    "  input: {",
    '    prompt: "Add sunglasses to the subject",',
    '    image_url: "https://example.com/source.png",',
    '    image_size: "16:9",',
    "    seed: 0,",
    '    output_format: "png",',
    "    nsfw_checker: false,",
    "  },",
    "});",
    "```",
    "",
    "`prompt` is required and capped at 800 characters. `image_url` is a",
    "single source image URL, not file content; upload local images first and",
    "pass the returned URL. KIE accepts JPEG, PNG, and WEBP images up to",
    "10 MB. `image_size` defaults to `16:9` and accepts `1:1`, `2:3`, `3:2`,",
    "`3:4`, `4:3`, `9:16`, `16:9`, and `21:9`. `output_format` defaults to",
    "`png` and accepts `jpeg` or `png`. When supplied, `seed` must be an",
    "integer; an omitted seed remains absent, and KIE publishes no bounds or",
    "default. `nsfw_checker` defaults to `false`.",
    "",
    "## Qwen2 text-to-image createTask flow",
    "",
    "Qwen2 text-to-image uses the same shared KIE jobs endpoint. Submit",
    '`model: "qwen2/text-to-image"` to `kie.post.api.v1.jobs.createTask`,',
    "then poll `kie.get.api.v1.jobs.recordInfo(taskId)` or pass",
    "`callBackUrl`.",
    "",
    "```typescript",
    "const task = await kie.post.api.v1.jobs.createTask({",
    '  model: "qwen2/text-to-image",',
    '  callBackUrl: "https://your-domain.com/api/callback",',
    "  input: {",
    '    prompt: "A serene mountain landscape at sunrise",',
    '    image_size: "16:9",',
    "    seed: 0,",
    '    output_format: "png",',
    "    nsfw_checker: false,",
    "  },",
    "});",
    "```",
    "",
    "`prompt` is required and capped at 800 characters. `image_size`",
    "defaults to `16:9` and accepts `1:1`, `3:4`, `4:3`, `9:16`, and",
    "`16:9`. `output_format` defaults to `png` and accepts `jpeg` or",
    "`png`; `seed` must be an integer when provided; `nsfw_checker`",
    "defaults to `false`.",
    "",
    "## Wan 2.2 auxiliary model operations",
    "",
    "Wan 2.2 speech-to-video, image-to-video, animate move, and animate replace",
    "are four model operations on the same",
    "`kie.post.api.v1.jobs.createTask` endpoint, not four endpoint methods. Type",
    "the request at the package boundary, submit it, then read `data.taskId` and",
    "poll the shared `kie.get.api.v1.jobs.recordInfo(taskId)` endpoint.",
    "",
    "```typescript",
    "import {",
    "  createKie,",
    "  type TaskResponse,",
    "  type Wan22A14bImageToVideoTurboRequest,",
    "  type Wan22A14bSpeechToVideoTurboRequest,",
    "  type Wan22AnimateMoveRequest,",
    "  type Wan22AnimateReplaceRequest,",
    '} from "@apicity/kie";',
    "",
    "const kie = createKie({ apiKey: process.env.KIE_API_KEY! });",
    "",
    "const imageToVideo = {",
    '  model: "wan/2-2-a14b-image-to-video-turbo",',
    "  input: {",
    '    image_url: "https://example.com/first-frame.png",',
    '    prompt: "A slow camera push toward the subject",',
    "  },",
    "} satisfies Wan22A14bImageToVideoTurboRequest;",
    "",
    "const speechToVideo = {",
    '  model: "wan/2-2-a14b-speech-to-video-turbo",',
    "  input: {",
    '    prompt: "The presenter explains the product",',
    '    image_url: "https://example.com/presenter.png",',
    '    audio_url: "https://example.com/presenter.mp3",',
    "  },",
    "} satisfies Wan22A14bSpeechToVideoTurboRequest;",
    "",
    "const animateMove = {",
    '  model: "wan/2-2-animate-move",',
    "  input: {",
    '    video_url: "https://example.com/source.mp4",',
    '    image_url: "https://example.com/subject.png",',
    "  },",
    "} satisfies Wan22AnimateMoveRequest;",
    "",
    "const animateReplace = {",
    '  model: "wan/2-2-animate-replace",',
    "  input: {",
    '    video_url: "https://example.com/source.mp4",',
    '    image_url: "https://example.com/replacement.png",',
    "  },",
    "} satisfies Wan22AnimateReplaceRequest;",
    "",
    "const task: TaskResponse = await kie.post.api.v1.jobs.createTask(imageToVideo);",
    "const taskId = task.data?.taskId;",
    'if (!taskId) throw new Error("KIE did not return a taskId");',
    "",
    "const details = await kie.get.api.v1.jobs.recordInfo(taskId);",
    "console.log(details.data?.state, details.data?.resultJson);",
    "```",
    "",
    "Use the same `createTask` call with `speechToVideo`, `animateMove`, or",
    "`animateReplace` for the other operations. The required media fields are",
    "public URLs; upload local assets before submission. A `callBackUrl` can be",
    "provided instead of polling. See the",
    "[Wan 2.2 auxiliary-media evidence matrix](../../../docs/kie-wan-22-auxiliary-media.md)",
    "for the exact documented fields, defaults, response envelope, and evidence",
    "boundary.",
    "## Qwen Image 3 createTask flow",
    "",
    "Qwen Image 3 has four exact Kie model ids: `qwen3/text-to-image`,",
    "`qwen3/image-to-image`, `qwen3/pro-text-to-image`, and",
    "`qwen3/pro-image-to-image`. See the official model pages for",
    "[`qwen3/text-to-image`](https://docs.kie.ai/market/qwen3/text-to-image),",
    "[`qwen3/image-to-image`](https://docs.kie.ai/market/qwen3/image-to-image),",
    "[`qwen3/pro-text-to-image`](https://docs.kie.ai/market/qwen3-pro/text-to-image),",
    "and",
    "[`qwen3/pro-image-to-image`](https://docs.kie.ai/market/qwen3-pro/image-to-image).",
    "",
    "Text-to-image accepts an optional `resolution`; there is no documented",
    "default, so set it explicitly when constructing a request:",
    "",
    "```typescript",
    "const textTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "qwen3/text-to-image",',
    "  input: {",
    '    prompt: "A quiet alpine lake beneath the Milky Way",',
    '    resolution: "2K",',
    '    image_size: "16:9",',
    '    output_format: "png",',
    "    prompt_extend: true,",
    "    nsfw_checker: false,",
    "    seed: 1,",
    "  },",
    "});",
    "```",
    "",
    "Image-to-image uses the same shared fields plus `image_urls`, an array",
    "of one to three public source-image URLs. Its `resolution` defaults to",
    "`1K` when omitted:",
    "",
    "```typescript",
    "const imageTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "qwen3/pro-image-to-image",',
    "  input: {",
    '    prompt: "Turn this product photo into a watercolor illustration",',
    '    image_urls: ["https://example.com/product.png"],',
    '    image_size: "4:3",',
    '    output_format: "jpeg",',
    "    prompt_extend: true,",
    "    nsfw_checker: false,",
    "    seed: 1,",
    "  },",
    "});",
    "```",
    "",
    "## Grok Imagine Image 2.0 createTask flow",
    "",
    "Grok Imagine Image 2.0 has four exact Kie model ids:",
    "`grok-imagine-image-2-0/text-to-image`,",
    "`grok-imagine-image-2-0/segment-map`,",
    "`grok-imagine-image-2-0/image-edit`, and",
    "`grok-imagine-image-2-0/segment-edit`. See the official model pages for",
    "[`grok-imagine-image-2-0/text-to-image`](https://docs.kie.ai/market/grok-imagine-image-2-0/text-to-image),",
    "[`grok-imagine-image-2-0/segment-map`](https://docs.kie.ai/market/grok-imagine-image-2-0/segment-map),",
    "[`grok-imagine-image-2-0/image-edit`](https://docs.kie.ai/market/grok-imagine-image-2-0/image-to-image)",
    "and",
    "[`grok-imagine-image-2-0/segment-edit`](https://docs.kie.ai/market/grok-imagine-image-2-0/image-edit).",
    "The slugs and ids cross over: the `.../image-to-image` page documents",
    '`image-edit`, and the `.../image-edit` page, titled "Grok Imagine Image 2.0',
    'Segment Edit", documents `segment-edit`; Kie serves no `.../segment-edit`',
    "page. The ids were confirmed by live `createTask` rather than by their doc",
    "slugs.",
    "",
    "Text-to-image requires both a prompt and an `aspect_ratio`:",
    "",
    "```typescript",
    "async function waitForSuccess(taskId: string): Promise<string> {",
    "  for (let attempt = 0; attempt < 180; attempt++) {",
    "    const details = await kie.get.api.v1.jobs.recordInfo(taskId);",
    '    const state = details.data?.state ?? "waiting";',
    '    if (state === "success") return details.data?.resultJson ?? "{}";',
    '    if (state === "fail") throw new Error(`KIE task ${taskId} failed`);',
    "    await new Promise((resolve) => setTimeout(resolve, 5_000));",
    "  }",
    "  throw new Error(`KIE task ${taskId} timed out`);",
    "}",
    "",
    "const textTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "grok-imagine-image-2-0/text-to-image",',
    "  input: {",
    '    prompt: "A white cat with mismatched yellow and blue eyes",',
    '    aspect_ratio: "1:1",',
    "  },",
    "});",
    "const sourceTaskId = textTask.data?.taskId;",
    'if (!sourceTaskId) throw new Error("KIE did not return a taskId");',
    "await waitForSuccess(sourceTaskId);",
    "```",
    "",
    "Segment-map consumes that source task. After polling the segment task to",
    "`success`, pick a segment from its `segments` output and pass its `index`",
    "to segment-edit, with Kie's upstream `mask_indexs` spelling. Pass the",
    "index values unchanged: segment-map counts from 0, and index 0 is usually",
    "the main subject (here the cat):",
    "",
    "```typescript",
    "const segmentTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "grok-imagine-image-2-0/segment-map",',
    "  input: { task_id: sourceTaskId },",
    "});",
    "const segmentTaskId = segmentTask.data?.taskId;",
    'if (!segmentTaskId) throw new Error("KIE did not return a taskId");',
    "",
    "const segmentResultJson = await waitForSuccess(segmentTaskId);",
    "const segmentResult = JSON.parse(segmentResultJson) as {",
    "  resultObject?: { segments?: Array<{ index: number }> };",
    "};",
    "const maskIndex = segmentResult.resultObject?.segments?.find(",
    "  ({ index }) => index === 0,",
    ")?.index;",
    'if (maskIndex === undefined) throw new Error("No editable segment");',
    "",
    "const segmentEditTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "grok-imagine-image-2-0/segment-edit",',
    "  input: {",
    '    prompt: "Give the cat a red bow tie",',
    "    task_id: sourceTaskId,",
    "    mask_indexs: [maskIndex],",
    "  },",
    "});",
    "console.log(segmentEditTask.data?.taskId);",
    "```",
    "",
    "`grok-imagine-image-2-0/image-edit` edits 1-5 images by URL. It needs a",
    "prompt of up to 8,000 characters and an `aspect_ratio` (`1:1`, `2:3`, `3:2`,",
    "`16:9`, `9:16` or `auto`). KIE moved its old `task_id` + `mask_indexs` form",
    "to segment-edit, so use segment-edit for that form. A recorded 1:1 edit of",
    "an uploaded photo billed 4 credits ($0.02):",
    "",
    "```typescript",
    "const imageEditTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "grok-imagine-image-2-0/image-edit",',
    "  input: {",
    '    prompt: "Give the cat a red bow tie",',
    '    aspect_ratio: "1:1",',
    '    image_urls: ["https://example.com/cat.jpg"],',
    "  },",
    "});",
    "console.log(imageEditTask.data?.taskId);",
    "```",
    "",
    "Segment-map also takes a direct http(s) `image_url` in place of a source",
    "task, exactly one of the two. It is free either way: a recorded run on an",
    "uploaded photo billed 0 credits and returned 36 named segments.",
    "",
    "```typescript",
    "const imageSegmentTask = await kie.post.api.v1.jobs.createTask({",
    '  model: "grok-imagine-image-2-0/segment-map",',
    '  input: { image_url: "https://example.com/cat.jpg" },',
    "});",
    "console.log(imageSegmentTask.data?.taskId);",
    "```",
    "",
  ].join("\n");
}

// Mined from tests/recordings/elevenlabs_2379486140/sound-generation_*/ and
// tests/recordings/elevenlabs_2379486140/speech-to-text_*/ — the same calls
// that elevenlabs-sound-generation.test.ts and elevenlabs-speech-to-text.test.ts
// replay end-to-end.
function renderElevenlabsExample() {
  return [
    "## Real-world example: generate a sound effect, then run it through Scribe v2",
    "",
    "ElevenLabs' two flagship audio surfaces fit together cleanly: text-to-",
    "sound-effects spits out raw MP3 bytes, and Scribe v2 hands back a typed",
    "transcript with word-level timestamps plus tagged audio events. The",
    "round-trip below — generate a UI click, then transcribe a separate clip",
    "with `tag_audio_events: true` — mirrors what",
    "[`tests/integration/elevenlabs-sound-generation.test.ts`](../../../tests/integration/elevenlabs-sound-generation.test.ts)",
    "and",
    "[`tests/integration/elevenlabs-speech-to-text.test.ts`](../../../tests/integration/elevenlabs-speech-to-text.test.ts)",
    "replay against",
    "[`tests/recordings/elevenlabs_2379486140/`](../../../tests/recordings/elevenlabs_2379486140/),",
    "so every payload, response field, and byte count below comes straight",
    "from the recorded HARs.",
    "",
    "```typescript",
    'import { readFileSync, writeFileSync } from "node:fs";',
    'import { createElevenLabs } from "@apicity/elevenlabs";',
    'import type { ElevenLabsTranscript } from "@apicity/elevenlabs";',
    "",
    "const elevenlabs = createElevenLabs({ apiKey: process.env.ELEVENLABS_API_KEY! });",
    "",
    "// 1. Generate a 0.5s UI click. soundGeneration returns the raw MP3 as",
    "//    an ArrayBuffer — there's no JSON wrapper, the response body is",
    "//    audio/mpeg straight off the wire. duration_seconds (0.5–30) caps",
    "//    the clip length and prompt_influence (0–1) trades prompt-fidelity",
    "//    for creative variation. The factory also accepts `output_format`",
    "//    on the same request object and silently moves it to the URL query.",
    "const audio = await elevenlabs.v1.soundGeneration({",
    '  text: "soft ui click",',
    "  duration_seconds: 0.5,",
    "  prompt_influence: 0.3,",
    "});",
    "",
    'writeFileSync("./click.mp3", new Uint8Array(audio));',
    "console.log(`Generated ${audio.byteLength} bytes of audio/mpeg`);",
    '// → "Generated 11764 bytes of audio/mpeg"',
    "//   ElevenLabs charged 10 characters for this call (visible in the",
    "//   `character-cost` response header on the original request).",
    "",
    "// 2. Transcribe a separate audio clip with Scribe v2. The request goes",
    "//    up as multipart/form-data — pass a Blob and the rest as ergonomic",
    "//    fields; the factory packs the form, sets xi-api-key, and parses",
    "//    the JSON response. tag_audio_events: true tells Scribe to surface",
    "//    non-speech events ([phone beeping], [laughter], [applause]) inline",
    "//    with words instead of dropping them.",
    'const phoneBeep = readFileSync("./phone-beeping.mp3"); // 2,528 bytes',
    'const file = new Blob([phoneBeep], { type: "audio/mp3" });',
    "",
    "const result = (await elevenlabs.v1.speechToText({",
    "  file,",
    '  model_id: "scribe_v2",',
    '  language_code: "eng",',
    "  tag_audio_events: true,",
    "})) as ElevenLabsTranscript;",
    "",
    "// 3. The transcript is rich. `text` is the human-readable form;",
    "//    `words` is the per-token breakdown with absolute timestamps and a",
    '//    `type` discriminator ("word" | "spacing" | "audio_event") plus a',
    "//    `logprob` confidence. `transcription_id` is durable — you can",
    "//    retrieve the same transcript later through the history API.",
    "console.log(",
    "  `${result.language_code} · ${(result.language_probability * 100).toFixed(0)}% confident`,",
    ");",
    '// → "eng · 100% confident"',
    "console.log(",
    "  `${result.audio_duration_secs}s · transcription_id=${result.transcription_id}`,",
    ");",
    '// → "0.5s · transcription_id=CeeidI2QJ8kkN1mcq8HX"',
    "console.log(result.text);",
    '// → "[phone beeping]"',
    "",
    "// 4. Walk the words array, splitting audio events from spoken words",
    "//    via the `type` discriminator. On a clip with no speech every",
    '//    entry is an audio_event; on real speech you\'ll see "word" and',
    '//    "spacing" entries interleaved with bracketed events.',
    "for (const w of result.words) {",
    "  const tag =",
    '    w.type === "audio_event"',
    '      ? "event"',
    '      : w.type === "word"',
    '        ? "word "',
    '        : "space";',
    "  console.log(",
    "    `  ${tag}  [${w.start.toFixed(2)}–${w.end.toFixed(2)}s]  ${w.text}` +",
    '      (w.logprob !== undefined ? ` (logprob ${w.logprob.toFixed(3)})` : ""),',
    "  );",
    "}",
    '// → "  event  [0.00–0.44s]  [phone beeping] (logprob -0.335)"',
    "```",
    "",
    "**Notes**",
    "",
    "- `soundGeneration` returns binary, not JSON — the provider already",
    "  reads it as `arrayBuffer()` and hands you an `ArrayBuffer`. Pass",
    '  `output_format: "mp3_44100_128"` (or any other ElevenLabs codec',
    "  string) on the request object and the factory will strip it from",
    "  the body and move it to the `?output_format=` URL query.",
    "- For `speechToText`, provide exactly one source. Upload an audio or video",
    "  `Blob` as `file`, or pass its URL as `source_url`. ElevenLabs still",
    "  accepts `cloud_storage_url` for HTTPS URLs but has deprecated it.",
    "- For long-form audio set `webhook: true` — the call",
    "  returns a small `ElevenLabsWebhookAcknowledgement` instead of the",
    "  transcript, and the finished result is delivered to your registered",
    '  webhook. Type-narrow the union with `"text" in result` before',
    "  reading transcript fields.",
    "- Set `diarize: true` and `num_speakers` to label words by speaker;",
    "  the per-word `speaker_id` field gets populated in that mode. Combine",
    "  with `use_multi_channel: true` for stereo audio and the response",
    "  switches to `ElevenLabsMultichannelTranscript` (one transcript per",
    "  channel under `transcripts[]`).",
    "- Errors throw `ElevenLabsError` with `status`, `code`, and the parsed",
    "  body attached. ElevenLabs returns either FastAPI's",
    "  `{ detail: [{msg, ...}] }` shape or `{ detail: { status, message } }`;",
    "  the client normalises both into `error.message`.",
    "",
  ].join("\n");
}

// Mirrors tests/integration/ig-post-video.test.ts — the same flow that
// will record into tests/recordings/ig_*/post-video_*/recording.har once
// an IG_ACCESS_TOKEN + IG_USER_ID land in 1Password. The catbox upload
// step IS already recorded under tests/recordings/free_2578706139/, so
// the public-URL handoff between @apicity/free-media-upload and @apicity/meta is real.
// IG container/post ids below use Meta's 17-digit format as illustrative
// values — the exact ids vary per call.
function renderIgExample() {
  return [
    "## Real-world example: publish a Reel via the public-URL flow",
    "",
    "Instagram's Graph API doesn't take video bytes directly — Meta needs a",
    "publicly reachable URL it can `GET` and transcode asynchronously. The",
    "snippet below chains `@apicity/free-media-upload` (catbox public hosting, free + zero",
    "auth) into `@apicity/meta` to land an `mp4` on disk as a published Reel,",
    "mirroring",
    "[`tests/integration/ig-post-video.test.ts`](../../../tests/integration/ig-post-video.test.ts)",
    "step-for-step. The catbox upload replays against",
    "[`tests/recordings/free_2578706139/`](../../../tests/recordings/free_2578706139/);",
    "the IG calls land in `tests/recordings/ig_*/post-video_*/recording.har`",
    "once a Business/Creator account's `IG_ACCESS_TOKEN` is recorded.",
    "",
    "```typescript",
    'import { readFileSync } from "node:fs";',
    'import { createMeta } from "@apicity/meta";',
    'import { createFreeMediaUpload } from "@apicity/free-media-upload";',
    "",
    "const meta = createMeta({ accessToken: process.env.IG_ACCESS_TOKEN! });",
    'const igUserId = process.env.IG_USER_ID!; // 17-digit numeric, e.g. "17841471234567890"',
    "",
    "// 1. Host the mp4 publicly. catbox.moe is auth-free and persistent —",
    "//    Meta's transcode worker will fetch this URL once during step 2,",
    "//    so any host that returns the bytes within ~30s works (S3 presigned",
    "//    URL, R2, your own CDN). @apicity/free-media-upload wraps the multipart upload",
    "//    and returns the resolved file URL as a string.",
    'const bytes = readFileSync("./jump.mp4");',
    'const blob = new Blob([bytes], { type: "video/mp4" });',
    "",
    "const freeMediaUpload = createFreeMediaUpload({});",
    "const videoUrl = await freeMediaUpload.catbox.upload({",
    "  file: blob,",
    '  filename: "jump.mp4",',
    "});",
    "console.log(videoUrl);",
    '// → "https://files.catbox.moe/nn9sei.mp4"',
    "//   catbox returns a permanent public URL of the form",
    "//   `https://files.catbox.moe/<6char>.<ext>` — that's what Meta will GET.",
    "",
    "// 2. Create a media container. For Reels you must pass `media_type:",
    '//    "REELS"` (NOT "VIDEO" — that\'s the legacy IGTV path Meta',
    "//    deprecated in 2024). The container is a server-side handle: Meta",
    "//    queues the transcode against `video_url` and returns its id",
    "//    immediately. Containers expire 24h after creation if you don't",
    "//    publish them.",
    "const container = await meta.post.v25.media(igUserId, {",
    '  media_type: "REELS",',
    "  video_url: videoUrl,",
    '  caption: "jump #reels",',
    "});",
    "console.log(container.id);",
    '// → "17889012345678901" (17-digit container id)',
    "",
    "// 3. Poll the container's status_code until it leaves IN_PROGRESS.",
    "//    The state machine is IN_PROGRESS → FINISHED on success;",
    "//    FINISHED is the only state media_publish accepts. ERROR and",
    "//    EXPIRED are terminal failure states; PUBLISHED is what you'll",
    "//    see if you re-poll AFTER calling media_publish. The `fields`",
    "//    query param is required — by default the GET only returns `id`.",
    'let statusCode: string = "IN_PROGRESS";',
    'while (statusCode === "IN_PROGRESS") {',
    "  await new Promise((r) => setTimeout(r, 5000));",
    "  const s = await meta.get.v25.container(container.id, {",
    '    fields: "status_code,status",',
    "  });",
    '  statusCode = s.status_code ?? "FINISHED";',
    '  if (statusCode === "ERROR" || statusCode === "EXPIRED") {',
    "    throw new Error(`container ${container.id} ${statusCode}: ${s.status}`);",
    "  }",
    "}",
    '// statusCode → "FINISHED"',
    '// s.status   → "Finished: Media is ready to be published."',
    "",
    "// 4. Publish. media_publish takes the container id (NOT the media url)",
    "//    and returns the new post's id — that's the permanent ig_id you'd",
    "//    use to construct an https://www.instagram.com/reel/<shortcode>/",
    "//    URL or to query insights later via Graph API.",
    "const post = await meta.post.v25.mediaPublish(igUserId, {",
    "  creation_id: container.id,",
    "});",
    "console.log(post.id);",
    '// → "17912345678901234" (17-digit post id, distinct from container id)',
    "```",
    "",
    "**Notes**",
    "",
    "- Meta requires a **Business** or **Creator** Instagram account plus a",
    "  Meta App approved for `instagram_business_content_publish`. Personal",
    '  accounts get `190` ("Invalid OAuth access token") even with a',
    "  syntactically valid token.",
    "- `video_url` must be reachable from Meta's IPs and serve `Content-Type:",
    "  video/mp4`. Common gotchas: presigned S3 URLs that expire before the",
    "  transcoder pulls, hosts that require a `User-Agent`, and CDNs that",
    "  redirect to a different origin. catbox.moe sidesteps all three.",
    "- The Reel itself must satisfy Meta's Reel constraints — 9:16 aspect,",
    "  3–90s duration, ≤ 1GB, H.264 video, AAC audio. Mismatches surface as",
    '  `status_code: "ERROR"` during the poll, with the human-readable',
    '  reason in `status` (e.g. `"Error: The video is too short."`).',
    "- Containers and posts use **distinct** 17-digit ids. The container id",
    "  is throwaway — you only need it for the GET poll and the subsequent",
    "  `media_publish` `creation_id`. The post id is permanent and survives",
    "  user deletion of the post.",
    "- Errors throw `MetaError` with `status` (HTTP code), `body` (the parsed",
    "  Meta error envelope), and an optional `code`. Meta's two error shapes",
    "  — `error.error_user_msg` for user-facing validation and `error.message`",
    "  for everything else — are both surfaced in `MetaError.message`, so a",
    "  single `try/catch` reads naturally.",
    "",
  ].join("\n");
}

function renderIgSetup() {
  return [
    "## Setup",
    "",
    "Instagram requires a **long-lived (60-day) user access token** from the",
    "Instagram Login OAuth flow. The token is bound to a specific Instagram",
    "Business or Creator account; personal accounts have no programmatic",
    "publishing access.",
    "",
    "### 1. Configure your Meta App",
    "",
    "Open [developers.facebook.com](https://developers.facebook.com), create a",
    "new app (type: **Business**), then add the **Instagram** product.",
    "Choose **API setup with Instagram login** and configure:",
    "",
    "- Valid OAuth Redirect URI: `http://127.0.0.1:8765/callback`",
    "- Permissions: `instagram_business_basic` + `instagram_business_content_publish`",
    "- Save the **Instagram App ID** and **Instagram App Secret**",
    "",
    "### 2. Verify Instagram account type",
    "",
    "The Instagram account you're publishing to must be **Business** or",
    "**Creator** (not Personal). Switch in the Instagram mobile app under",
    "Settings → Account type and tools. No Facebook Page link is required",
    "for the Instagram Login flow.",
    "",
    "### 3. Mint a long-lived access token",
    "",
    "Save the script below as `mint-ig-token.mjs` and run it:",
    "",
    "```bash",
    "IG_CLIENT_ID=<your-instagram-app-id> \\",
    "IG_CLIENT_SECRET=<your-instagram-app-secret> \\",
    "  node mint-ig-token.mjs",
    "```",
    "",
    "It prints an authorize URL — open it, click **Allow**, and the helper",
    "captures the redirect on `127.0.0.1:8765`, exchanges the code for a",
    "short-lived token, then upgrades it to a long-lived (60-day) token and",
    "prints `{ access_token, user_id, expires_in }`. Save both `access_token`",
    "and `user_id` — you need both to call the API.",
    "",
    "<details>",
    "<summary><code>mint-ig-token.mjs</code> — zero-dep OAuth 2.0 helper</summary>",
    "",
    "```javascript",
    'import http from "node:http";',
    'import crypto from "node:crypto";',
    "",
    "const CLIENT_ID = process.env.IG_CLIENT_ID;",
    "const CLIENT_SECRET = process.env.IG_CLIENT_SECRET;",
    'const REDIRECT = "http://127.0.0.1:8765/callback";',
    "const SCOPES = [",
    '  "instagram_business_basic",',
    '  "instagram_business_content_publish",',
    '].join(",");',
    "",
    "if (!CLIENT_ID || !CLIENT_SECRET) {",
    '  console.error("Set IG_CLIENT_ID and IG_CLIENT_SECRET");',
    "  process.exit(1);",
    "}",
    "",
    'const state = crypto.randomBytes(16).toString("hex");',
    'const authURL = new URL("https://www.instagram.com/oauth/authorize");',
    'authURL.searchParams.set("client_id", CLIENT_ID);',
    'authURL.searchParams.set("redirect_uri", REDIRECT);',
    'authURL.searchParams.set("response_type", "code");',
    'authURL.searchParams.set("scope", SCOPES);',
    'authURL.searchParams.set("state", state);',
    "",
    'console.log("Open this URL and click Allow:\\n" + authURL.toString());',
    "",
    "const server = http.createServer(async (req, res) => {",
    "  const url = new URL(req.url, REDIRECT);",
    '  if (!url.pathname.startsWith("/callback")) {',
    "    res.writeHead(404).end();",
    "    return;",
    "  }",
    '  const code = url.searchParams.get("code");',
    '  if (!code || url.searchParams.get("state") !== state) {',
    '    res.writeHead(400).end("bad state");',
    "    server.close();",
    "    process.exit(1);",
    "  }",
    "",
    "  // 1. short-lived",
    "  const shortRes = await fetch(",
    '    "https://api.instagram.com/oauth/access_token",',
    "    {",
    '      method: "POST",',
    '      headers: { "Content-Type": "application/x-www-form-urlencoded" },',
    "      body: new URLSearchParams({",
    "        client_id: CLIENT_ID,",
    "        client_secret: CLIENT_SECRET,",
    '        grant_type: "authorization_code",',
    "        redirect_uri: REDIRECT,",
    "        code,",
    "      }),",
    "    }",
    "  );",
    "  const short = await shortRes.json();",
    "",
    "  // 2. long-lived (60-day)",
    '  const longURL = new URL("https://graph.instagram.com/access_token");',
    '  longURL.searchParams.set("grant_type", "ig_exchange_token");',
    '  longURL.searchParams.set("client_secret", CLIENT_SECRET);',
    '  longURL.searchParams.set("access_token", short.access_token);',
    "  const longRes = await fetch(longURL);",
    "  const long = await longRes.json();",
    "",
    "  console.log(JSON.stringify({",
    "    access_token: long.access_token,",
    "    expires_in: long.expires_in,",
    "    user_id: short.user_id,",
    "  }, null, 2));",
    '  res.writeHead(200).end("Authorized — check your terminal.");',
    "  server.close();",
    "});",
    "",
    'server.listen(8765, "127.0.0.1");',
    "```",
    "",
    "</details>",
    "",
    "### 4. Use the token",
    "",
    "```typescript",
    'import { createMeta } from "@apicity/meta";',
    "",
    "const meta = createMeta({ accessToken: process.env.IG_ACCESS_TOKEN! });",
    "const igUserId = process.env.IG_USER_ID!;",
    "",
    "// Public-URL flow: host the mp4 somewhere (e.g. via @apicity/free-media-upload) and",
    "// pass its URL. Meta GETs the video and processes it asynchronously.",
    "const container = await meta.post.v25.media(igUserId, {",
    '  media_type: "REELS",',
    '  video_url: "https://example.com/clip.mp4",',
    '  caption: "hello from @apicity/meta",',
    "});",
    "",
    "// Poll until the container is ready.",
    'let status = "IN_PROGRESS";',
    'while (status === "IN_PROGRESS") {',
    "  await new Promise((r) => setTimeout(r, 5000));",
    "  const s = await meta.get.v25.container(container.id, {",
    '    fields: "status_code,status",',
    "  });",
    '  status = s.status_code ?? "FINISHED";',
    "}",
    "",
    "// Publish.",
    "const post = await meta.post.v25.mediaPublish(igUserId, {",
    "  creation_id: container.id,",
    "});",
    "console.log(post.id);",
    "```",
    "",
  ].join("\n");
}

// Mined from tests/recordings/alibaba_1329897167/wan-i2v_2196817451/
// (POST /api/v1/services/aigc/video-generation/video-synthesis +
// 8 GET /api/v1/tasks/{taskId} polls against wan2.7-i2v) — the same
// async submit/poll round-trip that alibaba-wan-i2v.test.ts replays.
// Every task_id, timestamp, prompt, and resolution below is a verbatim
// slice of that HAR.
function renderAlibabaExample() {
  return [
    "## Real-world example: Wan 2.7 image-to-video with async task polling",
    "",
    "DashScope's `aigc/*` family is async-by-default: every video, image, and",
    "audio generation endpoint returns immediately with a `task_id` and a",
    "`task_status` of `PENDING`, and the actual artifact lives behind a",
    "separate `GET /api/v1/tasks/{taskId}` you poll until it transitions to",
    "`SUCCEEDED`. The provider hides the `X-DashScope-Async: enable` header",
    "plumbing but keeps the two-call shape visible because it lets you",
    "checkpoint the `task_id`, walk away, and resume later from any process.",
    "The example below mines every `task_id`, timestamp, prompt, and resolution",
    "from",
    "[`tests/recordings/alibaba_1329897167/wan-i2v_2196817451/`](../../../tests/recordings/alibaba_1329897167/wan-i2v_2196817451/),",
    "which is the HAR replayed by",
    "[`tests/integration/alibaba-wan-i2v.test.ts`](../../../tests/integration/alibaba-wan-i2v.test.ts).",
    "",
    "```typescript",
    'import { readFileSync } from "node:fs";',
    'import { createAlibaba, AlibabaError } from "@apicity/alibaba";',
    "import type {",
    "  AlibabaVideoSynthesisSubmitResponse,",
    "  AlibabaTaskStatusResponse,",
    "  AlibabaTaskStatus,",
    '} from "@apicity/alibaba";',
    "",
    "const alibaba = createAlibaba({",
    "  apiKey: process.env.DASHSCOPE_API_KEY!,",
    "  // The SUCCEEDED-path round-trip in the recording is ~47s wall-clock;",
    "  // bump the per-request timeout above the default 30s so the submit",
    "  // call doesn't fight a slow scheduling spike.",
    "  timeout: 60_000,",
    "});",
    "",
    "// 1. Inline the source frame as a `data:` URL. DashScope also accepts",
    "//    https:// URLs and `oss://` URIs (the latter only when the request",
    "//    carries `X-DashScope-OssResourceResolve: enable`, which the",
    "//    provider sets automatically on every aigc/* call). Inlining is the",
    "//    zero-infra path — no public bucket, no presigned URL — at the cost",
    "//    of paying the upload bytes once per submit.",
    'const frame = readFileSync("./cat.jpg");',
    'const dataUrl = `data:image/jpeg;base64,${frame.toString("base64")}`;',
    "",
    '// 2. `media[].type: "first_frame"` is the I2V kick-off — Wan animates',
    "//    forward from the still. Other media types in the same array slot",
    "//    drive different conditioning modes: `last_frame` (animate",
    "//    backward), `first_clip` (continue a video), `reference` (style",
    "//    transfer). The Zod schema enforces that `first_frame` cannot",
    "//    coexist with `first_clip` and that exactly one of each type is",
    "//    present — invalid combinations fail at `.schema.safeParse(...)`",
    "//    before a single byte hits the wire.",
    "//",
    "// 3. `prompt_extend: true` runs the prompt through DashScope's",
    "//    server-side prompt-enhancement model first, which materially",
    "//    improves motion fidelity on terse prompts like the one below.",
    "//    The enhanced prompt is echoed back in the SUCCEEDED response as",
    "//    `actual_prompt` so you can audit what actually got rendered.",
    "//    `watermark: false` removes the corner badge — silently ignored",
    "//    on tiers that don't permit it.",
    "const submit: AlibabaVideoSynthesisSubmitResponse =",
    "  await alibaba.post.api.v1.services.aigc.videoGeneration.videoSynthesis({",
    '    model: "wan2.7-i2v",',
    "    input: {",
    "      prompt:",
    '        "The odd-eyed white cat blinks slowly, whiskers twitching, " +',
    '        "then turns its head toward the camera",',
    '      media: [{ type: "first_frame", url: dataUrl }],',
    "    },",
    "    parameters: {",
    '      resolution: "720P",',
    "      duration: 5,",
    "      prompt_extend: true,",
    "      watermark: false,",
    "    },",
    "  });",
    "",
    "console.log(",
    "  `task=${submit.output.task_id} status=${submit.output.task_status}`,",
    ");",
    '// → "task=5a674d6b-6a42-4b07-98bb-147ba79879ea status=PENDING"',
    "",
    "// 4. Poll until terminal. The status state machine is",
    "//    PENDING → RUNNING → (SUCCEEDED | FAILED | CANCELED), with",
    "//    SUSPENDED as a transient quota-bound retry state. Treat anything",
    '//    not in TERMINAL as "keep polling." A 5–10s interval matches the',
    "//    server-side scheduling cadence — the recorded run did 8 polls",
    "//    over ~47s, so faster polling just burns rate-limit budget without",
    "//    moving the task forward.",
    "const TERMINAL: ReadonlyArray<AlibabaTaskStatus> = [",
    '  "SUCCEEDED",',
    '  "FAILED",',
    '  "CANCELED",',
    "];",
    "let status: AlibabaTaskStatusResponse = await alibaba.get.api.v1.tasks(",
    "  submit.output.task_id,",
    ");",
    "while (!TERMINAL.includes(status.output.task_status)) {",
    "  await new Promise((r) => setTimeout(r, 5000));",
    "  status = await alibaba.get.api.v1.tasks(submit.output.task_id);",
    "}",
    "",
    "// 5. The task-status response shape *grows* as the task progresses —",
    "//    `submit_time` and `scheduled_time` appear once it leaves PENDING;",
    "//    `end_time`, `orig_prompt`, `video_url`, and `usage` only land on",
    "//    SUCCEEDED. `code` and `message` populate on FAILED. Always branch",
    "//    on `task_status` before reading the success-only fields, since",
    "//    they're typed `string | undefined`.",
    'if (status.output.task_status !== "SUCCEEDED") {',
    "  throw new AlibabaError(",
    "    `i2v task ${status.output.task_id} ${status.output.task_status}: ` +",
    '      `${status.output.code ?? "?"}: ${status.output.message ?? "?"}`,',
    "    500,",
    "    status.output,",
    "    status.output.code,",
    "  );",
    "}",
    "",
    "console.log(status.output.video_url);",
    '// → "https://dashscope-a717.oss-accelerate.aliyuncs.com/.../70873660-metadata_user_a54afaea6b53dd4e.mp4?Expires=1776489167&..."',
    "",
    "const elapsed =",
    "  new Date(status.output.end_time!).getTime() -",
    "  new Date(status.output.submit_time!).getTime();",
    "console.log(",
    "  `model=wan2.7-i2v ${status.usage!.SR}p×${status.usage!.output_video_duration}s ` +",
    "    `elapsed=${(elapsed / 1000).toFixed(1)}s videos=${status.usage!.video_count}`,",
    ");",
    '// → "model=wan2.7-i2v 720p×5s elapsed=47.4s videos=1"',
    "```",
    "",
    "**Notes**",
    "",
    "- The returned `video_url` is a presigned OSS URL with a short",
    "  `Expires=` window (≈1 hour in the recording above) — download or",
    "  re-host it immediately, don't store the URL itself. The bucket is",
    "  hosted on `oss-accelerate.aliyuncs.com`, which fronts an Alibaba CDN",
    "  that resolves close to the caller; no auth header is required for the",
    "  GET.",
    "- On pay-as-you-go, this Wan 2.7 image-to-video example bills output",
    "  seconds on success. A failed content-safety screen (`code:",
    '  "DataInspectionFailed"`) on the input frame returns a SUCCEEDED-shape',
    '  HTTP 200 with `task_status: "FAILED"`, not a 4xx — this is why the',
    "  example above always reads `task_status` rather than relying on",
    "  exception flow for content-related rejects.",
    "- For Token Plan, set `createAlibaba`'s `baseURL` to",
    "  `https://token-plan.ap-southeast-1.maas.aliyuncs.com` and use your",
    "  plan API key. Submit and poll through the same client. After completion,",
    "  check **Usage** in Model Studio for the credits consumed. The International",
    "  pay-as-you-go USD rates apply to a different deployment.",
    "  [Token Plan video guide](https://www.alibabacloud.com/help/en/model-studio/token-plan-video-generation)",
    "- The same `videoSynthesis` endpoint dispatches across the Wan 2.7,",
    "  Wan 3.0, HappyHorse, and HappyWan families by changing `model`:",
    "  `wan3.0-video` /",
    "  `wan3.0-video-prime` support prompt-only text→video (drop `media`),",
    "  first/last frames, or multi-modal references (`reference_image`,",
    "  `reference_video`, `reference_audio`, `file`, `link`) at 480P/720P/1080P",
    "  for 2–30 s (`-1` for smart duration); `wan2.7-i2v` and its",
    "  `wan2.7-i2v-2026-04-25` snapshot take",
    "  `first_frame`/`last_frame`/`first_clip` for 2–15 s; `wan2.7-videoedit`",
    '  takes `media[].type: "video"` for up to 10 s;',
    "  `happyhorse-1.0-video-edit` takes a required",
    '  `prompt`, one `media[].type: "video"`, and 0–5 `reference_image`s at',
    "  `720P`/`1080P` (`audio_setting`, `watermark`, non-negative `seed`); and",
    "  `happywan` and its fast version `happywan-prime` take prompt-only",
    "  text-to-video, first or last frames, or reference media",
    "  (`reference_image`, `reference_video`, `reference_audio`) at",
    "  480P/720P/1080P for 2–45 s (`-1` for a model-chosen length), with",
    "  `reference_task_type`, `return_last_frame`, and `output_format`;",
    "  `happywan-prime` and its US deployment `happywan-prime-us` add `4K`,",
    '  where `dynamic_range: "hdr"` and the `UHD` (16:9) and `DCI` (17:9)',
    "  ratios apply. The",
    "  Zod schema enforces the per-model media-type combinations and parameter",
    "  bounds.",
    "- `happywan-prime-us` runs in US (Virginia) only. Set `createAlibaba`'s",
    "  `baseURL` to `https://{WorkspaceId}.us-east-1.maas.aliyuncs.com`, with",
    "  your own workspace ID, and use an API key from that US workspace: model,",
    "  host and key must belong to the same region, and cross-region requests",
    "  fail. Submit and poll through the same client. The model was added from",
    "  Alibaba's published documentation, and this repository has no recorded",
    "  call for it.",
    "  [HappyWan API reference](https://www.alibabacloud.com/help/en/model-studio/happywan-video-generation-api-reference)",
    "- For payloads where the input frame exceeds DashScope's 10MB",
    "  embedded-data-URL ceiling, swap the inline `data:` URL for an",
    "  `oss://{key}` URI obtained via `uploadFile(provider, {...})` — the",
    "  exported helper does the `getPolicy` + multipart OSS PostObject",
    "  dance and returns the URI ready to drop into `media[].url`. The",
    "  `X-DashScope-OssResourceResolve` header is set automatically on",
    "  every aigc/* call so the URI resolves server-side.",
    "- Errors throw `AlibabaError` with `status` and the parsed `body`. The",
    "  native aigc error shape (`{code, message, request_id}`) is surfaced",
    "  in `error.code` — wrap with `withRetry` from `@apicity/alibaba` for",
    '  `429` / `503`, but skip retries on `code === "DataInspectionFailed"`',
    '  / `"InvalidParameter"` since those are deterministic rejects.',
    "",
  ].join("\n");
}

function renderGoogleLiveServerTransport() {
  return [
    "## Live API WebSocket transport",
    "",
    "`@apicity/google/realtime` exports `connectGoogleBidiGenerateContent` and",
    "`googleBidiGenerateContentURL`, a WebSocket transport for the Vertex AI",
    "Live API (`BidiGenerateContent`: `gemini-transcribe-live-1` and",
    "`gemini-3.5-transcribe-live` transcribe, `gemini-3.8-live` answers out",
    "loud) built on `ws`. It sends",
    "`Authorization: Bearer <oauthToken>` when the client has an",
    "`oauthToken`, otherwise `x-goog-api-key`, so run it on the server. You can",
    "also open a session through the factory leaf",
    "`google.ws.google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent(location, options)`,",
    "which lazy-loads `./realtime` so the main `@apicity/google` entry point",
    "never imports `ws`.",
    "",
    "```typescript",
    'import { createGoogle, googleLiveModelName } from "@apicity/google";',
    "",
    'const location = "us";',
    "const google = createGoogle({",
    '  apiKey: "",',
    "  oauthToken: process.env.GOOGLE_OAUTH_TOKEN!,",
    "});",
    "const connection =",
    "  await google.ws.google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent(",
    "    location,",
    "    {",
    "      onEvent: (message) => {",
    "        const final = message.serverContent?.inputTranscription;",
    "        if (final?.text) console.log(final.languageCode, final.text);",
    "        if (message.usageMetadata) console.log(message.usageMetadata);",
    "      },",
    "      onError: (error) => console.error(error.message),",
    "    }",
    "  );",
    "",
    "connection.send({",
    "  setup: {",
    '    model: googleLiveModelName("gemini-transcribe-live-1", {',
    '      project: "my-project",',
    "      location,",
    "    }),",
    '    generationConfig: { responseModalities: ["TEXT"] },',
    "    inputAudioTranscription: {},",
    "  },",
    "});",
    "",
    "// Wait for a `setupComplete` message, then stream 16 kHz mono 16-bit PCM:",
    "const pcmChunk = new Uint8Array(3200); // 100 ms of audio",
    "connection.send({",
    "  realtimeInput: {",
    "    audio: {",
    '      mimeType: "audio/pcm;rate=16000",',
    '      data: Buffer.from(pcmChunk).toString("base64"),',
    "    },",
    "  },",
    "});",
    "connection.send({ realtimeInput: { audioStreamEnd: true } });",
    "",
    "connection.close();",
    "await connection.closed;",
    "```",
    "",
    "- The location picks the host: `us` and `eu` dial",
    "  `aiplatform.{location}.rep.googleapis.com`, `global` dials",
    "  `aiplatform.googleapis.com`, and a region dials",
    "  `{location}-aiplatform.googleapis.com`. `gemini-transcribe-live-1` is",
    "  served on `us` and `eu`; `gemini-3.5-transcribe-live` (and",
    "  `gemini-3.5-transcribe-live-preview`) on `global`, `us`, and `eu`;",
    "  `gemini-3.8-live` on `us`, `eu`, `us-central1` and `asia-south1`. A",
    "  location outside `[a-z0-9-]` is refused with `GoogleError` 400 before",
    "  any socket opens.",
    "- For a spoken conversation, name `gemini-3.8-live` and send",
    '  `generationConfig: { responseModalities: ["AUDIO"] }` (plus',
    "  `outputAudioTranscription: {}` for a text transcript). The reply streams",
    "  as `serverContent.modelTurn.parts[].inlineData` holding base64",
    "  `audio/pcm;rate=24000`, then `generationComplete` and `turnComplete`.",
    "- `setup.model` is a resource name: build it with `googleLiveModelName`,",
    "  passing the same location the session dials. With only an express-mode",
    "  API key on `global`, `gemini-transcribe-live-1` and",
    "  `gemini-3.5-transcribe-live` close the session with code 1007 (probed",
    "  2026-12-12 and 2026-12-18); use an OAuth token.",
    "- The server answers the upgrade before it checks the credential or the",
    "  model, so the leaf's promise resolves first and a refusal arrives",
    "  afterwards: a close other than 1000 that you did not request reaches",
    "  `onError` as a `GoogleError` (status 502) whose `body` holds",
    "  `{ closeCode, reason }` (1008 for a missing credential or an unknown",
    "  model), then `onClose` runs.",
    "- `baseURL` accepts an `http(s)://` origin and maps it to",
    "  `ws(s)://<host>/ws/google.cloud.aiplatform.v1.LlmBidiService/BidiGenerateContent`;",
    "  a `ws(s)://` URL with an explicit path is used as given.",
    "- `timeout` bounds the handshake (default 15 s) and `signal` aborts it or",
    "  an open connection. An HTTP answer to the upgrade rejects with",
    "  `GoogleError` carrying its status. Server messages arrive as JSON in",
    "  text or binary frames; a frame that is not a JSON object closes the",
    "  connection and reports `Invalid Live API message` through `onError`.",
    "- Usage arrives in `usageMetadata` (token counts by modality, plus",
    "  `thoughtsTokenCount` from `gemini-3.8-live`, which bills as text",
    "  output); price a session with `@apicity/cost` by passing those counts",
    "  as `costHints`.",
    "",
    "See the Vertex AI",
    "[Live API session guide](https://docs.cloud.google.com/gemini/platform/models/live-api/start-manage-session)",
    "for the message reference and session limits.",
    "",
  ].join("\n");
}

function renderElevenLabsSpeechToTextRealtimeTransport() {
  return [
    "## Realtime speech-to-text WebSocket transport",
    "",
    "`@apicity/elevenlabs/realtime` exports `connectElevenLabsSpeechToTextRealtime`",
    "and `elevenLabsSpeechToTextRealtimeURL`, a `ws`-backed WebSocket transport",
    "for `wss://api.elevenlabs.io/v1/speech-to-text/realtime` (Scribe Realtime:",
    "`scribe_v3_live`, `scribe_v2_realtime`). It sends your API key in the",
    "`xi-api-key` header, so run it on the server. You can also open a session",
    "through the factory leaf `elevenlabs.ws.v1.speechToText.realtime(options)`,",
    "which lazy-loads `./realtime` so the main `@apicity/elevenlabs` entry point",
    "never imports `ws`.",
    "",
    "```typescript",
    'import { createElevenLabs } from "@apicity/elevenlabs";',
    "",
    "const elevenlabs = createElevenLabs({",
    "  apiKey: process.env.ELEVENLABS_API_KEY!,",
    "});",
    "",
    "const connection = await elevenlabs.ws.v1.speechToText.realtime({",
    '  params: { model_id: "scribe_v3_live", audio_format: "pcm_16000" },',
    "  onMessage: (message) => {",
    '    if (message.message_type === "committed_transcript") {',
    "      console.log(message.text);",
    "    }",
    "  },",
    "  onError: (error) => console.error(error.message),",
    "});",
    "",
    "// After session_started, stream base64 PCM chunks, then commit:",
    "connection.sendAudio(new Uint8Array(3200)); // 100 ms of 16 kHz mono PCM16",
    "connection.commit();",
    "",
    "connection.close();",
    "await connection.closed;",
    "```",
    "",
    "- Session configuration (`model_id`, `audio_format`, `language_code`,",
    "  `commit_strategy`, `include_timestamps`, `keyterms`, `diarize`,",
    "  `entity_detection`, `entity_redaction` and the rest of the documented",
    "  query parameters) travels on the WebSocket query string, list values as",
    "  one repeated key per item, and is validated by",
    "  `elevenlabs.ws.v1.speechToText.realtime.schema`",
    "  (`ElevenLabsSpeechToTextRealtimeParamsSchema`).",
    "- `sendAudio(chunk, { commit, sample_rate, previous_text })` sends one",
    "  `input_audio_chunk` message; `sample_rate` defaults to the rate of",
    "  `audio_format`. `commit()` sends an empty chunk with `commit: true`, and",
    "  `send()` takes any client message, such as `update_keyterms`.",
    "- Upstream answers the upgrade before it checks the model: an unknown",
    "  `model_id` arrives as an `invalid_request` message followed by close",
    "  code 1008, which `onError` reports as an `ElevenLabsError` whose `code`",
    "  is the message type and whose `body` holds the close code and reason.",
    "- The provider `baseURL` (including a data-residency host such as",
    "  `https://api.eu.residency.elevenlabs.io`) maps to that host's socket; a",
    "  `ws(s)://` URL with an explicit path is used as given. `timeout` bounds",
    "  the handshake (default 15 s) and `signal` aborts it or an open session.",
    "- Billing follows the audio sent ($0.22/hr for both models); an open",
    "  session without audio is not charged.",
    "",
    "See ElevenLabs'",
    "[Realtime speech-to-text](https://elevenlabs.io/docs/api-reference/speech-to-text/v-1-speech-to-text-realtime)",
    "reference for query parameters and message payloads.",
    "",
  ].join("\n");
}

function renderElevenLabsConvaiRealtimeTransport() {
  return [
    "## Realtime speech-to-speech WebSocket transport",
    "",
    "`@apicity/elevenlabs/realtime` also exports `connectElevenLabsRealtime`",
    "and `elevenLabsRealtimeURL`, a `ws`-backed OpenAI-compatible Realtime",
    "WebSocket transport for `wss://api.elevenlabs.io/v1/convai/realtime`",
    "(Eleven Realtime: `eleven_realtime_v1_max`, `eleven_realtime_v1_mini`).",
    "Mint a short-lived client secret first with",
    "`elevenlabs.post.v1.convai.realtime.clientSecrets`, then pass its `value`",
    "to `connectElevenLabsRealtime`.",
    "",
    "```typescript",
    'import { createElevenLabs } from "@apicity/elevenlabs";',
    'import { connectElevenLabsRealtime } from "@apicity/elevenlabs/realtime";',
    "",
    "const elevenlabs = createElevenLabs({",
    "  apiKey: process.env.ELEVENLABS_API_KEY!,",
    "});",
    "",
    "const { value: clientSecret } =",
    "  await elevenlabs.post.v1.convai.realtime.clientSecrets({",
    "    session: {",
    '      type: "realtime",',
    '      model: "eleven_realtime_v1_max",',
    '      instructions: "Keep replies brief.",',
    '      output_modalities: ["audio"],',
    "      audio: {",
    "        input: {",
    '          format: { type: "audio/pcm", rate: 24000 },',
    '          turn_detection: { type: "semantic_vad", eagerness: "medium" },',
    "        },",
    '        output: { format: { type: "audio/pcm" }, voice: "brian" },',
    "      },",
    "    },",
    '    expires_after: { anchor: "created_at", seconds: 600 },',
    "  });",
    "",
    "const connection = await connectElevenLabsRealtime({",
    "  clientSecret,",
    "  onEvent: (event) => {",
    '    if (event.type === "response.output_audio_transcript.delta") {',
    '      process.stdout.write(event.delta ?? "");',
    "    }",
    "  },",
    "  onError: (error) => console.error(error.message),",
    "});",
    "",
    "connection.sendAudio(new Uint8Array(4800)); // 100 ms of 24 kHz mono PCM16",
    "connection.close();",
    "await connection.closed;",
    "```",
    "",
    "- `post.v1.convai.realtime.clientSecrets` is validated by",
    "  `ElevenLabsCreateRealtimeClientSecretRequestSchema` (`session.model`",
    "  accepts `eleven_realtime_v1_max`, `eleven_realtime_v1_mini`,",
    "  `eleven_realtime_v1_1_mini`, and future versioned aliases; upstream",
    "  supports `semantic_vad` or `turn_detection: null` for manual turns and",
    "  requires `max_duration_seconds >= 60`).",
    "- `connectElevenLabsRealtime` authenticates with",
    "  `Authorization: Bearer <clientSecret>`. An invalid or expired secret",
    "  closes with code `4001` (`Authentication required`), which `onError`",
    "  maps to `ElevenLabsError` with status `401`.",
    "- `sendAudio(chunk)` wraps PCM bytes in `input_audio_buffer.append`;",
    "  `send(event)` sends any OpenAI-compatible client event such as",
    "  `input_audio_buffer.commit` or `response.create`.",
    "- Pricing bills $0.08/min connected audio plus LLM tokens ($1.80/$9.00",
    "  per 1M input/output on `eleven_realtime_v1_max`, $0.20/$6.00 on",
    "  `eleven_realtime_v1_mini`); minting the client secret itself is free.",
    "",
    "See ElevenLabs'",
    "[OpenAI Realtime API compatibility](https://elevenlabs.io/docs/eleven-agents/guides/openai-realtime-compatibility)",
    "guide and",
    "[Create realtime client secret](https://elevenlabs.io/docs/eleven-agents/api-reference/conversations/create-client-secret)",
    "reference for session options and events.",
    "",
  ].join("\n");
}

function renderAlibabaSpeechRecognition() {
  return [
    "## Transcribe an audio file",
    "",
    "`qwen-audio-4-asr` runs on `multimodalGeneration.generation`, the route the",
    "Qwen image models use. It takes one public URL or Base64 data URI of up to",
    "5 minutes and answers in the same call. The transcript is at the top level",
    "of the response, not under `output`.",
    "",
    "```typescript",
    'import { readFileSync } from "node:fs";',
    'import { createAlibaba } from "@apicity/alibaba";',
    "",
    "const alibaba = createAlibaba({",
    "  apiKey: process.env.DASHSCOPE_API_KEY!,",
    "  timeout: 120_000,",
    "});",
    'const audio = readFileSync("./meeting.wav").toString("base64");',
    "",
    "const result =",
    "  await alibaba.post.api.v1.services.aigc.multimodalGeneration.generation({",
    '    model: "qwen-audio-4-asr",',
    "    input: {",
    "      messages: [",
    "        {",
    '          role: "user",',
    "          content: [",
    "            {",
    '              type: "input_audio",',
    "              input_audio: { data: `data:audio/wav;base64,${audio}` },",
    "            },",
    "          ],",
    "        },",
    "      ],",
    "    },",
    '    parameters: { format: "wav", diarization_enabled: true },',
    "  });",
    "",
    "console.log(result.text);",
    "for (const sentence of result.sentences ?? []) {",
    "  console.log(sentence.speaker_id, sentence.text);",
    "}",
    "console.log(result.usage?.duration); // billed seconds",
    "```",
    "",
    "- `parameters.format` is required and must match the file.",
    "- Put context turns before the audio message: `input_text` parts from the",
    "  `user` and `text` parts from the `assistant`. Context and hot words are",
    "  free.",
    "- `sentences` is there only with `diarization_enabled`.",
    "- Alibaba bills the whole audio, silence included. Pass",
    "  `usage.duration` as `costHints.durationSeconds` to `@apicity/cost`.",
    "- The provider returns the finished result. It does not send",
    "  `X-DashScope-SSE`, so there is no partial output.",
    "",
    "See Alibaba Cloud's",
    "[Qwen-Audio-ASR HTTP API](https://www.alibabacloud.com/help/en/model-studio/qwen-audio-asr-http-api)",
    "for every parameter and response field.",
    "",
  ].join("\n");
}

function renderAlibabaInferenceServerTransport() {
  return [
    "## Inference WebSocket transport",
    "",
    "`@apicity/alibaba/realtime` exports `connectAlibabaInference` and",
    "`alibabaInferenceURL`, a WebSocket transport for DashScope's duplex",
    "inference socket (`/api-ws/v1/inference`) built on `ws`. It supports",
    "Fun-ASR-Realtime, Qwen-Audio-ASR-Message and Qwen-Audio-ASR-Streaming.",
    "It sends your API key in an `Authorization: Bearer` header, so run it on",
    "the server. You can also open a session through the factory leaf",
    "`alibaba.ws.apiWs.v1.inference(options)`, which lazy-loads `./realtime`",
    "so the main `@apicity/alibaba` entry point never imports `ws`.",
    "",
    "```typescript",
    'import { randomUUID } from "node:crypto";',
    'import { connectAlibabaInference } from "@apicity/alibaba/realtime";',
    "",
    'const taskId = randomUUID().replace(/-/g, "");',
    "const connection = await connectAlibabaInference({",
    "  apiKey: process.env.DASHSCOPE_API_KEY!,",
    "  onEvent: (event) => {",
    '    if (event.header.event === "result-generated") {',
    "      console.log(event.payload?.output?.sentence?.text);",
    "    }",
    "  },",
    "});",
    "",
    "connection.send({",
    '  header: { action: "run-task", task_id: taskId, streaming: "duplex" },',
    "  payload: {",
    '    task_group: "audio",',
    '    task: "asr",',
    '    function: "recognition",',
    '    model: "fun-asr-realtime",',
    '    parameters: { format: "mp3", sample_rate: 22050 },',
    "    input: {},",
    "  },",
    "});",
    "",
    "// Wait for `task-started`, stream mono binary audio chunks with",
    "// `connection.sendAudio(chunk)`, then close the task:",
    "connection.send({",
    '  header: { action: "finish-task", task_id: taskId, streaming: "duplex" },',
    "  payload: { input: {} },",
    "});",
    "",
    "connection.close();",
    "await connection.closed;",
    "```",
    "",
    "- `baseURL` accepts an `http(s)://` API origin (legacy or workspace host)",
    "  and maps it to `ws(s)://<host>/api-ws/v1/inference`; a `ws(s)://` URL",
    "  with an explicit path is used as given.",
    "- `timeout` bounds the handshake (default 15 s) and `signal` aborts it or",
    "  an open connection. A rejected handshake rejects with `AlibabaError`",
    "  carrying the HTTP status and parsed body.",
    "- A server frame that is not a JSON text event with `header.event` closes",
    "  the connection and reports `Invalid inference event` through `onError`.",
    "- Qwen-Audio-ASR-Message (`qwen-audio-3.1-asr-flash-message`) uses the",
    "  same run-task / finish-task flow with its own `parameters`: 16 kHz",
    "  audio only, `vad_model`, instant hot words in `vocabulary`, and",
    "  `language_hints`. `input.context` pairs `user` turns (`input_text`)",
    "  with `assistant` turns (`text`), and a `continue-task` event replaces",
    "  that context mid-task. It bills input and output tokens, stated in",
    "  `usage.input_tokens` / `usage.output_tokens` on the final",
    "  `result-generated` and on `task-finished`; Fun-ASR-Realtime bills the",
    "  audio seconds in `usage.duration`.",
    "- For `qwen-audio-4-asr-streaming`, set `format` and the audio's actual",
    "  `sample_rate` in Hz. You can update `input.context` with `continue-task`",
    "  while streaming. Set `intermediate_result_enabled` for live previews.",
    "  Save `payload.output.sentence.text` when `sentence_end` is true. Final",
    "  sentences can include `language` and, with invitation-only speaker",
    "  diarization, `speaker_id`. Diarization and disfluency removal cannot",
    "  run together. With disfluency removal, choose either `smooth_level`",
    "  or `smooth_prompt` to control how the transcript is edited.",
    "  Wait for `task-finished` after sending `finish-task`. Pass its cumulative",
    "  `payload.usage.duration` once as `costHints.durationSeconds`. Only audio",
    "  through the last detected sentence is billed, rounded to the nearest",
    "  second. Context and output tokens are free.",
    "",
    "See Alibaba Cloud's",
    "[Fun-ASR-Realtime WebSocket API](https://www.alibabacloud.com/help/en/model-studio/fun-asr-realtime-websocket-api),",
    "[Qwen-Audio-ASR-Message client events](https://www.alibabacloud.com/help/en/model-studio/qwen-asr-message-client-events),",
    "and [Qwen-Audio-ASR-Streaming WebSocket API](https://www.alibabacloud.com/help/en/model-studio/qwen-audio-asr-streaming-websocket-api)",
    "for client/server events and audio format limits.",
    "",
  ].join("\n");
}

function renderAlibabaRealtimeServerTransport() {
  return [
    "## Realtime WebSocket transport",
    "",
    "`@apicity/alibaba/realtime` also exports `connectAlibabaRealtime` and",
    "`alibabaRealtimeURL`, a WebSocket transport for DashScope's realtime voice",
    "chat socket (`/api-ws/v1/realtime`, Qwen-Audio-Realtime) built on `ws`. The",
    "model is the socket's `model` query parameter, passed as `params.model`.",
    "It sends your API key in an `Authorization: Bearer` header, so run it on",
    "the server. The factory leaf `alibaba.ws.apiWs.v1.realtime(options)`",
    "lazy-loads `./realtime` the same way.",
    "",
    "```typescript",
    'import { connectAlibabaRealtime } from "@apicity/alibaba/realtime";',
    "",
    "const connection = await connectAlibabaRealtime({",
    "  apiKey: process.env.DASHSCOPE_API_KEY!,",
    '  params: { model: "qwen-audio-3.0-realtime-plus" },',
    "  onEvent: (event) => {",
    '    if (event.type === "response.audio.delta") {',
    "      // event.delta: base64 24 kHz 16-bit mono PCM",
    "    }",
    '    if (event.type === "response.done") {',
    "      console.log(event.response?.usage);",
    "    }",
    "  },",
    "});",
    "",
    "// After session.created: configure the session (push-to-talk here).",
    "connection.send({",
    '  type: "session.update",',
    '  session: { voice: "longanqian", turn_detection: null },',
    "});",
    "",
    "// Stream 16 kHz 16-bit mono PCM chunks with connection.sendAudio(chunk),",
    "// then commit the turn and ask for the reply:",
    'connection.send({ type: "input_audio_buffer.commit" });',
    'connection.send({ type: "response.create" });',
    "",
    "// When response.done arrives:",
    "connection.close();",
    "await connection.closed;",
    "```",
    "",
    "- `baseURL` maps an `http(s)://` API origin to",
    "  `ws(s)://<host>/api-ws/v1/realtime?model=<id>`; a `ws(s)://` URL with an",
    "  explicit path is used as given, with `model` set in its query.",
    "- A refused key rejects the handshake with `AlibabaError` (HTTP 401,",
    "  `InvalidApiKey`). An unknown model opens the socket, then the server",
    "  sends a DashScope error frame and drops it: `onError` receives an",
    "  `AlibabaError` with that frame's `code` (`InvalidParameter`).",
    "- `sendAudio(chunk)` sends `input_audio_buffer.append` with the chunk in",
    "  base64. Each completed `response.done` states the billed text and audio",
    "  tokens in `response.usage`.",
    "",
    "See Alibaba Cloud's",
    "[Qwen-Audio-Realtime WebSocket access](https://www.alibabacloud.com/help/en/model-studio/audio-realtime-websocket-access)",
    "docs for client and server events, voices and turn detection.",
    "",
  ].join("\n");
}

function renderAlibabaLiveServerTransport() {
  return [
    "## Live WebSocket transport",
    "",
    "`@apicity/alibaba/realtime` also exports `connectAlibabaLive` and",
    "`alibabaLiveURL`, a WebSocket transport for full-duplex voice chat with",
    "`qwen-audio-4-live` (`/api-ws/v1/live`). The model listens while it speaks",
    "and decides when to answer, so there is no commit and no",
    "`response.create`. The factory leaf `alibaba.ws.apiWs.v1.live(options)`",
    "lazy-loads `./realtime` the same way.",
    "",
    "Model Studio serves this socket on your workspace's own host only, so",
    "`baseURL` is required and names it. The shared `dashscope` hosts, the",
    "factory default included, fail with an `AlibabaError` (400) before any",
    "connection. The workspace ID is in the Model Studio console.",
    "",
    "```typescript",
    'import { connectAlibabaLive } from "@apicity/alibaba/realtime";',
    "",
    "const workspaceId = process.env.DASHSCOPE_WORKSPACE_ID!;",
    "const connection = await connectAlibabaLive({",
    "  apiKey: process.env.DASHSCOPE_API_KEY!,",
    "  // Singapore: ap-southeast-1 in place of cn-beijing",
    "  baseURL: `https://${workspaceId}.cn-beijing.maas.aliyuncs.com`,",
    '  params: { model: "qwen-audio-4-live" },',
    "  onEvent: (event) => {",
    '    if (event.type === "session.output_audio.delta") {',
    "      // event.delta: base64 24 kHz 16-bit mono PCM",
    "    }",
    '    if (event.type === "session.closed") {',
    "      console.log(event.usage?.active_seconds);",
    "      connection.close();",
    "    }",
    "  },",
    "});",
    "",
    "connection.send({",
    '  type: "session.update",',
    '  event_id: "evt_update",',
    '  session: { model: "beta", delegation: { type: "none" } },',
    "});",
    "",
    "// After session.updated: stream 16 kHz 16-bit mono PCM, silence included,",
    "// with connection.sendAudio(chunk). To end the session and its billing:",
    'connection.send({ type: "session.close", event_id: "evt_close" });',
    "await connection.closed;",
    "```",
    "",
    "- **An open session bills every second**, silence and a muted microphone",
    "  included, at an active rate or a lower standby rate. Send",
    "  `session.close`, read `usage.active_seconds` and `usage.paused_seconds`",
    "  from `session.closed`, then call `close()`: the server can keep the",
    "  socket open after it.",
    "- `session.model` is `beta` (the default) or `alpha`. The built-in voices",
    "  require `beta`. `delegation.type` is required: `none`, `client` or",
    "  `responses`, which also bills the backend model's tokens.",
    "- `input` (history), `wake_policy` and `idle_timeout_s` (standby) are",
    "  accepted in the first `session.update` only.",
    "- A refused key rejects the handshake with `AlibabaError` (HTTP 401,",
    "  `InvalidApiKey`). An unknown model opens the socket, then `onError`",
    "  receives an `AlibabaError` with the code `InvalidParameter`.",
    "",
    "See Alibaba Cloud's",
    "[Qwen-Audio-Live WebSocket access](https://www.alibabacloud.com/help/en/model-studio/qwen-audio-live-websocket-access)",
    "docs for client and server events, delegation and standby.",
    "",
  ].join("\n");
}

// Mined from
// tests/recordings/anthropic_2966493235/messages-code-review_891889396/
// (POST /v1/messages against claude-sonnet-4-6 with a system prompt and a
// three-turn user/assistant/user transcript). The same call replays in
// tests/integration/anthropic-messages-code-review.test.ts. Every model id,
// token count, stop_reason, and content block in the snippet below is taken
// verbatim from that HAR, recorded directly against api.anthropic.com.
function renderAnthropicExample() {
  return [
    "## Real-world example: multi-turn TypeScript review with system prompt + few-shot priming",
    "",
    "The single biggest knob the Anthropic Messages API gives you is the",
    "`messages` array itself: every prior turn is grist for the next one.",
    "Pair that with a strict `system` prompt to lock the output format and",
    "one priming exchange to demonstrate the format, and you get a",
    "deterministic-looking single-line bug reviewer out of `claude-sonnet-4-6`",
    "without any tools, no JSON-mode, no fine-tune. Every token, model id,",
    "and content block below is mined from",
    "[`tests/recordings/anthropic_2966493235/messages-code-review_891889396/`](../../../tests/recordings/anthropic_2966493235/messages-code-review_891889396/),",
    "the HAR replayed by",
    "[`tests/integration/anthropic-messages-code-review.test.ts`](../../../tests/integration/anthropic-messages-code-review.test.ts)",
    "— recorded straight against `https://api.anthropic.com/v1/messages` with",
    "the typed `@apicity/anthropic` client.",
    "",
    "````typescript",
    'import { createAnthropic } from "@apicity/anthropic";',
    "import type {",
    "  AnthropicMessageResponse,",
    "  AnthropicTextBlock,",
    '} from "@apicity/anthropic";',
    "",
    "const anthropic = createAnthropic({",
    "  apiKey: process.env.ANTHROPIC_API_KEY!,",
    "});",
    "",
    "// 1. The `system` field is a hard contract for response shape — Claude",
    "//    treats it as higher-priority instruction than anything in",
    '//    `messages`. Spelling out the exact line format here ("BUG: <one',
    '//    sentence>", no preamble, no Markdown) is what stops the model',
    '//    from wrapping the answer in "Sure! Here\'s the bug:" or fenced',
    "//    code, which it does by default.",
    "//",
    "// 2. The `messages` array is a *transcript*, not a single prompt. The",
    "//    one-shot user→assistant pair below primes the format on a known",
    "//    bug (off-by-one in a loop bound) so the third turn answers in",
    "//    the same shape on a code snippet the model has not seen before.",
    "//    This is few-shot prompting; no fine-tuning required.",
    "const result: AnthropicMessageResponse = await anthropic.v1.messages({",
    '  model: "claude-sonnet-4-6",',
    "  max_tokens: 256,",
    "  system:",
    '    "You are a senior TypeScript reviewer. Reply with exactly one line " +',
    "    \"in the form: 'BUG: <one-sentence summary>'. No preamble, no code, \" +",
    '    "no Markdown.",',
    "  messages: [",
    "    {",
    '      role: "user",',
    "      content:",
    '        "Review this:\\n```ts\\nfunction firstNonEmpty(xs: string[]): string {\\n" +',
    '        "  for (let i = 0; i <= xs.length; i++) {\\n" +',
    '        "    if (xs[i]) return xs[i];\\n" +',
    "        \"  }\\n  return '';\\n}\\n```\",",
    "    },",
    "    {",
    '      role: "assistant",',
    "      content:",
    '        "BUG: The loop condition `i <= xs.length` reads one past the " +',
    '        "last index, so `xs[xs.length]` is dereferenced as undefined.",',
    "    },",
    "    {",
    '      role: "user",',
    "      content:",
    '        "Now review this one the same way:\\n```ts\\n" +',
    '        "async function readAll(stream: ReadableStream<Uint8Array>): " +',
    '        "Promise<Uint8Array> {\\n" +',
    '        "  const reader = stream.getReader();\\n" +',
    '        "  const chunks: Uint8Array[] = [];\\n" +',
    '        "  while (true) {\\n" +',
    '        "    const { done, value } = await reader.read();\\n" +',
    '        "    if (done) break;\\n    chunks.push(value);\\n  }\\n" +',
    '        "  return Buffer.concat(chunks);\\n}\\n```",',
    "    },",
    "  ],",
    "});",
    "",
    "// 3. `content` is always an array of typed blocks, never a single",
    "//    string. This is the same shape Claude returns when there are",
    "//    `tool_use`, `thinking`, or `image` blocks in the response —",
    "//    treating it uniformly here means tool-using and thinking",
    "//    workflows drop in without restructuring the read path.",
    "const text = result.content",
    '  .filter((b): b is AnthropicTextBlock => b.type === "text")',
    "  .map((b) => b.text)",
    '  .join("")',
    "  .trim();",
    "",
    "console.log(text);",
    '// → "BUG: The reader is never released via `reader.releaseLock()`',
    '//    (especially on error), leaving the stream permanently locked."',
    "",
    "console.log(",
    "  `model=${result.model} stop=${result.stop_reason} ` +",
    "    `in=${result.usage.input_tokens} out=${result.usage.output_tokens}`,",
    ");",
    '// → "model=claude-sonnet-4-6 stop=end_turn in=268 out=33"',
    "````",
    "",
    "**Notes**",
    "",
    "- The `system` prompt is treated as a soft-but-strong constraint on",
    "  every turn, not just the first — Claude re-applies it as the",
    "  conversation lengthens, so the format won't drift after 10 turns",
    "  the way a single user-message instruction will. Pass it as a string",
    '  for short rules; pass it as `[{ type: "text", text, cache_control:',
    '  { type: "ephemeral" } }]` to mark it as cacheable when you reuse',
    "  the same long system prompt across many requests.",
    "- Few-shot priming via a fake `assistant` turn is the cheapest",
    "  reliable way to lock output formatting without `tools` or",
    "  structured-output APIs. Claude does not distinguish between turns",
    "  it actually generated and turns you wrote — both are equally",
    "  authoritative context. Keep priming turns *short and exact*; if",
    "  yours doesn't match the system rule character-for-character (e.g. a",
    "  trailing period the system says shouldn't be there), the model",
    "  will hedge.",
    "- `result.content` is a `(AnthropicTextBlock | AnthropicToolUseBlock |",
    "  AnthropicThinkingBlock | …)[]` discriminated union. Filter on",
    '  `b.type === "text"` before reading `.text`; on `b.type ===',
    '  "tool_use"` before reading `.input`; on `b.type === "thinking"`',
    "  before reading `.thinking`. Claude can interleave them in one",
    "  response — e.g. a leading text block, then a thinking block, then",
    "  a tool_use — so always iterate, never assume `content[0]`.",
    "- `usage.input_tokens` includes the *entire* transcript on every",
    "  turn, so a 10-turn conversation pays for the system prompt + 10",
    "  turns of history every time. To amortize a long system prompt",
    "  (>1024 tokens) across many calls, mark it `cache_control:",
    "  ephemeral` and watch `usage.cache_read_input_tokens` rise on calls",
    "  2–N.",
    "- Errors throw `AnthropicError` with `status`, the parsed `body`, and",
    '  the upstream `errorType` ("authentication_error",',
    '  "rate_limit_error", "overloaded_error", …). Wrap with `withRetry`',
    "  from `@apicity/anthropic` for `429` and `529 overloaded_error`,",
    "  which Claude returns under sustained load. Pair with `withFallback`",
    "  to roll over to `claude-haiku-4-5` for non-critical paths.",
    "- Point the same call at a Claude-compatible gateway by passing",
    "  `baseURL` (and a `fetch` wrapper if the backend uses a different",
    "  auth header than `x-api-key`) to `createAnthropic`. The factory's",
    "  request shape is upstream-faithful, so anything that speaks the",
    "  Anthropic Messages wire format — Bedrock proxies, third-party",
    "  gateways, local mocks — works without touching call sites.",
    "",
  ].join("\n");
}

// Mined from tests/recordings/fireworks_626462085/rerank-basic_678261817/
// (POST /v1/rerank against qwen3-reranker-8b) and
// tests/recordings/fireworks_626462085/chat-stream-hello_2801342443/
// (POST /v1/chat/completions with stream=true against llama-v3p3-70b-instruct)
// — the same calls that fireworks-rerank.test.ts and fireworks-stream.test.ts
// replay end-to-end. Every score, token count, and SSE shape below is a
// verbatim slice of those HARs.
function renderFireworksExample() {
  return [
    "## Real-world example: rerank candidate passages, then stream a Llama 3.3 70B answer",
    "",
    "Fireworks ships two inference surfaces that compose cleanly into a",
    "lightweight RAG pipeline: a hosted cross-encoder reranker (`qwen3-reranker-8b`)",
    "that scores a query against N candidate documents, and OpenAI-compatible",
    "streaming chat completions on Llama 3.3 70B Instruct. The rerank is the",
    "hard part — most providers only sell embeddings — and the streaming chat",
    "is the cheap, fast tail. The two-step flow below mirrors",
    "[`tests/integration/fireworks-rerank.test.ts`](../../../tests/integration/fireworks-rerank.test.ts)",
    "and",
    "[`tests/integration/fireworks-stream.test.ts`](../../../tests/integration/fireworks-stream.test.ts),",
    "which replay against",
    "[`tests/recordings/fireworks_626462085/rerank-basic_678261817/`](../../../tests/recordings/fireworks_626462085/rerank-basic_678261817/)",
    "and",
    "[`tests/recordings/fireworks_626462085/chat-stream-hello_2801342443/`](../../../tests/recordings/fireworks_626462085/chat-stream-hello_2801342443/),",
    "so every score, token count, and SSE shape below comes straight from",
    "the recorded HARs.",
    "",
    "```typescript",
    'import { createFireworks } from "@apicity/fireworks";',
    "import type {",
    "  FireworksRerankResponse,",
    "  FireworksChatStreamChunk,",
    '} from "@apicity/fireworks";',
    "",
    "const fireworks = createFireworks({ apiKey: process.env.FIREWORKS_API_KEY! });",
    "",
    "// 1. Cross-encoder rerank. The model sees the query and each document",
    "//    jointly (unlike embedding-based retrieval, which scores them",
    "//    independently), so it picks up phrasing-level signal that ANN",
    "//    search misses. `top_n` caps the response length; `return_documents:",
    "//    true` echoes the document text back inline so you can hand the",
    "//    top hit straight to a chat model without keeping a parallel",
    "//    id→text map.",
    "const ranked: FireworksRerankResponse =",
    "  await fireworks.inference.v1.rerank({",
    '    model: "fireworks/qwen3-reranker-8b",',
    '    query: "What is the capital of France?",',
    "    documents: [",
    '      "Berlin is the capital of Germany.",',
    '      "Paris is the capital and largest city of France.",',
    '      "Madrid is the capital of Spain.",',
    "    ],",
    "    top_n: 2,",
    "    return_documents: true,",
    "  });",
    "",
    "// 2. The response is sorted descending by relevance_score. The score",
    "//    spread is huge — Paris ~0.96, Berlin ~0.0001, Madrid dropped — a",
    "//    near-four-orders-of-magnitude gap that a cosine-similarity",
    "//    retriever could never produce. `index` points back into the",
    "//    original `documents` array.",
    "const top = ranked.data[0];",
    "console.log(`#1: index=${top.index}, score=${top.relevance_score.toFixed(4)}`);",
    'console.log(`    "${top.document}"`);',
    '// → "#1: index=1, score=0.9579"',
    '// →     "Paris is the capital and largest city of France."',
    "",
    "console.log(`model=${ranked.model}, tokens=${ranked.usage.prompt_tokens}`);",
    '// → "model=accounts/fireworks/models/qwen3-reranker-8b, tokens=261"',
    "",
    "// 3. Stream a chat answer through Llama 3.3 70B Instruct. The recorded",
    "//    call below is a generic 'say hello' smoke test — independent from",
    "//    the rerank above — but the request shape is exactly what you'd",
    "//    send in production: drop `top.document` into a system message and",
    "//    the user's original question into the user turn.",
    "//    `temperature: 0` makes the output deterministic; `max_tokens: 64`",
    "//    caps the response. The streaming surface lives under",
    "//    `post.stream.*` and yields OpenAI-shaped",
    "//    `chat.completion.chunk` objects.",
    'let answer = "";',
    "let finish: string | null = null;",
    "let totals = { prompt: 0, completion: 0 };",
    "",
    "const stream = fireworks.post.stream.inference.v1.chat.completions({",
    '  model: "accounts/fireworks/models/llama-v3p3-70b-instruct",',
    '  messages: [{ role: "user", content: "Say hello in one sentence." }],',
    "  temperature: 0,",
    "  max_tokens: 64,",
    "});",
    "",
    "for await (const chunk of stream) {",
    "  // 4. Each delta carries one or two tokens of `content`. The FIRST",
    "  //    delta carries `delta.role` and no content; the LAST delta has",
    '  //    no content but `finish_reason: "stop"` and final `usage`.',
    "  //    Read defensively — both fields are optional on every chunk.",
    '  const choice: FireworksChatStreamChunk["choices"][number] | undefined =',
    "    chunk.choices[0];",
    "  if (choice?.delta?.content) answer += choice.delta.content;",
    "  if (choice?.finish_reason) finish = choice.finish_reason;",
    "  if (chunk.usage) {",
    "    totals = {",
    "      prompt: chunk.usage.prompt_tokens,",
    "      completion: chunk.usage.completion_tokens,",
    "    };",
    "  }",
    "}",
    "",
    "console.log(answer);",
    "// → \"Hello, it's nice to meet you and I'm here to help with any questions or topics you'd like to discuss.\"",
    "console.log(",
    "  `finish=${finish}, prompt=${totals.prompt}, completion=${totals.completion}`,",
    ");",
    '// → "finish=stop, prompt=41, completion=26"',
    "```",
    "",
    "**Notes**",
    "",
    "- The reranker is a cross-encoder, not an embedding model — it",
    "  computes query-document interaction directly, so it's substantially",
    "  more accurate than cosine similarity over independent embeddings,",
    "  but it doesn't scale to millions of candidates. The standard hybrid",
    "  is embedding-based ANN to fetch a top-100, then `qwen3-reranker-8b`",
    "  to refine to a top-3. Fireworks hosts both halves on the same",
    "  domain (`/v1/embeddings` for the first stage, `/v1/rerank` for the",
    "  second).",
    "- Streaming chat chunks are OpenAI-compatible: `chat.completion.chunk`",
    "  with `choices[].delta` carrying incremental content. Watch",
    '  `finish_reason` to know whether you hit `"stop"`, `"length"`, or',
    '  `"content_filter"`. Only the **final** chunk has `usage` populated;',
    "  intermediate chunks have `usage: null`. Fireworks also surfaces a",
    "  per-call `fireworks-cached-prompt-tokens` response header — at 40",
    "  of 41 cached above, the prefix paid for itself almost entirely,",
    "  visible without parsing the body.",
    "- For Anthropic-shaped responses against the same Llama catalog, swap",
    "  to `fireworks.inference.v1.messages({...})`. The model id and pricing",
    '  match, but the response is `{ role, content: [{ type: "text", text }], ... }`',
    "  instead of `{ choices: [{ message: { content }}] }` — useful when",
    "  porting code already written against `@apicity/anthropic`.",
    "- For non-streaming completions, drop the `post.stream.` prefix:",
    "  `fireworks.inference.v1.chat.completions({...})` returns a single",
    "  `FireworksChatResponse` with `choices[0].message.content` populated",
    "  and full `usage` in one shot. Same payload schema, exposed at",
    "  `fireworks.inference.v1.chat.completions.schema` for runtime",
    "  validation before the call.",
    "- Errors throw `FireworksError` with `status` and the parsed body",
    "  attached. `400` from rerank usually means an empty/missing",
    "  `documents` array; `429` is rate-limit; `503` is a deployment cold",
    "  start. Wrap with `withRetry({ retries: 3 })` from `@apicity/fireworks`",
    "  to ride out cold deployments without bespoke retry code.",
    "",
  ].join("\n");
}

// Mined from tests/recordings/free_2578706139/{catbox,gofile,uguu,filebin,
// litterbox}-upload-image_*/recording.har — every URL, byte count, hash, and
// id below is a verbatim slice of what these hosts returned for the
// 83,558-byte cat1.jpg of the day, since deleted. The same calls replay
// end-to-end from
// tests/integration/free-{catbox,gofile,uguu,filebin,litterbox}.test.ts.
function renderFreeExample() {
  return [
    "## Real-world example: race a portrait across four free hosts",
    "",
    "`@apicity/free-media-upload` wraps eight zero-auth, no-account file-hosting endpoints",
    "behind one typed surface — the win is being able to fan the same `Blob`",
    "out to multiple hosts in parallel, then pick whichever URL came back",
    "first (or any survivor) without rewriting four different multipart",
    "callers. The snippet below uploads a single 84 KB JPEG to the four",
    "richest response shapes — catbox (plain string), gofile (rich bundle",
    "metadata), uguu (random-rename + dupe detection), filebin (md5/sha256 +",
    "expiry) — and shows how to normalise them under one `toUrl()` helper.",
    "",
    "Every URL, byte count, and hash below is mined verbatim from",
    "[`tests/recordings/free_2578706139/`](../../../tests/recordings/free_2578706139/),",
    "replayed by",
    "[`tests/integration/free-catbox.test.ts`](../../../tests/integration/free-catbox.test.ts),",
    "[`tests/integration/free-gofile.test.ts`](../../../tests/integration/free-gofile.test.ts),",
    "[`tests/integration/free-uguu.test.ts`](../../../tests/integration/free-uguu.test.ts),",
    "[`tests/integration/free-filebin.test.ts`](../../../tests/integration/free-filebin.test.ts),",
    "and [`tests/integration/free-litterbox.test.ts`](../../../tests/integration/free-litterbox.test.ts).",
    "",
    "```typescript",
    'import { readFileSync } from "node:fs";',
    'import { createFreeMediaUpload } from "@apicity/free-media-upload";',
    'import type { GofileUploadResponse, UguuUploadResponse, FilebinUploadResponse } from "@apicity/free-media-upload";',
    "",
    "// 1. The factory takes no api key — every host below is genuinely",
    "//    auth-free and account-free. Pass `{ timeout: 60_000 }` or a",
    "//    custom `fetch` if you need to override the defaults.",
    "const freeMediaUpload = createFreeMediaUpload();",
    "",
    'const bytes = readFileSync("./cat1.jpg"); // 83,558 bytes',
    'const file = new Blob([bytes], { type: "image/jpeg" });',
    "",
    "// 2. Race four hosts in parallel via Promise.all. Each returns a",
    "//    different shape: catbox/litterbox/tempsh hand back a plain",
    "//    `string` URL, gofile/tflink return a metadata bundle, uguu's",
    "//    payload nests under `files[]`, and filebin splits things into",
    "//    `bin` + `file` blocks. The factory keeps these distinctions in",
    "//    the type system so the destructure below is statically checked.",
    "const [catboxUrl, gofile, uguu, filebin] = (await Promise.all([",
    '  freeMediaUpload.catbox.upload({ file, filename: "cat1.jpg" }),',
    '  freeMediaUpload.gofile.upload({ file, filename: "cat1.jpg" }),',
    '  freeMediaUpload.uguu.upload({ file, filename: "cat1.jpg" }),',
    '  freeMediaUpload.filebin.upload({ file, filename: "cat1.jpg", bin: "apicity-test-img" }),',
    "])) as [string, GofileUploadResponse, UguuUploadResponse, FilebinUploadResponse];",
    "",
    "// 3. catbox is the simplest UX: text/plain response, just the URL,",
    "//    permanent until the operator deletes it. Good for a 'host once,",
    "//    forget' public asset.",
    "console.log(catboxUrl);",
    '// → "https://files.catbox.moe/0ufdor.jpg"',
    "",
    "// 4. gofile is the only host that gives you a sharable download page",
    "//    (suitable for human consumption) plus a CDN-direct id you can use",
    "//    to build APIs against. The `parentFolderCode` is a 6-char folder",
    "//    handle — every upload lands in a fresh anonymous folder unless",
    "//    you authenticate.",
    "console.log(gofile.data.downloadPage);",
    '// → "https://gofile.io/d/hmoMxW"',
    "console.log(gofile.data.id, gofile.data.md5, gofile.data.size);",
    '// → "a7feccb4-96b4-4b2c-923a-832106388ad6" "391a26048ce697ba072acd83209923f7" 83558',
    "",
    "// 5. uguu rewrites filenames to a random 8-char slug to stop URL",
    "//    enumeration, and tells you whether your bytes were already on",
    "//    the host (`dupe: true`) so you can skip a re-upload next time.",
    "//    Note the `files[]` array — uguu accepts batched uploads via the",
    "//    same endpoint, even though @apicity/free-media-upload only ships single-file.",
    "console.log(uguu.files[0].url, uguu.files[0].dupe);",
    '// → "https://n.uguu.se/GeNMsbBp.jpg" false',
    "",
    "// 6. filebin verifies content integrity for you — it returns both",
    "//    md5 and sha256, plus an expiry. The `bin` is a namespace you can",
    "//    re-upload into to grow a multi-file bundle (omit `bin` and you",
    "//    get an auto-generated one). Files in a bin expire together on",
    "//    `bin.expired_at`.",
    "console.log(filebin.file.md5, filebin.file.sha256);",
    '// → "ORomBIzml7oHKs2DIJkj9w==" "561dbe5dcd0c931cd3b41705ebe00df9181560967cea8b17128373a06ab911a3"',
    'console.log(`bin "${filebin.bin.id}" expires ${filebin.bin.expired_at}`);',
    "// → 'bin \"apicity-test-img\" expires 2026-04-23T07:19:25.458442Z'",
    "",
    "// 7. Hosts that return strings already give you a URL; hosts that",
    "//    return JSON bury it under different keys. A tiny normaliser lets",
    "//    downstream code stop caring which host won the race.",
    "function toUrl(",
    "  res: string | GofileUploadResponse | UguuUploadResponse | FilebinUploadResponse,",
    "  bin?: string,",
    "  filename?: string,",
    "): string {",
    '  if (typeof res === "string") return res;',
    '  if ("data" in res) return res.data.downloadPage;       // gofile',
    '  if ("files" in res) return res.files[0].url;           // uguu',
    "  return `https://filebin.net/${bin}/${filename}`;       // filebin",
    "}",
    "",
    "console.log([",
    "  toUrl(catboxUrl),",
    "  toUrl(gofile),",
    "  toUrl(uguu),",
    '  toUrl(filebin, "apicity-test-img", "cat1.jpg"),',
    "]);",
    "// → [",
    '//     "https://files.catbox.moe/0ufdor.jpg",',
    '//     "https://gofile.io/d/hmoMxW",',
    '//     "https://n.uguu.se/GeNMsbBp.jpg",',
    '//     "https://filebin.net/apicity-test-img/cat1.jpg",',
    "//   ]",
    "```",
    "",
    "### Failover across ephemeral hosts",
    "",
    "When you only need a URL to live for a few hours — typically because a",
    "downstream model is about to GET it once and then forget — `@apicity/free-media-upload`",
    "ships a `uploadToAnyHost` helper that walks a randomised host list and",
    "returns the first successful URL, raising a single `FreeMediaUploadError` only if",
    "every host fails. Useful when one provider is flaky (uguu's CDN can 502",
    "during traffic spikes) but you don't care which one wins.",
    "",
    "```typescript",
    'import { readFileSync } from "node:fs";',
    'import { createFreeMediaUpload, uploadToAnyHost, FreeMediaUploadError } from "@apicity/free-media-upload";',
    "",
    "const freeMediaUpload = createFreeMediaUpload();",
    'const bytes = readFileSync("./cat1.jpg");',
    'const file = new Blob([bytes], { type: "image/jpeg" });',
    "",
    "// litterbox accepts a TTL; uguu and tflink are best-effort permanent.",
    "// uploadToAnyHost shuffles the list and tries each host sequentially,",
    "// so a single 502 from uguu falls through to tflink without your code",
    "// ever seeing it. The returned URL is already normalised — string in,",
    "// string out, regardless of which host responded.",
    "try {",
    "  const url = await uploadToAnyHost(freeMediaUpload, {",
    "    file,",
    '    filename: "cat1.jpg",',
    '    hosts: ["litterbox", "uguu", "tflink"],',
    '    time: "12h", // forwarded to litterbox if it wins the shuffle',
    "  });",
    "  console.log(url);",
    '  // → "https://litter.catbox.moe/04obtk.jpg"  // example: litterbox won',
    "} catch (err) {",
    "  if (err instanceof FreeMediaUploadError) {",
    "    // err.body.failures is a string[] of `<host>: <message>` lines —",
    "    // useful for surfacing exactly which hosts misbehaved.",
    "    console.error(err.status, err.body);",
    "  }",
    "}",
    "```",
    "",
    "**Notes**",
    "",
    "- All eight endpoints take `{ file: Blob, filename?: string }`. catbox",
    "  and litterbox respond with `text/plain` (the URL itself); tmpfiles,",
    "  uguu, gofile, filebin, and tflink return JSON; tempsh returns plain",
    "  text. The factory parses each correctly so you never see the raw",
    "  body — just the typed shape.",
    "- `litterbox.upload` is the only endpoint with a `time` field —",
    '  `"1h" | "12h" | "24h" | "72h"`. Anything longer than 72h needs the',
    "  permanent-host siblings (catbox, gofile, filebin).",
    "- `filebin.upload` is the odd one out: it's a binary `POST` (no",
    "  multipart wrapper), so the `Blob` goes on the wire as-is and the",
    "  server treats `<bin>/<filename>` as the upload target. Re-uploading",
    "  to the same `bin` adds the file to the bundle rather than replacing",
    "  it; pre-create a stable `bin` slug to grow a multi-file collection.",
    "- gofile's `guestToken` is the closest thing this provider has to an",
    "  auth handle — save it if you want to delete the upload later via",
    "  the gofile API. Without it, anonymous uploads are write-only.",
    "- Every endpoint exposes a Zod schema:",
    "  `freeMediaUpload.catbox.upload.schema.safeParse(input)` validates the payload",
    "  before the network call, which catches the most common mistake",
    "  (passing a `Buffer` or `string` instead of a `Blob`).",
    "- All endpoints accept an `AbortSignal` second argument and compose",
    "  with `withRetry` / `withFallback` from `@apicity/free-media-upload`'s middleware",
    "  re-exports — useful for ride-out 429s on uguu or chaining gofile →",
    "  catbox as a fallback pair.",
    "- Errors throw `FreeMediaUploadError` with `status` and the parsed body attached:",
    "  `try { ... } catch (e) { if (e instanceof FreeMediaUploadError) console.error(e.status, e.body); }`.",
    "",
  ].join("\n");
}

function renderOpenLigaDBExample() {
  return [
    "## Matchdata Examples",
    "",
    "OpenLigaDB is public and does not require an API key.",
    "",
    "```typescript",
    'import { createOpenLigaDB } from "@apicity/openligadb";',
    "",
    "const openligadb = createOpenLigaDB();",
    "",
    "const match = await openligadb.getmatchdata.byId({ matchId: 68720 });",
    "",
    "const season = await openligadb.getmatchdata.byLeagueSeason({",
    '  leagueShortcut: "bl1",',
    "  leagueSeason: 2024,",
    "});",
    "```",
    "",
    "The overloaded upstream `/getmatchdata` paths are exposed as explicit",
    "`by*` methods so team, group, season, and match-id routes cannot collide.",
    "",
    "## Next Match And Team Window Examples",
    "",
    "The next/last shortcuts return one match. Team windows return recent and",
    "upcoming matches around today, controlled by past/future week counts:",
    "",
    "```typescript",
    "const nextMatch = await openligadb.getnextmatchbyleagueshortcut({",
    '  leagueShortcut: "bl1",',
    "});",
    "",
    "const recentAndUpcoming = await openligadb.getmatchesbyteam({",
    '  teamFilterstring: "Bayern",',
    "  weekCountPast: 4,",
    "  weekCountFuture: 2,",
    "});",
    "```",
    "",
    "## Standings And Scorers Examples",
    "",
    "League standings, group tables, and top scorers share the same",
    "`leagueShortcut` and `leagueSeason` request shape:",
    "",
    "```typescript",
    "const standings = await openligadb.getbltable({",
    '  leagueShortcut: "bl1",',
    "  leagueSeason: 2024,",
    "});",
    "",
    "const groupTable = await openligadb.getgrouptable({",
    '  leagueShortcut: "bl1",',
    "  leagueSeason: 2024,",
    "});",
    "",
    "const topScorers = await openligadb.getgoalgetters({",
    '  leagueShortcut: "bl1",',
    "  leagueSeason: 2024,",
    "});",
    "```",
    "",
  ].join("\n");
}

function renderTheSportsDBSearchExample() {
  return [
    "## Search Examples",
    "",
    "TheSportsDB V1 uses the free `123` key by default. Pass `apiKey` only",
    "when you have a premium key.",
    "",
    "```typescript",
    'import { createTheSportsDB } from "@apicity/thesportsdb";',
    "",
    "const thesportsdb = createTheSportsDB();",
    "",
    "const teams = await thesportsdb.v1.searchTeams({",
    '  team: "Arsenal",',
    "});",
    "",
    "const events = await thesportsdb.v1.searchEvents({",
    '  event: "Arsenal_vs_Chelsea",',
    '  season: "2016-2017",',
    '  date: "2015-04-26",',
    "});",
    "",
    "const filename = await thesportsdb.v1.searchFilename({",
    '  filename: "English_Premier_League_2015-04-26_Arsenal_vs_Chelsea",',
    "});",
    "",
    "const players = await thesportsdb.v1.searchPlayers({",
    '  player: "Danny Welbeck",',
    "});",
    "",
    "const venues = await thesportsdb.v1.searchVenues({",
    '  venue: "Wembley",',
    "});",
    "```",
    "",
    "No-result V1 searches preserve TheSportsDB's nullable wrapper arrays,",
    "such as `{ teams: null }` or `{ player: null }`.",
    "",
  ].join("\n");
}

function renderTheSportsDBPlayerExample() {
  return [
    "## Player Lookup Examples",
    "",
    "Player lookup, honours, former-team, milestone, contract, result, and",
    "statistics routes use TheSportsDB's numeric player id.",
    "",
    "```typescript",
    'import { createTheSportsDB } from "@apicity/thesportsdb";',
    "",
    "const thesportsdb = createTheSportsDB({",
    "  apiKey: process.env.THESPORTSDB_API_KEY,",
    "});",
    "",
    "const player = await thesportsdb.v1.lookupplayer({ idPlayer: 34145937 });",
    "const honours = await thesportsdb.v1.lookuphonours({ idPlayer: 34147178 });",
    "const stats = await thesportsdb.v1.lookupplayerstats({ idPlayer: 34146304 });",
    "```",
    "",
    "No-result responses preserve TheSportsDB's wrapper key with a `null`",
    "value, for example `{ players: null }`.",
    "",
  ].join("\n");
}

// The MachGen model matrix, rendered from the provider's grids and the
// bundled @apicity/cost rates by a tsx bridge (scripts/lib/machgen-model-matrix.ts).
function renderMachgenVideoModels() {
  const script = path.join(__dirname, "lib", "machgen-model-matrix.ts");
  const result = spawnSync(process.execPath, ["--import", "tsx", script], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
  if (result.status !== 0) {
    const detail = result.stderr || result.stdout || "no output";
    throw new Error(`machgen model matrix failed:\n${detail}`);
  }
  return result.stdout;
}

function renderOpenF1Example() {
  return [
    "## REST Examples",
    "",
    "OpenF1 historical REST data is public and does not require an API key.",
    "",
    "```typescript",
    'import { createOpenF1 } from "@apicity/openf1";',
    "",
    "const openf1 = createOpenF1();",
    "",
    "const meetings = await openf1.v1.meetings({",
    "  year: 2024,",
    '  country_name: ["Singapore", "Monaco"],',
    "});",
    "",
    "const recentMeetings = await openf1.v1.meetings({",
    "  filters: [",
    '    { field: "date_start", op: ">=", value: "2024-01-01T00:00:00Z" },',
    "  ],",
    "});",
    "```",
    "",
    "Use arrays for repeated equality filters and `filters` for OpenF1",
    "comparison operators such as `>=`, `<`, and `>`.",
    "",
    "## Authenticated REST",
    "",
    "OpenF1 live REST access uses the same `/v1/{collection}` endpoints with",
    "a Bearer token. See the [OpenF1 auth guide](https://openf1.org/auth.html)",
    "for the upstream token contract.",
    "",
    "```typescript",
    'import { createOpenF1 } from "@apicity/openf1";',
    "",
    "const openf1 = createOpenF1();",
    "",
    "const token = await openf1.token({",
    '  username: "driver@example.com",',
    '  password: "placeholder-password",',
    "});",
    "",
    "const liveOpenF1 = createOpenF1({",
    "  accessToken: token.access_token,",
    "});",
    "",
    "const liveSessions = await liveOpenF1.v1.sessions({",
    '  session_key: "latest",',
    "});",
    "```",
    "",
    "For refreshable tokens, provide a `tokenProvider`. The provider is called",
    "for REST reads and this package does not store credentials or tokens",
    "outside the client instance.",
    "",
    "```typescript",
    "declare function fetchTokenSomewhereElse(): Promise<{ access_token: string }>;",
    "",
    "const openf1 = createOpenF1({",
    "  tokenProvider: async () => {",
    "    const token = await fetchTokenSomewhereElse();",
    "    return token.access_token;",
    "  },",
    "});",
    "```",
    "",
  ].join("\n");
}

function renderTelegramSetup() {
  return [
    "## Setup",
    "",
    "This package uses a Telegram Bot API token. In this repo,",
    "`TELEGRAM_BOT_KEY` resolves from 1Password for `@apicitylogbot`.",
    "",
    "```typescript",
    'import { createTelegram } from "@apicity/telegram";',
    "",
    "const telegram = createTelegram({",
    "  botToken: process.env.TELEGRAM_BOT_KEY!,",
    "});",
    "",
    "await telegram.sendMessage({",
    '  chat_id: "@your_channel_or_chat_id",',
    '  text: "hello from @apicity/telegram",',
    "});",
    "",
    'const photo = new Blob(["image bytes"], { type: "image/png" });',
    "await telegram.sendPhoto({",
    '  chat_id: "@your_channel_or_chat_id",',
    "  photo,",
    '  caption: "uploaded from @apicitylogbot",',
    "});",
    "```",
    "",
    "**Notes**",
    "",
    "- `chat_id` can be a numeric chat id or a username such as `@channelname`.",
    "- `photo`, `video`, `audio`, `thumbnail`, and `cover` accept a Telegram",
    "  `file_id`, an HTTP URL, an `attach://...` reference, or a `Blob`.",
    "- Blob payloads are sent as `multipart/form-data`; string payloads use",
    "  `application/json`.",
    "- Recorded examples redact bot tokens, webhook secret tokens, payment",
    "  payloads, passport data, Telegram file identifiers, and Blob bytes.",
    "",
  ].join("\n");
}

function renderQuoExample() {
  return [
    "## Send A Message",
    "",
    "```typescript",
    'import { createQuo } from "@apicity/quo";',
    "",
    "const quo = createQuo({ apiKey: process.env.QUO_API_KEY! });",
    "",
    "const response = await quo.v1.messages({",
    '  content: "Hello from Quo",',
    '  from: "+15550100001",',
    '  to: ["+15550100002"],',
    "});",
    "",
    "console.log(response.data.conversationId);",
    "```",
    "",
    "The request schema is available as `quo.v1.messages.schema`. The client",
    "uses the raw API key as the `Authorization` header, accepts an optional",
    "`AbortSignal`, clears request timers, and redacts credentials and phone",
    "numbers from thrown error messages. Prefer `from`; `phoneNumberId` is",
    "retained only as a deprecated request alias.",
    "",
  ].join("\n");
}

function renderOpenLigaDBDiscoveryGuide() {
  return [
    "## Catalog Discovery Flow",
    "",
    "OpenLigaDB's public catalog endpoints work without credentials. A common",
    "flow is sports -> leagues -> groups, teams, and result metadata:",
    "",
    "```typescript",
    'import { createOpenLigaDB } from "@apicity/openligadb";',
    "",
    "const openligadb = createOpenLigaDB();",
    "",
    "const sports = await openligadb.getavailablesports();",
    "const leagues = await openligadb.getavailableleagues.bySeason({",
    "  season: 2024,",
    "});",
    "",
    'const league = leagues.find((item) => item.leagueShortcut === "bl1");',
    "if (league) {",
    "  const groups = await openligadb.getavailablegroups({",
    "    leagueShortcut: league.leagueShortcut!,",
    "    leagueSeason: Number(league.leagueSeason),",
    "  });",
    "  const teams = await openligadb.getavailableteams({",
    "    leagueShortcut: league.leagueShortcut!,",
    "    leagueSeason: Number(league.leagueSeason),",
    "  });",
    "  const resultInfo = await openligadb.getresultinfos({",
    "    leagueId: league.leagueId,",
    "  });",
    "}",
    "```",
    "",
    "All path-parameter methods expose request schemas via `.schema`, for",
    "example `openligadb.getavailablegroups.schema.safeParse(input)`.",
    "",
  ].join("\n");
}

function renderOpenLigaDBOperationalNotes() {
  return [
    "## Errors And Scope",
    "",
    "- OpenLigaDB's documented public surface is read-only. This package",
    "  exposes `GET` helpers only and never sends auth headers.",
    "- The public upstream docs do not document pagination parameters,",
    "  rate-limit headers, or credential requirements for these routes,",
    "  so this provider does not add client-side helpers for them.",
    "- Non-2xx responses throw `OpenLigaDBError` with `status` and `body`.",
    "  JSON error bodies stay as parsed objects, while `text/plain` bodies",
    "  are preserved as strings so missing-match messages are not lost.",
    "- Empty success bodies resolve to `null`; endpoint helpers with schemas",
    "  expose request validation through `.schema.safeParse(input)`.",
    "",
  ].join("\n");
}

// Providers whose options object uses a non-default auth field/env-var or
// who don't re-export the shared middleware helpers. Anything not listed here
// gets the default `apiKey` / `<PROVIDER>_API_KEY` / middleware-section.
const PROVIDER_AUTH = {
  google: {
    showMiddleware: false,
  },
  googleflow: {
    env: "GOOGLE_FLOW_API_KEY",
    showMiddleware: false,
  },
  dolthub: {
    field: "apiToken",
    showMiddleware: false,
  },
  elevenlabs: { showMiddleware: false },
  zaicoding: {
    env: "ZAI_CODING_PLAN_API_KEY",
    showMiddleware: false,
  },
  x: {
    field: "accessToken",
    env: "X_ACCESS_TOKEN",
    showMiddleware: false,
  },
  meta: {
    field: "accessToken",
    env: "IG_ACCESS_TOKEN",
    showMiddleware: false,
  },
  polymarket: {
    noAuth: true,
    showMiddleware: false,
  },
  openligadb: {
    noAuth: true,
    showMiddleware: false,
  },
  binance: {
    noAuth: true,
    showMiddleware: false,
  },
  dropbox: {
    field: "oauthToken",
    env: "DROPBOX_OAUTH_TOKEN",
    showMiddleware: false,
  },
  thesportsdb: {
    env: "THESPORTSDB_API_KEY",
    optionalAuth: true,
    showMiddleware: false,
  },
  openf1: {
    noAuth: true,
    showMiddleware: false,
  },
  endless: {
    noAuth: true,
    showMiddleware: false,
  },
  "tiktok-creative-center": {
    noAuth: true,
    showMiddleware: false,
  },
  omkar: {
    showMiddleware: false,
  },
  nunchux: {
    showMiddleware: false,
  },
  wavespeed: {
    showMiddleware: false,
  },
  agnes: {
    env: "AGNES_AI_API_KEY",
    showMiddleware: false,
  },
  bach: {
    showMiddleware: false,
  },
  firecrawl: {
    showMiddleware: false,
  },
  flow2api: {
    showMiddleware: false,
  },
  s3: {
    showMiddleware: false,
  },
  b2: {
    showMiddleware: false,
  },
  // Keyless; it keeps the Middleware section because it ships withRetry and
  // withFallback.
  "free-media-upload": {
    noAuth: true,
  },
  telegram: {
    field: "botToken",
    env: "TELEGRAM_BOT_KEY",
    showMiddleware: false,
  },
  machgen: { showMiddleware: false },
  quo: {
    showMiddleware: false,
  },
  simplefunctions: {
    env: "SIMPLEFUNCTIONS_API_KEY",
    optionalAuth: true,
    showMiddleware: false,
  },
  youtube: {
    field: "accessToken",
    env: "YOUTUBE_ACCESS_TOKEN",
    optionalAuth: true,
    showMiddleware: false,
  },
};

// The call a provider's Middleware sample wraps, for a provider whose
// get.v1.models is not a function. withRetry forwards its first argument as
// the request, so each entry takes one request argument.
// tests/unit/doc-gen-labels.test.ts resolves every rendered sample on a real
// factory.
const MIDDLEWARE_SAMPLE_CALLS = {
  alibaba: { name: "getTask", path: "get.api.v1.tasks" },
  anthropic: { name: "listModels", path: "get.v1.models.list" },
  fireworks: { name: "listAccounts", path: "inference.v1.accounts.list" },
  "free-media-upload": { name: "upload", path: "uguu.upload" },
  kie: { name: "listModels", path: "get.api.v1.models" },
  kimicoding: { name: "countTokens", path: "post.coding.v1.countTokens" },
};

// Per-provider upstream documentation URLs. When set, a docs badge is
// rendered in the README header.
const PROVIDER_DOCS = {
  machgen: "https://www.machgen.ai/docs/rest_api",
  google:
    "https://docs.cloud.google.com/vertex-ai/generative-ai/docs/reference/express-mode/rest/v1/publishers.models/generateContent",
  polymarket: "https://docs.polymarket.com/api-reference/introduction",
  telegram: "https://core.telegram.org/bots/api",
  quo: "https://www.quo.com/docs/mdx/api-reference/messages/send-a-text-message",
  binance:
    "https://developers.binance.com/docs/binance-spot-api-docs/rest-api/general-api-information",
  dropbox:
    "https://www.dropbox.com/developers/documentation/http/documentation",
  openf1: "https://openf1.org/docs/",
  endless: "https://endless.app/docs/api",
  "tiktok-creative-center":
    "https://ads.tiktok.com/creative/creativeCenter/trends/video",
  omkar: "https://www.omkar.cloud/tools/tiktok-scraper",
  agnes: "https://wiki.agnes-ai.com/en/docs/overview",
  bach: "https://www.bach.art/docs",
  firecrawl: "https://docs.firecrawl.dev/api-reference/introduction",
  flow2api: "https://github.com/justintanner/flow2api/blob/main/README.md",
  wavespeed: "https://wavespeed.ai/docs/rest-api",
  nunchux: "https://docs.nunchux.ai/credits-pricing",
  s3: "https://docs.aws.amazon.com/AmazonS3/latest/API/Welcome.html",
  b2: "https://www.backblaze.com/docs/en/cloud-storage-call-the-s3-compatible-api",
  simplefunctions:
    "https://docs.simplefunctions.dev/api-reference/public-market-data",
  thesportsdb: "https://www.thesportsdb.com/docs_api_guide",
  openligadb: "https://api.openligadb.de/swagger/v1/swagger.json",
};

// Resolve the provider's factory function from the create* identifiers in
// its src/index.ts: the one matching "create" + the provider name with
// hyphens removed, case-insensitive (free-media-upload ->
// createFreeMediaUpload). Throws when no export matches, so a new provider
// with a nonstandard factory name fails the build instead of silently
// generating READMEs with a guessed (wrong) factory.
function resolveFactory(providerName) {
  const indexPath = path.join(
    REPO_ROOT,
    "packages",
    "provider",
    providerName,
    "src",
    "index.ts"
  );
  const source = fsSync.readFileSync(indexPath, "utf8");
  const identifiers = new Set(source.match(/\bcreate[A-Za-z0-9_]*/g) ?? []);
  const expected = `create${providerName.replace(/-/g, "")}`.toLowerCase();
  const match = [...identifiers].find(
    (name) => name.toLowerCase() === expected
  );
  if (match) return match;
  if (identifiers.size === 1) return [...identifiers][0];
  throw new Error(
    `Cannot determine factory for "${providerName}": no create* export in ` +
      `${path.relative(REPO_ROOT, indexPath)} matches "${expected}" ` +
      `(found: ${[...identifiers].join(", ") || "none"})`
  );
}

// One-line explanation per runtime dependency, rendered under the badges so
// the README states what each dependency is actually for.
const DEP_NOTES = {
  zod: "request schemas attached to every POST endpoint as `.schema`",
  viem: "EIP-712 order signing for the CLOB trading endpoints",
};

const PROVIDER_DEP_NOTES = {
  agnes: {
    zod: "request schemas attached to endpoint methods as `.schema`",
  },
  bach: {
    zod: "request schemas attached to endpoint methods as `.schema`",
  },
  firecrawl: {
    zod: "request schemas attached to endpoint methods as `.schema`",
  },
  flow2api: {
    zod: "reserved for request schemas; the model catalog read takes no parameters",
  },
  alibaba: {
    ws: "authenticated server WebSocket transport exported from `@apicity/alibaba/realtime`",
  },
  google: {
    ws: "authenticated server WebSocket transport for the Live API exported from `@apicity/google/realtime`",
  },
  nunchux: {
    zod: "request schemas attached to POST endpoints as `.schema`; the credits read takes no parameters",
  },
  openai: {
    ws: "WebSocket client for the Realtime server control channel in `@apicity/openai/realtime`",
  },
  openligadb: {
    zod: "request schemas attached to endpoint methods as `.schema`; response schemas exported",
  },
  simplefunctions: {
    zod: "request schemas attached to provider endpoints as `.schema`",
  },
  thesportsdb: {
    zod: "request schemas attached to endpoint methods as `.schema`; response schemas exported",
  },
  openf1: {
    zod: "request schemas attached to OpenF1 endpoint methods as `.schema`",
  },
  endless: {
    zod: "request schemas attached to endpoint methods as `.schema`",
  },
  "tiktok-creative-center": {
    zod: "request schemas attached to endpoint methods as `.schema`",
  },
  omkar: {
    zod: "request schemas attached to endpoint methods as `.schema`",
  },
  wavespeed: {
    zod: "request schemas attached to every POST endpoint as `.schema`, and the prediction statuses as `WaveSpeedPredictionStatusSchema`",
  },
  dropbox: {
    zod: "request schemas attached to Dropbox endpoint methods as `.schema`",
  },
  xai: {
    ws: "authenticated server WebSocket transport exported from `@apicity/xai/realtime`",
  },
};

function renderTheSportsDBLookupGuide() {
  return [
    "V1 uses an API key in the URL path. The provider defaults to the public",
    "free key `123`; pass `apiKey` to use your own key.",
    "V2 uses the same `apiKey` option as an `X-API-KEY` header and is",
    "available under `thesportsdb.v2`.",
    "",
    "```typescript",
    "const league = await thesportsdb.v1.lookup.league({ idLeague: 4328 });",
    "const table = await thesportsdb.v1.lookup.table({",
    "  idLeague: 4328,",
    '  season: "2020-2021",',
    "});",
    "const team = await thesportsdb.v1.lookup.team({ idTeam: 133604 });",
    "",
    "const nextLeagueEvents = await thesportsdb.v2.schedule.next.league({",
    "  idLeague: 4328,",
    "});",
    "const liveSoccer = await thesportsdb.v2.livescore.bySport({",
    '  sport: "soccer",',
    "});",
    "```",
    "",
    "V2 is premium-only and sends the same `apiKey` as an `X-API-KEY`",
    "header. V2 lookup method names mirror the path segments:",
    "",
    "```typescript",
    "const player = await thesportsdb.v2.lookup.player({ idPlayer: 34172575 });",
    "const lineup = await thesportsdb.v2.lookup.eventLineup({",
    "  idEvent: 1937584,",
    "});",
    "const highlights = await thesportsdb.v2.lookup.eventHighlights({",
    "  idEvent: 2044892,",
    "});",
    "```",
    "",
  ].join("\n");
}

async function generateReadme(providerDir, providerName, endpoints) {
  const { pkg } = await extractProviderMetadata(providerDir);
  const pkgName = pkg.name || `@apicity/${providerName}`;
  const factory = resolveFactory(providerName);
  const auth = PROVIDER_AUTH[providerName] ?? {};
  const authField = auth.field ?? "apiKey";
  const envKey = auth.env ?? `${providerName.toUpperCase()}_API_KEY`;
  const showMiddleware = auth.showMiddleware ?? true;
  const noAuth = auth.noAuth ?? false;
  const optionalAuth = auth.optionalAuth ?? false;

  const sections = [];

  sections.push(`# ${pkgName}`);
  sections.push("");
  sections.push(
    `[![npm](https://img.shields.io/npm/v/${pkgName}?color=cb0000)](https://www.npmjs.com/package/${pkgName})`
  );
  const runtimeDeps = Object.entries(pkg.dependencies ?? {});
  const depBadgeColor = runtimeDeps.length === 0 ? "brightgreen" : "blue";
  sections.push(
    `[![dependencies](https://img.shields.io/badge/dependencies-${runtimeDeps.length}-${depBadgeColor})](package.json)`
  );
  sections.push(
    "[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue?logo=typescript&logoColor=white)](tsconfig.json)"
  );
  const docsUrl = PROVIDER_DOCS[providerName];
  if (docsUrl) {
    const docsHost = new URL(docsUrl).hostname.replace(/^www\./, "");
    sections.push(
      `[![docs](https://img.shields.io/badge/docs-${encodeURIComponent(docsHost)}-blue)](${docsUrl})`
    );
  }
  sections.push("");
  sections.push(pkg.description || `${providerName} provider for apicity.`);
  sections.push("");

  const providerNote = PROVIDER_NOTES.get(providerName);
  if (providerNote) {
    sections.push(providerNote);
    sections.push("");
  }

  if (runtimeDeps.length > 0) {
    sections.push("Runtime dependencies:");
    sections.push("");
    for (const [depName, depRange] of runtimeDeps) {
      const note =
        PROVIDER_DEP_NOTES[providerName]?.[depName] ?? DEP_NOTES[depName];
      sections.push(`- \`${depName}@${depRange}\`${note ? ` — ${note}` : ""}`);
    }
    sections.push("");
  }

  sections.push("## Installation");
  sections.push("");
  sections.push("```bash");
  sections.push(`npm install ${pkgName}`);
  sections.push("# or");
  sections.push(`pnpm add ${pkgName}`);
  sections.push("```");
  sections.push("");

  sections.push("## Quick Start");
  sections.push("");
  sections.push("```typescript");
  sections.push(`import { ${factory} } from "${pkgName}";`);
  sections.push("");
  if (providerName === "s3") {
    sections.push(`const ${providerVariable(providerName)} = ${factory}({`);
    sections.push("  accessKeyId: process.env.S3_ACCESS_KEY_ID!,");
    sections.push("  secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,");
    sections.push('  region: process.env.S3_REGION ?? "us-east-1",');
    sections.push("  endpoint: process.env.S3_ENDPOINT,");
    sections.push("});");
  } else if (providerName === "b2") {
    sections.push(`const ${providerVariable(providerName)} = ${factory}({`);
    sections.push("  accessKeyId: process.env.B2_ACCESS_KEY_ID!,");
    sections.push("  secretAccessKey: process.env.B2_SECRET_ACCESS_KEY!,");
    sections.push("  region: process.env.B2_REGION!,");
    sections.push("  endpoint: process.env.B2_ENDPOINT,");
    sections.push("});");
  } else if (providerName === "flow2api") {
    sections.push(`const ${providerVariable(providerName)} = ${factory}({`);
    sections.push("  apiKey: process.env.FLOW2API_API_KEY!,");
    sections.push(
      '  baseURL: process.env.FLOW2API_BASE_URL ?? "http://localhost:8000",'
    );
    sections.push("});");
  } else if (noAuth) {
    sections.push(`const ${providerVariable(providerName)} = ${factory}();`);
  } else if (optionalAuth) {
    sections.push(
      `const ${providerVariable(providerName)} = ${factory}({ ${authField}: process.env.${envKey} });`
    );
  } else {
    sections.push(
      `const ${providerVariable(providerName)} = ${factory}({ ${authField}: process.env.${envKey}! });`
    );
  }
  sections.push("```");
  sections.push("");

  if (providerName === "kie") {
    sections.push(
      "Resolve `KIE_API_KEY` only in server-side code or trusted job runners."
    );
    sections.push(
      "Do not expose KIE API keys to browsers, mobile clients, public logs, or"
    );
    sections.push("frontend bundles.");
    sections.push("");
  }

  if (providerName === "dropbox") {
    sections.push(
      "If `oauthToken` is omitted, the provider reads `DROPBOX_OAUTH_TOKEN` at request time."
    );
    sections.push(
      "The access token is only sent in the `Authorization: Bearer ...` header."
    );
    sections.push("");
    sections.push(
      "`oauth2.token` exchanges an authorization code (with an optional PKCE `code_verifier`) or a refresh token for an access token. It requires the `clientId` option, adds `clientSecret` when set, and posts the grant as a form body to `oauthBaseURL` (default `https://api.dropboxapi.com`)."
    );
    sections.push("");
  }

  if (providerName === "x") {
    sections.push(renderXSetup());
    sections.push(renderXExample());
  }

  if (providerName === "binance") {
    sections.push(renderBinancePublicDataGuide());
  }

  if (providerName === "thesportsdb") {
    sections.push(renderTheSportsDBAuthGuide());
    sections.push(renderTheSportsDBOperationalNotes());
  }

  if (providerName === "openligadb") {
    sections.push(renderOpenLigaDBExample());
  }

  if (providerName === "thesportsdb") {
    sections.push(renderTheSportsDBSearchExample());
    sections.push(renderTheSportsDBPlayerExample());
  }

  if (providerName === "openf1") {
    sections.push(renderOpenF1Example());
  }

  if (providerName === "machgen") {
    sections.push(
      [
        "## Upload a local video",
        "",
        "Use the SDK with a `Blob` and an explicit nonempty filename. CLI JSON",
        "cannot carry a Blob; there is no upload file/path flag.",
        "",
        "```ts",
        'import { readFileSync } from "node:fs";',
        'import { createMachGen } from "@apicity/machgen";',
        "const machgen = createMachGen({ timeout: 120000 });",
        "const upload = await machgen.api.v0.upload({",
        '  file: new Blob([readFileSync("clip.mp4")], { type: "video/mp4" }),',
        '  filename: "clip.mp4",',
        "});",
        'const source = "@input/" + upload.artifact_path;',
        "// Use source in src_video_urls for a later quote or generation request.",
        "```",
        "",
        "Upload only media you own or have permission to use. Upload creates an",
        "owned input reference; it does not start generation. Prefix the returned",
        "`artifact_path` exactly once with `@input/`. Optional `duration_secs`,",
        "`fps` and `frame_count` metadata may be absent or null.",
        "",
        "This endpoint supports small multipart uploads. Upstream H3/Wan docs",
        "say 50 MB, but the official Python client switches away from multipart",
        "above 32 MiB; stay comfortably below 32 MiB. Larger/direct/resumable",
        "uploads are outside this SDK method. Upload pricing is unconfirmed.",
        "",
        "The default timeout remains 30 seconds. Set an explicit upload timeout",
        "as above when needed, and pass an AbortSignal as the second argument.",
        "Blob.type supplies the MIME type, falling back to application/octet-stream.",
        "",
      ].join("\n")
    );
    sections.push(renderMachgenVideoModels());
  }

  if (providerName === "simplefunctions") {
    sections.push(renderSimpleFunctionsPublicMarketGuide());
    sections.push(renderSimpleFunctionsAuthenticatedGuide());
  }

  if (providerName === "thesportsdb") {
    sections.push(renderTheSportsDBLookupGuide());
  }

  if (providerName === "xai") {
    sections.push(renderXaiExample());
    sections.push(renderXaiImagineFilesIntegration());
    sections.push(renderXaiFilesPublicUrls());
    sections.push(renderXaiRealtimeServerTransport());
    sections.push(renderXaiSttServerTransport());
  }

  if (providerName === "alibaba") {
    sections.push(renderAlibabaExample());
    sections.push(renderAlibabaSpeechRecognition());
    sections.push(renderAlibabaInferenceServerTransport());
    sections.push(renderAlibabaRealtimeServerTransport());
    sections.push(renderAlibabaLiveServerTransport());
  }

  if (providerName === "google") {
    sections.push(renderGoogleLiveServerTransport());
  }

  if (providerName === "anthropic") {
    sections.push(renderAnthropicExample());
  }

  if (providerName === "elevenlabs") {
    sections.push(renderElevenlabsExample());
    sections.push(renderElevenLabsSpeechToTextRealtimeTransport());
    sections.push(renderElevenLabsConvaiRealtimeTransport());
  }

  if (providerName === "fal") {
    sections.push(renderFalExample());
    sections.push(renderFalRealtimeServerTransport());
  }

  if (providerName === "fireworks") {
    sections.push(renderFireworksExample());
  }

  if (providerName === "free-media-upload") {
    sections.push(renderFreeExample());
  }

  if (providerName === "kie") {
    sections.push(renderKieExample());
  }

  if (providerName === "meta") {
    sections.push(renderIgSetup());
    sections.push(renderIgExample());
  }

  if (providerName === "telegram") {
    sections.push(renderTelegramSetup());
  }

  if (providerName === "quo") {
    sections.push(renderQuoExample());
  }

  if (providerName === "openligadb") {
    sections.push(renderOpenLigaDBDiscoveryGuide());
    sections.push(renderOpenLigaDBOperationalNotes());
  }

  if (providerName === "polymarket") {
    sections.push(
      "## Unsupported Upstream Paths",
      "",
      [
        "The current Polymarket OpenAPI specs mark some paths as",
        "`x-excluded`; `@apicity/polymarket` intentionally does not expose",
        "wrappers for those unsupported surfaces. That includes Gamma",
        "administrative/private paths such as team detail, event",
        "pagination/results/comment-count, market information and abridged",
        "POST endpoints, series summaries, and private profile lookups, plus",
        "Data `/revisions` and `/other`.",
      ].join(" "),
      ""
    );
  }

  if (providerName === "b2") {
    sections.push(
      "`@apicity/b2` bundles its S3-compatible signing, transport, response parsing, and schemas locally while exposing only Backblaze-supported calls.",
      ""
    );
  }

  const apiReference = renderApiReference(providerName, endpoints);
  sections.push(apiReference.text);

  if (showMiddleware) {
    const variable = providerVariable(providerName);
    const sample = MIDDLEWARE_SAMPLE_CALLS[providerName] ?? {
      name: "models",
      path: "get.v1.models",
    };
    sections.push("## Middleware");
    sections.push("");
    sections.push("```typescript");
    sections.push(`import { ${factory}, withRetry } from "${pkgName}";`);
    sections.push("");
    sections.push(
      noAuth
        ? `const ${variable} = ${factory}();`
        : `const ${variable} = ${factory}({ ${authField}: process.env.${envKey}! });`
    );
    sections.push(
      `const ${sample.name} = withRetry(${variable}.${sample.path}, { retries: 3 });`
    );
    sections.push("```");
    sections.push("");
  }

  if (providerName === "xai") {
    sections.push(renderXaiRateLimiting());
  }

  sections.push(
    "Part of the [apicity](https://github.com/justintanner/apicity) monorepo."
  );
  sections.push("");
  sections.push("## License");
  sections.push("");
  sections.push("MIT — see [LICENSE](LICENSE).");
  sections.push("");

  return {
    readme: sections.join("\n"),
    renderedCount: apiReference.renderedCount,
  };
}

// Pure: renders a provider's README and reports how many endpoints it
// documents, without touching disk. Both the write path and --check go
// through this, and the count is threaded out of the single
// `resolveEndpointLabels` call that produced the README header — so neither
// the bytes nor the count can drift.
export async function renderProviderReadme(providerName, endpointsByProvider) {
  const providerDir = path.join(
    REPO_ROOT,
    "packages",
    "provider",
    providerName
  );
  const readmePath = path.join(providerDir, "README.md");
  const endpoints = endpointsByProvider.get(providerName) ?? [];
  const { readme, renderedCount } = await generateReadme(
    providerDir,
    providerName,
    endpoints
  );
  return { readmePath, readme, renderedCount };
}

async function regenerate(providerName, endpointsByProvider) {
  const { readmePath, readme, renderedCount } = await renderProviderReadme(
    providerName,
    endpointsByProvider
  );
  await fs.writeFile(readmePath, readme, "utf8");
  console.log(
    `✅ Generated ${path.relative(REPO_ROOT, readmePath)} (${renderedCount} endpoints)`
  );
}

// Drift mode: compare the committed README against freshly rendered output and
// write nothing. Mirrors `gen:shared:check` (scripts/sync-shared-src.mjs) so
// both drift gates report the same way. A missing README is stale, not a crash.
async function checkProviderReadme(providerName, endpointsByProvider) {
  const { readmePath, readme } = await renderProviderReadme(
    providerName,
    endpointsByProvider
  );
  let current = null;
  try {
    current = await fs.readFile(readmePath, "utf8");
  } catch (error) {
    if (!error || error.code !== "ENOENT") throw error;
  }
  return current === readme ? null : path.relative(REPO_ROOT, readmePath);
}

const KNOWN_FLAGS = new Set(["--check"]);

export async function main(argv = process.argv.slice(2)) {
  // `pnpm run doc-gen -- --check` forwards the bare `--` separator through to
  // argv, so drop it before classifying — otherwise the unknown-flag guard
  // below rejects pnpm's own passthrough syntax.
  const args = argv.filter((a) => a !== "--");
  const flags = args.filter((a) => a.startsWith("--"));
  const positional = args.filter((a) => !a.startsWith("--"));

  const unknown = flags.filter((f) => !KNOWN_FLAGS.has(f));
  if (unknown.length > 0) {
    console.error(`Unknown flag(s): ${unknown.join(", ")}`);
    console.error("Usage: node scripts/doc-gen.mjs [--check] [<provider>]");
    process.exitCode = 1;
    return;
  }

  const check = flags.includes("--check");
  const endpointsByProvider = await collectEndpointsByProvider();

  // In both modes and before anything renders: a README regenerated without a
  // stale key's note would pass its own drift check.
  try {
    assertEndpointNotesMatch(endpointsByProvider);
  } catch (error) {
    console.error(`❌ ${error.message}`);
    process.exitCode = 1;
    return;
  }

  let providers;
  if (positional.length === 0) {
    providers = [
      ...new Set([...PROVIDERS.map((p) => p.name), ...TSV_ONLY_PROVIDERS]),
    ];
  } else {
    const raw = positional[0];
    const providerName = raw.startsWith("packages/")
      ? path.basename(path.resolve(raw))
      : raw;
    providers = [providerName];
  }

  const stale = [];
  let failed = false;

  for (const name of providers) {
    try {
      if (check) {
        const stalePath = await checkProviderReadme(name, endpointsByProvider);
        if (stalePath) stale.push(stalePath);
      } else {
        await regenerate(name, endpointsByProvider);
      }
    } catch (error) {
      console.error(`❌ Error generating docs for ${name}: ${error.message}`);
      process.exitCode = 1;
      failed = true;
    }
  }

  if (!failed) {
    try {
      const frontierStale = await syncFrontierDoc({ check });
      if (frontierStale) stale.push(frontierStale);
    } catch (error) {
      console.error(`❌ Frontier models: ${error.message}`);
      process.exitCode = 1;
      failed = true;
    }
  }

  if (!check) {
    if (!failed) {
      console.log("✅ Generated docs/frontier.md");
    }
    return;
  }

  if (stale.length > 0) {
    for (const stalePath of stale) {
      console.error(`stale: ${stalePath}`);
    }
    console.error("Run `pnpm run doc-gen` and commit the result.");
    process.exitCode = 1;
    return;
  }

  if (!failed) {
    console.log("Generated provider READMEs are up to date.");
  }
}

if (process.argv[1] === __filename) {
  main();
}
