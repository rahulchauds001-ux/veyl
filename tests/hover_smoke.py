"""Actual hover on a packaged VEYL UI. Offline Chromium, synthetic Windows IPC."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os, json
root=Path(os.getenv("VEYL_MOTION_ROOT",Path(__file__).resolve().parents[1])).resolve()
out=Path(os.getenv('VEYL_TEST_OUT','qa'));out.mkdir(exist_ok=True)
baseline=bool(os.getenv('VEYL_MOTION_ROOT'))
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv("CHROMIUM","/tmp/chromium"),args=['--no-sandbox','--disable-gpu'])
 errors=[]
 report=[]
 def page(motion,setting=None,scale=1):
  p=b.new_page(viewport={"width":940,"height":510},device_scale_factor=scale,reduced_motion=motion,offline=True)
  p.on("pageerror",lambda e:errors.append(str(e)))
  cfg={"onboarded":True,"hoverMode":"full","notchScale":1.2 if scale>1 else 1,"notchStyle":"floating" if scale>1 else "classic"}
  if setting:cfg.update(islandMotion=setting)
  p.add_init_script(script=(root/'tests/native-mock.js').read_text()+"""
    const old=__TAURI__.core.invoke;
    __TAURI__.core.invoke=async(cmd,a)=>cmd==="get_config"?"""+json.dumps(cfg)+""":old(cmd,a);""")
  p.goto((root/'src/index.html').as_uri());p.wait_for_timeout(300)
  return p
 def measure(motion,setting=None,scale=1):
  p=page(motion,setting,scale)
  p.evaluate("""()=>{
    window.framesV=[];notchShell.addEventListener('mouseenter',()=>{
      const start=performance.now();
      function frame(){
        const r=notchShell.getBoundingClientRect(),t=performance.now()-start;
        framesV.push([Math.round(t),notchShell.offsetWidth,notchShell.offsetHeight,r.x+r.width/2,notchShell.matches('.morphing')]);
        if(t<740)requestAnimationFrame(frame)
      }
      frame();
    },{once:true})}""")
  p.mouse.move(470,20 if scale>1 else 12);p.wait_for_timeout(820)
  frames=p.evaluate("framesV")
  assert frames and frames[-1][1:3]==[636,270],(frames[-2:],errors)
  steps=[z[1]-a[1] for a,z in zip(frames,frames[1:])]
  info={"pref":motion,"choice":setting,"dpi":scale,"mid":len(set(a[1] for a in frames if 220<a[1]<636)),"max_px":max(steps),"start":next(a[0] for a in frames if a[1]>220),"finish":next(a[0] for a in frames if a[1]==636 and not a[4])}
  print(info,flush=True);report.append(dict(info,frames=frames))
  if not baseline:
   if setting=='instant' or (setting=="system" and motion=="reduce"):assert not info['mid']
   else:
    assert info['mid']>=7 and info['max_px']<100 and min(steps)>=0,steps
    assert max(abs(a[3]-470) for a in frames)<1
  p.close()
 measure("reduce");measure("no-preference")
 if not baseline:
  measure("reduce","system");measure("no-preference","instant");measure("no-preference","smooth",1.5)
  p=page('reduce')
  p.mouse.move(470,12);p.wait_for_timeout(220)
  assert p.evaluate("notchShell.matches('.morphing') && notchShell.offsetWidth<636")
  p.keyboard.press("Escape");p.wait_for_timeout(550)
  assert p.evaluate("notchShell.offsetWidth===220 && !notchShell.matches('.morphing,.expanded')")
  p.mouse.move(25,300);p.mouse.move(470,11);p.wait_for_timeout(24);p.mouse.move(25,300);p.wait_for_timeout(280)
  assert p.evaluate("notchShell.offsetWidth===220 && !notchShell.matches('.expanded')")
  p.close()
 (out/("before.json" if baseline else "after.json")).write_text(json.dumps(report))
 assert not errors,errors
 b.close()
