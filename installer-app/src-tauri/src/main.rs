#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::path::PathBuf;
use std::process::Command;

const PAYLOAD_EXE: &[u8] = include_bytes!("../payload/veyl.exe");

#[tauri::command]
async fn get_default_install_dir(all_users: bool) -> Result<String, String> {
    if all_users {
        Ok(r"C:\Program Files\VEYL".to_string())
    } else {
        let base = dirs::data_local_dir().unwrap_or_else(|| PathBuf::from(r"C:\Users\Public"));
        Ok(base.join("Programs").join("VEYL").to_string_lossy().into_owned())
    }
}

#[tauri::command]
async fn run_install(
    install_dir: String,
    desktop_shortcut: bool,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        #[cfg(windows)]
        let _ = Command::new("taskkill").args(["/F", "/IM", "veyl.exe"]).output();
        let _ = Command::new("taskkill").args(["/F", "/IM", "veyl.exe"]).output();

        let dir = PathBuf::from(&install_dir);
        std::fs::create_dir_all(&dir).map_err(|e| format!("Cannot create folder: {}", e))?;

        let exe_path = dir.join("veyl.exe");
        std::fs::write(&exe_path, PAYLOAD_EXE)
            .map_err(|e| format!("Cannot write veyl.exe (try Just Me or Run as Admin): {}", e))?;

        #[cfg(windows)]
        {
            let exe_str = exe_path.to_string_lossy().replace("'", "''");
            let mut ps = format!(
                "$ws = New-Object -ComObject WScript.Shell;                  $sm = [Environment]::GetFolderPath('Programs');                  $sc1 = $ws.CreateShortcut((Join-Path $sm 'VEYL.lnk'));                  $sc1.TargetPath = '{exe}'; $sc1.Save();",
                exe = exe_str
            );
            if desktop_shortcut {
                ps.push_str(&format!(
                    " $dt = [Environment]::GetFolderPath('Desktop');                       $sc2 = $ws.CreateShortcut((Join-Path $dt 'VEYL.lnk'));                       $sc2.TargetPath = '{exe}'; $sc2.Save();",
                    exe = exe_str
                ));
            }
            let _ = Command::new("powershell")
                .args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", &ps])
                .output();
        }

        Ok(exe_path.to_string_lossy().into_owned())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn launch_installed_app(exe_path: String) -> Result<(), String> {
    Command::new(&exe_path).spawn().map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
async fn open_install_folder(install_dir: String) -> Result<(), String> {
    #[cfg(windows)]
    {
        Command::new("explorer").arg(&install_dir).spawn().map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_default_install_dir,
            run_install,
            launch_installed_app,
            open_install_folder,
        ])
        .run(tauri::generate_context!())
        .expect("error running VEYL Setup");
}
