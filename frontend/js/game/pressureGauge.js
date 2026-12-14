(() => {
  const CC = (window.CoveCapstan = window.CoveCapstan || {});

  const PRESSURE_PULSE_START = 68;
  const PRESSURE_REDLINE_THRESHOLD = 82;

  function computePressurePulseMetrics(pressure, venting = false) {
    const clamped = Math.max(0, Math.min(100, pressure));
    const active = clamped >= PRESSURE_PULSE_START;
    const isRedline = clamped >= PRESSURE_REDLINE_THRESHOLD;

    const progress = active
      ? (clamped - PRESSURE_PULSE_START) / (100 - PRESSURE_PULSE_START)
      : 0;
    const rawIntensity = active ? 0.18 + 0.82 * progress : 0;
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

  CC.PRESSURE_PULSE_START = PRESSURE_PULSE_START;
  CC.PRESSURE_REDLINE_THRESHOLD = PRESSURE_REDLINE_THRESHOLD;
  CC.computePressurePulseMetrics = computePressurePulseMetrics;
})();
