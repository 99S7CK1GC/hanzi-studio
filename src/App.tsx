import { useEffect, useState } from "react";
import {
  BarChart3,
  BookOpen,
  Flame,
  Layers,
  PenTool,
} from "lucide-react";
import { api } from "./api";
import { LearnTab } from "./components/LearnTab";
import { ProgressTab } from "./components/ProgressTab";
import { ReviewTab } from "./components/ReviewTab";
import { WriteTab } from "./components/WriteTab";
import type {
  AppTab,
  Curriculum,
  DailyChallenge,
  StrokeChar,
  UserProgress,
} from "./types";
import "./App.css";

export default function App() {
  const [tab, setTab] = useState<AppTab>("learn");
  const [curriculum, setCurriculum] = useState<Curriculum | null>(null);
  const [progress, setProgress] = useState<UserProgress | null>(null);
  const [dailyChallenge, setDailyChallenge] = useState<DailyChallenge | null>(null);
  const [dailyCompleted, setDailyCompleted] = useState(false);
  const [selectedStrokeHanzi, setSelectedStrokeHanzi] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      try {
        const [cur, prog, daily] = await Promise.all([
          api.getCurriculum(),
          api.getProgress(),
          api.getDailyChallenge(),
        ]);
        if (!active) return;
        setCurriculum(cur);
        setProgress(prog);
        setDailyChallenge(daily.challenge);
        setDailyCompleted(daily.completed);
        if (cur.stroke_chars[0]) {
          setSelectedStrokeHanzi(cur.stroke_chars[0].hanzi);
        }
      } catch (err) {
        if (!active) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : "Failed connecting to Hanzi Studio Tauri backend",
        );
      }
    }
    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  const handleProgressUpdated = (next: UserProgress) => {
    setProgress(next);
    if (dailyChallenge && next.daily_challenge_date === dailyChallenge.date) {
      setDailyCompleted(true);
    } else if (!next.daily_challenge_date) {
      setDailyCompleted(false);
    }
  };

  const handleCurriculumUpdated = (next: Curriculum) => {
    setCurriculum(next);
    if (
      next.stroke_chars.length > 0 &&
      !next.stroke_chars.some((c) => c.hanzi === selectedStrokeHanzi)
    ) {
      setSelectedStrokeHanzi(next.stroke_chars[0].hanzi);
    }
    void api
      .getDailyChallenge()
      .then((daily) => {
        setDailyChallenge(daily.challenge);
        setDailyCompleted(daily.completed);
      })
      .catch(() => {});
  };

  const handleQuickStroke = (char: StrokeChar) => {
    setSelectedStrokeHanzi(char.hanzi);
    setTab("write");
  };

  const nowEpoch = Math.floor(Date.now() / 1000);
  const dueCount =
    curriculum && progress
      ? curriculum.items.filter((item) => {
          const card = progress.cards[item.id];
          return !card || card.next_due_epoch <= nowEpoch;
        }).length
      : 0;

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand-lockup">
          <span className="brand-seal" aria-hidden="true">
            汉
          </span>
          <div>
            <h1 className="brand-title">Hanzi Studio</h1>
            <span className="brand-sub">HSK 1 · Mandarin Atelier</span>
          </div>
        </div>

        {progress && (
          <div className="header-stats">
            <span className="stat-chip stat-chip--streak">
              <Flame size={14} /> {progress.streak_days}d
            </span>
            <span className="stat-chip">
              {progress.today_xp}/{progress.daily_goal_xp} XP
            </span>
          </div>
        )}
      </header>

      <main className="app-main">
        {loadError && (
          <div className="empty-state-card">
            <h3>Startup Error</h3>
            <p className="muted">{loadError}</p>
          </div>
        )}

        {!loadError && (!curriculum || !progress) && (
          <div className="empty-state-card">
            <p className="muted">Loading local HSK 1 deck and SQLite profile…</p>
          </div>
        )}

        {curriculum && progress && (
          <>
            {tab === "learn" && (
              <LearnTab
                curriculum={curriculum}
                progress={progress}
                dailyChallenge={dailyChallenge}
                dailyCompleted={dailyCompleted}
                onProgressUpdated={handleProgressUpdated}
                onQuickStroke={handleQuickStroke}
              />
            )}

            {tab === "review" && (
              <ReviewTab
                curriculum={curriculum}
                progress={progress}
                onProgressUpdated={handleProgressUpdated}
              />
            )}

            {tab === "write" && (
              <WriteTab
                strokeChars={curriculum.stroke_chars}
                selectedHanzi={selectedStrokeHanzi}
                onSelectHanzi={setSelectedStrokeHanzi}
              />
            )}

            {tab === "progress" && (
              <ProgressTab
                curriculum={curriculum}
                progress={progress}
                onProgressUpdated={handleProgressUpdated}
                onCurriculumUpdated={handleCurriculumUpdated}
              />
            )}
          </>
        )}
      </main>

      <nav className="bottom-nav" aria-label="Primary navigation">
        <button
          type="button"
          className={`nav-item ${tab === "learn" ? "nav-item--active" : ""}`}
          onClick={() => setTab("learn")}
        >
          <BookOpen size={20} />
          <span>Learn</span>
        </button>

        <button
          type="button"
          className={`nav-item ${tab === "review" ? "nav-item--active" : ""}`}
          onClick={() => setTab("review")}
        >
          <span className="nav-icon-wrap">
            <Layers size={20} />
            {dueCount > 0 && <span className="nav-badge">{dueCount}</span>}
          </span>
          <span>Review</span>
        </button>

        <button
          type="button"
          className={`nav-item ${tab === "write" ? "nav-item--active" : ""}`}
          onClick={() => setTab("write")}
        >
          <PenTool size={20} />
          <span>Write</span>
        </button>

        <button
          type="button"
          className={`nav-item ${tab === "progress" ? "nav-item--active" : ""}`}
          onClick={() => setTab("progress")}
        >
          <BarChart3 size={20} />
          <span>Progress</span>
        </button>
      </nav>
    </div>
  );
}
