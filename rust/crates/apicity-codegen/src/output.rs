//! The files a run produces: written to disk, or compared with what is
//! there.

use std::fs;
use std::path::{Path, PathBuf};

use indexmap::IndexMap;

/// Generated files by path, relative to the output directory.
#[derive(Debug, Default)]
pub struct FileSet {
    files: IndexMap<PathBuf, Vec<u8>>,
}

impl FileSet {
    pub fn add(&mut self, path: impl Into<PathBuf>, content: impl Into<Vec<u8>>) {
        self.files.insert(path.into(), content.into());
    }

    pub fn len(&self) -> usize {
        self.files.len()
    }

    pub fn bytes(&self) -> usize {
        self.files.values().map(Vec::len).sum()
    }

    /// The top-level directories this set owns: everything under them that
    /// the set does not name is stale.
    fn roots(&self) -> Vec<PathBuf> {
        let mut roots: Vec<PathBuf> = Vec::new();
        for path in self.files.keys() {
            let Some(first) = path.components().next() else {
                continue;
            };
            let root = PathBuf::from(first.as_os_str());
            if !roots.contains(&root) {
                roots.push(root);
            }
        }
        roots
    }

    /// Files on disk under this set's directories that it does not name.
    fn stale(&self, out: &Path) -> Vec<PathBuf> {
        let mut found = Vec::new();
        for root in self.roots() {
            walk(&out.join(&root), &mut found);
        }
        found
            .into_iter()
            .filter_map(|path| path.strip_prefix(out).ok().map(Path::to_path_buf))
            .filter(|path| !self.files.contains_key(path))
            .collect()
    }

    /// Write every file that differs and remove what is stale. Returns how
    /// many files changed.
    pub fn write(&self, out: &Path) -> Result<usize, String> {
        let mut changed = 0;
        for (path, content) in &self.files {
            let target = out.join(path);
            if fs::read(&target).is_ok_and(|current| &current == content) {
                continue;
            }
            let parent = target.parent().ok_or("a generated path has no parent")?;
            fs::create_dir_all(parent).map_err(|error| format!("{}: {error}", parent.display()))?;
            fs::write(&target, content)
                .map_err(|error| format!("{}: {error}", target.display()))?;
            changed += 1;
        }
        for path in self.stale(out) {
            let target = out.join(&path);
            fs::remove_file(&target).map_err(|error| format!("{}: {error}", target.display()))?;
            changed += 1;
        }
        Ok(changed)
    }

    /// What differs between this set and the disk, one line each.
    pub fn check(&self, out: &Path) -> Vec<String> {
        let mut drift = Vec::new();
        for (path, content) in &self.files {
            match fs::read(out.join(path)) {
                Ok(current) if &current == content => {}
                Ok(_) => drift.push(format!("differs: {}", path.display())),
                Err(_) => drift.push(format!("missing: {}", path.display())),
            }
        }
        for path in self.stale(out) {
            drift.push(format!("stale: {}", path.display()));
        }
        drift
    }
}

fn walk(dir: &Path, found: &mut Vec<PathBuf>) {
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            walk(&path, found);
        } else {
            found.push(path);
        }
    }
}
