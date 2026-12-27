import { readFileSync } from "node:fs";
import path from "node:path";

// Inputs for every new media-to-media recording (ac-jahq9y, ac-4tlztd): the
// operator's profile shot, eight of his own street photos of Bangkok, one
// written scene per street, and the still an image edit made of each scene.
// The scene is what makes a paid generation worth keeping: the man in the
// green shirt in a real Thai street, monitor lizards behind him, shot like an
// ordinary Instagram phone photo.
//
// Which inputs an endpoint gets:
//
//   image edit, reference-to-image
//     danang + a street, scenePhotoPrompt
//   image-to-video (one first frame)
//     the street's still, stillClipPrompt
//   first and last frame
//     the two stills of STREET_FIRST_LAST_FRAMES, its prompt
//   reference-to-video that takes images only
//     the still, and danang for his face, stillClipPrompt with refs
//   video edit, or reference-to-video that takes a video
//     a Thai TikTok trim and the still: tests/tiktok-clip-helpers.ts
//   portrait only (avatar, lip-sync)
//     danang, PORTRAIT_CLIP_PROMPT
//
// A video starts from a still, so the man, the street and the lizards are
// already in the first frame and the prompt only says what happens next.
//
// Every clip is wordless physical comedy. He lives here and watches or joins
// everyday Thai life in an earnest, slightly wrong way: a wai for a passing
// lizard, flip-flops left at the edge of a puddle. The joke is on him, nobody
// speaks, nobody else is added, and it should pass for real phone footage.
// Keep a new beat off anything sacred: no monk, temple, spirit house, royal
// image or anthem.
//
// An endpoint that fetches its inputs gets `photoUrl(id)` or
// `stillUrl(street)`; one that takes bytes gets `photoDataUrl`,
// `stillDataUrl` or the `Bytes` and `Path` readers.
//
// Take the street with the fewest recordings, so the outputs differ:
//
//   grep -rhoE '"(soi|flood|motorbike)[A-Za-z]+"' tests/integration \
//     | sort | uniq -c
//
// Never edit a scene per model. A model that names its inputs with a token
// (for example `@Image1`) gets that token through `refs`. A recorded request
// body holds the prompt, so a text that has a recording changes only together
// with a re-record of every test that uses it. Every `still` has one, and a
// `clip` has one as soon as a video recording uses its street.

export type StreetPhotoRole = "person" | "street";

export interface StreetPhoto {
  /** File name under tests/fixtures/photos. */
  readonly file: string;
  readonly role: StreetPhotoRole;
  readonly width: number;
  readonly height: number;
  readonly bytes: number;
  readonly sha256: string;
  /**
   * The commit on `main` that added these bytes, or `null` in the pull
   * request that adds them. `photoUrl` pins to it, so a recorded request body
   * never changes: a replaced photo gets the commit that replaced it.
   */
  readonly commit: string | null;
  /** What the photo shows, for choosing one and for checking an output. */
  readonly shows: string;
}

/** Every photo is a baseline sRGB JPEG with no metadata segment. */
export const STREET_PHOTO_MIME_TYPE = "image/jpeg";

/** The size cap `tests/fixtures/photos/prepare.sh` holds each photo to. */
export const STREET_PHOTO_MAX_BYTES = 400_000;

/** #1222, which added the first nine photos. */
const FIRST_SET_COMMIT = "e7d427fbb854333f79f2c609674ce65646ee7f76";

export const STREET_PHOTOS = {
  danang: {
    file: "danang.jpg",
    role: "person",
    width: 1113,
    height: 1589,
    bytes: 324863,
    sha256: "bb51c2ddbdbeebd607c9797eef1542c2008c04f2cf523847552ed585289a66bf",
    commit: FIRST_SET_COMMIT,
    shows:
      "The operator, head and shoulders, in a cable car with forest behind: short tousled light-brown hair, blue eyes, olive-green crew-neck T-shirt.",
  },
  soiAlley: {
    file: "bangkok-soi-alley-1678.jpg",
    role: "street",
    width: 1200,
    height: 1600,
    bytes: 395540,
    sha256: "7017235017cf09e32a7e7def1026cb648f33053ce1828666a758435ffc1adf48",
    commit: FIRST_SET_COMMIT,
    shows:
      "A cracked concrete soi between beige walls in morning sun: a tangle of cables and a parked scooter on the right, plants at the far end, condo towers behind.",
  },
  soiWires: {
    file: "bangkok-soi-alley-3313.jpg",
    role: "street",
    width: 1200,
    height: 1600,
    bytes: 387037,
    sha256: "3fef2a38370e024a35dc5e5d2dee160083c9bbdedad80a9632315a7b27bdaf6f",
    commit: FIRST_SET_COMMIT,
    shows:
      "A straight, empty soi under heavy overhead wires: white buildings and shrubs on the left, a grey block wall and a red hydrant on the right, blue sky with big clouds.",
  },
  soiPuddle: {
    file: "bangkok-soi-puddle-1240.jpg",
    role: "street",
    width: 1080,
    height: 1440,
    bytes: 379122,
    sha256: "abdfc2dd8fbd28aefaa3d7a4b55d77ba5db8fd4eb11a34705e3726020fa8c6db",
    commit: FIRST_SET_COMMIT,
    shows:
      "Looking down a wet concrete lane at a wide puddle of green standing water with a strip of holographic litter in it; a tarp-covered car on the right, scooters against the wall at the top.",
  },
  floodStreet: {
    file: "bangkok-flood-street-2822.jpg",
    role: "street",
    width: 1200,
    height: 1600,
    bytes: 373406,
    sha256: "7a3335d23b0d89fd6d4c047db85cf48670618b0d65d6e3c42a1198225a264e0c",
    commit: FIRST_SET_COMMIT,
    shows:
      "A flooded street after rain: ankle-deep brown water over the yellow centre line, a white wall with a red hydrant on the left, a grey wall on the right, overcast sky.",
  },
  floodSoi: {
    file: "bangkok-flood-soi-2814.jpg",
    role: "street",
    width: 1080,
    height: 1440,
    bytes: 395387,
    sha256: "3529e6fa03f12c1006a8ff822aa17c7cdcb375be47e2b1743d780ae7b062dc0f",
    commit: FIRST_SET_COMMIT,
    shows:
      "A flooded soi in the rain: shophouses with potted plants on the right, a blue pickup and a blue bin by a white wall on the left, a BTS station across the end of the street.",
  },
  floodAlley: {
    file: "bangkok-flood-alley-2815.jpg",
    role: "street",
    width: 1200,
    height: 1600,
    bytes: 382906,
    sha256: "2e64ebe135ab9c94cc1211bc0cad4553098c85ca6ba1e267ce8eb510b50a164d",
    commit: FIRST_SET_COMMIT,
    shows:
      "The soi of soiAlley under knee-deep flood water: beige walls, a rusted folding gate and hanging cables on the right, a weathered wooden post in the foreground, condo towers behind.",
  },
  floodSukhumvit: {
    file: "bangkok-flood-sukhumvit-bts-2810.jpg",
    role: "street",
    width: 1080,
    height: 1440,
    bytes: 388709,
    sha256: "f5defd52c02b3314208a50916f1d204b9f96eff8f94ac3830135665c7c1a2c5e",
    commit: FIRST_SET_COMMIT,
    shows:
      "Looking down from a footbridge on a flooded main road beside the BTS viaduct: cars, motorbikes and a green truck push through brown water, people wade along the right-hand kerb.",
  },
  motorbikeLane: {
    file: "bangkok-motorbike-lane-2632.jpg",
    role: "street",
    width: 900,
    height: 1600,
    bytes: 376380,
    sha256: "58241a00a16d31973e12805f681eab3a43462998870c3156b4f7d438c26c5f7d",
    commit: FIRST_SET_COMMIT,
    shows:
      "A brick sidewalk in hard sun beside a road: a long row of parked motorbikes under trees on the left, a puddle in the gutter, a BTS pillar ahead.",
  },
} as const satisfies Record<string, StreetPhoto>;

export type StreetPhotoId = keyof typeof STREET_PHOTOS;

/** The ids whose photo is a street, which is every id but the person. */
export type StreetId = {
  [K in StreetPhotoId]: (typeof STREET_PHOTOS)[K]["role"] extends "street"
    ? K
    : never;
}[StreetPhotoId];

export interface StreetScene {
  /** The finished photo: where the man is, what he does, where the lizards are. */
  readonly still: string;
  /**
   * What happens next, from the still's pose: one wordless beat of physical
   * comedy that a five-second clip can hold.
   */
  readonly clip: string;
}

export const STREET_SCENES: Readonly<Record<StreetId, StreetScene>> = {
  soiAlley: {
    still:
      "He stands in the middle of the cracked soi a few metres from the camera, hands on his hips, squinting into the sun with a half smile. Behind him a large water monitor lizard ambles across the lane toward the plants and a second one lies flat on the warm concrete by the left wall.",
    clip: "He stands in the cracked soi with his hands on his hips. He glances back at the two water monitor lizards lying on the concrete by the left wall, turns to face them, presses his palms together at his chest and bows low in a careful wai, and holds the bow far too long. The nearer lizard gets up and walks off toward the plants without a glance. He straightens up, nods to himself, satisfied, and puts his hands back on his hips.",
  },
  soiWires: {
    still:
      "He walks toward the camera down the centre of the soi, mid-stride, one hand raised in a small wave. Behind him a water monitor lizard crosses the lane near the red hydrant and another basks on top of the grey block wall under the wires.",
    clip: "He walks toward the camera down the centre of the soi, lowers his waving hand, stops and looks straight up at the tangle of overhead wires. He points at one cable and follows it with his finger from pole to pole, turning on the spot until he has gone all the way round and is dizzy. He staggers a step and steadies himself with both arms out. Behind him a water monitor lizard finishes crossing the lane.",
  },
  soiPuddle: {
    still:
      "He crouches on the dry concrete at the edge of the puddle, looking up at the camera and pointing at the water with a grin. In the puddle beside the strip of holographic litter a water monitor lizard lies half submerged, and a second one walks past the scooters at the top of the frame.",
    clip: "He crouches at the edge of the puddle, pointing at a water monitor lizard that lies half in the water. He stands, slips off his flip-flops and lines them up neatly at the water's edge, the way shoes are left at a door here, then steps into the puddle barefoot, on tiptoe, arms out for balance. The lizard lifts its head. He freezes, gives it a small polite nod and tiptoes back out to his flip-flops.",
  },
  floodStreet: {
    still:
      "He stands in the ankle-deep flood water on the yellow centre line a few metres from the camera, half turned to look back at it over his shoulder with a tired grin. Behind him two water monitor lizards swim down the middle of the street, heads and tails above the brown water.",
    clip: "He stands in ankle-deep flood water on the yellow centre line, looking back at the camera. Two water monitor lizards swim toward him down the middle of the street. He steps off the line to let them by and stoops as they pass, shoulders dropped and one hand held low, the way people here duck when they walk in front of someone. The lizards swim past without a glance. He straightens up and wades after them at a respectful distance.",
  },
  floodSoi: {
    still:
      "He stands on the flooded road beside the potted plants, soaked by the rain, arms out in a what-can-you-do shrug, grinning at the camera. Behind him a water monitor lizard swims along the gutter past the blue pickup and another climbs the kerb beside the blue bin.",
    clip: "He stands in the rain on the flooded road, arms out in a shrug. Behind him a water monitor lizard starts across the road in front of the blue pickup. He turns, steps onto the yellow centre line and holds one flat palm up to the empty street, like the guards who stop traffic at the mouth of a soi here, and waves the lizard across with big sweeping strokes of his other arm. The lizard stops, looks at him and turns back the way it came. He keeps his palm up.",
  },
  floodAlley: {
    still:
      "He wades toward the camera through the knee-deep water in the middle of the soi, shorts soaked to the hem, laughing. Behind him two water monitor lizards swim between the walls, only their heads and backs above the brown water.",
    clip: "He wades toward the camera through knee-deep water in the middle of the soi. One of his flip-flops pops up and floats away behind him. He stops, turns and wades after it in slow giant steps, but a water monitor lizard swimming between the walls reaches it first and pushes it further off with its nose. He stops with his hands on his hips and watches it go.",
  },
  floodSukhumvit: {
    still:
      "A selfie from the footbridge: he fills the lower right of the frame, head and shoulders, phone held at arm's length, eyebrows raised at the flooded road behind and below him. In the water between the cars two water monitor lizards swim along the lane markings.",
    clip: "A selfie video from the footbridge: he fills the lower right of the frame, eyebrows raised. He looks from the camera down at the flooded road, where two water monitor lizards swim along the lane markings, and silently counts them on his fingers. He turns back to the camera, slowly holds up two fingers and nods, deeply impressed.",
  },
  motorbikeLane: {
    still:
      "He stands on the brick sidewalk a few steps from the camera in the hard sun, thumb pointing back over his shoulder, deadpan. Behind him a water monitor lizard drinks from the gutter puddle and another walks along the row of parked motorbikes.",
    clip: "He stands on the brick sidewalk, thumb pointing back over his shoulder at a water monitor lizard walking along the row of parked motorbikes. He lowers the thumb, steps to the kerb and squats flat-footed beside the second lizard at the gutter puddle, forearms on his knees, the way people here wait at the roadside. He cannot hold it: he tips slowly backward and sits down on the bricks. The lizard does not move.",
  },
};

export interface StreetStill {
  /** File name under tests/fixtures/stills. */
  readonly file: string;
  readonly width: number;
  readonly height: number;
  readonly bytes: number;
  readonly sha256: string;
  /** The image-edit recording whose output this is. */
  readonly recording: string;
  /**
   * As for a photo: the commit on `main` that added these bytes, or `null`
   * in the pull request that adds them.
   */
  readonly commit: string | null;
}

/** #1235, which added the eight stills. */
const STILLS_COMMIT = "3523af7baf2a84e1c0d2ca32d0835fb9296e4733";

/**
 * The picture `google/nano-banana-3/edit` made of each scene, 4:5 at 1k: the
 * first frame of a video recording for that street.
 */
export const STREET_STILLS: Readonly<Record<StreetId, StreetStill>> = {
  soiAlley: {
    file: "soi-alley.jpg",
    width: 895,
    height: 1120,
    bytes: 235165,
    sha256: "1b5bbf901e92207c583047f90600eb476f60014da484a1f1d2a602f1e4399532",
    recording: "wavespeed/google-nano-banana-3-edit-street-scene-soi-alley",
    commit: STILLS_COMMIT,
  },
  soiWires: {
    file: "soi-wires.jpg",
    width: 895,
    height: 1120,
    bytes: 232138,
    sha256: "2af2a3dc5ab12c4a9755e9c1081b8d9eb5435498b63507d1123a76b69acaf56b",
    recording: "wavespeed/google-nano-banana-3-edit-street-scene-soi-wires",
    commit: STILLS_COMMIT,
  },
  soiPuddle: {
    file: "soi-puddle.jpg",
    width: 895,
    height: 1120,
    bytes: 261483,
    sha256: "d97c54ece435152214e68d9aabf95cd6c801a38b36234428f81594ce3ec5ce50",
    recording: "wavespeed/google-nano-banana-3-edit-street-scene-soi-puddle",
    commit: STILLS_COMMIT,
  },
  floodStreet: {
    file: "flood-street.jpg",
    width: 895,
    height: 1120,
    bytes: 222746,
    sha256: "c3fd23f3c6a4b3a9c49822a39b9a72b4a29a73acfe71149388e046b50781a1f5",
    recording: "wavespeed/google-nano-banana-3-edit-street-scene",
    commit: STILLS_COMMIT,
  },
  floodSoi: {
    file: "flood-soi.jpg",
    width: 895,
    height: 1120,
    bytes: 269754,
    sha256: "721900cea54b0b4dc2dfeb6596523b5e29422a69bd4893a141acadb3dcd660f3",
    recording: "wavespeed/google-nano-banana-3-edit-street-scene-flood-soi",
    commit: STILLS_COMMIT,
  },
  floodAlley: {
    file: "flood-alley.jpg",
    width: 895,
    height: 1120,
    bytes: 239676,
    sha256: "a0db0bc2e555617a25614c41727b75b477cbe43823a8f80ffe4b4d877ccd779f",
    recording: "wavespeed/google-nano-banana-3-edit-street-scene-flood-alley",
    commit: STILLS_COMMIT,
  },
  floodSukhumvit: {
    file: "flood-sukhumvit.jpg",
    width: 895,
    height: 1120,
    bytes: 254524,
    sha256: "9c2b1ca5518fa87fc0e9027463580f05d2fb07077ad35b0b7695403871ca412f",
    recording:
      "wavespeed/google-nano-banana-3-edit-street-scene-flood-sukhumvit",
    commit: STILLS_COMMIT,
  },
  motorbikeLane: {
    file: "motorbike-lane.jpg",
    width: 895,
    height: 1120,
    bytes: 287074,
    sha256: "d9435b3a3dce5aaf3d77fe3fc0cb317da6b28d8d441884d51ac93bcd43545f0f",
    recording:
      "wavespeed/google-nano-banana-3-edit-street-scene-motorbike-lane",
    commit: STILLS_COMMIT,
  },
};

/** How a provider names the two inputs of an image edit inside a prompt. */
export interface StreetSceneRefs {
  readonly person: string;
  readonly street: string;
}

/** For a provider with no reference token: the inputs in the order sent. */
export const STREET_SCENE_REFS: StreetSceneRefs = {
  person: "the first image",
  street: "the second image",
};

/** How a provider names a still it takes as a reference, not a first frame. */
export interface StillRefs {
  readonly still: string;
  /** `danang`, when the endpoint also gets his face close up. */
  readonly face?: string;
}

/** What the man wears in every picture and clip. */
export const OUTFIT =
  "an olive-green crew-neck T-shirt, black shorts and black flip-flops";

const KEEP_STREET =
  "Keep the street exactly as photographed: same framing, light, walls, wires and water.";

const PHONE_PHOTO =
  "A real, casual phone photo for Instagram: natural colour, no filter, no text, nobody else added.";

/** A clip is physical comedy and street sound: no one talks in it. */
export const NOBODY_SPEAKS =
  "Nobody speaks: no dialogue, no voice-over, no captions.";

/** How he carries a beat: the joke is on him and he does not know it. */
const PLAYED_STRAIGHT =
  "He plays it completely straight: earnest and unhurried.";

export const PHONE_VIDEO =
  "Handheld vertical phone video in real time, natural colour, street sound only: no music, no text";

/** The man is in the clip: keep everyone else out of it. */
const CLIP_STYLE = `${NOBODY_SPEAKS} ${PHONE_VIDEO}, nobody else added.`;

const RAW_ROOT = "https://raw.githubusercontent.com/justintanner/apicity";

/**
 * The public URL of a committed fixture. One that has not landed on `main`
 * has none: nothing can fetch it yet.
 */
function pinnedUrl(
  folder: string,
  file: string,
  commit: string | null,
  table: string
): string {
  if (commit === null) {
    throw new Error(
      `${file} is not on main yet: set its commit in ${table} once it has landed`
    );
  }
  return `${RAW_ROOT}/${commit}/tests/fixtures/${folder}/${file}`;
}

function dataUrl(bytes: Buffer): string {
  return `data:${STREET_PHOTO_MIME_TYPE};base64,${bytes.toString("base64")}`;
}

/** Absolute path of a photo, for multipart uploads and file reads. */
export function photoPath(id: StreetPhotoId): string {
  return path.resolve(
    import.meta.dirname,
    "fixtures",
    "photos",
    STREET_PHOTOS[id].file
  );
}

export function photoBytes(id: StreetPhotoId): Buffer {
  return readFileSync(photoPath(id));
}

/** The public URL of a photo entry, pinned to the commit that added it. */
export function pinnedUrlOf(photo: StreetPhoto): string {
  return pinnedUrl("photos", photo.file, photo.commit, "STREET_PHOTOS");
}

/**
 * The photo as a public URL, for endpoints that fetch their inputs. GitHub
 * serves the committed bytes as `image/jpeg`.
 */
export function photoUrl(id: StreetPhotoId): string {
  return pinnedUrlOf(STREET_PHOTOS[id]);
}

/** The photo as a data URL, for endpoints that take image bytes inline. */
export function photoDataUrl(id: StreetPhotoId): string {
  return dataUrl(photoBytes(id));
}

/** Absolute path of a street's still. */
export function stillPath(street: StreetId): string {
  return path.resolve(
    import.meta.dirname,
    "fixtures",
    "stills",
    STREET_STILLS[street].file
  );
}

export function stillBytes(street: StreetId): Buffer {
  return readFileSync(stillPath(street));
}

/** The public URL of a still entry, pinned to the commit that added it. */
export function pinnedStillUrlOf(still: StreetStill): string {
  return pinnedUrl("stills", still.file, still.commit, "STREET_STILLS");
}

/** The street's still as a public URL, for endpoints that fetch their inputs. */
export function stillUrl(street: StreetId): string {
  return pinnedStillUrlOf(STREET_STILLS[street]);
}

/** The street's still as a data URL, for endpoints that take bytes inline. */
export function stillDataUrl(street: StreetId): string {
  return dataUrl(stillBytes(street));
}

/**
 * The prompt for an image edit fed `danang` and the street: the finished
 * Instagram photo of the man in that street.
 */
export function scenePhotoPrompt(
  street: StreetId,
  refs: StreetSceneRefs = STREET_SCENE_REFS
): string {
  return [
    `Put the man from ${refs.person} into the street in ${refs.street}.`,
    STREET_SCENES[street].still,
    `He keeps the face and hair he has in ${refs.person} and wears ${OUTFIT}.`,
    KEEP_STREET,
    PHONE_PHOTO,
  ].join(" ");
}

/** Says which inputs hold the man, for an endpoint that only refers to them. */
function stillIntro(refs: StillRefs): string {
  const scene = `The man, the street and the water monitor lizards are the ones in ${refs.still}.`;
  if (refs.face === undefined) return scene;
  return `${scene} His face is shown close up in ${refs.face}.`;
}

/**
 * The prompt for a clip made from the street's still: what happens next, as
 * one wordless beat. Image-to-video sends the still as its first frame and
 * needs no `refs`; a reference-to-video endpoint that takes images names the
 * still, and `danang` when it also gets his face, through `refs`.
 */
export function stillClipPrompt(street: StreetId, refs?: StillRefs): string {
  const beat = [STREET_SCENES[street].clip, PLAYED_STRAIGHT, CLIP_STYLE];
  if (refs === undefined) return beat.join(" ");
  return [stillIntro(refs), ...beat].join(" ");
}

/** A text-only clip needs the setting and outfit that a still would supply. */
export function textClipPrompt(street: StreetId): string {
  return [
    STREET_PHOTOS[street].shows,
    `A man wears ${OUTFIT}.`,
    stillClipPrompt(street),
  ].join(" ");
}

export interface StreetFirstLastFrames {
  readonly first: StreetId;
  readonly last: StreetId;
  readonly prompt: string;
}

/**
 * One soi dry and flooded, for first-and-last-frame calls: the first frame is
 * `stillUrl(first)` and the last is `stillUrl(last)`.
 */
export const STREET_FIRST_LAST_FRAMES: StreetFirstLastFrames = {
  first: "soiAlley",
  last: "floodAlley",
  prompt: [
    "The same Bangkok soi before and after a storm, in one take. He stands in",
    "the dry soi with his hands on his hips. The sky darkens, heavy rain",
    "starts and brown flood water rises between the walls until it is knee",
    "deep, and he has not moved. Then he wades toward the camera, laughing, as",
    "two water monitor lizards swim in behind him.",
    CLIP_STYLE,
  ].join(" "),
};

/** For an endpoint that animates a single portrait: `danang` alone. */
export const PORTRAIT_CLIP_PROMPT = [
  "The man looks out of the cable-car window at the forest sliding past,",
  "then turns back to the camera and grins. The cabin sways gently.",
  "Real-time phone video, natural colour: no music, no text.",
].join(" ");
