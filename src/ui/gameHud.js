(() => {
  const CC = (window.CoveCapstan = window.CoveCapstan || {});

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function svgEl(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  function createGameHud({ onToggleMute, onPause, onRestart }) {
    const root = document.createElement('div');
    root.className = 'game-hud';

    const topRow = document.createElement('div');
    topRow.className = 'hud-top-row';

    // Top-Left Cluster: Stage, Barge Haul Progress, Shifting Current & Moon-Tide Timer
    const haulCard = document.createElement('div');
    haulCard.className = 'hud-card hud-haul-card';

    const haulHeader = document.createElement('div');
    haulHeader.className = 'hud-card-header';
    const levelLabelEl = document.createElement('span');
    levelLabelEl.className = 'hud-level-label';
    const haulValueEl = document.createElement('span');
    haulValueEl.className = 'hud-haul-value font-mono-tabular';
    haulValueEl.dataset.testid = 'hud-haul-progress';
    haulHeader.append(levelLabelEl, haulValueEl);

    const haulTrack = document.createElement('div');
    haulTrack.className = 'hud-haul-track';
    const haulFillEl = document.createElement('div');
    haulFillEl.className = 'hud-bar-fill';
    haulTrack.appendChild(haulFillEl);

    const statusLine = document.createElement('div');
    statusLine.className = 'hud-status-line font-mono-tabular';

    const currentSpanEl = document.createElement('span');
    currentSpanEl.className = 'hud-current-indicator';
    const currentSvg = svgEl('svg', { viewBox: '0 0 24 24', class: 'hud-icon-sm', 'aria-hidden': 'true' });
    currentSvg.appendChild(
      svgEl('path', {
        d: 'M20 8c-2 0-3-2-5-2s-3 2-5 2-3-2-5-2M20 14c-2 0-3-2-5-2s-3 2-5 2-3-2-5-2M7 18l-3-3 3-3',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '2.4',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      })
    );
    const currentLabelEl = document.createElement('span');
    currentSpanEl.append(currentSvg, currentLabelEl);

    const tideTimerEl = document.createElement('span');
    tideTimerEl.className = 'hud-tide-timer';
    tideTimerEl.dataset.testid = 'hud-tide-timer';
    statusLine.append(currentSpanEl, tideTimerEl);

    haulCard.append(haulHeader, haulTrack, statusLine);

    // Top-Center Cluster: Central Pressure Gauge (Redline Critical Readout)
    const pressureGaugeEl = document.createElement('div');
    pressureGaugeEl.className = 'hud-card hud-pressure-card';
    pressureGaugeEl.dataset.testid = 'hud-pressure-gauge';
    pressureGaugeEl.dataset.pressurePulse = 'idle';

    const pressureHeader = document.createElement('div');
    pressureHeader.className = 'hud-card-header';

    const pressureTitleWrap = document.createElement('span');
    pressureTitleWrap.className = 'hud-pressure-title';

    const pressureDialSvgEl = svgEl('svg', {
      viewBox: '0 0 24 24',
      class: 'hud-pressure-dial-svg',
      'aria-hidden': 'true',
    });
    const pressureDialCircleEl = svgEl('circle', {
      cx: '12',
      cy: '13',
      r: '8.5',
      fill: '#132B38',
      stroke: '#E8B13E',
      'stroke-width': '2',
    });
    const redlineArcEl = svgEl('path', {
      d: 'M16.5 8.5 A6 6 0 0 1 18 13',
      fill: 'none',
      stroke: '#E45245',
      'stroke-width': '2.4',
    });
    const pressureNeedleEl = svgEl('line', {
      x1: '12',
      y1: '13',
      x2: '15.5',
      y2: '9.5',
      stroke: '#F6F1E7',
      'stroke-width': '2',
      'stroke-linecap': 'round',
    });
    const pressureHubEl = svgEl('circle', {
      cx: '12',
      cy: '13',
      r: '1.4',
      fill: '#F6F1E7',
    });
    pressureDialSvgEl.append(pressureDialCircleEl, redlineArcEl, pressureNeedleEl, pressureHubEl);

    const pressureTextLabel = document.createElement('span');
    pressureTextLabel.textContent = 'Pressure';
    pressureTitleWrap.append(pressureDialSvgEl, pressureTextLabel);

    const pressureReadoutWrap = document.createElement('div');
    pressureReadoutWrap.className = 'hud-pressure-readout';
    const pressureBandEl = document.createElement('span');
    pressureBandEl.className = 'hud-pressure-band font-mono-tabular';
    pressureBandEl.dataset.testid = 'hud-pressure-band';
    const pressureValueEl = document.createElement('span');
    pressureValueEl.className = 'hud-pressure-value font-mono-tabular';
    pressureValueEl.dataset.testid = 'hud-pressure-value';
    pressureReadoutWrap.append(pressureBandEl, pressureValueEl);

    pressureHeader.append(pressureTitleWrap, pressureReadoutWrap);

    const pressureBarTrack = document.createElement('div');
    pressureBarTrack.className = 'hud-pressure-track';
    const pressureRedlineZoneEl = document.createElement('div');
    pressureRedlineZoneEl.className = 'hud-pressure-redline-zone';
    const pressureFillEl = document.createElement('div');
    pressureFillEl.className = 'hud-pressure-fill';
    const pressureFillGlowEl = document.createElement('div');
    pressureFillGlowEl.className = 'hud-pressure-fill-glow pressure-bar-pulsing';
    pressureFillGlowEl.hidden = true;
    pressureFillEl.appendChild(pressureFillGlowEl);
    pressureBarTrack.append(pressureRedlineZoneEl, pressureFillEl);

    pressureGaugeEl.append(pressureHeader, pressureBarTrack);

    // Top-Right Utility Square Icon Buttons: Mute [M], Restart [R], Pause [P]
    const utilityRow = document.createElement('div');
    utilityRow.className = 'hud-utility-row';

    const muteBtnEl = document.createElement('button');
    muteBtnEl.type = 'button';
    muteBtnEl.tabIndex = -1;
    muteBtnEl.title = 'Mute (M)';
    muteBtnEl.className = 'hud-icon-btn';
    muteBtnEl.addEventListener('click', (e) => {
      e.currentTarget.blur();
      onToggleMute();
    });

    const restartBtnEl = document.createElement('button');
    restartBtnEl.type = 'button';
    restartBtnEl.tabIndex = -1;
    restartBtnEl.setAttribute('aria-label', 'Restart level (R)');
    restartBtnEl.title = 'Restart (R)';
    restartBtnEl.className = 'hud-icon-btn';
    const restartSvg = svgEl('svg', { viewBox: '0 0 24 24', class: 'hud-icon-md', 'aria-hidden': 'true' });
    restartSvg.appendChild(
      svgEl('path', {
        d: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '2',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      })
    );
    restartBtnEl.appendChild(restartSvg);
    restartBtnEl.addEventListener('click', (e) => {
      e.currentTarget.blur();
      onRestart();
    });

    const pauseBtnEl = document.createElement('button');
    pauseBtnEl.type = 'button';
    pauseBtnEl.tabIndex = -1;
    pauseBtnEl.setAttribute('aria-label', 'Pause game (P or Escape)');
    pauseBtnEl.title = 'Pause (P / Esc)';
    pauseBtnEl.className = 'hud-icon-btn';
    const pauseSvg = svgEl('svg', { viewBox: '0 0 24 24', class: 'hud-icon-md', 'aria-hidden': 'true' });
    pauseSvg.appendChild(svgEl('rect', { x: '6', y: '5', width: '4', height: '14', rx: '1', fill: 'currentColor' }));
    pauseSvg.appendChild(svgEl('rect', { x: '14', y: '5', width: '4', height: '14', rx: '1', fill: 'currentColor' }));
    pauseBtnEl.appendChild(pauseSvg);
    pauseBtnEl.addEventListener('click', (e) => {
      e.currentTarget.blur();
      onPause();
    });

    utilityRow.append(muteBtnEl, restartBtnEl, pauseBtnEl);
    topRow.append(haulCard, pressureGaugeEl, utilityRow);

    // Bottom Safe-Margin Contextual Hint
    const promptWrapEl = document.createElement('div');
    promptWrapEl.className = 'hud-prompt-wrap';
    const promptBoxEl = document.createElement('div');
    promptBoxEl.className = 'hud-prompt-box';
    promptWrapEl.appendChild(promptBoxEl);

    root.append(topRow, promptWrapEl);

    let lastMutedState = null;

    function renderMuteIcon(isMuted) {
      if (lastMutedState === isMuted) return;
      lastMutedState = isMuted;
      muteBtnEl.setAttribute('aria-label', isMuted ? 'Unmute audio (M)' : 'Mute audio (M)');
      muteBtnEl.innerHTML = isMuted
        ? '<svg viewBox="0 0 24 24" class="hud-icon-md" aria-hidden="true"><path d="M11 5L6 9H3v6h3l5 4V5zM22 9l-6 6M16 9l6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
        : '<svg viewBox="0 0 24 24" class="hud-icon-md" aria-hidden="true"><path d="M11 5L6 9H3v6h3l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }

    function update(hud, muted) {
      const pressureColor =
        hud.pressureBand === 'REDLINE'
          ? '#E45245'
          : hud.pressureBand === 'CAUTION'
            ? '#E8B13E'
            : '#43C98B';

      const currentLabel =
        hud.currentPhase === 'surge'
          ? 'SURGE CURRENT'
          : hud.currentPhase === 'telegraph'
            ? 'SURGE BUILDING'
            : 'CALM TIDE';

      const currentAccent =
        hud.currentPhase === 'surge'
          ? '#F08C4B'
          : hud.currentPhase === 'telegraph'
            ? '#E8B13E'
            : '#6BD1DE';

      levelLabelEl.textContent =
        hud.levelIndex >= 2 ? `CUSTOM · ${hud.levelName}` : `L${hud.levelIndex + 1} · ${hud.levelName}`;
      haulValueEl.textContent = `${hud.haulProgress}%`;
      haulFillEl.style.transform = `scaleX(${Math.max(0.01, hud.haulProgress / 100)})`;
      haulFillEl.style.backgroundColor = hud.haulProgress >= 85 ? '#43C98B' : '#E8B13E';

      currentSpanEl.style.color = currentAccent;
      currentLabelEl.textContent = currentLabel;

      if (hud.tideRemaining !== null) {
        tideTimerEl.hidden = false;
        tideTimerEl.textContent = `Tide ${hud.tideRemaining}s`;
        tideTimerEl.style.color = hud.tideRemaining <= 20 ? '#E45245' : '#A9DCE8';
      } else {
        tideTimerEl.hidden = true;
      }

      const pressurePulse = CC.computePressurePulseMetrics(hud.pressure, hud.venting);
      const pulseRgb = pressurePulse.isRedline ? '228, 82, 69' : '232, 138, 62';
      const needleRad = (pressurePulse.needleAngleDeg * Math.PI) / 180;
      const needleX = 12 + Math.cos(needleRad) * 5.2;
      const needleY = 13 + Math.sin(needleRad) * 5.2;

      pressureGaugeEl.dataset.pressurePulse = pressurePulse.active
        ? pressurePulse.isRedline
          ? 'redline'
          : 'approaching'
        : 'idle';
      pressureGaugeEl.classList.toggle('pressure-gauge-pulsing', pressurePulse.active);
      pressureGaugeEl.style.border =
        hud.pressureBand === 'REDLINE'
          ? '1px solid rgba(228, 82, 69, 0.85)'
          : pressurePulse.active
            ? `1px solid rgba(${pulseRgb}, ${(0.45 + pressurePulse.intensity * 0.4).toFixed(2)})`
            : '1px solid rgba(217, 155, 43, 0.36)';
      pressureGaugeEl.style.setProperty('--pressure-pulse-duration', `${pressurePulse.durationMs}ms`);
      pressureGaugeEl.style.setProperty('--pressure-pulse-scale', `${pressurePulse.iconScale}`);
      pressureGaugeEl.style.setProperty('--pressure-pulse-spread', `${pressurePulse.glowSpreadPx}px`);
      pressureGaugeEl.style.setProperty('--pressure-pulse-glow', `rgba(${pulseRgb}, ${pressurePulse.glowAlpha})`);
      pressureGaugeEl.style.setProperty(
        '--pressure-pulse-inset',
        `rgba(${pulseRgb}, ${(pressurePulse.glowAlpha * 0.32).toFixed(3)})`
      );
      pressureGaugeEl.style.setProperty(
        '--pressure-bar-glow-alpha',
        `${(0.32 + pressurePulse.intensity * 0.56).toFixed(2)}`
      );

      pressureDialSvgEl.classList.toggle('pressure-dial-pulsing', pressurePulse.active);
      pressureDialCircleEl.setAttribute('stroke', pressurePulse.isRedline ? '#E45245' : '#E8B13E');
      pressureNeedleEl.setAttribute('x2', needleX.toFixed(2));
      pressureNeedleEl.setAttribute('y2', needleY.toFixed(2));
      pressureNeedleEl.setAttribute('stroke', pressurePulse.isRedline ? '#FF8B7F' : '#F6F1E7');

      pressureBandEl.classList.toggle('pressure-bar-pulsing', pressurePulse.active);
      pressureBandEl.style.color = pressureColor;
      pressureBandEl.textContent = hud.venting ? 'VENTING' : hud.pressureBand;

      pressureValueEl.classList.toggle('pressure-dial-pulsing', pressurePulse.active);
      pressureValueEl.style.color = pressureColor;
      pressureValueEl.textContent = `${hud.pressure}%`;

      pressureRedlineZoneEl.classList.toggle('pressure-bar-pulsing', pressurePulse.active);
      pressureFillEl.style.transform = `scaleX(${Math.max(0.005, hud.pressure / 100)})`;
      pressureFillEl.style.backgroundColor = pressureColor;
      pressureFillGlowEl.hidden = !pressurePulse.active;

      renderMuteIcon(muted);

      if (hud.activePrompt) {
        promptBoxEl.hidden = false;
        promptBoxEl.textContent = hud.activePrompt;
      } else {
        promptBoxEl.hidden = true;
      }
    }

    return { element: root, update };
  }

  CC.createGameHud = createGameHud;
})();
