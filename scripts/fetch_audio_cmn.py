#!/usr/bin/env python3
"""Fetch native human Mandarin MP3 recordings from hugolpz/audio-cmn (CC-BY-SA)
for all missing vocab items across hsk1.json and content/packs/*.json,
save to public/audio/cmn_<sha1[:10]>.mp3, and rewrite src/lib/audioMap.ts.
"""
from __future__ import annotations

import hashlib
import json
import pathlib
import re
import urllib.error
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
AUDIO_DIR = ROOT / "public" / "audio"
AUDIO_MAP_PATH = ROOT / "src" / "lib" / "audioMap.ts"
BASE_URLS = [
    "https://raw.githubusercontent.com/hugolpz/audio-cmn/master/64k/hsk/cmn-{q}.mp3",
    "https://raw.githubusercontent.com/hugolpz/audio-cmn/master/24k-abr/hsk/cmn-{q}.mp3",
]


def parse_existing_map() -> dict[str, str]:
    text = AUDIO_MAP_PATH.read_text(encoding="utf-8")
    return dict(re.findall(r'^\s*"([^"]+)":\s*"([^"]+)",?\s*$', text, flags=re.M))


def write_audio_map(mapping: dict[str, str]) -> None:
    def sort_key(item: tuple[str, str]) -> tuple[int, str]:
        k = item[0]
        return (0 if k.isascii() or all(ord(c) < 0x3000 for c in k) else 1, k)

    lines = [
        "// Auto-generated from public/audio/ (CC-BY-SA via hugolpz/audio-cmn).",
        "export const AUDIO_MAP: Record<string, string> = {",
    ]
    for k, v in sorted(mapping.items(), key=sort_key):
        esc_k = json.dumps(k, ensure_ascii=False)
        lines.append(f"  {esc_k}: {json.dumps(v)},")
    lines.append("};")
    lines.append("")
    AUDIO_MAP_PATH.write_text("\n".join(lines), encoding="utf-8")


def collect_vocab() -> list[str]:
    words: set[str] = set()
    files = [ROOT / "src-tauri" / "content" / "hsk1.json"] + sorted(
        (ROOT / "content" / "packs").glob("*.json")
    )
    for fp in files:
        data = json.loads(fp.read_text(encoding="utf-8"))
        for it in data.get("items", []):
            hz = it.get("hanzi", "").strip()
            if hz:
                words.add(hz)
    return sorted(words)


def fetch_mp3(word: str) -> bytes | None:
    quoted = urllib.parse.quote(word)
    for tmpl in BASE_URLS:
        url = tmpl.format(q=quoted)
        req = urllib.request.Request(url, headers={"User-Agent": "hanzi-studio-asset-sync"})
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                if resp.status == 200:
                    data = resp.read()
                    if len(data) > 512:
                        return data
        except urllib.error.HTTPError as e:
            if e.code == 404:
                continue
        except Exception:
            continue
    return None


def main() -> None:
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    mapping = parse_existing_map()
    vocab = collect_vocab()
    missing = [w for w in vocab if w not in mapping]
    print(f"Vocab total: {len(vocab)}, already mapped: {len(vocab) - len(missing)}, missing: {len(missing)}")

    added = 0
    not_found: list[str] = []
    for word in missing:
        data = fetch_mp3(word)
        if data is None:
            not_found.append(word)
            print(f"  [MISS] {word}")
            continue
        digest = hashlib.sha1(word.encode("utf-8")).hexdigest()[:10]
        fname = f"cmn_{digest}.mp3"
        (AUDIO_DIR / fname).write_bytes(data)
        mapping[word] = f"/audio/{fname}"
        added += 1
        print(f"  [OK]   {word} -> {fname} ({len(data)} bytes)")

    write_audio_map(mapping)
    print(f"DONE: added {added} MP3s, total mapped={len(mapping)}, not found={len(not_found)}")
    if not_found:
        print("Unavailable in audio-cmn:", not_found)


if __name__ == "__main__":
    main()
