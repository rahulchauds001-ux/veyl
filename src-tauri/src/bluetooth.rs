use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BluetoothBattery {
    pub name: String,
    pub battery: u8,
}

/// Reads live Bluetooth headphones, earbuds, mouse, and controller battery percentages
/// from Windows PnP `DEVPKEY_Bluetooth_Battery` (`{104EA319-6EE2-4701-BD47-8DDBF425BBE5} 2`).
#[cfg(windows)]
pub fn fetch_bluetooth_batteries() -> Vec<BluetoothBattery> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    const CREATE_NO_WINDOW: u32 = 0x08000000;
    let ps_script = r#"
$ErrorActionPreference = 'SilentlyContinue'
$devs = Get-PnpDevice -Class Bluetooth -Status OK
$out = @()
$seen = @{}
foreach ($d in $devs) {
  $prop = Get-PnpDeviceProperty -InstanceId $d.InstanceId -KeyName '{104EA319-6EE2-4701-BD47-8DDBF425BBE5} 2'
  if ($prop -and $null -ne $prop.Data) {
    $pct = [int]$prop.Data
    if ($pct -ge 0 -and $pct -le 100) {
      $clean = ($d.FriendlyName -replace '\s*(Hands-Free.*|Avrcp.*|Stereo|AG Audio)$','').Trim()
      if ($clean -and -not $seen.ContainsKey($clean)) {
        $seen[$clean] = $true
        $out += [PSCustomObject]@{ name = $clean; battery = $pct }
      }
    }
  }
}
if ($out.Count -eq 0) { '[]' } elseif ($out.Count -eq 1) { '[' + ($out[0] | ConvertTo-Json -Compress) + ']' } else { $out | ConvertTo-Json -Compress }
"#;

    let Ok(output) = Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", ps_script])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
    else {
        return vec![];
    };

    if !output.status.success() {
        return vec![];
    }
    let stdout = String::from_utf8_lossy(&output.stdout);
    let trimmed = stdout.trim();
    if trimmed.is_empty() || trimmed == "[]" {
        return vec![];
    }
    serde_json::from_str::<Vec<BluetoothBattery>>(trimmed).unwrap_or_default()
}

#[cfg(not(windows))]
pub fn fetch_bluetooth_batteries() -> Vec<BluetoothBattery> {
    vec![
        BluetoothBattery { name: "AirPods Pro".into(), battery: 82 },
        BluetoothBattery { name: "Logitech G Pro".into(), battery: 64 },
    ]
}
