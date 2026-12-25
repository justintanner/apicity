#!/usr/bin/env node
/**
 * Generate the T2I prompt of a new integration test: a technical sales
 * creative for Apicity, vertical (9:16) or square (1:1), grounded in the
 * codebase, using a 2-step LLM workflow via the `apicity` CLI.
 *
 * Step 1 reads the target provider (and/or the entire apicity codebase) plus
 * the T2I prompts already recorded, proposes three sales creatives for the
 * frame and selects the freshest.
 * Step 2 turns that creative into a single grounded T2I prompt respecting
 * `--max-chars`, ready to commit into a new `tests/integration/` file before
 * running `pnpm run dev:record`. The test asks its endpoint for the same
 * frame.
 *
 * Usage:
 *   pnpm run gen:t2i-prompt -- --provider fal --model nano-banana-3 --format 9:16
 *   pnpm run gen:t2i-prompt -- --scope codebase --format 1:1 --max-chars 1200
 *   pnpm run gen:t2i-prompt -- --provider wavespeed --context-only
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { REPO_ROOT } from "./lib/provider-inventory.mjs";
import {
  DEFAULT_LLM_MODELS,
  DEFAULT_MAX_CHARS,
  LLM_PROVIDER_ORDER,
  T2I_FORMATS,
  buildApicityLlmRequest,
  buildStep1Messages,
  collectCodebaseContext,
  extractLlmResponseText,
  formatDossierMarkdown,
  resolveT2iFormat,
  runTwoStepT2iPrompt,
} from "./lib/t2i-prompt.mjs";

const FORMAT_IDS = Object.keys(T2I_FORMATS).join(" | ");

const USAGE = `Usage: pnpm run gen:t2i-prompt -- [options]

  --provider <name>     Target provider package (e.g. fal, kie, wavespeed, openai, machgen)
  --model <id>          Target T2I model id being tested (optional context)
  --endpoint <dotPath>  Target endpoint dotPath being tested (optional context)
  --scope <mode>        auto (default) | provider | codebase
  --format <frame>      ${FORMAT_IDS}: the frame of the sales creative. Required
                        for a generation; take the one the provider has fewer
                        T2I recordings in, and ask the endpoint for the same.
  --max-chars <n>       Maximum prompt length in characters (default: ${DEFAULT_MAX_CHARS})
  --direction <text>    Optional extra sales angle or visual constraint
  --llm <provider>      LLM provider for the 2-step call: ${LLM_PROVIDER_ORDER.join(" | ")}
                        Default: first configured provider via \`apicity providers --json\`.
  --llm-model <id>      Override the LLM model id used for the 2-step call
  --timeout <ms>        Per-LLM-call timeout in ms (default: 120000)
  --context-only        Offline mode: print the codebase/provider dossier and Step 1
                        prompt without making any LLM API calls
  --json                Output machine-readable JSON
  --help, -h            Print this message`;

function parseArgs(argv) {
  const opts = {
    provider: undefined,
    model: undefined,
    endpoint: undefined,
    scope: "auto",
    format: undefined,
    maxChars: DEFAULT_MAX_CHARS,
    direction: undefined,
    llm: undefined,
    llmModel: undefined,
    timeoutMs: 120000,
    contextOnly: false,
    json: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--") continue;
    if (arg === "--help" || arg === "-h") {
      opts.help = true;
      continue;
    }
    if (arg === "--context-only") {
      opts.contextOnly = true;
      continue;
    }
    if (arg === "--json") {
      opts.json = true;
      continue;
    }
    const next = argv[i + 1];
    if (
      [
        "--provider",
        "--model",
        "--endpoint",
        "--scope",
        "--format",
        "--max-chars",
        "--direction",
        "--llm",
        "--llm-model",
        "--timeout",
      ].includes(arg)
    ) {
      if (next === undefined || next.startsWith("-")) {
        throw new Error(`Missing value for ${arg}.`);
      }
      i += 1;
      if (arg === "--provider") opts.provider = next;
      else if (arg === "--model") opts.model = next;
      else if (arg === "--endpoint") opts.endpoint = next;
      else if (arg === "--scope") opts.scope = next;
      else if (arg === "--format") opts.format = resolveT2iFormat(next).id;
      else if (arg === "--direction") opts.direction = next;
      else if (arg === "--llm") opts.llm = next;
      else if (arg === "--llm-model") opts.llmModel = next;
      else if (arg === "--max-chars") {
        const parsed = Number(next);
        if (!Number.isInteger(parsed) || parsed < 200) {
          throw new Error("--max-chars must be an integer >= 200.");
        }
        opts.maxChars = parsed;
      } else if (arg === "--timeout") {
        const parsed = Number(next);
        if (!Number.isFinite(parsed) || parsed <= 0) {
          throw new Error(
            "--timeout must be a positive number of milliseconds."
          );
        }
        opts.timeoutMs = parsed;
      }
      continue;
    }
    throw new Error(`Unknown option: ${arg}`);
  }
  return opts;
}

function resolveApicityCommand() {
  const localBin = path.join(
    REPO_ROOT,
    "packages",
    "cli",
    "dist",
    "src",
    "bin.js"
  );
  if (fs.existsSync(localBin)) {
    return { cmd: process.execPath, prefixArgs: [localBin] };
  }
  return { cmd: "apicity", prefixArgs: [] };
}

function runApicity(args, stdinJson) {
  const { cmd, prefixArgs } = resolveApicityCommand();
  const fullArgs = [...prefixArgs, ...args];
  if (stdinJson !== undefined) {
    fullArgs.push("--data", "-");
  }
  const result = spawnSync(cmd, fullArgs, {
    cwd: REPO_ROOT,
    encoding: "utf8",
    input: stdinJson !== undefined ? JSON.stringify(stdinJson) : undefined,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error) {
    throw new Error(
      `Failed to run apicity CLI (${cmd}): ${result.error.message}. Run \`pnpm run build:cli\` or install \`apicity\`.`
    );
  }
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || "").trim();
    throw new Error(
      `apicity exited with status ${result.status}${detail ? `: ${detail}` : ""}`
    );
  }
  const out = (result.stdout || "").trim();
  let envelope;
  try {
    envelope = JSON.parse(out);
  } catch {
    throw new Error(`apicity returned non-JSON output: ${out.slice(0, 200)}`);
  }
  if (!envelope.ok) {
    throw new Error(
      `apicity call failed (${envelope.code ?? "error"}): ${envelope.error ?? "unknown error"}`
    );
  }
  return envelope.data;
}

function resolveLlmProvider(requested) {
  if (requested) {
    if (!LLM_PROVIDER_ORDER.includes(requested)) {
      throw new Error(
        `Unsupported --llm "${requested}". Expected one of: ${LLM_PROVIDER_ORDER.join(", ")}.`
      );
    }
    return requested;
  }
  const providers = runApicity(["providers", "--json"]);
  const configured = new Set(
    (Array.isArray(providers) ? providers : [])
      .filter((p) => p && p.configured)
      .map((p) => p.provider)
  );
  for (const candidate of LLM_PROVIDER_ORDER) {
    if (configured.has(candidate)) return candidate;
  }
  throw new Error(
    `No supported LLM provider (${LLM_PROVIDER_ORDER.join(", ")}) is configured in apicity. Configure one or run with --context-only.`
  );
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(USAGE);
    process.exit(0);
  }

  const context = collectCodebaseContext(REPO_ROOT, {
    provider: opts.provider,
    model: opts.model,
    endpoint: opts.endpoint,
    scope: opts.scope,
  });

  if (opts.contextOnly) {
    const step1 = buildStep1Messages(context, {
      direction: opts.direction,
      format: opts.format,
    });
    if (opts.json) {
      console.log(
        JSON.stringify(
          {
            mode: "context-only",
            context,
            dossier: formatDossierMarkdown(context),
            step1,
          },
          null,
          2
        )
      );
    } else {
      console.log(formatDossierMarkdown(context));
    }
    process.exit(0);
  }

  if (opts.format === undefined) {
    throw new Error(
      `--format is required: ${FORMAT_IDS}. Take the frame the provider has fewer T2I recordings in.`
    );
  }
  const format = resolveT2iFormat(opts.format);

  const llmProvider = resolveLlmProvider(opts.llm);
  const llmModel = opts.llmModel ?? DEFAULT_LLM_MODELS[llmProvider];

  const previewReq = buildApicityLlmRequest({
    llmProvider,
    llmModel,
    system: "",
    user: "",
    timeoutMs: opts.timeoutMs,
  });
  console.error(
    `[gen:t2i-prompt] Running 2-step LLM prompt generation for a ${format.shape} sales creative via ${previewReq.endpointLabel} (model: ${llmModel}; paid, metered — 2 calls).`
  );

  const result = await runTwoStepT2iPrompt({
    context,
    maxChars: opts.maxChars,
    direction: opts.direction,
    format: format.id,
    callLlm: async ({ step, system, user }) => {
      console.error(`[gen:t2i-prompt] Step ${step}/2...`);
      const req = buildApicityLlmRequest({
        llmProvider,
        llmModel,
        system,
        user,
        timeoutMs: opts.timeoutMs,
      });
      const data = runApicity(req.args, req.payload);
      return extractLlmResponseText(llmProvider, data);
    },
  });

  for (const warning of result.warnings) {
    console.error(`[gen:t2i-prompt] Warning: ${warning}`);
  }

  if (opts.json) {
    console.log(
      JSON.stringify(
        {
          scope: context.resolvedScope,
          provider: context.target.provider,
          model: context.target.model,
          endpoint: context.target.endpoint,
          llmProvider,
          llmModel,
          ...result,
        },
        null,
        2
      )
    );
    return;
  }

  console.log(`Title: ${result.title}`);
  console.log(`Format: ${format.id} (${format.shape})`);
  console.log(`Summary: ${result.conceptSummary}`);
  console.log(
    `Length: ${result.charCount}/${opts.maxChars} chars${result.truncated ? " (clamped to budget)" : ""}`
  );
  console.log(`In-image text: ${result.copy.map((c) => `'${c}'`).join(", ")}`);
  console.log("");
  console.log(result.prompt);
}

main().catch((err) => {
  console.error(
    `gen:t2i-prompt error: ${err instanceof Error ? err.message : String(err)}`
  );
  process.exit(1);
});
