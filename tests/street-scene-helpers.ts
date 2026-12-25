import { readFileSync } from "node:fs";
import path from "node:path";

// Inputs for every new media-to-media recording (ac-jahq9y): the operator's
// profile shot and eight of his own street photos of Bangkok, with one written
// scene per street. The scene is what makes a paid generation worth keeping:
// the man in the green shirt in a real Thai street, monitor lizards behind
// him, shot like an ordinary Instagram phone photo.
//
// Which inputs an endpoint gets:
//
//   image edit, reference-to-image   danang + a street   scenePhotoPrompt
//   reference-to-video               danang + a street   sceneClipPrompt
//   image-to-video (one first frame) a street            sceneAmbientPrompt
//   first and last frame             STREET_FIRST_LAST_FRAMES
//   portrait only (avatar, lip-sync) danang              PORTRAIT_CLIP_PROMPT
//
// Only an endpoint that takes a reference image can put the man in the
// street: a single first frame gets the street alone and the clip brings it
// to life.
//
// An endpoint that fetches its inputs gets `photoUrl(id)`; one that takes
// bytes gets `photoDataUrl`, `photoBytes` or `photoPath`.
//
// Take the street with the fewest recordings, so the outputs differ:
//
//   grep -rhoE '"(soi|flood|motorbike)[A-Za-z]+"' tests/integration \
//     | sort | uniq -c
//
// Never edit a scene per model. A model that names its inputs with a token
// (for example `@Image1`) gets that token through `refs`. A recorded request
// body holds the prompt, so a scene that has a recording changes only
// together with a re-record of every test that uses it.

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
  /** The same moment as a short clip with the man in it. */
  readonly clip: string;
  /** The street alone coming to life, for a single first frame. */
  readonly ambient: string;
}

export const STREET_SCENES: Readonly<Record<StreetId, StreetScene>> = {
  soiAlley: {
    still:
      "He stands in the middle of the cracked soi a few metres from the camera, hands on his hips, squinting into the sun with a half smile. Behind him a large water monitor lizard ambles across the lane toward the plants and a second one lies flat on the warm concrete by the left wall.",
    clip: "He walks toward the camera down the middle of the cracked soi. Behind him a large water monitor lizard crosses the lane, tongue flicking; he glances back at it, shrugs and keeps walking.",
    ambient:
      "A large water monitor lizard walks out from the plants at the far end of the soi and crosses the cracked concrete toward the camera, tongue flicking, while the cables sway in a light wind.",
  },
  soiWires: {
    still:
      "He walks toward the camera down the centre of the soi, mid-stride, one hand raised in a small wave. Behind him a water monitor lizard crosses the lane near the red hydrant and another basks on top of the grey block wall under the wires.",
    clip: "He walks toward the camera down the centre of the soi and waves. A water monitor lizard drops off the grey block wall behind him and crosses the lane; he turns to watch it go, then looks back at the camera and laughs.",
    ambient:
      "Clouds drift over the wires. A water monitor lizard climbs down from the grey block wall by the red hydrant and walks slowly across the empty soi.",
  },
  soiPuddle: {
    still:
      "He crouches on the dry concrete at the edge of the puddle, looking up at the camera and pointing at the water with a grin. In the puddle beside the strip of holographic litter a water monitor lizard lies half submerged, and a second one walks past the scooters at the top of the frame.",
    clip: "He crouches at the edge of the puddle and points at the water. A water monitor lizard lying half submerged lifts its head, slides out and walks off past the scooters; he watches it go and looks up at the camera, impressed.",
    ambient:
      "The puddle ripples. A water monitor lizard surfaces beside the strip of holographic litter, climbs out onto the wet concrete and walks away toward the scooters.",
  },
  floodStreet: {
    still:
      "He stands in the ankle-deep flood water on the yellow centre line a few metres from the camera, half turned to look back at it over his shoulder with a tired grin. Behind him two water monitor lizards swim down the middle of the street, heads and tails above the brown water.",
    clip: "He wades toward the camera along the yellow centre line through ankle-deep flood water. Two water monitor lizards swim past him down the street; he stops, watches them go and spreads his hands at the camera.",
    ambient:
      "Light rain dimples the flood water. Two water monitor lizards swim down the middle of the street toward the camera, heads up, leaving slow wakes across the yellow centre line.",
  },
  floodSoi: {
    still:
      "He stands on the flooded road beside the potted plants, soaked by the rain, arms out in a what-can-you-do shrug, grinning at the camera. Behind him a water monitor lizard swims along the gutter past the blue pickup and another climbs the kerb beside the blue bin.",
    clip: "Rain falls. He splashes toward the camera past the potted plants and shrugs, laughing, while a water monitor lizard swims along the flooded gutter behind him and climbs out beside the blue pickup.",
    ambient:
      "Rain falls and the flood water runs across the road. A water monitor lizard swims along the gutter past the blue pickup and hauls itself onto the kerb by the blue bin.",
  },
  floodAlley: {
    still:
      "He wades toward the camera through the knee-deep water in the middle of the soi, shorts soaked to the hem, laughing. Behind him two water monitor lizards swim between the walls, only their heads and backs above the brown water.",
    clip: "He wades toward the camera through the knee-deep water in the middle of the soi. A water monitor lizard swims across behind him; he looks back, yelps, laughs and wades faster.",
    ambient:
      "Rain rings spread on the brown water. A water monitor lizard swims slowly up the flooded soi past the wooden post, its tail sweeping from side to side.",
  },
  floodSukhumvit: {
    still:
      "A selfie from the footbridge: he fills the lower right of the frame, head and shoulders, phone held at arm's length, eyebrows raised at the flooded road behind and below him. In the water between the cars two water monitor lizards swim along the lane markings.",
    clip: "A selfie video from the footbridge: he turns the phone from his own raised eyebrows to the flooded road below, where two water monitor lizards swim along the lane markings between the cars and motorbikes pushing through the water.",
    ambient:
      "Cars and motorbikes push slowly through the brown water and their wakes reach the kerb where people wade. Two water monitor lizards swim along the lane markings between them.",
  },
  motorbikeLane: {
    still:
      "He stands on the brick sidewalk a few steps from the camera in the hard sun, thumb pointing back over his shoulder, deadpan. Behind him a water monitor lizard drinks from the gutter puddle and another walks along the row of parked motorbikes.",
    clip: "He walks along the brick sidewalk toward the camera. A water monitor lizard climbs out of the gutter puddle behind him and crosses the sidewalk toward the parked motorbikes; he points a thumb at it without turning round, deadpan.",
    ambient:
      "Leaves move in the trees over the parked motorbikes. A water monitor lizard climbs out of the gutter puddle, crosses the brick sidewalk and disappears between the motorbikes.",
  },
};

/** How a provider names the two inputs inside a prompt. */
export interface StreetSceneRefs {
  readonly person: string;
  readonly street: string;
}

/** For a provider with no reference token: the inputs in the order sent. */
export const STREET_SCENE_REFS: StreetSceneRefs = {
  person: "the first image",
  street: "the second image",
};

const OUTFIT =
  "an olive-green crew-neck T-shirt, black shorts and black flip-flops";

const KEEP_STREET =
  "Keep the street exactly as photographed: same framing, light, walls, wires and water.";

const PHONE_PHOTO =
  "A real, casual phone photo for Instagram: natural colour, no filter, no text, nobody else added.";

const PHONE_VIDEO =
  "Handheld vertical phone video in real time, natural colour, street sound only: no music, no text";

/** The man is in the clip: keep everyone else out of it. */
const CLIP_STYLE = `${PHONE_VIDEO}, nobody else added.`;

/** Nobody is put into the street at all. */
const AMBIENT_STYLE = `${PHONE_VIDEO}, no people added.`;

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

/**
 * The public URL of a photo entry. A photo that has not landed on `main` has
 * none: nothing can fetch it yet.
 */
export function pinnedUrlOf(photo: StreetPhoto): string {
  if (photo.commit === null) {
    throw new Error(
      `${photo.file} is not on main yet: set its commit in STREET_PHOTOS once it has landed`
    );
  }
  return `https://raw.githubusercontent.com/justintanner/apicity/${photo.commit}/tests/fixtures/photos/${photo.file}`;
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
  return `data:${STREET_PHOTO_MIME_TYPE};base64,${photoBytes(id).toString("base64")}`;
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

/**
 * The prompt for a reference-to-video call fed `danang` and the street: the
 * same moment as a short clip.
 */
export function sceneClipPrompt(
  street: StreetId,
  refs: StreetSceneRefs = STREET_SCENE_REFS
): string {
  return [
    `The man from ${refs.person} is in the street shown in ${refs.street}.`,
    STREET_SCENES[street].clip,
    `He keeps the face and hair he has in ${refs.person} and wears ${OUTFIT}.`,
    CLIP_STYLE,
  ].join(" ");
}

/**
 * The prompt for an image-to-video call whose only input is the street as
 * its first frame. Nobody is added; the street comes to life.
 */
export function sceneAmbientPrompt(street: StreetId): string {
  return [
    STREET_SCENES[street].ambient,
    "The camera stays where the photo was taken.",
    AMBIENT_STYLE,
  ].join(" ");
}

export interface StreetFirstLastFrames {
  readonly first: StreetId;
  readonly last: StreetId;
  readonly prompt: string;
}

/** One soi photographed dry and flooded, for first-and-last-frame calls. */
export const STREET_FIRST_LAST_FRAMES: StreetFirstLastFrames = {
  first: "soiAlley",
  last: "floodAlley",
  prompt: [
    "The same Bangkok soi before and after a storm. The sky darkens, heavy",
    "rain starts and brown flood water rises between the walls until it is",
    "knee deep; a water monitor lizard swims in as the rain eases.",
    AMBIENT_STYLE,
  ].join(" "),
};

/** For an endpoint that animates a single portrait: `danang` alone. */
export const PORTRAIT_CLIP_PROMPT = [
  "The man looks out of the cable-car window at the forest sliding past,",
  "then turns back to the camera and grins. The cabin sways gently.",
  "Real-time phone video, natural colour: no music, no text.",
].join(" ");
