"use strict";
/* ==========================================================================
   VEYL 5.0 Coordinator — Desktop tools and workflows.
   ========================================================================== */

(function () {
  const GRADIENTS = [
    { id: "midnight", name: "Midnight", a: "#07090f", b: "#132245" },
    { id: "arctic", name: "Arctic", a: "#1b365d", b: "#6c8ebf" },
    { id: "aurora", name: "Aurora", a: "#064e3b", b: "#0891b2" },
    { id: "ocean", name: "Ocean", a: "#0c2d57", b: "#0284c7" },
    { id: "amethyst", name: "Amethyst", a: "#2e1065", b: "#7c3aed" },
    { id: "carbon", name: "Carbon", a: "#1c1f26", b: "#07080a" },
    { id: "titanium", name: "Titanium", a: "#475569", b: "#1e293b" },
    { id: "sunset", name: "Sunset", a: "#9a3412", b: "#f43f5e" },
    { id: "sakura", name: "Sakura", a: "#831843", b: "#f9a8d4" },
    { id: "nebula", name: "Nebula", a: "#1e1b4b", b: "#9333ea" },
    { id: "glacier", name: "Glacier", a: "#334155", b: "#93c5fd" },
    { id: "forest", name: "Forest", a: "#052e16", b: "#10b981" },
    { id: "ember", name: "Ember", a: "#7f1d1d", b: "#d97706" },
    { id: "champagne", name: "Champagne", a: "#78350f", b: "#eab308" },
    { id: "cyber", name: "Cyber", a: "#1d4ed8", b: "#9333ea" },
    { id: "moonlight", name: "Moonlight", a: "#1e293b", b: "#94a3b8" },
    { id: "polar", name: "Polar", a: "#0e7490", b: "#bae6fd" },
    { id: "eclipse", name: "Eclipse", a: "#09090b", b: "#4c1d95" },
    { id: "lava", name: "Lava", a: "#450a0a", b: "#dc2626" },
    { id: "crystal", name: "Crystal", a: "#1f2937", b: "#cbd5e1" }
  ];

  const SITE_SHORTCUTS = {
    youtube: "https://www.youtube.com",
    yt: "https://www.youtube.com",
    chatgpt: "https://chatgpt.com",
    gpt: "https://chatgpt.com",
    gemini: "https://gemini.google.com",
    discord: "https://discord.com/app",
    whatsapp: "https://web.whatsapp.com",
    instagram: "https://www.instagram.com",
    insta: "https://www.instagram.com",
    gmail: "https://mail.google.com",
    github: "https://github.com",
    netflix: "https://www.netflix.com",
    spotify: "https://open.spotify.com",
    google: "https://www.google.com",
    reddit: "https://www.reddit.com",
    x: "https://x.com",
    twitter: "https://x.com"
  };

  function formatINR(n) {
    const num = Math.round(Number(n) || 0);
    return "₹" + num.toLocaleString("en-IN");
  }

  window.initVeylV5 = function initVeylV5(core) {
    const {
      state, el, pip, invoke, isTauri, byId, escapeHtml,
      feedback, persistConfig, renderWeekCalendar,
      renderNotifications, setExpanded, syncHitbox, resizeWindow,
      loadWallpaper, localDate, shareQr
    } = core;

    let glancePinned = false;
    let glanceTextForCopy = "";
    let lastClearedNotifs = [];
    let undoTimer = null;

    function applyAppearanceV5() {
      const cfg = state.config || {};
      const mode = cfg.appearanceMode || (cfg.glassMaterial ? "liquid" : "oled");
      const preset = GRADIENTS.find(g => g.id === cfg.gradientPreset) || GRADIENTS[0];
      const colA = cfg.gradientPreset === "custom" && cfg.customGradientA ? cfg.customGradientA : preset.a;
      const colB = cfg.gradientPreset === "custom" && cfg.customGradientB ? cfg.customGradientB : preset.b;
      const alpha = Math.max(0, Math.min(1, Number(cfg.gradientIntensity ?? 0.55)));
      const blurPx = Math.max(10, Math.min(48, Number(cfg.glassBlur ?? 28)));

      const dev = core.getDeviceStatus?.();
      const lowPower = dev && dev.profile === "Lite";
      const effectiveMode = lowPower && mode === "liquid" ? "frosted" : mode;

      el.shell.classList.toggle("mode-oled", effectiveMode === "oled");
      el.shell.classList.toggle("mode-frosted", effectiveMode === "frosted");
      el.shell.classList.toggle("mode-liquid", effectiveMode === "liquid");
      el.shell.classList.toggle("glass", effectiveMode !== "oled");
      el.shell.classList.toggle("wallpaper-adaptive", Boolean(cfg.wallpaperAdaptive));
      el.shell.classList.toggle("has-gradient", cfg.gradientPreset && cfg.gradientPreset !== "midnight");

      document.documentElement.style.setProperty("--v5-grad-a", colA);
      document.documentElement.style.setProperty("--v5-grad-b", colB);
      document.documentElement.style.setProperty("--v5-grad-alpha", String(alpha));
      document.documentElement.style.setProperty("--v5-blur", blurPx + "px");

      if (effectiveMode !== "oled" && !state.wallpaperRequested) loadWallpaper();

      document.querySelectorAll(".app-mode-card").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.mode === mode);
      });
      document.querySelectorAll(".grad-swatch").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.grad === (cfg.gradientPreset || "midnight"));
      });
      if (byId("gradIntensity")) byId("gradIntensity").value = String(Math.round(alpha * 100));
      if (byId("glassBlurSlider")) byId("glassBlurSlider").value = String(blurPx);
      if (byId("glassBlurLabel")) byId("glassBlurLabel").textContent = blurPx + "px";
      if (byId("toggleWallpaperAdaptive")) byId("toggleWallpaperAdaptive").checked = Boolean(cfg.wallpaperAdaptive);
      if (byId("gradCustomA") && cfg.customGradientA) byId("gradCustomA").value = cfg.customGradientA;
      if (byId("gradCustomB") && cfg.customGradientB) byId("gradCustomB").value = cfg.customGradientB;
    }

    el.shell.addEventListener("pointermove", e => {
      if (!el.shell.classList.contains("mode-liquid")) return;
      const r = el.shell.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const gx = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
      const gy = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100));
      el.shell.style.setProperty("--gx", gx.toFixed(1) + "%");
      el.shell.style.setProperty("--gy", gy.toFixed(1) + "%");
    }, { passive: true });

    function buildGradientStudio() {
      const grid = byId("gradientStudioGrid");
      if (!grid) return;
      grid.innerHTML = GRADIENTS.map(g => `
        <button type="button" class="grad-swatch" data-grad="${g.id}" style="background:linear-gradient(135deg,${g.a},${g.b});" title="${g.name}">
          <span>${g.name}</span>
        </button>`).join("");
      grid.querySelectorAll(".grad-swatch").forEach(btn => {
        btn.onclick = () => {
          state.config.gradientPreset = btn.dataset.grad;
          applyAppearanceV5();
          persistConfig();
        };
      });

      byId("appearanceCards")?.querySelectorAll(".app-mode-card").forEach(btn => {
        btn.onclick = () => {
          state.config.appearanceMode = btn.dataset.mode;
          state.config.glassMaterial = btn.dataset.mode !== "oled";
          applyAppearanceV5();
          persistConfig();
        };
      });

      const onCustomGrad = () => {
        state.config.gradientPreset = "custom";
        state.config.customGradientA = byId("gradCustomA").value;
        state.config.customGradientB = byId("gradCustomB").value;
        applyAppearanceV5();
        persistConfig();
      };
      byId("gradCustomA")?.addEventListener("input", onCustomGrad);
      byId("gradCustomB")?.addEventListener("input", onCustomGrad);
      byId("gradIntensity")?.addEventListener("input", e => {
        state.config.gradientIntensity = Number(e.target.value) / 100;
        applyAppearanceV5();
      });
      byId("gradIntensity")?.addEventListener("change", persistConfig);
      byId("glassBlurSlider")?.addEventListener("input", e => {
        state.config.glassBlur = Number(e.target.value);
        applyAppearanceV5();
      });
      byId("glassBlurSlider")?.addEventListener("change", persistConfig);
      byId("toggleWallpaperAdaptive")?.addEventListener("change", e => {
        state.config.wallpaperAdaptive = e.target.checked;
        if (e.target.checked) loadWallpaper();
        applyAppearanceV5();
        persistConfig();
      });
    }

    function enhanceCalendar() {
      const strip = el.weekStrip;
      if (!strip) return;

      const styleStrip = () => {
        const btns = Array.from(strip.querySelectorAll(".day-btn"));
        const activeIdx = btns.findIndex(b => b.classList.contains("active"));
        const today = new Date();
        const remDates = new Set((state.config.customReminders || []).filter(r => !r.done).map(r => r.dateIso));
        btns.forEach((b, idx) => {
          b.classList.toggle("near", Math.abs(idx - activeIdx) === 1);
          const off = Number(b.dataset.offset);
          const d = new Date(today);
          d.setDate(today.getDate() + off);
          const iso = localDate(d);
          if (remDates.has(iso) && !b.querySelector(".day-dot-ind")) {
            const dot = document.createElement("span");
            dot.className = "day-dot-ind";
            b.appendChild(dot);
          }
        });
      };

      const mo = new MutationObserver(styleStrip);
      mo.observe(strip, { childList: true });
      styleStrip();

      strip.addEventListener("wheel", e => {
        e.preventDefault();
        state.selectedDayOffset += e.deltaY > 0 ? 1 : -1;
        renderWeekCalendar();
      }, { passive: false });

      let dragStartX = null;
      strip.addEventListener("pointerdown", e => { dragStartX = e.clientX; });
      strip.addEventListener("pointermove", e => {
        if (dragStartX === null) return;
        const dx = e.clientX - dragStartX;
        if (Math.abs(dx) >= 26) {
          state.selectedDayOffset += dx < 0 ? 1 : -1;
          dragStartX = e.clientX;
          renderWeekCalendar();
        }
      });
      for (const ev of ["pointerup", "pointercancel"]) {
        window.addEventListener(ev, () => { dragStartX = null; });
      }

      byId("btnCalPrev")?.addEventListener("click", () => { state.selectedDayOffset -= 1; renderWeekCalendar(); });
      byId("btnCalNext")?.addEventListener("click", () => { state.selectedDayOffset += 1; renderWeekCalendar(); });
      byId("btnCalToday")?.addEventListener("click", () => { state.selectedDayOffset = 0; renderWeekCalendar(); });

      byId("btnAddAlert")?.addEventListener("click", () => {
        setTimeout(() => {
          const newest = (state.config.customReminders || [])[0];
          if (newest && !newest._v5Tagged) {
            newest.category = byId("alertCatInput")?.value || "custom";
            newest.repeat = byId("alertRepeatInput")?.value || (newest.category === "birthday" ? "yearly" : "none");
            newest.remindDayBefore = newest.category === "birthday" || newest.category === "anniversary";
            newest._v5Tagged = true;
            persistConfig();
          }
        }, 60);
      });

      byId("btnCalManage")?.addEventListener("click", () => {
        const list = state.config.customReminders || [];
        if (!list.length) {
          showGlance("Reminders", "<p>No saved reminders yet. Click <strong>+</strong> in Today to add a Birthday, Meeting, or Custom alert.</p>");
          return;
        }
        const rowsHtml = list.map((r, i) => `
          <div class="workflow-row" data-rem-idx="${i}">
            <div style="min-width:0;flex:1;">
              <strong>${escapeHtml(r.title)}</strong>
              <div style="font-size:10px;color:#9bb0cf;">${escapeHtml(r.dateIso)} · ${escapeHtml(r.timeHhmm)} · ${escapeHtml(r.category || "custom")} · ${escapeHtml(r.repeat || "none")}</div>
            </div>
            <div style="display:flex;gap:4px;">
              <button class="glance-mini rem-edit-btn" data-idx="${i}">Edit</button>
              <button class="glance-mini rem-dup-btn" data-idx="${i}">Dup</button>
              <button class="glance-mini danger rem-del-btn" data-idx="${i}">Del</button>
            </div>
          </div>`).join("");
        showGlance("Manage Reminders", `<div class="workflow-list">${rowsHtml}</div>`, { pinned: true });

        byId("glanceBody").querySelectorAll(".rem-del-btn").forEach(btn => {
          btn.onclick = async () => {
            state.config.customReminders.splice(Number(btn.dataset.idx), 1);
            await persistConfig();
            renderWeekCalendar();
            byId("btnCalManage").click();
            feedback("Reminder deleted & alert cancelled");
          };
        });
        byId("glanceBody").querySelectorAll(".rem-dup-btn").forEach(btn => {
          btn.onclick = async () => {
            const orig = state.config.customReminders[Number(btn.dataset.idx)];
            if (!orig) return;
            state.config.customReminders.unshift({ ...orig, id: "rem_" + Date.now(), triggered: false, done: false });
            await persistConfig();
            renderWeekCalendar();
            byId("btnCalManage").click();
            feedback("Reminder duplicated");
          };
        });
        byId("glanceBody").querySelectorAll(".rem-edit-btn").forEach(btn => {
          btn.onclick = () => {
            const idx = Number(btn.dataset.idx);
            const r = state.config.customReminders[idx];
            if (!r) return;
            showGlance("Edit Reminder", `
              <div style="display:grid;gap:7px;">
                <input id="editRemTitle" class="clean-input" value="${escapeHtml(r.title)}" placeholder="Title" />
                <div style="display:flex;gap:6px;">
                  <input id="editRemDate" class="clean-input" type="date" value="${escapeHtml(r.dateIso)}" style="flex:1;" />
                  <input id="editRemTime" class="clean-input" type="time" value="${escapeHtml(r.timeHhmm)}" style="width:105px;" />
                  <select id="editRemRepeat" class="clean-input" style="width:92px;">
                    <option value="none" ${r.repeat === "none" ? "selected" : ""}>Once</option>
                    <option value="daily" ${r.repeat === "daily" ? "selected" : ""}>Daily</option>
                    <option value="weekly" ${r.repeat === "weekly" ? "selected" : ""}>Weekly</option>
                    <option value="monthly" ${r.repeat === "monthly" ? "selected" : ""}>Monthly</option>
                    <option value="yearly" ${r.repeat === "yearly" ? "selected" : ""}>Yearly</option>
                  </select>
                </div>
                <div style="display:flex;gap:6px;justify-content:flex-end;">
                  <button id="btnSaveRemEdit" class="clean-btn">Save Changes</button>
                </div>
              </div>`, { pinned: true });
            byId("btnSaveRemEdit").onclick = async () => {
              r.title = byId("editRemTitle").value.trim() || r.title;
              r.dateIso = byId("editRemDate").value || r.dateIso;
              r.timeHhmm = byId("editRemTime").value || r.timeHhmm;
              r.repeat = byId("editRemRepeat").value || "none";
              r.triggered = false;
              r.done = false;
              await persistConfig();
              renderWeekCalendar();
              hideGlance();
              feedback("Reminder updated");
            };
          };
        });
      });
    }

    function bindInboxUndo() {
      const clearBtn = el.btnInboxClear;
      const undoBtn = byId("btnInboxUndo");
      if (!clearBtn || !undoBtn) return;
      clearBtn.addEventListener("click", () => {
        if (state.notifications.length) {
          lastClearedNotifs = state.notifications.slice();
          undoBtn.hidden = false;
          clearTimeout(undoTimer);
          undoTimer = setTimeout(() => { undoBtn.hidden = true; lastClearedNotifs = []; }, 5500);
        }
      }, true);
      undoBtn.onclick = () => {
        if (lastClearedNotifs.length) {
          state.notifications = lastClearedNotifs.slice();
          lastClearedNotifs = [];
          renderNotifications();
          feedback("Inbox restored");
        }
        undoBtn.hidden = true;
        clearTimeout(undoTimer);
      };
    }

    function ensureFolders() {
      if (!Array.isArray(state.config.noteFolders) || !state.config.noteFolders.length) {
        state.config.noteFolders = [
          { id: "quick", name: "Quick Notes", content: state.config.scratchpad || "", pinned: true },
          { id: "personal", name: "Personal", content: "", pinned: false },
          { id: "work", name: "Work", content: "", pinned: false }
        ];
      }
      if (!state.config.activeNoteFolder || !state.config.noteFolders.some(f => f.id === state.config.activeNoteFolder)) {
        state.config.activeNoteFolder = state.config.noteFolders[0].id;
      }
    }

    function renderNoteFolders() {
      const rail = byId("noteFoldersRail");
      if (!rail) return;
      ensureFolders();
      const activeId = state.config.activeNoteFolder;
      const activeFolder = state.config.noteFolders.find(f => f.id === activeId) || state.config.noteFolders[0];
      if (el.scratchpadInput && document.activeElement !== el.scratchpadInput) {
        el.scratchpadInput.value = activeFolder.content || "";
      }

      rail.innerHTML = state.config.noteFolders.map(f => `
        <div class="note-folder-card ${f.id === activeId ? "active" : ""}" data-fid="${escapeHtml(f.id)}" title="${escapeHtml(f.name)} (Drop text to append)">
          <span class="note-folder-name">${escapeHtml(f.name)}</span>
          ${f.id !== "quick" ? `<button type="button" class="note-folder-del" data-del-fid="${escapeHtml(f.id)}" title="Delete folder">×</button>` : ""}
        </div>`).join("") + `<button type="button" id="btnNewNoteFolder" class="note-folder-add">+ Folder</button>`;

      rail.querySelectorAll(".note-folder-card").forEach(card => {
        const fid = card.dataset.fid;
        card.onclick = e => {
          if (e.target.closest(".note-folder-del")) return;
          state.config.activeNoteFolder = fid;
          const folder = state.config.noteFolders.find(x => x.id === fid);
          if (folder && el.scratchpadInput) {
            el.scratchpadInput.value = folder.content || "";
            el.scratchpadInput.focus();
          }
          renderNoteFolders();
          persistConfig();
        };
        card.ondragover = e => { e.preventDefault(); card.classList.add("drop-target"); };
        card.ondragleave = () => card.classList.remove("drop-target");
        card.ondrop = e => {
          e.preventDefault();
          card.classList.remove("drop-target");
          const dropped = e.dataTransfer?.getData("text/plain") || "";
          if (!dropped.trim()) return;
          const target = state.config.noteFolders.find(x => x.id === fid);
          if (!target) return;
          target.content = (target.content ? target.content + "\n" : "") + dropped.trim();
          persistConfig();
          feedback(`Saved to ${target.name}`);
        };
      });

      rail.querySelectorAll(".note-folder-del").forEach(btn => {
        btn.onclick = e => {
          e.stopPropagation();
          state.config.noteFolders = state.config.noteFolders.filter(f => f.id !== btn.dataset.delFid);
          ensureFolders();
          renderNoteFolders();
          persistConfig();
        };
      });

      byId("btnNewNoteFolder").onclick = () => {
        if (state.config.noteFolders.length >= 8) { feedback("Max 8 folders"); return; }
        const n = state.config.noteFolders.length + 1;
        const id = "f_" + Date.now();
        state.config.noteFolders.push({ id, name: "Folder " + n, content: "", pinned: false });
        state.config.activeNoteFolder = id;
        renderNoteFolders();
        persistConfig();
        el.scratchpadInput.value = "";
        el.scratchpadInput.focus();
      };
    }

    el.scratchpadInput?.addEventListener("input", () => {
      ensureFolders();
      const active = state.config.noteFolders.find(f => f.id === state.config.activeNoteFolder);
      if (active) {
        active.content = el.scratchpadInput.value;
        if (active.id === "quick") state.config.scratchpad = active.content;
      }
    });

    function showGlance(title, htmlBody, opts = {}) {
      const card = byId("glanceCard");
      if (!card) return;
      byId("glanceTitle").textContent = title || "VEYL Glance";
      byId("glanceBody").innerHTML = htmlBody;
      glanceTextForCopy = byId("glanceBody").textContent.trim();
      glancePinned = Boolean(opts.pinned);
      byId("btnGlancePin").classList.toggle("active", glancePinned);
      const foot = byId("glanceFooter");
      if (opts.footer) {
        foot.innerHTML = opts.footer;
        foot.hidden = false;
      } else {
        foot.hidden = true;
      }
      card.hidden = false;
      resizeWindow(740, 560);
      syncHitbox();
    }

    function hideGlance() {
      const card = byId("glanceCard");
      if (!card || card.hidden) return;
      card.hidden = true;
      glancePinned = false;
      if (!el.settingsBackdrop.classList.contains("open")) {
        resizeWindow(740, 340);
      }
      syncHitbox();
    }

    byId("btnGlanceClose")?.addEventListener("click", hideGlance);
    byId("btnGlancePin")?.addEventListener("click", () => {
      glancePinned = !glancePinned;
      byId("btnGlancePin").classList.toggle("active", glancePinned);
    });
    byId("btnGlanceCopy")?.addEventListener("click", async () => {
      if (!glanceTextForCopy) return;
      await invoke("copy_to_clipboard", { text: glanceTextForCopy }).catch(() => {});
      feedback("Copied to clipboard");
    });

    async function showInteractiveEmiCard(itemA, priceA, itemB, priceB, downPayment = 200000, rate = 9, months = 60) {
      let dp = downPayment, rt = rate, mn = months;
      async function render() {
        const resA = await invoke("calculate_emi", { price: priceA, downPayment: dp, annualRate: rt, tenureMonths: mn });
        const resB = priceB ? await invoke("calculate_emi", { price: priceB, downPayment: dp, annualRate: rt, tenureMonths: mn }) : null;
        const diff = resB ? Math.abs(resA.monthlyEmi - resB.monthlyEmi) : 0;
        const cheaper = resB ? (resA.monthlyEmi <= resB.monthlyEmi ? itemA : itemB) : itemA;

        const tableHtml = resB ? `
          <table class="emi-table">
            <thead><tr><th>Metric</th><th>${escapeHtml(itemA)}</th><th>${escapeHtml(itemB)}</th></tr></thead>
            <tbody>
              <tr><td>Price</td><td>${formatINR(priceA)}</td><td>${formatINR(priceB)}</td></tr>
              <tr><td>Loan Principal</td><td>${formatINR(resA.principal)}</td><td>${formatINR(resB.principal)}</td></tr>
              <tr><td><strong>Monthly EMI</strong></td><td class="${resA.monthlyEmi <= resB.monthlyEmi ? "emi-winner" : ""}">${formatINR(resA.monthlyEmi)}/mo</td><td class="${resB.monthlyEmi < resA.monthlyEmi ? "emi-winner" : ""}">${formatINR(resB.monthlyEmi)}/mo</td></tr>
              <tr><td>Total Interest</td><td>${formatINR(resA.totalInterest)}</td><td>${formatINR(resB.totalInterest)}</td></tr>
            </tbody>
          </table>` : `
          <table class="emi-table">
            <tbody>
              <tr><td>Price</td><td>${formatINR(priceA)}</td></tr>
              <tr><td><strong>Monthly EMI</strong></td><td class="emi-winner">${formatINR(resA.monthlyEmi)}/mo</td></tr>
              <tr><td>Total Interest</td><td>${formatINR(resA.totalInterest)}</td></tr>
              <tr><td>Total Payable</td><td>${formatINR(resA.totalPayable)}</td></tr>
            </tbody>
          </table>`;

        const slidersHtml = `
          <div class="emi-sliders">
            <label class="emi-slider-item"><span>Down Payment</span><strong id="emiDpVal">${formatINR(dp)}</strong><input id="emiDpSl" type="range" min="0" max="${Math.round(Math.min(priceA, priceB || priceA) * 0.7)}" step="25000" value="${dp}" /></label>
            <label class="emi-slider-item"><span>Interest Rate</span><strong id="emiRtVal">${rt}%</strong><input id="emiRtSl" type="range" min="5" max="18" step="0.25" value="${rt}" /></label>
            <label class="emi-slider-item"><span>Tenure</span><strong id="emiMnVal">${mn} mo</strong><input id="emiMnSl" type="range" min="12" max="84" step="6" value="${mn}" /></label>
          </div>`;

        showGlance(
          resB ? `Compare · ${itemA} vs ${itemB}` : `EMI Calculator · ${itemA}`,
          tableHtml + slidersHtml,
          {
            pinned: true,
            footer: resB
              ? `<span>${escapeHtml(cheaper)} saves <strong>${formatINR(diff)}/mo</strong></span><span>Exact Rust Math · Illustrative base prices</span>`
              : `<span>Exact Rust Math Engine</span><span>Tenure: ${mn} months</span>`
          }
        );

        byId("emiDpSl").oninput = e => { dp = Number(e.target.value); render(); };
        byId("emiRtSl").oninput = e => { rt = Number(e.target.value); render(); };
        byId("emiMnSl").oninput = e => { mn = Number(e.target.value); render(); };
      }
      await render();
    }

    function resolveUrl(token) {
      const clean = token.trim().toLowerCase();
      if (SITE_SHORTCUTS[clean]) return SITE_SHORTCUTS[clean];
      if (/^https?:\/\//i.test(clean)) return token.trim();
      if (/^[a-z0-9-]+\.[a-z]{2,}(\/\S*)?$/i.test(clean)) return "https://" + token.trim();
      const yt = clean.match(/^(?:yt|youtube)\s+(.+)$/i);
      if (yt) return "https://www.youtube.com/results?search_query=" + encodeURIComponent(yt[1].trim());
      return "https://www.google.com/search?q=" + encodeURIComponent(token.trim());
    }

    async function runScreenshot(withOcr) {
      feedback(withOcr ? "Capturing & reading screen…" : "Capturing screenshot…");
      try {
        const res = await invoke("capture_screenshot", { runOcr: withOcr });
        pip.react("done", 1200);
        const ocrBlock = res.ocrText
          ? `<div style="margin-top:8px;padding:8px;border-radius:9px;background:rgba(255,255,255,0.06);white-space:pre-wrap;max-height:110px;overflow:auto;">${escapeHtml(res.ocrText)}</div>`
          : (withOcr ? `<div style="margin-top:6px;color:#9bb0cf;">No readable text detected on screen.</div>` : "");
        showGlance(
          withOcr ? "Screen Text (OCR)" : "Screenshot Captured",
          `<div>Saved ${res.width}×${res.height} PNG &amp; copied to clipboard.</div>${ocrBlock}
           <div style="display:flex;gap:6px;margin-top:9px;">
             <button id="btnShotQr" class="clean-btn">Send via Phone QR</button>
             <button id="btnShotShow" class="glance-mini">Show in Folder</button>
           </div>`,
          { pinned: Boolean(res.ocrText) }
        );
        byId("btnShotQr").onclick = () => { hideGlance(); setExpanded(true); shareQr(res.path); };
        byId("btnShotShow").onclick = () => invoke("reveal_in_explorer", { path: res.path }).catch(() => {});
      } catch (e) {
        feedback("Screenshot error: " + String(e).slice(0, 60));
      }
    }

    async function runWorkflow(wf) {
      feedback(`Running ${wf.name}…`);
      for (const rawStep of (wf.steps || [])) {
        const s = rawStep.trim().toLowerCase();
        if (!s) continue;
        if (s === "dnd on") { state.config.dndEnabled = true; persistConfig(); }
        else if (s === "dnd off") { state.config.dndEnabled = false; persistConfig(); }
        else if (s === "pause music") { await invoke("media_action", { action: "pause" }).catch(() => {}); }
        else if (s === "screenshot") { await runScreenshot(false); }
        else if (s.startsWith("chrome ") || s.startsWith("brave ") || s.startsWith("edge ")) {
          const [b, ...rest] = s.split(/\s+/);
          const urls = rest.join(" ").split(",").map(resolveUrl);
          await invoke("open_browser_tabs", { browser: b, urls }).catch(() => {});
        } else if (SITE_SHORTCUTS[s]) {
          await invoke("open_browser_tabs", { browser: state.config.preferredBrowser || null, urls: [SITE_SHORTCUTS[s]] }).catch(() => {});
        }
      }
      pip.react("done", 1200);
    }

    function parseSmartCommand(raw, q, action) {
      const wfMatch = (state.config.customWorkflows || []).find(w =>
        w.trigger.toLowerCase() === q || w.name.toLowerCase() === q
      );
      if (wfMatch) {
        return [action(null, `Run workflow “${wfMatch.name}”`, `${wfMatch.steps.length} steps`, "system", async () => {
          await runWorkflow(wfMatch);
          return { msg: `Done · ${wfMatch.name}` };
        })];
      }
      const multi = raw.match(/^(chrome|brave|edge|tabs)\s+(.+,.+)$/i);
      if (multi) {
        const b = multi[1].toLowerCase() === "tabs" ? (state.config.preferredBrowser || null) : multi[1].toLowerCase();
        const urls = multi[2].split(",").map(x => x.trim()).filter(Boolean).map(resolveUrl);
        return [action(null, `Open ${urls.length} tabs in ${b || "browser"}`, urls.map(u => u.replace(/^https?:\/\/(www\.)?/, "").slice(0, 18)).join(" · "), "web", async () => {
          const msg = await invoke("open_browser_tabs", { browser: b, urls });
          return { external: true, msg };
        })];
      }
      if (/^(screenshot|capture screen|shot)$/.test(q)) {
        return [action(null, "Take instant screenshot", "Copy + PNG + Phone QR", "system", async () => {
          await runScreenshot(false);
          return {};
        })];
      }
      if (/^(ocr|read screen|extract text)$/.test(q)) {
        return [action(null, "Capture & Read Screen (OCR)", "Windows WinRT OCR", "system", async () => {
          await runScreenshot(true);
          return {};
        })];
      }
      const winMap = { "snap left": "left", "left": "left", "split left": "left", "snap right": "right", "right": "right", "split right": "right", "maximize": "maximize", "minimize": "minimize", "desktop": "desktop", "show desktop": "desktop" };
      if (winMap[q]) {
        const act = winMap[q];
        return [action(null, `Window · ${act}`, "Win32 Window Manager", "window", async () => {
          const msg = await invoke("manage_active_window", { action: act });
          return { external: true, msg };
        })];
      }
      const typeM = raw.match(/^(?:type|likho)\s+(.+)$/i);
      if (typeM) {
        const payload = typeM[1].trim();
        return [action(null, `Type “${payload.slice(0, 32)}”`, "Unicode SendInput into active app", "file", async () => {
          setExpanded(false);
          await new Promise(r => setTimeout(r, 180));
          await invoke("type_text_unicode", { text: payload, pressEnter: false });
          return { msg: "Typed text" };
        })];
      }
      const emiM = q.match(/^emi\s+(\d+(?:\.\d+)?)(?:\s+(\d+(?:\.\d+)?))?(?:\s+(\d+(?:\.\d+)?))?(?:\s+(\d+))?$/);
      if (emiM) {
        const price = Number(emiM[1]);
        const dp = emiM[2] ? Number(emiM[2]) : Math.round(price * 0.2);
        const rate = emiM[3] ? Number(emiM[3]) : 9;
        const mo = emiM[4] ? Number(emiM[4]) : 60;
        return [action(null, `EMI Calculator · ${formatINR(price)}`, `${rate}% · ${mo} months`, "math", async () => {
          await showInteractiveEmiCard("Loan", price, null, null, dp, rate, mo);
          return {};
        })];
      }
      const cmpM = raw.match(/^compare\s+([a-z0-9 ]+?)\s+(?:vs|and|aur)\s+([a-z0-9 ]+)$/i);
      if (cmpM) {
        return [action(null, `Compare ${cmpM[1]} vs ${cmpM[2]}`, "Interactive EMI & spec card", "math", async () => {
          await showInteractiveEmiCard(cmpM[1].trim(), 1200000, cmpM[2].trim(), 1450000, 200000, 9, 60);
          return {};
        })];
      }
      if (SITE_SHORTCUTS[q]) {
        const url = SITE_SHORTCUTS[q];
        return [action(null, `Open ${q}`, url.replace("https://", ""), "web", async () => {
          const msg = await invoke("open_browser_tabs", { browser: state.config.preferredBrowser || null, urls: [url] });
          return { external: true, msg };
        })];
      }
      return null;
    }

    function renderWorkflows() {
      const box = byId("workflowListBox");
      if (!box) return;
      const list = state.config.customWorkflows || [];
      if (!list.length) {
        box.innerHTML = `<div class="pref-sub">No custom routines yet. Example trigger: <strong>Start Gaming</strong> · Steps: <code>dnd on; pause music; chrome discord</code></div>`;
        return;
      }
      box.innerHTML = list.map((w, i) => `
        <div class="workflow-row">
          <div><strong>${escapeHtml(w.trigger)}</strong><div style="font-size:10px;color:#9ab0d0;">${escapeHtml((w.steps || []).join(" → "))}</div></div>
          <div style="display:flex;gap:4px;">
            <button type="button" class="glance-mini wf-run" data-idx="${i}">Run</button>
            <button type="button" class="glance-mini danger wf-del" data-idx="${i}">×</button>
          </div>
        </div>`).join("");
      box.querySelectorAll(".wf-run").forEach(b => { b.onclick = () => runWorkflow(list[Number(b.dataset.idx)]); });
      box.querySelectorAll(".wf-del").forEach(b => {
        b.onclick = () => { state.config.customWorkflows.splice(Number(b.dataset.idx), 1); renderWorkflows(); persistConfig(); };
      });
    }

    async function renderBrowsers() {
      const box = byId("browserListBox");
      if (!box) return;
      const list = await invoke("list_detected_browsers").catch(() => []);
      box.innerHTML = (list || []).map(b => `
        <div class="browser-chip ${b.detected ? "ready" : ""}">
          <strong>${escapeHtml(b.name.replace("Google ", "").replace("Microsoft ", ""))}</strong>
          <small>${b.detected ? "Detected · Multi-Tab Ready" : "Not installed"}</small>
        </div>`).join("");
    }

    function bindSettingsV5() {
      byId("btnRestorePower")?.addEventListener("click", async () => {
        const msg = await invoke("restore_power_plan").catch(() => "Restored");
        feedback(msg || "Original power plan restored");
      });
      byId("btnAddWorkflow")?.addEventListener("click", () => {
        const trig = (byId("wfTriggerInput").value || "").trim();
        const steps = (byId("wfStepsInput").value || "").split(";").map(s => s.trim()).filter(Boolean);
        if (!trig || !steps.length) { feedback("Enter a trigger & at least 1 step"); return; }
        state.config.customWorkflows = state.config.customWorkflows || [];
        state.config.customWorkflows.unshift({ id: "wf_" + Date.now(), name: trig, trigger: trig, steps });
        byId("wfTriggerInput").value = "";
        byId("wfStepsInput").value = "";
        renderWorkflows();
        persistConfig();
        feedback(`Taught VEYL: “${trig}”`);
      });

      document.querySelectorAll(".nav-item").forEach(btn => {
        btn.addEventListener("click", () => {
          if (btn.dataset.sec === "pilot") { renderBrowsers(); renderWorkflows(); }
        });
      });

    }

    function onHydrated() {
      applyAppearanceV5();
      renderNoteFolders();
      renderWorkflows();
    }

    buildGradientStudio();
    enhanceCalendar();
    bindInboxUndo();
    bindSettingsV5();

    window.VeylV5 = {
      onHydrated,
      applyAppearanceV5,
      parseSmartCommand,
      showGlance,
      hideGlance,
      showInteractiveEmiCard
    };
  };
})();
