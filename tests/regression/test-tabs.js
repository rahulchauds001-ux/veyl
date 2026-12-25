const results = [];
function ok(state,msg){if(!state) throw Error(msg);results.push(msg)}
hover();
for(const b of document.querySelectorAll('[data-tab]')){b.click();ok(q(".tab-panel.active").id==="tab-"+b.dataset.tab,b.dataset.tab)}
click('btnNavNext');ok(q(".tab-panel.active").id==="tab-music","wrap next");click("btnNavPrev");ok(q(".tab-panel.active").id==="tab-converter","wrap prev");
tab("music");click("btnJumpLyrics");ok(q(".lyric-row.current"),"synced");
let line=q(".lyric-row.current");await wait(320);ok(line===q(".lyric-row.current"),"stable line");
q(".lyric-row:last-child").click();await wait(30);ok($("timeElapsedLyrics").textContent==="0:29","line seek");
$("lyricsBox").dispatchEvent(new WheelEvent("wheel",{deltaY:100}));ok($("followLine").textContent==="Back to live","manual browse");click("followLine");ok($("followLine").textContent==="Following","follow");
click("lyricSize");ok(getComputedStyle(line).fontSize==="21px","resize");
press($("scrubTrackLyrics"),"ArrowLeft");ok($("timeElapsedLyrics").textContent==="0:24","keyboard seek");
click("btnNext2");await wait(100);ok($("trackTitle").textContent==="Midnight Pulse","track switch");
click("btnOpenSettings");click("toggleLyrics");ok(!q(".lyric-row")&&$("nowLine").hidden,"lyrics off");click("toggleLyrics");await wait(40);ok(q(".lyric-row"),"lyrics on");
press(document.body,"Escape");ok(!$("settingsBackdrop").classList.contains("open"),"escape settings");
tab("music");click("btnAppMixer");await wait(40);ok(q(".mixer-tab-btn.active").dataset.mtab==="mixer","mixer");click("btnAudioOut");await wait(40);ok(q(".audio-out-item.active"),"outputs");press(document.body,"Escape");
tab("focus");q('[data-qt-min="10"]').click();await wait(1050);click("btnPomoToggle");ok($("btnPomoToggle").textContent==="Resume","pause");click("btnPomoReset");ok($("pomoTimerText").textContent==="10:00","reset exact timer");
tab("files");click("btnShelfClip");await wait(40);q("[data-filter=color]").click();ok(document.querySelectorAll(".clip-list-card").length===1,"filter");
click("btnClearShelf");await wait(40);click("btnShelfFiles");click("btnShelfClip");await wait(40);ok(!q(".clip-list-card"),"clear persists");
tab("converter");click("btnRunConvert");ok($("convStatus").textContent==="Add a file first","no implicit conversion");
const dt=new DataTransfer();dt.items.add(new File(["bytes"],"work.png"));$('convDropzone').dispatchEvent(new DragEvent('drop',{dataTransfer:dt}));click("btnRunConvert");await wait(80);ok(!q(".conv-chip-item")&&q("#convOpenOut"),"conversion queue");report(results);
