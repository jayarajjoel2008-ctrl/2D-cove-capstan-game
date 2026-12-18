(() => {
  const CC = (window.CoveCapstan = window.CoveCapstan || {});

  const PLAYER_WIDTH = 30;
  const PLAYER_HEIGHT = 44;
  const GRAVITY = 1480;
  const MOVE_SPEED = 325;
  const GROUND_ACCEL = 2600;
  const AIR_ACCEL = 1700;
  const JUMP_VELOCITY = -600;
  const COYOTE_TIME = 0.12;
  const JUMP_BUFFER_TIME = 0.12;
  const CAPSTAN_INTERACT_RADIUS_X = 76;
  const CAPSTAN_INTERACT_RADIUS_Y = 58;
  const WRAP_SPEED = 1.45;
  const REDLINE_GRACE = 0.45;
  const OUTCOME_BEAT_DURATION = 0.5;

  function createEmptyInput() {
    return {
      left: false,
      right: false,
      jumpHeld: false,
      jumpJustPressed: false,
      jumpJustReleased: false,
      ratchetHeld: false,
      ratchetJustPressed: false,
      ventHeld: false,
      pointerClickWorld: null,
      pointerHoldWorld: null,
    };
  }

  function createInitialState(levelOrIndex, upgradeLevels) {
    const level =
      typeof levelOrIndex === 'number' ? CC.getLevelConfig(levelOrIndex) : levelOrIndex;
    const modifiers =
      typeof CC.computeUpgradeModifiers === 'function'
        ? CC.computeUpgradeModifiers(upgradeLevels)
        : { ventDecayMult: 1, wrapSpeedMult: 1, pressureRiseMult: 1, haulRateMult: 1 };

    const capstans = level.capstans.map((c) => ({
      id: c.id,
      label: c.label,
      x: c.x,
      y: c.y,
      wraps: 0,
      maxWraps: c.maxWraps,
      haulRate: c.haulRate,
      locked: false,
      drumAngle: 0,
      ratchetPulse: 0,
      chainStrain: 0,
      blockedByEddy: false,
      sparkTimer: 0,
    }));

    const eddies = level.eddies.map((e) => ({
      id: e.id,
      targetCapstanId: e.targetCapstanId,
      x: e.x,
      y: e.y,
      radius: e.radius,
      phase: 'dormant',
      timer: e.initialDelay,
      phaseDuration: e.initialDelay,
      swirlAngle: 0,
      intensity: 0,
    }));

    return {
      levelIndex: level.index,
      level,
      modifiers,
      elapsedTime: 0,
      tideRemaining: level.tideTimeLimit,
      player: {
        x: level.playerSpawn.x,
        y: level.playerSpawn.y,
        vx: 0,
        vy: 0,
        width: PLAYER_WIDTH,
        height: PLAYER_HEIGHT,
        facing: 1,
        grounded: false,
        coyoteTimer: 0,
        jumpBufferTimer: 0,
        walkDistance: 0,
        scaleX: 1,
        scaleY: 1,
        ratchetingNodeId: null,
        venting: false,
        hurtFlashTimer: 0,
        invulnTimer: 0,
        clickTarget: null,
        clickCapstanId: null,
      },
      barge: {
        progress: 0,
        x: level.bargeStartX,
        bobOffset: 0,
        tiltAngle: 0,
        haulVelocity: 0,
      },
      capstans,
      eddies,
      activeCapstanId: null,
      pressure: 0,
      pressureSpring:
        typeof CC.createPressureSpring === 'function'
          ? CC.createPressureSpring(0)
          : { value: 0, velocity: 0 },
      peakPressure: 0,
      redlineGraceTimer: 0,
      currentPhase: 'calm',
      currentTimer: level.currentCalmDuration,
      currentStrength: 0,
      currentRngState: level.currentSeed ?? 1337,
      currentDriftMult: 1,
      currentSurgeIntensity: 1,
      weather: {
        phase: 'clear',
        timer: level.theme === 'moontide_basin' ? 5.5 : 7.5,
        phaseDuration: level.theme === 'moontide_basin' ? 5.5 : 7.5,
        intensity: 0,
        sweepProgress: 0,
        windTilt: -0.26,
        flashAlpha: 0,
        nextFlashTimer: 3.8,
        peakTransitionTimer: 0,
      },
      chainsWrappedCount: 0,
      hitstopTimer: 0,
      cameraTrauma: 0,
      outcome: 'none',
      defeatReason: null,
      outcomeBeatTimer: 0,
      pressureWarnCooldown: 0,
      ventBurstCooldown: 0,
      chainAlarmCooldown: 0,
      dockSlamCooldown: 0,
      stats: {
        redlineDuration: 0,
        cautionDuration: 0,
        safeDuration: 0,
        pressureIntegral: 0,
        ventDuration: 0,
        ratchetDuration: 0,
        totalHaulGained: 0,
        totalDriftLost: 0,
        loadTransfers: 0,
        capstanSpins: 0,
        redlineSaves: 0,
        inRedlineCrisis: false,
      },
      events: [],
    };
  }

  function findNearbyCapstan(state) {
    const px = state.player.x;
    const py = state.player.y;
    let best = null;
    let bestDist = Infinity;

    for (const cap of state.capstans) {
      const dx = Math.abs(px - cap.x);
      const dy = Math.abs(py - cap.y);
      if (dx <= CAPSTAN_INTERACT_RADIUS_X && dy <= CAPSTAN_INTERACT_RADIUS_Y) {
        const dist = dx + dy;
        if (dist < bestDist) {
          bestDist = dist;
          best = cap;
        }
      }
    }
    return best;
  }

  function findCapstanAtPoint(state, wx, wy) {
    for (const cap of state.capstans) {
      const dx = wx - cap.x;
      const dy = wy - (cap.y - 26);
      if (dx * dx + dy * dy <= 58 * 58) {
        return cap;
      }
    }
    return null;
  }

  function isNearManifold(state, wx, wy) {
    const dx = wx - state.level.manifoldPos.x;
    const dy = wy - (state.level.manifoldPos.y - 34);
    return dx * dx + dy * dy <= 54 * 54;
  }

  function nextCurrentRand(state) {
    if (typeof CC.nextSeededRandom === 'function') {
      const res = CC.nextSeededRandom(state.currentRngState >>> 0);
      state.currentRngState = res.nextState;
      return res.value;
    }
    return Math.random();
  }

  function updateCurrentCycle(state, dt, events) {
    state.currentTimer -= dt;
    const lvl = state.level;

    if (state.currentTimer <= 0) {
      if (state.currentPhase === 'calm') {
        state.currentPhase = 'telegraph';
        if (lvl.randomizedCurrents) {
          state.currentTimer = Number((1.0 + nextCurrentRand(state) * 1.1).toFixed(2));
          state.currentDriftMult = Number((0.82 + nextCurrentRand(state) * 0.65).toFixed(2));
          state.currentSurgeIntensity = Number((0.85 + nextCurrentRand(state) * 0.35).toFixed(2));
        } else {
          state.currentTimer = lvl.currentTelegraphDuration;
          state.currentDriftMult = 1;
          state.currentSurgeIntensity = 1;
        }
        events.push({
          type: 'current_telegraph',
          x: state.barge.x,
          y: lvl.waterLevelY,
          intensity: 0.6,
        });
      } else if (state.currentPhase === 'telegraph') {
        state.currentPhase = 'surge';
        if (lvl.randomizedCurrents) {
          state.currentTimer = Number((2.6 + nextCurrentRand(state) * 2.8).toFixed(2));
        } else {
          state.currentTimer = lvl.currentSurgeDuration;
        }
        events.push({
          type: 'current_surge',
          x: state.barge.x,
          y: lvl.waterLevelY,
          intensity: state.currentSurgeIntensity,
        });
      } else {
        state.currentPhase = 'calm';
        if (lvl.randomizedCurrents) {
          state.currentTimer = Number((3.4 + nextCurrentRand(state) * 4.2).toFixed(2));
          state.currentDriftMult = Number((0.75 + nextCurrentRand(state) * 0.5).toFixed(2));
          state.currentSurgeIntensity = 1;
        } else {
          state.currentTimer = lvl.currentCalmDuration;
          state.currentDriftMult = 1;
          state.currentSurgeIntensity = 1;
        }
        events.push({
          type: 'current_calm',
          x: state.barge.x,
          y: lvl.waterLevelY,
          intensity: 0.45,
        });
      }
    }

    const targetStrength =
      state.currentPhase === 'surge'
        ? state.currentSurgeIntensity
        : state.currentPhase === 'telegraph'
          ? 0.45
          : 0.12;
    state.currentStrength += (targetStrength - state.currentStrength) * Math.min(1, dt * 4.5);
  }

  function updateWeatherCycle(state, dt, events) {
    const w = state.weather;
    if (!w) return;
    w.timer -= dt;
    w.flashAlpha = Math.max(0, w.flashAlpha - dt * 2.4);
    w.peakTransitionTimer = Math.max(0, (w.peakTransitionTimer || 0) - dt);

    if (w.timer <= 0) {
      if (w.phase === 'clear') {
        w.phase = 'squall_in';
        w.phaseDuration = 3.2;
        w.timer = 3.2;
        w.peakTransitionTimer = 2.8;
        if (Array.isArray(events) && state.outcome === 'none') {
          events.push({
            type: 'weather_squall_transition',
            kind: 'onset',
            x: CC.WORLD_WIDTH * 0.5,
            y: state.level.waterLevelY,
            intensity: 0.72,
          });
        }
      } else if (w.phase === 'squall_in') {
        w.phase = 'rain';
        w.phaseDuration = 8.5;
        w.timer = 8.5;
        w.nextFlashTimer = 1.6;
        w.peakTransitionTimer = 4.2;
        if (Array.isArray(events) && state.outcome === 'none') {
          events.push({
            type: 'weather_squall_transition',
            kind: 'peak_shift',
            x: CC.WORLD_WIDTH * 0.5,
            y: state.level.waterLevelY,
            intensity: 0.94,
          });
        }
      } else if (w.phase === 'rain') {
        w.phase = 'squall_out';
        w.phaseDuration = 3.4;
        w.timer = 3.4;
        w.peakTransitionTimer = 2.4;
        if (Array.isArray(events) && state.outcome === 'none') {
          events.push({
            type: 'weather_squall_transition',
            kind: 'dissipate',
            x: CC.WORLD_WIDTH * 0.5,
            y: state.level.waterLevelY,
            intensity: 0.58,
          });
        }
      } else {
        w.phase = 'clear';
        w.phaseDuration = 8.5;
        w.timer = 8.5;
        w.peakTransitionTimer = 0;
      }
    }

    const frac = 1 - Math.max(0, Math.min(1, w.timer / Math.max(0.1, w.phaseDuration)));
    let targetIntensity = 0;
    if (w.phase === 'squall_in') {
      w.sweepProgress = frac * 0.5;
      targetIntensity = Math.min(1, frac * 1.15);
    } else if (w.phase === 'rain') {
      w.sweepProgress = 0.5;
      targetIntensity = 0.92 + 0.08 * Math.sin(state.elapsedTime * 1.7);
      w.nextFlashTimer -= dt;
      if (w.nextFlashTimer <= 0) {
        w.flashAlpha = 0.15;
        w.nextFlashTimer = 3.4 + (Math.sin(state.elapsedTime * 7.3) * 0.5 + 0.5) * 3.0;
      }
    } else if (w.phase === 'squall_out') {
      w.sweepProgress = 0.5 + frac * 0.5;
      targetIntensity = Math.max(0, 1 - frac);
    } else {
      w.sweepProgress = 0;
      targetIntensity = 0;
    }

    w.intensity += (targetIntensity - w.intensity) * Math.min(1, dt * 3.5);
    w.windTilt = -0.25 - w.intensity * 0.09 - Math.sin(state.elapsedTime * 0.9) * 0.04;
  }

  function isPeakSquallTransition(state) {
    const w = state.weather;
    if (!w) return false;
    return (
      (w.peakTransitionTimer || 0) > 0 ||
      (w.phase === 'squall_in' && w.intensity >= 0.45) ||
      (w.phase === 'rain' && w.intensity >= 0.7) ||
      (w.phase === 'squall_out' && w.intensity >= 0.55)
    );
  }

  function detectBargeDockSlam(state, prevProgress, prevBobOffset, dt, events) {
    if ((state.dockSlamCooldown || 0) > 0) return;
    if (!isPeakSquallTransition(state)) return;

    const lvl = state.level;
    const barge = state.barge;
    const safeDt = Math.max(0.001, dt);
    const bobSpeed = Math.abs((barge.bobOffset || 0) - prevBobOffset) / safeDt;
    const vel = barge.haulVelocity || 0;
    const weatherAmt = state.weather ? state.weather.intensity || 0.6 : 0.6;
    const sternX = barge.x - 66;
    const bowX = barge.x + 66;

    let impact = null;

    // 1. Stern slamming against west pier / seawall terminus
    const sternEdgeDrop = prevProgress > 0 && barge.progress === 0 && (prevProgress - barge.progress) / safeDt >= 1.4;
    if (barge.progress <= 1.8 && (sternEdgeDrop || (vel <= -2.2 && Math.abs(barge.bobOffset) >= 2.8))) {
      impact = { x: sternX, side: 'stern' };
    }

    // 2. Bow slamming into east harbor mooring dock
    if (!impact && barge.progress >= 96.5 && (vel >= 3.2 || barge.progress >= 100 || Math.abs(barge.bobOffset) >= 3.2)) {
      impact = { x: Math.min(lvl.bargeTargetX + 80, bowX), side: 'bow' };
    }

    // 3. Storm heave slam near coastal pier ledge docks
    if (!impact && Array.isArray(lvl.platforms) && (Math.abs(barge.bobOffset) >= 3.5 || bobSpeed >= 15 || Math.abs(vel) >= 3.2)) {
      for (const plat of lvl.platforms) {
        if (plat.kind !== 'pier' || plat.y < lvl.waterLevelY - 135) continue;
        const dockEdges = [plat.x, plat.x + plat.width];
        for (const edgeX of dockEdges) {
          if (Math.abs(bowX - edgeX) <= 44) {
            impact = { x: (bowX + edgeX) * 0.5, side: 'bow' };
            break;
          }
          if (Math.abs(sternX - edgeX) <= 44) {
            impact = { x: (sternX + edgeX) * 0.5, side: 'stern' };
            break;
          }
        }
        if (impact) break;
      }
    }

    if (!impact) return;

    state.dockSlamCooldown = 0.55;
    const slamIntensity = Math.max(
      0.45,
      Math.min(1, 0.42 + weatherAmt * 0.38 + Math.min(0.24, Math.abs(vel) / 22))
    );
    state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.14 * slamIntensity);
    events.push({
      type: 'barge_dock_slam',
      x: Math.round(impact.x),
      y: lvl.waterLevelY + 6,
      side: impact.side,
      intensity: Number(slamIntensity.toFixed(2)),
      isMoon: lvl.theme === 'moontide_basin',
    });
  }

  function updateEddies(state, dt, events) {
    const configs = state.level.eddies;
    for (const cap of state.capstans) {
      cap.blockedByEddy = false;
    }

    for (let i = 0; i < state.eddies.length; i++) {
      const eddy = state.eddies[i];
      const cfg = configs[i];
      eddy.timer -= dt;
      eddy.swirlAngle += dt * (eddy.phase === 'active' ? 6.2 : eddy.phase === 'telegraph' ? 3.0 : 0.8);

      if (eddy.timer <= 0) {
        if (eddy.phase === 'dormant') {
          eddy.phase = 'telegraph';
          eddy.timer = cfg.telegraphDuration;
          eddy.phaseDuration = cfg.telegraphDuration;
          events.push({ type: 'eddy_telegraph', x: eddy.x, y: eddy.y, intensity: 0.7 });
        } else if (eddy.phase === 'telegraph') {
          eddy.phase = 'active';
          eddy.timer = cfg.activeDuration;
          eddy.phaseDuration = cfg.activeDuration;
          events.push({ type: 'eddy_active', x: eddy.x, y: eddy.y, intensity: 1 });
        } else {
          eddy.phase = 'dormant';
          eddy.timer = cfg.cooldownDuration;
          eddy.phaseDuration = cfg.cooldownDuration;
        }
      }

      const targetIntensity =
        eddy.phase === 'active' ? 1 : eddy.phase === 'telegraph' ? 0.45 : 0;
      eddy.intensity += (targetIntensity - eddy.intensity) * Math.min(1, dt * 6);

      if (eddy.phase === 'active') {
        const targetCap = state.capstans.find((c) => c.id === eddy.targetCapstanId);
        if (targetCap) {
          targetCap.blockedByEddy = true;
        }

        const p = state.player;
        const pcx = p.x;
        const pcy = p.y - p.height * 0.5;
        const dx = pcx - eddy.x;
        const dy = pcy - eddy.y;
        const dist = Math.hypot(dx, dy);
        if (dist < eddy.radius * 0.78 && p.invulnTimer <= 0) {
          const pushDir = p.x < state.level.worldWidth * 0.5 ? 1 : -1;
          p.vx = pushDir * 370;
          p.vy = -340;
          p.grounded = false;
          p.hurtFlashTimer = 0.25;
          p.invulnTimer = 0.85;
          p.ratchetingNodeId = null;
          p.clickCapstanId = null;
          p.clickTarget = null;
          state.pressure = Math.min(100, state.pressure + 10);
          state.peakPressure = Math.max(state.peakPressure, state.pressure);
          state.hitstopTimer = Math.max(state.hitstopTimer, 0.045);
          state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.42);
          events.push({ type: 'eddy_hit', x: pcx, y: pcy, intensity: 1 });
        }
      }
    }
  }

  function resolvePlatforms(state, prevY, events) {
    const p = state.player;
    const halfW = p.width * 0.5;
    const wasGrounded = p.grounded;
    let landed = false;

    if (p.vy >= 0) {
      for (const plat of state.level.platforms) {
        const withinX = p.x + halfW > plat.x + 2 && p.x - halfW < plat.x + plat.width - 2;
        if (!withinX) continue;

        const crossedTop = prevY <= plat.y + 8 && p.y >= plat.y;
        if (crossedTop) {
          p.y = plat.y;
          if (!wasGrounded && p.vy > 120) {
            p.scaleX = 1.22;
            p.scaleY = 0.78;
            events.push({
              type: 'land',
              x: p.x,
              y: p.y,
              intensity: Math.min(1, p.vy / 620),
            });
          }
          p.vy = 0;
          p.grounded = true;
          landed = true;
          break;
        }
      }
    }

    for (const plat of state.level.platforms) {
      if (plat.oneWay) continue;
      const pTop = p.y - p.height;
      const pBottom = p.y - 4;
      const platBottom = plat.y + plat.height;
      const verticalOverlap = pBottom > plat.y + 6 && pTop < platBottom;
      if (!verticalOverlap) continue;

      if (p.x + halfW > plat.x && p.x - halfW < plat.x + plat.width) {
        const distLeft = Math.abs(p.x + halfW - plat.x);
        const distRight = Math.abs(p.x - halfW - (plat.x + plat.width));
        if (distLeft < distRight) {
          p.x = plat.x - halfW;
          if (p.vx > 0) p.vx = 0;
        } else {
          p.x = plat.x + plat.width + halfW;
          if (p.vx < 0) p.vx = 0;
        }
      }
    }

    if (!landed) {
      p.grounded = false;
    }

    const minX = 56;
    const maxX = state.level.worldWidth - 56;
    if (p.x < minX) {
      p.x = minX;
      p.vx = Math.max(0, p.vx);
    } else if (p.x > maxX) {
      p.x = maxX;
      p.vx = Math.min(0, p.vx);
    }

    if (p.y > state.level.waterLevelY + 18) {
      p.y = state.level.waterLevelY + 14;
      p.vy = -610;
      p.grounded = false;
      p.scaleX = 0.84;
      p.scaleY = 1.2;
      events.push({ type: 'land', x: p.x, y: state.level.waterLevelY, intensity: 0.9 });
    }
  }

  function findPlatformUnder(platforms, x, y) {
    for (const plat of platforms) {
      if (x >= plat.x && x <= plat.x + plat.width && Math.abs(plat.y - y) <= 22) {
        return plat;
      }
    }
    return null;
  }

  function stepSimulation(state, input, rawDt) {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    const events = [];
    state.events = events;

    state.cameraTrauma = Math.max(0, state.cameraTrauma - dt * 1.85);
    state.player.hurtFlashTimer = Math.max(0, state.player.hurtFlashTimer - dt);
    state.player.invulnTimer = Math.max(0, state.player.invulnTimer - dt);
    state.pressureWarnCooldown = Math.max(0, state.pressureWarnCooldown - dt);
    state.ventBurstCooldown = Math.max(0, state.ventBurstCooldown - dt);
    state.chainAlarmCooldown = Math.max(0, state.chainAlarmCooldown - dt);
    state.dockSlamCooldown = Math.max(0, (state.dockSlamCooldown || 0) - dt);

    for (const cap of state.capstans) {
      cap.ratchetPulse = Math.max(0, cap.ratchetPulse - dt * 4.5);
    }

    const spring = Math.min(1, dt * 14);
    state.player.scaleX += (1 - state.player.scaleX) * spring;
    state.player.scaleY += (1 - state.player.scaleY) * spring;

    if (state.pressureSpring && typeof CC.stepPressureSpring === 'function') {
      CC.stepPressureSpring(state.pressureSpring, state.pressure, dt);
    }

    if (state.outcome !== 'none') {
      state.outcomeBeatTimer = Math.max(0, state.outcomeBeatTimer - dt);
      return;
    }

    if (state.hitstopTimer > 0) {
      state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
      return;
    }

    state.elapsedTime += dt;
    state.stats.pressureIntegral += state.pressure * dt;
    if (state.pressure >= 82) {
      state.stats.redlineDuration += dt;
    } else if (state.pressure >= 58) {
      state.stats.cautionDuration += dt;
    } else {
      state.stats.safeDuration += dt;
    }

    if (state.tideRemaining !== null) {
      state.tideRemaining = Math.max(0, state.tideRemaining - dt);
      if (state.tideRemaining <= 0) {
        state.outcome = 'defeat';
        state.defeatReason = 'tide_blocked';
        state.outcomeBeatTimer = OUTCOME_BEAT_DURATION;
        state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.5);
        events.push({
          type: 'defeat',
          x: state.barge.x,
          y: state.level.waterLevelY,
          intensity: 1,
        });
        return;
      }
    }

    const p = state.player;
    const lvl = state.level;

    let pointerVenting = false;
    if (input.pointerClickWorld) {
      const clickedCap = findCapstanAtPoint(state, input.pointerClickWorld.x, input.pointerClickWorld.y);
      if (clickedCap) {
        p.clickCapstanId = clickedCap.id;
        p.clickTarget = { x: clickedCap.x, y: clickedCap.y };
      } else if (isNearManifold(state, input.pointerClickWorld.x, input.pointerClickWorld.y)) {
        pointerVenting = true;
        p.clickCapstanId = null;
        p.clickTarget = null;
      } else {
        p.clickCapstanId = null;
        p.clickTarget = { x: input.pointerClickWorld.x, y: input.pointerClickWorld.y };
      }
    }

    if (
      input.pointerHoldWorld &&
      isNearManifold(state, input.pointerHoldWorld.x, input.pointerHoldWorld.y)
    ) {
      pointerVenting = true;
    }

    if (input.left || input.right || input.jumpJustPressed) {
      p.clickTarget = null;
      p.clickCapstanId = null;
    }

    let moveDir = 0;
    if (input.left) moveDir -= 1;
    if (input.right) moveDir += 1;

    let autoJump = false;
    let pointerRatcheting = false;

    if (moveDir === 0 && p.clickTarget) {
      const dx = p.clickTarget.x - p.x;
      const dy = p.clickTarget.y - p.y;
      if (Math.abs(dx) > 18) {
        moveDir = dx > 0 ? 1 : -1;
        if (p.grounded && (dy < -24 || Math.abs(dx) > 140)) {
          const aheadPlatform = findPlatformUnder(lvl.platforms, p.x + moveDir * 36, p.y + 8);
          if (dy < -24 || !aheadPlatform) {
            autoJump = true;
          }
        }
      } else {
        if (p.clickCapstanId) {
          pointerRatcheting = true;
        } else {
          p.clickTarget = null;
        }
      }
    }

    const nearbyCapstan = findNearbyCapstan(state);
    if (
      input.pointerHoldWorld &&
      nearbyCapstan &&
      findCapstanAtPoint(state, input.pointerHoldWorld.x, input.pointerHoldWorld.y)?.id ===
        nearbyCapstan.id
    ) {
      pointerRatcheting = true;
    }

    if (p.grounded) {
      p.coyoteTimer = COYOTE_TIME;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    if (input.jumpJustPressed || autoJump) {
      p.jumpBufferTimer = JUMP_BUFFER_TIME;
    } else {
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    }

    const accel = p.grounded ? GROUND_ACCEL : AIR_ACCEL;
    const targetVx = moveDir * MOVE_SPEED;
    if (p.vx < targetVx) {
      p.vx = Math.min(targetVx, p.vx + accel * dt);
    } else if (p.vx > targetVx) {
      p.vx = Math.max(targetVx, p.vx - accel * dt);
    }

    if (moveDir !== 0) {
      p.facing = moveDir > 0 ? 1 : -1;
    }

    if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
      p.vy = JUMP_VELOCITY;
      p.grounded = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      p.scaleX = 0.85;
      p.scaleY = 1.18;
      events.push({ type: 'jump', x: p.x, y: p.y, intensity: 0.7 });
    }

    if (input.jumpJustReleased && p.vy < -140) {
      p.vy *= 0.48;
    }

    const prevY = p.y;
    p.vy = Math.min(920, p.vy + GRAVITY * dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    if (p.grounded && Math.abs(p.vx) > 10) {
      p.walkDistance += Math.abs(p.vx) * dt;
    }

    resolvePlatforms(state, prevY, events);

    updateCurrentCycle(state, dt, events);
    updateWeatherCycle(state, dt, events);
    updateEddies(state, dt, events);

    const prevBargeProgress = state.barge.progress;
    const prevBargeBob = state.barge.bobOffset || 0;
    const activeNearby = findNearbyCapstan(state);
    const wantsVent = input.ventHeld || pointerVenting;
    const wantsRatchet =
      !wantsVent &&
      (input.ratchetHeld || input.ratchetJustPressed || pointerRatcheting) &&
      activeNearby !== null &&
      !activeNearby.blockedByEddy;

    p.ratchetingNodeId = null;
    p.venting = wantsVent && state.pressure > 0.5;
    if (p.venting) {
      state.stats.ventDuration += dt;
    }

    let hauledThisFrame = false;

    if (wantsRatchet && activeNearby) {
      if (state.activeCapstanId !== null && state.activeCapstanId !== activeNearby.id) {
        for (const other of state.capstans) {
          if (other.id !== activeNearby.id) {
            other.wraps = 0;
            other.locked = false;
            other.chainStrain = 0;
          }
        }
        if (state.pressure > 2) {
          state.pressure = Math.max(0, state.pressure - lvl.loadTransferRelief);
          state.stats.loadTransfers += 1;
          events.push({
            type: 'load_transfer',
            x: lvl.manifoldPos.x,
            y: lvl.manifoldPos.y - 36,
            intensity: 0.9,
          });
        }
        state.activeCapstanId = activeNearby.id;
      } else if (state.activeCapstanId === null) {
        state.activeCapstanId = activeNearby.id;
      }

      if (!activeNearby.locked) {
        hauledThisFrame = true;
        p.ratchetingNodeId = activeNearby.id;
        const prevTooth = Math.floor(activeNearby.wraps * 2);
        const prevWholeWrap = Math.floor(activeNearby.wraps);
        const mods = state.modifiers || {
          ventDecayMult: 1,
          wrapSpeedMult: 1,
          pressureRiseMult: 1,
          haulRateMult: 1,
        };

        const tapBonus = input.ratchetJustPressed ? 0.24 * mods.wrapSpeedMult : 0;
        const wrapDelta = WRAP_SPEED * mods.wrapSpeedMult * dt + tapBonus;
        activeNearby.wraps = Math.min(activeNearby.maxWraps, activeNearby.wraps + wrapDelta);
        activeNearby.drumAngle += wrapDelta * Math.PI * 1.15;

        const effectiveHaulRate = activeNearby.haulRate * mods.haulRateMult;
        const haulBonus = input.ratchetJustPressed ? 1.5 * mods.haulRateMult : 0;
        const haulDelta = effectiveHaulRate * dt + haulBonus;
        state.stats.ratchetDuration += dt;
        state.stats.totalHaulGained += haulDelta;
        state.barge.progress = Math.min(100, state.barge.progress + haulDelta);
        state.barge.haulVelocity = effectiveHaulRate;

        const pressureRate =
          (state.currentPhase === 'surge'
            ? lvl.pressureRiseSurge * state.currentSurgeIntensity
            : lvl.pressureRiseCalm) * mods.pressureRiseMult;
        const pressureDelta =
          pressureRate * dt + (input.ratchetJustPressed ? 1.6 * mods.pressureRiseMult : 0);
        state.pressure = Math.min(100, state.pressure + pressureDelta);
        state.peakPressure = Math.max(state.peakPressure, state.pressure);

        const newWholeWrap = Math.floor(activeNearby.wraps);
        if (newWholeWrap > prevWholeWrap) {
          state.stats.capstanSpins += newWholeWrap - prevWholeWrap;
        }

        const newTooth = Math.floor(activeNearby.wraps * 2);
        if (newTooth > prevTooth) {
          const isWholeWrap = newTooth % 2 === 0;
          activeNearby.ratchetPulse = isWholeWrap ? 1 : 0.65;
          state.cameraTrauma = Math.min(1, state.cameraTrauma + (isWholeWrap ? 0.14 : 0.06));
          events.push({
            type: 'ratchet_click',
            x: activeNearby.x,
            y: activeNearby.y - 24,
            intensity: Math.min(1, activeNearby.wraps / activeNearby.maxWraps),
          });
        }

        if (activeNearby.wraps >= activeNearby.maxWraps) {
          activeNearby.locked = true;
          activeNearby.ratchetPulse = 1;
          state.chainsWrappedCount += 1;
          state.hitstopTimer = Math.max(state.hitstopTimer, 0.04);
          state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.28);
          p.clickCapstanId = null;
          p.clickTarget = null;
          events.push({
            type: 'pawl_lock',
            x: activeNearby.x,
            y: activeNearby.y - 30,
            intensity: 1,
          });
        }
      } else if (p.clickCapstanId === activeNearby.id) {
        p.clickCapstanId = null;
        p.clickTarget = null;
      }
    }

    if (!hauledThisFrame) {
      const mods = state.modifiers || { ventDecayMult: 1 };
      const decayRate = p.venting
        ? lvl.pressureVentDecay * mods.ventDecayMult
        : lvl.pressureNaturalDecay;
      state.pressure = Math.max(0, state.pressure - decayRate * dt);
      if (p.venting && state.pressure > 1 && state.ventBurstCooldown <= 0) {
        const pressureRatio = Math.max(0.2, Math.min(1, state.pressure / 100));
        events.push({
          type: 'vent_start',
          x: lvl.manifoldPos.x,
          y: lvl.manifoldPos.y - 72,
          intensity: pressureRatio,
        });
        state.ventBurstCooldown = 0.22 - pressureRatio * 0.08;
      }
    }

    if (!hauledThisFrame) {
      const anyLocked = state.capstans.some((c) => c.locked && !c.blockedByEddy);
      const holdMult = anyLocked ? lvl.pawlHoldMultiplier : 1;
      const baseDrift =
        (state.currentPhase === 'surge'
          ? lvl.surgeDriftRate
          : state.currentPhase === 'telegraph'
            ? (lvl.calmDriftRate + lvl.surgeDriftRate) * 0.45
            : lvl.calmDriftRate) * (state.currentDriftMult ?? 1);
      const ventSlip = p.venting ? lvl.ventSlipRate : 0;
      const totalDrift = baseDrift * holdMult + ventSlip;
      const prevProgress = state.barge.progress;
      state.barge.progress = Math.max(0, state.barge.progress - totalDrift * dt);
      state.stats.totalDriftLost += Math.max(0, prevProgress - state.barge.progress);
      state.barge.haulVelocity = -totalDrift;
    }

    const span = lvl.bargeTargetX - lvl.bargeStartX;
    state.barge.x = lvl.bargeStartX + (state.barge.progress / 100) * span;
    state.barge.bobOffset =
      Math.sin(state.elapsedTime * (2.2 + state.currentStrength * 2.4)) *
      (3.5 + state.currentStrength * 3.5);
    state.barge.tiltAngle =
      Math.cos(state.elapsedTime * 1.9) * (0.025 + state.currentStrength * 0.03) +
      (hauledThisFrame ? -0.025 : state.currentPhase === 'surge' ? 0.035 : 0);

    detectBargeDockSlam(state, prevBargeProgress, prevBargeBob, dt, events);

    if (state.pressure >= 82) {
      state.stats.inRedlineCrisis = true;
    } else if (state.stats.inRedlineCrisis && state.pressure <= 65) {
      state.stats.redlineSaves += 1;
      state.stats.inRedlineCrisis = false;
    }

    if (state.pressure >= 80 && state.pressure < 100 && state.pressureWarnCooldown <= 0) {
      state.pressureWarnCooldown = 0.7;
      events.push({
        type: 'pressure_warn',
        x: lvl.manifoldPos.x,
        y: lvl.manifoldPos.y - 37,
        intensity: (state.pressure - 80) / 20,
      });
    }

    // Update anchor chain strain (0..100). Within 10% of snapping (>= 90%) triggers warning pulse & audio alarm.
    let anyChainNearSnap = false;
    let peakChainStrain = 0;
    for (const cap of state.capstans) {
      const isRatchetingCap = p.ratchetingNodeId === cap.id;
      const bearsLoad = isRatchetingCap || cap.locked || (state.activeCapstanId === cap.id && cap.wraps > 0.2);

      if (!bearsLoad) {
        cap.chainStrain = Math.max(0, cap.chainStrain - 32 * dt);
        continue;
      }

      if (p.venting) {
        cap.chainStrain = Math.max(0, cap.chainStrain - 28 * dt);
      } else if (state.currentPhase === 'surge') {
        const surgeMult = state.currentSurgeIntensity ?? 1;
        const rise = isRatchetingCap
          ? (24 + (state.pressure / 100) * 18) * surgeMult
          : cap.locked
            ? 14 * surgeMult * (state.currentDriftMult ?? 1)
            : 8 * surgeMult;
        cap.chainStrain = Math.min(100, cap.chainStrain + rise * dt);
      } else if (state.currentPhase === 'telegraph') {
        const rise = isRatchetingCap ? 7 + (state.pressure >= 75 ? 8 : 0) : cap.locked ? 2 : -8;
        cap.chainStrain = Math.max(0, Math.min(100, cap.chainStrain + rise * dt));
      } else {
        // Calm tide: only extreme boiler pressure (>= 78%) builds chain strain; otherwise cools down
        if (isRatchetingCap && state.pressure >= 78) {
          cap.chainStrain = Math.min(100, cap.chainStrain + (state.pressure - 70) * 0.65 * dt);
        } else {
          const cool = isRatchetingCap ? 6 : 14;
          cap.chainStrain = Math.max(0, cap.chainStrain - cool * dt);
        }
      }

      if (cap.chainStrain >= 100) {
        cap.chainStrain = 0;
        cap.wraps = 0;
        cap.locked = false;
        cap.ratchetPulse = 1;
        p.ratchetingNodeId = p.ratchetingNodeId === cap.id ? null : p.ratchetingNodeId;
        p.clickCapstanId = p.clickCapstanId === cap.id ? null : p.clickCapstanId;
        state.barge.progress = Math.max(0, state.barge.progress - 6);
        state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.45);
        events.push({
          type: 'chain_snap',
          x: (cap.x + state.barge.x + 62) * 0.5,
          y: (cap.y - 24 + lvl.waterLevelY) * 0.5,
          intensity: 1,
        });
      } else if (cap.chainStrain >= 90) {
        anyChainNearSnap = true;
        peakChainStrain = Math.max(peakChainStrain, cap.chainStrain);
      }
    }

    if (anyChainNearSnap && state.chainAlarmCooldown <= 0) {
      state.chainAlarmCooldown = 0.42;
      const strainedCap =
        state.capstans.find((c) => c.chainStrain >= 90) || state.capstans[0];
      events.push({
        type: 'chain_strain_alarm',
        x: (strainedCap.x + state.barge.x + 62) * 0.5,
        y: (strainedCap.y - 24 + lvl.waterLevelY) * 0.5,
        intensity: Math.max(0.1, Math.min(1, (peakChainStrain - 90) / 10)),
      });
    }

    if (state.barge.progress >= 100) {
      state.barge.progress = 100;
      state.barge.x = lvl.bargeTargetX;
      state.outcome = 'victory';
      state.outcomeBeatTimer = 0.2;
      state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.2);
      events.push({
        type: 'victory',
        x: state.barge.x,
        y: lvl.waterLevelY - 40,
        intensity: 1,
      });
      return;
    }

    if (state.pressure >= 100) {
      state.redlineGraceTimer += dt;
      state.cameraTrauma = Math.min(1, state.cameraTrauma + dt * 0.9);
      if (state.redlineGraceTimer >= REDLINE_GRACE) {
        state.outcome = 'defeat';
        state.defeatReason = 'redline';
        state.outcomeBeatTimer = OUTCOME_BEAT_DURATION;
        state.cameraTrauma = 1;
        events.push({
          type: 'defeat',
          x: lvl.manifoldPos.x,
          y: lvl.manifoldPos.y - 36,
          intensity: 1,
        });
      }
    } else {
      state.redlineGraceTimer = Math.max(0, state.redlineGraceTimer - dt * 2.5);
    }
  }

  function deriveRunStats(state) {
    const s = state.stats;
    const elapsed = Math.max(0.001, state.elapsedTime);
    const totalHaulGained = Number(s.totalHaulGained.toFixed(1));
    const totalDriftLost = Number(s.totalDriftLost.toFixed(1));
    const netHaul = Math.max(0, s.totalHaulGained - s.totalDriftLost);
    const chainTensionEfficiency =
      s.totalHaulGained > 0.01
        ? Math.max(0, Math.min(100, Math.round((netHaul / s.totalHaulGained) * 100)))
        : 0;

    return {
      peakPressureDuration: Number(s.redlineDuration.toFixed(1)),
      cautionDuration: Number(s.cautionDuration.toFixed(1)),
      safeDuration: Number(s.safeDuration.toFixed(1)),
      avgPressure: Math.round(s.pressureIntegral / elapsed),
      ventDuration: Number(s.ventDuration.toFixed(1)),
      ratchetDuration: Number(s.ratchetDuration.toFixed(1)),
      totalHaulGained,
      totalDriftLost,
      loadTransfers: s.loadTransfers,
      capstanSpins: s.capstanSpins,
      redlineSaves: s.redlineSaves,
      cargoHauledTons: Math.round(s.totalHaulGained),
      chainTensionEfficiency,
    };
  }

  function deriveHudSnapshot(state) {
    const pressureInt = Math.round(state.pressure);
    const pressureBand =
      pressureInt >= 82 ? 'REDLINE' : pressureInt >= 58 ? 'CAUTION' : 'SAFE';

    const nearby = findNearbyCapstan(state);
    let activePrompt = null;
    if (nearby) {
      if (nearby.blockedByEddy) {
        activePrompt = 'Eddy blocking rig — move to open capstan';
      } else if (nearby.locked) {
        activePrompt = 'Pawl locked — shift to another capstan';
      } else if (state.currentPhase === 'surge' && pressureInt >= 65) {
        activePrompt = 'Surge active — pause or hold S to vent pressure';
      } else {
        activePrompt = `Hold E or Click to ratchet ${nearby.label}`;
      }
    } else if (state.pressure >= 78) {
      activePrompt = 'Hold S to vent central pressure';
    }

    const maxChainStrain = state.capstans.reduce(
      (max, c) => Math.max(max, c.chainStrain || 0),
      0
    );
    const chainSnapWarning = maxChainStrain >= 90;

    return {
      levelIndex: state.levelIndex,
      levelName: state.level.name,
      isDailyChallenge: Boolean(state.level.isDailyChallenge),
      currentDriftMult: Number((state.currentDriftMult ?? 1).toFixed(2)),
      haulProgress: Math.round(state.barge.progress),
      pressure: pressureInt,
      pressureBand,
      maxChainStrain: Math.round(maxChainStrain),
      chainSnapWarning,
      currentPhase: state.currentPhase,
      tideRemaining: state.tideRemaining !== null ? Math.ceil(state.tideRemaining) : null,
      lockedCapstans: state.capstans.filter((c) => c.locked).length,
      totalCapstans: state.capstans.length,
      activePrompt,
      venting: state.player.venting,
    };
  }

  CC.PLAYER_WIDTH = PLAYER_WIDTH;
  CC.PLAYER_HEIGHT = PLAYER_HEIGHT;
  CC.REDLINE_GRACE = REDLINE_GRACE;
  CC.createEmptyInput = createEmptyInput;
  CC.createInitialState = createInitialState;
  CC.findNearbyCapstan = findNearbyCapstan;
  CC.findCapstanAtPoint = findCapstanAtPoint;
  CC.isNearManifold = isNearManifold;
  CC.stepSimulation = stepSimulation;
  CC.deriveHudSnapshot = deriveHudSnapshot;
  CC.deriveRunStats = deriveRunStats;
})();
