/**
 * Typed DaVinci Black + Liquid Glass Dark Design System tokens & utility classes.
 * Centralizes curved glass surfaces, capsule pills, specular highlights,
 * Resolve Crimson accents, and pop-pop press springs across Creator X Studio.
 */

export const LIQUID_GLASS_THEME = {
  name: 'DaVinci Liquid Glass Black',
  version: '2.0.0',
  colors: {
    canvasVoid: '#08090B',
    canvasDeep: '#0D0E11',
    obsidianPanel: 'rgba(20, 21, 25, 0.72)',
    obsidianElevated: 'rgba(30, 32, 38, 0.70)',
    specularBorder: 'rgba(255, 255, 255, 0.14)',
    strongSpecular: 'rgba(255, 255, 255, 0.26)',
    textPrimary: '#F2F4F7',
    textSecondary: '#9CA3AF',
    crimson: '#EF4444',
    coralRed: '#F04B5B',
    emerald: '#22C55E',
    amber: '#F59E0B',
  },
  radii: {
    capsule: '9999px',
    sheet: '20px',
    card: '16px',
    control: '11px',
  },
} as const;

export const LG_CLASSES = {
  dockCapsule: 'lg-dock-capsule',
  glassSurface: 'lg-glass',
  glassSoft: 'lg-glass-soft',
  glassCard: 'lg-card',
  activePill: 'lg-glass-pill-active',
  circleButton: 'lg-circle-btn lg-pop',
  popButton: 'lg-pop',
  pillPrimary:
    'btn-primary rounded-full inline-flex items-center justify-center gap-1.5 font-semibold text-white cursor-pointer',
  pillSecondary:
    'btn-secondary rounded-full inline-flex items-center justify-center gap-1.5 font-medium cursor-pointer',
  pillCrimson:
    'rounded-full bg-[#F04B5B] hover:bg-[#FF5B6B] text-white font-semibold border border-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_8px_22px_-8px_rgba(239,68,68,0.85)] inline-flex items-center justify-center gap-1.5 cursor-pointer',
  pillGreen:
    'rounded-full bg-[#22C55E] hover:bg-[#34D399] text-black font-semibold border border-white/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_8px_22px_-8px_rgba(34,197,94,0.75)] inline-flex items-center justify-center gap-1.5 cursor-pointer',
} as const;
