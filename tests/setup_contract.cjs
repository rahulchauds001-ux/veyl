const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('path'),{pathToFileURL}=require('url');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM});
 try{for(const mb of [-1,0,125]){
 const p=await b.newPage({viewport:{width:540,height:540},offline:true});
 const errors=[];p.on('pageerror',e=>errors.push(e.stack));
 await p.addInitScript({content:`window.un=${mb>=0};
 ${require("fs").readFileSync(path.join(__dirname,'setup_smoke.py'),'utf8').split(/\r?\n/).slice(14,22).join('\n').replace("profileFound:true","profileFound:true,aiStorageMb:"+mb)}`});
 const ev=s=>p.evaluate(s);
 await p.goto(pathToFileURL(path.resolve(__dirname,'../installer-app/ui/index.html')).href);
 await p.waitForTimeout(540);
 const fit=()=>ev("document.querySelector('.active').scrollHeight<=document.querySelector('.active').clientHeight+1");
 assert(await fit());assert.deepEqual(errors,[]);
 if(mb<0){
 assert(await ev('!btnContinue.disabled && deviceInfo.textContent.includes("8 GB")'));
 await ev("btnContinue.click()");await p.waitForTimeout(400);
 assert(await fit());assert(await ev('!chkFresh.checked && !btnInstall.disabled'));
 await ev("btnInstall.click()");await p.waitForTimeout(220);
 assert(await ev('errText.textContent.includes("Please retry") && !btnInstall.disabled'));
 await ev("btnInstall.click()");await p.waitForTimeout(480);
 assert(await ev('step3.classList.contains("active")'));assert(await fit());
 }else{
 assert.equal(await ev('legacyFiles.style.display!=="none"'),mb>0);
 assert(await ev('!chkRemoveAi.checked && !chkWipeData.checked'));
 await ev("btnUninstall.click()");await p.waitForTimeout(200);
 await ev("btnUninstall.click()");await p.waitForTimeout(450);
 assert(await ev('calls.filter(x=>x[0]==="run_uninstall").length===2 && !calls.at(-1)[1].removeAi && !calls.at(-1)[1].wipeData'));
 }
 assert.deepEqual(errors,[]);console.log("PASS installer UI, legacy MB",mb);await p.close();
 }}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});