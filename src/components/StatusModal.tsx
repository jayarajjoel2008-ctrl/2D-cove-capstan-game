import React from 'react';
import { LEVELS } from '../game/levels';
import { GamePhase, RunSnapshot } from '../game/types';

interface StatusModalProps {
  phase: Extract<GamePhase, 'paused' | 'victory' | 'defeat'>;
  levelIndex: number;
  isCustomLevel: boolean;
  customLevelName?: string;
  snapshot: RunSnapshot | null;
  onResume: () => void;
  onRestart: () => void;
  onNextLevel: () => void;
  onReturnEditor?: () => void;
  onReturnTitle: () => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  phase,
  levelIndex,
  isCustomLevel,
  customLevelName,
  snapshot,
  onResume,
  onRestart,
  onNextLevel,
  onReturnEditor,
  onReturnTitle,
}) => {
  const hasNextLevel = !isCustomLevel && levelIndex < LEVELS.length - 1;
  const levelName =
    snapshot?.levelName ??
    (isCustomLevel ? customLevelName || 'Custom Cove' : LEVELS[levelIndex]?.name ?? 'Sheltered Cove');

  const heading =
    phase === 'paused'
      ? 'Haul Paused'
      : phase === 'victory'
        ? isCustomLevel
          ? 'Custom Cove Cleared'
          : hasNextLevel
            ? 'Barge Moored'
            : 'Cove Mastered'
        : snapshot?.defeatReason === 'tide_blocked'
          ? 'Moon-Tide Blocked Route'
          : 'Pressure Redline Blowout';

  const subtitle =
    phase === 'paused'
      ? isCustomLevel
        ? `Custom · ${levelName}`
        : `Level ${levelIndex + 1} · ${levelName}`
      : phase === 'victory'
        ? isCustomLevel
          ? 'Your custom tidepool capstan rig hauled the barge safely to the mooring post.'
          : hasNextLevel
            ? 'Anchor chains held steady. Moon-Tide Basin is now unlocked.'
            : 'All sheltered cove barges moored safely against the moon-tide.'
        : snapshot?.defeatReason === 'tide_blocked'
          ? 'Receding moon-tide eddies sealed the channel before docking.'
          : 'The central pressure gauge exceeded redline and blew a manifold seal.';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(7, 18, 25, 0.74)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-modal-title"
    >
      <div
        className="w-full max-w-md rounded-xl p-6 sm:p-7 flex flex-col gap-5 text-center"
        style={{
          backgroundColor: '#102430',
          border:
            phase === 'defeat'
              ? '1px solid rgba(228, 82, 69, 0.55)'
              : phase === 'victory'
                ? '1px solid rgba(67, 201, 139, 0.55)'
                : '1px solid rgba(217, 155, 43, 0.45)',
          boxShadow: '0 22px 48px rgba(4, 12, 18, 0.65)',
        }}
      >
        <div className="flex flex-col gap-1.5">
          <h2
            id="status-modal-title"
            className="font-display text-3xl font-bold text-[#F6F1E7] tracking-tight"
          >
            {heading}
          </h2>
          <p className="text-sm text-[#B7CFD7] leading-relaxed">{subtitle}</p>
        </div>

        {/* Frozen End-of-Run Tabular Metrics */}
        {snapshot && phase !== 'paused' && (
          <div className="grid grid-cols-3 gap-2.5">
            <div
              className="rounded-lg py-3 px-2"
              style={{
                backgroundColor: 'rgba(18, 43, 56, 0.85)',
                border: '1px solid rgba(155, 194, 206, 0.16)',
              }}
            >
              <div className="text-[11px] uppercase tracking-wider text-[#9BBCC7]">
                {phase === 'victory' ? 'Clear Time' : 'Haul'}
              </div>
              <div className="text-xl font-bold font-mono-tabular text-[#F6F1E7] mt-1">
                {phase === 'victory' ? `${snapshot.clearTime.toFixed(1)}s` : `${snapshot.haulProgress}%`}
              </div>
            </div>

            <div
              className="rounded-lg py-3 px-2"
              style={{
                backgroundColor: 'rgba(18, 43, 56, 0.85)',
                border: '1px solid rgba(155, 194, 206, 0.16)',
              }}
            >
              <div className="text-[11px] uppercase tracking-wider text-[#9BBCC7]">Peak Gauge</div>
              <div
                className="text-xl font-bold font-mono-tabular mt-1"
                style={{ color: snapshot.peakPressure >= 85 ? '#E45245' : '#E8B13E' }}
              >
                {snapshot.peakPressure}%
              </div>
            </div>

            <div
              className="rounded-lg py-3 px-2"
              style={{
                backgroundColor: 'rgba(18, 43, 56, 0.85)',
                border: '1px solid rgba(155, 194, 206, 0.16)',
              }}
            >
              <div className="text-[11px] uppercase tracking-wider text-[#9BBCC7]">
                {phase === 'victory' && snapshot.bestTime !== null ? 'Best Time' : 'Chains'}
              </div>
              <div className="text-xl font-bold font-mono-tabular text-[#43C98B] mt-1">
                {phase === 'victory' && snapshot.bestTime !== null
                  ? `${snapshot.bestTime.toFixed(1)}s`
                  : `${snapshot.chainsWrapped}`}
              </div>
            </div>
          </div>
        )}

        {/* Primary & Secondary Action Buttons */}
        <div className="flex flex-col gap-2.5 pt-1">
          {phase === 'paused' && (
            <button
              type="button"
              onClick={onResume}
              className="w-full py-3 px-5 rounded-lg text-sm font-bold text-[#0E1E26] cursor-pointer transition-transform active:scale-[0.98] whitespace-nowrap"
              style={{ backgroundColor: '#E8B13E', boxShadow: '0 3px 0 #9D6E17' }}
            >
              Resume Haul
            </button>
          )}

          {phase === 'victory' && hasNextLevel && (
            <button
              type="button"
              data-start="true"
              onClick={onNextLevel}
              className="w-full py-3 px-5 rounded-lg text-sm font-bold text-[#0E1E26] cursor-pointer transition-transform active:scale-[0.98] whitespace-nowrap"
              style={{ backgroundColor: '#43C98B', boxShadow: '0 3px 0 #1F7E52' }}
            >
              Next Level · Moon-Tide Basin
            </button>
          )}

          {(phase === 'defeat' || (phase === 'victory' && !hasNextLevel)) && (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="w-full py-3 px-5 rounded-lg text-sm font-bold text-[#0E1E26] cursor-pointer transition-transform active:scale-[0.98] whitespace-nowrap"
              style={{ backgroundColor: '#E8B13E', boxShadow: '0 3px 0 #9D6E17' }}
            >
              {phase === 'victory' ? 'Play Again' : 'Try Again'}
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            {(phase === 'paused' || (phase === 'victory' && hasNextLevel)) && (
              <button
                type="button"
                onClick={onRestart}
                className="py-2.5 px-4 rounded-lg text-sm font-semibold text-[#EEF5F7] hover:bg-[#1B3A4B] transition-colors cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: '#163140',
                  border: '1px solid rgba(155, 194, 206, 0.25)',
                }}
              >
                Restart Level
              </button>
            )}

            {isCustomLevel && onReturnEditor && (
              <button
                type="button"
                onClick={onReturnEditor}
                className={`py-2.5 px-4 rounded-lg text-sm font-semibold text-[#F7D574] hover:bg-[#1B3A4B] transition-colors cursor-pointer whitespace-nowrap ${
                  phase === 'paused' ? 'col-span-2' : ''
                }`}
                style={{
                  backgroundColor: '#163140',
                  border: '1px solid rgba(217, 155, 43, 0.38)',
                }}
              >
                Back to Editor
              </button>
            )}

            <button
              type="button"
              onClick={onReturnTitle}
              className={`py-2.5 px-4 rounded-lg text-sm font-semibold text-[#C9DDE3] hover:bg-[#1B3A4B] transition-colors cursor-pointer whitespace-nowrap ${
                !isCustomLevel && (phase === 'defeat' || (phase === 'victory' && !hasNextLevel))
                  ? 'col-span-2'
                  : phase === 'paused' && isCustomLevel
                    ? ''
                    : ''
              }`}
              style={{
                backgroundColor: '#132B38',
                border: '1px solid rgba(155, 194, 206, 0.22)',
              }}
            >
              Title Screen
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
