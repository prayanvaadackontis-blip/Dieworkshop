import React, { useState } from 'react';
import { Check, FlaskConical, Link2, Lock, ShieldAlert, Sparkles } from 'lucide-react';
import { TECH_TREE } from '../game/constants';
import { SaveState, TechNode, TechTrack } from '../game/types';

interface TechTreeViewProps {
  state: SaveState;
  onUnlockTech: (techId: string) => void;
  onUnlockEverything?: () => void;
}

const TRACK_ORDER: TechTrack[] = [
  'lithography',
  'packaging',
  'cpu_arch',
  'gpu_compute',
  'memory_io',
  'power_val',
];

const TRACK_META: Record<
  TechTrack,
  { title: string; shortTitle: string; subtitle: string; accent: string }
> = {
  lithography: {
    title: 'Lithography & Fab Nodes',
    shortTitle: 'Lithography',
    subtitle: 'DUV multi-patterning, EUV, High-NA & GAA nanosheets',
    accent: '#34D399',
  },
  packaging: {
    title: 'Packaging & Interconnects',
    shortTitle: 'Packaging',
    subtitle: 'Monolithic reticles, UCIe chiplets, CoWoS & 3D stacking',
    accent: '#38BDF8',
  },
  cpu_arch: {
    title: 'CPU Microarchitecture',
    shortTitle: 'CPU Arch',
    subtitle: 'Branch prediction, OoO schedulers, P+E & cache slicing',
    accent: '#E09F3E',
  },
  gpu_compute: {
    title: 'GPU & Accelerator Compute',
    shortTitle: 'GPU / AI',
    subtitle: 'Warp scaling, async compute, BVH RT & tensor engines',
    accent: '#F472B6',
  },
  memory_io: {
    title: 'Memory Subsystem & I/O',
    shortTitle: 'Memory / I/O',
    subtitle: 'PHY integrity, on-die fabrics, DCC & PCIe/CXL lanes',
    accent: '#60A5FA',
  },
  power_val: {
    title: 'Power, Thermals & Validation',
    shortTitle: 'Power & Val',
    subtitle: 'DVFS telemetry, smart VRMs, wafer sort & errata rescue',
    accent: '#A78BFA',
  },
};

export const TechTreeView: React.FC<TechTreeViewProps> = ({
  state,
  onUnlockTech,
  onUnlockEverything,
}) => {
  const [selectedTrack, setSelectedTrack] = useState<'all' | TechTrack>('all');
  const unlocked = new Set(state.unlockedTechIds);

  const hasHybridSynergy = unlocked.has('pkg_hybrid_3d') && unlocked.has('gpu_matrix_tensor');
  const hasErrataRescue = unlocked.has('pwr_errata_ucode');

  const visibleTracks = selectedTrack === 'all' ? TRACK_ORDER : [selectedTrack];
  const netRiskDelta = TECH_TREE.reduce(
    (sum, t) => (unlocked.has(t.id) ? sum + (t.riskDeltaPct ?? 0) : sum),
    0,
  );

  return (
    <div className="panel-enter flex flex-col gap-5">
      {/* Header & Track Filter Bar */}
      <section className="rounded-lg border border-[#23303E] bg-[#111820] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-[#A78BFA]" />
            <h2 className="font-display text-lg font-semibold text-[#F1F5F9]">
              R&amp;D Technology Roadmap
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="font-mono-spec text-xs text-[#9BB0C4]">
              {state.unlockedTechIds.length} / {TECH_TREE.length} Unlocked · Available:{' '}
              <span className="text-[#A78BFA]">{state.sandboxMode ? '∞ R&D' : `${state.rdPoints} R&D`}</span> ·{' '}
              <span className={state.sandboxMode ? 'text-[#38BDF8]' : 'text-[#F1F5F9]'}>
                {state.sandboxMode ? '∞' : `$${state.cashM.toFixed(1)}M`}
              </span> · Net Risk:{' '}
              <span className={netRiskDelta > 15 ? 'text-[#F87171]' : netRiskDelta < 0 ? 'text-[#34D399]' : 'text-[#F3C471]'}>
                {netRiskDelta >= 0 ? `+${netRiskDelta}` : netRiskDelta}%
              </span>
            </div>
            {state.sandboxMode && onUnlockEverything && state.unlockedTechIds.length < TECH_TREE.length && (
              <button
                type="button"
                onClick={onUnlockEverything}
                className="rounded border border-[#A78BFA]/60 bg-[#A78BFA]/15 px-3 py-1 text-xs font-semibold text-[#DDD6FE] transition-colors hover:bg-[#A78BFA]/25 cursor-pointer"
              >
                Unlock All {TECH_TREE.length}
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#1D2835] pt-3">
          <button
            type="button"
            onClick={() => setSelectedTrack('all')}
            className={`rounded border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
              selectedTrack === 'all'
                ? 'border-[#E09F3E] bg-[#E09F3E]/15 text-[#F3C471]'
                : 'border-[#263443] bg-[#0B0F14] text-[#9BB0C4] hover:text-[#F1F5F9]'
            }`}
          >
            All 6 Tracks ({TECH_TREE.length})
          </button>
          {TRACK_ORDER.map((track) => {
            const meta = TRACK_META[track];
            const trackNodes = TECH_TREE.filter((t) => t.track === track);
            const trackDone = trackNodes.filter((t) => unlocked.has(t.id)).length;
            const active = selectedTrack === track;
            return (
              <button
                key={track}
                type="button"
                onClick={() => setSelectedTrack(track)}
                className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'border-[#E09F3E] bg-[#161F29] text-[#F1F5F9]'
                    : 'border-[#263443] bg-[#0B0F14] text-[#9BB0C4] hover:text-[#F1F5F9]'
                }`}
              >
                <span style={{ color: active ? meta.accent : undefined }}>{meta.shortTitle}</span>{' '}
                <span className="font-mono-spec text-[11px] opacity-75">
                  {trackDone}/{trackNodes.length}
                </span>
              </button>
            );
          })}
        </div>

        {/* Cross-Link Synergy & Errata Rescue Status */}
        <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
          <div
            className={`flex items-start gap-2.5 rounded border px-3 py-2 text-xs ${
              hasHybridSynergy
                ? 'border-[#34D399]/45 bg-[#10201C]/60 text-[#A7F3D0]'
                : 'border-[#23303E] bg-[#0B0F14] text-[#9BB0C4]'
            }`}
          >
            <Sparkles className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${hasHybridSynergy ? 'text-[#34D399]' : 'text-[#F472B6]'}`} />
            <div>
              <span className="font-semibold text-[#F1F5F9]">
                Cross-Link Synergy: Hybrid Bonding + Matrix/Tensor
              </span>{' '}
              <span className="font-mono-spec text-[11px]">
                {hasHybridSynergy ? 'ACTIVE (+22% AI TOPS · +10% GPU)' : 'LOCKED'}
              </span>
              <div className="mt-0.5 text-[11px] text-[#7E94AB]">
                Combine Packaging Tier 4 and GPU Compute Tier 4 for stacked 3D AI acceleration.
              </div>
            </div>
          </div>

          <div
            className={`flex items-start gap-2.5 rounded border px-3 py-2 text-xs ${
              hasErrataRescue
                ? 'border-[#A78BFA]/45 bg-[#1C162B]/60 text-[#DDD6FE]'
                : 'border-[#23303E] bg-[#0B0F14] text-[#9BB0C4]'
            }`}
          >
            <ShieldAlert className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${hasErrataRescue ? 'text-[#A78BFA]' : 'text-[#E09F3E]'}`} />
            <div>
              <span className="font-semibold text-[#F1F5F9]">
                Tape-Out Insurance: Errata &amp; Microcode Patching
              </span>{' '}
              <span className="font-mono-spec text-[11px]">
                {hasErrataRescue ? 'ACTIVE ($0 respin fee)' : 'UNPROTECTED'}
              </span>
              <div className="mt-0.5 text-[11px] text-[#7E94AB]">
                Converts costly mask respins into firmware fixes (~6% clock/score compromise).
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6 Track Grid */}
      <div className={`grid grid-cols-1 gap-4 ${selectedTrack === 'all' ? 'md:grid-cols-2 xl:grid-cols-3' : ''}`}>
        {visibleTracks.map((track) => {
          const info = TRACK_META[track];
          const nodes = TECH_TREE.filter((t) => t.track === track).sort((a, b) => a.tier - b.tier);

          return (
            <section
              key={track}
              className="rounded-lg border border-[#23303E] bg-[#111820] p-4"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-display text-base font-semibold" style={{ color: info.accent }}>
                  {info.title}
                </h3>
                <span className="font-mono-spec text-[11px] text-[#7E94AB]">
                  {nodes.filter((n) => unlocked.has(n.id)).length}/{nodes.length}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#7E94AB]">{info.subtitle}</p>

              <div className="mt-4 flex flex-col gap-2.5">
                {nodes.map((node: TechNode) => {
                  const isUnlocked = unlocked.has(node.id);
                  const prereqs = node.requiresAll ?? [];
                  const prereqMet = prereqs.every((id) => unlocked.has(id));
                  const canAfford =
                    Boolean(state.sandboxMode) ||
                    (state.rdPoints >= node.rdCost && state.cashM >= node.cashCostM);
                  const canUnlock = !isUnlocked && prereqMet && canAfford;

                  return (
                    <div
                      key={node.id}
                      className={`rounded-md border p-3.5 transition-colors ${
                        isUnlocked
                          ? 'border-[#34D399]/40 bg-[#10201C]/50'
                          : prereqMet
                          ? 'border-[#2B3A4A] bg-[#0D131A]'
                          : 'border-[#1B2531] bg-[#0A0E13] opacity-75'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#F1F5F9]">
                            {isUnlocked ? (
                              <Check className="h-3.5 w-3.5 shrink-0 text-[#34D399]" />
                            ) : !prereqMet ? (
                              <Lock className="h-3.5 w-3.5 shrink-0 text-[#6C8096]" />
                            ) : null}
                            <span>{node.name}</span>
                            <span className="font-mono-spec text-[10px] text-[#7E94AB]">
                              T{node.tier}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[#9BB0C4]">{node.summary}</p>
                          <div className="mt-1.5 font-mono-spec text-[11px]" style={{ color: info.accent }}>
                            {node.effectLabel}
                            {typeof node.riskDeltaPct === 'number' && node.riskDeltaPct !== 0 && (
                              <span
                                className={
                                  node.riskDeltaPct < 0 ? ' text-[#34D399]' : ' text-[#FB923C]'
                                }
                              >
                                {' '}· {node.riskDeltaPct > 0 ? `+${node.riskDeltaPct}%` : `${node.riskDeltaPct}%`} tape-out risk
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-[11px] text-[#7E94AB]">
                            Trade-off: {node.tradeoffNote}
                          </div>

                          {/* Prerequisite & Cross-Link Checklist */}
                          {prereqs.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {prereqs.map((reqId) => {
                                const reqNode = TECH_TREE.find((t) => t.id === reqId);
                                if (!reqNode) return null;
                                const met = unlocked.has(reqId);
                                const isCrossTrack = reqNode.track !== node.track;
                                return (
                                  <span
                                    key={reqId}
                                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                                      met
                                        ? 'border-[#34D399]/35 bg-[#34D399]/10 text-[#6EE7B7]'
                                        : isCrossTrack
                                        ? 'border-[#E09F3E]/35 bg-[#E09F3E]/8 text-[#F3C471]'
                                        : 'border-[#2B3A4A] bg-[#121922] text-[#8EA3B8]'
                                    }`}
                                  >
                                    {met ? (
                                      <Check className="h-2.5 w-2.5" />
                                    ) : isCrossTrack ? (
                                      <Link2 className="h-2.5 w-2.5" />
                                    ) : (
                                      <Lock className="h-2.5 w-2.5" />
                                    )}
                                    <span>
                                      {reqNode.name}
                                      {isCrossTrack ? ` (${TRACK_META[reqNode.track].shortTitle})` : ''}
                                    </span>
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {isUnlocked ? (
                          <span className="font-mono-spec shrink-0 text-[11px] font-semibold text-[#34D399]">
                            Unlocked
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!canUnlock}
                            onClick={() => onUnlockTech(node.id)}
                            className="shrink-0 rounded border border-[#E09F3E]/60 bg-[#E09F3E] px-2.5 py-1.5 font-mono-spec text-[11px] font-semibold text-[#0B0F14] transition-colors hover:bg-[#F3C471] disabled:border-[#263443] disabled:bg-[#161F29] disabled:text-[#6C8096] cursor-pointer disabled:cursor-not-allowed"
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
