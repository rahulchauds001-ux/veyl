"""Playwright integration suite. No live user data or native writes."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import os
root=Path(__file__).resolve().parents[1]
out=Path(os.getenv('VEYL_TEST_OUT','qa'));out.mkdir(exist_ok=True)
checks=[];errors=[]
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-gpu'])
 def load(mock=False):
  global p,ev,wait
  p=b.new_page(viewport={'width':800,'height':384},offline=True)
  p.set_default_timeout(1800)
  p.on('pageerror',lambda x:errors.append(str(x)))
  ev=p.evaluate;wait=p.wait_for_timeout
  if mock:
   p.add_init_script(script=(root/'tests/native-mock.js').read_text()+"""
   window.fire=emit;window.req=[];window.log=[];window.fail=true;const base=__TAURI__.core.invoke;
   __TAURI__.core.invoke=async(cmd,a)=>{
    log.push([cmd,a]);
    if(cmd==="get_config")return {onboarded:true,userName:"Tester",scratchpad:"PRIVATE TEXT",customReminders:[]};
    if(cmd==="get_media_state") return {active:false};
    if(cmd==="pick_save_destination")return 'C:/TEST/out';
    if(cmd==="start_qr_share")return {svg:'<svg viewBox="0 0 5 5"><rect width="5" height="5"/></svg>',url:"http://local.invalid/",sizeLabel:"23 KB",fileName:a.path.split('/').pop()};
    if(cmd==="convert_file_item"){req.push(a.path);if(fail && req.length===2){fail=false;throw 'Output locked (simulated)'}return {outputPath:a.path+'-done.webp',outputKb:23}}
    return base(cmd,a)};
   """)
  p.goto((root/'src/index.html').as_uri()+('' if mock else '?preview'))
  wait(410)
 def snap(name,delay=120):
  wait(delay);p.screenshot(path=out/(name+'.png'),omit_background=True)
 def test(js,n):
  if not ev(js):
   snap('failed')
   raise AssertionError((n,errors,ev("[notchShell.className,document.activeElement.id,document.body.innerText.slice(0,430)]")))
  print('PASS',n);checks.append(n)
 def tab(name):ev("document.querySelector('[data-tab="+name+"]').click()")
 def action(id): p.locator('#'+id).click(timeout=1500)
 load()
 ev("hoverMode.value='peek';hoverMode.dispatchEvent(new Event('change'))")
 snap('glance')
 p.mouse.move(400,16);wait(26);p.mouse.move(400,200);wait(140)
 test("!notchShell.matches('.peeking,.expanded')","quick crossing ignored")
 p.mouse.move(400,16);snap("peek",540)
 test("notchShell.matches('.peeking') && !peekPanel.inert && !notchShell.matches('.expanded')","hover enters peek")
 action('peekFull');snap('dashboard',490)
 test("notchShell.matches('.expanded')","click enters full")
 p.keyboard.press('Escape');wait(500)
 test("notchShell.matches('.peeking')","Esc returns to peek")
 p.mouse.move(390,300);wait(680)
 test("!notchShell.matches('.peeking,.expanded')","leave dismisses peek")
 p.mouse.click(400,12);wait(470)
 test("notchShell.matches('.expanded')","immediate click opens")
 for t in ['music','lyrics','today','focus','notes','stats','files','converter']:
  tab(t);snap(t,240)
  test("document.querySelector('.tab-panel.active').id==='tab-"+t+"'","tab "+t)
 tab('focus');ev("document.querySelector('[data-qt-min]').click()");p.mouse.move(380,300);p.keyboard.press('Escape');wait(620)
 snap('focus-glance')
 p.mouse.move(400,12);snap('focus-peek',410)
 test("notchShell.dataset.primary==='focus' && peekOne.innerText==='Pause'","focus priority")
 action('peekOne');test("peekOne.innerText==='Resume'","pause")
 ev("window.before=glanceValue.innerText");action('peekTwo')
 test("before!==glanceValue.innerText","extend timer")
 action('peekSwap');test("notchShell.dataset.primary==='music'","choose second activity")
 action('peekFull');wait(430);action('btnOpenSettings');snap('settings',370)
 p.select_option("#hoverMode","click");action("btnCloseSettings")
 p.mouse.move(400,310);p.keyboard.press("Escape");wait(500)
 if ev("notchShell.matches('.peeking')"):p.keyboard.press("Escape");wait(350)
 p.mouse.move(400,16);wait(350)
 test("!notchShell.matches('.peeking,.expanded')","click only")
 p.mouse.click(400,12);wait(500);action("shieldToggle");snap("privacy",480)
 test("document.body.matches('.private') && !document.body.innerText.includes('Paper Sky') && !pip.offsetWidth","manual privacy")
 action("shieldExit");wait(120)
 test("!document.body.matches('.private')","reveal")
 p.close();load(True)
 ev("fire('hotkey-toggle-notch')");tab("converter")
 ev("fire('native-file-enter');fire('native-file-drop',['C:/TEST/A.png','C:/TEST/B.png','C:/TEST/C.png'])");wait(480)
 action("btnRunConvert");snap('partial',430)
 test("pip.dataset.mood==='curious'","failure signalled separately")
 test("req.length===2 && btnRunConvert.innerText==='Resume' && document.querySelectorAll('.conv-chip-item').length===2","partial failure")
 action("btnRunConvert");snap("converted",430)
 test("pip.dataset.mood==='done'","saved acknowledgement")
 test("req.map(x=>x.split('/').pop()[0]).join('')==='ABBC' && !document.querySelectorAll('.conv-chip-item').length","resume skipped A")
 test("log.filter(x=>x[0]==='pick_save_destination').length===1","batch destination preserved")
 action("openHistory");snap("results")
 test("workBody.children.length===3","history for all results")
 p.locator("#workBody .positive").nth(1).click();wait(80)
 test("log.find(x=>x[0]==='start_qr_share')[1].path.endsWith('B.png-done.webp') && !log.some(x=>x[0]==='pick_input_files') && qrCountdown.textContent.includes('share')","exact QR path without picker")
 action("btnCloseQr");test("!workCard.hidden && !qrSvgBox.innerHTML && log.some(x=>x[0]==='stop_qr_share')","stop restores results")
 p.locator("#workBody .positive").first.click();wait(50);ev("fire('presentation-mode',true)");wait(410)
 test("shieldExit.disabled && !qrSvgBox.innerHTML && !document.body.innerText.includes('TEST') && workCard.hidden","presentation stops share")
 ev("fire('hotkey-toggle-notch');fire('native-file-enter');fire('native-file-drop',['C:/secret.png']);fire('open-settings')")
 test("!notchShell.matches('.expanded') && !settingsBackdrop.matches('.open')","privacy blocks drops, hotkeys, settings")
 ev("fire('presentation-mode',false);fire('hotkey-toggle-notch')");wait(490)
 action("openHistory");p.locator("#workBody .workRow button").nth(1).click();wait(250)
 test("document.querySelector('#tab-files.active').innerText.includes('C.png-done')","selected output to shelf")
 action('collections');p.locator("#workBody input").fill("Project");p.keyboard.press("Enter");snap('groups')
 test("workBody.innerText.includes('Project')","named file collection")
 action("workClose");tab("today");wait(250);action("taskNext");snap("prepare")
 test("workBody.innerText.includes('Notes')","calendar prep")
 action("workClose");p.keyboard.press('Escape');p.mouse.move(400,280);wait(470)
 ev("fire('download-progress',{fileName:'test.zip',sizeMb:3})")
 test("notchShell.dataset.primary==='download' && glanceValue.innerText.includes('MB')","known size only")
 ev("fire('download-progress',null)")
 test("notchShell.dataset.primary!=='download'","clear ended download")
 test("!document.body.innerText.includes('PRIVATE TEXT')","no text in compact")
 p.close()
 assert not errors,errors
 b.close()
 print('PASS',len(checks),'checks. No page errors.')

