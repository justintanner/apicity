import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";

import { loadCatalog } from "../../packages/cli/src/catalog";
import type { CliWriter } from "../../packages/cli/src/envelope";
import { CliError } from "../../packages/cli/src/errors";
import { HELP_TOPICS, helpTopicText } from "../../packages/cli/src/help";
import { runMain } from "../../packages/cli/src/main";
import {
  describeEndpoint,
  listProviders,
  runCommands,
  runDescribe,
  runProviders,
  type ProviderLoader,
} from "../../packages/cli/src/discovery";
import { instantiateForIntrospection } from "../../packages/cli/src/discovery";
import {
  runSubprocess,
  SUBPROCESS_STDIO,
} from "../../packages/cli/src/subprocess";

// AC-07: the three discovery commands. None of them needs a credential, and
// only `describe` may touch a provider package — the import seam below is the
// half of the timing budget that a stopwatch cannot protect.

/** A home with nothing in it (ac-w7vzap F-10): `configured` reads it. */
function sandboxHome(): string {
  return mkdtempSync(join(tmpdir(), "apicity-discovery-home-"));
}

const EMPTY_ENV: NodeJS.ProcessEnv = { HOME: sandboxHome() };

interface Capture {
  writer: CliWriter;
  out: string[];
  err: string[];
}

function capture(): Capture {
  const out: string[] = [];
  const err: string[] = [];
  return {
    writer: { out: (text) => out.push(text), err: (text) => err.push(text) },
    out,
    err,
  };
}

/** A loader that records every call, so a test can assert it was never used. */
function countingLoader(): { loader: ProviderLoader; calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    loader: async (name) => {
      calls.push(name);
      return instantiateForIntrospection(name);
    },
  };
}

describe("apicity commands", () => {
  it("prints a table with both parameter kinds in human mode", async () => {
    const { writer, out } = capture();

    await runCommands(writer, {
      provider: "kie",
      env: EMPTY_ENV,
      stdoutIsTTY: true,
    });
    const table = out.join("\n");

    expect(table.split("\n")[0]).toContain("provider");
    expect(table).toContain("dotPath");
    // A positional reads as `<taskId>`; a request property reads bare.
    expect(table).toContain("<taskId>");
  });
});

describe("apicity providers", () => {
  it("prints no credential value in human mode either", async () => {
    const { writer, out } = capture();

    await runProviders(writer, {
      env: { OPENAI_API_KEY: "sk-secret-value" },
      stdoutIsTTY: true,
    });

    expect(out.join("\n")).not.toContain("sk-secret-value");
    expect(out.join("\n")).toContain("OPENAI_API_KEY");
  });
});

describe("apicity describe", () => {
  it("needs no credential in the environment", async () => {
    const description = await describeEndpoint(
      "openai",
      "v1.vectorStores.files",
      { method: "GET", env: EMPTY_ENV }
    );

    expect(description.configured).toBe(false);
    expect(description.callShape?.positional).toEqual([
      {
        placeholder: "vector_store_id",
        param: "vectorStoreId",
        optional: false,
        alias: "vector_store_id",
      },
    ]);
  });

  // RR-5 (ac-yrwwpi): a factory that throws while building — validating a
  // credential bundle it was handed a placeholder for, say — is a describe
  // failure, not a crash. `runMain` converts only `CliError`, so anything
  // else would reach `bin.ts` as `[apicity] fatal:`. The stub spec points at
  // a one-function module written into a temporary directory.
  it("reports a factory that throws at construction as a CliError", async () => {
    const dir = mkdtempSync(join(tmpdir(), "apicity-describe-"));
    writeFileSync(
      join(dir, "throwing-provider.mjs"),
      'export function createThrowing() {\n  throw new Error("no tree for you");\n}\n'
    );
    try {
      const caught: unknown = await instantiateForIntrospection("openai", {
        envVar: "OPENAI_API_KEY",
        optionKey: "apiKey",
        importPath: pathToFileURL(join(dir, "throwing-provider.mjs")).href,
        factoryName: "createThrowing",
      }).then(
        () => undefined,
        (err: unknown) => err
      );

      expect(caught).toBeInstanceOf(CliError);
      expect(caught).toMatchObject({ code: "api", exit: 7 });
      expect((caught as CliError).message).toContain("no tree for you");
      expect((caught as CliError).cause).toBeInstanceOf(Error);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

// D-5 (ac-w7vzap): "configured" means the CLI knows where each credential
// comes from — a process value, an env-file literal or `op://` reference, or
// the vault convention — and answering it never runs `op`.
describe("configured counts the env file and the vault convention", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  /** A sandbox home whose default env file holds `content`. */
  function homeWithEnvFile(content: string): NodeJS.ProcessEnv {
    const home = sandboxHome();
    mkdirSync(join(home, ".config", "apicity"), { recursive: true });
    writeFileSync(join(home, ".config", "apicity", ".env"), content);
    return { HOME: home };
  }

  async function configured(
    env: NodeJS.ProcessEnv
  ): Promise<Record<string, boolean>> {
    const summaries = await listProviders({ env });
    return Object.fromEntries(
      summaries.map((summary) => [summary.provider, summary.configured])
    );
  }

  it("counts an env-file op:// reference, unresolved", async () => {
    const found = await configured(
      homeWithEnvFile(
        "FIREWORKS_API_KEY=op://Apicity/FIREWORKS_AI_API_KEY/password\n"
      )
    );

    expect(found.fireworks).toBe(true);
    expect(found.openai).toBe(false);
  });

  it("counts every credentialed provider for a vault and token in the env file", async () => {
    const found = await configured(
      homeWithEnvFile(
        "APICITY_OP_VAULT=Apicity\n" +
          "APICITY_OP_SERVICE_TOKEN=env:OP_SERVICE_ACCOUNT_TOKEN\n"
      )
    );

    expect(Object.values(found).every(Boolean)).toBe(true);
  });

  it("reads the env file and 1Password flags a command line gives", async () => {
    const home = sandboxHome();
    const file = join(home, "named.env");
    writeFileSync(file, "XAI_API_KEY=xai-file-literal\n");

    const commands = capture();
    await expect(
      runMain(
        ["commands", "--provider", "xai", "--env-file", file, "--json"],
        commands.writer,
        { env: { HOME: home }, stdoutIsTTY: false }
      )
    ).resolves.toBe(0);
    const rows = (
      JSON.parse(commands.out.join("\n")) as {
        data: Array<{ configured: boolean }>;
      }
    ).data;
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.configured)).toBe(true);

    const providers = capture();
    await runMain(
      ["providers", "--op-vault", "Apicity", "--op-token", "env:T", "--json"],
      providers.writer,
      { env: { HOME: home }, stdoutIsTTY: false }
    );
    const summaries = (
      JSON.parse(providers.out.join("\n")) as {
        data: Array<{ provider: string; configured: boolean }>;
      }
    ).data;
    expect(summaries.every((summary) => summary.configured)).toBe(true);

    const described = capture();
    await runMain(
      [
        "describe",
        "kie",
        "api.v1.jobs.createTask",
        "--op-vault",
        "Apicity",
        "--op-service-token",
        "env:T",
        "--json",
      ],
      described.writer,
      { env: { HOME: home }, stdoutIsTTY: false }
    );
    expect(
      (
        JSON.parse(described.out.join("\n")) as {
          data: { configured: boolean };
        }
      ).data.configured
    ).toBe(true);
  });

  it.each([
    ["--op-token=", "--op-service-token=env:T", true],
    ["--op-service-token=env:T", "--op-token=", false],
    ["--op-service-token=", "--op-token=env:T", true],
    ["--op-token=env:T", "--op-service-token=", false],
  ])("uses the last token alias: %s %s", async (first, last, expected) => {
    const env = { HOME: sandboxHome() };
    const flags = ["--op-vault", "Apicity", first, last, "--json"];
    const providers = capture();
    const endpoint = capture();

    expect(
      await runMain(["providers", ...flags], providers.writer, { env })
    ).toBe(0);
    expect(await runMain(["kie", ...flags], endpoint.writer, { env })).toBe(0);
    const summaries = JSON.parse(providers.out.join("\n")).data as Array<{
      provider: string;
      configured: boolean;
    }>;
    const rows = JSON.parse(endpoint.out.join("\n")).data as Array<{
      configured: boolean;
    }>;
    expect(summaries.find((row) => row.provider === "kie")?.configured).toBe(
      expected
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.configured === expected)).toBe(true);
  });

  // ac-w7vzap A3 (REQ-017): discovery stays offline under a vault and a token.
  // A fake `op` first on PATH leaves a marker when anything runs it; the three
  // discovery calls must leave none, and the positive control proves the fake
  // would have been found.
  it("never runs op under a vault and a token", async () => {
    const dir = mkdtempSync(join(tmpdir(), "apicity-fake-op-"));
    const marker = join(dir, "op-ran");
    writeFileSync(
      join(dir, "op"),
      `#!/bin/sh\necho ran >> '${marker}'\necho 2.39.0\n`,
      { mode: 0o755 }
    );
    vi.stubEnv("PATH", `${dir}${delimiter}${process.env.PATH ?? ""}`);
    const env: NodeJS.ProcessEnv = {
      HOME: sandboxHome(),
      APICITY_OP_VAULT: "Apicity",
      APICITY_OP_SERVICE_TOKEN: "env:NOT_A_TOKEN",
    };
    const { loader, calls } = countingLoader();

    try {
      const summaries = await listProviders({ env, loadProvider: loader });
      await runCommands(capture().writer, {
        json: true,
        env,
        loadProvider: loader,
      });
      const description = await describeEndpoint(
        "openligadb",
        "getcurrentgroup",
        {
          env,
          loadProvider: loader,
        }
      );

      expect(summaries.every((summary) => summary.configured)).toBe(true);
      expect(description.configured).toBe(true);
      expect(calls).toEqual(["openligadb"]);
      expect(existsSync(marker)).toBe(false);

      // Positive control: the same PATH does reach the fake.
      const control = await runSubprocess("op", ["--version"], {
        timeoutMs: 4000,
        stdio: SUBPROCESS_STDIO,
      });
      expect(control.code).toBe(0);
      expect(existsSync(marker)).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

// Routing: every command this slice adds has to be reachable from argv, and a
// failure has to leave the envelope on stderr rather than a stack trace.
describe("dispatcher routing", () => {
  it("prints each help topic", async () => {
    for (const topic of HELP_TOPICS) {
      const { writer, out, err } = capture();

      await expect(runMain(["help", topic], writer)).resolves.toBe(0);
      expect(err, topic).toEqual([]);
      expect(out.join("\n"), topic).toContain(topic);
    }
  });

  it("answers an unknown help topic with not_found", async () => {
    const { writer, err } = capture();

    await expect(runMain(["help", "nosuch"], writer)).resolves.toBe(2);
    expect(JSON.parse(err[0])).toMatchObject({ ok: false, code: "not_found" });
  });

  it("reports a describe call with no arguments as usage", async () => {
    const { writer, err } = capture();

    await expect(
      runMain(["describe"], writer, { stdoutIsTTY: false })
    ).resolves.toBe(1);
    expect(JSON.parse(err[0])).toMatchObject({ ok: false, code: "usage" });
  });
});

// ac-3oip95: discovery answers under the one output rule (D-5) like every
// other command, rather than printing its result at the top level. Every case
// passes `stdoutIsTTY`, so the terminal the suite runs in decides nothing.
interface CliRun {
  exit: number;
  out: string;
  err: string[];
}

async function runCli(argv: string[], stdoutIsTTY: boolean): Promise<CliRun> {
  const { writer, out, err } = capture();
  const exit = await runMain(argv, writer, { stdoutIsTTY });
  return { exit, out: out.join("\n"), err };
}

const DISCOVERY = [
  {
    command: "commands",
    argv: ["commands", "--provider", "openligadb"],
    data: async (): Promise<unknown> =>
      (await loadCatalog()).filter((entry) => entry.provider === "openligadb"),
    direct: (writer: CliWriter) =>
      runCommands(writer, { provider: "openligadb", stdoutIsTTY: false }),
    human:
      /^provider\s+method\s+dotPath\s+params\s+paid\s+billing\s+gated\s+configured$/,
  },
  {
    command: "providers",
    argv: ["providers"],
    data: (): Promise<unknown> => listProviders(),
    direct: (writer: CliWriter) => runProviders(writer, { stdoutIsTTY: false }),
    human: /^provider\s+endpoints\s+configured\s+env$/,
  },
  {
    command: "describe",
    argv: ["describe", "kie", "api.v1.jobs.createTask"],
    data: (): Promise<unknown> =>
      describeEndpoint("kie", "api.v1.jobs.createTask"),
    direct: (writer: CliWriter) =>
      runDescribe(writer, "kie", "api.v1.jobs.createTask", {
        stdoutIsTTY: false,
      }),
    human: /^kie api\.v1\.jobs\.createTask$/,
  },
];

for (const { command, argv, data, direct, human } of DISCOVERY) {
  describe(`apicity ${command} under the one output rule`, () => {
    it("answers the success envelope around the same data with --json", async () => {
      // At a terminal: `--json` alone selects the envelope.
      const { exit, out, err } = await runCli([...argv, "--json"], true);

      expect(exit).toBe(0);
      expect(err).toEqual([]);
      const envelope = JSON.parse(out) as Record<string, unknown>;
      expect(Object.keys(envelope).sort()).toEqual(["data", "ok"]);
      expect(envelope.ok).toBe(true);
      expect(envelope.data).toEqual(JSON.parse(JSON.stringify(await data())));
    });

    it("answers a pipe with the same bytes as --json", async () => {
      const piped = await runCli(argv, false);
      const forced = await runCli([...argv, "--json"], false);

      expect(piped.exit).toBe(0);
      expect(piped.out).toBe(forced.out);
      expect(JSON.parse(piped.out)).toMatchObject({ ok: true });
    });

    it("prints the data alone on one line for --json --quiet", async () => {
      const { exit, out } = await runCli([...argv, "--json", "--quiet"], false);

      expect(exit).toBe(0);
      expect(out).toBe(JSON.stringify(await data()));
    });

    it("prints the data alone, pretty-printed, for --quiet in a pipe or at a terminal", async () => {
      // OQ-002: at a terminal `--quiet` still wins over the human form.
      for (const stdoutIsTTY of [false, true]) {
        const { exit, out } = await runCli([...argv, "--quiet"], stdoutIsTTY);

        expect(exit).toBe(0);
        expect(out).toBe(JSON.stringify(await data(), null, 2));
      }
    });

    it("keeps the human form at a terminal", async () => {
      const { exit, out } = await runCli(argv, true);

      expect(exit).toBe(0);
      expect(out.split("\n")[0]).toMatch(human);
      if (command === "describe") {
        expect(out).toContain(
          "gated:         yes\ngate:          sdk (armed: an OTP for the request; no grant covers it)"
        );
      }
    });

    it("prints from the exported function what the CLI prints", async () => {
      const cap = capture();

      await expect(direct(cap.writer)).resolves.toBe(0);
      expect(cap.out.join("\n")).toBe((await runCli(argv, false)).out);
    });
  });
}

// The two aliases reuse the built-ins' rendering, so they print the same bytes
// in every mode.
const ALIAS_MODES: [string, string[]][] = [
  ["--json", ["--json"]],
  ["a pipe", []],
  ["--json --quiet", ["--json", "--quiet"]],
];

describe("the discovery aliases under the one output rule", () => {
  for (const [mode, flags] of ALIAS_MODES) {
    it(`prints for --help what describe --method POST prints, under ${mode}`, async () => {
      const alias = await runCli(
        ["openai", "v1.chat.completions", "--help", ...flags],
        false
      );
      const builtin = await runCli(
        [
          "describe",
          "openai",
          "v1.chat.completions",
          "--method",
          "POST",
          ...flags,
        ],
        false
      );

      expect(builtin.exit).toBe(0);
      expect(alias.exit).toBe(0);
      expect(alias.out).toBe(builtin.out);
      // The other methods are named on stderr, so stdout stays one document.
      expect(alias.err).toEqual([
        "[apicity] openai v1.chat.completions also answers DELETE, GET — " +
          "pass --method to describe one of those",
      ]);
    });
  }
});

describe("discovery failures and flags under the one output rule", () => {
  it("keeps the error envelope for an unknown provider", async () => {
    const { exit, out, err } = await runCli(
      ["commands", "--provider", "nope", "--json"],
      false
    );

    expect(exit).toBe(2);
    expect(out).toBe("");
    expect(err).toEqual([
      '{"ok":false,"error":"no endpoints for provider: nope","code":"not_found","hint":"run: apicity providers"}',
    ]);
  });

  it("still refuses a flag the discovery parser does not know", async () => {
    const { exit, out, err } = await runCli(["commands", "--verbose"], false);

    expect(exit).toBe(1);
    expect(out).toBe("");
    expect(err).toEqual([
      '{"ok":false,"error":"--verbose needs a value","code":"usage"}',
    ]);
  });

  it("shows the success envelope in the output help topic", () => {
    const text = helpTopicText("output");

    expect(text).toContain('{"ok": true, "data": ...');
    expect(text).toContain("the result under `data`");
  });
});
