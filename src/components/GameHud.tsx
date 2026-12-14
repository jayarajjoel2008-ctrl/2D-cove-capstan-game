import React from 'react';
import { computePressurePulseMetrics } from '../game/pressureGauge';
import { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  muted,
  onToggleMute,
  onPause,
  onRestart,
}) => {
  const pressureColor =
    hud.pressureBand === 'REDLINE'
      ? '#E45245'
      : hud.pressureBand === 'CAUTION'
        ? '#E8B13E'
        : '#43C98B';

  const pressurePulse = computePressurePulseMetrics(hud.pressure, hud.venting);
  const pulseRgb = pressurePulse.isRedline ? '228, 82, 69' : '232, 138, 62';
  const needleRad = (pressurePulse.needleAngleDeg * Math.PI) / 180;
  const needleX = 12 + Math.cos(needleRad) * 5.2;
  const needleY = 13 + Math.sin(needleRad) * 5.2;

  const pressureGaugeStyle = {
    backgroundColor: 'rgba(11, 28, 37, 0.88)',
    border:
      hud.pressureBand === 'REDLINE'
        ? '1px solid rgba(228, 82, 69, 0.85)'
        : pressurePulse.active
          ? `1px solid rgba(${pulseRgb}, ${(0.45 + pressurePulse.intensity * 0.4).toFixed(2)})`
          : '1px solid rgba(217, 155, 43, 0.36)',
    boxShadow: '0 6px 18px rgba(5, 14, 20, 0.45)',
    '--pressure-pulse-duration': `${pressurePulse.durationMs}ms`,
    '--pressure-pulse-scale': `${pressurePulse.iconScale}`,
    '--pressure-pulse-spread': `${pressurePulse.glowSpreadPx}px`,
    '--pressure-pulse-glow': `rgba(${pulseRgb}, ${pressurePulse.glowAlpha})`,
    '--pressure-pulse-inset': `rgba(${pulseRgb}, ${(pressurePulse.glowAlpha * 0.32).toFixed(3)})`,
    '--pressure-bar-glow-alpha': `${(0.32 + pressurePulse.intensity * 0.56).toFixed(2)}`,
  } as React.CSSProperties;

  const currentLabel =
    hud.currentPhase === 'surge'
      ? 'SURGE CURRENT'
      : hud.currentPhase === 'telegraph'
        ? 'SURGE BUILDING'
        : 'CALM TIDE';

  const currentAccent =
    hud.currentPhase === 'surge'
      ? '#F08C4B'
      : hud.currentPhase === 'telegraph'
        ? '#E8B13E'
        : '#6BD1DE';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* Top Perimeter Clusters — leaves >=85% of viewport open */}
      <div className="flex items-start justify-between gap-3 w-full">
        {/* Top-Left Cluster: Stage, Barge Haul Progress, Shifting Current & Moon-Tide Timer */}
        <div
          className="px-3.5 py-2.5 rounded-lg flex flex-col gap-1.5 min-w-[205px] max-w-[270px]"
          style={{
            backgroundColor: 'rgba(11, 28, 37, 0.86)',
            border: '1px solid rgba(217, 155, 43, 0.36)',
            boxShadow: '0 6px 18px rgba(5, 14, 20, 0.42)',
          }}
        >
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[11px] font-semibold tracking-wider uppercase text-[#B5CED6] whitespace-nowrap">
              {hud.levelIndex >= 2 ? `CUSTOM · ${hud.levelName}` : `L${hud.levelIndex + 1} · ${hud.levelName}`}
            </span>
            <span
              className="text-lg font-bold font-mono-tabular text-[#F6F1E7] leading-none"
              data-testid="hud-haul-progress"
            >
              {hud.haulProgress}%
            </span>
          </div>

          {/* Barge Haul Progress Bar */}
          <div className="w-full h-2.5 rounded-sm overflow-hidden bg-[#193846] border border-[#2C5566]">
            <div
              className="h-full origin-left"
              style={{
                width: '100%',
                transform: `scaleX(${Math.max(0.01, hud.haulProgress / 100)})`,
                backgroundColor: hud.haulProgress >= 85 ? '#43C98B' : '#E8B13E',
              }}
            />
          </div>

          {/* Shifting Current + Optional Level 2 Moon-Tide Countdown */}
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular pt-0.5">
            <span className="flex items-center gap-1.5 font-semibold" style={{ color: currentAccent }}>
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
                <path
                  d="M20 8c-2 0-3-2-5-2s-3 2-5 2-3-2-5-2M20 14c-2 0-3-2-5-2s-3 2-5 2-3-2-5-2M7 18l-3-3 3-3"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>{currentLabel}</span>
            </span>

            {hud.tideRemaining !== null && (
              <span
                className="font-semibold whitespace-nowrap"
                style={{ color: hud.tideRemaining <= 20 ? '#E45245' : '#A9DCE8' }}
                data-testid="hud-tide-timer"
              >
                Tide {hud.tideRemaining}s
              </span>
            )}
          </div>
        </div>

        {/* Top-Center Cluster: Central Pressure Gauge (Redline Critical Readout) */}
        <div
          data-testid="hud-pressure-gauge"
          data-pressure-pulse={
            pressurePulse.active ? (pressurePulse.isRedline ? 'redline' : 'approaching') : 'idle'
          }
          className={`px-4 py-2.5 rounded-lg flex flex-col gap-1.5 min-w-[215px] sm:min-w-[255px] transition-colors ${
            pressurePulse.active ? 'pressure-gauge-pulsing' : ''
          }`}
          style={pressureGaugeStyle}
        >
          <div className="flex items-baseline justify-between gap-3">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider uppercase text-[#C9D8DE]">
              <svg
                viewBox="0 0 24 24"
                className={`w-4 h-4 shrink-0 ${pressurePulse.active ? 'pressure-dial-pulsing' : ''}`}
                aria-hidden="true"
              >
                <circle
                  cx="12"
                  cy="13"
                  r="8.5"
                  fill="#132B38"
                  stroke={pressurePulse.isRedline ? '#E45245' : '#E8B13E'}
                  strokeWidth="2"
                />
                <path d="M16.5 8.5 A6 6 0 0 1 18 13" fill="none" stroke="#E45245" strokeWidth="2.4" />
                <line
                  x1="12"
                  y1="13"
                  x2={needleX.toFixed(2)}
                  y2={needleY.toFixed(2)}
                  stroke={pressurePulse.isRedline ? '#FF8B7F' : '#F6F1E7'}
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle cx="12" cy="13" r="1.4" fill="#F6F1E7" />
              </svg>
              <span>Pressure</span>
            </span>

            <div className="flex items-baseline gap-2">
              <span
                className={`text-[11px] font-mono-tabular font-semibold tracking-wider ${
                  pressurePulse.active ? 'pressure-bar-pulsing' : ''
                }`}
                style={{ color: pressureColor }}
                data-testid="hud-pressure-band"
              >
                {hud.venting ? 'VENTING' : hud.pressureBand}
              </span>
              <span
                className={`text-xl font-bold font-mono-tabular leading-none ${
                  pressurePulse.active ? 'pressure-dial-pulsing' : ''
                }`}
                style={{ color: pressureColor }}
                data-testid="hud-pressure-value"
              >
                {hud.pressure}%
              </span>
            </div>
          </div>

          {/* Continuous Pressure Bar with Redline Tick Marker at 82% */}
          <div className="relative w-full h-3 rounded-sm overflow-hidden bg-[#17303C] border border-[#2C4B59]">
            {/* Redline danger zone band */}
            <div
              className={`absolute top-0 bottom-0 right-0 ${
                pressurePulse.active ? 'pressure-bar-pulsing' : ''
              }`}
              style={{
                width: '18%',
                backgroundColor: 'rgba(228, 82, 69, 0.28)',
                borderLeft: '2px solid rgba(228, 82, 69, 0.9)',
              }}
            />
            <div
              className="relative h-full origin-left overflow-hidden"
              style={{
                width: '100%',
                transform: `scaleX(${Math.max(0.005, hud.pressure / 100)})`,
                backgroundColor: pressureColor,
              }}
            >
              {pressurePulse.active && (
                <div
                  className="absolute inset-0 pressure-bar-pulsing"
                  style={{
                    background:
                      'linear-gradient(90deg, rgba(255, 255, 255, 0) 45%, rgba(255, 244, 224, 0.55) 100%)',
                  }}
                />
              )}
            </div>
          </div>
        </div>

        {/* Top-Right Utility Square Icon Buttons: Mute [M], Restart [R], Pause [P] */}
        <div className="flex items-center gap-2 pointer-events-auto shrink-0">
          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
            title="Mute (M)"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-10 h-10 rounded-lg flex items-center justify-center text-[#EEF5F7] hover:text-[#F2C14E] transition-colors cursor-pointer"
            style={{
              backgroundColor: 'rgba(11, 28, 37, 0.86)',
              border: '1px solid rgba(217, 155, 43, 0.34)',
            }}
          >
            {muted ? (
              <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
                <path
                  d="M11 5L6 9H3v6h3l5 4V5zM22 9l-6 6M16 9l6 6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
                <path
                  d="M11 5L6 9H3v6h3l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Restart level (R)"
            title="Restart (R)"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className="w-10 h-10 rounded-lg flex items-center justify-center text-[#EEF5F7] hover:text-[#F2C14E] transition-colors cursor-pointer"
            style={{
              backgroundColor: 'rgba(11, 28, 37, 0.86)',
              border: '1px solid rgba(217, 155, 43, 0.34)',
            }}
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
              <path
                d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause game (P or Escape)"
            title="Pause (P / Esc)"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="w-10 h-10 rounded-lg flex items-center justify-center text-[#EEF5F7] hover:text-[#F2C14E] transition-colors cursor-pointer"
            style={{
              backgroundColor: 'rgba(11, 28, 37, 0.86)',
              border: '1px solid rgba(217, 155, 43, 0.34)',
            }}
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
              <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" />
              <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" />
            </svg>
          </button>
        </div>
      </div>

      {/* Bottom Safe-Margin Contextual Hint (only when relevant, never obscures cove action) */}
      <div className="w-full flex justify-center pb-0.5">
        {hud.activePrompt && (
          <div
            className="px-4 py-1.5 rounded-md text-xs font-medium text-[#F6F1E7] tracking-wide"
            style={{
              backgroundColor: 'rgba(10, 26, 35, 0.84)',
              border: '1px solid rgba(217, 155, 43, 0.35)',
            }}
          >
            {hud.activePrompt}
          </div>
        )}
      </div>
    </div>
  );
};
