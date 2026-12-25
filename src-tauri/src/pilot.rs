//! VEYL 5.0 Complete Pilot Engine — Native PC Control, Multi-Tab Browser Engine,
//! Drives & Advanced File Intelligence, ZIP/Rename/Move/Copy/Organize, Mouse Scroll/Click,
//! System Power & Scheduling, Workspaces, 3-Mode Screenshot + Windows WinRT OCR,
//! Deterministic EMI Math, WhatsApp Quick Reply, and Local Browser Companion Bridge.

use crate::config::WorkspaceItem;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, RwLock};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

static BROWSER_CACHE: Mutex<Option<HashMap<String, PathBuf>>> = Mutex::new(None);

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserInfo {
    pub id: String,
    pub name: String,
    pub path: String,
    pub detected: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DriveInfo {
    pub letter: String,
    pub path: String,
    pub kind: String,
    pub free_gb: f64,
    pub total_gb: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileSearchHit {
    pub name: String,
    pub path: String,
    pub ext: String,
    pub size_kb: u64,
    pub modified_iso: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScreenshotResult {
    pub path: String,
    pub width: u32,
    pub height: u32,
    pub mode: String,
    pub copied_to_clipboard: bool,
    pub ocr_text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EmiResult {
    pub principal: f64,
    pub monthly_emi: f64,
    pub total_interest: f64,
    pub total_payable: f64,
    pub tenure_months: u32,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserPageContext {
    pub title: String,
    pub url: String,
    pub selection: String,
    pub text: String,
    pub updated_at: String,
}

/// Deterministic Rust EMI calculator (exact math, never guessed by AI).
#[tauri::command]
pub fn calculate_emi(
    price: f64,
    down_payment: f64,
    annual_rate: f64,
    tenure_months: u32,
) -> Result<EmiResult, String> {
    let principal = (price - down_payment).max(0.0);
    let n = tenure_months.max(1) as f64;
    if principal <= 0.0 {
        return Ok(EmiResult {
            principal: 0.0,
            monthly_emi: 0.0,
            total_interest: 0.0,
            total_payable: 0.0,
            tenure_months: tenure_months.max(1),
        });
    }
    let monthly_emi = if annual_rate <= 0.0 {
        principal / n
    } else {
        let r = (annual_rate / 12.0) / 100.0;
        let factor = (1.0 + r).powf(n);
        principal * r * factor / (factor - 1.0)
    };
    let total_payable = monthly_emi * n;
    let total_interest = (total_payable - principal).max(0.0);
    Ok(EmiResult {
        principal: principal.round(),
        monthly_emi: monthly_emi.round(),
        total_interest: total_interest.round(),
        total_payable: total_payable.round(),
        tenure_months: tenure_months.max(1),
    })
}

fn discover_browsers() -> HashMap<String, PathBuf> {
    let mut map = HashMap::new();
    let roots: Vec<PathBuf> = [
        std::env::var_os("ProgramFiles").map(PathBuf::from),
        std::env::var_os("ProgramFiles(x86)").map(PathBuf::from),
        dirs::data_local_dir(),
    ]
    .into_iter()
    .flatten()
    .collect();

    let candidates: &[(&str, &str)] = &[
        ("chrome", r"Google\Chrome\Application\chrome.exe"),
        ("brave", r"BraveSoftware\Brave-Browser\Application\brave.exe"),
        ("edge", r"Microsoft\Edge\Application\msedge.exe"),
    ];

    for (id, rel) in candidates {
        if let Some(found) = roots.iter().map(|r| r.join(rel)).find(|p| p.is_file()) {
            map.insert((*id).to_string(), found);
        }
    }
    map
}

fn cached_browser_path(browser: &str) -> Option<PathBuf> {
    let key = browser.trim().to_ascii_lowercase();
    let mut guard = BROWSER_CACHE.lock().unwrap_or_else(|p| p.into_inner());
    let map = guard.get_or_insert_with(discover_browsers);
    map.get(&key).cloned()
}

#[tauri::command]
pub fn list_detected_browsers() -> Vec<BrowserInfo> {
    let mut guard = BROWSER_CACHE.lock().unwrap_or_else(|p| p.into_inner());
    let map = guard.get_or_insert_with(discover_browsers);
    [
        ("chrome", "Google Chrome"),
        ("brave", "Brave Browser"),
        ("edge", "Microsoft Edge"),
    ]
    .into_iter()
    .map(|(id, name)| {
        let p = map.get(id);
        BrowserInfo {
            id: id.into(),
            name: name.into(),
            path: p.map(|x| x.to_string_lossy().into_owned()).unwrap_or_default(),
            detected: p.is_some(),
        }
    })
    .collect()
}

#[tauri::command]
pub async fn open_browser_tabs(browser: Option<String>, urls: Vec<String>) -> Result<String, String> {
    if urls.is_empty() {
        return Err("No URLs provided".into());
    }
    let safe_urls: Vec<String> = urls
        .into_iter()
        .take(8)
        .map(|u| u.trim().to_string())
        .filter(|u| u.starts_with("https://") || u.starts_with("http://"))
        .collect();
    if safe_urls.is_empty() {
        return Err("Only http:// and https:// URLs are allowed".into());
    }

    tokio::task::spawn_blocking(move || {
        #[cfg(windows)]
        {
            let target_id = browser.unwrap_or_default().trim().to_ascii_lowercase();
            let exe = if !target_id.is_empty() {
                cached_browser_path(&target_id)
            } else {
                cached_browser_path("chrome")
                    .or_else(|| cached_browser_path("brave"))
                    .or_else(|| cached_browser_path("edge"))
            };

            if let Some(bin) = exe {
                Command::new(&bin)
                    .args(&safe_urls)
                    .spawn()
                    .map_err(|e| format!("Failed to launch browser: {e}"))?;
                return Ok(format!(
                    "Opened {} tab{} in {}",
                    safe_urls.len(),
                    if safe_urls.len() == 1 { "" } else { "s" },
                    bin.file_stem().unwrap_or_default().to_string_lossy()
                ));
            }

            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x08000000;
            for url in &safe_urls {
                let _ = Command::new("cmd")
                    .args(["/C", "start", "", url])
                    .creation_flags(CREATE_NO_WINDOW)
                    .spawn();
            }
            Ok(format!("Opened {} tab(s) in default browser", safe_urls.len()))
        }
        #[cfg(not(windows))]
        Ok(format!("Opened {} tab(s)", safe_urls.len()))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Lists all available Windows drives (C:\, D:\, USB, etc.) with free & total space.
#[tauri::command]
pub async fn list_drives() -> Result<Vec<DriveInfo>, String> {
    tokio::task::spawn_blocking(|| {
        let mut out = Vec::new();
        #[cfg(windows)]
        {
            use std::os::windows::ffi::OsStrExt;
            use windows::core::PCWSTR;
            use windows::Win32::Storage::FileSystem::{
                GetDiskFreeSpaceExW, GetDriveTypeW, GetLogicalDrives,
            };

            unsafe {
                let mask = GetLogicalDrives();
                for i in 0..26u32 {
                    if (mask & (1 << i)) == 0 {
                        continue;
                    }
                    let ch = (b'A' + i as u8) as char;
                    let root = format!("{ch}:\\");
                    let wide: Vec<u16> = std::ffi::OsStr::new(&root)
                        .encode_wide()
                        .chain(std::iter::once(0))
                        .collect();
                    let dtype = GetDriveTypeW(PCWSTR(wide.as_ptr()));
                    let kind = match dtype {
                        2 => "Removable",
                        3 => "Local Disk",
                        4 => "Network",
                        _ => continue,
                    };
                    let (mut free_avail, mut total_bytes, mut total_free) = (0u64, 0u64, 0u64);
                    let _ = GetDiskFreeSpaceExW(
                        PCWSTR(wide.as_ptr()),
                        Some(&mut free_avail),
                        Some(&mut total_bytes),
                        Some(&mut total_free),
                    );
                    out.push(DriveInfo {
                        letter: format!("{ch}:"),
                        path: root,
                        kind: kind.into(),
                        free_gb: ((free_avail as f64 / 1_073_741_824.0) * 10.0).round() / 10.0,
                        total_gb: ((total_bytes as f64 / 1_073_741_824.0) * 10.0).round() / 10.0,
                    });
                }
            }
        }
        Ok(out)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Fast bounded file search across C:/D: or user folders filtered by filename, extension, and modified date.
#[tauri::command]
pub async fn search_files_advanced(
    query: String,
    root_drive: Option<String>,
    ext_filter: Option<String>,
    days_back: Option<u32>,
) -> Result<Vec<FileSearchHit>, String> {
    let needle = query.trim().to_lowercase();
    let want_ext = ext_filter
        .unwrap_or_default()
        .trim()
        .trim_start_matches('.')
        .to_lowercase();
    if needle.is_empty() && want_ext.is_empty() && days_back.is_none() {
        return Err("Provide a filename, extension, or date filter.".into());
    }

    tokio::task::spawn_blocking(move || {
        let roots: Vec<PathBuf> = if let Some(drv) = root_drive.as_ref().filter(|s| !s.trim().is_empty()) {

            let clean = drv.trim().trim_end_matches(['\\', '/']);
            let p = if clean.ends_with(':') {
                PathBuf::from(format!("{clean}\\"))
            } else if clean.len() == 1 && clean.chars().all(|c| c.is_ascii_alphabetic()) {
                PathBuf::from(format!("{}:\\", clean.to_ascii_uppercase()))
            } else {
                PathBuf::from(clean)
            };
            vec![p]
        } else {
            [
                dirs::download_dir(),
                dirs::desktop_dir(),
                dirs::document_dir(),
                dirs::picture_dir(),
                dirs::video_dir(),
            ]
            .into_iter()
            .flatten()
            .collect()
        };

        let cutoff = days_back.map(|d| {
            std::time::SystemTime::now()
                .checked_sub(std::time::Duration::from_secs(u64::from(d) * 86_400))
                .unwrap_or(std::time::UNIX_EPOCH)
        });

        let mut hits: Vec<(std::time::SystemTime, FileSearchHit)> = Vec::new();
        let mut budget = 6500usize;
        let max_depth = if root_drive.is_some() { 4 } else { 3 };

        for root in roots {
            let mut stack = vec![(root, 0usize)];
            while let Some((dir, depth)) = stack.pop() {
                if budget == 0 || hits.len() >= 40 {
                    break;
                }
                let Ok(entries) = std::fs::read_dir(&dir) else {
                    continue;
                };
                for entry in entries.flatten() {
                    if budget == 0 || hits.len() >= 40 {
                        break;
                    }
                    budget -= 1;
                    let path = entry.path();
                    let name = entry.file_name().to_string_lossy().to_string();
                    let lower = name.to_lowercase();
                    let Ok(meta) = entry.metadata() else {
                        continue;
                    };
                    if meta.is_dir() {
                        if depth < max_depth
                            && !matches!(
                                lower.as_str(),
                                "windows" | "program files" | "program files (x86)" | "$recycle.bin"
                                    | "system volume information" | "node_modules" | ".git" | "target" | "appdata"
                            )
                        {
                            stack.push((path, depth + 1));
                        }
                        continue;
                    }
                    if !meta.is_file() {
                        continue;
                    }
                    let ext = path
                        .extension()
                        .and_then(|e| e.to_str())
                        .unwrap_or("")
                        .to_lowercase();
                    if !want_ext.is_empty() && ext != want_ext {
                        continue;
                    }
                    if !needle.is_empty() && !lower.contains(&needle) {
                        continue;
                    }
                    let modified = meta.modified().unwrap_or(std::time::UNIX_EPOCH);
                    if let Some(min_t) = cutoff {
                        if modified < min_t {
                            continue;
                        }
                    }
                    let dt: chrono::DateTime<chrono::Local> = modified.into();
                    hits.push((
                        modified,
                        FileSearchHit {
                            name,
                            path: path.to_string_lossy().into_owned(),
                            ext,
                            size_kb: (meta.len() / 1024).max(1),
                            modified_iso: dt.format("%Y-%m-%d %H:%M").to_string(),
                        },
                    ));
                }
            }
        }
        hits.sort_by(|a, b| b.0.cmp(&a.0));
        hits.truncate(25);
        Ok(hits.into_iter().map(|(_, h)| h).collect())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Safe local file operations: rename, move, copy, zip, unzip, organize_downloads.
#[tauri::command]
pub async fn file_operation(
    op: String,
    source: String,
    dest: Option<String>,
) -> Result<String, String> {
    tokio::task::spawn_blocking(move || {
        let op_l = op.trim().to_ascii_lowercase();
        if op_l == "organize_downloads" {
            let dl = dirs::download_dir().ok_or("Downloads folder unavailable")?;
            let mut moved = 0usize;
            for entry in std::fs::read_dir(&dl).map_err(|e| e.to_string())?.flatten() {
                let p = entry.path();
                if !p.is_file() {
                    continue;
                }
                let ext = p
                    .extension()
                    .and_then(|e| e.to_str())
                    .unwrap_or("")
                    .to_ascii_lowercase();
                if matches!(ext.as_str(), "crdownload" | "part" | "opdownload" | "tmp") {
                    continue;
                }
                let bucket = match ext.as_str() {
                    "jpg" | "jpeg" | "png" | "webp" | "gif" | "bmp" | "svg" => "Images",
                    "pdf" | "doc" | "docx" | "xls" | "xlsx" | "ppt" | "pptx" | "txt" | "csv" => "Documents",
                    "mp4" | "mkv" | "mov" | "avi" | "webm" => "Videos",
                    "mp3" | "wav" | "flac" | "m4a" => "Audio",
                    "zip" | "rar" | "7z" | "tar" | "gz" => "Archives",
                    "exe" | "msi" => "Installers",
                    _ => continue,
                };
                let target_dir = dl.join(bucket);
                let _ = std::fs::create_dir_all(&target_dir);
                let target = target_dir.join(entry.file_name());
                if !target.exists() && std::fs::rename(&p, &target).is_ok() {
                    moved += 1;
                }
            }
            return Ok(format!("Organized {moved} files into category folders in Downloads"));
        }

        let src = Path::new(source.trim());
        if !src.exists() {
            return Err("Source file or folder not found".into());
        }

        match op_l.as_str() {
            "rename" => {
                let new_name = dest
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty() && !s.contains(['\\', '/', ':']))
                    .ok_or("Provide a valid new filename")?;
                let target = src.with_file_name(new_name);
                if target.exists() {
                    return Err("A file with that name already exists".into());
                }
                std::fs::rename(src, &target).map_err(|e| e.to_string())?;
                Ok(format!("Renamed to {new_name}"))
            }
            "move" => {
                let dst_raw = dest.as_deref().map(str::trim).filter(|s| !s.is_empty()).ok_or("Provide destination path")?;
                let dst_path = Path::new(dst_raw);
                let target = if dst_path.is_dir() {
                    dst_path.join(src.file_name().ok_or("Invalid filename")?)
                } else {
                    dst_path.to_path_buf()
                };
                std::fs::rename(src, &target).map_err(|e| e.to_string())?;
                Ok(format!("Moved to {}", target.display()))
            }
            "copy" => {
                let dst_raw = dest.as_deref().map(str::trim).filter(|s| !s.is_empty()).ok_or("Provide destination path")?;
                let dst_path = Path::new(dst_raw);
                let target = if dst_path.is_dir() {
                    dst_path.join(src.file_name().ok_or("Invalid filename")?)
                } else {
                    dst_path.to_path_buf()
                };
                std::fs::copy(src, &target).map_err(|e| e.to_string())?;
                Ok(format!("Copied to {}", target.display()))
            }
            "zip" => {
                let out_zip = dest
                    .filter(|s| !s.trim().is_empty())
                    .map(PathBuf::from)
                    .unwrap_or_else(|| {
                        let stem = src.file_stem().unwrap_or_default().to_string_lossy();
                        src.with_file_name(format!("{stem}.zip"))
                    });
                #[cfg(windows)]
                {
                    use std::os::windows::process::CommandExt;
                    const CREATE_NO_WINDOW: u32 = 0x08000000;
                    let ps = format!(
                        "Compress-Archive -LiteralPath '{}' -DestinationPath '{}' -Force",
                        src.to_string_lossy().replace('\'', "''"),
                        out_zip.to_string_lossy().replace('\'', "''")
                    );
                    let st = Command::new("powershell")
                        .args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", &ps])
                        .creation_flags(CREATE_NO_WINDOW)
                        .status()
                        .map_err(|e| e.to_string())?;
                    if !st.success() {
                        return Err("Failed to create ZIP archive".into());
                    }
                }
                Ok(format!("Created {}", out_zip.display()))
            }
            "unzip" => {
                let out_dir = dest
                    .filter(|s| !s.trim().is_empty())
                    .map(PathBuf::from)
                    .unwrap_or_else(|| {
                        let stem = src.file_stem().unwrap_or_default().to_string_lossy();
                        src.parent().unwrap_or_else(|| Path::new(".")).join(stem.as_ref())
                    });
                #[cfg(windows)]
                {
                    use std::os::windows::process::CommandExt;
                    const CREATE_NO_WINDOW: u32 = 0x08000000;
                    let ps = format!(
                        "Expand-Archive -LiteralPath '{}' -DestinationPath '{}' -Force",
                        src.to_string_lossy().replace('\'', "''"),
                        out_dir.to_string_lossy().replace('\'', "''")
                    );
                    let st = Command::new("powershell")
                        .args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", &ps])
                        .creation_flags(CREATE_NO_WINDOW)
                        .status()
                        .map_err(|e| e.to_string())?;
                    if !st.success() {
                        return Err("Failed to extract ZIP archive".into());
                    }
                }
                Ok(format!("Extracted to {}", out_dir.display()))
            }
            _ => Err("Unknown file operation".into()),
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Native Win32 Mouse Scroll & Click via SendInput.
#[tauri::command]
pub async fn mouse_control(action: String, amount: Option<i32>) -> Result<String, String> {
    tokio::task::spawn_blocking(move || {
        #[cfg(windows)]
        {
            use windows::Win32::UI::Input::KeyboardAndMouse::{
                SendInput, INPUT, INPUT_0, INPUT_MOUSE, MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP,
                MOUSEEVENTF_WHEEL, MOUSEINPUT,
            };
            let act = action.trim().to_ascii_lowercase();
            let notches = amount.unwrap_or(4).clamp(1, 20) * 120;
            match act.as_str() {
                "scroll_down" | "scroll_up" => {
                    let delta = if act == "scroll_down" { -notches } else { notches };
                    let inp = [INPUT {
                        r#type: INPUT_MOUSE,
                        Anonymous: INPUT_0 {
                            mi: MOUSEINPUT {
                                dx: 0,
                                dy: 0,
                                mouseData: delta as u32,
                                dwFlags: MOUSEEVENTF_WHEEL,
                                time: 0,
                                dwExtraInfo: 0,
                            },
                        },
                    }];
                    unsafe {
                        SendInput(&inp, std::mem::size_of::<INPUT>() as i32);
                    }
                    Ok(if act == "scroll_down" { "Scrolled down" } else { "Scrolled up" }.into())
                }
                "click" => {
                    let inp = [
                        INPUT {
                            r#type: INPUT_MOUSE,
                            Anonymous: INPUT_0 {
                                mi: MOUSEINPUT {
                                    dx: 0,
                                    dy: 0,
                                    mouseData: 0,
                                    dwFlags: MOUSEEVENTF_LEFTDOWN,
                                    time: 0,
                                    dwExtraInfo: 0,
                                },
                            },
                        },
                        INPUT {
                            r#type: INPUT_MOUSE,
                            Anonymous: INPUT_0 {
                                mi: MOUSEINPUT {
                                    dx: 0,
                                    dy: 0,
                                    mouseData: 0,
                                    dwFlags: MOUSEEVENTF_LEFTUP,
                                    time: 0,
                                    dwExtraInfo: 0,
                                },
                            },
                        },
                    ];
                    unsafe {
                        SendInput(&inp, std::mem::size_of::<INPUT>() as i32);
                    }
                    Ok("Clicked".into())
                }
                _ => Err("Unknown mouse action".into()),
            }
        }
        #[cfg(not(windows))]
        {
            let _ = amount;
            Ok(format!("Mouse {action}"))
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Safe Windows Power Actions (shutdown, restart, sleep, lock, cancel_shutdown) with optional delay.
#[tauri::command]
pub async fn system_power_action(action: String, delay_minutes: Option<u32>) -> Result<String, String> {
    tokio::task::spawn_blocking(move || {
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x08000000;
            let secs = delay_minutes.unwrap_or(0).min(1440) * 60;
            match action.trim().to_ascii_lowercase().as_str() {
                "shutdown" => {
                    Command::new("shutdown")
                        .args(["/s", "/t", &secs.to_string()])
                        .creation_flags(CREATE_NO_WINDOW)
                        .status()
                        .map_err(|e| e.to_string())?;
                    Ok(if secs > 0 {
                        format!("Shutdown scheduled in {} min (type 'cancel shutdown' to abort)", secs / 60)
                    } else {
                        "Shutting down PC…".into()
                    })
                }
                "restart" => {
                    Command::new("shutdown")
                        .args(["/r", "/t", &secs.to_string()])
                        .creation_flags(CREATE_NO_WINDOW)
                        .status()
                        .map_err(|e| e.to_string())?;
                    Ok(if secs > 0 {
                        format!("Restart scheduled in {} min", secs / 60)
                    } else {
                        "Restarting PC…".into()
                    })
                }
                "cancel_shutdown" => {
                    let _ = Command::new("shutdown")
                        .arg("/a")
                        .creation_flags(CREATE_NO_WINDOW)
                        .status();
                    Ok("Scheduled shutdown/restart cancelled".into())
                }
                "sleep" => {
                    Command::new("rundll32.exe")
                        .args(["powrprof.dll,SetSuspendState", "0,1,0"])
                        .creation_flags(CREATE_NO_WINDOW)
                        .spawn()
                        .map_err(|e| e.to_string())?;
                    Ok("Putting PC to sleep…".into())
                }
                "lock" => {
                    Command::new("rundll32.exe")
                        .args(["user32.dll,LockWorkStation"])
                        .creation_flags(CREATE_NO_WINDOW)
                        .spawn()
                        .map_err(|e| e.to_string())?;
                    Ok("PC locked".into())
                }
                _ => Err("Unknown power action".into()),
            }
        }
        #[cfg(not(windows))]
        {
            let _ = delay_minutes;
            Ok(format!("Power action: {action}"))
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Captures currently running top-level user desktop apps for "Save Workspace" / "Resume My Work".
#[tauri::command]
pub async fn capture_workspace() -> Result<Vec<WorkspaceItem>, String> {
    tokio::task::spawn_blocking(|| {
        #[cfg(windows)]
        {
            use std::collections::HashSet;
            use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System};
            use windows::Win32::Foundation::{BOOL, HWND, LPARAM};
            use windows::Win32::UI::WindowsAndMessaging::{
                EnumWindows, GetWindowLongW, GetWindowTextW, GetWindowThreadProcessId,
                IsWindowVisible, GWL_EXSTYLE, WS_EX_TOOLWINDOW,
            };

            unsafe extern "system" fn cb(h: HWND, param: LPARAM) -> BOOL {
                let list = &mut *(param.0 as *mut Vec<(u32, String)>);
                if !IsWindowVisible(h).as_bool()
                    || (GetWindowLongW(h, GWL_EXSTYLE) as u32 & WS_EX_TOOLWINDOW.0) != 0
                {
                    return BOOL(1);
                }
                let mut pid = 0u32;
                GetWindowThreadProcessId(h, Some(&mut pid));
                if pid == 0 || pid == std::process::id() {
                    return BOOL(1);
                }
                let mut buf = [0u16; 256];
                let len = GetWindowTextW(h, &mut buf);
                if len > 0 {
                    let title = String::from_utf16_lossy(&buf[..len as usize]);
                    if !title.trim().is_empty() && title != "Program Manager" {
                        list.push((pid, title));
                    }
                }
                BOOL(1)
            }

            let mut wins: Vec<(u32, String)> = Vec::new();
            unsafe {
                let _ = EnumWindows(Some(cb), LPARAM(&mut wins as *mut _ as isize));
            }
            let mut sys = System::new();
            sys.refresh_processes_specifics(
                ProcessesToUpdate::All,
                ProcessRefreshKind::new().with_exe(sysinfo::UpdateKind::OnlyIfNotSet),
            );
            let mut seen = HashSet::new();
            let mut out = Vec::new();
            for (pid, title) in wins {
                if let Some(p) = sys.process(Pid::from_u32(pid)) {
                    if let Some(exe) = p.exe() {
                        let path_str = exe.to_string_lossy().into_owned();
                        let lower = path_str.to_lowercase();
                        if lower.contains("applicationframehost")
                            || lower.contains("textinputhost")
                            || lower.contains("veyl")
                            || !seen.insert(lower)
                        {
                            continue;
                        }
                        out.push(WorkspaceItem {
                            title: title.chars().take(60).collect(),
                            target: path_str,
                            kind: "app".into(),
                        });
                    }
                }
            }
            out.truncate(10);
            Ok(out)
        }
        #[cfg(not(windows))]
        Ok(vec![])
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn resume_workspace(items: Vec<WorkspaceItem>) -> Result<String, String> {
    tokio::task::spawn_blocking(move || {
        let mut launched = 0usize;
        for item in items.into_iter().take(10) {
            if item.kind == "url"
                && (item.target.starts_with("https://") || item.target.starts_with("http://"))
            {
                #[cfg(windows)]
                {
                    use std::os::windows::process::CommandExt;
                    const CREATE_NO_WINDOW: u32 = 0x08000000;
                    if Command::new("cmd")
                        .args(["/C", "start", "", &item.target])
                        .creation_flags(CREATE_NO_WINDOW)
                        .spawn()
                        .is_ok()
                    {
                        launched += 1;
                    }
                }
            } else if Path::new(&item.target).is_file() {
                if Command::new(&item.target).spawn().is_ok() {
                    launched += 1;
                }
            }
        }
        Ok(format!("Restored {launched} workspace item(s)"))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Opens WhatsApp Desktop (`whatsapp://send`) or WhatsApp Web with a prepared reply message.
#[tauri::command]
pub async fn open_whatsapp_reply(message: String) -> Result<String, String> {
    let encoded = urlencoding::encode(message.trim());
    let uri = format!("https://web.whatsapp.com/send?text={encoded}");
    open_browser_tabs(None, vec![uri]).await
}

#[tauri::command]
pub async fn manage_active_window(action: String) -> Result<String, String> {
    tokio::task::spawn_blocking(move || {
        #[cfg(windows)]
        {
            use windows::Win32::Foundation::RECT;
            use windows::Win32::UI::Input::KeyboardAndMouse::{
                SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS,
                KEYEVENTF_KEYUP, VK_D, VK_LWIN,
            };
            use windows::Win32::UI::WindowsAndMessaging::{
                GetForegroundWindow, MoveWindow, ShowWindowAsync, SystemParametersInfoW,
                SPI_GETWORKAREA, SW_MAXIMIZE, SW_MINIMIZE, SW_RESTORE,
                SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS,
            };

            let act = action.trim().to_ascii_lowercase();
            if act == "desktop" {
                unsafe {
                    let inputs = [
                        INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VK_LWIN, wScan: 0, dwFlags: KEYBD_EVENT_FLAGS(0), time: 0, dwExtraInfo: 0 } } },
                        INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VK_D, wScan: 0, dwFlags: KEYBD_EVENT_FLAGS(0), time: 0, dwExtraInfo: 0 } } },
                        INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VK_D, wScan: 0, dwFlags: KEYEVENTF_KEYUP, time: 0, dwExtraInfo: 0 } } },
                        INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VK_LWIN, wScan: 0, dwFlags: KEYEVENTF_KEYUP, time: 0, dwExtraInfo: 0 } } },
                    ];
                    SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
                }
                return Ok("Toggled Desktop".into());
            }

            unsafe {
                let hwnd = GetForegroundWindow();
                if hwnd.0.is_null() {
                    return Err("No active window found".into());
                }
                let mut work = RECT::default();
                let _ = SystemParametersInfoW(
                    SPI_GETWORKAREA,
                    0,
                    Some(&mut work as *mut _ as *mut _),
                    SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0),
                );
                let w = (work.right - work.left).max(640);
                let h = (work.bottom - work.top).max(480);
                let half = w / 2;

                match act.as_str() {
                    "left" => {
                        let _ = ShowWindowAsync(hwnd, SW_RESTORE);
                        let _ = MoveWindow(hwnd, work.left, work.top, half, h, true);
                        Ok("Snapped window left".into())
                    }
                    "right" => {
                        let _ = ShowWindowAsync(hwnd, SW_RESTORE);
                        let _ = MoveWindow(hwnd, work.left + half, work.top, w - half, h, true);
                        Ok("Snapped window right".into())
                    }
                    "maximize" => {
                        let _ = ShowWindowAsync(hwnd, SW_MAXIMIZE);
                        Ok("Window maximized".into())
                    }
                    "minimize" => {
                        let _ = ShowWindowAsync(hwnd, SW_MINIMIZE);
                        Ok("Window minimized".into())
                    }
                    _ => Err("Unknown window action".into()),
                }
            }
        }
        #[cfg(not(windows))]
        Ok(format!("Window action: {action}"))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn type_text_unicode(text: String, press_enter: bool) -> Result<String, String> {
    if text.len() > 2000 {
        return Err("Text is too long".into());
    }
    tokio::task::spawn_blocking(move || {
        #[cfg(windows)]
        {
            use windows::Win32::UI::Input::KeyboardAndMouse::{
                SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS,
                KEYEVENTF_KEYUP, KEYEVENTF_UNICODE, VIRTUAL_KEY, VK_RETURN,
            };

            let mut inputs: Vec<INPUT> = Vec::with_capacity(text.len() * 2 + 2);
            for unit in text.encode_utf16() {
                inputs.push(INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VIRTUAL_KEY(0), wScan: unit, dwFlags: KEYEVENTF_UNICODE, time: 0, dwExtraInfo: 0 } } });
                inputs.push(INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VIRTUAL_KEY(0), wScan: unit, dwFlags: KEYEVENTF_UNICODE | KEYEVENTF_KEYUP, time: 0, dwExtraInfo: 0 } } });
            }
            if press_enter {
                inputs.push(INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VK_RETURN, wScan: 0, dwFlags: KEYBD_EVENT_FLAGS(0), time: 0, dwExtraInfo: 0 } } });
                inputs.push(INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VK_RETURN, wScan: 0, dwFlags: KEYEVENTF_KEYUP, time: 0, dwExtraInfo: 0 } } });
            }
            if !inputs.is_empty() {
                unsafe {
                    SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
                }
            }
            Ok("Typed".into())
        }
        #[cfg(not(windows))]
        {
            let _ = (text, press_enter);
            Ok("Typed".into())
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn send_edit_shortcut(command: String) -> Result<String, String> {
    tokio::task::spawn_blocking(move || {
        #[cfg(windows)]
        {
            use windows::Win32::UI::Input::KeyboardAndMouse::{
                SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS,
                KEYEVENTF_KEYUP, VIRTUAL_KEY, VK_A, VK_C, VK_CONTROL, VK_RETURN, VK_V, VK_Z,
            };

            let key_pair = |vk: VIRTUAL_KEY, ctrl: bool| -> Vec<INPUT> {
                let mut v = Vec::new();
                if ctrl {
                    v.push(INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VK_CONTROL, wScan: 0, dwFlags: KEYBD_EVENT_FLAGS(0), time: 0, dwExtraInfo: 0 } } });
                }
                v.push(INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: vk, wScan: 0, dwFlags: KEYBD_EVENT_FLAGS(0), time: 0, dwExtraInfo: 0 } } });
                v.push(INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: vk, wScan: 0, dwFlags: KEYEVENTF_KEYUP, time: 0, dwExtraInfo: 0 } } });
                if ctrl {
                    v.push(INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VK_CONTROL, wScan: 0, dwFlags: KEYEVENTF_KEYUP, time: 0, dwExtraInfo: 0 } } });
                }
                v
            };

            let inputs = match command.as_str() {
                "undo" => key_pair(VK_Z, true),
                "copy" => key_pair(VK_C, true),
                "paste" => key_pair(VK_V, true),
                "select_all" => key_pair(VK_A, true),
                "enter" => key_pair(VK_RETURN, false),
                _ => return Err("Unknown edit shortcut".into()),
            };
            unsafe {
                SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
            }
            Ok(format!("Sent {command}"))
        }
        #[cfg(not(windows))]
        Ok(format!("Sent {command}"))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// 3-Mode Instant Screenshot: "primary" | "active_window" | "all_monitors" + optional built-in Windows OCR.
#[tauri::command]
pub async fn capture_screenshot(run_ocr: bool, mode: Option<String>) -> Result<ScreenshotResult, String> {
    let cap_mode = mode.unwrap_or_else(|| "primary".to_string());
    tokio::task::spawn_blocking(move || {
        let dir = std::env::temp_dir().join("VEYL").join("screenshots");
        let _ = std::fs::create_dir_all(&dir);
        let stamp = chrono::Local::now().format("%Y%m%d_%H%M%S");
        let out_path = dir.join(format!("VEYL_Shot_{stamp}.png"));
        let out_str = out_path.to_string_lossy().into_owned();

        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            use windows::Win32::Foundation::RECT;
            use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowRect};
            const CREATE_NO_WINDOW: u32 = 0x08000000;
            let safe_path = out_str.replace('\'', "''");

            let bounds_snippet = if cap_mode == "active_window" {
                let mut r = RECT::default();
                let ok = unsafe {
                    let h = GetForegroundWindow();
                    !h.0.is_null() && GetWindowRect(h, &mut r).is_ok() && (r.right - r.left) > 80 && (r.bottom - r.top) > 80
                };
                if ok {
                    format!(
                        "$x={}; $y={}; $w={}; $h={};",
                        r.left,
                        r.top,
                        r.right - r.left,
                        r.bottom - r.top
                    )
                } else {
                    "$b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $x=$b.X; $y=$b.Y; $w=$b.Width; $h=$b.Height;".to_string()
                }
            } else if cap_mode == "all_monitors" {
                "$b=[System.Windows.Forms.SystemInformation]::VirtualScreen; $x=$b.X; $y=$b.Y; $w=$b.Width; $h=$b.Height;".to_string()
            } else {
                "$b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $x=$b.X; $y=$b.Y; $w=$b.Width; $h=$b.Height;".to_string()
            };

            let ps = format!(
                "Add-Type -AssemblyName System.Windows.Forms,System.Drawing; \
                 {bounds} \
                 $bmp = New-Object System.Drawing.Bitmap($w, $h); \
                 $g = [System.Drawing.Graphics]::FromImage($bmp); \
                 $g.CopyFromScreen($x, $y, 0, 0, (New-Object System.Drawing.Size($w, $h))); \
                 $bmp.Save('{p}', [System.Drawing.Imaging.ImageFormat]::Png); \
                 [System.Windows.Forms.Clipboard]::SetImage($bmp); \
                 Write-Output \"${{w}}x${{h}}\"; \
                 $g.Dispose(); $bmp.Dispose()",
                bounds = bounds_snippet,
                p = safe_path
            );

            let out = Command::new("powershell")
                .args(["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-Command", &ps])
                .creation_flags(CREATE_NO_WINDOW)
                .output()
                .map_err(|e| format!("Screenshot failed: {e}"))?;

            if !out.status.success() || !out_path.is_file() {
                return Err("Could not capture screenshot".into());
            }

            let dims = String::from_utf8_lossy(&out.stdout).trim().to_string();
            let (width, height) = dims
                .split_once('x')
                .and_then(|(w, h)| Some((w.parse().ok()?, h.parse().ok()?)))
                .unwrap_or((1920, 1080));

            let mut ocr_text = String::new();
            if run_ocr {
                let ocr_ps = format!(
                    "$ErrorActionPreference='SilentlyContinue'; \
                     Add-Type -AssemblyName System.Runtime.WindowsRuntime; \
                     $null = [Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime]; \
                     $null = [Windows.Media.Ocr.OcrEngine,Windows.Media.Ocr,ContentType=WindowsRuntime]; \
                     $null = [Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]; \
                     $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {{ $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' }})[0]; \
                     function Await($op, $t) {{ $m = $asTaskGeneric.MakeGenericMethod($t); $task = $m.Invoke($null, @($op)); $task.Wait(); $task.Result }}; \
                     $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync('{p}')) ([Windows.Storage.StorageFile]); \
                     $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream]); \
                     $dec = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder]); \
                     $sbmp = Await ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap]); \
                     $eng = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages(); \
                     $res = Await ($eng.RecognizeAsync($sbmp)) ([Windows.Media.Ocr.OcrResult]); \
                     Write-Output $res.Text",
                    p = safe_path
                );
                if let Ok(ocr_out) = Command::new("powershell")
                    .args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", &ocr_ps])
                    .creation_flags(CREATE_NO_WINDOW)
                    .output()
                {
                    ocr_text = String::from_utf8_lossy(&ocr_out.stdout).trim().to_string();
                }
            }

            Ok(ScreenshotResult {
                path: out_str,
                width,
                height,
                mode: cap_mode,
                copied_to_clipboard: true,
                ocr_text,
            })
        }
        #[cfg(not(windows))]
        {
            let _ = run_ocr;
            Ok(ScreenshotResult {
                path: out_str,
                width: 1920,
                height: 1080,
                mode: cap_mode,
                copied_to_clipboard: false,
                ocr_text: String::new(),
            })
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Zero-idle-CPU local loopback bridge (127.0.0.1:48917) receiving active page context from the
/// VEYL Manifest V3 Chrome/Brave/Edge extension only when Browser Companion is enabled.
pub fn spawn_browser_bridge(
    enabled: Arc<AtomicBool>,
    store: Arc<RwLock<BrowserPageContext>>,
) {
    tauri::async_runtime::spawn(async move {
        let Ok(listener) = TcpListener::bind("127.0.0.1:48917").await else {
            return;
        };
        while let Ok((mut stream, _)) = listener.accept().await {
            let allow = enabled.load(Ordering::Relaxed);
            let mut buf = vec![0u8; 32 * 1024];
            let Ok(Ok(n)) = tokio::time::timeout(
                std::time::Duration::from_secs(2),
                stream.read(&mut buf),
            )
            .await
            else {
                continue;
            };
            let req = String::from_utf8_lossy(&buf[..n]);
            let first = req.lines().next().unwrap_or("");
            if first.starts_with("OPTIONS ") {
                let _ = stream.write_all(b"HTTP/1.1 204 No Content\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Headers: Content-Type\r\nAccess-Control-Allow-Methods: POST, GET, OPTIONS\r\nConnection: close\r\n\r\n").await;
                continue;
            }
            if !allow {
                let _ = stream.write_all(b"HTTP/1.1 403 Forbidden\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n").await;
                continue;
            }
            if first.starts_with("POST /page") {
                if let Some((_, body)) = req.split_once("\r\n\r\n") {
                    if let Ok(mut ctx) = serde_json::from_str::<BrowserPageContext>(body.trim()) {
                        ctx.updated_at = chrono::Local::now().format("%H:%M:%S").to_string();
                        ctx.text = ctx.text.chars().take(8000).collect();
                        if let Ok(mut g) = store.write() {
                            *g = ctx;
                        }
                        let _ = stream.write_all(b"HTTP/1.1 200 OK\r\nAccess-Control-Allow-Origin: *\r\nContent-Type: application/json\r\nConnection: close\r\n\r\n{\"ok\":true}").await;
                        continue;
                    }
                }
            }
            let _ = stream.write_all(b"HTTP/1.1 200 OK\r\nAccess-Control-Allow-Origin: *\r\nContent-Type: application/json\r\nConnection: close\r\n\r\n{\"veyl\":\"5.0.0\"}").await;
        }
    });
}
