//! Optional desktop speech module. Only the explicitly configured speech API is contacted.
use reqwest::{Client, Method, Response, Url};
use serde_json::{json, Value};
use std::time::Duration;

const MAX_CATALOG: usize = 2 * 1024 * 1024;
const MAX_AUDIO: usize = 24 * 1024 * 1024;

fn endpoint(base: &str, suffix: &str) -> Result<Url, String> {
    let url = Url::parse(base.trim()).map_err(|_| "Invalid speech API URL.".to_string())?;
    if !matches!(url.scheme(), "http" | "https") || url.host_str().is_none()
        || !url.username().is_empty() || url.password().is_some() || url.query().is_some() || url.fragment().is_some()
    {
        return Err("Use an HTTP(S) speech API URL without credentials, query or fragment.".into());
    }
    if suffix.is_empty() { return Ok(url); }
    Url::parse(&format!("{}/{}", url.as_str().trim_end_matches('/'), suffix))
        .map_err(|_| "Invalid speech API endpoint.".into())
}

enum Body { Json(Value), Form(String) }

// Url's form serializer encodes UTF-8 and reserved characters exactly as required
// by application/x-www-form-urlencoded, without another Cargo dependency.
fn speech_form(text: &str, voice: &str) -> String {
    let mut url = Url::parse("http://localhost/").expect("constant URL");
    url.query_pairs_mut().append_pair("text", text).append_pair("voice", voice).append_pair("format", "wav");
    url.query().unwrap_or_default().to_owned()
}

async fn request(url: Url, key: &str, body: Option<Body>, label: &str) -> Result<Response, String> {
    let client = Client::builder().tls_backend_native().redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(if body.is_some() { 180 } else { 20 }))
        .build().map_err(|_| "Could not initialize the speech HTTP client.".to_string())?;
    let form = matches!(&body, Some(Body::Form(_)));
    let mut req = client.request(if body.is_some() { Method::POST } else { Method::GET }, url);
    if !key.trim().is_empty() {
        req = if form { req.header(reqwest::header::AUTHORIZATION, format!("Api-Key {}", key.trim())) } else { req.bearer_auth(key.trim()) };
    }
    if let Some(value) = body {
        req = match value {
            Body::Json(value) => req.json(&value),
            Body::Form(value) => req.header(reqwest::header::CONTENT_TYPE, "application/x-www-form-urlencoded").body(value),
        };
    }
    let response = req.send().await.map_err(|err| if err.is_timeout() { "Speech API request timed out." } else { "Could not reach the speech API. Check URL, TLS and credentials." }.to_string())?;
    if !response.status().is_success() {
        // Avoid surfacing arbitrary remote payloads, which can echo secrets or text.
        return Err(format!("Speech API {label}: HTTP {}.", response.status().as_u16()));
    }
    Ok(response)
}

async fn bounded_body(mut response: Response, max: usize) -> Result<Vec<u8>, String> {
    if response.content_length().is_some_and(|n| n > max as u64) { return Err("Speech API response is too large.".into()); }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| "Speech API response was interrupted.".to_string())? {
        if chunk.len() > max.saturating_sub(bytes.len()) { return Err("Speech API response is too large.".into()); }
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}

fn catalog_endpoint(base: &str, kind: &str, model: &str) -> Result<Url, String> {
    match kind {
        "models" => endpoint(base, "models"),
        "voices" if !model.trim().is_empty() => {
            let mut url = endpoint(base, "audio/voices")?;
            // Optional provider convention, not a standardized OpenAI route.
            url.query_pairs_mut().append_pair("model", model.trim());
            Ok(url)
        }
        "voices" => Err("Select a speech model before loading voices.".into()),
        _ => Err("Unknown speech catalog.".into()),
    }
}

#[tauri::command]
pub async fn tts_catalog(base_url: String, api_key: String, kind: String, model: String) -> Result<Value, String> {
    let url = catalog_endpoint(&base_url, &kind, &model)?;
    let response = request(url, &api_key, None, &kind).await?;
    let bytes = bounded_body(response, MAX_CATALOG).await?;
    serde_json::from_slice(&bytes).map_err(|_| "Speech catalog is not valid JSON.".into())
}

#[tauri::command]
pub async fn tts_speech(base_url: String, api_key: String, api_format: String, model: String, voice: String, input: String) -> Result<tauri::ipc::Response, String> {
    if input.trim().is_empty() || input.chars().count() > 3000 || voice.trim().is_empty() {
        return Err("Speech requires a voice and 1–3000 characters of text.".into());
    }
    let (url, body) = match api_format.as_str() {
        "form" => (endpoint(&base_url, "")?, Body::Form(speech_form(&input, &voice))),
        "openai" if !model.trim().is_empty() => (endpoint(&base_url, "audio/speech")?, Body::Json(json!({ "model": model, "voice": voice, "input": input, "response_format": "mp3", "speed": 1.0 }))),
        "openai" => return Err("Select a speech model.".into()),
        _ => return Err("Unknown speech API format.".into()),
    };
    let response = request(url, &api_key, Some(body), "speech").await?;
    let content_type = response.headers().get(reqwest::header::CONTENT_TYPE).and_then(|v| v.to_str().ok()).unwrap_or("");
    if content_type.contains("json") || content_type.starts_with("text/") { return Err("Speech API returned text instead of audio.".into()); }
    let bytes = bounded_body(response, MAX_AUDIO).await?;
    if bytes.is_empty() { return Err("Speech API returned empty audio.".into()); }
    Ok(tauri::ipc::Response::new(bytes))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_configured_http_url_is_used() {
        assert_eq!(endpoint("http://127.0.0.1:8880/v1/", "audio/speech").unwrap().as_str(), "http://127.0.0.1:8880/v1/audio/speech");
        assert_eq!(endpoint("https://example.com/api/tts/v1", "").unwrap().as_str(), "https://example.com/api/tts/v1");
        for bad in ["file:///secret", "https://u:p@example.com/v1", "https://example.com/v1?token=x", "https://example.com/#x", "invalid"] { assert!(endpoint(bad, "models").is_err()); }
    }
    #[test]
    fn form_encodes_unicode_and_reserved_characters() {
        assert_eq!(speech_form("Привет, мир! & +", "liza-higgs"), "text=%D0%9F%D1%80%D0%B8%D0%B2%D0%B5%D1%82%2C+%D0%BC%D0%B8%D1%80%21+%26+%2B&voice=liza-higgs&format=wav");
    }
    #[test]
    fn voice_catalog_uses_selected_model() {
        assert_eq!(catalog_endpoint("https://example.com/v1", "models", "").unwrap().as_str(), "https://example.com/v1/models");
        assert_eq!(catalog_endpoint("https://example.com/v1", "voices", "tts/a & b").unwrap().as_str(), "https://example.com/v1/audio/voices?model=tts%2Fa+%26+b");
        assert!(catalog_endpoint("https://example.com/v1", "voices", "").is_err());
    }
}
