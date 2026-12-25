use crate::device::{self, Profile};
use std::sync::atomic::{AtomicU8, Ordering};

static ACTIVE: AtomicU8 = AtomicU8::new(Profile::Balanced as u8);

pub fn interval(lite: u64, balanced: u64, standard: u64) -> u64 {
    match ACTIVE.load(Ordering::Relaxed) {
        n if n == Profile::Lite as u8 => lite,
        n if n == Profile::Standard as u8 => standard,
        _ => balanced,
    }
}

#[tauri::command]
pub fn get_device_status() -> device::Status {
    let status = device::read();
    ACTIVE.store(status.profile as u8, Ordering::Relaxed);
    status
}
