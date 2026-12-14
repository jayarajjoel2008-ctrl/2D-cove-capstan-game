import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptyInput,
  createInitialState,
  deriveHudSnapshot,
  stepSimulation,
  REDLINE_GRACE,
} from './simulation';

function advance(
  state: ReturnType<typeof createInitialState>,
  seconds: number,
  inputFactory: (stepIdx: number) => ReturnType<typeof createEmptyInput> = () => createEmptyInput()
) {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    stepSimulation(state, inputFactory(i), dt);
  }
}

test('Level 1 spawns player safely on west pier with no active moon-tide eddies', () => {
  const state = createInitialState(0);
  assert.equal(state.capstans.length, 2);
  assert.equal(state.eddies.length, 0);
  assert.equal(state.tideRemaining, null);

  // Survives 4 seconds without input
  advance(state, 4);
  assert.equal(state.outcome, 'none');
  assert.equal(state.player.grounded, true);
  assert.equal(state.pressure, 0);
});

test('Jump executes with coyote time and variable jump cut', () => {
  const state = createInitialState(0);
  // Settle onto west pier
  advance(state, 0.5);
  assert.equal(state.player.grounded, true);
  const startY = state.player.y;

  // Trigger jump
  const jumpInput = createEmptyInput();
  jumpInput.jumpJustPressed = true;
  jumpInput.jumpHeld = true;
  stepSimulation(state, jumpInput, 1 / 60);

  assert.equal(state.player.grounded, false);
  assert.ok(state.player.vy < -500);
  assert.ok(state.events.some((e) => e.type === 'jump'));

  // Release jump early -> upward velocity cuts
  const vyBeforeCut = state.player.vy;
  const releaseInput = createEmptyInput();
  releaseInput.jumpJustReleased = true;
  stepSimulation(state, releaseInput, 1 / 60);
  assert.ok(state.player.vy > vyBeforeCut * 0.65);

  // Continues ascending slightly then lands back
  advance(state, 1.0);
  assert.equal(state.player.grounded, true);
  assert.equal(state.player.y, startY);
});

test('Ratcheting a capstan wraps chain, hauls barge, locks pawl, and load-transfer relieves pressure', () => {
  const state = createInitialState(0);
  // Position player directly at West Capstan
  const west = state.capstans[0];
  const east = state.capstans[1];
  state.player.x = west.x;
  state.player.y = west.y;
  state.player.grounded = true;

  // Ratchet West Capstan until it locks (4 wraps at 1.45/s -> ~2.9s)
  advance(state, 3.1, () => ({
    ...createEmptyInput(),
    ratchetHeld: true,
  }));

  assert.equal(west.locked, true);
  assert.equal(state.chainsWrappedCount, 1);
  assert.ok(state.barge.progress > 25, `Expected barge haul > 25, got ${state.barge.progress}`);
  assert.ok(state.pressure > 20, `Expected pressure buildup, got ${state.pressure}`);

  const pressureBeforeTransfer = state.pressure;

  // Move player to East Capstan and ratchet -> unlocks West and relieves pressure!
  state.player.x = east.x;
  state.player.y = east.y;
  state.player.grounded = true;

  const transferInput = createEmptyInput();
  transferInput.ratchetHeld = true;
  stepSimulation(state, transferInput, 1 / 60);

  assert.equal(west.locked, false);
  assert.equal(west.wraps, 0);
  assert.ok(
    state.pressure < pressureBeforeTransfer - 10,
    `Expected load-transfer pressure relief from ${pressureBeforeTransfer}, got ${state.pressure}`
  );
  assert.ok(state.events.some((e) => e.type === 'load_transfer'));
});

test('Exceeding central pressure redline during surge triggers defeat', () => {
  const state = createInitialState(0);
  const west = state.capstans[0];
  state.player.x = west.x;
  state.player.y = west.y;
  state.player.grounded = true;
  state.currentPhase = 'surge';
  state.currentTimer = 10;
  state.pressure = 96;

  // Keep ratcheting straight into surge past redline + grace
  advance(state, REDLINE_GRACE + 0.6, () => ({
    ...createEmptyInput(),
    ratchetHeld: true,
  }));

  assert.equal(state.outcome, 'defeat');
  assert.equal(state.defeatReason, 'redline');
});

test('Hauling barge to 100% triggers victory', () => {
  const state = createInitialState(0);
  const west = state.capstans[0];
  state.player.x = west.x;
  state.player.y = west.y;
  state.player.grounded = true;
  state.barge.progress = 96;

  advance(state, 0.5, () => ({
    ...createEmptyInput(),
    ratchetHeld: true,
  }));

  assert.equal(state.outcome, 'victory');
  assert.equal(state.barge.progress, 100);
});

test('Level 2 activates receding moon-tide eddies that telegraph and block capstans', () => {
  const state = createInitialState(1);
  assert.equal(state.capstans.length, 3);
  assert.equal(state.eddies.length, 3);
  assert.ok(state.tideRemaining !== null && state.tideRemaining > 0);

  // Advance to first eddy telegraph (initialDelay = 4.5s)
  advance(state, 4.7);
  assert.equal(state.eddies[0].phase, 'telegraph');

  // Advance into active phase (telegraphDuration = 1.8s)
  advance(state, 2.0);
  assert.equal(state.eddies[0].phase, 'active');
  assert.equal(state.capstans[0].blockedByEddy, true);

  // At least one other capstan remains unblocked for repositioning
  const openNodes = state.capstans.filter((c) => !c.blockedByEddy);
  assert.ok(openNodes.length >= 1);

  const hud = deriveHudSnapshot(state);
  assert.equal(hud.levelIndex, 1);
  assert.equal(hud.totalCapstans, 3);
});

test('Level 2 tide expiration triggers tide_blocked defeat', () => {
  const state = createInitialState(1);
  state.tideRemaining = 0.2;
  advance(state, 0.3);
  assert.equal(state.outcome, 'defeat');
  assert.equal(state.defeatReason, 'tide_blocked');
});
