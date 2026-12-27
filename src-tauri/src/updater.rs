use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::cmp::Ordering;

pub const RELEASES_API_URL: &str =
    "https://api.github.com/repos/99S7CK1GC/hanzi-studio/releases/latest";
pub const DOWNLOAD_URL_PREFIX: &str =
    "https://github.com/99S7CK1GC/hanzi-studio/releases/download/";
pub const UPDATE_EVENT_NAME: &str = "hanzi:update";
pub const CHECKSUMS_ASSET_NAME: &str = "SHA256SUMS.txt";

pub fn app_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Semver {
    pub major: u64,
    pub minor: u64,
    pub patch: u64,
    pub prerelease: Vec<String>,
}

impl Semver {
    pub fn parse(raw: &str) -> Option<Self> {
        let trimmed = raw.trim();
        let stripped = trimmed
            .strip_prefix('v')
            .or_else(|| trimmed.strip_prefix('V'))
            .unwrap_or(trimmed);
        if stripped.is_empty() {
            return None;
        }
        // Drop +build metadata per SemVer 2.0.0.
        let without_build = stripped.split('+').next()?;
        let (core, pre_raw) = match without_build.split_once('-') {
            Some((c, p)) => (c, Some(p)),
            None => (without_build, None),
        };
        let mut parts = core.split('.');
        let major = parts.next()?.parse::<u64>().ok()?;
        let minor = parts.next().unwrap_or("0").parse::<u64>().ok()?;
        let patch = parts.next().unwrap_or("0").parse::<u64>().ok()?;
        if parts.next().is_some() {
            return None;
        }
        let prerelease = match pre_raw {
            Some(p) => {
                if p.is_empty() {
                    return None;
                }
                let ids: Vec<String> = p.split('.').map(|s| s.to_string()).collect();
                if ids.iter().any(|id| {
                    id.is_empty()
                        || !id
                            .chars()
                            .all(|c| c.is_ascii_alphanumeric() || c == '-')
                }) {
                    return None;
                }
                ids
            }
            None => Vec::new(),
        };
        Some(Self {
            major,
            minor,
            patch,
            prerelease,
        })
    }
}

impl Ord for Semver {
    fn cmp(&self, other: &Self) -> Ordering {
        match (self.major, self.minor, self.patch).cmp(&(other.major, other.minor, other.patch)) {
            Ordering::Equal => {}
            ord => return ord,
        }
        match (self.prerelease.is_empty(), other.prerelease.is_empty()) {
            (true, true) => Ordering::Equal,
            (true, false) => Ordering::Greater,
            (false, true) => Ordering::Less,
            (false, false) => {
                let max = self.prerelease.len().max(other.prerelease.len());
                for i in 0..max {
                    match (self.prerelease.get(i), other.prerelease.get(i)) {
                        (Some(a), Some(b)) => {
                            let a_num = a.parse::<u64>().ok();
                            let b_num = b.parse::<u64>().ok();
                            let ord = match (a_num, b_num) {
                                (Some(an), Some(bn)) => an.cmp(&bn),
                                (Some(_), None) => Ordering::Less,
                                (None, Some(_)) => Ordering::Greater,
                                (None, None) => a.cmp(b),
                            };
                            if ord != Ordering::Equal {
                                return ord;
                            }
                        }
                        (Some(_), None) => return Ordering::Greater,
                        (None, Some(_)) => return Ordering::Less,
                        (None, None) => break,
                    }
                }
                Ordering::Equal
            }
        }
    }
}

impl PartialOrd for Semver {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

pub fn is_newer_version(current: &str, latest: &str) -> bool {
    match (Semver::parse(current), Semver::parse(latest)) {
        (Some(cur), Some(lat)) => lat > cur,
        _ => false,
    }
}

pub fn is_allowed_download_url(url: &str) -> bool {
    let trimmed = url.trim();
    if !trimmed.starts_with(DOWNLOAD_URL_PREFIX) {
        return false;
    }
    if trimmed.contains("..")
        || trimmed.contains('\\')
        || trimmed.chars().any(|c| c.is_control() || c.is_whitespace())
    {
        return false;
    }
    trimmed.len() > DOWNLOAD_URL_PREFIX.len()
}

pub fn is_safe_asset_filename(name: &str) -> bool {
    let trimmed = name.trim();
    !trimmed.is_empty()
        && !trimmed.contains('/')
        && !trimmed.contains('\\')
        && !trimmed.contains("..")
        && !trimmed.starts_with('.')
        && !trimmed.chars().any(|c| c.is_control())
}

pub fn is_valid_sha256_hex(hex: &str) -> bool {
    hex.len() == 64 && hex.bytes().all(|b| b.is_ascii_hexdigit())
}

/// Parses standard `sha256sum` output (`<64-hex>  <filename>` or `<64-hex> *<filename>`).
/// Keys are the exact filenames present in the file (after stripping an optional leading `*`).
pub fn parse_sha256sums(contents: &str) -> HashMap<String, String> {
    let mut map = HashMap::new();
    for raw_line in contents.lines() {
        let line = raw_line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let mut split = line.splitn(2, |c: char| c == ' ' || c == '\t');
        let Some(digest_raw) = split.next() else {
            continue;
        };
        let Some(rest) = split.next() else {
            continue;
        };
        let digest = digest_raw.trim().to_ascii_lowercase();
        if !is_valid_sha256_hex(&digest) {
            continue;
        }
        let filename_raw = rest.trim_start();
        let filename = filename_raw
            .strip_prefix('*')
            .unwrap_or(filename_raw)
            .trim();
        if !is_safe_asset_filename(filename) {
            continue;
        }
        map.insert(filename.to_string(), digest);
    }
    map
}

#[derive(Debug, Clone, Deserialize)]
pub struct GitHubReleaseAsset {
    pub name: String,
    pub browser_download_url: String,
    #[serde(default)]
    pub size: u64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct GitHubRelease {
    pub tag_name: String,
    #[serde(default)]
    pub html_url: String,
    #[serde(default)]
    pub body: Option<String>,
    #[serde(default)]
    pub assets: Vec<GitHubReleaseAsset>,
}

#[derive(Debug, Clone, Serialize)]
pub struct UpdateCheckResult {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub release_url: String,
    pub release_notes: String,
    pub asset_name: Option<String>,
    pub asset_url: Option<String>,
    pub asset_size: Option<u64>,
    pub sha256: Option<String>,
    pub install_mode: String,
    pub platform: String,
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct UpdateProgressEvent {
    pub stage: String,
    pub progress: Option<u8>,
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
    pub message: String,
    pub file_path: Option<String>,
    pub restart_required: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct UpdateInstallResult {
    pub status: String,
    pub message: String,
    pub file_path: Option<String>,
    pub restart_required: bool,
}

pub fn select_linux_asset(
    assets: &[GitHubReleaseAsset],
    is_appimage: bool,
) -> Option<&GitHubReleaseAsset> {
    let pick_appimage = || {
        assets.iter().find(|a| {
            let lower = a.name.to_ascii_lowercase();
            lower.ends_with(".appimage") && !lower.ends_with(".zsync")
        })
    };
    let pick_deb = || {
        assets.iter().find(|a| {
            let lower = a.name.to_ascii_lowercase();
            lower.ends_with(".deb")
        })
    };
    if is_appimage {
        pick_appimage().or_else(pick_deb)
    } else {
        pick_deb().or_else(pick_appimage)
    }
}

#[cfg(not(target_os = "android"))]
mod desktop {
    use super::*;
    use sha2::{Digest, Sha256};
    use std::fs::{self, File};
    use std::io::{Read, Write};
    use std::path::{Path, PathBuf};
    use std::process::Command;
    use std::time::{Duration, Instant};
    use tauri::{AppHandle, Emitter};

    const MAX_REDIRECTS: usize = 6;
    const CHUNK_SIZE: usize = 64 * 1024;
    const PROGRESS_THROTTLE_MS: u128 = 150;
    const PROGRESS_THROTTLE_BYTES: u64 = 256 * 1024;

    fn set_executable(_path: &Path) -> Result<(), String> {
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mut perms = fs::metadata(_path)
                .map_err(|e| format!("Failed reading downloaded file permissions: {}", e))?
                .permissions();
            perms.set_mode(0o755);
            fs::set_permissions(_path, perms)
                .map_err(|e| format!("Failed setting executable permission: {}", e))?;
        }
        Ok(())
    }

    fn build_agent() -> ureq::Agent {
        ureq::AgentBuilder::new()
            .timeout_connect(Duration::from_secs(15))
            .timeout_read(Duration::from_secs(60))
            .timeout_write(Duration::from_secs(30))
            .redirects(0)
            .user_agent(&format!("Hanzi-Studio/{}", app_version()))
            .build()
    }

    fn get_https_with_redirects(
        agent: &ureq::Agent,
        initial_url: &str,
        accept: &str,
    ) -> Result<ureq::Response, String> {
        let mut current = initial_url.trim().to_string();
        for _ in 0..=MAX_REDIRECTS {
            if !current.starts_with("https://") {
                return Err(format!("Blocked non-HTTPS URL: {}", current));
            }
            let resp = agent
                .get(&current)
                .set("Accept", accept)
                .call()
                .map_err(|e| match e {
                    ureq::Error::Status(code, _) => format!("HTTP error {} fetching {}", code, current),
                    ureq::Error::Transport(t) => format!("Network error: {}", t),
                })?;

            let status = resp.status();
            if matches!(status, 301 | 302 | 303 | 307 | 308) {
                let loc = resp
                    .header("Location")
                    .ok_or_else(|| "Redirect response missing Location header".to_string())?;
                if !loc.starts_with("https://") {
                    return Err(format!("Blocked non-HTTPS redirect target: {}", loc));
                }
                current = loc.to_string();
                continue;
            }
            return Ok(resp);
        }
        Err(format!("Too many redirects (>{})", MAX_REDIRECTS))
    }

    fn emit_progress(app: &AppHandle, event: UpdateProgressEvent) {
        let _ = app.emit(UPDATE_EVENT_NAME, event);
    }

    fn current_install_mode() -> (&'static str, Option<PathBuf>) {
        if let Some(appimage) = std::env::var_os("APPIMAGE") {
            let p = PathBuf::from(appimage);
            if !p.as_os_str().is_empty() {
                return ("appimage", Some(p));
            }
        }
        ("deb", None)
    }

    fn fetch_release_and_checksums(
        agent: &ureq::Agent,
    ) -> Result<(GitHubRelease, HashMap<String, String>), String> {
        let resp = get_https_with_redirects(
            agent,
            RELEASES_API_URL,
            "application/vnd.github+json",
        )?;
        let release: GitHubRelease = resp
            .into_json()
            .map_err(|e| format!("Failed parsing GitHub release JSON: {}", e))?;

        let sums_asset = release
            .assets
            .iter()
            .find(|a| a.name == CHECKSUMS_ASSET_NAME)
            .ok_or_else(|| {
                format!(
                    "Release {} is missing required {} verification file.",
                    release.tag_name, CHECKSUMS_ASSET_NAME
                )
            })?;

        if !is_allowed_download_url(&sums_asset.browser_download_url) {
            return Err(format!(
                "Refusing {} from untrusted URL: {}",
                CHECKSUMS_ASSET_NAME, sums_asset.browser_download_url
            ));
        }

        let sums_resp = get_https_with_redirects(
            agent,
            &sums_asset.browser_download_url,
            "text/plain",
        )?;
        let sums_text = sums_resp
            .into_string()
            .map_err(|e| format!("Failed reading {}: {}", CHECKSUMS_ASSET_NAME, e))?;
        let checksums = parse_sha256sums(&sums_text);
        if checksums.is_empty() {
            return Err(format!("{} contains no valid SHA-256 entries.", CHECKSUMS_ASSET_NAME));
        }
        Ok((release, checksums))
    }

    pub fn check_for_update() -> Result<UpdateCheckResult, String> {
        let current = app_version().to_string();
        let (install_mode, appimage_path) = current_install_mode();
        let agent = build_agent();

        let resp = get_https_with_redirects(
            &agent,
            RELEASES_API_URL,
            "application/vnd.github+json",
        )?;
        let release: GitHubRelease = resp
            .into_json()
            .map_err(|e| format!("Failed parsing GitHub release JSON: {}", e))?;

        let latest = release.tag_name.trim_start_matches(['v', 'V']).to_string();
        let available = is_newer_version(&current, &release.tag_name);

        if !available {
            return Ok(UpdateCheckResult {
                current_version: current,
                latest_version: latest,
                update_available: false,
                release_url: release.html_url,
                release_notes: release.body.unwrap_or_default(),
                asset_name: None,
                asset_url: None,
                asset_size: None,
                sha256: None,
                install_mode: install_mode.to_string(),
                platform: "linux".to_string(),
                message: None,
            });
        }

        let sums_asset = release
            .assets
            .iter()
            .find(|a| a.name == CHECKSUMS_ASSET_NAME)
            .ok_or_else(|| {
                format!(
                    "Release {} is missing required {} file; update aborted.",
                    release.tag_name, CHECKSUMS_ASSET_NAME
                )
            })?;
        if !is_allowed_download_url(&sums_asset.browser_download_url) {
            return Err(format!(
                "Untrusted {} download URL.",
                CHECKSUMS_ASSET_NAME
            ));
        }

        let sums_text = get_https_with_redirects(
            &agent,
            &sums_asset.browser_download_url,
            "text/plain",
        )?
        .into_string()
        .map_err(|e| format!("Failed reading {}: {}", CHECKSUMS_ASSET_NAME, e))?;
        let checksums = parse_sha256sums(&sums_text);

        let asset = select_linux_asset(&release.assets, appimage_path.is_some()).ok_or_else(|| {
            "No compatible Linux package (.AppImage or .deb) found in latest release.".to_string()
        })?;
        if !is_safe_asset_filename(&asset.name) {
            return Err(format!("Unsafe release asset filename: {}", asset.name));
        }
        if !is_allowed_download_url(&asset.browser_download_url) {
            return Err(format!(
                "Refusing download from untrusted URL: {}",
                asset.browser_download_url
            ));
        }
        let expected_sha = checksums
            .get(&asset.name)
            .cloned()
            .ok_or_else(|| {
                format!(
                    "{} has no checksum entry for {}; update aborted.",
                    CHECKSUMS_ASSET_NAME, asset.name
                )
            })?;

        Ok(UpdateCheckResult {
            current_version: current,
            latest_version: latest,
            update_available: true,
            release_url: release.html_url,
            release_notes: release.body.unwrap_or_default(),
            asset_name: Some(asset.name.clone()),
            asset_url: Some(asset.browser_download_url.clone()),
            asset_size: Some(asset.size),
            sha256: Some(expected_sha),
            install_mode: if asset.name.to_ascii_lowercase().ends_with(".appimage")
                && appimage_path.is_some()
            {
                "appimage".to_string()
            } else {
                "deb".to_string()
            },
            platform: "linux".to_string(),
            message: None,
        })
    }

    fn resolve_downloads_dir() -> Result<PathBuf, String> {
        let home = std::env::var_os("HOME")
            .ok_or_else(|| "Could not determine HOME directory.".to_string())?;
        let dir = PathBuf::from(home).join("Downloads");
        fs::create_dir_all(&dir)
            .map_err(|e| format!("Failed creating {}: {}", dir.display(), e))?;
        Ok(dir)
    }

    fn format_hex(bytes: &[u8]) -> String {
        let mut out = String::with_capacity(bytes.len() * 2);
        for b in bytes {
            out.push_str(&format!("{:02x}", b));
        }
        out
    }

    fn download_and_verify(
        app: &AppHandle,
        agent: &ureq::Agent,
        url: &str,
        expected_sha256: &str,
        expected_size: Option<u64>,
        dest_tmp: &Path,
    ) -> Result<(), String> {
        if !is_allowed_download_url(url) {
            return Err(format!("Refusing download from untrusted URL: {}", url));
        }
        if let Some(parent) = dest_tmp.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("Failed creating download directory: {}", e))?;
        }

        let resp = get_https_with_redirects(agent, url, "application/octet-stream")?;
        let header_total = resp
            .header("Content-Length")
            .and_then(|v| v.parse::<u64>().ok());
        let total = header_total.or(expected_size).filter(|&n| n > 0);

        let mut reader = resp.into_reader();
        let mut file = File::create(dest_tmp)
            .map_err(|e| format!("Failed creating temp file {}: {}", dest_tmp.display(), e))?;
        let mut hasher = Sha256::new();
        let mut buf = vec![0u8; CHUNK_SIZE];
        let mut downloaded: u64 = 0;
        let mut last_emit = Instant::now();
        let mut last_bytes: u64 = 0;
        let mut last_pct: Option<u8> = None;

        emit_progress(
            app,
            UpdateProgressEvent {
                stage: "downloading".to_string(),
                progress: total.map(|_| 0),
                downloaded_bytes: 0,
                total_bytes: total,
                message: "Starting download…".to_string(),
                file_path: None,
                restart_required: false,
            },
        );

        let read_result = (|| -> Result<(), String> {
            loop {
                let n = reader
                    .read(&mut buf)
                    .map_err(|e| format!("Download interrupted: {}", e))?;
                if n == 0 {
                    break;
                }
                file.write_all(&buf[..n])
                    .map_err(|e| format!("Failed writing update file: {}", e))?;
                hasher.update(&buf[..n]);
                downloaded += n as u64;

                let pct = total.map(|t| ((downloaded.saturating_mul(100)) / t).min(100) as u8);
                let elapsed_ms = last_emit.elapsed().as_millis();
                let should_emit = match pct {
                    Some(p) => Some(p) != last_pct && (elapsed_ms >= PROGRESS_THROTTLE_MS || p == 100),
                    None => {
                        (elapsed_ms >= PROGRESS_THROTTLE_MS
                            && downloaded.saturating_sub(last_bytes) >= PROGRESS_THROTTLE_BYTES)
                            || elapsed_ms >= 500
                    }
                };
                if should_emit {
                    last_emit = Instant::now();
                    last_bytes = downloaded;
                    last_pct = pct;
                    emit_progress(
                        app,
                        UpdateProgressEvent {
                            stage: "downloading".to_string(),
                            progress: pct,
                            downloaded_bytes: downloaded,
                            total_bytes: total,
                            message: "Downloading update…".to_string(),
                            file_path: None,
                            restart_required: false,
                        },
                    );
                }
            }
            file.flush()
                .map_err(|e| format!("Failed flushing update file: {}", e))?;
            Ok(())
        })();

        if let Err(err) = read_result {
            let _ = fs::remove_file(dest_tmp);
            return Err(err);
        }

        emit_progress(
            app,
            UpdateProgressEvent {
                stage: "verifying".to_string(),
                progress: Some(100),
                downloaded_bytes: downloaded,
                total_bytes: total.or(Some(downloaded)),
                message: "Verifying SHA-256 checksum…".to_string(),
                file_path: None,
                restart_required: false,
            },
        );

        let actual = format_hex(&hasher.finalize());
        if actual != expected_sha256.to_ascii_lowercase() {
            let _ = fs::remove_file(dest_tmp);
            return Err(format!(
                "SHA-256 mismatch! Update deleted for safety (expected {}, got {}).",
                expected_sha256, actual
            ));
        }
        Ok(())
    }

    pub fn install_update(app: &AppHandle) -> Result<UpdateInstallResult, String> {
        let (_, appimage_path) = current_install_mode();
        let agent = build_agent();

        emit_progress(
            app,
            UpdateProgressEvent {
                stage: "checking".to_string(),
                progress: None,
                downloaded_bytes: 0,
                total_bytes: None,
                message: "Fetching release checksums…".to_string(),
                file_path: None,
                restart_required: false,
            },
        );

        let (release, checksums) = fetch_release_and_checksums(&agent)?;
        if !is_newer_version(app_version(), &release.tag_name) {
            return Err(format!("Already up to date (v{}).", app_version()));
        }

        let asset = select_linux_asset(&release.assets, appimage_path.is_some()).ok_or_else(|| {
            "No compatible Linux package (.AppImage or .deb) found in latest release.".to_string()
        })?;
        if !is_safe_asset_filename(&asset.name) {
            return Err(format!("Unsafe asset filename: {}", asset.name));
        }
        if !is_allowed_download_url(&asset.browser_download_url) {
            return Err(format!(
                "Refusing download from untrusted URL: {}",
                asset.browser_download_url
            ));
        }
        let expected_sha = checksums
            .get(&asset.name)
            .ok_or_else(|| {
                format!(
                    "{} has no checksum entry for {}; update aborted.",
                    CHECKSUMS_ASSET_NAME, asset.name
                )
            })?;

        let is_target_appimage =
            asset.name.to_ascii_lowercase().ends_with(".appimage") && appimage_path.is_some();

        if is_target_appimage {
            let target = appimage_path.expect("checked is_some");
            let parent = target
                .parent()
                .ok_or_else(|| "Invalid APPIMAGE path.".to_string())?;
            let tmp_path = parent.join(format!(".{}.download", asset.name));

            if let Err(err) = download_and_verify(
                app,
                &agent,
                &asset.browser_download_url,
                expected_sha,
                Some(asset.size),
                &tmp_path,
            ) {
                emit_progress(
                    app,
                    UpdateProgressEvent {
                        stage: "error".to_string(),
                        progress: None,
                        downloaded_bytes: 0,
                        total_bytes: None,
                        message: err.clone(),
                        file_path: None,
                        restart_required: false,
                    },
                );
                return Err(err);
            }

            if let Err(err) = set_executable(&tmp_path) {
                let _ = fs::remove_file(&tmp_path);
                return Err(err);
            }

            fs::rename(&tmp_path, &target).map_err(|e| {
                let _ = fs::remove_file(&tmp_path);
                format!("Failed replacing AppImage at {}: {}", target.display(), e)
            })?;

            let msg = format!(
                "Updated to v{} and verified SHA-256. Restart to finish.",
                release.tag_name.trim_start_matches(['v', 'V'])
            );
            emit_progress(
                app,
                UpdateProgressEvent {
                    stage: "ready_to_restart".to_string(),
                    progress: Some(100),
                    downloaded_bytes: asset.size,
                    total_bytes: Some(asset.size),
                    message: msg.clone(),
                    file_path: Some(target.to_string_lossy().to_string()),
                    restart_required: true,
                },
            );
            return Ok(UpdateInstallResult {
                status: "ready_to_restart".to_string(),
                message: msg,
                file_path: Some(target.to_string_lossy().to_string()),
                restart_required: true,
            });
        }

        // .deb (or fallback download to ~/Downloads)
        let downloads_dir = resolve_downloads_dir()?;
        let final_path = downloads_dir.join(&asset.name);
        let tmp_path = downloads_dir.join(format!(".{}.part", asset.name));

        if let Err(err) = download_and_verify(
            app,
            &agent,
            &asset.browser_download_url,
            expected_sha,
            Some(asset.size),
            &tmp_path,
        ) {
            emit_progress(
                app,
                UpdateProgressEvent {
                    stage: "error".to_string(),
                    progress: None,
                    downloaded_bytes: 0,
                    total_bytes: None,
                    message: err.clone(),
                    file_path: None,
                    restart_required: false,
                },
            );
            return Err(err);
        }

        fs::rename(&tmp_path, &final_path).map_err(|e| {
            let _ = fs::remove_file(&tmp_path);
            format!("Failed saving update to {}: {}", final_path.display(), e)
        })?;

        let path_str = final_path.to_string_lossy().to_string();
        if asset.name.to_ascii_lowercase().ends_with(".deb") {
            emit_progress(
                app,
                UpdateProgressEvent {
                    stage: "installing".to_string(),
                    progress: Some(100),
                    downloaded_bytes: asset.size,
                    total_bytes: Some(asset.size),
                    message: "Requesting system permission to install .deb package…".to_string(),
                    file_path: Some(path_str.clone()),
                    restart_required: false,
                },
            );

            let dpkg_res = Command::new("pkexec")
                .args(["dpkg", "-i", &path_str])
                .status();

            match dpkg_res {
                Ok(status) if status.success() => {
                    let msg = format!(
                        "Installed v{}! Restart Hanzi Studio to use the new version.",
                        release.tag_name.trim_start_matches(['v', 'V'])
                    );
                    emit_progress(
                        app,
                        UpdateProgressEvent {
                            stage: "ready_to_restart".to_string(),
                            progress: Some(100),
                            downloaded_bytes: asset.size,
                            total_bytes: Some(asset.size),
                            message: msg.clone(),
                            file_path: Some(path_str.clone()),
                            restart_required: true,
                        },
                    );
                    return Ok(UpdateInstallResult {
                        status: "installed".to_string(),
                        message: msg,
                        file_path: Some(path_str),
                        restart_required: true,
                    });
                }
                _ => {
                    let msg = format!(
                        "Verified package saved to {}. Run: sudo dpkg -i \"{}\"",
                        path_str, path_str
                    );
                    emit_progress(
                        app,
                        UpdateProgressEvent {
                            stage: "done".to_string(),
                            progress: Some(100),
                            downloaded_bytes: asset.size,
                            total_bytes: Some(asset.size),
                            message: msg.clone(),
                            file_path: Some(path_str.clone()),
                            restart_required: false,
                        },
                    );
                    return Ok(UpdateInstallResult {
                        status: "downloaded".to_string(),
                        message: msg,
                        file_path: Some(path_str),
                        restart_required: false,
                    });
                }
            }
        }

        // Fallback AppImage saved to ~/Downloads when not running as an AppImage.
        let _ = set_executable(&final_path);
        let msg = format!("Verified update saved to {}.", path_str);
        emit_progress(
            app,
            UpdateProgressEvent {
                stage: "done".to_string(),
                progress: Some(100),
                downloaded_bytes: asset.size,
                total_bytes: Some(asset.size),
                message: msg.clone(),
                file_path: Some(path_str.clone()),
                restart_required: false,
            },
        );
        Ok(UpdateInstallResult {
            status: "downloaded".to_string(),
            message: msg,
            file_path: Some(path_str),
            restart_required: false,
        })
    }

    pub fn restart_app(app: &AppHandle) -> Result<(), String> {
        let exe = if let Some(appimage) = std::env::var_os("APPIMAGE") {
            let p = PathBuf::from(appimage);
            if p.exists() {
                p
            } else {
                std::env::current_exe().map_err(|e| format!("Cannot find executable: {}", e))?
            }
        } else {
            std::env::current_exe().map_err(|e| format!("Cannot find executable: {}", e))?
        };
        Command::new(&exe)
            .spawn()
            .map_err(|e| format!("Failed launching {}: {}", exe.display(), e))?;
        app.exit(0);
        Ok(())
    }
}

#[cfg(target_os = "android")]
mod desktop {
    use super::*;
    use tauri::AppHandle;

    pub fn check_for_update() -> Result<UpdateCheckResult, String> {
        Err("Use the native Android updater bridge on Android.".into())
    }

    pub fn install_update(_app: &AppHandle) -> Result<UpdateInstallResult, String> {
        Err("Use the native Android updater bridge on Android.".into())
    }

    pub fn restart_app(_app: &AppHandle) -> Result<(), String> {
        Err("Restart is handled by the Android package installer.".into())
    }
}

pub use desktop::{check_for_update, install_update, restart_app};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn semver_parsing_and_comparison() {
        assert!(is_newer_version("0.3.0", "0.3.1"));
        assert!(is_newer_version("0.3.0", "v0.4.0"));
        assert!(is_newer_version("v0.3.0", "1.0.0"));
        assert!(!is_newer_version("0.3.0", "v0.3.0"));
        assert!(!is_newer_version("0.3.1", "0.3.0"));
        assert!(!is_newer_version("0.3.0", "0.3.0+build.123"));

        // Prerelease rules per SemVer 2.0.0
        assert!(is_newer_version("0.4.0-alpha.1", "0.4.0"));
        assert!(is_newer_version("0.4.0-alpha.1", "0.4.0-alpha.2"));
        assert!(is_newer_version("0.4.0-alpha.2", "0.4.0-alpha.10"));
        assert!(is_newer_version("0.4.0-alpha", "0.4.0-beta"));
        assert!(!is_newer_version("0.4.0", "0.4.0-rc.1"));
        assert!(!is_newer_version("invalid", "0.4.0"));
        assert!(Semver::parse("v1.2.3.4").is_none());
        assert!(Semver::parse("1.2.3-").is_none());
    }

    #[test]
    fn parse_sha256sums_handles_standard_formats() {
        let a = "a".repeat(64);
        let b = "B".repeat(64);
        let content = format!(
            "# comment line\n\n{a}  Hanzi.Studio_0.4.0_amd64.AppImage\n{b} *Hanzi.Studio_0.4.0_android-arm64.apk\nnot-a-hash  bad.deb\n{a}  ../escape.deb\n"
        );
        let parsed = parse_sha256sums(&content);
        assert_eq!(parsed.len(), 2);
        assert_eq!(
            parsed.get("Hanzi.Studio_0.4.0_amd64.AppImage").map(String::as_str),
            Some(a.as_str())
        );
        assert_eq!(
            parsed.get("Hanzi.Studio_0.4.0_android-arm64.apk").map(String::as_str),
            Some(b.to_ascii_lowercase().as_str())
        );
        assert!(!parsed.contains_key("bad.deb"));
        assert!(!parsed.contains_key("../escape.deb"));
    }

    #[test]
    fn download_url_allowlist_is_strict() {
        assert!(is_allowed_download_url(
            "https://github.com/99S7CK1GC/hanzi-studio/releases/download/v0.4.0/Hanzi.Studio_0.4.0_amd64.AppImage"
        ));
        assert!(!is_allowed_download_url(
            "http://github.com/99S7CK1GC/hanzi-studio/releases/download/v0.4.0/app.AppImage"
        ));
        assert!(!is_allowed_download_url(
            "https://github.com/evil/repo/releases/download/v0.4.0/app.AppImage"
        ));
        assert!(!is_allowed_download_url(
            "https://github.com/99S7CK1GC/hanzi-studio/releases/download/../evil"
        ));
        assert!(!is_allowed_download_url(
            "https://evil.example/99S7CK1GC/hanzi-studio/releases/download/v0.4.0/a"
        ));
    }

    #[test]
    fn linux_asset_selection_prefers_matching_install_type() {
        let assets = vec![
            GitHubReleaseAsset {
                name: "Hanzi.Studio_0.4.0_amd64.AppImage.zsync".into(),
                browser_download_url: "https://github.com/99S7CK1GC/hanzi-studio/releases/download/v0.4.0/a.zsync".into(),
                size: 100,
            },
            GitHubReleaseAsset {
                name: "Hanzi.Studio_0.4.0_amd64.AppImage".into(),
                browser_download_url: "https://github.com/99S7CK1GC/hanzi-studio/releases/download/v0.4.0/a.AppImage".into(),
                size: 1000,
            },
            GitHubReleaseAsset {
                name: "Hanzi.Studio_0.4.0_amd64.deb".into(),
                browser_download_url: "https://github.com/99S7CK1GC/hanzi-studio/releases/download/v0.4.0/a.deb".into(),
                size: 900,
            },
        ];
        assert_eq!(
            select_linux_asset(&assets, true).unwrap().name,
            "Hanzi.Studio_0.4.0_amd64.AppImage"
        );
        assert_eq!(
            select_linux_asset(&assets, false).unwrap().name,
            "Hanzi.Studio_0.4.0_amd64.deb"
        );
    }
}
