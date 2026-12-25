"""Offline command-bar smoke checks. No commands are sent to Windows or the network."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
root = Path(__file__).resolve().parents[1]
checks,errors=[],[]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"),args=['--no-sandbox','--disable-gpu'])
 p=b.new_page(viewport={'width':740,'height':320},offline=True)
 p.set_default_timeout(2400)
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.add_init_script(script=(root/'tests/native-mock.js').read_text()+'''
 window.calls=[];window.fire=emit;const orig=window.__TAURI__.core.invoke;
 window.__TAURI__.core.invoke=async(cmd,a)=>{
   calls.push([cmd,a]);
   if(cmd==="command_hotkey_ready")return true;
   if(cmd==="get_audio_devices")return [{id:"d1",name:"Headphones",isDefault:false}];
   if(cmd==="get_app_audio_sessions")return [{name:"Spotify",pid:22,volume:68,muted:false}];
   if(cmd==="command_choices"){
    if(a.kind==="app")return [{name:"Google Chrome",id:"c",detail:"Start menu"}];
    if(a.kind==="window")return [{name:"<b>Budget</b>",id:"w",detail:"Open window"}];
    if(a.query==="stale")await new Promise(r=>setTimeout(r,400));
    return [{name:a.query+".pdf",id:"doc",detail:"Documents"}];
   }
   if(cmd==="command_run"&&a.id==="notepad")throw Error("Unavailable");
   if(cmd==="set_audio_mute")return a.muted;
   return orig(cmd,a)
 };''')
 p.goto((root/'src/index.html').as_uri())
 ev=p.evaluate;wait=p.wait_for_timeout;key=p.keyboard.press
 wait(500)
 def ok(expr,name):
  assert ev(expr),(name,errors,ev("[cmdQuery.value,cmdInfo.innerText,cmdList.innerText.slice(0,100)]"))
  checks.append(name)
 def bar():
  if ev("cmdPanel.hidden"):key("Control+k")
  p.locator('#cmdQuery').wait_for(state="visible")
 def query(t):
  bar()
  p.locator('#cmdQuery').fill(t)
 def run(t,delay=30,press="Enter"):
  query(t);wait(delay);key(press);wait(60)
 def last(name,expr,label):
  ok("(()=>{const v=calls.filter(c=>c[0]==='"+name+"').at(-1)?.[1];return v&&("+expr+")})()",label)
 ok("!calls.some(c=>c[0]==='command_choices')","no idle indexing")
 ev("fire('hotkey-commands')");wait(530)
 ok("!cmdPanel.hidden&&document.activeElement===cmdQuery","global hotkey focus")
 ok("cmdPanel.getBoundingClientRect().bottom<notchShell.getBoundingClientRect().bottom","panel fit")
 ok("calls.filter(c=>c[0]==='command_choices').length===1","only apps on opening")
 key("ArrowDown");ok("cmdQuery.getAttribute('aria-activedescendant')==='cmd-item-1'","arrow selection")
 key("Control+p");wait(90);last("update_config","v.cfg.commandPins.includes('focus25')","save pin")
 key("Escape");ok("cmdPanel.hidden&&notchShell.classList.contains('expanded')","escape restores panel")
 bar();ok("cmdList.firstChild.innerText.includes('25 min')","pin sorted")
 key("Control+p");wait(30);last("update_config","!v.cfg.commandPins.length","unpin")
 p.mouse.move(360,15);p.mouse.move(25,307);wait(650);ok("!cmdPanel.hidden","keyboard survives pointer exit")
 query("chrome kholo");ok("cmdList.innerText.includes('Google Chrome')","Hinglish app lookup")
 key('Enter');wait(80);last("command_run","v.kind==='app'&&v.id==='c'","launch by ID")
 run('this pc');last('command_run',"v.id==='explorer'","This PC")
 run('bluetooth');last('command_run',"v.id==='bluetooth'","Bluetooth")
 run('win budget',150);last('command_run',"v.kind==='window'&&v.id==='w'","switch window")
 query('win');wait(90);ok("!cmdList.querySelector('b')&&cmdList.textContent.includes('<b>Budget')","window title escaped")
 query('file stale');wait(265);query('file report');wait(550)
 ok("cmdList.innerText.includes('report.pdf')&&!cmdList.innerText.includes('stale')","late response ignored")
 key('Control+Enter');wait(60);last("command_run","v.kind==='file'&&v.reveal","reveal in folder")
 run('file invoice',350);last('command_run',"v.id==='doc'&&!v.reveal","open document")
 run('volume 35');last("set_volume","v.percent===35","volume")
 query('volume 150');ok('!cmdList.querySelector(".cmd-row")',"volume bounds")
 run('mic off');last('set_audio_mute','v.capture&&v.muted',"mute mic")
 run('mic on');last('set_audio_mute','v.capture&&!v.muted',"unmute mic")
 run("output head",290);last('set_default_audio_device',"v.id==='d1'","audio device")
 run("mix spotify 30",280);last("set_app_audio_volume","v.volume===30&&v.pid===22&&v.muted===null","per-app volume")
 run("mix spotify mute",300);last("set_app_audio_volume","v.muted===true&&v.volume===null","per-app mute")
 run('dnd on');last("update_config","v.cfg.dndEnabled","enable DND")
 run('dnd off');last("update_config","!v.cfg.dndEnabled","disable DND")
 run('note follow up');wait(510);last("update_config","v.cfg.scratchpad.endsWith('follow up')","note saved")
 run('= (250+50)*3');last("copy_to_clipboard","v.text==='900'","math")
 query('= 5/0');ok('!cmdList.querySelector(".cmd-row")',"invalid math")
 run('yt space & time');last("command_run","v.kind==='web'&&v.id==='youtube'&&v.query==='space & time'","explicit web query")
 ev("window.before=calls.filter(c=>c[0]==='command_run').length")
 run('xyz123unknown');ok("cmdQuery.value==='web xyz123unknown'&&before===calls.filter(c=>c[0]==='command_run').length","unknown text stays local")
 run("notepad");ok("!cmdPanel.hidden&&cmdInfo.textContent==='Unavailable'","error retained")
 run("10 min ka timer");ok("pomoTimerText.textContent==='10:00'&&notchShell.classList.contains('timing')","timer")
 run("timer 5");ok("cmdInfo.textContent.includes('already running')","prevent accidental timer overwrite")
 ev("fire('window-focus-lost')");ok("cmdPanel.hidden&&cmdQuery.value===''&&!cmdList.children.length","close and clear")
 bar();ev("fire('native-file-enter')");ok("cmdPanel.hidden&&document.querySelector('.tab-panel.active').id==='tab-files'","file drag handoff")
 assert not errors,errors
 print("PASS",len(checks),checks)
 b.close()
