import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Flame,
  Play,
  Volume2,
} from "lucide-react";
import { api } from "../api";
import { speakMandarin } from "../audio";
import type {
  Curriculum,
  DailyChallenge,
  StrokeChar,
  Unit,
  UserProgress,
  VocabItem,
} from "../types";
import { StrokeCanvas } from "./StrokeCanvas";
import { ToneHanzi, TonePinyin } from "./ToneText";

interface LearnTabProps {
  curriculum: Curriculum;
  progress: UserProgress;
  dailyChallenge: DailyChallenge | null;
  dailyCompleted: boolean;
  onProgressUpdated: (next: UserProgress) => void;
  onQuickStroke: (char: StrokeChar) => void;
}

type LessonStep =
  | { kind: "intro"; item: VocabItem }
  | { kind: "quiz-meaning"; item: VocabItem; options: string[] }
  | { kind: "quiz-pinyin"; item: VocabItem; options: string[] }
  | { kind: "write"; strokeChar: StrokeChar };

interface ActiveSession {
  mode: "unit" | "daily";
  unit?: Unit;
  title: string;
  steps: LessonStep[];
  index: number;
  correctCount: number;
  quizTotal: number;
  selectedOption: string | null;
  checked: boolean;
  finished: boolean;
  submitting: boolean;
}

function buildChoices(
  correctValue: string,
  pool: string[],
  seedStr: string,
): string[] {
  const uniqueOthers = Array.from(new Set(pool.filter((x) => x !== correctValue)));
  let hash = 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  const picked: string[] = [correctValue];
  let idx = hash;
  while (picked.length < 4 && uniqueOthers.length > 0) {
    const pickIdx = idx % uniqueOthers.length;
    picked.push(uniqueOthers.splice(pickIdx, 1)[0]);
    idx = (idx + 7) >>> 0;
  }
  return picked.sort((a, b) => ((a.length * 13 + hash) % 11) - ((b.length * 13 + hash) % 11));
}

function createSteps(
  items: VocabItem[],
  allItems: VocabItem[],
  strokeChar: StrokeChar | null,
): LessonStep[] {
  const allMeanings = allItems.map((i) => i.meaning);
  const allPinyins = allItems.map((i) => i.pinyin);
  const steps: LessonStep[] = [];

  items.forEach((item) => {
    steps.push({ kind: "intro", item });
    steps.push({
      kind: "quiz-meaning",
      item,
      options: buildChoices(item.meaning, allMeanings, `${item.id}-m`),
    });
  });

  items.slice(0, 3).forEach((item) => {
    steps.push({
      kind: "quiz-pinyin",
      item,
      options: buildChoices(item.pinyin, allPinyins, `${item.id}-p`),
    });
  });

  if (strokeChar) {
    steps.push({ kind: "write", strokeChar });
  }

  return steps;
}

export function LearnTab({
  curriculum,
  progress,
  dailyChallenge,
  dailyCompleted,
  onProgressUpdated,
  onQuickStroke,
}: LearnTabProps) {
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const itemsByUnit = useMemo(() => {
    const map = new Map<number, VocabItem[]>();
    for (const item of curriculum.items) {
      const list = map.get(item.unit_id) ?? [];
      list.push(item);
      map.set(item.unit_id, list);
    }
    return map;
  }, [curriculum.items]);

  const startUnitLesson = (unit: Unit) => {
    const unitItems = itemsByUnit.get(unit.id) ?? [];
    if (unitItems.length === 0) return;

    const matchStroke =
      curriculum.stroke_chars.find((sc) =>
        unitItems.some((it) => it.hanzi.includes(sc.hanzi)),
      ) ?? null;

    const steps = createSteps(unitItems, curriculum.items, matchStroke);
    const quizTotal = steps.filter(
      (s) => s.kind === "quiz-meaning" || s.kind === "quiz-pinyin",
    ).length;

    setErrorMsg(null);
    setSession({
      mode: "unit",
      unit,
      title: unit.title,
      steps,
      index: 0,
      correctCount: 0,
      quizTotal,
      selectedOption: null,
      checked: false,
      finished: false,
      submitting: false,
    });
  };

  const startDailySession = () => {
    if (!dailyChallenge || dailyChallenge.items.length === 0) return;
    const steps = createSteps(
      dailyChallenge.items,
      curriculum.items,
      dailyChallenge.stroke_char,
    );
    const quizTotal = steps.filter(
      (s) => s.kind === "quiz-meaning" || s.kind === "quiz-pinyin",
    ).length;

    setErrorMsg(null);
    setSession({
      mode: "daily",
      title: dailyChallenge.title,
      steps,
      index: 0,
      correctCount: 0,
      quizTotal,
      selectedOption: null,
      checked: false,
      finished: false,
      submitting: false,
    });
  };

  const advanceStep = async (extraCorrect = 0) => {
    if (!session) return;
    const nextCorrect = session.correctCount + extraCorrect;
    const nextIdx = session.index + 1;

    if (nextIdx < session.steps.length) {
      setSession({
        ...session,
        index: nextIdx,
        correctCount: nextCorrect,
        selectedOption: null,
        checked: false,
      });
      return;
    }

    const scorePct =
      session.quizTotal > 0
        ? Math.round((nextCorrect / session.quizTotal) * 100)
        : 100;

    setSession({
      ...session,
      correctCount: nextCorrect,
      finished: true,
      submitting: true,
    });

    try {
      const updated =
        session.mode === "unit" && session.unit
          ? await api.completeLesson(session.unit.id, scorePct)
          : await api.completeDailyChallenge(scorePct);
      onProgressUpdated(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed saving completion");
    } finally {
      setSession((curr) => (curr ? { ...curr, submitting: false } : null));
    }
  };

  if (session) {
    if (session.finished) {
      const scorePct =
        session.quizTotal > 0
          ? Math.round((session.correctCount / session.quizTotal) * 100)
          : 100;
      return (
        <section className="lesson-runner">
          <div className="completion-card">
            <div className="seal-badge">印</div>
            <h2>Lesson Complete</h2>
            <p className="muted">{session.title}</p>
            <div className="completion-stats">
              <div className="stat-box">
                <span className="stat-val">{scorePct}%</span>
                <span className="stat-label">Quiz Accuracy</span>
              </div>
              <div className="stat-box">
                <span className="stat-val">+{Math.round(scorePct / 5) + 30}</span>
                <span className="stat-label">Max XP Bonus</span>
              </div>
            </div>
            {errorMsg && <p className="error-text">{errorMsg}</p>}
            <button
              type="button"
              className="primary-btn"
              disabled={session.submitting}
              onClick={() => setSession(null)}
            >
              {session.submitting ? "Saving to SQLite..." : "Back to Path"}
            </button>
          </div>
        </section>
      );
    }

    const step = session.steps[session.index];
    const pct = Math.round(((session.index + 1) / session.steps.length) * 100);

    return (
      <section className="lesson-runner">
        <div className="runner-topbar">
          <button
            type="button"
            className="icon-btn"
            aria-label="Exit lesson"
            onClick={() => setSession(null)}
          >
            <ArrowLeft size={20} />
          </button>
          <div className="progress-track" aria-label="Lesson progress">
            <div className="progress-fill" style={{ width: `${pct}%` }} />
          </div>
          <span className="runner-counter">
            {session.index + 1}/{session.steps.length}
          </span>
        </div>

        {step.kind === "intro" && (
          <div className="card-stage">
            <span className="eyebrow">New Vocabulary</span>
            <div className="hero-hanzi">
              <ToneHanzi hanzi={step.item.hanzi} tones={step.item.tones} />
            </div>
            <div className="hero-pinyin">
              <TonePinyin text={step.item.pinyin} tones={step.item.tones} />
            </div>
            <p className="hero-meaning">{step.item.meaning}</p>

            <button
              type="button"
              className="audio-pill"
              onClick={() => void speakMandarin(step.item.hanzi)}
            >
              <Volume2 size={18} />
              <span>Listen</span>
            </button>

            <div className="example-box">
              <div className="example-row">
                <div>
                  <div className="example-zh">{step.item.example_zh}</div>
                  <div className="example-py">{step.item.example_py}</div>
                  <div className="example-en">{step.item.example_en}</div>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Listen to example sentence"
                  onClick={() => void speakMandarin(step.item.example_zh)}
                >
                  <Volume2 size={18} />
                </button>
              </div>
            </div>

            <button
              type="button"
              className="primary-btn"
              onClick={() => void advanceStep(0)}
            >
              Continue
            </button>
          </div>
        )}

        {(step.kind === "quiz-meaning" || step.kind === "quiz-pinyin") && (
          <div className="card-stage">
            <span className="eyebrow">
              {step.kind === "quiz-meaning" ? "Choose Meaning" : "Match Pinyin"}
            </span>
            <div className="quiz-prompt">
              {step.kind === "quiz-meaning" ? (
                <>
                  <div className="hero-hanzi">
                    <ToneHanzi hanzi={step.item.hanzi} tones={step.item.tones} />
                  </div>
                  <button
                    type="button"
                    className="audio-pill"
                    onClick={() => void speakMandarin(step.item.hanzi)}
                  >
                    <Volume2 size={18} />
                    <span>Hear Word</span>
                  </button>
                </>
              ) : (
                <>
                  <div className="hero-hanzi">{step.item.hanzi}</div>
                  <p className="hero-meaning">{step.item.meaning}</p>
                </>
              )}
            </div>

            <div className="choice-grid">
              {step.options.map((opt) => {
                const answer =
                  step.kind === "quiz-meaning" ? step.item.meaning : step.item.pinyin;
                const isSelected = session.selectedOption === opt;
                const isRight = opt === answer;
                let cls = "choice-btn";
                if (session.checked) {
                  if (isRight) cls += " choice-btn--correct";
                  else if (isSelected) cls += " choice-btn--wrong";
                } else if (isSelected) {
                  cls += " choice-btn--selected";
                }

                return (
                  <button
                    key={opt}
                    type="button"
                    className={cls}
                    disabled={session.checked}
                    onClick={() =>
                      setSession((curr) =>
                        curr ? { ...curr, selectedOption: opt } : null,
                      )
                    }
                  >
                    {opt}
                  </button>
                );
              })}
            </div>

            {!session.checked ? (
              <button
                type="button"
                className="primary-btn"
                disabled={!session.selectedOption}
                onClick={() => {
                  void speakMandarin(step.item.hanzi);
                  setSession((curr) => (curr ? { ...curr, checked: true } : null));
                }}
              >
                Check Answer
              </button>
            ) : (
              <button
                type="button"
                className="primary-btn"
                onClick={() => {
                  const answer =
                    step.kind === "quiz-meaning"
                      ? step.item.meaning
                      : step.item.pinyin;
                  const gotRight = session.selectedOption === answer ? 1 : 0;
                  void advanceStep(gotRight);
                }}
              >
                Next
              </button>
            )}
          </div>
        )}

        {step.kind === "write" && (
          <div className="card-stage">
            <span className="eyebrow">Stroke Practice</span>
            <StrokeCanvas
              charData={step.strokeChar}
              compact
              onCharComplete={() => {}}
            />
            <button
              type="button"
              className="primary-btn"
              onClick={() => void advanceStep(0)}
            >
              Finish Lesson
            </button>
          </div>
        )}
      </section>
    );
  }

  return (
    <div className="tab-stack">
      {dailyChallenge && (
        <section className="daily-card">
          <div className="daily-head">
            <div>
              <span className="eyebrow eyebrow--accent">
                <Calendar size={14} /> Daily Mix
              </span>
              <h2>{dailyChallenge.date}</h2>
              <p className="muted">
                {dailyChallenge.items.length} words
                {dailyChallenge.stroke_char
                  ? ` · Write ${dailyChallenge.stroke_char.hanzi}`
                  : ""}
              </p>
            </div>
            <div className="xp-pill">
              <Flame size={15} /> +{dailyChallenge.bonus_xp} XP
            </div>
          </div>

          <button
            type="button"
            className={`primary-btn ${dailyCompleted ? "primary-btn--subtle" : ""}`}
            onClick={startDailySession}
          >
            {dailyCompleted ? "Replay Daily Mix" : "Start Daily Mix"}
          </button>
        </section>
      )}

      <section>
        <div className="section-heading">
          <h3>HSK 1 Curriculum</h3>
          <span className="muted">{curriculum.items.length} words</span>
        </div>

        <div className="unit-list">
          {curriculum.units.map((unit) => {
            const unitItems = itemsByUnit.get(unit.id) ?? [];
            const isDone = progress.completed_units.includes(unit.id);
            const previewChars = unitItems.slice(0, 4).map((i) => i.hanzi).join(" · ");

            return (
              <article key={unit.id} className="unit-card">
                <div className="unit-top">
                  <div>
                    <div className="unit-title-row">
                      <h4>{unit.title}</h4>
                      {isDone && (
                        <span className="done-badge">
                          <CheckCircle2 size={15} /> Done
                        </span>
                      )}
                    </div>
                    <p className="muted">{unit.subtitle}</p>
                  </div>
                </div>
                <div className="unit-preview">{previewChars}</div>
                <div className="unit-footer">
                  <span className="chip">{unitItems.length} words</span>
                  <button
                    type="button"
                    className="action-btn"
                    onClick={() => startUnitLesson(unit)}
                  >
                    <Play size={15} />
                    <span>{isDone ? "Review Unit" : "Start Lesson"}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {curriculum.stroke_chars.length > 0 && (
        <section>
          <div className="section-heading">
            <h3>Quick Character Drills</h3>
            <span className="muted">{curriculum.stroke_chars.length} hanzi</span>
          </div>
          <div className="hanzi-pill-row">
            {curriculum.stroke_chars.map((sc) => (
              <button
                key={sc.hanzi}
                type="button"
                className="hanzi-mini-pill"
                onClick={() => onQuickStroke(sc)}
              >
                <span className="hanzi-mini-char">{sc.hanzi}</span>
                <span className="hanzi-mini-py">{sc.pinyin}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
