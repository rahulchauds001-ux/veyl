"use strict";
// Local command palette. User text is data, never a command line.
// No query history. Only explicitly starred stable action IDs enter the profile.
window.createCommandBar = function createCommandBar(api) {
  const {state,el,pip,invoke,isTauri,feedback,switchTab}=api;
  const $=id=>document.getElementById(id);
  const panel=$("cmdPanel"), input=$("cmdQuery"), list=$("cmdList"), opener=$("cmdOpen");
  const info=$("cmdInfo"), hint=$("cmdHint");
  let request=0, debounce, rows=[], index=0, busy=false, apps=[], appsAt=0, appPromise;
  let windows=null, windowPromise=null, session=0;
  const isOpen=()=>!panel.hidden;
  let cacheDelay=30000, cacheTimer;
  function releaseApps() {
    clearTimeout(cacheTimer);
    if (isOpen() || !apps.length) return;
    const clear=()=>{apps=[];appsAt=0};
    if (!cacheDelay) clear();
    else cacheTimer=setTimeout(clear,cacheDelay);
  }
  function setProfile(profile) {
    cacheDelay=profile==="Lite"?0:profile==="Standard"?90000:30000;
    releaseApps();
  }
  const keys=()=>Array.isArray(state.config.commandPins)?state.config.commandPins:[];
  const text=(tag,value,css)=>{
    const n=document.createElement(tag);n.textContent=value;n.className=css||"";return n;
  };
  const icons={
    app:"M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
    window:"M3 5h18v14H3zM3 10h18M7 7.5h.1",
    file:"M5 3h9l5 5v13H5zM14 3v6h5M9 13h6M9 17h4",
    folder:"M2 6a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z",
    timer:"M12 6a8 8 0 1 0 .01 0M10 2h4M12 10v4l3 1M18 7l2-2",
    mic:"M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1M12 18v4",
    audio:"M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14",
    web:"M12 2a10 10 0 1 0 .01 0M2 12h20M12 2q-9 10 0 20M12 2q9 10 0 20",
    system:"M3 6h10M17 6h4M3 12h4M11 12h10M3 18h10M17 18h4M13 4v4h4V4zM7 10v4h4v-4zM13 16v4h4v-4z",
    tab:"M4 6h16a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H4a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3zM8 6v12",
    math:"M3 7h7M6.5 3.5v7M14 7h7M4 15l5 5M4 20l5-5M14 16h7M14 20h7",
    star:"M12 2l3 6.4 7 .9-5.1 5 1.3 7L12 18l-6.2 3.3 1.3-7-5.1-5 7-.9z"
  };
  function icon(id){
    const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
    svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");
    const path=document.createElementNS(svg.namespaceURI,"path");path.setAttribute("d",icons[id]||icons.tab);
    svg.append(path);return svg;
  }
  function select(n,scroll=true){
    index=rows.length?(n+rows.length)%rows.length:0;
    for(let i=0;i<rows.length;i++)list.children[i].setAttribute("aria-selected",String(i===index));
    const row=rows[index];
    if(!row){input.removeAttribute("aria-activedescendant");hint.textContent="";return}
    const node=list.children[index];input.setAttribute("aria-activedescendant",node.id);
    if(scroll){
      const y=node.offsetTop;
      if(y<list.scrollTop)list.scrollTop=y;
      if(y+node.offsetHeight>list.scrollTop+list.clientHeight)list.scrollTop=y+node.offsetHeight-list.clientHeight;
    }
    hint.textContent=row.reveal?"Ctrl + Enter  ·  Show in folder":"↑ ↓   Select     ↵   Run";
  }
  function paint(items,caption,empty="No matches. Try “app chrome”, “file report” or “web …”."){
    rows=items;list.replaceChildren();list.scrollTop=0;info.textContent=caption;
    for(const [i,r] of rows.entries()){
      const node=text("div","","cmd-row");node.id="cmd-item-"+i;node.setAttribute("role","option");
      const lead=text("span","","cmd-symbol "+r.icon);lead.append(icon(r.icon));
      const name=text("span",r.name,"cmd-name");name.title=r.name;
      const detail=text("span",r.detail,"cmd-detail");detail.title=r.detail;
      node.append(lead,name,detail);
      if(r.key){
        const star=text("button","","cmd-star");star.type="button";
        star.setAttribute("aria-pressed",String(keys().includes(r.key)));
        star.title=keys().includes(r.key)?"Remove favourite":"Add favourite";
        star.setAttribute("aria-label",star.title+" · "+r.name);star.tabIndex=-1;
        star.append(icon("star"));star.onclick=e=>{e.stopPropagation();pin(r)};
        node.append(star);
      } else node.append(text("span","↵","cmd-enter"));
      node.onpointermove=e=>{if(e.pointerType==="mouse" && i!==index)select(i,false)};
      node.onmousedown=e=>e.preventDefault();
      node.onclick=()=>run(r,false);list.append(node);
    }
    if(!rows.length)list.append(text("div",empty,"cmd-empty"));
    select(0);
  }
  function pin(row){
    if(!row?.key||busy)return;
    const k=keys().filter(id=>id!==row.key);
    if(k.length===keys().length){
      if(k.length>=8){info.textContent="8 favourites max. Unstar one first.";return}
      k.push(row.key);
    }
    state.config.commandPins=k;api.persistConfig();search();input.focus();
  }
  function action(key,name,detail,icon,perform,aliases=""){
    return {key,name,detail,icon,perform,aliases};
  }
  function native(kind,id,name,detail,icon=kind,aliases="",query=""){
    const saved=["system","app"].includes(kind)?kind+"/"+id:null;
    const row=action(saved,name,detail,icon,async reveal=>{
      await invoke("command_run",{kind,id,query,reveal});
      return {external:true};
    },aliases);
    row.reveal=kind==="file"||kind==="app";return row;
  }
  const insert=(name,detail,icon,value)=>action(null,name,detail,icon,()=>({insert:value}));
  const shortcut=(id,name,search,ico="system")=>native("system",id,name,ico==="folder"?"Folder":"Windows",ico,search);
  const timer=min=>action(null,"Start "+min+" min timer","Focus","timer",()=>{
    if(state.pomo.running)throw Error("Timer already running. Pause it in Focus first.");
    api.startQuickTimer(min,"");return {tab:"focus",msg:"Timer started"};
  });
  const audio=(capture,muted)=>action((capture?"mic":"sound")+"/"+muted,(muted?"Mute ":"Unmute ")+(capture?"microphone":"speakers"),
    "Audio",capture?"mic":"audio",async()=>{
      const v=await invoke("set_audio_mute",{capture,muted});
      if(capture)state.micMuted=v;else state.speakerMuted=v;
      api.updateAudioButtons();return {msg:(capture?"Mic":"Speakers")+(v?" muted":" on")};
    },(capture?"mic ":"speaker sound ")+(muted?"mute off band":"unmute on chalu"));
  const media=(id,name,alias)=>action("media/"+id,name,"Media","audio",async()=>{
    if(!state.media?.active)throw Error("No active media session");
    await invoke("media_action",{action:id});await api.pollMediaAndAudio();return {msg:name};
  },alias);
  function catalog(){
    return [
      shortcut("downloads","Downloads","download folder","folder"),
      action("focus25","Start 25 min focus","Focus","timer",()=>{
        if(state.pomo.running)throw Error("A timer is already running.");
        api.startQuickTimer(25,"Focus session");return {tab:"focus",msg:"Focus started"};
      },"pomodoro timer"),
      insert("Switch window","win …","window","win "),
      insert("Find a file","file …","file","file "),
      insert("Search installed apps","app …","app","app "),
      insert("Change audio output","output …","audio","output "),
      insert("Adjust app volume","mix spotify 30","audio","mix "),
      action("clipboard","Clipboard history","VEYL","file",()=>({tab:"files",button:"btnShelfClip"}),"clipboard clips"),
      insert("Search Google","web …","web","web "),
      insert("Search YouTube","yt …","web","yt "),
      insert("Append a note","note …","file","note "),
      insert("Set volume","volume 0–100","audio","volume "),
      insert("Start a timer","timer 1–180","timer","timer "),
      action("timerToggle",state.pomo.running?"Pause timer":"Resume timer","Focus","timer",()=>{
        if(!state.pomo.running && (state.pomo.remainingSec<=0||state.pomo.remainingSec>=state.pomo.totalSec))throw Error("No paused timer");
        api.togglePomodoro();return {tab:"focus"};
      },"timer pause resume"),
      audio(true,true),audio(true,false),audio(false,true),audio(false,false),
      media("toggle","Play / pause","music toggle song"),media("next","Next track","next song skip"),media("prev","Previous track","previous song back"),
      action("dnd","Turn "+(state.config.dndEnabled?"off":"on")+" Do Not Disturb","VEYL","system",()=>{
        state.config.dndEnabled=!state.config.dndEnabled;api.syncDndUi();api.persistConfig();
        return {msg:state.config.dndEnabled?"DND on":"Manual DND off"};
      },"dnd silence"),
      action("awake",state.keepAwake?"Allow sleep":"Keep awake","VEYL","system",async()=>{
        state.keepAwake=await invoke("toggle_keep_awake",{enabled:!state.keepAwake});
        el.btnKeepAwake.classList.toggle("active",state.keepAwake);return {msg:state.keepAwake?"Keep awake on":"Keep awake off"};
      },"keep awake prevent sleep"),
      ...[["explorer","This PC","computer file explorer my pc mera computer"],["desktop","Desktop"],["documents","Documents"],["pictures","Pictures","photos images"],["videos","Videos"]].map(([id,name,a])=>shortcut(id,name,a||"folder","folder")),
      ...[["taskmgr","Task Manager","processes"],["notepad","Notepad","text editor"],["calc","Calculator","calc"],["snip","Take a screenshot","snipping tool screen capture"]].map(([id,name,a])=>shortcut(id,name,a,"app")),
      ...[["bluetooth","Bluetooth"],["display","Display","brightness resolution monitors"],["sound","Sound settings","audio output input"],["network-wifi","Wi-Fi","wifi internet"],["windowsupdate","Windows Update"],["appsfeatures","Installed apps"],["mousetouchpad","Mouse"],["powersleep","Power and sleep","battery"],["privacy-microphone","Microphone privacy"],["printers","Printers"],["storagesense","Storage"],["personalization","Personalization","wallpaper"],["defaultapps","Default apps"]].map(([id,n,a])=>shortcut(id,n,"settings "+(a||""))),
      ...[["music","Music","player"],["lyrics","Lyrics","song words"],["today","Today","calendar inbox notifications"],["focus","Focus","timers"],["notes","Scratchpad","notes"],["stats","Activity","stats cpu ram gpu"],["files","Shelf","clipboard file drop qr"],["converter","Converter","convert compress"]].map(([id,n,a])=>action("tab/"+id,n,"VEYL","tab",()=>({tab:id}),a)),
      action("prefs","VEYL settings","VEYL","system",()=>({button:"btnOpenSettings"}),"preferences"),
      action("mixer","Volume mixer","VEYL","audio",()=>({tab:"music",button:"btnAppMixer"}),"per app volume"),
      ...apps
    ];
  }
  const normalize=s=>s.toLowerCase().replace(/[._\-]/g," ").replace(/\s+/g," ").trim();
  function match(items,term){
    const q=normalize(term), parts=q.split(" ");
    if(!q)return items.slice(0,60);
    return items.map(r=>{
      const name=normalize(r.name),alias=normalize(r.aliases||"");
      const score=name===q?0:alias===q?1:name.startsWith(q)?2:name.includes(q)?3:parts.every(k=>(name+" "+alias).includes(k))?4:9;
      return {r,score};
    }).filter(o=>o.score<9).sort((a,b)=>a.score-b.score).slice(0,50).map(o=>o.r);
  }
  function parse(raw){
    let m;
    const q=raw.toLowerCase().replace(/\s+(?:kar do|kardo|kro|कर दो)$/i,"").trim();
    if(window.VeylV5?.parseSmartCommand){
      const smart=window.VeylV5.parseSmartCommand(raw,q,action);
      if(smart && smart.length)return smart;
    }
    if((m=raw.match(/^(web|search|google|yt|youtube|सर्च)\s+(.+)$/i))){
      const yt=/^(yt|youtube)$/i.test(m[1]);
      return [native("web",yt?"youtube":"google",m[2],yt?"Search YouTube":"Search Google","web","",m[2])];
    }
    if((m=raw.match(/^(?:note|नोट)\s+(.+)/i))){
      const line=m[1].trim();
      return [action(null,"Add “"+line+"”","Scratchpad","file",()=>{
        const pad=el.scratchpadInput;pad.value+=(pad.value?"\n":"")+line;pad.dispatchEvent(new Event("input",{bubbles:true}));
        return {tab:"notes",msg:"Added to Scratchpad"};
      })];
    }
    if((m=q.match(/^(?:set )?(?:vol(?:ume)?|आवाज़|वॉल्यूम)\s*(\d{1,3})\s*%?$/))){
      const percent=Number(m[1]);
      if(percent>100)return [];
      return [action(null,"Set volume to "+percent+"%","Speakers","audio",async()=>{
        await invoke("set_volume",{percent});state.volume=percent;state.volumeUntil=performance.now()+1600;
        el.volSlider.value=percent;return {msg:"Volume "+percent+"%"};
      })];
    }
    if((m=q.match(/^(?:start\s+)?(?:timer|focus|टाइमर)\s*(\d{1,3})(?:\s*(?:m|min|mins|minutes?|मिनट))?$/)) ||
       (m=q.match(/^(\d{1,3})\s*(?:m|min|mins|minutes?|मिनट)(?:\s+(?:ka|का))?\s*(?:timer|focus|टाइमर)?$/))){
      const min=Number(m[1]);return min>=1 && min<=180?[timer(min)]:[];
    }
    if(/^(mic|microphone|माइक) (on|off|mute|unmute|chalu|band|बंद|चालू)$/.test(q))return [audio(true,/(?: off| mute| band| बंद)$/.test(q))];
    if(/^dnd (on|off|chalu|band)$/.test(q)){
      const desired=q.endsWith("on")||q.endsWith("chalu");
      return [action(null,"Turn DND "+(desired?"on":"off"),"VEYL","system",()=>{
        state.config.dndEnabled=desired;api.syncDndUi();api.persistConfig();return {msg:desired?"DND on":"Manual DND off"};
      })];
    }
    if(/^[=\d.()+*%\s/\-]+$/.test(q)&&/[=+*/%\-]/.test(q)){
      const answer=api.calculate(q.replace(/^=/,""));
      return answer===null?[]:[action(null,"= "+answer,"Copy result","math",async()=>{
        await invoke("copy_to_clipboard",{text:answer});return {msg:"Copied "+answer};
      })];
    }
    return null;
  }
  function search(){
    clearTimeout(debounce);
    const stamp=++request,raw=input.value.trim(),q=raw.toLowerCase();
    if(!isOpen())return;
    const audioMode=q.match(/^(mix|output)(?:\s+(.*))?$/);
    if(audioMode){
      const mixer=audioMode[1]==="mix",term=audioMode[2]||"";
      const parts=mixer&&term.match(/^(.+?)\s+(\d{1,3}%?|mute|unmute)$/);
      if(mixer && !parts)return paint([],"Per-app volume","Type mix spotify 30, mix chrome mute or mix discord unmute.");
      const level=parts?Number(parts[2].replace("%","")):NaN;
      if(level>100)return paint([],"Per-app volume","Choose a volume from 0 to 100.");
      paint([],"Audio","Reading Windows audio devices…");
      debounce=setTimeout(async()=>{
        try{
          const items=await invoke(mixer?"get_app_audio_sessions":"get_audio_devices");
          if(stamp!==request || !isOpen())return;
          const options=(items||[]).filter(x=>normalize(x.name).includes(normalize(mixer?parts[1]:term))).map(x=>{
            if(!mixer)return action(null,x.name,x.isDefault?"Current output":"Use output","audio",async()=>{
              if(!x.isDefault)await invoke("set_default_audio_device",{id:x.id});
              return {msg:"Output · "+x.name};
            });
            const volume=Number.isFinite(level)?level:null,muted=volume===null?parts[2]==="mute":null;
            const name=volume!==null?x.name+" → "+volume+"%":(muted?"Mute ":"Unmute ")+x.name;
            return action(null,name,"Now "+(x.muted?"muted":x.volume+"%"),"audio",async()=>{
              await invoke("set_app_audio_volume",{pid:x.pid,volume,muted});return {msg:name};
            });
          });
          paint(options,mixer?"App volume":"Choose output",mixer?"No active audio session matches.":"No matching audio device.");
        }catch{if(stamp===request)paint([],"Audio","Windows audio is unavailable.")}
      },140);
      return;
    }
    const filtered=raw.match(/^(file|files|फ़ाइल|फाइल|win|window|windows|app|apps)(?:\s+(.*))?$/i);
    if(filtered){
      const key=filtered[1].toLowerCase(),term=filtered[2]?.trim()||"";
      if(key.startsWith("app"))return paint(match(apps,term),"Start menu · Apps",appPromise?"Loading apps…":"No matching Start menu shortcuts.");
      const win=key.startsWith("win");
      if(!win && term.length<2)return paint([],"Local files","Type 2+ characters. Downloads, Desktop, Documents and Pictures.");
      const display=data=>{
        if(stamp!==request||!isOpen())return;
        const found=data.map(x=>native(win?"window":"file",x.id,x.name,x.detail));
        paint(win?match(found,term):found,win?"Open windows":"Files · 4 folders","No matches here. Try another name.");
      };
      if(win && windows)return display(windows);
      paint([],win?"Open windows":"Files","Searching…");
      debounce=setTimeout(async()=>{
        try{
          const s=session;
          if(win && !windowPromise)windowPromise=invoke("command_choices",{kind:"window",query:""});
          const data=await (win?windowPromise:invoke("command_choices",{kind:"file",query:term}));
          if(!Array.isArray(data))throw Error();
          if(win && s===session)windows=data;
          display(data);
        }catch{if(stamp===request)paint([],"Search","Windows results are unavailable.")}
      },win?0:190);return;
    }
    const direct=parse(raw);
    if(direct!==null)return paint(direct,"Quick action","Check the value. Volume 0–100, timer 1–180 minutes.");
    const all=catalog();
    if(!q){
      const fav=keys().map(k=>all.find(r=>r.key===k)).filter(Boolean);
      return paint([...fav,...all.filter(r=>!keys().includes(r.key)&& !r.key?.startsWith("app/"))],fav.length?"Favourites & commands":"Quick actions · Ctrl+P to pin");
    }
    const term=q.replace(/^(?:open|launch|kholo|start|खोलो)\s+/,"").replace(/\s+(?:kholo|khol do|kholde|खोलो|खोल दो)$/,"");
    const results=match(all,term);
    if(!results.length && appPromise)return paint([],"Start menu","Loading apps…");
    if(!results.length && !/^(?:vol|timer|focus|mic|note|web|yt)\b/.test(q))
      return paint([insert("Search Google for “"+raw+"”","Review search","web","web "+raw)],"No local matches · press Enter to review");
    paint(results,"Commands · "+results.length);
  }
  async function run(row,reveal=false){
    if(!row||busy||!isOpen()||!rows.includes(row))return;
    const id=session;busy=true;input.readOnly=true;info.textContent="Working…";
    try{
      const result=await row.perform(!!(reveal&&row.reveal))||{};
      if(id!==session)return;
      if(result.insert){input.value=result.insert;search();input.focus();return}
      close();pip.react("done",950);
      if(result.tab)switchTab(result.tab);
      if(result.button)$(result.button).click();
      if(result.msg)feedback(result.msg);
      if(result.external&&!state.pinned)api.setExpanded(false);
    }catch(e){
      if(id===session){info.textContent=e?.message||String(e);hint.textContent="";info.title=info.textContent;input.focus()}
    }finally{busy=false;input.readOnly=false}
  }
  function close(focus=false){
    if(!isOpen())return;
    ++session;++request;clearTimeout(debounce);
    panel.hidden=true;el.shell.classList.remove("command-open");opener.setAttribute("aria-expanded","false");
    rows=[];list.replaceChildren();windows=windowPromise=null;input.value="";info.textContent="";info.title="";
    input.removeAttribute("aria-activedescendant");
    releaseApps();
    if(focus)opener.focus({preventScroll:true});
  }
  function toggle(){
    if(isOpen()){close(true);return}
    if(!api.prepare())return;
    clearTimeout(cacheTimer);
    ++session;
    panel.hidden=false;el.shell.classList.add("command-open");opener.setAttribute("aria-expanded","true");
    input.value="";input.focus({preventScroll:true});
    if(!appPromise && (!appsAt||performance.now()-appsAt>90000)){
      appPromise=invoke("command_choices",{kind:"app",query:""}).then(data=>{
        if(Array.isArray(data)){
          apps=data.map(x=>native("app",x.id,x.name,x.detail,"app"));appsAt=performance.now();
        }
      }).catch(()=>{}).finally(()=>{
        appPromise=null;
        if(!isOpen())releaseApps();
        if(isOpen() && !busy && !/^(?:files?|win|window|windows|mix|output)\b/i.test(input.value.trim())){
          const key=rows[index]?.key;search();
          const i=key?rows.findIndex(r=>r.key===key):-1;if(i>=0)select(i);
        }
      });
    }
    search();
  }
  opener.onclick=toggle;$("cmdClose").onclick=()=>close(true);
  input.oninput=search;
  input.onkeydown=e=>{
    if(e.isComposing)return;
    if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();select(index+(e.key==="ArrowDown"?1:-1))}
    else if(e.key==="Enter"){e.preventDefault();if(!e.repeat)run(rows[index],e.ctrlKey)}
    else if(e.ctrlKey&&e.key.toLowerCase()==="p"){e.preventDefault();pin(rows[index])}
  };
  if(isTauri)invoke("command_hotkey_ready").then(ok=>{
    if(ok)opener.title="Commands · Alt+K anywhere · Ctrl+K here";
    else opener.title="Commands · Ctrl+K here · Alt+K unavailable";
  }).catch(()=>{});
  return {toggle,close,isOpen,setProfile};
};
