const shell=$('notchShell'),metrics=[];
const ok=(value,key)=>{if(!value)throw Error(key);metrics.push(key)};
await wait(260);hover();await wait(110);ok(shell.offsetWidth>220&&shell.offsetWidth<637,"expand transition "+shell.offsetWidth+" "+getComputedStyle(shell).transitionDuration);
await wait(350);ok(shell.offsetWidth===636 && shell.offsetHeight===270,"expanded size");
for(const b of document.querySelectorAll("[data-tab]")){b.click();await wait(15)}
await wait(240);ok(q(".tab-panel.active").id==="tab-converter"&&shell.offsetHeight===270,"rapid tab switches");
tab("music");click("btnOpenSettings");input("inputScale",120);q("[data-style=floating]").click();click("btnCloseSettings");await wait(400);
ok(shell.getBoundingClientRect().bottom<=384,"120% viewport fit");
press(document.body,"Escape");await wait(490);
ok(shell.offsetWidth===220&&shell.offsetHeight===36,"collapse");report(metrics)
