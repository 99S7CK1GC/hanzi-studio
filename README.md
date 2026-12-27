# Hanzi Studio

**Website & Downloads:** [https://99s7ck1gc.github.io/hanzi-studio/](https://99s7ck1gc.github.io/hanzi-studio/)

**Latest Release:** [GitHub Releases](https://github.com/99S7CK1GC/hanzi-studio/releases/latest)

A Mandarin Chinese learning app built with Tauri v2, React 19, TypeScript, and bundled SQLite.

## Highlights

- **Structured Curriculum:** 30 HSK 1–2 units (4 built-in + 26 via 4 content packs) with unit illustrations (`30/30`).
- **Graded Reading:** 8 illustrated reader stories with cover artwork (`8/8`).
- **In-App Updates:** Built-in updater (Desktop & Android) verified against release `SHA256SUMS.txt`.
- **Dark Mode:** Inkstone dark theme toggle in **Settings**.

## Platforms

- **Android:** Signed `arm64` APK (`.apk`)
- **Linux:** `.AppImage`, `.deb`, `.rpm`
- **macOS:** Apple Silicon (`.dmg`)

Download installers from the [website](https://99s7ck1gc.github.io/hanzi-studio/) or [Releases](https://github.com/99S7CK1GC/hanzi-studio/releases/latest).

## Development

```bash
npm install
npm run tauri dev
```

### Build & Test

```bash
npm test
npm run build
cargo test --manifest-path src-tauri/Cargo.toml --lib
```
