import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api";
import type { AppUpdateState } from "./components/AppUpdatesCard";
import { AppShell } from "./components/layout/AppShell";
import { registerBackHandler, triggerHaptic } from "./lib/native";
import {
  checkForAppUpdate,
  getAndroidBridge,
  getAppVersion,
  hasCachedAndroidUpdate,
  installAppUpdate,
  installCachedAndroidUpdate,
  isAndroidUpdater,
  restartApp,
  subscribeToUpdateEvents,
} from "./lib/updater";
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

const EMPTY_UPDATE_STATE: AppUpdateState = {
  currentVersion: "",
  stage: "idle",
  checkResult: null,
  message: null,
  error: null,
  progress: null,
  downloadedBytes: 0,
  totalBytes: null,
  filePath: null,
  restartRequired: false,
  cachedReady: false,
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
  const [updateState, setUpdateState] = useState<AppUpdateState>(EMPTY_UPDATE_STATE);
  const silentCheckRanRef = useRef(false);

  const handleCheckForUpdate = useCallback(async (silent = false) => {
    if (!silent) {
      setUpdateState((prev) => ({
        ...prev,
        stage: "checking",
        error: null,
        message: "Checking GitHub Releases…",
      }));
    }
    try {
      const version = updateState.currentVersion || (await getAppVersion());
      const res = await checkForAppUpdate(version);
      const cached = isAndroidUpdater() && hasCachedAndroidUpdate(version);
      setUpdateState((prev) => ({
        ...prev,
        currentVersion: version,
        stage: res.update_available ? "available" : "up_to_date",
        checkResult: res,
        error: null,
        cachedReady: cached,
        message: silent && !res.update_available
          ? null
          : res.update_available
            ? `Version v${res.latest_version} is ready to download and verify.`
            : `You are up to date (v${version}).`,
      }));
    } catch (err: unknown) {
      if (silent) return;
      setUpdateState((prev) => ({
        ...prev,
        stage: "error",
        error: err instanceof Error ? err.message : "Failed checking for updates.",
        message: null,
      }));
    }
  }, [updateState.currentVersion]);

  const handleInstallUpdate = useCallback(async () => {
    const version = updateState.currentVersion || (await getAppVersion().catch(() => ""));
    setUpdateState((prev) => ({
      ...prev,
      stage: "checking",
      error: null,
      progress: null,
      downloadedBytes: 0,
      totalBytes: prev.checkResult?.asset_size ?? null,
      message: "Preparing verified download…",
    }));
    try {
      const res =
        isAndroidUpdater() && (updateState.stage === "permission_required" || updateState.cachedReady)
          ? await installCachedAndroidUpdate()
          : await installAppUpdate(version);
      setUpdateState((prev) => ({
        ...prev,
        stage:
          res.status === "permission_required"
            ? "permission_required"
            : res.restart_required
              ? "ready_to_restart"
              : "done",
        message: res.message,
        filePath: res.file_path ?? null,
        restartRequired: res.restart_required,
        cachedReady: res.status === "permission_required",
        error: null,
        progress: res.status === "permission_required" || res.restart_required ? 100 : prev.progress,
      }));
    } catch (err: unknown) {
      setUpdateState((prev) => ({
        ...prev,
        stage: "error",
        error: err instanceof Error ? err.message : "Update failed.",
        message: null,
      }));
    }
  }, [updateState.currentVersion, updateState.stage, updateState.cachedReady]);

  const handleRestartApp = useCallback(() => {
    void restartApp().catch((err: unknown) => {
      setUpdateState((prev) => ({
        ...prev,
        stage: "error",
        error: err instanceof Error ? err.message : "Could not restart Hanzi Studio.",
      }));
    });
  }, []);

  useEffect(() => {
    const unlisten = subscribeToUpdateEvents((ev) => {
      if (ev.type === "check_result") return;
      setUpdateState((prev) => ({
        ...prev,
        stage: ev.stage,
        progress: ev.progress !== undefined ? ev.progress : prev.progress,
        downloadedBytes: ev.downloaded_bytes ?? prev.downloadedBytes,
        totalBytes: ev.total_bytes !== undefined ? ev.total_bytes : prev.totalBytes,
        message: ev.stage === "error" ? null : ev.message || prev.message,
        error: ev.stage === "error" ? ev.message : null,
        filePath: ev.file_path ?? prev.filePath,
        restartRequired: Boolean(ev.restart_required) || ev.stage === "ready_to_restart",
        cachedReady: ev.stage === "permission_required" ? true : prev.cachedReady,
      }));
    });
    return unlisten;
  }, []);

  useEffect(() => {
    if (silentCheckRanRef.current) return;
    silentCheckRanRef.current = true;
    let active = true;
    let loadedVersion = "";

    const versionPromise = getAppVersion()
      .then((version) => {
        loadedVersion = version;
        if (!active) return version;
        const cached = isAndroidUpdater() && hasCachedAndroidUpdate(version);
        setUpdateState((prev) => ({
          ...prev,
          currentVersion: version,
          cachedReady: cached,
        }));
        return version;
      })
      .catch(() => "");

    const timer = window.setTimeout(() => {
      if (!active) return;
      void (async () => {
        try {
          const version = loadedVersion || (await versionPromise);
          const res = await checkForAppUpdate(version || undefined);
          if (!active) return;
          const resolvedVersion = version || res.current_version;
          const cached = isAndroidUpdater() && hasCachedAndroidUpdate(resolvedVersion);
          setUpdateState((prev) => ({
            ...prev,
            currentVersion: resolvedVersion || prev.currentVersion,
            stage: res.update_available ? "available" : "up_to_date",
            checkResult: res,
            error: null,
            cachedReady: cached,
            message: res.update_available
              ? `Version v${res.latest_version} is ready to download and verify.`
              : null,
          }));
        } catch {
          // Ignore offline/network errors during silent background check.
        }
      })();
    }, 2500);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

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
    const isDark = settings.theme === "dark";
    document.documentElement.dataset.theme = isDark ? "dark" : "light";
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute("content", isDark ? "#161412" : "#F6F1E7");
    }
    getAndroidBridge()?.setSystemBarsTheme?.(isDark);
  }, [settings.theme]);

  const dueCount = useMemo(() => {
    if (!curriculum || !progress) return 0;
    const nowEpoch = Math.floor(Date.now() / 1000);
    return curriculum.items.filter((item) => {
      const card = progress.cards[item.id];
      return !card || card.next_due_epoch <= nowEpoch;
    }).length;
  }, [curriculum, progress]);

  const handleNavigate = useCallback((nextTab: AppTab, unitId?: number) => {
    if (unitId !== undefined) setPathUnitId(unitId);
    setTab(nextTab);
    triggerHaptic("selection");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  useEffect(() => {
    return registerBackHandler(() => {
      if (activeLesson) {
        setActiveLesson(null);
        return true;
      }
      if (tab !== "home") {
        handleNavigate("home");
        return true;
      }
      return false;
    });
  }, [activeLesson, tab, handleNavigate]);

  const handleToggleTheme = () => {
    triggerHaptic("light");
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
      updateAvailable={
        Boolean(updateState.checkResult?.update_available) ||
        updateState.cachedReady ||
        updateState.restartRequired
      }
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
          updateState={updateState}
          onCheckUpdate={() => void handleCheckForUpdate(false)}
          onInstallUpdate={() => void handleInstallUpdate()}
          onRestartApp={handleRestartApp}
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
