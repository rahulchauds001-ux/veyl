from pathlib import Path
from playwright.sync_api import sync_playwright
import json, os
root=Path(__file__).resolve().parents[1]
from tempfile import TemporaryDirectory
snapshots=TemporaryDirectory()
def face(name):
 return Path(snapshots.name)/('face-'+name+'.png')

errors=[];checked=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--disable-gpu','--no-sandbox'])
 p=b.new_page(viewport={'width':800,'height':384},device_scale_factor=2,offline=True)
 p.set_default_timeout(3100)
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.add_init_script(script=(root/"tests/native-mock.js").read_text()+'''
 window.tracks=[];window.fire=emit;window.media={active:false};
 const orig=window.__TAURI__.core.invoke;
 window.__TAURI__.core.invoke=async(cmd,args)=>{
 if(cmd==="get_media_state")return window.media;
 if(cmd==="get_audio_peak")return 0.6;
 if(cmd==="set_pip_tracking")tracks.push(args.enabled);
 return orig(cmd,args);};
 ''')
 p.goto((root/'src/index.html').resolve().as_uri())
 ev=p.evaluate;bot=p.locator("#pip");wait=p.wait_for_timeout
 wait(480);print(errors,bot.bounding_box(),ev("tracks"))
 def chk(test,label):
  assert test,(label,ev('pip.dataset.mood'),errors)
  checked.append(label);print(label,flush=True)
 def mood(m):
  try:p.wait_for_function("pip.dataset.mood==="+json.dumps(m),timeout=2000)
  except:pass
  chk(ev("pip.dataset.mood")==m,m)
 def emit(k,v=None):ev("([k,v])=>fire(k,v)",[k,v])
 def track(ok):chk(ev('tracks.at(-1)')==ok,"track "+str(ok))
 def snap(name):
  wait(310)
  raw=ev("pip.firstElementChild.toDataURL().split(',')[1]")
  import base64
  face(name).write_bytes(base64.b64decode(raw))
 mood('idle');track(True);snap('idle')
 emit("pip-gaze",[-14,9,False]);snap('left')
 emit("pip-gaze",[14,0,True]);snap("right")
 chk(face('left').read_bytes()!=face('right').read_bytes(),"gaze")
 bot.click();mood('love');snap('love');bot.dblclick();mood('grumpy');snap('grumpy')
 chk(not ev("notchShell.classList.contains('expanded')"),"tap stays compact")
 mood('idle');bot.hover();p.mouse.down();wait(620);p.mouse.up();wait(430)
 chk(ev('document.querySelector(".tab-panel.active").id')=='tab-files','hold shelf')
 emit('native-file-enter');mood('carry');emit('native-file-leave');mood('idle')
 emit('native-file-enter');emit('native-file-drop',['C:\\Test.png']);mood('carry');snap('received');chk(ev("document.querySelector('#tab-files').innerText.includes('Test.png')"),'Shelf received file');mood('idle')
 emit('pip-quiet',True);mood("quiet");track(False);snap('quiet')
 emit('pip-completed');mood('quiet');emit('pip-quiet',False);mood('idle');track(True)
 emit('download-progress',None);mood('idle');emit('pip-completed');mood('done');mood('idle')
 emit('pip-battery',True);mood('tired');snap('tired');emit('pip-battery',False);mood('idle')
 ev('media={active:true,title:"Film",artist:"Test",isPlaying:true,isVideo:true,durationSec:100,positionSec:5}')
 mood("watch");track(True);snap("watch")
 bot.click(button="right");mood("music");track(True);bot.click(button="right");mood("watch")
 ev('media={...media,title:"Audio",isVideo:false}');mood("music");track(True)
 bot.hover();p.mouse.down();wait(590);p.mouse.up();wait(350)
 chk(ev('document.querySelector(".tab-panel.active").id')=='tab-music','hold music')
 ev('document.querySelector("[data-tab=focus]").click();btnPomoToggle.click()');mood('focus');track(True)
 ev('const old=Date.now; Date.now=()=>old()+1700000');mood("done")
 ev('document.getElementById("togglePip").click()');chk(not bot.is_visible(),'hide');track(False)
 ev('document.getElementById("togglePip").click()');track(True)
 ev('document.getElementById("togglePipFollow").click()');track(False)
 ev('document.getElementById("togglePipFollow").click()');track(True)
 ev("pipMotion.value='system';pipMotion.dispatchEvent(new Event('change'))")
 p.emulate_media(reduced_motion='reduce');p.wait_for_function('pip.classList.contains("still") && tracks.at(-1)===false');track(False)
 p.emulate_media(reduced_motion='no-preference');p.wait_for_function('!pip.classList.contains("still") && tracks.at(-1)===true');track(True)
 # A virtual clock checks idle wake-ups without a one-minute real wait.
 p.close()
 p=b.new_page(viewport={'width':800,'height':384},offline=True)
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.clock.install()
 p.add_init_script(script=(root/"tests/native-mock.js").read_text()+"""
 window.fire=emit;
 window.draws=0;window.lidClosed=false;
 const draw=CanvasRenderingContext2D.prototype.drawImage;
 const scale=CanvasRenderingContext2D.prototype.scale;
 CanvasRenderingContext2D.prototype.drawImage=function(...args){
 if(this.canvas.closest('#pip'))window.draws++;
 return draw.apply(this,args)};
 CanvasRenderingContext2D.prototype.scale=function(x,y){
 if(this.canvas.closest('#pip') && x===1 && y<.6)window.lidClosed=true;
 return scale.call(this,x,y)};
 """)
 p.goto((root/'src/index.html').as_uri())
 ev=p.evaluate
 p.clock.run_for(1100)
 mood('idle')
 count=ev('draws');p.clock.run_for(800)
 chk(ev('draws')==count and count>0,"idle render loop stops")
 p.clock.run_for(5000)
 chk(ev('lidClosed'),"blink")
 p.clock.run_for(50500);mood('sleep')
 emit("pip-gaze",[-10,5,False]);mood("idle")
 chk(not errors,'no script errors');print("PASS",len(checked))
 b.close()
