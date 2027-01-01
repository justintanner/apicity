//! The discovery commands: `commands`, `describe` and `providers`. All three
//! answer offline, from the compiled-in spec and the credential sources.

use apicity_core::spec::CallShape;
use apicity_core::EndpointSpec;
use serde_json::{Map, Value};

use crate::catalog::{all_endpoints, entry_json, find_entries, provider_endpoints, select_entry};
use crate::credentials::{
    is_provider_configured, provider_env_vars, read_credential_sources, CredentialFlags,
    CredentialSources,
};
use crate::envelope::{success, OutputRule, SuccessExtras, Writer};
use crate::errors::{CliError, CliResult};
use crate::json_text::pretty;
use crate::jstext::{js_trim_end, pad_end, utf16_len};
use crate::providers::PROVIDERS;
use crate::session::Session;

/// The inputs every discovery command shares: the output rule and the flags
/// that locate credentials, because "configured" counts what they point at.
#[derive(Debug, Clone, Default)]
pub struct DiscoveryOptions {
    pub json: bool,
    pub quiet: bool,
    pub flags: CredentialFlags,
}

/// Print one discovery result. The machine forms are the envelope, `--quiet`
/// and `--json --quiet`, byte for byte what a call prints for the same data.
/// Only the terminal form is discovery's own: the table or text block
/// `human` renders, built only when it is printed.
pub fn respond(
    writer: &mut Writer,
    session: &Session,
    options: &DiscoveryOptions,
    data: &Value,
    human: impl FnOnce() -> String,
) -> i32 {
    let rule = OutputRule::new(options.json, options.quiet, session.stdout_is_tty);
    if rule.machine || options.quiet {
        return success(writer, &rule, Some(data), &SuccessExtras::default());
    }
    writer.out(&human());
    0
}

/// Rows of cells as an aligned table: every cell but the last padded to its
/// column's width, trailing spaces removed.
pub fn render_table(rows: &[Vec<String>]) -> String {
    let mut widths: Vec<usize> = Vec::new();
    for row in rows {
        for (index, cell) in row.iter().enumerate() {
            let length = utf16_len(cell);
            match widths.get_mut(index) {
                Some(width) => *width = (*width).max(length),
                None => widths.push(length),
            }
        }
    }
    let lines: Vec<String> = rows
        .iter()
        .map(|row| {
            let cells: Vec<String> = row
                .iter()
                .enumerate()
                .map(|(index, cell)| {
                    if index == row.len() - 1 {
                        cell.clone()
                    } else {
                        pad_end(cell, widths[index])
                    }
                })
                .collect();
            js_trim_end(&cells.join("  ")).to_string()
        })
        .collect();
    lines.join("\n")
}

fn yes_no(flag: bool) -> String {
    if flag { "yes" } else { "no" }.to_string()
}

/// Whether each provider is configured, asked once per provider.
struct ConfiguredCache<'a> {
    sources: &'a CredentialSources,
    known: Vec<(String, bool)>,
}

impl<'a> ConfiguredCache<'a> {
    fn new(sources: &'a CredentialSources) -> Self {
        Self {
            sources,
            known: Vec::new(),
        }
    }

    fn get(&mut self, provider: &str) -> bool {
        if let Some((_, configured)) = self.known.iter().find(|(name, _)| name == provider) {
            return *configured;
        }
        let configured = is_provider_configured(provider, self.sources);
        self.known.push((provider.to_string(), configured));
        configured
    }
}

/// Positional arguments as `<name>`, request properties as bare names.
fn format_params(endpoint: &EndpointSpec) -> String {
    let mut parts: Vec<String> = endpoint
        .path_params
        .iter()
        .map(|name| format!("<{name}>"))
        .collect();
    parts.extend(endpoint.request_params.iter().cloned());
    parts.extend(endpoint.data_params.iter().flatten().cloned());
    parts.join(" ")
}

fn commands_table(entries: &[(&EndpointSpec, bool)]) -> String {
    let header: Vec<String> = [
        "provider",
        "method",
        "dotPath",
        "params",
        "paid",
        "billing",
        "gated",
        "configured",
    ]
    .iter()
    .map(|cell| cell.to_string())
    .collect();
    let mut rows = vec![header];
    for (endpoint, configured) in entries {
        rows.push(vec![
            endpoint.provider.clone(),
            endpoint.method.clone(),
            endpoint.dot_path.clone(),
            format_params(endpoint),
            yes_no(endpoint.paid),
            endpoint.billing.clone(),
            yes_no(endpoint.gated),
            yes_no(*configured),
        ]);
    }
    render_table(&rows)
}

/// `apicity commands [--provider <provider>]`.
pub fn run_commands(
    writer: &mut Writer,
    session: &Session,
    options: &DiscoveryOptions,
    provider: Option<&str>,
) -> CliResult<i32> {
    let sources = read_credential_sources(session, &options.flags);
    let endpoints: Vec<&EndpointSpec> = match provider {
        None => all_endpoints(),
        Some(provider) => provider_endpoints(provider).iter().collect(),
    };
    if let Some(provider) = provider {
        if endpoints.is_empty() {
            return Err(
                CliError::not_found(format!("no endpoints for provider: {provider}"))
                    .with_hint("run: apicity providers"),
            );
        }
    }
    let mut cache = ConfiguredCache::new(&sources);
    let entries: Vec<(&EndpointSpec, bool)> = endpoints
        .into_iter()
        .map(|endpoint| (endpoint, cache.get(&endpoint.provider)))
        .collect();
    let data = Value::Array(
        entries
            .iter()
            .map(|(endpoint, configured)| Value::Object(entry_json(endpoint, *configured)))
            .collect(),
    );
    Ok(respond(writer, session, options, &data, || {
        commands_table(&entries)
    }))
}

/// One endpoint in full: its catalog entry, call shape, request schema and
/// recorded example.
pub struct EndpointDescription {
    pub endpoint: &'static EndpointSpec,
    pub configured: bool,
    pub schema: Option<&'static Value>,
    pub example: Option<&'static Value>,
}

impl EndpointDescription {
    fn call_shape(&self) -> Option<&'static CallShape> {
        self.endpoint.call_shape.as_ref()
    }

    /// The description as `describe --json` prints it.
    pub fn to_json(&self) -> Value {
        let mut out = entry_json(self.endpoint, self.configured);
        if let Some(shape) = self.call_shape() {
            if let Ok(value) = serde_json::to_value(shape) {
                out.insert("callShape".to_string(), value);
            }
        }
        if let Some(schema) = self.schema {
            out.insert("schema".to_string(), schema.clone());
        }
        if let Some(example) = self.example {
            out.insert("example".to_string(), example.clone());
        }
        Value::Object(out)
    }
}

/// Look one endpoint up and gather everything `describe` says about it.
pub fn describe_endpoint(
    session: &Session,
    provider: &str,
    dot_path: &str,
    method: Option<&str>,
    flags: &CredentialFlags,
) -> CliResult<EndpointDescription> {
    let endpoint = select_entry(&find_entries(provider, dot_path), method)?;
    let sources = read_credential_sources(session, flags);
    Ok(EndpointDescription {
        endpoint,
        configured: is_provider_configured(&endpoint.provider, &sources),
        schema: apicity_spec::schema(endpoint),
        example: apicity_spec::example(endpoint),
    })
}

fn describe_gate_text(gate: &str) -> &'static str {
    match gate {
        "cli" => "cli (armed: an OTP for the request, or a grant for the provider)",
        "sdk" => "sdk (armed: an OTP for the request; no grant covers it)",
        _ => "none",
    }
}

fn join_or_none(items: &[String]) -> String {
    let joined = items.join(", ");
    if joined.is_empty() {
        "(none)".to_string()
    } else {
        joined
    }
}

fn path_params_text(description: &EndpointDescription) -> String {
    match description.call_shape() {
        Some(shape) if !shape.positional.is_empty() => shape
            .positional
            .iter()
            .map(|positional| {
                if positional.optional {
                    format!("{} (optional)", positional.param)
                } else {
                    positional.param.clone()
                }
            })
            .collect::<Vec<_>>()
            .join(", "),
        _ => join_or_none(&description.endpoint.path_params),
    }
}

/// One `file:` line per place a local file may be given.
fn file_lines(shape: Option<&CallShape>) -> Vec<String> {
    let arguments = shape
        .and_then(|shape| shape.arguments.as_deref())
        .unwrap_or(&[]);
    let mut lines = Vec::new();
    for argument in arguments {
        let slots: Vec<&str> = if argument.kind == "file" {
            vec![""]
        } else {
            argument
                .files
                .iter()
                .flatten()
                .map(String::as_str)
                .collect()
        };
        for suffix in slots {
            lines.push(format!(
                "file:          {}{suffix} = {{\"$file\":\"<path>\"}}",
                argument.param
            ));
        }
    }
    lines
}

/// The text block `describe` prints at a terminal.
pub fn describe_text(description: &EndpointDescription) -> String {
    let endpoint = description.endpoint;
    let shape = description.call_shape();
    let mut lines = vec![
        format!("{} {}", endpoint.provider, endpoint.dot_path),
        String::new(),
        format!("method:        {}", endpoint.method),
        format!("url:           {}", endpoint.full_url),
        format!("docs:          {}", endpoint.docs_url),
        format!("pathParams:    {}", path_params_text(description)),
        format!("requestParams: {}", join_or_none(&endpoint.request_params)),
    ];
    if let Some(data_params) = &endpoint.data_params {
        lines.push(format!("dataParams:    {}", data_params.join(", ")));
    }
    lines.extend(file_lines(shape));
    let no_body = shape.is_some_and(|shape| shape.body.as_deref() == Some("none"));
    if no_body && endpoint.data_params.is_none() {
        lines.push("body:          none".to_string());
    }
    lines.push(format!("paid:          {}", yes_no(endpoint.paid)));
    lines.push(format!("billing:       {}", endpoint.billing));
    lines.push(format!("gated:         {}", yes_no(endpoint.gated)));
    lines.push(format!(
        "gate:          {}",
        describe_gate_text(&endpoint.gate)
    ));
    if let Some(reason) = &endpoint.gate_reason {
        lines.push(format!("gateReason:    {reason}"));
    }
    if let Some(schema) = description.schema {
        lines.push(String::new());
        lines.push("schema:".to_string());
        lines.push(pretty(schema));
    }
    if let Some(example) = description.example {
        lines.push(String::new());
        lines.push("example:".to_string());
        lines.push(pretty(example));
    }
    lines.join("\n")
}

/// `apicity describe <provider> <dotPath> [--method M]`.
pub fn run_describe(
    writer: &mut Writer,
    session: &Session,
    options: &DiscoveryOptions,
    provider: &str,
    dot_path: &str,
    method: Option<&str>,
) -> CliResult<i32> {
    let description = describe_endpoint(session, provider, dot_path, method, &options.flags)?;
    let data = description.to_json();
    Ok(respond(writer, session, options, &data, || {
        describe_text(&description)
    }))
}

/// One provider as `apicity providers` reports it.
struct ProviderSummary {
    provider: &'static str,
    /// Env var names only, never a value.
    env_vars: Vec<&'static str>,
    configured: bool,
    endpoints: usize,
}

fn endpoint_count_of(provider: &str) -> usize {
    apicity_spec::EMBEDDED
        .iter()
        .find(|embedded| embedded.name == provider)
        .map(|embedded| embedded.endpoints)
        .unwrap_or(0)
}

fn summary_json(summary: &ProviderSummary) -> Value {
    let mut out = Map::new();
    out.insert(
        "provider".to_string(),
        Value::String(summary.provider.to_string()),
    );
    out.insert(
        "envVars".to_string(),
        Value::Array(
            summary
                .env_vars
                .iter()
                .map(|name| Value::String(name.to_string()))
                .collect(),
        ),
    );
    out.insert("configured".to_string(), Value::Bool(summary.configured));
    out.insert("endpoints".to_string(), Value::from(summary.endpoints));
    Value::Object(out)
}

fn providers_table(summaries: &[ProviderSummary]) -> String {
    let header: Vec<String> = ["provider", "endpoints", "configured", "env"]
        .iter()
        .map(|cell| cell.to_string())
        .collect();
    let mut rows = vec![header];
    for summary in summaries {
        let env = summary.env_vars.join(" ");
        rows.push(vec![
            summary.provider.to_string(),
            summary.endpoints.to_string(),
            yes_no(summary.configured),
            if env.is_empty() {
                "(none)".to_string()
            } else {
                env
            },
        ]);
    }
    render_table(&rows)
}

/// `apicity providers`: every provider, its variables and whether it is
/// configured. Parses no spec.
pub fn run_providers(
    writer: &mut Writer,
    session: &Session,
    options: &DiscoveryOptions,
) -> CliResult<i32> {
    let sources = read_credential_sources(session, &options.flags);
    let summaries: Vec<ProviderSummary> = PROVIDERS
        .iter()
        .map(|info| ProviderSummary {
            provider: info.name,
            env_vars: provider_env_vars(info.name),
            configured: is_provider_configured(info.name, &sources),
            endpoints: endpoint_count_of(info.name),
        })
        .collect();
    let data = Value::Array(summaries.iter().map(summary_json).collect());
    Ok(respond(writer, session, options, &data, || {
        providers_table(&summaries)
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_table_pads_all_but_the_last_cell() {
        let rows = vec![
            vec!["a".to_string(), "bb".to_string(), "c".to_string()],
            vec!["aaa".to_string(), "b".to_string(), String::new()],
        ];
        assert_eq!(render_table(&rows), "a    bb  c\naaa  b");
    }
}
