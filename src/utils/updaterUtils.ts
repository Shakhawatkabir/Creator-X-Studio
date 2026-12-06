export const APP_DISPLAY_VERSION = '1.0';
export const APP_SEMVER = '0.1.0';

export const SPLASH_BOOT_PHASES: readonly string[] = [
  'CHECKING ENGINE & MODULES',
  'INITIALIZING AI AGENT WORKFORCE',
  'HYDRATING MEDIA VAULT & FONTS',
  'LOADING TIMELINE & COLOR ENGINE',
  'LAUNCHING CREATOR X STUDIO',
];

/**
 * Compares two semver strings (e.g. "0.1.0" vs "v0.2.0").
 * Returns true strictly when `latest` represents a newer release than `current`.
 */
export function isNewerVersion(current: string, latest: string): boolean {
  const parse = (raw: string): [number, number, number] | null => {
    const clean = String(raw || '')
      .trim()
      .replace(/^v/i, '')
      .split(/[-+]/)[0];
    if (!clean) return null;
    const parts = clean.split('.');
    if (parts.length === 0 || parts.length > 4) return null;
    const nums = parts.map((p) => Number(p));
    if (nums.some((n) => !Number.isInteger(n) || n < 0)) return null;
    return [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0];
  };

  const a = parse(current);
  const b = parse(latest);
  if (!a || !b) return false;

  for (let i = 0; i < 3; i += 1) {
    if (b[i] > a[i]) return true;
    if (b[i] < a[i]) return false;
  }
  return false;
}
