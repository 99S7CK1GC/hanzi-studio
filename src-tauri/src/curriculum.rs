use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::path::Path;

const EMBEDDED_HSK1: &str = include_str!("../content/hsk1.json");

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Unit {
    pub id: u32,
    pub title: String,
    pub subtitle: String,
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
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StrokeChar {
    pub hanzi: String,
    pub pinyin: String,
    pub meaning: String,
    pub strokes: Vec<Vec<[f64; 2]>>,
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

/// Merges optional user/extension `*.json` packs from `dir` on top of the embedded baseline.
pub fn load_curriculum_with_overrides(dir: &Path) -> Curriculum {
    let mut merged = embedded_curriculum();
    let mut unit_ids: HashSet<u32> = merged.units.iter().map(|u| u.id).collect();
    let mut item_ids: HashSet<String> = merged.items.iter().map(|i| i.id.clone()).collect();
    let mut stroke_hanzi: HashSet<String> = merged
        .stroke_chars
        .iter()
        .map(|s| s.hanzi.clone())
        .collect();

    let Ok(entries) = fs::read_dir(dir) else {
        return merged;
    };

    let mut paths: Vec<_> = entries
        .filter_map(|e| e.ok().map(|ent| ent.path()))
        .filter(|p| p.extension().and_then(|s| s.to_str()) == Some("json"))
        .collect();
    paths.sort();

    for path in paths {
        let Ok(raw) = fs::read_to_string(&path) else {
            continue;
        };
        let Ok(pack) = serde_json::from_str::<Curriculum>(&raw) else {
            continue;
        };
        for u in pack.units {
            if unit_ids.insert(u.id) {
                merged.units.push(u);
            }
        }
        for item in pack.items {
            if item_ids.insert(item.id.clone()) {
                merged.items.push(item);
            }
        }
        for sc in pack.stroke_chars {
            if stroke_hanzi.insert(sc.hanzi.clone()) {
                merged.stroke_chars.push(sc);
            }
        }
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
}
