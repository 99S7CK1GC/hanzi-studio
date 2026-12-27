import assert from "node:assert/strict";
import { test } from "node:test";
import { formatBytes, isNewerVersion, parseSemver } from "./updaterCore.ts";

test("parseSemver parses v-prefix, core versions, prereleases, and build metadata", () => {
  assert.deepEqual(parseSemver("v0.3.0"), {
    major: 0,
    minor: 3,
    patch: 0,
    prerelease: [],
  });
  assert.deepEqual(parseSemver("1.2"), {
    major: 1,
    minor: 2,
    patch: 0,
    prerelease: [],
  });
  assert.deepEqual(parseSemver("V2.0.1-beta.2+build.99"), {
    major: 2,
    minor: 0,
    patch: 1,
    prerelease: ["beta", "2"],
  });
  assert.equal(parseSemver(""), null);
  assert.equal(parseSemver("1.2.3.4"), null);
  assert.equal(parseSemver("1.2.3-"), null);
  assert.equal(parseSemver("1.x.3"), null);
  assert.equal(parseSemver("abc"), null);
});

test("isNewerVersion compares releases and prereleases per SemVer 2.0.0", () => {
  assert.equal(isNewerVersion("0.3.0", "0.3.1"), true);
  assert.equal(isNewerVersion("0.3.0", "v0.4.0"), true);
  assert.equal(isNewerVersion("v0.3.0", "1.0.0"), true);
  assert.equal(isNewerVersion("0.3.0", "v0.3.0"), false);
  assert.equal(isNewerVersion("0.3.1", "0.3.0"), false);
  assert.equal(isNewerVersion("0.3.0", "0.3.0+sha.abc"), false);

  assert.equal(isNewerVersion("0.4.0-alpha.1", "0.4.0"), true);
  assert.equal(isNewerVersion("0.4.0-alpha.2", "0.4.0-alpha.10"), true);
  assert.equal(isNewerVersion("0.4.0-alpha", "0.4.0-beta"), true);
  assert.equal(isNewerVersion("0.4.0", "0.4.0-rc.1"), false);
  assert.equal(isNewerVersion("bad", "1.0.0"), false);
});

test("formatBytes produces concise human-readable sizes", () => {
  assert.equal(formatBytes(0), "0 B");
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(1024), "1.00 KB");
  assert.equal(formatBytes(15 * 1024), "15.0 KB");
  assert.equal(formatBytes(7.4 * 1024 * 1024), "7.40 MB");
  assert.equal(formatBytes(42.3 * 1024 * 1024), "42.3 MB");
  assert.equal(formatBytes(-10), "0 B");
  assert.equal(formatBytes(null), "0 B");
});
