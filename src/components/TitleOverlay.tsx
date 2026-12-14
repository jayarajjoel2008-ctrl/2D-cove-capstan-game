import React from 'react';
import { LEVELS } from '../game/levels';

interface TitleOverlayProps {
  selectedLevel: number;
  highestUnlockedLevel: number;
  bestTimes: Record<number, number>;
  savedCustomName: string | null;
  onSelectLevel: (index: number) => void;
  onStart: () => void;
  onOpenEditor: () => void;
}

function formatBest(seconds?: number): string {
  if (seconds === undefined) return 'Not cleared';
  return `Best ${seconds.toFixed(1)}s`;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  selectedLevel,
  highestUnlockedLevel,
  bestTimes,
  savedCustomName,
  onSelectLevel,
  onStart,
  onOpenEditor,
}) => {
  const isMoonPreview = selectedLevel === 1;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between px-6 py-7 md:px-10 md:py-9">
      {/* Upper calm negative-space sky zone: bespoke nautical SVG title lockup + Start CTA */}
      <div className="flex flex-col items-center text-center mt-1 md:mt-2 pointer-events-auto">
        <div
          className="px-7 py-5 rounded-xl flex flex-col items-center gap-4 max-w-2xl w-full"
          style={{
            backgroundColor: isMoonPreview
              ? 'rgba(11, 24, 34, 0.72)'
              : 'rgba(13, 33, 44, 0.76)',
            border: '1px solid rgba(217, 155, 43, 0.42)',
            boxShadow: '0 18px 40px rgba(7, 18, 25, 0.38)',
          }}
        >
          {/* Bespoke inline SVG Title Emblem & Lockup */}
          <svg
            viewBox="0 0 460 112"
            className="w-full max-w-[390px] h-auto"
            role="img"
            aria-label="Cove Capstan"
          >
            {/* Brass nautical crest ornament */}
            <g transform="translate(230, 22)">
              <line x1="-125" y1="0" x2="-36" y2="0" stroke="#D99B2B" strokeWidth="1.6" opacity="0.7" />
              <line x1="36" y1="0" x2="125" y2="0" stroke="#D99B2B" strokeWidth="1.6" opacity="0.7" />
              {/* Capstan drum & chain icon */}
              <circle cx="0" cy="0" r="15" fill="#132A36" stroke="#F2C14E" strokeWidth="2.2" />
              <circle cx="0" cy="0" r="6" fill="#D99B2B" />
              <line x1="-22" y1="0" x2="-13" y2="0" stroke="#F2C14E" strokeWidth="3" strokeLinecap="round" />
              <line x1="13" y1="0" x2="22" y2="0" stroke="#F2C14E" strokeWidth="3" strokeLinecap="round" />
              <line x1="0" y1="-19" x2="0" y2="-13" stroke="#F2C14E" strokeWidth="2.6" strokeLinecap="round" />
              <line x1="0" y1="13" x2="0" y2="19" stroke="#F2C14E" strokeWidth="2.6" strokeLinecap="round" />
            </g>

            {/* Primary Display Wordmark */}
            <text
              x="230"
              y="80"
              textAnchor="middle"
              fill="#F6F1E7"
              stroke="#0B1E28"
              strokeWidth="5"
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '48px',
                fontWeight: 700,
                letterSpacing: '0.03em',
                paintOrder: 'stroke fill',
              }}
            >
              Cove Capstan
            </text>

            {/* Subtle wave underline */}
            <path
              d="M 118 98 Q 146 91, 174 98 T 230 98 T 286 98 T 342 98"
              fill="none"
              stroke="#57B8C9"
              strokeWidth="2.2"
              strokeLinecap="round"
              opacity="0.85"
            />
          </svg>

          {/* Stage Selector (Level 2 locked until Level 1 cleared; Saved Custom Cove if created) */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
            {LEVELS.map((lvl) => {
              const locked = lvl.index > highestUnlockedLevel;
              const active = selectedLevel === lvl.index;
              return (
                <button
                  key={lvl.id}
                  type="button"
                  disabled={locked}
                  onClick={() => onSelectLevel(lvl.index)}
                  aria-label={
                    locked
                      ? `Level ${lvl.index + 1}: ${lvl.name} (Locked)`
                      : `Select Level ${lvl.index + 1}: ${lvl.name}`
                  }
                  className="px-3.5 py-2 rounded-lg text-left transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-[#F2C14E] whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-70"
                  style={{
                    backgroundColor: active
                      ? 'rgba(217, 155, 43, 0.24)'
                      : 'rgba(17, 42, 54, 0.78)',
                    border: active
                      ? '1px solid #F2C14E'
                      : '1px solid rgba(155, 194, 206, 0.28)',
                  }}
                >
                  <div className="text-xs font-semibold text-[#F6F1E7] leading-tight">
                    Level {lvl.index + 1} · {lvl.name}
                  </div>
                  <div className="text-[11px] font-mono-tabular text-[#C4DCE3] mt-0.5">
                    {locked ? 'Locked · Clear Level 1' : formatBest(bestTimes[lvl.index])}
                  </div>
                </button>
              );
            })}

            {savedCustomName && (
              <button
                type="button"
                onClick={() => onSelectLevel(2)}
                aria-label={`Select Custom Level: ${savedCustomName}`}
                className="px-3.5 py-2 rounded-lg text-left transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-[#F2C14E] whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  backgroundColor:
                    selectedLevel === 2
                      ? 'rgba(217, 155, 43, 0.24)'
                      : 'rgba(17, 42, 54, 0.78)',
                  border:
                    selectedLevel === 2
                      ? '1px solid #F2C14E'
                      : '1px solid rgba(126, 230, 248, 0.35)',
                }}
              >
                <div className="text-xs font-semibold text-[#F6F1E7] leading-tight">
                  Custom · {savedCustomName}
                </div>
                <div className="text-[11px] font-mono-tabular text-[#8BE8F9] mt-0.5">
                  {formatBest(bestTimes[2])}
                </div>
              </button>
            )}
          </div>

          {/* Primary Start CTA + Secondary Level Editor Action */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="px-8 py-3 rounded-lg text-base font-bold tracking-wide text-[#0E1E26] transition-transform duration-150 active:scale-[0.98] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F6F1E7] cursor-pointer whitespace-nowrap shrink-0"
              style={{
                backgroundColor: '#E8B13E',
                boxShadow: '0 4px 0 #9D6E17, 0 8px 20px rgba(0, 0, 0, 0.35)',
              }}
            >
              Start Game
            </button>

            <button
              type="button"
              onClick={onOpenEditor}
              className="px-5 py-3 rounded-lg text-sm font-semibold text-[#EEF5F7] hover:bg-[#1B3A4B] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2C14E] cursor-pointer whitespace-nowrap shrink-0"
              style={{
                backgroundColor: '#163140',
                border: '1px solid rgba(155, 194, 206, 0.32)',
              }}
            >
              Level Editor
            </button>
          </div>
        </div>
      </div>

      {/* Bottom safe-margin flat borderless control-hint line */}
      <div className="w-full text-center pointer-events-none">
        <p className="text-xs sm:text-sm font-medium text-[#EEF5F7] hud-text-shadow tracking-wide">
          A / D Move · Space Jump · E or Click Ratchet · S Vent Pressure · Esc Pause
        </p>
      </div>
    </div>
  );
};
