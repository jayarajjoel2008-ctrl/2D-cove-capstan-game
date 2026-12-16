(() => {
  const CC = (window.CoveCapstan = window.CoveCapstan || {});

  function renderScene(ctx, state, particles, opts) {
    const { level } = state;
    const w = level.worldWidth;
    const h = level.worldHeight;
    const t = opts.timeNow;
    const isMoon = level.theme === 'moontide_basin';

    ctx.save();

    if (state.cameraTrauma > 0.005) {
      const shake = state.cameraTrauma * state.cameraTrauma * 10;
      const ox = Math.sin(t * 53) * shake;
      const oy = Math.cos(t * 67) * shake * 0.7;
      ctx.translate(ox, oy);
    }

    drawSkyAndDistantCove(ctx, w, h, level.waterLevelY, t, isMoon);
    drawCoveWallsAndHarborDock(ctx, state, t, isMoon);
    drawWaterBack(ctx, state, t, isMoon);

    for (const plat of level.platforms) {
      drawPlatform(ctx, plat, isMoon);
    }

    drawHeavyBarge(ctx, state, t, isMoon);
    drawAnchorChains(ctx, state, t);
    drawPressureManifold(ctx, state, t, opts.hoverWorld);

    const capstanSkin =
      opts.capstanSkin ??
      (typeof CC.getCapstanSkin === 'function' ? CC.getCapstanSkin('brass') : null);

    const nearbyCap = opts.isTitleScreen ? null : CC.findNearbyCapstan(state);
    for (const cap of state.capstans) {
      const isHovered =
        !opts.isTitleScreen &&
        opts.hoverWorld !== null &&
        Math.hypot(opts.hoverWorld.x - cap.x, opts.hoverWorld.y - (cap.y - 26)) <= 56;
      const isNearby = nearbyCap ? nearbyCap.id === cap.id : false;
      drawCapstanRig(ctx, state, cap, t, isNearby, isHovered, opts.isTitleScreen, capstanSkin);
    }

    for (const eddy of state.eddies) {
      if (eddy.phase !== 'dormant' || eddy.intensity > 0.02) {
        drawMoonTideEddy(ctx, eddy, t);
      }
    }

    drawPlayer(ctx, state, t, opts.isTitleScreen);

    if (!opts.isTitleScreen && state.player.clickTarget) {
      const ct = state.player.clickTarget;
      ctx.save();
      ctx.strokeStyle = 'rgba(242, 193, 78, 0.72)';
      ctx.lineWidth = 2;
      const pulse = 8 + Math.sin(t * 8) * 3;
      ctx.beginPath();
      ctx.arc(ct.x, ct.y - 4, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawWaterFront(ctx, state, t, isMoon);
    particles.render(ctx);

    if (!opts.isTitleScreen && !opts.editorOverlay && state.weather && state.weather.intensity > 0.015) {
      drawWeatherOverlay(ctx, state, t, isMoon);
    }

    if (!opts.isTitleScreen && !opts.editorOverlay && state.pressure >= 78) {
      const dangerRatio = Math.min(1, (state.pressure - 78) / 22);
      const pulse = 0.75 + Math.sin(t * 10) * 0.25;
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.3, w * 0.5, h * 0.5, w * 0.65);
      grad.addColorStop(0, 'rgba(217, 65, 54, 0)');
      grad.addColorStop(1, `rgba(217, 65, 54, ${(0.28 * dangerRatio * pulse).toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    if (opts.editorOverlay) {
      drawEditorOverlay(ctx, state, opts.editorOverlay.draft, opts.editorOverlay.tool, opts.hoverWorld, t);
    }

    ctx.restore();
  }

  function drawEditorOverlay(ctx, state, draft, tool, hover, t) {
    ctx.save();

    if (tool === 'capstan') {
      ctx.strokeStyle = 'rgba(242, 193, 78, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 5]);
      for (const plat of draft.platforms) {
        const margin = Math.min(34, plat.width * 0.28);
        ctx.beginPath();
        ctx.moveTo(plat.x + margin, plat.y - 3);
        ctx.lineTo(plat.x + plat.width - margin, plat.y - 3);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    for (let i = 0; i < draft.eddies.length; i++) {
      const eddy = draft.eddies[i];
      const pulse = 0.88 + 0.12 * Math.sin(t * 4 + i);
      ctx.save();
      ctx.translate(eddy.x, eddy.y);

      ctx.fillStyle = 'rgba(54, 174, 206, 0.20)';
      ctx.beginPath();
      ctx.arc(0, 0, eddy.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(126, 230, 248, ${(0.85 * pulse).toFixed(2)})`;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([9, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, eddy.radius, t * 0.8, t * 0.8 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = 'rgba(195, 246, 255, 0.78)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let s = 0; s <= 14; s++) {
        const f = s / 14;
        const a = t * 2.2 + f * 3.1;
        const r = 6 + f * 24;
        if (s === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.stroke();

      const tag = eddy.targetCapstanId ? `EDDY ${i + 1} · LINKED` : `EDDY ${i + 1}`;
      ctx.font = '600 10px "IBM Plex Mono", monospace';
      const tw = ctx.measureText(tag).width + 14;
      ctx.fillStyle = 'rgba(10, 27, 38, 0.9)';
      ctx.beginPath();
      ctx.roundRect(-tw * 0.5, -eddy.radius - 20, tw, 17, 4);
      ctx.fill();
      ctx.fillStyle = '#8BE8F9';
      ctx.textAlign = 'center';
      ctx.fillText(tag, 0, -eddy.radius - 8);
      ctx.restore();
    }

    for (const cap of draft.capstans) {
      ctx.font = '600 10px "IBM Plex Mono", monospace';
      const text = cap.label.toUpperCase();
      const tw = ctx.measureText(text).width + 12;
      ctx.fillStyle = 'rgba(11, 28, 37, 0.9)';
      ctx.beginPath();
      ctx.roundRect(cap.x - tw * 0.5, cap.y - 72, tw, 17, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(242, 193, 78, 0.65)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#F7D574';
      ctx.textAlign = 'center';
      ctx.fillText(text, cap.x, cap.y - 60);
    }

    if (hover) {
      if (tool === 'capstan') {
        const snap = CC.snapCapstanToPlatform(draft.platforms, hover.x, hover.y);
        const manifoldOverlap =
          snap !== null &&
          Math.abs(snap.x - draft.manifoldPos.x) < 62 &&
          Math.abs(snap.y - draft.manifoldPos.y) < 36;
        if (snap && !manifoldOverlap) {
          ctx.save();
          ctx.translate(snap.x, snap.y);
          ctx.globalAlpha = 0.78;
          ctx.fillStyle = '#E8B13E';
          ctx.beginPath();
          ctx.moveTo(-24, 0);
          ctx.lineTo(-18, -14);
          ctx.lineTo(18, -14);
          ctx.lineTo(24, 0);
          ctx.closePath();
          ctx.fill();
          ctx.fillRect(-14, -40, 28, 26);
          ctx.fillRect(-22, -46, 44, 7);
          ctx.strokeStyle = '#FFF5D6';
          ctx.lineWidth = 2;
          ctx.strokeRect(-22, -46, 44, 46);
          ctx.restore();
        } else {
          ctx.strokeStyle = 'rgba(228, 82, 69, 0.8)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(hover.x, hover.y, 16, 0, Math.PI * 2);
          ctx.moveTo(hover.x - 8, hover.y - 8);
          ctx.lineTo(hover.x + 8, hover.y + 8);
          ctx.moveTo(hover.x + 8, hover.y - 8);
          ctx.lineTo(hover.x - 8, hover.y + 8);
          ctx.stroke();
        }
      } else if (tool === 'mooring') {
        const mx = CC.clampMooringPostX(draft, hover.x);
        const wy = state.level.waterLevelY - 14;
        ctx.save();
        ctx.strokeStyle = 'rgba(73, 227, 158, 0.65)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(mx + 38, 120);
        ctx.lineTo(mx + 38, wy + 70);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.globalAlpha = 0.65;
        ctx.fillStyle = '#49E39E';
        ctx.fillRect(mx - 10, wy - 12, 110, 16);
        ctx.fillRect(mx + 31, wy - 65, 10, 13);
        ctx.restore();
      } else if (tool === 'eddy') {
        const ex = Math.max(115, Math.min(state.level.worldWidth - 115, hover.x));
        const ey = Math.max(220, Math.min(draft.waterLevelY - 24, hover.y));
        ctx.save();
        ctx.fillStyle = 'rgba(126, 230, 248, 0.16)';
        ctx.strokeStyle = 'rgba(126, 230, 248, 0.9)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 5]);
        ctx.beginPath();
        ctx.arc(ex, ey, 88, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (tool === 'erase') {
        ctx.save();
        ctx.strokeStyle = 'rgba(228, 82, 69, 0.92)';
        ctx.fillStyle = 'rgba(228, 82, 69, 0.14)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(hover.x, hover.y, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  let cachedBackdropKey = '';
  let cachedBackdropCanvas = null;

  function getStaticBackdrop(key, w, h, waterY, isMoon) {
    if (typeof document === 'undefined') return null;
    if (cachedBackdropCanvas && cachedBackdropKey === key) {
      return cachedBackdropCanvas;
    }
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const octx = off.getContext('2d');
    if (!octx) return null;

    const skyGrad = octx.createLinearGradient(0, 0, 0, waterY);
    if (isMoon) {
      skyGrad.addColorStop(0, '#0E1C28');
      skyGrad.addColorStop(0.5, '#1A3244');
      skyGrad.addColorStop(1, '#2D5064');
    } else {
      skyGrad.addColorStop(0, '#BDD5DD');
      skyGrad.addColorStop(0.48, '#D7E7EB');
      skyGrad.addColorStop(1, '#E9E2D2');
    }
    octx.fillStyle = skyGrad;
    octx.fillRect(0, 0, w, h);

    if (isMoon) {
      const mx = 1045;
      const my = 128;
      const halo = octx.createRadialGradient(mx, my, 18, mx, my, 118);
      halo.addColorStop(0, 'rgba(215, 238, 252, 0.32)');
      halo.addColorStop(1, 'rgba(215, 238, 252, 0)');
      octx.fillStyle = halo;
      octx.beginPath();
      octx.arc(mx, my, 118, 0, Math.PI * 2);
      octx.fill();

      octx.fillStyle = '#E6F2F7';
      octx.beginPath();
      octx.arc(mx, my, 32, 0, Math.PI * 2);
      octx.fill();
      octx.fillStyle = 'rgba(148, 182, 200, 0.25)';
      octx.beginPath();
      octx.arc(mx - 8, my - 6, 9, 0, Math.PI * 2);
      octx.arc(mx + 10, my + 8, 6, 0, Math.PI * 2);
      octx.fill();
    } else {
      const sx = 1010;
      const sy = 140;
      const glow = octx.createRadialGradient(sx, sy, 12, sx, sy, 155);
      glow.addColorStop(0, 'rgba(255, 245, 214, 0.72)');
      glow.addColorStop(1, 'rgba(255, 245, 214, 0)');
      octx.fillStyle = glow;
      octx.beginPath();
      octx.arc(sx, sy, 155, 0, Math.PI * 2);
      octx.fill();
    }

    octx.fillStyle = isMoon ? '#1D3546' : '#96B3BD';
    octx.beginPath();
    octx.moveTo(0, waterY);
    octx.lineTo(0, 310);
    octx.quadraticCurveTo(150, 265, 290, 340);
    octx.quadraticCurveTo(460, 415, 620, 378);
    octx.quadraticCurveTo(820, 320, 1020, 285);
    octx.quadraticCurveTo(1180, 255, w, 295);
    octx.lineTo(w, waterY);
    octx.closePath();
    octx.fill();

    octx.fillStyle = isMoon ? '#172A38' : '#73919D';
    octx.beginPath();
    octx.moveTo(0, waterY);
    octx.lineTo(0, 365);
    octx.quadraticCurveTo(120, 330, 225, 420);
    octx.lineTo(290, waterY);
    octx.closePath();
    octx.fill();

    octx.beginPath();
    octx.moveTo(960, waterY);
    octx.lineTo(1015, 345);
    octx.quadraticCurveTo(1140, 295, w, 330);
    octx.lineTo(w, waterY);
    octx.closePath();
    octx.fill();

    const lx = 1118;
    const ly = 312;
    octx.fillStyle = isMoon ? '#CBD6DC' : '#F3EEE4';
    octx.beginPath();
    octx.moveTo(lx - 10, ly);
    octx.lineTo(lx - 6, ly - 46);
    octx.lineTo(lx + 6, ly - 46);
    octx.lineTo(lx + 10, ly);
    octx.closePath();
    octx.fill();
    octx.fillStyle = '#B84A39';
    octx.fillRect(lx - 8, ly - 28, 16, 8);
    octx.fillRect(lx - 7, ly - 48, 14, 5);
    octx.fillStyle = isMoon ? '#F6D77B' : '#F3C558';
    octx.fillRect(lx - 4, ly - 55, 8, 7);
    octx.fillStyle = '#33424A';
    octx.beginPath();
    octx.moveTo(lx - 7, ly - 55);
    octx.lineTo(lx, ly - 63);
    octx.lineTo(lx + 7, ly - 55);
    octx.closePath();
    octx.fill();

    octx.fillStyle = isMoon ? '#1B2833' : '#354851';
    octx.beginPath();
    octx.moveTo(0, waterY + 150);
    octx.lineTo(0, 340);
    octx.lineTo(68, 370);
    octx.lineTo(106, 468);
    octx.lineTo(125, waterY + 150);
    octx.closePath();
    octx.fill();

    octx.beginPath();
    octx.moveTo(w, waterY + 150);
    octx.lineTo(w, 330);
    octx.lineTo(w - 72, 365);
    octx.lineTo(w - 110, 470);
    octx.lineTo(w - 135, waterY + 150);
    octx.closePath();
    octx.fill();

    cachedBackdropKey = key;
    cachedBackdropCanvas = off;
    return off;
  }

  function drawSkyAndDistantCove(ctx, w, h, waterY, t, isMoon) {
    const key = `${isMoon ? 'moon' : 'day'}_${w}_${h}_${waterY}`;
    const backdrop = getStaticBackdrop(key, w, h, waterY, isMoon);
    if (backdrop) {
      ctx.drawImage(backdrop, 0, 0);
    }

    if (isMoon) {
      ctx.fillStyle = 'rgba(232, 244, 250, 0.55)';
      const stars = [
        [140, 62, 1.5],
        [270, 94, 1.2],
        [410, 48, 1.6],
        [790, 56, 1.4],
        [920, 88, 1.2],
        [1130, 52, 1.8],
        [1190, 118, 1.3],
        [88, 128, 1.2],
      ];
      for (const [sx, sy, sr] of stars) {
        const twinkle = 0.6 + 0.4 * Math.sin(t * 2 + sx);
        ctx.globalAlpha = twinkle * 0.65;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      const lx = 1118;
      const ly = 312;
      const sweep = Math.sin(t * 0.7) * 0.25;
      ctx.save();
      ctx.translate(lx, ly - 52);
      ctx.rotate(sweep);
      ctx.fillStyle = 'rgba(246, 215, 123, 0.14)';
      ctx.beginPath();
      ctx.moveTo(0, -3);
      ctx.lineTo(-220, -30);
      ctx.lineTo(-220, 20);
      ctx.lineTo(0, 3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = 'rgba(250, 252, 252, 0.45)';
      for (let i = 0; i < 3; i++) {
        const cx = ((t * (7 + i * 3) + i * 430) % (w + 260)) - 130;
        const cy = 95 + i * 42;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 92 - i * 12, 16, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + 42, cy - 5, 58, 13, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.strokeStyle = isMoon ? 'rgba(202, 224, 236, 0.35)' : 'rgba(54, 78, 88, 0.45)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const bx = ((t * (22 + i * 6) + i * 310 + 180) % (w + 120)) - 60;
      const by = 148 + i * 26 + Math.sin(t * 2.2 + i) * 7;
      const flap = Math.sin(t * 6.5 + i * 2) * 4;
      ctx.beginPath();
      ctx.moveTo(bx - 8, by + flap);
      ctx.quadraticCurveTo(bx - 4, by - 4, bx, by);
      ctx.quadraticCurveTo(bx + 4, by - 4, bx + 8, by + flap);
      ctx.stroke();
    }
  }

  function drawCoveWallsAndHarborDock(ctx, state, t) {
    const { level } = state;
    const wy = level.waterLevelY;

    const dockX = level.bargeTargetX + 82;
    const dockY = wy - 14;
    ctx.fillStyle = '#4B3526';
    ctx.fillRect(dockX, dockY, 18, 95);
    ctx.fillRect(dockX + 54, dockY, 18, 95);
    ctx.fillStyle = '#6B4C35';
    ctx.fillRect(dockX - 10, dockY - 12, 110, 16);
    ctx.fillStyle = '#8C674B';
    ctx.fillRect(dockX - 10, dockY - 12, 110, 4);

    ctx.fillStyle = '#D99B2B';
    ctx.fillRect(dockX + 6, dockY - 24, 14, 12);
    ctx.fillRect(dockX + 3, dockY - 27, 20, 4);

    ctx.fillStyle = '#2B353B';
    ctx.fillRect(dockX + 42, dockY - 72, 6, 60);
    ctx.fillRect(dockX + 32, dockY - 72, 20, 5);

    const lanternPulse = 0.78 + 0.22 * Math.sin(t * 4);
    ctx.fillStyle = `rgba(60, 214, 146, ${(0.28 * lanternPulse).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(dockX + 36, dockY - 58, 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#49E39E';
    ctx.fillRect(dockX + 31, dockY - 65, 10, 13);
    ctx.strokeStyle = '#1E2A30';
    ctx.lineWidth = 2;
    ctx.strokeRect(dockX + 31, dockY - 65, 10, 13);

    ctx.fillStyle = 'rgba(13, 30, 39, 0.88)';
    ctx.beginPath();
    ctx.roundRect(dockX + 2, dockY - 94, 72, 17, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(73, 227, 158, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#E8F7F0';
    ctx.font = '600 10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('MOORING', dockX + 38, dockY - 82);
  }

  function drawWaterBack(ctx, state, t, isMoon) {
    const { level, barge, currentPhase, currentStrength } = state;
    const w = level.worldWidth;
    const h = level.worldHeight;
    const wy = level.waterLevelY;
    const haulMag = Math.min(1, Math.abs(barge.haulVelocity || 0) / 14);
    const wakeCenter = barge.x;

    ctx.fillStyle = isMoon ? '#124252' : '#1E6C7C';
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 32) {
      const wave =
        Math.sin(x * 0.018 + t * (2.2 + currentStrength * 3.2)) * (3 + currentStrength * 3.5);
      const distWake = Math.abs(x - wakeCenter);
      const hullHeave =
        distWake < 130
          ? Math.cos((distWake / 130) * Math.PI * 0.5) * (1.8 + haulMag * 4.2) * Math.sin(x * 0.09 - t * 6)
          : 0;
      ctx.lineTo(x, wy + wave + hullHeave);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = isMoon ? '#0B2B38' : '#134957';
    ctx.fillRect(0, wy + 52, w, h - (wy + 52));

    // Animated caustic light reflections (refracted surface rays & shimmering underwater web)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, wy - 4, w, h - wy + 4);
    ctx.clip();

    const causticTint = isMoon ? '168, 232, 250' : '216, 250, 240';
    const rayDrift = t * (26 + currentStrength * 64);

    // 1. Diagonal refracted caustic light shafts descending from wave crests
    for (let i = 0; i < 12; i++) {
      const baseRx = ((i * 124 - rayDrift * 0.75 + Math.sin(t * 1.3 + i) * 18) % (w + 160));
      const rx = baseRx < -80 ? baseRx + w + 160 : baseRx;
      const distFromBarge = Math.abs(rx - wakeCenter);
      const bargeBoost = distFromBarge < 170 ? (1 - distFromBarge / 170) * (0.08 + haulMag * 0.14) : 0;
      const shimmer = 0.5 + 0.5 * Math.sin(t * 2.8 + i * 1.7);
      const alpha = (isMoon ? 0.06 : 0.09) * (0.55 + 0.45 * shimmer) + bargeBoost * 0.45;
      const rayWidth = 22 + (i % 3) * 10 + shimmer * 8;
      const rayDepth = 88 + (i % 2) * 26;

      const grad = ctx.createLinearGradient(rx, wy, rx - 28, wy + rayDepth);
      grad.addColorStop(0, `rgba(${causticTint}, ${alpha.toFixed(3)})`);
      grad.addColorStop(1, `rgba(${causticTint}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(rx - rayWidth * 0.45, wy + 2);
      ctx.lineTo(rx + rayWidth * 0.45, wy + 2);
      ctx.lineTo(rx - 14 + rayWidth * 0.75, wy + rayDepth);
      ctx.lineTo(rx - 38 - rayWidth * 0.25, wy + rayDepth);
      ctx.closePath();
      ctx.fill();
    }

    // 2. Intersecting cellular caustic ripple ribbons reactive to barge wake
    ctx.lineCap = 'round';
    for (let band = 0; band < 3; band++) {
      const bandY = wy + 18 + band * 24;
      const bandAlpha = (isMoon ? 0.14 : 0.2) * (1 - band * 0.24);
      ctx.strokeStyle = `rgba(${causticTint}, ${bandAlpha.toFixed(3)})`;
      ctx.lineWidth = 2.1 - band * 0.4;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 28) {
        const distBarge = Math.abs(x - wakeCenter);
        const wakeAmp =
          distBarge < 160 ? Math.pow(1 - distBarge / 160, 1.4) * (3.5 + haulMag * 6.5) : 0;
        const c1 = Math.sin(x * 0.038 + t * (2.4 + band * 0.6) + band * 1.9);
        const c2 = Math.cos(x * 0.024 - t * (1.8 + currentStrength * 1.8) + band);
        const cy = bandY + (c1 + c2) * (3.2 + currentStrength * 1.8) + Math.sin(x * 0.11 - t * 7) * wakeAmp;
        if (x === 0) ctx.moveTo(x, cy);
        else ctx.lineTo(x, cy);
      }
      ctx.stroke();
    }
    ctx.restore();

    const flowSpeed = 48 + currentStrength * 175;
    ctx.save();
    ctx.lineWidth = currentPhase === 'surge' ? 2.6 : 1.8;
    ctx.strokeStyle =
      currentPhase === 'surge'
        ? 'rgba(248, 224, 174, 0.55)'
        : currentPhase === 'telegraph'
          ? 'rgba(242, 193, 78, 0.42)'
          : 'rgba(182, 232, 240, 0.25)';

    for (let row = 0; row < 3; row++) {
      const ry = wy + 24 + row * 34;
      for (let i = 0; i < 9; i++) {
        const rx = w - (((t * flowSpeed + i * 160 + row * 70) % (w + 120)) - 60);
        const streakLen = 28 + currentStrength * 34;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx + streakLen, ry);
        ctx.moveTo(rx + 8, ry - 5);
        ctx.lineTo(rx, ry);
        ctx.lineTo(rx + 8, ry + 5);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawHeavyBarge(ctx, state, t, isMoon) {
    const { barge, level } = state;
    const bx = barge.x;
    const by = level.waterLevelY + 6 + barge.bobOffset;

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(barge.tiltAngle);

    ctx.fillStyle = 'rgba(225, 244, 248, 0.38)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 86 + Math.sin(t * 5) * 4, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#8B6240';
    ctx.fillRect(-52, -40, 44, 28);
    ctx.strokeStyle = '#3C2719';
    ctx.lineWidth = 2;
    ctx.strokeRect(-52, -40, 44, 28);
    ctx.beginPath();
    ctx.moveTo(-52, -40);
    ctx.lineTo(-8, -12);
    ctx.stroke();

    ctx.fillStyle = isMoon ? '#958C7D' : '#CBBAA0';
    ctx.beginPath();
    ctx.roundRect(-4, -48, 48, 36, 4);
    ctx.fill();
    ctx.strokeStyle = '#4B3E31';
    ctx.stroke();

    ctx.strokeStyle = '#6B4F35';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(12, -48);
    ctx.lineTo(12, -12);
    ctx.moveTo(28, -48);
    ctx.lineTo(28, -12);
    ctx.stroke();

    ctx.fillStyle = '#533524';
    ctx.beginPath();
    ctx.moveTo(-80, -14);
    ctx.lineTo(84, -14);
    ctx.lineTo(72, 16);
    ctx.lineTo(-68, 16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#24150D';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#9E3E2E';
    ctx.fillRect(-72, 4, 146, 6);
    ctx.fillStyle = '#6D4832';
    ctx.fillRect(-82, -17, 168, 6);

    ctx.fillStyle = '#E0A838';
    ctx.beginPath();
    ctx.arc(64, -18, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2A1D0C';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#F2C14E';
    ctx.beginPath();
    ctx.arc(-68, -24, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawAnchorChains(ctx, state, t) {
    const { barge, level, capstans, player, pressure } = state;
    const bowX = barge.x + 62;
    const bowY = level.waterLevelY - 12 + barge.bobOffset;

    for (const cap of capstans) {
      const startX = cap.x;
      const startY = cap.y - 24;
      const isActive = player.ratchetingNodeId === cap.id;
      const hasTension = isActive || cap.locked || cap.wraps > 0.2;

      if (!hasTension && state.activeCapstanId !== cap.id) {
        ctx.save();
        ctx.strokeStyle = 'rgba(42, 52, 58, 0.42)';
        ctx.lineWidth = 3;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.quadraticCurveTo((startX + bowX) * 0.5, Math.max(startY, bowY) + 75, bowX, bowY);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      const strain = cap.chainStrain || 0;
      const nearSnap = strain >= 90;
      const snapRatio = nearSnap ? Math.min(1, (strain - 90) / 10) : 0;
      const snapPulse = nearSnap ? 0.5 + 0.5 * Math.sin(t * (28 + snapRatio * 18)) : 0;

      const tension = isActive ? 1 : cap.locked ? 0.9 : 0.55;
      const sag =
        (1 - tension) * 65 +
        (nearSnap
          ? Math.sin(t * 58) * (3 + snapRatio * 4)
          : isActive
            ? Math.sin(t * 26) * 2.5
            : 0);
      const midX = (startX + bowX) * 0.5;
      const midY = (startY + bowY) * 0.5 + sag;

      ctx.save();
      if (nearSnap) {
        ctx.strokeStyle = `rgba(255, 76, 58, ${(0.24 + 0.48 * snapPulse).toFixed(3)})`;
        ctx.lineWidth = 11 + snapPulse * 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.quadraticCurveTo(midX, midY, bowX, bowY);
        ctx.stroke();
      }

      ctx.strokeStyle = nearSnap ? '#3B0E0B' : '#1B2328';
      ctx.lineWidth = nearSnap ? 7.5 : 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.quadraticCurveTo(midX, midY, bowX, bowY);
      ctx.stroke();

      const linkColor = nearSnap
        ? snapPulse > 0.55
          ? '#FFE08A'
          : '#FF4438'
        : isActive && pressure >= 80
          ? '#E35749'
          : isActive
            ? '#F2C14E'
            : cap.locked
              ? '#47C98A'
              : '#8E9CA3';

      ctx.strokeStyle = linkColor;
      ctx.lineWidth = nearSnap ? 3.8 + snapPulse * 0.8 : 3.2;
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = isActive ? -t * 95 : 0;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.quadraticCurveTo(midX, midY, bowX, bowY);
      ctx.stroke();
      ctx.setLineDash([]);

      if (nearSnap) {
        const labelX = (startX + 2 * midX + bowX) * 0.25;
        const labelY = (startY + 2 * midY + bowY) * 0.25 - 18;
        const tag = `NEAR SNAP ${Math.round(strain)}%`;
        ctx.font = '700 10px "IBM Plex Mono", monospace';
        const tw = ctx.measureText(tag).width + 14;
        ctx.fillStyle = `rgba(38, 12, 12, ${(0.82 + 0.16 * snapPulse).toFixed(2)})`;
        ctx.beginPath();
        ctx.roundRect(labelX - tw * 0.5, labelY - 11, tw, 17, 4);
        ctx.fill();
        ctx.strokeStyle = `rgba(255, 92, 74, ${(0.65 + 0.35 * snapPulse).toFixed(2)})`;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = snapPulse > 0.55 ? '#FFE394' : '#FF857A';
        ctx.textAlign = 'center';
        ctx.fillText(tag, labelX, labelY + 1);
      }

      ctx.restore();
    }
  }

  function drawPlatform(ctx, plat, isMoon) {
    const { x, y, width, height, kind } = plat;
    ctx.save();

    if (kind === 'pier') {
      ctx.fillStyle = isMoon ? '#33241A' : '#4E3727';
      const pileCount = Math.max(2, Math.floor(width / 95));
      for (let i = 0; i <= pileCount; i++) {
        const px = x + 16 + ((width - 32) * i) / pileCount;
        ctx.fillRect(px - 7, y + height - 4, 14, 190);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(px + 2, y + height - 4, 5, 190);
        ctx.fillStyle = isMoon ? '#33241A' : '#4E3727';
      }

      ctx.fillStyle = isMoon ? '#5B402D' : '#7A563C';
      ctx.beginPath();
      ctx.roundRect(x, y, width, height, 4);
      ctx.fill();

      ctx.fillStyle = isMoon ? '#75543C' : '#9B7252';
      ctx.fillRect(x + 2, y + 1, width - 4, 7);

      ctx.strokeStyle = 'rgba(26, 16, 10, 0.5)';
      ctx.lineWidth = 1.5;
      for (let px = x + 36; px < x + width - 10; px += 36) {
        ctx.beginPath();
        ctx.moveTo(px, y);
        ctx.lineTo(px, y + height);
        ctx.stroke();
      }
      ctx.strokeStyle = '#241810';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, width, height, 4);
      ctx.stroke();
    } else if (kind === 'bridge') {
      ctx.fillStyle = isMoon ? '#543C2B' : '#74533B';
      ctx.beginPath();
      ctx.roundRect(x, y, width, height, 3);
      ctx.fill();
      ctx.fillStyle = isMoon ? '#6E503B' : '#946E50';
      ctx.fillRect(x + 2, y + 1, width - 4, 5);
      ctx.strokeStyle = '#261910';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, width, height);

      ctx.fillStyle = 'rgba(42, 29, 20, 0.72)';
      ctx.fillRect(x + 18, y + height, 8, 90);
      ctx.fillRect(x + width - 26, y + height, 8, 90);
    } else {
      ctx.fillStyle = isMoon ? '#243542' : '#354852';
      ctx.beginPath();
      ctx.moveTo(x + 6, y);
      ctx.lineTo(x + width - 6, y);
      ctx.lineTo(x + width, y + 10);
      ctx.lineTo(x + width - 10, y + height + 8);
      ctx.lineTo(x + 12, y + height + 6);
      ctx.lineTo(x, y + 10);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = isMoon ? 'rgba(12, 20, 28, 0.36)' : 'rgba(22, 34, 42, 0.28)';
      ctx.beginPath();
      ctx.moveTo(x + 8, y + height - 4);
      ctx.lineTo(x + width - 8, y + height - 4);
      ctx.lineTo(x + width - 10, y + height + 8);
      ctx.lineTo(x + 12, y + height + 6);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = isMoon ? '#3D6C62' : '#538262';
      ctx.beginPath();
      ctx.roundRect(x + 4, y + 1, width - 8, 8, [4, 4, 2, 2]);
      ctx.fill();

      ctx.strokeStyle = isMoon ? '#141F27' : '#212E35';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 6, y);
      ctx.lineTo(x + width - 6, y);
      ctx.lineTo(x + width, y + 10);
      ctx.lineTo(x + width - 10, y + height + 8);
      ctx.lineTo(x + 12, y + height + 6);
      ctx.lineTo(x, y + 10);
      ctx.closePath();
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawPressureManifold(ctx, state, t, hoverWorld) {
    const { x, y } = state.level.manifoldPos;
    const p = state.pressure;
    const smoothP = state.pressureSpring ? state.pressureSpring.value : p;
    const isHot = p >= 80;
    const pulse = CC.computePressurePulseMetrics(p, state.player.venting);
    const pulsePhase = pulse.active ? 0.5 + 0.5 * Math.sin(t * pulse.frequencyHz * Math.PI * 2) : 0;
    const isHovered =
      hoverWorld !== null && Math.hypot(hoverWorld.x - x, hoverWorld.y - (y - 34)) <= 50;

    ctx.save();
    ctx.translate(x, y);

    if (pulse.active) {
      const haloRadius = 21 + pulsePhase * (6 + pulse.intensity * 8);
      const haloAlpha = (0.16 + pulse.intensity * 0.34) * (0.45 + 0.55 * pulsePhase);
      ctx.strokeStyle = pulse.isRedline
        ? `rgba(228, 82, 69, ${haloAlpha.toFixed(3)})`
        : `rgba(232, 177, 62, ${haloAlpha.toFixed(3)})`;
      ctx.lineWidth = 2.2 + pulse.intensity * 1.4;
      ctx.beginPath();
      ctx.arc(0, -37, haloRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = '#2A343B';
    ctx.fillRect(-32, -22, 64, 22);
    ctx.strokeStyle = '#12191E';
    ctx.lineWidth = 2;
    ctx.strokeRect(-32, -22, 64, 22);

    ctx.fillStyle = isHot ? '#C95A3A' : '#B8832A';
    ctx.beginPath();
    ctx.roundRect(-24, -56, 48, 36, [18, 18, 4, 4]);
    ctx.fill();
    ctx.strokeStyle = '#1C140A';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.fillStyle = '#3B4850';
    ctx.fillRect(-7, -69, 14, 14);
    ctx.fillStyle = state.player.venting ? '#49E39E' : '#D99B2B';
    ctx.fillRect(-11, -72, 22, 5);

    if (state.player.venting && p > 1) {
      const pr = Math.max(0.1, Math.min(1, p / 100));
      const flicker = 0.86 + 0.14 * Math.sin(t * 48);
      const coneH = (26 + pr * 46) * flicker;
      const coneW = 8 + pr * 13;
      const grad = ctx.createLinearGradient(0, -72, 0, -72 - coneH);
      grad.addColorStop(0, pr >= 0.78 ? 'rgba(255, 245, 224, 0.92)' : 'rgba(240, 251, 255, 0.85)');
      grad.addColorStop(1, 'rgba(220, 244, 250, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-5, -72);
      ctx.lineTo(-coneW, -72 - coneH);
      ctx.lineTo(coneW, -72 - coneH);
      ctx.lineTo(5, -72);
      ctx.closePath();
      ctx.fill();
    }

    const dialRadius = pulse.active ? 15 + pulsePhase * (0.5 + pulse.intensity * 1.1) : 15;
    ctx.fillStyle = '#F4EFE4';
    ctx.beginPath();
    ctx.arc(0, -37, dialRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isHovered
      ? '#F7D574'
      : pulse.active
        ? pulse.isRedline
          ? `rgba(228, 82, 69, ${(0.7 + 0.3 * pulsePhase).toFixed(2)})`
          : `rgba(232, 138, 62, ${(0.55 + 0.35 * pulsePhase).toFixed(2)})`
        : '#2A2218';
    ctx.lineWidth = isHovered ? 3 : pulse.active ? 2.4 + pulsePhase * 0.8 : 2;
    ctx.stroke();

    ctx.strokeStyle = '#D94136';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -37, 11, -0.35, 0.55);
    ctx.stroke();

    const angle = -Math.PI * 1.15 + (Math.max(0, Math.min(103, smoothP)) / 100) * (Math.PI * 1.32);
    const jitter = isHot ? Math.sin(t * 42) * 0.08 : 0;
    ctx.strokeStyle = isHot ? '#D94136' : '#1E272E';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -37);
    ctx.lineTo(Math.cos(angle + jitter) * 11, -37 + Math.sin(angle + jitter) * 11);
    ctx.stroke();

    ctx.fillStyle = '#1E272E';
    ctx.beginPath();
    ctx.arc(0, -37, 2.5, 0, Math.PI * 2);
    ctx.fill();

    if (isHovered && p > 5) {
      ctx.fillStyle = 'rgba(13, 30, 39, 0.88)';
      ctx.beginPath();
      ctx.roundRect(-42, -96, 84, 20, 4);
      ctx.fill();
      ctx.fillStyle = '#F4EFE6';
      ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CLICK TO VENT', 0, -83);
    }

    ctx.restore();
  }

  function drawCapstanRig(ctx, state, cap, t, isNearby, isHovered, isTitleScreen, skin) {
    const { x, y, wraps, maxWraps, locked, blockedByEddy, drumAngle, ratchetPulse } = cap;
    const isBeingCranked = state.player.ratchetingNodeId === cap.id;
    const pal = skin ? skin.palette : {
      baseFill: '#2B353C',
      baseStroke: '#12181C',
      drumFill: '#584435',
      drumStroke: '#181E22',
      sprocketFill: '#D99B2B',
      sprocketTeeth: '#F2C14E',
      sprocketStroke: '#1A140B',
      barFront: '#F2C14E',
      barBack: '#8C6626',
      chainColor: '#E2B248',
      auraRgb: '242, 193, 78',
    };
    const toothCount = skin ? skin.toothCount : 6;

    ctx.save();
    ctx.translate(x, y);

    const anyOtherLocked = state.capstans.some((c) => c.id !== cap.id && c.locked);
    if (!isTitleScreen && !locked && !blockedByEddy && (anyOtherLocked || isNearby || isHovered)) {
      const glowAlpha = anyOtherLocked ? 0.24 + Math.sin(t * 5) * 0.08 : 0.18;
      ctx.fillStyle = `rgba(${pal.auraRgb}, ${glowAlpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(0, -28, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(${pal.auraRgb}, ${(glowAlpha * 0.7).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(0, -28, 28, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = pal.baseFill;
    ctx.beginPath();
    ctx.moveTo(-26, 0);
    ctx.lineTo(-20, -14);
    ctx.lineTo(20, -14);
    ctx.lineTo(26, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = pal.baseStroke;
    ctx.lineWidth = 2;
    ctx.stroke();

    const pulseScale = 1 + ratchetPulse * 0.08;
    ctx.save();
    ctx.translate(0, -28);
    ctx.scale(pulseScale, pulseScale);

    ctx.fillStyle = blockedByEddy ? '#3C5866' : locked ? '#2E7D5E' : pal.drumFill;
    ctx.beginPath();
    ctx.roundRect(-16, -15, 32, 28, 4);
    ctx.fill();
    ctx.strokeStyle = pal.drumStroke;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Rotating toothed sprocket gear collar around lower drum rim
    const collarTeeth = Math.max(4, Math.round(toothCount / 2));
    ctx.fillStyle = blockedByEddy ? '#54707E' : locked ? '#3EA878' : pal.sprocketTeeth;
    ctx.strokeStyle = pal.sprocketStroke;
    ctx.lineWidth = 1.2;
    for (let i = 0; i < collarTeeth; i++) {
      const phase = ((drumAngle / Math.PI) + i / collarTeeth) % 1;
      const norm = phase < 0 ? phase + 1 : phase;
      const toothX = -17 + norm * 34;
      if (toothX >= -18 && toothX <= 18) {
        ctx.fillRect(toothX - 2.2, 8, 4.4, 6);
        ctx.strokeRect(toothX - 2.2, 8, 4.4, 6);
      }
    }

    const fullCoils = Math.min(maxWraps, Math.ceil(wraps));
    ctx.strokeStyle = locked ? '#52E09D' : pal.chainColor;
    ctx.lineWidth = 3.2;
    for (let c = 0; c < fullCoils; c++) {
      const cy = 9 - c * 6;
      ctx.beginPath();
      ctx.moveTo(-17, cy);
      ctx.lineTo(17, cy - 1.5);
      ctx.stroke();
    }

    ctx.fillStyle = blockedByEddy ? '#5D7B8A' : locked ? '#47C98A' : pal.sprocketFill;
    ctx.beginPath();
    ctx.roundRect(-21, -21, 42, 8, 3);
    ctx.fill();
    ctx.strokeStyle = pal.sprocketStroke;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    for (let spoke = 0; spoke < 2; spoke++) {
      const a = drumAngle + spoke * Math.PI;
      const barX = Math.cos(a) * 28;
      const frontFactor = Math.sin(a);
      ctx.strokeStyle = frontFactor >= 0 ? pal.barFront : pal.barBack;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -17);
      ctx.lineTo(barX, -17);
      ctx.stroke();
    }

    ctx.restore();

    if (!isTitleScreen) {
      const ringY = -74;
      const segW = 11;
      const gap = 3;
      const totalW = maxWraps * segW + (maxWraps - 1) * gap;
      const startX = -totalW * 0.5;

      for (let i = 0; i < maxWraps; i++) {
        const filled = wraps >= i + 0.99;
        const partial = !filled && wraps > i ? wraps - i : 0;
        const sx = startX + i * (segW + gap);

        ctx.fillStyle = 'rgba(13, 28, 36, 0.85)';
        ctx.fillRect(sx - 1, ringY - 1, segW + 2, 8);

        if (filled) {
          ctx.fillStyle = locked ? '#3ED18F' : '#F2C14E';
          ctx.fillRect(sx, ringY, segW, 6);
        } else if (partial > 0) {
          ctx.fillStyle = '#F2C14E';
          ctx.fillRect(sx, ringY, segW * partial, 6);
        } else {
          ctx.fillStyle = 'rgba(140, 166, 178, 0.25)';
          ctx.fillRect(sx, ringY, segW, 6);
        }
      }

      let badgeText = null;
      let badgeColor = '#F4EFE6';
      if (blockedByEddy) {
        badgeText = 'EDDY BLOCKED';
        badgeColor = '#7EE6F8';
      } else if (locked) {
        badgeText = 'PAWL LOCKED';
        badgeColor = '#55E6A5';
      } else if (isBeingCranked) {
        badgeText = 'HAULING...';
        badgeColor = '#F7D574';
      } else if (isNearby || isHovered) {
        badgeText = 'E / CLICK RATCHET';
        badgeColor = '#F7D574';
      } else if (anyOtherLocked) {
        badgeText = 'NEXT RIG';
        badgeColor = '#F7D574';
      }

      if (badgeText) {
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        const tw = ctx.measureText(badgeText).width + 14;
        ctx.fillStyle = 'rgba(10, 26, 34, 0.88)';
        ctx.beginPath();
        ctx.roundRect(-tw * 0.5, ringY - 22, tw, 17, 4);
        ctx.fill();
        ctx.fillStyle = badgeColor;
        ctx.textAlign = 'center';
        ctx.fillText(badgeText, 0, ringY - 10);
      }
    }

    ctx.restore();
  }

  function drawMoonTideEddy(ctx, eddy, t) {
    const { x, y, radius, phase, swirlAngle, intensity, timer, phaseDuration } = eddy;

    ctx.save();
    ctx.translate(x, y);

    if (phase === 'telegraph') {
      const progress = 1 - Math.max(0, timer / Math.max(0.1, phaseDuration));
      const pulse = 0.7 + 0.3 * Math.sin(t * 14);

      ctx.strokeStyle = `rgba(126, 230, 248, ${(0.75 * pulse).toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, radius * (0.65 + progress * 0.35), swirlAngle, swirlAngle + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = 'rgba(242, 193, 78, 0.9)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.52, -Math.PI * 0.5, -Math.PI * 0.5 + progress * Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(14, 34, 48, 0.85)';
      ctx.beginPath();
      ctx.roundRect(-48, -radius - 16, 96, 18, 4);
      ctx.fill();
      ctx.fillStyle = '#7EE6F8';
      ctx.font = '600 10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('EDDY INCOMING', 0, -radius - 4);
    } else {
      const r = radius * (0.88 + intensity * 0.14);
      const vortex = ctx.createRadialGradient(0, 0, 8, 0, 0, r);
      vortex.addColorStop(0, `rgba(18, 58, 86, ${(0.82 * intensity).toFixed(2)})`);
      vortex.addColorStop(0.55, `rgba(48, 146, 178, ${(0.62 * intensity).toFixed(2)})`);
      vortex.addColorStop(1, 'rgba(126, 230, 248, 0)');
      ctx.fillStyle = vortex;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(188, 245, 255, ${(0.82 * intensity).toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      for (let arm = 0; arm < 3; arm++) {
        const baseA = swirlAngle + (arm * Math.PI * 2) / 3;
        ctx.beginPath();
        for (let s = 0; s <= 16; s++) {
          const frac = s / 16;
          const a = baseA + frac * 2.5;
          const rad = 10 + frac * (r * 0.85);
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad * 0.72;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  function drawPlayer(ctx, state, t, isTitleScreen) {
    const p = state.player;
    const stride = Math.sin(p.walkDistance * 0.085);
    const isMoving = Math.abs(p.vx) > 22 && p.grounded;
    const isRatcheting = p.ratchetingNodeId !== null;
    const idleBob = isTitleScreen || (!isMoving && p.grounded) ? Math.sin(t * 3.2) * 1.4 : 0;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(p.facing * p.scaleX, p.scaleY);

    if (p.grounded) {
      ctx.fillStyle = 'rgba(10, 20, 26, 0.35)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 15, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const flashWhite = p.hurtFlashTimer > 0 && Math.floor(t * 28) % 2 === 0;

    const leftLegX = isMoving ? stride * 7 : -5;
    const rightLegX = isMoving ? -stride * 7 : 5;
    const leftLegY = isMoving ? Math.min(0, -stride * 4) : 0;
    const rightLegY = isMoving ? Math.min(0, stride * 4) : 0;

    ctx.fillStyle = flashWhite ? '#FFFFFF' : '#1E272E';
    ctx.beginPath();
    ctx.roundRect(leftLegX - 5, -11 + leftLegY, 10, 11, 3);
    ctx.roundRect(rightLegX - 5, -11 + rightLegY, 10, 11, 3);
    ctx.fill();

    ctx.fillStyle = flashWhite ? '#FFFFFF' : '#E59A24';
    ctx.beginPath();
    ctx.moveTo(-12, -10 + idleBob);
    ctx.lineTo(-9, -31 + idleBob);
    ctx.lineTo(10, -31 + idleBob);
    ctx.lineTo(13, -10 + idleBob);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2B1F0F';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#36271A';
    ctx.fillRect(-11, -18 + idleBob, 22, 4);
    ctx.fillStyle = '#F5D076';
    ctx.fillRect(1, -18 + idleBob, 4, 4);

    ctx.fillStyle = flashWhite ? '#FFFFFF' : '#F2D2B6';
    ctx.beginPath();
    ctx.arc(1, -36 + idleBob, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2B1F0F';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = '#1C2429';
    ctx.beginPath();
    ctx.arc(4.5, -36.5 + idleBob, 1.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = flashWhite ? '#FFFFFF' : '#D4821A';
    ctx.beginPath();
    ctx.moveTo(-11, -39 + idleBob);
    ctx.quadraticCurveTo(1, -50 + idleBob, 11, -39 + idleBob);
    ctx.lineTo(14, -37 + idleBob);
    ctx.lineTo(-14, -36 + idleBob);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2B1F0F';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    const armSwing = isRatcheting
      ? Math.sin(t * 16) * 7
      : isMoving
        ? -stride * 6
        : 0;
    ctx.strokeStyle = flashWhite ? '#FFFFFF' : '#D98C1C';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2, -26 + idleBob);
    ctx.lineTo(isRatcheting ? 16 + armSwing * 0.4 : 8 + armSwing, isRatcheting ? -20 + armSwing * 0.3 : -18 + idleBob);
    ctx.stroke();

    ctx.fillStyle = '#2A3339';
    ctx.beginPath();
    ctx.arc(
      isRatcheting ? 16 + armSwing * 0.4 : 8 + armSwing,
      isRatcheting ? -20 + armSwing * 0.3 : -18 + idleBob,
      3.2,
      0,
      Math.PI * 2
    );
    ctx.fill();

    ctx.restore();
  }

  function drawWaterFront(ctx, state, t, isMoon) {
    const { level, barge, currentStrength } = state;
    const w = level.worldWidth;
    const h = level.worldHeight;
    const wy = level.waterLevelY + 14;
    const haulMag = Math.min(1, Math.abs(barge.haulVelocity || 0) / 14);

    ctx.save();
    ctx.fillStyle = isMoon ? 'rgba(13, 52, 68, 0.52)' : 'rgba(26, 98, 114, 0.45)';
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 32) {
      const distWake = Math.abs(x - barge.x);
      const wakeRipple =
        distWake < 135
          ? Math.cos((distWake / 135) * Math.PI * 0.5) *
            (1.5 + haulMag * 4.8) *
            Math.sin(distWake * 0.14 - t * 9)
          : 0;
      const wave =
        Math.sin(x * 0.022 - t * (2.6 + currentStrength * 3.8)) * (3 + currentStrength * 3.5);
      ctx.lineTo(x, wy + wave + wakeRipple);
    }
    ctx.lineTo(w, wy);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Foreground caustic glint arcs near the surface
    const glintTint = isMoon ? '176, 234, 248' : '232, 250, 248';
    ctx.strokeStyle = `rgba(${glintTint}, ${(0.16 + haulMag * 0.14).toFixed(2)})`;
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 6; i++) {
      const gx = ((barge.x - 160 + i * 64 + Math.sin(t * 2.3 + i) * 18) % w + w) % w;
      const gy = wy + 18 + (i % 2) * 14 + Math.cos(t * 3.1 + i) * 4;
      ctx.beginPath();
      ctx.ellipse(gx, gy, 18 + haulMag * 12, 3.5, 0, 0, Math.PI);
      ctx.stroke();
    }

    ctx.strokeStyle = isMoon ? 'rgba(176, 228, 240, 0.34)' : 'rgba(235, 248, 250, 0.48)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 32) {
      const distWake = Math.abs(x - barge.x);
      const wakeRipple =
        distWake < 135
          ? Math.cos((distWake / 135) * Math.PI * 0.5) *
            (1.5 + haulMag * 4.8) *
            Math.sin(distWake * 0.14 - t * 9)
          : 0;
      const wave =
        Math.sin(x * 0.022 - t * (2.6 + currentStrength * 3.8)) * (3 + currentStrength * 3.5);
      if (x === 0) ctx.moveTo(x, wy + wave + wakeRipple);
      else ctx.lineTo(x, wy + wave + wakeRipple);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawWeatherOverlay(ctx, state, t, isMoon) {
    const { level, weather } = state;
    const w = level.worldWidth;
    const h = level.worldHeight;
    const wy = level.waterLevelY + 12;
    const intensity = Math.max(0, Math.min(1, weather.intensity));
    const sweep = weather.sweepProgress || 0;
    const tilt = weather.windTilt || -0.26;

    // Horizontal sweeping curtain bounds [leftEdge..rightEdge]
    let curtainLeft = -160;
    let curtainRight = w + 160;
    if (weather.phase === 'squall_in') {
      const p = Math.min(1, sweep / 0.5);
      curtainRight = -120 + p * (w + 280);
    } else if (weather.phase === 'squall_out') {
      const p = Math.max(0, (sweep - 0.5) / 0.5);
      curtainLeft = -120 + p * (w + 280);
    }

    const fadeMargin = 220;
    function getCurtainAlpha(x) {
      if (x < curtainLeft - fadeMargin || x > curtainRight + fadeMargin) return 0;
      let a = 1;
      if (x < curtainLeft + fadeMargin) {
        a = Math.min(a, Math.max(0, (x - (curtainLeft - fadeMargin)) / (fadeMargin * 2)));
      }
      if (x > curtainRight - fadeMargin) {
        a = Math.min(a, Math.max(0, ((curtainRight + fadeMargin) - x) / (fadeMargin * 2)));
      }
      return a;
    }

    ctx.save();

    // 1. Atmospheric sweeping rain mist veil
    const veilAlpha = (isMoon ? 0.14 : 0.18) * intensity;
    const veilGrad = ctx.createLinearGradient(
      Math.max(0, curtainLeft - 120),
      0,
      Math.min(w, curtainRight + 120),
      0
    );
    veilGrad.addColorStop(0, 'rgba(14, 34, 48, 0)');
    veilGrad.addColorStop(0.18, `rgba(14, 34, 48, ${veilAlpha.toFixed(3)})`);
    veilGrad.addColorStop(0.82, `rgba(14, 34, 48, ${veilAlpha.toFixed(3)})`);
    veilGrad.addColorStop(1, 'rgba(14, 34, 48, 0)');
    ctx.fillStyle = veilGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle upper-sky coastal lightning shimmer during peak squall
    if (weather.flashAlpha > 0.005) {
      const flashGrad = ctx.createLinearGradient(0, 0, 0, wy * 0.75);
      flashGrad.addColorStop(0, `rgba(220, 242, 255, ${weather.flashAlpha.toFixed(3)})`);
      flashGrad.addColorStop(1, 'rgba(220, 242, 255, 0)');
      ctx.fillStyle = flashGrad;
      ctx.fillRect(0, 0, w, wy * 0.75);
    }

    // 2. Two-layer angled rain streaks (far fine mist + near crisp droplets)
    const streakCount = Math.round(32 + intensity * 68);
    ctx.lineCap = 'round';
    for (let i = 0; i < streakCount; i++) {
      const isNear = i % 3 === 0;
      const speed = isNear ? 760 + (i % 5) * 45 : 540 + (i % 4) * 35;
      const len = isNear ? 24 + intensity * 12 : 14 + intensity * 8;
      const seedX = (i * 197.3 + (i % 7) * 53) % (w + 260);
      const seedY = (i * 113.7) % (wy + 80);

      const fallY = (seedY + t * speed) % (wy + 40);
      const driftX = (seedX + t * speed * tilt) % (w + 260);
      const rx = driftX < -60 ? driftX + w + 260 : driftX;
      const mask = getCurtainAlpha(rx);
      if (mask <= 0.04) continue;

      const alpha = (isNear ? 0.36 : 0.19) * intensity * mask;
      ctx.strokeStyle = isMoon
        ? `rgba(176, 224, 244, ${alpha.toFixed(3)})`
        : `rgba(228, 246, 252, ${alpha.toFixed(3)})`;
      ctx.lineWidth = isNear ? 1.5 : 1.0;
      ctx.beginPath();
      ctx.moveTo(rx, fallY - len);
      ctx.lineTo(rx + len * tilt, fallY);
      ctx.stroke();
    }

    // 3. Waterline raindrop splash rings & micro-beads inside the active curtain
    const splashCount = Math.round(8 + intensity * 18);
    for (let s = 0; s < splashCount; s++) {
      const cycle = (t * 2.6 + s * 0.37) % 1;
      const sx = ((s * 173 + Math.floor(t * 2.6 + s * 0.37) * 97) % (w - 80)) + 40;
      const mask = getCurtainAlpha(sx);
      if (mask <= 0.08) continue;

      const sy = wy + 2 + (s % 4) * 5;
      const radius = 2 + cycle * 9;
      const alpha = (1 - cycle) * 0.42 * intensity * mask;
      ctx.strokeStyle = isMoon
        ? `rgba(176, 232, 248, ${alpha.toFixed(3)})`
        : `rgba(236, 250, 252, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(sx, sy, radius * 1.4, radius * 0.38, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  CC.renderScene = renderScene;
})();
