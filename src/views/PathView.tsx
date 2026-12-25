import { useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Headphones,
  MessageSquare,
  Play,
  Sparkles,
  Volume2,
} from "lucide-react";
import { speakMandarin } from "../audio";
import { Badge, ProgressBar } from "../components/ui";
import { getUnitImage, getUnitMotif } from "../lib/artwork";
import type {
  ActiveLessonRequest,
  AnalyticsSnapshot,
  Curriculum,
  LessonDef,
  UserProgress,
  UserSettings,
} from "../types";

interface PathViewProps {
  curriculum: Curriculum;
  progress: UserProgress;
  analytics: AnalyticsSnapshot;
  settings: UserSettings;
  initialUnitId?: number;
  onStartLesson: (req: ActiveLessonRequest) => void;
}

type PathFilter = "all" | "active" | "completed";

const cleanTitle = (t: string) => t.replace(/^Unit\s+\d+\s*[·:\-–]\s*/i, "");

function sublessonIcon(kind: string) {
  if (kind === "grammar") return <Sparkles size={17} />;
  if (kind === "dialogue") return <Headphones size={17} />;
  if (kind === "quiz") return <CheckCircle2 size={17} />;
  return <BookOpen size={17} />;
}

export function PathView({
  curriculum,
  progress,
  analytics,
  settings,
  initialUnitId,
  onStartLesson,
}: PathViewProps) {
  const completedUnitSet = useMemo(
    () => new Set(progress.completed_units),
    [progress.completed_units],
  );
  const completedLessonMap = useMemo(() => {
    const map = new Map<string, number>();
    analytics.completed_lessons.forEach((l) => map.set(l.lesson_id, l.best_score));
    return map;
  }, [analytics.completed_lessons]);
  const unitScoreMap = useMemo(() => {
    const map = new Map<number, number>();
    analytics.unit_scores.forEach((s) => map.set(s.unit_id, s.best_score));
    return map;
  }, [analytics.unit_scores]);

  const defaultUnitId =
    initialUnitId ??
    curriculum.units.find((u) => !completedUnitSet.has(u.id))?.id ??
    curriculum.units[0]?.id ??
    1;

  const [selectedId, setSelectedId] = useState<number>(defaultUnitId);
  const [filter, setFilter] = useState<PathFilter>("all");

  const filteredUnits = curriculum.units.filter((u) => {
    const done = completedUnitSet.has(u.id);
    if (filter === "completed") return done;
    if (filter === "active") return !done;
    return true;
  });

  const selectedUnit =
    curriculum.units.find((u) => u.id === selectedId) ?? curriculum.units[0];
  const unitItems = selectedUnit
    ? curriculum.items.filter((v) => v.unit_id === selectedUnit.id)
    : [];
  const unitStrokeChar =
    curriculum.stroke_chars.find((c) => unitItems.some((v) => v.hanzi.includes(c.hanzi))) ??
    curriculum.stroke_chars[0] ??
    null;

  const sublessons: LessonDef[] = selectedUnit?.lesson_plan?.length
    ? selectedUnit.lesson_plan
    : selectedUnit
      ? [
          {
            id: `u${selectedUnit.id}-vocab`,
            kind: "vocab",
            title: "Core Vocabulary",
            subtitle: `${unitItems.length} words with audio`,
            est_minutes: 5,
          },
          {
            id: `u${selectedUnit.id}-quiz`,
            kind: "quiz",
            title: "Unit Mastery Quiz",
            subtitle: "Meaning, listening & recall",
            est_minutes: 6,
          },
        ]
      : [];

  const firstIncompleteId =
    curriculum.units.find((u) => !completedUnitSet.has(u.id))?.id ?? null;

  return (
    <div>
      <header className="hs-page-head">
        <div>
          <div className="hs-eyebrow">Structured Curriculum</div>
          <h1 className="hs-page-title">Learning Path</h1>
          <p className="hs-page-sub">
            {progress.completed_units.length} of {curriculum.units.length} units completed ·{" "}
            {curriculum.items.length} words across HSK 1 progression.
          </p>
        </div>

        <div className="hs-chip-row" role="tablist" aria-label="Filter units">
          {(
            [
              ["all", "All Units"],
              ["active", "In Progress"],
              ["completed", "Completed"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={filter === id}
              className={`hs-chip ${filter === id ? "hs-chip--active" : ""}`}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <div className="hs-card hs-card--tight" style={{ marginBottom: 22 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 13,
            fontWeight: 650,
            marginBottom: 8,
          }}
        >
          <span>Course Completion</span>
          <span>
            {Math.round(
              (progress.completed_units.length / Math.max(1, curriculum.units.length)) * 100,
            )}
            %
          </span>
        </div>
        <ProgressBar
          value={progress.completed_units.length}
          max={Math.max(1, curriculum.units.length)}
          tone="ok"
          size="md"
        />
      </div>

      <div className="path-layout">
        <div className="path-spine" aria-label="Course units">
          {filteredUnits.length === 0 ? (
            <div className="hs-card">
              <p className="muted">No units match this filter yet.</p>
            </div>
          ) : (
            filteredUnits.map((unit) => {
              const done = completedUnitSet.has(unit.id);
              const isCurrent = firstIncompleteId === unit.id;
              const itemsCount = curriculum.items.filter((v) => v.unit_id === unit.id).length;
              const score = unitScoreMap.get(unit.id);
              const lessons = unit.lesson_plan ?? [];
              const doneLessons = lessons.filter((l) => completedLessonMap.has(l.id)).length;
              const thumbSrc = getUnitImage(unit.id);
              const motif = getUnitMotif(unit.id);
              return (
                <button
                  key={unit.id}
                  type="button"
                  className={`path-node ${done ? "path-node--done" : ""} ${
                    isCurrent ? "path-node--current" : ""
                  } ${selectedUnit?.id === unit.id ? "path-node--selected" : ""}`}
                  onClick={() => setSelectedId(unit.id)}
                >
                  <span className="path-node-thumb">
                    {thumbSrc ? (
                      <img
                        src={thumbSrc}
                        alt=""
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                      />
                    ) : (
                      <span
                        className={`unit-motif-plate unit-motif-plate--${motif.tone} unit-motif-plate--thumb`}
                        aria-hidden="true"
                      >
                        <span className="zh unit-motif-zh">{motif.hanzi}</span>
                      </span>
                    )}
                    <span className="path-node-circle">
                      {done ? <CheckCircle2 size={14} /> : unit.id}
                    </span>
                  </span>
                  <span className="path-node-copy">
                    <strong>{cleanTitle(unit.title)}</strong>
                    <span>
                      {unit.subtitle} · {itemsCount} words
                      {lessons.length > 0 ? ` · ${doneLessons}/${lessons.length} lessons` : ""}
                    </span>
                  </span>
                  {done ? (
                    <Badge tone="ok">{score ? `${score}%` : "Done"}</Badge>
                  ) : isCurrent ? (
                    <Badge tone="accent">Current</Badge>
                  ) : (
                    <Badge>{unit.level ?? "HSK 1"}</Badge>
                  )}
                </button>
              );
            })
          )}
        </div>

        {selectedUnit && (() => {
          const bannerSrc = getUnitImage(selectedUnit.id);
          const selectedMotif = getUnitMotif(selectedUnit.id);
          return (
          <aside className="hs-card path-inspector path-inspector--illustrated" aria-label="Unit details">
            <div className="path-inspector-banner">
              {bannerSrc ? (
                <img
                  src={bannerSrc}
                  alt={`Illustration for Unit ${selectedUnit.id}: ${cleanTitle(selectedUnit.title)}`}
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                />
              ) : (
                <div
                  className={`unit-motif-plate unit-motif-plate--${selectedMotif.tone} unit-motif-plate--banner`}
                  aria-hidden="true"
                >
                  <span className="zh unit-motif-zh">{selectedMotif.hanzi}</span>
                </div>
              )}
              <div className="path-inspector-banner-scrim">
                <Badge tone={completedUnitSet.has(selectedUnit.id) ? "ok" : "accent"}>
                  Unit {selectedUnit.id} · {selectedUnit.level ?? "HSK 1"}
                </Badge>
                {selectedUnit.est_minutes && (
                  <Badge>~{selectedUnit.est_minutes} min</Badge>
                )}
              </div>
            </div>
            <div className="path-inspector-body">
            <div>
              <h2 className="display-font" style={{ fontSize: 27 }}>
                {cleanTitle(selectedUnit.title)}
              </h2>
              <p className="muted" style={{ marginTop: 4 }}>
                {selectedUnit.subtitle}
              </p>
            </div>

            {selectedUnit.objectives && selectedUnit.objectives.length > 0 && (
              <div className="inspector-section">
                <h4>Learning Objectives</h4>
                <ul className="inspector-objectives">
                  {selectedUnit.objectives.map((obj, idx) => (
                    <li key={idx}>{obj}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="inspector-section">
              <h4>Lessons in This Unit</h4>
              <div className="sublesson-list">
                {sublessons.map((lesson) => {
                  const best = completedLessonMap.get(lesson.id);
                  const done = best !== undefined;
                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      className={`sublesson-row ${done ? "sublesson-row--done" : ""}`}
                      onClick={() =>
                        onStartLesson({
                          mode: "sublesson",
                          unit: selectedUnit,
                          lessonDef: lesson,
                          items: unitItems,
                          strokeChar: unitStrokeChar,
                          title: `Unit ${selectedUnit.id} · ${lesson.title}`,
                          subtitle: cleanTitle(selectedUnit.title),
                        })
                      }
                    >
                      <span className="sublesson-row-left">
                        <span
                          className={`activity-icon ${
                            done ? "activity-icon--ok" : "activity-icon--accent"
                          }`}
                          style={{ width: 34, height: 34 }}
                        >
                          {sublessonIcon(lesson.kind)}
                        </span>
                        <span>
                          <strong>{lesson.title}</strong>
                          <span>
                            {lesson.subtitle ?? lesson.kind}
                            {lesson.est_minutes ? ` · ${lesson.est_minutes} min` : ""}
                          </span>
                        </span>
                      </span>
                      {done ? (
                        <Badge tone="ok">{best}%</Badge>
                      ) : (
                        <Play size={15} className="muted" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="inspector-section">
              <h4>Vocabulary ({unitItems.length})</h4>
              <div className="vocab-chip-grid">
                {unitItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="vocab-chip"
                    onClick={() => void speakMandarin(item.hanzi, settings.audio_rate)}
                    title={`${item.pinyin} — ${item.meaning}`}
                  >
                    <span className="zh">{item.hanzi}</span>
                    <span className="muted">{item.meaning}</span>
                    <Volume2 size={13} className="muted" />
                  </button>
                ))}
              </div>
            </div>

            {selectedUnit.grammar && selectedUnit.grammar.length > 0 && (
              <div className="inspector-section">
                <h4>Key Grammar</h4>
                {selectedUnit.grammar.map((g) => (
                  <div key={g.id} className="grammar-mini">
                    <strong>{g.title}</strong>
                    <div>
                      <code>{g.pattern}</code>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {selectedUnit.dialogue && (
              <div className="inspector-section">
                <h4>
                  <MessageSquare size={12} style={{ verticalAlign: "middle", marginRight: 5 }} />
                  Dialogue Preview
                </h4>
                <p style={{ fontSize: 13.5, color: "var(--ink-2)" }}>
                  {selectedUnit.dialogue.title} — {selectedUnit.dialogue.lines.length} lines
                </p>
              </div>
            )}

            <button
              type="button"
              className="hs-btn hs-btn--primary hs-btn--full hs-btn--lg"
              onClick={() =>
                onStartLesson({
                  mode: "unit",
                  unit: selectedUnit,
                  items: unitItems,
                  strokeChar: unitStrokeChar,
                  title: `Unit ${selectedUnit.id} · ${cleanTitle(selectedUnit.title)}`,
                  subtitle: selectedUnit.subtitle,
                })
              }
            >
              <Play size={16} fill="currentColor" /> Start Full Unit Session
            </button>
            </div>
          </aside>
          );
        })()}
      </div>
    </div>
  );
}
