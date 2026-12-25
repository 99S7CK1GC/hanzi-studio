import { api } from "./api";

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

/**
 * Speaks Mandarin text:
 * 1) Uses Rust `synthesize_tts` WAV bytes when desktop `espeak-ng` is present.
 * 2) Falls back cleanly to Android/WebView `speechSynthesis` (`zh-CN`).
 */
export async function speakMandarin(text: string): Promise<"wav" | "webspeech" | "unavailable"> {
  const trimmed = text.trim();
  if (!trimmed) return "unavailable";

  stopSpeaking();

  try {
    const wavBytes = await api.synthesizeTts(trimmed);
    if (wavBytes && wavBytes.length > 0) {
      const bytes = new Uint8Array(wavBytes);
      const blob = new Blob([bytes], { type: "audio/wav" });
      activeBlobUrl = URL.createObjectURL(blob);
      activeAudio = new Audio(activeBlobUrl);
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
      utter.rate = 0.86;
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
