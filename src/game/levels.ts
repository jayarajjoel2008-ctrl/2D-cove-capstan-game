import { LevelConfig } from './types';

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 720;

export const LEVELS: LevelConfig[] = [
  {
    index: 0,
    id: 'level-1-sheltered-cove',
    name: 'Sheltered Cove',
    subtitle: 'Two-Node Capstan Basin',
    theme: 'daylight_cove',
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    waterLevelY: 570,
    playerSpawn: { x: 255, y: 425 },
    manifoldPos: { x: 640, y: 400 },
    bargeStartX: 210,
    bargeTargetX: 1030,
    platforms: [
      // Left West Wharf Pier (Capstan 1)
      { id: 'west-pier', x: 110, y: 468, width: 320, height: 34, kind: 'pier' },
      // Mid Stepping Basalt Ledge (connects West Pier & Central Manifold)
      { id: 'mid-step-l', x: 465, y: 432, width: 115, height: 24, kind: 'basalt', oneWay: true },
      // Central Pressure Manifold Shelf
      { id: 'manifold-shelf', x: 550, y: 400, width: 180, height: 28, kind: 'basalt', oneWay: true },
      // Mid Stepping Ledge Right
      { id: 'mid-step-r', x: 755, y: 368, width: 115, height: 24, kind: 'basalt', oneWay: true },
      // Upper East Basalt Shelf (Capstan 2)
      { id: 'east-shelf', x: 840, y: 392, width: 295, height: 32, kind: 'basalt' },
      // Low Timber Catwalk Bridge across cove center for quick drop-down return
      { id: 'low-catwalk', x: 460, y: 510, width: 360, height: 20, kind: 'bridge', oneWay: true },
    ],
    capstans: [
      {
        id: 'capstan-west',
        label: 'West Capstan',
        x: 325,
        y: 468,
        maxWraps: 4,
        haulRate: 12.5,
      },
      {
        id: 'capstan-east',
        label: 'Cove Capstan',
        x: 965,
        y: 392,
        maxWraps: 4,
        haulRate: 13.5,
      },
    ],
    // Level 1: NO active receding moon-tide eddies (introductory layout)
    eddies: [],
    currentCalmDuration: 7.5,
    currentTelegraphDuration: 1.5,
    currentSurgeDuration: 3.6,
    calmDriftRate: 0.7,
    surgeDriftRate: 3.8,
    pawlHoldMultiplier: 0.25,
    pressureRiseCalm: 13.5,
    pressureRiseSurge: 32.0,
    pressureNaturalDecay: 13.0,
    pressureVentDecay: 34.0,
    ventSlipRate: 2.2,
    loadTransferRelief: 18,
    tideTimeLimit: null,
  },
  {
    index: 1,
    id: 'level-2-moontide-eddies',
    name: 'Moon-Tide Basin',
    subtitle: 'Three-Node Eddy Channel',
    theme: 'moontide_basin',
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    waterLevelY: 580,
    playerSpawn: { x: 200, y: 455 },
    manifoldPos: { x: 640, y: 328 },
    bargeStartX: 195,
    bargeTargetX: 1045,
    platforms: [
      // Low West Tidepool Pier (Capstan A)
      { id: 'm-west-pier', x: 95, y: 496, width: 270, height: 32, kind: 'pier' },
      // Stepping Stone West-Mid
      { id: 'm-step-wm', x: 390, y: 420, width: 120, height: 22, kind: 'basalt', oneWay: true },
      // High Central Archway Shelf (Capstan B + Manifold)
      { id: 'm-mid-arch', x: 495, y: 328, width: 290, height: 28, kind: 'basalt', oneWay: true },
      // Low Center Timber Walkway (quick traversal between West & East)
      { id: 'm-low-bridge', x: 410, y: 516, width: 450, height: 20, kind: 'bridge', oneWay: true },
      // Stepping Stone Mid-East
      { id: 'm-step-me', x: 805, y: 412, width: 120, height: 22, kind: 'basalt', oneWay: true },
      // East Cliffside Pier (Capstan C)
      { id: 'm-east-cliff', x: 885, y: 472, width: 225, height: 32, kind: 'pier' },
      // High Lookout Ledge (safe perch above east eddy)
      { id: 'm-high-east', x: 915, y: 318, width: 185, height: 22, kind: 'basalt', oneWay: true },
    ],
    capstans: [
      {
        id: 'capstan-alpha',
        label: 'West Pier',
        x: 255,
        y: 496,
        maxWraps: 4,
        haulRate: 12.2,
      },
      {
        id: 'capstan-beta',
        label: 'Archway Rig',
        x: 575,
        y: 328,
        maxWraps: 4,
        haulRate: 13.0,
      },
      {
        id: 'capstan-gamma',
        label: 'Cliff Rig',
        x: 1005,
        y: 472,
        maxWraps: 4,
        haulRate: 13.6,
      },
    ],
    // Active receding moon-tide eddies cycle across nodes, forcing rapid repositioning
    // Guaranteed at least 1-2 nodes open at any moment!
    eddies: [
      {
        id: 'eddy-west',
        targetCapstanId: 'capstan-alpha',
        x: 255,
        y: 486,
        radius: 92,
        initialDelay: 4.5,
        telegraphDuration: 1.8,
        activeDuration: 4.8,
        cooldownDuration: 8.5,
      },
      {
        id: 'eddy-east',
        targetCapstanId: 'capstan-gamma',
        x: 1005,
        y: 462,
        radius: 92,
        initialDelay: 10.5,
        telegraphDuration: 1.8,
        activeDuration: 4.8,
        cooldownDuration: 8.5,
      },
      {
        id: 'eddy-mid',
        targetCapstanId: 'capstan-beta',
        x: 575,
        y: 318,
        radius: 86,
        initialDelay: 16.5,
        telegraphDuration: 1.8,
        activeDuration: 4.4,
        cooldownDuration: 9.0,
      },
    ],
    currentCalmDuration: 6.2,
    currentTelegraphDuration: 1.5,
    currentSurgeDuration: 4.2,
    calmDriftRate: 0.9,
    surgeDriftRate: 4.8,
    pawlHoldMultiplier: 0.25,
    pressureRiseCalm: 14.5,
    pressureRiseSurge: 35.0,
    pressureNaturalDecay: 12.5,
    pressureVentDecay: 36.0,
    ventSlipRate: 2.5,
    loadTransferRelief: 20,
    tideTimeLimit: 95,
  },
];

export function getLevelConfig(levelIndex: number): LevelConfig {
  const safeIndex = Math.max(0, Math.min(LEVELS.length - 1, levelIndex));
  return LEVELS[safeIndex];
}
