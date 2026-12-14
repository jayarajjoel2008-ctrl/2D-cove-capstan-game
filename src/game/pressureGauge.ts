export const PRESSURE_PULSE_START = 68;
export const PRESSURE_REDLINE_THRESHOLD = 82;

export interface PressurePulseMetrics {
  /** True once pressure approaches the 82% critical redline threshold (>= 68%). */
  active: boolean;
  /** True once pressure reaches or exceeds the 82% redline threshold. */
  isRedline: boolean;
  /** Normalized urgency intensity in [0, 1] across [68%, 100%]. */
  intensity: number;
  /** CSS pulse animation cycle duration in milliseconds (faster as pressure rises). */
  durationMs: number;
  /** Continuous pulse oscillation frequency in Hz for canvas rendering. */
  frequencyHz: number;
  /** Peak scale factor for the gauge dial indicator. */
  iconScale: number;
  /** Outer glow spread in px for the HUD gauge container. */
  glowSpreadPx: number;
  /** Alpha opacity for the pulse glow in [0, 0.72]. */
  glowAlpha: number;
  /** Dial needle angle in degrees (-210 at 0% -> 0 at 100%, hitting -37.8 at 82% redline). */
  needleAngleDeg: number;
}

export function computePressurePulseMetrics(
  pressure: number,
  venting = false
): PressurePulseMetrics {
  const clamped = Math.max(0, Math.min(100, pressure));
  const active = clamped >= PRESSURE_PULSE_START;
  const isRedline = clamped >= PRESSURE_REDLINE_THRESHOLD;

  const progress = active
    ? (clamped - PRESSURE_PULSE_START) / (100 - PRESSURE_PULSE_START)
    : 0;
  const rawIntensity = active ? 0.18 + 0.82 * progress : 0;
  // Slightly soften visual glow while actively venting, while preserving urgency tempo
  const intensity = venting ? rawIntensity * 0.82 : rawIntensity;

  const durationMs = active ? Math.round(1220 - rawIntensity * 780) : 1220;
  const frequencyHz = Number((1000 / durationMs).toFixed(3));
  const iconScale = active ? Number((1.04 + intensity * 0.1).toFixed(3)) : 1;
  const glowSpreadPx = active ? Math.round(8 + intensity * 18) : 0;
  const glowAlpha = active ? Number((0.2 + intensity * 0.5).toFixed(3)) : 0;
  const needleAngleDeg = -210 + (clamped / 100) * 210;

  return {
    active,
    isRedline,
    intensity: Number(intensity.toFixed(3)),
    durationMs,
    frequencyHz,
    iconScale,
    glowSpreadPx,
    glowAlpha,
    needleAngleDeg,
  };
}
