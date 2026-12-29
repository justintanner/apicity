//! `grant mint`, `grant list` and `grant revoke`: the files that let every
//! paid endpoint of one provider be called for a while.

use std::collections::HashMap;
use std::fs::{self, OpenOptions, Permissions};
use std::io::{self, Write};
use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
use std::path::Path;

use apicity_core::paygate::grant_file_name;
use apicity_cost::date::iso_string;
use apicity_cost::js::trim;
use apicity_cost::paid_endpoints;
use apicity_node::fs::{entry_names, is_directory, make_directories, read_text, syscall_error};
use apicity_node::home_directory;
use apicity_node::path::join;
use apicity_paygate::{grant_directory, Variables};

use crate::arguments::Options;
use crate::tokens::{check_provider, mint_grant, random_hex, secret_in, verify_grant, Grant};

/// The variables of this process.
struct Environment(HashMap<String, String>);

impl Environment {
    fn of_this_process() -> Self {
        let text = |value: std::ffi::OsString| value.to_string_lossy().into_owned();
        Self(
            std::env::vars_os()
                .map(|(name, value)| (text(name), text(value)))
                .collect(),
        )
    }
}

impl Variables for Environment {
    fn value(&self, name: &str) -> Option<&str> {
        self.0
            .get(name)
            .map(String::as_str)
            .filter(|value| !value.is_empty())
    }
}

fn directory(options: &Options) -> String {
    match options.value("--grant-dir") {
        Some(directory) => directory.to_string(),
        None => grant_directory(&Environment::of_this_process(), &home_directory()),
    }
}

fn set_mode(path: &str, mode: u32) -> Result<(), String> {
    fs::set_permissions(path, Permissions::from_mode(mode))
        .map_err(|error| syscall_error(&error, "chmod", path))
}

fn write_private(path: &str, text: &str) -> io::Result<()> {
    let mut file = OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .mode(0o600)
        .open(path)?;
    file.write_all(text.as_bytes())
}

/// Write a grant for its owner alone, whole or not at all.
fn write_grant(directory: &str, provider: &str, token: &str) -> Result<String, String> {
    make_directories(directory, 0o700)?;
    set_mode(directory, 0o700)?;
    let filename = grant_file_name(provider);
    let target = join(&[directory, &filename]);
    let name = format!(".{filename}.{}.{}.tmp", std::process::id(), random_hex(6)?);
    let draft = join(&[directory, &name]);
    let written = (|| -> Result<(), String> {
        write_private(&draft, &format!("{token}\n"))
            .map_err(|error| syscall_error(&error, "open", &draft))?;
        set_mode(&draft, 0o600)?;
        fs::rename(&draft, &target)
            .map_err(|error| format!("{} -> '{target}'", syscall_error(&error, "rename", &draft)))
    })();
    if let Err(error) = written {
        // The draft holds the grant, so it must not stay behind.
        let _ = fs::remove_file(&draft);
        return Err(error);
    }
    Ok(target)
}

pub fn mint(arguments: &[String]) -> Result<(), String> {
    let names = ["--provider", "--secret-file", "--ttl", "--grant-dir"];
    let options = Options::read_all(arguments, &names)?;
    let secret_file = options.filled("--secret-file")?;
    let provider = options.filled("--provider")?;
    check_provider(provider)?;
    let secret = secret_in(secret_file)?;
    let token = mint_grant(&secret, provider, options.value("--ttl"))?;
    let grant = verify_grant(&token, &secret, provider)
        .map_err(|code| format!("Freshly minted grant failed verification: {code}"))?;
    let file = write_grant(&directory(&options), provider, &token)?;

    println!("id: {}", grant.id);
    println!("expires: {}", iso_string(grant.ends_ms));
    println!("path: {file}");
    let gated = paid_endpoints()
        .iter()
        .filter(|entry| entry.key.provider == provider)
        .count();
    if gated > 0 {
        println!(
            "{gated} endpoints are checked by the provider package and still need an OTP for \
             each request."
        );
    }
    Ok(())
}

/// What the file of a grant is worth.
fn state(file: &str, secret: &str, provider: &str) -> String {
    let Ok(text) = read_text(file) else {
        return "grant-unreadable".to_string();
    };
    match verify_grant(trim(&text), secret, provider) {
        Ok(Grant { id, ends_ms }) => format!("valid until {} (id: {id})", iso_string(ends_ms)),
        Err(code) => code,
    }
}

pub fn list(arguments: &[String]) -> Result<(), String> {
    let options = Options::read_all(arguments, &["--secret-file", "--grant-dir"])?;
    let secret = secret_in(options.filled("--secret-file")?)?;
    let directory = directory(&options);
    if !Path::new(&directory).exists() {
        return Ok(());
    }
    for name in entry_names(&directory)? {
        if let Some(provider) = name.strip_suffix(".grant") {
            let file = join(&[&directory, &name]);
            println!("{provider} ({file}): {}", state(&file, &secret, provider));
        }
    }
    Ok(())
}

/// `rmSync(path, {force: true})`: a file that is not there is no error.
fn remove(path: &str) -> Result<(), String> {
    if is_directory(path) {
        return Err(format!(
            "Path is a directory: rm returned EISDIR (is a directory) {path}"
        ));
    }
    match fs::remove_file(path) {
        Err(error) if error.kind() != io::ErrorKind::NotFound => {
            Err(syscall_error(&error, "unlink", path))
        }
        _ => Ok(()),
    }
}

pub fn revoke(arguments: &[String]) -> Result<(), String> {
    let options = Options::read_all(arguments, &["--provider", "--grant-dir"])?;
    let provider = options.filled("--provider")?;
    check_provider(provider)?;
    let file = join(&[&directory(&options), &grant_file_name(provider)]);
    let was_there = Path::new(&file).exists();
    remove(&file)?;
    match was_there {
        true => println!("revoked: {file}"),
        false => println!("no grant file present at {file}"),
    }
    println!(
        "Note: any copy of the grant kept elsewhere stays valid until its expiry (24 hours at \
         most)."
    );
    println!(
        "Note: rotating to a new pay-gate secret voids every active grant and OTP immediately."
    );
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn failed_rename_removes_the_draft_grant() {
        let root = std::env::temp_dir().join(format!(
            "apicity-paygate-draft-test-{}-{}",
            std::process::id(),
            random_hex(4).unwrap()
        ));
        let target = root.join("openai.grant");
        fs::create_dir_all(&target).unwrap();

        let error = write_grant(root.to_str().unwrap(), "openai", "apg1.secret.token").unwrap_err();
        assert!(error.contains("rename"), "unexpected error: {error}");

        let remaining: Vec<String> = fs::read_dir(&root)
            .unwrap()
            .map(|entry| entry.unwrap().file_name().to_string_lossy().into_owned())
            .collect();
        assert_eq!(remaining, vec!["openai.grant"]);

        let _ = fs::remove_dir_all(&root);
    }
}
