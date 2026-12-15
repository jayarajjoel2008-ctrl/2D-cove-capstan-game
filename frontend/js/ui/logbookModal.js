(() => {
  const CC = (window.CoveCapstan = window.CoveCapstan || {});

  function getCategoryIconSvg(category, accent, unlocked) {
    const strokeCol = unlocked ? accent : '#7A99A6';
    if (category === 'CARGO') {
      return `
        <svg viewBox="0 0 36 36" class="logbook-badge-svg" aria-hidden="true">
          <rect x="7" y="11" width="22" height="16" rx="2.5" fill="#183240" stroke="${strokeCol}" stroke-width="2" />
          <line x1="7" y1="16" x2="29" y2="16" stroke="${strokeCol}" stroke-width="1.8" />
          <line x1="18" y1="11" x2="18" y2="27" stroke="${strokeCol}" stroke-width="1.8" />
          <path d="M13 11V8h10v3" fill="none" stroke="${strokeCol}" stroke-width="2" stroke-linecap="round" />
        </svg>
      `;
    }
    if (category === 'REDLINE') {
      return `
        <svg viewBox="0 0 36 36" class="logbook-badge-svg" aria-hidden="true">
          <circle cx="18" cy="19" r="10.5" fill="#183240" stroke="${strokeCol}" stroke-width="2" />
          <path d="M23.5 13.5A7.5 7.5 0 0 1 25.5 19" fill="none" stroke="#E45245" stroke-width="2.6" stroke-linecap="round" />
          <line x1="18" y1="19" x2="23" y2="14" stroke="#F6F1E7" stroke-width="2" stroke-linecap="round" />
          <circle cx="18" cy="19" r="2" fill="${strokeCol}" />
        </svg>
      `;
    }
    return `
      <svg viewBox="0 0 36 36" class="logbook-badge-svg" aria-hidden="true">
        <circle cx="18" cy="18" r="9.5" fill="#183240" stroke="${strokeCol}" stroke-width="2" />
        <line x1="6" y1="18" x2="30" y2="18" stroke="${strokeCol}" stroke-width="2.4" stroke-linecap="round" />
        <line x1="18" y1="6" x2="18" y2="30" stroke="${strokeCol}" stroke-width="2.4" stroke-linecap="round" />
        <circle cx="18" cy="18" r="3.5" fill="${strokeCol}" />
      </svg>
    `;
  }

  function createLogbookModal({ logbookStats, unlockedAchievements, onClose }) {
    const stats = CC.normalizeLogbookStats(logbookStats);
    const unlockedSet = new Set(CC.normalizeUnlockedAchievements(unlockedAchievements));
    const totalCount = CC.LOGBOOK_ACHIEVEMENTS.length;
    const unlockedCount = unlockedSet.size;

    const backdrop = document.createElement('div');
    backdrop.className = 'logbook-modal-backdrop';
    backdrop.dataset.testid = 'marine-logbook-modal';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'logbook-modal-title');
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) onClose();
    });

    const card = document.createElement('div');
    card.className = 'logbook-modal-card';

    const header = document.createElement('div');
    header.className = 'logbook-modal-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'logbook-title-wrap';

    const titleEl = document.createElement('h2');
    titleEl.id = 'logbook-modal-title';
    titleEl.className = 'logbook-modal-title font-display';
    titleEl.textContent = "Captain's Marine Logbook";

    const subEl = document.createElement('p');
    subEl.className = 'logbook-modal-subtitle';
    subEl.textContent = 'Lifetime maritime records and milestone awards across all cove hauls.';

    titleWrap.append(titleEl, subEl);

    const headerRight = document.createElement('div');
    headerRight.className = 'logbook-header-actions';

    const countBadge = document.createElement('div');
    countBadge.className = 'logbook-count-badge font-mono-tabular';
    countBadge.dataset.testid = 'logbook-summary-count';
    countBadge.textContent = `${unlockedCount}/${totalCount} Logged`;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.dataset.testid = 'close-logbook-btn';
    closeBtn.setAttribute('aria-label', 'Close marine logbook');
    closeBtn.className = 'logbook-close-btn';
    closeBtn.textContent = 'Done';
    closeBtn.addEventListener('click', onClose);

    headerRight.append(countBadge, closeBtn);
    header.append(titleWrap, headerRight);

    // Lifetime Telemetry Summary Strip
    const telemetryGrid = document.createElement('div');
    telemetryGrid.className = 'logbook-telemetry-grid';

    const telemetryItems = [
      {
        label: 'Total Cargo Hauled',
        value: `${stats.totalCargoHauled} t`,
        color: '#E8B13E',
        testId: 'logbook-stat-cargo',
      },
      {
        label: 'Redline Saves',
        value: `${stats.redlineSaves}`,
        color: '#E45245',
        testId: 'logbook-stat-saves',
      },
      {
        label: 'Capstan Spins',
        value: `${stats.capstanSpins}`,
        color: '#6BD1DE',
        testId: 'logbook-stat-spins',
      },
      {
        label: 'Barges Moored',
        value: `${stats.bargesMoored}`,
        color: '#43C98B',
        testId: 'logbook-stat-moored',
      },
    ];

    for (const item of telemetryItems) {
      const box = document.createElement('div');
      box.className = 'logbook-stat-box';

      const lbl = document.createElement('div');
      lbl.className = 'logbook-stat-label';
      lbl.textContent = item.label;

      const val = document.createElement('div');
      val.className = 'logbook-stat-value font-mono-tabular';
      val.dataset.testid = item.testId;
      val.style.color = item.color;
      val.textContent = item.value;

      box.append(lbl, val);
      telemetryGrid.appendChild(box);
    }

    // Achievement Milestone Grid
    const achGrid = document.createElement('div');
    achGrid.className = 'logbook-ach-grid';

    for (const ach of CC.LOGBOOK_ACHIEVEMENTS) {
      const unlocked = unlockedSet.has(ach.id);
      const currentVal = Math.min(ach.target, stats[ach.metricKey] ?? 0);
      const pct = Math.min(100, Math.round((currentVal / Math.max(1, ach.target)) * 100));

      const row = document.createElement('div');
      row.className = `logbook-ach-card${unlocked ? ' logbook-ach-unlocked' : ''}`;
      row.dataset.testid = `achievement-card-${ach.id}`;
      if (unlocked) {
        row.style.borderColor = ach.accent;
      }

      const iconWrap = document.createElement('div');
      iconWrap.className = 'logbook-ach-icon-wrap';
      iconWrap.innerHTML = getCategoryIconSvg(ach.category, ach.accent, unlocked);

      const body = document.createElement('div');
      body.className = 'logbook-ach-body';

      const topLine = document.createElement('div');
      topLine.className = 'logbook-ach-top';

      const titleGroup = document.createElement('div');
      titleGroup.className = 'logbook-ach-title-group';

      const catTag = document.createElement('span');
      catTag.className = 'logbook-ach-cat font-mono-tabular';
      catTag.style.color = ach.accent;
      catTag.textContent = ach.category;

      const achTitle = document.createElement('span');
      achTitle.className = 'logbook-ach-title';
      achTitle.textContent = ach.title;

      titleGroup.append(catTag, achTitle);

      const statusPill = document.createElement('span');
      statusPill.className = `logbook-ach-status font-mono-tabular${
        unlocked ? ' logbook-status-logged' : ' logbook-status-pending'
      }`;
      statusPill.dataset.testid = `achievement-status-${ach.id}`;
      statusPill.textContent = unlocked ? 'LOGGED' : `+${ach.rewardScrap} SCRAP`;

      topLine.append(titleGroup, statusPill);

      const desc = document.createElement('p');
      desc.className = 'logbook-ach-desc';
      desc.textContent = ach.description;

      const progRow = document.createElement('div');
      progRow.className = 'logbook-ach-prog-row';

      const track = document.createElement('div');
      track.className = 'logbook-ach-track';
      const fill = document.createElement('div');
      fill.className = 'logbook-ach-fill';
      fill.style.width = `${pct}%`;
      fill.style.backgroundColor = unlocked ? '#43C98B' : ach.accent;
      track.appendChild(fill);

      const progText = document.createElement('span');
      progText.className = 'logbook-ach-prog-text font-mono-tabular';
      progText.textContent = `${currentVal}${ach.unit} / ${ach.target}${ach.unit}`;

      progRow.append(track, progText);

      body.append(topLine, desc, progRow);
      row.append(iconWrap, body);
      achGrid.appendChild(row);
    }

    card.append(header, telemetryGrid, achGrid);
    backdrop.appendChild(card);
    return backdrop;
  }

  CC.createLogbookModal = createLogbookModal;
})();
