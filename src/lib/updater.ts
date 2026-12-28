import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { isNewerVersion } from "./updaterCore";

export const UPDATE_EVENT_NAME = "hanzi:update";

export type UpdateStage =
  | "idle"
  | "checking"
  | "up_to_date"
  | "available"
  | "downloading"
  | "verifying"
  | "installing"
  | "permission_required"
  | "ready_to_restart"
  | "done"
  | "error";

export interface UpdateCheckResult {
  current_version: string;
  latest_version: string;
  update_available: boolean;
  release_url: string;
  release_notes: string;
  asset_name?: string | null;
  asset_url?: string | null;
  asset_size?: number | null;
  sha256?: string | null;
  install_mode: "appimage" | "deb" | "apk" | "unsupported" | string;
  platform: "linux" | "android" | string;
  message?: string | null;
}

export interface UpdateProgressEvent {
  type?: "check_result" | "progress";
  stage: UpdateStage;
  progress?: number | null;
  downloaded_bytes?: number;
  total_bytes?: number | null;
  message: string;
  file_path?: string | null;
  restart_required?: boolean;
  result?: UpdateCheckResult;
}

export interface UpdateInstallResult {
  status: "ready_to_restart" | "installed" | "downloaded" | "permission_required" | string;
  message: string;
  file_path?: string | null;
  restart_required: boolean;
}

interface AndroidUpdaterBridge {
  checkForUpdate: (currentVersion: string) => void;
  installUpdate: (currentVersion: string) => void;
  installCachedUpdate?: () => void;
  hasCachedVerifiedUpdate?: (currentVersion: string) => boolean;
  setSystemBarsTheme?: (isDark: boolean) => void;
  haptic?: (kind: string) => void;
}

declare global {
  interface Window {
    HanziStudioUpdater?: AndroidUpdaterBridge;
  }
}

export function getAndroidBridge(): AndroidUpdaterBridge | null {
  if (typeof window === "undefined") return null;
  return window.HanziStudioUpdater ?? null;
}

export function isAndroidUpdater(): boolean {
  return getAndroidBridge() !== null;
}

export async function getAppVersion(): Promise<string> {
  return invoke<string>("app_version");
}

export async function checkForAppUpdate(currentVersion?: string): Promise<UpdateCheckResult> {
  const bridge = getAndroidBridge();
  if (bridge) {
    const version = currentVersion ?? (await getAppVersion());
    return new Promise<UpdateCheckResult>((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        window.removeEventListener(UPDATE_EVENT_NAME, onEvent);
        reject(new Error("Timed out checking for updates."));
      }, 30_000);

      const onEvent = (ev: Event) => {
        const detail = (ev as CustomEvent<UpdateProgressEvent>).detail;
        if (!detail) return;
        if (detail.type === "check_result" && detail.result) {
          window.clearTimeout(timeout);
          window.removeEventListener(UPDATE_EVENT_NAME, onEvent);
          const normalized = detail.result;
          resolve({
            ...normalized,
            update_available:
              normalized.update_available ||
              isNewerVersion(version, normalized.latest_version),
          });
        } else if (detail.stage === "error") {
          window.clearTimeout(timeout);
          window.removeEventListener(UPDATE_EVENT_NAME, onEvent);
          reject(new Error(detail.message || "Update check failed."));
        }
      };

      window.addEventListener(UPDATE_EVENT_NAME, onEvent);
      bridge.checkForUpdate(version);
    });
  }
  return invoke<UpdateCheckResult>("update_check");
}

export async function installAppUpdate(currentVersion?: string): Promise<UpdateInstallResult> {
  const bridge = getAndroidBridge();
  if (bridge) {
    const version = currentVersion ?? (await getAppVersion());
    return new Promise<UpdateInstallResult>((resolve, reject) => {
      const onEvent = (ev: Event) => {
        const detail = (ev as CustomEvent<UpdateProgressEvent>).detail;
        if (!detail) return;
        if (detail.stage === "permission_required") {
          window.removeEventListener(UPDATE_EVENT_NAME, onEvent);
          resolve({
            status: "permission_required",
            message: detail.message,
            file_path: detail.file_path ?? null,
            restart_required: false,
          });
        } else if (detail.stage === "done") {
          window.removeEventListener(UPDATE_EVENT_NAME, onEvent);
          resolve({
            status: "downloaded",
            message: detail.message,
            file_path: detail.file_path ?? null,
            restart_required: false,
          });
        } else if (detail.stage === "up_to_date") {
          window.removeEventListener(UPDATE_EVENT_NAME, onEvent);
          resolve({
            status: "downloaded",
            message: detail.message,
            file_path: null,
            restart_required: false,
          });
        } else if (detail.stage === "error") {
          window.removeEventListener(UPDATE_EVENT_NAME, onEvent);
          reject(new Error(detail.message || "Android update failed."));
        }
      };
      window.addEventListener(UPDATE_EVENT_NAME, onEvent);
      bridge.installUpdate(version);
    });
  }
  return invoke<UpdateInstallResult>("update_install");
}

export async function installCachedAndroidUpdate(): Promise<UpdateInstallResult> {
  const bridge = getAndroidBridge();
  if (!bridge?.installCachedUpdate) {
    throw new Error("Cached Android installer is unavailable.");
  }
  return new Promise<UpdateInstallResult>((resolve, reject) => {
    const onEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<UpdateProgressEvent>).detail;
      if (!detail) return;
      if (detail.stage === "permission_required") {
        window.removeEventListener(UPDATE_EVENT_NAME, onEvent);
        resolve({
          status: "permission_required",
          message: detail.message,
          file_path: detail.file_path ?? null,
          restart_required: false,
        });
      } else if (detail.stage === "done") {
        window.removeEventListener(UPDATE_EVENT_NAME, onEvent);
        resolve({
          status: "downloaded",
          message: detail.message,
          file_path: detail.file_path ?? null,
          restart_required: false,
        });
      } else if (detail.stage === "error") {
        window.removeEventListener(UPDATE_EVENT_NAME, onEvent);
        reject(new Error(detail.message || "Could not launch APK installer."));
      }
    };
    window.addEventListener(UPDATE_EVENT_NAME, onEvent);
    bridge.installCachedUpdate!();
  });
}

export function hasCachedAndroidUpdate(currentVersion: string): boolean {
  const bridge = getAndroidBridge();
  if (!bridge?.hasCachedVerifiedUpdate) return false;
  try {
    return bridge.hasCachedVerifiedUpdate(currentVersion);
  } catch {
    return false;
  }
}

export async function restartApp(): Promise<void> {
  await invoke("update_restart");
}

export function subscribeToUpdateEvents(
  handler: (event: UpdateProgressEvent) => void,
): () => void {
  let active = true;
  let unlistenTauri: (() => void) | null = null;

  const onWindowEvent = (ev: Event) => {
    if (!active) return;
    const detail = (ev as CustomEvent<UpdateProgressEvent>).detail;
    if (detail) handler(detail);
  };
  window.addEventListener(UPDATE_EVENT_NAME, onWindowEvent);

  if (!isAndroidUpdater()) {
    void listen<UpdateProgressEvent>(UPDATE_EVENT_NAME, (event) => {
      if (!active) return;
      if (event.payload) handler(event.payload);
    })
      .then((unlisten) => {
        if (!active) {
          unlisten();
        } else {
          unlistenTauri = unlisten;
        }
      })
      .catch(() => {});
  }

  return () => {
    active = false;
    window.removeEventListener(UPDATE_EVENT_NAME, onWindowEvent);
    if (unlistenTauri) unlistenTauri();
  };
}
