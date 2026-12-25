@echo off
title VEYL v5.0.3 Windows Builder
echo ====================================================
echo   VEYL v5.0.3 — Windows 10/11 Release Builder
echo ====================================================
echo.

setlocal
set "CARGO_TARGET_DIR="

where cargo >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Rust/Cargo not found. Install from https://rustup.rs and retry.
    pause
    exit /b 1
)

where cargo-tauri >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [INFO] Installing tauri-cli v2...
    cargo install tauri-cli --version "^2"
)

echo [INFO] Building optimized VEYL v5.0.3 .exe and installer...
cd /d "%~dp0src-tauri"
cargo tauri build

if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Build failed. Check the output above.
    pause
    exit /b 1
)

echo.
echo ====================================================
echo   [SUCCESS] VEYL v5.0.3 Build Complete!
echo ====================================================
echo Direct EXE : src-tauri\target\release\veyl.exe
echo Installer  : src-tauri\target\release\bundle\nsis\VEYL_5.0.3_x64-setup.exe
echo.
set /p LAUNCH="Launch VEYL v5.0.3 right now? (Y/N): "
if /I "%LAUNCH%"=="Y" start "" "%~dp0src-tauri\target\release\veyl.exe"
pause
