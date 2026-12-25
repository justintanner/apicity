import { NOBODY_SPEAKS, OUTFIT } from "./street-scene-helpers";

// Thai TikTok footage for the recordings that take a video (ac-4tlztd): a
// video edit, or a reference-to-video endpoint with a video reference. The
// recording remakes a real post from Thailand's feed with the man in the
// green shirt in its one person's place and the monitor lizards of his street
// still behind him, so he joins whatever Thailand is doing this week.
//
// No footage is committed. A post is another creator's work: the repository
// holds only where it came from (`TIKTOK_CLIPS`) and what was cut from it and
// put on a temporary host for a recording (`TIKTOK_TRIMS`). Replay never
// fetches that link, which stops answering soon after the recording.
//
// Picking a post. Thailand's Explore and trending feeds, through apicity:
//
//   apicity omkar feed.explore.categories --json
//   apicity omkar feed.explore \
//     --data '{"country":"TH","category":"daily-life"}' --json
//   apicity omkar feed.trending --data '{"country":"TH"}' --json
//
// Take a post only when all of this holds:
//
//   - one adult is the subject, and the trim shows no other person's face;
//   - no child, school uniform, monk, temple, spirit house or royal image;
//   - nobody sings, talks to the camera or mouths words, and the caption does
//     not mention children, pets, lip sync, cosplay or lyrics;
//   - it is not an ad, runs 5 s or longer and is close to 9:16;
//   - no caption, sticker, watermark or number plate is on the picture.
//
// Then, in a folder outside the repository:
//
//   1. download the post's `video.play_link` and cut the trim with
//      tests/tiktok-clip-trim.sh, at most 3 s where the endpoint limits a
//      reference video;
//   2. look at the sheet of frames the script writes, and drop the post if
//      the trim breaks a rule above;
//   3. just before recording, put the trim on a temporary host with
//      tests/tiktok-clip-upload.ts and add what it prints to `TIKTOK_TRIMS`;
//   4. record, with `remakePrompt` and the street's still as the image.

export interface TikTokClip {
  /** The post: the credit, and where to cut the trim from again. */
  readonly post: string;
  readonly creator: string;
  readonly caption: string;
  /** The apicity call that listed the post, and the day it was picked. */
  readonly pickedFrom: string;
  readonly pickedOn: string;
  /** What the trimmed part shows, for a reader who cannot see it. */
  readonly shows: string;
  /** The one person in it, as a prompt names them. */
  readonly person: string;
  /** What the man does in that person's place: their action, his way. */
  readonly remake: string;
  /** What the monitor lizards do in this clip, after "Two ... lizards". */
  readonly lizards: string;
}

/**
 * `person`, `remake` and `lizards` go into the recorded prompt, so they change
 * only together with a re-record of every test that remakes the clip.
 */
export const TIKTOK_CLIPS = {
  parkRunner: {
    post: "https://www.tiktok.com/@nuengnumbernung/video/7716828245672463634",
    creator: "@nuengnumbernung",
    caption: "#ออกกําลังกาย #วิ่ง #running",
    pickedFrom:
      "apicity omkar feed.explore, country TH, category fitness-health",
    pickedOn: "2026-12-25",
    shows:
      "One woman in a dark sleeveless top and magenta leggings jogs along a park road beside a lake at sunset, filmed side-on by a camera that travels with her. Nobody else is in the shot and nothing is written on the picture.",
    person: "the woman jogging",
    remake:
      "He jogs as she does, in his flip-flops, bolt upright and completely serious.",
    lizards: "walk along the grass between the road and the lake behind him",
  },
} as const satisfies Record<string, TikTokClip>;

export type TikTokClipId = keyof typeof TIKTOK_CLIPS;

/** Every trim: 9:16 at 30 fps, H.264, no sound, no metadata. */
export const TIKTOK_TRIM_WIDTH = 720;
export const TIKTOK_TRIM_HEIGHT = 1280;

export interface TikTokTrim {
  readonly clip: TikTokClipId;
  /** Seconds into the post where the trim starts, and how long it runs. */
  readonly start: number;
  readonly seconds: number;
  readonly bytes: number;
  readonly sha256: string;
  /**
   * Where the trim was put for its recording. A temporary link: the provider
   * fetched it once, and nothing answers there now.
   */
  readonly url: string;
  readonly uploadedAt: string;
}

/**
 * One entry per upload. An entry that a recording uses never changes: its
 * link is in the recorded request. A re-record cuts and uploads the trim
 * again and gets a new entry.
 */
export const TIKTOK_TRIMS = {
  parkRunner5s: {
    clip: "parkRunner",
    start: 1,
    seconds: 5,
    bytes: 2696834,
    sha256: "c18593d2041b3caa57a82214a0a8afdeaec10838a78030d965e976a795b282f5",
    url: "https://litter.catbox.moe/c89iy7.mp4",
    uploadedAt: "2026-12-25T15:27:58.925Z",
  },
  parkRunner3s: {
    clip: "parkRunner",
    start: 1,
    seconds: 2.9,
    bytes: 1677338,
    sha256: "1864df7bde42e3e32df94a687865f881e8784840f8ec2fe905f4d465237f20f9",
    url: "https://litter.catbox.moe/hcie9b.mp4",
    uploadedAt: "2026-12-25T15:28:03.758Z",
  },
} as const satisfies Record<string, TikTokTrim>;

export type TikTokTrimId = keyof typeof TIKTOK_TRIMS;

/** The link a recording sent for this trim. */
export function trimUrl(id: TikTokTrimId): string {
  return TIKTOK_TRIMS[id].url;
}

/** How a provider names the inputs of a remake inside a prompt. */
export interface RemakeRefs {
  /** The trim: `the video`, `@Video1`, `<VIDEO_REF_0>`. */
  readonly video: string;
  /** The street still that holds the man and the lizards. */
  readonly still: string;
  /** `danang`, when the endpoint also gets his face close up. */
  readonly face?: string;
}

const REAL_FOOTAGE =
  "Real phone footage in natural colour, with only the sound of the place: no music, no text, nobody else added.";

function faceLine(refs: RemakeRefs): string[] {
  if (refs.face === undefined) return [];
  return [`His face is shown close up in ${refs.face}.`];
}

/**
 * The prompt for a remake of a clip: the same shot, with the man from the
 * still in its one person's place and the still's monitor lizards behind him.
 * It serves a video edit, whose source is the trim, and a reference-to-video
 * endpoint, which only refers to it.
 */
export function remakePrompt(clip: TikTokClipId, refs: RemakeRefs): string {
  const { person, remake, lizards } = TIKTOK_CLIPS[clip];
  return [
    `Replace ${person} in ${refs.video} with the man from ${refs.still}: the same face and hair, wearing ${OUTFIT}.`,
    ...faceLine(refs),
    remake,
    `Two water monitor lizards like the ones in ${refs.still} ${lizards}.`,
    `Keep everything else as it is in ${refs.video}: the place, the light, the camera move and the timing. Take nothing else from ${refs.still}.`,
    NOBODY_SPEAKS,
    REAL_FOOTAGE,
  ].join(" ");
}
