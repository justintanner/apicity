//! `otp mint`: a password for one request.

use apicity_core::v8_json;
use apicity_node::fs::read_text;

use crate::arguments::Options;
use crate::tokens::{mint_otp, secret_in, Bound, OtpCall};

const NAMES: [&str; 7] = [
    "--provider",
    "--method",
    "--dot-path",
    "--payload-file",
    "--request-hash",
    "--secret-file",
    "--ttl",
];

/// The request, or its hash: exactly one of them.
fn source(options: &Options) -> Result<(Option<&str>, Option<&str>), String> {
    match (
        options.value("--payload-file"),
        options.value("--request-hash"),
    ) {
        (None, None) => Err("Missing required argument: pass one of --payload-file or \
                             --request-hash"
            .to_string()),
        (Some(_), Some(_)) => {
            Err("Pass either --payload-file or --request-hash, never both".to_string())
        }
        source => Ok(source),
    }
}

pub fn mint(arguments: &[String]) -> Result<(), String> {
    let options = Options::read(arguments, &NAMES);
    for argument in &options.unknown {
        eprintln!("[apicity-paygate] unknown arg: {argument}");
    }
    let dot_path = options.required("--dot-path")?;
    let secret_file = options.required("--secret-file")?;
    let (payload_file, hash) = source(&options)?;
    let secret = secret_in(secret_file)?;
    let bound = match (hash, payload_file) {
        (Some(hash), _) => Bound::Hash(hash),
        (None, file) => Bound::Request(v8_json::parse(&read_text(file.unwrap_or_default())?)?),
    };
    let call = OtpCall {
        provider: options.value("--provider"),
        method: options.value("--method"),
        dot_path,
        ttl: options.value("--ttl"),
    };
    println!("{}", mint_otp(&secret, &call, bound)?);
    Ok(())
}
