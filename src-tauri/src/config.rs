use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

fn default_scale() -> f64 { 1.0 }
fn default_pomo_work() -> u32 { 25 }
fn default_pomo_break() -> u32 { 5 }
fn default_true() -> bool { true }
fn default_appearance() -> String { "oled".to_string() }
fn default_gradient() -> String { "midnight".to_string() }
fn default_f64_half() -> f64 { 0.55 }
fn default_blur() -> u32 { 28 }
fn default_reminder_category() -> String { "custom".to_string() }
fn default_repeat() -> String { "none".to_string() }
fn default_boost_whitelist() -> Vec<String> {
    vec![
        "chrome.exe".to_string(),
        "discord.exe".to_string(),
        "spotify.exe".to_string(),
        "obs64.exe".to_string(),
        "veyl.exe".to_string(),
    ]
}

fn default_note_folders() -> Vec<NoteFolder> {
    vec![
        NoteFolder { id: "quick".into(), name: "Quick Notes".into(), content: String::new(), pinned: true },
        NoteFolder { id: "personal".into(), name: "Personal".into(), content: String::new(), pinned: false },
        NoteFolder { id: "work".into(), name: "Work".into(), content: String::new(), pinned: false },
    ]
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteFolder {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub content: String,
    #[serde(default)]
    pub pinned: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomWorkflow {
    pub id: String,
    pub name: String,
    pub trigger: String,
    #[serde(default)]
    pub steps: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConditionalRule {
    pub id: String,
    pub trigger: String, // "download_complete" | "battery_low" | "game_start" | "game_end"
    pub action: String,  // "open_downloads" | "dnd_on" | "dnd_off" | "pause_music" | "resume_music" | "notify"
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceItem {
    pub title: String,
    pub target: String, // executable path or URL
    pub kind: String,   // "app" | "url"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspacePreset {
    pub id: String,
    pub name: String,
    pub saved_at: String,
    #[serde(default)]
    pub items: Vec<WorkspaceItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RememberedItem {
    pub id: String,
    pub title: String,
    pub value: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RoutineItem {
    pub id: String,
    pub label: String,
    pub message: String,
    pub start_hour: u8,
    pub start_minute: u8,
    pub end_hour: u8,
    pub end_minute: u8,
    pub icon: String,
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomReminder {
    pub id: String,
    pub title: String,
    pub message: String,
    pub time_hhmm: String,
    pub date_iso: String,
    pub triggered: bool,
    #[serde(default)]
    pub done: bool,
    #[serde(default)]
    pub snoozed_until_hhmm: String,
    #[serde(default = "default_reminder_category")]
    pub category: String,
    #[serde(default = "default_repeat")]
    pub repeat: String,
    #[serde(default)]
    pub remind_day_before: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskItem {
    pub id: String,
    pub title: String,
    pub time: String,
    pub done: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub user_name: String,
    pub notch_style: String,
    #[serde(default)]
    pub glass_material: bool,
    #[serde(default = "default_appearance")]
    pub appearance_mode: String,
    #[serde(default = "default_gradient")]
    pub gradient_preset: String,
    #[serde(default)]
    pub custom_gradient_a: String,
    #[serde(default)]
    pub custom_gradient_b: String,
    #[serde(default = "default_f64_half")]
    pub gradient_intensity: f64,
    #[serde(default = "default_blur")]
    pub glass_blur: u32,
    #[serde(default)]
    pub wallpaper_adaptive: bool,
    #[serde(default = "default_true")]
    pub dynamic_album_colors: bool,
    #[serde(default = "default_true")]
    pub show_lyrics: bool,
    #[serde(default = "default_true")]
    pub pip_enabled: bool,
    #[serde(default = "default_true")]
    pub pip_follow: bool,
    #[serde(default)]
    pub pip_motion: String,
    #[serde(default)]
    pub pip_sfx: bool,
    #[serde(default)]
    pub command_pins: Vec<String>,
    #[serde(default = "default_true")]
    pub auto_hide_fullscreen: bool,
    #[serde(default = "default_true")]
    pub instant_startup: bool,
    pub accent_color: String,
    #[serde(default)]
    pub onboarded: bool,
    #[serde(default = "default_scale")]
    pub notch_scale: f64,
    #[serde(default)]
    pub monitor_index: usize,
    #[serde(default)]
    pub monitor_id: String,
    #[serde(default)]
    pub hover_mode: String,
    #[serde(default)]
    pub island_motion: String,
    #[serde(default)]
    pub hover_preference_set: bool,
    #[serde(default)]
    pub manual_privacy: bool,
    #[serde(default = "default_true")]
    pub privacy_clipboard_filter: bool,
    #[serde(default = "default_true")]
    pub browser_bridge_enabled: bool,
    #[serde(default)]
    pub calendar_ics_url: String,
    #[serde(default)]
    pub update_repo: String,
    #[serde(default)]
    pub scratchpad: String,
    #[serde(default = "default_note_folders")]
    pub note_folders: Vec<NoteFolder>,
    #[serde(default)]
    pub active_note_folder: String,
    #[serde(default)]
    pub custom_workflows: Vec<CustomWorkflow>,
    #[serde(default)]
    pub conditional_rules: Vec<ConditionalRule>,
    #[serde(default)]
    pub saved_workspaces: Vec<WorkspacePreset>,
    #[serde(default)]
    pub remembered_items: Vec<RememberedItem>,
    #[serde(default)]
    pub preferred_browser: String,
    #[serde(default)]
    pub water_reminder_enabled: bool,
    #[serde(default)]
    pub game_boost_enabled: bool,
    #[serde(default)]
    pub dnd_enabled: bool,
    #[serde(default = "default_boost_whitelist")]
    pub boost_whitelist: Vec<String>,
    #[serde(default = "default_pomo_work")]
    pub pomodoro_work_min: u32,
    #[serde(default = "default_pomo_break")]
    pub pomodoro_break_min: u32,
    pub routines: Vec<RoutineItem>,
    pub custom_reminders: Vec<CustomReminder>,
    pub tasks: Vec<TaskItem>,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            user_name: String::new(),
            notch_style: "classic".to_string(),
            glass_material: false,
            appearance_mode: "oled".to_string(),
            gradient_preset: "midnight".to_string(),
            custom_gradient_a: "#0f172a".to_string(),
            custom_gradient_b: "#1e3a8a".to_string(),
            gradient_intensity: 0.55,
            glass_blur: 28,
            wallpaper_adaptive: false,
            dynamic_album_colors: true,
            show_lyrics: true,
            pip_enabled: true,
            pip_follow: true,
            pip_motion: "live".into(),
            pip_sfx: false,
            command_pins: Vec::new(),
            auto_hide_fullscreen: true,
            instant_startup: true,
            accent_color: "#0a84ff".to_string(),
            onboarded: false,
            notch_scale: 1.0,
            monitor_index: 0,
            monitor_id: String::new(),
            hover_mode: "full".into(),
            island_motion: "smooth".into(),
            hover_preference_set: false,
            manual_privacy: false,
            privacy_clipboard_filter: true,
            browser_bridge_enabled: true,
            calendar_ics_url: String::new(),
            update_repo: String::new(),
            scratchpad: String::new(),
            note_folders: default_note_folders(),
            active_note_folder: "quick".into(),
            custom_workflows: Vec::new(),
            conditional_rules: Vec::new(),
            saved_workspaces: Vec::new(),
            remembered_items: Vec::new(),
            preferred_browser: String::new(),
            water_reminder_enabled: false,
            game_boost_enabled: false,
            dnd_enabled: false,
            boost_whitelist: default_boost_whitelist(),
            pomodoro_work_min: 25,
            pomodoro_break_min: 5,
            routines: vec![
                RoutineItem {
                    id: "breakfast".into(),
                    label: "Breakfast & Coffee".into(),
                    message: "Morning fuel time — grab your breakfast & coffee.".into(),
                    start_hour: 8,
                    start_minute: 0,
                    end_hour: 9,
                    end_minute: 0,
                    icon: "coffee".into(),
                    enabled: false,
                },
                RoutineItem {
                    id: "lunch".into(),
                    label: "Lunch Break".into(),
                    message: "Step away for a bit — it's lunch time.".into(),
                    start_hour: 13,
                    start_minute: 0,
                    end_hour: 14,
                    end_minute: 0,
                    icon: "clock".into(),
                    enabled: false,
                },
                RoutineItem {
                    id: "chai".into(),
                    label: "Evening Chai / Coffee".into(),
                    message: "Take a quick break for evening chai or coffee.".into(),
                    start_hour: 16,
                    start_minute: 0,
                    end_hour: 18,
                    end_minute: 30,
                    icon: "coffee".into(),
                    enabled: false,
                },
                RoutineItem {
                    id: "dinner".into(),
                    label: "Dinner Time".into(),
                    message: "Time to wrap up and have dinner.".into(),
                    start_hour: 20,
                    start_minute: 0,
                    end_hour: 21,
                    end_minute: 30,
                    icon: "moon".into(),
                    enabled: false,
                },
                RoutineItem {
                    id: "snack".into(),
                    label: "Late Snack".into(),
                    message: "Grab a light snack & hydrate if you're still up.".into(),
                    start_hour: 22,
                    start_minute: 0,
                    end_hour: 23,
                    end_minute: 0,
                    icon: "clock".into(),
                    enabled: false,
                },
            ],
            custom_reminders: vec![],
            tasks: vec![],
        }
    }
}

pub fn config_path() -> PathBuf {
    let mut base = dirs::config_dir().unwrap_or_else(|| PathBuf::from("."));
    base.push("VEYL");
    let _ = fs::create_dir_all(&base);
    base.push("config.json");
    base
}

pub fn load_config() -> Result<AppConfig, String> {
    let path = config_path();
    let mut cfg = match fs::read_to_string(&path) {
        Ok(content) => serde_json::from_str::<AppConfig>(&content)
            .map_err(|e| format!("Cannot read VEYL profile: {e}"))?,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => AppConfig::default(),
        Err(e) => return Err(e.to_string()),
    };
    if cfg.note_folders.is_empty() {
        cfg.note_folders = default_note_folders();
    }
    if !cfg.scratchpad.is_empty() && cfg.note_folders[0].content.is_empty() {
        cfg.note_folders[0].content = cfg.scratchpad.clone();
    }
    if cfg.active_note_folder.is_empty() {
        cfg.active_note_folder = cfg.note_folders[0].id.clone();
    }
    if cfg.glass_material && cfg.appearance_mode == "oled" {
        cfg.appearance_mode = "liquid".into();
    }
    let choice = path.with_file_name("setup-startup.txt");
    if let Ok(pref) = fs::read_to_string(&choice) {
        if let Ok(value) = pref.trim().parse::<bool>() {
            cfg.instant_startup = value;
            save_config(&cfg)?;
            let _ = fs::remove_file(&choice);
        }
    }
    if !cfg.onboarded {
        return Ok(AppConfig { instant_startup: cfg.instant_startup, ..Default::default() });
    }
    Ok(cfg)
}

pub fn save_config(cfg: &AppConfig) -> Result<(), String> {
    let path = config_path();
    let json = serde_json::to_string_pretty(cfg).map_err(|e| e.to_string())?;
    let tmp_path = path.with_extension("json.tmp");
    fs::write(&tmp_path, &json).map_err(|e| e.to_string())?;
    fs::rename(&tmp_path, &path).map_err(|e| e.to_string())?;
    Ok(())
}
