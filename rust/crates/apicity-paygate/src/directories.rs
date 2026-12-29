//! Where the pay gate keeps its files: the grants and the ledger of spent
//! passwords. A variable names each directory; without one it is below
//! `.config/apicity` in the home directory.

use apicity_node::path::join;

/// The variables of a process: the value of one that is set and not empty.
pub trait Variables {
    fn value(&self, name: &str) -> Option<&str>;
}

/// `HOME`, else `USERPROFILE`, else the account's home.
fn paygate_home<'a>(env: &'a impl Variables, account_home: &'a str) -> &'a str {
    env.value("HOME")
        .or_else(|| env.value("USERPROFILE"))
        .unwrap_or(account_home)
}

fn directory(env: &impl Variables, account_home: &str, variable: &str, name: &str) -> String {
    match env.value(variable) {
        Some(directory) => directory.to_string(),
        None => join(&[paygate_home(env, account_home), ".config", "apicity", name]),
    }
}

/// `APICITY_PAYGATE_GRANT_DIR`, else `<home>/.config/apicity/paygate-grants`.
pub fn grant_directory(env: &impl Variables, account_home: &str) -> String {
    directory(
        env,
        account_home,
        "APICITY_PAYGATE_GRANT_DIR",
        "paygate-grants",
    )
}

/// `APICITY_PAYGATE_LEDGER_DIR`, else
/// `<home>/.config/apicity/paygate-consumed`.
pub fn ledger_directory(env: &impl Variables, account_home: &str) -> String {
    directory(
        env,
        account_home,
        "APICITY_PAYGATE_LEDGER_DIR",
        "paygate-consumed",
    )
}
