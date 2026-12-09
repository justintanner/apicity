/**
 * One knob for every wall-clock limit the replay suite sets on itself
 * (ac-uqr6dv).
 *
 * `APICITY_TEST_TIME_SCALE` is a number of 1 or more (default 1). Every
 * per-test, per-hook, child-process and polling limit under `tests/`, and the
 * `testTimeout` / `hookTimeout` defaults in `tests/vitest.integration.ts`, go
 * through `scaleTimeout()`, so a loaded machine can widen all of them at once:
 *
 *     APICITY_TEST_TIME_SCALE=3 pnpm run test:run
 *
 * CI does not set it. It only ever widens a limit: it never skips a test and
 * never loosens an assertion, and provider timeouts under test, poll intervals
 * and recorded traffic do not go through it. An invalid value fails at import,
 * which is at Vitest start-up, instead of falling back to 1 in silence.
 * `tests/unit/test-time-limits.test.ts` fails on a new fixed limit that does
 * not use the helper.
 */

export const TIME_SCALE_ENV = "APICITY_TEST_TIME_SCALE";

/** Parse a scale; unset or empty means 1, anything else must be >= 1. */
export function parseTimeScale(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === "") return 1;
  const value = Number(raw.trim());
  if (!Number.isFinite(value) || value < 1) {
    throw new Error(
      `${TIME_SCALE_ENV} must be a number of 1 or more (it only widens ` +
        `test time limits); got ${JSON.stringify(raw)}`
    );
  }
  return value;
}

/** The scale this process runs at, read once from the environment. */
export const TIME_SCALE = parseTimeScale(process.env[TIME_SCALE_ENV]);

/**
 * Scale a wall-clock limit in milliseconds. At the default scale of 1 the
 * limit is returned unchanged.
 */
export function scaleTimeout(ms: number, scale: number = TIME_SCALE): number {
  return Math.ceil(ms * scale);
}
