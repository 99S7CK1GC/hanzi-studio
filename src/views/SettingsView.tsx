import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  Info,
  Moon,
  RotateCcw,
  Sun,
  Trash2,
  Volume2,
} from "lucide-react";
import { api } from "../api";
import { speakMandarin } from "../audio";
import { AppUpdatesCard, type AppUpdateState } from "../components/AppUpdatesCard";
import { Badge } from "../components/ui";
import type {
  Curriculum,
  InstalledPack,
  PackManifest,
  UserProgress,
  UserSettings,
} from "../types";

interface SettingsViewProps {
  curriculum: Curriculum;
  progress: UserProgress;
  settings: UserSettings;
  updateState: AppUpdateState;
  onCheckUpdate: () => void;
  onInstallUpdate: () => void;
  onRestartApp: () => void;
  onSettingsChange: (next: UserSettings) => void;
  onProgressUpdated: (next: UserProgress) => void;
  onCurriculumUpdated: (next: Curriculum) => void;
  onResetComplete: () => void;
}

const GOAL_STEPS = [15, 30, 50, 80, 120];
const SPEED_STEPS = [0.6, 0.8, 0.9, 1.0];

export function SettingsView({
  curriculum,
  progress,
  settings,
  updateState,
  onCheckUpdate,
  onInstallUpdate,
  onRestartApp,
  onSettingsChange,
  onProgressUpdated,
  onCurriculumUpdated,
  onResetComplete,
}: SettingsViewProps) {
  const [nameInput, setNameInput] = useState(settings.display_name);
  const [busy, setBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [manifestUrl, setManifestUrl] = useState("");
  const [installedPacks, setInstalledPacks] = useState<InstalledPack[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(
    null,
  );
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setNameInput(settings.display_name);
  }, [settings.display_name]);

  useEffect(() => {
    let active = true;
    void api
      .getPackStatus()
      .then((res) => {
        if (!active) return;
        setManifestUrl(res.manifest_url);
        setInstalledPacks(res.installed);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const persistSettings = async (patch: Partial<UserSettings>) => {
    const next: UserSettings = { ...settings, ...patch };
    onSettingsChange(next);
    try {
      const saved = await api.updateSettings(next);
      onSettingsChange(saved);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 1600);
    } catch {
      // Keep optimistic UI
    }
  };

  const handleGoalChange = async (goalXp: number) => {
    setBusy(true);
    try {
      const updated = await api.updateDailyGoal(goalXp);
      onProgressUpdated(updated);
    } finally {
      setBusy(false);
    }
  };

  const handleSyncPacks = async () => {
    if (!manifestUrl) return;
    setSyncing(true);
    setSyncStatus(null);
    try {
      const resp = await fetch(manifestUrl, { cache: "no-store" });
      if (!resp.ok) throw new Error(`Manifest fetch failed (HTTP ${resp.status})`);
      const manifest = (await resp.json()) as PackManifest;
      if (!Array.isArray(manifest.packs)) throw new Error("Invalid manifest format");

      const currentById = new Map(installedPacks.map((p) => [p.id, p]));
      let updatedCount = 0;
      let latestCurriculum = curriculum;
      let latestInstalled = installedPacks;

      for (const entry of manifest.packs) {
        const existing = currentById.get(entry.id);
        const unchanged =
          existing &&
          existing.version === entry.version &&
          (!entry.sha256 || existing.sha256 === entry.sha256.toLowerCase());
        if (unchanged) continue;

        const packResp = await fetch(entry.url, { cache: "no-store" });
        if (!packResp.ok) {
          throw new Error(`Failed downloading ${entry.file} (HTTP ${packResp.status})`);
        }
        const rawJson = await packResp.text();
        const res = await api.installContentPack({
          id: entry.id,
          version: entry.version,
          filename: entry.file,
          rawJson,
          expectedSha256: entry.sha256,
        });
        latestCurriculum = res.curriculum;
        latestInstalled = res.installed;
        updatedCount += 1;
      }

      setInstalledPacks(latestInstalled);
      if (updatedCount > 0) {
        onCurriculumUpdated(latestCurriculum);
        setSyncStatus({
          kind: "ok",
          text: `Installed ${updatedCount} lesson pack${updatedCount === 1 ? "" : "s"} · ${latestCurriculum.units.length} units total.`,
        });
      } else {
        setSyncStatus({
          kind: "ok",
          text: `Up to date (${latestCurriculum.units.length} units, ${latestInstalled.length} extra pack${latestInstalled.length === 1 ? "" : "s"}).`,
        });
      }
    } catch (err) {
      setSyncStatus({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed checking for lesson updates.",
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleRemovePack = async (id: string) => {
    setSyncing(true);
    setSyncStatus(null);
    try {
      const res = await api.removeContentPack(id);
      setInstalledPacks(res.installed);
      onCurriculumUpdated(res.curriculum);
      setSyncStatus({
        kind: "ok",
        text: `Removed pack ${id} · ${res.curriculum.units.length} units active.`,
      });
    } catch (err) {
      setSyncStatus({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed removing pack.",
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleReset = async () => {
    setBusy(true);
    try {
      const cleared = await api.resetProgress();
      onProgressUpdated(cleared);
      onResetComplete();
      setConfirmReset(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <header className="hs-page-head">
        <div>
          <div className="hs-eyebrow">Preferences &amp; Packs</div>
          <h1 className="hs-page-title">Profile &amp; Settings</h1>
          <p className="hs-page-sub">
            Customize your study studio, audio playback, appearance, and offline lesson packs.
          </p>
        </div>
        {savedNotice && <Badge tone="ok">Saved to SQLite</Badge>}
      </header>

      <div className="settings-grid">
        <div className="settings-stack">
          <section className="hs-card">
            <div className="hs-card-head">
              <h3>Learner Profile</h3>
            </div>
            <div className="field-row">
              <label htmlFor="hs-display-name">Display name</label>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  id="hs-display-name"
                  type="text"
                  className="hs-input"
                  style={{ flex: 1 }}
                  placeholder="e.g. Ayoub"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                />
                <button
                  type="button"
                  className="hs-btn hs-btn--secondary"
                  onClick={() => void persistSettings({ display_name: nameInput.trim() || "Learner" })}
                >
                  Save
                </button>
              </div>
            </div>

            <div className="field-row">
              <label>Daily XP goal ({progress.daily_goal_xp} XP/day)</label>
              <div className="hs-chip-row">
                {GOAL_STEPS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    disabled={busy}
                    className={`hs-chip ${progress.daily_goal_xp === g ? "hs-chip--active" : ""}`}
                    onClick={() => void handleGoalChange(g)}
                  >
                    {g} XP
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="hs-card">
            <div className="hs-card-head">
              <h3>Study &amp; Display Preferences</h3>
            </div>

            <div className="field-row">
              <label>Default audio playback speed</label>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                {SPEED_STEPS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`hs-chip ${
                      Math.abs(settings.audio_rate - s) < 0.01 ? "hs-chip--active" : ""
                    }`}
                    onClick={() => void persistSettings({ audio_rate: s })}
                  >
                    {s.toFixed(1)}×
                  </button>
                ))}
                <button
                  type="button"
                  className="hs-btn hs-btn--ghost hs-btn--sm"
                  onClick={() => void speakMandarin("你好，欢迎学习中文", settings.audio_rate)}
                >
                  <Volume2 size={14} /> Test
                </button>
              </div>
            </div>

            <div className="toggle-row">
              <div>
                <strong>Tone colors</strong>
                <span>Highlight pinyin &amp; hanzi by Mandarin tone (1–4 &amp; neutral).</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.show_tone_colors}
                className={`hs-switch ${settings.show_tone_colors ? "hs-switch--on" : ""}`}
                onClick={() =>
                  void persistSettings({ show_tone_colors: !settings.show_tone_colors })
                }
              />
            </div>

            <div className="toggle-row">
              <div>
                <strong>Pinyin hints by default</strong>
                <span>Show pinyin under example sentences and flashcards.</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.show_pinyin_hints}
                className={`hs-switch ${settings.show_pinyin_hints ? "hs-switch--on" : ""}`}
                onClick={() =>
                  void persistSettings({ show_pinyin_hints: !settings.show_pinyin_hints })
                }
              />
            </div>

            <div className="toggle-row">
              <div>
                <strong>Appearance theme</strong>
                <span>Switch between Rice Paper (light) and Inkstone (dark).</span>
              </div>
              <div className="hs-segmented">
                <button
                  type="button"
                  className={`hs-seg-btn ${settings.theme !== "dark" ? "hs-seg-btn--active" : ""}`}
                  onClick={() => void persistSettings({ theme: "light" })}
                >
                  <Sun size={14} /> Light
                </button>
                <button
                  type="button"
                  className={`hs-seg-btn ${settings.theme === "dark" ? "hs-seg-btn--active" : ""}`}
                  onClick={() => void persistSettings({ theme: "dark" })}
                >
                  <Moon size={14} /> Dark
                </button>
              </div>
            </div>
          </section>

          <section className="hs-card">
            <div className="hs-card-head">
              <h3>Mandarin Tone Color Key</h3>
            </div>
            <div className="tone-legend">
              <span className="tone-badge tone-1">1st mā · High Flat</span>
              <span className="tone-badge tone-2">2nd má · Rising</span>
              <span className="tone-badge tone-3">3rd mǎ · Dipping</span>
              <span className="tone-badge tone-4">4th mà · Falling</span>
              <span className="tone-badge tone-5">5th ma · Neutral</span>
            </div>
          </section>
        </div>

        <div className="settings-stack">
          <AppUpdatesCard
            state={updateState}
            onCheck={onCheckUpdate}
            onInstall={onInstallUpdate}
            onRestart={onRestartApp}
          />

          <section className="hs-card">
            <div className="hs-card-head">
              <h3>
                <Download size={16} /> Offline Lesson Packs
              </h3>
              <Badge>{curriculum.units.length} units</Badge>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 14 }}>
              <div className="pack-row">
                <div>
                  <div className="pack-title">Embedded HSK 1 Baseline</div>
                  <div className="muted pack-meta">
                    Bundled offline in binary · 4 units · 24 core words
                  </div>
                </div>
                <Badge tone="ok">Built-in</Badge>
              </div>

              {installedPacks.map((pack) => (
                <div key={pack.id} className="pack-row">
                  <div>
                    <div className="pack-title">
                      {pack.id} <span className="muted">v{pack.version}</span>
                    </div>
                    <div className="muted pack-meta">
                      {pack.units} units · {pack.items} cards · {pack.stroke_chars} strokes
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-btn"
                    title={`Remove ${pack.id}`}
                    disabled={syncing}
                    onClick={() => void handleRemovePack(pack.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              className="hs-btn hs-btn--primary hs-btn--full"
              disabled={syncing || !manifestUrl}
              onClick={() => void handleSyncPacks()}
            >
              <Download size={15} />{" "}
              {syncing ? "Checking for Updates…" : "Check for Lesson Updates"}
            </button>

            {syncStatus && (
              <p
                className={syncStatus.kind === "error" ? "error-text" : "ok-text"}
                style={{ fontSize: 13, marginTop: 10 }}
              >
                {syncStatus.text}
              </p>
            )}
          </section>

          <section className="hs-card">
            <div className="hs-card-head">
              <h3>
                <Info size={16} /> App Capabilities &amp; Status
              </h3>
              <Badge>v{updateState.currentVersion || "0.3.1"}</Badge>
            </div>
            <div className="cap-list">
              <div className="cap-row">
                <CheckCircle2 size={16} className="ok-text" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  <strong>SQLite persistence &amp; SM-2 SRS:</strong> Offline storage for cards, XP, streaks, settings, and study analytics.
                </span>
              </div>
              <div className="cap-row">
                <CheckCircle2 size={16} className="ok-text" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  <strong>Mandarin audio:</strong> Native human word recordings (CC-BY-SA via <code>hugolpz/audio-cmn</code> — Yue Tan &amp; Chen Wang), with local <code>espeak-ng</code> / Web Speech fallback for full sentences.
                </span>
              </div>
              <div className="cap-row">
                <CheckCircle2 size={16} className="ok-text" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  <strong>Graded stories:</strong> Adapted from <code>一字一世界 by @pourteaux</code> (<code>chinesereader.net</code>, CC BY 4.0) with offline tap-to-define glosses.
                </span>
              </div>
              <div className="cap-row">
                <Info size={16} className="warn-text" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  <strong>Pronunciation grading:</strong> Not automated yet. Shadowing Studio provides local microphone recording for self-playback only.
                </span>
              </div>
            </div>
          </section>

          <section className="hs-card">
            <div className="hs-card-head">
              <h3>Data Management</h3>
            </div>
            {!confirmReset ? (
              <button
                type="button"
                className="hs-btn hs-btn--danger-outline hs-btn--full"
                onClick={() => setConfirmReset(true)}
              >
                <RotateCcw size={15} /> Reset Local Progress &amp; Analytics
              </button>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <p className="muted" style={{ fontSize: 13.5 }}>
                  This clears all XP, streaks, review history, completed lessons, and study sessions in SQLite. Installed lesson packs remain intact.
                </p>
                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                  <button
                    type="button"
                    className="hs-btn hs-btn--secondary"
                    onClick={() => setConfirmReset(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="hs-btn hs-btn--danger"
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
      </div>
    </div>
  );
}
