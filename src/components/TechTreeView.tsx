import React from 'react';
import { Check, FlaskConical, Lock } from 'lucide-react';
import { TECH_TREE } from '../game/constants';
import { SaveState, TechNode } from '../game/types';

interface TechTreeViewProps {
  state: SaveState;
  onUnlockTech: (techId: string) => void;
}

const TRACK_LABELS: Record<TechNode['track'], { title: string; subtitle: string; accent: string }> = {
  process: {
    title: 'Process Nodes & Yield',
    subtitle: 'Shrink lithography, cut leakage & inspect defects',
    accent: '#34D399',
  },
  memory: {
    title: 'Memory Controllers & Bus',
    subtitle: 'Unlock DDR5, LPDDR5X, GDDR6 & HBM2E interposers',
    accent: '#38BDF8',
  },
  architecture: {
    title: 'Cache, Compression & Power',
    subtitle: 'Shield iGPUs from slow RAM with SLC & DCC',
    accent: '#E09F3E',
  },
  software: {
    title: 'Upscaling & Driver Stack',
    subtitle: 'Lift 1% lows, cut shader stutter & add neural SR',
    accent: '#A78BFA',
  },
};

export const TechTreeView: React.FC<TechTreeViewProps> = ({ state, onUnlockTech }) => {
  const unlocked = new Set(state.unlockedTechIds);
  const tracks: TechNode['track'][] = ['process', 'memory', 'architecture', 'software'];

  return (
    <div className="panel-enter flex flex-col gap-5">
      <section className="rounded-lg border border-[#23303E] bg-[#111820] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-[#A78BFA]" />
            <h2 className="font-display text-lg font-semibold text-[#F1F5F9]">
              R&amp;D Technology Roadmap
            </h2>
          </div>
          <div className="font-mono-spec text-xs text-[#9BB0C4]">
            {state.unlockedTechIds.length} / {TECH_TREE.length} Unlocked · Available:{' '}
            <span className="text-[#A78BFA]">{state.sandboxMode ? '∞ R&D' : `${state.rdPoints} R&D`}</span> ·{' '}
            <span className={state.sandboxMode ? 'text-[#38BDF8]' : 'text-[#F1F5F9]'}>
              {state.sandboxMode ? '∞' : `$${state.cashM.toFixed(1)}M`}
            </span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {tracks.map((track) => {
          const info = TRACK_LABELS[track];
          const nodes = TECH_TREE.filter((t) => t.track === track).sort((a, b) => a.tier - b.tier);

          return (
            <section
              key={track}
              className="rounded-lg border border-[#23303E] bg-[#111820] p-4"
            >
              <h3 className="font-display text-base font-semibold" style={{ color: info.accent }}>
                {info.title}
              </h3>
              <p className="mt-0.5 text-xs text-[#7E94AB]">{info.subtitle}</p>

              <div className="mt-4 flex flex-col gap-2.5">
                {nodes.map((node) => {
                  const isUnlocked = unlocked.has(node.id);
                  const prereqMet = !node.requires || unlocked.has(node.requires);
                  const canAfford = Boolean(state.sandboxMode) || (state.rdPoints >= node.rdCost && state.cashM >= node.cashCostM);
                  const canUnlock = !isUnlocked && prereqMet && canAfford;
                  const reqName = node.requires
                    ? TECH_TREE.find((t) => t.id === node.requires)?.name
                    : null;

                  return (
                    <div
                      key={node.id}
                      className={`rounded-md border p-3.5 ${
                        isUnlocked
                          ? 'border-[#34D399]/40 bg-[#10201C]/50'
                          : prereqMet
                          ? 'border-[#2B3A4A] bg-[#0D131A]'
                          : 'border-[#1B2531] bg-[#0A0E13] opacity-65'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F1F5F9]">
                            {isUnlocked ? (
                              <Check className="h-3.5 w-3.5 text-[#34D399]" />
                            ) : !prereqMet ? (
                              <Lock className="h-3.5 w-3.5 text-[#6C8096]" />
                            ) : null}
                            <span>{node.name}</span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[#9BB0C4]">{node.summary}</p>
                          <div className="mt-1.5 font-mono-spec text-[11px]" style={{ color: info.accent }}>
                            {node.effectLabel}
                            {reqName && !prereqMet ? ` · Requires ${reqName}` : ''}
                          </div>
                        </div>

                        {isUnlocked ? (
                          <span className="font-mono-spec shrink-0 text-xs font-semibold text-[#34D399]">
                            Unlocked
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!canUnlock}
                            onClick={() => onUnlockTech(node.id)}
                            className="shrink-0 rounded border border-[#E09F3E]/60 bg-[#E09F3E] px-3 py-1.5 font-mono-spec text-xs font-semibold text-[#0B0F14] transition-colors hover:bg-[#F3C471] disabled:border-[#263443] disabled:bg-[#161F29] disabled:text-[#6C8096] cursor-pointer disabled:cursor-not-allowed"
                          >
                            {state.sandboxMode ? 'Unlock Free' : `${node.rdCost} pts · $${node.cashCostM}M`}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
