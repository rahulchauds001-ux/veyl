@echo off
setlocal
cd /d "%~dp0"
set "CARGO_TARGET_DIR="
title VEYL v5.0.3 — Dark Setup EXE Builder
echo ====================================================
echo   VEYL v5.0.3 — Custom Dark Setup EXE Builder
echo ====================================================
echo.
echo [1/3] Building VEYL v5.0.3 core executable...
cargo tauri build --no-bundle
if errorlevel 1 (
    echo [ERROR] Core build failed.
    pause
    exit /b 1
)

echo [2/3] Embedding veyl.exe into Dark Setup Installer...
if not exist "installer-app\src-tauri\payload" mkdir "installer-app\src-tauri\payload"
copy /Y "src-tauri\target\release\veyl.exe" "installer-app\src-tauri\payload\veyl.exe" >nul
if errorlevel 1 goto copy_failed

echo [3/3] Compiling VEYL-Setup-v5.0.3.exe...
pushd installer-app
cargo tauri build --no-bundle
if errorlevel 1 (
    popd
    echo [ERROR] Dark setup build failed.
    pause
    exit /b 1
)
popd

copy /Y "installer-app\src-tauri\target\release\veyl-setup.exe" "VEYL-Setup-v5.0.3.exe" >nul
if errorlevel 1 goto copy_failed
echo.
echo ====================================================
echo   [SUCCESS] VEYL-Setup-v5.0.3.exe Ready!
echo ====================================================
echo Share this single file with friends: VEYL-Setup-v5.0.3.exe
echo.
set /p RUNNOW="Launch VEYL-Setup-v5.0.3.exe right now? (Y/N): "
if /I "%RUNNOW%"=="Y" start "" "VEYL-Setup-v5.0.3.exe"
pause
exit /b 0

:copy_failed
echo [ERROR] Copy failed. Check the output folder and close any running VEYL Setup.
pause
exit /b 1
