import { getAndroidBridge } from "./updater";

export type HapticKind = "light" | "selection" | "success" | "error";

type BackHandler = () => boolean;

const backStack: BackHandler[] = [];

declare global {
  interface Window {
    __hanziHandleBack?: () => boolean;
  }
}

function ensureGlobalBackHook(): void {
  if (typeof window === "undefined") return;
  if (!window.__hanziHandleBack) {
    window.__hanziHandleBack = () => {
      for (let i = backStack.length - 1; i >= 0; i -= 1) {
        if (backStack[i]()) return true;
      }
      return false;
    };
  }
}

export function registerBackHandler(handler: BackHandler): () => void {
  ensureGlobalBackHook();
  backStack.push(handler);
  return () => {
    const idx = backStack.lastIndexOf(handler);
    if (idx !== -1) backStack.splice(idx, 1);
  };
}

export function triggerHaptic(kind: HapticKind = "light"): void {
  try {
    getAndroidBridge()?.haptic?.(kind);
  } catch {
    // Ignore on platforms without a native haptic bridge.
  }
}
