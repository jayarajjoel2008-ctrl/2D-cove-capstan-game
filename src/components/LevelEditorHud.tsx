import React from 'react';
import {
  CustomLevelDraft,
  MAX_EDITOR_CAPSTANS,
  MAX_EDITOR_EDDIES,
  validateCustomLevel,
} from '../game/editor';
import { EditorTool } from '../game/types';

interface LevelEditorHudProps {
  draft: CustomLevelDraft;
  tool: EditorTool;
  feedbackMessage: string | null;
  savedNotice: boolean;
  onSelectTool: (tool: EditorTool) => void;
  onChangeName: (name: string) => void;
  onChangeTheme: (theme: 'daylight_cove' | 'moontide_basin') => void;
  onSelectTemplate: (templateIndex: number) => void;
  onCycleTideTimer: () => void;
  onSave: () => void;
  onPlay: () => void;
  onBackTitle: () => void;
}

const TOOL_SPECS: Array<{
  id: EditorTool;
  label: string;
  hint: string;
}> = [
  {
    id: 'capstan',
    label: 'Capstan Rig',
    hint: 'Click any pier, catwalk, or basalt ledge to place or reposition a capstan rig.',
  },
  {
    id: 'mooring',
    label: 'Mooring Post',
    hint: 'Click along the cove channel to set the harbor mooring dock destination.',
  },
  {
    id: 'eddy',
    label: 'Eddy Zone',
    hint: 'Click anywhere in the cove to place a receding moon-tide eddy zone (auto-links to nearby rigs).',
  },
  {
    id: 'erase',
    label: 'Erase',
    hint: 'Click an existing capstan rig or eddy zone to remove it.',
  },
];

export const LevelEditorHud: React.FC<LevelEditorHudProps> = ({
  draft,
  tool,
  feedbackMessage,
  savedNotice,
  onSelectTool,
  onChangeName,
  onChangeTheme,
  onSelectTemplate,
  onCycleTideTimer,
  onSave,
  onPlay,
  onBackTitle,
}) => {
  const validation = validateCustomLevel(draft);
  const activeSpec = TOOL_SPECS.find((t) => t.id === tool) ?? TOOL_SPECS[0];
  const bottomMessage = feedbackMessage ?? (!validation.valid ? validation.reason : activeSpec.hint);
  const isErrorHint = Boolean(feedbackMessage) || !validation.valid;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* Top Unified Editor Dock — compact single-row bar leaving >=88% of the live cove canvas unobstructed */}
      <div
        className="pointer-events-auto w-full rounded-xl px-3 py-2 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2"
        style={{
          backgroundColor: 'rgba(11, 28, 37, 0.92)',
          border: '1px solid rgba(217, 155, 43, 0.42)',
          boxShadow: '0 10px 26px rgba(5, 14, 20, 0.48)',
        }}
      >
        {/* Left Zone: Back + Cove Name + Cove Settings */}
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onBackTitle}
            aria-label="Return to Title Screen"
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#D6E6EC] hover:text-[#F6F1E7] hover:bg-[#1B3A4B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            style={{
              backgroundColor: '#142E3C',
              border: '1px solid rgba(155, 194, 206, 0.25)',
            }}
          >
            Back
          </button>

          <label className="sr-only" htmlFor="editor-cove-name">
            Custom cove name
          </label>
          <input
            id="editor-cove-name"
            type="text"
            value={draft.name}
            maxLength={24}
            onChange={(e) => onChangeName(e.target.value)}
            placeholder="Custom Cove"
            className="w-28 xl:w-32 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#F6F1E7] bg-[#0B1E28] border border-[#2C5566] focus:outline-none focus:border-[#F2C14E]"
          />

          <div
            className="flex items-center p-0.5 rounded-lg shrink-0"
            style={{ backgroundColor: '#0B1E28', border: '1px solid rgba(155, 194, 206, 0.2)' }}
          >
            <button
              type="button"
              onClick={() => onChangeTheme('daylight_cove')}
              className="px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              style={{
                backgroundColor: draft.theme === 'daylight_cove' ? '#234C5E' : 'transparent',
                color: draft.theme === 'daylight_cove' ? '#F6F1E7' : '#9BBCC7',
              }}
            >
              Daylight
            </button>
            <button
              type="button"
              onClick={() => onChangeTheme('moontide_basin')}
              className="px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              style={{
                backgroundColor: draft.theme === 'moontide_basin' ? '#234C5E' : 'transparent',
                color: draft.theme === 'moontide_basin' ? '#F6F1E7' : '#9BBCC7',
              }}
            >
              Moon-Tide
            </button>
          </div>

          <button
            type="button"
            onClick={() => onSelectTemplate(draft.templateIndex === 0 ? 1 : 0)}
            aria-label="Switch base cove layout"
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-[#D6E6EC] hover:text-[#F2C14E] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            style={{
              backgroundColor: '#142E3C',
              border: '1px solid rgba(155, 194, 206, 0.22)',
            }}
          >
            {draft.templateIndex === 0 ? '2-Tier Cove' : '3-Tier Basin'}
          </button>

          <button
            type="button"
            onClick={onCycleTideTimer}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-mono-tabular font-semibold text-[#A9DCE8] hover:text-[#F2C14E] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            style={{
              backgroundColor: '#142E3C',
              border: '1px solid rgba(155, 194, 206, 0.22)',
            }}
          >
            Timer: {draft.tideTimeLimit ? `${draft.tideTimeLimit}s` : 'Off'}
          </button>
        </div>

        {/* Center Zone: Placement Tool Palette */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0" role="toolbar" aria-label="Placement tools">
          {TOOL_SPECS.map((item) => {
            const selected = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onSelectTool(item.id)}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                style={{
                  backgroundColor: selected
                    ? item.id === 'erase'
                      ? 'rgba(228, 82, 69, 0.24)'
                      : 'rgba(217, 155, 43, 0.26)'
                    : '#132B38',
                  border: selected
                    ? item.id === 'erase'
                      ? '1px solid #E45245'
                      : '1px solid #F2C14E'
                    : '1px solid rgba(155, 194, 206, 0.22)',
                  color: selected ? '#F6F1E7' : '#C3D9E0',
                }}
              >
                <ToolIcon tool={item.id} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right Zone: Counts + Save + Primary Play Level CTA */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            className="hidden xl:flex items-center gap-1.5 text-[11px] font-mono-tabular text-[#B8D2DA] pr-0.5 whitespace-nowrap"
            data-testid="editor-counts"
          >
            <span>
              {draft.capstans.length}/{MAX_EDITOR_CAPSTANS} Rigs
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {draft.eddies.length}/{MAX_EDITOR_EDDIES} Eddies
            </span>
          </div>

          <button
            type="button"
            onClick={onSave}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-[#EEF5F7] hover:bg-[#1B3A4B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            style={{
              backgroundColor: '#163140',
              border: savedNotice
                ? '1px solid #43C98B'
                : '1px solid rgba(155, 194, 206, 0.28)',
            }}
          >
            {savedNotice ? 'Saved' : 'Save'}
          </button>

          <button
            type="button"
            data-testid="editor-play-btn"
            disabled={!validation.valid}
            onClick={onPlay}
            className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-[#0E1E26] cursor-pointer transition-transform active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            style={{
              backgroundColor: '#E8B13E',
              boxShadow: '0 2px 0 #9D6E17',
            }}
          >
            Play Level
          </button>
        </div>
      </div>

      {/* Bottom Single-Line Tool Instruction / Validation Hint */}
      <div className="w-full flex justify-center pb-0.5">
        <div
          className="px-4 py-1.5 rounded-md text-xs font-medium tracking-wide"
          data-testid="editor-hint"
          style={{
            backgroundColor: 'rgba(10, 26, 35, 0.88)',
            border: isErrorHint
              ? '1px solid rgba(228, 82, 69, 0.7)'
              : '1px solid rgba(217, 155, 43, 0.35)',
            color: isErrorHint ? '#F9ABA4' : '#F6F1E7',
          }}
        >
          {bottomMessage}
        </div>
      </div>
    </div>
  );
};

const ToolIcon: React.FC<{ tool: EditorTool }> = ({ tool }) => {
  if (tool === 'capstan') {
    return (
      <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
        <path
          d="M5 19h14l-2-4H7l-2 4zM8 15V9h8v6M4 9h16"
          fill="none"
          stroke="#F2C14E"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (tool === 'mooring') {
    return (
      <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
        <path
          d="M12 4v14M7 7h10M6 18h12"
          fill="none"
          stroke="#49E39E"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="12" cy="7" r="2.2" fill="#49E39E" />
      </svg>
    );
  }
  if (tool === 'eddy') {
    return (
      <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
        <path
          d="M12 4a8 8 0 1 1-7.4 11M12 8a4 4 0 1 1-3.6 5.7"
          fill="none"
          stroke="#7EE6F8"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
      <path
        d="M6 6l12 12M18 6L6 18"
        fill="none"
        stroke="#E45245"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
};
