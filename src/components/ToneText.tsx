import type { ReactNode } from "react";

const TONE_CLASS: Record<number, string> = {
  1: "tone-1",
  2: "tone-2",
  3: "tone-3",
  4: "tone-4",
  5: "tone-5",
};

interface ToneTextProps {
  text: string;
  tones: number[];
  className?: string;
}

/** Splits space-delimited pinyin syllables or characters and colors them by tone number. */
export function TonePinyin({ text, tones, className = "" }: ToneTextProps): ReactNode {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return null;

  return (
    <span className={`tone-pinyin ${className}`}>
      {tokens.map((tok, i) => {
        const tone = tones[i] ?? tones[tones.length - 1] ?? 5;
        return (
          <span key={`${tok}-${i}`} className={TONE_CLASS[tone] ?? "tone-5"}>
            {tok}
            {i < tokens.length - 1 ? " " : ""}
          </span>
        );
      })}
    </span>
  );
}

interface ToneHanziProps {
  hanzi: string;
  tones: number[];
  className?: string;
}

export function ToneHanzi({ hanzi, tones, className = "" }: ToneHanziProps): ReactNode {
  const chars = Array.from(hanzi);
  return (
    <span className={`tone-hanzi ${className}`}>
      {chars.map((ch, i) => {
        const tone = tones[i] ?? tones[tones.length - 1] ?? 5;
        return (
          <span key={`${ch}-${i}`} className={TONE_CLASS[tone] ?? "tone-5"}>
            {ch}
          </span>
        );
      })}
    </span>
  );
}
