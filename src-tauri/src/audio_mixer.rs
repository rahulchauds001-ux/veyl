use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppAudioSession {
    pub pid: u32,
    pub name: String,
    pub volume: u8,
    pub muted: bool,
}

fn clean_app_name(raw_exe: &str) -> String {
    let base = raw_exe
        .trim_end_matches(".exe")
        .trim_end_matches(".EXE")
        .trim();
    let lower = base.to_lowercase();
    if lower.contains("valorant") {
        return "Valorant".to_string();
    }
    if lower == "brave" {
        return "Brave".to_string();
    }
    if lower == "chrome" {
        return "Chrome".to_string();
    }
    if lower == "msedge" {
        return "Edge".to_string();
    }
    if lower == "firefox" {
        return "Firefox".to_string();
    }
    if lower == "spotify" {
        return "Spotify".to_string();
    }
    if lower == "discord" {
        return "Discord".to_string();
    }
    if lower == "vlc" {
        return "VLC".to_string();
    }
    if base.is_empty() {
        return "App".to_string();
    }
    let mut chars = base.chars();
    match chars.next() {
        Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
        None => "App".to_string(),
    }
}

/// Lists active per-app Windows Core Audio sessions (Brave, Spotify, Discord, Valorant, etc.).
#[cfg(windows)]
pub fn list_app_sessions() -> Result<Vec<AppAudioSession>, String> {
    use std::collections::HashMap;
    use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System};
    use windows::core::Interface;
    use windows::Win32::Foundation::S_OK;
    use windows::Win32::Media::Audio::{
        eMultimedia, eRender, IAudioSessionControl2, IAudioSessionManager2, IMMDeviceEnumerator,
        ISimpleAudioVolume, MMDeviceEnumerator,
    };
    use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED};

    let mut sys = System::new();
    sys.refresh_processes_specifics(ProcessesToUpdate::All, ProcessRefreshKind::new());

    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).map_err(|e| e.to_string())?;
        let device = enumerator
            .GetDefaultAudioEndpoint(eRender, eMultimedia)
            .map_err(|e| e.to_string())?;
        let manager: IAudioSessionManager2 = device
            .Activate(CLSCTX_ALL, None)
            .map_err(|e| e.to_string())?;
        let sessions = manager.GetSessionEnumerator().map_err(|e| e.to_string())?;
        let count = sessions.GetCount().map_err(|e| e.to_string())?;

        let mut by_pid: HashMap<u32, AppAudioSession> = HashMap::new();
        for i in 0..count {
            let Ok(ctrl) = sessions.GetSession(i) else {
                continue;
            };
            let Ok(ctrl2): Result<IAudioSessionControl2, _> = ctrl.cast() else {
                continue;
            };
            if ctrl2.IsSystemSoundsSession() == S_OK {
                continue;
            }
            let Ok(pid) = ctrl2.GetProcessId() else {
                continue;
            };
            if pid == 0 {
                continue;
            }
            let Ok(vol_ctrl): Result<ISimpleAudioVolume, _> = ctrl.cast() else {
                continue;
            };
            let vol = (vol_ctrl.GetMasterVolume().unwrap_or(1.0) * 100.0).round() as u8;
            let muted = vol_ctrl.GetMute().map(|b| b.as_bool()).unwrap_or(false);

            let exe_name = sys
                .process(Pid::from_u32(pid))
                .map(|p| p.name().to_string_lossy().into_owned())
                .unwrap_or_default();
            if exe_name.is_empty() {
                continue;
            }
            let name = clean_app_name(&exe_name);
            by_pid.entry(pid).or_insert(AppAudioSession {
                pid,
                name,
                volume: vol.min(100),
                muted,
            });
        }

        let mut list: Vec<AppAudioSession> = by_pid.into_values().collect();
        list.sort_by(|a, b| a.name.cmp(&b.name));
        Ok(list)
    }
}

#[cfg(not(windows))]
pub fn list_app_sessions() -> Result<Vec<AppAudioSession>, String> {
    Ok(vec![
        AppAudioSession { pid: 1001, name: "Brave".into(), volume: 85, muted: false },
        AppAudioSession { pid: 1002, name: "Discord".into(), volume: 70, muted: false },
        AppAudioSession { pid: 1003, name: "Spotify".into(), volume: 60, muted: false },
        AppAudioSession { pid: 1004, name: "Valorant".into(), volume: 50, muted: false },
    ])
}

/// Sets the master volume (0..=100) or mute state for a specific application PID.
#[cfg(windows)]
pub fn set_app_session_audio(pid: u32, volume: Option<u8>, muted: Option<bool>) -> Result<(), String> {
    use windows::core::Interface;
    use windows::Win32::Foundation::S_OK;
    use windows::Win32::Media::Audio::{
        eMultimedia, eRender, IAudioSessionControl2, IAudioSessionManager2, IMMDeviceEnumerator,
        ISimpleAudioVolume, MMDeviceEnumerator,
    };
    use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED};

    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).map_err(|e| e.to_string())?;
        let device = enumerator
            .GetDefaultAudioEndpoint(eRender, eMultimedia)
            .map_err(|e| e.to_string())?;
        let manager: IAudioSessionManager2 = device
            .Activate(CLSCTX_ALL, None)
            .map_err(|e| e.to_string())?;
        let sessions = manager.GetSessionEnumerator().map_err(|e| e.to_string())?;
        let count = sessions.GetCount().map_err(|e| e.to_string())?;

        for i in 0..count {
            let Ok(ctrl) = sessions.GetSession(i) else {
                continue;
            };
            let Ok(ctrl2): Result<IAudioSessionControl2, _> = ctrl.cast() else {
                continue;
            };
            if ctrl2.GetProcessId().unwrap_or(0) != pid {
                continue;
            }
            if let Ok(vol_ctrl) = ctrl.cast::<ISimpleAudioVolume>() {
                if let Some(v) = volume {
                    let level = (v.min(100) as f32) / 100.0;
                    let _ = vol_ctrl.SetMasterVolume(level, std::ptr::null());
                }
                if let Some(m) = muted {
                    let _ = vol_ctrl.SetMute(m, std::ptr::null());
                }
            }
        }
        Ok(())
    }
}

#[cfg(not(windows))]
pub fn set_app_session_audio(_pid: u32, _volume: Option<u8>, _muted: Option<bool>) -> Result<(), String> {
    Ok(())
}
