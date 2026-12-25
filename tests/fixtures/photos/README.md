# Input photos for media-to-media recordings

The only images a new recording feeds into a generation. `danang.jpg` is the
operator, the only person; the other eight are his own street photos of
Bangkok. Use them through `tests/street-scene-helpers.ts`, which lists every
photo with its size and hash, pairs each street with a scene and builds the
prompt.

`tests/unit/street-scene-fixtures.test.ts` holds this folder to that list:
exact bytes, a baseline JPEG, and no Exif, GPS, XMP, ICC or IPTC segment.

## Adding or replacing a photo

Only the operator's own photos, and only what can be public: no identifiable
bystander, no readable number plate, no house number.

```bash
tests/fixtures/photos/prepare.sh <source> \
  tests/fixtures/photos/<place>-<subject>-<library number>.jpg [x,y,w,h ...]
```

`prepare.sh` turns the source upright, converts it to sRGB, resizes it to the
largest long side that fits 400 kB (1920 px at most), removes every metadata
segment and blurs each optional rectangle (percent of the output image). The
number in a file name is the photo's sequence number in the operator's
library, which is enough for him to find the original.

Then add the photo to `STREET_PHOTOS` with its size and sha256, write its
scene in `STREET_SCENES`, and look at the result at full size before it is
committed.

`commit` in that entry is `null` in the pull request that adds the photo:
nothing can fetch the file yet, and `photoUrl` says so. Once it has landed, a
second pull request sets `commit` to the commit on `main` that added the file.
`photoUrl` pins to it so that a recorded request body never changes. A
recording that sends the bytes (`photoDataUrl`) does not need it.

## Blurred regions in this set

| File                                   | Blurred                 | Rectangle           |
| -------------------------------------- | ----------------------- | ------------------- |
| `bangkok-soi-alley-1678.jpg`           | a house-number plate    | `64.3,33.7,3.4,2.1` |
| `bangkok-flood-alley-2815.jpg`         | the same plate          | `72.8,35.3,3.0,1.9` |
| `bangkok-flood-soi-2814.jpg`           | a pickup's number plate | `5.0,49.2,5.8,1.8`  |
| `bangkok-flood-sukhumvit-bts-2810.jpg` | a truck's number plate  | `54.8,57.4,2.8,1.3` |
