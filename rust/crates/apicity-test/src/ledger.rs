//! The Vitest suite ledger (`rust/suite/ledger.tsv`), hand-written reasons
//! (`rust/suite/reasons/*.tsv`), and Rust test maps (`rust/suite/maps/*.tsv`).
//!
//! Everything here runs in pure Rust with no Node: Vitest files are discovered
//! and hashed directly from `tests/{integration,functional,unit}`, test lists
//! and results come from `rust/spec/suite/index.jsonl.gz`, and mapped Rust
//! function names are verified against the `.rs` files they name.

use std::collections::{BTreeMap, HashMap, HashSet};
use std::fs;
use std::io::{BufRead, BufReader};
use std::path::{Component, Path, PathBuf};
use std::time::Instant;

use flate2::read::GzDecoder;
use serde::Deserialize;
use sha2::{Digest, Sha256};

use crate::recordings;

const LEDGER_HEADER: &str = "path\tsha256\ttests\treplayed\tmapped\texcused\topen";
const REASON_HEADER: &str = "file\ttest\tcode\tsentence";
const MAP_HEADER: &str = "file\ttest\trust_test";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Mode {
    Check,
    Status,
    Write,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum ReasonCode {
    ZodObject,
    TypescriptExport,
    TypescriptInternal,
    TypescriptTypes,
    DocumentedDifference,
    Data,
    JavascriptTool,
    LiveProvider,
    RunDependent,
    Open,
}

impl ReasonCode {
    const ALL: [Self; 10] = [
        Self::ZodObject,
        Self::TypescriptExport,
        Self::TypescriptInternal,
        Self::TypescriptTypes,
        Self::DocumentedDifference,
        Self::Data,
        Self::JavascriptTool,
        Self::LiveProvider,
        Self::RunDependent,
        Self::Open,
    ];

    fn parse(raw: &str) -> Option<Self> {
        match raw {
            "zod-object" => Some(Self::ZodObject),
            "typescript-export" => Some(Self::TypescriptExport),
            "typescript-internal" => Some(Self::TypescriptInternal),
            "typescript-types" => Some(Self::TypescriptTypes),
            "documented-difference" => Some(Self::DocumentedDifference),
            "data" => Some(Self::Data),
            "javascript-tool" => Some(Self::JavascriptTool),
            "live-provider" => Some(Self::LiveProvider),
            "run-dependent" => Some(Self::RunDependent),
            "open" => Some(Self::Open),
            _ => None,
        }
    }

    fn as_str(self) -> &'static str {
        match self {
            Self::ZodObject => "zod-object",
            Self::TypescriptExport => "typescript-export",
            Self::TypescriptInternal => "typescript-internal",
            Self::TypescriptTypes => "typescript-types",
            Self::DocumentedDifference => "documented-difference",
            Self::Data => "data",
            Self::JavascriptTool => "javascript-tool",
            Self::LiveProvider => "live-provider",
            Self::RunDependent => "run-dependent",
            Self::Open => "open",
        }
    }

    fn is_open(self) -> bool {
        matches!(self, Self::Open)
    }
}

#[derive(Deserialize)]
struct IndexFile {
    file: String,
    sha256: String,
    tests: Vec<IndexTest>,
}

#[derive(Deserialize)]
struct IndexTest {
    name: String,
    result: ResultKind,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "kebab-case")]
enum ResultKind {
    Replayed,
    Failed,
    StrictOnly,
    Skipped,
    NoCall,
    Uncaptured,
}

impl ResultKind {
    fn as_str(self) -> &'static str {
        match self {
            Self::Replayed => "replayed",
            Self::Failed => "failed",
            Self::StrictOnly => "strict-only",
            Self::Skipped => "skipped",
            Self::NoCall => "no-call",
            Self::Uncaptured => "uncaptured",
        }
    }
}

#[derive(Debug, Clone)]
struct ReasonRow {
    source: String,
    file: String,
    test: String,
    code: ReasonCode,
    sentence: String,
}

#[derive(Debug, Clone)]
struct MapRow {
    source: String,
    file: String,
    test: String,
    #[allow(dead_code)]
    rust_test: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct LedgerRow {
    path: String,
    sha256: String,
    tests: usize,
    replayed: usize,
    mapped: usize,
    excused: usize,
    open: usize,
}

#[derive(Debug, Default)]
pub struct Report {
    pub files: usize,
    pub tests: usize,
    pub replayed: usize,
    pub mapped: usize,
    pub excused: usize,
    pub open: usize,
    pub unaccounted: usize,
    pub by_code: BTreeMap<ReasonCode, usize>,
    pub open_by_bead: BTreeMap<String, usize>,
    pub errors: Vec<String>,
    rows: Vec<LedgerRow>,
}

pub fn run(root: &Path, mode: Mode, no_open: bool, max_failures: usize) -> Result<bool, String> {
    let start = Instant::now();
    let report = evaluate(root, mode != Mode::Write, no_open)?;
    if mode == Mode::Write {
        if !report.errors.is_empty() {
            print_errors(&report.errors, max_failures);
            return Ok(false);
        }
        write_ledger(&root.join("suite/ledger.tsv"), &report.rows)?;
    } else if !report.errors.is_empty() {
        print_errors(&report.errors, max_failures);
    }
    print_summary(&report, start);
    if mode == Mode::Status {
        Ok(true)
    } else {
        Ok(report.errors.is_empty())
    }
}

fn print_errors(errors: &[String], max_failures: usize) {
    for error in errors.iter().take(max_failures) {
        eprintln!("FAIL {error}");
    }
    if errors.len() > max_failures {
        eprintln!("… {} more ledger errors", errors.len() - max_failures);
    }
}

fn print_summary(report: &Report, start: Instant) {
    println!(
        "ledger: {} files, {} tests ({} replayed, {} mapped, {} excused, {} open, {} unaccounted, {} errors) ({:.3} s)",
        report.files,
        report.tests,
        report.replayed,
        report.mapped,
        report.excused,
        report.open,
        report.unaccounted,
        report.errors.len(),
        start.elapsed().as_secs_f64()
    );
    println!("  replayed: {}", report.replayed);
    println!("  mapped: {}", report.mapped);
    for code in ReasonCode::ALL {
        let count = report.by_code.get(&code).copied().unwrap_or(0);
        println!("  {}: {count}", code.as_str());
    }
    if !report.open_by_bead.is_empty() {
        let parts: Vec<String> = report
            .open_by_bead
            .iter()
            .map(|(bead, count)| format!("{bead}={count}"))
            .collect();
        println!("  open by bead: {}", parts.join(", "));
    }
}

fn write_ledger(path: &Path, rows: &[LedgerRow]) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("{}: {e}", parent.display()))?;
    }
    let mut text = String::with_capacity(rows.len() * 120 + 64);
    text.push_str(LEDGER_HEADER);
    text.push('\n');
    for row in rows {
        text.push_str(&format!(
            "{}\t{}\t{}\t{}\t{}\t{}\t{}\n",
            row.path, row.sha256, row.tests, row.replayed, row.mapped, row.excused, row.open
        ));
    }
    let tmp = path.with_file_name(format!(
        ".{}.{}.tmp",
        path.file_name().unwrap().to_string_lossy(),
        std::process::id()
    ));
    fs::write(&tmp, text).map_err(|e| format!("{}: {e}", tmp.display()))?;
    fs::rename(&tmp, path).map_err(|e| format!("{}: {e}", path.display()))?;
    Ok(())
}

pub fn evaluate(root: &Path, check_ledger_file: bool, no_open: bool) -> Result<Report, String> {
    let repo = recordings::repo_of(root);
    let mut report = Report::default();

    let disk_files = discover_vitest_files(&repo)?;
    let index_files = load_index(&root.join("spec/suite/index.jsonl.gz"))?;
    let accepted_diffs = load_accepted_differences(&root.join("README.md"));

    let reasons = load_reasons(
        &root.join("suite/reasons"),
        &accepted_diffs,
        &mut report.errors,
    )?;
    let maps = load_maps(&root.join("suite/maps"), &repo, &mut report.errors)?;

    let ledger_rows = if check_ledger_file {
        Some(load_ledger(
            &root.join("suite/ledger.tsv"),
            &mut report.errors,
        )?)
    } else {
        None
    };

    // Check disk vitest files against ledger.tsv and index.jsonl.gz.
    for (file, disk_sha) in &disk_files {
        if let Some(ledger) = &ledger_rows {
            match ledger.get(file) {
                None => report
                    .errors
                    .push(format!("vitest file has no ledger row: {file}")),
                Some(row) if row.sha256 != *disk_sha => report.errors.push(format!(
                    "sha256 mismatch in ledger for {file}: ledger {}, disk {disk_sha}",
                    row.sha256
                )),
                Some(_) => {}
            }
        }
        match index_files.get(file) {
            None => report
                .errors
                .push(format!("vitest file missing from suite index: {file}")),
            Some(entry) if entry.sha256 != *disk_sha => report.errors.push(format!(
                "sha256 mismatch in suite index for {file}: index {}, disk {disk_sha}",
                entry.sha256
            )),
            Some(_) => {}
        }
    }
    if let Some(ledger) = &ledger_rows {
        for file in ledger.keys() {
            if !disk_files.contains_key(file) {
                report
                    .errors
                    .push(format!("ledger row names a file that is gone: {file}"));
            }
        }
    }
    for file in index_files.keys() {
        if !disk_files.contains_key(file) {
            report
                .errors
                .push(format!("suite index names a file that is gone: {file}"));
        }
    }

    // Index reasons and maps by (file, test) and wildcard (file, "*").
    let mut exact_reasons: HashMap<(&str, &str), &ReasonRow> = HashMap::new();
    let mut wild_reasons: HashMap<&str, &ReasonRow> = HashMap::new();
    for reason in &reasons {
        let Some(index_file) = index_files.get(&reason.file) else {
            report.errors.push(format!(
                "{}: reason names unknown or missing file {}",
                reason.source, reason.file
            ));
            continue;
        };
        if reason.test == "*" {
            if let Some(prev) = wild_reasons.insert(reason.file.as_str(), reason) {
                report.errors.push(format!(
                    "{}: duplicate wildcard reason for {} (also in {})",
                    reason.source, reason.file, prev.source
                ));
            }
        } else {
            let matching: Vec<&IndexTest> = index_file
                .tests
                .iter()
                .filter(|t| t.name == reason.test)
                .collect();
            if matching.is_empty() {
                report.errors.push(format!(
                    "{}: reason names unknown test {} > {}",
                    reason.source, reason.file, reason.test
                ));
            } else if matching.iter().any(|t| t.result == ResultKind::Replayed) {
                report.errors.push(format!(
                    "{}: reason names a test that is replayed: {} > {}",
                    reason.source, reason.file, reason.test
                ));
            }
            if let Some(prev) =
                exact_reasons.insert((reason.file.as_str(), reason.test.as_str()), reason)
            {
                report.errors.push(format!(
                    "{}: duplicate reason for {} > {} (also in {})",
                    reason.source, reason.file, reason.test, prev.source
                ));
            }
        }
    }

    let mut exact_maps: HashMap<(&str, &str), Vec<&MapRow>> = HashMap::new();
    let mut wild_maps: HashMap<&str, Vec<&MapRow>> = HashMap::new();
    for map in &maps {
        let Some(index_file) = index_files.get(&map.file) else {
            report.errors.push(format!(
                "{}: map names unknown or missing file {}",
                map.source, map.file
            ));
            continue;
        };
        if map.test == "*" {
            wild_maps.entry(map.file.as_str()).or_default().push(map);
        } else {
            let matching: Vec<&IndexTest> = index_file
                .tests
                .iter()
                .filter(|t| t.name == map.test)
                .collect();
            if matching.is_empty() {
                report.errors.push(format!(
                    "{}: map names unknown test {} > {}",
                    map.source, map.file, map.test
                ));
            } else if matching.iter().any(|t| t.result == ResultKind::Replayed) {
                report.errors.push(format!(
                    "{}: map names a test that is replayed: {} > {}",
                    map.source, map.file, map.test
                ));
            } else if matching.iter().any(|t| t.result == ResultKind::Failed) {
                report.errors.push(format!(
                    "{}: map names a test that failed on bindings (Rule L-1): {} > {}",
                    map.source, map.file, map.test
                ));
            }
            exact_maps
                .entry((map.file.as_str(), map.test.as_str()))
                .or_default()
                .push(map);
        }
    }

    // Refuse a test that has both an exact map and an exact reason.
    for &(file, test) in exact_maps.keys() {
        if let Some(reason) = exact_reasons.get(&(file, test)) {
            report.errors.push(format!(
                "{}: test has both an exact map and a reason: {file} > {test}",
                reason.source
            ));
        }
    }

    // Evaluate every test in every file.
    for (file, disk_sha) in &disk_files {
        report.files += 1;
        let Some(index_file) = index_files.get(file) else {
            continue;
        };
        let mut row = LedgerRow {
            path: file.clone(),
            sha256: disk_sha.clone(),
            tests: index_file.tests.len(),
            replayed: 0,
            mapped: 0,
            excused: 0,
            open: 0,
        };
        let has_wild_map = wild_maps.contains_key(file.as_str());
        let wild_reason = wild_reasons.get(file.as_str()).copied();

        for test in &index_file.tests {
            report.tests += 1;
            if test.result == ResultKind::Replayed {
                row.replayed += 1;
                report.replayed += 1;
                continue;
            }
            let exact_map = exact_maps.contains_key(&(file.as_str(), test.name.as_str()));
            let exact_reason = exact_reasons
                .get(&(file.as_str(), test.name.as_str()))
                .copied();

            if test.result != ResultKind::Failed && exact_map {
                row.mapped += 1;
                report.mapped += 1;
                continue;
            }
            if let Some(reason) = exact_reason {
                record_reason(file, test, reason, &mut row, &mut report);
                continue;
            }
            if test.result != ResultKind::Failed && has_wild_map {
                row.mapped += 1;
                report.mapped += 1;
                continue;
            }
            if let Some(reason) = wild_reason {
                record_reason(file, test, reason, &mut row, &mut report);
                continue;
            }

            report.unaccounted += 1;
            report.errors.push(format!(
                "unaccounted test ({}): {file} > {}",
                test.result.as_str(),
                test.name
            ));
        }

        if let Some(ledger) = &ledger_rows {
            if let Some(existing) = ledger.get(file) {
                if existing.tests != row.tests
                    || existing.replayed != row.replayed
                    || existing.mapped != row.mapped
                    || existing.excused != row.excused
                    || existing.open != row.open
                {
                    report.errors.push(format!(
                        "ledger counts differ for {file}: ledger has ({},{},{},{},{}), computed ({},{},{},{},{}); run apicity-test ledger --write",
                        existing.tests,
                        existing.replayed,
                        existing.mapped,
                        existing.excused,
                        existing.open,
                        row.tests,
                        row.replayed,
                        row.mapped,
                        row.excused,
                        row.open
                    ));
                }
            }
        }
        report.rows.push(row);
    }

    if no_open && report.open > 0 {
        report.errors.push(format!(
            "{} open test(s) remain (--no-open forbids open rows)",
            report.open
        ));
    }

    Ok(report)
}

fn record_reason(
    file: &str,
    test: &IndexTest,
    reason: &ReasonRow,
    row: &mut LedgerRow,
    report: &mut Report,
) {
    // Rule L-1: a failing test may have only `open` or `documented-difference`.
    if test.result == ResultKind::Failed
        && !matches!(
            reason.code,
            ReasonCode::Open | ReasonCode::DocumentedDifference
        )
    {
        report.errors.push(format!(
            "{}: Rule L-1: failing test cannot have final code '{}': {file} > {}",
            reason.source,
            reason.code.as_str(),
            test.name
        ));
    }
    *report.by_code.entry(reason.code).or_default() += 1;
    if reason.code.is_open() {
        row.open += 1;
        report.open += 1;
        let bead = extract_bead_id(&reason.sentence).unwrap_or_else(|| "unnamed".to_string());
        *report.open_by_bead.entry(bead).or_default() += 1;
    } else {
        row.excused += 1;
        report.excused += 1;
    }
}

fn discover_vitest_files(repo: &Path) -> Result<BTreeMap<String, String>, String> {
    let mut files = BTreeMap::new();
    for subdir in ["tests/integration", "tests/functional", "tests/unit"] {
        let dir = repo.join(subdir);
        if !dir.is_dir() {
            continue;
        }
        walk_vitest_dir(repo, &dir, &mut files)?;
    }
    Ok(files)
}

fn walk_vitest_dir(
    repo: &Path,
    dir: &Path,
    out: &mut BTreeMap<String, String>,
) -> Result<(), String> {
    let mut entries: Vec<PathBuf> = fs::read_dir(dir)
        .map_err(|e| format!("{}: {e}", dir.display()))?
        .map(|entry| entry.map(|e| e.path()))
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("{}: {e}", dir.display()))?;
    entries.sort();
    for path in entries {
        let meta = fs::metadata(&path).map_err(|e| format!("{}: {e}", path.display()))?;
        if meta.is_dir() {
            walk_vitest_dir(repo, &path, out)?;
        } else if meta.is_file() {
            let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
            if name.ends_with(".test.ts") || name.ends_with(".test.tsx") {
                let rel = path
                    .strip_prefix(repo)
                    .map_err(|e| e.to_string())?
                    .to_string_lossy()
                    .replace('\\', "/");
                let bytes = fs::read(&path).map_err(|e| format!("{}: {e}", path.display()))?;
                let sha = hex::encode(Sha256::digest(&bytes));
                out.insert(rel, sha);
            }
        }
    }
    Ok(())
}

fn load_index(path: &Path) -> Result<BTreeMap<String, IndexFile>, String> {
    let source = fs::File::open(path).map_err(|e| format!("{}: {e}", path.display()))?;
    let mut out = BTreeMap::new();
    for (number, line) in BufReader::new(GzDecoder::new(source)).lines().enumerate() {
        let line = line.map_err(|e| format!("{}:{}: {e}", path.display(), number + 1))?;
        if line.is_empty() {
            continue;
        }
        let parsed: IndexFile = serde_json::from_str(&line)
            .map_err(|e| format!("{}:{}: {e}", path.display(), number + 1))?;
        if out.insert(parsed.file.clone(), parsed).is_some() {
            return Err(format!(
                "{}:{}: duplicate index file",
                path.display(),
                number + 1
            ));
        }
    }
    Ok(out)
}

fn load_ledger(
    path: &Path,
    errors: &mut Vec<String>,
) -> Result<BTreeMap<String, LedgerRow>, String> {
    let content = match fs::read_to_string(path) {
        Ok(content) => content,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            errors.push(format!("missing ledger file: {}", path.display()));
            return Ok(BTreeMap::new());
        }
        Err(e) => return Err(format!("{}: {e}", path.display())),
    };
    let mut rows = BTreeMap::new();
    let mut lines = content.lines().enumerate();
    match lines.next() {
        Some((_, header)) if header == LEDGER_HEADER => {}
        Some((n, header)) => errors.push(format!(
            "{}:{}: bad ledger header {:?}, expected {:?}",
            path.display(),
            n + 1,
            header,
            LEDGER_HEADER
        )),
        None => {
            errors.push(format!("{}: empty ledger file", path.display()));
            return Ok(rows);
        }
    }
    for (idx, line) in lines {
        let line_no = idx + 1;
        if line.is_empty() {
            errors.push(format!(
                "{}:{line_no}: empty line in ledger",
                path.display()
            ));
            continue;
        }
        let cols: Vec<&str> = line.split('\t').collect();
        if cols.len() != 7 {
            errors.push(format!(
                "{}:{line_no}: expected 7 tab-separated columns, got {}",
                path.display(),
                cols.len()
            ));
            continue;
        }
        let mut parse_num = |col: &str, name: &str| -> Option<usize> {
            col.parse::<usize>().ok().or_else(|| {
                errors.push(format!(
                    "{}:{line_no}: invalid {name} count {:?}",
                    path.display(),
                    col
                ));
                None
            })
        };
        let (Some(tests), Some(replayed), Some(mapped), Some(excused), Some(open)) = (
            parse_num(cols[2], "tests"),
            parse_num(cols[3], "replayed"),
            parse_num(cols[4], "mapped"),
            parse_num(cols[5], "excused"),
            parse_num(cols[6], "open"),
        ) else {
            continue;
        };
        let row = LedgerRow {
            path: cols[0].to_string(),
            sha256: cols[1].to_string(),
            tests,
            replayed,
            mapped,
            excused,
            open,
        };
        if rows.insert(row.path.clone(), row).is_some() {
            errors.push(format!(
                "{}:{line_no}: duplicate ledger row for {}",
                path.display(),
                cols[0]
            ));
        }
    }
    Ok(rows)
}

fn sorted_tsv_files(dir: &Path) -> Result<Vec<PathBuf>, String> {
    if !dir.is_dir() {
        return Ok(Vec::new());
    }
    let mut files = Vec::new();
    for entry in fs::read_dir(dir).map_err(|e| format!("{}: {e}", dir.display()))? {
        let path = entry.map_err(|e| format!("{}: {e}", dir.display()))?.path();
        if path.is_file() && path.extension().and_then(|e| e.to_str()) == Some("tsv") {
            files.push(path);
        }
    }
    files.sort();
    Ok(files)
}

fn load_reasons(
    dir: &Path,
    accepted_diffs: &[String],
    errors: &mut Vec<String>,
) -> Result<Vec<ReasonRow>, String> {
    let mut out = Vec::new();
    for path in sorted_tsv_files(dir)? {
        let name = path
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned();
        let content = fs::read_to_string(&path).map_err(|e| format!("{}: {e}", path.display()))?;
        let mut lines = content.lines().enumerate();
        match lines.next() {
            Some((_, header)) if header == REASON_HEADER => {}
            Some((n, header)) => errors.push(format!(
                "reasons/{name}:{}: bad header {:?}, expected {:?}",
                n + 1,
                header,
                REASON_HEADER
            )),
            None => {
                errors.push(format!("reasons/{name}: empty reason file"));
                continue;
            }
        }
        for (idx, line) in lines {
            let line_no = idx + 1;
            let source = format!("reasons/{name}:{line_no}");
            if line.is_empty() {
                errors.push(format!("{source}: empty line"));
                continue;
            }
            let cols: Vec<&str> = line.split('\t').collect();
            if cols.len() != 4 {
                errors.push(format!(
                    "{source}: expected 4 tab-separated columns, got {}",
                    cols.len()
                ));
                continue;
            }
            let (file, test, code_str, sentence) = (cols[0], cols[1], cols[2], cols[3]);
            if file.is_empty() || test.is_empty() || sentence.trim().is_empty() {
                errors.push(format!(
                    "{source}: file, test, and sentence must be non-empty"
                ));
                continue;
            }
            let Some(code) = ReasonCode::parse(code_str) else {
                errors.push(format!(
                    "{source}: unknown reason code {:?} for {file} > {test}",
                    code_str
                ));
                continue;
            };
            if code == ReasonCode::Open && extract_bead_id(sentence).is_none() {
                errors.push(format!(
                    "{source}: open row sentence must name a bead id (ac-...): {file} > {test}"
                ));
            }
            if code == ReasonCode::DocumentedDifference
                && !quotes_accepted_difference(sentence, accepted_diffs)
            {
                errors.push(format!(
                    "{source}: Rule L-1: documented-difference sentence must quote an accepted difference line from rust/README.md: {file} > {test}"
                ));
            }
            out.push(ReasonRow {
                source,
                file: file.to_string(),
                test: test.to_string(),
                code,
                sentence: sentence.to_string(),
            });
        }
    }
    Ok(out)
}

fn load_maps(dir: &Path, repo: &Path, errors: &mut Vec<String>) -> Result<Vec<MapRow>, String> {
    let mut out = Vec::new();
    let mut fn_cache: HashMap<String, Option<HashSet<String>>> = HashMap::new();
    for path in sorted_tsv_files(dir)? {
        let name = path
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned();
        let content = fs::read_to_string(&path).map_err(|e| format!("{}: {e}", path.display()))?;
        let mut lines = content.lines().enumerate();
        match lines.next() {
            Some((_, header)) if header == MAP_HEADER => {}
            Some((n, header)) => errors.push(format!(
                "maps/{name}:{}: bad header {:?}, expected {:?}",
                n + 1,
                header,
                MAP_HEADER
            )),
            None => {
                errors.push(format!("maps/{name}: empty map file"));
                continue;
            }
        }
        for (idx, line) in lines {
            let line_no = idx + 1;
            let source = format!("maps/{name}:{line_no}");
            if line.is_empty() {
                errors.push(format!("{source}: empty line"));
                continue;
            }
            let cols: Vec<&str> = line.split('\t').collect();
            if cols.len() != 3 {
                errors.push(format!(
                    "{source}: expected 3 tab-separated columns, got {}",
                    cols.len()
                ));
                continue;
            }
            let (file, test, rust_test) = (cols[0], cols[1], cols[2]);
            if file.is_empty() || test.is_empty() || rust_test.is_empty() {
                errors.push(format!(
                    "{source}: file, test, and rust_test must be non-empty"
                ));
                continue;
            }
            let Some((rs_path, fn_name)) = parse_rust_test_ref(rust_test) else {
                errors.push(format!(
                    "{source}: invalid rust_test {:?}, expected <path to .rs>::<fn name>",
                    rust_test
                ));
                continue;
            };
            let fns = fn_cache.entry(rs_path.to_string()).or_insert_with(|| {
                let target = safe_repo_path(repo, rs_path)?;
                let text = fs::read_to_string(target).ok()?;
                Some(rust_fn_names(&text))
            });
            match fns {
                None => {
                    errors.push(format!(
                        "{source}: mapped Rust source file not found: {rs_path}"
                    ));
                    continue;
                }
                Some(set) if !set.contains(fn_name) => {
                    errors.push(format!(
                        "{source}: mapped Rust fn '{fn_name}' not found in {rs_path}"
                    ));
                    continue;
                }
                Some(_) => {}
            }
            out.push(MapRow {
                source,
                file: file.to_string(),
                test: test.to_string(),
                rust_test: rust_test.to_string(),
            });
        }
    }
    Ok(out)
}

fn parse_rust_test_ref(raw: &str) -> Option<(&str, &str)> {
    let idx = raw.find(".rs::")?;
    let rs_path = &raw[..idx + 3];
    let tail = &raw[idx + 5..];
    if rs_path.is_empty() || tail.is_empty() {
        return None;
    }
    let fn_name = tail.rsplit("::").next()?;
    if !is_valid_rust_ident(fn_name) {
        return None;
    }
    Some((rs_path, fn_name))
}

fn is_valid_rust_ident(name: &str) -> bool {
    let mut chars = name.chars();
    let Some(first) = chars.next() else {
        return false;
    };
    (first.is_ascii_alphabetic() || first == '_')
        && chars.all(|c| c.is_ascii_alphanumeric() || c == '_')
}

fn safe_repo_path(repo: &Path, rel: &str) -> Option<PathBuf> {
    let p = Path::new(rel);
    if p.is_absolute() {
        return None;
    }
    for comp in p.components() {
        if matches!(
            comp,
            Component::ParentDir | Component::RootDir | Component::Prefix(_)
        ) {
            return None;
        }
    }
    Some(repo.join(p))
}

/// Extract all `fn <ident>` definitions from Rust source, skipping comments
/// and string/char literals.
fn rust_fn_names(source: &str) -> HashSet<String> {
    let bytes = source.as_bytes();
    let len = bytes.len();
    let mut i = 0;
    let mut tokens: Vec<String> = Vec::new();

    while i < len {
        let b = bytes[i];
        // Line comment
        if b == b'/' && i + 1 < len && bytes[i + 1] == b'/' {
            i += 2;
            while i < len && bytes[i] != b'\n' {
                i += 1;
            }
            continue;
        }
        // Nested block comment
        if b == b'/' && i + 1 < len && bytes[i + 1] == b'*' {
            i += 2;
            let mut depth = 1usize;
            while i + 1 < len && depth > 0 {
                if bytes[i] == b'/' && bytes[i + 1] == b'*' {
                    depth += 1;
                    i += 2;
                } else if bytes[i] == b'*' && bytes[i + 1] == b'/' {
                    depth -= 1;
                    i += 2;
                } else {
                    i += 1;
                }
            }
            continue;
        }
        // Raw string literal: r"...", r#"..."#, br#"..."#, cr#"..."#
        if matches!(b, b'r' | b'b' | b'c') {
            let start = i;
            let mut j = i;
            if (b == b'b' || b == b'c') && j + 1 < len && bytes[j + 1] == b'r' {
                j += 2;
            } else if b == b'r' {
                j += 1;
            } else {
                j = start;
            }
            if j > start {
                let mut hashes = 0usize;
                while j < len && bytes[j] == b'#' {
                    hashes += 1;
                    j += 1;
                }
                if j < len && bytes[j] == b'"' {
                    j += 1;
                    while j < len {
                        if bytes[j] == b'"' {
                            let mut k = j + 1;
                            let mut matched = 0usize;
                            while matched < hashes && k < len && bytes[k] == b'#' {
                                matched += 1;
                                k += 1;
                            }
                            if matched == hashes {
                                j = k;
                                break;
                            }
                        }
                        j += 1;
                    }
                    i = j;
                    continue;
                }
            }
        }
        // Regular string literal
        if b == b'"' {
            i += 1;
            while i < len {
                if bytes[i] == b'\\' {
                    i += 2;
                    continue;
                }
                if bytes[i] == b'"' {
                    i += 1;
                    break;
                }
                i += 1;
            }
            continue;
        }
        // Char literal vs lifetime: `'x'` or `'\n'`
        if b == b'\'' {
            if i + 2 < len && bytes[i + 1] == b'\\' {
                i += 2;
                while i < len && bytes[i] != b'\'' && bytes[i] != b'\n' {
                    i += 1;
                }
                if i < len && bytes[i] == b'\'' {
                    i += 1;
                }
                continue;
            }
            if i + 2 < len && bytes[i + 2] == b'\'' {
                i += 3;
                continue;
            }
            i += 1;
            continue;
        }
        // Identifier
        if b.is_ascii_alphabetic() || b == b'_' {
            let start = i;
            i += 1;
            while i < len && (bytes[i].is_ascii_alphanumeric() || bytes[i] == b'_') {
                i += 1;
            }
            tokens.push(source[start..i].to_string());
            continue;
        }
        // Punctuation of interest for `fn name(` or `fn name<`
        if matches!(b, b'(' | b'<' | b';' | b'{' | b'}') {
            tokens.push((b as char).to_string());
        }
        i += 1;
    }

    let mut out = HashSet::new();
    for window in tokens.windows(3) {
        if window[0] == "fn"
            && is_valid_rust_ident(&window[1])
            && (window[2] == "(" || window[2] == "<")
        {
            out.insert(window[1].clone());
        }
    }
    out
}

fn extract_bead_id(sentence: &str) -> Option<String> {
    let bytes = sentence.as_bytes();
    let mut i = 0;
    while i + 4 < bytes.len() {
        let boundary = i == 0 || !bytes[i - 1].is_ascii_alphanumeric();
        if boundary && &sentence[i..i + 3] == "ac-" {
            let start = i;
            let mut j = i + 3;
            while j < bytes.len() && bytes[j].is_ascii_alphanumeric() {
                j += 1;
            }
            if j >= start + 6 {
                return Some(sentence[start..j].to_string());
            }
        }
        i += 1;
    }
    None
}

fn collapse_whitespace(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Extract accepted-difference bullet lines from `rust/README.md`.
///
/// Prefers a dedicated `Accepted differences` heading (`##` or `###`) when
/// present (written by bead A4 `ac-iycqac`); before that heading exists, falls
/// back to the bullets under `## What differs`.
fn load_accepted_differences(readme_path: &Path) -> Vec<String> {
    let Ok(text) = fs::read_to_string(readme_path) else {
        return Vec::new();
    };
    let dedicated = extract_bullets_under(&text, "accepted differences");
    if !dedicated.is_empty() {
        return dedicated;
    }
    extract_bullets_under(&text, "what differs")
}

fn extract_bullets_under(markdown: &str, heading_needle: &str) -> Vec<String> {
    let mut in_section = false;
    let mut section_level = 0usize;
    let mut bullets: Vec<String> = Vec::new();
    let mut current: Option<String> = None;

    let flush = |current: &mut Option<String>, bullets: &mut Vec<String>| {
        if let Some(buf) = current.take() {
            let norm = collapse_whitespace(&buf);
            if !norm.is_empty() {
                bullets.push(norm);
            }
        }
    };

    for line in markdown.lines() {
        let trimmed = line.trim();
        if let Some(level) = heading_level(trimmed) {
            flush(&mut current, &mut bullets);
            let title = trimmed[level..].trim().to_ascii_lowercase();
            if in_section && level <= section_level {
                in_section = false;
            }
            if !in_section && title.contains(heading_needle) {
                in_section = true;
                section_level = level;
            }
            continue;
        }
        if !in_section {
            continue;
        }
        if let Some(rest) = trimmed.strip_prefix("- ") {
            flush(&mut current, &mut bullets);
            current = Some(rest.to_string());
        } else if trimmed.is_empty() {
            flush(&mut current, &mut bullets);
        } else if let Some(buf) = &mut current {
            buf.push(' ');
            buf.push_str(trimmed);
        }
    }
    flush(&mut current, &mut bullets);
    bullets
}

fn heading_level(line: &str) -> Option<usize> {
    let hashes = line.bytes().take_while(|&b| b == b'#').count();
    if hashes > 0 && hashes <= 6 && line.as_bytes().get(hashes) == Some(&b' ') {
        Some(hashes)
    } else {
        None
    }
}

fn quotes_accepted_difference(sentence: &str, accepted: &[String]) -> bool {
    let norm = collapse_whitespace(sentence);
    accepted
        .iter()
        .any(|bullet| !bullet.is_empty() && norm.contains(bullet.as_str()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use flate2::write::GzEncoder;
    use flate2::Compression;
    use serde_json::json;
    use std::io::Write;
    use std::sync::atomic::{AtomicUsize, Ordering};

    static COUNTER: AtomicUsize = AtomicUsize::new(0);

    struct Fixture {
        repo: PathBuf,
        rust: PathBuf,
    }

    impl Fixture {
        fn new() -> Self {
            let dir = std::env::temp_dir().join(format!(
                "apicity-ledger-test-{}-{}",
                std::process::id(),
                COUNTER.fetch_add(1, Ordering::SeqCst)
            ));
            let _ = fs::remove_dir_all(&dir);
            let rust = dir.join("rust");
            fs::create_dir_all(dir.join("tests/unit")).unwrap();
            fs::create_dir_all(rust.join("spec/suite")).unwrap();
            fs::create_dir_all(rust.join("suite/reasons")).unwrap();
            fs::create_dir_all(rust.join("suite/maps")).unwrap();
            fs::create_dir_all(rust.join("crates/example/tests")).unwrap();
            let this = Self { repo: dir, rust };
            this.write_file(
                "rust/README.md",
                "# Apicity in Rust\n\n## What differs from the TypeScript packages\n\n### Accepted differences\n\n- S3 and B2 send your own headers with their names in lower case.\n- `PRICING` is read-only.\n",
            );
            this.write_file(
                "rust/crates/example/tests/sample.rs",
                "// fn fake_comment() {}\n#[test]\nfn real_rust_test() {}\n",
            );
            this.write_file("tests/unit/a.test.ts", "test('a', () => {});\n");
            this.write_file("tests/unit/b.test.ts", "test('b', () => {});\n");
            this.write_index(&[
                (
                    "tests/unit/a.test.ts",
                    vec![
                        ("replayed one", "replayed"),
                        ("mapped one", "no-call"),
                        ("excused one", "no-call"),
                    ],
                ),
                (
                    "tests/unit/b.test.ts",
                    vec![("failing one", "failed"), ("open one", "no-call")],
                ),
            ]);
            this.write_file(
                "rust/suite/maps/sample.tsv",
                "file\ttest\trust_test\ntests/unit/a.test.ts\tmapped one\trust/crates/example/tests/sample.rs::real_rust_test\n",
            );
            this.write_file(
                "rust/suite/reasons/sample.tsv",
                "file\ttest\tcode\tsentence\ntests/unit/a.test.ts\t*\tjavascript-tool\tTests JS tooling.\ntests/unit/b.test.ts\tfailing one\topen\tTracked by ac-rv93i6.\ntests/unit/b.test.ts\topen one\topen\tTracked by ac-fbapux.\n",
            );
            let ok = run(&this.rust, Mode::Write, false, 20).unwrap();
            assert!(ok, "fixture ledger write must pass");
            this
        }

        fn write_file(&self, rel: &str, content: &str) {
            let full = self.repo.join(rel);
            if let Some(parent) = full.parent() {
                fs::create_dir_all(parent).unwrap();
            }
            fs::write(full, content).unwrap();
        }

        fn sha(&self, rel: &str) -> String {
            hex::encode(Sha256::digest(fs::read(self.repo.join(rel)).unwrap()))
        }

        fn write_index(&self, entries: &[(&str, Vec<(&str, &str)>)]) {
            let mut gz = GzEncoder::new(Vec::new(), Compression::default());
            for (file, tests) in entries {
                let sha = self.sha(file);
                let tests_json: Vec<_> = tests
                    .iter()
                    .map(|(name, result)| json!({ "name": name, "result": result, "calls": 0 }))
                    .collect();
                let line = json!({
                    "file": file,
                    "sha256": sha,
                    "area": "shared",
                    "tests": tests_json,
                    "runs": [],
                })
                .to_string();
                gz.write_all(line.as_bytes()).unwrap();
                gz.write_all(b"\n").unwrap();
            }
            let bytes = gz.finish().unwrap();
            fs::write(self.rust.join("spec/suite/index.jsonl.gz"), bytes).unwrap();
        }
    }

    impl Drop for Fixture {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.repo);
        }
    }

    #[test]
    fn clean_fixture_passes_and_counts_by_code() {
        let f = Fixture::new();
        let report = evaluate(&f.rust, true, false).unwrap();
        assert!(report.errors.is_empty(), "{:?}", report.errors);
        assert_eq!(
            (
                report.files,
                report.tests,
                report.replayed,
                report.mapped,
                report.excused,
                report.open,
                report.unaccounted
            ),
            (2, 5, 1, 1, 1, 2, 0)
        );
        assert_eq!(report.by_code.get(&ReasonCode::JavascriptTool), Some(&1));
        assert_eq!(report.by_code.get(&ReasonCode::Open), Some(&2));
        // --no-open rejects open rows
        let no_open = evaluate(&f.rust, true, true).unwrap();
        assert!(no_open.errors.iter().any(|e| e.contains("--no-open")));
    }

    #[test]
    fn fails_on_removed_ledger_row() {
        let f = Fixture::new();
        let ledger = fs::read_to_string(f.rust.join("suite/ledger.tsv")).unwrap();
        let trimmed: String = ledger
            .lines()
            .filter(|line| !line.starts_with("tests/unit/b.test.ts\t"))
            .map(|line| format!("{line}\n"))
            .collect();
        f.write_file("rust/suite/ledger.tsv", &trimmed);
        let report = evaluate(&f.rust, true, false).unwrap();
        assert!(
            report
                .errors
                .iter()
                .any(|e| e.contains("vitest file has no ledger row: tests/unit/b.test.ts")),
            "{:?}",
            report.errors
        );
    }

    #[test]
    fn fails_on_added_vitest_file() {
        let f = Fixture::new();
        f.write_file("tests/unit/added.test.ts", "test('new', () => {});\n");
        let report = evaluate(&f.rust, true, false).unwrap();
        assert!(
            report
                .errors
                .iter()
                .any(|e| e.contains("vitest file has no ledger row: tests/unit/added.test.ts")),
            "{:?}",
            report.errors
        );
    }

    #[test]
    fn fails_on_changed_vitest_file() {
        let f = Fixture::new();
        f.write_file("tests/unit/a.test.ts", "test('a changed', () => {});\n");
        let report = evaluate(&f.rust, true, false).unwrap();
        assert!(
            report
                .errors
                .iter()
                .any(|e| e.contains("sha256 mismatch in ledger for tests/unit/a.test.ts")),
            "{:?}",
            report.errors
        );
    }

    #[test]
    fn fails_on_removed_vitest_file() {
        let f = Fixture::new();
        fs::remove_file(f.repo.join("tests/unit/b.test.ts")).unwrap();
        let report = evaluate(&f.rust, true, false).unwrap();
        assert!(
            report
                .errors
                .iter()
                .any(|e| e.contains("ledger row names a file that is gone: tests/unit/b.test.ts")),
            "{:?}",
            report.errors
        );
    }

    #[test]
    fn fails_on_unknown_code() {
        let f = Fixture::new();
        f.write_file(
            "rust/suite/reasons/sample.tsv",
            "file\ttest\tcode\tsentence\ntests/unit/a.test.ts\t*\tbogus-code\tNot in the closed list.\ntests/unit/b.test.ts\tfailing one\topen\tTracked by ac-rv93i6.\ntests/unit/b.test.ts\topen one\topen\tTracked by ac-fbapux.\n",
        );
        let report = evaluate(&f.rust, true, false).unwrap();
        assert!(
            report
                .errors
                .iter()
                .any(|e| e.contains("unknown reason code \"bogus-code\"")),
            "{:?}",
            report.errors
        );
    }

    #[test]
    fn fails_on_reason_naming_replayed_test() {
        let f = Fixture::new();
        f.write_file(
            "rust/suite/reasons/sample.tsv",
            "file\ttest\tcode\tsentence\ntests/unit/a.test.ts\treplayed one\tjavascript-tool\tWrongly excuses replayed test.\ntests/unit/a.test.ts\t*\tjavascript-tool\tTests JS tooling.\ntests/unit/b.test.ts\tfailing one\topen\tTracked by ac-rv93i6.\ntests/unit/b.test.ts\topen one\topen\tTracked by ac-fbapux.\n",
        );
        let report = evaluate(&f.rust, true, false).unwrap();
        assert!(
            report.errors.iter().any(|e| e.contains(
                "reason names a test that is replayed: tests/unit/a.test.ts > replayed one"
            )),
            "{:?}",
            report.errors
        );
    }

    #[test]
    fn fails_on_map_to_missing_fn_or_commented_fn() {
        let f = Fixture::new();
        f.write_file(
            "rust/suite/maps/sample.tsv",
            "file\ttest\trust_test\ntests/unit/a.test.ts\tmapped one\trust/crates/example/tests/sample.rs::fake_comment\n",
        );
        let report = evaluate(&f.rust, true, false).unwrap();
        assert!(
            report
                .errors
                .iter()
                .any(|e| e.contains("mapped Rust fn 'fake_comment' not found")),
            "{:?}",
            report.errors
        );
    }

    #[test]
    fn enforces_rule_l1_for_failing_tests_and_documented_difference() {
        let f = Fixture::new();
        // Final code on a failing test is refused.
        f.write_file(
            "rust/suite/reasons/sample.tsv",
            "file\ttest\tcode\tsentence\ntests/unit/a.test.ts\t*\tjavascript-tool\tTests JS tooling.\ntests/unit/b.test.ts\tfailing one\tzod-object\tFinal code on failing test.\ntests/unit/b.test.ts\topen one\topen\tTracked by ac-fbapux.\n",
        );
        let report = evaluate(&f.rust, false, false).unwrap();
        assert!(
            report
                .errors
                .iter()
                .any(|e| e.contains("Rule L-1: failing test cannot have final code 'zod-object'")),
            "{:?}",
            report.errors
        );

        // documented-difference without quoting rust/README.md is refused.
        f.write_file(
            "rust/suite/reasons/sample.tsv",
            "file\ttest\tcode\tsentence\ntests/unit/a.test.ts\t*\tjavascript-tool\tTests JS tooling.\ntests/unit/b.test.ts\tfailing one\tdocumented-difference\tNot a quote from README.\ntests/unit/b.test.ts\topen one\topen\tTracked by ac-fbapux.\n",
        );
        let report = evaluate(&f.rust, false, false).unwrap();
        assert!(
            report
                .errors
                .iter()
                .any(|e| e.contains("documented-difference sentence must quote")),
            "{:?}",
            report.errors
        );

        // documented-difference quoting an accepted difference line passes.
        f.write_file(
            "rust/suite/reasons/sample.tsv",
            "file\ttest\tcode\tsentence\ntests/unit/a.test.ts\t*\tjavascript-tool\tTests JS tooling.\ntests/unit/b.test.ts\tfailing one\tdocumented-difference\tAccepted difference: \"S3 and B2 send your own headers with their names in lower case.\"\ntests/unit/b.test.ts\topen one\topen\tTracked by ac-fbapux.\n",
        );
        let report = evaluate(&f.rust, false, false).unwrap();
        assert!(report.errors.is_empty(), "{:?}", report.errors);
    }

    #[test]
    fn status_mode_does_not_fail_on_errors() {
        let f = Fixture::new();
        f.write_file("tests/unit/added.test.ts", "test('new', () => {});\n");
        assert!(!run(&f.rust, Mode::Check, false, 20).unwrap());
        assert!(run(&f.rust, Mode::Status, false, 20).unwrap());
    }
}
