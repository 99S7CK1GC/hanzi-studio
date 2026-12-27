mod curriculum;
mod daily;
mod db;
mod packs;
mod srs;
mod stroke;
mod tts;
mod updater;

use curriculum::{load_curriculum_with_overrides, Curriculum};
use daily::{epoch_to_iso_date, generate_daily_challenge, DailyChallenge};
use packs::{
    install_pack, load_installed_packs, remove_pack, PackStatusResponse, PackUpdateResponse,
    DEFAULT_MANIFEST_URL,
};
use rusqlite::Connection;
use serde::Serialize;
use srs::{
    apply_review, complete_daily, complete_unit, normalize_daily_view, now_epoch_secs,
    CardProgress, UserProgress,
};
use std::path::PathBuf;
use std::sync::{Mutex, RwLock};
use stroke::{evaluate_stroke, StrokeResult};
use tauri::{Manager, State};
use tts::TtsEngine;

pub struct AppState {
    pub curriculum: RwLock<Curriculum>,
    pub content_dir: PathBuf,
    pub db: Mutex<Connection>,
    pub progress: Mutex<UserProgress>,
    pub tts: TtsEngine,
}

#[derive(Serialize)]
pub struct DailyChallengeResponse {
    pub challenge: DailyChallenge,
    pub completed: bool,
}

#[derive(Serialize)]
pub struct ReviewResponse {
    pub card: CardProgress,
    pub progress: UserProgress,
}

#[tauri::command]
fn get_curriculum(state: State<'_, AppState>) -> Result<Curriculum, String> {
    state
        .curriculum
        .read()
        .map(|cur| cur.clone())
        .map_err(|_| "Curriculum lock poisoned".into())
}

#[tauri::command]
fn reload_curriculum(state: State<'_, AppState>) -> Result<Curriculum, String> {
    let loaded = load_curriculum_with_overrides(&state.content_dir);
    let mut cur = state
        .curriculum
        .write()
        .map_err(|_| "Curriculum lock poisoned".to_string())?;
    *cur = loaded.clone();
    Ok(loaded)
}

#[tauri::command]
fn get_pack_status(state: State<'_, AppState>) -> PackStatusResponse {
    PackStatusResponse {
        manifest_url: DEFAULT_MANIFEST_URL.to_string(),
        installed: load_installed_packs(&state.content_dir),
    }
}

#[tauri::command]
fn install_content_pack(
    state: State<'_, AppState>,
    id: String,
    version: String,
    filename: String,
    raw_json: String,
    expected_sha256: Option<String>,
) -> Result<PackUpdateResponse, String> {
    let (pack, installed, merged) = install_pack(
        &state.content_dir,
        &id,
        &version,
        &filename,
        &raw_json,
        expected_sha256.as_deref(),
    )?;
    let mut cur = state
        .curriculum
        .write()
        .map_err(|_| "Curriculum lock poisoned".to_string())?;
    *cur = merged.clone();
    Ok(PackUpdateResponse {
        pack: Some(pack),
        installed,
        curriculum: merged,
    })
}

#[tauri::command]
fn remove_content_pack(
    state: State<'_, AppState>,
    id: String,
) -> Result<PackUpdateResponse, String> {
    let (installed, merged) = remove_pack(&state.content_dir, &id)?;
    let mut cur = state
        .curriculum
        .write()
        .map_err(|_| "Curriculum lock poisoned".to_string())?;
    *cur = merged.clone();
    Ok(PackUpdateResponse {
        pack: None,
        installed,
        curriculum: merged,
    })
}

#[tauri::command]
fn get_progress(state: State<'_, AppState>) -> Result<UserProgress, String> {
    let now = now_epoch_secs();
    let mut guard = state
        .progress
        .lock()
        .map_err(|_| "Progress lock poisoned".to_string())?;
    normalize_daily_view(&mut guard, now);
    Ok(guard.clone())
}

#[tauri::command]
fn get_daily_challenge(state: State<'_, AppState>) -> Result<DailyChallengeResponse, String> {
    let now = now_epoch_secs();
    let today = epoch_to_iso_date(now);
    let cur = state
        .curriculum
        .read()
        .map_err(|_| "Curriculum lock poisoned".to_string())?;
    let challenge = generate_daily_challenge(&cur, &today);
    let completed = {
        let guard = state
            .progress
            .lock()
            .map_err(|_| "Progress lock poisoned".to_string())?;
        guard.daily_challenge_date == today
    };
    Ok(DailyChallengeResponse {
        challenge,
        completed,
    })
}

#[tauri::command]
fn submit_review(
    state: State<'_, AppState>,
    id: String,
    quality: u8,
) -> Result<ReviewResponse, String> {
    let now = now_epoch_secs();
    let mut guard = state
        .progress
        .lock()
        .map_err(|_| "Progress lock poisoned".to_string())?;
    let card = apply_review(&mut guard, &id, quality, now);

    let mut conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    db::save_progress(&mut conn, &guard)?;
    db::log_review(&conn, &id, quality.min(5), now)?;

    Ok(ReviewResponse {
        card,
        progress: guard.clone(),
    })
}

#[tauri::command]
fn complete_lesson(
    state: State<'_, AppState>,
    unit_id: u32,
    score: u32,
) -> Result<UserProgress, String> {
    let now = now_epoch_secs();
    let mut guard = state
        .progress
        .lock()
        .map_err(|_| "Progress lock poisoned".to_string())?;
    complete_unit(&mut guard, unit_id, score, now);

    let mut conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    db::save_progress(&mut conn, &guard)?;
    db::record_unit_score(&conn, unit_id, score, now)?;

    Ok(guard.clone())
}

#[tauri::command]
fn complete_daily_challenge(
    state: State<'_, AppState>,
    score: u32,
) -> Result<UserProgress, String> {
    let now = now_epoch_secs();
    let mut guard = state
        .progress
        .lock()
        .map_err(|_| "Progress lock poisoned".to_string())?;
    complete_daily(&mut guard, score, now);

    let mut conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    db::save_progress(&mut conn, &guard)?;

    Ok(guard.clone())
}

#[tauri::command]
fn check_stroke(
    state: State<'_, AppState>,
    hanzi: String,
    stroke_index: usize,
    points: Vec<[f64; 2]>,
) -> Result<StrokeResult, String> {
    let cur = state
        .curriculum
        .read()
        .map_err(|_| "Curriculum lock poisoned".to_string())?;
    let ch = cur
        .stroke_chars
        .iter()
        .find(|c| c.hanzi == hanzi)
        .ok_or_else(|| "Character not found".to_string())?;
    let target = ch
        .strokes
        .get(stroke_index)
        .ok_or_else(|| "Invalid stroke_index".to_string())?;
    Ok(evaluate_stroke(target, &points))
}

#[tauri::command]
fn update_daily_goal(state: State<'_, AppState>, goal_xp: u32) -> Result<UserProgress, String> {
    let clamped = goal_xp.clamp(10, 500);
    let mut guard = state
        .progress
        .lock()
        .map_err(|_| "Progress lock poisoned".to_string())?;
    guard.daily_goal_xp = clamped;

    let mut conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    db::save_progress(&mut conn, &guard)?;

    Ok(guard.clone())
}

#[tauri::command]
fn reset_progress(state: State<'_, AppState>) -> Result<UserProgress, String> {
    let mut guard = state
        .progress
        .lock()
        .map_err(|_| "Progress lock poisoned".to_string())?;
    let mut conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    let cleared = db::reset_all(&mut conn)?;
    *guard = cleared.clone();
    Ok(cleared)
}

#[tauri::command]
fn synthesize_tts(state: State<'_, AppState>, text: String) -> Result<Option<Vec<u8>>, String> {
    state.tts.synthesize_optional(&text)
}

#[tauri::command]
fn get_settings(state: State<'_, AppState>) -> Result<db::UserSettings, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    db::load_settings(&conn)
}

#[tauri::command]
fn update_settings(
    state: State<'_, AppState>,
    settings: db::UserSettings,
) -> Result<db::UserSettings, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    db::save_settings(&conn, &settings)
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
fn record_study_session(
    state: State<'_, AppState>,
    mode: String,
    unit_id: Option<u32>,
    duration_secs: u32,
    items_seen: u32,
    correct_count: u32,
    total_count: u32,
    exercise_breakdown: Option<Vec<db::ExerciseStat>>,
) -> Result<db::AnalyticsSnapshot, String> {
    let now = now_epoch_secs();
    let mut conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    db::record_session(
        &mut conn,
        &mode,
        unit_id,
        duration_secs,
        items_seen,
        correct_count,
        total_count,
        now,
        exercise_breakdown.as_deref(),
    )?;
    db::load_analytics(&conn, now)
}

#[tauri::command]
fn complete_sublesson(
    state: State<'_, AppState>,
    lesson_id: String,
    unit_id: u32,
    score: u32,
) -> Result<UserProgress, String> {
    let now = now_epoch_secs();
    let mut guard = state
        .progress
        .lock()
        .map_err(|_| "Progress lock poisoned".to_string())?;
    srs::award_xp(&mut guard, 15 + score.min(100) / 10, now);
    let mut conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    db::save_progress(&mut conn, &guard)?;
    db::record_lesson_completion(&conn, &lesson_id, unit_id, score, now)?;
    Ok(guard.clone())
}

#[tauri::command]
fn get_analytics(state: State<'_, AppState>) -> Result<db::AnalyticsSnapshot, String> {
    let now = now_epoch_secs();
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    db::load_analytics(&conn, now)
}

#[tauri::command]
fn app_version() -> String {
    updater::app_version().to_string()
}

#[tauri::command]
async fn update_check() -> Result<updater::UpdateCheckResult, String> {
    tauri::async_runtime::spawn_blocking(updater::check_for_update)
        .await
        .map_err(|e| format!("Update check task failed: {}", e))?
}

#[tauri::command]
async fn update_install(app: tauri::AppHandle) -> Result<updater::UpdateInstallResult, String> {
    tauri::async_runtime::spawn_blocking(move || updater::install_update(&app))
        .await
        .map_err(|e| format!("Update install task failed: {}", e))?
}

#[tauri::command]
fn update_restart(app: tauri::AppHandle) -> Result<(), String> {
    updater::restart_app(&app)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("Failed resolving app_data_dir: {}", e))?;
            let content_dir = app_data_dir.join("content");
            let db_path = app_data_dir.join("hanzi_studio.db");

            let conn = db::open_db(&db_path)?;
            let mut progress = db::load_progress(&conn)?;
            normalize_daily_view(&mut progress, now_epoch_secs());

            let curriculum = load_curriculum_with_overrides(&content_dir);

            app.manage(AppState {
                curriculum: RwLock::new(curriculum),
                content_dir,
                db: Mutex::new(conn),
                progress: Mutex::new(progress),
                tts: TtsEngine::new(),
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_curriculum,
            reload_curriculum,
            get_pack_status,
            install_content_pack,
            remove_content_pack,
            get_progress,
            get_daily_challenge,
            submit_review,
            complete_lesson,
            complete_daily_challenge,
            check_stroke,
            update_daily_goal,
            reset_progress,
            synthesize_tts,
            get_settings,
            update_settings,
            record_study_session,
            complete_sublesson,
            get_analytics,
            app_version,
            update_check,
            update_install,
            update_restart,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Hanzi Studio");
}
