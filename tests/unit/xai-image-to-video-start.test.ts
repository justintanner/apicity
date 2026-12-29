import { withStreamRetry } from "@apicity/kimicoding";
import { withRetry as withOpenAiRetry } from "@apicity/openai";
import {
  createXai,
  withFallback,
  withRetry,
  XaiError,
  type XaiGrokImagineVideo15ImageToVideoRequest,
} from "@apicity/xai";
import { expect, it } from "vitest";

const request = {
  image: { url: "https://example.invalid/a.png" },
  pollIntervalMs: 0,
  maxPolls: 6,
};
const retry = { retries: 2, baseMs: 0, jitter: false };
const post = "POST https://api.x.ai/v1/videos/generations";
const get = "GET https://api.x.ai/v1/videos/job";
const started = { request_id: "job" };
const pending = { status: "pending" };
const done = {
  status: "done",
  video: { url: "https://example.invalid/video.mp4" },
};

type Answer = Record<string, unknown> | number | Error;

function videoClient(...answers: Answer[]) {
  const requests: string[] = [];
  const xai = createXai({
    apiKey: "made-up",
    fetch: async (input, init) => {
      requests.push(`${init?.method} ${String(input)}`);
      const answer = answers.shift();
      if (answer === undefined) throw new Error("Unexpected request");
      if (answer instanceof Error) throw answer;
      if (typeof answer === "number") {
        return Response.json(
          { error: { message: "unavailable" } },
          { status: answer }
        );
      }
      return Response.json(answer);
    },
  });
  const imageToVideo = (req: XaiGrokImagineVideo15ImageToVideoRequest) =>
    xai.post.v1.videos.generations.imageToVideo(req);
  return { requests, imageToVideo, xai };
}

it("reports a video start without a request_id, once", async () => {
  const answer = { message: "accepted" };
  const { requests, imageToVideo } = videoClient(answer);
  await expect(withRetry(imageToVideo, retry)(request)).rejects.toMatchObject({
    message: "XAI video generation started without a request_id",
    status: 200,
    body: answer,
  });
  expect(requests).toEqual([post]);
});

it("still retries a transient start failure", async () => {
  const { requests, imageToVideo } = videoClient(503, started, done);
  await expect(withRetry(imageToVideo, retry)(request)).resolves.toMatchObject(
    done
  );
  expect(requests).toEqual([post, post, get]);
});

it("does not retry a rejected start", async () => {
  const { requests, imageToVideo } = videoClient(400);
  await expect(withRetry(imageToVideo, retry)(request)).rejects.toMatchObject({
    status: 400,
  });
  expect(requests).toEqual([post]);
});

it.each([
  { reason: "timeout", polls: [pending, pending], maxPolls: 2, status: 408 },
  {
    reason: "failure",
    polls: [{ status: "failed" }],
    maxPolls: 6,
    status: 500,
  },
  {
    reason: "expiry",
    polls: [{ status: "expired" }],
    maxPolls: 6,
    status: 500,
  },
  {
    reason: "missing URL",
    polls: [{ status: "done" }],
    maxPolls: 6,
    status: 502,
  },
  { reason: "rate limit", polls: [429, 429, 429], maxPolls: 6, status: 429 },
  { reason: "outage", polls: [503, 503, 503], maxPolls: 6, status: 503 },
  {
    reason: "network error",
    polls: Array.from({ length: 3 }, () => new TypeError("offline")),
    maxPolls: 6,
    status: 500,
  },
  { reason: "bad request", polls: [400], maxPolls: 6, status: 400 },
  {
    reason: "last poll failed",
    polls: [pending, 503],
    maxPolls: 2,
    status: 503,
  },
])(
  "never restarts a paid video after $reason",
  async ({ polls, maxPolls, status }) => {
    const { requests, imageToVideo } = videoClient(started, ...polls);
    const result = withRetry(imageToVideo, retry)({ ...request, maxPolls });
    await expect(result).rejects.toMatchObject({ status });
    expect(requests).toEqual([post, ...polls.map(() => get)]);
  }
);

it("keeps the original error from the last read across provider wrappers", async () => {
  const error = new XaiError("busy", 503, { detail: "retry later" }, "BUSY");
  const keys = Object.keys(error);
  const json = JSON.stringify(error);
  const { requests, imageToVideo } = videoClient(started, 429, 500, error);
  await expect(withOpenAiRetry(imageToVideo, retry)(request)).rejects.toBe(
    error
  );
  expect(requests).toEqual([post, get, get, get]);
  expect(error).toBeInstanceOf(XaiError);
  expect(error).toMatchObject({
    name: "XaiError",
    message: "busy",
    status: 503,
    code: "BUSY",
    body: { detail: "retry later" },
  });
  expect(Object.keys(error)).toEqual(keys);
  expect(JSON.stringify(error)).toBe(json);
  expect(
    Object.getOwnPropertyDescriptor(error, Symbol.for("apicity.noRetry"))
  ).toMatchObject({
    value: true,
    enumerable: false,
  });
});

it("keeps a frozen fetch error from triggering a second start", async () => {
  const error = Object.freeze(
    new XaiError("busy", 503, { detail: "retry later" }, "BUSY")
  );
  const { requests, imageToVideo } = videoClient(started, error);
  const result = withRetry(imageToVideo, retry)({ ...request, maxPolls: 1 });
  await expect(result).rejects.toBeInstanceOf(XaiError);
  await expect(result).rejects.toMatchObject({
    message: "busy",
    status: 503,
    body: error.body,
    code: "BUSY",
  });
  expect(requests).toEqual([post, get]);
});

it("retries a transient read on the same job without a wrapper", async () => {
  const { requests, imageToVideo } = videoClient(started, 503, done);
  await expect(imageToVideo(request)).resolves.toMatchObject({
    ...started,
    ...done,
  });
  expect(requests).toEqual([post, get, get]);
});

it("resets the failure count on a successful pending read", async () => {
  const { requests, imageToVideo } = videoClient(
    started,
    503,
    429,
    pending,
    503,
    429,
    done
  );
  await expect(imageToVideo(request)).resolves.toMatchObject(done);
  expect(requests).toEqual([post, get, get, get, get, get, get]);
});

it("keeps standalone status reads retryable", async () => {
  const { requests, xai } = videoClient(503, done);
  await expect(withRetry(xai.get.v1.videos, retry)("job")).resolves.toEqual(
    done
  );
  expect(requests).toEqual([get, get]);
});

it("also prevents a stream retry from restarting the video", async () => {
  const { requests, imageToVideo } = videoClient(started, { status: "failed" });
  const stream = withStreamRetry(async function* () {
    yield await imageToVideo(request);
  }, retry);
  await expect(
    stream(request)[Symbol.asyncIterator]().next()
  ).rejects.toMatchObject({ status: 500 });
  expect(requests).toEqual([post, get]);
});

it("still runs an explicit fallback after a failed video", async () => {
  const { requests, imageToVideo } = videoClient(
    started,
    { status: "failed" },
    started,
    done
  );
  const generate = withFallback([imageToVideo, imageToVideo]);
  await expect(generate(request)).resolves.toMatchObject(done);
  expect(requests).toEqual([post, get, post, get]);
});
