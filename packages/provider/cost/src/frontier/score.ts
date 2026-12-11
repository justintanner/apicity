/**
 * How a frontier board scores its models, and how a score prints.
 *
 * Image, video, text-to-speech and music boards rank by Elo. Speech-to-text
 * boards rank by word error rate, lowest first. The speech-to-speech board
 * ranks by a 0-100 composite index.
 */

/** `elo` and `index` rank highest first; `wer` ranks lowest first. */
export type FrontierMetricKey = "elo" | "wer" | "index";

export interface FrontierMetric {
  key: FrontierMetricKey;
  /** Column heading: `Elo`, `WER (%)` or `Index`. */
  label: string;
  /** Printed after the number. */
  unit?: "%";
  higherIsBetter: boolean;
}

/** Decimals a score of each metric prints with. */
const DECIMALS: Record<FrontierMetricKey, number> = {
  elo: 0,
  wer: 2,
  index: 1,
};

/**
 * One score as text: `1162` for Elo, `1.73%` for a WER percentage, `90.1`
 * for an index. Elo prints whole, WER with two decimals and the index with
 * one, followed by the metric's unit.
 */
export function formatFrontierScore(
  score: number,
  metric: FrontierMetric
): string {
  const text = score.toFixed(DECIMALS[metric.key] ?? 0);
  return metric.unit === undefined ? text : `${text}${metric.unit}`;
}
