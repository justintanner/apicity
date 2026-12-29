//! `apicity skill` and `apicity skill install`: the agent skill this build
//! carries, printed as it is or written where agents look for it. Port of
//! `skill.ts`.
//!
//! Every write first proves that what it would replace was written by this
//! CLI. A hand-written skill is also "a directory with a SKILL.md in it", so
//! a marker file decides, never the look of a directory.

use serde_json::{Map, Value};

use crate::args::parse_global_flags;
use crate::envelope::{success, OutputRule, SuccessExtras, Writer};
use crate::errors::{CliError, CliErrorCode, CliResult};
use crate::jstext::node_join;
use crate::plugin::detect_claude;
use crate::session::Session;
use crate::version::package_version;
use apicity_node::fs::{
    entry_names, look_at, make_directories, read_text, remove_link as node_remove_link,
    remove_tree, syscall_error, write_text,
};

/// The skill, built into the program.
const SKILL: &str = include_str!("../../../../skills/apicity/SKILL.md");

pub const SKILL_FILENAME: &str = "SKILL.md";
/// Says that a directory is this CLI's to rewrite.
pub const OWNERSHIP_MARKER_FILE: &str = ".managed-by-apicity";
const OWNERSHIP_MARKER_TEXT: &str = "This skill is managed by the apicity CLI. \
     Manual edits will be overwritten on upgrade.\n";
/// The version `doctor` compares to spot a stale install.
pub const INSTALLED_VERSION_FILE: &str = ".installed-version";
/// Where every link this CLI writes points; a link to anywhere else is
/// somebody's own and is never touched.
#[cfg(not(windows))]
const CLAUDE_SKILL_LINK_TARGET: &str = "../../.agents/skills/apicity";
#[cfg(windows)]
const CLAUDE_SKILL_LINK_TARGET: &str = "..\\..\\.agents\\skills\\apicity";

const MANAGED_FILES: [&str; 3] = [
    SKILL_FILENAME,
    INSTALLED_VERSION_FILE,
    OWNERSHIP_MARKER_FILE,
];

const DIRECTORY_MODE: u32 = 0o777;

/// How a link is made; the copy fallback is tested through it.
type MakeLink = fn(&str, &str) -> Result<(), String>;

fn make_link(target: &str, path: &str) -> Result<(), String> {
    #[cfg(unix)]
    let result = std::os::unix::fs::symlink(target, path);
    #[cfg(windows)]
    let result = std::os::windows::fs::symlink_dir(target, path);
    result.map_err(|error| {
        let link = format!("{target}' -> '{path}");
        syscall_error(&error, "symlink", &link)
    })
}

/// A failure of the file system, reported as its own message.
fn failed(message: String) -> CliError {
    CliError::new(CliErrorCode::Api, message)
}

fn unmanaged(path: &str) -> CliError {
    CliError::new(
        CliErrorCode::SkillUnmanaged,
        format!("{path} exists but was not written by the apicity CLI"),
    )
    .with_hint("move it aside, then run: apicity skill install")
}

/// `~/.agents/skills/apicity`: the copy every agent reads.
pub fn baseline_skill_dir(home: &str) -> String {
    node_join(&[home, ".agents", "skills", "apicity"])
}

/// `~/.claude/skills/apicity`: the link Claude Code follows.
pub fn claude_skill_link(home: &str) -> String {
    node_join(&[home, ".claude", "skills", "apicity"])
}

/// A regular file at the path itself, not through a link.
fn is_plain_file(path: &str) -> bool {
    look_at(path).is_some_and(|info| info.is_file())
}

fn is_owned_dir(dir: &str) -> bool {
    is_plain_file(&node_join(&[dir, OWNERSHIP_MARKER_FILE]))
}

/// Write one skill file, never through a link or over anything that is not
/// a regular file.
fn write_skill_file(path: &str, data: &str) -> CliResult<()> {
    if look_at(path).is_some_and(|info| !info.is_file()) {
        return Err(unmanaged(path));
    }
    write_text(path, data).map_err(failed)
}

/// Make `dir` ours: create it, accept it when it is already ours or empty,
/// and refuse everything else.
fn claim_skill_dir(dir: &str) -> CliResult<()> {
    match look_at(dir) {
        None => make_directories(dir, DIRECTORY_MODE).map_err(failed)?,
        Some(info) if !info.is_dir() => return Err(unmanaged(dir)),
        Some(_) if !is_owned_dir(dir) && !entry_names(dir).map_err(failed)?.is_empty() => {
            return Err(unmanaged(dir));
        }
        Some(_) => {}
    }
    write_skill_file(
        &node_join(&[dir, OWNERSHIP_MARKER_FILE]),
        OWNERSHIP_MARKER_TEXT,
    )
}

/// Is this directory one the copy fallback wrote? Our marker, and nothing
/// but our own regular files beside it.
fn is_managed_copy(path: &str) -> CliResult<bool> {
    let names = entry_names(path).map_err(failed)?;
    let only_ours = names.iter().all(|name| {
        MANAGED_FILES.contains(&name.as_str()) && is_plain_file(&node_join(&[path, name]))
    });
    Ok(only_ours && names.iter().any(|name| name == OWNERSHIP_MARKER_FILE))
}

fn link_target(path: &str) -> Option<String> {
    std::fs::read_link(path)
        .ok()
        .map(|target| target.to_string_lossy().into_owned())
}

fn remove_link(path: &str) -> CliResult<()> {
    node_remove_link(path).map_err(failed)
}

/// Clear the way for a fresh link, removing only what this CLI wrote.
fn remove_existing_link(path: &str) -> CliResult<()> {
    let Some(info) = look_at(path) else {
        return Ok(());
    };
    if info.is_symlink() {
        if link_target(path).as_deref() != Some(CLAUDE_SKILL_LINK_TARGET) {
            return Err(unmanaged(path));
        }
        return remove_link(path);
    }
    if !info.is_dir() || !is_managed_copy(path)? {
        return Err(unmanaged(path));
    }
    remove_tree(path).map_err(failed)
}

/// Copy the files this CLI owns, claiming the destination first so that a
/// copy interrupted halfway is still recognised as ours.
fn copy_skill_files(from: &str, to: &str) -> CliResult<()> {
    claim_skill_dir(to)?;
    for name in MANAGED_FILES {
        let source = node_join(&[from, name]);
        if look_at(&source).is_some() {
            let text = read_text(&source).map_err(failed)?;
            write_skill_file(&node_join(&[to, name]), &text)?;
        }
    }
    Ok(())
}

/// Link the installed skill into Claude Code; a host that cannot make links
/// gets a copy, and a notice that says so.
fn link_into_claude(home: &str, make_link: MakeLink) -> CliResult<(String, Option<String>)> {
    let skill_dir = baseline_skill_dir(home);
    if !is_plain_file(&node_join(&[&skill_dir, SKILL_FILENAME])) || !is_owned_dir(&skill_dir) {
        return Err(unmanaged(&skill_dir));
    }
    let link = claude_skill_link(home);
    make_directories(&node_join(&[home, ".claude", "skills"]), DIRECTORY_MODE).map_err(failed)?;
    remove_existing_link(&link)?;
    match make_link(CLAUDE_SKILL_LINK_TARGET, &link) {
        Ok(()) => Ok((link, None)),
        Err(cause) => {
            copy_skill_files(&skill_dir, &link)?;
            let notice = format!("symlink failed ({cause}), copied files instead");
            Ok((link, Some(notice)))
        }
    }
}

fn install_with(session: &Session, make_link: MakeLink) -> CliResult<Value> {
    let home = session.home();
    let skill_dir = baseline_skill_dir(&home);
    claim_skill_dir(&skill_dir)?;
    let skill_path = node_join(&[&skill_dir, SKILL_FILENAME]);
    write_skill_file(&skill_path, SKILL)?;
    write_skill_file(
        &node_join(&[&skill_dir, INSTALLED_VERSION_FILE]),
        package_version(),
    )?;

    let mut result = Map::new();
    result.insert("skill_path".to_string(), Value::String(skill_path));
    if detect_claude(session) {
        let (link, notice) = link_into_claude(&home, make_link)?;
        result.insert("symlink_path".to_string(), Value::String(link));
        if let Some(notice) = notice {
            result.insert("notice".to_string(), Value::String(notice));
        }
    }
    Ok(Value::Object(result))
}

/// Install the skill for every agent on this host, and answer where it went.
pub fn install_skill(session: &Session) -> CliResult<Value> {
    install_with(session, make_link)
}

/// What undoing an install did.
#[derive(Debug, Default, PartialEq)]
pub struct RemovedSkill {
    pub removed: Vec<String>,
    /// Left alone, because this CLI did not write them.
    pub kept: Vec<String>,
}

/// Undo an install, removing only what this CLI wrote.
pub fn remove_skill(session: &Session) -> CliResult<RemovedSkill> {
    let home = session.home();
    let mut result = RemovedSkill::default();
    let link = claude_skill_link(&home);
    match look_at(&link) {
        None => {}
        Some(info)
            if info.is_symlink()
                && link_target(&link).as_deref() == Some(CLAUDE_SKILL_LINK_TARGET) =>
        {
            remove_link(&link)?;
            result.removed.push(link);
        }
        Some(info) if info.is_dir() && is_managed_copy(&link)? => {
            remove_tree(&link).map_err(failed)?;
            result.removed.push(link);
        }
        Some(_) => result.kept.push(link),
    }
    let skill_dir = baseline_skill_dir(&home);
    match look_at(&skill_dir) {
        None => {}
        Some(info) if info.is_dir() && is_owned_dir(&skill_dir) => {
            remove_tree(&skill_dir).map_err(failed)?;
            result.removed.push(skill_dir);
        }
        Some(_) => result.kept.push(skill_dir),
    }
    Ok(result)
}

fn run_skill_install(argv: &[String], writer: &mut Writer, session: &Session) -> CliResult<i32> {
    let parsed = parse_global_flags(argv)?;
    if let Some(extra) = parsed.rest.first() {
        return Err(CliError::usage(format!("unexpected argument: {extra}"))
            .with_hint("run: apicity skill install [--json]"));
    }
    let result = install_skill(session)?;
    let rule = OutputRule::new(parsed.flags.json, parsed.flags.quiet, session.stdout_is_tty);
    let extras = SuccessExtras {
        summary: Some("apicity skill installed".to_string()),
        meta: None,
    };
    Ok(success(writer, &rule, Some(&result), &extras))
}

/// The `skill` command. Printing is raw: no envelope, not even with
/// `--json`, so `apicity skill > SKILL.md` writes the file itself.
pub fn run_skill_command(
    argv: &[String],
    writer: &mut Writer,
    session: &Session,
) -> CliResult<i32> {
    match argv.first().map(String::as_str) {
        Some("install") => run_skill_install(&argv[1..], writer, session),
        Some(sub) if !sub.starts_with('-') => Err(CliError::not_found(format!(
            "unknown skill subcommand: {sub}"
        ))
        .with_hint("run: apicity skill, or: apicity skill install")),
        _ => {
            writer.raw(SKILL);
            Ok(0)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::random::temp_suffix;
    use crate::session::Env;

    fn host_with_claude() -> Session {
        let home = std::env::temp_dir().join(format!("apicity-skill-{}", temp_suffix()));
        std::fs::create_dir_all(home.join(".claude")).unwrap();
        let home = home.to_string_lossy().into_owned();
        Session {
            env: Env::from_pairs([("HOME", home.as_str())]),
            stdout_is_tty: false,
            cwd: home,
        }
    }

    fn no_links(target: &str, path: &str) -> Result<(), String> {
        #[cfg(unix)]
        let raw = libc::EPERM;
        #[cfg(windows)]
        let raw = 1314; // ERROR_PRIVILEGE_NOT_HELD -> EPERM
        let error = std::io::Error::from_raw_os_error(raw);
        Err(syscall_error(
            &error,
            "symlink",
            &format!("{target}' -> '{path}"),
        ))
    }

    /// No file system in reach of a test refuses links, so the refusal is
    /// given; everything the fallback then does is real.
    #[test]
    fn a_host_without_links_gets_a_copy_that_can_be_replaced_and_removed() {
        let session = host_with_claude();
        let link = claude_skill_link(&session.home());
        for _ in 0..2 {
            let result = install_with(&session, no_links).unwrap();
            assert_eq!(
                result["notice"],
                Value::String(format!(
                    "symlink failed (EPERM: operation not permitted, symlink \
                     '{CLAUDE_SKILL_LINK_TARGET}' -> '{link}'), copied files instead"
                ))
            );
            assert_eq!(
                read_text(&node_join(&[&link, SKILL_FILENAME])).unwrap(),
                SKILL
            );
        }
        let linked = install_with(&session, make_link).unwrap();
        #[cfg(unix)]
        {
            assert!(linked.get("notice").is_none());
            assert_eq!(
                link_target(&link).as_deref(),
                Some(CLAUDE_SKILL_LINK_TARGET)
            );
        }
        #[cfg(windows)]
        {
            if linked.get("notice").is_none() {
                assert_eq!(
                    link_target(&link).as_deref(),
                    Some(CLAUDE_SKILL_LINK_TARGET)
                );
            } else {
                assert_eq!(
                    read_text(&node_join(&[&link, SKILL_FILENAME])).unwrap(),
                    SKILL
                );
            }
        }
        install_with(&session, no_links).unwrap();
        let removed = remove_skill(&session).unwrap();
        assert_eq!(
            removed.removed,
            vec![link, baseline_skill_dir(&session.home())]
        );
        std::fs::remove_dir_all(session.home()).unwrap();
    }
}
