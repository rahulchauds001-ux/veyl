"""Report regressions with actual bundled UI, simulated IPC. No live microphone."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]
out=Path(os.getenv("VEYL_TEST_OUT","qa"));out.mkdir(exist_ok=True)
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv("CHROMIUM","/tmp/chromium"),args=['--no-sandbox','--disable-gpu'])
 errors=[]
 def test(expr,name):
  assert ev(expr),(name,errors,ev("[notchShell.className,document.body.innerText.slice(0,330),ops.filter(x=>x[0]==='command_run')]"))
  print("PASS",name)
 for size in [.85,1.2,1.0]:
  p=b.new_page(viewport={"width":940,"height":550},device_scale_factor=1.25,offline=True)
  p.on("pageerror",lambda e:errors.append(str(e)))
  p.add_init_script(script=(root/'tests/native-mock.js').read_text()+"""
   window.fire=emit;window.ops=[];window.appList=[{name:"Google Chrome",id:"target"}];
   const old=__TAURI__.core.invoke;
   window.runs=()=>ops.filter(x=>x[0]==="command_run").map(x=>x[1].id);
   window.track="0";
   __TAURI__.core.invoke=async(cmd,a)=>{ops.push([cmd,a]);if(cmd==="get_config")return {onboarded:true,notchScale:"""+str(size)+"""};
   if(cmd==="get_media_state")return {title:track,artist:"Channel",active:true,isVideo:true,isPlaying:true,durationSec:100,positionSec:10};
   if(cmd==="command_choices")return a.kind==="app"?appList:[{name:"Windows Notch",id:"choice",detail:"Item"}];
   if(cmd==="pick_input_files")return ["C:\\\\Docs\\\\a.pdf"];
   if(cmd==="pick_save_destination")return "C:\\\\Docs\\\\a.png";
   if(cmd==="convert_file_item")throw "Cannot open PDF. Check for a password or damaged file.";
   return old(cmd,a)}
  """)
  p.goto((root/'src/index.html').as_uri())
  ev=p.evaluate;wait=p.wait_for_timeout;wait(280)
  p.mouse.move(470,12);wait(700)
  test("hoverMode.value==='full' && notchShell.matches('.expanded')","default hover "+str(size))
  ev('btnDndToggle.click()');wait(180)
  test("""() => {
    const rect=x=>x.getBoundingClientRect(), a=rect(dndPillLabel), b=rect(btnDndToggle);
    return dndPillLabel.innerText==='DND On' && a.height<=19 && a.bottom<=b.bottom && a.top>=b.top && a.right<=b.right && b.right<=rect(shieldToggle).left && b.left>=rect(document.querySelector('.exp-top-center')).right-1;
  }""","DND label and neighbors "+str(size))
  if size!=1:p.close()
 p.locator("#notchShell").screenshot(path=str(out/"header.png"))
 ev('''window.centroid=()=>{const data=pip.firstElementChild.getContext("2d").getImageData(0,0,112,112).data;let sum=0,count=0;for(let i=0;i<data.length;i+=4)if(data[i+3]>225&&data[i]<24&&data[i+1]<30){sum+=(i/4)%112;count++}return sum/count}''')
 ev("fire('pip-gaze',[-14,0,false])");wait(410);ev('window.leftEye=centroid()')
 ev("fire('pip-gaze',[14,0,false])");wait(420)
 test("pip.dataset.mood==='watch' && centroid()>leftEye+12","visible eyes move across video with DND active")
 p.locator("#pip").click(timeout=1500);wait(100)
 test("pip.dataset.mood==='love'","tap while DND on")
 ev('document.querySelector("[data-tab=converter]").click()')
 ev("fire('native-file-enter');fire('native-file-drop',['C:/TEST/a.pdf'])");wait(460)
 test("convDropLabel.innerText.includes('Page 1')","page limit visible before conversion")
 ev("document.querySelector('[data-fmt=pdf]').click();btnRunConvert.click()")
 test("!ops.some(([c])=>c==='convert_file_item') && convStatus.innerText.includes('Choose')","PDF to PDF prevented")
 ev("document.querySelector('[data-fmt=png]').click();btnRunConvert.click()");wait(160)
 test("convStatus.innerText.includes('Failed') && btnRunConvert.innerText==='Retry' && convDropLabel.title.includes('password') && !document.querySelector('#convOpenOut')","PDF error, no false success")
 ev("track='1'");wait(1450);ev("track='0'");wait(1450)
 test("ops.filter(([c,a])=>c==='get_lyrics' && a.title==='0').length===1 && ops.some(([c,a])=>c==='get_lyrics' && a.title==='1') && lyricsBox.innerText.includes('new line')","lyrics restored without repeat request")
 assert not errors,errors
 b.close()
