//! What the command lines keep of Node.js: how it joins paths, and how it
//! words the errors of the file system.

pub mod fs;
pub mod path;

/// `os.homedir()`: the account's home directory (`HOME` on Unix,
/// `USERPROFILE` on Windows, else the OS profile).
pub fn home_directory() -> String {
    #[allow(deprecated)]
    std::env::home_dir()
        .map(|path| path.to_string_lossy().into_owned())
        .unwrap_or_else(|| {
            if cfg!(windows) {
                "\\".to_string()
            } else {
                "/".to_string()
            }
        })
}
