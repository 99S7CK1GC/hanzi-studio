use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::Path;

const EMBEDDED_HSK1: &str = include_str!("../content/hsk1.json");

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct GrammarExample {
    pub zh: String,
    pub py: String,
    pub en: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct GrammarPoint {
    pub id: String,
    pub title: String,
    pub pattern: String,
    pub explanation: String,
    #[serde(default)]
    pub examples: Vec<GrammarExample>,
    #[serde(default)]
    pub common_mistake: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct DialogueLine {
    pub speaker: String,
    #[serde(default)]
    pub role: String,
    pub zh: String,
    pub py: String,
    pub en: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct Dialogue {
    pub title: String,
    #[serde(default)]
    pub context: String,
    #[serde(default)]
    pub lines: Vec<DialogueLine>,
    #[serde(default)]
    pub question: String,
    #[serde(default)]
    pub choices: Vec<String>,
    #[serde(default)]
    pub answer_idx: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct LessonDef {
    pub id: String,
    pub kind: String,
    pub title: String,
    #[serde(default)]
    pub subtitle: String,
    #[serde(default)]
    pub est_minutes: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Unit {
    pub id: u32,
    pub title: String,
    pub subtitle: String,
    #[serde(default)]
    pub level: String,
    #[serde(default)]
    pub est_minutes: u32,
    #[serde(default)]
    pub objectives: Vec<String>,
    #[serde(default)]
    pub outcome: String,
    #[serde(default)]
    pub grammar: Vec<GrammarPoint>,
    #[serde(default)]
    pub dialogue: Option<Dialogue>,
    #[serde(default)]
    pub lesson_plan: Vec<LessonDef>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VocabItem {
    pub id: String,
    pub unit_id: u32,
    pub hanzi: String,
    pub pinyin: String,
    pub tones: Vec<u8>,
    pub meaning: String,
    pub example_zh: String,
    pub example_py: String,
    pub example_en: String,
    #[serde(default)]
    pub part_of_speech: String,
    #[serde(default)]
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StrokeChar {
    pub hanzi: String,
    pub pinyin: String,
    pub meaning: String,
    pub strokes: Vec<Vec<[f64; 2]>>,
    #[serde(default)]
    pub radical: String,
    #[serde(default)]
    pub radical_meaning: String,
    #[serde(default)]
    pub tip: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct Curriculum {
    pub units: Vec<Unit>,
    pub items: Vec<VocabItem>,
    pub stroke_chars: Vec<StrokeChar>,
}

/// Parses the clean-room HSK1 baseline bundled directly inside the binary (Android-safe).
pub fn embedded_curriculum() -> Curriculum {
    serde_json::from_str(EMBEDDED_HSK1).expect("embedded hsk1.json must be valid Curriculum JSON")
}

/// Validates a downloaded or local curriculum pack before installing it.
pub fn validate_pack(pack: &Curriculum) -> Result<(), String> {
    if pack.units.is_empty() && pack.items.is_empty() && pack.stroke_chars.is_empty() {
        return Err("Pack is empty".into());
    }

    let mut seen_units = HashSet::new();
    for u in &pack.units {
        if u.title.trim().is_empty() {
            return Err(format!("Unit {} has an empty title", u.id));
        }
        if !seen_units.insert(u.id) {
            return Err(format!("Duplicate unit id {} in pack", u.id));
        }
    }

    let mut seen_items = HashSet::new();
    for item in &pack.items {
        if item.id.trim().is_empty() || item.hanzi.trim().is_empty() {
            return Err("Vocab item is missing id or hanzi".into());
        }
        if !seen_items.insert(item.id.as_str()) {
            return Err(format!("Duplicate item id '{}' in pack", item.id));
        }
        if item.tones.iter().any(|&t| !(1..=5).contains(&t)) {
            return Err(format!(
                "Item '{}' contains invalid tone outside 1..=5",
                item.id
            ));
        }
    }

    let mut seen_chars = HashSet::new();
    for sc in &pack.stroke_chars {
        if sc.hanzi.trim().is_empty() || sc.strokes.is_empty() {
            return Err(format!("Stroke char '{}' has no strokes", sc.hanzi));
        }
        if !seen_chars.insert(sc.hanzi.as_str()) {
            return Err(format!("Duplicate stroke char '{}' in pack", sc.hanzi));
        }
        for stroke in &sc.strokes {
            if stroke.len() < 2 {
                return Err(format!(
                    "Stroke char '{}' contains a stroke with <2 points",
                    sc.hanzi
                ));
            }
            for &[x, y] in stroke {
                if !(-50.0..=1050.0).contains(&x) || !(-50.0..=1050.0).contains(&y) {
                    return Err(format!(
                        "Stroke char '{}' has out-of-range coordinate ({}, {})",
                        sc.hanzi, x, y
                    ));
                }
            }
        }
    }

    Ok(())
}

/// Upserts `pack` into `merged`, replacing matching unit/item/stroke_char entries by ID.
pub fn merge_pack(merged: &mut Curriculum, pack: Curriculum) {
    let mut unit_index: HashMap<u32, usize> = merged
        .units
        .iter()
        .enumerate()
        .map(|(i, u)| (u.id, i))
        .collect();
    for u in pack.units {
        if let Some(&idx) = unit_index.get(&u.id) {
            merged.units[idx] = u;
        } else {
            unit_index.insert(u.id, merged.units.len());
            merged.units.push(u);
        }
    }

    let mut item_index: HashMap<String, usize> = merged
        .items
        .iter()
        .enumerate()
        .map(|(i, it)| (it.id.clone(), i))
        .collect();
    for item in pack.items {
        if let Some(&idx) = item_index.get(&item.id) {
            merged.items[idx] = item;
        } else {
            item_index.insert(item.id.clone(), merged.items.len());
            merged.items.push(item);
        }
    }

    let mut stroke_index: HashMap<String, usize> = merged
        .stroke_chars
        .iter()
        .enumerate()
        .map(|(i, s)| (s.hanzi.clone(), i))
        .collect();
    for sc in pack.stroke_chars {
        if let Some(&idx) = stroke_index.get(&sc.hanzi) {
            merged.stroke_chars[idx] = sc;
        } else {
            stroke_index.insert(sc.hanzi.clone(), merged.stroke_chars.len());
            merged.stroke_chars.push(sc);
        }
    }
}

/// Merges optional user/extension `*.json` packs from `dir` on top of the embedded baseline.
/// Later files (sorted by filename) upsert matching unit/item/stroke IDs so fixes apply cleanly.
pub fn load_curriculum_with_overrides(dir: &Path) -> Curriculum {
    let mut merged = embedded_curriculum();

    let Ok(entries) = fs::read_dir(dir) else {
        return merged;
    };

    let mut paths: Vec<_> = entries
        .filter_map(|e| e.ok().map(|ent| ent.path()))
        .filter(|p| {
            let is_json = p.extension().and_then(|s| s.to_str()) == Some("json");
            let name = p
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("")
                .to_ascii_lowercase();
            is_json && name != "manifest.json" && name != "installed_packs.json"
        })
        .collect();
    paths.sort();

    for path in paths {
        let Ok(raw) = fs::read_to_string(&path) else {
            continue;
        };
        let Ok(pack) = serde_json::from_str::<Curriculum>(&raw) else {
            continue;
        };
        merge_pack(&mut merged, pack);
    }

    merged.units.sort_by_key(|u| u.id);
    merged
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn embedded_hsk1_contains_4_units_24_items_12_stroke_chars() {
        let cur = embedded_curriculum();
        assert_eq!(cur.units.len(), 4);
        assert_eq!(cur.items.len(), 24);
        assert_eq!(cur.stroke_chars.len(), 12);
    }

    #[test]
    fn merge_pack_upserts_existing_ids() {
        let mut cur = embedded_curriculum();
        let patch = Curriculum {
            units: vec![Unit {
                id: 1,
                title: "Unit 1 · Updated".into(),
                subtitle: "Updated subtitle".into(),
                level: "HSK 1".into(),
                est_minutes: 10,
                objectives: vec![],
                outcome: String::new(),
                grammar: vec![],
                dialogue: None,
                lesson_plan: vec![],
            }],
            items: vec![VocabItem {
                id: "u1_nihao".into(),
                unit_id: 1,
                hanzi: "你好".into(),
                pinyin: "nǐ hǎo".into(),
                tones: vec![3, 3],
                meaning: "hello (updated)".into(),
                example_zh: "你好！".into(),
                example_py: "Nǐ hǎo!".into(),
                example_en: "Hello!".into(),
                part_of_speech: "greeting".into(),
                note: String::new(),
            }],
            stroke_chars: vec![],
        };
        validate_pack(&patch).unwrap();
        merge_pack(&mut cur, patch);
        assert_eq!(cur.units.len(), 4);
        assert_eq!(cur.items.len(), 24);
        assert_eq!(
            cur.units.iter().find(|u| u.id == 1).unwrap().title,
            "Unit 1 · Updated"
        );
        assert_eq!(
            cur.items.iter().find(|i| i.id == "u1_nihao").unwrap().meaning,
            "hello (updated)"
        );
    }
}
