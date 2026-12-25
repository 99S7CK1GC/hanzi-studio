use crate::curriculum::{load_curriculum_with_overrides, validate_pack, Curriculum};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;

pub const DEFAULT_MANIFEST_URL: &str =
    "https://raw.githubusercontent.com/99S7CK1GC/hanzi-studio/main/content/manifest.json";
pub const INSTALLED_META_FILE: &str = "installed_packs.json";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct InstalledPack {
    pub id: String,
    pub version: String,
    pub filename: String,
    pub sha256: String,
    pub units: usize,
    pub items: usize,
    pub stroke_chars: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct PackStatusResponse {
    pub manifest_url: String,
    pub installed: Vec<InstalledPack>,
}

#[derive(Debug, Clone, Serialize)]
pub struct PackUpdateResponse {
    pub pack: Option<InstalledPack>,
    pub installed: Vec<InstalledPack>,
    pub curriculum: Curriculum,
}

/// Validates a pack filename to prevent path traversal or clobbering metadata files.
pub fn sanitize_pack_filename(name: &str) -> Result<String, String> {
    let trimmed = name.trim();
    if trimmed.is_empty()
        || trimmed.contains('/')
        || trimmed.contains('\\')
        || trimmed.contains("..")
        || !trimmed.ends_with(".json")
    {
        return Err(format!("Invalid pack filename: {}", name));
    }
    if matches!(
        trimmed.to_ascii_lowercase().as_str(),
        "manifest.json" | "installed_packs.json" | "hsk1.json"
    ) {
        return Err(format!("Reserved pack filename: {}", trimmed));
    }
    if !trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-' || c == '.')
    {
        return Err(format!("Pack filename contains unsafe characters: {}", trimmed));
    }
    Ok(trimmed.to_string())
}

/// Reads installed pack metadata from `content_dir/installed_packs.json`.
pub fn load_installed_packs(content_dir: &Path) -> Vec<InstalledPack> {
    let path = content_dir.join(INSTALLED_META_FILE);
    let Ok(raw) = fs::read_to_string(path) else {
        return Vec::new();
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

fn write_atomic(path: &Path, contents: &[u8]) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed creating content dir: {}", e))?;
    }
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, contents).map_err(|e| format!("Failed writing temp file: {}", e))?;
    fs::rename(&tmp, path).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        format!("Failed committing pack file: {}", e)
    })
}

fn save_installed_packs(content_dir: &Path, packs: &[InstalledPack]) -> Result<(), String> {
    let path = content_dir.join(INSTALLED_META_FILE);
    let json = serde_json::to_vec_pretty(packs)
        .map_err(|e| format!("Failed serializing installed packs: {}", e))?;
    write_atomic(&path, &json)
}

/// Verifies integrity and schema, writes a pack atomically, updates metadata, and reloads curriculum.
pub fn install_pack(
    content_dir: &Path,
    id: &str,
    version: &str,
    filename: &str,
    raw_json: &str,
    expected_sha256: Option<&str>,
) -> Result<(InstalledPack, Vec<InstalledPack>, Curriculum), String> {
    let clean_id = id.trim();
    if clean_id.is_empty() {
        return Err("Pack id must not be empty".into());
    }
    let clean_version = version.trim();
    if clean_version.is_empty() {
        return Err("Pack version must not be empty".into());
    }
    let safe_name = sanitize_pack_filename(filename)?;

    let actual_hash = sha256_hex(raw_json.as_bytes());
    if let Some(expected) = expected_sha256 {
        let norm_expected = expected.trim().to_ascii_lowercase();
        if !norm_expected.is_empty() && actual_hash != norm_expected {
            return Err(format!(
                "SHA-256 mismatch for {}: expected {}, got {}",
                safe_name, norm_expected, actual_hash
            ));
        }
    }

    let parsed: Curriculum =
        serde_json::from_str(raw_json).map_err(|e| format!("Invalid pack JSON: {}", e))?;
    validate_pack(&parsed)?;

    let dest = content_dir.join(&safe_name);
    write_atomic(&dest, raw_json.as_bytes())?;

    let meta = InstalledPack {
        id: clean_id.to_string(),
        version: clean_version.to_string(),
        filename: safe_name,
        sha256: actual_hash,
        units: parsed.units.len(),
        items: parsed.items.len(),
        stroke_chars: parsed.stroke_chars.len(),
    };

    let mut installed = load_installed_packs(content_dir);
    if let Some(slot) = installed.iter_mut().find(|p| p.id == meta.id) {
        if slot.filename != meta.filename {
            let _ = fs::remove_file(content_dir.join(&slot.filename));
        }
        *slot = meta.clone();
    } else {
        installed.push(meta.clone());
    }
    installed.sort_by(|a, b| a.id.cmp(&b.id));
    save_installed_packs(content_dir, &installed)?;

    let merged = load_curriculum_with_overrides(content_dir);
    Ok((meta, installed, merged))
}

/// Removes an installed pack file and metadata entry, then reloads the merged curriculum.
pub fn remove_pack(
    content_dir: &Path,
    id: &str,
) -> Result<(Vec<InstalledPack>, Curriculum), String> {
    let mut installed = load_installed_packs(content_dir);
    let Some(pos) = installed.iter().position(|p| p.id == id) else {
        return Err(format!("Pack not installed: {}", id));
    };
    let removed = installed.remove(pos);
    let file_path = content_dir.join(&removed.filename);
    if file_path.exists() {
        fs::remove_file(&file_path).map_err(|e| format!("Failed removing pack file: {}", e))?;
    }
    save_installed_packs(content_dir, &installed)?;
    let merged = load_curriculum_with_overrides(content_dir);
    Ok((installed, merged))
}

/// Pure-Rust FIPS 180-4 SHA-256 returning lowercase hex (zero external dependencies).
pub fn sha256_hex(data: &[u8]) -> String {
    const K: [u32; 64] = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4,
        0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe,
        0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f,
        0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
        0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc,
        0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
        0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116,
        0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
        0xc67178f2,
    ];

    let mut h: [u32; 8] = [
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab,
        0x5be0cd19,
    ];

    let bit_len = (data.len() as u64).wrapping_mul(8);
    let mut padded = data.to_vec();
    padded.push(0x80);
    while (padded.len() % 64) != 56 {
        padded.push(0x00);
    }
    padded.extend_from_slice(&bit_len.to_be_bytes());

    for chunk in padded.chunks_exact(64) {
        let mut w = [0u32; 64];
        for (i, word) in chunk.chunks_exact(4).enumerate() {
            w[i] = u32::from_be_bytes([word[0], word[1], word[2], word[3]]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16]
                .wrapping_add(s0)
                .wrapping_add(w[i - 7])
                .wrapping_add(s1);
        }

        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut hh] = h;
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ ((!e) & g);
            let temp1 = hh
                .wrapping_add(s1)
                .wrapping_add(ch)
                .wrapping_add(K[i])
                .wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let temp2 = s0.wrapping_add(maj);

            hh = g;
            g = f;
            f = e;
            e = d.wrapping_add(temp1);
            d = c;
            c = b;
            b = a;
            a = temp1.wrapping_add(temp2);
        }

        h[0] = h[0].wrapping_add(a);
        h[1] = h[1].wrapping_add(b);
        h[2] = h[2].wrapping_add(c);
        h[3] = h[3].wrapping_add(d);
        h[4] = h[4].wrapping_add(e);
        h[5] = h[5].wrapping_add(f);
        h[6] = h[6].wrapping_add(g);
        h[7] = h[7].wrapping_add(hh);
    }

    let mut out = String::with_capacity(64);
    for word in h {
        out.push_str(&format!("{:08x}", word));
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_dir(tag: &str) -> std::path::PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("hanzi_studio_{}_{}", tag, nanos));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn sha256_matches_nist_vectors() {
        assert_eq!(
            sha256_hex(b""),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
        assert_eq!(
            sha256_hex(b"abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }

    #[test]
    fn sanitize_rejects_traversal_and_reserved_names() {
        assert!(sanitize_pack_filename("../evil.json").is_err());
        assert!(sanitize_pack_filename("sub/pack.json").is_err());
        assert!(sanitize_pack_filename("manifest.json").is_err());
        assert!(sanitize_pack_filename("installed_packs.json").is_err());
        assert!(sanitize_pack_filename("pack.txt").is_err());
        assert_eq!(
            sanitize_pack_filename("pack_02_u05_u10.json").unwrap(),
            "pack_02_u05_u10.json"
        );
    }

    #[test]
    fn install_verify_upsert_and_remove_pack() {
        let dir = temp_dir("install_remove");
        let pack_json = r#"{
            "units": [{"id": 5, "title": "Unit 5 · Family", "subtitle": "Parents & siblings"}],
            "items": [{
                "id": "u5_baba",
                "unit_id": 5,
                "hanzi": "爸爸",
                "pinyin": "bàba",
                "tones": [4, 5],
                "meaning": "dad",
                "example_zh": "他是我爸爸。",
                "example_py": "Tā shì wǒ bàba.",
                "example_en": "He is my dad."
            }],
            "stroke_chars": []
        }"#;
        let hash = sha256_hex(pack_json.as_bytes());

        // Bad hash fails cleanly.
        assert!(
            install_pack(&dir, "p2", "1.0.0", "pack_02.json", pack_json, Some("0000")).is_err()
        );

        let (meta, installed, merged) =
            install_pack(&dir, "p2", "1.0.0", "pack_02.json", pack_json, Some(&hash)).unwrap();
        assert_eq!(meta.version, "1.0.0");
        assert_eq!(installed.len(), 1);
        assert_eq!(merged.units.len(), 5);
        assert_eq!(merged.items.len(), 25);

        // Upsert update overrides title/meaning.
        let updated_json = pack_json.replace("\"dad\"", "\"father / dad\"");
        let updated_hash = sha256_hex(updated_json.as_bytes());
        let (_, _, merged2) = install_pack(
            &dir,
            "p2",
            "1.0.1",
            "pack_02.json",
            &updated_json,
            Some(&updated_hash),
        )
        .unwrap();
        assert_eq!(
            merged2
                .items
                .iter()
                .find(|i| i.id == "u5_baba")
                .unwrap()
                .meaning,
            "father / dad"
        );

        let (after_rm, merged3) = remove_pack(&dir, "p2").unwrap();
        assert!(after_rm.is_empty());
        assert_eq!(merged3.units.len(), 4);

        let _ = fs::remove_dir_all(&dir);
    }
}
