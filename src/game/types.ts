export type GamePhase = 'title' | 'playing' | 'paused' | 'victory' | 'defeat' | 'editor';

export type EditorTool = 'capstan' | 'mooring' | 'eddy' | 'erase';

export type DefeatReason = 'redline' | 'tide_blocked' | null;

export type CurrentPhase = 'calm' | 'telegraph' | 'surge';

export type EddyPhase = 'dormant' | 'telegraph' | 'active';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Platform {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  kind: 'basalt' | 'pier' | 'bridge';
  oneWay?: boolean;
}

export interface CapstanConfig {
  id: string;
  label: string;
  x: number;
  y: number; // platform top surface y
  maxWraps: number;
  haulRate: number; // barge progress per second while ratcheting
}

export interface CapstanState {
  id: string;
  label: string;
  x: number;
  y: number;
  wraps: number; // 0..maxWraps (continuous, clicks at integers)
  maxWraps: number;
  haulRate: number;
  locked: boolean; // pawl locked at full wrap
  drumAngle: number; // visual rotation radians
  ratchetPulse: number; // 0..1 visual feedback timer
  blockedByEddy: boolean;
  sparkTimer: number;
}

export interface EddyConfig {
  id: string;
  targetCapstanId: string;
  x: number;
  y: number;
  radius: number;
  initialDelay: number;
  telegraphDuration: number;
  activeDuration: number;
  cooldownDuration: number;
}

export interface EddyState {
  id: string;
  targetCapstanId: string;
  x: number;
  y: number;
  radius: number;
  phase: EddyPhase;
  timer: number; // counts down to next phase
  phaseDuration: number;
  swirlAngle: number;
  intensity: number; // 0..1 smooth blend
}

export interface LevelConfig {
  index: number; // 0 or 1
  id: string;
  name: string;
  subtitle: string;
  theme: 'daylight_cove' | 'moontide_basin';
  worldWidth: number;
  worldHeight: number;
  waterLevelY: number;
  playerSpawn: Vec2;
  manifoldPos: Vec2; // central pressure gauge/boiler prop in the world
  bargeStartX: number;
  bargeTargetX: number;
  platforms: Platform[];
  capstans: CapstanConfig[];
  eddies: EddyConfig[];
  // Gameplay tuning (Easy difficulty, clear telegraphing)
  currentCalmDuration: number;
  currentTelegraphDuration: number;
  currentSurgeDuration: number;
  calmDriftRate: number; // barge progress lost per sec in calm water if unlocked
  surgeDriftRate: number; // barge progress lost per sec in surge
  pawlHoldMultiplier: number; // drift reduction when at least one capstan is locked
  pressureRiseCalm: number; // pressure/sec while ratcheting in calm
  pressureRiseSurge: number; // pressure/sec while ratcheting in surge
  pressureNaturalDecay: number; // pressure/sec decay when not ratcheting
  pressureVentDecay: number; // pressure/sec decay when actively venting
  ventSlipRate: number; // slight barge progress slip/sec while actively venting
  loadTransferRelief: number; // instant pressure relief when switching to a fresh capstan
  tideTimeLimit: number | null; // seconds until moon-tide blocks route (null in Level 1)
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  facing: 1 | -1;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  walkDistance: number;
  scaleX: number;
  scaleY: number;
  ratchetingNodeId: string | null;
  venting: boolean;
  hurtFlashTimer: number;
  invulnTimer: number;
  clickTarget: Vec2 | null;
  clickCapstanId: string | null;
}

export interface BargeState {
  progress: number; // 0..100
  x: number;
  bobOffset: number;
  tiltAngle: number;
  haulVelocity: number;
}

export interface InputState {
  left: boolean;
  right: boolean;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  jumpJustReleased: boolean;
  ratchetHeld: boolean;
  ratchetJustPressed: boolean;
  ventHeld: boolean;
  pointerClickWorld: Vec2 | null;
  pointerHoldWorld: Vec2 | null;
}

export type SimEventType =
  | 'jump'
  | 'land'
  | 'ratchet_click'
  | 'pawl_lock'
  | 'load_transfer'
  | 'vent_start'
  | 'current_telegraph'
  | 'current_surge'
  | 'eddy_telegraph'
  | 'eddy_active'
  | 'eddy_hit'
  | 'pressure_warn'
  | 'victory'
  | 'defeat';

export interface SimEvent {
  type: SimEventType;
  x: number;
  y: number;
  intensity?: number;
}

export interface SimulationState {
  levelIndex: number;
  level: LevelConfig;
  elapsedTime: number;
  tideRemaining: number | null;
  player: PlayerState;
  barge: BargeState;
  capstans: CapstanState[];
  eddies: EddyState[];
  activeCapstanId: string | null; // last capstan operated (for load-transfer detection)
  pressure: number; // 0..100
  peakPressure: number;
  redlineGraceTimer: number; // tiny 0.45s grace at >=100% before blowout for fairness
  currentPhase: CurrentPhase;
  currentTimer: number;
  currentStrength: number; // 0..1 visual blend
  chainsWrappedCount: number;
  hitstopTimer: number;
  cameraTrauma: number;
  outcome: 'none' | 'victory' | 'defeat';
  defeatReason: DefeatReason;
  outcomeBeatTimer: number; // brief 0.45s beat before modal on defeat
  pressureWarnCooldown: number;
  events: SimEvent[];
}

export interface RunSnapshot {
  levelIndex: number;
  levelName: string;
  outcome: 'victory' | 'defeat';
  defeatReason: DefeatReason;
  clearTime: number;
  haulProgress: number;
  peakPressure: number;
  chainsWrapped: number;
  bestTime: number | null;
  isNewBest: boolean;
}

export interface HudSnapshot {
  levelIndex: number;
  levelName: string;
  haulProgress: number;
  pressure: number;
  pressureBand: 'SAFE' | 'CAUTION' | 'REDLINE';
  currentPhase: CurrentPhase;
  tideRemaining: number | null;
  lockedCapstans: number;
  totalCapstans: number;
  activePrompt: string | null;
  venting: boolean;
}

export interface SavedProgress {
  highestUnlockedLevel: number; // 0 = Level 1 only, 1 = Level 1 & 2
  bestTimes: Record<number, number>;
}
