export interface Unit {
  id: number;
  title: string;
  subtitle: string;
}

export interface VocabItem {
  id: string;
  unit_id: number;
  hanzi: string;
  pinyin: string;
  tones: number[];
  meaning: string;
  example_zh: string;
  example_py: string;
  example_en: string;
}

export interface StrokeChar {
  hanzi: string;
  pinyin: string;
  meaning: string;
  strokes: [number, number][][];
}

export interface Curriculum {
  units: Unit[];
  items: VocabItem[];
  stroke_chars: StrokeChar[];
}

export interface CardProgress {
  id: string;
  repetitions: number;
  interval_days: number;
  ease_factor: number;
  next_due_epoch: number;
  total_reviews: number;
  correct_reviews: number;
}

export interface UserProgress {
  xp: number;
  completed_units: number[];
  cards: Record<string, CardProgress>;
  daily_goal_xp: number;
  today_date: string;
  today_xp: number;
  streak_days: number;
  last_active_date: string;
  daily_challenge_date: string;
}

export interface DailyChallenge {
  date: string;
  title: string;
  items: VocabItem[];
  stroke_char: StrokeChar | null;
  bonus_xp: number;
}

export interface DailyChallengeResponse {
  challenge: DailyChallenge;
  completed: boolean;
}

export interface ReviewResponse {
  card: CardProgress;
  progress: UserProgress;
}

export interface StrokeResult {
  accepted: boolean;
  score: number;
  feedback: string;
}

export interface InstalledPack {
  id: string;
  version: string;
  filename: string;
  sha256: string;
  units: number;
  items: number;
  stroke_chars: number;
}

export interface PackStatusResponse {
  manifest_url: string;
  installed: InstalledPack[];
}

export interface PackUpdateResponse {
  pack: InstalledPack | null;
  installed: InstalledPack[];
  curriculum: Curriculum;
}

export interface ManifestPackEntry {
  id: string;
  title?: string;
  version: string;
  file: string;
  url: string;
  sha256?: string;
  units?: number;
  items?: number;
  stroke_chars?: number;
}

export interface PackManifest {
  schema_version: number;
  updated_at?: string;
  packs: ManifestPackEntry[];
}

export type AppTab = "learn" | "review" | "write" | "progress";
