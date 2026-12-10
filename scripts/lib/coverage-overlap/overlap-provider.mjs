// Main-process half of the per-test coverage map (see provider.mjs for the
// worker half).
//
// For every script the workers saw, one probe conversion through the stock
// V8 provider (same transform, source map and ignore rules as
// `pnpm run test:coverage`) gives the unit tables and the offset each unit is
// read at; every recorded segment list is then evaluated against those
// offsets. COVERAGE_OVERLAP_VERIFY=n also converts every n-th test file's
// summed segments the stock way and fails if the two disagree.
import { existsSync, promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { V8CoverageProvider } from "@vitest/coverage-v8/dist/provider.js";
import {
  coveredUnits,
  decodeFile,
  indexReads,
  probeFunctions,
} from "./probe.mjs";
import { encodeIds, digestTables } from "./units.mjs";
import { toSegments } from "./segments.mjs";

export class OverlapCoverageProvider extends V8CoverageProvider {
  // Vitest hands the provider's name to the workers as their coverage
  // provider; "v8" would load the stock worker module instead of
  // provider.mjs.
  name = "custom";

  async generateCoverage() {
    const recordsDir = process.env.COVERAGE_OVERLAP_RECORDS;
    const outFile = process.env.COVERAGE_OVERLAP_RAW;
    if (!recordsDir || !outFile) {
      throw new Error(
        "COVERAGE_OVERLAP_RECORDS and COVERAGE_OVERLAP_RAW must be set"
      );
    }
    const verifyEvery = Number(process.env.COVERAGE_OVERLAP_VERIFY ?? 0);
    const root = this.ctx.config.root;
    const rel = (file) => path.relative(root, file).split(path.sep).join("/");
    const project = this.ctx.getRootProject();
    const log = (line) => this.ctx.logger.log(`coverage-overlap: ${line}`);

    const names = (await fs.readdir(recordsDir))
      .filter((n) => n.endsWith(".json"))
      .sort();
    const records = [];
    for (const name of names) {
      records.push(
        JSON.parse(await fs.readFile(path.join(recordsDir, name), "utf-8"))
      );
    }
    log(`${records.length} test file records`);

    // url -> { files: { relPath: decoded }, index } | null (out of scope)
    const probes = new Map();
    const scripts = {};
    const sourcesCache = new Map();
    const started = Date.now();
    const sourcesFor = async (url, environment) => {
      const key = `${environment}\0${url}`;
      if (!sourcesCache.has(key)) {
        const onTransform = (filepath) =>
          this.transformFile(filepath, project, environment);
        sourcesCache.set(key, await this.getSources(url, onTransform));
      }
      return sourcesCache.get(key);
    };
    const probeFor = async (url, environment) => {
      const key = `${environment}\0${url}`;
      if (probes.has(key)) return probes.get(key);
      let probe = null;
      if (this.isIncluded(fileURLToPath(url.split("?")[0]))) {
        const sources = await sourcesFor(url, environment);
        const data = await this.remapCoverage(
          decodeURIComponent(url),
          0,
          sources,
          probeFunctions(sources.code.length)
        );
        const files = {};
        for (const [file, fileData] of Object.entries(data)) {
          if (!existsSync(file) || !this.isIncluded(file)) continue;
          const decoded = decodeFile(fileData);
          const key2 = rel(file);
          const meta = digestTables(decoded.tables, decoded.reads);
          const known = scripts[key2];
          if (known && known.digest !== meta.digest) {
            throw new Error(`${key2}: two scripts disagree on its unit tables`);
          }
          scripts[key2] = meta;
          files[key2] = decoded;
        }
        probe = { files, index: indexReads(files) };
      }
      probes.set(key, probe);
      return probe;
    };

    const tests = {};
    let verified = 0;
    for (const [n, record] of records.entries()) {
      const fileLevel = new Map();
      const perTest = new Map();
      const summed = new Map();
      for (const mark of record.marks) {
        let target = fileLevel;
        if (mark.kind === "test") {
          if (!perTest.has(mark.id)) {
            perTest.set(mark.id, { name: mark.name, units: new Map() });
          }
          target = perTest.get(mark.id).units;
        }
        for (const [url, segments] of Object.entries(mark.segments)) {
          const probe = await probeFor(url, record.environment);
          if (!probe) continue;
          const shift = record.startOffsets[url] ?? 0;
          coveredUnits(probe.index, segments, shift, (file, kind, id) => {
            let entry = target.get(file);
            if (!entry) {
              entry = { s: new Set(), f: new Set(), b: new Set() };
              target.set(file, entry);
            }
            entry[kind].add(id);
          });
          if (verifyEvery > 0 && n % verifyEvery === 0) {
            const list = summed.get(url) ?? [];
            list.push(...segments);
            summed.set(url, list);
          }
        }
      }
      tests[record.file] = {
        file: encodeUnits(fileLevel),
        tests: [...perTest.entries()].map(([id, { name, units }]) => ({
          id,
          name,
          covered: encodeUnits(units),
        })),
      };
      if (verifyEvery > 0 && n % verifyEvery === 0) {
        await this.verifyRecord(
          record,
          summed,
          fileLevel,
          perTest,
          probeFor,
          sourcesFor,
          rel
        );
        verified += 1;
      }
      if ((n + 1) % 100 === 0 || n + 1 === records.length) {
        const secs = ((Date.now() - started) / 1000).toFixed(0);
        log(
          `evaluated ${n + 1}/${records.length} files, ${probes.size} scripts probed (${secs}s)`
        );
      }
    }
    if (verifyEvery > 0)
      log(`verified ${verified} files against the stock conversion`);
    await fs.mkdir(path.dirname(outFile), { recursive: true });
    await fs.writeFile(
      outFile,
      JSON.stringify({ version: 1, scripts, tests }),
      "utf-8"
    );
    return this.createCoverageMap();
  }

  // The stock conversion of a file's summed segments must cover exactly the
  // union of what the probe evaluation attributed to its marks.
  async verifyRecord(
    record,
    summed,
    fileLevel,
    perTest,
    probeFor,
    sourcesFor,
    rel
  ) {
    const expected = new Map();
    const merge = (units) => {
      for (const [file, kinds] of units) {
        const entry = expected.get(file) ?? {
          s: new Set(),
          f: new Set(),
          b: new Set(),
        };
        for (const kind of ["s", "f", "b"])
          for (const id of kinds[kind]) entry[kind].add(id);
        expected.set(file, entry);
      }
    };
    merge(fileLevel);
    for (const { units } of perTest.values()) merge(units);
    for (const [url, segments] of summed) {
      const probe = await probeFor(url, record.environment);
      if (!probe) continue;
      const shift = record.startOffsets[url] ?? 0;
      let max = 0;
      for (const [, end] of segments) max = Math.max(max, end);
      const painted = new Uint32Array(max + 1);
      for (const [start, end, count] of segments) {
        for (let i = start; i <= end; i += 1) painted[i] += count;
      }
      const ranges = toSegments(painted).map(([start, end, count]) => ({
        startOffset: start,
        endOffset: end,
        count,
      }));
      const sources = await sourcesFor(url, record.environment);
      const data = await this.remapCoverage(
        decodeURIComponent(url),
        shift,
        sources,
        [{ functionName: "", isBlockCoverage: true, ranges }]
      );
      for (const [file, fileData] of Object.entries(data)) {
        const key = rel(file);
        const decoded = probe.files[key];
        if (!decoded) continue;
        const want = expected.get(key) ?? {
          s: new Set(),
          f: new Set(),
          b: new Set(),
        };
        const got = { s: new Set(), f: new Set(), b: new Set() };
        Object.keys(fileData.statementMap).forEach((id, i) => {
          if (fileData.s[id] > 0) got.s.add(i);
        });
        Object.keys(fileData.fnMap).forEach((id, i) => {
          if (fileData.f[id] > 0) got.f.add(i);
        });
        let next = 0;
        for (const id of Object.keys(fileData.branchMap)) {
          const counts = fileData.b[id] ?? [];
          fileData.branchMap[id].locations.forEach((_, i) => {
            if (counts[i] > 0) got.b.add(next + i);
          });
          next += fileData.branchMap[id].locations.length;
        }
        for (const kind of ["s", "f", "b"]) {
          const reads = decoded.reads[kind];
          for (const id of new Set([...got[kind], ...want[kind]])) {
            if (reads[id] === null) continue; // merged unit: not attributable
            if (got[kind].has(id) !== want[kind].has(id)) {
              throw new Error(
                `${record.file}: ${key} ${kind}${id} is ${got[kind].has(id) ? "covered" : "uncovered"} ` +
                  "in the stock conversion but not in the probe evaluation " +
                  JSON.stringify({
                    read: reads[id],
                    shift,
                    branch:
                      kind === "b"
                        ? branchOf(decoded.tables.branches, id)
                        : null,
                  })
              );
            }
          }
        }
      }
    }
  }

  async reportCoverage() {
    await this.cleanAfterRun();
  }
}

function encodeUnits(units) {
  const out = {};
  for (const [file, kinds] of units) {
    out[file] = {
      s: encodeIds([...kinds.s].sort((a, b) => a - b)),
      f: encodeIds([...kinds.f].sort((a, b) => a - b)),
      b: encodeIds([...kinds.b].sort((a, b) => a - b)),
    };
  }
  return out;
}

function branchOf(branches, ordinal) {
  let next = 0;
  for (const b of branches) {
    if (ordinal < next + b[5]) return { b, index: ordinal - next };
    next += b[5];
  }
  return null;
}
