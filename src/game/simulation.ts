import { getLevelConfig } from './levels';
import {
  CapstanState,
  CurrentPhase,
  EddyState,
  HudSnapshot,
  InputState,
  LevelConfig,
  Platform,
  SimEvent,
  SimulationState,
} from './types';

export const PLAYER_WIDTH = 30;
export const PLAYER_HEIGHT = 44;
export const GRAVITY = 1480;
export const MOVE_SPEED = 325;
export const GROUND_ACCEL = 2600;
export const AIR_ACCEL = 1700;
export const JUMP_VELOCITY = -600;
export const COYOTE_TIME = 0.12;
export const JUMP_BUFFER_TIME = 0.12;
export const CAPSTAN_INTERACT_RADIUS_X = 76;
export const CAPSTAN_INTERACT_RADIUS_Y = 58;
export const WRAP_SPEED = 1.45; // wraps per second
export const REDLINE_GRACE = 0.45; // seconds at 100% pressure before blowout
export const OUTCOME_BEAT_DURATION = 0.5;

export function createEmptyInput(): InputState {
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

export function createInitialState(levelOrIndex: number | LevelConfig): SimulationState {
  const level: LevelConfig =
    typeof levelOrIndex === 'number' ? getLevelConfig(levelOrIndex) : levelOrIndex;

  const capstans: CapstanState[] = level.capstans.map((c) => ({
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
    blockedByEddy: false,
    sparkTimer: 0,
  }));

  const eddies: EddyState[] = level.eddies.map((e) => ({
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
    peakPressure: 0,
    redlineGraceTimer: 0,
    currentPhase: 'calm',
    currentTimer: level.currentCalmDuration,
    currentStrength: 0,
    chainsWrappedCount: 0,
    hitstopTimer: 0,
    cameraTrauma: 0,
    outcome: 'none',
    defeatReason: null,
    outcomeBeatTimer: 0,
    pressureWarnCooldown: 0,
    events: [],
  };
}

export function findNearbyCapstan(state: SimulationState): CapstanState | null {
  const px = state.player.x;
  const py = state.player.y; // feet y
  let best: CapstanState | null = null;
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

export function findCapstanAtPoint(
  state: SimulationState,
  wx: number,
  wy: number
): CapstanState | null {
  for (const cap of state.capstans) {
    const dx = wx - cap.x;
    const dy = wy - (cap.y - 26);
    if (dx * dx + dy * dy <= 58 * 58) {
      return cap;
    }
  }
  return null;
}

export function isNearManifold(state: SimulationState, wx: number, wy: number): boolean {
  const dx = wx - state.level.manifoldPos.x;
  const dy = wy - (state.level.manifoldPos.y - 34);
  return dx * dx + dy * dy <= 54 * 54;
}

function updateCurrentCycle(state: SimulationState, dt: number, events: SimEvent[]): void {
  state.currentTimer -= dt;
  const lvl = state.level;

  if (state.currentTimer <= 0) {
    if (state.currentPhase === 'calm') {
      state.currentPhase = 'telegraph';
      state.currentTimer = lvl.currentTelegraphDuration;
      events.push({
        type: 'current_telegraph',
        x: state.barge.x,
        y: lvl.waterLevelY,
        intensity: 0.6,
      });
    } else if (state.currentPhase === 'telegraph') {
      state.currentPhase = 'surge';
      state.currentTimer = lvl.currentSurgeDuration;
      events.push({
        type: 'current_surge',
        x: state.barge.x,
        y: lvl.waterLevelY,
        intensity: 1,
      });
    } else {
      state.currentPhase = 'calm';
      state.currentTimer = lvl.currentCalmDuration;
    }
  }

  const targetStrength =
    state.currentPhase === 'surge' ? 1 : state.currentPhase === 'telegraph' ? 0.45 : 0.12;
  state.currentStrength += (targetStrength - state.currentStrength) * Math.min(1, dt * 4.5);
}

function updateEddies(state: SimulationState, dt: number, events: SimEvent[]): void {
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

      // Check player collision with active receding moon-tide eddy
      const p = state.player;
      const pcx = p.x;
      const pcy = p.y - p.height * 0.5;
      const dx = pcx - eddy.x;
      const dy = pcy - eddy.y;
      const dist = Math.hypot(dx, dy);
      if (dist < eddy.radius * 0.78 && p.invulnTimer <= 0) {
        // Hydro-knockback toward cove center so player never gets pushed off-screen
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

function resolvePlatforms(
  state: SimulationState,
  prevY: number,
  events: SimEvent[]
): void {
  const p = state.player;
  const halfW = p.width * 0.5;
  const wasGrounded = p.grounded;
  let landed = false;

  // Check platforms only when descending or standing on them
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

  // Horizontal solid collisions for non-oneWay thick piers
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

  // World horizontal bounds
  const minX = 56;
  const maxX = state.level.worldWidth - 56;
  if (p.x < minX) {
    p.x = minX;
    p.vx = Math.max(0, p.vx);
  } else if (p.x > maxX) {
    p.x = maxX;
    p.vx = Math.min(0, p.vx);
  }

  // Sheltered cove tidepool water buoyancy bounce (forgiving Easy platforming!)
  if (p.y > state.level.waterLevelY + 18) {
    p.y = state.level.waterLevelY + 14;
    p.vy = -610;
    p.grounded = false;
    p.scaleX = 0.84;
    p.scaleY = 1.2;
    events.push({ type: 'land', x: p.x, y: state.level.waterLevelY, intensity: 0.9 });
  }
}

export function stepSimulation(
  state: SimulationState,
  input: InputState,
  rawDt: number
): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  const events: SimEvent[] = [];
  state.events = events;

  // Decay visual timers even during hitstop / outcome beat
  state.cameraTrauma = Math.max(0, state.cameraTrauma - dt * 1.85);
  state.player.hurtFlashTimer = Math.max(0, state.player.hurtFlashTimer - dt);
  state.player.invulnTimer = Math.max(0, state.player.invulnTimer - dt);
  state.pressureWarnCooldown = Math.max(0, state.pressureWarnCooldown - dt);

  for (const cap of state.capstans) {
    cap.ratchetPulse = Math.max(0, cap.ratchetPulse - dt * 4.5);
  }

  // Smooth squash-and-stretch recovery
  const spring = Math.min(1, dt * 14);
  state.player.scaleX += (1 - state.player.scaleX) * spring;
  state.player.scaleY += (1 - state.player.scaleY) * spring;

  if (state.outcome !== 'none') {
    state.outcomeBeatTimer = Math.max(0, state.outcomeBeatTimer - dt);
    return;
  }

  // Hitstop freezes simulation physics briefly while rendering & shake continue
  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  state.elapsedTime += dt;

  // Update Level 2 receding moon-tide timer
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

  // Handle pointer click interactions (capstan target, manifold vent, or walk target)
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

  // Keyboard movement cancels pointer auto-navigation immediately
  if (input.left || input.right || input.jumpJustPressed) {
    p.clickTarget = null;
    p.clickCapstanId = null;
  }

  // Resolve horizontal movement intent (keyboard or click-to-move)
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
      // Auto-jump if destination is elevated or there is a gap ahead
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

  // Also allow holding mouse button while standing beside a capstan to ratchet it
  const nearbyCapstan = findNearbyCapstan(state);
  if (
    input.pointerHoldWorld &&
    nearbyCapstan &&
    findCapstanAtPoint(state, input.pointerHoldWorld.x, input.pointerHoldWorld.y)?.id ===
      nearbyCapstan.id
  ) {
    pointerRatcheting = true;
  }

  // Coyote time & jump buffering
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

  // Apply horizontal velocity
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

  // Execute buffered jump with coyote time
  if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
    p.vy = JUMP_VELOCITY;
    p.grounded = false;
    p.coyoteTimer = 0;
    p.jumpBufferTimer = 0;
    p.scaleX = 0.85;
    p.scaleY = 1.18;
    events.push({ type: 'jump', x: p.x, y: p.y, intensity: 0.7 });
  }

  // Variable jump height cut when jump released early while rising
  if (input.jumpJustReleased && p.vy < -140) {
    p.vy *= 0.48;
  }

  // Integrate physics
  const prevY = p.y;
  p.vy = Math.min(920, p.vy + GRAVITY * dt);
  p.x += p.vx * dt;
  p.y += p.vy * dt;

  if (p.grounded && Math.abs(p.vx) > 10) {
    p.walkDistance += Math.abs(p.vx) * dt;
  }

  resolvePlatforms(state, prevY, events);

  // Update environment: currents & receding moon-tide eddies
  updateCurrentCycle(state, dt, events);
  updateEddies(state, dt, events);

  // Ratchet & Steam Vent mechanics
  const activeNearby = findNearbyCapstan(state);
  const wantsVent = input.ventHeld || pointerVenting;
  const wantsRatchet =
    !wantsVent &&
    (input.ratchetHeld || input.ratchetJustPressed || pointerRatcheting) &&
    activeNearby !== null &&
    !activeNearby.blockedByEddy;

  p.ratchetingNodeId = null;
  p.venting = wantsVent && state.pressure > 0.5;

  let hauledThisFrame = false;

  if (wantsRatchet && activeNearby) {
    // Switching to a fresh capstan transfers anchor tension & relieves central pressure!
    if (state.activeCapstanId !== null && state.activeCapstanId !== activeNearby.id) {
      for (const other of state.capstans) {
        if (other.id !== activeNearby.id) {
          other.wraps = 0;
          other.locked = false;
        }
      }
      if (state.pressure > 2) {
        state.pressure = Math.max(0, state.pressure - lvl.loadTransferRelief);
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

      // Discrete tap gives a tiny crisp impulse so both tap and hold feel great
      const tapBonus = input.ratchetJustPressed ? 0.24 : 0;
      const wrapDelta = WRAP_SPEED * dt + tapBonus;
      activeNearby.wraps = Math.min(activeNearby.maxWraps, activeNearby.wraps + wrapDelta);
      activeNearby.drumAngle += wrapDelta * Math.PI * 1.15;

      const haulBonus = input.ratchetJustPressed ? 1.5 : 0;
      const haulDelta = activeNearby.haulRate * dt + haulBonus;
      state.barge.progress = Math.min(100, state.barge.progress + haulDelta);
      state.barge.haulVelocity = activeNearby.haulRate;

      // Pressure increases faster during a shifting current surge
      const pressureRate =
        state.currentPhase === 'surge' ? lvl.pressureRiseSurge : lvl.pressureRiseCalm;
      const pressureDelta = pressureRate * dt + (input.ratchetJustPressed ? 1.6 : 0);
      state.pressure = Math.min(100, state.pressure + pressureDelta);
      state.peakPressure = Math.max(state.peakPressure, state.pressure);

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
    } else {
      // Cancel pointer auto-ratchet once this node is locked
      if (p.clickCapstanId === activeNearby.id) {
        p.clickCapstanId = null;
        p.clickTarget = null;
      }
    }
  }

  // Natural pressure decay & active steam vent
  if (!hauledThisFrame) {
    const decayRate = p.venting ? lvl.pressureVentDecay : lvl.pressureNaturalDecay;
    state.pressure = Math.max(0, state.pressure - decayRate * dt);
    if (p.venting && state.pressure > 1 && state.pressureWarnCooldown <= 0) {
      events.push({
        type: 'vent_start',
        x: lvl.manifoldPos.x,
        y: lvl.manifoldPos.y - 44,
        intensity: 0.7,
      });
      state.pressureWarnCooldown = 0.28;
    }
  }

  // Shifting current drift against the heavy barge
  if (!hauledThisFrame) {
    const anyLocked = state.capstans.some((c) => c.locked && !c.blockedByEddy);
    const holdMult = anyLocked ? lvl.pawlHoldMultiplier : 1;
    const baseDrift =
      state.currentPhase === 'surge'
        ? lvl.surgeDriftRate
        : state.currentPhase === 'telegraph'
          ? (lvl.calmDriftRate + lvl.surgeDriftRate) * 0.45
          : lvl.calmDriftRate;
    const ventSlip = p.venting ? lvl.ventSlipRate : 0;
    const totalDrift = baseDrift * holdMult + ventSlip;
    state.barge.progress = Math.max(0, state.barge.progress - totalDrift * dt);
    state.barge.haulVelocity = -totalDrift;
  }

  // Update barge physical screen coordinate and water bob
  const span = lvl.bargeTargetX - lvl.bargeStartX;
  state.barge.x = lvl.bargeStartX + (state.barge.progress / 100) * span;
  state.barge.bobOffset =
    Math.sin(state.elapsedTime * (2.2 + state.currentStrength * 2.4)) *
    (3.5 + state.currentStrength * 3.5);
  state.barge.tiltAngle =
    Math.cos(state.elapsedTime * 1.9) * (0.025 + state.currentStrength * 0.03) +
    (hauledThisFrame ? -0.025 : state.currentPhase === 'surge' ? 0.035 : 0);

  // Pressure warning cue at >= 80%
  if (state.pressure >= 80 && state.pressure < 100 && state.pressureWarnCooldown <= 0) {
    state.pressureWarnCooldown = 0.7;
    events.push({
      type: 'pressure_warn',
      x: lvl.manifoldPos.x,
      y: lvl.manifoldPos.y - 48,
      intensity: (state.pressure - 80) / 20,
    });
  }

  // Check Victory first (fair to the player!)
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

  // Check Central Pressure Redline Blowout (>= 100% sustained past tiny grace)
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

function findPlatformUnder(platforms: Platform[], x: number, y: number): Platform | null {
  for (const plat of platforms) {
    if (x >= plat.x && x <= plat.x + plat.width && Math.abs(plat.y - y) <= 22) {
      return plat;
    }
  }
  return null;
}

export function deriveHudSnapshot(state: SimulationState): HudSnapshot {
  const pressureInt = Math.round(state.pressure);
  const pressureBand =
    pressureInt >= 82 ? 'REDLINE' : pressureInt >= 58 ? 'CAUTION' : 'SAFE';

  const nearby = findNearbyCapstan(state);
  let activePrompt: string | null = null;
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

  return {
    levelIndex: state.levelIndex,
    levelName: state.level.name,
    haulProgress: Math.round(state.barge.progress),
    pressure: pressureInt,
    pressureBand,
    currentPhase: state.currentPhase,
    tideRemaining: state.tideRemaining !== null ? Math.ceil(state.tideRemaining) : null,
    lockedCapstans: state.capstans.filter((c) => c.locked).length,
    totalCapstans: state.capstans.length,
    activePrompt,
    venting: state.player.venting,
  };
}
