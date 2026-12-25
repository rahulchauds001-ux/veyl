#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[path = "../../../shared/device.rs"]
mod device;

use serde::Serialize;
use std::path::PathBuf;
use std::process::Command;

const PAYLOAD_EXE: &[u8] = include_bytes!("../payload/veyl.exe");
const APP_VERSION: &str = "5.0.3";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct InstallerMode {
    mode: String, // "install" | "uninstall"
    install_dir: String,
    version: String,
    profile_found: bool,
    elevated: bool,
    ai_storage_mb: u64,
    device: Option<device::Status>,
}

fn calc_dir_bytes(path: &Path) -> u64 {
    let mut total = 0u64;
    if let Ok(entries) = fs::read_dir(path) {
        for e in entries.flatten() {
            let p = e.path();
            if p.is_dir() {
                total += calc_dir_bytes(&p);
            } else if let Ok(m) = e.metadata() {
                total += m.len();
            }
        }
    }
    total
}

fn recoverable_ai_storage_mb() -> u64 {
    let mut bytes = 0u64;
    if let Some(local) = dirs::data_local_dir() {
        bytes += calc_dir_bytes(&local.join("VEYL").join("ai"));
    }
    bytes += calc_dir_bytes(&std::env::temp_dir().join("VEYL"));
    bytes / (1024 * 1024)
}

fn detect_uninstall_mode() -> bool {
    let args: Vec<String> = std::env::args().collect();
    if args
        .iter()
        .any(|a| a.eq_ignore_ascii_case("--uninstall") || a.eq_ignore_ascii_case("/uninstall"))
    {
        return true;
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(name) = exe.file_name().and_then(|s| s.to_str()) {
            if name.to_lowercase().contains("uninstall") {
                return true;
            }
        }
    }
    false
}

fn detect_silent_mode() -> bool {
    std::env::args().any(|a| a.eq_ignore_ascii_case("--silent") || a.eq_ignore_ascii_case("/S"))
}

fn detect_current_install_dir() -> String {
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            let p = parent.to_string_lossy().into_owned();
            if !p.is_empty() {
                return p;
            }
        }
    }
    let base = dirs::data_local_dir().unwrap_or_else(|| PathBuf::from(r"C:\Users\Public"));
    base.join("Programs")
        .join("VEYL")
        .to_string_lossy()
        .into_owned()
}

use std::{
    fs,
    os::windows::process::CommandExt,
    path::Path,
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
};
const NO_WINDOW: u32 = 0x08000000;
static BUSY: AtomicBool = AtomicBool::new(false);
static INSTALLED: Mutex<Option<PathBuf>> = Mutex::new(None);

struct Operation;
impl Operation {
    fn begin() -> Result<Self, String> {
        if BUSY.swap(true, Ordering::AcqRel) {
            return Err("An operation is already in progress.".into());
        }
        Ok(Self)
    }
}
impl Drop for Operation {
    fn drop(&mut self) {
        BUSY.store(false, Ordering::Release)
    }
}

fn elevated() -> bool {
    unsafe { windows_sys::Win32::UI::Shell::IsUserAnAdmin() != 0 }
}
fn powershell(script: &str, dir: &Path) -> Command {
    let mut ps = Command::new("powershell.exe");
    ps.args(["-NoProfile", "-NonInteractive", "-Command", script])
        .env("VEYL_DIR", dir)
        .env("VEYL_APP", dir.join("veyl.exe"))
        .current_dir(std::env::temp_dir())
        .creation_flags(NO_WINDOW);
    ps
}
fn checked(command: &mut Command, hint: &str) -> Result<(), String> {
    let output = command
        .output()
        .map_err(|e| format!("Cannot start Windows PowerShell. {e}"))?;
    if !output.status.success() {
        return Err(hint.into());
    }
    Ok(())
}
fn stop_veyl(dir: &Path) -> Result<(), String> {
    if !dir.join("veyl.exe").is_file() {
        return Ok(());
    }
    let ps = r#"
      $ErrorActionPreference='Stop'
      $running=@(Get-Process -Name veyl -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $env:VEYL_APP })
      foreach ($p in $running) {
        if (!$p.HasExited) {
          if ($p.CloseMainWindow()) { [void]$p.WaitForExit(1500) }
          if (!$p.HasExited) { $p.Kill(); if (!$p.WaitForExit(4000)) { throw 'Busy' } }
        }
      }
      exit 0
    "#;
    checked(
        &mut powershell(ps, dir),
        "Quit VEYL from the tray and try again.",
    )
}

fn register(dir: &Path, all: bool, desktop: bool, startup: bool, size: u64) -> Result<(), String> {
    let script = r#"
      $ErrorActionPreference='Stop'
      $all=$env:VEYL_ALL -eq 'true'
      $base=if ($all) {'HKLM:'} else {'HKCU:'}
      $path=$base+'\Software\Microsoft\Windows\CurrentVersion\Uninstall\VEYL'
      $un='"'+[IO.Path]::Combine($env:VEYL_DIR,'Uninstall-VEYL.exe')+'" --uninstall'
      $run='HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
      $ws=New-Object -ComObject WScript.Shell
      $programs=if ($all) {'CommonPrograms'} else {'Programs'}
      $desktop=if ($all) {'CommonDesktopDirectory'} else {'DesktopDirectory'}
      foreach ($place in @($programs,$desktop)) {
        $folder=[Environment]::GetFolderPath([Environment+SpecialFolder]$place)
        if (!$folder) {continue}
        $link=Join-Path $folder 'VEYL.lnk'
        $sc=$ws.CreateShortcut($link)
        if ($place -eq $desktop -and $env:VEYL_DESKTOP -ne 'true'){
          if ($sc.TargetPath -eq $env:VEYL_APP) {Remove-Item -LiteralPath $link -Force}
          continue
        }
        [void][IO.Directory]::CreateDirectory($folder)
        $sc.TargetPath=$env:VEYL_APP
        $sc.WorkingDirectory=$env:VEYL_DIR
        $sc.Save()
      }
      if (!(Test-Path $run)){[void](New-Item $run -Force)}
      if ($env:VEYL_START -eq 'true') {
        Set-ItemProperty -Path $run -Name VEYL -Value ('"'+$env:VEYL_APP+'"')
      } else {
        Remove-ItemProperty -Path $run -Name VEYL -ErrorAction SilentlyContinue
      }
      if (!(Test-Path $path)){[void](New-Item $path -Force)}
      $values=@{DisplayName='VEYL'; DisplayVersion=$env:VEYL_VERSION; Publisher='VEYL';
        DisplayIcon=($env:VEYL_APP+',0'); InstallLocation=$env:VEYL_DIR;
        UninstallString=$un; QuietUninstallString=($un+' --silent');
        URLInfoAbout='https://github.com/rahulchauds001-ux/veyl'}
      foreach ($item in $values.GetEnumerator()){
        [void](New-ItemProperty -Path $path -Name $item.Key -Value $item.Value -PropertyType String -Force)
      }
      foreach ($name in @('NoModify','NoRepair','EstimatedSize')){
        $value=if ($name -eq 'EstimatedSize'){[int]$env:VEYL_SIZE}else{1}
        [void](New-ItemProperty -Path $path -Name $name -Value $value -PropertyType DWord -Force)
      }
      exit 0
    "#;
    checked(
        powershell(script, dir)
            .env("VEYL_ALL", all.to_string())
            .env("VEYL_START", startup.to_string())
            .env("VEYL_DESKTOP", desktop.to_string())
            .env("VEYL_VERSION", APP_VERSION)
            .env("VEYL_SIZE", (size / 1024).to_string()),
        "Windows could not register VEYL or its shortcuts. Check permissions and retry setup.",
    )
}

fn unregister(dir: &Path) -> Result<(), String> {
    let script = r#"
      $ErrorActionPreference='Stop'
      $run='HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
      $entry=(Get-ItemProperty -Path $run -Name VEYL -ErrorAction SilentlyContinue).VEYL
      if ($entry -and $entry.Trim('"') -eq $env:VEYL_APP){Remove-ItemProperty -Path $run -Name VEYL}
      if (Get-ScheduledTask -TaskName 'VEYL_InstantLogon' -ErrorAction SilentlyContinue) {
        Unregister-ScheduledTask -TaskName 'VEYL_InstantLogon' -Confirm:$false -ErrorAction SilentlyContinue
      }
      $ws=New-Object -ComObject WScript.Shell
      foreach ($place in @('Programs','DesktopDirectory','CommonPrograms','CommonDesktopDirectory')){
        $folder=[Environment]::GetFolderPath([Environment+SpecialFolder]$place)
        if (!$folder){continue}
        $link=Join-Path $folder 'VEYL.lnk'
        if ((Test-Path -LiteralPath $link) -and ($ws.CreateShortcut($link).TargetPath -eq $env:VEYL_APP)){
           Remove-Item -LiteralPath $link -Force
        }
      }
      foreach ($base in @('HKCU:','HKLM:')){
        $key=$base+'\Software\Microsoft\Windows\CurrentVersion\Uninstall\VEYL'
        $location=(Get-ItemProperty -Path $key -Name InstallLocation -ErrorAction SilentlyContinue).InstallLocation
        if ($location -eq $env:VEYL_DIR) {Remove-Item -LiteralPath $key -Force}
      }
      exit 0
    "#;
    checked(&mut powershell(script,dir),"Could not remove shortcuts or the Windows Apps entry. Retry with the original installation permissions.")
}

fn schedule_cleanup(dir: &Path) -> Result<(), String> {
    let script = r#"
      Wait-Process -Id $env:VEYL_PID -ErrorAction SilentlyContinue
      $dir=$env:VEYL_DIR
      if ([IO.File]::Exists([IO.Path]::Combine($dir,'veyl.exe'))) {exit}
      foreach($file in @('Uninstall-VEYL.exe','WebView2Loader.dll')){
        if ($file -eq 'WebView2Loader.dll' -and $env:VEYL_LOADER -ne 'true') {continue}
        for($i=0;$i -lt 24;$i++){
           if ([IO.File]::Exists([IO.Path]::Combine($dir,'veyl.exe'))) {exit}
           try { [IO.File]::Delete([IO.Path]::Combine($dir,$file)); break }
           catch {Start-Sleep -Milliseconds 250}
        }
      }
      try {[IO.Directory]::Delete($dir,$false)} catch {}
    "#;
    powershell(script, dir)
        .env("VEYL_PID", std::process::id().to_string())
        .env("VEYL_LOADER", cfg!(target_env = "gnu").to_string())
        .spawn()
        .map_err(|e| format!("Cleanup could not start. {e}"))?;
    Ok(())
}

fn perform_uninstall_core(install_dir: &str, remove_ai: bool, wipe: bool) -> Result<(), String> {
    let dir = Path::new(install_dir);
    if std::env::current_exe().map_err(|e| e.to_string())? != dir.join("Uninstall-VEYL.exe") {
        return Err("Open Uninstall-VEYL.exe in the installed VEYL folder.".into());
    }
    // Confirm write access before stopping the app or modifying its registration.
    let probe = dir.join(format!(".veyl-write-{}", std::process::id()));
    let probe_file = fs::File::create_new(&probe).map_err(|_| {
        "Right-click Uninstall-VEYL.exe and choose Run as administrator for this installation."
    })?;
    drop(probe_file);
    fs::remove_file(probe).map_err(|e| e.to_string())?;
    stop_veyl(dir)?;
    if let Err(e) = fs::remove_file(dir.join("veyl.exe")) {
        if e.kind() != std::io::ErrorKind::NotFound {
            return Err(format!("Close VEYL and retry. {e}"));
        }
    }
    if remove_ai {
        if let Some(local) = dirs::data_local_dir() {
            let ai_dir = local.join("VEYL").join("ai");
            let rt_exe = ai_dir.join("runtime").join("llama-server.exe");
            let kill_ps = r#"
              $rt=$env:VEYL_AI_RT
              Get-Process -Name 'llama-server' -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $rt } | ForEach-Object { try { $_.Kill(); [void]$_.WaitForExit(3000) } catch {} }
            "#;
            let _ = powershell(kill_ps, dir).env("VEYL_AI_RT", rt_exe).output();
            let _ = fs::remove_dir_all(&ai_dir);
            let _ = fs::remove_dir(local.join("VEYL"));
        }
        let _ = fs::remove_dir_all(std::env::temp_dir().join("VEYL"));
    }
    if wipe {
        let cfg = dirs::config_dir().ok_or("Windows profile unavailable.")?;
        let local = dirs::data_local_dir().ok_or("Local profile unavailable.")?;
        for folder in [
            cfg.join("VEYL"),
            cfg.join("com.veyl.desktop"),
            local.join("com.veyl.desktop"),
        ] {
            if let Err(e) = fs::remove_dir_all(folder) {
                if e.kind() != std::io::ErrorKind::NotFound {
                    return Err(format!(
                        "Could not remove app data. Close VEYL and retry. {e}"
                    ));
                }
            }
        }
    }
    unregister(dir)?;
    schedule_cleanup(dir)
}

#[tauri::command]
async fn get_installer_mode() -> Result<InstallerMode, String> {
    let un = detect_uninstall_mode();
    Ok(InstallerMode {
        mode: if un { "uninstall" } else { "install" }.into(),
        install_dir: detect_current_install_dir(),
        version: APP_VERSION.to_string(),
        profile_found: dirs::config_dir().is_some_and(|p| p.join("VEYL/config.json").is_file()),
        elevated: elevated(),
        ai_storage_mb: if un { recoverable_ai_storage_mb() } else { 0 },
        device: (!un).then(device::read),
    })
}
#[tauri::command]
async fn get_default_install_dir(all_users: bool) -> Result<String, String> {
    let base = if all_users {
        PathBuf::from(std::env::var_os("ProgramFiles").ok_or("Program Files unavailable")?)
    } else {
        dirs::data_local_dir()
            .ok_or("User folder unavailable")?
            .join("Programs")
    };
    Ok(base.join("VEYL").to_string_lossy().into_owned())
}

fn install_files(dir: &Path, self_exe: &Path) -> Result<u64, String> {
    // Stage a full set before swapping. Restore the previous set on a failed rename.
    let stage = dir.join(format!(".veyl-stage-{}", std::process::id()));
    fs::create_dir(&stage).map_err(|e| format!("Cannot write here. Try Just me. {e}"))?;
    let files = if cfg!(target_env = "gnu") {
        vec!["veyl.exe", "Uninstall-VEYL.exe", "WebView2Loader.dll"]
    } else {
        vec!["veyl.exe", "Uninstall-VEYL.exe"]
    };
    let mut moved = Vec::new();
    let mut installed = Vec::new();
    let run = (|| -> Result<u64, String> {
        let mut size = PAYLOAD_EXE.len() as u64;
        fs::write(stage.join("veyl.exe"), PAYLOAD_EXE).map_err(|e| e.to_string())?;
        size += fs::copy(self_exe, stage.join("Uninstall-VEYL.exe")).map_err(|e| e.to_string())?;
        if cfg!(target_env = "gnu") {
            size += fs::copy(
                self_exe.with_file_name("WebView2Loader.dll"),
                stage.join("WebView2Loader.dll"),
            )
            .map_err(|e| e.to_string())?;
        }
        stop_veyl(dir)?;
        for &f in &files {
            if dir.join(f).exists() {
                fs::rename(dir.join(f), stage.join(format!("{f}.old")))
                    .map_err(|e| format!("Close VEYL and retry. {e}"))?;
                moved.push(f);
            }
            fs::rename(stage.join(f), dir.join(f)).map_err(|e| e.to_string())?;
            installed.push(f);
        }
        Ok(size)
    })();
    if run.is_err() {
        for f in installed {
            let _ = fs::remove_file(dir.join(f));
        }
        let mut restored = true;
        for f in moved {
            restored &= fs::rename(stage.join(format!("{f}.old")), dir.join(f)).is_ok();
        }
        if !restored {
            return Err(format!(
                "Previous files preserved in {}. Close VEYL and retry.",
                stage.display()
            ));
        }
    }
    let _ = fs::remove_dir_all(&stage);
    run
}

#[tauri::command]
async fn run_install(
    install_dir: String,
    desktop_shortcut: bool,
    auto_startup: bool,
    fresh_profile: bool,
    all_users: bool,
) -> Result<String, String> {
    let _lock = Operation::begin()?;
    if all_users && !elevated() {
        return Err("Run setup as administrator for All users, or choose Just me.".into());
    }

    tauri::async_runtime::spawn_blocking(move||{
        let dir=PathBuf::from(install_dir.trim());
        if !dir.is_absolute() || dir.file_name().is_none() || dir.components().any(|c| matches!(c,std::path::Component::ParentDir)) {
            return Err("Enter a full folder path for VEYL.".into())
        }
        if dir.is_dir() && !dir.join("Uninstall-VEYL.exe").is_file() && fs::read_dir(&dir).map_err(|e|e.to_string())?.next().is_some(){
            return Err("Choose an empty folder or your existing VEYL installation.".into())
        }
        fs::create_dir_all(&dir).map_err(|e|format!("Cannot create folder. Choose Just me. {e}"))?;
        if !dir.join("Uninstall-VEYL.exe").is_file() && (dir.join("veyl.exe").exists()||dir.join("WebView2Loader.dll").exists()){
            return Err("This location contains another installation. Remove it first or choose the other installation scope.".into())
        }
        let self_exe=std::env::current_exe().map_err(|e|e.to_string())?;
        let size=install_files(&dir,&self_exe)?;
        register(&dir,all_users,desktop_shortcut,auto_startup,size)?;
        let folder=dirs::config_dir().ok_or("Profile folder unavailable")?.join("VEYL");
        fs::create_dir_all(&folder).map_err(|e|e.to_string())?;
        let config=folder.join("config.json");
        if fresh_profile && config.is_file(){
            let stamp=std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(|e|e.to_string())?.as_nanos();
            fs::rename(&config,folder.join(format!("config-backup-{stamp}.json"))).map_err(|e|format!("Cannot back up profile. {e}"))?;
        }
        fs::write(folder.join("setup-startup.txt"),auto_startup.to_string()).map_err(|e|e.to_string())?;
        let path=dir.join("veyl.exe");
        *INSTALLED.lock().map_err(|_|"Could not open installation")?=Some(path.clone());
        Ok(path.to_string_lossy().into_owned())
    }).await.map_err(|e|e.to_string())?
}
#[tauri::command]
async fn run_uninstall(install_dir: String, remove_ai: Option<bool>, wipe_data: bool) -> Result<(), String> {
    let _lock = Operation::begin()?;
    let clean_ai = remove_ai.unwrap_or(true);
    tauri::async_runtime::spawn_blocking(move || perform_uninstall_core(&install_dir, clean_ai, wipe_data))
        .await
        .map_err(|e| e.to_string())?
}
#[tauri::command]
async fn launch_installed_app() -> Result<(), String> {
    let exe = INSTALLED
        .lock()
        .map_err(|_| "No installation")?
        .clone()
        .ok_or("Install VEYL first.")?;
    Command::new(&exe)
        .current_dir(exe.parent().ok_or("Folder unavailable")?)
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}
#[tauri::command]
async fn open_install_folder() -> Result<(), String> {
    let exe = INSTALLED
        .lock()
        .map_err(|_| "No installation")?
        .clone()
        .ok_or("Install VEYL first.")?;
    Command::new("explorer.exe")
        .arg(exe.parent().ok_or("Folder unavailable")?)
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}
#[tauri::command]
fn review_feedback(reason: String, note: String) -> Result<(), String> {
    if !detect_uninstall_mode()
        || !["Glitch", "Crash", "RAM usage", "Performance", "Other"].contains(&reason.as_str())
        || note.chars().count() > 180
    {
        return Err("Choose a reason and keep the note under 180 characters.".into());
    }
    let mut url=format!("https://github.com/rahulchauds001-ux/veyl/issues/new?title=VEYL%205%20feedback%20-%20{}&body=",reason.replace(' ',"%20"));
    for b in note.trim().bytes() {
        url.push_str(&format!("%{b:02X}"))
    }
    let wide: Vec<_> = url.encode_utf16().chain([0]).collect();
    let result = unsafe {
        windows_sys::Win32::UI::Shell::ShellExecuteW(
            std::ptr::null_mut(),
            std::ptr::null(),
            wide.as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            1,
        )
    };
    if result as isize <= 32 {
        return Err("Your browser could not open GitHub. You can close this window.".into());
    }
    Ok(())
}
fn main() {
    if detect_uninstall_mode() && detect_silent_mode() {
        if perform_uninstall_core(&detect_current_install_dir(), true, false).is_err() {
            std::process::exit(1)
        }
        return;
    }
    tauri::Builder::default()
        .on_page_load(|view, payload| {
            if matches!(payload.event(), tauri::webview::PageLoadEvent::Finished) {
                let _ = view.window().show();
            }
        })
        .on_window_event(|_, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if BUSY.load(Ordering::Acquire) {
                    api.prevent_close()
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_installer_mode,
            get_default_install_dir,
            run_install,
            run_uninstall,
            launch_installed_app,
            open_install_folder,
            review_feedback
        ])
        .run(tauri::generate_context!())
        .expect("Unable to start VEYL Setup");
}
