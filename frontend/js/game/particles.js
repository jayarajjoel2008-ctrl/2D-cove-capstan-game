(() => {
  const CC = (window.CoveCapstan = window.CoveCapstan || {});

  const MAX_PARTICLES = 192;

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
      }));
    }

    clear() {
      for (let i = 0; i < MAX_PARTICLES; i++) {
        this.pool[i].active = false;
      }
    }

    spawn(kind, x, y, vx, vy, maxLife, size, color, gravity) {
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
            this._burst('steam', ev.x, ev.y, 16, 110, -145, 0.72, 9.5, 'rgba(235, 246, 248, 0.75)', -40);
            break;
          case 'vent_start':
            this._burst('steam', ev.x, ev.y, 8, 85, -130, 0.62, 8.5, 'rgba(232, 244, 248, 0.68)', -55);
            break;
          case 'eddy_hit':
            this._burst('eddy', ev.x, ev.y, 20, 220, -150, 0.55, 4.5, '#7de1f2', 320);
            break;
          case 'victory':
            this._burst('confetti', ev.x, ev.y - 20, 16, 210, -240, 1.0, 5.0, '#f2c14e', 260);
            this._burst('confetti', ev.x, ev.y - 20, 14, 200, -220, 1.0, 4.6, '#39c687', 260);
            break;
          case 'defeat':
            this._burst('steam', ev.x, ev.y, 24, 230, -180, 0.9, 10, 'rgba(220, 82, 66, 0.8)', 110);
            break;
        }
      }
    }

    _burst(kind, x, y, count, spreadSpeed, upBias, baseLife, baseSize, color, gravity) {
      for (let i = 0; i < count; i++) {
        const angle = (Math.random() - 0.5) * Math.PI * 1.4 - Math.PI * 0.5;
        const speed = spreadSpeed * (0.45 + Math.random() * 0.75);
        this.spawn(
          kind,
          x + (Math.random() - 0.5) * 14,
          y + (Math.random() - 0.5) * 10,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed + upBias * 0.35,
          baseLife * (0.75 + Math.random() * 0.45),
          baseSize * (0.7 + Math.random() * 0.55),
          color,
          gravity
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
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'steam') {
          p.vx *= Math.max(0, 1 - dt * 2.2);
          p.size += dt * 7;
        }
      }
    }

    render(ctx) {
      ctx.save();
      for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = this.pool[i];
        if (!p.active) continue;
        const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;

        if (p.kind === 'steam') {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'spark' || p.kind === 'confetti') {
          ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size * 1.3);
        } else {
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
