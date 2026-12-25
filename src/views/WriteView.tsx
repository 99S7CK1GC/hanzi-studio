import { useMemo, useRef, useState } from "react";
import { CheckCircle2, PenTool, Volume2 } from "lucide-react";
import { api } from "../api";
import { speakMandarin } from "../audio";
import { StrokeCanvas } from "../components/StrokeCanvas";
import { Badge, EmptyState } from "../components/ui";
import type { Curriculum, StrokeChar, UserSettings } from "../types";

interface WriteViewProps {
  curriculum: Curriculum;
  settings: UserSettings;
  onSessionLogged: () => void;
}

export function WriteView({ curriculum, settings, onSessionLogged }: WriteViewProps) {
  const [selectedHanzi, setSelectedHanzi] = useState<string>(
    curriculum.stroke_chars[0]?.hanzi ?? "",
  );
  const [practicedMap, setPracticedMap] = useState<Record<string, number>>({});
  const startedRef = useRef<number>(Date.now());

  const activeChar: StrokeChar | undefined =
    curriculum.stroke_chars.find((c) => c.hanzi === selectedHanzi) ??
    curriculum.stroke_chars[0];

  const groupedChars = useMemo(() => {
    const groups = new Map<number, { label: string; chars: StrokeChar[] }>();
    for (const sc of curriculum.stroke_chars) {
      const unitMatch = curriculum.items.find((v) => v.hanzi.includes(sc.hanzi));
      const unit = unitMatch
        ? curriculum.units.find((u) => u.id === unitMatch.unit_id)
        : undefined;
      const sortKey = unit ? unit.id : 9999;
      const label = unit
        ? `Unit ${unit.id} · ${unit.title.replace(/^Unit\s+\d+\s*[·:\-–]\s*/i, "")}`
        : "Core Characters";
      const existing = groups.get(sortKey) ?? { label, chars: [] };
      existing.chars.push(sc);
      groups.set(sortKey, existing);
    }
    return Array.from(groups.entries())
      .sort(([a], [b]) => a - b)
      .map(([, val]) => [val.label, val.chars] as [string, StrokeChar[]]);
  }, [curriculum.stroke_chars, curriculum.items, curriculum.units]);

  const relatedWords = useMemo(() => {
    if (!activeChar) return [];
    return curriculum.items.filter((v) => v.hanzi.includes(activeChar.hanzi)).slice(0, 6);
  }, [activeChar, curriculum.items]);

  const handleComplete = (hanzi: string, avgScore: number) => {
    setPracticedMap((prev) => ({
      ...prev,
      [hanzi]: Math.max(prev[hanzi] ?? 0, avgScore),
    }));
    const secs = Math.max(5, Math.round((Date.now() - startedRef.current) / 1000));
    startedRef.current = Date.now();
    void api
      .recordStudySession({
        mode: "write",
        durationSecs: Math.min(secs, 300),
        itemsSeen: 1,
        correctCount: avgScore >= 60 ? 1 : 0,
        totalCount: 1,
        exerciseBreakdown: [{ kind: "write", attempts: 1, correct: avgScore >= 60 ? 1 : 0 }],
      })
      .then(() => onSessionLogged())
      .catch(() => {});
  };

  if (!activeChar) {
    return (
      <EmptyState
        icon={<PenTool size={26} />}
        title="No stroke characters loaded"
        body="Install a lesson pack in Settings to practice guided Tianzige calligraphy."
      />
    );
  }

  return (
    <div>
      <header className="hs-page-head">
        <div>
          <div className="hs-eyebrow">Tianzige Calligraphy Atelier</div>
          <h1 className="hs-page-title">Character Writing</h1>
          <p className="hs-page-sub">
            {curriculum.stroke_chars.length} guided characters ·{" "}
            {Object.keys(practicedMap).length} practiced this session.
          </p>
        </div>
      </header>

      <div className="write-layout">
        <aside className="hs-card hs-card--tight" aria-label="Character selector">
          {groupedChars.map(([label, chars]) => (
            <div key={label} className="char-group">
              <div className="char-group-title">{label}</div>
              <div className="char-grid">
                {chars.map((sc) => {
                  const active = sc.hanzi === activeChar.hanzi;
                  const done = practicedMap[sc.hanzi] !== undefined;
                  return (
                    <button
                      key={sc.hanzi}
                      type="button"
                      className={`char-tile ${active ? "char-tile--active" : ""}`}
                      onClick={() => {
                        setSelectedHanzi(sc.hanzi);
                        startedRef.current = Date.now();
                      }}
                    >
                      {done && <CheckCircle2 size={12} className="char-tile-done" />}
                      <span className="char-tile-zh">{sc.hanzi}</span>
                      <span className="char-tile-py">{sc.pinyin}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>

        <div className="write-studio-grid">
          <StrokeCanvas
            charData={activeChar}
            onCharComplete={(avg) => handleComplete(activeChar.hanzi, avg)}
          />

          <aside className="hs-card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div>
              <div className="hs-card-head" style={{ marginBottom: 8 }}>
                <h3>Character Breakdown</h3>
                <Badge>
                  {activeChar.strokes.length}{" "}
                  {activeChar.strokes.length === 1 ? "stroke" : "strokes"}
                </Badge>
              </div>
              <p className="muted" style={{ fontSize: 13.5 }}>
                Trace from the vermilion start dot in exact traditional stroke order. Use the eye icon to animate strokes.
              </p>
            </div>

            {activeChar.radical && (
              <div className="inspector-section" style={{ paddingTop: 12 }}>
                <h4>Radical</h4>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span
                    className="zh"
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 10,
                      background: "var(--accent-soft)",
                      border: "1px solid var(--accent-border)",
                      color: "var(--accent)",
                      fontSize: 22,
                      fontWeight: 700,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {activeChar.radical}
                  </span>
                  <div>
                    <strong style={{ display: "block", fontSize: 14 }}>
                      {activeChar.radical_meaning ?? "Primary component"}
                    </strong>
                    <span className="muted" style={{ fontSize: 12.5 }}>
                      Semantic clue
                    </span>
                  </div>
                </div>
              </div>
            )}

            {activeChar.tip && (
              <div className="ex-note-box">
                <strong>Stroke Tip:</strong> {activeChar.tip}
              </div>
            )}

            {practicedMap[activeChar.hanzi] !== undefined && (
              <div className="hs-card hs-card--tight" style={{ background: "var(--ok-soft)", borderColor: "var(--ok-border)" }}>
                <strong className="ok-text" style={{ fontSize: 13.5 }}>
                  Best score this session: {practicedMap[activeChar.hanzi]}%
                </strong>
              </div>
            )}

            {relatedWords.length > 0 && (
              <div className="inspector-section" style={{ paddingTop: 12 }}>
                <h4>Used In Vocabulary</h4>
                <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                  {relatedWords.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      className="vocab-chip"
                      style={{ justifyContent: "space-between", width: "100%" }}
                      onClick={() => void speakMandarin(w.hanzi, settings.audio_rate)}
                    >
                      <span>
                        <span className="zh" style={{ marginRight: 7 }}>
                          {w.hanzi}
                        </span>
                        <span className="muted">{w.meaning}</span>
                      </span>
                      <Volume2 size={14} className="muted" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
