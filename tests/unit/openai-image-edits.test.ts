import { describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  createOpenAi,
  type OpenAiGeneratedImage,
  type OpenAiImageData,
} from "@apicity/openai";

async function editForm(
  image: Blob | Blob[],
  state?: string
): Promise<FormData> {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValue(Response.json({}));
  const openai = createOpenAi({ apiKey: "test", fetch });
  await openai.post.v1.images.edits({
    image,
    prompt: "Add a shadow",
    encrypted_edit_state: state,
  });

  const body = fetch.mock.calls[0][1]?.body;
  expect(body).toBeInstanceOf(FormData);
  return body as FormData;
}

describe("OpenAI image edit state", () => {
  it("is optional on both generated and edited images", () => {
    expectTypeOf<OpenAiGeneratedImage["encrypted_edit_state"]>().toEqualTypeOf<
      string | undefined
    >();
    expectTypeOf<OpenAiImageData["encrypted_edit_state"]>().toEqualTypeOf<
      string | undefined
    >();
  });

  it("omits state on a first edit with a single image", async () => {
    const form = await editForm(new Blob(["first"]));
    expect(form.get("image")).toBeInstanceOf(Blob);
    expect(form.has("image[]")).toBe(false);
    expect(form.has("encrypted_edit_state")).toBe(false);
  });

  it("uses array syntax even for a list of one image", async () => {
    const form = await editForm([new Blob(["first"])]);
    expect(form.get("image[]")).toBeInstanceOf(Blob);
    expect(form.has("image")).toBe(false);
  });

  it("sends state as text and keeps the latest image first in a list", async () => {
    const latest = new File(["latest"], "latest.png");
    const reference = new File(["reference"], "reference.png");
    const state = "opaque+/state==";
    const form = await editForm([latest, reference], state);
    expect(form.getAll("encrypted_edit_state")).toEqual([state]);
    expect(form.has("image")).toBe(false);
    const uploads = form.getAll("image[]");
    expect(uploads).toHaveLength(2);
    expect(uploads[0]).toBe(latest);
    expect(uploads[1]).toBe(reference);
  });
});
