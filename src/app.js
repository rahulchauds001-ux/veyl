/* ==========================================================================
   VEYL v4.0 — Main Controller
   Instant 0ms paint · Zero blocking IPC · Seek · Mic Mute · Pomodoro
   Live Clipboard · ICS Calendar · Multi-Monitor · Scale · Batch Converter
   ========================================================================== */

(function initVeyl() {
  const { invoke, isTauri, DEFAULT_CONFIG } = window.AuraBridge;

  const TAB_ORDER = ["music", "lyrics", "today", "focus", "notes", "stats", "files", "converter"];
  const RING_CIRC = 94.25;     // 2 * PI * 15
  const POMO_SMALL = 40.84;    // 2 * PI * 6.5
  const POMO_LARGE = 169.65;   // 2 * PI * 27

  const SVG = {
    play: `<svg class="icon icon-lg icon-fill" viewBox="0 0 24 24"><polygon points="7 4 20 12 7 20 7 4"></polygon></svg>`,
    pause: `<svg class="icon icon-lg icon-fill" viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1"></rect><rect x="14" y="5" width="4" height="14" rx="1"></rect></svg>`,
    sun: `<svg class="icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path></svg>`,
    moon: `<svg class="icon" viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`,
    coffee: `<svg class="icon" viewBox="0 0 24 24"><path d="M18 8h1a4 4 0 0 1 0 8h-1"></path><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"></path><line x1="6" y1="1" x2="6" y2="4"></line><line x1="10" y1="1" x2="10" y2="4"></line><line x1="14" y1="1" x2="14" y2="4"></line></svg>`,
    tv: `<svg class="icon" viewBox="0 0 24 24"><rect x="2" y="7" width="20" height="15" rx="2"></rect><polyline points="17 2 12 7 7 2"></polyline></svg>`,
    msg: `<svg class="icon icon-sm icon-fill" viewBox="0 0 24 24"><path d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z"></path></svg>`,
    mail: `<svg class="icon icon-sm" viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2"></rect><polyline points="22 6 12 13 2 6"></polyline></svg>`,
    cal: `<svg class="icon icon-sm" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="3" y1="10" x2="21" y2="10"></line></svg>`,
    timer: `<svg class="icon" viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"></circle><polyline points="12 9 12 13 15 15"></polyline></svg>`,
    micOn: `<svg class="icon" viewBox="0 0 24 24"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="23"></line><line x1="8" y1="23" x2="16" y2="23"></line></svg>`,
    micOff: `<svg class="icon" viewBox="0 0 24 24"><line x1="1" y1="1" x2="23" y2="23"></line><path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6"></path><path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23"></path><line x1="12" y1="19" x2="12" y2="23"></line><line x1="8" y1="23" x2="16" y2="23"></line></svg>`,
    volOn: `<svg class="icon" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>`,
    volOff: `<svg class="icon" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>`,
    thumbImage: `<svg viewBox="0 0 50 50" xmlns="http://www.w3.org/2000/svg"><rect width="50" height="50" rx="11" fill="#7dd3fc"/><circle cx="36" cy="14" r="5" fill="#fef08a"/><path d="M0 37 L16 22 L30 33 L39 27 L50 38 L50 50 L0 50 Z" fill="#0284c7"/></svg>`,
    thumbFolder: `<svg viewBox="0 0 50 50" xmlns="http://www.w3.org/2000/svg"><rect width="50" height="50" rx="11" fill="#facc15"/><path d="M0 16 H50 V50 H0 Z" fill="#eab308" opacity="0.28"/></svg>`,
    thumbGraphic: `<svg viewBox="0 0 50 50" xmlns="http://www.w3.org/2000/svg"><rect width="50" height="50" rx="11" fill="#f8fafc"/><rect x="0" y="16" width="50" height="17" fill="#6366f1"/><rect x="0" y="33" width="50" height="17" fill="#0f172a"/></svg>`,
    thumbVideo: `<svg viewBox="0 0 50 50" xmlns="http://www.w3.org/2000/svg"><rect width="50" height="50" rx="11" fill="#1e293b"/><polygon points="20,15 36,25 20,35" fill="#ffffff"/></svg>`,
    thumbClip: `<svg viewBox="0 0 50 50" xmlns="http://www.w3.org/2000/svg"><rect width="50" height="50" rx="11" fill="#27272a"/><rect x="14" y="15" width="22" height="3.2" rx="1.6" fill="#a1a1aa"/><rect x="14" y="23" width="16" height="3.2" rx="1.6" fill="#71717a"/><rect x="14" y="31" width="19" height="3.2" rx="1.6" fill="#0a84ff"/></svg>`
  };

  const state = {
    config: structuredClone(DEFAULT_CONFIG),
    expanded: false,
    activeTab: "music",
    toastTimer: null,
    media: null,
    mediaSyncedAt: 0,
    lyricsLoading: false,
    mediaInFlight: false,
    statsInFlight: false,
    lyrics: [],
    lastTrackKey: "",
    statsTimer: null,
    selectedDayOffset: 0,
    shelfMode: "files",
    shelfFiles: isTauri ? [] : [
      { id: "f1", name: "beach.jpg", path: "C:\\Users\\Rahul\\Desktop\\beach.jpg", sizeKb: 2450, kind: "image" },
      { id: "f2", name: "Project files", path: "C:\\Users\\Rahul\\Desktop\\Project files", sizeKb: 0, kind: "folder" },
      { id: "f3", name: "poster.png", path: "C:\\Users\\Rahul\\Desktop\\poster.png", sizeKb: 860, kind: "graphic" }
    ],
    clipboardItems: [],
    convFiles: [],
    convFormat: "webp",
    convQuality: 80,
    icsEvents: [],
    notifications: [
      { id: "n1", app: "VEYL", badge: "#30d158", svg: SVG.msg, text: "Workspace ready — hover to explore.", time: "now" },
      { id: "n2", app: "Mail", badge: "#0a84ff", svg: SVG.mail, text: "Your order has shipped", time: "12 min" },
      { id: "n3", app: "Calendar", badge: "#ff9f0a", svg: SVG.cal, text: "Weekly sync at 11:00", time: "1 h" }
    ],
    triggeredRoutineIds: new Set(),
    volume: 72,
    speakerMuted: false,
    micMuted: false,
    pomo: {
      mode: "work",
      totalSec: 25 * 60,
      remainingSec: 25 * 60,
      running: false,
      timerId: null
    }
  };

  const el = {
    shell: document.getElementById("notchShell"),
    surfaceFill: document.getElementById("surfaceFill"),
    wallpaperBlur: document.getElementById("wallpaperBlur"),
    edgeOutlinePath: document.getElementById("edgeOutlinePath"),
    compactTime: document.getElementById("compactTime"),
    compactArt: document.getElementById("compactArt"),
    compactEq: document.getElementById("compactEq"),
    compactPomoArc: document.getElementById("compactPomoArc"),
    expPomoArc: document.getElementById("expPomoArc"),
    expEq: document.getElementById("expEq"),
    toastIcon: document.getElementById("toastIcon"),
    toastTitle: document.getElementById("toastTitle"),
    toastSub: document.getElementById("toastSub"),
    toastTime: document.getElementById("toastTime"),
    expLeftLabel: document.getElementById("expLeftLabel"),
    expDateTime: document.getElementById("expDateTime"),
    expRightSlot: document.getElementById("expRightSlot"),
    volControl: document.getElementById("volControl"),
    volSlider: document.getElementById("volSlider"),
    btnSpeakerMute: document.getElementById("btnSpeakerMute"),
    btnMicMute: document.getElementById("btnMicMute"),
    albumCover: document.getElementById("albumCover"),
    albumCoverLyrics: document.getElementById("albumCoverLyrics"),
    trackTitle: document.getElementById("trackTitle"),
    trackArtist: document.getElementById("trackArtist"),
    trackTitleLyrics: document.getElementById("trackTitleLyrics"),
    trackArtistLyrics: document.getElementById("trackArtistLyrics"),
    scrubTrack: document.getElementById("scrubTrack"),
    scrubTrackLyrics: document.getElementById("scrubTrackLyrics"),
    progressFill: document.getElementById("progressFill"),
    progressFillLyrics: document.getElementById("progressFillLyrics"),
    timeElapsed: document.getElementById("timeElapsed"),
    timeRemaining: document.getElementById("timeRemaining"),
    timeElapsedLyrics: document.getElementById("timeElapsedLyrics"),
    timeRemainingLyrics: document.getElementById("timeRemainingLyrics"),
    btnPlayPause: document.getElementById("btnPlayPause"),
    btnPlayPause2: document.getElementById("btnPlayPause2"),
    lyricsBox: document.getElementById("lyricsBox"),
    notifList: document.getElementById("notifList"),
    weekStrip: document.getElementById("weekStrip"),
    taskCount: document.getElementById("taskCount"),
    taskNext: document.getElementById("taskNext"),
    alertDrawer: document.getElementById("alertDrawer"),
    alertTitleInput: document.getElementById("alertTitleInput"),
    alertTimeInput: document.getElementById("alertTimeInput"),
    focusRingLg: document.getElementById("focusRingLg"),
    pomoModeLabel: document.getElementById("pomoModeLabel"),
    pomoTimerText: document.getElementById("pomoTimerText"),
    pomoSubLabel: document.getElementById("pomoSubLabel"),
    btnPomoWork: document.getElementById("btnPomoWork"),
    btnPomoBreak: document.getElementById("btnPomoBreak"),
    btnPomoToggle: document.getElementById("btnPomoToggle"),
    btnPomoReset: document.getElementById("btnPomoReset"),
    btnCustomTimerToggle: document.getElementById("btnCustomTimerToggle"),
    customTimerRow: document.getElementById("customTimerRow"),
    customTimerMin: document.getElementById("customTimerMin"),
    customTimerLabel: document.getElementById("customTimerLabel"),
    btnCustomTimerGo: document.getElementById("btnCustomTimerGo"),
    scratchpadInput: document.getElementById("scratchpadInput"),
    notesStatus: document.getElementById("notesStatus"),
    btnCopyNotes: document.getElementById("btnCopyNotes"),
    btnClearNotes: document.getElementById("btnClearNotes"),
    cpuVal: document.getElementById("cpuVal"),
    cpuTemp: document.getElementById("cpuTemp"),
    cpuRing: document.getElementById("cpuRing"),
    ramVal: document.getElementById("ramVal"),
    ramSub: document.getElementById("ramSub"),
    ramRing: document.getElementById("ramRing"),
    gpuVal: document.getElementById("gpuVal"),
    gpuTemp: document.getElementById("gpuTemp"),
    gpuRing: document.getElementById("gpuRing"),
    procList: document.getElementById("procList"),
    shelfZone: document.getElementById("shelfZone"),
    convDropzone: document.getElementById("convDropzone"),
    convDropLabel: document.getElementById("convDropLabel"),
    convFileInput: document.getElementById("convFileInput"),
    convQuality: document.getElementById("convQuality"),
    convQualityPct: document.getElementById("convQualityPct"),
    convResize: document.getElementById("convResize"),
    convSaveTo: document.getElementById("convSaveTo"),
    convStatus: document.getElementById("convStatus"),
    settingsBackdrop: document.getElementById("settingsBackdrop"),
    welcomeBackdrop: document.getElementById("welcomeBackdrop"),
    welcomeNameInput: document.getElementById("welcomeNameInput"),
    inputUserName: document.getElementById("inputUserName"),
    inputScale: document.getElementById("inputScale"),
    scaleValLabel: document.getElementById("scaleValLabel"),
    selectMonitor: document.getElementById("selectMonitor"),
    inputIcsUrl: document.getElementById("inputIcsUrl"),
    btnAudioOut: document.getElementById("btnAudioOut"),
    btBatteryBar: document.getElementById("btBatteryBar"),
    audioOutMenu: document.getElementById("audioOutMenu"),
    btnWinNotifAccess: document.getElementById("btnWinNotifAccess"),
    inputUpdateRepo: document.getElementById("inputUpdateRepo"),
    btnCheckUpdates: document.getElementById("btnCheckUpdates"),
    btnInstallUpdate: document.getElementById("btnInstallUpdate"),
    updateStatusText: document.getElementById("updateStatusText"),
    routineSettingsList: document.getElementById("routineSettingsList")
  };

  function escapeHtml(str) {
    return String(str || "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }

  function formatSec(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;
  }

  function setRing(circleEl, pct, circ = RING_CIRC) {
    if (!circleEl) return;
    const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
    circleEl.setAttribute("stroke-dashoffset", String((circ * (1 - clamped / 100)).toFixed(1)));
  }


  // ==========================================================================
  // Nectar-style Unified Single-Path Silhouette Engine (Zero-seam concave merge)
  // ==========================================================================
  function buildSilhouettePath(w, h, flare, radius, inset, ox) {
    const clamp = (v, m) => Math.max(0, Math.min(v, m));
    const rr = clamp(radius, Math.min(w / 2, h));
    const a = Math.max(0, rr - inset);
    const X = (x) => +(x + ox).toFixed(2);
    const Y = (y) => +y.toFixed(2);
    const P = (x, y) => `${X(x)} ${Y(y)}`;
    const arc = (rad, sweep, x, y) => `A ${+rad.toFixed(2)} ${+rad.toFixed(2)} 0 0 ${sweep} ${P(x, y)}`;

    if (flare > 0) {
      const ff = Math.min(flare, Math.max(6, h - rr + 2));
      return {
        closed: false,
        d: `M ${P(-ff, 0)} ${arc(ff, 1, inset, ff)} V ${Y(h - rr)} ${arc(a, 0, rr, h - inset)} H ${X(w - rr)} ${arc(a, 0, w - inset, h - rr)} V ${Y(ff)} ${arc(ff, 1, w + ff, 0)}`
      };
    }
    return {
      closed: true,
      d: `M ${P(inset, h - rr)} V ${Y(rr)} ${arc(a, 1, rr, inset)} H ${X(w - rr)} ${arc(a, 1, w - inset, rr)} V ${Y(h - rr)} ${arc(a, 1, w - rr, h - inset)} H ${X(rr)} ${arc(a, 1, inset, h - rr)} Z`
    };
  }

  let shapeAnimUntil = 0;
  let shapeRafId = 0;

  function updateSurfaceShape() {
    if (!el.shell || !el.surfaceFill || !el.edgeOutlinePath) return;
    const w = el.shell.offsetWidth;
    const h = el.shell.offsetHeight;
    if (w <= 0 || h <= 0) return;

    const isFloating = el.shell.classList.contains("floating");
    const isExpanded = el.shell.classList.contains("expanded");
    const isToast = el.shell.classList.contains("toast-mode");

    const flare = isFloating ? 0 : (isExpanded ? 24 : (isToast ? 20 : 16));
    const radius = isFloating
      ? (isExpanded ? 28 : (isToast ? 26 : 16))
      : (isExpanded ? 26 : (isToast ? 22 : 16));

    const fill = buildSilhouettePath(w, h, flare, radius, 0, flare);
    const line = buildSilhouettePath(w, h, flare, radius, 0.5, 0);

    el.surfaceFill.style.left = `${-flare}px`;
    el.surfaceFill.style.right = `${-flare}px`;
    el.surfaceFill.style.clipPath = `path('${fill.d}${fill.closed ? "" : " Z"}')`;
    el.edgeOutlinePath.setAttribute("d", line.d);
    syncHitbox();
  }
  function syncHitbox() {
    if (!isTauri || !el.shell) return;
    const modalOpen = Boolean(
      (el.settingsBackdrop && el.settingsBackdrop.classList.contains("open")) ||
      (el.welcomeBackdrop && el.welcomeBackdrop.classList.contains("open"))
    );
    const rect = el.shell.getBoundingClientRect();
    const isFloating = el.shell.classList.contains("floating");
    const flare = isFloating ? 0 : (el.shell.classList.contains("expanded") ? 24 : 18);
    invoke("set_notch_hitbox", {
      x: Math.max(0, rect.left - flare),
      y: Math.max(0, rect.top),
      w: rect.width + flare * 2,
      h: rect.height,
      modalOpen
    }).catch(() => {});
  }


  function animateSurfaceShape(durationMs = 460) {
    shapeAnimUntil = Math.max(shapeAnimUntil, performance.now() + durationMs);
    if (shapeRafId) return;
    const step = () => {
      updateSurfaceShape();
      if (performance.now() < shapeAnimUntil) {
        shapeRafId = requestAnimationFrame(step);
      } else {
        shapeRafId = 0;
      }
    };
    shapeRafId = requestAnimationFrame(step);
  }

  function resizeWindow(w, h) {
    if (!isTauri) return;
    const sc = (state.config && state.config.notchScale) || 1.0;
    invoke("resize_notch_window", { width: Math.round(w * sc), height: Math.round(h * sc) }).catch(() => {});
  }

  function getGreeting(name) {
    const hr = new Date().getHours();
    let sal = "Good evening";
    let icon = SVG.moon;
    if (hr >= 5 && hr < 12) { sal = "Good morning"; icon = SVG.sun; }
    else if (hr >= 12 && hr < 17) { sal = "Good afternoon"; icon = SVG.sun; }
    else if (hr >= 22 || hr < 5) { sal = "Good night"; icon = SVG.moon; }
    return { title: `${sal}, ${(name || "Rahul").trim()}`, icon };
  }

  function updateWashState() {
    const cfg = state.config;
    if (!cfg) return;
    const isToast = el.shell.classList.contains("toast-mode");
    const onLyrics = state.expanded && state.activeTab === "lyrics";
    el.shell.classList.toggle("wash-on", Boolean(cfg.dynamicAlbumColors && (onLyrics || isToast)));
  }

  function showToast(iconSvg, title, sub, timeStr, durationMs = 4200, washColors = null) {
    if (state.expanded) return;
    if (washColors) {
      document.documentElement.style.setProperty("--album-c1", washColors[0]);
      document.documentElement.style.setProperty("--album-c2", washColors[1]);
    }
    el.toastIcon.innerHTML = iconSvg;
    el.toastTitle.textContent = title;
    el.toastSub.textContent = sub;
    el.toastTime.textContent = timeStr;
    el.shell.classList.add("toast-mode");
    animateSurfaceShape(460);
    updateWashState();
    animateSurfaceShape(380);
    syncHitbox();
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      el.shell.classList.remove("toast-mode");
      animateSurfaceShape(460);
      updateWashState();
    animateSurfaceShape(380);
      if (!state.expanded && !el.settingsBackdrop.classList.contains("open") && !el.welcomeBackdrop.classList.contains("open")) {
        resizeWindow(740, 320); syncHitbox();
      }
    }, durationMs);
  }

  function applyConfigToUI() {
    const cfg = state.config;
    if (!cfg) return;
    const isFloating = cfg.notchStyle === "floating";
    const isGlass = Boolean(cfg.glassMaterial);
    const scale = Math.max(0.85, Math.min(1.2, Number(cfg.notchScale) || 1.0));

    el.shell.classList.toggle("floating", isFloating);
    el.shell.classList.toggle("glass", isGlass);
    el.shell.style.transformOrigin = "top center";
    el.shell.style.zoom = String(scale);
    document.body.classList.toggle("floating-active", isFloating);
    document.body.classList.toggle("glass-active", isGlass);
    updateWashState();
    animateSurfaceShape(380);

    if (el.inputUserName) el.inputUserName.value = cfg.userName;
    if (el.inputScale) el.inputScale.value = String(Math.round(scale * 100));
    if (el.scaleValLabel) el.scaleValLabel.textContent = `${Math.round(scale * 100)}%`;
    if (el.inputIcsUrl) el.inputIcsUrl.value = cfg.calendarIcsUrl || "";
    if (el.inputUpdateRepo) el.inputUpdateRepo.value = cfg.updateRepo || "";
    if (el.scratchpadInput && document.activeElement !== el.scratchpadInput) {
      el.scratchpadInput.value = cfg.scratchpad || "";
      if (el.notesStatus) {
        const len = (cfg.scratchpad || "").length;
        el.notesStatus.textContent = len ? `Saved · ${len} chars` : "Auto-saved";
      }
    }
    document.querySelectorAll(".style-opt").forEach(card => {
      card.classList.toggle("selected", card.dataset.style === cfg.notchStyle);
    });
    const map = {
      toggleGlass: cfg.glassMaterial,
      toggleAlbumColors: cfg.dynamicAlbumColors,
      toggleLyrics: cfg.showLyrics,
      toggleAutoHide: cfg.autoHideFullscreen,
      toggleInstantStartup: cfg.instantStartup
    };
    Object.entries(map).forEach(([id, val]) => {
      const n = document.getElementById(id);
      if (n) n.checked = Boolean(val);
    });
    renderRoutineSettings();
  }

  async function persistConfig() {
    applyConfigToUI();
    try { await invoke("update_config", { cfg: state.config }); } catch {}
  }

  function extractAlbumColors(dataUrl, fallbackColors) {
    if (!dataUrl) {
      if (fallbackColors && fallbackColors.length >= 2) {
        document.documentElement.style.setProperty("--album-c1", fallbackColors[0]);
        document.documentElement.style.setProperty("--album-c2", fallbackColors[1]);
      }
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = 16; c.height = 16;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, 16, 16);
        const d = ctx.getImageData(0, 0, 16, 16).data;
        let r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) {
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          if (lum > 30 && lum < 235) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
        }
        if (n > 0) {
          r = Math.round(r / n); g = Math.round(g / n); b = Math.round(b / n);
          document.documentElement.style.setProperty("--album-c1", `rgb(${r}, ${g}, ${b})`);
          document.documentElement.style.setProperty("--album-c2", `rgb(${Math.max(12, r - 40)}, ${Math.max(12, g - 35)}, ${Math.min(255, b + 25)})`);
        }
      } catch {}
    };
    img.src = dataUrl;
  }

  function playSoftChime() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const now = ctx.currentTime;
      [587.33, 880.0].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + i * 0.16);
        gain.gain.setValueAtTime(0.001, now + i * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.11, now + i * 0.16 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.16 + 0.55);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.16);
        osc.stop(now + i * 0.16 + 0.6);
      });
      setTimeout(() => { ctx.close().catch(() => {}); }, 1000);
    } catch {}
  }

  function renderPomodoro() {
    const p = state.pomo;
    const pct = p.totalSec > 0 ? (p.remainingSec / p.totalSec) * 100 : 100;
    const color = p.mode === "work" ? "#30d158" : (p.mode === "quick" ? "#ff9f0a" : "#0a84ff");
    if (el.compactPomoArc) {
      el.compactPomoArc.style.stroke = color;
      setRing(el.compactPomoArc, pct, POMO_SMALL);
    }
    if (el.expPomoArc) {
      el.expPomoArc.style.stroke = color;
      setRing(el.expPomoArc, pct, POMO_SMALL);
    }
    if (el.focusRingLg) {
      el.focusRingLg.style.stroke = color;
      setRing(el.focusRingLg, pct, POMO_LARGE);
    }
    const mmss = formatSec(p.remainingSec);
    if (el.pomoTimerText) el.pomoTimerText.textContent = mmss;
    if (el.pomoModeLabel) {
      el.pomoModeLabel.textContent = p.mode === "quick"
        ? (p.customLabel || "Quick Timer")
        : (p.mode === "work" ? "Focus Session" : "Short Break");
    }
    if (el.pomoSubLabel) {
      el.pomoSubLabel.textContent = p.mode === "quick"
        ? (p.running ? "Countdown active · chime on finish" : "Quick countdown ready")
        : "Deep work · status ring synced";
    }
    if (el.btnPomoToggle) el.btnPomoToggle.textContent = p.running ? "Pause" : "Start";
    if (p.running) {
      el.compactTime.textContent = mmss;
    }
  }

  function setPomoMode(mode) {
    clearInterval(state.pomo.timerId);
    state.pomo.running = false;
    state.pomo.mode = mode;
    state.pomo.customLabel = "";
    const mins = mode === "work" ? (state.config.pomodoroWorkMin || 25) : (state.config.pomodoroBreakMin || 5);
    state.pomo.totalSec = mins * 60;
    state.pomo.remainingSec = mins * 60;
    el.btnPomoWork.classList.toggle("active", mode === "work");
    el.btnPomoBreak.classList.toggle("active", mode === "break");
    document.querySelectorAll(".qt-pill").forEach(b => b.classList.remove("active"));
    renderPomodoro();
    tickClockAndRoutines();
  }

  function startQuickTimer(mins, label) {
    const safeMin = Math.max(1, Math.min(180, Math.round(Number(mins) || 5)));
    clearInterval(state.pomo.timerId);
    state.pomo.running = false;
    state.pomo.mode = "quick";
    state.pomo.customLabel = (label || "").trim() || `${safeMin}m Quick Timer`;
    state.pomo.totalSec = safeMin * 60;
    state.pomo.remainingSec = safeMin * 60;
    el.btnPomoWork.classList.remove("active");
    el.btnPomoBreak.classList.remove("active");
    if (el.customTimerRow) el.customTimerRow.classList.remove("open");
    renderPomodoro();
    togglePomodoro();
  }

  function togglePomodoro() {
    const p = state.pomo;
    if (p.running) {
      clearInterval(p.timerId);
      p.running = false;
      renderPomodoro();
      tickClockAndRoutines();
      return;
    }
    if (p.remainingSec <= 0) {
      p.remainingSec = p.totalSec || 300;
    }
    p.running = true;
    renderPomodoro();
    p.timerId = setInterval(() => {
      p.remainingSec -= 1;
      if (p.remainingSec <= 0) {
        clearInterval(p.timerId);
        p.running = false;
        p.remainingSec = 0;
        playSoftChime();
        const label = p.mode === "quick"
          ? (p.customLabel || "Timer finished")
          : (p.mode === "work" ? "Focus complete" : "Break finished");
        const sub = p.mode === "quick"
          ? "Time is up!"
          : (p.mode === "work" ? "Nice work — take a 5 min break." : "Ready for the next focus block.");
        const colors = p.mode === "quick" ? ["#d97706", "#451a03"] : ["#059669", "#064e3b"];
        showToast(SVG.timer, label, sub, "now", 6000, colors);
        pushNotification(label, p.mode === "quick" ? "#ff9f0a" : "#30d158", SVG.timer, sub);
      }
      renderPomodoro();
    }, 1000);
  }

  function tickClockAndRoutines() {
    const now = new Date();
    const hhmm = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
    const dayStr = now.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
    if (!state.pomo.running) el.compactTime.textContent = hhmm;
    el.expDateTime.textContent = `${dayStr}  ${hhmm}`;

    if (!state.config) return;
    const curMin = now.getHours() * 60 + now.getMinutes();
    for (const r of (state.config.routines || [])) {
      if (!r.enabled) continue;
      const start = r.startHour * 60 + r.startMinute;
      const end = r.endHour * 60 + r.endMinute;
      const key = `${now.toDateString()}_${r.id}`;
      if (curMin >= start && curMin <= end && !state.triggeredRoutineIds.has(key)) {
        state.triggeredRoutineIds.add(key);
        const firstName = (state.config.userName || "Rahul").split(" ")[0];
        showToast(r.icon === "moon" ? SVG.moon : SVG.coffee, `${r.label}, ${firstName}`, r.message, hhmm, 6200, ["#1d4ed8", "#0f172a"]);
        pushNotification(r.label, "#0a84ff", SVG.cal, r.message);
      }
    }

    const todayIso = now.toISOString().slice(0, 10);
    for (const rem of (state.config.customReminders || [])) {
      if (!rem.triggered && rem.dateIso === todayIso && rem.timeHhmm === hhmm) {
        rem.triggered = true;
        showToast(SVG.tv, rem.title, rem.message, hhmm, 7500, ["#6d28d9", "#1e1b4b"]);
        pushNotification(rem.title, "#bf5af2", SVG.msg, rem.message);
        persistConfig();
      }
    }
  }

  function pushNotification(app, badge, svg, text) {
    state.notifications.unshift({ id: `n_${Date.now()}`, app, badge, svg, text, time: "now" });
    if (state.notifications.length > 6) state.notifications.pop();
    renderNotifications();
  }

  function updateAudioButtons() {
    el.volSlider.value = state.volume;
    el.btnSpeakerMute.innerHTML = state.speakerMuted ? SVG.volOff : SVG.volOn;
    el.btnSpeakerMute.classList.toggle("muted", state.speakerMuted);
    el.btnMicMute.innerHTML = state.micMuted ? SVG.micOff : SVG.micOn;
    el.btnMicMute.classList.toggle("muted", state.micMuted);
  }

  async function pollMediaAndAudio() {
    if (state.mediaInFlight) return;
    state.mediaInFlight = true;
    try {
      const [m, a] = await Promise.all([
        invoke("get_media_state"),
        invoke("get_audio_state")
      ]);
      if (a) {
        state.volume = a.volume;
        state.speakerMuted = Boolean(a.speakerMuted);
        state.micMuted = Boolean(a.micMuted);
        updateAudioButtons();
      }
      state.media = m;
      if (!m || !m.active) {
        el.compactEq.classList.add("paused");
        if (el.expEq) el.expEq.classList.add("paused");
        el.trackTitle.textContent = "Nothing Playing";
        el.trackArtist.textContent = "Play Spotify, YouTube, or any media";
        return;
      }

      el.compactEq.classList.toggle("paused", !m.isPlaying);
      if (el.expEq) el.expEq.classList.toggle("paused", !m.isPlaying);
      el.trackTitle.textContent = m.title;
      el.trackArtist.textContent = m.album ? `${m.artist} - ${m.album}` : m.artist;
      el.trackTitleLyrics.textContent = m.title;
      el.trackArtistLyrics.textContent = m.artist;
      const playSvg = m.isPlaying ? SVG.pause : SVG.play;
      el.btnPlayPause.innerHTML = playSvg;
      el.btnPlayPause2.innerHTML = playSvg;

      state.mediaSyncedAt = performance.now();
      renderMediaTimeline(m.positionSec, m.durationSec);

      const trackKey = `${m.title}|${m.artist}`;
      if (trackKey !== state.lastTrackKey) {
        state.lastTrackKey = trackKey;
        state.lyrics = [];
        if (m.thumbnailDataUrl) {
          const imgTag = `<img src="${m.thumbnailDataUrl}" alt="" />`;
          el.albumCover.innerHTML = imgTag;
          el.albumCoverLyrics.innerHTML = imgTag;
          el.compactArt.innerHTML = imgTag;
        } else if (m.demoArtSvg) {
          el.albumCover.innerHTML = m.demoArtSvg;
          el.albumCoverLyrics.innerHTML = m.demoArtSvg;
          el.compactArt.innerHTML = m.demoArtSvg;
        }
        extractAlbumColors(m.thumbnailDataUrl, m.demoColors);
        if (state.config && state.config.showLyrics) {
          state.lyricsLoading = true;
          renderLyrics(m.positionSec);
          const fetchKey = trackKey;
          invoke("get_lyrics", { title: m.title, artist: m.artist })
            .then(lines => {
              if (state.lastTrackKey !== fetchKey) return;
              state.lyricsLoading = false;
              state.lyrics = Array.isArray(lines) ? lines : [];
              renderLyrics(getInterpolatedPosition());
            })
            .catch(() => {
              if (state.lastTrackKey !== fetchKey) return;
              state.lyricsLoading = false;
              state.lyrics = [];
              renderLyrics(getInterpolatedPosition());
            });
        }
      }
      renderLyrics(getInterpolatedPosition());
    } catch {} finally {
      state.mediaInFlight = false;
    }
  }

  function getInterpolatedPosition() {
    const m = state.media;
    if (!m || !m.active) return 0;
    let pos = Number(m.positionSec) || 0;
    if (m.isPlaying && state.mediaSyncedAt > 0) {
      pos += (performance.now() - state.mediaSyncedAt) / 1000;
    }
    if (m.durationSec > 0) pos = Math.min(pos, m.durationSec);
    return Math.max(0, pos);
  }

  function renderMediaTimeline(posSec, durSec) {
    const dur = Math.max(0, Number(durSec) || 0);
    const pos = dur > 0 ? Math.min(dur, Math.max(0, posSec)) : Math.max(0, posSec);
    const pct = dur > 0 ? Math.min(100, (pos / dur) * 100) : 0;
    el.progressFill.style.width = `${pct.toFixed(2)}%`;
    el.progressFillLyrics.style.width = `${pct.toFixed(2)}%`;
    const elStr = formatSec(pos);
    const remStr = dur > 0 ? `-${formatSec(Math.max(0, dur - pos))}` : "--:--";
    el.timeElapsed.textContent = elStr;
    el.timeRemaining.textContent = remStr;
    el.timeElapsedLyrics.textContent = elStr;
    el.timeRemainingLyrics.textContent = remStr;
  }

  function tickMediaProgress() {
    if (!state.media || !state.media.active || !state.media.isPlaying) return;
    const pos = getInterpolatedPosition();
    renderMediaTimeline(pos, state.media.durationSec);
    if (state.expanded && state.activeTab === "lyrics") {
      renderLyrics(pos);
    }
  }

  function renderLyrics(posSec) {
    if (!state.config || !state.config.showLyrics) {
      el.lyricsBox.innerHTML = `<div class="lyric-item">Lyrics disabled in Settings</div>`;
      return;
    }
    if (state.lyricsLoading) {
      el.lyricsBox.innerHTML = `<div class="lyric-item near">Finding lyrics...</div>`;
      return;
    }
    if (!state.lyrics || state.lyrics.length === 0) {
      el.lyricsBox.innerHTML = `<div class="lyric-item">Lyrics not found for this track</div>`;
      return;
    }
    let activeIdx = 0;
    for (let i = 0; i < state.lyrics.length; i++) {
      if (posSec >= state.lyrics[i].timeSec) activeIdx = i;
    }
    const slice = state.lyrics.slice(activeIdx, activeIdx + 3);
    el.lyricsBox.innerHTML = slice
      .map((line, i) => `<div class="lyric-item ${i === 0 ? "active" : (i === 1 ? "near" : "")}">${escapeHtml(line.text)}</div>`)
      .join("");
  }

  async function pollStats() {
    if (!state.expanded || state.activeTab !== "stats" || state.statsInFlight) return;
    state.statsInFlight = true;
    try {
      const s = await invoke("get_system_stats");
      el.cpuVal.textContent = `${Math.round(s.cpuUsage)}%`;
      el.cpuTemp.textContent = s.cpuTempC ? `${s.cpuTempC}°C` : "Normal";
      setRing(el.cpuRing, s.cpuUsage);

      el.ramVal.textContent = `${s.ramUsedGb} GB`;
      el.ramSub.textContent = `of ${s.ramTotalGb} GB`;
      setRing(el.ramRing, s.ramPercent);

      el.gpuVal.textContent = s.gpuUsage != null ? `${s.gpuUsage}%` : "N/A";
      el.gpuTemp.textContent = s.gpuTempC != null ? `${s.gpuTempC}°C` : "Idle";
      setRing(el.gpuRing, s.gpuUsage || 0);

      el.procList.innerHTML = (s.topProcesses || [])
        .slice(0, 4)
        .map(p => `<div class="proc-item"><strong>${escapeHtml(p.name)}</strong><span>${p.cpuPercent.toFixed(1)}% · ${Math.round(p.memoryMb)} MB</span></div>`)
        .join("");
    } catch {} finally {
      state.statsInFlight = false;
    }
  }

  async function pollClipboard() {
    try {
      const list = await invoke("get_clipboard_history");
      if (Array.isArray(list)) {
        state.clipboardItems = list;
        if (state.expanded && state.activeTab === "files" && state.shelfMode === "clipboard") {
          renderShelf();
        }
      }
    } catch {}
  }

  async function syncIcsCalendar() {
    const url = (state.config && state.config.calendarIcsUrl || "").trim();
    if (!url) return;
    try {
      const evs = await invoke("fetch_calendar_ics", { url });
      if (Array.isArray(evs) && evs.length > 0) {
        state.icsEvents = evs;
        pushNotification("Calendar", "#ff9f0a", SVG.cal, `${evs[0].title} at ${evs[0].time}`);
        renderWeekCalendar();
      }
    } catch {}
  }


  let pendingUpdateUrl = null;
  let seenWinNotifIds = new Set();

  let mixerTab = "outputs";
  let warnedLowBt = new Set();

  async function renderAudioPopover() {
    if (!el.audioOutMenu) return;
    const header = `
      <div class="mixer-tabs">
        <button class="mixer-tab-btn ${mixerTab === "outputs" ? "active" : ""}" data-mtab="outputs">Outputs</button>
        <button class="mixer-tab-btn ${mixerTab === "mixer" ? "active" : ""}" data-mtab="mixer">App Mixer</button>
      </div>`;

    if (mixerTab === "outputs") {
      el.audioOutMenu.innerHTML = header + `<div class="audio-out-item">Loading outputs...</div>`;
      bindMixerTabs();
      try {
        const devs = await invoke("get_audio_devices");
        const body = (!Array.isArray(devs) || !devs.length)
          ? `<div class="audio-out-item">No output devices</div>`
          : devs.map(d => `
              <button class="audio-out-item ${d.isDefault ? "active" : ""}" data-dev-id="${escapeHtml(d.id)}" title="${escapeHtml(d.name)}">
                <span class="audio-out-dot"></span>
                <span style="overflow:hidden;text-overflow:ellipsis;">${escapeHtml(d.name)}</span>
              </button>`).join("");
        el.audioOutMenu.innerHTML = header + body;
        bindMixerTabs();
        el.audioOutMenu.querySelectorAll(".audio-out-item[data-dev-id]").forEach(btn => {
          btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const id = btn.dataset.devId;
            el.audioOutMenu.classList.remove("open");
            await invoke("set_default_audio_device", { id }).catch(() => {});
            showToast(SVG.volOn, "Audio Output", btn.title || "Switched output", "now", 2200, ["#0a84ff", "#0f172a"]);
          });
        });
      } catch {
        el.audioOutMenu.innerHTML = header + `<div class="audio-out-item">Could not read devices</div>`;
        bindMixerTabs();
      }
    } else {
      el.audioOutMenu.innerHTML = header + `<div class="audio-out-item">Loading app mixer...</div>`;
      bindMixerTabs();
      try {
        const apps = await invoke("get_app_audio_sessions");
        const body = (!Array.isArray(apps) || !apps.length)
          ? `<div class="audio-out-item">No active audio apps</div>`
          : apps.map(a => `
              <div class="mixer-row" data-pid="${a.pid}">
                <span class="mixer-app-name" title="${escapeHtml(a.name)}">${escapeHtml(a.name)}</span>
                <input class="mixer-slider" type="range" min="0" max="100" value="${a.volume}" data-pid="${a.pid}" />
                <span class="mixer-pct">${a.volume}%</span>
                <button class="mixer-mute-btn ${a.muted ? "muted" : ""}" data-pid="${a.pid}" data-muted="${a.muted ? "1" : "0"}" title="Mute / Unmute">
                  ${a.muted ? SVG.volOff : SVG.volOn}
                </button>
              </div>`).join("");
        el.audioOutMenu.innerHTML = header + body;
        bindMixerTabs();
        el.audioOutMenu.querySelectorAll(".mixer-slider").forEach(sl => {
          sl.addEventListener("click", e => e.stopPropagation());
          sl.addEventListener("input", () => {
            const pid = Number(sl.dataset.pid);
            const vol = Number(sl.value);
            const pctEl = sl.parentElement.querySelector(".mixer-pct");
            if (pctEl) pctEl.textContent = `${vol}%`;
            invoke("set_app_audio_volume", { pid, volume: vol, muted: null }).catch(() => {});
          });
        });
        el.audioOutMenu.querySelectorAll(".mixer-mute-btn").forEach(btn => {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const pid = Number(btn.dataset.pid);
            const nextMuted = btn.dataset.muted !== "1";
            btn.dataset.muted = nextMuted ? "1" : "0";
            btn.classList.toggle("muted", nextMuted);
            btn.innerHTML = nextMuted ? SVG.volOff : SVG.volOn;
            invoke("set_app_audio_volume", { pid, volume: null, muted: nextMuted }).catch(() => {});
          });
        });
      } catch {
        el.audioOutMenu.innerHTML = header + `<div class="audio-out-item">Could not load mixer</div>`;
        bindMixerTabs();
      }
    }
  }

  function bindMixerTabs() {
    if (!el.audioOutMenu) return;
    el.audioOutMenu.querySelectorAll(".mixer-tab-btn").forEach(b => {
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        mixerTab = b.dataset.mtab;
        renderAudioPopover();
      });
    });
  }

  async function toggleAudioOutputMenu() {
    if (!el.audioOutMenu) return;
    if (el.audioOutMenu.classList.contains("open")) {
      el.audioOutMenu.classList.remove("open");
      return;
    }
    el.audioOutMenu.classList.add("open");
    renderAudioPopover();
  }

  async function pollBluetoothBatteries() {
    if (!el.btBatteryBar) return;
    try {
      const list = await invoke("get_bluetooth_batteries");
      if (!Array.isArray(list) || !list.length) {
        el.btBatteryBar.innerHTML = "";
        return;
      }
      el.btBatteryBar.innerHTML = list.slice(0, 3).map(d => `
        <span class="bt-chip" title="${escapeHtml(d.name)}">
          <svg class="icon icon-sm" viewBox="0 0 24 24"><polyline points="6.5 6.5 17.5 17.5 12 23 12 1 17.5 6.5 6.5 17.5"></polyline></svg>
          <span style="overflow:hidden;text-overflow:ellipsis;">${escapeHtml(d.name)}</span>
          <span class="bt-pct ${d.battery <= 20 ? "low" : ""}">${d.battery}%</span>
        </span>`).join("");

      for (const d of list) {
        if (d.battery <= 20 && !warnedLowBt.has(d.name)) {
          warnedLowBt.add(d.name);
          showToast(SVG.timer, `${d.name} Low Battery`, `${d.battery}% remaining — charge soon`, "now", 4800, ["#ff453a", "#450a0a"]);
        }
      }
    } catch {}
  }

  // Real Beat-Reactive Visualizer (IAudioMeterInformation peak -> 5 EQ bars)
  async function tickBeatVisualizer() {
    if (!isTauri || !state.media || !state.media.active || !state.media.isPlaying) {
      el.compactEq.classList.remove("live-reactive");
      if (el.expEq) el.expEq.classList.remove("live-reactive");
      return;
    }
    try {
      const peak = await invoke("get_audio_peak");
      const p = Math.max(0, Math.min(1, Number(peak) || 0));
      if (p > 0.005) {
        const weights = [0.55, 0.95, 0.72, 1.0, 0.62];
        const applyBars = (container) => {
          if (!container) return;
          container.classList.add("live-reactive");
          const spans = container.querySelectorAll("span");
          spans.forEach((sp, idx) => {
            const jitter = 0.82 + Math.random() * 0.34;
            const px = Math.max(3, Math.min(13, Math.round(3 + p * 11 * weights[idx % 5] * jitter)));
            sp.style.height = `${px}px`;
          });
        };
        applyBars(el.compactEq);
        applyBars(el.expEq);
      }
    } catch {}
  }

  // Live Windows Notifications Polling
  async function pollWindowsNotifications() {
    if (!isTauri) return;
    try {
      const list = await invoke("get_windows_notifications");
      if (!Array.isArray(list) || !list.length) return;
      for (const n of list) {
        if (!seenWinNotifIds.has(n.id)) {
          seenWinNotifIds.add(n.id);
          pushNotification(n.app || "Windows", "#0a84ff", SVG.msg, n.body || n.title);
          if (seenWinNotifIds.size > 1) {
            showToast(SVG.msg, n.app || "Notification", n.body || n.title, "now", 3600, ["#0a84ff", "#0f172a"]);
          }
        }
      }
    } catch {}
  }

  function renderNotifications() {
    el.notifList.innerHTML = state.notifications
      .slice(0, 3)
      .map(n => `
        <div class="notif-row">
          <div class="app-badge" style="background:${n.badge}">${n.svg}</div>
          <div class="notif-content">
            <div class="notif-head"><span class="notif-app">${escapeHtml(n.app)}</span><span class="notif-age">${escapeHtml(n.time)}</span></div>
            <div class="notif-msg">${escapeHtml(n.text)}</div>
          </div>
        </div>`)
      .join("");
  }

  function renderWeekCalendar() {
    const today = new Date();
    const wds = ["S", "M", "T", "W", "T", "F", "S"];
    let html = "";
    for (let offset = -3; offset <= 3; offset++) {
      const d = new Date(today);
      d.setDate(today.getDate() + offset);
      html += `
        <button class="day-btn ${offset === state.selectedDayOffset ? "active" : ""}" data-offset="${offset}">
          <span class="day-wd">${wds[d.getDay()]}</span>
          <span class="day-dt">${d.getDate()}</span>
        </button>`;
    }
    el.weekStrip.innerHTML = html;
    el.weekStrip.querySelectorAll(".day-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        state.selectedDayOffset = Number(btn.dataset.offset);
        renderWeekCalendar();
      });
    });

    const tasks = (state.config && state.config.tasks) || [];
    const rems = (state.config && state.config.customReminders) || [];
    const total = tasks.length + rems.length + state.icsEvents.length;
    el.taskCount.textContent = `${total} ${total === 1 ? "item" : "items"} today`;
    const first = state.icsEvents[0]
      ? `Next: ${state.icsEvents[0].title}, ${state.icsEvents[0].time}`
      : (rems[0] ? `Next: ${rems[0].title}, ${rems[0].timeHhmm}` : (tasks[0] ? `Next: ${tasks[0].title}, ${tasks[0].time}` : "All clear"));
    el.taskNext.textContent = first;
  }

  function renderShelf() {
    const isFiles = state.shelfMode === "files";
    const list = isFiles ? state.shelfFiles : state.clipboardItems;
    updateTopHeader();
    if (list.length === 0) {
      el.shelfZone.innerHTML = `<div style="font-size:11.5px;color:var(--text-3);margin:auto;">${isFiles ? "Drag any file here to hold or delete" : "Copy any text anywhere — it appears here live"}</div>`;
      return;
    }

    if (isFiles) {
      const isImgFile = (f) => f.kind === "image" || /\.(png|jpe?g|webp|bmp|gif)$/i.test(f.name || f.path || "");
      el.shelfZone.innerHTML = list.map(f => {
        const thumb = f.kind === "folder" ? SVG.thumbFolder : (f.kind === "video" ? SVG.thumbVideo : (f.kind === "graphic" ? SVG.thumbGraphic : SVG.thumbImage));
        const meta = f.kind === "folder" ? "Folder" : (f.sizeKb >= 1024 ? `${(f.sizeKb / 1024).toFixed(1)} MB` : `${f.sizeKb} KB`);
        const imgBtns = isImgFile(f) ? `
              <button class="file-act-btn act-copy-img" data-id="${f.id}" title="Copy Image to Clipboard">
                <svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
              </button>
              <button class="file-act-btn act-compress" data-id="${f.id}" title="Quick Compress">
                <svg viewBox="0 0 24 24"><polyline points="4 14 10 14 10 20"></polyline><polyline points="20 10 14 10 14 4"></polyline><line x1="14" y1="10" x2="21" y2="3"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>
              </button>` : "";
        return `
          <div class="file-tile" data-id="${f.id}">
            <button class="file-del-btn" data-del="${f.id}" title="Move to Recycle Bin (Shift+Click permanent)">&times;</button>
            <div class="file-thumb">${thumb}</div>
            <div class="file-actions">
              ${imgBtns}
              <button class="file-act-btn act-reveal" data-id="${f.id}" title="Open in Folder">
                <svg viewBox="0 0 24 24"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
              </button>
            </div>
            <div class="file-name" title="${escapeHtml(f.name)}">${escapeHtml(f.name)}</div>
            <div class="file-meta">${meta}</div>
          </div>`;
      }).join("");

      el.shelfZone.querySelectorAll(".file-del-btn").forEach(btn => {
        btn.addEventListener("click", async (e) => {
          e.stopPropagation();
          const idx = state.shelfFiles.findIndex(x => x.id === btn.dataset.del);
          if (idx !== -1) {
            const target = state.shelfFiles[idx];
            await invoke("delete_file_item", { path: target.path, permanent: e.shiftKey }).catch(() => {});
            state.shelfFiles.splice(idx, 1);
            renderShelf();
          }
        });
      });

      el.shelfZone.querySelectorAll(".act-copy-img").forEach(btn => {
        btn.addEventListener("click", async (e) => {
          e.stopPropagation();
          const target = state.shelfFiles.find(x => x.id === btn.dataset.id);
          if (!target) return;
          const tile = btn.closest(".file-tile");
          const metaEl = tile && tile.querySelector(".file-meta");
          const orig = metaEl ? metaEl.textContent : "";
          try {
            await invoke("copy_image_to_clipboard", { path: target.path });
            if (metaEl) { metaEl.textContent = "Copied!"; setTimeout(() => { metaEl.textContent = orig; }, 1400); }
          } catch {
            if (metaEl) { metaEl.textContent = "Copy err"; setTimeout(() => { metaEl.textContent = orig; }, 1400); }
          }
        });
      });

      el.shelfZone.querySelectorAll(".act-compress").forEach(btn => {
        btn.addEventListener("click", async (e) => {
          e.stopPropagation();
          const target = state.shelfFiles.find(x => x.id === btn.dataset.id);
          if (!target) return;
          const tile = btn.closest(".file-tile");
          const metaEl = tile && tile.querySelector(".file-meta");
          const orig = metaEl ? metaEl.textContent : "";
          if (metaEl) metaEl.textContent = "Saving...";
          try {
            const res = await invoke("convert_file_item", {
              path: target.path,
              targetFormat: "compress",
              quality: 76,
              resize: "orig",
              saveTo: "same"
            });
            if (metaEl) {
              metaEl.textContent = res ? `${res.outputKb} KB` : "Done";
              setTimeout(() => { metaEl.textContent = orig; }, 2200);
            }
          } catch {
            if (metaEl) { metaEl.textContent = "Failed"; setTimeout(() => { metaEl.textContent = orig; }, 1600); }
          }
        });
      });

      el.shelfZone.querySelectorAll(".act-reveal").forEach(btn => {
        btn.addEventListener("click", async (e) => {
          e.stopPropagation();
          const target = state.shelfFiles.find(x => x.id === btn.dataset.id);
          if (!target) return;
          await invoke("reveal_in_explorer", { path: target.path }).catch(() => {});
        });
      });
    } else {
      el.shelfZone.innerHTML = list.slice(0, 6).map(c => `
        <div class="file-tile clip-tile" data-clip="${escapeHtml(c.id)}" title="Click to copy back">
          <div class="file-thumb">${SVG.thumbClip}</div>
          <div class="file-name">${escapeHtml(c.preview || c.text)}</div>
          <div class="file-meta">${escapeHtml(c.time || "copied")}</div>
        </div>`).join("");

      el.shelfZone.querySelectorAll(".clip-tile").forEach(tile => {
        tile.addEventListener("click", async () => {
          const item = state.clipboardItems.find(x => x.id === tile.dataset.clip);
          if (!item) return;
          await invoke("copy_to_clipboard", { text: item.text }).catch(() => {});
          const meta = tile.querySelector(".file-meta");
          if (meta) { meta.textContent = "Copied"; setTimeout(() => { meta.textContent = item.time || "copied"; }, 1200); }
        });
      });
    }
  }

  function renderRoutineSettings() {
    if (!state.config || !el.routineSettingsList) return;
    el.routineSettingsList.innerHTML = (state.config.routines || [])
      .map((r, i) => `
        <div class="pref-row">
          <div>
            <div>${escapeHtml(r.label)}</div>
            <div class="pref-sub">${String(r.startHour).padStart(2, "0")}:${String(r.startMinute).padStart(2, "0")} – ${String(r.endHour).padStart(2, "0")}:${String(r.endMinute).padStart(2, "0")}</div>
          </div>
          <input type="checkbox" class="ios-switch routine-chk" data-idx="${i}" ${r.enabled ? "checked" : ""} />
        </div>`)
      .join("");
    el.routineSettingsList.querySelectorAll(".routine-chk").forEach(chk => {
      chk.addEventListener("change", () => {
        state.config.routines[Number(chk.dataset.idx)].enabled = chk.checked;
        persistConfig();
      });
    });
  }

  function updateTopHeader() {
    if (state.activeTab === "today") {
      el.expLeftLabel.innerHTML = `<span>Today</span>`;
    } else if (state.activeTab === "focus") {
      el.expLeftLabel.innerHTML = `<span>Focus</span>`;
    } else if (state.activeTab === "notes") {
      el.expLeftLabel.innerHTML = `<span>Scratchpad</span>`;
    } else if (state.activeTab === "stats") {
      el.expLeftLabel.innerHTML = `<span>Activity</span>`;
    } else if (state.activeTab === "converter") {
      el.expLeftLabel.innerHTML = `<span>File Converter</span>`;
    } else if (state.activeTab === "files") {
      const cnt = state.shelfMode === "files" ? state.shelfFiles.length : state.clipboardItems.length;
      el.expLeftLabel.innerHTML = `<span>${state.shelfMode === "files" ? "Shelf" : "Clipboard"}</span><span class="sub-count">${cnt} items</span>`;
    } else if (state.activeTab === "lyrics") {
      el.expLeftLabel.innerHTML = `<span>Lyrics</span>`;
    } else {
      const firstName = ((state.config && state.config.userName) || "Rahul").split(" ")[0];
      el.expLeftLabel.innerHTML = `<span>${escapeHtml(firstName)}</span>`;
    }

    if (state.activeTab === "files") {
      el.expRightSlot.innerHTML = `
        <div class="seg-pill">
          <button class="seg-opt ${state.shelfMode === "files" ? "active" : ""}" data-shelf="files" title="File Shelf">
            <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
          </button>
          <button class="seg-opt ${state.shelfMode === "clipboard" ? "active" : ""}" data-shelf="clipboard" title="Clipboard">
            <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path><rect x="8" y="2" width="8" height="4" rx="1"></rect></svg>
          </button>
        </div>`;
      el.expRightSlot.querySelectorAll(".seg-opt").forEach(b => {
        b.addEventListener("click", () => {
          state.shelfMode = b.dataset.shelf;
          if (state.shelfMode === "clipboard") pollClipboard();
          renderShelf();
        });
      });
    } else {
      el.expRightSlot.innerHTML = `<div id="expEq" class="eq-bars ${state.media && !state.media.isPlaying ? "paused" : ""}"><span></span><span></span><span></span><span></span><span></span></div>`;
      el.expEq = document.getElementById("expEq");
    }
  }

  function setExpanded(flag) {
    state.expanded = flag;
    el.shell.classList.toggle("expanded", flag);
    animateSurfaceShape(460);
    if (flag) {
      el.shell.classList.remove("toast-mode");
      animateSurfaceShape(460);
      syncHitbox();
      if (state.activeTab === "stats") pollStats();
      if (state.activeTab === "files" && state.shelfMode === "clipboard") pollClipboard();
    } else if (!el.settingsBackdrop.classList.contains("open") && !el.welcomeBackdrop.classList.contains("open")) {
      setTimeout(() => {
        if (!state.expanded && !el.shell.classList.contains("toast-mode")) {
          resizeWindow(740, 320); syncHitbox();
        }
      }, 360);
    }
    updateWashState();
    animateSurfaceShape(380);
  }

  function switchTab(tabId) {
    state.activeTab = tabId;
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.toggle("active", p.id === `tab-${tabId}`));
    document.querySelectorAll(".dock-icon-btn[data-tab]").forEach(b => b.classList.toggle("active", b.dataset.tab === tabId));
    updateTopHeader();
    updateWashState();
    animateSurfaceShape(380);
    clearInterval(state.statsTimer);
    if (tabId === "stats") {
      pollStats();
      state.statsTimer = setInterval(pollStats, 1500);
    } else if (tabId === "files" && state.shelfMode === "clipboard") {
      pollClipboard();
    }
  }

  function addConverterFiles(fileList) {
    const arr = Array.from(fileList || []);
    if (!arr.length) return;
    arr.forEach(f => {
      const name = f.name || String(f).split(/[\\/]/).pop();
      const path = f.path || (typeof f === "string" ? f : name);
      const sizeKb = Math.max(1, Math.round((f.size || 1200000) / 1024));
      if (!state.convFiles.some(x => x.path === path)) {
        state.convFiles.push({ name, path, sizeKb });
      }
    });
    const cnt = state.convFiles.length;
    el.convDropLabel.innerHTML = cnt === 1
      ? `<span class="conv-file-chip">${escapeHtml(state.convFiles[0].name)}</span>`
      : `<span class="conv-file-chip">${cnt} files queued</span>`;
    el.convStatus.textContent = `${cnt} ready`;
  }

  function bindEvents() {
    let leaveTimer = null;
    el.shell.addEventListener("mouseenter", () => { clearTimeout(leaveTimer); setExpanded(true); });
    el.shell.addEventListener("mouseleave", () => {
      leaveTimer = setTimeout(() => {
        if (!el.settingsBackdrop.classList.contains("open") && !el.welcomeBackdrop.classList.contains("open")) {
          setExpanded(false);
        }
      }, 420);
    });

    document.getElementById("btnNavPrev").addEventListener("click", () => {
      switchTab(TAB_ORDER[(TAB_ORDER.indexOf(state.activeTab) - 1 + TAB_ORDER.length) % TAB_ORDER.length]);
    });
    document.getElementById("btnNavNext").addEventListener("click", () => {
      switchTab(TAB_ORDER[(TAB_ORDER.indexOf(state.activeTab) + 1) % TAB_ORDER.length]);
    });
    document.querySelectorAll(".dock-icon-btn[data-tab]").forEach(btn => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });
    document.getElementById("btnJumpLyrics").addEventListener("click", () => switchTab("lyrics"));
    document.getElementById("btnStatusRing").addEventListener("click", () => switchTab("focus"));

    // Interactive Click-to-Seek
    const handleSeek = async (e, trackEl) => {
      if (!state.media || !state.media.durationSec) return;
      const rect = trackEl.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const targetSec = ratio * state.media.durationSec;
      el.progressFill.style.width = `${ratio * 100}%`;
      el.progressFillLyrics.style.width = `${ratio * 100}%`;
      await invoke("media_seek", { seconds: targetSec }).catch(() => {});
      pollMediaAndAudio();
    };
    el.scrubTrack.addEventListener("click", (e) => handleSeek(e, el.scrubTrack));
    el.scrubTrackLyrics.addEventListener("click", (e) => handleSeek(e, el.scrubTrackLyrics));

    const doMedia = async (action) => { await invoke("media_action", { action }).catch(() => {}); pollMediaAndAudio(); };
    document.getElementById("btnPrev").addEventListener("click", () => doMedia("prev"));
    document.getElementById("btnPlayPause").addEventListener("click", () => doMedia("toggle"));
    document.getElementById("btnNext").addEventListener("click", () => doMedia("next"));
    document.getElementById("btnPrev2").addEventListener("click", () => doMedia("prev"));
    document.getElementById("btnPlayPause2").addEventListener("click", () => doMedia("toggle"));
    document.getElementById("btnNext2").addEventListener("click", () => doMedia("next"));

    el.volSlider.addEventListener("input", () => {
      state.volume = Number(el.volSlider.value);
      invoke("set_volume", { percent: state.volume }).catch(() => {});
    });
    el.volControl.addEventListener("wheel", (e) => {
      e.preventDefault();
      state.volume = Math.max(0, Math.min(100, state.volume + (e.deltaY < 0 ? 5 : -5)));
      el.volSlider.value = state.volume;
      invoke("set_volume", { percent: state.volume }).catch(() => {});
    });
    el.btnSpeakerMute.addEventListener("click", async () => {
      state.speakerMuted = await invoke("toggle_speaker_mute").catch(() => !state.speakerMuted);
      updateAudioButtons();
    });
    el.btnMicMute.addEventListener("click", async () => {
      state.micMuted = await invoke("toggle_mic_mute").catch(() => !state.micMuted);
      updateAudioButtons();
    });

    // Pomodoro Focus controls
    el.btnPomoWork.addEventListener("click", () => setPomoMode("work"));
    el.btnPomoBreak.addEventListener("click", () => setPomoMode("break"));
    el.btnPomoToggle.addEventListener("click", togglePomodoro);
    el.btnPomoReset.addEventListener("click", () => setPomoMode(state.pomo.mode));

    // Today quick-alert toggle & submit
    document.getElementById("btnToggleAlertDrawer").addEventListener("click", () => {
      el.alertDrawer.classList.toggle("open");
      if (el.alertDrawer.classList.contains("open")) el.alertTitleInput.focus();
    });
    document.getElementById("btnAddAlert").addEventListener("click", async () => {
      const title = el.alertTitleInput.value.trim();
      const time = el.alertTimeInput.value || "21:00";
      if (!title) return;
      const firstName = (state.config.userName || "Rahul").split(" ")[0];
      state.config.customReminders.unshift({
        id: `rem_${Date.now()}`,
        title,
        message: `${firstName}, "${title}" is live now — watch kar lo.`,
        timeHhmm: time,
        dateIso: new Date().toISOString().slice(0, 10),
        triggered: false
      });
      el.alertTitleInput.value = "";
      el.alertDrawer.classList.remove("open");
      await persistConfig();
      renderWeekCalendar();
      pushNotification("Reminder", "#bf5af2", SVG.cal, `${title} at ${time}`);
    });

    // Shelf & Converter Drag & Drop
    ["dragenter", "dragover"].forEach(ev => {
      el.shelfZone.addEventListener(ev, e => { e.preventDefault(); el.shelfZone.classList.add("dragover"); });
      el.convDropzone.addEventListener(ev, e => { e.preventDefault(); el.convDropzone.classList.add("dragover"); });
    });
    ["dragleave", "drop"].forEach(ev => {
      el.shelfZone.addEventListener(ev, () => el.shelfZone.classList.remove("dragover"));
      el.convDropzone.addEventListener(ev, () => el.convDropzone.classList.remove("dragover"));
    });
    el.shelfZone.addEventListener("drop", e => {
      e.preventDefault();
      Array.from(e.dataTransfer.files || []).forEach(f => {
        const ext = (f.name.split(".").pop() || "").toLowerCase();
        const kind = ["mp4", "mkv", "mov"].includes(ext) ? "video" : (ext === "png" ? "graphic" : "image");
        state.shelfFiles.unshift({ id: `f_${Date.now()}_${Math.random()}`, name: f.name, path: f.path || f.name, sizeKb: Math.max(1, Math.round(f.size / 1024)), kind });
      });
      renderShelf();
    });
    document.getElementById("btnClearShelf").addEventListener("click", () => {
      if (state.shelfMode === "files") state.shelfFiles = [];
      else state.clipboardItems = [];
      renderShelf();
    });

    // Batch File Converter controls
    el.convDropzone.addEventListener("click", () => el.convFileInput.click());
    document.getElementById("btnPickConvFile").addEventListener("click", () => el.convFileInput.click());
    el.convFileInput.addEventListener("change", () => addConverterFiles(el.convFileInput.files));
    el.convDropzone.addEventListener("drop", e => {
      e.preventDefault();
      addConverterFiles(e.dataTransfer.files);
    });

    document.querySelectorAll(".fmt-seg-btn[data-fmt]").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".fmt-seg-btn[data-fmt]").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        state.convFormat = btn.dataset.fmt;
      });
    });
    el.convQuality.addEventListener("input", () => {
      state.convQuality = Number(el.convQuality.value);
      el.convQualityPct.textContent = `${state.convQuality}%`;
    });
    document.getElementById("btnRunConvert").addEventListener("click", async () => {
      const queue = state.convFiles.length ? state.convFiles : (state.shelfFiles.length ? [state.shelfFiles[0]] : []);
      if (!queue.length) { el.convStatus.textContent = "Add a file first"; return; }
      let okCount = 0;
      let lastRes = null;
      for (let i = 0; i < queue.length; i++) {
        el.convStatus.textContent = `Converting ${i + 1}/${queue.length}...`;
        try {
          lastRes = await invoke("convert_file_item", {
            path: queue[i].path,
            targetFormat: state.convFormat,
            quality: state.convQuality,
            resize: el.convResize.value,
            saveTo: el.convSaveTo.value
          });
          okCount++;
        } catch (err) {
          el.convStatus.textContent = String(err);
          return;
        }
      }
      el.convStatus.textContent = okCount === 1 && lastRes
        ? `Saved ${lastRes.outputKb} KB (${lastRes.savedPercent >= 0 ? "-" : "+"}${Math.abs(lastRes.savedPercent)}%)`
        : `Converted ${okCount} files → ${state.convFormat.toUpperCase()}`;
    });

    // Settings Modal (v8.0 fix: add .open BEFORE syncHitbox so modalOpen=true immediately)
    document.getElementById("btnOpenSettings").addEventListener("click", async () => {
      el.settingsBackdrop.classList.add("open");
      resizeWindow(740, 520);
      syncHitbox();
      requestAnimationFrame(syncHitbox);
      const mons = await invoke("list_monitors").catch(() => []);
      if (Array.isArray(mons) && mons.length) {
        el.selectMonitor.innerHTML = mons.map(m => `<option value="${m.index}">${escapeHtml(m.name)}</option>`).join("");
        el.selectMonitor.value = String(state.config.monitorIndex || 0);
      }
    });
    const closeSettings = () => {
      el.settingsBackdrop.classList.remove("open");
      if (!state.expanded) resizeWindow(740, 320); syncHitbox();
    };
    document.getElementById("btnCloseSettings").addEventListener("click", closeSettings);
    el.settingsBackdrop.addEventListener("click", (e) => { if (e.target === el.settingsBackdrop) closeSettings(); });

    document.querySelectorAll(".nav-item").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".nav-item").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        document.querySelectorAll(".settings-sec").forEach(s => s.classList.toggle("active", s.id === `sec-${btn.dataset.sec}`));
      });
    });

    document.querySelectorAll(".style-opt").forEach(card => {
      card.addEventListener("click", () => { state.config.notchStyle = card.dataset.style; persistConfig(); });
    });
    el.inputUserName.addEventListener("change", () => {
      state.config.userName = el.inputUserName.value.trim() || "Rahul Chaudhary";
      persistConfig();
      updateTopHeader();
    });
    el.inputScale.addEventListener("input", () => {
      state.config.notchScale = Number(el.inputScale.value) / 100;
      persistConfig();
    });
    el.selectMonitor.addEventListener("change", () => {
      state.config.monitorIndex = Number(el.selectMonitor.value) || 0;
      persistConfig();
      resizeWindow(740, 520); syncHitbox();
    });
    document.getElementById("btnSyncIcs").addEventListener("click", async () => {
      state.config.calendarIcsUrl = el.inputIcsUrl.value.trim();
      await persistConfig();
      await syncIcsCalendar();
    });
    document.getElementById("toggleGlass").addEventListener("change", (e) => { state.config.glassMaterial = e.target.checked; persistConfig(); });
    document.getElementById("toggleAlbumColors").addEventListener("change", (e) => { state.config.dynamicAlbumColors = e.target.checked; persistConfig(); });
    document.getElementById("toggleLyrics").addEventListener("change", (e) => { state.config.showLyrics = e.target.checked; persistConfig(); });
    document.getElementById("toggleAutoHide").addEventListener("change", (e) => { state.config.autoHideFullscreen = e.target.checked; persistConfig(); });
    document.getElementById("toggleInstantStartup").addEventListener("change", async (e) => {
      state.config.instantStartup = e.target.checked;
      await invoke("toggle_instant_startup", { enabled: e.target.checked }).catch(() => {});
      persistConfig();
    });


    // v6.0 Audio Output Switcher, Windows Notifications Access & Auto-Updater
    if (el.btnAudioOut) {
      el.btnAudioOut.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleAudioOutputMenu();
      });
      document.addEventListener("click", () => {
        if (el.audioOutMenu) el.audioOutMenu.classList.remove("open");
      });
    }
    if (el.btnWinNotifAccess) {
      el.btnWinNotifAccess.addEventListener("click", () => {
        invoke("open_notification_settings").catch(() => {});
      });
    }
    if (el.inputUpdateRepo) {
      el.inputUpdateRepo.addEventListener("change", () => {
        state.config.updateRepo = el.inputUpdateRepo.value.trim();
        persistConfig();
      });
    }
    if (el.btnCheckUpdates) {
      el.btnCheckUpdates.addEventListener("click", async () => {
        const repo = (el.inputUpdateRepo && el.inputUpdateRepo.value.trim()) || state.config.updateRepo || "";
        state.config.updateRepo = repo;
        persistConfig();
        el.updateStatusText.textContent = "Checking GitHub Releases...";
        try {
          const info = await invoke("check_for_updates", { repo });
          if (info && info.updateAvailable && info.downloadUrl) {
            pendingUpdateUrl = info.downloadUrl;
            el.updateStatusText.textContent = `Update v${info.latestVersion} available!`;
            el.btnInstallUpdate.style.display = "inline-flex";
          } else {
            pendingUpdateUrl = null;
            el.btnInstallUpdate.style.display = "none";
            el.updateStatusText.textContent = info && info.releaseNotes ? info.releaseNotes : `Up to date (v${info ? info.currentVersion : "6.0.0"})`;
          }
        } catch (err) {
          el.updateStatusText.textContent = String(err);
        }
      });
    }
    if (el.btnInstallUpdate) {
      el.btnInstallUpdate.addEventListener("click", async () => {
        if (!pendingUpdateUrl) return;
        el.updateStatusText.textContent = "Downloading update installer...";
        try {
          const msg = await invoke("install_update", { downloadUrl: pendingUpdateUrl });
          el.updateStatusText.textContent = msg || "Installer launched.";
        } catch (err) {
          el.updateStatusText.textContent = String(err);
        }
      });
    }

    // v8.0 Quick Timers & Custom Reminder
    document.querySelectorAll(".qt-pill[data-qt-min]").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".qt-pill").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        startQuickTimer(Number(btn.dataset.qtMin), btn.dataset.qtLabel);
      });
    });
    if (el.btnCustomTimerToggle && el.customTimerRow) {
      el.btnCustomTimerToggle.addEventListener("click", () => {
        el.customTimerRow.classList.toggle("open");
        if (el.customTimerRow.classList.contains("open") && el.customTimerMin) {
          el.customTimerMin.focus();
        }
      });
    }
    if (el.btnCustomTimerGo) {
      el.btnCustomTimerGo.addEventListener("click", () => {
        const mins = Number(el.customTimerMin && el.customTimerMin.value) || 10;
        const lbl = (el.customTimerLabel && el.customTimerLabel.value.trim()) || `${mins}m Timer`;
        document.querySelectorAll(".qt-pill").forEach(b => b.classList.remove("active"));
        if (el.btnCustomTimerToggle) el.btnCustomTimerToggle.classList.add("active");
        startQuickTimer(mins, lbl);
      });
    }

    // v8.0 Instant Scratchpad (debounced auto-save to config.json)
    let notesSaveTimer = null;
    if (el.scratchpadInput) {
      el.scratchpadInput.addEventListener("input", () => {
        const val = el.scratchpadInput.value;
        if (el.notesStatus) el.notesStatus.textContent = "Saving...";
        clearTimeout(notesSaveTimer);
        notesSaveTimer = setTimeout(() => {
          state.config.scratchpad = val;
          persistConfig();
          if (el.notesStatus) {
            el.notesStatus.textContent = val.length ? `Saved · ${val.length} chars` : "Auto-saved";
          }
        }, 420);
      });
    }
    if (el.btnCopyNotes) {
      el.btnCopyNotes.addEventListener("click", async () => {
        const txt = (el.scratchpadInput && el.scratchpadInput.value) || "";
        if (!txt.trim()) return;
        await invoke("copy_to_clipboard", { text: txt }).catch(() => {});
        if (el.notesStatus) {
          el.notesStatus.textContent = "Copied to clipboard";
          setTimeout(() => {
            el.notesStatus.textContent = txt.length ? `Saved · ${txt.length} chars` : "Auto-saved";
          }, 1500);
        }
      });
    }
    if (el.btnClearNotes) {
      el.btnClearNotes.addEventListener("click", () => {
        if (el.scratchpadInput) el.scratchpadInput.value = "";
        state.config.scratchpad = "";
        persistConfig();
        if (el.notesStatus) el.notesStatus.textContent = "Cleared";
      });
    }

    // Welcome onboarding submit
    document.getElementById("btnWelcomeFinish").addEventListener("click", async () => {
      state.config.userName = el.welcomeNameInput.value.trim() || "Rahul Chaudhary";
      state.config.onboarded = true;
      el.welcomeBackdrop.classList.remove("open");
      await persistConfig();
      updateTopHeader();
      resizeWindow(740, 320); syncHitbox();
    });
  }

  function bootstrap() {
    // 1. Instant 0ms first paint — NEVER waits on IPC
    applyConfigToUI();
    updateSurfaceShape();
    if (typeof ResizeObserver !== "undefined" && el.shell) {
      new ResizeObserver(() => updateSurfaceShape()).observe(el.shell);
    }
    invoke("get_wallpaper_backdrop").then(dataUrl => {
      if (dataUrl && el.wallpaperBlur) {
        el.wallpaperBlur.style.backgroundImage = `url("${dataUrl}")`;
        el.wallpaperBlur.classList.add("loaded");
      }
    }).catch(() => {});
    renderNotifications();
    renderWeekCalendar();
    renderShelf();
    renderPomodoro();
    updateTopHeader();
    updateAudioButtons();
    bindEvents();
    tickClockAndRoutines();

    // 2. Async background hydration (zero UI blocking)
    invoke("get_config").then(cfg => {
      if (cfg) {
        state.config = { ...structuredClone(DEFAULT_CONFIG), ...cfg };
        applyConfigToUI();
        renderWeekCalendar();
        updateTopHeader();
        if (state.config.calendarIcsUrl) syncIcsCalendar();
        if (isTauri && !state.config.onboarded) {
          el.welcomeNameInput.value = state.config.userName;
          el.welcomeBackdrop.classList.add("open");
          resizeWindow(740, 320);
          syncHitbox();
          requestAnimationFrame(syncHitbox);
        } else {
          const g = getGreeting(state.config.userName);
          const hhmm = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
          setTimeout(() => showToast(g.icon, g.title, "Ready for the day", hhmm, 3800, ["#1d4ed8", "#0f172a"]), 350);
        }
      }
    }).catch(() => {});

    pollMediaAndAudio();
    pollClipboard();
    setInterval(tickClockAndRoutines, 10000);
    setInterval(pollMediaAndAudio, 1200);
    setInterval(tickMediaProgress, 250);
    setInterval(pollClipboard, 2500);
    setInterval(tickBeatVisualizer, 100);
    pollBluetoothBatteries();
    setInterval(pollWindowsNotifications, 5000);
    setInterval(pollBluetoothBatteries, 30000);

    // 3. Tauri Native Events (Tray Settings + Explorer Drag-to-Top Auto-Expand)
    if (isTauri && window.__TAURI__.event) {
      window.__TAURI__.event.listen("hotkey-toggle-notch", () => {
        setExpanded(!state.expanded);
      });
      window.__TAURI__.event.listen("hotkey-mic-muted", (ev) => {
        state.micMuted = Boolean(ev.payload);
        updateAudioButtons();
        showToast(state.micMuted ? SVG.micOff : SVG.micOn, state.micMuted ? "Microphone Muted" : "Microphone Live", "Shortcut: Alt + M", "now", 1900, state.micMuted ? ["#ff453a", "#450a0a"] : ["#30d158", "#052e16"]);
      });
      window.__TAURI__.event.listen("open-settings", () => {
        el.settingsBackdrop.classList.add("open");
        resizeWindow(740, 520);
        syncHitbox();
        requestAnimationFrame(syncHitbox);
      });
      window.__TAURI__.event.listen("native-file-enter", () => {
        setExpanded(true);
        if (state.activeTab !== "converter") switchTab("files");
      });
      window.__TAURI__.event.listen("native-file-drop", (ev) => {
        const paths = Array.isArray(ev.payload) ? ev.payload : [];
        if (!paths.length) return;
        if (state.activeTab === "converter") {
          addConverterFiles(paths);
        } else {
          paths.forEach(p => {
            const name = String(p).split(/[\\/]/).pop() || p;
            const ext = (name.split(".").pop() || "").toLowerCase();
            const kind = ["mp4", "mkv", "mov"].includes(ext) ? "video" : (ext === "png" ? "graphic" : "image");
            state.shelfFiles.unshift({ id: `f_${Date.now()}_${Math.random()}`, name, path: p, sizeKb: 512, kind });
          });
          switchTab("files");
          renderShelf();
        }
      });
    }
  }

  bootstrap();
})();
