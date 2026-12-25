use crate::daily::epoch_to_iso_date;
use crate::srs::{CardProgress, UserProgress, SECONDS_PER_DAY};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct UserSettings {
    pub display_name: String,
    pub audio_rate: f64,
    pub show_tone_colors: bool,
    pub show_pinyin_hints: bool,
    pub theme: String,
}

impl Default for UserSettings {
    fn default() -> Self {
        Self {
            display_name: "Learner".to_string(),
            audio_rate: 0.9,
            show_tone_colors: true,
            show_pinyin_hints: true,
            theme: "light".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ExerciseStat {
    pub kind: String,
    pub attempts: u32,
    pub correct: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct DayActivity {
    pub date: String,
    pub reviews: u32,
    pub minutes: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct UnitScore {
    pub unit_id: u32,
    pub best_score: u32,
    pub completed_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct LessonCompletion {
    pub lesson_id: String,
    pub unit_id: u32,
    pub best_score: u32,
    pub completed_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct AnalyticsSnapshot {
    pub total_study_secs: u64,
    pub total_sessions: u32,
    pub total_reviews: u32,
    pub correct_reviews: u32,
    pub accuracy_pct: u32,
    pub weekly: Vec<DayActivity>,
    pub unit_scores: Vec<UnitScore>,
    pub exercise_stats: Vec<ExerciseStat>,
    pub completed_lessons: Vec<LessonCompletion>,
}

pub fn open_db(path: &Path) -> Result<Connection, String> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("Failed creating db dir: {}", e))?;
    }
    let conn = Connection::open(path).map_err(|e| format!("Failed opening SQLite db: {}", e))?;
    init_schema(&conn)?;
    Ok(conn)
}

pub fn init_schema(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(
        "
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS profile (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            xp INTEGER NOT NULL DEFAULT 0,
            daily_goal_xp INTEGER NOT NULL DEFAULT 50,
            today_date TEXT NOT NULL DEFAULT '',
            today_xp INTEGER NOT NULL DEFAULT 0,
            streak_days INTEGER NOT NULL DEFAULT 0,
            last_active_date TEXT NOT NULL DEFAULT '',
            daily_challenge_date TEXT NOT NULL DEFAULT ''
        );

        INSERT OR IGNORE INTO profile (id) VALUES (1);

        CREATE TABLE IF NOT EXISTS completed_units (
            unit_id INTEGER PRIMARY KEY,
            completed_at INTEGER NOT NULL DEFAULT 0,
            best_score INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS cards (
            id TEXT PRIMARY KEY,
            repetitions INTEGER NOT NULL,
            interval_days INTEGER NOT NULL,
            ease_factor REAL NOT NULL,
            next_due_epoch INTEGER NOT NULL,
            total_reviews INTEGER NOT NULL,
            correct_reviews INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS review_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            card_id TEXT NOT NULL,
            quality INTEGER NOT NULL,
            reviewed_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS user_settings (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            display_name TEXT NOT NULL DEFAULT 'Learner',
            audio_rate REAL NOT NULL DEFAULT 0.9,
            show_tone_colors INTEGER NOT NULL DEFAULT 1,
            show_pinyin_hints INTEGER NOT NULL DEFAULT 1,
            theme TEXT NOT NULL DEFAULT 'light'
        );

        INSERT OR IGNORE INTO user_settings (id) VALUES (1);

        CREATE TABLE IF NOT EXISTS study_sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            mode TEXT NOT NULL,
            unit_id INTEGER,
            duration_secs INTEGER NOT NULL,
            items_seen INTEGER NOT NULL,
            correct_count INTEGER NOT NULL,
            total_count INTEGER NOT NULL,
            finished_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS completed_lessons (
            lesson_id TEXT PRIMARY KEY,
            unit_id INTEGER NOT NULL,
            best_score INTEGER NOT NULL DEFAULT 0,
            completed_at INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS exercise_stats (
            kind TEXT PRIMARY KEY,
            attempts INTEGER NOT NULL DEFAULT 0,
            correct INTEGER NOT NULL DEFAULT 0
        );
        ",
    )
    .map_err(|e| format!("Schema initialization failed: {}", e))
}

pub fn load_progress(conn: &Connection) -> Result<UserProgress, String> {
    let mut progress = conn
        .query_row(
            "SELECT xp, daily_goal_xp, today_date, today_xp, streak_days, last_active_date, daily_challenge_date
             FROM profile WHERE id = 1",
            [],
            |row| {
                Ok(UserProgress {
                    xp: row.get::<_, i64>(0)? as u32,
                    daily_goal_xp: row.get::<_, i64>(1)? as u32,
                    today_date: row.get(2)?,
                    today_xp: row.get::<_, i64>(3)? as u32,
                    streak_days: row.get::<_, i64>(4)? as u32,
                    last_active_date: row.get(5)?,
                    daily_challenge_date: row.get(6)?,
                    completed_units: Vec::new(),
                    cards: HashMap::new(),
                })
            },
        )
        .map_err(|e| format!("Failed reading profile: {}", e))?;

    {
        let mut stmt = conn
            .prepare("SELECT unit_id FROM completed_units ORDER BY unit_id ASC")
            .map_err(|e| e.to_string())?;
        let units = stmt
            .query_map([], |row| row.get::<_, i64>(0).map(|v| v as u32))
            .map_err(|e| e.to_string())?;
        for u in units {
            progress.completed_units.push(u.map_err(|e| e.to_string())?);
        }
    }

    {
        let mut stmt = conn
            .prepare(
                "SELECT id, repetitions, interval_days, ease_factor, next_due_epoch, total_reviews, correct_reviews
                 FROM cards",
            )
            .map_err(|e| e.to_string())?;
        let cards = stmt
            .query_map([], |row| {
                Ok(CardProgress {
                    id: row.get(0)?,
                    repetitions: row.get::<_, i64>(1)? as u32,
                    interval_days: row.get::<_, i64>(2)? as u32,
                    ease_factor: row.get(3)?,
                    next_due_epoch: row.get::<_, i64>(4)? as u64,
                    total_reviews: row.get::<_, i64>(5)? as u32,
                    correct_reviews: row.get::<_, i64>(6)? as u32,
                })
            })
            .map_err(|e| e.to_string())?;
        for c in cards {
            let card = c.map_err(|e| e.to_string())?;
            progress.cards.insert(card.id.clone(), card);
        }
    }

    Ok(progress)
}

pub fn save_progress(conn: &mut Connection, progress: &UserProgress) -> Result<(), String> {
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute(
        "UPDATE profile
         SET xp = ?1, daily_goal_xp = ?2, today_date = ?3, today_xp = ?4,
             streak_days = ?5, last_active_date = ?6, daily_challenge_date = ?7
         WHERE id = 1",
        params![
            progress.xp as i64,
            progress.daily_goal_xp as i64,
            progress.today_date,
            progress.today_xp as i64,
            progress.streak_days as i64,
            progress.last_active_date,
            progress.daily_challenge_date,
        ],
    )
    .map_err(|e| e.to_string())?;

    for &unit_id in &progress.completed_units {
        tx.execute(
            "INSERT OR IGNORE INTO completed_units (unit_id) VALUES (?1)",
            params![unit_id as i64],
        )
        .map_err(|e| e.to_string())?;
    }

    for card in progress.cards.values() {
        tx.execute(
            "INSERT INTO cards (id, repetitions, interval_days, ease_factor, next_due_epoch, total_reviews, correct_reviews)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
             ON CONFLICT(id) DO UPDATE SET
               repetitions = excluded.repetitions,
               interval_days = excluded.interval_days,
               ease_factor = excluded.ease_factor,
               next_due_epoch = excluded.next_due_epoch,
               total_reviews = excluded.total_reviews,
               correct_reviews = excluded.correct_reviews",
            params![
                card.id,
                card.repetitions as i64,
                card.interval_days as i64,
                card.ease_factor,
                card.next_due_epoch as i64,
                card.total_reviews as i64,
                card.correct_reviews as i64,
            ],
        )
        .map_err(|e| e.to_string())?;
    }

    tx.commit().map_err(|e| e.to_string())
}

pub fn log_review(
    conn: &Connection,
    card_id: &str,
    quality: u8,
    reviewed_at: u64,
) -> Result<(), String> {
    conn.execute(
        "INSERT INTO review_logs (card_id, quality, reviewed_at) VALUES (?1, ?2, ?3)",
        params![card_id, quality as i64, reviewed_at as i64],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn record_unit_score(
    conn: &Connection,
    unit_id: u32,
    score_pct: u32,
    completed_at: u64,
) -> Result<(), String> {
    conn.execute(
        "INSERT INTO completed_units (unit_id, completed_at, best_score)
         VALUES (?1, ?2, ?3)
         ON CONFLICT(unit_id) DO UPDATE SET
           completed_at = excluded.completed_at,
           best_score = MAX(completed_units.best_score, excluded.best_score)",
        params![unit_id as i64, completed_at as i64, score_pct.min(100) as i64],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn load_settings(conn: &Connection) -> Result<UserSettings, String> {
    conn.query_row(
        "SELECT display_name, audio_rate, show_tone_colors, show_pinyin_hints, theme
         FROM user_settings WHERE id = 1",
        [],
        |row| {
            Ok(UserSettings {
                display_name: row.get(0)?,
                audio_rate: row.get(1)?,
                show_tone_colors: row.get::<_, i64>(2)? != 0,
                show_pinyin_hints: row.get::<_, i64>(3)? != 0,
                theme: row.get(4)?,
            })
        },
    )
    .map_err(|e| format!("Failed reading user_settings: {}", e))
}

pub fn save_settings(conn: &Connection, s: &UserSettings) -> Result<UserSettings, String> {
    let name = s.display_name.trim();
    let safe_name = if name.is_empty() { "Learner" } else { name };
    let safe_rate = s.audio_rate.clamp(0.5, 1.3);
    let safe_theme = if s.theme == "dark" { "dark" } else { "light" };
    conn.execute(
        "UPDATE user_settings
         SET display_name = ?1, audio_rate = ?2, show_tone_colors = ?3, show_pinyin_hints = ?4, theme = ?5
         WHERE id = 1",
        params![
            safe_name,
            safe_rate,
            if s.show_tone_colors { 1 } else { 0 },
            if s.show_pinyin_hints { 1 } else { 0 },
            safe_theme,
        ],
    )
    .map_err(|e| format!("Failed saving user_settings: {}", e))?;
    load_settings(conn)
}

#[allow(clippy::too_many_arguments)]
pub fn record_session(
    conn: &mut Connection,
    mode: &str,
    unit_id: Option<u32>,
    duration_secs: u32,
    items_seen: u32,
    correct_count: u32,
    total_count: u32,
    finished_at: u64,
    breakdown: Option<&[ExerciseStat]>,
) -> Result<(), String> {
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute(
        "INSERT INTO study_sessions (mode, unit_id, duration_secs, items_seen, correct_count, total_count, finished_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![
            mode,
            unit_id.map(|u| u as i64),
            duration_secs.min(14_400) as i64,
            items_seen as i64,
            correct_count as i64,
            total_count as i64,
            finished_at as i64,
        ],
    )
    .map_err(|e| e.to_string())?;

    if let Some(items) = breakdown {
        for stat in items {
            if stat.kind.trim().is_empty() || stat.attempts == 0 {
                continue;
            }
            tx.execute(
                "INSERT INTO exercise_stats (kind, attempts, correct)
                 VALUES (?1, ?2, ?3)
                 ON CONFLICT(kind) DO UPDATE SET
                   attempts = exercise_stats.attempts + excluded.attempts,
                   correct = exercise_stats.correct + excluded.correct",
                params![stat.kind, stat.attempts as i64, stat.correct.min(stat.attempts) as i64],
            )
            .map_err(|e| e.to_string())?;
        }
    }
    tx.commit().map_err(|e| e.to_string())
}

pub fn record_lesson_completion(
    conn: &Connection,
    lesson_id: &str,
    unit_id: u32,
    score_pct: u32,
    completed_at: u64,
) -> Result<(), String> {
    conn.execute(
        "INSERT INTO completed_lessons (lesson_id, unit_id, best_score, completed_at)
         VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(lesson_id) DO UPDATE SET
           completed_at = excluded.completed_at,
           best_score = MAX(completed_lessons.best_score, excluded.best_score)",
        params![lesson_id, unit_id as i64, score_pct.min(100) as i64, completed_at as i64],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn load_analytics(conn: &Connection, now_epoch: u64) -> Result<AnalyticsSnapshot, String> {
    let (total_study_secs, total_sessions): (i64, i64) = conn
        .query_row(
            "SELECT COALESCE(SUM(duration_secs), 0), COUNT(*) FROM study_sessions",
            [],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .map_err(|e| e.to_string())?;

    let (total_reviews, correct_reviews): (i64, i64) = conn
        .query_row(
            "SELECT COUNT(*), COALESCE(SUM(CASE WHEN quality >= 3 THEN 1 ELSE 0 END), 0) FROM review_logs",
            [],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .map_err(|e| e.to_string())?;

    let mut day_reviews: HashMap<String, u32> = HashMap::new();
    let mut day_secs: HashMap<String, u64> = HashMap::new();
    let cutoff = now_epoch.saturating_sub(7 * SECONDS_PER_DAY);

    {
        let mut stmt = conn
            .prepare("SELECT reviewed_at FROM review_logs WHERE reviewed_at >= ?1")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![cutoff as i64], |r| r.get::<_, i64>(0))
            .map_err(|e| e.to_string())?;
        for ts in rows {
            let epoch = ts.map_err(|e| e.to_string())?.max(0) as u64;
            let day = epoch_to_iso_date(epoch);
            *day_reviews.entry(day).or_insert(0) += 1;
        }
    }

    {
        let mut stmt = conn
            .prepare("SELECT finished_at, duration_secs FROM study_sessions WHERE finished_at >= ?1")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![cutoff as i64], |r| {
                Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?))
            })
            .map_err(|e| e.to_string())?;
        for row in rows {
            let (ts, dur) = row.map_err(|e| e.to_string())?;
            let day = epoch_to_iso_date(ts.max(0) as u64);
            *day_secs.entry(day).or_insert(0) += dur.max(0) as u64;
        }
    }

    let mut weekly = Vec::with_capacity(7);
    for back in (0..7).rev() {
        let day_epoch = now_epoch.saturating_sub(back * SECONDS_PER_DAY);
        let date = epoch_to_iso_date(day_epoch);
        let reviews = *day_reviews.get(&date).unwrap_or(&0);
        let secs = *day_secs.get(&date).unwrap_or(&0);
        let minutes = ((secs + 30) / 60) as u32;
        weekly.push(DayActivity {
            date,
            reviews,
            minutes,
        });
    }

    let mut unit_scores = Vec::new();
    {
        let mut stmt = conn
            .prepare("SELECT unit_id, best_score, completed_at FROM completed_units ORDER BY unit_id ASC")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(UnitScore {
                    unit_id: r.get::<_, i64>(0)? as u32,
                    best_score: r.get::<_, i64>(1)? as u32,
                    completed_at: r.get::<_, i64>(2)?.max(0) as u64,
                })
            })
            .map_err(|e| e.to_string())?;
        for row in rows {
            unit_scores.push(row.map_err(|e| e.to_string())?);
        }
    }

    let mut exercise_stats = Vec::new();
    {
        let mut stmt = conn
            .prepare("SELECT kind, attempts, correct FROM exercise_stats ORDER BY attempts DESC")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(ExerciseStat {
                    kind: r.get(0)?,
                    attempts: r.get::<_, i64>(1)? as u32,
                    correct: r.get::<_, i64>(2)? as u32,
                })
            })
            .map_err(|e| e.to_string())?;
        for row in rows {
            exercise_stats.push(row.map_err(|e| e.to_string())?);
        }
    }

    let mut completed_lessons = Vec::new();
    {
        let mut stmt = conn
            .prepare("SELECT lesson_id, unit_id, best_score, completed_at FROM completed_lessons ORDER BY unit_id ASC, lesson_id ASC")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(LessonCompletion {
                    lesson_id: r.get(0)?,
                    unit_id: r.get::<_, i64>(1)? as u32,
                    best_score: r.get::<_, i64>(2)? as u32,
                    completed_at: r.get::<_, i64>(3)?.max(0) as u64,
                })
            })
            .map_err(|e| e.to_string())?;
        for row in rows {
            completed_lessons.push(row.map_err(|e| e.to_string())?);
        }
    }

    let accuracy_pct = if total_reviews > 0 {
        ((correct_reviews as f64 / total_reviews as f64) * 100.0).round() as u32
    } else {
        0
    };

    Ok(AnalyticsSnapshot {
        total_study_secs: total_study_secs.max(0) as u64,
        total_sessions: total_sessions.max(0) as u32,
        total_reviews: total_reviews.max(0) as u32,
        correct_reviews: correct_reviews.max(0) as u32,
        accuracy_pct,
        weekly,
        unit_scores,
        exercise_stats,
        completed_lessons,
    })
}

pub fn reset_all(conn: &mut Connection) -> Result<UserProgress, String> {
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute_batch(
        "
        DELETE FROM review_logs;
        DELETE FROM study_sessions;
        DELETE FROM exercise_stats;
        DELETE FROM completed_lessons;
        DELETE FROM cards;
        DELETE FROM completed_units;
        UPDATE profile
        SET xp = 0, daily_goal_xp = 50, today_date = '', today_xp = 0,
            streak_days = 0, last_active_date = '', daily_challenge_date = ''
        WHERE id = 1;
        ",
    )
    .map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())?;
    load_progress(conn)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::srs::{apply_review, complete_unit};

    #[test]
    fn sqlite_roundtrip_and_review_log() {
        let mut conn = Connection::open_in_memory().unwrap();
        init_schema(&conn).unwrap();

        let mut p = load_progress(&conn).unwrap();
        apply_review(&mut p, "u1_wo", 5, 1_700_000_000);
        complete_unit(&mut p, 1, 95, 1_700_000_000);
        save_progress(&mut conn, &p).unwrap();
        log_review(&conn, "u1_wo", 5, 1_700_000_000).unwrap();
        record_unit_score(&conn, 1, 95, 1_700_000_000).unwrap();

        let loaded = load_progress(&conn).unwrap();
        assert_eq!(loaded, p);

        let log_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM review_logs", [], |r| r.get(0))
            .unwrap();
        assert_eq!(log_count, 1);
    }

    #[test]
    fn sqlite_reset_clears_state() {
        let mut conn = Connection::open_in_memory().unwrap();
        init_schema(&conn).unwrap();

        let mut p = load_progress(&conn).unwrap();
        apply_review(&mut p, "u1_nihao", 4, 1_700_000_000);
        save_progress(&mut conn, &p).unwrap();

        let cleared = reset_all(&mut conn).unwrap();
        assert_eq!(cleared, UserProgress::default());
    }

    #[test]
    fn settings_and_analytics_roundtrip() {
        let mut conn = Connection::open_in_memory().unwrap();
        init_schema(&conn).unwrap();

        let defaults = load_settings(&conn).unwrap();
        assert_eq!(defaults.display_name, "Learner");
        assert_eq!(defaults.theme, "light");

        let updated = save_settings(
            &conn,
            &UserSettings {
                display_name: "Ayoub".into(),
                audio_rate: 0.75,
                show_tone_colors: true,
                show_pinyin_hints: false,
                theme: "dark".into(),
            },
        )
        .unwrap();
        assert_eq!(updated.display_name, "Ayoub");
        assert!(!updated.show_pinyin_hints);
        assert_eq!(updated.theme, "dark");

        let now = 1_700_000_000;
        log_review(&conn, "u1_wo", 5, now).unwrap();
        log_review(&conn, "u1_ni", 2, now).unwrap();
        let breakdown = vec![ExerciseStat {
            kind: "build-sentence".into(),
            attempts: 4,
            correct: 3,
        }];
        record_session(&mut conn, "lesson", Some(1), 180, 6, 5, 6, now, Some(&breakdown)).unwrap();
        record_lesson_completion(&conn, "u1_vocab", 1, 90, now).unwrap();
        record_unit_score(&conn, 1, 88, now).unwrap();

        let snap = load_analytics(&conn, now).unwrap();
        assert_eq!(snap.total_study_secs, 180);
        assert_eq!(snap.total_sessions, 1);
        assert_eq!(snap.total_reviews, 2);
        assert_eq!(snap.correct_reviews, 1);
        assert_eq!(snap.accuracy_pct, 50);
        assert_eq!(snap.weekly.len(), 7);
        assert_eq!(snap.weekly.last().unwrap().reviews, 2);
        assert_eq!(snap.weekly.last().unwrap().minutes, 3);
        assert_eq!(snap.exercise_stats[0].kind, "build-sentence");
        assert_eq!(snap.completed_lessons[0].lesson_id, "u1_vocab");
    }
}
