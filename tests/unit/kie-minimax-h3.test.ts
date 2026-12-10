import { describe, expect, it, vi } from "vitest";

import {
  createKie,
  KieError,
  MiniMaxH3ReferenceClipDurationMs,
  type MediaGenerationRequest,
} from "@apicity/kie";
import { MiniMaxH3ReferenceClipDurationMs as ZodReferenceClipDurationMs } from "@apicity/kie/zod";
import { mintKieCreateTaskOtp, TEST_PAYGATE_SECRET } from "../harness";

const PROMPT = "A paper kite glides above a quiet beach at sunrise.";
const TOO_LONG_PROMPT = "p".repeat(7001);
const HTTPS_IMAGE = "https://example.com/reference.png";
const HTTPS_AUDIO = "https://example.com/reference.mp3";

interface NegativeCase {
  label: string;
  request: Record<string, unknown>;
  expectedPath: string;
}

interface IssueBody {
  issues: Array<{ path: PropertyKey[] }>;
}

function malformedRequest(
  model:
    | "minimax-h3/text-to-video"
    | "minimax-h3/image-to-video"
    | "minimax-h3/reference-to-video",
  input: Record<string, unknown>
): Record<string, unknown> {
  return { model, input };
}

const NEGATIVE_CASES: NegativeCase[] = [
  {
    label: "text missing prompt",
    request: malformedRequest("minimax-h3/text-to-video", {
      aspect_ratio: "16:9",
      duration: 6,
    }),
    expectedPath: "input.prompt",
  },
  {
    label: "text empty prompt",
    request: malformedRequest("minimax-h3/text-to-video", {
      prompt: "",
      aspect_ratio: "16:9",
      duration: 6,
    }),
    expectedPath: "input.prompt",
  },
  {
    label: "text 7001-character prompt",
    request: malformedRequest("minimax-h3/text-to-video", {
      prompt: TOO_LONG_PROMPT,
      aspect_ratio: "16:9",
      duration: 6,
    }),
    expectedPath: "input.prompt",
  },
  {
    label: "text adaptive aspect ratio",
    request: malformedRequest("minimax-h3/text-to-video", {
      prompt: PROMPT,
      aspect_ratio: "adaptive",
      duration: 6,
    }),
    expectedPath: "input.aspect_ratio",
  },
  {
    label: "text duration below 4",
    request: malformedRequest("minimax-h3/text-to-video", {
      prompt: PROMPT,
      aspect_ratio: "16:9",
      duration: 3,
    }),
    expectedPath: "input.duration",
  },
  {
    label: "text duration above 15",
    request: malformedRequest("minimax-h3/text-to-video", {
      prompt: PROMPT,
      aspect_ratio: "16:9",
      duration: 16,
    }),
    expectedPath: "input.duration",
  },
  {
    label: "text fractional duration",
    request: malformedRequest("minimax-h3/text-to-video", {
      prompt: PROMPT,
      aspect_ratio: "16:9",
      duration: 4.5,
    }),
    expectedPath: "input.duration",
  },
  {
    label: "text missing duration despite its documented default",
    request: malformedRequest("minimax-h3/text-to-video", {
      prompt: PROMPT,
      aspect_ratio: "16:9",
    }),
    expectedPath: "input.duration",
  },
  {
    label: "text unknown resolution",
    request: malformedRequest("minimax-h3/text-to-video", {
      prompt: PROMPT,
      aspect_ratio: "16:9",
      duration: 6,
      resolution: "1080P",
    }),
    expectedPath: "input.resolution",
  },
  {
    label: "text cross-mode first frame",
    request: malformedRequest("minimax-h3/text-to-video", {
      prompt: PROMPT,
      aspect_ratio: "16:9",
      duration: 6,
      first_frame_url: HTTPS_IMAGE,
    }),
    expectedPath: "input",
  },
  {
    label: "image missing prompt",
    request: malformedRequest("minimax-h3/image-to-video", {
      first_frame_url: HTTPS_IMAGE,
      duration: 6,
    }),
    expectedPath: "input.prompt",
  },
  {
    label: "image without either frame",
    request: malformedRequest("minimax-h3/image-to-video", {
      prompt: PROMPT,
      duration: 6,
    }),
    expectedPath: "input.first_frame_url",
  },
  {
    label: "image FTP first frame",
    request: malformedRequest("minimax-h3/image-to-video", {
      prompt: PROMPT,
      first_frame_url: "ftp://example.com/frame.png",
      duration: 6,
    }),
    expectedPath: "input.first_frame_url",
  },
  {
    label: "image file-protocol last frame",
    request: malformedRequest("minimax-h3/image-to-video", {
      prompt: PROMPT,
      last_frame_url: "file:///tmp/frame.png",
      duration: 6,
    }),
    expectedPath: "input.last_frame_url",
  },
  {
    label: "image duration below 4",
    request: malformedRequest("minimax-h3/image-to-video", {
      prompt: PROMPT,
      first_frame_url: HTTPS_IMAGE,
      duration: 3,
    }),
    expectedPath: "input.duration",
  },
  {
    label: "image duration above 15",
    request: malformedRequest("minimax-h3/image-to-video", {
      prompt: PROMPT,
      first_frame_url: HTTPS_IMAGE,
      duration: 16,
    }),
    expectedPath: "input.duration",
  },
  {
    label: "image fractional duration",
    request: malformedRequest("minimax-h3/image-to-video", {
      prompt: PROMPT,
      first_frame_url: HTTPS_IMAGE,
      duration: 4.5,
    }),
    expectedPath: "input.duration",
  },
  {
    label: "image missing duration despite its documented default",
    request: malformedRequest("minimax-h3/image-to-video", {
      prompt: PROMPT,
      first_frame_url: HTTPS_IMAGE,
    }),
    expectedPath: "input.duration",
  },
  {
    label: "image unknown resolution",
    request: malformedRequest("minimax-h3/image-to-video", {
      prompt: PROMPT,
      first_frame_url: HTTPS_IMAGE,
      duration: 6,
      resolution: "1080P",
    }),
    expectedPath: "input.resolution",
  },
  {
    label: "image cross-mode aspect ratio",
    request: malformedRequest("minimax-h3/image-to-video", {
      prompt: PROMPT,
      first_frame_url: HTTPS_IMAGE,
      aspect_ratio: "16:9",
      duration: 6,
    }),
    expectedPath: "input",
  },
  {
    label: "reference missing prompt",
    request: malformedRequest("minimax-h3/reference-to-video", {
      reference_image_urls: [HTTPS_IMAGE],
      duration: 6,
    }),
    expectedPath: "input.prompt",
  },
  {
    label: "reference without any references",
    request: malformedRequest("minimax-h3/reference-to-video", {
      prompt: PROMPT,
      duration: 6,
    }),
    expectedPath: "input.reference_image_urls",
  },
  {
    label: "reference with audio only",
    request: malformedRequest("minimax-h3/reference-to-video", {
      prompt: PROMPT,
      reference_audio_urls: [HTTPS_AUDIO],
      duration: 6,
    }),
    expectedPath: "input.reference_image_urls",
  },
  {
    label: "reference with empty visual arrays",
    request: malformedRequest("minimax-h3/reference-to-video", {
      prompt: PROMPT,
      reference_image_urls: [],
      reference_video_urls: [],
      duration: 6,
    }),
    expectedPath: "input.reference_image_urls",
  },
  {
    label: "reference with 10 images",
    request: malformedRequest("minimax-h3/reference-to-video", {
      prompt: PROMPT,
      reference_image_urls: Array.from(
        { length: 10 },
        (_, index) => `https://example.com/image-${index}.png`
      ),
      duration: 6,
    }),
    expectedPath: "input.reference_image_urls",
  },
  {
    label: "reference with 4 videos",
    request: malformedRequest("minimax-h3/reference-to-video", {
      prompt: PROMPT,
      reference_video_urls: Array.from(
        { length: 4 },
        (_, index) => `https://example.com/video-${index}.mp4`
      ),
      duration: 6,
    }),
    expectedPath: "input.reference_video_urls",
  },
  {
    label: "reference with 4 audios",
    request: malformedRequest("minimax-h3/reference-to-video", {
      prompt: PROMPT,
      reference_image_urls: [HTTPS_IMAGE],
      reference_audio_urls: Array.from(
        { length: 4 },
        (_, index) => `https://example.com/audio-${index}.mp3`
      ),
      duration: 6,
    }),
    expectedPath: "input.reference_audio_urls",
  },
  {
    label: "reference with an FTP image",
    request: malformedRequest("minimax-h3/reference-to-video", {
      prompt: PROMPT,
      reference_image_urls: ["ftp://example.com/reference.png"],
      duration: 6,
    }),
    expectedPath: "input.reference_image_urls.0",
  },
  {
    label: "reference with a file-protocol video",
    request: malformedRequest("minimax-h3/reference-to-video", {
      prompt: PROMPT,
      reference_video_urls: ["file:///tmp/reference.mp4"],
      duration: 6,
    }),
    expectedPath: "input.reference_video_urls.0",
  },
  {
    label: "reference with a data-protocol audio",
    request: malformedRequest("minimax-h3/reference-to-video", {
      prompt: PROMPT,
      reference_image_urls: [HTTPS_IMAGE],
      reference_audio_urls: ["data:audio/mp3;base64,AAAA"],
      duration: 6,
    }),
    expectedPath: "input.reference_audio_urls.0",
  },
  {
    label: "reference unknown aspect ratio",
    request: malformedRequest("minimax-h3/reference-to-video", {
      prompt: PROMPT,
      reference_image_urls: [HTTPS_IMAGE],
      aspect_ratio: "2:1",
      duration: 6,
    }),
    expectedPath: "input.aspect_ratio",
  },
  {
    label: "reference duration below 4",
    request: malformedRequest("minimax-h3/reference-to-video", {
      prompt: PROMPT,
      reference_image_urls: [HTTPS_IMAGE],
      duration: 3,
    }),
    expectedPath: "input.duration",
  },
  {
    label: "reference duration above 15",
    request: malformedRequest("minimax-h3/reference-to-video", {
      prompt: PROMPT,
      reference_image_urls: [HTTPS_IMAGE],
      duration: 16,
    }),
    expectedPath: "input.duration",
  },
  {
    label: "reference fractional duration",
    request: malformedRequest("minimax-h3/reference-to-video", {
      prompt: PROMPT,
      reference_image_urls: [HTTPS_IMAGE],
      duration: 4.5,
    }),
    expectedPath: "input.duration",
  },
  {
    label: "reference missing duration despite its documented default",
    request: malformedRequest("minimax-h3/reference-to-video", {
      prompt: PROMPT,
      reference_image_urls: [HTTPS_IMAGE],
    }),
    expectedPath: "input.duration",
  },
  {
    label: "reference unknown resolution",
    request: malformedRequest("minimax-h3/reference-to-video", {
      prompt: PROMPT,
      reference_image_urls: [HTTPS_IMAGE],
      duration: 6,
      resolution: "1080P",
    }),
    expectedPath: "input.resolution",
  },
  {
    label: "reference cross-mode first frame",
    request: malformedRequest("minimax-h3/reference-to-video", {
      prompt: PROMPT,
      reference_image_urls: [HTTPS_IMAGE],
      first_frame_url: HTTPS_IMAGE,
      duration: 6,
    }),
    expectedPath: "input",
  },
];

describe("KIE MiniMax H3 createTask contracts", () => {
  it.each(NEGATIVE_CASES)(
    "rejects $label at the provider boundary before fetch",
    async ({ label, request, expectedPath }) => {
      const mockFetch = vi.fn<typeof globalThis.fetch>(() => {
        throw new Error(`MiniMax H3 validation reached fetch for ${label}`);
      });
      const provider = createKie({
        apiKey: "test-key",
        fetch: mockFetch,
        paygate: { secret: TEST_PAYGATE_SECRET },
      });

      const rejection: unknown = await provider.post.api.v1.jobs
        .createTask(
          request as unknown as MediaGenerationRequest,
          mintKieCreateTaskOtp(request)
        )
        .catch((error: unknown) => error);

      expect(rejection).toBeInstanceOf(KieError);
      if (!(rejection instanceof KieError)) throw rejection;
      expect(rejection.status).toBe(400);
      expect(rejection.message).toContain("Invalid Kie createTask request");
      expect(rejection.message).toContain(expectedPath);

      const { issues } = rejection.body as IssueBody;
      expect(issues.length).toBeGreaterThan(0);
      expect(issues.some((issue) => issue.path.length > 0)).toBe(true);
      expect(
        issues.some((issue) => issue.path.join(".") === expectedPath)
      ).toBe(true);
      expect(mockFetch).not.toHaveBeenCalled();
    }
  );
});

describe("KIE MiniMax H3 reference clip durations", () => {
  // Kie rejected a 29.9 s reference video at submission with
  // "content[2].video_url: invalid param: video duration 29917 ms, expected
  // [2000, 15000] ms (2013)". A URL carries no duration, so the schema can
  // only describe the window; callers check local media against the constant.
  it("exports the per-file and combined windows in milliseconds", () => {
    expect(MiniMaxH3ReferenceClipDurationMs).toBe(ZodReferenceClipDurationMs);
    expect(MiniMaxH3ReferenceClipDurationMs).toEqual({
      video: { minimum: 2000, maximum: 15000, maximumTotal: 15000 },
      audio: { minimum: 2000, maximum: 15000, maximumTotal: 15000 },
    });
  });
});
