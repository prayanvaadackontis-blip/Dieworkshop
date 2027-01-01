import React from 'react';
import { Volume2, VolumeX, Pause, Save, FastForward } from 'lucide-react';
import { SaveState, WorkspaceTab } from '../game/types';
import { getCurrentEra } from '../game/simulation';

interface HudBarProps {
  state: SaveState;
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  muted: boolean;
  onToggleMute: () => void;
  onSave: () => void;
  onPause: () => void;
  onAdvanceQuarter: () => void;
}

const TABS: { id: WorkspaceTab; label: string; keyNum: string }[] = [
  { id: 'lab', label: 'Architecture Lab', keyNum: '1' },
  { id: 'benchmark', label: 'Benchmark Lab', keyNum: '2' },
  { id: 'market', label: 'Contracts & Market', keyNum: '3' },
  { id: 'lineup', label: 'Lineup & Drivers', keyNum: '4' },
  { id: 'bundles', label: 'Prebuilt Bundles', keyNum: '5' },
  { id: 'tech', label: 'R&D Tech Tree', keyNum: '6' },
];

export const HudBar: React.FC<HudBarProps> = ({
  state,
  activeTab,
  onSelectTab,
  muted,
  onToggleMute,
  onSave,
  onPause,
  onAdvanceQuarter,
}) => {
  const era = getCurrentEra(state.year);

  return (
    <div className="sticky top-0 z-30 border-b border-[#23303E] bg-[#0E141B]">
      {/* Row 1: Compact Game Telemetry Perimeter */}
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-4">
          <span className="font-display text-lg font-bold tracking-tight text-[#F1F5F9] whitespace-nowrap shrink-0">
            DieWorks
          </span>
          <span className="hidden h-4 w-px bg-[#263443] sm:inline-block" aria-hidden="true" />
          <div className="hidden items-center gap-2 text-xs text-[#9BB0C4] sm:flex whitespace-nowrap">
            <span className="font-mono-spec font-semibold text-[#F1F5F9]">
              {state.year} Q{state.quarter}
            </span>
            <span aria-hidden="true" className="text-[#475569]">·</span>
            <span>{era.name}</span>
            {state.everythingMode ? (
              <>
                <span aria-hidden="true" className="text-[#475569]">·</span>
                <span className="font-semibold text-[#A78BFA]">Everything</span>
              </>
            ) : state.sandboxMode ? (
              <>
                <span aria-hidden="true" className="text-[#475569]">·</span>
                <span className="font-semibold text-[#38BDF8]">Sandbox</span>
              </>
            ) : null}
          </div>
        </div>

        {/* Core live game meters */}
        <div className="flex flex-wrap items-center gap-5 text-xs">
          <div className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="text-[#7E94AB]">Cash</span>
            <span
              data-testid="hud-cash"
              className={`font-mono-spec text-sm font-semibold ${
                state.sandboxMode
                  ? 'text-[#38BDF8]'
                  : state.cashM < 0
                  ? 'text-[#F87171]'
                  : 'text-[#F1F5F9]'
              }`}
            >
              {state.sandboxMode ? '∞' : `$${state.cashM.toFixed(1)}M`}
            </span>
          </div>

          <div className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="text-[#7E94AB]">R&amp;D</span>
            <span data-testid="hud-rd" className="font-mono-spec text-sm font-semibold text-[#A78BFA]">
              {state.sandboxMode ? '∞' : `${state.rdPoints} pts`}
            </span>
          </div>

          <div className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="text-[#7E94AB]">Trust</span>
            <span
              data-testid="hud-rep"
              className={`font-mono-spec text-sm font-semibold ${
                state.reputation >= 70 ? 'text-[#34D399]' : state.reputation < 40 ? 'text-[#F87171]' : 'text-[#E09F3E]'
              }`}
            >
              {state.reputation}%
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onSave}
              aria-label="Save run to browser storage"
              title="Save Run"
              className="flex h-8 w-8 items-center justify-center rounded border border-[#263443] bg-[#161F29] text-[#9BB0C4] transition-colors hover:border-[#3A4D62] hover:text-[#F1F5F9] cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
              title="Mute / Unmute [M]"
              className="flex h-8 w-8 items-center justify-center rounded border border-[#263443] bg-[#161F29] text-[#9BB0C4] transition-colors hover:border-[#3A4D62] hover:text-[#F1F5F9] cursor-pointer"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={onPause}
              aria-label="Pause game"
              title="Pause [Esc]"
              className="flex h-8 w-8 items-center justify-center rounded border border-[#263443] bg-[#161F29] text-[#9BB0C4] transition-colors hover:border-[#3A4D62] hover:text-[#F1F5F9] cursor-pointer"
            >
              <Pause className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onAdvanceQuarter}
              className="ml-1 flex items-center gap-1.5 rounded bg-[#E09F3E] px-3.5 py-1.5 text-xs font-semibold text-[#0B0F14] transition-colors hover:bg-[#F3C471] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FastForward className="h-3.5 w-3.5" />
              <span>Next Quarter</span>
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: Workspace Mode Tabs */}
      <div className="border-t border-[#1A242F] bg-[#0B0F14]">
        <div
          role="tablist"
          aria-label="Hardware lab workspace views"
          className="mx-auto flex max-w-[1440px] items-center gap-1 overflow-x-auto px-4 py-1.5 sm:px-6"
        >
          {TABS.map((t) => {
            const active = activeTab === t.id;
            const openContracts = t.id === 'market' ? state.contracts.filter((c) => !c.wonBySkuId).length : 0;
            return (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onSelectTab(t.id)}
                className={`flex items-center gap-2 rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#18232F] text-[#F3C471] ring-1 ring-[#E09F3E]/40'
                    : 'text-[#8EA3B8] hover:bg-[#131B24] hover:text-[#E6ECF2]'
                }`}
              >
                <span className="font-mono-spec text-[11px] opacity-60">{t.keyNum}</span>
                <span>{t.label}</span>
                {openContracts > 0 && (
                  <span className="font-mono-spec text-[11px] text-[#E09F3E]">({openContracts})</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
