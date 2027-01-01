
/// A host that [`FreeMediaUpload::upload_to_any_host`] can store a file at.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Host {
    Litterbox,
    Uguu,
    Tflink,
}

impl Host {
    fn name(self) -> &'static str {
        match self {
            Host::Litterbox => "litterbox",
            Host::Uguu => "uguu",
            Host::Tflink => "tflink",
        }
    }
}

impl FreeMediaUpload {
    /// Store a file at one of `hosts`, whichever takes it; gives its URL.
    /// `time` is how long Litterbox keeps it, `1h` unless told otherwise.
    pub fn upload_to_any_host(&self, file: &File, hosts: &[Host], time: Option<&str>) -> Result<String> {
        let mut hosts = hosts.to_vec();
        for at in (1..hosts.len()).rev() {
            hosts.swap(at, client::place_in(at + 1));
        }
        let mut failures = Vec::new();
        for host in &hosts {
            match self.upload_to(*host, file, time) {
                Ok(url) => return Ok(url),
                Err(error) => failures.push(format!("{}: {error}", host.name())),
            }
        }
        if hosts.is_empty() {
            let message = "uploadToAnyHost requires at least one host";
            return Err(Error::api("FreeMediaUploadError", message, 400));
        }
        let message = format!("All upload hosts failed — {}", failures.join(" | "));
        let body = serde_json::json!({ "failures": failures });
        Err(Error::api("FreeMediaUploadError", message, 500).with_body(body))
    }

    fn upload_to(&self, host: Host, file: &File, time: Option<&str>) -> Result<String> {
        let mut asked = serde_json::json!({"file": file.to_value(), "filename": file.filename});
        match host {
            Host::Litterbox => {
                asked["time"] = Value::from(time.unwrap_or("1h"));
                self.litterbox().upload(asked)
            }
            Host::Uguu => {
                let answer = self.uguu().upload(asked)?;
                let url = client::text_at(&answer, "/files/0/url");
                url.map_err(|_| Error::js("Error", "uguu upload returned no URL"))
            }
            Host::Tflink => client::text_at(&self.tflink().upload(asked)?, "/downloadLink"),
        }
    }
}
