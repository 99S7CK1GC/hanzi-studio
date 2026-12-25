import type { ReactNode } from "react";
import { Volume2 } from "lucide-react";

interface BadgeProps {
  children: ReactNode;
  tone?: "neutral" | "accent" | "ok" | "warn" | "info";
  className?: string;
}

export function Badge({ children, tone = "neutral", className = "" }: BadgeProps) {
  return <span className={`hs-badge hs-badge--${tone} ${className}`}>{children}</span>;
}

interface ProgressBarProps {
  value: number;
  max?: number;
  tone?: "accent" | "ok" | "warn" | "info";
  size?: "sm" | "md";
  label?: string;
}

export function ProgressBar({
  value,
  max = 100,
  tone = "accent",
  size = "sm",
  label,
}: ProgressBarProps) {
  const pct = max <= 0 ? 0 : Math.max(0, Math.min(100, Math.round((value / max) * 100)));
  return (
    <div
      className={`hs-progress hs-progress--${size}`}
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div className={`hs-progress-fill hs-progress-fill--${tone}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

interface ProgressRingProps {
  value: number;
  max: number;
  size?: number;
  stroke?: number;
  label?: string;
}

export function ProgressRing({ value, max, size = 34, stroke = 3.5, label }: ProgressRingProps) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = max <= 0 ? 0 : Math.max(0, Math.min(1, value / max));
  const offset = c * (1 - pct);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="hs-ring"
      aria-label={label}
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--border)"
        strokeWidth={stroke}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={pct >= 1 ? "var(--ok)" : "var(--accent)"}
        strokeWidth={stroke}
        strokeDasharray={c}
        strokeDashoffset={offset}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
  );
}

interface AudioButtonProps {
  onClick: () => void;
  label?: string;
  compact?: boolean;
  speedLabel?: string;
  active?: boolean;
}

export function AudioButton({
  onClick,
  label = "Listen",
  compact = false,
  speedLabel,
  active = false,
}: AudioButtonProps) {
  return (
    <button
      type="button"
      className={`hs-audio-btn ${compact ? "hs-audio-btn--compact" : ""} ${
        active ? "hs-audio-btn--active" : ""
      }`}
      onClick={onClick}
      aria-label={label}
    >
      <Volume2 size={compact ? 16 : 17} />
      {!compact && <span>{label}</span>}
      {!compact && speedLabel && <span className="hs-audio-speed">{speedLabel}</span>}
    </button>
  );
}

interface ToneContourProps {
  tone: 1 | 2 | 3 | 4 | 5;
  size?: number;
  colored?: boolean;
}

/** Crisp SVG pitch-contour diagram for Mandarin tones 1–5. */
export function ToneContour({ tone, size = 38, colored = true }: ToneContourProps) {
  const color = colored ? `var(--tone-${tone})` : "currentColor";
  const pathMap: Record<number, string> = {
    1: "M 6 12 L 42 12",
    2: "M 6 30 Q 24 22 42 10",
    3: "M 6 24 Q 20 38 42 14",
    4: "M 6 10 L 42 32",
  };
  return (
    <svg
      width={size}
      height={Math.round(size * 0.78)}
      viewBox="0 0 48 40"
      aria-hidden="true"
      className="hs-tone-contour"
    >
      <line x1="4" y1="10" x2="44" y2="10" stroke="var(--border)" strokeDasharray="3 3" strokeWidth="1" />
      <line x1="4" y1="32" x2="44" y2="32" stroke="var(--border)" strokeDasharray="3 3" strokeWidth="1" />
      {tone === 5 ? (
        <circle cx="24" cy="22" r="4" fill={color} />
      ) : (
        <path d={pathMap[tone]} fill="none" stroke={color} strokeWidth="3.2" strokeLinecap="round" />
      )}
    </svg>
  );
}

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, body, action }: EmptyStateProps) {
  return (
    <div className="hs-card hs-empty">
      <div className="hs-empty-icon">{icon}</div>
      <h3>{title}</h3>
      <p className="muted">{body}</p>
      {action}
    </div>
  );
}
