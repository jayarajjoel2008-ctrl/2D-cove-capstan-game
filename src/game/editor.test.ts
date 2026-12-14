import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compileDraftToLevelConfig,
  createDraftFromTemplate,
  eraseAtPoint,
  MAX_MOORING_DOCK_X,
  MIN_MOORING_DOCK_X,
  placeCapstan,
  placeEddyZone,
  placeMooringPost,
  snapCapstanToPlatform,
  validateCustomLevel,
} from './editor';
import { createEmptyInput, createInitialState, stepSimulation } from './simulation';

test('snapCapstanToPlatform snaps onto valid pier/basalt surface and rejects open sky', () => {
  const draft = createDraftFromTemplate(0);
  // Open sky far above platforms -> null
  assert.equal(snapCapstanToPlatform(draft.platforms, 300, 90), null);

  // Near the low timber catwalk (x: 460..820, y: 510)
  const snapped = snapCapstanToPlatform(draft.platforms, 610, 492);
  assert.ok(snapped !== null);
  assert.equal(snapped.y, 510);
  assert.equal(snapped.platformId, 'low-catwalk');
});

test('placeCapstan adds new rig on valid ledge and rejects manifold overlap', () => {
  const draft = createDraftFromTemplate(0);
  const initialCount = draft.capstans.length;

  // Attempt placing directly on top of central manifold (x: 640, y: 400)
  const blocked = placeCapstan(draft, 640, 390);
  assert.equal(blocked.placed, false);
  assert.equal(blocked.draft.capstans.length, initialCount);

  // Place on open low catwalk (x: 560, y: 500)
  const added = placeCapstan(draft, 560, 500);
  assert.equal(added.placed, true);
  assert.equal(added.draft.capstans.length, initialCount + 1);
  assert.equal(added.draft.capstans[initialCount].y, 510);
});

test('placeMooringPost clamps safely within cove channel bounds', () => {
  const draft = createDraftFromTemplate(0);

  const tooLeft = placeMooringPost(draft, 100);
  assert.ok(tooLeft.draft.mooringPostX >= MIN_MOORING_DOCK_X);

  const tooRight = placeMooringPost(draft, 1400);
  assert.equal(tooRight.draft.mooringPostX, MAX_MOORING_DOCK_X);

  const mid = placeMooringPost(draft, 860);
  assert.equal(mid.draft.mooringPostX, 860);
});

test('placeEddyZone creates staggered eddy zone and auto-links to covered capstan', () => {
  const draft = createDraftFromTemplate(0);
  assert.equal(draft.eddies.length, 0);

  const westCap = draft.capstans[0];
  const res = placeEddyZone(draft, westCap.x, westCap.y - 10);
  assert.equal(res.placed, true);
  assert.equal(res.draft.eddies.length, 1);
  assert.equal(res.draft.eddies[0].targetCapstanId, westCap.id);

  // Second eddy zone staggers initialDelay automatically
  const eastCap = draft.capstans[1];
  const res2 = placeEddyZone(res.draft, eastCap.x, eastCap.y - 10);
  assert.equal(res2.draft.eddies.length, 2);
  assert.equal(res2.draft.eddies[1].targetCapstanId, eastCap.id);
  assert.ok(res2.draft.eddies[1].initialDelay > res2.draft.eddies[0].initialDelay);
});

test('eraseAtPoint removes capstans and eddy zones and validation catches 0 capstans', () => {
  let draft = createDraftFromTemplate(0);
  draft = placeEddyZone(draft, 640, 480).draft;
  assert.equal(draft.eddies.length, 1);

  // Erase eddy zone
  const afterEddyErase = eraseAtPoint(draft, 640, 480);
  assert.equal(afterEddyErase.erased, 'eddy');
  assert.equal(afterEddyErase.draft.eddies.length, 0);

  // Erase all capstans -> validation fails
  let stripped = afterEddyErase.draft;
  while (stripped.capstans.length > 0) {
    const target = stripped.capstans[0];
    stripped = eraseAtPoint(stripped, target.x, target.y - 20).draft;
  }
  const validation = validateCustomLevel(stripped);
  assert.equal(validation.valid, false);
  assert.ok(validation.reason !== null);
});

test('compiled custom level runs cleanly in simulation engine', () => {
  let draft = createDraftFromTemplate(0, 'Harbor Test');
  draft = placeCapstan(draft, 600, 500).draft;
  draft = placeMooringPost(draft, 920).draft;
  draft = placeEddyZone(draft, 600, 495).draft;

  assert.equal(validateCustomLevel(draft).valid, true);
  const config = compileDraftToLevelConfig(draft);
  assert.equal(config.name, 'Harbor Test');
  assert.equal(config.capstans.length, 3);
  assert.equal(config.eddies.length, 1);

  const sim = createInitialState(config);
  for (let i = 0; i < 120; i++) {
    stepSimulation(sim, createEmptyInput(), 1 / 60);
  }
  assert.equal(sim.outcome, 'none');
  assert.equal(sim.player.grounded, true);
});
