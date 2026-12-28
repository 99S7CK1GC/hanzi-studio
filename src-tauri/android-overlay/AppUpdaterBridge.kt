package com.ayoub.hanzistudio

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import android.view.HapticFeedbackConstants
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.content.FileProvider
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors

class AppUpdaterBridge(
    private val activity: Activity,
    private val webView: WebView
) {
    companion object {
        private const val RELEASES_API_URL =
            "https://api.github.com/repos/99S7CK1GC/hanzi-studio/releases/latest"
        private const val DOWNLOAD_URL_PREFIX =
            "https://github.com/99S7CK1GC/hanzi-studio/releases/download/"
        private const val CHECKSUMS_ASSET_NAME = "SHA256SUMS.txt"
        private const val UPDATE_EVENT_NAME = "hanzi:update"
        private const val MAX_REDIRECTS = 6
        private const val CONNECT_TIMEOUT_MS = 15_000
        private const val READ_TIMEOUT_MS = 60_000
        private const val CHUNK_SIZE = 32 * 1024
        private const val THROTTLE_MS = 180L
        private const val THROTTLE_BYTES = 256L * 1024L
        private const val PREFS_NAME = "hanzi_updater"
        private const val KEY_CACHED_VERSION = "cached_version"
        private const val KEY_CACHED_SHA256 = "cached_sha256"
        private const val KEY_LAST_CURRENT_VERSION = "last_current_version"
    }

    private val executor = Executors.newSingleThreadExecutor()
    private val prefs = activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    @JavascriptInterface
    fun checkForUpdate(currentVersion: String) {
        val cleanCurrent = currentVersion.trim()
        prefs.edit().putString(KEY_LAST_CURRENT_VERSION, cleanCurrent).apply()
        executor.execute {
            try {
                val result = performCheck(cleanCurrent)
                emitEvent(JSONObject().apply {
                    put("type", "check_result")
                    put("stage", if (result.optBoolean("update_available")) "available" else "up_to_date")
                    put("result", result)
                    put(
                        "message",
                        if (result.optBoolean("update_available")) {
                            "Update v${result.optString("latest_version")} is available."
                        } else {
                            "You are on the latest version (v${result.optString("current_version")})."
                        }
                    )
                })
            } catch (e: Exception) {
                emitError(e.message ?: "Failed checking for updates.")
            }
        }
    }

    @JavascriptInterface
    fun installUpdate(currentVersion: String) {
        val cleanCurrent = currentVersion.trim().ifEmpty {
            prefs.getString(KEY_LAST_CURRENT_VERSION, "") ?: ""
        }
        executor.execute {
            try {
                // Fast path: if a verified APK for a newer release is already cached, install it directly.
                val cachedApk = cachedApkFile()
                val cachedSha = prefs.getString(KEY_CACHED_SHA256, null)
                val cachedVersion = prefs.getString(KEY_CACHED_VERSION, null)
                if (cachedApk.exists() && !cachedSha.isNullOrBlank() && !cachedVersion.isNullOrBlank() &&
                    isNewerVersion(cleanCurrent, cachedVersion) &&
                    computeFileSha256(cachedApk).equals(cachedSha, ignoreCase = true)
                ) {
                    launchInstallerOrRequestPermission(cachedApk, cachedVersion, cachedSha)
                    return@execute
                }

                emitProgress("checking", null, 0L, null, "Fetching release checksums…")
                val check = performCheck(cleanCurrent)
                if (!check.optBoolean("update_available")) {
                    emitProgress(
                        "up_to_date",
                        100,
                        0L,
                        null,
                        "Already up to date (v${check.optString("current_version")})."
                    )
                    return@execute
                }

                val latestVersion = check.optString("latest_version")
                val assetUrl = check.optString("asset_url")
                val expectedSha = check.optString("sha256").lowercase()
                val expectedSize = check.optLong("asset_size", 0L).takeIf { it > 0L }

                if (!isAllowedDownloadUrl(assetUrl)) {
                    throw SecurityException("Refusing APK download from untrusted URL.")
                }
                if (!isValidSha256(expectedSha)) {
                    throw SecurityException("Invalid SHA-256 entry in $CHECKSUMS_ASSET_NAME.")
                }

                val updatesDir = File(activity.cacheDir, "updates").apply { mkdirs() }
                val tmpFile = File(updatesDir, "update.apk.part")
                val finalFile = cachedApkFile()
                if (tmpFile.exists()) tmpFile.delete()

                downloadAndVerify(assetUrl, expectedSha, expectedSize, tmpFile)

                if (finalFile.exists()) finalFile.delete()
                if (!tmpFile.renameTo(finalFile)) {
                    tmpFile.copyTo(finalFile, overwrite = true)
                    tmpFile.delete()
                }

                prefs.edit()
                    .putString(KEY_CACHED_VERSION, latestVersion)
                    .putString(KEY_CACHED_SHA256, expectedSha)
                    .apply()

                launchInstallerOrRequestPermission(finalFile, latestVersion, expectedSha)
            } catch (e: Exception) {
                emitError(e.message ?: "Update failed.")
            }
        }
    }

    @JavascriptInterface
    fun installCachedUpdate() {
        executor.execute {
            try {
                val cachedApk = cachedApkFile()
                val cachedSha = prefs.getString(KEY_CACHED_SHA256, null)
                val cachedVersion = prefs.getString(KEY_CACHED_VERSION, "") ?: ""
                if (!cachedApk.exists() || cachedSha.isNullOrBlank()) {
                    emitError("No verified update APK is cached. Tap Update to download.")
                    return@execute
                }
                val actualSha = computeFileSha256(cachedApk)
                if (!actualSha.equals(cachedSha, ignoreCase = true)) {
                    cachedApk.delete()
                    clearCachedMeta()
                    emitError("Cached APK checksum mismatch; deleted for safety.")
                    return@execute
                }
                launchInstallerOrRequestPermission(cachedApk, cachedVersion, cachedSha)
            } catch (e: Exception) {
                emitError(e.message ?: "Could not launch APK installer.")
            }
        }
    }

    @JavascriptInterface
    fun haptic(kind: String) {
        activity.runOnUiThread {
            val constant = when (kind) {
                "selection" -> HapticFeedbackConstants.CLOCK_TICK
                "success" -> if (Build.VERSION.SDK_INT >= 30) {
                    HapticFeedbackConstants.CONFIRM
                } else {
                    HapticFeedbackConstants.VIRTUAL_KEY
                }
                "error" -> if (Build.VERSION.SDK_INT >= 30) {
                    HapticFeedbackConstants.REJECT
                } else {
                    HapticFeedbackConstants.LONG_PRESS
                }
                else -> HapticFeedbackConstants.VIRTUAL_KEY
            }
            webView.performHapticFeedback(constant)
        }
    }

    @JavascriptInterface
    fun setSystemBarsTheme(isDark: Boolean) {
        val bgColor = Color.parseColor(if (isDark) "#161412" else "#F6F1E7")
        activity.runOnUiThread {
            val window = activity.window
            window.decorView.setBackgroundColor(bgColor)
            activity.findViewById<android.view.View>(android.R.id.content)?.setBackgroundColor(bgColor)
            @Suppress("DEPRECATION")
            if (Build.VERSION.SDK_INT < 35) {
                window.statusBarColor = bgColor
                window.navigationBarColor = bgColor
            }
            WindowInsetsControllerCompat(window, window.decorView).apply {
                isAppearanceLightStatusBars = !isDark
                isAppearanceLightNavigationBars = !isDark
            }
        }
    }

    @JavascriptInterface
    fun hasCachedVerifiedUpdate(currentVersion: String): Boolean {
        val cachedApk = cachedApkFile()
        val cachedSha = prefs.getString(KEY_CACHED_SHA256, null)
        val cachedVersion = prefs.getString(KEY_CACHED_VERSION, null)
        if (!cachedApk.exists() || cachedSha.isNullOrBlank() || cachedVersion.isNullOrBlank()) {
            return false
        }
        return isNewerVersion(currentVersion, cachedVersion) &&
            runCatching { computeFileSha256(cachedApk).equals(cachedSha, ignoreCase = true) }
                .getOrDefault(false)
    }

    private fun cachedApkFile(): File = File(File(activity.cacheDir, "updates"), "update.apk")

    private fun clearCachedMeta() {
        prefs.edit().remove(KEY_CACHED_VERSION).remove(KEY_CACHED_SHA256).apply()
    }

    private fun launchInstallerOrRequestPermission(
        apkFile: File,
        version: String,
        sha256: String
    ) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            !activity.packageManager.canRequestPackageInstalls()
        ) {
            prefs.edit()
                .putString(KEY_CACHED_VERSION, version)
                .putString(KEY_CACHED_SHA256, sha256)
                .apply()

            activity.runOnUiThread {
                val intent = Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:${activity.packageName}")
                ).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                activity.startActivity(intent)
            }

            emitEvent(JSONObject().apply {
                put("type", "progress")
                put("stage", "permission_required")
                put("progress", 100)
                put("downloaded_bytes", apkFile.length())
                put("total_bytes", apkFile.length())
                put("file_path", apkFile.absolutePath)
                put("restart_required", false)
                put(
                    "message",
                    "Allow 'Install unknown apps' for Hanzi Studio, then return and tap Install Update."
                )
            })
            return
        }

        val uri = FileProvider.getUriForFile(
            activity,
            "${activity.packageName}.fileprovider",
            apkFile
        )
        activity.runOnUiThread {
            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            activity.startActivity(installIntent)
        }

        emitEvent(JSONObject().apply {
            put("type", "progress")
            put("stage", "done")
            put("progress", 100)
            put("downloaded_bytes", apkFile.length())
            put("total_bytes", apkFile.length())
            put("file_path", apkFile.absolutePath)
            put("restart_required", false)
            put("message", "Installer opened for v$version. Confirm the upgrade to finish.")
        })
    }

    private fun performCheck(currentVersion: String): JSONObject {
        val releaseJson = fetchStringHttps(RELEASES_API_URL, "application/vnd.github+json")
        val release = JSONObject(releaseJson)
        val tagName = release.optString("tag_name")
        val latest = tagName.trimStart('v', 'V')
        val available = isNewerVersion(currentVersion, tagName)

        val result = JSONObject().apply {
            put("current_version", currentVersion.trimStart('v', 'V'))
            put("latest_version", latest)
            put("update_available", available)
            put("release_url", release.optString("html_url"))
            put("release_notes", release.optString("body"))
            put("install_mode", "apk")
            put("platform", "android")
        }
        if (!available) return result

        val assets = release.optJSONArray("assets") ?: JSONArray()
        var sumsAsset: JSONObject? = null
        var apkAsset: JSONObject? = null
        for (i in 0 until assets.length()) {
            val a = assets.getJSONObject(i)
            val name = a.optString("name")
            when {
                name == CHECKSUMS_ASSET_NAME -> sumsAsset = a
                name.lowercase().endsWith(".apk") && apkAsset == null -> apkAsset = a
            }
        }

        if (sumsAsset == null) {
            throw SecurityException("Release $tagName is missing required $CHECKSUMS_ASSET_NAME.")
        }
        if (apkAsset == null) {
            throw IllegalStateException("No APK asset found in release $tagName.")
        }

        val sumsUrl = sumsAsset.optString("browser_download_url")
        if (!isAllowedDownloadUrl(sumsUrl)) {
            throw SecurityException("Untrusted $CHECKSUMS_ASSET_NAME URL.")
        }
        val sumsText = fetchStringHttps(sumsUrl, "text/plain")
        val checksums = parseSha256Sums(sumsText)

        val apkName = apkAsset.optString("name")
        val apkUrl = apkAsset.optString("browser_download_url")
        if (!isSafeFilename(apkName)) {
            throw SecurityException("Unsafe APK filename: $apkName")
        }
        if (!isAllowedDownloadUrl(apkUrl)) {
            throw SecurityException("Untrusted APK download URL.")
        }
        val expectedSha = checksums[apkName]
            ?: throw SecurityException("$CHECKSUMS_ASSET_NAME has no entry for $apkName.")

        result.put("asset_name", apkName)
        result.put("asset_url", apkUrl)
        result.put("asset_size", apkAsset.optLong("size", 0L))
        result.put("sha256", expectedSha)
        return result
    }

    private fun openHttpsConnectionWithRedirects(
        initialUrl: String,
        accept: String
    ): HttpURLConnection {
        var current = initialUrl.trim()
        for (hop in 0..MAX_REDIRECTS) {
            if (!current.startsWith("https://")) {
                throw SecurityException("Blocked non-HTTPS URL: $current")
            }
            val conn = (URL(current).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                connectTimeout = CONNECT_TIMEOUT_MS
                readTimeout = READ_TIMEOUT_MS
                requestMethod = "GET"
                setRequestProperty("Accept", accept)
                setRequestProperty("User-Agent", "Hanzi-Studio-Android")
            }
            val code = conn.responseCode
            if (code in listOf(301, 302, 303, 307, 308)) {
                val loc = conn.getHeaderField("Location")
                conn.disconnect()
                if (loc.isNullOrBlank() || !loc.startsWith("https://")) {
                    throw SecurityException("Blocked invalid or non-HTTPS redirect target.")
                }
                current = loc
                continue
            }
            if (code !in 200..299) {
                conn.disconnect()
                throw IllegalStateException("HTTP error $code fetching update resource.")
            }
            return conn
        }
        throw IllegalStateException("Too many redirects (>$MAX_REDIRECTS).")
    }

    private fun fetchStringHttps(url: String, accept: String): String {
        val conn = openHttpsConnectionWithRedirects(url, accept)
        try {
            return BufferedInputStream(conn.inputStream).bufferedReader(Charsets.UTF_8).use {
                it.readText()
            }
        } finally {
            conn.disconnect()
        }
    }

    private fun downloadAndVerify(
        url: String,
        expectedSha: String,
        expectedSize: Long?,
        destTmp: File
    ) {
        val conn = openHttpsConnectionWithRedirects(url, "application/octet-stream")
        try {
            val contentLength = conn.contentLengthLong.takeIf { it > 0L }
            val totalBytes = contentLength ?: expectedSize
            val digest = MessageDigest.getInstance("SHA-256")
            val buf = ByteArray(CHUNK_SIZE)
            var downloaded = 0L
            var lastEmitMs = SystemClock.elapsedRealtime()
            var lastEmitBytes = 0L
            var lastPct = -1

            emitProgress("downloading", if (totalBytes != null) 0 else null, 0L, totalBytes, "Starting download…")

            BufferedInputStream(conn.inputStream).use { input ->
                FileOutputStream(destTmp).use { output ->
                    while (true) {
                        val read = input.read(buf)
                        if (read <= 0) break
                        output.write(buf, 0, read)
                        digest.update(buf, 0, read)
                        downloaded += read

                        val now = SystemClock.elapsedRealtime()
                        val elapsed = now - lastEmitMs
                        val pct = totalBytes?.let { ((downloaded * 100L) / it).toInt().coerceIn(0, 100) }
                        val shouldEmit = if (pct != null) {
                            pct != lastPct && (elapsed >= THROTTLE_MS || pct == 100)
                        } else {
                            (elapsed >= THROTTLE_MS && downloaded - lastEmitBytes >= THROTTLE_BYTES) ||
                                elapsed >= 500L
                        }
                        if (shouldEmit) {
                            lastEmitMs = now
                            lastEmitBytes = downloaded
                            lastPct = pct ?: -1
                            emitProgress("downloading", pct, downloaded, totalBytes, "Downloading update…")
                        }
                    }
                    output.flush()
                }
            }

            emitProgress("verifying", 100, downloaded, totalBytes ?: downloaded, "Verifying SHA-256 checksum…")
            val actualSha = digest.digest().joinToString("") { "%02x".format(it) }
            if (!actualSha.equals(expectedSha, ignoreCase = true)) {
                destTmp.delete()
                throw SecurityException(
                    "SHA-256 mismatch! Deleted downloaded APK for safety."
                )
            }
        } catch (e: Exception) {
            if (destTmp.exists()) destTmp.delete()
            throw e
        } finally {
            conn.disconnect()
        }
    }

    private fun computeFileSha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        val buf = ByteArray(CHUNK_SIZE)
        FileInputStream(file).use { input ->
            while (true) {
                val n = input.read(buf)
                if (n <= 0) break
                digest.update(buf, 0, n)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    private fun parseSha256Sums(content: String): Map<String, String> {
        val map = mutableMapOf<String, String>()
        for (rawLine in content.lineSequence()) {
            val line = rawLine.trim()
            if (line.isEmpty() || line.startsWith("#")) continue
            val idx = line.indexOfFirst { it == ' ' || it == '\t' }
            if (idx <= 0) continue
            val hash = line.substring(0, idx).trim().lowercase()
            if (!isValidSha256(hash)) continue
            val filename = line.substring(idx).trimStart().removePrefix("*").trim()
            if (!isSafeFilename(filename)) continue
            map[filename] = hash
        }
        return map
    }

    private fun isAllowedDownloadUrl(url: String): Boolean {
        val trimmed = url.trim()
        return trimmed.startsWith(DOWNLOAD_URL_PREFIX) &&
            !trimmed.contains("..") &&
            !trimmed.contains('\\') &&
            trimmed.length > DOWNLOAD_URL_PREFIX.length
    }

    private fun isSafeFilename(name: String): Boolean =
        name.isNotBlank() &&
            !name.contains('/') &&
            !name.contains('\\') &&
            !name.contains("..") &&
            !name.startsWith('.')

    private fun isValidSha256(hex: String): Boolean =
        hex.length == 64 && hex.all { it in '0'..'9' || it in 'a'..'f' }

    private fun parseSemver(raw: String): Semver? {
        val cleaned = raw.trim().removePrefix("v").removePrefix("V")
        if (cleaned.isEmpty()) return null
        val noBuild = cleaned.substringBefore('+')
        val dashIdx = noBuild.indexOf('-')
        val core = if (dashIdx >= 0) noBuild.substring(0, dashIdx) else noBuild
        val preRaw = if (dashIdx >= 0) noBuild.substring(dashIdx + 1) else null
        val parts = core.split('.')
        if (parts.size > 3) return null
        val major = parts.getOrNull(0)?.toLongOrNull() ?: return null
        val minor = if (parts.size >= 2) parts[1].toLongOrNull() ?: return null else 0L
        val patch = if (parts.size >= 3) parts[2].toLongOrNull() ?: return null else 0L
        val pre = if (preRaw != null) {
            if (preRaw.isEmpty()) return null
            val ids = preRaw.split('.')
            if (ids.any { it.isEmpty() }) return null
            ids
        } else {
            emptyList()
        }
        return Semver(major, minor, patch, pre)
    }

    private fun isNewerVersion(current: String, latest: String): Boolean {
        val c = parseSemver(current) ?: return false
        val l = parseSemver(latest) ?: return false
        return compareSemver(l, c) > 0
    }

    private fun compareSemver(a: Semver, b: Semver): Int {
        if (a.major != b.major) return a.major.compareTo(b.major)
        if (a.minor != b.minor) return a.minor.compareTo(b.minor)
        if (a.patch != b.patch) return a.patch.compareTo(b.patch)
        if (a.pre.isEmpty() && b.pre.isEmpty()) return 0
        if (a.pre.isEmpty()) return 1
        if (b.pre.isEmpty()) return -1
        val max = maxOf(a.pre.size, b.pre.size)
        for (i in 0 until max) {
            val pa = a.pre.getOrNull(i) ?: return -1
            val pb = b.pre.getOrNull(i) ?: return 1
            val na = pa.toLongOrNull()
            val nb = pb.toLongOrNull()
            val cmp = when {
                na != null && nb != null -> na.compareTo(nb)
                na != null -> -1
                nb != null -> 1
                else -> pa.compareTo(pb)
            }
            if (cmp != 0) return cmp
        }
        return 0
    }

    private data class Semver(
        val major: Long,
        val minor: Long,
        val patch: Long,
        val pre: List<String>
    )

    private fun emitProgress(
        stage: String,
        progress: Int?,
        downloaded: Long,
        total: Long?,
        message: String
    ) {
        emitEvent(JSONObject().apply {
            put("type", "progress")
            put("stage", stage)
            if (progress != null) put("progress", progress) else put("progress", JSONObject.NULL)
            put("downloaded_bytes", downloaded)
            if (total != null) put("total_bytes", total) else put("total_bytes", JSONObject.NULL)
            put("message", message)
            put("restart_required", false)
        })
    }

    private fun emitError(message: String) {
        emitEvent(JSONObject().apply {
            put("type", "progress")
            put("stage", "error")
            put("progress", JSONObject.NULL)
            put("downloaded_bytes", 0L)
            put("total_bytes", JSONObject.NULL)
            put("message", message)
            put("restart_required", false)
        })
    }

    private fun emitEvent(payload: JSONObject) {
        val json = payload.toString()
        webView.post {
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('$UPDATE_EVENT_NAME', { detail: $json }));",
                null
            )
        }
    }
}
