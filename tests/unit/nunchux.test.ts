import { readFileSync } from "node:fs";
import examples from "../../packages/provider/nunchux/src/example";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createNunchux,
  NunchuxError,
  isNunchuxErrorBody,
} from "@apicity/nunchux";

function capture(body: unknown, status = 200) {
  const requests: { url: string; init: RequestInit }[] = [];
  const fetch: typeof globalThis.fetch = async (url, init) => {
    requests.push({ url: String(url), init: init ?? {} });
    return new Response(JSON.stringify(body), { status });
  };
  return { requests, fetch };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("nunchux", () => {
  it("checks Seedream 5.5 input images, output sizes and format", () => {
    const { schema } = createNunchux().v2.bytedance.images.generations;
    const image = "https://example.com/cat.jpg";
    const valid = (fields: Record<string, unknown>) =>
      schema.safeParse({
        model: "dola-seedream-5-5-261028",
        prompt: "Paint the cat",
        image,
        ...fields,
      }).success;
    for (const size of [
      "1K",
      "1.5K",
      "2K",
      "1280x720",
      "2048x2048",
      "4000x250",
      "250x4000",
    ])
      expect(valid({ size })).toBe(true);
    expect(
      valid({ image: Array<string>(10).fill(image), background: "transparent" })
    ).toBe(true);
    expect(
      valid({ image: "data:image/jpeg;base64,YQ==", output_format: "jpeg" })
    ).toBe(true);
    for (const fields of [
      { size: "4K" },
      { size: "1279x720" },
      { size: "4096x4096" },
      { size: "4001x250" },
      { image: [] },
      { image: Array<string>(11).fill(image) },
      { image: "http://example.com/cat.jpg" },
      { image: "data:text/plain;base64,YQ==" },
      { response_format: "b64_json" },
      { stream: true },
      { background: "transparent", output_format: "jpeg" },
    ])
      expect(valid(fields)).toBe(false);
  });

  it("validates Kling Image 4.0 references and independent or series settings", () => {
    const { schema } = createNunchux().v2.klingai.imageGeneration.klingImage4p0;
    const prompt = { type: "prompt", text: "Paint @cat" };
    const image = {
      type: "refer_image",
      id: "cat",
      url: "https://example.com/cat.jpg",
    };
    const element = { type: "element", id: "sky", element_id: "e1" };
    const contents = [prompt, image, element];
    expect(schema.parse({ contents })).toEqual({ contents });
    const valid = (settings: Record<string, unknown>) =>
      schema.safeParse({ contents, settings }).success;
    expect(valid({ n: 9, resolution: "8k", aspect_ratio: "21:9" })).toBe(true);
    for (const series_amount of [2, 10, "auto"])
      expect(valid({ result_type: "series", series_amount })).toBe(true);
    for (const settings of [
      { n: 10 },
      { resolution: "1k" },
      { aspect_ratio: "5:4" },
      { series_amount: 2 },
      { result_type: "series", n: 1 },
      { result_type: "series", series_amount: 1 },
    ])
      expect(valid(settings)).toBe(false);
    for (const items of [
      [image],
      [prompt, prompt],
      [prompt, image, { ...element, id: "cat" }],
      [prompt, { ...image, url: "data:image/png;base64,AAAA" }],
      [prompt, { ...image, url: "http://example.com/cat.jpg" }],
    ])
      expect(schema.safeParse({ contents: items }).success).toBe(false);
    const refs = Array.from({ length: 10 }, (_, i) => ({
      ...image,
      id: String(i),
    }));
    expect(schema.safeParse({ contents: [prompt, ...refs] }).success).toBe(
      true
    );
    expect(
      schema.safeParse({ contents: [prompt, ...refs, element] }).success
    ).toBe(false);
    expect(
      schema.safeParse({
        contents,
        options: { callback_url: "https://example.com" },
      }).success
    ).toBe(false);
  });

  it("validates ordered Kling 4.0 keyframes and image-to-video settings", () => {
    const { schema } = createNunchux().v1.klingai.imageToVideo.kling4p0;
    const prompt = { type: "prompt", text: "Move from @start to @end." };
    const frame = (type: string, id?: string) => ({
      type,
      id,
      url: "https://example.com/image.jpg",
    });
    const first = frame("first_frame", "start");
    const last = frame("last_frame", "end");
    const middle = frame("middle_frame");
    const body = { contents: [prompt, first] };
    expect(schema.parse(body)).toEqual(body);
    expect(
      schema.safeParse({
        contents: [prompt, first, ...Array(8).fill(middle), last],
        settings: { resolution: "1080p", duration: 30 },
        options: {
          external_task_id: "local-id",
          callback_url: "https://example.com/status",
        },
      }).success
    ).toBe(true);
    for (const invalid of [
      { contents: [prompt] },
      { contents: [first, last] },
      { contents: [prompt, prompt, first] },
      { contents: [prompt, first, first] },
      { contents: [prompt, last, middle] },
      { contents: [prompt, first, frame("last_frame", "start")] },
      { contents: [prompt, first, ...Array(9).fill(middle), last] },
      { contents: [prompt, { type: "first_frame", url: "not a URL" }] },
      { contents: [{ type: "prompt", text: "x".repeat(26_001) }, first] },
      { settings: { duration: 2 } },
      { settings: { duration: 31 } },
      { settings: { duration: 3.5 } },
      { settings: { resolution: "4k" } },
      { settings: { aspect_ratio: "16:9" } },
      { settings: { audio: "on" } },
      { model: "kling-v3" },
    ])
      expect(schema.safeParse({ ...body, ...invalid }).success).toBe(false);
  });

  it("accepts one Flash first frame and validates its 720p settings", () => {
    const { schema } = createNunchux().v2.klingai.imageToVideo.kling4p0Flash;
    const prompt = { type: "prompt", text: "The cat in @start blinks." };
    const first = {
      type: "first_frame",
      url: "https://example.com/cat.jpg",
      id: "start",
    };
    const body = { contents: [prompt, first] };
    expect(schema.parse(body)).toEqual(body);
    expect(
      schema.safeParse({
        contents: [first, prompt],
        settings: { resolution: "720p", duration: 20 },
        options: { external_task_id: "example" },
      }).success
    ).toBe(true);
    for (const invalid of [
      { contents: [prompt] },
      { contents: [first, first] },
      { contents: [prompt, prompt] },
      { contents: [prompt, first, first] },
      { contents: [prompt, { ...first, type: "middle_frame" }] },
      { contents: [prompt, { ...first, type: "last_frame" }] },
      { contents: [prompt, { ...first, url: "cat.jpg" }] },
      { settings: { duration: 2 } },
      { settings: { duration: 21 } },
      { settings: { duration: 3.5 } },
      { settings: { resolution: "1080p" } },
      { settings: { aspect_ratio: "16:9" } },
      { options: { callback_url: "https://example.com/status" } },
    ])
      expect(schema.safeParse({ ...body, ...invalid }).success).toBe(false);
  });

  it("validates the Kling 4.0 Omni input limits, IDs and original audio", () => {
    const { schema } = createNunchux().v1.klingai.omniVideo.kling4p0;
    const prompt = { type: "prompt", text: "Move the subject." };
    const image = { type: "refer_image", url: "https://example.com/image.jpg" };
    const video = {
      type: "feature_video",
      url: "https://example.com/clip.mp4",
    };
    const base = { ...video, type: "base_video" };
    const voice = { type: "voice", voice_id: "voice-1" };
    const element = { type: "element", element_id: "element-1" };
    const valid = (contents: unknown[], settings?: Record<string, unknown>) =>
      schema.safeParse({ contents, settings }).success;
    for (const [item, count] of [
      [image, 10],
      [video, 5],
      [base, 1],
      [voice, 3],
      [element, 7],
    ] as const) {
      expect(valid([prompt, ...Array(count).fill(item)])).toBe(true);
      expect(valid([prompt, ...Array(count + 1).fill(item)])).toBe(false);
    }
    const fifteen = [...Array(10).fill(image), ...Array(5).fill(video)];
    expect(valid([prompt, ...fifteen])).toBe(true);
    expect(valid([prompt, ...fifteen, voice])).toBe(false);
    for (const type of ["first_frame", "middle_frame", "last_frame"])
      expect(valid([prompt, { ...image, type }])).toBe(true);
    expect(
      valid([prompt, base], { audio: "original", aspect_ratio: "adaptive" })
    ).toBe(true);
    expect(
      valid([prompt, video], { audio: "original", aspect_ratio: "21:9" })
    ).toBe(true);
    expect(valid([prompt, video, voice], { audio: "native" })).toBe(true);
    expect(valid([prompt, image], { audio: "original" })).toBe(false);
    expect(valid([prompt, base, voice], { audio: "original" })).toBe(false);
    expect(
      valid([prompt, { ...image, id: "one" }, { ...base, id: "one" }])
    ).toBe(false);
    expect(valid([prompt, prompt, image])).toBe(false);
    expect(valid([image])).toBe(false);
    expect(valid([prompt, { type: "element", url: image.url }])).toBe(false);
    expect(valid([prompt, { type: "voice", element_id: "wrong" }])).toBe(false);
    expect(valid([prompt, image], { resolution: "4k" })).toBe(false);
    expect(valid([prompt, image], { duration: 31 })).toBe(false);
  });

  it("validates Flash Omni references, clip requirements and output settings", () => {
    const { schema } = createNunchux().v2.klingai.omniVideo.kling4p0Flash;
    const prompt = { type: "prompt", text: "Pan around @subject." };
    const image = {
      type: "refer_image",
      url: "https://example.com/image.jpg",
      id: "subject",
    };
    const video = {
      type: "feature_video",
      url: "https://example.com/clip.mp4",
    };
    const element = { type: "element", element_id: "item" };
    const parse = (
      contents: unknown[],
      settings?: Record<string, unknown>,
      options?: Record<string, unknown>
    ) => schema.safeParse({ contents, settings, options }).success;
    expect(
      parse(
        [prompt, image],
        { resolution: "720p", aspect_ratio: "9:16", duration: 3 },
        { external_task_id: "my-task" }
      )
    ).toBe(true);
    for (const type of ["feature_video", "base_video"]) {
      expect(
        parse([prompt, element, { ...video, type }], {
          duration: 20,
          audio: "original",
        })
      ).toBe(true);
    }
    expect(
      parse([prompt, { ...image, type: "first_frame" }], { audio: "native" })
    ).toBe(true);
    for (const invalid of [
      [prompt, element, image],
      [prompt, { ...image, type: "middle_frame" }],
      [prompt, { ...image, type: "last_frame" }],
      [prompt, { type: "voice", voice_id: "voice" }, video],
      [prompt, image, { ...video, id: "subject" }],
      [prompt, ...Array(6).fill(video)],
      [prompt, video, ...Array(8).fill(element)],
      [image, video],
    ])
      expect(parse(invalid)).toBe(false);
    for (const settings of [
      { aspect_ratio: "adaptive" },
      { resolution: "1080p" },
      { duration: 21 },
      { duration: 2 },
      { audio: "original" },
    ])
      expect(parse([prompt, image], settings)).toBe(false);
    expect(
      parse([prompt, image], {}, { callback_url: "https://example.com/done" })
    ).toBe(false);
  });

  it("validates the Kling 4.0 prompt-only body and six text-to-video aspect ratios", () => {
    const { schema } = createNunchux().v1.klingai.textToVideo.kling4p0;
    const body = { prompt: "A paper boat floats across a pond." };
    expect(schema.parse(body)).toEqual(body);
    for (const aspect_ratio of ["21:9", "16:9", "9:16", "1:1", "4:3", "3:4"]) {
      expect(
        schema.safeParse({
          ...body,
          settings: { aspect_ratio, duration: 30, resolution: "1080p" },
          options: {
            external_task_id: "local-id",
            callback_url: "https://example.com/status",
          },
        }).success
      ).toBe(true);
    }
    for (const extra of [
      { prompt: undefined },
      { prompt: "" },
      { prompt: "x".repeat(26_001) },
      { contents: [] },
      { settings: { aspect_ratio: "adaptive" } },
      { settings: { audio: "original" } },
      { settings: { duration: 2 } },
      { settings: { duration: 31 } },
      { settings: { resolution: "4k" } },
    ]) {
      expect(schema.safeParse({ ...body, ...extra }).success).toBe(false);
    }
  });

  it("accepts a Flash text prompt and enforces its aspect ratios and delivery options", () => {
    const { schema } = createNunchux().v2.klingai.textToVideo.kling4p0Flash;
    const body = { prompt: "A paper boat floats." };
    expect(schema.parse(body)).toEqual(body);
    for (const aspect_ratio of ["21:9", "16:9", "9:16", "1:1", "4:3", "3:4"]) {
      expect(
        schema.safeParse({
          ...body,
          settings: { aspect_ratio, resolution: "720p", duration: 20 },
          options: { external_task_id: "local-id" },
        }).success
      ).toBe(true);
    }
    for (const invalid of [
      { prompt: "" },
      { prompt: "x".repeat(26_001) },
      { contents: [{ type: "prompt", text: "A cat" }] },
      { settings: { duration: 2 } },
      { settings: { duration: 21 } },
      { settings: { duration: 3.5 } },
      { settings: { resolution: "1080p" } },
      { settings: { aspect_ratio: "adaptive" } },
      { settings: { audio: "native" } },
      { options: { callback_url: "https://example.com/status" } },
    ])
      expect(schema.safeParse({ ...body, ...invalid }).success).toBe(false);
  });

  it.each(["v1", "v2"] as const)(
    "encodes comma-separated Kling task IDs as one query value on %s",
    async (version) => {
      const response = {
        code: 0,
        message: "SUCCEED",
        data: [{ id: "a b", status: "processing" }],
      };
      const { fetch, requests } = capture(response);
      const client = createNunchux({ apiKey: "test-key", fetch });
      expect(await client[version].klingai.tasks("a b,c&d")).toEqual(response);
      expect(requests[0]?.url).toBe(
        `https://api.nunchux.com/${version}/klingai/tasks?task_ids=a%20b%2Cc%26d`
      );
      expect(requests[0]?.init.method).toBe("GET");
      expect(requests[0]?.init.body).toBeUndefined();
    }
  );

  it("validates the H3 Fast frame roles, render controls and output format", () => {
    const { schema } = createNunchux().v1.videos.generations;
    const body = schema.parse(examples["POST v1.videos.generations"]!.payload);
    const frame = body.refs![0]!;
    expect(frame.role).toBe("first_frame");
    const promptOnly = {
      model: body.model,
      prompt: "A paper boat moves across a pond.",
    };
    expect(schema.parse(promptOnly)).toEqual(promptOnly);
    for (const duration of [4, 5.1667, 15]) {
      expect(
        schema.safeParse({
          ...body,
          duration,
          refs: [frame, { ...frame, role: "last_frame" }],
        }).success
      ).toBe(true);
    }
    for (const invalid of [
      { model: "nunchux-minimax-h3-fast-ref2va" },
      { duration: 3.99 },
      { duration: 15.01 },
      { refs: [frame, frame] },
      { refs: [{ ...frame, url: "http://example.com/cat.jpg" }] },
      { refs: [{ ...frame, role: "reference_image" }] },
      { extra: { short_edge: 1080 } },
      { extra: { aspect_ratio: "2:1" } },
      { prompt_expansion: "custom" },
      { tier: "fast" },
      { n: 2 },
      { response_format: "mp4" },
      { width: 1024 },
    ]) {
      expect(schema.safeParse({ ...body, ...invalid }).success).toBe(false);
    }
    expect(
      schema.safeParse({
        ...body,
        extra: { short_edge: 768, aspect_ratio: "9:16" },
        prompt_expansion: "balanced",
        seed: 3,
        n: 1,
        content_moderation: true,
        response_format: "b64_json",
      }).success
    ).toBe(true);
  });

  it("requires H3 Fast reference media and enforces each role's limit", () => {
    const { schema } = createNunchux().v1.videos.generations;
    const many = (role: string, count: number) =>
      Array.from({ length: count }, () => ({
        role,
        url: "https://example.com/ref",
      }));
    const valid = (refs?: { role: string; url: string }[]) =>
      schema.safeParse({
        model: "nunchux-minimax-h3-fast-ref2va",
        prompt: "Follow Image 1",
        refs,
      }).success;
    expect(valid()).toBe(false);
    expect(valid([])).toBe(false);
    expect(
      valid([
        ...many("reference_image", 9),
        ...many("reference_video", 3),
        ...many("reference_audio", 3),
      ])
    ).toBe(true);
    for (const [role, max] of [
      ["reference_image", 9],
      ["reference_video", 3],
      ["reference_audio", 3],
    ] as const) {
      expect(valid(many(role, 1))).toBe(true);
      expect(valid(many(role, max + 1))).toBe(false);
    }
    expect(valid(many("first_frame", 1))).toBe(false);
    expect(valid(many("last_frame", 1))).toBe(false);
    expect(
      valid([{ role: "reference_audio", url: "http://example.com/sound.mp3" }])
    ).toBe(false);
  });

  it("parses the recorded Wan video request and rejects image models and off-grid controls", () => {
    const { schema } =
      createNunchux().v1.alibaba.services.aigc.videoGeneration.videoSynthesis;
    const body = schema.parse(
      examples["POST v1.alibaba.services.aigc.videoGeneration.videoSynthesis"]!
        .payload
    );
    expect(body.model).toBe("wan3.0-video");
    expect(schema.safeParse({ ...body, model: "wan2.7-image" }).success).toBe(
      false
    );
    expect(
      schema.safeParse({ ...body, parameters: { resolution: "4K" } }).success
    ).toBe(false);
    expect(
      schema.safeParse({ ...body, parameters: { duration: 1 } }).success
    ).toBe(false);
  });
  it("checks Wan 2.7 generation limits on each documented model", () => {
    const { schema } =
      createNunchux().v1.alibaba.services.aigc.videoGeneration.videoSynthesis;
    const input = { prompt: "A fox running" };
    for (const model of ["wan2.7-t2v", "wan2.7-i2v", "wan2.7-r2v"]) {
      for (const parameters of [
        undefined,
        { resolution: "720P", duration: 2 },
        { resolution: "1080P", duration: 15 },
      ]) {
        expect(schema.safeParse({ model, input, parameters }).success).toBe(
          true
        );
      }
      for (const parameters of [{ resolution: "480P" }, { duration: 16 }]) {
        expect(schema.safeParse({ model, input, parameters }).success).toBe(
          false
        );
      }
    }
    const references = Array.from({ length: 6 }, () => ({
      type: "reference_image",
      url: "https://example.com/fox.jpg",
    }));
    const r2v = (media: typeof references) =>
      schema.safeParse({ model: "wan2.7-r2v", input: { ...input, media } })
        .success;
    expect(r2v(references.slice(0, 5))).toBe(true);
    expect(r2v(references)).toBe(false);
    for (const model of ["wan2.7-image", "wan2.7-image-pro"]) {
      expect(schema.safeParse({ model, input }).success).toBe(false);
    }
  });

  it("checks the documented Wan 3.0 grid and media limits on both grades", () => {
    const { schema } =
      createNunchux().v1.alibaba.services.aigc.videoGeneration.videoSynthesis;
    const item = (type: string) => ({ type, url: "https://example.com/ref" });
    const many = (type: string, length: number) =>
      Array.from({ length }, () => item(type));
    const ok = (
      model: string,
      media?: ReturnType<typeof item>[],
      parameters?: Record<string, unknown>
    ) =>
      schema.safeParse({
        model,
        input: { prompt: "Image 1 walks", media },
        parameters,
      }).success;
    for (const model of ["wan3.0-video", "wan3.0-video-prime"]) {
      for (const parameters of [
        undefined,
        { resolution: "480P", duration: 2 },
        { resolution: "720P", duration: 30 },
        { resolution: "1080P", duration: 5 },
      ]) {
        expect(ok(model, undefined, parameters)).toBe(true);
      }
      for (const parameters of [
        { resolution: "540P" },
        { duration: 1 },
        { duration: 31 },
        { duration: 2.5 },
      ]) {
        expect(ok(model, undefined, parameters)).toBe(false);
      }
      expect(ok(model, [item("first_frame"), item("last_frame")])).toBe(true);
      expect(ok(model, many("reference_image", 10))).toBe(true);
      expect(ok(model, many("reference_image", 11))).toBe(false);
      expect(ok(model, many("reference_audio", 5))).toBe(true);
      expect(ok(model, many("reference_audio", 6))).toBe(false);
      for (const type of ["driving_audio", "video"]) {
        expect(ok(model, [item("first_frame"), item(type)])).toBe(false);
      }
      const video = [item("reference_video")];
      expect(ok(model, video, { duration: 29 })).toBe(true);
      expect(ok(model, video, { duration: 30 })).toBe(false);
    }
    // Wan 2.7 keeps its own media rules.
    expect(
      ok("wan2.7-i2v", [item("first_frame"), item("driving_audio")], {
        duration: 15,
      })
    ).toBe(true);
  });

  it("parses the recorded Wan 3.0 reference-to-video request and rejects an unknown media type", () => {
    const { schema } =
      createNunchux().v1.alibaba.services.aigc.videoGeneration.videoSynthesis;
    const har = JSON.parse(
      readFileSync(
        "tests/recordings/nunchux_350094952/wan-3-0-reference-to-video_3561610200/recording.har",
        "utf8"
      )
    ) as { log: { entries: { request: { postData: { text: string } } }[] } };
    const body = schema.parse(
      JSON.parse(har.log.entries[0]!.request.postData.text)
    );
    expect(body.input.media).toEqual([
      { type: "reference_image", url: expect.stringMatching(/\/cat1\.jpg$/) },
    ]);
    expect(
      schema.safeParse({
        ...body,
        input: {
          ...body.input,
          media: [{ ...body.input.media![0]!, type: "reference_gif" }],
        },
      }).success
    ).toBe(false);
  });
  it("parses the recorded Wan 2.7 video edit request and rejects an off-grid resolution", () => {
    const { schema } =
      createNunchux().v1.alibaba.services.aigc.videoGeneration.videoSynthesis;
    const har = JSON.parse(
      readFileSync(
        "tests/recordings/nunchux_350094952/wan-2-7-video-edit_1170098627/recording.har",
        "utf8"
      )
    ) as {
      log: { entries: { request: { postData: { text: string } } }[] };
    };
    const body = schema.parse(
      JSON.parse(har.log.entries[0]!.request.postData.text)
    );
    expect(body.model).toBe("wan2.7-videoedit");
    expect(body.input.media).toEqual([
      { type: "video", url: expect.stringMatching(/cat1-kling-o3-3s\.mp4$/) },
    ]);
    expect(
      schema.safeParse({
        ...body,
        parameters: { ...body.parameters, resolution: "2160P" },
      }).success
    ).toBe(false);
  });
  it("parses the recorded HappyHorse 1.0 video edit request and rejects an off-grid duration type", () => {
    const { schema } =
      createNunchux().v1.alibaba.services.aigc.videoGeneration.videoSynthesis;
    const har = JSON.parse(
      readFileSync(
        "tests/recordings/nunchux_350094952/happyhorse-1-0-video-edit_3156347330/recording.har",
        "utf8"
      )
    ) as {
      log: { entries: { request: { postData: { text: string } } }[] };
    };
    const body = schema.parse(
      JSON.parse(har.log.entries[0]!.request.postData.text)
    );
    expect(body.model).toBe("happyhorse-1.0-video-edit");
    expect(body.input.media).toEqual([
      { type: "video", url: expect.stringMatching(/cat1-kling-o3-3s\.mp4$/) },
    ]);
    expect(
      schema.safeParse({
        ...body,
        parameters: { ...body.parameters, duration: 3.5 },
      }).success
    ).toBe(false);
  });
  it("encodes the task ID as one path segment without a GET body", async () => {
    const body = { output: { task_id: "task/id ?#", task_status: "UNKNOWN" } };
    const { fetch, requests } = capture(body);
    await expect(
      createNunchux({ apiKey: "test-key", fetch }).v1.alibaba.tasks(
        "task/id ?#"
      )
    ).resolves.toEqual(body);
    expect(requests[0].url).toBe(
      "https://api.nunchux.com/v1/alibaba/tasks/task%2Fid%20%3F%23"
    );
    expect(requests[0].init.method).toBe("GET");
    expect(requests[0].init.body).toBeUndefined();
  });
  it.each(["v1", "v2"] as const)(
    "encodes the %s Seedance task ID as one path segment without a GET body",
    async (version) => {
      const body = { id: "task/id ?#", status: "queued" };
      const { fetch, requests } = capture(body);
      await expect(
        createNunchux({
          apiKey: "test-key",
          fetch,
        })[version].bytedance.contents.generations.tasks.retrieve("task/id ?#")
      ).resolves.toEqual(body);
      expect(requests[0].url).toBe(
        `https://api.nunchux.com/${version}/bytedance/contents/generations/tasks/task%2Fid%20%3F%23`
      );
      expect(requests[0].init.method).toBe("GET");
      expect(requests[0].init.body).toBeUndefined();
    }
  );
  it("accepts the Flash first-frame example through v2 and enforces the published request limits", () => {
    const { schema } = createNunchux().v2.bytedance.contents.generations.tasks;
    const body = schema.parse(
      examples["POST v2.bytedance.contents.generations.tasks"]!.payload
    );
    expect(body.model).toBe("dreamina-seedance-2-5-flash-261115");
    expect(body.content.map((item) => item.type)).toEqual([
      "text",
      "image_url",
    ]);
    for (const duration of [4, 30]) {
      for (const resolution of ["480p", "720p"]) {
        expect(
          schema.safeParse({ ...body, duration, resolution }).success
        ).toBe(true);
      }
    }
    for (const invalid of [
      { duration: 3 },
      { duration: 30.5 },
      { duration: 31 },
      { resolution: "1080p" },
      { model: "dreamina-seedance-2-5-260628" },
      { content: body.content.slice(1) },
      {
        content: [
          ...body.content,
          {
            type: "video_url",
            role: "reference_video",
            video_url: { url: "https://example.com/ref.mp4" },
          },
        ],
      },
    ]) {
      expect(schema.safeParse({ ...body, ...invalid }).success).toBe(false);
    }
    expect(
      schema.safeParse({ ...body, model: "dreamina-seedance-2-5-flash-270101" })
        .success
    ).toBe(true);
  });

  it("parses the recorded Seedance body and rejects off-grid controls and non-web video URLs", () => {
    const { schema } = createNunchux().v1.bytedance.contents.generations.tasks;
    const body = schema.parse(
      examples["POST v1.bytedance.contents.generations.tasks"]!.payload
    );
    expect(body.model).toBe("dreamina-seedance-2-5-260628");
    expect(schema.safeParse({ ...body, resolution: "1080p" }).success).toBe(
      false
    );
    expect(
      schema.safeParse({ ...body, model: "seedream-2-5-260628" }).success
    ).toBe(false);
    expect(
      schema.safeParse({
        ...body,
        content: [
          ...body.content,
          {
            type: "video_url",
            role: "reference_video",
            video_url: { url: "data:video/mp4;base64,YQ==" },
          },
        ],
      }).success
    ).toBe(false);
  });
  it("allows 1080p only where Nunchux forwards it, as the 2026-11-30 probes showed", () => {
    const { schema } = createNunchux().v1.bytedance.contents.generations.tasks;
    const pin = JSON.parse(
      readFileSync(
        "tests/fixtures/nunchux-evidence/nunchux-seedance-2-0-2026-11-30.json",
        "utf8"
      )
    ) as {
      probes: {
        results: Array<{
          request: { model: string; resolution: string };
          status: number;
          response: { detail?: { code: string }; error?: { param: string } };
        }>;
      };
    };
    expect(pin.probes.results).toHaveLength(8);
    for (const { request, status, response } of pin.probes.results) {
      // The probes sent an empty content array; give the local check a prompt.
      const body = {
        ...request,
        content: [{ type: "text", text: "A still camera." }],
      };
      expect(status).toBe(400);
      // Refused by Nunchux's price table, or forwarded to ByteDance, which
      // then rejected the empty content.
      const refused = response.detail?.code === "unpriced_request";
      if (!refused) expect(response.error?.param).toBe("content");
      if (request.resolution === "9999p") continue;
      expect(
        schema.safeParse(body).success,
        `${request.model} ${request.resolution}`
      ).toBe(!refused);
    }
    const twoZero = {
      model: "dreamina-seedance-2-0-260128",
      content: [{ type: "text", text: "A still camera." }],
    };
    for (const resolution of ["480p", "720p", "1080p"]) {
      expect(schema.safeParse({ ...twoZero, resolution }).success).toBe(true);
    }
    expect(schema.safeParse({ ...twoZero, resolution: "4k" }).success).toBe(
      false
    );
    const refusal = schema.safeParse({
      ...twoZero,
      model: "dreamina-seedance-2-0-mini-260615",
      resolution: "1080p",
    });
    expect(refusal.error?.issues.map((i) => i.message)).toEqual([
      "dreamina-seedance-2-0-mini-260615 supports 480p and 720p; 1080p is available on dreamina-seedance-2-0-260128.",
    ]);
    // An id outside the list keeps its own resolutions.
    expect(
      schema.safeParse({
        ...twoZero,
        model: "dreamina-seedance-2-0-pro-261201",
        resolution: "1080p",
      }).success
    ).toBe(true);
  });
  it("parses the recorded Seedance first frame and rejects a video role on an image", () => {
    const har = JSON.parse(
      readFileSync(
        "tests/recordings/nunchux_350094952/seedance-2-5-image-to-video_3270814726/recording.har",
        "utf8"
      )
    ) as { log: { entries: { request: { postData: { text: string } } }[] } };
    const { schema } = createNunchux().v1.bytedance.contents.generations.tasks;
    const payload = schema.parse(
      JSON.parse(har.log.entries[0]!.request.postData.text)
    );
    expect(payload.content[1]).toMatchObject({
      type: "image_url",
      role: "first_frame",
      image_url: { url: expect.stringMatching(/\/cat1\.jpg$/) },
    });
    expect(
      schema.safeParse({
        ...payload,
        content: [
          payload.content[0],
          { ...payload.content[1], role: "reference_video" },
        ],
      }).success
    ).toBe(false);
  });
  it("parses the recorded Seedance reference image and rejects an unrecognized role", () => {
    const har = JSON.parse(
      readFileSync(
        "tests/recordings/nunchux_350094952/seedance-2-5-reference-to-video_2938573094/recording.har",
        "utf8"
      )
    ) as { log: { entries: { request: { postData: { text: string } } }[] } };
    const { schema } = createNunchux().v1.bytedance.contents.generations.tasks;
    const body = schema.parse(
      JSON.parse(har.log.entries[0]!.request.postData.text)
    );
    expect(body.content[1]).toMatchObject({
      type: "image_url",
      role: "reference_image",
      image_url: { url: expect.stringMatching(/\/cat1\.jpg$/) },
    });
    expect(
      schema.safeParse({
        ...body,
        content: [body.content[0], { ...body.content[1], role: "guide" }],
      }).success
    ).toBe(false);
  });
  it("parses the recorded Seedance 2.0 first-frame request and rejects a short duration", () => {
    const { schema } = createNunchux().v1.bytedance.contents.generations.tasks;
    const har = JSON.parse(
      readFileSync(
        "tests/recordings/nunchux_350094952/seedance-2-0-image-to-video_3582590595/recording.har",
        "utf8"
      )
    ) as { log: { entries: { request: { postData: { text: string } } }[] } };
    const body = schema.parse(
      JSON.parse(har.log.entries[0]!.request.postData.text)
    );
    expect(body.model).toBe("dreamina-seedance-2-0-260128");
    expect(schema.safeParse({ ...body, duration: 3 }).success).toBe(false);
  });
  it("uses the default URL and Bearer key without a GET body", async () => {
    const { fetch, requests } = capture({ credits_remaining: 5 });
    await expect(
      createNunchux({ apiKey: "test-key", fetch }).v1.credits()
    ).resolves.toEqual({ credits_remaining: 5 });
    expect(requests[0]).toMatchObject({
      url: "https://api.nunchux.com/v1/credits",
      init: { method: "GET", headers: { Authorization: "Bearer test-key" } },
    });
    expect(requests[0].init.body).toBeUndefined();
  });
  it("parses the recorded Google request and checks image controls and edit inputs", () => {
    const { schema } = createNunchux().v1.google.v1beta.interactions;
    const recorded = schema.parse(
      examples["POST v1.google.v1beta.interactions"]!.payload
    );
    expect(
      schema.safeParse({
        ...recorded,
        response_format: { type: "image", image_size: "0.5K" },
      }).success
    ).toBe(false);
    expect(
      schema.safeParse({
        ...recorded,
        response_format: { type: "image", aspect_ratio: "auto" },
      }).success
    ).toBe(false);
    const image = { type: "image", data: "YQ==", mime_type: "image/jpeg" };
    expect(
      schema.safeParse({
        ...recorded,
        input: [...recorded.input, ...Array(14).fill(image)],
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        ...recorded,
        input: [...recorded.input, ...Array(15).fill(image)],
      }).success
    ).toBe(false);
    expect(
      schema.safeParse({
        ...recorded,
        input: [{ ...image, data: "data:image/jpeg;base64,YQ==" }],
      }).success
    ).toBe(false);
  });
  it("refuses Nano Banana 3 on /v1 with the upstream /v2-only wording", () => {
    const { schema } = createNunchux().v1.google.v1beta.interactions;
    const result = schema.safeParse(
      examples["POST v2.google.v1beta.interactions"]!.payload
    );
    expect(result.success).toBe(false);
    expect(result.error?.issues).toEqual([
      expect.objectContaining({
        path: ["model"],
        message:
          "model 'gemini-nano-banana-3' is served on /v2 only: POST /v2/google/v1beta/interactions",
      }),
    ]);
    expect(
      schema.safeParse(examples["POST v1.google.v1beta.interactions"]!.payload)
        .success
    ).toBe(true);
  });
  it("parses the recorded Nano Banana 3 request and checks its sizes on /v2", () => {
    const { schema } = createNunchux().v2.google.v1beta.interactions;
    const recorded = schema.parse(
      examples["POST v2.google.v1beta.interactions"]!.payload
    );
    expect(recorded.model).toBe("gemini-nano-banana-3");
    const withSize = (model: string, image_size?: string) =>
      schema.safeParse({
        ...recorded,
        model,
        response_format: { type: "image", image_size },
      });
    for (const size of ["1K", "2K", "4K", undefined])
      expect(withSize("gemini-nano-banana-3", size).success).toBe(true);
    // The /v2 route answers 400 invalid_request for 512 on Nano Banana 3.
    const small = withSize("gemini-nano-banana-3", "512");
    expect(small.success).toBe(false);
    expect(small.error?.issues[0]?.path).toEqual([
      "response_format",
      "image_size",
    ]);
    expect(withSize("gemini-nano-banana-3", "8K").success).toBe(false);
    expect(withSize("gemini-3.1-flash-image", "512").success).toBe(true);
    // The other Gemini image models answer on /v2 as on /v1.
    expect(
      schema.safeParse(examples["POST v1.google.v1beta.interactions"]!.payload)
        .success
    ).toBe(true);
    const image = { type: "image", data: "YQ==", mime_type: "image/jpeg" };
    expect(
      schema.safeParse({
        ...recorded,
        input: [...recorded.input, ...Array(14).fill(image)],
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        ...recorded,
        input: [...recorded.input, ...Array(15).fill(image)],
      }).success
    ).toBe(false);
  });
  it("posts a Nano Banana 3 interaction to the v2 route", async () => {
    const { fetch, requests } = capture({
      id: "v1_x",
      model: "gemini-nano-banana-3",
      status: "completed",
      steps: [],
    });
    const body = {
      model: "gemini-nano-banana-3",
      input: [{ type: "text" as const, text: "a red paper boat" }],
      response_format: { type: "image" as const, image_size: "1K" as const },
    };
    const response = await createNunchux({
      apiKey: "sk-nunchux-test",
      fetch,
    }).v2.google.v1beta.interactions(body);
    expect(response.status).toBe("completed");
    expect(requests[0]).toMatchObject({
      url: "https://api.nunchux.com/v2/google/v1beta/interactions",
      init: {
        method: "POST",
        headers: { Authorization: "Bearer sk-nunchux-test" },
      },
    });
    expect(JSON.parse(String(requests[0]?.init.body))).toEqual(body);
  });
  it("parses the recorded Nano Banana edit with its cat image part", () => {
    const { schema } = createNunchux().v1.google.v1beta.interactions;
    const har = JSON.parse(
      readFileSync(
        "tests/recordings/nunchux_350094952/nano-banana-2-1-edit_4018369537/recording.har",
        "utf8"
      )
    ) as { log: { entries: { request: { postData: { text: string } } }[] } };
    const recorded = JSON.parse(har.log.entries[0]!.request.postData.text) as {
      input: Record<string, unknown>[];
    };
    // The harness stores the image as a size summary; restore the bytes of
    // the fixture it summarizes, which the test sent.
    const cat = readFileSync("tests/fixtures/cat1.jpg");
    expect(recorded.input[1]).toEqual({
      type: "image",
      data: `<inline base64 data; ${cat.byteLength} bytes>`,
      mime_type: "image/jpeg",
    });
    const payload = {
      ...recorded,
      input: [
        recorded.input[0],
        { ...recorded.input[1], data: cat.toString("base64") },
      ],
    };
    expect(schema.safeParse(payload).success).toBe(true);
    expect(
      schema.safeParse({
        ...payload,
        response_format: { type: "image", image_size: "8K" },
      }).success
    ).toBe(false);
  });
  it("encodes the MiniMax task ID as one path segment without a GET body", async () => {
    const body = { task: { status: "queued" } };
    const { fetch, requests } = capture(body);
    await expect(
      createNunchux({
        apiKey: "test-key",
        fetch,
      }).v1.minimax.v2.query.videoGeneration("task/id ?#")
    ).resolves.toEqual(body);
    expect(requests[0].url).toBe(
      "https://api.nunchux.com/v1/minimax/v2/query/video_generation/task%2Fid%20%3F%23"
    );
    expect(requests[0].init.method).toBe("GET");
    expect(requests[0].init.body).toBeUndefined();
  });
  it("parses the recorded MiniMax H3 request and rejects off-grid controls", () => {
    const { schema } = createNunchux().v1.minimax.v2.videoGeneration;
    const har = JSON.parse(
      readFileSync(
        "tests/recordings/nunchux_350094952/minimax-h3-text-to-video_1104830590/recording.har",
        "utf8"
      )
    ) as {
      log: { entries: { request: { postData: { text: string } } }[] };
    };
    const body = schema.parse(
      JSON.parse(har.log.entries[0]!.request.postData.text)
    );
    expect(body).toMatchObject({
      model: "MiniMax-H3",
      resolution: "768P",
      duration: 4,
    });
    expect(schema.safeParse({ ...body, duration: 3 }).success).toBe(false);
    expect(schema.safeParse({ ...body, resolution: "1080P" }).success).toBe(
      false
    );
    expect(
      schema.safeParse({
        ...body,
        content: [
          ...body.content,
          {
            type: "video_url",
            role: "reference_image",
            video_url: { url: "https://example.com/clip.mp4" },
          },
        ],
      }).success
    ).toBe(false);
  });
  it("parses the recorded MiniMax H3 first-frame request and rejects an unknown role", () => {
    const { schema } = createNunchux().v1.minimax.v2.videoGeneration;
    const har = JSON.parse(
      readFileSync(
        "tests/recordings/nunchux_350094952/minimax-h3-image-to-video_177567466/recording.har",
        "utf8"
      )
    ) as {
      log: { entries: { request: { postData: { text: string } } }[] };
    };
    const body = schema.parse(
      JSON.parse(har.log.entries[0]!.request.postData.text)
    );
    expect(body.ratio).toBeUndefined();
    expect(body.content[1]).toEqual({
      type: "image_url",
      role: "first_frame",
      image_url: { url: expect.stringMatching(/\/cat1\.jpg$/) },
    });
    expect(
      schema.safeParse({
        ...body,
        content: [
          body.content[0],
          { ...body.content[1]!, role: "middle_frame" },
        ],
      }).success
    ).toBe(false);
  });
  it("parses the recorded MiniMax H3 reference request and rejects a reference image on the wrong container", () => {
    const { schema } = createNunchux().v1.minimax.v2.videoGeneration;
    const har = JSON.parse(
      readFileSync(
        "tests/recordings/nunchux_350094952/minimax-h3-reference-to-video_4063826930/recording.har",
        "utf8"
      )
    ) as {
      log: { entries: { request: { postData: { text: string } } }[] };
    };
    const body = schema.parse(
      JSON.parse(har.log.entries[0]!.request.postData.text)
    );
    expect(body.ratio).toBeUndefined();
    expect(body.content[1]).toEqual({
      type: "image_url",
      role: "reference_image",
      image_url: { url: expect.stringMatching(/\/cat1\.jpg$/) },
    });
    expect(
      schema.safeParse({
        ...body,
        content: [
          body.content[0],
          {
            type: "audio_url",
            role: "reference_image",
            audio_url: { url: "https://example.com/cat.jpg" },
          },
        ],
      }).success
    ).toBe(false);
  });
  it("accepts both GPT Image 2.6 models and rejects generation conflicts", () => {
    const { schema } = createNunchux().v2.openai.images.generations;
    const body = {
      model: "gpt-image-2.6-flare" as const,
      prompt: "a red paper lantern",
      size: "1024x1024",
      quality: "low" as const,
    };
    expect(schema.parse(body)).toEqual(body);
    expect(
      schema.parse({ ...body, model: "gpt-image-2.6-sunburst" }).model
    ).toBe("gpt-image-2.6-sunburst");
    expect(
      schema.safeParse({ ...body, model: "gpt-image-2.6-sunburst-2099-01-01" })
        .success
    ).toBe(true);
    expect(
      schema.safeParse({ ...body, model: "gpt-image-2.6-bogus" }).success
    ).toBe(false);
    for (const quality of ["xhigh", "max"]) {
      expect(schema.safeParse({ ...body, quality }).success).toBe(false);
    }
    for (const extra of [
      { images: [{ image_url: "https://example.com/cat.jpg" }] },
      { stream: true },
      { partial_images: 1 },
      { mask: { image_url: "https://example.com/mask.png" } },
      { markup: { image_url: "https://example.com/markup.png" } },
    ]) {
      expect(schema.safeParse({ ...body, ...extra }).success).toBe(false);
    }
    expect(schema.safeParse({ ...body, output_format: "gif" }).success).toBe(
      false
    );
    expect(schema.safeParse({ ...body, output_format: "svg" }).success).toBe(
      false
    );
    expect(schema.safeParse({ ...body, n: 0 }).success).toBe(false);
    expect(schema.safeParse({ ...body, n: 11 }).success).toBe(false);
    expect(schema.safeParse({ ...body, size: "100x100" }).success).toBe(false);
    expect(schema.safeParse({ ...body, size: "4000x1024" }).success).toBe(
      false
    );
    expect(schema.safeParse({ ...body, prompt: "" }).success).toBe(false);
    expect(
      schema.safeParse({
        ...body,
        background: "transparent",
        output_format: "jpeg",
      }).success
    ).toBe(false);
    expect(
      schema.safeParse({
        ...body,
        background: "transparent",
        output_format: "png",
      }).success
    ).toBe(true);
    expect(
      schema.parse({ ...body, model: "gpt-image-2.5-sunburst" }).model
    ).toBe("gpt-image-2.5-sunburst");
    expect(schema.safeParse({ ...body, complexity: "low" }).success).toBe(true);
    expect(
      schema.safeParse({
        ...body,
        model: "gpt-image-2.6-sunburst-2099-01-01",
        complexity: "high",
      }).success
    ).toBe(true);
    for (const model of [
      "gpt-image-2.5-sunburst",
      "gpt-image-2.5-flare",
      "gpt-image-2",
    ]) {
      const parsed = schema.safeParse({ ...body, model, complexity: "low" });
      expect(parsed.success).toBe(false);
      if (!parsed.success) {
        expect(
          parsed.error.issues.map((issue) => issue.message).join(" ")
        ).toContain("complexity is valid on GPT Image 2.6 only");
      }
    }
    expect(schema.parse({ ...body, model: "gpt-image-2" }).model).toBe(
      "gpt-image-2"
    );
    for (const quality of ["low", "medium", "auto"] as const) {
      expect(
        schema.safeParse({ ...body, model: "gpt-image-2", quality }).success
      ).toBe(true);
    }
    const high = schema.safeParse({
      ...body,
      model: "gpt-image-2",
      quality: "high",
    });
    expect(high.success).toBe(false);
    if (!high.success) {
      expect(
        high.error.issues.map((issue) => issue.message).join(" ")
      ).toContain("gpt-image-2 accepts low, medium or auto");
    }
    expect(
      schema.safeParse({
        ...body,
        model: "gpt-image-2-2099-01-01",
        quality: "high",
      }).success
    ).toBe(false);
    expect(
      schema.safeParse({
        ...body,
        model: "gpt-image-2.5-flare",
        quality: "high",
      }).success
    ).toBe(true);
    expect(schema.shape.model.options[0].options).toEqual([
      "gpt-image-2.6-sunburst",
      "gpt-image-2.6-flare",
      "gpt-image-2.5-sunburst",
      "gpt-image-2.5-flare",
      "gpt-image-2",
    ]);
  });
  it("posts a GPT Image generation to the v2 route", async () => {
    const { fetch, requests } = capture({
      created: 1,
      data: [{ b64_json: "aW1hZ2U=" }],
    });
    const response = await createNunchux({
      apiKey: "sk-nunchux-test",
      fetch,
    }).v2.openai.images.generations({
      model: "gpt-image-2.6-flare",
      prompt: "a red paper lantern",
      size: "1024x1024",
      quality: "low",
    });
    expect(response.data[0]?.b64_json).toBe("aW1hZ2U=");
    expect(requests[0]).toMatchObject({
      url: "https://api.nunchux.com/v2/openai/images/generations",
      init: {
        method: "POST",
        headers: { Authorization: "Bearer sk-nunchux-test" },
      },
    });
    expect(JSON.parse(String(requests[0]?.init.body))).toEqual({
      model: "gpt-image-2.6-flare",
      prompt: "a red paper lantern",
      size: "1024x1024",
      quality: "low",
    });
  });
  it("accepts an edit with images and rejects edit conflicts", () => {
    const { schema } = createNunchux().v2.openai.images.edits;
    const body = {
      model: "gpt-image-2.6-flare" as const,
      prompt: "make the lantern blue",
      images: [{ image_url: "https://example.com/lantern.png" }],
      size: "1024x1024",
      quality: "low" as const,
    };
    expect(schema.parse(body)).toEqual(body);
    expect(
      schema.parse({
        ...body,
        images: [{ image_url: "data:image/jpeg;base64,YQ==" }],
      }).images[0]?.image_url
    ).toBe("data:image/jpeg;base64,YQ==");
    expect(
      schema.safeParse({ ...body, model: "gpt-image-2.6-sunburst" }).success
    ).toBe(true);
    expect(schema.safeParse({ ...body, images: [] }).success).toBe(false);
    expect(
      schema.safeParse({
        ...body,
        images: [{ image_url: "http://example.com/lantern.png" }],
      }).success
    ).toBe(false);
    expect(
      schema.safeParse({
        ...body,
        images: [{ file_id: "file_123" }],
      }).success
    ).toBe(false);
    expect(
      schema.safeParse({
        ...body,
        mask: { image_url: "https://example.com/mask.png" },
        markup: { image_url: "https://example.com/markup.png" },
      }).success
    ).toBe(false);
    expect(
      schema.safeParse({
        ...body,
        mask: { image_url: "https://example.com/mask.png" },
      }).success
    ).toBe(true);
    for (const extra of [{ stream: true }, { partial_images: 1 }]) {
      expect(schema.safeParse({ ...body, ...extra }).success).toBe(false);
    }
    for (const quality of ["xhigh", "max"]) {
      expect(schema.safeParse({ ...body, quality }).success).toBe(false);
    }
    expect(schema.shape.model.options[0].options).toEqual([
      "gpt-image-2.6-sunburst",
      "gpt-image-2.6-flare",
      "gpt-image-2.5-sunburst",
      "gpt-image-2.5-flare",
      "gpt-image-2",
    ]);
    for (const model of ["gpt-image-2", "gpt-image-2-2099-01-01"]) {
      for (const quality of ["low", "medium", "auto"]) {
        expect(schema.safeParse({ ...body, model, quality }).success).toBe(
          true
        );
      }
      const high = schema.safeParse({ ...body, model, quality: "high" });
      expect(high.error?.issues).toMatchObject([{ path: ["quality"] }]);
      const complexity = schema.safeParse({
        ...body,
        model,
        complexity: "low",
      });
      expect(complexity.error?.issues).toMatchObject([
        { path: ["complexity"] },
      ]);
    }
    for (const model of ["gpt-image-2.5-sunburst", "gpt-image-2.5-flare"]) {
      const request = { ...body, model };
      expect(schema.parse(request)).toEqual(request);
      const parsed = schema.safeParse({ ...request, complexity: "low" });
      expect(parsed.error?.issues).toMatchObject([{ path: ["complexity"] }]);
    }
    expect(schema.safeParse({ ...body, complexity: "low" }).success).toBe(true);
  });
  it("posts a GPT Image edit to the v2 route", async () => {
    const { fetch, requests } = capture({
      created: 1,
      data: [{ b64_json: "aW1hZ2U=" }],
    });
    const response = await createNunchux({
      apiKey: "sk-nunchux-test",
      fetch,
    }).v2.openai.images.edits({
      model: "gpt-image-2.6-flare",
      prompt: "make the lantern blue",
      images: [{ image_url: "https://example.com/lantern.png" }],
      size: "1024x1024",
      quality: "low",
    });
    expect(response.data[0]?.b64_json).toBe("aW1hZ2U=");
    expect(requests[0]).toMatchObject({
      url: "https://api.nunchux.com/v2/openai/images/edits",
      init: {
        method: "POST",
        headers: { Authorization: "Bearer sk-nunchux-test" },
      },
    });
    expect(JSON.parse(String(requests[0]?.init.body))).toEqual({
      model: "gpt-image-2.6-flare",
      prompt: "make the lantern blue",
      images: [{ image_url: "https://example.com/lantern.png" }],
      size: "1024x1024",
      quality: "low",
    });
  });
  it("uses the configured base URL and environment key", async () => {
    vi.stubEnv("NUNCHUX_API_KEY", "env-key");
    const { fetch, requests } = capture({});
    await createNunchux({
      baseURL: "https://nunchux.test///",
      fetch,
    }).v1.credits();
    expect(requests[0]).toMatchObject({
      url: "https://nunchux.test/v1/credits",
      init: { headers: { Authorization: "Bearer env-key" } },
    });
  });
  it("requires a key before making a request", async () => {
    vi.stubEnv("NUNCHUX_API_KEY", "");
    const { fetch, requests } = capture({});
    await expect(createNunchux({ fetch }).v1.credits()).rejects.toMatchObject({
      status: 401,
    });
    expect(requests).toHaveLength(0);
  });
  it.each([
    {
      body: {
        error: {
          code: "invalid_api_key",
          message: "Invalid key",
          request_id: "r1",
          details: {},
        },
      },
      status: 401,
      code: "invalid_api_key",
      message: "Invalid key",
    },
    {
      body: { detail: "Bad parameter" },
      status: 400,
      code: undefined,
      message: "Bad parameter",
    },
    {
      body: {
        detail: {
          code: "model_not_available",
          message: "Restricted",
          model: "model",
          entrypoint: "alibaba",
        },
      },
      status: 403,
      code: "model_not_available",
      message: "Restricted",
    },
    {
      body: {
        code: "InvalidParameter",
        message: "Invalid input",
        request_id: "r2",
      },
      status: 400,
      code: "InvalidParameter",
      message: "Invalid input",
    },
  ])("parses $status $message", async ({ body, status, code, message }) => {
    expect(isNunchuxErrorBody(body)).toBe(true);
    const { fetch } = capture(body, status);
    const error = await createNunchux({ apiKey: "test-key", fetch })
      .v1.credits()
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(NunchuxError);
    expect(error).toMatchObject({
      status,
      code,
      body,
      message: `Nunchux API error ${status}: ${message}`,
    });
  });
  it.each([
    null,
    [],
    {},
    { error: {} },
    { detail: 1 },
    { code: 4, message: "bad" },
  ])("rejects malformed error bodies: %j", (value) => {
    expect(isNunchuxErrorBody(value)).toBe(false);
  });
  it("redacts echoed credentials from errors", async () => {
    const { fetch } = capture(
      { error: { code: "invalid_api_key", message: "Bad test-key" } },
      401
    );
    const error = await createNunchux({ apiKey: "test-key", fetch })
      .v1.credits()
      .catch((caught: unknown) => caught);
    expect(JSON.stringify(error)).not.toContain("test-key");
    expect((error as Error).message).toContain("[REDACTED]");
  });
  it("reports timeouts and caller aborts distinctly", async () => {
    const fetch: typeof globalThis.fetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        if (init?.signal?.aborted) reject(new Error("aborted"));
        else
          init?.signal?.addEventListener(
            "abort",
            () => reject(new Error("aborted")),
            { once: true }
          );
      });
    await expect(
      createNunchux({ apiKey: "key", timeout: 1, fetch }).v1.credits()
    ).rejects.toMatchObject({ status: 408 });
    const controller = new AbortController();
    controller.abort();
    await expect(
      createNunchux({ apiKey: "key", fetch }).v1.credits(controller.signal)
    ).rejects.toMatchObject({ status: 499 });
  });
});
