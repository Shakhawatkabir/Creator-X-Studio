/**
 * Typed DaVinci Resolve Neutral Graphite + Crimson Liquid Glass Design Tokens.
 */

export const LIQUID_GLASS_THEME = {
  name: 'DaVinci Liquid Glass Black',
  version: '2.1.0',
  colors: {
    canvasVoid: '#111113',
    canvasDeep: '#151518',
    graphitePanel: 'rgba(33, 33, 37, 0.78)',
    graphiteElevated: 'rgba(45, 45, 50, 0.76)',
    specularBorder: 'rgba(255, 255, 255, 0.13)',
    strongSpecular: 'rgba(255, 255, 255, 0.24)',
    textPrimary: '#F4F4F5',
    textSecondary: '#A1A1AA',
    crimson: '#EF4444',
    coralRed: '#F04B5B',
    emerald: '#22C55E',
    amber: '#F59E0B',
  },
  radii: {
    capsule: '9999px',
    sheet: '18px',
    card: '14px',
    control: '10px',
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
    'rounded-full bg-[#F04B5B] hover:bg-[#FF5B6B] text-white font-semibold border border-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.32),0_8px_22px_-8px_rgba(239,68,68,0.85)] inline-flex items-center justify-center gap-1.5 cursor-pointer',
  pillGreen:
    'rounded-full bg-[#22C55E] hover:bg-[#34D399] text-black font-semibold border border-white/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_8px_22px_-8px_rgba(34,197,94,0.75)] inline-flex items-center justify-center gap-1.5 cursor-pointer',
} as const;
