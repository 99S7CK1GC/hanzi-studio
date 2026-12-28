import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  RotateCcw,
  Trophy,
  X,
} from "lucide-react";
import { api } from "../api";
import { speakMandarin } from "../audio";
import { StrokeCanvas } from "../components/StrokeCanvas";
import { ToneHanzi, TonePinyin } from "../components/ToneText";
import { AudioButton, Badge, ProgressBar } from "../components/ui";
import { buildExercises, type Exercise } from "../lib/lessonBuilder";
import { triggerHaptic } from "../lib/native";
import type {
  ActiveLessonRequest,
  Curriculum,
  ExerciseStat,
  UserSettings,
} from "../types";

interface LessonRunnerProps {
  request: ActiveLessonRequest;
  curriculum: Curriculum;
  settings: UserSettings;
  onExit: () => void;
  onComplete: () => void;
}

const SPEED_OPTIONS = [0.6, 0.8, 0.9, 1.0];

function seededOrder<T>(arr: T[], seed: string): T[] {
  const out = [...arr];
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0;
  }
  for (let i = out.length - 1; i > 0; i -= 1) {
    h = (h * 1664525 + 1013904223) >>> 0;
    const j = h % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function LessonRunner({
  request,
  curriculum,
  settings,
  onExit,
  onComplete,
}: LessonRunnerProps) {
  const exercises = useMemo(
    () => buildExercises(request, curriculum),
    [request, curriculum],
  );
  const startTimeRef = useRef<number>(Date.now());

  const [step, setStep] = useState(0);
  const [speed, setSpeed] = useState(settings.audio_rate || 0.9);
  const [showPinyin, setShowPinyin] = useState(settings.show_pinyin_hints);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [checked, setChecked] = useState<null | { ok: boolean; title: string; detail: string }>(
    null,
  );
  const [finished, setFinished] = useState(false);
  const [saving, setSaving] = useState(false);

  // Match-pairs state
  const [matchLeft, setMatchLeft] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [wrongPair, setWrongPair] = useState<{ left: string; right: string } | null>(null);
  const [matchMistakes, setMatchMistakes] = useState(0);

  // Sentence-builder state
  const [pickedTileIndices, setPickedTileIndices] = useState<number[]>([]);

  // Dialogue comprehension state
  const [dialogueChoice, setDialogueChoice] = useState<number | null>(null);

  // Writing state
  const [strokeScore, setStrokeScore] = useState<number | null>(null);

  // Analytics accumulators
  const [kindStats, setKindStats] = useState<Record<string, { attempts: number; correct: number }>>(
    {},
  );
  const [totalScoreCorrect, setTotalScoreCorrect] = useState(0);
  const [totalScorePossible, setTotalScorePossible] = useState(0);
  const [finalStats, setFinalStats] = useState<{
    scorePct: number;
    durationSecs: number;
  } | null>(null);

  const current: Exercise | undefined = exercises[step];

  const resetStepState = useCallback(() => {
    setSelectedOpt(null);
    setChecked(null);
    setMatchLeft(null);
    setMatchedIds([]);
    setWrongPair(null);
    setMatchMistakes(0);
    setPickedTileIndices([]);
    setDialogueChoice(null);
    setStrokeScore(null);
  }, []);

  const recordOutcome = useCallback((kind: string, ok: boolean) => {
    triggerHaptic(ok ? "success" : "error");
    setTotalScorePossible((p) => p + 1);
    if (ok) setTotalScoreCorrect((c) => c + 1);
    setKindStats((prev) => {
      const cur = prev[kind] ?? { attempts: 0, correct: 0 };
      return {
        ...prev,
        [kind]: { attempts: cur.attempts + 1, correct: cur.correct + (ok ? 1 : 0) },
      };
    });
  }, []);

  // Auto-play listening prompts when entering the step
  useEffect(() => {
    if (!current || finished) return;
    if (current.kind === "listen-choose" || current.kind === "tone-id") {
      const t = window.setTimeout(() => {
        void speakMandarin(current.audioText, speed);
      }, 220);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [current, finished, speed]);

  const finishLesson = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    const durationSecs = Math.max(5, Math.round((Date.now() - startTimeRef.current) / 1000));
    const scorePct =
      totalScorePossible > 0
        ? Math.round((totalScoreCorrect / totalScorePossible) * 100)
        : 100;
    const breakdown: ExerciseStat[] = Object.entries(kindStats).map(([kind, s]) => ({
      kind,
      attempts: s.attempts,
      correct: s.correct,
    }));

    try {
      await api.recordStudySession({
        mode: request.mode === "daily" ? "daily" : "lesson",
        unitId: request.unit?.id,
        durationSecs,
        itemsSeen: request.items.length,
        correctCount: totalScoreCorrect,
        totalCount: totalScorePossible,
        exerciseBreakdown: breakdown,
      });

      if (request.mode === "daily") {
        await api.completeDailyChallenge(scorePct);
      } else if (request.mode === "sublesson" && request.lessonDef && request.unit) {
        await api.completeSublesson(request.lessonDef.id, request.unit.id, scorePct);
      } else if (request.mode === "unit" && request.unit) {
        await api.completeLesson(request.unit.id, scorePct);
      }
    } catch {
      // Keep UI responsive even if persistence reports an error
    } finally {
      setFinalStats({ scorePct, durationSecs });
      setFinished(true);
      setSaving(false);
    }
  }, [saving, totalScoreCorrect, totalScorePossible, kindStats, request]);

  const handleNext = useCallback(() => {
    if (step + 1 >= exercises.length) {
      void finishLesson();
    } else {
      resetStepState();
      setStep((s) => s + 1);
    }
  }, [step, exercises.length, finishLesson, resetStepState]);

  const handleCheckMcq = useCallback(() => {
    if (!current || selectedOpt === null) return;
    if (
      current.kind !== "quiz-meaning" &&
      current.kind !== "quiz-pinyin" &&
      current.kind !== "listen-choose" &&
      current.kind !== "tone-id" &&
      current.kind !== "fill-blank"
    ) {
      return;
    }
    const chosen = current.options[selectedOpt];
    const ok = Boolean(chosen?.correct);
    recordOutcome(current.kind, ok);
    setChecked({
      ok,
      title: ok ? "Correct!" : "Not quite",
      detail: ok ? current.explanation : `Answer: ${current.answerLabel}. ${current.explanation}`,
    });
  }, [current, selectedOpt, recordOutcome]);

  const handleCheckSentence = useCallback(() => {
    if (!current || current.kind !== "build-sentence") return;
    const built = pickedTileIndices.map((idx) => current.tiles[idx]).join("");
    const expected = current.target.join("");
    const ok = built === expected;
    recordOutcome("build-sentence", ok);
    setChecked({
      ok,
      title: ok ? "Spot on!" : "Word order mismatch",
      detail: current.explanation,
    });
  }, [current, pickedTileIndices, recordOutcome]);

  const handleCheckDialogue = useCallback(() => {
    if (!current || current.kind !== "dialogue") return;
    const dl = current.dialogue;
    if (typeof dl.answer_idx !== "number" || dialogueChoice === null) return;
    const ok = dialogueChoice === dl.answer_idx;
    recordOutcome("dialogue", ok);
    setChecked({
      ok,
      title: ok ? "Comprehension verified!" : "Listen again closely",
      detail: `Correct: ${dl.choices?.[dl.answer_idx] ?? ""}`,
    });
  }, [current, dialogueChoice, recordOutcome]);

  const handleMatchRight = (rightId: string) => {
    if (!current || current.kind !== "match-pairs" || !matchLeft) return;
    if (matchedIds.includes(rightId)) return;
    if (matchLeft === rightId) {
      const next = [...matchedIds, rightId];
      setMatchedIds(next);
      setMatchLeft(null);
      if (next.length === current.pairs.length) {
        const ok = matchMistakes <= 1;
        recordOutcome("match-pairs", ok);
        setChecked({
          ok: true,
          title: matchMistakes === 0 ? "All pairs matched cleanly!" : "All pairs matched!",
          detail:
            matchMistakes === 0
              ? "Zero mistakes on this set."
              : `${matchMistakes} miss${matchMistakes === 1 ? "" : "es"} along the way.`,
        });
      }
    } else {
      setMatchMistakes((m) => m + 1);
      setWrongPair({ left: matchLeft, right: rightId });
      window.setTimeout(() => {
        setWrongPair(null);
        setMatchLeft(null);
      }, 420);
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    if (finished || !current) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const isMcq =
        current.kind === "quiz-meaning" ||
        current.kind === "quiz-pinyin" ||
        current.kind === "listen-choose" ||
        current.kind === "tone-id" ||
        current.kind === "fill-blank";
      if (isMcq && !checked && ["1", "2", "3", "4"].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (idx < current.options.length) setSelectedOpt(idx);
      } else if (e.key === "Enter") {
        if (checked || current.kind === "intro" || current.kind === "grammar" || (current.kind === "dialogue" && typeof current.dialogue.answer_idx !== "number")) {
          handleNext();
        } else if (isMcq && selectedOpt !== null) {
          handleCheckMcq();
        } else if (current.kind === "build-sentence" && pickedTileIndices.length > 0) {
          handleCheckSentence();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [finished, current, checked, selectedOpt, pickedTileIndices.length, handleNext, handleCheckMcq, handleCheckSentence]);

  const shuffledRightPairs = useMemo(() => {
    if (!current || current.kind !== "match-pairs") return [];
    return seededOrder(current.pairs, current.id);
  }, [current]);

  if (finished && finalStats) {
    const mins = Math.floor(finalStats.durationSecs / 60);
    const secs = finalStats.durationSecs % 60;
    return (
      <div className="runner-shell">
        <div className="runner-stage">
          <div className="ex-card runner-summary">
            <div className="hs-empty-icon" style={{ width: 64, height: 64 }}>
              <Trophy size={30} />
            </div>
            <Badge tone="ok">Session Saved</Badge>
            <h1 className="hs-page-title">Session Complete!</h1>
            <p className="muted" style={{ maxWidth: 420 }}>
              {request.title} logged to your study history and spaced-repetition analytics.
            </p>
            <div className="runner-summary-stats">
              <div className="runner-summary-box">
                <strong>{finalStats.scorePct}%</strong>
                <span>Accuracy</span>
              </div>
              <div className="runner-summary-box">
                <strong>
                  {mins}:{String(secs).padStart(2, "0")}
                </strong>
                <span>Time Spent</span>
              </div>
              <div className="runner-summary-box">
                <strong>{request.items.length}</strong>
                <span>Words Practiced</span>
              </div>
            </div>
            <button
              type="button"
              className="hs-btn hs-btn--primary hs-btn--lg"
              onClick={onComplete}
            >
              Return to Studio
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!current) {
    return (
      <div className="hs-boot">
        <p className="muted">No exercises available for this selection.</p>
        <button type="button" className="hs-btn hs-btn--secondary" onClick={onExit}>
          Go Back
        </button>
      </div>
    );
  }

  const isMcq =
    current.kind === "quiz-meaning" ||
    current.kind === "quiz-pinyin" ||
    current.kind === "listen-choose" ||
    current.kind === "tone-id" ||
    current.kind === "fill-blank";

  const canSkipToNext =
    current.kind === "intro" ||
    current.kind === "grammar" ||
    (current.kind === "dialogue" && typeof current.dialogue.answer_idx !== "number") ||
    (current.kind === "write" && strokeScore !== null);

  return (
    <div className="runner-shell">
      <header className="runner-topbar">
        <div className="runner-topbar-inner">
          <button
            type="button"
            className="hs-icon-btn"
            onClick={onExit}
            aria-label="Exit lesson"
          >
            <X size={18} />
          </button>

          <div className="runner-progress-wrap">
            <div className="runner-progress-meta">
              <span>{request.title}</span>
              <span>
                {step + 1} / {exercises.length}
              </span>
            </div>
            <ProgressBar
              value={step + (checked ? 1 : 0.25)}
              max={exercises.length}
              tone="accent"
              size="sm"
              label="Lesson progress"
            />
          </div>

          <div className="runner-controls">
            <button
              type="button"
              className="hs-chip"
              onClick={() => {
                const idx = SPEED_OPTIONS.indexOf(speed);
                setSpeed(SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length]);
              }}
              title="Cycle audio speed"
            >
              {speed.toFixed(1)}×
            </button>
            <button
              type="button"
              className="hs-icon-btn"
              onClick={() => setShowPinyin((v) => !v)}
              aria-label={showPinyin ? "Hide pinyin hints" : "Show pinyin hints"}
              title={showPinyin ? "Hide pinyin hints" : "Show pinyin hints"}
            >
              {showPinyin ? <Eye size={17} /> : <EyeOff size={17} />}
            </button>
          </div>
        </div>
      </header>

      <main className="runner-stage">
        {current.kind === "intro" && (
          <section className="ex-card">
            <div className="ex-kicker">
              <Badge tone="accent">New Word</Badge>
              {current.item.part_of_speech && <Badge>{current.item.part_of_speech}</Badge>}
            </div>
            <div className="ex-intro-hero">
              <div className="ex-intro-hanzi">
                <ToneHanzi
                  hanzi={current.item.hanzi}
                  tones={current.item.tones}
                  enabled={settings.show_tone_colors}
                />
              </div>
              <div className="ex-intro-pinyin">
                <TonePinyin
                  text={current.item.pinyin}
                  tones={current.item.tones}
                  enabled={settings.show_tone_colors}
                />
              </div>
              <div className="ex-intro-meaning">{current.item.meaning}</div>
              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                <AudioButton
                  label="Normal"
                  speedLabel={`${speed.toFixed(1)}×`}
                  onClick={() => void speakMandarin(current.item.hanzi, speed)}
                />
                <AudioButton
                  label="Slow"
                  speedLabel="0.6×"
                  onClick={() => void speakMandarin(current.item.hanzi, 0.6)}
                />
              </div>
            </div>

            <div className="ex-example-box">
              <div>
                <div className="ex-example-zh">{current.item.example_zh}</div>
                {showPinyin && (
                  <div className="muted" style={{ fontSize: 13.5, marginTop: 2 }}>
                    {current.item.example_py}
                  </div>
                )}
                <div style={{ fontSize: 14, color: "var(--ink-2)", marginTop: 2 }}>
                  {current.item.example_en}
                </div>
              </div>
              <AudioButton
                compact
                label="Play example sentence"
                onClick={() => void speakMandarin(current.item.example_zh, speed)}
              />
            </div>

            {current.item.note && (
              <div className="ex-note-box">
                <strong>Tip:</strong> {current.item.note}
              </div>
            )}
          </section>
        )}

        {current.kind === "grammar" && (
          <section className="ex-card">
            <div className="ex-kicker">
              <Badge tone="info">Grammar Note</Badge>
            </div>
            <h2 className="ex-prompt">{current.point.title}</h2>
            <div className="ex-pattern-box">{current.point.pattern}</div>
            <p style={{ color: "var(--ink-2)", fontSize: 15 }}>{current.point.explanation}</p>
            <div className="ex-grammar-examples">
              {current.point.examples.map((ex, i) => (
                <div key={i} className="ex-grammar-example">
                  <div>
                    <div className="zh" style={{ fontSize: 19, fontWeight: 600 }}>
                      {ex.zh}
                    </div>
                    {showPinyin && (
                      <div className="muted" style={{ fontSize: 13 }}>
                        {ex.py}
                      </div>
                    )}
                    <div style={{ fontSize: 13.5 }}>{ex.en}</div>
                  </div>
                  <AudioButton
                    compact
                    label="Play example"
                    onClick={() => void speakMandarin(ex.zh, speed)}
                  />
                </div>
              ))}
            </div>
            {current.point.common_mistake && (
              <div className="ex-note-box">
                <strong>Common mistake:</strong> {current.point.common_mistake}
              </div>
            )}
          </section>
        )}

        {current.kind === "dialogue" && (
          <section className="ex-card">
            <div className="ex-kicker">
              <Badge tone="info">Dialogue</Badge>
              <span className="muted" style={{ fontSize: 13 }}>
                {current.dialogue.context ?? "Read & listen"}
              </span>
            </div>
            <h2 className="ex-prompt">{current.dialogue.title}</h2>
            <div className="dialogue-list">
              {current.dialogue.lines.map((line, i) => (
                <div
                  key={i}
                  className={`dialogue-row ${i % 2 === 1 ? "dialogue-row--b" : ""}`}
                >
                  <span className="dialogue-avatar">{line.speaker.slice(0, 1)}</span>
                  <div className="dialogue-bubble">
                    <div className="dialogue-bubble-top">
                      <span className="dialogue-speaker">
                        {line.speaker}
                        {line.role ? ` · ${line.role}` : ""}
                      </span>
                      <AudioButton
                        compact
                        label={`Play ${line.speaker}'s line`}
                        onClick={() => void speakMandarin(line.zh, speed)}
                      />
                    </div>
                    <span className="zh" style={{ fontSize: 19, fontWeight: 600 }}>
                      {line.zh}
                    </span>
                    {showPinyin && (
                      <span className="muted" style={{ fontSize: 13 }}>
                        {line.py}
                      </span>
                    )}
                    <span style={{ fontSize: 13.5, color: "var(--ink-2)" }}>{line.en}</span>
                  </div>
                </div>
              ))}
            </div>

            {current.dialogue.question && current.dialogue.choices && (
              <div style={{ paddingTop: 12, borderTop: "1px solid var(--border)" }}>
                <p style={{ fontWeight: 650, marginBottom: 10 }}>
                  Comprehension: {current.dialogue.question}
                </p>
                <div className="ex-options ex-options--single">
                  {current.dialogue.choices.map((ch, idx) => {
                    const isPicked = dialogueChoice === idx;
                    const isCorrect = checked && idx === current.dialogue.answer_idx;
                    const isWrong = checked && isPicked && !isCorrect;
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={Boolean(checked)}
                        className={`ex-option ${
                          isCorrect
                            ? "ex-option--correct"
                            : isWrong
                              ? "ex-option--wrong"
                              : isPicked
                                ? "ex-option--selected"
                                : ""
                        }`}
                        onClick={() => setDialogueChoice(idx)}
                      >
                        <span className="ex-option-key">{idx + 1}</span>
                        <span>{ch}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        )}

        {isMcq && (
          <section className="ex-card">
            <div className="ex-kicker">
              <Badge tone="accent">
                {current.kind === "listen-choose"
                  ? "Listening"
                  : current.kind === "tone-id"
                    ? "Tone ID"
                    : current.kind === "fill-blank"
                      ? "Fill Blank"
                      : "Quiz"}
              </Badge>
              <span className="muted" style={{ fontSize: 12 }}>
                Keys 1–4 · Enter
              </span>
            </div>
            <h2 className="ex-prompt">{current.prompt}</h2>

            <div className="ex-question-focus">
              {current.kind === "listen-choose" ? (
                <div style={{ display: "flex", gap: 10, padding: "12px 0" }}>
                  <AudioButton
                    label="Play Audio"
                    speedLabel={`${speed.toFixed(1)}×`}
                    onClick={() => void speakMandarin(current.audioText, speed)}
                  />
                  <AudioButton
                    label="Slow"
                    speedLabel="0.6×"
                    onClick={() => void speakMandarin(current.audioText, 0.6)}
                  />
                </div>
              ) : current.kind === "fill-blank" ? (
                <>
                  <div className="zh" style={{ fontSize: 28, fontWeight: 700 }}>
                    {current.maskedSentence}
                  </div>
                  {current.focusPy && (
                    <span className="muted" style={{ fontSize: 14 }}>
                      {current.focusPy}
                    </span>
                  )}
                </>
              ) : current.focusZh ? (
                <>
                  <div className="ex-focus-zh">
                    {current.tones && current.kind !== "tone-id" ? (
                      <ToneHanzi
                        hanzi={current.focusZh}
                        tones={current.tones}
                        enabled={settings.show_tone_colors}
                      />
                    ) : (
                      current.focusZh
                    )}
                  </div>
                  {showPinyin && current.focusPy && current.kind !== "tone-id" && (
                    <span className="muted" style={{ fontSize: 17, fontWeight: 600 }}>
                      {current.focusPy}
                    </span>
                  )}
                  <AudioButton
                    label="Listen"
                    speedLabel={`${speed.toFixed(1)}×`}
                    onClick={() => void speakMandarin(current.audioText, speed)}
                  />
                </>
              ) : (
                <AudioButton
                  label="Hear pronunciation"
                  speedLabel={`${speed.toFixed(1)}×`}
                  onClick={() => void speakMandarin(current.audioText, speed)}
                />
              )}
            </div>

            <div
              className={`ex-options ${
                current.kind === "tone-id" ? "ex-options--single" : ""
              }`}
            >
              {current.options.map((opt, idx) => {
                const picked = selectedOpt === idx;
                const showCorrect = checked && opt.correct;
                const showWrong = checked && picked && !opt.correct;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={Boolean(checked)}
                    className={`ex-option ${
                      showCorrect
                        ? "ex-option--correct"
                        : showWrong
                          ? "ex-option--wrong"
                          : picked
                            ? "ex-option--selected"
                            : ""
                    }`}
                    onClick={() => setSelectedOpt(idx)}
                  >
                    <span className="ex-option-key">{idx + 1}</span>
                    <span style={{ display: "flex", flexDirection: "column" }}>
                      <strong>{opt.label}</strong>
                      {opt.sub && (showPinyin || current.kind !== "quiz-pinyin" || checked) && (
                        <span className="zh muted" style={{ fontSize: 13.5, fontWeight: 500 }}>
                          {opt.sub}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {current.kind === "match-pairs" && (
          <section className="ex-card">
            <div className="ex-kicker">
              <Badge tone="accent">Match Pairs</Badge>
              <span className="muted" style={{ fontSize: 12.5 }}>
                {matchedIds.length} / {current.pairs.length} matched
              </span>
            </div>
            <h2 className="ex-prompt">{current.prompt}</h2>
            <div className="match-grid">
              <div className="match-col">
                {current.pairs.map((p) => {
                  const done = matchedIds.includes(p.id);
                  const sel = matchLeft === p.id;
                  const wrong = wrongPair?.left === p.id;
                  return (
                    <button
                      key={`l-${p.id}`}
                      type="button"
                      disabled={done}
                      className={`match-tile zh ${done ? "match-tile--matched" : ""} ${
                        sel ? "match-tile--selected" : ""
                      } ${wrong ? "match-tile--wrong" : ""}`}
                      onClick={() => {
                        setMatchLeft(p.id);
                        void speakMandarin(p.zh, speed);
                      }}
                    >
                      {p.zh}
                    </button>
                  );
                })}
              </div>
              <div className="match-col">
                {shuffledRightPairs.map((p) => {
                  const done = matchedIds.includes(p.id);
                  const wrong = wrongPair?.right === p.id;
                  return (
                    <button
                      key={`r-${p.id}`}
                      type="button"
                      disabled={done}
                      className={`match-tile ${done ? "match-tile--matched" : ""} ${
                        wrong ? "match-tile--wrong" : ""
                      }`}
                      onClick={() => handleMatchRight(p.id)}
                    >
                      {p.meaning}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {current.kind === "build-sentence" && (
          <section className="ex-card">
            <div className="ex-kicker">
              <Badge tone="accent">Sentence Order</Badge>
              <button
                type="button"
                className="text-btn"
                onClick={() => setPickedTileIndices([])}
                disabled={Boolean(checked)}
              >
                <RotateCcw size={13} style={{ verticalAlign: "middle" }} /> Clear
              </button>
            </div>
            <h2 className="ex-prompt">{current.prompt}</h2>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <p style={{ fontSize: 17, fontWeight: 600 }}>{current.english}</p>
              <AudioButton
                label="Hint audio"
                onClick={() => void speakMandarin(current.audioText, speed)}
              />
            </div>

            <div className="builder-answer" aria-label="Your sentence">
              {pickedTileIndices.length === 0 ? (
                <span className="muted" style={{ fontSize: 13.5 }}>
                  Tap tiles below in order…
                </span>
              ) : (
                pickedTileIndices.map((tileIdx) => (
                  <button
                    key={`pick-${tileIdx}`}
                    type="button"
                    disabled={Boolean(checked)}
                    className="word-tile word-tile--selected"
                    onClick={() =>
                      setPickedTileIndices((prev) => prev.filter((x) => x !== tileIdx))
                    }
                  >
                    {current.tiles[tileIdx]}
                  </button>
                ))
              )}
            </div>

            <div className="builder-bank">
              {current.tiles.map((tile, idx) => {
                const used = pickedTileIndices.includes(idx);
                return (
                  <button
                    key={`bank-${idx}`}
                    type="button"
                    disabled={used || Boolean(checked)}
                    className={`word-tile ${used ? "word-tile--used" : ""}`}
                    onClick={() => setPickedTileIndices((prev) => [...prev, idx])}
                  >
                    {tile}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {current.kind === "write" && (
          <section className="ex-card">
            <div className="ex-kicker">
              <Badge tone="accent">Stroke Practice</Badge>
              {current.charData.radical && (
                <Badge>
                  Radical: {current.charData.radical}{" "}
                  {current.charData.radical_meaning ? `(${current.charData.radical_meaning})` : ""}
                </Badge>
              )}
            </div>
            <StrokeCanvas
              charData={current.charData}
              compact
              onCharComplete={(avg) => {
                setStrokeScore(avg);
                recordOutcome("write", avg >= 60);
              }}
            />
            {current.charData.tip && (
              <div className="ex-note-box">
                <strong>Tip:</strong> {current.charData.tip}
              </div>
            )}
          </section>
        )}
      </main>

      <footer
        className={`runner-footer ${
          checked ? (checked.ok ? "runner-footer--ok" : "runner-footer--wrong") : ""
        }`}
      >
        <div className="runner-footer-inner">
          <div className="runner-feedback-copy">
            {checked ? (
              <>
                {checked.ok ? (
                  <CheckCircle2 size={24} className="ok-text" style={{ flexShrink: 0 }} />
                ) : (
                  <AlertCircle size={24} className="error-text" style={{ flexShrink: 0 }} />
                )}
                <div>
                  <strong>{checked.title}</strong>
                  <span>{checked.detail}</span>
                </div>
              </>
            ) : current.kind === "write" && strokeScore !== null ? (
              <div>
                <strong className="ok-text">Completed ({strokeScore}% avg)</strong>
                <span>Ready for the next step.</span>
              </div>
            ) : (
              <span className="muted">
                {current.kind === "intro" || current.kind === "grammar"
                  ? "Study the card, play audio, then continue."
                  : current.kind === "write"
                    ? "Trace all strokes — or skip if practicing later."
                    : "Choose your answer to check."}
              </span>
            )}
          </div>

          <div style={{ display: "flex", gap: 10 }}>
            {current.kind === "write" && strokeScore === null && (
              <button
                type="button"
                className="hs-btn hs-btn--secondary"
                onClick={handleNext}
              >
                Skip for now
              </button>
            )}

            {checked || canSkipToNext ? (
              <button
                type="button"
                className="hs-btn hs-btn--primary hs-btn--lg"
                disabled={saving}
                onClick={handleNext}
              >
                {step + 1 >= exercises.length
                  ? saving
                    ? "Saving…"
                    : "Finish Session"
                  : "Continue"}
              </button>
            ) : isMcq ? (
              <button
                type="button"
                className="hs-btn hs-btn--primary hs-btn--lg"
                disabled={selectedOpt === null}
                onClick={handleCheckMcq}
              >
                Check Answer
              </button>
            ) : current.kind === "build-sentence" ? (
              <button
                type="button"
                className="hs-btn hs-btn--primary hs-btn--lg"
                disabled={pickedTileIndices.length === 0}
                onClick={handleCheckSentence}
              >
                Check Order
              </button>
            ) : current.kind === "dialogue" && typeof current.dialogue.answer_idx === "number" ? (
              <button
                type="button"
                className="hs-btn hs-btn--primary hs-btn--lg"
                disabled={dialogueChoice === null}
                onClick={handleCheckDialogue}
              >
                Check Answer
              </button>
            ) : null}
          </div>
        </div>
      </footer>
    </div>
  );
}
