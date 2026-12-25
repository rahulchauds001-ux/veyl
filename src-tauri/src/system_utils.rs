use serde::Serialize;
use std::process::Command;
use std::sync::Mutex;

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

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WallpaperBackdrop {
    pub data_url: String,
    pub accent_hex: String,
}

static SAVED_POWER_GUID: Mutex<Option<String>> = Mutex::new(None);

const KNOWN_GAMES: &[(&str, &str)] = &[
    ("valorant-win64-shipping.exe", "Valorant"),
    ("cs2.exe", "Counter-Strike 2"),
    ("r5apex.exe", "Apex Legends"),
    ("fortniteclient-win64-shipping.exe", "Fortnite"),
    ("gta5.exe", "GTA V"),
    ("overwatch.exe", "Overwatch 2"),
    ("league of legends.exe", "League of Legends"),
    ("cyberpunk2077.exe", "Cyberpunk 2077"),
    ("eldenring.exe", "Elden Ring"),
    ("dota2.exe", "Dota 2"),
    ("tslgame.exe", "PUBG"),
    ("cod.exe", "Call of Duty"),
    ("rocketleague.exe", "Rocket League"),
    ("rainbow six.exe", "Rainbow Six Siege"),
    ("rainbowsix.exe", "Rainbow Six Siege"),
    ("genshinimpact.exe", "Genshin Impact"),
    ("minecraft.windows.exe", "Minecraft"),
];

pub fn detect_running_game() -> Option<String> {
    let mut sys = sysinfo::System::new();
    sys.refresh_processes_specifics(
        sysinfo::ProcessesToUpdate::All,
        sysinfo::ProcessRefreshKind::new(),
    );
    for proc_ in sys.processes().values() {
        let lower = proc_.name().to_string_lossy().to_ascii_lowercase();
        for (exe, label) in KNOWN_GAMES {
            if lower == *exe {
                return Some((*label).to_string());
            }
        }
    }
    None
}

#[cfg(windows)]
pub fn desktop_state() -> Option<(bool, bool)> {
    use windows::Win32::UI::Shell::{
        SHQueryUserNotificationState, QUNS_PRESENTATION_MODE, QUNS_RUNNING_D3D_FULL_SCREEN,
    };
    unsafe { SHQueryUserNotificationState() }.ok().map(|s| {
        let d3d_fullscreen = s == QUNS_RUNNING_D3D_FULL_SCREEN;
        let presentation = s == QUNS_PRESENTATION_MODE;
        (d3d_fullscreen, presentation)
    })
}

#[cfg(not(windows))]
pub fn desktop_state() -> Option<(bool, bool)> {
    Some((false, false))
}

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

#[cfg(windows)]
pub fn toggle_audio_mute(capture: bool) -> Result<bool, String> {
    set_endpoint_mute(capture, None)
}

#[cfg(windows)]
pub fn set_endpoint_mute(capture: bool, desired: Option<bool>) -> Result<bool, String> {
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
        let next = desired.unwrap_or(!current);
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

#[cfg(not(windows))]
pub fn set_endpoint_mute(_capture: bool, desired: Option<bool>) -> Result<bool, String> {
    Ok(desired.unwrap_or(false))
}

pub fn set_clipboard_text(text: &str) -> Result<(), String> {
    let mut cb = arboard::Clipboard::new().map_err(|e| e.to_string())?;
    cb.set_text(text.to_string()).map_err(|e| e.to_string())
}

pub fn get_clipboard_text() -> Option<String> {
    let mut cb = arboard::Clipboard::new().ok()?;
    cb.get_text().ok()
}

pub async fn fetch_ics_events(url: &str) -> Vec<CalendarEvent> {
    let trimmed = url.trim();
    if trimmed.is_empty() || (!trimmed.starts_with("http://") && !trimmed.starts_with("https://")) {
        return vec![];
    }

    let client = match reqwest::Client::builder()
        .user_agent("VEYL/5.0.0")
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
    events.truncate(16);
    events
}

pub fn set_instant_startup(enabled: bool) -> Result<String, String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        const RUN_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";

        if !enabled {
            let _ = Command::new("schtasks")
                .args(["/Delete", "/TN", "VEYL_InstantLogon", "/F"])
                .creation_flags(CREATE_NO_WINDOW)
                .output();
            let _ = Command::new("reg")
                .args(["delete", RUN_KEY, "/v", "VEYL", "/f"])
                .creation_flags(CREATE_NO_WINDOW)
                .status();
            return Ok("Instant startup disabled.".to_string());
        }

        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let exe_str = exe.to_string_lossy().into_owned();
        let exe_quoted = format!("\"{}\"", exe_str);

        let ps = format!(
            "$ErrorActionPreference='Stop'; \
             $a = New-ScheduledTaskAction -Execute '{}'; \
             $t = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME; \
             $s = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Seconds 0) -Priority 4; \
             Register-ScheduledTask -TaskName 'VEYL_InstantLogon' -Action $a -Trigger $t -Settings $s -Force | Out-Null",
            exe_str.replace('\'', "''")
        );
        let task_ok = Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", &ps])
            .creation_flags(CREATE_NO_WINDOW)
            .status()
            .is_ok_and(|s| s.success());

        if task_ok {
            let _ = Command::new("reg")
                .args(["delete", RUN_KEY, "/v", "VEYL", "/f"])
                .creation_flags(CREATE_NO_WINDOW)
                .output();
            return Ok("Instant zero-delay logon startup enabled (Task Scheduler).".to_string());
        }

        let status = Command::new("reg")
            .args(["add", RUN_KEY, "/v", "VEYL", "/t", "REG_SZ", "/d", &exe_quoted, "/f"])
            .creation_flags(CREATE_NO_WINDOW)
            .status()
            .map_err(|e| e.to_string())?;
        if status.success() {
            Ok("Instant startup enabled via Windows Startup Registry.".to_string())
        } else {
            Err("Could not register Windows startup entry.".to_string())
        }
    }
    #[cfg(not(windows))]
    {
        let _ = (enabled, Command::new("true"));
        Ok("Startup toggle saved.".to_string())
    }
}

pub fn get_blurred_wallpaper_backdrop() -> Option<WallpaperBackdrop> {
    use base64::{engine::general_purpose::STANDARD, Engine as _};
    use std::io::Cursor;

    let path = dirs::config_dir()?
        .join("Microsoft")
        .join("Windows")
        .join("Themes")
        .join("TranscodedWallpaper");
    if !path.is_file() {
        return None;
    }

    let raw_bytes = std::fs::read(&path).ok()?;
    if raw_bytes.is_empty() {
        return None;
    }
    let img = image::load_from_memory(&raw_bytes).ok()?;
    let small = img.resize(480, 270, image::imageops::FilterType::Triangle);

    let rgb = small.to_rgb8();
    let (mut r_sum, mut g_sum, mut b_sum, mut cnt) = (0u64, 0u64, 0u64, 0u64);
    let max_y = (rgb.height() / 3).max(1);
    for y in (0..max_y).step_by(3) {
        for x in (0..rgb.width()).step_by(6) {
            let p = rgb.get_pixel(x, y);
            r_sum += p[0] as u64;
            g_sum += p[1] as u64;
            b_sum += p[2] as u64;
            cnt += 1;
        }
    }
    let accent_hex = if cnt > 0 {
        format!(
            "#{:02x}{:02x}{:02x}",
            (r_sum / cnt) as u8,
            (g_sum / cnt) as u8,
            (b_sum / cnt) as u8
        )
    } else {
        "#1e3a8a".to_string()
    };

    let blurred = small.blur(12.0);
    let mut buf: Vec<u8> = Vec::new();
    blurred
        .write_to(&mut Cursor::new(&mut buf), image::ImageFormat::Jpeg)
        .ok()?;
    if buf.is_empty() {
        return None;
    }
    Some(WallpaperBackdrop {
        data_url: format!("data:image/jpeg;base64,{}", STANDARD.encode(&buf)),
        accent_hex,
    })
}

pub fn get_blurred_wallpaper_data_url() -> Option<String> {
    get_blurred_wallpaper_backdrop().map(|b| b.data_url)
}

static LAST_INPUT_DW: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);
static LAST_INPUT_CHANGED_EPOCH: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

pub fn get_user_idle_seconds() -> u64 {
    let now_sec = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    #[cfg(windows)]
    {
        use std::sync::atomic::Ordering;
        use windows::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
        unsafe {
            let mut lii = LASTINPUTINFO {
                cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32,
                dwTime: 0,
            };
            if GetLastInputInfo(&mut lii).as_bool() {
                let prev_dw = LAST_INPUT_DW.load(Ordering::Relaxed);
                if lii.dwTime != prev_dw || prev_dw == 0 {
                    LAST_INPUT_DW.store(lii.dwTime, Ordering::Relaxed);
                    LAST_INPUT_CHANGED_EPOCH.store(now_sec, Ordering::Relaxed);
                    return 0;
                }
                let changed_at = LAST_INPUT_CHANGED_EPOCH.load(Ordering::Relaxed);
                return now_sec.saturating_sub(changed_at);
            }
        }
    }
    0
}

#[cfg(windows)]
fn get_active_power_guid() -> Option<String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x08000000;
    let out = Command::new("powercfg")
        .args(["/getactivescheme"])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout);
    for token in text.split_whitespace() {
        if token.len() == 36 && token.chars().filter(|&c| c == '-').count() == 4 {
            return Some(token.to_string());
        }
    }
    None
}

pub fn activate_game_boost(_whitelist: &[String]) -> Result<String, String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        const HIGH_PERF_GUID: &str = "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c";

        if let Ok(mut saved) = SAVED_POWER_GUID.lock() {
            if saved.is_none() {
                *saved = get_active_power_guid();
            }
        }

        let out = Command::new("powercfg")
            .args(["/setactive", HIGH_PERF_GUID])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| format!("Power plan command failed: {e}"))?;

        if out.status.success() {
            return Ok("Safe Boost active · High Performance power plan · Apps untouched".to_string());
        }
        return Ok("Safe Gaming mode active · VEYL background polling & AI paused (Windows Modern Standby manages power plan)".to_string());
    }
    #[cfg(not(windows))]
    Ok("Safe Gaming mode active".to_string())
}

pub fn restore_original_power() -> String {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let guid = SAVED_POWER_GUID.lock().ok().and_then(|mut g| g.take());
        if let Some(original) = guid {
            let ok = Command::new("powercfg")
                .args(["/setactive", &original])
                .creation_flags(CREATE_NO_WINDOW)
                .status()
                .is_ok_and(|s| s.success());
            if ok {
                return "Original power plan restored".to_string();
            }
        }
    }
    "Normal mode restored".to_string()
}

pub fn set_keep_awake(enabled: bool) -> bool {
    #[cfg(windows)]
    {
        use windows::Win32::System::Power::{
            SetThreadExecutionState, ES_CONTINUOUS, ES_DISPLAY_REQUIRED, ES_SYSTEM_REQUIRED,
        };
        unsafe {
            if enabled {
                SetThreadExecutionState(ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED);
            } else {
                SetThreadExecutionState(ES_CONTINUOUS);
            }
        }
    }
    enabled
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct UsbDriveInfo {
    pub letter: String,
    pub path: String,
    pub free_gb: String,
    pub total_gb: String,
}

pub fn scan_removable_drives() -> Vec<UsbDriveInfo> {
    let mut out = Vec::new();
    #[cfg(windows)]
    {
        use std::os::windows::ffi::OsStrExt;
        use windows::core::PCWSTR;
        use windows::Win32::Storage::FileSystem::{
            GetDiskFreeSpaceExW, GetDriveTypeW, GetLogicalDrives,
        };
        const DRIVE_REMOVABLE: u32 = 2;

        unsafe {
            let mask = GetLogicalDrives();
            for i in 0..26u32 {
                if (mask & (1 << i)) == 0 {
                    continue;
                }
                let letter_char = (b'A' + i as u8) as char;
                let root = format!("{}:\\", letter_char);
                let wide: Vec<u16> = std::ffi::OsStr::new(&root)
                    .encode_wide()
                    .chain(std::iter::once(0))
                    .collect();
                if GetDriveTypeW(PCWSTR(wide.as_ptr())) == DRIVE_REMOVABLE {
                    let mut free_avail = 0u64;
                    let mut total_bytes = 0u64;
                    let mut total_free = 0u64;
                    let _ = GetDiskFreeSpaceExW(
                        PCWSTR(wide.as_ptr()),
                        Some(&mut free_avail),
                        Some(&mut total_bytes),
                        Some(&mut total_free),
                    );
                    let free_gb = format!("{:.1} GB", (free_avail as f64) / 1_073_741_824.0);
                    let total_gb = format!("{:.1} GB", (total_bytes as f64) / 1_073_741_824.0);
                    out.push(UsbDriveInfo {
                        letter: format!("{}:", letter_char),
                        path: root,
                        free_gb,
                        total_gb,
                    });
                }
            }
        }
    }
    out
}

pub fn eject_drive(letter: &str) -> Result<String, String> {
    let clean = letter.trim().trim_end_matches(['\\', '/']);
    let drive_arg = if clean.ends_with(':') {
        clean.to_string()
    } else {
        format!("{}:", clean)
    };
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let ps = format!(
            "(New-Object -comObject Shell.Application).Namespace(17).ParseName('{}').InvokeVerb('Eject')",
            drive_arg.replace('\'', "")
        );
        let status = Command::new("powershell")
            .args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", &ps])
            .creation_flags(CREATE_NO_WINDOW)
            .status()
            .map_err(|e| e.to_string())?;
        if status.success() {
            return Ok(format!("Safely ejected {}", drive_arg));
        }
        return Err(format!("Could not eject {} (in use)", drive_arg));
    }
    #[cfg(not(windows))]
    Ok(format!("Ejected {}", drive_arg))
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadProgress {
    pub file_name: String,
    pub size_mb: f64,
}

pub fn get_active_download_progress() -> Option<DownloadProgress> {
    let dl_dir = dirs::download_dir()?;
    let entries = std::fs::read_dir(&dl_dir).ok()?;
    let now = std::time::SystemTime::now();
    let mut best: Option<(std::time::SystemTime, String, u64)> = None;

    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        let lower = name.to_lowercase();
        if !(lower.ends_with(".crdownload")
            || lower.ends_with(".part")
            || lower.ends_with(".opdownload"))
        {
            continue;
        }
        if let Ok(meta) = entry.metadata() {
            let modified = meta.modified().unwrap_or(std::time::UNIX_EPOCH);
            let age_secs = now.duration_since(modified).map(|d| d.as_secs()).unwrap_or(999);
            if age_secs <= 20 && meta.len() > 0 {
                if best.as_ref().map(|b| modified > b.0).unwrap_or(true) {
                    let clean_name = name
                        .trim_end_matches(".crdownload")
                        .trim_end_matches(".part")
                        .trim_end_matches(".opdownload")
                        .to_string();
                    best = Some((modified, clean_name, meta.len()));
                }
            }
        }
    }

    best.map(|(_, file_name, bytes)| DownloadProgress {
        file_name,
        size_mb: ((bytes as f64) / 1_048_576.0 * 10.0).round() / 10.0,
    })
}
