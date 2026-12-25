const results=[];
function ok(v,m){if(!v)throw Error(m);results.push(m)}
hover();tab('lyrics');
ok(q(".lyric-row.current")?.textContent==="new line","initial synced lyric");
click("btnNext2"); await wait(80);
ok(q("p.lyric-row")&&!q("button.lyric-row")&&$("followLine").textContent==="Plain lyrics","untimed text");
click("btnNext2");await wait(80);click("btnNext2");await wait(340);
ok(q(".lyric-row.current")?.textContent==="latest","ignore stale lyrics");
click("btnNext2");await wait(80);
ok(!q(".lyric-row")&&!$("albumCover").querySelector("img")&&$("timeElapsed").textContent==="0:00","clear stopped media");
tab("files");click("btnShelfClip");await wait(40);ok(q(".clip-list-card"),"native clipboard list");
click("btnClearShelf");await wait(80);ok(!q(".clip-list-card")&&!historyItems.length,"native clear IPC");
emit("native-file-enter");emit("native-file-drop",["C:/Pictures/x.jpg","C:/Pictures/x.jpg"]);await wait(40);
ok(document.querySelectorAll(".file-tile").length===1,"drop dedupe");
click("btnPinNotch");emit("window-focus-lost");await wait(230);ok(q(".expanded"),"keep open on drag tab");
click("btnDndToggle");tab("today");await wait(4150);
ok(document.querySelectorAll("[data-nid]").length===2&&!q(".toast-mode"),"DND single queue");
q("[data-nid]").click();ok($("notifDetailMsg").textContent==="Two","unique details");
click("btnInboxClear");ok(!q("[data-nid]"),"clear all alerts");report(results)
