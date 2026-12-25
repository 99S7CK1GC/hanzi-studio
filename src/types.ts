export interface GrammarExample {
  zh: string;
  py: string;
  en: string;
}

export interface GrammarPoint {
  id: string;
  title: string;
  pattern: string;
  explanation: string;
  examples: GrammarExample[];
  common_mistake?: string;
}

export interface DialogueLine {
  speaker: string;
  role?: string;
  zh: string;
  py: string;
  en: string;
}

export interface Dialogue {
  title: string;
  context?: string;
  lines: DialogueLine[];
  question?: string;
  choices?: string[];
  answer_idx?: number;
}

export interface LessonDef {
  id: string;
  kind: "vocab" | "grammar" | "dialogue" | "quiz" | string;
  title: string;
  subtitle?: string;
  est_minutes?: number;
}

export interface Unit {
  id: number;
  title: string;
  subtitle: string;
  level?: string;
  est_minutes?: number;
  objectives?: string[];
  outcome?: string;
  grammar?: GrammarPoint[];
  dialogue?: Dialogue | null;
  lesson_plan?: LessonDef[];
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
  part_of_speech?: string;
  note?: string;
}

export interface StrokeChar {
  hanzi: string;
  pinyin: string;
  meaning: string;
  strokes: [number, number][][];
  radical?: string;
  radical_meaning?: string;
  tip?: string;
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

export interface UserSettings {
  display_name: string;
  audio_rate: number;
  show_tone_colors: boolean;
  show_pinyin_hints: boolean;
  theme: "light" | "dark" | string;
}

export interface ExerciseStat {
  kind: string;
  attempts: number;
  correct: number;
}

export interface DayActivity {
  date: string;
  reviews: number;
  minutes: number;
}

export interface UnitScore {
  unit_id: number;
  best_score: number;
  completed_at: number;
}

export interface LessonCompletion {
  lesson_id: string;
  unit_id: number;
  best_score: number;
  completed_at: number;
}

export interface AnalyticsSnapshot {
  total_study_secs: number;
  total_sessions: number;
  total_reviews: number;
  correct_reviews: number;
  accuracy_pct: number;
  weekly: DayActivity[];
  unit_scores: UnitScore[];
  exercise_stats: ExerciseStat[];
  completed_lessons: LessonCompletion[];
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

export type AppTab =
  | "home"
  | "path"
  | "stories"
  | "review"
  | "listen"
  | "write"
  | "progress"
  | "settings";

export interface ActiveLessonRequest {
  mode: "unit" | "sublesson" | "daily";
  unit?: Unit;
  lessonDef?: LessonDef;
  items: VocabItem[];
  strokeChar?: StrokeChar | null;
  title: string;
  subtitle?: string;
}
