<p align="center">
  <img src="assets/veyl-logo.png" width="80" height="80" alt="" />
</p>

<h1 align="center">VEYL</h1>

<p align="center">
  <strong>A desktop notch for Windows 10 and 11</strong><br />
  Change the track, start a timer or pick up a file without leaving your current window.
</p>

<p align="center">
  <a href="https://github.com/rahulchauds001-ux/veyl/releases/latest"><strong>Download for Windows</strong></a> &nbsp; · &nbsp;
  <a href="#quick-start">Quick start</a> &nbsp; · &nbsp;
  <a href="#shortcuts">Shortcuts</a> &nbsp; · &nbsp;
  <a href="#build-on-windows">Build from source</a>
</p>

<p align="center">
  <img src="docs/images/lyrics.png" width="676" alt="VEYL in Classic mode showing the current track, playback controls and a highlighted lyric line" />
  <br />
  <sub>Classic mode · Lyrics view · Captured from VEYL’s built-in browser preview using sample media.</sub>
</p>

VEYL sits at the top of your display. Hover over the notch to open it, choose a tool from the bottom row, then move the pointer away to collapse it. A running timer stays visible in the compact view.

[Music](#music-and-audio) · [Focus](#focus-and-notes) · [Calendar](#today-and-reminders) · [Files](#files-and-clipboard) · [Converter](#file-converter) · [Activity](#system-activity) · [Settings](#customize-veyl) · [Privacy](#data-and-privacy) · [Help](#troubleshooting)

## Quick start

1. Open the [latest release](https://github.com/rahulchauds001-ux/veyl/releases/latest). Under **Assets**, download the VEYL setup file ending in `.exe`. The source archives are for developers.
2. Run the installer. Choose **Just me** for a per-user installation, then launch VEYL.
3. Enter your display name on the welcome screen and select **Start VEYL**.
4. Hover over the top center of your screen. Select the timer icon, then **5m** to start a countdown. Move away to see the remaining time in the notch.

**Which version am I using?** The [v0.1.0 installer notes](https://github.com/rahulchauds001-ux/veyl/releases/tag/v0.1.0) and the public [source configuration](src-tauri/tauri.conf.json) use different version numbers. The source identifies itself as `8.0.0`. Use the release notes for the installer you downloaded. The walkthrough and screenshots below follow the public source, including its sample tracks, files and activity readings.

<details>
<summary><strong>Using the v0.1.0 Windows installer? See its extra controls</strong></summary>

The v0.1.0 release notes describe these additional actions. They may be absent when you build the public source.

| Task | In the v0.1.0 installer |
| --- | --- |
| Silence interruptions | Toggle **Do Not Disturb** in Today or the tray to queue alerts. Press <kbd>Alt</kbd> + <kbd>B</kbd> to mute system audio and pause playback. |
| Move a file to your phone | Use **Instant Drop** and scan its QR code from a phone on the same local Wi-Fi network. |
| Keep a download running | Turn on **Keep Awake** from the notch or tray. Turn it off again when the transfer finishes. |
| Calculate in a note | Start a Scratchpad calculation with an equals sign, for example `= 48 / 6`. |
| Disconnect a drive | Use **Safe Eject** in the removable drive panel before unplugging it. |

</details>

## Shortcuts

| Control | Action |
| --- | --- |
| <kbd>Alt</kbd> + <kbd>N</kbd> | Expand or collapse the notch from another app. |
| <kbd>Alt</kbd> + <kbd>M</kbd> | Toggle the default Windows microphone. Check the mute indicator before speaking. |
| Left and right arrows on the panel | Step through the eight tools. |
| Status ring beside the clock | Jump straight to Focus. |
| VEYL tray icon | Show or hide VEYL, open Settings or quit the app. |

## Music and audio

Start playback in a player that supports Windows media controls. Open **Music** to see the track and artist. Use previous, play/pause and next, or click the progress bar to seek if the player supports it.

- **Switch devices.** Select the headphones icon → **Outputs**, then choose your speakers, headset or display.
- **Adjust one app.** Open **App Mixer** in the same menu. Lower your music while keeping a call at its current volume.
- **Adjust the whole PC.** Scroll over the volume control or use its slider. Click the speaker to mute output. The microphone has a separate control.
- **Follow the lyrics.** Open **Lyrics** to see the active line and the lines that follow. VEYL looks up the track on LRCLIB. Some tracks have only plain text or no match.

## Focus and notes

<p align="center">
  <img src="docs/images/focus.png" width="628" alt="Floating focus timer counting down from 25 minutes with Pause, Reset and quick presets" />
</p>

| To start | Choose |
| --- | --- |
| A work session | **25m Focus** → **Start** |
| A short break | **5m Break** → **Start** |
| A quick countdown | **5m**, **10m** or **15m**. The timer starts immediately. |
| A named timer | **Custom** → enter 1–180 minutes and an optional label → **Go** |

VEYL runs one countdown at a time. Starting a quick timer replaces the current session. A chime marks the end. When the notch is collapsed, a brief alert also appears. Choose the next session when you are ready.

Open **Instant Scratchpad** to jot down a link or a few lines while you work. The note saves locally after you stop typing. **Copy** puts the text on the clipboard and **Clear** empties the note.

## Today and reminders

- **Set a reminder for today.** In **Today & Calendar**, click **+**, enter a title and time, then select **Set**. Leave VEYL running to receive the alert.
- **Connect a calendar.** In **Settings → Profile & Calendar**, paste a private HTTPS `.ics` feed URL and click **Sync**. The next event appears in Today. Changes to the calendar belong in your calendar app.
- **Choose recurring prompts.** In **Settings → Daily Routines**, switch individual meal and break reminders on or off. Each row shows its time window.
- **See Windows alerts.** Open **Settings → Gaming & Boot → Windows Privacy** to review notification access. Only notifications available to VEYL through Windows can appear.

## Files and clipboard

<p align="center">
  <img src="docs/images/shelf.png" width="628" alt="File Shelf with sample image and folder tiles, the clipboard switch and Clear all" />
</p>

Drag files from Explorer onto the notch. VEYL opens the **Shelf** and keeps references to the originals. Hover over a tile for actions such as **Open in Folder**, **Copy Image to Clipboard** and **Quick Compress**. Available actions depend on the file type.

> [!WARNING]
> **Use Clear all in Files to empty the shelf without deleting your files.** The individual × button behaves differently across builds. The v0.1.0 release notes describe removing a tile. In the public [source](src/app.js), × requests deletion to the Recycle Bin and **Shift + ×** requests permanent deletion of the original file or folder.

Select the clipboard icon at the top of the Shelf to see recently copied text. Click a snippet to copy it again, then paste it into the destination app with <kbd>Ctrl</kbd> + <kbd>V</kbd>.

## File converter

<p align="center">
  <img src="docs/images/converter.png" width="628" alt="File Converter with the VEYL logo queued for WebP conversion, resize options and output destination" />
</p>

**Example — make a smaller copy of a screenshot**

1. Open **File Converter** before dragging the screenshot onto the panel. This routes the file to the conversion queue instead of the Shelf.
2. Select **WEBP** and **50% scale** to halve both dimensions. For a JPEG with adjustable quality, choose **JPG**.
3. Choose **Same folder** or **Desktop**, then click **Convert**. For a file named `capture.png`, the WebP output is `capture_converted.webp` in the source build.

You can queue several files together. JPG, PNG and WebP are image outputs. **PDF** creates a separate single-page document for each image. **MP4** needs an FFmpeg installation with `libx264` available on the Windows PATH.

The source build reuses output names. Rename a previous conversion before repeating it if you need to keep both copies.

## System activity

<p align="center">
  <img src="docs/images/activity.png" width="628" alt="Activity showing example CPU, memory and GPU usage with a list of four processes" />
</p>

Open **Activity** to see CPU load, memory use and the busiest processes. The panel refreshes about every 1.5 seconds while open. The values above are preview data, not performance benchmarks.

GPU usage and temperature in this source revision use NVIDIA NVML. On AMD or Intel systems, **N/A** can be expected. CPU temperature also depends on the sensors Windows exposes.

When a supported Bluetooth device reports its battery level, VEYL can show the percentage and alert you at 20% or below.

## Customize VEYL

Open the gear at the end of the dock or choose **Settings** from the system tray.

| Panel | Options |
| --- | --- |
| **Appearance** | Choose **Classic** for a notch flush with the screen edge or **Floating** for a detached pill. Toggle Liquid Glass and Album Color Gradient independently. |
| **Material & Display** under Appearance | Adjust scale from 85% to 120% and select the monitor that should host VEYL. |
| **Profile & Calendar** | Edit the display name, turn lyric lookup on or off and manage the calendar feed. |
| **Daily Routines** | Enable only the reminders you want. |
| **Gaming & Boot** | Set fullscreen auto-hide, logon startup, notification access and update checks. |

### Updates and removal

Use [GitHub Releases](https://github.com/rahulchauds001-ux/veyl/releases) to compare versions and read what changed. In builds with an update repository field, enter `rahulchauds001-ux/veyl` and select **Check**. **Install** downloads and launches the offered installer. If the version numbers differ between the app and the release page, check the release notes manually.

For the v0.1.0 installer, go to **Windows Settings → Apps → Installed apps → VEYL → Uninstall**. Copy any notes you want to keep before choosing data cleanup.

## Data and privacy

| Feature | What happens in the public source |
| --- | --- |
| Profile, scratchpad and reminders | Stored in readable JSON at `%APPDATA%\VEYL\config.json`. The file can also contain a private calendar URL. Keep it out of bug reports. |
| Clipboard | VEYL reads copied text in the background and keeps up to 15 distinct entries in memory. Clearing the displayed list does not erase the native cache. Quit VEYL to end the session. |
| Music and lyrics | Playback controls use Windows media sessions. When lyrics are enabled, track and artist information can be sent to LRCLIB. |
| Calendar | VEYL retrieves events from the feed URL you supply. Treat the URL like a private link. |
| File conversion | Image processing runs locally in Rust. MP4 conversion invokes the local FFmpeg executable. |
| Update checks | VEYL queries the configured GitHub repository for its latest release. |

## Troubleshooting

<details>
<summary><strong>The notch is missing or appears on the wrong display</strong></summary>

Choose **Show / Hide VEYL** from the tray. Leave fullscreen mode, then check **Appearance → Display Monitor** and **Gaming & Boot → Auto-Hide in Fullscreen Games**. If the panel is visible but collapsed, press <kbd>Alt</kbd> + <kbd>N</kbd>.

</details>

<details>
<summary><strong>Music controls work but the lyrics are empty</strong></summary>

Enable **Synced Line-by-Line Lyrics** in **Profile & Calendar**. Start another track to trigger a fresh lookup. Confirm that the player supplies the title and artist and that LRCLIB is reachable.

</details>

<details>
<summary><strong>A file lands on the Shelf or a conversion fails</strong></summary>

Open **File Converter** first and drag the original file from Explorer again. Check that the destination is writable. For MP4, run <code>ffmpeg -version</code> in a new terminal and restart VEYL after updating PATH.

</details>

<details>
<summary><strong>I see sample tracks or files when I open index.html</strong></summary>

The standalone frontend uses a built-in demo. Launch the installed Windows app or run the Tauri development build to connect to real media sessions, devices and files.

</details>

## Build on Windows

The frontend uses plain HTML, CSS and JavaScript. The desktop host uses Rust and Tauri 2. Install Git, the Rust MSVC toolchain, Visual Studio Build Tools with **Desktop development with C++** and a Windows SDK, and the WebView2 Runtime.

Run these commands in PowerShell from a development folder.

```powershell
git clone https://github.com/rahulchauds001-ux/veyl.git
cd veyl
cargo install tauri-cli --version "^2" --locked
cargo tauri dev
```

To preview just the interface, open [src/index.html](src/index.html) from a local checkout in a browser. [The bridge](src/bridge.js) supplies sample data when Tauri is unavailable. All screenshots in this guide were captured this way.

### Package an installer

Quit VEYL and save your work first. Both build scripts stop running instances of `veyl.exe`. Run one script from the repository root.

| Command | Output |
| --- | --- |
| `.\build-windows.bat` | Standard Tauri bundles under `src-tauri\target\release\bundle\` and the executable at `src-tauri\target\release\veyl.exe` |
| `.\build-dark-setup.bat` | Builds the app, embeds it in the custom installer and copies `VEYL-Setup-v8.0.exe` to the repository root |

### Where the code lives

| Area | Starting points |
| --- | --- |
| Layout and animation | [Markup](src/index.html) · [Styles](src/styles.css) · [Interaction logic](src/app.js) |
| Desktop integration | [Native commands and event handlers](src-tauri/src/lib.rs) · [Hotkeys](src-tauri/src/hotkeys.rs) · [Preferences](src-tauri/src/config.rs) |
| Playback and sound | [Media sessions and lyrics](src-tauri/src/media.rs) · [Output devices](src-tauri/src/audio_devices.rs) · [App mixer](src-tauri/src/audio_mixer.rs) |
| Utilities | [File operations](src-tauri/src/files.rs) · [System activity](src-tauri/src/stats.rs) · [Bluetooth](src-tauri/src/bluetooth.rs) · [Updates](src-tauri/src/updater.rs) |
| Setup | [Custom installer](installer-app/) · [Startup scripts](scripts/) · [Tauri configuration](src-tauri/tauri.conf.json) |

## Feedback

If VEYL has earned a spot on your desktop, **[star the repository](https://github.com/rahulchauds001-ux/veyl)** so you can find it again. To hear about new builds, choose **Watch → Custom → Releases** on GitHub.

[Report an issue](https://github.com/rahulchauds001-ux/veyl/issues/new) with your Windows version, VEYL version, installation method and the steps that reproduce the problem. For layout issues, include display scaling and monitor count. For media issues, include the player name. Remove personal information from screenshots and logs before posting.
