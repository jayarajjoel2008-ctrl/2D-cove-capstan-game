import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRatchetVoiceParams,
  computeSteamVentParams,
  computeTideSurgeParams,
} from './audioParams';

test('capstan ratchet voice pitch and gain scale upward with wrap tension and pressure', () => {
  const loose = computeRatchetVoiceParams(0.1, 0.1, 1);
  const taut = computeRatchetVoiceParams(0.95, 0.85, 1);

  assert.ok(taut.pawlStartHz > loose.pawlStartHz);
  assert.ok(taut.chainClinkHz > loose.chainClinkHz);
  assert.ok(taut.snapFilterHz > loose.snapFilterHz);
  assert.ok(taut.gain > loose.gain);
});

test('steam vent synthesis silences cleanly when not venting or paused and scales with pressure', () => {
  const off = computeSteamVentParams(0.8, false, true);
  assert.equal(off.active, false);
  assert.equal(off.hissGain, 0);
  assert.equal(off.whistleGain, 0);

  const paused = computeSteamVentParams(0.8, true, false);
  assert.equal(paused.active, false);
  assert.equal(paused.hissGain, 0);

  const lowPressure = computeSteamVentParams(0.25, true, true);
  const highPressure = computeSteamVentParams(0.9, true, true);
  assert.equal(lowPressure.active, true);
  assert.equal(lowPressure.whistleGain, 0);
  assert.ok(highPressure.hissGain > lowPressure.hissGain);
  assert.ok(highPressure.nozzleFreqHz > lowPressure.nozzleFreqHz);
  assert.ok(highPressure.whistleGain > 0);
});

test('tide surge bed escalates ocean surf, rumble, and foam from calm to surge and silences when paused', () => {
  const paused = computeTideSurgeParams('surge', 1, 2.0, false);
  assert.equal(paused.surfGain, 0);
  assert.equal(paused.rumbleGain, 0);
  assert.equal(paused.foamGain, 0);

  const calm = computeTideSurgeParams('calm', 0.12, 2.0, true);
  const telegraph = computeTideSurgeParams('telegraph', 0.45, 2.0, true);
  const surge = computeTideSurgeParams('surge', 1.0, 2.0, true);

  assert.ok(telegraph.surfGain > calm.surfGain);
  assert.ok(surge.surfGain > telegraph.surfGain);
  assert.ok(surge.rumbleGain > calm.rumbleGain);
  assert.ok(surge.foamGain > calm.foamGain);
  assert.ok(surge.surfFreqHz > calm.surfFreqHz);
});
