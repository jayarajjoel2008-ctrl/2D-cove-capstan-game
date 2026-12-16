(() => {
  const CC = (window.CoveCapstan = window.CoveCapstan || {});

  const PLACEMENT_OPTIONS = [
    { id: 'center', label: 'Center' },
    { id: 'corner', label: 'Corner' },
    { id: 'seal', label: 'Seal' },
  ];

  const FINISH_OPTIONS = [
    { id: 'match', label: 'Match Skin' },
    { id: 'brass', label: 'Brass' },
    { id: 'bronze', label: 'Bronze' },
    { id: 'iron', label: 'Iron' },
  ];

  function getFinishFilter(finishId, selectedSkin) {
    const resolved = finishId === 'match' ? selectedSkin : finishId;
    if (resolved === 'bronze') {
      return 'sepia(0.28) hue-rotate(-14deg) saturate(1.28) brightness(0.94)';
    }
    if (resolved === 'iron') {
      return 'grayscale(0.88) contrast(1.16) brightness(0.98)';
    }
    return 'none';
  }

  function buildSprocketSvgMarkup(skin) {
    const p = skin.palette;
    const teeth = [];
    for (let i = 0; i < skin.toothCount; i++) {
      const deg = (360 / skin.toothCount) * i;
      teeth.push(
        `<rect x="-3.4" y="-23" width="6.8" height="7" rx="1.5" fill="${p.sprocketTeeth}" stroke="${p.sprocketStroke}" stroke-width="1.2" transform="rotate(${deg})" />`
      );
    }

    return `
      <svg viewBox="0 0 64 64" class="skin-preview-svg" aria-hidden="true">
        <g transform="translate(32, 32)">
          ${teeth.join('')}
          <circle cx="0" cy="0" r="17.5" fill="${p.sprocketFill}" stroke="${p.sprocketStroke}" stroke-width="2" />
          <circle cx="0" cy="0" r="11" fill="${p.drumFill}" stroke="${p.drumStroke}" stroke-width="1.8" />
          <line x1="-24" y1="0" x2="24" y2="0" stroke="${p.barFront}" stroke-width="3.2" stroke-linecap="round" />
          <line x1="0" y1="-24" x2="0" y2="24" stroke="${p.barBack}" stroke-width="2.6" stroke-linecap="round" />
          <circle cx="0" cy="0" r="4.5" fill="${p.sprocketTeeth}" stroke="${p.sprocketStroke}" stroke-width="1.4" />
        </g>
      </svg>
    `;
  }

  function createSkinModal({
    unlockedSkins,
    selectedSkin,
    crestWatermark,
    onUpdateWatermark,
    onUnlock,
    onSelect,
    onClose,
  }) {
    const unlockedSet = new Set(unlockedSkins);
    let currentWm = CC.normalizeCrestWatermark(crestWatermark);

    const backdrop = document.createElement('div');
    backdrop.className = 'skin-modal-backdrop';
    backdrop.dataset.testid = 'skin-customization-modal';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'skin-modal-title');
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) onClose();
    });

    const card = document.createElement('div');
    card.className = 'skin-modal-card';

    // Vintage Nautical Brass Crest Emblem Watermark Layer
    const watermarkLayer = document.createElement('div');
    watermarkLayer.className = 'skin-watermark-layer';
    watermarkLayer.dataset.testid = 'skin-watermark-layer';
    watermarkLayer.setAttribute('aria-hidden', 'true');

    const watermarkImg = document.createElement('img');
    watermarkImg.src = CC.CREST_WATERMARK_PATH || './assets/brass-crest-emblem.jpg';
    watermarkImg.alt = '';
    watermarkImg.className = 'skin-watermark-img';
    watermarkImg.dataset.testid = 'skin-watermark-img';
    watermarkLayer.appendChild(watermarkImg);

    const contentWrap = document.createElement('div');
    contentWrap.className = 'skin-modal-content';

    const header = document.createElement('div');
    header.className = 'skin-modal-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'skin-modal-title-wrap';

    const titleEl = document.createElement('h2');
    titleEl.id = 'skin-modal-title';
    titleEl.className = 'skin-modal-title font-display';
    titleEl.textContent = 'Capstan Sprocket Skins';

    const subEl = document.createElement('p');
    subEl.className = 'skin-modal-subtitle';
    subEl.textContent =
      'Unlock and equip forged brass, bronze, and iron sprocket crowns for all cove capstans.';

    titleWrap.append(titleEl, subEl);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.dataset.testid = 'close-skins-btn';
    closeBtn.setAttribute('aria-label', 'Close customization menu');
    closeBtn.className = 'skin-close-btn';
    closeBtn.textContent = 'Done';
    closeBtn.addEventListener('click', onClose);

    header.append(titleWrap, closeBtn);

    // Customizable Crest Watermark Bar
    const wmBar = document.createElement('div');
    wmBar.className = 'skin-watermark-bar';
    wmBar.dataset.testid = 'watermark-controls';

    const wmLeft = document.createElement('div');
    wmLeft.className = 'skin-wm-group';

    const wmLabel = document.createElement('span');
    wmLabel.className = 'skin-wm-label font-mono-tabular';
    wmLabel.textContent = 'Crest Watermark';

    const wmToggleBtn = document.createElement('button');
    wmToggleBtn.type = 'button';
    wmToggleBtn.dataset.testid = 'watermark-toggle-btn';
    wmToggleBtn.className = 'skin-wm-toggle';
    wmLeft.append(wmLabel, wmToggleBtn);

    const wmPlacementGroup = document.createElement('div');
    wmPlacementGroup.className = 'skin-wm-pills';
    const placementBtns = new Map();
    for (const opt of PLACEMENT_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.testid = `watermark-placement-${opt.id}`;
      btn.className = 'skin-wm-pill';
      btn.textContent = opt.label;
      btn.addEventListener('click', () => applyWatermarkPatch({ placement: opt.id }));
      wmPlacementGroup.appendChild(btn);
      placementBtns.set(opt.id, btn);
    }

    const wmFinishGroup = document.createElement('div');
    wmFinishGroup.className = 'skin-wm-pills';
    const finishBtns = new Map();
    for (const opt of FINISH_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.testid = `watermark-finish-${opt.id}`;
      btn.className = 'skin-wm-pill';
      btn.textContent = opt.label;
      btn.addEventListener('click', () => applyWatermarkPatch({ finish: opt.id }));
      wmFinishGroup.appendChild(btn);
      finishBtns.set(opt.id, btn);
    }

    const wmOpacityWrap = document.createElement('label');
    wmOpacityWrap.className = 'skin-wm-opacity-wrap';
    const wmOpacityText = document.createElement('span');
    wmOpacityText.className = 'skin-wm-opacity-label font-mono-tabular';
    const wmSlider = document.createElement('input');
    wmSlider.type = 'range';
    wmSlider.min = '6';
    wmSlider.max = '40';
    wmSlider.step = '2';
    wmSlider.dataset.testid = 'watermark-opacity-slider';
    wmSlider.setAttribute('aria-label', 'Crest watermark opacity');
    wmSlider.className = 'skin-wm-slider';
    wmSlider.addEventListener('input', (e) => {
      const pct = Number(e.target.value);
      applyWatermarkPatch({ opacity: pct / 100 });
    });
    wmOpacityWrap.append(wmOpacityText, wmSlider);

    wmBar.append(wmLeft, wmPlacementGroup, wmFinishGroup, wmOpacityWrap);

    function syncWatermarkUi() {
      watermarkLayer.hidden = !currentWm.enabled;
      watermarkLayer.dataset.placement = currentWm.placement;
      watermarkLayer.dataset.finish = currentWm.finish;
      watermarkLayer.className = `skin-watermark-layer skin-wm-pos-${currentWm.placement}`;
      watermarkImg.style.opacity = currentWm.enabled ? String(currentWm.opacity) : '0';
      watermarkImg.style.filter = getFinishFilter(currentWm.finish, selectedSkin);

      wmToggleBtn.setAttribute('aria-pressed', String(currentWm.enabled));
      wmToggleBtn.textContent = currentWm.enabled ? 'On' : 'Off';
      wmToggleBtn.classList.toggle('skin-wm-toggle-active', currentWm.enabled);

      for (const [id, btn] of placementBtns.entries()) {
        const active = currentWm.placement === id;
        btn.setAttribute('aria-pressed', String(active));
        btn.classList.toggle('skin-wm-pill-active', active);
        btn.disabled = !currentWm.enabled;
      }
      for (const [id, btn] of finishBtns.entries()) {
        const active = currentWm.finish === id;
        btn.setAttribute('aria-pressed', String(active));
        btn.classList.toggle('skin-wm-pill-active', active);
        btn.disabled = !currentWm.enabled;
      }

      const pct = Math.round(currentWm.opacity * 100);
      wmOpacityText.textContent = `${pct}%`;
      if (wmSlider.value !== String(pct)) {
        wmSlider.value = String(pct);
      }
      wmSlider.disabled = !currentWm.enabled;
    }

    function applyWatermarkPatch(patch) {
      if (typeof onUpdateWatermark === 'function') {
        currentWm = onUpdateWatermark(patch, true);
      } else {
        currentWm = CC.normalizeCrestWatermark({ ...currentWm, ...patch });
      }
      syncWatermarkUi();
    }

    wmToggleBtn.addEventListener('click', () => {
      applyWatermarkPatch({ enabled: !currentWm.enabled });
    });

    syncWatermarkUi();

    const grid = document.createElement('div');
    grid.className = 'skin-grid';

    for (const skin of CC.CAPSTAN_SKINS) {
      const isUnlocked = unlockedSet.has(skin.id);
      const isEquipped = selectedSkin === skin.id;

      const item = document.createElement('div');
      item.className = `skin-card${isEquipped ? ' skin-card-equipped' : ''}${
        !isUnlocked ? ' skin-card-locked' : ''
      }`;
      item.dataset.testid = `skin-card-${skin.id}`;
      if (isEquipped) {
        item.style.borderColor = skin.palette.accent;
      }

      const topRow = document.createElement('div');
      topRow.className = 'skin-card-top';

      const materialBadge = document.createElement('span');
      materialBadge.className = 'skin-material-badge font-mono-tabular';
      materialBadge.style.color = skin.palette.accent;
      materialBadge.textContent = `${skin.material} · ${skin.toothCount}T`;

      const statusBadge = document.createElement('span');
      statusBadge.className = `skin-status-badge font-mono-tabular${
        isEquipped ? ' skin-status-equipped' : isUnlocked ? ' skin-status-unlocked' : ' skin-status-locked'
      }`;
      statusBadge.textContent = isEquipped ? 'EQUIPPED' : isUnlocked ? 'UNLOCKED' : 'LOCKED';

      topRow.append(materialBadge, statusBadge);

      const previewBox = document.createElement('div');
      previewBox.className = 'skin-preview-box';
      previewBox.innerHTML = buildSprocketSvgMarkup(skin);

      const nameEl = document.createElement('div');
      nameEl.className = 'skin-card-name';
      nameEl.textContent = skin.name;

      const descEl = document.createElement('p');
      descEl.className = 'skin-card-desc';
      descEl.textContent = skin.description;

      const hintEl = document.createElement('div');
      hintEl.className = 'skin-card-hint font-mono-tabular';
      hintEl.textContent = skin.unlockHint;

      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';

      if (!isUnlocked) {
        actionBtn.className = 'skin-action-btn skin-unlock-btn';
        actionBtn.dataset.testid = `unlock-skin-${skin.id}`;
        actionBtn.textContent = `Unlock ${skin.name.split(' ')[1]}`;
        actionBtn.addEventListener('click', () => onUnlock(skin.id));
      } else {
        actionBtn.className = `skin-action-btn ${
          isEquipped ? 'skin-equipped-btn' : 'skin-select-btn'
        }`;
        actionBtn.dataset.testid = `select-skin-${skin.id}`;
        actionBtn.setAttribute('aria-pressed', String(isEquipped));
        actionBtn.disabled = isEquipped;
        actionBtn.textContent = isEquipped ? 'Equipped' : 'Select Skin';
        if (!isEquipped) {
          actionBtn.addEventListener('click', () => onSelect(skin.id));
        }
      }

      item.append(topRow, previewBox, nameEl, descEl, hintEl, actionBtn);
      grid.appendChild(item);
    }

    contentWrap.append(header, wmBar, grid);
    card.append(watermarkLayer, contentWrap);
    backdrop.appendChild(card);
    return backdrop;
  }

  CC.createSkinModal = createSkinModal;
})();
