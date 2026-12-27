const STORY_COVERS: Record<string, string> = {
  "the-ones-who-are-awake": "/images/stories/awake.webp",
  "rain-in-beijing": "/images/stories/rain-in-beijing.webp",
  "whats-for-breakfast": "/images/stories/whats-for-breakfast.webp",
  "train-to-beijing": "/images/stories/train-to-beijing.webp",
  "making-dumplings": "/images/stories/making-dumplings.webp",
  "morning-in-the-park": "/images/stories/morning-in-the-park.webp",
  "chinese-fables": "/images/stories/chinese-fables.webp",
  "sima-guang": "/images/stories/sima-guang.webp",
};

const AVAILABLE_UNIT_IMAGES = new Set<number>([
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26,
  27, 28, 29, 30,
]);

export interface UnitMotif {
  hanzi: string;
  tone: "accent" | "ok" | "warn" | "info";
}

const UNIT_MOTIFS: Record<number, UnitMotif> = {
  1: { hanzi: "好", tone: "accent" },
  2: { hanzi: "数", tone: "warn" },
  3: { hanzi: "行", tone: "ok" },
  4: { hanzi: "人", tone: "info" },
  5: { hanzi: "个", tone: "warn" },
  6: { hanzi: "家", tone: "accent" },
  7: { hanzi: "时", tone: "info" },
  8: { hanzi: "问", tone: "accent" },
  9: { hanzi: "茶", tone: "ok" },
  10: { hanzi: "学", tone: "info" },
  11: { hanzi: "雨", tone: "info" },
  12: { hanzi: "乐", tone: "warn" },
  13: { hanzi: "方", tone: "ok" },
  14: { hanzi: "买", tone: "accent" },
  15: { hanzi: "车", tone: "info" },
  16: { hanzi: "康", tone: "ok" },
  17: { hanzi: "饭", tone: "warn" },
  18: { hanzi: "工", tone: "info" },
  19: { hanzi: "信", tone: "accent" },
  20: { hanzi: "心", tone: "accent" },
  21: { hanzi: "比", tone: "warn" },
  22: { hanzi: "过", tone: "ok" },
  23: { hanzi: "净", tone: "ok" },
  24: { hanzi: "约", tone: "accent" },
  25: { hanzi: "衣", tone: "accent" },
  26: { hanzi: "常", tone: "info" },
  27: { hanzi: "问", tone: "warn" },
  28: { hanzi: "桌", tone: "ok" },
  29: { hanzi: "能", tone: "info" },
  30: { hanzi: "乐", tone: "accent" },
};

export function getUnitImage(unitId: number): string | null {
  if (!AVAILABLE_UNIT_IMAGES.has(unitId)) return null;
  return `/images/units/unit_${String(unitId).padStart(2, "0")}.webp`;
}

export function getUnitMotif(unitId: number): UnitMotif {
  return UNIT_MOTIFS[unitId] ?? { hanzi: "汉", tone: "accent" };
}

export function getStoryCover(storyId: string): string | null {
  return STORY_COVERS[storyId] ?? null;
}
