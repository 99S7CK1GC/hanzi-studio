import type { ReactNode } from "react";

interface ToneTextProps {
  text: string;
  tones: number[];
  enabled?: boolean;
  className?: string;
}

/** Splits space-delimited pinyin syllables and optionally colors them by tone number. */
export function TonePinyin({
  text,
  tones,
  enabled = true,
  className = "",
}: ToneTextProps): ReactNode {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return null;

  return (
    <span className={`tone-pinyin ${className}`}>
      {tokens.map((tok, i) => {
        const tone = tones[i] ?? tones[tones.length - 1] ?? 5;
        return (
          <span key={`${tok}-${i}`} className={enabled ? `tone-${tone}` : undefined}>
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
  enabled?: boolean;
  className?: string;
}

export function ToneHanzi({
  hanzi,
  tones,
  enabled = true,
  className = "",
}: ToneHanziProps): ReactNode {
  const chars = Array.from(hanzi);
  return (
    <span className={`tone-hanzi ${className}`}>
      {chars.map((ch, i) => {
        const tone = tones[i] ?? tones[tones.length - 1] ?? 5;
        return (
          <span key={`${ch}-${i}`} className={enabled ? `tone-${tone}` : undefined}>
            {ch}
          </span>
        );
      })}
    </span>
  );
}
