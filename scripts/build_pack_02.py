#!/usr/bin/env python3
"""Builds content/packs/pack_02_u05_u10.json and updates content/manifest.json.

Fetches authentic stroke medians from hanzi-writer-data (Make Me a Hanzi)
and transforms them into Hanzi Studio's 0..1000 top-down SVG coordinate space.
"""
from __future__ import annotations

import hashlib
import json
import pathlib
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
PACK_DIR = ROOT / "content" / "packs"
MANIFEST_PATH = ROOT / "content" / "manifest.json"
RAW_BASE = "https://raw.githubusercontent.com/99S7CK1GC/hanzi-studio/main/content/packs"

UNITS = [
    {"id": 5, "title": "Unit 5 · Numbers 6–9 & Counting", "subtitle": "Completing 0–9 and the core measure word 个"},
    {"id": 6, "title": "Unit 6 · Family & Friends", "subtitle": "Parents, home, she, and plural marker 们"},
    {"id": 7, "title": "Unit 7 · Time & Days", "subtitle": "Today, tomorrow, yesterday, hours, and years"},
    {"id": 8, "title": "Unit 8 · Questions & Negation", "subtitle": "Asking yes/no, what, who, where, how, and not"},
    {"id": 9, "title": "Unit 9 · Food & Drinks", "subtitle": "Meals, dishes, fruit, coffee, and cups"},
    {"id": 10, "title": "Unit 10 · School & Work", "subtitle": "Books, study, teachers, students, and jobs"},
]

ITEMS = [
    # Unit 5
    ("u5_liu", 5, "六", "liù", [4], "six", "我有六个苹果。", "Wǒ yǒu liù gè píngguǒ.", "I have six apples."),
    ("u5_qi", 5, "七", "qī", [1], "seven", "现在七点了。", "Xiànzài qī diǎn le.", "It is seven o'clock now."),
    ("u5_ba", 5, "八", "bā", [1], "eight", "她有八本书。", "Tā yǒu bā běn shū.", "She has eight books."),
    ("u5_jiu", 5, "九", "jiǔ", [3], "nine", "我们九点去学校。", "Wǒmen jiǔ diǎn qù xuéxiào.", "We go to school at nine o'clock."),
    ("u5_ling", 5, "零", "líng", [2], "zero", "今天零度。", "Jīntiān líng dù.", "Today is zero degrees."),
    ("u5_ge", 5, "个", "gè", [4], "general measure word", "我有一个朋友。", "Wǒ yǒu yī gè péngyou.", "I have one friend."),
    # Unit 6
    ("u6_baba", 6, "爸爸", "bàba", [4, 5], "dad / father", "我爸爸喝茶。", "Wǒ bàba hē chá.", "My dad drinks tea."),
    ("u6_mama", 6, "妈妈", "māma", [1, 5], "mom / mother", "我妈妈在家。", "Wǒ māma zài jiā.", "My mom is at home."),
    ("u6_jia", 6, "家", "jiā", [1], "home / family", "我家很大。", "Wǒ jiā hěn dà.", "My home is very big."),
    ("u6_pengyou", 6, "朋友", "péngyou", [2, 5], "friend", "他是我的朋友。", "Tā shì wǒ de péngyou.", "He is my friend."),
    ("u6_ta_f", 6, "她", "tā", [1], "she / her", "她是老师。", "Tā shì lǎoshī.", "She is a teacher."),
    ("u6_men", 6, "们", "men", [5], "plural marker (people)", "我们都是学生。", "Wǒmen dōu shì xuéshēng.", "We are all students."),
    # Unit 7
    ("u7_jintian", 7, "今天", "jīntiān", [1, 1], "today", "今天我工作。", "Jīntiān wǒ gōngzuò.", "Today I work."),
    ("u7_mingtian", 7, "明天", "míngtiān", [2, 1], "tomorrow", "明天见！", "Míngtiān jiàn!", "See you tomorrow!"),
    ("u7_zuotian", 7, "昨天", "zuótiān", [2, 1], "yesterday", "昨天我去中国。", "Zuótiān wǒ qù Zhōngguó.", "Yesterday I went to China."),
    ("u7_xianzai", 7, "现在", "xiànzài", [4, 4], "now", "现在几点？", "Xiànzài jǐ diǎn?", "What time is it now?"),
    ("u7_dian", 7, "点", "diǎn", [3], "o'clock / point", "我八点吃米饭。", "Wǒ bā diǎn chī mǐfàn.", "I eat rice at eight o'clock."),
    ("u7_nian", 7, "年", "nián", [2], "year", "今年我学习中文。", "Jīnnián wǒ xuéxí Zhōngwén.", "This year I study Chinese."),
    # Unit 8
    ("u8_ma", 8, "吗", "ma", [5], "yes/no question particle", "你喝水吗？", "Nǐ hē shuǐ ma?", "Do you drink water?"),
    ("u8_shenme", 8, "什么", "shénme", [2, 5], "what", "你吃什么？", "Nǐ chī shénme?", "What are you eating?"),
    ("u8_shei", 8, "谁", "shéi", [2], "who", "他是谁？", "Tā shì shéi?", "Who is he?"),
    ("u8_nar", 8, "哪儿", "nǎr", [3], "where", "你去哪儿？", "Nǐ qù nǎr?", "Where are you going?"),
    ("u8_zenme", 8, "怎么", "zěnme", [3, 5], "how", "怎么去学校？", "Zěnme qù xuéxiào?", "How do you get to school?"),
    ("u8_bu", 8, "不", "bù", [4], "not / no", "我不喝咖啡。", "Wǒ bù hē kāfēi.", "I do not drink coffee."),
    # Unit 9
    ("u9_mifan", 9, "米饭", "mǐfàn", [3, 4], "cooked rice", "他吃米饭。", "Tā chī mǐfàn.", "He eats rice."),
    ("u9_cai", 9, "菜", "cài", [4], "dish / vegetable", "中国菜很好吃。", "Zhōngguó cài hěn hǎochī.", "Chinese food is delicious."),
    ("u9_shuiguo", 9, "水果", "shuǐguǒ", [3, 3], "fruit", "我喜欢吃水果。", "Wǒ xǐhuan chī shuǐguǒ.", "I like eating fruit."),
    ("u9_pingguo", 9, "苹果", "píngguǒ", [2, 3], "apple", "这个苹果很大。", "Zhège píngguǒ hěn dà.", "This apple is very big."),
    ("u9_bei", 9, "杯", "bēi", [1], "cup / glass", "请喝一杯茶。", "Qǐng hē yī bēi chá.", "Please drink a cup of tea."),
    ("u9_kafei", 9, "咖啡", "kāfēi", [1, 1], "coffee", "妈妈喝一杯咖啡。", "Māma hē yī bēi kāfēi.", "Mom drinks a cup of coffee."),
    # Unit 10
    ("u10_shu", 10, "书", "shū", [1], "book", "我在看书。", "Wǒ zài kàn shū.", "I am reading a book."),
    ("u10_xuexi", 10, "学习", "xuéxí", [2, 2], "to study / learn", "我每天学习中文。", "Wǒ měitiān xuéxí Zhōngwén.", "I study Chinese every day."),
    ("u10_laoshi", 10, "老师", "lǎoshī", [3, 1], "teacher", "老师好！", "Lǎoshī hǎo!", "Hello, teacher!"),
    ("u10_xuesheng", 10, "学生", "xuéshēng", [2, 5], "student", "你是学生吗？", "Nǐ shì xuéshēng ma?", "Are you a student?"),
    ("u10_xuexiao", 10, "学校", "xuéxiào", [2, 4], "school", "学校很大。", "Xuéxiào hěn dà.", "The school is very big."),
    ("u10_gongzuo", 10, "工作", "gōngzuò", [1, 4], "work / job", "爸爸在工作。", "Bàba zài gōngzuò.", "Dad is working."),
]

STROKE_SPECS = [
    ("六", "liù", "six"),
    ("七", "qī", "seven"),
    ("八", "bā", "eight"),
    ("九", "jiǔ", "nine"),
    ("个", "gè", "measure word"),
    ("不", "bù", "not / no"),
    ("书", "shū", "book"),
    ("妈", "mā", "mom"),
    ("天", "tiān", "day / sky"),
    ("年", "nián", "year"),
    ("她", "tā", "she / her"),
    ("生", "shēng", "student / life"),
]


def fetch_medians(char: str) -> list[list[list[float]]]:
    url = f"https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/{urllib.parse.quote(char)}.json"
    with urllib.request.urlopen(url, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    strokes = []
    for median in data["medians"]:
        pts = []
        for x, y in median:
            sx = round(max(0.0, min(1000.0, x * 1000.0 / 1024.0)), 1)
            sy = round(max(0.0, min(1000.0, (900.0 - y) * 1000.0 / 1024.0)), 1)
            pts.append([sx, sy])
        assert len(pts) >= 2, f"Stroke too short for {char}"
        strokes.append(pts)
    assert strokes, f"No strokes for {char}"
    return strokes


def main() -> None:
    vocab_items = [
        {
            "id": it[0],
            "unit_id": it[1],
            "hanzi": it[2],
            "pinyin": it[3],
            "tones": it[4],
            "meaning": it[5],
            "example_zh": it[6],
            "example_py": it[7],
            "example_en": it[8],
        }
        for it in ITEMS
    ]

    # Sanity-check uniqueness & tone bounds
    seen_ids = set()
    for it in vocab_items:
        assert it["id"] not in seen_ids, f"Duplicate id {it['id']}"
        seen_ids.add(it["id"])
        assert all(1 <= t <= 5 for t in it["tones"]), f"Bad tone in {it['id']}"

    stroke_chars = []
    for hanzi, pinyin, meaning in STROKE_SPECS:
        print(f"Fetching stroke medians for {hanzi} ({pinyin})...")
        strokes = fetch_medians(hanzi)
        stroke_chars.append({
            "hanzi": hanzi,
            "pinyin": pinyin,
            "meaning": meaning,
            "strokes": strokes,
        })

    pack = {
        "units": UNITS,
        "items": vocab_items,
        "stroke_chars": stroke_chars,
    }

    PACK_DIR.mkdir(parents=True, exist_ok=True)
    pack_filename = "pack_02_u05_u10.json"
    pack_path = PACK_DIR / pack_filename
    raw = json.dumps(pack, ensure_ascii=False, indent=2) + "\n"
    pack_path.write_text(raw, encoding="utf-8")
    sha = hashlib.sha256(raw.encode("utf-8")).hexdigest()

    manifest = {
        "schema_version": 1,
        "updated_at": "2026-12-25",
        "packs": [
            {
                "id": "hsk1_pack2",
                "title": "HSK 1 Pack 2 · Units 5–10",
                "version": "1.0.0",
                "file": pack_filename,
                "url": f"{RAW_BASE}/{pack_filename}",
                "sha256": sha,
                "units": len(UNITS),
                "items": len(vocab_items),
                "stroke_chars": len(stroke_chars),
            }
        ],
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {pack_path} ({len(UNITS)} units, {len(vocab_items)} items, {len(stroke_chars)} strokes)")
    print(f"SHA-256: {sha}")
    print(f"Wrote {MANIFEST_PATH}")


if __name__ == "__main__":
    main()
