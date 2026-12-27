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
    if "HanziStudioUpdater" in text:
        print(f"MainActivity already patched: {main_kt.relative_to(ROOT)}")
        return

    if "import android.webkit.WebView" not in text:
        text = re.sub(
            r"(package\s+[^\n]+\n)",
            r"\1\nimport android.webkit.WebView\n",
            text,
            count=1,
        )

    override_block = (
        "\n  override fun onWebViewCreate(webView: WebView) {\n"
        "    super.onWebViewCreate(webView)\n"
        '    webView.addJavascriptInterface(AppUpdaterBridge(this, webView), "HanziStudioUpdater")\n'
        "  }\n"
    )

    if re.search(r"class\s+MainActivity\s*:\s*TauriActivity\s*\(\s*\)\s*\{", text):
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
    patch_manifest()
    patch_file_paths()
    patch_proguard()


if __name__ == "__main__":
    main()
