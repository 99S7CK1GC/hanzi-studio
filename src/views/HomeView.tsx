import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Flame,
  Headphones,
  Layers,
  PenTool,
  Play,
  Sparkles,
  Trophy,
} from "lucide-react";
import { speakMandarin } from "../audio";
import { ToneHanzi, TonePinyin } from "../components/ToneText";
import { AudioButton, Badge, ProgressBar, ProgressRing } from "../components/ui";
import { getUnitImage, getUnitMotif } from "../lib/artwork";
import type {
  ActiveLessonRequest,
  AnalyticsSnapshot,
  AppTab,
  Curriculum,
  DailyChallengeResponse,
  LessonDef,
  UserProgress,
  UserSettings,
} from "../types";

interface HomeViewProps {
  curriculum: Curriculum;
  progress: UserProgress;
  settings: UserSettings;
  analytics: AnalyticsSnapshot;
  daily: DailyChallengeResponse | null;
  dueCount: number;
  onNavigate: (tab: AppTab, unitId?: number) => void;
  onStartLesson: (req: ActiveLessonRequest) => void;
}

const DAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

const cleanTitle = (t: string) => t.replace(/^Unit\s+\d+\s*[·:\-–]\s*/i, "");

function shortDayLabel(iso: string): string {
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3) return iso.slice(-2);
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return DAY_LABELS[d.getDay()] ?? "?";
}

function greetingForHour(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

export function HomeView({
  curriculum,
  progress,
  settings,
  analytics,
  daily,
  dueCount,
  onNavigate,
  onStartLesson,
}: HomeViewProps) {
  const completedUnitSet = new Set(progress.completed_units);
  const completedLessonSet = new Set(analytics.completed_lessons.map((l) => l.lesson_id));

  const nextUnit =
    curriculum.units.find((u) => !completedUnitSet.has(u.id)) ?? curriculum.units[0];
  const nextUnitItems = nextUnit
    ? curriculum.items.filter((v) => v.unit_id === nextUnit.id)
    : [];
  const nextUnitLessons: LessonDef[] = nextUnit?.lesson_plan?.length
    ? nextUnit.lesson_plan
    : nextUnit
      ? [
          {
            id: `u${nextUnit.id}-vocab`,
            kind: "vocab",
            title: "Core Vocabulary",
            subtitle: `${nextUnitItems.length} new words`,
            est_minutes: 5,
          },
        ]
      : [];
  const nextSublesson =
    nextUnitLessons.find((l) => !completedLessonSet.has(l.id)) ?? nextUnitLessons[0];
  const unitDoneCount = nextUnitLessons.filter((l) => completedLessonSet.has(l.id)).length;
  const unitStrokeChar =
    curriculum.stroke_chars.find((c) => nextUnitItems.some((v) => v.hanzi.includes(c.hanzi))) ??
    curriculum.stroke_chars[0] ??
    null;

  const cards = Object.values(progress.cards);
  const masteredCount = cards.filter((c) => c.repetitions >= 2).length;
  const learningCount = cards.filter((c) => c.repetitions < 2 && c.total_reviews > 0).length;
  const newCount = Math.max(0, curriculum.items.length - masteredCount - learningCount);
  const totalItems = Math.max(1, curriculum.items.length);

  const weeklyMax = Math.max(1, ...analytics.weekly.map((d) => Math.max(d.reviews, d.minutes)));

  // Rotate featured word deterministically by date
  const daySeed = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const wotd =
    curriculum.items[Number(daySeed) % Math.max(1, curriculum.items.length)] ??
    curriculum.items[0];

  const handleContinue = () => {
    if (!nextUnit) return;
    if (nextUnit.lesson_plan?.length && nextSublesson) {
      onStartLesson({
        mode: "sublesson",
        unit: nextUnit,
        lessonDef: nextSublesson,
        items: nextUnitItems,
        strokeChar: unitStrokeChar,
        title: `Unit ${nextUnit.id} · ${nextSublesson.title}`,
        subtitle: cleanTitle(nextUnit.title),
      });
    } else {
      onStartLesson({
        mode: "unit",
        unit: nextUnit,
        items: nextUnitItems,
        strokeChar: unitStrokeChar,
        title: `Unit ${nextUnit.id} · ${cleanTitle(nextUnit.title)}`,
        subtitle: nextUnit.subtitle,
      });
    }
  };

  const handleStartDaily = () => {
    if (!daily) return;
    onStartLesson({
      mode: "daily",
      items: daily.challenge.items,
      strokeChar: daily.challenge.stroke_char,
      title: daily.challenge.title,
      subtitle: `Bonus +${daily.challenge.bonus_xp} XP`,
    });
  };

  const displayName = settings.display_name?.trim() || "Learner";

  return (
    <div>
      <header className="hs-page-head">
        <div>
          <div className="hs-eyebrow">
            {nextUnit?.level ?? "HSK 1"} Foundation · {curriculum.units.length} Units
          </div>
          <h1 className="hs-page-title">
            {greetingForHour()}, {displayName}
          </h1>
          <p className="hs-page-sub">
            {dueCount > 0
              ? `You have ${dueCount} word${dueCount === 1 ? "" : "s"} due for review and your next lesson is ready.`
              : "Pick up right where you left off with a structured Mandarin session."}
          </p>
        </div>

        <div className="home-kpis-inline">
          <span className="hs-pill hs-pill--accent">
            <Flame size={15} /> {progress.streak_days} day streak
          </span>
          <span className="hs-pill">
            <Trophy size={15} /> {progress.xp} XP
          </span>
          <span className="hs-pill">
            <ProgressRing
              value={progress.today_xp}
              max={progress.daily_goal_xp}
              size={22}
              stroke={3}
            />
            {progress.today_xp}/{progress.daily_goal_xp} today
          </span>
        </div>
      </header>

      <div className="home-grid">
        <div className="home-main">
          {nextUnit && (
            <section className="home-hero home-hero--illustrated">
              <div className="home-hero-content">
                <div className="home-hero-top">
                  <Badge tone={completedUnitSet.has(nextUnit.id) ? "ok" : "accent"}>
                    {completedUnitSet.has(nextUnit.id)
                      ? `Unit ${nextUnit.id} Complete · Review`
                      : `Next Up · Unit ${nextUnit.id}`}
                  </Badge>
                  <span className="muted" style={{ fontSize: 13, fontWeight: 600 }}>
                    ~{nextSublesson?.est_minutes ?? nextUnit.est_minutes ?? 8} min
                  </span>
                </div>

                <div>
                  <h2 className="home-hero-title">
                    {cleanTitle(nextUnit.title)}
                    {nextSublesson ? ` — ${nextSublesson.title}` : ""}
                  </h2>
                  <p className="home-hero-desc">
                    {nextUnit.subtitle}
                    {nextUnit.outcome ? ` · ${nextUnit.outcome}` : ""}
                  </p>
                </div>

                <div className="home-hero-progress">
                  <div className="home-hero-progress-meta">
                    <span>
                      Unit progress: {unitDoneCount} / {nextUnitLessons.length} lessons
                    </span>
                    <span>{nextUnitItems.length} words</span>
                  </div>
                  <ProgressBar
                    value={unitDoneCount}
                    max={Math.max(1, nextUnitLessons.length)}
                    tone="accent"
                    size="md"
                    label="Current unit progress"
                  />
                </div>

                <div className="home-hero-actions">
                  <button
                    type="button"
                    className="hs-btn hs-btn--primary hs-btn--lg"
                    onClick={handleContinue}
                  >
                    <Play size={16} fill="currentColor" />
                    Continue Learning
                  </button>
                  <button
                    type="button"
                    className="hs-btn hs-btn--secondary hs-btn--lg"
                    onClick={() => onNavigate("path", nextUnit.id)}
                  >
                    Open Unit Plan
                  </button>
                </div>
              </div>
              <div className="home-hero-art" aria-hidden="true">
                {getUnitImage(nextUnit.id) ? (
                  <img
                    src={getUnitImage(nextUnit.id)!}
                    alt=""
                    loading="eager"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                ) : (
                  <div
                    className={`unit-motif-plate unit-motif-plate--${getUnitMotif(nextUnit.id).tone} unit-motif-plate--banner`}
                  >
                    <span className="zh unit-motif-zh">{getUnitMotif(nextUnit.id).hanzi}</span>
                  </div>
                )}
              </div>
            </section>
          )}

          <section>
            <div className="hs-card-head" style={{ marginBottom: 12 }}>
              <h2>Daily Practice</h2>
              <span className="muted" style={{ fontSize: 13 }}>
                Focus on what matters most today
              </span>
            </div>

            <div className="home-activities">
              <button
                type="button"
                className="activity-card activity-card--featured"
                onClick={() => onNavigate("review")}
              >
                <div className="activity-card-left">
                  <span className="activity-icon activity-icon--accent">
                    <Layers size={19} />
                  </span>
                  <div>
                    <h3>
                      Spaced-Repetition Review{" "}
                      {dueCount > 0 && <Badge tone="accent">{dueCount} due</Badge>}
                    </h3>
                    <p>
                      {dueCount > 0
                        ? "Keep intervals sharp with SM-2 flashcards before new words pile up."
                        : "All due cards caught up! Browse the Word Bank anytime."}
                    </p>
                  </div>
                </div>
                <span className="hs-btn hs-btn--primary hs-btn--sm">
                  {dueCount > 0 ? "Review Now" : "Open Bank"} <ArrowRight size={14} />
                </span>
              </button>

              {daily && (
                <button
                  type="button"
                  className="activity-card"
                  onClick={handleStartDaily}
                >
                  <div className="activity-card-left">
                    <span className="activity-icon activity-icon--warn">
                      {daily.completed ? <CheckCircle2 size={19} /> : <Sparkles size={19} />}
                    </span>
                    <div>
                      <h3>Daily 5-Word Challenge</h3>
                      <p>
                        {daily.completed
                          ? "Completed today · Replay anytime"
                          : `Mix of quiz, tone & writing · +${daily.challenge.bonus_xp} XP`}
                      </p>
                    </div>
                  </div>
                </button>
              )}

              <button
                type="button"
                className="activity-card"
                onClick={() => onNavigate("listen")}
              >
                <div className="activity-card-left">
                  <span className="activity-icon activity-icon--info">
                    <Headphones size={19} />
                  </span>
                  <div>
                    <h3>Tone &amp; Listening Lab</h3>
                    <p>Pitch contours, ear training, and self-playback shadowing.</p>
                  </div>
                </div>
              </button>

              <button
                type="button"
                className="activity-card"
                onClick={() => onNavigate("write")}
              >
                <div className="activity-card-left">
                  <span className="activity-icon activity-icon--ok">
                    <PenTool size={19} />
                  </span>
                  <div>
                    <h3>Calligraphy Studio</h3>
                    <p>{curriculum.stroke_chars.length} guided characters on a Tianzige grid.</p>
                  </div>
                </div>
              </button>

              <button
                type="button"
                className="activity-card"
                onClick={() => onNavigate("stories")}
              >
                <div className="activity-card-left">
                  <span className="activity-icon activity-icon--accent">
                    <BookOpen size={19} />
                  </span>
                  <div>
                    <h3>Graded Stories</h3>
                    <p>2 open-source chapter books with tap-to-define words &amp; audio.</p>
                  </div>
                </div>
              </button>
            </div>
          </section>

          <section className="hs-card">
            <div className="hs-card-head">
              <h3>
                <BookOpen size={17} /> Learning Path Preview
              </h3>
              <button
                type="button"
                className="text-btn"
                onClick={() => onNavigate("path")}
              >
                Full path <ArrowRight size={13} style={{ verticalAlign: "middle" }} />
              </button>
            </div>
            <div className="path-strip">
              {curriculum.units.slice(0, 6).map((u) => {
                const done = completedUnitSet.has(u.id);
                const isCurrent = !done && nextUnit?.id === u.id;
                const imgSrc = getUnitImage(u.id);
                const motif = getUnitMotif(u.id);
                return (
                  <button
                    key={u.id}
                    type="button"
                    className={`path-strip-item path-strip-item--art ${
                      done ? "path-strip-item--done" : isCurrent ? "path-strip-item--current" : ""
                    }`}
                    onClick={() => onNavigate("path", u.id)}
                  >
                    <div className="path-strip-art" aria-hidden="true">
                      {imgSrc ? (
                        <img
                          src={imgSrc}
                          alt=""
                          loading="lazy"
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                          }}
                        />
                      ) : (
                        <div className={`unit-motif-plate unit-motif-plate--${motif.tone}`}>
                          <span className="zh unit-motif-zh">{motif.hanzi}</span>
                        </div>
                      )}
                    </div>
                    <div className="path-strip-body">
                      <span className="path-strip-num">
                        <span>Unit {u.id}</span>
                        {done && <CheckCircle2 size={14} className="ok-text" />}
                        {isCurrent && <Badge tone="accent">Now</Badge>}
                      </span>
                      <span className="path-strip-title">{cleanTitle(u.title)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        <aside className="home-side">
          {wotd && (
            <section className="hs-card">
              <div className="hs-card-head">
                <h3>
                  <Calendar size={16} /> Word of the Day
                </h3>
                <AudioButton
                  compact
                  label={`Listen to ${wotd.hanzi}`}
                  onClick={() => void speakMandarin(wotd.hanzi, settings.audio_rate)}
                />
              </div>
              {wotd.part_of_speech && <Badge>{wotd.part_of_speech}</Badge>}
              <div className="wotd-hanzi">
                <ToneHanzi
                  hanzi={wotd.hanzi}
                  tones={wotd.tones}
                  enabled={settings.show_tone_colors}
                />
              </div>
              <div className="wotd-py">
                <TonePinyin
                  text={wotd.pinyin}
                  tones={wotd.tones}
                  enabled={settings.show_tone_colors}
                />
              </div>
              <div className="wotd-meaning">{wotd.meaning}</div>
              <div className="wotd-example">
                <span className="zh" style={{ fontSize: 15, fontWeight: 600 }}>
                  {wotd.example_zh}
                </span>
                {settings.show_pinyin_hints && (
                  <span className="muted" style={{ fontSize: 12.5 }}>
                    {wotd.example_py}
                  </span>
                )}
                <span style={{ color: "var(--ink-2)" }}>{wotd.example_en}</span>
              </div>
            </section>
          )}

          <section className="hs-card">
            <div className="hs-card-head">
              <h3>7-Day Activity</h3>
              <button
                type="button"
                className="text-btn"
                onClick={() => onNavigate("progress")}
              >
                Details
              </button>
            </div>
            <div className="mini-bars">
              {analytics.weekly.map((day) => {
                const metric = Math.max(day.reviews, day.minutes);
                const h = metric > 0 ? Math.max(10, Math.round((metric / weeklyMax) * 100)) : 0;
                return (
                  <div
                    key={day.date}
                    className="mini-bar-col"
                    title={`${day.date}: ${day.reviews} reviews, ${day.minutes} min`}
                  >
                    <span className="mini-bar-val" style={day.reviews === 0 ? { color: "var(--muted)" } : undefined}>
                      {day.reviews}
                    </span>
                    <div className="mini-bar-track">
                      <div className="mini-bar-fill" style={{ height: `${h}%` }} />
                    </div>
                    <span className="mini-bar-label">{shortDayLabel(day.date)}</span>
                  </div>
                );
              })}
            </div>
            <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>
              {analytics.total_sessions === 0
                ? "Complete a lesson or review to log your first real session."
                : `${analytics.total_sessions} session${
                    analytics.total_sessions === 1 ? "" : "s"
                  } logged · ${Math.max(1, Math.round(analytics.total_study_secs / 60))} min total`}
            </p>
          </section>

          <section className="hs-card">
            <div className="hs-card-head">
              <h3>Vocabulary Mastery</h3>
              <span className="muted" style={{ fontSize: 12.5, fontWeight: 600 }}>
                {curriculum.items.length} words
              </span>
            </div>
            <div className="mastery-bar" aria-label="Vocabulary mastery distribution">
              <div
                className="mastery-seg--mastered"
                style={{ width: `${(masteredCount / totalItems) * 100}%` }}
              />
              <div
                className="mastery-seg--learning"
                style={{ width: `${(learningCount / totalItems) * 100}%` }}
              />
              <div
                className="mastery-seg--new"
                style={{ width: `${(newCount / totalItems) * 100}%` }}
              />
            </div>
            <div className="mastery-legend">
              <span>
                <span className="mastery-dot" style={{ background: "var(--ok)" }} />
                {masteredCount} Mastered
              </span>
              <span>
                <span className="mastery-dot" style={{ background: "var(--warn)" }} />
                {learningCount} Learning
              </span>
              <span>
                <span className="mastery-dot" style={{ background: "var(--border-strong)" }} />
                {newCount} New
              </span>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
