import { asNumber, asObject, asString } from "./helpers";
import type { ModelPricing, PerUnitPricing } from "./types";

// Bach (Video Rebirth) published rates, read 2026-12-27 from
// https://www.bach.art/api/docs/pricing (1 USD = 1,000 points):
// 480p $0.03/s, 1080p $0.12/s, 4k $0.24/s across all three model ids
// (`Bach-1.0-Pro`, `Bach-1.0-Pro-Ads`, `Bach-1.0-Pro-Film`).
//
// Reference images and audio are free. Reference videos and `task_mode: "edit"`
// also bill the reference video's duration; those fail closed here until
// reference-video pricing lands in V3 (ac-09i979).

const SOURCE = {
  url: "https://www.bach.art/api/docs/pricing",
  asOf: "2026-12-27",
} as const;

export const BACH_MODEL_BY_LOWER: Readonly<Record<string, string>> = {
  "bach-1.0-pro": "Bach-1.0-Pro",
  "bach-1.0-pro-ads": "Bach-1.0-Pro-Ads",
  "bach-1.0-pro-film": "Bach-1.0-Pro-Film",
};

interface BachParsedUnits {
  units?: number;
  problem?: string;
}

function parseBachUnits(payload: Record<string, unknown>): BachParsedUnits {
  const input = asObject(payload.input);
  if (!input) {
    return { problem: "bach: payload.input object is required" };
  }

  const rawTask = input.task;
  const task = rawTask === undefined ? "t2v" : asString(rawTask);
  if (task !== "t2v" && task !== "i2v" && task !== "r2v") {
    return {
      problem: `bach: unrecognized input.task '${String(rawTask)}' (expected t2v, i2v, or r2v)`,
    };
  }

  const rawTaskMode = input.task_mode;
  const taskMode = rawTaskMode === undefined ? "auto" : asString(rawTaskMode);
  if (taskMode === "edit") {
    return {
      problem:
        'bach: task_mode "edit" bills reference video duration as well as output duration and is not priced yet',
    };
  }
  if (taskMode !== "auto") {
    return {
      problem: `bach: unrecognized input.task_mode '${String(rawTaskMode)}'`,
    };
  }

  if (input.reference_inputs !== undefined) {
    if (!Array.isArray(input.reference_inputs)) {
      return { problem: "bach: input.reference_inputs must be an array" };
    }
    let hasImage = false;
    for (const item of input.reference_inputs) {
      const ref = asObject(item);
      if (!ref) {
        return {
          problem: "bach: each input.reference_inputs item must be an object",
        };
      }
      const refType = asString(ref.type);
      if (refType === "video") {
        return {
          problem:
            "bach: requests with a reference video in input.reference_inputs bill reference video duration as well as output duration and are not priced yet",
        };
      }
      if (refType === "image") {
        hasImage = true;
      } else if (refType !== "audio") {
        return {
          problem: `bach: unrecognized reference input type '${String(ref.type)}'`,
        };
      }
    }
    if (task === "r2v" && !hasImage) {
      return {
        problem:
          "bach: r2v reference_inputs requires at least one image or video reference",
      };
    }
  } else if (task === "r2v") {
    return {
      problem: "bach: r2v requires a non-empty input.reference_inputs array",
    };
  }

  const rawDuration = input.duration;
  const duration = rawDuration === undefined ? 5 : asNumber(rawDuration);
  if (duration === undefined) {
    return { problem: "bach: input.duration must be a finite number" };
  }
  const minSeconds = task === "r2v" ? 4 : 5;
  const maxSeconds = task === "r2v" ? 30 : 16;
  if (duration < minSeconds || duration > maxSeconds) {
    return {
      problem: `bach: input.duration must be between ${minSeconds} and ${maxSeconds} seconds for ${task}`,
    };
  }
  return { units: Math.ceil(duration) };
}

const BACH_VIDEO_ENTRY: PerUnitPricing = {
  kind: "perUnit",
  unit: "seconds",
  units: (payload) => parseBachUnits(payload).units,
  select: [
    {
      name: "resolution",
      pick: (payload) => {
        const input = asObject(payload.input);
        if (!input) return undefined;
        return input.resolution === undefined
          ? "1080p"
          : asString(input.resolution);
      },
      required: true,
    },
  ],
  rates: {
    "480p": 0.03,
    "1080p": 0.12,
    "4k": 0.24,
  },
  warn: (payload) => {
    const { problem } = parseBachUnits(payload);
    return problem ? [problem] : [];
  },
  source: SOURCE,
};

export const bach: Record<string, ModelPricing> = {
  "Bach-1.0-Pro": BACH_VIDEO_ENTRY,
  "Bach-1.0-Pro-Ads": BACH_VIDEO_ENTRY,
  "Bach-1.0-Pro-Film": BACH_VIDEO_ENTRY,
};
