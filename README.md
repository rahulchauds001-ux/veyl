<p align="center">
  <img src="assets/veyl-logo.png" width="80" height="80" alt="VEYL" />
</p>

<h1 align="center">VEYL 5.0.3</h1>

<p align="center">
  A desktop notch for Windows 10 and 11. Control music, launch apps and keep files within reach.
</p>

<p align="center">
  <a href="https://github.com/rahulchauds001-ux/veyl/releases/download/v5.0.3/VEYL-Setup-v5.0.3.exe"><strong>Download VEYL 5.0.3 for Windows (x64)</strong></a> &nbsp; · &nbsp;
  <a href="https://github.com/rahulchauds001-ux/veyl/releases/tag/v5.0.3">Release notes</a> &nbsp; · &nbsp;
  <a href="#build-on-windows">Build from source</a>
</p>
<p align="center"><sub>Unsigned installer · Windows 10/11 x64 · Microsoft Edge WebView2 required</sub></p>

**Installing VEYL** — Run `VEYL-Setup-v5.0.3.exe`. Keep **Start fresh** unchecked to preserve your profile. If you already use v8, this is a lower version and uses the same installation and profile. Use a separate machine to try it without replacing v8.

<p align="center">
  <img src="docs/images/lyrics.png" width="676" alt="VEYL with music controls and synced lyrics" /><br />
  <sub>Classic mode with sample media from the earlier Windows build</sub>
</p>

## What's new in 5.0.3

Press **Alt+K** to open Commands. Type an app name or a saved routine, then press Enter. Under **Settings → VEYL Pilot**, create custom routines, save workspaces and set up conditional actions. **Alt+M** still toggles Windows microphone mute.

This edition removes the speech assistant, wake-word settings, spoken replies and model store. Previous assistant preferences are ignored. Normal updates preserve notes, profile data and saved workflows. The update checker now reads the installed package version.

## Three ways to use the island

- Glance shows one primary activity with room for a second signal. Hover opens the full dashboard by default. V3.0.0 Quick Peek migrates to Full once. Select Quick Peek again in Appearance to keep it. Click only is preserved. In Peek, swap activities with the chip. Click the body or press Alt+N to open the dashboard. Escape backs out. On a focused compact bar, Down opens Peek.
- In Appearance, choose Quick peek, Full dashboard or Click only. The shield in the quick actions or tray masks VEYL. Enable it before sharing a desktop. Windows presentation detection does not cover every sharing tool.
- Click the Today event summary to prepare audio or notes. No automatic meeting joins. Group Shelf files for this session. Successful batches retain the most recent 100 outputs in this session. Resume skips finished inputs. Use Show, Shelf or Phone QR on a selected result. Sharing runs over local HTTP on a trusted network for up to 120 seconds. Stop cancels a running transfer.
- Pip distinguishes a drop, interrupted work, and saved results. Hover and follow controls are independent. Activity falls back to GPU Engine counters if NVML does not supply utilization. Some drivers may expose neither usage nor temperature.
- This is an in-place upgrade under com.veyl.desktop. Install on a separate Windows test machine if VEYL 2 needs to remain installed. Keep Start fresh off when upgrading an existing profile.

File results cover supported file types directly in Downloads, Desktop, Documents and Pictures. Nested folders and other disks are outside the scan. The PDF converter exports page 1 to JPG, PNG or WEBP. An error leaves the failed item queued. A saved output has a Show link.

Setup turns on sign-in launch by default. Windows decides when to run sign-in entries. Existing VEYL data is preserved unless the user explicitly chooses a reset or removal. Feedback is optional and appears after removal. Choosing Review on GitHub opens a prefilled public issue in the browser. The user decides whether to submit. Nothing is sent by simply uninstalling.

## Automatic performance

This version sorts after 2.0.0. The bundle ID and existing user profile location stay the same.

The dark setup shows the detected RAM and recommended profile before installation. The same app runs on every PC and checks again when launched. See **Settings → Profile & Calendar** for the active profile and reason. Detection uses Windows APIs locally. If installed RAM is unavailable, the app uses Windows-visible memory and falls back to Balanced if both readings fail.

| Installed RAM | Default | Activity refresh while open | Bluetooth scan | App list retained after closing Commands |
| --- | --- | --- | --- | --- |
| Up to 6 GB | Lite | 3 s | 120 s | Released immediately |
| Over 6 through 12 GB | Balanced | 2.2 s | 75 s | 30 s |
| Over 12 GB | Standard | 1.5 s | 45 s | 90 s |

Available memory below 3 GiB caps the profile at Balanced. Below 1.5 GiB or with Windows Battery Saver enabled, VEYL selects Lite. Memory thresholds for recovery are 2 GiB and 3.5 GiB to prevent repeated switches. The existing drive watcher samples device state approximately every 2.5 seconds. Only changed status is pushed to the UI. Pip gaze and the audio visualizer refresh less often in lighter profiles. Hover, clicks, playback controls and focus timers retain their timing. No applications are closed and no system power settings are changed by this policy.

On Windows systems reporting a mobile chassis and a valid, non-UPS battery, Activity shows its percentage. Hover the percentage to see its status. The initial reading is silent. Changes between plugged in, charging and unplugged, reaching 100% on AC and dropping to 20% unplugged can trigger island alerts. DND queues the alerts. Pip shows tired eyes on low battery. The percentage stays hidden on devices without a valid reading.

## Command Bar

After onboarding, press **Alt+K** or click **Commands** beside the clock. Use **Ctrl+K** inside VEYL if another application owns Alt+K. Use the arrow keys to select, Enter to act and Esc to return to the previous tab. Ctrl+Enter reveals a selected file or app shortcut in Explorer. Click a star or use Ctrl+P to pin up to eight supported actions.

| Example | Action |
| --- | --- |
| `chrome kholo`, `app spotify` | Find a Windows Start menu shortcut and open it |
| `win teams` | Switch to a matching open window |
| `file invoice` | Find a document or media file by part of its name |
| `this pc`, `downloads`, `documents` | Open Explorer |
| `mic off`, `mic on`, `volume 35` | Change the active microphone mute state or output volume |
| `mix spotify 30`, `mix discord mute` | Set the selected active app's volume or mute state |
| `output`, `output head` | Choose a Windows audio output |
| `10 min ka timer`, `timer 5`, `dnd on` | Start a 1–180 minute timer or change manual DND |
| `note Follow up tomorrow` | Append a line to the local Scratchpad |
| `= (250 + 50) * 3` | Calculate and copy the result |
| `bluetooth`, `wi-fi`, `display`, `task manager` | Open the corresponding Windows page or utility |
| `web tauri docs`, `yt jazz music` | Search Google or YouTube in the default browser |
| `activity`, `clipboard`, `lyrics`, `converter` | Open the relevant VEYL view |

### Scope and privacy

The command bar uses a local set of English and Hinglish patterns. Typed commands use local patterns without a language model or shell prompt. It does not retain typed search history. Only explicit web searches send query text to a search provider. A note is saved as Scratchpad content and a copied result goes to the Windows clipboard. Window titles are requested when you use the window selector and discarded when it closes. Pip gaze remains independent of this feature.

App lookup reads .lnk entries in the two standard Start menu Programs directories on demand, up to 4,000 entries per root, six levels deep. It caches up to 1,500 results while in use, with retention after closing determined by the profile. Apps without such shortcuts, including some Store apps, may be absent. File search reads up to 1,800 immediate entries per folder in Downloads, Desktop, Documents and Pictures, with up to 24 matching results. It skips hidden and system files and only offers common document, picture, audio and video formats. It does not index drives or search file contents. Closing a window or removing a file before selection may invalidate a result. Windows can limit switching to some windows. Results and device lists depend on the current Windows account.

### Development

- `src/commands.js` handles the catalog, parser, favourites, results, race checks and keyboard commands.
- `src-tauri/src/command_bar.rs` implements bounded folder search, window selection, settings shortcuts and browser search. Native choices are resolved again before use.
- `src-tauri/src/hotkeys.rs` registers Alt+K. The app keeps Alt+N, Alt+M and Alt+B.
- `src/app.js` and `src/styles.css` include the spring transition with continuous album art and Pip movement.
- Run `python tests/command_smoke.py` with Python Playwright and Chromium installed. The test uses a mock API, runs offline and does not control the host.

## Pip

Pip is a single canvas companion inside the island. Onboarding comes first. Settings → Appearance lets you turn off Pip or just cursor and window following. Existing profiles keep their saved visibility and following preferences.

- Tap once for a smile and twice for a wink. Three pointer taps within 950 ms bring out a short grumpy expression. Tap a sleeping Pip to wake it.
- Hold for 520 ms or Shift-click for Focus during a timer, Music during playback, or Shelf otherwise.
- Right-click to switch Watch on or off for this track. Video detection uses Windows media information. Browsers sometimes report a video as audio or omit media information entirely.
- Pip glances toward a new foreground window and follows the pointer. Blinks, brief glances and naps use one-shot timers. Pip uses existing audio levels to move with music.
- Pip reacts to file drops, successful conversions, detected completed downloads and finished timers. Download signals are best effort for the most recent named partial file in the standard Downloads folder. Short or concurrent downloads can be missed.
- A low unplugged laptop battery at 20% or below gives Pip tired eyes. DND still allows taps. Video follows cursor movement, then looks back down. Detected full-screen games quiet Pip. Live eyes, the default, keeps gaze and blink active even with Windows animation effects disabled. Select Windows to follow the OS preference or Still to stop eye motion. Borderless games may not report full-screen status.

Pip samples direction using the existing Windows hit-test worker. The frontend receives coarse directions. Pip does not read window titles, take screenshots, listen to the microphone or run an AI model. No additional runtime dependency is required.

## Features
- **Click-through and spring motion**: Smooth hover expand/collapse without window resize flicker.
- **Music & Live Lyrics**: Native Windows SMTC media controls, album-art ambient glow, synced lyrics, beat-reactive EQ, 1-click Audio Output Switcher & Per-App Volume Mixer.
- **Instant Scratchpad**: Auto-saved quick notes directly in the notch.
- **Focus & Quick Timers**: 25m/5m Pomodoro + 1-click 5m/10m/15m/Custom countdown timers with soft chime alerts.
- **File Shelf & Batch Converter**: Drag-and-drop shelf with 1-click Copy Image to Clipboard, Quick Compress, Open in Folder, Recycle Bin delete, and built-in image/PDF converter.
- **System Activity & Bluetooth HUD**: Live CPU/RAM and supported NVIDIA GPU stats, Bluetooth battery levels, Windows notifications, global hotkeys (`Alt+N`, `Alt+M`), and GitHub Auto-Updater.

## Build on Windows

Use the x64 MSVC Rust toolchain, Visual Studio C++ build tools, the Windows SDK and Tauri CLI v2. The dark setup and app require the Microsoft Edge WebView2 Runtime.

1. Double-click **`build-dark-setup.bat`** to compile the single-file dark installer **`VEYL-Setup-v5.0.3.exe`**.
2. Or double-click **`build-windows.bat`** for the standard NSIS installer.

The installer creates a separate profile under each Windows account. To reset an existing profile during installation, select **Start fresh**. This archives the configuration in the same account's VEYL folder. Leave it unchecked for a normal upgrade. The backup contains the previous notes and settings.

## Alternate Windows GNU build

Run `bash scripts/build-gnu.sh` on a host with Rust's Windows GNU target, MinGW-w64 and NSIS 3. This route packages the x64 WebView2 loader beside the custom dark installer in a single setup EXE in `dist`. The loader also installs next to the app. The Windows MSVC route uses the standard static loader.

## Pip interaction tests

For development only, install Python Playwright and its Chromium browser, then run `python tests/pip_smoke.py`. Set `CHROMIUM` to use an existing Chromium executable. The suite exercises the shipped UI offline with simulated Tauri events. The mock is outside the bundled web assets. See BUILD-AUDIT.md for test coverage and Windows checks still needed.
