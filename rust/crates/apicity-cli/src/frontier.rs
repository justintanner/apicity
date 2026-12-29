//! `apicity frontier`: the ranked models of each task type and the endpoints
//! that reach them. Port of `runFrontier` in `discovery.ts`; the registry
//! itself is `apicity-cost`'s.

use std::collections::HashMap;

use apicity_core::json::f64_to_js_string;
use apicity_cost::frontier::{
    format_frontier_price, format_frontier_score, frontier, frontier_snapshot, frontier_types,
    FrontierEntry, FrontierMetric, FrontierOptions, FrontierRow, FrontierTransport,
    FrontierTypeInfo, FRONTIER_TYPE_CODES,
};
use serde::Serialize;
use serde_json::{json, Map, Value};

use crate::credentials::{is_provider_configured, read_credential_sources};
use crate::discovery::{render_table, respond, DiscoveryOptions};
use crate::envelope::Writer;
use crate::errors::{CliError, CliErrorCode, CliResult};
use crate::session::Session;

/// What the command line asks for.
#[derive(Debug, Clone, Copy, Default)]
pub struct FrontierRequest<'a> {
    /// A type code, long name or alias. Absent lists every type.
    pub kind: Option<&'a str>,
    pub provider: Option<&'a str>,
}

/// One ranked model's endpoint, and whether this host can call it.
struct DetailRow {
    row: FrontierRow,
    configured: bool,
}

fn as_json(value: &impl Serialize) -> CliResult<Value> {
    serde_json::to_value(value).map_err(|error| CliError::new(CliErrorCode::Api, error.to_string()))
}

/// How many of a board's models this CLI can reach, of how many.
fn mapped(entries: &[FrontierEntry]) -> String {
    let count = entries
        .iter()
        .filter(|entry| !entry.endpoints.is_empty())
        .count();
    format!("{count}/{}", entries.len())
}

fn leaderboard(info: &FrontierTypeInfo) -> &str {
    if info.derived {
        return "derived";
    }
    &info.leaderboard_id
}

fn captured(info: &FrontierTypeInfo) -> &str {
    if info.captured_on.is_empty() {
        return "-";
    }
    &info.captured_on
}

fn type_json(info: &FrontierTypeInfo) -> CliResult<Value> {
    Ok(json!({
        "type": info.kind.as_str(),
        "name": info.name,
        "leaderboard": leaderboard(info),
        "captured": captured(info),
        "models": mapped(&frontier_snapshot(info.kind).entries),
        "metric": as_json(&info.metric)?,
    }))
}

fn header(names: &[&str]) -> Vec<String> {
    names.iter().map(|name| name.to_string()).collect()
}

fn types_table() -> String {
    let mut rows = vec![header(&[
        "type",
        "name",
        "leaderboard",
        "captured",
        "models",
        "metric",
    ])];
    rows.extend(frontier_types().iter().map(|info| {
        vec![
            info.kind.as_str().to_string(),
            info.name.clone(),
            leaderboard(info).to_string(),
            captured(info).to_string(),
            mapped(&frontier_snapshot(info.kind).entries),
            info.metric.label.to_lowercase(),
        ]
    }));
    render_table(&rows)
}

/// Every task type with its board, when it was captured and how much of it
/// this CLI covers.
fn list_types(
    writer: &mut Writer,
    session: &Session,
    options: &DiscoveryOptions,
) -> CliResult<i32> {
    let types = frontier_types()
        .iter()
        .map(type_json)
        .collect::<CliResult<Vec<Value>>>()?;
    Ok(respond(
        writer,
        session,
        options,
        &Value::Array(types),
        types_table,
    ))
}

fn find_type(name: &str) -> CliResult<&'static FrontierTypeInfo> {
    frontier_types()
        .iter()
        .find(|info| {
            info.kind.as_str() == name
                || info.name == name
                || info.aliases.iter().any(|alias| alias == name)
        })
        .ok_or_else(|| {
            CliError::not_found(format!("unknown frontier type: {name}"))
                .with_hint(format!("types: {}", FRONTIER_TYPE_CODES.join(", ")))
        })
}

/// Mark each row with whether its provider has a credential here, asked once
/// per provider.
fn with_configured(rows: Vec<FrontierRow>, is_configured: impl Fn(&str) -> bool) -> Vec<DetailRow> {
    let mut known: HashMap<String, bool> = HashMap::new();
    rows.into_iter()
        .map(|row| {
            let configured = *known
                .entry(row.provider.clone())
                .or_insert_with(|| is_configured(&row.provider));
            DetailRow { row, configured }
        })
        .collect()
}

/// One row as `--json` prints it. `score` is in the board's `metric`; `elo`
/// repeats it on an Elo board only.
fn row_json(detail: &DetailRow, metric: &FrontierMetric) -> CliResult<Value> {
    let row = &detail.row;
    let mut out = Map::new();
    out.insert("rank".to_string(), as_json(&row.rank)?);
    out.insert("model".to_string(), json!(row.model));
    out.insert("score".to_string(), as_json(&row.score)?);
    out.insert("metric".to_string(), json!(metric.key.as_str()));
    if let Some(elo) = row.elo {
        out.insert("elo".to_string(), as_json(&elo)?);
    }
    out.insert("provider".to_string(), json!(row.provider));
    out.insert("dotPath".to_string(), json!(row.dot_path));
    out.insert(
        "modelId".to_string(),
        json!(row.model_id.as_deref().unwrap_or("-")),
    );
    out.insert("price".to_string(), as_json(&row.price)?);
    out.insert("configured".to_string(), json!(detail.configured));
    if let Some(adapter) = &row.adapter {
        out.insert("adapter".to_string(), json!(adapter));
    }
    if let Some(transport) = &row.transport {
        out.insert("transport".to_string(), as_json(transport)?);
    }
    if let Some(note) = &row.note {
        out.insert("note".to_string(), json!(note));
    }
    Ok(Value::Object(out))
}

fn path_cell(row: &FrontierRow) -> String {
    match row.transport {
        Some(FrontierTransport::Websocket) => format!("{} (websocket)", row.dot_path),
        _ => row.dot_path.clone(),
    }
}

fn model_cell(row: &FrontierRow) -> String {
    let model = row.model_id.as_deref().unwrap_or("-");
    match row.adapter.as_deref().filter(|adapter| !adapter.is_empty()) {
        Some(adapter) => format!("{model} ({adapter})"),
        None => model.to_string(),
    }
}

fn rows_table(rows: &[DetailRow], metric: &FrontierMetric) -> String {
    let score_column = metric.label.to_lowercase();
    let mut cells = vec![header(&[
        "rank",
        "model",
        &score_column,
        "provider",
        "dotPath",
        "modelId",
        "price",
        "configured",
    ])];
    cells.extend(rows.iter().map(|detail| {
        let row = &detail.row;
        vec![
            f64_to_js_string(row.rank),
            row.model.clone(),
            format_frontier_score(row.score, metric),
            row.provider.clone(),
            path_cell(row),
            model_cell(row),
            format_frontier_price(row.price.as_ref()),
            if detail.configured { "yes" } else { "no" }.to_string(),
        ]
    }));
    render_table(&cells)
}

/// The notes under the table, each once: several endpoints of a model often
/// share one.
fn notes(rows: &[DetailRow]) -> Vec<String> {
    let mut lines: Vec<String> = Vec::new();
    for detail in rows {
        let Some(note) = &detail.row.note else {
            continue;
        };
        let line = format!("{}: {note}", detail.row.model);
        if !lines.contains(&line) {
            lines.push(line);
        }
    }
    lines
}

/// The table, what this CLI does not reach yet, and the notes.
fn rows_text(rows: &[DetailRow], metric: &FrontierMetric, entries: &[FrontierEntry]) -> String {
    let mut lines = vec![rows_table(rows, metric)];
    if entries.is_empty() {
        lines.push("no data yet".to_string());
    }
    let unmapped: Vec<&str> = entries
        .iter()
        .filter(|entry| entry.endpoints.is_empty())
        .map(|entry| entry.model.as_str())
        .collect();
    if !unmapped.is_empty() {
        lines.push(format!("not yet in apicity: {}", unmapped.join(", ")));
    }
    lines.extend(notes(rows));
    lines.join("\n")
}

fn list_rows(
    writer: &mut Writer,
    session: &Session,
    options: &DiscoveryOptions,
    name: &str,
    provider: Option<&str>,
) -> CliResult<i32> {
    let info = find_type(name)?;
    let code = info.kind.as_str();
    let narrowed = FrontierOptions {
        provider: provider.map(str::to_string),
    };
    let flat = frontier(code, &narrowed)
        .map_err(|error| CliError::new(CliErrorCode::Api, error.to_string()))?;
    if let (Some(provider), true) = (provider, flat.is_empty()) {
        return Err(CliError::not_found(format!(
            "no {code} frontier rows for provider: {provider}"
        ))
        .with_hint(format!("run: apicity frontier {code}")));
    }
    let sources = read_credential_sources(session, &options.flags);
    let rows = with_configured(flat, |provider| is_provider_configured(provider, &sources));
    let data = rows
        .iter()
        .map(|row| row_json(row, &info.metric))
        .collect::<CliResult<Vec<Value>>>()?;
    let entries = &frontier_snapshot(info.kind).entries;
    Ok(respond(
        writer,
        session,
        options,
        &Value::Array(data),
        || rows_text(&rows, &info.metric, entries),
    ))
}

/// `apicity frontier` and `apicity frontier <type> [--provider <provider>]`.
pub fn run_frontier(
    writer: &mut Writer,
    session: &Session,
    options: &DiscoveryOptions,
    request: FrontierRequest,
) -> CliResult<i32> {
    match request.kind {
        None => list_types(writer, session, options),
        Some(name) => list_rows(writer, session, options, name, request.provider),
    }
}
