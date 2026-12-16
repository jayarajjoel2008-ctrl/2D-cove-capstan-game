(() => {
  const CC = (window.CoveCapstan = window.CoveCapstan || {});

  function createStatusModal(props) {
    const {
      phase,
      levelIndex,
      isCustomLevel,
      isDailyChallenge,
      customLevelName,
      snapshot,
      onResume,
      onRestart,
      onNextLevel,
      onOpenShop,
      onReturnEditor,
      onReturnTitle,
    } = props;

    const hasNextLevel = !isCustomLevel && !isDailyChallenge && levelIndex < CC.LEVELS.length - 1;
    const levelName =
      snapshot?.levelName ??
      (isCustomLevel ? customLevelName || 'Custom Cove' : CC.LEVELS[levelIndex]?.name ?? 'Sheltered Cove');

    const heading =
      phase === 'paused'
        ? 'Haul Paused'
        : phase === 'victory'
          ? isDailyChallenge
            ? 'Daily Tide Cleared'
            : isCustomLevel
              ? 'Custom Cove Cleared'
              : hasNextLevel
                ? 'Barge Moored'
                : 'Cove Mastered'
          : snapshot?.defeatReason === 'tide_blocked'
            ? 'Moon-Tide Blocked Route'
            : 'Pressure Redline Blowout';

    const subtitle =
      phase === 'paused'
        ? isDailyChallenge
          ? `Daily Tide · ${levelName}`
          : isCustomLevel
            ? `Custom · ${levelName}`
            : `Level ${levelIndex + 1} · ${levelName}`
        : phase === 'victory'
          ? isDailyChallenge
            ? 'You conquered today’s randomized currents and secured a permanent salvage boost.'
            : isCustomLevel
              ? 'Your custom tidepool capstan rig hauled the barge safely to the mooring post.'
              : hasNextLevel
                ? 'Anchor chains held steady. Moon-Tide Basin is now unlocked.'
                : 'All sheltered cove barges moored safely against the moon-tide.'
          : snapshot?.defeatReason === 'tide_blocked'
            ? 'Receding moon-tide eddies sealed the channel before docking.'
            : 'The central pressure gauge exceeded redline and blew a manifold seal.';

    const backdrop = document.createElement('div');
    backdrop.className = 'status-modal-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'status-modal-title');

    const card = document.createElement('div');
    card.className = 'status-modal-card';
    card.style.border =
      phase === 'defeat'
        ? '1px solid rgba(228, 82, 69, 0.55)'
        : phase === 'victory'
          ? '1px solid rgba(67, 201, 139, 0.55)'
          : '1px solid rgba(217, 155, 43, 0.45)';

    const header = document.createElement('div');
    header.className = 'status-modal-header';

    const titleEl = document.createElement('h2');
    titleEl.id = 'status-modal-title';
    titleEl.className = 'status-modal-title font-display';
    titleEl.textContent = heading;

    const subEl = document.createElement('p');
    subEl.className = 'status-modal-subtitle';
    subEl.textContent = subtitle;

    header.append(titleEl, subEl);
    card.appendChild(header);

    if (snapshot && phase !== 'paused') {
      const metrics = document.createElement('div');
      metrics.className = 'status-metrics-grid';

      const items = [
        {
          label: phase === 'victory' ? 'Clear Time' : 'Haul',
          value: phase === 'victory' ? `${snapshot.clearTime.toFixed(1)}s` : `${snapshot.haulProgress}%`,
          color: '#F6F1E7',
        },
        {
          label: 'Peak Gauge',
          value: `${snapshot.peakPressure}%`,
          color: snapshot.peakPressure >= 85 ? '#E45245' : '#E8B13E',
        },
        {
          label: phase === 'victory' && snapshot.bestTime !== null ? 'Best Time' : 'Chains',
          value:
            phase === 'victory' && snapshot.bestTime !== null
              ? `${snapshot.bestTime.toFixed(1)}s`
              : `${snapshot.chainsWrapped}`,
          color: '#43C98B',
        },
      ];

      for (const item of items) {
        const box = document.createElement('div');
        box.className = 'status-metric-box';

        const lbl = document.createElement('div');
        lbl.className = 'status-metric-label';
        lbl.textContent = item.label;

        const val = document.createElement('div');
        val.className = 'status-metric-value font-mono-tabular';
        val.style.color = item.color;
        val.textContent = item.value;

        box.append(lbl, val);
        metrics.appendChild(box);
      }

      card.appendChild(metrics);

      if (snapshot.stats) {
        const st = snapshot.stats;
        const breakdown = document.createElement('div');
        breakdown.className = 'status-breakdown-panel';
        breakdown.dataset.testid = 'postgame-breakdown';

        // 1. Peak Pressure Duration + Zone Distribution Bar
        const pressureRow = document.createElement('div');
        pressureRow.className = 'status-stat-block';

        const pressureTop = document.createElement('div');
        pressureTop.className = 'status-stat-top';

        const pressureLbl = document.createElement('span');
        pressureLbl.className = 'status-stat-label';
        pressureLbl.textContent = 'Peak Pressure Duration';

        const pressureRight = document.createElement('span');
        pressureRight.className = 'status-stat-val-group font-mono-tabular';

        const peakDurVal = document.createElement('span');
        peakDurVal.className = 'status-stat-val';
        peakDurVal.dataset.testid = 'stat-peak-pressure-duration';
        peakDurVal.style.color = st.peakPressureDuration > 0 ? '#E45245' : '#43C98B';
        peakDurVal.textContent = `${st.peakPressureDuration.toFixed(1)}s`;

        const pressureSub = document.createElement('span');
        pressureSub.className = 'status-stat-sub';
        pressureSub.textContent = `Avg ${st.avgPressure}% · Vent ${st.ventDuration.toFixed(1)}s`;

        pressureRight.append(peakDurVal, pressureSub);
        pressureTop.append(pressureLbl, pressureRight);

        const totalZoneTime = Math.max(
          0.001,
          st.safeDuration + st.cautionDuration + st.peakPressureDuration
        );
        const safePct = (st.safeDuration / totalZoneTime) * 100;
        const cautionPct = (st.cautionDuration / totalZoneTime) * 100;
        const redlinePct = (st.peakPressureDuration / totalZoneTime) * 100;

        const zoneBar = document.createElement('div');
        zoneBar.className = 'status-zone-bar';
        zoneBar.setAttribute(
          'aria-label',
          `Pressure zones: Safe ${st.safeDuration.toFixed(1)}s, Caution ${st.cautionDuration.toFixed(1)}s, Redline ${st.peakPressureDuration.toFixed(1)}s`
        );

        const safeSeg = document.createElement('div');
        safeSeg.className = 'status-zone-seg status-zone-safe';
        safeSeg.style.width = `${safePct.toFixed(1)}%`;

        const cautionSeg = document.createElement('div');
        cautionSeg.className = 'status-zone-seg status-zone-caution';
        cautionSeg.style.width = `${cautionPct.toFixed(1)}%`;

        const redlineSeg = document.createElement('div');
        redlineSeg.className = 'status-zone-seg status-zone-redline';
        redlineSeg.style.width = `${redlinePct.toFixed(1)}%`;

        zoneBar.append(safeSeg, cautionSeg, redlineSeg);
        pressureRow.append(pressureTop, zoneBar);

        // 2. Chain Tension Efficiency
        const effRow = document.createElement('div');
        effRow.className = 'status-stat-block';

        const effTop = document.createElement('div');
        effTop.className = 'status-stat-top';

        const effLbl = document.createElement('span');
        effLbl.className = 'status-stat-label';
        effLbl.textContent = 'Chain Tension Efficiency';

        const effRight = document.createElement('span');
        effRight.className = 'status-stat-val-group font-mono-tabular';

        const effColor =
          st.chainTensionEfficiency >= 80
            ? '#43C98B'
            : st.chainTensionEfficiency >= 55
              ? '#E8B13E'
              : '#E45245';

        const effVal = document.createElement('span');
        effVal.className = 'status-stat-val';
        effVal.dataset.testid = 'stat-chain-efficiency';
        effVal.style.color = effColor;
        effVal.textContent = `${st.chainTensionEfficiency}%`;

        const effSub = document.createElement('span');
        effSub.className = 'status-stat-sub';
        effSub.textContent = `+${st.totalHaulGained.toFixed(0)}% haul · -${st.totalDriftLost.toFixed(0)}% slip`;

        effRight.append(effVal, effSub);
        effTop.append(effLbl, effRight);

        const effTrack = document.createElement('div');
        effTrack.className = 'status-eff-track';
        const effFill = document.createElement('div');
        effFill.className = 'status-eff-fill';
        effFill.style.width = `${st.chainTensionEfficiency}%`;
        effFill.style.backgroundColor = effColor;
        effTrack.appendChild(effFill);

        effRow.append(effTop, effTrack);

        // 3. Compact Operational Telemetry Grid
        const miniGrid = document.createElement('div');
        miniGrid.className = 'status-breakdown-mini-grid';

        const miniItems = [
          { label: 'Chains Locked', value: `${snapshot.chainsWrapped}` },
          { label: 'Load Transfers', value: `${st.loadTransfers}` },
          { label: 'Active Crank', value: `${st.ratchetDuration.toFixed(1)}s` },
        ];

        for (const item of miniItems) {
          const cell = document.createElement('div');
          cell.className = 'status-mini-cell';

          const lbl = document.createElement('span');
          lbl.className = 'status-mini-label';
          lbl.textContent = item.label;

          const val = document.createElement('span');
          val.className = 'status-mini-val font-mono-tabular';
          val.textContent = item.value;

          cell.append(lbl, val);
          miniGrid.appendChild(cell);
        }

        breakdown.append(pressureRow, effRow, miniGrid);

        if (typeof snapshot.salvageEarned === 'number') {
          const rewardRow = document.createElement('div');
          rewardRow.className = 'status-salvage-reward font-mono-tabular';
          rewardRow.dataset.testid = 'status-salvage-earned';
          const totalMult =
            typeof snapshot.salvageMultiplier === 'number' ? snapshot.salvageMultiplier : 1;
          const permMult =
            typeof snapshot.permanentSalvageMultiplier === 'number'
              ? snapshot.permanentSalvageMultiplier
              : totalMult;
          const streakMult =
            typeof snapshot.streakMultiplier === 'number' ? snapshot.streakMultiplier : 1;
          let multSuffix = '';
          if (totalMult > 1) {
            multSuffix =
              streakMult > 1
                ? ` (${totalMult.toFixed(2)}× · ${permMult.toFixed(2)}× Perm · ${streakMult.toFixed(2)}× Streak)`
                : ` (${totalMult.toFixed(2)}×)`;
          }
          rewardRow.textContent = `+${snapshot.salvageEarned} Salvage Scrap Earned${multSuffix}`;
          breakdown.appendChild(rewardRow);
        }

        if (snapshot.multiplierIncreased) {
          const permMult =
            typeof snapshot.permanentSalvageMultiplier === 'number'
              ? snapshot.permanentSalvageMultiplier
              : snapshot.salvageMultiplier;
          if (typeof permMult === 'number') {
            const multUp = document.createElement('div');
            multUp.className = 'status-multiplier-unlock font-mono-tabular';
            multUp.dataset.testid = 'status-multiplier-unlock';
            multUp.textContent = `Permanent Salvage Multiplier Increased to ${permMult.toFixed(2)}×!`;
            breakdown.appendChild(multUp);
          }
        }

        if (snapshot.streakIncreased && typeof snapshot.dailyStreak === 'number') {
          const streakMult =
            typeof snapshot.streakMultiplier === 'number' ? snapshot.streakMultiplier : 1;
          const streakCallout = document.createElement('div');
          streakCallout.className = 'status-streak-unlock font-mono-tabular';
          streakCallout.dataset.testid = 'status-streak-unlock';
          streakCallout.textContent =
            snapshot.dailyStreak >= 2
              ? `${snapshot.dailyStreak}-Day Daily Streak! ${streakMult.toFixed(2)}× Streak Salvage Bonus Active!`
              : 'Daily Streak Started (1 Day) — Clear tomorrow for 1.10× Streak Bonus!';
          breakdown.appendChild(streakCallout);
        }

        if (Array.isArray(snapshot.newLogbookEntries) && snapshot.newLogbookEntries.length > 0) {
          const unlocksWrap = document.createElement('div');
          unlocksWrap.className = 'status-logbook-unlocks';
          unlocksWrap.dataset.testid = 'status-logbook-unlocks';

          const unlocksHeader = document.createElement('div');
          unlocksHeader.className = 'status-logbook-heading font-mono-tabular';
          unlocksHeader.textContent =
            snapshot.newLogbookEntries.length === 1
              ? 'Marine Logbook Milestone Logged'
              : `${snapshot.newLogbookEntries.length} Marine Logbook Milestones Logged`;
          unlocksWrap.appendChild(unlocksHeader);

          for (const entry of snapshot.newLogbookEntries) {
            const pill = document.createElement('div');
            pill.className = 'status-logbook-pill';
            pill.textContent = `${entry.title} (+${entry.rewardScrap} Scrap)`;
            unlocksWrap.appendChild(pill);
          }
          breakdown.appendChild(unlocksWrap);
        }

        card.appendChild(breakdown);
      }
    }

    const actions = document.createElement('div');
    actions.className = 'status-actions';

    if (phase === 'paused') {
      const resumeBtn = document.createElement('button');
      resumeBtn.type = 'button';
      resumeBtn.className = 'status-primary-btn status-primary-amber';
      resumeBtn.textContent = 'Resume Haul';
      resumeBtn.addEventListener('click', onResume);
      actions.appendChild(resumeBtn);
    }

    if (phase === 'victory' && hasNextLevel) {
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.dataset.start = 'true';
      nextBtn.className = 'status-primary-btn status-primary-emerald';
      nextBtn.textContent = 'Next Level · Moon-Tide Basin';
      nextBtn.addEventListener('click', onNextLevel);
      actions.appendChild(nextBtn);
    }

    if (phase === 'defeat' || (phase === 'victory' && !hasNextLevel)) {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.dataset.start = 'true';
      retryBtn.className = 'status-primary-btn status-primary-amber';
      retryBtn.textContent = phase === 'victory' ? 'Play Again' : 'Try Again';
      retryBtn.addEventListener('click', onRestart);
      actions.appendChild(retryBtn);
    }

    const secondaryGrid = document.createElement('div');
    secondaryGrid.className = 'status-secondary-grid';

    if (phase === 'paused' || (phase === 'victory' && hasNextLevel)) {
      const restartBtn = document.createElement('button');
      restartBtn.type = 'button';
      restartBtn.className = 'status-secondary-btn';
      restartBtn.textContent = 'Restart Level';
      restartBtn.addEventListener('click', onRestart);
      secondaryGrid.appendChild(restartBtn);
    }

    if (isCustomLevel && onReturnEditor) {
      const editorBtn = document.createElement('button');
      editorBtn.type = 'button';
      editorBtn.className = `status-secondary-btn status-secondary-gold${
        phase === 'paused' ? ' status-col-span-2' : ''
      }`;
      editorBtn.textContent = 'Back to Editor';
      editorBtn.addEventListener('click', onReturnEditor);
      secondaryGrid.appendChild(editorBtn);
    }

    if (phase !== 'paused' && onOpenShop) {
      const shopBtn = document.createElement('button');
      shopBtn.type = 'button';
      shopBtn.dataset.testid = 'status-open-shop-btn';
      shopBtn.className = 'status-secondary-btn status-secondary-gold';
      shopBtn.textContent = 'Salvage Shop';
      shopBtn.addEventListener('click', onOpenShop);
      secondaryGrid.appendChild(shopBtn);
    }

    const titleBtn = document.createElement('button');
    titleBtn.type = 'button';
    titleBtn.className = `status-secondary-btn status-secondary-title${
      !isCustomLevel && !onOpenShop && (phase === 'defeat' || (phase === 'victory' && !hasNextLevel))
        ? ' status-col-span-2'
        : ''
    }`;
    titleBtn.textContent = 'Title Screen';
    titleBtn.addEventListener('click', onReturnTitle);
    secondaryGrid.appendChild(titleBtn);

    actions.appendChild(secondaryGrid);
    card.appendChild(actions);
    backdrop.appendChild(card);

    return backdrop;
  }

  CC.createStatusModal = createStatusModal;
})();
