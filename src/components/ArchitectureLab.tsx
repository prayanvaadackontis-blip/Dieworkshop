import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Cpu, Dices, Layers, Rocket, ShieldAlert } from 'lucide-react';
import {
  BADGE_STYLES,
  BINNING_TIERS,
  BOOST_CURVES,
  CHANNEL_MODES,
  COOLER_TIERS,
  DISPLAY_LABELS,
  INITIAL_DESIGNS,
  INTERCONNECT_TIERS,
  MEDIA_ENGINES,
  MEMORY_SPECS,
  PACKAGING_MODES,
  PROCESS_NODES,
  SEGMENT_META,
  SEGMENT_ORDER,
  UPSCALING_TIERS,
} from '../game/constants';
import {
  BadgeStyle,
  BenchmarkSuiteResult,
  BinningTier,
  BoostCurveMode,
  ChannelMode,
  ChipCategory,
  ChipDesign,
  CoolerTier,
  InterconnectTier,
  MarketingClaim,
  MediaEngineTier,
  MemoryType,
  PackagingMode,
  SaveState,
  UpscalingTier,
  WorkloadId,
} from '../game/types';
import { getProcessNode, normalizeFloorplan, rollWaferBatch } from '../game/simulation';
import { DieFloorplan } from './DieFloorplan';

interface ArchitectureLabProps {
  state: SaveState;
  draft: ChipDesign;
  bench: BenchmarkSuiteResult;
  onChangeDraft: (next: ChipDesign) => void;
  onLaunchSku: (design: ChipDesign) => void;
  onOpenBenchmarks: () => void;
  onPlayClick: () => void;
}

const UMA_OPTIONS = [0.5, 1, 2, 4, 8, 12, 16];

export const ArchitectureLab: React.FC<ArchitectureLabProps> = ({
  state,
  draft,
  bench,
  onChangeDraft,
  onLaunchSku,
  onOpenBenchmarks,
  onPlayClick,
}) => {
  const [activeWorkload, setActiveWorkload] = useState<WorkloadId>('open_world');
  const [heatOverlay, setHeatOverlay] = useState(false);

  const unlocked = new Set(state.unlockedTechIds);
  const { specs } = bench;
  const memSpec = MEMORY_SPECS[draft.memoryType];
  const node = getProcessNode(draft.processNodeId);
  const rawTapeOutM = Math.max(8, Math.min(42, (draft.targetDieAreaMm2 / 140) * (10 + (28 - node.nm) * 0.55)));
  const tapeOutCostM = Number((draft.isBudgetRebrand ? rawTapeOutM * 0.4 : rawTapeOutM).toFixed(1));
  const cpuPresets = INITIAL_DESIGNS.filter((d) => d.category !== 'dGPU');
  const gpuPresets = INITIAL_DESIGNS.filter((d) => d.category === 'dGPU');

  const renderBadgeIcon = (style: BadgeStyle = 'hex') => {
    if (style === 'prism') {
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-[#38BDF8]" fill="none" stroke="currentColor" strokeWidth="1.8">
          <polygon points="12,3 21,19 3,19" />
          <line x1="12" y1="3" x2="12" y2="19" opacity="0.6" />
        </svg>
      );
    }
    if (style === 'wafer') {
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-[#A78BFA]" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="12" r="8.5" />
          <line x1="6" y1="12" x2="18" y2="12" opacity="0.6" />
          <line x1="12" y1="6" x2="12" y2="18" opacity="0.6" />
        </svg>
      );
    }
    if (style === 'bolt') {
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-[#F59E0B]" fill="currentColor">
          <polygon points="13,2 4,14 11,14 10,22 20,10 13,10" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5 text-[#34D399]" fill="none" stroke="currentColor" strokeWidth="1.8">
        <polygon points="12,2.5 20,7 20,17 12,21.5 4,17 4,7" />
        <rect x="9" y="9" width="6" height="6" opacity="0.6" />
      </svg>
    );
  };

  const update = <K extends keyof ChipDesign>(key: K, value: ChipDesign[K]) => {
    onChangeDraft({ ...draft, [key]: value });
  };

  const updateFloorplan = (key: keyof ChipDesign['floorplan'], val: number) => {
    const nextFloor = normalizeFloorplan({ ...draft.floorplan, [key]: val }, key);
    onChangeDraft({ ...draft, floorplan: nextFloor });
  };

  const selectPreset = (preset: ChipDesign) => {
    onPlayClick();
    // Respect locked tech gently by mapping unavailable nodes/mem to closest unlocked
    const safeNode = PROCESS_NODES.find((p) => p.id === preset.processNodeId && (!p.unlockTechId || unlocked.has(p.unlockTechId)))?.id ?? '14nm';
    const safeMem = MEMORY_SPECS[preset.memoryType].unlockTechId && !unlocked.has(MEMORY_SPECS[preset.memoryType].unlockTechId!)
      ? 'DDR4'
      : preset.memoryType;
    onChangeDraft({
      ...preset,
      id: `draft_${Date.now()}`,
      name: `${preset.name} Custom`,
      processNodeId: safeNode,
      memoryType: safeMem,
    });
  };

  const canLaunch = draft.name.trim().length >= 2 && (Boolean(state.sandboxMode) || state.cashM >= tapeOutCostM - 60);

  return (
    <div className="panel-enter grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* LEFT COLUMN: Engineering Controls (7 cols) */}
      <div className="flex flex-col gap-4 lg:col-span-7">
        {/* Preset & Custom Branding Bar */}
        <section className="rounded-lg border border-[#23303E] bg-[#111820] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Cpu className="h-4 w-4 text-[#E09F3E]" />
              <h2 className="font-display text-lg font-semibold text-[#F1F5F9]">
                Silicon Architecture Bench
              </h2>
            </div>
            <div className="flex items-center gap-2 rounded border border-[#263443] bg-[#0B0F14] px-2.5 py-1 text-xs">
              {renderBadgeIcon(draft.badgeStyle)}
              <span className="font-mono-spec font-semibold text-[#F1F5F9]">
                {draft.seriesName || 'DieWorks'} {draft.skuNumber || ''}
              </span>
              <span className="text-[#475569]">·</span>
              <span className="font-mono-spec text-[#7E94AB]">{draft.socketName || 'BGA'}</span>
            </div>
          </div>

          {/* 10 Categorized CPU & GPU Presets */}
          <div className="mt-3 space-y-1.5 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="w-16 shrink-0 text-[#6EE7B7] font-medium">CPUs/APUs</span>
              {cpuPresets.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => selectPreset(d)}
                  className="rounded border border-[#263443] bg-[#161F29] px-2 py-1 text-[11px] text-[#C7D6E5] hover:border-[#34D399]/60 hover:text-[#A7F3D0] whitespace-nowrap cursor-pointer"
                >
                  {d.name}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="w-16 shrink-0 text-[#FDE68A] font-medium">GPUs/AI</span>
              {gpuPresets.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => selectPreset(d)}
                  className="rounded border border-[#263443] bg-[#161F29] px-2 py-1 text-[11px] text-[#C7D6E5] hover:border-[#F59E0B]/60 hover:text-[#FDE68A] whitespace-nowrap cursor-pointer"
                >
                  {d.name}
                </button>
              ))}
            </div>
          </div>

          {/* Naming, Branding, Segment & Chip Class */}
          <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-12">
            <div className="col-span-2 sm:col-span-4">
              <label htmlFor="sku-name" className="block text-xs text-[#9BB0C4]">Display SKU Name</label>
              <input
                id="sku-name"
                type="text"
                maxLength={28}
                value={draft.name}
                onChange={(e) => update('name', e.target.value)}
                className="mt-1 w-full rounded border border-[#2B3A4A] bg-[#0B0F14] px-2.5 py-1.5 font-mono-spec text-xs text-[#F1F5F9] focus:border-[#E09F3E] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="series-name" className="block text-xs text-[#9BB0C4]">Series</label>
              <input
                id="series-name"
                type="text"
                maxLength={14}
                value={draft.seriesName ?? ''}
                onChange={(e) => {
                  const s = e.target.value;
                  onChangeDraft({ ...draft, seriesName: s, name: `${s} ${draft.skuNumber ?? ''}`.trim() });
                }}
                placeholder="Falcon"
                className="mt-1 w-full rounded border border-[#2B3A4A] bg-[#0B0F14] px-2 py-1.5 font-mono-spec text-xs text-[#F1F5F9]"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="sku-num" className="block text-xs text-[#9BB0C4]">Model #</label>
              <input
                id="sku-num"
                type="text"
                maxLength={12}
                value={draft.skuNumber ?? ''}
                onChange={(e) => {
                  const num = e.target.value;
                  onChangeDraft({ ...draft, skuNumber: num, name: `${draft.seriesName ?? ''} ${num}`.trim() });
                }}
                placeholder="780X3D"
                className="mt-1 w-full rounded border border-[#2B3A4A] bg-[#0B0F14] px-2 py-1.5 font-mono-spec text-xs text-[#F1F5F9]"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="socket-name" className="block text-xs text-[#9BB0C4]">Socket</label>
              <input
                id="socket-name"
                type="text"
                maxLength={10}
                value={draft.socketName ?? ''}
                onChange={(e) => update('socketName', e.target.value)}
                placeholder="AM5"
                className="mt-1 w-full rounded border border-[#2B3A4A] bg-[#0B0F14] px-2 py-1.5 font-mono-spec text-xs text-[#F1F5F9]"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="badge-style" className="block text-xs text-[#9BB0C4]">Badge</label>
              <select
                id="badge-style"
                value={draft.badgeStyle ?? 'hex'}
                onChange={(e) => update('badgeStyle', e.target.value as BadgeStyle)}
                className="mt-1 w-full rounded border border-[#2B3A4A] bg-[#0B0F14] px-2 py-1.5 text-xs text-[#F1F5F9]"
              >
                {BADGE_STYLES.map((b) => (
                  <option key={b.id} value={b.id}>{b.label}</option>
                ))}
              </select>
            </div>

            <div className="col-span-2 sm:col-span-5">
              <label htmlFor="sku-segment" className="block text-xs text-[#9BB0C4]">Target Segment</label>
              <select
                id="sku-segment"
                value={draft.segment}
                onChange={(e) => {
                  const seg = e.target.value as ChipDesign['segment'];
                  const autoCat: ChipCategory = seg === 'discrete_gpu' ? 'dGPU' : draft.category === 'dGPU' ? 'APU' : draft.category;
                  onChangeDraft({ ...draft, segment: seg, category: autoCat });
                }}
                className="mt-1 w-full rounded border border-[#2B3A4A] bg-[#0B0F14] px-2.5 py-1.5 text-xs text-[#F1F5F9]"
              >
                {SEGMENT_ORDER.map((seg) => (
                  <option key={seg} value={seg}>{SEGMENT_META[seg].label}</option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <span className="block text-xs text-[#9BB0C4]">Chip Class</span>
              <div className="mt-1 grid grid-cols-3 gap-1 rounded border border-[#2B3A4A] bg-[#0B0F14] p-0.5">
                {(['CPU', 'APU', 'dGPU'] as ChipCategory[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      onPlayClick();
                      update('category', cat);
                    }}
                    className={`rounded py-1 text-xs font-medium transition-colors cursor-pointer ${
                      draft.category === cat
                        ? 'bg-[#E09F3E] text-[#0B0F14]'
                        : 'text-[#8EA3B8] hover:text-[#E6ECF2]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="col-span-2 sm:col-span-4 flex items-end">
              <button
                type="button"
                onClick={() => update('isBudgetRebrand', !draft.isBudgetRebrand)}
                className={`flex w-full items-center justify-center gap-1.5 rounded border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  draft.isBudgetRebrand
                    ? 'border-[#F87171]/70 bg-[#F87171]/15 text-[#FECACA]'
                    : 'border-[#2B3A4A] bg-[#0B0F14] text-[#9BB0C4] hover:border-[#F87171]/40'
                }`}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>{draft.isBudgetRebrand ? 'Rebrand Trap ON (-60% fee)' : 'Budget Rebrand Trap'}</span>
              </button>
            </div>
          </div>
        </section>

        {/* 1. Process Node & Die Floorplan */}
        <section className="rounded-lg border border-[#23303E] bg-[#111820] p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
              1. Process Node &amp; Die Floorplan Allocation
            </h3>
            <span className="font-mono-spec text-xs text-[#7E94AB]">
              Total Silicon Budget: {draft.targetDieAreaMm2} mm²
            </span>
          </div>

          {/* Process Node selector */}
          <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
            {PROCESS_NODES.map((n) => {
              const locked = Boolean(n.unlockTechId && !unlocked.has(n.unlockTechId));
              const active = draft.processNodeId === n.id;
              return (
                <button
                  key={n.id}
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    onPlayClick();
                    update('processNodeId', n.id);
                  }}
                  className={`rounded border px-2 py-2 text-left transition-colors ${
                    locked
                      ? 'border-[#1E2A36] bg-[#0D131A] text-[#526579] cursor-not-allowed'
                      : active
                      ? 'border-[#E09F3E] bg-[#E09F3E]/12 text-[#F3C471] cursor-pointer'
                      : 'border-[#263443] bg-[#161F29] text-[#C7D6E5] hover:border-[#3A4D62] cursor-pointer'
                  }`}
                >
                  <div className="font-mono-spec text-xs font-semibold">{n.label}</div>
                  <div className="mt-0.5 text-[11px] opacity-75">
                    {locked ? 'R&D Locked' : `$${(n.waferCostUsd / 1000).toFixed(1)}k wafer`}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Die size & 4-way normalized sliders */}
          <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <div className="flex justify-between text-xs">
                <label htmlFor="die-area" className="text-[#9BB0C4]">Target Die Area (node-scaled)</label>
                <span className="font-mono-spec text-[#F1F5F9]">
                  {specs.dieAreaMm2} mm² effective (min {specs.minDieAreaMm2}) · Yield {specs.yieldPct}% · ${specs.siliconCostUsd}/die
                </span>
              </div>
              <input
                id="die-area"
                type="range"
                min={76}
                max={380}
                step={2}
                value={draft.targetDieAreaMm2}
                onChange={(e) => update('targetDieAreaMm2', Number(e.target.value))}
                className="lab-slider mt-1.5"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="alloc-cpu" className="text-[#6EE7B7]">CPU Core Area</label>
                <span className="font-mono-spec text-[#F1F5F9]">{draft.floorplan.cpuPct}% ({specs.cpuAreaMm2}mm²)</span>
              </div>
              <input
                id="alloc-cpu"
                type="range"
                min={6}
                max={68}
                value={draft.floorplan.cpuPct}
                onChange={(e) => updateFloorplan('cpuPct', Number(e.target.value))}
                className="lab-slider mt-1.5"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="alloc-igpu" className="text-[#FDE68A]">iGPU / Shader Area</label>
                <span className="font-mono-spec text-[#F1F5F9]">{draft.floorplan.igpuPct}% ({specs.igpuAreaMm2}mm²)</span>
              </div>
              <input
                id="alloc-igpu"
                type="range"
                min={8}
                max={72}
                value={draft.floorplan.igpuPct}
                onChange={(e) => updateFloorplan('igpuPct', Number(e.target.value))}
                className="lab-slider mt-1.5"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="alloc-cache" className="text-[#DDD6FE]">L3 / SLC Cache Area</label>
                <span className="font-mono-spec text-[#F1F5F9]">{draft.floorplan.cachePct}% ({specs.l3CacheMb}MB)</span>
              </div>
              <input
                id="alloc-cache"
                type="range"
                min={6}
                max={42}
                value={draft.floorplan.cachePct}
                onChange={(e) => updateFloorplan('cachePct', Number(e.target.value))}
                className="lab-slider mt-1.5"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="alloc-io" className="text-[#BAE6FD]">I/O, PHY &amp; NPU Area</label>
                <span className="font-mono-spec text-[#F1F5F9]">{draft.floorplan.ioPct}% ({specs.ioAreaMm2}mm²)</span>
              </div>
              <input
                id="alloc-io"
                type="range"
                min={10}
                max={34}
                value={draft.floorplan.ioPct}
                onChange={(e) => updateFloorplan('ioPct', Number(e.target.value))}
                className="lab-slider mt-1.5"
              />
            </div>
          </div>

          {/* Compute Blocks */}
          <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 border-t border-[#1D2835] pt-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="cpu-cores" className="text-[#9BB0C4]">P-Cores (Performance)</label>
                <div className="flex items-center gap-2">
                  <span className="font-mono-spec text-[#F1F5F9]">
                    {draft.cpuCores}P / {specs.totalThreads}T
                  </span>
                  <button
                    type="button"
                    onClick={() => update('smtEnabled', !draft.smtEnabled)}
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer ${
                      draft.smtEnabled
                        ? 'border-[#34D399]/60 bg-[#34D399]/15 text-[#6EE7B7]'
                        : 'border-[#2B3A4A] bg-[#0B0F14] text-[#7E94AB]'
                    }`}
                  >
                    SMT {draft.smtEnabled ? 'On' : 'Off'}
                  </button>
                </div>
              </div>
              <input
                id="cpu-cores"
                type="range"
                min={2}
                max={16}
                step={2}
                value={draft.cpuCores}
                onChange={(e) => update('cpuCores', Number(e.target.value))}
                className="lab-slider mt-1.5"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="e-cores" className="text-[#9BB0C4]">E-Cores (Hybrid Efficiency)</label>
                <span className="font-mono-spec text-[#2DD4BF]">{draft.eCores ?? 0}E · {specs.totalCores}C total</span>
              </div>
              <input
                id="e-cores"
                type="range"
                min={0}
                max={16}
                step={2}
                value={draft.eCores ?? 0}
                onChange={(e) => update('eCores', Number(e.target.value))}
                className="lab-slider mt-1.5"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="core-clusters" className="text-[#9BB0C4]">CCD / Core Clusters (L3 Slices)</label>
                <span className="font-mono-spec text-[#DDD6FE]">{draft.coreClusters ?? 1} CCD · Base {specs.baseL3CacheMb}MB</span>
              </div>
              <input
                id="core-clusters"
                type="range"
                min={1}
                max={4}
                step={1}
                value={draft.coreClusters ?? 1}
                onChange={(e) => update('coreClusters', Number(e.target.value))}
                className="lab-slider mt-1.5"
              />
            </div>

            <div>
              <span className="block text-xs text-[#9BB0C4]">Stacked 3D V-Cache ({specs.l3CacheMb}MB total L3)</span>
              <div className="mt-1 grid grid-cols-3 gap-1">
                {[0, 1, 2].map((stk) => (
                  <button
                    key={stk}
                    type="button"
                    onClick={() => update('vCacheStacks', stk)}
                    className={`rounded border py-1 text-xs font-medium cursor-pointer ${
                      (draft.vCacheStacks ?? 0) === stk
                        ? 'border-[#A78BFA] bg-[#A78BFA]/20 text-[#DDD6FE]'
                        : 'border-[#263443] bg-[#0B0F14] text-[#8EA3B8]'
                    }`}
                  >
                    {stk === 0 ? 'None' : `+${stk * 64}MB`}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="igpu-units" className="text-[#9BB0C4]">
                  {draft.category === 'dGPU' ? 'Compute Units / SMs' : 'iGPU Execution Units'}
                </label>
                <span className="font-mono-spec text-[#F1F5F9]">{draft.igpuUnits} EUs · {specs.igpuClockMhz} MHz</span>
              </div>
              <input
                id="igpu-units"
                type="range"
                min={2}
                max={48}
                step={2}
                value={draft.igpuUnits}
                onChange={(e) => update('igpuUnits', Number(e.target.value))}
                className="lab-slider mt-1.5"
              />
            </div>

            <div>
              <span className="block text-xs text-[#9BB0C4]">RT / AI Matrix Blocks</span>
              <div className="mt-1 grid grid-cols-4 gap-1">
                {[0, 1, 2, 3].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => update('rtAiBlockLevel', lvl)}
                    className={`rounded border py-1 text-xs font-medium cursor-pointer ${
                      draft.rtAiBlockLevel === lvl
                        ? 'border-[#E09F3E] bg-[#E09F3E]/15 text-[#F3C471]'
                        : 'border-[#263443] bg-[#0B0F14] text-[#8EA3B8]'
                    }`}
                  >
                    {lvl === 0 ? 'None' : `Gen ${lvl}`}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 1B. Chiplet, Packaging & Silicon Binning */}
        <section className="rounded-lg border border-[#23303E] bg-[#111820] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#A78BFA]" />
              <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
                Chiplet Packaging &amp; Silicon Lottery Binning
              </h3>
            </div>
            <span className="font-mono-spec text-xs text-[#9BB0C4]">
              {specs.interconnectBonusLabel} · Lot #{draft.waferLotId ?? 401}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {(Object.keys(PACKAGING_MODES) as PackagingMode[]).map((pm) => {
              const info = PACKAGING_MODES[pm];
              const active = (draft.packagingMode ?? 'monolithic') === pm;
              return (
                <button
                  key={pm}
                  type="button"
                  onClick={() => {
                    onPlayClick();
                    update('packagingMode', pm);
                  }}
                  className={`rounded border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#A78BFA] bg-[#A78BFA]/12 text-[#EDE9FE]'
                      : 'border-[#263443] bg-[#161F29] text-[#C7D6E5] hover:border-[#3A4D62]'
                  }`}
                >
                  <div className="text-xs font-semibold">{info.shortLabel}</div>
                  <div className="mt-0.5 text-[11px] opacity-75">+${info.costUsd} pkg · {info.latencyNs}ns</div>
                </button>
              );
            })}
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="ic-tier" className="block text-xs text-[#9BB0C4]">Interconnect Fabric</label>
              <select
                id="ic-tier"
                value={draft.interconnectTier ?? 'standard'}
                onChange={(e) => update('interconnectTier', e.target.value as InterconnectTier)}
                className="mt-1 w-full rounded border border-[#2B3A4A] bg-[#0B0F14] px-2.5 py-1.5 text-xs text-[#F1F5F9]"
              >
                {(Object.keys(INTERCONNECT_TIERS) as InterconnectTier[]).map((t) => (
                  <option key={t} value={t}>
                    {INTERCONNECT_TIERS[t].label} (+${INTERCONNECT_TIERS[t].costUsd})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="iod-node" className="block text-xs text-[#9BB0C4]">I/O Die Process</label>
              <select
                id="iod-node"
                value={draft.ioDieNodeId ?? draft.processNodeId}
                onChange={(e) => update('ioDieNodeId', e.target.value)}
                className="mt-1 w-full rounded border border-[#2B3A4A] bg-[#0B0F14] px-2.5 py-1.5 text-xs text-[#F1F5F9]"
              >
                {PROCESS_NODES.map((n) => (
                  <option key={n.id} value={n.id}>{n.label}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col justify-end">
              <button
                type="button"
                onClick={() => {
                  onPlayClick();
                  onChangeDraft(rollWaferBatch(draft));
                }}
                className="flex items-center justify-center gap-1.5 rounded border border-[#E09F3E]/50 bg-[#E09F3E]/12 px-3 py-1.5 text-xs font-medium text-[#F3C471] hover:bg-[#E09F3E]/20 cursor-pointer"
              >
                <Dices className="h-3.5 w-3.5" />
                <span>Roll Wafer Batch</span>
              </button>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-1.5">
            {(Object.keys(BINNING_TIERS) as BinningTier[]).map((bt) => {
              const info = BINNING_TIERS[bt];
              const active = (draft.binningTier ?? 'mainstream') === bt;
              return (
                <button
                  key={bt}
                  type="button"
                  onClick={() => update('binningTier', bt)}
                  className={`rounded border px-2 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                    active
                      ? bt === 'golden'
                        ? 'border-[#F59E0B] bg-[#F59E0B]/15 text-[#FDE68A]'
                        : 'border-[#38BDF8] bg-[#38BDF8]/12 text-[#BAE6FD]'
                      : 'border-[#263443] bg-[#0B0F14] text-[#8EA3B8]'
                  }`}
                >
                  <div className="font-semibold">{info.label}</div>
                  <div className="font-mono-spec text-[10px] opacity-75">
                    {Math.round((info.clockMult - 1) * 100) >= 0 ? `+${Math.round((info.clockMult - 1) * 100)}` : Math.round((info.clockMult - 1) * 100)}% clk
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. Shared Memory & Bandwidth (THE iGPU KILLER) */}
        <section className="rounded-lg border border-[#23303E] bg-[#111820] p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
              2. Shared Memory, Channels &amp; UMA Framebuffer
            </h3>
            <span className="font-mono-spec text-xs text-[#38BDF8]">
              {specs.peakBandwidthGbs} GB/s peak · {specs.effectiveBandwidthGbs} GB/s effective
            </span>
          </div>

          {/* Channel Mode */}
          <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {(Object.keys(CHANNEL_MODES) as ChannelMode[]).map((cm) => {
              const mode = CHANNEL_MODES[cm];
              const locked = cm === 'on_package_hbm' && !unlocked.has('pkg_25d_cowos');
              const active = draft.channelMode === cm;
              return (
                <button
                  key={cm}
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    onPlayClick();
                    update('channelMode', cm);
                  }}
                  className={`rounded border px-2.5 py-2 text-left transition-colors ${
                    locked
                      ? 'border-[#1E2A36] bg-[#0D131A] text-[#526579] cursor-not-allowed'
                      : active
                      ? 'border-[#38BDF8] bg-[#38BDF8]/12 text-[#BAE6FD] cursor-pointer'
                      : 'border-[#263443] bg-[#161F29] text-[#C7D6E5] hover:border-[#3A4D62] cursor-pointer'
                  }`}
                >
                  <div className="text-xs font-semibold">{mode.shortLabel}</div>
                  <div className="mt-0.5 text-[11px] opacity-75">
                    {locked ? 'R&D Locked' : `+$${mode.controllerCostExtra} PHY`}
                  </div>
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-[#7E94AB]">{specs.bandwidthEfficiencyNote}</p>

          <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
            <div>
              <label htmlFor="mem-type" className="block text-xs text-[#9BB0C4]">Memory Standard</label>
              <select
                id="mem-type"
                value={draft.memoryType}
                onChange={(e) => {
                  const mt = e.target.value as MemoryType;
                  const s = MEMORY_SPECS[mt];
                  onChangeDraft({ ...draft, memoryType: mt, memoryMtps: s.defaultMtps });
                }}
                className="mt-1 w-full rounded border border-[#2B3A4A] bg-[#0B0F14] px-2.5 py-1.5 text-sm text-[#F1F5F9] focus:border-[#38BDF8] focus:outline-none"
              >
                {(Object.keys(MEMORY_SPECS) as MemoryType[]).map((mt) => {
                  const s = MEMORY_SPECS[mt];
                  const isLocked = Boolean(s.unlockTechId && !unlocked.has(s.unlockTechId));
                  return (
                    <option key={mt} value={mt} disabled={isLocked}>
                      {s.label} {isLocked ? '(Locked)' : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="mem-speed" className="text-[#9BB0C4]">Memory Transfer Rate</label>
                <span className="font-mono-spec text-[#F1F5F9]">{draft.memoryMtps} MT/s</span>
              </div>
              <input
                id="mem-speed"
                type="range"
                min={memSpec.minMtps}
                max={memSpec.maxMtps}
                step={200}
                value={draft.memoryMtps}
                onChange={(e) => update('memoryMtps', Number(e.target.value))}
                className="lab-slider mt-3"
              />
            </div>

            <div>
              <span className="block text-xs text-[#9BB0C4]">
                {draft.category === 'dGPU' ? 'Dedicated VRAM Capacity' : 'Dynamic UMA Framebuffer Cap'}
              </span>
              <div className="mt-1 flex flex-wrap gap-1">
                {UMA_OPTIONS.map((gb) => (
                  <button
                    key={gb}
                    type="button"
                    onClick={() => update('umaAllocationGb', gb)}
                    className={`rounded border px-2 py-1 font-mono-spec text-xs cursor-pointer ${
                      draft.umaAllocationGb === gb
                        ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#BAE6FD]'
                        : 'border-[#263443] bg-[#0B0F14] text-[#8EA3B8] hover:text-[#E6ECF2]'
                    }`}
                  >
                    {gb}G
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="mem-comp" className="text-[#9BB0C4]">Delta Color Compression</label>
                <span className="font-mono-spec text-[#F1F5F9]">{draft.memoryCompressionPct}%</span>
              </div>
              <input
                id="mem-comp"
                type="range"
                min={0}
                max={42}
                step={2}
                value={draft.memoryCompressionPct}
                onChange={(e) => update('memoryCompressionPct', Number(e.target.value))}
                className="lab-slider mt-3"
              />
            </div>

            <div>
              <label htmlFor="media-engine" className="block text-xs text-[#9BB0C4]">Media / Display Engine</label>
              <select
                id="media-engine"
                value={draft.mediaEngine}
                onChange={(e) => update('mediaEngine', e.target.value as MediaEngineTier)}
                className="mt-1 w-full rounded border border-[#2B3A4A] bg-[#0B0F14] px-2.5 py-1.5 text-sm text-[#F1F5F9] focus:border-[#E09F3E] focus:outline-none"
              >
                {(Object.keys(MEDIA_ENGINES) as MediaEngineTier[]).map((m) => (
                  <option key={m} value={m}>
                    {MEDIA_ENGINES[m].label} (+${MEDIA_ENGINES[m].costUsd})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="upscaler" className="block text-xs text-[#9BB0C4]">Upscaling Pipeline</label>
              <select
                id="upscaler"
                value={draft.upscalingTier}
                onChange={(e) => update('upscalingTier', e.target.value as UpscalingTier)}
                className="mt-1 w-full rounded border border-[#2B3A4A] bg-[#0B0F14] px-2.5 py-1.5 text-sm text-[#F1F5F9] focus:border-[#E09F3E] focus:outline-none"
              >
                {(Object.keys(UPSCALING_TIERS) as UpscalingTier[]).map((u) => {
                  const locked = Boolean(UPSCALING_TIERS[u].unlockTechId && !unlocked.has(UPSCALING_TIERS[u].unlockTechId!));
                  return (
                    <option key={u} value={u} disabled={locked}>
                      {UPSCALING_TIERS[u].label} {locked ? '(Locked)' : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="flex items-center gap-3 sm:col-span-2">
              <div className="flex-1">
                <label htmlFor="display-out" className="block text-xs text-[#9BB0C4]">Max Display Output</label>
                <select
                  id="display-out"
                  value={draft.maxDisplayOutput}
                  onChange={(e) => update('maxDisplayOutput', e.target.value as ChipDesign['maxDisplayOutput'])}
                  className="mt-1 w-full rounded border border-[#2B3A4A] bg-[#0B0F14] px-2.5 py-1.5 text-xs text-[#F1F5F9]"
                >
                  {(Object.keys(DISPLAY_LABELS) as ChipDesign['maxDisplayOutput'][]).map((d) => (
                    <option key={d} value={d}>{DISPLAY_LABELS[d]}</option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => update('vrrSupport', !draft.vrrSupport)}
                className={`mt-5 rounded border px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  draft.vrrSupport
                    ? 'border-[#34D399]/60 bg-[#34D399]/15 text-[#6EE7B7]'
                    : 'border-[#2B3A4A] bg-[#0B0F14] text-[#8EA3B8]'
                }`}
              >
                VRR {draft.vrrSupport ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          </div>

          {specs.umaWarningLevel !== 'ok' && (
            <div className="mt-3 flex items-start gap-2 rounded border border-[#F472B6]/40 bg-[#F472B6]/10 px-3 py-2 text-xs text-[#FBCFE8]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F472B6]" />
              <span>{specs.umaWarningMessage}</span>
            </div>
          )}
        </section>

        {/* 3. Power, Thermals & Positioning */}
        <section className="rounded-lg border border-[#23303E] bg-[#111820] p-4">
          <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
            3. Power Envelope, Cooling &amp; Launch Positioning
          </h3>

          <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="target-tdp" className="text-[#9BB0C4]">Target TDP (W)</label>
                <span className="font-mono-spec text-[#F1F5F9]">{draft.tdpWatts}W</span>
              </div>
              <input
                id="target-tdp"
                type="range"
                min={7}
                max={360}
                step={1}
                value={draft.tdpWatts}
                onChange={(e) => update('tdpWatts', Number(e.target.value))}
                className="lab-slider mt-1.5"
              />
            </div>

            <div className="rounded border border-[#1E2A36] bg-[#0B0F14] px-3 py-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#9BB0C4]">Tape-Out Risk</span>
                <span
                  data-testid="tapeout-risk-pct"
                  className={`font-mono-spec font-semibold ${
                    specs.tapeOutRiskPct >= 34
                      ? 'text-[#F87171]'
                      : specs.tapeOutRiskPct >= 18
                      ? 'text-[#F3C471]'
                      : 'text-[#34D399]'
                  }`}
                >
                  {specs.tapeOutRiskPct}%
                </span>
              </div>
              <p className="mt-0.5 text-[11px] leading-snug text-[#7E94AB]">
                {specs.tapeOutRiskNote}
              </p>
            </div>

            <div className="sm:col-span-2">
              <div className="flex justify-between text-xs">
                <label htmlFor="smartshift" className="text-[#9BB0C4]">Dynamic Power Sharing (SmartShift)</label>
                <span className="font-mono-spec text-[#F3C471]">
                  {draft.smartShiftBias < 0 ? `CPU Favored (${draft.smartShiftBias})` : draft.smartShiftBias > 25 ? `iGPU Favored (+${draft.smartShiftBias})` : `Balanced (${draft.smartShiftBias})`}
                </span>
              </div>
              <input
                id="smartshift"
                type="range"
                min={-40}
                max={60}
                step={5}
                value={draft.smartShiftBias}
                onChange={(e) => update('smartShiftBias', Number(e.target.value))}
                className="lab-slider mt-1.5"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="undervolt" className="text-[#9BB0C4]">Undervolt / Voltage Offset</label>
                <span className={`font-mono-spec ${specs.crashRiskPct >= 15 ? 'text-[#F87171]' : 'text-[#34D399]'}`}>
                  {(draft.undervoltMv ?? 0) > 0 ? `+${draft.undervoltMv}` : draft.undervoltMv ?? 0} mV · {specs.crashRiskPct}% crash risk
                </span>
              </div>
              <input
                id="undervolt"
                type="range"
                min={-120}
                max={60}
                step={10}
                value={draft.undervoltMv ?? 0}
                onChange={(e) => update('undervoltMv', Number(e.target.value))}
                className="lab-slider mt-1.5"
              />
            </div>

            <div>
              <span className="block text-xs text-[#9BB0C4]">Boost Curve Profile</span>
              <div className="mt-1 grid grid-cols-3 gap-1">
                {(Object.keys(BOOST_CURVES) as BoostCurveMode[]).map((bc) => (
                  <button
                    key={bc}
                    type="button"
                    onClick={() => update('boostCurve', bc)}
                    className={`rounded border py-1 text-xs font-medium cursor-pointer ${
                      (draft.boostCurve ?? 'balanced') === bc
                        ? 'border-[#E09F3E] bg-[#E09F3E]/15 text-[#F3C471]'
                        : 'border-[#263443] bg-[#0B0F14] text-[#8EA3B8]'
                    }`}
                  >
                    {BOOST_CURVES[bc].label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="cooler-tier" className="block text-xs text-[#9BB0C4]">Chassis &amp; Cooler Tier</label>
              <select
                id="cooler-tier"
                value={draft.coolerTier}
                onChange={(e) => update('coolerTier', e.target.value as CoolerTier)}
                className="mt-1 w-full rounded border border-[#2B3A4A] bg-[#0B0F14] px-2.5 py-1.5 text-sm text-[#F1F5F9]"
              >
                {(Object.keys(COOLER_TIERS) as CoolerTier[]).map((ct) => (
                  <option key={ct} value={ct}>
                    {COOLER_TIERS[ct].label} (≤{COOLER_TIERS[ct].maxSustainedWatts}W · +${COOLER_TIERS[ct].extraBomUsd})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="ambient" className="text-[#9BB0C4]">Ambient Temp</label>
                <span className="font-mono-spec text-[#F1F5F9]">{draft.ambientTempC}°C</span>
              </div>
              <input
                id="ambient"
                type="range"
                min={18}
                max={38}
                value={draft.ambientTempC}
                onChange={(e) => update('ambientTempC', Number(e.target.value))}
                className="lab-slider mt-3"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="msrp" className="text-[#9BB0C4]">Target MSRP</label>
                <span className={`font-mono-spec ${specs.grossMarginUsd < 0 ? 'text-[#F87171]' : 'text-[#34D399]'}`}>
                  ${draft.msrpUsd} ({specs.grossMarginPct}% margin)
                </span>
              </div>
              <input
                id="msrp"
                type="range"
                min={49}
                max={999}
                step={10}
                value={draft.msrpUsd}
                onChange={(e) => update('msrpUsd', Number(e.target.value))}
                className="lab-slider mt-1.5"
              />
            </div>

            <div>
              <span className="block text-xs text-[#9BB0C4]">Marketing Claim</span>
              <div className="mt-1 grid grid-cols-3 gap-1">
                {(
                  [
                    ['honest', 'Honest'],
                    ['optimistic', 'Hype'],
                    ['overhyped_8k', 'Fake 8K'],
                  ] as [MarketingClaim, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => update('marketingClaim', key)}
                    className={`rounded border py-1 text-xs font-medium cursor-pointer ${
                      draft.marketingClaim === key
                        ? key === 'overhyped_8k'
                          ? 'border-[#F87171] bg-[#F87171]/15 text-[#FCA5A5]'
                          : 'border-[#E09F3E] bg-[#E09F3E]/15 text-[#F3C471]'
                        : 'border-[#263443] bg-[#0B0F14] text-[#8EA3B8]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* RIGHT COLUMN: Live Die Floorplan + Telemetry Summary + Launch Action (5 cols) */}
      <div className="flex flex-col gap-3 lg:col-span-5">
        <div className="lg:sticky lg:top-[102px] flex flex-col gap-3">
          <DieFloorplan
            design={draft}
            bench={bench}
            activeWorkload={activeWorkload}
            onSelectWorkload={setActiveWorkload}
            heatOverlay={heatOverlay}
            onToggleHeat={() => setHeatOverlay((v) => !v)}
          />

          {/* Compact Live Telemetry Readout */}
          <section className="rounded-lg border border-[#23303E] bg-[#111820] p-3.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
                Live Spec Sheet &amp; Verdict
              </h3>
              <span className="font-mono-spec text-sm font-bold text-[#F3C471]">
                Grade {bench.reviewerGrade} · {bench.overallRating}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 border-y border-[#1D2835] py-3 text-xs sm:grid-cols-3">
              <div>
                <div className="text-[#7E94AB]">Open-World 3D</div>
                <div className="font-mono-spec mt-0.5 text-sm font-semibold text-[#F1F5F9]">
                  {bench.workloads.open_world.avgFps} FPS
                </div>
                <div className="font-mono-spec text-[11px] text-[#7E94AB]">
                  1% low: {bench.workloads.open_world.onePercentLowFps}
                </div>
              </div>

              <div>
                <div className="text-[#7E94AB]">Esports 1080p</div>
                <div className="font-mono-spec mt-0.5 text-sm font-semibold text-[#F1F5F9]">
                  {bench.workloads.esports.avgFps} FPS
                </div>
                <div className="font-mono-spec text-[11px] text-[#7E94AB]">
                  1% low: {bench.workloads.esports.onePercentLowFps}
                </div>
              </div>

              <div>
                <div className="text-[#7E94AB]">AI / Tensor</div>
                <div className="font-mono-spec mt-0.5 text-sm font-semibold text-[#F1F5F9]">
                  {specs.aiTops} TOPS
                </div>
                <div className="font-mono-spec text-[11px] text-[#7E94AB]">
                  {specs.av1Decode ? 'AV1 HW' : 'No AV1'}
                </div>
              </div>

              <div>
                <div className="text-[#7E94AB]">Peak Temp</div>
                <div className={`font-mono-spec mt-0.5 text-sm font-semibold ${specs.throttlePct > 15 ? 'text-[#F87171]' : 'text-[#F1F5F9]'}`}>
                  {specs.peakTempC}°C
                </div>
                <div className="font-mono-spec text-[11px] text-[#7E94AB]">
                  {specs.throttlePct > 0 ? `${specs.throttlePct}% throttle` : `${specs.fanNoiseDba} dBA`}
                </div>
              </div>

              <div>
                <div className="text-[#7E94AB]">Battery Life</div>
                <div className="font-mono-spec mt-0.5 text-sm font-semibold text-[#F1F5F9]">
                  {draft.segment === 'discrete_gpu' ? 'AC Only' : `${specs.batteryLifeHours} hrs`}
                </div>
                <div className="font-mono-spec text-[11px] text-[#7E94AB]">
                  {specs.sustainedWatts}W sust.
                </div>
              </div>

              <div>
                <div className="text-[#7E94AB]">Total BOM</div>
                <div className={`font-mono-spec mt-0.5 text-sm font-semibold ${specs.grossMarginUsd < 0 ? 'text-[#F87171]' : 'text-[#34D399]'}`}>
                  ${specs.bomCostUsd.toFixed(0)}
                </div>
                <div className="font-mono-spec text-[11px] text-[#7E94AB]">
                  Margin ${specs.grossMarginUsd.toFixed(0)}
                </div>
              </div>
            </div>

            {/* Primary bottleneck notice */}
            <div className="mt-3 flex items-start gap-2 rounded bg-[#0B0F14] px-3 py-2 text-xs">
              {bench.workloads.open_world.primaryBottleneck.key === 'gpu_bound' ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#34D399]" />
              ) : (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E09F3E]" />
              )}
              <div>
                <span className="font-semibold text-[#F1F5F9]">
                  {bench.workloads.open_world.primaryBottleneck.label} ({bench.workloads.open_world.primaryBottleneck.pct}%)
                </span>
                <span className="text-[#8EA3B8]"> — {bench.workloads.open_world.primaryBottleneck.explanation}</span>
              </div>
            </div>

            {/* Action buttons */}
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!canLaunch}
                onClick={() => onLaunchSku(draft)}
                className="flex flex-1 items-center justify-center gap-2 rounded bg-[#E09F3E] px-4 py-2.5 text-sm font-semibold text-[#0B0F14] transition-colors hover:bg-[#F3C471] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Rocket className="h-4 w-4" />
                <span>
                  Launch SKU ({state.sandboxMode ? 'Free' : `$${tapeOutCostM}M`} · {specs.tapeOutRiskPct}% risk)
                </span>
              </button>
              <button
                type="button"
                onClick={onOpenBenchmarks}
                className="rounded border border-[#324457] bg-[#161F29] px-4 py-2.5 text-sm font-medium text-[#E6ECF2] transition-colors hover:border-[#38BDF8]/60 hover:bg-[#1C2733] cursor-pointer whitespace-nowrap"
              >
                Stress Test
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
