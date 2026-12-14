import {
  computeRatchetVoiceParams,
  computeSteamVentParams,
  computeTideSurgeParams,
} from './audioParams';
import { SimEvent, SimulationState } from './types';

interface ContinuousAudioNodes {
  // Coastal ocean wash + tide surge bed
  surfSrc: AudioBufferSourceNode;
  surfFilter: BiquadFilterNode;
  surfGain: GainNode;
  rumbleFilter: BiquadFilterNode;
  rumbleGain: GainNode;
  foamSrc: AudioBufferSourceNode;
  foamFilter: BiquadFilterNode;
  foamGain: GainNode;
  // Pressurized boiler steam vent bed
  steamSrc: AudioBufferSourceNode;
  steamNozzleFilter: BiquadFilterNode;
  steamBodyFilter: BiquadFilterNode;
  steamGain: GainNode;
  whistleOsc: OscillatorNode;
  whistleGain: GainNode;
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private beds: ContinuousAudioNodes | null = null;
  private muted = false;
  private wasVenting = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    this.applyMasterMute();
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.applyMasterMute();
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.initGraph(this.ctx);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public silenceLoops(): void {
    if (!this.ctx || !this.beds) return;
    const now = this.ctx.currentTime;
    this.beds.surfGain.gain.setTargetAtTime(0, now, 0.05);
    this.beds.rumbleGain.gain.setTargetAtTime(0, now, 0.05);
    this.beds.foamGain.gain.setTargetAtTime(0, now, 0.05);
    this.beds.steamGain.gain.setTargetAtTime(0, now, 0.04);
    this.beds.whistleGain.gain.setTargetAtTime(0, now, 0.04);
    this.wasVenting = false;
  }

  public dispose(): void {
    if (this.beds) {
      try {
        this.beds.surfSrc.stop();
        this.beds.foamSrc.stop();
        this.beds.steamSrc.stop();
        this.beds.whistleOsc.stop();
      } catch {
        // Ignore already-stopped nodes
      }
      this.beds = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.compressor = null;
    this.whiteNoiseBuffer = null;
    this.pinkNoiseBuffer = null;
  }

  /**
   * Smoothly drives continuous coastal tide surge wash and pressurized steam venting loops
   * from live simulation state.
   */
  public updateContinuous(state: SimulationState, isPlaying: boolean): void {
    if (!this.ctx || !this.beds || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const activePlay = isPlaying && !this.muted;
    const pressureRatio = state.pressure / 100;

    // 1. Coastal Cove Surf & Tide Surge Bed
    const tide = computeTideSurgeParams(
      state.currentPhase,
      state.currentStrength,
      state.elapsedTime,
      activePlay
    );
    this.beds.surfFilter.frequency.setTargetAtTime(tide.surfFreqHz, now, 0.09);
    this.beds.surfFilter.Q.setTargetAtTime(tide.surfQ, now, 0.12);
    this.beds.surfGain.gain.setTargetAtTime(tide.surfGain, now, 0.12);
    this.beds.rumbleFilter.frequency.setTargetAtTime(tide.rumbleFreqHz, now, 0.1);
    this.beds.rumbleGain.gain.setTargetAtTime(tide.rumbleGain, now, 0.12);
    this.beds.foamGain.gain.setTargetAtTime(tide.foamGain, now, 0.1);

    // 2. Pressurized Steam Pressure Venting Bed
    const steam = computeSteamVentParams(pressureRatio, state.player.venting, activePlay);
    if (steam.active && !this.wasVenting) {
      // Crisp brass release valve latch clink on vent open
      this.playValveClink(pressureRatio);
    }
    this.wasVenting = steam.active;

    this.beds.steamNozzleFilter.frequency.setTargetAtTime(steam.nozzleFreqHz, now, 0.06);
    this.beds.steamBodyFilter.frequency.setTargetAtTime(steam.bodyFreqHz, now, 0.06);
    this.beds.steamGain.gain.setTargetAtTime(steam.hissGain, now, 0.05);
    this.beds.whistleOsc.frequency.setTargetAtTime(steam.whistleFreqHz, now, 0.08);
    this.beds.whistleGain.gain.setTargetAtTime(steam.whistleGain, now, 0.06);
  }

  public playEvents(events: SimEvent[], state?: SimulationState): void {
    if (this.muted || events.length === 0) return;
    if (!this.ctx || !this.compressor || this.ctx.state !== 'running') return;

    const pressureRatio = state ? state.pressure / 100 : 0.25;

    for (const ev of events) {
      switch (ev.type) {
        case 'jump':
          // Timber deck push-off thump + crisp air lift
          this.playTone(175, 340, 0.1, 'triangle', 0.11);
          this.playFilteredNoise(0.05, 1100, 1.5, 0.05, 'bandpass', false);
          break;
        case 'land': {
          const weight = ev.intensity ?? 0.65;
          // Wet stone/pier boot thud + light sea-spray splash
          this.playTone(128, 58, 0.08, 'sine', 0.13 * weight);
          this.playFilteredNoise(0.08, 720, 1.1, 0.09 * weight, 'bandpass', true);
          break;
        }
        case 'ratchet_click': {
          const wrapRatio = ev.intensity ?? 0.45;
          this.playCapstanRatchetClick(wrapRatio, pressureRatio);
          break;
        }
        case 'pawl_lock':
          // Heavy iron pawl latch slam + resonant brass harbor confirmation
          this.playFilteredNoise(0.055, 2400, 3.0, 0.13, 'bandpass', false);
          this.playTone(290, 140, 0.075, 'square', 0.11);
          this.playTone(440, 660, 0.12, 'triangle', 0.13, 0.02);
          this.playTone(880, 1100, 0.2, 'sine', 0.1, 0.055);
          break;
        case 'load_transfer':
          // Pressurized steam relief burst + chain slack settle
          this.playSteamBurst(0.32, 3200, 1050, 0.16);
          this.playValveClink(pressureRatio);
          this.playTone(420, 630, 0.15, 'sine', 0.1, 0.03);
          break;
        case 'vent_start':
          // Subtle intermittent pressurized valve sputter accent (continuous bed carries main hiss)
          this.playSteamBurst(0.14, 2900 + pressureRatio * 1200, 1800, 0.055);
          break;
        case 'current_telegraph':
          // Approaching coastal tide swell + resonant brass channel buoy bell
          this.playOceanWaveSwell(0.75, 220, 760, 0.12);
          this.playTone(196, 194, 0.45, 'sine', 0.09, 0.05);
          this.playTone(392, 388, 0.35, 'triangle', 0.045, 0.05);
          break;
        case 'current_surge':
          // Heavy crashing tide surge wave + deep hydro-undertow rush
          this.playOceanWaveSwell(0.95, 1350, 340, 0.19);
          this.playTone(112, 64, 0.48, 'sawtooth', 0.07);
          this.playTone(76, 52, 0.55, 'sine', 0.12);
          break;
        case 'eddy_telegraph':
          // Swirling moon-tide vortex rising cue
          this.playOceanWaveSwell(0.45, 360, 1180, 0.1);
          this.playTone(280, 460, 0.26, 'sine', 0.08);
          break;
        case 'eddy_active':
          // Churning receding whirlpool roar
          this.playOceanWaveSwell(0.55, 980, 390, 0.14);
          this.playTone(215, 132, 0.28, 'triangle', 0.09);
          break;
        case 'eddy_hit':
          // Heavy tide splash knockback
          this.playOceanWaveSwell(0.32, 1200, 360, 0.18);
          this.playTone(195, 82, 0.2, 'sawtooth', 0.13);
          break;
        case 'pressure_warn':
          // Urgent brass boiler pressure gauge tick-ping
          this.playTone(860, 810, 0.08, 'square', 0.065);
          this.playTone(1720, 1680, 0.06, 'sine', 0.045, 0.015);
          break;
        case 'victory':
          // Coastal harbor brass bell triad + celebratory shimmer
          this.playTone(523.25, 523.25, 0.28, 'triangle', 0.15, 0);
          this.playTone(659.25, 659.25, 0.3, 'triangle', 0.15, 0.11);
          this.playTone(783.99, 783.99, 0.46, 'triangle', 0.17, 0.22);
          this.playTone(1046.5, 1046.5, 0.62, 'sine', 0.13, 0.33);
          break;
        case 'defeat':
          // Boiler manifold steam blowout + heavy iron groan
          this.playSteamBurst(0.68, 3600, 680, 0.22);
          this.playTone(240, 92, 0.42, 'sawtooth', 0.13, 0);
          this.playTone(165, 70, 0.48, 'triangle', 0.14, 0.15);
          break;
      }
    }
  }

  private initGraph(ctx: AudioContext): void {
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.setValueAtTime(-14, ctx.currentTime);
    this.compressor.knee.setValueAtTime(18, ctx.currentTime);
    this.compressor.ratio.setValueAtTime(4, ctx.currentTime);
    this.compressor.attack.setValueAtTime(0.004, ctx.currentTime);
    this.compressor.release.setValueAtTime(0.18, ctx.currentTime);

    this.masterGain = ctx.createGain();
    this.masterGain.gain.setValueAtTime(this.muted ? 0 : 0.9, ctx.currentTime);

    this.compressor.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    // Pre-generate reusable white & pink noise buffers once (zero GC per frame)
    this.whiteNoiseBuffer = this.createWhiteNoiseBuffer(ctx, 2.5);
    this.pinkNoiseBuffer = this.createPinkNoiseBuffer(ctx, 4.0);

    // Build continuous coastal surf + tide surge bed & pressurized steam vent bed
    const surfSrc = ctx.createBufferSource();
    surfSrc.buffer = this.pinkNoiseBuffer;
    surfSrc.loop = true;

    const surfFilter = ctx.createBiquadFilter();
    surfFilter.type = 'bandpass';
    surfFilter.frequency.setValueAtTime(340, ctx.currentTime);
    surfFilter.Q.setValueAtTime(0.85, ctx.currentTime);

    const surfGain = ctx.createGain();
    surfGain.gain.setValueAtTime(0, ctx.currentTime);

    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.setValueAtTime(95, ctx.currentTime);
    rumbleFilter.Q.setValueAtTime(0.9, ctx.currentTime);

    const rumbleGain = ctx.createGain();
    rumbleGain.gain.setValueAtTime(0, ctx.currentTime);

    surfSrc.connect(surfFilter);
    surfFilter.connect(surfGain);
    surfGain.connect(this.compressor);

    surfSrc.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(this.compressor);

    // High-frequency foaming current hiss layer
    const foamSrc = ctx.createBufferSource();
    foamSrc.buffer = this.whiteNoiseBuffer;
    foamSrc.loop = true;

    const foamFilter = ctx.createBiquadFilter();
    foamFilter.type = 'bandpass';
    foamFilter.frequency.setValueAtTime(1750, ctx.currentTime);
    foamFilter.Q.setValueAtTime(0.7, ctx.currentTime);

    const foamGain = ctx.createGain();
    foamGain.gain.setValueAtTime(0, ctx.currentTime);

    foamSrc.connect(foamFilter);
    foamFilter.connect(foamGain);
    foamGain.connect(this.compressor);

    // Continuous pressurized boiler steam vent nozzle + pipe body + high-pressure whistle
    const steamSrc = ctx.createBufferSource();
    steamSrc.buffer = this.whiteNoiseBuffer;
    steamSrc.loop = true;

    const steamNozzleFilter = ctx.createBiquadFilter();
    steamNozzleFilter.type = 'bandpass';
    steamNozzleFilter.frequency.setValueAtTime(2400, ctx.currentTime);
    steamNozzleFilter.Q.setValueAtTime(2.0, ctx.currentTime);

    const steamBodyFilter = ctx.createBiquadFilter();
    steamBodyFilter.type = 'bandpass';
    steamBodyFilter.frequency.setValueAtTime(720, ctx.currentTime);
    steamBodyFilter.Q.setValueAtTime(1.1, ctx.currentTime);

    const steamGain = ctx.createGain();
    steamGain.gain.setValueAtTime(0, ctx.currentTime);

    steamSrc.connect(steamNozzleFilter);
    steamSrc.connect(steamBodyFilter);
    steamNozzleFilter.connect(steamGain);
    steamBodyFilter.connect(steamGain);
    steamGain.connect(this.compressor);

    const whistleOsc = ctx.createOscillator();
    whistleOsc.type = 'sine';
    whistleOsc.frequency.setValueAtTime(1800, ctx.currentTime);
    const whistleGain = ctx.createGain();
    whistleGain.gain.setValueAtTime(0, ctx.currentTime);
    whistleOsc.connect(whistleGain);
    whistleGain.connect(this.compressor);

    surfSrc.start();
    foamSrc.start();
    steamSrc.start();
    whistleOsc.start();

    this.beds = {
      surfSrc,
      surfFilter,
      surfGain,
      rumbleFilter,
      rumbleGain,
      foamSrc,
      foamFilter,
      foamGain,
      steamSrc,
      steamNozzleFilter,
      steamBodyFilter,
      steamGain,
      whistleOsc,
      whistleGain,
    };
  }

  private applyMasterMute(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.9, now, 0.03);
    if (this.muted) {
      this.silenceLoops();
    }
  }

  private playCapstanRatchetClick(wrapRatio: number, pressureRatio: number): void {
    const jitter = 0.94 + Math.random() * 0.12;
    const v = computeRatchetVoiceParams(wrapRatio, pressureRatio, jitter);

    // 1. Crisp metallic gear-tooth transient snap
    this.playFilteredNoise(0.024, v.snapFilterHz, 3.8, v.gain * 1.15, 'bandpass', false);
    // 2. Cast-iron pawl strike impact drop
    this.playTone(v.pawlStartHz, v.pawlEndHz, 0.055, 'square', v.gain * 0.72);
    // 3. Anchor chain link clink (inharmonic metallic ping pair)
    this.playTone(v.chainClinkHz, v.chainClinkHz * 0.88, 0.048, 'triangle', v.gain * 0.55, 0.008);
    this.playTone(v.chainOvertoneHz, v.chainOvertoneHz * 0.92, 0.036, 'sine', v.gain * 0.36, 0.012);
  }

  private playValveClink(pressureRatio: number): void {
    const base = 1150 + pressureRatio * 340;
    this.playTone(base, base * 0.72, 0.045, 'triangle', 0.09);
    this.playTone(base * 1.62, base * 1.48, 0.035, 'sine', 0.05, 0.008);
  }

  private playSteamBurst(
    duration: number,
    freqStart: number,
    freqEnd: number,
    volume: number
  ): void {
    if (!this.ctx || !this.compressor || !this.whiteNoiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.8, now);
    filter.frequency.setValueAtTime(freqStart, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(180, freqEnd), now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.compressor);

    const offset = Math.random() * 1.2;
    src.start(now, offset, duration + 0.03);
  }

  private playOceanWaveSwell(
    duration: number,
    freqStart: number,
    freqEnd: number,
    volume: number
  ): void {
    if (!this.ctx || !this.compressor || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.15, now);
    filter.frequency.setValueAtTime(freqStart, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqEnd), now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.14, duration * 0.28));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.compressor);

    const offset = Math.random() * 2.0;
    src.start(now, offset, duration + 0.04);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ): void {
    if (!this.ctx || !this.compressor) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.compressor);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playFilteredNoise(
    duration: number,
    filterFreq: number,
    q: number,
    volume: number,
    filterType: BiquadFilterType,
    usePink: boolean
  ): void {
    if (!this.ctx || !this.compressor) return;
    const buffer = usePink ? this.pinkNoiseBuffer : this.whiteNoiseBuffer;
    if (!buffer) return;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(q, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.compressor);
    src.start(now, Math.random() * 1.2, duration + 0.02);
  }

  private createWhiteNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private createPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buffer;
  }
}
