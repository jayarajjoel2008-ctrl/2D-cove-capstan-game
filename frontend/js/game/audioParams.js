(() => {
  const CC = (window.CoveCapstan = window.CoveCapstan || {});

  function clamp01(value) {
    if (!Number.isFinite(value)) return 0;
    return Math.max(0, Math.min(1, value));
  }

  function computeRatchetVoiceParams(wrapRatio, pressureRatio, jitter = 1) {
    const w = clamp01(wrapRatio);
    const p = clamp01(pressureRatio);
    const j = Math.max(0.88, Math.min(1.12, jitter));

    const tensionShift = 1 + w * 0.28 + p * 0.18;
    return {
      pawlStartHz: Math.round(520 * tensionShift * j),
      pawlEndHz: Math.round(185 * (1 + w * 0.14) * j),
      chainClinkHz: Math.round(1420 * tensionShift * j),
      chainOvertoneHz: Math.round(2180 * tensionShift * j),
      snapFilterHz: Math.round((2900 + p * 1100) * j),
      gain: Number((0.11 + w * 0.04 + p * 0.03).toFixed(4)),
    };
  }

  function computeSteamVentParams(pressureRatio, isVenting, isPlaying) {
    const p = clamp01(pressureRatio);
    if (!isPlaying || !isVenting || p <= 0.01) {
      return {
        active: false,
        hissGain: 0,
        nozzleFreqHz: 1800,
        bodyFreqHz: 550,
        whistleGain: 0,
        whistleFreqHz: 1650,
        reverbSendGain: 0,
        reverbFilterHz: 2200,
      };
    }

    const hissGain = Number((0.045 + Math.pow(p, 0.85) * 0.145).toFixed(4));
    const nozzleFreqHz = Math.round(1850 + p * 2350);
    const bodyFreqHz = Math.round(520 + p * 540);
    const whistleAmt = p > 0.52 ? (p - 0.52) / 0.48 : 0;
    const whistleGain = Number((whistleAmt * 0.038).toFixed(4));
    const whistleFreqHz = Math.round(1580 + p * 780);
    const reverbSendGain = Number((0.18 + Math.pow(p, 0.85) * 0.44).toFixed(4));
    const reverbFilterHz = Math.round(2200 + p * 1800);

    return {
      active: true,
      hissGain,
      nozzleFreqHz,
      bodyFreqHz,
      whistleGain,
      whistleFreqHz,
      reverbSendGain,
      reverbFilterHz,
    };
  }

  function computeTideSurgeParams(currentPhase, currentStrength, elapsedTime, isPlaying) {
    if (!isPlaying) {
      return {
        surfGain: 0,
        surfFreqHz: 320,
        surfQ: 0.9,
        rumbleGain: 0,
        rumbleFreqHz: 90,
        foamGain: 0,
      };
    }

    const s = clamp01(currentStrength);
    const waveLfo = 0.5 + 0.5 * Math.sin(elapsedTime * (0.85 + s * 1.15));
    const phaseBoost = currentPhase === 'surge' ? 1 : currentPhase === 'telegraph' ? 0.55 : 0;

    const surfGain = Number((0.024 + s * 0.068 + phaseBoost * 0.022 + waveLfo * 0.014).toFixed(4));
    const surfFreqHz = Math.round(310 + s * 620 + waveLfo * (120 + s * 180));
    const surfQ = Number((0.8 + s * 0.65).toFixed(3));
    const rumbleGain = Number((0.015 + s * 0.075 + phaseBoost * 0.025).toFixed(4));
    const rumbleFreqHz = Math.round(78 + s * 52);
    const foamGain = Number((0.006 + s * 0.052 + (currentPhase === 'surge' ? 0.025 : 0)).toFixed(4));

    return {
      surfGain,
      surfFreqHz,
      surfQ,
      rumbleGain,
      rumbleFreqHz,
      foamGain,
    };
  }

  function computeRainBedParams(weatherIntensity, isPlaying) {
    if (!isPlaying) {
      return { gain: 0, filterHz: 2400 };
    }
    const w = clamp01(weatherIntensity);
    if (w <= 0.01) {
      return { gain: 0, filterHz: 2400 };
    }
    return {
      gain: Number((0.008 + Math.pow(w, 1.1) * 0.052).toFixed(4)),
      filterHz: Math.round(2100 + w * 1700),
    };
  }

  const BELL_PROFILES = {
    surge: { baseFreqHz: 587.33, strikes: 2, gainMult: 1.08, strikeDelaySec: 0.19 },
    peak_shift: { baseFreqHz: 587.33, strikes: 2, gainMult: 1.04, strikeDelaySec: 0.19 },
    telegraph: { baseFreqHz: 659.25, strikes: 1, gainMult: 0.92, strikeDelaySec: 0 },
    onset: { baseFreqHz: 659.25, strikes: 1, gainMult: 0.95, strikeDelaySec: 0 },
    squall_marker: { baseFreqHz: 698.46, strikes: 1, gainMult: 0.88, strikeDelaySec: 0 },
    calm: { baseFreqHz: 739.99, strikes: 1, gainMult: 0.72, strikeDelaySec: 0 },
    dissipate: { baseFreqHz: 739.99, strikes: 1, gainMult: 0.76, strikeDelaySec: 0 },
  };

  function computeShipBellParams(kind = 'onset', intensity = 0.8) {
    const profile = BELL_PROFILES[kind] || BELL_PROFILES.onset;
    const strength = clamp01(Number.isFinite(intensity) ? intensity : 0.8);
    const dynamicScale = (0.72 + strength * 0.36) * profile.gainMult;
    const f0 = profile.baseFreqHz;

    // Cast-bronze ship's bell inharmonic partials (hum, prime, minor-third tierce, quint, nominal, sparkle)
    const partials = [
      { ratio: 0.5, freqHz: Number((f0 * 0.5).toFixed(2)), gain: Number((0.055 * dynamicScale).toFixed(4)), durationSec: 1.35 },
      { ratio: 1.0, freqHz: Number(f0.toFixed(2)), gain: Number((0.095 * dynamicScale).toFixed(4)), durationSec: 1.15 },
      { ratio: 1.189, freqHz: Number((f0 * 1.189).toFixed(2)), gain: Number((0.068 * dynamicScale).toFixed(4)), durationSec: 0.88 },
      { ratio: 1.505, freqHz: Number((f0 * 1.505).toFixed(2)), gain: Number((0.044 * dynamicScale).toFixed(4)), durationSec: 0.64 },
      { ratio: 2.008, freqHz: Number((f0 * 2.008).toFixed(2)), gain: Number((0.036 * dynamicScale).toFixed(4)), durationSec: 0.46 },
      { ratio: 2.98, freqHz: Number((f0 * 2.98).toFixed(2)), gain: Number((0.02 * dynamicScale).toFixed(4)), durationSec: 0.24 },
    ];

    return {
      kind: profile === BELL_PROFILES[kind] ? kind : 'onset',
      baseFreqHz: f0,
      strikes: profile.strikes,
      strikeDelaySec: profile.strikeDelaySec,
      clapperHz: Math.round(f0 * 5.2),
      clapperGain: Number((0.065 * dynamicScale).toFixed(4)),
      partials,
    };
  }

  CC.computeRatchetVoiceParams = computeRatchetVoiceParams;
  CC.computeSteamVentParams = computeSteamVentParams;
  CC.computeTideSurgeParams = computeTideSurgeParams;
  CC.computeRainBedParams = computeRainBedParams;
  CC.computeShipBellParams = computeShipBellParams;
})();
