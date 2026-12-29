//! What one invocation knows about the process it runs in.

use std::collections::HashMap;
use std::io::IsTerminal;

/// The environment, as a map a call may add resolved credentials to. The
/// process's own environment is never changed.
#[derive(Debug, Clone, Default)]
pub struct Env {
    vars: HashMap<String, String>,
}

impl Env {
    fn key(name: &str) -> String {
        #[cfg(windows)]
        {
            name.to_ascii_uppercase()
        }
        #[cfg(not(windows))]
        {
            name.to_string()
        }
    }

    /// A copy of the process environment.
    pub fn from_process() -> Self {
        let vars = std::env::vars_os()
            .map(|(key, value)| {
                (
                    Self::key(&key.to_string_lossy()),
                    value.to_string_lossy().into_owned(),
                )
            })
            .collect();
        Self { vars }
    }

    #[cfg(test)]
    pub fn from_pairs<'a>(pairs: impl IntoIterator<Item = (&'a str, &'a str)>) -> Self {
        let vars = pairs
            .into_iter()
            .map(|(key, value)| (Self::key(key), value.to_string()))
            .collect();
        Self { vars }
    }

    /// The value of `name`, empty or not.
    pub fn get(&self, name: &str) -> Option<&str> {
        #[cfg(windows)]
        let found = self.vars.get(&name.to_ascii_uppercase());
        #[cfg(not(windows))]
        let found = self.vars.get(name);
        found.map(String::as_str)
    }

    /// The value of `name` when it is set and not empty: JavaScript's
    /// truthiness test on `env[name]`.
    pub fn truthy(&self, name: &str) -> Option<&str> {
        self.get(name).filter(|value| !value.is_empty())
    }

    pub fn is_set(&self, name: &str) -> bool {
        self.truthy(name).is_some()
    }

    pub fn set(&mut self, name: &str, value: &str) {
        self.vars.insert(Self::key(name), value.to_string());
    }
}

/// The process facts every command reads: the environment, whether stdout is
/// a terminal, and the working directory.
#[derive(Debug, Clone)]
pub struct Session {
    pub env: Env,
    pub stdout_is_tty: bool,
    pub cwd: String,
}

impl Session {
    pub fn from_process() -> Self {
        let cwd = std::env::current_dir()
            .map(|path| path.to_string_lossy().into_owned())
            .unwrap_or_else(|_| ".".to_string());
        Self {
            env: Env::from_process(),
            stdout_is_tty: std::io::stdout().is_terminal(),
            cwd,
        }
    }

    /// The home directory the CLI's own files live under: `HOME`, else the
    /// account's home.
    pub fn home(&self) -> String {
        home_of(&self.env)
    }
}

/// The home directory an environment names: its `HOME`, else the account's.
pub fn home_of(env: &Env) -> String {
    if let Some(home) = env.get("HOME") {
        return home.to_string();
    }
    #[cfg(windows)]
    if let Some(profile) = env.truthy("USERPROFILE") {
        return profile.to_string();
    }
    apicity_node::home_directory()
}

impl apicity_paygate::Variables for Env {
    fn value(&self, name: &str) -> Option<&str> {
        self.truthy(name)
    }
}
