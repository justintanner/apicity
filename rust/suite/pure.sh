#!/usr/bin/env bash
# Node-free pure-Rust test run inside a loopback-only network jail.
#
# Usage (from rust/ or the repository root, with `node` absent from PATH and
# the pinned Rust toolchain's own bin/ on PATH, after `cargo fetch --locked`):
#   bash rust/suite/pure.sh
#   bash rust/suite/pure.sh -p apicity-cost   # warm iteration on one crate
#
# Fails immediately if `node` can be started or if cargo is a mise shim.
set -euo pipefail

SCRIPT_PATH="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
RUST_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

assert_no_node() {
  if command -v node >/dev/null 2>&1; then
    echo "pure.sh: refusing to run because node is on PATH: $(command -v node)" >&2
    exit 1
  fi
  if node --version >/dev/null 2>&1; then
    echo "pure.sh: refusing to run because node could be started" >&2
    exit 1
  fi
  local cargo_bin
  cargo_bin="$(command -v cargo 2>/dev/null || true)"
  if [[ -z "$cargo_bin" ]]; then
    echo "pure.sh: cargo is not on PATH; put the toolchain's own bin/ on PATH" >&2
    exit 1
  fi
  case "$cargo_bin" in
    */mise/shims/*)
      echo "pure.sh: refusing mise cargo shim ($cargo_bin) because it puts node on PATH for children; call the toolchain's own cargo" >&2
      exit 1
      ;;
  esac
  if [[ -x "$(dirname "$cargo_bin")/node" ]]; then
    echo "pure.sh: refusing cargo directory ($(dirname "$cargo_bin")) that also contains node" >&2
    exit 1
  fi
}

has_only_loopback_linux() {
  [[ -r /proc/self/net/dev ]] || return 1
  local found_lo=0
  local line name flags_file flags_raw flags_val
  while IFS= read -r line; do
    [[ "$line" == *:* ]] || return 1
    name="${line%%:*}"
    name="${name#"${name%%[![:space:]]*}"}"
    name="${name%"${name##*[![:space:]]}"}"
    if [[ "$name" == "lo" ]]; then
      found_lo=1
    else
      flags_file="/sys/class/net/$name/flags"
      if [[ ! -r "$flags_file" ]]; then
        return 1
      fi
      flags_raw="$(<"$flags_file")"
      flags_val=$((flags_raw))
      if (( (flags_val & 1) != 0 )); then
        return 1
      fi
    fi
  done < <(tail -n +3 /proc/self/net/dev)
  (( found_lo == 1 ))
}

now_ms() {
  local ms
  if command -v perl >/dev/null 2>&1; then
    ms="$(LC_ALL=C perl -MTime::HiRes=clock_gettime,CLOCK_MONOTONIC -e 'printf "%.0f\n", clock_gettime(CLOCK_MONOTONIC) * 1000' 2>/dev/null || true)"
    if [[ "$ms" =~ ^[0-9]+$ ]]; then
      echo "$ms"
      return
    fi
  fi
  if [[ -r /proc/uptime ]]; then
    awk '{ printf "%.0f\n", $1 * 1000 }' /proc/uptime
    return
  fi
  ms="$(date +%s%3N 2>/dev/null || true)"
  if [[ "$ms" =~ ^[0-9]+$ ]]; then
    echo "$ms"
  elif command -v perl >/dev/null 2>&1; then
    LC_ALL=C perl -MTime::HiRes=time -e 'printf "%.0f\n", time * 1000'
  else
    echo "$(($(date +%s) * 1000))"
  fi
}

format_secs() {
  awk -v ms="$1" 'BEGIN { if (ms < 0) ms = 0; printf "%.3f", ms / 1000.0 }'
}

assert_no_node
unset APICITY_ORACLE

OS="$(uname -s)"
if [[ "$OS" == "Linux" ]]; then
  if ! has_only_loopback_linux; then
    if unshare -rn true 2>/dev/null; then
      exec unshare -rn bash -euc 'ip link set lo up; exec "$@"' -- bash "$SCRIPT_PATH" "$@"
    elif sudo -n true 2>/dev/null; then
      env_args=("HOME=${HOME:-}" "PATH=$PATH")
      for var in CARGO_HOME RUSTUP_HOME CARGO_BUILD_JOBS CARGO_PROFILE_RELEASE_LTO CARGO_PROFILE_RELEASE_CODEGEN_UNITS CARGO_PROFILE_RELEASE_PANIC TMPDIR LANG; do
        if [[ -n "${!var:-}" ]]; then
          env_args+=("$var=${!var}")
        fi
      done
      exec sudo unshare --net bash -euc '
        ip link set lo up
        exec setpriv --reuid="$SUDO_UID" --regid="$SUDO_GID" --init-groups -- "$@"
      ' -- env "${env_args[@]}" bash "$SCRIPT_PATH" "$@"
    else
      echo "pure.sh: cannot enter a loopback-only network namespace (unshare -rn failed and passwordless sudo unavailable)" >&2
      exit 1
    fi
  fi
  # Re-check after entering the namespace (in case sudo or shell altered PATH).
  assert_no_node
elif [[ "$OS" == "Darwin" ]]; then
  SANDBOX_EXEC="/usr/bin/sandbox-exec"
  if [[ ! -x "$SANDBOX_EXEC" ]]; then
    echo "pure.sh: missing $SANDBOX_EXEC on macOS" >&2
    exit 1
  fi
  JAIL_PROFILE=$'(version 1)\n(allow default)\n(deny network-outbound)\n(allow network-outbound (remote ip "localhost:*"))\n'
else
  echo "pure.sh: unsupported OS $OS (expected Linux or Darwin)" >&2
  exit 1
fi

cd "$RUST_DIR"

total_start="$(now_ms)"

run_jailed() {
  if [[ "$OS" == "Darwin" ]]; then
    "$SANDBOX_EXEC" -p "$JAIL_PROFILE" "$@"
  else
    "$@"
  fi
}

packages=(--workspace)
replay=(all)
if (( $# )); then
  if [[ $# != 2 || "$1" != -p || -z "$2" ]]; then
    echo "usage: pure.sh [-p crate]" >&2
    exit 2
  fi
  packages=(-p "$2")
  replay=(suite)
  # Follow normal dependency edges to the modules used by the native
  # replay. With no module (e.g. the runner itself), replay every file.
  consumers="$(run_jailed cargo tree --locked --offline --workspace --edges normal --prefix none --invert "$2")"
  while read -r name _; do
    case "$name" in
      apicity-wasm) replay+=(--module core) ;;
      apicity-cost-wasm) replay+=(--module cost) ;;
      apicity-har-wasm) replay+=(--module har) ;;
    esac
  done <<< "$consumers"
fi

step1_start="$(now_ms)"
if [[ "$OS" == "Darwin" ]]; then
  # macOS sandbox-exec cannot nest, and apicity-cli's integration tests apply
  # sandbox-exec to every CLI child themselves (common/mod.rs).
  if (( ! $# )); then
    run_jailed cargo test --release --workspace --exclude apicity-cli --locked --offline
  elif [[ "$2" != apicity-cli ]]; then
    run_jailed cargo test --release "${packages[@]}" --locked --offline
  fi
  if [[ "${2:-apicity-cli}" == apicity-cli ]]; then
    run_jailed cargo test --release -p apicity-cli --bins --locked --offline
    cargo test --release -p apicity-cli --tests --locked --offline
  fi
else
  cargo test --release "${packages[@]}" --locked --offline
fi
run_jailed cargo build --release --bin apicity-test --locked --offline
step1_ms=$(( $(now_ms) - step1_start ))
echo "pure.sh: cargo test --release ${packages[*]} --locked --offline: $(format_secs "$step1_ms") s"

step2_start="$(now_ms)"
run_jailed ./target/release/apicity-test "${replay[@]}"
step2_ms=$(( $(now_ms) - step2_start ))
echo "pure.sh: ./target/release/apicity-test ${replay[*]}: $(format_secs "$step2_ms") s"

step3_start="$(now_ms)"
run_jailed ./target/release/apicity-test ledger --check
step3_ms=$(( $(now_ms) - step3_start ))
echo "pure.sh: ./target/release/apicity-test ledger --check: $(format_secs "$step3_ms") s"

total_ms=$(( $(now_ms) - total_start ))
echo "pure.sh: total: $(format_secs "$total_ms") s"
