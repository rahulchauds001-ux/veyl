use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemNotification {
    pub id: u32,
    pub app: String,
    pub title: String,
    pub body: String,
    pub time: String,
}

/// Reads recent Windows Toast notifications via `UserNotificationListener` on a background MTA thread.
/// Gracefully returns an empty list if Windows Notification Access is not yet granted.
#[cfg(windows)]
pub fn fetch_windows_notifications(since: i64) -> Vec<SystemNotification> {
    use windows::UI::Notifications::Management::{
        UserNotificationListener, UserNotificationListenerAccessStatus,
    };
    use windows::UI::Notifications::{KnownNotificationBindings, NotificationKinds};
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }

    let Ok(listener) = UserNotificationListener::Current() else {
        return vec![];
    };
    let status = listener
        .GetAccessStatus()
        .unwrap_or(UserNotificationListenerAccessStatus::Unspecified);
    if status != UserNotificationListenerAccessStatus::Allowed {
        return vec![];
    }

    let Ok(op) = listener.GetNotificationsAsync(NotificationKinds::Toast) else {
        return vec![];
    };
    let Ok(list) = op.get() else {
        return vec![];
    };

    let mut out = Vec::new();
    let count = list.Size().unwrap_or(0);
    let toast_binding_name = match KnownNotificationBindings::ToastGeneric() {
        Ok(name) => name,
        Err(_) => return vec![],
    };

    for i in 0..count {
        let Ok(item) = list.GetAt(i) else {
            continue;
        };
        // Filter before truncating, even if Windows granted access after startup.
        let Ok(created) = item.CreationTime() else { continue };
        if created.UniversalTime <= since { continue; }
        let Ok(id) = item.Id() else { continue };
        let app = item
            .AppInfo()
            .and_then(|a| a.DisplayInfo())
            .and_then(|d| d.DisplayName())
            .map(|s| s.to_string())
            .unwrap_or_else(|_| "Windows".to_string());

        let mut texts: Vec<String> = Vec::new();
        if let Ok(notif) = item.Notification() {
            if let Ok(visual) = notif.Visual() {
                if let Ok(binding) = visual.GetBinding(&toast_binding_name) {
                    if let Ok(elems) = binding.GetTextElements() {
                        let n = elems.Size().unwrap_or(0);
                        for j in 0..n.min(4) {
                            if let Ok(el) = elems.GetAt(j) {
                                if let Ok(t) = el.Text() {
                                    let s = t.to_string();
                                    if !s.trim().is_empty() {
                                        texts.push(s);
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        let title = texts.first().cloned().unwrap_or_default();
        let body = if texts.len() > 1 {
            texts[1..].join(" — ")
        } else {
            title.clone()
        };
        if body.trim().is_empty() {
            continue;
        }
        out.push((created.UniversalTime, SystemNotification {
            id,
            app,
            title,
            body,
            time: "live".to_string(),
        }));
    }

    out.sort_by_key(|(created, _)| *created);
    let skip = out.len().saturating_sub(20);
    out.into_iter().skip(skip).map(|(_, item)| item).collect()
}

#[cfg(not(windows))]
pub fn fetch_windows_notifications(_since: i64) -> Vec<SystemNotification> {
    vec![]
}

/// Opens Windows Privacy -> Notifications settings page so the user can grant Notification Access in 1 click.
pub fn open_notification_settings() -> Result<(), String> {
    #[cfg(windows)]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", "ms-settings:privacy-notifications"])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}
