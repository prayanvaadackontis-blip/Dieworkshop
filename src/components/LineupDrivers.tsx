import React from 'react';
import { Layers, Wrench, Zap } from 'lucide-react';
import { SaveState } from '../game/types';
import { runBenchmarkSuite } from '../game/simulation';
import { CHANNEL_MODES, SEGMENT_META } from '../game/constants';

interface LineupDriversProps {
  state: SaveState;
  onPatchDriver: (skuId: string, mode: 'driver' | 'shader_cache') => void;
  onToggleSkuActive: (skuId: string) => void;
  onLoadToDraft: (skuId: string) => void;
}

export const LineupDrivers: React.FC<LineupDriversProps> = ({
  state,
  onPatchDriver,
  onToggleSkuActive,
  onLoadToDraft,
}) => {
  const mods = {
    dramPriceMultiplier: state.dramPriceMultiplier,
    waferPriceMultiplier: state.waferPriceMultiplier,
    unlockedTechIds: state.unlockedTechIds,
  };

  // Quarterly revenue/cash SVG chart
  const hist = state.quarterHistory;
  const maxRev = Math.max(40, ...hist.map((h) => h.revenueM));
  const chartW = 640;
  const chartH = 150;
  const padL = 44;
  const padB = 26;
  const plotW = chartW - padL - 20;
  const plotH = chartH - padB - 16;

  return (
    <div className="panel-enter flex flex-col gap-5">
      {/* Financial History Bar Chart */}
      <section className="rounded-lg border border-[#23303E] bg-[#111820] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#E09F3E]" />
            <h2 className="font-display text-lg font-semibold text-[#F1F5F9]">
              Launched Lineup &amp; Driver Maturity
            </h2>
          </div>
          <span className="font-mono-spec text-xs text-[#9BB0C4]">
            Active SKUs: {state.launchedSkus.filter((s) => s.active).length} / {state.launchedSkus.length}
          </span>
        </div>

        <svg viewBox={`0 0 ${chartW} ${chartH}`} className="mt-3 h-auto w-full rounded bg-[#0B0F14]">
          {[0, 0.5, 1].map((t) => {
            const y = 16 + (1 - t) * plotH;
            return (
              <React.Fragment key={t}>
                <line x1={padL} x2={chartW - 20} y1={y} y2={y} stroke="#1D2835" strokeWidth="1" />
                <text x={padL - 6} y={y + 3} fill="#7E94AB" fontSize="9" fontFamily="IBM Plex Mono, monospace" textAnchor="end">
                  ${Math.round(maxRev * t)}M
                </text>
              </React.Fragment>
            );
          })}

          {hist.map((h, i) => {
            const step = plotW / Math.max(1, hist.length);
            const barW = Math.min(34, step * 0.56);
            const x = padL + i * step + (step - barW) / 2;
            const barH = Math.max(2, (h.revenueM / maxRev) * plotH);
            const y = 16 + plotH - barH;
            return (
              <g key={`${h.label}-${i}`}>
                <rect x={x} y={y} width={barW} height={barH} rx="2" fill="#E09F3E" opacity="0.88" />
                <text
                  x={x + barW / 2}
                  y={chartH - 9}
                  fill="#7E94AB"
                  fontSize="9"
                  fontFamily="IBM Plex Mono, monospace"
                  textAnchor="middle"
                >
                  {h.label.replace('20', "'")}
                </text>
              </g>
            );
          })}
        </svg>
      </section>

      {/* SKU Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {state.launchedSkus.map((sku) => {
          const bench = runBenchmarkSuite(sku.design, state.year, mods);
          const matPct = Math.round(sku.design.driverMaturity * 100);
          const isMaxDriver = sku.design.driverMaturity >= 0.99;

          return (
            <article
              key={sku.skuId}
              className={`rounded-lg border p-4 ${
                sku.active
                  ? 'border-[#263443] bg-[#111820]'
                  : 'border-[#1B2531] bg-[#0D131A] opacity-75'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-xs text-[#7E94AB]">
                    {SEGMENT_META[sku.design.segment].label} · {sku.design.processNodeId} ·{' '}
                    {CHANNEL_MODES[sku.design.channelMode].shortLabel} {sku.design.memoryType} ·{' '}
                    {sku.launchedYear} Q{sku.launchedQuarter}
                  </div>
                  <h3 className="font-display mt-0.5 text-lg font-semibold text-[#F1F5F9]">
                    {sku.design.name}
                  </h3>
                  {sku.tapeOutStatus && (
                    <div
                      className={`mt-1 font-mono-spec text-[11px] ${
                        sku.tapeOutStatus === 'respin_delayed'
                          ? 'text-[#F87171]'
                          : sku.tapeOutStatus === 'errata_patched'
                          ? 'text-[#A78BFA]'
                          : 'text-[#34D399]'
                      }`}
                    >
                      Tape-Out:{' '}
                      {sku.tapeOutStatus === 'clean'
                        ? 'Clean'
                        : sku.tapeOutStatus === 'errata_patched'
                        ? 'Errata Patched'
                        : `Mask Respin${sku.respinCostM ? ` (+$${sku.respinCostM}M)` : ''}`}
                    </div>
                  )}
                  {sku.errataNote && (
                    <p className="mt-0.5 text-[11px] text-[#8EA3B8]">{sku.errataNote}</p>
                  )}
                </div>
                <div className="text-right">
                  <div className="font-mono-spec text-sm font-bold text-[#F3C471]">
                    Score {bench.overallRating} ({bench.reviewerGrade})
                  </div>
                  <div className="font-mono-spec text-[11px] text-[#7E94AB]">
                    MSRP ${sku.design.msrpUsd} · BOM ${bench.specs.bomCostUsd.toFixed(0)}
                  </div>
                </div>
              </div>

              {/* Performance & Sales grid */}
              <div className="mt-3 grid grid-cols-3 gap-3 rounded border border-[#1D2835] bg-[#0B0F14] p-3 text-xs">
                <div>
                  <div className="text-[#7E94AB]">Open-World</div>
                  <div className="font-mono-spec mt-0.5 font-semibold text-[#F1F5F9]">
                    {bench.workloads.open_world.avgFps} FPS
                  </div>
                  <div className="font-mono-spec text-[11px] text-[#38BDF8]">
                    1% low: {bench.workloads.open_world.onePercentLowFps}
                  </div>
                </div>
                <div>
                  <div className="text-[#7E94AB]">Last Qtr Units</div>
                  <div className="font-mono-spec mt-0.5 font-semibold text-[#F1F5F9]">
                    {sku.lastQuarterUnits}k
                  </div>
                  <div className="font-mono-spec text-[11px] text-[#7E94AB]">
                    Total: {sku.unitsSoldTotal}k
                  </div>
                </div>
                <div>
                  <div className="text-[#7E94AB]">Last Qtr Profit</div>
                  <div
                    className={`font-mono-spec mt-0.5 font-semibold ${
                      sku.lastQuarterProfitM >= 0 ? 'text-[#34D399]' : 'text-[#F87171]'
                    }`}
                  >
                    ${sku.lastQuarterProfitM.toFixed(1)}M
                  </div>
                  <div className="font-mono-spec text-[11px] text-[#7E94AB]">
                    Rev ${sku.lastQuarterRevenueM.toFixed(1)}M
                  </div>
                </div>
              </div>

              {/* Driver Maturity Arc */}
              <div className="mt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#9BB0C4]">
                    Driver Maturity · {sku.driverPatchesReleased} patch{sku.driverPatchesReleased === 1 ? '' : 'es'}
                    {sku.shaderCacheOptimized ? ' · Shader Cache Pre-Built' : ''}
                  </span>
                  <span className="font-mono-spec font-semibold text-[#A78BFA]">{matPct}%</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded bg-[#0B0F14]">
                  <div
                    className="h-full rounded bg-[#A78BFA] transition-all"
                    style={{ width: `${matPct}%` }}
                  />
                </div>
              </div>

              {/* Actions */}
              <div className="mt-3.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isMaxDriver || (!state.sandboxMode && state.cashM < 3.5)}
                  onClick={() => onPatchDriver(sku.skuId, 'driver')}
                  className="flex items-center gap-1.5 rounded border border-[#A78BFA]/50 bg-[#A78BFA]/12 px-3 py-1.5 text-xs font-medium text-[#DDD6FE] hover:bg-[#A78BFA]/20 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  Driver Patch ({state.sandboxMode ? 'Free' : '$3.5M'})
                </button>

                <button
                  type="button"
                  disabled={isMaxDriver || sku.shaderCacheOptimized || (!state.sandboxMode && state.cashM < 6)}
                  onClick={() => onPatchDriver(sku.skuId, 'shader_cache')}
                  className="flex items-center gap-1.5 rounded border border-[#38BDF8]/50 bg-[#38BDF8]/12 px-3 py-1.5 text-xs font-medium text-[#BAE6FD] hover:bg-[#38BDF8]/20 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Zap className="h-3.5 w-3.5" />
                  Shader Cache ({state.sandboxMode ? 'Free' : '$6M'})
                </button>

                <button
                  type="button"
                  onClick={() => onLoadToDraft(sku.skuId)}
                  className="ml-auto rounded border border-[#2B3A4A] bg-[#161F29] px-2.5 py-1.5 text-xs text-[#C7D6E5] hover:border-[#E09F3E]/60 cursor-pointer"
                >
                  Clone Rev
                </button>
                <button
                  type="button"
                  onClick={() => onToggleSkuActive(sku.skuId)}
                  className="rounded border border-[#2B3A4A] px-2.5 py-1.5 text-xs text-[#8EA3B8] hover:text-[#F1F5F9] cursor-pointer"
                >
                  {sku.active ? 'Retire' : 'Re-list'}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
