(() => {
  const CC = (window.CoveCapstan = window.CoveCapstan || {});

  function formatBest(seconds) {
    if (seconds === undefined || seconds === null) return 'Not cleared';
    return `Best ${seconds.toFixed(1)}s`;
  }

  function createTitleOverlay(props) {
    const {
      selectedLevel,
      highestUnlockedLevel,
      bestTimes,
      savedCustomName,
      dailyChallengeName,
      dailyClearedToday,
      permanentSalvageMultiplier,
      dailyStreak,
      dailyStreakMultiplier,
      totalSalvageMultiplier,
      selectedSkin,
      salvageScrap,
      logbookUnlockedCount,
      logbookTotalCount,
      onSelectLevel,
      onStart,
      onOpenEditor,
      onOpenSkins,
      onOpenShop,
      onOpenLogbook,
      onOpenDailyBriefing,
    } = props;

    const isMoonPreview = selectedLevel === 1 || selectedLevel === 3;

    const root = document.createElement('div');
    root.className = 'title-overlay';

    const topWrap = document.createElement('div');
    topWrap.className = 'title-top-wrap';

    const card = document.createElement('div');
    card.className = 'title-card';
    card.style.backgroundColor = isMoonPreview
      ? 'rgba(11, 24, 34, 0.72)'
      : 'rgba(13, 33, 44, 0.76)';

    // Bespoke inline SVG Title Emblem & Lockup
    const emblemWrap = document.createElement('div');
    emblemWrap.className = 'title-emblem-wrap';
    emblemWrap.innerHTML = `
      <svg viewBox="0 0 460 112" class="title-emblem" role="img" aria-label="Cove Capstan">
        <g transform="translate(230, 22)">
          <line x1="-125" y1="0" x2="-36" y2="0" stroke="#D99B2B" stroke-width="1.6" opacity="0.7" />
          <line x1="36" y1="0" x2="125" y2="0" stroke="#D99B2B" stroke-width="1.6" opacity="0.7" />
          <circle cx="0" cy="0" r="15" fill="#132A36" stroke="#F2C14E" stroke-width="2.2" />
          <circle cx="0" cy="0" r="6" fill="#D99B2B" />
          <line x1="-22" y1="0" x2="-13" y2="0" stroke="#F2C14E" stroke-width="3" stroke-linecap="round" />
          <line x1="13" y1="0" x2="22" y2="0" stroke="#F2C14E" stroke-width="3" stroke-linecap="round" />
          <line x1="0" y1="-19" x2="0" y2="-13" stroke="#F2C14E" stroke-width="2.6" stroke-linecap="round" />
          <line x1="0" y1="13" x2="0" y2="19" stroke="#F2C14E" stroke-width="2.6" stroke-linecap="round" />
        </g>
        <text
          x="230"
          y="80"
          text-anchor="middle"
          fill="#F6F1E7"
          stroke="#0B1E28"
          stroke-width="5"
          class="title-wordmark"
        >Cove Capstan</text>
        <path
          d="M 118 98 Q 146 91, 174 98 T 230 98 T 286 98 T 342 98"
          fill="none"
          stroke="#57B8C9"
          stroke-width="2.2"
          stroke-linecap="round"
          opacity="0.85"
        />
      </svg>
    `;
    card.appendChild(emblemWrap.firstElementChild);

    // Stage Selector
    const stageRow = document.createElement('div');
    stageRow.className = 'title-stage-row';

    for (const lvl of CC.LEVELS) {
      const locked = lvl.index > highestUnlockedLevel;
      const active = selectedLevel === lvl.index;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = locked;
      btn.className = 'stage-btn';
      btn.setAttribute(
        'aria-label',
        locked
          ? `Level ${lvl.index + 1}: ${lvl.name} (Locked)`
          : `Select Level ${lvl.index + 1}: ${lvl.name}`
      );
      btn.style.backgroundColor = active ? 'rgba(217, 155, 43, 0.24)' : 'rgba(17, 42, 54, 0.78)';
      btn.style.border = active ? '1px solid #F2C14E' : '1px solid rgba(155, 194, 206, 0.28)';

      const titleDiv = document.createElement('div');
      titleDiv.className = 'stage-btn-title';
      titleDiv.textContent = `Level ${lvl.index + 1} · ${lvl.name}`;

      const subDiv = document.createElement('div');
      subDiv.className = 'stage-btn-sub font-mono-tabular';
      subDiv.textContent = locked ? 'Locked · Clear Level 1' : formatBest(bestTimes[lvl.index]);

      btn.append(titleDiv, subDiv);
      btn.addEventListener('click', () => onSelectLevel(lvl.index));
      stageRow.appendChild(btn);
    }

    if (savedCustomName) {
      const active = selectedLevel === 2;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'stage-btn';
      btn.setAttribute('aria-label', `Select Custom Level: ${savedCustomName}`);
      btn.style.backgroundColor = active ? 'rgba(217, 155, 43, 0.24)' : 'rgba(17, 42, 54, 0.78)';
      btn.style.border = active ? '1px solid #F2C14E' : '1px solid rgba(126, 230, 248, 0.35)';

      const titleDiv = document.createElement('div');
      titleDiv.className = 'stage-btn-title';
      titleDiv.textContent = `Custom · ${savedCustomName}`;

      const subDiv = document.createElement('div');
      subDiv.className = 'stage-btn-sub stage-btn-sub-custom font-mono-tabular';
      subDiv.textContent = formatBest(bestTimes[2]);

      btn.append(titleDiv, subDiv);
      btn.addEventListener('click', () => onSelectLevel(2));
      stageRow.appendChild(btn);
    }

    if (dailyChallengeName) {
      const active = selectedLevel === 3;
      const permMult =
        typeof permanentSalvageMultiplier === 'number' ? permanentSalvageMultiplier : 1;
      const streakDays = typeof dailyStreak === 'number' ? dailyStreak : 0;
      const streakMult =
        typeof dailyStreakMultiplier === 'number' ? dailyStreakMultiplier : 1;
      const totalMult =
        typeof totalSalvageMultiplier === 'number'
          ? totalSalvageMultiplier
          : Number((permMult * streakMult).toFixed(2));
      const totalMultStr = totalMult.toFixed(2);
      const streakMultStr = streakMult.toFixed(2);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.testid = 'daily-challenge-btn';
      btn.dataset.streak = String(streakDays);
      btn.className = 'stage-btn stage-btn-daily';
      btn.setAttribute('aria-label', `Select Daily Tide Challenge: ${dailyChallengeName}`);
      btn.style.backgroundColor = active
        ? 'rgba(67, 201, 139, 0.22)'
        : 'rgba(14, 38, 48, 0.85)';
      btn.style.border = active
        ? '1px solid #49E39E'
        : '1px solid rgba(73, 227, 158, 0.38)';

      const titleDiv = document.createElement('div');
      titleDiv.className = 'stage-btn-title stage-btn-title-daily';
      titleDiv.textContent = `Daily Tide · ${dailyChallengeName}`;

      const subDiv = document.createElement('div');
      subDiv.className = 'stage-btn-sub stage-btn-sub-daily font-mono-tabular';
      subDiv.dataset.testid = 'daily-challenge-sub';
      if (streakDays >= 2) {
        subDiv.textContent = `${streakDays}d Streak (${streakMultStr}×) · ${totalMultStr}× Salvage`;
      } else if (streakDays === 1) {
        subDiv.textContent = `${
          dailyClearedToday ? 'Cleared Today' : 'Keep Streak'
        } · 1d Streak · ${totalMultStr}× Salvage`;
      } else {
        subDiv.textContent = `${
          dailyClearedToday ? 'Cleared Today' : 'Random Currents'
        } · ${totalMultStr}× Salvage`;
      }

      btn.append(titleDiv, subDiv);
      btn.addEventListener('click', () => onSelectLevel(3));
      stageRow.appendChild(btn);
    }

    card.appendChild(stageRow);

    // Primary Start CTA + Secondary Level Editor Action
    const ctaRow = document.createElement('div');
    ctaRow.className = 'title-cta-row';

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.dataset.start = 'true';
    startBtn.className = 'btn-start-game';
    startBtn.textContent = 'Start Game';
    startBtn.addEventListener('click', onStart);

    const editorBtn = document.createElement('button');
    editorBtn.type = 'button';
    editorBtn.className = 'btn-open-editor';
    editorBtn.textContent = 'Level Editor';
    editorBtn.addEventListener('click', onOpenEditor);

    const activeSkin = typeof CC.getCapstanSkin === 'function' ? CC.getCapstanSkin(selectedSkin) : null;
    const skinsBtn = document.createElement('button');
    skinsBtn.type = 'button';
    skinsBtn.dataset.testid = 'open-skins-btn';
    skinsBtn.className = 'btn-open-skins';
    const skinDot = document.createElement('span');
    skinDot.className = 'skin-btn-dot';
    skinDot.style.backgroundColor = activeSkin ? activeSkin.palette.accent : '#F2C14E';
    const skinTxt = document.createElement('span');
    skinTxt.textContent = activeSkin ? `Sprocket: ${activeSkin.name.split(' ')[1]}` : 'Sprocket Skins';
    skinsBtn.append(skinDot, skinTxt);
    skinsBtn.addEventListener('click', onOpenSkins);

    const shopBtn = document.createElement('button');
    shopBtn.type = 'button';
    shopBtn.dataset.testid = 'open-shop-btn';
    shopBtn.className = 'btn-open-shop';
    const shopLabel = document.createElement('span');
    shopLabel.textContent = 'Salvage Shop';
    const shopBadge = document.createElement('span');
    shopBadge.className = 'shop-cta-badge font-mono-tabular';
    shopBadge.textContent = `${typeof salvageScrap === 'number' ? salvageScrap : 0}`;
    shopBtn.append(shopLabel, shopBadge);
    shopBtn.addEventListener('click', onOpenShop);

    const logbookBtn = document.createElement('button');
    logbookBtn.type = 'button';
    logbookBtn.dataset.testid = 'open-logbook-btn';
    logbookBtn.className = 'btn-open-logbook';
    const logLabel = document.createElement('span');
    logLabel.textContent = 'Logbook';
    const logBadge = document.createElement('span');
    logBadge.className = 'logbook-cta-badge font-mono-tabular';
    logBadge.textContent = `${logbookUnlockedCount ?? 0}/${logbookTotalCount ?? 6}`;
    logbookBtn.append(logLabel, logBadge);
    logbookBtn.addEventListener('click', onOpenLogbook);

    ctaRow.append(startBtn, editorBtn, skinsBtn, shopBtn, logbookBtn);
    if (dailyChallengeName && typeof onOpenDailyBriefing === 'function') {
      const briefingBtn = document.createElement('button');
      briefingBtn.type = 'button';
      briefingBtn.dataset.testid = 'open-daily-briefing-btn';
      briefingBtn.className = 'btn-open-briefing';
      const brLabel = document.createElement('span');
      brLabel.textContent = 'Tide Briefing';
      const brTag = document.createElement('span');
      brTag.className = 'briefing-cta-badge font-mono-tabular';
      brTag.textContent = '12h';
      briefingBtn.append(brLabel, brTag);
      briefingBtn.addEventListener('click', onOpenDailyBriefing);
      ctaRow.appendChild(briefingBtn);
    }
    card.appendChild(ctaRow);

    topWrap.appendChild(card);

    // Bottom safe-margin control hint
    const hintWrap = document.createElement('div');
    hintWrap.className = 'title-hint-wrap';
    const hintText = document.createElement('p');
    hintText.className = 'title-hint-text hud-text-shadow';
    hintText.textContent =
      'A / D Move · Space Jump · E or Click Ratchet · S Vent Pressure · Esc Pause';
    hintWrap.appendChild(hintText);

    root.append(topWrap, hintWrap);
    return root;
  }

  CC.createTitleOverlay = createTitleOverlay;
})();
