/* ==========================================================================
   VEYL Bridge v4.0 — Native Tauri v2 IPC + High-Fidelity Preview Fallback
   Zero-blocking IPC · Live Clipboard · Audio/Mic · Pomodoro · ICS · Monitors
   ========================================================================== */

(function initAuraBridge() {
  const isTauri = Boolean(window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke);

  const ART_PAPER_SKY = `<svg viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg"><rect width="80" height="80" rx="14" fill="#eef4ff"/><g stroke="#cbd5e1" stroke-width="2"><line x1="0" y1="16" x2="80" y2="16"/><line x1="0" y1="28" x2="80" y2="28"/><line x1="0" y1="40" x2="80" y2="40"/><line x1="0" y1="52" x2="80" y2="52"/><line x1="0" y1="64" x2="80" y2="64"/></g><circle cx="30" cy="48" r="19" fill="#3b82f6" opacity="0.22"/><circle cx="30" cy="48" r="14" fill="#2563eb"/><circle cx="25" cy="43" r="4" fill="#93c5fd" opacity="0.7"/></svg>`;
  const ART_MIDNIGHT = `<svg viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g2" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#312e81"/><stop offset="55%" stop-color="#7c3aed"/><stop offset="100%" stop-color="#db2777"/></linearGradient></defs><rect width="80" height="80" rx="14" fill="url(#g2)"/><circle cx="40" cy="40" r="22" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="2"/><circle cx="40" cy="40" r="10" fill="rgba(255,255,255,0.88)"/></svg>`;
  const ART_EMERALD = `<svg viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g3" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#064e3b"/><stop offset="60%" stop-color="#059669"/><stop offset="100%" stop-color="#34d399"/></linearGradient></defs><rect width="80" height="80" rx="14" fill="url(#g3)"/><path d="M16 58 Q40 22 64 58" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="3" stroke-linecap="round"/><circle cx="40" cy="34" r="7" fill="rgba(255,255,255,0.85)"/></svg>`;

  const DEMO_TRACKS = [
    {
      title: "Paper Sky",
      artist: "Lumen Coast",
      album: "Summer Tapes",
      durationSec: 223,
      colors: ["#2563eb", "#1d4ed8"],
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

  setInterval(() => {
    if (!isTauri && demoPlaying) {
      demoPos += 1;
      if (demoPos >= 34) demoPos = 4;
    }
  }, 1000);

  const DEFAULT_CONFIG = {
    userName: "Rahul Chaudhary",
    notchStyle: "classic",
    glassMaterial: false,
    dynamicAlbumColors: true,
    showLyrics: true,
    autoHideFullscreen: true,
    instantStartup: true,
    accentColor: "#0a84ff",
    onboarded: true,
    notchScale: 1.0,
    monitorIndex: 0,
    calendarIcsUrl: "",
    updateRepo: "",
    scratchpad: "",
    updateRepo: "",
    pomodoroWorkMin: 25,
    pomodoroBreakMin: 5,
    routines: [
      { id: "breakfast", label: "Breakfast & Coffee", message: "Morning fuel time — grab your breakfast & coffee.", startHour: 8, startMinute: 0, endHour: 9, endMinute: 0, icon: "coffee", enabled: true },
      { id: "lunch", label: "Lunch Break", message: "Step away for a bit — it's lunch time.", startHour: 13, startMinute: 0, endHour: 14, endMinute: 0, icon: "clock", enabled: true },
      { id: "chai", label: "Evening Chai / Coffee", message: "Take a quick break for evening chai or coffee.", startHour: 16, startMinute: 0, endHour: 18, endMinute: 30, icon: "coffee", enabled: true },
      { id: "dinner", label: "Dinner Time", message: "Time to wrap up and have dinner.", startHour: 20, startMinute: 0, endHour: 21, endMinute: 30, icon: "moon", enabled: true },
      { id: "snack", label: "Late Snack", message: "Grab a light snack & hydrate if you're still up.", startHour: 22, startMinute: 0, endHour: 23, endMinute: 0, icon: "clock", enabled: true }
    ],
    customReminders: [
      { id: "ep1", title: "Episode Live Now", message: "Rahul, your episode is live now — watch kar lo.", timeHhmm: "21:00", dateIso: new Date().toISOString().slice(0, 10), triggered: false }
    ],
    tasks: [
      { id: "t1", title: "Weekly sync", time: "11:00", done: false },
      { id: "t2", title: "Evening ranked session", time: "21:30", done: false }
    ]
  };

  async function invoke(cmd, args = {}) {
    if (isTauri) {
      return window.__TAURI__.core.invoke(cmd, args);
    }

    switch (cmd) {
      case "get_config": {
        try {
          const saved = localStorage.getItem("veyl_cfg_v8");
          return saved ? { ...structuredClone(DEFAULT_CONFIG), ...JSON.parse(saved) } : structuredClone(DEFAULT_CONFIG);
        } catch {
          return structuredClone(DEFAULT_CONFIG);
        }
      }
      case "update_config": {
        try { localStorage.setItem("veyl_cfg_v8", JSON.stringify(args.cfg)); } catch {}
        return null;
      }
      case "get_media_state": {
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
        return demoClipboard;
      case "copy_to_clipboard":
        try { await navigator.clipboard.writeText(args.text || ""); } catch {}
        return null;
      case "fetch_calendar_ics":
        return args.url ? [{ title: "Calendar Synced Event", time: "15:00", dateIso: new Date().toISOString().slice(0, 10) }] : [];
      case "set_notch_hitbox":
        return null;
      case "get_app_audio_sessions":
        return [
          { pid: 1001, name: "Brave", volume: 85, muted: false },
          { pid: 1002, name: "Discord", volume: 70, muted: false },
          { pid: 1003, name: "Spotify", volume: 60, muted: false },
          { pid: 1004, name: "Valorant", volume: 50, muted: false }
        ];
      case "set_app_audio_volume":
        return null;
      case "get_bluetooth_batteries":
        return [
          { name: "AirPods Pro", battery: 82 },
          { name: "Logitech G Pro", battery: 64 }
        ];
      case "get_audio_devices":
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
      case "check_for_updates":
        return { currentVersion: "8.0.0", latestVersion: "8.0.0", updateAvailable: false, downloadUrl: null, releaseNotes: "You are on the latest version (v8.0.0)." };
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
