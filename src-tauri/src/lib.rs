use serde::{Deserialize, Serialize};
use std::{collections::HashMap, fs::{self, ReadDir}, io::Read, path::{Path, PathBuf}, process::{Child, Command, Stdio}, sync::{Mutex, atomic::{AtomicU64, Ordering}}};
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

#[tauri::command]
fn run_python_plugin(app: AppHandle, plugin_id: String, entry: String, input: serde_json::Value) -> Result<serde_json::Value,String> {
 if plugin_id.is_empty() || plugin_id.len()>64 || !plugin_id.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b==b'_' || b==b'-') || !plugin_id.as_bytes()[0].is_ascii_lowercase() { return Err("Invalid add-on identifier".into()); }
 let relative=Path::new(&entry);
 if relative.is_absolute() || relative.extension().and_then(|s|s.to_str())!=Some("py") || relative.components().any(|part| !matches!(part,std::path::Component::Normal(_))) { return Err("Python entry must be a relative .py file inside its add-on folder".into()); }
 let input_json=serde_json::to_string(&input).map_err(err)?;
 if input_json.len()>32*1024 { return Err("Python input exceeds 32 KB".into()); }
 let addons=app.path().app_data_dir().map_err(err)?.join("addons");
 let canonical_addons=fs::canonicalize(&addons).map_err(err)?;
 let root=canonical_addons.join(&plugin_id);
 let canonical_root=fs::canonicalize(&root).map_err(err)?;
 if !canonical_root.starts_with(&canonical_addons) { return Err("Add-on directory escapes the managed package store".into()); }
 let manifest_path=canonical_root.join("manifest.json");
 let manifest_bytes=fs::read(&manifest_path).map_err(err)?;
 if manifest_bytes.len()>64*1024 { return Err("Add-on manifest exceeds 64 KB".into()); }
 let manifest:serde_json::Value=serde_json::from_slice(&manifest_bytes).map_err(err)?;
 if manifest.get("id").and_then(|v|v.as_str())!=Some(plugin_id.as_str()) { return Err("Add-on manifest ID does not match its package folder".into()); }
 let allowed=manifest.get("capabilities").and_then(|v|v.as_array()).map(|caps|caps.iter().any(|cap|cap.as_str()==Some("python.run"))).unwrap_or(false);
 if !allowed { return Err("Add-on manifest does not declare python.run".into()); }
 let script=fs::canonicalize(canonical_root.join(relative)).map_err(err)?;
 if !script.starts_with(&canonical_root) || !script.is_file() { return Err("Python entry escapes its add-on folder".into()); }
 let metadata=fs::metadata(&script).map_err(err)?;
 if metadata.len()>2*1024*1024 { return Err("Python entry exceeds 2 MB".into()); }
 let interpreter=std::env::var("MCAI_PYTHON").unwrap_or_else(|_| if cfg!(windows) {"python".into()} else {"python3".into()});
 let mut child=Command::new(&interpreter).arg("-I").arg(&script).arg(&input_json).current_dir(&canonical_root).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().map_err(|e|format!("Unable to start Python interpreter ({interpreter}): {e}"))?;
 let stdout=child.stdout.take().ok_or("Unable to capture Python output")?;
 let stderr=child.stderr.take().ok_or("Unable to capture Python errors")?;
 let out_reader=std::thread::spawn(move||{let mut bytes=Vec::new();let _=stdout.take(2*1024*1024+1).read_to_end(&mut bytes);bytes});
 let err_reader=std::thread::spawn(move||{let mut bytes=Vec::new();let _=stderr.take(4097).read_to_end(&mut bytes);bytes});
 let deadline=std::time::Instant::now()+std::time::Duration::from_secs(30);
 let status=loop {
  match child.try_wait().map_err(err)? {
   Some(status)=>break status,
   None if std::time::Instant::now()>=deadline=>{let _=child.kill();let _=child.wait();let _=out_reader.join();let _=err_reader.join();return Err("Python add-on timed out after 30 seconds".into());},
   None=>std::thread::sleep(std::time::Duration::from_millis(20))
  }
 };
 let stdout=out_reader.join().map_err(|_|"Python output reader failed")?;
 let stderr=err_reader.join().map_err(|_|"Python error reader failed")?;
 if !status.success() { return Err(format!("Python add-on failed ({status}): {}",String::from_utf8_lossy(&stderr).chars().take(4000).collect::<String>())); }
 if stdout.len()>2*1024*1024 { return Err("Python output exceeds 2 MB".into()); }
 serde_json::from_slice(&stdout).map_err(|e|format!("Python add-on must print one JSON result: {e}"))
}

#[tauri::command]
fn install_python_addon(app: AppHandle, plugin_id: String, files: HashMap<String, serde_json::Value>) -> Result<(),String> {
 if plugin_id.is_empty() || plugin_id.len()>64 || !plugin_id.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b==b'_' || b==b'-') || !plugin_id.as_bytes()[0].is_ascii_lowercase() { return Err("Invalid add-on identifier".into()); }
 if files.is_empty() || files.len()>64 { return Err("Add-on must contain 1–64 files".into()); }
 let mut total=0usize;
 for (name,value) in &files {
  let relative=Path::new(name);
  if relative.is_absolute() || relative.components().any(|part| !matches!(part,std::path::Component::Normal(_))) { return Err(format!("Unsafe add-on path: {name}")); }
  let size=if let Some(text)=value.as_str(){text.len()}else if let Some(bytes)=value.as_array(){bytes.len()}else{return Err(format!("Invalid add-on file payload: {name}"));};
  if size>2*1024*1024 { return Err(format!("Add-on file exceeds 2 MB: {name}")); }
  total=total.checked_add(size).ok_or("Add-on size overflow")?;
  if total>8*1024*1024 { return Err("Add-on package exceeds 8 MB".into()); }
 }
 let addons=app.path().app_data_dir().map_err(err)?.join("addons");
 fs::create_dir_all(&addons).map_err(err)?;
 let canonical_addons=fs::canonicalize(&addons).map_err(err)?;
 let target=canonical_addons.join(&plugin_id);
 if target.exists() { return Err("Add-on is already installed".into()); }
 fs::create_dir(&target).map_err(err)?;
 let result=(|| -> Result<(),String> {
  for (name,value) in files {
   let relative=Path::new(&name);
   let path=target.join(relative);
   let parent=path.parent().ok_or("Invalid add-on path")?;
   fs::create_dir_all(parent).map_err(err)?;
   let bytes=if let Some(text)=value.as_str(){text.as_bytes().to_vec()}else{
    value.as_array().ok_or("Invalid add-on file payload")?.iter().map(|item|item.as_u64().filter(|n|*n<=255).map(|n|n as u8).ok_or("Invalid byte in add-on file")).collect::<Result<Vec<_>,_>>()?
   };
   fs::write(path,bytes).map_err(err)?;
  }
  if !target.join("manifest.json").is_file() { return Err("Add-on package is missing manifest.json".into()); }
  Ok(())
 })();
 if result.is_err(){let _=fs::remove_dir_all(&target);}
 result
}

#[tauri::command]
fn list_python_addons(app: AppHandle) -> Result<Vec<serde_json::Value>,String> {
 let addons=app.path().app_data_dir().map_err(err)?.join("addons");
 if !addons.exists(){return Ok(Vec::new());}
 let canonical_addons=fs::canonicalize(&addons).map_err(err)?;
 let mut manifests=Vec::new();
 for entry in fs::read_dir(&canonical_addons).map_err(err)? {
  let entry=entry.map_err(err)?;
  if !entry.file_type().map_err(err)?.is_dir(){continue;}
  let folder=fs::canonicalize(entry.path()).map_err(err)?;
  if !folder.starts_with(&canonical_addons){continue;}
  let path=folder.join("manifest.json");
  if !path.is_file(){continue;}
  let bytes=fs::read(path).map_err(err)?;
  if bytes.len()>64*1024{continue;}
  if let Ok(value)=serde_json::from_slice::<serde_json::Value>(&bytes) {
   if value.get("id").and_then(|id|id.as_str())==entry.file_name().to_str(){manifests.push(value);}
  }
 }
 Ok(manifests)
}

#[tauri::command]
fn remove_python_addon(app: AppHandle, plugin_id: String) -> Result<(),String> {
 if plugin_id.is_empty() || plugin_id.len()>64 || !plugin_id.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b==b'_' || b==b'-') || !plugin_id.as_bytes()[0].is_ascii_lowercase() { return Err("Invalid add-on identifier".into()); }
 let addons=app.path().app_data_dir().map_err(err)?.join("addons");
 if !addons.exists(){return Ok(());}
 let canonical_addons=fs::canonicalize(&addons).map_err(err)?;
 let target=canonical_addons.join(plugin_id);
 if target.exists(){let canonical=fs::canonicalize(&target).map_err(err)?;if !canonical.starts_with(&canonical_addons)||canonical==canonical_addons{return Err("Invalid add-on directory".into());}fs::remove_dir_all(canonical).map_err(err)?;}
 Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
 tauri::Builder::default().manage(Runtime::default())
 .invoke_handler(tauri::generate_handler![start_scan,scan_page,close_scan,save_settings,load_settings,save_story,load_story,save_api_key,load_api_key,render_blend,render_status,cancel_render,run_python_plugin,install_python_addon,remove_python_addon,list_python_addons])
 .run(tauri::generate_context!()).expect("Tauri startup failed");
}
