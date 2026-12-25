import { Award, BarChart3, CheckCircle2, Clock, Flame, Target } from "lucide-react";
import { Badge, ProgressBar } from "../components/ui";
import { exerciseKindLabel } from "../lib/lessonBuilder";
import type { AnalyticsSnapshot, Curriculum, UserProgress } from "../types";

interface ProgressViewProps {
  curriculum: Curriculum;
  progress: UserProgress;
  analytics: AnalyticsSnapshot;
}

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function weekdayShort(iso: string): string {
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3) return iso.slice(-2);
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return DAY_LABELS[d.getDay()] ?? iso.slice(-2);
}

function formatStudyTime(secs: number): string {
  if (secs <= 0) return "0m";
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${Math.max(1, mins)}m`;
  const h = Math.floor(mins / 60);
  const rem = mins % 60;
  return `${h}h ${rem}m`;
}

export function ProgressView({ curriculum, progress, analytics }: ProgressViewProps) {
  const cards = Object.values(progress.cards);
  const masteredCount = cards.filter((c) => c.repetitions >= 2).length;
  const learningCount = cards.filter((c) => c.repetitions < 2 && c.total_reviews > 0).length;
  const newCount = Math.max(0, curriculum.items.length - masteredCount - learningCount);
  const totalItems = Math.max(1, curriculum.items.length);

  const weeklyMaxReviews = Math.max(1, ...analytics.weekly.map((d) => d.reviews));
  const unitScoreMap = new Map(analytics.unit_scores.map((u) => [u.unit_id, u]));
  const completedSet = new Set(progress.completed_units);

  const hasData =
    analytics.total_sessions > 0 || analytics.total_reviews > 0 || progress.xp > 0;

  return (
    <div>
      <header className="hs-page-head">
        <div>
          <div className="hs-eyebrow">SQLite-Backed Analytics</div>
          <h1 className="hs-page-title">Progress &amp; Statistics</h1>
          <p className="hs-page-sub">
            Every number below is computed directly from your local study history — no placeholder charts.
          </p>
        </div>
        <Badge tone={hasData ? "ok" : "neutral"}>
          {analytics.total_sessions} logged session{analytics.total_sessions === 1 ? "" : "s"}
        </Badge>
      </header>

      <section className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-card-label">
            <Clock size={14} /> Total Study Time
          </span>
          <strong className="kpi-card-val">{formatStudyTime(analytics.total_study_secs)}</strong>
          <span className="kpi-card-sub">
            {analytics.total_sessions} session{analytics.total_sessions === 1 ? "" : "s"}
          </span>
        </div>

        <div className="kpi-card">
          <span className="kpi-card-label">
            <Target size={14} /> Review Accuracy
          </span>
          <strong className="kpi-card-val">
            {analytics.total_reviews > 0 ? `${analytics.accuracy_pct}%` : "—"}
          </strong>
          <span className="kpi-card-sub">
            {analytics.correct_reviews} / {analytics.total_reviews} reviews
          </span>
        </div>

        <div className="kpi-card">
          <span className="kpi-card-label">
            <CheckCircle2 size={14} /> Words Mastered
          </span>
          <strong className="kpi-card-val">{masteredCount}</strong>
          <span className="kpi-card-sub">of {curriculum.items.length} words</span>
        </div>

        <div className="kpi-card">
          <span className="kpi-card-label">
            <Flame size={14} /> Current Streak
          </span>
          <strong className="kpi-card-val">{progress.streak_days}d</strong>
          <span className="kpi-card-sub">{progress.xp} total XP</span>
        </div>
      </section>

      <div className="analytics-grid">
        <section className="hs-card">
          <div className="hs-card-head">
            <h3>
              <BarChart3 size={16} /> Last 7 Days
            </h3>
            <span className="muted" style={{ fontSize: 12.5 }}>
              Daily reviews (hover for minutes)
            </span>
          </div>
          <div className="mini-bars" style={{ height: 158 }}>
            {analytics.weekly.map((day) => {
              const h =
                day.reviews > 0
                  ? Math.max(12, Math.round((day.reviews / weeklyMaxReviews) * 100))
                  : day.minutes > 0
                    ? 14
                    : 0;
              return (
                <div
                  key={day.date}
                  className="mini-bar-col"
                  title={`${day.date}: ${day.reviews} reviews · ${day.minutes}m`}
                >
                  <span
                    className="mini-bar-val"
                    style={
                      day.reviews === 0 && day.minutes === 0
                        ? { opacity: 0.45 }
                        : undefined
                    }
                  >
                    {day.reviews > 0
                      ? `${day.reviews}`
                      : day.minutes > 0
                        ? `${day.minutes}m`
                        : "0"}
                  </span>
                  <div className="mini-bar-track" style={{ height: 108, maxWidth: 40 }}>
                    <div
                      className={`mini-bar-fill ${day.reviews === 0 ? "mini-bar-fill--ok" : ""}`}
                      style={{ height: `${h}%` }}
                    />
                  </div>
                  <span className="mini-bar-label">{weekdayShort(day.date)}</span>
                </div>
              );
            })}
          </div>
          {!hasData && (
            <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>
              Start a lesson or review flashcards to populate your weekly bar chart.
            </p>
          )}
        </section>

        <section className="hs-card">
          <div className="hs-card-head">
            <h3>Exercise Accuracy</h3>
            <span className="muted" style={{ fontSize: 12.5 }}>
              By drill type
            </span>
          </div>
          {analytics.exercise_stats.length === 0 ? (
            <p className="muted" style={{ fontSize: 13.5 }}>
              Complete a lesson or Tone Lab drill to see accuracy broken down by exercise type.
            </p>
          ) : (
            <div className="stat-row-list">
              {analytics.exercise_stats.map((es) => {
                const pct =
                  es.attempts > 0 ? Math.round((es.correct / es.attempts) * 100) : 0;
                return (
                  <div key={es.kind} className="stat-row-item">
                    <div className="stat-row-meta">
                      <span>{exerciseKindLabel(es.kind)}</span>
                      <span className="muted">
                        {pct}% ({es.correct}/{es.attempts})
                      </span>
                    </div>
                    <ProgressBar
                      value={pct}
                      max={100}
                      tone={pct >= 80 ? "ok" : pct >= 60 ? "warn" : "accent"}
                      size="sm"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <section className="hs-card" style={{ marginBottom: 20 }}>
        <div className="hs-card-head">
          <h3>Vocabulary Mastery Breakdown</h3>
          <span className="muted" style={{ fontSize: 12.5 }}>
            {curriculum.items.length} words total
          </span>
        </div>
        <div className="mastery-bar" style={{ height: 15 }}>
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
            <strong>{masteredCount}</strong> Mastered (2+ SM-2 passes)
          </span>
          <span>
            <span className="mastery-dot" style={{ background: "var(--warn)" }} />
            <strong>{learningCount}</strong> In Learning
          </span>
          <span>
            <span className="mastery-dot" style={{ background: "var(--border-strong)" }} />
            <strong>{newCount}</strong> Not Yet Reviewed
          </span>
        </div>
      </section>

      <section className="hs-card">
        <div className="hs-card-head">
          <h3>
            <Award size={16} /> Unit Progress &amp; Best Scores
          </h3>
          <span className="muted" style={{ fontSize: 12.5 }}>
            {progress.completed_units.length} / {curriculum.units.length} completed
          </span>
        </div>
        <div className="stat-row-list">
          {curriculum.units.map((u) => {
            const done = completedSet.has(u.id);
            const score = unitScoreMap.get(u.id);
            const lessonDone = analytics.completed_lessons.filter((l) => l.unit_id === u.id).length;
            const totalLessons = u.lesson_plan?.length ?? 0;
            return (
              <div
                key={u.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  padding: "10px 12px",
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--border)",
                  background: "var(--bg-elevated)",
                }}
              >
                <div>
                  <strong style={{ fontSize: 14 }}>
                    Unit {u.id}: {u.title.replace(/^Unit\s+\d+\s*[·:\-–]\s*/i, "")}
                  </strong>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {u.subtitle}
                    {totalLessons > 0 ? ` · ${lessonDone}/${totalLessons} sub-lessons` : ""}
                  </div>
                </div>
                {done ? (
                  <Badge tone="ok">{score ? `Best ${score.best_score}%` : "Completed"}</Badge>
                ) : lessonDone > 0 ? (
                  <Badge tone="warn">In Progress</Badge>
                ) : (
                  <Badge>Not Started</Badge>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
