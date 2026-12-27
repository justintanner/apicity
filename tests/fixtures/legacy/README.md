# Retired input images

Kept only for the committed recordings of older tests. Never use them in a
new test: a new recording takes its inputs from `tests/fixtures/photos/` and
`tests/fixtures/stills/` through `tests/street-scene-helpers.ts`.

- This folder: the `cat1.jpg` and `man.jpg` replaced on 2026-10-27.
- `2026-12/`: the `cat1.jpg`, `man.jpg`, `charsheet.png`, `beach.png` and
  `studio-bg.jpg` replaced on 2026-12-25. A recording that fetched one of
  them by URL pins a commit that still serves it from `tests/fixtures/`.

When you re-record a test that reads from this folder, move it to a street
scene instead of recording these bytes again.

## The cat is leaving

Operator, 2026-12-27: the cat pictures and clips go. A test that read one
asks `tests/retired-input-helpers.ts` for it. That replays, throws when the
test is recorded, and `tests/unit/retired-input-helpers.test.ts` lists the
only tests that may ask.

Deleted: `cat2.jpg` of both sets, `2026-12/openai-image-edits.png` (the cat's
face, which no test read) and the clip `tests/fixtures/jump.mp4`. Their tests
upload the file or replay without matching the body, so they get a stand-in
of the same length with every byte zero.

Still here: `cat1.jpg` of both sets and the clip
`tests/fixtures/cat1-kling-o3-3s.mp4`. On 2026-12-27, 54 test files put their
bytes in a JSON body. The harness keys such a recording to a hash of the
whole body and stores a placeholder in place of the data, so those recordings
replay against these exact bytes only. Each file is deleted when the tests
keyed to it have been recorded again from a street scene (`ac-vldugz`).
