let historyItems=[{id:'clip',text:'a'}],index=0;
const events={}, emit=(k,payload)=>events[k]({payload});
window.__TAURI__={event:{listen:(k,fn)=>events[k]=fn},core:{invoke:async(cmd,args)=>{
switch(cmd){
case "get_config":return {onboarded:true,userName:'Test'};
case "media_action":index++;return;
case "get_media_state":return {active:index<4,title:String(index),artist:'Sample',durationSec:123,positionSec:4,isPlaying:false};
case "get_lyrics":if(args.title==="2")await new Promise(resolve=>setTimeout(resolve,280));return [{timeSec:args.title==="1"?-1:0,text:["new line","free text","stale","latest"][Number(args.title)]}];
case "get_clipboard_history":return historyItems;
case "clear_clipboard_history":historyItems=[];return;
case "get_windows_notifications":return [{id:1,app:"One",body:"One"},{id:2,app:"Two",body:"Two"}];
case "get_audio_state":return {volume:35,speakerMuted:false,micMuted:false};
default:return null;
}}}
};
