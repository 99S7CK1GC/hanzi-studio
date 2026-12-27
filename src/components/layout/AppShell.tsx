import type { ReactNode } from "react";
import {
  BarChart3,
  BookOpen,
  Flame,
  Headphones,
  Home,
  Layers,
  Map,
  Moon,
  PenTool,
  Settings,
  Sun,
} from "lucide-react";
import type { AppTab, UserProgress, UserSettings } from "../../types";
import { ProgressRing } from "../ui";

interface AppShellProps {
  tab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  progress: UserProgress | null;
  settings: UserSettings;
  dueCount: number;
  updateAvailable?: boolean;
  onToggleTheme: () => void;
  children: ReactNode;
}

const NAV_ITEMS: { id: AppTab; label: string; shortLabel: string; icon: typeof Home }[] = [
  { id: "home", label: "Home", shortLabel: "Home", icon: Home },
  { id: "path", label: "Learning Path", shortLabel: "Path", icon: Map },
  { id: "stories", label: "Stories", shortLabel: "Read", icon: BookOpen },
  { id: "review", label: "Vocabulary & Review", shortLabel: "Review", icon: Layers },
  { id: "listen", label: "Listen & Speak", shortLabel: "Listen", icon: Headphones },
  { id: "write", label: "Character Writing", shortLabel: "Write", icon: PenTool },
  { id: "progress", label: "Progress", shortLabel: "Stats", icon: BarChart3 },
];

export function AppShell({
  tab,
  onSelectTab,
  progress,
  settings,
  dueCount,
  updateAvailable = false,
  onToggleTheme,
  children,
}: AppShellProps) {
  const isDark = settings.theme === "dark";
  const goalPct = progress
    ? Math.min(100, Math.round((progress.today_xp / Math.max(1, progress.daily_goal_xp)) * 100))
    : 0;

  return (
    <div className="hs-shell">
      <aside className="hs-sidebar" aria-label="Main navigation">
        <button
          type="button"
          className="hs-brand"
          onClick={() => onSelectTab("home")}
        >
          <span className="hs-brand-seal" aria-hidden="true">汉</span>
          <span className="hs-brand-text">
            <strong>Hanzi Studio</strong>
            <small>Mandarin Atelier</small>
          </span>
        </button>

        <nav className="hs-sidebar-nav">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                className={`hs-nav-link ${active ? "hs-nav-link--active" : ""}`}
                onClick={() => onSelectTab(id)}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={18} strokeWidth={active ? 2.2 : 1.9} />
                <span>{label}</span>
                {id === "review" && dueCount > 0 && (
                  <span className="hs-nav-badge">{dueCount}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="hs-sidebar-footer">
          {progress && (
            <div className="hs-sidebar-goal">
              <ProgressRing
                value={progress.today_xp}
                max={progress.daily_goal_xp}
                size={36}
                stroke={3.5}
                label="Daily XP goal progress"
              />
              <div className="hs-sidebar-goal-copy">
                <strong>
                  {progress.today_xp} / {progress.daily_goal_xp} XP
                </strong>
                <span>
                  <Flame size={12} /> {progress.streak_days}d streak · {goalPct}%
                </span>
              </div>
            </div>
          )}

          <button
            type="button"
            className="hs-nav-link hs-nav-link--theme"
            onClick={onToggleTheme}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            aria-pressed={isDark}
          >
            {isDark ? <Sun size={17} strokeWidth={2} /> : <Moon size={17} strokeWidth={2} />}
            <span>{isDark ? "Light mode" : "Dark mode"}</span>
          </button>

          <button
            type="button"
            className={`hs-nav-link hs-nav-link--settings ${
              tab === "settings" ? "hs-nav-link--active" : ""
            }`}
            onClick={() => onSelectTab("settings")}
            aria-current={tab === "settings" ? "page" : undefined}
          >
            <Settings size={18} strokeWidth={tab === "settings" ? 2.2 : 1.9} />
            <span>{settings.display_name ? `${settings.display_name} · Settings` : "Profile & Settings"}</span>
            {updateAvailable && (
              <span className="hs-nav-dot" aria-label="Update available" />
            )}
          </button>
        </div>
      </aside>

      <div className="hs-main-wrap">
        <header className="hs-mobile-header">
          <div className="hs-brand">
            <span className="hs-brand-seal hs-brand-seal--sm" aria-hidden="true">汉</span>
            <strong>Hanzi Studio</strong>
          </div>
          <div className="hs-mobile-stats">
            {progress && (
              <>
                <span className="hs-pill hs-pill--accent">
                  <Flame size={13} /> {progress.streak_days}d
                </span>
                <span className="hs-pill">
                  {progress.today_xp}/{progress.daily_goal_xp}
                </span>
              </>
            )}
            <button
              type="button"
              className="hs-theme-icon-btn"
              onClick={onToggleTheme}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              aria-pressed={isDark}
            >
              {isDark ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          </div>
        </header>

        <main className="hs-content">{children}</main>
      </div>

      <nav className="hs-bottom-nav" aria-label="Mobile navigation">
        {[...NAV_ITEMS.slice(0, 5), { id: "settings" as AppTab, shortLabel: "More", label: "Settings", icon: Settings }].map(
          ({ id, shortLabel, icon: Icon }) => {
            const active = tab === id || (id === "settings" && tab === "progress");
            return (
              <button
                key={id}
                type="button"
                className={`hs-bottom-item ${active ? "hs-bottom-item--active" : ""}`}
                onClick={() => onSelectTab(id)}
              >
                <span className="hs-bottom-icon">
                  <Icon size={19} />
                  {id === "review" && dueCount > 0 && (
                    <span className="hs-bottom-badge">{dueCount > 99 ? "99+" : dueCount}</span>
                  )}
                  {id === "settings" && updateAvailable && (
                    <span className="hs-bottom-dot" aria-label="Update available" />
                  )}
                </span>
                <span>{shortLabel}</span>
              </button>
            );
          },
        )}
      </nav>
    </div>
  );
}
