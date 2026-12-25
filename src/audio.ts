import { api } from "./api";
import { AUDIO_MAP } from "./lib/audioMap";

let activeAudio: HTMLAudioElement | null = null;
let activeBlobUrl: string | null = null;

function cleanupAudio() {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio = null;
  }
  if (activeBlobUrl) {
    URL.revokeObjectURL(activeBlobUrl);
    activeBlobUrl = null;
  }
}

export function stopSpeaking(): void {
  cleanupAudio();
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

function lookupBundledAudio(text: string): string | null {
  if (AUDIO_MAP[text]) return AUDIO_MAP[text];
  const stripped = text.replace(/[。？！，、；：.?!,;:\s]+$/g, "");
  if (stripped && AUDIO_MAP[stripped]) return AUDIO_MAP[stripped];
  return null;
}

/**
 * Speaks Mandarin text with configurable playback speed:
 * 1) Plays bundled native human MP3 recordings (`public/audio/`, CC-BY-SA via hugolpz/audio-cmn).
 * 2) Falls back to Rust `synthesize_tts` WAV bytes when desktop `espeak-ng` is present.
 * 3) Falls back cleanly to Android/WebView `speechSynthesis` (`zh-CN`).
 */
export async function speakMandarin(
  text: string,
  rate = 0.9,
): Promise<"mp3" | "wav" | "webspeech" | "unavailable"> {
  const trimmed = text.trim();
  if (!trimmed) return "unavailable";

  const safeRate = Math.max(0.5, Math.min(1.4, rate));
  stopSpeaking();

  const mp3Url = lookupBundledAudio(trimmed);
  if (mp3Url) {
    try {
      const audio = new Audio(mp3Url);
      audio.playbackRate = safeRate;
      audio.preservesPitch = true;
      activeAudio = audio;
      audio.onended = cleanupAudio;
      audio.onerror = cleanupAudio;
      await audio.play();
      return "mp3";
    } catch {
      cleanupAudio();
      // Fall through to TTS engines
    }
  }

  try {
    const wavBytes = await api.synthesizeTts(trimmed);
    if (wavBytes && wavBytes.length > 0) {
      const bytes = new Uint8Array(wavBytes);
      const blob = new Blob([bytes], { type: "audio/wav" });
      activeBlobUrl = URL.createObjectURL(blob);
      activeAudio = new Audio(activeBlobUrl);
      activeAudio.playbackRate = safeRate;
      activeAudio.onended = cleanupAudio;
      activeAudio.onerror = cleanupAudio;
      await activeAudio.play();
      return "wav";
    }
  } catch {
    // Fall through to Web Speech API
  }

  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    return new Promise((resolve) => {
      const utter = new SpeechSynthesisUtterance(trimmed);
      utter.lang = "zh-CN";
      utter.rate = safeRate;
      const voices = window.speechSynthesis.getVoices();
      const zhVoice = voices.find((v) => v.lang.toLowerCase().startsWith("zh"));
      if (zhVoice) {
        utter.voice = zhVoice;
      }
      utter.onend = () => resolve("webspeech");
      utter.onerror = () => resolve("unavailable");
      window.speechSynthesis.speak(utter);
    });
  }

  return "unavailable";
}
