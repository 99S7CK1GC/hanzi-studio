#!/usr/bin/env python3
"""Import CC BY 4.0 graded Chinese-English stories from KarlClinckspoor/bilingual-zh-en-book
into public/stories/ and enrich public/stories/dictionary.json with CC-CEDICT definitions.
"""
from __future__ import annotations

import gzip
import json
import pathlib
import re
import urllib.request
from typing import Any

ROOT = pathlib.Path(__file__).resolve().parent.parent
STORIES_DIR = ROOT / "public" / "stories"
BASE_URL = "https://raw.githubusercontent.com/KarlClinckspoor/bilingual-zh-en-book/main"
CEDICT_CACHE = pathlib.Path("/tmp/cedict_ts.u8.gz")

PUNCT_RE = re.compile(r"^[，。？！、；：“”‘’「」『』《》【】（）—…·,.?!;:\"'()\-–\s]+$")
CEDICT_LINE_RE = re.compile(r"^(\S+)\s+(\S+)\s+\[([^\]]+)\]\s+/(.+)/\s*$")

BOOKS = [
    {
        "id": "whats-for-breakfast",
        "file": "whats-for-breakfast.json",
        "rel": "stories/hsk1/24-breakfast/24-breakfast.jsonl",
        "title_py": "Jīntiān Zǎoshang Chī Shénme?",
        "level": "HSK 1",
        "difficulty": "Beginner",
        "summary": "On a sunny Sunday morning, an eight-year-old girl and her dad discover his phone is dead — and only have fifteen kuai for breakfast at the little shop downstairs.",
    },
    {
        "id": "train-to-beijing",
        "file": "train-to-beijing.json",
        "rel": "stories/hsk1/30-train-to-beijing/30-train-to-beijing.jsonl",
        "title_py": "Zuò Huǒchē Qù Běijīng",
        "level": "HSK 1",
        "difficulty": "Beginner",
        "summary": "Follow a first-time trip to Beijing by train — buying tickets, chatting with fellow passengers along the rails, and stepping out into the capital.",
    },
    {
        "id": "making-dumplings",
        "file": "making-dumplings.json",
        "rel": "stories/hsk2/34-dumplings/34-dumplings.jsonl",
        "title_py": "Bāo Jiǎozi",
        "level": "HSK 2",
        "difficulty": "Elementary",
        "summary": "Visiting a friend's family to fold dumplings together turns into a playful afternoon of floury wrappers and searching for the lucky coin hidden inside.",
    },
    {
        "id": "morning-in-the-park",
        "file": "morning-in-the-park.json",
        "rel": "stories/hsk2/36-morning-park/36-morning-park.jsonl",
        "title_py": "Gōngyuán Lǐ de Zǎoshang",
        "level": "HSK 2",
        "difficulty": "Elementary",
        "summary": "Wake up at six a.m. to discover the quiet energy of a Chinese morning park — tai chi, tea, laughter, and calligraphy brushed with water across stone tiles.",
    },
    {
        "id": "chinese-fables",
        "file": "chinese-fables.json",
        "rel": "stories/hsk3/42-fables/42-fables.jsonl",
        "title_py": "Shǒuzhū Dàitù hé Bié de Gùshì",
        "level": "HSK 3",
        "difficulty": "Intermediate",
        "summary": "Four beloved classical Chinese idiom fables retold in clear modern Mandarin: Waiting by the Tree, Adding Feet to a Snake, Mending the Pen, and The Frog in the Well.",
    },
    {
        "id": "sima-guang",
        "file": "sima-guang.json",
        "rel": "stories/hsk3/43-sima-guang/43-sima-guang.jsonl",
        "title_py": "Sīmǎ Guāng Zá Gāng",
        "level": "HSK 3",
        "difficulty": "Intermediate",
        "summary": "Two classic stories of young quick-thinking and generosity — Sima Guang breaking the water jar and Kong Rong sharing pears — woven into a modern family moment.",
    },
    {
        "id": "my-family",
        "file": "my-family.json",
        "rel": "stories/hsk1/22-my-family/22-my-family.jsonl",
        "title_py": "Wǒ de Jiā",
        "level": "HSK 1",
        "difficulty": "Beginner",
        "summary": "When a new classmate joins Xiaowen's Beijing primary school class, introducing their families sparks an instant friendship over warm moments at home.",
    },
    {
        "id": "new-year",
        "file": "new-year.json",
        "rel": "stories/hsk1/31-new-year/31-new-year.jsonl",
        "title_py": "Xīnnián Hǎo",
        "level": "HSK 1",
        "difficulty": "Beginner",
        "summary": "With Lunar New Year approaching, Grandpa and Grandma wait for their three grown children working far across China to journey home for a joyful reunion.",
    },
    {
        "id": "grandmas-phone",
        "file": "grandmas-phone.json",
        "rel": "stories/hsk2/32-grandmas-phone/32-grandmas-phone.jsonl",
        "title_py": "Nǎinai de Shǒujī",
        "level": "HSK 2",
        "difficulty": "Elementary",
        "summary": "For her seventieth birthday, Grandma receives a shiny new smartphone that feels too confusing — until patient family lessons help her connect with everyone she loves.",
    },
    {
        "id": "our-cat",
        "file": "our-cat.json",
        "rel": "stories/hsk2/39-our-cat/39-our-cat.jsonl",
        "title_py": "Wǒjiā de Māo",
        "level": "HSK 2",
        "difficulty": "Elementary",
        "summary": "Nine-year-old Lele tells the heartwarming story of how a tiny white cat named Xiaobai won over a reluctant mom and became part of the family.",
    },
    {
        "id": "white-snake",
        "file": "white-snake.json",
        "rel": "stories/hsk3/44-white-snake/44-white-snake.jsonl",
        "title_py": "Báishé Zhuàn",
        "level": "HSK 3",
        "difficulty": "Intermediate",
        "summary": "A rainy May trip to Hangzhou's famous West Lake draws a young couple into the timeless Chinese legend of the White Snake, loyalty, and enduring love.",
    },
    {
        "id": "kites",
        "file": "kites.json",
        "rel": "stories/hsk3/48-kites/48-kites.jsonl",
        "title_py": "Fēngzheng",
        "level": "HSK 3",
        "difficulty": "Intermediate",
        "summary": "Sent to stay with her grandfather in Weifang for the summer, twelve-year-old Xiaoxue discovers the patient craft and joy of handmade Chinese kites.",
    },
]

SOURCE_INFO = {
    "name": "bilingual-zh-en-book by Karl Clinckspoor",
    "url": "https://github.com/KarlClinckspoor/bilingual-zh-en-book",
    "repo": "https://github.com/KarlClinckspoor/bilingual-zh-en-book",
    "license": "CC BY 4.0",
    "license_url": "https://creativecommons.org/licenses/by/4.0/",
}


def load_cedict() -> dict[str, tuple[str, str]]:
    if not CEDICT_CACHE.exists():
        print("Downloading CC-CEDICT...")
        urllib.request.urlretrieve(f"{BASE_URL}/data/cedict_ts.u8.gz", CEDICT_CACHE)
    entries: dict[str, tuple[str, str]] = {}
    with gzip.open(CEDICT_CACHE, "rt", encoding="utf-8") as f:
        for line in f:
            if not line or line.startswith("#"):
                continue
            m = CEDICT_LINE_RE.match(line.strip())
            if not m:
                continue
            _trad, simp, py, glosses = m.groups()
            defs = [
                g.strip()
                for g in glosses.split("/")
                if g.strip()
                and not g.startswith("CL:")
                and not g.startswith("variant of ")
                and not g.startswith("old variant of ")
            ]
            if not defs:
                continue
            # Prefer non-surname, non-proper-noun primary entries if we already have one
            clean_def = "; ".join(defs[:2])
            if len(clean_def) > 96:
                clean_def = defs[0]
            if simp not in entries:
                entries[simp] = (py, clean_def)
            elif entries[simp][1].startswith("surname ") and not clean_def.startswith("surname "):
                entries[simp] = (py, clean_def)
    print(f"Loaded {len(entries)} simplified CC-CEDICT entries.")
    return entries


def tokens_and_py(segs: list[dict[str, Any]]) -> tuple[list[str], list[tuple[str, str]]]:
    tokens: list[str] = []
    pairs: list[tuple[str, str]] = []
    for seg in segs:
        for tok in seg.get("tok", []):
            if isinstance(tok, list) and len(tok) >= 2:
                word, py = str(tok[0]), str(tok[1])
                tokens.append(word)
                if word and not PUNCT_RE.match(word):
                    pairs.append((word, py))
            else:
                tokens.append(str(tok))
    return tokens, pairs


def fetch_book(spec: dict[str, str], dict_map: dict[str, dict[str, str]], cedict: dict[str, tuple[str, str]]) -> dict[str, Any]:
    url = f"{BASE_URL}/{spec['rel']}"
    print(f"Fetching {spec['id']}...")
    raw = urllib.request.urlopen(url, timeout=30).read().decode("utf-8")
    records = [json.loads(line) for line in raw.splitlines() if line.strip()]
    meta = next((r for r in records if r.get("type") == "meta"), {})

    chapters: list[dict[str, Any]] = []
    pending_intro: list[dict[str, Any]] = []
    current_ch: dict[str, Any] | None = None
    added_words = 0

    for rec in records:
        rtype = rec.get("type")
        if rtype == "meta":
            continue
        segs = rec.get("segs", [])
        if rtype == "h2":
            toks, pairs = tokens_and_py(segs)
            for word, py in pairs:
                if word not in dict_map:
                    c_entry = cedict.get(word)
                    dict_map[word] = {
                        "p": py or (c_entry[0] if c_entry else ""),
                        "d": c_entry[1] if c_entry else f"({spec['level']} vocabulary)",
                        "l": spec["level"],
                    }
                    added_words += 1
            title_zh = rec.get("zh") or "".join(toks)
            title_py = " ".join(py for _w, py in pairs if py)
            title_en = " ".join(s.get("en", "").strip() for s in segs if s.get("en", "").strip())
            idx = len(chapters) + 1
            current_ch = {
                "index": idx,
                "title_zh": f"第{idx}节 · {title_zh}",
                "title_py": title_py,
                "title_en": f"Part {idx} · {title_en}",
                "paragraphs": pending_intro if idx == 1 and pending_intro else [],
            }
            pending_intro = []
            chapters.append(current_ch)
        elif rtype == "p":
            toks, pairs = tokens_and_py(segs)
            for word, py in pairs:
                if word not in dict_map:
                    c_entry = cedict.get(word)
                    if c_entry:
                        dict_map[word] = {
                            "p": py or c_entry[0],
                            "d": c_entry[1],
                            "l": spec["level"],
                        }
                        added_words += 1
                    elif py:
                        dict_map[word] = {
                            "p": py,
                            "d": f"Word or name from {spec['level']} story",
                            "l": spec["level"],
                        }
                        added_words += 1
            en_text = " ".join(s.get("en", "").strip() for s in segs if s.get("en", "").strip())
            para = {"tokens": toks, "en": en_text}
            if current_ch is None:
                pending_intro.append(para)
            else:
                current_ch["paragraphs"].append(para)

    if pending_intro:
        chapters.insert(
            0,
            {
                "index": 1,
                "title_zh": "第1节 · 开头",
                "title_py": "kāitóu",
                "title_en": "Part 1 · Opening",
                "paragraphs": pending_intro,
            },
        )
        for i, ch in enumerate(chapters, start=1):
            ch["index"] = i

    book_obj = {
        "id": spec["id"],
        "title_zh": meta.get("title_zh", ""),
        "title_py": spec["title_py"],
        "title_en": meta.get("title_en", ""),
        "level": spec["level"],
        "difficulty": spec["difficulty"],
        "summary": spec["summary"],
        "chapters": chapters,
        "source": SOURCE_INFO,
    }
    out_path = STORIES_DIR / spec["file"]
    out_path.write_text(json.dumps(book_obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    para_count = sum(len(ch["paragraphs"]) for ch in chapters)
    print(f"  -> wrote {out_path.name}: {len(chapters)} chapters, {para_count} paragraphs, +{added_words} dict entries")
    return {
        "id": spec["id"],
        "file": f"/stories/{spec['file']}",
        "title_zh": book_obj["title_zh"],
        "title_py": book_obj["title_py"],
        "title_en": book_obj["title_en"],
        "level": spec["level"],
        "difficulty": spec["difficulty"],
        "summary": spec["summary"],
        "chapter_count": len(chapters),
        "paragraph_count": para_count,
        "license": "CC BY 4.0",
        "source_name": SOURCE_INFO["name"],
    }


def main() -> None:
    cedict = load_cedict()
    dict_path = STORIES_DIR / "dictionary.json"
    catalog_path = STORIES_DIR / "catalog.json"

    dict_map: dict[str, dict[str, str]] = json.loads(dict_path.read_text(encoding="utf-8"))
    catalog: list[dict[str, Any]] = json.loads(catalog_path.read_text(encoding="utf-8"))

    # Keep existing books that are not being re-imported
    import_ids = {b["id"] for b in BOOKS}
    existing_by_id = {c["id"]: c for c in catalog if c.get("id")}
    kept = [c for c in catalog if c.get("id") not in import_ids]

    new_entries = []
    for spec in BOOKS:
        out_path = STORIES_DIR / spec["file"]
        if out_path.exists() and spec["id"] in existing_by_id:
            new_entries.append(existing_by_id[spec["id"]])
            print(f"Skipping already imported {spec['id']}")
        else:
            new_entries.append(fetch_book(spec, dict_map, cedict))
    updated_catalog = kept + new_entries

    dict_path.write_text(json.dumps(dict_map, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    catalog_path.write_text(json.dumps(updated_catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Done! Catalog now has {len(updated_catalog)} books; dictionary has {len(dict_map)} entries.")


if __name__ == "__main__":
    main()
