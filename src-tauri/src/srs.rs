use crate::daily::{days_between, epoch_to_iso_date};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::time::{SystemTime, UNIX_EPOCH};

pub const SECONDS_PER_DAY: u64 = 86_400;

fn default_daily_goal_xp() -> u32 {
    50
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct CardProgress {
    pub id: String,
    pub repetitions: u32,
    pub interval_days: u32,
    pub ease_factor: f64,
    pub next_due_epoch: u64,
    pub total_reviews: u32,
    pub correct_reviews: u32,
}

impl CardProgress {
    pub fn new(id: &str) -> Self {
        Self {
            id: id.to_string(),
            repetitions: 0,
            interval_days: 0,
            ease_factor: 2.5,
            next_due_epoch: 0,
            total_reviews: 0,
            correct_reviews: 0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct UserProgress {
    #[serde(default)]
    pub xp: u32,
    #[serde(default)]
    pub completed_units: Vec<u32>,
    #[serde(default)]
    pub cards: HashMap<String, CardProgress>,
    #[serde(default = "default_daily_goal_xp")]
    pub daily_goal_xp: u32,
    #[serde(default)]
    pub today_date: String,
    #[serde(default)]
    pub today_xp: u32,
    #[serde(default)]
    pub streak_days: u32,
    #[serde(default)]
    pub last_active_date: String,
    #[serde(default)]
    pub daily_challenge_date: String,
}

impl Default for UserProgress {
    fn default() -> Self {
        Self {
            xp: 0,
            completed_units: Vec::new(),
            cards: HashMap::new(),
            daily_goal_xp: default_daily_goal_xp(),
            today_date: String::new(),
            today_xp: 0,
            streak_days: 0,
            last_active_date: String::new(),
            daily_challenge_date: String::new(),
        }
    }
}

/// Ensures `today_xp` resets to 0 when viewing on a new day without mutating streak.
pub fn normalize_daily_view(progress: &mut UserProgress, now_epoch: u64) {
    let today = epoch_to_iso_date(now_epoch);
    if progress.today_date != today {
        progress.today_date = today;
        progress.today_xp = 0;
    }
    if progress.daily_goal_xp == 0 {
        progress.daily_goal_xp = default_daily_goal_xp();
    }
}

/// Awards XP, rolls over `today_xp`, and updates `streak_days`.
pub fn award_xp(progress: &mut UserProgress, amount: u32, now_epoch: u64) {
    let today = epoch_to_iso_date(now_epoch);
    normalize_daily_view(progress, now_epoch);

    progress.xp = progress.xp.saturating_add(amount);
    progress.today_xp = progress.today_xp.saturating_add(amount);

    if amount > 0 && progress.last_active_date != today {
        if progress.last_active_date.is_empty() {
            progress.streak_days = 1;
        } else if let Some(diff) = days_between(&progress.last_active_date, &today) {
            if diff == 1 {
                progress.streak_days = progress.streak_days.saturating_add(1);
            } else if diff > 1 {
                progress.streak_days = 1;
            }
        } else {
            progress.streak_days = 1;
        }
        progress.last_active_date = today;
    }
}

pub fn now_epoch_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

/// Applies one SM-2 spaced-repetition review (`quality` clamped to `0..=5`).
pub fn apply_review(progress: &mut UserProgress, id: &str, quality: u8, now_epoch: u64) -> CardProgress {
    let clamped = quality.min(5);
    let q = clamped as f64;
    let card = progress
        .cards
        .entry(id.to_string())
        .or_insert_with(|| CardProgress::new(id));

    card.total_reviews += 1;

    let mut earned = 0;
    if clamped < 3 {
        card.repetitions = 0;
        card.interval_days = 1;
    } else {
        card.correct_reviews += 1;
        card.repetitions += 1;
        card.interval_days = match card.repetitions {
            1 => 1,
            2 => 6,
            _ => ((card.interval_days as f64) * card.ease_factor).round().max(1.0) as u32,
        };
        earned = 5 + (clamped as u32);
    }

    let delta = 0.1 - (5.0 - q) * (0.08 + (5.0 - q) * 0.02);
    card.ease_factor = (card.ease_factor + delta).max(1.3);
    card.next_due_epoch = now_epoch.saturating_add((card.interval_days as u64) * SECONDS_PER_DAY);

    let out = card.clone();
    if earned > 0 {
        award_xp(progress, earned, now_epoch);
    }
    out
}

pub fn complete_unit(progress: &mut UserProgress, unit_id: u32, score_pct: u32, now_epoch: u64) {
    let mut earned = score_pct.min(100) / 5;
    if !progress.completed_units.contains(&unit_id) {
        progress.completed_units.push(unit_id);
        progress.completed_units.sort_unstable();
        earned += 30;
    }
    award_xp(progress, earned, now_epoch);
}

pub fn complete_daily(progress: &mut UserProgress, score_pct: u32, now_epoch: u64) {
    let today = epoch_to_iso_date(now_epoch);
    let mut earned = score_pct.min(100) / 5;
    if progress.daily_challenge_date != today {
        progress.daily_challenge_date = today;
        earned += 30;
    }
    award_xp(progress, earned, now_epoch);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sm2_progression_and_reset() {
        let mut p = UserProgress::default();
        let t0 = 1_700_000_000;

        let c1 = apply_review(&mut p, "u1_nihao", 4, t0);
        assert_eq!(c1.repetitions, 1);
        assert_eq!(c1.interval_days, 1);
        assert_eq!(c1.next_due_epoch, t0 + SECONDS_PER_DAY);

        let c2 = apply_review(&mut p, "u1_nihao", 5, t0 + SECONDS_PER_DAY);
        assert_eq!(c2.repetitions, 2);
        assert_eq!(c2.interval_days, 6);

        let c3 = apply_review(&mut p, "u1_nihao", 5, t0 + 7 * SECONDS_PER_DAY);
        assert_eq!(c3.repetitions, 3);
        assert!(c3.interval_days >= 14);

        let c4 = apply_review(&mut p, "u1_nihao", 1, t0 + 25 * SECONDS_PER_DAY);
        assert_eq!(c4.repetitions, 0);
        assert_eq!(c4.interval_days, 1);
        assert!(c4.ease_factor >= 1.3);
        assert_eq!(c4.total_reviews, 4);
        assert_eq!(c4.correct_reviews, 3);
    }

    #[test]
    fn streak_increments_and_resets() {
        let mut p = UserProgress::default();
        let day1 = 1_700_000_000;
        award_xp(&mut p, 15, day1);
        assert_eq!(p.streak_days, 1);
        assert_eq!(p.today_xp, 15);

        award_xp(&mut p, 10, day1 + 3600);
        assert_eq!(p.streak_days, 1);
        assert_eq!(p.today_xp, 25);

        award_xp(&mut p, 20, day1 + SECONDS_PER_DAY);
        assert_eq!(p.streak_days, 2);
        assert_eq!(p.today_xp, 20);

        award_xp(&mut p, 10, day1 + 3 * SECONDS_PER_DAY);
        assert_eq!(p.streak_days, 1);
        assert_eq!(p.today_xp, 10);
    }
}
