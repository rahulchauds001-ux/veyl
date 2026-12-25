// Shared by Setup and the app. A profile is a scheduling policy, never a feature gate.
use serde::Serialize;
use std::sync::Mutex;

#[derive(Copy, Clone, Debug, PartialEq, Eq, Serialize)]
pub enum Profile {
    Lite,
    Balanced,
    Standard,
}

#[derive(Copy, Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Battery {
    percent: u8,
    plugged: bool,
    charging: bool,
}

#[derive(Copy, Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub ram_mb: Option<u64>,
    pub profile: Profile,
    reason: &'static str,
    battery: Option<Battery>,
}

fn battery(ac: u8, flags: u8, percent: u8) -> Option<Battery> {
    if flags & 128 != 0 || percent > 100 || ac > 1 {
        return None;
    }
    Some(Battery {
        percent,
        plugged: ac == 1,
        charging: ac == 1 && flags & 8 != 0 && percent < 100,
    })
}

fn base(ram: Option<u64>) -> Profile {
    match ram {
        Some(1..=6144) => Profile::Lite,
        Some(12289..) => Profile::Standard,
        _ => Profile::Balanced,
    }
}

#[derive(Default)]
struct Monitor {
    ram: Option<u64>,
    pressure: Option<Profile>,
}

impl Monitor {
    fn sample(&mut self, available: Option<u64>, saver: bool, battery: Option<Battery>) -> Status {
        use Profile::*;
        // Restore at higher thresholds to prevent profile flapping near each boundary.
        self.pressure = match available {
            Some(m) if m < 1536 || (m < 2048 && self.pressure == Some(Lite)) => Some(Lite),
            Some(m) if m < 3072 || (m < 3584 && self.pressure.is_some()) => Some(Balanced),
            Some(_) => None,
            None => self.pressure,
        };
        let normal = base(self.ram);
        let (profile, reason) = match (normal, self.pressure) {
            _ if saver => (Lite, "saver"),
            (Lite, _) => (Lite, "ram"),
            (_, Some(Lite)) => (Lite, "pressure"),
            (Standard, Some(Balanced)) => (Balanced, "pressure"),
            _ => (normal, "ram"),
        };
        Status {
            ram_mb: self.ram,
            profile,
            reason,
            battery,
        }
    }
}

fn laptop(mobile: bool, present: bool, short_term: bool) -> bool {
    mobile && present && !short_term
}

#[cfg(windows)]
fn laptop_battery() -> bool {
    use windows_sys::Win32::System::Power::*;
    static MOBILE: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *MOBILE.get_or_init(|| {
        let mut caps = SYSTEM_POWER_CAPABILITIES::default();
        // Fail closed on desktops, unknown firmware and short-term (UPS) devices.
        unsafe {
            GetPwrCapabilities(&mut caps)
                && laptop(
                    PowerDeterminePlatformRoleEx(POWER_PLATFORM_ROLE_V2) == PlatformRoleMobile,
                    caps.SystemBatteriesPresent,
                    caps.BatteriesAreShortTerm,
                )
        }
    })
}

pub fn read() -> Status {
    static DEVICE: Mutex<Monitor> = Mutex::new(Monitor {
        ram: None,
        pressure: None,
    });
    let mut device = DEVICE.lock().unwrap_or_else(|e| e.into_inner());
    #[cfg(windows)]
    {
        use windows_sys::Win32::System::{
            Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS},
            SystemInformation::{
                GetPhysicallyInstalledSystemMemory, GlobalMemoryStatusEx, MEMORYSTATUSEX,
            },
        };
        let mut mem = MEMORYSTATUSEX {
            dwLength: std::mem::size_of::<MEMORYSTATUSEX>() as u32,
            ..Default::default()
        };
        let mut power = SYSTEM_POWER_STATUS::default();
        // All out-parameters point to initialized stack storage for the duration of each call.
        let has_mem = unsafe { GlobalMemoryStatusEx(&mut mem) } != 0;
        if device.ram.is_none() {
            let mut kb = 0;
            device.ram =
                if unsafe { GetPhysicallyInstalledSystemMemory(&mut kb) } != 0 && kb >= 1024 {
                    Some(kb / 1024)
                } else if has_mem && mem.ullTotalPhys >= 1048576 {
                    Some(mem.ullTotalPhys / 1048576)
                } else {
                    None
                };
        }
        let ok = unsafe { GetSystemPowerStatus(&mut power) } != 0;
        let bat = if ok && laptop_battery() {
            battery(
                power.ACLineStatus,
                power.BatteryFlag,
                power.BatteryLifePercent,
            )
        } else {
            None
        };
        device.sample(
            has_mem.then_some(mem.ullAvailPhys / 1048576),
            ok && power.SystemStatusFlag == 1,
            bat,
        )
    }
    #[cfg(not(windows))]
    device.sample(None, false, None)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn tiers() {
        use Profile::*;
        for (gb, p) in [
            (4, Lite),
            (6, Lite),
            (8, Balanced),
            (12, Balanced),
            (16, Standard),
            (32, Standard),
        ] {
            assert_eq!(base(Some(gb * 1024)), p);
        }
        assert_eq!(base(None), Balanced);
    }
    #[test]
    fn recovery() {
        use Profile::*;
        let mut m = Monitor {
            ram: Some(32768),
            ..Default::default()
        };
        for (mb, p) in [
            (4800, Standard),
            (2850, Balanced),
            (1400, Lite),
            (1750, Lite),
            (2200, Balanced),
            (3200, Balanced),
            (3600, Standard),
        ] {
            assert_eq!(m.sample(Some(mb), false, None).profile, p);
        }
        assert_eq!(m.sample(Some(6000), true, None).profile, Lite);
        assert_eq!(m.sample(Some(6000), false, None).profile, Standard);
        m.ram = Some(4096);
        assert_eq!(m.sample(Some(3800), false, None).profile, Lite);
    }
    #[test]
    fn portable_only() {
        assert!(laptop(true, true, false));
        assert!(!laptop(false, true, false));
        assert!(!laptop(false, true, true));
        assert!(!laptop(true, true, true));
        assert!(!laptop(true, false, false));
    }
    #[test]
    fn power_flags() {
        for (ac, flag, pct) in [(1, 128, 100), (1, 255, 70), (255, 8, 20), (1, 8, 255)] {
            assert_eq!(battery(ac, flag, pct), None);
        }
        assert!(battery(1, 9, 49).unwrap().charging);
        assert!(!battery(1, 8, 100).unwrap().charging);
        assert!(!battery(1, 1, 80).unwrap().charging);
        assert!(battery(1, 1, 80).unwrap().plugged);
        assert!(!battery(0, 8, 18).unwrap().charging);
    }
}

#[cfg(test)]
pub fn missing_signals_for_test() -> Status {
    Monitor::default().sample(None, false, None)
}
