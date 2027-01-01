
impl Fal {
    /// Store a file on fal's CDN; gives its URL, which its models can read.
    /// `options` may hold `storage_type` and `lifecycle`.
    pub fn upload_file(&self, file: &File, options: impl Into<Option<Value>>) -> Result<String> {
        let mut asked = client::fields(options.into())?;
        client::put(&mut asked, "file_name", file.filename.clone().map(Value::from));
        client::put(&mut asked, "content_type", Some(Value::from(file.media_type())));
        let place = self.storage().upload().initiate(Value::Object(asked))?;
        let address = client::text_at(&place, "/upload_url")?;
        let answer = self.client.send("PUT", address, Body::Bytes(file.to_blob()))?;
        if client::is_ok(&answer) {
            return client::text_at(&place, "/file_url");
        }
        let message = format!("Fal storage PUT failed: {}", client::status_line(&answer));
        Err(Error::api("FalError", message, answer.status))
    }
}
