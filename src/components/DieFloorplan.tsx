import React, { useState } from 'react';
import { BenchmarkSuiteResult, ChipDesign, WorkloadId } from '../game/types';
import { CHANNEL_MODES, MEDIA_ENGINES } from '../game/constants';

interface DieFloorplanProps {
  design: ChipDesign;
  bench: BenchmarkSuiteResult;
  activeWorkload: WorkloadId;
  onSelectWorkload?: (w: WorkloadId) => void;
  heatOverlay: boolean;
  onToggleHeat?: () => void;
}

type BlockId = 'cpu' | 'igpu' | 'cache' | 'io';

export const DieFloorplan: React.FC<DieFloorplanProps> = ({
  design,
  bench,
  activeWorkload,
  onSelectWorkload,
  heatOverlay,
  onToggleHeat,
}) => {
  const [hovered, setHovered] = useState<BlockId | null>(null);
  const { specs } = bench;
  const wl = bench.workloads[activeWorkload];

  // Physical aspect ratio based on die area (square-ish rectilinear chip)
  const W = 460;
  const H = 248;
  const PAD = 16;
  const innerW = W - PAD * 2;
  const innerH = H - PAD * 2;

  const totalPct =
    design.floorplan.cpuPct +
    design.floorplan.igpuPct +
    design.floorplan.cachePct +
    design.floorplan.ioPct || 100;

  // Layout partition:
  // Top-left: CPU Core Complex, Top-right: iGPU Shader Array
  // Bottom strip split: L3/SLC Cache + I/O / Memory PHY / Media / RT-AI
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
    const t = Math.min(102, wl.tempC + localTempDelta * (baseUtil / 100));
    if (t >= 90) return 'rgba(248, 113, 113, 0.72)';
    if (t >= 76) return 'rgba(245, 158, 11, 0.62)';
    if (t >= 60) return 'rgba(224, 159, 62, 0.42)';
    return 'rgba(56, 189, 248, 0.28)';
  };

  const blocks: Record<BlockId, { title: string; area: number; util: number; detail: string; accent: string }> = {
    cpu: {
      title: `CPU Complex (${design.cpuCores}C/${design.smtEnabled ? design.cpuCores * 2 : design.cpuCores}T)`,
      area: specs.cpuAreaMm2,
      util: wl.cpuUtilPct,
      detail: `${specs.cpuMaxClockGhz} GHz peak · ${wl.cpuWatts}W draw in ${wl.label}`,
      accent: '#34D399',
    },
    igpu: {
      title: `${design.category === 'dGPU' ? 'Shader Array' : 'iGPU Engine'} (${design.igpuUnits} EUs)`,
      area: specs.igpuAreaMm2,
      util: wl.igpuUtilPct,
      detail: `${specs.igpuClockMhz} MHz · ${wl.igpuWatts}W draw · ${design.umaAllocationGb} GB ${design.category === 'dGPU' ? 'VRAM' : 'UMA'}`,
      accent: '#F59E0B',
    },
    cache: {
      title: `L3 / SLC Victim Cache (${specs.l3CacheMb} MB)`,
      area: specs.cacheAreaMm2,
      util: wl.cacheUtilPct,
      detail: `Shields memory fetches · ${design.memoryCompressionPct}% delta compression`,
      accent: '#A78BFA',
    },
    io: {
      title: `PHY / Media / NPU (${CHANNEL_MODES[design.channelMode].shortLabel})`,
      area: specs.ioAreaMm2,
      util: wl.ioUtilPct,
      detail: `${specs.effectiveBandwidthGbs} GB/s eff. BW · ${MEDIA_ENGINES[design.mediaEngine].label} · ${specs.aiTops} TOPS`,
      accent: '#38BDF8',
    },
  };

  const cpuCols = Math.max(2, Math.min(8, Math.ceil(Math.sqrt(design.cpuCores * 1.4))));
  const cpuRows = Math.max(1, Math.ceil(design.cpuCores / cpuCols));

  const euCols = Math.max(2, Math.min(10, Math.ceil(Math.sqrt(design.igpuUnits * 1.5))));
  const euRows = Math.max(1, Math.ceil(design.igpuUnits / euCols));

  const activeInfo = hovered ? blocks[hovered] : null;
  const chMode = CHANNEL_MODES[design.channelMode];

  return (
    <div className="rounded-lg border border-[#23303E] bg-[#111820] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-semibold text-[#F1F5F9]">
            Live Die Floorplan
          </h3>
          <p className="font-mono-spec text-xs text-[#7E94AB]">
            {specs.dieAreaMm2} mm² · {specs.transistorBillions}B trans · {specs.yieldPct}% yield ({specs.diesPerWafer} DPW)
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onToggleHeat && (
            <button
              type="button"
              onClick={onToggleHeat}
              className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                heatOverlay
                  ? 'border-[#F87171]/60 bg-[#F87171]/15 text-[#FCA5A5]'
                  : 'border-[#2B3A4A] bg-[#161F29] text-[#9BB0C4] hover:text-[#E6ECF2]'
              }`}
            >
              {heatOverlay ? 'Thermal Map On' : 'Thermal Map Off'}
            </button>
          )}
        </div>
      </div>

      {/* Interactive SVG Die Canvas */}
      <div className="silicon-reticle relative overflow-hidden rounded-md border border-[#1E2A36] bg-[#0B0F14] p-2">
        <svg
          data-testid="die-floorplan-svg"
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label={`Interactive die floorplan showing ${design.name} blocks: CPU ${specs.cpuAreaMm2} square millimeters, GPU ${specs.igpuAreaMm2} square millimeters, Cache ${specs.cacheAreaMm2} square millimeters, IO and Memory ${specs.ioAreaMm2} square millimeters`}
        >
          {/* Outer substrate frame & gold contact pads */}
          <rect
            x="6"
            y="6"
            width={W - 12}
            height={H - 12}
            rx="10"
            fill="#101720"
            stroke="#324457"
            strokeWidth="1.5"
          />
          {Array.from({ length: 14 }).map((_, i) => (
            <React.Fragment key={`pad-${i}`}>
              <rect x={36 + i * 29} y="2" width="10" height="4" fill="#64748B" opacity="0.6" />
              <rect x={36 + i * 29} y={H - 6} width="10" height="4" fill="#64748B" opacity="0.6" />
            </React.Fragment>
          ))}
          {Array.from({ length: 8 }).map((_, i) => (
            <React.Fragment key={`pad-v-${i}`}>
              <rect x="2" y={36 + i * 29} width="4" height="10" fill="#64748B" opacity="0.6" />
              <rect x={W - 6} y={36 + i * 29} width="4" height="10" fill="#64748B" opacity="0.6" />
            </React.Fragment>
          ))}

          {/* CPU CORE COMPLEX */}
          <g
            onMouseEnter={() => setHovered('cpu')}
            onMouseLeave={() => setHovered(null)}
            className="cursor-pointer transition-opacity"
          >
            <rect
              x={PAD}
              y={PAD}
              width={cpuW}
              height={topH}
              rx="4"
              fill={heatOverlay ? tempHeatColor(wl.cpuUtilPct, 6) : '#132622'}
              stroke={hovered === 'cpu' ? '#6EE7B7' : '#34D399'}
              strokeWidth={hovered === 'cpu' ? 2 : 1.2}
            />
            {/* Core tiles */}
            {Array.from({ length: Math.min(design.cpuCores, 24) }).map((_, idx) => {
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
                  fill="#34D399"
                  opacity={heatOverlay ? 0.25 + (wl.cpuUtilPct / 100) * 0.45 : 0.14 + (wl.cpuUtilPct / 100) * 0.36}
                  stroke="#34D399"
                  strokeOpacity="0.45"
                  strokeWidth="0.6"
                />
              );
            })}
            <text x={PAD + 8} y={PAD + 17} fill="#A7F3D0" fontSize="11" fontFamily="IBM Plex Mono, monospace" fontWeight="600">
              CPU · {specs.cpuAreaMm2}mm²
            </text>
            <text x={PAD + cpuW - 8} y={PAD + 17} fill="#E6ECF2" fontSize="10" fontFamily="IBM Plex Mono, monospace" textAnchor="end">
              {wl.cpuUtilPct}%
            </text>
          </g>

          {/* iGPU / SHADER ARRAY */}
          <g
            onMouseEnter={() => setHovered('igpu')}
            onMouseLeave={() => setHovered(null)}
            className="cursor-pointer transition-opacity"
          >
            <rect
              x={PAD + cpuW + 8}
              y={PAD}
              width={igpuW}
              height={topH}
              rx="4"
              fill={heatOverlay ? tempHeatColor(wl.igpuUtilPct, 10) : '#261D11'}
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
                  opacity={heatOverlay ? 0.25 + (wl.igpuUtilPct / 100) * 0.45 : 0.14 + (wl.igpuUtilPct / 100) * 0.42}
                  stroke="#F59E0B"
                  strokeOpacity="0.4"
                  strokeWidth="0.5"
                />
              );
            })}
            <text x={PAD + cpuW + 16} y={PAD + 17} fill="#FDE68A" fontSize="11" fontFamily="IBM Plex Mono, monospace" fontWeight="600">
              {design.category === 'dGPU' ? 'GPU' : 'iGPU'} · {specs.igpuAreaMm2}mm²
            </text>
            <text x={PAD + innerW - 8} y={PAD + 17} fill="#E6ECF2" fontSize="10" fontFamily="IBM Plex Mono, monospace" textAnchor="end">
              {wl.igpuUtilPct}%
            </text>
          </g>

          {/* L3 / SLC VICTIM CACHE */}
          <g
            onMouseEnter={() => setHovered('cache')}
            onMouseLeave={() => setHovered(null)}
            className="cursor-pointer transition-opacity"
          >
            <rect
              x={PAD}
              y={PAD + topH + 8}
              width={cacheW}
              height={botH}
              rx="4"
              fill={heatOverlay ? tempHeatColor(wl.cacheUtilPct, 2) : '#1E1A2D'}
              stroke={hovered === 'cache' ? '#DDD6FE' : '#A78BFA'}
              strokeWidth={hovered === 'cache' ? 2 : 1.2}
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
                  fill="#A78BFA"
                  opacity={0.14 + (wl.cacheUtilPct / 100) * 0.34}
                />
              );
            })}
            <text x={PAD + 8} y={PAD + topH + 25} fill="#DDD6FE" fontSize="11" fontFamily="IBM Plex Mono, monospace" fontWeight="600">
              L3/SLC · {specs.l3CacheMb}MB
            </text>
            <text x={PAD + cacheW - 8} y={PAD + topH + 25} fill="#E6ECF2" fontSize="10" fontFamily="IBM Plex Mono, monospace" textAnchor="end">
              {wl.cacheUtilPct}%
            </text>
          </g>

          {/* MEMORY PHY / MEDIA / RT-AI */}
          <g
            onMouseEnter={() => setHovered('io')}
            onMouseLeave={() => setHovered(null)}
            className="cursor-pointer transition-opacity"
          >
            <rect
              x={PAD + cacheW + 8}
              y={PAD + topH + 8}
              width={ioW}
              height={botH}
              rx="4"
              fill={heatOverlay ? tempHeatColor(wl.ioUtilPct, 4) : '#122230'}
              stroke={hovered === 'io' ? '#BAE6FD' : '#38BDF8'}
              strokeWidth={hovered === 'io' ? 2 : 1.2}
            />
            {/* Sub-blocks: Memory Channels + Media + AI */}
            <rect
              x={PAD + cacheW + 16}
              y={PAD + topH + 34}
              width={Math.max(12, ioW * 0.45)}
              height={Math.max(8, botH - 36)}
              rx="1.5"
              fill="#38BDF8"
              opacity={0.18 + (wl.ioUtilPct / 100) * 0.4}
            />
            <rect
              x={PAD + cacheW + 20 + ioW * 0.45}
              y={PAD + topH + 34}
              width={Math.max(10, ioW * 0.38)}
              height={Math.max(8, botH - 36)}
              rx="1.5"
              fill={design.rtAiBlockLevel > 0 ? '#E09F3E' : '#334155'}
              opacity="0.45"
            />
            <text x={PAD + cacheW + 16} y={PAD + topH + 25} fill="#BAE6FD" fontSize="11" fontFamily="IBM Plex Mono, monospace" fontWeight="600">
              PHY/{chMode.shortLabel} · I/O
            </text>
            <text x={PAD + innerW - 8} y={PAD + topH + 25} fill="#E6ECF2" fontSize="10" fontFamily="IBM Plex Mono, monospace" textAnchor="end">
              {wl.ioUtilPct}%
            </text>
          </g>
        </svg>
      </div>

      {/* Workload live simulation switcher */}
      {onSelectWorkload && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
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

      {/* Hover inspection bar (always fixed height so layout never jumps) */}
      <div className="mt-3 flex min-h-[42px] items-center justify-between gap-3 rounded border border-[#1E2A36] bg-[#0E141B] px-3 py-2 text-xs">
        {activeInfo ? (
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
            <span>Hover any silicon block to inspect area, power &amp; utilization</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-spec text-[#9BB0C4]">
              Peak {wl.tempC}°C · {wl.wattsUsed}W
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
