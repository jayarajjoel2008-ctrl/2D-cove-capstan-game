(() => {
  const CC = (window.CoveCapstan = window.CoveCapstan || {});

  const MAX_EDITOR_CAPSTANS = 6;
  const MAX_EDITOR_EDDIES = 5;
  const MIN_MOORING_DOCK_X = 480;
  const MAX_MOORING_DOCK_X = 1160;
  const MOORING_TARGET_OFFSET = 82;

  const RIG_LABELS = ['Rig A', 'Rig B', 'Rig C', 'Rig D', 'Rig E', 'Rig F'];

  function createDraftFromTemplate(templateIndex, customName) {
    const levels = CC.LEVELS;
    const safeIdx = Math.max(0, Math.min(levels.length - 1, templateIndex));
    const base = levels[safeIdx];

    return {
      name: (customName && customName.trim()) || 'Custom Cove',
      templateIndex: safeIdx,
      theme: base.theme,
      tideTimeLimit: base.tideTimeLimit,
      platforms: base.platforms.map((p) => ({ ...p })),
      capstans: base.capstans.map((c) => ({ ...c })),
      eddies: base.eddies.map((e) => ({ ...e })),
      bargeStartX: base.bargeStartX,
      mooringPostX: base.bargeTargetX + MOORING_TARGET_OFFSET,
      waterLevelY: base.waterLevelY,
      playerSpawn: { ...base.playerSpawn },
      manifoldPos: { ...base.manifoldPos },
    };
  }

  function snapCapstanToPlatform(platforms, wx, wy) {
    let best = null;
    let bestScore = Infinity;

    for (const plat of platforms) {
      const margin = Math.min(34, plat.width * 0.28);
      const minX = plat.x + margin;
      const maxX = plat.x + plat.width - margin;
      if (maxX < minX) continue;

      if (wx < plat.x - 24 || wx > plat.x + plat.width + 24) continue;
      const dy = Math.abs(wy - (plat.y - 18));
      if (dy > 86) continue;

      const clampedX = Math.round(Math.max(minX, Math.min(maxX, wx)));
      const dx = Math.abs(wx - clampedX);
      const score = dy + dx * 0.6;
      if (score < bestScore) {
        bestScore = score;
        best = { x: clampedX, y: plat.y, platformId: plat.id };
      }
    }

    return best;
  }

  function relinkEddies(capstans, eddies) {
    return eddies.map((eddy, idx) => {
      let closestId = '';
      let closestDist = eddy.radius + 26;
      for (const cap of capstans) {
        const dist = Math.hypot(cap.x - eddy.x, cap.y - 12 - eddy.y);
        if (dist < closestDist) {
          closestDist = dist;
          closestId = cap.id;
        }
      }
      return {
        ...eddy,
        targetCapstanId: closestId,
        initialDelay: Number((4.0 + idx * 5.2).toFixed(1)),
      };
    });
  }

  function placeCapstan(draft, wx, wy) {
    const snap = snapCapstanToPlatform(draft.platforms, wx, wy);
    if (!snap) {
      return {
        draft,
        placed: false,
        message: 'Click directly on a pier, catwalk, or basalt ledge to place a capstan rig.',
      };
    }

    if (
      Math.abs(snap.x - draft.manifoldPos.x) < 62 &&
      Math.abs(snap.y - draft.manifoldPos.y) < 36
    ) {
      return {
        draft,
        placed: false,
        message: 'Keep clear of the central pressure manifold.',
      };
    }

    const existingIdx = draft.capstans.findIndex(
      (c) => Math.abs(c.x - snap.x) < 58 && Math.abs(c.y - snap.y) < 24
    );

    let nextCapstans;
    if (existingIdx >= 0) {
      nextCapstans = draft.capstans.map((c, idx) =>
        idx === existingIdx ? { ...c, x: snap.x, y: snap.y } : c
      );
    } else {
      if (draft.capstans.length >= MAX_EDITOR_CAPSTANS) {
        return {
          draft,
          placed: false,
          message: `Maximum of ${MAX_EDITOR_CAPSTANS} capstan rigs reached.`,
        };
      }
      const label = RIG_LABELS[draft.capstans.length] ?? `Rig ${draft.capstans.length + 1}`;
      const id = `custom-capstan-${Date.now()}-${draft.capstans.length}`;
      nextCapstans = [
        ...draft.capstans,
        {
          id,
          label,
          x: snap.x,
          y: snap.y,
          maxWraps: 4,
          haulRate: 13.0,
        },
      ];
    }

    const relinkedEddies = relinkEddies(nextCapstans, draft.eddies);
    return {
      draft: {
        ...draft,
        capstans: nextCapstans,
        eddies: relinkedEddies,
      },
      placed: true,
      message: null,
    };
  }

  function clampMooringPostX(draft, wx) {
    const minX = Math.max(MIN_MOORING_DOCK_X, draft.bargeStartX + 260);
    return Math.round(Math.max(minX, Math.min(MAX_MOORING_DOCK_X, wx)));
  }

  function placeMooringPost(draft, wx) {
    const nextX = clampMooringPostX(draft, wx);
    return {
      draft: {
        ...draft,
        mooringPostX: nextX,
      },
      placed: true,
    };
  }

  function placeEddyZone(draft, wx, wy) {
    const clampedX = Math.round(Math.max(115, Math.min(CC.WORLD_WIDTH - 115, wx)));
    const clampedY = Math.round(Math.max(220, Math.min(draft.waterLevelY - 24, wy)));

    const existingIdx = draft.eddies.findIndex(
      (e) => Math.hypot(e.x - clampedX, e.y - clampedY) < 48
    );

    let nextEddies;
    if (existingIdx >= 0) {
      nextEddies = draft.eddies.map((e, idx) =>
        idx === existingIdx ? { ...e, x: clampedX, y: clampedY } : e
      );
    } else {
      if (draft.eddies.length >= MAX_EDITOR_EDDIES) {
        return {
          draft,
          placed: false,
          message: `Maximum of ${MAX_EDITOR_EDDIES} eddy zones reached.`,
        };
      }
      const id = `custom-eddy-${Date.now()}-${draft.eddies.length}`;
      nextEddies = [
        ...draft.eddies,
        {
          id,
          targetCapstanId: '',
          x: clampedX,
          y: clampedY,
          radius: 88,
          initialDelay: 4.0 + draft.eddies.length * 5.2,
          telegraphDuration: 1.8,
          activeDuration: 4.6,
          cooldownDuration: 8.5,
        },
      ];
    }

    return {
      draft: {
        ...draft,
        eddies: relinkEddies(draft.capstans, nextEddies),
      },
      placed: true,
      message: null,
    };
  }

  function eraseAtPoint(draft, wx, wy) {
    const capIdx = draft.capstans.findIndex(
      (c) => Math.hypot(c.x - wx, c.y - 24 - wy) <= 46
    );
    if (capIdx >= 0) {
      const nextCapstans = draft.capstans.filter((_, i) => i !== capIdx);
      return {
        draft: {
          ...draft,
          capstans: nextCapstans,
          eddies: relinkEddies(nextCapstans, draft.eddies),
        },
        erased: 'capstan',
      };
    }

    const eddyIdx = draft.eddies.findIndex(
      (e) => Math.hypot(e.x - wx, e.y - wy) <= e.radius * 0.85
    );
    if (eddyIdx >= 0) {
      const nextEddies = draft.eddies.filter((_, i) => i !== eddyIdx);
      return {
        draft: {
          ...draft,
          eddies: relinkEddies(draft.capstans, nextEddies),
        },
        erased: 'eddy',
      };
    }

    return { draft, erased: null };
  }

  function validateCustomLevel(draft) {
    if (draft.capstans.length < 1) {
      return {
        valid: false,
        reason: 'Place at least 1 capstan rig on a pier or basalt ledge to haul the barge.',
      };
    }
    const bargeTargetX = draft.mooringPostX - MOORING_TARGET_OFFSET;
    if (bargeTargetX < draft.bargeStartX + 160) {
      return {
        valid: false,
        reason: 'Place the mooring post further right to give the barge room to haul.',
      };
    }
    return { valid: true, reason: null };
  }

  function compileDraftToLevelConfig(draft) {
    const hasEddies = draft.eddies.length > 0;
    const bargeTargetX = clampMooringPostX(draft, draft.mooringPostX) - MOORING_TARGET_OFFSET;
    const normalizedCapstans = draft.capstans.map((c, idx) => ({
      ...c,
      label: c.label || RIG_LABELS[idx] || `Rig ${idx + 1}`,
    }));
    const normalizedEddies = relinkEddies(normalizedCapstans, draft.eddies);

    return {
      index: 2,
      id: 'custom-tidepool-level',
      name: draft.name.trim() || 'Custom Cove',
      subtitle: hasEddies
        ? `${normalizedCapstans.length}-Node Eddy Stage`
        : `${normalizedCapstans.length}-Node Capstan Stage`,
      theme: draft.theme,
      worldWidth: CC.WORLD_WIDTH,
      worldHeight: CC.WORLD_HEIGHT,
      waterLevelY: draft.waterLevelY,
      playerSpawn: { ...draft.playerSpawn },
      manifoldPos: { ...draft.manifoldPos },
      bargeStartX: draft.bargeStartX,
      bargeTargetX,
      platforms: draft.platforms.map((p) => ({ ...p })),
      capstans: normalizedCapstans,
      eddies: normalizedEddies,
      currentCalmDuration: hasEddies ? 6.5 : 7.5,
      currentTelegraphDuration: 1.5,
      currentSurgeDuration: hasEddies ? 4.0 : 3.6,
      calmDriftRate: hasEddies ? 0.85 : 0.7,
      surgeDriftRate: hasEddies ? 4.4 : 3.8,
      pawlHoldMultiplier: 0.25,
      pressureRiseCalm: 13.8,
      pressureRiseSurge: 33.0,
      pressureNaturalDecay: 13.0,
      pressureVentDecay: 35.0,
      ventSlipRate: 2.3,
      loadTransferRelief: 19,
      tideTimeLimit: draft.tideTimeLimit,
    };
  }

  CC.MAX_EDITOR_CAPSTANS = MAX_EDITOR_CAPSTANS;
  CC.MAX_EDITOR_EDDIES = MAX_EDITOR_EDDIES;
  CC.MIN_MOORING_DOCK_X = MIN_MOORING_DOCK_X;
  CC.MAX_MOORING_DOCK_X = MAX_MOORING_DOCK_X;
  CC.MOORING_TARGET_OFFSET = MOORING_TARGET_OFFSET;
  CC.createDraftFromTemplate = createDraftFromTemplate;
  CC.snapCapstanToPlatform = snapCapstanToPlatform;
  CC.relinkEddies = relinkEddies;
  CC.placeCapstan = placeCapstan;
  CC.clampMooringPostX = clampMooringPostX;
  CC.placeMooringPost = placeMooringPost;
  CC.placeEddyZone = placeEddyZone;
  CC.eraseAtPoint = eraseAtPoint;
  CC.validateCustomLevel = validateCustomLevel;
  CC.compileDraftToLevelConfig = compileDraftToLevelConfig;
})();
