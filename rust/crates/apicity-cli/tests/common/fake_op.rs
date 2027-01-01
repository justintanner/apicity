//! A stand-in for 1Password's `op`, for the cases that need one.
//!
//! The real `op` is never on a case's `PATH`. This is a real program all the
//! same: a shell script in the case's own `bin/`, which both CLIs start the
//! way they would start `op`. It writes every call it gets, the token it was
//! handed and the template it read to `op.log`, which is compared like every
//! other file, and answers from files the case puts beside it:
//!
//! - `op/items.json`: what `op item list` prints;
//! - `op/item.sh`, `op/inject.sh`: a script to run instead of the usual
//!   answer, for the ways `op` can fail.
//!
//! `op://vault/item/field` resolves to `resolved:vault/item/field`.

use super::Case;

const SCRIPT: &str = r#"#!/bin/sh
root="{sandbox}/op"
{
  echo "op $1 $2 (token: ${OP_SERVICE_ACCOUNT_TOKEN-none})"
  if [ "$1" = item ]; then shift; echo "  $*"; set -- item "$@"; fi
  if [ "$1" = inject ]; then cat "$3"; echo; fi
} >> "$root/op.log"
if [ -f "$root/$1.sh" ]; then . "$root/$1.sh"; exit $?; fi
case "$1" in
  --version) echo 2.31.0 ;;
  item) cat "$root/items.json" ;;
  inject) sed -e 's#{{ op://\([^ ]*\) }}#resolved:\1#g' "$3" ;;
esac
"#;

/// The case with a working `op` on its `PATH` and these items in the vault.
pub fn with_op(case: Case, items: &str) -> Case {
    case.tools(&["/bin/cat", "/usr/bin/sed", "/bin/sleep"])
        .file("bin/op", SCRIPT)
        .file("op/items.json", items)
}

/// The case with an `op` whose `verb` (`item` or `inject`) does `script`.
pub fn with_failing_op(case: Case, items: &str, verb: &str, script: &str) -> Case {
    with_op(case, items).file(&format!("op/{verb}.sh"), script)
}
