import React, { useState } from 'react';
import { Activity, AlertTriangle, Info, SlidersHorizontal } from 'lucide-react';
import { CHANNEL_MODES, COOLER_TIERS } from '../game/constants';
import {
  BenchmarkSuiteResult,
  ChannelMode,
  ChipDesign,
  CoolerTier,
  SaveState,
  WorkloadId,
} from '../game/types';

interface BenchmarkLabProps {
  state: SaveState;
  draft: ChipDesign;
  bench: BenchmarkSuiteResult;
  onChangeDraft: (next: ChipDesign) => void;
  onPlayClick: () => void;
}

const UMA_QUICK = [0.5, 1, 2, 4, 8];

export const BenchmarkLab: React.FC<BenchmarkLabProps> = ({
  state,
  draft,
  bench,
  onChangeDraft,
  onPlayClick,
}) => {
  const [selectedWl, setSelectedWl] = useState<WorkloadId>('open_world');
  const [hoveredSliceKey, setHoveredSliceKey] = useState<string | null>(null);
  const unlocked = new Set(state.unlockedTechIds);

  const wl = bench.workloads[selectedWl];
  const { specs } = bench;

  // Build SVG polyline for 60-second thermal & clock curve
  const chartW = 520;
  const chartH = 165;
  const padL = 36;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const toX = (sec: number) => padL + (sec / 60) * plotW;
  const toYClock = (pct: number) => padT + ((110 - Math.max(40, Math.min(110, pct))) / 70) * plotH;
  const toYTemp = (temp: number) => padT + ((105 - Math.max(20, Math.min(105, temp))) / 85) * plotH;

  const clockPath = wl.thermalCurve
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.second).toFixed(1)} ${toYClock(p.clockPct).toFixed(1)}`)
    .join(' ');
  const tempPath = wl.thermalCurve
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.second).toFixed(1)} ${toYTemp(p.tempC).toFixed(1)}`)
    .join(' ');

  return (
    <div className="panel-enter flex flex-col gap-5">
      {/* Live What-If Hardware Bar (instant response!) */}
      <section className="rounded-lg border border-[#23303E] bg-[#111820] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[#E09F3E]" />
            <h2 className="font-display text-lg font-semibold text-[#F1F5F9]">
              Live Benchmark &amp; Bottleneck Lab — {draft.name}
            </h2>
          </div>
          <span className="text-xs text-[#7E94AB]">
            Toggle RAM channels, TDP, UMA buffer, or driver maturity to watch FPS &amp; bottlenecks react immediately.
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {/* Channel Mode */}
          <div>
            <span className="block text-xs text-[#9BB0C4]">System Memory Channels</span>
            <div className="mt-1.5 flex gap-1">
              {(['single', 'dual', 'quad', 'on_package_hbm'] as ChannelMode[]).map((cm) => {
                const locked = cm === 'on_package_hbm' && !unlocked.has('pkg_25d_cowos');
                return (
                  <button
                    key={cm}
                    type="button"
                    disabled={locked}
                    onClick={() => {
                      onPlayClick();
                      onChangeDraft({ ...draft, channelMode: cm });
                    }}
                    className={`flex-1 rounded border py-1.5 text-xs font-medium transition-colors ${
                      locked
                        ? 'border-[#1E2A36] bg-[#0B0F14] text-[#526579] cursor-not-allowed'
                        : draft.channelMode === cm
                        ? 'border-[#38BDF8] bg-[#38BDF8]/18 text-[#BAE6FD] cursor-pointer'
                        : 'border-[#263443] bg-[#0B0F14] text-[#9BB0C4] hover:text-[#F1F5F9] cursor-pointer'
                    }`}
                  >
                    {CHANNEL_MODES[cm].shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* UMA Framebuffer */}
          <div>
            <span className="block text-xs text-[#9BB0C4]">UMA Buffer Reservation</span>
            <div className="mt-1.5 flex gap-1">
              {UMA_QUICK.map((gb) => (
                <button
                  key={gb}
                  type="button"
                  onClick={() => {
                    onPlayClick();
                    onChangeDraft({ ...draft, umaAllocationGb: gb });
                  }}
                  className={`flex-1 rounded border py-1.5 font-mono-spec text-xs transition-colors cursor-pointer ${
                    draft.umaAllocationGb === gb
                      ? 'border-[#F472B6] bg-[#F472B6]/15 text-[#FBCFE8]'
                      : 'border-[#263443] bg-[#0B0F14] text-[#9BB0C4] hover:text-[#F1F5F9]'
                  }`}
                >
                  {gb}G
                </button>
              ))}
            </div>
          </div>

          {/* Target TDP */}
          <div>
            <div className="flex justify-between text-xs">
              <label htmlFor="bench-tdp" className="text-[#9BB0C4]">Target TDP (W)</label>
              <span className="font-mono-spec text-[#F1F5F9]">{draft.tdpWatts}W</span>
            </div>
            <input
              id="bench-tdp"
              type="range"
              min={7}
              max={360}
              value={draft.tdpWatts}
              onChange={(e) => onChangeDraft({ ...draft, tdpWatts: Number(e.target.value) })}
              className="lab-slider mt-3"
            />
          </div>

          {/* Driver Maturity Preview */}
          <div>
            <div className="flex justify-between text-xs">
              <label htmlFor="bench-driver" className="text-[#9BB0C4]">Driver Maturity Preview</label>
              <span className="font-mono-spec text-[#A78BFA]">{Math.round(draft.driverMaturity * 100)}%</span>
            </div>
            <input
              id="bench-driver"
              type="range"
              min={0.35}
              max={1.0}
              step={0.05}
              value={draft.driverMaturity}
              onChange={(e) => onChangeDraft({ ...draft, driverMaturity: Number(e.target.value) })}
              className="lab-slider mt-3"
            />
          </div>
        </div>

        {/* Cooler quick row */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#1D2835] pt-3">
          <span className="mr-1 text-xs text-[#7E94AB]">Cooler:</span>
          {(Object.keys(COOLER_TIERS) as CoolerTier[]).map((ct) => (
            <button
              key={ct}
              type="button"
              onClick={() => {
                onPlayClick();
                onChangeDraft({ ...draft, coolerTier: ct });
              }}
              className={`rounded border px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                draft.coolerTier === ct
                  ? 'border-[#E09F3E] bg-[#E09F3E]/15 text-[#F3C471]'
                  : 'border-[#263443] bg-[#0B0F14] text-[#9BB0C4] hover:text-[#F1F5F9]'
              }`}
            >
              {COOLER_TIERS[ct].label}
            </button>
          ))}
        </div>
      </section>

      {/* 4 Workload Score Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(['office', 'esports', 'open_world', 'ai_compute'] as WorkloadId[]).map((id) => {
          const item = bench.workloads[id];
          const active = selectedWl === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                onPlayClick();
                setSelectedWl(id);
              }}
              className={`flex flex-col rounded-lg border p-4 text-left transition-colors cursor-pointer ${
                active
                  ? 'border-[#E09F3E] bg-[#161F29]'
                  : 'border-[#23303E] bg-[#111820] hover:border-[#324457]'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#F1F5F9]">{item.label}</span>
                <span className="font-mono-spec text-xs text-[#7E94AB]">{item.wattsUsed}W</span>
              </div>

              <div className="mt-2 flex items-baseline gap-2">
                <span
                  data-testid={`bench-${id}-val`}
                  className="font-mono-spec text-2xl font-bold text-[#F3C471]"
                >
                  {item.metricValue}
                </span>
                <span className="font-mono-spec text-xs text-[#9BB0C4]">{item.metricUnit}</span>
              </div>

              {item.metricUnit === 'FPS' ? (
                <div className="mt-1 font-mono-spec text-xs text-[#8EA3B8]">
                  1% low: <span className="text-[#E6ECF2]">{item.onePercentLowFps} FPS</span> · {item.frameTimeMs} ms
                </div>
              ) : (
                <div className="mt-1 text-xs text-[#8EA3B8]">{item.subtitle}</div>
              )}

              <div className="mt-2.5 flex items-center gap-1.5 text-[11px] font-medium" style={{ color: item.primaryBottleneck.color }}>
                <span>{item.primaryBottleneck.label}</span>
                <span className="font-mono-spec">({item.primaryBottleneck.pct}%)</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Bottleneck Breakdown & Thermal Curve Split */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Stacked Bottleneck Breakdown (7 cols) */}
        <section className="rounded-lg border border-[#23303E] bg-[#111820] p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#E09F3E]" />
              <h3 className="font-display text-base font-semibold text-[#F1F5F9]">
                Bottleneck Breakdown — {wl.label}
              </h3>
            </div>
            <span className="font-mono-spec text-xs text-[#7E94AB]">
              Effective BW: {specs.effectiveBandwidthGbs} GB/s · Peak {wl.tempC}°C
            </span>
          </div>

          {/* Stacked Bar */}
          <div
            data-testid="bottleneck-bar"
            className="mt-4 flex h-9 w-full overflow-hidden rounded border border-[#263443] bg-[#0B0F14]"
          >
            {wl.bottlenecks.map((slice) => (
              <div
                key={slice.key}
                onMouseEnter={() => setHoveredSliceKey(slice.key)}
                onMouseLeave={() => setHoveredSliceKey(null)}
                style={{ width: `${slice.pct}%`, backgroundColor: slice.color }}
                className="flex h-full items-center justify-center overflow-hidden px-1 font-mono-spec text-[11px] font-semibold text-[#0B0F14] transition-opacity"
                title={`${slice.label}: ${slice.pct}% — ${slice.explanation}`}
              >
                {slice.pct >= 12 ? `${slice.pct}%` : ''}
              </div>
            ))}
          </div>

          {/* Detailed Bottleneck Legend & Explanations */}
          <div className="mt-4 flex flex-col gap-2">
            {wl.bottlenecks.map((slice) => (
              <div
                key={slice.key}
                className={`flex items-start gap-3 rounded border px-3 py-2 text-xs transition-colors ${
                  hoveredSliceKey === slice.key
                    ? 'border-[#3A4D62] bg-[#161F29]'
                    : 'border-[#1B2531] bg-[#0D131A]'
                }`}
              >
                <span
                  className="mt-1 h-2.5 w-2.5 shrink-0 rounded-sm"
                  style={{ backgroundColor: slice.color }}
                  aria-hidden="true"
                />
                <div className="flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-semibold text-[#F1F5F9]">{slice.label}</span>
                    <span className="font-mono-spec font-semibold" style={{ color: slice.color }}>
                      {slice.pct}%
                    </span>
                  </div>
                  <p className="mt-0.5 text-[#9BB0C4]">{slice.explanation}</p>
                </div>
              </div>
            ))}
          </div>

          {wl.umaOverflowGb > 0 && (
            <div className="mt-3 flex items-start gap-2 rounded border border-[#F472B6]/45 bg-[#F472B6]/10 px-3 py-2 text-xs text-[#FBCFE8]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F472B6]" />
              <span>
                <strong>UMA Reservation Warning:</strong> {wl.label} needs {wl.umaRequiredGb} GB framebuffer, but only{' '}
                {wl.umaAllocatedGb} GB is reserved ({wl.umaOverflowGb} GB spillover causing hitching).
              </span>
            </div>
          )}

          {/* Avg vs 1% low bar visual */}
          {wl.metricUnit === 'FPS' && (
            <div className="mt-4 border-t border-[#1D2835] pt-4">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-medium text-[#E6ECF2]">Frame-Time Consistency (Avg vs 1% Lows)</span>
                <span className="font-mono-spec text-[#7E94AB]">
                  Ratio: {Math.round((wl.onePercentLowFps / Math.max(1, wl.avgFps)) * 100)}% stability
                </span>
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-3 text-xs">
                  <span className="w-16 text-[#9BB0C4]">Average</span>
                  <div className="h-3 flex-1 overflow-hidden rounded bg-[#0B0F14]">
                    <div
                      className="h-full rounded bg-[#E09F3E]"
                      style={{ width: `${Math.min(100, (wl.avgFps / 180) * 100)}%` }}
                    />
                  </div>
                  <span className="w-16 text-right font-mono-spec text-[#F1F5F9]">{wl.avgFps} FPS</span>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="w-16 text-[#9BB0C4]">1% Low</span>
                  <div className="h-3 flex-1 overflow-hidden rounded bg-[#0B0F14]">
                    <div
                      className="h-full rounded bg-[#38BDF8]"
                      style={{ width: `${Math.min(100, (wl.onePercentLowFps / 180) * 100)}%` }}
                    />
                  </div>
                  <span className="w-16 text-right font-mono-spec text-[#F1F5F9]">{wl.onePercentLowFps} FPS</span>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* 60-Second Thermal Curve + Reviewer Verdict (5 cols) */}
        <div className="flex flex-col gap-4 lg:col-span-5">
          <section className="rounded-lg border border-[#23303E] bg-[#111820] p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[#F1F5F9]">
                60s Sustained Boost &amp; Thermal Curve
              </h3>
              <span className="font-mono-spec text-xs text-[#7E94AB]">
                {COOLER_TIERS[draft.coolerTier].label}
              </span>
            </div>

            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="mt-3 h-auto w-full rounded bg-[#0B0F14]">
              {/* Grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = padT + t * plotH;
                return (
                  <line
                    key={t}
                    x1={padL}
                    x2={chartW - padR}
                    y1={y}
                    y2={y}
                    stroke="#1D2835"
                    strokeWidth="1"
                  />
                );
              })}

              {/* TjMax danger line at 95C */}
              <line
                x1={padL}
                x2={chartW - padR}
                y1={toYTemp(95)}
                y2={toYTemp(95)}
                stroke="#F87171"
                strokeDasharray="4 4"
                strokeWidth="1"
                opacity="0.65"
              />
              <text x={chartW - padR - 4} y={toYTemp(95) - 4} fill="#F87171" fontSize="9" fontFamily="IBM Plex Mono, monospace" textAnchor="end">
                TjMax 95°C
              </text>

              {/* Clock % line */}
              <path d={clockPath} fill="none" stroke="#34D399" strokeWidth="2.2" />
              {/* Temp line */}
              <path d={tempPath} fill="none" stroke="#F87171" strokeWidth="2.2" />

              {wl.thermalCurve.map((p) => (
                <React.Fragment key={p.second}>
                  <circle cx={toX(p.second)} cy={toYClock(p.clockPct)} r="3" fill="#34D399" />
                  <circle cx={toX(p.second)} cy={toYTemp(p.tempC)} r="3" fill="#F87171" />
                  <text
                    x={toX(p.second)}
                    y={chartH - 8}
                    fill="#7E94AB"
                    fontSize="10"
                    fontFamily="IBM Plex Mono, monospace"
                    textAnchor="middle"
                  >
                    {p.second}s
                  </text>
                </React.Fragment>
              ))}

              <text x={6} y={padT + 8} fill="#34D399" fontSize="9" fontFamily="IBM Plex Mono, monospace">105%</text>
              <text x={6} y={padT + plotH} fill="#34D399" fontSize="9" fontFamily="IBM Plex Mono, monospace">40%</text>
              <text x={chartW - padR + 2} y={padT + 8} fill="#F87171" fontSize="8" fontFamily="IBM Plex Mono, monospace" textAnchor="start">°C</text>
            </svg>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#9BB0C4]">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-3 rounded-sm bg-[#34D399]" /> Clock %
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-3 rounded-sm bg-[#F87171]" /> Core Temp (°C)
                </span>
              </div>
              <span className="font-mono-spec">{specs.fanNoiseDba} dBA · {specs.sustainedWatts}W eq.</span>
            </div>
          </section>

          {/* Live Reviewer Verdict */}
          <section className="rounded-lg border border-[#23303E] bg-[#111820] p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Info className="h-4 w-4 text-[#E09F3E]" />
                <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
                  Projected Reviewer Verdict
                </h3>
              </div>
              <span
                className={`font-mono-spec text-sm font-bold ${
                  bench.reviewerGrade === 'S' || bench.reviewerGrade === 'A'
                    ? 'text-[#34D399]'
                    : bench.reviewerGrade === 'D' || bench.reviewerGrade === 'F'
                    ? 'text-[#F87171]'
                    : 'text-[#F3C471]'
                }`}
              >
                {bench.reviewerGrade} ({bench.overallRating}/100)
              </span>
            </div>

            <p className="mt-2 text-sm font-semibold text-[#F1F5F9]">{bench.reviewerHeadline}</p>
            <p className="mt-1 text-xs leading-relaxed text-[#9BB0C4]">{bench.reviewerQuote}</p>
            <p className="mt-3 rounded bg-[#0B0F14] px-3 py-2 font-mono-spec text-[11px] text-[#A8BACD]">
              Forum thread: {bench.forumMeme}
            </p>

            {bench.obsolescenceNotes.length > 0 && (
              <div
                data-testid="obsolescence-warnings"
                className="mt-3 rounded border border-[#FB923C]/40 bg-[#FB923C]/10 px-3 py-2.5 text-xs text-[#FED7AA]"
              >
                <div className="flex items-center justify-between gap-2 font-semibold text-[#FDBA74]">
                  <span className="flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Era Obsolescence Diagnostics ({state.year})
                  </span>
                  <span className="font-mono-spec">-{bench.obsolescencePenalty} pts</span>
                </div>
                <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11px] text-[#FED7AA]">
                  {bench.obsolescenceNotes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
