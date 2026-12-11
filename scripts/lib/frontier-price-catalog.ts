/**
 * Print the frontier price and score catalog as one JSON object on stdout.
 *
 * `docs/frontier.md` is rendered by a plain Node script. This file is the
 * bridge: it runs under `node --import tsx` and reads the same price and
 * score functions `frontier()` and `apicity frontier` use. It does not
 * download a price.
 *
 * `prices` is keyed `type\tmodel\tindex`, one per mapped endpoint. `scores`
 * is keyed `type\tmodel`, one per snapshot entry, in the board's metric.
 * The optional argument is a repository root whose `scripts/frontier` is
 * read in place of this checkout's.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  formatFrontierPrice,
  frontierPrice,
} from "../../packages/provider/cost/src/frontier/price.ts";
import {
  formatFrontierScore,
  type FrontierMetric,
} from "../../packages/provider/cost/src/frontier/score.ts";

const ROOT =
  process.argv[2] ??
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const FRONTIER = path.join(ROOT, "scripts", "frontier");

interface EndpointRecord {
  provider: string;
  dotPath: string;
  modelId?: string;
  pricingKey?: string;
}

interface SnapshotEntry {
  model: string;
  score?: number;
  elo?: number;
}

const catalogTypes = JSON.parse(
  readFileSync(path.join(FRONTIER, "catalog.json"), "utf8")
) as Array<{ type: string; metric: FrontierMetric }>;

const prices: Record<
  string,
  { price: ReturnType<typeof frontierPrice>; text: string }
> = {};
const scores: Record<string, string> = {};

for (const entry of readdirSync(FRONTIER, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const dir = path.join(FRONTIER, entry.name);
  const map = JSON.parse(
    readFileSync(path.join(dir, "endpoints.json"), "utf8")
  ) as Record<string, EndpointRecord[]>;
  for (const [model, list] of Object.entries(map)) {
    list.forEach((endpoint, index) => {
      const price = frontierPrice(endpoint);
      prices[`${entry.name}\t${model}\t${index}`] = {
        price,
        text: formatFrontierPrice(price),
      };
    });
  }
  const metric = catalogTypes.find((item) => item.type === entry.name)?.metric;
  if (metric === undefined) continue;
  const snapshot = JSON.parse(
    readFileSync(path.join(dir, "leaderboard.json"), "utf8")
  ) as { entries: SnapshotEntry[] };
  for (const row of snapshot.entries) {
    // An Elo board's score, when given, equals its elo (the generator
    // checks), so either field reads the same number.
    const score = row.score ?? row.elo;
    if (typeof score !== "number") continue;
    scores[`${entry.name}\t${row.model}`] = formatFrontierScore(score, metric);
  }
}

process.stdout.write(JSON.stringify({ prices, scores }));
