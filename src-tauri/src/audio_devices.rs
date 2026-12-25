use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioDevice {
    pub id: String,
    pub name: String,
    pub is_default: bool,
}

/// Lists all active Windows audio output (render) devices.
#[cfg(windows)]
pub fn list_output_devices() -> Result<Vec<AudioDevice>, String> {
    use windows::Win32::Devices::FunctionDiscovery::PKEY_Device_FriendlyName;
    use windows::Win32::Media::Audio::{
        eConsole, eRender, IMMDevice, IMMDeviceEnumerator, MMDeviceEnumerator, DEVICE_STATE_ACTIVE,
    };
    use windows::Win32::System::Com::StructuredStorage::{
        PropVariantClear, PropVariantToStringAlloc,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CLSCTX_ALL, COINIT_MULTITHREADED,
        STGM_READ,
    };

    unsafe fn get_device_id(device: &IMMDevice) -> Option<String> {
        let raw = device.GetId().ok()?;
        let id = String::from_utf16_lossy(raw.as_wide());
        CoTaskMemFree(Some(raw.0 as *const _));
        Some(id)
    }

    unsafe fn get_device_name(device: &IMMDevice) -> String {
        let Ok(store) = device.OpenPropertyStore(STGM_READ) else {
            return "Audio Device".to_string();
        };
        let Ok(mut val) = store.GetValue(&PKEY_Device_FriendlyName) else {
            return "Audio Device".to_string();
        };
        let name = PropVariantToStringAlloc(&val)
            .ok()
            .map(|pw| {
                let s = String::from_utf16_lossy(pw.as_wide());
                CoTaskMemFree(Some(pw.0 as *const _));
                s
            })
            .unwrap_or_else(|| "Audio Device".to_string());
        let _ = PropVariantClear(&mut val);
        name
    }

    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).map_err(|e| e.to_string())?;
        let default_id = enumerator
            .GetDefaultAudioEndpoint(eRender, eConsole)
            .ok()
            .and_then(|d| get_device_id(&d));
        let collection = enumerator
            .EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE)
            .map_err(|e| e.to_string())?;
        let count = collection.GetCount().map_err(|e| e.to_string())?;

        let mut devices = Vec::new();
        for i in 0..count {
            let Ok(dev) = collection.Item(i) else {
                continue;
            };
            let Some(id) = get_device_id(&dev) else {
                continue;
            };
            let is_default = default_id.as_deref() == Some(id.as_str());
            devices.push(AudioDevice {
                id,
                name: get_device_name(&dev),
                is_default,
            });
        }
        Ok(devices)
    }
}

#[cfg(not(windows))]
pub fn list_output_devices() -> Result<Vec<AudioDevice>, String> {
    Ok(vec![
        AudioDevice {
            id: "dev_1".into(),
            name: "Headphones (Gaming DAC)".into(),
            is_default: true,
        },
        AudioDevice {
            id: "dev_2".into(),
            name: "Speakers (Realtek Audio)".into(),
            is_default: false,
        },
    ])
}

/// Switches the default Windows audio output endpoint (Console, Multimedia, Communications).
#[cfg(windows)]
pub fn set_default_output_device(id: &str) -> Result<(), String> {
    use windows::core::{IUnknown, Interface, GUID, HRESULT, PCWSTR};
    use windows::Win32::Media::Audio::{eCommunications, eConsole, eMultimedia, ERole};
    use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED};

    const CPOLICY_CONFIG_CLIENT: GUID = GUID::from_u128(0x870af99c_171d_4f9e_af0d_e63df40c2bc9);
    const IID_POLICY_CONFIG: GUID = GUID::from_u128(0xf8679f50_850a_41cf_9c72_430f290290c8);

    type SetDefaultEndpointFn =
        unsafe extern "system" fn(*mut std::ffi::c_void, PCWSTR, ERole) -> HRESULT;
    type ReleaseFn = unsafe extern "system" fn(*mut std::ffi::c_void) -> u32;

    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let unknown: IUnknown = CoCreateInstance(&CPOLICY_CONFIG_CLIENT, None, CLSCTX_ALL)
            .map_err(|e| e.to_string())?;
        let mut raw: *mut std::ffi::c_void = std::ptr::null_mut();
        unknown
            .query(&IID_POLICY_CONFIG, &mut raw)
            .ok()
            .map_err(|e| e.to_string())?;
        if raw.is_null() {
            return Err("PolicyConfig interface unavailable".to_string());
        }
        let vtbl = *(raw as *const *const usize);
        let set_default_endpoint: SetDefaultEndpointFn = std::mem::transmute(*vtbl.add(13));
        let release: ReleaseFn = std::mem::transmute(*vtbl.add(2));

        let wide: Vec<u16> = id.encode_utf16().chain(Some(0)).collect();
        let mut res = Ok(());
        for role in [eConsole, eMultimedia, eCommunications] {
            if let Err(e) = set_default_endpoint(raw, PCWSTR(wide.as_ptr()), role).ok() {
                res = Err(e.to_string());
                break;
            }
        }
        release(raw);
        res
    }
}

#[cfg(not(windows))]
pub fn set_default_output_device(_id: &str) -> Result<(), String> {
    Ok(())
}

/// Reads the live master audio peak level (0.0 ..= 1.0) via Core Audio `IAudioMeterInformation`
/// for real beat-reactive EQ bars (zero FFT overhead, 100% Vanguard-safe).
#[cfg(windows)]
pub fn read_audio_peak_level() -> f32 {
    use windows::Win32::Media::Audio::Endpoints::IAudioMeterInformation;
    use windows::Win32::Media::Audio::{
        eConsole, eRender, IMMDeviceEnumerator, MMDeviceEnumerator,
    };
    use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED};

    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let Ok(enumerator): Result<IMMDeviceEnumerator, _> =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
        else {
            return 0.0;
        };
        let Ok(device) = enumerator.GetDefaultAudioEndpoint(eRender, eConsole) else {
            return 0.0;
        };
        let Ok(meter): Result<IAudioMeterInformation, _> = device.Activate(CLSCTX_ALL, None) else {
            return 0.0;
        };
        meter.GetPeakValue().unwrap_or(0.0).clamp(0.0, 1.0)
    }
}

#[cfg(not(windows))]
pub fn read_audio_peak_level() -> f32 {
    0.0
}


