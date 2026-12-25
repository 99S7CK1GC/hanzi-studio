import { useEffect, useState } from "react";
import { Award, Download, Flame, RotateCcw, Target, Trash2 } from "lucide-react";
import { api } from "../api";
import type {
  Curriculum,
  InstalledPack,
  PackManifest,
  UserProgress,
} from "../types";

interface ProgressTabProps {
  curriculum: Curriculum;
  progress: UserProgress;
  onProgressUpdated: (next: UserProgress) => void;
  onCurriculumUpdated: (next: Curriculum) => void;
}

const GOAL_STEPS = [20, 50, 100, 150];

export function ProgressTab({
  curriculum,
  progress,
  onProgressUpdated,
  onCurriculumUpdated,
}: ProgressTabProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const [manifestUrl, setManifestUrl] = useState("");
  const [installedPacks, setInstalledPacks] = useState<InstalledPack[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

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

  const handleSyncPacks = async () => {
    if (!manifestUrl) return;
    setSyncing(true);
    setSyncStatus(null);
    try {
      const resp = await fetch(manifestUrl, { cache: "no-store" });
      if (!resp.ok) {
        throw new Error(`Manifest fetch failed (HTTP ${resp.status})`);
      }
      const manifest = (await resp.json()) as PackManifest;
      if (!Array.isArray(manifest.packs)) {
        throw new Error("Invalid manifest format");
      }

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
        <div className="section-heading">
          <h3>
            <Download size={16} /> Lesson Packs &amp; Updates
          </h3>
          <span className="muted">v0.1.0</span>
        </div>
        <div className="mastery-rows">
          <div className="mastery-row">
            <span>Embedded HSK 1 Baseline</span>
            <strong>4 units · 24 cards</strong>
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
          className="primary-btn pack-sync-btn"
          disabled={syncing || !manifestUrl}
          onClick={() => void handleSyncPacks()}
        >
          <Download size={16} />{" "}
          {syncing ? "Checking for Updates…" : "Check for Lesson Updates"}
        </button>
        {syncStatus && (
          <p
            className={
              syncStatus.kind === "error" ? "error-text pack-status" : "ok-text pack-status"
            }
          >
            {syncStatus.text}
          </p>
        )}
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
