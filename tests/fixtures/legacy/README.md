# Retired input images

Kept only for the committed recordings of older tests. Never use them in a
new test: a new recording takes its inputs from `tests/fixtures/photos/` and
`tests/fixtures/stills/` through `tests/street-scene-helpers.ts`.

- This folder: the `man.jpg` replaced on 2026-10-27.
- `2026-12/`: the `man.jpg`, `charsheet.png`, `beach.png` and `studio-bg.jpg`
  replaced on 2026-12-25. A recording that fetched one of them by URL pins a
  commit that still serves it from `tests/fixtures/`.

When you re-record a test that reads from this folder, move it to a street
scene instead of recording these bytes again.

## The cat is gone

Operator, 2026-12-27: the cat pictures and clips go. The last three files,
`cat1.jpg` of both sets and the clip `tests/fixtures/cat1-kling-o3-3s.mp4`,
were deleted in `ac-vldugz`.

A test that read one asks `tests/retired-input-helpers.ts` for it and gets a
stand-in of the same length with every byte zero. The helper throws when the
test is recorded, and `tests/unit/retired-input-helpers.test.ts` lists the
only tests that may ask.

A test that uploads the file, or replays without matching the body, needs
nothing else. A test that puts the bytes in a JSON body looks its recording up
with `setupPollyByStoredBody` (`tests/harness.ts`). The cassette holds a
placeholder in place of the data and its entry is keyed to that stored body,
so the stand-in finds it, and a changed prompt or parameter still does not.
Nothing was recorded again for this: each old key was first computed from the
stored body with the deleted file put back, and replaced only when it came out
exactly.
