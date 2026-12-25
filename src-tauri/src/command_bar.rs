// VEYL Command Bar. Only resolve selections from Windows' own menus or a fixed action list.
// No shell command interpolation, persistent file index, online suggestions or query log.
use serde::Serialize;
use std::os::windows::fs::MetadataExt;
use std::sync::atomic::{AtomicBool, Ordering};
use std::{
    collections::hash_map::DefaultHasher,
    hash::{Hash, Hasher},
    path::{Path, PathBuf},
};
use windows::{
    core::{w, PCWSTR},
    Win32::{
        Foundation::{BOOL, HWND, LPARAM},
        System::Com::{CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED},
        UI::{Shell::ShellExecuteW, WindowsAndMessaging::*},
    },
};

pub static HOTKEY: AtomicBool = AtomicBool::new(false);
#[tauri::command]
pub fn command_hotkey_ready() -> bool {
    HOTKEY.load(Ordering::Relaxed)
}

#[derive(Serialize)]
pub struct Choice {
    id: String,
    name: String,
    detail: String,
}
fn token(key: impl Hash) -> String {
    let mut h = DefaultHasher::new();
    key.hash(&mut h);
    format!("{:016x}", h.finish())
}
fn exec(target: &std::ffi::OsStr) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;
    let wide: Vec<u16> = target.encode_wide().chain(Some(0)).collect();
    unsafe {
        let com = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let result = ShellExecuteW(
            None,
            w!("open"),
            PCWSTR(wide.as_ptr()),
            None,
            None,
            SW_SHOWNORMAL,
        );
        if com.is_ok() {
            CoUninitialize();
        }
        if (result.0 as isize) > 32 {
            Ok(())
        } else {
            Err("Windows could not open this item. Check its default app or shortcut.".into())
        }
    }
}

fn roots(apps: bool) -> Vec<(PathBuf, &'static str)> {
    if apps {
        [
            dirs::data_dir(),
            std::env::var_os("ProgramData").map(PathBuf::from),
        ]
        .into_iter()
        .flatten()
        .map(|p| {
            (
                p.join(r"Microsoft\Windows\Start Menu\Programs"),
                "Start menu",
            )
        })
        .collect()
    } else {
        [
            (dirs::download_dir(), "Downloads"),
            (dirs::desktop_dir(), "Desktop"),
            (dirs::document_dir(), "Documents"),
            (dirs::picture_dir(), "Pictures"),
        ]
        .into_iter()
        .filter_map(|(p, label)| p.map(|p| (p, label)))
        .collect()
    }
}
fn is_document(ext: &str) -> bool {
    matches!(
        ext,
        "pdf"
            | "txt"
            | "md"
            | "csv"
            | "docx"
            | "xlsx"
            | "pptx"
            | "odt"
            | "rtf"
            | "jpg"
            | "jpeg"
            | "png"
            | "webp"
            | "bmp"
            | "gif"
            | "heic"
            | "mp3"
            | "wav"
            | "flac"
            | "m4a"
            | "mp4"
            | "mov"
            | "mkv"
            | "webm"
            | "avi"
    )
}
fn scan(apps: bool, query: &str, want: Option<&str>) -> (Vec<Choice>, Option<PathBuf>) {
    let needle = query.trim().to_lowercase();
    let mut list = vec![];
    for (root, label) in roots(apps) {
        let mut budget = if apps { 4000 } else { 1800 };
        let mut stack = vec![(root, 0)];
        while let Some((folder, depth)) = stack.pop() {
            if budget == 0 {
                break;
            }
            let Ok(entries) = std::fs::read_dir(folder) else {
                continue;
            };
            for entry in entries.flatten().take(budget) {
                budget -= 1;
                let Ok(meta) = entry.metadata() else { continue };
                let path = entry.path();
                // Do not descend into linked folders. Cloud placeholders can be listed.
                if meta.is_dir() {
                    if apps && depth < 6 && meta.file_attributes() & 0x400 == 0 {
                        stack.push((path, depth + 1));
                    }
                    continue;
                }
                if !meta.is_file()
                    || meta.file_attributes() & 6 != 0
                    || entry.file_type().map_or(true, |t| t.is_symlink())
                {
                    continue;
                }
                let ext = path
                    .extension()
                    .and_then(|s| s.to_str())
                    .unwrap_or("")
                    .to_ascii_lowercase();
                if if apps {
                    ext != "lnk"
                } else {
                    !is_document(&ext)
                } {
                    continue;
                }
                let name = if apps {
                    path.file_stem()
                } else {
                    path.file_name()
                }
                .unwrap_or_default()
                .to_string_lossy()
                .to_string();
                let lower = name.to_lowercase();
                if apps
                    && (lower.contains("uninstall")
                        || lower.contains("désinstaller")
                        || lower.contains("deinstall"))
                {
                    continue;
                }
                if !lower.contains(&needle) {
                    continue;
                }
                let id = token(&path);
                if let Some(chosen) = want {
                    if chosen == id {
                        return (vec![], Some(path));
                    }
                    continue;
                }
                let detail = if apps && depth > 0 {
                    path.parent()
                        .and_then(Path::file_name)
                        .unwrap_or_default()
                        .to_string_lossy()
                        .to_string()
                } else {
                    label.to_string()
                };
                list.push(Choice { id, name, detail });
            }
        }
    }
    list.sort_by_cached_key(|x| {
        let n = x.name.to_lowercase();
        (!n.starts_with(&needle), n)
    });
    // Keep distinct shortcut IDs. A same-name pair must go to the picker.
    if apps {
        list.dedup_by(|a, b| a.id == b.id)
    }
    list.truncate(if apps { 1500 } else { 24 });
    (list, None)
}

unsafe extern "system" fn visit(h: HWND, param: LPARAM) -> BOOL {
    let rows = &mut *(param.0 as *mut Vec<(Choice, HWND)>);
    if !IsWindowVisible(h).as_bool()
        || GetWindowLongW(h, GWL_EXSTYLE) as u32 & WS_EX_TOOLWINDOW.0 != 0
    {
        return BOOL(1);
    }
    let mut pid = 0;
    GetWindowThreadProcessId(h, Some(&mut pid));
    if pid == 0 || pid == std::process::id() {
        return BOOL(1);
    }
    let mut buf = [0u16; 384];
    let len = GetWindowTextW(h, &mut buf);
    if len <= 0 {
        return BOOL(1);
    }
    let name = String::from_utf16_lossy(&buf[..len as usize]);
    if name.trim().is_empty() || name == "Program Manager" {
        return BOOL(1);
    }
    let detail = if IsIconic(h).as_bool() {
        "Minimized"
    } else {
        "Open window"
    }
    .to_string();
    rows.push((
        Choice {
            id: token((pid, h.0 as usize)),
            name,
            detail,
        },
        h,
    ));
    BOOL(1)
}
fn windows_list() -> Result<Vec<(Choice, HWND)>, String> {
    let mut rows: Vec<(Choice, HWND)> = vec![];
    unsafe {
        EnumWindows(Some(visit), LPARAM(&mut rows as *mut _ as isize))
            .map_err(|e| e.to_string())?;
    }
    Ok(rows)
}
#[tauri::command]
pub async fn command_choices(kind: String, query: String) -> Result<Vec<Choice>, String> {
    if query.len() > 600 {
        return Err("Shorten the search.".into());
    }
    tokio::task::spawn_blocking(move || match kind.as_str() {
        "app" => Ok(scan(true, "", None).0),
        "file" if query.trim().chars().count() >= 2 => Ok(scan(false, &query, None).0),
        "window" => Ok(windows_list()?.into_iter().map(|(c, _)| c).collect()),
        _ => Err("Choose an app, window or document.".to_string()),
    })
    .await
    .map_err(|e| e.to_string())?
}
fn system_target(id: &str) -> Option<PathBuf> {
    let sys = || std::env::var_os("SystemRoot").map(|s| PathBuf::from(s).join("System32"));
    match id {
        "brave" => [std::env::var_os("ProgramFiles").map(PathBuf::from),
            dirs::data_local_dir(),std::env::var_os("ProgramFiles(x86)").map(PathBuf::from)]
            .into_iter().flatten().map(|p|p.join(r"BraveSoftware\Brave-Browser\Application\brave.exe"))
            .find(|p|p.is_file()),
        "downloads" => dirs::download_dir(),
        "desktop" => dirs::desktop_dir(),
        "documents" => dirs::document_dir(),
        "pictures" => dirs::picture_dir(),
        "videos" => dirs::video_dir(),
        "explorer" => Some("shell:MyComputerFolder".into()),
        "calc" => Some(sys()?.join("calc.exe")),
        "notepad" => Some(sys()?.join("notepad.exe")),
        "taskmgr" => Some(sys()?.join("Taskmgr.exe")),
        "snip" => Some("ms-screenclip:".into()),
        "bluetooth" | "display" | "sound" | "network-wifi" | "windowsupdate" | "appsfeatures"
        | "mousetouchpad" | "powersleep" | "privacy-microphone" | "printers" | "storagesense"
        | "personalization" | "defaultapps" => Some(format!("ms-settings:{id}").into()),
        _ => None,
    }
}
fn execute(kind: &str, id: &str, query: &str, reveal: bool) -> Result<(), String> {
    match kind {
        "app" | "file" => {
            let path = scan(kind == "app", "", Some(id))
                .1
                .ok_or("Item moved or no longer available. Search again.")?;
            if reveal {
                return crate::files::reveal_in_explorer(&path.to_string_lossy());
            }
            exec(path.as_os_str())
        }
        "window" => {
            let (_, h) = windows_list()?
                .into_iter()
                .find(|(c, _)| c.id == id)
                .ok_or("This window has closed.")?;
            unsafe {
                if IsIconic(h).as_bool() {
                    let _ = ShowWindowAsync(h, SW_RESTORE);
                }
                if !SetForegroundWindow(h).as_bool() {
                    return Err("Windows did not allow switching. Try Alt+Tab.".into());
                }
            }
            Ok(())
        }
        "system" => exec(system_target(id).ok_or("Unknown shortcut.")?.as_os_str()),
        "web" => {
            let endpoint = match id {
                "google" => "https://www.google.com/search?q=",
                "youtube" => "https://www.youtube.com/results?search_query=",
                _ => return Err("Unknown search provider.".into()),
            };
            if query.trim().is_empty() || query.len() > 900 {
                return Err("Enter a short search.".into());
            }
            exec(std::ffi::OsStr::new(&format!(
                "{}{}",
                endpoint,
                urlencoding::encode(query.trim())
            )))
        }
        _ => Err("Unknown action.".into()),
    }
}
#[tauri::command]
pub async fn command_run(
    kind: String,
    id: String,
    query: String,
    reveal: bool,
) -> Result<(), String> {
    tokio::task::spawn_blocking(move || execute(&kind, &id, &query, reveal))
        .await
        .map_err(|e| e.to_string())?
}
