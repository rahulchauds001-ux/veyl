// Exercise VEYL UI locally with every Windows interaction intercepted.
const {chromium}=require("playwright"),assert=require("node:assert/strict"),fs=require("fs");
const {pathToFileURL}=require("url"),path=require("path");
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM,headless:true});
 try{
 for(const fresh of [true,false]){
  const p=await b.newPage({viewport:{width:740,height:560},offline:true});
  const errors=[];p.on("pageerror",e=>{errors.push(e.stack);console.error(e.stack)});
  p.on("console",c=>{if(c.type()==="error"&&/init error/i.test(c.text()))errors.push(c.text())});
  await p.addInitScript({content:fs.readFileSync(path.join(__dirname,"native-mock.js"),"utf8")+ `
    window.calls=[];window.recorded=0;
    if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=async()=>{recorded++;throw Error("Unexpected capture")};
    const base=__TAURI__.core.invoke;
    const subs={};
    window.evNames=()=>Object.keys(subs);
    __TAURI__.event.listen=(name,handler)=>{(subs[name]??=[]).push(handler);return Promise.resolve(()=>{})};
    window.fire=(name,payload)=>{for(const fn of subs[name]||[])fn({payload})};
    __TAURI__.core.invoke=async(k,a)=>{
       calls.push([k,a]);
       if(k==="get_config")return ${fresh?'{}':'{onboarded:true,userName:"Upgrade",voiceWake:true,verifiedWakeName:"VEYL",voiceRepliesTts:true,continuousConversation:true}'};
       if(k==="list_detected_browsers")return [{name:"Google Chrome",detected:true}];
       if(k==="command_choices")return [];
       return base(k,a);
    };
  `});
  const ev=s=>p.evaluate(s);
  await p.goto(pathToFileURL(path.resolve(__dirname,"../src/index.html")).href);
  await p.waitForTimeout(420);
  assert.deepEqual(errors,[]);
  if(fresh){
   await ev("welcomeNameInput.value='Test';btnWelcomeFinish.click()");
   await p.waitForTimeout(300);
   assert(await ev('!welcomeBackdrop.classList.contains("open")'));
  }
  assert(await ev('!!window.VeylV5 && !!window.VeylV5Plus && !document.querySelector("#sec-voice,#toggleVoice,#btnGlanceListen,#voiceConfirm,#voiceStatus,#sec-intelligence")'));
  await ev('btnOpenSettings.click();document.querySelector("[data-sec=pilot]").click()');
  await p.waitForTimeout(520);
  assert(await ev('document.querySelector("#sec-pilot.active") && btnAddWorkflow.offsetWidth>0 && btnSaveWorkspace && condTriggerSel'));
  if(!fresh && process.env.SHOT)await p.screenshot({path:process.env.SHOT,omitBackground:true});
  await ev('wfTriggerInput.value="Studio";wfStepsInput.value="pause music";btnAddWorkflow.click()');
  await p.waitForTimeout(80);
  assert(await ev('workflowListBox.innerText.includes("Studio")'));
  await ev('btnCloseSettings.click();fire("voice-action",{action:"calc"});fire("game-mode",true);fire("game-mode",false);fire("hotkey-mic-muted",true)');
  assert(await ev('btnMicMute.getAttribute("aria-pressed")==="true"'));
  await ev('fire("hotkey-mic-muted",false)');
  await p.waitForTimeout(250);
  assert(await ev('!calls.some(([k])=>k==="command_run")'));
  await ev('fire("hotkey-commands")');
  await p.waitForTimeout(220);
  await p.locator("#cmdQuery").fill("calculator",{timeout:2200});
  await p.waitForTimeout(290);
  await p.keyboard.press("Enter");await p.waitForTimeout(220);
  assert(await ev('calls.some(([k,a])=>k==="command_run"&&a.id==="calc")'),await ev('cmdList.textContent'));
  assert(await ev('!recorded&&!evNames().some(k=>/voice|gemini|speech/.test(k))&&!calls.some(([k])=>/voice|speech|input_status|speak_text|_ai_|gemini/.test(k))'));
  assert.deepEqual(errors,[]);console.log("PASS",fresh?"fresh":"upgrade","onboarding, settings, Pilot, routines, mic mute, typed Calculator, no speech listener or capture");
  await p.close();
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});