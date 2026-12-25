"""Pointer and privacy tests on VEYL's actual HTML in offline Chromium."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,statistics,json
root=Path(__file__).resolve().parents[1]
out=Path(os.getenv("VEYL_TEST_OUT","qa"));out.mkdir(exist_ok=True)
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv("CHROMIUM","/tmp/chromium"),args=['--no-sandbox','--disable-gpu'])
 errors=[];checks=[]
 def page(scale=1,opts='{}',slow=False):
  global p,ev,wait
  p=b.new_page(viewport={"width":940,"height":640},device_scale_factor=scale,offline=True,reduced_motion="no-preference" if slow else "reduce")
  p.on("pageerror",lambda e:errors.append(str(e)))
  p.add_init_script(script=(root/'tests/native-mock.js').read_text()+"""
   const extra="""+opts+""";window.fire=emit;window.ops=[];window.nowInput="A";
   const old=__TAURI__.core.invoke;
   __TAURI__.core.invoke=async(cmd,a)=>{ops.push([cmd,a]);if(cmd==="get_config")return {onboarded:true,hoverMode:"peek",hoverPreferenceSet:true,...extra};
   if(cmd==="get_media_state")return {title:"Private track",artist:"Private artist",active:true,isPlaying:true};
   if(cmd==="get_device_status")return {profile:"Lite",ramMb:4096,battery:null};
   if(cmd==="start_qr_share")return {fileName:"file",sizeLabel:"1 KB",svg:"<svg></svg>",url:"http://local.invalid/"};
   if(cmd==="pick_input_files")return ["file"];
   return old(cmd,a)}
  """)
  p.goto((root/'src/index.html').as_uri())
  ev=p.evaluate;wait=p.wait_for_timeout;wait(260)
 def test(expr,name):
  assert ev(expr),(name,errors,ev("[notchShell.className,document.body.innerText.slice(0,140)]"))
  checks.append(name);print("PASS",name)
 page(opts="{manualPrivacy:true,voiceWake:true}")
 test("document.body.matches('.private') && !document.body.innerText.includes('Private') && !ops.some(([k,v])=>k==='set_voice_wake' && v.enabled)","shield retained after upgrade and voice inactive")
 ev("shieldExit.click()");wait(90)
 ev("fire('hotkey-mic-muted',true)");wait(80)
 ev("fire('hotkey-mic-muted',false);fire('hotkey-toggle-notch')");wait(80)
 ev("document.querySelector('[data-tab=notes]').click();scratchpadInput.focus();scratchpadInput.value='typing'")
 test("document.querySelector('#tab-notes.active') && scratchpadInput.value==='typing'","typing remains in focus")
 ev("fire('presentation-mode',true);fire('hotkey-toggle-notch')")
 test("!document.body.innerText.includes('typing') && !document.body.innerText.includes('Private')","presentation protects text")
 p.close()
 page(opts="{hoverMode:'full'}");p.mouse.move(470,12);wait(192)
 test("notchShell.matches('.expanded')","legacy full hover")
 ev("document.querySelector('[data-tab=files]').click();btnQuickPhoneQr.click()");wait(130)
 test("qrShareOverlay.offsetWidth>0","QR appears")
 ev("let baseTime=Date.now();Date.now=()=>baseTime+121000");wait(1130)
 test("qrShareOverlay.offsetWidth===0 && ops.some(([k])=>k==='stop_qr_share')","two-minute expiry via advanced clock")
 p.close()
 for d in [1,1.25,1.5,2]:
  page(d,"{notchScale:1.2,notchStyle:'floating'}")
  p.mouse.move(125,18);p.mouse.down();p.mouse.move(470,20);wait(180)
  test("!notchShell.matches('.expanded,.peeking')","pressed crossing "+str(d))
  p.mouse.up();p.mouse.move(100,200);p.mouse.move(470,22);wait(200)
  test("notchShell.matches('.peeking') && !notchShell.matches('.morphing') && peekFull.getBoundingClientRect().right < notchShell.getBoundingClientRect().right","reduced Peek fit "+str(d))
  ev("peekFull.click()");wait(120)
  test("notchShell.offsetWidth===636 && notchShell.getBoundingClientRect().bottom <= 384 && shieldToggle.getBoundingClientRect().left >= btnDndToggle.getBoundingClientRect().right","full fit "+str(d))
  p.close()
 page(opts="{pipEnabled:false}");p.mouse.move(470,11);wait(185)
 test("notchShell.matches('.peeking') && !pip.offsetWidth && peekName.innerText==='Private track'","Pip optional")
 p.keyboard.press("Escape");p.mouse.move(100,240)
 ev("document.querySelector('.compact-bar').focus()");p.keyboard.press("ArrowDown")
 test("notchShell.matches('.peeking') && document.activeElement===peekOne","keyboard Peek")
 p.close()
 page(slow=True)
 metrics=[]
 for i in range(6):
  ev("""() => {
  window.samples=[];let start;
  notchShell.addEventListener("mouseenter",()=>{
   start=performance.now();
   function frame(t){
    let r=notchShell.getBoundingClientRect();
    samples.push([performance.now()-start,r.width,r.x+r.width/2,notchShell.matches('.peeking'),notchShell.matches('.morphing')]);
    if(performance.now()-start<530)requestAnimationFrame(frame)
   }
   requestAnimationFrame(frame)
  },{once:true})}""")
  p.mouse.move(470,12);wait(570)
  data=ev("samples")
  assert any(row[3] for row in data)
  metrics.append([next(a[0] for a in data if a[1]>=221),next(a[0] for a in data if a[3] and not a[4]),max(abs(a[2]-470) for a in data)])
  p.mouse.move(90,255);wait(710)
 test("!notchShell.matches('.expanded,.peeking')","repeated round trips")
 print('MEDIAN first growth, settle, max drift',list(map(statistics.median,zip(*metrics))))
 (out/"motion.json").write_text(json.dumps(metrics))
 b.close()
 assert not errors,errors
 print("PASS",len(checks),"checks")

