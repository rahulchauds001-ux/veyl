"use strict";
/* ==========================================================================
   VEYL 5.0+ Complete Feature Pack (Pack A + Pack B)
   - Glance 4 Dynamic Sizes (Island/Whisper/Glance/Canvas) + Answer History
   - Multi-Command Sentence Engine ("chrome youtube mrbeast aur volume 40")
   - Drives, Date/Type File Search, Rename/Move/Copy/ZIP/Unzip, Organize Downloads
   - Mouse Scroll/Click, Safe System Power & Scheduling (Confirmation Guarded)
   - Save/Resume Workspace, Conditional Automation, Remember This, VEYL Undo Stack
   - 3-Mode Screenshot (Primary / Active Window / All Monitors) + OCR
   - Smart File Drop on Pip + Contextual Clipboard Actions + App-Stacked Inbox Quick Reply
   - Startup Latency Monitor
   ========================================================================== */

(function () {
  window.initVeylV5Plus = function initVeylV5Plus(core) {
    const {
      state, el, pip, SVG, invoke, isTauri, byId, escapeHtml,
      feedback, persistConfig, renderWeekCalendar, renderNotifications,
      pushNotification, setExpanded, switchTab, localDate, shareQr
    } = core;

    const baseV5 = window.VeylV5 || {};
    const undoStack = [];
    const glanceHistory = [];
    let glanceHistoryIdx = -1;
    const GLANCE_SIZES = ["whisper", "glance", "canvas"];
    let glanceSizeIdx = 1;

    function pushUndo(label, fn) {
      undoStack.unshift({ label, fn, at: Date.now() });
      if (undoStack.length > 12) undoStack.pop();
    }

    async function runUndo() {
      const top = undoStack.shift();
      if (!top) {
        await invoke("send_edit_shortcut", { command: "undo" }).catch(() => {});
        feedback("Sent Ctrl+Z");
        return;
      }
      try {
        await top.fn();
        feedback(`Undid: ${top.label}`);
      } catch (e) {
        feedback("Undo failed: " + String(e).slice(0, 60));
      }
    }

    // ------------------------------------------------------------------
    // 1. Glance 4-Size Switcher & Answer History
    // ------------------------------------------------------------------
    function applyGlanceSize() {
      const card = byId("glanceCard");
      const btn = byId("btnGlanceSize");
      if (!card || !btn) return;
      const sz = GLANCE_SIZES[glanceSizeIdx];
      card.classList.remove("size-whisper", "size-glance", "size-canvas");
      card.classList.add("size-" + sz);
      btn.textContent = sz.charAt(0).toUpperCase() + sz.slice(1);
    }

    function syncHistoryButtons() {
      const prev = byId("btnGlancePrev");
      const next = byId("btnGlanceNext");
      if (!prev || !next) return;
      const show = glanceHistory.length > 1;
      prev.hidden = !show;
      next.hidden = !show;
      prev.disabled = glanceHistoryIdx <= 0;
      next.disabled = glanceHistoryIdx >= glanceHistory.length - 1;
    }

    const origShowGlance = baseV5.showGlance;
    function showGlanceWithHistory(title, htmlBody, opts = {}) {
      if (!opts.skipHistory) {
        glanceHistory.push({ title, htmlBody, opts: { ...opts, skipHistory: true } });
        if (glanceHistory.length > 15) glanceHistory.shift();
        glanceHistoryIdx = glanceHistory.length - 1;
      }
      if (opts.size) {
        const idx = GLANCE_SIZES.indexOf(opts.size);
        if (idx >= 0) glanceSizeIdx = idx;
      }
      applyGlanceSize();
      origShowGlance?.(title, htmlBody, opts);
      syncHistoryButtons();
    }
    if (window.VeylV5) window.VeylV5.showGlance = showGlanceWithHistory;

    byId("btnGlanceSize")?.addEventListener("click", () => {
      glanceSizeIdx = (glanceSizeIdx + 1) % GLANCE_SIZES.length;
      applyGlanceSize();
    });
    byId("btnGlancePrev")?.addEventListener("click", () => {
      if (glanceHistoryIdx > 0) {
        glanceHistoryIdx -= 1;
        const h = glanceHistory[glanceHistoryIdx];
        showGlanceWithHistory(h.title, h.htmlBody, { ...h.opts, skipHistory: true });
      }
    });
    byId("btnGlanceNext")?.addEventListener("click", () => {
      if (glanceHistoryIdx < glanceHistory.length - 1) {
        glanceHistoryIdx += 1;
        const h = glanceHistory[glanceHistoryIdx];
        showGlanceWithHistory(h.title, h.htmlBody, { ...h.opts, skipHistory: true });
      }
    });

    // ------------------------------------------------------------------
    // 3. 3-Mode Screenshot + OCR
    // ------------------------------------------------------------------
    async function captureShotMode(mode, withOcr) {
      pip.react("working", 1800);
      feedback(`Capturing ${mode.replace("_", " ")}…`);
      try {
        const res = await invoke("capture_screenshot", { runOcr: withOcr, mode });
        pip.react("done", 1200);
        const ocrHtml = res.ocrText
          ? `<div id="shotOcrBox" style="margin-top:8px;padding:8px;border-radius:9px;background:rgba(255,255,255,0.06);white-space:pre-wrap;max-height:110px;overflow:auto;">${escapeHtml(res.ocrText)}</div>`
          : "";
        showGlanceWithHistory(
          `Screenshot (${mode.replace("_", " ")})`,
          `<div>Saved ${res.width}×${res.height} PNG &amp; copied to clipboard.</div>${ocrHtml}
           <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:9px;">
             ${!res.ocrText ? `<button id="btnShotOcrNow" class="clean-btn">Read Text (OCR)</button>` : ""}
             <button id="btnShotQr2" class="glance-mini">Phone QR</button>
             <button id="btnShotReveal2" class="glance-mini">Show Folder</button>
           </div>`,
          { pinned: true, size: "glance" }
        );
        byId("btnShotOcrNow")?.addEventListener("click", () => captureShotMode(mode, true));
        byId("btnShotQr2")?.addEventListener("click", () => { baseV5.hideGlance?.(); setExpanded(true); shareQr(res.path); });
        byId("btnShotReveal2")?.addEventListener("click", () => invoke("reveal_in_explorer", { path: res.path }).catch(() => {}));
      } catch (e) {
        feedback("Screenshot failed: " + String(e).slice(0, 60));
      }
    }

    // ------------------------------------------------------------------
    // 4. Smart File Drop on Pip (PDF / Image / Video / ZIP Context Actions)
    // ------------------------------------------------------------------
    if (isTauri && window.__TAURI__.event) {
      window.__TAURI__.event.listen("native-file-drop", ev => {
        const paths = Array.isArray(ev.payload) ? ev.payload : [];
        if (paths.length !== 1 || !byId("pip")?.matches(":hover")) return;
        const p = paths[0];
        const name = String(p).split(/[\\/]/).pop() || p;
        const ext = (name.split(".").pop() || "").toLowerCase();
        const isImg = ["png", "jpg", "jpeg", "webp", "bmp"].includes(ext);
        const isPdf = ext === "pdf";
        const isZip = ext === "zip";
        showGlanceWithHistory(
          `Smart Drop · ${name}`,
          `<div style="font-size:11.5px;color:#a8bad6;margin-bottom:8px;">${escapeHtml(p)}</div>
           <div style="display:flex;gap:6px;flex-wrap:wrap;">
             ${isImg ? `<button id="sdCompress" class="clean-btn">Compress</button><button id="sdCopyImg" class="glance-mini">Copy Image</button>` : ""}
             ${isPdf ? `<button id="sdPdfImg" class="clean-btn">PDF → PNG</button>` : ""}
             ${isZip ? `<button id="sdUnzip" class="clean-btn">Extract ZIP</button>` : `<button id="sdZip" class="glance-mini">Create ZIP</button>`}
             <button id="sdQr" class="glance-mini">Phone QR</button>
             <button id="sdReveal" class="glance-mini">Show Folder</button>
           </div>`,
          { pinned: true, size: "whisper" }
        );
        byId("sdCompress")?.addEventListener("click", async () => {
          const r = await invoke("convert_file_item", { path: p, targetFormat: "compress", quality: 78, resize: "orig", saveTo: "same" }).catch(e => feedback(String(e)));
          if (r?.outputPath) feedback(`Compressed → ${r.outputKb} KB`);
        });
        byId("sdCopyImg")?.addEventListener("click", () => invoke("copy_image_to_clipboard", { path: p }).then(() => feedback("Image copied")).catch(() => {}));
        byId("sdPdfImg")?.addEventListener("click", async () => {
          const r = await invoke("convert_file_item", { path: p, targetFormat: "png", quality: 90, resize: "orig", saveTo: "same" }).catch(e => feedback(String(e)));
          if (r?.outputPath) feedback("PDF page 1 saved as PNG");
        });
        byId("sdZip")?.addEventListener("click", () => invoke("file_operation", { op: "zip", source: p, dest: null }).then(m => feedback(m)).catch(e => feedback(String(e))));
        byId("sdUnzip")?.addEventListener("click", () => invoke("file_operation", { op: "unzip", source: p, dest: null }).then(m => feedback(m)).catch(e => feedback(String(e))));
        byId("sdQr")?.addEventListener("click", () => { baseV5.hideGlance?.(); setExpanded(true); shareQr(p); });
        byId("sdReveal")?.addEventListener("click", () => invoke("reveal_in_explorer", { path: p }).catch(() => {}));
      });
    }

    // ------------------------------------------------------------------
    // 5. Contextual Clipboard Actions (Remember / Open URL)
    // ------------------------------------------------------------------
    function enhanceClipboardCards() {
      const zone = el.shelfZone;
      if (!zone) return;
      const inject = () => {
        if (state.shelfMode !== "clipboard") return;
        zone.querySelectorAll(".clip-list-card").forEach(card => {
          if (card.querySelector(".clip-ctx-bar")) return;
          const item = state.clipboardItems.find(x => x.id === card.dataset.clip);
          if (!item) return;
          const txt = item.text.trim();
          const isUrl = /^https?:\/\/\S+$/i.test(txt);
          const bar = document.createElement("div");
          bar.className = "clip-ctx-bar";
          bar.innerHTML = isUrl
            ? `<button type="button" class="clip-ctx-btn" data-act="open">Open</button><button type="button" class="clip-ctx-btn" data-act="remember">Remember</button>`
            : `<button type="button" class="clip-ctx-btn" data-act="remember">Remember</button>`;
          bar.onclick = e => {
            e.stopPropagation();
            const act = e.target?.dataset?.act;
            if (!act) return;
            if (act === "open") invoke("open_browser_tabs", { browser: state.config.preferredBrowser || null, urls: [txt] }).catch(() => {});
            else if (act === "remember") addRemembered(txt.slice(0, 28), txt);
          };
          card.appendChild(bar);
        });
      };
      new MutationObserver(inject).observe(zone, { childList: true });
    }

    // ------------------------------------------------------------------
    // 6. Smart Notifications: App-Grouping Badge, Quick Reply, Reply Later
    // ------------------------------------------------------------------
    function enhanceNotifications() {
      const listEl = el.notifList;
      if (listEl) {
        new MutationObserver(() => {
          const counts = new Map();
          for (const n of state.notifications) counts.set(n.app, (counts.get(n.app) || 0) + 1);
          listEl.querySelectorAll(".notif-row").forEach(row => {
            const appNode = row.querySelector(".notif-app");
            if (!appNode || appNode.querySelector(".notif-stack-badge")) return;
            const c = counts.get(appNode.textContent) || 1;
            if (c > 1) {
              const b = document.createElement("span");
              b.className = "notif-stack-badge";
              b.textContent = String(c);
              appNode.appendChild(b);
            }
          });
        }).observe(listEl, { childList: true });
      }

      byId("btnNotifSendReply")?.addEventListener("click", async () => {
        const msg = (byId("notifReplyInput")?.value || "").trim();
        if (!msg) { byId("notifReplyInput")?.focus(); return; }
        const appName = (el.notifDetailApp?.textContent || "").toLowerCase();
        if (appName.includes("whatsapp")) {
          await invoke("open_whatsapp_reply", { message: msg }).catch(() => {});
          feedback("Prepared WhatsApp reply");
        } else {
          await invoke("copy_to_clipboard", { text: msg }).catch(() => {});
          feedback("Reply copied — paste & send in " + (el.notifDetailApp?.textContent || "app"));
        }
        byId("notifReplyInput").value = "";
        el.btnNotifBack?.click();
      });

      byId("btnNotifReplyLater")?.addEventListener("click", async () => {
        const appName = el.notifDetailApp?.textContent || "Message";
        const body = (el.notifDetailMsg?.textContent || "").slice(0, 60);
        const later = new Date(Date.now() + 15 * 60000);
        const hhmm = later.toTimeString().slice(0, 5);
        state.config.customReminders.unshift({
          id: "rem_" + Date.now(),
          title: `Reply to ${appName}`,
          message: body || `Follow up on ${appName}`,
          timeHhmm: hhmm,
          dateIso: localDate(later),
          triggered: false,
          done: false,
          snoozedUntilHhmm: "",
          category: "custom",
          repeat: "none",
          remindDayBefore: false
        });
        await persistConfig();
        renderWeekCalendar();
        feedback(`Reply reminder set for ${hhmm}`);
        el.btnNotifBack?.click();
      });
    }

    // ------------------------------------------------------------------
    // 7. Workspaces, Conditional Automation, Remember This
    // ------------------------------------------------------------------
    function renderWorkspaces() {
      const box = byId("workspaceListBox");
      if (!box) return;
      const list = state.config.savedWorkspaces || [];
      if (!list.length) {
        box.innerHTML = `<div class="pref-sub">Save your open apps to restore them in 1 click or say “Resume my work”.</div>`;
        return;
      }
      box.innerHTML = list.map((w, i) => `
        <div class="workflow-row">
          <div><strong>${escapeHtml(w.name)}</strong><div style="font-size:10px;color:#9ab0d0;">${(w.items || []).length} apps · ${escapeHtml(w.savedAt || "")}</div></div>
          <div style="display:flex;gap:4px;">
            <button type="button" class="glance-mini ws-resume" data-i="${i}">Resume</button>
            <button type="button" class="glance-mini danger ws-del" data-i="${i}">×</button>
          </div>
        </div>`).join("");
      box.querySelectorAll(".ws-resume").forEach(b => {
        b.onclick = () => invoke("resume_workspace", { items: list[Number(b.dataset.i)].items || [] }).then(m => feedback(m)).catch(e => feedback(String(e)));
      });
      box.querySelectorAll(".ws-del").forEach(b => {
        b.onclick = () => { state.config.savedWorkspaces.splice(Number(b.dataset.i), 1); renderWorkspaces(); persistConfig(); };
      });
    }

    async function saveCurrentWorkspace(customName) {
      const items = await invoke("capture_workspace").catch(() => []);
      if (!items.length) { feedback("No user apps detected to save"); return; }
      const name = (customName || "").trim() || ("Workspace " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      state.config.savedWorkspaces = state.config.savedWorkspaces || [];
      state.config.savedWorkspaces.unshift({ id: "ws_" + Date.now(), name, savedAt: localDate(), items });
      state.config.savedWorkspaces = state.config.savedWorkspaces.slice(0, 8);
      await persistConfig();
      renderWorkspaces();
      feedback(`Saved workspace “${name}” (${items.length} apps)`);
    }

    function renderCondRules() {
      const box = byId("condRuleListBox");
      if (!box) return;
      const list = state.config.conditionalRules || [];
      if (!list.length) {
        box.innerHTML = `<div class="pref-sub">No conditional rules yet. Example: When download finishes → Open Downloads.</div>`;
        return;
      }
      box.innerHTML = list.map((r, i) => `
        <div class="workflow-row">
          <span>${escapeHtml(r.label || `${r.trigger} → ${r.action}`)}</span>
          <button type="button" class="glance-mini danger cr-del" data-i="${i}">×</button>
        </div>`).join("");
      box.querySelectorAll(".cr-del").forEach(b => {
        b.onclick = () => { state.config.conditionalRules.splice(Number(b.dataset.i), 1); renderCondRules(); persistConfig(); };
      });
    }

    async function fireConditionalTrigger(triggerName) {
      for (const rule of (state.config.conditionalRules || [])) {
        if (!rule.enabled || rule.trigger !== triggerName) continue;
        if (rule.action === "open_downloads") await invoke("command_run", { kind: "system", id: "downloads", query: "", reveal: false }).catch(() => {});
        else if (rule.action === "dnd_on") { state.config.dndEnabled = true; persistConfig(); }
        else if (rule.action === "dnd_off") { state.config.dndEnabled = false; persistConfig(); }
        else if (rule.action === "pause_music") await invoke("media_action", { action: "pause" }).catch(() => {});
        else if (rule.action === "resume_music") await invoke("media_action", { action: "toggle" }).catch(() => {});
      }
    }

    if (isTauri && window.__TAURI__.event) {
      window.__TAURI__.event.listen("pip-completed", () => fireConditionalTrigger("download_complete"));
      window.__TAURI__.event.listen("game-mode", ev => fireConditionalTrigger(ev.payload ? "game_start" : "game_end"));
      window.__TAURI__.event.listen("device-status", ev => {
        const b = ev.payload?.battery;
        if (b && !b.plugged && b.percent <= 20) fireConditionalTrigger("battery_low");
      });
    }

    function renderRemembered() {
      const box = byId("remItemListBox");
      if (!box) return;
      const list = state.config.rememberedItems || [];
      if (!list.length) {
        box.innerHTML = `<div class="pref-sub">Say “Remember this” or save links/notes here for later.</div>`;
        return;
      }
      box.innerHTML = list.map((r, i) => `
        <div class="workflow-row">
          <div style="min-width:0;flex:1;"><strong>${escapeHtml(r.title)}</strong><div style="font-size:10px;color:#9ab0d0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(r.value)}</div></div>
          <div style="display:flex;gap:4px;">
            <button type="button" class="glance-mini rm-open" data-i="${i}">Open</button>
            <button type="button" class="glance-mini danger rm-del" data-i="${i}">×</button>
          </div>
        </div>`).join("");
      box.querySelectorAll(".rm-open").forEach(b => {
        b.onclick = () => {
          const val = list[Number(b.dataset.i)].value;
          if (/^https?:\/\//i.test(val)) invoke("open_browser_tabs", { browser: state.config.preferredBrowser || null, urls: [val] }).catch(() => {});
          else invoke("copy_to_clipboard", { text: val }).then(() => feedback("Copied remembered note")).catch(() => {});
        };
      });
      box.querySelectorAll(".rm-del").forEach(b => {
        b.onclick = () => { state.config.rememberedItems.splice(Number(b.dataset.i), 1); renderRemembered(); persistConfig(); };
      });
    }

    async function addRemembered(title, value) {
      const v = (value || "").trim();
      if (!v) return;
      state.config.rememberedItems = state.config.rememberedItems || [];
      state.config.rememberedItems.unshift({ id: "rm_" + Date.now(), title: (title || v.slice(0, 24)).trim(), value: v, createdAt: localDate() });
      await persistConfig();
      renderRemembered();
      feedback("Remembered locally");
    }

    async function refreshStartup() {
      const perf = await invoke("get_startup_metrics").catch(() => null);
      if (perf && byId("startupPerfBadge")) {
        byId("startupPerfBadge").textContent = `${perf.bootToWindowMs} ms boot`;
      }
    }

    // ------------------------------------------------------------------
    // 9. Extended Command Bar Parser (Multi-Command, Drives, Files, Power, Mouse)
    // ------------------------------------------------------------------
    const origParse = baseV5.parseSmartCommand;
    function parseExtended(raw, q, action) {
      // Multi-command chain: e.g. "dnd on aur pause music" or "chrome youtube; volume 40"
      if (/\s+(?:and|aur|then|phir)\s+|;/.test(raw) && !/^compare\s+/i.test(raw)) {
        const parts = raw.split(/\s+(?:and|aur|then|phir)\s+|;/i).map(s => s.trim()).filter(Boolean);
        if (parts.length >= 2 && parts.length <= 5) {
          return [action(null, `Run ${parts.length} chained commands`, parts.join(" → "), "system", async () => {
            for (const step of parts) {
              const stepLower = step.toLowerCase();
              const sub = parseExtended(step, stepLower, action);
              if (sub && sub[0]) await sub[0].perform(false);
            }
            return { msg: `Executed ${parts.length} commands` };
          })];
        }
      }

      // Drives browser
      if (/^(drives|my drives|c drive|d drive|e drive)$/.test(q)) {
        return [action(null, "Show PC Drives (C:, D:, …)", "Disk space & quick open", "folder", async () => {
          const list = await invoke("list_drives").catch(() => []);
          const rows = (list || []).map(d => `<div class="workflow-row"><strong>${escapeHtml(d.letter)} ${escapeHtml(d.kind)}</strong><span>${d.freeGb} GB free / ${d.totalGb} GB</span><button class="glance-mini drv-open" data-p="${escapeHtml(d.path)}">Open</button></div>`).join("");
          showGlanceWithHistory("PC Drives", `<div class="workflow-list">${rows || "No drives detected"}</div>`, { pinned: true });
          byId("glanceBody").querySelectorAll(".drv-open").forEach(b => { b.onclick = () => invoke("open_folder_path", { path: b.dataset.p }); });
          return {};
        })];
      }

      // Advanced file search by drive / extension / date: e.g. "find pdf 2d", "search D: invoice"
      const advSearch = raw.match(/^(?:search|find)\s+(?:([a-z]):\s*)?([a-z0-9._\- ]+?)(?:\s+(\d+)d)?$/i);
      if (advSearch && (advSearch[1] || advSearch[3] || /^(pdf|png|jpg|mp4|zip|docx|xlsx)$/i.test(advSearch[2].trim()))) {
        const drv = advSearch[1] ? advSearch[1].toUpperCase() + ":" : null;
        const term = advSearch[2].trim();
        const isExtOnly = /^(pdf|png|jpg|jpeg|webp|mp4|zip|docx|xlsx|txt)$/i.test(term);
        const days = advSearch[3] ? Number(advSearch[3]) : null;
        return [action(null, `Smart File Search${drv ? " (" + drv + ")" : ""}`, `${term}${days ? " · last " + days + "d" : ""}`, "file", async () => {
          const hits = await invoke("search_files_advanced", { query: isExtOnly ? "" : term, rootDrive: drv, extFilter: isExtOnly ? term : null, daysBack: days }).catch(() => []);
          const rows = (hits || []).slice(0, 10).map(h => `<div class="workflow-row"><div style="min-width:0;flex:1;"><strong>${escapeHtml(h.name)}</strong><div style="font-size:10px;color:#9bb0cf;">${h.sizeKb} KB · ${escapeHtml(h.modifiedIso)}</div></div><button class="glance-mini fh-open" data-p="${escapeHtml(h.path)}">Open</button><button class="glance-mini fh-qr" data-p="${escapeHtml(h.path)}">QR</button></div>`).join("");
          showGlanceWithHistory("File Search Results", `<div class="workflow-list">${rows || "No matching files found."}</div>`, { pinned: true, size: "canvas" });
          byId("glanceBody").querySelectorAll(".fh-open").forEach(b => { b.onclick = () => invoke("open_folder_path", { path: b.dataset.p }); });
          byId("glanceBody").querySelectorAll(".fh-qr").forEach(b => { b.onclick = () => { baseV5.hideGlance?.(); setExpanded(true); shareQr(b.dataset.p); }; });
          return {};
        })];
      }

      // Organize Downloads
      if (/^(organize downloads|clean downloads)$/.test(q)) {
        return [action(null, "Organize Downloads Folder", "Sort into Images/Docs/Videos/Archives", "folder", async () => {
          const msg = await invoke("file_operation", { op: "organize_downloads", source: "", dest: null });
          return { msg };
        })];
      }

      // 3-Mode Screenshots
      if (/^(window shot|screenshot window|active window screenshot)$/.test(q)) {
        return [action(null, "Capture Active Window", "PNG + Clipboard + OCR", "system", async () => { await captureShotMode("active_window", false); return {}; })];
      }
      if (/^(all monitors|full desktop shot|multi monitor screenshot)$/.test(q)) {
        return [action(null, "Capture All Monitors", "Full virtual desktop PNG", "system", async () => { await captureShotMode("all_monitors", false); return {}; })];
      }

      // Mouse Scroll & Click
      if (/^(scroll down|scroll up|click)$/.test(q)) {
        const act = q.replace(" ", "_");
        return [action(null, `Mouse · ${q}`, "Win32 SendInput", "system", async () => {
          setExpanded(false);
          await new Promise(r => setTimeout(r, 120));
          const msg = await invoke("mouse_control", { action: act, amount: 5 });
          return { msg };
        })];
      }

      // Safe System Power & Scheduling
      const pwr = q.match(/^(shutdown|restart|sleep|lock|cancel shutdown)(?:\s+(\d+))?$/);
      if (pwr) {
        const act = pwr[1].replace(" ", "_");
        const mins = pwr[2] ? Number(pwr[2]) : 0;
        return [action(null, `Power · ${pwr[1]}${mins ? " in " + mins + " min" : ""}`, "Safe confirmation required for shutdown/restart", "system", async () => {
          if (act === "shutdown" || act === "restart") {
            showGlanceWithHistory("Confirm System Power Action", `
              <p>Confirm <strong>${escapeHtml(act.toUpperCase())}</strong>${mins ? ` in ${mins} minutes` : " immediately"}?</p>
              <div style="display:flex;gap:8px;margin-top:10px;">
                <button id="btnPwrConfirm" class="clean-btn">Confirm ${escapeHtml(act)}</button>
                <button id="btnPwrCancel" class="glance-mini">Cancel</button>
              </div>`, { pinned: true, size: "whisper" });
            byId("btnPwrConfirm").onclick = async () => {
              const m = await invoke("system_power_action", { action: act, delayMinutes: mins });
              if (mins > 0) pushUndo("Cancel scheduled " + act, () => invoke("system_power_action", { action: "cancel_shutdown", delayMinutes: 0 }));
              baseV5.hideGlance?.();
              feedback(m);
            };
            byId("btnPwrCancel").onclick = () => baseV5.hideGlance?.();
            return {};
          }
          const m = await invoke("system_power_action", { action: act, delayMinutes: mins });
          return { msg: m };
        })];
      }

      // Workspace Save / Resume
      if (q.startsWith("save workspace")) {
        const nm = raw.slice(14).trim();
        return [action(null, "Save Current Workspace", nm || "Capture running apps", "window", async () => { await saveCurrentWorkspace(nm); return {}; })];
      }
      if (/^(resume work|resume workspace)$/.test(q)) {
        const latest = (state.config.savedWorkspaces || [])[0];
        return [action(null, latest ? `Resume “${latest.name}”` : "No saved workspace", latest ? `${latest.items.length} apps` : "Run 'save workspace' first", "window", async () => {
          if (!latest) throw Error("Save a workspace first");
          const m = await invoke("resume_workspace", { items: latest.items });
          return { external: true, msg: m };
        })];
      }

      // Remember This
      const remM = raw.match(/^remember\s+(.+)$/i);
      if (remM) {
        return [action(null, `Remember “${remM[1].slice(0, 32)}”`, "Saved locally in VEYL", "file", async () => {
          await addRemembered(remM[1].slice(0, 26), remM[1]);
          return {};
        })];
      }

      // Undo VEYL Action
      if (q === "undo" || q === "undo last") {
        return [action(null, undoStack[0] ? `Undo: ${undoStack[0].label}` : "Undo (Ctrl+Z)", "Reverse last action", "system", async () => {
          await runUndo();
          return {};
        })];
      }

      return origParse ? origParse(raw, q, action) : null;
    }

    if (window.VeylV5) {
      window.VeylV5.parseSmartCommand = parseExtended;
    }

    // ------------------------------------------------------------------
    // 10. Settings Bindings & Hydration
    // ------------------------------------------------------------------
    byId("togglePipSfx")?.addEventListener("change", e => { state.config.pipSfx = e.target.checked; persistConfig(); });
    byId("toggleBrowserBridge")?.addEventListener("change", e => { state.config.browserBridgeEnabled = e.target.checked; persistConfig(); });
    byId("toggleClipPrivacy")?.addEventListener("change", e => { state.config.privacyClipboardFilter = e.target.checked; persistConfig(); });
    byId("btnSaveWorkspace")?.addEventListener("click", () => {
      saveCurrentWorkspace(byId("wsNameInput").value);
      byId("wsNameInput").value = "";
    });
    byId("btnAddCondRule")?.addEventListener("click", () => {
      const tSel = byId("condTriggerSel"), aSel = byId("condActionSel");
      const label = `${tSel.selectedOptions[0].textContent} → ${aSel.selectedOptions[0].textContent}`;
      state.config.conditionalRules = state.config.conditionalRules || [];
      state.config.conditionalRules.unshift({ id: "cr_" + Date.now(), trigger: tSel.value, action: aSel.value, enabled: true, label });
      renderCondRules();
      persistConfig();
      feedback("Conditional rule saved");
    });
    byId("btnAddRemItem")?.addEventListener("click", () => {
      const t = byId("remItemTitle").value, v = byId("remItemVal").value;
      if (!v.trim()) return;
      addRemembered(t, v);
      byId("remItemTitle").value = "";
      byId("remItemVal").value = "";
    });
    document.querySelectorAll(".nav-item").forEach(btn => {
      btn.addEventListener("click", () => {
        if (btn.dataset.sec === "gaming") refreshStartup();
        if (btn.dataset.sec === "pilot") { renderWorkspaces(); renderCondRules(); renderRemembered(); }
      });
    });

    function onHydrated() {
      if (byId("togglePipSfx")) byId("togglePipSfx").checked = Boolean(state.config.pipSfx);
      if (byId("toggleBrowserBridge")) byId("toggleBrowserBridge").checked = state.config.browserBridgeEnabled !== false;
      if (byId("toggleClipPrivacy")) byId("toggleClipPrivacy").checked = state.config.privacyClipboardFilter !== false;
      renderWorkspaces();
      renderCondRules();
      renderRemembered();
      refreshStartup();
    }

    enhanceClipboardCards();
    enhanceNotifications();
    window.VeylV5Plus = { onHydrated, runUndo, captureShotMode };
  };
})();
