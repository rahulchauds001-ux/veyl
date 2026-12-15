use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaState {
    pub active: bool,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub is_playing: bool,
    pub position_sec: f64,
    pub duration_sec: f64,
    pub thumbnail_data_url: Option<String>,
}

impl MediaState {
    pub fn empty() -> Self {
        Self {
            active: false,
            title: String::new(),
            artist: String::new(),
            album: String::new(),
            is_playing: false,
            position_sec: 0.0,
            duration_sec: 0.0,
            thumbnail_data_url: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LyricLine {
    pub time_sec: f64,
    pub text: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LrcLibResponse {
    synced_lyrics: Option<String>,
    plain_lyrics: Option<String>,
}

/// Reads the current Windows SMTC media session on a background MTA thread.
/// Extrapolates live playback position using `LastUpdatedTime` so Chromium/Brave/YouTube
/// and Spotify timelines tick accurately in real time instead of freezing at 0:00.
#[cfg(windows)]
pub fn get_current_media() -> MediaState {
    use base64::{engine::general_purpose::STANDARD, Engine as _};
    use std::time::{SystemTime, UNIX_EPOCH};
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSessionManager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus,
    };
    use windows::Storage::Streams::{Buffer, InputStreamOptions};
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }

    let manager = match GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
        .and_then(|op| op.get())
    {
        Ok(m) => m,
        Err(_) => return MediaState::empty(),
    };

    let session = match manager.GetCurrentSession() {
        Ok(s) => s,
        Err(_) => return MediaState::empty(),
    };

    let props = match session.TryGetMediaPropertiesAsync().and_then(|op| op.get()) {
        Ok(p) => p,
        Err(_) => return MediaState::empty(),
    };

    let title = props.Title().map(|s| s.to_string()).unwrap_or_default();
    if title.is_empty() {
        return MediaState::empty();
    }
    let artist = props.Artist().map(|s| s.to_string()).unwrap_or_default();
    let album = props.AlbumTitle().map(|s| s.to_string()).unwrap_or_default();

    let is_playing = session
        .GetPlaybackInfo()
        .and_then(|info| info.PlaybackStatus())
        .map(|st| st == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing)
        .unwrap_or(false);

    // 100-nanosecond ticks between Windows FILETIME epoch (1601-01-01) and Unix epoch (1970-01-01)
    const WINRT_UNIX_EPOCH_DIFF_100NS: i64 = 116_444_736_000_000_000;

    let (position_sec, duration_sec) = session
        .GetTimelineProperties()
        .map(|tl| {
            let start_sec = tl
                .StartTime()
                .map(|t| t.Duration as f64 / 10_000_000.0)
                .unwrap_or(0.0);
            let end_sec = tl
                .EndTime()
                .map(|t| t.Duration as f64 / 10_000_000.0)
                .unwrap_or(0.0);
            let raw_pos = tl
                .Position()
                .map(|t| t.Duration as f64 / 10_000_000.0)
                .unwrap_or(0.0);

            let dur = (end_sec - start_sec).max(0.0);
            let mut pos = (raw_pos - start_sec).max(0.0);

            if is_playing {
                if let Ok(last_updated) = tl.LastUpdatedTime() {
                    let updated_ticks = last_updated.UniversalTime;
                    if updated_ticks > WINRT_UNIX_EPOCH_DIFF_100NS {
                        if let Ok(now_dur) = SystemTime::now().duration_since(UNIX_EPOCH) {
                            let now_winrt =
                                (now_dur.as_nanos() / 100) as i64 + WINRT_UNIX_EPOCH_DIFF_100NS;
                            let elapsed = ((now_winrt - updated_ticks) as f64) / 10_000_000.0;
                            if elapsed > 0.0 && elapsed < 86_400.0 {
                                pos += elapsed;
                            }
                        }
                    }
                }
            }

            if dur > 0.0 {
                pos = pos.min(dur);
            }
            (pos.max(0.0), dur)
        })
        .unwrap_or((0.0, 0.0));

    let mut thumbnail_data_url = None;
    if let Ok(thumb_ref) = props.Thumbnail() {
        if let Ok(stream) = thumb_ref.OpenReadAsync().and_then(|op| op.get()) {
            let size = stream.Size().unwrap_or(0).min(512 * 1024) as u32;
            if size > 0 {
                if let Ok(buf) = Buffer::Create(size) {
                    if let Ok(read_buf) = stream
                        .ReadAsync(&buf, size, InputStreamOptions::ReadAhead)
                        .and_then(|op| op.get())
                    {
                        if let Ok(reader) =
                            windows::Storage::Streams::DataReader::FromBuffer(&read_buf)
                        {
                            let len = read_buf.Length().unwrap_or(0) as usize;
                            let mut bytes = vec![0u8; len];
                            if reader.ReadBytes(&mut bytes).is_ok() && !bytes.is_empty() {
                                thumbnail_data_url = Some(format!(
                                    "data:image/jpeg;base64,{}",
                                    STANDARD.encode(&bytes)
                                ));
                            }
                        }
                    }
                }
            }
        }
    }

    MediaState {
        active: true,
        title,
        artist,
        album,
        is_playing,
        position_sec,
        duration_sec,
        thumbnail_data_url,
    }
}

#[cfg(not(windows))]
pub fn get_current_media() -> MediaState {
    MediaState::empty()
}

/// Sends Play/Pause, Next, or Previous commands to the active Windows SMTC media player.
#[cfg(windows)]
pub fn send_media_command(action: &str) -> Result<(), String> {
    use windows::Media::Control::GlobalSystemMediaTransportControlsSessionManager;
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }

    let manager = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
        .and_then(|op| op.get())
        .map_err(|e| e.to_string())?;
    let session = manager.GetCurrentSession().map_err(|e| e.to_string())?;

    match action {
        "toggle" => {
            let _ = session.TryTogglePlayPauseAsync().and_then(|op| op.get());
        }
        "next" => {
            let _ = session.TrySkipNextAsync().and_then(|op| op.get());
        }
        "prev" => {
            let _ = session.TrySkipPreviousAsync().and_then(|op| op.get());
        }
        _ => return Err("Unknown media action".to_string()),
    }
    Ok(())
}

#[cfg(not(windows))]
pub fn send_media_command(_action: &str) -> Result<(), String> {
    Ok(())
}

/// Seeks active Windows SMTC media playback to the requested position in seconds.
#[cfg(windows)]
pub fn seek_media(seconds: f64) -> Result<(), String> {
    use windows::Media::Control::GlobalSystemMediaTransportControlsSessionManager;
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }

    let manager = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
        .and_then(|op| op.get())
        .map_err(|e| e.to_string())?;
    let session = manager.GetCurrentSession().map_err(|e| e.to_string())?;
    let ticks = (seconds.max(0.0) * 10_000_000.0) as i64;
    let _ = session
        .TryChangePlaybackPositionAsync(ticks)
        .and_then(|op| op.get());
    Ok(())
}

#[cfg(not(windows))]
pub fn seek_media(_seconds: f64) -> Result<(), String> {
    Ok(())
}

/// Strips YouTube pipes, brackets, video tags, and noise so LRCLIB finds Bollywood/YouTube songs.
fn clean_track_title(raw: &str) -> String {
    // 1. Cut everything after pipe/divider markers (e.g. "Tera Mera Rishta | Awarapan 2 | Emraan...")
    let mut s = raw
        .split('|')
        .next()
        .unwrap_or(raw)
        .split('｜')
        .next()
        .unwrap_or(raw)
        .split("//")
        .next()
        .unwrap_or(raw)
        .to_string();

    // 2. Remove (...) [...] {...} 【...】 blocks
    let mut cleaned = String::with_capacity(s.len());
    let mut depth_paren = 0usize;
    let mut depth_brack = 0usize;
    let mut depth_curly = 0usize;
    let mut depth_cjk = 0usize;
    for ch in s.chars() {
        match ch {
            '(' => depth_paren += 1,
            ')' => depth_paren = depth_paren.saturating_sub(1),
            '[' => depth_brack += 1,
            ']' => depth_brack = depth_brack.saturating_sub(1),
            '{' => depth_curly += 1,
            '}' => depth_curly = depth_curly.saturating_sub(1),
            '【' => depth_cjk += 1,
            '】' => depth_cjk = depth_cjk.saturating_sub(1),
            _ if depth_paren == 0 && depth_brack == 0 && depth_curly == 0 && depth_cjk == 0 => {
                cleaned.push(ch);
            }
            _ => {}
        }
    }
    s = cleaned;

    // 3. Strip common YouTube suffixes case-insensitively
    let lower_markers = [
        " - official music video",
        " - official video",
        " - official audio",
        " - official lyrical",
        " - lyrical video",
        " - lyric video",
        " - full video song",
        " - full song",
        " - full video",
        " - new version",
        " - slowed",
        " - reverb",
        " - unplugged",
        " - reprise",
        " - lofi",
        " - audio",
        " - video",
        " official video",
        " official audio",
        " full song",
        " lyric video",
        " lyrics",
        " feat.",
        " ft.",
    ];
    for marker in &lower_markers {
        if let Some(pos) = s.to_lowercase().find(marker) {
            s.truncate(pos);
        }
    }

    s.trim()
        .trim_end_matches(&['-', '–', '—', ':', ',', ' '][..])
        .trim()
        .to_string()
}

fn is_youtube_label_or_channel(artist: &str) -> bool {
    let a = artist.trim().to_lowercase();
    if a.is_empty() {
        return true;
    }
    let labels = [
        "sony music",
        "t-series",
        "zee music",
        "saregama",
        "tips",
        "yrf",
        "yash raj",
        "vevo",
        " - topic",
        "records",
        "official",
        "music india",
        "youtube",
        "entertainment",
        "films",
        "studios",
        "coke studio",
        "desi music",
        "speed records",
        "panorama music",
        "universal music",
        "warner music",
        "times music",
    ];
    labels.iter().any(|l| a.contains(l))
}

fn extract_lyrics_from_item(data: &LrcLibResponse) -> Vec<LyricLine> {
    if let Some(ref synced) = data.synced_lyrics {
        let parsed = parse_lrc(synced);
        if !parsed.is_empty() {
            return parsed;
        }
    }
    if let Some(ref plain) = data.plain_lyrics {
        let lines: Vec<LyricLine> = plain
            .lines()
            .filter(|l| !l.trim().is_empty())
            .enumerate()
            .map(|(idx, line)| LyricLine {
                time_sec: (idx as f64) * 3.5,
                text: line.trim().to_string(),
            })
            .collect();
        if !lines.is_empty() {
            return lines;
        }
    }
    vec![]
}

async fn lrclib_search(client: &reqwest::Client, query: &str) -> Vec<LyricLine> {
    let q = query.trim();
    if q.len() < 2 {
        return vec![];
    }
    let url = format!("https://lrclib.net/api/search?q={}", urlencoding::encode(q));
    let resp = match client.get(&url).send().await {
        Ok(r) if r.status().is_success() => r,
        _ => return vec![],
    };
    let items: Vec<LrcLibResponse> = match resp.json().await {
        Ok(list) => list,
        Err(_) => return vec![],
    };

    // Prefer first item with true synced LRC timestamps
    for item in &items {
        if let Some(ref synced) = item.synced_lyrics {
            let parsed = parse_lrc(synced);
            if !parsed.is_empty() {
                return parsed;
            }
        }
    }
    // Fallback to plain lyrics
    for item in &items {
        let lines = extract_lyrics_from_item(item);
        if !lines.is_empty() {
            return lines;
        }
    }
    vec![]
}

/// Fetches synced LRC (or plain fallback) lyrics from LRCLIB with YouTube/Bollywood title cleaning.
pub async fn fetch_synced_lyrics(title: &str, artist: &str) -> Vec<LyricLine> {
    if title.trim().is_empty() {
        return vec![];
    }

    let client = match reqwest::Client::builder()
        .user_agent("VEYL/8.0 (Windows Desktop Notch)")
        .timeout(std::time::Duration::from_secs(6))
        .build()
    {
        Ok(c) => c,
        Err(_) => return vec![],
    };

    let clean_title = clean_track_title(title);
    let clean_artist = artist
        .replace(" - Topic", "")
        .replace("VEVO", "")
        .trim()
        .to_string();
    let label_channel = is_youtube_label_or_channel(&clean_artist);

    // Tier 1: Exact /api/get when artist is a real singer/band
    if !label_channel && !clean_title.is_empty() {
        let url = format!(
            "https://lrclib.net/api/get?track_name={}&artist_name={}",
            urlencoding::encode(&clean_title),
            urlencoding::encode(&clean_artist)
        );
        if let Ok(resp) = client.get(&url).send().await {
            if resp.status().is_success() {
                if let Ok(data) = resp.json::<LrcLibResponse>().await {
                    let lines = extract_lyrics_from_item(&data);
                    if !lines.is_empty() {
                        return lines;
                    }
                }
            }
        }
    }

    // Tier 2: /api/search with cleaned title (+ real artist if not a label)
    let primary_query = if !label_channel {
        format!("{} {}", clean_title, clean_artist)
    } else {
        clean_title.clone()
    };
    let found = lrclib_search(&client, &primary_query).await;
    if !found.is_empty() {
        return found;
    }

    // Tier 3: If title is "Song - Extra" or "Artist - Song", try both halves
    if clean_title.contains(" - ") {
        for part in clean_title.split(" - ") {
            let res = lrclib_search(&client, part).await;
            if !res.is_empty() {
                return res;
            }
        }
    }

    // Tier 4: Pure cleaned title alone (if Tier 2 included artist and missed)
    if !label_channel {
        let res = lrclib_search(&client, &clean_title).await;
        if !res.is_empty() {
            return res;
        }
    }

    vec![]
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
                        timestamps.push(mins * 60.0 + secs);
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
