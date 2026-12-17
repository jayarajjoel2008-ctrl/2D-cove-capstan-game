(() => {
  const CC = (window.CoveCapstan = window.CoveCapstan || {});

  const SVG_NS = 'http://www.w3.org/2000/svg';

  const RISK_COLORS = {
    Calm: '#43C98B',
    Choppy: '#6BD1DE',
    Surge: '#E8B13E',
    Redline: '#E45245',
  };

  const CHART_PAD = { left: 38, right: 16, top: 22, bottom: 28 };

  function createSvgEl(tag, attrs = {}) {
    const el =
      typeof document.createElementNS === 'function'
        ? document.createElementNS(SVG_NS, tag)
        : document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  function getChartGeometry(width, height, hourCount) {
    const plotW = Math.max(80, width - CHART_PAD.left - CHART_PAD.right);
    const plotH = Math.max(70, height - CHART_PAD.top - CHART_PAD.bottom);
    const colStep = plotW / Math.max(1, hourCount - 1);
    return {
      padL: CHART_PAD.left,
      padR: CHART_PAD.right,
      padT: CHART_PAD.top,
      padB: CHART_PAD.bottom,
      width,
      height,
      plotW,
      plotH,
      colStep,
    };
  }

  function getPointY(pct, padT, plotH) {
    const clamped = Math.max(0, Math.min(100, pct));
    return padT + plotH * (1 - clamped / 100);
  }

  function getCurrentWaveY(slot, index, geom, timeSec, reducedMotion) {
    const ripple = reducedMotion
      ? 0
      : Math.sin(timeSec * 2.5 - index * 0.85) * (1.0 + (slot.currentIntensity / 100) * 2.2);
    const raw = getPointY(slot.currentIntensity, geom.padT, geom.plotH) + ripple;
    return Math.max(geom.padT + 2, Math.min(geom.padT + geom.plotH - 2, raw));
  }

  function isSquallSlot(slot, peakWeatherPct) {
    return (
      slot.weatherPhase === 'Heavy Rain' ||
      slot.weatherPhase === 'Squall In' ||
      slot.weatherIntensity >= 55 ||
      (peakWeatherPct > 0 && slot.weatherIntensity === peakWeatherPct)
    );
  }

  function getSquallTransitionKind(slots, index) {
    const slot = slots[index];
    if (!slot) return null;
    const prev = index > 0 ? slots[index - 1] : null;

    if (!prev) {
      if (slot.weatherPhase === 'Squall In' || slot.weatherPhase === 'Heavy Rain') {
        return 'onset';
      }
      return null;
    }

    if (prev.weatherPhase === slot.weatherPhase) return null;

    if (slot.weatherPhase === 'Heavy Rain') {
      return 'peak_shift';
    }
    if (
      slot.weatherPhase === 'Squall In' ||
      (prev.weatherPhase === 'Clear' && slot.weatherIntensity >= 44)
    ) {
      return 'onset';
    }
    if (
      slot.weatherPhase === 'Squall Out' ||
      prev.weatherPhase === 'Heavy Rain' ||
      prev.weatherPhase === 'Squall Out'
    ) {
      return 'dissipate';
    }
    return null;
  }

  function traceSmoothCurve(ctx, points) {
    if (points.length === 0) return;
    ctx.moveTo(points[0].x, points[0].y);
    if (points.length === 1) return;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[Math.max(0, i - 1)];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[Math.min(points.length - 1, i + 2)];
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;
      ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y);
    }
  }

  function drawForecastChart(ctx, width, height, forecast, state) {
    const slots = forecast.hours;
    if (!slots || slots.length === 0) return;

    const geom = getChartGeometry(width, height, slots.length);
    const { padL, padT, plotW, plotH, colStep } = geom;
    const n = slots.length;

    ctx.clearRect(0, 0, width, height);

    // Subtle chart panel backdrop
    const bgGrad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
    bgGrad.addColorStop(0, 'rgba(13, 33, 44, 0.92)');
    bgGrad.addColorStop(1, 'rgba(7, 20, 28, 0.96)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(padL, padT, plotW, plotH);

    // Percentage grid lines
    ctx.font = '600 10px "IBM Plex Mono", monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    for (const tick of [0, 25, 50, 75, 100]) {
      const y = getPointY(tick, padT, plotH);
      const isSurge = tick === forecast.surgeThresholdPct;
      ctx.save();
      ctx.strokeStyle = isSurge
        ? 'rgba(228, 82, 69, 0.55)'
        : 'rgba(155, 194, 206, 0.14)';
      ctx.lineWidth = isSurge ? 1.25 : 1;
      if (isSurge) ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = isSurge ? '#F88A7E' : '#7FA3B0';
      ctx.fillText(`${tick}%`, padL - 6, y);
    }

    // Critical threshold tag
    const surgeY = getPointY(forecast.surgeThresholdPct, padT, plotH);
    ctx.save();
    ctx.font = '600 9px "IBM Plex Mono", monospace';
    ctx.fillStyle = 'rgba(248, 138, 126, 0.85)';
    ctx.textAlign = 'right';
    ctx.fillText('SURGE REDLINE', padL + plotW - 4, surgeY - 8);
    ctx.restore();

    const reveal = state.reducedMotion ? 1 : state.revealProgress;
    const clipW = plotW * reveal;

    // 1. Weather / Squall Columns & Animated Rain Streaks
    if (state.showWeather) {
      const barW = Math.max(10, Math.min(26, (plotW / n) * 0.54));
      for (let i = 0; i < n; i++) {
        const slot = slots[i];
        const x = padL + i * colStep;
        const barReveal = Math.max(0, Math.min(1, reveal * (n + 0.5) - i));
        if (barReveal <= 0) continue;

        const barH = (slot.weatherIntensity / 100) * plotH * barReveal;
        const barTop = padT + plotH - barH;
        const barLeft = x - barW * 0.5;
        const isHighRain = slot.weatherIntensity >= 68;
        const isSelected = i === state.selectedHour || i === state.hoveredHour;

        const barGrad = ctx.createLinearGradient(0, barTop, 0, padT + plotH);
        barGrad.addColorStop(
          0,
          isHighRain ? 'rgba(242, 193, 78, 0.44)' : 'rgba(107, 209, 222, 0.30)'
        );
        barGrad.addColorStop(1, 'rgba(16, 42, 56, 0.12)');
        ctx.fillStyle = barGrad;
        ctx.fillRect(barLeft, barTop, barW, barH);

        if (isSelected) {
          ctx.strokeStyle = 'rgba(242, 193, 78, 0.65)';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(barLeft, barTop, barW, barH);
        }

        // Subtle falling rain streaks inside active squall bars
        if (slot.weatherIntensity >= 40 && barH > 14) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(barLeft, barTop, barW, barH);
          ctx.clip();
          ctx.strokeStyle = isHighRain
            ? 'rgba(247, 213, 116, 0.45)'
            : 'rgba(139, 232, 249, 0.32)';
          ctx.lineWidth = 1;
          const streaks = isHighRain ? 4 : 2;
          const speed = state.reducedMotion ? 0 : state.timeSec * (26 + slot.weatherIntensity * 0.35);
          for (let s = 0; s < streaks; s++) {
            const sx = barLeft + ((s + 0.5) / streaks) * barW;
            const sy = barTop + ((speed + s * 19 + i * 11) % Math.max(12, barH));
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(sx - 2.5, sy + 7);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // Weather Spline
      const weatherPts = slots.map((slot, i) => ({
        x: padL + i * colStep,
        y: getPointY(slot.weatherIntensity, padT, plotH),
      }));
      ctx.save();
      ctx.beginPath();
      ctx.rect(padL, padT - 6, clipW + 2, plotH + 12);
      ctx.clip();
      ctx.beginPath();
      traceSmoothCurve(ctx, weatherPts);
      ctx.strokeStyle = '#F2C14E';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // 2. Current Intensity Animated Wave Curve & Fill
    if (state.showCurrent) {
      const currentPts = slots.map((slot, i) => ({
        x: padL + i * colStep,
        y: getCurrentWaveY(slot, i, geom, state.timeSec, state.reducedMotion),
      }));

      ctx.save();
      ctx.beginPath();
      ctx.rect(padL, padT - 6, clipW + 2, plotH + 12);
      ctx.clip();

      // Area fill under current wave
      ctx.beginPath();
      traceSmoothCurve(ctx, currentPts);
      ctx.lineTo(currentPts[currentPts.length - 1].x, padT + plotH);
      ctx.lineTo(currentPts[0].x, padT + plotH);
      ctx.closePath();
      const areaGrad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
      areaGrad.addColorStop(0, 'rgba(73, 227, 158, 0.34)');
      areaGrad.addColorStop(0.7, 'rgba(87, 184, 201, 0.16)');
      areaGrad.addColorStop(1, 'rgba(13, 33, 44, 0.02)');
      ctx.fillStyle = areaGrad;
      ctx.fill();

      // Crisp emerald/coastal cyan current curve
      ctx.beginPath();
      traceSmoothCurve(ctx, currentPts);
      ctx.strokeStyle = '#49E39E';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();
    }

    // 3. Active / Hovered Hour Vertical Scanline
    const focusIdx =
      state.hoveredHour !== null && state.hoveredHour !== undefined
        ? state.hoveredHour
        : state.selectedHour;
    const selIdx = Math.max(0, Math.min(n - 1, focusIdx));
    const selX = padL + selIdx * colStep;

    ctx.save();
    ctx.strokeStyle = 'rgba(238, 245, 247, 0.42)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(selX, padT);
    ctx.lineTo(selX, padT + plotH);
    ctx.stroke();
    ctx.restore();

    // 4. X-Axis Hour Labels
    ctx.font = '600 10px "IBM Plex Mono", monospace';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    const labelStep = plotW < 420 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      if (i % labelStep !== 0 && i !== selIdx && i !== n - 1) continue;
      const x = padL + i * colStep;
      ctx.fillStyle = i === selIdx ? '#F7D574' : '#8FB1BD';
      ctx.fillText(slots[i].hourLabel.slice(0, 2) + 'h', x, padT + plotH + 8);
    }
  }

  function createDailyBriefingModal({
    dailyConfig,
    dailyClearedToday,
    salvageMultInfo,
    onReachForecastNode,
    onStartDaily,
    onClose,
  }) {
    const forecast = CC.createDailyWeatherForecast(dailyConfig, 12);
    const mult = salvageMultInfo || {
      permanentMultiplier: 1,
      streakDays: 0,
      streakMultiplier: 1,
      totalMultiplier: 1,
    };

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let selectedHour = 0;
    let peakIdx = 0;
    for (let i = 1; i < forecast.hours.length; i++) {
      if (forecast.hours[i].currentIntensity > forecast.hours[peakIdx].currentIntensity) {
        peakIdx = i;
      }
    }
    selectedHour = peakIdx;

    let hoveredHour = null;
    let isPlaying = !reducedMotion;
    let showCurrent = true;
    let showWeather = true;
    let revealProgress = reducedMotion ? 1 : 0;
    let timeSec = 0;
    let playAccum = 0;
    let rafId = null;
    let resizeObs = null;
    let hasBeenMounted = false;
    let destroyed = false;

    function cleanup() {
      if (destroyed) return;
      destroyed = true;
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      rafId = null;
      if (resizeObs) {
        resizeObs.disconnect();
        resizeObs = null;
      }
    }

    function closeAndCleanup() {
      cleanup();
      onClose();
    }

    const backdrop = document.createElement('div');
    backdrop.className = 'briefing-modal-backdrop';
    backdrop.dataset.testid = 'daily-briefing-modal';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'briefing-modal-title');
    backdrop.__destroyModal = cleanup;
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeAndCleanup();
    });

    const card = document.createElement('div');
    card.className = 'briefing-modal-card';

    // Header
    const header = document.createElement('div');
    header.className = 'briefing-modal-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'briefing-modal-title-wrap';

    const eyebrow = document.createElement('div');
    eyebrow.className = 'briefing-eyebrow font-mono-tabular';
    eyebrow.textContent = `Daily Tide Briefing · ${forecast.dateKey}`;

    const titleEl = document.createElement('h2');
    titleEl.id = 'briefing-modal-title';
    titleEl.className = 'briefing-modal-title font-display';
    titleEl.textContent = forecast.challengeName;

    const subEl = document.createElement('p');
    subEl.className = 'briefing-modal-subtitle';
    const themeLabel =
      forecast.theme === 'moontide_basin' ? 'Moontide Basin' : 'Daylight Cove';
    subEl.textContent = `${themeLabel} · Randomized Shifting Currents · ${
      dailyClearedToday ? 'Cleared Today' : 'Daily Reward Active'
    }`;

    titleWrap.append(eyebrow, titleEl, subEl);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.dataset.testid = 'close-daily-briefing-btn';
    closeBtn.setAttribute('aria-label', 'Close daily tide briefing');
    closeBtn.className = 'briefing-close-btn';
    closeBtn.textContent = 'Close';
    closeBtn.addEventListener('click', closeAndCleanup);

    header.append(titleWrap, closeBtn);

    // Tactical Summary Strip
    const summaryGrid = document.createElement('div');
    summaryGrid.className = 'briefing-summary-grid';
    summaryGrid.dataset.testid = 'briefing-summary-grid';

    const summaryCards = [
      {
        label: 'Tide Window',
        value: `${forecast.tideTimeLimit}s`,
        sub: `${forecast.eddyCount} shifting eddies`,
        accent: '#6BD1DE',
      },
      {
        label: 'Peak Current',
        value: `${forecast.peakCurrentPct}%`,
        sub: `${forecast.peakCurrentHour} · ${forecast.surgeDriftRate.toFixed(1)} kt`,
        accent: '#49E39E',
      },
      {
        label: 'Peak Squall',
        value: `${forecast.peakWeatherPct}%`,
        sub: `${forecast.peakWeatherHour} · ${forecast.redlineHoursCount} redline hrs`,
        accent: '#F2C14E',
      },
      {
        label: 'Salvage Rate',
        value: `${mult.totalMultiplier.toFixed(2)}×`,
        sub:
          mult.streakDays >= 2
            ? `1.50× Daily · ${mult.streakDays}d Streak`
            : '1.50× Daily Tide Base',
        accent: '#F7D574',
      },
    ];

    for (const sc of summaryCards) {
      const tile = document.createElement('div');
      tile.className = 'briefing-summary-tile';

      const lbl = document.createElement('span');
      lbl.className = 'briefing-summary-label';
      lbl.textContent = sc.label;

      const val = document.createElement('span');
      val.className = 'briefing-summary-val font-mono-tabular';
      val.style.color = sc.accent;
      val.textContent = sc.value;

      const sub = document.createElement('span');
      sub.className = 'briefing-summary-sub font-mono-tabular';
      sub.textContent = sc.sub;

      tile.append(lbl, val, sub);
      summaryGrid.appendChild(tile);
    }

    // Chart Section
    const chartPanel = document.createElement('div');
    chartPanel.className = 'briefing-chart-panel';

    const toolbar = document.createElement('div');
    toolbar.className = 'briefing-chart-toolbar';

    const chartHeading = document.createElement('span');
    chartHeading.className = 'briefing-chart-title font-mono-tabular';
    chartHeading.textContent = '12-Hour Weather & Current Breakdown';

    const controlsGroup = document.createElement('div');
    controlsGroup.className = 'briefing-chart-controls';

    const toggleCurrentBtn = document.createElement('button');
    toggleCurrentBtn.type = 'button';
    toggleCurrentBtn.dataset.testid = 'briefing-toggle-current';
    toggleCurrentBtn.className = 'briefing-series-btn briefing-series-current';

    const toggleWeatherBtn = document.createElement('button');
    toggleWeatherBtn.type = 'button';
    toggleWeatherBtn.dataset.testid = 'briefing-toggle-weather';
    toggleWeatherBtn.className = 'briefing-series-btn briefing-series-weather';

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.dataset.testid = 'briefing-play-btn';
    playBtn.className = 'briefing-play-btn font-mono-tabular';

    controlsGroup.append(toggleCurrentBtn, toggleWeatherBtn, playBtn);
    toolbar.append(chartHeading, controlsGroup);

    const canvasWrap = document.createElement('div');
    canvasWrap.className = 'briefing-canvas-wrap';

    const chartCanvas = document.createElement('canvas');
    chartCanvas.className = 'briefing-forecast-canvas';
    chartCanvas.dataset.testid = 'daily-forecast-canvas';
    chartCanvas.setAttribute(
      'aria-label',
      'Animated 12-hour weather and current intensity breakdown graph'
    );

    // Animated SVG Trend Points & Pulsing Squall Markers Overlay
    const svgOverlay = createSvgEl('svg', {
      class: 'briefing-svg-overlay',
      'data-testid': 'daily-forecast-svg-overlay',
      viewBox: '0 0 600 196',
      preserveAspectRatio: 'none',
      'aria-hidden': 'true',
    });

    const svgDefs = createSvgEl('defs');
    const glowFilter = createSvgEl('filter', {
      id: 'squall-ripple-glow',
      x: '-60%',
      y: '-60%',
      width: '220%',
      height: '220%',
    });
    const blurNode = createSvgEl('feGaussianBlur', {
      stdDeviation: '2.6',
      result: 'coloredBlur',
    });
    const mergeNode = createSvgEl('feMerge');
    mergeNode.appendChild(createSvgEl('feMergeNode', { in: 'coloredBlur' }));
    mergeNode.appendChild(createSvgEl('feMergeNode', { in: 'SourceGraphic' }));
    glowFilter.appendChild(blurNode);
    glowFilter.appendChild(mergeNode);
    svgDefs.appendChild(glowFilter);
    svgOverlay.appendChild(svgDefs);

    const svgWeatherGroup = createSvgEl('g', {
      'data-testid': 'briefing-svg-weather-group',
    });
    const svgCurrentGroup = createSvgEl('g', {
      'data-testid': 'briefing-svg-current-group',
    });
    const svgSquallGroup = createSvgEl('g', {
      'data-testid': 'briefing-svg-squall-group',
    });
    const svgTransitionGroup = createSvgEl('g', {
      'data-testid': 'briefing-svg-transition-group',
    });

    const currentPointNodes = [];
    const weatherPointNodes = [];
    const squallMarkerNodes = [];
    const transitionMarkerNodes = [];

    let lastChimedHour = -1;

    function notifyForecastNodeIfMarked(hourIdx) {
      if (typeof onReachForecastNode !== 'function') return;
      if (hourIdx === lastChimedHour) return;
      const slot = forecast.hours[hourIdx];
      if (!slot) return;
      const transitionKind = getSquallTransitionKind(forecast.hours, hourIdx);
      const isSquall = isSquallSlot(slot, forecast.peakWeatherPct);
      if (transitionKind || isSquall) {
        lastChimedHour = hourIdx;
        onReachForecastNode({ hourIndex: hourIdx, transitionKind, isSquall, slot });
      }
    }

    function selectHourIndex(hourIdx, pausePlayback = true) {
      const clamped = Math.max(0, Math.min(forecast.hours.length - 1, hourIdx));
      selectedHour = clamped;
      if (pausePlayback) {
        isPlaying = false;
      }
      syncControlsAndDetail();
      notifyForecastNodeIfMarked(clamped);
    }

    function bindChartNodeEvents(node, hourIdx) {
      node.addEventListener('mouseenter', () => setHoveredHour(hourIdx));
      node.addEventListener('click', (e) => {
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
        hoveredHour = hourIdx;
        selectHourIndex(hourIdx, true);
        syncTooltip();
        renderCanvasFrame();
      });
    }

    for (const slot of forecast.hours) {
      const i = slot.hourIndex;
      const delayStyle = `${i * 55}ms`;

      // Weather trend point
      const wxGroup = createSvgEl('g', {
        class: 'briefing-svg-point briefing-svg-point-weather',
        'data-testid': `briefing-svg-weather-point-${i}`,
      });
      wxGroup.style.animationDelay = delayStyle;
      const wxHalo = createSvgEl('circle', {
        class: 'briefing-svg-halo briefing-svg-halo-weather',
        r: 7,
      });
      const wxCore = createSvgEl('circle', {
        class: 'briefing-svg-core briefing-svg-core-weather',
        r: 3.4,
      });
      wxGroup.appendChild(wxHalo);
      wxGroup.appendChild(wxCore);
      bindChartNodeEvents(wxGroup, i);
      svgWeatherGroup.appendChild(wxGroup);
      weatherPointNodes.push({ group: wxGroup, halo: wxHalo, core: wxCore, slot });

      // Current trend point
      const curGroup = createSvgEl('g', {
        class: `briefing-svg-point briefing-svg-point-current${
          slot.riskBand === 'Redline' ? ' briefing-svg-point-redline' : ''
        }`,
        'data-testid': `briefing-svg-current-point-${i}`,
      });
      curGroup.style.animationDelay = delayStyle;
      const curHalo = createSvgEl('circle', {
        class: 'briefing-svg-halo briefing-svg-halo-current',
        r: 8.5,
      });
      const curCore = createSvgEl('circle', {
        class: 'briefing-svg-core briefing-svg-core-current',
        r: 4,
      });
      curCore.style.fill = RISK_COLORS[slot.riskBand] || '#49E39E';
      curGroup.appendChild(curHalo);
      curGroup.appendChild(curCore);
      bindChartNodeEvents(curGroup, i);
      svgCurrentGroup.appendChild(curGroup);
      currentPointNodes.push({ group: curGroup, halo: curHalo, core: curCore, slot });

      // Pulsing squall marker on active storm / squall hours
      if (isSquallSlot(slot, forecast.peakWeatherPct)) {
        const isSevere = slot.weatherPhase === 'Heavy Rain' || slot.weatherIntensity >= 70;
        const sqGroup = createSvgEl('g', {
          class: `briefing-squall-marker${isSevere ? ' briefing-squall-severe' : ''}`,
          'data-testid': `briefing-squall-marker-${i}`,
        });
        sqGroup.style.animationDelay = `${(i % 4) * 220}ms`;
        const sqRing = createSvgEl('circle', {
          class: 'briefing-squall-pulse',
          r: 10,
          filter: 'url(#squall-ripple-glow)',
        });
        const sqRingInner = createSvgEl('circle', {
          class: 'briefing-squall-pulse briefing-squall-pulse-delayed',
          r: 6.5,
          filter: 'url(#squall-ripple-glow)',
        });
        const sqDiamond = createSvgEl('polygon', {
          class: 'briefing-squall-diamond',
          points: '0,-5.5 5.5,0 0,5.5 -5.5,0',
        });
        sqGroup.appendChild(sqRing);
        sqGroup.appendChild(sqRingInner);
        sqGroup.appendChild(sqDiamond);
        bindChartNodeEvents(sqGroup, i);
        svgSquallGroup.appendChild(sqGroup);
        squallMarkerNodes.push({
          group: sqGroup,
          ring: sqRing,
          ringInner: sqRingInner,
          diamond: sqDiamond,
          slot,
        });
      }

      // Glowing SVG ripple pulses on squall phase transition nodes
      const transitionKind = getSquallTransitionKind(forecast.hours, i);
      if (transitionKind) {
        const trGroup = createSvgEl('g', {
          class: `briefing-squall-transition briefing-transition-${transitionKind}`,
          'data-testid': `briefing-squall-transition-${i}`,
          'data-transition': transitionKind,
        });
        const trOuter = createSvgEl('circle', {
          class: 'briefing-transition-ripple briefing-transition-ripple-outer',
          r: 13.5,
          filter: 'url(#squall-ripple-glow)',
        });
        const trMid = createSvgEl('circle', {
          class: 'briefing-transition-ripple briefing-transition-ripple-mid',
          r: 9.5,
          filter: 'url(#squall-ripple-glow)',
        });
        const trInner = createSvgEl('circle', {
          class: 'briefing-transition-ripple briefing-transition-ripple-inner',
          r: 6,
          filter: 'url(#squall-ripple-glow)',
        });
        const chevronPts =
          transitionKind === 'dissipate'
            ? '-4,-2 0,3.5 4,-2 2,-2 0,0.8 -2,-2'
            : '-4,2 0,-3.5 4,2 2,2 0,-0.8 -2,2';
        const trCore = createSvgEl('polygon', {
          class: 'briefing-transition-chevron',
          points: chevronPts,
          filter: 'url(#squall-ripple-glow)',
        });
        trGroup.appendChild(trOuter);
        trGroup.appendChild(trMid);
        trGroup.appendChild(trInner);
        trGroup.appendChild(trCore);
        bindChartNodeEvents(trGroup, i);
        svgTransitionGroup.appendChild(trGroup);
        transitionMarkerNodes.push({ group: trGroup, slot, transitionKind });
      }
    }

    svgOverlay.appendChild(svgWeatherGroup);
    svgOverlay.appendChild(svgCurrentGroup);
    svgOverlay.appendChild(svgSquallGroup);
    svgOverlay.appendChild(svgTransitionGroup);

    // Floating Hover Tooltip showing exact knot speeds
    const tooltipEl = document.createElement('div');
    tooltipEl.className = 'briefing-hover-tooltip font-mono-tabular';
    tooltipEl.dataset.testid = 'briefing-hover-tooltip';
    tooltipEl.hidden = true;

    const tooltipHead = document.createElement('div');
    tooltipHead.className = 'briefing-tooltip-head';
    tooltipHead.dataset.testid = 'briefing-tooltip-head';

    const tooltipCurKnots = document.createElement('div');
    tooltipCurKnots.className = 'briefing-tooltip-row briefing-tooltip-current';
    tooltipCurKnots.dataset.testid = 'briefing-tooltip-current-knots';

    const tooltipWindKnots = document.createElement('div');
    tooltipWindKnots.className = 'briefing-tooltip-row briefing-tooltip-wind';
    tooltipWindKnots.dataset.testid = 'briefing-tooltip-wind-knots';

    const tooltipEddy = document.createElement('div');
    tooltipEddy.className = 'briefing-tooltip-row briefing-tooltip-eddy';
    tooltipEddy.dataset.testid = 'briefing-tooltip-eddy';

    tooltipEl.append(tooltipHead, tooltipCurKnots, tooltipWindKnots, tooltipEddy);
    canvasWrap.append(chartCanvas, svgOverlay, tooltipEl);

    // Interactive Hour Pills
    const hourPillsWrap = document.createElement('div');
    hourPillsWrap.className = 'briefing-hour-pills';
    hourPillsWrap.dataset.testid = 'briefing-hour-pills';
    const hourPillButtons = [];

    for (const slot of forecast.hours) {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.dataset.testid = `briefing-hour-${slot.hourIndex}`;
      pill.className = 'briefing-hour-pill font-mono-tabular';

      const hrSpan = document.createElement('span');
      hrSpan.textContent = slot.hourLabel.slice(0, 2);

      const dotSpan = document.createElement('span');
      dotSpan.className = 'briefing-hour-dot';
      dotSpan.style.backgroundColor = RISK_COLORS[slot.riskBand] || '#49E39E';

      pill.append(hrSpan, dotSpan);
      pill.addEventListener('click', () => {
        selectHourIndex(slot.hourIndex, true);
        renderCanvasFrame();
      });
      hourPillsWrap.appendChild(pill);
      hourPillButtons.push(pill);
    }

    // Selected Hour Breakdown Detail
    const detailCard = document.createElement('div');
    detailCard.className = 'briefing-detail-card';
    detailCard.dataset.testid = 'briefing-hour-detail';

    const detailTop = document.createElement('div');
    detailTop.className = 'briefing-detail-top';

    const detailHourEl = document.createElement('span');
    detailHourEl.className = 'briefing-detail-hour font-mono-tabular';
    detailHourEl.dataset.testid = 'briefing-detail-hour';

    const detailBadgeEl = document.createElement('span');
    detailBadgeEl.className = 'briefing-detail-badge font-mono-tabular';
    detailBadgeEl.dataset.testid = 'briefing-detail-badge';

    detailTop.append(detailHourEl, detailBadgeEl);

    const metersGrid = document.createElement('div');
    metersGrid.className = 'briefing-meters-grid';

    function createMeterRow(label, fillColor) {
      const row = document.createElement('div');
      row.className = 'briefing-meter-row';

      const rowHead = document.createElement('div');
      rowHead.className = 'briefing-meter-head';

      const lbl = document.createElement('span');
      lbl.className = 'briefing-meter-label';
      lbl.textContent = label;

      const val = document.createElement('span');
      val.className = 'briefing-meter-val font-mono-tabular';

      rowHead.append(lbl, val);

      const track = document.createElement('div');
      track.className = 'briefing-meter-track';

      const fill = document.createElement('div');
      fill.className = 'briefing-meter-fill';
      fill.style.backgroundColor = fillColor;
      track.appendChild(fill);

      row.append(rowHead, track);
      return { row, val, fill };
    }

    const currentMeter = createMeterRow('Current Intensity', '#49E39E');
    const weatherMeter = createMeterRow('Weather / Squall', '#F2C14E');
    const eddyMeter = createMeterRow('Eddy Activity', '#6BD1DE');
    metersGrid.append(currentMeter.row, weatherMeter.row, eddyMeter.row);

    const advisoryEl = document.createElement('p');
    advisoryEl.className = 'briefing-detail-advisory';
    advisoryEl.dataset.testid = 'briefing-detail-advisory';

    detailCard.append(detailTop, metersGrid, advisoryEl);
    chartPanel.append(toolbar, canvasWrap, hourPillsWrap, detailCard);

    // Footer Actions
    const footer = document.createElement('div');
    footer.className = 'briefing-footer';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.dataset.testid = 'briefing-cancel-btn';
    cancelBtn.className = 'briefing-btn-secondary';
    cancelBtn.textContent = 'Back to Title';
    cancelBtn.addEventListener('click', closeAndCleanup);

    const launchBtn = document.createElement('button');
    launchBtn.type = 'button';
    launchBtn.dataset.testid = 'briefing-start-daily-btn';
    launchBtn.className = 'briefing-btn-primary';
    launchBtn.textContent = dailyClearedToday ? 'Replay Daily Tide' : 'Launch Daily Tide';
    launchBtn.addEventListener('click', () => {
      cleanup();
      onStartDaily();
    });

    footer.append(cancelBtn, launchBtn);
    card.append(header, summaryGrid, chartPanel, footer);
    backdrop.appendChild(card);

    function syncControlsAndDetail() {
      toggleCurrentBtn.setAttribute('aria-pressed', String(showCurrent));
      toggleCurrentBtn.classList.toggle('briefing-series-active', showCurrent);
      toggleCurrentBtn.textContent = showCurrent ? 'Current ●' : 'Current ○';

      toggleWeatherBtn.setAttribute('aria-pressed', String(showWeather));
      toggleWeatherBtn.classList.toggle('briefing-series-active', showWeather);
      toggleWeatherBtn.textContent = showWeather ? 'Weather ●' : 'Weather ○';

      playBtn.setAttribute('aria-pressed', String(isPlaying));
      playBtn.textContent = isPlaying ? '❚❚ Pause' : '▶ Scrub';

      for (let i = 0; i < hourPillButtons.length; i++) {
        const active = i === selectedHour;
        hourPillButtons[i].classList.toggle('briefing-hour-pill-active', active);
        hourPillButtons[i].setAttribute('aria-pressed', String(active));
      }

      const slot = forecast.hours[selectedHour] || forecast.hours[0];
      detailHourEl.textContent = `${slot.hourLabel} Watch`;
      detailBadgeEl.textContent = `${slot.weatherPhase} · ${slot.riskBand}`;
      detailBadgeEl.style.color = RISK_COLORS[slot.riskBand] || '#EEF5F7';
      detailBadgeEl.style.borderColor = RISK_COLORS[slot.riskBand] || 'rgba(155, 194, 206, 0.3)';

      currentMeter.val.textContent = `${slot.currentIntensity}% (${slot.driftKnots.toFixed(2)} kt)`;
      currentMeter.fill.style.width = `${slot.currentIntensity}%`;

      weatherMeter.val.textContent = `${slot.weatherIntensity}% (Wind ${slot.windKnots} kt)`;
      weatherMeter.fill.style.width = `${slot.weatherIntensity}%`;

      eddyMeter.val.textContent = `${slot.eddyActivityPct}%`;
      eddyMeter.fill.style.width = `${slot.eddyActivityPct}%`;

      advisoryEl.textContent = slot.advisory;
    }

    toggleCurrentBtn.addEventListener('click', () => {
      if (showCurrent && !showWeather) showWeather = true;
      showCurrent = !showCurrent;
      syncControlsAndDetail();
      renderCanvasFrame();
    });

    toggleWeatherBtn.addEventListener('click', () => {
      if (showWeather && !showCurrent) showCurrent = true;
      showWeather = !showWeather;
      syncControlsAndDetail();
      renderCanvasFrame();
    });

    playBtn.addEventListener('click', () => {
      isPlaying = !isPlaying;
      playAccum = 0;
      syncControlsAndDetail();
    });

    function resolveHourFromPointer(clientX) {
      const rect = chartCanvas.getBoundingClientRect();
      const w = rect.width || chartCanvas.clientWidth || 600;
      const geom = getChartGeometry(w, rect.height || chartCanvas.clientHeight || 196, forecast.hours.length);
      const localX = clientX - (rect.left || 0) - geom.padL;
      const frac = Math.max(0, Math.min(1, localX / geom.plotW));
      return Math.round(frac * (forecast.hours.length - 1));
    }

    function syncTooltip(geom) {
      if (hoveredHour === null || hoveredHour === undefined) {
        tooltipEl.hidden = true;
        return;
      }
      const idx = Math.max(0, Math.min(forecast.hours.length - 1, hoveredHour));
      const slot = forecast.hours[idx];
      if (!slot) {
        tooltipEl.hidden = true;
        return;
      }

      tooltipEl.hidden = false;
      tooltipHead.textContent = `${slot.hourLabel} · ${slot.weatherPhase}`;
      tooltipHead.style.color = RISK_COLORS[slot.riskBand] || '#EEF5F7';
      tooltipCurKnots.textContent = `Current: ${slot.driftKnots.toFixed(2)} kt (${slot.currentIntensity}%)`;
      tooltipWindKnots.textContent = `Wind: ${slot.windKnots} kt (${slot.weatherIntensity}%)`;
      tooltipEddy.textContent = `Eddy: ${slot.eddyActivityPct}% · ${slot.riskBand}`;

      const chartGeom =
        geom ||
        getChartGeometry(
          chartCanvas.clientWidth || canvasWrap.clientWidth || 600,
          chartCanvas.clientHeight || 196,
          forecast.hours.length
        );
      const x = chartGeom.padL + idx * chartGeom.colStep;
      const curY = getCurrentWaveY(slot, idx, chartGeom, timeSec, reducedMotion);
      const wxY = getPointY(slot.weatherIntensity, chartGeom.padT, chartGeom.plotH);
      const anchorY = Math.min(curY, wxY);
      const tipW = 186;
      const tipH = 82;
      const leftPx =
        x > chartGeom.width * 0.56
          ? Math.max(8, x - tipW - 12)
          : Math.min(chartGeom.width - tipW - 8, x + 12);
      const topPx = Math.max(8, Math.min(chartGeom.height - tipH - 8, anchorY - 26));
      tooltipEl.style.left = `${Math.round(leftPx)}px`;
      tooltipEl.style.top = `${Math.round(topPx)}px`;
    }

    function syncSvgOverlay(geom) {
      const n = forecast.hours.length;
      svgOverlay.setAttribute('viewBox', `0 0 ${geom.width} ${geom.height}`);
      svgCurrentGroup.style.display = showCurrent ? '' : 'none';
      svgWeatherGroup.style.display = showWeather ? '' : 'none';
      svgSquallGroup.style.display = showWeather ? '' : 'none';
      svgTransitionGroup.style.display = showWeather ? '' : 'none';

      const reveal = reducedMotion ? 1 : revealProgress;
      const focusIdx =
        hoveredHour !== null && hoveredHour !== undefined ? hoveredHour : selectedHour;

      for (const node of currentPointNodes) {
        const i = node.slot.hourIndex;
        const x = geom.padL + i * geom.colStep;
        const y = getCurrentWaveY(node.slot, i, geom, timeSec, reducedMotion);
        const pointReveal = Math.max(0, Math.min(1, reveal * (n + 0.5) - i));
        const isActive = i === selectedHour;
        const isHovered = i === hoveredHour;
        const scale = isHovered ? 1.32 : isActive ? 1.18 : 1;

        node.group.setAttribute(
          'transform',
          `translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${scale})`
        );
        node.group.style.opacity = pointReveal.toFixed(2);
        node.group.classList.toggle('briefing-svg-point-active', isActive);
        node.group.classList.toggle('briefing-svg-point-hovered', isHovered);
      }

      for (const node of weatherPointNodes) {
        const i = node.slot.hourIndex;
        const x = geom.padL + i * geom.colStep;
        const y = getPointY(node.slot.weatherIntensity, geom.padT, geom.plotH);
        const pointReveal = Math.max(0, Math.min(1, reveal * (n + 0.5) - i));
        const isActive = i === selectedHour;
        const isHovered = i === hoveredHour;
        const scale = isHovered ? 1.28 : isActive ? 1.15 : 1;

        node.group.setAttribute(
          'transform',
          `translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${scale})`
        );
        node.group.style.opacity = pointReveal.toFixed(2);
        node.group.classList.toggle('briefing-svg-point-active', isActive);
        node.group.classList.toggle('briefing-svg-point-hovered', isHovered);
      }

      for (const sq of squallMarkerNodes) {
        const i = sq.slot.hourIndex;
        const x = geom.padL + i * geom.colStep;
        const y = getPointY(sq.slot.weatherIntensity, geom.padT, geom.plotH);
        const pointReveal = Math.max(0, Math.min(1, reveal * (n + 0.5) - i));
        sq.group.setAttribute('transform', `translate(${x.toFixed(2)}, ${y.toFixed(2)})`);
        sq.group.style.opacity = pointReveal.toFixed(2);
        sq.group.classList.toggle('briefing-squall-focused', i === focusIdx);
      }

      for (const tr of transitionMarkerNodes) {
        const i = tr.slot.hourIndex;
        const x = geom.padL + i * geom.colStep;
        const y = getPointY(tr.slot.weatherIntensity, geom.padT, geom.plotH);
        const pointReveal = Math.max(0, Math.min(1, reveal * (n + 0.5) - i));
        tr.group.setAttribute('transform', `translate(${x.toFixed(2)}, ${y.toFixed(2)})`);
        tr.group.style.opacity = pointReveal.toFixed(2);
        tr.group.classList.toggle('briefing-squall-focused', i === focusIdx);
      }
    }

    function setHoveredHour(idx) {
      const clamped =
        idx === null || idx === undefined
          ? null
          : Math.max(0, Math.min(forecast.hours.length - 1, idx));
      hoveredHour = clamped;
      syncTooltip();
      renderCanvasFrame();
    }

    function selectHourFromPointer(clientX) {
      const idx = resolveHourFromPointer(clientX);
      hoveredHour = idx;
      selectHourIndex(idx, true);
      syncTooltip();
      renderCanvasFrame();
    }

    canvasWrap.addEventListener('mousemove', (e) => {
      if (typeof e.clientX === 'number') {
        setHoveredHour(resolveHourFromPointer(e.clientX));
      }
    });

    canvasWrap.addEventListener('mouseleave', () => {
      setHoveredHour(null);
    });

    canvasWrap.addEventListener('click', (e) => {
      if (typeof e.clientX === 'number') {
        selectHourFromPointer(e.clientX);
      }
    });

    function renderCanvasFrame() {
      const cssW = chartCanvas.clientWidth || canvasWrap.clientWidth || 600;
      const cssH = chartCanvas.clientHeight || 196;
      const geom = getChartGeometry(cssW, cssH, forecast.hours.length);

      const ctx = chartCanvas.getContext && chartCanvas.getContext('2d');
      if (ctx) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const targetW = Math.max(1, Math.round(cssW * dpr));
        const targetH = Math.max(1, Math.round(cssH * dpr));
        if (chartCanvas.width !== targetW || chartCanvas.height !== targetH) {
          chartCanvas.width = targetW;
          chartCanvas.height = targetH;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawForecastChart(ctx, cssW, cssH, forecast, {
          selectedHour,
          hoveredHour,
          showCurrent,
          showWeather,
          revealProgress,
          timeSec,
          reducedMotion,
        });
      }

      syncSvgOverlay(geom);
      if (hoveredHour !== null) {
        syncTooltip(geom);
      }
    }

    syncControlsAndDetail();
    renderCanvasFrame();

    if (typeof ResizeObserver === 'function') {
      resizeObs = new ResizeObserver(() => {
        if (!destroyed) renderCanvasFrame();
      });
      resizeObs.observe(canvasWrap);
    }

    let lastNow =
      typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now();

    function stepAnimation(nowMs) {
      if (destroyed) return;
      if (backdrop.parentNode) {
        hasBeenMounted = true;
      } else if (hasBeenMounted) {
        cleanup();
        return;
      }

      const now = typeof nowMs === 'number' ? nowMs : Date.now();
      const dt = Math.min(0.1, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      timeSec += dt;

      if (!reducedMotion && revealProgress < 1) {
        revealProgress = Math.min(1, revealProgress + dt / 0.85);
      } else {
        revealProgress = 1;
      }

      if (isPlaying && revealProgress >= 1) {
        playAccum += dt;
        if (playAccum >= 1.15) {
          playAccum = 0;
          selectHourIndex((selectedHour + 1) % forecast.hours.length, false);
        }
      }

      renderCanvasFrame();
      rafId = requestAnimationFrame(stepAnimation);
    }

    if (typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(stepAnimation);
    }

    return backdrop;
  }

  CC.createDailyBriefingModal = createDailyBriefingModal;
})();
