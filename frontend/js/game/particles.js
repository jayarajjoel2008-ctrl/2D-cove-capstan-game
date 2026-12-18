(() => {
  const CC = (window.CoveCapstan = window.CoveCapstan || {});

  const MAX_PARTICLES = 384;

  class ParticlePool {
    constructor() {
      this.cursor = 0;
      this.pool = Array.from({ length: MAX_PARTICLES }, () => ({
        active: false,
        kind: 'spark',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        size: 3,
        color: '#f2c14e',
        gravity: 300,
        drag: 0,
        growRate: 0,
      }));
    }

    clear() {
      for (let i = 0; i < MAX_PARTICLES; i++) {
        this.pool[i].active = false;
      }
    }

    spawn(kind, x, y, vx, vy, maxLife, size, color, gravity, drag = 0, growRate = 0) {
      const p = this.pool[this.cursor];
      this.cursor = (this.cursor + 1) % MAX_PARTICLES;
      p.active = true;
      p.kind = kind;
      p.x = x;
      p.y = y;
      p.vx = vx;
      p.vy = vy;
      p.life = maxLife;
      p.maxLife = maxLife;
      p.size = size;
      p.color = color;
      p.gravity = gravity;
      p.drag = drag;
      p.growRate = growRate;
    }

    /**
     * Emits a continuous, pressure-reactive pressurized steam geyser plume
     * from the central manifold chimney nozzle while venting.
     */
    emitVentGeyser(x, y, pressureRatio, dt) {
      const pr = Math.max(0, Math.min(1, pressureRatio));
      if (pr <= 0.01) return;

      // Scale particle emission density smoothly with boiler pressure and frame delta
      const frameScale = Math.min(2.2, Math.max(0.5, dt * 60));
      const baseRate = (1.6 + pr * 5.4) * frameScale;
      const count = Math.floor(baseRate) + (Math.random() < baseRate % 1 ? 1 : 0);

      for (let i = 0; i < count; i++) {
        const isCoreJet = Math.random() < 0.36 + pr * 0.24;
        const spreadAngle = (Math.random() - 0.5) * (0.28 + pr * 0.34);
        const jetSpeed = (180 + pr * 330) * (0.72 + Math.random() * 0.52);
        const vx = Math.sin(spreadAngle) * jetSpeed;
        const vy = -Math.cos(spreadAngle) * jetSpeed;

        if (isCoreJet) {
          const coreColor =
            pr >= 0.78
              ? 'rgba(255, 244, 224, 0.92)'
              : 'rgba(246, 252, 255, 0.88)';
          this.spawn(
            'steam_core',
            x + (Math.random() - 0.5) * 6,
            y + (Math.random() - 0.5) * 4,
            vx * 0.78,
            vy * 1.15,
            0.22 + pr * 0.18 + Math.random() * 0.1,
            3.2 + pr * 3.4 + Math.random() * 1.8,
            coreColor,
            -95 - pr * 70,
            2.8,
            10 + pr * 8
          );
        } else {
          const billowColor =
            pr >= 0.82 && Math.random() < 0.35
              ? 'rgba(248, 226, 214, 0.72)'
              : 'rgba(224, 243, 250, 0.74)';
          this.spawn(
            'steam',
            x + (Math.random() - 0.5) * 10,
            y - Math.random() * 6,
            vx * 1.08 + (Math.random() - 0.5) * 35,
            vy * 0.82,
            0.52 + pr * 0.42 + Math.random() * 0.22,
            5.5 + pr * 6.5 + Math.random() * 3.0,
            billowColor,
            -65 - pr * 55,
            2.4,
            14 + pr * 14
          );
        }
      }
    }

    /**
     * Emits glowing amber/crimson warning embers around the central boiler
     * pressure gauge dial when approaching or exceeding redline (>= 68%).
     */
    emitPressureWarningEmbers(x, y, pressure, dt) {
      if (pressure < 68) return;
      const intensity = Math.max(0, Math.min(1, (pressure - 68) / 32));
      const isRedline = pressure >= 82;
      const frameScale = Math.min(2.2, Math.max(0.5, dt * 60));
      const rate = (0.35 + intensity * 1.45) * frameScale;
      const count = Math.floor(rate) + (Math.random() < rate % 1 ? 1 : 0);

      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const ringR = 13 + Math.random() * 5;
        const speed = 26 + intensity * 58 + Math.random() * 24;
        const color = isRedline
          ? Math.random() < 0.45
            ? '#FFD17A'
            : '#FF5B4A'
          : '#F7B955';
        this.spawn(
          'pressure_glow',
          x + Math.cos(angle) * ringR,
          y + Math.sin(angle) * ringR,
          Math.cos(angle) * speed * 0.7,
          Math.sin(angle) * speed * 0.5 - (28 + intensity * 45),
          0.36 + intensity * 0.28 + Math.random() * 0.14,
          2.2 + intensity * 2.2,
          color,
          -45,
          2.0,
          0
        );
      }
    }

    /**
     * Emits shoreline and hull-waterline foam ripple particles that dynamically
     * react to the barge's movement velocity, bobbing heave, and current strength.
     */
    emitBargeWaterRipples(state, dt) {
      const { barge, level, currentStrength } = state;
      const safeDt = Math.min(Math.max(dt, 0), 0.05);
      if (safeDt <= 0) return;

      const vel = barge.haulVelocity || 0;
      const speedRatio = Math.min(1, Math.abs(vel) / 14);
      const bobRatio = Math.min(1, Math.abs(barge.bobOffset || 0) / 6);
      const isMoon = level.theme === 'moontide_basin';
      const waterY = level.waterLevelY + 11 + (barge.bobOffset || 0) * 0.45;
      const frameScale = Math.min(2.2, Math.max(0.5, safeDt * 60));

      // Foam color palette tuned to daylight vs moon-tide cove
      const rippleCol = isMoon ? 'rgba(182, 238, 250, 0.78)' : 'rgba(238, 252, 252, 0.85)';
      const foamCol = isMoon ? 'rgba(170, 228, 242, 0.72)' : 'rgba(232, 250, 250, 0.82)';

      // 1. Hull wake & bow/stern foam ripples proportional to barge movement + bobbing
      const hullRate = (0.14 + speedRatio * 1.45 + bobRatio * 0.28 + currentStrength * 0.25) * frameScale;
      const hullCount = Math.floor(hullRate) + (Math.random() < hullRate % 1 ? 1 : 0);

      for (let i = 0; i < hullCount; i++) {
        const atBow = vel >= 0 ? Math.random() < 0.65 : Math.random() < 0.3;
        const spawnX = atBow
          ? barge.x + 68 + (Math.random() - 0.5) * 18
          : barge.x - 66 + (Math.random() - 0.5) * 20;
        const spawnY = waterY + (Math.random() - 0.5) * 5;

        if (Math.random() < 0.45) {
          this.spawn(
            'foam_ripple',
            spawnX,
            spawnY,
            -vel * 1.6 - currentStrength * 28 + (Math.random() - 0.5) * 14,
            (Math.random() - 0.5) * 4,
            0.55 + speedRatio * 0.35 + Math.random() * 0.2,
            6 + speedRatio * 6,
            rippleCol,
            0,
            1.8,
            18 + speedRatio * 20
          );
        } else {
          this.spawn(
            'shore_foam',
            spawnX,
            spawnY - 2,
            -vel * 2.1 - (18 + currentStrength * 48) + (Math.random() - 0.5) * 22,
            -(12 + speedRatio * 34 + Math.random() * 14),
            0.38 + speedRatio * 0.28 + Math.random() * 0.14,
            2.2 + speedRatio * 2.4 + Math.random() * 1.1,
            foamCol,
            85,
            1.9,
            2.5
          );
        }
      }

      // 2. Ambient shoreline & pier-piling foam ripples reacting to cove surge & barge wake proximity
      const shoreRate = (0.08 + currentStrength * 0.36 + speedRatio * 0.22) * frameScale;
      if (Math.random() < shoreRate) {
        const dockShoreX = level.bargeTargetX + 86;
        const westShoreX = 115;
        const useDockShore = Math.random() < 0.55;
        const shoreX = (useDockShore ? dockShoreX : westShoreX) + (Math.random() - 0.5) * 34;
        const proximity = Math.max(0, 1 - Math.abs(shoreX - barge.x) / 280);
        const shoreWaveY = level.waterLevelY + 12 + (Math.random() - 0.5) * 4;

        this.spawn(
          'foam_ripple',
          shoreX,
          shoreWaveY,
          -14 - currentStrength * 30,
          0,
          0.62 + proximity * 0.3,
          5 + proximity * 5,
          rippleCol,
          0,
          1.4,
          14 + proximity * 14
        );
      }
    }

    /**
     * Emits procedural water splash jets, buoyant foam plumes, and surface shock
     * ripples when a heavy barge hull slams against a ledge dock during squalls.
     */
    emitBargeDockSplash(x, y, intensity = 0.85, side = 'stern', isMoon = false) {
      const amt = Math.max(0.35, Math.min(1, intensity));
      const waterLineY = y + 4;
      const sprayDir = side === 'bow' ? -1 : 1;

      const dropCount = 14 + Math.round(amt * 14);
      for (let i = 0; i < dropCount; i++) {
        const spreadAngle = -Math.PI * 0.5 + sprayDir * (0.28 + (Math.random() - 0.35) * 0.65);
        const speed = (180 + amt * 220) * (0.65 + Math.random() * 0.55);
        const isBrightDrop = Math.random() < 0.45;
        const dropColor = isMoon
          ? isBrightDrop
            ? '#E6FBFF'
            : '#8BE8F9'
          : isBrightDrop
            ? '#FFFFFF'
            : '#CDEFF5';

        this.spawn(
          'splash_drop',
          x + (Math.random() - 0.5) * 18,
          waterLineY - Math.random() * 6,
          Math.cos(spreadAngle) * speed,
          Math.sin(spreadAngle) * speed,
          0.38 + amt * 0.28 + Math.random() * 0.14,
          2.2 + amt * 2.1 + Math.random() * 1.1,
          dropColor,
          580,
          1.1,
          0
        );
      }

      const foamCount = 6 + Math.round(amt * 6);
      const foamCol = isMoon ? 'rgba(176, 234, 248, 0.82)' : 'rgba(238, 252, 252, 0.88)';
      for (let i = 0; i < foamCount; i++) {
        this.spawn(
          'shore_foam',
          x + (Math.random() - 0.5) * 24,
          waterLineY - Math.random() * 4,
          sprayDir * (35 + Math.random() * 85) + (Math.random() - 0.5) * 40,
          -(45 + amt * 95 + Math.random() * 40),
          0.42 + amt * 0.24 + Math.random() * 0.14,
          3.2 + amt * 3.0,
          foamCol,
          240,
          2.4,
          6
        );
      }

      const rippleCol = isMoon ? 'rgba(162, 236, 250, 0.86)' : 'rgba(244, 254, 255, 0.9)';
      for (let r = 0; r < 3; r++) {
        this.spawn(
          'foam_ripple',
          x + sprayDir * (r * 8),
          waterLineY + 3,
          sprayDir * (14 + r * 10),
          0,
          0.48 + r * 0.18 + amt * 0.15,
          7 + r * 4,
          rippleCol,
          0,
          1.8,
          34 + r * 10
        );
      }
    }

    emitForEvents(events) {
      for (const ev of events) {
        switch (ev.type) {
          case 'jump':
            this._burst('spray', ev.x, ev.y, 5, 95, -45, 0.35, 3.2, '#d8eef2', 260);
            break;
          case 'land':
            this._burst('spray', ev.x, ev.y, 7, 130, -70, 0.42, 3.6, '#d8eef2', 340);
            break;
          case 'ratchet_click':
            this._burst('spark', ev.x, ev.y, 8, 170, -130, 0.38, 3.0, '#f4c85b', 420);
            break;
          case 'pawl_lock':
            this._burst('spark', ev.x, ev.y, 18, 220, -160, 0.52, 3.8, '#4be29c', 360);
            this._burst('spark', ev.x, ev.y, 10, 160, -120, 0.44, 3.0, '#f7d574', 410);
            break;
          case 'load_transfer':
            this._burst('steam', ev.x, ev.y, 20, 135, -185, 0.76, 9.5, 'rgba(235, 246, 248, 0.78)', -60);
            break;
          case 'vent_start': {
            const intensity = Math.max(0.15, Math.min(1, ev.intensity ?? 0.65));
            const burstCount = 12 + Math.round(intensity * 18);
            const burstSpeed = 120 + intensity * 165;
            this._burst(
              'steam',
              ev.x,
              ev.y,
              burstCount,
              burstSpeed,
              -220 - intensity * 160,
              0.55 + intensity * 0.35,
              7.5 + intensity * 4.5,
              'rgba(236, 248, 252, 0.76)',
              -75
            );
            this._burst(
              'steam_core',
              ev.x,
              ev.y,
              6 + Math.round(intensity * 10),
              burstSpeed * 0.85,
              -280 - intensity * 180,
              0.26 + intensity * 0.14,
              4.2 + intensity * 2.5,
              'rgba(255, 252, 244, 0.9)',
              -110
            );
            break;
          }
          case 'eddy_hit':
            this._burst('eddy', ev.x, ev.y, 20, 220, -150, 0.55, 4.5, '#7de1f2', 320);
            break;
          case 'barge_dock_slam':
            this.emitBargeDockSplash(
              ev.x,
              ev.y,
              ev.intensity ?? 0.85,
              ev.side || 'stern',
              Boolean(ev.isMoon)
            );
            break;
          case 'chain_strain_alarm':
            this._burst('spark', ev.x, ev.y, 10, 190, -110, 0.36, 3.4, '#ff6854', 360);
            break;
          case 'chain_snap':
            this._burst('spark', ev.x, ev.y, 26, 260, -170, 0.58, 4.2, '#ff5245', 420);
            this._burst('steam', ev.x, ev.y, 12, 140, -120, 0.55, 8.0, 'rgba(255, 226, 214, 0.72)', -30);
            break;
          case 'pressure_warn': {
            const intensity = Math.max(0.2, Math.min(1, ev.intensity ?? 0.5));
            const warnCount = 8 + Math.round(intensity * 10);
            for (let i = 0; i < warnCount; i++) {
              const a = (Math.PI * 2 * i) / warnCount + Math.random() * 0.35;
              const spd = 48 + intensity * 68;
              this.spawn(
                'pressure_glow',
                ev.x + Math.cos(a) * 14,
                ev.y + Math.sin(a) * 14,
                Math.cos(a) * spd,
                Math.sin(a) * spd - 24,
                0.42 + intensity * 0.22,
                2.6 + intensity * 2.0,
                i % 2 === 0 ? '#FF5E4D' : '#FFD37D',
                -40,
                2.2,
                0
              );
            }
            break;
          }
          case 'victory':
            this._burst('confetti', ev.x, ev.y - 20, 16, 210, -240, 1.0, 5.0, '#f2c14e', 260);
            this._burst('confetti', ev.x, ev.y - 20, 14, 200, -220, 1.0, 4.6, '#39c687', 260);
            break;
          case 'defeat':
            this._burst('steam', ev.x, ev.y, 30, 250, -200, 0.95, 11, 'rgba(220, 82, 66, 0.84)', 95);
            break;
        }
      }
    }

    _burst(kind, x, y, count, spreadSpeed, upBias, baseLife, baseSize, color, gravity) {
      const isSteamLike = kind === 'steam' || kind === 'steam_core';
      for (let i = 0; i < count; i++) {
        const coneSpan = isSteamLike ? Math.PI * 0.55 : Math.PI * 1.4;
        const angle = (Math.random() - 0.5) * coneSpan - Math.PI * 0.5;
        const speed = spreadSpeed * (0.45 + Math.random() * 0.75);
        this.spawn(
          kind,
          x + (Math.random() - 0.5) * (isSteamLike ? 10 : 14),
          y + (Math.random() - 0.5) * (isSteamLike ? 6 : 10),
          Math.cos(angle) * speed,
          Math.sin(angle) * speed + upBias * 0.35,
          baseLife * (0.75 + Math.random() * 0.45),
          baseSize * (0.7 + Math.random() * 0.55),
          color,
          gravity,
          isSteamLike ? 2.2 : 0,
          kind === 'steam' ? 10 : kind === 'steam_core' ? 6 : 0
        );
      }
    }

    update(dt) {
      for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = this.pool[i];
        if (!p.active) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          continue;
        }
        p.vy += p.gravity * dt;
        if (p.drag > 0) {
          const damp = Math.max(0, 1 - dt * p.drag);
          p.vx *= damp;
          if (p.kind === 'steam') {
            p.vy *= Math.max(0, 1 - dt * 1.35);
          }
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.growRate > 0) {
          p.size += dt * p.growRate;
        }
      }
    }

    render(ctx) {
      ctx.save();
      for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = this.pool[i];
        if (!p.active) continue;
        const lifeRatio = Math.max(0, Math.min(1, p.life / p.maxLife));
        ctx.fillStyle = p.color;

        if (p.kind === 'steam') {
          ctx.globalAlpha = lifeRatio * 0.82;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'steam_core') {
          ctx.globalAlpha = lifeRatio * 0.92;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.size * 0.72, p.size * 1.35, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'pressure_glow') {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = lifeRatio * 0.34;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 2.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = lifeRatio * 0.95;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.85, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (p.kind === 'foam_ripple') {
          ctx.strokeStyle = p.color;
          ctx.globalAlpha = lifeRatio * 0.72;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.size * 1.65, Math.max(1.5, p.size * 0.38), 0, 0, Math.PI * 2);
          ctx.stroke();
        } else if (p.kind === 'shore_foam') {
          ctx.globalAlpha = lifeRatio * 0.84;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.size * 1.4, p.size * 0.75, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'splash_drop') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(Math.atan2(p.vy, p.vx));
          ctx.globalAlpha = Math.min(1, lifeRatio * 1.05);
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * 1.8, Math.max(1.2, p.size * 0.62), 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (p.kind === 'spark' || p.kind === 'confetti') {
          ctx.globalAlpha = lifeRatio;
          ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size * 1.3);
        } else {
          ctx.globalAlpha = lifeRatio;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  CC.ParticlePool = ParticlePool;
})();
