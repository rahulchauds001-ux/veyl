/* ==========================================================================
   VEYL 3 — Main Controller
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
    battery: '<svg class="icon" viewBox="0 0 24 24"><rect x="2" y="6" width="18" height="12" rx="3"/><path d="M22 10v4M12 8l-3 4h4l-3 4"/></svg>',
    bell: '<svg class="icon" viewBox="0 0 24 24"><path d="M6 9a6 6 0 1 1 12 0v5l2 3H4l2-3ZM10 20q2 2 4 0"/></svg>',
    folder: '<svg class="icon" viewBox="0 0 24 24"><path d="M2 5h8l2 3h10v12H2Z"/></svg>',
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

  const byId = id => document.getElementById(id);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let commandBar, island;

  let hydrated = false;
  let feedbackTimer;
  function feedback(message) {
    if(state.shield)return;
    const target = byId("inlineFeedback");
    target.textContent = message;
    target.hidden = false;
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => { target.hidden = true; }, 2300);
  }

  const state = {
    config: structuredClone(DEFAULT_CONFIG),
    expanded: false, peek:false, shield:false,
    activeTab: "music",
    toastTimer: null,
    media: null,
    mediaSyncedAt: 0,
    mediaInFlight: false,
    statsInFlight: false,
    lyrics: [],
    lastTrackKey: "",
    statsTimer: null,
    selectedDayOffset: 0,
    shelfMode: "files",
    shelfFiles: [],
    clipboardItems: [],
    convFiles: [],
    convFormat: "webp",
    convQuality: 80,
    icsEvents: [],
    notifications: [],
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
    },
    keepAwake: false,
    inGame: false,
    isDraggingFile: false,
    qrActiveUrl: "",
    pinned: false,
    dialogOpen: false,
    lastConvertedPath: ""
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
    notifDetailCard: document.getElementById("notifDetailCard"),
    notifDetailApp: document.getElementById("notifDetailApp"),
    notifDetailTime: document.getElementById("notifDetailTime"),
    notifDetailMsg: document.getElementById("notifDetailMsg"),
    btnNotifBack: document.getElementById("btnNotifBack"),
    btnNotifDismiss: document.getElementById("btnNotifDismiss"),
    btnNotifClearAll: document.getElementById("btnNotifClearAll"),
    alertDateInput: document.getElementById("alertDateInput"),
    btnShelfFiles: document.getElementById("btnShelfFiles"),
    btnShelfClip: document.getElementById("btnShelfClip"),
    toggleWaterReminder: document.getElementById("toggleWaterReminder"),
    toggleGameBoost: document.getElementById("toggleGameBoost"),
    inputBoostWhitelist: document.getElementById("inputBoostWhitelist"),
    btnBoostNow: document.getElementById("btnBoostNow"),
    btnCheckUpdates: document.getElementById("btnCheckUpdates"),
    btnInstallUpdate: document.getElementById("btnInstallUpdate"),
    updateStatusText: document.getElementById("updateStatusText"),
    routineSettingsList: document.getElementById("routineSettingsList"),
    btnKeepAwake: document.getElementById("btnKeepAwake"),
    btnQuickMutePause: document.getElementById("btnQuickMutePause"),
    btnAppMixer: document.getElementById("btnAppMixer"),
    btnDndToggle: document.getElementById("btnDndToggle"),
    mathPreviewPill: document.getElementById("mathPreviewPill"),
    qrShareOverlay: document.getElementById("qrShareOverlay"),
    qrSvgBox: document.getElementById("qrSvgBox"),
    qrFileName: document.getElementById("qrFileName"),
    qrUrlText: document.getElementById("qrUrlText"),
    btnCopyQrUrl: document.getElementById("btnCopyQrUrl"),
    btnCloseQr: document.getElementById("btnCloseQr"),
    btnClearConv: document.getElementById("btnClearConv"),
    convQueueList: document.getElementById("convQueueList"),
    usbPillBar: document.getElementById("usbPillBar"),
    downloadHairline: document.getElementById("downloadHairline"),
    btnPinNotch: document.getElementById("btnPinNotch"),
    dndPillLabel: document.getElementById("dndPillLabel"),
    btnInboxClear: document.getElementById("btnInboxClear"),
    btnAddShelfFile: document.getElementById("btnAddShelfFile"),
    btnQuickPhoneQr: document.getElementById("btnQuickPhoneQr")
  };

  const pip = window.createPip({
    state, shell:el.shell, button:byId("pip"), reduced,
    open() {
      if (!state.config.onboarded || state.dialogOpen || state.isDraggingFile ||
          el.qrShareOverlay.style.display === "flex" || el.settingsBackdrop.classList.contains("open")) return;
      const target = state.pomo.running ? "focus" : state.media?.active && state.media.isPlaying ? "music" : "files";
      setExpanded(true);
      switchTab(target);
    }
  });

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

  // A spring driven by a short, smoothed target. Retargeting preserves velocity.
  // Only active while changing between the compact and dashboard layouts.
  const morphTarget=()=>state.expanded?1:state.peek ? .30 : 0;
  let morphFrame=0, position=0, velocity=0, drive=0, lastFrame=0;
  // A hover round trip remembers its origin. Keyboard, drag and Quick Peek
  // continue to use their original motion and accessibility rules.
  let hoverRoundTrip=false, hoverTween=null;
  const smooth=(x,a,b)=>{
    const u=Math.max(0,Math.min(1,(x-a)/(b-a)));
    return u*u*(3-2*u);
  };
  function drawMorph(){
    const s=el.shell.style, p=Math.max(0,Math.min(1,position));
    s.setProperty("--m",p.toFixed(5));
    s.setProperty("--small-alpha",(1-smooth(p,0,hoverTween ? .32:.17)).toFixed(4));
    s.setProperty("--peek-alpha",state.peek ? smooth(p,.125,.298).toFixed(4) : 0);
    s.setProperty("--large-alpha",smooth(p,hoverTween ? .38:.48,.93).toFixed(4));
    s.setProperty("--dock-alpha",smooth(p,hoverTween ? .74:.81,.99).toFixed(4));
    el.shell.classList.toggle("cover-flight",!state.peek && !!state.art && state.activeTab==="music");
    updateSurfaceShape();
  }
  function endMorph(){
    cancelAnimationFrame(morphFrame);
    morphFrame=0;position=drive=morphTarget();velocity=0;
    hoverTween=null;
    if(!state.expanded)hoverRoundTrip=false;
    if(el.shell.classList.contains("morphing"))drawMorph();
    el.shell.classList.remove("morphing","cover-flight");
    for(const key of ["--m","--small-alpha","--peek-alpha","--large-alpha","--dock-alpha"])el.shell.style.removeProperty(key);
    updateSurfaceShape();
  }
  function moveMorph(time){
    const goal=morphTarget();
    if(document.hidden || el.shell.classList.contains("toast-mode"))return endMorph();
    if(hoverTween){
      // Cap progress after a blocked frame. A delayed first paint should never
      // consume the opening. Width, silhouette, artwork and hitbox share a phase.
      const step=Math.max(0,Math.min(26,time-lastFrame));
      lastFrame=time;
      hoverTween.elapsed+=step;
      const u=hoverTween.elapsed/hoverTween.duration;
      if(u>=1)return endMorph();
      position=drive=hoverTween.start+(goal-hoverTween.start)*smooth(u,0,1);
      drawMorph();morphFrame=requestAnimationFrame(moveMorph);
      return;
    }
    if(reduced.matches)return endMorph();
    // Small steps bound integration error on low refresh displays. Limit a stalled frame.
    let remaining=Math.min(.042,Math.max(0,(time-lastFrame)/1000));
    lastFrame=time;
    const w=state.peek?28:goal?18.5:23;
    while(remaining>0){
      const dt=Math.min(.003,remaining);
      drive+=(goal-drive)*(1-Math.exp(-dt*42));
      velocity+=((drive-position)*w*w-2*.904*w*velocity)*dt;
      position+=velocity*dt;
      remaining-=dt;
    }
    if(Math.abs(position-goal)<.0015 && Math.abs(velocity)<.11)return endMorph();
    drawMorph();
    morphFrame=requestAnimationFrame(moveMorph);
  }
  function beginMorph(fromToast){
    const hover=hoverRoundTrip && !state.peek;
    const option=hover?state.config.islandMotion:"system";
    if(fromToast || document.hidden || state.isDraggingFile ||
       option==="instant" || (option==="system" && reduced.matches))return endMorph();
    if(hover){
      const distance=Math.abs(morphTarget()-position);
      if(distance<.001)return endMorph();
      hoverTween={start:position,elapsed:0,duration:(state.expanded?365:285)*Math.sqrt(distance)};
      velocity=0;
    }else if(hoverTween){
      hoverTween=null;drive=position;velocity=0;
    }
    if(morphFrame)return;
    cancelAnimationFrame(shapeRafId);shapeRafId=shapeAnimUntil=0;
    lastFrame=performance.now();
    el.shell.classList.add("morphing");
    drawMorph();
    morphFrame=requestAnimationFrame(moveMorph);
  }
  reduced.addEventListener("change",()=>{if(morphFrame && (!hoverTween || state.config.islandMotion==="system"))endMorph()});
  document.addEventListener("visibilitychange",()=>{if(document.hidden && morphFrame)endMorph()});

  function updateSurfaceShape() {
    if (!el.shell || !el.surfaceFill || !el.edgeOutlinePath) return;
    const w = el.shell.offsetWidth;
    const h = el.shell.offsetHeight;
    if (w <= 0 || h <= 0) return;

    const isFloating = el.shell.classList.contains("floating");
    const isExpanded = el.shell.classList.contains("expanded");
    const isToast = el.shell.classList.contains("toast-mode");

    const phase = el.shell.classList.contains("morphing") ? Math.min(1,Math.max(0,position)) : morphTarget();
    const flare = isFloating ? 0 : (isToast ? 20 : 16 + phase*8);
    const radius = isToast ? (isFloating ? 26 : 22) : 16 + phase*(isFloating ? 12 : 10);

    const key = [w,h,flare,radius,isFloating].join("/");
    if (state.shapeKey === key) { syncHitbox(); return; }
    state.shapeKey = key;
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
    const eye=byId("pip").getBoundingClientRect();
    const pipAnchor=eye.width && innerWidth && innerHeight?
      [(eye.left+eye.width/2)/innerWidth,(eye.top+eye.height/2)/innerHeight]:[.36,.06];
    const flare = 0; // Keep decorative wings click-through.
    const key = [rect.left, rect.top, rect.width, rect.height, flare, modalOpen,...pipAnchor].join("/");
    if (state.hitKey === key) return;
    state.hitKey = key;
    invoke("set_notch_hitbox", {
      x: Math.max(0, rect.left - flare),
      y: Math.max(0, rect.top),
      w: rect.width + flare * 2,
      h: rect.height,
      modalOpen,pipAnchor
    }).catch(() => { state.hitKey = null; });
  }


  function animateSurfaceShape(durationMs = 460) {
    if (reduced.matches) { updateSurfaceShape(); return; }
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
    const sc = Math.max(.85, Math.min(1.2, Number(state.config.notchScale) || 1));
    invoke("resize_notch_window", { width: Math.round(w * sc), height: Math.round(h * sc) })
      .then(() => requestAnimationFrame(syncHitbox)).catch(() => {});
  }

  function updateWashState() {
    const cfg = state.config;
    if (!cfg) return;
    const isToast = el.shell.classList.contains("toast-mode");
    const onLyrics = state.expanded && state.media?.active && ["lyrics","music"].includes(state.activeTab);
    el.shell.classList.toggle("wash-on", Boolean(cfg.dynamicAlbumColors && (onLyrics || isToast)));
  }

  function isDndActive() {
    return Boolean((state.config && state.config.dndEnabled) || (state.pomo && state.pomo.running) || state.inGame);
  }

  function syncDndUi() {
    pip.sync();
    if (!el.btnDndToggle) return;
    const manual = Boolean(state.config && state.config.dndEnabled);
    const active = isDndActive();
    el.btnDndToggle.classList.toggle("active", active);
    el.btnDndToggle.setAttribute("aria-pressed", String(manual));
    if (el.dndPillLabel) el.dndPillLabel.textContent = manual ? "DND On" : (active ? (state.inGame ? "Game" : "Focus") : "DND");
  }

  function showToast(iconSvg, title, sub, timeStr, durationMs = 4200, washColors = null, bypassDnd = false) {
    if (!hydrated || !state.config.onboarded) return;
    if (state.shield || state.inGame || state.peek || state.pressed || (!bypassDnd && isDndActive())) {
      if (iconSvg === SVG.folder || /battery/i.test(title)) pushNotification(title, "#5e5ce6", iconSvg, sub);
      return;
    }
    if (state.expanded) {
      if (bypassDnd || iconSvg === SVG.battery || /error/i.test(title)) feedback(title + " · " + sub);
      return;
    }
    el.shell.style.setProperty("--toast-a", washColors?.[0] || "#2563eb");
    el.shell.style.setProperty("--toast-b", washColors?.[1] || "#183254");
    el.toastIcon.innerHTML = iconSvg || SVG.bell;
    el.toastTitle.textContent = title;
    el.toastSub.textContent = sub;
    el.toastTime.textContent = timeStr;
    if(morphFrame)endMorph();
    el.shell.classList.add("toast-mode");
    updateWashState();
    animateSurfaceShape(380);
    syncHitbox();
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      el.shell.classList.remove("toast-mode");
      updateWashState();
      animateSurfaceShape(380);
      if (!state.expanded && !el.settingsBackdrop.classList.contains("open") && !el.welcomeBackdrop.classList.contains("open")) {
        resizeWindow(740, 340); syncHitbox();
      }
    }, durationMs);
  }

  function applyConfigToUI() {
    const cfg = state.config;
    if (!cfg) return;
    island?.preferences();
    const isFloating = cfg.notchStyle === "floating";
    const isGlass = Boolean(cfg.glassMaterial);
    const scale = Math.max(0.85, Math.min(1.2, Number(cfg.notchScale) || 1.0));

    el.shell.classList.toggle("floating", isFloating);
    el.shell.classList.toggle("glass", isGlass);
    el.shell.style.transformOrigin = "top center";
    el.shell.style.zoom = String(scale);
    if (isGlass && !state.wallpaperRequested) loadWallpaper();
    document.body.classList.toggle("floating-active", isFloating);
    document.body.classList.toggle("glass-active", isGlass);
    updateWashState();
    animateSurfaceShape(380);

    if (el.inputUserName) el.inputUserName.value = cfg.userName;
    if (el.inputScale) el.inputScale.value = String(Math.round(scale * 100));
    if (el.scaleValLabel) el.scaleValLabel.textContent = `${Math.round(scale * 100)}%`;
    if (el.inputIcsUrl) el.inputIcsUrl.value = cfg.calendarIcsUrl || "";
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
      togglePip: cfg.pipEnabled,
      togglePipFollow: cfg.pipFollow,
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
    byId("togglePipFollow").disabled = !cfg.pipEnabled;
    byId("pipMotion").value=["still","system"].includes(cfg.pipMotion)?cfg.pipMotion:"live";
    byId("pipMotion").disabled=!cfg.pipEnabled;
    renderRoutineSettings();
    if (el.toggleWaterReminder) el.toggleWaterReminder.checked = Boolean(state.config.waterReminderEnabled);
    if (el.toggleGameBoost) el.toggleGameBoost.checked = Boolean(state.config.gameBoostEnabled);
    syncDndUi();
    if (el.inputBoostWhitelist && Array.isArray(state.config.boostWhitelist)) {
      el.inputBoostWhitelist.value = state.config.boostWhitelist.join(", ");
    }
  }

  let pendingSave = Promise.resolve();
  function persistConfig() {
    if (!hydrated || !state.config.onboarded) return Promise.resolve(false);
    const cfg = structuredClone(state.config);
    // Only one writer may own config.json.tmp at a time.
    pendingSave = pendingSave.then(() => invoke("update_config", { cfg }))
      .then(() => true, () => {
        feedback("Could not save changes");
        return false;
      });
    return pendingSave;
  }

  function extractAlbumColors(dataUrl, fallbackColors) {
    document.documentElement.style.removeProperty("--album-c1");
    document.documentElement.style.removeProperty("--album-c2");
    if (!dataUrl) {
      if (fallbackColors && fallbackColors.length >= 2) {
        document.documentElement.style.setProperty("--album-c1", fallbackColors[0]);
        document.documentElement.style.setProperty("--album-c2", fallbackColors[1]);
      }
      return;
    }
    const img = new Image();
    img.onload = () => {
      if (state.media?.thumbnailDataUrl !== dataUrl) return;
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
    island?.refresh();
    const pct = p.totalSec > 0 ? (p.remainingSec / p.totalSec) * 100 : 100;
    const color = p.mode === "work" ? "#30d158" : (p.mode === "quick" ? "#ff9f0a" : "#0a84ff");
    byId("tab-focus").style.setProperty("--timer",color);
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
      el.pomoSubLabel.textContent = p.running ? "Alerts queued in Inbox" :
        (p.remainingSec === 0 ? "Session complete" : p.remainingSec < p.totalSec ? "Timer paused" :
        p.mode === "work" ? "25 minutes of focus" : p.mode === "break" ? "Time for a pause" : "Ready to start");
    }
    syncDndUi();
    el.shell.classList.toggle("timing", p.running);
    el.btnPomoToggle.textContent = p.running ? "Pause" : (p.remainingSec > 0 && p.remainingSec < p.totalSec ? "Resume" : "Start");
    if (!p.running) el.compactTime.textContent = new Date().toLocaleTimeString([], {hour:"2-digit",minute:"2-digit",hour12:false});
    if (p.running) {
      el.compactTime.textContent = mmss;
    }
  }

  function setPomoMode(mode) {
    clearInterval(state.pomo.timerId);
    state.pomo.running = false;
    if (mode === "quick") {
      state.pomo.remainingSec = state.pomo.totalSec;
      renderPomodoro();
      return;
    }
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
    p.deadline = Date.now() + p.remainingSec * 1000;
    renderPomodoro();
    p.timerId = setInterval(() => {
      p.remainingSec = Math.max(0, Math.ceil((p.deadline - Date.now()) / 1000));
      if (p.remainingSec <= 0) {
        clearInterval(p.timerId);
        p.running = false;
        p.remainingSec = 0;
        pip.react("done", 2450);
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

  function localDate(d = new Date()) {
    return [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
  }
  function selectedDate() {
    const d = new Date();
    d.setDate(d.getDate() + state.selectedDayOffset);
    return d;
  }
  function tickClockAndRoutines() {
    const now = new Date();
    const hhmm = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
    const dayStr = now.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
    if (!state.pomo.running) el.compactTime.textContent = hhmm;
    el.expDateTime.textContent = hhmm; el.expDateTime.title = dayStr;

    if (!hydrated || !state.config.onboarded) return;
    island?.refresh(true);
    const curMin = now.getHours() * 60 + now.getMinutes();
    for (const r of (state.config.routines || [])) {
      if (!r.enabled) continue;
      const start = r.startHour * 60 + r.startMinute;
      const end = r.endHour * 60 + r.endMinute;
      const key = `${now.toDateString()}_${r.id}`;
      if (curMin >= start && curMin <= end && !state.triggeredRoutineIds.has(key)) {
        state.triggeredRoutineIds.add(key);
        const firstName = (state.config.userName || "there").split(" ")[0];
        showToast(r.icon === "moon" ? SVG.moon : SVG.coffee, `${r.label}, ${firstName}`, r.message, hhmm, 6200, ["#1d4ed8", "#0f172a"]);
        pushNotification(r.label, "#0a84ff", SVG.cal, r.message);
      }
    }

    const todayIso = localDate(now);
    const nowMinTotal = now.getHours() * 60 + now.getMinutes();
    for (const rem of (state.config.customReminders || [])) {
      if (rem.done) continue;
      if (rem.dateIso !== todayIso) continue;
      const [rh, rm] = (rem.timeHhmm || "00:00").split(":").map(Number);
      const remMinTotal = (rh || 0) * 60 + (rm || 0);
      if (rem.snoozedUntilHhmm) {
        const [sh, sm] = rem.snoozedUntilHhmm.split(":").map(Number);
        if (nowMinTotal < ((sh || 0) * 60 + (sm || 0))) continue;
      }
      if (!rem.triggered && nowMinTotal === remMinTotal) {
        rem.triggered = true;
        showToast(SVG.tv, `Show Time · ${rem.title}`, rem.message, hhmm, 8000, ["#6d28d9", "#1e1b4b"]);
        pushNotification(rem.title, "#bf5af2", SVG.msg, `On time: ${rem.message}`);
        persistConfig();
      } else if (!rem.triggered && nowMinTotal > remMinTotal) {
        const lateMins = nowMinTotal - remMinTotal;
        queueMicrotask(persistConfig);
        rem.triggered = true;
        showToast(SVG.tv, `${lateMins}m Late · ${rem.title}`, "Scheduled for " + rem.timeHhmm, hhmm, 8000, ["#b91c1c", "#450a0a"]);
        pushNotification(`${rem.title} (${lateMins}m late)`, "#ff453a", SVG.msg, `Scheduled ${rem.timeHhmm}`);
      }
    }
  }

  let notificationId = 0;
  function pushNotification(app, badge, svg, text) {
    state.notifications.unshift({ id: String(++notificationId), app, badge, svg, text, time: "now" });
    if (state.notifications.length > 20) state.notifications.pop();
    renderNotifications();
  }

  function updateAudioButtons() {
    el.btnQuickMutePause.classList.toggle("muted-active", state.speakerMuted);
    el.btnSpeakerMute.setAttribute("aria-pressed", String(state.speakerMuted));
    el.btnMicMute.setAttribute("aria-pressed", String(state.micMuted));
    el.volSlider.value = state.volume;
    el.btnSpeakerMute.innerHTML = state.speakerMuted ? SVG.volOff : SVG.volOn;
    el.btnSpeakerMute.classList.toggle("muted", state.speakerMuted);
    el.btnMicMute.innerHTML = state.micMuted ? SVG.micOff : SVG.micOn;
    el.btnMicMute.classList.toggle("muted", state.micMuted);
  }

  async function pollMediaAndAudio() {
    if (!hydrated || !state.config.onboarded || state.mediaInFlight) return;
    state.mediaInFlight = true;
    try {
      const [m, a] = await Promise.all([
        invoke("get_media_state"),
        invoke("get_audio_state")
      ]);
      if (a) {
        if (!(state.volumeUntil > performance.now())) state.volume = a.volume;
        state.speakerMuted = Boolean(a.speakerMuted);
        state.micMuted = Boolean(a.micMuted);
        updateAudioButtons();
      }
      const active = !!m?.active;
      const playing = active && m.isPlaying;
      const key = active ? JSON.stringify([m.title,m.artist,m.album]) : "";
      const changed = key !== state.lastTrackKey;
      if (!changed && state.seekUntil > performance.now()) return;
      state.media = m;
      pip.media(m);
      island?.refresh();
      state.mediaSyncedAt = performance.now();
      state.lastTrackKey = key;
      if (changed || !state.mediaPainted) {
        state.mediaPainted = true;
        state.seekUntil = 0;
        el.trackTitleLyrics.textContent = el.trackTitle.textContent = active ? m.title : "Nothing playing";
        el.trackTitleLyrics.title = el.trackTitle.title = el.trackTitle.textContent;
        el.trackArtist.textContent = active ? [m.artist,m.album].filter(Boolean).join(" · ") : "Start playback in a media app";
        el.trackArtistLyrics.textContent = active ? m.artist : "Waiting for playback";
        updateWashState();
        loadLyrics();
      }
      const art = active && (m.thumbnailDataUrl || m.demoArtSvg);
      if (changed || state.art !== art) {
        state.art = art;
        for (const box of [el.albumCover,el.albumCoverLyrics,el.compactArt]) {
          if (active && m.thumbnailDataUrl) {
            const img = new Image();
            img.alt = "";
            img.src = m.thumbnailDataUrl;
            box.replaceChildren(img);
          } else {
            box.innerHTML = (active && m.demoArtSvg?.replace(/(sky|lake|g2|g3)/g, "$1-" + box.id)) || '<svg class="icon" viewBox="0 0 24 24"><path d="M9 17V6l11-2v11M9 9l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="16" rx="3" ry="2.5"/></svg>';
          }
        }
        extractAlbumColors(m?.thumbnailDataUrl, m?.demoColors);
      }
      if (state.wasPlaying !== playing) {
        state.wasPlaying = playing;
        for (const eq of [el.compactEq,el.expEq,byId("lyricsEq")].filter(Boolean)) {
          eq.classList.toggle("idle-hidden", !active);
          eq.classList.toggle("paused", !playing);
          if (!playing) eq.classList.remove("live-reactive");
        }
        for (const button of [el.btnPlayPause,el.btnPlayPause2]) {
          button.innerHTML = playing ? SVG.pause : SVG.play;
          button.setAttribute("aria-label", playing ? "Pause" : "Play");
        }
        syncBeatTimer();
      }
      if (!state.scrubbing) renderMediaTimeline(active ? m.positionSec : 0, active ? m.durationSec : 0);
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
    for (const bar of [el.scrubTrack, el.scrubTrackLyrics]) {
      bar.setAttribute("aria-valuemax", Math.ceil(dur));
      bar.setAttribute("aria-valuenow", Math.floor(pos));
      bar.setAttribute("aria-valuetext", formatSec(pos));
      bar.setAttribute("aria-disabled", String(!dur));
    }
    const elStr = formatSec(pos);
    const remStr = dur > 0 ? `-${formatSec(Math.max(0, dur - pos))}` : "--:--";
    el.timeElapsed.textContent = elStr;
    el.timeRemaining.textContent = remStr;
    el.timeElapsedLyrics.textContent = elStr;
    el.timeRemainingLyrics.textContent = remStr;
  }

  function tickMediaProgress() {
    if (!state.expanded || !["music","lyrics"].includes(state.activeTab) || state.scrubbing || !state.media?.active || !state.media.isPlaying) return;
    const pos = getInterpolatedPosition();
    renderMediaTimeline(pos, state.media.durationSec);
    renderLyrics(pos);
  }

  let lyricEpoch = 0;
  let activeLine = -1;
  let following = true;
  let lyricSize = 1;
  const follow = byId("followLine");
  const nowLine = byId("nowLine");
  const lyricCache=new Map(), lyricRequests=new Map();
  const lyricStore="veyl.lyrics.v1", maxLyricAge=30*86400000;
  let lyricRetry=0,cacheEpoch=0;
  function lyricKey(m){
    const norm=t=>String(t||"").normalize("NFKC").toLowerCase().trim().replace(/\s+/g," ");
    // Retain version qualifiers such as live, sped-up, acoustic and remix.
    const title=norm(m.title).replace(/\s*(?:\(|\[| - )(?:official )?(?:music video|video|audio|lyrics?|lyric video|visualizer)[)\]]?\s*$/i,"").trim();
    const artist=norm(m.artist).replace(/\s+-\s+topic$/,"").trim();
    return JSON.stringify([title||norm(m.title),artist]);
  }
  const validLine=l=>typeof l?.text==="string" && l.text.trim() && Number.isFinite(l.timeSec);
  function clearLyrics(){
    ++cacheEpoch;lyricCache.clear();lyricRequests.clear();clearTimeout(lyricRetry);
    if(isTauri)try{localStorage.removeItem(lyricStore)}catch{}
  }
  function restoreLyrics(){
    if(!state.config.onboarded || !state.config.showLyrics)return clearLyrics();
    if(!isTauri)return;
    try{
      const entries=JSON.parse(localStorage.getItem(lyricStore)||"[]");
      if(!Array.isArray(entries))return clearLyrics();
      for(const [key,entry] of entries.slice(-24)){
        const age=Date.now()-entry?.saved;
        if(typeof key==="string" && age>=0 && age<maxLyricAge && Array.isArray(entry?.lines) &&
           entry.lines.length && entry.lines.every(validLine))lyricCache.set(key,entry);
      }
      if(lyricCache.size!==entries.length)localStorage.setItem(lyricStore,JSON.stringify([...lyricCache]));
    }catch{clearLyrics()}
  }
  function rememberLyrics(key,lines){
    if(!lines.length || !state.config.showLyrics || !state.config.onboarded)return;
    const entry={saved:Date.now(),lines};
    if(JSON.stringify(entry).length>75000)return;
    lyricCache.delete(key);lyricCache.set(key,entry);
    while(lyricCache.size>24)lyricCache.delete(lyricCache.keys().next().value);
    if(!isTauri)return;
    try{
      let serialized=JSON.stringify([...lyricCache]);
      while(serialized.length>480000 && lyricCache.size>1){
        lyricCache.delete(lyricCache.keys().next().value);serialized=JSON.stringify([...lyricCache]);
      }
      localStorage.setItem(lyricStore,serialized);
    }catch{} // Storage may be disabled. In-memory lyrics still work.
  }
  function requestLyrics(key,m){
    if(lyricRequests.has(key))return lyricRequests.get(key);
    const generation=cacheEpoch;
    const task=invoke("get_lyrics",{title:m.title,artist:m.artist||""}).then(result=>{
      const lines=Array.isArray(result)?result.filter(validLine):[];
      if(generation===cacheEpoch && lines.length)rememberLyrics(key,lines);
      return lines;
    }).finally(()=>{if(lyricRequests.get(key)===task)lyricRequests.delete(key)});
    lyricRequests.set(key,task);return task;
  }
  function loadLyrics(attempt=0) {
    clearTimeout(lyricRetry);
    const id = ++lyricEpoch;
    const m = state.media;
    state.lyrics = [];
    activeLine = -1;
    following = true;
    nowLine.hidden = true;
    nowLine.textContent = "";
    el.lyricsBox.scrollTop = 0;
    follow.disabled = true;
    follow.textContent = "Lyrics";
    const status = (text, retry = false) => {
      const node = document.createElement(retry ? "button" : "div");
      node.className = "lyric-message";
      node.textContent = text;
      if (retry) node.onclick = ()=>loadLyrics(1);
      el.lyricsBox.replaceChildren(node);
    };
    if (!state.config.showLyrics) return status("Enable lyrics in Settings");
    if (!m?.active) return status("Play a song to see lyrics");
    if(!m.title?.trim())return status("Waiting for song details…");
    const key=lyricKey(m),cached=lyricCache.get(key);
    if(!cached)status("Finding lyrics…");
    const retryOnce=()=>{
      if(id!==lyricEpoch)return;
      if(attempt)return status("Lyrics unavailable · Retry",true);
      status("Retrying lyrics…");
      lyricRetry=setTimeout(()=>{
        if(id===lyricEpoch && state.config.showLyrics && state.media?.active &&
           lyricKey(state.media)===key)loadLyrics(1);
      },1300);
    };
    const timer = setTimeout(() => {
      if (id === lyricEpoch) status("Still searching · Retry", true);
    }, 8000);
    (cached?Promise.resolve(cached.lines):requestLyrics(key,m)).then(lines => {
      if (id !== lyricEpoch) return;
      if (!lines.length) return retryOnce();
      const synced = lines.every(l => l.timeSec >= 0);
      state.lyrics = synced ? lines : [];
      follow.disabled = !synced;
      follow.textContent = synced ? "Following" : "Plain lyrics";
      const nodes = lines.map((line,i) => {
        const row = document.createElement(synced ? "button" : "p");
        row.className = "lyric-row";
        row.textContent = line.text;
        row.dir = "auto";
        if (synced) {
          row.title = "Jump to " + formatSec(line.timeSec);
          row.tabIndex = -1;
          row.onclick = () => { following = true; seekTo(lines[i].timeSec); };
        }
        return row;
      });
      el.lyricsBox.replaceChildren(...nodes);
      el.lyricsBox.scrollTop = 0;
      renderLyrics(getInterpolatedPosition(), true);
    }).catch(retryOnce).finally(() => clearTimeout(timer));
  }

  function renderLyrics(pos, force = false) {
    const lines = state.lyrics;
    if (!lines.length) return;
    let lo = 0, hi = lines.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (lines[mid].timeSec <= pos) lo = mid + 1;
      else hi = mid;
    }
    const index = lo - 1;
    if (!force && index === activeLine) return;
    const rows = el.lyricsBox.children;
    rows[activeLine]?.classList.remove("current");
    activeLine = index;
    const current = rows[index];
    current?.classList.add("current");
    nowLine.textContent = lines[index]?.text || "";
    nowLine.hidden = !current;
    if (following && state.expanded && state.activeTab === "lyrics") {
      follow.textContent = "Following";
      const y = current ? current.offsetTop - (el.lyricsBox.clientHeight - current.offsetHeight)/2 : 0;
      el.lyricsBox.scrollTo({ top:y, behavior:force || reduced.matches ? "instant" : "smooth" });
    }
  }
  const recenter = () => renderLyrics(getInterpolatedPosition(), true);
  function browseLyrics() {
    if (!state.lyrics.length) return;
    following = false;
    follow.textContent = "Back to live";
  }
  el.lyricsBox.addEventListener("wheel", browseLyrics, {passive:true});
  el.lyricsBox.addEventListener("touchmove", browseLyrics, {passive:true});
  el.lyricsBox.addEventListener("keydown", e => {
    if (["ArrowUp","ArrowDown","PageDown","PageUp","Home","End"].includes(e.key)) browseLyrics();
  });
  follow.onclick = () => { following = true; recenter(); };
  byId("lyricSize").onclick = () => {
    lyricSize = (lyricSize + 1) % 3;
    el.lyricsBox.style.setProperty("--lyric-size", [15,18,21][lyricSize]+"px");
    recenter();
  };
  nowLine.onclick = () => switchTab("lyrics");

  let seekId = 0;
  async function seekTo(seconds) {
    const m = state.media;
    if (!m?.active || !Number.isFinite(seconds)) return;
    const target = Math.max(0, Math.min(seconds, m.durationSec || Infinity));
    const id = ++seekId;
    const previous = getInterpolatedPosition();
    state.seekUntil = performance.now() + 1250;
    const paint = pos => {
      m.positionSec = pos;
      state.mediaSyncedAt = performance.now();
      renderMediaTimeline(pos, m.durationSec);
      recenter();
    };
    paint(target);
    try { await invoke("media_seek", {seconds:target}); }
    catch {
      if (id !== seekId || m !== state.media) return;
      state.seekUntil = 0;
      paint(previous);
      feedback("This player could not seek");
    }
  }

  const intervals = {
    Lite: { stats: 3000, beat: 180 },
    Balanced: { stats: 2200, beat: 125 },
    Standard: { stats: 1500, beat: 100 }
  };
  let schedule = intervals.Balanced;
  let deviceStatus = null;
  let fullReported = false, lowReported = false;

  function syncStatsTimer() {
    clearInterval(state.statsTimer);
    state.statsTimer = null;
    if (state.expanded && state.activeTab === "stats" && !document.hidden) {
      pollStats();
      state.statsTimer = setInterval(pollStats, schedule.stats);
    }
  }
  document.addEventListener("visibilitychange", syncStatsTimer);

  function batteryText(b) {
    if (!b.plugged) return b.percent <= 20 ? "Low battery · Plug in soon" : "On battery";
    if (b.percent === 100) return "Fully charged";
    return b.charging ? "Charging" : "Plugged in · Not charging";
  }

  function applyDeviceStatus(next) {
    if (!next || !Object.hasOwn(intervals, next.profile)) return;
    const prev = deviceStatus?.battery;
    deviceStatus = next; island?.refresh();
    if (schedule !== intervals[next.profile]) {
      schedule = intervals[next.profile];
      commandBar?.setProfile(next.profile);
      syncStatsTimer();
      syncBeatTimer();
    }
    const reason = next.reason === "saver" ? "Battery Saver" :
      next.reason === "pressure" ? "Low available memory" : "Auto";
    const ram = next.ramMb ? Number((next.ramMb / 1024).toFixed(1)) + " GB RAM · " : "";
    byId("performanceRow").style.display = "flex";
    byId("performanceName").textContent = next.profile;
    byId("performanceDetail").textContent = ram + reason;
    const b = next.battery;
    const low = !!b && !b.plugged && b.percent <= 20;
    pip.battery(low);
    if (state.activeTab === "stats") updateTopHeader();
    // A first reading or a recovered sensor is a baseline, never a notification.
    if (!prev || !b) {
      fullReported = !!b && b.plugged && b.percent === 100;
      lowReported = low;
      return;
    }
    if (!b.plugged || b.percent <= 95) fullReported = false;
    if (b.plugged || b.percent > 22) lowReported = false;
    const full = b.plugged && b.percent === 100 && !fullReported;
    const changed = prev.plugged !== b.plugged ||
      (b.plugged && b.percent < 100 && prev.charging !== b.charging && !fullReported);
    if (!changed && !full && !(low && !lowReported)) return;
    if (full) fullReported = true;
    if (low) lowReported = true;
    if ((b.charging || full) && !isDndActive()) pip.react("done");
    const colors = low ? ["#ff453a", "#450a0a"] :
      b.plugged ? ["#30d158", "#052e16"] : ["#478dc4", "#11243a"];
    showToast(SVG.battery, "Battery " + b.percent + "%", batteryText(b), "now", 3900, colors);
  }

  async function pollStats() {
    if (!state.expanded || state.activeTab !== "stats" || state.statsInFlight) return;
    state.statsInFlight = true;
    try {
      const s = await invoke("get_system_stats");
      el.cpuVal.textContent = `${Math.round(s.cpuUsage)}%`;
      el.cpuTemp.textContent = s.cpuTempC ? `${s.cpuTempC}°C` : "Unavailable";
      setRing(el.cpuRing, s.cpuUsage);

      el.ramVal.textContent = `${s.ramUsedGb} GB`;
      el.ramSub.textContent = `of ${s.ramTotalGb} GB`;
      setRing(el.ramRing, s.ramPercent);

      el.gpuVal.textContent = s.gpuUsage != null ? `${s.gpuUsage}%` : "N/A";
      el.gpuTemp.textContent = s.gpuTempC != null ? String(s.gpuTempC)+"°C" :
        s.gpuUsage!=null && !s.gpuName ? "Peak engine" : "Temp unavailable";
      el.gpuVal.title = s.gpuName || (s.gpuUsage!=null?"Busiest GPU engine · Windows counters":"GPU data unavailable");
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
    if (!state.expanded || state.activeTab !== "files" || state.clipBusy) return;
    const epoch = clipEpoch;
    state.clipBusy = true;
    try {
      const list = await invoke("get_clipboard_history");
      if (!Array.isArray(list) || epoch !== clipEpoch) return;
      if (list.map(x=>x.id).join() === state.clipboardItems.map(x=>x.id).join()) return;
      state.clipboardItems = list;
      if (state.activeTab === "files") renderShelf();
    } catch {} finally { state.clipBusy = false; }
  }

  async function syncIcsCalendar() {
    const url = (state.config && state.config.calendarIcsUrl || "").trim();
    if (!url) { state.icsEvents = []; renderWeekCalendar(); return; }
    try {
      const evs = await invoke("fetch_calendar_ics", { url });
      if (url === state.config.calendarIcsUrl && Array.isArray(evs)) {
        state.icsEvents = evs;
        renderWeekCalendar();
      }
    } catch {}
  }


  let pendingUpdateUrl = null;
  let seenWinNotifIds = new Set();

  let audioMenuEpoch = 0;
  let mixerTab = "outputs";
  let warnedLowBt = new Set();

  async function renderAudioPopover() {
    if (!el.audioOutMenu) return;
    const request = ++audioMenuEpoch;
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
        if (request !== audioMenuEpoch) return;
        const body = (!Array.isArray(devs) || !devs.length)
          ? `<div class="audio-out-item">No output devices</div>`
          : devs.map(d => {
              const lower = (d.name || "").toLowerCase();
              const devIcon = (lower.includes("head") || lower.includes("ear") || lower.includes("buds") || lower.includes("airpod"))
                ? `<svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M3 18v-6a9 9 0 0 1 18 0v6"></path><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"></path></svg>`
                : (lower.includes("hdmi") || lower.includes("display") || lower.includes("monitor") || lower.includes("nvidia") || lower.includes("amd"))
                  ? `<svg class="icon icon-sm" viewBox="0 0 24 24"><rect x="2" y="3" width="20" height="14" rx="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>`
                  : `<svg class="icon icon-sm" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>`;
              return `
              <button class="audio-out-item ${d.isDefault ? "active" : ""}" data-dev-id="${escapeHtml(d.id)}" title="${escapeHtml(d.name)}">
                <span class="audio-out-icon">${devIcon}</span>
                <span class="audio-out-meta">
                  <span class="audio-out-name">${escapeHtml(d.name)}</span>
                  ${d.isDefault ? `<span class="audio-out-sub">Active output</span>` : ""}
                </span>
                <span class="audio-out-dot"></span>
              </button>`;
            }).join("");
        el.audioOutMenu.innerHTML = header + body;
        bindMixerTabs();
        el.audioOutMenu.querySelectorAll(".audio-out-item[data-dev-id]").forEach(btn => {
          btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const id = btn.dataset.devId;
            el.audioOutMenu.classList.remove("open");
            try { await invoke("set_default_audio_device", { id }); }
            catch { feedback("Could not switch output"); return; }
            feedback("Audio output · " + btn.title);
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
        if (request !== audioMenuEpoch) return;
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
    if (!state.config.onboarded) return;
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
  function syncBeatTimer() {
    clearInterval(state.beatTimer);
    if (isTauri && state.wasPlaying && !state.shield && !reduced.matches && !document.hidden && !state.inGame) {
      state.beatTimer = setInterval(tickBeatVisualizer, schedule.beat);
    }
  }
  reduced.addEventListener("change", syncBeatTimer);
  document.addEventListener("visibilitychange", syncBeatTimer);

  async function tickBeatVisualizer() {
    if (state.shield || state.peakBusy || reduced.matches || document.hidden || state.inGame) return;
    if (!isTauri || !state.media || !state.media.active || !state.media.isPlaying) {
      el.compactEq.classList.remove("live-reactive");
      if (el.expEq) el.expEq.classList.remove("live-reactive");
      return;
    }
    try {
      state.peakBusy = true;
      const peak = await invoke("get_audio_peak");
      const p = Math.max(0, Math.min(1, Number(peak) || 0));
      if (state.media?.isPlaying) {
        pip.level(p);
        const weights = [0.52, 0.96, 0.74, 1.0, 0.58];
        state.smoothPeak = (state.smoothPeak || 0) * 0.45 + p * 0.55;
        const spk = state.smoothPeak;
        const applyBars = (container) => {
          if (!container) return;
          container.classList.add("live-reactive");
          const spans = container.querySelectorAll("span");
          spans.forEach((sp, idx) => {
            const wave = 0.90 + 0.16 * Math.sin(performance.now() * 0.009 + idx * 1.4);
            const px = Math.max(3, Math.min(14, Math.round(3 + spk * 11 * weights[idx % 5] * wave)));
            sp.style.height = `${px}px`;
          });
        };
        applyBars(el.compactEq);
        if (state.expanded) {
          applyBars(el.expEq);
          applyBars(byId("lyricsEq"));
        }
      }
    } catch {} finally { state.peakBusy = false; }
  }

  // Live Windows Notifications Polling
  async function pollWindowsNotifications() {
    if (!isTauri || !state.config.onboarded) return;
    try {
      const list = await invoke("get_windows_notifications");
      if (!Array.isArray(list) || !list.length) return;
      for (const n of list) {
        if (!seenWinNotifIds.has(n.id)) {
          seenWinNotifIds.add(n.id);
          if (seenWinNotifIds.size > 512) seenWinNotifIds.delete(seenWinNotifIds.values().next().value);
          pushNotification(n.app || "Windows", "#0a84ff", SVG.msg, n.body || n.title);
          if (!isDndActive()) {
            showToast(SVG.msg, n.app || "Notification", n.body || n.title, "now", 3600, ["#0a84ff", "#0f172a"]);
          }
        }
      }
    } catch {}
  }

  let activeNotifId = null;

  function showNotifDetail(id) {
    const n = state.notifications.find(x => x.id === id);
    if (!n || !el.notifDetailCard) return;
    activeNotifId = id;
    el.notifDetailApp.textContent = n.app;
    el.notifDetailTime.textContent = n.time;
    el.notifDetailMsg.textContent = n.text;
    el.notifList.style.display = "none";
    el.notifDetailCard.style.display = "flex";
  }

  function hideNotifDetail() {
    activeNotifId = null;
    if (el.notifDetailCard) el.notifDetailCard.style.display = "none";
    if (el.notifList) el.notifList.style.display = "flex";
  }

  function renderNotifications() {
    if (!el.notifList) return;
    if (state.notifications.length === 0) {
      el.notifList.innerHTML = `<div class="inbox-empty">${SVG.bell}<strong>Inbox clear</strong><span>New alerts will appear here</span></div>`;
      return;
    }
    el.notifList.innerHTML = state.notifications
      .map(n => `
        <div class="notif-row" role="button" tabindex="0" data-nid="${escapeHtml(n.id)}">
          <div class="app-badge" style="background:${n.badge}">${n.svg}</div>
          <div class="notif-content">
            <div class="notif-head"><span class="notif-app">${escapeHtml(n.app)}</span><span class="notif-age">${escapeHtml(n.time)}</span></div>
            <div class="notif-msg">${escapeHtml(n.text)}</div>
          </div>
        </div>`)
      .join("");
    el.notifList.querySelectorAll(".notif-row[data-nid]").forEach(row => {
      row.addEventListener("click", () => showNotifDetail(row.dataset.nid));
    });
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

    const day = selectedDate();
    const date = localDate(day);
    const items = [
      ...(state.selectedDayOffset === 0 ? state.config.tasks || [] : []),
      ...state.config.customReminders.filter(r => r.dateIso === date),
      ...state.icsEvents.filter(r => r.dateIso === date)
    ].filter(r => !r.done).sort((a,b) => (a.timeHhmm || a.time || "").localeCompare(b.timeHhmm || b.time || ""));
    const label = state.selectedDayOffset ? day.toLocaleDateString([], {weekday:"short", day:"numeric"}) : "today";
    el.taskCount.textContent = items.length + (items.length === 1 ? " item " : " items ") + label;
    const first = items[0];
    el.taskNext.textContent = first ? [first.title, first.timeHhmm || first.time].filter(Boolean).join(" · ") : "All clear";
    island?.refresh(true);
    el.taskNext.title = items.map(r => [r.timeHhmm || r.time, r.title].join("  ")).join("\n");
    if (el.alertDrawer.classList.contains("open")) el.alertDateInput.value = date;
  }

  let clipFilter = "all";
  let clipEpoch = 0;
  function clipType(text) {
    const value = text.trim();
    return /^https?:\/\/\S+$/i.test(value) ? "link" : /^#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(value) ? "color" : "text";
  }
  byId("clipFilters").addEventListener("click", e => {
    if (!e.target.dataset.filter) return;
    clipFilter = e.target.dataset.filter;
    byId("clipFilters").querySelectorAll("button").forEach(b => b.classList.toggle("active", b === e.target));
    renderShelf();
  });
  function renderShelf() {
    const isFiles = state.shelfMode === "files";
    byId("clipFilters").hidden = isFiles;
    el.btnAddShelfFile.hidden = !isFiles;byId("collections").hidden=!isFiles;
    el.btnQuickPhoneQr.hidden = !isFiles;
    const list = isFiles ? state.shelfFiles : state.clipboardItems.filter(c => clipFilter === "all" || clipType(c.text) === clipFilter);
    updateTopHeader();
    if (el.btnShelfClip) {
      const cLen = state.clipboardItems.length;
      el.btnShelfClip.textContent = cLen > 0 ? `Clipboard (${cLen})` : "Clipboard";
    }
    el.shelfZone.classList.toggle("clip-list-mode", !isFiles && list.length > 0);
    if (list.length === 0) {
      el.shelfZone.innerHTML = `<div style="font-size:11.5px;color:var(--text-3);margin:auto;text-align:center;">${isFiles ? "Drop files here or click <strong>+ Add</strong> · Use <strong>Phone QR</strong> to send to mobile" : (clipFilter === "all" ? "Copy text to see it here" : "Nothing in this filter")}</div>`;
      return;
    }

    if (isFiles) {
      const isImgFile = (f) => f.kind === "image" || /\.(png|jpe?g|webp|bmp|gif)$/i.test(f.name || f.path || "");
      el.shelfZone.innerHTML = list.map(f => {
        const thumb = f.kind === "folder" ? SVG.thumbFolder : (f.kind === "video" ? SVG.thumbVideo : (f.kind === "graphic" ? SVG.thumbGraphic : SVG.thumbImage));
        const meta = f.kind === "folder" ? "Folder" : !f.sizeKb ? (f.name.split(".").pop() || "File").toUpperCase().slice(0,8) : (f.sizeKb >= 1024 ? `${(f.sizeKb / 1024).toFixed(1)} MB` : `${f.sizeKb} KB`);
        const imgBtns = isImgFile(f) ? `
              <button class="file-act-btn act-copy-img" data-id="${f.id}" title="Copy Image to Clipboard">
                <svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
              </button>
              <button class="file-act-btn act-compress" data-id="${f.id}" title="Quick Compress">
                <svg viewBox="0 0 24 24"><polyline points="4 14 10 14 10 20"></polyline><polyline points="20 10 14 10 14 4"></polyline><line x1="14" y1="10" x2="21" y2="3"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>
              </button>` : "";
        return `
          <div class="file-tile" role="button" tabindex="0" data-id="${f.id}">
            <button class="file-del-btn" data-del="${f.id}" title="Remove from Shelf · Shift+click to move to Recycle Bin">&times;</button>
            <div class="file-thumb">${thumb}</div>
            <div class="file-actions">
              ${imgBtns}
              <button class="file-act-btn act-qr" data-id="${f.id}" title="Instant Drop to Phone (Wi-Fi QR)">
                <svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect><rect x="14" y="14" width="3" height="3"></rect><line x1="21" y1="14" x2="21" y2="21"></line><line x1="14" y1="21" x2="21" y2="21"></line></svg>
              </button>
              <button class="file-act-btn act-reveal" data-id="${f.id}" title="Open in Folder">
                <svg viewBox="0 0 24 24"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
              </button>
            </div>
            <div class="file-name" title="${escapeHtml(f.name)}">${escapeHtml(f.name)}</div>
            <div class="file-meta">${escapeHtml(meta)}</div>
          </div>`;
      }).join("");

      el.shelfZone.querySelectorAll(".file-del-btn").forEach(btn => {
        btn.addEventListener("click", async (e) => {
          e.stopPropagation();
          const idx = state.shelfFiles.findIndex(x => x.id === btn.dataset.del);
          if (idx !== -1) {
            const target = state.shelfFiles[idx];
            if (e.shiftKey) {
              try { await invoke("delete_file_item", { path: target.path, permanent: false }); }
              catch { feedback("Could not move this file to the Recycle Bin"); return; }
            }
            state.shelfFiles = state.shelfFiles.filter(f => f.id !== target.id);
            renderShelf();
          }
        });
      });

      el.shelfZone.querySelectorAll(".act-qr").forEach(btn => {
        btn.addEventListener("click", async (e) => {
          e.stopPropagation();
          const target = state.shelfFiles.find(x => x.id === btn.dataset.id);
          if (!target) return;
          try {
            await island.share(target.path);
          } catch (err) {
            showToast(SVG.bell, "QR Share Error", String(err), "now", 3000, ["#ff453a", "#450a0a"], true);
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

      el.shelfZone.querySelectorAll(".file-tile").forEach(tile => {
        tile.style.cursor = "pointer";
        tile.addEventListener("click", async (e) => {
          if (e.target.closest("button")) return;
          const target = state.shelfFiles.find(x => x.id === tile.dataset.id);
          if (!target) return;
          await invoke("open_folder_path", { path: target.path }).catch(() => {});
        });
      });
    } else {
      el.shelfZone.innerHTML = list.map(c => `
        <div class="clip-list-card" role="button" tabindex="0" data-clip="${escapeHtml(c.id)}" title="${escapeHtml(c.text)}">
          <div class="clip-kind">${clipType(c.text) === "color" ? `<i style="background:${c.text.trim()}"></i>` : ""}${clipType(c.text)}</div>
          <div class="clip-list-text">${escapeHtml(c.preview || c.text)}</div>
          <div class="clip-list-right">
            <span>${escapeHtml(c.time || "")}</span>
            <span class="clip-copy-tag">Copy</span>
          </div>
        </div>`).join("");

      el.shelfZone.querySelectorAll(".clip-list-card").forEach(card => {
        card.addEventListener("click", async () => {
          const item = state.clipboardItems.find(x => x.id === card.dataset.clip);
          if (!item) return;
          try { await invoke("copy_to_clipboard", {text:item.text}); }
          catch { feedback("Copy failed"); return; }
          const tag = card.querySelector(".clip-copy-tag");
          if (tag) { tag.textContent = "Copied!"; setTimeout(() => { tag.textContent = "Copy"; }, 1200); }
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
      el.expLeftLabel.innerHTML = "<span>Activity</span>";
      const b = deviceStatus?.battery;
      if (b) {
        const wrap = document.createElement("span");
        wrap.id = "laptopBattery";
        wrap.className = "bat-pill " + (b.charging || b.plugged ? "charging" : b.percent <= 12 ? "critical" : b.percent <= 20 ? "low" : "");
        wrap.title = batteryText(b) + " · " + b.percent + "%";
        wrap.setAttribute("aria-label", wrap.title);
        const fillW = Math.max(1, Math.round((Math.min(100, Math.max(0, b.percent)) / 100) * 14));
        const bolt = b.charging ? '<path class="bat-bolt" d="M11 3.5L8.2 8.2h2.2L9.5 12.5l3.2-5h-2.2z"/>' : '';
        wrap.innerHTML = `<svg class="bat-svg" viewBox="0 0 24 14" aria-hidden="true"><rect class="bat-frame" x="1" y="2" width="18" height="10" rx="2.6"/><rect class="bat-cap" x="20" y="5" width="2.2" height="4" rx="1"/><rect class="bat-fill" x="3" y="4" width="${fillW}" height="6" rx="1.2"/>${bolt}</svg><span>${b.percent}%</span>`;
        el.expLeftLabel.append(wrap);
      }
    } else if (state.activeTab === "converter") {
      el.expLeftLabel.innerHTML = `<span>File Converter</span>`;
    } else if (state.activeTab === "files") {
      const cnt = state.shelfMode === "files" ? state.shelfFiles.length : state.clipboardItems.length;
      el.expLeftLabel.innerHTML = `<span>${state.shelfMode === "files" ? "Shelf" : "Clipboard"}</span><span class="sub-count">${cnt} item${cnt===1?"":"s"}</span>`;
    } else if (state.activeTab === "lyrics") {
      el.expLeftLabel.innerHTML = `<span>Lyrics</span>`;
    } else {

      el.expLeftLabel.innerHTML = "<span>Now playing</span>";
    }

    if (el.expEq) {
      el.expEq.classList.toggle("paused", !state.media?.isPlaying);
    }
  }

  function setExpanded(flag,source="") {
    if (!hydrated || state.shield || !state.config.onboarded || (flag === state.expanded && !state.peek) ||
        el.settingsBackdrop.classList.contains("open") || el.welcomeBackdrop.classList.contains("open")) return;
    if (!flag) {commandBar?.close(); island?.closeCard();}
    island?.exitPeek();
    if(!flag)document.activeElement?.blur?.();
    const fromToast=el.shell.classList.contains("toast-mode");
    if(flag)hoverRoundTrip=source==="hover";
    const instant=hoverRoundTrip && state.config.islandMotion==="instant";
    el.shell.classList.toggle("instant-hover",instant);
    state.expanded = flag;
    syncStatsTimer();
    if (!flag) {
      el.audioOutMenu.classList.remove("open");
      if (el.qrShareOverlay.style.display === "flex") el.btnCloseQr.click();
    }
    el.shell.classList.toggle("expanded", flag);
    if(flag)el.shell.classList.remove("toast-mode");
    else pip.lookAtTrack();
    beginMorph(fromToast);
    if(fromToast)animateSurfaceShape(460);
    if (flag) {
      clearTimeout(state.toastTimer);
      pip.lookAtTrack();syncHitbox();
      if (state.activeTab === "lyrics") requestAnimationFrame(recenter);
      if (state.activeTab === "files") pollClipboard();
    } else if (!el.settingsBackdrop.classList.contains("open") && !el.welcomeBackdrop.classList.contains("open")) {
      setTimeout(() => {
        if (!state.expanded && !el.shell.classList.contains("toast-mode") && !el.settingsBackdrop.classList.contains("open")) {
          resizeWindow(740, 340); syncHitbox();
        }
      }, 360);
    }
    updateWashState();
  }

  function switchTab(tabId) {
    if (state.shield || !TAB_ORDER.includes(tabId)) return;
    island?.closeCard();
    commandBar?.close();
    if (tabId !== "files" && el.qrShareOverlay.style.display === "flex") el.btnCloseQr.click();
    el.audioOutMenu.classList.remove("open");
    state.activeTab = tabId;
    pip.lookAtTrack();
    if (tabId === "lyrics") requestAnimationFrame(recenter);
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.toggle("active", p.id === `tab-${tabId}`));
    document.querySelectorAll(".dock-icon-btn[data-tab]").forEach(b => b.classList.toggle("active", b.dataset.tab === tabId));
    updateTopHeader();
    updateWashState();
    for (const b of document.querySelectorAll("[data-tab]")) b.setAttribute("aria-pressed", String(b.dataset.tab === tabId));
    syncStatsTimer();
    if (tabId === "files") {
      pollClipboard();
    }
  }

  function renderConverterQueue() {
    const cnt = state.convFiles.length;
    island?.queueUpdated();
    if (el.btnClearConv) el.btnClearConv.style.display = cnt ? "inline-block" : "none";
    if (!cnt) {
      el.convDropLabel.textContent = "Drop files or click to add";
      if (el.convQueueList) el.convQueueList.innerHTML = "";
      el.convStatus.textContent = "Ready";
      return;
    }
    el.convDropLabel.textContent = `${cnt} file${cnt > 1 ? "s" : ""} queued`;
    el.convDropLabel.title="";
    if(state.convFiles.some(f=>/\.pdf$/i.test(f.name)))el.convDropLabel.textContent="PDF · Page 1 → JPG, PNG or WEBP";
    if (el.convQueueList) {
      el.convQueueList.innerHTML = state.convFiles.map((f, idx) => `
        <span class="conv-chip-item" title="${escapeHtml(f.path)}">
          <span class="conv-chip-name">${escapeHtml(f.name)}</span>
          <button class="conv-chip-del" data-cidx="${idx}" title="Remove">&times;</button>
        </span>`).join("");
      el.convQueueList.querySelectorAll(".conv-chip-del").forEach(btn => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const idx = Number(btn.dataset.cidx);
          state.convFiles.splice(idx, 1);
          renderConverterQueue();
        });
      });
    }
    el.convStatus.textContent = `${cnt} ready`;
  }

  function clearConverterQueue() {
    state.convFiles = [];state.retryDestination=null;
    if (el.convFileInput) el.convFileInput.value = "";
    renderConverterQueue();
  }

  function addConverterFiles(fileList) {
    if(byId("btnRunConvert").disabled){feedback("Wait for this batch to finish");return}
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
    renderConverterQueue();
  }

  function bindEvents() {
    let leaveTimer = null;
    island=window.createIsland({
      state,el,pip,byId,invoke,isTauri,feedback,persistConfig,beginMorph,setExpanded,switchTab,
      renderPomodoro,togglePomodoro,startQuickTimer,localDate,formatSec,renderShelf,
      battery:()=>deviceStatus?.battery,syncBeatTimer,updateSurfaceShape,syncHitbox,resizeWindow,
      closeSettings:()=>{if(el.settingsBackdrop.classList.contains("open"))byId("btnCloseSettings").click()},
      commands:()=>commandBar
    });
    commandBar=window.createCommandBar({
      state,el,pip,invoke,isTauri,calculate,feedback,persistConfig,
      switchTab,setExpanded,startQuickTimer,togglePomodoro,updateAudioButtons,
      syncDndUi,pollMediaAndAudio,renderPomodoro,
      prepare(){
        if (!hydrated || state.shield || island.busy() || !state.config.onboarded || state.inGame || state.dialogOpen ||
            state.isDraggingFile || el.settingsBackdrop.classList.contains("open") ||
            el.qrShareOverlay.style.display==="flex" || el.welcomeBackdrop.classList.contains("open")) return false;
        clearTimeout(leaveTimer);clearTimeout(state.focusTimer);
        el.audioOutMenu.classList.remove("open");setExpanded(true);
        return state.expanded;
      }
    });
    el.shelfZone.addEventListener("wheel", e => {
      if (el.shelfZone.scrollWidth <= el.shelfZone.clientWidth || !e.deltaY) return;
      e.preventDefault();
      el.shelfZone.scrollLeft += e.deltaY;
    }, {passive:false});
    el.shell.addEventListener("mouseenter", () => {
      clearTimeout(leaveTimer);clearTimeout(state.focusTimer);
    });
    window.addEventListener("focus", () => clearTimeout(state.focusTimer));
    el.shell.addEventListener("mouseleave", () => {
      const drop = ["files","converter"].includes(state.activeTab);
      clearTimeout(leaveTimer);
      leaveTimer=setTimeout(()=>{
        if (!el.shell.matches(":hover") && !commandBar.isOpen() && !island.locked() && !state.shield)
          setExpanded(false);
      },state.peek?240:drop?3600:520);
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

    for (const bar of [el.scrubTrack,el.scrubTrackLyrics]) {
      bar.tabIndex = 0;
      bar.setAttribute("role","slider");
      bar.setAttribute("aria-label","Playback position");
      const preview = e => {
        const rect = bar.getBoundingClientRect();
        const dur = state.media?.durationSec || 0;
        const pos = Math.max(0, Math.min(1,(e.clientX-rect.left)/rect.width))*dur;
        renderMediaTimeline(pos,dur);
        return pos;
      };
      bar.onpointerdown = e => {
        if (e.button || !state.media?.durationSec) return;
        bar.setPointerCapture(e.pointerId);
        state.scrubbing = true;
        bar.classList.add("dragging");
        preview(e);
      };
      bar.onpointermove = e => { if (bar.hasPointerCapture(e.pointerId)) preview(e); };
      bar.onpointerup = e => {
        if (bar.hasPointerCapture(e.pointerId)) seekTo(preview(e));
      };
      bar.onlostpointercapture = () => {
        state.scrubbing = false;
        bar.classList.remove("dragging");
        renderMediaTimeline(getInterpolatedPosition(), state.media?.durationSec);
      };
      bar.onkeydown = e => {
        if (!state.media?.durationSec) return;
        const pos = getInterpolatedPosition();
        const target = {ArrowLeft:pos-5,ArrowRight:pos+5,Home:0,End:state.media.durationSec}[e.key];
        if (Number.isFinite(target)) { e.preventDefault(); seekTo(target); }
      };
    }

    const doMedia = async action => {
      if (!state.media?.active) return feedback("Start playback in a media app first");
      if (state.transportBusy) return;
      state.transportBusy = true;
      try {
        await invoke("media_action", {action});
        state.seekUntil = 0;
        await pollMediaAndAudio();
      } catch { feedback("Player did not accept the command"); }
      finally { state.transportBusy = false; }
    };
    document.getElementById("btnPrev").addEventListener("click", () => doMedia("prev"));
    document.getElementById("btnPlayPause").addEventListener("click", () => doMedia("toggle"));
    document.getElementById("btnNext").addEventListener("click", () => doMedia("next"));
    document.getElementById("btnPrev2").addEventListener("click", () => doMedia("prev"));
    document.getElementById("btnPlayPause2").addEventListener("click", () => doMedia("toggle"));
    document.getElementById("btnNext2").addEventListener("click", () => doMedia("next"));

    let volumeTimer;
    const sendVolume = () => {
      state.volumeUntil = performance.now() + 2300;
      clearTimeout(volumeTimer);
      volumeTimer = setTimeout(() => invoke("set_volume", {percent:state.volume})
        .catch(() => { state.volumeUntil = 0; feedback("Could not set volume"); }), 36);
    };
    el.volSlider.addEventListener("input", () => {
      state.volume = Number(el.volSlider.value);
      sendVolume();
    });
    el.volControl.addEventListener("wheel", (e) => {
      e.preventDefault();
      state.volume = Math.max(0, Math.min(100, state.volume + (e.deltaY < 0 ? 5 : -5)));
      el.btnQuickMutePause.classList.toggle("muted-active", state.speakerMuted);
    el.btnSpeakerMute.setAttribute("aria-pressed", String(state.speakerMuted));
    el.btnMicMute.setAttribute("aria-pressed", String(state.micMuted));
    el.volSlider.value = state.volume;
      sendVolume();
    });
    el.btnSpeakerMute.addEventListener("click", async () => {
      state.speakerMuted = await invoke("toggle_speaker_mute").catch(() => { feedback("Could not change this setting"); return state.speakerMuted; });
      updateAudioButtons();
    });
    el.btnMicMute.addEventListener("click", async () => {
      state.micMuted = await invoke("toggle_mic_mute").catch(() => { feedback("Could not change this setting"); return state.micMuted; });
      updateAudioButtons();
    });

    // Pomodoro Focus controls
    el.btnPomoWork.addEventListener("click", () => setPomoMode("work"));
    el.btnPomoBreak.addEventListener("click", () => setPomoMode("break"));
    el.btnPomoToggle.addEventListener("click", togglePomodoro);
    el.btnPomoReset.addEventListener("click", () => setPomoMode(state.pomo.mode));

    const syncAlertToggleIcon = () => {
      const btn = document.getElementById("btnToggleAlertDrawer");
      if (!btn) return;
      const isOpen = el.alertDrawer.classList.contains("open");
      btn.innerHTML = isOpen
        ? `<svg class="icon icon-sm" viewBox="0 0 24 24"><line x1="5" y1="12" x2="19" y2="12"></line></svg>`
        : `<svg class="icon icon-sm" viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>`;
      btn.title = isOpen ? "Close reminder drawer" : "Add episode or event alert";
    };

    // Today quick-alert toggle & submit
    document.getElementById("btnToggleAlertDrawer").addEventListener("click", () => {
      el.alertDrawer.classList.toggle("open");
      syncAlertToggleIcon();
      if (el.alertDrawer.classList.contains("open")) {
        if (el.alertDateInput) el.alertDateInput.value = localDate(selectedDate());
        el.alertTitleInput.focus();
      }
    });
    document.getElementById("btnAddAlert").addEventListener("click", async () => {
      const title = el.alertTitleInput.value.trim();
      const time = el.alertTimeInput.value || "21:00";
      if (!title) { el.alertTitleInput.focus(); return; }
      const firstName = (state.config.userName || "there").split(" ")[0];
      const dateVal = (el.alertDateInput && el.alertDateInput.value) || localDate(selectedDate());
      if (dateVal < localDate() || (dateVal === localDate() && time < new Date().toTimeString().slice(0,5))) {
        feedback("Choose a time that has not passed");
        return;
      }
      state.config.customReminders.unshift({
        id: `rem_${Date.now()}`,
        title,
        message: `${firstName}, reminder for ${title}`,
        timeHhmm: time,
        dateIso: dateVal,
        triggered: false,
        done: false,
        snoozedUntilHhmm: ""
      });
      el.alertTitleInput.value = "";
      el.alertDrawer.classList.remove("open");
      syncAlertToggleIcon();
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
      if (isTauri) return;
      el.btnShelfFiles.click();
      Array.from(e.dataTransfer.files || []).forEach(f => {
        const ext = (f.name.split(".").pop() || "").toLowerCase();
        const kind = ["mp4", "mkv", "mov"].includes(ext) ? "video" : (ext === "png" ? "graphic" : "image");
        state.shelfFiles.unshift({ id: `f_${Date.now()}_${Math.random()}`, name: f.name, path: f.path || f.name, sizeKb: Math.max(1, Math.round(f.size / 1024)), kind });
      });
      renderShelf();
    });
    document.getElementById("btnClearShelf").addEventListener("click", async () => {
      if (state.shelfMode === "files") state.shelfFiles = [];
      else {
        ++clipEpoch;
        try { await invoke("clear_clipboard_history"); }
        catch { feedback("Could not clear clipboard history"); return; }
        ++clipEpoch;
        state.clipboardItems = [];
      }
      renderShelf();
    });

    // Batch File Converter controls (native Windows OpenFileDialog returns REAL full paths!)
    const openNativeConvPicker = async () => {
      if (isTauri) {
        if (state.dialogOpen) return;
        state.dialogOpen = true;
        try {
          const paths = await invoke("pick_input_files", { multi: true });
          if (Array.isArray(paths) && paths.length) {
            addConverterFiles(paths);
          }
        } catch (err) {
          el.convStatus.textContent = String(err);
        } finally {
          setTimeout(() => { state.dialogOpen = false; }, 350);
        }
      } else {
        el.convFileInput.click();
      }
    };
    el.convDropzone.addEventListener("click", (e) => {
      if (e.target.closest(".conv-chip-del")) return;
      openNativeConvPicker();
    });
    document.getElementById("btnPickConvFile").addEventListener("click", (e) => {
      e.stopPropagation();
      openNativeConvPicker();
    });
    el.convFileInput.addEventListener("change", () => addConverterFiles(el.convFileInput.files));
    el.convDropzone.addEventListener("drop", e => {
      e.preventDefault();
      if (!isTauri) addConverterFiles(e.dataTransfer.files);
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
    if (el.btnClearConv) {
      el.btnClearConv.addEventListener("click", (e) => {
        e.stopPropagation();
        clearConverterQueue();
      });
    }
    document.getElementById("btnRunConvert").addEventListener("click", async () => {
      const run = byId("btnRunConvert");
      if (run.disabled) return;
      const queue = state.convFiles.slice();
      if (!queue.length) { el.convStatus.textContent = "Add a file first"; return; }

      if(queue.some(f=>/\.pdf$/i.test(f.name)) && !["png","jpg","webp"].includes(state.convFormat)){
        el.convStatus.textContent="Choose JPG, PNG or WEBP";
        feedback("PDF page 1 · Choose an image format");return;
      }
      run.disabled = true;
      const controls = byId("tab-converter");
      controls.inert = true;
      try {
        let customOutPath = null;
        const planKey=JSON.stringify([state.convFormat,state.convQuality,el.convResize.value,el.convSaveTo.value]);
        const retry=state.retryDestination;
        if(retry && retry.key===planKey && retry.head===queue[0])customOutPath=retry.folder;
        if (el.convSaveTo.value === "ask" && !customOutPath) {
          const stem = (queue[0].name || "converted").replace(/\.[^.]+$/, "");
          const defName = `${stem}_converted.${state.convFormat}`;
          el.convStatus.textContent = "Choose save location...";
          state.dialogOpen = true;
          try {
            customOutPath = await invoke("pick_save_destination", {
              defaultName: defName,
              targetFormat: state.convFormat,
              isBatch: queue.length > 1
            });
          } catch (err) {feedback(String(err).slice(0,98))}
          setTimeout(() => { state.dialogOpen = false; }, 350);
          if (!customOutPath) {
            el.convStatus.textContent = "Save cancelled";
            return;
          }
        }

        island.startBatch(queue.length);
        for (const item of queue) {
          try {
            const result = await invoke("convert_file_item", {
              path:item.path, targetFormat:state.convFormat, quality:state.convQuality,
              resize:el.convResize.value,saveTo:el.convSaveTo.value,customOutPath
            });
            if (!result?.outputPath) throw Error("Missing output path");
            state.convFiles = state.convFiles.filter(f=>f!==item);
            renderConverterQueue();
            island.saved(item,result);
          } catch(err) {
            // Preserve a selected batch directory across a retry. On another
            // failure prompt for a fresh destination instead of trapping the user.
            state.retryDestination=!retry && queue.length>1 && customOutPath?
              {head:item,folder:customOutPath,key:planKey}:null;
            island.failed(item,String(err));
            return;
          }
        }
        el.convFileInput.value="";
        state.retryDestination=null;island.finished();
      } finally {
        controls.inert = false;
        run.disabled = false;
      }
    });

    // Settings Modal (v8.0 fix: add .open BEFORE syncHitbox so modalOpen=true immediately)
    document.getElementById("btnOpenSettings").addEventListener("click", async () => {
      if(state.shield)return;
      island.closeCard();
      if (el.welcomeBackdrop.classList.contains("open")) return;
      commandBar.close();
      el.settingsBackdrop.classList.add("open");
      pip.preview();
      el.shell.inert = true;
      byId("btnCloseSettings").focus({preventScroll:true});
      resizeWindow(740, 560);
      syncHitbox();
      requestAnimationFrame(syncHitbox);
      const mons = await invoke("list_monitors").catch(() => []);
      if (Array.isArray(mons) && mons.length) {
        el.selectMonitor.innerHTML = mons.map(m => `<option value="${m.index}" data-mid="${escapeHtml(m.id || '')}">${escapeHtml(m.name)}</option>`).join("");
        el.selectMonitor.value = String(mons.find(m=>m.id && m.id===state.config.monitorId)?.index ?? (state.config.monitorIndex || 0));
      }
    });
    const closeSettings = () => {
      el.settingsBackdrop.classList.remove("open");
      el.shell.inert = false;
      if (state.expanded) byId("btnOpenSettings").focus({preventScroll:true});
      resizeWindow(740, 340); syncHitbox();
    };
    document.getElementById("btnCloseSettings").addEventListener("click", closeSettings);
    el.settingsBackdrop.addEventListener("click", (e) => { if (e.target === el.settingsBackdrop) closeSettings(); });

    document.querySelectorAll(".nav-item").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelector(".settings-pane").scrollTop = 0;
        document.querySelectorAll(".nav-item").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        document.querySelectorAll(".settings-sec").forEach(s => s.classList.toggle("active", s.id === `sec-${btn.dataset.sec}`));
      });
    });

    document.querySelectorAll(".style-opt").forEach(card => {
      card.addEventListener("click", () => { state.config.notchStyle = card.dataset.style; applyConfigToUI(); persistConfig(); });
    });
    el.inputUserName.addEventListener("change", () => {
      state.config.userName = el.inputUserName.value.trim() || "User";
      persistConfig();
      updateTopHeader();
    });
    el.inputScale.addEventListener("input", () => {
      state.config.notchScale = Number(el.inputScale.value) / 100;
      applyConfigToUI();
    });
    el.inputScale.addEventListener("change", persistConfig);
    el.selectMonitor.addEventListener("change", async () => {
      state.config.monitorIndex = Number(el.selectMonitor.value) || 0;
      state.config.monitorId = el.selectMonitor.selectedOptions[0]?.dataset.mid || "";
      await persistConfig();
      resizeWindow(740, 560); syncHitbox();
    });
    document.getElementById("btnSyncIcs").addEventListener("click", async () => {
      state.config.calendarIcsUrl = el.inputIcsUrl.value.trim();
      await persistConfig();
      await syncIcsCalendar();
    });
    byId("pipMotion").onchange=()=>{
      state.config.pipMotion=byId("pipMotion").value;pip.sync();pip.preview();persistConfig();
    };
    for (const [id,key] of [["togglePip","pipEnabled"],["togglePipFollow","pipFollow"]]) {
      byId(id).addEventListener("change", e => {
        state.config[key] = e.target.checked;
        byId("togglePipFollow").disabled = !state.config.pipEnabled;
        byId("pipMotion").disabled=!state.config.pipEnabled;
        pip.sync();pip.preview();syncHitbox();
        persistConfig();
      });
    }
    document.getElementById("toggleGlass").addEventListener("change", (e) => { state.config.glassMaterial = e.target.checked; applyConfigToUI(); persistConfig(); });
    document.getElementById("toggleAlbumColors").addEventListener("change", (e) => { state.config.dynamicAlbumColors = e.target.checked; updateWashState(); persistConfig(); });
    document.getElementById("toggleLyrics").addEventListener("change", (e) => { state.config.showLyrics = e.target.checked; if(!e.target.checked)clearLyrics();loadLyrics(); persistConfig(); });
    document.getElementById("toggleAutoHide").addEventListener("change", (e) => { state.config.autoHideFullscreen = e.target.checked; persistConfig(); });
    document.getElementById("toggleInstantStartup").addEventListener("change", async (e) => {
      state.config.instantStartup = e.target.checked;
      try { await invoke("toggle_instant_startup", {enabled:e.target.checked}); }
      catch {
        e.target.checked = state.config.instantStartup = !e.target.checked;
        feedback("Could not change startup");
        return;
      }
      persistConfig();
    });


    // v6.0 Audio Output Switcher, Windows Notifications Access & Auto-Updater
    if (el.btnAudioOut) {
      el.btnAudioOut.addEventListener("click", (e) => {
        e.stopPropagation();
        if (mixerTab !== "outputs") el.audioOutMenu.classList.remove("open");
        mixerTab = "outputs";
        toggleAudioOutputMenu();
      });
      el.audioOutMenu.addEventListener("click", e => e.stopPropagation());
      document.addEventListener("click", () => {
        if (el.audioOutMenu) el.audioOutMenu.classList.remove("open");
      });
    }
    if (el.btnWinNotifAccess) {
      el.btnWinNotifAccess.addEventListener("click", () => {
        invoke("open_notification_settings").catch(() => {});
      });
    }
    if (el.btnCheckUpdates) {
      el.btnCheckUpdates.addEventListener("click", async () => {
        if(el.btnCheckUpdates.disabled)return;
        el.btnCheckUpdates.disabled=true;pendingUpdateUrl=null;
        el.btnInstallUpdate.style.display="none";
        byId("releaseNotes").hidden=true;
        el.updateStatusText.textContent = "Checking for updates…";
        try {
          const info = await invoke("check_for_updates", { repo: "" });
          if(!info)throw Error("Missing update information");
          if (info.updateAvailable && info.downloadUrl) {
            byId("releaseNotes").textContent=String(info.releaseNotes||"").slice(0,2400);
            byId("releaseNotes").hidden=!info.releaseNotes;
            pendingUpdateUrl = info.downloadUrl;
            el.updateStatusText.textContent = `New Update Available: v${info.latestVersion}`;
            el.btnInstallUpdate.style.display = "inline-flex";
          } else if(info.updateAvailable){
            el.updateStatusText.textContent="New version available · Installer not posted yet";
          } else {
            pendingUpdateUrl = null;
            el.btnInstallUpdate.style.display = "none";
            el.updateStatusText.textContent = `Up to date (v${info ? info.currentVersion : "5.0.3"})`;
          }
        } catch (err) {
          el.updateStatusText.textContent = "Could not check updates right now.";
        }finally{el.btnCheckUpdates.disabled=false}
      });
    }
    if (el.btnInstallUpdate) {
      el.btnInstallUpdate.addEventListener("click", async () => {
        if (!pendingUpdateUrl || el.btnInstallUpdate.disabled) return;
        el.btnInstallUpdate.disabled=el.btnCheckUpdates.disabled=true;
        el.updateStatusText.textContent = "Downloading update installer...";
        try {
          const msg = await invoke("install_update", { downloadUrl: pendingUpdateUrl });
          el.updateStatusText.textContent = msg || "Installer launched.";
        } catch (err) {
          el.updateStatusText.textContent = String(err);
        }finally{el.btnInstallUpdate.disabled=el.btnCheckUpdates.disabled=false}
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
        state.config.scratchpad = val;
        if (el.notesStatus) el.notesStatus.textContent = "Saving...";
        clearTimeout(notesSaveTimer);
        notesSaveTimer = setTimeout(async () => {
          const saved = await persistConfig();
          if (el.notesStatus && state.config.scratchpad === val) {
            el.notesStatus.textContent = saved ? "Saved · " + val.length + " chars" : "Save failed";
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
        clearTimeout(notesSaveTimer);
        evaluateInlineMath("");
        if (el.scratchpadInput) el.scratchpadInput.value = "";
        state.config.scratchpad = "";
        persistConfig();
        if (el.notesStatus) el.notesStatus.textContent = "Cleared";
      });
    }

    const start = byId("btnWelcomeFinish");
    el.welcomeNameInput.addEventListener("keydown", e => {
      if (e.key === "Enter" && !e.isComposing) start.click();
    });
    start.onclick = async () => {
      const name = el.welcomeNameInput.value.trim();
      if (!name) {
        byId("welcomeHint").textContent = "Enter your name to continue";
        el.welcomeNameInput.focus();
        return;
      }
      start.disabled = true;
      state.config.userName = name;
      state.config.onboarded = true;
      const saved = await persistConfig();
      start.disabled = false;
      if (!saved) {
        state.config.onboarded = false;
        byId("welcomeHint").textContent = "Could not save. Try again.";
        return;
      }
      el.welcomeBackdrop.classList.remove("open");
      pip.sync();
      el.inputUserName.value = name;
      el.shell.inert = false;
      island.ready();
      resizeWindow(740, 340);
      syncHitbox();
      setExpanded(true);
      pollMediaAndAudio();
    };

    document.addEventListener("keydown", e => {
      if (state.shield || e.isComposing || el.welcomeBackdrop.classList.contains("open")) return;
      if (e.ctrlKey && !e.altKey && e.key.toLowerCase()==="k") {
        e.preventDefault();if (!e.repeat) commandBar.toggle();return;
      }
      if(commandBar.isOpen()){
        if(e.key==="Escape"){e.preventDefault();commandBar.close(true)}
        return;
      }
      if (e.target.matches('[role="button"]') && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        e.target.click();
        return;
      }
      if (e.key === "Escape") {
        if (state.peek) setExpanded(false);
        else if (el.settingsBackdrop.classList.contains("open")) closeSettings();
        else if (el.audioOutMenu.classList.contains("open")) el.audioOutMenu.classList.remove("open");
        else if (el.qrShareOverlay.style.display === "flex") el.btnCloseQr.click();
        else if (island.busy()) island.closeCard();
        else if (state.activeTab === "today" && activeNotifId) hideNotifDetail();
        else if (state.activeTab === "today" && el.alertDrawer.classList.contains("open")) byId("btnToggleAlertDrawer").click();
        else if (state.expanded && !state.dialogOpen && !state.isDraggingFile) {
          state.pinned = false;
          el.btnPinNotch.classList.remove("pinned");
          el.btnPinNotch.setAttribute("aria-pressed","false");
          setExpanded(false);
        }
        return;
      }
      if (!state.expanded || el.settingsBackdrop.classList.contains("open")) return;
      if (e.target.matches("input,textarea,select")) return;
      if (e.ctrlKey && /^[1-8]$/.test(e.key)) { e.preventDefault(); switchTab(TAB_ORDER[Number(e.key)-1]); }
      if (e.target.matches("[data-tab]") && ["ArrowRight","ArrowLeft"].includes(e.key)) {
        e.preventDefault();
        byId(e.key === "ArrowRight" ? "btnNavNext" : "btnNavPrev").click();
        document.querySelector(".dock-icon-btn.active").focus();
      }
    });
    document.querySelectorAll("button[title]").forEach(b => {
      if (!b.textContent.trim()) b.setAttribute("aria-label", b.title);
    });
  }

  function loadWallpaper() {
    state.wallpaperRequested = true;
    invoke("get_wallpaper_backdrop_full").then(res => {
      const dataUrl = typeof res === "string" ? res : res?.dataUrl;
      if (dataUrl && el.wallpaperBlur) {
        el.wallpaperBlur.style.backgroundImage = `url("${dataUrl}")`;
        el.wallpaperBlur.classList.add("loaded");
      }
      if (res?.accentHex) {
        document.documentElement.style.setProperty("--wallpaper-accent", res.accentHex);
      }
    }).catch(() => { state.wallpaperRequested = false; });
  }

  function bootstrap() {
    // Start the profile request while the compact UI is being prepared.
    const startupProfile=invoke("get_config");
    updateSurfaceShape();
    if (typeof ResizeObserver !== "undefined" && el.shell) {
      new ResizeObserver(() => updateSurfaceShape()).observe(el.shell);
      window.addEventListener("resize", syncHitbox);
    }
    renderNotifications();
    renderShelf();
    renderPomodoro();
    updateTopHeader();
    updateAudioButtons();
    bindEvents();
    tickClockAndRoutines();

    el.shell.inert = true;
    async function hydrate() {
      try {
        const cfg = await startupProfile;
        if (!cfg) throw Error("Config unavailable");
        state.config = cfg.onboarded ? {...structuredClone(DEFAULT_CONFIG), ...cfg} :
          {...structuredClone(DEFAULT_CONFIG), instantStartup: cfg.instantStartup ?? true};
        hydrated = true;
        restoreLyrics();
        applyConfigToUI();
        window.VeylV5?.onHydrated?.();
        window.VeylV5Plus?.onHydrated?.();
        evaluateInlineMath(state.config.scratchpad);
        renderWeekCalendar();
        updateTopHeader();
        switchTab("music");
        resizeWindow(740, 340);
        if (!state.config.onboarded) {
          el.welcomeNameInput.value = "";
          el.welcomeBackdrop.classList.add("open");
          syncHitbox();
          requestAnimationFrame(() => el.welcomeNameInput.focus());
          return;
        }
        el.shell.inert = false;
        island.ready();
        tickClockAndRoutines();
        if (state.config.calendarIcsUrl) syncIcsCalendar();
        pollMediaAndAudio();
        pollBluetoothBatteries();
      } catch (err) {
        if (hydrated) { console.error(err); return; }
        el.welcomeBackdrop.classList.add("open");
        byId("welcomeHint").textContent = "Could not load profile";
        byId("btnWelcomeFinish").textContent = "Retry";
        byId("btnWelcomeFinish").onclick = () => location.reload();
        syncHitbox();
      }
    }
    hydrate();
    setInterval(tickClockAndRoutines, 10000);
    setInterval(pollMediaAndAudio, 1200);
    setInterval(tickMediaProgress, 250);
    setInterval(pollClipboard, 2500);

    setInterval(pollWindowsNotifications, 5000);
    setInterval(pollBluetoothBatteries, 30000);

    // 3. Tauri Native Events (Tray Settings + Explorer Drag-to-Top Auto-Expand)
    if (isTauri && window.__TAURI__.event) {
      window.__TAURI__.event.listen("hotkey-commands",()=>commandBar.toggle());
      window.__TAURI__.event.listen("hotkey-toggle-notch", () => {
        if(!state.shield && !state.dialogOpen && !state.isDraggingFile) { setExpanded(!state.expanded);if(state.expanded)byId("cmdOpen").focus({preventScroll:true}); }
      });
      window.__TAURI__.event.listen("hotkey-mic-muted", (ev) => {
        state.micMuted = Boolean(ev.payload);
        updateAudioButtons();
        showToast(state.micMuted ? SVG.micOff : SVG.micOn, state.micMuted ? "Microphone Muted" : "Microphone Live", "Shortcut: Alt + M", "now", 1900, state.micMuted ? ["#ff453a", "#450a0a"] : ["#30d158", "#052e16"]);
      });
      window.__TAURI__.event.listen("open-settings", () => {
        if (state.config.onboarded) byId("btnOpenSettings").click();
      });
      window.__TAURI__.event.listen("window-focus-lost", () => {
        commandBar.close();
        if (el.settingsBackdrop.classList.contains("open") && !state.dialogOpen) {
          byId("btnCloseSettings").click();
        }
        const isDropTab = state.activeTab === "files" || state.activeTab === "converter";
        const qrOpen = el.qrShareOverlay && el.qrShareOverlay.style.display === "flex";
        if (state.expanded && !island.locked() && !isDropTab && !state.pinned && !state.dialogOpen && !state.isDraggingFile && !qrOpen && !el.settingsBackdrop.classList.contains("open") && !el.welcomeBackdrop.classList.contains("open")) {
          clearTimeout(state.focusTimer);
          state.focusTimer = setTimeout(() => {
            if (!island.locked() && !state.isDraggingFile && !state.dialogOpen && !state.pinned && !state.scrubbing &&
                !["files","converter"].includes(state.activeTab) && !el.settingsBackdrop.classList.contains("open") &&
                !el.welcomeBackdrop.classList.contains("open") && el.qrShareOverlay.style.display !== "flex") {
              setExpanded(false);
            }
          }, 180);
        }
      });
      window.__TAURI__.event.listen("hotkey-quick-mute-pause", (ev) => {
        state.speakerMuted = Boolean(ev.payload);
        updateAudioButtons();
        if (el.btnQuickMutePause) el.btnQuickMutePause.classList.toggle("muted-active", state.speakerMuted);
        showToast(state.speakerMuted ? SVG.volOff : SVG.volOn, state.speakerMuted ? "Muted & Paused" : "Audio Unmuted", "Shortcut: Alt + B", "now", 1900, state.speakerMuted ? ["#ff453a", "#450a0a"] : ["#30d158", "#052e16"], true);
      });
      window.__TAURI__.event.listen("tray-toggle-dnd", () => {
        state.config.dndEnabled = !Boolean(state.config.dndEnabled);
        syncDndUi();
        persistConfig();
        showToast(SVG.bell, state.config.dndEnabled ? "DND Queue ON" : "DND Queue OFF", state.config.dndEnabled ? "Popups silenced into Inbox" : "Live popups resumed", "now", 2200, ["#6d28d9", "#1e1b4b"], true);
      });
      window.__TAURI__.event.listen("tray-toggle-keep-awake", async () => {
        state.keepAwake = await invoke("toggle_keep_awake", { enabled: !state.keepAwake }).catch(() => { feedback("Could not change this setting"); return state.keepAwake; });
        if (el.btnKeepAwake) el.btnKeepAwake.classList.toggle("active", state.keepAwake);
        showToast(SVG.timer, state.keepAwake ? "Keep Awake ON" : "Keep Awake OFF", state.keepAwake ? "Screen & PC will stay awake" : "Normal sleep restored", "now", 2200, ["#d97706", "#451a03"], true);
      });
      window.__TAURI__.event.listen("game-mode", (ev) => {
        state.inGame = Boolean(ev.payload);
        if (state.inGame)commandBar.close();
        syncBeatTimer();
        syncDndUi();
      });
      window.__TAURI__.event.listen("download-progress", (ev) => {
        const dl = ev.payload;
        island.download(dl);
        if (!el.downloadHairline) return;
        if (dl && dl.fileName) {
          el.downloadHairline.classList.add("active");
          el.downloadHairline.title = `Downloading ${dl.fileName} (${dl.sizeMb} MB)`;
        } else {
          el.downloadHairline.classList.remove("active");
        }
      });
      window.__TAURI__.event.listen("usb-drive-added", (ev) => {
        const d = ev.payload;
        if (!d || !el.usbPillBar) return;
        el.usbPillBar.innerHTML = `
          <span><strong>${escapeHtml(d.letter)}</strong> USB · ${escapeHtml(d.freeGb)} free / ${escapeHtml(d.totalGb)}</span>
          <div style="display:flex;gap:6px;">
            <button id="btnUsbOpen" class="notes-mini-btn">Open</button>
            <button id="btnUsbEject" class="notes-mini-btn danger">Eject</button>
          </div>`;
        el.usbPillBar.style.display = "flex";
        document.getElementById("btnUsbOpen").onclick = () => invoke("open_folder_path", { path: d.path }).catch(() => {});
        document.getElementById("btnUsbEject").onclick = async () => {
          await invoke("eject_usb_drive", { letter: d.letter }).catch(() => {});
          el.usbPillBar.style.display = "none";
        };
        setTimeout(() => { if (el.usbPillBar) el.usbPillBar.style.display = "none"; }, 12000);
        showToast(SVG.folder, `USB ${d.letter} Connected`, `${d.freeGb} free of ${d.totalGb}`, "now", 3600, ["#0a84ff", "#0f172a"]);
      });
      window.__TAURI__.event.listen("usb-drive-removed", () => {
        if (el.usbPillBar) el.usbPillBar.style.display = "none";
      });
      // Register first so a power transition cannot be lost during startup.
      Promise.resolve(window.__TAURI__.event.listen("device-status", ev => applyDeviceStatus(ev.payload)))
        .then(() => invoke("get_device_status"))
        .then(first => { if (!deviceStatus) applyDeviceStatus(first); })
        .catch(err => console.warn("Device status unavailable", err));
      window.__TAURI__.event.listen("native-file-enter", () => {
        commandBar.close();
        if (state.shield || island.busy() || state.dialogOpen || state.qrActiveUrl)return;
        state.isDraggingFile = true;
        pip.sync();
        setExpanded(true);
        if (state.activeTab !== "converter") switchTab("files");
      });
      window.__TAURI__.event.listen("native-file-leave", () => {
        state.isDraggingFile = false;
        pip.sync();
      });
      window.__TAURI__.event.listen("native-file-drop", (ev) => {
        if(state.shield || island.busy() || state.dialogOpen || state.qrActiveUrl){state.isDraggingFile=false;return}
        state.isDraggingFile = false;
        pip.sync();
        const paths = Array.isArray(ev.payload) ? ev.payload : [];
        if (!paths.length) return;
        pip.react("carry",750);
        if (state.activeTab === "converter") {
          addConverterFiles(paths);
        } else {
          paths.forEach(p => {
            const name = String(p).split(/[\\/]/).pop() || p;
            const ext = (name.split(".").pop() || "").toLowerCase();
            const kind = ["mp4", "mkv", "mov"].includes(ext) ? "video" : (ext === "png" ? "graphic" : "image");
            if (!state.shelfFiles.some(f => f.path === p)) {
              state.shelfFiles.unshift({ id: `f_${Date.now()}_${Math.random()}`, name, path: p, sizeKb: null, kind });
            }
          });
          el.btnShelfFiles.click();
          switchTab("files");
        }
      });
    }
  }

  window.__VEYL_CORE__ = {
    state, el, pip, SVG, invoke, isTauri, byId, escapeHtml, formatSec,
    feedback, showToast, persistConfig, applyConfigToUI, updateTopHeader,
    renderWeekCalendar, renderNotifications, pushNotification, renderShelf,
    setExpanded, switchTab, syncHitbox, resizeWindow, loadWallpaper, localDate,
    shareQr: (p) => island?.share(p),
    getDeviceStatus: () => deviceStatus
  };
  bootstrap();
  if (typeof window.initVeylV5 === "function") {
    try { window.initVeylV5(window.__VEYL_CORE__); } catch (e) { console.error("V5 init error:", e); }
  }
  if (typeof window.initVeylV5Plus === "function") {
    try { window.initVeylV5Plus(window.__VEYL_CORE__); } catch (e) { console.error("V5+ init error:", e); }
  }

  // v9.0 Notification Detail Actions, Shelf Switcher, Water Reminder & Safe Game Boost
  if (el.btnNotifBack) el.btnNotifBack.addEventListener("click", hideNotifDetail);
  if (el.btnNotifDismiss) {
    el.btnNotifDismiss.addEventListener("click", () => {
      if (activeNotifId) {
        state.notifications = state.notifications.filter(n => n.id !== activeNotifId);
      }
      hideNotifDetail();
      renderNotifications();
    });
  }
  if (el.btnNotifClearAll) {
    el.btnNotifClearAll.addEventListener("click", () => {
      state.notifications = [];
      hideNotifDetail();
      renderNotifications();
    });
  }
  if (el.btnShelfFiles && el.btnShelfClip) {
    el.btnShelfFiles.addEventListener("click", () => {
      state.shelfMode = "files";
      el.btnShelfFiles.classList.add("active");
      el.btnShelfClip.classList.remove("active");
      renderShelf();
    });
    el.btnShelfClip.addEventListener("click", async () => {
      state.shelfMode = "clipboard";
      el.btnShelfClip.classList.add("active");
      el.btnShelfFiles.classList.remove("active");
      await pollClipboard();
      renderShelf();
    });
  }
  if (el.toggleWaterReminder) {
    el.toggleWaterReminder.addEventListener("change", () => {
      state.config.waterReminderEnabled = el.toggleWaterReminder.checked;
      persistConfig();
      if (state.config.waterReminderEnabled) {
        showToast(SVG.bell, "Water Reminder ON", "We'll remind you every 20 mins of active screen time", "20m", 4500, ["#0284c7", "#0c4a6e"]);
      }
    });
  }
  if (el.toggleGameBoost) {
    el.toggleGameBoost.addEventListener("change", () => {
      state.config.gameBoostEnabled = el.toggleGameBoost.checked;
      persistConfig();
    });
  }
  if (el.inputBoostWhitelist) {
    el.inputBoostWhitelist.addEventListener("change", () => {
      state.config.boostWhitelist = el.inputBoostWhitelist.value
        .split(",")
        .map(s => s.trim())
        .filter(Boolean);
      persistConfig();
    });
  }
  if (el.btnBoostNow) {
    el.btnBoostNow.addEventListener("click", async () => {
      const wl = (state.config && state.config.boostWhitelist) || ["chrome.exe", "discord.exe", "spotify.exe", "obs64.exe", "veyl.exe"];
      try {
        const msg = await invoke("trigger_game_boost", { whitelist: wl });
        showToast(SVG.bolt || SVG.bell, "Game Boost Active", msg, "now", 4500, ["#065f46", "#064e3b"]);
      } catch {}
    });
  }

  // Active-screen 20-minute Water Reminder loop (checks every 30s, pauses when idle > 10m)
  let activeWaterSeconds = 0;
  setInterval(async () => {
    if (!state.config || !state.config.waterReminderEnabled) {
      activeWaterSeconds = 0;
      return;
    }
    try {
      const idleSec = await invoke("get_user_idle_seconds");
      if (idleSec >= 600) {
        activeWaterSeconds = 0;
        return;
      }
      activeWaterSeconds += 30;
      if (activeWaterSeconds >= 1200) {
        activeWaterSeconds = 0;
        const firstName = (state.config.userName || "there").split(" ")[0];
        showToast(SVG.bell, "Time to Drink Water", `${firstName}, grab a glass of water & stay hydrated.`, "20m", 7500, ["#0284c7", "#0c4a6e"]);
        pushNotification("Hydration", "#38bdf8", SVG.bell, "20-min Water Reminder: Drink a glass of water.");
      }
    } catch {}
  }, 30000);

  // v5.0.3 Interactive Controls (Keep Awake, Quick Mute/Pause, App Mixer, DND, QR Share, Inline Math)
  if (el.btnKeepAwake) {
    el.btnKeepAwake.addEventListener("click", async () => {
      state.keepAwake = await invoke("toggle_keep_awake", { enabled: !state.keepAwake }).catch(() => { feedback("Could not change this setting"); return state.keepAwake; });
      el.btnKeepAwake.classList.toggle("active", state.keepAwake);
    });
  }
  if (el.btnQuickMutePause) {
    el.btnQuickMutePause.addEventListener("click", async () => {
      const muted = await invoke("quick_mute_pause").catch(() => { feedback("Could not change this setting"); return state.speakerMuted; });
      state.speakerMuted = Boolean(muted);
      updateAudioButtons();
      el.btnQuickMutePause.classList.toggle("muted-active", state.speakerMuted);
    });
  }
  if (el.btnAppMixer) {
    el.btnAppMixer.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!el.audioOutMenu) return;
      if (mixerTab === "mixer" && el.audioOutMenu.classList.contains("open")) {
        el.audioOutMenu.classList.remove("open");
        return;
      }
      mixerTab = "mixer";
      el.audioOutMenu.classList.add("open");
      renderAudioPopover();
    });
  }
  if (el.btnDndToggle) {
    el.btnDndToggle.addEventListener("click", () => {
      state.config.dndEnabled = !Boolean(state.config.dndEnabled);
      syncDndUi();
      persistConfig();
    });
  }
  if (el.btnCloseQr) {
    el.btnCloseQr.addEventListener("click", async () => {
      await island.stop();
    });
  }
  if (el.btnCopyQrUrl) {
    el.btnCopyQrUrl.addEventListener("click", async () => {
      if (!state.qrActiveUrl) return;
      try {await invoke("copy_to_clipboard",{text:state.qrActiveUrl})} catch { feedback("Could not copy link");return; }
      const prev = el.btnCopyQrUrl.textContent;
      el.btnCopyQrUrl.textContent = "Copied!";
      setTimeout(() => { el.btnCopyQrUrl.textContent = prev; }, 1400);
    });
  }

  function calculate(expr) {
    if(!expr || !/^[0-9+\-*/().%\s]+$/.test(expr))return null;
    try {
      // Arithmetic only, compatible with the WebView content security policy.
      if (expr.length > 256) throw Error();
      const tokens = expr.match(/(?:\d+\.?\d*|\.\d+)|[^\s]/g) || [];
      let at = 0;
      const atom = () => {
        const t = tokens[at++];
        if (t === "-" || t === "+") return (t === "-" ? -1 : 1) * atom();
        if (t !== "(") return Number(t);
        const n = sum();
        if (tokens[at++] !== ")") throw Error();
        return n;
      };
      const product = () => {
        let n = atom();
        while (["*","/","%"].includes(tokens[at])) {
          const op = tokens[at++], b = atom();
          n = op === "*" ? n*b : op === "/" ? n/b : n%b;
        }
        return n;
      };
      const sum = () => {
        let n = product();
        while (["+","-"].includes(tokens[at])) n += (tokens[at++] === "+" ? 1 : -1) * product();
        return n;
      };
      const val = sum();
      if (at !== tokens.length) throw Error();
      if (typeof val === "number" && Number.isFinite(val)) {
        const pretty = Number.isInteger(val) ? String(val) : String(Math.round(val * 10000) / 10000);
        return pretty;
      }
    } catch {}
    return null;
  }

  function evaluateInlineMath(rawText) {
    if (!el.mathPreviewPill) return;
    const lines = String(rawText || "").split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const last = lines.length ? lines[lines.length - 1] : "";
    let expr = "";
    if (last.startsWith("=")) expr = last.slice(1).trim();
    else if (last.endsWith("=")) expr = last.slice(0, -1).trim();
    if (!expr || !/^[0-9+\-*/().%\s]+$/.test(expr)) {
      el.mathPreviewPill.style.display = "none";
      return;
    }
    try {
      const pretty = calculate(expr);
      if(pretty!==null){
        el.mathPreviewPill.textContent = `= ${pretty} · Copy`;
        el.mathPreviewPill.dataset.val = pretty;
        el.mathPreviewPill.style.display = "inline-block";
        return;
      }
    } catch {}
    el.mathPreviewPill.style.display = "none";
  }

  if (el.scratchpadInput) {
    el.scratchpadInput.addEventListener("input", () => evaluateInlineMath(el.scratchpadInput.value));
  }
  if (el.mathPreviewPill) {
    el.mathPreviewPill.addEventListener("click", async () => {
      const val = el.mathPreviewPill.dataset.val;
      if (!val) return;
      await invoke("copy_to_clipboard", { text: val }).catch(() => {});
      el.mathPreviewPill.textContent = `Copied ${val}`;
      setTimeout(() => evaluateInlineMath(el.scratchpadInput ? el.scratchpadInput.value : ""), 1200);
    });
  }


  // v5.0.3 Polish: Pin Notch, Inbox Clear, Shelf +Add, and 1-Click Phone QR
  if (el.btnPinNotch) {
    el.btnPinNotch.addEventListener("click", () => {
      state.pinned = !state.pinned;
      el.btnPinNotch.classList.toggle("pinned", state.pinned);
      el.btnPinNotch.setAttribute("aria-pressed",String(state.pinned));
      showToast(SVG.bell, state.pinned ? "Notch Pinned Open" : "Auto-Collapse Resumed", state.pinned ? "Stays open for dragging files" : "Collapses when you move away", "now", 1800, ["#0a84ff", "#0f172a"], true);
    });
  }
  if (el.btnInboxClear) {
    el.btnInboxClear.addEventListener("click", () => {
      state.notifications = [];
      hideNotifDetail();
      renderNotifications();
    });
  }
  if (el.btnAddShelfFile) {
    el.btnAddShelfFile.addEventListener("click", async () => {
      state.dialogOpen = true;
      try {
        const paths = await invoke("pick_input_files", { multi: true });
        if (Array.isArray(paths) && paths.length) {
          paths.forEach(p => {
            const name = String(p).split(/[\\/]/).pop() || p;
            const ext = (name.split(".").pop() || "").toLowerCase();
            const kind = ["mp4", "mkv", "mov"].includes(ext) ? "video" : (ext === "png" ? "graphic" : "image");
            if (!state.shelfFiles.some(x => x.path === p)) {
              state.shelfFiles.unshift({ id: `f_${Date.now()}_${Math.random()}`, name, path: p, sizeKb: null, kind });
            }
          });
          state.shelfMode = "files";
          if (el.btnShelfFiles) el.btnShelfFiles.classList.add("active");
          if (el.btnShelfClip) el.btnShelfClip.classList.remove("active");
          renderShelf();
        }
      } catch {}
      setTimeout(() => { state.dialogOpen = false; }, 350);
    });
  }
  if (el.btnQuickPhoneQr) {
    el.btnQuickPhoneQr.addEventListener("click", async () => {
      state.dialogOpen = true;
      try {
        const paths = await invoke("pick_input_files", { multi: false });
        if (Array.isArray(paths) && paths.length) {
          await island.share(paths[0]);
        }
      } catch (err) {
        showToast(SVG.bell, "Phone QR Error", String(err), "now", 3000, ["#ff453a", "#450a0a"], true);
      }
      setTimeout(() => { state.dialogOpen = false; }, 350);
    });
  }

})();
