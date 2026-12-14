import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { LevelEditorHud } from './components/LevelEditorHud';
import { StatusModal } from './components/StatusModal';
import { TitleOverlay } from './components/TitleOverlay';
import { SoundEngine } from './game/audio';
import {
  compileDraftToLevelConfig,
  createDraftFromTemplate,
  CustomLevelDraft,
  eraseAtPoint,
  placeCapstan,
  placeEddyZone,
  placeMooringPost,
  validateCustomLevel,
} from './game/editor';
import { LEVELS, WORLD_HEIGHT, WORLD_WIDTH } from './game/levels';
import { ParticlePool } from './game/particles';
import { renderScene } from './game/renderer';
import {
  createEmptyInput,
  createInitialState,
  deriveHudSnapshot,
  stepSimulation,
} from './game/simulation';
import {
  EditorTool,
  GamePhase,
  HudSnapshot,
  RunSnapshot,
  SavedProgress,
  SimulationState,
  Vec2,
} from './game/types';

const STORAGE_KEY = 'cove_capstan_progress_v1';
const CUSTOM_LEVEL_STORAGE_KEY = 'cove_capstan_custom_level_v1';

function loadProgress(): SavedProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedProgress>;
      return {
        highestUnlockedLevel:
          typeof parsed.highestUnlockedLevel === 'number'
            ? Math.max(0, Math.min(LEVELS.length - 1, parsed.highestUnlockedLevel))
            : 0,
        bestTimes: parsed.bestTimes && typeof parsed.bestTimes === 'object' ? parsed.bestTimes : {},
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return { highestUnlockedLevel: 0, bestTimes: {} };
}

function saveProgress(progress: SavedProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage write errors
  }
}

function loadSavedCustomDraft(): CustomLevelDraft | null {
  try {
    const raw = localStorage.getItem(CUSTOM_LEVEL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CustomLevelDraft>;
    if (
      typeof parsed.name === 'string' &&
      Array.isArray(parsed.platforms) &&
      Array.isArray(parsed.capstans) &&
      Array.isArray(parsed.eddies) &&
      typeof parsed.mooringPostX === 'number'
    ) {
      return parsed as CustomLevelDraft;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function saveCustomDraft(draft: CustomLevelDraft): void {
  try {
    localStorage.setItem(CUSTOM_LEVEL_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage write errors
  }
}

interface ViewportTransform {
  width: number;
  height: number;
  scale: number;
  offsetX: number;
  offsetY: number;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [progress, setProgress] = useState<SavedProgress>(() => loadProgress());
  const [savedCustomDraft, setSavedCustomDraft] = useState<CustomLevelDraft | null>(() =>
    loadSavedCustomDraft()
  );
  const [editorDraft, setEditorDraft] = useState<CustomLevelDraft>(
    () => loadSavedCustomDraft() ?? createDraftFromTemplate(0, 'My Cove')
  );
  const [editorTool, setEditorTool] = useState<EditorTool>('capstan');
  const [editorFeedback, setEditorFeedback] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const [selectedLevel, setSelectedLevel] = useState<number>(() => {
    if (typeof window === 'undefined') return 0;
    const params = new URLSearchParams(window.location.search);
    const lvlParam = Number(params.get('level'));
    if (lvlParam === 2) return 1;
    return 0;
  });

  const [phase, setPhase] = useState<GamePhase>(() => {
    if (typeof window === 'undefined') return 'title';
    const params = new URLSearchParams(window.location.search);
    if (params.get('editor') === '1') return 'editor';
    return params.get('autostart') === '1' ? 'playing' : 'title';
  });

  const [muted, setMuted] = useState(false);
  const [runSnapshot, setRunSnapshot] = useState<RunSnapshot | null>(null);

  const simRef = useRef<SimulationState>(
    phase === 'editor'
      ? createInitialState(compileDraftToLevelConfig(editorDraft))
      : createInitialState(selectedLevel)
  );
  const [hud, setHud] = useState<HudSnapshot>(() => deriveHudSnapshot(simRef.current));

  const phaseRef = useRef<GamePhase>(phase);
  const selectedLevelRef = useRef<number>(selectedLevel);
  const progressRef = useRef<SavedProgress>(progress);
  const editorDraftRef = useRef<CustomLevelDraft>(editorDraft);
  const savedCustomDraftRef = useRef<CustomLevelDraft | null>(savedCustomDraft);
  const editorToolRef = useRef<EditorTool>(editorTool);
  const playingCustomRef = useRef<boolean>(false);

  const soundRef = useRef<SoundEngine | null>(null);
  const particlesRef = useRef<ParticlePool>(new ParticlePool());
  const viewportRef = useRef<ViewportTransform>({
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  });

  // Unified input state refs (held vs edge-triggered)
  const keysHeldRef = useRef<Set<string>>(new Set());
  const jumpJustPressedRef = useRef(false);
  const jumpJustReleasedRef = useRef(false);
  const ratchetJustPressedRef = useRef(false);
  const pointerDownRef = useRef(false);
  const pointerRightDownRef = useRef(false);
  const pointerClickWorldRef = useRef<Vec2 | null>(null);
  const pointerHoverWorldRef = useRef<Vec2 | null>(null);
  const lastHudKeyRef = useRef<string>('');

  useEffect(() => {
    phaseRef.current = phase;
    const bodyState = phase === 'victory' || phase === 'defeat' ? 'gameover' : phase;
    document.body.dataset.state = bodyState;
  }, [phase]);

  useEffect(() => {
    selectedLevelRef.current = selectedLevel;
  }, [selectedLevel]);

  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  useEffect(() => {
    editorDraftRef.current = editorDraft;
  }, [editorDraft]);

  useEffect(() => {
    savedCustomDraftRef.current = savedCustomDraft;
  }, [savedCustomDraft]);

  useEffect(() => {
    editorToolRef.current = editorTool;
  }, [editorTool]);

  const clearInputs = useCallback(() => {
    keysHeldRef.current.clear();
    jumpJustPressedRef.current = false;
    jumpJustReleasedRef.current = false;
    ratchetJustPressedRef.current = false;
    pointerDownRef.current = false;
    pointerRightDownRef.current = false;
    pointerClickWorldRef.current = null;
  }, []);

  const syncHudImmediate = useCallback((state: SimulationState) => {
    const next = deriveHudSnapshot(state);
    const key = `${next.levelIndex}|${next.levelName}|${next.haulProgress}|${next.pressure}|${next.pressureBand}|${next.currentPhase}|${next.tideRemaining}|${next.lockedCapstans}|${next.activePrompt}|${next.venting}`;
    if (key !== lastHudKeyRef.current) {
      lastHudKeyRef.current = key;
      setHud(next);
    }
  }, []);

  const buildSettledPreview = useCallback((levelOrIndex: number | ReturnType<typeof compileDraftToLevelConfig>) => {
    const previewSim = createInitialState(levelOrIndex);
    for (let i = 0; i < 30; i++) {
      stepSimulation(previewSim, createEmptyInput(), 1 / 60);
    }
    return previewSim;
  }, []);

  const syncEditorPreview = useCallback(
    (draft: CustomLevelDraft) => {
      const compiled = compileDraftToLevelConfig(draft);
      simRef.current = buildSettledPreview(compiled);
      particlesRef.current.clear();
    },
    [buildSettledPreview]
  );

  const startCustomDraft = useCallback(
    (draft: CustomLevelDraft) => {
      const check = validateCustomLevel(draft);
      if (!check.valid) {
        setEditorFeedback(check.reason);
        return;
      }
      soundRef.current?.unlock();
      clearInputs();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      const compiled = compileDraftToLevelConfig(draft);
      const nextSim = createInitialState(compiled);
      simRef.current = nextSim;
      particlesRef.current.clear();
      playingCustomRef.current = true;
      setSelectedLevel(2);
      selectedLevelRef.current = 2;
      setRunSnapshot(null);
      phaseRef.current = 'playing';
      document.body.dataset.state = 'playing';
      setPhase('playing');
      syncHudImmediate(nextSim);
    },
    [clearInputs, syncHudImmediate]
  );

  const startLevel = useCallback(
    (levelIndex: number) => {
      if (levelIndex === 2) {
        const draftToRun = savedCustomDraftRef.current ?? editorDraftRef.current;
        startCustomDraft(draftToRun);
        return;
      }
      soundRef.current?.unlock();
      clearInputs();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      const nextSim = createInitialState(levelIndex);
      simRef.current = nextSim;
      particlesRef.current.clear();
      playingCustomRef.current = false;
      setSelectedLevel(levelIndex);
      selectedLevelRef.current = levelIndex;
      setRunSnapshot(null);
      phaseRef.current = 'playing';
      document.body.dataset.state = 'playing';
      setPhase('playing');
      syncHudImmediate(nextSim);
    },
    [clearInputs, startCustomDraft, syncHudImmediate]
  );

  const handleOpenEditor = useCallback(() => {
    clearInputs();
    soundRef.current?.silenceLoops();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    const activeDraft = editorDraftRef.current;
    syncEditorPreview(activeDraft);
    setEditorFeedback(null);
    setSavedNotice(false);
    setRunSnapshot(null);
    phaseRef.current = 'editor';
    document.body.dataset.state = 'editor';
    setPhase('editor');
  }, [clearInputs, syncEditorPreview]);

  const handleSaveCustomLevel = useCallback(() => {
    const draft = editorDraftRef.current;
    const check = validateCustomLevel(draft);
    if (!check.valid) {
      setEditorFeedback(check.reason);
      return;
    }
    saveCustomDraft(draft);
    setSavedCustomDraft(draft);
    savedCustomDraftRef.current = draft;
    setEditorFeedback(null);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  }, []);

  const handlePlayEditorLevel = useCallback(() => {
    const draft = editorDraftRef.current;
    const check = validateCustomLevel(draft);
    if (!check.valid) {
      setEditorFeedback(check.reason);
      return;
    }
    saveCustomDraft(draft);
    setSavedCustomDraft(draft);
    savedCustomDraftRef.current = draft;
    startCustomDraft(draft);
  }, [startCustomDraft]);

  const handleSelectLevel = useCallback(
    (levelIndex: number) => {
      setSelectedLevel(levelIndex);
      selectedLevelRef.current = levelIndex;
      const previewSim =
        levelIndex === 2
          ? buildSettledPreview(
              compileDraftToLevelConfig(savedCustomDraftRef.current ?? editorDraftRef.current)
            )
          : buildSettledPreview(levelIndex);
      simRef.current = previewSim;
      particlesRef.current.clear();
      syncHudImmediate(previewSim);
    },
    [buildSettledPreview, syncHudImmediate]
  );

  const handlePauseToggle = useCallback(() => {
    if (phaseRef.current === 'playing') {
      clearInputs();
      soundRef.current?.silenceLoops();
      phaseRef.current = 'paused';
      document.body.dataset.state = 'paused';
      setPhase('paused');
    } else if (phaseRef.current === 'paused') {
      clearInputs();
      soundRef.current?.unlock();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      phaseRef.current = 'playing';
      document.body.dataset.state = 'playing';
      setPhase('playing');
    }
  }, [clearInputs]);

  const handleReturnTitle = useCallback(() => {
    clearInputs();
    soundRef.current?.silenceLoops();
    const targetIdx =
      selectedLevelRef.current === 2 && !savedCustomDraftRef.current ? 0 : selectedLevelRef.current;
    setSelectedLevel(targetIdx);
    selectedLevelRef.current = targetIdx;
    const previewSim =
      targetIdx === 2 && savedCustomDraftRef.current
        ? buildSettledPreview(compileDraftToLevelConfig(savedCustomDraftRef.current))
        : buildSettledPreview(targetIdx);
    simRef.current = previewSim;
    particlesRef.current.clear();
    setRunSnapshot(null);
    phaseRef.current = 'title';
    document.body.dataset.state = 'title';
    setPhase('title');
    syncHudImmediate(previewSim);
  }, [buildSettledPreview, clearInputs, syncHudImmediate]);

  const handleToggleMute = useCallback(() => {
    if (!soundRef.current) {
      soundRef.current = new SoundEngine();
    }
    soundRef.current.unlock();
    const nextMuted = soundRef.current.toggleMute();
    setMuted(nextMuted);
  }, []);

  const screenToWorld = useCallback((clientX: number, clientY: number): Vec2 | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const vp = viewportRef.current;
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - vp.offsetX) / vp.scale,
      y: (sy - vp.offsetY) / vp.scale,
    };
  }, []);

  // Initialize sound engine and settle preview state on mount
  useEffect(() => {
    const sound = new SoundEngine();
    soundRef.current = sound;
    if (phaseRef.current === 'title' || phaseRef.current === 'editor') {
      for (let i = 0; i < 30; i++) {
        stepSimulation(simRef.current, createEmptyInput(), 1 / 60);
      }
    }
    syncHudImmediate(simRef.current);
    return () => {
      sound.dispose();
      soundRef.current = null;
    };
  }, [syncHudImmediate]);

  // Keyboard & focus hygiene listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target !== null &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if (phaseRef.current === 'editor') {
        if (code === 'Escape') {
          if (isTyping) {
            target?.blur();
          } else {
            e.preventDefault();
            handleReturnTitle();
          }
          return;
        }
        if (isTyping) return;
        if (code === 'Digit1') setEditorTool('capstan');
        else if (code === 'Digit2') setEditorTool('mooring');
        else if (code === 'Digit3') setEditorTool('eddy');
        else if (code === 'Digit4') setEditorTool('erase');
        return;
      }

      if (phaseRef.current === 'title') {
        if (code === 'Enter' || code === 'Space') {
          e.preventDefault();
          startLevel(selectedLevelRef.current);
        }
        return;
      }

      if (code === 'Escape' || code === 'KeyP') {
        if (phaseRef.current === 'playing' || phaseRef.current === 'paused') {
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
        if (playingCustomRef.current) {
          startCustomDraft(editorDraftRef.current);
        } else {
          startLevel(selectedLevelRef.current);
        }
        return;
      }

      if (phaseRef.current !== 'playing') return;

      if (
        code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight'
      ) {
        e.preventDefault();
      }

      soundRef.current?.unlock();

      if (!e.repeat) {
        if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
          jumpJustPressedRef.current = true;
        }
        if (code === 'KeyE' || code === 'KeyF' || code === 'KeyJ' || code === 'ShiftLeft' || code === 'ShiftRight') {
          ratchetJustPressedRef.current = true;
        }
      }
      keysHeldRef.current.add(code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      keysHeldRef.current.delete(code);
      if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
        jumpJustReleasedRef.current = true;
      }
    };

    const onBlur = () => clearInputs();
    const onVisibilityChange = () => {
      if (document.hidden) {
        clearInputs();
        soundRef.current?.silenceLoops();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [clearInputs, handlePauseToggle, handleReturnTitle, handleToggleMute, startCustomDraft, startLevel]);

  // Isolated Canvas Mount, ResizeObserver & 60fps requestAnimationFrame Loop
  useEffect(() => {
    const container = mountRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(320, Math.floor(rect.width));
      const height = Math.max(240, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      const scale = Math.min(width / WORLD_WIDTH, height / WORLD_HEIGHT);
      const offsetX = (width - WORLD_WIDTH * scale) * 0.5;
      const offsetY = (height - WORLD_HEIGHT * scale) * 0.5;

      viewportRef.current = { width, height, scale, offsetX, offsetY };
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);
      const timeSec = now / 1000;

      const sim = simRef.current;
      const currentPhase = phaseRef.current;

      if (currentPhase === 'playing') {
        const held = keysHeldRef.current;
        const input = createEmptyInput();
        input.left = held.has('KeyA') || held.has('ArrowLeft');
        input.right = held.has('KeyD') || held.has('ArrowRight');
        input.jumpHeld = held.has('Space') || held.has('KeyW') || held.has('ArrowUp');
        input.jumpJustPressed = jumpJustPressedRef.current;
        input.jumpJustReleased = jumpJustReleasedRef.current;
        input.ratchetHeld =
          held.has('KeyE') ||
          held.has('KeyF') ||
          held.has('KeyJ') ||
          held.has('ShiftLeft') ||
          held.has('ShiftRight');
        input.ratchetJustPressed = ratchetJustPressedRef.current;
        input.ventHeld =
          held.has('KeyS') || held.has('ArrowDown') || held.has('KeyV') || pointerRightDownRef.current;
        input.pointerClickWorld = pointerClickWorldRef.current;
        input.pointerHoldWorld = pointerDownRef.current ? pointerHoverWorldRef.current : null;

        // Consume single-frame edge triggers
        jumpJustPressedRef.current = false;
        jumpJustReleasedRef.current = false;
        ratchetJustPressedRef.current = false;
        pointerClickWorldRef.current = null;

        stepSimulation(sim, input, dt);
        particlesRef.current.emitForEvents(sim.events);
        particlesRef.current.update(dt);
        soundRef.current?.playEvents(sim.events, sim);
        soundRef.current?.updateContinuous(sim, sim.outcome === 'none');
        syncHudImmediate(sim);

        // Transition to Victory / Defeat modal after brief outcome beat
        if (sim.outcome !== 'none' && sim.outcomeBeatTimer <= 0) {
          const prevProg = progressRef.current;
          const prevBest = prevProg.bestTimes[sim.levelIndex];
          const isVictory = sim.outcome === 'victory';
          let nextBest = prevBest ?? null;
          let isNewBest = false;

          if (isVictory) {
            if (prevBest === undefined || sim.elapsedTime < prevBest) {
              nextBest = sim.elapsedTime;
              isNewBest = true;
            }
            const nextUnlocked = Math.min(
              LEVELS.length - 1,
              Math.max(prevProg.highestUnlockedLevel, sim.levelIndex + 1)
            );
            const updated: SavedProgress = {
              highestUnlockedLevel: nextUnlocked,
              bestTimes: {
                ...prevProg.bestTimes,
                [sim.levelIndex]: nextBest!,
              },
            };
            saveProgress(updated);
            progressRef.current = updated;
            setProgress(updated);
          }

          const frozen: RunSnapshot = {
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
          };

          clearInputs();
          soundRef.current?.silenceLoops();
          setRunSnapshot(frozen);
          const nextPhase: GamePhase = isVictory ? 'victory' : 'defeat';
          phaseRef.current = nextPhase;
          document.body.dataset.state = 'gameover';
          setPhase(nextPhase);
        }
      } else if (currentPhase === 'title' || currentPhase === 'editor') {
        // Live atmospheric water & barge motion on Title Screen and Level Editor
        sim.barge.bobOffset = Math.sin(timeSec * 2.1) * 4;
        sim.barge.tiltAngle = Math.cos(timeSec * 1.7) * 0.025;
        particlesRef.current.update(dt);
        soundRef.current?.updateContinuous(sim, false);
      } else {
        soundRef.current?.updateContinuous(sim, false);
      }

      // Render full-bleed backdrop + centered responsive 1280x720 world
      const vp = viewportRef.current;
      const dpr = canvas.width / vp.width;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Seamless full-bleed sky & ocean edge fill (eliminates letterbox seams!)
      const isMoon = sim.level.theme === 'moontide_basin';
      const waterScreenY = vp.offsetY + sim.level.waterLevelY * vp.scale;
      ctx.fillStyle = isMoon ? '#0E1C28' : '#BDD5DD';
      ctx.fillRect(0, 0, vp.width, Math.max(0, waterScreenY));
      ctx.fillStyle = isMoon ? '#0C313E' : '#155160';
      ctx.fillRect(0, Math.max(0, waterScreenY), vp.width, vp.height);

      ctx.save();
      ctx.translate(vp.offsetX, vp.offsetY);
      ctx.scale(vp.scale, vp.scale);
      renderScene(ctx, sim, particlesRef.current, {
        hoverWorld: pointerHoverWorldRef.current,
        isTitleScreen: currentPhase === 'title' || currentPhase === 'editor',
        timeNow: timeSec,
        editorOverlay:
          currentPhase === 'editor'
            ? {
                tool: editorToolRef.current,
                draft: editorDraftRef.current,
              }
            : null,
      });
      ctx.restore();

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [clearInputs, syncHudImmediate]);

  // Pointer handlers on canvas (Left-click capstan/move in playing; tool placement in editor)
  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const worldPt = screenToWorld(e.clientX, e.clientY);
      if (!worldPt) return;
      pointerHoverWorldRef.current = worldPt;

      if (phaseRef.current === 'editor') {
        if (e.button !== 0) return;
        soundRef.current?.unlock();
        const activeTool = editorToolRef.current;
        const currentDraft = editorDraftRef.current;

        if (activeTool === 'capstan') {
          const res = placeCapstan(currentDraft, worldPt.x, worldPt.y);
          setEditorFeedback(res.message);
          if (res.placed) {
            setEditorDraft(res.draft);
            editorDraftRef.current = res.draft;
            syncEditorPreview(res.draft);
            setSavedNotice(false);
            soundRef.current?.playEvents([{ type: 'ratchet_click', x: worldPt.x, y: worldPt.y, intensity: 0.6 }]);
          }
        } else if (activeTool === 'mooring') {
          const res = placeMooringPost(currentDraft, worldPt.x);
          setEditorFeedback(null);
          setEditorDraft(res.draft);
          editorDraftRef.current = res.draft;
          syncEditorPreview(res.draft);
          setSavedNotice(false);
          soundRef.current?.playEvents([{ type: 'pawl_lock', x: worldPt.x, y: worldPt.y, intensity: 0.8 }]);
        } else if (activeTool === 'eddy') {
          const res = placeEddyZone(currentDraft, worldPt.x, worldPt.y);
          setEditorFeedback(res.message);
          if (res.placed) {
            setEditorDraft(res.draft);
            editorDraftRef.current = res.draft;
            syncEditorPreview(res.draft);
            setSavedNotice(false);
            soundRef.current?.playEvents([{ type: 'eddy_telegraph', x: worldPt.x, y: worldPt.y, intensity: 0.7 }]);
          }
        } else if (activeTool === 'erase') {
          const res = eraseAtPoint(currentDraft, worldPt.x, worldPt.y);
          if (res.erased) {
            setEditorFeedback(null);
            setEditorDraft(res.draft);
            editorDraftRef.current = res.draft;
            syncEditorPreview(res.draft);
            setSavedNotice(false);
            soundRef.current?.playEvents([{ type: 'land', x: worldPt.x, y: worldPt.y, intensity: 0.6 }]);
          } else {
            setEditorFeedback('Click directly on a capstan rig or eddy zone to erase it.');
          }
        }
        return;
      }

      if (phaseRef.current !== 'playing') return;
      soundRef.current?.unlock();

      if (e.button === 2) {
        pointerRightDownRef.current = true;
      } else {
        pointerDownRef.current = true;
        pointerClickWorldRef.current = worldPt;
        ratchetJustPressedRef.current = true;
      }
    },
    [screenToWorld, syncEditorPreview]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const worldPt = screenToWorld(e.clientX, e.clientY);
      pointerHoverWorldRef.current = worldPt;
    },
    [screenToWorld]
  );

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button === 2) {
      pointerRightDownRef.current = false;
    } else {
      pointerDownRef.current = false;
    }
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0d222c]">
      {/* Isolated Canvas Mount Container — never remounts on HUD updates */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full">
        <canvas
          ref={canvasRef}
          data-testid="game-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => {
            pointerDownRef.current = false;
            pointerRightDownRef.current = false;
            pointerHoverWorldRef.current = null;
          }}
          onContextMenu={(e) => e.preventDefault()}
          className="block w-full h-full touch-none cursor-crosshair"
        />
      </div>

      {/* Title Screen Overlay */}
      {phase === 'title' && (
        <TitleOverlay
          selectedLevel={selectedLevel}
          highestUnlockedLevel={progress.highestUnlockedLevel}
          bestTimes={progress.bestTimes}
          savedCustomName={savedCustomDraft ? savedCustomDraft.name : null}
          onSelectLevel={handleSelectLevel}
          onStart={() => startLevel(selectedLevel)}
          onOpenEditor={handleOpenEditor}
        />
      )}

      {/* Custom Tidepool Level Editor Overlay */}
      {phase === 'editor' && (
        <LevelEditorHud
          draft={editorDraft}
          tool={editorTool}
          feedbackMessage={editorFeedback}
          savedNotice={savedNotice}
          onSelectTool={(nextTool) => {
            setEditorTool(nextTool);
            setEditorFeedback(null);
          }}
          onChangeName={(nextName) => {
            const updated = { ...editorDraftRef.current, name: nextName };
            setEditorDraft(updated);
            editorDraftRef.current = updated;
            setSavedNotice(false);
          }}
          onChangeTheme={(theme) => {
            const updated = { ...editorDraftRef.current, theme };
            setEditorDraft(updated);
            editorDraftRef.current = updated;
            syncEditorPreview(updated);
            setSavedNotice(false);
          }}
          onSelectTemplate={(templateIndex) => {
            const updated = createDraftFromTemplate(templateIndex, editorDraftRef.current.name);
            setEditorDraft(updated);
            editorDraftRef.current = updated;
            syncEditorPreview(updated);
            setEditorFeedback(null);
            setSavedNotice(false);
          }}
          onCycleTideTimer={() => {
            const cur = editorDraftRef.current.tideTimeLimit;
            const nextLimit = cur === null ? 90 : cur === 90 ? 60 : null;
            const updated = { ...editorDraftRef.current, tideTimeLimit: nextLimit };
            setEditorDraft(updated);
            editorDraftRef.current = updated;
            syncEditorPreview(updated);
            setSavedNotice(false);
          }}
          onSave={handleSaveCustomLevel}
          onPlay={handlePlayEditorLevel}
          onBackTitle={handleReturnTitle}
        />
      )}

      {/* Active Playing HUD */}
      {phase === 'playing' && (
        <GameHud
          hud={hud}
          muted={muted}
          onToggleMute={handleToggleMute}
          onPause={handlePauseToggle}
          onRestart={() =>
            playingCustomRef.current
              ? startCustomDraft(editorDraftRef.current)
              : startLevel(selectedLevel)
          }
        />
      )}

      {/* Pause / Victory / Defeat Status Modal */}
      {(phase === 'paused' || phase === 'victory' || phase === 'defeat') && (
        <StatusModal
          phase={phase}
          levelIndex={selectedLevel}
          isCustomLevel={playingCustomRef.current}
          customLevelName={editorDraft.name}
          snapshot={runSnapshot}
          onResume={handlePauseToggle}
          onRestart={() =>
            playingCustomRef.current
              ? startCustomDraft(editorDraftRef.current)
              : startLevel(selectedLevel)
          }
          onNextLevel={() => startLevel(Math.min(LEVELS.length - 1, selectedLevel + 1))}
          onReturnEditor={playingCustomRef.current ? handleOpenEditor : undefined}
          onReturnTitle={handleReturnTitle}
        />
      )}
    </main>
  );
}
