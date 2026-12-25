use std::collections::HashMap;
use std::sync::Mutex;

const MAX_TTS_CHARS: usize = 64;

fn is_allowed_tts_char(c: char) -> bool {
    let cp = c as u32;
    let is_cjk = (0x4E00..=0x9FFF).contains(&cp)
        || (0x3400..=0x4DBF).contains(&cp)
        || (0x3000..=0x303F).contains(&cp)
        || (0xFF00..=0xFFEF).contains(&cp);
    is_cjk || c.is_ascii_alphanumeric() || matches!(c, ' ' | ',' | '.' | '!' | '?' | '\'' | '-')
}

/// Sanitizes TTS input: keeps CJK, ASCII alphanumeric, spaces, and basic punctuation; rejects empty or > 64 chars.
pub fn sanitize_tts_text(raw: &str) -> Result<String, String> {
    let cleaned: String = raw
        .trim()
        .chars()
        .filter(|&c| is_allowed_tts_char(c))
        .collect();
    let trimmed = cleaned.trim().to_string();
    if trimmed.is_empty() {
        return Err("TTS text is empty after sanitization".into());
    }
    if trimmed.chars().count() > MAX_TTS_CHARS {
        return Err(format!("TTS text exceeds {} characters", MAX_TTS_CHARS));
    }
    Ok(trimmed)
}

pub struct TtsEngine {
    cache: Mutex<HashMap<String, Vec<u8>>>,
}

impl TtsEngine {
    pub fn new() -> Self {
        Self {
            cache: Mutex::new(HashMap::new()),
        }
    }

    /// Synthesizes Mandarin WAV audio on desktop Linux when `espeak-ng` is installed.
    /// Returns `Ok(None)` on Android or when `espeak-ng` is absent so the frontend uses Web Speech / Web Audio fallback.
    pub fn synthesize_optional(&self, raw: &str) -> Result<Option<Vec<u8>>, String> {
        let clean = sanitize_tts_text(raw)?;

        #[cfg(target_os = "android")]
        {
            let _ = clean;
            return Ok(None);
        }

        #[cfg(not(target_os = "android"))]
        {
            if let Ok(guard) = self.cache.lock() {
                if let Some(wav) = guard.get(&clean) {
                    return Ok(Some(wav.clone()));
                }
            }

            let output = match std::process::Command::new("espeak-ng")
                .args(["-v", "cmn", "-s", "130", "--stdout", "--", &clean])
                .output()
            {
                Ok(out) => out,
                Err(_) => return Ok(None),
            };

            if !output.status.success() || !output.stdout.starts_with(b"RIFF") {
                return Ok(None);
            }

            if let Ok(mut guard) = self.cache.lock() {
                guard.insert(clean, output.stdout.clone());
            }

            Ok(Some(output.stdout))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitize_keeps_mandarin_and_strips_shell_chars() {
        let s = sanitize_tts_text(" 你好; rm -rf / ").unwrap();
        assert_eq!(s, "你好 rm -rf");
    }

    #[test]
    fn sanitize_rejects_empty_and_overlong() {
        assert!(sanitize_tts_text("   ;;;   ").is_err());
        let long = "你".repeat(65);
        assert!(sanitize_tts_text(&long).is_err());
    }
}
