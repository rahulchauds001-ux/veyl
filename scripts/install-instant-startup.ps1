<#
.SYNOPSIS
    Registers VEYL for instant zero-delay startup at Windows Logon via Task Scheduler.
    100% user-mode and safe with Riot Vanguard / Valorant.
#>
param(
    [string]$ExePath = "$env:LOCALAPPDATA\VEYL\veyl.exe"
)

if (-not (Test-Path $ExePath)) {
    $fallback = Join-Path $PSScriptRoot "..\src-tauri\target\release\veyl.exe"
    if (Test-Path $fallback) {
        $ExePath = (Resolve-Path $fallback).Path
    } else {
        Write-Host "[ERROR] veyl.exe not found at: $ExePath" -ForegroundColor Red
        Write-Host "Build the app first using build-windows.bat or pass -ExePath <path>" -ForegroundColor Yellow
        exit 1
    }
}

$TaskName = "VEYL_InstantLogon"
$Action   = New-ScheduledTaskAction -Execute $ExePath
$Trigger  = New-ScheduledTaskTrigger -AtLogOn
$Settings = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -ExecutionTimeLimit (New-TimeSpan -Seconds 0) `
    -Priority 4

Register-ScheduledTask `
    -TaskName $TaskName `
    -Action $Action `
    -Trigger $Trigger `
    -Settings $Settings `
    -RunLevel Highest `
    -Force | Out-Null

Write-Host "[OK] VEYL registered for instant logon startup ($ExePath)" -ForegroundColor Green
