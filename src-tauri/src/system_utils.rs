use serde::Serialize;
use std::process::Command;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioState {
    pub volume: u8,
    pub speaker_muted: bool,
    pub mic_muted: bool,
}

impl Default for AudioState {
    fn default() -> Self {
        Self {
            volume: 68,
            speaker_muted: false,
            mic_muted: false,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CalendarEvent {
    pub title: String,
    pub time: String,
    pub date_iso: String,
}

/// Returns true if a fullscreen Direct3D/Vulkan game (such as Valorant) or presentation is active.
/// Uses Microsoft's official `SHQueryUserNotificationState` Win32 API (100% Vanguard-safe).
#[cfg(windows)]
pub fn is_fullscreen_game_active() -> bool {
    use windows::Win32::UI::Shell::{
        SHQueryUserNotificationState, QUNS_BUSY, QUNS_RUNNING_D3D_FULL_SCREEN,
    };

    unsafe {
        match SHQueryUserNotificationState() {
            Ok(state) => state == QUNS_RUNNING_D3D_FULL_SCREEN || state == QUNS_BUSY,
            Err(_) => false,
        }
    }
}

#[cfg(not(windows))]
pub fn is_fullscreen_game_active() -> bool {
    false
}

/// Reads master volume, speaker mute state, and default microphone mute state via Core Audio.
#[cfg(windows)]
pub fn get_audio_state() -> AudioState {
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{
        eCapture, eMultimedia, eRender, IMMDeviceEnumerator, MMDeviceEnumerator,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED,
    };

    let mut state = AudioState::default();
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let enumerator: IMMDeviceEnumerator =
            match CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL) {
                Ok(e) => e,
                Err(_) => return state,
            };

        if let Ok(device) = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia) {
            if let Ok(endpoint) = device.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None) {
                if let Ok(v) = endpoint.GetMasterVolumeLevelScalar() {
                    state.volume = (v * 100.0).round().clamp(0.0, 100.0) as u8;
                }
                if let Ok(m) = endpoint.GetMute() {
                    state.speaker_muted = m.as_bool();
                }
            }
        }

        if let Ok(mic_dev) = enumerator.GetDefaultAudioEndpoint(eCapture, eMultimedia) {
            if let Ok(mic_ep) = mic_dev.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None) {
                if let Ok(m) = mic_ep.GetMute() {
                    state.mic_muted = m.as_bool();
                }
            }
        }
    }
    state
}

#[cfg(not(windows))]
pub fn get_audio_state() -> AudioState {
    AudioState::default()
}

/// Sets master system volume (0–100) using Windows Core Audio.
#[cfg(windows)]
pub fn set_system_volume(percent: u8) -> Result<(), String> {
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{eMultimedia, eRender, IMMDeviceEnumerator, MMDeviceEnumerator};
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED,
    };

    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).map_err(|e| e.to_string())?;
        let device = enumerator
            .GetDefaultAudioEndpoint(eRender, eMultimedia)
            .map_err(|e| e.to_string())?;
        let endpoint: IAudioEndpointVolume = device
            .Activate(CLSCTX_ALL, None)
            .map_err(|e| e.to_string())?;
        let scalar = (percent.min(100) as f32) / 100.0;
        endpoint
            .SetMasterVolumeLevelScalar(scalar, std::ptr::null())
            .map_err(|e| e.to_string())
    }
}

#[cfg(not(windows))]
pub fn set_system_volume(_percent: u8) -> Result<(), String> {
    Ok(())
}

/// Toggles mute on default speaker (capture = false) or default microphone (capture = true).
#[cfg(windows)]
pub fn toggle_audio_mute(capture: bool) -> Result<bool, String> {
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{
        eCapture, eMultimedia, eRender, IMMDeviceEnumerator, MMDeviceEnumerator,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED,
    };

    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).map_err(|e| e.to_string())?;
        let flow = if capture { eCapture } else { eRender };
        let device = enumerator
            .GetDefaultAudioEndpoint(flow, eMultimedia)
            .map_err(|e| e.to_string())?;
        let endpoint: IAudioEndpointVolume = device
            .Activate(CLSCTX_ALL, None)
            .map_err(|e| e.to_string())?;
        let current = endpoint.GetMute().map(|b| b.as_bool()).unwrap_or(false);
        let next = !current;
        endpoint
            .SetMute(next, std::ptr::null())
            .map_err(|e| e.to_string())?;
        Ok(next)
    }
}

#[cfg(not(windows))]
pub fn toggle_audio_mute(_capture: bool) -> Result<bool, String> {
    Ok(false)
}

/// Writes text back to the system clipboard safely via arboard.
pub fn set_clipboard_text(text: &str) -> Result<(), String> {
    let mut cb = arboard::Clipboard::new().map_err(|e| e.to_string())?;
    cb.set_text(text.to_string()).map_err(|e| e.to_string())
}

/// Fetches and parses a Google Calendar / standard RFC 5545 `.ics` feed.
pub async fn fetch_ics_events(url: &str) -> Vec<CalendarEvent> {
    let trimmed = url.trim();
    if trimmed.is_empty() || (!trimmed.starts_with("http://") && !trimmed.starts_with("https://")) {
        return vec![];
    }

    let client = match reqwest::Client::builder()
        .user_agent("VEYL/8.0")
        .timeout(std::time::Duration::from_secs(6))
        .build()
    {
        Ok(c) => c,
        Err(_) => return vec![],
    };

    let body = match client.get(trimmed).send().await {
        Ok(r) if r.status().is_success() => r.text().await.unwrap_or_default(),
        _ => return vec![],
    };

    let today_iso = chrono::Local::now().format("%Y-%m-%d").to_string();
    let mut events = Vec::new();
    let mut in_event = false;
    let mut summary = String::new();
    let mut date_iso = String::new();
    let mut time_hhmm = String::from("All day");

    for raw_line in body.lines() {
        let line = raw_line.trim();
        if line == "BEGIN:VEVENT" {
            in_event = true;
            summary.clear();
            date_iso.clear();
            time_hhmm = "All day".to_string();
        } else if line == "END:VEVENT" {
            if in_event && !summary.is_empty() && !date_iso.is_empty() && date_iso >= today_iso {
                events.push(CalendarEvent {
                    title: summary.clone(),
                    time: time_hhmm.clone(),
                    date_iso: date_iso.clone(),
                });
            }
            in_event = false;
        } else if in_event {
            if let Some(rest) = line.strip_prefix("SUMMARY:") {
                summary = rest.replace("\\,", ",").replace("\\n", " ").trim().to_string();
            } else if line.starts_with("DTSTART") {
                if let Some((_, val)) = line.split_once(':') {
                    let clean = val.trim();
                    if clean.len() >= 8 {
                        let y = &clean[0..4];
                        let m = &clean[4..6];
                        let d = &clean[6..8];
                        date_iso = format!("{}-{}-{}", y, m, d);
                        if let Some(t_idx) = clean.find('T') {
                            let t_part = &clean[t_idx + 1..];
                            if t_part.len() >= 4 {
                                time_hhmm = format!("{}:{}", &t_part[0..2], &t_part[2..4]);
                            }
                        }
                    }
                }
            }
        }
    }

    events.sort_by(|a, b| a.date_iso.cmp(&b.date_iso).then_with(|| a.time.cmp(&b.time)));
    events.truncate(8);
    events
}

/// Registers or removes an instant zero-delay Windows Task Scheduler logon task.
pub fn set_instant_startup(enabled: bool) -> Result<String, String> {
    #[cfg(windows)]
    {
        if enabled {
            let exe = std::env::current_exe().map_err(|e| e.to_string())?;
            let exe_str = exe.to_string_lossy().to_string();
            let status = Command::new("schtasks")
                .args([
                    "/Create",
                    "/TN",
                    "VEYL_InstantLogon",
                    "/TR",
                    &format!("\"{}\"", exe_str),
                    "/SC",
                    "ONLOGON",
                    "/RL",
                    "HIGHEST",
                    "/F",
                ])
                .status()
                .map_err(|e| e.to_string())?;
            if status.success() {
                Ok("Instant startup enabled via Windows Task Scheduler.".to_string())
            } else {
                Err("Could not register Task Scheduler task (try running once as Administrator).".to_string())
            }
        } else {
            let _ = Command::new("schtasks")
                .args(["/Delete", "/TN", "VEYL_InstantLogon", "/F"])
                .status();
            Ok("Instant startup disabled.".to_string())
        }
    }
    #[cfg(not(windows))]
    {
        let _ = (enabled, Command::new("true"));
        Ok("Startup toggle saved.".to_string())
    }
}

/// Reads the current Windows desktop wallpaper (`TranscodedWallpaper`), downscales + Gaussian-blurs
/// it in pure Rust, and returns a lightweight base64 JPEG data URL for true Liquid Glass refraction.
pub fn get_blurred_wallpaper_data_url() -> Option<String> {
    use base64::{engine::general_purpose::STANDARD, Engine as _};
    use std::io::Cursor;

    let path = dirs::config_dir()?
        .join("Microsoft")
        .join("Windows")
        .join("Themes")
        .join("TranscodedWallpaper");
    if !path.exists() {
        return None;
    }

    let img = image::open(&path).ok()?;
    let small = img.resize(480, 270, image::imageops::FilterType::Triangle);
    let blurred = small.blur(10.0);
    let mut buf: Vec<u8> = Vec::new();
    blurred
        .write_to(&mut Cursor::new(&mut buf), image::ImageFormat::Jpeg)
        .ok()?;
    if buf.is_empty() {
        return None;
    }
    Some(format!("data:image/jpeg;base64,{}", STANDARD.encode(&buf)))
}
