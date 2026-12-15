@echo off
title VEYL v8.0 — Dark Setup EXE Builder
echo ====================================================
echo   VEYL v8.0 — Custom Dark Setup EXE Builder
echo ====================================================
echo.
echo [1/3] Building VEYL v8.0 core executable...
taskkill /F /IM veyl.exe >nul 2>nul
cargo tauri build --no-bundle
if errorlevel 1 (
    echo [ERROR] Core build failed.
    pause
    exit /b 1
)

echo [2/3] Embedding veyl.exe into Dark Setup Installer...
if not exist "installer-app\src-tauri\payload" mkdir "installer-app\src-tauri\payload"
copy /Y "src-tauri\target\release\veyl.exe" "installer-app\src-tauri\payload\veyl.exe" >nul

echo [3/3] Compiling VEYL-Setup-v8.0.exe...
pushd installer-app
cargo tauri build --no-bundle
if errorlevel 1 (
    popd
    echo [ERROR] Dark setup build failed.
    pause
    exit /b 1
)
popd

copy /Y "installer-app\src-tauri\target\release\veyl-setup.exe" "VEYL-Setup-v8.0.exe" >nul
echo.
echo ====================================================
echo   [SUCCESS] VEYL-Setup-v8.0.exe Ready!
echo ====================================================
echo Share this single file with friends: VEYL-Setup-v8.0.exe
echo.
set /p RUNNOW="Launch VEYL-Setup-v8.0.exe right now? (Y/N): "
if /I "%RUNNOW%"=="Y" start "" "VEYL-Setup-v8.0.exe"
pause
