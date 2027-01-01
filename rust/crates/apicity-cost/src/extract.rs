//! What a token-billed request says: its model and the text to count.
//!
//! One reader per request shape (`extract/*.ts` in the TypeScript). Each
//! takes the upstream payload as it is sent and returns the model and the
//! joined text, or the warnings that say why it could not.

use serde_json::Value;

use crate::js::{self, JsonObject};

/// The model and text of one request.
#[derive(Debug, Clone, PartialEq)]
pub struct TextExtract {
    pub model: String,
    pub text: String,
    pub max_output_tokens: Option<f64>,
}

/// A reader's answer: the extract, or the warnings of a failed read.
pub type ExtractResult = Result<TextExtract, Vec<String>>;

/// The text, when the value is a string.
pub fn as_string(value: Option<&Value>) -> Option<&str> {
    value.and_then(Value::as_str)
}

/// The number, when the value is a finite number.
pub fn as_number(value: Option<&Value>) -> Option<f64> {
    value.and_then(js::number_of).filter(|x| x.is_finite())
}

/// The object, when the value is one and not an array or null.
pub fn as_object(value: Option<&Value>) -> Option<&JsonObject> {
    value.and_then(Value::as_object)
}

const TEXT_PART_TYPES: [&str; 3] = ["text", "input_text", "output_text"];

/// The text of one content part, when it is a text part.
fn part_text(part: &Value) -> Option<&str> {
    let part = part.as_object()?;
    let kind = part.get("type")?.as_str()?;
    if !TEXT_PART_TYPES.contains(&kind) {
        return None;
    }
    part.get("text")?.as_str()
}

/// The texts of one message: its string content, or its text parts.
fn message_texts<'a>(message: &'a Value, parts: &mut Vec<&'a str>) {
    let Some(content) = message
        .as_object()
        .and_then(|message| message.get("content"))
    else {
        return;
    };
    match content {
        Value::String(text) => parts.push(text),
        Value::Array(items) => parts.extend(items.iter().filter_map(part_text)),
        _ => {}
    }
}

/// Join all text content of a chat-style messages array for token counting.
/// Parts that are not text (images, audio, tool calls) are skipped.
pub fn flatten_messages(messages: Option<&Value>) -> String {
    let Some(Value::Array(messages)) = messages else {
        return String::new();
    };
    let mut parts: Vec<&str> = Vec::new();
    for message in messages {
        message_texts(message, &mut parts);
    }
    parts.join("\n")
}

/// The request's output cap, under whichever name it was sent.
pub fn pick_max_output_tokens(payload: &JsonObject) -> Option<f64> {
    as_number(payload.get("max_tokens"))
        .or_else(|| as_number(payload.get("max_output_tokens")))
        .or_else(|| as_number(payload.get("max_completion_tokens")))
}

/// `payload.model` when it is a non-empty string, else the warning.
fn required_model<'a>(provider: &str, payload: &'a JsonObject) -> Result<&'a str, Vec<String>> {
    as_string(payload.get("model"))
        .filter(|model| !model.is_empty())
        .ok_or_else(|| vec![format!("{provider}: payload.model is required")])
}

fn string_field<'a>(payload: &'a JsonObject, field: &str) -> Option<&'a str> {
    as_string(payload.get(field))
}

fn array_field<'a>(payload: &'a JsonObject, field: &str) -> Option<&'a Value> {
    payload.get(field).filter(|value| value.is_array())
}

fn extract_with(provider: &str, payload: &JsonObject, text: String) -> ExtractResult {
    let model = required_model(provider, payload)?;
    Ok(TextExtract {
        model: model.to_string(),
        text,
        max_output_tokens: pick_max_output_tokens(payload),
    })
}

fn chat_text(payload: &JsonObject) -> String {
    if let Some(messages) = array_field(payload, "messages") {
        return flatten_messages(Some(messages));
    }
    string_field(payload, "prompt")
        .or_else(|| string_field(payload, "text"))
        .or_else(|| string_field(payload, "input"))
        .unwrap_or_default()
        .to_string()
}

/// The reader for providers that share the OpenAI-compatible chat shape and
/// have no count-tokens endpoint (kimicoding, zaicoding, fireworks, alibaba).
/// `provider` only names the provider in the missing-model warning.
pub fn extract_chat(provider: &str, payload: &JsonObject) -> ExtractResult {
    extract_with(provider, payload, chat_text(payload))
}

fn openai_text(payload: &JsonObject) -> String {
    if let Some(text) = string_field(payload, "input") {
        return text.to_string();
    }
    if let Some(input) = array_field(payload, "input") {
        return flatten_messages(Some(input));
    }
    if let Some(messages) = array_field(payload, "messages") {
        return flatten_messages(Some(messages));
    }
    string_field(payload, "prompt")
        .unwrap_or_default()
        .to_string()
}

/// A chat completions payload (`{model, messages}`) or a responses payload
/// (`{model, input}`, where `input` is a string or message-like objects).
pub fn extract_openai(payload: &JsonObject) -> ExtractResult {
    let text = openai_text(payload);
    let text = match string_field(payload, "instructions").filter(|text| !text.is_empty()) {
        Some(instructions) => format!("{instructions}\n{text}"),
        None => text,
    };
    extract_with("openai", payload, text)
}

fn xai_text(payload: &JsonObject) -> String {
    if let Some(text) = string_field(payload, "text") {
        return text.to_string();
    }
    if let Some(messages) = array_field(payload, "messages") {
        return flatten_messages(Some(messages));
    }
    if let Some(text) = string_field(payload, "input") {
        return text.to_string();
    }
    if let Some(input) = array_field(payload, "input") {
        return flatten_messages(Some(input));
    }
    string_field(payload, "prompt")
        .unwrap_or_default()
        .to_string()
}

/// xAI chat completions (`{model, messages}`), tokenize-text
/// (`{model, text}`) or responses (`{model, input}`).
pub fn extract_xai(payload: &JsonObject) -> ExtractResult {
    extract_with("xai", payload, xai_text(payload))
}

/// The text of one `system` block, when it has one.
fn system_block_text(block: &Value) -> Option<&str> {
    block.as_object()?.get("text")?.as_str()
}

fn anthropic_system_text(payload: &JsonObject) -> String {
    match payload.get("system") {
        Some(Value::String(text)) => text.clone(),
        Some(Value::Array(blocks)) => blocks
            .iter()
            .filter_map(system_block_text)
            .collect::<Vec<&str>>()
            .join("\n"),
        _ => String::new(),
    }
}

/// An Anthropic `/v1/messages` payload (`{model, messages, system?}`), where
/// `system` is a string or an array of content blocks.
pub fn extract_anthropic(payload: &JsonObject) -> ExtractResult {
    let system_text = anthropic_system_text(payload);
    let message_text = flatten_messages(payload.get("messages"));
    let text = [system_text, message_text]
        .into_iter()
        .filter(|text| !text.is_empty())
        .collect::<Vec<String>>()
        .join("\n");
    extract_with("anthropic", payload, text)
}
