#!/usr/bin/env bash
# EXPERIMENT ac-1see66. Build one WebAssembly crate one way:
#   suite/size/build.sh <crate> <label> [cargo arguments…]
# Writes target/size/<label>.wasm (names taken out, as it ships),
# <label>.named.wasm and <label>.map (for inspect.mjs). The release profile
# of the workspace has fat LTO, one codegen unit, panic=abort and strip.
set -euo pipefail
cd "$(dirname "$0")/../.."
crate=$1 label=$2
shift 2
out=$PWD/target/size
mkdir -p "$out"
sources=${CARGO_HOME:-$HOME/.cargo}/registry/src
sep=$'\x1f'
export CARGO_ENCODED_RUSTFLAGS="--remap-path-prefix=$sources=/cargo${sep}-Clink-arg=-Map=$out/$label.map${sep}-Clink-arg=--demangle${EXTRA_LINK:+$sep$EXTRA_LINK}"
CARGO_PROFILE_RELEASE_STRIP=none cargo build --release --locked \
  --target wasm32-unknown-unknown --target-dir "target/size-build/$label" -p "$crate" "$@"
cp "target/size-build/$label/wasm32-unknown-unknown/release/${crate//-/_}.wasm" "$out/$label.named.wasm"
node suite/size/inspect.mjs strip "$out/$label.named.wasm" "$out/$label.wasm"
ls -l "$out/$label.wasm"
