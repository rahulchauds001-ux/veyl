#[path = "../../shared/device.rs"]
mod device;
mod audio_devices;
mod audio_mixer;
mod bluetooth;
mod command_bar;
mod config;
mod engine_usage;
mod files;
mod hotkeys;
mod media;
mod notifications;
mod performance;
mod pilot;
#[cfg(windows)]
mod pip;
mod share_server;
mod stats;
mod system_utils;
mod updater;

use audio_devices::AudioDevice;
use audio_mixer::AppAudioSession;
use bluetooth::BluetoothBattery;
use config::{load_config, save_config, AppConfig};
use files::ConvertResult;
use media::{LyricLine, MediaState};
use notifications::SystemNotification;
use pilot::BrowserPageContext;
use serde::Serialize;
use share_server::{QrShareInfo, ShareServerHandle};
use stats::{StatsEngine, SystemStats};
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, RwLock};
use system_utils::{AudioState, CalendarEvent, WallpaperBackdrop};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{DragDropEvent, Emitter, LogicalSize, Manager, PhysicalPosition, State, WindowEvent};
use updater::UpdateInfo;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ClipboardEntry {
    id: String,
    text: String,
    preview: String,
    time: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct MonitorInfo {
    id: String,
    index: usize,
    name: String,
    width: u32,
    height: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct StartupMetrics {
    boot_to_window_ms: u64,
    uptime_sec: u64,
}

struct Capture {
    since: i64,
    sequence: u32,
}

fn clipboard_sequence() -> u32 {
    #[cfg(windows)]
    unsafe {
        windows::Win32::System::DataExchange::GetClipboardSequenceNumber()
    }
    #[cfg(not(windows))]
    {
        0
    }
}

/// Password & OTP Privacy Filter: skips OTPs, API keys, card numbers, and likely passwords
/// so sensitive secrets never enter clipboard history.
fn looks_sensitive_clipboard(text: &str) -> bool {
    let t = text.trim();
    if t.is_empty() {
        return true;
    }
    // Pure 4-8 digit OTP codes
    if (4..=8).contains(&t.len()) && t.chars().all(|c| c.is_ascii_digit()) {
        return true;
    }
    // Common API key / bearer token prefixes
    let lower = t.to_ascii_lowercase();
    if lower.starts_with("sk-")
        || lower.starts_with("ghp_")
        || lower.starts_with("github_pat_")
        || lower.starts_with("aiza")
        || lower.starts_with("bearer ")
        || lower.contains("-----begin ")
        || lower.contains("otp is")
        || lower.contains("verification code")
    {
        return true;
    }
    // 15-16 digit credit/debit card numbers (with optional spaces or dashes)
    let digits: String = t.chars().filter(|c| c.is_ascii_digit()).collect();
    if (15..=16).contains(&digits.len())
        && t.chars().all(|c| c.is_ascii_digit() || c == ' ' || c == '-')
    {
        return true;
    }
    // High-entropy single-token password heuristic (no spaces, 10..=40 chars, mix of upper+lower+digit+symbol)
    if (10..=40).contains(&t.len()) && !t.chars().any(|c| c.is_whitespace()) && !lower.starts_with("http") && !t.contains('\\') {
        let has_u = t.chars().any(|c| c.is_ascii_uppercase());
        let has_l = t.chars().any(|c| c.is_ascii_lowercase());
        let has_d = t.chars().any(|c| c.is_ascii_digit());
        let has_s = t.chars().any(|c| "!@#$%^&*_+-=?~".contains(c));
        if has_u && has_l && has_d && has_s {
            return true;
        }
    }
    false
}

impl Capture {
    fn start() -> Self {
        Self {
            since: chrono::Utc::now().timestamp_micros() * 10 + 116_444_736_000_000_000,
            sequence: clipboard_sequence(),
        }
    }
}

struct AppState {
    started_at: std::time::Instant,
    boot_window_ms: AtomicU64,
    pip_tracking: Arc<AtomicBool>,
    capture: Arc<Mutex<Option<Capture>>>,
    stats: Arc<std::sync::OnceLock<StatsEngine>>,
    startup_profile: Mutex<Option<AppConfig>>,
    auto_hide_fullscreen: Arc<AtomicBool>,
    game_boost_enabled: Arc<AtomicBool>,
    privacy_clipboard_filter: Arc<AtomicBool>,
    browser_bridge_enabled: Arc<AtomicBool>,
    browser_context: Arc<RwLock<BrowserPageContext>>,
    boost_whitelist: Arc<RwLock<Vec<String>>>,
    monitor_index: Arc<AtomicUsize>,
    display_id: RwLock<String>,
    media_cache: Arc<RwLock<MediaState>>,
    audio_cache: Arc<RwLock<AudioState>>,
    clipboard_cache: Arc<RwLock<Vec<ClipboardEntry>>>,
    notif_cache: Arc<RwLock<Vec<SystemNotification>>>,
    audio_peak_bits: Arc<AtomicU32>,
    bt_cache: Arc<RwLock<Vec<BluetoothBattery>>>,
    hitbox: Arc<Mutex<(f64, f64, f64, f64, bool, [f64; 2])>>,
    last_win_geom: Mutex<(u32, u32, usize)>,
    share_server: ShareServerHandle,
    keep_awake: Arc<AtomicBool>,
}

#[tauri::command]
fn set_pip_tracking(state: State<'_, AppState>, enabled: bool) {
    state.pip_tracking.store(enabled, Ordering::Relaxed);
}

#[tauri::command]
fn get_startup_metrics(state: State<'_, AppState>) -> StartupMetrics {
    StartupMetrics {
        boot_to_window_ms: state.boot_window_ms.load(Ordering::Relaxed),
        uptime_sec: state.started_at.elapsed().as_secs(),
    }
}

#[tauri::command]
fn get_browser_page_context(state: State<'_, AppState>) -> BrowserPageContext {
    state
        .browser_context
        .read()
        .map(|g| g.clone())
        .unwrap_or_default()
}

#[tauri::command]
async fn get_config(state: State<'_, AppState>) -> Result<AppConfig, String> {
    if let Some(cfg) = state.startup_profile.lock().ok().and_then(|mut c| c.take()) {
        return Ok(cfg);
    }
    tokio::task::spawn_blocking(load_config)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn update_config(state: State<'_, AppState>, cfg: AppConfig) -> Result<(), String> {
    state
        .auto_hide_fullscreen
        .store(cfg.auto_hide_fullscreen, Ordering::Relaxed);
    state
        .game_boost_enabled
        .store(cfg.game_boost_enabled, Ordering::Relaxed);
    state
        .privacy_clipboard_filter
        .store(cfg.privacy_clipboard_filter, Ordering::Relaxed);
    state
        .browser_bridge_enabled
        .store(cfg.browser_bridge_enabled, Ordering::Relaxed);
    if let Ok(mut wl) = state.boost_whitelist.write() {
        *wl = cfg.boost_whitelist.clone();
    }
    if let Ok(mut id) = state.display_id.write() {
        *id = cfg.monitor_id.clone();
    }
    state
        .monitor_index
        .store(cfg.monitor_index, Ordering::Relaxed);
    let onboarded = cfg.onboarded;
    tokio::task::spawn_blocking(move || save_config(&cfg))
        .await
        .map_err(|e| e.to_string())??;
    if onboarded {
        let mut capture = state.capture.lock().map_err(|e| e.to_string())?;
        capture.get_or_insert_with(Capture::start);
    }
    Ok(())
}

#[tauri::command]
async fn clear_clipboard_history(state: State<'_, AppState>) -> Result<(), String> {
    let mut capture = state.capture.lock().map_err(|e| e.to_string())?;
    if let Some(session) = capture.as_mut() {
        session.sequence = clipboard_sequence();
    }
    state
        .clipboard_cache
        .write()
        .map_err(|e| e.to_string())?
        .clear();
    Ok(())
}

#[tauri::command]
async fn get_system_stats(state: State<'_, AppState>) -> Result<SystemStats, String> {
    let stats = Arc::clone(&state.stats);
    tokio::task::spawn_blocking(move || stats.get_or_init(StatsEngine::new).snapshot())
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_media_state(state: State<'_, AppState>) -> Result<MediaState, String> {
    Ok(state
        .media_cache
        .read()
        .map(|g| g.clone())
        .unwrap_or_else(|_| MediaState::empty()))
}

#[tauri::command]
async fn media_action(state: State<'_, AppState>, action: String) -> Result<(), String> {
    let res = tokio::task::spawn_blocking(move || media::send_media_command(&action))
        .await
        .map_err(|e| e.to_string())?;
    let cache = Arc::clone(&state.media_cache);
    let _ = tokio::task::spawn_blocking(move || {
        let fresh = media::get_current_media();
        if let Ok(mut g) = cache.write() {
            *g = fresh;
        }
    })
    .await;
    res
}

#[tauri::command]
async fn media_seek(seconds: f64) -> Result<(), String> {
    tokio::task::spawn_blocking(move || media::seek_media(seconds))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn get_lyrics(title: String, artist: String) -> Result<Vec<LyricLine>, String> {
    Ok(tokio::time::timeout(
        std::time::Duration::from_millis(7200),
        media::fetch_synced_lyrics(&title, &artist),
    )
    .await
    .unwrap_or_default())
}

#[tauri::command]
async fn get_volume(state: State<'_, AppState>) -> Result<u8, String> {
    Ok(state.audio_cache.read().map(|g| g.volume).unwrap_or(68))
}

#[tauri::command]
async fn get_audio_state(state: State<'_, AppState>) -> Result<AudioState, String> {
    Ok(state
        .audio_cache
        .read()
        .map(|g| g.clone())
        .unwrap_or_default())
}

#[tauri::command]
async fn set_volume(state: State<'_, AppState>, percent: u8) -> Result<(), String> {
    if let Ok(mut g) = state.audio_cache.write() {
        g.volume = percent.min(100);
    }
    tokio::task::spawn_blocking(move || system_utils::set_system_volume(percent))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn set_audio_mute(
    state: State<'_, AppState>,
    capture: bool,
    muted: bool,
) -> Result<bool, String> {
    let next = tokio::task::spawn_blocking(move || {
        system_utils::set_endpoint_mute(capture, Some(muted))
    })
    .await
    .map_err(|e| e.to_string())??;
    if let Ok(mut audio) = state.audio_cache.write() {
        if capture {
            audio.mic_muted = next;
        } else {
            audio.speaker_muted = next;
        }
    }
    Ok(next)
}

#[tauri::command]
async fn toggle_speaker_mute(state: State<'_, AppState>) -> Result<bool, String> {
    let muted = tokio::task::spawn_blocking(|| system_utils::toggle_audio_mute(false))
        .await
        .map_err(|e| e.to_string())??;
    if let Ok(mut g) = state.audio_cache.write() {
        g.speaker_muted = muted;
    }
    Ok(muted)
}

#[tauri::command]
async fn toggle_mic_mute(state: State<'_, AppState>) -> Result<bool, String> {
    let muted = tokio::task::spawn_blocking(|| system_utils::toggle_audio_mute(true))
        .await
        .map_err(|e| e.to_string())??;
    if let Ok(mut g) = state.audio_cache.write() {
        g.mic_muted = muted;
    }
    Ok(muted)
}

#[tauri::command]
async fn get_clipboard_history(state: State<'_, AppState>) -> Result<Vec<ClipboardEntry>, String> {
    Ok(state
        .clipboard_cache
        .read()
        .map(|g| g.clone())
        .unwrap_or_default())
}

#[tauri::command]
async fn get_clipboard_text_now() -> Result<String, String> {
    tokio::task::spawn_blocking(|| system_utils::get_clipboard_text().unwrap_or_default())
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn copy_to_clipboard(text: String) -> Result<(), String> {
    tokio::task::spawn_blocking(move || system_utils::set_clipboard_text(&text))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn fetch_calendar_ics(url: String) -> Result<Vec<CalendarEvent>, String> {
    Ok(system_utils::fetch_ics_events(&url).await)
}

#[tauri::command]
async fn delete_file_item(path: String, permanent: bool) -> Result<String, String> {
    tokio::task::spawn_blocking(move || files::delete_path(&path, permanent))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn pick_input_files(multi: bool) -> Result<Vec<String>, String> {
    tokio::task::spawn_blocking(move || files::pick_input_files(multi))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn pick_save_destination(
    default_name: String,
    target_format: String,
    is_batch: bool,
) -> Result<Option<String>, String> {
    tokio::task::spawn_blocking(move || {
        files::pick_save_destination(&default_name, &target_format, is_batch)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn convert_file_item(
    path: String,
    target_format: String,
    quality: Option<u8>,
    resize: Option<String>,
    save_to: Option<String>,
    custom_out_path: Option<String>,
) -> Result<ConvertResult, String> {
    tokio::task::spawn_blocking(move || {
        files::convert_or_compress(
            &path,
            &target_format,
            quality,
            resize.as_deref(),
            save_to.as_deref(),
            custom_out_path.as_deref(),
        )
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn start_qr_share(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    path: String,
) -> Result<QrShareInfo, String> {
    state.share_server.start_file_share(app, path).await
}

#[tauri::command]
async fn stop_qr_share(state: State<'_, AppState>) -> Result<(), String> {
    state.share_server.stop();
    Ok(())
}

#[tauri::command]
async fn toggle_keep_awake(
    state: State<'_, AppState>,
    enabled: Option<bool>,
) -> Result<bool, String> {
    let next = enabled.unwrap_or_else(|| !state.keep_awake.load(Ordering::Relaxed));
    state.keep_awake.store(next, Ordering::Relaxed);
    let res = tokio::task::spawn_blocking(move || system_utils::set_keep_awake(next))
        .await
        .map_err(|e| e.to_string())?;
    Ok(res)
}

#[tauri::command]
async fn quick_mute_pause(state: State<'_, AppState>) -> Result<bool, String> {
    let muted = tokio::task::spawn_blocking(|| {
        let m = system_utils::toggle_audio_mute(false).unwrap_or(true);
        if m {
            let media_st = media::get_current_media();
            if media_st.active && media_st.is_playing {
                let _ = media::send_media_command("pause");
            }
        }
        m
    })
    .await
    .map_err(|e| e.to_string())?;
    if let Ok(mut g) = state.audio_cache.write() {
        g.speaker_muted = muted;
    }
    Ok(muted)
}

#[tauri::command]
async fn eject_usb_drive(letter: String) -> Result<String, String> {
    tokio::task::spawn_blocking(move || system_utils::eject_drive(&letter))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn open_folder_path(path: String) -> Result<(), String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let p = std::path::Path::new(&path);
        if p.is_dir() {
            std::process::Command::new("explorer")
                .arg(&path)
                .spawn()
                .map_err(|e| e.to_string())?;
        } else {
            std::process::Command::new("cmd")
                .args(["/C", "start", "", &path])
                .creation_flags(CREATE_NO_WINDOW)
                .spawn()
                .map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

#[tauri::command]
async fn copy_image_to_clipboard(path: String) -> Result<String, String> {
    tokio::task::spawn_blocking(move || files::copy_image_to_clipboard(&path))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn reveal_in_explorer(path: String) -> Result<(), String> {
    tokio::task::spawn_blocking(move || files::reveal_in_explorer(&path))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn toggle_instant_startup(enabled: bool) -> Result<String, String> {
    tokio::task::spawn_blocking(move || system_utils::set_instant_startup(enabled))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn set_notch_hitbox(
    state: State<'_, AppState>,
    x: f64,
    y: f64,
    w: f64,
    h: f64,
    modal_open: bool,
    pip_anchor: Option<[f64; 2]>,
) -> Result<(), String> {
    if let Ok(mut hb) = state.hitbox.lock() {
        *hb = (x, y, w, h, modal_open, pip_anchor.unwrap_or([0.36, 0.06]));
    }
    Ok(())
}

#[tauri::command]
async fn get_app_audio_sessions() -> Result<Vec<AppAudioSession>, String> {
    tokio::task::spawn_blocking(audio_mixer::list_app_sessions)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn set_app_audio_volume(
    pid: u32,
    volume: Option<u8>,
    muted: Option<bool>,
) -> Result<(), String> {
    tokio::task::spawn_blocking(move || audio_mixer::set_app_session_audio(pid, volume, muted))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn get_bluetooth_batteries(
    state: State<'_, AppState>,
) -> Result<Vec<BluetoothBattery>, String> {
    Ok(state
        .bt_cache
        .read()
        .map(|g| g.clone())
        .unwrap_or_default())
}

#[tauri::command]
async fn get_audio_devices() -> Result<Vec<AudioDevice>, String> {
    tokio::task::spawn_blocking(audio_devices::list_output_devices)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn set_default_audio_device(id: String) -> Result<(), String> {
    tokio::task::spawn_blocking(move || audio_devices::set_default_output_device(&id))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn get_audio_peak(state: State<'_, AppState>) -> Result<f32, String> {
    Ok(f32::from_bits(state.audio_peak_bits.load(Ordering::Relaxed)))
}

#[tauri::command]
async fn get_windows_notifications(
    state: State<'_, AppState>,
) -> Result<Vec<SystemNotification>, String> {
    Ok(state
        .notif_cache
        .read()
        .map(|g| g.clone())
        .unwrap_or_default())
}

#[tauri::command]
async fn open_notification_settings() -> Result<(), String> {
    tokio::task::spawn_blocking(notifications::open_notification_settings)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn check_for_updates(repo: String) -> Result<UpdateInfo, String> {
    updater::check_github_update(&repo).await
}

#[tauri::command]
async fn install_update(
    app: tauri::AppHandle,
    download_url: String,
) -> Result<String, String> {
    let msg = updater::download_and_launch_installer(&download_url).await?;
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(650)).await;
        app.exit(0);
    });
    Ok(msg)
}

#[tauri::command]
async fn get_user_idle_seconds() -> Result<u64, String> {
    Ok(system_utils::get_user_idle_seconds())
}

#[tauri::command]
async fn trigger_game_boost(whitelist: Vec<String>) -> Result<String, String> {
    tokio::task::spawn_blocking(move || system_utils::activate_game_boost(&whitelist))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn restore_power_plan() -> Result<String, String> {
    tokio::task::spawn_blocking(system_utils::restore_original_power)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_wallpaper_backdrop() -> Result<Option<String>, String> {
    tokio::task::spawn_blocking(system_utils::get_blurred_wallpaper_data_url)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_wallpaper_backdrop_full() -> Result<Option<WallpaperBackdrop>, String> {
    tokio::task::spawn_blocking(system_utils::get_blurred_wallpaper_backdrop)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn presentation_active() -> bool {
    system_utils::desktop_state().is_some_and(|s| s.1)
}

#[tauri::command]
async fn list_monitors(window: tauri::WebviewWindow) -> Result<Vec<MonitorInfo>, String> {
    let mut out = Vec::new();
    if let Ok(monitors) = window.available_monitors() {
        for (idx, m) in monitors.iter().enumerate() {
            let sz = m.size();
            out.push(MonitorInfo {
                index: idx,
                id: m.name().cloned().unwrap_or_default(),
                name: format!("Display {} ({}x{})", idx + 1, sz.width, sz.height),
                width: sz.width,
                height: sz.height,
            });
        }
    }
    if out.is_empty() {
        out.push(MonitorInfo {
            index: 0,
            name: "Primary Display".to_string(),
            id: String::new(),
            width: 1920,
            height: 1080,
        });
    }
    Ok(out)
}

#[tauri::command]
async fn set_click_through(window: tauri::WebviewWindow, ignore: bool) -> Result<(), String> {
    window
        .set_ignore_cursor_events(ignore)
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn resize_notch_window(
    state: State<'_, AppState>,
    window: tauri::WebviewWindow,
    width: f64,
    height: f64,
) -> Result<(), String> {
    let w_u = width.round().max(120.0) as u32;
    let h_u = height.round().max(40.0) as u32;
    let mon_idx = state.monitor_index.load(Ordering::Relaxed);

    if let Ok(mut guard) = state.last_win_geom.lock() {
        if *guard == (w_u, h_u, mon_idx) {
            return Ok(());
        }
        *guard = (w_u, h_u, mon_idx);
    }

    window
        .set_size(LogicalSize::new(width, height))
        .map_err(|e| e.to_string())?;
    position_top_center(&window, width, mon_idx);
    Ok(())
}

fn position_top_center(window: &tauri::WebviewWindow, logical_width: f64, mon_idx: usize) {
    let requested = window
        .state::<AppState>()
        .display_id
        .read()
        .map(|s| s.clone())
        .unwrap_or_default();
    let monitor = window
        .available_monitors()
        .ok()
        .and_then(|list| {
            if requested.is_empty() {
                list.into_iter().nth(mon_idx)
            } else {
                list.into_iter().find(|m| m.name() == Some(&requested))
            }
        })
        .or_else(|| window.primary_monitor().ok().flatten());

    if let Some(m) = monitor {
        let pos = m.position();
        let size = m.size();
        let scale = m.scale_factor();
        let phys_w = (logical_width * scale).round() as i32;
        let x = pos.x + ((size.width as i32) - phys_w) / 2;
        let y = pos.y;
        let _ = window.set_position(PhysicalPosition::new(x, y));
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let started_at = std::time::Instant::now();

    #[cfg(windows)]
    {
        use windows::core::PCWSTR;
        use windows::Win32::Foundation::{GetLastError, ERROR_ALREADY_EXISTS};
        use windows::Win32::System::Threading::CreateMutexW;
        use windows::Win32::UI::WindowsAndMessaging::{
            FindWindowW, SetForegroundWindow, ShowWindow, SW_RESTORE,
        };
        unsafe {
            let mname: Vec<u16> = "Global\\VEYL_SingleInstance_Mutex\0".encode_utf16().collect();
            if let Ok(handle) = CreateMutexW(None, false, PCWSTR(mname.as_ptr())) {
                if GetLastError() == ERROR_ALREADY_EXISTS {
                    let wtitle: Vec<u16> = "VEYL\0".encode_utf16().collect();
                    if let Ok(hwnd) = FindWindowW(None, PCWSTR(wtitle.as_ptr())) {
                        let _ = ShowWindow(hwnd, SW_RESTORE);
                        let _ = SetForegroundWindow(hwnd);
                    }
                    let _ = handle;
                    return;
                }
                let _ = handle;
            }
        }
    }

    let loaded = load_config();
    let profile_readable = loaded.is_ok();
    let initial_cfg = loaded.unwrap_or_default();
    let capture = Arc::new(Mutex::new(initial_cfg.onboarded.then(Capture::start)));
    let bg_capture = Arc::clone(&capture);
    let auto_hide_flag = Arc::new(AtomicBool::new(initial_cfg.auto_hide_fullscreen));
    let game_boost_flag = Arc::new(AtomicBool::new(initial_cfg.game_boost_enabled));
    let clip_privacy_flag = Arc::new(AtomicBool::new(initial_cfg.privacy_clipboard_filter));
    let browser_bridge_flag = Arc::new(AtomicBool::new(initial_cfg.browser_bridge_enabled));
    let browser_context = Arc::new(RwLock::new(BrowserPageContext::default()));
    let boost_wl_arc = Arc::new(RwLock::new(initial_cfg.boost_whitelist.clone()));
    let monitor_idx = Arc::new(AtomicUsize::new(initial_cfg.monitor_index));
    let media_cache = Arc::new(RwLock::new(MediaState::empty()));
    let audio_cache = Arc::new(RwLock::new(AudioState::default()));
    let clipboard_cache = Arc::new(RwLock::new(Vec::<ClipboardEntry>::new()));
    let notif_cache = Arc::new(RwLock::new(Vec::<SystemNotification>::new()));
    let audio_peak_bits = Arc::new(AtomicU32::new(0.0f32.to_bits()));
    let bt_cache = Arc::new(RwLock::new(Vec::<BluetoothBattery>::new()));
    let hitbox = Arc::new(Mutex::new((240.0, 0.0, 260.0, 44.0, false, [0.36, 0.06])));

    let bg_hide_flag = Arc::clone(&auto_hide_flag);
    let bg_boost_flag = Arc::clone(&game_boost_flag);
    let bg_clip_privacy = Arc::clone(&clip_privacy_flag);
    let bg_bridge_flag = Arc::clone(&browser_bridge_flag);
    let bg_bridge_ctx = Arc::clone(&browser_context);
    let bg_boost_wl = Arc::clone(&boost_wl_arc);
    let bg_mon_idx = Arc::clone(&monitor_idx);
    let bg_media = Arc::clone(&media_cache);
    let bg_audio = Arc::clone(&audio_cache);
    let bg_clip = Arc::clone(&clipboard_cache);
    let bg_notif = Arc::clone(&notif_cache);
    let bg_peak = Arc::clone(&audio_peak_bits);
    let bg_media_for_peak = Arc::clone(&media_cache);
    let bg_bt = Arc::clone(&bt_cache);
    let bg_hitbox = Arc::clone(&hitbox);
    let init_mon = initial_cfg.monitor_index;
    let pip_tracking = Arc::new(AtomicBool::new(false));
    let tracking = Arc::clone(&pip_tracking);

    tauri::Builder::default()
        .manage(AppState {
            started_at,
            boot_window_ms: AtomicU64::new(0),
            pip_tracking,
            stats: Arc::new(std::sync::OnceLock::new()),
            startup_profile: Mutex::new(profile_readable.then_some(initial_cfg.clone())),
            auto_hide_fullscreen: auto_hide_flag,
            game_boost_enabled: game_boost_flag,
            privacy_clipboard_filter: clip_privacy_flag,
            browser_bridge_enabled: browser_bridge_flag,
            browser_context,
            boost_whitelist: boost_wl_arc,
            monitor_index: monitor_idx,
            display_id: RwLock::new(initial_cfg.monitor_id.clone()),
            media_cache,
            audio_cache,
            clipboard_cache,
            capture,
            notif_cache,
            audio_peak_bits,
            bt_cache,
            hitbox,
            last_win_geom: Mutex::new((740, 340, init_mon)),
            share_server: ShareServerHandle::new(),
            keep_awake: Arc::new(AtomicBool::new(false)),
        })
        .setup(move |app| {
            let main_win = app.get_webview_window("main").expect("main window missing");
            position_top_center(&main_win, 740.0, init_mon);
            let _ = main_win.show();
            let boot_ms = started_at.elapsed().as_millis() as u64;
            app.state::<AppState>()
                .boot_window_ms
                .store(boot_ms, Ordering::Relaxed);

            // Start zero-idle-CPU local browser companion loopback bridge (127.0.0.1:48917)
            pilot::spawn_browser_bridge(bg_bridge_flag, bg_bridge_ctx);

            let drag_win = main_win.clone();
            main_win.on_window_event(move |event| {
                if let WindowEvent::DragDrop(dd) = event {
                    match dd {
                        DragDropEvent::Enter { .. } => {
                            let _ = drag_win.emit("native-file-enter", ());
                        }
                        DragDropEvent::Drop { paths, .. } => {
                            let list: Vec<String> = paths
                                .iter()
                                .map(|p| p.to_string_lossy().into_owned())
                                .collect();
                            let _ = drag_win.emit("native-file-drop", list);
                        }
                        DragDropEvent::Leave => {
                            let _ = drag_win.emit("native-file-leave", ());
                        }
                        _ => {}
                    }
                } else if let WindowEvent::Focused(false) = event {
                    let _ = drag_win.emit("window-focus-lost", ());
                }
            });

            let toggle_item =
                MenuItem::with_id(app, "toggle", "Show / Hide VEYL", true, None::<&str>)?;
            let dnd_item =
                MenuItem::with_id(app, "dnd", "Toggle DND Queue", true, None::<&str>)?;
            let awake_item =
                MenuItem::with_id(app, "keep_awake", "Toggle Keep Awake", true, None::<&str>)?;
            let privacy_item =
                MenuItem::with_id(app, "shield", "Toggle Privacy Shield", true, None::<&str>)?;
            let settings_item =
                MenuItem::with_id(app, "settings", "Settings", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit VEYL", true, None::<&str>)?;
            let menu = Menu::with_items(
                app,
                &[
                    &toggle_item,
                    &dnd_item,
                    &awake_item,
                    &privacy_item,
                    &settings_item,
                    &quit_item,
                ],
            )?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("VEYL v5.0.3 — Your PC, one glance away.")
                .on_menu_event(move |app_handle, event| match event.id.as_ref() {
                    "shield" => {
                        let _ = app_handle.emit("toggle-shield", ());
                    }
                    "toggle" => {
                        if let Some(w) = app_handle.get_webview_window("main") {
                            let visible = w.is_visible().unwrap_or(true);
                            if visible {
                                let _ = w.hide();
                            } else {
                                let _ = w.show();
                            }
                        }
                    }
                    "dnd" => {
                        if let Some(w) = app_handle.get_webview_window("main") {
                            let _ = w.emit("tray-toggle-dnd", ());
                        }
                    }
                    "keep_awake" => {
                        if let Some(w) = app_handle.get_webview_window("main") {
                            let _ = w.emit("tray-toggle-keep-awake", ());
                        }
                    }
                    "settings" => {
                        if let Some(w) = app_handle.get_webview_window("main") {
                            let _ = w.set_size(LogicalSize::new(740.0, 560.0));
                            let _ = w.show();
                            let _ = w.emit("open-settings", ());
                        }
                    }
                    "quit" => {
                        let _ = system_utils::restore_original_power();
                        app_handle.exit(0);
                    }
                    _ => {}
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            let _tray = tray_builder.build(app)?;

            // Dedicated Background MTA Thread (Media + Audio + Privacy-Filtered Clipboard + Notifications)
            std::thread::spawn(move || {
                let mut cb: Option<arboard::Clipboard> = None;
                let mut tick: u64 = 0;
                loop {
                    let m = media::get_current_media();
                    if let Ok(mut g) = bg_media.write() {
                        *g = m;
                    }

                    if tick % 2 == 0 {
                        let a = system_utils::get_audio_state();
                        if let Ok(mut g) = bg_audio.write() {
                            *g = a;
                        }
                    }

                    let since = bg_capture.lock().ok().and_then(|mut guard| {
                        let session = guard.as_mut()?;
                        let seq = clipboard_sequence();
                        if seq != 0 && seq != session.sequence {
                            let prior = std::mem::replace(&mut session.sequence, seq);
                            if prior != 0 {
                                if cb.is_none() {
                                    cb = arboard::Clipboard::new().ok();
                                }
                                let clipboard = cb.as_mut();
                                if let Some(text) = clipboard.and_then(|c| c.get_text().ok()) {
                                    let filter_on = bg_clip_privacy.load(Ordering::Relaxed);
                                    if !text.trim().is_empty()
                                        && text.len() <= 65_536
                                        && (!filter_on || !looks_sensitive_clipboard(&text))
                                    {
                                        let now = chrono::Local::now();
                                        let entry = ClipboardEntry {
                                            id: format!("cb_{}_{}", now.timestamp_millis(), seq),
                                            preview: text
                                                .replace('\n', " ")
                                                .chars()
                                                .take(80)
                                                .collect(),
                                            text,
                                            time: now.format("%H:%M").to_string(),
                                        };
                                        if let Ok(mut list) = bg_clip.write() {
                                            list.retain(|e| e.text != entry.text);
                                            list.insert(0, entry);
                                            list.truncate(20);
                                        }
                                    }
                                }
                            }
                        }
                        Some(session.since)
                    });

                    if let Some(start) = since.filter(|_| tick % 5 == 0) {
                        let live = notifications::fetch_windows_notifications(start);
                        if let Ok(mut g) = bg_notif.write() {
                            *g = live;
                        }
                    }

                    tick = tick.wrapping_add(1);
                    std::thread::sleep(std::time::Duration::from_millis(1100));
                }
            });

            #[cfg(windows)]
            {
                let hit_win = main_win.clone();
                let hit_box = Arc::clone(&bg_hitbox);
                std::thread::spawn(move || {
                    use windows::Win32::Foundation::POINT;
                    use windows::Win32::UI::WindowsAndMessaging::GetCursorPos;
                    let mut gaze = pip::Gaze::default();
                    let mut last_ignore = false;
                    let mut last_sample = None;
                    let mut last_gaze = None;
                    let mut last_check = std::time::Instant::now();
                    loop {
                        let (hx, hy, hw, hh, modal_open, anchor) = hit_box
                            .lock()
                            .map(|g| *g)
                            .unwrap_or((240.0, 0.0, 260.0, 44.0, false, [0.36, 0.06]));
                        let mut pt = POINT { x: 0, y: 0 };
                        let follow = tracking.load(Ordering::Relaxed);
                        let ok = (!modal_open || follow) && unsafe { GetCursorPos(&mut pt).is_ok() };
                        if follow && ok {
                            let next = (pt.x, pt.y, anchor, modal_open);
                            gaze.sample(&hit_win, last_gaze != Some(next), pt.x, pt.y, anchor);
                            last_gaze = Some(next);
                        } else if last_gaze.take().is_some() {
                            gaze = pip::Gaze::default();
                        }
                        let should_ignore = if modal_open {
                            last_sample = None;
                            false
                        } else if ok {
                            let sample = (pt.x, pt.y, hx, hy, hw, hh);
                            if last_sample == Some(sample) && last_check.elapsed().as_millis() < 250 {
                                std::thread::sleep(std::time::Duration::from_millis(16));
                                continue;
                            }
                            last_sample = Some(sample);
                            last_check = std::time::Instant::now();
                            if let (Ok(wpos), Ok(sf)) =
                                (hit_win.outer_position(), hit_win.scale_factor())
                            {
                                let lx = (pt.x - wpos.x) as f64 / sf;
                                let ly = (pt.y - wpos.y) as f64 / sf;
                                let margin = if last_ignore { 0.0 } else { 4.0 };
                                let inside = lx >= (hx - margin)
                                    && lx <= (hx + hw + margin)
                                    && ly >= (hy - margin)
                                    && ly <= (hy + hh + margin);
                                !inside
                            } else {
                                false
                            }
                        } else {
                            false
                        };
                        if should_ignore != last_ignore {
                            if hit_win.set_ignore_cursor_events(should_ignore).is_ok() {
                                last_ignore = should_ignore;
                            } else {
                                last_sample = None;
                            }
                        }
                        std::thread::sleep(std::time::Duration::from_millis(16));
                    }
                });
            }

            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_secs(5));
                loop {
                    let list = bluetooth::fetch_bluetooth_batteries();
                    if let Ok(mut g) = bg_bt.write() {
                        *g = list;
                    }
                    std::thread::sleep(std::time::Duration::from_secs(performance::interval(
                        120, 75, 45,
                    )));
                }
            });

            hotkeys::start_global_hotkeys(app.handle().clone());

            std::thread::spawn(move || loop {
                let playing = bg_media_for_peak
                    .read()
                    .map(|m| m.active && m.is_playing)
                    .unwrap_or(false);
                if playing {
                    let peak = audio_devices::read_audio_peak_level();
                    bg_peak.store(peak.to_bits(), Ordering::Relaxed);
                    std::thread::sleep(std::time::Duration::from_millis(performance::interval(
                        180, 125, 80,
                    )));
                } else {
                    bg_peak.store(0.0f32.to_bits(), Ordering::Relaxed);
                    std::thread::sleep(std::time::Duration::from_millis(450));
                }
            });

            // Intelligent Gaming Protection + Auto-Unload + Optional Auto-Reload After Game
            let app_handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                let mut was_hidden_for_game = false;
                let mut quiet = false;
                let mut presenting = None;
                let mut topology = Vec::new();
                let mut tick = 0u8;
                loop {
                    tokio::time::sleep(std::time::Duration::from_millis(1500)).await;
                    tick = (tick + 1) % 4;
                    if tick == 1 {
                        if let Some(w) = app_handle.get_webview_window("main") {
                            if let Ok(list) = w.available_monitors() {
                                let next = list
                                    .iter()
                                    .map(|m| {
                                        (
                                            m.name().cloned(),
                                            *m.position(),
                                            *m.size(),
                                            m.scale_factor(),
                                        )
                                    })
                                    .collect::<Vec<_>>();
                                if next != topology && !next.is_empty() {
                                    topology = next;
                                    let logical = w
                                        .state::<AppState>()
                                        .last_win_geom
                                        .lock()
                                        .ok()
                                        .map(|g| g.0)
                                        .unwrap_or(740);
                                    position_top_center(
                                        &w,
                                        if logical < 120 { 740.0 } else { logical as f64 },
                                        bg_mon_idx.load(Ordering::Relaxed),
                                    );
                                    let _ = w.emit("display-layout", ());
                                }
                            }
                        }
                    }
                    let Some((d3d_game, slides)) = system_utils::desktop_state() else {
                        continue;
                    };
                    let detected_game = if tick % 2 == 0 {
                        tokio::task::spawn_blocking(system_utils::detect_running_game)
                            .await
                            .ok()
                            .flatten()
                    } else {
                        None
                    };
                    let in_game = d3d_game || detected_game.is_some();

                    if presenting != Some(slides) {
                        presenting = Some(slides);
                        let _ = app_handle.emit("presentation-mode", slides);
                    }
                    if quiet != in_game {
                        quiet = in_game;
                        let _ = app_handle.emit("pip-quiet", quiet);
                    }
                    if !bg_hide_flag.load(Ordering::Relaxed) {
                        if was_hidden_for_game {
                            if let Some(w) = app_handle.get_webview_window("main") {
                                let _ = w.show();
                                let _ = w.emit("game-mode", false);
                            }
                            was_hidden_for_game = false;
                        }
                        continue;
                    }

                    if in_game && !was_hidden_for_game {
                        if let Some(w) = app_handle.get_webview_window("main") {
                            let _ = w.emit("game-mode", true);
                            let _ = w.hide();
                        }
                        if bg_boost_flag.load(Ordering::Relaxed) {
                            let wl = bg_boost_wl.read().map(|g| g.clone()).unwrap_or_default();
                            let _ = tokio::task::spawn_blocking(move || {
                                let _ = system_utils::activate_game_boost(&wl);
                            })
                            .await;
                        }
                        was_hidden_for_game = true;
                    } else if !in_game && was_hidden_for_game {
                        if bg_boost_flag.load(Ordering::Relaxed) {
                            let _ = tokio::task::spawn_blocking(system_utils::restore_original_power).await;
                        }
                        if let Some(w) = app_handle.get_webview_window("main") {
                            let width = w
                                .state::<AppState>()
                                .last_win_geom
                                .lock()
                                .ok()
                                .map(|g| g.0)
                                .unwrap_or(740);
                            position_top_center(
                                &w,
                                if width < 120 { 740.0 } else { width as f64 },
                                bg_mon_idx.load(Ordering::Relaxed),
                            );
                            let _ = w.show();
                            let _ = w.emit("game-mode", false);
                        }
                        was_hidden_for_game = false;
                    }
                }
            });

            let watch_app = app.handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(1600));
                let mut prev_drives = system_utils::scan_removable_drives();
                let mut had_dl = false;
                let mut final_path: Option<std::path::PathBuf> = None;
                let mut last_status = None;
                loop {
                    let status = performance::get_device_status();
                    if last_status != Some(status)
                        && watch_app.emit("device-status", status).is_ok()
                    {
                        last_status = Some(status);
                    }
                    let cur_drives = system_utils::scan_removable_drives();
                    for d in &cur_drives {
                        if !prev_drives.iter().any(|p| p.letter == d.letter) {
                            let _ = watch_app.emit("usb-drive-added", d.clone());
                        }
                    }
                    for p in &prev_drives {
                        if !cur_drives.iter().any(|d| d.letter == p.letter) {
                            let _ = watch_app.emit("usb-drive-removed", p.letter.clone());
                        }
                    }
                    prev_drives = cur_drives;

                    let dl = system_utils::get_active_download_progress();
                    if let Some(ref info) = dl {
                        had_dl = true;
                        final_path = dirs::download_dir()
                            .filter(|_| !info.file_name.is_empty())
                            .map(|d| d.join(&info.file_name))
                            .filter(|p| !p.exists());
                        let _ = watch_app.emit("download-progress", Some(info.clone()));
                    } else if had_dl {
                        had_dl = false;
                        if final_path.take().is_some_and(|p| p.is_file()) {
                            let _ = watch_app.emit("pip-completed", ());
                        }
                        let _ = watch_app
                            .emit("download-progress", Option::<system_utils::DownloadProgress>::None);
                    }

                    std::thread::sleep(std::time::Duration::from_millis(2500));
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_config,
            get_startup_metrics,
            get_browser_page_context,
            performance::get_device_status,
            set_pip_tracking,
            command_bar::command_choices,
            command_bar::command_run,
            command_bar::command_hotkey_ready,
            pilot::calculate_emi,
            pilot::list_detected_browsers,
            pilot::open_browser_tabs,
            pilot::list_drives,
            pilot::search_files_advanced,
            pilot::file_operation,
            pilot::mouse_control,
            pilot::system_power_action,
            pilot::capture_workspace,
            pilot::resume_workspace,
            pilot::open_whatsapp_reply,
            pilot::manage_active_window,
            pilot::type_text_unicode,
            pilot::send_edit_shortcut,
            pilot::capture_screenshot,
            update_config,
            get_system_stats,
            get_media_state,
            media_action,
            media_seek,
            get_lyrics,
            get_volume,
            get_audio_state,
            set_volume,
            toggle_speaker_mute,
            set_audio_mute,
            toggle_mic_mute,
            get_clipboard_history,
            get_clipboard_text_now,
            clear_clipboard_history,
            copy_to_clipboard,
            fetch_calendar_ics,
            delete_file_item,
            convert_file_item,
            copy_image_to_clipboard,
            reveal_in_explorer,
            toggle_instant_startup,
            set_notch_hitbox,
            get_app_audio_sessions,
            set_app_audio_volume,
            get_bluetooth_batteries,
            get_audio_devices,
            set_default_audio_device,
            get_audio_peak,
            get_windows_notifications,
            open_notification_settings,
            check_for_updates,
            install_update,
            get_user_idle_seconds,
            trigger_game_boost,
            restore_power_plan,
            get_wallpaper_backdrop,
            get_wallpaper_backdrop_full,
            list_monitors,
            presentation_active,
            set_click_through,
            resize_notch_window,
            pick_input_files,
            pick_save_destination,
            start_qr_share,
            stop_qr_share,
            toggle_keep_awake,
            quick_mute_pause,
            eject_usb_drive,
            open_folder_path,
        ])
        .run(tauri::generate_context!())
        .expect("error while running VEYL");
}
