import { CurrentPhase } from './types';

export interface RatchetVoiceParams {
  pawlStartHz: number;
  pawlEndHz: number;
  chainClinkHz: number;
  chainOvertoneHz: number;
  snapFilterHz: number;
  gain: number;
}

export interface SteamVentParams {
  active: boolean;
  hissGain: number;
  nozzleFreqHz: number;
  bodyFreqHz: number;
  whistleGain: number;
  whistleFreqHz: number;
}

export interface TideSurgeBedParams {
  surfGain: number;
  surfFreqHz: number;
  surfQ: number;
  rumbleGain: number;
  rumbleFreqHz: number;
  foamGain: number;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/**
 * Computes frequency and gain parameters for a layered metallic capstan ratchet tooth click.
 * As chain wrap tension and boiler pressure increase, the pawl strike and iron chain clink
 * tighten upward in pitch for clear diegetic feedback.
 */
export function computeRatchetVoiceParams(
  wrapRatio: number,
  pressureRatio: number,
  jitter = 1
): RatchetVoiceParams {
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

/**
 * Computes continuous pressurized steam venting filter & gain curves.
 * Scales nozzle brightness, hiss volume, and high-pressure kettle whistle
 * continuously with central boiler pressure.
 */
export function computeSteamVentParams(
  pressureRatio: number,
  isVenting: boolean,
  isPlaying: boolean
): SteamVentParams {
  const p = clamp01(pressureRatio);
  if (!isPlaying || !isVenting || p <= 0.01) {
    return {
      active: false,
      hissGain: 0,
      nozzleFreqHz: 1800,
      bodyFreqHz: 550,
      whistleGain: 0,
      whistleFreqHz: 1650,
    };
  }

  const hissGain = Number((0.045 + Math.pow(p, 0.85) * 0.145).toFixed(4));
  const nozzleFreqHz = Math.round(1850 + p * 2350);
  const bodyFreqHz = Math.round(520 + p * 540);
  const whistleAmt = p > 0.52 ? (p - 0.52) / 0.48 : 0;
  const whistleGain = Number((whistleAmt * 0.038).toFixed(4));
  const whistleFreqHz = Math.round(1580 + p * 780);

  return {
    active: true,
    hissGain,
    nozzleFreqHz,
    bodyFreqHz,
    whistleGain,
    whistleFreqHz,
  };
}

/**
 * Computes continuous coastal cove ocean wash and shifting tide surge synthesis parameters.
 * Transitions smoothly from gentle sheltered cove surf in 'calm', to rising swell in 'telegraph',
 * to crashing rushing current wash + deep hydro-rumble in 'surge'.
 */
export function computeTideSurgeParams(
  currentPhase: CurrentPhase,
  currentStrength: number,
  elapsedTime: number,
  isPlaying: boolean
): TideSurgeBedParams {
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
