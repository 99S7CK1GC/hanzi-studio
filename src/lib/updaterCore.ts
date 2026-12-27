export interface SemverVersion {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

const NUMERIC_RE = /^\d+$/;
const PRERELEASE_ID_RE = /^[0-9A-Za-z-]+$/;

export function parseSemver(raw: string): SemverVersion | null {
  const trimmed = raw.trim();
  const stripped = trimmed.replace(/^[vV]/, "");
  if (!stripped) return null;

  const withoutBuild = stripped.split("+", 1)[0];
  const dashIndex = withoutBuild.indexOf("-");
  const core = dashIndex >= 0 ? withoutBuild.slice(0, dashIndex) : withoutBuild;
  const preRaw = dashIndex >= 0 ? withoutBuild.slice(dashIndex + 1) : null;

  const parts = core.split(".");
  if (parts.length < 1 || parts.length > 3) return null;
  for (const part of parts) {
    if (!NUMERIC_RE.test(part)) return null;
  }

  const major = Number(parts[0]);
  const minor = parts[1] !== undefined ? Number(parts[1]) : 0;
  const patch = parts[2] !== undefined ? Number(parts[2]) : 0;
  if (!Number.isSafeInteger(major) || !Number.isSafeInteger(minor) || !Number.isSafeInteger(patch)) {
    return null;
  }

  let prerelease: string[] = [];
  if (preRaw !== null) {
    if (!preRaw) return null;
    const ids = preRaw.split(".");
    if (ids.some((id) => !id || !PRERELEASE_ID_RE.test(id))) return null;
    prerelease = ids;
  }

  return { major, minor, patch, prerelease };
}

export function compareSemver(a: SemverVersion, b: SemverVersion): number {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;

  const aEmpty = a.prerelease.length === 0;
  const bEmpty = b.prerelease.length === 0;
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;

  const max = Math.max(a.prerelease.length, b.prerelease.length);
  for (let i = 0; i < max; i += 1) {
    const pa = a.prerelease[i];
    const pb = b.prerelease[i];
    if (pa === undefined) return -1;
    if (pb === undefined) return 1;
    const aNum = NUMERIC_RE.test(pa);
    const bNum = NUMERIC_RE.test(pb);
    if (aNum && bNum) {
      const diff = Number(pa) - Number(pb);
      if (diff !== 0) return diff;
    } else if (aNum) {
      return -1;
    } else if (bNum) {
      return 1;
    } else if (pa !== pb) {
      return pa < pb ? -1 : 1;
    }
  }
  return 0;
}

export function isNewerVersion(current: string, latest: string): boolean {
  const cur = parseSemver(current);
  const lat = parseSemver(latest);
  if (!cur || !lat) return false;
  return compareSemver(lat, cur) > 0;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return "0 B";
  }
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx += 1;
  }
  return `${value >= 10 ? value.toFixed(1) : value.toFixed(2)} ${units[unitIdx]}`;
}
