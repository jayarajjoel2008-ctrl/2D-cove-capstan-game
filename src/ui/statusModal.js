(() => {
  const CC = (window.CoveCapstan = window.CoveCapstan || {});

  function createStatusModal(props) {
    const {
      phase,
      levelIndex,
      isCustomLevel,
      customLevelName,
      snapshot,
      onResume,
      onRestart,
      onNextLevel,
      onReturnEditor,
      onReturnTitle,
    } = props;

    const hasNextLevel = !isCustomLevel && levelIndex < CC.LEVELS.length - 1;
    const levelName =
      snapshot?.levelName ??
      (isCustomLevel ? customLevelName || 'Custom Cove' : CC.LEVELS[levelIndex]?.name ?? 'Sheltered Cove');

    const heading =
      phase === 'paused'
        ? 'Haul Paused'
        : phase === 'victory'
          ? isCustomLevel
            ? 'Custom Cove Cleared'
            : hasNextLevel
              ? 'Barge Moored'
              : 'Cove Mastered'
          : snapshot?.defeatReason === 'tide_blocked'
            ? 'Moon-Tide Blocked Route'
            : 'Pressure Redline Blowout';

    const subtitle =
      phase === 'paused'
        ? isCustomLevel
          ? `Custom · ${levelName}`
          : `Level ${levelIndex + 1} · ${levelName}`
        : phase === 'victory'
          ? isCustomLevel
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

    const titleBtn = document.createElement('button');
    titleBtn.type = 'button';
    titleBtn.className = `status-secondary-btn status-secondary-title${
      !isCustomLevel && (phase === 'defeat' || (phase === 'victory' && !hasNextLevel))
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
