#[path = "../../shared/gaze.rs"]
mod projection;
// Only coarse, display-relative direction leaves Rust. Never collect window titles or content.
use std::time::{Duration, Instant};
use tauri::{Emitter, WebviewWindow};
use windows::Win32::{
    Foundation::{HWND, RECT},
    UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowRect},
};

#[derive(Default)]
pub struct Gaze {
    hwnd: Option<HWND>,
    pending: bool,
    last: Option<Instant>,
    last_window_check: Option<Instant>,
    window: usize,
    sent: Option<(i8, i8)>,
    last_move: Option<Instant>,
}

impl Gaze {
    // Called from the hit-test loop. No new thread or WebView round trips for a stationary pointer.
    pub fn sample(&mut self, win: &WebviewWindow, moving: bool, x: i32, y: i32, anchor: [f64; 2]) {
        let mut glance = None;
        if self
            .last_window_check
            .is_none_or(|t| t.elapsed() >= Duration::from_millis(350))
        {
            self.last_window_check = Some(Instant::now());
            let h = unsafe { GetForegroundWindow() };
            let key = h.0 as usize;
            if key != 0 && key != self.window {
                let mut area = RECT::default();
                if self.window != 0
                    && unsafe { GetWindowRect(h, &mut area) }.is_ok()
                    && area.bottom - area.top > 100
                {
                    glance = Some((
                        area.left / 2 + area.right / 2,
                        area.top / 2 + area.bottom / 2,
                    ));
                }
                self.window = key;
            }
        }
        self.pending |= moving;
        if glance.is_none()
            && (!self.pending
                || self.last.is_some_and(|t| {
                    t.elapsed() < Duration::from_millis(crate::performance::interval(100, 70, 50))
                }))
        {
            return;
        }
        self.pending = glance.is_some();
        self.last = Some(Instant::now());
        let (x, y) = glance.unwrap_or((x, y));
        // Tauri and this crate use different windows-rs versions. Cache the native handle
        // on this worker only and avoid repeated calls across the WebView thread.
        if self.hwnd.is_none() {
            self.hwnd = win.hwnd().ok().map(|h| HWND(h.0));
        }
        let Some(hwnd) = self.hwnd else { return };
        let mut area = RECT::default();
        if unsafe { GetWindowRect(hwnd, &mut area) }.is_err() {
            return;
        }
        let dir = projection::direction(
            x,
            y,
            area.left,
            area.top,
            area.right - area.left,
            area.bottom - area.top,
            anchor,
        );
        if glance.is_some()
            || self.sent != Some(dir)
            || self
                .last_move
                .is_none_or(|t| t.elapsed() >= Duration::from_secs(4))
        {
            self.sent = if glance.is_some() { None } else { Some(dir) };
            self.last_move = Some(Instant::now());
            if win
                .emit("pip-gaze", (dir.0, dir.1, glance.is_some()))
                .is_err()
            {
                self.sent = None;
            }
        }
    }
}
