(() => {
  const CC = (window.CoveCapstan = window.CoveCapstan || {});

  const TOOL_SPECS = [
    {
      id: 'capstan',
      label: 'Capstan Rig',
      hint: 'Click any pier, catwalk, or basalt ledge to place or reposition a capstan rig.',
      iconSvg:
        '<svg viewBox="0 0 24 24" class="editor-tool-icon" aria-hidden="true"><path d="M5 19h14l-2-4H7l-2 4zM8 15V9h8v6M4 9h16" fill="none" stroke="#F2C14E" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    },
    {
      id: 'mooring',
      label: 'Mooring Post',
      hint: 'Click along the cove channel to set the harbor mooring dock destination.',
      iconSvg:
        '<svg viewBox="0 0 24 24" class="editor-tool-icon" aria-hidden="true"><path d="M12 4v14M7 7h10M6 18h12" fill="none" stroke="#49E39E" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="7" r="2.2" fill="#49E39E"/></svg>',
    },
    {
      id: 'eddy',
      label: 'Eddy Zone',
      hint: 'Click anywhere in the cove to place a receding moon-tide eddy zone (auto-links to nearby rigs).',
      iconSvg:
        '<svg viewBox="0 0 24 24" class="editor-tool-icon" aria-hidden="true"><path d="M12 4a8 8 0 1 1-7.4 11M12 8a4 4 0 1 1-3.6 5.7" fill="none" stroke="#7EE6F8" stroke-width="2" stroke-linecap="round"/></svg>',
    },
    {
      id: 'erase',
      label: 'Erase',
      hint: 'Click an existing capstan rig or eddy zone to remove it.',
      iconSvg:
        '<svg viewBox="0 0 24 24" class="editor-tool-icon" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="#E45245" stroke-width="2.2" stroke-linecap="round"/></svg>',
    },
  ];

  function createLevelEditorHud(callbacks) {
    const {
      onSelectTool,
      onChangeName,
      onChangeTheme,
      onSelectTemplate,
      onCycleTideTimer,
      onSave,
      onPlay,
      onBackTitle,
    } = callbacks;

    const root = document.createElement('div');
    root.className = 'editor-overlay';

    const dock = document.createElement('div');
    dock.className = 'editor-dock';

    // Left Zone
    const leftZone = document.createElement('div');
    leftZone.className = 'editor-zone-left';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.setAttribute('aria-label', 'Return to Title Screen');
    backBtn.className = 'editor-btn editor-back-btn';
    backBtn.textContent = 'Back';
    backBtn.addEventListener('click', onBackTitle);

    const nameLabel = document.createElement('label');
    nameLabel.className = 'sr-only';
    nameLabel.htmlFor = 'editor-cove-name';
    nameLabel.textContent = 'Custom cove name';

    const nameInput = document.createElement('input');
    nameInput.id = 'editor-cove-name';
    nameInput.type = 'text';
    nameInput.maxLength = 24;
    nameInput.placeholder = 'Custom Cove';
    nameInput.className = 'editor-name-input';
    nameInput.addEventListener('input', (e) => onChangeName(e.target.value));

    const themeGroup = document.createElement('div');
    themeGroup.className = 'editor-theme-group';

    const dayBtn = document.createElement('button');
    dayBtn.type = 'button';
    dayBtn.className = 'editor-theme-btn';
    dayBtn.textContent = 'Daylight';
    dayBtn.addEventListener('click', () => onChangeTheme('daylight_cove'));

    const moonBtn = document.createElement('button');
    moonBtn.type = 'button';
    moonBtn.className = 'editor-theme-btn';
    moonBtn.textContent = 'Moon-Tide';
    moonBtn.addEventListener('click', () => onChangeTheme('moontide_basin'));

    themeGroup.append(dayBtn, moonBtn);

    const templateBtn = document.createElement('button');
    templateBtn.type = 'button';
    templateBtn.setAttribute('aria-label', 'Switch base cove layout');
    templateBtn.className = 'editor-btn editor-setting-btn';
    let currentTemplateIndex = 0;
    templateBtn.addEventListener('click', () => onSelectTemplate(currentTemplateIndex === 0 ? 1 : 0));

    const timerBtn = document.createElement('button');
    timerBtn.type = 'button';
    timerBtn.className = 'editor-btn editor-timer-btn font-mono-tabular';
    timerBtn.addEventListener('click', onCycleTideTimer);

    leftZone.append(backBtn, nameLabel, nameInput, themeGroup, templateBtn, timerBtn);

    // Center Zone: Placement Tool Palette
    const toolPalette = document.createElement('div');
    toolPalette.className = 'editor-tool-palette';
    toolPalette.setAttribute('role', 'toolbar');
    toolPalette.setAttribute('aria-label', 'Placement tools');

    const toolButtons = new Map();
    for (const spec of TOOL_SPECS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'editor-tool-btn';
      btn.innerHTML = spec.iconSvg;
      const labelSpan = document.createElement('span');
      labelSpan.textContent = spec.label;
      btn.appendChild(labelSpan);
      btn.addEventListener('click', () => onSelectTool(spec.id));
      toolPalette.appendChild(btn);
      toolButtons.set(spec.id, btn);
    }

    // Right Zone
    const rightZone = document.createElement('div');
    rightZone.className = 'editor-zone-right';

    const countsEl = document.createElement('div');
    countsEl.className = 'editor-counts font-mono-tabular';
    countsEl.dataset.testid = 'editor-counts';

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'editor-btn editor-save-btn';
    saveBtn.addEventListener('click', onSave);

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.dataset.testid = 'editor-play-btn';
    playBtn.className = 'editor-play-btn';
    playBtn.textContent = 'Play Level';
    playBtn.addEventListener('click', onPlay);

    rightZone.append(countsEl, saveBtn, playBtn);
    dock.append(leftZone, toolPalette, rightZone);

    // Bottom Hint
    const hintWrap = document.createElement('div');
    hintWrap.className = 'editor-hint-wrap';
    const hintBox = document.createElement('div');
    hintBox.className = 'editor-hint-box';
    hintBox.dataset.testid = 'editor-hint';
    hintWrap.appendChild(hintBox);

    root.append(dock, hintWrap);

    function update({ draft, tool, feedbackMessage, savedNotice }) {
      const validation = CC.validateCustomLevel(draft);
      const activeSpec = TOOL_SPECS.find((t) => t.id === tool) ?? TOOL_SPECS[0];
      const bottomMessage = feedbackMessage ?? (!validation.valid ? validation.reason : activeSpec.hint);
      const isErrorHint = Boolean(feedbackMessage) || !validation.valid;

      if (nameInput.value !== draft.name) {
        nameInput.value = draft.name;
      }

      dayBtn.style.backgroundColor = draft.theme === 'daylight_cove' ? '#234C5E' : 'transparent';
      dayBtn.style.color = draft.theme === 'daylight_cove' ? '#F6F1E7' : '#9BBCC7';
      moonBtn.style.backgroundColor = draft.theme === 'moontide_basin' ? '#234C5E' : 'transparent';
      moonBtn.style.color = draft.theme === 'moontide_basin' ? '#F6F1E7' : '#9BBCC7';

      currentTemplateIndex = draft.templateIndex;
      templateBtn.textContent = draft.templateIndex === 0 ? '2-Tier Cove' : '3-Tier Basin';
      timerBtn.textContent = `Timer: ${draft.tideTimeLimit ? `${draft.tideTimeLimit}s` : 'Off'}`;

      for (const spec of TOOL_SPECS) {
        const btn = toolButtons.get(spec.id);
        const selected = tool === spec.id;
        btn.setAttribute('aria-pressed', String(selected));
        btn.style.backgroundColor = selected
          ? spec.id === 'erase'
            ? 'rgba(228, 82, 69, 0.24)'
            : 'rgba(217, 155, 43, 0.26)'
          : '#132B38';
        btn.style.border = selected
          ? spec.id === 'erase'
            ? '1px solid #E45245'
            : '1px solid #F2C14E'
          : '1px solid rgba(155, 194, 206, 0.22)';
        btn.style.color = selected ? '#F6F1E7' : '#C3D9E0';
      }

      countsEl.textContent = `${draft.capstans.length}/${CC.MAX_EDITOR_CAPSTANS} Rigs · ${draft.eddies.length}/${CC.MAX_EDITOR_EDDIES} Eddies`;

      saveBtn.textContent = savedNotice ? 'Saved' : 'Save';
      saveBtn.style.border = savedNotice
        ? '1px solid #43C98B'
        : '1px solid rgba(155, 194, 206, 0.28)';

      playBtn.disabled = !validation.valid;

      hintBox.textContent = bottomMessage;
      hintBox.style.border = isErrorHint
        ? '1px solid rgba(228, 82, 69, 0.7)'
        : '1px solid rgba(217, 155, 43, 0.35)';
      hintBox.style.color = isErrorHint ? '#F9ABA4' : '#F6F1E7';
    }

    return { element: root, update };
  }

  CC.createLevelEditorHud = createLevelEditorHud;
})();
