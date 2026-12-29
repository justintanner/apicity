#!/usr/bin/env node
/**
 * Verify every endpoint in every provider factory has the two-line URL comment:
 *
 *   // <METHOD> <fullUrl>
 *   // Docs: <docsUrl>
 *
 * Exits non-zero if any endpoint is missing the comment, has malformed lines,
 * has a docs URL whose hostname isn't on the per-provider allow-list, or sends
 * another HTTP method than the one it is filed under.
 *
 * Usage:
 *   node scripts/check-endpoint-comments.mjs [--provider openai]
 */
import {
  loadProject,
  walkAllEndpoints,
  PROVIDERS,
  TSV_ONLY_PROVIDERS,
} from "./lib/endpoint-walk.mjs";
import { isInternalOverloadName, urlPlaceholders } from "./lib/call-shapes.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TSV_PATH = path.join(__dirname, "endpoint-docs.tsv");

// Per-provider allow-list of hostnames that may appear in `// Docs:` lines.
// Keeps reviewers from accidentally pasting e.g. an openai docs URL onto an
// xai endpoint. Populated as specific docs URLs are filled in.
const DOCS_HOSTNAME_ALLOWLIST = {
  zaicoding: ["docs.z.ai"],
  openai: ["platform.openai.com", "developers.openai.com"],
  xai: ["docs.x.ai"],
  anthropic: ["docs.anthropic.com", "docs.claude.com"],
  fireworks: ["docs.fireworks.ai", "fireworks.ai"],
  fal: ["docs.fal.ai", "fal.ai"],
  kie: ["docs.kie.ai", "kie.ai"],
  kimicoding: ["platform.moonshot.ai", "platform.moonshot.cn", "www.kimi.com"],
  google: ["docs.cloud.google.com", "cloud.google.com"],
  googleflow: ["useapi.net"],
  alibaba: [
    "help.aliyun.com",
    "bailian.console.aliyun.com",
    "dashscope.console.aliyun.com",
    "www.alibabacloud.com",
  ],
  binance: ["developers.binance.com"],
  dropbox: ["www.dropbox.com"],
  openligadb: ["api.openligadb.de", "github.com"],
  openf1: ["openf1.org"],
  s3: ["docs.aws.amazon.com"],
  "free-media-upload": [
    "tmpfiles.org",
    "uguu.se",
    "catbox.moe",
    "litterbox.catbox.moe",
    "gofile.io",
    "filebin.net",
    "temp.sh",
    "tmpfile.link",
  ],
  elevenlabs: ["elevenlabs.io"],
  x: ["docs.x.com"],
  meta: ["developers.facebook.com"],
  polymarket: ["docs.polymarket.com"],
  youtube: ["developers.google.com", "github.com"],
  telegram: ["core.telegram.org"],
  machgen: ["www.machgen.ai"],
  quo: ["www.quo.com"],
  dolthub: ["www.dolthub.com", "dolthub.com"],
  simplefunctions: ["docs.simplefunctions.dev"],
  thesportsdb: ["www.thesportsdb.com", "thedatadb.readme.io"],
  endless: ["endless.app"],
  "tiktok-creative-center": ["ads.tiktok.com"],
  omkar: ["www.omkar.cloud"],
  wavespeed: ["wavespeed.ai"],
  nunchux: ["docs.nunchux.ai"],
  agnes: ["wiki.agnes-ai.com"],
  bach: ["www.bach.art"],
  firecrawl: ["docs.firecrawl.dev"],
  flow2api: ["github.com"],
};

// A WebSocket leaf is commented `// WS wss://…`; every other leaf names an
// HTTP method and an http(s) URL.
const METHOD_LINE_RE =
  /^\s*\/\/\s+(?:(GET|POST|PUT|DELETE|PATCH|HEAD)\s+(https?:\/\/\S+)|(WS)\s+(wss:\/\/\S+))\s*$/;
const DOCS_LINE_RE = /^\s*\/\/\s+Docs:\s+(https?:\/\/\S+)\s*$/;

const VALID_HTTP_METHODS = new Set([
  "GET",
  "POST",
  "PUT",
  "DELETE",
  "PATCH",
  "HEAD",
]);
const HTTP_URL_RE = /^https?:\/\/\S+$/;
const WS_URL_RE = /^wss:\/\/\S+$/;

/**
 * Parse the first line of an endpoint's 2-line URL comment.
 *
 * Accepts HTTP verbs paired with `http(s)://` URLs and `WS` paired with
 * `wss://` URLs; returns `null` for any other pairing or syntax.
 *
 * @param {string} line
 * @returns {{ method: string, url: string } | null}
 */
export function parseMethodCommentLine(line) {
  const match = line.match(METHOD_LINE_RE);
  if (!match) return null;
  return {
    method: match[1] ?? match[3],
    url: match[2] ?? match[4],
  };
}

/**
 * Parse the two-line URL + Docs comment immediately above an endpoint anchor.
 *
 * @param {import("ts-morph").Node | null | undefined} node
 * @returns {{ method: string, url: string, docsUrl: string } | null}
 */
export function parseEndpointComment(node) {
  if (!node) return null;
  const leading = getLeadingCommentLines(node);
  const lastTwo = leading.slice(-2);
  if (lastTwo.length < 2) return null;
  const parsedMethod = parseMethodCommentLine(lastTwo[0]);
  const docsMatch = lastTwo[1].match(DOCS_LINE_RE);
  if (!parsedMethod || !docsMatch) return null;
  return {
    method: parsedMethod.method,
    url: parsedMethod.url,
    docsUrl: docsMatch[1],
  };
}

/**
 * Validate `scripts/endpoint-docs.tsv` rows so no catalog row can ship with
 * `?`, an empty/unknown method, or an invalid/mismatched URL.
 *
 * @param {string} tsvText
 * @param {string[]} [providers]
 * @returns {string[]}
 */
export function validateCatalogTsv(tsvText, providers = []) {
  const filter = providers.length > 0 ? new Set(providers) : null;
  const lines = tsvText.split("\n");
  const errors = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const [provider = "", dotPath = "", method = "", fullUrl = ""] =
      line.split("\t");
    if (filter && !filter.has(provider)) continue;

    const location = `scripts/endpoint-docs.tsv:${i + 1}`;
    const label = `${provider}.${dotPath}`;

    if (method === "WS") {
      if (!WS_URL_RE.test(fullUrl)) {
        errors.push(
          `${location}: ${label}: WS catalog row must have a wss:// URL — got: ${JSON.stringify(fullUrl)}`
        );
      }
      continue;
    }

    if (!VALID_HTTP_METHODS.has(method)) {
      errors.push(
        `${location}: ${label}: invalid or missing catalog method — got: ${JSON.stringify(method)}`
      );
    }
    if (!HTTP_URL_RE.test(fullUrl)) {
      errors.push(
        `${location}: ${label}: invalid or missing catalog URL — got: ${JSON.stringify(fullUrl)}`
      );
    }
  }

  return errors;
}

/**
 * Return any `{placeholder}` names in a comment URL that look like internal
 * TypeScript overload parameters (`idOrOpts`, `paramsOrIdOrSignal`, etc.).
 *
 * @param {string} url
 * @returns {string[]}
 */
export function findInternalOverloadPlaceholders(url) {
  return urlPlaceholders(url).filter(isInternalOverloadName);
}

// Calls filed under one HTTP method that send another, each with the reason it
// is right. A call filed under GET must send GET: fal's
// `get.v1.models.requests.payloads` sent DELETE, and this check took its method
// from the name alone (ac-1fu8xu).
const SENDS_ANOTHER_METHOD = {
  "fireworks inference.v1.accounts.apiKeys.delete":
    "Fireworks deletes a key with POST .../apiKeys:delete",
  "fireworks post.inference.v1.accounts.users.update":
    "older name of patch.inference.v1.accounts.users.update",
};

/**
 * Say how the method an endpoint is filed under differs from the one its body
 * sends, or return `null` when they agree, when the body's method cannot be
 * read, or when the difference is a listed one.
 *
 * @param {{ provider: string, fullDotPath: string, method: string | null, bodyMethod: string | null }} endpoint
 * @returns {string | null}
 */
export function findMethodMismatch(endpoint) {
  const { provider, fullDotPath, method, bodyMethod } = endpoint;
  if (!method || !bodyMethod || method === bodyMethod) return null;
  if (Object.hasOwn(SENDS_ANOTHER_METHOD, `${provider} ${fullDotPath}`)) {
    return null;
  }
  return `filed under ${method} as ${fullDotPath} but sends ${bodyMethod}`;
}

function parseArgs(argv) {
  const options = {
    providers: new Set(),
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      options.help = true;
      continue;
    }
    if (arg === "--provider" || arg === "--providers") {
      if (i + 1 >= argv.length) {
        throw new Error(`${arg} requires a comma-separated provider list`);
      }
      i++;
      addProviders(options.providers, argv[i]);
      continue;
    }
    if (arg.startsWith("--provider=") || arg.startsWith("--providers=")) {
      addProviders(options.providers, arg.slice(arg.indexOf("=") + 1));
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  validateProviders(options.providers);
  return options;
}

function addProviders(providers, value) {
  for (const provider of value.split(",")) {
    const normalized = provider.trim();
    if (normalized) providers.add(normalized);
  }
}

function validateProviders(providers) {
  const known = new Set([
    ...PROVIDERS.map((provider) => provider.name),
    ...TSV_ONLY_PROVIDERS,
  ]);
  const unknown = [...providers].filter((provider) => !known.has(provider));
  if (unknown.length) {
    throw new Error(
      `Unknown provider(s): ${unknown.join(", ")}. ` +
        `Known providers: ${[...known].join(", ")}`
    );
  }
}

function usage() {
  console.log(`Usage: node scripts/check-endpoint-comments.mjs [options]

  --provider <list>    Comma-separated provider filter, e.g. "openai,xai"
  --providers <list>   Alias for --provider
  --help, -h           Show this help`);
}

function getLeadingCommentLines(node) {
  const sourceFile = node.getSourceFile();
  const fullText = sourceFile.getFullText();
  const start = node.getStart(false);
  let lineStart = fullText.lastIndexOf("\n", start - 1) + 1;

  const lines = [];
  let cursor = lineStart;
  while (cursor > 0) {
    const prevLineEnd = cursor - 1;
    if (prevLineEnd <= 0) break;
    const prevLineStart = fullText.lastIndexOf("\n", prevLineEnd - 1) + 1;
    const lineText = fullText.slice(prevLineStart, prevLineEnd);
    const trimmed = lineText.trim();
    if (!trimmed.startsWith("//")) break;
    lines.unshift(lineText);
    cursor = prevLineStart;
  }
  return lines;
}

function hostnameOf(urlStr) {
  try {
    return new URL(urlStr).hostname;
  } catch {
    return null;
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    usage();
    return;
  }

  const providers = [...options.providers];
  const project = loadProject(providers);
  const errors = [];
  let total = 0;
  const seen = new Set();

  for await (const ep of walkAllEndpoints(project, { providers })) {
    // Dedup by the node we'd attach a comment to (definition anchor)
    const anchor = ep.commentNode ?? ep.propNode;
    const nodeKey = anchor
      ? `${anchor.getSourceFile().getFilePath()}:${anchor.getStart()}`
      : `${ep.file}:${ep.fullDotPath}:${ep.method}`;
    if (seen.has(nodeKey)) continue;
    seen.add(nodeKey);
    total++;
    const relFile = path.relative(process.cwd(), ep.file);
    const label = `${ep.provider}.${ep.dotPath} (${ep.method ?? "?"})`;

    if (!anchor) {
      errors.push(
        `${relFile}: ${label}: unable to locate definition anchor for comment check`
      );
      continue;
    }

    const leading = getLeadingCommentLines(anchor);
    // Take the last two leading comment lines (the ones immediately above the node).
    const lastTwo = leading.slice(-2);
    if (lastTwo.length < 2) {
      errors.push(
        `${relFile}: ${label}: missing 2-line URL comment above the endpoint`
      );
      continue;
    }
    const [methodLine, docsLine] = lastTwo;
    const parsedMethod = parseMethodCommentLine(methodLine);
    const docsMatch = docsLine.match(DOCS_LINE_RE);
    if (!parsedMethod) {
      errors.push(
        `${relFile}: ${label}: first comment line must match \`// <METHOD> <url>\` — got: ${methodLine.trim()}`
      );
      continue;
    }
    if (!docsMatch) {
      errors.push(
        `${relFile}: ${label}: second comment line must match \`// Docs: <url>\` — got: ${docsLine.trim()}`
      );
      continue;
    }
    const { method: commentMethod, url: commentUrl } = parsedMethod;
    const [, commentDocs] = docsMatch;

    const mismatch = findMethodMismatch(ep);
    if (mismatch) errors.push(`${relFile}: ${label}: ${mismatch}`);
    if (ep.method && commentMethod !== ep.method) {
      errors.push(
        `${relFile}: ${label}: comment method ${commentMethod} does not match code-derived ${ep.method}`
      );
    }
    if (ep.fullUrl && ep.fullUrl !== "?" && commentUrl !== ep.fullUrl) {
      errors.push(
        `${relFile}: ${label}: comment URL ${commentUrl} does not match code-derived ${ep.fullUrl}`
      );
    }
    const badPlaceholders = findInternalOverloadPlaceholders(commentUrl);
    if (badPlaceholders.length > 0) {
      errors.push(
        `${relFile}: ${label}: comment URL ${commentUrl} uses internal overload placeholder(s): ${badPlaceholders.join(", ")}`
      );
    }
    const allow = DOCS_HOSTNAME_ALLOWLIST[ep.provider] ?? [];
    const host = hostnameOf(commentDocs);
    if (allow.length && host && !allow.includes(host)) {
      errors.push(
        `${relFile}: ${label}: docs host ${host} not in allow-list for ${ep.provider} (${allow.join(", ")})`
      );
    }
  }

  if (fs.existsSync(TSV_PATH)) {
    const tsvText = fs.readFileSync(TSV_PATH, "utf8");
    errors.push(...validateCatalogTsv(tsvText, providers));
  }

  const providerLabel =
    providers.length > 0
      ? ` for ${providers.join(", ")}`
      : ` across ${PROVIDERS.length} providers`;

  if (errors.length) {
    for (const e of errors) console.error(e);
    console.error(
      `\n${errors.length} endpoint comment violation(s) across ${total} endpoints${providerLabel}.`
    );
    process.exit(1);
  }
  console.log(
    `Checked ${total} endpoints${providerLabel} — all have valid URL comments.`
  );
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
