$TaskName = "VEYL_InstantLogon"
if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
    Write-Host "[OK] Removed VEYL instant logon task." -ForegroundColor Green
} else {
    Write-Host "[INFO] VEYL instant logon task was not installed." -ForegroundColor Yellow
}
