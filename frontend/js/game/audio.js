(() => {
  const CC = (window.CoveCapstan = window.CoveCapstan || {});

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.whiteNoiseBuffer = null;
      this.pinkNoiseBuffer = null;
      this.beds = null;
      this.muted = false;
      this.wasVenting = false;
    }

    isMuted() {
      return this.muted;
    }

    setMuted(mute) {
      this.muted = mute;
      this._applyMasterMute();
    }

    toggleMute() {
      this.muted = !this.muted;
      this._applyMasterMute();
      return this.muted;
    }

    unlock() {
      if (typeof window === 'undefined') return;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
          this._initGraph(this.ctx);
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    silenceLoops() {
      if (!this.ctx || !this.beds) return;
      const now = this.ctx.currentTime;
      this.beds.surfGain.gain.setTargetAtTime(0, now, 0.05);
      this.beds.rumbleGain.gain.setTargetAtTime(0, now, 0.05);
      this.beds.foamGain.gain.setTargetAtTime(0, now, 0.05);
      this.beds.steamGain.gain.setTargetAtTime(0, now, 0.04);
      this.beds.whistleGain.gain.setTargetAtTime(0, now, 0.04);
      this.beds.steamReverbSend.gain.setTargetAtTime(0, now, 0.04);
      this.beds.reverbReturnGain.gain.setTargetAtTime(0, now, 0.05);
      this.beds.rainGain.gain.setTargetAtTime(0, now, 0.06);
      this.wasVenting = false;
    }

    dispose() {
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

    updateContinuous(state, isPlaying) {
      if (!this.ctx || !this.beds || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;

      const activePlay = isPlaying && !this.muted;
      const pressureRatio = state.pressure / 100;

      const tide = CC.computeTideSurgeParams(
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

      const steam = CC.computeSteamVentParams(pressureRatio, state.player.venting, activePlay);
      if (steam.active && !this.wasVenting) {
        this._playValveClink(pressureRatio);
      }
      this.wasVenting = steam.active;

      this.beds.steamNozzleFilter.frequency.setTargetAtTime(steam.nozzleFreqHz, now, 0.06);
      this.beds.steamBodyFilter.frequency.setTargetAtTime(steam.bodyFreqHz, now, 0.06);
      this.beds.steamGain.gain.setTargetAtTime(steam.hissGain, now, 0.05);
      this.beds.whistleOsc.frequency.setTargetAtTime(steam.whistleFreqHz, now, 0.08);
      this.beds.whistleGain.gain.setTargetAtTime(steam.whistleGain, now, 0.06);
      this.beds.steamReverbSend.gain.setTargetAtTime(steam.reverbSendGain, now, 0.08);
      this.beds.reverbToneFilter.frequency.setTargetAtTime(steam.reverbFilterHz, now, 0.08);
      this.beds.reverbReturnGain.gain.setTargetAtTime(activePlay ? 0.85 : 0, now, 0.05);

      const weatherIntensity = state.weather ? state.weather.intensity : 0;
      const rain =
        typeof CC.computeRainBedParams === 'function'
          ? CC.computeRainBedParams(weatherIntensity, activePlay)
          : { gain: 0, filterHz: 2400 };
      this.beds.rainFilter.frequency.setTargetAtTime(rain.filterHz, now, 0.14);
      this.beds.rainGain.gain.setTargetAtTime(rain.gain, now, 0.14);
    }

    playEvents(events, state) {
      if (this.muted || events.length === 0) return;
      if (!this.ctx || !this.compressor || this.ctx.state !== 'running') return;

      const pressureRatio = state ? state.pressure / 100 : 0.25;

      for (const ev of events) {
        switch (ev.type) {
          case 'jump':
            this._playTone(175, 340, 0.1, 'triangle', 0.11);
            this._playFilteredNoise(0.05, 1100, 1.5, 0.05, 'bandpass', false);
            break;
          case 'land': {
            const weight = ev.intensity ?? 0.65;
            this._playTone(128, 58, 0.08, 'sine', 0.13 * weight);
            this._playFilteredNoise(0.08, 720, 1.1, 0.09 * weight, 'bandpass', true);
            break;
          }
          case 'ratchet_click': {
            const wrapRatio = ev.intensity ?? 0.45;
            this._playCapstanRatchetClick(wrapRatio, pressureRatio);
            break;
          }
          case 'pawl_lock':
            this._playFilteredNoise(0.055, 2400, 3.0, 0.13, 'bandpass', false);
            this._playTone(290, 140, 0.075, 'square', 0.11);
            this._playTone(440, 660, 0.12, 'triangle', 0.13, 0.02);
            this._playTone(880, 1100, 0.2, 'sine', 0.1, 0.055);
            break;
          case 'load_transfer':
            this._playSteamBurst(0.32, 3200, 1050, 0.16);
            this._playValveClink(pressureRatio);
            this._playTone(420, 630, 0.15, 'sine', 0.1, 0.03);
            break;
        case 'vent_start': {
            const intensity = Math.max(0.2, Math.min(1, ev.intensity ?? 0.7));
            this._playSteamBurst(
              0.16 + intensity * 0.14,
              2700 + intensity * 1450,
              1550 - intensity * 350,
              0.055 + intensity * 0.045
            );
            break;
          }
          case 'current_telegraph':
            this._playOceanWaveSwell(0.75, 220, 760, 0.12);
            this._playTone(196, 194, 0.45, 'sine', 0.09, 0.05);
            this._playTone(392, 388, 0.35, 'triangle', 0.045, 0.05);
            this.playShipBellChime('telegraph', ev.intensity ?? 0.6);
            break;
          case 'current_surge':
            this._playOceanWaveSwell(0.95, 1350, 340, 0.19);
            this._playTone(112, 64, 0.48, 'sawtooth', 0.07);
            this._playTone(76, 52, 0.55, 'sine', 0.12);
            this.playShipBellChime('surge', ev.intensity ?? 0.9);
            break;
          case 'current_calm':
            this._playOceanWaveSwell(0.65, 520, 210, 0.08);
            this.playShipBellChime('calm', ev.intensity ?? 0.45);
            break;
          case 'weather_squall_transition':
            this.playShipBellChime(ev.kind || 'onset', ev.intensity ?? 0.75);
            break;
          case 'eddy_telegraph':
            this._playOceanWaveSwell(0.45, 360, 1180, 0.1);
            this._playTone(280, 460, 0.26, 'sine', 0.08);
            break;
          case 'eddy_active':
            this._playOceanWaveSwell(0.55, 980, 390, 0.14);
            this._playTone(215, 132, 0.28, 'triangle', 0.09);
            break;
          case 'eddy_hit':
            this._playOceanWaveSwell(0.32, 1200, 360, 0.18);
            this._playTone(195, 82, 0.2, 'sawtooth', 0.13);
            break;
          case 'barge_dock_slam': {
            const slamAmt = Math.max(0.35, Math.min(1, ev.intensity ?? 0.8));
            this._playOceanWaveSwell(0.42 + slamAmt * 0.18, 1650, 320, 0.14 + slamAmt * 0.08);
            this._playTone(104, 44, 0.24, 'triangle', 0.14 + slamAmt * 0.06);
            this._playFilteredNoise(0.11, 1900, 1.4, 0.09 + slamAmt * 0.05, 'bandpass', false);
            break;
          }
          case 'pressure_warn':
            this._playTone(860, 810, 0.08, 'square', 0.065);
            this._playTone(1720, 1680, 0.06, 'sine', 0.045, 0.015);
            break;
          case 'chain_strain_alarm': {
            const strainAmt = Math.max(0.1, Math.min(1, ev.intensity ?? 0.5));
            // Strained steel wire creak-ping + dual-tone maritime snap alarm
            this._playTone(1340 + strainAmt * 360, 1620 + strainAmt * 420, 0.095, 'triangle', 0.11);
            this._playTone(740, 710, 0.11, 'sawtooth', 0.075, 0.02);
            this._playTone(990 + strainAmt * 140, 950 + strainAmt * 140, 0.1, 'square', 0.065, 0.11);
            break;
          }
          case 'chain_snap':
            this._playFilteredNoise(0.14, 2800, 2.2, 0.2, 'bandpass', false);
            this._playTone(480, 95, 0.26, 'sawtooth', 0.16);
            this._playSteamBurst(0.24, 2600, 900, 0.12);
            break;
          case 'victory':
            this._playTone(523.25, 523.25, 0.28, 'triangle', 0.15, 0);
            this._playTone(659.25, 659.25, 0.3, 'triangle', 0.15, 0.11);
            this._playTone(783.99, 783.99, 0.46, 'triangle', 0.17, 0.22);
            this._playTone(1046.5, 1046.5, 0.62, 'sine', 0.13, 0.33);
            break;
          case 'defeat':
            this._playSteamBurst(0.68, 3600, 680, 0.22);
            this._playTone(240, 92, 0.42, 'sawtooth', 0.13, 0);
            this._playTone(165, 70, 0.48, 'triangle', 0.14, 0.15);
            break;
        }
      }
    }

    _initGraph(ctx) {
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

      this.whiteNoiseBuffer = this._createWhiteNoiseBuffer(ctx, 2.5);
      this.pinkNoiseBuffer = this._createPinkNoiseBuffer(ctx, 4.0);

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

      // Coastal cove cliffside acoustic reverberation bus (Convolver + warm stone damping)
      const reverbConvolver = ctx.createConvolver();
      reverbConvolver.buffer = this._createCoveReverbBuffer(ctx, 1.7, 2.7);

      const reverbToneFilter = ctx.createBiquadFilter();
      reverbToneFilter.type = 'lowpass';
      reverbToneFilter.frequency.setValueAtTime(2600, ctx.currentTime);
      reverbToneFilter.Q.setValueAtTime(0.65, ctx.currentTime);

      const reverbReturnGain = ctx.createGain();
      reverbReturnGain.gain.setValueAtTime(0.85, ctx.currentTime);

      reverbConvolver.connect(reverbToneFilter);
      reverbToneFilter.connect(reverbReturnGain);
      reverbReturnGain.connect(this.compressor);

      const steamReverbSend = ctx.createGain();
      steamReverbSend.gain.setValueAtTime(0, ctx.currentTime);
      steamGain.connect(steamReverbSend);
      whistleGain.connect(steamReverbSend);
      steamReverbSend.connect(reverbConvolver);

      const burstReverbSend = ctx.createGain();
      burstReverbSend.gain.setValueAtTime(0.42, ctx.currentTime);
      burstReverbSend.connect(reverbConvolver);

      // Coastal rain patter bed reusing white-noise buffer source
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.setValueAtTime(2400, ctx.currentTime);
      rainFilter.Q.setValueAtTime(0.65, ctx.currentTime);

      const rainGain = ctx.createGain();
      rainGain.gain.setValueAtTime(0, ctx.currentTime);

      foamSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(this.compressor);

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
        reverbConvolver,
        reverbToneFilter,
        reverbReturnGain,
        steamReverbSend,
        burstReverbSend,
        rainFilter,
        rainGain,
      };
    }

    _applyMasterMute() {
      if (!this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.9, now, 0.03);
      if (this.muted) {
        this.silenceLoops();
      }
    }

    playShipBellChime(kind = 'onset', intensity = 0.8) {
      if (this.muted || !this.ctx || !this.compressor) return false;
      const params =
        typeof CC.computeShipBellParams === 'function'
          ? CC.computeShipBellParams(kind, intensity)
          : null;
      if (!params) return false;

      for (let strike = 0; strike < params.strikes; strike++) {
        this._triggerBellStrike(params, strike * params.strikeDelaySec);
      }
      return true;
    }

    _triggerBellStrike(params, delaySec = 0) {
      if (!this.ctx || !this.compressor) return;
      const now = this.ctx.currentTime + delaySec;

      // Cast-bronze clapper strike transient
      if (this.whiteNoiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.whiteNoiseBuffer;
        src.loop = true;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(params.clapperHz, now);
        filter.Q.setValueAtTime(4.2, now);

        const clapperGain = this.ctx.createGain();
        clapperGain.gain.setValueAtTime(0.0001, now);
        clapperGain.gain.linearRampToValueAtTime(params.clapperGain, now + 0.002);
        clapperGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);

        src.connect(filter);
        filter.connect(clapperGain);
        clapperGain.connect(this.compressor);
        if (this.beds && this.beds.burstReverbSend) {
          clapperGain.connect(this.beds.burstReverbSend);
        }
        src.start(now, Math.random() * 0.8, 0.04);
      }

      // Inharmonic bronze bell partials with harbor cove reverb tail
      for (const partial of params.partials) {
        this._playTone(
          partial.freqHz,
          partial.freqHz * 0.996,
          partial.durationSec,
          'sine',
          partial.gain,
          delaySec,
          true
        );
      }
    }

    _playCapstanRatchetClick(wrapRatio, pressureRatio) {
      const jitter = 0.94 + Math.random() * 0.12;
      const v = CC.computeRatchetVoiceParams(wrapRatio, pressureRatio, jitter);

      this._playFilteredNoise(0.024, v.snapFilterHz, 3.8, v.gain * 1.15, 'bandpass', false);
      this._playTone(v.pawlStartHz, v.pawlEndHz, 0.055, 'square', v.gain * 0.72);
      this._playTone(v.chainClinkHz, v.chainClinkHz * 0.88, 0.048, 'triangle', v.gain * 0.55, 0.008);
      this._playTone(v.chainOvertoneHz, v.chainOvertoneHz * 0.92, 0.036, 'sine', v.gain * 0.36, 0.012);
    }

    _playValveClink(pressureRatio) {
      const base = 1150 + pressureRatio * 340;
      this._playTone(base, base * 0.72, 0.045, 'triangle', 0.09);
      this._playTone(base * 1.62, base * 1.48, 0.035, 'sine', 0.05, 0.008);
    }

    _playSteamBurst(duration, freqStart, freqEnd, volume) {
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
      if (this.beds && this.beds.burstReverbSend) {
        gain.connect(this.beds.burstReverbSend);
      }

      const offset = Math.random() * 1.2;
      src.start(now, offset, duration + 0.03);
    }

    _playOceanWaveSwell(duration, freqStart, freqEnd, volume) {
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

    _playTone(freqStart, freqEnd, duration, type, volume, delay = 0, sendToReverb = false) {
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
      if (sendToReverb && this.beds && this.beds.burstReverbSend) {
        gain.connect(this.beds.burstReverbSend);
      }
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    _playFilteredNoise(duration, filterFreq, q, volume, filterType, usePink) {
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

    _createWhiteNoiseBuffer(ctx, seconds) {
      const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    _createPinkNoiseBuffer(ctx, seconds) {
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

    _createCoveReverbBuffer(ctx, durationSeconds, decay) {
      const sampleRate = ctx.sampleRate;
      const length = Math.max(1, Math.floor(sampleRate * durationSeconds));
      const buffer = ctx.createBuffer(2, length, sampleRate);
      const left = buffer.getChannelData(0);
      const right = buffer.getChannelData(1);

      // Early basalt cliff & harbor wall slapback reflections
      const taps = [
        { time: 0.024, l: 0.36, r: 0.22 },
        { time: 0.053, l: 0.24, r: 0.34 },
        { time: 0.089, l: 0.21, r: 0.18 },
        { time: 0.134, l: 0.14, r: 0.19 },
      ];
      for (const tap of taps) {
        const idx = Math.floor(tap.time * sampleRate);
        if (idx < length) {
          left[idx] += tap.l;
          right[idx] += tap.r;
        }
      }

      // Smooth exponential-decay diffused coastal tail
      for (let i = 0; i < length; i++) {
        const progress = i / length;
        const env = Math.pow(1 - progress, decay) * Math.min(1, i / (sampleRate * 0.015));
        left[i] += (Math.random() * 2 - 1) * env * 0.28;
        right[i] += (Math.random() * 2 - 1) * env * 0.28;
      }

      return buffer;
    }
  }

  CC.SoundEngine = SoundEngine;
})();
