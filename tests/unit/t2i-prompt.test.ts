import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { REPO_ROOT } from "../../scripts/lib/provider-inventory.mjs";
import {
  DEFAULT_LLM_MODELS,
  DEFAULT_MAX_CHARS,
  LEGACY_BOILERPLATE_PROMPTS,
  LLM_PROVIDER_ORDER,
  buildApicityLlmRequest,
  buildStep1Messages,
  buildStep2Messages,
  collectCodebaseContext,
  collectExistingT2iPrompts,
  enforcePromptBudget,
  extractJsonObject,
  extractLlmResponseText,
  formatDossierMarkdown,
  parseTsv,
  runTwoStepT2iPrompt,
} from "../../scripts/lib/t2i-prompt.mjs";

describe("t2i HAR prompt 2-step generator library", () => {
  it("parses TSV rows cleanly", () => {
    const rows = parseTsv(
      "provider\tdotPath\tmethod\nfal\tnanoBanana3.textToImage\tPOST\n\nopenai\tv1.images.generations\tPOST\n"
    );
    expect(rows).toEqual([
      {
        provider: "fal",
        dotPath: "nanoBanana3.textToImage",
        method: "POST",
      },
      {
        provider: "openai",
        dotPath: "v1.images.generations",
        method: "POST",
      },
    ]);
  });

  it("collects verified real metrics for the entire codebase", () => {
    const ctx = collectCodebaseContext(REPO_ROOT, { scope: "codebase" });
    expect(ctx.resolvedScope).toBe("codebase");
    expect(ctx.provider).toBeNull();
    expect(ctx.codebase.apiProviderCount).toBeGreaterThanOrEqual(30);
    expect(ctx.codebase.totalEndpoints).toBeGreaterThan(1500);
    expect(ctx.codebase.totalHarRecordings).toBeGreaterThan(500);
    expect(ctx.codebase.frontier.boardCount).toBeGreaterThanOrEqual(10);
    expect(ctx.codebase.frontier.totalBridges).toBeGreaterThan(100);
    expect(ctx.codebase.sharedHelpers).toContain("transport.ts");
  });

  it("collects detailed module, namespace, billing, and HAR metrics for a provider", () => {
    const ctx = collectCodebaseContext(REPO_ROOT, {
      provider: "fal",
      model: "nano-banana-3",
      endpoint: "nanoBanana3.textToImage",
    });
    expect(ctx.resolvedScope).toBe("provider-in-codebase");
    expect(ctx.provider).not.toBeNull();
    expect(ctx.provider?.name).toBe("fal");
    expect(ctx.provider?.endpointCount).toBeGreaterThan(200);
    expect(ctx.provider?.harRecordings).toBeGreaterThan(50);
    expect(ctx.provider?.topNamespaces.length).toBeGreaterThan(0);
    expect(ctx.provider?.source?.packageName).toBe("@apicity/fal");
    expect(ctx.codebase.frontier.providerBoards.length).toBeGreaterThan(0);

    const dossier = formatDossierMarkdown(ctx);
    expect(dossier).toContain("# Apicity Codebase Dossier");
    expect(dossier).toContain("## Target Provider: `fal`");
    expect(dossier).toContain("nano-banana-3");
    expect(dossier).toContain(LEGACY_BOILERPLATE_PROMPTS[0]);
  });

  it("rejects unknown providers and invalid scope combinations", () => {
    expect(() =>
      collectCodebaseContext(REPO_ROOT, {
        provider: "nonexistent-provider-xyz",
      })
    ).toThrow(/Unknown provider/);
    expect(() =>
      collectCodebaseContext(REPO_ROOT, {
        scope: "invalid" as unknown as "auto",
      })
    ).toThrow(/Invalid --scope/);
    expect(() =>
      collectCodebaseContext(REPO_ROOT, { scope: "provider" })
    ).toThrow(/requires --provider/);
  });

  it("scans existing T2I integration prompts and counts legacy boilerplate", () => {
    const found = collectExistingT2iPrompts(REPO_ROOT, { provider: "fal" });
    expect(found.boilerplateCount).toBeGreaterThan(0);
    for (const item of [...found.providerPrompts, ...found.codebasePrompts]) {
      expect(
        LEGACY_BOILERPLATE_PROMPTS.map((p) => p.toLowerCase())
      ).not.toContain(item.prompt.toLowerCase());
    }
  });

  it("parses JSON objects from raw, fenced, and prose-wrapped LLM outputs", () => {
    expect(extractJsonObject('{"a":1,"b":"ok"}')).toEqual({ a: 1, b: "ok" });
    expect(
      extractJsonObject('Here is the JSON:\n```json\n{"title":"Atlas"}\n```')
    ).toEqual({ title: "Atlas" });
    expect(
      extractJsonObject('Sure! {"prompt":"3D landscape"} Thanks.')
    ).toEqual({ prompt: "3D landscape" });
    expect(() => extractJsonObject("")).toThrow(/empty response/);
    expect(() => extractJsonObject("no json here")).toThrow(
      /Could not parse a JSON object/
    );
  });

  it("builds apicity CLI requests and extracts responses for every supported LLM provider", () => {
    for (const llmProvider of LLM_PROVIDER_ORDER) {
      const req = buildApicityLlmRequest({
        llmProvider,
        system: "sys",
        user: "usr",
        timeoutMs: 60000,
      });
      expect(req.args[0]).toBe(llmProvider);
      expect(req.args).toContain("--json");
      expect(req.args).toContain("60000");
      expect(
        DEFAULT_LLM_MODELS[llmProvider as keyof typeof DEFAULT_LLM_MODELS]
      ).toBeTruthy();
    }

    expect(() =>
      buildApicityLlmRequest({
        llmProvider: "unsupported",
        system: "sys",
        user: "usr",
      })
    ).toThrow(/Unsupported --llm/);

    expect(
      extractLlmResponseText("anthropic", {
        content: [{ type: "text", text: '{"ok":true}' }],
      })
    ).toBe('{"ok":true}');
    expect(
      extractLlmResponseText("openai", {
        choices: [{ message: { content: '{"ok":true}' } }],
      })
    ).toBe('{"ok":true}');
    expect(
      extractLlmResponseText("xai", {
        choices: [{ message: { content: '{"ok":true}' } }],
      })
    ).toBe('{"ok":true}');
    expect(
      extractLlmResponseText("google", {
        candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
      })
    ).toBe('{"ok":true}');

    expect(() =>
      extractLlmResponseText("anthropic", {
        stop_reason: "max_tokens",
        content: [{ type: "text", text: '{"partial":' }],
      })
    ).toThrow(/truncated/);
  });

  it("enforces prompt character budgets on clean boundaries", () => {
    const short = enforcePromptBudget("  A crisp   3D diorama.  ", 100);
    expect(short).toEqual({
      prompt: "A crisp 3D diorama.",
      truncated: false,
    });

    const longPrompt =
      "An isometric 3D diorama of the fal module highlands in warm studio daylight. " +
      "Tall ivory towers mark the top endpoint namespaces across the ridge. " +
      "Extra trailing words that push past the hard character budget.";
    const clamped = enforcePromptBudget(longPrompt, 160);
    expect(clamped.truncated).toBe(true);
    expect(clamped.prompt.length).toBeLessThanOrEqual(160);
    expect(clamped.prompt.endsWith(".")).toBe(true);
  });

  it("executes the full 2-step LLM workflow deterministically", async () => {
    const ctx = collectCodebaseContext(REPO_ROOT, {
      provider: "wavespeed",
      model: "nano-banana-3",
    });
    const calls: Array<{ step: 1 | 2; system: string; user: string }> = [];

    const result = await runTwoStepT2iPrompt({
      context: ctx,
      maxChars: 500,
      direction: "coastal elevation model",
      callLlm: async (req) => {
        calls.push(req);
        if (req.step === 1) {
          return JSON.stringify({
            candidates: [
              {
                title: "WAVESPEED COASTAL DELTA",
                visualMetaphor: "3D coastal topographic bathymetry",
                usefulness: "Shows WaveSpeed frontier bridge density",
              },
            ],
            selectedIndex: 0,
            selected: {
              title: "WAVESPEED COASTAL DELTA",
              subtitle: "150 ENDPOINTS · FRONTIER SUPPLY HUB",
              visualMetaphor: "3D coastal elevation relief",
              paletteAndLighting: "Deep teal water and warm brass markers",
              cameraAngle: "45-degree isometric aerial",
              usefulness:
                "Maps WaveSpeed model families against frontier boards",
              landmarks: ["api.v3 lighthouse", "google/nano-banana-3 pier"],
              verifiedMetrics: ["150 endpoints"],
            },
          });
        }
        return JSON.stringify({
          title: "WAVESPEED COASTAL DELTA",
          conceptSummary:
            "3D coastal elevation map of WaveSpeed namespaces and frontier links.",
          prompt:
            "Isometric 3D coastal topographic relief of the @apicity/wavespeed archipelago at dusk, brass beacons marking major api.v3 namespaces and 150 endpoints connected to frontier peaks, clean technical typography title 'WAVESPEED COASTAL DELTA'.",
        });
      },
    });

    expect(calls).toHaveLength(2);
    expect(calls[0].step).toBe(1);
    expect(calls[0].user).toContain("## Target Provider: `wavespeed`");
    expect(calls[0].user).toContain("coastal elevation model");
    expect(calls[1].step).toBe(2);
    expect(calls[1].user).toContain("WAVESPEED COASTAL DELTA");
    expect(calls[1].system).toContain("at most 500 characters");

    expect(result.title).toBe("WAVESPEED COASTAL DELTA");
    expect(result.charCount).toBeLessThanOrEqual(500);
    expect(result.truncated).toBe(false);
    expect(result.prompt).toContain("@apicity/wavespeed");
  });

  it("builds Step 1 and Step 2 prompt payloads cleanly", () => {
    const ctx = collectCodebaseContext(REPO_ROOT, { scope: "codebase" });
    const step1 = buildStep1Messages(ctx);
    expect(step1.system).toContain("Step 1 of a 2-step workflow");
    expect(step1.user).toContain("entire Apicity monorepo");

    const step2 = buildStep2Messages(
      ctx,
      { selected: { title: "TEST ATLAS" } },
      { maxChars: DEFAULT_MAX_CHARS }
    );
    expect(step2.system).toContain("Step 2 of a 2-step workflow");
    expect(step2.system).toContain(String(DEFAULT_MAX_CHARS));
    expect(step2.user).toContain("TEST ATLAS");
  });

  it("supports offline --context-only --json and --help in the CLI script", () => {
    const scriptPath = path.join(REPO_ROOT, "scripts", "gen-t2i-prompt.mjs");
    const help = spawnSync(process.execPath, [scriptPath, "--help"], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    });
    expect(help.status).toBe(0);
    expect(help.stdout).toContain("gen:t2i-prompt");

    const offline = spawnSync(
      process.execPath,
      [
        scriptPath,
        "--provider",
        "fal",
        "--model",
        "nano-banana-3",
        "--context-only",
        "--json",
      ],
      {
        cwd: REPO_ROOT,
        encoding: "utf8",
      }
    );
    expect(offline.status).toBe(0);
    const parsed = JSON.parse(offline.stdout);
    expect(parsed.mode).toBe("context-only");
    expect(parsed.context.provider.name).toBe("fal");
    expect(parsed.step1.system).toContain("Step 1");
  });

  it("documents the 2-step T2I HAR prompt policy in CLAUDE.md and AGENTS.md", () => {
    const claude = fs.readFileSync(
      path.join(REPO_ROOT, ".claude", "CLAUDE.md"),
      "utf8"
    );
    const agents = fs.readFileSync(path.join(REPO_ROOT, "AGENTS.md"), "utf8");
    for (const doc of [claude, agents]) {
      expect(doc).toContain("gen:t2i-prompt");
      expect(doc).toMatch(/2-step LLM/i);
      expect(doc).toMatch(/3D landscape/i);
    }
  });
});
