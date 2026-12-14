import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePressurePulseMetrics,
  PRESSURE_PULSE_START,
  PRESSURE_REDLINE_THRESHOLD,
} from './pressureGauge';

test('pressure pulse stays idle below approaching threshold and activates as it nears redline', () => {
  const calm = computePressurePulseMetrics(40);
  assert.equal(calm.active, false);
  assert.equal(calm.isRedline, false);
  assert.equal(calm.intensity, 0);
  assert.equal(calm.iconScale, 1);

  const justBelow = computePressurePulseMetrics(PRESSURE_PULSE_START - 1);
  assert.equal(justBelow.active, false);

  const approaching = computePressurePulseMetrics(PRESSURE_PULSE_START + 4);
  assert.equal(approaching.active, true);
  assert.equal(approaching.isRedline, false);
  assert.ok(approaching.intensity > 0);
  assert.ok(approaching.iconScale > 1);
  assert.ok(approaching.glowSpreadPx > 0);
});

test('pressure pulse speeds up and intensifies from approaching threshold through redline', () => {
  const approaching = computePressurePulseMetrics(72);
  const atRedline = computePressurePulseMetrics(PRESSURE_REDLINE_THRESHOLD);
  const peak = computePressurePulseMetrics(98);

  assert.equal(atRedline.isRedline, true);
  assert.ok(atRedline.intensity > approaching.intensity);
  assert.ok(peak.intensity > atRedline.intensity);
  assert.ok(atRedline.durationMs < approaching.durationMs);
  assert.ok(peak.durationMs < atRedline.durationMs);
  assert.ok(peak.frequencyHz > atRedline.frequencyHz);
  assert.ok(peak.glowAlpha > approaching.glowAlpha);
});

test('dial needle sweeps monotonically from 0% to 100% and softens glow while venting', () => {
  const empty = computePressurePulseMetrics(0);
  const half = computePressurePulseMetrics(50);
  const full = computePressurePulseMetrics(100);
  assert.ok(half.needleAngleDeg > empty.needleAngleDeg);
  assert.ok(full.needleAngleDeg > half.needleAngleDeg);

  const unvented = computePressurePulseMetrics(88, false);
  const venting = computePressurePulseMetrics(88, true);
  assert.equal(venting.durationMs, unvented.durationMs);
  assert.ok(venting.glowAlpha < unvented.glowAlpha);
});
