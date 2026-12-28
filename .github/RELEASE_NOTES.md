Desktop installers and signed Android APK for **Hanzi Studio v0.3.2** (Tauri v2 + React 19 + bundled SQLite).

### Highlights
- **Android Top Bar & Edge-to-Edge Fix:** Properly pads the app beneath the status bar, display cutout, and software keyboard (`WindowInsetsCompat`), adds `safe-area-inset-top` CSS fallbacks, and dynamically syncs status/navigation bar color and icon contrast with light/dark mode.
- **Native Android App Icon:** Replaces the default launcher icon with the vermilion `汉` seal adaptive icon (foreground, background, monochrome, and round variants) across Android, desktop, and iOS assets.
- **Native Android Feel:** Adds hardware/gesture Back navigation (closes word lookup → flashcards → story reader → lesson runner → sub-tabs before exiting), subtle native haptic feedback on tabs/answers/ratings, `100dvh` viewport sizing, `overscroll-behavior-y: none`, and cleaner touch handling (`touch-action: manipulation`, disabled tap highlight & chrome text selection).

Linux builds include `.AppImage`, `.deb`, and `.rpm`; Windows includes `.msi` and NSIS `.exe`; macOS includes `.dmg`; Android includes signed arm64 `.apk`.
