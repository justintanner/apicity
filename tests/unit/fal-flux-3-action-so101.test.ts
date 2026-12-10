import { describe, expect, it } from "vitest";
import { type FalFlux3ActionSo101Request } from "@apicity/fal";
import { FalFlux3ActionSo101RequestSchema as schema } from "@apicity/fal/zod";
const row = [0, 90, 90, 0, 0, 50];
const rows = (n: number) => Array.from({ length: n }, () => [...row]);
const payload = {
  prompt: "A red panda waves once, then holds still.",
  scene_image_url: "data:image/jpeg;base64,c2NlbmU=",
  wrist_image_url: "data:image/jpeg;base64,d3Jpc3Q=",
  state: row,
} satisfies FalFlux3ActionSo101Request;
const histories = { state_history: rows(7), command_history: rows(8) };
const frames = {
  history_scene_image_url: "https://example.com/scene-old.jpg",
  history_wrist_image_url: "https://example.com/wrist-old.jpg",
};
const issue = (body: unknown) => {
  const result = schema.safeParse(body);
  expect(result.success).toBe(false);
  return result.error?.issues.map((i) => [i.path.join("."), i.message]);
};
describe("FLUX 3 Action SO-101", () => {
  it("restates the pairing rules fal's validator returned in the free probes", () => {
    // Probe cases B and C: one history without the other.
    expect(issue({ ...payload, command_history: rows(8) })).toEqual([
      [
        "command_history",
        "state_history and command_history must be provided together",
      ],
    ]);
    expect(issue({ ...payload, state_history: rows(7) })).toEqual([
      [
        "command_history",
        "state_history and command_history must be provided together",
      ],
    ]);
    // Probe case F: one history frame without the other.
    expect(
      issue({
        ...payload,
        ...histories,
        history_scene_image_url: frames.history_scene_image_url,
      })
    ).toEqual([
      [
        "history_wrist_image_url",
        "history_scene_image_url and history_wrist_image_url must be provided together",
      ],
    ]);
    // Probe case D: both frames without the histories.
    expect(issue({ ...payload, ...frames })).toEqual([
      [
        "history_wrist_image_url",
        "history images require state_history and command_history",
      ],
    ]);
    // Probe cases E and G: the full history set, and histories alone.
    expect(
      schema.safeParse({ ...payload, ...histories, ...frames }).success
    ).toBe(true);
    expect(schema.safeParse({ ...payload, ...histories }).success).toBe(true);
    expect(
      schema.safeParse({
        ...payload,
        ...histories,
        history_scene_image_url: null,
        history_wrist_image_url: null,
      }).success
    ).toBe(true);
  });
});
