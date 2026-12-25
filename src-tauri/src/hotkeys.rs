use tauri::{AppHandle, Emitter, Manager};

/// Starts a lightweight background message-pump thread listening for global Windows hotkeys:
/// - `Alt + K`: Open the command bar
/// - `Alt + N`: Toggle / expand or collapse VEYL
/// - `Alt + M`: Instant global Microphone Mute / Unmute
/// - `Alt + B`: 1-Click Quick Mute + Pause Media
#[cfg(windows)]
pub fn start_global_hotkeys(app: AppHandle) {
    use windows::Win32::UI::Input::KeyboardAndMouse::{RegisterHotKey, MOD_ALT, MOD_NOREPEAT};
    use windows::Win32::UI::WindowsAndMessaging::{GetMessageW, MSG, WM_HOTKEY};

    const HK_TOGGLE_NOTCH: i32 = 101;
    const HK_MIC_MUTE: i32 = 102;
    const HK_QUICK_MUTE_PAUSE: i32 = 103;
    const HK_COMMANDS: i32 = 104;
    const VK_N: u32 = 0x4E;
    const VK_M: u32 = 0x4D;
    const VK_B: u32 = 0x42;

    std::thread::spawn(move || unsafe {
        let _ = RegisterHotKey(None, HK_TOGGLE_NOTCH, MOD_ALT | MOD_NOREPEAT, VK_N);
        let _ = RegisterHotKey(None, HK_MIC_MUTE, MOD_ALT | MOD_NOREPEAT, VK_M);
        let _ = RegisterHotKey(None, HK_QUICK_MUTE_PAUSE, MOD_ALT | MOD_NOREPEAT, VK_B);

        let registered = RegisterHotKey(None, HK_COMMANDS, MOD_ALT | MOD_NOREPEAT, 0x4B).is_ok();
        crate::command_bar::HOTKEY.store(registered, std::sync::atomic::Ordering::Relaxed);
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, None, 0, 0).as_bool() {
            if msg.message == WM_HOTKEY {
                match msg.wParam.0 as i32 {
                    HK_COMMANDS => {
                        if let Some(w) = app.get_webview_window("main") {
                            if w.is_visible().unwrap_or(false) {
                                let _ = w.set_focus();
                                let _ = w.emit("hotkey-commands", ());
                            }
                        }
                    }
                    HK_TOGGLE_NOTCH => {
                        if let Some(w) = app.get_webview_window("main") {
                            if w.is_visible().unwrap_or(false) {
                                let _ = w.set_focus();
                                let _ = w.emit("hotkey-toggle-notch", ());
                            }
                        }
                    }
                    HK_MIC_MUTE => {
                        if let Ok(muted) = crate::system_utils::toggle_audio_mute(true) {
                            let _ = app.emit("hotkey-mic-muted", muted);
                        }
                    }
                    HK_QUICK_MUTE_PAUSE => {
                        let muted = crate::system_utils::toggle_audio_mute(false).unwrap_or(true);
                        if muted {
                            let m = crate::media::get_current_media();
                            if m.active && m.is_playing {
                                let _ = crate::media::send_media_command("pause");
                            }
                        }
                        let _ = app.emit("hotkey-quick-mute-pause", muted);
                    }
                    _ => {}
                }
            }
        }
    });
}

#[cfg(not(windows))]
pub fn start_global_hotkeys(_app: AppHandle) {}
