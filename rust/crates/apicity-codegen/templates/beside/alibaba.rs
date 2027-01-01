
/// What the bucket asks for, and the field of the policy it comes from.
const POLICY_FIELDS: [(&str, &str); 5] = [
    ("OSSAccessKeyId", "oss_access_key_id"),
    ("policy", "policy"),
    ("Signature", "signature"),
    ("x-oss-object-acl", "x_oss_object_acl"),
    ("x-oss-forbid-overwrite", "x_oss_forbid_overwrite"),
];

impl Alibaba {
    /// Store a file in the bucket DashScope has for `model`; gives the
    /// `oss://` address that its other endpoints read.
    pub fn upload_file(&self, model: &str, file: &File) -> Result<String> {
        let asked = serde_json::json!({"action": "getPolicy", "model": model});
        let policy = self.get().api().v1().uploads(asked)?;
        let field = |name: &str| client::text_at(&policy, &format!("/data/{name}"));
        let filename = file.filename.as_deref().unwrap_or("file");
        let key = format!("{}/{filename}", field("upload_dir")?.trim_matches('/'));
        let mut fields = vec![("key", key.clone())];
        for (name, from) in POLICY_FIELDS {
            fields.push((name, field(from)?));
        }
        fields.push(("Content-Type", file.media_type().to_string()));
        fields.push(("success_action_status", "200".to_string()));
        let host = field("upload_host")?;
        let address = if host.starts_with("http") { host } else { format!("https://{host}") };
        let answer = self.client.send("POST", address, client::form(fields, file))?;
        if client::is_ok(&answer) {
            return Ok(format!("oss://{key}"));
        }
        let text = String::from_utf8_lossy(&answer.body).into_owned();
        let message = format!("OSS PostObject failed: {} {text}", client::status_line(&answer));
        Err(Error::api("AlibabaError", message, answer.status).with_body(Value::from(text)))
    }
}
