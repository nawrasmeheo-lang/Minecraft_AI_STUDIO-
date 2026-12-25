#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use serde::{Deserialize, Serialize};
use std::{fs, path::{Path, PathBuf}, process::{Command, Stdio}};
use tauri::{AppHandle, Manager};
#[derive(Serialize)]
struct Page { names: Vec<String>, next_offset: Option<usize> }
#[derive(Serialize, Deserialize, Default)]
struct Settings { blender_path: String, api_key: String }
fn error(e: impl std::fmt::Display) -> String { e.to_string() }
fn settings_path(app: &AppHandle) -> Result<PathBuf,String> { Ok(app.path().app_data_dir().map_err(error)?.join("settings.json")) }
#[tauri::command]
fn scan_models(folder: String, offset: usize, limit: usize) -> Result<Page,String> {
 let mut names = Vec::new();
 let limit = limit.clamp(1,100);
 for entry in fs::read_dir(folder).map_err(error)?.filter_map(Result::ok) {
  if !entry.file_type().map_err(error)?.is_file() { continue; }
  let name = entry.file_name();
  let path = Path::new(&name);
  let ext = path.extension().and_then(|s| s.to_str()).unwrap_or("");
  if ext.eq_ignore_ascii_case("blend") || ext.eq_ignore_ascii_case("mimodel") {
   if names.len() == offset.saturating_add(limit).saturating_add(1) { break; }
   names.push(name.to_string_lossy().into_owned());
  }
 }
 let next_offset = if names.len() > offset.saturating_add(limit) { Some(offset.saturating_add(limit)) } else { None };
 Ok(Page { names: names.into_iter().skip(offset).take(limit).collect(), next_offset })
}
#[tauri::command]
fn save_settings(app: AppHandle, settings: Settings) -> Result<(),String> {
 let path = settings_path(&app)?;
 fs::create_dir_all(path.parent().ok_or("Invalid settings path")?).map_err(error)?;
 let temp = path.with_extension("tmp");
 fs::write(&temp, serde_json::to_vec(&settings).map_err(error)?).map_err(error)?;
 if path.exists() { fs::remove_file(&path).map_err(error)?; }
 fs::rename(temp,path).map_err(error)
}
#[tauri::command]
fn load_settings(app: AppHandle) -> Result<Settings,String> {
 let path = settings_path(&app)?;
 if !path.exists() { return Ok(Settings::default()); }
 serde_json::from_slice(&fs::read(path).map_err(error)?).map_err(error)
}
#[tauri::command]
fn render_blend(blender_path: String, blend_path: String, output_path: String) -> Result<u32,String> {
 let exe = Path::new(&blender_path);
 if !exe.is_file() || !blend_path.to_lowercase().ends_with(".blend") || !Path::new(&blend_path).is_file() { return Err("Invalid Blender or blend file".into()); }
 let mut command = Command::new(exe);
 command.arg("--background").arg(blend_path).arg("--render-output").arg(output_path).arg("--render-anim").stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
 #[cfg(windows)] { use std::os::windows::process::CommandExt; command.creation_flags(0x08000000); }
 Ok(command.spawn().map_err(error)?.id())
}
fn main() { tauri::Builder::default().invoke_handler(tauri::generate_handler![scan_models,save_settings,load_settings,render_blend]).run(tauri::generate_context!()).expect("Tauri startup failed"); }
