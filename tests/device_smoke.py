"""Offline UI regression tests. No actual Windows commands run."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os

root = Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"),
                                 args=["--disable-gpu", "--no-sandbox"])
    page = browser.new_page(viewport={"width":740,"height":320},offline=True)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script(script=(root/"tests/native-mock.js").read_text()+"""
    const invokeBase=window.__TAURI__.core.invoke;
    window.lookups=0;
    window.fire=emit;
    window.signal=(percent, plugged=false, charging=false, profile="Standard", reason="ram") =>
      emit("device-status",{profile,reason,ramMb:32768,battery:percent==null?null:{percent,plugged,charging}});
    window.__TAURI__.core.invoke=async(cmd,args)=>cmd==="command_choices"?
      (lookups++,[{id:"test",name:"Test app",detail:"Test"}]):cmd==="get_device_status"?
      {profile:"Balanced",reason:"ram",ramMb:8192,battery:{percent:72,plugged:false,charging:false}}:
      invokeBase(cmd,args);
    const intervalBase=window.setInterval;
    window.cadence=[];
    window.setInterval=(fn,ms,...args)=>{
      if(fn.name==="pollStats") cadence.push(ms);
      return intervalBase(fn,ms,...args);
    };
    """)
    page.goto((root/"src/index.html").as_uri())
    ev = page.evaluate
    page.wait_for_function("performanceName.textContent === 'Balanced'",timeout=2500)
    assert ev("performanceDetail.textContent.includes('8 GB') && !notchShell.classList.contains('toast-mode')")
    ev("""window.shown=0;new MutationObserver(()=>shown++).observe(toastTitle,{childList:true});signal(72,true,true)""")
    assert ev("[toastTitle.textContent,toastSub.textContent]")==["Battery 72%","Charging"]
    ev("signal(76,true,true)")
    assert ev("shown===1")
    ev("signal(80,true,false)")
    assert ev("toastSub.textContent.includes('Not charging')")
    ev("signal(80)")
    assert ev("toastSub.textContent==='On battery'")
    ev("signal(20)")
    assert ev("toastSub.textContent.includes('Plug in soon')")
    ev("signal(18);signal(21);signal(20)")
    assert ev("shown===4")
    ev("signal(99,true,true)")
    ev("signal(100,true,false)")
    assert ev("toastSub.textContent==='Fully charged' && shown===6")
    ev("signal(99,true,true);signal(100,true,false)")
    assert ev("shown===6")
    ev("""fire("hotkey-toggle-notch");document.querySelector("[data-tab=stats]").click()""")
    page.wait_for_timeout(640)
    assert ev("laptopBattery.textContent==='100%' && laptopBattery.title.includes('Fully charged')")
    ev("signal(98,true,true,'Lite','saver')")
    assert ev("performanceDetail.textContent.includes('Battery Saver') && cadence.at(-1)===3000")
    assert ev("laptopBattery.getBoundingClientRect().right < document.querySelector('.exp-top-center').getBoundingClientRect().left")
    ev("signal(99,true,true,'Balanced','pressure')")
    assert ev("performanceDetail.textContent.includes('Low available') && cadence.at(-1)===2200")
    ev("signal(null)")
    assert ev("!document.querySelector('#laptopBattery') && cadence.at(-1)===1500")
    ev("fire('hotkey-toggle-notch');signal(65);btnDndToggle.click();signal(65,true,true)")
    assert ev("shown===6")
    ev("signal(null,false,false,'Lite')")
    for i in range(2):
        ev("fire('hotkey-commands')")
        page.wait_for_timeout(100)
        ev("cmdClose.click()")
    assert ev("lookups===2")
    ev("signal(null,false,false,'Standard')")
    for i in range(2):
        ev("fire('hotkey-commands')")
        page.wait_for_timeout(100)
        ev("cmdClose.click()")
    assert ev("lookups===3")
    assert not errors,errors
    browser.close()
    print("PASS battery alerts, live Activity, DND, profile switching and layout")
