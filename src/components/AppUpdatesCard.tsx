import { Download, RefreshCw, RotateCw, ShieldCheck } from "lucide-react";
import type { UpdateCheckResult, UpdateStage } from "../lib/updater";
import { formatBytes } from "../lib/updaterCore";
import { Badge, ProgressBar } from "./ui";

export interface AppUpdateState {
  currentVersion: string;
  stage: UpdateStage;
  checkResult: UpdateCheckResult | null;
  message: string | null;
  error: string | null;
  progress: number | null;
  downloadedBytes: number;
  totalBytes: number | null;
  filePath: string | null;
  restartRequired: boolean;
  cachedReady: boolean;
}

interface AppUpdatesCardProps {
  state: AppUpdateState;
  onCheck: () => void;
  onInstall: () => void;
  onRestart: () => void;
}

export function AppUpdatesCard({
  state,
  onCheck,
  onInstall,
  onRestart,
}: AppUpdatesCardProps) {
  const {
    currentVersion,
    stage,
    checkResult,
    message,
    error,
    progress,
    downloadedBytes,
    totalBytes,
    restartRequired,
    cachedReady,
  } = state;

  const isBusy =
    stage === "checking" ||
    stage === "downloading" ||
    stage === "verifying" ||
    stage === "installing";
  const hasUpdate = Boolean(checkResult?.update_available);

  const badgeTone =
    stage === "error"
      ? "warn"
      : restartRequired || stage === "ready_to_restart" || stage === "up_to_date"
        ? "ok"
        : hasUpdate || cachedReady
          ? "accent"
          : "neutral";

  const badgeLabel =
    stage === "ready_to_restart" || restartRequired
      ? "Restart Ready"
      : stage === "permission_required"
        ? "Permission Needed"
        : hasUpdate && checkResult
          ? `v${checkResult.latest_version} available`
          : currentVersion
            ? `v${currentVersion}`
            : "Checking…";

  const showProgress =
    stage === "downloading" || stage === "verifying" || stage === "installing";

  const progressText =
    totalBytes && totalBytes > 0
      ? `${formatBytes(downloadedBytes)} / ${formatBytes(totalBytes)}`
      : downloadedBytes > 0
        ? `${formatBytes(downloadedBytes)} downloaded`
        : "Connecting…";

  return (
    <section className="hs-card">
      <div className="hs-card-head">
        <h3>
          <ShieldCheck size={16} /> App Updates
        </h3>
        <Badge tone={badgeTone}>{badgeLabel}</Badge>
      </div>

      <div className="hs-update-meta">
        <span>
          Installed version:{" "}
          <strong>{currentVersion ? `v${currentVersion}` : "—"}</strong>
        </span>
        {checkResult?.latest_version && (
          <span className="muted">
            Latest release: <strong>v{checkResult.latest_version}</strong>
            {checkResult.asset_size ? ` · ${formatBytes(checkResult.asset_size)}` : ""}
          </span>
        )}
      </div>

      {showProgress && (
        <div className="hs-update-progress">
          {progress !== null ? (
            <ProgressBar
              value={progress}
              max={100}
              tone={stage === "verifying" || stage === "installing" ? "ok" : "accent"}
              size="sm"
              label="App update progress"
            />
          ) : (
            <div className="hs-progress hs-progress--sm" role="progressbar" aria-label="App update progress">
              <div className="hs-progress-fill hs-progress-fill--accent hs-progress-indeterminate" />
            </div>
          )}
          <div className="hs-update-progress-row muted">
            <span>{message || "Updating…"}</span>
            <span>{progress !== null ? `${progress}%` : progressText}</span>
          </div>
        </div>
      )}

      <div className="hs-update-actions">
        {restartRequired || stage === "ready_to_restart" ? (
          <button
            type="button"
            className="hs-btn hs-btn--primary hs-btn--full"
            onClick={onRestart}
          >
            <RotateCw size={15} /> Restart Now
          </button>
        ) : stage === "permission_required" || cachedReady ? (
          <>
            <button
              type="button"
              className="hs-btn hs-btn--primary"
              style={{ flex: 1 }}
              disabled={isBusy}
              onClick={onInstall}
            >
              <Download size={15} /> Install Update
            </button>
            <button
              type="button"
              className="hs-btn hs-btn--secondary"
              disabled={isBusy}
              onClick={onCheck}
              aria-label="Re-check for updates"
            >
              <RefreshCw size={15} />
            </button>
          </>
        ) : hasUpdate && checkResult ? (
          <>
            <button
              type="button"
              className="hs-btn hs-btn--primary"
              style={{ flex: 1 }}
              disabled={isBusy}
              onClick={onInstall}
            >
              <Download size={15} />{" "}
              {isBusy ? "Updating…" : `Update to v${checkResult.latest_version}`}
            </button>
            <button
              type="button"
              className="hs-btn hs-btn--secondary"
              disabled={isBusy}
              onClick={onCheck}
              aria-label="Re-check for updates"
            >
              <RefreshCw size={15} />
            </button>
          </>
        ) : (
          <button
            type="button"
            className="hs-btn hs-btn--secondary hs-btn--full"
            disabled={isBusy}
            onClick={onCheck}
          >
            <RefreshCw size={15} className={stage === "checking" ? "hs-spin" : undefined} />{" "}
            {stage === "checking" ? "Checking GitHub Releases…" : "Check for Updates"}
          </button>
        )}
      </div>

      {!showProgress && error && (
        <p className="error-text" style={{ fontSize: 13, marginTop: 10 }}>
          {error}
        </p>
      )}
      {!showProgress && !error && message && (
        <p
          className={
            stage === "up_to_date" || stage === "ready_to_restart" || stage === "done"
              ? "ok-text"
              : "muted"
          }
          style={{ fontSize: 13, marginTop: 10, wordBreak: "break-word" }}
        >
          {message}
        </p>
      )}
    </section>
  );
}
