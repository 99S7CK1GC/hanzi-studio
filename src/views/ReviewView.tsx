import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Layers, Search } from "lucide-react";
import { api } from "../api";
import { speakMandarin } from "../audio";
import { ToneHanzi, TonePinyin } from "../components/ToneText";
import { AudioButton, Badge, EmptyState } from "../components/ui";
import { triggerHaptic } from "../lib/native";
import type {
  CardProgress,
  Curriculum,
  UserProgress,
  UserSettings,
  VocabItem,
} from "../types";

interface ReviewViewProps {
  curriculum: Curriculum;
  progress: UserProgress;
  settings: UserSettings;
  onProgressUpdated: (next: UserProgress) => void;
  onReviewed: () => void;
}

type ReviewMode = "cards" | "bank";
type MasteryFilter = "all" | "due" | "new" | "learning" | "mastered";

function statusForCard(card: CardProgress | undefined, nowEpoch: number): "new" | "learning" | "mastered" | "due" {
  if (!card || card.total_reviews === 0) return "new";
  if (card.next_due_epoch <= nowEpoch) return "due";
  if (card.repetitions >= 2) return "mastered";
  return "learning";
}

function intervalText(card: CardProgress | undefined): string {
  if (!card || card.total_reviews === 0) return "New";
  if (card.interval_days <= 0) return "Today";
  if (card.interval_days === 1) return "1d";
  return `${card.interval_days}d`;
}

export function ReviewView({
  curriculum,
  progress,
  settings,
  onProgressUpdated,
  onReviewed,
}: ReviewViewProps) {
  const [mode, setMode] = useState<ReviewMode>("cards");
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reviewedThisVisit, setReviewedThisVisit] = useState(0);

  // Word bank filters
  const [query, setQuery] = useState("");
  const [unitFilter, setUnitFilter] = useState<string>("all");
  const [masteryFilter, setMasteryFilter] = useState<MasteryFilter>("all");

  const nowEpoch = Math.floor(Date.now() / 1000);

  const dueQueue = useMemo(() => {
    return curriculum.items.filter((item) => {
      const card = progress.cards[item.id];
      return !card || card.next_due_epoch <= nowEpoch;
    });
  }, [curriculum.items, progress.cards, nowEpoch]);

  const activeItem: VocabItem | undefined = dueQueue[0];

  const handleRate = useCallback(
    async (quality: number) => {
      if (!activeItem || busy) return;
      setBusy(true);
      try {
        triggerHaptic(quality >= 3 ? "success" : "light");
        const res = await api.submitReview(activeItem.id, quality);
        onProgressUpdated(res.progress);
        setReviewedThisVisit((c) => c + 1);
        setRevealed(false);
        onReviewed();
      } finally {
        setBusy(false);
      }
    },
    [activeItem, busy, onProgressUpdated, onReviewed],
  );

  // Keyboard shortcuts in flashcard mode
  useEffect(() => {
    if (mode !== "cards" || !activeItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === "Space" && !revealed) {
        e.preventDefault();
        setRevealed(true);
      } else if (revealed) {
        if (e.key === "1") void handleRate(1);
        else if (e.key === "2") void handleRate(3);
        else if (e.key === "3") void handleRate(4);
        else if (e.key === "4") void handleRate(5);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, activeItem, revealed, handleRate]);

  const filteredBank = useMemo(() => {
    const q = query.trim().toLowerCase();
    return curriculum.items.filter((item) => {
      if (unitFilter !== "all" && String(item.unit_id) !== unitFilter) return false;
      const card = progress.cards[item.id];
      const st = statusForCard(card, nowEpoch);
      if (masteryFilter === "due" && card && card.next_due_epoch > nowEpoch) return false;
      if (masteryFilter !== "all" && masteryFilter !== "due" && st !== masteryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.hanzi.includes(q) ||
        item.pinyin.toLowerCase().includes(q) ||
        item.meaning.toLowerCase().includes(q)
      );
    });
  }, [curriculum.items, progress.cards, query, unitFilter, masteryFilter, nowEpoch]);

  return (
    <div>
      <header className="hs-page-head">
        <div>
          <div className="hs-eyebrow">SM-2 Spaced Repetition</div>
          <h1 className="hs-page-title">Vocabulary &amp; Review</h1>
          <p className="hs-page-sub">
            {dueQueue.length} due right now · {curriculum.items.length} words in your bank
            {reviewedThisVisit > 0 ? ` · ${reviewedThisVisit} reviewed this session` : ""}
          </p>
        </div>

        <div className="hs-segmented" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "cards"}
            className={`hs-seg-btn ${mode === "cards" ? "hs-seg-btn--active" : ""}`}
            onClick={() => setMode("cards")}
          >
            <Layers size={15} /> Due Flashcards ({dueQueue.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "bank"}
            className={`hs-seg-btn ${mode === "bank" ? "hs-seg-btn--active" : ""}`}
            onClick={() => setMode("bank")}
          >
            <Search size={15} /> Word Bank
          </button>
        </div>
      </header>

      {mode === "cards" ? (
        <div className="review-stage">
          {!activeItem ? (
            <EmptyState
              icon={<CheckCircle2 size={26} />}
              title="All caught up!"
              body="Every card scheduled for today has been reviewed. Come back when your next SM-2 interval matures, or explore the Word Bank."
              action={
                <button
                  type="button"
                  className="hs-btn hs-btn--secondary"
                  onClick={() => setMode("bank")}
                >
                  Open Word Bank
                </button>
              }
            />
          ) : (
            <>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  flexWrap: "wrap",
                }}
              >
                <div style={{ display: "flex", gap: 8 }}>
                  <Badge tone="accent">Unit {activeItem.unit_id}</Badge>
                  {activeItem.part_of_speech && <Badge>{activeItem.part_of_speech}</Badge>}
                  <Badge>
                    Interval: {intervalText(progress.cards[activeItem.id])}
                  </Badge>
                </div>
                <span className="muted" style={{ fontSize: 12.5 }}>
                  {revealed ? "1–4 to rate · A to replay" : "Space to reveal · 1–4 to rate"}
                </span>
              </div>

              <div
                role="button"
                tabIndex={0}
                className="flashcard"
                onClick={() => setRevealed((r) => !r)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") setRevealed((r) => !r);
                }}
                aria-label="Toggle flashcard answer"
              >
                <div className="flashcard-hanzi">
                  <ToneHanzi
                    hanzi={activeItem.hanzi}
                    tones={activeItem.tones}
                    enabled={settings.show_tone_colors && (revealed || settings.show_pinyin_hints)}
                  />
                </div>
                <div
                  onClick={(e) => e.stopPropagation()}
                  style={{ display: "flex", gap: 8 }}
                >
                  <AudioButton
                    label="Listen"
                    speedLabel={`${settings.audio_rate.toFixed(1)}×`}
                    onClick={() => void speakMandarin(activeItem.hanzi, settings.audio_rate)}
                  />
                  <AudioButton
                    label="Slow"
                    speedLabel="0.6×"
                    onClick={() => void speakMandarin(activeItem.hanzi, 0.6)}
                  />
                </div>

                {!revealed ? (
                  <p className="muted" style={{ marginTop: 12 }}>
                    Tap card or press Space to reveal pinyin, meaning &amp; example
                  </p>
                ) : (
                  <div className="flashcard-answer">
                    <div style={{ fontSize: 21, fontWeight: 650 }}>
                      <TonePinyin
                        text={activeItem.pinyin}
                        tones={activeItem.tones}
                        enabled={settings.show_tone_colors}
                      />
                    </div>
                    <div style={{ fontSize: 22, fontWeight: 700 }}>{activeItem.meaning}</div>
                    <div className="ex-example-box" style={{ width: "100%", textAlign: "left", marginTop: 8 }}>
                      <div>
                        <div className="zh" style={{ fontSize: 18, fontWeight: 600 }}>
                          {activeItem.example_zh}
                        </div>
                        <div className="muted" style={{ fontSize: 13 }}>
                          {activeItem.example_py}
                        </div>
                        <div style={{ fontSize: 13.5, color: "var(--ink-2)" }}>
                          {activeItem.example_en}
                        </div>
                      </div>
                      <AudioButton
                        compact
                        label="Play example"
                        onClick={() =>
                          void speakMandarin(activeItem.example_zh, settings.audio_rate)
                        }
                      />
                    </div>
                    {activeItem.note && (
                      <p className="muted" style={{ fontSize: 13, marginTop: 6 }}>
                        Note: {activeItem.note}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {!revealed ? (
                <button
                  type="button"
                  className="hs-btn hs-btn--primary hs-btn--lg hs-btn--full"
                  onClick={() => setRevealed(true)}
                >
                  Show Answer
                </button>
              ) : (
                <div className="sm2-grid">
                  <button
                    type="button"
                    disabled={busy}
                    className="sm2-btn sm2-btn--again"
                    onClick={() => void handleRate(1)}
                  >
                    Again
                    <span>1 · Reset</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className="sm2-btn sm2-btn--hard"
                    onClick={() => void handleRate(3)}
                  >
                    Hard
                    <span>2 · Short</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className="sm2-btn sm2-btn--good"
                    onClick={() => void handleRate(4)}
                  >
                    Good
                    <span>3 · Normal</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className="sm2-btn sm2-btn--easy"
                    onClick={() => void handleRate(5)}
                  >
                    Easy
                    <span>4 · Longer</span>
                  </button>
                </div>
              )}

              {dueQueue.length > 1 && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span className="muted" style={{ fontSize: 12.5, fontWeight: 600 }}>
                    Up next:
                  </span>
                  {dueQueue.slice(1, 6).map((item) => (
                    <Badge key={item.id}>
                      <span className="zh">{item.hanzi}</span>
                    </Badge>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <section className="hs-card">
          <div className="filter-bar">
            <input
              type="search"
              className="hs-input hs-input--search"
              aria-label="Search vocabulary by hanzi, pinyin, or English"
              placeholder="Search hanzi, pinyin, or English…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select
              className="hs-select"
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              aria-label="Filter by unit"
            >
              <option value="all">All Units</option>
              {curriculum.units.map((u) => (
                <option key={u.id} value={String(u.id)}>
                  Unit {u.id} · {u.title.replace(/^Unit\s+\d+\s*[·:\-–]\s*/i, "")}
                </option>
              ))}
            </select>
            <select
              className="hs-select"
              value={masteryFilter}
              onChange={(e) => setMasteryFilter(e.target.value as MasteryFilter)}
              aria-label="Filter by mastery"
            >
              <option value="all">All Status</option>
              <option value="due">Due Now</option>
              <option value="new">New</option>
              <option value="learning">Learning</option>
              <option value="mastered">Mastered</option>
            </select>
          </div>

          {filteredBank.length === 0 ? (
            <p className="muted" style={{ padding: "20px 4px" }}>
              No vocabulary words match your filters.
            </p>
          ) : (
            <div className="wordbank-list">
              {filteredBank.map((item) => {
                const card = progress.cards[item.id];
                const st = statusForCard(card, nowEpoch);
                return (
                  <div key={item.id} className="wordbank-row">
                    <span className="wordbank-hanzi">
                      <ToneHanzi
                        hanzi={item.hanzi}
                        tones={item.tones}
                        enabled={settings.show_tone_colors}
                      />
                    </span>
                    <span style={{ fontWeight: 600 }}>
                      <TonePinyin
                        text={item.pinyin}
                        tones={item.tones}
                        enabled={settings.show_tone_colors}
                      />
                    </span>
                    <span>
                      <strong>{item.meaning}</strong>
                      {item.part_of_speech && (
                        <span className="muted" style={{ fontSize: 12, marginLeft: 7 }}>
                          {item.part_of_speech}
                        </span>
                      )}
                    </span>
                    <span className="wordbank-hide-sm">
                      <Badge
                        tone={
                          st === "mastered"
                            ? "ok"
                            : st === "due"
                              ? "accent"
                              : st === "learning"
                                ? "warn"
                                : "neutral"
                        }
                      >
                        {st === "mastered"
                          ? "Mastered"
                          : st === "due"
                            ? "Due"
                            : st === "learning"
                              ? "Learning"
                              : "New"}
                      </Badge>
                    </span>
                    <span className="muted wordbank-hide-sm" style={{ fontSize: 12.5 }}>
                      {intervalText(card)}
                    </span>
                    <AudioButton
                      compact
                      label={`Listen to ${item.hanzi}`}
                      onClick={() => void speakMandarin(item.hanzi, settings.audio_rate)}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
