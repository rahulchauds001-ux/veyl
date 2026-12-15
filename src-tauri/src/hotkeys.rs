use tauri::{AppHandle, Emitter};

/// Starts a lightweight background message-pump thread listening for global Windows hotkeys:
/// - `Alt + N`: Toggle / expand or collapse VEYL
/// - `Alt + M`: Instant global Microphone Mute / Unmute
#[cfg(windows)]
pub fn start_global_hotkeys(app: AppHandle) {
    use windows::Win32::UI::Input::KeyboardAndMouse::{RegisterHotKey, MOD_ALT, MOD_NOREPEAT};
    use windows::Win32::UI::WindowsAndMessaging::{GetMessageW, MSG, WM_HOTKEY};

    const HK_TOGGLE_NOTCH: i32 = 101;
    const HK_MIC_MUTE: i32 = 102;
    const VK_N: u32 = 0x4E;
    const VK_M: u32 = 0x4D;

    std::thread::spawn(move || unsafe {
        let _ = RegisterHotKey(None, HK_TOGGLE_NOTCH, MOD_ALT | MOD_NOREPEAT, VK_N);
        let _ = RegisterHotKey(None, HK_MIC_MUTE, MOD_ALT | MOD_NOREPEAT, VK_M);

        let mut msg = MSG::default();
        while GetMessageW(&mut msg, None, 0, 0).as_bool() {
            if msg.message == WM_HOTKEY {
                match msg.wParam.0 as i32 {
                    HK_TOGGLE_NOTCH => {
                        let _ = app.emit("hotkey-toggle-notch", ());
                    }
                    HK_MIC_MUTE => {
                        if let Ok(muted) = crate::system_utils::toggle_audio_mute(true) {
                            let _ = app.emit("hotkey-mic-muted", muted);
                        }
                    }
                    _ => {}
                }
            }
        }
    });
}

#[cfg(not(windows))]
pub fn start_global_hotkeys(_app: AppHandle) {}
