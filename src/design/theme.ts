/**
 * Typed Liquid Glass Dark Design System tokens & utility class constants.
 * Centralizes curved glass surfaces, capsule pills, specular highlights,
 * and pop-pop press springs for use across Creator X Studio.
 */

export const LIQUID_GLASS_THEME = {
  name: 'Liquid Glass Dark',
  version: '1.0.0',
  colors: {
    canvasVoid: '#030305',
    canvasDeep: '#06070A',
    obsidianPanel: 'rgba(18, 19, 24, 0.64)',
    obsidianElevated: 'rgba(30, 32, 39, 0.60)',
    specularBorder: 'rgba(255, 255, 255, 0.16)',
    strongSpecular: 'rgba(255, 255, 255, 0.28)',
    textPrimary: '#F5F7FA',
    textSecondary: '#A1A7B3',
    crimson: '#F04B5B',
    appleBlue: '#0A84FF',
    appleGreen: '#30D158',
    amber: '#FF9F0A',
    appleRed: '#FF453A',
  },
  radii: {
    capsule: '9999px',
    sheet: '22px',
    card: '18px',
    control: '12px',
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
    'btn-primary rounded-full inline-flex items-center justify-center gap-1.5 font-medium text-white cursor-pointer',
  pillSecondary:
    'btn-secondary rounded-full inline-flex items-center justify-center gap-1.5 font-medium cursor-pointer',
  pillBlue:
    'rounded-full bg-[#0A84FF] hover:bg-[#2393FF] text-white font-medium border border-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_8px_22px_-8px_rgba(10,132,255,0.85)] inline-flex items-center justify-center gap-1.5 cursor-pointer',
  pillGreen:
    'rounded-full bg-[#30D158] hover:bg-[#3CE065] text-black font-semibold border border-white/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_8px_22px_-8px_rgba(48,209,88,0.8)] inline-flex items-center justify-center gap-1.5 cursor-pointer',
} as const;
