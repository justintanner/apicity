//! Pay-gate cases from cost-paygate and cost-paygate-cli. The CLI runs
//! with a fresh directory, a synthetic secret and no inherited credentials.
use apicity_core::paygate::{canonicalize_json, verify_grant};
use serde_json::json;
use std::fs;
use std::path::PathBuf;
use std::process::{Command, Output};

#[test]
fn canonical_json_scalars_objects_and_arrays() {
    for (input, expected) in [
        (json!(null), "null"),
        (json!(true), "true"),
        (json!(42), "42"),
        (json!("hello"), r#""hello""#),
        (json!({"b":1,"a":2}), r#"{"a":2,"b":1}"#),
        (json!({"z":{"c":1,"a":2}}), r#"{"z":{"a":2,"c":1}}"#),
        (json!([3, 1, 2]), "[3,1,2]"),
        (json!({"__proto__":{"n":1}}), r#"{"__proto__":{"n":1}}"#),
    ] {
        assert_eq!(canonicalize_json(&input), expected);
    }
}

struct Home(PathBuf);

impl Home {
    fn new(name: &str) -> Self {
        let path =
            std::env::temp_dir().join(format!("apicity-vitest-{}-{name}", std::process::id()));
        fs::create_dir(&path).unwrap();
        let home = Self(path);
        fs::write(home.0.join("secret.txt"), "test-shared-hmac-secret-value").unwrap();
        home
    }

    fn run(&self, args: &[&str]) -> Output {
        Command::new(env!("CARGO_BIN_EXE_apicity-paygate"))
            .env_clear()
            .current_dir(&self.0)
            .args(args)
            .output()
            .unwrap()
    }
}

impl Drop for Home {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[test]
fn otp_mint_requires_the_secret_file() {
    let home = Home::new("otp");
    fs::write(
        home.0.join("payload.json"),
        r#"{"model":"wan/2-7-text-to-video","input":{"duration":5}}"#,
    )
    .unwrap();
    let mut args = vec![
        "otp",
        "mint",
        "--provider",
        "kie",
        "--method",
        "POST",
        "--dot-path",
        "api.v1.jobs.createTask",
        "--payload-file",
        "payload.json",
        "--ttl",
        "10m",
    ];
    let result = home.run(&args);
    assert!(!result.status.success());
    assert!(String::from_utf8_lossy(&result.stderr)
        .contains("Missing required argument: --secret-file"));
    args.extend(["--secret-file", "secret.txt"]);
    let valid = home.run(&args);
    assert!(valid.status.success());
    assert!(!valid.stdout.is_empty());
}

#[test]
fn invalid_grants_do_not_create_the_directory() {
    let home = Home::new("grant");
    fs::write(home.0.join("empty.secret"), "\n").unwrap();
    let mint = |provider: &str, file: &str, ttl: &[&str]| {
        let mut args = vec![
            "grant",
            "mint",
            "--secret-file",
            file,
            "--provider",
            provider,
        ];
        args.extend_from_slice(ttl);
        args.extend(["--grant-dir", "bad-grants"]);
        home.run(&args)
    };
    let folder = home.0.join("bad-grants");
    for (provider, file, ttl) in [
        ("nope", "secret.txt", &[][..]),
        ("../fal", "secret.txt", &[]),
        ("fal", "secret.txt", &["--ttl", "25h"]),
        ("fal", "empty.secret", &[]),
    ] {
        let result = mint(provider, file, ttl);
        assert!(!result.status.success());
        assert!(!folder.exists());
    }
    assert!(mint("fal", "secret.txt", &[]).status.success());
    assert!(fs::read_dir(folder).unwrap().next().unwrap().is_ok());
}

#[test]
fn the_sdk_gate_has_no_provider_grant_path() {
    // The host verdict and JS wrapper replaced the SDK gate copies. A
    // grant belongs to the CLI and cannot authorize an SDK request.
    let mentions_grant = |text: &str| text.to_ascii_lowercase().contains("grant");
    assert!(mentions_grant(include_str!("../src/grants.rs")));
    for file in [
        "../../apicity-core/src/paygate/host.rs",
        "../../apicity-cost/src/paid_endpoints.rs",
        "../../../bindings/js/runtime/paygate.js",
        "../../../bindings/js/kie/index.js",
        "../../../bindings/js/xai/index.js",
    ] {
        let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("tests")
            .join(file);
        assert!(
            !mentions_grant(&fs::read_to_string(path).unwrap()),
            "{file}"
        );
    }
}

/// The line `apicity` prints with a refusal, where it offers a grant. Its own
/// tests hold it to these words and read the file that this leaves.
#[test]
fn the_printed_command_makes_a_grant_that_opens_the_gate() {
    let home = Home::new("printed");
    let line = "grant mint --secret-file secret.txt --provider openai --grant-dir grants";
    let minted = home.run(&line.split(' ').collect::<Vec<_>>());
    assert!(minted.status.success());
    let token = fs::read_to_string(home.0.join("grants/openai.grant")).unwrap();
    let token = token.trim();
    let said = [minted.stdout, minted.stderr].concat();
    assert!(!String::from_utf8_lossy(&said).contains(token));
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH);
    let now = now.unwrap().as_secs() as f64;
    let secret = "test-shared-hmac-secret-value";
    let grant = verify_grant(token, secret, "openai", now).unwrap();
    assert!(grant.exp > now);
    assert_eq!(
        verify_grant(token, secret, "kie", now).unwrap_err().code,
        "grant-mismatched-provider"
    );
}
