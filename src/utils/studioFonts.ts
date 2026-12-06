/**
 * Built-in Free Studio Fonts (Google Fonts + Global Multi-Language Unicode)
 * + Local OS System Font Access (`window.queryLocalFonts`)
 */

export interface StudioFontGroup {
  group: string;
  fonts: string[];
}

export const BUILT_IN_FREE_FONT_GROUPS: StudioFontGroup[] = [
  {
    group: 'Modern Sans (Free Built-in)',
    fonts: [
      'Inter',
      'Montserrat',
      'Poppins',
      'Roboto',
      'Plus Jakarta Sans',
      'DM Sans',
      'Open Sans',
      'Lato',
      'Outfit',
      'Space Grotesk',
    ],
  },
  {
    group: 'Cinema & Viral Display (Free Built-in)',
    fonts: [
      'Bebas Neue',
      'Oswald',
      'Anton',
      'Cinzel',
      'Playfair Display',
      'Syne',
      'Rubik',
      'Archivo Black',
      'Bangers',
    ],
  },
  {
    group: 'Editorial Serif (Free Built-in)',
    fonts: ['Merriweather', 'Lora', 'Cormorant Garamond'],
  },
  {
    group: 'Monospace & Tech (Free Built-in)',
    fonts: ['JetBrains Mono', 'Fira Code'],
  },
  {
    group: 'Global Multi-Language Unicode (Free Built-in)',
    fonts: [
      'Noto Sans',
      'Noto Sans Bengali',
      'Noto Sans Devanagari',
      'Noto Sans Arabic',
      'Noto Sans JP',
      'Noto Sans KR',
      'Noto Sans SC',
    ],
  },
];

export const COMMON_SYSTEM_FONTS: string[] = [
  'Segoe UI',
  'Arial',
  'Helvetica Neue',
  'Impact',
  'Georgia',
  'Times New Roman',
  'Trebuchet MS',
  'Verdana',
  'Calibri',
  'Consolas',
  'Courier New',
  'Tahoma',
];

export const ALL_BUILT_IN_FREE_FONTS: string[] = BUILT_IN_FREE_FONT_GROUPS.flatMap(
  (g) => g.fonts
);

let cachedLocalFonts: string[] | null = null;

interface LocalFontDataLike {
  family?: string;
}

/**
 * Discovers all fonts installed on the user's operating system via the
 * Chromium Local Font Access API (`window.queryLocalFonts()`).
 * Gracefully falls back to `COMMON_SYSTEM_FONTS` if unsupported or denied.
 */
export async function loadLocalSystemFonts(): Promise<{
  fonts: string[];
  source: 'os-api' | 'fallback';
}> {
  if (cachedLocalFonts && cachedLocalFonts.length > 0) {
    return { fonts: cachedLocalFonts, source: 'os-api' };
  }

  if (typeof window !== 'undefined') {
    const win = window as unknown as {
      queryLocalFonts?: () => Promise<LocalFontDataLike[]>;
    };
    if (typeof win.queryLocalFonts === 'function') {
      try {
        const list = await win.queryLocalFonts();
        const seen = new Set<string>();
        for (const item of list) {
          const fam = String(item?.family || '').trim();
          if (fam) seen.add(fam);
        }
        const sorted = [...seen].sort((a, b) => a.localeCompare(b));
        if (sorted.length > 0) {
          cachedLocalFonts = sorted;
          return { fonts: sorted, source: 'os-api' };
        }
      } catch {
        // Permission denied or unavailable; fall through to standard OS fonts
      }
    }
  }

  return { fonts: [...COMMON_SYSTEM_FONTS], source: 'fallback' };
}

export function getMergedFontList(osFonts: string[] = []): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const f of [...ALL_BUILT_IN_FREE_FONTS, ...osFonts, ...COMMON_SYSTEM_FONTS]) {
    const key = f.trim();
    if (!key || seen.has(key.toLowerCase())) continue;
    seen.add(key.toLowerCase());
    merged.push(key);
  }
  return merged;
}
