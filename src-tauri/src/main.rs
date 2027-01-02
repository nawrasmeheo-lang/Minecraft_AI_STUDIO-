#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use serde::{Deserialize, Serialize};
use std::{collections::HashMap, fs::{self, ReadDir}, path::{Path, PathBuf}, process::{Child, Command, Stdio}, sync::{Mutex, atomic::{AtomicU64, Ordering}}};
use tauri::{AppHandle, Manager, State};

#[derive(Default)]
struct Runtime {
 scans: Mutex<HashMap<u64, ReadDir>>,
 jobs: Mutex<HashMap<u64, Child>>,
 ids: AtomicU64,
}
impl Runtime { fn id(&self) -> u64 { self.ids.fetch_add(1, Ordering::Relaxed) + 1 } }
fn err(e: impl std::fmt::Display) -> String { e.to_string() }
#[derive(Serialize)]
struct Page { scan_id: u64, names: Vec<String>, done: bool }
#[derive(Serialize, Deserialize, Default)]
struct Settings { blender_path: String, #[serde(default)] ai_endpoint: String, #[serde(default)] ai_model: String }
#[derive(Serialize)]
struct JobStatus { done: bool, success: Option<bool>, code: Option<i32> }

#[tauri::command]
fn start_scan(folder: String, state: State<Runtime>) -> Result<u64,String> {
 let dir = fs::read_dir(folder).map_err(err)?;
 let id = state.id();
 let mut scans = state.scans.lock().map_err(err)?;
 if scans.len() >= 8 { return Err("Close an existing scan first".into()); }
 scans.insert(id, dir);
 Ok(id)
}
#[tauri::command]
fn scan_page(scan_id: u64, limit: usize, state: State<Runtime>) -> Result<Page,String> {
 let mut scans = state.scans.lock().map_err(err)?;
 let scan = scans.get_mut(&scan_id).ok_or("Unknown scan")?;
 let mut names = Vec::new();
 let mut done = false;
 for _ in 0..limit.clamp(1,100) {
  match scan.next() {
   None => { done = true; break; }
   Some(entry) => {
    let entry = entry.map_err(err)?;
    if !entry.file_type().map_err(err)?.is_file() { continue; }
    let name = entry.file_name();
    let ext = Path::new(&name).extension().and_then(|s| s.to_str()).unwrap_or("");
    if ext.eq_ignore_ascii_case("blend") || ext.eq_ignore_ascii_case("mimodel") {
     names.push(entry.path().to_string_lossy().into_owned());
    }
   }
  }
 }
 if done { scans.remove(&scan_id); }
 Ok(Page { scan_id, names, done })
}
#[tauri::command]
fn read_model_file(path: String) -> Result<String,String> {
 let file = Path::new(&path);
 if !file.is_file() || !file.extension().and_then(|s|s.to_str()).is_some_and(|s|s.eq_ignore_ascii_case("mimodel")) {
  return Err("Select a valid .mimodel file".into());
 }
 let meta = fs::metadata(file).map_err(err)?;
 if meta.len() > 32 * 1024 * 1024 { return Err("Model file exceeds 32 MB".into()); }
 fs::read_to_string(file).map_err(err)
}
#[tauri::command]
fn close_scan(scan_id: u64, state: State<Runtime>) -> Result<(),String> {
 state.scans.lock().map_err(err)?.remove(&scan_id); Ok(())
}
fn settings_path(app: &AppHandle) -> Result<PathBuf,String> {
 Ok(app.path().app_data_dir().map_err(err)?.join("settings.json"))
}
#[tauri::command]
fn save_settings(app: AppHandle, settings: Settings) -> Result<(),String> {
 let path = settings_path(&app)?;
 let parent = path.parent().ok_or("Invalid settings path")?;
 fs::create_dir_all(parent).map_err(err)?;
 let temp = parent.join("settings.new");
 fs::write(&temp, serde_json::to_vec(&settings).map_err(err)?).map_err(err)?;
 if path.exists() { fs::remove_file(&path).map_err(err)?; }
 fs::rename(temp, path).map_err(err)
}
#[tauri::command]
fn load_settings(app: AppHandle) -> Result<Settings,String> {
 let path = settings_path(&app)?;
 if !path.exists() { return Ok(Settings::default()); }
 serde_json::from_slice(&fs::read(path).map_err(err)?).map_err(err)
}
#[cfg(any(windows, target_os = "macos", target_os = "linux"))]
fn key_entry() -> Result<keyring::Entry,String> { keyring::Entry::new("MinecraftAIStudio", "api-key").map_err(err) }
#[tauri::command]
fn save_api_key(api_key: String) -> Result<(),String> {
 #[cfg(any(windows, target_os = "macos", target_os = "linux"))] {
  if api_key.is_empty() {
   match key_entry()?.delete_credential() { Ok(()) | Err(keyring::Error::NoEntry) => Ok(()), Err(e) => Err(err(e)) }
  } else { key_entry()?.set_password(&api_key).map_err(err) }
 }
 #[cfg(not(any(windows, target_os = "macos", target_os = "linux")))] { let _ = api_key; Err("Secure API storage is unavailable on this platform".into()) }
}
#[tauri::command]
fn load_api_key() -> Result<Option<String>,String> {
 #[cfg(any(windows, target_os = "macos", target_os = "linux"))] {
  match key_entry()?.get_password() { Ok(v) => Ok(Some(v)), Err(keyring::Error::NoEntry) => Ok(None), Err(e) => Err(err(e)) }
 }
 #[cfg(not(any(windows, target_os = "macos", target_os = "linux")))] { Err("Secure API storage is unavailable on this platform".into()) }
}
#[tauri::command]
fn render_blend(blender_path: String, blend_path: String, output_path: String, state: State<Runtime>) -> Result<u64,String> {
 let exe = Path::new(&blender_path);
 let blend = Path::new(&blend_path);
 if !exe.is_file() || !blend.is_file() || !blend.extension().and_then(|s|s.to_str()).is_some_and(|s|s.eq_ignore_ascii_case("blend")) { return Err("Invalid Blender executable or blend file".into()); }
 if output_path.is_empty() { return Err("Output path is empty".into()); }
 let mut jobs = state.jobs.lock().map_err(err)?;
 if jobs.len() >= 2 { return Err("Render queue is full".into()); }
 let mut cmd = Command::new(exe);
 cmd.arg("--background").arg(blend).arg("--render-output").arg(output_path).arg("--render-anim").stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
 #[cfg(windows)] { use std::os::windows::process::CommandExt; cmd.creation_flags(0x08000000); }
 let child = cmd.spawn().map_err(err)?;
 let id = state.id(); jobs.insert(id, child); Ok(id)
}
#[tauri::command]
fn render_status(job_id: u64, state: State<Runtime>) -> Result<JobStatus,String> {
 let mut jobs = state.jobs.lock().map_err(err)?;
 let job = jobs.get_mut(&job_id).ok_or("Unknown job")?;
 match job.try_wait().map_err(err)? {
  None => Ok(JobStatus { done:false, success:None, code:None }),
  Some(status) => { jobs.remove(&job_id); Ok(JobStatus { done:true, success:Some(status.success()), code:status.code() }) }
 }
}
#[tauri::command]
fn cancel_render(job_id: u64, state: State<Runtime>) -> Result<(),String> {
 let mut jobs = state.jobs.lock().map_err(err)?;
 let mut child = jobs.remove(&job_id).ok_or("Unknown job")?;
 child.kill().map_err(err)?; child.wait().map_err(err)?; Ok(())
}
fn main() {
 tauri::Builder::default().manage(Runtime::default())
 .invoke_handler(tauri::generate_handler![start_scan,scan_page,read_model_file,close_scan,save_settings,load_settings,save_api_key,load_api_key,render_blend,render_status,cancel_render])
 .run(tauri::generate_context!()).expect("Tauri startup failed");
}
