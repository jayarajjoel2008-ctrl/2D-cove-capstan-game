(() => {
  const CC = (window.CoveCapstan = window.CoveCapstan || {});

  const STORAGE_KEY = 'cove_capstan_progress_v1';
  const CUSTOM_LEVEL_STORAGE_KEY = 'cove_capstan_custom_level_v1';

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const validIds = new Set(CC.CAPSTAN_SKINS.map((s) => s.id));
        const unlockedSkins = Array.isArray(parsed.unlockedSkins)
          ? Array.from(new Set(['brass', ...parsed.unlockedSkins.filter((id) => validIds.has(id))]))
          : ['brass'];
        const selectedSkin =
          typeof parsed.selectedSkin === 'string' && unlockedSkins.includes(parsed.selectedSkin)
            ? parsed.selectedSkin
            : 'brass';
        const salvageScrap =
          typeof parsed.salvageScrap === 'number' && Number.isFinite(parsed.salvageScrap)
            ? Math.max(0, Math.floor(parsed.salvageScrap))
            : CC.INITIAL_SALVAGE_SCRAP;
        const upgrades = CC.normalizeUpgrades(parsed.upgrades);
        const logbookStats = CC.normalizeLogbookStats(parsed.logbookStats);
        const unlockedAchievements = CC.normalizeUnlockedAchievements(parsed.unlockedAchievements);
        const dailyClearedDates = Array.isArray(parsed.dailyClearedDates)
          ? Array.from(
              new Set(parsed.dailyClearedDates.filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)))
            )
          : [];
        const crestWatermark = CC.normalizeCrestWatermark(parsed.crestWatermark);
        return {
          highestUnlockedLevel:
            typeof parsed.highestUnlockedLevel === 'number'
              ? Math.max(0, Math.min(CC.LEVELS.length - 1, parsed.highestUnlockedLevel))
              : 0,
          bestTimes: parsed.bestTimes && typeof parsed.bestTimes === 'object' ? parsed.bestTimes : {},
          unlockedSkins,
          selectedSkin,
          salvageScrap,
          upgrades,
          logbookStats,
          unlockedAchievements,
          dailyClearedDates,
          crestWatermark,
        };
      }
    } catch {
      // Ignore storage read errors
    }
    return {
      highestUnlockedLevel: 0,
      bestTimes: {},
      unlockedSkins: ['brass'],
      selectedSkin: 'brass',
      salvageScrap: CC.INITIAL_SALVAGE_SCRAP,
      upgrades: CC.normalizeUpgrades(null),
      logbookStats: CC.normalizeLogbookStats(null),
      unlockedAchievements: [],
      dailyClearedDates: [],
      crestWatermark: CC.normalizeCrestWatermark(null),
    };
  }

  function saveProgress(progress) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Ignore storage write errors
    }
  }

  function loadSavedCustomDraft() {
    try {
      const raw = localStorage.getItem(CUSTOM_LEVEL_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (
        typeof parsed.name === 'string' &&
        Array.isArray(parsed.platforms) &&
        Array.isArray(parsed.capstans) &&
        Array.isArray(parsed.eddies) &&
        typeof parsed.mooringPostX === 'number'
      ) {
        return parsed;
      }
    } catch {
      // Ignore storage read errors
    }
    return null;
  }

  function saveCustomDraft(draft) {
    try {
      localStorage.setItem(CUSTOM_LEVEL_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Ignore storage write errors
    }
  }

  function initApp() {
    const mountEl = document.getElementById('canvas-mount');
    const canvas = document.getElementById('game-canvas');
    const overlayRoot = document.getElementById('overlay-root');
    if (!mountEl || !canvas || !overlayRoot) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const params = new URLSearchParams(window.location.search);
    const lvlParam = Number(params.get('level'));
    let selectedLevel = lvlParam === 2 ? 1 : 0;
    let phase =
      params.get('editor') === '1'
        ? 'editor'
        : params.get('autostart') === '1'
          ? 'playing'
          : 'title';

    let progress = loadProgress();
    let savedCustomDraft = loadSavedCustomDraft();
    let editorDraft = savedCustomDraft ?? CC.createDraftFromTemplate(0, 'My Cove');
    let editorTool = 'capstan';
    let editorFeedback = null;
    let savedNotice = false;
    let savedNoticeTimer = 0;
    let muted = false;
    let runSnapshot = null;
    let playingCustom = false;
    let playingDaily = false;
    let skinMenuOpen = false;
    let shopMenuOpen = false;
    let logbookMenuOpen = false;
    let dailyBriefingOpen = false;
    const dailyDateKey = CC.getDailyDateKey();
    const dailyChallengeConfig = CC.createDailyChallengeConfig(dailyDateKey);

    let sim =
      phase === 'editor'
        ? CC.createInitialState(CC.compileDraftToLevelConfig(editorDraft), progress.upgrades)
        : CC.createInitialState(selectedLevel, progress.upgrades);
    let hud = CC.deriveHudSnapshot(sim);
    let lastHudKey = '';

    const sound = new CC.SoundEngine();
    const particles = new CC.ParticlePool();
    let viewport = {
      width: CC.WORLD_WIDTH,
      height: CC.WORLD_HEIGHT,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
    };

    const keysHeld = new Set();
    let jumpJustPressed = false;
    let jumpJustReleased = false;
    let ratchetJustPressed = false;
    let pointerDown = false;
    let pointerRightDown = false;
    let pointerClickWorld = null;
    let pointerHoverWorld = null;

    let activeOverlayPhase = null;
    let gameHudInstance = null;
    let editorHudInstance = null;

    function syncBodyState() {
      document.body.dataset.state =
        phase === 'victory' || phase === 'defeat' ? 'gameover' : phase;
    }

    function clearInputs() {
      keysHeld.clear();
      jumpJustPressed = false;
      jumpJustReleased = false;
      ratchetJustPressed = false;
      pointerDown = false;
      pointerRightDown = false;
      pointerClickWorld = null;
    }

    function syncHudImmediate(state) {
      const next = CC.deriveHudSnapshot(state);
      const key = `${next.levelIndex}|${next.levelName}|${next.isDailyChallenge}|${next.currentDriftMult}|${next.haulProgress}|${next.pressure}|${next.pressureBand}|${next.maxChainStrain}|${next.chainSnapWarning}|${next.currentPhase}|${next.tideRemaining}|${next.lockedCapstans}|${next.activePrompt}|${next.venting}`;
      if (key !== lastHudKey) {
        lastHudKey = key;
        hud = next;
        if (phase === 'playing' && gameHudInstance) {
          gameHudInstance.update(hud, muted);
        }
      }
    }

    function buildSettledPreview(levelOrIndex) {
      const previewSim = CC.createInitialState(levelOrIndex);
      for (let i = 0; i < 30; i++) {
        CC.stepSimulation(previewSim, CC.createEmptyInput(), 1 / 60);
      }
      return previewSim;
    }

    function syncEditorPreview(draft) {
      const compiled = CC.compileDraftToLevelConfig(draft);
      sim = buildSettledPreview(compiled);
      particles.clear();
    }

    function replaceOverlayNodes(nodes) {
      if (Array.isArray(overlayRoot.children)) {
        for (const child of overlayRoot.children) {
          if (child && typeof child.__destroyModal === 'function') {
            child.__destroyModal();
          }
        }
      }
      overlayRoot.replaceChildren(...nodes);
    }

    function renderOverlay(forceRebuild = false) {
      syncBodyState();

      if (phase === 'title') {
        if (forceRebuild || activeOverlayPhase !== 'title') {
          activeOverlayPhase = 'title';
          gameHudInstance = null;
          editorHudInstance = null;
          const salvageMultInfo = CC.computeSalvageMultiplierBreakdown(
            progress.dailyClearedDates,
            dailyDateKey
          );
          const nodes = [
            CC.createTitleOverlay({
              selectedLevel,
              highestUnlockedLevel: progress.highestUnlockedLevel,
              bestTimes: progress.bestTimes,
              savedCustomName: savedCustomDraft ? savedCustomDraft.name : null,
              dailyChallengeName: dailyChallengeConfig.name,
              dailyClearedToday: progress.dailyClearedDates.includes(dailyDateKey),
              permanentSalvageMultiplier: salvageMultInfo.permanentMultiplier,
              dailyStreak: salvageMultInfo.streakDays,
              dailyStreakMultiplier: salvageMultInfo.streakMultiplier,
              totalSalvageMultiplier: salvageMultInfo.totalMultiplier,
              selectedSkin: progress.selectedSkin,
              salvageScrap: progress.salvageScrap,
              logbookUnlockedCount: progress.unlockedAchievements.length,
              logbookTotalCount: CC.LOGBOOK_ACHIEVEMENTS.length,
              onSelectLevel: handleSelectLevel,
              onStart: () => startLevel(selectedLevel),
              onOpenEditor: handleOpenEditor,
              onOpenSkins: handleOpenSkins,
              onOpenShop: handleOpenShop,
              onOpenLogbook: handleOpenLogbook,
              onOpenDailyBriefing: handleOpenDailyBriefing,
            }),
          ];
          if (skinMenuOpen) {
            nodes.push(
              CC.createSkinModal({
                unlockedSkins: progress.unlockedSkins,
                selectedSkin: progress.selectedSkin,
                crestWatermark: progress.crestWatermark,
                onUpdateWatermark: handleUpdateWatermark,
                onUnlock: handleUnlockSkin,
                onSelect: handleSelectSkin,
                onClose: handleCloseSkins,
              })
            );
          }
          if (shopMenuOpen) {
            nodes.push(
              CC.createShopModal({
                salvageScrap: progress.salvageScrap,
                upgrades: progress.upgrades,
                permanentSalvageMultiplier: salvageMultInfo.permanentMultiplier,
                dailyStreak: salvageMultInfo.streakDays,
                dailyStreakMultiplier: salvageMultInfo.streakMultiplier,
                totalSalvageMultiplier: salvageMultInfo.totalMultiplier,
                onBuyUpgrade: handleBuyUpgrade,
                onClose: handleCloseShop,
              })
            );
          }
          if (logbookMenuOpen) {
            nodes.push(
              CC.createLogbookModal({
                logbookStats: progress.logbookStats,
                unlockedAchievements: progress.unlockedAchievements,
                onClose: handleCloseLogbook,
              })
            );
          }
          if (dailyBriefingOpen && typeof CC.createDailyBriefingModal === 'function') {
            nodes.push(
              CC.createDailyBriefingModal({
                dailyConfig: dailyChallengeConfig,
                dailyClearedToday: progress.dailyClearedDates.includes(dailyDateKey),
                salvageMultInfo,
                onStartDaily: () => {
                  dailyBriefingOpen = false;
                  startDailyChallenge();
                },
                onClose: handleCloseDailyBriefing,
              })
            );
          }
          replaceOverlayNodes(nodes);
        }
        return;
      }

      if (phase === 'editor') {
        if (activeOverlayPhase !== 'editor' || !editorHudInstance) {
          activeOverlayPhase = 'editor';
          gameHudInstance = null;
          editorHudInstance = CC.createLevelEditorHud({
            onSelectTool: (nextTool) => {
              editorTool = nextTool;
              editorFeedback = null;
              editorHudInstance.update({ draft: editorDraft, tool: editorTool, feedbackMessage: editorFeedback, savedNotice });
            },
            onChangeName: (nextName) => {
              editorDraft = { ...editorDraft, name: nextName };
              savedNotice = false;
              editorHudInstance.update({ draft: editorDraft, tool: editorTool, feedbackMessage: editorFeedback, savedNotice });
            },
            onChangeTheme: (theme) => {
              editorDraft = { ...editorDraft, theme };
              syncEditorPreview(editorDraft);
              savedNotice = false;
              editorHudInstance.update({ draft: editorDraft, tool: editorTool, feedbackMessage: editorFeedback, savedNotice });
            },
            onSelectTemplate: (templateIndex) => {
              editorDraft = CC.createDraftFromTemplate(templateIndex, editorDraft.name);
              syncEditorPreview(editorDraft);
              editorFeedback = null;
              savedNotice = false;
              editorHudInstance.update({ draft: editorDraft, tool: editorTool, feedbackMessage: editorFeedback, savedNotice });
            },
            onCycleTideTimer: () => {
              const cur = editorDraft.tideTimeLimit;
              const nextLimit = cur === null ? 90 : cur === 90 ? 60 : null;
              editorDraft = { ...editorDraft, tideTimeLimit: nextLimit };
              syncEditorPreview(editorDraft);
              savedNotice = false;
              editorHudInstance.update({ draft: editorDraft, tool: editorTool, feedbackMessage: editorFeedback, savedNotice });
            },
            onSave: handleSaveCustomLevel,
            onPlay: handlePlayEditorLevel,
            onBackTitle: handleReturnTitle,
          });
          replaceOverlayNodes([editorHudInstance.element]);
        }
        editorHudInstance.update({
          draft: editorDraft,
          tool: editorTool,
          feedbackMessage: editorFeedback,
          savedNotice,
        });
        return;
      }

      if (phase === 'playing') {
        if (activeOverlayPhase !== 'playing' || !gameHudInstance) {
          activeOverlayPhase = 'playing';
          editorHudInstance = null;
          gameHudInstance = CC.createGameHud({
            onToggleMute: handleToggleMute,
            onPause: handlePauseToggle,
            onRestart: () => (playingCustom ? startCustomDraft(editorDraft) : startLevel(selectedLevel)),
          });
          replaceOverlayNodes([gameHudInstance.element]);
        }
        gameHudInstance.update(hud, muted);
        return;
      }

      if (phase === 'paused' || phase === 'victory' || phase === 'defeat') {
        if (forceRebuild || activeOverlayPhase !== phase) {
          activeOverlayPhase = phase;
          gameHudInstance = null;
          editorHudInstance = null;
          const nodes = [
            CC.createStatusModal({
              phase,
              levelIndex: selectedLevel,
              isCustomLevel: playingCustom,
              isDailyChallenge: playingDaily,
              customLevelName: editorDraft.name,
              snapshot: runSnapshot,
              onResume: handlePauseToggle,
              onRestart: () => (playingCustom ? startCustomDraft(editorDraft) : startLevel(selectedLevel)),
              onNextLevel: () => startLevel(Math.min(CC.LEVELS.length - 1, selectedLevel + 1)),
              onOpenShop: phase !== 'paused' ? handleOpenShop : undefined,
              onReturnEditor: playingCustom ? handleOpenEditor : undefined,
              onReturnTitle: handleReturnTitle,
            }),
          ];
          if (shopMenuOpen) {
            const salvageMultInfo = CC.computeSalvageMultiplierBreakdown(
              progress.dailyClearedDates,
              dailyDateKey
            );
            nodes.push(
              CC.createShopModal({
                salvageScrap: progress.salvageScrap,
                upgrades: progress.upgrades,
                permanentSalvageMultiplier: salvageMultInfo.permanentMultiplier,
                dailyStreak: salvageMultInfo.streakDays,
                dailyStreakMultiplier: salvageMultInfo.streakMultiplier,
                totalSalvageMultiplier: salvageMultInfo.totalMultiplier,
                onBuyUpgrade: handleBuyUpgrade,
                onClose: handleCloseShop,
              })
            );
          }
          replaceOverlayNodes(nodes);
        }
      }
    }

    function startCustomDraft(draft) {
      const check = CC.validateCustomLevel(draft);
      if (!check.valid) {
        editorFeedback = check.reason;
        renderOverlay();
        return;
      }
      sound.unlock();
      clearInputs();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      const compiled = CC.compileDraftToLevelConfig(draft);
      sim = CC.createInitialState(compiled, progress.upgrades);
      particles.clear();
      playingCustom = true;
      playingDaily = false;
      selectedLevel = 2;
      runSnapshot = null;
      skinMenuOpen = false;
      shopMenuOpen = false;
      logbookMenuOpen = false;
      dailyBriefingOpen = false;
      phase = 'playing';
      lastHudKey = '';
      hud = CC.deriveHudSnapshot(sim);
      renderOverlay(true);
    }

    function startDailyChallenge() {
      sound.unlock();
      clearInputs();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      sim = CC.createInitialState(dailyChallengeConfig, progress.upgrades);
      particles.clear();
      playingCustom = false;
      playingDaily = true;
      selectedLevel = 3;
      runSnapshot = null;
      skinMenuOpen = false;
      shopMenuOpen = false;
      logbookMenuOpen = false;
      dailyBriefingOpen = false;
      phase = 'playing';
      lastHudKey = '';
      hud = CC.deriveHudSnapshot(sim);
      renderOverlay(true);
    }

    function startLevel(levelIndex) {
      if (levelIndex === 2) {
        const draftToRun = savedCustomDraft ?? editorDraft;
        startCustomDraft(draftToRun);
        return;
      }
      if (levelIndex === 3) {
        startDailyChallenge();
        return;
      }
      sound.unlock();
      clearInputs();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      sim = CC.createInitialState(levelIndex, progress.upgrades);
      particles.clear();
      playingCustom = false;
      playingDaily = false;
      selectedLevel = levelIndex;
      runSnapshot = null;
      skinMenuOpen = false;
      shopMenuOpen = false;
      logbookMenuOpen = false;
      dailyBriefingOpen = false;
      phase = 'playing';
      lastHudKey = '';
      hud = CC.deriveHudSnapshot(sim);
      renderOverlay(true);
    }

    function handleOpenEditor() {
      clearInputs();
      sound.silenceLoops();
      skinMenuOpen = false;
      shopMenuOpen = false;
      logbookMenuOpen = false;
      dailyBriefingOpen = false;
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      syncEditorPreview(editorDraft);
      editorFeedback = null;
      savedNotice = false;
      runSnapshot = null;
      phase = 'editor';
      renderOverlay(true);
    }

    function handleOpenSkins() {
      sound.unlock();
      shopMenuOpen = false;
      logbookMenuOpen = false;
      dailyBriefingOpen = false;
      skinMenuOpen = true;
      renderOverlay(true);
    }

    function handleCloseSkins() {
      skinMenuOpen = false;
      renderOverlay(true);
    }

    function handleUpdateWatermark(partialWatermark, skipRebuild = false) {
      const nextWatermark = CC.normalizeCrestWatermark({
        ...progress.crestWatermark,
        ...partialWatermark,
      });
      progress = {
        ...progress,
        crestWatermark: nextWatermark,
      };
      saveProgress(progress);
      if (!skipRebuild) {
        renderOverlay(true);
      }
      return nextWatermark;
    }

    function handleOpenShop() {
      sound.unlock();
      skinMenuOpen = false;
      logbookMenuOpen = false;
      dailyBriefingOpen = false;
      shopMenuOpen = true;
      renderOverlay(true);
    }

    function handleCloseShop() {
      shopMenuOpen = false;
      renderOverlay(true);
    }

    function handleOpenLogbook() {
      sound.unlock();
      skinMenuOpen = false;
      shopMenuOpen = false;
      dailyBriefingOpen = false;
      logbookMenuOpen = true;
      renderOverlay(true);
    }

    function handleCloseLogbook() {
      logbookMenuOpen = false;
      renderOverlay(true);
    }

    function handleOpenDailyBriefing() {
      sound.unlock();
      skinMenuOpen = false;
      shopMenuOpen = false;
      logbookMenuOpen = false;
      dailyBriefingOpen = true;
      renderOverlay(true);
    }

    function handleCloseDailyBriefing() {
      dailyBriefingOpen = false;
      renderOverlay(true);
    }

    function handleBuyUpgrade(upgradeId) {
      sound.unlock();
      const spec = CC.UPGRADE_SPECS.find((s) => s.id === upgradeId);
      if (!spec) return;
      const curTier = progress.upgrades[upgradeId] ?? 0;
      const cost = CC.getUpgradeCost(curTier);
      if (cost === null || progress.salvageScrap < cost) return;

      progress = {
        ...progress,
        salvageScrap: progress.salvageScrap - cost,
        upgrades: {
          ...progress.upgrades,
          [upgradeId]: curTier + 1,
        },
      };
      saveProgress(progress);
      sound.playEvents([{ type: 'pawl_lock', x: CC.WORLD_WIDTH * 0.5, y: CC.WORLD_HEIGHT * 0.5, intensity: 1 }]);
      renderOverlay(true);
    }

    function handleUnlockSkin(skinId) {
      sound.unlock();
      if (!CC.CAPSTAN_SKINS.some((s) => s.id === skinId)) return;
      const nextUnlocked = progress.unlockedSkins.includes(skinId)
        ? progress.unlockedSkins
        : [...progress.unlockedSkins, skinId];
      progress = {
        ...progress,
        unlockedSkins: nextUnlocked,
        selectedSkin: skinId,
      };
      saveProgress(progress);
      sound.playEvents([{ type: 'pawl_lock', x: CC.WORLD_WIDTH * 0.5, y: CC.WORLD_HEIGHT * 0.5, intensity: 1 }]);
      renderOverlay(true);
    }

    function handleSelectSkin(skinId) {
      sound.unlock();
      if (!progress.unlockedSkins.includes(skinId)) return;
      progress = {
        ...progress,
        selectedSkin: skinId,
      };
      saveProgress(progress);
      sound.playEvents([{ type: 'ratchet_click', x: CC.WORLD_WIDTH * 0.5, y: CC.WORLD_HEIGHT * 0.5, intensity: 0.7 }]);
      renderOverlay(true);
    }

    function handleSaveCustomLevel() {
      const check = CC.validateCustomLevel(editorDraft);
      if (!check.valid) {
        editorFeedback = check.reason;
        renderOverlay();
        return;
      }
      saveCustomDraft(editorDraft);
      savedCustomDraft = editorDraft;
      editorFeedback = null;
      savedNotice = true;
      window.clearTimeout(savedNoticeTimer);
      savedNoticeTimer = window.setTimeout(() => {
        savedNotice = false;
        if (phase === 'editor') renderOverlay();
      }, 1800);
      renderOverlay();
    }

    function handlePlayEditorLevel() {
      const check = CC.validateCustomLevel(editorDraft);
      if (!check.valid) {
        editorFeedback = check.reason;
        renderOverlay();
        return;
      }
      saveCustomDraft(editorDraft);
      savedCustomDraft = editorDraft;
      startCustomDraft(editorDraft);
    }

    function handleSelectLevel(levelIndex) {
      selectedLevel = levelIndex;
      sim =
        levelIndex === 3
          ? buildSettledPreview(dailyChallengeConfig)
          : levelIndex === 2
            ? buildSettledPreview(CC.compileDraftToLevelConfig(savedCustomDraft ?? editorDraft))
            : buildSettledPreview(levelIndex);
      particles.clear();
      syncHudImmediate(sim);
      renderOverlay(true);
    }

    function handlePauseToggle() {
      if (phase === 'playing') {
        clearInputs();
        sound.silenceLoops();
        phase = 'paused';
        renderOverlay(true);
      } else if (phase === 'paused') {
        clearInputs();
        sound.unlock();
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        phase = 'playing';
        renderOverlay(true);
      }
    }

    function handleReturnTitle() {
      clearInputs();
      sound.silenceLoops();
      skinMenuOpen = false;
      shopMenuOpen = false;
      logbookMenuOpen = false;
      const targetIdx = selectedLevel === 2 && !savedCustomDraft ? 0 : selectedLevel;
      selectedLevel = targetIdx;
      sim =
        targetIdx === 3
          ? buildSettledPreview(dailyChallengeConfig)
          : targetIdx === 2 && savedCustomDraft
            ? buildSettledPreview(CC.compileDraftToLevelConfig(savedCustomDraft))
            : buildSettledPreview(targetIdx);
      particles.clear();
      runSnapshot = null;
      phase = 'title';
      syncHudImmediate(sim);
      renderOverlay(true);
    }

    function handleToggleMute() {
      sound.unlock();
      muted = sound.toggleMute();
      if (phase === 'playing' && gameHudInstance) {
        gameHudInstance.update(hud, muted);
      }
    }

    function screenToWorld(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      return {
        x: (sx - viewport.offsetX) / viewport.scale,
        y: (sy - viewport.offsetY) / viewport.scale,
      };
    }

    // Settle preview state on mount
    if (phase === 'title' || phase === 'editor') {
      for (let i = 0; i < 30; i++) {
        CC.stepSimulation(sim, CC.createEmptyInput(), 1 / 60);
      }
    }
    hud = CC.deriveHudSnapshot(sim);
    renderOverlay(true);

    // Keyboard & focus hygiene listeners
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      const target = e.target;
      const isTyping =
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if (phase === 'editor') {
        if (code === 'Escape') {
          if (isTyping) {
            target.blur();
          } else {
            e.preventDefault();
            handleReturnTitle();
          }
          return;
        }
        if (isTyping) return;
        if (code === 'Digit1') {
          editorTool = 'capstan';
          editorFeedback = null;
          renderOverlay();
        } else if (code === 'Digit2') {
          editorTool = 'mooring';
          editorFeedback = null;
          renderOverlay();
        } else if (code === 'Digit3') {
          editorTool = 'eddy';
          editorFeedback = null;
          renderOverlay();
        } else if (code === 'Digit4') {
          editorTool = 'erase';
          editorFeedback = null;
          renderOverlay();
        }
        return;
      }

      if (phase === 'title') {
        if (skinMenuOpen || shopMenuOpen || logbookMenuOpen || dailyBriefingOpen) {
          if (code === 'Escape') {
            e.preventDefault();
            skinMenuOpen = false;
            shopMenuOpen = false;
            logbookMenuOpen = false;
            dailyBriefingOpen = false;
            renderOverlay(true);
          }
          return;
        }
        if (code === 'Enter' || code === 'Space') {
          e.preventDefault();
          startLevel(selectedLevel);
        }
        return;
      }

      if (shopMenuOpen && (phase === 'victory' || phase === 'defeat')) {
        if (code === 'Escape') {
          e.preventDefault();
          handleCloseShop();
        }
        return;
      }

      if (code === 'Escape' || code === 'KeyP') {
        if (phase === 'playing' || phase === 'paused') {
          e.preventDefault();
          handlePauseToggle();
        }
        return;
      }

      if (code === 'KeyM') {
        e.preventDefault();
        handleToggleMute();
        return;
      }

      if (code === 'KeyR') {
        e.preventDefault();
        if (playingCustom) {
          startCustomDraft(editorDraft);
        } else {
          startLevel(selectedLevel);
        }
        return;
      }

      if (phase !== 'playing') return;

      if (
        code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight'
      ) {
        e.preventDefault();
      }

      sound.unlock();

      if (!e.repeat) {
        if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
          jumpJustPressed = true;
        }
        if (
          code === 'KeyE' ||
          code === 'KeyF' ||
          code === 'KeyJ' ||
          code === 'ShiftLeft' ||
          code === 'ShiftRight'
        ) {
          ratchetJustPressed = true;
        }
      }
      keysHeld.add(code);
    });

    window.addEventListener('keyup', (e) => {
      const code = e.code;
      keysHeld.delete(code);
      if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
        jumpJustReleased = true;
      }
    });

    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        clearInputs();
        sound.silenceLoops();
      }
    });

    // Pointer listeners on canvas
    canvas.addEventListener('pointerdown', (e) => {
      const worldPt = screenToWorld(e.clientX, e.clientY);
      pointerHoverWorld = worldPt;

      if (phase === 'editor') {
        if (e.button !== 0) return;
        sound.unlock();

        if (editorTool === 'capstan') {
          const res = CC.placeCapstan(editorDraft, worldPt.x, worldPt.y);
          editorFeedback = res.message;
          if (res.placed) {
            editorDraft = res.draft;
            syncEditorPreview(res.draft);
            savedNotice = false;
            sound.playEvents([{ type: 'ratchet_click', x: worldPt.x, y: worldPt.y, intensity: 0.6 }]);
          }
          renderOverlay();
        } else if (editorTool === 'mooring') {
          const res = CC.placeMooringPost(editorDraft, worldPt.x);
          editorFeedback = null;
          editorDraft = res.draft;
          syncEditorPreview(res.draft);
          savedNotice = false;
          sound.playEvents([{ type: 'pawl_lock', x: worldPt.x, y: worldPt.y, intensity: 0.8 }]);
          renderOverlay();
        } else if (editorTool === 'eddy') {
          const res = CC.placeEddyZone(editorDraft, worldPt.x, worldPt.y);
          editorFeedback = res.message;
          if (res.placed) {
            editorDraft = res.draft;
            syncEditorPreview(res.draft);
            savedNotice = false;
            sound.playEvents([{ type: 'eddy_telegraph', x: worldPt.x, y: worldPt.y, intensity: 0.7 }]);
          }
          renderOverlay();
        } else if (editorTool === 'erase') {
          const res = CC.eraseAtPoint(editorDraft, worldPt.x, worldPt.y);
          if (res.erased) {
            editorFeedback = null;
            editorDraft = res.draft;
            syncEditorPreview(res.draft);
            savedNotice = false;
            sound.playEvents([{ type: 'land', x: worldPt.x, y: worldPt.y, intensity: 0.6 }]);
          } else {
            editorFeedback = 'Click directly on a capstan rig or eddy zone to erase it.';
          }
          renderOverlay();
        }
        return;
      }

      if (phase !== 'playing') return;
      sound.unlock();

      if (e.button === 2) {
        pointerRightDown = true;
      } else {
        pointerDown = true;
        pointerClickWorld = worldPt;
        ratchetJustPressed = true;
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      pointerHoverWorld = screenToWorld(e.clientX, e.clientY);
    });

    canvas.addEventListener('pointerup', (e) => {
      if (e.button === 2) {
        pointerRightDown = false;
      } else {
        pointerDown = false;
      }
    });

    canvas.addEventListener('pointerleave', () => {
      pointerDown = false;
      pointerRightDown = false;
      pointerHoverWorld = null;
    });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // ResizeObserver & 60fps requestAnimationFrame Loop
    function updateSize() {
      const rect = mountEl.getBoundingClientRect();
      const width = Math.max(320, Math.floor(rect.width));
      const height = Math.max(240, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      const scale = Math.min(width / CC.WORLD_WIDTH, height / CC.WORLD_HEIGHT);
      const offsetX = (width - CC.WORLD_WIDTH * scale) * 0.5;
      const offsetY = (height - CC.WORLD_HEIGHT * scale) * 0.5;

      viewport = { width, height, scale, offsetX, offsetY };
    }

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(mountEl);

    let lastTime = performance.now();

    function frame(now) {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);
      const timeSec = now / 1000;

      if (phase === 'playing') {
        const input = CC.createEmptyInput();
        input.left = keysHeld.has('KeyA') || keysHeld.has('ArrowLeft');
        input.right = keysHeld.has('KeyD') || keysHeld.has('ArrowRight');
        input.jumpHeld = keysHeld.has('Space') || keysHeld.has('KeyW') || keysHeld.has('ArrowUp');
        input.jumpJustPressed = jumpJustPressed;
        input.jumpJustReleased = jumpJustReleased;
        input.ratchetHeld =
          keysHeld.has('KeyE') ||
          keysHeld.has('KeyF') ||
          keysHeld.has('KeyJ') ||
          keysHeld.has('ShiftLeft') ||
          keysHeld.has('ShiftRight');
        input.ratchetJustPressed = ratchetJustPressed;
        input.ventHeld =
          keysHeld.has('KeyS') ||
          keysHeld.has('ArrowDown') ||
          keysHeld.has('KeyV') ||
          pointerRightDown;
        input.pointerClickWorld = pointerClickWorld;
        input.pointerHoldWorld = pointerDown ? pointerHoverWorld : null;

        jumpJustPressed = false;
        jumpJustReleased = false;
        ratchetJustPressed = false;
        pointerClickWorld = null;

        CC.stepSimulation(sim, input, dt);
        particles.emitForEvents(sim.events);
        if (sim.player.venting && sim.outcome === 'none') {
          particles.emitVentGeyser(
            sim.level.manifoldPos.x,
            sim.level.manifoldPos.y - 72,
            sim.pressure / 100,
            dt
          );
        }
        if (sim.pressure >= CC.PRESSURE_PULSE_START && sim.outcome === 'none') {
          particles.emitPressureWarningEmbers(
            sim.level.manifoldPos.x,
            sim.level.manifoldPos.y - 37,
            sim.pressure,
            dt
          );
        }
        particles.emitBargeWaterRipples(sim, dt);
        particles.update(dt);
        sound.playEvents(sim.events, sim);
        sound.updateContinuous(sim, sim.outcome === 'none');
        syncHudImmediate(sim);
        if (gameHudInstance) {
          gameHudInstance.tickVisuals(sim.pressure, sim.barge.progress, dt);
        }

        if (sim.outcome !== 'none' && sim.outcomeBeatTimer <= 0) {
          const prevBest = progress.bestTimes[sim.levelIndex];
          const isVictory = sim.outcome === 'victory';
          let nextBest = prevBest ?? null;
          let isNewBest = false;
          const runStats = CC.deriveRunStats(sim);
          const dailyRefKey = sim.level.dailyDateKey || dailyDateKey;
          const prevMultInfo = CC.computeSalvageMultiplierBreakdown(
            progress.dailyClearedDates,
            dailyRefKey
          );
          let nextDailyClearedDates = [...progress.dailyClearedDates];
          let multiplierIncreased = false;
          if (
            isVictory &&
            sim.level.isDailyChallenge &&
            sim.level.dailyDateKey &&
            !nextDailyClearedDates.includes(sim.level.dailyDateKey)
          ) {
            nextDailyClearedDates.push(sim.level.dailyDateKey);
            multiplierIncreased = true;
          }
          const nextMultInfo = CC.computeSalvageMultiplierBreakdown(
            nextDailyClearedDates,
            dailyRefKey
          );
          const activeMultInfo = multiplierIncreased ? nextMultInfo : prevMultInfo;
          const streakIncreased = nextMultInfo.streakDays > prevMultInfo.streakDays;
          const streakMultiplierIncreased =
            nextMultInfo.streakMultiplier > prevMultInfo.streakMultiplier;
          const baseReward = CC.computeRunSalvageReward(
            sim,
            runStats,
            activeMultInfo.permanentMultiplier,
            activeMultInfo.streakMultiplier
          );
          const nextLogbookStats = CC.accumulateLogbookStats(progress.logbookStats, runStats, isVictory);
          const logbookResult = CC.evaluateLogbookUnlocks(
            nextLogbookStats,
            progress.unlockedAchievements
          );
          const salvageEarned = baseReward + logbookResult.bonusScrap;

          if (isVictory) {
            if (prevBest === undefined || sim.elapsedTime < prevBest) {
              nextBest = sim.elapsedTime;
              isNewBest = true;
            }
            const nextUnlocked = sim.level.isDailyChallenge
              ? progress.highestUnlockedLevel
              : Math.min(
                  CC.LEVELS.length - 1,
                  Math.max(progress.highestUnlockedLevel, sim.levelIndex + 1)
                );
            const nextSkins = [...progress.unlockedSkins];
            if (sim.levelIndex === 0 && !nextSkins.includes('bronze')) {
              nextSkins.push('bronze');
            }
            if (sim.levelIndex === 1 && !nextSkins.includes('iron')) {
              nextSkins.push('iron');
            }
            progress = {
              highestUnlockedLevel: nextUnlocked,
              bestTimes: {
                ...progress.bestTimes,
                [sim.levelIndex]: nextBest,
              },
              unlockedSkins: nextSkins,
              selectedSkin: progress.selectedSkin,
              salvageScrap: progress.salvageScrap + salvageEarned,
              upgrades: progress.upgrades,
              logbookStats: nextLogbookStats,
              unlockedAchievements: logbookResult.allUnlocked,
              dailyClearedDates: nextDailyClearedDates,
              crestWatermark: progress.crestWatermark,
            };
            saveProgress(progress);
          } else {
            progress = {
              ...progress,
              salvageScrap: progress.salvageScrap + salvageEarned,
              logbookStats: nextLogbookStats,
              unlockedAchievements: logbookResult.allUnlocked,
              dailyClearedDates: nextDailyClearedDates,
            };
            saveProgress(progress);
          }

          runSnapshot = {
            levelIndex: sim.levelIndex,
            levelName: sim.level.name,
            outcome: sim.outcome,
            defeatReason: sim.defeatReason,
            clearTime: sim.elapsedTime,
            haulProgress: Math.round(sim.barge.progress),
            peakPressure: Math.round(sim.peakPressure),
            chainsWrapped: sim.chainsWrappedCount,
            bestTime: nextBest,
            isNewBest,
            salvageEarned,
            salvageMultiplier: activeMultInfo.totalMultiplier,
            permanentSalvageMultiplier: activeMultInfo.permanentMultiplier,
            streakMultiplier: activeMultInfo.streakMultiplier,
            dailyStreak: activeMultInfo.streakDays,
            multiplierIncreased,
            streakIncreased,
            streakMultiplierIncreased,
            newLogbookEntries: logbookResult.newlyUnlocked,
            stats: runStats,
          };

          clearInputs();
          sound.silenceLoops();
          phase = isVictory ? 'victory' : 'defeat';
          renderOverlay(true);
        }
      } else if (phase === 'title' || phase === 'editor') {
        sim.barge.bobOffset = Math.sin(timeSec * 2.1) * 4;
        sim.barge.tiltAngle = Math.cos(timeSec * 1.7) * 0.025;
        particles.emitBargeWaterRipples(sim, dt);
        particles.update(dt);
        sound.updateContinuous(sim, false);
      } else {
        sound.updateContinuous(sim, false);
      }

      const dpr = canvas.width / viewport.width;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const isMoon = sim.level.theme === 'moontide_basin';
      const waterScreenY = viewport.offsetY + sim.level.waterLevelY * viewport.scale;
      ctx.fillStyle = isMoon ? '#0E1C28' : '#BDD5DD';
      ctx.fillRect(0, 0, viewport.width, Math.max(0, waterScreenY));
      ctx.fillStyle = isMoon ? '#0C313E' : '#155160';
      ctx.fillRect(0, Math.max(0, waterScreenY), viewport.width, viewport.height);

      ctx.save();
      ctx.translate(viewport.offsetX, viewport.offsetY);
      ctx.scale(viewport.scale, viewport.scale);
      CC.renderScene(ctx, sim, particles, {
        hoverWorld: pointerHoverWorld,
        isTitleScreen: phase === 'title' || phase === 'editor',
        timeNow: timeSec,
        capstanSkin: CC.getCapstanSkin(progress.selectedSkin),
        editorOverlay:
          phase === 'editor'
            ? {
                tool: editorTool,
                draft: editorDraft,
              }
            : null,
      });
      ctx.restore();

      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
})();
