import type {
  ActiveLessonRequest,
  Curriculum,
  Dialogue,
  GrammarPoint,
  StrokeChar,
  VocabItem,
} from "../types";

export interface McqOption {
  label: string;
  sub?: string;
  correct: boolean;
}

export type Exercise =
  | {
      id: string;
      kind: "intro";
      item: VocabItem;
    }
  | {
      id: string;
      kind: "grammar";
      point: GrammarPoint;
    }
  | {
      id: string;
      kind: "dialogue";
      dialogue: Dialogue;
    }
  | {
      id: string;
      kind: "quiz-meaning" | "quiz-pinyin" | "listen-choose" | "tone-id" | "fill-blank";
      prompt: string;
      focusZh?: string;
      focusPy?: string;
      tones?: number[];
      audioText: string;
      maskedSentence?: string;
      options: McqOption[];
      explanation: string;
      answerLabel: string;
      item?: VocabItem;
    }
  | {
      id: string;
      kind: "match-pairs";
      prompt: string;
      pairs: { id: string; zh: string; meaning: string }[];
    }
  | {
      id: string;
      kind: "build-sentence";
      prompt: string;
      english: string;
      audioText: string;
      tiles: string[];
      target: string[];
      explanation: string;
    }
  | {
      id: string;
      kind: "write";
      charData: StrokeChar;
    };

function deterministicHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededShuffle<T>(arr: T[], seedStr: string): T[] {
  const copy = [...arr];
  let seed = deterministicHash(seedStr) || 1;
  for (let i = copy.length - 1; i > 0; i -= 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickDistractors(
  target: VocabItem,
  pool: VocabItem[],
  count: number,
  seed: string,
): VocabItem[] {
  const others = pool.filter((v) => v.id !== target.id);
  const sameUnit = others.filter((v) => v.unit_id === target.unit_id);
  const samePos =
    target.part_of_speech
      ? others.filter(
          (v) =>
            v.part_of_speech === target.part_of_speech &&
            v.unit_id !== target.unit_id,
        )
      : [];
  const rest = others.filter(
    (v) =>
      v.unit_id !== target.unit_id &&
      (!target.part_of_speech || v.part_of_speech !== target.part_of_speech),
  );
  const ranked = [
    ...seededShuffle(sameUnit, `${seed}-u`),
    ...seededShuffle(samePos, `${seed}-p`),
    ...seededShuffle(rest, `${seed}-r`),
  ];
  const seenMeaning = new Set<string>([target.meaning.toLowerCase()]);
  const out: VocabItem[] = [];
  for (const cand of ranked) {
    if (seenMeaning.has(cand.meaning.toLowerCase())) continue;
    seenMeaning.add(cand.meaning.toLowerCase());
    out.push(cand);
    if (out.length >= count) break;
  }
  return out;
}

function buildSentenceTiles(sentence: string, targetWord: string): string[] | null {
  const clean = sentence.replace(/[。？！，、,.!?]/g, "").trim();
  if (!clean.includes(targetWord) || clean.length < 3 || clean.length > 14) {
    return null;
  }
  const tokens: string[] = [];
  const idx = clean.indexOf(targetWord);
  const before = clean.slice(0, idx);
  const after = clean.slice(idx + targetWord.length);
  for (const ch of before) tokens.push(ch);
  tokens.push(targetWord);
  for (const ch of after) tokens.push(ch);
  return tokens.length >= 3 && tokens.length <= 7 ? tokens : null;
}

const TONE_NAMES: Record<number, string> = {
  1: "1st · High flat (ā)",
  2: "2nd · Rising (á)",
  3: "3rd · Dipping (ǎ)",
  4: "4th · Falling (à)",
  5: "5th · Neutral (a)",
};

export function buildMeaningMcq(item: VocabItem, pool: VocabItem[], seed: string): Exercise {
  const distractors = pickDistractors(item, pool, 3, seed);
  const options = seededShuffle(
    [
      { label: item.meaning, correct: true },
      ...distractors.map((d) => ({ label: d.meaning, correct: false })),
    ],
    `${seed}-opts`,
  );
  return {
    id: `qm-${item.id}-${seed}`,
    kind: "quiz-meaning",
    prompt: "Choose the English meaning",
    focusZh: item.hanzi,
    focusPy: item.pinyin,
    tones: item.tones,
    audioText: item.hanzi,
    options,
    answerLabel: `${item.hanzi} (${item.pinyin}) = ${item.meaning}`,
    explanation: item.note || `Example: ${item.example_zh} — ${item.example_en}`,
    item,
  };
}

export function buildPinyinMcq(item: VocabItem, pool: VocabItem[], seed: string): Exercise {
  const distractors = pickDistractors(item, pool, 3, seed);
  const options = seededShuffle(
    [
      { label: item.pinyin, sub: item.hanzi, correct: true },
      ...distractors.map((d) => ({ label: d.pinyin, sub: d.hanzi, correct: false })),
    ],
    `${seed}-py`,
  );
  return {
    id: `qp-${item.id}-${seed}`,
    kind: "quiz-pinyin",
    prompt: `Select the Chinese word for “${item.meaning}”`,
    audioText: item.hanzi,
    options,
    answerLabel: `${item.hanzi} · ${item.pinyin}`,
    explanation: item.note || `${item.example_zh} (${item.example_en})`,
    item,
  };
}

export function buildListenMcq(item: VocabItem, pool: VocabItem[], seed: string): Exercise {
  const distractors = pickDistractors(item, pool, 3, seed);
  const options = seededShuffle(
    [
      { label: item.meaning, sub: item.hanzi, correct: true },
      ...distractors.map((d) => ({ label: d.meaning, sub: d.hanzi, correct: false })),
    ],
    `${seed}-ls`,
  );
  return {
    id: `ls-${item.id}-${seed}`,
    kind: "listen-choose",
    prompt: "Listen and pick what you hear",
    audioText: item.hanzi,
    options,
    answerLabel: `${item.hanzi} (${item.pinyin}) — ${item.meaning}`,
    explanation: `Example: ${item.example_zh} (${item.example_en})`,
    item,
  };
}

export function buildToneMcq(item: VocabItem, seed: string): Exercise | null {
  const firstTone = item.tones?.[0];
  if (!firstTone || firstTone < 1 || firstTone > 5) return null;
  const candidateTones = [1, 2, 3, 4].includes(firstTone)
    ? [1, 2, 3, 4]
    : [1, 2, 3, 4, 5].filter((t) => t !== firstTone).slice(0, 3).concat(firstTone);
  const options = candidateTones
    .sort((a, b) => a - b)
    .map((t) => ({
      label: TONE_NAMES[t],
      correct: t === firstTone,
    }));
  const firstSyllable = item.pinyin.split(/\s+/)[0] || item.pinyin;
  const multi = item.hanzi.length > 1;
  return {
    id: `tn-${item.id}-${seed}`,
    kind: "tone-id",
    prompt: multi
      ? `Which tone is on the FIRST syllable of ${item.hanzi}?`
      : `Which tone do you hear on ${item.hanzi}?`,
    focusZh: item.hanzi,
    audioText: item.hanzi,
    options,
    answerLabel: `${firstSyllable} is ${TONE_NAMES[firstTone]}`,
    explanation:
      item.tones.length >= 2 && item.tones[0] === 3 && item.tones[1] === 3
        ? `Third-tone sandhi: when two 3rd tones meet, the first shifts up like a 2nd tone when spoken (${item.pinyin}).`
        : `${item.hanzi} is read “${item.pinyin}” (${item.meaning}).`,
    item,
  };
}

function buildFillBlank(item: VocabItem, pool: VocabItem[], seed: string): Exercise | null {
  if (!item.example_zh.includes(item.hanzi)) return null;
  const masked = item.example_zh.replace(item.hanzi, "＿＿＿");
  const distractors = pickDistractors(item, pool, 3, seed);
  const options = seededShuffle(
    [
      { label: item.hanzi, sub: item.pinyin, correct: true },
      ...distractors.map((d) => ({ label: d.hanzi, sub: d.pinyin, correct: false })),
    ],
    `${seed}-fb`,
  );
  return {
    id: `fb-${item.id}-${seed}`,
    kind: "fill-blank",
    prompt: "Complete the sentence",
    maskedSentence: masked,
    focusPy: item.example_en,
    audioText: item.example_zh,
    options,
    answerLabel: `${item.example_zh} (${item.example_py})`,
    explanation: `“${item.hanzi}” means ${item.meaning}.`,
    item,
  };
}

export function buildExercises(
  req: ActiveLessonRequest,
  curriculum: Curriculum,
): Exercise[] {
  const pool = curriculum.items;
  const items = req.items;
  const out: Exercise[] = [];
  const kind = req.mode === "sublesson" ? req.lessonDef?.kind : undefined;
  const seedBase = `${req.mode}-${req.unit?.id ?? 0}-${req.lessonDef?.id ?? "all"}`;

  if (req.mode === "daily") {
    items.slice(0, 3).forEach((item) => out.push({ id: `in-${item.id}`, kind: "intro", item }));
    items.forEach((item, idx) => {
      out.push(
        idx % 2 === 0
          ? buildMeaningMcq(item, pool, `${seedBase}-${idx}`)
          : buildListenMcq(item, pool, `${seedBase}-${idx}`),
      );
    });
    if (items.length >= 3) {
      out.push({
        id: `mp-${seedBase}`,
        kind: "match-pairs",
        prompt: "Match each Chinese word to its meaning",
        pairs: items.slice(0, 4).map((v) => ({ id: v.id, zh: v.hanzi, meaning: v.meaning })),
      });
    }
    const toneEx = items[0] ? buildToneMcq(items[0], seedBase) : null;
    if (toneEx) out.push(toneEx);
    if (req.strokeChar) {
      out.push({ id: `wr-${req.strokeChar.hanzi}`, kind: "write", charData: req.strokeChar });
    }
    return out;
  }

  if (kind === "vocab") {
    items.forEach((item) => out.push({ id: `in-${item.id}`, kind: "intro", item }));
    if (items.length >= 3) {
      out.push({
        id: `mp-${seedBase}`,
        kind: "match-pairs",
        prompt: "Match the new words with their English meanings",
        pairs: items.slice(0, 5).map((v) => ({ id: v.id, zh: v.hanzi, meaning: v.meaning })),
      });
    }
    items.forEach((item, i) => {
      out.push(
        i % 2 === 0
          ? buildMeaningMcq(item, pool, `${seedBase}-v${i}`)
          : buildPinyinMcq(item, pool, `${seedBase}-v${i}`),
      );
    });
    return out;
  }

  if (kind === "grammar") {
    (req.unit?.grammar ?? []).forEach((point) =>
      out.push({ id: `gr-${point.id}`, kind: "grammar", point }),
    );
    items.slice(0, 3).forEach((item, i) => {
      const fb = buildFillBlank(item, pool, `${seedBase}-g${i}`);
      if (fb) out.push(fb);
      const tiles = buildSentenceTiles(item.example_zh, item.hanzi);
      if (tiles && i < 2) {
        out.push({
          id: `bs-${item.id}-${i}`,
          kind: "build-sentence",
          prompt: "Arrange the tiles into the Chinese sentence",
          english: item.example_en,
          audioText: item.example_zh,
          tiles: seededShuffle(tiles, `${seedBase}-bs${i}`),
          target: tiles,
          explanation: `${item.example_zh} — ${item.example_py}`,
        });
      }
    });
    if (out.length === 0) {
      items.forEach((item, i) => out.push(buildMeaningMcq(item, pool, `${seedBase}-${i}`)));
    }
    return out;
  }

  if (kind === "dialogue") {
    if (req.unit?.dialogue) {
      out.push({
        id: `dl-${req.unit.id}`,
        kind: "dialogue",
        dialogue: req.unit.dialogue,
      });
    }
    items.slice(0, 4).forEach((item, i) => {
      out.push(buildListenMcq(item, pool, `${seedBase}-dl${i}`));
      if (i < 2) {
        const tn = buildToneMcq(item, `${seedBase}-tn${i}`);
        if (tn) out.push(tn);
      }
    });
    return out;
  }

  if (kind === "quiz") {
    items.forEach((item, i) => {
      if (i % 3 === 0) out.push(buildMeaningMcq(item, pool, `${seedBase}-q${i}`));
      else if (i % 3 === 1) out.push(buildListenMcq(item, pool, `${seedBase}-q${i}`));
      else out.push(buildPinyinMcq(item, pool, `${seedBase}-q${i}`));
    });
    const fb = items[0] ? buildFillBlank(items[0], pool, `${seedBase}-qfb`) : null;
    if (fb) out.push(fb);
    const tileCandidate = items.find((v) => buildSentenceTiles(v.example_zh, v.hanzi));
    if (tileCandidate) {
      const tiles = buildSentenceTiles(tileCandidate.example_zh, tileCandidate.hanzi)!;
      out.push({
        id: `bs-${tileCandidate.id}-q`,
        kind: "build-sentence",
        prompt: "Build this sentence",
        english: tileCandidate.example_en,
        audioText: tileCandidate.example_zh,
        tiles: seededShuffle(tiles, `${seedBase}-qbs`),
        target: tiles,
        explanation: `${tileCandidate.example_zh} (${tileCandidate.example_py})`,
      });
    }
    if (req.strokeChar) {
      out.push({ id: `wr-${req.strokeChar.hanzi}`, kind: "write", charData: req.strokeChar });
    }
    return out;
  }

  // Full unit run ("unit" mode): balanced tour of everything
  items.slice(0, 4).forEach((item) => out.push({ id: `in-${item.id}`, kind: "intro", item }));
  if (req.unit?.grammar?.[0]) {
    out.push({ id: `gr-${req.unit.grammar[0].id}`, kind: "grammar", point: req.unit.grammar[0] });
  }
  if (items.length >= 3) {
    out.push({
      id: `mp-${seedBase}`,
      kind: "match-pairs",
      prompt: "Match each Chinese word with its meaning",
      pairs: items.slice(0, 4).map((v) => ({ id: v.id, zh: v.hanzi, meaning: v.meaning })),
    });
  }
  items.slice(0, 4).forEach((item, i) => {
    out.push(
      i % 2 === 0
        ? buildMeaningMcq(item, pool, `${seedBase}-u${i}`)
        : buildListenMcq(item, pool, `${seedBase}-u${i}`),
    );
  });
  if (req.unit?.dialogue) {
    out.push({ id: `dl-${req.unit.id}`, kind: "dialogue", dialogue: req.unit.dialogue });
  }
  const fb = items[1] ? buildFillBlank(items[1], pool, `${seedBase}-fb`) : null;
  if (fb) out.push(fb);
  const tn = items[0] ? buildToneMcq(items[0], `${seedBase}-tn`) : null;
  if (tn) out.push(tn);
  if (req.strokeChar) {
    out.push({ id: `wr-${req.strokeChar.hanzi}`, kind: "write", charData: req.strokeChar });
  }
  return out;
}

export function exerciseKindLabel(kind: string): string {
  const labels: Record<string, string> = {
    "quiz-meaning": "Meaning MCQ",
    "quiz-pinyin": "Word Recall",
    "listen-choose": "Listening",
    "tone-id": "Tone Recognition",
    "fill-blank": "Fill in the Blank",
    "match-pairs": "Match Pairs",
    "build-sentence": "Sentence Order",
    dialogue: "Dialogue Check",
    write: "Stroke Writing",
  };
  return labels[kind] ?? kind;
}
