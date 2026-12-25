import type { StrokeChar } from "../types";
import { StrokeCanvas } from "./StrokeCanvas";

interface WriteTabProps {
  strokeChars: StrokeChar[];
  selectedHanzi: string;
  onSelectHanzi: (hanzi: string) => void;
}

export function WriteTab({
  strokeChars,
  selectedHanzi,
  onSelectHanzi,
}: WriteTabProps) {
  const activeChar =
    strokeChars.find((c) => c.hanzi === selectedHanzi) ?? strokeChars[0];

  if (!activeChar) {
    return (
      <div className="empty-state-card">
        <p className="muted">No stroke templates loaded.</p>
      </div>
    );
  }

  return (
    <div className="tab-stack">
      <div className="section-heading">
        <h3>Calligraphy Atelier</h3>
        <span className="muted">{strokeChars.length} characters</span>
      </div>

      <div className="char-selector-strip" role="tablist" aria-label="Select Hanzi character">
        {strokeChars.map((sc) => {
          const active = sc.hanzi === activeChar.hanzi;
          return (
            <button
              key={sc.hanzi}
              type="button"
              role="tab"
              aria-selected={active}
              className={`char-select-pill ${active ? "char-select-pill--active" : ""}`}
              onClick={() => onSelectHanzi(sc.hanzi)}
            >
              <span>{sc.hanzi}</span>
            </button>
          );
        })}
      </div>

      <StrokeCanvas charData={activeChar} />
    </div>
  );
}
