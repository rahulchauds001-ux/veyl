"use strict";
// UI-only coordinator. Glance and Peek read the existing timers and event streams.
// An active Peek keeps the same target until the user switches or leaves.
window.createIsland = function createIsland(api) {
  const {state:s,el:e,pip,byId:$,invoke,isTauri,feedback,persistConfig,beginMorph,
    setExpanded,switchTab,localDate,formatSec,renderShelf,battery}=api;
  const shell=e.shell, compact=shell.querySelector(".compact-bar");
  const panel=$("peekPanel"), card=$("workCard"), body=$("workBody");
  const results=[], groups=new Map();
  const modal=()=>e.settingsBackdrop.classList.contains("open") || e.welcomeBackdrop.classList.contains("open");
  let initialized=false, presenting=false, manual=false, keyboard=false, blockedUntilExit=false;
  let hoverTimer, pinnedKind="", peekKind="", dl=null, staleTimer, event=null, job=null, resultUntil=0;
  let shareTimer;
  let runningShare=false, shareEpoch=0, shareFocus, cardFocus, returnToPeek=false, busyStop;
  const busy=()=>!card.hidden || runningShare || !!s.qrActiveUrl;
  const locked=()=>busy() || s.pressed || s.scrubbing || s.pinned || s.dialogOpen ||
    s.isDraggingFile || modal() || (keyboard && shell.contains(document.activeElement)) ||
    (shell.contains(document.activeElement) && document.activeElement.matches('textarea,input[type=text],input:not([type]),select'));
  const put=(node,value)=>{if(node.textContent!==String(value))node.textContent=value};
  const button=(label,action,cls="")=>{
    const b=document.createElement("button"); b.type="button"; b.className=cls;
    put(b,label);b.onclick=action;return b;
  };
  const osMotion=matchMedia("(prefers-reduced-motion: reduce)");
  function motionHint(){
    const opt=$("islandMotion").value;
    put($("motionHint"), opt==="smooth" ? "Soft opening and closing" :
      opt==="instant" ? "Opens without animation" :
      osMotion.matches?"Windows animations are off":"Windows animations are on");
  }
  osMotion.addEventListener("change",motionHint);
  $("islandMotion").onchange=()=>{
    s.config.islandMotion=$("islandMotion").value;motionHint();persistConfig();
  };
  function preferences(){
    if(s.config.hoverMode==="peek" && !s.config.hoverPreferenceSet)s.config.hoverMode="full";
    const m=s.config.hoverMode;
    $("hoverMode").value=["peek","click","full"].includes(m)?m:"full";
    $("motionRow").hidden=$("hoverMode").value!=="full";
    $("islandMotion").value=["instant","system"].includes(s.config.islandMotion)?s.config.islandMotion:"smooth";
    motionHint();
    compact.title=m==="click"?"Click to open VEYL":m==="full"?"Hover to open VEYL":"Hover for quick controls or click to open";
  }
  $("hoverMode").onchange=()=>{s.config.hoverPreferenceSet=true;s.config.hoverMode=$("hoverMode").value;preferences();persistConfig()};
  function upcoming(){
    const now=new Date(), today=localDate(now);
    let best=Infinity;event=null;
    for (const r of [...(s.config.customReminders||[]),...s.icsEvents]) {
      const time=r.snoozedUntilHhmm || r.timeHhmm || r.time;
      if(r.done || !time || r.dateIso!==today || !/^\d\d:\d\d$/.test(time))continue;
      const at=new Date(today+"T"+time).getTime();
      if(at>=now.getTime()-60000 && at<best){best=at;event={title:r.title || "Event",time,at}}
    }
  }
  function activities(){
    const a=[],p=s.pomo, b=battery();
    if(p.running || p.remainingSec>0 && p.remainingSec<p.totalSec)a.push("focus");
    if(job)a.push("job");
    if(dl)a.push("download");
    if(event && event.at-Date.now()<=15*60000 && event.at>Date.now()-60000)a.push("event");
    if(resultUntil>Date.now() && results.length)a.push("result");
    if(b && !b.plugged && b.percent<=20)a.push("power");
    if(s.media?.active)a.push("music");
    if(!a.length)a.push("home");
    if(pinnedKind && a.includes(pinnedKind))a.unshift(...a.splice(a.indexOf(pinnedKind),1));
    else pinnedKind="";
    return a;
  }
  function describe(kind){
    const p=s.pomo,m=s.media||{},b=battery();
    switch(kind){
      case "focus":return [p.mode==="break"?"Break":p.mode==="quick"?"Timer":"Focus",formatSec(p.remainingSec),p.running?"Time remaining":p.remainingSec?"Paused":"Complete","focus","Focus"];
      case "music":return [m.isPlaying?"Playing":"Paused",m.title||"Music",m.artist||"Media controls","music","Music"];
      case "power":return ["Battery",b?b.percent+"%":"—",b?.plugged?"Power connected":"Low battery · Connect power","stats","Activity"];
      case "job":return [job?.failed?"Failed":"Converting",job?job.done+"/"+job.total:"Done",job?.failed?"Check the next file":"Files saved","converter","Converter"];
      case "result":return ["Saved",results.length+" ready",results[0]?.name||"Results","converter","Results"];
      case "download":return [dl?"Downloading":"Download",dl?dl.sizeMb+" MB":"Ended",dl?.fileName||"Check Downloads for the file","files","Shelf"];
      case "event":return ["Up next",event?.time||"Today",event?.title||"Check your calendar","today","Today"];
      default:return ["VEYL",e.compactTime.textContent,"Your PC, one glance away.",s.activeTab,"Open VEYL"];
    }
  }
  function refresh(tick=false){
    if(!initialized || s.shield)return;
    if(tick){
      upcoming();
    }
    const a=activities(),kind=a[0], [label,value,detail]=describe(kind);
    // The second slot carries a short, actionable signal. Keep its width fixed.
    const secondary=a.slice(1).find(x=>x==="job" || x==="power" || x==="result") || a[1];
    if(shell.dataset.primary!==kind)shell.dataset.primary=kind;
    if(shell.dataset.secondary!==(secondary||""))shell.dataset.secondary=secondary||"";
    const extra=secondary && secondary!=="music" ? {job:job?.failed?"Failed":describe("job")[1],power:describe("power")[1],result:"Saved",download:"↓",event:event?.time,focus:describe("focus")[1]}[secondary] : "";
    put($("glanceExtra"),extra||"");$("glanceExtra").hidden=!extra;
    $("glance").hidden=kind==="home";
    put($("glanceName"),label);put($("glanceValue"),value);
    const name=[label,value,detail,secondary?describe(secondary).slice(0,2).join(" "):""].filter(Boolean).join(" · ");
    if(compact.getAttribute("aria-label")!==name)compact.setAttribute("aria-label",name);
    if(s.peek && !s.pressed)renderPeek();
  }
  function go(kind){
    const tab=describe(kind)[3];
    const fromPeek=s.peek;setExpanded(true);returnToPeek=fromPeek;
    if(!s.expanded)return;
    switchTab(tab);
    if(kind==="result")history();
    if(keyboard && card.hidden)document.querySelector(".dock-icon-btn.active")?.focus();
  }
  function renderPeek(){
    const k=peekKind, [title,value,detail,tab,caption]=describe(k);
    put($("peekName"),k==="music"?value:title+(k==="home"?"":"  ·  "+value));
    put($("peekDetail"),detail);
    const a=activities(), index=a.indexOf(k);
    const other=a.length>1 || index<0?a[(index+1)%a.length]:"";
    const swap=$("peekSwap");
    put(swap,other?describe(other)[4]+"  ⇄":"Commands");
    swap.onclick=()=>{if(!other)return api.commands().toggle();
      peekKind=pinnedKind=other;pip.orient();refresh()};
    const one=$("peekOne"), two=$("peekTwo"), open=$("peekFull");
    function assign(b,text,fn,disabled=false){put(b,text);b.disabled=disabled;b.onclick=fn}
    const route=t=>()=>go(t);
    assign(open,caption+"  →",route(k));
    switch(k){
      case "focus":{
        const p=s.pomo;
        assign(one,p.running?"Pause":p.remainingSec?"Resume":"Restart",api.togglePomodoro);
        assign(two,"+5 min",()=>{
          p.totalSec+=300;p.remainingSec+=300;
          if(p.running)p.deadline+=300000;api.renderPomodoro();
        },p.totalSec>=10800 || !p.remainingSec);
        break;
      }
      case "music":
        assign(one,s.media?.isPlaying?"Pause":"Play",()=>$("btnPlayPause").click(),!s.media?.active);
        assign(two,"Next",()=>$("btnNext").click(),!s.media?.active);break;
      case "event":
        assign(one,"Prepare",()=>{go(k);prepare()},!event);
        assign(two,"Notes",()=>{setExpanded(true);switchTab("notes")});break;
      case "result":
        assign(one,"Phone QR",()=>{go(k);if(results.length===1)share(results[0].path)});
        assign(two,"Show",()=>reveal(results[0]));break;
      case "job":
        assign(one,"Results",route("result"),!results.length);
        assign(two,"Queue",route(k));assign(open,"Open VEYL",route("home"));break;
      default:
        assign(one,s.pomo.running?"Focus":"5 min",s.pomo.running?route("focus"):()=>api.startQuickTimer(5),!s.pomo.running && s.pomo.remainingSec<s.pomo.totalSec && s.pomo.remainingSec>0);
        assign(two,s.config.dndEnabled?"DND on":"DND off",()=>{e.btnDndToggle.click();refresh()});
    }
  }
  function exitPeek(){
    if(s.expanded)returnToPeek=false;
    s.peek=false;shell.classList.remove("peeking");panel.inert=true;peekKind="";
    clearTimeout(hoverTimer);hoverTimer=null;
  }
  function openPeek(){
    if(!initialized || s.expanded || s.shield || s.inGame || s.peek || modal() || s.isDraggingFile)return;
    clearTimeout(s.toastTimer);shell.classList.remove("toast-mode");
    peekKind=activities()[0];s.peek=true;returnToPeek=false;
    shell.classList.add("peeking");panel.inert=false;renderPeek();
    pip.orient();beginMorph(false);
  }
  // Button presses, drag gestures and pass-through motion never arm hover.
  function arm(ev){
    if(s.expanded || s.peek || !initialized || s.shield || s.inGame || modal() || blockedUntilExit)return;
    const r=shell.getBoundingClientRect(), m=$("hoverMode").value;
    const unsafe=ev.buttons || m==="click" || s.dialogOpen || s.pressed || ev.target.closest("#pip") ||
      ev.clientX<r.left+5 || ev.clientX>r.right-5 || shell.classList.contains("toast-mode");
    if(unsafe){clearTimeout(hoverTimer);hoverTimer=null;return}
    if(!hoverTimer)hoverTimer=setTimeout(()=>{
      hoverTimer=null;
      if(s.pressed || s.shield || blockedUntilExit || s.isDraggingFile || s.inGame || s.expanded ||
         !shell.matches(":hover") || $("pip").matches(":hover") || modal() || s.dialogOpen)return;
      if(m==="full")setExpanded(true,"hover");else openPeek();
    },m==="full"?34:75);
  }
  shell.addEventListener("mouseenter",arm);
  shell.addEventListener("mousemove",arm);
  shell.addEventListener("mouseleave",()=>{blockedUntilExit=false;clearTimeout(hoverTimer);hoverTimer=null});
  shell.addEventListener("click",ev=>{
    if(s.shield || s.expanded || ev.target.closest("button,input,select") || s.isDraggingFile)return;
    if(s.peek)go(peekKind);
    else if(!shell.classList.contains("toast-mode"))go(activities()[0]);
  });
  document.addEventListener("pointerdown",ev=>{
    keyboard=false;s.pressed=shell.contains(ev.target);
    if(s.pressed){clearTimeout(hoverTimer);hoverTimer=null}
  },true);
  for(const name of ["pointerup","pointercancel","blur"])window.addEventListener(name,()=>{s.pressed=false},true);
  document.addEventListener("keydown",ev=>{
    if(ev.key==="Tab")keyboard=true;
    if(ev.key==="ArrowDown" && ev.target===compact && !s.shield){
      ev.preventDefault();keyboard=true;openPeek();$("peekOne").focus()
    }
    if(ev.key==="Escape" && !s.shield && !modal() && !busy() && !api.commands()?.isOpen()){
      blockedUntilExit=shell.matches(":hover");
      if(s.expanded && returnToPeek && !s.pinned && !s.dialogOpen && !s.isDraggingFile &&
        !e.audioOutMenu.classList.contains("open") && !e.alertDrawer.classList.contains("open")){
        ev.preventDefault();ev.stopImmediatePropagation();setExpanded(false);openPeek();
        if(keyboard)$("peekOne").focus()
      }
    }
  },true);
  function shield(){
    if(!initialized)return;
    const next=presenting || manual;
    const exit=$("shieldExit");
    exit.disabled=presenting;
    put(exit,presenting?"Presentation · Hidden":"Privacy on · Reveal");
    if(next===s.shield)return;
    if(next){
      resultUntil=0;pinnedKind="";
      api.closeSettings();api.commands()?.close();closeCard();
      if(s.qrActiveUrl || runningShare)e.btnCloseQr.click();
      clearTimeout(s.toastTimer);shell.classList.remove("toast-mode");
      s.pinned=false;s.isDraggingFile=false;returnToPeek=false;
      e.btnPinNotch.classList.remove("pinned");e.btnPinNotch.setAttribute("aria-pressed","false");
      setExpanded(false);exitPeek();$("inlineFeedback").hidden=true;
      e.usbPillBar.style.display="none";blockedUntilExit=true;
    }
    s.shield=next;
    document.body.classList.toggle("private",next);exit.hidden=!next;
    if(!next)blockedUntilExit=shell.matches(":hover");
    pip.sync();api.syncBeatTimer();api.updateSurfaceShape();refresh(true);
  }
  function toggleShield(){
    if(!initialized || presenting)return;
    manual=!manual;s.config.manualPrivacy=manual;shield();persistConfig()
  }
  $("shieldToggle").onclick=toggleShield;$("shieldExit").onclick=toggleShield;
  function listen(name,fn){
    if(isTauri && window.__TAURI__.event)window.__TAURI__.event.listen(name,ev=>fn(ev.payload));
  }
  let presentationSeq=0;
  listen("presentation-mode",v=>{presentationSeq++;presenting=!!v;shield()});
  listen("toggle-shield",toggleShield);
  listen("qr-status", info => {
    if (!info || !s.qrActiveUrl) return;
    if (info.state === "connected") {
      put($("qrCountdown"), "Phone connected");
      put(e.qrUrlText, info.detail || "Tap Download on your phone");
    } else if (info.state === "transferring") {
      clearInterval(shareTimer);
      put($("qrCountdown"), "Transferring…");
      put(e.qrUrlText, info.detail || "Sending file to phone…");
    } else if (info.state === "complete") {
      clearInterval(shareTimer);
      put($("qrCountdown"), "✓ Sent to phone");
      put(e.qrUrlText, "Transfer complete — closing automatically");
      pip.react("done", 1800);
      setTimeout(() => { if (s.qrActiveUrl) stop(); }, 1500);
    } else if (info.state === "expired") {
      if (s.qrActiveUrl) { stop(); feedback("Share link expired"); }
    }
  });
  listen("display-layout",()=>{s.hitKey=null;api.updateSurfaceShape();api.syncHitbox()});
  function ready(){
    initialized=true;manual=!!s.config.manualPrivacy;
    preferences();shield();refresh(true);
    const seq=presentationSeq;
    if(isTauri)invoke("presentation_active").then(v=>{if(seq===presentationSeq && typeof v==="boolean"){presenting=v;shield()}}).catch(()=>{});
  }
  function download(data){
    dl=data?.fileName?data:null;refresh();
    clearTimeout(staleTimer);
    if(dl)staleTimer=setTimeout(()=>{dl=null;refresh()},8500);
  }


  // Session-only cards. Paths and labels are user data, never markup.
  const dashboard=shell.querySelector(".expanded-view");
  dashboard.append(e.qrShareOverlay);
  e.qrShareOverlay.setAttribute("role","group");
  e.qrShareOverlay.setAttribute("aria-label","Phone sharing");
  function layers(){
    const qr=!!s.qrActiveUrl;
    shell.classList.toggle("in-detail",busy());
    for(const node of dashboard.children){
      if(node!==card && node!==e.qrShareOverlay && node.id!=="inlineFeedback")
        node.inert=qr || !card.hidden;
    }
    card.inert=qr;
    for(const node of shell.querySelectorAll(".side-nav,#pip"))node.inert=qr || !card.hidden;
  }
  function showCard(title){
    if(card.hidden)cardFocus=document.activeElement;
    put($("workTitle"),title);body.replaceChildren();card.hidden=false;layers();
    $("workClose").focus({preventScroll:true});
  }
  function closeCard(){
    if(card.hidden)return;
    card.hidden=true;body.replaceChildren();layers();
    if(cardFocus?.isConnected)cardFocus.focus({preventScroll:true});
  }
  $("workClose").onclick=closeCard;
  function row(label,desc,...buttons){
    const r=document.createElement("div"), text=document.createElement("div"), h=document.createElement("b"), small=document.createElement("small");
    r.className="workRow";put(h,label);put(small,desc);text.title=desc;
    text.append(h,small);r.append(text,...buttons);body.append(r);return r;
  }
  function prepare(){
    upcoming();
    showCard(event?"Prepare  ·  "+event.time:"Today");
    row(event?.title || "No upcoming events",event?"Review your setup before joining.":"You can still check your setup.");
    row("Windows audio",s.micMuted?"Default input muted":"Check input and speaker levels",
        button("Audio output",()=>{switchTab("music");$("btnAudioOut").click()}),
        button("Notes",()=>{switchTab("notes");e.scratchpadInput.focus()},"positive"));
    row("Hide VEYL content","Enable before sharing your screen.",button("Privacy shield",toggleShield));
  }
  e.taskNext.onclick=prepare;
  function collections(){
    showCard("File groups  ·  this session");
    const input=document.createElement("input");input.maxLength=30;input.placeholder="Name this group";input.setAttribute("aria-label",input.placeholder);
    const save=()=>{
      const title=input.value.trim();
      if(!title || !s.shelfFiles.length || groups.has(title)||groups.size>=20){
        input.placeholder=!s.shelfFiles.length?"Add files first":groups.size>=20?"20 groups saved":"Choose a unique name";
        input.value="";input.focus();return;
      }
      groups.set(title,s.shelfFiles.map(f=>({...f})));collections();
    };
    const first=row("Current Shelf",s.shelfFiles.length+" files",input,button("Save",save,"positive"));
    first.onkeydown=ev=>{if(ev.key==="Enter" && ev.target===input){ev.preventDefault();ev.stopPropagation();save()}};
    for(const [title,items] of groups){
      row(title,items.length+" files",
        button("Add to Shelf",()=>{for(const f of items)if(!s.shelfFiles.some(x=>x.path===f.path))s.shelfFiles.push({...f});closeCard();renderShelf()}),
        button("Forget",()=>{groups.delete(title);collections()}));
    }
    if(!groups.size)row("Save a set of files","Add them back together until VEYL closes. The originals stay in place.");
  }
  $("collections").onclick=collections;
  function reveal(item){invoke("reveal_in_explorer",{path:item.path}).catch(()=>feedback("File not available"))}
  function addResult(item){
    if(!s.shelfFiles.some(x=>x.path===item.path)){
      s.shelfFiles.unshift({id:"result_"+Date.now(),name:item.name,path:item.path,sizeKb:item.kb,kind:/\.(mp4|mov)$/i.test(item.name)?"video":"image"});
    }
    s.shelfMode="files";switchTab("files");e.btnShelfFiles.click();renderShelf();
  }
  function history(){
    if(!results.length)return;
    showCard("Saved files  ·  this session");
    for(const r of results)row(r.name,r.path,button("Show",()=>reveal(r)),button("Shelf",()=>addResult(r)),button("Phone QR",()=>share(r.path),"positive"));
  }
  $("openHistory").onclick=history;
  const run=$("btnRunConvert");
  function queueUpdated(){
    e.convDropLabel.title="";
    if(!run.disabled && job?.failed){
      if(!s.convFiles.some(f=>f===job.item))job=null;
      put(run,job?(job.total===1?"Retry":"Resume"):"Convert");refresh();
    }
  }
  function startBatch(n){
    $("inlineFeedback").hidden=true;e.convStatus.title="";
    job={total:n,done:0};put(run,"Working…");put(e.convStatus,"Saving 1 of "+n);refresh();
  }
  function saved(item,out){
    const path=out.outputPath;
    s.lastConvertedPath=path;
    results.unshift({path,kb:out.outputKb,name:path.split(/[\\/]/).pop(),source:item.path});
    if(results.length>100)results.pop();
    job.done++;put(e.convStatus,job.done+" of "+job.total+" saved");
    $("openHistory").hidden=false;put($("openHistory"),"Results · "+results.length);
    refresh();
  }
  function failed(item,error){
    job.failed=true;job.item=item;
    const message="Failed · "+item.name;
    put(e.convStatus,message);e.convStatus.title=message+" · "+error;
    put(run,job.total===1?"Retry":"Resume");pip.react("curious",950);
    put(e.convDropLabel,error.slice(0,48));e.convDropLabel.title=error;refresh();
  }
  function finished(){
    const n=job.done;job=null;put(run,"Convert");e.convStatus.title="";
    const item=results[0];
    put(e.convStatus,n===1?item.kb+" KB  ":n+" saved  ");
    const show=button(n===1?"Show":"Review",n===1?()=>reveal(item):history,"smallLink");
    show.id="convOpenOut";e.convStatus.append(show);
    if(n===1)e.convStatus.append(button("Phone QR",()=>share(item.path),"smallLink"));
    resultUntil=Date.now()+45000;setTimeout(refresh,45100);
    pip.react("done",1450);refresh();
  }
  function endShare(){
    shareEpoch++;clearInterval(shareTimer);e.qrShareOverlay.style.display="none";
    s.qrActiveUrl="";e.qrSvgBox.replaceChildren();put(e.qrUrlText,"");put(e.qrFileName,"");
    layers();
    if(shareFocus?.isConnected)shareFocus.focus({preventScroll:true});
    shareFocus=null;
  }
  async function share(path){
    if(!path || runningShare || s.qrActiveUrl || s.shield || !s.expanded)return;
    const epoch=++shareEpoch;
    shareFocus=document.activeElement;
    runningShare=true;
    try{
      if(busyStop)await busyStop;
      if(epoch!==shareEpoch || s.shield || !s.expanded)return;
      const info=await invoke("start_qr_share",{path});
      if(epoch!==shareEpoch || s.shield || !s.expanded){
        await invoke("stop_qr_share").catch(()=>{});return;
      }
      if(!info?.url || !info?.svg)throw Error("No local network");
      s.qrActiveUrl=info.url;
      e.qrSvgBox.innerHTML=info.svg;
      put(e.qrFileName,info.fileName+" · "+info.sizeLabel);
      put(e.qrUrlText,"Trusted Wi-Fi only · Keep this open during transfer");
      e.qrShareOverlay.style.display="flex";layers();
      e.btnCloseQr.focus({preventScroll:true});
      const until=Date.now()+120000;
      const update=()=>{
        const left=Math.ceil((until-Date.now())/1000);
        if(left<=0){e.btnCloseQr.click();feedback("Sharing ended");return}
        put($("qrCountdown"),"Ready to share  ·  "+formatSec(left));
      };
      shareTimer=setInterval(update,1000);update();pip.orient();
    }catch(err){
      await invoke("stop_qr_share").catch(()=>{});feedback("Cannot share · "+String(err).slice(0,80));
    }finally{runningShare=false;layers()}
  }
  async function stop(){
    endShare();
    busyStop=invoke("stop_qr_share").catch(()=>feedback("Stop not confirmed · Link expires in two minutes"));
    await busyStop;busyStop=null;
  }
  return {ready,preferences,refresh,exitPeek,locked,busy,closeCard,download,
          queueUpdated,startBatch,saved,failed,finished,share,stop};
};

