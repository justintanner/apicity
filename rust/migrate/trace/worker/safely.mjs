// The tracer must never change what a test observes, least of all by
// failing. Every step that records something runs through `safely`: if it
// throws, the error is written down as a note, which makes the runner fail,
// and the test goes on as if the tracer were not there.
import { writeLine } from "./sink.mjs";

/** Write down an error of the tracer's own. */
function noteTracerError(step, error) {
  try {
    writeLine({
      t: "note",
      kind: "tracer-error",
      step,
      message: String(error?.stack ?? error),
    });
  } catch {
    // Nowhere left to say it.
  }
}

/** Run `step`; on a throw, note it and return `fallback`. */
export function safely(name, step, fallback) {
  try {
    return step();
  } catch (error) {
    noteTracerError(name, error);
    return fallback;
  }
}
