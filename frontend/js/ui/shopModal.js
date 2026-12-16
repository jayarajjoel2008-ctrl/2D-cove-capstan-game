(() => {
  const CC = (window.CoveCapstan = window.CoveCapstan || {});

  function getUpgradeIconSvg(id, accent) {
    if (id === 'ventSpeed') {
      return `
        <svg viewBox="0 0 48 48" class="shop-icon-svg" aria-hidden="true">
          <rect x="15" y="28" width="18" height="10" rx="2" fill="#2B353C" stroke="#12181C" stroke-width="2" />
          <path d="M19 28V20h10v8" fill="#B8832A" stroke="#1C140A" stroke-width="2" />
          <rect x="14" y="16" width="20" height="5" rx="2" fill="${accent}" stroke="#1C140A" stroke-width="1.6" />
          <path d="M24 14V6M17 13l-3-5M31 13l3-5" fill="none" stroke="#E4F7FB" stroke-width="2.4" stroke-linecap="round" />
        </svg>
      `;
    }
    if (id === 'ratchetTorque') {
      return `
        <svg viewBox="0 0 48 48" class="shop-icon-svg" aria-hidden="true">
          <circle cx="24" cy="24" r="13" fill="#584435" stroke="#181E22" stroke-width="2" />
          <circle cx="24" cy="24" r="8" fill="${accent}" stroke="#1A140B" stroke-width="2" />
          <path d="M24 7v5M24 36v5M7 24h5M36 24h5M12 12l3.5 3.5M32.5 32.5L36 36M36 12l-3.5 3.5M15.5 32.5L12 36" stroke="${accent}" stroke-width="3" stroke-linecap="round" />
          <circle cx="24" cy="24" r="3" fill="#181E22" />
        </svg>
      `;
    }
    return `
      <svg viewBox="0 0 48 48" class="shop-icon-svg" aria-hidden="true">
        <rect x="12" y="13" width="24" height="22" rx="4" fill="#3B4850" stroke="#12181C" stroke-width="2" />
        <line x1="12" y1="19" x2="36" y2="18" stroke="${accent}" stroke-width="3" />
        <line x1="12" y1="25" x2="36" y2="24" stroke="${accent}" stroke-width="3" />
        <line x1="12" y1="31" x2="36" y2="30" stroke="${accent}" stroke-width="3" />
        <path d="M36 24h7M40 20l4 4-4 4" fill="none" stroke="#EEF5F7" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    `;
  }

  function createShopModal({
    salvageScrap,
    upgrades,
    permanentSalvageMultiplier,
    dailyStreak,
    dailyStreakMultiplier,
    totalSalvageMultiplier,
    onBuyUpgrade,
    onClose,
  }) {
    const normalized = CC.normalizeUpgrades(upgrades);
    const permMult =
      typeof permanentSalvageMultiplier === 'number' ? permanentSalvageMultiplier : 1;
    const streakDays = typeof dailyStreak === 'number' ? dailyStreak : 0;
    const streakMult =
      typeof dailyStreakMultiplier === 'number' ? dailyStreakMultiplier : 1;
    const multVal =
      typeof totalSalvageMultiplier === 'number'
        ? totalSalvageMultiplier
        : Number((permMult * streakMult).toFixed(2));

    const backdrop = document.createElement('div');
    backdrop.className = 'shop-modal-backdrop';
    backdrop.dataset.testid = 'salvage-shop-modal';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'shop-modal-title');
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) onClose();
    });

    const card = document.createElement('div');
    card.className = 'shop-modal-card';

    const header = document.createElement('div');
    header.className = 'shop-modal-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'shop-modal-title-wrap';

    const titleEl = document.createElement('h2');
    titleEl.id = 'shop-modal-title';
    titleEl.className = 'shop-modal-title font-display';
    titleEl.textContent = 'Harbor Salvage Shop';

    const subEl = document.createElement('p');
    subEl.className = 'shop-modal-subtitle';
    subEl.textContent = 'Spend Salvage Scrap on permanent boiler, ratchet, and winch upgrades.';

    titleWrap.append(titleEl, subEl);

    const headerActions = document.createElement('div');
    headerActions.className = 'shop-header-actions';

    const multBadge = document.createElement('div');
    multBadge.className = 'shop-mult-badge font-mono-tabular';
    multBadge.dataset.testid = 'shop-multiplier-badge';
    multBadge.textContent = `${multVal.toFixed(2)}× Salvage`;

    headerActions.appendChild(multBadge);

    if (streakDays > 0) {
      const streakBadge = document.createElement('div');
      streakBadge.className = 'shop-streak-badge font-mono-tabular';
      streakBadge.dataset.testid = 'shop-streak-badge';
      streakBadge.textContent = `${streakDays}d Streak · ${streakMult.toFixed(2)}×`;
      headerActions.appendChild(streakBadge);
    }

    const balanceBadge = document.createElement('div');
    balanceBadge.className = 'shop-balance-badge font-mono-tabular';
    balanceBadge.dataset.testid = 'shop-scrap-balance';
    balanceBadge.textContent = `${salvageScrap} Scrap`;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.dataset.testid = 'close-shop-btn';
    closeBtn.setAttribute('aria-label', 'Close salvage shop');
    closeBtn.className = 'shop-close-btn';
    closeBtn.textContent = 'Done';
    closeBtn.addEventListener('click', onClose);

    headerActions.append(balanceBadge, closeBtn);
    header.append(titleWrap, headerActions);

    const grid = document.createElement('div');
    grid.className = 'shop-grid';

    for (const spec of CC.UPGRADE_SPECS) {
      const tier = normalized[spec.id];
      const isMaxed = tier >= CC.MAX_UPGRADE_TIER;
      const cost = CC.getUpgradeCost(tier);
      const canAfford = cost !== null && salvageScrap >= cost;

      const item = document.createElement('div');
      item.className = `shop-card${isMaxed ? ' shop-card-maxed' : ''}`;
      item.dataset.testid = `upgrade-card-${spec.id}`;

      const topRow = document.createElement('div');
      topRow.className = 'shop-card-top';

      const subTag = document.createElement('span');
      subTag.className = 'shop-card-tag font-mono-tabular';
      subTag.style.color = spec.accent;
      subTag.textContent = spec.subtitle.toUpperCase();

      const tierText = document.createElement('span');
      tierText.className = 'shop-card-tier font-mono-tabular';
      tierText.dataset.testid = `upgrade-tier-${spec.id}`;
      tierText.textContent = `Tier ${tier}/${CC.MAX_UPGRADE_TIER}`;

      topRow.append(subTag, tierText);

      const iconBox = document.createElement('div');
      iconBox.className = 'shop-icon-box';
      iconBox.innerHTML = getUpgradeIconSvg(spec.id, spec.accent);

      const nameEl = document.createElement('div');
      nameEl.className = 'shop-card-name';
      nameEl.textContent = spec.name;

      const descEl = document.createElement('p');
      descEl.className = 'shop-card-desc';
      descEl.textContent = spec.description;

      const bonusBox = document.createElement('div');
      bonusBox.className = 'shop-bonus-box';

      const activeBonus = document.createElement('div');
      activeBonus.className = 'shop-active-bonus font-mono-tabular';
      activeBonus.style.color = tier > 0 ? spec.accent : '#9BBCC7';
      activeBonus.textContent = spec.formatBonus(tier);

      const perTier = document.createElement('div');
      perTier.className = 'shop-per-tier font-mono-tabular';
      perTier.textContent = spec.bonusPerTierLabel;

      bonusBox.append(activeBonus, perTier);

      const pipRow = document.createElement('div');
      pipRow.className = 'shop-pip-row';
      for (let i = 0; i < CC.MAX_UPGRADE_TIER; i++) {
        const pip = document.createElement('span');
        pip.className = 'shop-pip';
        pip.style.backgroundColor = i < tier ? spec.accent : 'rgba(155, 194, 206, 0.16)';
        pipRow.appendChild(pip);
      }

      const buyBtn = document.createElement('button');
      buyBtn.type = 'button';
      buyBtn.dataset.testid = `buy-upgrade-${spec.id}`;
      buyBtn.disabled = isMaxed || !canAfford;

      if (isMaxed) {
        buyBtn.className = 'shop-buy-btn shop-buy-maxed';
        buyBtn.textContent = 'Maxed Out';
      } else {
        buyBtn.className = `shop-buy-btn ${canAfford ? 'shop-buy-ready' : 'shop-buy-locked'}`;
        buyBtn.textContent = `Upgrade · ${cost} Scrap`;
        if (canAfford) {
          buyBtn.addEventListener('click', () => onBuyUpgrade(spec.id));
        }
      }

      item.append(topRow, iconBox, nameEl, descEl, bonusBox, pipRow, buyBtn);
      grid.appendChild(item);
    }

    card.append(header, grid);
    backdrop.appendChild(card);
    return backdrop;
  }

  CC.createShopModal = createShopModal;
})();
