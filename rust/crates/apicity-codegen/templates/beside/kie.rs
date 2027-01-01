
/// The id of the task that an answer of `createTask` tells of.
fn task_of(answer: &Value) -> Result<String> {
    if let Ok(task) = client::text_at(answer, "/data/taskId") {
        return Ok(task);
    }
    let why = answer.get("msg").and_then(Value::as_str).unwrap_or("no taskId in response");
    Err(client::lacking("KieError", format!("createTask failed: {why}"), answer.get("code")))
}

impl Kie {
    /// Ask for a picture, a clip or a sound; gives the id of the task.
    pub fn submit_media_job(&self, request: impl Into<Option<Value>>) -> Result<String> {
        task_of(&self.post().api().v1().jobs().create_task(request)?)
    }

    /// The same with the one-time password that approves the request, for a
    /// client whose pay gate is armed.
    pub fn submit_media_job_approved(&self, request: impl Into<Option<Value>>, otp: &str) -> Result<String> {
        task_of(&self.post().api().v1().jobs().create_task_approved(request, otp)?)
    }

    /// Store a file at KIE, in `folder` or in `uploads`; gives the URL to
    /// read it from.
    pub fn upload_file(&self, file: &File, folder: Option<&str>) -> Result<String> {
        let asked = serde_json::json!({
            "file": file.to_value(),
            "filename": file.filename,
            "uploadPath": folder.unwrap_or("uploads"),
        });
        let answer = self.post().api().file_stream_upload(asked)?;
        let message = "upload failed: no downloadUrl in response";
        let url = client::text_at(&answer, "/data/downloadUrl");
        url.map_err(|_| client::lacking("KieError", message, answer.get("code")))
    }
}
