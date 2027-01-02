# EXPERIMENT ac-1see66. Sourced: cargo arguments for one optimisation level.
# "mix" is z everywhere but in the crates a judgment runs through.
case "$1" in
  mix) OPT=(--config 'profile.release.opt-level="z"')
    for name in apicity-script apicity-check serde_json; do
      OPT+=(--config "profile.release.package.$name.opt-level=3")
    done ;;
  [0-3]) OPT=(--config "profile.release.opt-level=$1") ;;
  *) OPT=(--config "profile.release.opt-level=\"$1\"") ;;
esac
