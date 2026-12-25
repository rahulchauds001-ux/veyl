"""Installer and uninstaller interactions with an offline native bridge."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,tempfile
root=Path(__file__).resolve().parents[1]
profile=tempfile.TemporaryDirectory()
out=Path(os.environ.get("VEYL_TEST_OUT",profile.name))
errors=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--disable-gpu','--no-sandbox'])
    for un in [False,True]:
        p=b.new_page(viewport={'width':540,'height':540},offline=True)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.add_init_script(script="window.un="+str(un).lower()+""";
        window.calls=[];window.fail=true;
        window.__TAURI__={window:{getCurrentWindow:()=>({show:()=>{},close:()=>calls.push(['close'])})},
          core:{invoke:async(cmd,args)=>{
            calls.push([cmd,args]);
            if(cmd==='get_installer_mode')return {mode:un?'uninstall':'install',installDir:'VEYL',profileFound:true,device:{ramMb:8192,profile:'Balanced',reason:'ram'}};
            if(cmd==='get_default_install_dir')return args.allUsers?'All':'Just me';
            if(cmd.startsWith('run_')){await new Promise(r=>setTimeout(r,90));if(fail){fail=false;throw 'Please retry.';}return 'veyl.exe'}
          }}};
        """)
        p.goto((root/'installer-app/ui/index.html').as_uri())
        ev=p.evaluate
        def snap(label):
            p.wait_for_timeout(650)
            assert ev("document.querySelector('.active').scrollHeight<=document.querySelector('.active').clientHeight+1"),label
            assert ev("document.querySelector('footer:not([hidden])').getBoundingClientRect().top+0.5>=document.querySelector('.active').getBoundingClientRect().bottom")
            p.screenshot(path=out/(label+'.png'),omit_background=True)
        if not un:
            snap('intro')
            assert ev("deviceInfo.textContent.includes('8 GB') && !btnContinue.disabled")
            ev("btnContinue.click();optAll.click();optUser.click()")
            assert ev("installDir.value==='Just me' && !chkFresh.checked && chkStartup.checked")
            snap('options')
            ev("chkFresh.click();chkStartup.click();btnInstall.click();btnInstall.click();btnBack.click()")
            assert ev("btnClose.disabled && btnBack.disabled")
            p.wait_for_timeout(160)
            assert ev("errText.textContent==='Please retry.' && !btnInstall.disabled && calls.filter(c=>c[0]==='run_install').length===1")
            ev("btnInstall.click()");snap("installed")
            assert ev("step3.classList.contains('active') && calls.at(-1)[1].freshProfile && !calls.at(-1)[1].autoStartup")
            ev("chkLaunch.click();btnFinish.click()")
            assert ev("calls.at(-1)[0]==='close' && !calls.some(x=>x[0]==='launch_installed_app')")
        else:
            snap('remove')
            assert ev("!chkWipeData.checked && stepUn1.classList.contains('active')")
            ev("btnUninstall.click();btnUninstall.click()")
            p.wait_for_timeout(160)
            assert ev("unErrText.textContent==='Please retry.' && !btnUninstall.disabled")
            ev("btnUninstall.click()");snap('feedback')
            assert ev("!calls.at(-1)[1].wipeData && btnFeedback.disabled && !calls.some(x=>x[0]==='review_feedback')")
            p.select_option('#reason','RAM usage');p.fill('#note','Check this')
            ev('btnFeedback.click()')
            assert ev("calls.at(-1)[0]==='review_feedback' && calls.at(-1)[1].note==='Check this'")
            ev("btnUnClose.click()");assert ev("calls.at(-1)[0]==='close'")
        p.close()
    b.close()
    assert not errors,errors
    print("PASS setup and uninstall, retries, feedback and fit")
