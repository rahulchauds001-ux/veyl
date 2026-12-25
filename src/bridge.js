/* ==========================================================================
   VEYL 3 Bridge — Native Tauri v2 IPC + High-Fidelity Preview Fallback
   Zero-blocking IPC · Live Clipboard · Audio/Mic · Pomodoro · ICS · Monitors
   ========================================================================== */

(function initAuraBridge() {
  const isTauri = Boolean(window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke);

  const preview = !isTauri && location.search === "?preview";
  const ART_PAPER_SKY = `<svg viewBox="0 0 160 160" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#4167af"/><stop offset=".51" stop-color="#ffbea5"/><stop offset=".75" stop-color="#fee1b2"/><stop offset="1" stop-color="#48588b"/></linearGradient>
      <linearGradient id="lake" x2="0" y2="1"><stop stop-color="#dda6ae"/><stop offset="1" stop-color="#25457a"/></linearGradient>
    </defs>
    <rect width="160" height="160" fill="url(#sky)"/>
    <circle cx="93" cy="66" r="24" fill="#fff2cf"/>
    <path fill="#927fa0" d="M0 74 28 53 41 68 51 65 95 98 143 65 160 83V108H0Z"/>
    <path fill="#525686" d="M0 70 14 61 39 82 43 80 69 95 104 91 125 79 131 80 160 57V109H0Z"/>
    <path fill="#243969" d="M0 79 26 90 43 91 67 101 119 95 160 69V110H0Z"/>
    <path fill="url(#lake)" d="M0 103h160v57H0z"/>
    <path stroke="#ffddbf" opacity=".7" d="M69 105h42m-28 4h20m-28 4h30m-21 6h13m-3 3h14m-30 7h22m-10 7h8"/>
    <path fill="#142344" d="M0 85 33 106 58 114 22 119 0 128ZM160 101 137 110 109 120 154 119 130 127 77 147 0 140V160H160Z"/>
    <path stroke="#172341" fill="none" stroke-width="1.7" d="M31 30q6-1 9 4 2-6 10-8m9 15q4-1 6 2 1-4 7-5"/>
  </svg>`;
  const ART_MIDNIGHT = `<svg viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g2" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#312e81"/><stop offset="55%" stop-color="#7c3aed"/><stop offset="100%" stop-color="#db2777"/></linearGradient></defs><rect width="80" height="80" rx="14" fill="url(#g2)"/><circle cx="40" cy="40" r="22" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="2"/><circle cx="40" cy="40" r="10" fill="rgba(255,255,255,0.88)"/></svg>`;
  const ART_EMERALD = `<svg viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g3" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#064e3b"/><stop offset="60%" stop-color="#059669"/><stop offset="100%" stop-color="#34d399"/></linearGradient></defs><rect width="80" height="80" rx="14" fill="url(#g3)"/><path d="M16 58 Q40 22 64 58" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="3" stroke-linecap="round"/><circle cx="40" cy="34" r="7" fill="rgba(255,255,255,0.85)"/></svg>`;

  const DEMO_TRACKS = [
    {
      title: "Paper Sky",
      artist: "Lumen Coast",
      album: "Summer Tapes",
      durationSec: 223,
      colors: ["#4e78c5", "#976278"],
      artSvg: ART_PAPER_SKY,
      lyrics: [
        { timeSec: 0, text: "Drifting past the morning glow" },
        { timeSec: 5, text: "We fold the summer light" },
        { timeSec: 11, text: "into paper birds tonight" },
        { timeSec: 17, text: "and send them through the sky" },
        { timeSec: 23, text: "weightless over quiet streets" },
        { timeSec: 29, text: "every color starts to breathe" }
      ]
    },
    {
      title: "Midnight Pulse",
      artist: "Kairo",
      album: "Afterhours",
      durationSec: 198,
      colors: ["#9333ea", "#6d28d9"],
      artSvg: ART_MIDNIGHT,
      lyrics: [
        { timeSec: 0, text: "City lights on wet asphalt" },
        { timeSec: 5, text: "Zero static in the frame" },
        { timeSec: 11, text: "Hold the angle, quiet breath" },
        { timeSec: 17, text: "Neon fading in the glass" },
        { timeSec: 23, text: "Running silent till the dawn" }
      ]
    },
    {
      title: "Monsoon Drift",
      artist: "Aether",
      album: "Calm Tape",
      durationSec: 245,
      colors: ["#059669", "#065f46"],
      artSvg: ART_EMERALD,
      lyrics: [
        { timeSec: 0, text: "Warm rain taps against the pane" },
        { timeSec: 5, text: "Steam rising from the cup" },
        { timeSec: 11, text: "Slowing down the rush of noon" },
        { timeSec: 17, text: "Everything falls into place" }
      ]
    }
  ];

  let demoTrackIdx = 0;
  let demoPlaying = true;
  let demoPos = 7;
  let demoVolume = 72;
  let demoSpeakerMuted = false;
  let demoMicMuted = false;
  const demoClipboard = [
    { id: "c1", text: "#0a84ff", preview: "#0a84ff", time: "08:40" },
    { id: "c2", text: "https://veyl.app/releases", preview: "https://veyl.app/releases", time: "08:32" },
    { id: "c3", text: "Weekly sync notes — Q4 roadmap", preview: "Weekly sync notes — Q4 roadmap", time: "08:15" }
  ];

  if (preview) setInterval(() => {
    if (!isTauri && demoPlaying) {
      demoPos += 1;
      if (demoPos >= DEMO_TRACKS[demoTrackIdx].durationSec) demoPos = 0;
    }
  }, 1000);

  const DEFAULT_CONFIG = {
    userName: "",
    notchStyle: "classic",
    glassMaterial: false,
    appearanceMode: "oled",
    gradientPreset: "midnight",
    customGradientA: "#0f172a",
    customGradientB: "#1e3a8a",
    gradientIntensity: 0.55,
    glassBlur: 28,
    wallpaperAdaptive: false,
    noteFolders: [
      { id: "quick", name: "Quick Notes", content: "", pinned: true },
      { id: "personal", name: "Personal", content: "", pinned: false },
      { id: "work", name: "Work", content: "", pinned: false }
    ],
    activeNoteFolder: "quick",
    customWorkflows: [],
    rememberedItems: [],
    preferredBrowser: "",
    pipSfx: false,
    privacyClipboardFilter: true,
    browserBridgeEnabled: true,
    conditionalRules: [],
    savedWorkspaces: [],
    dynamicAlbumColors: true,
    showLyrics: true,
    commandPins: [],
    pipEnabled: true,
    pipFollow: true,
    pipMotion: "live",
    autoHideFullscreen: true,
    instantStartup: true,
    accentColor: "#0a84ff",
    onboarded: false,
    notchScale: 1.0,
    monitorIndex: 0, monitorId: "", hoverMode: "full", islandMotion: "smooth", hoverPreferenceSet:false, manualPrivacy: false,
    calendarIcsUrl: "",
    scratchpad: "", waterReminderEnabled: false, gameBoostEnabled: false, dndEnabled: false, boostWhitelist: ["chrome.exe", "discord.exe", "spotify.exe", "obs64.exe", "veyl.exe"],
    updateRepo: "",
    pomodoroWorkMin: 25,
    pomodoroBreakMin: 5,
    routines: [
      { id: "breakfast", label: "Breakfast & Coffee", message: "Morning fuel time — grab your breakfast & coffee.", startHour: 8, startMinute: 0, endHour: 9, endMinute: 0, icon: "coffee", enabled: false },
      { id: "lunch", label: "Lunch Break", message: "Step away for a bit — it's lunch time.", startHour: 13, startMinute: 0, endHour: 14, endMinute: 0, icon: "clock", enabled: false },
      { id: "chai", label: "Evening Chai / Coffee", message: "Take a quick break for evening chai or coffee.", startHour: 16, startMinute: 0, endHour: 18, endMinute: 30, icon: "coffee", enabled: false },
      { id: "dinner", label: "Dinner Time", message: "Time to wrap up and have dinner.", startHour: 20, startMinute: 0, endHour: 21, endMinute: 30, icon: "moon", enabled: false },
      { id: "snack", label: "Late Snack", message: "Grab a light snack & hydrate if you're still up.", startHour: 22, startMinute: 0, endHour: 23, endMinute: 0, icon: "clock", enabled: false }
    ],
    customReminders: [],
    tasks: []
  };

  async function invoke(cmd, args = {}) {
    if (isTauri) {
      return window.__TAURI__.core.invoke(cmd, args);
    }

    switch (cmd) {
      case "get_startup_metrics":
        return { bootToWindowMs: 240, uptimeSec: 12 };
      case "get_browser_page_context":
        return { title: "", url: "", selection: "", text: "", updatedAt: "" };
      case "list_drives":
        return [{ letter: "C:", path: "C:\\", kind: "Local Disk", freeGb: 184.2, totalGb: 476.0 }];
      case "search_files_advanced":
        return [];
      case "file_operation":
      case "mouse_control":
      case "system_power_action":
      case "resume_workspace":
      case "open_whatsapp_reply":
        return "Available in Windows build";
      case "capture_workspace":
        return [];
      case "calculate_emi": {
        const p = Math.max(0, (args.price || 0) - (args.downPayment || 0));
        const n = Math.max(1, args.tenureMonths || 60);
        const r = (args.annualRate || 0) / 12 / 100;
        const emi = r <= 0 ? p / n : (p * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
        const total = emi * n;
        return { principal: Math.round(p), monthlyEmi: Math.round(emi), totalInterest: Math.round(total - p), totalPayable: Math.round(total), tenureMonths: n };
      }
      case "list_detected_browsers":
        return [
          { id: "chrome", name: "Google Chrome", path: "chrome.exe", detected: true },
          { id: "brave", name: "Brave Browser", path: "brave.exe", detected: true },
          { id: "edge", name: "Microsoft Edge", path: "msedge.exe", detected: true }
        ];
      case "open_browser_tabs":
        return `Opened ${(args.urls || []).length} tab(s)`;
      case "manage_active_window":
        return `Window ${args.action || "updated"}`;
      case "type_text_unicode":
      case "send_edit_shortcut":
        return "OK";
      case "capture_screenshot":
        return { path: "VEYL_Shot_Preview.png", width: 1920, height: 1080, copiedToClipboard: true, ocrText: "" };
      case "get_clipboard_text_now":
        return "";
      case "get_wallpaper_backdrop_full":
        return null;
      case "command_choices": return [];
      case "command_hotkey_ready": return false;
      case "command_run": throw Error("Open the Windows build to run this shortcut.");
      case "set_audio_mute": return args.capture ? (demoMicMuted=args.muted) : (demoSpeakerMuted=args.muted);
      case "get_config": {
        if (preview) return { ...structuredClone(DEFAULT_CONFIG), onboarded: true };
        try {
          const saved = localStorage.getItem("veyl_profile_v1");
          return saved ? { ...structuredClone(DEFAULT_CONFIG), ...JSON.parse(saved) } : structuredClone(DEFAULT_CONFIG);
        } catch {
          return structuredClone(DEFAULT_CONFIG);
        }
      }
      case "update_config": {
        if (preview) return null;
        try { localStorage.setItem("veyl_profile_v1", JSON.stringify(args.cfg)); } catch {}
        return null;
      }
      case "get_media_state": {
        if (!preview) return { active: false };
        const t = DEMO_TRACKS[demoTrackIdx];
        return {
          active: true,
          title: t.title,
          artist: t.artist,
          album: t.album,
          isPlaying: demoPlaying,
          positionSec: demoPos,
          durationSec: t.durationSec,
          thumbnailDataUrl: null,
          demoColors: t.colors,
          demoArtSvg: t.artSvg
        };
      }
      case "media_action": {
        if (args.action === "toggle") demoPlaying = !demoPlaying;
        if (args.action === "next") { demoTrackIdx = (demoTrackIdx + 1) % DEMO_TRACKS.length; demoPos = 5; }
        if (args.action === "prev") { demoTrackIdx = (demoTrackIdx - 1 + DEMO_TRACKS.length) % DEMO_TRACKS.length; demoPos = 5; }
        return null;
      }
      case "media_seek": {
        demoPos = Math.max(0, Math.round(args.seconds || 0));
        return null;
      }
      case "get_lyrics": {
        const match = DEMO_TRACKS.find(t => t.title === args.title) || DEMO_TRACKS[demoTrackIdx];
        return match.lyrics;
      }
      case "get_system_stats": {
        if (!preview) throw Error("Windows only");
        const cpu = +(13 + Math.random() * 11).toFixed(1);
        const gpu = Math.round(16 + Math.random() * 14);
        return {
          cpuUsage: cpu,
          cpuTempC: Math.round(47 + Math.random() * 5),
          ramUsedGb: +(9.2 + Math.random() * 0.4).toFixed(1),
          ramTotalGb: 16.0,
          ramPercent: 58.0,
          gpuUsage: gpu,
          gpuTempC: Math.round(43 + Math.random() * 4),
          gpuName: "NVIDIA GeForce RTX",
          topProcesses: [
            { name: "chrome.exe", cpuPercent: 4.8, memoryMb: 1180 },
            { name: "Spotify.exe", cpuPercent: 1.5, memoryMb: 390 },
            { name: "Discord.exe", cpuPercent: 1.1, memoryMb: 340 },
            { name: "veyl.exe", cpuPercent: 0.1, memoryMb: 34 }
          ]
        };
      }
      case "get_volume":
        return demoVolume;
      case "get_audio_state":
        return { volume: demoVolume, speakerMuted: demoSpeakerMuted, micMuted: demoMicMuted };
      case "set_volume":
        demoVolume = args.percent;
        return null;
      case "toggle_speaker_mute":
        demoSpeakerMuted = !demoSpeakerMuted;
        return demoSpeakerMuted;
      case "toggle_mic_mute":
        demoMicMuted = !demoMicMuted;
        return demoMicMuted;
      case "get_clipboard_history":
        return preview ? demoClipboard : [];
      case "clear_clipboard_history":
        demoClipboard.length = 0;
        return null;
      case "copy_to_clipboard":
        try { await navigator.clipboard.writeText(args.text || ""); } catch {}
        return null;
      case "fetch_calendar_ics":
        return preview && args.url ? [{ title: "Calendar Synced Event", time: "15:00", dateIso: new Date().toISOString().slice(0, 10) }] : [];
      case "set_notch_hitbox":
        return null;
      case "get_app_audio_sessions":
        if (!preview) return [];
        return [
          { pid: 1001, name: "Brave", volume: 85, muted: false },
          { pid: 1002, name: "Discord", volume: 70, muted: false },
          { pid: 1003, name: "Spotify", volume: 60, muted: false },
          { pid: 1004, name: "Valorant", volume: 50, muted: false }
        ];
      case "set_app_audio_volume":
        return null;
      case "get_bluetooth_batteries":
        if (!preview) return [];
        return [
          { name: "AirPods Pro", battery: 82 },
          { name: "Logitech G Pro", battery: 64 }
        ];
      case "get_audio_devices":
        if (!preview) return [];
        return [
          { id: "dev_1", name: "Headphones (Gaming DAC)", isDefault: true },
          { id: "dev_2", name: "Speakers (Realtek Audio)", isDefault: false },
          { id: "dev_3", name: "Display Audio (HDMI)", isDefault: false }
        ];
      case "set_default_audio_device":
        return null;
      case "get_audio_peak":
        return 0.45;
      case "get_windows_notifications":
        return [];
      case "open_notification_settings":
        return null;
      case "get_user_idle_seconds":
        return 0;
      case "trigger_game_boost":
        return "Boost active · High Performance · 2 idle tasks trimmed";
      case "restore_power_plan":
        return null;
      case "check_for_updates":
        return { currentVersion: "5.0.3", latestVersion: "5.0.3", updateAvailable: false, downloadUrl: null, releaseNotes: "You are on the latest version (v5.0.3)." };
      case "copy_image_to_clipboard":
        return "Copied image to clipboard";
      case "reveal_in_explorer":
        return null;
      case "install_update":
        return "Update installer launched.";
      case "get_wallpaper_backdrop":
        return null;
      case "list_monitors":
        return [
          { index: 0, name: "Display 1 (1920x1080)", width: 1920, height: 1080 },
          { index: 1, name: "Display 2 (2560x1440)", width: 2560, height: 1440 }
        ];
      case "delete_file_item":
        return args.permanent ? `Deleted ${args.path}` : `Moved to Recycle Bin`;
      case "convert_file_item": {
        const origKb = 1480;
        const q = args.quality || 80;
        const outKb = Math.max(120, Math.round(origKb * (q / 145)));
        return {
          outputPath: `${args.path.replace(/\.[^.]+$/, "")}_converted.${args.targetFormat || "webp"}`,
          originalKb: origKb,
          outputKb: outKb,
          savedPercent: Math.round(((origKb - outKb) / origKb) * 100)
        };
      }
      case "pick_save_destination":
        return args.defaultName || "output";
      case "start_qr_share":
        return {
          url: "http://192.168.1.42:54321/",
          svg: "<svg viewBox='0 0 21 21' xmlns='http://www.w3.org/2000/svg'><rect width='21' height='21' fill='#fff'/><rect x='2' y='2' width='5' height='5' fill='#000'/><rect x='14' y='2' width='5' height='5' fill='#000'/><rect x='2' y='14' width='5' height='5' fill='#000'/></svg>",
          fileName: String(args.path || "file").split(/[\\/]/).pop(),
          sizeLabel: "1.2 MB"
        };
      case "toggle_keep_awake":
        return args.enabled !== undefined ? Boolean(args.enabled) : true;
      case "quick_mute_pause":
        demoSpeakerMuted = !demoSpeakerMuted;
        if (demoSpeakerMuted) demoPlaying = false;
        return demoSpeakerMuted;
      case "eject_usb_drive":
        return `Safely ejected ${args.letter || "E:"}`;
      case "stop_qr_share":
      case "open_folder_path":
      case "toggle_instant_startup":
      case "set_click_through":
      case "resize_notch_window":
        return null;
      default:
        return null;
    }
  }

  window.AuraBridge = { isTauri, invoke, DEFAULT_CONFIG };
})();
