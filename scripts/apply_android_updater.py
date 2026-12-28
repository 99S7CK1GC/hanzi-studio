#!/usr/bin/env python3
"""Wire Hanzi Studio's native Android updater bridge into the generated Tauri Android project.

Idempotent: safe to run repeatedly right after `npx tauri android init --ci --skip-targets-install`.
"""

from __future__ import annotations

import pathlib
import re
import shutil
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
ANDROID_APP = ROOT / "src-tauri" / "gen" / "android" / "app"
OVERLAY_DIR = ROOT / "src-tauri" / "android-overlay"
PKG_DIR = ANDROID_APP / "src" / "main" / "java" / "com" / "ayoub" / "hanzistudio"


def ensure_bridge_file() -> None:
    if not ANDROID_APP.exists():
        sys.exit(f"Missing generated Android project at {ANDROID_APP}")
    PKG_DIR.mkdir(parents=True, exist_ok=True)
    src = OVERLAY_DIR / "AppUpdaterBridge.kt"
    dst = PKG_DIR / "AppUpdaterBridge.kt"
    shutil.copy2(src, dst)
    print(f"Copied {dst.relative_to(ROOT)}")


def patch_main_activity() -> None:
    main_kt = PKG_DIR / "MainActivity.kt"
    if not main_kt.exists():
        # Fall back to searching for MainActivity.kt under java/
        candidates = list((ANDROID_APP / "src" / "main" / "java").rglob("MainActivity.kt"))
        if not candidates:
            sys.exit("Could not locate MainActivity.kt in generated Android project.")
        main_kt = candidates[0]

    text = main_kt.read_text(encoding="utf-8")
    if (
        "HanziStudioUpdater" in text
        and "setOnApplyWindowInsetsListener" in text
        and "setupBackNavigation" in text
    ):
        print(f"MainActivity already patched: {main_kt.relative_to(ROOT)}")
        return

    needed_imports = [
        "import android.graphics.Color",
        "import android.os.Build",
        "import android.view.View",
        "import android.webkit.WebView",
        "import androidx.activity.OnBackPressedCallback",
        "import androidx.core.view.ViewCompat",
        "import androidx.core.view.WindowInsetsCompat",
        "import androidx.core.view.WindowInsetsControllerCompat",
    ]
    missing_imports = [imp for imp in needed_imports if imp not in text]
    if missing_imports:
        block = "\n".join(missing_imports) + "\n"
        text = re.sub(r"(package\s+[^\n]+\n)", r"\1\n" + block, text, count=1)

    override_block = (
        "\n  private fun setupSystemBars() {\n"
        '    val bgColor = Color.parseColor("#F6F1E7")\n'
        "    window.decorView.setBackgroundColor(bgColor)\n"
        '    @Suppress("DEPRECATION")\n'
        "    if (Build.VERSION.SDK_INT < 35) {\n"
        "      window.statusBarColor = bgColor\n"
        "      window.navigationBarColor = bgColor\n"
        "    }\n"
        "    WindowInsetsControllerCompat(window, window.decorView).apply {\n"
        "      isAppearanceLightStatusBars = true\n"
        "      isAppearanceLightNavigationBars = true\n"
        "    }\n"
        "    val contentView = findViewById<View>(android.R.id.content) ?: return\n"
        "    contentView.setBackgroundColor(bgColor)\n"
        "    ViewCompat.setOnApplyWindowInsetsListener(contentView) { view, windowInsets ->\n"
        "      val bars = windowInsets.getInsets(\n"
        "        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()\n"
        "      )\n"
        "      val ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime())\n"
        "      view.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))\n"
        "      WindowInsetsCompat.CONSUMED\n"
        "    }\n"
        "    ViewCompat.requestApplyInsets(contentView)\n"
        "  }\n"
        "\n  private fun setupBackNavigation(webView: WebView) {\n"
        "    val callback = object : OnBackPressedCallback(true) {\n"
        "      override fun handleOnBackPressed() {\n"
        '        webView.evaluateJavascript("window.__hanziHandleBack ? window.__hanziHandleBack() : false") { result ->\n'
        '          if (result != "true") {\n'
        "            isEnabled = false\n"
        "            onBackPressedDispatcher.onBackPressed()\n"
        "            isEnabled = true\n"
        "          }\n"
        "        }\n"
        "      }\n"
        "    }\n"
        "    onBackPressedDispatcher.addCallback(this, callback)\n"
        "  }\n"
        "\n  override fun onWebViewCreate(webView: WebView) {\n"
        "    super.onWebViewCreate(webView)\n"
        "    setupSystemBars()\n"
        "    setupBackNavigation(webView)\n"
        '    webView.addJavascriptInterface(AppUpdaterBridge(this, webView), "HanziStudioUpdater")\n'
        "  }\n"
    )

    if "HanziStudioUpdater" in text and "override fun onWebViewCreate" in text:
        text = re.sub(
            r"\n?\s*override fun onWebViewCreate\s*\(\s*webView:\s*WebView\s*\)\s*\{[^}]*\}\n?",
            "\n" + override_block,
            text,
            count=1,
        )
    elif re.search(r"class\s+MainActivity\s*:\s*TauriActivity\s*\(\s*\)\s*\{", text):
        text = re.sub(
            r"(class\s+MainActivity\s*:\s*TauriActivity\s*\(\s*\)\s*\{)",
            r"\1" + override_block,
            text,
            count=1,
        )
    elif re.search(r"class\s+MainActivity\s*:\s*TauriActivity\s*\(\s*\)", text):
        text = re.sub(
            r"(class\s+MainActivity\s*:\s*TauriActivity\s*\(\s*\))",
            r"\1 {" + override_block + "}\n",
            text,
            count=1,
        )
    else:
        sys.exit(f"Unexpected MainActivity.kt layout in {main_kt}")

    main_kt.write_text(text, encoding="utf-8")
    print(f"Patched {main_kt.relative_to(ROOT)}")


def sync_android_icons() -> None:
    icons_src = ROOT / "src-tauri" / "icons" / "android"
    res_dst = ANDROID_APP / "src" / "main" / "res"
    if not icons_src.exists():
        print(f"Skipping icon sync; missing {icons_src.relative_to(ROOT)}")
        return
    if not res_dst.exists():
        sys.exit(f"Missing Android res directory at {res_dst}")

    copied = 0
    for src_dir in sorted(icons_src.iterdir()):
        if not src_dir.is_dir():
            continue
        dst_dir = res_dst / src_dir.name
        dst_dir.mkdir(parents=True, exist_ok=True)
        for src_file in sorted(src_dir.iterdir()):
            if not src_file.is_file():
                continue
            # Remove same-stem conflicting extensions (e.g. .xml vs .png) to avoid AAPT2 duplicate resource errors.
            for existing in dst_dir.glob(f"{src_file.stem}.*"):
                if existing.name != src_file.name:
                    existing.unlink()
            shutil.copy2(src_file, dst_dir / src_file.name)
            copied += 1

    anydpi = res_dst / "mipmap-anydpi-v26"
    launcher_xml = anydpi / "ic_launcher.xml"
    round_xml = anydpi / "ic_launcher_round.xml"
    if launcher_xml.exists():
        shutil.copy2(launcher_xml, round_xml)
        copied += 1

    print(f"Synced {copied} Android icon files into {res_dst.relative_to(ROOT)}")


def patch_manifest() -> None:
    manifest = ANDROID_APP / "src" / "main" / "AndroidManifest.xml"
    if not manifest.exists():
        sys.exit(f"Missing {manifest}")
    text = manifest.read_text(encoding="utf-8")
    perm = '<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />'
    changed = False

    if "android.permission.REQUEST_INSTALL_PACKAGES" not in text:
        text = text.replace("</manifest>", f"    {perm}\n</manifest>", 1)
        changed = True

    if "androidx.core.content.FileProvider" not in text:
        provider = (
            "        <provider\n"
            '            android:name="androidx.core.content.FileProvider"\n'
            '            android:authorities="${applicationId}.fileprovider"\n'
            '            android:exported="false"\n'
            '            android:grantUriPermissions="true">\n'
            "            <meta-data\n"
            '                android:name="android.support.FILE_PROVIDER_PATHS"\n'
            '                android:resource="@xml/file_paths" />\n'
            "        </provider>\n"
        )
        text = text.replace("</application>", f"{provider}    </application>", 1)
        changed = True

    if changed:
        manifest.write_text(text, encoding="utf-8")
        print(f"Patched {manifest.relative_to(ROOT)}")
    else:
        print(f"Manifest already configured: {manifest.relative_to(ROOT)}")


def patch_file_paths() -> None:
    xml_dir = ANDROID_APP / "src" / "main" / "res" / "xml"
    xml_dir.mkdir(parents=True, exist_ok=True)
    fp = xml_dir / "file_paths.xml"
    entry = '    <cache-path name="updates" path="updates/" />'
    if not fp.exists():
        fp.write_text(
            '<?xml version="1.0" encoding="utf-8"?>\n'
            '<paths xmlns:android="http://schemas.android.com/apk/res/android">\n'
            f"{entry}\n"
            "</paths>\n",
            encoding="utf-8",
        )
        print(f"Created {fp.relative_to(ROOT)}")
        return

    text = fp.read_text(encoding="utf-8")
    if 'path="updates/"' in text or 'path="."' in text and "<cache-path" in text:
        print(f"file_paths.xml already covers cache updates/: {fp.relative_to(ROOT)}")
    else:
        text = text.replace("</paths>", f"{entry}\n</paths>", 1)
        fp.write_text(text, encoding="utf-8")
        print(f"Patched {fp.relative_to(ROOT)}")


def patch_proguard() -> None:
    pg = ANDROID_APP / "proguard-rules.pro"
    rule_text = (OVERLAY_DIR / "proguard-rules.pro").read_text(encoding="utf-8").strip()
    if pg.exists():
        existing = pg.read_text(encoding="utf-8")
        if "com.ayoub.hanzistudio.AppUpdaterBridge" in existing:
            print(f"ProGuard already patched: {pg.relative_to(ROOT)}")
            return
        pg.write_text(existing.rstrip() + "\n\n" + rule_text + "\n", encoding="utf-8")
    else:
        pg.write_text(rule_text + "\n", encoding="utf-8")
    print(f"Patched {pg.relative_to(ROOT)}")


def main() -> None:
    ensure_bridge_file()
    patch_main_activity()
    sync_android_icons()
    patch_manifest()
    patch_file_paths()
    patch_proguard()


if __name__ == "__main__":
    main()
