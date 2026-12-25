use crate::srs::{CardProgress, UserProgress};
use rusqlite::{params, Connection};
use std::collections::HashMap;
use std::path::Path;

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

pub fn reset_all(conn: &mut Connection) -> Result<UserProgress, String> {
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute_batch(
        "
        DELETE FROM review_logs;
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
}
