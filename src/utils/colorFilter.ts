import type { ColorGradeSettings } from '../types/studio';

/**
 * Shared DaVinci Resolve-style CSS/Canvas filter builder so Edit, Color,
 * Video Studio, and Deliver Video Renderer all display the EXACT same grade.
 */
export function buildColorGradeFilter(g: ColorGradeSettings): string {
  const wheelShiftHue = (g.lift.r + g.gamma.r + g.gain.r) * 0.25;
  const wheelBright = (g.gain.g + g.gamma.g) * 0.15;
  const brightness = Math.max(20, 100 + g.exposure + wheelBright);
  const contrast = Math.max(20, 100 + g.contrast);
  const saturate = Math.max(0, 100 + g.saturation);
  const hueRotate = g.tint * 0.6 + wheelShiftHue;
  const sepia = Math.max(0, g.temperature * 0.38);

  return `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturate}%) hue-rotate(${hueRotate}deg) sepia(${sepia}%)`;
}
