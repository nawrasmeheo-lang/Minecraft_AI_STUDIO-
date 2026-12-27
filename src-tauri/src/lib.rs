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
struct Settings { blender_path: String }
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
     names.push(name.to_string_lossy().into_owned());
    }
   }
  }
 }
 if done { scans.remove(&scan_id); }
 Ok(Page { scan_id, names, done })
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
fn story_path(app: &AppHandle) -> Result<PathBuf,String> { Ok(app.path().app_data_dir().map_err(err)?.join("story-autosave.json")) }
#[tauri::command]
fn save_story(app: AppHandle, plan: serde_json::Value) -> Result<(),String> {
 let data=serde_json::to_vec(&plan).map_err(err)?;
 if data.len()>8*1024*1024 {return Err("Story too large".into());}
 let path=story_path(&app)?;let parent=path.parent().ok_or("Invalid path")?;fs::create_dir_all(parent).map_err(err)?;
 let tmp=parent.join("story-autosave.new");let backup=parent.join("story-autosave.bak");
 fs::write(&tmp,data).map_err(err)?;
 if backup.exists(){fs::remove_file(&backup).map_err(err)?;}
 if path.exists(){fs::rename(&path,&backup).map_err(err)?;}
 if let Err(e)=fs::rename(&tmp,&path){if backup.exists(){let _=fs::rename(&backup,&path);}return Err(err(e));}
 Ok(())
}
#[tauri::command]
fn load_story(app: AppHandle) -> Result<Option<serde_json::Value>,String> {
 let path=story_path(&app)?;let backup=path.with_file_name("story-autosave.bak");
 for candidate in [path,backup] {if candidate.is_file(){let bytes=fs::read(candidate).map_err(err)?;if bytes.len()<=8*1024*1024 {if let Ok(value)=serde_json::from_slice(&bytes){return Ok(Some(value));}}}}
 Ok(None)
}
#[cfg(windows)]
fn key_entry(slot: u8) -> Result<keyring::Entry,String> { if !(1..=4).contains(&slot) { return Err("Invalid key slot".into()); } let name=if slot==1 {"api-key".to_string()} else {format!("api-key-{slot}")}; keyring::Entry::new("MinecraftAIStudio", &name).map_err(err) }
#[tauri::command]
fn save_api_key(api_key: String, slot: Option<u8>) -> Result<(),String> {
 #[cfg(windows)] {
  if api_key.is_empty() {
   match key_entry(slot.unwrap_or(1))?.delete_credential() { Ok(()) | Err(keyring::Error::NoEntry) => Ok(()), Err(e) => Err(err(e)) }
  } else { key_entry(slot.unwrap_or(1))?.set_password(&api_key).map_err(err) }
 }
 #[cfg(not(windows))] { let _ = api_key; Err("Secure API storage is only configured on Windows".into()) }
}
#[tauri::command]
fn load_api_key(slot: Option<u8>) -> Result<Option<String>,String> {
 #[cfg(windows)] {
  match key_entry(slot.unwrap_or(1))?.get_password() { Ok(v) => Ok(Some(v)), Err(keyring::Error::NoEntry) => Ok(None), Err(e) => Err(err(e)) }
 }
 #[cfg(not(windows))] { Err("Secure API storage is only configured on Windows".into()) }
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
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
 tauri::Builder::default().manage(Runtime::default())
 .invoke_handler(tauri::generate_handler![start_scan,scan_page,close_scan,save_settings,load_settings,save_story,load_story,save_api_key,load_api_key,render_blend,render_status,cancel_render])
 .run(tauri::generate_context!()).expect("Tauri startup failed");
}
