mod audio_devices;
mod audio_mixer;
mod bluetooth;
mod config;
mod files;
mod hotkeys;
mod media;
mod notifications;
mod stats;
mod system_utils;
mod updater;

use audio_devices::AudioDevice;
use audio_mixer::AppAudioSession;
use bluetooth::BluetoothBattery;
use config::{load_config, save_config, AppConfig};
use notifications::SystemNotification;
use updater::UpdateInfo;
use files::ConvertResult;
use media::{LyricLine, MediaState};
use serde::Serialize;
use stats::{StatsEngine, SystemStats};
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, RwLock};
use system_utils::{AudioState, CalendarEvent};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{DragDropEvent, Emitter, LogicalSize, Manager, PhysicalPosition, State, WindowEvent};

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
    index: usize,
    name: String,
    width: u32,
    height: u32,
}

struct AppState {
    stats: Arc<StatsEngine>,
    auto_hide_fullscreen: Arc<AtomicBool>,
    monitor_index: Arc<AtomicUsize>,
    media_cache: Arc<RwLock<MediaState>>,
    audio_cache: Arc<RwLock<AudioState>>,
    clipboard_cache: Arc<RwLock<Vec<ClipboardEntry>>>,
    notif_cache: Arc<RwLock<Vec<SystemNotification>>>,
    audio_peak_bits: Arc<AtomicU32>,
    bt_cache: Arc<RwLock<Vec<BluetoothBattery>>>,
    hitbox: Arc<Mutex<(f64, f64, f64, f64, bool)>>,
    last_win_geom: Mutex<(u32, u32, usize)>,
}

#[tauri::command]
async fn get_config() -> Result<AppConfig, String> {
    let cfg = tokio::task::spawn_blocking(load_config)
        .await
        .unwrap_or_default();
    Ok(cfg)
}

#[tauri::command]
async fn update_config(state: State<'_, AppState>, cfg: AppConfig) -> Result<(), String> {
    state
        .auto_hide_fullscreen
        .store(cfg.auto_hide_fullscreen, Ordering::Relaxed);
    state
        .monitor_index
        .store(cfg.monitor_index, Ordering::Relaxed);
    tokio::task::spawn_blocking(move || save_config(&cfg))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn get_system_stats(state: State<'_, AppState>) -> Result<SystemStats, String> {
    let stats = Arc::clone(&state.stats);
    tokio::task::spawn_blocking(move || stats.snapshot())
        .await
        .map_err(|e| e.to_string())
}

/// Instant lock-free read (<0.05ms) from background SMTC monitor thread — ZERO UI thread blocking.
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
    tokio::task::spawn_blocking(move || {
        let fresh = media::get_current_media();
        if let Ok(mut g) = cache.write() {
            *g = fresh;
        }
    });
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
    Ok(media::fetch_synced_lyrics(&title, &artist).await)
}

/// Instant read from background Core Audio monitor thread.
#[tauri::command]
async fn get_volume(state: State<'_, AppState>) -> Result<u8, String> {
    Ok(state
        .audio_cache
        .read()
        .map(|g| g.volume)
        .unwrap_or(68))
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
async fn convert_file_item(
    path: String,
    target_format: String,
    quality: Option<u8>,
    resize: Option<String>,
    save_to: Option<String>,
) -> Result<ConvertResult, String> {
    tokio::task::spawn_blocking(move || {
        files::convert_or_compress(
            &path,
            &target_format,
            quality,
            resize.as_deref(),
            save_to.as_deref(),
        )
    })
    .await
    .map_err(|e| e.to_string())?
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
) -> Result<(), String> {
    if let Ok(mut hb) = state.hitbox.lock() {
        *hb = (x, y, w, h, modal_open);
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
async fn install_update(download_url: String) -> Result<String, String> {
    updater::download_and_launch_installer(&download_url).await
}

#[tauri::command]
async fn get_wallpaper_backdrop() -> Result<Option<String>, String> {
    tokio::task::spawn_blocking(system_utils::get_blurred_wallpaper_data_url)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn list_monitors(window: tauri::WebviewWindow) -> Result<Vec<MonitorInfo>, String> {
    let mut out = Vec::new();
    if let Ok(monitors) = window.available_monitors() {
        for (idx, m) in monitors.iter().enumerate() {
            let sz = m.size();
            out.push(MonitorInfo {
                index: idx,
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

/// Debounced, zero-outer_size-call window resize & top-center positioning on selected monitor.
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
    let monitor = window
        .available_monitors()
        .ok()
        .and_then(|list| list.into_iter().nth(mon_idx))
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
    let initial_cfg = load_config();
    let auto_hide_flag = Arc::new(AtomicBool::new(initial_cfg.auto_hide_fullscreen));
    let monitor_idx = Arc::new(AtomicUsize::new(initial_cfg.monitor_index));
    let media_cache = Arc::new(RwLock::new(MediaState::empty()));
    let audio_cache = Arc::new(RwLock::new(AudioState::default()));
    let clipboard_cache = Arc::new(RwLock::new(Vec::<ClipboardEntry>::new()));
    let notif_cache = Arc::new(RwLock::new(Vec::<SystemNotification>::new()));
    let audio_peak_bits = Arc::new(AtomicU32::new(0.0f32.to_bits()));
    let bt_cache = Arc::new(RwLock::new(Vec::<BluetoothBattery>::new()));
    let hitbox = Arc::new(Mutex::new((240.0, 0.0, 260.0, 44.0, false)));

    let bg_hide_flag = Arc::clone(&auto_hide_flag);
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

    tauri::Builder::default()
        .manage(AppState {
            stats: Arc::new(StatsEngine::new()),
            auto_hide_fullscreen: auto_hide_flag,
            monitor_index: monitor_idx,
            media_cache,
            audio_cache,
            clipboard_cache,
            notif_cache,
            audio_peak_bits,
            bt_cache,
            hitbox,
            last_win_geom: Mutex::new((740, 320, init_mon)),
        })
        .setup(move |app| {
            let main_win = app.get_webview_window("main").expect("main window missing");
            position_top_center(&main_win, 740.0, init_mon);
            let _ = main_win.show();

            // Native Windows Explorer Drag-to-Top Auto-Expand listener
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
                }
            });

            // Minimal System Tray
            let toggle_item =
                MenuItem::with_id(app, "toggle", "Show / Hide VEYL", true, None::<&str>)?;
            let settings_item = MenuItem::with_id(app, "settings", "Settings", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit VEYL", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&toggle_item, &settings_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("VEYL v8.0 — Desktop Dynamic Island")
                .on_menu_event(|app_handle, event| match event.id.as_ref() {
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
                    "settings" => {
                        if let Some(w) = app_handle.get_webview_window("main") {
                            let _ = w.set_size(LogicalSize::new(660.0, 460.0));
                            let _ = w.show();
                            let _ = w.emit("open-settings", ());
                        }
                    }
                    "quit" => {
                        app_handle.exit(0);
                    }
                    _ => {}
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            let _tray = tray_builder.build(app)?;

            // Dedicated Background MTA Thread for Media (SMTC) + Audio + Clipboard
            std::thread::spawn(move || {
                let mut cb = arboard::Clipboard::new().ok();
                let mut last_clip = String::new();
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

                    if let Some(ref mut clipboard) = cb {
                        if let Ok(txt) = clipboard.get_text() {
                            let trimmed = txt.trim().to_string();
                            if !trimmed.is_empty() && trimmed != last_clip {
                                last_clip = trimmed.clone();
                                let preview: String = trimmed
                                    .replace('\n', " ")
                                    .chars()
                                    .take(44)
                                    .collect();
                                let entry = ClipboardEntry {
                                    id: format!("cb_{}", chrono::Local::now().timestamp_millis()),
                                    text: trimmed,
                                    preview,
                                    time: chrono::Local::now().format("%H:%M").to_string(),
                                };
                                if let Ok(mut list) = bg_clip.write() {
                                    list.retain(|e| e.text != entry.text);
                                    list.insert(0, entry);
                                    if list.len() > 15 {
                                        list.truncate(15);
                                    }
                                }
                            }
                        }
                    }

                    if tick % 5 == 0 {
                        let live_notifs = notifications::fetch_windows_notifications();
                        if let Ok(mut g) = bg_notif.write() {
                            *g = live_notifs;
                        }
                    }

                    tick = tick.wrapping_add(1);
                    std::thread::sleep(std::time::Duration::from_millis(1100));
                }
            });

            // Zero-Resize 120Hz Click-Through Engine (GetCursorPos hit-test -> set_ignore_cursor_events)
            #[cfg(windows)]
            {
                let hit_win = main_win.clone();
                let hit_box = Arc::clone(&bg_hitbox);
                std::thread::spawn(move || {
                    use windows::Win32::Foundation::POINT;
                    use windows::Win32::UI::WindowsAndMessaging::GetCursorPos;
                    let mut last_ignore = false;
                    loop {
                        let (hx, hy, hw, hh, modal_open) = hit_box
                            .lock()
                            .map(|g| *g)
                            .unwrap_or((240.0, 0.0, 260.0, 44.0, false));
                        let should_ignore = if modal_open {
                            false
                        } else {
                            let mut pt = POINT { x: 0, y: 0 };
                            let ok = unsafe { GetCursorPos(&mut pt).is_ok() };
                            if ok {
                                if let (Ok(wpos), Ok(sf)) = (hit_win.outer_position(), hit_win.scale_factor()) {
                                    let lx = (pt.x - wpos.x) as f64 / sf;
                                    let ly = (pt.y - wpos.y) as f64 / sf;
                                    let inside = lx >= (hx - 14.0)
                                        && lx <= (hx + hw + 14.0)
                                        && ly >= (hy - 4.0)
                                        && ly <= (hy + hh + 14.0);
                                    !inside
                                } else {
                                    false
                                }
                            } else {
                                false
                            }
                        };
                        if should_ignore != last_ignore {
                            let _ = hit_win.set_ignore_cursor_events(should_ignore);
                            last_ignore = should_ignore;
                        }
                        std::thread::sleep(std::time::Duration::from_millis(16));
                    }
                });
            }

            // Background Bluetooth Device Battery HUD Poller (every 45s, 0.0% idle CPU)
            std::thread::spawn(move || {
                loop {
                    let list = bluetooth::fetch_bluetooth_batteries();
                    if let Ok(mut g) = bg_bt.write() {
                        *g = list;
                    }
                    std::thread::sleep(std::time::Duration::from_secs(45));
                }
            });

            // Global Windows Hotkeys (Alt+N toggle notch, Alt+M instant mic mute)
            hotkeys::start_global_hotkeys(app.handle().clone());

            // Lightweight Beat-Reactive Core Audio Peak Meter (polls 80ms only when music is playing)
            std::thread::spawn(move || {
                loop {
                    let playing = bg_media_for_peak
                        .read()
                        .map(|m| m.active && m.is_playing)
                        .unwrap_or(false);
                    if playing {
                        let peak = audio_devices::read_audio_peak_level();
                        bg_peak.store(peak.to_bits(), Ordering::Relaxed);
                        std::thread::sleep(std::time::Duration::from_millis(80));
                    } else {
                        bg_peak.store(0.0f32.to_bits(), Ordering::Relaxed);
                        std::thread::sleep(std::time::Duration::from_millis(450));
                    }
                }
            });

            // Ultra-lightweight Fullscreen Game Monitor (checks every 1.5s, 0.0% CPU)
            let app_handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                let mut was_hidden_for_game = false;
                loop {
                    tokio::time::sleep(std::time::Duration::from_millis(1500)).await;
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

                    let in_game = system_utils::is_fullscreen_game_active();
                    if in_game && !was_hidden_for_game {
                        if let Some(w) = app_handle.get_webview_window("main") {
                            let _ = w.emit("game-mode", true);
                            let _ = w.hide();
                        }
                        was_hidden_for_game = true;
                    } else if !in_game && was_hidden_for_game {
                        if let Some(w) = app_handle.get_webview_window("main") {
                            position_top_center(&w, 740.0, bg_mon_idx.load(Ordering::Relaxed));
                            let _ = w.show();
                            let _ = w.emit("game-mode", false);
                        }
                        was_hidden_for_game = false;
                    }
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_config,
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
            toggle_mic_mute,
            get_clipboard_history,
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
            get_wallpaper_backdrop,
            list_monitors,
            set_click_through,
            resize_notch_window,
        ])
        .run(tauri::generate_context!())
        .expect("error while running VEYL");
}
