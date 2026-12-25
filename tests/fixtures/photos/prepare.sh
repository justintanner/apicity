#!/usr/bin/env bash
# prepare.sh <source> <output.jpg> [x,y,w,h ...]
#
# Turns one of the operator's own photos into a public fixture: upright,
# converted to sRGB, resized, re-encoded as a baseline JPEG with every
# metadata segment removed (Exif, GPS, XMP, ICC, IPTC), at most MAX_BYTES.
#
# Each optional "x,y,w,h" is a rectangle in percent of the output image that
# is blurred beyond reading: a number plate, a house number.
#
# The largest long side that fits the size cap at a quality of 78 or better
# wins; it prints what it chose. Needs ImageMagick 7 (with HEIC support for
# iPhone sources) and an sRGB profile, which macOS ships at the default path.
set -euo pipefail

SRGB_PROFILE="${SRGB_PROFILE:-/System/Library/ColorSync/Profiles/sRGB Profile.icc}"
MAX_BYTES="${MAX_BYTES:-400000}"
SIDES="${SIDES:-1920 1600 1440 1280}"
QUALITIES="${QUALITIES:-84 82 80 78}"
FLOOR_QUALITIES="${FLOOR_QUALITIES:-76 74 72}"

if [ "$#" -lt 2 ]; then
  sed -n '2,13p' "$0" >&2
  exit 2
fi

src="$1"
out="$2"
shift 2
REDACTIONS=("$@")

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# Upright, sRGB pixels at the requested long side, nothing but pixels kept.
resize() {
  local side="$1"
  local args=("$src" -auto-orient)
  # iPhone HEIC carries Display P3. A source with no profile is already sRGB.
  if [ -n "$(magick identify -format '%[profile:icc]' "$src" 2>/dev/null)" ]; then
    args+=(-profile "$SRGB_PROFILE")
  fi
  magick "${args[@]}" -resize "${side}x${side}>" -strip "$work/pixels.miff"
}

# Blurs one "x,y,w,h" percent rectangle of pixels.miff in place.
redact() {
  local px py pw ph w h x y rw rh
  IFS=, read -r px py pw ph <<<"$1"
  w="$(magick identify -format '%w' "$work/pixels.miff")"
  h="$(magick identify -format '%h' "$work/pixels.miff")"
  read -r x y rw rh < <(awk -v w="$w" -v h="$h" -v px="$px" -v py="$py" \
    -v pw="$pw" -v ph="$ph" \
    'BEGIN { printf "%d %d %d %d\n", w*px/100, h*py/100, w*pw/100 + 1, h*ph/100 + 1 }')
  magick "$work/pixels.miff" \
    \( -clone 0 -crop "${rw}x${rh}+${x}+${y}" +repage -scale 12% \
    -scale "${rw}x${rh}!" -blur 0x2 \) \
    -geometry "+${x}+${y}" -composite "$work/pixels.miff"
}

encode() {
  local quality="$1"
  magick "$work/pixels.miff" -strip -sampling-factor 4:2:0 -interlace none \
    -quality "$quality" "jpg:$work/out.jpg"
}

# Keeps the encode when it fits; prints what was chosen.
accept() {
  local side="$1" quality="$2" bytes
  bytes="$(wc -c <"$work/out.jpg" | tr -d ' ')"
  [ "$bytes" -le "$MAX_BYTES" ] || return 1
  cp -f "$work/out.jpg" "$out"
  printf '%s  side=%s quality=%s bytes=%s size=%s\n' "$(basename "$out")" \
    "$side" "$quality" "$bytes" "$(magick identify -format '%wx%h' "$out")"
}

last_side=""
for side in $SIDES; do
  last_side="$side"
  resize "$side"
  for rectangle in ${REDACTIONS[@]+"${REDACTIONS[@]}"}; do
    redact "$rectangle"
  done
  for quality in $QUALITIES; do
    encode "$quality"
    if accept "$side" "$quality"; then exit 0; fi
  done
done

# pixels.miff still holds the smallest long side.
for quality in $FLOOR_QUALITIES; do
  encode "$quality"
  if accept "$last_side" "$quality"; then exit 0; fi
done

echo "could not fit $(basename "$out") under $MAX_BYTES bytes" >&2
exit 1
