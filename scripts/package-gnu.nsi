; GNU builds of WebView2 use a separate loader. Keep the dark Tauri UI.
Unicode true
Name "VEYL Setup"
OutFile "${DIST}/VEYL-Setup-v5.0.0.exe"
Icon "../installer-app/src-tauri/icons/icon.ico"
RequestExecutionLevel user
SilentInstall silent
AutoCloseWindow true
SetCompressor zlib
VIProductVersion "5.0.0.0"
VIAddVersionKey "ProductName" "VEYL"
VIAddVersionKey "FileVersion" "5.0.0"
VIAddVersionKey "ProductVersion" "5.0.0"
VIAddVersionKey "FileDescription" "VEYL Setup for Windows x64"
VIAddVersionKey "LegalCopyright" "VEYL contributors"

Section
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File "/oname=VEYL-Setup-UI.exe" "${RELEASE}/veyl-setup.exe"
  File "${RELEASE}/WebView2Loader.dll"
  SetOutPath "$TEMP"
  ClearErrors
  ExecWait '"$PLUGINSDIR\VEYL-Setup-UI.exe"' $0
  IfErrors fail
  StrCmp $0 0 done
  fail:
    MessageBox MB_ICONSTOP "VEYL Setup could not start or closed unexpectedly. Check that you have 64-bit Windows 10/11 and the Microsoft Edge WebView2 Runtime."
    SetErrorLevel 1
    Goto end
  done:
    SetErrorLevel 0
  end:
SectionEnd
