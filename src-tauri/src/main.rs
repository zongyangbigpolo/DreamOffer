use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::env;
use std::io::Write;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use tauri::{AppHandle, Manager};

#[derive(Debug, Deserialize)]
struct DesktopRequest {
    command: String,
    payload: Value,
}

#[derive(Debug, Serialize, Deserialize)]
struct DesktopResponse {
    ok: bool,
    data: Option<Value>,
    error: Option<String>,
    logs: String,
}

fn python_candidates() -> Vec<String> {
    let mut candidates = Vec::new();
    if let Ok(value) = env::var("DREAMOFFER_PYTHON") {
        if !value.trim().is_empty() {
            candidates.push(value);
        }
    }
    if let Ok(value) = env::var("BOSS_DESKTOP_PYTHON") {
        if !value.trim().is_empty() {
            candidates.push(value);
        }
    }
    if cfg!(target_os = "windows") {
        candidates.push("python".to_string());
        candidates.push("py".to_string());
    } else {
        candidates.push("python3".to_string());
        candidates.push("python".to_string());
    }
    candidates
}

fn desktop_api_path(app: &AppHandle) -> Result<PathBuf, String> {
    if cfg!(debug_assertions) {
        let manifest_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        return Ok(manifest_dir
            .join("..")
            .join("scripts")
            .join("desktop_api.py"));
    }

    let resource_dir = app
        .path()
        .resource_dir()
        .map_err(|error| format!("Unable to resolve resource directory: {error}"))?;
    Ok(resource_dir.join("scripts").join("desktop_api.py"))
}

fn run_python(app: &AppHandle, request: DesktopRequest) -> Result<DesktopResponse, String> {
    let script_path = desktop_api_path(app)?;
    let payload = serde_json::to_string(&request.payload)
        .map_err(|error| format!("Unable to encode Python payload: {error}"))?;

    let mut last_error = String::new();
    for python in python_candidates() {
        let spawn_result = Command::new(&python)
            .arg(&script_path)
            .arg(&request.command)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn();

        let mut child = match spawn_result {
            Ok(child) => child,
            Err(error) => {
                last_error = format!("{python}: {error}");
                continue;
            }
        };

        if let Some(stdin) = child.stdin.as_mut() {
            stdin
                .write_all(payload.as_bytes())
                .map_err(|error| format!("Unable to write Python stdin: {error}"))?;
        }

        let output = child
            .wait_with_output()
            .map_err(|error| format!("Unable to read Python output: {error}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout);
        let stderr = String::from_utf8_lossy(&output.stderr);
        if stdout.trim().is_empty() {
            last_error = format!("{python} produced no JSON output. {stderr}");
            continue;
        }

        let mut response: DesktopResponse = serde_json::from_str(stdout.trim())
            .map_err(|error| format!("Invalid Python JSON output: {error}; stderr: {stderr}"))?;
        if !output.status.success() && response.error.is_none() {
            response.error = Some(format!("Python exited with status {}", output.status));
        }
        if !stderr.trim().is_empty() {
            response.logs = if response.logs.is_empty() {
                stderr.to_string()
            } else {
                format!("{}\n{}", response.logs, stderr)
            };
        }
        return Ok(response);
    }

    Err(format!(
        "Unable to start Python. Install Python 3.10+ or set DREAMOFFER_PYTHON. Last error: {last_error}"
    ))
}

#[tauri::command]
fn run_desktop_api(
    app: AppHandle,
    command: String,
    payload: Value,
) -> Result<DesktopResponse, String> {
    run_python(&app, DesktopRequest { command, payload })
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![run_desktop_api])
        .run(tauri::generate_context!())
        .expect("error while running DreamOffer");
}
