import { useState } from "react";
import { Award, Flame, RotateCcw, Target } from "lucide-react";
import { api } from "../api";
import type { Curriculum, UserProgress } from "../types";

interface ProgressTabProps {
  curriculum: Curriculum;
  progress: UserProgress;
  onProgressUpdated: (next: UserProgress) => void;
}

const GOAL_STEPS = [20, 50, 100, 150];

export function ProgressTab({
  curriculum,
  progress,
  onProgressUpdated,
}: ProgressTabProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);

  const cardsList = Object.values(progress.cards);
  const masteredCount = cardsList.filter((c) => c.repetitions >= 2).length;
  const learningCount = cardsList.filter((c) => c.repetitions < 2 && c.total_reviews > 0).length;
  const dailyPct = Math.min(
    100,
    Math.round((progress.today_xp / Math.max(1, progress.daily_goal_xp)) * 100),
  );

  const handleGoalChange = async (goalXp: number) => {
    setBusy(true);
    try {
      const updated = await api.updateDailyGoal(goalXp);
      onProgressUpdated(updated);
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    setBusy(true);
    try {
      const cleared = await api.resetProgress();
      onProgressUpdated(cleared);
      setConfirmReset(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="tab-stack">
      <section className="stat-grid-two">
        <div className="metric-card">
          <div className="metric-icon metric-icon--accent">
            <Flame size={20} />
          </div>
          <div className="metric-value">{progress.streak_days}</div>
          <div className="metric-label">Day Streak</div>
        </div>
        <div className="metric-card">
          <div className="metric-icon">
            <Award size={20} />
          </div>
          <div className="metric-value">{progress.xp}</div>
          <div className="metric-label">Total XP</div>
        </div>
      </section>

      <section className="panel-card">
        <div className="section-heading">
          <h3>
            <Target size={16} /> Today&apos;s Goal
          </h3>
          <span className="chip">
            {progress.today_xp} / {progress.daily_goal_xp} XP
          </span>
        </div>
        <div className="progress-track progress-track--tall">
          <div className="progress-fill" style={{ width: `${dailyPct}%` }} />
        </div>
        <div className="goal-chips">
          {GOAL_STEPS.map((g) => (
            <button
              key={g}
              type="button"
              disabled={busy}
              className={`goal-btn ${progress.daily_goal_xp === g ? "goal-btn--active" : ""}`}
              onClick={() => void handleGoalChange(g)}
            >
              {g} XP
            </button>
          ))}
        </div>
      </section>

      <section className="panel-card">
        <div className="section-heading">
          <h3>Deck Mastery</h3>
          <span className="muted">{curriculum.items.length} total cards</span>
        </div>
        <div className="mastery-rows">
          <div className="mastery-row">
            <span>Units Completed</span>
            <strong>
              {progress.completed_units.length} / {curriculum.units.length}
            </strong>
          </div>
          <div className="mastery-row">
            <span>Mastered Cards (2+ passes)</span>
            <strong>{masteredCount}</strong>
          </div>
          <div className="mastery-row">
            <span>In Learning</span>
            <strong>{learningCount}</strong>
          </div>
        </div>
      </section>

      <section className="panel-card">
        <h3>Mandarin Tone Color Guide</h3>
        <div className="tone-legend">
          <span className="tone-badge tone-1">1st mā (High Flat)</span>
          <span className="tone-badge tone-2">2nd má (Rising)</span>
          <span className="tone-badge tone-3">3rd mǎ (Dipping)</span>
          <span className="tone-badge tone-4">4th mà (Falling)</span>
          <span className="tone-badge tone-5">5th ma (Neutral)</span>
        </div>
      </section>

      <section className="panel-card">
        {!confirmReset ? (
          <button
            type="button"
            className="danger-outline-btn"
            onClick={() => setConfirmReset(true)}
          >
            <RotateCcw size={16} /> Reset Local Progress
          </button>
        ) : (
          <div className="confirm-row">
            <span className="muted">Clear SQLite progress &amp; XP?</span>
            <div className="confirm-actions">
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setConfirmReset(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="danger-btn"
                disabled={busy}
                onClick={() => void handleReset()}
              >
                Confirm Reset
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
