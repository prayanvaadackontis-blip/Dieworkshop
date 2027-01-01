import React from 'react';
import { SaveState } from '../game/types';

interface PauseModalProps {
  sandboxMode: boolean;
  everythingMode: boolean;
  onToggleSandbox: () => void;
  onUnlockEverything: () => void;
  onResume: () => void;
  onSave: () => void;
  onLoad: () => void;
  hasSave: boolean;
  onRestart: () => void;
  onTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  sandboxMode,
  everythingMode,
  onToggleSandbox,
  onUnlockEverything,
  onResume,
  onSave,
  onLoad,
  hasSave,
  onRestart,
  onTitle,
}) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    role="dialog"
    aria-modal="true"
    aria-labelledby="pause-title"
  >
    <div className="panel-enter w-full max-w-sm rounded-lg border border-[#324457] bg-[#111820] p-6 shadow-2xl">
      <h2 id="pause-title" className="font-display text-2xl font-bold text-[#F1F5F9]">
        Lab Paused
      </h2>
      <p className="mt-1 text-sm text-[#9BB0C4]">
        Progress saves automatically each quarter and on SKU launches.
      </p>

      <div className="mt-5 flex flex-col gap-2.5">
        <button
          type="button"
          onClick={onResume}
          className="w-full rounded bg-[#E09F3E] px-4 py-2.5 text-sm font-semibold text-[#0B0F14] transition-colors hover:bg-[#F3C471] cursor-pointer"
        >
          Resume
        </button>
        <button
          type="button"
          onClick={onToggleSandbox}
          className={`w-full rounded border px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            sandboxMode
              ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#BAE6FD] hover:bg-[#38BDF8]/25'
              : 'border-[#324457] bg-[#161F29] text-[#E6ECF2] hover:border-[#38BDF8]/60 hover:text-[#BAE6FD]'
          }`}
        >
          {sandboxMode ? 'Sandbox Mode On (Infinite Cash)' : 'Enable Sandbox Mode (Infinite Cash)'}
        </button>
        <button
          type="button"
          disabled={everythingMode}
          onClick={onUnlockEverything}
          className={`w-full rounded border px-4 py-2 text-xs font-semibold transition-colors ${
            everythingMode
              ? 'border-[#A78BFA]/55 bg-[#A78BFA]/15 text-[#DDD6FE] cursor-default'
              : 'border-[#324457] bg-[#161F29] text-[#E6ECF2] hover:border-[#A78BFA]/65 hover:text-[#DDD6FE] cursor-pointer'
          }`}
        >
          {everythingMode
            ? 'Everything Mode On (All Unlocked)'
            : 'Unlock Everything (All Techs & Presets)'}
        </button>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onSave}
            className="rounded border border-[#324457] bg-[#161F29] px-3 py-2 text-xs font-medium text-[#E6ECF2] hover:bg-[#1C2733] cursor-pointer"
          >
            Save Run
          </button>
          <button
            type="button"
            disabled={!hasSave}
            onClick={onLoad}
            className="rounded border border-[#324457] bg-[#161F29] px-3 py-2 text-xs font-medium text-[#E6ECF2] hover:bg-[#1C2733] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            Load Save
          </button>
        </div>
        <button
          type="button"
          onClick={onRestart}
          className="w-full rounded border border-[#2B3A4A] px-4 py-2 text-xs font-medium text-[#9BB0C4] hover:border-[#F87171]/60 hover:text-[#FCA5A5] cursor-pointer"
        >
          Restart New Company
        </button>
        <button
          type="button"
          onClick={onTitle}
          className="w-full px-4 py-1.5 text-xs font-medium text-[#7E94AB] hover:text-[#E6ECF2] cursor-pointer"
        >
          Return to Title Screen
        </button>
      </div>
    </div>
  </div>
);

interface EndGameModalProps {
  outcome: NonNullable<SaveState['endOutcome']>;
  onPlayAgain: () => void;
}

export const EndGameModal: React.FC<EndGameModalProps> = ({ outcome, onPlayAgain }) => {
  const isWin = outcome.type === 'victory';
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="endgame-title"
    >
      <div className="panel-enter w-full max-w-md rounded-lg border border-[#324457] bg-[#111820] p-7 shadow-2xl">
        <p className={`font-mono-spec text-xs font-semibold ${isWin ? 'text-[#34D399]' : 'text-[#F87171]'}`}>
          {isWin ? 'Eras Complete · Victory' : 'Company Closed · Bankruptcy'}
        </p>
        <h2 id="endgame-title" className="mt-1 font-display text-3xl font-bold text-[#F1F5F9]">
          {outcome.title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#9BB0C4]">{outcome.summary}</p>

        <div className="mt-6 grid grid-cols-3 gap-3 rounded-md border border-[#23303E] bg-[#0B0F14] p-4">
          <div>
            <p className="text-[11px] text-[#7E94AB]">Final Score</p>
            <p className="font-mono-spec mt-0.5 text-lg font-semibold text-[#F3C471]">
              {outcome.finalScore.toLocaleString()}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[#7E94AB]">Units Shipped</p>
            <p className="font-mono-spec mt-0.5 text-lg font-semibold text-[#F1F5F9]">
              {(outcome.totalUnitsK / 1000).toFixed(1)}M
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[#7E94AB]">Contracts Won</p>
            <p className="font-mono-spec mt-0.5 text-lg font-semibold text-[#34D399]">
              {outcome.contractsWon}
            </p>
          </div>
        </div>

        <button
          type="button"
          data-start="true"
          onClick={onPlayAgain}
          className="mt-6 w-full rounded bg-[#E09F3E] px-5 py-2.5 text-sm font-semibold text-[#0B0F14] transition-colors hover:bg-[#F3C471] cursor-pointer"
        >
          Play Again
        </button>
      </div>
    </div>
  );
};
