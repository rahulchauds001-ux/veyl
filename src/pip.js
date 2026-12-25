"use strict";
// One canvas for all three island layouts. Idle time uses one-shot timers, not a render loop.
window.createPip = function createPip({state, shell, button, reduced, open}) {
  const {isTauri, invoke} = window.AuraBridge;
  const canvas = button.querySelector("canvas");
  const ctx = canvas.getContext("2d", {alpha:true});
  const colors = {
    pearl: ["#ffffff","#f2faff","#dbf0ff","#96d1ff","#619fde","#bcf0ff"],
    blush: ["#ffffff","#fff7fc","#ffdeeb","#ffb1cc","#de80a4","#ffdae7"],
    warm: ["#ffffff","#fff1e9","#ffdac8","#ff9f84","#df6554","#ffbc92"],
    dim: ["#e0eeff","#bdd7f6","#a2bada","#7291b6","#536e96","#9bcbef"],
    mint: ["#ffffff","#edfff9","#c7fff2","#87e8db","#58ada9","#baffee"],
    ai: ["#ffffff","#f3f0ff","#ddd6fe","#a78bfa","#6d28d9","#c4b5fd"]
  };
  const cache = new Map();
  function sphere(key) {
    if (cache.has(key)) return cache.get(key);
    const layer = document.createElement("canvas");
    layer.width = layer.height = 112;
    const p = layer.getContext("2d");
    const g = p.createRadialGradient(41,34,0,41,34,77);
    colors[key].forEach((color,i)=>g.addColorStop([0,.39,.66,.84,.96,1][i],color));
    p.beginPath(); p.arc(56,56,50,0,Math.PI*2); p.fillStyle=g; p.fill();
    const light=p.createRadialGradient(56,56,41,56,56,50);
    light.addColorStop(0,"#ffffff00"); light.addColorStop(.83,"#e0fcff28");
    light.addColorStop(1,"#eefaffbb"); p.fillStyle=light; p.fill();
    cache.set(key,layer);
    return layer;
  }
  const now = () => performance.now();
  let enabled=false, quiet=false, tracking=false, videoOverride=null, low=false;
  let mode="", reaction="", glanceUntil=0, lastTrack="", taps=[], press=0, held=false;
  let x=0,y=0,tx=0,ty=0,lean=0,energy=0,beat=0,nap=false;
  let raf=0, last=0, blinkAt=-1000, started=0, activeUntil=0;
  let blinkTimer, napTimer, lookTimer, reactionTimer, glanceTimer;
  let lastMotion=-Infinity, watchTimer;
  const suspended=()=>state.shield || quiet || document.hidden || state.inGame;
  // Live eyes are independent of the dashboard spring. System and Still can suppress movement.
  const calm=()=>suspended() || state.config.pipMotion==="still" ||
    (state.config.pipMotion==="system" && reduced.matches);
  const mirror=document.getElementById("pipMirror"), signal=document.getElementById("pipSignal");
  const settings=document.getElementById("settingsBackdrop");
  let received=false, trackFailed=false, trackTimer, lookUntil=0, lookX=0, lookY=0, returnTimer, lastPointer=0;
  function preview(){
    if(!settings.classList.contains("open"))return;
    const copy=mirror.getContext("2d");copy.clearRect(0,0,112,112);
    if(enabled && !state.shield)copy.drawImage(canvas,0,0);
    const info=!enabled?"Pip is off":suspended()?"Paused":state.config.pipMotion==="still"?"Still mode":
      calm()?"Windows motion is off":!tracking?"Cursor follow is off":trackFailed?"Cursor link failed · Retry":
      received?"Cursor signal received":"Move cursor outside VEYL";
    if(signal.textContent!==info){
      signal.textContent=info;signal.dataset.live=String(tracking && received && !trackFailed);
    }
  }
  const playing=()=>state.media?.active && state.media.isPlaying;
  const watching=()=>videoOverride ?? (playing() && state.media.isVideo);
  const choose=()=>state.shield || quiet || state.inGame ? "quiet" :
    reaction || (state.isDraggingFile ? "carry" : low ? "tired" :
    state.pomo.running ? "focus" : watching() ? "watch" : playing() ? "music" : nap ? "sleep" : "idle");
  function paint(t) {
    const closed = mode==="sleep" || mode==="quiet";
    const happy = mode==="love" || mode==="done";
    const wink=mode==="wink";
    const angry = mode==="grumpy";
    const age = (t-started)/1000, animate=!calm() && !reduced.matches;
    const kick = animate && age<.62 ? Math.sin(age*17)*Math.exp(-6*age) : 0;
    const progress = (t-blinkAt)/236;
    const lid = !calm() && progress>=0 && progress<1 ?
      Math.max(.085,progress<.32?1-progress/.32:(progress-.52)/.48) : 1;
    const bob = mode==="music" ? energy : 0;
    const key = angry?"warm":(mode==="love"||wink)?"blush":mode==="done"?"mint":
      (mode==="thinking"||mode==="working")?"ai":closed || mode==="tired"?"dim":"pearl";
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,112,112);
    ctx.save();
    ctx.translate(56+(animate?lean*3:0),56+(closed?3:0)-kick*6+bob*2);
    ctx.rotate((animate?lean*.085:0)+(angry?-.1:closed?-.13:0)+kick*(angry?.35:.08));
    ctx.scale(.92+kick*.038,.92-kick*.045-bob*.047);
    ctx.drawImage(sphere(key),-56,-56);
    ctx.translate(x*18,y*15-3);
    ctx.fillStyle="#081121";ctx.strokeStyle="#081121";ctx.lineCap="round";
    for(const side of [-1,1]) {
      ctx.save();ctx.translate(14.6*side,0);
      if(happy){
        const blush=ctx.createRadialGradient(side*9,10,0,side*9,10,11);
        blush.addColorStop(0,"#ff62759c");blush.addColorStop(1,"#ff627500");
        ctx.fillStyle=blush;ctx.fillRect(side*9-11,-1,22,22);ctx.fillStyle="#081121";
      }
      if (mode==="curious" && side===1)ctx.translate(0,-4);
      ctx.scale(1,lid);
      if(closed || happy || (wink && side===1)){
        ctx.lineWidth=4.3;ctx.beginPath();ctx.moveTo(-6,1);
        ctx.quadraticCurveTo(0,closed?9:-10,6,1);ctx.stroke();
      }else{
        if (angry) ctx.rotate(-.53*side);
        const h=angry?13:mode==="tired"?11:mode==="focus"?17:mode==="attentive"?29:mode==="thinking"?21:mode==="working"?26:mode==="carry"?27:23;
        ctx.beginPath();ctx.roundRect(-6.6,-h/2,13.2,h,angry?[1,1,6,6]:6);ctx.fill();
        if(!angry){
          ctx.fillStyle="white";ctx.beginPath();ctx.arc(-1.6,-h/2+4,2.15,0,Math.PI*2);ctx.fill();
        }
        if(mode==="watch"){ctx.fillStyle="#649add";ctx.fillRect(-4.2,3,8.4,3.2)}
        if(mode==="thinking"||mode==="working"){ctx.fillStyle="#c4b5fd";ctx.beginPath();ctx.arc(2.5,-h/2+4,1.9,0,Math.PI*2);ctx.fill();}
      }
      ctx.restore();
    }
    if(mode==="love"||mode==="done"||wink){
      ctx.lineWidth=2.6; ctx.beginPath();ctx.moveTo(-3,7);ctx.quadraticCurveTo(0,11,3,7);ctx.stroke();
    }
    ctx.restore();
    if(settings.classList.contains("open"))preview();
  }
  // Look at the artwork when the island opens, then hand attention back to the cursor.
  function lookAtTrack(){
    clearTimeout(trackTimer);clearTimeout(returnTimer);lookUntil=0;
    if(!enabled || calm() || !playing())return;
    const large=state.expanded;
    if(large && !["music","lyrics"].includes(state.activeTab)){wake(180);return;}
    trackTimer=setTimeout(()=>{
      if(!enabled || calm() || !playing() || state.expanded!==large || reaction || state.isDraggingFile)return;
      const el=document.getElementById(large?(state.activeTab==="lyrics"?"albumCoverLyrics":"albumCover"):"compactArt");
      const art=el.getBoundingClientRect(),face=button.getBoundingClientRect();
      const dx=art.left+art.width/2-face.left-face.width/2;
      const dy=art.top+art.height/2-face.top-face.height/2;
      const dist=Math.max(1,Math.hypot(dx,dy));
      lookX=art.width?dx/dist:.9;lookY=art.width?dy/dist:.35;
      lookUntil=now()+740;wake(780);
      returnTimer=setTimeout(()=>{lookUntil=0;wake(300)},750);
    },large?260:80);
  }
  function target() {
    if(calm() || mode==="sleep") return [0,0];
    if(now()<lookUntil && playing() && !reaction)return [lookX,lookY];
    if(mode==="music" && now()-lastMotion>=1700)return state.expanded?(state.activeTab==="music"?[.48,.85]:[0,.42]):[.7,.2];
    if(mode==="focus")return [tx*.62,ty*.62];
    if(mode==="watch" && now()-lastMotion>=1400)return [0,.86];
    if(mode==="tired")return [tx*.5,.47];
    if(mode==="thinking")return [0.45,-0.55];
    if(mode==="working")return [Math.sin(now()*0.006)*0.7,0.35];
    if(mode==="carry")return [tx,.7];
    return [tx,ty];
  }
  function tick(t){
    raf=0;
    if(!enabled || calm())return;
    const dt=Math.max(1,Math.min(t-last,75));last=t;
    const [gx,gy]=target();
    x+=(gx-x)*(1-Math.exp(-dt/66));
    y+=(gy-y)*(1-Math.exp(-dt/76));
    lean+=(x-lean)*(1-Math.exp(-dt/145));
    energy+=(beat-energy)*(1-Math.exp(-dt/80));
    paint(t);
    if(t<activeUntil || Math.abs(x-gx)+Math.abs(y-gy)+Math.abs(x-lean)+Math.abs(beat-energy)>.018) wake();
  }
  function wake(ms=0){
    if(!enabled||calm())return;
    if(ms)activeUntil=Math.max(activeUntil,now()+ms);
    if(!raf)raf=requestAnimationFrame(tick);
  }
  function blink(double=false){
    clearTimeout(blinkTimer);
    if(!enabled||calm()||["sleep","love","done"].includes(mode))return;
    blinkTimer=setTimeout(()=>{
      blinkAt=now();wake(275);blink(!double && Math.random()<.11);
    },double?329:2200+Math.random()*2350);
  }
  function rest(){
    clearTimeout(napTimer);clearTimeout(lookTimer);
    if(!enabled || calm() || mode!=="idle")return;
    lookTimer=setTimeout(()=>{tx=(Math.random()>.5?.7:-.7);ty=.25;wake()},6500+Math.random()*5500);
    napTimer=setTimeout(()=>{nap=true;sync()},55000);
  }
  function sync(){
    const visible=state.config.onboarded && state.config.pipEnabled!==false;
    const changed=enabled!==visible;
    enabled=visible;
    if (!enabled || suspended()) {
      reaction="";nap=false;taps=[];
      clearTimeout(reactionTimer);
      stopPress();
    }
    const next=choose();
    const track=!!(enabled && state.config.pipFollow!==false && !calm());
    const refresh=changed || track!==tracking || mode!==next || calm()!==button.classList.contains("still");
    if(track!==tracking || (trackFailed && track)){
      tracking=track;received=trackFailed=false;tx=ty=0;clearTimeout(glanceTimer);
      if(isTauri) invoke("set_pip_tracking",{enabled:track}).catch(()=>{
        if(tracking && track){trackFailed=true;preview()}
      });
    }
    if(!refresh)return;
    button.hidden=!enabled;
    shell.classList.toggle("has-pip",enabled);
    button.classList.toggle("still",calm());
    if(!enabled || calm()){
      cancelAnimationFrame(raf);raf=0;
      clearTimeout(trackTimer);clearTimeout(returnTimer);clearTimeout(watchTimer);
      glanceUntil=lookUntil=0;
      x=y=lean=energy=beat=0;
    }
    mode=next;started=now();blinkAt=-1000;
    button.dataset.mood=mode;
    button.title="Pip · Tap to interact · Hold for "+(state.pomo.running?"Focus":playing()?"music controls":"Shelf")+" · Right-click to toggle Watch";
    if(mode!=="music")beat=energy=0;
    if(enabled){paint(started);wake(620)}
    rest();blink();
  }
  function playPipSfx(kind){
    if(!state.config?.pipSfx || state.shield || state.inGame)return;
    try{
      const AC=window.AudioContext||window.webkitAudioContext; if(!AC)return;
      const a=new AC(), o=a.createOscillator(), g=a.createGain(), t=a.currentTime;
      o.type="sine";
      const freq=kind==="grumpy"?210:kind==="done"?740:kind==="attentive"?580:480;
      o.frequency.setValueAtTime(freq,t);
      o.frequency.exponentialRampToValueAtTime(kind==="grumpy"?150:freq*1.28,t+0.09);
      g.gain.setValueAtTime(0.001,t); g.gain.exponentialRampToValueAtTime(0.06,t+0.015);
      g.gain.exponentialRampToValueAtTime(0.0001,t+0.12);
      o.connect(g); g.connect(a.destination); o.start(t); o.stop(t+0.13);
      setTimeout(()=>a.close().catch(()=>{}),220);
    }catch{}
  }
  function react(name,ms=1350){
    if(!enabled || suspended())return;
    playPipSfx(name);clearTimeout(reactionTimer);reaction=name;nap=false;sync();
    reactionTimer=setTimeout(()=>{reaction="";sync()},ms);
  }
  function gaze(dx,dy,glance=false){
    if(!tracking || !Number.isFinite(dx+dy))return;
    clearTimeout(glanceTimer);
    if(!glance && now()<glanceUntil){
      glanceTimer=setTimeout(()=>gaze(dx,dy),glanceUntil-now()+1);
      return;
    }
    lastMotion=now();
    if(glance)glanceUntil=now()+370;
    clearTimeout(watchTimer);
    if(playing())watchTimer=setTimeout(()=>wake(320),watching()?1420:1720);
    tx=Math.max(-1,Math.min(1,dx));ty=Math.max(-1,Math.min(1,dy));
    if(nap){nap=false;sync()}
    rest();wake();
  }
  if(isTauri && window.__TAURI__.event){
    const listen=(k,fn)=>window.__TAURI__.event.listen(k,e=>fn(e.payload));
    listen("pip-gaze",([dx,dy,switched])=>{
      if(!tracking)return;
      if(!switched && !received){received=true;trackFailed=false;preview()}
      if(!switched && now()-lastPointer<75 && shell.matches(":hover"))return;
      gaze(dx/14,dy/14,switched);
    });
    listen("pip-quiet",value=>{quiet=!!value;sync()});
    listen("pip-battery",value=>{low=!!value;sync()});
    listen("pip-completed",()=>react("done",1800));
  }
  document.addEventListener("pointermove",e=>{
    if(!tracking || (isTauri && !shell.contains(e.target)))return;
    lastPointer=now();
    const b=button.getBoundingClientRect();
    gaze((e.clientX-b.left-b.width/2)/95,(e.clientY-b.top-b.height/2)/110);
  },{passive:true});
  const stopPress=()=>{clearTimeout(press);press=0};
  button.addEventListener("pointerdown",e=>{
    if(e.button!==0)return;
    stopPress();held=false;
    button.setPointerCapture(e.pointerId);
    press=setTimeout(()=>{held=true;taps=[];open()},520);
  });
  button.addEventListener("pointermove",e=>{
    if(!press)return;
    const r=button.getBoundingClientRect();
    if(e.clientX<r.left-4||e.clientX>r.right+4||e.clientY<r.top-4||e.clientY>r.bottom+4){stopPress();held=true}
  });
  for(const name of ["pointerup","pointercancel","lostpointercapture"])button.addEventListener(name,stopPress);
  button.addEventListener("click",e=>{
    e.stopPropagation();
    if(held && e.detail){held=false;return}
    if(e.shiftKey){open();return}
    if(nap){nap=false;sync()}
    const t=now();taps=taps.filter(at=>t-at<950);if(e.isTrusted && e.detail>0)taps.push(t);
    if(taps.length>=3){react("grumpy",820);taps=[]}
    else if(taps.length===2)react("wink",740);
    else react("love",960);
  });
  button.addEventListener("contextmenu",e=>{
    e.preventDefault();e.stopPropagation();stopPress();
    videoOverride=!watching();nap=false;sync();
  });
  reduced.addEventListener("change",sync);
  document.addEventListener("visibilitychange",()=>{stopPress();sync()});
  let wasPlaying=false;
  return {sync,react,preview,lookAtTrack,orient(){if(tracking && !nap)gaze(.86,.45,true)},
    battery(value){if(low!==value){low=value;sync()}},
    media(m){
      const key=m?.active?JSON.stringify([m.artist,m.title]):"";
      const changed=key!==lastTrack,startedPlaying=playing()&&!wasPlaying;
      if(changed){lastTrack=key;videoOverride=null;nap=false}
      wasPlaying=playing();sync();
      if(changed || startedPlaying)lookAtTrack();
    },
    level(value){
      if(!enabled || calm() || mode!=="music")return;
      const next=Math.round(Math.sqrt(value)*10)/10;
      if(beat!==next){beat=next;wake()}
    }
  };
};
