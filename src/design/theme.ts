/**
 * Typed Hollywood Production Workspace Design Tokens.
 */

export const LIQUID_GLASS_THEME = {
  name: 'Creator X Studio Matte Charcoal',
  version: '3.0.0',
  colors: {
    canvasVoid: '#09090B',
    canvasDeep: '#101012',
    graphitePanel: '#151518',
    graphiteElevated: '#1C1C20',
    specularBorder: '#303036',
    strongSpecular: '#3F3F46',
    textPrimary: '#F4F4F5',
    textSecondary: '#A1A1AA',
    textMuted: '#71717A',
    crimson: '#EF4444',
    coralRed: '#F04B5B',
    accentHover: '#E63850',
    emerald: '#22C55E',
    amber: '#F59E0B',
  },
  radii: {
    capsule: '8px',
    sheet: '10px',
    card: '8px',
    control: '6px',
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
    'btn-primary rounded-md inline-flex items-center justify-center gap-1.5 font-semibold text-white cursor-pointer',
  pillSecondary:
    'btn-secondary rounded-md inline-flex items-center justify-center gap-1.5 font-medium cursor-pointer',
  pillCrimson:
    'rounded-md bg-[#F04B5B] hover:bg-[#E63850] text-white font-semibold border border-[#E63850] inline-flex items-center justify-center gap-1.5 cursor-pointer',
  pillGreen:
    'rounded-md bg-[#22C55E] hover:bg-[#16A34A] text-black font-semibold border border-[#22C55E] inline-flex items-center justify-center gap-1.5 cursor-pointer',
} as const;
