use serde::{Deserialize, Serialize};

pub const CURRENT_VERSION: &str = "8.0.0";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub download_url: Option<String>,
    pub release_notes: String,
}

#[derive(Debug, Deserialize)]
struct GhAsset {
    name: String,
    browser_download_url: String,
}

#[derive(Debug, Deserialize)]
struct GhRelease {
    tag_name: String,
    body: Option<String>,
    assets: Option<Vec<GhAsset>>,
}

fn parse_semver(v: &str) -> (u32, u32, u32) {
    let clean = v.trim().trim_start_matches(['v', 'V']);
    let parts: Vec<u32> = clean
        .split('.')
        .map(|p| p.chars().take_while(|c| c.is_ascii_digit()).collect::<String>())
        .map(|s| s.parse::<u32>().unwrap_or(0))
        .collect();
    (
        parts.first().copied().unwrap_or(0),
        parts.get(1).copied().unwrap_or(0),
        parts.get(2).copied().unwrap_or(0),
    )
}

/// Checks GitHub Releases API for a newer VEYL `.exe` installer.
pub async fn check_github_update(repo: &str) -> Result<UpdateInfo, String> {
    let slug = repo.trim().trim_matches('/');
    if slug.is_empty() || !slug.contains('/') {
        return Ok(UpdateInfo {
            current_version: CURRENT_VERSION.to_string(),
            latest_version: CURRENT_VERSION.to_string(),
            update_available: false,
            download_url: None,
            release_notes: "Set your GitHub repo (owner/repo) in Settings to enable auto-updates."
                .to_string(),
        });
    }

    let url = format!("https://api.github.com/repos/{}/releases/latest", slug);
    let client = reqwest::Client::builder()
        .user_agent("VEYL-Updater/8.0")
        .timeout(std::time::Duration::from_secs(8))
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client.get(&url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("GitHub API returned {}", resp.status()));
    }
    let rel: GhRelease = resp.json().await.map_err(|e| e.to_string())?;
    let latest_clean = rel.tag_name.trim().trim_start_matches(['v', 'V']).to_string();
    let update_available = parse_semver(&latest_clean) > parse_semver(CURRENT_VERSION);

    let download_url = rel.assets.unwrap_or_default().into_iter().find_map(|a| {
        let lower = a.name.to_lowercase();
        if lower.ends_with(".exe") {
            Some(a.browser_download_url)
        } else {
            None
        }
    });

    Ok(UpdateInfo {
        current_version: CURRENT_VERSION.to_string(),
        latest_version: latest_clean,
        update_available,
        download_url,
        release_notes: rel.body.unwrap_or_default().chars().take(240).collect(),
    })
}

/// Downloads the latest installer `.exe` to `%TEMP%` and launches it automatically.
pub async fn download_and_launch_installer(download_url: &str) -> Result<String, String> {
    let client = reqwest::Client::builder()
        .user_agent("VEYL-Updater/8.0")
        .timeout(std::time::Duration::from_secs(120))
        .build()
        .map_err(|e| e.to_string())?;

    let bytes = client
        .get(download_url)
        .send()
        .await
        .map_err(|e| e.to_string())?
        .bytes()
        .await
        .map_err(|e| e.to_string())?;

    let target = std::env::temp_dir().join("VEYL-Update-Setup.exe");
    std::fs::write(&target, &bytes).map_err(|e| e.to_string())?;

    #[cfg(windows)]
    {
        std::process::Command::new(&target)
            .spawn()
            .map_err(|e| e.to_string())?;
    }

    Ok(format!("Launched update installer: {}", target.display()))
}
