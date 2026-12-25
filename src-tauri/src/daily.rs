use crate::curriculum::{Curriculum, StrokeChar, VocabItem};
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct DailyChallenge {
    pub date: String,
    pub title: String,
    pub items: Vec<VocabItem>,
    pub stroke_char: Option<StrokeChar>,
    pub bonus_xp: u32,
}

/// Converts Unix epoch seconds (UTC) to `YYYY-MM-DD` using Howard Hinnant's civil-from-days algorithm.
pub fn epoch_to_iso_date(epoch_secs: u64) -> String {
    let z = (epoch_secs / 86_400) as i64 + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = mp + if mp < 10 { 3 } else { -9 };
    let year = y + if m <= 2 { 1 } else { 0 };
    format!("{:04}-{:02}-{:02}", year, m, d)
}

fn iso_date_to_days(iso: &str) -> Option<i64> {
    let mut parts = iso.split('-');
    let y: i64 = parts.next()?.parse().ok()?;
    let m: i64 = parts.next()?.parse().ok()?;
    let d: i64 = parts.next()?.parse().ok()?;
    if parts.next().is_some() {
        return None;
    }
    let y = y - if m <= 2 { 1 } else { 0 };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let doy = (153 * (m + if m > 2 { -3 } else { 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    Some(era * 146_097 + doe - 719_468)
}

/// Returns signed day difference `b - a` in days.
pub fn days_between(a_iso: &str, b_iso: &str) -> Option<i64> {
    Some(iso_date_to_days(b_iso)? - iso_date_to_days(a_iso)?)
}

/// Deterministically generates today's 5-item + 1-stroke daily challenge from `date`.
pub fn generate_daily_challenge(curriculum: &Curriculum, date: &str) -> DailyChallenge {
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for b in date.as_bytes() {
        hash ^= *b as u64;
        hash = hash.wrapping_mul(0x0100_0000_01b3);
    }

    let n_items = curriculum.items.len();
    let mut picked_indices = Vec::new();
    let mut items = Vec::new();
    if n_items > 0 {
        let target = n_items.min(5);
        let mut step = 0u64;
        while items.len() < target && step < (n_items as u64 * 4) {
            let idx = ((hash.wrapping_add(step.wrapping_mul(7))) as usize) % n_items;
            if !picked_indices.contains(&idx) {
                picked_indices.push(idx);
                items.push(curriculum.items[idx].clone());
            }
            step += 1;
        }
    }

    let stroke_char = if curriculum.stroke_chars.is_empty() {
        None
    } else {
        let s_idx = (hash as usize) % curriculum.stroke_chars.len();
        Some(curriculum.stroke_chars[s_idx].clone())
    };

    DailyChallenge {
        date: date.to_string(),
        title: format!("Daily Mix · {}", date),
        items,
        stroke_char,
        bonus_xp: 30,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::curriculum::embedded_curriculum;

    #[test]
    fn epoch_date_conversion_and_diff() {
        assert_eq!(epoch_to_iso_date(0), "1970-01-01");
        assert_eq!(epoch_to_iso_date(1_700_000_000), "2023-11-14");
        assert_eq!(days_between("2026-12-09", "2026-12-10"), Some(1));
        assert_eq!(days_between("2026-12-10", "2026-12-10"), Some(0));
    }

    #[test]
    fn daily_challenge_is_deterministic_per_date() {
        let cur = embedded_curriculum();
        let a = generate_daily_challenge(&cur, "2026-12-18");
        let b = generate_daily_challenge(&cur, "2026-12-18");
        assert_eq!(a.items.len(), 5);
        assert_eq!(a.items[0].id, b.items[0].id);
        assert!(a.stroke_char.is_some());
    }
}
