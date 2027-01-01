export function formatCounts(counts) {
  return (
    "gap\tcount\n" +
    Object.entries(counts)
      .map(([gap, count]) => gap + "\t" + count + "\n")
      .join("")
  );
}

export function checkCounts(baseline, current) {
  const [header, ...lines] = baseline.trimEnd().split("\n");
  if (header !== "gap\tcount") throw new Error("Missing parity header");
  const remaining = new Set(Object.keys(current));
  const regressions = [];
  for (const line of lines) {
    const [gap, limit] = line.split("\t");
    if (!/^[\w.]+\t\d+$/.test(line) || !remaining.delete(gap)) {
      throw new Error("Invalid or unmeasured parity row: " + line);
    }
    const value = current[gap];
    if (!Number.isSafeInteger(value) || value < 0 || value > Number(limit)) {
      regressions.push(gap + " " + limit + " -> " + value);
    }
  }
  if (remaining.size)
    throw new Error("No baseline for " + [...remaining].join(", "));
  if (regressions.length)
    throw new Error("Parity regressed\n" + regressions.join("\n"));
}

// A missing import prevents Vitest from seeing any cases in the file.
// Count the blocked cases by position, using the ordinary run's inventory.
// Never count a collection error as one failed test, or a skipped case as a
// failure. Reject unrelated load failures and an incomplete inventory.
export function suiteCounts(rows, ordinary) {
  let failed = 0;
  let blocked = 0;
  const schemas = [];
  for (const { file, tests, error } of rows) {
    if (error) {
      const expected = ordinary?.get(file)?.tests;
      if (!error.includes("Package source unavailable:") || !expected?.length) {
        throw new Error(file + ": " + error);
      }
      blocked += expected.filter((test) => test.state !== "skipped").length;
      continue;
    }
    if (
      !tests.length ||
      (ordinary && ordinary.get(file)?.tests.length !== tests.length)
    ) {
      throw new Error("Incomplete packed file: " + file);
    }
    for (const { state, name, message } of tests) {
      if (state === "passed" || state === "skipped") continue;
      if (state !== "failed")
        throw new Error("Incomplete case: " + file + " " + name);
      failed++;
      if (schemaFailure(name, message)) schemas.push([file, name]);
    }
  }
  return { failed: failed + blocked, blocked, schemas };
}

function schemaFailure(name, message) {
  // zod reads _zod.def, which the generated Schema does not expose.
  // Vitest truncates some nested exceptions in not.toThrow assertions.
  return (
    /reading '(def|toJSONSchema)'|[sS]chema\.\w+ is not a funct/.test(
      message
    ) ||
    (/\bzod\b/i.test(name) && /reading 'string'|TypeError:/.test(message))
  );
}
