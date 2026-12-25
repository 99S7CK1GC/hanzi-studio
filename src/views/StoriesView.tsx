import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Minus,
  Plus,
  Volume2,
  X,
} from "lucide-react";
import { speakMandarin, stopSpeaking } from "../audio";
import { AudioButton, Badge, ProgressBar } from "../components/ui";
import type { UserSettings } from "../types";

interface StoryCatalogEntry {
  id: string;
  file: string;
  title_zh: string;
  title_py: string;
  title_en: string;
  level: string;
  difficulty: string;
  summary: string;
  chapter_count: number;
  paragraph_count: number;
  license: string;
  source_name: string;
}

interface StoryParagraph {
  tokens: string[];
  en: string;
}

interface StoryChapter {
  index: number;
  title_zh: string;
  title_py: string;
  title_en: string;
  paragraphs: StoryParagraph[];
}

interface StoryBook {
  id: string;
  title_zh: string;
  title_py: string;
  title_en: string;
  level: string;
  difficulty: string;
  summary: string;
  chapters: StoryChapter[];
  source: {
    name: string;
    url: string;
    repo: string;
    license: string;
    license_url: string;
  };
}

interface DictEntry {
  p: string;
  d: string;
  l?: string;
}

interface StoryProgressMap {
  [bookId: string]: {
    read: number[];
    lastChapter: number;
  };
}

interface StoriesViewProps {
  settings: UserSettings;
}

const PROGRESS_KEY = "hanzi_studio_story_progress_v1";
const PUNCT_RE = /^[，。？！、；：“”‘’「」『』《》【】（）—…·,.?!;:"'()\-–\s]+$/;

function loadProgress(): StoryProgressMap {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as StoryProgressMap;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveProgress(map: StoryProgressMap) {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function StoriesView({ settings }: StoriesViewProps) {
  const [catalog, setCatalog] = useState<StoryCatalogEntry[]>([]);
  const [dict, setDict] = useState<Record<string, DictEntry>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeBook, setActiveBook] = useState<StoryBook | null>(null);
  const [bookLoading, setBookLoading] = useState(false);
  const [chapterIdx, setChapterIdx] = useState(0);

  const [showEn, setShowEn] = useState(true);
  const [showPy, setShowPy] = useState(true);
  const [fontSize, setFontSize] = useState(21);
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [speakingIdx, setSpeakingIdx] = useState<number | null>(null);
  const [progress, setProgress] = useState<StoryProgressMap>(() => loadProgress());

  useEffect(() => {
    let alive = true;
    void Promise.all([
      fetch("/stories/catalog.json").then((r) => {
        if (!r.ok) throw new Error("Failed to load story catalog.");
        return r.json() as Promise<StoryCatalogEntry[]>;
      }),
      fetch("/stories/dictionary.json").then((r) => {
        if (!r.ok) throw new Error("Failed to load story dictionary.");
        return r.json() as Promise<Record<string, DictEntry>>;
      }),
    ])
      .then(([cat, d]) => {
        if (!alive) return;
        setCatalog(cat);
        setDict(d);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setError(err instanceof Error ? err.message : "Could not load reading library.");
        setLoading(false);
      });
    return () => {
      alive = false;
      stopSpeaking();
    };
  }, []);

  const openBook = async (entry: StoryCatalogEntry) => {
    setBookLoading(true);
    setError(null);
    setSelectedWord(null);
    stopSpeaking();
    try {
      const res = await fetch(entry.file);
      if (!res.ok) throw new Error(`Could not open ${entry.title_en}.`);
      const book = (await res.json()) as StoryBook;
      const saved = progress[book.id];
      const nextIdx =
        saved && saved.lastChapter >= 0 && saved.lastChapter < book.chapters.length
          ? saved.lastChapter
          : 0;
      setActiveBook(book);
      setChapterIdx(nextIdx);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open story.");
    } finally {
      setBookLoading(false);
    }
  };

  const changeChapter = (nextIdx: number) => {
    if (!activeBook) return;
    const clamped = Math.max(0, Math.min(activeBook.chapters.length - 1, nextIdx));
    setChapterIdx(clamped);
    setSelectedWord(null);
    setSpeakingIdx(null);
    stopSpeaking();
    setProgress((prev) => {
      const cur = prev[activeBook.id] ?? { read: [], lastChapter: 0 };
      const updated = { ...prev, [activeBook.id]: { ...cur, lastChapter: clamped } };
      saveProgress(updated);
      return updated;
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleChapterRead = () => {
    if (!activeBook) return;
    const chNum = activeBook.chapters[chapterIdx].index;
    setProgress((prev) => {
      const cur = prev[activeBook.id] ?? { read: [], lastChapter: chapterIdx };
      const exists = cur.read.includes(chNum);
      const nextRead = exists
        ? cur.read.filter((n) => n !== chNum)
        : [...cur.read, chNum].sort((a, b) => a - b);
      const updated = {
        ...prev,
        [activeBook.id]: { read: nextRead, lastChapter: chapterIdx },
      };
      saveProgress(updated);
      return updated;
    });
  };

  const handleWordClick = (word: string) => {
    setSelectedWord(word);
    void speakMandarin(word, settings.audio_rate);
  };

  const handlePlayParagraph = async (idx: number, tokens: string[]) => {
    const text = tokens.join("").trim();
    if (!text) return;
    if (speakingIdx === idx) {
      stopSpeaking();
      setSpeakingIdx(null);
      return;
    }
    setSpeakingIdx(idx);
    await speakMandarin(text, settings.audio_rate);
    setSpeakingIdx((curr) => (curr === idx ? null : curr));
  };

  const lookup = useMemo(() => {
    if (!selectedWord) return null;
    return dict[selectedWord] ?? null;
  }, [selectedWord, dict]);

  if (loading) {
    return (
      <div className="hs-card" style={{ padding: 32, textAlign: "center" }}>
        <p className="muted">Opening the Reading Library…</p>
      </div>
    );
  }

  if (error && !activeBook) {
    return (
      <div className="hs-card" style={{ padding: 32 }}>
        <h2 className="hs-page-title" style={{ fontSize: 22 }}>
          Could not load stories
        </h2>
        <p className="muted" style={{ marginTop: 8 }}>
          {error}
        </p>
      </div>
    );
  }

  // ─── Reader Mode ───────────────────────────────────────────
  if (activeBook) {
    const chapter = activeBook.chapters[chapterIdx];
    const readList = progress[activeBook.id]?.read ?? [];
    const isRead = readList.includes(chapter.index);

    return (
      <div className="story-reader">
        <div className="story-toolbar">
          <button
            type="button"
            className="hs-btn hs-btn--secondary hs-btn--sm"
            onClick={() => {
              stopSpeaking();
              setSpeakingIdx(null);
              setSelectedWord(null);
              setActiveBook(null);
            }}
          >
            <ArrowLeft size={15} /> Library
          </button>

          <select
            className="story-chapter-select"
            aria-label="Jump to chapter"
            value={chapterIdx}
            onChange={(e) => changeChapter(Number(e.target.value))}
          >
            {activeBook.chapters.map((ch, idx) => (
              <option key={ch.index} value={idx}>
                {readList.includes(ch.index) ? "✓ " : ""}
                {ch.title_en}
              </option>
            ))}
          </select>

          <div className="story-toolbar-controls">
            <button
              type="button"
              className="story-tool-btn"
              onClick={() => setFontSize((s) => Math.max(17, s - 2))}
              aria-label="Decrease Chinese text size"
              title="Smaller text"
            >
              <Minus size={14} />
            </button>
            <span className="story-font-readout">{fontSize}</span>
            <button
              type="button"
              className="story-tool-btn"
              onClick={() => setFontSize((s) => Math.min(30, s + 2))}
              aria-label="Increase Chinese text size"
              title="Larger text"
            >
              <Plus size={14} />
            </button>
            <button
              type="button"
              className={`story-tool-btn ${showPy ? "story-tool-btn--active" : ""}`}
              onClick={() => setShowPy((v) => !v)}
              title="Toggle pinyin on chapter title & glossary"
            >
              PY
            </button>
            <button
              type="button"
              className={`story-tool-btn ${showEn ? "story-tool-btn--active" : ""}`}
              onClick={() => setShowEn((v) => !v)}
              aria-label={showEn ? "Hide English translations" : "Show English translations"}
              title={showEn ? "Hide English" : "Show English"}
            >
              {showEn ? <Eye size={14} /> : <EyeOff size={14} />}
              <span>EN</span>
            </button>
          </div>
        </div>

        <article className="story-page hs-card">
          <header className="story-chapter-head">
            <div className="story-chapter-meta">
              <Badge tone="accent">{activeBook.level}</Badge>
              <span className="muted">
                {activeBook.title_en} · {chapterIdx + 1} / {activeBook.chapters.length}
              </span>
            </div>
            <h1 className="zh story-chapter-zh">{chapter.title_zh}</h1>
            {showPy && chapter.title_py && (
              <p className="story-chapter-py">{chapter.title_py}</p>
            )}
            <p className="story-chapter-en">{chapter.title_en}</p>
            <p className="story-hint muted">
              Tap any Chinese word to hear pronunciation and view its definition.
            </p>
          </header>

          <div className="story-paragraphs">
            {chapter.paragraphs.map((para, pIdx) => (
              <div key={pIdx} className="story-para">
                <div className="story-para-row">
                  <p className="zh story-para-zh" style={{ fontSize }}>
                    {para.tokens.map((tok, tIdx) => {
                      if (!tok || PUNCT_RE.test(tok)) {
                        return (
                          <span key={tIdx} className="story-punct">
                            {tok}
                          </span>
                        );
                      }
                      const isSelected = selectedWord === tok;
                      const known = Boolean(dict[tok]);
                      return (
                        <button
                          key={tIdx}
                          type="button"
                          className={`story-word ${
                            isSelected ? "story-word--active" : ""
                          } ${known ? "" : "story-word--plain"}`}
                          onClick={() => handleWordClick(tok)}
                        >
                          {tok}
                        </button>
                      );
                    })}
                  </p>
                  <button
                    type="button"
                    className={`story-play-btn ${
                      speakingIdx === pIdx ? "story-play-btn--active" : ""
                    }`}
                    onClick={() => void handlePlayParagraph(pIdx, para.tokens)}
                    aria-label="Read paragraph aloud"
                    title="Read aloud"
                  >
                    <Volume2 size={15} />
                  </button>
                </div>
                {showEn && para.en && <p className="story-para-en">{para.en}</p>}
              </div>
            ))}
          </div>

          <footer className="story-chapter-foot">
            <button
              type="button"
              className="hs-btn hs-btn--secondary"
              disabled={chapterIdx === 0}
              onClick={() => changeChapter(chapterIdx - 1)}
            >
              <ChevronLeft size={16} /> Previous
            </button>

            <button
              type="button"
              className={`hs-btn ${isRead ? "hs-btn--ok" : "hs-btn--secondary"}`}
              onClick={toggleChapterRead}
            >
              <CheckCircle2 size={16} />
              {isRead ? "Chapter Read" : "Mark Read"}
            </button>

            <button
              type="button"
              className="hs-btn hs-btn--primary"
              disabled={chapterIdx >= activeBook.chapters.length - 1}
              onClick={() => changeChapter(chapterIdx + 1)}
            >
              Next <ChevronRight size={16} />
            </button>
          </footer>
        </article>

        <p className="story-source-note muted">
          Story &amp; glosses adapted from{" "}
          <a href={activeBook.source.url} target="_blank" rel="noreferrer">
            {activeBook.source.name}
          </a>{" "}
          ({activeBook.source.license}).
        </p>

        {selectedWord && (
          <div className="story-lookup" role="dialog" aria-label="Word definition">
            <div className="story-lookup-main">
              <div className="story-lookup-head">
                <span className="zh story-lookup-zh">{selectedWord}</span>
                {lookup?.p && <span className="story-lookup-py">{lookup.p}</span>}
                {lookup?.l && <Badge tone="info">{lookup.l}</Badge>}
              </div>
              <p className="story-lookup-def">
                {lookup?.d ?? "No dictionary entry bundled for this name or phrase yet."}
              </p>
            </div>
            <div className="story-lookup-actions">
              <AudioButton
                compact
                label={`Pronounce ${selectedWord}`}
                onClick={() => void speakMandarin(selectedWord, settings.audio_rate)}
              />
              <button
                type="button"
                className="story-tool-btn"
                onClick={() => setSelectedWord(null)}
                aria-label="Close word card"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ─── Library Mode ──────────────────────────────────────────
  return (
    <div>
      <header className="hs-page-head">
        <div>
          <div className="hs-eyebrow">Open-Source Graded Readers · CC BY 4.0</div>
          <h1 className="hs-page-title">Reading Library</h1>
          <p className="hs-page-sub">
            Short chapter books with word-by-word tap definitions, English toggles, and audio playback.
          </p>
        </div>
      </header>

      <div className="story-shelf">
        {catalog.map((book) => {
          const saved = progress[book.id];
          const readCount = saved?.read?.length ?? 0;
          const nextCh = saved && saved.lastChapter > 0 ? saved.lastChapter + 1 : 1;
          return (
            <article key={book.id} className="story-card hs-card">
              <div className="story-card-cover" aria-hidden="true">
                <span className="zh story-card-cover-zh">{book.title_zh}</span>
                <span className="story-card-cover-lvl">{book.level}</span>
              </div>

              <div className="story-card-body">
                <div className="story-card-badges">
                  <Badge tone={book.difficulty === "Beginner" ? "ok" : "info"}>
                    {book.difficulty}
                  </Badge>
                  <Badge>{book.chapter_count} chapters</Badge>
                  <Badge>{book.license}</Badge>
                </div>

                <div>
                  <h2 className="story-card-title">{book.title_en}</h2>
                  <p className="story-card-sub">
                    <span className="zh">{book.title_zh}</span> · {book.title_py}
                  </p>
                </div>

                <p className="story-card-summary muted">{book.summary}</p>

                <div className="story-card-progress">
                  <div className="home-hero-progress-meta">
                    <span>
                      {readCount} / {book.chapter_count} chapters read
                    </span>
                    <span>{book.paragraph_count} paragraphs</span>
                  </div>
                  <ProgressBar
                    value={readCount}
                    max={book.chapter_count}
                    tone={readCount >= book.chapter_count ? "ok" : "accent"}
                    size="sm"
                    label={`${book.title_en} reading progress`}
                  />
                </div>

                <div className="story-card-foot">
                  <button
                    type="button"
                    className="hs-btn hs-btn--primary"
                    disabled={bookLoading}
                    onClick={() => void openBook(book)}
                  >
                    <BookOpen size={16} />
                    {bookLoading
                      ? "Opening…"
                      : readCount > 0 || (saved?.lastChapter ?? 0) > 0
                        ? `Continue Ch. ${nextCh}`
                        : "Start Reading"}
                  </button>
                  <span className="muted" style={{ fontSize: 12 }}>
                    {book.source_name}
                  </span>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <section className="hs-card story-attribution">
        <h3>Open-Source Attribution</h3>
        <p className="muted">
          Graded stories and vocabulary glosses are adapted from{" "}
          <a href="https://chinesereader.net" target="_blank" rel="noreferrer">
            一字一世界 by @pourteaux
          </a>{" "}
          (
          <a
            href="https://github.com/pourteaux-gg/chinese-reader"
            target="_blank"
            rel="noreferrer"
          >
            GitHub
          </a>
          ), licensed under{" "}
          <a
            href="https://creativecommons.org/licenses/by/4.0/"
            target="_blank"
            rel="noreferrer"
          >
            CC BY 4.0
          </a>
          . Formatted offline into chapter views with tap-to-hear Mandarin audio.
        </p>
      </section>
    </div>
  );
}
