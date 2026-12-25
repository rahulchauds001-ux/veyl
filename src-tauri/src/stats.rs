use serde::Serialize;
use std::sync::Mutex;
use sysinfo::{Components, ProcessRefreshKind, RefreshKind, System};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessStat {
    pub name: String,
    pub cpu_percent: f32,
    pub memory_mb: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemStats {
    pub cpu_usage: f32,
    pub cpu_temp_c: Option<f32>,
    pub ram_used_gb: f64,
    pub ram_total_gb: f64,
    pub ram_percent: f32,
    pub gpu_usage: Option<u32>,
    pub gpu_temp_c: Option<u32>,
    pub gpu_name: Option<String>,
    pub top_processes: Vec<ProcessStat>,
}

pub struct StatsEngine {
    sys: Mutex<System>,
}

impl StatsEngine {
    pub fn new() -> Self {
        let sys = System::new_with_specifics(
            RefreshKind::new()
                .with_cpu(sysinfo::CpuRefreshKind::everything())
                .with_memory(sysinfo::MemoryRefreshKind::everything()),
        );
        Self {
            sys: Mutex::new(sys),
        }
    }

    /// Reads live CPU, RAM, Top Processes, and Vanguard-safe GPU/CPU temperatures.
    /// Zero WinRing0 or unsigned kernel drivers are used.
    pub fn snapshot(&self) -> SystemStats {
        let mut sys = match self.sys.lock() {
            Ok(guard) => guard,
            Err(poisoned) => poisoned.into_inner(),
        };

        sys.refresh_cpu_usage();
        sys.refresh_memory();
        sys.refresh_processes_specifics(
            sysinfo::ProcessesToUpdate::All,
            ProcessRefreshKind::new().with_cpu().with_memory(),
        );

        let cpu_usage = sys.global_cpu_usage();
        let ram_total_bytes = sys.total_memory().max(1);
        let ram_used_bytes = sys.used_memory();
        let ram_total_gb = (ram_total_bytes as f64) / 1_073_741_824.0;
        let ram_used_gb = (ram_used_bytes as f64) / 1_073_741_824.0;
        let ram_percent = ((ram_used_bytes as f64 / ram_total_bytes as f64) * 100.0) as f32;

        // Gather top 5 processes by memory + CPU weight
        let mut procs: Vec<ProcessStat> = sys
            .processes()
            .values()
            .map(|p| ProcessStat {
                name: p.name().to_string_lossy().into_owned(),
                cpu_percent: (p.cpu_usage() / (sys.cpus().len().max(1) as f32)).min(100.0),
                memory_mb: (p.memory() as f64) / 1_048_576.0,
            })
            .collect();
        procs.sort_by(|a, b| {
            b.cpu_percent
                .partial_cmp(&a.cpu_percent)
                .unwrap_or(std::cmp::Ordering::Equal)
                .then_with(|| {
                    b.memory_mb
                        .partial_cmp(&a.memory_mb)
                        .unwrap_or(std::cmp::Ordering::Equal)
                })
        });
        procs.truncate(5);

        // Safe ACPI/OS thermal zone read via sysinfo Components (no WinRing0)
        let components = Components::new_with_refreshed_list();
        let cpu_temp_c = components
            .iter()
            .find(|c| {
                let lbl = c.label().to_lowercase();
                lbl.contains("cpu") || lbl.contains("package") || lbl.contains("thermal")
            })
            .map(|c| c.temperature())
            .filter(|t| *t > 10.0 && *t < 120.0);

        let (gpu_usage, gpu_temp_c, gpu_name) = read_nvidia_nvml_safe();
        #[cfg(windows)]
        let gpu_usage = gpu_usage.or_else(crate::engine_usage::read);

        SystemStats {
            cpu_usage: (cpu_usage * 10.0).round() / 10.0,
            cpu_temp_c: cpu_temp_c.map(|t| t.round()),
            ram_used_gb: (ram_used_gb * 10.0).round() / 10.0,
            ram_total_gb: (ram_total_gb * 10.0).round() / 10.0,
            ram_percent: (ram_percent * 10.0).round() / 10.0,
            gpu_usage,
            gpu_temp_c,
            gpu_name,
            top_processes: procs,
        }
    }
}

/// Dynamically loads NVIDIA's official signed `nvml.dll` at runtime.
/// 100% safe with Riot Vanguard & Windows HVCI. Gracefully returns None on AMD/Intel GPUs.
#[cfg(windows)]
fn read_nvidia_nvml_safe() -> (Option<u32>, Option<u32>, Option<String>) {
    use libloading::{Library, Symbol};
    use std::ffi::{c_char, c_uint, c_void, CStr};

    #[repr(C)]
    struct NvmlUtilization {
        gpu: c_uint,
        memory: c_uint,
    }

    unsafe {
        let lib = match Library::new("nvml.dll") {
            Ok(l) => l,
            Err(_) => return (None, None, None),
        };

        let init: Symbol<unsafe extern "C" fn() -> c_uint> = match lib.get(b"nvmlInit_v2") {
            Ok(f) => f,
            Err(_) => return (None, None, None),
        };
        if init() != 0 {
            return (None, None, None);
        }

        let get_handle: Symbol<unsafe extern "C" fn(c_uint, *mut *mut c_void) -> c_uint> =
            match lib.get(b"nvmlDeviceGetHandleByIndex_v2") {
                Ok(f) => f,
                Err(_) => return (None, None, None),
            };
        let mut device: *mut c_void = std::ptr::null_mut();
        if get_handle(0, &mut device) != 0 || device.is_null() {
            return (None, None, None);
        }

        let mut usage_out = None;
        if let Ok(get_util) = lib.get::<unsafe extern "C" fn(*mut c_void, *mut NvmlUtilization) -> c_uint>(
            b"nvmlDeviceGetUtilizationRates",
        ) {
            let mut util = NvmlUtilization { gpu: 0, memory: 0 };
            if get_util(device, &mut util) == 0 {
                usage_out = Some(util.gpu);
            }
        }

        let mut temp_out = None;
        if let Ok(get_temp) = lib.get::<unsafe extern "C" fn(*mut c_void, c_uint, *mut c_uint) -> c_uint>(
            b"nvmlDeviceGetTemperature",
        ) {
            let mut temp: c_uint = 0;
            // 0 = NVML_TEMPERATURE_GPU
            if get_temp(device, 0, &mut temp) == 0 {
                temp_out = Some(temp);
            }
        }

        let mut name_out = None;
        if let Ok(get_name) =
            lib.get::<unsafe extern "C" fn(*mut c_void, *mut c_char, c_uint) -> c_uint>(
                b"nvmlDeviceGetName",
            )
        {
            let mut buf = [0u8; 96];
            if get_name(device, buf.as_mut_ptr() as *mut c_char, 96) == 0 {
                if let Ok(s) = CStr::from_ptr(buf.as_ptr() as *const c_char).to_str() {
                    name_out = Some(s.to_string());
                }
            }
        }

        if let Ok(shutdown) = lib.get::<unsafe extern "C" fn() -> c_uint>(b"nvmlShutdown") {
            let _ = shutdown();
        }

        (usage_out, temp_out, name_out)
    }
}

#[cfg(not(windows))]
fn read_nvidia_nvml_safe() -> (Option<u32>, Option<u32>, Option<String>) {
    (None, None, None)
}
