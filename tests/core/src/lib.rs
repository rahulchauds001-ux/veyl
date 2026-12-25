mod dirs {
    pub fn config_dir() -> Option<std::path::PathBuf> { Some(std::env::current_dir().unwrap().join("mock-profile")) }
}
include!("../../../src-tauri/src/config.rs");
#[test]
fn fresh_profile_and_upgrade() {
 let path=config_path();
 let _ = fs::remove_file(&path);
 let mut c=load_config().unwrap();
 assert!(c.user_name.is_empty() && !c.onboarded && c.scratchpad.is_empty());
 assert!(c.routines.iter().all(|r|!r.enabled) && c.tasks.is_empty() && c.custom_reminders.is_empty());
 c.user_name="Old profile".into(); c.scratchpad="Old note".into();
 save_config(&c).unwrap();
 assert!(load_config().unwrap().user_name.is_empty() && load_config().unwrap().scratchpad.is_empty());
 c.onboarded=true;
 save_config(&c).unwrap();
 fs::write(path.with_file_name("setup-startup.txt"),"false").unwrap();
 let u=load_config().unwrap();
 assert!(u.user_name==c.user_name && !u.instant_startup && u.scratchpad==c.scratchpad);
 assert!(!path.with_file_name("setup-startup.txt").exists());
 fs::write(&path,"invalid").unwrap();
 assert!(load_config().is_err());
 assert_eq!(fs::read_to_string(&path).unwrap(),"invalid");
 fs::remove_file(path).unwrap();
}
pub struct LyricLine{pub text:String,pub time_sec:f64}
#[test]
fn lyrics() {
 let l=parse_lrc("[ar:artist]\n[01:30.200][00:12.35]Hello\n[00:09]First\n[NaN:02]wrong\n[00:10]   ");
 assert_eq!(l.len(),3);
 assert_eq!(l[0].text,"First");
 assert_eq!(l[1].time_sec,12.35);
 assert_eq!(l[2].time_sec,90.2);
}
fn parse_lrc(raw: &str) -> Vec<LyricLine> {
    let mut lines = Vec::new();
    for line in raw.lines() {
        let mut rest = line.trim();
        let mut timestamps = Vec::new();
        while rest.starts_with('[') {
            if let Some(end_idx) = rest.find(']') {
                let ts = &rest[1..end_idx];
                let parts: Vec<&str> = ts.split(':').collect();
                if parts.len() == 2 {
                    if let (Ok(mins), Ok(secs)) = (parts[0].parse::<f64>(), parts[1].parse::<f64>())
                    {
                        let time = mins * 60.0 + secs;
                        if time.is_finite() && time >= 0.0 {
                            timestamps.push(time);
                        }
                    }
                }
                rest = rest[end_idx + 1..].trim_start();
            } else {
                break;
            }
        }
        let text = rest.trim();
        if text.is_empty() || timestamps.is_empty() {
            continue;
        }
        for time_sec in timestamps {
            lines.push(LyricLine {
                time_sec,
                text: text.to_string(),
            });
        }
    }
    lines.sort_by(|a, b| {
        a.time_sec
            .partial_cmp(&b.time_sec)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    lines
}
#[test]
fn old_profile_gets_pip_and_respects_opt_out() {
 let mut v=serde_json::to_value(AppConfig::default()).unwrap();
 let old=v.as_object_mut().unwrap();
 old.remove("pipEnabled");old.remove("pipFollow");
 let mut c:AppConfig=serde_json::from_value(v).unwrap();
 assert!(c.pip_enabled && c.pip_follow);
 c.pip_enabled=false; c.pip_follow=false;
 let x:AppConfig=serde_json::from_str(&serde_json::to_string(&c).unwrap()).unwrap();
 assert!(!x.pip_enabled && !x.pip_follow);
}
#[test]
fn commands_upgrade() {
 let mut v=serde_json::to_value(AppConfig::default()).unwrap();
 let old=v.as_object_mut().unwrap();
 old.remove("commandPins");
 let mut c:AppConfig=serde_json::from_value(v).unwrap();
 assert!(c.command_pins.is_empty());
 c.command_pins.push("system/downloads".into());
 let x:AppConfig=serde_json::from_str(&serde_json::to_string(&c).unwrap()).unwrap();
 assert_eq!(x.command_pins,vec!["system/downloads"]);
}

#[path="../../../shared/device.rs"] mod device;
#[test]
fn missing_device_signals(){
 let status=serde_json::to_value(device::missing_signals_for_test()).unwrap();
 assert_eq!(status["profile"],"Balanced");
 assert!(status["battery"].is_null());
}

#[test]
fn v2_upgrade_preserves_data_and_privacy(){
 let mut cfg=serde_json::to_value(AppConfig::default()).unwrap();
 let obj=cfg.as_object_mut().unwrap();
 for name in ["monitorId","manualPrivacy","hoverMode"]{obj.remove(name);}
 obj.insert("scratchpad".into(),"saved".into());
 let mut c:AppConfig=serde_json::from_value(cfg).unwrap();
 assert!(!c.manual_privacy && c.hover_mode.is_empty() && c.scratchpad=="saved");
 c.manual_privacy=true;
 c.monitor_id="TEST DISPLAY".into();
 c.hover_mode="click".into();
 let res: AppConfig=serde_json::from_slice(&serde_json::to_vec(&c).unwrap()).unwrap();
 assert!(res.manual_privacy && res.monitor_id=="TEST DISPLAY" && res.hover_mode=="click");
}
#[allow(dead_code)]
mod sharing {
 mod tauri {
    #[derive(Clone)] pub struct AppHandle;
    pub trait Emitter { fn emit<T>(&self,_: &str,_:T) -> Result<(),()> { Ok(()) } }
    impl Emitter for AppHandle {}
 }
 include!("../../../src-tauri/src/share_server.rs");
 #[tokio::test]
 async fn real_loopback_stream(){
    let listener=TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr=listener.local_addr().unwrap();
    let path=std::env::temp_dir().join(format!("veyl-local-test-{}",std::process::id()));
    let data=vec![0x7au8;524288];
    std::fs::write(&path,&data).unwrap();
    let file=tokio::fs::File::open(&path).await.unwrap();
    let server=tokio::spawn(serve(listener,file,"sample & draft.dat".into(),"512 KB".into(),"/fixture/".into(),AppHandle,Arc::new(AtomicBool::new(false))));
    for uri in ["/fixture/","/fixture/download"]{
      let mut stream=tokio::net::TcpStream::connect(addr).await.unwrap();
      stream.write_all(format!("GET {uri} HTTP/1.1\r\nHost: localhost\r\n\r\n").as_bytes()).await.unwrap();
      let mut reply=Vec::new();
      timeout(Duration::from_secs(4),stream.read_to_end(&mut reply)).await.unwrap().unwrap();
      let body=&reply[reply.windows(4).position(|a|a==b"\r\n\r\n").unwrap()+4..];
      if uri.ends_with("download"){ assert!(body==data.as_slice()) }
      else {assert!(String::from_utf8_lossy(body).contains("sample &amp; draft.dat"))}
    }
    timeout(Duration::from_secs(4),server).await.unwrap().unwrap();
    assert!(tokio::net::TcpStream::connect(addr).await.is_err());std::fs::remove_file(path).unwrap();
 }
}

#[path="../../../src-tauri/src/engine_usage.rs"] mod engine_usage;
#[path="../../../shared/output.rs"] mod output;

#[path="../../../shared/gaze.rs"] mod gaze;

#[test]
fn model_settings_ignored(){
 let mut obj=serde_json::to_value(AppConfig::default()).unwrap();
 obj["activeAiModel"]="old".into();
 obj["aiMemories"]=serde_json::json!([{"id":"legacy"}]);
 obj["aiGamingAutoUnload"]=true.into();
 let cfg:AppConfig=serde_json::from_value(obj).unwrap();
 let out=serde_json::to_value(cfg).unwrap();
 assert!(out.get("activeAiModel").is_none() && out.get("aiMemories").is_none() && out.get("aiGamingAutoUnload").is_none());
}

#[test]
fn legacy_assistant_settings_are_discarded() {
 let mut obj=serde_json::to_value(AppConfig::default()).unwrap();
 obj["onboarded"]=true.into();
 obj["userName"]="Keep my profile".into();
 obj["scratchpad"]="Retain notes".into();
 obj["customWorkflows"]=serde_json::json!([{"id":"start","name":"Start","trigger":"start","steps":["pause music"]}]);
 let old=serde_json::json!({"petName":"Nova","voiceWake":true,"verifiedWakeName":"Nova","voiceRepliesTts":true,"continuousConversation":true,"activeAiModel":"old","geminiEnabled":true});
 for (k,v) in old.as_object().unwrap() {obj[k]=v.clone();}
 let cfg:AppConfig=serde_json::from_value(obj).unwrap();
 let out=serde_json::to_value(cfg).unwrap();
 for k in old.as_object().unwrap().keys(){assert!(out.get(k).is_none(),"{k} retained");}
 assert_eq!(out["userName"],"Keep my profile");
 assert_eq!(out["scratchpad"],"Retain notes");
 assert_eq!(out["customWorkflows"][0]["trigger"],"start");
}
