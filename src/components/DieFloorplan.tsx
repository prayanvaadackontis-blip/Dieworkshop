import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Flame, Fan } from 'lucide-react';
import { BenchmarkSuiteResult, ChipDesign, RigViewMode, WorkloadId } from '../game/types';
import { CHANNEL_MODES, INTERCONNECT_TIERS, MEDIA_ENGINES, PACKAGING_MODES } from '../game/constants';

interface DieFloorplanProps {
  design: ChipDesign;
  bench: BenchmarkSuiteResult;
  activeWorkload: WorkloadId;
  onSelectWorkload?: (w: WorkloadId) => void;
  heatOverlay: boolean;
  onToggleHeat?: () => void;
}

type BlockId = 'cpu' | 'igpu' | 'cache' | 'io';

const VIEW_MODES: { id: RigViewMode; label: string }[] = [
  { id: 'die', label: 'Die View' },
  { id: 'laptop_thin', label: 'Thin Laptop' },
  { id: 'laptop_gaming', label: 'Gaming Laptop' },
  { id: 'desktop', label: 'Desktop PC' },
];

function FanRotor({ cx, cy, r, dur, blades = 7 }: { cx: number; cy: number; r: number; dur: string; blades?: number }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill="#090D12" stroke="#2D3E50" strokeWidth="1.5" />
      <g className="rig-fan-spin" style={{ '--fan-dur': dur } as React.CSSProperties}>
        {Array.from({ length: blades }).map((_, i) => {
          const angle = (i * 360) / blades;
          return (
            <path
              key={i}
              d={`M ${cx} ${cy} Q ${cx + r * 0.35} ${cy - r * 0.45} ${cx + r * 0.14} ${cy - r * 0.84} L ${cx - r * 0.18} ${cy - r * 0.78} Z`}
              fill="#4B6075"
              stroke="#647D96"
              strokeWidth="0.4"
              transform={`rotate(${angle} ${cx} ${cy})`}
            />
          );
        })}
        <circle cx={cx} cy={cy} r={Math.max(4, r * 0.24)} fill="#1E293B" stroke="#E09F3E" strokeWidth="1" />
      </g>
    </g>
  );
}

export const DieFloorplan: React.FC<DieFloorplanProps> = ({
  design,
  bench,
  activeWorkload,
  onSelectWorkload,
  heatOverlay,
  onToggleHeat,
}) => {
  const [hovered, setHovered] = useState<BlockId | null>(null);
  const [viewMode, setViewMode] = useState<RigViewMode>('die');
  const [stressTest, setStressTest] = useState(false);

  const { specs } = bench;
  const wl = bench.workloads[activeWorkload];

  const liveTempC = Math.min(104, Math.round(wl.tempC + (stressTest ? 11 : 0)));
  const liveWatts = Number((wl.wattsUsed * (stressTest ? 1.24 : 1)).toFixed(1));
  const isThrottling = liveTempC >= 92 || specs.throttlePct > 10;
  const showHeat = heatOverlay || stressTest;

  // RGB accent shifts with thermal/load state
  const rgbColor =
    liveTempC >= 90 ? '#F87171' : liveTempC >= 75 || stressTest ? '#F59E0B' : '#38BDF8';
  // Fan spin speed (smaller duration = faster spin)
  const fanDurSec = Math.max(0.28, 1.9 - (liveTempC / 100) * 1.15 - (stressTest ? 0.42 : 0));
  const fanDur = `${fanDurSec.toFixed(2)}s`;
  const fanRpm = Math.round(clampVal(900 + liveTempC * 32 + (stressTest ? 1400 : 0), 0, 5600));

  const W = 460;
  const H = 256;
  const PAD = 16;
  const innerW = W - PAD * 2;
  const innerH = H - PAD * 2;

  const pkgMode = design.packagingMode ?? 'monolithic';
  const pkgInfo = PACKAGING_MODES[pkgMode];
  const icInfo = INTERCONNECT_TIERS[design.interconnectTier ?? 'standard'];
  const eCores = design.eCores ?? 0;
  const vCacheStacks = design.vCacheStacks ?? 0;
  const isChiplet = pkgMode !== 'monolithic' && specs.chipletCount > 1;

  const totalPct =
    design.floorplan.cpuPct +
    design.floorplan.igpuPct +
    design.floorplan.cachePct +
    design.floorplan.ioPct || 100;

  const topFrac = Math.min(0.76, Math.max(0.45, (design.floorplan.cpuPct + design.floorplan.igpuPct) / totalPct));
  const topH = Math.round(innerH * topFrac) - 4;
  const botH = innerH - topH - 8;

  const cpuFrac = design.floorplan.cpuPct / Math.max(1, design.floorplan.cpuPct + design.floorplan.igpuPct);
  const cpuW = Math.round(innerW * Math.min(0.78, Math.max(0.2, cpuFrac))) - 4;
  const igpuW = innerW - cpuW - 8;

  const cacheFrac = design.floorplan.cachePct / Math.max(1, design.floorplan.cachePct + design.floorplan.ioPct);
  const cacheW = Math.round(innerW * Math.min(0.72, Math.max(0.25, cacheFrac))) - 4;
  const ioW = innerW - cacheW - 8;

  const tempHeatColor = (baseUtil: number, localTempDelta: number) => {
    const t = Math.min(104, liveTempC + localTempDelta * (baseUtil / 100));
    if (t >= 90) return 'rgba(248, 113, 113, 0.72)';
    if (t >= 76) return 'rgba(245, 158, 11, 0.62)';
    if (t >= 60) return 'rgba(224, 159, 62, 0.42)';
    return 'rgba(56, 189, 248, 0.28)';
  };

  const blocks: Record<BlockId, { title: string; area: number; util: number; detail: string; accent: string }> = {
    cpu: {
      title: `CPU Complex (${design.cpuCores}P${eCores > 0 ? `+${eCores}E` : ''} / ${specs.totalThreads}T)`,
      area: specs.cpuAreaMm2,
      util: wl.cpuUtilPct,
      detail: `${specs.cpuMaxClockGhz} GHz · ${specs.chipletCount} ${isChiplet ? 'CCDs' : 'die'} · ${wl.cpuWatts}W`,
      accent: '#34D399',
    },
    igpu: {
      title: `${design.category === 'dGPU' ? 'Shader Array' : 'iGPU Engine'} (${design.igpuUnits} EUs)`,
      area: specs.igpuAreaMm2,
      util: wl.igpuUtilPct,
      detail: `${specs.igpuClockMhz} MHz · ${wl.igpuWatts}W · ${design.umaAllocationGb} GB ${design.category === 'dGPU' ? 'VRAM' : 'UMA'}`,
      accent: '#F59E0B',
    },
    cache: {
      title: `L3 / SLC Cache (${specs.l3CacheMb} MB${vCacheStacks > 0 ? ` incl. +${specs.vCacheMb}MB 3D` : ''})`,
      area: specs.cacheAreaMm2,
      util: wl.cacheUtilPct,
      detail: `Base ${specs.baseL3CacheMb}MB${vCacheStacks > 0 ? ` + ${specs.vCacheMb}MB V-Cache` : ''} · ${design.memoryCompressionPct}% DCC`,
      accent: '#A78BFA',
    },
    io: {
      title: `I/O & PHY (${CHANNEL_MODES[design.channelMode].shortLabel} · ${design.ioDieNodeId ?? design.processNodeId})`,
      area: specs.ioAreaMm2,
      util: wl.ioUtilPct,
      detail: `${specs.effectiveBandwidthGbs} GB/s BW · ${MEDIA_ENGINES[design.mediaEngine].label} · ${specs.crossDieLatencyNs}ns hop`,
      accent: '#38BDF8',
    },
  };

  const cpuTileCount = Math.min(specs.totalCores, 24);
  const cpuCols = Math.max(2, Math.min(8, Math.ceil(Math.sqrt(cpuTileCount * 1.4))));
  const cpuRows = Math.max(1, Math.ceil(cpuTileCount / cpuCols));

  const euCols = Math.max(2, Math.min(10, Math.ceil(Math.sqrt(design.igpuUnits * 1.5))));
  const euRows = Math.max(1, Math.ceil(design.igpuUnits / euCols));

  const activeInfo = hovered ? blocks[hovered] : null;
  const chMode = CHANNEL_MODES[design.channelMode];

  const isGamingLaptop = viewMode === 'laptop_gaming';
  const laptopOverheat = viewMode === 'laptop_thin' && (!specs.thinLaptopFitOk || liveTempC >= 91);

  return (
    <div className="rounded-lg border border-[#23303E] bg-[#111820] p-4">
      {/* Header + 4-way Rig Viewer Toggle + Stress Test */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-semibold text-[#F1F5F9]">
            {viewMode === 'die'
              ? 'Live Die Floorplan'
              : viewMode === 'laptop_thin'
              ? 'Thin-and-Light Laptop Rig'
              : viewMode === 'laptop_gaming'
              ? 'Gaming Laptop (16") Rig'
              : 'Desktop Glass Tower Rig'}
          </h3>
          <p className="font-mono-spec text-xs text-[#7E94AB]">
            {specs.dieAreaMm2} mm² · {specs.transistorBillions}B trans · {specs.yieldPct}% yield · {specs.l3CacheMb}MB L3
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStressTest((s) => !s)}
            className={`flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              stressTest
                ? 'border-[#F87171]/70 bg-[#F87171]/20 text-[#FECACA]'
                : 'border-[#2B3A4A] bg-[#161F29] text-[#9BB0C4] hover:border-[#E09F3E]/50 hover:text-[#F3C471]'
            }`}
          >
            <Flame className="h-3 w-3" />
            <span>{stressTest ? 'Stress: ON' : 'Stress Test'}</span>
          </button>

          {viewMode === 'die' && onToggleHeat && (
            <button
              type="button"
              onClick={onToggleHeat}
              className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                heatOverlay
                  ? 'border-[#F87171]/60 bg-[#F87171]/15 text-[#FCA5A5]'
                  : 'border-[#2B3A4A] bg-[#161F29] text-[#9BB0C4] hover:text-[#E6ECF2]'
              }`}
            >
              {heatOverlay ? 'Heat On' : 'Heat Off'}
            </button>
          )}
        </div>
      </div>

      {/* 4-Way Rig View Mode Switcher */}
      <div
        role="tablist"
        aria-label="Hardware viewer mode"
        className="mb-2.5 grid grid-cols-4 gap-1 rounded border border-[#1E2A36] bg-[#0B0F14] p-0.5"
      >
        {VIEW_MODES.map((m) => (
          <button
            key={m.id}
            role="tab"
            type="button"
            aria-selected={viewMode === m.id}
            onClick={() => setViewMode(m.id)}
            className={`rounded py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === m.id
                ? 'bg-[#1D2A38] text-[#F3C471] ring-1 ring-[#E09F3E]/45'
                : 'text-[#8EA3B8] hover:text-[#E6ECF2]'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Interactive SVG Canvas */}
      <div className="silicon-reticle relative overflow-hidden rounded-md border border-[#1E2A36] bg-[#0B0F14] p-2">
        {viewMode === 'die' && (
          <svg
            data-testid="die-floorplan-svg"
            viewBox={`0 0 ${W} ${H}`}
            className="h-auto w-full select-none"
            role="img"
            aria-label={`Die floorplan for ${design.name}`}
          >
            <defs>
              <radialGradient id="hotspotGrad" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="#F87171" stopOpacity={stressTest ? '0.68' : '0.45'} />
                <stop offset="60%" stopColor="#F59E0B" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Outer package substrate & contact pads */}
            <rect x="6" y="6" width={W - 12} height={H - 12} rx="10" fill="#101720" stroke="#324457" strokeWidth="1.5" />
            {Array.from({ length: 14 }).map((_, i) => (
              <React.Fragment key={`pad-${i}`}>
                <rect x={36 + i * 29} y="2" width="10" height="4" fill="#B5924C" opacity="0.65" />
                <rect x={36 + i * 29} y={H - 6} width="10" height="4" fill="#B5924C" opacity="0.65" />
              </React.Fragment>
            ))}
            {Array.from({ length: 8 }).map((_, i) => (
              <React.Fragment key={`pad-v-${i}`}>
                <rect x="2" y={36 + i * 29} width="4" height="10" fill="#B5924C" opacity="0.65" />
                <rect x={W - 6} y={36 + i * 29} width="4" height="10" fill="#B5924C" opacity="0.65" />
              </React.Fragment>
            ))}

            {/* Interconnect bridge traces when in chiplet / 2.5D mode */}
            {isChiplet && (
              <g>
                <line x1={PAD + cpuW / 2} y1={PAD + topH - 2} x2={PAD + cacheW / 2} y2={PAD + topH + 10} stroke={icInfo.id === 'silicon_bridge' ? '#38BDF8' : '#E09F3E'} strokeWidth="3" strokeDasharray={icInfo.id === 'standard' ? '4 3' : undefined} opacity="0.85" />
                <line x1={PAD + cpuW + 8 + igpuW / 2} y1={PAD + topH - 2} x2={PAD + cacheW + 8 + ioW / 2} y2={PAD + topH + 10} stroke={icInfo.id === 'silicon_bridge' ? '#38BDF8' : '#E09F3E'} strokeWidth="3" strokeDasharray={icInfo.id === 'standard' ? '4 3' : undefined} opacity="0.85" />
              </g>
            )}

            {/* CPU CORE COMPLEX (Split into CCD tiles when chiplet mode!) */}
            <g onMouseEnter={() => setHovered('cpu')} onMouseLeave={() => setHovered(null)} className="cursor-pointer">
              <rect
                x={PAD}
                y={PAD}
                width={cpuW}
                height={topH}
                rx="4"
                fill={showHeat ? tempHeatColor(wl.cpuUtilPct, 8) : '#132622'}
                stroke={hovered === 'cpu' ? '#6EE7B7' : '#34D399'}
                strokeWidth={hovered === 'cpu' ? 2 : 1.2}
                strokeDasharray={isChiplet ? '5 3' : undefined}
              />
              {isChiplet && specs.chipletCount >= 2 && (
                <line
                  x1={PAD + cpuW / 2}
                  y1={PAD + 24}
                  x2={PAD + cpuW / 2}
                  y2={PAD + topH - 4}
                  stroke="#E09F3E"
                  strokeWidth="1.5"
                  opacity="0.7"
                />
              )}
              {Array.from({ length: cpuTileCount }).map((_, idx) => {
                const isECore = idx >= design.cpuCores;
                const r = Math.floor(idx / cpuCols);
                const c = idx % cpuCols;
                const cellW = (cpuW - 16 - (cpuCols - 1) * 4) / cpuCols;
                const cellH = (topH - 36 - (cpuRows - 1) * 4) / cpuRows;
                return (
                  <rect
                    key={`c-${idx}`}
                    x={PAD + 8 + c * (cellW + 4)}
                    y={PAD + 28 + r * (cellH + 4)}
                    width={Math.max(4, cellW)}
                    height={Math.max(4, cellH)}
                    rx="2"
                    fill={isECore ? '#2DD4BF' : '#34D399'}
                    opacity={showHeat ? 0.35 + (wl.cpuUtilPct / 100) * 0.45 : isECore ? 0.28 : 0.16 + (wl.cpuUtilPct / 100) * 0.36}
                    stroke={isECore ? '#2DD4BF' : '#34D399'}
                    strokeOpacity="0.55"
                    strokeWidth="0.6"
                  />
                );
              })}
              <text x={PAD + 8} y={PAD + 17} fill="#A7F3D0" fontSize="10.5" fontFamily="IBM Plex Mono, monospace" fontWeight="600">
                {cpuW < 120 ? (isChiplet ? `${specs.chipletCount}xCCD` : 'CPU') : `${isChiplet ? `${specs.chipletCount}x CCD` : 'CPU'} · ${design.cpuCores}P${eCores > 0 ? `+${eCores}E` : ''}`}
              </text>
              {cpuW >= 78 && (
                <text x={PAD + cpuW - 8} y={PAD + 17} fill="#E6ECF2" fontSize="10" fontFamily="IBM Plex Mono, monospace" textAnchor="end">
                  {wl.cpuUtilPct}%
                </text>
              )}
            </g>

            {/* iGPU / SHADER ARRAY */}
            <g onMouseEnter={() => setHovered('igpu')} onMouseLeave={() => setHovered(null)} className="cursor-pointer">
              <rect
                x={PAD + cpuW + 8}
                y={PAD}
                width={igpuW}
                height={topH}
                rx="4"
                fill={showHeat ? tempHeatColor(wl.igpuUtilPct, 12) : '#261D11'}
                stroke={hovered === 'igpu' ? '#FDE68A' : '#F59E0B'}
                strokeWidth={hovered === 'igpu' ? 2 : 1.2}
              />
              {Array.from({ length: Math.min(design.igpuUnits, 48) }).map((_, idx) => {
                const r = Math.floor(idx / euCols);
                const c = idx % euCols;
                const cellW = (igpuW - 16 - (euCols - 1) * 3) / euCols;
                const cellH = (topH - 36 - (euRows - 1) * 3) / euRows;
                return (
                  <rect
                    key={`eu-${idx}`}
                    x={PAD + cpuW + 16 + c * (cellW + 3)}
                    y={PAD + 28 + r * (cellH + 3)}
                    width={Math.max(3, cellW)}
                    height={Math.max(3, cellH)}
                    rx="1.5"
                    fill="#F59E0B"
                    opacity={showHeat ? 0.35 + (wl.igpuUtilPct / 100) * 0.45 : 0.16 + (wl.igpuUtilPct / 100) * 0.4}
                    stroke="#F59E0B"
                    strokeOpacity="0.45"
                    strokeWidth="0.5"
                  />
                );
              })}
              <text x={PAD + cpuW + 16} y={PAD + 17} fill="#FDE68A" fontSize="10.5" fontFamily="IBM Plex Mono, monospace" fontWeight="600">
                {igpuW < 120 ? (design.category === 'dGPU' ? 'GPU' : 'iGPU') : `${design.category === 'dGPU' ? 'GPU' : 'iGPU'} · ${design.igpuUnits} EU`}
              </text>
              {igpuW >= 78 && (
                <text x={PAD + innerW - 8} y={PAD + 17} fill="#E6ECF2" fontSize="10" fontFamily="IBM Plex Mono, monospace" textAnchor="end">
                  {wl.igpuUtilPct}%
                </text>
              )}
            </g>

            {/* L3 / SLC CACHE + Optional 3D V-Cache Stack Overlay */}
            <g onMouseEnter={() => setHovered('cache')} onMouseLeave={() => setHovered(null)} className="cursor-pointer">
              <rect
                x={PAD}
                y={PAD + topH + 8}
                width={cacheW}
                height={botH}
                rx="4"
                fill={showHeat ? tempHeatColor(wl.cacheUtilPct, 3) : '#1E1A2D'}
                stroke={hovered === 'cache' ? '#DDD6FE' : vCacheStacks > 0 ? '#C4B5FD' : '#A78BFA'}
                strokeWidth={hovered === 'cache' || vCacheStacks > 0 ? 1.8 : 1.2}
              />
              {Array.from({ length: 6 }).map((_, idx) => {
                const bankW = (cacheW - 16 - 5 * 3) / 6;
                return (
                  <rect
                    key={`b-${idx}`}
                    x={PAD + 8 + idx * (bankW + 3)}
                    y={PAD + topH + 34}
                    width={Math.max(4, bankW)}
                    height={Math.max(8, botH - 36)}
                    rx="1.5"
                    fill={vCacheStacks > 0 ? '#C4B5FD' : '#A78BFA'}
                    opacity={vCacheStacks > 0 ? 0.42 : 0.16 + (wl.cacheUtilPct / 100) * 0.34}
                  />
                );
              })}
              {vCacheStacks > 0 && (
                <rect
                  x={PAD + 4}
                  y={PAD + topH + botH - 12}
                  width={cacheW - 8}
                  height="10"
                  rx="2"
                  fill="#7C3AED"
                  opacity="0.85"
                />
              )}
              <text x={PAD + 8} y={PAD + topH + 25} fill="#DDD6FE" fontSize="10.5" fontFamily="IBM Plex Mono, monospace" fontWeight="600">
                {cacheW < 120 ? `L3 ${specs.l3CacheMb}M` : `L3 · ${specs.l3CacheMb}MB${vCacheStacks > 0 ? ' 3D' : ''}`}
              </text>
              {cacheW >= 82 && (
                <text x={PAD + cacheW - 8} y={PAD + topH + 25} fill="#E6ECF2" fontSize="10" fontFamily="IBM Plex Mono, monospace" textAnchor="end">
                  {wl.cacheUtilPct}%
                </text>
              )}
              {vCacheStacks > 0 && (
                <text x={PAD + cacheW / 2} y={PAD + topH + botH - 4} fill="#F5F3FF" fontSize="8.5" fontFamily="IBM Plex Mono, monospace" textAnchor="middle" fontWeight="600">
                  +{specs.vCacheMb}MB 3D V-CACHE STACK
                </text>
              )}
            </g>

            {/* I/O DIE / MEMORY PHY / MEDIA / NPU */}
            <g onMouseEnter={() => setHovered('io')} onMouseLeave={() => setHovered(null)} className="cursor-pointer">
              <rect
                x={PAD + cacheW + 8}
                y={PAD + topH + 8}
                width={ioW}
                height={botH}
                rx="4"
                fill={showHeat ? tempHeatColor(wl.ioUtilPct, 4) : '#122230'}
                stroke={hovered === 'io' ? '#BAE6FD' : '#38BDF8'}
                strokeWidth={hovered === 'io' ? 2 : 1.2}
              />
              <rect x={PAD + cacheW + 16} y={PAD + topH + 34} width={Math.max(12, ioW * 0.45)} height={Math.max(8, botH - 36)} rx="1.5" fill="#38BDF8" opacity={0.18 + (wl.ioUtilPct / 100) * 0.4} />
              <rect x={PAD + cacheW + 20 + ioW * 0.45} y={PAD + topH + 34} width={Math.max(10, ioW * 0.38)} height={Math.max(8, botH - 36)} rx="1.5" fill={design.rtAiBlockLevel > 0 ? '#E09F3E' : '#334155'} opacity="0.45" />
              <text x={PAD + cacheW + 16} y={PAD + topH + 25} fill="#BAE6FD" fontSize="10.5" fontFamily="IBM Plex Mono, monospace" fontWeight="600">
                {ioW < 110 ? (isChiplet ? 'IOD' : 'PHY') : `${isChiplet ? 'IOD' : 'PHY'}/${chMode.shortLabel}`}
              </text>
              {ioW >= 82 && (
                <text x={PAD + innerW - 8} y={PAD + topH + 25} fill="#E6ECF2" fontSize="10" fontFamily="IBM Plex Mono, monospace" textAnchor="end">
                  {wl.ioUtilPct}%
                </text>
              )}
            </g>

            {/* Live animated thermal hotspot overlay */}
            {showHeat && (
              <g pointerEvents="none" className={stressTest ? 'stress-pulse' : undefined}>
                <circle cx={PAD + cpuW * 0.52} cy={PAD + topH * 0.55} r={Math.min(82, Math.max(46, cpuW * 0.42))} fill="url(#hotspotGrad)" />
                <circle cx={PAD + cpuW + 8 + igpuW * 0.5} cy={PAD + topH * 0.52} r={Math.min(86, Math.max(44, igpuW * 0.46))} fill="url(#hotspotGrad)" />
              </g>
            )}

            {/* Packaging label corner */}
            <text x={W - 14} y={H - 8} fill="#7E94AB" fontSize="8.5" fontFamily="IBM Plex Mono, monospace" textAnchor="end">
              {pkgInfo.shortLabel} · {specs.crossDieLatencyNs}ns hop · {design.socketName ?? 'BGA'}
            </text>
          </svg>
        )}

        {/* LAPTOP MOTHERBOARD VIEW (Thin-and-Light vs Gaming 16") */}
        {(viewMode === 'laptop_thin' || viewMode === 'laptop_gaming') && (
          <svg
            data-testid="laptop-rig-svg"
            viewBox={`0 0 ${W} ${H}`}
            className="h-auto w-full select-none"
            role="img"
            aria-label={`${isGamingLaptop ? 'Gaming' : 'Thin-and-light'} laptop motherboard cooling view`}
          >
            {/* Chassis body */}
            <rect
              x="14"
              y="10"
              width={W - 28}
              height={H - 20}
              rx={isGamingLaptop ? 10 : 14}
              fill={isGamingLaptop ? '#121821' : '#161F28'}
              stroke={laptopOverheat ? '#F87171' : '#324457'}
              strokeWidth={laptopOverheat ? 2.2 : 1.5}
            />
            {/* Top intake vents + RGB lightbar */}
            <rect x="64" y="10" width={W - 128} height="6" rx="3" fill={rgbColor} opacity={stressTest ? '0.9' : '0.45'} />

            {/* Motherboard PCB */}
            <rect x="34" y="28" width={W - 68} height={isGamingLaptop ? 132 : 118} rx="5" fill="#0F201D" stroke="#1E3A34" strokeWidth="1.2" />

            {/* Dual Copper Heatpipes */}
            <path
              d={`M 96 66 L 195 66 Q 210 66 220 76 L 240 76 Q 250 66 265 66 L 364 66`}
              fill="none"
              stroke={stressTest ? '#F97316' : '#C87D4B'}
              strokeWidth={isGamingLaptop ? 10 : 6}
              strokeLinecap="round"
            />
            <path
              d={`M 96 86 L 195 86 Q 210 86 220 94 L 240 94 Q 250 86 265 86 L 364 86`}
              fill="none"
              stroke={stressTest ? '#FB923C' : '#B56E3E'}
              strokeWidth={isGamingLaptop ? 8 : 5}
              strokeLinecap="round"
            />

            {/* Soldered CPU/APU Package */}
            <rect
              x="185"
              y="56"
              width="90"
              height="62"
              rx="4"
              fill="#1E293B"
              stroke={laptopOverheat ? '#F87171' : '#34D399'}
              strokeWidth="1.8"
            />
            <rect x="206" y="70" width="48" height="34" rx="2" fill={liveTempC >= 88 ? '#7F1D1D' : '#112A24'} stroke="#E09F3E" strokeWidth="1" />
            <text x="230" y="90" fill="#F8FAFC" fontSize="9.5" fontFamily="IBM Plex Mono, monospace" textAnchor="middle" fontWeight="600">
              {design.skuNumber ?? design.name.slice(0, 6)}
            </text>
            <text x="230" y="130" fill="#9BB0C4" fontSize="9" fontFamily="IBM Plex Mono, monospace" textAnchor="middle">
              {liveWatts}W · {liveTempC}°C
            </text>

            {/* Dual Spinning Cooling Fans */}
            <FanRotor cx={88} cy={78} r={isGamingLaptop ? 36 : 29} dur={fanDur} />
            <FanRotor cx={372} cy={78} r={isGamingLaptop ? 36 : 29} dur={fanDur} />

            {/* Lower RAM/SSD & Battery Pack */}
            <rect x="48" y="170" width="364" height="58" rx="6" fill="#0D131A" stroke="#263443" strokeWidth="1.2" />
            <text x="64" y="196" fill="#C7D6E5" fontSize="10.5" fontFamily="IBM Plex Mono, monospace" fontWeight="600">
              {isGamingLaptop ? '90Wh Gaming Battery · Vapor Chamber' : '58Wh Ultrabook Battery · Slim Heatpipe'}
            </text>
            <text x="64" y="213" fill="#7E94AB" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
              {specs.batteryLifeHours > 0 ? `${specs.batteryLifeHours}h est.` : 'AC Required'} · Fans {fanRpm} RPM ({specs.fanNoiseDba} dBA) · {design.channelMode === 'single' ? '1-Ch RAM' : '2-Ch+ RAM'}
            </text>
            <text x="396" y="205" fill={rgbColor} fontSize="11" fontFamily="IBM Plex Mono, monospace" textAnchor="end" fontWeight="600">
              ${specs.estimatedRigCostUsd}
            </text>
          </svg>
        )}

        {/* DESKTOP GLASS TOWER PC VIEW */}
        {viewMode === 'desktop' && (
          <svg
            data-testid="desktop-rig-svg"
            viewBox={`0 0 ${W} ${H}`}
            className="h-auto w-full select-none"
            role="img"
            aria-label={`Desktop glass PC tower featuring ${design.name}`}
          >
            {/* Mid-tower glass frame */}
            <rect x="46" y="10" width="368" height="236" rx="8" fill="#0D1218" stroke="#3B4F64" strokeWidth="2" />
            {/* Ambient RGB LED strip inside glass panel */}
            <line x1="54" y1="18" x2="406" y2="18" stroke={rgbColor} strokeWidth="3.5" opacity={stressTest ? '0.95' : '0.6'} />
            <line x1="54" y1="18" x2="54" y2="186" stroke={rgbColor} strokeWidth="2.5" opacity="0.5" />

            {/* ATX Motherboard */}
            <rect x="128" y="28" width="220" height="162" rx="4" fill="#131B24" stroke="#283645" strokeWidth="1.2" />

            {/* 240mm AIO Top Radiator OR Tower Air */}
            {design.coolerTier === 'aio_240' && (
              <g>
                <rect x="148" y="14" width="164" height="18" rx="3" fill="#1E293B" stroke="#475569" strokeWidth="1" />
                <path d="M 282 32 C 296 58, 286 78, 248 80" fill="none" stroke="#334155" strokeWidth="4.5" />
                <path d="M 264 32 C 278 52, 268 72, 242 74" fill="none" stroke="#1E293B" strokeWidth="4" />
              </g>
            )}

            {/* CPU Socket (Illuminated when CPU/APU) */}
            <rect
              x="196"
              y="62"
              width="66"
              height="60"
              rx="4"
              fill={design.category !== 'dGPU' ? '#172E28' : '#18222E'}
              stroke={design.category !== 'dGPU' ? '#34D399' : '#334155'}
              strokeWidth={design.category !== 'dGPU' ? 2 : 1.2}
            />
            <circle cx="229" cy="92" r="18" fill="#0B0F14" stroke={design.category !== 'dGPU' ? rgbColor : '#475569'} strokeWidth="2" />
            <text x="229" y="95" fill="#F8FAFC" fontSize="8.5" fontFamily="IBM Plex Mono, monospace" textAnchor="middle" fontWeight="600">
              {design.category !== 'dGPU' ? `${liveTempC}°C` : 'HOST'}
            </text>
            <text x="229" y="54" fill="#9BB0C4" fontSize="8.5" fontFamily="IBM Plex Mono, monospace" textAnchor="middle">
              {design.socketName ?? 'AM5'}
            </text>

            {/* PCIe x16 GPU Slot (Tilts slightly when GPU Sag Risk is mild/severe!) */}
            <g
              transform={
                design.category === 'dGPU'
                  ? specs.gpuSagRisk === 'severe'
                    ? 'rotate(3.6 150 156)'
                    : specs.gpuSagRisk === 'mild'
                    ? 'rotate(1.6 150 156)'
                    : undefined
                  : undefined
              }
            >
              <rect
                x="146"
                y="142"
                width={design.category === 'dGPU' ? 186 : 140}
                height={design.category === 'dGPU' ? 30 : 12}
                rx="3"
                fill={design.category === 'dGPU' ? '#1F2937' : '#0B0F14'}
                stroke={
                  design.category === 'dGPU'
                    ? specs.gpuSagRisk === 'severe'
                      ? '#F87171'
                      : '#E09F3E'
                    : '#334155'
                }
                strokeWidth={design.category === 'dGPU' ? 2 : 1}
              />
              {design.category === 'dGPU' && (
                <>
                  <rect x="150" y="169" width="176" height="3" rx="1" fill={rgbColor} />
                  <text x="160" y="160" fill="#FDE68A" fontSize="9.5" fontFamily="IBM Plex Mono, monospace" fontWeight="600">
                    {design.name.slice(0, 16)} · {design.umaAllocationGb}GB
                  </text>
                </>
              )}
            </g>

            {/* Rear Exhaust + Front Intake Case Fans */}
            <FanRotor cx={88} cy={82} r={24} dur={fanDur} />
            <FanRotor cx={378} cy={66} r={24} dur={fanDur} />
            <FanRotor cx={378} cy={126} r={24} dur={fanDur} />
            <FanRotor cx={378} cy={186} r={24} dur={fanDur} />

            {/* PSU Shroud & Live Wattage / Cost Readout */}
            <rect x="56" y="198" width="292" height="38" rx="4" fill="#090D12" stroke="#243240" strokeWidth="1.2" />
            <text x="68" y="216" fill="#E6ECF2" fontSize="10" fontFamily="IBM Plex Mono, monospace" fontWeight="600">
              {liveWatts}W Draw · Est. Rig ${specs.estimatedRigCostUsd}
            </text>
            <text x="68" y="229" fill="#7E94AB" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">
              {fanRpm} RPM · {specs.fanNoiseDba} dBA · {design.coolerTier === 'aio_240' ? '240mm AIO' : 'Tower Air'}
            </text>
            {design.category === 'dGPU' && (
              <text
                x="338"
                y="222"
                fill={specs.gpuSagRisk === 'severe' ? '#F87171' : specs.gpuSagRisk === 'mild' ? '#F59E0B' : '#34D399'}
                fontSize="9.5"
                fontFamily="IBM Plex Mono, monospace"
                textAnchor="end"
                fontWeight="600"
              >
                Sag: {specs.gpuSagRisk.toUpperCase()}
              </text>
            )}
          </svg>
        )}
      </div>

      {/* Contextual Chassis Fit / Throttling Warning */}
      {(laptopOverheat || (viewMode === 'desktop' && specs.gpuSagRisk === 'severe') || (stressTest && isThrottling)) && (
        <div className="mt-2.5 flex items-start gap-2 rounded border border-[#F87171]/45 bg-[#F87171]/10 px-3 py-1.5 text-xs text-[#FECACA]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F87171]" />
          <span>
            {laptopOverheat
              ? specs.thinLaptopWarning
              : viewMode === 'desktop' && specs.gpuSagRisk === 'severe'
              ? `Severe GPU sag detected (${design.tdpWatts}W / ${specs.dieAreaMm2}mm² die). Include an anti-sag bracket in retail box.`
              : `Stress test hitting ${liveTempC}°C — thermal throttling active!`}
          </span>
        </div>
      )}

      {viewMode === 'laptop_thin' && !laptopOverheat && (
        <div className="mt-2.5 flex items-center gap-2 rounded border border-[#34D399]/30 bg-[#34D399]/8 px-3 py-1.5 text-xs text-[#A7F3D0]">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#34D399]" />
          <span>{specs.thinLaptopWarning}</span>
        </div>
      )}

      {/* Workload live simulation switcher */}
      {onSelectWorkload && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {(['office', 'esports', 'open_world', 'ai_compute'] as WorkloadId[]).map((id) => {
            const labels: Record<WorkloadId, string> = {
              office: 'Office',
              esports: 'Esports 1080p',
              open_world: 'Open-World 3D',
              ai_compute: 'AI / Compute',
            };
            const active = activeWorkload === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectWorkload(id)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#E09F3E] text-[#0B0F14]'
                    : 'bg-[#161F29] text-[#9BB0C4] hover:bg-[#1C2733] hover:text-[#E6ECF2]'
                }`}
              >
                {labels[id]}
              </button>
            );
          })}
        </div>
      )}

      {/* Fixed-height inspection bar */}
      <div className="mt-2.5 flex min-h-[40px] items-center justify-between gap-3 rounded border border-[#1E2A36] bg-[#0E141B] px-3 py-2 text-xs">
        {viewMode === 'die' && activeInfo ? (
          <>
            <div className="flex flex-wrap items-center gap-x-2">
              <span className="font-semibold text-[#F1F5F9]">{activeInfo.title}</span>
              <span aria-hidden="true" className="text-[#475569]">·</span>
              <span className="font-mono-spec text-[#9BB0C4]">{activeInfo.area} mm²</span>
              <span aria-hidden="true" className="text-[#475569]">·</span>
              <span className="text-[#9BB0C4]">{activeInfo.detail}</span>
            </div>
            <span className="font-mono-spec shrink-0 font-semibold" style={{ color: activeInfo.accent }}>
              {activeInfo.util}% Util
            </span>
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-x-2 text-[#7E94AB]">
            <Fan className="h-3.5 w-3.5 text-[#38BDF8]" />
            <span>
              {viewMode === 'die' ? 'Hover any silicon block to inspect' : `${fanRpm} RPM · ${specs.fanNoiseDba} dBA`}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-spec text-[#9BB0C4]">
              {liveTempC}°C · {liveWatts}W{stressTest ? ' (Stress)' : ''}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

function clampVal(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
