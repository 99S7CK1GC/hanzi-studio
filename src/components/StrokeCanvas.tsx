import { useCallback, useEffect, useRef, useState } from "react";
import { Eye, RotateCcw, Volume2 } from "lucide-react";
import { api } from "../api";
import { speakMandarin } from "../audio";
import type { StrokeChar, StrokeResult } from "../types";

interface StrokeCanvasProps {
  charData: StrokeChar;
  onCharComplete?: (avgScore: number) => void;
  compact?: boolean;
}

function pointsToSvgPath(pts: [number, number][]): string {
  if (pts.length === 0) return "";
  return pts
    .map(([x, y], i) => `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(" ");
}

export function StrokeCanvas({
  charData,
  onCharComplete,
  compact = false,
}: StrokeCanvasProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const completedRef = useRef(false);

  const [strokeIdx, setStrokeIdx] = useState(0);
  const [completedStrokes, setCompletedStrokes] = useState<number[]>([]);
  const [strokeScores, setStrokeScores] = useState<number[]>([]);
  const [activePoints, setActivePoints] = useState<[number, number][]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [result, setResult] = useState<StrokeResult | null>(null);
  const [showGuide, setShowGuide] = useState(true);
  const [demoIndex, setDemoIndex] = useState<number | null>(null);

  const resetCanvas = useCallback(() => {
    completedRef.current = false;
    setStrokeIdx(0);
    setCompletedStrokes([]);
    setStrokeScores([]);
    setActivePoints([]);
    setIsDrawing(false);
    setResult(null);
    setDemoIndex(null);
  }, []);

  useEffect(() => {
    resetCanvas();
  }, [charData.hanzi, resetCanvas]);

  useEffect(() => {
    if (demoIndex === null) return;
    if (demoIndex >= charData.strokes.length) {
      const endTimer = window.setTimeout(() => setDemoIndex(null), 500);
      return () => window.clearTimeout(endTimer);
    }
    const nextTimer = window.setTimeout(() => {
      setDemoIndex((prev) => (prev === null ? null : prev + 1));
    }, 650);
    return () => window.clearTimeout(nextTimer);
  }, [demoIndex, charData.strokes.length]);

  const toCanvasCoords = (clientX: number, clientY: number): [number, number] => {
    const svg = svgRef.current;
    if (!svg) return [500, 500];
    const rect = svg.getBoundingClientRect();
    const x = Math.max(0, Math.min(1000, ((clientX - rect.left) / rect.width) * 1000));
    const y = Math.max(0, Math.min(1000, ((clientY - rect.top) / rect.height) * 1000));
    return [x, y];
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (strokeIdx >= charData.strokes.length) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDemoIndex(null);
    setIsDrawing(true);
    setResult(null);
    setActivePoints([toCanvasCoords(e.clientX, e.clientY)]);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDrawing) return;
    const pt = toCanvasCoords(e.clientX, e.clientY);
    setActivePoints((prev) => {
      const last = prev[prev.length - 1];
      if (!last) return [pt];
      const dx = pt[0] - last[0];
      const dy = pt[1] - last[1];
      if (dx * dx + dy * dy < 36) return prev;
      return [...prev, pt];
    });
  };

  const finishStroke = async () => {
    if (!isDrawing) return;
    setIsDrawing(false);

    const drawn = activePoints;
    setActivePoints([]);
    if (drawn.length < 2 || strokeIdx >= charData.strokes.length) return;

    try {
      const evalRes = await api.checkStroke(charData.hanzi, strokeIdx, drawn);
      setResult(evalRes);
      if (evalRes.accepted) {
        const nextCompleted = [...completedStrokes, strokeIdx];
        const nextScores = [...strokeScores, evalRes.score];
        setCompletedStrokes(nextCompleted);
        setStrokeScores(nextScores);

        const nextIdx = strokeIdx + 1;
        setStrokeIdx(nextIdx);
        if (nextIdx >= charData.strokes.length && !completedRef.current) {
          completedRef.current = true;
          const avg = Math.round(
            nextScores.reduce((acc, v) => acc + v, 0) / Math.max(1, nextScores.length),
          );
          onCharComplete?.(avg);
        }
      }
    } catch (err) {
      setResult({
        accepted: false,
        score: 0,
        feedback: err instanceof Error ? err.message : "Could not check stroke",
      });
    }
  };

  const isFinished = strokeIdx >= charData.strokes.length;

  return (
    <div className={`stroke-studio ${compact ? "stroke-studio--compact" : ""}`}>
      <div className="stroke-header">
        <div className="stroke-meta">
          <span className="stroke-hanzi-badge">{charData.hanzi}</span>
          <div>
            <div className="stroke-pinyin">{charData.pinyin}</div>
            <div className="stroke-meaning">{charData.meaning}</div>
          </div>
        </div>
        <div className="stroke-actions-inline">
          <button
            type="button"
            className="icon-btn"
            aria-label={`Listen to ${charData.hanzi}`}
            onClick={() => void speakMandarin(charData.hanzi)}
          >
            <Volume2 size={18} />
          </button>
          <button
            type="button"
            className={`icon-btn ${demoIndex !== null ? "icon-btn--active" : ""}`}
            aria-label="Animate stroke order"
            onClick={() => setDemoIndex(0)}
          >
            <Eye size={18} />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Reset character canvas"
            onClick={resetCanvas}
          >
            <RotateCcw size={18} />
          </button>
        </div>
      </div>

      <div className="stroke-progress-row">
        <span className="chip">
          Stroke {Math.min(strokeIdx + 1, charData.strokes.length)} of {charData.strokes.length}
        </span>
        <button
          type="button"
          className="text-btn"
          onClick={() => setShowGuide((v) => !v)}
        >
          {showGuide ? "Hide Guide" : "Show Guide"}
        </button>
      </div>

      <div className="tianzige-wrap">
        <svg
          ref={svgRef}
          viewBox="0 0 1000 1000"
          className="tianzige-svg"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={() => void finishStroke()}
          onPointerCancel={() => void finishStroke()}
        >
          {/* Tianzige paper grid */}
          <rect x="2" y="2" width="996" height="996" rx="36" className="grid-border" />
          <line x1="500" y1="0" x2="500" y2="1000" className="grid-axis" />
          <line x1="0" y1="500" x2="1000" y2="500" className="grid-axis" />
          <line x1="0" y1="0" x2="1000" y2="1000" className="grid-diag" />
          <line x1="1000" y1="0" x2="0" y2="1000" className="grid-diag" />

          {/* Ghost strokes */}
          {showGuide &&
            charData.strokes.map((stroke, idx) => (
              <path
                key={`ghost-${idx}`}
                d={pointsToSvgPath(stroke)}
                className={
                  idx === strokeIdx && !isFinished ? "stroke-ghost stroke-ghost--next" : "stroke-ghost"
                }
              />
            ))}

          {/* Start dot for current target stroke */}
          {showGuide && !isFinished && charData.strokes[strokeIdx]?.[0] && (
            <circle
              cx={charData.strokes[strokeIdx][0][0]}
              cy={charData.strokes[strokeIdx][0][1]}
              r="24"
              className="stroke-start-dot"
            />
          )}

          {/* Animated demo stroke */}
          {demoIndex !== null && charData.strokes[demoIndex] && (
            <path
              key={`demo-${demoIndex}`}
              d={pointsToSvgPath(charData.strokes[demoIndex])}
              className="stroke-demo"
            />
          )}

          {/* Completed user strokes */}
          {completedStrokes.map((idx) => (
            <path
              key={`done-${idx}`}
              d={pointsToSvgPath(charData.strokes[idx])}
              className="stroke-done"
            />
          ))}

          {/* Live ink path */}
          {activePoints.length > 1 && (
            <path d={pointsToSvgPath(activePoints)} className="stroke-live" />
          )}
        </svg>
      </div>

      <div
        className={`stroke-feedback ${
          isFinished
            ? "stroke-feedback--success"
            : result
              ? result.accepted
                ? "stroke-feedback--success"
                : "stroke-feedback--warn"
              : ""
        }`}
      >
        {isFinished
          ? `Character complete! Average accuracy ${Math.round(
              strokeScores.reduce((a, b) => a + b, 0) / Math.max(1, strokeScores.length),
            )}%.`
          : result
            ? `${result.score}% — ${result.feedback}`
            : "Trace along the highlighted stroke from the red start dot."}
      </div>
    </div>
  );
}
