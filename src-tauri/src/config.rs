use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

fn default_scale() -> f64 {
    1.0
}
fn default_pomo_work() -> u32 {
    25
}
fn default_pomo_break() -> u32 {
    5
}
fn default_true() -> bool {
    true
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
    pub notch_style: String, // "classic" | "floating"
    #[serde(default)]
    pub glass_material: bool,
    #[serde(default = "default_true")]
    pub dynamic_album_colors: bool,
    #[serde(default = "default_true")]
    pub show_lyrics: bool,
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
    pub calendar_ics_url: String,
    #[serde(default)]
    pub update_repo: String,
    #[serde(default)]
    pub scratchpad: String,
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
            user_name: "Rahul Chaudhary".to_string(),
            notch_style: "classic".to_string(),
            glass_material: false,
            dynamic_album_colors: true,
            show_lyrics: true,
            auto_hide_fullscreen: true,
            instant_startup: true,
            accent_color: "#0a84ff".to_string(),
            onboarded: false,
            notch_scale: 1.0,
            monitor_index: 0,
            calendar_ics_url: String::new(),
            update_repo: String::new(),
            scratchpad: String::new(),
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
                    enabled: true,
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
                    enabled: true,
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
                    enabled: true,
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
                    enabled: true,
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
                    enabled: true,
                },
            ],
            custom_reminders: vec![],
            tasks: vec![
                TaskItem {
                    id: "t1".into(),
                    title: "Weekly sync".into(),
                    time: "11:00".into(),
                    done: false,
                },
                TaskItem {
                    id: "t2".into(),
                    title: "Evening ranked session".into(),
                    time: "21:30".into(),
                    done: false,
                },
            ],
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

pub fn load_config() -> AppConfig {
    let path = config_path();
    match fs::read_to_string(&path) {
        Ok(content) => serde_json::from_str(&content).unwrap_or_default(),
        Err(_) => {
            let cfg = AppConfig::default();
            let _ = save_config(&cfg);
            cfg
        }
    }
}

pub fn save_config(cfg: &AppConfig) -> Result<(), String> {
    let path = config_path();
    let json = serde_json::to_string_pretty(cfg).map_err(|e| e.to_string())?;
    fs::write(&path, json).map_err(|e| e.to_string())
}
