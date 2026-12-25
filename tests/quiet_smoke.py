"""Rendered UI regressions. OS, network and media events simulated."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
out=Path(os.getenv("VEYL_TEST_OUT","qa"));out.mkdir(exist_ok=True)
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv("CHROMIUM","/tmp/chromium"),args=['--no-sandbox','--disable-gpu'])
 p=b.new_page(viewport={"width":900,"height":545},offline=True,reduced_motion="reduce")
 errors=[]
 p.on("pageerror",lambda err:errors.append(str(err)))
 p.add_init_script(script=(root/'tests/native-mock.js').read_text()+"""
 window.calls=[];window.offlineLyrics=!!sessionStorage.offlineLyrics;
 window.song=offlineLyrics?"   Horizon   (Official Video) ":"Horizon";
 window.fail=0; window.up=false;
 const old=__TAURI__.core.invoke;
 __TAURI__.core.invoke=async(cmd,a)=>{
 calls.push([cmd,a]);
 if(cmd==="get_config")return {onboarded:true,showLyrics:true};
 if(cmd==="get_media_state")return {title:song,artist:offlineLyrics?"ARTIST - Topic":"Artist",active:true,isPlaying:false,durationSec:226,positionSec:15};
 if(cmd==="get_lyrics"){
   if(offlineLyrics)throw Error("offline");
   if(fail>0){fail--;return []}
   return [{timeSec:0,text:"Lines for "+a.title}];
 }
 if(cmd==="check_for_updates"){
   if(up==="error")throw Error("offline");
   if(up)return {updateAvailable:true,currentVersion:"3.0.3",latestVersion:"4.0.0",releaseNotes:"<b>Plain release notes</b>",downloadUrl:"https://example.invalid"};
   return {updateAvailable:false,currentVersion:"3.0.3"}
 }
 return old(cmd,a)}
 """)
 ev=p.evaluate;wait=p.wait_for_timeout
 def ok(expr,label):
  assert ev(expr),(label,errors,ev("[document.body.innerText.slice(0,240),cmdQuery.value,lyricsBox.textContent]"))
  print("PASS",label)
 p.goto((root/'src/index.html').as_uri());wait(420)
 ok("lyricsBox.textContent==='Lines for Horizon'","initial lyrics")
 p.keyboard.press('Control+k')
 ok("!cmdPanel.hidden","explicit commands still works")
 p.keyboard.press("Escape");ev("btnOpenSettings.click()");wait(170)
 ok("document.querySelector('[data-sec=gaming]').nextElementSibling.dataset.sec==='updates' && !document.querySelector('#sec-gaming #btnCheckUpdates')","Updates below Gaming and Boot")
 p.locator('[data-sec=updates]').click(timeout=1500)
 ok("btnCheckUpdates.offsetWidth>0 && !calls.some(([k])=>k==='check_for_updates')","updates check only on click")
 ev("btnCheckUpdates.click()");wait(60)
 ok("updateStatusText.textContent.includes('Up to date') && !btnInstallUpdate.offsetWidth","current version state")
 p.screenshot(path=out/'updates.png')
 ev("up=true;btnCheckUpdates.click()");wait(45)
 ok("btnInstallUpdate.offsetWidth>0 && !releaseNotes.querySelector('b') && releaseNotes.textContent.startsWith('<b>')","available update and plain text")
 ev("up='error';btnCheckUpdates.click()");wait(45)
 ok("!btnInstallUpdate.offsetWidth && releaseNotes.hidden && !btnCheckUpdates.disabled && !calls.some(([c])=>c==='install_update')","failed recheck clears old action")
 ev("btnCloseSettings.click();sessionStorage.offlineLyrics='yes'");p.reload();wait(500)
 ok("lyricsBox.textContent==='Lines for Horizon' && !calls.some(([k])=>k==='get_lyrics')","offline reload with artist and title variations")
 ev("offlineLyrics=false;song='Horizon (Live)';fail=1")
 p.wait_for_function("lyricsBox.textContent.includes('Retrying')",timeout=2900)
 p.wait_for_function("lyricsBox.textContent==='Lines for Horizon (Live)'",timeout=3000)
 ok("calls.filter(([c])=>c==='get_lyrics').length===2","live version separate and first miss retried once")
 ev("toggleLyrics.click()")
 ok("!localStorage.getItem('veyl.lyrics.v1') && !lyricsBox.querySelector('.lyric-row')","disabling lyrics clears cache")
 assert not errors,errors
 b.close()
