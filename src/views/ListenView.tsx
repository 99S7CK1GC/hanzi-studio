import { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Headphones,
  Info,
  Mic,
  Play,
  Square,
  Volume2,
} from "lucide-react";
import { api } from "../api";
import { speakMandarin } from "../audio";
import { ToneHanzi, TonePinyin } from "../components/ToneText";
import { AudioButton, Badge, ToneContour } from "../components/ui";
import { buildListenMcq, buildToneMcq } from "../lib/lessonBuilder";
import type { Curriculum, UserSettings } from "../types";

interface ListenViewProps {
  curriculum: Curriculum;
  settings: UserSettings;
  onSessionLogged: () => void;
}

type ListenTab = "tones" | "quiz" | "shadow";

const TONE_GUIDE: { tone: 1 | 2 | 3 | 4 | 5; syllable: string; hanzi: string; label: string; desc: string }[] = [
  { tone: 1, syllable: "mā", hanzi: "妈", label: "1st · High Flat", desc: "Steady high pitch" },
  { tone: 2, syllable: "má", hanzi: "麻", label: "2nd · Rising", desc: "Quickly upward" },
  { tone: 3, syllable: "mǎ", hanzi: "马", label: "3rd · Dipping", desc: "Low dip then rise" },
  { tone: 4, syllable: "mà", hanzi: "骂", label: "4th · Falling", desc: "Sharp downward" },
  { tone: 5, syllable: "ma", hanzi: "吗", label: "5th · Neutral", desc: "Light & short" },
];

export function ListenView({ curriculum, settings, onSessionLogged }: ListenViewProps) {
  const [subtab, setSubtab] = useState<ListenTab>("tones");
  const [speed, setSpeed] = useState(settings.audio_rate || 0.9);

  // Tone / Listening Quiz state
  const [qIndex, setQIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [sessionStats, setSessionStats] = useState({ correct: 0, total: 0 });
  const startedRef = useRef<number>(Date.now());

  // Shadowing MediaRecorder state
  const [activeShadowId, setActiveShadowId] = useState<string | null>(null);
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [recordings, setRecordings] = useState<Record<string, string>>({});
  const [micError, setMicError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    return () => {
      Object.values(recordings).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [recordings]);

  const toneItem = curriculum.items[qIndex % Math.max(1, curriculum.items.length)];
  const currentToneQuiz = useMemo(() => {
    if (!toneItem) return null;
    return buildToneMcq(toneItem, `lab-${qIndex}`);
  }, [toneItem, qIndex]);

  const currentListenQuiz = useMemo(() => {
    if (!toneItem) return null;
    return buildListenMcq(toneItem, curriculum.items, `ear-${qIndex}`);
  }, [toneItem, curriculum.items, qIndex]);

  const activeQuiz = subtab === "tones" ? currentToneQuiz : currentListenQuiz;

  const logAttempt = (ok: boolean, kind: string) => {
    setSessionStats((prev) => ({
      correct: prev.correct + (ok ? 1 : 0),
      total: prev.total + 1,
    }));
    const secs = Math.max(3, Math.round((Date.now() - startedRef.current) / 1000));
    startedRef.current = Date.now();
    void api
      .recordStudySession({
        mode: "listen",
        durationSecs: Math.min(secs, 120),
        itemsSeen: 1,
        correctCount: ok ? 1 : 0,
        totalCount: 1,
        exerciseBreakdown: [{ kind, attempts: 1, correct: ok ? 1 : 0 }],
      })
      .then(() => onSessionLogged())
      .catch(() => {});
  };

  const handleAnswer = (idx: number) => {
    if (picked !== null || !activeQuiz) return;
    if (activeQuiz.kind !== "tone-id" && activeQuiz.kind !== "listen-choose") return;
    setPicked(idx);
    const ok = Boolean(activeQuiz.options[idx]?.correct);
    logAttempt(ok, activeQuiz.kind);
  };

  const handleNextQuiz = () => {
    setPicked(null);
    setQIndex((i) => i + 1);
  };

  const stopRecording = () => {
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") {
      rec.stop();
    }
    setRecordingId(null);
  };

  const startRecording = async (itemId: string) => {
    setMicError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setMicError("Microphone recording is not available in this browser/webview.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
        const url = URL.createObjectURL(blob);
        setRecordings((prev) => {
          if (prev[itemId]) URL.revokeObjectURL(prev[itemId]);
          return { ...prev, [itemId]: url };
        });
        setActiveShadowId(itemId);
      };
      recorderRef.current = rec;
      rec.start();
      setRecordingId(itemId);
    } catch (err) {
      setMicError(
        err instanceof Error
          ? `Microphone unavailable: ${err.message}`
          : "Microphone permission was denied.",
      );
    }
  };

  const shadowPhrases = curriculum.items.slice(0, 12);

  return (
    <div>
      <header className="hs-page-head">
        <div>
          <div className="hs-eyebrow">Ear Training &amp; Speech</div>
          <h1 className="hs-page-title">Listen &amp; Speak</h1>
          <p className="hs-page-sub">
            Master the four Mandarin tones, train listening comprehension, and practice self-playback shadowing.
          </p>
        </div>

        <div className="hs-chip-row" aria-label="Playback speed">
          {[0.6, 0.8, 0.9, 1.0].map((r) => (
            <button
              key={r}
              type="button"
              className={`hs-chip ${Math.abs(speed - r) < 0.01 ? "hs-chip--active" : ""}`}
              onClick={() => setSpeed(r)}
            >
              {r.toFixed(1)}×
            </button>
          ))}
        </div>
      </header>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 20 }}>
        <div className="hs-segmented" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={subtab === "tones"}
            className={`hs-seg-btn ${subtab === "tones" ? "hs-seg-btn--active" : ""}`}
            onClick={() => {
              setSubtab("tones");
              setPicked(null);
            }}
          >
            Tone Lab
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subtab === "quiz"}
            className={`hs-seg-btn ${subtab === "quiz" ? "hs-seg-btn--active" : ""}`}
            onClick={() => {
              setSubtab("quiz");
              setPicked(null);
            }}
          >
            <Headphones size={15} /> Listening Quiz
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subtab === "shadow"}
            className={`hs-seg-btn ${subtab === "shadow" ? "hs-seg-btn--active" : ""}`}
            onClick={() => setSubtab("shadow")}
          >
            <Mic size={15} /> Shadowing Studio
          </button>
        </div>

        {sessionStats.total > 0 && subtab !== "shadow" && (
          <Badge tone="ok">
            Session: {sessionStats.correct}/{sessionStats.total} (
            {Math.round((sessionStats.correct / sessionStats.total) * 100)}%)
          </Badge>
        )}
      </div>

      {subtab === "tones" && (
        <section className="tone-lab-grid" aria-label="Mandarin tone reference">
          {TONE_GUIDE.map((t) => (
            <button
              key={t.tone}
              type="button"
              className="tone-card"
              onClick={() => void speakMandarin(t.hanzi, speed)}
            >
              <ToneContour tone={t.tone} size={48} colored={settings.show_tone_colors} />
              <span
                className={`tone-card-syl ${settings.show_tone_colors ? `tone-${t.tone}` : ""}`}
              >
                {t.syllable}
              </span>
              <span className="zh" style={{ fontSize: 18, fontWeight: 600 }}>
                {t.hanzi}
              </span>
              <strong style={{ fontSize: 12.5 }}>{t.label}</strong>
              <span className="muted" style={{ fontSize: 11.5 }}>
                {t.desc}
              </span>
            </button>
          ))}
        </section>
      )}

      {(subtab === "tones" || subtab === "quiz") &&
        activeQuiz &&
        (activeQuiz.kind === "tone-id" || activeQuiz.kind === "listen-choose") && (
          <section className="ex-card listen-quiz-card">
            <div className="ex-kicker">
              <Badge tone="info">
                {subtab === "tones" ? "Tone Identification drill" : "Listening drill"}
              </Badge>
              <span className="muted" style={{ fontSize: 12.5 }}>
                Item {(qIndex % curriculum.items.length) + 1} / {curriculum.items.length}
              </span>
            </div>

            <h2 className="ex-prompt">{activeQuiz.prompt}</h2>

            <div className="ex-question-focus">
              {subtab === "tones" && activeQuiz.focusZh && (
                <div className="ex-focus-zh">{activeQuiz.focusZh}</div>
              )}
              <div style={{ display: "flex", gap: 10, padding: "6px 0" }}>
                <AudioButton
                  label="Play Audio"
                  speedLabel={`${speed.toFixed(1)}×`}
                  onClick={() => void speakMandarin(activeQuiz.audioText, speed)}
                />
                <AudioButton
                  label="Slow"
                  speedLabel="0.6×"
                  onClick={() => void speakMandarin(activeQuiz.audioText, 0.6)}
                />
              </div>
            </div>

            <div
              className={`ex-options ${
                subtab === "tones" ? "ex-options--single" : ""
              }`}
            >
              {activeQuiz.options.map((opt, idx) => {
                const isPicked = picked === idx;
                const isCorrect = picked !== null && opt.correct;
                const isWrong = picked !== null && isPicked && !opt.correct;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={picked !== null}
                    className={`ex-option ${
                      isCorrect
                        ? "ex-option--correct"
                        : isWrong
                          ? "ex-option--wrong"
                          : isPicked
                            ? "ex-option--selected"
                            : ""
                    }`}
                    onClick={() => handleAnswer(idx)}
                  >
                    <span className="ex-option-key">{idx + 1}</span>
                    <span>
                      <strong>{opt.label}</strong>
                      {opt.sub && picked !== null && (
                        <span className="zh muted" style={{ display: "block", fontSize: 13 }}>
                          {opt.sub}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            {picked !== null && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  flexWrap: "wrap",
                  paddingTop: 12,
                  borderTop: "1px solid var(--border)",
                }}
              >
                <div>
                  <strong
                    className={
                      activeQuiz.options[picked]?.correct ? "ok-text" : "error-text"
                    }
                  >
                    {activeQuiz.options[picked]?.correct ? (
                      <>
                        <CheckCircle2 size={15} style={{ verticalAlign: "middle" }} /> Correct —{" "}
                      </>
                    ) : (
                      "Answer — "
                    )}
                    {activeQuiz.answerLabel}
                  </strong>
                  <p className="muted" style={{ fontSize: 13, marginTop: 2 }}>
                    {activeQuiz.explanation}
                  </p>
                </div>
                <button
                  type="button"
                  className="hs-btn hs-btn--primary"
                  onClick={handleNextQuiz}
                >
                  Next Drill
                </button>
              </div>
            )}
          </section>
        )}

      {subtab === "shadow" && (
        <div>
          <div className="shadow-banner">
            <Info size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Self-playback only — no automated AI speech grading yet.</strong>{" "}
              Listen to each phrase, record your own voice locally via your microphone, and compare playback by ear. Audio never leaves your device.
            </div>
          </div>

          {micError && (
            <div className="ex-note-box" style={{ marginBottom: 16 }}>
              <strong className="error-text">{micError}</strong>
            </div>
          )}

          <div className="shadow-grid">
            {shadowPhrases.map((item) => {
              const isRec = recordingId === item.id;
              const recUrl = recordings[item.id];
              return (
                <article
                  key={item.id}
                  className={`hs-card hs-card--tight ${
                    activeShadowId === item.id ? "path-node--selected" : ""
                  }`}
                  style={{ display: "flex", flexDirection: "column", gap: 10 }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                    <div>
                      <div className="zh" style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.2 }}>
                        <ToneHanzi
                          hanzi={item.hanzi}
                          tones={item.tones}
                          enabled={settings.show_tone_colors}
                        />
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>
                        <TonePinyin
                          text={item.pinyin}
                          tones={item.tones}
                          enabled={settings.show_tone_colors}
                        />
                      </div>
                      <div className="muted" style={{ fontSize: 13 }}>
                        {item.meaning}
                      </div>
                    </div>
                    <Badge>Unit {item.unit_id}</Badge>
                  </div>

                  <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="hs-btn hs-btn--secondary hs-btn--sm"
                      onClick={() => void speakMandarin(item.hanzi, speed)}
                    >
                      <Volume2 size={14} /> Model
                    </button>
                    <button
                      type="button"
                      className="hs-btn hs-btn--secondary hs-btn--sm"
                      onClick={() => void speakMandarin(item.hanzi, 0.6)}
                    >
                      0.6×
                    </button>
                    <button
                      type="button"
                      className={`hs-btn hs-btn--sm ${
                        isRec ? "record-btn--active" : "hs-btn--primary"
                      }`}
                      onClick={() => {
                        if (isRec) stopRecording();
                        else void startRecording(item.id);
                      }}
                    >
                      {isRec ? <Square size={13} /> : <Mic size={14} />}
                      {isRec ? "Stop" : "Record"}
                    </button>
                    {recUrl && (
                      <button
                        type="button"
                        className="hs-btn hs-btn--secondary hs-btn--sm"
                        onClick={() => {
                          const audio = new Audio(recUrl);
                          void audio.play();
                        }}
                      >
                        <Play size={13} /> Replay Me
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
