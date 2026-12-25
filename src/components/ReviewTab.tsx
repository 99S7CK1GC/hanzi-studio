import { useMemo, useState } from "react";
import { Check, RefreshCw, Volume2 } from "lucide-react";
import { api } from "../api";
import { speakMandarin } from "../audio";
import type { Curriculum, UserProgress, VocabItem } from "../types";
import { ToneHanzi, TonePinyin } from "./ToneText";

interface ReviewTabProps {
  curriculum: Curriculum;
  progress: UserProgress;
  onProgressUpdated: (next: UserProgress) => void;
}

export function ReviewTab({
  curriculum,
  progress,
  onProgressUpdated,
}: ReviewTabProps) {
  const [practiceAll, setPracticeAll] = useState(false);
  const [practiceIndex, setPracticeIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lastFeedback, setLastFeedback] = useState<string | null>(null);

  const nowEpoch = Math.floor(Date.now() / 1000);

  const dueItems = useMemo(() => {
    return curriculum.items.filter((item) => {
      const card = progress.cards[item.id];
      return !card || card.next_due_epoch <= nowEpoch;
    });
  }, [curriculum.items, progress.cards, nowEpoch]);

  const queue: VocabItem[] = practiceAll ? curriculum.items : dueItems;
  const activeCard =
    queue.length > 0 ? queue[practiceIndex % queue.length] : undefined;

  const rateCard = async (quality: number) => {
    if (!activeCard || submitting) return;
    setSubmitting(true);
    try {
      const res = await api.submitReview(activeCard.id, quality);
      onProgressUpdated(res.progress);
      setRevealed(false);
      setLastFeedback(
        quality < 3
          ? `Scheduled "${activeCard.hanzi}" again tomorrow.`
          : `Next review for "${activeCard.hanzi}" in ${res.card.interval_days} day(s).`,
      );
      if (practiceAll) {
        setPracticeIndex((i) => i + 1);
      } else {
        setPracticeIndex(0);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!activeCard) {
    return (
      <div className="empty-state-card">
        <div className="seal-badge">完</div>
        <h3>All Caught Up</h3>
        <p className="muted">
          No spaced-repetition cards are due right now across {curriculum.items.length} HSK 1 cards.
        </p>
        {lastFeedback && <p className="chip">{lastFeedback}</p>}
        <button
          type="button"
          className="primary-btn"
          onClick={() => {
            setPracticeAll(true);
            setPracticeIndex(0);
            setRevealed(false);
          }}
        >
          <RefreshCw size={16} /> Practice Full Deck
        </button>
      </div>
    );
  }

  const stats = progress.cards[activeCard.id];

  return (
    <div className="tab-stack">
      <div className="section-heading">
        <h3>{practiceAll ? "Free Practice Deck" : "Due Today"}</h3>
        <span className="chip">
          {practiceAll ? `${queue.length} cards` : `${dueItems.length} due`}
        </span>
      </div>

      {lastFeedback && <div className="toast-banner">{lastFeedback}</div>}

      <article className="srs-card">
        <div className="srs-meta-row">
          <span className="chip">Unit {activeCard.unit_id}</span>
          <span className="muted">
            {stats ? `Interval ${stats.interval_days}d · ${stats.total_reviews} reviews` : "New card"}
          </span>
        </div>

        <div className="srs-face">
          <div className="hero-hanzi">
            <ToneHanzi hanzi={activeCard.hanzi} tones={activeCard.tones} />
          </div>

          <button
            type="button"
            className="audio-pill"
            onClick={() => void speakMandarin(activeCard.hanzi)}
          >
            <Volume2 size={18} />
            <span>Pronounce</span>
          </button>

          {revealed ? (
            <div className="srs-answer">
              <div className="hero-pinyin">
                <TonePinyin text={activeCard.pinyin} tones={activeCard.tones} />
              </div>
              <div className="hero-meaning">{activeCard.meaning}</div>
              <div className="example-box">
                <div className="example-zh">{activeCard.example_zh}</div>
                <div className="example-py">{activeCard.example_py}</div>
                <div className="example-en">{activeCard.example_en}</div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                setRevealed(true);
                void speakMandarin(activeCard.hanzi);
              }}
            >
              Show Meaning & Pinyin
            </button>
          )}
        </div>
      </article>

      {revealed && (
        <div className="srs-rating-grid">
          <button
            type="button"
            className="rate-btn rate-btn--again"
            disabled={submitting}
            onClick={() => void rateCard(1)}
          >
            <strong>Again</strong>
            <span>1d</span>
          </button>
          <button
            type="button"
            className="rate-btn rate-btn--hard"
            disabled={submitting}
            onClick={() => void rateCard(3)}
          >
            <strong>Hard</strong>
            <span>Soon</span>
          </button>
          <button
            type="button"
            className="rate-btn rate-btn--good"
            disabled={submitting}
            onClick={() => void rateCard(4)}
          >
            <strong>Good</strong>
            <span>+XP</span>
          </button>
          <button
            type="button"
            className="rate-btn rate-btn--easy"
            disabled={submitting}
            onClick={() => void rateCard(5)}
          >
            <strong>Easy</strong>
            <span>Boost</span>
          </button>
        </div>
      )}

      {practiceAll && (
        <button
          type="button"
          className="text-btn center-btn"
          onClick={() => {
            setPracticeAll(false);
            setPracticeIndex(0);
            setRevealed(false);
          }}
        >
          <Check size={14} /> Return to Due Queue
        </button>
      )}
    </div>
  );
}
