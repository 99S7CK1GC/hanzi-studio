import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "./api";
import { AppShell } from "./components/layout/AppShell";
import type {
  ActiveLessonRequest,
  AnalyticsSnapshot,
  AppTab,
  Curriculum,
  DailyChallengeResponse,
  UserProgress,
  UserSettings,
} from "./types";
import { HomeView } from "./views/HomeView";
import { LessonRunner } from "./views/LessonRunner";
import { ListenView } from "./views/ListenView";
import { PathView } from "./views/PathView";
import { ProgressView } from "./views/ProgressView";
import { ReviewView } from "./views/ReviewView";
import { SettingsView } from "./views/SettingsView";
import { StoriesView } from "./views/StoriesView";
import { WriteView } from "./views/WriteView";

const DEFAULT_SETTINGS: UserSettings = {
  display_name: "Learner",
  audio_rate: 0.9,
  show_tone_colors: true,
  show_pinyin_hints: true,
  theme: "light",
};

const EMPTY_ANALYTICS: AnalyticsSnapshot = {
  total_study_secs: 0,
  total_sessions: 0,
  total_reviews: 0,
  correct_reviews: 0,
  accuracy_pct: 0,
  weekly: [],
  unit_scores: [],
  exercise_stats: [],
  completed_lessons: [],
};

export function App() {
  const [tab, setTab] = useState<AppTab>("home");
  const [pathUnitId, setPathUnitId] = useState<number | undefined>(undefined);
  const [curriculum, setCurriculum] = useState<Curriculum | null>(null);
  const [progress, setProgress] = useState<UserProgress | null>(null);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [analytics, setAnalytics] = useState<AnalyticsSnapshot>(EMPTY_ANALYTICS);
  const [daily, setDaily] = useState<DailyChallengeResponse | null>(null);
  const [activeLesson, setActiveLesson] = useState<ActiveLessonRequest | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refreshState = useCallback(async () => {
    try {
      const [prog, anl, dly] = await Promise.all([
        api.getProgress(),
        api.getAnalytics(),
        api.getDailyChallenge(),
      ]);
      setProgress(prog);
      setAnalytics(anl);
      setDaily(dly);
    } catch {
      // Non-fatal refresh error
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.all([
      api.getCurriculum(),
      api.getProgress(),
      api.getSettings().catch(() => DEFAULT_SETTINGS),
      api.getAnalytics().catch(() => EMPTY_ANALYTICS),
      api.getDailyChallenge().catch(() => null),
    ])
      .then(([curr, prog, set, anl, dly]) => {
        if (!active) return;
        setCurriculum(curr);
        setProgress(prog);
        setSettings(set);
        setAnalytics(anl);
        setDaily(dly);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to initialize Hanzi Studio.");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme === "dark" ? "dark" : "light";
  }, [settings.theme]);

  const dueCount = useMemo(() => {
    if (!curriculum || !progress) return 0;
    const nowEpoch = Math.floor(Date.now() / 1000);
    return curriculum.items.filter((item) => {
      const card = progress.cards[item.id];
      return !card || card.next_due_epoch <= nowEpoch;
    }).length;
  }, [curriculum, progress]);

  const handleNavigate = (nextTab: AppTab, unitId?: number) => {
    if (unitId !== undefined) setPathUnitId(unitId);
    setTab(nextTab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleToggleTheme = () => {
    const next: UserSettings = {
      ...settings,
      theme: settings.theme === "dark" ? "light" : "dark",
    };
    setSettings(next);
    void api
      .updateSettings(next)
      .then((saved) => setSettings(saved))
      .catch(() => {});
  };

  if (error) {
    return (
      <div className="hs-boot">
        <span className="hs-brand-seal" aria-hidden="true">汉</span>
        <h1 className="hs-page-title">Could not load Hanzi Studio</h1>
        <p className="muted">{error}</p>
      </div>
    );
  }

  if (!curriculum || !progress) {
    return (
      <div className="hs-boot">
        <span className="hs-brand-seal" aria-hidden="true">汉</span>
        <p className="muted">Opening your Mandarin atelier…</p>
      </div>
    );
  }

  if (activeLesson) {
    return (
      <LessonRunner
        request={activeLesson}
        curriculum={curriculum}
        settings={settings}
        onExit={() => setActiveLesson(null)}
        onComplete={() => {
          setActiveLesson(null);
          void refreshState();
        }}
      />
    );
  }

  return (
    <AppShell
      tab={tab}
      onSelectTab={(t) => handleNavigate(t)}
      progress={progress}
      settings={settings}
      dueCount={dueCount}
      onToggleTheme={handleToggleTheme}
    >
      {tab === "home" && (
        <HomeView
          curriculum={curriculum}
          progress={progress}
          settings={settings}
          analytics={analytics}
          daily={daily}
          dueCount={dueCount}
          onNavigate={handleNavigate}
          onStartLesson={(req) => setActiveLesson(req)}
        />
      )}

      {tab === "path" && (
        <PathView
          curriculum={curriculum}
          progress={progress}
          analytics={analytics}
          settings={settings}
          initialUnitId={pathUnitId}
          onStartLesson={(req) => setActiveLesson(req)}
        />
      )}

      {tab === "stories" && <StoriesView settings={settings} />}

      {tab === "review" && (
        <ReviewView
          curriculum={curriculum}
          progress={progress}
          settings={settings}
          onProgressUpdated={setProgress}
          onReviewed={() => {
            void api.getAnalytics().then(setAnalytics).catch(() => {});
          }}
        />
      )}

      {tab === "listen" && (
        <ListenView
          curriculum={curriculum}
          settings={settings}
          onSessionLogged={() => {
            void api.getAnalytics().then(setAnalytics).catch(() => {});
          }}
        />
      )}

      {tab === "write" && (
        <WriteView
          curriculum={curriculum}
          settings={settings}
          onSessionLogged={() => {
            void api.getAnalytics().then(setAnalytics).catch(() => {});
          }}
        />
      )}

      {tab === "progress" && (
        <ProgressView
          curriculum={curriculum}
          progress={progress}
          analytics={analytics}
        />
      )}

      {tab === "settings" && (
        <SettingsView
          curriculum={curriculum}
          progress={progress}
          settings={settings}
          onSettingsChange={setSettings}
          onProgressUpdated={setProgress}
          onCurriculumUpdated={(next) => {
            setCurriculum(next);
            void refreshState();
          }}
          onResetComplete={() => {
            void refreshState();
          }}
        />
      )}
    </AppShell>
  );
}

export default App;
